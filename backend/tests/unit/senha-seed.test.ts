import { senhaDeSeed } from '../../src/config/senha-seed';

const env = (url: string, extra: Record<string, string> = {}) => ({ DATABASE_URL: url, ...extra });
const NEON = 'postgresql://u:p@ep-exemplo.us-east-1.aws.neon.tech/neondb';

describe('senhaDeSeed', () => {
  it.each([
    'postgresql://u:p@localhost:5432/soscidade',
    'postgresql://u:p@127.0.0.1:5432/soscidade',
    'postgresql://u:p@db:5432/soscidade?schema=public',
  ])('UN-SEED-01: banco local usa a senha padrão (%s)', (url) => {
    expect(senhaDeSeed('SEED_X', 'padrao-local', env(url))).toBe('padrao-local');
  });

  it('UN-SEED-02: banco remoto sem a variável é recusado', () => {
    expect(() => senhaDeSeed('SEED_X', 'padrao-local', env(NEON))).toThrow('SEED_X');
  });

  it('UN-SEED-03: a variável informada vale em qualquer banco, se tiver 8 caracteres', () => {
    expect(senhaDeSeed('SEED_X', 'padrao-local', env(NEON, { SEED_X: 'Outra@Senha1' }))).toBe('Outra@Senha1');
    expect(() => senhaDeSeed('SEED_X', 'padrao-local', env(NEON, { SEED_X: 'curta' }))).toThrow('8 caracteres');
  });
});
