from __future__ import annotations

import re
from contextlib import closing
from typing import Iterable, NamedTuple

import psycopg2
from psycopg2 import sql

TABELAS_PERMITIDAS_PADRAO: tuple[str, ...] = (
    "clima_historico",
    "vw_denuncias_clima",
)

TEMPO_MAXIMO_CONSULTA_MS = 5000
LINHAS_MAXIMAS = 1000

# Mesma lógica de `backend/src/services/clima-sql.ts`; os vetores de teste são
# compartilhados (backend/tests/unit/clima-sql.test.ts e ETL/tests/test_mcp_sql_seguro.py).
_COMENTARIO_SQL_RE = re.compile(r"--|/\*|\*/")
_DOLLAR_QUOTE_RE = re.compile(r"\$(?:[A-Za-z0-9_]|[^\x00-\x7f])*\$")
_ESCAPE_OU_UNICODE_RE = re.compile(r"(?:^|[^A-Za-z0-9_])(?:E|U&)\s*['\"]", re.IGNORECASE)

_PALAVRAS_PROIBIDAS_RE = re.compile(
    r"INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|GRANT|REVOKE|CREATE|REPLACE|COPY|EXECUTE|EXEC|CALL|DO|SET|"
    r"RESET|LOCK|VACUUM|ANALYZE|COMMENT|SECURITY|LISTEN|NOTIFY|PREPARE|DEALLOCATE|INTO|MERGE|SHOW|EXPLAIN|"
    r"RETURNING|TABLE|LATERAL|RECURSIVE",
    re.IGNORECASE,
)
_OBJETOS_PERIGOSOS_RE = re.compile(
    r"[a-z0-9_]*_to_xml[a-z0-9_]*|[a-z0-9_]*_and_xmlschema|xmltable|xpath|pg_[a-z0-9_]*|lo_[a-z0-9_]*|"
    r"dblink[a-z0-9_]*|current_setting|set_config|information_schema|current_user|session_user|current_role|"
    r"current_catalog|current_schema|reg(?:class|proc|procedure|role|namespace|type|oper|operator|config|"
    r"dictionary|collation)",
    re.IGNORECASE,
)
_NOMES_SENSIVEIS: frozenset[str] = frozenset({"user", "denuncia", "notificacao", "_prisma_migrations"})

# Tudo que não estiver nesta lista é recusado quando aparece como chamada de função.
_FUNCOES_PERMITIDAS: frozenset[str] = frozenset(
    (
        "count sum avg min max round trunc floor ceil ceiling abs sign power sqrt mod ln log exp "
        "coalesce nullif greatest least date_trunc date_part extract to_char to_date to_timestamp make_date age now "
        "lower upper initcap trim btrim ltrim rtrim length char_length substring substr overlay position strpos "
        "split_part concat concat_ws left right corr covar_pop covar_samp stddev stddev_pop stddev_samp variance "
        "var_pop var_samp percentile_cont percentile_disc mode regr_slope regr_intercept regr_r2 row_number rank "
        "dense_rank ntile lag lead first_value last_value nth_value cume_dist percent_rank string_agg array_agg "
        "bool_and bool_or every cast numeric decimal varchar char character timestamp timestamptz time interval "
        "date float float8 int int4 int8 integer bigint text boolean"
    ).split()
)

# Palavras da linguagem que podem vir imediatamente antes de um "(".
_PALAVRAS_ANTES_DE_PARENTESE: frozenset[str] = frozenset(
    (
        "SELECT FROM JOIN WHERE ON AND OR NOT IN EXISTS ANY ALL SOME CASE WHEN THEN ELSE END AS OVER FILTER WITHIN "
        "GROUP BY HAVING ORDER PARTITION USING UNION INTERSECT EXCEPT WITH DISTINCT IS LIKE ILIKE BETWEEN LIMIT "
        "OFFSET ARRAY ROW MATERIALIZED"
    ).split()
)
_TERMINADORES_FROM: frozenset[str] = frozenset(
    "WHERE GROUP HAVING ORDER LIMIT OFFSET FETCH UNION INTERSECT EXCEPT WINDOW FOR".split()
)
_FUNCOES_COM_FROM_INTERNO: frozenset[str] = frozenset({"EXTRACT", "TRIM", "SUBSTRING", "OVERLAY"})

