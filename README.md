# S.O.S Cidade - Recife

Sistema de denuncias urbanas projetado para a cidade do Recife. A plataforma permite que os cidadaos registrem problemas urbanos de diversas naturezas e que gestores publicos acompanhem, filtrem e solucionem as ocorrencias de maneira centralizada e georreferenciada.

> **Engenharia de Dados:** a [documentação da pipeline](docs/pipeline.md) explica as etapas, as APIs, os bancos, os frameworks e como executar. O caminho do dado é Open-Meteo → MongoDB Atlas (bronze) → pandas → NeonDB (prata) → produtos.

---

## Descricao Geral do Projeto

O S.O.S Cidade tem o objetivo de servir como ponte oficial de comunicacao sobre zeladoria urbana entre o recifense e a prefeitura ou orgaos publicos. 

O cidadao acessa o portal, registra uma nova ocorrencia identificando o tipo de problema e o bairro exato. Caso opte, a denuncia pode ser anonima.
Do outro lado, o gestor publico tem acesso a um painel analitico (Dashboard) e um Mapa Interativo atualizado em tempo real, onde as denuncias sao agrupadas por bairro para rapida tomada de decisao e priorizacao de acoes publicas.

---

## Arquitetura e Tecnologias Utilizadas

O sistema possui uma arquitetura moderna dividida entre Frontend, Backend e servicos de Infraestrutura rodando de forma isolada via Docker.

### Frontend
- Framework: Next.js (App Router)
- Linguagem: TypeScript
- Estilizacao: TailwindCSS e Shadcn/ui
- Mapas: Leaflet (React Leaflet)
- Gerenciamento de Estado Global: Zustand

### Backend
- Ambiente: Node.js com Express
- Linguagem: TypeScript
- ORM: Prisma
- Autenticacao: JSON Web Tokens (JWT) em Cookie HttpOnly (web) ou cabecalho Bearer (mobile)
- Banco de Dados: PostgreSQL
- Cache: Redis (ioredis)
- Tarefas Agendadas: node-cron

### Mobile
- Expo / React Native (`mobile/`), com o token guardado no SecureStore

---

## Estrutura de Diretorios

```text
S.O.S-Cidade/
├── backend/                      # API REST em Node.js
│   ├── prisma/                   # Schema, migrations, seeds e SQL do papel somente leitura
│   └── src/
│       ├── controllers/          # Controladores das rotas
│       ├── jobs/                 # Tarefas agendadas (Cron)
│       ├── lib/                  # Instancias estaticas (Redis, Prisma)
│       ├── middlewares/          # Validacoes e Autenticacao
│       ├── repositories/         # Persistencia de dados
│       ├── routes/               # Declaracao de Endpoints
│       ├── services/             # Regras de Negocio e Cache
│       ├── app.ts                # Inicializacao Express e Swagger
│       └── server.ts             # Entrypoint da aplicacao
│
├── frontend/                     # Aplicacao Web em Next.js
│   ├── src/
│   │   ├── app/                  # Rotas da aplicacao Web
│   │   │   ├── login/            # Autenticacao e cadastro
│   │   │   ├── (denunciante)/    # Interfaces restritas ao cidadao
│   │   │   └── (gestor)/         # Interfaces restritas ao orgao publico
│   │   ├── components/           # Componentes modulares e UI
│   │   ├── hooks/ e store/       # Estado e carga de dados
│   │   ├── lib/                  # Cliente da API e regras compartilhadas (testadas)
│   │   └── middleware.ts         # Protecao de rotas Next.js
│   └── public/
│
├── mobile/                       # Aplicativo Expo / React Native
├── ETL/  MCP/  dashboard/        # Pipeline de dados, servidor MCP e painel Streamlit
├── tests/  e2e/                  # Testes de API (Jest) e ponta a ponta (Playwright)
├── docs/                         # Analises e evidencias de testes
└── docker-compose.yml            # Orquestracao do ambiente local
```

---

## Perfis de Usuario

O sistema lida primariamente com dois perfis com niveis de permissao e interfaces totalmente distintos:

1. Denunciante (Cidadao)
Pode realizar novas denuncias e visualizar seu proprio historico de ocorrencias (incluindo aquelas registradas sob anonimato em sua conta). Nao tem acesso aos dados gerais da cidade.

