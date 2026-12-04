# S.O.S Cidade - Recife

Sistema de denuncias urbanas projetado para a cidade do Recife. A plataforma permite que os cidadaos registrem problemas urbanos de diversas naturezas e que gestores publicos acompanhem, filtrem e solucionem as ocorrencias de maneira centralizada e georreferenciada.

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
- Autenticacao: JSON Web Tokens (JWT) trafegados via Cookies (HttpOnly)
- Banco de Dados: PostgreSQL
- Cache: Redis (ioredis)
- Tarefas Agendadas: node-cron

---

## Estrutura de Diretorios

```text
S.O.S-Cidade/
├── backend/                      # API REST em Node.js
│   ├── prisma/                   # Schema do banco de dados relacional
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
│   │   │   ├── (auth)/           # Contexto de autenticacao e login
│   │   │   ├── (denunciante)/    # Interfaces restritas ao cidadao
│   │   │   └── (gestor)/         # Interfaces restritas ao orgao publico
│   │   ├── components/           # Componentes modulares e UI
│   │   ├── lib/                  # Utilitarios (store, configuracao de api)
│   │   └── middleware.ts         # Protecao de rotas Next.js
│   └── public/
│
└── docker-compose.yml            # Orquestracao dos servicos
```

---

## Perfis de Usuario

O sistema lida primariamente com dois perfis com niveis de permissao e interfaces totalmente distintos:

1. Denunciante (Cidadao)
Pode realizar novas denuncias e visualizar seu proprio historico de ocorrencias (incluindo aquelas registradas sob anonimato em sua conta). Nao tem acesso aos dados gerais da cidade.

2. Gestor (Poder Publico)
Nao pode criar denuncias. Seu foco e a visualizacao. Possui acesso a uma listagem em tabela de todas as denuncias ativas na cidade do Recife, permitindo alterar a situacao de uma ocorrencia (Ex: Em Andamento -> Finalizada) e acompanhar a concentracao espacial dos problemas por bairro via Mapa de Ocorrencias.

---

## Como Executar o Projeto Localmente

Todo o ambiente de desenvolvimento e banco de dados foi integrado utilizando Docker para facilitar a execucao e eliminar problemas de compatibilidade.

### Pre-requisitos
- Docker e Docker Compose instalados na maquina.

### Passos de Inicializacao

1. Clone o repositorio e abra o terminal na raiz do projeto (mesmo local onde esta o arquivo docker-compose.yml).
2. Execute o comando para construir e inicializar as maquinas virtuais:
   ```bash
   docker-compose up --build -d
   ```
3. O Docker iniciara automaticamente quatro servicos:
   - Banco de Dados (PostgreSQL na porta 5432)
   - Cache (Redis na porta 6379)
   - Backend API (Node.js na porta 8000)
   - Frontend Web (Next.js na porta 3000)

4. Apos o terminal concluir a subida dos servicos, aguarde alguns segundos para a geracao das tabelas do banco.
5. Acesse a aplicacao pelo navegador:
   - Web App: http://localhost:3000
   - Documentacao da API (Swagger): http://localhost:8000/api-docs

---

## Integracao de Componentes Chaves

### 1. Sistema de Mapas (Leaflet)
Para a visualizacao do Gestor, o frontend conta com um componente customizado de mapas que agrupa dinamicamente denuncias proximas por bairro utilizando Leaflet. Foi construido um fallback interno de coordenadas aproximadas dos bairros do Recife associado a uma consulta de Geocoding sob demanda.

### 2. Cache e Performance (Redis)
Rotas custosas (como listar denuncias massivamente para os mapas) possuem cache no Redis. Para preservar consistencia, a politica de cache e limpa toda vez que qualquer operacao de escrita, atualizacao ou exclusao de denuncia e realizada. Um Cron job noturno garante que nao havera chaves residuais de longo prazo.

### 3. Protecao e Rotas Seguras
Ao fazer login, o backend injeta as credenciais do usuario em um Cookie seguro e criptografado (HttpOnly). O Frontend Next.js utiliza o seu Middleware de Servidor para validar se o usuario pode acessar determinada URL de acordo com o cargo armazenado na sessao, bloqueando tentativas de burla.

---

## Rotas do Frontend

| Caminho da URL           | Publico-Alvo | Funcionalidade Principal                          |
|--------------------------|--------------|---------------------------------------------------|
| /                        | Todos        | Autenticacao e Direcionamento Inicial             |
| /homepage-denunciante    | Denunciante  | Tela de boas-vindas do cidadao                    |
| /nova-denuncia           | Denunciante  | Formulario guiado de abertura de denuncia         |
| /minhas-denuncias        | Denunciante  | Historico de solicitacoes do usuario atual        |
| /dashboard               | Gestor       | Visão estatística básica das denúncias + filtros  |
| /denuncias-recentes      | Gestor       | Painel de administracao (Tabela de ocorrencias)   |
| /mapa-ocorrencias        | Gestor       | Visao cartografica dos chamados em aberto         |

---

## Endpoints do Backend

Todas as chamadas exigem autenticacao (exceto login/cadastro). Os dados tecnicos estruturados e modelos JSON devem ser acessados e testados nativamente atraves da pagina do Swagger.

| Verbo HTTP | Endpoint            | Contexto                            |
|------------|---------------------|-------------------------------------|
| POST       | /auth/login         | Gera sessao de Cookie HttpOnly      |
| POST       | /auth/logout        | Limpa Cookie da sessao              |
| POST       | /users              | Cadastra novo cidadao               |
| GET        | /denuncias          | Lista ocorrencias (suporta paginacao)|
| POST       | /denuncias          | Registra uma nova ocorrencia        |
| GET        | /denuncias/{id}     | Busca detalhes de uma ocorrencia    |
| PATCH      | /denuncias/{id}     | Altera status da ocorrencia         |
| DELETE     | /denuncias/{id}     | Remove uma ocorrencia do banco      |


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
2. Instale as dependências da pipeline e do dashboard:
   ```powershell
   pip install -r ETL/requirements.txt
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
