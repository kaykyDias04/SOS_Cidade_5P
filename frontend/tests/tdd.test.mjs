import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateDescription, protocoloDaResposta } from '../src/lib/validation.mjs';
import { montarPayloadDenuncia } from '../src/lib/denuncia.mjs';

// TDD-01: validateDescription() — escrito antes da implementação da função
test('TDD-01a: validateDescription retorna false para descrição com menos de 20 caracteres', () => {
  assert.equal(validateDescription('Buraco grande'), false);
  assert.equal(validateDescription('x'.repeat(5001)), false);
});

test('TDD-01b: validateDescription retorna true para descrição com 20 ou mais caracteres', () => {
  assert.equal(validateDescription('Buraco grande na rua'), true);
});

// TDD-02: o protocolo é gerado pelo servidor; o navegador não inventa nem envia.
test('TDD-02a: o protocolo exibido é o devolvido pelo servidor, no formato SOS-AAAA-XXXXXXXX', () => {
  const protocolo = protocoloDaResposta({ protocolo: 'SOS-2026-AB12CD34' });
  assert.match(protocolo, /^SOS-\d{4}-[A-Z0-9]{8}$/);
  assert.equal(protocoloDaResposta({}), null);
  assert.equal(protocoloDaResposta(undefined), null);
});

test('TDD-02b: o envio da denúncia não leva protocolo nem outros campos controlados pelo servidor', () => {
  const payload = montarPayloadDenuncia(
    { tipoDenuncia: 'Buraco na Via', isAnonima: true, bairro: 'Pina', descricao: 'Descrição' },
    [],
  );
  assert.deepEqual(Object.keys(payload).sort(), [
    'bairroOcorrencia', 'dataOcorrencia', 'descricaoOcorrencia', 'identificacao', 'tipoDenuncia',
  ]);
});
