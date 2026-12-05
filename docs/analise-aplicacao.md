# Análise completa — S.O.S Cidade (04/12/2026)

Branch analisada: `feat/integracao-dados-neon`.

## Status das correções

Feitas na mesma data, na árvore de trabalho (sem commit). O restante deste documento descreve o estado **antes** delas.

| Itens | Situação |
|---|---|
| Críticos 1–5 (acesso a denúncias, anonimato, SQL da IA no backend e no MCP, Next.js) | Corrigidos. O papel somente leitura do item 3 precisa ser criado no Neon (`backend/prisma/sql/papel-somente-leitura.sql`) |
| Fluxos quebrados 6–8 | Corrigidos. Denúncias identificadas que o web antigo gravou como "Anônimo" não foram reescritas |
| Alto, backend | Corrigidos: campos definidos pelo servidor, validação, limites por tempo, datas na view (nova migration) e cache criptografado |
| Alto, web e mobile | Corrigidos: cookie HttpOnly, sessão expirada, leitura de todas as páginas, contratos e mapa |
| Alto, infra e processo | Corrigidos: migrations no Compose, relatórios de CI e senhas dos seeds. Falta conferir se o ambiente publicado usa a chave de exemplo ou as senhas antigas |
| Médio e baixo | Corrigidos em boa parte (ver pendências) |
| Limpeza e documentação | Feitas. A pasta `Projetos 5/` não foi apagada |

Pendências conhecidas:

- As imagens continuam em base64 no banco; a correlação climática e os painéis do gestor ainda carregam todos os registros (agregar exige API nova).
- O limite por tempo fica em memória, por instância. Usuários do web podem compartilhar o IP do proxy.
- O token não é revogado no logout; só deixa de valer quando expira ou quando a conta é excluída. Um gestor ainda pode excluir outro gestor.
- O cron noturno continua apenas registrando em log.
- A auditoria do mobile ainda aponta 13 avisos (nenhum crítico); parte depende do Expo 58. O app Android precisa de chave própria do Google Maps.
- `frontend/src/middleware.ts` usa a convenção que o Next marca como depreciada (`proxy.ts`).
- Não executados: Maestro, aparelho ou emulador, Gemini real, GitHub Actions, build do exemplo Spark.

Verificação depois das correções:

| Verificação | Resultado |
|---|---|
| Backend: testes unitários / de API | 82/82 e 103/103 |
| E2E Playwright (web e API locais, Postgres e Redis descartáveis) | 10/10 |
| ETL e MCP / web / mobile | 43/43, 32/32 e 49/49 |
| Typecheck backend, web e mobile | sem erros |
| Lint web | 0 erros, 12 avisos |
| `npm audit` backend / web / mobile | 0, 0 e 13 (nenhum crítico) |
| Imagens Docker de produção (API e web, Node 24) | constroem, sobem e rodam sem root |

O E2E revelou mais uma falha, também corrigida: uma listagem lida antes de uma denúncia nova ser gravada podia voltar ao cache e escondê-la por até 60 segundos.

## Veredito

**Não está pronta para uso com dados reais.** A base é razoável (camadas claras, testes passando, criptografia correta), mas há falhas que expõem dados de cidadãos e três fluxos principais que não funcionam como a tela indica.

## Arquitetura

| Parte | Tecnologia |
|---|---|
| `backend/` | Express, Prisma, PostgreSQL (Neon), Redis, JWT, assistente Gemini |
| `frontend/` | Next.js (App Router), Zustand, Leaflet, shadcn/ui |
| `mobile/` | Expo / React Native |
| `ETL/`, `MCP/`, `dashboard/` | Open-Meteo → MongoDB → Neon, Prefect, FastMCP, Streamlit |
| `.github/`, `tests/`, `e2e/` | GitHub Actions, Jest/Supertest, Playwright, Maestro |

## Verificações executadas

