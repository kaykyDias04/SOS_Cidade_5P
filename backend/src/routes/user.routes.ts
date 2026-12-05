import { Router } from 'express';
import { UserController } from '../controllers/user.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireActiveUser } from '../middlewares/active-user.middleware';
import { authorize } from '../middlewares/authorize.middleware';
import { limitarRequisicoes } from '../middlewares/rate-limit.middleware';

const router = Router();
const userController = new UserController();

const limiteDeCadastro = limitarRequisicoes({
  janelaMs: 60 * 60 * 1000,
  maximo: 50,
  chave: (req) => String(req.ip),
});
const somenteGestor = [authenticate, requireActiveUser, authorize('GESTOR')];

router.post('/', limiteDeCadastro, userController.create.bind(userController));
router.post('/gestores', somenteGestor, userController.createGestor.bind(userController));
router.get('/', somenteGestor, userController.getAll.bind(userController));
router.delete('/:id', somenteGestor, userController.delete.bind(userController));

export default router;
