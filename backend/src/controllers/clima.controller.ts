import { Request, Response } from 'express';
import {
  AiUnavailableError,
  ClimaService,
  ClimaValidationError,
  SqlInseguroError,
} from '../services/clima.service';

function parseOptionalNumber(raw: unknown, nomeCampo: string): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new ClimaValidationError(`Parâmetro "${nomeCampo}" deve ser numérico.`);
  }
  return num;
}

export class ClimaController {
  private readonly climaService = new ClimaService();

  private handleError(res: Response, error: unknown) {
    if (
      error instanceof ClimaValidationError ||
      error instanceof SqlInseguroError ||
      error instanceof AiUnavailableError
    ) {
      return res.status(error.status).json({
        success: false,
        error: error.message,
        code: error.code,
      });
    }
    console.error('[ClimaController] Erro inesperado:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }

  async historico(req: Request, res: Response) {
    try {
      const result = await this.climaService.getHistorico({
        dataInicio: req.query.dataInicio as string | undefined,
        dataFim: req.query.dataFim as string | undefined,
        cidade: req.query.cidade as string | undefined,
        chuva: req.query.chuva as string | undefined,
        limiarAlertaMm: parseOptionalNumber(req.query.limiarAlertaMm, 'limiarAlertaMm'),
        tempMin: parseOptionalNumber(req.query.tempMin, 'tempMin'),
        tempMax: parseOptionalNumber(req.query.tempMax, 'tempMax'),
      });
      return res.status(200).json(result);
    } catch (error) {
      return this.handleError(res, error);
    }
  }

  async resumo(req: Request, res: Response) {
    try {
      const result = await this.climaService.getResumo({
        dataInicio: req.query.dataInicio as string | undefined,
        dataFim: req.query.dataFim as string | undefined,
        cidade: req.query.cidade as string | undefined,
        limiarAlertaMm: parseOptionalNumber(req.query.limiarAlertaMm, 'limiarAlertaMm'),
      });
      return res.status(200).json(result);
    } catch (error) {
      return this.handleError(res, error);
    }
  }

  async correlacao(req: Request, res: Response) {
    try {
      const result = await this.climaService.getCorrelacao({
        dataInicio: req.query.dataInicio as string | undefined,
        dataFim: req.query.dataFim as string | undefined,
        cidade: req.query.cidade as string | undefined,
        bairro: req.query.bairro as string | undefined,
        tipoDenuncia: req.query.tipoDenuncia as string | undefined,
        limiarAlertaMm: parseOptionalNumber(req.query.limiarAlertaMm, 'limiarAlertaMm'),
        chuva: req.query.chuva as string | undefined,
      });
      return res.status(200).json(result);
    } catch (error) {
      return this.handleError(res, error);
    }
  }

  async perguntar(req: Request, res: Response) {
    try {
      const result = await this.climaService.perguntar(req.body?.pergunta);
      return res.status(200).json(result);
    } catch (error) {
      return this.handleError(res, error);
    }
  }
}
