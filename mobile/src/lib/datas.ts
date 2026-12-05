// Datas da denúncia. Registros novos usam YYYY-MM-DD; antigos podem usar dd/mm/aaaa.
// Nunca passamos a data da ocorrência por `new Date(string)`: "2026-03-10" seria
// lido como meia-noite UTC e apareceria como dia 09 em Recife.

export interface DataCivil {
  ano: number;
  mes: number;
  dia: number;
}

const dois = (n: number) => String(n).padStart(2, '0');

function dataValida(ano: number, mes: number, dia: number): DataCivil | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  const existe =
    d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
  return existe ? { ano, mes, dia } : null;
}

export function lerData(valor: string | null | undefined): DataCivil | null {
  const texto = (valor ?? '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(texto);
  if (iso) return dataValida(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
  if (br) return dataValida(Number(br[3]), Number(br[2]), Number(br[1]));
  return null;
}

const emBr = ({ ano, mes, dia }: DataCivil) => `${dois(dia)}/${dois(mes)}/${ano}`;

/** Data da ocorrência em dd/mm/aaaa. Texto irreconhecível é mostrado como veio. */
export function formatarData(valor: string | null | undefined): string {
  const data = lerData(valor);
  if (data) return emBr(data);
  return valor?.trim() || '—';
}

/** Instante com fuso (createdAt, updatedAt) exibido no dia local do aparelho. */
export function formatarInstante(valor: string | null | undefined): string {
  const d = new Date(valor ?? '');
  if (Number.isNaN(d.getTime())) return '—';
  return emBr({ ano: d.getFullYear(), mes: d.getMonth() + 1, dia: d.getDate() });
}

/** Formato de envio à API (YYYY-MM-DD) ou null se a data não existir. */
export function paraDataIso(valor: string | null | undefined): string | null {
  const data = lerData(valor);
  return data ? `${data.ano}-${dois(data.mes)}-${dois(data.dia)}` : null;
}

export function hojeBr(agora: Date = new Date()): string {
  return emBr({ ano: agora.getFullYear(), mes: agora.getMonth() + 1, dia: agora.getDate() });
}
