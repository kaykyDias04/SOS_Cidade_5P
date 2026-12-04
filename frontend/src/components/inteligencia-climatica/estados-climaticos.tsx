'use client';

import { AlertCircle, CloudOff, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@/src/components/ui/button';

export function EstadoErroClimatico({
  erro,
  onTentarNovamente,
}: {
  erro: string;
  onTentarNovamente: () => void;
}) {
  return (
    <div className="bg-white border border-rose-200 rounded-xl p-8 flex flex-col items-center justify-center text-center space-y-3 shadow-sm">
      <div className="p-3 rounded-full bg-rose-50 text-rose-600">
        <AlertCircle className="w-7 h-7" />
      </div>
      <div className="space-y-1 max-w-md">
        <h2 className="text-base font-semibold text-slate-800">
          Não foi possível carregar os dados climáticos
        </h2>
        <p className="text-xs text-slate-500">{erro}</p>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={onTentarNovamente}
        className="bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Tentar novamente
      </Button>
    </div>
  );
}

export function EstadoVazioClimatico({
  temFiltrosAtivos,
  onRecarregar,
  onLimparFiltros,
}: {
  temFiltrosAtivos: boolean;
  onRecarregar: () => void;
  onLimparFiltros: () => void;
}) {
  return (
    <div className="bg-white border border-stone-200 rounded-xl p-10 flex flex-col items-center justify-center text-center space-y-3 shadow-sm">
      <div className="p-3.5 rounded-full bg-sky-50 text-sky-700">
        <CloudOff className="w-8 h-8" />
      </div>
      <div className="space-y-1.5 max-w-lg">
        <h2 className="text-base font-semibold text-slate-800">
          Nenhum dado climático encontrado no banco NeonDB
        </h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          {temFiltrosAtivos
            ? 'Nenhum registro meteorológico corresponde aos filtros aplicados. Experimente limpar os filtros ou ampliar o período selecionado.'
            : 'A tabela de histórico climático ainda não foi populada. Execute a pipeline ETL (Open-Meteo Archive → NeonDB) para carregar a série histórica do Recife e habilitar os gráficos de correlação.'}
        </p>
      </div>
      {!temFiltrosAtivos && (
        <code className="px-3 py-1.5 rounded-md bg-stone-100 border border-stone-200 text-xs font-mono text-slate-700">
          python ETL/run_etl.py
        </code>
      )}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          onClick={onRecarregar}
          className="bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Verificar novamente
        </Button>
        {temFiltrosAtivos && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onLimparFiltros}
            className="cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Limpar filtros
          </Button>
        )}
      </div>
    </div>
  );
}
