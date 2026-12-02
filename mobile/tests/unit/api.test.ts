import * as SecureStore from 'expo-secure-store';
import { apiCall, authAPI, denunciasAPI, usersAPI } from '@/lib/api';

describe('Mobile API Client (src/lib/api.ts)', () => {
  const mockFetch = jest.fn();
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = mockFetch as unknown as typeof fetch;
    mockFetch.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('UN-MOBAPI-01: anexa Authorization Bearer quando existe authToken no SecureStore', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce('jwt-token-123');
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: 'ok' }),
    });

    const result = await apiCall<{ status: string }>('/health');

    expect(SecureStore.getItemAsync).toHaveBeenCalledWith('authToken');
    expect(mockFetch).toHaveBeenCalledWith('http://localhost:8000/health', {
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer jwt-token-123',
      },
    });
    expect(result).toEqual({ success: true, data: { status: 'ok' } });
  });

  it('UN-MOBAPI-02: omite Authorization quando SecureStore não possui token', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(null);
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ items: [] }),
    });

    const result = await apiCall('/public', {
      headers: { 'X-Custom': 'yes' },
    });

    const [, fetchOptions] = mockFetch.mock.calls[0];
    expect(fetchOptions.headers).toEqual({
      'Content-Type': 'application/json',
      'X-Custom': 'yes',
    });
    expect(fetchOptions.headers.Authorization).toBeUndefined();
    expect(result).toEqual({ success: true, data: { items: [] } });
  });

  it('UN-MOBAPI-03: retorna erro estruturado usando campos error ou message quando resposta HTTP falha', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      json: async () => ({ error: 'Acesso negado' }),
    });

    const resError = await apiCall('/denuncias');
    expect(resError).toEqual({ success: false, error: 'Acesso negado' });

    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({ message: 'Payload inválido' }),
    });

    const resMessage = await apiCall('/users');
    expect(resMessage).toEqual({ success: false, error: 'Payload inválido' });
  });

  it('UN-MOBAPI-04: usa fallback de status HTTP quando corpo de erro não é JSON válido', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      json: async () => {
        throw new Error('invalid json');
      },
    });

    const result = await apiCall('/denuncias');

    expect(result).toEqual({
      success: false,
      error: 'API Error: 502 Bad Gateway',
    });
  });

  it('UN-MOBAPI-05: trata erro de rede e exceção não-Error retornando Unknown error', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Network request failed'));
    const netErr = await apiCall('/denuncias');
    expect(netErr).toEqual({ success: false, error: 'Network request failed' });

    mockFetch.mockRejectedValueOnce('falha-string');
    const unknownErr = await apiCall('/denuncias');
    expect(unknownErr).toEqual({ success: false, error: 'Unknown error' });
  });

  it('UN-MOBAPI-06: authAPI.login e authAPI.logout enviam POST para rotas de autenticação', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          user: { id: 1, email: 'cidadao@sos.com', name: 'Cidadão', role: 'DENUNCIANTE' },
          token: 'tok',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ success: true }),
      });

    const loginRes = await authAPI.login('cidadao@sos.com', 'senha123');
    expect(loginRes.success).toBe(true);
    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      'http://localhost:8000/auth/login',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'cidadao@sos.com', password: 'senha123' }),
      })
    );

    const logoutRes = await authAPI.logout();
    expect(logoutRes).toEqual({ success: true, data: { success: true } });
    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      'http://localhost:8000/auth/logout',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('UN-MOBAPI-07: denunciasAPI.list monta paginação padrão e ignora filtros vazios', async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [], meta: { total: 0, page: 1, limit: 50 } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: [], meta: { total: 0, page: 2, limit: 10 } }) });

    await denunciasAPI.list();
    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      'http://localhost:8000/denuncias?_page=1&_limit=50&_meta=1',
      expect.any(Object)
    );

    await denunciasAPI.list(2, 10, {
      tipoDenuncia: 'Buraco na Via',
      bairroOcorrencia: '',
      situacao: 'Em Andamento',
    });
    const urlComFiltros = mockFetch.mock.calls[1][0] as string;
    expect(urlComFiltros).toContain('_page=2');
    expect(urlComFiltros).toContain('_limit=10');
    expect(urlComFiltros).toContain('tipoDenuncia=Buraco+na+Via');
    expect(urlComFiltros).toContain('situacao=Em+Andamento');
    expect(urlComFiltros).not.toContain('bairroOcorrencia');
  });

  it('UN-MOBAPI-08: denunciasAPI getById, create, update e delete chamam endpoints e métodos corretos', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ id: 7 }) });

    await denunciasAPI.getById(7);
    expect(mockFetch).toHaveBeenLastCalledWith('http://localhost:8000/denuncias/7', expect.any(Object));

    await denunciasAPI.create({
      tipoDenuncia: 'Iluminação Pública',
      identificacao: false,
      nomeDenunciante: 'Anônimo',
      bairroOcorrencia: 'Boa Viagem',
      descricaoOcorrencia: 'Poste apagado na avenida principal há três dias.',
      dataOcorrencia: '2026-10-01',
      protocolo: 'SOS-2026-ABCD1234',
      situacao: 'Em Andamento',
      imagens: null,
    });
    const createCall = mockFetch.mock.calls[1];
    expect(createCall[0]).toBe('http://localhost:8000/denuncias');
    expect(createCall[1].method).toBe('POST');
    const parsedBody = JSON.parse(createCall[1].body);
    expect(parsedBody.createdAt).toEqual(expect.any(String));
    expect(parsedBody.updatedAt).toEqual(expect.any(String));

    await denunciasAPI.update(7, { situacao: 'Resolvido' });
    expect(mockFetch).toHaveBeenLastCalledWith(
      'http://localhost:8000/denuncias/7',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ situacao: 'Resolvido' }),
      })
    );

    await denunciasAPI.delete(7);
    expect(mockFetch).toHaveBeenLastCalledWith(
      'http://localhost:8000/denuncias/7',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('UN-MOBAPI-09: usersAPI create, list (com e sem role) e delete chamam rotas esperadas', async () => {
    mockFetch.mockResolvedValue({ ok: true, json: async () => ([]) });

    await usersAPI.create({
      email: 'gestor@sos.com',
      name: 'Gestor',
      password: 'senha123',
      role: 'GESTOR',
    });
    expect(mockFetch).toHaveBeenLastCalledWith(
      'http://localhost:8000/users',
      expect.objectContaining({ method: 'POST' })
    );

    await usersAPI.list('GESTOR');
    expect(mockFetch).toHaveBeenLastCalledWith('http://localhost:8000/users?role=GESTOR', expect.any(Object));

    await usersAPI.list();
    expect(mockFetch).toHaveBeenLastCalledWith('http://localhost:8000/users', expect.any(Object));

    await usersAPI.delete(9);
    expect(mockFetch).toHaveBeenLastCalledWith(
      'http://localhost:8000/users/9',
      expect.objectContaining({ method: 'DELETE' })
    );
  });
});
