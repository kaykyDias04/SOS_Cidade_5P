import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { limitarRequisicoes } from '../middlewares/rate-limit.middleware';

const router = Router();
const authController = new AuthController();

const contaInformada = (body: any) => String(body?.email ?? '').trim().toLowerCase().slice(0, 254);
const falhasDeLogin = { janelaMs: 15 * 60 * 1000, contarStatus: 401 };

const limiteDeLoginPorOrigem = limitarRequisicoes({
  ...falhasDeLogin,
  maximo: 10,
  chave: (req) => `${req.ip}:${contaInformada(req.body)}`,
});

// req.ip vem de X-Forwarded-For e, conforme os proxies à frente, pode ser forjado.
// O teto por conta vale mesmo assim.
const limiteDeLoginPorConta = limitarRequisicoes({
  ...falhasDeLogin,
  maximo: 30,
  chave: (req) => contaInformada(req.body),
});

router.post('/login', limiteDeLoginPorOrigem, limiteDeLoginPorConta, authController.login.bind(authController));
router.post('/logout', authController.logout.bind(authController));

export default router;
