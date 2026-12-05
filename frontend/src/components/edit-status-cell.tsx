import { Row } from "@tanstack/react-table";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { Edit } from "lucide-react";
import { ConfirmationModal } from "./confimation-form-dialog";
import { type DenunciaRow } from "./gestor-data-table";
import { useState } from "react";
import { denunciasAPI } from "@/src/lib/api";
import { useDenunciasStore } from "@/src/store/useDenunciasStore";
import { useAuthStore } from "@/src/store/useAuthStore";
import { SITUACAO } from "@/src/lib/denuncia.mjs";
import { validateStatusUpdate } from "@/src/lib/validation.mjs";
import { toast } from "sonner";

export const EditStatusCell = ({ row }: { row: Row<DenunciaRow> }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<string>("");
  const [isUpdating, setIsUpdating] = useState(false);
  // A rota já é exclusiva de gestores; o perfil salvo pode ter sido apagado.
  const perfil = useAuthStore((state) => state.user?.role) ?? "GESTOR";
  const atualizarSituacaoLocal = useDenunciasStore((state) => state.atualizarSituacaoLocal);

  const handleSelectNovaSituacao = (novaSituacao: string) => {
    setPendingStatus(novaSituacao);
    setIsModalOpen(true);
  };

  const handleConfirmUpdate = async () => {
    setIsUpdating(true);
    const response = await denunciasAPI.updateSituacao(row.original.id, pendingStatus);
    setIsUpdating(false);
    setIsModalOpen(false);

    if (!response.success) {
      toast.error(
        response.status === 409 && response.error
          ? response.error
          : "Não foi possível atualizar o status no momento. Tente novamente."
      );
      return;
    }
    atualizarSituacaoLocal(row.original.id, response.data?.situacao || pendingStatus);
    toast.success(`Status atualizado para "${pendingStatus}"`);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 cursor-pointer">
            <Edit className="w-3 h-3 mr-2" />
            Editar
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {[SITUACAO.EM_ANDAMENTO, SITUACAO.FINALIZADA].map((opcao) => (
            <DropdownMenuItem
              key={opcao}
              onClick={() => handleSelectNovaSituacao(opcao)}
              // Finalizada não volta para Em Andamento: o backend recusa com 409.
              disabled={!validateStatusUpdate({ perfil, newStatus: opcao, currentStatus: row.original.situacao }).valid}
            >
              {opcao}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmationModal
        isOpen={isModalOpen}
        onClose={() => !isUpdating && setIsModalOpen(false)}
        onConfirm={handleConfirmUpdate}
        title="Atualizar Situação"
        description={`Tem certeza que deseja alterar o status da denúncia (Protocolo: ${row.original.protocolo}) para "${pendingStatus.toUpperCase()}"?`}
        isPending={isUpdating}
      />
    </>
  );
};
