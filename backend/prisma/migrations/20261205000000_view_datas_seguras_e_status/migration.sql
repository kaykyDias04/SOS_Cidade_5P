-- Tabelas criadas por cargas antigas (df.to_sql) não tinham a coluna que o ETL e o Prisma usam.
ALTER TABLE "clima_historico" ADD COLUMN IF NOT EXISTS "data_extracao" TIMESTAMPTZ(6);

-- Grafia única da situação (o app mobile gravava "Resolvido").
UPDATE "Denuncia" SET "situacao" = 'Finalizada'
WHERE lower(btrim("situacao")) IN ('finalizada', 'resolvido') AND "situacao" <> 'Finalizada';

UPDATE "Denuncia" SET "situacao" = 'Em Andamento'
WHERE lower(btrim("situacao")) = 'em andamento' AND "situacao" <> 'Em Andamento';

-- Recria a view para que uma data impossível (ex.: 2026-02-31) caia na data de registro
-- em vez de fazer to_date falhar e derrubar a consulta inteira.
CREATE OR REPLACE VIEW "vw_denuncias_clima" AS
WITH denuncias_iso AS (
    SELECT
        d.*,
        CASE
            WHEN d."dataOcorrencia" ~ '^[12]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
                THEN d."dataOcorrencia"
            WHEN d."dataOcorrencia" ~ '^(0[1-9]|[12]\d|3[01])/(0[1-9]|1[0-2])/[12]\d{3}$'
                THEN substr(d."dataOcorrencia", 7, 4) || '-' || substr(d."dataOcorrencia", 4, 2) || '-' || substr(d."dataOcorrencia", 1, 2)
        END AS data_iso
    FROM "Denuncia" d
),
denuncias_normalizadas AS (
    SELECT
        d."id" AS denuncia_id,
        d."tipoDenuncia" AS tipo_denuncia,
        d."bairroOcorrencia" AS bairro_ocorrencia,
        d."situacao" AS situacao,
        CASE
            WHEN d.data_iso IS NULL
                THEN (d."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Recife')::date
            WHEN substr(d.data_iso, 9, 2)::int <= date_part(
                    'day',
                    make_date(substr(d.data_iso, 1, 4)::int, substr(d.data_iso, 6, 2)::int, 1) + interval '1 month - 1 day'
                 )::int
                THEN make_date(substr(d.data_iso, 1, 4)::int, substr(d.data_iso, 6, 2)::int, substr(d.data_iso, 9, 2)::int)
            ELSE (d."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Recife')::date
        END AS data_referencia,
        'recife'::text AS cidade
    FROM denuncias_iso d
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
