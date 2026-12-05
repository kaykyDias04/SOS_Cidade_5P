import '../src/config/load-env';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { encrypt } from '../src/lib/crypto';
import { senhaDeSeed } from '../src/config/senha-seed';

const prisma = new PrismaClient();

interface DemoDenunciaSpec {
  protocolo: string;
  tipoDenuncia: string;
  bairroOcorrencia: string;
  descricaoOcorrencia: string;
  situacao: 'Em Andamento' | 'Finalizada';
  identificacao: boolean;
  nomeDenunciante: string;
  preferenciaChuva: 'alerta' | 'chuvoso' | 'seco';
  dataFallbackIso: string;
}

const DEMO_DENUNCIAS: DemoDenunciaSpec[] = [
  {
    protocolo: 'DEMO-2026-001',
    tipoDenuncia: 'Alagamento / Esgoto',
    bairroOcorrencia: 'Boa Viagem',
    descricaoOcorrencia: 'Acúmulo severo de água da chuva bloqueando duas faixas na Av. Conselheiro Aguiar.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Mariana Costa',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-03',
  },
  {
    protocolo: 'DEMO-2026-002',
    tipoDenuncia: 'Limpeza de Bueiro (Boca de Lobo)',
    bairroOcorrencia: 'Afogados',
    descricaoOcorrencia: 'Bueiros completamente obstruídos por resíduos causando alagamento rápido após a chuva.',
    situacao: 'Em Andamento',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-03',
  },
  {
    protocolo: 'DEMO-2026-003',
    tipoDenuncia: 'Alagamento / Esgoto',
    bairroOcorrencia: 'Imbiribeira',
    descricaoOcorrencia: 'Av. Mascarenhas de Morais com lâmina d’água acima do meio-fio prejudicando ônibus.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Carlos Eduardo Lima',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-03',
  },
  {
    protocolo: 'DEMO-2026-004',
    tipoDenuncia: 'Poda de Árvore / Árvore Caída',
    bairroOcorrencia: 'Casa Forte',
    descricaoOcorrencia: 'Galho de grande porte caiu sobre a calçada após rajadas de vento e chuva forte.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Fernanda Albuquerque',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-05',
  },
  {
    protocolo: 'DEMO-2026-005',
    tipoDenuncia: 'Buraco na Via',
    bairroOcorrencia: 'Madalena',
    descricaoOcorrencia: 'Cratera aberta no asfalto encharcado próxima ao cruzamento da Rua Real da Torre.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Rafael Nogueira',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-05',
  },
  {
    protocolo: 'DEMO-2026-006',
    tipoDenuncia: 'Alagamento / Esgoto',
    bairroOcorrencia: 'Boa Vista',
    descricaoOcorrencia: 'Rua do Hospício alagada com retorno de esgoto em frente aos pontos de parada.',
    situacao: 'Em Andamento',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-05',
  },
  {
    protocolo: 'DEMO-2026-007',
    tipoDenuncia: 'Limpeza de Bueiro (Boca de Lobo)',
    bairroOcorrencia: 'Torre',
    descricaoOcorrencia: 'Boca de lobo entupida com folhas e plásticos impedindo escoamento pluvial.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Beatriz Menezes',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-10',
  },
  {
    protocolo: 'DEMO-2026-008',
    tipoDenuncia: 'Alagamento / Esgoto',
    bairroOcorrencia: 'Ibura',
    descricaoOcorrencia: 'Água das chuvas descendo com força pela ladeira e invadindo residências.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'José Henrique Silva',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-10',
  },
  {
    protocolo: 'DEMO-2026-009',
    tipoDenuncia: 'Poda de Árvore / Árvore Caída',
    bairroOcorrencia: 'Graças',
    descricaoOcorrencia: 'Árvore inclinada ameaçando rede elétrica após temporal na Rua das Creoulas.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Patrícia Vasconcelos',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-10',
  },
  {
    protocolo: 'DEMO-2026-010',
    tipoDenuncia: 'Buraco na Via',
    bairroOcorrencia: 'Várzea',
    descricaoOcorrencia: 'Asfalto cedeu próximo à Av. Professor Moraes Rego, acumulando água barrenta.',
    situacao: 'Em Andamento',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-14',
  },
  {
    protocolo: 'DEMO-2026-011',
    tipoDenuncia: 'Alagamento / Esgoto',
    bairroOcorrencia: 'IPSEP',
    descricaoOcorrencia: 'Rua Jean Emile Favre com pontos profundos de alagamento há mais de 3 horas.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Tiago Cavalcanti',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-14',
  },
  {
    protocolo: 'DEMO-2026-012',
    tipoDenuncia: 'Limpeza de Bueiro (Boca de Lobo)',
    bairroOcorrencia: 'Casa Amarela',
    descricaoOcorrencia: 'Galerias pluviais transbordando próximo ao mercado público durante pancadas de chuva.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Luciana Ferreira',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-04-14',
  },
  {
    protocolo: 'DEMO-2026-013',
    tipoDenuncia: 'Foco de Dengue / Água Parada',
    bairroOcorrencia: 'Encruzilhada',
    descricaoOcorrencia: 'Poças permanentes de água da chuva em terreno aberto com risco de proliferação de mosquitos.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Daniela Rocha',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-17',
  },
  {
    protocolo: 'DEMO-2026-014',
    tipoDenuncia: 'Buraco na Via',
    bairroOcorrencia: 'Santo Amaro',
    descricaoOcorrencia: 'Vários buracos cobertos pela água da chuva na Av. Cruz Cabugá causando danos a veículos.',
    situacao: 'Finalizada',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-17',
  },
  {
    protocolo: 'DEMO-2026-015',
    tipoDenuncia: 'Iluminação Pública',
    bairroOcorrencia: 'Pina',
    descricaoOcorrencia: 'Três luminárias apagaram após chuva e ventania na orla.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'André Barbosa',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-19',
  },
  {
    protocolo: 'DEMO-2026-016',
    tipoDenuncia: 'Limpeza de Bueiro (Boca de Lobo)',
    bairroOcorrencia: 'Boa Viagem',
    descricaoOcorrencia: 'Grade de drenagem quebrada e obstruída na Rua dos Navegantes.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Camila Andrade',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-19',
  },
  {
    protocolo: 'DEMO-2026-017',
    tipoDenuncia: 'Foco de Dengue / Água Parada',
    bairroOcorrencia: 'Água Fria',
    descricaoOcorrencia: 'Recipientes e entulho acumulando água parada após semana chuvosa.',
    situacao: 'Em Andamento',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-21',
  },
  {
    protocolo: 'DEMO-2026-018',
    tipoDenuncia: 'Poda de Árvore / Árvore Caída',
    bairroOcorrencia: 'Espinheiro',
    descricaoOcorrencia: 'Ramos pesados encostando na fiação elétrica depois da chuva.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Paulo Roberto Mendes',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-21',
  },
  {
    protocolo: 'DEMO-2026-019',
    tipoDenuncia: 'Buraco na Via',
    bairroOcorrencia: 'Caxangá',
    descricaoOcorrencia: 'Faixa exclusiva com afundamento de pista agravado pelas chuvas.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Gustavo Henrique',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-23',
  },
  {
    protocolo: 'DEMO-2026-020',
    tipoDenuncia: 'Alagamento / Esgoto',
    bairroOcorrencia: 'Arruda',
    descricaoOcorrencia: 'Canal próximo à Av. Beberibe transbordou parcialmente após precipitação intensa.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Renata Santana',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-23',
  },
  {
    protocolo: 'DEMO-2026-021',
    tipoDenuncia: 'Foco de Dengue / Água Parada',
    bairroOcorrencia: 'Iputinga',
    descricaoOcorrencia: 'Água estagnada em calha abandonada de imóvel fechado.',
    situacao: 'Finalizada',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-26',
  },
  {
    protocolo: 'DEMO-2026-022',
    tipoDenuncia: 'Limpeza de Bueiro (Boca de Lobo)',
    bairroOcorrencia: 'Afogados',
    descricaoOcorrencia: 'Bueiro assoreado provocando retorno de água pluvial na Estrada dos Remédios.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Sérgio Monteiro',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-26',
  },
  {
    protocolo: 'DEMO-2026-023',
    tipoDenuncia: 'Buraco na Via',
    bairroOcorrencia: 'Imbiribeira',
    descricaoOcorrencia: 'Buraco profundo na saída da ponte comprometendo tráfego local.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Larissa Gomes',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-29',
  },
  {
    protocolo: 'DEMO-2026-024',
    tipoDenuncia: 'Vazamento de Água Potável',
    bairroOcorrencia: 'Cordeiro',
    descricaoOcorrencia: 'Tubulação rompida jorrando água limpa na calçada desde a madrugada.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Eduardo Paiva',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-04-29',
  },
  {
    protocolo: 'DEMO-2026-025',
    tipoDenuncia: 'Iluminação Pública',
    bairroOcorrencia: 'Derby',
    descricaoOcorrencia: 'Poste com lâmpada piscando continuamente próximo à praça.',
    situacao: 'Finalizada',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-05-02',
  },
  {
    protocolo: 'DEMO-2026-026',
    tipoDenuncia: 'Alagamento / Esgoto',
    bairroOcorrencia: 'San Martin',
    descricaoOcorrencia: 'Rua alagada com dificuldade de passagem para pedestres e ambulâncias.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Vanessa Bezerra',
    preferenciaChuva: 'alerta',
    dataFallbackIso: '2026-05-04',
  },
  {
    protocolo: 'DEMO-2026-027',
    tipoDenuncia: 'Limpeza de Bueiro (Boca de Lobo)',
    bairroOcorrencia: 'Tamarineira',
    descricaoOcorrencia: 'Acúmulo de areia e folhas nas bocas de lobo da Av. Norte.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Marcos Vinícius',
    preferenciaChuva: 'chuvoso',
    dataFallbackIso: '2026-05-04',
  },
  {
    protocolo: 'DEMO-2026-028',
    tipoDenuncia: 'Descarte Irregular de Lixo',
    bairroOcorrencia: 'São José',
    descricaoOcorrencia: 'Descarte de móveis velhos e restos de obra na calçada.',
    situacao: 'Em Andamento',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-06',
  },
  {
    protocolo: 'DEMO-2026-029',
    tipoDenuncia: 'Iluminação Pública',
    bairroOcorrencia: 'Rosarinho',
    descricaoOcorrencia: 'Trecho escuro na Rua Santos Dumont com dois postes apagados.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Juliana Peixoto',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-08',
  },
  {
    protocolo: 'DEMO-2026-030',
    tipoDenuncia: 'Calçada Irregular',
    bairroOcorrencia: 'Boa Vista',
    descricaoOcorrencia: 'Calçada quebrada sem acessibilidade para cadeirantes.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Rodrigo Tavares',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-10',
  },
  {
    protocolo: 'DEMO-2026-031',
    tipoDenuncia: 'Sinalização Danificada',
    bairroOcorrencia: 'Parnamirim',
    descricaoOcorrencia: 'Placa de parada obrigatória torta e sem visibilidade no cruzamento.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Helena Duarte',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-12',
  },
  {
    protocolo: 'DEMO-2026-032',
    tipoDenuncia: 'Descarte Irregular de Lixo',
    bairroOcorrencia: 'Campo Grande',
    descricaoOcorrencia: 'Ponto viciado de lixo doméstico próximo à parada de ônibus.',
    situacao: 'Em Andamento',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-15',
  },
  {
    protocolo: 'DEMO-2026-033',
    tipoDenuncia: 'Buraco na Via',
    bairroOcorrencia: 'Jardim São Paulo',
    descricaoOcorrencia: 'Desgaste do pavimento dificultando passagem de veículos pequenos.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Fábio Correia',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-18',
  },
  {
    protocolo: 'DEMO-2026-034',
    tipoDenuncia: 'Terreno Baldio Sujo',
    bairroOcorrencia: 'Tejipió',
    descricaoOcorrencia: 'Terreno sem muro com mato alto e acúmulo de resíduos.',
    situacao: 'Em Andamento',
    identificacao: true,
    nomeDenunciante: 'Aline Siqueira',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-20',
  },
  {
    protocolo: 'DEMO-2026-035',
    tipoDenuncia: 'Manutenção de Parques e Praças',
    bairroOcorrencia: 'Jaqueira',
    descricaoOcorrencia: 'Bancos danificados e necessidade de reparo na pista de caminhada.',
    situacao: 'Finalizada',
    identificacao: true,
    nomeDenunciante: 'Bruno Azevedo',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-22',
  },
  {
    protocolo: 'DEMO-2026-036',
    tipoDenuncia: 'Poluição Sonora (Comercial/Obras)',
    bairroOcorrencia: 'Boa Viagem',
    descricaoOcorrencia: 'Equipamento de som acima do limite permitido durante a madrugada.',
    situacao: 'Finalizada',
    identificacao: false,
    nomeDenunciante: 'Anônimo',
    preferenciaChuva: 'seco',
    dataFallbackIso: '2026-05-25',
  },
];

