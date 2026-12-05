import { renderHook, act } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { authAPI } from '@/lib/api';
import { useAuthStore } from '@/store/useAuthStore';

jest.mock('@/lib/api', () => ({
  authAPI: {
    login: jest.fn(),
    logout: jest.fn(),
  },
}));

describe('Mobile Auth Store (src/store/useAuthStore.ts)', () => {
  beforeEach(() => {
    (authAPI.login as jest.Mock).mockReset();
    (authAPI.logout as jest.Mock).mockReset();
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('UN-MOBAUTH-01: login de GESTOR persiste authToken e userRole no SecureStore e autentica no hook', async () => {
    (authAPI.login as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: {
        user: { id: 2, email: 'gestor@sos.com', name: 'Gestor Municipal', role: 'GESTOR' },
        token: 'jwt-gestor',
      },
    });

    const { result } = await renderHook(() => useAuthStore());

    let outcome: { success: boolean; role?: string; error?: string } | undefined;
    await act(async () => {
      outcome = await result.current.login('gestor@sos.com', 'senha123');
    });

    expect(outcome).toEqual({ success: true, role: 'GESTOR' });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('authToken', 'jwt-gestor');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('userRole', 'GESTOR');
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.user).toEqual({
      id: 2,
      name: 'Gestor Municipal',
      email: 'gestor@sos.com',
      role: 'GESTOR',
    });
  });

  it('UN-MOBAUTH-02: login mapeia qualquer perfil não-GESTOR para DENUNCIANTE e converte id numérico', async () => {
    (authAPI.login as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: {
        user: { id: '42', email: 'cidadao@sos.com', name: 'Maria', role: 'OUTRO' },
        token: 'jwt-cidadao',
      },
    });

    const outcome = await useAuthStore.getState().login('cidadao@sos.com', 'senha123');

    expect(outcome).toEqual({ success: true, role: 'DENUNCIANTE' });
    expect(useAuthStore.getState().user?.id).toBe(42);
    expect(useAuthStore.getState().user?.role).toBe('DENUNCIANTE');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('userRole', 'DENUNCIANTE');
  });

  it('UN-MOBAUTH-03: login com falha da API retorna erro (com fallback) e mantém sessão desautenticada', async () => {
    (authAPI.login as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: 'Credenciais inválidas',
    });

    const res1 = await useAuthStore.getState().login('x@sos.com', 'errada');
    expect(res1).toEqual({ success: false, error: 'Credenciais inválidas' });
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().isLoading).toBe(false);

    (authAPI.login as jest.Mock).mockResolvedValueOnce({ success: false });
    const res2 = await useAuthStore.getState().login('x@sos.com', 'errada');
    expect(res2).toEqual({ success: false, error: 'Login falhou' });
  });

  it('UN-MOBAUTH-04: login captura exceções inesperadas (Error e não-Error) e restaura isLoading', async () => {
    (authAPI.login as jest.Mock).mockRejectedValueOnce(new Error('Falha no SecureStore'));
    const errRes = await useAuthStore.getState().login('a@sos.com', '123456');
    expect(errRes).toEqual({ success: false, error: 'Falha no SecureStore' });
    expect(useAuthStore.getState().isLoading).toBe(false);

    (authAPI.login as jest.Mock).mockRejectedValueOnce(123);
    const nonErrRes = await useAuthStore.getState().login('a@sos.com', '123456');
    expect(nonErrRes).toEqual({ success: false, error: 'Erro de login' });
  });

  it('UN-MOBAUTH-05: logout limpa SecureStore e estado local mesmo quando authAPI.logout falha', async () => {
    useAuthStore.setState({
      user: { id: 1, name: 'Maria', role: 'DENUNCIANTE', email: 'maria@sos.com' },
      isAuthenticated: true,
    });
    (authAPI.logout as jest.Mock).mockRejectedValueOnce(new Error('timeout'));

    await useAuthStore.getState().logout();

    expect(authAPI.logout).toHaveBeenCalledTimes(1);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('authToken');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('userRole');
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('UN-MOBAUTH-06: setUser atualiza user e isAuthenticated corretamente', async () => {
    const { result } = await renderHook(() => useAuthStore());

    await act(async () => {
      result.current.setUser({ id: 5, name: 'Ana', role: 'DENUNCIANTE' });
    });
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user?.name).toBe('Ana');

    await act(async () => {
      result.current.setUser(null);
    });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
  });
});
