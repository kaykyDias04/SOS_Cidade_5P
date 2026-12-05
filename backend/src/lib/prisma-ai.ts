import { PrismaClient } from '@prisma/client';
import { prisma } from './prisma';

let clienteSomenteLeitura: PrismaClient | undefined;

/**
 * Conexão usada pelo SQL gerado por IA. Com AI_DATABASE_URL apontando para um papel que só
 * lê clima_historico e vw_denuncias_clima (prisma/sql/papel-somente-leitura.sql), o próprio
 * banco impede o acesso ao resto, mesmo que o validador falhe.
 */
export function prismaDaIa(): PrismaClient {
  const url = process.env.AI_DATABASE_URL?.trim();
  if (!url) return prisma;
  clienteSomenteLeitura ??= new PrismaClient({ datasources: { db: { url } } });
  return clienteSomenteLeitura;
}
