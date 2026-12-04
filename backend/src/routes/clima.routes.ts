import { Router } from 'express';
import { ClimaController } from '../controllers/clima.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { authorize } from '../middlewares/authorize.middleware';

const router = Router();
const climaController = new ClimaController();

router.use(authenticate);

router.get('/historico', climaController.historico.bind(climaController));
router.get('/resumo', climaController.resumo.bind(climaController));
router.get('/correlacao', authorize('GESTOR'), climaController.correlacao.bind(climaController));
router.post('/perguntar', authorize('GESTOR'), climaController.perguntar.bind(climaController));

export default router;
