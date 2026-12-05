import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '@/store/useAuthStore';
import { useDenunciasStore } from '@/store/useDenunciasStore';
import { useNotificacoesStore } from '@/store/useNotificacoesStore';
import { configSituacao } from '@/lib/status';
import { infoTipo, TipoDenuncia } from '@/lib/tipos';
import {
  CIDADE_PADRAO,
  climaAPI,
  ClimaResumoResponse,
  formatarCidade,
  formatarDataBr,
  formatarNumero,
  LIMIAR_ALERTA_PADRAO_MM,
} from '@/lib/clima';

const CATEGORIAS: TipoDenuncia[] = [
  'Foco de Dengue / Água Parada',
  'Iluminação Pública',
  "Falta D'Água",
  'Alagamento / Esgoto',
  'Descarte Irregular de Lixo',
  'Buraco na Via',
];

export default function HomeDenuncianteScreen() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { denuncias, loading, error, fetchDenuncias } = useDenunciasStore();
  const { naoLidas, fetchNotificacoes } = useNotificacoesStore();
  const [climaResumo, setClimaResumo] = useState<ClimaResumoResponse | null>(null);

  const fetchClimaResumo = useCallback(async () => {
    try {
      const res = await climaAPI.getResumo({
        cidade: CIDADE_PADRAO,
        limiarAlertaMm: LIMIAR_ALERTA_PADRAO_MM,
      });
      if (res.success && res.data && !res.data.empty) {
        setClimaResumo(res.data);
      } else {
        setClimaResumo(null);
      }
    } catch {
      // Degradação graciosa: nunca travar a tela principal do denunciante
      setClimaResumo(null);
    }
  }, []);

  useEffect(() => {
    fetchDenuncias();
    fetchClimaResumo();
  }, [fetchClimaResumo]);

  const handleRefresh = useCallback(() => {
    fetchDenuncias();
    fetchClimaResumo();
    fetchNotificacoes();
  }, [fetchDenuncias, fetchClimaResumo, fetchNotificacoes]);

  // A store do cidadão já contém apenas as denúncias dele (/denuncias/minhas).
  const minhasDenuncias = denuncias.slice(0, 3);

  const handleLogout = async () => {
    await logout();
    router.replace('/');
  };

  const ultimoClima = climaResumo?.kpis?.ultimoRegistro ?? null;
  const ultimaChuvaMm = ultimoClima?.precipitacaoMm ?? null;
  const alertaChuvaRecente =
    ultimaChuvaMm !== null && ultimaChuvaMm >= LIMIAR_ALERTA_PADRAO_MM;
  const diasAlertaPeriodo = climaResumo?.kpis?.diasAlertaChuva ?? 0;
  const temAlertaClima = alertaChuvaRecente || diasAlertaPeriodo > 0;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={loading} onRefresh={handleRefresh} />}
        showsVerticalScrollIndicator={false}
      >


        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Olá, {user?.name?.split(' ')[0]}</Text>
            <Text style={styles.headerSub}>Como podemos ajudar sua cidade hoje?</Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/notificacoes')}
            style={[styles.logoutBtn, { marginRight: 8 }]}
            accessibilityLabel={naoLidas > 0 ? `Notificações, ${naoLidas} não lidas` : 'Notificações'}
          >
            <Ionicons name="notifications-outline" size={22} color="#6498c9" />
            {naoLidas > 0 && (
              <View style={styles.notifBadge}>
                <Text style={styles.notifBadgeText}>{naoLidas > 99 ? '99+' : naoLidas}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn} accessibilityLabel="Sair">
            <Ionicons name="log-out-outline" size={22} color="#6498c9" />
          </TouchableOpacity>
        </View>


        <TouchableOpacity
          style={styles.ctaCard}
          onPress={() => router.push('/nova-denuncia')}
          accessibilityLabel="Fazer nova denúncia"
        >
          <View style={styles.ctaIcon}>
            <Ionicons name="megaphone" size={36} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ctaTitle}>Faça uma Denúncia</Text>
            <Text style={styles.ctaDesc}>Relate um problema na sua cidade rapidamente</Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#fff" />
        </TouchableOpacity>

        {climaResumo && !climaResumo.empty && (
          <View style={[styles.climaBanner, alertaChuvaRecente && styles.climaBannerAlert]}>
            <View style={styles.climaBannerTop}>
              <View
                style={[
                  styles.climaIconBox,
                  alertaChuvaRecente && styles.climaIconBoxAlert,
                ]}
              >
                <Ionicons
                  name={
                    alertaChuvaRecente
                      ? 'thunderstorm-outline'
                      : ultimaChuvaMm && ultimaChuvaMm > 0
                        ? 'rainy-outline'
                        : 'partly-sunny-outline'
                  }
                  size={20}
                  color={alertaChuvaRecente ? '#DC2626' : '#3B82F6'}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.climaBannerTitle}>
                  Clima em {formatarCidade(climaResumo.meta.cidade)}
                </Text>
                <Text style={styles.climaBannerSub}>
                  {ultimoClima?.data
                    ? `Último registro em ${formatarDataBr(ultimoClima.data, false)}`
                    : 'Resumo meteorológico recente'}
                </Text>
              </View>
              {temAlertaClima && (
                <View
                  style={[
                    styles.climaAlertPill,
                    alertaChuvaRecente ? styles.climaAlertPillDanger : styles.climaAlertPillWarn,
                  ]}
                >
                  <Ionicons
                    name="warning-outline"
                    size={12}
                    color={alertaChuvaRecente ? '#991B1B' : '#92400E'}
                  />
                  <Text
                    style={[
                      styles.climaAlertPillText,
                      { color: alertaChuvaRecente ? '#991B1B' : '#92400E' },
                    ]}
                  >
                    {alertaChuvaRecente
                      ? 'Alerta de chuva'
                      : `${diasAlertaPeriodo} alerta${diasAlertaPeriodo > 1 ? 's' : ''}`}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.climaMetricsRow}>
              <View style={styles.climaMetric}>
                <Text style={styles.climaMetricLabel}>Temp. média</Text>
                <Text style={styles.climaMetricValue}>
                  {formatarNumero(
                    climaResumo.kpis.tempMediaC ?? ultimoClima?.tempMediaC,
                    1,
                    ' °C'
                  )}
                </Text>
              </View>
              <View style={styles.climaMetricDivider} />
              <View style={styles.climaMetric}>
                <Text style={styles.climaMetricLabel}>Última chuva</Text>
                <Text style={styles.climaMetricValue}>
                  {formatarNumero(ultimaChuvaMm, 1, ' mm')}
                </Text>
              </View>
              <View style={styles.climaMetricDivider} />
              <View style={styles.climaMetric}>
                <Text style={styles.climaMetricLabel}>Vento máx.</Text>
                <Text style={styles.climaMetricValue}>
                  {formatarNumero(
                    ultimoClima?.ventoMaxKmh ?? climaResumo.kpis.ventoMaxKmh,
                    0,
                    ' km/h'
                  )}
                </Text>
              </View>
            </View>

            {alertaChuvaRecente && (
              <Text style={styles.climaAlertHint}>
                Chuva intensa recente (≥{LIMIAR_ALERTA_PADRAO_MM}mm). Redobre a atenção a pontos de alagamento.
              </Text>
            )}
          </View>
        )}


        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Categorias</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {CATEGORIAS.map((tipo) => (
              <TouchableOpacity
                key={tipo}
                style={styles.chip}
                onPress={() => router.push('/nova-denuncia')}
                accessibilityLabel={infoTipo(tipo).curto}
              >
                <Ionicons name={infoTipo(tipo).icone} size={18} color="#6498c9" />
                <Text style={styles.chipLabel}>{infoTipo(tipo).curto}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>


        <View style={styles.section}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Minhas Denúncias Recentes</Text>
            <TouchableOpacity onPress={() => router.push('/minhas-denuncias')}>
              <Text style={styles.seeAll}>Ver todas</Text>
            </TouchableOpacity>
          </View>

          {!!error && <Text style={styles.erroCarga}>{error}</Text>}

          {minhasDenuncias.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="document-text-outline" size={48} color="#d1d5db" />
              <Text style={styles.emptyText}>Nenhuma denúncia ainda</Text>
              <Text style={styles.emptySubText}>Suas denúncias aparecerão aqui</Text>
            </View>
          ) : (
            minhasDenuncias.map((d) => {
              const sit = configSituacao(d.situacao);
              return (
                <TouchableOpacity
                  key={d.id}
                  style={styles.denunciaCard}
                  onPress={() => router.push(`/detalhe-denuncia?id=${d.id}`)}
                  accessibilityLabel={`Ver detalhes de ${d.tipoDenuncia}`}
                  activeOpacity={0.75}
                >
                  <View style={styles.denunciaHeader}>
                    <Text style={styles.denunciaTipo}>{d.tipoDenuncia}</Text>
                    <View style={[styles.badge, { backgroundColor: sit.bg }]}>
                      <Text style={[styles.badgeText, { color: sit.text }]}>{sit.label}</Text>
                    </View>
                  </View>
                  <Text style={styles.denunciaDesc} numberOfLines={2}>{d.descricaoOcorrencia}</Text>
                  <View style={styles.denunciaFooter}>
                    <Ionicons name="location-outline" size={13} color="#9ca3af" />
                    <Text style={styles.denunciaInfo}>{d.bairroOcorrencia}</Text>
                    <Text style={styles.denunciaProtocolo}>#{d.protocolo}</Text>
                  </View>
                  <View style={styles.verMaisRow}>
                    <Text style={styles.verMaisText}>Ver detalhes</Text>
                    <Ionicons name="chevron-forward" size={13} color="#6498c9" />
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4f8' },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 20, paddingBottom: 12, backgroundColor: '#fff',
  },
  greeting: { fontSize: 20, fontWeight: '800', color: '#1e3a5f' },
  headerSub: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  notifBadge: {
    position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9,
    backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  notifBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  erroCarga: { fontSize: 13, color: '#B91C1C', marginBottom: 10 },
  logoutBtn: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: '#EFF6FF',
    alignItems: 'center', justifyContent: 'center',
  },

  ctaCard: {
    margin: 20, backgroundColor: '#6498c9', borderRadius: 20, padding: 20,
    flexDirection: 'row', alignItems: 'center', gap: 16,
    shadowColor: '#6498c9', shadowOpacity: 0.3, shadowRadius: 12, elevation: 6,
  },
  ctaIcon: {
    width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  ctaTitle: { color: '#fff', fontSize: 17, fontWeight: '800', marginBottom: 3 },
  ctaDesc: { color: '#dbeafe', fontSize: 13 },

  climaBanner: {
    marginHorizontal: 20, marginBottom: 18, backgroundColor: '#fff', borderRadius: 18, padding: 14,
    borderWidth: 1, borderColor: '#dbeafe',
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
  },
  climaBannerAlert: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  climaBannerTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  climaIconBox: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#EFF6FF',
    alignItems: 'center', justifyContent: 'center',
  },
  climaIconBoxAlert: { backgroundColor: '#FEE2E2' },
  climaBannerTitle: { fontSize: 14, fontWeight: '800', color: '#1e3a5f' },
  climaBannerSub: { fontSize: 11, color: '#6b7280', marginTop: 1 },
  climaAlertPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4,
  },
  climaAlertPillDanger: { backgroundColor: '#FEE2E2' },
  climaAlertPillWarn: { backgroundColor: '#FEF3C7' },
  climaAlertPillText: { fontSize: 10, fontWeight: '800' },
  climaMetricsRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#f8fafc', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 8,
  },
  climaMetric: { flex: 1, alignItems: 'center' },
  climaMetricDivider: { width: 1, height: 22, backgroundColor: '#e5e7eb' },
  climaMetricLabel: { fontSize: 10, fontWeight: '600', color: '#6b7280' },
  climaMetricValue: { fontSize: 13, fontWeight: '800', color: '#1e3a5f', marginTop: 2 },
  climaAlertHint: {
    fontSize: 11, color: '#991B1B', fontWeight: '600', marginTop: 10, lineHeight: 16,
  },

  section: { paddingHorizontal: 20, paddingBottom: 16 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#1e3a5f', marginBottom: 12 },
  seeAll: { fontSize: 13, color: '#6498c9', fontWeight: '700' },

  chipRow: { gap: 10, paddingRight: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: '#EFF6FF', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: '#bfdbfe',
  },
  chipLabel: { fontSize: 13, fontWeight: '700', color: '#1e3a5f' },

  emptyState: { alignItems: 'center', paddingVertical: 32, gap: 8 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#9ca3af' },
  emptySubText: { fontSize: 13, color: '#d1d5db' },

  denunciaCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
    borderWidth: 1, borderColor: '#f0f4f8',
  },
  verMaisRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2, marginTop: 8 },
  verMaisText: { fontSize: 12, color: '#6498c9', fontWeight: '700' },
  denunciaHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  denunciaTipo: { fontSize: 14, fontWeight: '700', color: '#1e3a5f', flex: 1, marginRight: 8 },
  badge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  denunciaDesc: { fontSize: 13, color: '#6b7280', lineHeight: 19, marginBottom: 10 },
  denunciaFooter: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  denunciaInfo: { fontSize: 12, color: '#9ca3af', flex: 1 },
  denunciaProtocolo: { fontSize: 11, color: '#9ca3af', fontWeight: '700' },
});
