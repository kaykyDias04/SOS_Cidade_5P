export {
  arredondar,
  calcularCorrelacaoPearson,
  ehDenunciaSensivelClima,
  formatarDataRecife,
  formatarDataUtcIso,
  normalizarDataOcorrencia,
} from './clima-analytics';

export class SqlInseguroError extends Error {
  readonly status = 400;
  readonly code = 'UNSAFE_SQL';

  constructor(message: string) {
    super(message);
    this.name = 'SqlInseguroError';
  }
}

export const TABELAS_PERMITIDAS_IA = new Set(['clima_historico', 'vw_denuncias_clima']);

const DOLLAR_QUOTE_PATTERN = /\$[A-Za-z0-9_\u0080-\uFFFF]*\$/;
const ESCAPE_OR_UNICODE_LITERAL_PATTERN = /(?:^|[^A-Za-z0-9_])(?:E|U&)\s*['"]/i;

const PALAVRAS_PROIBIDAS =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|GRANT|REVOKE|CREATE|REPLACE|COPY|EXECUTE|EXEC|CALL|DO|SET|RESET|LOCK|VACUUM|ANALYZE|COMMENT|SECURITY|LISTEN|NOTIFY|PREPARE|DEALLOCATE|INTO|MERGE|SHOW|EXPLAIN|RETURNING|TABLE|LATERAL)\b/i;

const FUNCOES_PERIGOSAS =
  /\b([a-z0-9_]*_to_xml[a-z0-9_]*|[a-z0-9_]*_and_xmlschema|xmltable|xpath|pg_[a-z0-9_]*|lo_[a-z0-9_]*|dblink[a-z0-9_]*|current_setting|set_config)\b/i;

const SCHEMAS_PROIBIDOS = /\b(pg_catalog|information_schema|pg_toast|pg_temp)\b/i;

const TERMINADORES_FROM = new Set([
  'WHERE',
  'GROUP',
  'HAVING',
  'ORDER',
  'LIMIT',
  'OFFSET',
  'FETCH',
  'UNION',
  'INTERSECT',
  'EXCEPT',
  'WINDOW',
  'FOR',
]);

const FUNCOES_COM_FROM_INTERNO = new Set(['EXTRACT', 'TRIM', 'SUBSTRING', 'OVERLAY']);

function removerLiteraisString(sql: string): string {
  // Só chamado após bloquear dollar-quotes ($tag$), barra invertida (\) e prefixos E'/U&'
  return sql.replace(/'(?:''|[^'])*'/g, "''");
}

function possuiCommaJoinEmFrom(sqlSemStrings: string): boolean {
  const tokens = sqlSemStrings.match(/\(|\)|,|"[^"]*"|[a-zA-Z_][a-zA-Z0-9_]*/g);
  if (!tokens) return false;

  let depth = 0;
  const fromAtDepth = new Set<number>();
  const ignoreFromAtDepth = new Set<number>();
  let prevWord = '';

  for (const token of tokens) {
    if (token === '(') {
      depth += 1;
      if (FUNCOES_COM_FROM_INTERNO.has(prevWord)) {
        ignoreFromAtDepth.add(depth);
      }
      prevWord = '';
      continue;
    }

    if (token === ')') {
      fromAtDepth.delete(depth);
      ignoreFromAtDepth.delete(depth);
      depth = Math.max(0, depth - 1);
      prevWord = '';
      continue;
    }

    if (token === ',') {
      if (fromAtDepth.has(depth)) {
        return true;
      }
      prevWord = '';
      continue;
    }

    const upper = token.startsWith('"') ? '' : token.toUpperCase();
    if (upper === 'FROM' && !ignoreFromAtDepth.has(depth)) {
      fromAtDepth.add(depth);
    } else if (upper && TERMINADORES_FROM.has(upper)) {
      fromAtDepth.delete(depth);
    }

    prevWord = upper;
  }

  return false;
}

function extrairNomesCTEs(sqlSemStrings: string): Set<string> {
  const ctes = new Set<string>();
  const trimmed = sqlSemStrings.trim();
  if (!/^WITH\b/i.test(trimmed)) return ctes;

  const cteRegex = /(?:^WITH(?:\s+RECURSIVE)?|,)\s*"?([a-zA-Z_][a-zA-Z0-9_]*)"?\s*(?:\([^)]*\))?\s+AS\s*\(/gi;
  let match: RegExpExecArray | null;
  while ((match = cteRegex.exec(trimmed)) !== null) {
    ctes.add(match[1].toLowerCase());
  }
  return ctes;
}

function limparAspasIdentificador(token: string): string {
  return token.replace(/^"|"$/g, '').toLowerCase();
}

