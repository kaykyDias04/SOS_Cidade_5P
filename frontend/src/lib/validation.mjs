// Funções de lógica de negócio usadas pelos formulários e telas, testáveis de forma isolada.
import { SITUACAO, isFinalizada, normalizarSituacao } from './denuncia.mjs';

export const DESCRICAO_MINIMA = 20;
export const DESCRICAO_MAXIMA = 5000;

export const MENSAGENS = Object.freeze({
  email: 'Por favor, insira um email válido.',
  senha: 'A senha deve ter no mínimo 6 caracteres.',
  tipoDenuncia: 'Selecione o tipo da denúncia.',
  bairro: 'Selecione o bairro da ocorrência.',
  descricao: `Descreva com no mínimo ${DESCRICAO_MINIMA} caracteres.`,
  descricaoLonga: `A descrição deve ter no máximo ${DESCRICAO_MAXIMA} caracteres.`,
  consentimento: 'Você precisa autorizar o compartilhamento dos dados.',
});

/** @param {unknown} email */
export function isEmailValido(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** @param {unknown} senha */
export function isSenhaValida(senha) {
  return typeof senha === 'string' && senha.length >= 6;
}

/** Campo curto de texto aceito pela API: até 100 caracteres, sem "<" ou ">". */
export function isTextoCurto(valor, minimo = 1) {
  return typeof valor === 'string' && valor.trim().length >= minimo && valor.length <= 100 && !/[<>]/.test(valor);
}

/** @param {unknown} desc */
export function validateDescription(desc) {
  if (typeof desc !== 'string') return false;
  const tamanho = desc.trim().length;
  return tamanho >= DESCRICAO_MINIMA && tamanho <= DESCRICAO_MAXIMA;
}

/** @param {{ email?: string, password?: string }} dados */
export function validateLoginForm({ email, password }) {
  const errors = [];
  if (!isEmailValido(email)) errors.push(MENSAGENS.email);
  if (!isSenhaValida(password)) errors.push(MENSAGENS.senha);
  return errors;
}

/** @param {{ tipoDenuncia?: string, bairro?: string, descricao?: string, consentimento?: boolean }} dados */
export function validateDenunciaForm({ tipoDenuncia, bairro, descricao, consentimento }) {
  const errors = [];
  if (!isTextoCurto(tipoDenuncia)) errors.push(MENSAGENS.tipoDenuncia);
  if (!isTextoCurto(bairro, 2)) errors.push(MENSAGENS.bairro);
  if (!validateDescription(descricao)) errors.push(MENSAGENS.descricao);
  if (!consentimento) errors.push(MENSAGENS.consentimento);
  return errors;
}

/**
 * Nome exibido para uma denúncia.
 * @param {{ isAnonima: boolean, userName?: string | null }} dados
 */
export function determineNomeDenunciante({ isAnonima, userName }) {
  return isAnonima ? 'Anônimo' : userName || 'Anônimo';
}

/**
 * Checagem de interface antes do PATCH; a API aplica a regra definitiva.
 * @param {{ perfil?: string, newStatus: string, currentStatus?: string }} dados
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateStatusUpdate({ perfil, newStatus, currentStatus }) {
  if (perfil !== 'GESTOR') return { valid: false, error: 'Apenas Gestores podem atualizar o status.' };
  const destino = normalizarSituacao(newStatus);
  if (destino !== SITUACAO.EM_ANDAMENTO && destino !== SITUACAO.FINALIZADA) {
    return { valid: false, error: 'Status inválido.' };
  }
  if (currentStatus !== undefined) {
    if (isFinalizada(currentStatus)) return { valid: false, error: 'Denúncia finalizada não pode ser reaberta.' };
    if (normalizarSituacao(currentStatus) === destino) return { valid: false, error: 'A denúncia já está nesse status.' };
  }
  return { valid: true };
}

/**
 * O protocolo é gerado pelo servidor.
 * @param {{ protocolo?: unknown } | null | undefined} resposta
 * @returns {string | null}
 */
export function protocoloDaResposta(resposta) {
  return typeof resposta?.protocolo === 'string' && resposta.protocolo ? resposta.protocolo : null;
}
