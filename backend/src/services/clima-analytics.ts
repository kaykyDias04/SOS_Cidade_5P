const KEYWORDS_SENSIVEIS_CLIMA = [
  'alagamento',
  'esgoto',
  'bueiro',
  'boca de lobo',
  'dengue',
  'agua parada',
  'buraco',
  'arvore',
  'poda',
  'iluminacao',
  'deslizamento',
  'enchente',
  'vazamento',
  'queda de arvore',
];

export function formatarDataRecife(date: Date): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Recife',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function formatarDataUtcIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function ehCalendarioValido(ano: number, mes: number, dia: number): boolean {
  if (ano < 1900 || ano > 2100 || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return false;
  }
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

export function normalizarDataOcorrencia(
  dataOcorrencia: string | null | undefined,
  createdAt: Date | string
): string {
  const bruto = typeof dataOcorrencia === 'string' ? dataOcorrencia.trim() : '';

  const isoMatch = bruto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const ano = Number(isoMatch[1]);
    const mes = Number(isoMatch[2]);
    const dia = Number(isoMatch[3]);
    if (ehCalendarioValido(ano, mes, dia)) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
  }

  const brMatch = bruto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    const dia = Number(brMatch[1]);
    const mes = Number(brMatch[2]);
    const ano = Number(brMatch[3]);
    if (ehCalendarioValido(ano, mes, dia)) {
      return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    }
  }

  const fallbackDate = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (!Number.isNaN(fallbackDate.getTime())) {
    return formatarDataRecife(fallbackDate);
  }

  return formatarDataRecife(new Date());
}

export function calcularCorrelacaoPearson(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 2) {
    return null;
  }

  const n = xs.length;
  const meanX = xs.reduce((acc, v) => acc + v, 0) / n;
  const meanY = ys.reduce((acc, v) => acc + v, 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;

  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denom = Math.sqrt(denX * denY);
  if (denom === 0 || !Number.isFinite(denom)) {
    return null;
  }

  const r = num / denom;
  return Number(Math.max(-1, Math.min(1, r)).toFixed(4));
}

export function ehDenunciaSensivelClima(tipoDenuncia: string | null | undefined): boolean {
  if (!tipoDenuncia) return false;
  const normalizado = tipoDenuncia
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return KEYWORDS_SENSIVEIS_CLIMA.some((kw) => normalizado.includes(kw));
}

export function arredondar(valor: number, casas = 2): number {
  const fator = 10 ** casas;
  return Math.round(valor * fator) / fator;
}