# A ordem das alternativas importa: o texto é lido da esquerda para a direita, como o
# PostgreSQL faz, para que aspas dentro de um identificador não escondam o que vem depois.
# Somente espaços ASCII: o PostgreSQL trata os demais como parte de um nome.
_PADROES: tuple[tuple[str | None, re.Pattern[str]], ...] = (
    (None, re.compile(r"[ \t\r\n\f]+")),
    ("texto", re.compile(r"'(?:''|[^'])*'")),
    # `(?!")` recusa o escape `""`, que juntaria dois trechos em um único nome.
    ("identificador", re.compile(r'"[\w .%()/-]+"(?!")')),
    ("palavra", re.compile(r"[^\W\d]\w*")),
    # "1." e ".5" são números: o ponto não pode fazer a palavra seguinte parecer uma coluna.
    ("numero", re.compile(r"(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")),
    ("simbolo", re.compile(r"::|[(),.\[\]]|[-+*/<>=~!@#%^&|`?:]+")),
)


class _Token(NamedTuple):
    tipo: str
    valor: str


class _Cte(NamedTuple):
    nome: str
    posicao_nome: int
    fim: int


class _Referencia(NamedTuple):
    schema: str | None
    tabela: str
    posicao: int


def _tokenizar(consulta: str) -> list[_Token]:
    tokens: list[_Token] = []
    posicao = 0
    while posicao < len(consulta):
        for tipo, padrao in _PADROES:
            achado = padrao.match(consulta, posicao)
            if not achado:
                continue
            if tipo:
                bruto = achado.group(0)
                tokens.append(_Token(tipo, bruto[1:-1] if tipo == "identificador" else bruto))
            posicao = achado.end()
            break
        else:
            raise ValueError("A consulta contém caracteres ou aspas não permitidos.")
    return tokens


def _em(tokens: list[_Token], i: int) -> _Token | None:
    return tokens[i] if 0 <= i < len(tokens) else None


def _eh_nome(token: _Token | None) -> bool:
    return token is not None and token.tipo in ("palavra", "identificador")


def _eh_simbolo(token: _Token | None, valor: str) -> bool:
    return token is not None and token.tipo == "simbolo" and token.valor == valor


def _maiuscula(token: _Token | None) -> str:
    # Só ASCII: "ſ".upper() vira "S", mas para o PostgreSQL continua sendo outra letra.
    return token.valor.upper() if token is not None and token.valor.isascii() else ""


def _normalizar_nome(token: _Token) -> str:
    """Identificador entre aspas preserva maiúsculas; sem aspas o PostgreSQL converte para minúsculas."""
    if token.tipo == "identificador" or not token.valor.isascii():
        return token.valor
    return token.valor.lower()


def _palavra_chave(tokens: list[_Token], i: int) -> str:
    """Palavra-chave na posição i: não vale para nomes entre aspas, colunas (a.limit) nem apelidos (AS x)."""
    token = _em(tokens, i)
    if token is None or token.tipo != "palavra":
        return ""
    anterior = _em(tokens, i - 1)
    if _eh_simbolo(anterior, "."):
        return ""
    # Em "x.as FROM t" o "as" é uma coluna, então o FROM continua sendo palavra-chave.
    if anterior is not None and _maiuscula(anterior) == "AS" and _palavra_chave(tokens, i - 1) == "AS":
        return ""
    return _maiuscula(token)


def _mapear_parenteses(tokens: list[_Token]) -> dict[int, int]:
    pares: dict[int, int] = {}
    pilha: list[int] = []
    for i, token in enumerate(tokens):
        if _eh_simbolo(token, "("):
            pilha.append(i)
        elif _eh_simbolo(token, ")"):
            if not pilha:
                raise ValueError("Parênteses desbalanceados na consulta SQL.")
            pares[pilha.pop()] = i
    if pilha:
        raise ValueError("Parênteses desbalanceados na consulta SQL.")
    return pares


