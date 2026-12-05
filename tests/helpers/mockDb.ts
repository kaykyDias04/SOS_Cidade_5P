import bcrypt from 'bcryptjs';

export interface MockUser {
  id: number;
  email: string;
  name: string;
  password: string;
  role: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockDenuncia {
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
  imagens?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MockNotificacao {
  id: number;
  userId: number;
  denunciaId: number;
  protocolo: string;
  situacao: string;
  mensagem: string;
  lida: boolean;
  createdAt: Date;
}

export interface MockClimaHistorico {
  data: Date;
  cidade: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  tempMediaC: number | null;
  precipitacaoMm: number | null;
  ventoMaxKmh: number | null;
  dataExtracao: Date | null;
}

let initialUsers: MockUser[] = [];
let initialDenuncias: MockDenuncia[] = [];
let initialClima: MockClimaHistorico[] = [];

let users: MockUser[] = [];
let denuncias: MockDenuncia[] = [];
let notificacoes: MockNotificacao[] = [];
let climaHistorico: MockClimaHistorico[] = [];
let mockSqlRows: Record<string, unknown>[] = [];
let mockSqlExecuted: string[] = [];
let redisStore = new Map<string, string>();

let nextUserId = 10;
let nextDenunciaId = 10;
let nextNotificacaoId = 1;

export function initFixtures() {
  const hashedPassword = bcrypt.hashSync('senha123', 10);

  initialUsers = [
    {
      id: 1,
      email: 'denunciante@sos.com',
      name: 'Cidadão Denunciante',
      password: hashedPassword,
      role: 'DENUNCIANTE',
      createdAt: new Date('2026-08-01T10:00:00Z'),
      updatedAt: new Date('2026-08-01T10:00:00Z'),
    },
    {
      id: 2,
      email: 'gestor@sos.com',
      name: 'Gestor Municipal',
      password: hashedPassword,
      role: 'GESTOR',
      createdAt: new Date('2026-08-01T10:00:00Z'),
      updatedAt: new Date('2026-08-01T10:00:00Z'),
    },
  ];

  initialDenuncias = [
    {
      id: 1,
      tipoDenuncia: 'Buraco na Via',
      identificacao: true,
      nomeDenunciante: 'denunciante@sos.com',
      userId: 1,
      bairroOcorrencia: 'Boa Viagem',
      descricaoOcorrencia: 'Buraco profundo na faixa direita da Avenida Boa Viagem',
      dataOcorrencia: '2026-09-01',
      protocolo: 'SOS-2026-BV000001',
      situacao: 'Em Andamento',
      imagens: JSON.stringify(['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==']),
      createdAt: new Date('2026-09-01T09:00:00Z'),
      updatedAt: new Date('2026-09-01T09:00:00Z'),
    },
    {
      id: 2,
      tipoDenuncia: 'Iluminação Pública',
      identificacao: false,
      nomeDenunciante: 'Anônimo',
      userId: 1,
      bairroOcorrencia: 'Várzea',
      descricaoOcorrencia: 'Três postes sem lâmpada na Rua General Polidoro',
      dataOcorrencia: '2026-09-02',
      protocolo: 'SOS-2026-VZ000002',
      situacao: 'Finalizada',
      imagens: null,
      createdAt: new Date('2026-09-02T14:00:00Z'),
      updatedAt: new Date('2026-09-02T16:00:00Z'),
    },
    {
      id: 3,
      tipoDenuncia: 'Descarte Irregular de Lixo',
      identificacao: true,
      nomeDenunciante: 'Cidadão Consciente',
      userId: 1,
      bairroOcorrencia: 'Santo Amaro',
      descricaoOcorrencia: 'Entulho acumulado na calçada impedindo passagem de pedestres',
      dataOcorrencia: '2026-09-03',
      protocolo: 'SOS-2026-SA000003',
      situacao: 'Em Andamento',
      imagens: JSON.stringify(['data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBD']),
      createdAt: new Date('2026-09-03T11:00:00Z'),
      updatedAt: new Date('2026-09-03T11:00:00Z'),
    },
  ];

  initialClima = [
    {
      data: new Date('2026-09-01T00:00:00.000Z'),
      cidade: 'recife',
      tempMaxC: 29.5,
      tempMinC: 23.1,
      tempMediaC: 26.2,
      precipitacaoMm: 32.4,
      ventoMaxKmh: 28.5,
      dataExtracao: new Date('2026-09-04T06:00:00.000Z'),
    },
    {
      data: new Date('2026-09-02T00:00:00.000Z'),
      cidade: 'recife',
      tempMaxC: 30.8,
      tempMinC: 24.0,
      tempMediaC: 27.4,
      precipitacaoMm: 0,
      ventoMaxKmh: 16.2,
      dataExtracao: new Date('2026-09-04T06:00:00.000Z'),
    },
    {
      data: new Date('2026-09-03T00:00:00.000Z'),
      cidade: 'recife',
      tempMaxC: 28.9,
      tempMinC: 22.8,
      tempMediaC: 25.8,
      precipitacaoMm: 8.6,
      ventoMaxKmh: 21.0,
      dataExtracao: new Date('2026-09-04T06:00:00.000Z'),
    },
  ];
}

/** Cadastra no banco simulado a conta de um token gerado pelo teste. */
export function addMockUser(user: Pick<MockUser, 'id' | 'email' | 'name' | 'role'>) {
  users.push({ ...user, password: '', createdAt: new Date(), updatedAt: new Date() });
}

export function setMockClima(rows: MockClimaHistorico[]) {
  climaHistorico = rows.map((r) => ({
    ...r,
    data: new Date(r.data),
    dataExtracao: r.dataExtracao ? new Date(r.dataExtracao) : null,
  }));
}

export function clearMockClima() {
  climaHistorico = [];
}

export function setMockSqlRows(rows: Record<string, unknown>[]) {
  mockSqlRows = rows;
}

export function getMockSqlExecuted() {
  return [...mockSqlExecuted];
}

export function resetMockDb() {
  if (initialUsers.length === 0) {
    initFixtures();
  }
  users = JSON.parse(JSON.stringify(initialUsers)).map((u: any) => ({
    ...u,
    createdAt: new Date(u.createdAt),
    updatedAt: new Date(u.updatedAt),
  }));
  denuncias = JSON.parse(JSON.stringify(initialDenuncias)).map((d: any) => ({
    ...d,
    createdAt: new Date(d.createdAt),
    updatedAt: new Date(d.updatedAt),
  }));
  notificacoes = [];
  climaHistorico = initialClima.map((c) => ({
    ...c,
    data: new Date(c.data),
    dataExtracao: c.dataExtracao ? new Date(c.dataExtracao) : null,
  }));
  mockSqlRows = [];
  mockSqlExecuted = [];
  redisStore.clear();
  nextUserId = 20;
  nextDenunciaId = 20;
  nextNotificacaoId = 1;
}

export const mockPrisma = {
  user: {
    findUnique: jest.fn(async ({ where }: { where: { email?: string; id?: number } }) => {
      if (where.email) {
        return users.find((u) => u.email.toLowerCase() === where.email?.toLowerCase()) || null;
      }
      if (where.id) {
        return users.find((u) => u.id === where.id) || null;
      }
      return null;
    }),

    findMany: jest.fn(async ({ where }: { where?: { role?: string } } = {}) => {
      let result = [...users];
      if (where?.role) {
        result = result.filter((u) => u.role === where.role);
      }
      return result.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt,
      }));
    }),

