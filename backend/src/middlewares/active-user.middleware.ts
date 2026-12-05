import { Request, Response, NextFunction } from 'express';
import { UserRepository } from '../repositories/user.repository';
import { marcarSessaoInvalida } from './session';

const userRepository = new UserRepository();

/** Depois de `authenticate`: recusa contas excluídas e usa o perfil atual do banco, não o do token. */
export const requireActiveUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = (req as any).user?.id;
    const user = typeof id === 'number' ? await userRepository.findById(id) : null;
    if (!user) {
      marcarSessaoInvalida(res);
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    (req as any).user = { id: user.id, email: user.email, name: user.name, role: user.role };
    next();
  } catch (error) {
    console.error('[requireActiveUser] Erro inesperado:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
};
