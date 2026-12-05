import { Row } from "@tanstack/react-table";
import { DenunciaRow } from "./gestor-data-table";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogTrigger } from "./ui/dialog";
import { DialogContent } from "./ui/dialog";
import { DialogHeader } from "./ui/dialog";
import { DialogTitle } from "./ui/dialog";
import { DialogDescription } from "./ui/dialog";
import { Badge } from "@/src/components/ui/badge";
import { Eye, MapPin, Calendar, User, FileText, AlertCircle, ImageIcon } from "lucide-react";
import { FotosDenuncia } from "./fotos-denuncia";
import { formatarDataBr } from "@/src/lib/datas.mjs";
import { normalizarSituacao } from "@/src/lib/denuncia.mjs";
import { determineNomeDenunciante } from "@/src/lib/validation.mjs";
import { classeBadgeSituacao } from "@/src/lib/estilos-denuncia";

export function DescriptionCell({ row }: { row: Row<DenunciaRow> }) {
  const d = row.original;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Eye className="h-4 w-4" />
          Ver
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl overflow-hidden">
        <DialogHeader>
          <DialogTitle className="text-lg">Detalhes da Denúncia</DialogTitle>
          <DialogDescription className="break-all">
            Protocolo: <span className="font-bold">{d.protocolo}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-x-6 gap-y-4 py-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5" />
              Tipo
            </p>
            <p className="font-medium">{d.tipoDenuncia}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Data
            </p>
            <p className="font-medium">{formatarDataBr(d.dataOcorrencia)}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
              <User className="h-3.5 w-3.5" />
              Denunciante
            </p>
            <p className="font-medium">
              {determineNomeDenunciante({ isAnonima: !d.identificacao, userName: d.nomeDenunciante })}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              Bairro
            </p>
            <p className="font-medium">{d.bairroOcorrencia}</p>
          </div>
          <div className="col-span-2 space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" />
              Situação
            </p>
            <Badge className={`px-3 py-1 text-sm font-medium border rounded-full ${classeBadgeSituacao(d.situacao)}`}>
              {normalizarSituacao(d.situacao)}
            </Badge>
          </div>
          <div className="col-span-2 space-y-2 border-t pt-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Descrição Completa
            </p>
            <p className="text-sm bg-muted p-4 rounded-lg leading-relaxed whitespace-pre-wrap break-all overflow-hidden max-h-48 overflow-y-auto">
              {d.descricaoOcorrencia}
            </p>
          </div>

          <div className="col-span-2 space-y-2 border-t pt-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
              <ImageIcon className="h-3.5 w-3.5" />
              Fotos da Ocorrência
            </p>
            <FotosDenuncia denunciaId={d.id} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}