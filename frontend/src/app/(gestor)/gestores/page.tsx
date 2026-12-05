"use client";

import { useCallback, useEffect, useState } from "react";
import { GestoresDataTable } from "@/src/components/gestores-data-table";
import { User, usersAPI } from "@/src/lib/api";
import { DataTableSkeleton } from "@/src/components/data-table-skeleton";

export default function GestoresPage() {
  const [data, setData] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const carregar = useCallback(
    () =>
      usersAPI.list("GESTOR").then((response) => {
        if (response.success && response.data) {
          setData(response.data);
          setError(null);
        } else {
          setError(response.error || "Erro ao carregar gestores.");
        }
        setLoading(false);
      }),
    []
  );

  const fetchGestores = () => {
    setLoading(true);
    setError(null);
    void carregar();
  };

  useEffect(() => {
    void carregar();
  }, [carregar]);

  if (loading) {
    return (
      <div className="w-full">
        <DataTableSkeleton columns={4} rows={6} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full flex items-center justify-center p-8">
        <div className="text-center">
          <p className="text-red-600 mb-4">Erro: {error}</p>
          <button
            onClick={fetchGestores}
            className="px-4 py-2 bg-sky-700 text-white rounded hover:bg-sky-800 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-3 sm:space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-800">Gestores do Sistema</h1>
        <p className="text-sm sm:text-base text-slate-500">Gerencie os usuários com permissão de acesso ao painel de gestão</p>
      </div>
      <div className="w-full bg-white rounded-xl shadow-sm border border-stone-200 p-2 sm:p-4">
        <GestoresDataTable data={data} onRefresh={fetchGestores} />
      </div>
    </div>
  );
}
