'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  formatNumeroBr,
  type ClimaRankingBairro,
  type ClimaRankingTipo,
} from '@/src/services/clima';

type RankingItem = ClimaRankingTipo | ClimaRankingBairro;

interface TooltipPayloadEntry<T> {
  payload?: T;
}

function TooltipRanking({
  active,
  payload,
  labelKey,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry<RankingItem>[];
  labelKey: 'tipo' | 'bairro';
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }

  const item = payload[0].payload;
  const titulo =
    labelKey === 'tipo' ? (item as ClimaRankingTipo).tipo : (item as ClimaRankingBairro).bairro;
  const pctChuva = item.total > 0 ? (item.emDiasChuvosos / item.total) * 100 : 0;

  return (
    <div className="bg-white border border-stone-200 shadow-md p-3 rounded-lg text-xs space-y-1 min-w-[185px]">
      <p className="font-bold text-slate-800 border-b border-stone-100 pb-1">{titulo}</p>
      <p className="flex justify-between gap-3">
        <span className="text-stone-500">Total no período:</span>
        <span className="font-semibold text-slate-900">{item.total}</span>
      </p>
      <p className="flex justify-between gap-3">
        <span className="text-sky-700 font-medium">Dias chuvosos:</span>
        <span className="font-semibold text-sky-700">
          {item.emDiasChuvosos} ({formatNumeroBr(pctChuva, 1)}%)
        </span>
      </p>
      <p className="flex justify-between gap-3">
        <span className="text-stone-500">Dias secos:</span>
        <span className="font-semibold text-stone-600">{item.emDiasSecos}</span>
      </p>
    </div>
  );
}

interface RankingCardProps {
  titulo: string;
  subtitulo: string;
  mensagemVazio: string;
  dados: RankingItem[];
  labelKey: 'tipo' | 'bairro';
  yAxisWidth: number;
  stackId: string;
  corChuvosos: string;
}

function RankingCard({
  titulo,
  subtitulo,
  mensagemVazio,
  dados,
  labelKey,
  yAxisWidth,
  stackId,
  corChuvosos,
}: RankingCardProps) {
  return (
    <div className="lg:col-span-6 bg-white border border-stone-200 rounded-xl p-4 shadow-sm flex flex-col space-y-3">
      <div>
        <h2 className="text-xs font-semibold text-stone-500 uppercase tracking-wider">{titulo}</h2>
        <p className="text-xs text-stone-400">{subtitulo}</p>
      </div>

      {dados.length === 0 ? (
        <div className="h-[240px] flex items-center justify-center text-xs text-stone-400">
          {mensagemVazio}
        </div>
      ) : (
        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={dados}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={true}
                vertical={false}
                stroke="#f5f5f4"
              />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 10, fill: '#a8a29e' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey={labelKey}
                width={yAxisWidth}
                tick={{ fontSize: 10, fill: '#57534e', fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<TooltipRanking labelKey={labelKey} />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar
                dataKey="emDiasChuvosos"
                name="Dias chuvosos"
                stackId={stackId}
                fill={corChuvosos}
                maxBarSize={20}
              />
              <Bar
                dataKey="emDiasSecos"
                name="Dias secos"
                stackId={stackId}
                fill="#cbd5e1"
                radius={[0, 4, 4, 0]}
                maxBarSize={20}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

interface RankingsClimaticosProps {
  topTipos: ClimaRankingTipo[];
  topBairros: ClimaRankingBairro[];
}

export function RankingsClimaticos({ topTipos, topBairros }: RankingsClimaticosProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4">
      <RankingCard
        titulo="Top Tipos de Denúncia (Chuva vs. Seco)"
        subtitulo="Comparativo de ocorrências registradas em dias chuvosos vs. secos"
        mensagemVazio="Nenhuma denúncia agrupada por tipo para o recorte atual."
        dados={topTipos}
        labelKey="tipo"
        yAxisWidth={150}
        stackId="a"
        corChuvosos="#0284c7"
      />
      <RankingCard
        titulo="Top Bairros em Dias Chuvosos vs. Secos"
        subtitulo="Bairros com maior volume de denúncias comparando chuva e tempo seco"
        mensagemVazio="Nenhum bairro com ocorrências para o recorte atual."
        dados={topBairros}
        labelKey="bairro"
        yAxisWidth={130}
        stackId="b"
        corChuvosos="#0369a1"
      />
    </div>
  );
}
