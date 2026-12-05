from __future__ import annotations

from datetime import datetime, timezone
import re
import sqlite3
from typing import Any

import pandas as pd
from pymongo import MongoClient
from pymongo.server_api import ServerApi
from sqlalchemy import bindparam, create_engine, text
from sqlalchemy.engine import Connection, Engine

try:
    from ETL import config
except ModuleNotFoundError:
    import config


_IDENTIFICADOR_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_COLUNAS_CARGA: tuple[str, ...] = (
    "data",
    "cidade",
    "temp_max_c",
    "temp_min_c",
    "temp_media_c",
    "precipitacao_mm",
    "vento_max_kmh",
    "data_extracao",
)


def _validar_identificador(nome: str) -> str:
    if not nome or not _IDENTIFICADOR_RE.match(nome):
        raise ValueError(f"Nome de tabela SQL inválido: {nome!r}.")
    return nome


def _valor_sql(valor: Any) -> Any:
    """Converte NaN/NaT/pd.NA para None (NULL no SQL), preservando demais valores."""
    if valor is None:
        return None
    try:
        if pd.isna(valor):
            return None
    except (TypeError, ValueError):
        pass
    if isinstance(valor, pd.Timestamp):
        return valor.to_pydatetime()
    return valor


class Load:
    def __init__(
        self,
        mongo_uri: str | None = None,
        neon_url: str | None = None,
    ) -> None:
        self.mongo_uri = mongo_uri if mongo_uri is not None else config.MONGODB_URI
        self.neon_url = neon_url if neon_url is not None else config.NEON_DATABASE_URL
        self._client: MongoClient | None = None

    @property
    def client(self) -> MongoClient:
        """Inicializa o cliente MongoDB sob demanda (lazy), apenas nas cargas Bronze."""
        if self._client is None:
            if not self.mongo_uri:
                raise ValueError(
                    "Variável MONGODB_URI não definida no `.env` (raiz ou ETL/.env)."
                )
            self._client = MongoClient(self.mongo_uri, server_api=ServerApi("1"))
        return self._client

    def close(self) -> None:
        """Encerra a conexão com o MongoDB, caso tenha sido aberta."""
        if self._client is not None:
            self._client.close()
            self._client = None

    def load_mongo(
        self,
        data: dict,
        db_name: str = config.MONGO_DB,
        collection_name: str = config.MONGO_COLLECTION,
    ) -> None:
        """Insere o resultado bruto da API no MongoDB sem apagar cargas anteriores."""
        if not data.get("data_extracao"):
            data["data_extracao"] = datetime.now(timezone.utc).isoformat()

        collection = self.client[db_name][collection_name]
        # Cópia rasa evita que o ObjectId mutável afete referências externas
        collection.insert_one(dict(data))

        print(
            f"Dados inseridos com sucesso na coleção '{collection_name}' "
            f"(data_extracao={data['data_extracao']})!"
        )

    @staticmethod
    def garantir_tabela_neon(conn: Connection, nome_tabela: str) -> None:
        """Cria a tabela `clima_historico` de forma defensiva e migra tabelas legadas sem PK.

        Contrato alinhado com o backend Prisma:
        - `data DATE NOT NULL`
        - `cidade TEXT NOT NULL DEFAULT 'recife'`
        - `temp_max_c`, `temp_min_c`, `temp_media_c`, `precipitacao_mm`, `vento_max_kmh` `DOUBLE PRECISION`
        - `data_extracao TIMESTAMPTZ`
        - `PRIMARY KEY (data, cidade)` + índice `(cidade, data)`
        """
        tabela = _validar_identificador(nome_tabela)
        dialeto = conn.dialect.name

        if dialeto == "postgresql":
            conn.execute(
                text(
                    f"""
                    CREATE TABLE IF NOT EXISTS "{tabela}" (
                        data DATE NOT NULL,
                        cidade TEXT NOT NULL DEFAULT 'recife',
                        temp_max_c DOUBLE PRECISION,
                        temp_min_c DOUBLE PRECISION,
                        temp_media_c DOUBLE PRECISION,
                        precipitacao_mm DOUBLE PRECISION,
                        vento_max_kmh DOUBLE PRECISION,
                        data_extracao TIMESTAMPTZ,
                        PRIMARY KEY (data, cidade)
                    )
                    """
                )
            )

            # Upgrade defensivo caso a tabela já existisse de cargas antigas (df.to_sql)
            conn.execute(
                text(f'ALTER TABLE "{tabela}" ADD COLUMN IF NOT EXISTS data_extracao TIMESTAMPTZ')
            )
            conn.execute(
                text(
                    f"""
                    UPDATE "{tabela}"
                    SET cidade = 'recife'
                    WHERE cidade IS NULL OR BTRIM(cidade) = ''
                    """
                )
            )
            conn.execute(
                text(
                    f'ALTER TABLE "{tabela}" ALTER COLUMN cidade SET DEFAULT \'recife\''
                )
            )
            conn.execute(
                text(f'ALTER TABLE "{tabela}" ALTER COLUMN cidade SET NOT NULL')
            )
            conn.execute(
                text(f'ALTER TABLE "{tabela}" ALTER COLUMN data SET NOT NULL')
            )

            tipo_extracao = conn.execute(
                text(
                    """
                    SELECT data_type
                    FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = :tabela
                      AND column_name = 'data_extracao'
                    """
                ),
                {"tabela": tabela},
            ).scalar_one_or_none()

            if tipo_extracao in ("text", "character varying"):
                conn.execute(
                    text(
                        f"""
                        ALTER TABLE "{tabela}"
                        ALTER COLUMN data_extracao TYPE TIMESTAMPTZ
                        USING NULLIF(BTRIM(data_extracao), '')::timestamptz
                        """
                    )
                )

            tem_pk = conn.execute(
                text(
                    """
                    SELECT EXISTS (
                        SELECT 1
                        FROM pg_constraint c
                        JOIN pg_class t ON t.oid = c.conrelid
                        JOIN pg_namespace n ON n.oid = t.relnamespace
                        WHERE n.nspname = current_schema()
                          AND t.relname = :tabela
                          AND c.contype = 'p'
                    )
                    """
                ),
                {"tabela": tabela},
            ).scalar_one()

            if not tem_pk:
                # Remove eventuais duplicatas antigas mantendo o registro mais recente
                conn.execute(
                    text(
                        f"""
                        DELETE FROM "{tabela}" a
                        USING "{tabela}" b
                        WHERE a.ctid < b.ctid
                          AND a.data = b.data
                          AND a.cidade = b.cidade
                        """
                    )
                )
                conn.execute(
                    text(
                        f'ALTER TABLE "{tabela}" ADD PRIMARY KEY (data, cidade)'
                    )
                )

            conn.execute(
                text(
                    f'CREATE INDEX IF NOT EXISTS "idx_{tabela}_cidade_data" '
                    f'ON "{tabela}" (cidade, data)'
                )
            )
        else:
            # Compatível com SQLite para testes unitários locais de idempotência/UPSERT
            conn.execute(
                text(
                    f"""
                    CREATE TABLE IF NOT EXISTS "{tabela}" (
                        data DATE NOT NULL,
                        cidade TEXT NOT NULL DEFAULT 'recife',
                        temp_max_c REAL,
                        temp_min_c REAL,
                        temp_media_c REAL,
                        precipitacao_mm REAL,
                        vento_max_kmh REAL,
                        data_extracao TEXT,
                        PRIMARY KEY (data, cidade)
                    )
                    """
                )
            )
            conn.execute(
                text(
                    f'CREATE INDEX IF NOT EXISTS "idx_{tabela}_cidade_data" '
                    f'ON "{tabela}" (cidade, data)'
                )
            )

    def load_neon(
        self,
        df: pd.DataFrame,
        nome_tabela: str = config.NEON_TABLE,
        engine: Engine | None = None,
    ) -> int:
        """Persiste o DataFrame no NeonDB de forma 100% idempotente (UPSERT).

        Usa `CREATE TABLE IF NOT EXISTS ... PRIMARY KEY (data, cidade)` +
        `INSERT ... ON CONFLICT (data, cidade) DO UPDATE SET ...`, preservando o
        histórico acumulado e validando a volumetria apenas no recorte carregado.
        """
        tabela = _validar_identificador(nome_tabela)

        if df is None or df.empty:
            raise ValueError("DataFrame vazio: nenhum registro para carregar no NeonDB.")

        colunas_faltantes = [c for c in ("data", "cidade") if c not in df.columns]
        if colunas_faltantes:
            raise ValueError(
                f"DataFrame sem colunas obrigatórias para chave primária: {colunas_faltantes}."
            )

        if df["data"].isna().any():
            raise ValueError("DataFrame contém valores nulos na coluna 'data'.")

        if df.duplicated(subset=["data", "cidade"]).any():
            raise ValueError(
                "DataFrame contém chaves duplicadas em (data, cidade) antes da carga no NeonDB."
            )

        registros: list[dict[str, Any]] = []
        for row in df.to_dict(orient="records"):
            registro: dict[str, Any] = {}
            for col in _COLUNAS_CARGA:
                valor = _valor_sql(row.get(col))
                if col == "cidade":
                    valor = str(valor or "recife").strip().lower() or "recife"
                registro[col] = valor
            registros.append(registro)

        created_engine = False
        if engine is None:
            if not self.neon_url:
                raise ValueError(
                    "Variável NEON_DATABASE_URL não definida no `.env` (raiz ou ETL/.env)."
                )
            engine = create_engine(self.neon_url, pool_pre_ping=True)
            created_engine = True

        upsert_sql = text(
            f"""
            INSERT INTO "{tabela}" (
                data,
                cidade,
                temp_max_c,
                temp_min_c,
                temp_media_c,
                precipitacao_mm,
                vento_max_kmh,
                data_extracao
            ) VALUES (
                :data,
                :cidade,
                :temp_max_c,
                :temp_min_c,
                :temp_media_c,
                :precipitacao_mm,
                :vento_max_kmh,
                :data_extracao
            )
            ON CONFLICT (data, cidade) DO UPDATE SET
                temp_max_c = EXCLUDED.temp_max_c,
                temp_min_c = EXCLUDED.temp_min_c,
                temp_media_c = EXCLUDED.temp_media_c,
                precipitacao_mm = EXCLUDED.precipitacao_mm,
                vento_max_kmh = EXCLUDED.vento_max_kmh,
                data_extracao = EXCLUDED.data_extracao
            """
        )

        recorte_sql = text(
            f'SELECT COUNT(*) FROM "{tabela}" WHERE cidade = :cidade AND data IN :datas'
        ).bindparams(bindparam("datas", expanding=True))

        try:
            with engine.begin() as conn:
                self.garantir_tabela_neon(conn, tabela)
                conn.execute(upsert_sql, registros)

                # Valida volumetria apenas no recorte (cidade, datas carregadas)
                datas_por_cidade: dict[str, list[Any]] = {}
                for reg in registros:
                    datas_por_cidade.setdefault(reg["cidade"], []).append(reg["data"])

                total_recorte_confirmado = 0
                for cidade_item, datas_item in datas_por_cidade.items():
                    datas_unicas = list(dict.fromkeys(datas_item))
                    qtd = int(
                        conn.execute(
                            recorte_sql,
                            {"cidade": cidade_item, "datas": datas_unicas},
                        ).scalar_one()
                    )
                    total_recorte_confirmado += qtd

                # Levantar a exceção ainda dentro da transação desfaz o lote inteiro.
                if total_recorte_confirmado != len(registros):
                    raise ValueError(
                        f"Divergência na carga do NeonDB: lote tinha {len(registros)} linhas, "
                        f"mas apenas {total_recorte_confirmado} foram confirmadas no recorte da tabela "
                        f"'{tabela}'. Nenhuma alteração foi gravada."
                    )

                total_acumulado = int(
                    conn.execute(text(f'SELECT COUNT(*) FROM "{tabela}"')).scalar_one()
                )
        finally:
            if created_engine:
                engine.dispose()

        print(
            f"UPSERT concluído na tabela '{tabela}' do NeonDB! "
            f"(Lote enviado: {len(registros)} -> confirmados no recorte: {total_recorte_confirmado} | "
            f"histórico acumulado total na tabela: {total_acumulado})"
        )
        return total_recorte_confirmado

    def load_sqlite(
        self,
        df: pd.DataFrame,
        nome_banco: str = "clima.db",
        nome_tabela: str = config.NEON_TABLE,
    ) -> None:
        """Salva o DataFrame transformado em uma tabela SQLite local (uso auxiliar)."""
        conn = sqlite3.connect(nome_banco)
        try:
            df.to_sql(nome_tabela, conn, if_exists="replace", index=False)
        finally:
            conn.close()

        print(
            f"Dados salvos com sucesso na tabela '{nome_tabela}' "
            f"do banco '{nome_banco}'!"
        )
