'use client';

import {
  Activity,
  AlertTriangle,
  CloudRain,
  ShieldAlert,
  Thermometer,
  TrendingDown,
  TrendingUp,
  Wind,
} from 'lucide-react';
import {
  classificarPearson,
  formatNumeroBr,
  type ClimaCorrelacaoResponse,
} from '@/src/services/clima';

interface KpisClimaticosProps {
  resumo: ClimaCorrelacaoResponse['resumo'];
  totalDenunciasPeriodo: number;
  limiarAlerta: number;
}

export function KpisClimaticos({
  resumo,
  totalDenunciasPeriodo,
  limiarAlerta,
}: KpisClimaticosProps) {
  const pearsonInfo = classificarPearson(resumo.correlacaoPearsonChuvaDenuncias);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
      {/* KPI 1: Precipitação Acumulada */}
      <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm flex flex-col justify-between hover:border-sky-200 transition-colors">
        <div className="flex justify-between items-start gap-2 mb-2">
          <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
            Precipitação Acumulada
          </p>
          <div className="p-1.5 bg-sky-50 text-sky-700 rounded-md">
            <CloudRain className="w-4 h-4" />
          </div>
        </div>
        <div>
          <h3 className="text-2xl font-bold text-slate-800">
            {formatNumeroBr(resumo.precipitacaoTotalMm, 1)}
            {resumo.precipitacaoTotalMm !== null && (
              <>
                {' '}
                <span className="text-sm font-semibold text-stone-500">mm</span>
              </>
            )}
          </h3>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs">
            <span
              className={`inline-flex items-center gap-1 font-semibold px-1.5 py-0.5 rounded ${
                resumo.diasAlertaChuva > 0
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <AlertTriangle className="w-3 h-3" />
              {resumo.diasAlertaChuva}{' '}
              {resumo.diasAlertaChuva === 1 ? 'dia' : 'dias'} de alerta
            </span>
            <span className="text-stone-400 text-[11px]">(≥ {limiarAlerta} mm)</span>
          </div>
        </div>
      </div>

      {/* KPI 2: Temperatura e Vento */}
      <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm flex flex-col justify-between hover:border-amber-200 transition-colors">
        <div className="flex justify-between items-start gap-2 mb-2">
          <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
            Temperatura &amp; Vento
          </p>
          <div className="p-1.5 bg-amber-50 text-amber-600 rounded-md">
            <Thermometer className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="flex items-baseline gap-2">
            <h3 className="text-2xl font-bold text-slate-800">
              {resumo.tempMediaC !== null ? `${formatNumeroBr(resumo.tempMediaC, 1)} °C` : '—'}
            </h3>
            <span className="text-xs text-stone-500">
              máx.{' '}
              <strong className="text-orange-600">
                {resumo.tempMaxAbsolutaC !== null
                  ? `${formatNumeroBr(resumo.tempMaxAbsolutaC, 1)} °C`
                  : '—'}
              </strong>
            </span>
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-stone-600">
            <Wind className="w-3.5 h-3.5 text-sky-600" />
            Vento máximo:{' '}
            <strong className="text-slate-800">
              {resumo.ventoMaxKmh !== null ? `${formatNumeroBr(resumo.ventoMaxKmh, 1)} km/h` : '—'}
            </strong>
          </p>
        </div>
      </div>

      {/* KPI 3: Impacto da Chuva nas Denúncias */}
      <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm flex flex-col justify-between hover:border-indigo-200 transition-colors">
        <div className="flex justify-between items-start gap-2 mb-2">
          <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
            Impacto da Chuva
          </p>
          <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-md">
            <Activity className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="text-2xl font-bold text-slate-800">
              {formatNumeroBr(resumo.mediaDenunciasDiaChuvoso, 2)}
              {resumo.mediaDenunciasDiaChuvoso !== null && (
                <span className="text-xs font-medium text-stone-500">/dia chuvoso</span>
              )}
            </h3>
            {resumo.variacaoPercentualChuva !== null && (
              <span
                className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                  resumo.variacaoPercentualChuva > 0
                    ? 'text-rose-600'
                    : resumo.variacaoPercentualChuva < 0
                      ? 'text-emerald-600'
                      : 'text-stone-500'
                }`}
              >
                {resumo.variacaoPercentualChuva >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" />
                )}
                {resumo.variacaoPercentualChuva > 0 ? '+' : ''}
                {formatNumeroBr(resumo.variacaoPercentualChuva, 1)}%
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-stone-500">
            Dia seco:{' '}
            <strong className="text-slate-700">
              {resumo.mediaDenunciasDiaSeco !== null
                ? `${formatNumeroBr(resumo.mediaDenunciasDiaSeco, 2)}/dia`
                : '—'}
            </strong>{' '}
            · Pearson{' '}
            <strong className="text-slate-700">
              r = {formatNumeroBr(resumo.correlacaoPearsonChuvaDenuncias, 2)}
            </strong>{' '}
            <span className="text-[11px] text-stone-400">({pearsonInfo.label})</span>
          </p>
        </div>
      </div>

      {/* KPI 4: Ocorrências Sensíveis ao Clima */}
      <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm flex flex-col justify-between hover:border-rose-200 transition-colors">
        <div className="flex justify-between items-start gap-2 mb-2">
          <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
            Sensíveis ao Clima
          </p>
          <div className="p-1.5 bg-rose-50 text-rose-600 rounded-md">
            <ShieldAlert className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-2xl font-bold text-slate-800">{resumo.denunciasSensiveisClima}</h3>
            <span className="text-sm font-bold text-rose-600">
              {formatNumeroBr(resumo.percentualSensiveisClima, 1)}%
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-stone-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-rose-500 transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, resumo.percentualSensiveisClima))}%`,
              }}
            />
          </div>
          <p className="mt-1 text-[11px] text-stone-500">
            do total de {totalDenunciasPeriodo} denúncias no período
          </p>
        </div>
      </div>
    </div>
  );
}
