jest.mock('../../src/lib/prisma', () => ({ prisma: {} }));

import { UserService } from '../../src/services/user.service';
import { UserController } from '../../src/controllers/user.controller';
import { comoReq, comoRes, criarRes } from './helpers/http';

const criar = jest.spyOn(UserService.prototype, 'createUser');
const listarPorPerfil = jest.spyOn(UserService.prototype, 'getUsersByRole');
const excluir = jest.spyOn(UserService.prototype, 'deleteUser');

beforeEach(() => {
  // Os controllers registram o erro no console; o teste mantém a saída limpa.
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('UserController.create: cadastro', () => {
  it('UN-USRCTRL-01: cadastro válido responde só id, e-mail, nome e perfil, sem a senha', async () => {
    criar.mockResolvedValue({ id: 3, email: 'n@sos.com', name: 'N', role: 'DENUNCIANTE', password: 'hash' } as any);
    const res = criarRes();

    await new UserController().create(comoReq({ body: {} }), comoRes(res));

    expect(res.json).toHaveBeenCalledWith({ id: 3, email: 'n@sos.com', name: 'N', role: 'DENUNCIANTE' });
  });

  it('UN-USRCTRL-02: e-mail já cadastrado (P2002) responde 400 com mensagem em português', async () => {
    criar.mockRejectedValue({ code: 'P2002' });
    const res = criarRes();

    await new UserController().create(comoReq({ body: {} }), comoRes(res));

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Este email já está cadastrado.' });
  });

  it('UN-USRCTRL-03: erro inesperado responde 500 sem vazar o motivo', async () => {
    criar.mockRejectedValue(new Error('connection refused em 10.0.0.5'));
    const res = criarRes();

    await new UserController().create(comoReq({ body: {} }), comoRes(res));

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Erro interno no servidor' });
  });
});

describe('UserController.getAll e delete', () => {
  it('UN-USRCTRL-04: listagem sem o parâmetro role devolve lista vazia e não consulta o banco', async () => {
    const res = criarRes();

    await new UserController().getAll(comoReq({ query: {} }), comoRes(res));

    expect(res.json).toHaveBeenCalledWith([]);
    expect(listarPorPerfil).not.toHaveBeenCalled();
  });

  it('UN-USRCTRL-05: listagem com role consulta aquele perfil', async () => {
    listarPorPerfil.mockResolvedValue([{ id: 1, name: 'G', email: 'g@sos.com', role: 'GESTOR' }] as any);
    const res = criarRes();

    await new UserController().getAll(comoReq({ query: { role: 'GESTOR' } }), comoRes(res));

    expect(listarPorPerfil).toHaveBeenCalledWith('GESTOR');
    expect(res.json).toHaveBeenCalledWith([{ id: 1, name: 'G', email: 'g@sos.com', role: 'GESTOR' }]);
  });

  it('UN-USRCTRL-06: exclusão com id não numérico responde 400 e nada é excluído', async () => {
    const res = criarRes();

    await new UserController().delete(comoReq({ params: { id: 'abc' } }), comoRes(res));

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'ID inválido' });
    expect(excluir).not.toHaveBeenCalled();
  });

  it('UN-USRCTRL-07: exclusão com id válido exclui o usuário e confirma', async () => {
    excluir.mockResolvedValue({} as any);
    const res = criarRes();

    await new UserController().delete(comoReq({ params: { id: '12' } }), comoRes(res));

    expect(excluir).toHaveBeenCalledWith(12);
    expect(res.json).toHaveBeenCalledWith({ success: true, message: 'Usuário deletado com sucesso' });
  });

  it('UN-USRCTRL-08: falha ao excluir responde 500', async () => {
    excluir.mockRejectedValue(new Error('falha'));
    const res = criarRes();

    await new UserController().delete(comoReq({ params: { id: '12' } }), comoRes(res));

    expect(res.status).toHaveBeenCalledWith(500);
  });
});
