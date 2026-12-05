# Exemplo Isolado em PySpark (Docker) — Bronze → Prata

Este diretório demonstra a mesma transformação climática da pipeline principal (`ETL/transform.py`) implementada com a **PySpark DataFrame API**, encapsulada em um container Docker oficial do Apache Spark (`Java 17 + Python 3`).

## Por que a pipeline principal usa Pandas em vez de PySpark?

Decisão arquitetural baseada em análise do ambiente local e da volumetria do projeto:

1. **Incompatibilidade de stack no Windows local:** o ambiente da equipe roda **Python 3.14.7** e **OpenJDK 25.0.4.1 LTS**, sem `HADOOP_HOME`/`winutils.exe`. PySpark 3.5.x suporta Python 3.8–3.11 e Java 8/11/17 (e mesmo PySpark 4.x ainda não suporta Python 3.14 + Java 25 de forma estável no Windows).
2. **Proporção volume × overhead:** a série diária da Open-Meteo Archive possui dezenas a centenas de registros por execução (alguns KB). Subir JVM + driver Spark na pipeline principal adicionaria segundos de latência e alto consumo de RAM sem ganho real.
3. **Portabilidade e entrega de diferencial:** isolar o job PySpark neste `Dockerfile` garante execução reproduzível em qualquer máquina com Docker, sem quebrar `ETL/.venv` nem o CI.

## O que `transform_spark.py` valida

- Leitura de JSON bruto Open-Meteo (`sample_open_meteo.json` ou arquivo customizado via `--input`).
- Tipagem explícita alinhada ao contrato de `clima_historico` (`DateType`, `DoubleType`, `TimestampType`).
- Preservação de valores ausentes como `NULL` (nunca `fillna(0)`).
- Deduplicação determinística pela chave natural `(data, cidade)`.
- Conferência de volumetria Bronze vs. Prata.
- Gravação em **Parquet** (padrão), **CSV** (`--format csv`) ou opcionalmente via **JDBC PostgreSQL** (`--jdbc-url`).

O driver JDBC do PostgreSQL não vem na imagem oficial do Spark; o `Dockerfile` o baixa do Maven Central durante o build (versão no `ARG POSTGRES_JDBC_VERSION`).

## Como executar via Docker

A partir da raiz do repositório:

```powershell
docker build -t sos-cidade-spark ETL/spark_example
docker run --rm sos-cidade-spark
```

Para exportar em CSV montando uma pasta local:

```powershell
docker run --rm -v "${PWD}/spark_out:/app/output" sos-cidade-spark `
  --input /app/sample_open_meteo.json `
  --output /app/output/clima_csv `
  --format csv
```
