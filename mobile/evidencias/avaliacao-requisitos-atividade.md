# Avaliação dos requisitos da atividade

Esta avaliação separa o que já está documentado no repositório, o que foi acrescentado ao módulo de evidências mobile e o que permanece pendente para esse módulo.

| Requisito da atividade | Evidência verificada | Situação |
|---|---|---|
| Tratar e classificar falhas de SUT, TAS, ambiente e variação esperada | `docs/tas.md` define investigação, classificação e encaminhamento para os quatro tipos | Documentado |
| Definir prioridades, responsáveis e prazos de correção | `docs/tas.md` define alta/média/baixa, prazos, responsáveis, triagem e escalonamento | Documentado |
| Identificar e tratar testes instáveis sem ocultar defeitos | `docs/testes/gestao-testes.md`, referenciado por `docs/tas.md`, descreve quarentena `@flaky`, retries limitados e critérios de saída | Documentado; verificar a aplicação em cada execução |
| Revisar periodicamente instabilidade, duração, duplicação e rastreabilidade | Política de revisão semanal/por sprint e relatórios estão registrados em `docs/testes/gestao-testes.md` e nos workflows de revisão | Documentado |
| Definir critérios, responsáveis e riscos para remover testes | Política de remoção e aprovação está referenciada em `docs/testes/gestao-testes.md` | Documentado |
| Registrar e encaminhar demandas de manutenção | `docs/tas.md` descreve formulário de issue, labels, responsável, prioridade e prazo; `.github/workflows/rotular-manutencao.yml` automatiza labels | Implementado/documentado |
| Apoiar a política com verificações automatizadas | `package.json` e `scripts/test-management/` incluem validação, autotestes, quarentena e revisão; workflows executam essas etapas | Implementado no escopo web/backend já configurado |
| Publicar evidências mesmo quando o teste falhar | O workflow web `e2e-smoke` e `regressao-completa` usa `if: ${{ !cancelled() }}` no upload; Playwright configura `screenshot: 'only-on-failure'` e o artifact inclui relatório/logs | Implementado para E2E web; não prova integração mobile |
| Demonstrar aplicação da política em situação real ou simulada | `docs/testes/evidencias-validacao.md` registra investigações e validações, inclusive diagnóstico de falha de configuração e autotestes sintéticos da política | Há evidência registrada; conferir a execução mais recente antes de apresentar como resultado atual |
| Capturar screenshots e logs dos fluxos E2E mobile | `e2e/maestro/` contém dois fluxos de navegação pública; executor local e workflow manual produzem log, JUnit e PNGs para `screenshots/` | Implementado; a execução real ainda depende de workflow disparado e emulador Android |
| Anexar artefatos da suíte mobile a uma execução de GitHub Actions | `.github/workflows/mobile-e2e-manual.yml` executa por `workflow_dispatch` e publica evidências com `if: always()` | Implementado para execução manual; nenhum run de Actions foi executado nesta coleta |

## Conclusão para o módulo de evidências

A política geral do projeto já está documentada e possui mecanismos de gestão para as suítes existentes. A área mobile específica registra responsabilidades e procedimentos para os testes do app. O workflow manual pode construir o app, executar os fluxos Maestro e publicar screenshots, logs e JUnit mesmo após falha do teste. Nenhum run de Actions foi executado nesta coleta.

O exemplo da atividade usa `actions/upload-artifact@v4`; a versão não é o ponto essencial. O requisito funcional é condicionar o upload para que ele ainda execute após falha do teste e apontar para os diretórios corretos de relatórios, logs e screenshots. O workflow manual mobile usa `if: always()` para também publicar evidências em caso de cancelamento. No workflow web existente, `if: ${{ !cancelled() }}` permite o upload após falha do E2E, mas não após cancelamento.
