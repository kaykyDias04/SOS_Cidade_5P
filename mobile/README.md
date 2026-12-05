# SOS-Cidade Mobile

App React Native + Expo (SDK 56, `expo-router`) do projeto S.O.S Cidade, consumindo o mesmo backend da versão web. Alvo principal: Android e iOS. O bundle web (`npm run web`) existe para desenvolvimento e demonstração.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `app/` | Telas e navegação (`(public)`, `(denunciante)`, `(gestor)`) |
| `src/store/` | Estado e ações (Zustand): sessão, denúncias, notificações |
| `src/lib/` | Cliente da API e regras compartilhadas |
| `src/components/` | Componentes reutilizáveis |
| `tests/` | Testes unitários (`node --test`) |

As regras sem dependência de React Native ficam em `src/lib/` e têm teste: `status`, `datas`, `tipos`, `denunciaPayload`, `sessao`, `erros`, `paginacao`, `geo` e `notificacoesRegra`. Entre esses módulos, imports de valor usam a extensão `.ts` para o Node conseguir executá-los.

## Como rodar

1. `npm install`
2. Definir `EXPO_PUBLIC_API_URL` (variável de ambiente ou `.env` local) com o endereço do backend. Sem ela o app usa `http://localhost:8000`, que em celular físico aponta para o próprio aparelho: use o IP da máquina. Os builds EAS usam o valor de `eas.json`.
3. `npm start` e abrir no emulador, no development build ou no Expo Go.

## Verificações

```
npm run typecheck
npm test            # requer Node 22.18+ ou 24 (execução direta de .ts)
```

## Sessão

- O login devolve `{ user, token }`; toda requisição envia `Authorization: Bearer <token>`, sem cookies.
- Android/iOS: token no `expo-secure-store`. Web: `sessionStorage`, descartado ao fechar a aba.
- Resposta 401, ou 403 com o cabeçalho `X-Session-Invalid: 1`, encerra a sessão e volta ao login. No web, o backend precisa expor esse cabeçalho no CORS.

## Dados

- O cidadão usa `/denuncias/minhas`; o gestor usa `/denuncias`. As listagens são carregadas por completo, em páginas de até 500, com `_imagens=0`. As imagens vêm de `GET /denuncias/:id` ao abrir o detalhe.
- Situações: `Em Andamento` e `Finalizada` (`Resolvido`, de dados antigos, conta como finalizada).
- Datas são enviadas em `YYYY-MM-DD` e exibidas em `dd/mm/aaaa`; registros antigos em `dd/mm/aaaa` também são lidos.
- A lista de tipos em `src/lib/tipos.ts` deve ser igual à do portal web.

## Notificações

O cidadão vê em "Notificações" (sino na tela inicial) o que vem de `GET /notificacoes`. Com o app aberto, a lista é consultada a cada minuto e ao voltar para o primeiro plano; itens novos não lidos geram um aviso local no aparelho. Não há push remoto: com o app fechado nada é avisado. O servidor só notifica denúncias identificadas.

## Permissões

O app só pede acesso à galeria (anexar imagens) e permissão de notificação. Localização, câmera e microfone não são usados; câmera e microfone estão bloqueados na configuração do `expo-image-picker`.

## Mapa no Android: chave do Google Maps (pendente)

O `app.json` **não tem chave do Google Maps**. No Expo Go o mapa funciona com a chave do próprio Expo Go, mas em development build, preview ou produção (EAS) o `react-native-maps` no Android precisa de uma chave sua; sem ela a tela do mapa não funciona (pode fechar o app).

Para configurar:

1. No Google Cloud, ativar "Maps SDK for Android" e criar uma chave restrita ao pacote `com.soscidade.mobile` e à impressão SHA-1 do certificado de assinatura.
2. Adicionar o plugin em `app.json` (ou ler de uma variável de ambiente em um `app.config.js`, para não versionar a chave):

```json
["react-native-maps", { "androidGoogleMapsApiKey": "SUA_CHAVE" }]
```

3. Gerar um novo build.

A API não guarda coordenadas: a posição de cada marcador é aproximada pelo bairro e é sempre a mesma para a mesma denúncia. No web, o mapa é substituído por uma lista agrupada por bairro.
