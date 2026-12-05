/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carregarTodasPaginas, lerPagina } from '../src/lib/paginacao.ts';

const registros = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

function servidor(total: number, teto = 500, comMeta = true) {
  const chamadas: number[] = [];
  const buscar = async (page: number, limit: number) => {
    chamadas.push(page);
    const l = Math.min(limit, teto);
    const data = registros(total).slice((page - 1) * l, page * l);
    return comMeta ? { data, meta: { total, page, limit: l } } : { data };
  };
  return { buscar, chamadas };
}

test('junta todas as páginas', async () => {
  const s = servidor(1201);
  const r = await carregarTodasPaginas(s.buscar);
  assert.equal(r.length, 1201);
  assert.deepEqual(s.chamadas, [1, 2, 3]);
});

test('segue o total quando o servidor impõe um teto menor', async () => {
  const s = servidor(120, 50);
  assert.equal((await carregarTodasPaginas(s.buscar)).length, 120);
});

test('sem meta, para na primeira página incompleta', async () => {
  const s = servidor(700, 500, false);
  assert.equal((await carregarTodasPaginas(s.buscar)).length, 700);
  assert.deepEqual(s.chamadas, [1, 2]);
});

test('base vazia', async () => {
  const s = servidor(0);
  assert.deepEqual(await carregarTodasPaginas(s.buscar), []);
  assert.deepEqual(s.chamadas, [1]);
});

test('não duplica registros nem entra em laço se a página se repete', async () => {
  let n = 0;
  const r = await carregarTodasPaginas(async () => {
    n++;
    return { data: registros(3), meta: { total: 100, page: 1, limit: 500 } };
  });
  assert.equal(r.length, 3);
  assert.equal(n, 2);
});

test('falha de uma página é propagada', async () => {
  await assert.rejects(carregarTodasPaginas(async () => { throw new Error('caiu'); }), /caiu/);
});

test('aceita {data, meta} e lista simples', () => {
  assert.deepEqual(lerPagina([{ id: 1 }]), { data: [{ id: 1 }] });
  assert.deepEqual(lerPagina({ data: [], meta: { total: 0 } }), { data: [], meta: { total: 0 } });
  assert.throws(() => lerPagina({ success: true }), /inesperada/);
});
