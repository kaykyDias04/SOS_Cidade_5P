"use client";

import { useEffect, useState } from "react";
import { denunciasAPI } from "@/src/lib/api";
import { listaImagens } from "@/src/lib/denuncia.mjs";

/**
 * Fotos de uma denúncia. As listagens vêm sem imagens, então elas são buscadas
 * por id quando este componente é exibido.
 */
export function FotosDenuncia({ denunciaId }: { readonly denunciaId: number }) {
  const [imagens, setImagens] = useState<string[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [selecionada, setSelecionada] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    void denunciasAPI.getById(denunciaId).then((res) => {
      if (!ativo) return;
      if (res.success && res.data) setImagens(listaImagens(res.data.imagens));
      else setErro(res.error || "Erro desconhecido");
    });
    return () => {
      ativo = false;
    };
  }, [denunciaId, tentativa]);

  if (erro) {
    return (
      <p role="alert" className="text-xs text-red-600">
        Não foi possível carregar as fotos.{" "}
        <button
          type="button"
          className="underline cursor-pointer"
          onClick={() => {
            setErro(null);
            setTentativa((n) => n + 1);
          }}
        >
          Tentar novamente
        </button>
      </p>
    );
  }

  if (!imagens) return <p role="status" className="text-xs text-stone-500 animate-pulse">Carregando fotos...</p>;

  if (imagens.length === 0) {
    return <p className="text-xs text-stone-500 italic">Nenhuma foto foi anexada a esta denúncia.</p>;
  }

  if (selecionada) {
    return (
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem em data URL */}
        <img
          src={selecionada}
          alt="Foto ampliada"
          className="w-full max-h-72 object-contain rounded-lg border border-stone-200 bg-stone-50"
        />
        <button
          type="button"
          onClick={() => setSelecionada(null)}
          className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded hover:bg-black/80 cursor-pointer"
        >
          Voltar para miniaturas
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {imagens.map((src, i) => (
        <button
          key={i}
          type="button"
          onClick={() => setSelecionada(src)}
          aria-label={`Ampliar foto ${i + 1}`}
          className="w-20 h-20 rounded-lg overflow-hidden border border-stone-200 hover:border-sky-400 transition-colors cursor-pointer bg-stone-50"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- imagem em data URL */}
          <img src={src} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />
        </button>
      ))}
    </div>
  );
}