2. Gestor (Poder Publico)
Nao pode criar denuncias (a API recusa). Pode cadastrar outros gestores. Possui acesso a uma listagem em tabela de todas as denuncias ativas na cidade do Recife, permitindo alterar a situacao de uma ocorrencia (Ex: Em Andamento -> Finalizada) e acompanhar a concentracao espacial dos problemas por bairro via Mapa de Ocorrencias.

---

## Como Executar o Projeto Localmente

Todo o ambiente de desenvolvimento e banco de dados foi integrado utilizando Docker para facilitar a execucao e eliminar problemas de compatibilidade.

> O `docker-compose.yml` e apenas para desenvolvimento local: os valores padrao dele sao publicos.

### Pre-requisitos
- Docker e Docker Compose instalados na maquina.

### Passos de Inicializacao

1. Clone o repositorio e abra o terminal na raiz do projeto (mesmo local onde esta o arquivo docker-compose.yml).
2. Construa e inicialize os servicos:
   ```powershell
   docker compose up --build -d
   ```
3. Quatro servicos sobem: PostgreSQL (porta 5432, somente neste computador), Redis (6379, somente neste computador), API (8000) e Web (3000). A API aplica as migrations sozinha antes de iniciar.
4. Crie o gestor de teste (a conta e a senha de desenvolvimento estao em `backend/prisma/seed.ts`):
   ```powershell
   docker compose exec api npx prisma db seed
   ```
5. Acesse pelo navegador:
   - Web App: http://localhost:3000
   - Documentacao da API (Swagger): http://localhost:8000/api-docs

### Configuracao da API (`backend/.env.example`)

| Variavel | Para que serve |
|---|---|
| `DATABASE_URL` / `DIRECT_URL` | Conexao do Prisma (com pool) e das migrations (direta) |
| `REDIS_URL` | Cache das listagens |
| `JWT_SECRET` | Assinatura das sessoes (obrigatoria) |
| `DATA_ENCRYPTION_KEY` | 64 caracteres hexadecimais; criptografa os dados das denuncias. Nunca use a chave de exemplo em producao e nao troque a chave de um banco que ja tem dados |
| `AI_DATABASE_URL` | Papel somente leitura usado pelo assistente de IA e pelo MCP (recomendado) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Assistente de IA; sem a chave, `/clima/perguntar` responde 503 |
| `FRONTEND_URL` | Origens aceitas pelo CORS, separadas por virgula. Precisa incluir o endereco publicado do Web |
| `TRUST_PROXY` | Quantidade de proxies a frente da API (padrao 1). So aumente depois de conferir o IP que a API enxerga: um valor alto demais permite forja-lo |
| `ENABLE_SWAGGER` | Reativa o Swagger quando `NODE_ENV=production` |
| `SEED_GESTOR_SENHA` / `SEED_DEMO_SENHA` | Obrigatorias para rodar os seeds em banco que nao seja local |

O Web chama a API pelo proprio site, no caminho `/api`, para o cookie de sessao valer. O destino e definido por `API_PROXY_TARGET` (ou `NEXT_PUBLIC_API_URL`), com `http://localhost:8000` como padrao; o valor e gravado no `next build`. O cookie e `Secure`: fora de `localhost`, sirva o Web por HTTPS. Detalhes em `frontend/README.md` e, para o aplicativo, em `mobile/README.md`.

### Banco publicado (Neon)

1. Aplique as migrations: `npm --prefix backend run migrate:deploy` (o `npm start` da API tambem aplica).
2. No console SQL do Neon, rode `backend/prisma/sql/papel-somente-leitura.sql` trocando a senha do papel `sos_ia_leitura`.
3. Informe a URL desse papel em `AI_DATABASE_URL` na API e no `.env` do MCP. Sem ela, o SQL gerado pela IA roda com o usuario principal do banco e a unica barreira e o validador da aplicacao.

---

## Integracao de Componentes Chaves

### 1. Sistema de Mapas (Leaflet)
Para a visualizacao do Gestor, o frontend conta com um componente customizado de mapas que agrupa dinamicamente denuncias proximas por bairro utilizando Leaflet. Foi construido um fallback interno de coordenadas aproximadas dos bairros do Recife associado a uma consulta de Geocoding sob demanda.

### 2. Cache e Performance (Redis)
Rotas custosas (como listar denuncias massivamente para os mapas) possuem cache no Redis, com os dados das denuncias ainda criptografados. Para preservar consistencia, a politica de cache e limpa toda vez que qualquer operacao de escrita, atualizacao ou exclusao de denuncia e realizada. Um Cron job noturno garante que nao havera chaves residuais de longo prazo.

