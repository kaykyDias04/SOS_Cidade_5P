// Regras de negócio para disparo de notificações ao denunciante.
//
// Uma notificação só é emitida quando:
// 1. A denúncia foi registrada de forma identificada (identificacao === true);
// 2. Existe um usuário autenticado vinculado à denúncia (userId válido);
// 3. A situação da denúncia efetivamente mudou para um novo valor.
//
// Denúncias anônimas (identificacao === false) ou sem vínculo de usuário
// NÃO geram notificação, preservando o anonimato e evitando envios indevidos.

const normalizar = (s: unknown) => (typeof s === 'string' ? s.trim().toLowerCase() : '');

export interface DenunciaNotificavel {
  identificacao?: boolean;
  userId?: number | null;
  situacao?: string;
}

export function deveNotificarMudancaStatus(
  denuncia: DenunciaNotificavel | null | undefined,
  novaSituacao: unknown,
): boolean {
  if (!denuncia) return false;
  if (denuncia.identificacao !== true) return false;
  if (typeof denuncia.userId !== 'number' || !Number.isInteger(denuncia.userId) || denuncia.userId <= 0) {
    return false;
  }

  const nova = normalizar(novaSituacao);
  if (!nova) return false;

  const anterior = normalizar(denuncia.situacao);
  if (anterior === nova) return false;

  return true;
}

export function montarMensagemNotificacao(
  protocolo: string,
  tipoDenuncia: string,
  novaSituacao: string,
): string {
  return `Sua denúncia ${protocolo} (${tipoDenuncia}) foi atualizada para: ${novaSituacao}`;
}
