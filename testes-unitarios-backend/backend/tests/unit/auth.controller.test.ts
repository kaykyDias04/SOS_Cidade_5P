jest.mock('../../src/lib/prisma', () => ({ prisma: {} }));

import { AuthService } from '../../src/services/auth.service';
import { AuthController } from '../../src/controllers/auth.controller';
import { comoReq, comoRes, criarRes } from './helpers/http';

const login = jest.spyOn(AuthService.prototype, 'login');
const usuario = { id: 1, email: 'a@sos.com', name: 'A', role: 'DENUNCIANTE' };

type ResComCookie = ReturnType<typeof criarRes> & { cookie: jest.Mock; clearCookie: jest.Mock };
const criarResComCookie = (): ResComCookie => {
  const res = criarRes() as ResComCookie;
  res.cookie = jest.fn();
  res.clearCookie = jest.fn();
  return res;
};

describe('AuthController: cookie de sessão no login e no logout', () => {
  it('UN-AUTHCTRL-01: login válido grava o cookie authToken HttpOnly, Secure e de 24 horas', async () => {
    login.mockResolvedValue({ user: usuario, token: 'tok' } as any);
    const res = criarResComCookie();

    await new AuthController().login(
      comoReq({ body: { email: 'a@sos.com', password: 'senha123' } }),
      comoRes(res),
    );

    expect(res.cookie).toHaveBeenCalledWith(
      'authToken',
      'tok',
      expect.objectContaining({ httpOnly: true, secure: true, maxAge: 24 * 60 * 60 * 1000 }),
    );
  });

  it('UN-AUTHCTRL-02: login válido responde o usuário e o token', async () => {
    login.mockResolvedValue({ user: usuario, token: 'tok' } as any);
    const res = criarResComCookie();

    await new AuthController().login(
      comoReq({ body: { email: 'a@sos.com', password: 'senha123' } }),
      comoRes(res),
    );

    expect(res.json).toHaveBeenCalledWith({ user: usuario, token: 'tok' });
  });

  it('UN-AUTHCTRL-03: credencial inválida responde 401 e não grava cookie', async () => {
    login.mockRejectedValue(new Error('Invalid credentials'));
    const res = criarResComCookie();

    await new AuthController().login(
      comoReq({ body: { email: 'a@sos.com', password: 'errada' } }),
      comoRes(res),
    );

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Invalid credentials' });
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('UN-AUTHCTRL-04: logout limpa o cookie authToken e confirma o sucesso', async () => {
    const res = criarResComCookie();

    await new AuthController().logout(comoReq({}), comoRes(res));

    expect(res.clearCookie).toHaveBeenCalledWith('authToken', expect.objectContaining({ httpOnly: true }));
    expect(res.json).toHaveBeenCalledWith({ success: true });
  });
});
