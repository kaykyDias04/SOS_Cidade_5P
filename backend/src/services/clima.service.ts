import { ClimaRepository, ClimaRegistroDb } from '../repositories/clima.repository';
import { redisGet, redisSet } from '../lib/redis';
import {
  arredondar,
  calcularCorrelacaoPearson,
  ehDenunciaSensivelClima,
  formatarDataUtcIso,
  normalizarDataOcorrencia,
} from './clima-analytics';
import {
  AiUnavailableError,
  ClimaAssistenteService,
  ClimaValidationError,
  FetchLike,
} from './clima-assistente.service';
import { SqlInseguroError } from './clima-sql';

const FONTE_CLIMA = 'Open-Meteo Archive → NeonDB (clima_historico)';
const CACHE_TTL_SEGUNDOS = 300;

export type FiltroChuva = 'todos' | 'chuvosos' | 'secos' | 'alerta';

export interface HistoricoParams {
  dataInicio?: string;
  dataFim?: string;
  cidade?: string;
  chuva?: string;
  limiarAlertaMm?: number;
  tempMin?: number;
  tempMax?: number;
}

export interface ResumoParams {
  dataInicio?: string;
  dataFim?: string;
  cidade?: string;
  limiarAlertaMm?: number;
}

export interface CorrelacaoParams {
  dataInicio?: string;
  dataFim?: string;
  cidade?: string;
  bairro?: string;
  tipoDenuncia?: string;
  limiarAlertaMm?: number;
  chuva?: string;
}

export interface ClimaRegistroDto {
  data: string;
  cidade: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  tempMediaC: number | null;
  precipitacaoMm: number | null;
  ventoMaxKmh: number | null;
  dataExtracao: string | null;
}

function parseDataIso(valor: string | undefined, nomeCampo: string): Date | undefined {
  if (!valor) return undefined;
  const trimmed = valor.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new ClimaValidationError(`Parâmetro "${nomeCampo}" deve estar no formato YYYY-MM-DD.`);
  }
  const [ano, mes, dia] = trimmed.split('-').map(Number);
  const date = new Date(Date.UTC(ano, mes - 1, dia));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== ano ||
    date.getUTCMonth() !== mes - 1 ||
    date.getUTCDate() !== dia
  ) {
    throw new ClimaValidationError(`Parâmetro "${nomeCampo}" contém uma data inválida.`);
  }
  return date;
}

function parseFiltroChuva(valor: string | undefined): FiltroChuva {
  if (!valor) return 'todos';
  const norm = valor.trim().toLowerCase();
  if (norm === 'todos' || norm === 'chuvosos' || norm === 'secos' || norm === 'alerta') {
    return norm;
  }
  throw new ClimaValidationError('Parâmetro "chuva" inválido. Use: todos, chuvosos, secos ou alerta.');
}

function parseLimiarAlerta(valor: number | undefined): number {
  if (valor === undefined) return 20;
  if (!Number.isFinite(valor) || valor < 0) {
    throw new ClimaValidationError('Parâmetro "limiarAlertaMm" deve ser um número >= 0.');
  }
  return valor;
}

function mapRegistroParaDto(r: ClimaRegistroDb): ClimaRegistroDto {
  const dataObj = r.data instanceof Date ? r.data : new Date(r.data);
  const extObj = r.dataExtracao
    ? r.dataExtracao instanceof Date
      ? r.dataExtracao
      : new Date(r.dataExtracao)
    : null;

  return {
    data: formatarDataUtcIso(dataObj),
    cidade: r.cidade,
    tempMaxC: r.tempMaxC ?? null,
    tempMinC: r.tempMinC ?? null,
    tempMediaC: r.tempMediaC ?? null,
    precipitacaoMm: r.precipitacaoMm ?? null,
    ventoMaxKmh: r.ventoMaxKmh ?? null,
    dataExtracao: extObj && !Number.isNaN(extObj.getTime()) ? extObj.toISOString() : null,
  };
}

function filtrarPorChuva(registros: ClimaRegistroDto[], chuva: FiltroChuva, limiarAlertaMm: number): ClimaRegistroDto[] {
  if (chuva === 'todos') return registros;
  if (chuva === 'chuvosos') return registros.filter((r) => r.precipitacaoMm !== null && r.precipitacaoMm > 0);
  if (chuva === 'secos') return registros.filter((r) => r.precipitacaoMm !== null && r.precipitacaoMm === 0);
  return registros.filter((r) => r.precipitacaoMm !== null && r.precipitacaoMm >= limiarAlertaMm);
}

