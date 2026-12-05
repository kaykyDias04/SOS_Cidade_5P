import { Response } from 'express';

interface ErroDeNegocio {
  status: number;
  code: string;
  message: string;
}

const ehErroDeNegocio = (e: any): e is ErroDeNegocio =>
  typeof e?.status === 'number' && e.status < 500 && typeof e?.code === 'string';

export function responderErro(res: Response, error: unknown, contexto: string) {
  if (ehErroDeNegocio(error)) {
    return res.status(error.status).json({ success: false, error: error.message, code: error.code });
  }
  console.error(`[${contexto}] Erro inesperado:`, error);
  return res.status(500).json({ success: false, error: 'Internal server error' });
}

/** Id numérico positivo dentro do INTEGER do PostgreSQL, ou null. */
export function lerId(valor: string): number | null {
  return /^[1-9]\d{0,9}$/.test(valor) && Number(valor) <= 2147483647 ? Number(valor) : null;
}
