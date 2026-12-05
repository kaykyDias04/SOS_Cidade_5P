import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import Toast from 'react-native-toast-message';
import { authAPI, definirAoEncerrarSessao } from '@/lib/api';
import { armazenamentoSessao, CHAVE_TOKEN, cofreToken } from '@/lib/tokenStorage';

export interface AuthUser {
  name: string;
  role: 'DENUNCIANTE' | 'GESTOR';
  email?: string;
  id?: number;
}

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; role?: string; error?: string; status?: number }>;
  logout: () => Promise<void>;
  /** Descarta a sessão no aparelho sem chamar a API. */
  limparSessao: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false,

      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const response = await authAPI.login(email, password);

          if (response.success && response.data) {
            const rawRole = response.data.user.role;
            const mappedRole: 'DENUNCIANTE' | 'GESTOR' =
              rawRole === 'GESTOR' ? 'GESTOR' : 'DENUNCIANTE';

            const userData: AuthUser = {
              name: response.data.user.name,
              role: mappedRole,
              email: response.data.user.email,
              id: Number(response.data.user.id),
            };

            await cofreToken.setItem(CHAVE_TOKEN, response.data.token);

            set({ user: userData, isAuthenticated: true, isLoading: false });
            return { success: true, role: mappedRole };
          }
          set({ isLoading: false });
          return { success: false, error: response.error || 'Login falhou', status: response.status };
        } catch (error) {
          set({ isLoading: false });
          const message = error instanceof Error ? error.message : 'Erro de login';
          return { success: false, error: message };
        }
      },

      logout: async () => {
        await authAPI.logout();
        await get().limparSessao();
      },

      limparSessao: async () => {
        set({ user: null, isAuthenticated: false });
        await cofreToken.removeItem(CHAVE_TOKEN);
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => armazenamentoSessao),
      partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
    }
  )
);

// Sessão expirada ou revogada: sai e deixa os layouts protegidos redirecionarem ao login.
definirAoEncerrarSessao(() => {
  const { isAuthenticated, limparSessao } = useAuthStore.getState();
  if (!isAuthenticated) return;
  limparSessao();
  Toast.show({ type: 'info', text1: 'Sessão expirada', text2: 'Entre novamente para continuar.' });
});
