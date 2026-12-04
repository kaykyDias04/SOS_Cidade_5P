from __future__ import annotations

import argparse
from contextlib import contextmanager
import os
import sys
from pathlib import Path
from typing import Iterator

import httpx
import pandas as pd
from prefect import flow, get_run_logger, task
from prefect.schedules import Cron
from prefect.settings import (
    PREFECT_API_URL,
    PREFECT_SERVER_ALLOW_EPHEMERAL_MODE,
    get_current_settings,
    temporary_settings,
)

etl_dir = Path(__file__).resolve().parent
if str(etl_dir) not in sys.path:
    sys.path.insert(0, str(etl_dir))
if str(etl_dir.parent) not in sys.path:
    sys.path.insert(0, str(etl_dir.parent))

try:
    from ETL import config
    from ETL.extract import Extract
    from ETL.load import Load
    from ETL.transform import Transform
except ModuleNotFoundError:
    import config
    from extract import Extract
    from load import Load
    from transform import Transform


MONGO_DB = config.MONGO_DB
MONGO_COLECAO = config.MONGO_COLLECTION
DEFAULT_CRON = "0 6 * * *"
DEFAULT_DEPLOYMENT_NAME = "clima-recife-diario"


@task(name="extrair_api_open_meteo", retries=3, retry_delay_seconds=10)
def extrair_api(
    data_inicio: str | None = None,
    data_fim: str | None = None,
    cidade: str = config.ETL_CIDADE,
) -> dict:
    """Busca o clima diário histórico na API Open-Meteo Archive (sem abrir MongoDB)."""
    inicio, fim = config.resolver_janela_datas(data_inicio=data_inicio, data_fim=data_fim)
    ext = Extract(cidade=cidade)
    try:
        data = ext.clima_historico(data_inicio=inicio, data_fim=fim)
    finally:
        ext.close()
    get_run_logger().info(
        "API Open-Meteo: %d registros diários extraídos (cidade=%s, %s -> %s | data_extracao=%s).",
        len(data.get("daily", {}).get("time", [])),
        cidade,
        inicio,
        fim,
        data.get("data_extracao"),
    )
    return data


@task(name="carregar_mongodb_atlas", retries=3, retry_delay_seconds=10)
def carregar_mongo(data: dict, db_name: str, collection_name: str) -> None:
    """Grava o JSON bruto da API na camada Bronze (MongoDB Atlas) sem apagar histórico."""
    ld = Load()
    try:
        ld.load_mongo(data, db_name, collection_name)
    finally:
        ld.close()
    get_run_logger().info(
        "MongoDB Atlas: carga inserida em '%s.%s' (data_extracao=%s).",
        db_name,
        collection_name,
        data.get("data_extracao"),
    )


@task(name="extrair_mongodb_atlas", retries=3, retry_delay_seconds=10)
def extrair_mongo(
    db_name: str,
    collection_name: str,
    cidade: str = config.ETL_CIDADE,
) -> dict:
    """Relê do MongoDB Atlas apenas a carga bruta mais recente (maior `data_extracao`)."""
    ext = Extract(cidade=cidade)
    try:
        documento = ext.extract_latest_from_mongo(
            db_name=db_name,
            collection_name=collection_name,
            cidade=cidade,
        )
    finally:
        ext.close()
    get_run_logger().info(
        "MongoDB Atlas: carga mais recente selecionada (cidade=%s, data_extracao=%s, %d itens Bronze).",
        cidade,
        documento.get("data_extracao"),
        len(documento.get("daily", {}).get("time", [])),
    )
    return documento


@task(name="transformar_clima")
def transformar(documento: dict) -> pd.DataFrame:
    """Transforma o documento bruto mais recente em DataFrame validado e sem duplicatas."""
    qtd_bronze = len(documento.get("daily", {}).get("time", []))
    df = Transform().transform_clima(documento)
    get_run_logger().info(
        "Transformação concluída: %d registros Bronze -> %d registros transformados.",
        qtd_bronze,
        len(df),
    )
    return df


