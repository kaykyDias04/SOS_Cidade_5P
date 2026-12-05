import { Request, Response, NextFunction } from 'express';

interface Opcoes {
  janelaMs: number;
  maximo: number;
  chave: (req: Request) => string;
  /** Quando informado, só as respostas com este status consomem a cota. */
  contarStatus?: number;
}

/** Limite em memória, por instância da API. RATE_LIMIT_DISABLED=true desliga (testes de carga, E2E). */
export function limitarRequisicoes({ janelaMs, maximo, chave, contarStatus }: Opcoes) {
  const contadores = new Map<string, { total: number; expira: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    if (process.env.RATE_LIMIT_DISABLED === 'true') return next();

    const agora = Date.now();
    if (contadores.size > 10_000) {
      for (const [k, v] of contadores) if (v.expira <= agora) contadores.delete(k);
    }

    const k = chave(req);
    let atual = contadores.get(k);
    if (!atual || atual.expira <= agora) {
      atual = { total: 0, expira: agora + janelaMs };
      contadores.set(k, atual);
    }

    if (atual.total >= maximo) {
      res.setHeader('Retry-After', Math.ceil((atual.expira - agora) / 1000));
      return res.status(429).json({ success: false, error: 'Muitas tentativas. Aguarde alguns minutos.' });
    }

    if (contarStatus === undefined) {
      atual.total += 1;
    } else {
      const registro = atual;
      res.on('finish', () => {
        if (res.statusCode === contarStatus) registro.total += 1;
      });
    }
    next();
  };
}
