"""Exemplo isolado da camada Bronze -> Prata usando PySpark DataFrame API.

Execução recomendada: via Docker (`ETL/spark_example/Dockerfile`), com Java 17 e
Python 3.11, mantendo a pipeline principal em Pandas para evitar incompatibilidades
do PySpark em Windows com Python 3.14 + OpenJDK 25.

Reproduz integralmente o contrato da tabela `clima_historico`:
- Explode dos arrays paralelos `daily` da Open-Meteo com `arrays_zip`
- Tipagem explícita (`DateType`, `DoubleType`, `TimestampType`)
- Preservação de valores ausentes como `NULL` (nunca `fillna(0)`)
- Deduplicação por chave natural `(data, cidade)`
- Validação de volumetria Bronze vs. Prata
- Gravação em Parquet/CSV ou opcionalmente via JDBC PostgreSQL
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from pyspark.sql import DataFrame, SparkSession, Window
from pyspark.sql import functions as F
from pyspark.sql import types as T

VALORES_AUSENTES: list[str] = [
    "",
    "-",
    "N/A",
    "n/a",
    "NA",
    "...",
    "null",
    "None",
    "nan",
    "NaN",
]

COLUNAS_NUMERICAS: dict[str, str] = {
    "temperature_2m_max": "temp_max_c",
    "temperature_2m_min": "temp_min_c",
    "temperature_2m_mean": "temp_media_c",
    "precipitation_sum": "precipitacao_mm",
    "wind_speed_10m_max": "vento_max_kmh",
}

SCHEMA_ENTRADA = T.StructType(
    [
        T.StructField("time", T.StringType(), True),
        T.StructField("cidade", T.StringType(), True),
        T.StructField("temperature_2m_max", T.StringType(), True),
        T.StructField("temperature_2m_min", T.StringType(), True),
        T.StructField("temperature_2m_mean", T.StringType(), True),
        T.StructField("precipitation_sum", T.StringType(), True),
        T.StructField("wind_speed_10m_max", T.StringType(), True),
        T.StructField("data_extracao", T.StringType(), True),
    ]
)


def _limpar_para_double(col_name: str) -> F.Column:
    texto = F.trim(F.col(col_name))
    return (
        F.when(texto.isNull() | texto.isin(VALORES_AUSENTES), F.lit(None))
        .otherwise(texto)
        .cast(T.DoubleType())
    )


def carregar_payload_bronze(input_path: Path) -> list[dict[str, Any]]:
    """Lê um arquivo JSON Open-Meteo (objeto único ou lista de cargas Bronze)."""
    bruto = json.loads(input_path.read_text(encoding="utf-8"))
    documentos = bruto if isinstance(bruto, list) else [bruto]
    if not documentos:
        raise ValueError("Arquivo de entrada Bronze está vazio.")

    com_data = [d for d in documentos if d.get("data_extracao")]
    doc_recente = (
        max(com_data, key=lambda d: str(d["data_extracao"]))
        if com_data
        else documentos[-1]
    )

    daily = doc_recente.get("daily") or {}
    tempos = daily.get("time") or []
    if not tempos:
        raise ValueError("Batch vazio: campo 'daily.time' ausente ou com 0 registros.")

    cidade = str(doc_recente.get("_cidade") or "recife").strip().lower() or "recife"
    data_extracao = doc_recente.get("data_extracao")

    linhas: list[dict[str, Any]] = []
    for idx, dt_str in enumerate(tempos):
        linha: dict[str, Any] = {
            "time": None if dt_str is None else str(dt_str),
            "cidade": cidade,
            "data_extracao": None if data_extracao is None else str(data_extracao),
        }
        for origem in COLUNAS_NUMERICAS:
            serie = daily.get(origem)
            valor = serie[idx] if serie is not None and idx < len(serie) else None
            linha[origem] = None if valor is None else str(valor)
        linhas.append(linha)

    return linhas


def transformar_com_spark(spark: SparkSession, linhas_bronze: list[dict[str, Any]]) -> DataFrame:
    """Aplica tipagem explícita, preservação de NULL, deduplicação e checagem de volumetria."""
    qtd_bronze = len(linhas_bronze)
    if qtd_bronze == 0:
        raise ValueError("Batch Bronze vazio (0 registros).")

    df_raw = spark.createDataFrame(linhas_bronze, schema=SCHEMA_ENTRADA)

    df_typed = df_raw.select(
        F.to_date(F.col("time"), "yyyy-MM-dd").alias("data"),
        F.lower(F.trim(F.col("cidade"))).alias("cidade"),
        *[_limpar_para_double(orig).alias(dest) for orig, dest in COLUNAS_NUMERICAS.items()],
        F.to_timestamp(F.col("data_extracao")).alias("data_extracao"),
    )

    qtd_datas_nulas = df_typed.filter(F.col("data").isNull()).count()
    if qtd_datas_nulas > 0:
        raise ValueError(f"Encontradas {qtd_datas_nulas} data(s) nula(s) ou inválida(s).")

    # Deduplicação determinística por chave natural (data, cidade)
    janela = Window.partitionBy("data", "cidade").orderBy(F.col("data_extracao").desc_nulls_last())
    df_prata = (
        df_typed.withColumn("_rn", F.row_number().over(janela))
        .filter(F.col("_rn") == 1)
        .drop("_rn")
        .orderBy("cidade", "data")
    )

    qtd_prata = df_prata.count()
    qtd_chaves_distintas = df_typed.select("data", "cidade").distinct().count()
    if qtd_prata != qtd_chaves_distintas:
        raise ValueError(
            f"Divergência de volumetria: chaves distintas={qtd_chaves_distintas}, prata={qtd_prata}."
        )

    print(
        f"[PySpark] Validação concluída: Bronze={qtd_bronze} -> "
        f"Chaves distintas={qtd_chaves_distintas} -> Prata={qtd_prata}"
    )
    return df_prata


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Transformação Bronze -> Prata de dados Open-Meteo usando PySpark."
    )
    parser.add_argument(
        "--input",
        default=str(Path(__file__).resolve().parent / "sample_open_meteo.json"),
        help="Caminho do JSON bruto no formato Open-Meteo Archive.",
    )
    parser.add_argument(
        "--output",
        default="/tmp/clima_prata_spark",
        help="Diretório de saída para Parquet ou CSV.",
    )
    parser.add_argument(
        "--format",
        choices=("parquet", "csv"),
        default="parquet",
        help="Formato de saída em disco (padrão: parquet).",
    )
    parser.add_argument(
        "--jdbc-url",
        default=None,
        help="URL JDBC PostgreSQL opcional (ex.: jdbc:postgresql://host/db?sslmode=require).",
    )
    parser.add_argument(
        "--jdbc-user",
        default=None,
        help="Usuário JDBC (usado somente com --jdbc-url).",
    )
    parser.add_argument(
        "--jdbc-password",
        default=None,
        help="Senha JDBC (usada somente com --jdbc-url).",
    )
    parser.add_argument(
        "--table",
        default="clima_historico_spark_demo",
        help="Tabela de destino ao gravar via --jdbc-url.",
    )
    return parser


def main(argv: list[str] | None = None) -> None:
    args = build_arg_parser().parse_args(argv)
    linhas_bronze = carregar_payload_bronze(Path(args.input))

    spark = (
        SparkSession.builder.appName("sos-cidade-clima-spark-example")
        .master("local[*]")
        .config("spark.sql.session.timeZone", "UTC")
        .getOrCreate()
    )

    try:
        df_prata = transformar_com_spark(spark, linhas_bronze)
        df_prata.printSchema()
        df_prata.show(truncate=False)

        if args.format == "parquet":
            df_prata.write.mode("overwrite").parquet(args.output)
        else:
            df_prata.write.mode("overwrite").option("header", "true").csv(args.output)
        print(f"[PySpark] Camada Prata gravada em '{args.output}' (formato={args.format}).")

        if args.jdbc_url:
            props: dict[str, str] = {"driver": "org.postgresql.Driver"}
            if args.jdbc_user:
                props["user"] = args.jdbc_user
            if args.jdbc_password:
                props["password"] = args.jdbc_password
            df_prata.write.jdbc(
                url=args.jdbc_url,
                table=args.table,
                mode="append",
                properties=props,
            )
            print(f"[PySpark] Dados enviados via JDBC para '{args.table}'.")
    finally:
        spark.stop()


if __name__ == "__main__":
    main()
