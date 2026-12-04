'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { climaAPI, type ClimaCorrelacaoResponse } from '@/src/services/clima';
import {
  AssistenteClimatico,
  type InteracaoAssistente,
} from '@/src/components/assistente-climatico';
import { InteligenciaClimaticaSkeleton } from '@/src/components/inteligencia-climatica-skeleton';
import {
  CabecalhoClimatico,
  type AbaAtiva,
} from '@/src/components/inteligencia-climatica/cabecalho-climatico';
import {
  FILTROS_INICIAIS,
  FiltrosClimaticos,
  type FiltrosClima,
} from '@/src/components/inteligencia-climatica/filtros-climaticos';
import { KpisClimaticos } from '@/src/components/inteligencia-climatica/kpis-climaticos';
import { GraficosClimaticos } from '@/src/components/inteligencia-climatica/graficos-climaticos';
import { RankingsClimaticos } from '@/src/components/inteligencia-climatica/rankings-climaticos';
import {
  EstadoErroClimatico,
  EstadoVazioClimatico,
} from '@/src/components/inteligencia-climatica/estados-climaticos';

export function InteligenciaClimatica() {
  const [abaAtiva, setAbaAtiva] = useState<AbaAtiva>('painel');
  const [filtros, setFiltros] = useState<FiltrosClima>(FILTROS_INICIAIS);
  const [dados, setDados] = useState<ClimaCorrelacaoResponse | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [bairrosConhecidos, setBairrosConhecidos] = useState<string[]>([]);
  const [tiposConhecidos, setTiposConhecidos] = useState<string[]>([]);
  const [historicoAssistente, setHistoricoAssistente] = useState<InteracaoAssistente[]>([]);

  const requestIdRef = useRef(0);

  const buscarCorrelacao = useCallback(async (params: FiltrosClima, modoAtualizacao = false) => {
    const reqId = ++requestIdRef.current;
    if (modoAtualizacao) {
      setAtualizando(true);
    } else {
      setCarregando(true);
    }
    setErro(null);

    const res = await climaAPI.correlacao({
      cidade: 'recife',
      dataInicio: params.dataInicio || undefined,
      dataFim: params.dataFim || undefined,
      chuva: params.chuva,
      bairro: params.bairro || undefined,
      tipoDenuncia: params.tipoDenuncia || undefined,
      limiarAlertaMm: 20,
    });

    if (reqId !== requestIdRef.current) return;

    if (res.success && res.data) {
      setDados(res.data);

      if (res.data.meta.bairrosDisponiveis?.length) {
        setBairrosConhecidos((prev) =>
          Array.from(new Set([...prev, ...res.data!.meta.bairrosDisponiveis])).sort((a, b) =>
            a.localeCompare(b, 'pt-BR')
          )
        );
      }
      if (res.data.meta.tiposDisponiveis?.length) {
        setTiposConhecidos((prev) =>
          Array.from(new Set([...prev, ...res.data!.meta.tiposDisponiveis])).sort((a, b) =>
            a.localeCompare(b, 'pt-BR')
          )
        );
      }
    } else {
      setErro(res.error || 'Erro ao carregar dados de inteligência climática.');
    }

    setCarregando(false);
    setAtualizando(false);
  }, []);

  useEffect(() => {
    void buscarCorrelacao(filtros, dados !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros]);

  const temFiltrosAtivos = useMemo(
    () =>
      Boolean(
        filtros.dataInicio ||
          filtros.dataFim ||
          filtros.chuva !== 'todos' ||
          filtros.bairro ||
          filtros.tipoDenuncia
      ),
    [filtros]
  );

  const limiarAlerta = dados?.meta.limiarAlertaMm ?? 20;
  const serieDiaria = dados?.serieDiaria ?? [];

  const topTipos = useMemo(
    () => (dados?.topTiposEmChuva ?? []).slice(0, 8),
    [dados?.topTiposEmChuva]
  );
  const topBairros = useMemo(
    () => (dados?.topBairrosEmChuva ?? []).slice(0, 8),
    [dados?.topBairrosEmChuva]
  );

  const limparFiltros = () => setFiltros(FILTROS_INICIAIS);
  const handleAdicionarInteracao = (item: InteracaoAssistente) =>
    setHistoricoAssistente((prev) => [item, ...prev]);
  const handleLimparHistorico = () => setHistoricoAssistente([]);

  return (
    <div className="w-full space-y-4">
      <CabecalhoClimatico
        abaAtiva={abaAtiva}
        onChangeAba={setAbaAtiva}
        totalInteracoesAssistente={historicoAssistente.length}
        dados={dados}
      />

      {abaAtiva === 'assistente' ? (
        <AssistenteClimatico
          historico={historicoAssistente}
          onAdicionarInteracao={handleAdicionarInteracao}
          onLimparHistorico={handleLimparHistorico}
        />
      ) : (
        <>
          <FiltrosClimaticos
            filtros={filtros}
            onChangeFiltros={setFiltros}
            bairrosDisponiveis={bairrosConhecidos}
            tiposDisponiveis={tiposConhecidos}
            limiarAlerta={limiarAlerta}
            carregando={carregando}
            atualizando={atualizando}
            temFiltrosAtivos={temFiltrosAtivos}
            onAtualizar={() => void buscarCorrelacao(filtros, true)}
            onLimparFiltros={limparFiltros}
          />

          {carregando ? (
            <InteligenciaClimaticaSkeleton />
          ) : erro ? (
            <EstadoErroClimatico
              erro={erro}
              onTentarNovamente={() => void buscarCorrelacao(filtros, false)}
            />
          ) : !dados || dados.empty ? (
            <EstadoVazioClimatico
              temFiltrosAtivos={temFiltrosAtivos}
              onRecarregar={() => void buscarCorrelacao(filtros, false)}
              onLimparFiltros={limparFiltros}
            />
          ) : (
            <div className="space-y-4">
              <KpisClimaticos
                resumo={dados.resumo}
                totalDenunciasPeriodo={dados.meta.totalDenunciasPeriodo}
                limiarAlerta={limiarAlerta}
              />
              <GraficosClimaticos serieDiaria={serieDiaria} limiarAlerta={limiarAlerta} />
              <RankingsClimaticos topTipos={topTipos} topBairros={topBairros} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
