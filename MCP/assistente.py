from __future__ import annotations

from google import genai
from google.genai import types


class AssistenteGemini:
    def __init__(self, chave_api: str | None, modelo: str = "gemini-2.5-flash") -> None:
        self.chave_api = chave_api
        self.modelo = (modelo or "gemini-2.5-flash").strip() or "gemini-2.5-flash"
        self._cliente = None

    @property
    def cliente(self):
        # Mantém as ferramentas diretas do banco disponíveis mesmo sem configurar GEMINI_API_KEY.
        if self._cliente is None:
            if not self.chave_api:
                raise RuntimeError(
                    "Configure GEMINI_API_KEY no `.env` da raiz do repositório (ou em MCP/.env)."
                )
            self._cliente = genai.Client(api_key=self.chave_api)
        return self._cliente

    def perguntar(self, instrucao: str, pergunta: str) -> str:
        """Envia uma pergunta ao Gemini e devolve o texto da resposta."""
        resposta = self.cliente.models.generate_content(
            model=self.modelo,
            contents=pergunta,
            config=types.GenerateContentConfig(system_instruction=instrucao),
        )
        if not resposta.text:
            raise RuntimeError("O Gemini não retornou uma resposta em texto.")
        return resposta.text.strip()

    def gerar_sql(self, pergunta: str, esquema: str) -> str:
        """Transforma uma pergunta em português em um único comando SELECT sobre as relações permitidas."""
        instrucao = (
            "Você é especialista em PostgreSQL analítico para o projeto S.O.S Cidade (Recife). "
            "Escreva UM único comando SELECT somente leitura que responda à pergunta usando "
            "EXCLUSIVAMENTE as tabelas/views listadas abaixo. "
            "Prefira agregações (COUNT, AVG, SUM, MAX, MIN, GROUP BY) quando a pergunta pedir totais ou médias, "
            "e não use comentários SQL nem ponto e vírgula no meio. "
            "Responda somente com o SQL, sem explicações e sem ```.\n\n"
            f"Relações disponíveis:\n{esquema}"
        )
        sql = self.perguntar(instrucao, pergunta)
        return sql.replace("```sql", "").replace("```", "").strip()

    def explicar_resultado(self, pergunta: str, resultado: dict | list) -> str:
        """Escreve uma resposta amigável em português respeitando sinalização de truncamento."""
        instrucao = (
            "Responda à pergunta do usuário em português, de forma clara e objetiva, "
            "usando apenas os dados fornecidos. "
            "Se `truncado` for True, informe explicitamente que apenas os primeiros registros "
            "(conforme `limite`) foram retornados e que há mais linhas no banco."
        )
        return self.perguntar(instrucao, f"Pergunta: {pergunta}\nResultado: {resultado}")
