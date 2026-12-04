from __future__ import annotations

from datetime import datetime, timezone

import requests
from pymongo import DESCENDING, MongoClient
from pymongo.server_api import ServerApi

try:
    from ETL import config
except ModuleNotFoundError:
    import config


class Extract:
    CIDADES_COORDENADAS: dict[str, tuple[float, float]] = {
        "recife": (-8.0476, -34.8770),
    }

    LATITUDE: float = -8.0476
    LONGITUDE: float = -34.8770
    CIDADE: str = "recife"

    VARIAVEIS_DIARIAS: dict[str, str] = {
        "temperature_2m_max": "Temperatura máxima a 2 m (°C)",
        "temperature_2m_min": "Temperatura mínima a 2 m (°C)",
        "temperature_2m_mean": "Temperatura média a 2 m (°C)",
        "precipitation_sum": "Precipitação acumulada (mm)",
        "wind_speed_10m_max": "Velocidade máxima do vento a 10 m (km/h)",
    }

    def __init__(
        self,
        cidade: str | None = None,
        latitude: float | None = None,
        longitude: float | None = None,
        mongo_uri: str | None = None,
    ) -> None:
        self.base_url = "https://archive-api.open-meteo.com/v1/archive"
        self.timezone = config.ETL_TIMEZONE
        self.timeout = 30
        self.cidade = (cidade or config.ETL_CIDADE or self.CIDADE).strip().lower()

        if latitude is not None and longitude is not None:
            self.latitude = float(latitude)
            self.longitude = float(longitude)
        elif self.cidade in self.CIDADES_COORDENADAS:
            self.latitude, self.longitude = self.CIDADES_COORDENADAS[self.cidade]
        else:
            raise ValueError(
                f"Cidade '{self.cidade}' sem coordenadas cadastradas. "
                f"Informe latitude/longitude ou use uma das opções: {list(self.CIDADES_COORDENADAS.keys())}"
            )

        self.mongo_uri = mongo_uri if mongo_uri is not None else config.MONGODB_URI
        self._client: MongoClient | None = None

    @property
    def client(self) -> MongoClient:
        """Inicializa o cliente MongoDB sob demanda (lazy) apenas quando necessário."""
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

    def clima_historico(
        self,
        data_inicio: str | None = None,
        data_fim: str | None = None,
        variaveis: list[str] | None = None,
    ) -> dict:
        """Busca na Open-Meteo Archive o clima diário histórico da cidade configurada.

        Se `data_inicio` ou `data_fim` não forem informados, utiliza a janela dinâmica
        definida em `ETL/config.py`.
        """
        inicio, fim = config.resolver_janela_datas(
            data_inicio=data_inicio,
            data_fim=data_fim,
        )

        if variaveis is None:
            variaveis = list(self.VARIAVEIS_DIARIAS.keys())

        variaveis_invalidas = [v for v in variaveis if v not in self.VARIAVEIS_DIARIAS]
        if variaveis_invalidas:
            raise ValueError(
                f"Variável(is) inválida(s): {variaveis_invalidas}. "
                f"Opções disponíveis: {list(self.VARIAVEIS_DIARIAS.keys())}"
            )

        params = {
            "latitude": self.latitude,
            "longitude": self.longitude,
            "start_date": inicio,
            "end_date": fim,
            "daily": ",".join(variaveis),
            "timezone": self.timezone,
        }

        response = requests.get(self.base_url, params=params, timeout=self.timeout)
        response.raise_for_status()

        payload = response.json()
        payload["_cidade"] = self.cidade
        payload["_data_inicio"] = inicio
        payload["_data_fim"] = fim
        payload["data_extracao"] = datetime.now(timezone.utc).isoformat()

        qtd_dias = len(payload.get("daily", {}).get("time", []))
        print(
            f"Dados extraídos com sucesso da Open-Meteo "
            f"({self.cidade}, {inicio} -> {fim}, {qtd_dias} registros, "
            f"data_extracao={payload['data_extracao']})!"
        )
        return payload

    def extract_latest_from_mongo(
        self,
        db_name: str = config.MONGO_DB,
        collection_name: str = config.MONGO_COLLECTION,
        cidade: str | None = None,
    ) -> dict:
        """Lê apenas a carga bruta mais recente do MongoDB com base em `data_extracao`.

        Não apaga nenhum documento anterior da coleção (preserva o histórico completo
        na camada Bronze).
        """
        collection = self.client[db_name][collection_name]
        filtro: dict = {}
        if cidade:
            filtro["_cidade"] = cidade.strip().lower()

        total_cargas = collection.count_documents(filtro)
        documento = collection.find_one(
            filtro,
            sort=[("data_extracao", DESCENDING), ("_id", DESCENDING)],
        )

        if documento is None:
            raise ValueError(
                f"Nenhum documento encontrado na coleção '{db_name}.{collection_name}'"
                + (f" para cidade='{cidade}'." if cidade else ".")
            )

        data_ext = documento.get("data_extracao", "sem data_extracao")
        print(
            f"Carga mais recente lida com sucesso de '{collection_name}' "
            f"(data_extracao={data_ext} | total de cargas preservadas no Mongo: {total_cargas})!"
        )
        return documento

    def extract_collection_from_mongo(
        self,
        db_name: str = config.MONGO_DB,
        collection_name: str = config.MONGO_COLLECTION,
    ) -> list[dict]:
        """Lê todos os documentos de uma coleção do MongoDB ordenados por `data_extracao`."""
        collection = self.client[db_name][collection_name]
        documentos = list(
            collection.find().sort([("data_extracao", 1), ("_id", 1)])
        )

        print(
            f"Dados lidos com sucesso da coleção '{collection_name}' "
            f"({len(documentos)} carga(s) armazenada(s))!"
        )
        return documentos
