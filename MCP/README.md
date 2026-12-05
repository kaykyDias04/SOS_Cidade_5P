# Servidor MCP — Inteligência Climática S.O.S Cidade (NeonDB + Gemini)

Servidor **Model Context Protocol (FastMCP)** em modo estritamente **somente leitura**, integrado ao PostgreSQL no **NeonDB** e ao **Google Gemini (`gemini-2.5-flash`)** para consultas analíticas sobre clima histórico e correlação anonimizada com denúncias urbanas.

## Segurança e Arquitetura

- **Credenciais centralizadas:** lê variáveis via `ETL/config.py` com prioridade para `.env` na raiz do repositório (veja `../.env.example`) e fallback para `ETL/.env` e `MCP/.env`.
- **Allowlist estrita de relações:** somente `clima_historico` e `vw_denuncias_clima` (configurável via `MCP_ALLOWED_RELATIONS`) podem ser listadas, descritas, contadas ou consultadas via SQL. Tabelas operacionais/PII (`User`, `Denuncia`, `Notificacao`, `_prisma_migrations`, `pg_catalog`, `information_schema`) são bloqueadas.
- **Validação do SQL:** um lexer único lê a consulta como o PostgreSQL; só funções de uma lista permitida, `FROM`/`JOIN` apenas sobre relações permitidas ou subconsultas `SELECT`, sem comentários, escapes ou `WITH RECURSIVE`. É a mesma lógica de `backend/src/services/clima-sql.ts`.
- **Papel somente leitura (recomendado):** defina `AI_DATABASE_URL` com um papel criado por `backend/prisma/sql/papel-somente-leitura.sql`. O validador é a segunda barreira; a permissão no banco é a principal.
- **Limites de execução:** cada consulta roda em transação somente leitura, com `statement_timeout` de 5 s e `LIMIT` aplicado no servidor.
- **Conexões eficientes:** `esquema_completo()`, `descrever_tabela()` e `contar_linhas()` executam em **1 única conexão SSL** somente leitura.
- **Proteção contra excesso de linhas:** `BancoComLimite` envolve a consulta em `LIMIT limite + 1` e devolve `{linhas, total_retornado, limite, truncado, aviso}`, evitando respostas distorcidas do Gemini quando há truncamento.

## Como rodar (PowerShell)

```powershell
cd MCP
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
# Configure NEON_DATABASE_URL e GEMINI_API_KEY no `.env` da raiz (ou em MCP/.env)
python cliente_teste.py             # teste interativo pelo terminal
fastmcp dev inspector servidor.py   # interface visual MCP Inspector
```

## Ferramentas MCP expostas

| Ferramenta | Descrição |
|---|---|
| `listar_tabelas` | Lista as relações analíticas permitidas presentes no NeonDB |
| `descrever_tabela(tabela)` | Retorna colunas e tipos de uma relação permitida |
| `contar_linhas(tabela)` | Conta registros de uma relação permitida |
| `executar_select(sql)` | Executa `SELECT` validado com limite e sinalização de `truncado` |
| `perguntar_ao_banco(pergunta)` | Gera SQL seguro com Gemini, executa no NeonDB e explica o resultado |

Comandos diretos no `cliente_teste.py` (sem acionar a API do Gemini): `listar tabelas`, `descrever tabelas` e `contar linhas`.

## Conectar no Claude Desktop / VS Code

```json
{
  "mcpServers": {
    "sos-cidade-clima": {
      "command": "C:\\caminho\\do\\repo\\MCP\\.venv\\Scripts\\python.exe",
      "args": ["C:\\caminho\\do\\repo\\MCP\\servidor.py"]
    }
  }
}
```
