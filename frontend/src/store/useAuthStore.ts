import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { authAPI, definirTratadorDeSessaoInvalida } from '@/src/lib/api';
import { useDenunciasStore } from '@/src/store/useDenunciasStore';

export interface User {
  name: string;
  role: 'DENUNCIANTE' | 'GESTOR';
  email?: string;
  id?: number;
}

// A sessão é o cookie HttpOnly, que o JavaScript não lê. Aqui fica só o perfil
// para exibição; ele é descartado sempre que a sessão termina.
interface AuthState {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; role?: User['role']; error?: string }>;
  /** Retorna false quando o servidor não confirmou a saída (o cookie continua válido). */
  logout: () => Promise<boolean>;
  limparSessaoLocal: () => void;
}

function descartarDadosDoUsuario() {
  useDenunciasStore.getState().limpar();
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isLoading: false,

      limparSessaoLocal: () => {
        descartarDadosDoUsuario();
        set({ user: null });
      },

      login: async (email, password) => {
        set({ isLoading: true });
        const response = await authAPI.login(email, password);

        if (!response.success || !response.data) {
          set({ isLoading: false });
          return { success: false, error: response.error };
        }

        const { user } = response.data;
        const role: User['role'] = user.role === 'GESTOR' ? 'GESTOR' : 'DENUNCIANTE';
        descartarDadosDoUsuario();
        set({ user: { id: Number(user.id), name: user.name, email: user.email, role }, isLoading: false });
        return { success: true, role };
      },

      logout: async () => {
        const response = await authAPI.logout();
        if (!response.success) return false;
        get().limparSessaoLocal();
        return true;
      },
    }),
    {
      name: 'auth-storage',
      // v1: deixou de gravar "isAuthenticated"; estados antigos são descartados.
      version: 1,
      migrate: () => ({ user: null }),
      partialize: (state) => ({ user: state.user }),
    }
  )
);

// Versões anteriores gravavam "authToken" e "userRole" por JavaScript. O cookie
// atual é HttpOnly e não aparece em document.cookie, então o que aparecer é legado.
function removerCookiesLegados() {
  for (const nome of ['authToken', 'userRole']) {
    if (document.cookie.split('; ').some((c) => c.startsWith(`${nome}=`))) {
      document.cookie = `${nome}=; path=/; max-age=0`;
    }
  }
}

let encerrando = false;

// Primeiro o logout (a API apaga o cookie), depois o /login: sem isso o
// middleware veria o cookie e devolveria o usuário para a área logada.
async function encerrarSessaoExpirada() {
  if (encerrando) return;
  encerrando = true;
  const saiu = await useAuthStore.getState().logout();
  if (saiu) {
    window.location.replace('/login?sessao=expirada');
  } else {
    // Sem confirmação não redireciona, para não entrar em laço.
    encerrando = false;
  }
}

if (typeof window !== 'undefined') {
  removerCookiesLegados();
  definirTratadorDeSessaoInvalida(() => void encerrarSessaoExpirada());
}
