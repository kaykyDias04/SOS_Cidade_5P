export interface BotaoDeAlerta {
  text: string;
  style?: 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface Ambiente {
  plataforma: string;
  confirmarNoNavegador: (texto: string) => boolean;
  alertar: (titulo: string, mensagem: string, botoes: BotaoDeAlerta[]) => void;
}

export interface Pedido {
  titulo: string;
  mensagem: string;
  acao: string;
  aoConfirmar: () => void;
}

/** No react-native-web o Alert.alert não faz nada, então a confirmação usa a caixa do navegador. */
export function pedirConfirmacao({ titulo, mensagem, acao, aoConfirmar }: Pedido, ambiente: Ambiente): void {
  if (ambiente.plataforma === 'web') {
    if (ambiente.confirmarNoNavegador(`${titulo}\n\n${mensagem}`)) aoConfirmar();
    return;
  }
  ambiente.alertar(titulo, mensagem, [
    { text: 'Cancelar', style: 'cancel' },
    { text: acao, style: 'destructive', onPress: aoConfirmar },
  ]);
}
