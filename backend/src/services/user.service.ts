import { UserRepository } from '../repositories/user.repository';
import { AppError, ValidationError } from '../lib/errors';
import bcrypt from 'bcryptjs';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class UserService {
  private userRepository = new UserRepository();

  /** Cadastro público: sempre cria um cidadão, qualquer que seja o perfil pedido. */
  async createUser(data: any) {
    return this.criar(data, 'DENUNCIANTE');
  }

  /** Só pode ser exposto em rota restrita a gestores. */
  async createGestor(data: any) {
    return this.criar(data, 'GESTOR');
  }

  private async criar(data: any, role: 'DENUNCIANTE' | 'GESTOR') {
    if (typeof data?.password !== 'string' || data.password.length < 6) {
      throw new ValidationError('A senha deve ter no mínimo 6 caracteres.');
    }
    if (data.password.length > 200) throw new ValidationError('A senha é longa demais.');

    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name || name.length > 100) throw new ValidationError('Informe um nome de até 100 caracteres.');

    const email = typeof data.email === 'string' ? data.email.trim() : '';
    if (email.length > 200 || !EMAIL.test(email)) throw new ValidationError('Informe um e-mail válido.');

    const hashedPassword = await bcrypt.hash(data.password, 10);
    return this.userRepository.create({ email, name, password: hashedPassword, role });
  }

  async getUsersByRole(role: string) {
    return this.userRepository.findByRole(role);
  }

  async deleteUser(id: number, solicitanteId?: number) {
    if (id === solicitanteId) throw new ValidationError('Você não pode excluir a própria conta.');
    try {
      return await this.userRepository.delete(id);
    } catch (error: any) {
      if (error?.code === 'P2025') throw new AppError('Usuário não encontrado', 404, 'NOT_FOUND');
      throw error;
    }
  }
}
