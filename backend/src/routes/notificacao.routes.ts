import { Router } from 'express';
import { NotificacaoController } from '../controllers/notificacao.controller';
import { authenticate } from '../middlewares/auth.middleware';

const router = Router();
const notificacaoController = new NotificacaoController();

router.use(authenticate);

router.get('/', notificacaoController.listMinhas.bind(notificacaoController));
router.patch('/lidas', notificacaoController.markAllAsRead.bind(notificacaoController));
router.patch('/:id/lida', notificacaoController.markAsRead.bind(notificacaoController));

export default router;
