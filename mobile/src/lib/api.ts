import { CHAVE_TOKEN, cofreToken } from '@/lib/tokenStorage';
import { MENSAGEM_SEM_CONEXAO, mensagemDeErro } from '@/lib/erros';
import { deveEncerrarSessao } from '@/lib/sessao';
import { carregarTodasPaginas, lerPagina, Pagina } from '@/lib/paginacao';
import type { NovaDenuncia } from '@/lib/denunciaPayload';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  /** Status HTTP; ausente quando não houve resposta. */
  status?: number;
}

let aoEncerrarSessao: (() => void) | null = null;

/** Registrado pela store de autenticação: ponto único de tratamento de sessão inválida. */
export function definirAoEncerrarSessao(handler: () => void) {
  aoEncerrarSessao = handler;
}

export async function apiCall<T>(
  endpoint: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  try {
    const token = await cofreToken.getItem(CHAVE_TOKEN);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options?.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      // O app autentica só pelo header; um cookie antigo não pode prevalecer.
      credentials: 'omit',
    });

    if (!response.ok) {
      const corpo = await response.json().catch(() => ({}));
      const encerrar = deveEncerrarSessao({
        status: response.status,
        cabecalhoSessaoInvalida: response.headers.get('X-Session-Invalid'),
        endpoint,
        tokenUsado: token,
        tokenAtual: await cofreToken.getItem(CHAVE_TOKEN),
      });
      if (encerrar) aoEncerrarSessao?.();
      return {
        success: false,
        status: response.status,
        error: mensagemDeErro(response.status, corpo),
      };
    }

    const data = await response.json();
    return { success: true, status: response.status, data };
  } catch (error) {
    console.warn('Falha de comunicação com a API:', error);
    return { success: false, error: MENSAGEM_SEM_CONEXAO };
  }
}

export const authAPI = {
  login: async (email: string, password: string) => {
    return apiCall<{
      user: {
        id: number;
        email: string;
        name: string;
        role: string;
      };
      token: string;
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  logout: async () => {
    return apiCall<{ success: boolean }>('/auth/logout', {
      method: 'POST',
    });
  },
};

export interface Denuncia {
  id: number;
  tipoDenuncia: string;
  identificacao: boolean;
  nomeDenunciante: string;
  userId?: number | null;
  bairroOcorrencia: string;
  descricaoOcorrencia: string;
  dataOcorrencia: string;
  protocolo: string;
  situacao: string;
  imagens?: string[] | null;
  createdAt: string;
  updatedAt: string;
}

export interface DenunciaFiltros {
  tipoDenuncia?: string;
  bairroOcorrencia?: string;
  situacao?: string;
}

/** "todas" é exclusivo do gestor; o cidadão usa "minhas". */
export type EscopoDenuncias = 'todas' | 'minhas';

export const denunciasAPI = {
  /** Todos os registros do escopo, página a página, sem as imagens. */
  listarTodas: async (
    escopo: EscopoDenuncias,
    filtros: DenunciaFiltros = {}
  ): Promise<ApiResponse<Denuncia[]>> => {
    const caminho = escopo === 'todas' ? '/denuncias' : '/denuncias/minhas';
    let status: number | undefined;
    try {
      const data = await carregarTodasPaginas<Denuncia>(async (page, limit) => {
        const params = new URLSearchParams({
          _page: String(page),
          _limit: String(limit),
          _imagens: '0',
        });
        Object.entries(filtros).forEach(([chave, valor]) => {
          if (valor) params.append(chave, valor);
        });
        const res = await apiCall<Pagina<Denuncia>>(`${caminho}?${params.toString()}`);
        if (!res.success) {
          status = res.status;
          throw new Error(res.error);
        }
        return lerPagina<Denuncia>(res.data);
      });
      return { success: true, data };
    } catch (error) {
      return {
        success: false,
        status,
        error: error instanceof Error ? error.message : 'Falha ao buscar denúncias',
      };
    }
  },

  /** Registro completo, com imagens. */
  getById: async (id: number) => {
    return apiCall<Denuncia>(`/denuncias/${id}`);
  },

  create: async (data: NovaDenuncia) => {
    return apiCall<Denuncia>('/denuncias', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  atualizarSituacao: async (id: number, situacao: string) => {
    return apiCall<Denuncia>(`/denuncias/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ situacao }),
    });
  },
};

export interface User {
  id: number;
  email: string;
  name: string;
  role: string;
}

export interface DadosNovoUsuario {
  name: string;
  email: string;
  password: string;
}

export const usersAPI = {
  /** Cadastro público: cria sempre um denunciante. */
  register: async (data: DadosNovoUsuario) => {
    return apiCall<User>('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /** Exige sessão de gestor. */
  createGestor: async (data: DadosNovoUsuario) => {
    return apiCall<User>('/users/gestores', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  list: async (role?: string) => {
    const url = role ? `/users?role=${encodeURIComponent(role)}` : '/users';
    return apiCall<User[]>(url);
  },

  delete: async (id: number) => {
    return apiCall<void>(`/users/${id}`, {
      method: 'DELETE',
    });
  },
};

export interface Notificacao {
  id: number;
  userId: number;
  denunciaId: number;
  protocolo: string;
  situacao: string;
  mensagem: string;
  lida: boolean;
  createdAt: string;
}

export const notificacoesAPI = {
  list: async () => apiCall<{ data: Notificacao[]; unreadCount: number }>('/notificacoes'),

  marcarLida: async (id: number) =>
    apiCall<Notificacao>(`/notificacoes/${id}/lida`, { method: 'PATCH' }),

  marcarTodas: async () => apiCall<{ success: boolean }>('/notificacoes/lidas', { method: 'PATCH' }),
};