    create: jest.fn(async ({ data }: { data: any }) => {
      const exists = users.find((u) => u.email.toLowerCase() === data.email.toLowerCase());
      if (exists) {
        const err: any = new Error('Unique constraint failed on the fields: (`email`)');
        err.code = 'P2002';
        throw err;
      }

      const newUser: MockUser = {
        id: nextUserId++,
        email: data.email,
        name: data.name,
        password: data.password,
        role: data.role || 'DENUNCIANTE',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      users.push(newUser);
      return newUser;
    }),

    delete: jest.fn(async ({ where }: { where: { id: number } }) => {
      const idx = users.findIndex((u) => u.id === where.id);
      if (idx === -1) {
        const err: any = new Error('Record to delete does not exist.');
        err.code = 'P2025';
        throw err;
      }
      const deleted = users.splice(idx, 1)[0];
      return deleted;
    }),
  },

  denuncia: {
    findAll: jest.fn(async (skip: number, take: number) => {
      const sorted = [...denuncias].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return sorted.slice(skip, skip + take);
    }),

    findMany: jest.fn(
      async ({ where, skip = 0, take = 50 }: { where?: { userId?: number }; skip?: number; take?: number } = {}) => {
        const filtradas = where?.userId === undefined ? denuncias : denuncias.filter((d) => d.userId === where.userId);
        const sorted = [...filtradas].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return sorted.slice(skip, skip + take);
      },
    ),

    count: jest.fn(async ({ where }: { where?: { userId?: number } } = {}) =>
      where?.userId === undefined ? denuncias.length : denuncias.filter((d) => d.userId === where.userId).length,
    ),

    findById: jest.fn(async (id: number) => {
      return denuncias.find((d) => d.id === id) || null;
    }),

    findUnique: jest.fn(async ({ where }: { where: { id?: number; protocolo?: string } }) => {
      if (where.id) {
        return denuncias.find((d) => d.id === where.id) || null;
      }
      if (where.protocolo) {
        return denuncias.find((d) => d.protocolo === where.protocolo) || null;
      }
      return null;
    }),

    create: jest.fn(async ({ data }: { data: any }) => {
      const newDenuncia: MockDenuncia = {
        id: nextDenunciaId++,
        tipoDenuncia: data.tipoDenuncia,
        identificacao: data.identificacao,
        nomeDenunciante: data.nomeDenunciante,
        userId: data.user?.connect?.id || data.userId || null,
        bairroOcorrencia: data.bairroOcorrencia,
        descricaoOcorrencia: data.descricaoOcorrencia,
        dataOcorrencia: data.dataOcorrencia,
        protocolo: data.protocolo,
        situacao: data.situacao || 'Em Andamento',
        imagens: data.imagens || null,
        createdAt: data.createdAt || new Date(),
        updatedAt: data.updatedAt || new Date(),
      };
      denuncias.push(newDenuncia);
      return newDenuncia;
    }),

    update: jest.fn(async ({ where, data }: { where: { id: number }; data: any }) => {
      const item = denuncias.find((d) => d.id === where.id);
      if (!item) {
        const err: any = new Error('Record to update does not exist.');
        err.code = 'P2025';
        throw err;
      }
      Object.assign(item, data, { updatedAt: new Date() });
      return item;
    }),

    delete: jest.fn(async ({ where }: { where: { id: number } }) => {
      const idx = denuncias.findIndex((d) => d.id === where.id);
      if (idx === -1) {
        const err: any = new Error('Record to delete does not exist.');
        err.code = 'P2025';
        throw err;
      }
      return denuncias.splice(idx, 1)[0];
    }),
  },

