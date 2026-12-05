/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarData, formatarInstante, hojeBr, lerData, paraDataIso } from '../src/lib/datas.ts';

// Fuso de Recife: é onde `new Date('2026-03-10')` volta um dia.
process.env.TZ = 'America/Recife';

test('lê ISO e dd/mm/aaaa como o mesmo dia', () => {
  const esperado = { ano: 2026, mes: 3, dia: 10 };
  assert.deepEqual(lerData('2026-03-10'), esperado);
  assert.deepEqual(lerData('10/03/2026'), esperado);
  assert.deepEqual(lerData('2026-03-10T00:00:00.000Z'), esperado);
  assert.deepEqual(lerData(' 10/3/2026 '), esperado);
});

test('recusa datas inexistentes e texto solto', () => {
  assert.equal(lerData('2026-02-31'), null);
  assert.equal(lerData('31/04/2026'), null);
  assert.equal(lerData('2026-13-01'), null);
  assert.equal(lerData('ontem'), null);
  assert.equal(lerData('2026-03-10abc'), null);
  assert.equal(lerData(''), null);
  assert.equal(lerData(undefined), null);
});

test('29 de fevereiro só em ano bissexto', () => {
  assert.notEqual(lerData('29/02/2028'), null);
  assert.equal(lerData('29/02/2026'), null);
});

test('exibe dd/mm/aaaa sem deslocar o fuso', () => {
  assert.equal(formatarData('2026-01-01'), '01/01/2026');
  assert.equal(formatarData('01/01/2026'), '01/01/2026');
  assert.equal(formatarData('sem data'), 'sem data');
  assert.equal(formatarData(null), '—');
});

test('instantes (createdAt) são exibidos no dia local', () => {
  assert.equal(formatarInstante('2026-03-10T15:00:00.000Z'), '10/03/2026');
  assert.equal(formatarInstante('2026-03-10T01:00:00.000Z'), '09/03/2026');
  assert.equal(formatarInstante('x'), '—');
  assert.equal(formatarInstante(undefined), '—');
});

test('envio sempre em YYYY-MM-DD', () => {
  assert.equal(paraDataIso('05/09/2026'), '2026-09-05');
  assert.equal(paraDataIso('2026-09-05'), '2026-09-05');
  assert.equal(paraDataIso('99/99/2026'), null);
});

test('data de hoje usa o calendário local', () => {
  // 23h30 em Recife já é o dia seguinte em UTC
  assert.equal(hojeBr(new Date(2026, 2, 10, 23, 30)), '10/03/2026');
});