function isoParaBr(isoDate: string): string {
  const [ano, mes, dia] = isoDate.split('-');
  return `${dia}/${mes}/${ano}`;
}

async function resolverDatasAlinhadas(): Promise<{
  alerta: string[];
  chuvoso: string[];
  seco: string[];
}> {
  try {
    const registros = await prisma.climaHistorico.findMany({
      where: { cidade: { equals: 'recife', mode: 'insensitive' } },
      orderBy: { data: 'asc' },
    });

    if (registros.length === 0) {
      return { alerta: [], chuvoso: [], seco: [] };
    }

    const alerta = registros
      .filter((r) => (r.precipitacaoMm ?? 0) >= 20)
      .sort((a, b) => (b.precipitacaoMm ?? 0) - (a.precipitacaoMm ?? 0))
      .map((r) => r.data.toISOString().slice(0, 10));

    const chuvoso = registros
      .filter((r) => (r.precipitacaoMm ?? 0) > 0 && (r.precipitacaoMm ?? 0) < 20)
      .sort((a, b) => (b.precipitacaoMm ?? 0) - (a.precipitacaoMm ?? 0))
      .map((r) => r.data.toISOString().slice(0, 10));

    const seco = registros
      .filter((r) => r.precipitacaoMm === 0)
      .map((r) => r.data.toISOString().slice(0, 10));

    const todos = registros.map((r) => r.data.toISOString().slice(0, 10));
    return {
      alerta: alerta.length > 0 ? alerta : chuvoso.length > 0 ? chuvoso : todos,
      chuvoso: chuvoso.length > 0 ? chuvoso : alerta.length > 0 ? alerta : todos,
      seco: seco.length > 0 ? seco : todos,
    };
  } catch {
    return { alerta: [], chuvoso: [], seco: [] };
  }
}