### 3. Protecao e Rotas Seguras
Ao fazer login, o backend grava a sessao em um Cookie HttpOnly, que o JavaScript da pagina nao consegue ler. O Middleware do Next.js apenas direciona a navegacao conforme o cargo; quem autoriza de fato e a API, que confere a cada chamada se a conta ainda existe, o cargo e o dono do registro.

- Denuncia anonima: o gestor nao recebe nem o nome nem o identificador do autor.
- Limites por tempo: login (em 15 minutos, 10 falhas por IP e e-mail e 30 por conta, de qualquer IP), cadastro (50 por hora por IP) e assistente de IA (20 perguntas em 10 minutos por conta). Os contadores ficam em memoria. Quem acessa pelo Web chega a API pelo proxy e pode compartilhar o mesmo IP.
- Assistente de IA e MCP: o SQL gerado passa por um validador com lista de tabelas e funcoes permitidas; use tambem o papel somente leitura.

---

## Rotas do Frontend

| Caminho da URL           | Publico-Alvo | Funcionalidade Principal                          |
|--------------------------|--------------|---------------------------------------------------|
| /                        | Todos        | Pagina inicial                                    |
| /login                   | Todos        | Autenticacao e cadastro                           |
| /homepage-denunciante    | Denunciante  | Tela de boas-vindas do cidadao                    |
| /nova-denuncia           | Denunciante  | Formulario guiado de abertura de denuncia         |
| /minhas-denuncias        | Denunciante  | Historico de solicitacoes do usuario atual        |
| /dashboard               | Gestor       | Visão estatística básica das denúncias + filtros  |
| /denuncias-recentes      | Gestor       | Painel de administracao (Tabela de ocorrencias)   |
| /mapa-ocorrencias        | Gestor       | Visao cartografica dos chamados em aberto         |
| /inteligencia-climatica  | Gestor       | Indicadores climaticos e assistente de IA         |
| /gestores                | Gestor       | Cadastro e remocao de gestores                    |

---

## Endpoints do Backend

Todas as chamadas exigem autenticacao, exceto login, logout, cadastro de cidadao e `/health`. Os modelos JSON estao no Swagger.

| Verbo  | Endpoint                    | Quem            | Contexto |
|--------|-----------------------------|-----------------|----------|
| POST   | /auth/login                 | Todos           | Abre a sessao (cookie HttpOnly e token) |
| POST   | /auth/logout                | Todos           | Limpa o cookie |
| POST   | /users                      | Todos           | Cadastra cidadao |
| POST   | /users/gestores             | Gestor          | Cadastra gestor |
| GET    | /users                      | Gestor          | Lista contas |
| DELETE | /users/{id}                 | Gestor          | Remove conta (nao a propria) |
| GET    | /denuncias                  | Gestor          | Lista com paginacao e filtros |
| GET    | /denuncias/minhas           | Logado          | Denuncias da propria conta |
| GET    | /denuncias/{id}             | Gestor ou autor | Detalhe (404 para os demais) |
| POST   | /denuncias                  | Denunciante     | Registra ocorrencia |
| PATCH  | /denuncias/{id}             | Gestor          | Altera a situacao |
| DELETE | /denuncias/{id}             | Gestor          | Remove ocorrencia |
| GET    | /notificacoes               | Logado          | Notificacoes da conta |
| PATCH  | /notificacoes/lidas         | Logado          | Marca todas como lidas |
| PATCH  | /notificacoes/{id}/lida     | Logado          | Marca uma como lida |
| GET    | /clima/historico, /clima/resumo | Logado      | Dados climaticos |
| GET    | /clima/correlacao           | Gestor          | Denuncias x clima |
| POST   | /clima/perguntar            | Gestor          | Assistente de IA |

Regras de `POST /denuncias`: tipo e bairro com ate 100 caracteres, descricao com ate 5000, `dataOcorrencia` em `AAAA-MM-DD` (aceita `dd/mm/aaaa`) e ate 4 imagens em data URL. Protocolo, situacao, nome e datas de registro sao definidos pelo servidor. A situacao e `Em Andamento` ou `Finalizada`.

Parametros das listagens: `_page`, `_limit` (maximo 500), `_imagens=0` (omite as imagens), `tipoDenuncia`, `bairroOcorrencia` e `situacao`.

---

## Pipeline de Dados (ETL), Inteligência Climática, MCP e Dashboard

