'use client';

import { Filter, RefreshCw, RotateCcw } from 'lucide-react';
import { type CondicaoChuva } from '@/src/services/clima';
import { Button } from '@/src/components/ui/button';

export interface FiltrosClima {
  dataInicio: string;
  dataFim: string;
  chuva: CondicaoChuva;
  bairro: string;
  tipoDenuncia: string;
}

export const FILTROS_INICIAIS: FiltrosClima = {
  dataInicio: '',
  dataFim: '',
  chuva: 'todos',
  bairro: '',
  tipoDenuncia: '',
};

interface FiltrosClimaticosProps {
  filtros: FiltrosClima;
  onChangeFiltros: (updater: (prev: FiltrosClima) => FiltrosClima) => void;
  bairrosDisponiveis: string[];
  tiposDisponiveis: string[];
  limiarAlerta: number;
  carregando: boolean;
  atualizando: boolean;
  temFiltrosAtivos: boolean;
  onAtualizar: () => void;
  onLimparFiltros: () => void;
}

export function FiltrosClimaticos({
  filtros,
  onChangeFiltros,
  bairrosDisponiveis,
  tiposDisponiveis,
  limiarAlerta,
  carregando,
  atualizando,
  temFiltrosAtivos,
  onAtualizar,
  onLimparFiltros,
}: FiltrosClimaticosProps) {
  return (
    <div className="bg-white border border-stone-200 rounded-xl p-3 shadow-sm">
      <div className="flex flex-wrap items-end gap-2.5">
        <div className="flex items-center gap-1.5 text-stone-500 pr-2 py-1.5 border-r border-stone-100 self-center">
          <Filter className="w-3.5 h-3.5" />
          <span className="text-xs font-semibold hidden sm:inline">Filtros</span>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
            Data início
          </span>
          <input
            type="date"
            value={filtros.dataInicio}
            onChange={(e) =>
              onChangeFiltros((prev) => ({ ...prev, dataInicio: e.target.value }))
            }
            className="bg-stone-50 border border-stone-200 text-stone-700 text-xs rounded-md focus:ring-sky-500 focus:border-sky-500 py-1.5 px-2 outline-none"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
            Data fim
          </span>
          <input
            type="date"
            value={filtros.dataFim}
            onChange={(e) => onChangeFiltros((prev) => ({ ...prev, dataFim: e.target.value }))}
            className="bg-stone-50 border border-stone-200 text-stone-700 text-xs rounded-md focus:ring-sky-500 focus:border-sky-500 py-1.5 px-2 outline-none"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
            Condição de chuva
          </span>
          <select
            value={filtros.chuva}
            onChange={(e) =>
              onChangeFiltros((prev) => ({
                ...prev,
                chuva: e.target.value as CondicaoChuva,
              }))
            }
            className="bg-stone-50 border border-stone-200 text-stone-700 text-xs rounded-md focus:ring-sky-500 focus:border-sky-500 py-1.5 px-2 outline-none cursor-pointer"
          >
            <option value="todos">Todos os dias</option>
            <option value="chuvosos">Dias chuvosos (&gt; 0 mm)</option>
            <option value="alerta">Dias de alerta (≥ {limiarAlerta} mm)</option>
            <option value="secos">Dias secos (0 mm)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
            Bairro
          </span>
          <select
            value={filtros.bairro}
            onChange={(e) => onChangeFiltros((prev) => ({ ...prev, bairro: e.target.value }))}
            className="bg-stone-50 border border-stone-200 text-stone-700 text-xs rounded-md focus:ring-sky-500 focus:border-sky-500 py-1.5 px-2 outline-none cursor-pointer max-w-[175px]"
          >
            <option value="">Todos os bairros</option>
            {bairrosDisponiveis.map((bairro) => (
              <option key={bairro} value={bairro}>
                {bairro}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
            Tipo de denúncia
          </span>
          <select
            value={filtros.tipoDenuncia}
            onChange={(e) =>
              onChangeFiltros((prev) => ({ ...prev, tipoDenuncia: e.target.value }))
            }
            className="bg-stone-50 border border-stone-200 text-stone-700 text-xs rounded-md focus:ring-sky-500 focus:border-sky-500 py-1.5 px-2 outline-none cursor-pointer max-w-[200px]"
          >
            <option value="">Todos os tipos</option>
            {tiposDisponiveis.map((tipo) => (
              <option key={tipo} value={tipo}>
                {tipo}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-2 ml-auto pt-2 sm:pt-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onAtualizar}
            disabled={carregando || atualizando}
            className="h-8 text-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${atualizando ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>

          {temFiltrosAtivos && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onLimparFiltros}
              className="h-8 text-xs text-stone-600 hover:text-slate-900 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpar filtros
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