async function main() {
  const passwordHash = await bcrypt.hash(senhaDeSeed('SEED_DEMO_SENHA', 'Demo@123'), 10);

  const cidadaoDemo = await prisma.user.upsert({
    where: { email: 'cidadao.demo@soscidade.com' },
    update: {
      name: 'Cidadão Demo Recife',
      role: 'DENUNCIANTE',
    },
    create: {
      email: 'cidadao.demo@soscidade.com',
      name: 'Cidadão Demo Recife',
      password: passwordHash,
      role: 'DENUNCIANTE',
    },
  });

  const datasClima = await resolverDatasAlinhadas();
  const contadores = { alerta: 0, chuvoso: 0, seco: 0 };

  let inseridasOuAtualizadas = 0;

  for (const item of DEMO_DENUNCIAS) {
    const listaDatas = datasClima[item.preferenciaChuva];
    const idx = contadores[item.preferenciaChuva]++;
    const dataIso = listaDatas.length > 0 ? listaDatas[idx % listaDatas.length] : item.dataFallbackIso;
    const dataBr = isoParaBr(dataIso);
    const createdAt = new Date(`${dataIso}T14:00:00.000Z`);
    const updatedAt =
      item.situacao === 'Finalizada' ? new Date(`${dataIso}T20:30:00.000Z`) : createdAt;

    const nomeCriptografado = encrypt(item.identificacao ? item.nomeDenunciante : 'Anônimo');
    const descricaoCriptografada = encrypt(item.descricaoOcorrencia);

    await prisma.denuncia.upsert({
      where: { protocolo: item.protocolo },
      update: {
        tipoDenuncia: item.tipoDenuncia,
        identificacao: item.identificacao,
        nomeDenunciante: nomeCriptografado,
        userId: cidadaoDemo.id,
        bairroOcorrencia: item.bairroOcorrencia,
        descricaoOcorrencia: descricaoCriptografada,
        dataOcorrencia: dataBr,
        situacao: item.situacao,
        createdAt,
        updatedAt,
      },
      create: {
        protocolo: item.protocolo,
        tipoDenuncia: item.tipoDenuncia,
        identificacao: item.identificacao,
        nomeDenunciante: nomeCriptografado,
        userId: cidadaoDemo.id,
        bairroOcorrencia: item.bairroOcorrencia,
        descricaoOcorrencia: descricaoCriptografada,
        dataOcorrencia: dataBr,
        situacao: item.situacao,
        imagens: null,
        createdAt,
        updatedAt,
      },
    });

    inseridasOuAtualizadas += 1;
  }

  console.log(
    `[seed-demo] Concluído: ${inseridasOuAtualizadas} denúncias de demonstração aplicadas de forma idempotente` +
      (datasClima.alerta.length > 0
        ? ' (alinhadas às datas reais de clima_historico no NeonDB).'
        : ' (usando datas fallback de 2026; execute a ETL e rode novamente se desejar alinhamento automático).')
  );
}

main()
  .catch((error) => {
    console.error('[seed-demo] Erro ao popular dados de demonstração:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
