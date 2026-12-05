import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { prismaDaIa } from '../lib/prisma-ai';

export interface ClimaRegistroDb {
  data: Date;
  cidade: string;
  tempMaxC: number | null;
  tempMinC: number | null;
  tempMediaC: number | null;
  precipitacaoMm: number | null;
  ventoMaxKmh: number | null;
  dataExtracao: Date | null;
}

export interface DenunciaAnaliticaDb {
  id: number;
  tipoDenuncia: string;
  bairroOcorrencia: string;
  dataOcorrencia: string;
  situacao: string;
  createdAt: Date;
}

export interface ClimaQueryFilter {
  cidade: string;
  dataInicio?: Date;
  dataFim?: Date;
}

export class ClimaRepository {
  async findClimaHistorico(filter: ClimaQueryFilter): Promise<ClimaRegistroDb[]> {
    const where: Prisma.ClimaHistoricoWhereInput = {
      cidade: {
        equals: filter.cidade,
        mode: 'insensitive',
      },
    };

    if (filter.dataInicio || filter.dataFim) {
      where.data = {
        ...(filter.dataInicio ? { gte: filter.dataInicio } : {}),
        ...(filter.dataFim ? { lte: filter.dataFim } : {}),
      };
    }

    return prisma.climaHistorico.findMany({
      where,
      orderBy: { data: 'asc' },
    });
  }

  async findDenunciasAnaliticas(): Promise<DenunciaAnaliticaDb[]> {
    return prisma.denuncia.findMany({
      select: {
        id: true,
        tipoDenuncia: true,
        bairroOcorrencia: true,
        dataOcorrencia: true,
        situacao: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async executarSelectSomenteLeitura(sqlSeguro: string, limite = 21): Promise<Record<string, unknown>[]> {
    const wrappedSql = `SELECT * FROM (${sqlSeguro}) AS _clima_q LIMIT ${limite}`;

    return prismaDaIa().$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET LOCAL TRANSACTION READ ONLY');
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '5000'");
      const rows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(wrappedSql);
      return Array.isArray(rows) ? rows : [];
    });
  }
}
