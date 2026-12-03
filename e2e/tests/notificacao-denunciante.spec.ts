import { test, expect, type Page } from '@playwright/test';
import { API_URL, gestorSeed } from './fixtures/testData';

/**
 * Fluxo E2E de Notificação ao Denunciante (critério E1 da rubrica):
 * - Cenário positivo (CT-E2E-09): denúncia identificada é finalizada pelo Gestor e o
 *   Denunciante recebe e visualiza a notificação no painel de notificações, podendo marcá-la como lida.
 * - Cenário negativo (CT-E2E-10): denúncia anônima é finalizada pelo Gestor e nenhuma
 *   notificação é enviada ou exibida para o Denunciante.
 */

async function entrar(page: Page, email: string, senha: string) {
  await page.goto('/login');
  const loginForm = page.getByRole('heading', { name: 'Entrar' }).locator('..').locator('form');
  await loginForm.getByLabel('Email').fill(email);
  await loginForm.getByLabel('Senha').fill(senha);
  await loginForm.getByRole('button', { name: 'Entrar' }).click();
}

async function gestorFinalizaDenuncia(
  browser: Parameters<Parameters<typeof test>[1]>[0]['browser'],
  baseURL: string | undefined,
  protocolo: string,
) {
  const contextoGestor = await browser.newContext({ baseURL });
  try {
    const paginaGestor = await contextoGestor.newPage();
    await entrar(paginaGestor, gestorSeed.email, gestorSeed.password);
    await expect(paginaGestor).toHaveURL(/\/dashboard/);

    await paginaGestor.goto('/denuncias-recentes');
    await paginaGestor.getByPlaceholder('Pesquise por bairro ou protocolo').fill(protocolo);
    const linhaGestor = paginaGestor.getByRole('row').filter({ hasText: protocolo });
    await expect(linhaGestor).toBeVisible();

    await linhaGestor.getByRole('button', { name: 'Editar' }).click();
    await paginaGestor.getByRole('menuitem', { name: 'Finalizada' }).click();

    const dialogo = paginaGestor.getByRole('dialog');
    await expect(dialogo).toContainText(protocolo);

    const gravou = paginaGestor.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.url().includes('/denuncias/'),
    );
    await dialogo.getByRole('button', { name: 'Confirmar' }).click();
    expect((await gravou).ok()).toBeTruthy();

    await expect(linhaGestor).toContainText(/finalizada/i);
  } finally {
    await contextoGestor.close();
  }
}

test.describe('Notificação ao Denunciante: cenários positivo e negativo', () => {
  test('CT-E2E-09: Denunciante recebe notificação quando o Gestor finaliza denúncia identificada e pode marcá-la como lida @smoke', async ({
    page,
    request,
    browser,
  }, testInfo) => {
    const email = `notif.pos.${Date.now()}@sos.com`;
    const senha = 'senha123';

    const cadastro = await request.post(`${API_URL}/users`, {
      data: { name: 'Denunciante Notificacao Positivo', email, password: senha },
    });
    expect(cadastro.ok()).toBeTruthy();

    const login = await request.post(`${API_URL}/auth/login`, { data: { email, password: senha } });
    expect(login.ok()).toBeTruthy();
    const { token } = await login.json();

    const criada = await request.post(`${API_URL}/denuncias`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        tipoDenuncia: 'Buraco na Via',
        identificacao: true,
        bairroOcorrencia: 'Boa Viagem',
        descricaoOcorrencia:
          'Buraco profundo na faixa principal oferecendo risco aos motoristas e pedestres.',
        dataOcorrencia: '2026-12-02',
      },
    });
    expect(criada.ok()).toBeTruthy();
    const { protocolo } = await criada.json();

    // 1. Denunciante entra no sistema e não possui notificações antes da alteração.
    await entrar(page, email, senha);
    await expect(page).toHaveURL(/\/homepage-denunciante/);
    const sino = page.getByRole('button', { name: 'Notificações' });
    await expect(sino).toBeVisible();
    await expect(page.getByTestId('notificacoes-badge')).toHaveCount(0);

    // 2. Gestor finaliza a denúncia em uma sessão separada.
    await gestorFinalizaDenuncia(browser, testInfo.project.use.baseURL, protocolo);

    // 3. Denunciante recarrega, vê o badge com 1 notificação não lida e abre o painel.
    await page.reload();
    const badge = page.getByTestId('notificacoes-badge');
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText('1');

    await sino.click();
    const item = page.getByTestId('notificacao-item').filter({ hasText: protocolo });
    await expect(item).toBeVisible();
    await expect(item).toContainText(/finalizada/i);

    // 4. Denunciante marca a notificação como lida e o contador desaparece.
    await item.getByRole('button', { name: 'Marcar como lida' }).click();
    await expect(page.getByTestId('notificacoes-badge')).toHaveCount(0);
    await expect(item).toContainText('Lida');
  });

  test('CT-E2E-10: Caso negativo — Denunciante NÃO recebe notificação quando o Gestor finaliza denúncia anônima @smoke', async ({
    page,
    request,
    browser,
  }, testInfo) => {
    const email = `notif.neg.${Date.now()}@sos.com`;
    const senha = 'senha123';

    const cadastro = await request.post(`${API_URL}/users`, {
      data: { name: 'Denunciante Notificacao Negativo', email, password: senha },
    });
    expect(cadastro.ok()).toBeTruthy();

    const login = await request.post(`${API_URL}/auth/login`, { data: { email, password: senha } });
    expect(login.ok()).toBeTruthy();
    const { token } = await login.json();

    // Denúncia anônima (identificacao: false) não deve gerar notificação.
    const criada = await request.post(`${API_URL}/denuncias`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        tipoDenuncia: 'Iluminação Pública',
        identificacao: false,
        bairroOcorrencia: 'Casa Forte',
        descricaoOcorrencia:
          'Poste apagado há mais de uma semana deixando a rua totalmente escura à noite.',
        dataOcorrencia: '2026-12-02',
      },
    });
    expect(criada.ok()).toBeTruthy();
    const { protocolo } = await criada.json();

    // 1. Gestor finaliza a denúncia anônima.
    await gestorFinalizaDenuncia(browser, testInfo.project.use.baseURL, protocolo);

    // 2. Denunciante acessa o sistema e confirma que nenhuma notificação foi enviada.
    await entrar(page, email, senha);
    await expect(page).toHaveURL(/\/homepage-denunciante/);
    const sino = page.getByRole('button', { name: 'Notificações' });
    await expect(sino).toBeVisible();
    await expect(page.getByTestId('notificacoes-badge')).toHaveCount(0);

    await sino.click();
    await expect(page.getByTestId('notificacoes-vazio')).toBeVisible();
    await expect(page.getByTestId('notificacoes-vazio')).toContainText(
      'Nenhuma notificação no momento.',
    );
    await expect(page.getByTestId('notificacao-item')).toHaveCount(0);
  });
});
