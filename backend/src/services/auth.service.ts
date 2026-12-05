import { UserRepository } from '../repositories/user.repository';
import { JWT_SECRET } from '../config/env';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

export class CredenciaisInvalidasError extends Error {
  constructor() {
    super('Invalid credentials');
  }
}

export class AuthService {
  private userRepository = new UserRepository();

  async login(email: string, password: string) {
    if (typeof email !== 'string' || typeof password !== 'string') throw new CredenciaisInvalidasError();

    const user = await this.userRepository.findByEmail(email.trim());
    if (!user) throw new CredenciaisInvalidasError();

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) throw new CredenciaisInvalidasError();

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });

    return { user: { id: user.id, email: user.email, name: user.name, role: user.role }, token };
  }
}
