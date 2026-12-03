import { NotificacaoRepository } from '../repositories/notificacao.repository';
import { deveNotificarMudancaStatus, montarMensagemNotificacao } from './notificacao.regra';

export class NotificacaoNaoEncontradaError extends Error {
  readonly status = 404;
  readonly code = 'NOT_FOUND';

  constructor() {
    super('Notificação não encontrada');
    this.name = 'NotificacaoNaoEncontradaError';
  }
}

export class NotificacaoAcessoNegadoError extends Error {
  readonly status = 403;
  readonly code = 'FORBIDDEN';

  constructor() {
    super('Acesso negado à notificação de outro usuário');
    this.name = 'NotificacaoAcessoNegadoError';
  }
}

export class NotificacaoService {
  private notificacaoRepository = new NotificacaoRepository();

  async registrarMudancaStatus(
    denunciaAnterior: {
      id: number;
      identificacao: boolean;
      userId?: number | null;
      protocolo: string;
      tipoDenuncia: string;
      situacao: string;
    },
    novaSituacao: string,
  ) {
    if (!deveNotificarMudancaStatus(denunciaAnterior, novaSituacao)) {
      return null;
    }

    const mensagem = montarMensagemNotificacao(
      denunciaAnterior.protocolo,
      denunciaAnterior.tipoDenuncia,
      novaSituacao,
    );

    return this.notificacaoRepository.create({
      userId: denunciaAnterior.userId as number,
      denunciaId: denunciaAnterior.id,
      protocolo: denunciaAnterior.protocolo,
      situacao: novaSituacao,
      mensagem,
    });
  }

  async listarPorUsuario(userId: number) {
    const notificacoes = await this.notificacaoRepository.findByUserId(userId);
    const unreadCount = notificacoes.filter((n: any) => !n.lida).length;
    return { data: notificacoes, unreadCount };
  }

  async marcarComoLida(id: number, userId: number) {
    const notificacao = await this.notificacaoRepository.findById(id);
    if (!notificacao) {
      throw new NotificacaoNaoEncontradaError();
    }
    if (notificacao.userId !== userId) {
      throw new NotificacaoAcessoNegadoError();
    }
    return this.notificacaoRepository.markAsRead(id);
  }

  async marcarTodasComoLidas(userId: number) {
    await this.notificacaoRepository.markAllAsRead(userId);
    return { success: true };
  }
}
