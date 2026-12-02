# Área de testes e evidências mobile

Esta área complementa a política geral de `docs/tas.md` com procedimentos próprios para validar e manter a automação do app Android/iOS. A suíte automatizada criada nesta entrega é Android e usa Maestro; os testes Jest continuam sendo unitários e não substituem a execução em dispositivo/emulador.

## Evidências e execução

- [Suíte Maestro](./e2e/maestro/README.md): fluxos, instalação local e executor PowerShell.
- [Registro dos cenários E2E](./e2e/resultados-e2e.md): status por cenário e campos para print, log e persistência.
- [Resumo de execuções no Actions](./workflow/execucoes.md): link, commit, data, status e artifacts.
- [Rastreabilidade](./rastreabilidade.csv): casos unitários aprovados com base no Jest e propostas E2E não executadas.
- [Resumo unitário](./unitarios/resumo-unitarios.md): resultados e cobertura real do Jest.

O workflow [`mobile-e2e-manual.yml`](../../.github/workflows/mobile-e2e-manual.yml) é disparado manualmente em GitHub Actions. Ele gera um APK de debug via Expo prebuild, inicia emulador Android, roda os fluxos Maestro e publica `mobile/evidencias/e2e/logs/` e `mobile/evidencias/e2e/screenshots/` como artifact. O upload usa `if: always()` para preservar evidências se a compilação/teste falhar ou a execução for cancelada. O run só será evidência real após a execução aparecer no Actions; não confundir workflow configurado com workflow executado.

Os fluxos atuais navegam por telas públicas, não submetem formulário, não usam credenciais nem dependem do backend. Cada fluxo salva screenshots por meio de `takeScreenshot` antes de suas asserções de tela, para manter uma captura diagnóstica se a asserção falhar. Screenshots produzidos pelo Maestro são copiados para subdiretórios datados em `screenshots/`; a saída bruta e o JUnit ficam em subdiretórios datados de `logs/`.

## Triagem mobile

Para cada falha, registrar o run/commit, ID do fluxo, resultado JUnit, log e screenshot disponível. Não marcar APROVADO se o cenário não executou ou se o artefato não comprova o resultado.

| Classificação | Como diferenciar no mobile | Encaminhamento |
|---|---|---|
| SUT (app) | O fluxo chegou à tela/operação e o comportamento observado diverge do esperado, reproduzível no dispositivo | Abrir demanda para o responsável pela implementação mobile; manter a asserção |
| TAS (automação) | A tela funciona manualmente, mas seletor, sincronização ou lógica do fluxo Maestro falha | Corrigir o fluxo/test runner; preservar o artefato original e registrar a alteração |
| Ambiente | APK não compila/instala, emulador não inicia, Maestro não conecta, dependência ou Actions falha antes da asserção | Encaminhar ao responsável por CI/ambiente; não classificar como defeito do app |
| Variação esperada | Requisito ou interface mudou intencionalmente e o fluxo ainda representa o comportamento anterior | Atualizar critério e fluxo com referência à mudança aprovada |

Na dúvida entre SUT e TAS, manter como suspeita de SUT até evidência reproduzida indicar o contrário. O estado BLOQUEADO identifica quando a execução nem chegou a avaliar o app; não equivale a teste reprovado.

## Prioridade, responsabilidade e prazo

Aplicam-se os prazos gerais de `docs/tas.md`: alta até 1 dia útil, média até 3 dias úteis e baixa até a revisão periódica. Para esta área:

- **Triagem:** pessoa designada como responsável pela execução mobile; em run manual, quem disparou o workflow registra o primeiro diagnóstico e encaminha.
- **Falha SUT:** responsável pela tela/serviço mobile afetado.
- **Falha TAS:** responsável pela automação mobile.
- **Falha de ambiente/Actions:** responsável pelo workflow e ambiente de build/emulador.
- **Variação esperada:** responsável pela mudança de requisito ou pela atualização aprovada da interface.

Registrar responsável, classificação, prioridade, prazo, link do run e artifact na demanda de manutenção. Se os papéis nominais da equipe mudarem, atualizar a atribuição sem colocar credenciais nos fluxos ou arquivos.

## Instabilidade e repetição

1. Em falha, guardar artifacts e reproduzir uma única vez no mesmo commit, sem mudar o app, fluxo ou ambiente.
2. Se a repetição passar, classificar como possível instabilidade e investigar sincronização, animação, carregamento, estado residual e estabilidade do emulador; a primeira falha permanece registrada.
3. Não adicionar retries automáticos que convertam a primeira falha em aprovação. A configuração atual dos fluxos não tem retry.
4. Isolar temporariamente um fluxo instável somente com demanda, responsável, justificativa, prazo de retorno e aprovação do responsável mobile/testes. Manter a lacuna visível no relatório.
5. Reintegrar após correção e evidência estável em execuções independentes; não remover o caso só para deixar o workflow verde.

## Revisão e remoção

Na revisão semanal ou por sprint, avaliar: falhas por SUT/TAS/ambiente, execuções bloqueadas, instabilidade, duração de build e fluxo, screenshots/logs ausentes, cobertura de jornadas mobile e vínculo cenário-evidência. Verificar também se os nomes/seletores duplicados podem ser compartilhados sem esconder o fluxo do usuário.

Um fluxo só pode ser removido se a tela/funcionalidade foi retirada, o cenário ficou coberto por teste substituto equivalente ou a equipe aceitou explicitamente o risco. Exigir justificativa, responsável pela proposta, aprovação do responsável mobile/testes, referência à mudança e atualização da rastreabilidade antes de remover arquivo. Não apagar evidência histórica de execução.

## Situação demonstrada nesta coleta

A existência dos fluxos e executor foi verificada estaticamente, mas a execução local foi BLOQUEADA porque Maestro CLI e `adb` não estão instalados/disponíveis. O log está em `e2e/logs/20261202-162223/execucao.log`. Isso é uma limitação de ambiente, não uma reprovação do app. O workflow manual foi criado e validado estaticamente; ainda não foi disparado, então screenshots, JUnit e status de execução pelo Actions continuam pendentes.
