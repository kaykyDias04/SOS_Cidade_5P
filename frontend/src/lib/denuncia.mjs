// Regras de denúncia compartilhadas pelas telas. Os rótulos de tipo são o
// contrato com o aplicativo mobile: mudanças precisam ser feitas nos dois.
import { hojeIsoRecife } from './datas.mjs';

export const TIPOS_DENUNCIA = Object.freeze([
  'Poda de Árvore / Árvore Caída',
  'Calçada Irregular',
  'Foco de Dengue / Água Parada',
  'Sinalização Danificada',
  'Limpeza de Bueiro (Boca de Lobo)',
  'Manutenção de Parques e Praças',
  'Animal de Grande Porte Solto',
  'Poluição Sonora (Comercial/Obras)',
  'Vazamento de Água Potável',
  'Terreno Baldio Sujo',
  "Falta D'Água",
  'Descarte Irregular de Lixo',
  'Buraco na Via',
  'Iluminação Pública',
  'Alagamento / Esgoto',
  'Outro',
]);

const chaveTipo = (tipo) => tipo.trim().replace(/’/g, "'").toLowerCase();

// Map: textos como "constructor" não podem achar propriedades de objeto.
const POR_CHAVE = new Map(TIPOS_DENUNCIA.map((tipo) => [chaveTipo(tipo), tipo]));
// Rótulos gravados por versões anteriores dos apps (mesma tabela do mobile).
POR_CHAVE.set(chaveTipo('Foco de Dengue'), 'Foco de Dengue / Água Parada');
POR_CHAVE.set(chaveTipo('Alagamento'), 'Alagamento / Esgoto');

const TIPOS_CRITICOS = new Set([
  'Animal de Grande Porte Solto',
  'Foco de Dengue / Água Parada',
  'Vazamento de Água Potável',
  'Buraco na Via',
]);

/**
 * Rótulo canônico de um tipo atual ou antigo. Desconhecidos são preservados.
 * @param {string | null | undefined} tipo
 * @returns {string}
 */
export function tipoCanonico(tipo) {
  const texto = (tipo ?? '').trim();
  return POR_CHAVE.get(chaveTipo(texto)) ?? texto;
}

export const SITUACAO = Object.freeze({
  EM_ANDAMENTO: 'Em Andamento',
  FINALIZADA: 'Finalizada',
});

/** @param {string | null | undefined} tipo */
export function isTipoCritico(tipo) {
  return TIPOS_CRITICOS.has(tipoCanonico(tipo));
}

/**
 * Compara sem caixa; "Resolvido" (dado antigo) equivale a "Finalizada".
 * Valores desconhecidos são devolvidos como vieram.
 * @param {string | null | undefined} situacao
 * @returns {string}
 */
export function normalizarSituacao(situacao) {
  const texto = (situacao ?? '').trim();
  const chave = texto.toLowerCase();
  if (chave === 'finalizada' || chave === 'resolvido') return SITUACAO.FINALIZADA;
  if (chave === 'em andamento') return SITUACAO.EM_ANDAMENTO;
  return texto;
}

/** @param {string | null | undefined} situacao */
export function isFinalizada(situacao) {
  return normalizarSituacao(situacao) === SITUACAO.FINALIZADA;
}

/**
 * Corpo de POST /denuncias. Protocolo, situação, nome e autoria são definidos
 * pelo servidor e por isso não são enviados.
 * @param {{ tipoDenuncia: string, isAnonima: boolean, bairro: string, descricao: string }} formulario
 * @param {string[]} [imagens]
 * @param {Date} [agora]
 * @returns {{ tipoDenuncia: string, identificacao: boolean, bairroOcorrencia: string, descricaoOcorrencia: string, dataOcorrencia: string, imagens?: string[] }}
 */
export function montarPayloadDenuncia(formulario, imagens = [], agora = new Date()) {
  return {
    tipoDenuncia: formulario.tipoDenuncia,
    identificacao: !formulario.isAnonima,
    bairroOcorrencia: formulario.bairro.trim(),
    descricaoOcorrencia: formulario.descricao.trim(),
    dataOcorrencia: hojeIsoRecife(agora),
    ...(imagens.length > 0 ? { imagens } : {}),
  };
}

/**
 * Imagens podem chegar como lista ou como a string JSON gravada no banco.
 * @param {unknown} valor
 * @returns {string[]}
 */
export function listaImagens(valor) {
  let lista = valor;
  if (typeof lista === 'string') {
    try {
      lista = JSON.parse(lista);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(lista)) return [];
  return lista.filter((src) => typeof src === 'string' && /^(data:image\/|https?:\/\/)/i.test(src));
}
