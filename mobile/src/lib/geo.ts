// Posições no mapa. A API não guarda coordenadas, então o ponto é aproximado
// pelo bairro e precisa ser sempre o mesmo a cada renderização.

export interface Coordenadas {
  latitude: number;
  longitude: number;
}

export const CENTRO_RECIFE: Coordenadas = { latitude: -8.0578, longitude: -34.9029 };

const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

const CONHECIDOS = new Map<string, Coordenadas>(
  (
    [
      ['Boa Viagem', -8.1192, -34.9011],
      ['Recife Antigo', -8.0628, -34.8711],
      ['Casa Amarela', -8.0242, -34.9202],
      ['Aflitos', -8.0492, -34.9002],
      ['Graças', -8.0532, -34.9042],
      ['Espinheiro', -8.0452, -34.9022],
      ['Torre', -8.0782, -34.9102],
      ['Boa Vista', -8.0648, -34.8831],
      ['Água Fria', -7.9972, -34.9202],
      ['Várzea', -8.0552, -34.9502],
    ] as const
  ).map(([nome, latitude, longitude]) => [normalizar(nome), { latitude, longitude }])
);

// FNV-1a de 32 bits.
function hash(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function deslocar(base: Coordenadas, semente: string, raio: number): Coordenadas {
  const h = hash(semente);
  const fracao = (parte: number) => (parte / 0xffff) * 2 - 1; // -1 a 1
  return {
    latitude: base.latitude + fracao(h & 0xffff) * raio,
    longitude: base.longitude + fracao(h >>> 16) * raio,
  };
}

export function coordenadasDoBairro(bairro: string | null | undefined): Coordenadas {
  const nome = normalizar(bairro ?? '');
  const exato = CONHECIDOS.get(nome);
  if (exato) return exato;
  // Nome conhecido dentro de um texto maior, sempre como palavra inteira
  // ("Torreão" não é "Torre").
  for (const [conhecido, coords] of CONHECIDOS) {
    if (new RegExp(`(^|[^a-z])${conhecido}($|[^a-z])`).test(nome)) return coords;
  }
  return deslocar(CENTRO_RECIFE, nome, 0.03);
}

/** Pequeno afastamento fixo por denúncia para os marcadores do bairro não se sobreporem. */
export function coordenadasDaDenuncia(bairro: string | null | undefined, id: number): Coordenadas {
  return deslocar(coordenadasDoBairro(bairro), `denuncia-${id}`, 0.0015);
}
