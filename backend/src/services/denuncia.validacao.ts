import { ValidationError } from '../lib/errors';

export const MAX_IMAGENS = 4;
const MAX_CARACTERES_IMAGEM = 7_000_000; // ~5 MB por imagem em base64
const IMAGEM_PERMITIDA = /^data:image\/(png|jpe?g|webp|gif|heic|heif);base64,[A-Za-z0-9+/=\r\n]+$/;

function texto(valor: unknown, campo: string, maximo: number): string {
  if (typeof valor !== 'string' || !valor.trim()) {
    throw new ValidationError(`O campo "${campo}" é obrigatório.`);
  }
  const limpo = valor.trim();
  if (limpo.length > maximo) {
    throw new ValidationError(`O campo "${campo}" aceita no máximo ${maximo} caracteres.`);
  }
  return limpo;
}

function rotulo(valor: unknown, campo: string): string {
  const limpo = texto(valor, campo, 100);
  if (/[<>]/.test(limpo)) throw new ValidationError(`O campo "${campo}" contém caracteres não permitidos.`);
  return limpo;
}

/** Aceita YYYY-MM-DD (com ou sem hora) e DD/MM/YYYY; devolve sempre YYYY-MM-DD. */
export function normalizarData(valor: unknown): string {
  const bruto = typeof valor === 'string' ? valor.trim() : '';
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T[\d:.+Z-]+)?$/.exec(bruto);
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(bruto);
  const partes = iso ? [iso[1], iso[2], iso[3]] : br ? [br[3], br[2], br[1]] : null;

  if (partes) {
    const [ano, mes, dia] = partes.map(Number);
    const data = new Date(Date.UTC(ano, mes - 1, dia));
    if (ano >= 2000 && ano <= 2100 && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia) {
      return partes.join('-');
    }
  }
  throw new ValidationError('O campo "dataOcorrencia" deve ser uma data válida (AAAA-MM-DD).');
}

function imagens(valor: unknown): string[] | null {
  if (valor === undefined || valor === null) return null;
  if (!Array.isArray(valor) || valor.length > MAX_IMAGENS) {
    throw new ValidationError(`Envie no máximo ${MAX_IMAGENS} imagens.`);
  }
  for (const imagem of valor) {
    if (typeof imagem !== 'string' || imagem.length > MAX_CARACTERES_IMAGEM || !IMAGEM_PERMITIDA.test(imagem)) {
      throw new ValidationError('Imagem inválida: use PNG, JPEG, WEBP, GIF ou HEIC de até 5 MB.');
    }
  }
  return valor.length > 0 ? (valor as string[]) : null;
}

export function validarNovaDenuncia(dados: any) {
  if (typeof dados?.identificacao !== 'boolean') {
    throw new ValidationError('O campo "identificacao" deve ser verdadeiro ou falso.');
  }
  return {
    tipoDenuncia: rotulo(dados.tipoDenuncia, 'tipoDenuncia'),
    identificacao: dados.identificacao as boolean,
    bairroOcorrencia: rotulo(dados.bairroOcorrencia, 'bairroOcorrencia'),
    descricaoOcorrencia: texto(dados.descricaoOcorrencia, 'descricaoOcorrencia', 5000),
    dataOcorrencia: normalizarData(dados.dataOcorrencia),
    imagens: imagens(dados.imagens),
  };
}
