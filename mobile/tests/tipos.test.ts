/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { infoTipo, tipoCanonico, TIPOS_DENUNCIA } from '../src/lib/tipos.ts';

const ESPERADOS = [
  'Poda de Árvore / Árvore Caída',
  'Calçada Irregular',
  'Foco de Dengue / Água Parada',
  'Sinalização Danificada',
  'Limpeza de Bueiro (Boca de Lobo)',
  'Manutenção de Parques e Praças',
  'Animal de Grande Porte Solto',
  'Poluição Sonora (Comercial/Obras)',
  'Vazamento de Água Potável',
  'Terreno Baldio Sujo',
  "Falta D'Água",
  'Descarte Irregular de Lixo',
  'Buraco na Via',
  'Iluminação Pública',
  'Alagamento / Esgoto',
  'Outro',
];

test('lista canônica igual à do contrato', () => {
  assert.deepEqual([...TIPOS_DENUNCIA], ESPERADOS);
});

test('rótulos antigos são reconhecidos', () => {
  assert.equal(tipoCanonico('Foco de Dengue'), 'Foco de Dengue / Água Parada');
  assert.equal(tipoCanonico("Falta D'água"), "Falta D'Água");
  assert.equal(tipoCanonico('Falta D’água'), "Falta D'Água");
  assert.equal(tipoCanonico('Alagamento'), 'Alagamento / Esgoto');
  assert.equal(tipoCanonico('buraco na via'), 'Buraco na Via');
});

test('tipo desconhecido é preservado e usa a aparência de Outro', () => {
  assert.equal(tipoCanonico('Algo Novo'), 'Algo Novo');
  assert.deepEqual(infoTipo('Algo Novo'), infoTipo('Outro'));
});

test('nomes de propriedades de objeto não quebram a busca', () => {
  for (const nome of ['constructor', '__proto__', 'toString']) {
    assert.equal(tipoCanonico(nome), nome);
    assert.deepEqual(infoTipo(nome), infoTipo('Outro'));
  }
});

test('todo tipo canônico e antigo tem cor, ícone e nome curto', () => {
  const antigos = ['Foco de Dengue', "Falta D'água", 'Alagamento'];
  for (const tipo of [...ESPERADOS, ...antigos]) {
    const info = infoTipo(tipo);
    assert.match(info.cor, /^#[0-9A-Fa-f]{6}$/, tipo);
    assert.ok(info.icone.endsWith('-outline'), tipo);
    assert.ok(info.emoji.length > 0, tipo);
    assert.ok(info.curto.length > 0, tipo);
  }
  assert.deepEqual(infoTipo('Foco de Dengue'), infoTipo('Foco de Dengue / Água Parada'));
});
