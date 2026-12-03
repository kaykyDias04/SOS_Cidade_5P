import { prisma } from '../lib/prisma';

export class NotificacaoRepository {
  async create(data: {
    userId: number;
    denunciaId: number;
    protocolo: string;
    situacao: string;
    mensagem: string;
  }) {
    return prisma.notificacao.create({ data });
  }

  async findByUserId(userId: number) {
    return prisma.notificacao.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: number) {
    return prisma.notificacao.findUnique({
      where: { id },
    });
  }

  async markAsRead(id: number) {
    return prisma.notificacao.update({
      where: { id },
      data: { lida: true },
    });
  }

  async markAllAsRead(userId: number) {
    return prisma.notificacao.updateMany({
      where: { userId, lida: false },
      data: { lida: true },
    });
  }
}
