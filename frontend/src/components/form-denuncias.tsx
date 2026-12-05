"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { useState, useRef } from "react";
import { ImagePlus, X } from "lucide-react";

import { useRouter } from "next/navigation";
import { useDenunciasStore } from "@/src/store/useDenunciasStore";
import { TIPOS_DENUNCIA, montarPayloadDenuncia } from "@/src/lib/denuncia.mjs";
import {
  DESCRICAO_MAXIMA,
  MENSAGENS,
  isTextoCurto,
  protocoloDaResposta,
  validateDescription,
} from "@/src/lib/validation.mjs";
import { MAX_IMAGENS } from "@/src/lib/imagens.mjs";
import { prepararImagem } from "@/src/lib/comprimir-imagem";

import { Button } from "@/src/components/ui/button";
import { Textarea } from "@/src/components/ui/textarea";
import { Checkbox } from "@/src/components/ui/checkbox";
import { Switch } from "@/src/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/src/components/ui/select";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/src/components/ui/form";

import { ConfirmationModal } from "./confimation-form-dialog";
import { ProtocolModal } from "./protocol-modal";

const BAIRROS_RECIFE = [
  "Afogados",
  "Água Fria",
  "Arruda",
  "Beberibe",
  "Boa Viagem",
  "Boa Vista",
  "Brasília Teimosa",
  "Campo Grande",
  "Casa Amarela",
  "Caxangá",
  "Coelhos",
  "Cordeiro",
  "Derby",
  "Dois Irmãos",
  "Encruzilhada",
  "Espinheiro",
  "Graças",
  "Ibura",
  "Imbiribeira",
  "IPSEP",
  "Iputinga",
  "Jaqueira",
  "Jardim São Paulo",
  "Madalena",
  "Mustardinha",
  "Parnamirim",
  "Pina",
  "Prado",
  "Recife (Centro)",
  "Rosarinho",
  "San Martin",
  "Santo Amaro",
  "São José",
  "Tamarineira",
  "Tejipió",
  "Torre",
  "Torreão",
  "Várzea",
];

// Mesmas regras de validateDenunciaForm (src/lib/validation.mjs).
const denunciaSchema = z.object({
  tipoDenuncia: z.string().refine((v) => isTextoCurto(v), { message: MENSAGENS.tipoDenuncia }),
  isAnonima: z.boolean(),
  bairro: z.string().refine((v) => isTextoCurto(v, 2), { message: MENSAGENS.bairro }),
  descricao: z
    .string()
    .max(DESCRICAO_MAXIMA, { message: MENSAGENS.descricaoLonga })
    .refine((v) => validateDescription(v) || v.length > DESCRICAO_MAXIMA, { message: MENSAGENS.descricao }),
  consentimento: z.boolean().refine((v) => v, { message: MENSAGENS.consentimento }),
});

type DenunciaFormData = z.infer<typeof denunciaSchema>;

const VALORES_INICIAIS: DenunciaFormData = {
  tipoDenuncia: "",
  isAnonima: true,
  bairro: "",
  descricao: "",
  consentimento: false,
};

// Ordem alfabética, com "Outro" por último.
const TIPOS_ORDENADOS = [...TIPOS_DENUNCIA].sort((a, b) =>
  a === "Outro" ? 1 : b === "Outro" ? -1 : a.localeCompare(b, "pt-BR")
);

