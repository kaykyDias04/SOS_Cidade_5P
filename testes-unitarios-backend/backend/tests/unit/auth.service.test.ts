import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

jest.mock('../../src/lib/prisma', () => ({ prisma: {} }));

import { UserRepository } from '../../src/repositories/user.repository';
import { AuthService } from '../../src/services/auth.service';

const buscarPorEmail = jest.spyOn(UserRepository.prototype, 'findByEmail');

const usuario = () => ({
  id: 7,
  email: 'gestor@sos.com',
  name: 'Gestora',
  role: 'GESTOR',
  password: bcrypt.hashSync('senha123', 4),
});

describe('AuthService.login: credenciais e emissão do token', () => {
  it('UN-LOGIN-01: credenciais corretas devolvem o usuário sem a senha e um token', async () => {
    buscarPorEmail.mockResolvedValue(usuario() as any);

    const { user, token } = await new AuthService().login('gestor@sos.com', 'senha123');

    expect(user).toEqual({ id: 7, email: 'gestor@sos.com', name: 'Gestora', role: 'GESTOR' });
    expect(user).not.toHaveProperty('password');
    expect(typeof token).toBe('string');
  });

  it('UN-LOGIN-02: o token carrega id, e-mail e perfil e expira em 24 horas', async () => {
    buscarPorEmail.mockResolvedValue(usuario() as any);

    const { token } = await new AuthService().login('gestor@sos.com', 'senha123');
    const payload = jwt.verify(token, process.env.JWT_SECRET as string) as jwt.JwtPayload;

    expect(payload).toMatchObject({ id: 7, email: 'gestor@sos.com', role: 'GESTOR' });
    expect(payload.exp! - payload.iat!).toBe(24 * 60 * 60);
  });

  it('UN-LOGIN-03: senha errada é recusada com a mesma mensagem do e-mail inexistente', async () => {
    buscarPorEmail.mockResolvedValue(usuario() as any);
    const senhaErrada = new AuthService().login('gestor@sos.com', 'outra-senha');
    await expect(senhaErrada).rejects.toThrow('Invalid credentials');

    buscarPorEmail.mockResolvedValue(null);
    const semUsuario = new AuthService().login('ninguem@sos.com', 'senha123');
    await expect(semUsuario).rejects.toThrow('Invalid credentials');
  });

  it('UN-LOGIN-04: e-mail inexistente não chega a comparar senha nem emitir token', async () => {
    buscarPorEmail.mockResolvedValue(null);
    const comparar = jest.spyOn(bcrypt, 'compare');
    const assinar = jest.spyOn(jwt, 'sign');

    await expect(new AuthService().login('ninguem@sos.com', 'senha123')).rejects.toThrow();

    expect(comparar).not.toHaveBeenCalled();
    expect(assinar).not.toHaveBeenCalled();
  });

  it('UN-LOGIN-05: a busca do usuário usa exatamente o e-mail informado', async () => {
    buscarPorEmail.mockResolvedValue(null);

    await new AuthService().login('Gestor@SOS.com', 'senha123').catch(() => undefined);

    expect(buscarPorEmail).toHaveBeenCalledWith('Gestor@SOS.com');
  });
});
