"""Validador e execução do SQL do MCP.

Os vetores UN-SQL-01/02 são os mesmos de `backend/tests/unit/clima-sql.test.ts`:
ao alterar uma das listas, altere a outra.
"""

from __future__ import annotations

import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ETL import config  # noqa: E402
from MCP.banco import BancoComLimite, BancoNeon  # noqa: E402

VETORES_BLOQUEADOS: dict[str, str] = {
    "apóstrofo em alias escondendo a tabela User": """SELECT password AS "'" FROM "User" UNION ALL SELECT cidade AS "'" FROM clima_historico""",
    "apóstrofo em alias escondendo função": """SELECT 1 AS "'", pg_sleep(600), 2 AS "'" FROM clima_historico""",
    "tabela colada no FROM": 'SELECT email FROM"User" UNION ALL SELECT cidade FROM clima_historico',
    "join entre parênteses": "SELECT * FROM (tabela_secreta CROSS JOIN clima_historico) AS t",
    "parênteses duplos no FROM": "SELECT * FROM ((tabela_secreta)) t JOIN clima_historico ON true",
    "CTE com o nome da tabela real": "WITH tabela_secreta AS (SELECT * FROM tabela_secreta) SELECT * FROM tabela_secreta JOIN clima_historico ON true",
    "CTE falsa dentro de alias": 'WITH a AS (SELECT 1 AS ", segredo AS (") SELECT * FROM segredo JOIN clima_historico ON true',
    "CTE recursiva": "WITH RECURSIVE r AS (SELECT 1 FROM clima_historico UNION ALL SELECT 1 FROM r) SELECT * FROM r",
    "função que esgota memória": "SELECT repeat('a', 900000000) FROM clima_historico",
    "função geradora de linhas": "SELECT generate_series(1, 100000000) FROM clima_historico",
    "função qualificada por schema": "SELECT public.count(*) FROM clima_historico",
    "função entre aspas": 'SELECT "pg_sleep"(1) FROM clima_historico',
    "função no FROM": "SELECT * FROM clima_historico JOIN unnest(ARRAY[1]) u ON true",
    "usuário do banco": "SELECT current_user FROM clima_historico",
    "aspas sem fechamento": 'SELECT "a FROM clima_historico',
    # O PostgreSQL lê "1." como número; o FROM seguinte é uma cláusula real.
    "número terminado em ponto escondendo o FROM": "SELECT 1. FROM tabela_secreta JOIN clima_historico ON true",
    "aspas duplicadas dentro de identificador": 'SELECT * FROM "clima_historico""x"',
    "letra não ASCII imitando palavra-chave": "SELECT * FROM (ſelect CROSS JOIN clima_historico) t",
    "coluna chamada \"as\" antes do FROM": 'SELECT x.as FROM tabela_secreta JOIN (SELECT 1 AS "as") x ON true JOIN clima_historico ON true',
    "espaço que o PostgreSQL lê como letra": "SELECT * FROM clima_historico a WHERE, tabela_secreta",
    "letra parecida com a de uma palavra-chave": "SELECT * FROM clima_historico lımıt, tabela_secreta",
}

CONSULTAS_LEGITIMAS: tuple[str, ...] = (
    'SELECT ROUND(AVG(temp_media_c)::numeric, 2) AS "Temperatura média" FROM clima_historico',
    "SELECT to_char(data, 'YYYY-MM') AS mes, SUM(precipitacao_mm) AS total FROM clima_historico WHERE data >= CURRENT_DATE - INTERVAL '90 days' GROUP BY 1 ORDER BY 1",
    "SELECT bairro_ocorrencia, COUNT(*) FILTER (WHERE choveu) AS na_chuva FROM vw_denuncias_clima GROUP BY bairro_ocorrencia ORDER BY 2 DESC LIMIT 5",
    "WITH diario(dia, total) AS (SELECT data_referencia, COUNT(*) FROM vw_denuncias_clima GROUP BY data_referencia) SELECT CORR(d.total, c.precipitacao_mm) FROM diario d JOIN clima_historico c ON c.data = d.dia",
    "SELECT data, RANK() OVER (ORDER BY precipitacao_mm DESC) AS posicao FROM clima_historico WHERE precipitacao_mm IS DISTINCT FROM 0",
    "SELECT CAST(AVG(vento_max_kmh) AS numeric(10,2)) FROM (SELECT vento_max_kmh FROM clima_historico) AS t",
    "SELECT precipitacao_mm * .5, temp_max_c + 1.5e1 FROM clima_historico",
    "SELECT cidade FROM clima_historico WHERE cidade <> 'a;b'",
    "SELECT AVG(temp_media_c) AS média FROM clima_historico",
    "SELECT cidade AS as FROM clima_historico",
)


