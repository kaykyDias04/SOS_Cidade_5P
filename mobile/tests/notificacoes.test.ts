/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { novasNaoLidas } from '../src/lib/notificacoesRegra.ts';

const n = (id: number, lida = false) => ({ id, lida });

test('primeira carga não dispara aviso no aparelho', () => {
  assert.deepEqual(novasNaoLidas(null, [n(1), n(2)]), []);
});

test('avisa só itens novos e não lidos', () => {
  assert.deepEqual(novasNaoLidas(new Set([1]), [n(1), n(2), n(3, true)]), [n(2)]);
  assert.deepEqual(novasNaoLidas(new Set([1, 2]), [n(1), n(2)]), []);
});