export function FormDenuncias() {
  const form = useForm<DenunciaFormData>({
    resolver: zodResolver(denunciaSchema),
    defaultValues: VALORES_INICIAIS,
  });

  const router = useRouter();
  const criarDenuncia = useDenunciasStore((state) => state.criar);

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isProtocolModalOpen, setIsProtocolModalOpen] = useState(false);
  const [dataToSubmit, setDataToSubmit] = useState<DenunciaFormData | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [generatedProtocol, setGeneratedProtocol] = useState<string | null>(null);
  const [imagens, setImagens] = useState<string[]>([]);
  const [processandoImagens, setProcessandoImagens] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    const vagas = MAX_IMAGENS - imagens.length;
    if (files.length > vagas) toast.error(`É possível anexar no máximo ${MAX_IMAGENS} fotos.`);

    setProcessandoImagens(true);
    for (const file of files.slice(0, vagas)) {
      const { dataUrl, erro } = await prepararImagem(file);
      if (erro !== undefined) toast.error(erro);
      else setImagens((prev) => [...prev, dataUrl].slice(0, MAX_IMAGENS));
    }
    setProcessandoImagens(false);
  }

  function removeImage(idx: number) {
    setImagens((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleFormValidation(values: DenunciaFormData) {
    setDataToSubmit(values);
    setIsConfirmModalOpen(true);
  }

  async function handleConfirmSubmit() {
    if (!dataToSubmit) return;
    setIsPending(true);

    const { denuncia, error } = await criarDenuncia(montarPayloadDenuncia(dataToSubmit, imagens));

    setIsPending(false);
    setIsConfirmModalOpen(false);

    if (!denuncia) {
      toast.error(error || "Ocorreu um problema ao registrar sua denúncia. Tente novamente.");
      return;
    }

    setGeneratedProtocol(protocoloDaResposta(denuncia));
    setDataToSubmit(null);
    setImagens([]);
    form.reset(VALORES_INICIAIS);
    setTimeout(() => setIsProtocolModalOpen(true), 300);
  }

  function handleCloseModal() {
    form.reset();
    setIsConfirmModalOpen(false);
    setDataToSubmit(null);
  }

  function handleCloseProtocolModal() {
    setIsProtocolModalOpen(false);
    setGeneratedProtocol(null);
    router.push("/homepage-denunciante");
  }

  return (
    <>
      <div className="w-full bg-white rounded-xl shadow-sm border border-stone-200 p-4 lg:p-6">


        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleFormValidation)}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="tipoDenuncia"
              render={({ field }) => (
                <FormItem className="w-full">
                  <FormLabel className="text-sm">Tipo do Problema:</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="text-sm cursor-pointer">
                        <SelectValue placeholder="Selecione a categoria" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {TIPOS_ORDENADOS.map((tipo) => (
                        <SelectItem key={tipo} className="text-md" value={tipo}>
                          {tipo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="isAnonima"
              render={({ field }) => (
                <FormItem className="w-full">
                  <div className="flex flex-row items-center justify-between rounded-lg border p-3 bg-gray-50/50">
                    <div className="space-y-0.5">
                      <FormLabel className="text-sm">Denúncia Anônima</FormLabel>
                      <FormDescription className="text-xs">
                        {field.value
                          ? "Sua identidade não será revelada."
                          : "Sua denúncia será identificada com seu nome."}
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        className="cursor-pointer"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </div>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="bairro"
              render={({ field }) => (
                <FormItem className="w-full">
                  <FormLabel className="text-sm">Bairro / Região (Recife):</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="text-sm cursor-pointer">
                        <SelectValue placeholder="Selecione o bairro" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="max-h-60">
                      {BAIRROS_RECIFE.map((bairro) => (
                        <SelectItem key={bairro} className="text-sm" value={bairro}>
                          {bairro}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="descricao"
              render={({ field }) => (
                <FormItem className="w-full">
                  <FormLabel className="text-sm">Descrição do Problema:</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Descreva o problema com o máximo de detalhes: localização exata, gravidade, há quanto tempo existe..."
                      className="resize-none placeholder:text-sm h-auto min-h-[100px]"
                      rows={4}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            {/* Campo de imagens — opcional, até 4 */}
            <div className="w-full space-y-2">
              <p className="text-sm font-medium leading-none">
                Fotos da Ocorrência{" "}
                <span className="text-stone-400 font-normal">(opcional, até 4)</span>
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif"
                multiple
                className="hidden"
                aria-label="Selecionar fotos da ocorrência"
                onChange={handleImageUpload}
              />
              <div className="flex flex-wrap gap-3">
                {imagens.map((src, idx) => (
                  <div key={idx} className="relative w-20 h-20">
                    {/* eslint-disable-next-line @next/next/no-img-element -- prévia em data URL */}
                    <img src={src} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover rounded-lg border border-stone-200" />
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      aria-label={`Remover foto ${idx + 1}`}
                      title="Remover foto"
                      className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-stone-800 text-white shadow hover:bg-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                {imagens.length < MAX_IMAGENS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={processandoImagens}
                    aria-label={`Adicionar fotos (${imagens.length} de ${MAX_IMAGENS})`}
                    className="w-20 h-20 rounded-lg border-2 border-dashed border-stone-300 flex flex-col items-center justify-center gap-1 text-stone-500 hover:border-sky-400 hover:text-sky-600 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <ImagePlus className="w-5 h-5" aria-hidden="true" />
                    <span className="text-[10px]">{processandoImagens ? "..." : `${imagens.length}/${MAX_IMAGENS}`}</span>
                  </button>
                )}
              </div>
              <p className="text-xs text-stone-500">
                Aceita JPG, PNG, WebP e GIF. As fotos são reduzidas antes do envio.
              </p>
            </div>

            <FormField
              control={form.control}
              name="consentimento"
              render={({ field }) => (
                <FormItem className="w-full">
                  <div className="flex flex-row items-center space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        className="cursor-pointer"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                    <FormLabel className="text-sm font-normal cursor-pointer leading-tight">
                      Autorizo o compartilhamento desta denúncia com os órgãos competentes da Prefeitura do Recife
                    </FormLabel>
                  </div>
                  <FormMessage className="text-xs" />
                </FormItem>
              )}
            />

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                size="lg"
                disabled={processandoImagens}
                className="w-full md:w-auto px-12 cursor-pointer bg-sky-700 hover:bg-sky-800 text-white font-semibold"
              >
                Enviar Denúncia
              </Button>
            </div>
          </form>
        </Form>
      </div>

      <ConfirmationModal
        isOpen={isConfirmModalOpen}
        onClose={handleCloseModal}
        onConfirm={handleConfirmSubmit}
        isPending={isPending}
        title="Confirmar Envio da Denúncia"
        description="Você confirma o registro desta denúncia urbana? Ela será encaminhada ao órgão responsável da Prefeitura do Recife."
        confirmButtonText="Confirmar"
        cancelButtonText="Cancelar"
      />

      <ProtocolModal
        isOpen={isProtocolModalOpen}
        onClose={handleCloseProtocolModal}
        onConfirm={handleCloseProtocolModal}
        title="Denúncia Registrada com Sucesso!"
        description={
          generatedProtocol
            ? `Sua denúncia foi encaminhada. Anote o número de protocolo para acompanhamento: ${generatedProtocol}`
            : "Sua denúncia foi encaminhada. Consulte o protocolo em Minhas Denúncias."
        }
      />
    </>
  );
}
