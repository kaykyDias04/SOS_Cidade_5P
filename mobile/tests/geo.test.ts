/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CENTRO_RECIFE, coordenadasDaDenuncia, coordenadasDoBairro } from '../src/lib/geo.ts';

test('bairro desconhecido tem posição estável', () => {
  assert.deepEqual(coordenadasDoBairro('Ibura'), coordenadasDoBairro('Ibura'));
  assert.deepEqual(coordenadasDoBairro('ibura '), coordenadasDoBairro('Ibura'));
  assert.notDeepEqual(coordenadasDoBairro('Ibura'), coordenadasDoBairro('Pina'));
});

test('posição fica perto do centro, inclusive com nomes estranhos', () => {
  for (const nome of ['Ibura', '', 'constructor', '__proto__', 'x'.repeat(100)]) {
    const c = coordenadasDoBairro(nome);
    assert.ok(Math.abs(c.latitude - CENTRO_RECIFE.latitude) <= 0.03, nome);
    assert.ok(Math.abs(c.longitude - CENTRO_RECIFE.longitude) <= 0.03, nome);
  }
});

test('bairro conhecido ignora acento e caixa', () => {
  assert.deepEqual(coordenadasDoBairro('varzea'), coordenadasDoBairro('Várzea'));
  assert.deepEqual(coordenadasDoBairro('Boa Viagem'), { latitude: -8.1192, longitude: -34.9011 });
});

test('Torreão não é confundido com Torre', () => {
  assert.notDeepEqual(coordenadasDoBairro('Torreão'), coordenadasDoBairro('Torre'));
});

test('marcadores do mesmo bairro não ficam empilhados e não pulam', () => {
  const a = coordenadasDaDenuncia('Boa Viagem', 1);
  assert.deepEqual(a, coordenadasDaDenuncia('Boa Viagem', 1));
  assert.notDeepEqual(a, coordenadasDaDenuncia('Boa Viagem', 2));
  assert.ok(Math.abs(a.latitude - -8.1192) <= 0.002);
});
