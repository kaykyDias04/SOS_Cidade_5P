import { Request, Response } from 'express';
import { UserService } from '../services/user.service';
import { lerId, responderErro } from '../lib/http-errors';

const publico = (user: { id: number; email: string; name: string; role: string }) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
});

function responderErroDeCadastro(res: Response, error: any) {
  if (error?.code === 'P2002') {
    return res.status(400).json({ success: false, error: 'Este email já está cadastrado.' });
  }
  return responderErro(res, error, 'UserController');
}

export class UserController {
  private userService = new UserService();

  async create(req: Request, res: Response) {
    try {
      res.json(publico(await this.userService.createUser(req.body)));
    } catch (error) {
      responderErroDeCadastro(res, error);
    }
  }

  async createGestor(req: Request, res: Response) {
    try {
      res.json(publico(await this.userService.createGestor(req.body)));
    } catch (error) {
      responderErroDeCadastro(res, error);
    }
  }

  async getAll(req: Request, res: Response) {
    try {
      const role = typeof req.query.role === 'string' ? req.query.role : '';
      res.json(role ? await this.userService.getUsersByRole(role) : []);
    } catch (error) {
      responderErro(res, error, 'UserController');
    }
  }

  async delete(req: Request, res: Response) {
    try {
      const id = lerId(req.params.id as string);
      if (id === null) return res.status(400).json({ success: false, error: 'ID inválido' });
      await this.userService.deleteUser(id, (req as any).user.id);
      res.json({ success: true, message: 'Usuário deletado com sucesso' });
    } catch (error) {
      responderErro(res, error, 'UserController');
    }
  }
}
