import { create } from 'zustand';
import { Notificacao, notificacoesAPI } from '@/lib/api';
import { avisarNoAparelho } from '@/lib/notifications';
import { novasNaoLidas } from '@/lib/notificacoesRegra';
import { useAuthStore } from '@/store/useAuthStore';
import { useDenunciasStore } from '@/store/useDenunciasStore';

interface NotificacoesState {
  notificacoes: Notificacao[];
  naoLidas: number;
  loading: boolean;
  error: string | null;
  fetchNotificacoes: () => Promise<void>;
  marcarLida: (id: number) => Promise<void>;
  marcarTodas: () => Promise<void>;
  reset: () => void;
}

// Ids já recebidos nesta sessão; nulo antes da primeira carga.
let vistos: Set<number> | null = null;
let sessao = 0;

const estadoInicial = { notificacoes: [] as Notificacao[], naoLidas: 0, loading: false, error: null };

export const useNotificacoesStore = create<NotificacoesState>((set) => ({
  ...estadoInicial,

  fetchNotificacoes: async () => {
    const minhaSessao = sessao;
    set({ loading: true });
    const res = await notificacoesAPI.list();
    if (minhaSessao !== sessao) return;
    if (!res.success || !res.data) {
      set({ loading: false, error: res.error || 'Falha ao buscar notificações' });
      return;
    }
    const lista = res.data.data ?? [];
    const novas = novasNaoLidas(vistos, lista);
    vistos = new Set([...(vistos ?? []), ...lista.map((n) => n.id)]);
    set({ notificacoes: lista, naoLidas: res.data.unreadCount ?? 0, loading: false, error: null });
    if (novas.length > 0) {
      novas.forEach((n) => avisarNoAparelho(n.mensagem));
      useDenunciasStore.getState().fetchDenuncias();
    }
  },

  marcarLida: async (id) => {
    const res = await notificacoesAPI.marcarLida(id);
    if (!res.success) {
      set({ error: res.error || 'Falha ao marcar como lida' });
      return;
    }
    set((state) => {
      const notificacoes = state.notificacoes.map((n) => (n.id === id ? { ...n, lida: true } : n));
      const mudou = state.notificacoes.some((n) => n.id === id && !n.lida);
      return { notificacoes, naoLidas: Math.max(state.naoLidas - (mudou ? 1 : 0), 0), error: null };
    });
  },

  marcarTodas: async () => {
    const res = await notificacoesAPI.marcarTodas();
    if (!res.success) {
      set({ error: res.error || 'Falha ao marcar como lidas' });
      return;
    }
    set((state) => ({
      notificacoes: state.notificacoes.map((n) => ({ ...n, lida: true })),
      naoLidas: 0,
      error: null,
    }));
  },

  reset: () => {
    vistos = null;
    sessao++;
    set(estadoInicial);
  },
}));

useAuthStore.subscribe((estado, anterior) => {
  if (estado.user?.id !== anterior.user?.id) useNotificacoesStore.getState().reset();
});
