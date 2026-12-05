"use client";

import { useMemo } from "react";
import { DenunciasDataTable } from "@/src/components/gestor-data-table";
import { useDenuncias } from "@/src/hooks/useDenuncias";
import { DataTableSkeleton } from "@/src/components/data-table-skeleton";
import { isFinalizada } from "@/src/lib/denuncia.mjs";
import type { Denuncia } from "@/src/lib/api";
import { ErroDeCarga } from "@/src/components/erro-de-carga";

// Oculta as finalizadas criadas há mais de um mês.
function recentes(denuncias: Denuncia[]) {
  const umMesAtras = new Date();
  umMesAtras.setMonth(umMesAtras.getMonth() - 1);
  return denuncias.filter((d) => !(isFinalizada(d.situacao) && new Date(d.createdAt) < umMesAtras));
}

export default function DenunciasRecentesPage() {
  const { denuncias, loading, error, refetch } = useDenuncias("todas");
  const data = useMemo(() => recentes(denuncias), [denuncias]);

  if (loading) {
    return (
      <div className="w-full">
        <DataTableSkeleton columns={8} rows={8} />
      </div>
    );
  }

  if (error) {
    return <ErroDeCarga mensagem={`Erro ao carregar denúncias: ${error}`} onTentarNovamente={refetch} />;
  }

  return (
    <div className="w-full space-y-3 sm:space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-800">Lista de denúncias recentes</h1>
        <p className="text-sm sm:text-base text-slate-500">Visualize todas as denúncias dos últimos dias</p>
      </div>
      <div className="w-full bg-white rounded-xl shadow-sm border border-stone-200 p-2 sm:p-4">
        <DenunciasDataTable data={data} />
      </div>
    </div>
  );
}
