import express, { Router } from 'express';
import { DenunciaController } from '../controllers/denuncia.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireActiveUser } from '../middlewares/active-user.middleware';
import { authorize } from '../middlewares/authorize.middleware';

const router = Router();
const denunciaController = new DenunciaController();

// Corpo grande (imagens) só é lido depois de autenticar e conferir o perfil.
const corpoComImagens = express.json({ limit: '20mb' });

router.use(authenticate, requireActiveUser);

router.get('/', authorize('GESTOR'), denunciaController.list.bind(denunciaController));
router.get('/minhas', denunciaController.getMinhasDenuncias.bind(denunciaController));
router.get('/:id', denunciaController.getById.bind(denunciaController));
router.post('/', authorize('DENUNCIANTE'), corpoComImagens, denunciaController.create.bind(denunciaController));
router.patch('/:id', authorize('GESTOR'), denunciaController.update.bind(denunciaController));
router.delete('/:id', authorize('GESTOR'), denunciaController.delete.bind(denunciaController));

export default router;
