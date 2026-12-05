# Roteiro de apresentação — S.O.S Cidade como produto baseado em dados

**Fio condutor:** escolham um dia, **02/12/2026**, e mostrem o mesmo número viajando da API até a tela: **2,8 mm de chuva** em Recife.

```mermaid
flowchart LR
    A["Open-Meteo Archive<br/>(API pública)"] --> B["MongoDB Atlas<br/>bronze: JSON bruto"]
    B --> C["Transformação<br/>(pandas)"]
    C --> D["NeonDB<br/>prata: clima_historico"]
    D --> E["Web: Inteligência Climática"]
    D --> F["Painel Streamlit"]
    D --> G["Servidor MCP"]
    H["Denúncias do app"] --> I["view vw_denuncias_clima"]
    D --> I
    I --> E
    I --> G
    P["Prefect (orquestra)"] -.-> A
    P -.-> B
    P -.-> C
    P -.-> D
```

## ⚠️ Leiam antes de apresentar

| Ponto | Situação | O que dizer ou fazer |
|---|---|---|
| **Agendamento do Prefect** | Rodou sozinho em 05/12 às 06:00. Roda de novo às 06:00 enquanto o servidor do Prefect e o `--serve` estiverem ligados neste computador. | Cada execução **grava no Atlas e no Neon reais** e pode mudar os totais: confiram os números antes de falar. |
| **Denúncias** | São **fictícias**, criadas por um script que escolhe as datas conforme a chuva. | Digam isso. A correlação é demonstração do cruzamento, não descoberta sobre o Recife. |
| **Spark** | Existe um exemplo separado, que **não faz parte da pipeline** e não foi executado na preparação deste roteiro. | Só mostrem se rodarem antes. |
| **Código** | A pipeline está na branch `feat/integracao-dados-neon`. A `main` ainda não a tem. | Entreguem o link da branch (abaixo) ou juntem a branch à `main` antes. |
| **Assistente de IA** | O backend local está sem chave do Gemini. | Não abram a aba "Perguntar aos Dados". |
| **App mobile** | Não foi testado em aparelho. | Apresentem a versão web. |

## O que o professor pediu

| Pedido | Onde está |
|---|---|
| Mostrar o caminho do dado da API pública até o banco | Blocos 2 a 5 |
| Explicar brevemente o código | "Expliquem o código", nos blocos 2 a 5 |
| Mostrar os bancos e os frameworks | "Bancos e frameworks", depois do bloco 5 |
| Diferencial: produtos obtidos da pipeline | Blocos 6 e 7 |
| Entregar o link do repositório | https://github.com/kaykyDias04/SOS_Cidade_5P/tree/feat/integracao-dados-neon |
| Entregar a documentação da pipeline | [`docs/pipeline.md`](../pipeline.md), com link no início do README |
| Não enviar senhas nem o `.env` | Bloco 8 |
| Mais de uma pessoa apresentando | Divisão na agenda |

## Preparação (10 minutos antes)

Abram um terminal por serviço, todos na pasta do projeto.

> **Confiram a pasta antes de cada comando:** o texto antes do `>` deve terminar em `SOS_Escola_5P`. Se terminar em `\backend`, o PowerShell responde *"Não foi possível carregar o módulo 'ETL'"*. Nesse caso, voltem uma pasta:

```powershell
cd ..
```

**API** (porta 8000):

```powershell
node backend\dist\server.js
```

**Web** (porta 3000):

```powershell
npm --prefix frontend run start
```

**Painel Streamlit** (porta 8501):

```powershell
.\ETL\.venv\Scripts\python.exe -m streamlit run dashboard\app.py
```

**Interface do Prefect** (porta 4200):

```powershell
.\ETL\.venv\Scripts\prefect.exe server start
```

**Agendamento diário** (em outro terminal, depois que a interface do Prefect abrir):

```powershell
.\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --serve
```

Ele registra o deployment `clima-recife-diario`, que aparece em *Deployments* com a próxima execução. Para encerrar, usem `Ctrl+C`.

