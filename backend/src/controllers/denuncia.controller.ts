import { Request, Response } from 'express';
import { DenunciaService } from '../services/denuncia.service';
import { ValidationError } from '../lib/errors';
import { lerId, responderErro } from '../lib/http-errors';

const LIMITE_PADRAO = 50;
const LIMITE_MAXIMO = 500;

const inteiroPositivo = (valor: unknown, padrao: number) => {
  const numero = parseInt(valor as string, 10);
  return Number.isInteger(numero) && numero > 0 ? numero : padrao;
};

const textoDaQuery = (valor: unknown) =>
  typeof valor === 'string' && valor.trim() ? valor.trim().slice(0, 100) : undefined;

function lerListagem(req: Request) {
  return {
    page: Math.min(inteiroPositivo(req.query._page, 1), 1_000_000),
    limit: Math.min(inteiroPositivo(req.query._limit, LIMITE_PADRAO), LIMITE_MAXIMO),
    opcoes: {
      semImagens: req.query._imagens === '0',
      filtros: {
        tipoDenuncia: textoDaQuery(req.query.tipoDenuncia),
        bairroOcorrencia: textoDaQuery(req.query.bairroOcorrencia),
        situacao: textoDaQuery(req.query.situacao),
      },
    },
  };
}

function idOuErro(req: Request): number {
  const id = lerId(req.params.id as string);
  if (id === null) throw new ValidationError('ID inválido');
  return id;
}

export class DenunciaController {
  private denunciaService = new DenunciaService();

  async list(req: Request, res: Response) {
    try {
      const { page, limit, opcoes } = lerListagem(req);
      res.json(await this.denunciaService.getDenuncias(page, limit, undefined, opcoes));
    } catch (error) {
      responderErro(res, error, 'DenunciaController');
    }
  }

  async getMinhasDenuncias(req: Request, res: Response) {
    try {
      const { page, limit, opcoes } = lerListagem(req);
      res.json(await this.denunciaService.getDenuncias(page, limit, (req as any).user.id, opcoes));
    } catch (error) {
      responderErro(res, error, 'DenunciaController');
    }
  }

  async getById(req: Request, res: Response) {
    try {
      const denuncia = await this.denunciaService.getDenunciaById(idOuErro(req), (req as any).user);
      if (!denuncia) return res.status(404).json({ success: false, error: 'Not found' });
      res.json(denuncia);
    } catch (error) {
      responderErro(res, error, 'DenunciaController');
    }
  }

  async create(req: Request, res: Response) {
    try {
      const user = (req as any).user;
      const data = { ...req.body, userId: user.id, userEmail: user.email, userName: user.name };
      res.json(await this.denunciaService.createDenuncia(data));
    } catch (error) {
      responderErro(res, error, 'DenunciaController');
    }
  }

  async update(req: Request, res: Response) {
    try {
      const id = idOuErro(req);
      const situacao = req.body?.situacao;
      if (typeof situacao !== 'string') throw new ValidationError('O campo "situacao" é obrigatório.');
      res.json(await this.denunciaService.updateDenuncia(id, { situacao }));
    } catch (error) {
      // Transição recusada (409) ou denúncia inexistente (404) não são erro do servidor.
      responderErro(res, error, 'DenunciaController');
    }
  }

  async delete(req: Request, res: Response) {
    try {
      await this.denunciaService.deleteDenuncia(idOuErro(req));
      res.json({ success: true });
    } catch (error) {
      responderErro(res, error, 'DenunciaController');
    }
  }
}
