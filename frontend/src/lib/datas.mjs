// Datas da aplicação: aceita "YYYY-MM-DD" (atual) e "dd/mm/aaaa" (registros antigos)
// sem passar por Date, para o dia não mudar com o fuso. Instantes completos
// (createdAt, por exemplo) são convertidos para o dia no Recife.

const FUSO = 'America/Recife';

const partesNoRecife = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const dois = (n) => String(n).padStart(2, '0');

function dataValida(ano, mes, dia) {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return { ano, mes, dia };
}

/**
 * @param {string | null | undefined} valor
 * @returns {{ ano: number, mes: number, dia: number } | null}
 */
export function parseData(valor) {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (iso) return dataValida(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
  if (br) return dataValida(Number(br[3]), Number(br[2]), Number(br[1]));

  if (/^\d{4}-\d{2}-\d{2}T/.test(texto)) {
    const instante = new Date(texto);
    if (!Number.isNaN(instante.getTime())) return parseData(partesNoRecife.format(instante));
  }
  return null;
}

/**
 * Chave ordenável "YYYY-MM-DD", ou "" quando a data não é reconhecida.
 * @param {string | null | undefined} valor
 */
export function chaveData(valor) {
  const d = parseData(valor);
  return d ? `${d.ano}-${dois(d.mes)}-${dois(d.dia)}` : '';
}

/**
 * Exibe como dd/mm/aaaa. Texto não reconhecido é mostrado como veio.
 * @param {string | null | undefined} valor
 */
export function formatarDataBr(valor) {
  const d = parseData(valor);
  if (d) return `${dois(d.dia)}/${dois(d.mes)}/${d.ano}`;
  return valor || '-';
}

/** Dia de hoje no Recife, em "YYYY-MM-DD". */
export function hojeIsoRecife(agora = new Date()) {
  return partesNoRecife.format(agora);
}