| Verificação | Resultado |
|---|---|
| Testes unitários do backend | 48/48 passaram (cobertura: 72% das instruções, 57% dos ramos) |
| Testes de API (`tests/`, banco simulado) | 73/73 passaram |
| Testes ETL/MCP | 20/20 passaram |
| Testes do frontend | 8/8 passaram, mas testam um módulo que a aplicação não usa |
| Typecheck backend, web e mobile | sem erros |
| Lint web | 25 erros, 31 avisos |
| `npm audit` backend (produção) | 1 moderada (`qs`) |
| `npm audit` web (produção) | 27: 3 críticas, 15 altas |
| `npm audit` mobile (produção) | 27: 2 críticas, 17 altas |

Não executado: build de produção, E2E (Playwright/Maestro), nada contra banco, Gemini ou navegador reais. O Docker estava desligado.

Legenda: **[R]** reproduzido localmente · **[C]** confirmado por leitura do código · **[S]** suspeita.

## Crítico — segurança e privacidade

1. **[C] Qualquer usuário logado lê qualquer denúncia.** `backend/src/routes/denuncia.routes.ts:13` não verifica dono nem papel. IDs são sequenciais e o cadastro é aberto; a resposta traz descrição e nome já descriptografados.
   Correção: permitir só gestor ou o dono.
2. **[R] Denúncia anônima não é anônima.** A resposta inclui `userId` (`denuncia.service.ts:83-85`, `parseImagens`). Um gestor cruza com `GET /users?role=DENUNCIANTE` e obtém nome e e-mail.
   Correção: remover `userId` das respostas de denúncias anônimas.
3. **[R] A proteção do SQL gerado por IA é burlável, inclusive para a tabela `User`.** `backend/src/services/clima-sql.ts:50`: um apóstrofo dentro de um alias entre aspas faz o validador ignorar o trecho seguinte. `SELECT password AS "'" FROM "User" UNION ALL SELECT cidade AS "'" FROM clima_historico` é aceito. Também libera `pg_sleep`. Exploração via `/clima/perguntar` exige conta de gestor induzindo o modelo (essa etapa não foi testada).
   Correção principal: papel Postgres somente leitura com `GRANT SELECT` apenas em `clima_historico` e `vw_denuncias_clima`. Complemento: validar por AST.
4. **[R, pelo agente revisor] O servidor MCP tem mais variantes do mesmo bypass.** `MCP/banco.py:35-76,230,261`: `FROM"User"` sem espaço, join entre parênteses, CTE com o nome da tabela. Sem `statement_timeout` nem limite de linhas na consulta.
5. **[C] Next.js 16.2.3 com avisos críticos** (incluindo execução remota de código sem autenticação, segundo o `npm audit`). Correção: atualizar para 16.5.0 ou superior.

## Crítico — fluxos quebrados

6. **[C] Cidadão no mobile não vê as próprias denúncias.** `mobile/src/lib/api.ts` chama `GET /denuncias` (só gestor, 403). Usar `/denuncias/minhas`.
7. **[C] Identificação invertida no web.** `frontend/src/components/form-denuncias.tsx:176`: denúncia identificada é gravada com o nome "Anônimo".
8. **[C] "Criar gestor" cria um cidadão e informa sucesso.** Web e mobile enviam `role: GESTOR`; `backend/src/services/user.service.ts:17` força `DENUNCIANTE`. Falta uma rota autenticada para criar gestores.

## Alto

### Backend
- **[R] O cliente controla campos do servidor** (`denuncia.service.ts:79-93`): cidadão cria denúncia já "Finalizada", com protocolo e data de criação forjados.
- **[C] Sem validação de entrada.** Campos ausentes ou IDs inválidos viram erro 500; `_limit` não tem teto; número e tamanho de imagens não são limitados; corpo de 20 MB aceito até em rotas sem login.
- **[C] Sem rate limit** em login, cadastro e `/clima/perguntar` (custo de Gemini).
- **[S] Uma data inválida pode derrubar a view analítica.** `dataOcorrencia` é texto livre (`2026-02-31` foi aceito pelo serviço) e a view aplica `to_date` (`migration.sql:90-92`). Quebraria assistente, MCP e dashboard. Não testado em Postgres.
- **[C] Dados descriptografados no Redis** (`denuncia.service.ts:55-65`): a criptografia em repouso não vale para o cache.

