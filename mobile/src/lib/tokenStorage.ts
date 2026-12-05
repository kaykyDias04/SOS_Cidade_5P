import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Nativo: token no SecureStore (criptografado pelo aparelho).
// Web: sessionStorage, que é descartado ao fechar a aba.

const web = Platform.OS === 'web';
const abaAtual = () => (typeof window !== 'undefined' ? window.sessionStorage : undefined);

if (web && typeof window !== 'undefined') {
  // Apaga o que versões anteriores deixaram no localStorage.
  ['authToken', 'userRole', 'auth-storage'].forEach((k) => window.localStorage?.removeItem(k));
}

const armazenamentoWeb = {
  getItem: async (chave: string) => abaAtual()?.getItem(chave) ?? null,
  setItem: async (chave: string, valor: string) => {
    abaAtual()?.setItem(chave, valor);
  },
  removeItem: async (chave: string) => {
    abaAtual()?.removeItem(chave);
  },
};

export const cofreToken = web
  ? armazenamentoWeb
  : {
      getItem: (chave: string) => SecureStore.getItemAsync(chave),
      setItem: (chave: string, valor: string) => SecureStore.setItemAsync(chave, valor),
      removeItem: (chave: string) => SecureStore.deleteItemAsync(chave),
    };

/** Dados não secretos da sessão (usuário logado). */
export const armazenamentoSessao = web ? armazenamentoWeb : AsyncStorage;

export const CHAVE_TOKEN = 'authToken';
