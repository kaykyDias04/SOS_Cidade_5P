import fs from 'fs';
import os from 'os';
import path from 'path';
import { loadEnvFiles } from '../../src/config/load-env';

describe('config/load-env: precedência backend/.env -> .env raiz sem sobrescrever process.env', () => {
  const trackedKeys = ['TEST_LOAD_ENV_SHARED', 'TEST_LOAD_ENV_ROOT_ONLY', 'TEST_LOAD_ENV_PRESET'];
  const originalValues: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of trackedKeys) {
      originalValues[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of trackedKeys) {
      if (originalValues[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalValues[key];
      }
    }
  });

  it('carrega backend/.env com prioridade e usa .env da raiz como fallback sem sobrescrever env existente', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sos-load-env-'));
    const tmpBackend = path.join(tmpRoot, 'backend');
    fs.mkdirSync(tmpBackend, { recursive: true });

    try {
      fs.writeFileSync(
        path.join(tmpRoot, '.env'),
        'TEST_LOAD_ENV_SHARED=from_root\nTEST_LOAD_ENV_ROOT_ONLY=only_in_root\nTEST_LOAD_ENV_PRESET=from_root\n',
        'utf8'
      );
      fs.writeFileSync(
        path.join(tmpBackend, '.env'),
        'TEST_LOAD_ENV_SHARED=from_backend\nTEST_LOAD_ENV_PRESET=from_backend\n',
        'utf8'
      );

      process.env.TEST_LOAD_ENV_PRESET = 'already_set';

      const loaded = loadEnvFiles(tmpBackend, tmpRoot);

      expect(loaded).toEqual([path.join(tmpBackend, '.env'), path.join(tmpRoot, '.env')]);
      expect(process.env.TEST_LOAD_ENV_SHARED).toBe('from_backend');
      expect(process.env.TEST_LOAD_ENV_ROOT_ONLY).toBe('only_in_root');
      expect(process.env.TEST_LOAD_ENV_PRESET).toBe('already_set');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
