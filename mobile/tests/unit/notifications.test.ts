import { Platform } from 'react-native';

function loadNotificationsForPlatform(os: 'ios' | 'android' | 'web') {
  jest.resetModules();

  const rn = require('react-native');
  Object.defineProperty(rn.Platform, 'OS', {
    configurable: true,
    value: os,
  });

  const expoNotifications = require('expo-notifications') as typeof import('expo-notifications');
  const notificationsLib = require('@/lib/notifications') as typeof import('@/lib/notifications');

  return {
    notificationsLib,
    expoNotifications,
  };
}

describe('Mobile Notifications (src/lib/notifications.ts)', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalOS,
    });
  });

  it('UN-MOBNOTIF-01: configura handler de notificação em plataforma nativa com banner e lista ativos', async () => {
    const { expoNotifications } = loadNotificationsForPlatform('android');

    expect(expoNotifications.setNotificationHandler).toHaveBeenCalledTimes(1);
    const handlerConfig = (expoNotifications.setNotificationHandler as jest.Mock).mock.calls[0][0];
    const behavior = await handlerConfig.handleNotification();

    expect(behavior).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });

  it('UN-MOBNOTIF-02: em Platform.OS=web desabilita handler, registro e agendamento', async () => {
    const { notificationsLib, expoNotifications } = loadNotificationsForPlatform('web');

    expect(expoNotifications.setNotificationHandler).not.toHaveBeenCalled();

    const registrado = await notificationsLib.registrarNotificacoes();
    expect(registrado).toBe(false);
    expect(expoNotifications.getPermissionsAsync).not.toHaveBeenCalled();

    await notificationsLib.notificarMudancaStatus('SOS-2026-1', 'Buraco na Via', 'Resolvido');
    expect(expoNotifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('UN-MOBNOTIF-03: no Android cria canal default e retorna true sem repedir permissão quando já concedida', async () => {
    const { notificationsLib, expoNotifications } = loadNotificationsForPlatform('android');
    (expoNotifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'granted' });

    const ok = await notificationsLib.registrarNotificacoes();

    expect(ok).toBe(true);
    expect(expoNotifications.setNotificationChannelAsync).toHaveBeenCalledWith('default', {
      name: 'Atualizações de denúncias',
      importance: expoNotifications.AndroidImportance.DEFAULT,
    });
    expect(expoNotifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('UN-MOBNOTIF-04: no iOS não cria canal Android e solicita permissão quando não concedida', async () => {
    const { notificationsLib, expoNotifications } = loadNotificationsForPlatform('ios');
    (expoNotifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'undetermined' });
    (expoNotifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'granted' });

    const granted = await notificationsLib.registrarNotificacoes();
    expect(granted).toBe(true);
    expect(expoNotifications.setNotificationChannelAsync).not.toHaveBeenCalled();
    expect(expoNotifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);

    (expoNotifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied' });
    (expoNotifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied' });

    const denied = await notificationsLib.registrarNotificacoes();
    expect(denied).toBe(false);
  });

  it('UN-MOBNOTIF-05: registrarNotificacoes captura falhas nativas e retorna false', async () => {
    const { notificationsLib, expoNotifications } = loadNotificationsForPlatform('android');
    (expoNotifications.setNotificationChannelAsync as jest.Mock).mockRejectedValueOnce(new Error('channel fail'));

    const ok = await notificationsLib.registrarNotificacoes();

    expect(ok).toBe(false);
    expect(console.warn).toHaveBeenCalled();
  });

  it('UN-MOBNOTIF-06: notificarMudancaStatus agenda notificação imediata e trata falhas sem lançar', async () => {
    const { notificationsLib, expoNotifications } = loadNotificationsForPlatform('android');

    await notificationsLib.notificarMudancaStatus('SOS-2026-XYZ9', 'Foco de Dengue', 'Resolvido');

    expect(expoNotifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: {
        title: 'Denúncia atualizada',
        body: 'Foco de Dengue (#SOS-2026-XYZ9) agora está: Resolvido',
      },
      trigger: null,
    });

    (expoNotifications.scheduleNotificationAsync as jest.Mock).mockRejectedValueOnce(new Error('schedule fail'));
    await expect(
      notificationsLib.notificarMudancaStatus('SOS-2026-XYZ9', 'Foco de Dengue', 'Resolvido')
    ).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalled();
  });
});
