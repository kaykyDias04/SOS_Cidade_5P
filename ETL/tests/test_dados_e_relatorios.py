"""Carga no Neon, derivação de URL, painel Streamlit e relatórios de qualidade do CI."""

from __future__ import annotations

from datetime import date
import importlib.util
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

import pandas as pd
from sqlalchemy import create_engine, text

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from ETL import config  # noqa: E402
from ETL.load import Load  # noqa: E402


def _importar(nome: str, caminho: Path):
    spec = importlib.util.spec_from_file_location(nome, caminho)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


metricas = _importar(
    "metricas_relatorios",
    REPO_ROOT / ".github" / "actions" / "gerar-relatorios" / "metricas_relatorios.py",
)


def _linha(dia: int, precipitacao: float) -> dict:
    return {
        "data": date(2026, 11, dia),
        "cidade": "recife",
        "temp_max_c": 31.0,
        "temp_min_c": 24.0,
        "temp_media_c": 27.5,
        "precipitacao_mm": precipitacao,
        "vento_max_kmh": 18.0,
        "data_extracao": "2026-12-01T09:00:00+00:00",
    }


class TestVolumetriaAntesDoCommit(unittest.TestCase):
    def test_divergencia_desfaz_a_carga_inteira(self) -> None:
        engine = create_engine("sqlite:///:memory:")
        ld = Load(mongo_uri=None, neon_url="sqlite:///:memory:")
        ld.load_neon(pd.DataFrame([_linha(27, 1.0)]), engine=engine)
        with engine.begin() as conn:
            conn.execute(
                text(
                    "CREATE TRIGGER perde_linha AFTER INSERT ON clima_historico "
                    "WHEN NEW.data = '2026-11-28' "
                    "BEGIN DELETE FROM clima_historico WHERE data = NEW.data; END"
                )
            )

        with self.assertRaisesRegex(ValueError, "Divergência"):
            ld.load_neon(pd.DataFrame([_linha(27, 99.0), _linha(28, 2.0)]), engine=engine)

        with engine.connect() as conn:
            linhas = conn.execute(text("SELECT precipitacao_mm FROM clima_historico")).fetchall()
        engine.dispose()
        self.assertEqual([tuple(l) for l in linhas], [(1.0,)])


class _Resultado:
    def __init__(self, valor) -> None:
        self.valor = valor

    def scalar_one_or_none(self):
        return self.valor

    def scalar_one(self):
        return self.valor


class _ConexaoPostgresAntiga:
    """Tabela criada pelo antigo `df.to_sql`: sem `data_extracao` e sem chave primária."""

    class dialect:
        name = "postgresql"

    def __init__(self) -> None:
        self.comandos: list[str] = []

    def execute(self, comando, parametros=None):
        sql = " ".join(str(comando).split())
        self.comandos.append(sql)
        if sql.startswith("SELECT EXISTS"):
            return _Resultado(False)
        return _Resultado(None)


class TestTabelaAntigaNoNeon(unittest.TestCase):
    def test_acrescenta_data_extracao_que_o_upsert_exige(self) -> None:
        conexao = _ConexaoPostgresAntiga()
        Load.garantir_tabela_neon(conexao, "clima_historico")
        self.assertIn(
            'ALTER TABLE "clima_historico" ADD COLUMN IF NOT EXISTS data_extracao TIMESTAMPTZ',
            conexao.comandos,
        )

    def test_migration_do_backend_tambem_acrescenta_a_coluna(self) -> None:
        migrations = REPO_ROOT / "backend" / "prisma" / "migrations"
        sql = "\n".join(p.read_text(encoding="utf-8") for p in migrations.glob("*/migration.sql"))
        self.assertIn('ADD COLUMN IF NOT EXISTS "data_extracao"', sql)


class TestUrlSemParametrosDoPrisma(unittest.TestCase):
    URL = "postgresql://u:p%40ss@host/db?pgbouncer=true&sslmode=require&connection_limit=1&pool_timeout=10&schema=public&connect_timeout=5"

    def test_psycopg2_descarta_parametros_incompativeis_com_libpq(self) -> None:
        self.assertEqual(
            config.normalize_psycopg2_neon_url(self.URL),
            "postgresql://u:p%40ss@host/db?sslmode=require&connect_timeout=5",
        )

    def test_sqlalchemy_tambem_descarta(self) -> None:
        self.assertEqual(
            config.normalize_sqlalchemy_neon_url("postgres://u:p@host/db?pgbouncer=true"),
            "postgresql+psycopg://u:p@host/db",
        )


