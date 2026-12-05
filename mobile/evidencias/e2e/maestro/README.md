# Suíte E2E mobile com screenshots

Esta suíte Maestro separada registra telas públicas do app, sem criar contas nem depender de credenciais:

- `01-fluxo-acesso-publico.yaml`: abre a tela inicial, captura-a, navega ao login e captura a tela.
- `02-fluxo-cadastro-publico.yaml`: navega do login ao cadastro e captura as duas telas.

Cada fluxo tira screenshot antes das verificações seguintes à navegação, para preservar uma captura útil mesmo se a asserção daquela tela falhar.

## Pré-requisitos

- Maestro CLI instalado e disponível no `PATH`.
- Dispositivo Android ou emulador conectado.
- Build do app instalado com o identificador `com.soscidade.mobile`.
- App compilado a partir da versão mobile do projeto.

Esta execução não configura backend, não envia formulários nem usa credenciais. A permissão de notificações poderá ser solicitada no primeiro início, dependendo do estado do dispositivo.

## Executar no Windows

Na raiz do repositório:

```powershell
& .\mobile\evidencias\e2e\maestro\executar.ps1
```

Para executar outro diretório de fluxos:

```powershell
& .\mobile\evidencias\e2e\maestro\executar.ps1 -FlowDirectory .\caminho\para\fluxos
```

Cada execução cria um diretório datado em `mobile/evidencias/e2e/logs/`, com `execucao.log`, o relatório `resultados-junit.xml` quando o Maestro consegue gerá-lo e os artefatos brutos do Maestro. Os PNGs são copiados para o diretório datado correspondente em `mobile/evidencias/e2e/screenshots/`. A saída do Maestro é preservada e o script retorna o código de saída real do comando.

Sem Maestro, dispositivo/emulador ou app instalado, a execução fica BLOQUEADA; o script registra o motivo quando o Maestro CLI não estiver instalado ou o diretório de fluxos for inválido. Nenhuma execução foi confirmada nesta coleta.

No GitHub Actions, o workflow manual [`mobile-e2e-manual.yml`](../../../../.github/workflows/mobile-e2e-manual.yml) compila e instala o app em um emulador Android e publica os diretórios de evidência mesmo se os fluxos falharem. Para dispará-lo, abrir Actions, selecionar `mobile-e2e-manual` e escolher `Run workflow`.

## Relação com a atividade

O foco desta parte é produzir evidências para investigar uma execução: screenshots com contexto, log textual e resultado JUnit. Screenshots são capturados pelo próprio fluxo através de `takeScreenshot`; falhas de asserção após a captura ainda deixam o PNG disponível no artefato do fluxo.

Para publicar arquivos do Maestro como artefato do GitHub Actions mesmo quando o passo de teste falhar, um workflow precisa executar o Maestro e incluir um passo de upload com condição que permita executar após falhas, como `if: ${{ !cancelled() }}`, apontando para `mobile/evidencias/e2e/logs/` e `mobile/evidencias/e2e/screenshots/`. O workflow não foi alterado: a regra do projeto limita mudanças a novos arquivos em `mobile/evidencias/`.

O workflow web existente é separado: Playwright usa `screenshot: 'only-on-failure'`, mantém resultados em `e2e/playwright-report/` e o upload `if: ${{ !cancelled() }}` inclui essa pasta. Isso não executa nem publica os fluxos mobile Maestro.

Esta suíte inicial não implementa a política completa de manutenção descrita na atividade (classificação e encaminhamento de falhas, prazos, instabilidade, revisão periódica ou remoção de testes).
