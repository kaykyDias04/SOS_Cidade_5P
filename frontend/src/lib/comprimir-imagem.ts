import { dimensoesReduzidas, erroImagem, tipoImagemAceito } from '@/src/lib/imagens.mjs';

export type ImagemPreparada = { dataUrl: string; erro?: never } | { erro: string; dataUrl?: never };

function lerComoDataUrl(arquivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result as string);
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

async function reduzirParaJpeg(arquivo: File): Promise<string> {
  const bitmap = await createImageBitmap(arquivo);
  try {
    const { largura, altura } = dimensoesReduzidas(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Canvas indisponível');
    contexto.fillStyle = '#fff'; // JPEG não tem transparência
    contexto.fillRect(0, 0, largura, altura);
    contexto.drawImage(bitmap, 0, 0, largura, altura);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    bitmap.close();
  }
}

/**
 * Valida e reduz uma foto antes do envio. A recodificação também descarta os
 * metadados do arquivo (como a localização). GIF segue como está, pela animação.
 */
export async function prepararImagem(arquivo: File): Promise<ImagemPreparada> {
  if (!tipoImagemAceito(arquivo.type)) {
    return { erro: `"${arquivo.name}": formato não aceito. Use JPG, PNG, WebP ou GIF.` };
  }
  try {
    const dataUrl = arquivo.type === 'image/gif' ? await lerComoDataUrl(arquivo) : await reduzirParaJpeg(arquivo);
    const erro = erroImagem(dataUrl);
    return erro ? { erro: `"${arquivo.name}": ${erro}` } : { dataUrl };
  } catch {
    return { erro: `"${arquivo.name}": este navegador não conseguiu ler a imagem. Converta para JPG ou PNG.` };
  }
}
