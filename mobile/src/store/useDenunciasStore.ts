import { create } from 'zustand';
import { ApiResponse, denunciasAPI, Denuncia, DenunciaFiltros, EscopoDenuncias } from '@/lib/api';
import type { NovaDenuncia } from '@/lib/denunciaPayload';
import { useAuthStore } from '@/store/useAuthStore';

interface DenunciasState {
  /** Todos os registros visíveis ao usuário, sem filtros e sem imagens. */
  denuncias: Denuncia[];
  /** Resultado dos filtros da tela do gestor; nulo quando não há filtro. */
  filtradas: Denuncia[] | null;
  filtros: DenunciaFiltros;
  loading: boolean;
  filtrando: boolean;
  error: string | null;

  setFiltros: (filtros: DenunciaFiltros) => void;
  fetchDenuncias: () => Promise<void>;
  fetchFiltradas: () => Promise<void>;
  createDenuncia: (data: NovaDenuncia) => Promise<ApiResponse<Denuncia>>;
  atualizarSituacao: (id: number, situacao: string) => Promise<ApiResponse<Denuncia>>;
  reset: () => void;
}

const escopoAtual = (): EscopoDenuncias =>
  useAuthStore.getState().user?.role === 'GESTOR' ? 'todas' : 'minhas';

const temFiltro = (f: DenunciaFiltros) => Object.values(f).some(Boolean);

// Cada busca recebe um número; respostas de buscas antigas são descartadas.
let buscaAtual = 0;
let filtroAtual = 0;

const estadoInicial = {
  denuncias: [] as Denuncia[],
  filtradas: null,
  filtros: {},
  loading: false,
  filtrando: false,
  error: null,
};

export const useDenunciasStore = create<DenunciasState>((set, get) => ({
  ...estadoInicial,

  setFiltros: (novos) => {
    set((state) => ({ filtros: { ...state.filtros, ...novos }, filtradas: null }));
    get().fetchFiltradas();
  },

  fetchDenuncias: async () => {
    const busca = ++buscaAtual;
    set({ loading: true, error: null });
    const filtradas = get().fetchFiltradas();
    const res = await denunciasAPI.listarTodas(escopoAtual());
    await filtradas;
    if (busca !== buscaAtual) return;
    if (res.success && res.data) {
      set({ denuncias: res.data, loading: false });
    } else {
      set({ error: res.error || 'Falha ao buscar denúncias', loading: false });
    }
  },

  fetchFiltradas: async () => {
    const busca = ++filtroAtual;
    const { filtros } = get();
    if (!temFiltro(filtros)) {
      set({ filtradas: null, filtrando: false });
      return;
    }
    set({ filtrando: true });
    const res = await denunciasAPI.listarTodas(escopoAtual(), filtros);
    if (busca !== filtroAtual) return;
    if (res.success && res.data) {
      set({ filtradas: res.data, filtrando: false });
    } else {
      set({ error: res.error || 'Falha ao filtrar denúncias', filtrando: false });
    }
  },

  createDenuncia: async (data) => {
    const res = await denunciasAPI.create(data);
    if (res.success && res.data) {
      const { imagens: _imagens, ...nova } = res.data;
      set((state) => ({ denuncias: [nova, ...state.denuncias] }));
    }
    return res;
  },

  atualizarSituacao: async (id, situacao) => {
    const res = await denunciasAPI.atualizarSituacao(id, situacao);
    if (res.success) {
      const alteracao = {
        situacao: res.data?.situacao ?? situacao,
        updatedAt: res.data?.updatedAt ?? new Date().toISOString(),
      };
      const aplicar = (lista: Denuncia[]) =>
        lista.map((d) => (d.id === id ? { ...d, ...alteracao } : d));
      set((state) => ({
        denuncias: aplicar(state.denuncias),
        filtradas: state.filtradas && aplicar(state.filtradas),
      }));
      // O registro pode ter deixado de atender ao filtro de situação.
      if (get().filtros.situacao) get().fetchFiltradas();
    }
    return res;
  },

  reset: () => {
    buscaAtual++;
    filtroAtual++;
    set(estadoInicial);
  },
}));

// Trocar de usuário (inclusive sair) descarta os dados carregados.
useAuthStore.subscribe((estado, anterior) => {
  if (estado.user?.id !== anterior.user?.id) useDenunciasStore.getState().reset();
});