export function extrairTabelasReferenciadas(sql: string): Array<{ schema: string | null; tabela: string }> {
  const semStrings = removerLiteraisString(sql);
  const tokens = semStrings.match(/\(|\)|\.|"[^"]*"|[a-zA-Z_][a-zA-Z0-9_]*/g);
  if (!tokens) return [];

  const resultados: Array<{ schema: string | null; tabela: string }> = [];
  let depth = 0;
  const ignoreFromAtDepth = new Set<number>();
  let prevWord = '';

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (token === '(') {
      depth += 1;
      if (FUNCOES_COM_FROM_INTERNO.has(prevWord)) {
        ignoreFromAtDepth.add(depth);
      }
      prevWord = '';
      continue;
    }

    if (token === ')') {
      ignoreFromAtDepth.delete(depth);
      depth = Math.max(0, depth - 1);
      prevWord = '';
      continue;
    }

    if (token === '.') {
      prevWord = '';
      continue;
    }

    const upper = token.startsWith('"') ? '' : token.toUpperCase();
    const ehClausulaTabela =
      upper === 'JOIN' || (upper === 'FROM' && !ignoreFromAtDepth.has(depth));

    if (ehClausulaTabela) {
      let nextIdx = i + 1;
      if (nextIdx < tokens.length && !tokens[nextIdx].startsWith('"') && tokens[nextIdx].toUpperCase() === 'ONLY') {
        nextIdx += 1;
      }

      if (nextIdx < tokens.length && tokens[nextIdx] !== '(' && tokens[nextIdx] !== ')' && tokens[nextIdx] !== '.') {
        const primeiro = limparAspasIdentificador(tokens[nextIdx]);
        if (nextIdx + 2 < tokens.length && tokens[nextIdx + 1] === '.' && tokens[nextIdx + 2] !== '(') {
          const segundo = limparAspasIdentificador(tokens[nextIdx + 2]);
          resultados.push({ schema: primeiro, tabela: segundo });
          i = nextIdx + 2;
        } else {
          resultados.push({ schema: null, tabela: primeiro });
          i = nextIdx;
        }
        prevWord = '';
        continue;
      }
    }

    prevWord = upper;
  }

  return resultados;
}

export function validarSqlSeguro(sqlBruto: string): string {
  if (typeof sqlBruto !== 'string') {
    throw new SqlInseguroError('Consulta SQL inválida.');
  }

  let sql = sqlBruto
    .replace(/```sql/gi, '')
    .replace(/```/g, '')
    .trim();

  if (!sql) {
    throw new SqlInseguroError('Consulta SQL vazia.');
  }

  // Bloqueia comentários SQL antes de qualquer limpeza de strings
  if (/--|\/\*|\*\//.test(sql)) {
    throw new SqlInseguroError('Comentários SQL não são permitidos.');
  }

  // Bloqueia dollar-quoting ($$ ou $tag$) ANTES de remover literais de string
  if (DOLLAR_QUOTE_PATTERN.test(sql)) {
    throw new SqlInseguroError('Blocos dollar-quoted não são permitidos.');
  }

  // Bloqueia barra invertida (\) e literais/identificadores com escape PostgreSQL (E'...', U&'...', U&"...") ANTES de remover literais
  if (sql.includes('\\') || ESCAPE_OR_UNICODE_LITERAL_PATTERN.test(sql)) {
    throw new SqlInseguroError('Strings ou identificadores com escape PostgreSQL (\\, E\', U&\') não são permitidos.');
  }

  // Permite apenas um único ponto-e-vírgula opcional no final
  sql = sql.replace(/;\s*$/, '').trim();
  if (sql.includes(';')) {
    throw new SqlInseguroError('Apenas uma única instrução SELECT é permitida.');
  }

  if (!/^(SELECT|WITH)\b/i.test(sql)) {
    throw new SqlInseguroError('Somente consultas começando por SELECT ou WITH são permitidas.');
  }

  const semStrings = removerLiteraisString(sql);

  if (PALAVRAS_PROIBIDAS.test(semStrings)) {
    throw new SqlInseguroError('Instrução contém comandos DDL/DML ou administrativos proibidos.');
  }

  if (FUNCOES_PERIGOSAS.test(semStrings)) {
    throw new SqlInseguroError('Instrução contém funções ou objetos de sistema não permitidos.');
  }

  if (SCHEMAS_PROIBIDOS.test(semStrings)) {
    throw new SqlInseguroError('Acesso a schemas internos do PostgreSQL não é permitido.');
  }

  if (possuiCommaJoinEmFrom(semStrings)) {
    throw new SqlInseguroError('Comma-joins implícitos na cláusula FROM não são permitidos; utilize JOIN explícito.');
  }

  if (/\b(?:user|denuncia|notificacao|_prisma_migrations)\b/i.test(semStrings)) {
    throw new SqlInseguroError('Acesso a tabelas transacionais ou sensíveis não é permitido.');
  }

  const ctes = extrairNomesCTEs(semStrings);
  const referencias = extrairTabelasReferenciadas(sql);
  const tabelasReais = referencias.filter((ref) => ref.schema !== null || !ctes.has(ref.tabela));

  if (tabelasReais.length === 0) {
    throw new SqlInseguroError('A consulta deve referenciar clima_historico ou vw_denuncias_clima.');
  }

  for (const ref of tabelasReais) {
    if (ref.schema !== null && ref.schema !== 'public') {
      throw new SqlInseguroError(`Schema "${ref.schema}" não permitido.`);
    }
    if (!TABELAS_PERMITIDAS_IA.has(ref.tabela)) {
      throw new SqlInseguroError(`Tabela "${ref.tabela}" não faz parte da lista permitida.`);
    }
  }

  return sql;
}

export function sanitizarValorLinhaSql(valor: unknown): unknown {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'bigint') return Number(valor);
  if (valor instanceof Date) return valor.toISOString();
  if (Array.isArray(valor)) return valor.map(sanitizarValorLinhaSql);
  if (typeof valor === 'object') {
    const obj = valor as Record<string, unknown>;
    if (typeof obj.toNumber === 'function') {
      return (obj.toNumber as () => number)();
    }
    const resultado: Record<string, unknown> = {};
    for (const key of Object.keys(obj)) {
      resultado[key] = sanitizarValorLinhaSql(obj[key]);
    }
    return resultado;
  }
  return valor;
}