A camada de dados do **S.O.S Cidade** integra dados meteorológicos históricos da API pública **Open-Meteo Archive** às ocorrências urbanas do Recife em uma arquitetura ponta a ponta:

### Fluxo Completo da Arquitetura de Dados

```text
API Open-Meteo Archive (JSON Bruto + data_extracao UTC)
        ↓
MongoDB Atlas — Camada Bronze (histórico preservado, sem apagar cargas anteriores)
        ↓
Transformação Python/Pandas (validação de nulos, datas, duplicatas e volumetria)
        ↓
NeonDB PostgreSQL — Camada Prata (`clima_historico`, PK `(data, cidade)`, UPSERT idempotente)
        + View analítica anonimizada (`vw_denuncias_clima`, sem PII / sem tabela `User`)
        ├──▶ Backend S.O.S Cidade (`/clima/*` + Assistente IA) ──▶ Web (`/inteligencia-climatica` + "Perguntar aos Dados") & Mobile (Expo)
        ├──▶ Servidor MCP (`MCP/`) — FastMCP + Gemini (`gemini-2.5-flash`) com allowlist segura
        └──▶ Dashboard Analítico Streamlit (`dashboard/app.py`)
```

### Estrutura dos Módulos de Dados

- `.env.example` (raiz): modelo centralizado com credenciais de MongoDB Atlas, NeonDB PostgreSQL, Gemini (`GEMINI_MODEL=gemini-2.5-flash`), parâmetros de janela dinâmica da ETL e políticas do MCP.
- `ETL/config.py`: ponto único de leitura de variáveis de ambiente (`.env` na raiz com fallback para `ETL/.env` e `MCP/.env`), normalização de URL PostgreSQL para SQLAlchemy + `psycopg` v3 (`postgresql+psycopg://`) e `psycopg2`, e cálculo dinâmico de janela de datas (`resolver_janela_datas`, padrão: últimos 90 dias encerrando em `D-2` em `America/Recife`).
- `ETL/extract.py`: classe `Extract` com `MongoClient` sob demanda (*lazy*), extração da Open-Meteo Archive com carimbo `data_extracao` (UTC ISO-8601) e leitura da carga mais recente no MongoDB (`extract_latest_from_mongo`).
- `ETL/transform.py`: classe `Transform` — seleciona a carga mais recente, rejeita batches vazios, datas nulas e duplicatas `(data, cidade)`, preserva valores ausentes como `NULL` (nunca `fillna(0)`), normaliza `data_extracao` para `TIMESTAMPTZ` e valida volumetria Bronze vs. Prata.
- `ETL/load.py`: classe `Load` com `MongoClient` *lazy* (não abre conexão Mongo ao gravar no NeonDB). Cria/migra defensivamente `clima_historico` com `PRIMARY KEY (data, cidade)`, `data_extracao TIMESTAMPTZ` e índice `(cidade, data)`, executa **`INSERT ... ON CONFLICT (data, cidade) DO UPDATE`** (idempotente, preservando histórico acumulado) e confirma volumetria no recorte carregado.
- `ETL/flow_prefect.py`: orquestração com **Prefect** (`@task` com `retries=3, retry_delay_seconds=10` nas etapas de rede e `@flow` `pipeline-clima-recife`), suportando execução sob demanda (`--inicio`, `--fim`, `--cidade`), modo efêmero local (`--ephemeral`, sem depender de `prefect server start`) e agendamento contínuo via `--serve` com cron diário `"0 6 * * *"` (`America/Recife`).
- `ETL/run_etl.py`: executor direto da pipeline via CLI com suporte aos mesmos argumentos de janela dinâmica e cidade.
- `MCP/`: servidor **FastMCP** somente leitura (`servidor.py`, `banco.py`, `assistente.py`, `cliente_teste.py`) conectado ao NeonDB e ao **Gemini (`gemini-2.5-flash`)**:
  - **Conexao propria:** usa `AI_DATABASE_URL` quando definida, com `statement_timeout` e teto de linhas em toda consulta.
  - **Allowlist estrita:** somente `clima_historico` e `vw_denuncias_clima` podem ser listadas, descritas, contadas ou consultadas via SQL (bloqueando `User`, `Denuncia`, `Notificacao` e catálogos internos).
  - **Eficiência SSL:** `esquema_completo()`, `descrever_tabela()` e `contar_linhas()` executam em **1 única conexão SSL**.
  - **Proteção contra truncamento silencioso:** `BancoComLimite` usa `fetchmany(limite + 1)` e devolve `{linhas, total_retornado, limite, truncado, aviso}` ao cliente e ao Gemini.
- `dashboard/app.py`: aplicação **Streamlit** conectada ao NeonDB via `ETL/config.py`, com filtro por **cidade**, período, condição de chuva, faixa de temperatura, indicadores (`st.metric`), séries temporais e tabela completa.
- `ETL/spark_example/`: exemplo isolado da transformação Bronze → Prata em **PySpark** (`transform_spark.py`, `Dockerfile` baseado em `apache/spark` com Java 17 + Python 3, `sample_open_meteo.json` e `README.md`).

### Decisão Arquitetural: Pandas na Pipeline Principal vs. PySpark Isolado em Docker

- A pipeline principal mantém **Pandas** porque o ambiente local Windows utiliza **Python 3.14 + OpenJDK 25** (sem `HADOOP_HOME`/`winutils.exe`), combinação na qual PySpark 3.5/4.x apresenta incompatibilidades de runtime, além de o volume diário da Open-Meteo (dezenas a centenas de linhas por carga) não justificar o overhead de subir JVM/Spark.
- O processamento distribuído com **PySpark DataFrame API** foi isolado em `ETL/spark_example/` com `Dockerfile` reproduzível (`Java 17 + Python 3`), atendendo ao diferencial técnico sem fragilizar a execução local ou o CI.

### Como Executar a Pipeline, o MCP, o Dashboard e o Exemplo PySpark

1. Copie `.env.example` para `.env` na raiz do repositório e preencha `MONGODB_URI`, `NEON_DATABASE_URL` e `GEMINI_API_KEY`:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Crie o ambiente virtual e instale as dependências da pipeline e do dashboard:
   ```powershell
   python -m venv ETL\.venv
   .\ETL\.venv\Scripts\python.exe -m pip install -r ETL/requirements.txt
   ```
3. Execute a pipeline ETL sob demanda (janela dinâmica de 90 dias alinhada a 2026+) ou com datas explícitas.
   - Se o perfil local do Prefect apontar para `http://127.0.0.1:4200/api`, inicie o servidor em outro terminal com `.\ETL\.venv\Scripts\prefect.exe server start` **ou** passe `--ephemeral` (também é possível rodar diretamente via `ETL/run_etl.py`):
   ```powershell
   # Opção A: com servidor Prefect local rodando em outro terminal (`prefect server start`)
   .\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --inicio 2026-01-01 --fim 2026-12-02 --cidade recife

   # Opção B: sem precisar subir servidor Prefect separado (modo efêmero)
   .\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --ephemeral --inicio 2026-01-01 --fim 2026-12-02 --cidade recife

   # Opção C: execução direta sem Prefect
   .\ETL\.venv\Scripts\python.exe ETL\run_etl.py --inicio 2026-01-01 --fim 2026-12-02 --cidade recife
   ```
4. Para manter o agendamento diário no **Prefect** (`06:00 America/Recife`, exige `prefect server start` ativo):
   ```powershell
   .\ETL\.venv\Scripts\python.exe ETL\flow_prefect.py --serve
   ```
5. Para aplicar migrations do Backend no NeonDB, popular dados de demonstração e subir a API direto da raiz do repositório (com `backend/.env` ou `.env` raiz configurados):
   ```powershell
   npm --prefix backend run migrate:deploy
   npm --prefix backend run seed:demo
   npm --prefix backend run dev
   ```
6. Inicie o **Dashboard Streamlit** a partir da raiz do projeto:
   ```powershell
   python -m streamlit run dashboard/app.py
   ```
7. Teste o **Servidor MCP** (consultas analíticas somente leitura + Gemini):
   ```powershell
   pip install -r MCP/requirements.txt
   python MCP/cliente_teste.py
   ```
8. Execute o exemplo isolado em **PySpark** via Docker:
   ```powershell
   docker build -t sos-cidade-spark ETL/spark_example
   docker run --rm sos-cidade-spark
   ```
9. Execute os testes unitários da stack de dados (`ETL/` + `MCP/`):
   ```powershell
   .\ETL\.venv\Scripts\python.exe -m unittest discover -s ETL/tests -v
   ```

---

## Testes

```powershell
npm --prefix backend run test:unit
```

```powershell
npm --prefix frontend test
```

```powershell
npm --prefix mobile test
```

Os testes de API ficam em `tests/` (banco simulado) e os testes ponta a ponta em `e2e/`. As saídas de rodadas geradas com apoio de IA ficam em `docs/testes/ia/`.
