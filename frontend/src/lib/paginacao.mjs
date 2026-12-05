/**
 * Junta todas as páginas de uma listagem {data, meta}.
 * @template {{ id: number }} T
 * @param {(pagina: number, limite: number) => Promise<{ data: T[], meta?: { total?: number, limit?: number } }>} buscarPagina
 * @param {{ limite?: number, maxPaginas?: number }} [opcoes]
 * @returns {Promise<T[]>}
 */
export async function buscarTodasAsPaginas(buscarPagina, { limite = 500, maxPaginas = 200 } = {}) {
  /** @type {Map<number, T>} */
  const porId = new Map();
  let lidos = 0;
  for (let pagina = 1; pagina <= maxPaginas; pagina++) {
    const { data, meta } = await buscarPagina(pagina, limite);
    // Inserções durante a leitura deslocam as páginas: o id evita repetidos.
    for (const item of data) porId.set(item.id, item);
    lidos += data.length;

    const total = meta?.total;
    const tamanho = meta?.limit || limite;
    if (data.length === 0 || (typeof total === 'number' ? lidos >= total : data.length < tamanho)) {
      return [...porId.values()];
    }
  }
  throw new Error(`Há mais registros do que esta tela consegue carregar (${porId.size} lidos).`);
}
