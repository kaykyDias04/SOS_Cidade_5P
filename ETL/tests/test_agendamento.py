"""O servidor do Prefect precisa conseguir criar as execuções agendadas da pipeline."""

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import textwrap
import unittest

# Roda em outro processo porque o Prefect lê PREFECT_HOME ao ser importado.
AGENDAR_EM_BANCO_TEMPORARIO = textwrap.dedent(
    """
    import asyncio

    from prefect.server import models, schemas
    from prefect.server.database import provide_database_interface


    async def main():
        db = provide_database_interface()
        await db.create_db()
        async with db.session_context(begin_transaction=True) as sessao:
            fluxo = await models.flows.create_flow(
                session=sessao, flow=schemas.core.Flow(name="teste")
            )
            deployment = await models.deployments.create_deployment(
                session=sessao,
                deployment=schemas.core.Deployment(name="diario", flow_id=fluxo.id),
            )
            await models.deployments.create_deployment_schedules(
                session=sessao,
                deployment_id=deployment.id,
                schedules=[
                    schemas.actions.DeploymentScheduleCreate(
                        schedule=schemas.schedules.CronSchedule(
                            cron="0 6 * * *", timezone="America/Recife"
                        ),
                        active=True,
                    )
                ],
            )
            criadas = await models.deployments.schedule_runs(
                session=sessao, deployment_id=deployment.id
            )
        print(f"EXECUCOES_AGENDADAS={len(criadas)}")


    asyncio.run(main())
    """
)


class TestAgendamentoDoPrefect(unittest.TestCase):
    def test_cron_diario_gera_execucoes_agendadas(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as casa:
            ambiente = {**os.environ, "PREFECT_HOME": casa, "PYTHONIOENCODING": "utf-8"}
            for variavel in (
                "PREFECT_API_URL",
                "PREFECT_API_DATABASE_CONNECTION_URL",
                "PREFECT_SERVER_DATABASE_CONNECTION_URL",
            ):
                ambiente.pop(variavel, None)

            resultado = subprocess.run(
                [sys.executable, "-c", AGENDAR_EM_BANCO_TEMPORARIO],
                cwd=casa,
                env=ambiente,
                stdin=subprocess.DEVNULL,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=300,
            )

        self.assertEqual(resultado.returncode, 0, resultado.stderr[-1500:])
        quantidade = resultado.stdout.rsplit("EXECUCOES_AGENDADAS=", 1)[-1].strip()
        self.assertGreater(int(quantidade), 0)


if __name__ == "__main__":
    unittest.main()