function obterUltimaCarga(registros: ClimaRegistroDto[]): string | null {
  let maxIso: string | null = null;
  for (const r of registros) {
    if (r.dataExtracao && (!maxIso || r.dataExtracao > maxIso)) {
      maxIso = r.dataExtracao;
    }
  }
  return maxIso;
}

function mediaNumerica(valores: Array<number | null | undefined>, casas = 2): number | null {
  const validos = valores.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (validos.length === 0) return null;
  return arredondar(validos.reduce((a, b) => a + b, 0) / validos.length, casas);
}

function maximoNumerico(valores: Array<number | null | undefined>, casas = 2): number | null {
  const validos = valores.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (validos.length === 0) return null;
  return arredondar(Math.max(...validos), casas);
}

function minimoNumerico(valores: Array<number | null | undefined>, casas = 2): number | null {
  const validos = valores.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (validos.length === 0) return null;
  return arredondar(Math.min(...validos), casas);
}

export class ClimaService {
  private readonly repository: ClimaRepository;
  private readonly assistenteService: ClimaAssistenteService;

  constructor(repository = new ClimaRepository(), fetchImpl?: FetchLike) {
    this.repository = repository;
    this.assistenteService = new ClimaAssistenteService(repository, fetchImpl);
  }

  async getHistorico(params: HistoricoParams) {
    const cidade = (params.cidade || 'recife').trim().toLowerCase() || 'recife';
    const dataInicioDate = parseDataIso(params.dataInicio, 'dataInicio');
    const dataFimDate = parseDataIso(params.dataFim, 'dataFim');
    if (dataInicioDate && dataFimDate && dataInicioDate > dataFimDate) {
      throw new ClimaValidationError('Parâmetro "dataInicio" não pode ser maior que "dataFim".');
    }

    const chuva = parseFiltroChuva(params.chuva);
    const limiarAlertaMm = parseLimiarAlerta(params.limiarAlertaMm);

    if (params.tempMin !== undefined && !Number.isFinite(params.tempMin)) {
      throw new ClimaValidationError('Parâmetro "tempMin" inválido.');
    }
    if (params.tempMax !== undefined && !Number.isFinite(params.tempMax)) {
      throw new ClimaValidationError('Parâmetro "tempMax" inválido.');
    }

    const cacheKey = `clima:historico:${cidade}:${params.dataInicio ?? ''}:${params.dataFim ?? ''}:${chuva}:${limiarAlertaMm}:${params.tempMin ?? ''}:${params.tempMax ?? ''}`;
    const cached = await redisGet(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {
        // segue para consulta ao banco
      }
    }

    const brutos = await this.repository.findClimaHistorico({
      cidade,
      dataInicio: dataInicioDate,
      dataFim: dataFimDate,
    });

    const todosDtos = brutos.map(mapRegistroParaDto);
    const ultimaCarga = obterUltimaCarga(todosDtos);

    let filtrados = filtrarPorChuva(todosDtos, chuva, limiarAlertaMm);
    if (params.tempMin !== undefined) {
      filtrados = filtrados.filter((r) => r.tempMediaC !== null && r.tempMediaC >= params.tempMin!);
    }
    if (params.tempMax !== undefined) {
      filtrados = filtrados.filter((r) => r.tempMediaC !== null && r.tempMediaC <= params.tempMax!);
    }

    const result = {
      empty: filtrados.length === 0,
      meta: {
        cidade,
        totalRegistros: filtrados.length,
        dataInicio: filtrados.length > 0 ? filtrados[0].data : (params.dataInicio ?? null),
        dataFim: filtrados.length > 0 ? filtrados[filtrados.length - 1].data : (params.dataFim ?? null),
        ultimaCarga,
        fonte: FONTE_CLIMA,
      },
      dados: filtrados,
    };

    await redisSet(cacheKey, JSON.stringify(result), CACHE_TTL_SEGUNDOS);
    return result;
  }

