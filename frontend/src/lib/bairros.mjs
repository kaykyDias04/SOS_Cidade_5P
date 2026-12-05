// Agrupamento e geocodificação de bairros para o mapa. O nome do bairro é texto
// livre: por isso as coleções usam Map, nunca objetos comuns como dicionário.

/** @param {string} nome */
export function chaveBairro(nome) {
  return nome.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * @template {{ bairroOcorrencia?: string | null }} T
 * @param {T[]} denuncias
 * @returns {Map<string, { bairro: string, denuncias: T[] }>}
 */
export function agruparPorBairro(denuncias) {
  /** @type {Map<string, { bairro: string, denuncias: T[] }>} */
  const grupos = new Map();
  for (const denuncia of denuncias) {
    const bairro = denuncia.bairroOcorrencia?.trim();
    if (!bairro) continue;
    const chave = chaveBairro(bairro);
    const grupo = grupos.get(chave);
    if (grupo) grupo.denuncias.push(denuncia);
    else grupos.set(chave, { bairro, denuncias: [denuncia] });
  }
  return grupos;
}

/**
 * Geocodificador com cache (inclusive de falhas), prazo por consulta e cancelamento.
 * @param {{ fetchImpl?: (url: string, init: { signal: AbortSignal }) => Promise<{ ok: boolean, json: () => Promise<any> }>, timeoutMs?: number }} [opcoes]
 */
export function criarGeocodificador({ fetchImpl = (url, init) => fetch(url, init), timeoutMs = 8000 } = {}) {
  /** @type {Map<string, [number, number] | null>} */
  const cache = new Map();

  return {
    /** @param {string} bairro */
    emCache: (bairro) => cache.has(chaveBairro(bairro)),

    /** @param {string} bairro */
    consultar: (bairro) => cache.get(chaveBairro(bairro)) ?? null,

    /**
     * @param {string} bairro
     * @param {{ signal?: AbortSignal }} [opcoes]
     * @returns {Promise<[number, number] | null>}
     */
    async geocodificar(bairro, { signal } = {}) {
      const chave = chaveBairro(bairro);
      if (cache.has(chave)) return cache.get(chave) ?? null;
      if (signal?.aborted) return null;

      const controle = new AbortController();
      const cancelar = () => controle.abort();
      signal?.addEventListener('abort', cancelar, { once: true });
      const prazo = setTimeout(cancelar, timeoutMs);

      /** @type {[number, number] | null} */
      let coordenadas = null;
      try {
        const consulta = encodeURIComponent(`${bairro}, Recife, Pernambuco, Brazil`);
        const resposta = await fetchImpl(
          `https://nominatim.openstreetmap.org/search?format=json&q=${consulta}&limit=1`,
          { signal: controle.signal },
        );
        if (resposta.ok) {
          const [primeiro] = await resposta.json();
          const lat = Number.parseFloat(primeiro?.lat);
          const lon = Number.parseFloat(primeiro?.lon);
          if (Number.isFinite(lat) && Number.isFinite(lon)) coordenadas = [lat, lon];
        }
      } catch {
        // Cancelado por quem chamou: não é falha do bairro, não vai para o cache.
        if (signal?.aborted) return null;
      } finally {
        clearTimeout(prazo);
        signal?.removeEventListener('abort', cancelar);
      }
      cache.set(chave, coordenadas);
      return coordenadas;
    },
  };
}
