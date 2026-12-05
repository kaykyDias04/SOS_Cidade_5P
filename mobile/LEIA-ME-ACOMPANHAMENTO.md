# Acompanhamento 15/09/2026

Referências de código atualizadas em 04/12/2026. Detalhes atuais no `README.md`.

## Checklist e onde está no código

### 1. Aplicação em React Native com Expo, build somente para Android e iOS
- Projeto Expo (SDK 56) com `expo-router`, `expo-dev-client`, etc. — ver
  `mobile/package.json` e `mobile/app.json`.
- `mobile/app.json` tem os blocos `"ios"` (`bundleIdentifier`) e
  `"android"` (`package`, permissões) configurados para build nativo.
- ⚠️ **Atenção**: `mobile/app.json` também tem um bloco `"web"` (bundler
  metro + favicon) e `mobile/package.json` tem o script
  `"web": "expo start --web"` mais a dependência `react-native-web`. O
  enunciado pede para **não** habilitar PWA/web. O bloco continua no projeto;
  fica registrado para a equipe avaliar se isso pode ser interpretado como o
  framework "habilitado" para web.

### 2. Arquitetura MVVM ou MVC
O projeto segue uma separação que se aproxima de MVVM:
- **Model**: `mobile/src/lib/api.ts` (tipos `Denuncia`, `User`, chamadas HTTP
  ao backend).
- **ViewModel**: as stores Zustand em `mobile/src/store/`
  (`useAuthStore`, `useDenunciasStore`, `useNotificacoesStore`) concentram
  estado e ações; as regras puras ficam em `mobile/src/lib/`, com testes em
  `mobile/tests/`.
- **View**: as telas em `mobile/app/**/*.tsx` (ex.:
  `app/(denunciante)/home.tsx`, `app/(gestor)/dashboard.tsx`), que só
  renderizam UI e chamam as stores.

### 3. Integração com o backend
- `mobile/src/lib/api.ts` centraliza as chamadas HTTP (`fetch`) para a API
  (`authAPI`, `denunciasAPI`, `usersAPI`, `notificacoesAPI`), lendo a URL base
  de `process.env.EXPO_PUBLIC_API_URL`.
- Autenticação via token enviado no header `Authorization`; o armazenamento
  está em `mobile/src/lib/tokenStorage.ts` (`expo-secure-store` no aparelho,
  `sessionStorage` no web).
