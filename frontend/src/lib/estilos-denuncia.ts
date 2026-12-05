import { isFinalizada, normalizarSituacao, SITUACAO } from '@/src/lib/denuncia.mjs';

const CORES_POR_TIPO = new Map<string, string>([
  ['poda de arvore / arvore caida', 'text-lime-700 border-lime-600'],
  ['calcada irregular', 'text-stone-700 border-stone-500'],
  ['foco de dengue / agua parada', 'text-red-700 border-red-600'],
  ['sinalizacao danificada', 'text-blue-700 border-blue-600'],
  ['limpeza de bueiro (boca de lobo)', 'text-teal-700 border-teal-600'],
  ['manutencao de parques e pracas', 'text-emerald-700 border-emerald-600'],
  ['animal de grande porte solto', 'text-rose-700 border-rose-600'],
  ['poluicao sonora (comercial/obras)', 'text-purple-700 border-purple-600'],
  ['vazamento de agua potavel', 'text-sky-700 border-sky-600'],
  ['terreno baldio sujo', 'text-amber-800 border-amber-700'],
  ["falta d'agua", 'text-indigo-700 border-indigo-600'],
  ['descarte irregular de lixo', 'text-green-700 border-green-600'],
  ['buraco na via', 'text-orange-700 border-orange-600'],
  ['iluminacao publica', 'text-yellow-700 border-yellow-500'],
  ['alagamento / esgoto', 'text-cyan-700 border-cyan-600'],
]);

export function classeBadgeTipo(tipo: string) {
  const chave = tipo.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return `bg-white ${CORES_POR_TIPO.get(chave) ?? 'text-gray-600 border-gray-500'}`;
}

export function classeBadgeSituacao(situacao: string) {
  if (isFinalizada(situacao)) return 'text-green-700 bg-green-50 border-green-300';
  if (normalizarSituacao(situacao) === SITUACAO.EM_ANDAMENTO) return 'text-orange-700 bg-orange-50 border-orange-300';
  return 'text-gray-600 bg-gray-50 border-gray-300';
}
