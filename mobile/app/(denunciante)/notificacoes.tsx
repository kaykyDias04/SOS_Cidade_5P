import { useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Notificacao } from '@/lib/api';
import { configSituacao } from '@/lib/status';
import { formatarInstante } from '@/lib/datas';
import { useNotificacoesStore } from '@/store/useNotificacoesStore';

export default function NotificacoesScreen() {
  const router = useRouter();
  const { notificacoes, naoLidas, loading, error, fetchNotificacoes, marcarLida, marcarTodas } =
    useNotificacoesStore();

  // A aba continua montada: a lista é buscada a cada vez que a tela é aberta.
  useFocusEffect(
    useCallback(() => {
      fetchNotificacoes();
    }, [fetchNotificacoes])
  );

  const abrir = (n: Notificacao) => {
    if (!n.lida) marcarLida(n.id);
    router.push(`/detalhe-denuncia?id=${n.denunciaId}`);
  };

  const renderItem = ({ item }: { item: Notificacao }) => {
    const sit = configSituacao(item.situacao);
    return (
      <TouchableOpacity
        style={[styles.card, !item.lida && styles.cardNaoLida]}
        onPress={() => abrir(item)}
        accessibilityLabel={`${item.lida ? 'Lida' : 'Não lida'}: ${item.mensagem}`}
        activeOpacity={0.75}
      >
        <View style={[styles.icone, { backgroundColor: sit.bg }]}>
          <Ionicons name={sit.icone} size={18} color={sit.text} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.mensagem, !item.lida && styles.mensagemNaoLida]}>{item.mensagem}</Text>
          <Text style={styles.detalhe}>
            #{item.protocolo} • {formatarInstante(item.createdAt)}
          </Text>
        </View>
        {!item.lida && <View style={styles.ponto} />}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.replace('/home')}
          accessibilityLabel="Voltar"
        >
          <Ionicons name="arrow-back" size={22} color="#1e3a5f" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo}>Notificações</Text>
          <Text style={styles.subtitulo}>{naoLidas} não lidas</Text>
        </View>
        {naoLidas > 0 && (
          <TouchableOpacity onPress={marcarTodas} accessibilityLabel="Marcar todas como lidas">
            <Text style={styles.acao}>Marcar todas</Text>
          </TouchableOpacity>
        )}
      </View>

      {!!error && <Text style={styles.erro}>{error}</Text>}

      <FlatList
        data={notificacoes}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={fetchNotificacoes} />}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.vazio}>
              <Ionicons name="notifications-off-outline" size={56} color="#d1d5db" />
              <Text style={styles.vazioTitulo}>Nenhuma notificação</Text>
              <Text style={styles.vazioTexto}>
                Mudanças de situação das denúncias identificadas aparecem aqui.
              </Text>
            </View>
          ) : null
        }
      />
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
  titulo: { fontSize: 18, fontWeight: '800', color: '#1e3a5f' },
  subtitulo: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  acao: { fontSize: 13, fontWeight: '700', color: '#6498c9' },
  erro: { fontSize: 13, color: '#B91C1C', textAlign: 'center', paddingHorizontal: 16, paddingTop: 12 },

  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#fff', borderRadius: 16, padding: 14,
    borderWidth: 1, borderColor: '#e5e7eb',
  },
  cardNaoLida: { backgroundColor: '#EFF6FF', borderColor: '#bfdbfe' },
  icone: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  mensagem: { fontSize: 13, color: '#4b5563', lineHeight: 19 },
  mensagemNaoLida: { color: '#1e3a5f', fontWeight: '700' },
  detalhe: { fontSize: 11, color: '#6b7280', marginTop: 4 },
  ponto: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3B82F6' },

  vazio: { alignItems: 'center', paddingVertical: 60, gap: 10 },
  vazioTitulo: { fontSize: 17, fontWeight: '700', color: '#6b7280' },
  vazioTexto: { fontSize: 13, color: '#9ca3af', textAlign: 'center', paddingHorizontal: 24 },
});
