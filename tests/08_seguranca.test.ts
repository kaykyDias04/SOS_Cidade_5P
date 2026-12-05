import request from 'supertest';
import { mockPrisma, mockRedisMethods, resetMockDb } from './helpers/mockDb';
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

const comoDenunciante = () => getBearerHeader(generateDenuncianteToken());
const comoGestor = () => getBearerHeader(generateGestorToken());

const novaDenuncia = {
  tipoDenuncia: 'Buraco na Via',
  identificacao: true,
  bairroOcorrencia: 'Derby',
  descricaoOcorrencia: 'Buraco grande próximo à faixa de pedestres',
  dataOcorrencia: '2026-09-09',
};

async function cadastrarOutroCidadao() {
  await request(app)
    .post('/users')
    .send({ name: 'Outra Pessoa', email: 'outra@sos.com', password: 'senha123' });
  const login = await request(app).post('/auth/login').send({ email: 'outra@sos.com', password: 'senha123' });
  return getBearerHeader(login.body.token);
}

describe('Segurança e privacidade das denúncias', () => {
  beforeEach(() => {
    resetMockDb();
    jest.clearAllMocks();
  });

  it('CT-SEG-01: cidadão não lê denúncia de outra pessoa (404)', async () => {
    const outro = await cadastrarOutroCidadao();
    const resposta = await request(app).get('/denuncias/1').set('Authorization', outro);
    expect(resposta.status).toBe(404);
    expect(JSON.stringify(resposta.body)).not.toContain('Avenida Boa Viagem');
  });

  it('CT-SEG-02: o dono e o gestor continuam lendo a denúncia', async () => {
    expect((await request(app).get('/denuncias/1').set('Authorization', comoDenunciante())).status).toBe(200);
    expect((await request(app).get('/denuncias/1').set('Authorization', comoGestor())).status).toBe(200);
  });

  it('CT-SEG-03: gestor não recebe o userId de denúncia anônima, nem na lista nem no detalhe', async () => {
    const detalhe = await request(app).get('/denuncias/2').set('Authorization', comoGestor());
    expect(detalhe.body.userId).toBeNull();
    const lista = await request(app).get('/denuncias').set('Authorization', comoGestor());
    expect(lista.body.data.find((d: any) => d.id === 2).userId).toBeNull();
    expect(lista.body.data.find((d: any) => d.id === 1).userId).toBe(1);
  });

  it('CT-SEG-04: o dono continua vendo o próprio userId na denúncia anônima', async () => {
    const minhas = await request(app).get('/denuncias/minhas').set('Authorization', comoDenunciante());
    expect(minhas.body.data.find((d: any) => d.id === 2).userId).toBe(1);
  });

  it('CT-SEG-05: o servidor define protocolo, situação, datas e nome do denunciante', async () => {
    const resposta = await request(app)
      .post('/denuncias')
      .set('Authorization', comoDenunciante())
      .send({
        ...novaDenuncia,
        protocolo: 'FORJADO',
        situacao: 'Finalizada',
        createdAt: '2000-01-01T00:00:00.000Z',
        nomeDenunciante: 'Nome Falso',
      });
    expect(resposta.status).toBe(200);
    expect(resposta.body.protocolo).toMatch(/^SOS-\d{4}-[A-Z0-9]{8}$/);
    expect(resposta.body.situacao).toBe('Em Andamento');
    expect(new Date(resposta.body.createdAt).getUTCFullYear()).not.toBe(2000);
    expect(resposta.body.nomeDenunciante).toBe('Cidadão Denunciante');
  });

  it('CT-SEG-06: gestor não registra denúncia (403)', async () => {
    const resposta = await request(app).post('/denuncias').set('Authorization', comoGestor()).send(novaDenuncia);
    expect(resposta.status).toBe(403);
  });

  it.each([
    ['sem descrição', { descricaoOcorrencia: undefined }],
    ['data inexistente', { dataOcorrencia: '2026-02-31' }],
    ['data em texto livre', { dataOcorrencia: 'ontem' }],
    ['identificacao como texto', { identificacao: 'false' }],
    ['bairro com HTML', { bairroOcorrencia: '<img src=x onerror=alert(1)>' }],
    ['cinco imagens', { imagens: Array(5).fill('data:image/png;base64,AAAA') }],
    ['imagem que não é data URL', { imagens: ['https://exemplo.test/x.png'] }],
  ])('CT-SEG-07: recusa denúncia com %s (400)', async (_nome, alteracao) => {
    const resposta = await request(app)
      .post('/denuncias')
      .set('Authorization', comoDenunciante())
      .send({ ...novaDenuncia, ...alteracao });
    expect(resposta.status).toBe(400);
    expect(mockPrisma.denuncia.create).not.toHaveBeenCalled();
  });

  it('CT-SEG-08: data dd/mm/aaaa é gravada no formato ISO', async () => {
    const resposta = await request(app)
      .post('/denuncias')
      .set('Authorization', comoDenunciante())
      .send({ ...novaDenuncia, dataOcorrencia: '09/09/2026' });
    expect(resposta.body.dataOcorrencia).toBe('2026-09-09');
  });

  it('CT-SEG-09: _limit tem teto e página inválida vira a primeira', async () => {
    const resposta = await request(app).get('/denuncias?_page=-3&_limit=100000').set('Authorization', comoGestor());
    expect(resposta.status).toBe(200);
    expect(resposta.body.meta.page).toBe(1);
    expect(resposta.body.meta.limit).toBe(500);
  });

  it('CT-SEG-10: _imagens=0 devolve a lista sem as imagens', async () => {
    const resposta = await request(app).get('/denuncias?_imagens=0').set('Authorization', comoGestor());
    expect(resposta.body.data.every((d: any) => d.imagens === null)).toBe(true);
  });

  it('CT-SEG-11: o cache não guarda nome nem descrição em texto puro', async () => {
    await request(app).post('/denuncias').set('Authorization', comoDenunciante()).send(novaDenuncia);
    const lista = await request(app).get('/denuncias').set('Authorization', comoGestor());
    expect(lista.body.data[0].descricaoOcorrencia).toBe(novaDenuncia.descricaoOcorrencia);
    const cache = [...mockRedisMethods.getRedisStore().values()].join('');
    expect(cache).not.toContain(novaDenuncia.descricaoOcorrencia);
  });

  it.each([
    ['get', '/denuncias/abc', 400],
    ['delete', '/denuncias/99999', 404],
    ['delete', '/denuncias/abc', 400],
  ] as const)('CT-SEG-12: %s %s responde %i em vez de 500', async (metodo, rota, status) => {
    const resposta = await request(app)[metodo](rota).set('Authorization', comoGestor());
    expect(resposta.status).toBe(status);
  });

  it('CT-SEG-13: "Resolvido" é gravado como "Finalizada"', async () => {
    const resposta = await request(app)
      .patch('/denuncias/1')
      .set('Authorization', comoGestor())
      .send({ situacao: 'Resolvido' });
    expect(resposta.body.situacao).toBe('Finalizada');
  });
});

