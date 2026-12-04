'use client';

import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle } from 'lucide-react';
import {
  formatDataIsoParaBr,
  formatDataIsoParaCurta,
  formatNumeroBr,
  type ClimaSerieDiariaItem,
} from '@/src/services/clima';

interface TooltipPayloadEntry<T> {
  payload?: T;
}

function TooltipPrecipitacaoDenuncias({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry<ClimaSerieDiariaItem>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }

  const item = payload[0].payload;
  return (
    <div className="bg-white border border-stone-200 shadow-md p-3 rounded-lg text-xs space-y-1.5 min-w-[190px]">
      <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-1">
        <span className="font-bold text-slate-800">{formatDataIsoParaBr(item.data)}</span>
        {item.alertaChuva && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold text-[10px]">
            <AlertTriangle className="w-2.5 h-2.5" />
            Alerta
          </span>
        )}
      </div>
      <div className="space-y-1">
        <p className="flex justify-between gap-3">
          <span className="text-stone-500">Precipitação:</span>
          <span className={`font-semibold ${item.alertaChuva ? 'text-rose-600' : 'text-sky-700'}`}>
            {item.precipitacaoMm !== null ? `${formatNumeroBr(item.precipitacaoMm, 1)} mm` : '—'}
          </span>
        </p>
        <p className="flex justify-between gap-3">
          <span className="text-stone-500">Denúncias:</span>
          <span className="font-semibold text-slate-900">{item.totalDenuncias}</span>
        </p>
        {item.tempMediaC !== null && (
          <p className="flex justify-between gap-3">
            <span className="text-stone-500">Temp. média:</span>
            <span className="font-medium text-slate-700">
              {formatNumeroBr(item.tempMediaC, 1)} °C
            </span>
          </p>
        )}
        {item.ventoMaxKmh !== null && (
          <p className="flex justify-between gap-3">
            <span className="text-stone-500">Vento máx.:</span>
            <span className="font-medium text-slate-700">
              {formatNumeroBr(item.ventoMaxKmh, 1)} km/h
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

function TooltipTemperaturas({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry<ClimaSerieDiariaItem>[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }

  const item = payload[0].payload;
  return (
    <div className="bg-white border border-stone-200 shadow-md p-3 rounded-lg text-xs space-y-1 min-w-[175px]">
      <p className="font-bold text-slate-800 border-b border-stone-100 pb-1">
        {formatDataIsoParaBr(item.data)}
      </p>
      <p className="flex justify-between gap-3">
        <span className="text-orange-600 font-medium">Máxima:</span>
        <span className="font-semibold text-slate-800">
          {item.tempMaxC !== null ? `${formatNumeroBr(item.tempMaxC, 1)} °C` : '—'}
        </span>
      </p>
      <p className="flex justify-between gap-3">
        <span className="text-sky-700 font-medium">Média:</span>
        <span className="font-semibold text-slate-800">
          {item.tempMediaC !== null ? `${formatNumeroBr(item.tempMediaC, 1)} °C` : '—'}
        </span>
      </p>
      <p className="flex justify-between gap-3">
        <span className="text-teal-600 font-medium">Mínima:</span>
        <span className="font-semibold text-slate-800">
          {item.tempMinC !== null ? `${formatNumeroBr(item.tempMinC, 1)} °C` : '—'}
        </span>
      </p>
    </div>
  );
}

interface GraficosClimaticosProps {
  serieDiaria: ClimaSerieDiariaItem[];
  limiarAlerta: number;
}

export function GraficosClimaticos({ serieDiaria, limiarAlerta }: GraficosClimaticosProps) {
  return (
    <div className="space-y-4">
      {/* Gráfico 1: ComposedChart Precipitação vs Denúncias */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
              Precipitação Diária (mm) × Volume de Denúncias
            </h2>
            <p className="text-xs text-stone-400">
              Barras em vermelho destacam dias que atingiram o limiar de alerta (≥ {limiarAlerta}{' '}
              mm)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-sky-600" />
              Chuva normal (mm)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
              Dia de alerta (≥ {limiarAlerta} mm)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-slate-900" />
              Denúncias
            </span>
          </div>
        </div>

        {serieDiaria.length === 0 ? (
          <div className="h-[260px] flex items-center justify-center text-xs text-stone-400">
            Sem série diária disponível para os filtros atuais.
          </div>
        ) : (
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={serieDiaria}
                margin={{ top: 10, right: 12, left: -8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f4" />
                <XAxis
                  dataKey="data"
                  tickFormatter={formatDataIsoParaCurta}
                  tick={{ fontSize: 10, fill: '#78716c' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  yAxisId="chuva"
                  tick={{ fontSize: 10, fill: '#0284c7' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val) => `${val}mm`}
                />
                <YAxis
                  yAxisId="denuncias"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<TooltipPrecipitacaoDenuncias />} />
                <ReferenceLine
                  yAxisId="chuva"
                  y={limiarAlerta}
                  stroke="#e11d48"
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                />
                <Bar
                  yAxisId="chuva"
                  dataKey="precipitacaoMm"
                  name="Precipitação (mm)"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={26}
                >
                  {serieDiaria.map((entry) => (
                    <Cell
                      key={entry.data}
                      fill={entry.alertaChuva ? '#e11d48' : '#0284c7'}
                      fillOpacity={entry.alertaChuva ? 0.9 : 0.78}
                    />
                  ))}
                </Bar>
                <Line
                  yAxisId="denuncias"
                  type="monotone"
                  dataKey="totalDenuncias"
                  name="Denúncias"
                  stroke="#0f172a"
                  strokeWidth={2.2}
                  dot={{ r: 2.5, fill: '#0f172a' }}
                  activeDot={{ r: 5, fill: '#0284c7', stroke: '#ffffff', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Gráfico 2: LineChart Temperaturas */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 shadow-sm space-y-3">
        <div>
          <h2 className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
            Evolução Térmica Diária (°C)
          </h2>
          <p className="text-xs text-stone-400">
            Temperaturas máxima, média e mínima registradas ao longo do período
          </p>
        </div>

        {serieDiaria.length === 0 ? (
          <div className="h-[220px] flex items-center justify-center text-xs text-stone-400">
            Sem leituras de temperatura para os filtros atuais.
          </div>
        ) : (
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={serieDiaria} margin={{ top: 8, right: 16, left: -10, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f4" />
                <XAxis
                  dataKey="data"
                  tickFormatter={formatDataIsoParaCurta}
                  tick={{ fontSize: 10, fill: '#78716c' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fontSize: 10, fill: '#78716c' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val) => `${val}°`}
                />
                <Tooltip content={<TooltipTemperaturas />} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="tempMaxC"
                  name="Máxima (°C)"
                  stroke="#ea580c"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="tempMediaC"
                  name="Média (°C)"
                  stroke="#0284c7"
                  strokeWidth={2.4}
                  dot={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="tempMinC"
                  name="Mínima (°C)"
                  stroke="#0d9488"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
