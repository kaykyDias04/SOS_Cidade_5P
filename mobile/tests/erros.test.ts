/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MENSAGEM_SEM_CONEXAO, mensagemDeErro } from '../src/lib/erros.ts';

test('usa a mensagem do servidor', () => {
  assert.equal(mensagemDeErro(400, { error: 'E-mail inválido' }), 'E-mail inválido');
  assert.equal(mensagemDeErro(400, { message: 'Senha curta' }), 'Senha curta');
});

test('429 tem mensagem própria quando o servidor não explica', () => {
  assert.match(mensagemDeErro(429, {}), /tentativas/i);
});

test('mensagens genéricas em português para o resto', () => {
  assert.match(mensagemDeErro(403, null), /permissão/i);
  assert.match(mensagemDeErro(404, {}), /não encontrado/i);
  assert.match(mensagemDeErro(500, { error: { stack: 'x' } }), /servidor/i);
  assert.match(mensagemDeErro(401, {}), /sessão/i);
});

test('nunca expõe endereço da API', () => {
  const m = mensagemDeErro(502, { error: 'falha em https://api.exemplo.com/denuncias?x=1 agora' });
  assert.doesNotMatch(m, /https?:|exemplo\.com/);
  assert.doesNotMatch(MENSAGEM_SEM_CONEXAO, /https?:|localhost/);
});
