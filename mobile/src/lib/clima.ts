import { apiCall, ApiResponse } from '@/lib/api';

export type FiltroChuva = 'todos' | 'chuvosos' | 'secos' | 'alerta';

export interface ClimaResumoParams {
  dataInicio?: string;
  dataFim?: string;
  cidade?: string;
  limiarAlertaMm?: number;
}

export interface ClimaHistoricoParams extends ClimaResumoParams {
  chuva?: FiltroChuva;
}

export interface ClimaCorrelacaoParams extends ClimaHistoricoParams {
  bairro?: string;
  tipoDenuncia?: string;
}

export interface ClimaUltimoRegistro {
  data: string;
  tempMediaC: number | null;
  precipitacaoMm: number | null;
  ventoMaxKmh: number | null;
}

export interface ClimaResumoResponse {
  empty: boolean;
  meta: {
    cidade: string;
    totalDias: number;
    dataInicio: string | null;
    dataFim: string | null;
    ultimaCarga: string | null;
    fonte: string;
  };
  kpis: {
    precipitacaoTotalMm: number | null;
    precipitacaoMediaDiaMm: number | null;
    precipitacaoMaxDiaMm: number | null;
    diasChuvosos: number;
    diasAlertaChuva: number;
    tempMediaC: number | null;
    tempMaxAbsolutaC: number | null;
    tempMinAbsolutaC: number | null;
    ventoMaxKmh: number | null;
    ultimoRegistro: ClimaUltimoRegistro | null;
  };
}

export interface ClimaHistoricoItem {
  data: string;
  cidade: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  tempMediaC: number | null;
  precipitacaoMm: number | null;
  ventoMaxKmh: number | null;
  dataExtracao: string | null;
}

export interface ClimaHistoricoResponse {
  empty: boolean;
  meta: {
    cidade: string;
    totalRegistros: number;
    dataInicio: string | null;
    dataFim: string | null;
    ultimaCarga: string | null;
    fonte: string;
  };
  dados: ClimaHistoricoItem[];
}

export interface ClimaCorrelacaoSerieItem {
  data: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  tempMediaC: number | null;
  precipitacaoMm: number | null;
  ventoMaxKmh: number | null;
  totalDenuncias: number;
  alertaChuva: boolean;
}

export interface ClimaTopTipoChuva {
  tipo: string;
  total: number;
  emDiasChuvosos: number;
  emDiasSecos: number;
}

export interface ClimaTopBairroChuva {
  bairro: string;
  total: number;
  emDiasChuvosos: number;
  emDiasSecos: number;
}

export interface ClimaCorrelacaoResponse {
  empty: boolean;
  meta: {
    cidade: string;
    dataInicio: string | null;
    dataFim: string | null;
    ultimaCarga: string | null;
    totalDiasClima: number;
    totalDenunciasPeriodo: number;
    limiarAlertaMm: number;
    bairrosDisponiveis: string[];
    tiposDisponiveis: string[];
  };
  resumo: {
    precipitacaoTotalMm: number | null;
    diasAlertaChuva: number;
    tempMediaC: number | null;
    tempMaxAbsolutaC: number | null;
    ventoMaxKmh: number | null;
    mediaDenunciasDiaChuvoso: number | null;
    mediaDenunciasDiaSeco: number | null;
    variacaoPercentualChuva: number | null;
    correlacaoPearsonChuvaDenuncias: number | null;
    denunciasSensiveisClima: number;
    percentualSensiveisClima: number;
  };
  serieDiaria: ClimaCorrelacaoSerieItem[];
  topTiposEmChuva: ClimaTopTipoChuva[];
  topBairrosEmChuva: ClimaTopBairroChuva[];
}

export const LIMIAR_ALERTA_PADRAO_MM = 20;
export const CIDADE_PADRAO = 'recife';
export const FONTE_PIPELINE_BADGE = 'Open-Meteo → ETL → NeonDB';

function buildQuery(params?: object): string {
  if (!params) return '';
  const search = new URLSearchParams();
  Object.entries(params as Record<string, string | number | undefined | null>).forEach(
    ([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        search.append(key, String(value));
      }
    }
  );
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const climaAPI = {
  getResumo: async (
    params?: ClimaResumoParams
  ): Promise<ApiResponse<ClimaResumoResponse>> => {
    return apiCall<ClimaResumoResponse>(`/clima/resumo${buildQuery(params)}`);
  },

  getHistorico: async (
    params?: ClimaHistoricoParams
  ): Promise<ApiResponse<ClimaHistoricoResponse>> => {
    return apiCall<ClimaHistoricoResponse>(`/clima/historico${buildQuery(params)}`);
  },

  getCorrelacao: async (
    params?: ClimaCorrelacaoParams
  ): Promise<ApiResponse<ClimaCorrelacaoResponse>> => {
    return apiCall<ClimaCorrelacaoResponse>(`/clima/correlacao${buildQuery(params)}`);
  },
};

export function formatarCidade(cidade?: string | null): string {
  if (!cidade) return 'Recife';
  return cidade
    .trim()
    .split(/\s+/)
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function formatarNumero(
  valor: number | null | undefined,
  casas = 1,
  sufixo = ''
): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  const formatted = valor.toFixed(casas).replace('.', ',');
  return sufixo ? `${formatted}${sufixo}` : formatted;
}

export function formatarVariacaoPercentual(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  const sinal = valor > 0 ? '+' : '';
  return `${sinal}${valor.toFixed(1).replace('.', ',')}%`;
}

export function formatarDataBr(dataIso?: string | null, incluirAno = true): string {
  if (!dataIso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataIso);
  if (match) {
    const [, ano, mes, dia] = match;
    return incluirAno ? `${dia}/${mes}/${ano}` : `${dia}/${mes}`;
  }
  const date = new Date(dataIso);
  if (Number.isNaN(date.getTime())) return dataIso;
  const dia = String(date.getDate()).padStart(2, '0');
  const mes = String(date.getMonth() + 1).padStart(2, '0');
  const ano = date.getFullYear();
  return incluirAno ? `${dia}/${mes}/${ano}` : `${dia}/${mes}`;
}

export function formatarUltimaCarga(dataIso?: string | null): string {
  if (!dataIso) return '—';
  const date = new Date(dataIso);
  if (Number.isNaN(date.getTime())) return formatarDataBr(dataIso);
  const dia = String(date.getDate()).padStart(2, '0');
  const mes = String(date.getMonth() + 1).padStart(2, '0');
  const hora = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dia}/${mes} às ${hora}:${min}`;
}
