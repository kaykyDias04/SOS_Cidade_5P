import { apiCall, type ApiResponse } from '@/src/lib/api';

export type CondicaoChuva = 'todos' | 'chuvosos' | 'secos' | 'alerta';

export interface ClimaHistoricoParams {
  dataInicio?: string;
  dataFim?: string;
  cidade?: string;
  chuva?: CondicaoChuva;
  limiarAlertaMm?: number;
  tempMin?: number;
  tempMax?: number;
}

export interface ClimaResumoParams {
  dataInicio?: string;
  dataFim?: string;
  cidade?: string;
  limiarAlertaMm?: number;
}

export interface ClimaCorrelacaoParams {
  dataInicio?: string;
  dataFim?: string;
  cidade?: string;
  bairro?: string;
  tipoDenuncia?: string;
  limiarAlertaMm?: number;
  chuva?: CondicaoChuva;
}

export interface ClimaRegistroDiario {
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
  dados: ClimaRegistroDiario[];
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
    ultimoRegistro: {
      data: string;
      tempMediaC: number | null;
      precipitacaoMm: number | null;
      ventoMaxKmh: number | null;
    } | null;
  };
}

export interface ClimaSerieDiariaItem {
  data: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  tempMediaC: number | null;
  precipitacaoMm: number | null;
  ventoMaxKmh: number | null;
  totalDenuncias: number;
  alertaChuva: boolean;
}

export interface ClimaRankingTipo {
  tipo: string;
  total: number;
  emDiasChuvosos: number;
  emDiasSecos: number;
}

export interface ClimaRankingBairro {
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
  serieDiaria: ClimaSerieDiariaItem[];
  topTiposEmChuva: ClimaRankingTipo[];
  topBairrosEmChuva: ClimaRankingBairro[];
}

export interface ClimaPerguntaResponse {
  pergunta: string;
  resposta: string;
  sql: string;
  colunas: string[];
  linhas: Array<Record<string, unknown>>;
  totalLinhasRetornadas: number;
  truncado: boolean;
  modelo: string;
}

export function buildClimaQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, String(value));
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const climaAPI = {
  historico: async (
    params: ClimaHistoricoParams = {}
  ): Promise<ApiResponse<ClimaHistoricoResponse>> => {
    const qs = buildClimaQuery({
      cidade: params.cidade ?? 'recife',
      dataInicio: params.dataInicio,
      dataFim: params.dataFim,
      chuva: params.chuva,
      limiarAlertaMm: params.limiarAlertaMm,
      tempMin: params.tempMin,
      tempMax: params.tempMax,
    });
    return apiCall<ClimaHistoricoResponse>(`/clima/historico${qs}`);
  },

  resumo: async (
    params: ClimaResumoParams = {}
  ): Promise<ApiResponse<ClimaResumoResponse>> => {
    const qs = buildClimaQuery({
      cidade: params.cidade ?? 'recife',
      dataInicio: params.dataInicio,
      dataFim: params.dataFim,
      limiarAlertaMm: params.limiarAlertaMm,
    });
    return apiCall<ClimaResumoResponse>(`/clima/resumo${qs}`);
  },

  correlacao: async (
    params: ClimaCorrelacaoParams = {}
  ): Promise<ApiResponse<ClimaCorrelacaoResponse>> => {
    const qs = buildClimaQuery({
      cidade: params.cidade ?? 'recife',
      dataInicio: params.dataInicio,
      dataFim: params.dataFim,
      bairro: params.bairro,
      tipoDenuncia: params.tipoDenuncia,
      limiarAlertaMm: params.limiarAlertaMm ?? 20,
      chuva: params.chuva && params.chuva !== 'todos' ? params.chuva : undefined,
    });
    return apiCall<ClimaCorrelacaoResponse>(`/clima/correlacao${qs}`);
  },

  perguntar: async (pergunta: string): Promise<ApiResponse<ClimaPerguntaResponse>> => {
    return apiCall<ClimaPerguntaResponse>('/clima/perguntar', {
      method: 'POST',
      body: JSON.stringify({ pergunta }),
    });
  },
};

export function formatUltimaCargaRecife(isoDate?: string | null): string {
  if (!isoDate) return 'Sem carga registrada';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Recife',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function formatDataIsoParaCurta(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function formatDataIsoParaBr(isoDate?: string | null): string {
  if (!isoDate) return '-';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatNumeroBr(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function classificarPearson(r: number | null | undefined): {
  label: string;
  tone: 'positive' | 'negative' | 'neutral';
} {
  if (r === null || r === undefined || Number.isNaN(r)) {
    return { label: 'Amostra insuficiente', tone: 'neutral' };
  }
  const abs = Math.abs(r);
  const direcao = r > 0 ? 'positiva' : r < 0 ? 'negativa' : 'nula';
  if (abs >= 0.7) {
    return { label: `Correlação ${direcao} forte`, tone: r > 0 ? 'positive' : 'negative' };
  }
  if (abs >= 0.4) {
    return { label: `Correlação ${direcao} moderada`, tone: r > 0 ? 'positive' : 'negative' };
  }
  if (abs >= 0.2) {
    return { label: `Correlação ${direcao} fraca`, tone: 'neutral' };
  }
  return { label: 'Correlação desprezível', tone: 'neutral' };
}

export function formatCelulaResultado(valor: unknown): string {
  if (valor === null || valor === undefined) return '—';
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (typeof valor === 'number') {
    return Number.isInteger(valor)
      ? new Intl.NumberFormat('pt-BR').format(valor)
      : formatNumeroBr(valor, 2);
  }
  if (typeof valor === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      return formatDataIsoParaBr(valor);
    }
    return valor;
  }
  try {
    return JSON.stringify(valor);
  } catch {
    return String(valor);
  }
}
