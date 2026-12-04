from __future__ import annotations

import sys
from pathlib import Path

from fastmcp import FastMCP

PASTA_MCP = Path(__file__).resolve().parent
RAIZ_REPO = PASTA_MCP.parent
for caminho in (str(PASTA_MCP), str(RAIZ_REPO)):
    if caminho not in sys.path:
        sys.path.insert(0, caminho)

from ETL import config  # noqa: E402
from assistente import AssistenteGemini  # noqa: E402
from banco import BancoComLimite  # noqa: E402

# 1) Credenciais e políticas centralizadas via ETL/config.py (.env raiz -> ETL/.env -> MCP/.env)
banco = BancoComLimite(
    database_url=config.NEON_PSYCOPG2_URL,
    limite=config.MCP_RESULT_LIMIT,
    tabelas_permitidas=config.MCP_ALLOWED_RELATIONS,
)

gemini = AssistenteGemini(
    chave_api=config.GEMINI_API_KEY,
    modelo=config.GEMINI_MODEL,
)

# 2) Cria o servidor MCP somente leitura para inteligência climática do S.O.S Cidade
mcp = FastMCP("S.O.S Cidade — Servidor MCP Clima + Gemini")


@mcp.tool
def listar_tabelas() -> list[str]:
    """Lista as tabelas e views analíticas permitidas no banco NeonDB (sem tabelas de PII)."""
    return banco.listar_tabelas()


@mcp.tool
def descrever_tabela(tabela: str) -> list[dict]:
    """Mostra as colunas e os tipos de uma tabela ou view analítica permitida."""
    return banco.descrever_tabela(tabela)


@mcp.tool
def executar_select(sql: str) -> dict:
    """Executa SELECT somente leitura nas relações permitidas (até o limite configurado, sinalizando truncamento)."""
    return banco.consultar(sql)


@mcp.tool
def contar_linhas(tabela: str) -> int:
    """Conta quantas linhas uma tabela ou view analítica permitida possui."""
    return banco.contar_linhas(tabela)


@mcp.tool
def perguntar_ao_banco(pergunta: str) -> dict:
    """Responde uma pergunta analítica em português sobre clima e denúncias anonimizadas usando Gemini + NeonDB."""
    esquema = banco.esquema_completo()
    if not esquema.strip():
        raise RuntimeError(
            "Nenhuma relação analítica permitida foi encontrada no NeonDB "
            f"({', '.join(banco.tabelas_permitidas)})."
        )
    sql = gemini.gerar_sql(pergunta, esquema)
    resultado = banco.consultar(sql)
    resposta = gemini.explicar_resultado(pergunta, resultado)
    return {
        "sql": sql,
        "dados": resultado["linhas"],
        "total_retornado": resultado["total_retornado"],
        "limite": resultado["limite"],
        "truncado": resultado["truncado"],
        "aviso": resultado["aviso"],
        "resposta": resposta,
    }


if __name__ == "__main__":
    mcp.run()  # padrão: transporte stdio
