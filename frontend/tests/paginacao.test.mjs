import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscarTodasAsPaginas } from '../src/lib/paginacao.mjs';

const banco = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
const servidor = (itens, { teto = 500, meta = true } = {}) => {
  const chamadas = [];
  const buscar = async (page, limit) => {
    chamadas.push({ page, limit });
    const l = Math.min(limit, teto);
    const data = itens.slice((page - 1) * l, page * l);
    return meta ? { data, meta: { total: itens.length, page, limit: l } } : { data };
  };
  return { buscar, chamadas };
};

test('UN-WEBPAG-01: percorre todas as páginas', async () => {
  const s = servidor(banco(1203));
  assert.equal((await buscarTodasAsPaginas(s.buscar)).length, 1203);
  assert.deepEqual(s.chamadas.map((c) => c.page), [1, 2, 3]);
});

test('UN-WEBPAG-02: respeita um teto menor aplicado pelo servidor', async () => {
  const s = servidor(banco(250), { teto: 100 });
  assert.equal((await buscarTodasAsPaginas(s.buscar)).length, 250);
});

test('UN-WEBPAG-03: sem meta, para na página incompleta; não duplica ids', async () => {
  const s = servidor(banco(7), { meta: false });
  assert.equal((await buscarTodasAsPaginas(s.buscar, { limite: 3 })).length, 7);
  const repetido = async (page) => ({ data: page === 1 ? [{ id: 1 }, { id: 2 }] : [{ id: 2 }, { id: 3 }], meta: { total: 4, limit: 2 } });
  const r = await buscarTodasAsPaginas(async (page) => (page > 2 ? { data: [], meta: { total: 4, limit: 2 } } : repetido(page)), { limite: 2 });
  assert.deepEqual(r.map((x) => x.id), [1, 2, 3]);
});

test('UN-WEBPAG-04: não trunca em silêncio quando passa do limite de segurança', async () => {
  const s = servidor(banco(10));
  await assert.rejects(buscarTodasAsPaginas(s.buscar, { limite: 2, maxPaginas: 3 }), /registros/);
});
