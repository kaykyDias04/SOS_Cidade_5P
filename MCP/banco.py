from __future__ import annotations

import re
from contextlib import closing
from typing import Iterable

import psycopg2
from psycopg2 import sql

TABELAS_PERMITIDAS_PADRAO: tuple[str, ...] = (
    "clima_historico",
    "vw_denuncias_clima",
)

_PALAVRAS_PROIBIDAS_RE = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|EXECUTE|CALL|VACUUM|DO|SET|TABLE|LATERAL)\b",
    re.IGNORECASE,
)
_FUNCOES_E_CATALOGOS_PROIBIDOS_RE = re.compile(
    r"\b("
    r"[a-z0-9_]*_to_xml[a-z0-9_]*"
    r"|[a-z0-9_]*_and_xmlschema"
    r"|xmltable|xpath"
    r"|pg_[a-z0-9_]+"
    r"|information_schema"
    r"|lo_[a-z0-9_]+"
    r"|dblink[a-z0-9_]*"
    r"|current_setting|set_config"
    r")\b",
    re.IGNORECASE,
)
_COMENTARIO_SQL_RE = re.compile(r"--|/\*|\*/")
_DOLLAR_QUOTE_RE = re.compile(r"\$[^\s$]*\$")
_ESCAPE_OU_UNICODE_STRING_RE = re.compile(r"(?<![A-Za-z0-9_])(?:E|U&)'", re.IGNORECASE)
_STRING_LITERAL_RE = re.compile(r"'(?:''|[^'])*'")
_TOKEN_FROM_SCAN_RE = re.compile(r'"(?:""|[^"])*"|[A-Za-z_][A-Za-z0-9_]*|[(),]')
_FUNCOES_COM_FROM_INTERNO: frozenset[str] = frozenset({"EXTRACT", "TRIM", "SUBSTRING"})
_CLAUSULAS_FIM_FROM: frozenset[str] = frozenset(
    {
        "WHERE",
        "GROUP",
        "HAVING",
        "ORDER",
        "LIMIT",
        "OFFSET",
        "UNION",
        "INTERSECT",
        "EXCEPT",
        "FETCH",
        "WINDOW",
        "FOR",
        "INTO",
    }
)
_CTE_NOME_RE = re.compile(
    r"(?:\bWITH\s+(?:RECURSIVE\s+)?|,\s*)([A-Za-z_][A-Za-z0-9_]*)\s*(?:\([^)]*\))?\s+AS\s*\(",
    re.IGNORECASE,
)
_RELACAO_FROM_JOIN_RE = re.compile(
    r"\b(?:FROM|JOIN)\s+((?:\"[A-Za-z_][A-Za-z0-9_]*\"|[A-Za-z_][A-Za-z0-9_]*)"
    r"(?:\s*\.\s*(?:\"[A-Za-z_][A-Za-z0-9_]*\"|[A-Za-z_][A-Za-z0-9_]*))?)",
    re.IGNORECASE,
)


def _normalizar_identificador_relacao(token: str) -> tuple[str | None, str]:
    partes = [p.strip().strip('"').lower() for p in token.split(".")]
    if len(partes) == 2:
        return partes[0], partes[1]
    return None, partes[0]


def _extrair_ctes(sql_sem_strings: str) -> set[str]:
    if not re.match(r"^\s*WITH\b", sql_sem_strings, re.IGNORECASE):
        return set()
    return {m.group(1).lower() for m in _CTE_NOME_RE.finditer(sql_sem_strings)}


def _mascarar_from_de_funcoes_sql(sql_sem_strings: str) -> str:
    """Mascara a preposição FROM direta de EXTRACT/TRIM/SUBSTRING sem ocultar subqueries internas."""
    pilha_func_from: list[bool] = [False]
    func_from_disponivel: list[bool] = [False]
    palavra_anterior: str | None = None
    intervalos_mascarar: list[tuple[int, int]] = []

    for match in _TOKEN_FROM_SCAN_RE.finditer(sql_sem_strings):
        token = match.group(0)
        if token == "(":
            eh_func = palavra_anterior in _FUNCOES_COM_FROM_INTERNO
            pilha_func_from.append(eh_func)
            func_from_disponivel.append(eh_func)
            palavra_anterior = None
        elif token == ")":
            if len(pilha_func_from) == 1:
                raise ValueError("Parênteses desbalanceados na consulta SQL.")
            pilha_func_from.pop()
            func_from_disponivel.pop()
            palavra_anterior = None
        elif token == ",":
            palavra_anterior = None
        elif token.startswith('"'):
            palavra_anterior = None
        else:
            palavra = token.upper()
            if palavra == "FROM" and pilha_func_from[-1] and func_from_disponivel[-1]:
                intervalos_mascarar.append((match.start(), match.end()))
                func_from_disponivel[-1] = False
            palavra_anterior = palavra

    if len(pilha_func_from) != 1:
        raise ValueError("Parênteses desbalanceados na consulta SQL.")

    if not intervalos_mascarar:
        return sql_sem_strings

    partes: list[str] = []
    ultimo = 0
    for ini, fim in intervalos_mascarar:
        partes.append(sql_sem_strings[ultimo:ini])
        partes.append(" " * (fim - ini))
        ultimo = fim
    partes.append(sql_sem_strings[ultimo:])
    return "".join(partes)


