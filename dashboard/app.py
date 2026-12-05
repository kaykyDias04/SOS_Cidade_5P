from __future__ import annotations

import logging
import re
import sys
from pathlib import Path

import pandas as pd
import streamlit as st
from sqlalchemy import create_engine, text

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ETL import config  # noqa: E402

_IDENTIFICADOR_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_COLUNAS_NUMERICAS = ("temp_max_c", "temp_min_c", "temp_media_c", "precipitacao_mm", "vento_max_kmh")

st.set_page_config(
    page_title="Dashboard Climático — S.O.S Cidade",
    page_icon="🌦️",
    layout="wide",
)


def _formatar_data_extracao(serie: pd.Series) -> str | None:
    """Formata o timestamp mais recente de `data_extracao` (TIMESTAMPTZ ou string ISO)."""
    validos = serie.dropna()
    if validos.empty:
        return None
    convertido = pd.to_datetime(validos, utc=True, errors="coerce").dropna()
    if not convertido.empty:
        mais_recente = convertido.max()
        return mais_recente.strftime("%Y-%m-%d %H:%M:%S UTC")
    return str(validos.iloc[-1])


def precipitacao_total(serie: pd.Series) -> float:
    """Soma da precipitação; sem nenhum valor medido o resultado é NaN, nunca 0 mm."""
    return pd.to_numeric(serie, errors="coerce").sum(min_count=1)


@st.cache_data(ttl=120)
def carregar_dados_neon() -> pd.DataFrame:
    """Lê a tabela final `clima_historico` do NeonDB usando a configuração centralizada."""
    if not config.NEON_DATABASE_URL:
        raise ValueError(
            "Variável NEON_DATABASE_URL não definida. Configure o `.env` na raiz ou em `ETL/.env`."
        )
    if not _IDENTIFICADOR_RE.match(config.NEON_TABLE):
        raise ValueError(f"Nome de tabela inválido em NEON_TABLE: {config.NEON_TABLE!r}.")

    engine = create_engine(config.NEON_DATABASE_URL, pool_pre_ping=True)
    try:
        query = text(f'SELECT * FROM "{config.NEON_TABLE}" ORDER BY cidade ASC, data ASC')
        with engine.connect() as conn:
            df = pd.read_sql(query, conn)
    finally:
        engine.dispose()

    if not df.empty:
        # Colunas inteiramente nulas chegam como `object` e quebrariam as comparações.
        for coluna in _COLUNAS_NUMERICAS:
            if coluna in df.columns:
                df[coluna] = pd.to_numeric(df[coluna], errors="coerce")
        df["data"] = pd.to_datetime(df["data"])
        if "cidade" not in df.columns:
            df["cidade"] = config.ETL_CIDADE
        else:
            df["cidade"] = df["cidade"].fillna(config.ETL_CIDADE).astype(str).str.strip().str.lower()
        if "data_extracao" in df.columns:
            df["data_extracao"] = pd.to_datetime(df["data_extracao"], utc=True, errors="coerce")
    return df


