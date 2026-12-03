import { Request, Response } from 'express';
import {
  NotificacaoService,
  NotificacaoNaoEncontradaError,
  NotificacaoAcessoNegadoError,
} from '../services/notificacao.service';

export class NotificacaoController {
  private notificacaoService = new NotificacaoService();

  async listMinhas(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id;
      const result = await this.notificacaoService.listarPorUsuario(userId);
      res.json(result);
    } catch (error) {
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  async markAsRead(req: Request, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      if (Number.isNaN(id)) {
        return res.status(400).json({ success: false, error: 'ID inválido' });
      }
      const userId = (req as any).user.id;
      const updated = await this.notificacaoService.marcarComoLida(id, userId);
      res.json(updated);
    } catch (error) {
      if (
        error instanceof NotificacaoNaoEncontradaError ||
        error instanceof NotificacaoAcessoNegadoError
      ) {
        return res.status(error.status).json({
          success: false,
          error: error.message,
          code: error.code,
        });
      }
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  async markAllAsRead(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id;
      const result = await this.notificacaoService.marcarTodasComoLidas(userId);
      res.json(result);
    } catch (error) {
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }
}