  notificacao: {
    create: jest.fn(async ({ data }: { data: any }) => {
      const nova: MockNotificacao = {
        id: nextNotificacaoId++,
        userId: data.userId,
        denunciaId: data.denunciaId,
        protocolo: data.protocolo,
        situacao: data.situacao,
        mensagem: data.mensagem,
        lida: data.lida ?? false,
        createdAt: new Date(),
      };
      notificacoes.push(nova);
      return nova;
    }),

    findMany: jest.fn(async ({ where }: { where?: { userId?: number } } = {}) => {
      const filtradas =
        where?.userId === undefined
          ? notificacoes
          : notificacoes.filter((n) => n.userId === where.userId);
      return [...filtradas].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }),

    findUnique: jest.fn(async ({ where }: { where: { id: number } }) => {
      return notificacoes.find((n) => n.id === where.id) || null;
    }),

    update: jest.fn(async ({ where, data }: { where: { id: number }; data: any }) => {
      const item = notificacoes.find((n) => n.id === where.id);
      if (!item) {
        const err: any = new Error('Record to update does not exist.');
        err.code = 'P2025';
        throw err;
      }
      Object.assign(item, data);
      return item;
    }),

    updateMany: jest.fn(async ({ where, data }: { where?: { userId?: number; lida?: boolean }; data: any }) => {
      let count = 0;
      for (const n of notificacoes) {
        const matchUser = where?.userId === undefined || n.userId === where.userId;
        const matchLida = where?.lida === undefined || n.lida === where.lida;
        if (matchUser && matchLida) {
          Object.assign(n, data);
          count++;
        }
      }
      return { count };
    }),
  },

  climaHistorico: {
    findMany: jest.fn(
      async ({
        where,
        orderBy,
      }: {
        where?: {
          cidade?: string | { equals?: string; mode?: string };
          data?: { gte?: Date; lte?: Date };
        };
        orderBy?: { data?: 'asc' | 'desc' };
      } = {}) => {
        let result = [...climaHistorico];

        if (where?.cidade) {
          const alvo =
            typeof where.cidade === 'string'
              ? where.cidade.toLowerCase()
              : (where.cidade.equals || '').toLowerCase();
          result = result.filter((c) => c.cidade.toLowerCase() === alvo);
        }

        if (where?.data?.gte) {
          const gteMs = new Date(where.data.gte).getTime();
          result = result.filter((c) => c.data.getTime() >= gteMs);
        }

        if (where?.data?.lte) {
          const lteMs = new Date(where.data.lte).getTime();
          result = result.filter((c) => c.data.getTime() <= lteMs);
        }

        const dir = orderBy?.data === 'desc' ? -1 : 1;
        result.sort((a, b) => (a.data.getTime() - b.data.getTime()) * dir);
        return result;
      }
    ),
  },

  $transaction: jest.fn(async (fn: (tx: any) => Promise<any>) => {
    const tx = {
      $executeRawUnsafe: jest.fn(async (sql: string) => {
        mockSqlExecuted.push(sql);
        return 0;
      }),
      $queryRawUnsafe: jest.fn(async (sql: string) => {
        mockSqlExecuted.push(sql);
        return mockSqlRows;
      }),
    };
    return fn(tx);
  }),
};

export const mockRedisMethods = {
  redisGet: jest.fn(async (key: string) => {
    return redisStore.get(key) || null;
  }),
  redisSet: jest.fn(async (key: string, value: string) => {
    redisStore.set(key, value);
  }),
  redisDel: jest.fn(async (...keys: string[]) => {
    for (const k of keys) {
      redisStore.delete(k);
    }
  }),
  redisKeys: jest.fn(async (pattern: string) => {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    const matched: string[] = [];
    for (const k of redisStore.keys()) {
      if (regex.test(k)) {
        matched.push(k);
      }
    }
    return matched;
  }),
  getRedisStore: () => redisStore,
};