def _extrair_ctes(tokens: list[_Token], pares: dict[int, int]) -> list[_Cte]:
    if _palavra_chave(tokens, 0) != "WITH":
        return []
    erro = "Cláusula WITH em formato não permitido."
    ctes: list[_Cte] = []
    i = 1
    while True:
        nome = _em(tokens, i)
        if not _eh_nome(nome):
            raise ValueError(erro)
        posicao_nome = i
        i += 1
        if _eh_simbolo(_em(tokens, i), "("):  # lista de colunas
            i = pares[i] + 1
        if _maiuscula(_em(tokens, i)) != "AS":
            raise ValueError(erro)
        i += 1
        while _maiuscula(_em(tokens, i)) in ("NOT", "MATERIALIZED"):
            i += 1
        if not _eh_simbolo(_em(tokens, i), "("):
            raise ValueError(erro)
        fim = pares[i]
        ctes.append(_Cte(_normalizar_nome(nome), posicao_nome, fim))
        i = fim + 1
        if not _eh_simbolo(_em(tokens, i), ","):
            return ctes
        i += 1


def _validar_chamadas_de_funcao(tokens: list[_Token], ctes: list[_Cte]) -> None:
    definicoes_cte = {c.posicao_nome for c in ctes}
    for i in range(1, len(tokens)):
        if not _eh_simbolo(tokens[i], "("):
            continue
        nome = tokens[i - 1]
        if not _eh_nome(nome) or (i - 1) in definicoes_cte:
            continue

        antes = _em(tokens, i - 2)
        # Apelido com lista de colunas: "(SELECT ...) AS t(a)".
        if _eh_simbolo(antes, ")") or _maiuscula(antes) == "AS":
            continue

        if nome.tipo == "palavra" and _maiuscula(nome) in _PALAVRAS_ANTES_DE_PARENTESE:
            continue

        if (
            nome.tipo != "palavra"
            or _eh_simbolo(antes, ".")
            or _normalizar_nome(nome) not in _FUNCOES_PERMITIDAS
        ):
            raise ValueError(f'Função "{nome.valor}" não permitida na consulta SQL.')


def _extrair_referencias(tokens: list[_Token]) -> list[_Referencia]:
    referencias: list[_Referencia] = []
    profundidade = 0
    com_from: set[int] = set()
    from_interno: set[int] = set()
    i = 0
    while i < len(tokens):
        token = tokens[i]

        if _eh_simbolo(token, "("):
            profundidade += 1
            if _palavra_chave(tokens, i - 1) in _FUNCOES_COM_FROM_INTERNO:
                from_interno.add(profundidade)
            i += 1
            continue
        if _eh_simbolo(token, ")"):
            com_from.discard(profundidade)
            from_interno.discard(profundidade)
            profundidade -= 1
            i += 1
            continue
        if _eh_simbolo(token, ","):
            if profundidade in com_from:
                raise ValueError(
                    "Joins implícitos por vírgula na cláusula FROM não são permitidos; use JOIN explícito."
                )
            i += 1
            continue

        palavra = _palavra_chave(tokens, i)
        if palavra in _TERMINADORES_FROM:
            com_from.discard(profundidade)
        if palavra not in ("FROM", "JOIN"):
            i += 1
            continue
        if palavra == "FROM":
            if profundidade in from_interno:
                i += 1
                continue
            if _palavra_chave(tokens, i - 1) == "DISTINCT" and _palavra_chave(tokens, i - 2) in ("IS", "NOT"):
                i += 1
                continue
            com_from.add(profundidade)

        j = i + 1
        if _palavra_chave(tokens, j) == "ONLY":
            j += 1
        alvo = _em(tokens, j)

        if _eh_simbolo(alvo, "("):
            # Só subconsulta: um join entre parênteses esconderia a primeira tabela.
            if _palavra_chave(tokens, j + 1) not in ("SELECT", "WITH"):
                raise ValueError("Após FROM ou JOIN use uma relação permitida ou uma subconsulta SELECT.")
            i += 1
            continue
        if not _eh_nome(alvo):
            raise ValueError("Referência de tabela em formato não permitido.")

        schema: str | None = None
        tabela = alvo
        if _eh_simbolo(_em(tokens, j + 1), "."):
            segundo = _em(tokens, j + 2)
            if not _eh_nome(segundo) or _eh_simbolo(_em(tokens, j + 3), "."):
                raise ValueError("Referência de tabela em formato não permitido.")
            schema = _normalizar_nome(alvo)
            tabela = segundo
            j += 2
        if _eh_simbolo(_em(tokens, j + 1), "("):
            raise ValueError("Funções na cláusula FROM não são permitidas.")
        referencias.append(_Referencia(schema, _normalizar_nome(tabela), j))
        i = j + 1

    return referencias


