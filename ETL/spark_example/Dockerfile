# Imagem oficial Apache Spark com Java 17 + Python 3 (evita conflitos de Windows / Python 3.14 / Java 25)
FROM apache/spark:3.5.3-scala2.12-java17-python3-ubuntu

USER root
WORKDIR /app

# A imagem oficial não traz o driver JDBC do PostgreSQL, exigido por `--jdbc-url`.
ARG POSTGRES_JDBC_VERSION=42.7.8
ADD https://repo1.maven.org/maven2/org/postgresql/postgresql/${POSTGRES_JDBC_VERSION}/postgresql-${POSTGRES_JDBC_VERSION}.jar /opt/spark/jars/postgresql.jar
# Arquivos baixados por ADD nascem legíveis só pelo root.
RUN chmod 644 /opt/spark/jars/postgresql.jar

COPY transform_spark.py sample_open_meteo.json /app/

RUN mkdir -p /app/output && chown -R spark:spark /app

USER spark

ENTRYPOINT ["/opt/spark/bin/spark-submit", "/app/transform_spark.py"]
CMD ["--input", "/app/sample_open_meteo.json", "--output", "/app/output/clima_prata", "--format", "parquet"]