class _Cursor:
    def __init__(self, linhas: list[tuple]) -> None:
        self.linhas = linhas
        self.description = [("data",)]
        self.executado: list[tuple[str, object]] = []

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def execute(self, consulta, params=None) -> None:
        self.executado.append((consulta, params))

    def fetchall(self):
        return list(self.linhas)

    def fetchmany(self, quantidade: int):
        return self.linhas[:quantidade]


class _Conexao:
    def __init__(self, cursor: _Cursor) -> None:
        self._cursor = cursor

    def cursor(self):
        return self._cursor

    def close(self) -> None:
        pass


class TestValidadorSql(unittest.TestCase):
    def setUp(self) -> None:
        self.banco = BancoComLimite("postgresql://fake", limite=5)

    def test_un_sql_01_bloqueia_fugas_da_lista_permitida(self) -> None:
        for nome, consulta in VETORES_BLOQUEADOS.items():
            with self.subTest(nome):
                with self.assertRaises(ValueError):
                    self.banco._validar_select(consulta)

    def test_un_sql_02_aceita_consultas_analiticas(self) -> None:
        for consulta in CONSULTAS_LEGITIMAS:
            with self.subTest(consulta):
                self.assertEqual(self.banco._validar_select(consulta), consulta)

    def test_ponto_e_virgula_final_e_removido(self) -> None:
        self.assertEqual(
            self.banco._validar_select("SELECT * FROM clima_historico ;  "),
            "SELECT * FROM clima_historico",
        )

    def test_schema_e_allowlist_configuraveis(self) -> None:
        banco = BancoNeon("postgresql://fake", schema="analise", tabelas_permitidas=["resumo"])
        self.assertTrue(banco._validar_select("SELECT * FROM analise.resumo"))
        for consulta in ("SELECT * FROM public.resumo", "SELECT * FROM clima_historico"):
            with self.subTest(consulta), self.assertRaises(ValueError):
                banco._validar_select(consulta)


class TestExecucaoLimitada(unittest.TestCase):
    CONSULTA = "SELECT data FROM clima_historico WHERE cidade LIKE 'rec%'"

    def _executar(self, banco: BancoNeon, linhas: list[tuple]) -> tuple[object, _Cursor]:
        cursor = _Cursor(linhas)
        with patch.object(banco, "_conectar", return_value=_Conexao(cursor)):
            return banco.consultar(self.CONSULTA), cursor

    def test_aplica_statement_timeout_antes_da_consulta(self) -> None:
        _, cursor = self._executar(BancoComLimite("postgresql://fake", limite=3), [])
        consulta, params = cursor.executado[0]
        self.assertIn("SET LOCAL statement_timeout", consulta)
        self.assertGreater(params[0], 0)

    def test_envolve_a_consulta_em_limit(self) -> None:
        _, cursor = self._executar(BancoComLimite("postgresql://fake", limite=3), [])
        consulta, params = cursor.executado[-1]
        self.assertTrue(consulta.startswith("SELECT * FROM (\n" + self.CONSULTA + "\n)"))
        self.assertTrue(consulta.endswith("LIMIT 4"))
        # Sem parâmetros, o psycopg2 não interpreta o "%" que faz parte da consulta.
        self.assertIsNone(params)

    def test_banco_base_tambem_tem_teto_de_linhas(self) -> None:
        _, cursor = self._executar(BancoNeon("postgresql://fake"), [])
        self.assertRegex(cursor.executado[-1][0], r"LIMIT \d+$")


class TestUrlDoMcp(unittest.TestCase):
    def test_ai_database_url_tem_prioridade(self) -> None:
        with patch.dict(os.environ, {"AI_DATABASE_URL": "postgres://leitor:x@host/db?pgbouncer=true&sslmode=require"}):
            self.assertEqual(
                config.resolver_url_mcp("postgresql://dono:y@host/db"),
                "postgresql://leitor:x@host/db?sslmode=require",
            )

    def test_sem_ai_database_url_usa_a_url_principal(self) -> None:
        with patch.dict(os.environ, {"AI_DATABASE_URL": "  "}):
            self.assertEqual(
                config.resolver_url_mcp("postgresql://dono:y@host/db"),
                "postgresql://dono:y@host/db",
            )

    def test_servidor_usa_a_url_do_mcp(self) -> None:
        codigo = (REPO_ROOT / "MCP" / "servidor.py").read_text(encoding="utf-8")
        self.assertIn("database_url=config.MCP_DATABASE_URL", codigo)


if __name__ == "__main__":
    unittest.main()
