import { sessaoInvalida } from '@/src/lib/sessao.mjs';
import { buscarTodasAsPaginas } from '@/src/lib/paginacao.mjs';
import { tipoCanonico } from '@/src/lib/denuncia.mjs';

// Mesma origem: o Next repassa /api/* para a API (ver next.config.ts). Assim o
// cookie HttpOnly da sessão é enviado pelo navegador sem passar por JavaScript.
const API_BASE_URL = '/api';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  status?: number;
  sessaoExpirada?: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta?: {
    total: number;
    page: number;
    limit: number;
  };
}

let aoInvalidarSessao: (() => void) | null = null;

export function definirTratadorDeSessaoInvalida(tratador: () => void) {
  aoInvalidarSessao = tratador;
}

function mensagemDeErro(status: number, corpo: { error?: unknown; message?: unknown } | null) {
  const doServidor = corpo?.error || corpo?.message;
  if (typeof doServidor === 'string') return doServidor;
  if (status === 413) return 'Os dados enviados são grandes demais. Reduza as imagens.';
  if (status === 429) return 'Muitas tentativas. Aguarde um pouco e tente novamente.';
  if (status >= 500) return 'Serviço indisponível no momento. Tente novamente.';
  return `Não foi possível concluir a solicitação (erro ${status}).`;
}

export async function apiCall<T>(
  endpoint: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers as Record<string, string>),
      },
      credentials: 'same-origin',
    });

    const texto = await response.text();
    let corpo = null;
    try {
      corpo = texto ? JSON.parse(texto) : null;
    } catch {
      corpo = null;
    }

    if (!response.ok) {
      const expirou = sessaoInvalida({
        endpoint,
        status: response.status,
        cabecalho: response.headers.get('X-Session-Invalid'),
      });
      if (expirou) aoInvalidarSessao?.();
      return {
        success: false,
        error: expirou ? 'Sua sessão expirou. Entre novamente.' : mensagemDeErro(response.status, corpo),
        status: response.status,
        sessaoExpirada: expirou,
      };
    }

    return { success: true, data: corpo as T, status: response.status };
  } catch (error) {
    console.error('API Error:', error);
    return {
      success: false,
      error: 'Não foi possível conectar ao servidor. Verifique sua conexão.',
    };
  }
}

export interface UsuarioAutenticado {
  id: number;
  email: string;
  name: string;
  role: string;
}

export const authAPI = {
  login: async (email: string, password: string) => {
    // A resposta também traz o token, que o web ignora: vale o cookie HttpOnly.
    return apiCall<{ user: UsuarioAutenticado }>('/auth/login', {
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
  imagens?: string[] | null; // data URLs; omitido em listagens com _imagens=0
  createdAt: string;
  updatedAt: string;
}

export type NovaDenuncia = Pick<
  Denuncia,
  'tipoDenuncia' | 'identificacao' | 'bairroOcorrencia' | 'descricaoOcorrencia' | 'dataOcorrencia'
> & { imagens?: string[] };

/** "todas" é a listagem do gestor; "minhas", a do próprio denunciante. */
export type EscopoDenuncias = 'todas' | 'minhas';

const CAMINHO_LISTAGEM: Record<EscopoDenuncias, string> = {
  todas: '/denuncias',
  minhas: '/denuncias/minhas',
};

export const denunciasAPI = {
  listarPagina: async (escopo: EscopoDenuncias, pagina: number, limite: number) => {
    return apiCall<PaginatedResponse<Denuncia>>(
      `${CAMINHO_LISTAGEM[escopo]}?_page=${pagina}&_limit=${limite}&_imagens=0`
    );
  },

  /** Todos os registros do escopo, sem imagens (busque-as por id quando for exibir). */
  listarTodas: async (escopo: EscopoDenuncias): Promise<Denuncia[]> => {
    const denuncias = await buscarTodasAsPaginas<Denuncia>(async (pagina, limite) => {
      const res = await denunciasAPI.listarPagina(escopo, pagina, limite);
      if (!res.success || !res.data) throw new Error(res.error || 'Falha ao buscar denúncias');
      return res.data;
    });
    return denuncias.map((d) => ({ ...d, tipoDenuncia: tipoCanonico(d.tipoDenuncia) }));
  },

  getById: async (id: number) => {
    return apiCall<Denuncia>(`/denuncias/${id}`);
  },

  create: async (data: NovaDenuncia) => {
    return apiCall<Denuncia>('/denuncias', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateSituacao: async (id: number, situacao: string) => {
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

interface DadosDeCadastro {
  email: string;
  name: string;
  password: string;
}

export const usersAPI = {
  /** Cadastro público: sempre cria um denunciante. */
  create: async (data: DadosDeCadastro) => {
    return apiCall<User>('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /** Somente para gestores autenticados. */
  createGestor: async (data: DadosDeCadastro) => {
    return apiCall<User>('/users/gestores', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  list: async (role?: string) => {
    const url = role ? `/users?role=${role}` : '/users';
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
  list: async () => {
    return apiCall<{ data: Notificacao[]; unreadCount: number }>('/notificacoes');
  },

  markAsRead: async (id: number) => {
    return apiCall<Notificacao>(`/notificacoes/${id}/lida`, {
      method: 'PATCH',
    });
  },

  markAllAsRead: async () => {
    return apiCall<{ success: boolean }>('/notificacoes/lidas', {
      method: 'PATCH',
    });
  },
};