def _contem_comma_join_em_from(sql_normalizado: str) -> bool:
    """Detecta joins implícitos por vírgula em qualquer cláusula FROM (inclusive após subqueries)."""
    pilha_em_from: list[bool] = [False]
    for match in _TOKEN_FROM_SCAN_RE.finditer(sql_normalizado):
        token = match.group(0)
        if token == "(":
            pilha_em_from.append(False)
        elif token == ")":
            if len(pilha_em_from) == 1:
                raise ValueError("Parênteses desbalanceados na consulta SQL.")
            pilha_em_from.pop()
        elif token == ",":
            if pilha_em_from[-1]:
                return True
        elif not token.startswith('"'):
            palavra = token.upper()
            if palavra == "FROM":
                pilha_em_from[-1] = True
            elif palavra in _CLAUSULAS_FIM_FROM:
                pilha_em_from[-1] = False

    if len(pilha_em_from) != 1:
        raise ValueError("Parênteses desbalanceados na consulta SQL.")
    return False


def _extrair_relacoes_referenciadas(sql_normalizado: str) -> list[tuple[str | None, str]]:
    relacoes: list[tuple[str | None, str]] = []

    for match in _RELACAO_FROM_JOIN_RE.finditer(sql_normalizado):
        alvo = match.group(1).strip()
        if alvo.startswith("("):
            continue
        relacoes.append(_normalizar_identificador_relacao(alvo))

    return relacoes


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
                "Configure NEON_DATABASE_URL no `.env` da raiz do repositório (ou em ETL/.env)."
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

        consulta_limpa = consulta.strip().removesuffix(";").strip()
        if (
            not re.match(r"^(SELECT|WITH)\b", consulta_limpa, re.IGNORECASE)
            or ";" in consulta_limpa
        ):
            raise ValueError("Somente uma única consulta SELECT/WITH somente leitura é permitida.")

        if _COMENTARIO_SQL_RE.search(consulta_limpa):
            raise ValueError("Comentários SQL ('--' ou '/* */') não são permitidos.")

        if _DOLLAR_QUOTE_RE.search(consulta_limpa):
            raise ValueError("Dollar-quoting PostgreSQL ('$tag$...$tag$') não é permitido.")

        if "\\" in consulta_limpa or _ESCAPE_OU_UNICODE_STRING_RE.search(consulta_limpa):
            raise ValueError("Strings de escape/Unicode (E'...', U&'...' ou '\\') não são permitidas.")

        if "'" in _STRING_LITERAL_RE.sub("", consulta_limpa):
            raise ValueError("String literal não fechada na consulta SQL.")

        sql_sem_strings = _STRING_LITERAL_RE.sub("''", consulta_limpa)

        if _PALAVRAS_PROIBIDAS_RE.search(sql_sem_strings):
            raise ValueError("Comando SQL não permitido: apenas consultas SELECT somente leitura.")

        if _FUNCOES_E_CATALOGOS_PROIBIDOS_RE.search(sql_sem_strings):
            raise ValueError(
                "Função ou catálogo de sistema não permitido na consulta SQL."
            )

        sql_normalizado = _mascarar_from_de_funcoes_sql(sql_sem_strings)

        if _contem_comma_join_em_from(sql_normalizado):
            raise ValueError(
                "Joins implícitos por vírgula na cláusula FROM não são permitidos; use JOIN explícito."
            )

        ctes = _extrair_ctes(sql_normalizado)
        relacoes = _extrair_relacoes_referenciadas(sql_normalizado)
        if not relacoes:
            raise ValueError(
                "A consulta deve referenciar ao menos uma relação analítica permitida "
                f"({', '.join(self.tabelas_permitidas)})."
            )

        for schema_ref, nome_ref in relacoes:
            if schema_ref is not None and schema_ref != self.schema.lower():
                raise ValueError(
                    f"Acesso negado ao schema '{schema_ref}'. "
                    f"Somente o schema '{self.schema}' é permitido."
                )
            if nome_ref in ctes:
                continue
            if nome_ref not in self._allowlist_lower:
                raise ValueError(
                    f"Acesso negado à relação '{nome_ref}'. "
                    f"Relações analíticas permitidas: {', '.join(self.tabelas_permitidas)}."
                )

        return consulta_limpa

    def consultar(self, consulta: str) -> list[dict]:
        """Executa uma consulta SELECT validada contra a allowlist."""
        consulta = self._validar_select(consulta)
        with closing(self._conectar()) as conexao:
            with conexao.cursor() as cursor:
                cursor.execute(consulta)
                colunas = [coluna[0] for coluna in cursor.description]
                linhas = cursor.fetchall()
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
    """BancoNeon que limita resultados via `fetchmany(limite + 1)` e sinaliza truncamento."""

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
        """Executa SELECT com `fetchmany(limite + 1)` e retorna linhas + metadados de truncamento."""
        consulta = self._validar_select(consulta)
        with closing(self._conectar()) as conexao:
            with conexao.cursor() as cursor:
                cursor.execute(consulta)
                colunas = [coluna[0] for coluna in cursor.description]
                linhas_brutas = cursor.fetchmany(self.limite + 1)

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
