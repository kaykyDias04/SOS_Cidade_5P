import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chaveData, formatarDataBr, hojeIsoRecife } from '../src/lib/datas.mjs';
import {
  TIPOS_DENUNCIA,
  isFinalizada,
  isTipoCritico,
  listaImagens,
  montarPayloadDenuncia,
  normalizarSituacao,
  tipoCanonico,
} from '../src/lib/denuncia.mjs';

test('UN-WEBDATA-01: lê datas ISO e dd/mm/aaaa sem deslocar o dia', () => {
  assert.equal(formatarDataBr('2026-12-01'), '01/12/2026');
  assert.equal(formatarDataBr('01/12/2026'), '01/12/2026');
  assert.equal(chaveData('1/2/2026'), '2026-02-01');
  assert.equal(chaveData('2026-02-01'), '2026-02-01');
});

test('UN-WEBDATA-02: instantes completos são convertidos para o dia no Recife', () => {
  assert.equal(formatarDataBr('2026-12-04T01:30:00.000Z'), '03/12/2026');
});

test('UN-WEBDATA-03: datas impossíveis ou texto livre não viram outra data', () => {
  assert.equal(chaveData('2026-02-31'), '');
  assert.equal(chaveData('ontem'), '');
  assert.equal(formatarDataBr('ontem'), 'ontem');
  assert.equal(formatarDataBr(''), '-');
  assert.equal(formatarDataBr(undefined), '-');
});

test('UN-WEBDATA-04: "hoje" é a data local do Recife em formato ISO', () => {
  assert.equal(hojeIsoRecife(new Date('2026-12-04T02:59:00Z')), '2026-12-03');
  assert.equal(hojeIsoRecife(new Date('2026-12-04T03:00:00Z')), '2026-12-04');
});

test('UN-WEBSIT-01: situação compara sem caixa e trata "Resolvido" como finalizada', () => {
  for (const s of ['Finalizada', 'FINALIZADA', 'Resolvido', ' resolvido ']) {
    assert.equal(isFinalizada(s), true);
    assert.equal(normalizarSituacao(s), 'Finalizada');
  }
  for (const s of ['Em andamento', 'Em Andamento']) {
    assert.equal(isFinalizada(s), false);
    assert.equal(normalizarSituacao(s), 'Em Andamento');
  }
  assert.equal(normalizarSituacao('Outra'), 'Outra');
  assert.equal(normalizarSituacao(undefined), '');
});

test('UN-WEBTIPO-01: lista canônica de tipos, igual à do mobile', () => {
  assert.deepEqual([...TIPOS_DENUNCIA], [
    'Poda de Árvore / Árvore Caída', 'Calçada Irregular', 'Foco de Dengue / Água Parada',
    'Sinalização Danificada', 'Limpeza de Bueiro (Boca de Lobo)', 'Manutenção de Parques e Praças',
    'Animal de Grande Porte Solto', 'Poluição Sonora (Comercial/Obras)', 'Vazamento de Água Potável',
    'Terreno Baldio Sujo', "Falta D'Água", 'Descarte Irregular de Lixo', 'Buraco na Via',
    'Iluminação Pública', 'Alagamento / Esgoto', 'Outro',
  ]);
  assert.equal(isTipoCritico('buraco na via'), true);
  assert.equal(isTipoCritico('Outro'), false);
});

test('UN-WEBFORM-01: corpo da denúncia segue o contrato da API', () => {
  const payload = montarPayloadDenuncia(
    { tipoDenuncia: 'Buraco na Via', isAnonima: false, bairro: ' Pina ', descricao: '  Texto  ' },
    ['data:image/png;base64,AAAA'],
    new Date('2026-12-04T02:00:00Z'),
  );
  assert.deepEqual(payload, {
    tipoDenuncia: 'Buraco na Via',
    identificacao: true,
    bairroOcorrencia: 'Pina',
    descricaoOcorrencia: 'Texto',
    dataOcorrencia: '2026-12-03',
    imagens: ['data:image/png;base64,AAAA'],
  });
});

test('UN-WEBFORM-02: imagens vindas da API aceitam lista ou JSON e ignoram lixo', () => {
  const png = 'data:image/png;base64,AAAA';
  assert.deepEqual(listaImagens([png]), [png]);
  assert.deepEqual(listaImagens(JSON.stringify([png])), [png]);
  assert.deepEqual(listaImagens('{quebrado'), []);
  assert.deepEqual(listaImagens(null), []);
  assert.deepEqual(listaImagens([png, 'javascript:alert(1)', 5]), [png]);
});

test('UN-WEBTIPO-02: rótulos antigos do app são lidos como os atuais', () => {
  assert.equal(tipoCanonico('Foco de Dengue'), 'Foco de Dengue / Água Parada');
  assert.equal(tipoCanonico('Alagamento'), 'Alagamento / Esgoto');
  assert.equal(tipoCanonico("Falta D’água"), "Falta D'Água");
  assert.equal(tipoCanonico(' buraco na via '), 'Buraco na Via');
  assert.equal(tipoCanonico('constructor'), 'constructor');
  assert.equal(tipoCanonico(undefined), '');
  assert.equal(isTipoCritico('Foco de Dengue'), true);
});
