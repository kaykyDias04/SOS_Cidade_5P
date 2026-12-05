import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agruparPorBairro, chaveBairro, criarGeocodificador } from '../src/lib/bairros.mjs';

test('UN-WEBMAPA-01: bairros com nomes de propriedades do JavaScript não quebram o mapa', () => {
  const grupos = agruparPorBairro([
    { id: 1, bairroOcorrencia: 'constructor' },
    { id: 2, bairroOcorrencia: '__proto__' },
    { id: 3, bairroOcorrencia: 'Várzea' },
    { id: 4, bairroOcorrencia: ' varzea ' },
    { id: 5, bairroOcorrencia: '' },
  ]);
  assert.equal(grupos.size, 3);
  assert.equal(grupos.get(chaveBairro('Várzea')).denuncias.length, 2);
  assert.equal(grupos.get(chaveBairro('__proto__')).bairro, '__proto__');
});

test('UN-WEBMAPA-02: geocodificação guarda acertos e falhas, sem repetir consulta', async () => {
  let chamadas = 0;
  const geo = criarGeocodificador({
    fetchImpl: async (url) => {
      chamadas++;
      if (url.includes('falha')) throw new Error('rede');
      return { ok: true, json: async () => (url.includes('nada') ? [] : [{ lat: '-8.05', lon: '-34.9' }]) };
    },
  });
  assert.deepEqual(await geo.geocodificar('Pina'), [-8.05, -34.9]);
  assert.deepEqual(await geo.geocodificar('pina'), [-8.05, -34.9]);
  assert.equal(await geo.geocodificar('nada'), null);
  assert.equal(await geo.geocodificar('nada'), null);
  assert.equal(await geo.geocodificar('falha'), null);
  assert.equal(await geo.geocodificar('falha'), null);
  assert.equal(chamadas, 3);
  assert.equal(geo.emCache('falha'), true);
});

const penduraAteAbortar = (_url, { signal }) =>
  new Promise((_, rejeitar) => signal.addEventListener('abort', () => rejeitar(signal.reason), { once: true }));

test('UN-WEBMAPA-03: serviço que não responde expira em vez de carregar para sempre', async () => {
  const geo = criarGeocodificador({ fetchImpl: penduraAteAbortar, timeoutMs: 20 });
  assert.equal(await geo.geocodificar('Pina'), null);
  assert.equal(geo.emCache('Pina'), true);
});

test('UN-WEBMAPA-04: cancelamento interrompe a consulta e não vira falha em cache', async () => {
  const geo = criarGeocodificador({ fetchImpl: penduraAteAbortar, timeoutMs: 5000 });
  const controle = new AbortController();
  const pendente = geo.geocodificar('Pina', { signal: controle.signal });
  controle.abort();
  assert.equal(await pendente, null);
  assert.equal(geo.emCache('Pina'), false);
});
