const BANCO_LOCAL = /@(localhost|127\.0\.0\.1|\[::1\]|db|postgres)(:\d+)?\//i;

/**
 * Senha das contas criadas pelos seeds. A senha padrão (pública, está no repositório)
 * só vale para banco local; em qualquer outro a variável de ambiente é obrigatória.
 */
export function senhaDeSeed(variavel: string, padraoLocal: string, env: NodeJS.ProcessEnv = process.env): string {
  const informada = env[variavel];
  if (informada) {
    if (informada.length < 8) throw new Error(`${variavel} deve ter ao menos 8 caracteres.`);
    return informada;
  }
  if (BANCO_LOCAL.test(env.DATABASE_URL ?? '')) return padraoLocal;
  throw new Error(`Banco não local: defina ${variavel} antes de rodar o seed.`);
}
