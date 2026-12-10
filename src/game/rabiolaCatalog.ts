export type RabiolaPackMeters = 20 | 40 | 50 | 80 | 100;

export interface RabiolaPackSpec {
  id: string;
  meters: RabiolaPackMeters;
  price: number;
  name: string;
  description: string;
}

export type RabiolaStyleGroup = 'cor' | 'combinacao';

export interface RabiolaStyleSpec {
  id: string;
  name: string;
  group: RabiolaStyleGroup;
  palette: readonly string[];
  description: string;
}

export const INITIAL_RABIOLA_STOCK_METERS = 20;
export const MAX_EQUIPPABLE_RABIOLA_METERS = 100;
export const DEFAULT_RABIOLA_STYLE_ID = 'preta';

export const RABIOLA_PACK_CATALOG: readonly RabiolaPackSpec[] = [
  {
    id: 'rabiola-pack-20m',
    meters: 20,
    price: 15,
    name: 'Rabiola 20 metros',
    description: 'Rolo prático com 20 metros prontos para dar estabilidade à pipa.',
  },
  {
    id: 'rabiola-pack-40m',
    meters: 40,
    price: 28,
    name: 'Rabiola 40 metros',
    description: 'Carretel médio com 40 metros de fitinhas equilibradas para vento moderado.',
  },
  {
    id: 'rabiola-pack-50m',
    meters: 50,
    price: 35,
    name: 'Rabiola 50 metros',
    description: 'Rolo de 50 metros reforçado para segurar pipas ágeis em rajadas.',
  },
  {
    id: 'rabiola-pack-80m',
    meters: 80,
    price: 52,
    name: 'Rabiola 80 metros',
    description: 'Rabiolão de 80 metros para pipas grandes e manobras firmes no alto.',
  },
  {
    id: 'rabiola-pack-100m',
    meters: 100,
    price: 64,
    name: 'Rabiola 100 metros',
    description: 'Pacote completo com 100 metros contínuos para máximo controle.',
  },
];

export const RABIOLA_STYLE_CATALOG: readonly RabiolaStyleSpec[] = [
  // Cores
  {
    id: 'branca',
    name: 'Branca',
    group: 'cor',
    palette: ['#f8fafc', '#e2e8f0'],
    description: 'Fitinhas brancas clássicas de alto contraste contra o céu.',
  },
  {
    id: 'preta',
    name: 'Preta',
    group: 'cor',
    palette: ['#0b0d11', '#171b22'],
    description: 'Fitinhas pretas tradicionais de combate brasileiro.',
  },
  {
    id: 'vermelha',
    name: 'Vermelha',
    group: 'cor',
    palette: ['#dc2626', '#ef4444'],
    description: 'Fitinhas vermelhas vibrantes fáceis de acompanhar à distância.',
  },
  {
    id: 'azul',
    name: 'Azul',
    group: 'cor',
    palette: ['#2563eb', '#3b82f6'],
    description: 'Fitinhas azul royal com corte limpo no vento.',
  },
  {
    id: 'verde',
    name: 'Verde',
    group: 'cor',
    palette: ['#16a34a', '#22c55e'],
    description: 'Fitinhas verde bandeira nítidas em dia claro.',
  },
  {
    id: 'amarela',
    name: 'Amarela',
    group: 'cor',
    palette: ['#eab308', '#facc15'],
    description: 'Fitinhas amarelo ouro muito visíveis ao entardecer.',
  },
  {
    id: 'roxa',
    name: 'Roxa',
    group: 'cor',
    palette: ['#7c3aed', '#a855f7'],
    description: 'Fitinhas roxo intenso para combinar com sedas escuras ou neon.',
  },
  {
    id: 'rosa',
    name: 'Rosa',
    group: 'cor',
    palette: ['#db2777', '#ec4899'],
    description: 'Fitinhas rosa choque chamativas no alto.',
  },
  {
    id: 'laranja',
    name: 'Laranja',
    group: 'cor',
    palette: ['#ea580c', '#f97316'],
    description: 'Fitinhas laranja forte inspiradas em rabiolas de festival.',
  },
  {
    id: 'colorida',
    name: 'Colorida',
    group: 'cor',
    palette: ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#ec4899', '#f97316'],
    description: 'Mistura alegre de várias cores sortidas em cada fitinha.',
  },

  // Combinações
  {
    id: 'vermelho-branco',
    name: 'Vermelho e branco',
    group: 'combinacao',
    palette: ['#dc2626', '#f8fafc'],
    description: 'Alternância clássica entre fitas vermelhas e brancas.',
  },
  {
    id: 'azul-branco',
    name: 'Azul e branco',
    group: 'combinacao',
    palette: ['#2563eb', '#f8fafc'],
    description: 'Sequência alternada em azul forte e branco puro.',
  },
  {
    id: 'preto-vermelho',
    name: 'Preto e vermelho',
    group: 'combinacao',
    palette: ['#0f172a', '#dc2626'],
    description: 'Combinação agressiva rubro-negra tradicional dos festivais.',
  },
  {
    id: 'verde-amarelo',
    name: 'Verde e amarelo',
    group: 'combinacao',
    palette: ['#16a34a', '#facc15'],
    description: 'Combinação brasileira alternando verde e amarelo.',
  },
  {
    id: 'rosa-branco',
    name: 'Rosa e branco',
    group: 'combinacao',
    palette: ['#ec4899', '#f8fafc'],
    description: 'Fitas alternadas em rosa vibrante e branco.',
  },
  {
    id: 'arco-iris',
    name: 'Arco-íris',
    group: 'combinacao',
    palette: ['#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7'],
    description: 'Degradê completo nas sete cores do arco-íris.',
  },
  {
    id: 'preto-branco',
    name: 'Preto e branco',
    group: 'combinacao',
    palette: ['#0f172a', '#f8fafc'],
    description: 'Alternância clássica em preto e branco de alto contraste.',
  },
  {
    id: 'azul-amarelo',
    name: 'Azul e amarelo',
    group: 'combinacao',
    palette: ['#2563eb', '#facc15'],
    description: 'Fitas alternadas em azul cobalto e amarelo ouro.',
  },
  {
    id: 'roxo-limao',
    name: 'Roxo e verde limão',
    group: 'combinacao',
    palette: ['#7c3aed', '#84cc16'],
    description: 'Combinação moderna contrastando roxo e verde limão.',
  },
  {
    id: 'laranja-preto',
    name: 'Laranja e preto',
    group: 'combinacao',
    palette: ['#f97316', '#0f172a'],
    description: 'Alternância marcante em laranja neon e preto.',
  },
];

export function getRabiolaPackSpecByMeters(meters: number): RabiolaPackSpec | null {
  return RABIOLA_PACK_CATALOG.find((pack) => pack.meters === meters) ?? null;
}

export function getRabiolaStyleSpecById(styleId: string | null | undefined): RabiolaStyleSpec {
  if (styleId) {
    const found = RABIOLA_STYLE_CATALOG.find((s) => s.id === styleId);
    if (found) return found;
  }
  return RABIOLA_STYLE_CATALOG.find((s) => s.id === DEFAULT_RABIOLA_STYLE_ID) ?? RABIOLA_STYLE_CATALOG[1];
}

export function isValidRabiolaStyleId(styleId: unknown): styleId is string {
  return typeof styleId === 'string' && RABIOLA_STYLE_CATALOG.some((s) => s.id === styleId);
}
