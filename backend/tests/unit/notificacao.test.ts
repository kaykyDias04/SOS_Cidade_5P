import {
  deveNotificarMudancaStatus,
  montarMensagemNotificacao,
} from '../../src/services/notificacao.regra';

describe('Regras de notificação ao denunciante na mudança de status', () => {
  it('UN-NOT-01: autoriza notificação quando denúncia identificada com usuário muda de situação', () => {
    const denuncia = { identificacao: true, userId: 1, situacao: 'Em Andamento' };
    expect(deveNotificarMudancaStatus(denuncia, 'Finalizada')).toBe(true);
  });

  it('UN-NOT-02: recusa notificação para denúncia anônima mesmo quando há userId', () => {
    const denunciaAnonima = { identificacao: false, userId: 1, situacao: 'Em Andamento' };
    expect(deveNotificarMudancaStatus(denunciaAnonima, 'Finalizada')).toBe(false);
  });

  it('UN-NOT-03: recusa notificação quando não há usuário vinculado ou situação não muda', () => {
    expect(deveNotificarMudancaStatus({ identificacao: true, userId: null, situacao: 'Em Andamento' }, 'Finalizada')).toBe(false);
    expect(deveNotificarMudancaStatus({ identificacao: true, userId: 1, situacao: 'Em Andamento' }, 'em andamento')).toBe(false);
    expect(deveNotificarMudancaStatus({ identificacao: true, userId: 1, situacao: 'Em Andamento' }, '')).toBe(false);
    expect(deveNotificarMudancaStatus(null, 'Finalizada')).toBe(false);
  });

  it('UN-NOT-04: formata mensagem de notificação contendo protocolo, tipo e nova situação', () => {
    const msg = montarMensagemNotificacao('SOS-2026-ABCD1234', 'Buraco na Via', 'Finalizada');
    expect(msg).toContain('SOS-2026-ABCD1234');
    expect(msg).toContain('Buraco na Via');
    expect(msg).toContain('Finalizada');
  });
});
