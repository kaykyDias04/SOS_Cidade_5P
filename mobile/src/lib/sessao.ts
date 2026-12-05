// Quando uma resposta da API significa que a sessão deixou de valer.

export interface RespostaSessao {
  status: number;
  /** Valor do cabeçalho X-Session-Invalid. */
  cabecalhoSessaoInvalida: string | null;
  endpoint: string;
  /** Token enviado na requisição. */
  tokenUsado: string | null;
  /** Token salvo quando a resposta chegou. */
  tokenAtual: string | null;
}

export function deveEncerrarSessao(r: RespostaSessao): boolean {
  // No login, 401 é senha errada; no logout a sessão já está sendo encerrada.
  if (r.endpoint.startsWith('/auth/')) return false;
  // Resposta atrasada de uma sessão anterior não pode derrubar a atual.
  if (r.tokenUsado !== r.tokenAtual) return false;
  if (r.status === 401) return true;
  // 403 sem o cabeçalho é apenas falta de permissão.
  return r.status === 403 && r.cabecalhoSessaoInvalida === '1';
}
