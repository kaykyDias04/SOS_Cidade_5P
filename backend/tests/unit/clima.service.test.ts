jest.mock('../../src/lib/prisma', () => ({ prisma: {} }));
jest.mock('../../src/lib/redis', () => ({
  redisGet: jest.fn(async () => null),
  redisSet: jest.fn(async () => undefined),
  redisDel: jest.fn(async () => undefined),
  redisKeys: jest.fn(async () => []),
}));

import { ClimaRepository } from '../../src/repositories/clima.repository';
import {
  AiUnavailableError,
  ClimaService,
  ClimaValidationError,
} from '../../src/services/clima.service';
import {
  SqlInseguroError,
  calcularCorrelacaoPearson,
  ehDenunciaSensivelClima,
  normalizarDataOcorrencia,
  validarSqlSeguro,
} from '../../src/services/clima-sql';

describe('ClimaService & clima-sql: normalização, Pearson, segurança SQL e assistente IA', () => {
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const originalGeminiModel = process.env.GEMINI_MODEL;

  afterEach(() => {
    if (originalGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalGeminiKey;

    if (originalGeminiModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalGeminiModel;
  });

  it('UN-CLIMA-01: normaliza dataOcorrencia em DD/MM/YYYY, YYYY-MM-DD e usa fallback em createdAt (America/Recife)', () => {
    expect(normalizarDataOcorrencia('05/04/2026', new Date('2026-04-06T01:00:00Z'))).toBe('2026-04-05');
    expect(normalizarDataOcorrencia('2026-09-01', new Date('2026-09-02T10:00:00Z'))).toBe('2026-09-01');
    // 2026-04-06T01:30:00Z em America/Recife (UTC-3) ainda é 2026-04-05 22:30
    expect(normalizarDataOcorrencia('data-invalida', new Date('2026-04-06T01:30:00Z'))).toBe('2026-04-05');
    expect(normalizarDataOcorrencia('31/02/2026', new Date('2026-03-01T15:00:00Z'))).toBe('2026-03-01');
  });

  it('UN-CLIMA-02: calcula correlação de Pearson corretamente e retorna null para amostra insuficiente ou variância zero', () => {
    expect(calcularCorrelacaoPearson([0, 10, 20, 30], [1, 3, 5, 7])).toBe(1);
    expect(calcularCorrelacaoPearson([0, 10, 20, 30], [7, 5, 3, 1])).toBe(-1);
    expect(calcularCorrelacaoPearson([10], [2])).toBeNull();
    expect(calcularCorrelacaoPearson([5, 5, 5], [1, 2, 3])).toBeNull();
  });

  it('UN-CLIMA-03: identifica corretamente categorias sensíveis ao clima', () => {
    expect(ehDenunciaSensivelClima('Alagamento / Esgoto')).toBe(true);
    expect(ehDenunciaSensivelClima('Limpeza de Bueiro (Boca de Lobo)')).toBe(true);
    expect(ehDenunciaSensivelClima('Poda de Árvore / Árvore Caída')).toBe(true);
    expect(ehDenunciaSensivelClima('Foco de Dengue / Água Parada')).toBe(true);
    expect(ehDenunciaSensivelClima('Buraco na Via')).toBe(true);
    expect(ehDenunciaSensivelClima('Poluição Sonora (Comercial/Obras)')).toBe(false);
  });

  it('UN-CLIMA-04: validarSqlSeguro aceita SELECT e WITH apenas sobre clima_historico e vw_denuncias_clima', () => {
    const sql1 = validarSqlSeguro(
      '```sql\nSELECT data, precipitacao_mm FROM clima_historico ORDER BY precipitacao_mm DESC;\n```'
    );
    expect(sql1).toBe('SELECT data, precipitacao_mm FROM clima_historico ORDER BY precipitacao_mm DESC');

    const sql2 = validarSqlSeguro(
      'WITH top_bairros AS (SELECT bairro_ocorrencia, COUNT(*) AS total FROM vw_denuncias_clima WHERE choveu = true GROUP BY bairro_ocorrencia) SELECT * FROM top_bairros ORDER BY total DESC'
    );
    expect(sql2).toContain('FROM vw_denuncias_clima');

    const sql3 = validarSqlSeguro(
      'SELECT c.data, COUNT(v.denuncia_id) FROM public."clima_historico" c LEFT JOIN public.vw_denuncias_clima v ON v.data_referencia = c.data GROUP BY c.data'
    );
    expect(sql3).toContain('public."clima_historico"');
  });

  it('UN-CLIMA-05: validarSqlSeguro bloqueia DDL/DML, múltiplos statements, comentários e funções perigosas', () => {
    const maliciosos = [
      'DELETE FROM clima_historico',
      'DROP TABLE clima_historico',
      'SELECT * FROM clima_historico; DROP TABLE clima_historico',
      'SELECT * FROM clima_historico -- comentario',
      'SELECT * FROM clima_historico /* bloco */',
      'UPDATE clima_historico SET precipitacao_mm = 0',
      'INSERT INTO clima_historico(data) VALUES (NOW())',
      'SELECT pg_read_file(\'/etc/passwd\') FROM clima_historico',
      'SELECT * FROM clima_historico; SELECT 1',
    ];

    for (const q of maliciosos) {
      expect(() => validarSqlSeguro(q)).toThrow(SqlInseguroError);
    }
  });

  it('UN-CLIMA-06: validarSqlSeguro bloqueia tabelas sensíveis (User, Denuncia, Notificacao, information_schema, pg_catalog)', () => {
    const proibidas = [
      'SELECT email, password FROM "User"',
      'SELECT * FROM "Denuncia"',
      'SELECT * FROM "Notificacao"',
      'SELECT * FROM _prisma_migrations',
      'SELECT table_name FROM information_schema.tables',
      'SELECT * FROM pg_catalog.pg_tables',
      'SELECT * FROM clima_historico JOIN "User" u ON true',
    ];

    for (const q of proibidas) {
      expect(() => validarSqlSeguro(q)).toThrow(SqlInseguroError);
    }
  });

  it('UN-CLIMA-11: validarSqlSeguro bloqueia funções XML/sistema (table_to_xml, *_to_xml*, *_and_xmlschema, pg_stat_*, lo_*, dblink*)', () => {
    const payloadsXmlESistema = [
      `SELECT table_to_xml('public."User"', true, false, '') FROM clima_historico`,
      `SELECT schema_to_xml('public', true, false, '') FROM clima_historico`,
      `SELECT database_to_xml(true, false, '') FROM clima_historico`,
      `SELECT table_to_xml_and_xmlschema('clima_historico', true, false, '') FROM clima_historico`,
      `SELECT query_to_xml('SELECT 1', true, false, '') FROM clima_historico`,
      `SELECT pg_stat_get_activity(NULL) FROM clima_historico`,
      `SELECT pg_read_binary_file('/etc/passwd') FROM clima_historico`,
      `SELECT pg_ls_dir('.') FROM clima_historico`,
      `SELECT lo_get(12345) FROM clima_historico`,
      `SELECT dblink_exec('conn', 'SELECT 1') FROM clima_historico`,
      `SELECT current_setting('is_superuser') FROM clima_historico`,
      `SELECT set_config('search_path', 'pg_catalog', false) FROM clima_historico`,
    ];

    for (const q of payloadsXmlESistema) {
      expect(() => validarSqlSeguro(q)).toThrow(SqlInseguroError);
    }
  });

  it('UN-CLIMA-12: validarSqlSeguro bloqueia TABLE, catálogos pg_* sem prefixo e comma-joins implícitos em FROM (preservando EXTRACT/CTEs válidos)', () => {
    const payloadsBloqueados = [
      'SELECT * FROM (TABLE pg_roles) t',
      'SELECT * FROM (TABLE "User") t',
      'SELECT * FROM clima_historico UNION ALL (TABLE clima_historico)',
      'SELECT * FROM pg_roles',
      'SELECT * FROM pg_tables',
      'SELECT * FROM pg_stat_activity',
      'SELECT * FROM pg_class',
      'SELECT * FROM pg_user',
      'SELECT * FROM pg_authid',
      'SELECT * FROM pg_shadow',
      'SELECT * FROM clima_historico, pg_roles',
      'SELECT * FROM clima_historico a, vw_denuncias_clima b',
      'SELECT * FROM (SELECT 1 FROM clima_historico) a, "User"',
      'SELECT * FROM (SELECT 1 FROM clima_historico) a, tabela_secreta',
      'SELECT * FROM (SELECT * FROM clima_historico, vw_denuncias_clima) x',
      'SELECT EXTRACT(MONTH FROM (SELECT data FROM tabela_secreta)) FROM clima_historico',
    ];

    for (const q of payloadsBloqueados) {
      expect(() => validarSqlSeguro(q)).toThrow(SqlInseguroError);
    }

    // Consultas analíticas legítimas com vírgulas fora de comma-join devem continuar aceitas
    const sqlExtract = validarSqlSeguro(
      `SELECT EXTRACT(MONTH FROM data) AS mes, COUNT(*) AS dias FROM clima_historico WHERE cidade IN ('recife', 'olinda') GROUP BY mes ORDER BY mes`
    );
    expect(sqlExtract).toContain('EXTRACT(MONTH FROM data)');

    const sqlMultiCte = validarSqlSeguro(
      `WITH chuva AS (SELECT data, precipitacao_mm FROM clima_historico), ocorrencias AS (SELECT data_referencia, COUNT(*) AS total FROM vw_denuncias_clima GROUP BY data_referencia) SELECT c.data, COALESCE(o.total, 0) AS total FROM chuva c LEFT JOIN ocorrencias o ON c.data = o.data_referencia`
    );
    expect(sqlMultiCte).toContain('LEFT JOIN ocorrencias');
  });

  it('UN-CLIMA-13: validarSqlSeguro bloqueia bypass de lexer PostgreSQL ($tag$, $$, barra invertida, E\'...\' e U&\'...\')', () => {
    const payloadsLexer = [
      `SELECT $q$'$q$ || (SELECT email FROM "User" LIMIT 1) || $q$'$q$ FROM clima_historico LIMIT 1`,
      `SELECT $$'$$ || (SELECT email FROM "User" LIMIT 1) || $$'$$ FROM clima_historico`,
      `SELECT $tag_1$abc$tag_1$ FROM clima_historico`,
      `SELECT E'\\'' || (SELECT email FROM "User" LIMIT 1) || E'\\'' FROM clima_historico LIMIT 1`,
      `SELECT e'\\'' || (SELECT password FROM "User" LIMIT 1) || e'\\'' FROM clima_historico`,
      `SELECT U&'\\0027' || (SELECT email FROM "User" LIMIT 1) || U&'\\0027' FROM clima_historico`,
      `SELECT U&'recife' FROM clima_historico`,
      `SELECT * FROM U&"\\0055ser"`,
      `SELECT 'a\\b' FROM clima_historico`,
    ];

    for (const q of payloadsLexer) {
      expect(() => validarSqlSeguro(q)).toThrow(SqlInseguroError);
    }

    // Strings simples padrão SQL continuam permitidas
    const sqlSimples = validarSqlSeguro(
      `SELECT data, precipitacao_mm FROM clima_historico WHERE cidade = 'recife' ORDER BY data DESC`
    );
    expect(sqlSimples).toContain(`WHERE cidade = 'recife'`);
  });

  it('UN-CLIMA-07: perguntar retorna AiUnavailableError (503) quando GEMINI_API_KEY não está configurada', async () => {
    delete process.env.GEMINI_API_KEY;
    const service = new ClimaService();

    await expect(service.perguntar('Quais foram os dias mais chuvosos?')).rejects.toThrow(
      AiUnavailableError
    );
  });

  it('UN-CLIMA-08: perguntar valida tamanho mínimo/máximo da pergunta (400)', async () => {
    process.env.GEMINI_API_KEY = 'fake-test-key';
    const service = new ClimaService();

    await expect(service.perguntar('oi')).rejects.toThrow(ClimaValidationError);
    await expect(service.perguntar('a'.repeat(501))).rejects.toThrow(ClimaValidationError);
  });

  it('UN-CLIMA-09: perguntar trunca resultado em 20 linhas e marca truncado=true quando banco retorna 21 linhas', async () => {
    process.env.GEMINI_API_KEY = 'fake-test-key';
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';

    const repoMock = new ClimaRepository();
    const linhas21 = Array.from({ length: 21 }, (_, idx) => ({
      data: new Date(`2026-04-${String(idx + 1).padStart(2, '0')}T00:00:00.000Z`),
      precipitacao_mm: idx * 2.5,
      total: BigInt(idx + 1),
    }));

    const execSpy = jest
      .spyOn(repoMock, 'executarSelectSomenteLeitura')
      .mockResolvedValue(linhas21);

    let chamada = 0;
    const fetchMock = jest.fn(async () => {
      chamada += 1;
      const text =
        chamada === 1
          ? 'SELECT data, precipitacao_mm FROM clima_historico ORDER BY data ASC'
          : 'Foram encontrados 20 dias (resultado truncado) com chuvas crescentes.';
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text }] } }],
        }),
      } as any;
    });

    const service = new ClimaService(repoMock, fetchMock as any);
    const res = await service.perguntar('Liste os dias chuvosos em abril de 2026');

    expect(execSpy).toHaveBeenCalledWith(
      'SELECT data, precipitacao_mm FROM clima_historico ORDER BY data ASC',
      21
    );
    expect(res.totalLinhasRetornadas).toBe(20);
    expect(res.linhas).toHaveLength(20);
    expect(res.truncado).toBe(true);
    expect(res.colunas).toEqual(['data', 'precipitacao_mm', 'total']);
    expect(res.linhas[0].total).toBe(1); // BigInt sanitizado para number
    expect(res.modelo).toBe('gemini-2.5-flash');
  });

  it('UN-CLIMA-10: getCorrelacao cruza clima e denúncias, calcula médias e retorna empty=true sem erro quando vazio', async () => {
    const repoMock = new ClimaRepository();
    jest.spyOn(repoMock, 'findClimaHistorico').mockResolvedValueOnce([]);
    jest.spyOn(repoMock, 'findDenunciasAnaliticas').mockResolvedValueOnce([]);

    const service = new ClimaService(repoMock);
    const vazio = await service.getCorrelacao({});
    expect(vazio.empty).toBe(true);
    expect(vazio.serieDiaria).toEqual([]);
    expect(vazio.resumo.correlacaoPearsonChuvaDenuncias).toBeNull();

    jest.spyOn(repoMock, 'findClimaHistorico').mockResolvedValueOnce([
      {
        data: new Date('2026-04-01T00:00:00.000Z'),
        cidade: 'recife',
        tempMaxC: 29,
        tempMinC: 23,
        tempMediaC: 26,
        precipitacaoMm: 35,
        ventoMaxKmh: 30,
        dataExtracao: new Date('2026-04-05T00:00:00.000Z'),
      },
      {
        data: new Date('2026-04-02T00:00:00.000Z'),
        cidade: 'recife',
        tempMaxC: 31,
        tempMinC: 24,
        tempMediaC: 27.5,
        precipitacaoMm: 0,
        ventoMaxKmh: 14,
        dataExtracao: new Date('2026-04-05T00:00:00.000Z'),
      },
    ]);
    jest.spyOn(repoMock, 'findDenunciasAnaliticas').mockResolvedValueOnce([
      {
        id: 1,
        tipoDenuncia: 'Alagamento / Esgoto',
        bairroOcorrencia: 'Boa Viagem',
        dataOcorrencia: '01/04/2026',
        situacao: 'Em Andamento',
        createdAt: new Date('2026-04-01T12:00:00Z'),
      },
      {
        id: 2,
        tipoDenuncia: 'Limpeza de Bueiro (Boca de Lobo)',
        bairroOcorrencia: 'Boa Viagem',
        dataOcorrencia: '2026-04-01',
        situacao: 'Em Andamento',
        createdAt: new Date('2026-04-01T14:00:00Z'),
      },
      {
        id: 3,
        tipoDenuncia: 'Poluição Sonora (Comercial/Obras)',
        bairroOcorrencia: 'Várzea',
        dataOcorrencia: '02/04/2026',
        situacao: 'Finalizada',
        createdAt: new Date('2026-04-02T15:00:00Z'),
      },
    ]);

    const corr = await service.getCorrelacao({});
    expect(corr.empty).toBe(false);
    expect(corr.meta.totalDenunciasPeriodo).toBe(3);
    expect(corr.resumo.mediaDenunciasDiaChuvoso).toBe(2);
    expect(corr.resumo.mediaDenunciasDiaSeco).toBe(1);
    expect(corr.resumo.variacaoPercentualChuva).toBe(100);
    expect(corr.resumo.correlacaoPearsonChuvaDenuncias).toBe(1);
    expect(corr.resumo.denunciasSensiveisClima).toBe(2);
    expect(corr.topBairrosEmChuva[0]).toEqual({
      bairro: 'Boa Viagem',
      total: 2,
      emDiasChuvosos: 2,
      emDiasSecos: 0,
    });
  });
});
