import { test } from 'node:test';
import assert from 'node:assert/strict';
import { determineNomeDenunciante, validateStatusUpdate } from '../src/lib/validation.mjs';
import { montarPayloadDenuncia } from '../src/lib/denuncia.mjs';

// ATDD-01: Denúncia anônima deve ocultar identidade do denunciante
// História: Como Denunciante, quero registrar de forma anônima
// Critério de aceitação: coluna Denunciante exibe "Anônimo" na visão do Gestor
test('ATDD-01: denúncia anônima deve exibir "Anônimo" para o Gestor', () => {
  const nome = determineNomeDenunciante({ isAnonima: true, userName: 'Levi Carvalho' });
  assert.equal(nome, 'Anônimo');

  // O formulário envia a escolha como `identificacao`; o nome vem da conta, no servidor.
  const anonima = montarPayloadDenuncia({ tipoDenuncia: 'Buraco na Via', isAnonima: true, bairro: 'Pina', descricao: 'x' });
  assert.equal(anonima.identificacao, false);
  assert.equal('nomeDenunciante' in anonima, false);

  const identificada = montarPayloadDenuncia({ tipoDenuncia: 'Buraco na Via', isAnonima: false, bairro: 'Pina', descricao: 'x' });
  assert.equal(identificada.identificacao, true);
  assert.equal(determineNomeDenunciante({ isAnonima: false, userName: 'Levi Carvalho' }), 'Levi Carvalho');
});

// ATDD-02: Gestor deve conseguir atualizar status para "Finalizada"
// História: Como Gestor, quero atualizar o status das ocorrências
// Critério de aceitação: status deve ser salvo com sucesso pelo perfil Gestor
test('ATDD-02: Gestor deve conseguir atualizar status para "Finalizada"', () => {
  const result = validateStatusUpdate({ perfil: 'GESTOR', newStatus: 'Finalizada', currentStatus: 'Em Andamento' });
  assert.equal(result.valid, true);

  assert.equal(validateStatusUpdate({ perfil: 'DENUNCIANTE', newStatus: 'Finalizada' }).valid, false);
  // Finalizada (inclusive o rótulo antigo "Resolvido") não volta para Em Andamento.
  for (const currentStatus of ['Finalizada', 'finalizada', 'Resolvido']) {
    assert.equal(validateStatusUpdate({ perfil: 'GESTOR', newStatus: 'Em Andamento', currentStatus }).valid, false);
  }
});
