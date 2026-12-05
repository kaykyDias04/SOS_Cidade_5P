// Corpo de POST /denuncias. Só os campos aceitos pela API: protocolo, situação,
// nome, usuário e datas de criação são definidos pelo servidor.

import { paraDataIso } from './datas.ts';

export const MAX_IMAGENS = 4;
export const MAX_CARACTERES_IMAGEM = 7_000_000;
export const MAX_DESCRICAO = 5000;
export const MIN_DESCRICAO = 10;
const MAX_ROTULO = 100;

export interface FormularioDenuncia {
  tipoDenuncia: string;
  identificacao: boolean;
  bairro: string;
  descricao: string;
  data: string;
  imagens: string[];
}

export interface NovaDenuncia {
  tipoDenuncia: string;
  identificacao: boolean;
  bairroOcorrencia: string;
  descricaoOcorrencia: string;
  dataOcorrencia: string;
  imagens: string[] | null;
}

export type CampoDenuncia = 'tipo' | 'bairro' | 'descricao' | 'data' | 'imagens';

export type ResultadoDenuncia =
  | { ok: true; payload: NovaDenuncia }
  | { ok: false; erros: Partial<Record<CampoDenuncia, string>> };

export function motivoImagemInvalida(dataUrl: string): string | null {
  if (!/^data:image\/(png|jpeg|jpg|webp|gif|heic|heif);base64,/.test(dataUrl)) {
    return 'Formato de imagem não aceito.';
  }
  if (dataUrl.length > MAX_CARACTERES_IMAGEM) return 'Imagem muito grande. Escolha uma menor.';
  return null;
}

function erroRotulo(valor: string, vazio: string): string | null {
  if (!valor) return vazio;
  if (valor.length > MAX_ROTULO) return `Máximo de ${MAX_ROTULO} caracteres`;
  if (/[<>]/.test(valor)) return 'Não use os caracteres < ou >';
  return null;
}

export function montarNovaDenuncia(form: FormularioDenuncia): ResultadoDenuncia {
  const tipo = form.tipoDenuncia.trim();
  const bairro = form.bairro.trim();
  const descricao = form.descricao.trim();
  const data = paraDataIso(form.data);
  const erros: Partial<Record<CampoDenuncia, string>> = {};

  const erroTipo = erroRotulo(tipo, 'Selecione um tipo');
  if (erroTipo) erros.tipo = erroTipo;
  const erroBairro = erroRotulo(bairro, 'Selecione o bairro');
  if (erroBairro) erros.bairro = erroBairro;

  if (descricao.length < MIN_DESCRICAO) {
    erros.descricao = `Descreva com ao menos ${MIN_DESCRICAO} caracteres`;
  } else if (descricao.length > MAX_DESCRICAO) {
    erros.descricao = `Máximo de ${MAX_DESCRICAO} caracteres`;
  }

  if (!data) erros.data = 'Informe uma data válida (dd/mm/aaaa)';

  if (form.imagens.length > MAX_IMAGENS) {
    erros.imagens = `Máximo de ${MAX_IMAGENS} imagens`;
  } else {
    const motivo = form.imagens.map(motivoImagemInvalida).find(Boolean);
    if (motivo) erros.imagens = motivo;
  }

  if (!data || Object.keys(erros).length > 0) return { ok: false, erros };

  return {
    ok: true,
    payload: {
      tipoDenuncia: tipo,
      identificacao: form.identificacao,
      bairroOcorrencia: bairro,
      descricaoOcorrencia: descricao,
      dataOcorrencia: data,
      imagens: form.imagens.length > 0 ? form.imagens : null,
    },
  };
}
