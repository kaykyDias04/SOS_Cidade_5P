// Carga completa de listagens paginadas ({ data, meta: { total, page, limit } }).

export interface Pagina<T> {
  data: T[];
  meta?: { total?: number; page?: number; limit?: number };
}

export const LIMITE_MAXIMO_PAGINA = 500;
const MAX_PAGINAS = 1000;

export function lerPagina<T>(corpo: unknown): Pagina<T> {
  if (Array.isArray(corpo)) return { data: corpo as T[] };
  if (corpo && Array.isArray((corpo as Pagina<T>).data)) return corpo as Pagina<T>;
  throw new Error('Resposta inesperada do servidor.');
}

export async function carregarTodasPaginas<T extends { id: number }>(
  buscar: (page: number, limit: number) => Promise<Pagina<T>>,
  limite = LIMITE_MAXIMO_PAGINA
): Promise<T[]> {
  const porId = new Map<number, T>();
  for (let page = 1; page <= MAX_PAGINAS; page++) {
    const { data, meta } = await buscar(page, limite);
    const antes = porId.size;
    data.forEach((item) => porId.set(item.id, item));
    // Página vazia ou repetida: não há mais o que buscar.
    if (porId.size === antes) break;
    if (meta?.total !== undefined) {
      if (porId.size >= meta.total) break;
    } else if (data.length < limite) {
      break;
    }
  }
  return [...porId.values()];
}
