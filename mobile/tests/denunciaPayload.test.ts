/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarNovaDenuncia, motivoImagemInvalida } from '../src/lib/denunciaPayload.ts';

const base = {
  tipoDenuncia: 'Buraco na Via',
  identificacao: true,
  bairro: '  Boa Viagem ',
  descricao: '  Buraco grande na esquina  ',
  data: '10/03/2026',
  imagens: [] as string[],
};
const png = 'data:image/png;base64,AAAA';

test('envia somente os campos do contrato', () => {
  const sujo = { ...base, protocolo: 'X', situacao: 'Finalizada', userId: 9, nomeDenunciante: 'Y' };
  const r = montarNovaDenuncia(sujo);
  assert.ok(r.ok);
  assert.deepEqual(r.payload, {
    tipoDenuncia: 'Buraco na Via',
    identificacao: true,
    bairroOcorrencia: 'Boa Viagem',
    descricaoOcorrencia: 'Buraco grande na esquina',
    dataOcorrencia: '2026-03-10',
    imagens: null,
  });
});

test('aponta cada campo obrigatório', () => {
  const r = montarNovaDenuncia({ ...base, tipoDenuncia: '', bairro: ' ', descricao: '   ', data: '31/02/2026' });
  assert.ok(!r.ok);
  assert.deepEqual(Object.keys(r.erros).sort(), ['bairro', 'data', 'descricao', 'tipo']);
});

test('limites de tamanho e caracteres < >', () => {
  const casos = [
    [{ tipoDenuncia: 'a'.repeat(101) }, 'tipo'],
    [{ bairro: 'a'.repeat(101) }, 'bairro'],
    [{ bairro: '<script>' }, 'bairro'],
    [{ tipoDenuncia: 'a>b' }, 'tipo'],
    [{ descricao: 'a'.repeat(5001) }, 'descricao'],
    [{ descricao: 'curta' }, 'descricao'],
    [{ imagens: [png, png, png, png, png] }, 'imagens'],
    [{ imagens: ['data:text/html;base64,AAAA'] }, 'imagens'],
  ] as const;
  for (const [mudanca, campo] of casos) {
    const r = montarNovaDenuncia({ ...base, ...mudanca, imagens: [...((mudanca as { imagens?: readonly string[] }).imagens ?? [])] });
    assert.ok(!r.ok, campo);
    assert.ok(r.erros[campo], campo);
  }
});

test('imagens válidas são enviadas', () => {
  const r = montarNovaDenuncia({ ...base, imagens: [png] });
  assert.ok(r.ok);
  assert.deepEqual(r.payload.imagens, [png]);
});

test('imagem acima do limite é recusada', () => {
  const prefixo = 'data:image/jpeg;base64,';
  assert.equal(motivoImagemInvalida(prefixo + 'A'.repeat(7_000_000 - prefixo.length)), null);
  assert.match(motivoImagemInvalida(prefixo + 'A'.repeat(7_000_000)) ?? '', /grande/);
});
