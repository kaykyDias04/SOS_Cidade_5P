// Leitura do cookie de sessão APENAS para decidir o que a interface mostra.
// A assinatura do JWT não é verificada aqui: quem autoriza é a API.

const PAPEIS = new Set(['GESTOR', 'DENUNCIANTE']);

export const ROTAS_PUBLICAS = ['/', '/login', '/cadastro'];
const ROTAS_DENUNCIANTE = ['/homepage-denunciante', '/minhas-denuncias', '/nova-denuncia'];
const ROTAS_GESTOR = ['/denuncias-recentes', '/mapa-ocorrencias', '/dashboard', '/inteligencia-climatica', '/gestores'];

export const INICIO_POR_PAPEL = Object.freeze({
  GESTOR: '/denuncias-recentes',
  DENUNCIANTE: '/homepage-denunciante',
});

function payloadDoJwt(token) {
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

/**
 * @param {string | null | undefined} token
 * @param {number} [agoraMs]
 * @returns {{ role: 'GESTOR' | 'DENUNCIANTE' } | null}
 */
export function lerSessao(token, agoraMs = Date.now()) {
  if (!token) return null;
  const payload = payloadDoJwt(token);
  if (!payload || !PAPEIS.has(payload.role)) return null;
  if (typeof payload.exp === 'number' && payload.exp * 1000 <= agoraMs) return null;
  return { role: payload.role };
}

const pertence = (caminho, rotas) => rotas.some((r) => caminho === r || caminho.startsWith(`${r}/`));

/**
 * @param {string} caminho
 * @param {{ role: 'GESTOR' | 'DENUNCIANTE' } | null} sessao
 * @returns {string | null} destino do redirecionamento, ou null para seguir
 */
export function decidirRota(caminho, sessao) {
  const publica = ROTAS_PUBLICAS.includes(caminho);
  if (!sessao) return publica ? null : '/login';
  const inicio = INICIO_POR_PAPEL[sessao.role];
  if (publica) return inicio;
  if (sessao.role === 'GESTOR' && pertence(caminho, ROTAS_DENUNCIANTE)) return inicio;
  if (sessao.role === 'DENUNCIANTE' && pertence(caminho, ROTAS_GESTOR)) return inicio;
  return null;
}

/**
 * 401, ou 403 com o cabeçalho "X-Session-Invalid: 1". Um 403 sem ele é só falta de permissão.
 * @param {{ endpoint: string, status: number, cabecalho?: string | null }} resposta
 */
export function sessaoInvalida({ endpoint, status, cabecalho }) {
  if (endpoint.startsWith('/auth/login') || endpoint.startsWith('/auth/logout')) return false;
  return status === 401 || (status === 403 && cabecalho === '1');
}