describe('Gestão de contas e sessão', () => {
  beforeEach(() => {
    resetMockDb();
    jest.clearAllMocks();
  });

  const gestorNovo = { name: 'Nova Gestora', email: 'nova.gestora@sos.com', password: 'senha123' };

  it('CT-SEG-14: gestor autenticado cria outro gestor', async () => {
    const resposta = await request(app).post('/users/gestores').set('Authorization', comoGestor()).send(gestorNovo);
    expect(resposta.status).toBe(200);
    expect(resposta.body.role).toBe('GESTOR');
    expect(resposta.body.password).toBeUndefined();
  });

  it('CT-SEG-15: cidadão e anônimo não criam gestor', async () => {
    expect((await request(app).post('/users/gestores').send(gestorNovo)).status).toBe(401);
    expect(
      (await request(app).post('/users/gestores').set('Authorization', comoDenunciante()).send(gestorNovo)).status,
    ).toBe(403);
  });

  it('CT-SEG-16: gestor não exclui a própria conta (400)', async () => {
    const resposta = await request(app).delete('/users/2').set('Authorization', comoGestor());
    expect(resposta.status).toBe(400);
  });

  it('CT-SEG-17: token de usuário excluído deixa de valer', async () => {
    await request(app).delete('/users/1').set('Authorization', comoGestor());
    const resposta = await request(app).get('/denuncias/minhas').set('Authorization', comoDenunciante());
    expect(resposta.status).toBe(401);
    expect(resposta.headers['x-session-invalid']).toBe('1');
  });

  it('CT-SEG-18: token inválido é sinalizado ao cliente por cabeçalho', async () => {
    const resposta = await request(app).get('/denuncias').set('Authorization', 'Bearer lixo');
    expect(resposta.status).toBe(403);
    expect(resposta.headers['x-session-invalid']).toBe('1');
  });

  it('CT-SEG-19: e-mail inválido e senha curta respondem 400', async () => {
    const base = { name: 'X', email: 'x@sos.com', password: 'senha123' };
    expect((await request(app).post('/users').send({ ...base, email: 'sem-arroba' })).status).toBe(400);
    expect((await request(app).post('/users').send({ ...base, password: '1' })).status).toBe(400);
  });

  it('CT-SEG-20: tentativas repetidas de senha errada são bloqueadas (429)', async () => {
    const tentativa = () => request(app).post('/auth/login').send({ email: 'alvo@sos.com', password: 'errada' });
    for (let i = 0; i < 10; i++) expect((await tentativa()).status).toBe(401);
    expect((await tentativa()).status).toBe(429);
  });

  it('CT-SEG-22: trocar de IP não contorna o bloqueio de uma conta (429)', async () => {
    const tentativa = (n: number) =>
      request(app)
        .post('/auth/login')
        .set('X-Forwarded-For', `203.0.113.${n}`)
        .send({ email: 'Visada@sos.com', password: 'errada' });
    for (let n = 1; n <= 30; n++) expect((await tentativa(n)).status).toBe(401);
    expect((await tentativa(31)).status).toBe(429);
  });

  it('CT-SEG-21: corpo grande é recusado fora do registro de denúncia (413)', async () => {
    const resposta = await request(app)
      .post('/users')
      .send({ name: 'x'.repeat(300_000), email: 'g@sos.com', password: 'senha123' });
    expect(resposta.status).toBe(413);
  });
});
