# S.O.S Cidade — Web

Aplicação Next.js (App Router) do S.O.S Cidade: área do denunciante e painel do gestor.

## Desenvolvimento

```bash
npm ci
npm run dev        # http://localhost:3000, com a API em http://localhost:8000
```

## Verificações

```bash
npm test                              # regras da aplicação (node:test)
npm run lint
npx tsc --noEmit --incremental false
npm run build
```

## Comunicação com a API

O navegador chama apenas `/api/*`, na mesma origem do site, e o Next repassa a
requisição (`rewrites` em `next.config.ts`).

| Variável | Uso |
|---|---|
| `API_PROXY_TARGET` | Destino do repasse (no Docker Compose, `http://api:8000`) |
| `NEXT_PUBLIC_API_URL` | Usada se `API_PROXY_TARGET` não existir |

Sem nenhuma das duas, o destino é `http://localhost:8000`. O valor é gravado no
`next build`; no Docker, passe como `--build-arg`.

A API recebe o cabeçalho `Origin` do site: o endereço publicado do web precisa
estar em `FRONTEND_URL` no backend.

## Sessão

- A sessão é o cookie `authToken`, `HttpOnly`, definido por `POST /auth/login`.
  O JavaScript não o lê nem grava; o navegador guarda só o perfil para exibição.
- O cookie é `Secure`: fora de `localhost`, o site precisa ser servido por HTTPS.
- `src/middleware.ts` lê o papel no JWT apenas para decidir a navegação. A
  autorização é feita pela API.
- Resposta `401`, ou `403` com `X-Session-Invalid: 1`, encerra a sessão e volta
  para `/login`.

## Regras compartilhadas

Tipos de denúncia, situações, datas e validações ficam em `src/lib/*.mjs`, que é
o que os testes em `tests/` executam. Os rótulos de tipo de denúncia precisam ser
os mesmos do aplicativo mobile.
