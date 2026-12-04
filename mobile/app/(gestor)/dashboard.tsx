import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Dimensions,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useDenunciasStore } from '@/store/useDenunciasStore';
import {
  CIDADE_PADRAO,
  climaAPI,
  ClimaCorrelacaoResponse,
  FONTE_PIPELINE_BADGE,
  formatarCidade,
  formatarNumero,
  formatarUltimaCarga,
  formatarVariacaoPercentual,
  LIMIAR_ALERTA_PADRAO_MM,
} from '@/lib/clima';

const { width } = Dimensions.get('window');

const SITUACAO_COLORS: Record<string, string> = {
  EM_ANDAMENTO: '#3B82F6',
  RESOLVIDO: '#10B981',
};

const TIPO_ICONS: Record<string, string> = {
  'Foco de Dengue': '🦟',
  'Iluminação Pública': '💡',
  "Falta D'água": '💧',
  'Alagamento': '🌊',
  'Descarte Irregular de Lixo': '🗑️',
  'Buraco na Via': '⚠️',
  'Outro': '📋',
};

function StatCard({ title, value, icon, color }: { title: string; value: number | string; icon: string; color: string }) {
  return (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <View style={[styles.statIcon, { backgroundColor: color + '22' }]}>
        <Ionicons name={icon as any} size={22} color={color} />
      </View>
      <View>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statTitle}>{title}</Text>
      </View>
    </View>
  );
}

function BarChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <View style={styles.barChart}>
      {data.map((item, i) => (
        <View key={i} style={styles.barRow}>
          <Text style={styles.barLabel} numberOfLines={1}>{item.label}</Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${(item.value / max) * 100}%`, backgroundColor: item.color }]} />
          </View>
          <Text style={styles.barValue}>{item.value}</Text>
        </View>
      ))}
    </View>
  );
}

function DonutChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const total = data.reduce((a, b) => a + b.value, 0) || 1;
  return (
    <View style={styles.donut}>
      <View style={styles.donutCircle}>
        <Text style={styles.donutTotal}>{total}</Text>
        <Text style={styles.donutLabel}>Total</Text>
      </View>
      <View style={styles.donutLegend}>
        {data.map((item, i) => (
          <View key={i} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: item.color }]} />
            <Text style={styles.legendLabel}>{item.label}</Text>
            <Text style={styles.legendValue}>{item.value} ({Math.round((item.value / total) * 100)}%)</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const { denuncias, loading, fetchDenuncias, limparFiltros } = useDenunciasStore();
  const [clima, setClima] = useState<ClimaCorrelacaoResponse | null>(null);
  const [climaLoading, setClimaLoading] = useState(true);
  const [climaError, setClimaError] = useState<string | null>(null);

  const fetchClima = useCallback(async () => {
    setClimaLoading(true);
    setClimaError(null);
    try {
      const res = await climaAPI.getCorrelacao({
        cidade: CIDADE_PADRAO,
        limiarAlertaMm: LIMIAR_ALERTA_PADRAO_MM,
      });
      if (res.success && res.data) {
        setClima(res.data);
      } else {
        setClimaError(res.error || 'Não foi possível carregar os dados climáticos.');
      }
    } catch {
      setClimaError('Não foi possível carregar os dados climáticos.');
    } finally {
      setClimaLoading(false);
    }
  }, []);

  // o painel sempre mostra o total, sem filtros da tela de denúncias
  useEffect(() => {
    limparFiltros();
    fetchClima();
  }, [fetchClima]);

  const handleRefresh = useCallback(() => {
    fetchDenuncias();
    fetchClima();
  }, [fetchDenuncias, fetchClima]);

  const stats = useMemo(() => {
    const total = denuncias.length;
    const emAndamento = denuncias.filter((d) => {
      const s = d.situacao?.toLowerCase();
      return s === 'em andamento' || s === 'em_andamento';
    }).length;
    const resolvidos = denuncias.filter((d) => {
      const s = d.situacao?.toLowerCase();
      return s === 'resolvido';
    }).length;

    const porTipo = denuncias.reduce<Record<string, number>>((acc, d) => {
      acc[d.tipoDenuncia] = (acc[d.tipoDenuncia] || 0) + 1;
      return acc;
    }, {});

    const tipoData = Object.entries(porTipo)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 6)
      .map(([label, value], i) => ({
        label,
        value,
        color: ['#6498c9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'][i],
      }));

    const situacaoData = [
      { label: 'Em Andamento', value: emAndamento, color: SITUACAO_COLORS.EM_ANDAMENTO },
      { label: 'Resolvido', value: resolvidos, color: SITUACAO_COLORS.RESOLVIDO },
    ];

    const duracoes = denuncias
      .filter((d) => d.situacao?.toLowerCase() === 'resolvido' && d.createdAt && d.updatedAt)
      .map((d) => new Date(d.updatedAt).getTime() - new Date(d.createdAt).getTime())
      .filter((ms) => ms >= 0);
    const mediaHoras = duracoes.length
      ? duracoes.reduce((a, b) => a + b, 0) / duracoes.length / 3600000
      : null;
    const tempoMedio =
      mediaHoras === null ? '—' : mediaHoras >= 24 ? `${(mediaHoras / 24).toFixed(1)} d` : `${mediaHoras.toFixed(1)} h`;

    return { total, emAndamento, resolvidos, tipoData, situacaoData, tempoMedio };
  }, [denuncias]);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading || climaLoading} onRefresh={handleRefresh} />}
        showsVerticalScrollIndicator={false}
      >

        <View style={styles.header}>
          <Text style={styles.headerTitle}>Dashboard</Text>
          <Text style={styles.headerSub}>Visão geral das ocorrências</Text>
        </View>


        <View style={styles.statsGrid}>
          <StatCard title="Total" value={stats.total} icon="document-text-outline" color="#6498c9" />
          <StatCard title="Em Andamento" value={stats.emAndamento} icon="refresh-outline" color="#3B82F6" />
          <StatCard title="Resolvidos" value={stats.resolvidos} icon="checkmark-circle-outline" color="#10B981" />
          <StatCard title="Tempo médio" value={stats.tempoMedio} icon="time-outline" color="#F59E0B" />
        </View>


        {stats.total > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Taxa de Resolução</Text>
            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, {
                  width: `${Math.round((stats.resolvidos / stats.total) * 100)}%`,
                  backgroundColor: '#10B981',
                }]}
              />
            </View>
            <Text style={styles.progressLabel}>
              {Math.round((stats.resolvidos / stats.total) * 100)}% das denúncias resolvidas
            </Text>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.climaHeader}>
            <View style={styles.climaTitleRow}>
              <View style={styles.climaIconCircle}>
                <Ionicons name="rainy-outline" size={20} color="#3B82F6" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.climaTitle}>Inteligência Climática (NeonDB)</Text>
                <Text style={styles.climaSub}>
                  {formatarCidade(clima?.meta?.cidade)} • Última carga: {formatarUltimaCarga(clima?.meta?.ultimaCarga)}
                </Text>
              </View>
            </View>
            <View style={styles.pipelineBadge}>
              <Ionicons name="layers-outline" size={12} color="#1E40AF" />
              <Text style={styles.pipelineBadgeText}>{FONTE_PIPELINE_BADGE}</Text>
            </View>
          </View>

          {climaLoading && !clima ? (
            <View style={styles.climaFeedback}>
              <ActivityIndicator size="small" color="#6498c9" />
              <Text style={styles.climaFeedbackText}>Carregando indicadores climáticos...</Text>
            </View>
          ) : climaError && !clima ? (
            <View style={styles.climaFeedback}>
              <Ionicons name="cloud-offline-outline" size={26} color="#9ca3af" />
              <Text style={styles.climaFeedbackText}>{climaError}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={fetchClima}>
                <Text style={styles.retryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : !clima || clima.empty ? (
            <View style={styles.climaFeedback}>
              <Ionicons name="partly-sunny-outline" size={26} color="#9ca3af" />
              <Text style={styles.climaFeedbackText}>
                Sem dados climáticos carregados no NeonDB para o período.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.climaKpiGrid}>
                <View style={styles.climaKpiItem}>
                  <Text style={styles.climaKpiLabel}>Chuva acumulada</Text>
                  <Text style={styles.climaKpiValue}>
                    {formatarNumero(clima.resumo.precipitacaoTotalMm, 1, ' mm')}
                  </Text>
                </View>

                <View style={styles.climaKpiItem}>
                  <Text style={styles.climaKpiLabel}>
                    Dias alerta (≥{clima.meta.limiarAlertaMm || LIMIAR_ALERTA_PADRAO_MM}mm)
                  </Text>
                  <Text
                    style={[
                      styles.climaKpiValue,
                      clima.resumo.diasAlertaChuva > 0 && { color: '#D97706' },
                    ]}
                  >
                    {clima.resumo.diasAlertaChuva}
                  </Text>
                </View>

                <View style={styles.climaKpiItem}>
                  <Text style={styles.climaKpiLabel}>Temp. média</Text>
                  <Text style={styles.climaKpiValue}>
                    {formatarNumero(clima.resumo.tempMediaC, 1, ' °C')}
                  </Text>
                </View>

                <View style={styles.climaKpiItem}>
                  <Text style={styles.climaKpiLabel}>Impacto na chuva</Text>
                  <Text
                    style={[
                      styles.climaKpiValue,
                      clima.resumo.variacaoPercentualChuva !== null &&
                        clima.resumo.variacaoPercentualChuva > 0 && { color: '#EF4444' },
                    ]}
                  >
                    {formatarVariacaoPercentual(clima.resumo.variacaoPercentualChuva)}
                  </Text>
                </View>
              </View>

              <View style={styles.impactBox}>
                <View style={styles.impactRow}>
                  <View style={styles.impactCol}>
                    <Text style={styles.impactLabel}>Média dia chuvoso</Text>
                    <Text style={styles.impactValue}>
                      {formatarNumero(clima.resumo.mediaDenunciasDiaChuvoso, 1, ' /dia')}
                    </Text>
                  </View>
                  <View style={styles.impactDivider} />
                  <View style={styles.impactCol}>
                    <Text style={styles.impactLabel}>Média dia seco</Text>
                    <Text style={styles.impactValue}>
                      {formatarNumero(clima.resumo.mediaDenunciasDiaSeco, 1, ' /dia')}
                    </Text>
                  </View>
                </View>
                <Text style={styles.impactFoot}>
                  Sensíveis ao clima: {clima.resumo.denunciasSensiveisClima} (
                  {formatarNumero(clima.resumo.percentualSensiveisClima, 0, '%')})
                  {clima.resumo.correlacaoPearsonChuvaDenuncias !== null
                    ? ` • Correlação r = ${formatarNumero(clima.resumo.correlacaoPearsonChuvaDenuncias, 2)}`
                    : ''}
                </Text>
              </View>
            </>
          )}

          <TouchableOpacity
            style={styles.climaActionBtn}
            onPress={() => router.push('/clima')}
            accessibilityLabel="Abrir histórico e detalhes climáticos"
            activeOpacity={0.8}
          >
            <Ionicons name="analytics-outline" size={18} color="#fff" />
            <Text style={styles.climaActionText}>Ver histórico e detalhes climáticos</Text>
            <Ionicons name="chevron-forward" size={18} color="#fff" />
          </TouchableOpacity>
        </View>


        <View style={styles.card}>
          <Text style={styles.cardTitle}>Por Situação</Text>
          <DonutChart data={stats.situacaoData} />
        </View>


        <View style={styles.card}>
          <Text style={styles.cardTitle}>Por Tipo de Ocorrência</Text>
          <BarChart data={stats.tipoData} />
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4f8' },
  header: {
    backgroundColor: '#fff', padding: 20, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: '#f0f4f8',
  },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#1e3a5f' },
  headerSub: { fontSize: 13, color: '#6b7280', marginTop: 2 },

  statsGrid: { padding: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    width: (width - 44) / 2, flexDirection: 'row', alignItems: 'center', gap: 12,
    borderLeftWidth: 4,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, elevation: 2,
  },
  statIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 24, fontWeight: '800', color: '#1e3a5f' },
  statTitle: { fontSize: 12, color: '#6b7280', fontWeight: '600' },

  card: {
    backgroundColor: '#fff', borderRadius: 20, padding: 20, marginHorizontal: 16, marginBottom: 16,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#1e3a5f', marginBottom: 16 },

  progressTrack: { height: 10, backgroundColor: '#f3f4f6', borderRadius: 5, overflow: 'hidden', marginBottom: 8 },
  progressFill: { height: '100%', borderRadius: 5 },
  progressLabel: { fontSize: 13, color: '#6b7280' },


  donut: { gap: 16 },
  donutCircle: {
    width: 100, height: 100, borderRadius: 50,
    borderWidth: 12, borderColor: '#6498c9',
    alignItems: 'center', justifyContent: 'center',
    alignSelf: 'center',
  },
  donutTotal: { fontSize: 24, fontWeight: '800', color: '#1e3a5f' },
  donutLabel: { fontSize: 11, color: '#9ca3af' },
  donutLegend: { gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  legendLabel: { flex: 1, fontSize: 13, color: '#374151', fontWeight: '600' },
  legendValue: { fontSize: 13, color: '#6b7280' },


  barChart: { gap: 12 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barLabel: { width: 90, fontSize: 11, color: '#4b5563', fontWeight: '600' },
  barTrack: { flex: 1, height: 10, backgroundColor: '#f3f4f6', borderRadius: 5, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
  barValue: { width: 28, fontSize: 12, fontWeight: '700', color: '#1e3a5f', textAlign: 'right' },

  climaHeader: { gap: 10, marginBottom: 14 },
  climaTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  climaIconCircle: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#EFF6FF',
    alignItems: 'center', justifyContent: 'center',
  },
  climaTitle: { fontSize: 16, fontWeight: '800', color: '#1e3a5f' },
  climaSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  pipelineBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    backgroundColor: '#DBEAFE', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
  },
  pipelineBadgeText: { fontSize: 11, fontWeight: '700', color: '#1E40AF' },

  climaFeedback: { alignItems: 'center', paddingVertical: 16, gap: 8 },
  climaFeedbackText: { fontSize: 13, color: '#6b7280', textAlign: 'center' },
  retryBtn: {
    marginTop: 4, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10,
    backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#bfdbfe',
  },
  retryBtnText: { fontSize: 12, fontWeight: '700', color: '#1e3a5f' },

  climaKpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  climaKpiItem: {
    width: '48%', backgroundColor: '#f8fafc', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: '#e5e7eb',
  },
  climaKpiLabel: { fontSize: 11, fontWeight: '600', color: '#6b7280', marginBottom: 4 },
  climaKpiValue: { fontSize: 18, fontWeight: '800', color: '#1e3a5f' },

  impactBox: {
    backgroundColor: '#EFF6FF', borderRadius: 14, padding: 12, marginBottom: 14,
    borderWidth: 1, borderColor: '#bfdbfe',
  },
  impactRow: { flexDirection: 'row', alignItems: 'center' },
  impactCol: { flex: 1, alignItems: 'center' },
  impactDivider: { width: 1, height: 28, backgroundColor: '#bfdbfe' },
  impactLabel: { fontSize: 11, color: '#4b5563', fontWeight: '600' },
  impactValue: { fontSize: 15, fontWeight: '800', color: '#1e3a5f', marginTop: 2 },
  impactFoot: { fontSize: 11, color: '#1E40AF', textAlign: 'center', marginTop: 8, fontWeight: '600' },

  climaActionBtn: {
    backgroundColor: '#6498c9', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  climaActionText: { flex: 1, color: '#fff', fontSize: 13, fontWeight: '700', textAlign: 'center' },
});