@task(name="carregar_neondb", retries=3, retry_delay_seconds=10)
def carregar_neon(df: pd.DataFrame) -> int:
    """Executa UPSERT idempotente no NeonDB (PostgreSQL) sem conectar ao MongoDB."""
    ld = Load()
    try:
        total_confirmado = ld.load_neon(df=df)
    finally:
        ld.close()
    get_run_logger().info(
        "NeonDB: %d registros enviados -> %d confirmados no recorte da tabela '%s'.",
        len(df),
        total_confirmado,
        config.NEON_TABLE,
    )
    return total_confirmado


@flow(name="pipeline-clima-recife", log_prints=True)
def pipeline_clima(
    data_inicio: str | None = None,
    data_fim: str | None = None,
    cidade: str = config.ETL_CIDADE,
    db_name: str = MONGO_DB,
    collection_name: str = MONGO_COLECAO,
) -> int:
    """Orquestra a ETL: Open-Meteo -> MongoDB Atlas (Bronze) -> Transformação -> NeonDB (Prata).

    Quando `data_inicio` e `data_fim` são `None`, a janela rolante dinâmica
    (padrão: últimos 90 dias até D-2 em `America/Recife`) é calculada a cada execução.
    """
    inicio, fim = config.resolver_janela_datas(data_inicio=data_inicio, data_fim=data_fim)
    get_run_logger().info(
        "Iniciando pipeline-clima-recife (cidade=%s, janela=%s -> %s).",
        cidade,
        inicio,
        fim,
    )
    bruto = extrair_api(inicio, fim, cidade)
    carga_mongo = carregar_mongo(bruto, db_name, collection_name)
    documento = extrair_mongo(db_name, collection_name, cidade, wait_for=[carga_mongo])
    df = transformar(documento)
    return carregar_neon(df)


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Orquestração Prefect da pipeline climática S.O.S Cidade (Open-Meteo -> MongoDB -> NeonDB)."
    )
    parser.add_argument(
        "--inicio",
        dest="data_inicio",
        default=None,
        help="Data inicial opcional (YYYY-MM-DD). Se omitida, usa janela dinâmica de config.py.",
    )
    parser.add_argument(
        "--fim",
        dest="data_fim",
        default=None,
        help="Data final opcional (YYYY-MM-DD). Se omitida, usa D-2 em America/Recife.",
    )
    parser.add_argument(
        "--cidade",
        default=config.ETL_CIDADE,
        help=f"Cidade alvo da extração (padrão: {config.ETL_CIDADE}).",
    )
    parser.add_argument(
        "--ephemeral",
        action="store_true",
        help=(
            "Executa o flow usando servidor efêmero local do Prefect (ignora PREFECT_API_URL "
            "do perfil local, sem exigir `prefect server start`)."
        ),
    )
    parser.add_argument(
        "--serve",
        action="store_true",
        help="Inicia o runner agendado do Prefect (.serve) em vez de executar uma única vez.",
    )
    parser.add_argument(
        "--cron",
        default=DEFAULT_CRON,
        help=f"Expressão cron usada com --serve (padrão: '{DEFAULT_CRON}').",
    )
    parser.add_argument(
        "--timezone",
        default=config.ETL_TIMEZONE,
        help=f"Timezone IANA do agendamento --serve (padrão: '{config.ETL_TIMEZONE}').",
    )
    parser.add_argument(
        "--deployment-name",
        default=DEFAULT_DEPLOYMENT_NAME,
        help=f"Nome do deployment no Prefect --serve (padrão: '{DEFAULT_DEPLOYMENT_NAME}').",
    )
    return parser


@contextmanager
def _contexto_prefect_efemero() -> Iterator[None]:
    """Desativa PREFECT_API_URL temporariamente e habilita o servidor efêmero do Prefect."""
    api_url_anterior = os.environ.pop("PREFECT_API_URL", None)
    try:
        with temporary_settings(
            {
                PREFECT_API_URL: None,
                PREFECT_SERVER_ALLOW_EPHEMERAL_MODE: True,
            }
        ):
            yield
    finally:
        if api_url_anterior is not None:
            os.environ["PREFECT_API_URL"] = api_url_anterior


