// Tipos de denúncia. A lista de rótulos é a mesma do portal web.

export const TIPOS_DENUNCIA = [
  'Poda de Árvore / Árvore Caída',
  'Calçada Irregular',
  'Foco de Dengue / Água Parada',
  'Sinalização Danificada',
  'Limpeza de Bueiro (Boca de Lobo)',
  'Manutenção de Parques e Praças',
  'Animal de Grande Porte Solto',
  'Poluição Sonora (Comercial/Obras)',
  'Vazamento de Água Potável',
  'Terreno Baldio Sujo',
  "Falta D'Água",
  'Descarte Irregular de Lixo',
  'Buraco na Via',
  'Iluminação Pública',
  'Alagamento / Esgoto',
  'Outro',
] as const;

export type TipoDenuncia = (typeof TIPOS_DENUNCIA)[number];

export interface InfoTipo {
  curto: string;
  cor: string;
  /** Nome de ícone do Ionicons. */
  icone:
    | 'leaf-outline'
    | 'walk-outline'
    | 'bug-outline'
    | 'trail-sign-outline'
    | 'funnel-outline'
    | 'flower-outline'
    | 'paw-outline'
    | 'volume-high-outline'
    | 'water-outline'
    | 'trash-bin-outline'
    | 'close-circle-outline'
    | 'trash-outline'
    | 'warning-outline'
    | 'bulb-outline'
    | 'thunderstorm-outline'
    | 'document-text-outline';
  emoji: string;
}

const INFO: Record<TipoDenuncia, InfoTipo> = {
  'Poda de Árvore / Árvore Caída': { curto: 'Árvore', cor: '#15803D', icone: 'leaf-outline', emoji: '🌳' },
  'Calçada Irregular': { curto: 'Calçada', cor: '#A16207', icone: 'walk-outline', emoji: '🚶' },
  'Foco de Dengue / Água Parada': { curto: 'Dengue', cor: '#EF4444', icone: 'bug-outline', emoji: '🦟' },
  'Sinalização Danificada': { curto: 'Sinalização', cor: '#EA580C', icone: 'trail-sign-outline', emoji: '🚧' },
  'Limpeza de Bueiro (Boca de Lobo)': { curto: 'Bueiro', cor: '#0F766E', icone: 'funnel-outline', emoji: '🕳️' },
  'Manutenção de Parques e Praças': { curto: 'Praças', cor: '#65A30D', icone: 'flower-outline', emoji: '🌷' },
  'Animal de Grande Porte Solto': { curto: 'Animal solto', cor: '#BE185D', icone: 'paw-outline', emoji: '🐄' },
  'Poluição Sonora (Comercial/Obras)': { curto: 'Barulho', cor: '#7C3AED', icone: 'volume-high-outline', emoji: '📢' },
  'Vazamento de Água Potável': { curto: 'Vazamento', cor: '#0284C7', icone: 'water-outline', emoji: '🚰' },
  'Terreno Baldio Sujo': { curto: 'Terreno', cor: '#78716C', icone: 'trash-bin-outline', emoji: '🌾' },
  "Falta D'Água": { curto: 'Sem água', cor: '#3B82F6', icone: 'close-circle-outline', emoji: '💧' },
  'Descarte Irregular de Lixo': { curto: 'Lixo', cor: '#10B981', icone: 'trash-outline', emoji: '🗑️' },
  'Buraco na Via': { curto: 'Buraco', cor: '#92400E', icone: 'warning-outline', emoji: '⚠️' },
  'Iluminação Pública': { curto: 'Iluminação', cor: '#F59E0B', icone: 'bulb-outline', emoji: '💡' },
  'Alagamento / Esgoto': { curto: 'Alagamento', cor: '#6366F1', icone: 'thunderstorm-outline', emoji: '🌊' },
  Outro: { curto: 'Outro', cor: '#6B7280', icone: 'document-text-outline', emoji: '📋' },
};

const chave = (tipo: string) => tipo.trim().replace(/’/g, "'").toLowerCase();

// Map evita que textos como "constructor" ou "__proto__" achem propriedades de objeto.
const POR_CHAVE = new Map<string, TipoDenuncia>(TIPOS_DENUNCIA.map((t) => [chave(t), t]));

// Rótulos gravados por versões anteriores dos apps.
POR_CHAVE.set(chave('Foco de Dengue'), 'Foco de Dengue / Água Parada');
POR_CHAVE.set(chave('Alagamento'), 'Alagamento / Esgoto');

/** Rótulo canônico de um tipo atual ou antigo. Desconhecidos são preservados. */
export function tipoCanonico(tipo: string | null | undefined): string {
  const texto = (tipo ?? '').trim();
  return POR_CHAVE.get(chave(texto)) ?? texto;
}

export function infoTipo(tipo: string | null | undefined): InfoTipo {
  return INFO[POR_CHAVE.get(chave(tipo ?? '')) ?? 'Outro'];
}