Se o código mudou desde a última vez, gerem de novo antes de subir:

```powershell
npm --prefix backend run build
```

```powershell
npm --prefix frontend run build
```

Deixem abertas as abas: http://localhost:3000/login · http://localhost:8501 · http://127.0.0.1:4200 · os consoles do MongoDB Atlas e do Neon (para mostrar a coleção e a tabela ao vivo).

## Agenda e divisão das falas (cerca de 10 minutos)

Sugestão para três pessoas. Com duas, a primeira vai até o bloco 4. O slide é opcional.

| Tempo | Quem | Bloco | O que aparece na tela |
|---|---|---|---|
| 0:00 – 0:45 | Pessoa 1 | 1. O problema e o produto | Diagrama acima |
| 0:45 – 1:45 | Pessoa 1 | 2. A API pública | JSON da Open-Meteo |
| 1:45 – 3:30 | Pessoa 1 | 3. A pipeline no Prefect | Execução com as 5 tarefas |
| 3:30 – 4:45 | Pessoa 2 | 4. Bronze: MongoDB Atlas | Documento bruto |
| 4:45 – 6:15 | Pessoa 2 | 5. Transformação e prata: Neon | Tabela e carga sem duplicar |
| 6:15 – 7:00 | Pessoa 2 | Bancos e frameworks | Tabela do roteiro |
| 7:00 – 8:30 | Pessoa 3 | 6. O produto web | Inteligência Climática |
| 8:30 – 9:30 | Pessoa 3 | 7. Outros produtos | Streamlit e MCP |
| 9:30 – 10:00 | Pessoa 3 | 8. Segurança e encerramento | `.env` de exemplo |

---

## 1. O problema e o produto

**Falem:**
> "O S.O.S Cidade recebe denúncias de problemas urbanos no Recife. A pergunta que o nosso produto de dados responde é: **o que a chuva tem a ver com essas ocorrências?** Para isso, pegamos o clima de uma API pública, tratamos em uma pipeline e cruzamos com as denúncias dentro do banco."

---

## 2. A API pública: Open-Meteo Archive

![Resposta da API Open-Meteo para 26/11 a 02/12](img/01-api-open-meteo.png)

**Falem:**
> "Esta é a resposta crua da API: temperaturas, chuva e vento por dia. Reparem no último dia, 02/12: 2,8 mm de chuva."

**Expliquem o código:** a extração monta os parâmetros (coordenadas do Recife, período, variáveis e fuso), chama a API, para se a resposta vier com erro (`raise_for_status`) e anota a cidade, o período e a hora da extração.

