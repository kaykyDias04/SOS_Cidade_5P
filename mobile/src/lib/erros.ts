// Mensagens de erro mostradas ao usuário. Nunca incluem o endereço da API.

export const MENSAGEM_SEM_CONEXAO = 'Não foi possível conectar ao servidor. Verifique sua conexão.';

const CONTEM_ENDERECO = /https?:\/\/|localhost|\b\d{1,3}(\.\d{1,3}){3}\b/i;

function mensagemPadrao(status: number): string {
  if (status === 401) return 'Sua sessão expirou. Entre novamente.';
  if (status === 403) return 'Você não tem permissão para esta ação.';
  if (status === 404) return 'Registro não encontrado.';
  if (status === 413) return 'Os dados enviados são grandes demais.';
  if (status === 429) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  if (status >= 500) return 'Erro no servidor. Tente novamente em instantes.';
  return 'Não foi possível concluir a operação.';
}

export function mensagemDeErro(status: number, corpo: unknown): string {
  const campos = (corpo ?? {}) as { error?: unknown; message?: unknown };
  const texto = [campos.error, campos.message].find(
    (v): v is string => typeof v === 'string' && v.trim() !== ''
  );
  if (!texto || CONTEM_ENDERECO.test(texto)) return mensagemPadrao(status);
  return texto;
}
