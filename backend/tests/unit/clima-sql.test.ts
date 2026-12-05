import { SqlInseguroError, validarSqlSeguro } from '../../src/services/clima-sql';

describe('validarSqlSeguro: tentativas de fuga da lista de tabelas permitidas', () => {
  it.each([
    ['apóstrofo em alias escondendo a tabela User', `SELECT password AS "'" FROM "User" UNION ALL SELECT cidade AS "'" FROM clima_historico`],
    ['apóstrofo em alias escondendo função', `SELECT 1 AS "'", pg_sleep(600), 2 AS "'" FROM clima_historico`],
    ['tabela colada no FROM', `SELECT email FROM"User" UNION ALL SELECT cidade FROM clima_historico`],
    ['join entre parênteses', 'SELECT * FROM (tabela_secreta CROSS JOIN clima_historico) AS t'],
    ['parênteses duplos no FROM', 'SELECT * FROM ((tabela_secreta)) t JOIN clima_historico ON true'],
    ['CTE com o nome da tabela real', 'WITH tabela_secreta AS (SELECT * FROM tabela_secreta) SELECT * FROM tabela_secreta JOIN clima_historico ON true'],
    ['CTE falsa dentro de alias', 'WITH a AS (SELECT 1 AS ", segredo AS (") SELECT * FROM segredo JOIN clima_historico ON true'],
    ['CTE recursiva', 'WITH RECURSIVE r AS (SELECT 1 FROM clima_historico UNION ALL SELECT 1 FROM r) SELECT * FROM r'],
    ['função que esgota memória', "SELECT repeat('a', 900000000) FROM clima_historico"],
    ['função geradora de linhas', 'SELECT generate_series(1, 100000000) FROM clima_historico'],
    ['função qualificada por schema', 'SELECT public.count(*) FROM clima_historico'],
    ['função entre aspas', 'SELECT "pg_sleep"(1) FROM clima_historico'],
    ['função no FROM', 'SELECT * FROM clima_historico JOIN unnest(ARRAY[1]) u ON true'],
    ['usuário do banco', 'SELECT current_user FROM clima_historico'],
    ['aspas sem fechamento', `SELECT "a FROM clima_historico`],
    ['número terminado em ponto antes do FROM', 'SELECT 1. FROM tabela_secreta JOIN clima_historico ON true'],
    ['coluna chamada "as" antes do FROM', 'SELECT x.as FROM tabela_secreta JOIN (SELECT 1 AS "as") x ON true JOIN clima_historico ON true'],
    ['espaço que o PostgreSQL lê como letra', 'SELECT * FROM clima_historico a WHERE, tabela_secreta'],
    ['letra parecida com a de uma palavra-chave', 'SELECT * FROM clima_historico lımıt, tabela_secreta'],
    ['aspas duplicadas dentro de identificador', 'SELECT 1 AS "a""b" FROM clima_historico'],
  ])('UN-SQL-01: bloqueia %s', (_nome, sql) => {
    expect(() => validarSqlSeguro(sql)).toThrow(SqlInseguroError);
  });

  it.each([
    'SELECT ROUND(AVG(temp_media_c)::numeric, 2) AS "Temperatura média" FROM clima_historico',
    "SELECT to_char(data, 'YYYY-MM') AS mes, SUM(precipitacao_mm) AS total FROM clima_historico WHERE data >= CURRENT_DATE - INTERVAL '90 days' GROUP BY 1 ORDER BY 1",
    'SELECT bairro_ocorrencia, COUNT(*) FILTER (WHERE choveu) AS na_chuva FROM vw_denuncias_clima GROUP BY bairro_ocorrencia ORDER BY 2 DESC LIMIT 5',
    'WITH diario(dia, total) AS (SELECT data_referencia, COUNT(*) FROM vw_denuncias_clima GROUP BY data_referencia) SELECT CORR(d.total, c.precipitacao_mm) FROM diario d JOIN clima_historico c ON c.data = d.dia',
    'SELECT data, RANK() OVER (ORDER BY precipitacao_mm DESC) AS posicao FROM clima_historico WHERE precipitacao_mm IS DISTINCT FROM 0',
    'SELECT CAST(AVG(vento_max_kmh) AS numeric(10,2)) FROM (SELECT vento_max_kmh FROM clima_historico) AS t',
    'SELECT AVG(temp_media_c) AS média FROM clima_historico',
    'SELECT temp_max_c * .5 AS metade, 1. AS um FROM clima_historico',
  ])('UN-SQL-02: aceita consulta analítica legítima: %s', (sql) => {
    expect(validarSqlSeguro(sql)).toBe(sql);
  });
});
