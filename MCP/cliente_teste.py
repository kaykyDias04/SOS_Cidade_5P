from __future__ import annotations

import asyncio

from fastmcp import Client
from fastmcp.exceptions import ToolError

from servidor import mcp


async def main() -> int:
    """Cliente CLI em memória para testar as ferramentas do servidor MCP S.O.S Cidade."""
    async with Client(mcp) as cliente:
        ferramentas = await cliente.list_tools()
        print("Ferramentas disponíveis:")
        for ferramenta in ferramentas:
            print(f"  - {ferramenta.name}: {ferramenta.description}")

        tabelas_res = await cliente.call_tool("listar_tabelas", {})
        tabelas = tabelas_res.data or []
        print("\nRelações analíticas disponíveis:", tabelas)

        for tabela in tabelas:
            total = await cliente.call_tool("contar_linhas", {"tabela": tabela})
            print(f"  - Linhas em {tabela}: {total.data}")

        pergunta = input(
            "\nPergunte ao Gemini ou digite 'listar tabelas', 'descrever tabelas' "
            "ou 'contar linhas' para consultar direto (Enter para sair): "
        ).strip()
        comando = pergunta.casefold().replace("_", " ")

        if comando == "listar tabelas":
            res = await cliente.call_tool("listar_tabelas", {})
            print("\nRelações analíticas:", res.data)
        elif comando == "contar linhas":
            res = await cliente.call_tool("listar_tabelas", {})
            for tabela in res.data or []:
                total = await cliente.call_tool("contar_linhas", {"tabela": tabela})
                print(f"Linhas em {tabela}: {total.data}")
        elif comando == "descrever tabelas":
            res = await cliente.call_tool("listar_tabelas", {})
            for tabela in res.data or []:
                colunas = await cliente.call_tool("descrever_tabela", {"tabela": tabela})
                print(f"\n{tabela}:")
                for coluna in colunas.data:
                    print(f"  - {coluna['coluna']}: {coluna['tipo']}")
        elif pergunta:
            try:
                resultado = await cliente.call_tool(
                    "perguntar_ao_banco", {"pergunta": pergunta}
                )
            except ToolError as erro:
                print(f"\nFalha ao consultar o Gemini/banco: {erro}")
                return 1
            dados = resultado.data
            print("\nSQL gerado:", dados["sql"])
            if dados.get("truncado") and dados.get("aviso"):
                print("Aviso:", dados["aviso"])
            print("Resposta:", dados["resposta"])
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