[`ETL/extract.py, linhas 101–117`](../../ETL/extract.py#L101)

```python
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
```

**Destaque:** cada carga recebe `data_extracao`, que identifica quando o dado foi buscado.

---

## 3. A pipeline orquestrada com Prefect

![Execução real do fluxo, com as cinco tarefas concluídas](img/02-prefect-execucao.png)

**Falem:**
> "O Prefect executa cinco tarefas em sequência: busca na API, grava o bruto no MongoDB, relê a carga mais recente, transforma e grava no Neon. As tarefas que dependem de rede tentam de novo se falharem."

**Expliquem o código:** cada `@task` é uma etapa, e `retries=3` repete as que dependem de rede. O fluxo encadeia as cinco, e `wait_for` garante que a releitura só aconteça depois da gravação no MongoDB.

[`ETL/flow_prefect.py, linhas 69–70`](../../ETL/flow_prefect.py#L69)

```python
@task(name="carregar_mongodb_atlas", retries=3, retry_delay_seconds=10)
def carregar_mongo(data: dict, db_name: str, collection_name: str) -> None:
    ...
```

[`ETL/flow_prefect.py, linhas 160–164`](../../ETL/flow_prefect.py#L160)

```python
bruto = extrair_api(inicio, fim, cidade)
carga_mongo = carregar_mongo(bruto, db_name, collection_name)
documento = extrair_mongo(db_name, collection_name, cidade, wait_for=[carga_mongo])
df = transformar(documento)
return carregar_neon(df)
```

Trecho do registro da execução agendada de 05/12/2026, às 06:00:

```text
API Open-Meteo: 90 registros diários extraídos (cidade=recife, 2026-09-05 -> 2026-12-03)
MongoDB Atlas: carga inserida em 'OpenMeteo.ClimaBrasil'
Transformação concluída: 90 registros Bronze -> 90 registros transformados.
NeonDB: 90 registros enviados -> 90 confirmados no recorte da tabela 'clima_historico'.
Flow run 'rare-bug' - Finished in state Completed()
```

**Opcional, ao vivo** (grava uma nova carga no Atlas e atualiza o Neon):

```powershell
.\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --ephemeral
```

### Agendamento

![Execução disparada pelo agendamento em 05/12 às 06:00, com as cinco tarefas concluídas](img/12-prefect-execucao-agendada.png)

![Deployment clima-recife-diario com agendamento diário às 06:00](img/03-prefect-agendamento.png)

[`ETL/flow_prefect.py, linhas 295–304`](../../ETL/flow_prefect.py#L295)

```python
if args.serve:
    schedule = Cron(args.cron, timezone=args.timezone)
    parameters: dict[str, str] = {"cidade": args.cidade}
    if args.data_inicio:
        parameters["data_inicio"] = args.data_inicio
    if args.data_fim:
        parameters["data_fim"] = args.data_fim

    try:
        pipeline_clima.serve(
            ...
```

**Falem:**
> "A pipeline está agendada para todo dia às 06:00, no horário do Recife. Hoje de manhã ela rodou sozinha, e o Prefect já mostra a próxima execução."

**Comprovação:** a execução `rare-bug`, marcada como `auto-scheduled`, começou sozinha em 05/12 às 06:00 e concluiu as cinco tarefas.

**Se perguntarem sobre versões:** o SQLAlchemy fica em 2.0.x, porque com a 2.1 o agendador do Prefect 3.9.0 falhava. O teste `ETL/tests/test_agendamento.py` acusa se isso voltar a acontecer.

---

## 4. Camada bronze: MongoDB Atlas

**Falem:**
> "No MongoDB guardamos a resposta exatamente como veio, e nunca apagamos. Cada execução acrescenta um documento. Se a transformação tiver um erro, dá para reprocessar sem chamar a API de novo."

**Mostrem** a coleção `OpenMeteo.ClimaBrasil` no console do Atlas. Hoje há **12 cargas** preservadas; as mais antigas são de uma versão anterior do ETL e não têm `data_extracao`.

Documento mais recente (consulta real, com as listas reduzidas aos três últimos dias):

```json
{
  "latitude": -8.049209,
  "longitude": -34.923065,
  "timezone": "America/Recife",
  "_cidade": "recife",
  "_data_inicio": "2026-09-05",
  "_data_fim": "2026-12-03",
  "data_extracao": "2026-12-05T09:00:00.902557+00:00",
  "daily": {
    "time": ["2026-12-01", "2026-12-02", "2026-12-03"],
    "temperature_2m_max": [30.1, 30.1, 31.0],
    "temperature_2m_min": [25.9, 25.0, 26.1],
    "temperature_2m_mean": [27.7, 27.8, 28.3],
    "precipitation_sum": [2.3, 2.8, 0.4],
    "wind_speed_10m_max": [17.9, 16.3, 16.5]
  }
}
```

**Expliquem o código:** `insert_one` só acrescenta documentos. Na releitura, `find_one` ordena por `data_extracao` e pega a carga mais nova.

[`ETL/load.py, linhas 80–92`](../../ETL/load.py#L80)

```python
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
```

[`ETL/extract.py, linhas 143–147`](../../ETL/extract.py#L143)

```python
total_cargas = collection.count_documents(filtro)
documento = collection.find_one(
    filtro,
    sort=[("data_extracao", DESCENDING), ("_id", DESCENDING)],
)
```

---

## 5. Transformação e camada prata: NeonDB

**Falem:**
> "A transformação vira o JSON em uma linha por dia, valida datas e duplicatas e confere se nenhum registro se perdeu. Dado ausente continua nulo: nunca vira zero, porque zero significaria 'não choveu'."

**Expliquem o código:** marcadores de dado ausente viram nulo, e uma data inválida interrompe a carga. Depois, o `ON CONFLICT` atualiza em vez de duplicar, e a conferência dentro da transação desfaz o lote se faltar linha.

[`ETL/transform.py, linhas 113–123`](../../ETL/transform.py#L113)

```python
# Substitui marcadores textuais de dado ausente por None (nunca por zero)
df = df.replace(self.VALORES_AUSENTES, None)

datas_convertidas = pd.to_datetime(df["time"], errors="coerce")
qtd_datas_invalidas = int(datas_convertidas.isna().sum())
if qtd_datas_invalidas > 0:
    raise ValueError(
        f"Foram encontradas {qtd_datas_invalidas} data(s) nula(s) ou inválida(s) em 'daily.time'."
    )

df["time"] = datas_convertidas.dt.date
```

Últimas linhas de `clima_historico` no Neon (consulta real). **Aqui está o 02/12 com os mesmos 2,8 mm da API:**

| data | cidade | temp_max_c | temp_min_c | temp_media_c | precipitacao_mm | vento_max_kmh | data_extracao |
|---|---|---|---|---|---|---|---|
| 2026-12-03 | recife | 31.0 | 26.1 | 28.3 | 0.4 | 16.5 | 2026-12-05 06:00 |
| 2026-12-02 | recife | 30.1 | 25.0 | 27.8 | 2.8 | 16.3 | 2026-12-05 06:00 |
| 2026-12-01 | recife | 30.1 | 25.9 | 27.7 | 2.3 | 17.9 | 2026-12-05 06:00 |
| 2026-11-30 | recife | 30.6 | 25.7 | 28.3 | 3.6 | 18.0 | 2026-12-05 06:00 |
| 2026-11-29 | recife | 31.0 | 26.1 | 28.4 | 2.2 | 14.5 | 2026-12-05 06:00 |

Total: **122 linhas e 122 chaves distintas**, de 01/01/2024 a 03/12/2026.

### Carga idempotente

**Falem:**
> "A chave é (data, cidade). Se rodarmos de novo, o banco atualiza a linha em vez de criar outra. E, se a quantidade gravada não bater com a enviada, a transação inteira é desfeita."

[`ETL/load.py, linhas 320–326`](../../ETL/load.py#L320)

```sql
ON CONFLICT (data, cidade) DO UPDATE SET
    temp_max_c = EXCLUDED.temp_max_c,
    temp_min_c = EXCLUDED.temp_min_c,
    temp_media_c = EXCLUDED.temp_media_c,
    precipitacao_mm = EXCLUDED.precipitacao_mm,
    vento_max_kmh = EXCLUDED.vento_max_kmh,
    data_extracao = EXCLUDED.data_extracao
```

[`ETL/load.py, linhas 355–361`](../../ETL/load.py#L355)

```python
# Levantar a exceção ainda dentro da transação desfaz o lote inteiro.
if total_recorte_confirmado != len(registros):
    raise ValueError(
        f"Divergência na carga do NeonDB: lote tinha {len(registros)} linhas, "
        f"mas apenas {total_recorte_confirmado} foram confirmadas no recorte da tabela "
        f"'{tabela}'. Nenhuma alteração foi gravada."
    )
```

Comprovação: na execução agendada de 05/12, foram enviados 90 registros e a tabela passou de 121 para 122 linhas: 89 dias atualizados e 1 novo, sem duplicar.

---

## Bancos e frameworks

| Papel | Ferramenta | Por que está na solução |
|---|---|---|
| Fonte | Open-Meteo Archive | API pública de clima, sem chave |
| Bronze | MongoDB Atlas | Guarda o JSON como veio, com o histórico das extrações |
| Prata | NeonDB (PostgreSQL) | Tabela tipada, com chave por dia e cidade, unida às denúncias |
| Extração e transformação | Python, `requests`, `pandas` | Chamada à API, validação e formato tabular |
| Acesso aos bancos | `pymongo`, `SQLAlchemy`, `psycopg` | Gravação no MongoDB e no PostgreSQL |
| Orquestração | Prefect | Tarefas, novas tentativas, registro e agendamento |
| Produtos | Next.js, Express, Prisma, Streamlit, FastMCP | Web, API, painel e servidor MCP |

**Falem:**
> "Usamos dois bancos com funções diferentes: o MongoDB guarda o dado bruto, e o PostgreSQL no Neon guarda o dado tratado, que é o que os produtos leem."

---

## 6. O produto web: Inteligência Climática

Entrem com `gestor1.teste@soscidade.com` e a senha que vocês definiram.

![Tela de login](img/05-web-login.png)

### 6.1 Visão geral

![Inteligência Climática com todo o período](img/06-web-inteligencia-climatica.png)

**Falem:**
> "Nada aqui vem direto da API: a tela pede ao nosso backend, e o backend lê o Neon. No topo aparece o caminho do dado e a data da última carga."

### 6.2 Filtro nos dias recentes (usem este)

Preencham **Data início = 04/09/2026** e cliquem em **Atualizar**. Assim o gráfico não cola janeiro de 2024 em setembro de 2026.

![Tela filtrada a partir de 04/09/2026](img/08-web-filtro-90-dias.png)

Valores de 05/12, depois da execução das 06:00. Os prints são de 04/12, com um dia a menos.

| Indicador | Todo o período | A partir de 04/09/2026 |
|---|---|---|
| Dias de clima / denúncias | 122 / 36 | 91 / 30 |
| Chuva acumulada | 213,6 mm | 171,7 mm |
| Denúncias por dia chuvoso / seco | 0,24 / 0,90 | 0,28 / 0,88 |
| Correlação de Pearson | 0,66 | 0,66 |

### 6.3 Gráficos e cruzamento

![Tela completa com os gráficos de chuva, temperatura, tipos e bairros](img/07-web-inteligencia-climatica-completa.png)

**Falem:**
> "As barras são a chuva e a linha são as denúncias do mesmo dia. Abaixo, os tipos e bairros em dias chuvosos e secos. As denúncias são de demonstração."

O cruzamento acontece dentro do banco, em uma view sem nome, descrição ou protocolo:

[`backend/prisma/migrations/20261205000000_view_datas_seguras_e_status/migration.sql, linhas 44–67`](../../backend/prisma/migrations/20261205000000_view_datas_seguras_e_status/migration.sql#L44)

```sql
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
```

Amostra real da view:

| data_referencia | bairro_ocorrencia | tipo_denuncia | situacao | precipitacao_mm | choveu |
|---|---|---|---|---|---|
| 2026-11-13 | Tamarineira | Limpeza de Bueiro (Boca de Lobo) | Em Andamento | 4.2 | sim |
| 2026-11-11 | San Martin | Alagamento / Esgoto | Em Andamento | 4.3 | sim |
| 2026-11-11 | Derby | Iluminação Pública | Finalizada | 4.3 | sim |
| 2026-11-10 | Torre | Limpeza de Bueiro (Boca de Lobo) | Finalizada | 5.8 | sim |
| 2026-11-10 | Caxangá | Buraco na Via | Em Andamento | 5.8 | sim |

O backend lê o clima pelo Prisma, direto da tabela do Neon:

[`backend/src/repositories/clima.repository.ts, linhas 47–50`](../../backend/src/repositories/clima.repository.ts#L47)

```typescript
return prisma.climaHistorico.findMany({
  where,
  orderBy: { data: 'asc' },
});
```

E as rotas exigem sessão válida; a correlação é só para gestores:

[`backend/src/routes/clima.routes.ts, linhas 18–23`](../../backend/src/routes/clima.routes.ts#L18)

```typescript
router.use(authenticate, requireActiveUser);

router.get('/historico', climaController.historico.bind(climaController));
router.get('/resumo', climaController.resumo.bind(climaController));
router.get('/correlacao', authorize('GESTOR'), climaController.correlacao.bind(climaController));
router.post('/perguntar', authorize('GESTOR'), limiteDoAssistente, climaController.perguntar.bind(climaController));
```

### 6.4 O resto do aplicativo (se sobrar tempo)

| Painel do gestor | Denúncias recentes |
|---|---|
| ![Dashboard](img/09-web-dashboard.png) | ![Lista de denúncias](img/10-web-denuncias.png) |

![Tela do cidadão para registrar denúncia](img/11-web-nova-denuncia.png)

**Falem:**
> "O cidadão registra a ocorrência aqui; ela entra no mesmo banco e passa a aparecer no cruzamento com o clima."

Não enviem uma denúncia ao vivo sem querer: ela fica gravada no Neon real.

---

## 7. Outros produtos sobre o mesmo banco

### Painel Streamlit

![Painel Streamlit lendo o Neon](img/04-painel-streamlit.png)

[`dashboard/app.py, linhas 55–59`](../../dashboard/app.py#L55)

```python
engine = create_engine(config.NEON_DATABASE_URL, pool_pre_ping=True)
try:
    query = text(f'SELECT * FROM "{config.NEON_TABLE}" ORDER BY cidade ASC, data ASC')
    with engine.connect() as conn:
        df = pd.read_sql(query, conn)
```

### Servidor MCP (para assistentes de IA)

```powershell
cd MCP; .\.venv\Scripts\python.exe cliente_teste.py
```

Ao abrir, o programa já lista as duas relações permitidas e conta as linhas de cada uma. Depois digitem `descrever tabelas` para mostrar as colunas. Ele aceita **um comando por execução**, e qualquer outra frase é enviada ao Gemini.

Consulta real feita pelo código do MCP:

```sql
SELECT bairro_ocorrencia, count(*) AS denuncias
FROM vw_denuncias_clima
WHERE choveu
GROUP BY bairro_ocorrencia
ORDER BY denuncias DESC, bairro_ocorrencia
```

```json
{
  "linhas": [
    {
      "bairro_ocorrencia": "Afogados",
      "denuncias": 2
    },
    {
      "bairro_ocorrencia": "Boa Viagem",
      "denuncias": 2
    },
    {
      "bairro_ocorrencia": "Imbiribeira",
      "denuncias": 2
    }
  ],
  "total_retornado": 3,
  "limite": 3,
  "truncado": true
}
```

Tentar ler a tabela de usuários: **recusado: Acesso a tabelas transacionais ou sensíveis não é permitido.**

[`MCP/banco.py, linhas 411–417`](../../MCP/banco.py#L411)

```python
with closing(self._conectar()) as conexao:
    with conexao.cursor() as cursor:
        # SET LOCAL vale só nesta transação e funciona também atrás do pooler do Neon.
        cursor.execute("SET LOCAL statement_timeout = %s", (TEMPO_MAXIMO_CONSULTA_MS,))
        cursor.execute(limitada)
        colunas = [coluna[0] for coluna in cursor.description]
        linhas = cursor.fetchmany(maximo)
```

---

## 8. Segurança e encerramento

**Falem:**
> "Nenhuma credencial está no código. Tudo vem de arquivos `.env`, que o Git ignora, e o repositório só tem exemplos."

[`ETL/.env.example, linhas 5–12`](../../ETL/.env.example#L5)

```ini
# Camada Bronze (MongoDB Atlas)
MONGODB_URI=mongodb+srv://<usuario>:<senha>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGO_DB=OpenMeteo
MONGO_COLLECTION=ClimaBrasil

# Camada Prata (NeonDB PostgreSQL)
NEON_DATABASE_URL=postgresql://<usuario>:<senha>@<host>.neon.tech/<banco>?sslmode=require
NEON_TABLE=clima_historico
```

[`ETL/config.py, linhas 33–40`](../../ETL/config.py#L33)

```python
root = root_dir or _ROOT_DIR
etl = etl_dir or _ETL_DIR
mcp = mcp_dir or _MCP_DIR

for env_path in (root / ".env", etl / ".env", mcp / ".env"):
    if env_path.is_file():
        load_dotenv(env_path, override=False)
load_dotenv(override=False)
```

**Fechamento:**
> "Mostramos o dado saindo da API, guardado bruto no MongoDB, tratado no Neon e virando um produto web, um painel e um servidor MCP. Os próximos passos são levar o agendamento para um servidor sempre ligado e trocar as denúncias de demonstração por reais."

---

## Requisitos × onde mostrar

| Requisito | Situação | Bloco |
|---|---|---|
| Dados de API pública tratados pela pipeline | ✅ Atendido | 2, 3 |
| Produto lê do banco, não da API | ✅ Atendido | 6, 7 |
| Solução web ou mobile | ✅ Web (mobile não testado em aparelho) | 6 |
| Bronze no MongoDB e prata no Neon | ✅ Atendido | 4, 5 |
| Cargas idempotentes | ✅ Atendido (repetição testada em réplica) | 5 |
| Orquestração com Prefect | ✅ Execução real concluída | 3 |
| Agendamento com Prefect | ✅ Execução agendada concluída em 05/12 às 06:00 | 3 |
| Transformação com Spark | ⚠️ Exemplo isolado em `ETL/spark_example/`, fora da pipeline | — |
| Credenciais centralizadas, fora do código | ✅ Atendido | 8 |

## Perguntas que podem fazer

**"Por que não ler direto da API?"**
Porque o produto ficaria preso à disponibilidade e ao formato da API, sem histórico e sem cruzamento. No banco, o dado já está validado e pode ser unido às denúncias.

**"O que acontece se rodar a pipeline duas vezes?"**
O bronze ganha um documento (é o histórico das extrações) e a prata continua com uma linha por dia e cidade.

**"O dia seco tem mais denúncias por dia, mas a correlação é positiva?"**
No período inteiro são 27 denúncias em 112 dias com chuva e 9 em 10 dias secos, por isso a média do dia seco é maior. A correlação considera a quantidade de chuva, e os dias que mais choveram concentram mais denúncias. Os dois efeitos vêm da distribuição feita pelo script de demonstração.

**"Por que não há dias de alerta?"**
Nenhum dos dias carregados chega a 20 mm.

**"Por que há execuções com falha no histórico do Prefect?"**
As execuções `funny-emu` e `belligerent-ape` falharam porque a tabela antiga do Neon não tinha a coluna `data_extracao`. A carga foi corrigida e a execução seguinte concluiu.

**"Por que pandas e não Spark?"**
São poucas centenas de linhas; subir um cluster custaria mais que o processamento. O exemplo em Spark mostra a mesma transformação para quando o volume justificar (detalhes em `ETL/spark_example/README.md`).

**"Como protegem dados pessoais?"**
A view usada na análise não tem nome, descrição nem protocolo, e o MCP só lê a tabela de clima e essa view.

## Plano B

- **Sem internet:** apresentem pelos prints deste arquivo; Atlas, Neon e a API dependem de rede.
- **Web não abre:** usem o painel Streamlit.
- **Login falha:** confiram se a API está rodando na porta 8000.

## Sobre os prints

| Prints | Origem |
|---|---|
| 01 | API pública Open-Meteo |
| 02 | Histórico local do Prefect: execução real contra o Atlas e o Neon |
| 03 | Servidor Prefect temporário com o agendamento real e a próxima execução (nada foi executado) |
| 04 | Painel lendo o Neon real |
| 05 a 11 | Aplicação rodando sobre uma **cópia local** do clima do Neon, com as mesmas 36 denúncias de demonstração geradas pelo mesmo script e contas de teste |
| 12 | Servidor Prefect local: execução disparada pelo agendamento contra o Atlas e o Neon |

Prints 01 a 11 de 04/12/2026. O print 12 e as consultas ao banco são de 05/12/2026.
