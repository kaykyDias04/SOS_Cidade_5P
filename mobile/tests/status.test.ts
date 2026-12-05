/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configSituacao, isEmAndamento, isFinalizada, normalizarSituacao, SITUACOES } from '../src/lib/status.ts';

test('situações canônicas oferecidas pelo app', () => {
  assert.deepEqual([...SITUACOES], ['Em Andamento', 'Finalizada']);
});

test('dados antigos são normalizados sem depender de caixa', () => {
  assert.equal(normalizarSituacao('Resolvido'), 'Finalizada');
  assert.equal(normalizarSituacao('RESOLVIDO'), 'Finalizada');
  assert.equal(normalizarSituacao(' finalizada '), 'Finalizada');
  assert.equal(normalizarSituacao('Em andamento'), 'Em Andamento');
  assert.equal(normalizarSituacao('EM_ANDAMENTO'), 'Em Andamento');
});

test('situação desconhecida ou ausente não é inventada', () => {
  assert.equal(normalizarSituacao('Pendente'), 'Pendente');
  assert.equal(normalizarSituacao(undefined), '');
  assert.equal(isFinalizada(undefined), false);
  assert.equal(isEmAndamento('Pendente'), false);
});

test('resolvido conta como finalizada', () => {
  assert.equal(isFinalizada('resolvido'), true);
  assert.equal(isFinalizada('Finalizada'), true);
  assert.equal(isFinalizada('Em Andamento'), false);
  assert.equal(isEmAndamento('em andamento'), true);
});

test('aparência usa o rótulo canônico', () => {
  assert.equal(configSituacao('Resolvido').label, 'Finalizada');
  assert.equal(configSituacao('em andamento').label, 'Em Andamento');
  assert.equal(configSituacao('Pendente').label, 'Pendente');
  assert.equal(configSituacao('').label, 'Sem status');
  assert.deepEqual(configSituacao('resolvido'), configSituacao('Finalizada'));
});
