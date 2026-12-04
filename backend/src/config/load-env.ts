import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

const BACKEND_DIR = path.resolve(__dirname, '../..');
const REPO_ROOT_DIR = path.resolve(BACKEND_DIR, '..');

/**
 * Carrega variáveis de ambiente em ordem determinística sem sobrescrever
 * variáveis já definidas no ambiente do processo:
 *   1. backend/.env (prioridade para o serviço backend)
 *   2. .env na raiz do repositório (fallback centralizado)
 */
export function loadEnvFiles(
  backendDir: string = BACKEND_DIR,
  rootDir: string = REPO_ROOT_DIR
): string[] {
  const loaded: string[] = [];
  const candidates = [path.join(backendDir, '.env'), path.join(rootDir, '.env')];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
      loaded.push(envPath);
    }
  }

  return loaded;
}

loadEnvFiles();
