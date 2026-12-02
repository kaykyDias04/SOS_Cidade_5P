# Relatório de testes mobile

Data de referência: 2026-12-02

## Objetivo

Registrar resultados verificáveis dos testes unitários mobile existentes e rastrear uma proposta de cenários E2E para o app SOS Cidade. Os E2E permanecem propostas; não são testes existentes nem foram executados.

## Estratégia

| Camada | Ferramenta/abordagem | Resultado nesta coleta |
|---|---|---|
| Unitários | Jest com `--runInBand --coverage` | Executado localmente; 28/28 testes aprovados |
| E2E mobile | Maestro em dispositivo/emulador | 25 cenários propostos e 2 fluxos públicos de captura criados; NÃO EXECUTADO neste ambiente |
| Automação | GitHub Actions e artefatos | Workflow mobile `workflow_dispatch` criado com upload dos artefatos após falha; ainda sem execução. Os E2E preexistentes são da versão web |

O Jest valida unidades com mocks. Não substitui execução nativa com permissões reais, interação com backend ou validação de persistência em dispositivo.

## Resumo numérico

| Tipo | Total | Aprovado | Reprovado | Bloqueado | Não executado |
|---|---:|---:|---:|---:|---:|
| Unitário Jest | 28 | 28 | 0 | 0 | 0 |
| E2E proposto | 25 | 0 | 0 | 0 | 25 |
| Workflow mobile manual | 1 configurado | 0 | 0 | 0 | 1 sem execução |

As 4 suites Jest passaram. A cobertura informada pelo Jest foi 100% para branches, funções, linhas e statements nos arquivos incluídos na coleta. As metas configuradas (80% branches; 85% funções, linhas e statements) foram atingidas.

Neste relatório, `79/79 branches` significa 79 ramificações de controle do código instrumentado pelo Jest cobertas. Não se refere a branches Git nem à contagem de testes; foram executados 28 testes.

## Status

| Escopo | Status | Evidência |
|---|---|---|
| Testes unitários existentes | APROVADO | `unitarios/resultados-jest.txt` |
| Cobertura de `src/lib` e `src/store` | APROVADO | `unitarios/resultados-jest.txt` e `unitarios/resumo-unitarios.md` |
| 25 cenários E2E propostos | NÃO EXECUTADO | `e2e/resultados-e2e.md` |
| Execução mobile em GitHub Actions | NÃO EXECUTADO | Workflow configurado; sem run confirmado; `workflow/execucoes.md` |

## Limitações

- Os testes unitários usam mocks e não provam que o app funciona em um celular, que permissões do sistema operacional estão corretas ou que os fluxos funcionam com backend real.
- A cobertura Jest mede apenas `src/lib` e `src/store`; as telas em `app/` não são medidas.
- Os testes E2E dependem de execução manual em dispositivo/emulador e de evidências reais. A suíte Playwright da raiz é da versão web e não foi contada como teste mobile.
- Foram criados dois fluxos Maestro apenas para captura das telas públicas de entrada, login e cadastro. Não cobrem os 25 fluxos funcionais propostos. O workflow manual de Actions está configurado, mas nenhum run foi confirmado.
- O arquivo `copilot-instructions.md` não foi localizado na raiz nem em `mobile/`; instruções locais adicionais desse arquivo ficam não confirmadas.

## Falhas encontradas e ocorrências

- A primeira tentativa do Jest parou antes de carregar as suites porque `jest-expo` exigia o peer `@react-native/jest-preset`, ausente na instalação. Após autorização, foi adicionado `@react-native/jest-preset@0.85.3`.
- A tentativa seguinte carregou parcialmente: 15 testes passaram e duas suites não iniciaram porque `@testing-library/react-native@14.1.1` exige o peer `test-renderer`. Após autorização, foi adicionado `test-renderer@1.2.0`, compatível com React 19.2. A execução final passou com 28/28 testes.
- `npm ci` informou 30 vulnerabilidades nas dependências (11 moderadas, 17 altas e 2 críticas). A lista detalhada não foi investigada nem corrigida neste trabalho.

As dependências de desenvolvimento foram alteradas nos manifestos mobile somente para permitir a execução solicitada, após autorização explícita. Nenhum arquivo de tela ou store do app foi alterado.

## Pendências

1. Disparar o workflow manual em Actions, conferir o build/emulador e registrar o artifact real.
2. Expandir a suíte para os cenários funcionais priorizados e registrar prints, logs e prova de persistência.
3. Confirmar se o app tem tratamento específico para falta e recuperação de conexão. O código observado retorna erros de chamada API, mas tratamento offline/reconexão específico não confirmado.
4. Revisar individualmente as vulnerabilidades reportadas pelo `npm ci`.
5. Localizar ou fornecer `copilot-instructions.md`, caso haja instruções específicas adicionais.
