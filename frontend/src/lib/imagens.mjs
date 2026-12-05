// Limites de imagem aceitos por POST /denuncias.

export const MAX_IMAGENS = 4;
export const MAX_CARACTERES_IMAGEM = 7_000_000;
export const LADO_MAXIMO = 1600;

const FORMATOS = 'png|jpeg|jpg|webp|gif|heic|heif';
const TIPO = new RegExp(`^image/(${FORMATOS})$`, 'i');
const PREFIXO = new RegExp(`^data:image/(${FORMATOS});base64,`, 'i');

/** @param {string} mime */
export function tipoImagemAceito(mime) {
  return TIPO.test(mime);
}

/**
 * @param {string} dataUrl
 * @returns {string | null} mensagem de erro, ou null se a imagem pode ser enviada
 */
export function erroImagem(dataUrl) {
  if (!PREFIXO.test(dataUrl)) return 'Formato de imagem não aceito. Use JPG, PNG, WebP ou GIF.';
  if (dataUrl.length > MAX_CARACTERES_IMAGEM) return 'Imagem muito grande, mesmo após a compressão.';
  return null;
}

/**
 * @param {number} largura
 * @param {number} altura
 * @param {number} [maximo]
 */
export function dimensoesReduzidas(largura, altura, maximo = LADO_MAXIMO) {
  const escala = Math.min(1, maximo / Math.max(largura, altura));
  return { largura: Math.round(largura * escala), altura: Math.round(altura * escala) };
}
