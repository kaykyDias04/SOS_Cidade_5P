# Documentação da pipeline de dados — S.O.S Cidade

O S.O.S Cidade recebe denúncias de problemas urbanos no Recife. A pipeline traz o histórico do clima de uma API pública para o banco e permite cruzar a chuva com as denúncias.

- [1. Visão geral](#1-visão-geral)
- [2. APIs utilizadas](#2-apis-utilizadas)
- [3. Etapas da pipeline](#3-etapas-da-pipeline)
- [4. Bancos de dados](#4-bancos-de-dados)
- [5. Frameworks e bibliotecas](#5-frameworks-e-bibliotecas)
- [6. Como executar](#6-como-executar)
- [7. Produtos obtidos a partir da pipeline](#7-produtos-obtidos-a-partir-da-pipeline)
- [8. Credenciais e segurança](#8-credenciais-e-segurança)
- [9. Limitações conhecidas](#9-limitações-conhecidas)

## 1. Visão geral

```mermaid
flowchart LR
    A["Open-Meteo Archive<br/>(API pública)"] --> B["MongoDB Atlas<br/>bronze: JSON bruto"]
    B --> C["Transformação<br/>(pandas)"]
    C --> D["NeonDB (PostgreSQL)<br/>prata: clima_historico"]
    D --> V["view vw_denuncias_clima"]
    H["Denúncias do aplicativo"] --> V
    D --> P["Web, mobile e Streamlit"]
    V --> P
    D --> M["Servidor MCP"]
    V --> M
    O["Prefect (orquestração e agendamento)"] -.-> B
    O -.-> C
    O -.-> D
```

Os produtos leem o clima do banco. Nenhum deles consulta a Open-Meteo diretamente.

## 2. APIs utilizadas

### Open-Meteo Archive (fonte dos dados)

| Item | Valor |
|---|---|
| Endereço | `https://archive-api.open-meteo.com/v1/archive` |
| Autenticação | Não exige chave |
| Local | Recife (latitude -8.0476, longitude -34.8770) |
| Fuso | `America/Recife` |
| Período padrão | Últimos 90 dias, terminando em D-2 (dois dias antes de hoje) |
| Formato | JSON |

| Variável diária da API | Coluna no banco | Unidade |
|---|---|---|
| `temperature_2m_max` | `temp_max_c` | °C |
| `temperature_2m_min` | `temp_min_c` | °C |
| `temperature_2m_mean` | `temp_media_c` | °C |
| `precipitation_sum` | `precipitacao_mm` | mm |
| `wind_speed_10m_max` | `vento_max_kmh` | km/h |

Exemplo de chamada:

```text
https://archive-api.open-meteo.com/v1/archive?latitude=-8.0476&longitude=-34.877&start_date=2026-11-26&end_date=2026-12-02&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,wind_speed_10m_max&timezone=America%2FRecife
```

### Google Gemini (opcional)

Usado só pelo assistente de IA e pelo servidor MCP para transformar perguntas em consultas SQL. Não é fonte de dados da pipeline.

## 3. Etapas da pipeline

O fluxo `pipeline-clima-recife`, em [`ETL/flow_prefect.py`](../ETL/flow_prefect.py), executa cinco tarefas em sequência:

| # | Tarefa no Prefect | O que faz | Código |
|---|---|---|---|
| 1 | `extrair_api_open_meteo` | Chama a API e anota na resposta a cidade, o período e `data_extracao` | [`ETL/extract.py`](../ETL/extract.py) |
| 2 | `carregar_mongodb_atlas` | Grava o JSON bruto como um novo documento (bronze) | [`ETL/load.py`](../ETL/load.py) |
| 3 | `extrair_mongodb_atlas` | Relê do MongoDB a carga mais recente da cidade | [`ETL/extract.py`](../ETL/extract.py) |
| 4 | `transformar_clima` | Converte o documento em uma linha por dia e valida os dados | [`ETL/transform.py`](../ETL/transform.py) |
| 5 | `carregar_neondb` | Grava na tabela `clima_historico` com UPSERT (prata) | [`ETL/load.py`](../ETL/load.py) |

As tarefas que dependem de rede (1, 2, 3 e 5) tentam de novo até três vezes, com intervalo de 10 segundos.

### Transformação

- Cada posição das listas diárias da API vira uma linha da tabela.
- Datas inválidas, duplicatas de `(data, cidade)` e lotes vazios interrompem a carga.
- Valor ausente continua nulo. Ele nunca vira zero, porque zero significaria "não choveu".
- A quantidade de registros é conferida entre a bronze e a prata.

### Carga idempotente

- Na bronze, cada execução acrescenta um documento. O histórico das extrações é preservado.
- Na prata, a chave é `(data, cidade)` com `INSERT ... ON CONFLICT DO UPDATE`: rodar de novo atualiza as linhas em vez de duplicar.
- Se a quantidade confirmada no banco não bater com a enviada, a transação inteira é desfeita.

### Orquestração e agendamento

O Prefect orquestra as tarefas e agenda a execução diária às 06:00 no horário do Recife (cron `0 6 * * *`, deployment `clima-recife-diario`). O agendamento só roda enquanto o servidor do Prefect e o processo `--serve` estiverem ligados. A primeira execução agendada observada foi em 05/12/2026, às 06:00, e terminou com sucesso.

## 4. Bancos de dados

### MongoDB Atlas — camada bronze

Banco `OpenMeteo`, coleção `ClimaBrasil`. Guarda a resposta da API como veio, com quatro campos acrescentados:

| Campo | Conteúdo |
|---|---|
| `_cidade` | Cidade consultada |
| `_data_inicio`, `_data_fim` | Período pedido à API |
| `data_extracao` | Data e hora da extração (UTC) |
| `daily` | Listas diárias devolvidas pela API |

Documentos gravados por versões antigas da ETL podem não ter `data_extracao`.

### NeonDB (PostgreSQL) — camada prata

Tabela `clima_historico`, com chave primária `(data, cidade)`:

| Coluna | Tipo |
|---|---|
| `data` | `date` |
| `cidade` | `text` |
| `temp_max_c`, `temp_min_c`, `temp_media_c` | `double precision` |
| `precipitacao_mm` | `double precision` |
| `vento_max_kmh` | `double precision` |
| `data_extracao` | `timestamp with time zone` |

A view `vw_denuncias_clima` junta cada denúncia ao clima do dia da ocorrência. Ela não expõe nome, descrição, protocolo nem usuário, e calcula `choveu` (mais de 0 mm) e `alerta_chuva` (20 mm ou mais). As migrations estão em [`backend/prisma/migrations`](../backend/prisma/migrations).

O mesmo Neon guarda as tabelas do aplicativo (`User`, `Denuncia`, `Notificacao`).

### Redis (opcional)

Cache das listagens do aplicativo. Não faz parte da pipeline.

## 5. Frameworks e bibliotecas

| Camada | Ferramentas |
|---|---|
| Linguagem da pipeline | Python 3.14 |
| Extração | `requests` 2.34 |
| Bronze | `pymongo` 4.19 |
| Transformação | `pandas` 3.1 |
| Prata | `SQLAlchemy` 2.0.59 e `psycopg` 3.3 |
| Orquestração | Prefect 3.9 |
| Configuração | `python-dotenv` 1.2 |
| Painel | Streamlit 1.68 |
| Servidor MCP | FastMCP 4.2, `google-genai` 3.6 e `psycopg2` |
| Backend | Node.js 24, Express, TypeScript e Prisma 5 |
| Web | Next.js 16 e React 19 |
| Mobile | Expo 56 e React Native 0.85 |
| Exemplo de Spark | PySpark 3.5.3 em Docker |

O `SQLAlchemy` precisa ficar na série 2.0: com a 2.1, o agendador do Prefect 3.9.0 não cria execuções. O teste [`ETL/tests/test_agendamento.py`](../ETL/tests/test_agendamento.py) cobre esse caso.

## 6. Como executar

Os comandos são para PowerShell, **na raiz do projeto**.

### Pré-requisitos

- Python 3.14 e Git.
- Uma conta no MongoDB Atlas e um banco no Neon.
- Node.js 24, para o backend e a web.
- Docker, só para o exemplo de Spark.

### 6.1 Baixar o código

```powershell
git clone https://github.com/kaykyDias04/SOS_Cidade_5P.git
```

```powershell
cd SOS_Cidade_5P
```

Enquanto a pipeline não estiver na `main`, mude para a branch dela:

```powershell
git checkout feat/integracao-dados-neon
```

### 6.2 Configurar as credenciais

```powershell
Copy-Item .env.example .env
```

Preencha no `.env`:

| Variável | Para que serve |
|---|---|
| `MONGODB_URI` | Conexão com o MongoDB Atlas |
| `NEON_DATABASE_URL` | Conexão com o Neon |
| `GEMINI_API_KEY` | Opcional: perguntas em linguagem natural |

O `.env` não é versionado. Não envie senhas nem chaves ao repositório.

### 6.3 Instalar a pipeline

```powershell
python -m venv ETL\.venv
```

```powershell
.\ETL\.venv\Scripts\python.exe -m pip install -r ETL\requirements.txt
```

### 6.4 Executar a pipeline

Execução única, sem precisar de servidor do Prefect:

```powershell
.\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --ephemeral
```

Com período definido:

```powershell
.\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --ephemeral --inicio 2026-01-01 --fim 2026-12-02
```

Conferência no console SQL do Neon:

```sql
SELECT count(*) AS linhas, count(DISTINCT (data, cidade)) AS chaves, min(data), max(data)
FROM clima_historico;
```

### 6.5 Agendar a execução diária

Em um terminal, o servidor do Prefect (interface em http://127.0.0.1:4200):

```powershell
.\ETL\.venv\Scripts\prefect.exe server start
```

Em outro, aponte o Prefect para esse servidor (só na primeira vez):

```powershell
.\ETL\.venv\Scripts\prefect.exe config set PREFECT_API_URL=http://127.0.0.1:4200/api
```

E inicie o agendador:

```powershell
.\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --serve
```

### 6.6 Backend e web

```powershell
Copy-Item backend\.env.example backend\.env
```

Preencha `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` e `DATA_ENCRYPTION_KEY` (64 caracteres hexadecimais). Sem Redis, deixe `REDIS_URL` vazio. As demais variáveis estão no [README](../README.md#configuracao-da-api-backendenvexample).

```powershell
npm --prefix backend ci
```

```powershell
npm --prefix backend run migrate:deploy
```

```powershell
npm --prefix backend run build
```

```powershell
npm --prefix backend start
```

Em outro terminal:

```powershell
npm --prefix frontend ci
```

```powershell
npm --prefix frontend run build
```

```powershell
npm --prefix frontend run start
```

A web abre em http://localhost:3000. Para criar contas de gestor em um banco que não seja local, defina `SEED_GESTOR_SENHA` e rode `npx prisma db seed` na pasta `backend`. As denúncias de demonstração vêm de `npm --prefix backend run seed:demo`, com `SEED_DEMO_SENHA` definida.

### 6.7 Painel Streamlit

```powershell
.\ETL\.venv\Scripts\python.exe -m streamlit run dashboard\app.py
```

### 6.8 Servidor MCP

```powershell
python -m venv MCP\.venv
```

```powershell
.\MCP\.venv\Scripts\python.exe -m pip install -r MCP\requirements.txt
```

```powershell
.\MCP\.venv\Scripts\python.exe MCP\cliente_teste.py
```

Os comandos `listar tabelas`, `descrever tabelas` e `contar linhas` funcionam sem chave do Gemini. Detalhes em [`MCP/README.md`](../MCP/README.md).

### 6.9 Exemplo de Spark

```powershell
docker build -t sos-cidade-spark ETL/spark_example
```

```powershell
docker run --rm sos-cidade-spark
```

### 6.10 Testes da pipeline e do MCP

Com as dependências do MCP também instaladas em `ETL\.venv`:

```powershell
.\ETL\.venv\Scripts\python.exe -m unittest discover -s ETL/tests -v
```

## 7. Produtos obtidos a partir da pipeline

| Produto | O que entrega | Onde está |
|---|---|---|
| Web: Inteligência Climática | Indicadores de chuva, temperatura e vento, e o cruzamento com as denúncias | [`frontend/`](../frontend) e rotas `/clima/*` em [`backend/`](../backend) |
| Painel Streamlit | Filtros por cidade, período e chuva, séries e tabela | [`dashboard/app.py`](../dashboard/app.py) |
| Servidor MCP | Consultas somente leitura para assistentes de IA | [`MCP/`](../MCP) |
| Assistente de IA | Perguntas em português sobre os dados (exige Gemini) | rota `/clima/perguntar` |
| Aplicativo mobile | Indicadores e histórico climático | [`mobile/`](../mobile) |

## 8. Credenciais e segurança

- As credenciais ficam em arquivos `.env`, ignorados pelo Git. O repositório só tem arquivos de exemplo.
- [`ETL/config.py`](../ETL/config.py) é o ponto único de configuração da pipeline, do painel e do MCP.
- O MCP e o assistente só leem `clima_historico` e `vw_denuncias_clima`, com validação do SQL. Um papel somente leitura no banco é recomendado ([`papel-somente-leitura.sql`](../backend/prisma/sql/papel-somente-leitura.sql)).

## 9. Limitações conhecidas

- A transformação principal usa pandas. O Spark aparece só como exemplo separado em `ETL/spark_example/`, fora da pipeline, e não foi executado na preparação desta entrega.
- O agendamento depende de um computador ligado com o Prefect em execução.
- As denúncias usadas na demonstração são fictícias, geradas por script com datas escolhidas conforme a chuva. A correlação mostra o cruzamento funcionando, não uma conclusão sobre o Recife.
- O aplicativo mobile não foi testado em aparelho.
