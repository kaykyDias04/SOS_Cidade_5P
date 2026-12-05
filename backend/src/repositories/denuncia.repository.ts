import { prisma } from '../lib/prisma';
import { Prisma } from '@prisma/client';

export interface FiltrosDenuncia {
  tipoDenuncia?: string;
  bairroOcorrencia?: string;
  situacao?: string;
}

const igual = (valor: string) => ({ equals: valor, mode: 'insensitive' as const });

function montarFiltro(userId?: number, filtros?: FiltrosDenuncia): Prisma.DenunciaWhereInput | undefined {
  const where: Prisma.DenunciaWhereInput = {};
  if (userId !== undefined) where.userId = userId;
  if (filtros?.tipoDenuncia) where.tipoDenuncia = igual(filtros.tipoDenuncia);
  if (filtros?.bairroOcorrencia) where.bairroOcorrencia = igual(filtros.bairroOcorrencia);
  if (filtros?.situacao) {
    // "Resolvido" é o nome antigo do estado final: os dois filtros trazem os mesmos registros.
    const final = ['finalizada', 'resolvido'].includes(filtros.situacao.toLowerCase());
    if (final) where.OR = [{ situacao: igual('Finalizada') }, { situacao: igual('Resolvido') }];
    else where.situacao = igual(filtros.situacao);
  }
  return Object.keys(where).length > 0 ? where : undefined;
}

export class DenunciaRepository {
  async findAll(skip: number, take: number, userId?: number, filtros?: FiltrosDenuncia) {
    return prisma.denuncia.findMany({
      where: montarFiltro(userId, filtros),
      skip,
      take,
      orderBy: { createdAt: 'desc' }
    });
  }

  async count(userId?: number, filtros?: FiltrosDenuncia) {
    return prisma.denuncia.count({
      where: montarFiltro(userId, filtros)
    });
  }

  async findById(id: number) {
    return prisma.denuncia.findUnique({ where: { id } });
  }

  async create(data: Prisma.DenunciaCreateInput) {
    return prisma.denuncia.create({ data });
  }

  async update(id: number, data: Prisma.DenunciaUpdateInput) {
    return prisma.denuncia.update({ where: { id }, data });
  }

  async delete(id: number) {
    return prisma.denuncia.delete({ where: { id } });
  }
}
