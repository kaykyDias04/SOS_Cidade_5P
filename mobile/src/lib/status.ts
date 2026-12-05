// Situação da denúncia. Regras puras, sem React Native, testadas com `node --test`.

export const EM_ANDAMENTO = 'Em Andamento';
export const FINALIZADA = 'Finalizada';
export const SITUACOES = [EM_ANDAMENTO, FINALIZADA] as const;

export interface ConfigSituacao {
  label: string;
  bg: string;
  text: string;
  cor: string;
  icone: 'refresh-outline' | 'checkmark-circle-outline' | 'help-outline';
}

/** Converte dados antigos ("Resolvido", "Em andamento") para o rótulo canônico. */
export function normalizarSituacao(situacao: string | null | undefined): string {
  const original = (situacao ?? '').trim();
  const chave = original.toLowerCase().replace(/_/g, ' ');
  if (chave === 'em andamento') return EM_ANDAMENTO;
  if (chave === 'finalizada' || chave === 'resolvido') return FINALIZADA;
  return original;
}

export const isFinalizada = (situacao: string | null | undefined) =>
  normalizarSituacao(situacao) === FINALIZADA;

export const isEmAndamento = (situacao: string | null | undefined) =>
  normalizarSituacao(situacao) === EM_ANDAMENTO;

export function configSituacao(situacao: string | null | undefined): ConfigSituacao {
  const label = normalizarSituacao(situacao);
  if (label === EM_ANDAMENTO) {
    return { label, bg: '#DBEAFE', text: '#1E40AF', cor: '#3B82F6', icone: 'refresh-outline' };
  }
  if (label === FINALIZADA) {
    return { label, bg: '#D1FAE5', text: '#065F46', cor: '#10B981', icone: 'checkmark-circle-outline' };
  }
  return { label: label || 'Sem status', bg: '#F3F4F6', text: '#374151', cor: '#6B7280', icone: 'help-outline' };
}
