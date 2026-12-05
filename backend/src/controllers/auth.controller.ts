import { Request, Response } from 'express';
import { AuthService, CredenciaisInvalidasError } from '../services/auth.service';

const COOKIE = { httpOnly: true, secure: true, sameSite: 'none' as const };

export class AuthController {
  private authService = new AuthService();

  async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body ?? {};
      const { user, token } = await this.authService.login(email, password);

      res.cookie('authToken', token, { ...COOKIE, maxAge: 24 * 60 * 60 * 1000 });

      // O token no corpo atende o app mobile; o web usa apenas o cookie HttpOnly.
      res.json({ user, token });
    } catch (error) {
      if (error instanceof CredenciaisInvalidasError) {
        return res.status(401).json({ success: false, error: error.message });
      }
      console.error('[AuthController] Erro inesperado:', error);
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  async logout(_req: Request, res: Response) {
    res.clearCookie('authToken', COOKIE);
    res.json({ success: true });
  }
}
