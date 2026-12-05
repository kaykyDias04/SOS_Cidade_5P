import { create } from 'zustand';
import { denunciasAPI, type Denuncia, type EscopoDenuncias, type NovaDenuncia } from '@/src/lib/api';

export interface ListaDenuncias {
  denuncias: Denuncia[];
  /** true depois da primeira carga bem-sucedida. */
  carregada: boolean;
  carregando: boolean;
  error: string | null;
}

const LISTA_VAZIA: ListaDenuncias = { denuncias: [], carregada: false, carregando: false, error: null };

interface DenunciasState {
  // Cada perfil tem sua própria lista: dados de um nunca aparecem na tela do outro.
  listas: Record<EscopoDenuncias, ListaDenuncias>;
  buscar: (escopo: EscopoDenuncias, opcoes?: { forcar?: boolean }) => Promise<void>;
  criar: (dados: NovaDenuncia) => Promise<{ denuncia?: Denuncia; error?: string }>;
  atualizarSituacaoLocal: (id: number, situacao: string) => void;
  limpar: () => void;
}

const emAndamento: Partial<Record<EscopoDenuncias, Promise<void>>> = {};
const versao: Record<EscopoDenuncias, number> = { todas: 0, minhas: 0 };

export const useDenunciasStore = create<DenunciasState>((set, get) => {
  const alterar = (escopo: EscopoDenuncias, parcial: Partial<ListaDenuncias>) =>
    set((state) => ({ listas: { ...state.listas, [escopo]: { ...state.listas[escopo], ...parcial } } }));

  return {
    listas: { todas: LISTA_VAZIA, minhas: LISTA_VAZIA },

    // Várias telas pedem a mesma lista ao montar: compartilham a requisição em curso.
    buscar: (escopo, { forcar = false } = {}) => {
      const pendente = emAndamento[escopo];
      if (pendente && !forcar) return pendente;

      const minhaVersao = ++versao[escopo];
      alterar(escopo, { carregando: true, error: null });

      const requisicao = (async () => {
        try {
          const denuncias = await denunciasAPI.listarTodas(escopo);
          if (minhaVersao === versao[escopo]) {
            alterar(escopo, { denuncias, carregada: true, carregando: false });
          }
        } catch (err) {
          if (minhaVersao === versao[escopo]) {
            const error = err instanceof Error ? err.message : 'Erro desconhecido';
            alterar(escopo, { error, carregando: false });
          }
        } finally {
          if (minhaVersao === versao[escopo]) delete emAndamento[escopo];
        }
      })();

      emAndamento[escopo] = requisicao;
      return requisicao;
    },

    criar: async (dados) => {
      const response = await denunciasAPI.create(dados);
      if (!response.success || !response.data) return { error: response.error };
      void get().buscar('minhas', { forcar: true });
      return { denuncia: response.data };
    },

    atualizarSituacaoLocal: (id, situacao) => {
      const atual = get().listas.todas.denuncias;
      alterar('todas', { denuncias: atual.map((d) => (d.id === id ? { ...d, situacao } : d)) });
    },

    limpar: () => {
      for (const escopo of ['todas', 'minhas'] as const) {
        versao[escopo]++;
        delete emAndamento[escopo];
      }
      set({ listas: { todas: LISTA_VAZIA, minhas: LISTA_VAZIA } });
    },
  };
});
