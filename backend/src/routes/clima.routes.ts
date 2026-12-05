import { Router } from 'express';
import { ClimaController } from '../controllers/clima.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireActiveUser } from '../middlewares/active-user.middleware';
import { authorize } from '../middlewares/authorize.middleware';
import { limitarRequisicoes } from '../middlewares/rate-limit.middleware';

const router = Router();
const climaController = new ClimaController();

// Cada pergunta gera duas chamadas pagas ao Gemini.
const limiteDoAssistente = limitarRequisicoes({
  janelaMs: 10 * 60 * 1000,
  maximo: 20,
  chave: (req) => String((req as any).user?.id),
});

router.use(authenticate, requireActiveUser);

router.get('/historico', climaController.historico.bind(climaController));
router.get('/resumo', climaController.resumo.bind(climaController));
router.get('/correlacao', authorize('GESTOR'), climaController.correlacao.bind(climaController));
router.post('/perguntar', authorize('GESTOR'), limiteDoAssistente, climaController.perguntar.bind(climaController));

export default router;
