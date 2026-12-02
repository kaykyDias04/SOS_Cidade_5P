jest.mock('../../src/lib/prisma', () => ({ prisma: {} }));
jest.mock('../../src/lib/redis', () => ({
  redisGet: jest.fn(async () => null),
  redisSet: jest.fn(async () => undefined),
  redisDel: jest.fn(async () => undefined),
  redisKeys: jest.fn(async () => []),
}));

import { DenunciaService } from '../../src/services/denuncia.service';
import { DenunciaController } from '../../src/controllers/denuncia.controller';
import { DenunciaNaoEncontradaError, TransicaoInvalidaError } from '../../src/services/situacao';
import { comoReq, comoRes, criarRes } from './helpers/http';

const listar = jest.spyOn(DenunciaService.prototype, 'getDenuncias');
const buscar = jest.spyOn(DenunciaService.prototype, 'getDenunciaById');
const criar = jest.spyOn(DenunciaService.prototype, 'createDenuncia');
const atualizar = jest.spyOn(DenunciaService.prototype, 'updateDenuncia');

describe('DenunciaController: listagem e histórico', () => {
  it('UN-DENCTRL-01: listagem sem paginação usa página 1 e limite 50', async () => {
    listar.mockResolvedValue({ data: [], meta: {} });

    await new DenunciaController().list(comoReq({ query: {} }), comoRes(criarRes()));

    expect(listar).toHaveBeenCalledWith(1, 50);
  });

  it('UN-DENCTRL-02: listagem respeita _page e _limit e cai no padrão quando não são números', async () => {
    listar.mockResolvedValue({ data: [], meta: {} });
    const controller = new DenunciaController();

    await controller.list(comoReq({ query: { _page: '3', _limit: '10' } }), comoRes(criarRes()));
    expect(listar).toHaveBeenLastCalledWith(3, 10);

    await controller.list(comoReq({ query: { _page: 'x', _limit: 'y' } }), comoRes(criarRes()));
    expect(listar).toHaveBeenLastCalledWith(1, 50);
  });

  it('UN-DENCTRL-03: "minhas denúncias" filtra pelo id do usuário autenticado', async () => {
    listar.mockResolvedValue({ data: [], meta: {} });

    await new DenunciaController().getMinhasDenuncias(
      comoReq({ query: {}, user: { id: 9 } }),
      comoRes(criarRes()),
    );

    expect(listar).toHaveBeenCalledWith(1, 50, 9);
  });

  it('UN-DENCTRL-04: falha ao listar responde 500 sem detalhes internos', async () => {
    listar.mockRejectedValue(new Error('banco fora do ar'));
    const res = criarRes();

    await new DenunciaController().list(comoReq({ query: {} }), comoRes(res));

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Internal server error' });
  });
});

describe('DenunciaController: consulta e registro', () => {
  it('UN-DENCTRL-05: denúncia inexistente responde 404', async () => {
    buscar.mockResolvedValue(null);
    const res = criarRes();

    await new DenunciaController().getById(comoReq({ params: { id: '99' } }), comoRes(res));

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('UN-DENCTRL-06: denúncia existente é devolvida pelo id', async () => {
    buscar.mockResolvedValue({ id: 4 } as any);
    const res = criarRes();

    await new DenunciaController().getById(comoReq({ params: { id: '4' } }), comoRes(res));

    expect(buscar).toHaveBeenCalledWith(4);
    expect(res.json).toHaveBeenCalledWith({ id: 4 });
  });

  it('UN-DENCTRL-07: o registro usa o usuário da sessão e ignora userId enviado no corpo', async () => {
    criar.mockResolvedValue({ id: 1 } as any);

    await new DenunciaController().create(
      comoReq({
        body: { tipoDenuncia: 'Buraco na Via', userId: 999, userEmail: 'outro@sos.com' },
        user: { id: 5, email: 'eu@sos.com' },
      }),
      comoRes(criarRes()),
    );

    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 5, userEmail: 'eu@sos.com', tipoDenuncia: 'Buraco na Via' }),
    );
  });
});

describe('DenunciaController.update: mudança de situação', () => {
  it('UN-DENCTRL-08: só a situação é repassada, outros campos do corpo são ignorados', async () => {
    atualizar.mockResolvedValue({ id: 2 } as any);

    await new DenunciaController().update(
      comoReq({ params: { id: '2' }, body: { situacao: 'Finalizada', descricaoOcorrencia: 'alterada' } }),
      comoRes(criarRes()),
    );

    expect(atualizar).toHaveBeenCalledWith(2, { situacao: 'Finalizada' });
  });

  it('UN-DENCTRL-09: transição recusada responde 409 com o código INVALID_STATUS_TRANSITION', async () => {
    atualizar.mockRejectedValue(new TransicaoInvalidaError('Finalizada', 'Em Andamento'));
    const res = criarRes();

    await new DenunciaController().update(
      comoReq({ params: { id: '2' }, body: { situacao: 'Em Andamento' } }),
      comoRes(res),
    );

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 'INVALID_STATUS_TRANSITION' }));
  });

  it('UN-DENCTRL-10: denúncia inexistente na atualização responde 404 com o código NOT_FOUND', async () => {
    atualizar.mockRejectedValue(new DenunciaNaoEncontradaError());
    const res = criarRes();

    await new DenunciaController().update(
      comoReq({ params: { id: '404' }, body: { situacao: 'Finalizada' } }),
      comoRes(res),
    );

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'NOT_FOUND' }));
  });

  it('UN-DENCTRL-11: erro inesperado na atualização responde 500, não 409 nem 404', async () => {
    atualizar.mockRejectedValue(new Error('falha'));
    const res = criarRes();

    await new DenunciaController().update(
      comoReq({ params: { id: '2' }, body: { situacao: 'Finalizada' } }),
      comoRes(res),
    );

    expect(res.status).toHaveBeenCalledWith(500);
  });
});
