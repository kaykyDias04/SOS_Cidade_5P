import { Response } from 'express';

/** Avisa o cliente de que a sessão morreu (diferente de um 403 por falta de permissão). */
export const CABECALHO_SESSAO_INVALIDA = 'X-Session-Invalid';

export const marcarSessaoInvalida = (res: Response) => {
  res.setHeader?.(CABECALHO_SESSAO_INVALIDA, '1');
};
