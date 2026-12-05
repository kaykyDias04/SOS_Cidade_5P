import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidirRota, lerSessao, sessaoInvalida } from '../src/lib/sessao.mjs';

const jwt = (payload) =>
  ['{"alg":"HS256"}', JSON.stringify(payload), 'assinatura']
    .map((parte) => Buffer.from(parte).toString('base64url'))
    .join('.');
const agora = Date.parse('2026-12-04T12:00:00Z');
const exp = agora / 1000 + 3600;

test('UN-WEBSES-01: o papel vem do payload do JWT', () => {
  assert.deepEqual(lerSessao(jwt({ id: 1, role: 'GESTOR', email: 'joão@sos.com', exp }), agora), { role: 'GESTOR' });
  assert.deepEqual(lerSessao(jwt({ id: 2, role: 'DENUNCIANTE', exp }), agora), { role: 'DENUNCIANTE' });
});

test('UN-WEBSES-02: token ausente, quebrado, vencido ou sem papel conhecido não é sessão', () => {
  for (const token of [undefined, '', 'abc', 'a.b.c', jwt({ role: 'ADMIN', exp }), jwt({ exp }), jwt({ role: 'GESTOR', exp: exp - 7200 })]) {
    assert.equal(lerSessao(token, agora), null);
  }
});

test('UN-WEBSES-03: rotas protegidas por perfil, incluindo /gestores', () => {
  const gestor = { role: 'GESTOR' };
  const cidadao = { role: 'DENUNCIANTE' };
  assert.equal(decidirRota('/gestores', null), '/login');
  assert.equal(decidirRota('/gestores', cidadao), '/homepage-denunciante');
  assert.equal(decidirRota('/dashboard', cidadao), '/homepage-denunciante');
  assert.equal(decidirRota('/gestores', gestor), null);
  assert.equal(decidirRota('/nova-denuncia', gestor), '/denuncias-recentes');
  assert.equal(decidirRota('/login', gestor), '/denuncias-recentes');
  assert.equal(decidirRota('/', cidadao), '/homepage-denunciante');
  assert.equal(decidirRota('/login', null), null);
});

test('UN-WEBSES-04: só 401 ou 403 marcado encerram a sessão, nunca o próprio login', () => {
  assert.equal(sessaoInvalida({ endpoint: '/denuncias', status: 401 }), true);
  assert.equal(sessaoInvalida({ endpoint: '/denuncias', status: 403, cabecalho: '1' }), true);
  assert.equal(sessaoInvalida({ endpoint: '/denuncias', status: 403, cabecalho: null }), false);
  assert.equal(sessaoInvalida({ endpoint: '/auth/login', status: 401 }), false);
  assert.equal(sessaoInvalida({ endpoint: '/auth/logout', status: 401 }), false);
  assert.equal(sessaoInvalida({ endpoint: '/denuncias', status: 500 }), false);
});
