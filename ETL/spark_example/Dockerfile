# Imagem oficial Apache Spark com Java 17 + Python 3 (evita conflitos de Windows / Python 3.14 / Java 25)
FROM apache/spark:3.5.3-scala2.12-java17-python3-ubuntu

USER root
WORKDIR /app

COPY transform_spark.py sample_open_meteo.json /app/

RUN mkdir -p /app/output && chown -R spark:spark /app

USER spark

ENTRYPOINT ["/opt/spark/bin/spark-submit", "/app/transform_spark.py"]
CMD ["--input", "/app/sample_open_meteo.json", "--output", "/app/output/clima_prata", "--format", "parquet"]
