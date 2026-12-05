"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useDenuncias } from "@/src/hooks/useDenuncias";
import { ErroDeCarga } from "@/src/components/erro-de-carga";

const MapaOcorrencias = dynamic(
  () =>
    import("@/src/components/mapa-ocorrencias").then(
      (mod) => mod.MapaOcorrencias
    ),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <div>
          <Skeleton className="h-8 w-64 mb-2" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="w-full rounded-xl" style={{ height: 'clamp(350px, calc(100vh - 220px), 700px)' }} />
      </div>
    ),
  }
);

export default function MapaOcorrenciasPage() {
  const { denuncias, loading, error, refetch } = useDenuncias("todas");

  if (loading) {
    return (
      <div className="w-full">
        <div className="space-y-4">
          <div>
            <Skeleton className="h-8 w-64 mb-2" />
            <Skeleton className="h-4 w-80" />
          </div>
          <Skeleton className="w-full rounded-xl" style={{ height: 'clamp(350px, calc(100vh - 220px), 700px)' }} />
        </div>
      </div>
    );
  }

  if (error) {
    return <ErroDeCarga mensagem={`Erro ao carregar denúncias: ${error}`} onTentarNovamente={refetch} />;
  }

  return (
    <div className="w-full">
      <MapaOcorrencias denuncias={denuncias} />
    </div>
  );
}
