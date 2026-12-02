import { renderHook, act } from '@testing-library/react-native';
import { denunciasAPI, Denuncia } from '@/lib/api';
import { notificarMudancaStatus } from '@/lib/notifications';
import { useAuthStore } from '@/store/useAuthStore';
import { useDenunciasStore } from '@/store/useDenunciasStore';

jest.mock('@/lib/api', () => ({
  denunciasAPI: {
    list: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('@/lib/notifications', () => ({
  notificarMudancaStatus: jest.fn(),
}));

const makeDenuncia = (overrides: Partial<Denuncia> = {}): Denuncia => ({
  id: 1,
  tipoDenuncia: 'Buraco na Via',
  identificacao: true,
  nomeDenunciante: 'Maria',
  userId: 10,
  bairroOcorrencia: 'Boa Viagem',
  descricaoOcorrencia: 'Buraco grande na faixa direita da avenida principal.',
  dataOcorrencia: '2026-10-01',
  protocolo: 'SOS-2026-BV000001',
  situacao: 'Em Andamento',
  imagens: null,
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
  ...overrides,
});

describe('Mobile Denuncias Store (src/store/useDenunciasStore.ts)', () => {
  beforeEach(() => {
    (denunciasAPI.list as jest.Mock).mockReset();
    (denunciasAPI.create as jest.Mock).mockReset();
    (denunciasAPI.update as jest.Mock).mockReset();
    (denunciasAPI.delete as jest.Mock).mockReset();
    (notificarMudancaStatus as jest.Mock).mockReset();
    useAuthStore.setState({ user: null, isAuthenticated: false, isLoading: false });
    useDenunciasStore.setState({
      denuncias: [],
      loading: false,
      error: null,
      page: 1,
      limit: 50,
      total: undefined,
      filtros: {},
      opcoes: { tipos: [], bairros: [] },
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('UN-MOBDEN-01: fetchDenuncias carrega envelope paginado e ordena opções únicas de tipos e bairros', async () => {
    const d1 = makeDenuncia({ id: 1, tipoDenuncia: 'Iluminação Pública', bairroOcorrencia: 'Várzea' });
    const d2 = makeDenuncia({ id: 2, tipoDenuncia: 'Buraco na Via', bairroOcorrencia: 'Afogados' });
    const d3 = makeDenuncia({ id: 3, tipoDenuncia: 'Buraco na Via', bairroOcorrencia: '' });

    (denunciasAPI.list as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: { data: [d1, d2, d3], meta: { total: 3, page: 1, limit: 50 } },
    });

    const { result } = await renderHook(() => useDenunciasStore());
    await act(async () => {
      await result.current.fetchDenuncias();
    });

    expect(denunciasAPI.list).toHaveBeenCalledWith(1, 50, {});
    expect(result.current.denuncias).toHaveLength(3);
    expect(result.current.total).toBe(3);
    expect(result.current.loading).toBe(false);
    expect(result.current.opcoes).toEqual({
      tipos: ['Buraco na Via', 'Iluminação Pública'],
      bairros: ['Afogados', 'Várzea'],
    });
  });

  it('UN-MOBDEN-02: fetchDenuncias aceita resposta em array simples e trata erro de API ou exceção', async () => {
    const d1 = makeDenuncia({ id: 1 });
    (denunciasAPI.list as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: [d1],
    });

    await useDenunciasStore.getState().fetchDenuncias();
    expect(useDenunciasStore.getState().denuncias).toEqual([d1]);
    expect(useDenunciasStore.getState().total).toBeUndefined();

    (denunciasAPI.list as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: {},
    });
    await useDenunciasStore.getState().fetchDenuncias();
    expect(useDenunciasStore.getState().denuncias).toEqual([]);

    (denunciasAPI.list as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: 'Forbidden',
    });
    await useDenunciasStore.getState().fetchDenuncias();
    expect(useDenunciasStore.getState().error).toBe('Forbidden');
    expect(useDenunciasStore.getState().denuncias).toEqual([]);

    (denunciasAPI.list as jest.Mock).mockResolvedValueOnce({ success: false });
    await useDenunciasStore.getState().fetchDenuncias();
    expect(useDenunciasStore.getState().error).toBe('Falha ao buscar denúncias');

    (denunciasAPI.list as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    await useDenunciasStore.getState().fetchDenuncias();
    expect(useDenunciasStore.getState().error).toBe('offline');

    (denunciasAPI.list as jest.Mock).mockRejectedValueOnce('erro-inesperado');
    await useDenunciasStore.getState().fetchDenuncias();
    expect(useDenunciasStore.getState().error).toBe('Erro desconhecido');
  });

  it('UN-MOBDEN-03: dispara notificarMudancaStatus apenas quando muda situação de denúncia do próprio usuário', async () => {
    useAuthStore.setState({
      user: { id: 10, name: 'Maria', role: 'DENUNCIANTE' },
      isAuthenticated: true,
    });
    useDenunciasStore.setState({
      denuncias: [
        makeDenuncia({ id: 1, userId: 10, protocolo: 'SOS-2026-01', situacao: 'Em Andamento' }),
        makeDenuncia({ id: 2, userId: 10, protocolo: 'SOS-2026-02', situacao: 'Em Andamento' }),
        makeDenuncia({ id: 3, userId: 99, protocolo: 'SOS-2026-03', situacao: 'Em Andamento' }),
      ],
    });

    (denunciasAPI.list as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: {
        data: [
          makeDenuncia({ id: 1, userId: 10, protocolo: 'SOS-2026-01', tipoDenuncia: 'Buraco na Via', situacao: 'Resolvido' }),
          makeDenuncia({ id: 2, userId: 10, protocolo: 'SOS-2026-02', situacao: 'Em Andamento' }),
          makeDenuncia({ id: 3, userId: 99, protocolo: 'SOS-2026-03', situacao: 'Resolvido' }),
        ],
        meta: { total: 3, page: 1, limit: 50 },
      },
    });

    await useDenunciasStore.getState().fetchDenuncias();

    expect(notificarMudancaStatus).toHaveBeenCalledTimes(1);
    expect(notificarMudancaStatus).toHaveBeenCalledWith('SOS-2026-01', 'Buraco na Via', 'Resolvido');
  });

  it('UN-MOBDEN-04: setFiltros, limparFiltros, setPage e clearError atualizam estado e acionam nova consulta', async () => {
    (denunciasAPI.list as jest.Mock).mockResolvedValue({
      success: true,
      data: { data: [], meta: { total: 0, page: 1, limit: 50 } },
    });

    useDenunciasStore.setState({ page: 3, error: 'Erro anterior' });

    useDenunciasStore.getState().clearError();
    expect(useDenunciasStore.getState().error).toBeNull();

    useDenunciasStore.getState().setFiltros({ bairroOcorrencia: 'Derby' });
    expect(useDenunciasStore.getState().page).toBe(1);
    expect(useDenunciasStore.getState().filtros).toEqual({ bairroOcorrencia: 'Derby' });
    expect(denunciasAPI.list).toHaveBeenLastCalledWith(1, 50, { bairroOcorrencia: 'Derby' });

    useDenunciasStore.getState().setPage(2);
    expect(useDenunciasStore.getState().page).toBe(2);
    expect(denunciasAPI.list).toHaveBeenLastCalledWith(2, 50, { bairroOcorrencia: 'Derby' });

    useDenunciasStore.getState().limparFiltros();
    expect(useDenunciasStore.getState().page).toBe(1);
    expect(useDenunciasStore.getState().filtros).toEqual({});
    expect(denunciasAPI.list).toHaveBeenLastCalledWith(1, 50, {});
  });

  it('UN-MOBDEN-05: createDenuncia insere nova ocorrência no topo da lista e trata falhas retornando null', async () => {
    const existente = makeDenuncia({ id: 1 });
    const criada = makeDenuncia({ id: 2, protocolo: 'SOS-2026-NEW2' });
    useDenunciasStore.setState({ denuncias: [existente] });

    (denunciasAPI.create as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: criada,
    });

    const payload = {
      tipoDenuncia: criada.tipoDenuncia,
      identificacao: true,
      nomeDenunciante: 'Maria',
      bairroOcorrencia: 'Derby',
      descricaoOcorrencia: criada.descricaoOcorrencia,
      dataOcorrencia: criada.dataOcorrencia,
      protocolo: criada.protocolo,
      situacao: 'Em Andamento',
      imagens: null,
    };

    const result = await useDenunciasStore.getState().createDenuncia(payload);
    expect(result).toEqual(criada);
    expect(useDenunciasStore.getState().denuncias.map((d) => d.id)).toEqual([2, 1]);

    (denunciasAPI.create as jest.Mock).mockResolvedValueOnce({ success: false, error: 'Erro ao salvar' });
    expect(await useDenunciasStore.getState().createDenuncia(payload)).toBeNull();
    expect(useDenunciasStore.getState().error).toBe('Erro ao salvar');

    (denunciasAPI.create as jest.Mock).mockResolvedValueOnce({ success: false });
    expect(await useDenunciasStore.getState().createDenuncia(payload)).toBeNull();
    expect(useDenunciasStore.getState().error).toBe('Falha ao criar denúncia');

    (denunciasAPI.create as jest.Mock).mockRejectedValueOnce(new Error('network down'));
    expect(await useDenunciasStore.getState().createDenuncia(payload)).toBeNull();
    expect(useDenunciasStore.getState().error).toBe('network down');

    (denunciasAPI.create as jest.Mock).mockRejectedValueOnce(false);
    expect(await useDenunciasStore.getState().createDenuncia(payload)).toBeNull();
    expect(useDenunciasStore.getState().error).toBe('Erro desconhecido');
  });

  it('UN-MOBDEN-06: updateDenuncia e updateDenunciaLocalmente atualizam apenas a denúncia alvo', async () => {
    const d1 = makeDenuncia({ id: 1, protocolo: 'SOS-2026-01', situacao: 'Em Andamento' });
    const d2 = makeDenuncia({ id: 2, protocolo: 'SOS-2026-02', situacao: 'Em Andamento' });
    useDenunciasStore.setState({ denuncias: [d1, d2] });

    (denunciasAPI.update as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: { ...d1, situacao: 'Resolvido' },
    });

    await useDenunciasStore.getState().updateDenuncia(1, { situacao: 'Resolvido' });
    expect(useDenunciasStore.getState().denuncias[0].situacao).toBe('Resolvido');
    expect(useDenunciasStore.getState().denuncias[1].situacao).toBe('Em Andamento');

    (denunciasAPI.update as jest.Mock).mockResolvedValueOnce({
      success: false,
      error: 'Transição inválida',
    });
    await useDenunciasStore.getState().updateDenuncia(2, { situacao: 'Resolvido' });
    expect(useDenunciasStore.getState().denuncias[1].situacao).toBe('Em Andamento');

    (denunciasAPI.update as jest.Mock).mockRejectedValueOnce(new Error('fail update'));
    await expect(useDenunciasStore.getState().updateDenuncia(2, { situacao: 'Resolvido' })).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();

    useDenunciasStore.getState().updateDenunciaLocalmente('SOS-2026-02', 'Finalizada');
    expect(useDenunciasStore.getState().denuncias[1].situacao).toBe('Finalizada');
    expect(useDenunciasStore.getState().denuncias[0].situacao).toBe('Resolvido');
  });

  it('UN-MOBDEN-07: deleteDenuncia remove item da lista e trata exceções sem propagar', async () => {
    const d1 = makeDenuncia({ id: 1 });
    const d2 = makeDenuncia({ id: 2 });
    useDenunciasStore.setState({ denuncias: [d1, d2] });

    (denunciasAPI.delete as jest.Mock).mockResolvedValueOnce({ success: true });
    await useDenunciasStore.getState().deleteDenuncia(1);

    expect(denunciasAPI.delete).toHaveBeenCalledWith(1);
    expect(useDenunciasStore.getState().denuncias.map((d) => d.id)).toEqual([2]);

    (denunciasAPI.delete as jest.Mock).mockRejectedValueOnce(new Error('delete fail'));
    await expect(useDenunciasStore.getState().deleteDenuncia(2)).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });
});