### Web e mobile
- **[C] Token legível por JavaScript** (`useAuthStore.ts:48`), por 7 dias para um JWT de 24h. Contradiz o README (HttpOnly).
- **[C] Sessão expirada não é tratada**; no web o usuário fica preso como "logado".
- **[C] Dashboards e mapa calculam sobre só 50 registros** (`useDenuncias.ts:16-29`).
- **[C] Sidebar do cidadão chama a listagem de gestor** e sempre falha.
- **[C] Contratos divergentes:** "Resolvido" × "Finalizada", rótulos de tipo diferentes, datas `dd/mm/aaaa` × ISO.
- **[C/S] Popup do Leaflet sem escape** (`mapa-ocorrencias.tsx:390`); bairro `constructor` ou `__proto__` quebra o mapa.

### Infra e processo
- **[C] `docker compose up` não aplica migrations** (estágio `dev` só roda `npm run dev`), ao contrário do README.
- **[C] Relatórios de qualidade inventam sucesso:** sem token, sem execuções ou com erro de API mostram 100% (`metricas_relatorios.py:111-228`); `tests/run-tests.ps1` grava "SUCESSO (100%)" sem checar o código de saída.
- **[C] Senhas e chaves conhecidas:** `seed.ts` cria/redefine gestor com senha pública; o README manda rodar o seed de demonstração contra o Neon; a chave de criptografia de exemplo é válida.

## Médio e baixo

- JWT sem revogação (usuário excluído continua válido por 24h); gestor pode excluir outros gestores e a si mesmo; gestor também consegue criar denúncia.
- Swagger público; sem `helmet`; chave do Gemini na URL; chamada ao Gemini sem timeout.
- Redis usa `KEYS`; listagens devolvem imagens base64 guardadas no banco; correlação carrega todas as denúncias em memória.
- Cron "consolida métricas" só escreve no log; no plano gratuito do Render pode nem rodar.
- Middleware web não cobre `/gestores` e confia em cookie de papel (a API continua autorizando).
- Compose expõe Postgres e Redis em todas as interfaces; Node 18 sem suporte, container como root.
- CI não roda os testes Python; dependências Python sem versão fixa; actions presas por tag.
- Dockerfile web não recebe `NEXT_PUBLIC_API_URL`.
- Mobile pede permissões de localização e áudio sem uso; notificação de mudança de status aparece no aparelho do gestor.
- ETL valida volumetria depois do commit; dashboard mostra 0,0 mm para coluna toda nula.

## Limpeza e documentação

- `mobile/mobile/` é cópia antiga sem uso; camadas `mobile/src/{viewmodels,services,screens,navigation,models}` mortas.
- `backend/scaffold.js` (traz segredo padrão antigo), `backend/vercel.json`, `prof-data-table.tsx`, `error-boundary.tsx` sem uso.
- Raiz: `Projetos 5/` (repositório aninhado vazio), `docs.lnk` (expõe caminho local e nome da máquina), `saida-rodada-*.md`. `.env.production` não é ignorado na raiz nem em `ETL/`.
- README desatualizado: faltam mobile, `/gestores`, notificações; estrutura de pastas diverge.
- Busca por padrões no histórico do git não achou credencial real aparente (não exaustiva).

## Pontos positivos

- Separação rotas → controllers → services → repositories.
- AES-256-GCM bem implementado; falha cedo sem `JWT_SECRET` ou chave.
- Máquina de estados da denúncia com erros 409/404 claros; notificações checam dono.
- ETL com UPSERT parametrizado, nulos preservados e camada bronze mantida; view sem PII direta.
- Workflows com permissões declaradas e sem `pull_request_target`.
- Tela de inteligência climática modular; mobile nativo usa SecureStore.

## Plano sugerido

1. **Imediato:** itens 1, 2, 3, 4 e 5; trocar senhas de gestor semeadas se o banco publicado as usa.
2. **Em seguida:** itens 6, 7 e 8; lista de campos aceitos e validação na criação de denúncia; rate limit.
3. **Depois:** sessão e cookie no web; contratos únicos de status/data/tipo; agregação no servidor para dashboards; migrations no Compose.
4. **Higiene:** remover código morto, corrigir relatórios de CI, rodar testes Python no CI, atualizar README.

Cada correção de 1–8 deve ganhar um teste: os 149 testes atuais passam com essas falhas presentes.