  async getResumo(params: ResumoParams) {
    const cidade = (params.cidade || 'recife').trim().toLowerCase() || 'recife';
    const dataInicioDate = parseDataIso(params.dataInicio, 'dataInicio');
    const dataFimDate = parseDataIso(params.dataFim, 'dataFim');
    if (dataInicioDate && dataFimDate && dataInicioDate > dataFimDate) {
      throw new ClimaValidationError('Parâmetro "dataInicio" não pode ser maior que "dataFim".');
    }
    const limiarAlertaMm = parseLimiarAlerta(params.limiarAlertaMm);

    const cacheKey = `clima:resumo:${cidade}:${params.dataInicio ?? ''}:${params.dataFim ?? ''}:${limiarAlertaMm}`;
    const cached = await redisGet(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {
        // ignora cache corrompido
      }
    }

    const brutos = await this.repository.findClimaHistorico({
      cidade,
      dataInicio: dataInicioDate,
      dataFim: dataFimDate,
    });
    const registros = brutos.map(mapRegistroParaDto);

    if (registros.length === 0) {
      const emptyResult = {
        empty: true,
        meta: {
          cidade,
          totalDias: 0,
          dataInicio: params.dataInicio ?? null,
          dataFim: params.dataFim ?? null,
          ultimaCarga: null,
          fonte: FONTE_CLIMA,
        },
        kpis: {
          precipitacaoTotalMm: null,
          precipitacaoMediaDiaMm: null,
          precipitacaoMaxDiaMm: null,
          diasChuvosos: 0,
          diasAlertaChuva: 0,
          tempMediaC: null,
          tempMaxAbsolutaC: null,
          tempMinAbsolutaC: null,
          ventoMaxKmh: null,
          ultimoRegistro: null,
        },
      };
      await redisSet(cacheKey, JSON.stringify(emptyResult), CACHE_TTL_SEGUNDOS);
      return emptyResult;
    }

    const precips = registros
      .map((r) => r.precipitacaoMm)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const precipitacaoTotalMm = precips.length > 0 ? arredondar(precips.reduce((a, b) => a + b, 0), 2) : null;
    const diasChuvosos = precips.filter((v) => v > 0).length;
    const diasAlertaChuva = precips.filter((v) => v >= limiarAlertaMm).length;
    const ultimo = registros[registros.length - 1];

    const result = {
      empty: false,
      meta: {
        cidade,
        totalDias: registros.length,
        dataInicio: registros[0].data,
        dataFim: ultimo.data,
        ultimaCarga: obterUltimaCarga(registros),
        fonte: FONTE_CLIMA,
      },
      kpis: {
        precipitacaoTotalMm,
        precipitacaoMediaDiaMm: mediaNumerica(precips, 2),
        precipitacaoMaxDiaMm: maximoNumerico(precips, 2),
        diasChuvosos,
        diasAlertaChuva,
        tempMediaC: mediaNumerica(registros.map((r) => r.tempMediaC), 2),
        tempMaxAbsolutaC: maximoNumerico(registros.map((r) => r.tempMaxC), 2),
        tempMinAbsolutaC: minimoNumerico(registros.map((r) => r.tempMinC), 2),
        ventoMaxKmh: maximoNumerico(registros.map((r) => r.ventoMaxKmh), 2),
        ultimoRegistro: {
          data: ultimo.data,
          tempMediaC: ultimo.tempMediaC,
          precipitacaoMm: ultimo.precipitacaoMm,
          ventoMaxKmh: ultimo.ventoMaxKmh,
        },
      },
    };

    await redisSet(cacheKey, JSON.stringify(result), CACHE_TTL_SEGUNDOS);
    return result;
  }

  async getCorrelacao(params: CorrelacaoParams) {
    const cidade = (params.cidade || 'recife').trim().toLowerCase() || 'recife';
    const dataInicioDate = parseDataIso(params.dataInicio, 'dataInicio');
    const dataFimDate = parseDataIso(params.dataFim, 'dataFim');
    if (dataInicioDate && dataFimDate && dataInicioDate > dataFimDate) {
      throw new ClimaValidationError('Parâmetro "dataInicio" não pode ser maior que "dataFim".');
    }

    const chuva = parseFiltroChuva(params.chuva);
    const limiarAlertaMm = parseLimiarAlerta(params.limiarAlertaMm);
    const bairroFiltro = params.bairro?.trim();
    const tipoFiltro = params.tipoDenuncia?.trim();
    const aplicarBairro = bairroFiltro && bairroFiltro.toLowerCase() !== 'todos' ? bairroFiltro.toLowerCase() : null;
    const aplicarTipo = tipoFiltro && tipoFiltro.toLowerCase() !== 'todos' && tipoFiltro.toLowerCase() !== 'todas'
      ? tipoFiltro.toLowerCase()
      : null;

    const cacheKey = `clima:correlacao:${cidade}:${params.dataInicio ?? ''}:${params.dataFim ?? ''}:${chuva}:${limiarAlertaMm}:${aplicarBairro ?? ''}:${aplicarTipo ?? ''}`;
    const cached = await redisGet(cacheKey);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {
        // ignora cache corrompido
      }
    }

