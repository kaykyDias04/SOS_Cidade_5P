/**
 * Itens não lidos que ainda não tinham sido vistos nesta sessão.
 * `vistos` nulo indica a primeira carga, que não gera aviso no aparelho.
 */
export function novasNaoLidas<T extends { id: number; lida: boolean }>(
  vistos: ReadonlySet<number> | null,
  lista: T[]
): T[] {
  if (!vistos) return [];
  return lista.filter((n) => !n.lida && !vistos.has(n.id));
}
