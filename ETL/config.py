"""Configuração centralizada da stack de dados (ETL, Dashboard e MCP).

Carrega variáveis de ambiente com prioridade para o `.env` na raiz do projeto,
mantendo fallback compatível para `ETL/.env` e `MCP/.env` sem sobrescrever
variáveis já exportadas no ambiente.
"""

from __future__ import annotations

import os
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from dotenv import load_dotenv

_ETL_DIR = Path(__file__).resolve().parent
_ROOT_DIR = _ETL_DIR.parent
_MCP_DIR = _ROOT_DIR / "MCP"

DEFAULT_ALLOWED_RELATIONS: tuple[str, ...] = (
    "clima_historico",
    "vw_denuncias_clima",
)


def load_env_files(
    root_dir: Path | None = None,
    etl_dir: Path | None = None,
    mcp_dir: Path | None = None,
) -> None:
    """Carrega arquivos `.env` em ordem determinística (raiz -> ETL -> MCP -> CWD)."""
    root = root_dir or _ROOT_DIR
    etl = etl_dir or _ETL_DIR
    mcp = mcp_dir or _MCP_DIR

    for env_path in (root / ".env", etl / ".env", mcp / ".env"):
        if env_path.is_file():
            load_dotenv(env_path, override=False)
    load_dotenv(override=False)


# Parâmetros de conexão do Prisma que o libpq (psycopg/psycopg2) recusa como opção inválida.
_PARAMETROS_FORA_DO_LIBPQ: frozenset[str] = frozenset(
    {
        "pgbouncer",
        "connection_limit",
        "pool_timeout",
        "socket_timeout",
        "schema",
        "sslaccept",
        "sslidentity",
        "statement_cache_size",
        "max_connection_lifetime",
        "max_idle_connection_lifetime",
    }
)


def _remover_parametros_fora_do_libpq(url: str) -> str:
    """Retira da query string os parâmetros exclusivos do Prisma, sem recodificar o restante."""
    base, separador, query = url.partition("?")
    if not separador:
        return url
    mantidos = [
        item
        for item in query.split("&")
        if item and item.partition("=")[0].lower() not in _PARAMETROS_FORA_DO_LIBPQ
    ]
    return f"{base}?{'&'.join(mantidos)}" if mantidos else base


def normalize_sqlalchemy_neon_url(raw_url: str | None) -> str | None:
    """Normaliza a URL PostgreSQL para SQLAlchemy + driver `psycopg` (v3).

    Garante compatibilidade com `psycopg[binary]` em ambientes limpos sem exigir
    `psycopg2-binary`.
    """
    if not raw_url:
        return None
    url = raw_url.strip()
    if not url:
        return None
    if url.startswith("postgres"):
        url = _remover_parametros_fora_do_libpq(url)
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def normalize_psycopg2_neon_url(raw_url: str | None) -> str | None:
    """Normaliza a URL PostgreSQL para o formato padrão `postgresql://` (psycopg2/libpq)."""
    if not raw_url:
        return None
    url = raw_url.strip()
    if not url:
        return None
    if url.startswith("postgres"):
        url = _remover_parametros_fora_do_libpq(url)
    for prefix in ("postgres://", "postgresql+psycopg://", "postgresql+psycopg2://"):
        if url.startswith(prefix):
            return "postgresql://" + url[len(prefix) :]
    return url


def resolver_url_mcp(url_principal: str | None) -> str | None:
    """URL das consultas do MCP: `AI_DATABASE_URL` (papel somente leitura) tem prioridade."""
    dedicada = (os.getenv("AI_DATABASE_URL") or "").strip()
    return normalize_psycopg2_neon_url(dedicada or url_principal)


def _parse_int_env(name: str, default: int, minimum: int = 0) -> int:
    raw = os.getenv(name)
    if not raw or not raw.strip():
        return default
    try:
        value = int(raw.strip())
    except ValueError as exc:
        raise ValueError(f"Variável de ambiente {name} deve ser inteira (recebido: {raw!r}).") from exc
    if value < minimum:
        raise ValueError(f"Variável de ambiente {name} deve ser >= {minimum} (recebido: {value}).")
    return value


def _parse_allowed_relations(raw: str | None) -> tuple[str, ...]:
    if not raw or not raw.strip():
        return DEFAULT_ALLOWED_RELATIONS
    itens = tuple(item.strip() for item in raw.split(",") if item.strip())
    return itens or DEFAULT_ALLOWED_RELATIONS


