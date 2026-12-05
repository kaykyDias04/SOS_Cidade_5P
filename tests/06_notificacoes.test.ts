import request from 'supertest';
import { addMockUser, mockPrisma, mockRedisMethods, resetMockDb } from './helpers/mockDb';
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

describe('SUT API Tests - Módulo 06: Notificações ao Denunciante (/notificacoes)', () => {
  const tokenDenunciante = generateDenuncianteToken();
  const tokenOutroDenunciante = generateDenuncianteToken({
    id: 99,
    email: 'outro.denunciante@sos.com',
    name: 'Outro Cidadão',
  });
  const tokenGestor = generateGestorToken();

  beforeEach(() => {
    resetMockDb();
    jest.clearAllMocks();
    addMockUser({ id: 99, email: 'outro.denunciante@sos.com', name: 'Outro Cidadão', role: 'DENUNCIANTE' });
  });

  it('CT-NOT-01: Deve gerar e listar notificação para o denunciante quando o gestor finaliza uma denúncia identificada', async () => {
    // Fixture id=1: identificada, userId=1, Em Andamento
    const patchRes = await request(app)
      .patch('/denuncias/1')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ situacao: 'Finalizada' });

    expect(patchRes.status).toBe(200);

    const listRes = await request(app)
      .get('/notificacoes')
      .set('Authorization', getBearerHeader(tokenDenunciante));

    expect(listRes.status).toBe(200);
    expect(listRes.body.unreadCount).toBe(1);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0]).toMatchObject({
      userId: 1,
      denunciaId: 1,
      protocolo: 'SOS-2026-BV000001',
      situacao: 'Finalizada',
      lida: false,
    });
    expect(listRes.body.data[0].mensagem).toContain('SOS-2026-BV000001');
  });

  it('CT-NOT-02: Caso negativo — NÃO deve gerar notificação quando o gestor finaliza uma denúncia anônima', async () => {
    const createRes = await request(app)
      .post('/denuncias')
      .set('Authorization', getBearerHeader(tokenDenunciante))
      .send({
        tipoDenuncia: 'Foco de Dengue',
        identificacao: false,
        bairroOcorrencia: 'Casa Amarela',
        descricaoOcorrencia: 'Água parada em terreno baldio sem identificação do denunciante',
        dataOcorrencia: '2026-12-02',
      });

    expect(createRes.status).toBe(200);
    const denunciaId = createRes.body.id;

    const patchRes = await request(app)
      .patch(`/denuncias/${denunciaId}`)
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ situacao: 'Finalizada' });

    expect(patchRes.status).toBe(200);

    const listRes = await request(app)
      .get('/notificacoes')
      .set('Authorization', getBearerHeader(tokenDenunciante));

    expect(listRes.status).toBe(200);
    expect(listRes.body.unreadCount).toBe(0);
    expect(listRes.body.data).toHaveLength(0);
  });

  it('CT-NOT-03: Caso negativo — NÃO deve gerar notificação quando a transição de status é recusada (409)', async () => {
    // Primeiro finaliza a denúncia identificada id=1 (gera 1 notificação válida).
    const primeira = await request(app)
      .patch('/denuncias/1')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ situacao: 'Finalizada' });
    expect(primeira.status).toBe(200);

    // Tentar retroceder a mesma denúncia identificada para Em Andamento retorna 409 e não gera nova notificação.
    const patchRes = await request(app)
      .patch('/denuncias/1')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ situacao: 'Em Andamento' });

    expect(patchRes.status).toBe(409);

    const listRes = await request(app)
      .get('/notificacoes')
      .set('Authorization', getBearerHeader(tokenDenunciante));

    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
  });

  it('CT-NOT-04: Deve permitir ao denunciante marcar sua notificação como lida reduzindo unreadCount para zero', async () => {
    await request(app)
      .patch('/denuncias/1')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ situacao: 'Finalizada' });

    const antes = await request(app)
      .get('/notificacoes')
      .set('Authorization', getBearerHeader(tokenDenunciante));
    const notificacaoId = antes.body.data[0].id;

    const markRes = await request(app)
      .patch(`/notificacoes/${notificacaoId}/lida`)
      .set('Authorization', getBearerHeader(tokenDenunciante));

    expect(markRes.status).toBe(200);
    expect(markRes.body.lida).toBe(true);

    const depois = await request(app)
      .get('/notificacoes')
      .set('Authorization', getBearerHeader(tokenDenunciante));
    expect(depois.body.unreadCount).toBe(0);
  });

  it('CT-NOT-05: Caso negativo — Outro denunciante não recebe nem pode marcar notificação de terceiros (403)', async () => {
    await request(app)
      .patch('/denuncias/1')
      .set('Authorization', getBearerHeader(tokenGestor))
      .send({ situacao: 'Finalizada' });

    const listaOutro = await request(app)
      .get('/notificacoes')
      .set('Authorization', getBearerHeader(tokenOutroDenunciante));

    expect(listaOutro.status).toBe(200);
    expect(listaOutro.body.data).toHaveLength(0);

    const listaDono = await request(app)
      .get('/notificacoes')
      .set('Authorization', getBearerHeader(tokenDenunciante));
    const notificacaoId = listaDono.body.data[0].id;

    const tentativaMark = await request(app)
      .patch(`/notificacoes/${notificacaoId}/lida`)
      .set('Authorization', getBearerHeader(tokenOutroDenunciante));

    expect(tentativaMark.status).toBe(403);
  });

  it('CT-NOT-06: Deve recusar acesso sem autenticação em GET /notificacoes com status 401', async () => {
    const res = await request(app).get('/notificacoes');
    expect(res.status).toBe(401);
  });
});
