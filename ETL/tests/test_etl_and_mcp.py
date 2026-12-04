from __future__ import annotations

from datetime import date
import os
from pathlib import Path
import py_compile
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

import pandas as pd
from sqlalchemy import create_engine, text

REPO_ROOT = Path(__file__).resolve().parents[2]
MCP_DIR = REPO_ROOT / "MCP"
for caminho in (str(REPO_ROOT), str(MCP_DIR)):
    if caminho not in sys.path:
        sys.path.insert(0, caminho)

from ETL import config  # noqa: E402
from ETL.extract import Extract  # noqa: E402
from ETL.load import Load  # noqa: E402
from ETL.transform import Transform  # noqa: E402
from MCP.banco import BancoComLimite, BancoNeon  # noqa: E402


class TestConfig(unittest.TestCase):
    def test_normalize_sqlalchemy_neon_url(self) -> None:
        self.assertEqual(
            config.normalize_sqlalchemy_neon_url("postgres://u:p@host/db?sslmode=require"),
            "postgresql+psycopg://u:p@host/db?sslmode=require",
        )
        self.assertEqual(
            config.normalize_sqlalchemy_neon_url("postgresql://u:p@host/db"),
            "postgresql+psycopg://u:p@host/db",
        )
        self.assertEqual(
            config.normalize_sqlalchemy_neon_url("postgresql+psycopg://u:p@host/db"),
            "postgresql+psycopg://u:p@host/db",
        )
        self.assertIsNone(config.normalize_sqlalchemy_neon_url(None))
        self.assertIsNone(config.normalize_sqlalchemy_neon_url("   "))

    def test_normalize_psycopg2_neon_url(self) -> None:
        self.assertEqual(
            config.normalize_psycopg2_neon_url("postgresql+psycopg://u:p@host/db"),
            "postgresql://u:p@host/db",
        )
        self.assertEqual(
            config.normalize_psycopg2_neon_url("postgres://u:p@host/db"),
            "postgresql://u:p@host/db",
        )

    def test_resolver_janela_datas_dinamica_2026(self) -> None:
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("ETL_DATA_INICIO", None)
            os.environ.pop("ETL_DATA_FIM", None)
            inicio, fim = config.resolver_janela_datas(
                dias_janela=90,
                atraso_dias=2,
                referencia=date(2026, 12, 4),
            )
            self.assertEqual(fim, "2026-12-02")
            self.assertEqual(inicio, "2026-09-04")

    def test_resolver_janela_datas_invalida(self) -> None:
        with self.assertRaises(ValueError):
            config.resolver_janela_datas(
                data_inicio="2026-12-05",
                data_fim="2026-12-01",
            )

    def test_load_env_files_prioridade_raiz(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            etl_dir = root / "ETL"
            mcp_dir = root / "MCP"
            etl_dir.mkdir()
            mcp_dir.mkdir()
            (root / ".env").write_text("TEST_SOS_KEY=from_root\n", encoding="utf-8")
            (etl_dir / ".env").write_text(
                "TEST_SOS_KEY=from_etl\nTEST_SOS_ONLY_ETL=yes_etl\n", encoding="utf-8"
            )
            (mcp_dir / ".env").write_text(
                "TEST_SOS_ONLY_MCP=yes_mcp\n", encoding="utf-8"
            )
            with patch.dict(os.environ, {}, clear=False):
                for key in ("TEST_SOS_KEY", "TEST_SOS_ONLY_ETL", "TEST_SOS_ONLY_MCP"):
                    os.environ.pop(key, None)
                config.load_env_files(root_dir=root, etl_dir=etl_dir, mcp_dir=mcp_dir)
                self.assertEqual(os.getenv("TEST_SOS_KEY"), "from_root")
                self.assertEqual(os.getenv("TEST_SOS_ONLY_ETL"), "yes_etl")
                self.assertEqual(os.getenv("TEST_SOS_ONLY_MCP"), "yes_mcp")


class TestLazyMongoAndTransform(unittest.TestCase):
    @patch("ETL.extract.MongoClient")
    def test_extract_mongo_lazy(self, mock_mongo: MagicMock) -> None:
        ext = Extract(mongo_uri="mongodb+srv://unused")
        mock_mongo.assert_not_called()
        ext.close()
        mock_mongo.assert_not_called()

    @patch("ETL.load.MongoClient")
    def test_load_mongo_lazy_ao_carregar_neon(self, mock_mongo: MagicMock) -> None:
        engine = create_engine("sqlite:///:memory:")
        df = pd.DataFrame(
            [
                {
                    "data": date(2026, 11, 28),
                    "cidade": "recife",
                    "temp_max_c": 31.2,
                    "temp_min_c": 24.1,
                    "temp_media_c": 27.5,
                    "precipitacao_mm": 0.0,
                    "vento_max_kmh": 18.4,
                    "data_extracao": "2026-12-04T09:00:00+00:00",
                }
            ]
        )
        ld = Load(mongo_uri="mongodb+srv://unused", neon_url="sqlite:///:memory:")
        confirmado = ld.load_neon(df, engine=engine)
        ld.close()
        engine.dispose()
        self.assertEqual(confirmado, 1)
        mock_mongo.assert_not_called()

    def test_transform_preserva_nulos_e_valida_chaves(self) -> None:
        payload = {
            "_cidade": "Recife ",
            "data_extracao": "2026-12-04T09:00:00Z",
            "daily": {
                "time": ["2026-11-28", "2026-11-29"],
                "temperature_2m_max": [31.0, "N/A"],
                "temperature_2m_min": [24.0, "-"],
                "temperature_2m_mean": [27.5, None],
                "precipitation_sum": [0.0, ""],
                "wind_speed_10m_max": [18.0, 21.5],
            },
        }
        df = Transform().transform_clima(payload)
        self.assertEqual(len(df), 2)
        self.assertEqual(df.loc[0, "cidade"], "recife")
        self.assertTrue(df.loc[0, "data_extracao"].endswith("+00:00"))
        self.assertTrue(pd.isna(df.loc[1, "temp_max_c"]))
        self.assertTrue(pd.isna(df.loc[1, "precipitacao_mm"]))
        self.assertEqual(df.loc[0, "precipitacao_mm"], 0.0)

    def test_transform_rejeita_batch_vazio_datas_nulas_e_duplicatas(self) -> None:
        tr = Transform()
        with self.assertRaises(ValueError):
            tr.transform_clima({"daily": {"time": []}})

        with self.assertRaises(ValueError):
            tr.transform_clima(
                {
                    "_cidade": "recife",
                    "daily": {
                        "time": ["2026-11-28", None],
                        "temperature_2m_max": [30.0, 31.0],
                    },
                }
            )

        payload_dup = {
            "_cidade": "recife",
            "data_extracao": "2026-12-04T09:00:00+00:00",
            "daily": {
                "time": ["2026-11-28", "2026-11-28"],
                "temperature_2m_max": [30.0, 31.5],
                "temperature_2m_min": [23.0, 24.0],
                "temperature_2m_mean": [26.5, 27.5],
                "precipitation_sum": [0.0, 5.0],
                "wind_speed_10m_max": [15.0, 20.0],
            },
        }
        with self.assertRaises(ValueError):
            tr.transform_clima(payload_dup, deduplicar=False)

        df_dedup = tr.transform_clima(payload_dup, deduplicar=True)
        self.assertEqual(len(df_dedup), 1)
        self.assertEqual(df_dedup.loc[0, "temp_max_c"], 31.5)


class TestLoadIdempotencia(unittest.TestCase):
    def test_upsert_idempotente_preserva_historico_e_nulos(self) -> None:
        engine = create_engine("sqlite:///:memory:")
        ld = Load(mongo_uri=None, neon_url="sqlite:///:memory:")

        df1 = pd.DataFrame(
            [
                {
                    "data": date(2026, 11, 28),
                    "cidade": "recife",
                    "temp_max_c": 31.0,
                    "temp_min_c": 24.0,
                    "temp_media_c": 27.5,
                    "precipitacao_mm": 0.0,
                    "vento_max_kmh": 18.0,
                    "data_extracao": "2026-12-01T09:00:00+00:00",
                },
                {
                    "data": date(2026, 11, 29),
                    "cidade": "recife",
                    "temp_max_c": 30.0,
                    "temp_min_c": 23.5,
                    "temp_media_c": float("nan"),
                    "precipitacao_mm": 12.0,
                    "vento_max_kmh": 22.0,
                    "data_extracao": "2026-12-01T09:00:00+00:00",
                },
            ]
        )
        self.assertEqual(ld.load_neon(df1, engine=engine), 2)

        # Segunda carga: atualiza 2026-11-29 e adiciona 2026-11-30 (não apaga 2026-11-28!)
        df2 = pd.DataFrame(
            [
                {
                    "data": date(2026, 11, 29),
                    "cidade": "recife",
                    "temp_max_c": 30.2,
                    "temp_min_c": 23.5,
                    "temp_media_c": 26.8,
                    "precipitacao_mm": 15.4,
                    "vento_max_kmh": 25.0,
                    "data_extracao": "2026-12-02T09:00:00+00:00",
                },
                {
                    "data": date(2026, 11, 30),
                    "cidade": "recife",
                    "temp_max_c": 29.0,
                    "temp_min_c": 23.0,
                    "temp_media_c": None,
                    "precipitacao_mm": 40.0,
                    "vento_max_kmh": 31.0,
                    "data_extracao": "2026-12-02T09:00:00+00:00",
                },
            ]
        )
        self.assertEqual(ld.load_neon(df2, engine=engine), 2)

        # Terceira carga: outra cidade na mesma data (PK composta data, cidade)
        df3 = pd.DataFrame(
            [
                {
                    "data": date(2026, 11, 29),
                    "cidade": "olinda",
                    "temp_max_c": 29.5,
                    "temp_min_c": 23.0,
                    "temp_media_c": 26.2,
                    "precipitacao_mm": 10.0,
                    "vento_max_kmh": 20.0,
                    "data_extracao": "2026-12-02T09:00:00+00:00",
                }
            ]
        )
        self.assertEqual(ld.load_neon(df3, engine=engine), 1)

        with engine.connect() as conn:
            total = conn.execute(text("SELECT COUNT(*) FROM clima_historico")).scalar_one()
            self.assertEqual(total, 4)
            precip_atualizada = conn.execute(
                text(
                    "SELECT precipitacao_mm FROM clima_historico "
                    "WHERE data = '2026-11-29' AND cidade = 'recife'"
                )
            ).scalar_one()
            self.assertAlmostEqual(precip_atualizada, 15.4)
            temp_nula = conn.execute(
                text(
                    "SELECT temp_media_c FROM clima_historico "
                    "WHERE data = '2026-11-30' AND cidade = 'recife'"
                )
            ).scalar_one()
            self.assertIsNone(temp_nula)

        engine.dispose()


class TestPrefectConfig(unittest.TestCase):
    def test_prefect_retries_e_cron_schedule(self) -> None:
        from ETL import flow_prefect
        from prefect.schedules import Cron

        self.assertEqual(flow_prefect.extrair_api.retries, 3)
        self.assertEqual(flow_prefect.carregar_mongo.retries, 3)
        self.assertEqual(flow_prefect.extrair_mongo.retries, 3)
        self.assertEqual(flow_prefect.carregar_neon.retries, 3)

        args = flow_prefect.build_arg_parser().parse_args(
            ["--serve", "--cron", "0 6 * * *", "--timezone", "America/Recife", "--cidade", "recife"]
        )
        self.assertTrue(args.serve)
        self.assertFalse(args.ephemeral)
        sched = Cron(args.cron, timezone=args.timezone)
        self.assertEqual(sched.cron, "0 6 * * *")
        self.assertEqual(sched.timezone, "America/Recife")

    def test_prefect_flag_ephemeral_limpa_api_url(self) -> None:
        from io import StringIO
        from ETL import flow_prefect
        from prefect.settings import get_current_settings

        observado: dict[str, object] = {}

        def _fake_pipeline(**kwargs):
            observado["kwargs"] = kwargs
            observado["env_api_url"] = os.getenv("PREFECT_API_URL")
            observado["settings_api_url"] = get_current_settings().api.url
            return 5

        with patch.dict(os.environ, {"PREFECT_API_URL": "http://127.0.0.1:4200/api"}, clear=False):
            with patch.object(flow_prefect, "pipeline_clima", side_effect=_fake_pipeline):
                flow_prefect.main(
                    ["--ephemeral", "--inicio", "2026-01-01", "--fim", "2026-03-31", "--cidade", "recife"]
                )
            self.assertEqual(os.getenv("PREFECT_API_URL"), "http://127.0.0.1:4200/api")

        self.assertIsNone(observado["env_api_url"])
        self.assertIsNone(observado["settings_api_url"])
        self.assertEqual(
            observado["kwargs"],
            {"data_inicio": "2026-01-01", "data_fim": "2026-03-31", "cidade": "recife"},
        )

        # Quando a API local recusa conexão sem --ephemeral, exibe orientação clara em português
        stderr_buf = StringIO()
        erro_api = RuntimeError("Failed to reach API at http://127.0.0.1:4200/api/")
        with patch.object(flow_prefect, "pipeline_clima", side_effect=erro_api):
            with patch("sys.stderr", stderr_buf):
                with self.assertRaises(SystemExit) as cm:
                    flow_prefect.main(["--inicio", "2026-01-01", "--fim", "2026-03-31"])
        self.assertEqual(cm.exception.code, 1)
        msg = stderr_buf.getvalue()
        self.assertIn("prefect.exe server start", msg)
        self.assertIn("--ephemeral", msg)
        self.assertIn("run_etl.py", msg)


class _FakeCursor:
    def __init__(self, rows: list[tuple], description: list[tuple] | None = None) -> None:
        self._rows = list(rows)
        self.description = description or []
        self.executed: list[tuple] = []
        self.fetchall_called = False
        self.fetchmany_sizes: list[int] = []
        self._idx = 0

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def execute(self, query, params=None) -> None:
        self.executed.append((query, params))

    def fetchall(self) -> list[tuple]:
        self.fetchall_called = True
        return list(self._rows)

    def fetchone(self):
        if self._idx < len(self._rows):
            val = self._rows[self._idx]
            self._idx += 1
            return val
        return None

    def fetchmany(self, size: int) -> list[tuple]:
        self.fetchmany_sizes.append(size)
        return list(self._rows[:size])


class _FakeConn:
    def __init__(self, cursor: _FakeCursor) -> None:
        self._cursor = cursor
        self.closed = False

    def cursor(self) -> _FakeCursor:
        return self._cursor

    def close(self) -> None:
        self.closed = True


class TestMCPBancoSegurancaEPerformance(unittest.TestCase):
    def test_allowlist_bloqueia_pii_e_permite_relacoes_analiticas(self) -> None:
        banco = BancoComLimite("postgresql://fake", limite=5)

        consultas_validas = [
            "SELECT * FROM clima_historico ORDER BY data DESC",
            "SELECT data, precipitacao_mm FROM public.clima_historico",
            "SELECT * FROM vw_denuncias_clima WHERE precipitacao_mm > 10",
            (
                "WITH base AS (SELECT data, precipitacao_mm FROM clima_historico) "
                "SELECT * FROM base"
            ),
            (
                "SELECT c.data, v.bairro FROM clima_historico c "
                "INNER JOIN vw_denuncias_clima v ON c.data = v.data"
            ),
        ]
        for q in consultas_validas:
            self.assertTrue(banco._validar_select(q))

        consultas_bloqueadas = [
            'SELECT * FROM "User"',
            "SELECT email, password FROM User",
            "SELECT * FROM Denuncia",
            "SELECT * FROM Notificacao",
            'SELECT * FROM clima_historico JOIN "User" ON 1=1',
            'SELECT * FROM clima_historico, "User"',
            "SELECT * FROM information_schema.tables",
            "SELECT * FROM pg_catalog.pg_tables",
            "DELETE FROM clima_historico",
            "SELECT * FROM clima_historico; DROP TABLE clima_historico",
            "SELECT * FROM clima_historico -- comentario",
            "SELECT 1",
        ]
        for q in consultas_bloqueadas:
            with self.subTest(query=q):
                with self.assertRaises(ValueError):
                    banco._validar_select(q)

        with self.assertRaises(ValueError):
            banco.descrever_tabela("User")
        with self.assertRaises(ValueError):
            banco.contar_linhas("Denuncia")

    def test_bloqueia_vetores_bypass_xml_sistema_table_e_comma_join(self) -> None:
        banco = BancoComLimite("postgresql://fake", limite=5)

        vetores_bypass = [
            # Vetor 1: funções XML, sistema e catálogos pg_* / information_schema
            "SELECT query_to_xml('SELECT * FROM \"User\"', true, true, '') FROM clima_historico",
            "SELECT table_to_xml('User', true, true, '') FROM clima_historico",
            "SELECT schema_to_xml('public', true, true, '') FROM clima_historico",
            "SELECT database_to_xml(true, true, '') FROM clima_historico",
            "SELECT query_to_xml_and_xmlschema('SELECT 1', true, true, '') FROM clima_historico",
            "SELECT table_to_xmlschema('User', true, true, '') FROM clima_historico",
            "SELECT pg_read_file('/etc/passwd') FROM clima_historico",
            "SELECT pg_ls_dir('.') FROM clima_historico",
            "SELECT * FROM pg_stat_activity",
            "SELECT lo_import('/etc/passwd') FROM clima_historico",
            "SELECT dblink('dbname=postgres', 'SELECT 1') FROM clima_historico",
            "SELECT current_setting('data_directory') FROM clima_historico",
            "SELECT set_config('search_path', 'pg_catalog', false) FROM clima_historico",
            "SELECT * FROM pg_roles",
            "SELECT * FROM information_schema.columns",
            # Vetor 2: comando TABLE como shorthand de SELECT * FROM
            'SELECT * FROM (TABLE "User") t JOIN clima_historico c ON true',
            'TABLE "User"',
            # Vetor 3: comma-joins implícitos (inclusive após ')' de subqueries)
            'SELECT * FROM (SELECT 1 FROM clima_historico) a, "User"',
            "SELECT * FROM clima_historico, pg_roles",
            "SELECT * FROM clima_historico c, vw_denuncias_clima v",
            'SELECT * FROM (SELECT * FROM clima_historico, "User") s',
        ]
        for query in vetores_bypass:
            with self.subTest(bypass=query):
                with self.assertRaises(ValueError):
                    banco._validar_select(query)

        # Garante que consultas legítimas com múltiplas CTEs, subqueries, COALESCE e JOIN explícito continuam válidas
        consultas_legitimas = [
            (
                "WITH a AS (SELECT data, cidade FROM clima_historico), "
                "b AS (SELECT data, bairro FROM vw_denuncias_clima) "
                "SELECT a.data, COALESCE(a.cidade, 'recife'), b.bairro "
                "FROM a INNER JOIN b ON a.data = b.data"
            ),
            (
                "SELECT sub.data, COALESCE(sub.precipitacao_mm, 0) "
                "FROM (SELECT data, precipitacao_mm FROM clima_historico WHERE cidade IN ('recife', 'olinda')) sub "
                "LEFT JOIN vw_denuncias_clima v USING (data)"
            ),
        ]
        for query in consultas_legitimas:
            with self.subTest(legitima=query):
                self.assertTrue(banco._validar_select(query))

    def test_bloqueia_lexer_strings_postgres_lateral_e_suporta_extract(self) -> None:
        banco = BancoComLimite("postgresql://fake", limite=5)

        bypasses_lexer_e_lateral = [
            # Dollar-quoting (com tag ASCII, Unicode não-ASCII ou sem tag) tentando esconder subquery em "User"
            "SELECT $q$'$q$ || (SELECT email FROM \"User\" LIMIT 1) || $q$'$q$ FROM clima_historico LIMIT 1",
            "SELECT $é$'$é$ || (SELECT email FROM \"User\" LIMIT 1) || $é$'$é$ FROM clima_historico LIMIT 1",
            "SELECT $$'$$ || (SELECT email FROM \"User\" LIMIT 1) || $$'$$ FROM clima_historico LIMIT 1",
            # Escape string E'...' e barra invertida tentando dessincronizar aspas
            "SELECT E'\\'' || (SELECT email FROM \"User\" LIMIT 1) || E'\\'' FROM clima_historico LIMIT 1",
            "SELECT e'abc' FROM clima_historico",
            "SELECT 'a\\b' FROM clima_historico",
            # Unicode escape string U&'...'
            "SELECT U&'\\0027' || (SELECT email FROM \"User\" LIMIT 1) FROM clima_historico",
            "SELECT u&'teste' FROM clima_historico",
            # LATERAL
            "SELECT * FROM clima_historico c JOIN LATERAL (SELECT 1) t ON true",
            # Subquery maliciosa dentro de EXTRACT deve continuar bloqueada!
            'SELECT EXTRACT(MONTH FROM (SELECT createdAt FROM "User" LIMIT 1)) FROM clima_historico',
            # EXTRACT sem nenhuma relação permitida no FROM externo deve ser rejeitado
            "SELECT EXTRACT(MONTH FROM data)",
        ]
        for query in bypasses_lexer_e_lateral:
            with self.subTest(bypass=query):
                with self.assertRaises(ValueError):
                    banco._validar_select(query)

        consultas_funcoes_from_validas = [
            "SELECT EXTRACT(MONTH FROM data) AS mes, AVG(precipitacao_mm) FROM clima_historico GROUP BY mes",
            "SELECT TRIM(BOTH ' ' FROM cidade) AS cid, COUNT(*) FROM clima_historico GROUP BY cid",
            "SELECT SUBSTRING(cidade FROM 1 FOR 3) AS prefixo FROM clima_historico",
            "SELECT EXTRACT(YEAR FROM data) AS ano, COUNT(*) FROM vw_denuncias_clima GROUP BY ano",
        ]
        for query in consultas_funcoes_from_validas:
            with self.subTest(valida=query):
                self.assertTrue(banco._validar_select(query))

    def test_esquema_completo_usa_uma_unica_conexao_ssl(self) -> None:
        rows = [
            ("clima_historico", "BASE TABLE", "data", "date"),
            ("clima_historico", "BASE TABLE", "cidade", "text"),
            ("vw_denuncias_clima", "VIEW", "precipitacao_mm", "double precision"),
        ]
        cursor = _FakeCursor(rows)
        conn = _FakeConn(cursor)
        banco = BancoNeon("postgresql://fake")

        with patch.object(banco, "_conectar", return_value=conn) as mock_conn:
            esquema = banco.esquema_completo()

        self.assertEqual(mock_conn.call_count, 1)
        self.assertTrue(conn.closed)
        self.assertIn("clima_historico [tabela]: data (date), cidade (text)", esquema)
        self.assertIn("vw_denuncias_clima [view]: precipitacao_mm (double precision)", esquema)

    def test_contar_linhas_usa_uma_unica_conexao_ssl(self) -> None:
        cursor = _FakeCursor([(1,), (42,)])
        conn = _FakeConn(cursor)
        banco = BancoNeon("postgresql://fake")

        with patch.object(banco, "_conectar", return_value=conn) as mock_conn:
            total = banco.contar_linhas("clima_historico")

        self.assertEqual(mock_conn.call_count, 1)
        self.assertEqual(total, 42)
        self.assertTrue(conn.closed)

    def test_banco_com_limite_usa_fetchmany_e_sinaliza_truncamento(self) -> None:
        desc = [("data",), ("precipitacao_mm",)]
        # 4 linhas para limite=3 => truncado=True
        cursor_trunc = _FakeCursor(
            [("2026-11-28", 0.0), ("2026-11-29", 5.0), ("2026-11-30", 12.0), ("2026-12-01", 2.0)],
            description=desc,
        )
        banco = BancoComLimite("postgresql://fake", limite=3)
        with patch.object(banco, "_conectar", return_value=_FakeConn(cursor_trunc)):
            res = banco.consultar("SELECT data, precipitacao_mm FROM clima_historico")

        self.assertFalse(cursor_trunc.fetchall_called)
        self.assertEqual(cursor_trunc.fetchmany_sizes, [4])
        self.assertTrue(res["truncado"])
        self.assertEqual(res["total_retornado"], 3)
        self.assertEqual(res["limite"], 3)
        self.assertIsNotNone(res["aviso"])

        # 2 linhas para limite=3 => truncado=False
        cursor_ok = _FakeCursor([("2026-11-28", 0.0), ("2026-11-29", 5.0)], description=desc)
        with patch.object(banco, "_conectar", return_value=_FakeConn(cursor_ok)):
            res_ok = banco.consultar("SELECT data, precipitacao_mm FROM clima_historico")

        self.assertFalse(cursor_ok.fetchall_called)
        self.assertFalse(res_ok["truncado"])
        self.assertEqual(res_ok["total_retornado"], 2)
        self.assertIsNone(res_ok["aviso"])


class TestSyntaxAllDataFiles(unittest.TestCase):
    def test_servidor_mcp_wiring(self) -> None:
        from MCP import servidor

        self.assertEqual(servidor.gemini.modelo, "gemini-2.5-flash")
        self.assertEqual(
            servidor.banco.tabelas_permitidas,
            ("clima_historico", "vw_denuncias_clima"),
        )
        self.assertEqual(servidor.banco.limite, 10)

    def test_compile_all_python_files(self) -> None:
        alvos = [
            *sorted((REPO_ROOT / "ETL").glob("*.py")),
            REPO_ROOT / "ETL" / "spark_example" / "transform_spark.py",
            *sorted((REPO_ROOT / "MCP").glob("*.py")),
            REPO_ROOT / "dashboard" / "app.py",
        ]
        for arquivo in alvos:
            with self.subTest(arquivo=str(arquivo)):
                py_compile.compile(str(arquivo), doraise=True)


if __name__ == "__main__":
    unittest.main()