class TestPainel(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.app = _importar("dashboard_app", REPO_ROOT / "dashboard" / "app.py")

    def test_precipitacao_toda_nula_nao_vira_zero(self) -> None:
        self.assertTrue(pd.isna(self.app.precipitacao_total(pd.Series([None, None], dtype="float64"))))
        self.assertTrue(pd.isna(self.app.precipitacao_total(pd.Series([None, None], dtype="object"))))
        self.assertEqual(self.app.precipitacao_total(pd.Series([0.0, None])), 0.0)

    def test_erro_de_carga_nao_exibe_a_excecao(self) -> None:
        segredo = "postgresql://usuario:senha-secreta@host/db"
        with patch.object(self.app, "carregar_dados_neon", side_effect=RuntimeError(segredo)), patch.object(
            self.app.st, "error"
        ) as erro, self.assertLogs(level="ERROR"):
            self.app.main()
        self.assertNotIn("senha-secreta", str(erro.call_args))


class TestRelatoriosCI(unittest.TestCase):
    BACKLOG_OK = {"disponivel": True, "total": 2, "automatizados": 2, "taxa": 100.0, "pendentes": []}
    PIPE_OK = {"disponivel": True, "total_runs": 5, "sucessos": 5, "taxa": 100.0, "dias": 7}

    def _xml(self, pasta: str, casos: str) -> dict:
        (Path(pasta) / "api.xml").write_text(f"<testsuite>{casos}</testsuite>", encoding="utf-8")
        return metricas.coletar_metricas_xml(pasta)

    def test_sem_token_a_pipeline_fica_indisponivel(self) -> None:
        with patch.dict(os.environ, {"GITHUB_TOKEN": ""}):
            pipe = metricas.coletar_taxa_pipeline_7_dias()
        self.assertFalse(pipe["disponivel"])
        self.assertIsNone(pipe["taxa"])

    def test_erro_de_api_fica_indisponivel(self) -> None:
        with patch.dict(os.environ, {"GITHUB_TOKEN": "falso"}), patch.object(
            metricas.urllib.request, "urlopen", side_effect=OSError("sem rede")
        ):
            pipe = metricas.coletar_taxa_pipeline_7_dias()
        self.assertFalse(pipe["disponivel"])
        self.assertIsNone(pipe["taxa"])

    def test_zero_execucoes_fica_indisponivel(self) -> None:
        class _Resposta:
            def __enter__(self):
                return self

            def __exit__(self, *_):
                return False

            def read(self):
                return b'{"workflow_runs": []}'

        with patch.dict(os.environ, {"GITHUB_TOKEN": "falso"}), patch.object(
            metricas.urllib.request, "urlopen", return_value=_Resposta()
        ):
            pipe = metricas.coletar_taxa_pipeline_7_dias()
        self.assertFalse(pipe["disponivel"])
        self.assertIsNone(pipe["taxa"])

    def test_plano_ausente_nao_inventa_cobertura(self) -> None:
        backlog = metricas.coletar_cobertura_backlog("nao-existe.md")
        self.assertFalse(backlog["disponivel"])
        self.assertIsNone(backlog["taxa"])

    def test_zero_testes_nao_e_verde_nem_amarelo(self) -> None:
        with tempfile.TemporaryDirectory() as pasta:
            xml = metricas.coletar_metricas_xml(pasta)
        semaforo = metricas.calcular_semaforo(xml, self.BACKLOG_OK, self.PIPE_OK)
        self.assertIsNone(xml["taxa_geral"])
        self.assertEqual(semaforo["status"], "INDISPONÍVEL")
        self.assertNotIn("passaram", semaforo["motivo"])

    def test_testes_pulados_nao_contam_como_aprovados(self) -> None:
        with tempfile.TemporaryDirectory() as pasta:
            xml = self._xml(pasta, '<testcase name="a"><skipped/></testcase>')
        self.assertEqual((xml["total"], xml["passaram"], xml["pulados"]), (0, 0, 1))
        self.assertIsNone(xml["taxa_geral"])

    def test_pipeline_indisponivel_impede_o_verde(self) -> None:
        with tempfile.TemporaryDirectory() as pasta:
            xml = self._xml(pasta, '<testcase name="a"/>')
        with patch.dict(os.environ, {"GITHUB_TOKEN": ""}):
            pipe = metricas.coletar_taxa_pipeline_7_dias()
        semaforo = metricas.calcular_semaforo(xml, self.BACKLOG_OK, pipe)
        self.assertEqual(semaforo["status"], "AMARELO")
        self.assertIn("indisponível", semaforo["motivo"])

    def test_relatorios_escapam_html_e_mostram_indisponivel(self) -> None:
        with tempfile.TemporaryDirectory() as pasta:
            xml = self._xml(
                pasta,
                '<testcase name="&lt;script&gt;x&lt;/script&gt;" classname="&lt;img&gt;">'
                '<failure message="&lt;b onload=1&gt;"/></testcase>',
            )
            with patch.dict(os.environ, {"GITHUB_TOKEN": ""}):
                pipe = metricas.coletar_taxa_pipeline_7_dias()
            semaforo = metricas.calcular_semaforo(xml, self.BACKLOG_OK, pipe)
            tecnico = metricas.gerar_relatorio_tecnico_html(
                xml, self.BACKLOG_OK, pipe, semaforo, str(Path(pasta) / "out" / "t.html")
            )
            negocio = metricas.gerar_relatorio_negocio_html(
                xml, self.BACKLOG_OK, pipe, semaforo, str(Path(pasta) / "out" / "n.html")
            )
            html_tecnico = Path(tecnico).read_text(encoding="utf-8")
            html_negocio = Path(negocio).read_text(encoding="utf-8")
        for cru in ("<script>x", "<img>", "<b onload"):
            self.assertNotIn(cru, html_tecnico)
        self.assertIn("&lt;script&gt;", html_tecnico)
        self.assertIn("indisponível", html_tecnico)
        self.assertIn("indisponível", html_negocio)
        self.assertNotIn("100% automatizados e validados", html_negocio)


if __name__ == "__main__":
    unittest.main()
