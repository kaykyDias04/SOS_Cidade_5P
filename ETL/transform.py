from __future__ import annotations

from datetime import datetime, timezone

import pandas as pd


class Transform:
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

    COLUNAS_FINAL: tuple[str, ...] = (
        "data",
        "cidade",
        "temp_max_c",
        "temp_min_c",
        "temp_media_c",
        "precipitacao_mm",
        "vento_max_kmh",
        "data_extracao",
    )

    def __init__(self) -> None:
        self.colunas_renomeadas: dict[str, str] = {
            "temperature_2m_max": "temp_max_c",
            "temperature_2m_min": "temp_min_c",
            "temperature_2m_mean": "temp_media_c",
            "precipitation_sum": "precipitacao_mm",
            "wind_speed_10m_max": "vento_max_kmh",
        }

    @staticmethod
    def selecionar_carga_mais_recente(data: dict | list[dict]) -> dict:
        """Seleciona apenas o documento com a `data_extracao` mais recente."""
        if isinstance(data, dict):
            return data

        if not data:
            raise ValueError("Lista de documentos da camada bronze está vazia.")

        com_data = [doc for doc in data if doc.get("data_extracao")]
        if com_data:
            return max(com_data, key=lambda doc: str(doc["data_extracao"]))
        return data[-1]

    @staticmethod
    def _normalizar_data_extracao(valor: object) -> str:
        """Normaliza `data_extracao` para UTC ISO-8601 compatível com `TIMESTAMPTZ`."""
        if valor is None or (isinstance(valor, str) and not valor.strip()):
            return datetime.now(timezone.utc).isoformat()

        if isinstance(valor, datetime):
            dt = valor if valor.tzinfo is not None else valor.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc).isoformat()

        texto = str(valor).strip()
        if texto.endswith("Z"):
            texto = texto[:-1] + "+00:00"
        try:
            dt = datetime.fromisoformat(texto)
        except ValueError as exc:
            raise ValueError(
                f"Campo `data_extracao` inválido para TIMESTAMPTZ: {valor!r}."
            ) from exc

        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()

    def transform_clima(
        self,
        data: dict | list[dict],
        deduplicar: bool = False,
    ) -> pd.DataFrame:
        """Transforma a carga bruta mais recente da Open-Meteo em DataFrame diário.

        Validações aplicadas:
        - Seleciona apenas a carga com maior `data_extracao` quando recebe uma lista.
        - Rejeita batches vazios (`qtd_bronze == 0`).
        - Rejeita registros com `data` nula ou inválida.
        - Rejeita duplicatas em `(data, cidade)` por padrão (ou deduplica mantendo o
          último registro quando `deduplicar=True`).
        - Preserva valores ausentes como `NaN`/`NULL` (nunca aplica `fillna(0)`).
        - Normaliza `data_extracao` para UTC ISO-8601 compatível com `TIMESTAMPTZ`.
        - Compara volumetria Bronze vs. DataFrame final.
        """
        documento = self.selecionar_carga_mais_recente(data)
        daily = documento.get("daily", {})

        if not daily or "time" not in daily:
            raise ValueError(
                "Dado bruto inválido: chave 'daily' ausente ou sem campo 'time'."
            )

        qtd_bronze = len(daily["time"])
        if qtd_bronze == 0:
            raise ValueError(
                "Batch vazio na camada bronze: campo 'daily.time' possui 0 registros."
            )

        df = pd.DataFrame(daily)

        # Substitui marcadores textuais de dado ausente por None (nunca por zero)
        df = df.replace(self.VALORES_AUSENTES, None)

        datas_convertidas = pd.to_datetime(df["time"], errors="coerce")
        qtd_datas_invalidas = int(datas_convertidas.isna().sum())
        if qtd_datas_invalidas > 0:
            raise ValueError(
                f"Foram encontradas {qtd_datas_invalidas} data(s) nula(s) ou inválida(s) em 'daily.time'."
            )

        df["time"] = datas_convertidas.dt.date
        df = df.rename(columns={"time": "data"})

        df = df.rename(
            columns={k: v for k, v in self.colunas_renomeadas.items() if k in df.columns}
        )

        # Garante presença das colunas numéricas esperadas preservando ausentes como NaN/NULL
        for col_numerica in self.colunas_renomeadas.values():
            if col_numerica not in df.columns:
                df[col_numerica] = pd.NA
            df[col_numerica] = pd.to_numeric(df[col_numerica], errors="coerce")

        cidade_norm = str(documento.get("_cidade") or "recife").strip().lower() or "recife"
        data_extracao_iso = self._normalizar_data_extracao(documento.get("data_extracao"))

        df["cidade"] = cidade_norm
        df["data_extracao"] = data_extracao_iso

        qtd_duplicatas = int(df.duplicated(subset=["data", "cidade"]).sum())
        if qtd_duplicatas > 0:
            if not deduplicar:
                datas_dup = sorted(
                    {str(d) for d in df.loc[df.duplicated(subset=["data", "cidade"], keep=False), "data"]}
                )
                raise ValueError(
                    f"Duplicatas detectadas na chave (data, cidade): {qtd_duplicatas} registro(s) "
                    f"duplicado(s) para {datas_dup}."
                )
            df = df.drop_duplicates(subset=["data", "cidade"], keep="last")

        # Ordena colunas conforme contrato da tabela clima_historico
        df = df[list(self.COLUNAS_FINAL)].reset_index(drop=True)

        qtd_esperada = qtd_bronze - (qtd_duplicatas if deduplicar else 0)
        qtd_final = len(df)
        if qtd_final != qtd_esperada:
            raise ValueError(
                f"Perda de registros detectada na transformação: "
                f"esperado {qtd_esperada} itens, mas o DataFrame final tem {qtd_final}."
            )

        nulos_por_coluna = (
            df[list(self.colunas_renomeadas.values())]
            .isna()
            .sum()
            .to_dict()
        )
        print(
            f"Dados transformados com sucesso! "
            f"Conferência Bronze -> Transformado: {qtd_bronze} -> {qtd_final} registros diários "
            f"(cidade={cidade_norm}, data_extracao={data_extracao_iso}, nulos={nulos_por_coluna})."
        )
        return df