class BancoNeon:
    """Acesso somente leitura ao PostgreSQL no Neon restrito a uma allowlist analítica."""

    def __init__(
        self,
        database_url: str | None,
        schema: str = "public",
        tabelas_permitidas: Iterable[str] | None = None,
    ) -> None:
        self.database_url = database_url
        self.schema = schema
        permitidas = (
            tuple(t.strip() for t in tabelas_permitidas if t and t.strip())
            if tabelas_permitidas is not None
            else TABELAS_PERMITIDAS_PADRAO
        )
        if not permitidas:
            raise ValueError("A allowlist de tabelas/views permitidas não pode ficar vazia.")
        self.tabelas_permitidas: tuple[str, ...] = permitidas
        self._allowlist_lower: set[str] = {t.lower() for t in permitidas}

    def _conectar(self):
        if not self.database_url:
            raise RuntimeError(
                "Configure AI_DATABASE_URL ou NEON_DATABASE_URL no `.env` da raiz do repositório (ou em ETL/.env)."
            )

        conexao = psycopg2.connect(self.database_url, connect_timeout=15)
        conexao.set_session(readonly=True)
        return conexao

    def _validar_nome_tabela_permitida(self, tabela: str) -> str:
        nome = (tabela or "").strip()
        if nome.lower() not in self._allowlist_lower:
            raise ValueError(
                f"Acesso negado à relação '{tabela}'. "
                f"Relações analíticas permitidas: {', '.join(self.tabelas_permitidas)}."
            )
        for permitida in self.tabelas_permitidas:
            if permitida.lower() == nome.lower():
                return permitida
        return nome

    def _validar_select(self, consulta: str) -> str:
        if not consulta or not isinstance(consulta, str):
            raise ValueError("A consulta SQL deve ser uma string não vazia.")

        consulta_limpa = consulta.strip()

        # Comentários, dollar-quoting e escapes são barrados antes de qualquer leitura de literais.
        if _COMENTARIO_SQL_RE.search(consulta_limpa):
            raise ValueError("Comentários SQL ('--' ou '/* */') não são permitidos.")

        if _DOLLAR_QUOTE_RE.search(consulta_limpa):
            raise ValueError("Dollar-quoting PostgreSQL ('$tag$...$tag$') não é permitido.")

        if "\\" in consulta_limpa or _ESCAPE_OU_UNICODE_RE.search(consulta_limpa):
            raise ValueError("Strings de escape/Unicode (E'...', U&'...' ou '\\') não são permitidas.")

        # Um único ponto e vírgula, opcional, no final; qualquer outro é recusado pelo lexer.
        consulta_limpa = consulta_limpa.removesuffix(";").strip()

        if not re.match(r"(SELECT|WITH)\b", consulta_limpa, re.IGNORECASE):
            raise ValueError("Somente uma única consulta SELECT/WITH somente leitura é permitida.")

        tokens = _tokenizar(consulta_limpa)

        for token in tokens:
            if not _eh_nome(token):
                continue
            if token.tipo == "palavra" and _PALAVRAS_PROIBIDAS_RE.fullmatch(token.valor):
                raise ValueError("Comando SQL não permitido: apenas consultas SELECT somente leitura.")
            if _OBJETOS_PERIGOSOS_RE.fullmatch(token.valor):
                raise ValueError("Função ou catálogo de sistema não permitido na consulta SQL.")
            if token.valor.lower() in _NOMES_SENSIVEIS:
                raise ValueError("Acesso a tabelas transacionais ou sensíveis não é permitido.")

        pares = _mapear_parenteses(tokens)
        ctes = _extrair_ctes(tokens, pares)
        _validar_chamadas_de_funcao(tokens, ctes)

        # Um nome de CTE só vale depois que a definição dela terminou: dentro do próprio
        # corpo, o mesmo nome aponta para a tabela real.
        relacoes = [
            ref
            for ref in _extrair_referencias(tokens)
            if not (ref.schema is None and any(c.nome == ref.tabela and c.fim < ref.posicao for c in ctes))
        ]
        if not relacoes:
            raise ValueError(
                "A consulta deve referenciar ao menos uma relação analítica permitida "
                f"({', '.join(self.tabelas_permitidas)})."
            )

        for ref in relacoes:
            if ref.schema is not None and ref.schema != self.schema:
                raise ValueError(
                    f"Acesso negado ao schema '{ref.schema}'. "
                    f"Somente o schema '{self.schema}' é permitido."
                )
            if ref.tabela not in self.tabelas_permitidas:
                raise ValueError(
                    f"Acesso negado à relação '{ref.tabela}'. "
                    f"Relações analíticas permitidas: {', '.join(self.tabelas_permitidas)}."
                )

        return consulta_limpa

    def _executar_limitado(self, consulta: str, maximo: int) -> tuple[list[str], list[tuple]]:
        """Valida e executa a consulta com tempo máximo e teto de linhas aplicados no servidor."""
        consulta = self._validar_select(consulta)
        # As quebras de linha isolam a consulta; o LIMIT externo evita materializar tudo no cliente.
        limitada = f"SELECT * FROM (\n{consulta}\n) AS consulta_limitada LIMIT {int(maximo)}"
        with closing(self._conectar()) as conexao:
            with conexao.cursor() as cursor:
                # SET LOCAL vale só nesta transação e funciona também atrás do pooler do Neon.
                cursor.execute("SET LOCAL statement_timeout = %s", (TEMPO_MAXIMO_CONSULTA_MS,))
                cursor.execute(limitada)
                colunas = [coluna[0] for coluna in cursor.description]
                linhas = cursor.fetchmany(maximo)
        return colunas, linhas

    def consultar(self, consulta: str) -> list[dict]:
        """Executa uma consulta SELECT validada contra a allowlist (até `LINHAS_MAXIMAS`)."""
        colunas, linhas = self._executar_limitado(consulta, LINHAS_MAXIMAS)
        return [dict(zip(colunas, linha)) for linha in linhas]

    def listar_tabelas(self) -> list[str]:
        """Retorna as tabelas e views analíticas permitidas existentes no schema."""
        consulta = """
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = %s
              AND table_type IN ('BASE TABLE', 'VIEW')
              AND table_name = ANY(%s)
            ORDER BY table_name
        """
        with closing(self._conectar()) as conexao:
            with conexao.cursor() as cursor:
                cursor.execute(consulta, (self.schema, list(self.tabelas_permitidas)))
                return [linha[0] for linha in cursor.fetchall()]

    def descrever_tabela(self, tabela: str) -> list[dict]:
        """Retorna as colunas e tipos de uma relação permitida em 1 única conexão SSL."""
        nome_valido = self._validar_nome_tabela_permitida(tabela)
        consulta = """
            SELECT c.column_name, c.data_type
            FROM information_schema.columns c
            INNER JOIN information_schema.tables t
                ON t.table_schema = c.table_schema
               AND t.table_name = c.table_name
            WHERE c.table_schema = %s
              AND c.table_name = %s
              AND t.table_type IN ('BASE TABLE', 'VIEW')
            ORDER BY c.ordinal_position
        """
        with closing(self._conectar()) as conexao:
            with conexao.cursor() as cursor:
                cursor.execute(consulta, (self.schema, nome_valido))
                linhas = cursor.fetchall()

        if not linhas:
            raise ValueError(
                f"Relação '{nome_valido}' não existe no schema '{self.schema}'."
            )

        return [{"coluna": coluna, "tipo": tipo} for coluna, tipo in linhas]

    def contar_linhas(self, tabela: str) -> int:
        """Conta as linhas de uma relação permitida em 1 única conexão SSL."""
        nome_valido = self._validar_nome_tabela_permitida(tabela)
        verifica_sql = """
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = %s
              AND table_name = %s
              AND table_type IN ('BASE TABLE', 'VIEW')
        """
        contagem_sql = sql.SQL("SELECT COUNT(*) AS total FROM {}.{}").format(
            sql.Identifier(self.schema),
            sql.Identifier(nome_valido),
        )
        with closing(self._conectar()) as conexao:
            with conexao.cursor() as cursor:
                cursor.execute(verifica_sql, (self.schema, nome_valido))
                if cursor.fetchone() is None:
                    raise ValueError(
                        f"Relação '{nome_valido}' não existe no schema '{self.schema}'."
                    )
                cursor.execute(contagem_sql)
                return int(cursor.fetchone()[0])

    def esquema_completo(self) -> str:
        """Monta o esquema completo das relações permitidas usando 1 única conexão SSL."""
        consulta = """
            SELECT c.table_name, t.table_type, c.column_name, c.data_type
            FROM information_schema.columns c
            INNER JOIN information_schema.tables t
                ON t.table_schema = c.table_schema
               AND t.table_name = c.table_name
            WHERE c.table_schema = %s
              AND t.table_type IN ('BASE TABLE', 'VIEW')
              AND c.table_name = ANY(%s)
            ORDER BY c.table_name, c.ordinal_position
        """
        with closing(self._conectar()) as conexao:
            with conexao.cursor() as cursor:
                cursor.execute(consulta, (self.schema, list(self.tabelas_permitidas)))
                linhas = cursor.fetchall()

        agrupado: dict[str, tuple[str, list[str]]] = {}
        for table_name, table_type, column_name, data_type in linhas:
            if table_name not in agrupado:
                agrupado[table_name] = (table_type, [])
            agrupado[table_name][1].append(f"{column_name} ({data_type})")

        texto = ""
        for table_name, (table_type, colunas) in agrupado.items():
            rotulo = "view" if table_type == "VIEW" else "tabela"
            texto += f"- {table_name} [{rotulo}]: {', '.join(colunas)}\n"
        return texto


