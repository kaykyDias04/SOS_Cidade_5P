'use client';

import { BarChart3, Clock, Database, Sparkles } from 'lucide-react';
import {
  formatDataIsoParaBr,
  formatUltimaCargaRecife,
  type ClimaCorrelacaoResponse,
} from '@/src/services/clima';
import { Badge } from '@/src/components/ui/badge';

export type AbaAtiva = 'painel' | 'assistente';

interface CabecalhoClimaticoProps {
  abaAtiva: AbaAtiva;
  onChangeAba: (aba: AbaAtiva) => void;
  totalInteracoesAssistente: number;
  dados: ClimaCorrelacaoResponse | null;
}

export function CabecalhoClimatico({
  abaAtiva,
  onChangeAba,
  totalInteracoesAssistente,
  dados,
}: CabecalhoClimaticoProps) {
  return (
    <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
              Inteligência Climática
            </h1>
            <Badge
              variant="secondary"
              className="bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-medium"
            >
              <Database className="w-3 h-3 text-sky-700" />
              Open-Meteo Archive → Pipeline ETL → NeonDB → S.O.S Cidade
            </Badge>
          </div>
          <p className="text-sm text-slate-500">
            Correlação entre histórico meteorológico do Recife e ocorrências urbanas registradas
            no portal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200">
            <Clock className="w-3.5 h-3.5 text-sky-700 shrink-0" />
            <span className="text-stone-500">Última carga (Recife):</span>
            <span className="font-semibold text-slate-800">
              {formatUltimaCargaRecife(dados?.meta.ultimaCarga)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
        <div
          role="tablist"
          aria-label="Seções de Inteligência Climática"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-100 border border-stone-200"
        >
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === 'painel'}
            onClick={() => onChangeAba('painel')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              abaAtiva === 'painel'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-stone-600 hover:text-slate-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Painel Analítico
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={abaAtiva === 'assistente'}
            onClick={() => onChangeAba('assistente')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              abaAtiva === 'assistente'
                ? 'bg-white text-sky-700 shadow-xs'
                : 'text-stone-600 hover:text-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Perguntar aos Dados
            {totalInteracoesAssistente > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-sky-100 text-sky-800 text-[10px]">
                {totalInteracoesAssistente}
              </span>
            )}
          </button>
        </div>

        {dados && !dados.empty && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
            <span>
              Período:{' '}
              <strong className="text-slate-700">
                {formatDataIsoParaBr(dados.meta.dataInicio)} –{' '}
                {formatDataIsoParaBr(dados.meta.dataFim)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-700">{dados.meta.totalDiasClima}</strong> dias
              climáticos
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-700">{dados.meta.totalDenunciasPeriodo}</strong>{' '}
              denúncias
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