def main() -> None:
    st.title("🌦️ Monitoramento Climático — S.O.S Cidade")
    st.markdown(
        "Painel analítico conectado ao **NeonDB (PostgreSQL)** alimentado pela pipeline "
        "idempotente orquestrada com **Prefect** "
        "(`Open-Meteo Archive → MongoDB Atlas [Bronze] → Transformação → NeonDB [Prata]`)."
    )

    try:
        df = carregar_dados_neon()
    except Exception:
        # O detalhe pode conter host, usuário ou SQL: fica só no log do servidor.
        logging.getLogger(__name__).exception("Falha ao carregar dados do NeonDB.")
        st.error(f"Não foi possível carregar a tabela `{config.NEON_TABLE}` do NeonDB.")
        st.info(
            "Verifique se `NEON_DATABASE_URL` está configurada no `.env` da raiz (ou `ETL/.env`) "
            "e se a pipeline (`python ETL/flow_prefect.py`) já foi executada."
        )
        return

    if df.empty:
        st.warning("A tabela no NeonDB está vazia. Execute a pipeline ETL primeiro.")
        return

    # ---------------- Barra Lateral: Filtros ----------------
    st.sidebar.header("🔎 Filtros")

    cidades_disponiveis = sorted(df["cidade"].dropna().unique().tolist())
    opcoes_cidades = ["Todas"] + cidades_disponiveis if len(cidades_disponiveis) > 1 else cidades_disponiveis
    indice_padrao = (
        opcoes_cidades.index(config.ETL_CIDADE)
        if config.ETL_CIDADE in opcoes_cidades
        else 0
    )
    cidade_selecionada = st.sidebar.selectbox(
        "Cidade",
        options=opcoes_cidades,
        index=indice_padrao,
        format_func=lambda c: "Todas as cidades" if c == "Todas" else c.title(),
    )

    df_cidade = (
        df.copy()
        if cidade_selecionada == "Todas"
        else df[df["cidade"] == cidade_selecionada].copy()
    )

    data_min = df_cidade["data"].min().date()
    data_max = df_cidade["data"].max().date()

    intervalo_datas = st.sidebar.date_input(
        "Período de análise",
        value=(data_min, data_max),
        min_value=data_min,
        max_value=data_max,
    )

    if isinstance(intervalo_datas, tuple) and len(intervalo_datas) == 2:
        inicio_filtro, fim_filtro = intervalo_datas
    else:
        inicio_filtro = fim_filtro = (
            intervalo_datas[0] if isinstance(intervalo_datas, tuple) else intervalo_datas
        )

    condicao_chuva = st.sidebar.selectbox(
        "Condição de precipitação",
        options=[
            "Todos os dias",
            "Apenas dias com chuva (> 0 mm)",
            "Apenas dias sem chuva (0 mm)",
        ],
    )

    temp_min_global = (
        float(df_cidade["temp_media_c"].dropna().min())
        if df_cidade["temp_media_c"].notna().any()
        else 20.0
    )
    temp_max_global = (
        float(df_cidade["temp_media_c"].dropna().max())
        if df_cidade["temp_media_c"].notna().any()
        else 35.0
    )

    if temp_min_global < temp_max_global:
        faixa_temp = st.sidebar.slider(
            "Faixa de temperatura média (°C)",
            min_value=round(temp_min_global - 0.5, 1),
            max_value=round(temp_max_global + 0.5, 1),
            value=(round(temp_min_global - 0.5, 1), round(temp_max_global + 0.5, 1)),
            step=0.1,
        )
    else:
        faixa_temp = (temp_min_global, temp_max_global)

    # Aplicação dos filtros
    df_filtrado = df_cidade[
        (df_cidade["data"].dt.date >= inicio_filtro)
        & (df_cidade["data"].dt.date <= fim_filtro)
    ].copy()

    if condicao_chuva == "Apenas dias com chuva (> 0 mm)":
        df_filtrado = df_filtrado[df_filtrado["precipitacao_mm"] > 0]
    elif condicao_chuva == "Apenas dias sem chuva (0 mm)":
        df_filtrado = df_filtrado[df_filtrado["precipitacao_mm"] == 0]

    df_filtrado = df_filtrado[
        df_filtrado["temp_media_c"].isna()
        | (
            (df_filtrado["temp_media_c"] >= faixa_temp[0])
            & (df_filtrado["temp_media_c"] <= faixa_temp[1])
        )
    ]

    if "data_extracao" in df_cidade.columns:
        ultima_extracao = _formatar_data_extracao(df_cidade["data_extracao"])
        if ultima_extracao:
            st.sidebar.caption(f"Última carga (`data_extracao`): `{ultima_extracao}`")
    st.sidebar.caption(f"Total de registros no NeonDB: **{len(df)}** ({len(cidades_disponiveis)} cidade(s))")

    if df_filtrado.empty:
        st.warning("Nenhum registro encontrado para os filtros selecionados.")
        return

    # ---------------- Indicadores (st.metric) ----------------
    rotulo_cidade = "Todas as cidades" if cidade_selecionada == "Todas" else cidade_selecionada.title()
    st.subheader(f"📊 Indicadores do Período — {rotulo_cidade}")
    col1, col2, col3, col4 = st.columns(4)

    temp_media_periodo = df_filtrado["temp_media_c"].mean()
    temp_max_periodo = df_filtrado["temp_max_c"].max()
    precip_total = precipitacao_total(df_filtrado["precipitacao_mm"])
    dias_com_chuva = int((df_filtrado["precipitacao_mm"] > 0).sum())
    vento_max = df_filtrado["vento_max_kmh"].max()

    col1.metric(
        label="Temperatura Média",
        value=f"{temp_media_periodo:.1f} °C" if pd.notna(temp_media_periodo) else "N/D",
        delta=f"{len(df_filtrado)} registro(s) filtrado(s)",
        delta_color="off",
    )
    col2.metric(
        label="Temperatura Máxima",
        value=f"{temp_max_periodo:.1f} °C" if pd.notna(temp_max_periodo) else "N/D",
        delta=(
            f"+{(temp_max_periodo - temp_media_periodo):.1f} °C vs média"
            if pd.notna(temp_max_periodo) and pd.notna(temp_media_periodo)
            else None
        ),
    )
    col3.metric(
        label="Precipitação Acumulada",
        value=f"{precip_total:.1f} mm" if pd.notna(precip_total) else "N/D",
        delta=f"{dias_com_chuva} dia(s) com chuva" if pd.notna(precip_total) else None,
        delta_color="off",
    )
    col4.metric(
        label="Vento Máximo",
        value=f"{vento_max:.1f} km/h" if pd.notna(vento_max) else "N/D",
    )

    st.divider()

    # ---------------- Gráficos ----------------
    df_series = (
        df_filtrado.groupby("data", as_index=True)[
            ["temp_max_c", "temp_media_c", "temp_min_c", "precipitacao_mm"]
        ]
        .mean()
        .sort_index()
    )

    aba_temp, aba_chuva = st.columns(2)

    with aba_temp:
        st.subheader("🌡️ Evolução Diária das Temperaturas (°C)")
        df_chart_temp = df_series[["temp_max_c", "temp_media_c", "temp_min_c"]].rename(
            columns={
                "temp_max_c": "Máxima (°C)",
                "temp_media_c": "Média (°C)",
                "temp_min_c": "Mínima (°C)",
            }
        )
        st.line_chart(df_chart_temp)

    with aba_chuva:
        st.subheader("🌧️ Precipitação Diária Acumulada (mm)")
        df_chart_chuva = df_series[["precipitacao_mm"]].rename(
            columns={"precipitacao_mm": "Precipitação (mm)"}
        )
        st.bar_chart(df_chart_chuva)

    st.divider()

    # ---------------- Tabela de Dados ----------------
    st.subheader(f"📋 Dados da Tabela Final (`{config.NEON_TABLE}` no NeonDB)")
    df_exibicao = df_filtrado.copy()
    df_exibicao["data"] = df_exibicao["data"].dt.strftime("%Y-%m-%d")
    if "data_extracao" in df_exibicao.columns:
        df_exibicao["data_extracao"] = df_exibicao["data_extracao"].apply(
            lambda v: v.strftime("%Y-%m-%d %H:%M:%S UTC") if pd.notna(v) else None
        )
    st.dataframe(df_exibicao, use_container_width=True, hide_index=True)


if __name__ == "__main__":
    main()