def _obter_prefect_api_url_atual() -> str | None:
    try:
        url = get_current_settings().api.url
        return str(url) if url else None
    except Exception:
        return os.getenv("PREFECT_API_URL")


def _eh_erro_conexao_prefect_api(exc: BaseException) -> bool:
    """Identifica falhas de conexão com a API do Prefect (ex.: http://127.0.0.1:4200/api/)."""
    atual: BaseException | None = exc
    visitados: set[int] = set()
    while atual is not None and id(atual) not in visitados:
        visitados.add(id(atual))
        msg = str(atual)
        if "Failed to reach API at" in msg:
            return True
        if isinstance(atual, (httpx.ConnectError, ConnectionRefusedError)):
            if any(token in msg for token in ("4200", "/api", "prefect")):
                return True
            request = getattr(atual, "request", None)
            if request is not None and ("4200" in str(request.url) or "/api" in str(request.url)):
                return True
        atual = atual.__cause__ or atual.__context__
    return False


def _mensagem_prefect_api_indisponivel(api_url: str | None, *, modo_serve: bool = False) -> str:
    alvo = api_url or "http://127.0.0.1:4200/api"
    linhas = [
        f"[Prefect] Não foi possível conectar à API do Prefect em {alvo}.",
        "O perfil local do Prefect aponta para essa API, mas o servidor não está em execução.",
        "",
        "Como resolver:",
        "  1) Inicie o servidor local do Prefect em outro terminal:",
        r"     .\ETL\.venv\Scripts\prefect.exe server start",
    ]
    if not modo_serve:
        linhas.extend(
            [
                "  2) Ou execute esta pipeline em modo efêmero (sem precisar subir o servidor):",
                r"     .\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --ephemeral",
                "  3) Ou execute a ETL diretamente sem Prefect:",
                r"     .\ETL\.venv\Scripts\python.exe ETL\run_etl.py",
            ]
        )
    return "\n".join(linhas)


def main(argv: list[str] | None = None) -> None:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    if args.serve and args.ephemeral:
        parser.error(
            "--ephemeral não pode ser combinado com --serve. "
            r"Para agendamento contínuo, inicie o servidor com `.\ETL\.venv\Scripts\prefect.exe server start`."
        )

    if args.serve:
        schedule = Cron(args.cron, timezone=args.timezone)
        parameters: dict[str, str] = {"cidade": args.cidade}
        if args.data_inicio:
            parameters["data_inicio"] = args.data_inicio
        if args.data_fim:
            parameters["data_fim"] = args.data_fim

        try:
            pipeline_clima.serve(
                name=args.deployment_name,
                schedule=schedule,
                parameters=parameters,
                description=(
                    "Pipeline climática diária idempotente (Open-Meteo -> MongoDB Bronze -> NeonDB Prata)."
                ),
                tags=["etl", "clima", "sos-cidade"],
            )
        except Exception as exc:
            if _eh_erro_conexao_prefect_api(exc):
                print(
                    _mensagem_prefect_api_indisponivel(
                        _obter_prefect_api_url_atual(), modo_serve=True
                    ),
                    file=sys.stderr,
                )
                raise SystemExit(1) from exc
            raise
        return

    if args.ephemeral:
        with _contexto_prefect_efemero():
            pipeline_clima(
                data_inicio=args.data_inicio,
                data_fim=args.data_fim,
                cidade=args.cidade,
            )
        return

    try:
        pipeline_clima(
            data_inicio=args.data_inicio,
            data_fim=args.data_fim,
            cidade=args.cidade,
        )
    except Exception as exc:
        if _eh_erro_conexao_prefect_api(exc):
            print(
                _mensagem_prefect_api_indisponivel(
                    _obter_prefect_api_url_atual(), modo_serve=False
                ),
                file=sys.stderr,
            )
            raise SystemExit(1) from exc
        raise


if __name__ == "__main__":
    main()
