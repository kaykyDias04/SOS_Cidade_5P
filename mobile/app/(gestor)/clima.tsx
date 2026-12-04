import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  CIDADE_PADRAO,
  climaAPI,
  ClimaCorrelacaoResponse,
  ClimaHistoricoItem,
  ClimaHistoricoResponse,
  FiltroChuva,
  FONTE_PIPELINE_BADGE,
  formatarCidade,
  formatarDataBr,
  formatarNumero,
  formatarUltimaCarga,
  formatarVariacaoPercentual,
  LIMIAR_ALERTA_PADRAO_MM,
} from '@/lib/clima';

const FILTROS_RAPIDOS: { id: FiltroChuva; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'todos', label: 'Todos', icon: 'calendar-outline' },
  { id: 'chuvosos', label: 'Chuvosos', icon: 'rainy-outline' },
  { id: 'alerta', label: 'Alerta ≥20mm', icon: 'warning-outline' },
];

function getWeatherIcon(precipitacaoMm: number | null, limiar: number): {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  bg: string;
} {
  const mm = precipitacaoMm ?? 0;
  if (mm >= limiar) {
    return { name: 'thunderstorm-outline', color: '#DC2626', bg: '#FEE2E2' };
  }
  if (mm > 0) {
    return { name: 'rainy-outline', color: '#2563EB', bg: '#DBEAFE' };
  }
  return { name: 'sunny-outline', color: '#D97706', bg: '#FEF3C7' };
}