def _hoje_em_timezone(tz_name: str) -> date:
    """Retorna a data atual no fuso configurado, com fallback UTC-3 (Recife) no Windows."""
    try:
        tz = ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        tz = timezone(timedelta(hours=-3))
    return datetime.now(tz).date()


def resolver_janela_datas(
    data_inicio: str | None = None,
    data_fim: str | None = None,
    dias_janela: int | None = None,
    atraso_dias: int | None = None,
    referencia: date | None = None,
    tz_name: str | None = None,
) -> tuple[str, str]:
    """Calcula a janela dinâmica de datas (YYYY-MM-DD) para extração na Open-Meteo Archive.

    Ordem de precedência:
      1) Argumentos explícitos (`data_inicio` / `data_fim`)
      2) Variáveis de ambiente (`ETL_DATA_INICIO` / `ETL_DATA_FIM`)
      3) Janela rolante padrão: últimos `dias_janela` (90) dias encerrando em `hoje - atraso_dias` (D-2).
    """
    tz_efetivo = tz_name or ETL_TIMEZONE
    dias_efetivos = ETL_DIAS_JANELA if dias_janela is None else dias_janela
    atraso_efetivo = ETL_ATRASO_DIAS if atraso_dias is None else atraso_dias

    if dias_efetivos < 1:
        raise ValueError("`dias_janela` deve ser >= 1.")
    if atraso_efetivo < 0:
        raise ValueError("`atraso_dias` deve ser >= 0.")

    hoje = referencia or _hoje_em_timezone(tz_efetivo)

    fim_raw = data_fim or os.getenv("ETL_DATA_FIM")
    inicio_raw = data_inicio or os.getenv("ETL_DATA_INICIO")

    if fim_raw:
        fim_dt = date.fromisoformat(fim_raw.strip())
    else:
        fim_dt = hoje - timedelta(days=atraso_efetivo)

    if inicio_raw:
        inicio_dt = date.fromisoformat(inicio_raw.strip())
    else:
        inicio_dt = fim_dt - timedelta(days=dias_efetivos - 1)

    if inicio_dt > fim_dt:
        raise ValueError(
            f"Janela de datas inválida: data_inicio ({inicio_dt.isoformat()}) "
            f"é posterior a data_fim ({fim_dt.isoformat()})."
        )

    return inicio_dt.isoformat(), fim_dt.isoformat()


load_env_files()

MONGODB_URI: str | None = os.getenv("MONGODB_URI")
MONGO_DB: str = os.getenv("MONGO_DB", "OpenMeteo")
MONGO_COLLECTION: str = os.getenv("MONGO_COLLECTION", "ClimaBrasil")

_RAW_NEON_URL: str | None = os.getenv("NEON_DATABASE_URL") or os.getenv("DATABASE_URL")
NEON_DATABASE_URL: str | None = normalize_sqlalchemy_neon_url(_RAW_NEON_URL)
NEON_PSYCOPG2_URL: str | None = normalize_psycopg2_neon_url(_RAW_NEON_URL)
MCP_DATABASE_URL: str | None = resolver_url_mcp(_RAW_NEON_URL)
NEON_TABLE: str = os.getenv("NEON_TABLE", "clima_historico")

ETL_CIDADE: str = os.getenv("ETL_CIDADE", "recife").strip().lower() or "recife"
ETL_TIMEZONE: str = os.getenv("ETL_TIMEZONE", "America/Recife").strip() or "America/Recife"
ETL_DIAS_JANELA: int = _parse_int_env("ETL_DIAS_JANELA", 90, minimum=1)
ETL_ATRASO_DIAS: int = _parse_int_env("ETL_ATRASO_DIAS", 2, minimum=0)

GEMINI_API_KEY: str | None = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL: str = (os.getenv("GEMINI_MODEL") or "gemini-2.5-flash").strip() or "gemini-2.5-flash"

MCP_ALLOWED_RELATIONS: tuple[str, ...] = _parse_allowed_relations(
    os.getenv("MCP_ALLOWED_RELATIONS")
)
MCP_RESULT_LIMIT: int = _parse_int_env("MCP_RESULT_LIMIT", 10, minimum=1)
