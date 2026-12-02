# Resumo dos testes unitários mobile

Data da execução: 2026-12-02  
Comando: `npx jest --runInBand --coverage`  
Log: [resultados-jest.txt](./resultados-jest.txt)

## Resultado

| Arquivo de teste | Testes | Aprovados | Reprovados | Cobertura do código correspondente |
|---|---:|---:|---:|---:|
| `tests/unit/api.test.ts` | 9 | 9 | 0 | `src/lib/api.ts`: 100% |
| `tests/unit/notifications.test.ts` | 6 | 6 | 0 | `src/lib/notifications.ts`: 100% |
| `tests/unit/useAuthStore.test.ts` | 6 | 6 | 0 | `src/store/useAuthStore.ts`: 100% |
| `tests/unit/useDenunciasStore.test.ts` | 7 | 7 | 0 | `src/store/useDenunciasStore.ts`: 100% |
| **Total** | **28** | **28** | **0** | **100% em todos os arquivos medidos** |

Saída real do Jest: 4 suites aprovadas de 4; 28 testes aprovados de 28; nenhum snapshot.

## Cobertura e metas

| Métrica global | Resultado | Meta | Atingida |
|---|---:|---:|---|
| Branches | 100% (79/79) | 80% | Sim |
| Funções | 100% (45/45) | 85% | Sim |
| Linhas | 100% (132/132) | 85% | Sim |
| Statements | 100% (144/144) | 85% | Sim |

`Branches`/`branches` na cobertura são ramificações de controle do código-fonte (por exemplo, caminhos `if/else`), não branches Git. O total observado foi 79 ramificações instrumentadas e 79 cobertas; isso não significa 79 branches Git nem 79 testes. A suíte contém 28 testes.

Cobertura por arquivo medida pelo Jest:

| Arquivo | Statements | Branches | Funções | Linhas |
|---|---:|---:|---:|---:|
| `src/lib/api.ts` | 100% | 100% | 100% | 100% |
| `src/lib/notifications.ts` | 100% | 100% | 100% | 100% |
| `src/store/useAuthStore.ts` | 100% | 100% | 100% | 100% |
| `src/store/useDenunciasStore.ts` | 100% | 100% | 100% | 100% |

Destino configurado para os relatórios: `../resultados/cobertura-mobile`, relativo a `mobile/` (pasta `resultados/cobertura-mobile/` na raiz do repositório).

## Inventário dos testes reais

Os nomes abaixo correspondem aos `describe` e `it` encontrados nos quatro arquivos executados. O status individual foi atribuído a partir do resultado das suites no log.

### `tests/unit/api.test.ts`

`describe`: `Mobile API Client (src/lib/api.ts)`

1. `UN-MOBAPI-01: anexa Authorization Bearer quando existe authToken no SecureStore` — APROVADO
2. `UN-MOBAPI-02: omite Authorization quando SecureStore não possui token` — APROVADO
3. `UN-MOBAPI-03: retorna erro estruturado usando campos error ou message quando resposta HTTP falha` — APROVADO
4. `UN-MOBAPI-04: usa fallback de status HTTP quando corpo de erro não é JSON válido` — APROVADO
5. `UN-MOBAPI-05: trata erro de rede e exceção não-Error retornando Unknown error` — APROVADO
6. `UN-MOBAPI-06: authAPI.login e authAPI.logout enviam POST para rotas de autenticação` — APROVADO
7. `UN-MOBAPI-07: denunciasAPI.list monta paginação padrão e ignora filtros vazios` — APROVADO
8. `UN-MOBAPI-08: denunciasAPI getById, create, update e delete chamam endpoints e métodos corretos` — APROVADO
9. `UN-MOBAPI-09: usersAPI create, list (com e sem role) e delete chamam rotas esperadas` — APROVADO

### `tests/unit/notifications.test.ts`

`describe`: `Mobile Notifications (src/lib/notifications.ts)`

1. `UN-MOBNOTIF-01: configura handler de notificação em plataforma nativa com banner e lista ativos` — APROVADO
2. `UN-MOBNOTIF-02: em Platform.OS=web desabilita handler, registro e agendamento` — APROVADO
3. `UN-MOBNOTIF-03: no Android cria canal default e retorna true sem repedir permissão quando já concedida` — APROVADO
4. `UN-MOBNOTIF-04: no iOS não cria canal Android e solicita permissão quando não concedida` — APROVADO
5. `UN-MOBNOTIF-05: registrarNotificacoes captura falhas nativas e retorna false` — APROVADO
6. `UN-MOBNOTIF-06: notificarMudancaStatus agenda notificação imediata e trata falhas sem lançar` — APROVADO

### `tests/unit/useAuthStore.test.ts`

`describe`: `Mobile Auth Store (src/store/useAuthStore.ts)`

1. `UN-MOBAUTH-01: login de GESTOR persiste authToken e userRole no SecureStore e autentica no hook` — APROVADO
2. `UN-MOBAUTH-02: login mapeia qualquer perfil não-GESTOR para DENUNCIANTE e converte id numérico` — APROVADO
3. `UN-MOBAUTH-03: login com falha da API retorna erro (com fallback) e mantém sessão desautenticada` — APROVADO
4. `UN-MOBAUTH-04: login captura exceções inesperadas (Error e não-Error) e restaura isLoading` — APROVADO
5. `UN-MOBAUTH-05: logout limpa SecureStore e estado local mesmo quando authAPI.logout falha` — APROVADO
6. `UN-MOBAUTH-06: setUser atualiza user e isAuthenticated corretamente` — APROVADO

### `tests/unit/useDenunciasStore.test.ts`

`describe`: `Mobile Denuncias Store (src/store/useDenunciasStore.ts)`

1. `UN-MOBDEN-01: fetchDenuncias carrega envelope paginado e ordena opções únicas de tipos e bairros` — APROVADO
2. `UN-MOBDEN-02: fetchDenuncias aceita resposta em array simples e trata erro de API ou exceção` — APROVADO
3. `UN-MOBDEN-03: dispara notificarMudancaStatus apenas quando muda situação de denúncia do próprio usuário` — APROVADO
4. `UN-MOBDEN-04: setFiltros, limparFiltros, setPage e clearError atualizam estado e acionam nova consulta` — APROVADO
5. `UN-MOBDEN-05: createDenuncia insere nova ocorrência no topo da lista e trata falhas retornando null` — APROVADO
6. `UN-MOBDEN-06: updateDenuncia e updateDenunciaLocalmente atualizam apenas a denúncia alvo` — APROVADO
7. `UN-MOBDEN-07: deleteDenuncia remove item da lista e trata exceções sem propagar` — APROVADO

## Limitações e ocorrências

- Os testes unitários usam mocks para dependências nativas, armazenamento e chamadas HTTP; não provam o funcionamento integrado em um celular nem validam um backend real.
- A configuração de cobertura inclui apenas `src/lib` e `src/store`. As telas em `app/` não entram nessa medição.
- Na primeira execução, o Jest foi bloqueado pela ausência do peer `@react-native/jest-preset`; após autorização, a dependência foi adicionada e a execução foi repetida.
- Na execução seguinte, duas suites não carregaram por ausência do peer `test-renderer`; após autorização, foi adicionada a versão 1.2.0, alinhada ao React 19.2 do projeto. A execução final registrada neste arquivo passou com 28/28 testes.
- `npm ci` reportou 30 vulnerabilidades nas dependências (11 moderadas, 17 altas e 2 críticas). Não foi feita análise individual nem correção dessas vulnerabilidades nesta tarefa.
