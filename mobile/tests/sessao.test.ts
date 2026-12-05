/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deveEncerrarSessao } from '../src/lib/sessao.ts';

const base = { status: 401, cabecalhoSessaoInvalida: null, endpoint: '/denuncias/minhas', tokenUsado: 'a', tokenAtual: 'a' };

test('401 encerra a sessão', () => {
  assert.equal(deveEncerrarSessao(base), true);
});

test('401 sem token salvo também encerra (app acha que está logado)', () => {
  assert.equal(deveEncerrarSessao({ ...base, tokenUsado: null, tokenAtual: null }), true);
});

test('403 só encerra com o cabeçalho X-Session-Invalid: 1', () => {
  assert.equal(deveEncerrarSessao({ ...base, status: 403 }), false);
  assert.equal(deveEncerrarSessao({ ...base, status: 403, cabecalhoSessaoInvalida: '0' }), false);
  assert.equal(deveEncerrarSessao({ ...base, status: 403, cabecalhoSessaoInvalida: '1' }), true);
});

test('outros status não encerram', () => {
  for (const status of [200, 400, 404, 429, 500]) {
    assert.equal(deveEncerrarSessao({ ...base, status, cabecalhoSessaoInvalida: '1' }), false);
  }
});

test('senha errada no login não é sessão expirada', () => {
  assert.equal(deveEncerrarSessao({ ...base, endpoint: '/auth/login' }), false);
  assert.equal(deveEncerrarSessao({ ...base, endpoint: '/auth/logout' }), false);
});

test('resposta atrasada de um token antigo não derruba o novo login', () => {
  assert.equal(deveEncerrarSessao({ ...base, tokenUsado: 'velho', tokenAtual: 'novo' }), false);
});
