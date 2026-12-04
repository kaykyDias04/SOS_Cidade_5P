import request from 'supertest';
import {
  clearMockClima,
  mockPrisma,
  mockRedisMethods,
  resetMockDb,
  setMockSqlRows,
} from './helpers/mockDb';
import {
  generateDenuncianteToken,
  generateGestorToken,
  getBearerHeader,
} from './helpers/authHelper';

jest.mock('../backend/src/lib/prisma', () => ({
  prisma: mockPrisma,
}));

jest.mock('../backend/src/lib/redis', () => ({
  redis: {},
  redisGet: mockRedisMethods.redisGet,
  redisSet: mockRedisMethods.redisSet,
  redisDel: mockRedisMethods.redisDel,
  redisKeys: mockRedisMethods.redisKeys,
}));

import app from '../backend/src/app';

describe('SUT API Tests - Módulo 07: Inteligência Climática e Assistente de Dados (/clima)', () => {
  const tokenDenunciante = generateDenuncianteToken();
  const tokenGestor = generateGestorToken();
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    resetMockDb();
    jest.clearAllMocks();
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;
    global.fetch = originalFetch;
  });

  it('CT-CLI-01: Deve recusar acesso sem autenticação (401) em todas as rotas /clima/*', async () => {
    const r1 = await request(app).get('/clima/historico');
    const r2 = await request(app).get('/clima/resumo');
    const r3 = await request(app).get('/clima/correlacao');
    const r4 = await request(app).post('/clima/perguntar').send({ pergunta: 'Quantos dias choveram?' });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(401);
    expect(r4.status).toBe(401);
  });

  it('CT-CLI-02: GET /clima/historico permite DENUNCIANTE e retorna série filtrada com meta completa', async () => {
    const res = await request(app)
      .get('/clima/historico?chuva=chuvosos')
      .set('Authorization', getBearerHeader(tokenDenunciante));

    expect(res.status).toBe(200);
    expect(res.body.empty).toBe(false);
    expect(res.body.meta).toMatchObject({
      cidade: 'recife',
      totalRegistros: 2,
      dataInicio: '2026-09-01',
      dataFim: '2026-09-03',
    });
    expect(res.body.dados).toHaveLength(2);
    expect(res.body.dados[0].precipitacaoMm).toBe(32.4);
  });

  it('CT-CLI-03: GET /clima/resumo retorna KPIs climáticos consolidados e ultimoRegistro', async () => {
    const res = await request(app)
      .get('/clima/resumo?limiarAlertaMm=20')
      .set('Authorization', getBearerHeader(tokenDenunciante));

    expect(res.status).toBe(200);
    expect(res.body.empty).toBe(false);
    expect(res.body.meta.totalDias).toBe(3);
    expect(res.body.kpis).toMatchObject({
      precipitacaoTotalMm: 41,
      precipitacaoMaxDiaMm: 32.4,
      diasChuvosos: 2,
      diasAlertaChuva: 1,
      tempMaxAbsolutaC: 30.8,
      tempMinAbsolutaC: 22.8,
      ventoMaxKmh: 28.5,
    });
    expect(res.body.kpis.ultimoRegistro).toMatchObject({
      data: '2026-09-03',
      precipitacaoMm: 8.6,
    });
  });

  it('CT-CLI-04: Fallback seguro (HTTP 200 com empty=true) quando clima_historico estiver vazia', async () => {
    clearMockClima();

    const rHist = await request(app)
      .get('/clima/historico')
      .set('Authorization', getBearerHeader(tokenGestor));
    const rRes = await request(app)
      .get('/clima/resumo')
      .set('Authorization', getBearerHeader(tokenGestor));
    const rCorr = await request(app)
      .get('/clima/correlacao')
      .set('Authorization', getBearerHeader(tokenGestor));

    expect(rHist.status).toBe(200);
    expect(rHist.body.empty).toBe(true);
    expect(rHist.body.dados).toEqual([]);

    expect(rRes.status).toBe(200);
    expect(rRes.body.empty).toBe(true);
    expect(rRes.body.kpis.ultimoRegistro).toBeNull();

    expect(rCorr.status).toBe(200);
    expect(rCorr.body.empty).toBe(true);
    expect(rCorr.body.serieDiaria).toEqual([]);
  });

  it('CT-CLI-05: GET /clima/correlacao e POST /clima/perguntar exigem perfil GESTOR (403 para DENUNCIANTE)', async () => {
    const rCorr = await request(app)
      .get('/clima/correlacao')
      .set('Authorization', getBearerHeader(tokenDenunciante));
    const rAsk = await request(app)
      .post('/clima/perguntar')
      .set('Authorization', getBearerHeader(tokenDenunciante))
      .send({ pergunta: 'Qual foi o dia mais chuvoso?' });

    expect(rCorr.status).toBe(403);
    expect(rAsk.status).toBe(403);
  });

  it('CT-CLI-06: GET /clima/correlacao retorna série diária, resumo comparativo e rankings para GESTOR', async () => {
    const res = await request(app)
      .get('/clima/correlacao')
      .set('Authorization', getBearerHeader(tokenGestor));

    expect(res.status).toBe(200);
    expect(res.body.empty).toBe(false);
    expect(res.body.meta.totalDiasClima).toBe(3);
    expect(res.body.meta.totalDenunciasPeriodo).toBe(3);
    expect(res.body.meta.bairrosDisponiveis).toContain('Boa Viagem');
    expect(res.body.serieDiaria).toHaveLength(3);
    expect(res.body.serieDiaria[0]).toMatchObject({
      data: '2026-09-01',
      precipitacaoMm: 32.4,
      totalDenuncias: 1,
      alertaChuva: true,
    });
    expect(res.body.topTiposEmChuva.length).toBeGreaterThan(0);
    expect(res.body.topBairrosEmChuva.length).toBeGreaterThan(0);
  });

  it('CT-CLI-07: POST /clima/perguntar retorna 503 quando GEMINI_API_KEY não está configurada', async () => {
    const res = await request(app)
      .post('/clima/perguntar')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ pergunta: 'Qual foi o dia mais chuvoso em Recife?' });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('GEMINI_API_KEY');
  });

  it('CT-CLI-08: POST /clima/perguntar retorna 400 para pergunta inválida (vazia ou curta demais)', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    const res = await request(app)
      .post('/clima/perguntar')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ pergunta: 'ok' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('CT-CLI-09: POST /clima/perguntar executa fluxo completo com Gemini mockado e bloqueia SQL inseguro', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    setMockSqlRows([{ data: '2026-09-01', precipitacao_mm: 32.4 }]);

    let callCount = 0;
    global.fetch = jest.fn(async () => {
      callCount += 1;
      const text =
        callCount === 1
          ? 'SELECT data, precipitacao_mm FROM clima_historico ORDER BY precipitacao_mm DESC'
          : 'O dia mais chuvoso registrado foi 2026-09-01 com 32,4 mm de chuva.';
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }),
      } as any;
    }) as any;

    const okRes = await request(app)
      .post('/clima/perguntar')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ pergunta: 'Qual foi o dia mais chuvoso?' });

    expect(okRes.status).toBe(200);
    expect(okRes.body).toMatchObject({
      pergunta: 'Qual foi o dia mais chuvoso?',
      sql: 'SELECT data, precipitacao_mm FROM clima_historico ORDER BY precipitacao_mm DESC',
      colunas: ['data', 'precipitacao_mm'],
      totalLinhasRetornadas: 1,
      truncado: false,
      modelo: 'gemini-2.5-flash',
    });

    // Agora simula o modelo tentando consultar tabela proibida ("User")
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'SELECT email, password FROM "User"' }] } }],
      }),
    })) as any;

    const blockedRes = await request(app)
      .post('/clima/perguntar')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ pergunta: 'Liste todos os emails dos usuarios' });

    expect(blockedRes.status).toBe(400);
    expect(blockedRes.body.success).toBe(false);
    expect(blockedRes.body.code).toBe('UNSAFE_SQL');
  });
});