class BancoComLimite(BancoNeon):
    """BancoNeon que limita resultados a `limite` linhas e sinaliza truncamento."""

    def __init__(
        self,
        database_url: str | None,
        limite: int = 10,
        schema: str = "public",
        tabelas_permitidas: Iterable[str] | None = None,
    ) -> None:
        super().__init__(
            database_url=database_url,
            schema=schema,
            tabelas_permitidas=tabelas_permitidas,
        )
        if limite < 1:
            raise ValueError("`limite` deve ser >= 1.")
        self.limite = limite

    def consultar(self, consulta: str) -> dict:
        """Executa SELECT com LIMIT `limite + 1` e retorna linhas + metadados de truncamento."""
        colunas, linhas_brutas = self._executar_limitado(consulta, self.limite + 1)

        truncado = len(linhas_brutas) > self.limite
        linhas_finais = linhas_brutas[: self.limite]
        registros = [dict(zip(colunas, linha)) for linha in linhas_finais]

        aviso = (
            f"Resultado truncado no limite de {self.limite} linhas; há mais registros no banco. "
            "Use filtros (WHERE) ou agregações (COUNT, AVG, SUM, GROUP BY) para resultados completos."
            if truncado
            else None
        )
        return {
            "linhas": registros,
            "total_retornado": len(registros),
            "limite": self.limite,
            "truncado": truncado,
            "aviso": aviso,
        }
