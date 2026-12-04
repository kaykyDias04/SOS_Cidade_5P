-- CreateTable (defensiva: suporta Postgres zerado no CI e NeonDB já populado)
CREATE TABLE IF NOT EXISTS "clima_historico" (
    "data" DATE NOT NULL,
    "cidade" TEXT NOT NULL DEFAULT 'recife',
    "temp_max_c" DOUBLE PRECISION,
    "temp_min_c" DOUBLE PRECISION,
    "temp_media_c" DOUBLE PRECISION,
    "precipitacao_mm" DOUBLE PRECISION,
    "vento_max_kmh" DOUBLE PRECISION,
    "data_extracao" TIMESTAMPTZ(6),

    CONSTRAINT "clima_historico_pkey" PRIMARY KEY ("data", "cidade")
);

-- Adequação defensiva caso "clima_historico" já existisse antes desta migration (ex.: df.to_sql no NeonDB)
DO $$
DECLARE
    col_type TEXT;
    has_pk BOOLEAN;
BEGIN
    UPDATE "clima_historico"
    SET "cidade" = 'recife'
    WHERE "cidade" IS NULL OR btrim("cidade") = '';

    ALTER TABLE "clima_historico" ALTER COLUMN "cidade" SET DEFAULT 'recife';
    ALTER TABLE "clima_historico" ALTER COLUMN "cidade" SET NOT NULL;

    SELECT data_type INTO col_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'clima_historico'
      AND column_name = 'data';

    IF col_type IS NOT NULL AND col_type <> 'date' THEN
        ALTER TABLE "clima_historico"
            ALTER COLUMN "data" TYPE DATE USING ("data"::date);
    END IF;
    ALTER TABLE "clima_historico" ALTER COLUMN "data" SET NOT NULL;

    SELECT data_type INTO col_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'clima_historico'
      AND column_name = 'data_extracao';

    IF col_type IS NOT NULL AND col_type <> 'timestamp with time zone' THEN
        ALTER TABLE "clima_historico"
            ALTER COLUMN "data_extracao" TYPE TIMESTAMPTZ(6)
            USING (
                CASE
                    WHEN "data_extracao" IS NULL OR btrim("data_extracao"::text) = '' THEN NULL
                    ELSE "data_extracao"::timestamptz
                END
            );
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public."clima_historico"'::regclass
          AND contype = 'p'
    ) INTO has_pk;

    IF NOT has_pk THEN
        DELETE FROM "clima_historico" a
        USING "clima_historico" b
        WHERE a.ctid < b.ctid
          AND a."data" = b."data"
          AND a."cidade" = b."cidade";

        ALTER TABLE "clima_historico"
            ADD CONSTRAINT "clima_historico_pkey" PRIMARY KEY ("data", "cidade");
    END IF;
END $$;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "idx_clima_historico_cidade_data"
    ON "clima_historico" ("cidade", "data");

-- CreateView: visão analítica anonimizada (sem User, sem PII, sem imagens ou protocolo)
CREATE OR REPLACE VIEW "vw_denuncias_clima" AS
WITH denuncias_normalizadas AS (
    SELECT
        d."id" AS denuncia_id,
        d."tipoDenuncia" AS tipo_denuncia,
        d."bairroOcorrencia" AS bairro_ocorrencia,
        d."situacao" AS situacao,
        CASE
            WHEN d."dataOcorrencia" ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
                THEN to_date(d."dataOcorrencia", 'YYYY-MM-DD')
            WHEN d."dataOcorrencia" ~ '^(0[1-9]|[12]\d|3[01])/(0[1-9]|1[0-2])/\d{4}$'
                THEN to_date(d."dataOcorrencia", 'DD/MM/YYYY')
            ELSE (d."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Recife')::date
        END AS data_referencia,
        'recife'::text AS cidade
    FROM "Denuncia" d
)
SELECT
    dn.denuncia_id,
    dn.tipo_denuncia,
    dn.bairro_ocorrencia,
    dn.situacao,
    dn.data_referencia,
    dn.cidade,
    c."temp_max_c",
    c."temp_min_c",
    c."temp_media_c",
    c."precipitacao_mm",
    c."vento_max_kmh",
    CASE
        WHEN c."precipitacao_mm" IS NULL THEN NULL
        ELSE (c."precipitacao_mm" > 0)
    END AS choveu,
    CASE
        WHEN c."precipitacao_mm" IS NULL THEN NULL
        ELSE (c."precipitacao_mm" >= 20)
    END AS alerta_chuva
FROM denuncias_normalizadas dn
LEFT JOIN "clima_historico" c
    ON c."data" = dn.data_referencia
   AND lower(c."cidade") = lower(dn.cidade);