export default function ClimaGestorScreen() {
  const router = useRouter();
  const [filtroChuva, setFiltroChuva] = useState<FiltroChuva>('todos');
  const [correlacao, setCorrelacao] = useState<ClimaCorrelacaoResponse | null>(null);
  const [historico, setHistorico] = useState<ClimaHistoricoResponse | null>(null);
  const [loadingInicial, setLoadingInicial] = useState(true);
  const [loadingHistorico, setLoadingHistorico] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregarCorrelacao = useCallback(async () => {
    const res = await climaAPI.getCorrelacao({
      cidade: CIDADE_PADRAO,
      limiarAlertaMm: LIMIAR_ALERTA_PADRAO_MM,
    });
    if (res.success && res.data) {
      setCorrelacao(res.data);
      return null;
    }
    return res.error || 'Falha ao carregar correlação climática.';
  }, []);

  const carregarHistorico = useCallback(async (chuva: FiltroChuva) => {
    const res = await climaAPI.getHistorico({
      cidade: CIDADE_PADRAO,
      chuva,
      limiarAlertaMm: LIMIAR_ALERTA_PADRAO_MM,
    });
    if (res.success && res.data) {
      setHistorico(res.data);
      return null;
    }
    return res.error || 'Falha ao carregar histórico climático.';
  }, []);

  const carregarTudo = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoadingInicial(true);
      }
      setErro(null);
      try {
        const [errCorr, errHist] = await Promise.all([
          carregarCorrelacao(),
          carregarHistorico(filtroChuva),
        ]);
        if (errCorr && errHist) {
          setErro(errCorr);
        }
      } catch {
        setErro('Erro ao comunicar com o servidor de dados climáticos.');
      } finally {
        setLoadingInicial(false);
        setRefreshing(false);
      }
    },
    [carregarCorrelacao, carregarHistorico, filtroChuva]
  );

  useEffect(() => {
    carregarTudo(false);
  }, []);

  const handleSelecionarFiltro = useCallback(
    async (novoFiltro: FiltroChuva) => {
      setFiltroChuva(novoFiltro);
      setLoadingHistorico(true);
      try {
        const errHist = await carregarHistorico(novoFiltro);
        if (errHist && !historico) {
          setErro(errHist);
        }
      } finally {
        setLoadingHistorico(false);
      }
    },
    [carregarHistorico, historico]
  );

  const limiar = correlacao?.meta?.limiarAlertaMm || LIMIAR_ALERTA_PADRAO_MM;

  const registrosRecentes = useMemo<ClimaHistoricoItem[]>(() => {
    const lista = historico?.dados || [];
    return [...lista].sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 30);
  }, [historico]);

  const topTipos = useMemo(() => {
    return (correlacao?.topTiposEmChuva || []).slice(0, 6);
  }, [correlacao]);

  const maxTipoTotal = useMemo(() => {
    return Math.max(...topTipos.map((t) => Math.max(t.emDiasChuvosos, t.total)), 1);
  }, [topTipos]);

  const topBairros = useMemo(() => {
    return (correlacao?.topBairrosEmChuva || []).slice(0, 5);
  }, [correlacao]);

  const handleVoltar = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/dashboard');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={handleVoltar} accessibilityLabel="Voltar">
          <Ionicons name="arrow-back" size={22} color="#1e3a5f" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Inteligência Climática</Text>
          <Text style={styles.headerSub}>
            {formatarCidade(correlacao?.meta?.cidade || historico?.meta?.cidade)} • Última carga:{' '}
            {formatarUltimaCarga(correlacao?.meta?.ultimaCarga || historico?.meta?.ultimaCarga)}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => carregarTudo(true)} />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pipelineStrip}>
          <Ionicons name="layers-outline" size={14} color="#1E40AF" />
          <Text style={styles.pipelineText}>{FONTE_PIPELINE_BADGE}</Text>
        </View>

        {loadingInicial ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#6498c9" />
            <Text style={styles.centerText}>Carregando dados climáticos do NeonDB...</Text>
          </View>
        ) : erro && !correlacao && !historico ? (
          <View style={styles.centerBox}>
            <Ionicons name="cloud-offline-outline" size={44} color="#9ca3af" />
            <Text style={styles.centerTitle}>Dados indisponíveis</Text>
            <Text style={styles.centerText}>{erro}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => carregarTudo(false)}>
              <Text style={styles.retryBtnText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {correlacao && !correlacao.empty && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Resumo Climático e Correlação</Text>
                <View style={styles.kpiGrid}>
                  <View style={styles.kpiTile}>
                    <Text style={styles.kpiLabel}>Chuva total</Text>
                    <Text style={styles.kpiValue}>
                      {formatarNumero(correlacao.resumo.precipitacaoTotalMm, 1, ' mm')}
                    </Text>
                  </View>
                  <View style={styles.kpiTile}>
                    <Text style={styles.kpiLabel}>Dias alerta ≥{limiar}mm</Text>
                    <Text
                      style={[
                        styles.kpiValue,
                        correlacao.resumo.diasAlertaChuva > 0 && { color: '#D97706' },
                      ]}
                    >
                      {correlacao.resumo.diasAlertaChuva}
                    </Text>
                  </View>
                  <View style={styles.kpiTile}>
                    <Text style={styles.kpiLabel}>Temp. média</Text>
                    <Text style={styles.kpiValue}>
                      {formatarNumero(correlacao.resumo.tempMediaC, 1, ' °C')}
                    </Text>
                  </View>
                  <View style={styles.kpiTile}>
                    <Text style={styles.kpiLabel}>Vento máx.</Text>
                    <Text style={styles.kpiValue}>
                      {formatarNumero(correlacao.resumo.ventoMaxKmh, 1, ' km/h')}
                    </Text>
                  </View>
                </View>

                <View style={styles.correlacaoBox}>
                  <View style={styles.correlacaoRow}>
                    <View style={styles.correlacaoCol}>
                      <Text style={styles.correlacaoLabel}>Chuvosos</Text>
                      <Text style={styles.correlacaoValue}>
                        {formatarNumero(correlacao.resumo.mediaDenunciasDiaChuvoso, 1)} /dia
                      </Text>
                    </View>
                    <View style={styles.correlacaoDivider} />
                    <View style={styles.correlacaoCol}>
                      <Text style={styles.correlacaoLabel}>Secos</Text>
                      <Text style={styles.correlacaoValue}>
                        {formatarNumero(correlacao.resumo.mediaDenunciasDiaSeco, 1)} /dia
                      </Text>
                    </View>
                    <View style={styles.correlacaoDivider} />
                    <View style={styles.correlacaoCol}>
                      <Text style={styles.correlacaoLabel}>Variação</Text>
                      <Text
                        style={[
                          styles.correlacaoValue,
                          correlacao.resumo.variacaoPercentualChuva !== null &&
                            correlacao.resumo.variacaoPercentualChuva > 0 && { color: '#DC2626' },
                        ]}
                      >
                        {formatarVariacaoPercentual(correlacao.resumo.variacaoPercentualChuva)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.correlacaoFoot}>
                    Denúncias sensíveis ao clima: {correlacao.resumo.denunciasSensiveisClima} (
                    {formatarNumero(correlacao.resumo.percentualSensiveisClima, 0, '%')})
                    {correlacao.resumo.correlacaoPearsonChuvaDenuncias !== null
                      ? ` • Pearson r = ${formatarNumero(correlacao.resumo.correlacaoPearsonChuvaDenuncias, 2)}`
                      : ''}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Top Tipos em Dias de Chuva</Text>
              {topTipos.length === 0 ? (
                <Text style={styles.emptyInline}>
                  Nenhuma ocorrência correlacionada com dias de chuva no período.
                </Text>
              ) : (
                <View style={{ gap: 12 }}>
                  {topTipos.map((item) => {
                    const largura = Math.max(
                      Math.round((item.emDiasChuvosos / maxTipoTotal) * 100),
                      item.emDiasChuvosos > 0 ? 8 : 0
                    );
                    return (
                      <View key={item.tipo} style={styles.tipoRow}>
                        <View style={styles.tipoHeader}>
                          <Text style={styles.tipoLabel} numberOfLines={1}>
                            {item.tipo}
                          </Text>
                          <Text style={styles.tipoStats}>
                            <Text style={styles.tipoChuvaCount}>{item.emDiasChuvosos} chuva</Text>
                            {' • '}
                            {item.emDiasSecos} seco
                          </Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View style={[styles.barFill, { width: `${largura}%` }]} />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {topBairros.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Bairros em Destaque na Chuva</Text>
                <View style={{ gap: 10 }}>
                  {topBairros.map((item, idx) => (
                    <View key={item.bairro} style={styles.bairroRow}>
                      <View style={styles.bairroRank}>
                        <Text style={styles.bairroRankText}>{idx + 1}</Text>
                      </View>
                      <Text style={styles.bairroName} numberOfLines={1}>
                        {item.bairro}
                      </Text>
                      <View style={styles.bairroBadge}>
                        <Ionicons name="rainy-outline" size={12} color="#1E40AF" />
                        <Text style={styles.bairroBadgeText}>{item.emDiasChuvosos}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.card}>
              <View style={styles.historicoHeader}>
                <Text style={styles.cardTitle}>Histórico Diário Recente</Text>
                {historico?.meta?.totalRegistros !== undefined && (
                  <Text style={styles.totalCount}>{historico.meta.totalRegistros} reg.</Text>
                )}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}
                style={{ marginBottom: 14 }}
              >
                {FILTROS_RAPIDOS.map((f) => {
                  const ativo = filtroChuva === f.id;
                  return (
                    <TouchableOpacity
                      key={f.id}
                      style={[styles.filterChip, ativo && styles.filterChipActive]}
                      onPress={() => handleSelecionarFiltro(f.id)}
                      accessibilityLabel={`Filtrar histórico por ${f.label}`}
                    >
                      <Ionicons
                        name={f.icon}
                        size={14}
                        color={ativo ? '#fff' : '#1e3a5f'}
                      />
                      <Text style={[styles.filterChipText, ativo && styles.filterChipTextActive]}>
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {loadingHistorico ? (
                <View style={styles.inlineLoading}>
                  <ActivityIndicator size="small" color="#6498c9" />
                  <Text style={styles.emptyInline}>Atualizando histórico...</Text>
                </View>
              ) : registrosRecentes.length === 0 ? (
                <View style={styles.inlineLoading}>
                  <Ionicons name="calendar-clear-outline" size={28} color="#9ca3af" />
                  <Text style={styles.emptyInline}>
                    Nenhum registro encontrado para este filtro.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {registrosRecentes.map((dia) => {
                    const precipMm = dia.precipitacaoMm ?? 0;
                    const alerta = dia.precipitacaoMm !== null && dia.precipitacaoMm >= limiar;
                    const weather = getWeatherIcon(dia.precipitacaoMm, limiar);
                    return (
                      <View
                        key={`${dia.data}-${dia.cidade}`}
                        style={[styles.diaRow, alerta && styles.diaRowAlerta]}
                      >
                        <View style={[styles.diaIcon, { backgroundColor: weather.bg }]}>
                          <Ionicons name={weather.name} size={18} color={weather.color} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.diaTop}>
                            <Text style={styles.diaData}>{formatarDataBr(dia.data)}</Text>
                            {alerta && (
                              <View style={styles.alertaBadge}>
                                <Text style={styles.alertaBadgeText}>Alerta ≥{limiar}mm</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.diaMeta}>
                            Temp: {formatarNumero(dia.tempMediaC, 1, '°C')} (
                            {formatarNumero(dia.tempMinC, 0)}° / {formatarNumero(dia.tempMaxC, 0)}°)
                            {' • '}
                            Vento: {formatarNumero(dia.ventoMaxKmh, 0, ' km/h')}
                          </Text>
                        </View>
                        <View style={styles.diaChuvaCol}>
                          <Text
                            style={[
                              styles.diaChuvaValor,
                              alerta && { color: '#DC2626' },
                              !alerta && precipMm > 0 && { color: '#2563EB' },
                            ]}
                          >
                            {formatarNumero(dia.precipitacaoMm, 1)}
                          </Text>
                          <Text style={styles.diaChuvaUnidade}>mm</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4f8' },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#f0f4f8',
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#EFF6FF',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#1e3a5f' },
  headerSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },

  scroll: { padding: 16, gap: 14, paddingBottom: 28 },

  pipelineStrip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: '#DBEAFE', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5,
  },
  pipelineText: { fontSize: 11, fontWeight: '700', color: '#1E40AF' },

  centerBox: {
    backgroundColor: '#fff', borderRadius: 20, padding: 28, alignItems: 'center', gap: 10,
  },
  centerTitle: { fontSize: 16, fontWeight: '800', color: '#1e3a5f' },
  centerText: { fontSize: 13, color: '#6b7280', textAlign: 'center' },
  retryBtn: {
    marginTop: 6, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 12,
    backgroundColor: '#6498c9',
  },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },

  card: {
    backgroundColor: '#fff', borderRadius: 20, padding: 18,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#1e3a5f', marginBottom: 14 },

  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  kpiTile: {
    width: '48%', backgroundColor: '#f8fafc', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#e5e7eb',
  },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: '#6b7280', marginBottom: 4 },
  kpiValue: { fontSize: 17, fontWeight: '800', color: '#1e3a5f' },

  correlacaoBox: {
    backgroundColor: '#EFF6FF', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#bfdbfe',
  },
  correlacaoRow: { flexDirection: 'row', alignItems: 'center' },
  correlacaoCol: { flex: 1, alignItems: 'center' },
  correlacaoDivider: { width: 1, height: 28, backgroundColor: '#bfdbfe' },
  correlacaoLabel: { fontSize: 11, color: '#4b5563', fontWeight: '600' },
  correlacaoValue: { fontSize: 14, fontWeight: '800', color: '#1e3a5f', marginTop: 2 },
  correlacaoFoot: { fontSize: 11, color: '#1E40AF', textAlign: 'center', marginTop: 8, fontWeight: '600' },

  tipoRow: { gap: 6 },
  tipoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  tipoLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: '#1e3a5f' },
  tipoStats: { fontSize: 12, color: '#6b7280' },
  tipoChuvaCount: { color: '#2563EB', fontWeight: '700' },
  barTrack: { height: 8, backgroundColor: '#f3f4f6', borderRadius: 4, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#6498c9', borderRadius: 4 },

  bairroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bairroRank: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: '#EFF6FF',
    alignItems: 'center', justifyContent: 'center',
  },
  bairroRankText: { fontSize: 12, fontWeight: '800', color: '#6498c9' },
  bairroName: { flex: 1, fontSize: 13, fontWeight: '700', color: '#1e3a5f' },
  bairroBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#DBEAFE', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3,
  },
  bairroBadgeText: { fontSize: 12, fontWeight: '700', color: '#1E40AF' },

  historicoHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 0,
  },
  totalCount: { fontSize: 12, fontWeight: '700', color: '#6b7280', marginBottom: 14 },

  filterRow: { gap: 8, paddingRight: 6 },
  filterChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#f8fafc', borderWidth: 1.5, borderColor: '#e5e7eb',
  },
  filterChipActive: { backgroundColor: '#6498c9', borderColor: '#6498c9' },
  filterChipText: { fontSize: 12, fontWeight: '700', color: '#1e3a5f' },
  filterChipTextActive: { color: '#fff' },

  inlineLoading: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  emptyInline: { fontSize: 13, color: '#6b7280', textAlign: 'center' },

  diaRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#f8fafc', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#e5e7eb',
  },
  diaRowAlerta: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  diaIcon: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
  },
  diaTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 },
  diaData: { fontSize: 13, fontWeight: '800', color: '#1e3a5f' },
  alertaBadge: {
    backgroundColor: '#FEE2E2', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2,
  },
  alertaBadgeText: { fontSize: 10, fontWeight: '800', color: '#991B1B' },
  diaMeta: { fontSize: 11, color: '#6b7280' },
  diaChuvaCol: { alignItems: 'flex-end', minWidth: 44 },
  diaChuvaValor: { fontSize: 16, fontWeight: '800', color: '#1e3a5f' },
  diaChuvaUnidade: { fontSize: 10, fontWeight: '700', color: '#9ca3af' },
});
