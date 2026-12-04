from __future__ import annotations

import argparse
import sys
from pathlib import Path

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


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Execução direta da pipeline climática S.O.S Cidade (Open-Meteo -> MongoDB -> NeonDB)."
    )
    parser.add_argument(
        "--inicio",
        dest="data_inicio",
        default=None,
        help="Data inicial opcional (YYYY-MM-DD). Padrão: janela dinâmica de config.py.",
    )
    parser.add_argument(
        "--fim",
        dest="data_fim",
        default=None,
        help="Data final opcional (YYYY-MM-DD). Padrão: D-2 em America/Recife.",
    )
    parser.add_argument(
        "--cidade",
        default=config.ETL_CIDADE,
        help=f"Cidade alvo da extração (padrão: {config.ETL_CIDADE}).",
    )
    return parser


def main(argv: list[str] | None = None) -> None:
    """Executa o pipeline: API Open-Meteo -> MongoDB Atlas (Bronze) -> pandas -> NeonDB (Prata)."""
    args = build_arg_parser().parse_args(argv)
    data_inicio, data_fim = config.resolver_janela_datas(
        data_inicio=args.data_inicio,
        data_fim=args.data_fim,
    )

    ext = Extract(cidade=args.cidade)
    ld = Load()
    transformer = Transform()

    try:
        print(
            f"Etapa 1: Extração Open-Meteo ({args.cidade}, {data_inicio} -> {data_fim}) "
            "e carga na camada Bronze (MongoDB Atlas)!"
        )
        data = ext.clima_historico(data_inicio=data_inicio, data_fim=data_fim)
        ld.load_mongo(data, MONGO_DB, MONGO_COLECAO)

        print("\nEtapa 2: Leitura da carga mais recente (por data_extracao) e Transformação!")
        documento_recente = ext.extract_latest_from_mongo(
            MONGO_DB,
            MONGO_COLECAO,
            cidade=args.cidade,
        )
        df = transformer.transform_clima(documento_recente)

        print("\nEtapa 3: UPSERT idempotente no NeonDB e conferência Bronze vs Destino!")
        total_confirmado = ld.load_neon(df=df)
        qtd_bronze = len(documento_recente.get("daily", {}).get("time", []))
        print(
            f"Comparativo final (lote): Camada Bronze = {qtd_bronze} | "
            f"Recorte confirmado no NeonDB = {total_confirmado}"
        )

        print("\nPipeline concluído com sucesso!")
        print(df.head())
    finally:
        ext.close()
        ld.close()


if __name__ == "__main__":
    main()
