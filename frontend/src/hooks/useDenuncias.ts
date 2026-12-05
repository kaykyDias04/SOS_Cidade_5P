import { useCallback, useEffect } from 'react';
import { useDenunciasStore } from '@/src/store/useDenunciasStore';
import type { EscopoDenuncias } from '@/src/lib/api';

/**
 * Lista completa de denúncias do escopo (sem imagens), compartilhada entre as
 * telas que a usam. "loading" só vale até a primeira carga: recargas mantêm os
 * dados na tela.
 */
export function useDenuncias(escopo: EscopoDenuncias) {
  const lista = useDenunciasStore((state) => state.listas[escopo]);
  const buscar = useDenunciasStore((state) => state.buscar);

  useEffect(() => {
    void buscar(escopo);
  }, [buscar, escopo]);

  const refetch = useCallback(() => buscar(escopo, { forcar: true }), [buscar, escopo]);

  return {
    denuncias: lista.denuncias,
    loading: !lista.carregada && !lista.error,
    // Se uma recarga falhar, os dados anteriores continuam visíveis.
    error: lista.carregada ? null : lista.error,
    refetch,
  };
}