    const [climaBruto, denunciasBrutas] = await Promise.all([
      this.repository.findClimaHistorico({
        cidade,
        dataInicio: dataInicioDate,
        dataFim: dataFimDate,
      }),
      this.repository.findDenunciasAnaliticas(),
    ]);

    const todosClima = climaBruto.map(mapRegistroParaDto);
    const climaFiltrado = filtrarPorChuva(todosClima, chuva, limiarAlertaMm);

    const bairrosDisponiveis = Array.from(
      new Set(denunciasBrutas.map((d) => d.bairroOcorrencia?.trim()).filter((v): v is string => Boolean(v)))
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

    const tiposDisponiveis = Array.from(
      new Set(denunciasBrutas.map((d) => d.tipoDenuncia?.trim()).filter((v): v is string => Boolean(v)))
    ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

    if (climaFiltrado.length === 0) {
      const emptyResult = {
        empty: true,
        meta: {
          cidade,
          dataInicio: params.dataInicio ?? null,
          dataFim: params.dataFim ?? null,
          ultimaCarga: obterUltimaCarga(todosClima),
          totalDiasClima: 0,
          totalDenunciasPeriodo: 0,
          limiarAlertaMm,
          bairrosDisponiveis,
          tiposDisponiveis,
        },
        resumo: {
          precipitacaoTotalMm: null,
          diasAlertaChuva: 0,
          tempMediaC: null,
          tempMaxAbsolutaC: null,
          ventoMaxKmh: null,
          mediaDenunciasDiaChuvoso: null,
          mediaDenunciasDiaSeco: null,
          variacaoPercentualChuva: null,
          correlacaoPearsonChuvaDenuncias: null,
          denunciasSensiveisClima: 0,
          percentualSensiveisClima: 0,
        },
        serieDiaria: [],
        topTiposEmChuva: [],
        topBairrosEmChuva: [],
      };
      await redisSet(cacheKey, JSON.stringify(emptyResult), CACHE_TTL_SEGUNDOS);
      return emptyResult;
    }

    const climaPorData = new Map<string, ClimaRegistroDto>();
    for (const c of climaFiltrado) {
      climaPorData.set(c.data, c);
    }

    const denunciasPorData = new Map<string, number>();
    const tiposMap = new Map<string, { total: number; emDiasChuvosos: number; emDiasSecos: number }>();
    const bairrosMap = new Map<string, { total: number; emDiasChuvosos: number; emDiasSecos: number }>();

    let totalDenunciasPeriodo = 0;
    let denunciasSensiveisClima = 0;

    for (const d of denunciasBrutas) {
      const dataNorm = normalizarDataOcorrencia(d.dataOcorrencia, d.createdAt);
      const climaDia = climaPorData.get(dataNorm);
      if (!climaDia) continue;

      if (aplicarBairro && d.bairroOcorrencia.trim().toLowerCase() !== aplicarBairro) continue;
      if (aplicarTipo && d.tipoDenuncia.trim().toLowerCase() !== aplicarTipo) continue;

      totalDenunciasPeriodo += 1;
      denunciasPorData.set(dataNorm, (denunciasPorData.get(dataNorm) ?? 0) + 1);

      if (ehDenunciaSensivelClima(d.tipoDenuncia)) {
        denunciasSensiveisClima += 1;
      }

      const choveu = climaDia.precipitacaoMm !== null && climaDia.precipitacaoMm > 0;
      const seco = climaDia.precipitacaoMm !== null && climaDia.precipitacaoMm === 0;

      const tipo = d.tipoDenuncia.trim() || 'Outro';
      const tipoAgg = tiposMap.get(tipo) ?? { total: 0, emDiasChuvosos: 0, emDiasSecos: 0 };
      tipoAgg.total += 1;
      if (choveu) tipoAgg.emDiasChuvosos += 1;
      if (seco) tipoAgg.emDiasSecos += 1;
      tiposMap.set(tipo, tipoAgg);

      const bairro = d.bairroOcorrencia.trim() || 'Não informado';
      const bairroAgg = bairrosMap.get(bairro) ?? { total: 0, emDiasChuvosos: 0, emDiasSecos: 0 };
      bairroAgg.total += 1;
      if (choveu) bairroAgg.emDiasChuvosos += 1;
      if (seco) bairroAgg.emDiasSecos += 1;
      bairrosMap.set(bairro, bairroAgg);
    }

    const serieDiaria = climaFiltrado.map((c) => ({
      data: c.data,
      tempMaxC: c.tempMaxC,
      tempMinC: c.tempMinC,
      tempMediaC: c.tempMediaC,
      precipitacaoMm: c.precipitacaoMm,
      ventoMaxKmh: c.ventoMaxKmh,
      totalDenuncias: denunciasPorData.get(c.data) ?? 0,
      alertaChuva: c.precipitacaoMm !== null && c.precipitacaoMm >= limiarAlertaMm,
    }));

    const diasChuvososSerie = serieDiaria.filter((s) => s.precipitacaoMm !== null && s.precipitacaoMm > 0);
    const diasSecosSerie = serieDiaria.filter((s) => s.precipitacaoMm !== null && s.precipitacaoMm === 0);

    const mediaDenunciasDiaChuvoso =
      diasChuvososSerie.length > 0
        ? arredondar(
            diasChuvososSerie.reduce((acc, s) => acc + s.totalDenuncias, 0) / diasChuvososSerie.length,
            2
          )
        : null;

    const mediaDenunciasDiaSeco =
      diasSecosSerie.length > 0
        ? arredondar(
            diasSecosSerie.reduce((acc, s) => acc + s.totalDenuncias, 0) / diasSecosSerie.length,
            2
          )
        : null;

    const variacaoPercentualChuva =
      mediaDenunciasDiaChuvoso !== null && mediaDenunciasDiaSeco !== null && mediaDenunciasDiaSeco > 0
        ? arredondar(((mediaDenunciasDiaChuvoso - mediaDenunciasDiaSeco) / mediaDenunciasDiaSeco) * 100, 1)
        : null;

    const paresPearson = serieDiaria.filter((s) => s.precipitacaoMm !== null);
    const correlacaoPearsonChuvaDenuncias = calcularCorrelacaoPearson(
      paresPearson.map((s) => s.precipitacaoMm as number),
      paresPearson.map((s) => s.totalDenuncias)
    );

    const precips = climaFiltrado
      .map((c) => c.precipitacaoMm)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const topTiposEmChuva = Array.from(tiposMap.entries())
      .map(([tipo, stats]) => ({ tipo, ...stats }))
      .sort((a, b) => b.emDiasChuvosos - a.emDiasChuvosos || b.total - a.total)
      .slice(0, 10);

    const topBairrosEmChuva = Array.from(bairrosMap.entries())
      .map(([bairro, stats]) => ({ bairro, ...stats }))
      .sort((a, b) => b.emDiasChuvosos - a.emDiasChuvosos || b.total - a.total)
      .slice(0, 10);

    const result = {
      empty: false,
      meta: {
        cidade,
        dataInicio: climaFiltrado[0].data,
        dataFim: climaFiltrado[climaFiltrado.length - 1].data,
        ultimaCarga: obterUltimaCarga(todosClima),
        totalDiasClima: climaFiltrado.length,
        totalDenunciasPeriodo,
        limiarAlertaMm,
        bairrosDisponiveis,
        tiposDisponiveis,
      },
      resumo: {
        precipitacaoTotalMm: precips.length > 0 ? arredondar(precips.reduce((a, b) => a + b, 0), 2) : null,
        diasAlertaChuva: precips.filter((v) => v >= limiarAlertaMm).length,
        tempMediaC: mediaNumerica(climaFiltrado.map((c) => c.tempMediaC), 2),
        tempMaxAbsolutaC: maximoNumerico(climaFiltrado.map((c) => c.tempMaxC), 2),
        ventoMaxKmh: maximoNumerico(climaFiltrado.map((c) => c.ventoMaxKmh), 2),
        mediaDenunciasDiaChuvoso,
        mediaDenunciasDiaSeco,
        variacaoPercentualChuva,
        correlacaoPearsonChuvaDenuncias,
        denunciasSensiveisClima,
        percentualSensiveisClima:
          totalDenunciasPeriodo > 0 ? arredondar((denunciasSensiveisClima / totalDenunciasPeriodo) * 100, 1) : 0,
      },
      serieDiaria,
      topTiposEmChuva,
      topBairrosEmChuva,
    };

    await redisSet(cacheKey, JSON.stringify(result), CACHE_TTL_SEGUNDOS);
    return result;
  }

  async perguntar(perguntaBruta: unknown) {
    return this.assistenteService.perguntar(perguntaBruta);
  }
}

export { AiUnavailableError, ClimaAssistenteService, ClimaValidationError, FetchLike, SqlInseguroError };
