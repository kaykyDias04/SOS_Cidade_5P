"use client";

import { DenuncianteDenunciasDataTable } from "@/src/components/denunciante-data-table";
import { DataTableSkeleton } from "@/src/components/data-table-skeleton";
import { ErroDeCarga } from "@/src/components/erro-de-carga";
import { useDenuncias } from "@/src/hooks/useDenuncias";

export default function MinhasDenunciasPage() {
  const { denuncias, loading, error, refetch } = useDenuncias("minhas");

  if (loading) {
    return (
      <div className="w-full">
        <DataTableSkeleton columns={6} rows={8} />
      </div>
    );
  }

  if (error) {
    return <ErroDeCarga mensagem={`Erro ao carregar denúncias: ${error}`} onTentarNovamente={refetch} />;
  }

  return (
    <div className="w-full space-y-3 sm:space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-800">Minhas Denúncias</h1>
        <p className="text-sm sm:text-base text-slate-500">Acompanhe o status e o histórico das suas solicitações</p>
      </div>
      <div className="w-full bg-white rounded-xl shadow-sm border border-stone-200 p-2 sm:p-4">
        <DenuncianteDenunciasDataTable data={denuncias} />
      </div>
    </div>
  );
}
