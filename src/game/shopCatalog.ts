import {
  BOT_CARRETILHA_VARIANTS,
  SHOP_NEW_CARRETILHA_VARIANTS,
  type BotCarretilhaVariant,
} from './botCarretilha';
import {
  ROD_FINISH_LABELS,
  type KiteModelId,
  type RodFinishId,
  type SilkShape,
} from './kiteCustomization';
import {
  drawSilkShapeOnCanvas,
  mkSilkShape,
} from './silkPatternCatalog';

export type SedaThemeCategory =
  | 'Ilustradas'
  | 'Geométricas'
  | 'Neon'
  | 'Tribais'
  | 'Cores Sólidas'
  | 'Luminosas'
  | 'Palhaços'
  | 'Demônios'
  | 'Monstros'
  | 'Caveiras'
  | 'Raposa'
  | 'Dragão'
  | 'Lobo'
  | 'Faraó';

export type SedaKind = 'ilustrada' | 'estampada_padrao' | 'solida' | 'luminosa';

export interface SedaCatalogSpec {
  id: string;
  name: string;
  category: SedaThemeCategory;
  kind?: SedaKind;
  price: number;
  baseColor: string;
  accentColor: string;
  secondaryColor: string;
  description: string;
  imageUrl: string;
  shapes?: SilkShape[];
  isLuminous?: boolean;
  glowColor?: string;
  glowIntensity?: number;
}

export interface CarretilhaShopSpec {
  id: string;
  variantId: string;
  name: string;
  stampStyle: string;
  colorLabel: string;
  price: number;
  description: string;
  imageUrl: string;
  modelUrl?: string | null;
}

export interface VaretaShopSpec {
  id: RodFinishId;
  name: string;
  materialLabel: string;
  price: number;
  swatchHex: string;
  compatibilityNote: string;
  description: string;
}

/**
 * Full Shop Seda Catalog:
 * - 19 Original PNG sedas (indices 0..18 preserved)
 * - 40 Newly extracted Sheet A & Sheet C illustrated PNG sedas
 * - 12 Sheet B luminous metallic-foil PNG sedas + 1 luminous neon patterned seda
 */
export const SEDA_CATALOG: SedaCatalogSpec[] = [
  // === Prancha 1 Original: Geométricas & Raios (4) ===
  {
    id: 'seda-geo-azul',
    name: 'Seda Cruz Azul Geométrica',
    category: 'Geométricas',
    kind: 'estampada_padrao',
    price: 16,
    baseColor: '#0B4EA2',
    accentColor: '#38BDF8',
    secondaryColor: '#0F172A',
    description: 'Papel de seda corte e recorte geométrico em tons de azul cobalto, preto e branco.',
    imageUrl: '/assets/shop/sedas/seda-geo-azul.png',
  },
  {
    id: 'seda-raios-neon',
    name: 'Seda Raios Limão & Roxo',
    category: 'Neon',
    kind: 'estampada_padrao',
    price: 20,
    baseColor: '#7C0FE1',
    accentColor: '#A3E635',
    secondaryColor: '#C084FC',
    description: 'Estampa elétrica com raios em zigue-zague verde limão sobre fundo roxo neon.',
    imageUrl: '/assets/shop/sedas/seda-raios-neon.png',
  },
  {
    id: 'seda-leque-ciano',
    name: 'Seda Leque Ciano & Rosa',
    category: 'Geométricas',
    kind: 'estampada_padrao',
    price: 18,
    baseColor: '#0891B2',
    accentColor: '#E879F9',
    secondaryColor: '#F8FAFC',
    description: 'Papel de seda radial com raios alternados em azul ciano, magenta e branco.',
    imageUrl: '/assets/shop/sedas/seda-leque-ciano.png',
  },
  {
    id: 'seda-chamas-rubro',
    name: 'Seda Tribal Rubro & Preto',
    category: 'Tribais',
    kind: 'estampada_padrao',
    price: 22,
    baseColor: '#991B1B',
    accentColor: '#111827',
    secondaryColor: '#F8FAFC',
    description: 'Seda recortada com traços tribais em vermelho sangue, preto e branco.',
    imageUrl: '/assets/shop/sedas/seda-chamas-rubro.png',
  },

  // === Prancha 2 Original: Estampas Ilustradas (9) ===
  {
    id: 'seda-coringa-roxo',
    name: 'Seda Coringa Sombrio',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 28,
    baseColor: '#261034',
    accentColor: '#22C55E',
    secondaryColor: '#DC2626',
    description: 'Folha de seda ilustrada com sorriso sombrio, cabelo verde e fundo roxo escuro.',
    imageUrl: '/assets/shop/sedas/seda-coringa-roxo.png',
  },
  {
    id: 'seda-oni-rubro',
    name: 'Seda Máscara Oni Rubra',
    category: 'Demônios',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#7D1010',
    accentColor: '#FACC15',
    secondaryColor: '#38BDF8',
    description: 'Papel de seda vermelho escuro com demônio Oni, chifres dourados e olhos azuis.',
    imageUrl: '/assets/shop/sedas/seda-oni-rubro.png',
  },
  {
    id: 'seda-palhaco-splash',
    name: 'Seda Palhaço Tinta Neon',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#08080A',
    accentColor: '#EC4899',
    secondaryColor: '#22D3EE',
    description: 'Estampa de seda preta com palhaço graffiti respingado de tinta neon.',
    imageUrl: '/assets/shop/sedas/seda-palhaco-splash.png',
  },
  {
    id: 'seda-simbionte',
    name: 'Seda Simbionte Presas',
    category: 'Monstros',
    kind: 'ilustrada',
    price: 30,
    baseColor: '#08080A',
    accentColor: '#38BDF8',
    secondaryColor: '#F8FAFC',
    description: 'Seda preta profunda com olhos brilhantes e mandíbula de presas afiadas.',
    imageUrl: '/assets/shop/sedas/seda-simbionte.png',
  },
  {
    id: 'seda-caveira-rei',
    name: 'Seda Caveira Coroada',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 35,
    baseColor: '#2A343A',
    accentColor: '#FACC15',
    secondaryColor: '#22D3EE',
    description: 'Folha grafite com crânio dourado, coroa real e olhos ciano incandescentes.',
    imageUrl: '/assets/shop/sedas/seda-caveira-rei.png',
  },
  {
    id: 'seda-kitsune-fogo',
    name: 'Seda Raposa Kitsune',
    category: 'Raposa',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#69100E',
    accentColor: '#F97316',
    secondaryColor: '#FEF3C7',
    description: 'Papel de seda bordô com máscara mística da raposa Kitsune cercada por chamas.',
    imageUrl: '/assets/shop/sedas/seda-kitsune-fogo.png',
  },
  {
    id: 'seda-dragao-esmeralda',
    name: 'Seda Dragão Esmeralda',
    category: 'Dragão',
    kind: 'ilustrada',
    price: 38,
    baseColor: '#103822',
    accentColor: '#4ADE80',
    secondaryColor: '#FACC15',
    description: 'Seda verde esmeralda com dragão feroz frontal de olhos dourados.',
    imageUrl: '/assets/shop/sedas/seda-dragao-esmeralda.png',
  },
  {
    id: 'seda-lobo-sombrio',
    name: 'Seda Lobo Olhos Roxos',
    category: 'Lobo',
    kind: 'ilustrada',
    price: 30,
    baseColor: '#2A3238',
    accentColor: '#A855F7',
    secondaryColor: '#64748B',
    description: 'Folha de seda cinza-escuro com lobo alfa sombrio de olhar violeta.',
    imageUrl: '/assets/shop/sedas/seda-lobo-sombrio.png',
  },
  {
    id: 'seda-farao-ouro',
    name: 'Seda Faraó Dourado',
    category: 'Faraó',
    kind: 'ilustrada',
    price: 36,
    baseColor: '#0E2242',
    accentColor: '#EAB308',
    secondaryColor: '#38BDF8',
    description: 'Seda azul-marinho real com máscara egípcia de faraó em ouro e lápis-lazúli.',
    imageUrl: '/assets/shop/sedas/seda-farao-ouro.png',
  },

  // === Prancha 3 Original: Dark & Neon Pro (6) ===
  {
    id: 'seda-coringa-caos',
    name: 'Seda Coringa Realista',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 40,
    baseColor: '#101214',
    accentColor: '#16A34A',
    secondaryColor: '#DC2626',
    description: 'Folha preta com retrato realista sombrio de palhaço e sorriso marcado.',
    imageUrl: '/assets/shop/sedas/seda-coringa-caos.png',
  },
  {
    id: 'seda-bobo-roxo',
    name: 'Seda Bobo da Corte Roxo',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 30,
    baseColor: '#101014',
    accentColor: '#9333EA',
    secondaryColor: '#FACC15',
    description: 'Papel de seda dark com bobo da corte xadrez roxo e sorriso dourado.',
    imageUrl: '/assets/shop/sedas/seda-bobo-roxo.png',
  },
  {
    id: 'seda-oni-aco',
    name: 'Seda Oni Aço & Ciano',
    category: 'Demônios',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#0C3642',
    accentColor: '#38BDF8',
    secondaryColor: '#94A3B8',
    description: 'Seda azul-petróleo com máscara Oni metálica e olhos ciano brilhantes.',
    imageUrl: '/assets/shop/sedas/seda-oni-aco.png',
  },
  {
    id: 'seda-caveira-bobo',
    name: 'Seda Caveira Arlequim',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#0E0E10',
    accentColor: '#EA580C',
    secondaryColor: '#D6D3D1',
    description: 'Estampa sombria com crânio trincado usando chapéu arlequim de guizos.',
    imageUrl: '/assets/shop/sedas/seda-caveira-bobo.png',
  },
  {
    id: 'seda-palhaco-ciborgue',
    name: 'Seda Palhaço Ciborgue',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 42,
    baseColor: '#101012',
    accentColor: '#EF4444',
    secondaryColor: '#94A3B8',
    description: 'Seda de edição especial com arlequim ciborgue de olhos vermelhos.',
    imageUrl: '/assets/shop/sedas/seda-palhaco-ciborgue.png',
  },
  {
    id: 'seda-caveira-neon',
    name: 'Seda Caveira Tóxico Neon',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 36,
    baseColor: '#0C0E0E',
    accentColor: '#84CC16',
    secondaryColor: '#22C55E',
    description: 'Seda preta encapuzada com caveira neon verde fluorescente.',
    imageUrl: '/assets/shop/sedas/seda-caveira-neon.png',
  },

  // === Prancha A: 20 Novas Sedas Ilustradas ===
  {
    id: 'seda-palhaco-rubro',
    name: 'Seda Palhaço Rubro',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#151518',
    accentColor: '#DC2626',
    secondaryColor: '#38BDF8',
    description: 'Seda escura com palhaço de cabelo vermelho e riso sinistro.',
    imageUrl: '/assets/shop/sedas/seda-palhaco-rubro.png',
  },
  {
    id: 'seda-arlequina-bicolor',
    name: 'Seda Arlequina Bicolor',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 30,
    baseColor: '#18181B',
    accentColor: '#EF4444',
    secondaryColor: '#F472B6',
    description: 'Estampa de seda dividida em vermelho e preto com máscara arlequina.',
    imageUrl: '/assets/shop/sedas/seda-arlequina-bicolor.png',
  },
  {
    id: 'seda-duende-verde',
    name: 'Seda Duende Verde Fúria',
    category: 'Monstros',
    kind: 'ilustrada',
    price: 30,
    baseColor: '#0F1410',
    accentColor: '#22C55E',
    secondaryColor: '#FACC15',
    description: 'Folha preta com monstro verde fluorescente de presas afiadas.',
    imageUrl: '/assets/shop/sedas/seda-duende-verde.png',
  },
  {
    id: 'seda-gorila-furia',
    name: 'Seda Gorila Fúria',
    category: 'Monstros',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#121010',
    accentColor: '#FACC15',
    secondaryColor: '#DC2626',
    description: 'Estampa brutal com gorila dourado e vermelho sobre fundo preto.',
    imageUrl: '/assets/shop/sedas/seda-gorila-furia.png',
  },
  {
    id: 'seda-sorriso-arcoiris',
    name: 'Seda Sorriso Pop Colorido',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 28,
    baseColor: '#0F172A',
    accentColor: '#EC4899',
    secondaryColor: '#38BDF8',
    description: 'Seda urbana vibrante com sorriso estilo pop art multicolorido.',
    imageUrl: '/assets/shop/sedas/seda-sorriso-arcoiris.png',
  },
  {
    id: 'seda-coringa-caos-rubro',
    name: 'Seda Coringa Caos Rubro',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 38,
    baseColor: '#7F1D1D',
    accentColor: '#16A34A',
    secondaryColor: '#F8FAFC',
    description: 'Fundo vermelho intenso com retrato de palhaço de cabelo verde.',
    imageUrl: '/assets/shop/sedas/seda-coringa-caos-rubro.png',
  },
  {
    id: 'seda-ciclope-abissal',
    name: 'Seda Ciclope Abissal',
    category: 'Monstros',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#0F172A',
    accentColor: '#F97316',
    secondaryColor: '#0EA5E9',
    description: 'Folha escura com criatura ciclope laranja e olho dourado gigante.',
    imageUrl: '/assets/shop/sedas/seda-ciclope-abissal.png',
  },
  {
    id: 'seda-tigre-bengala',
    name: 'Seda Tigre de Bengala',
    category: 'Ilustradas',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#141414',
    accentColor: '#F59E0B',
    secondaryColor: '#38BDF8',
    description: 'Seda preta com tigre rugindo de olhos azuis marcantes.',
    imageUrl: '/assets/shop/sedas/seda-tigre-bengala.png',
  },
  {
    id: 'seda-pesadelo-roxo',
    name: 'Seda Pesadelo Roxo',
    category: 'Monstros',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#0B0912',
    accentColor: '#EC4899',
    secondaryColor: '#9333EA',
    description: 'Seda dark com silhueta sombria de olhos magenta e presas.',
    imageUrl: '/assets/shop/sedas/seda-pesadelo-roxo.png',
  },
  {
    id: 'seda-caveira-glitch',
    name: 'Seda Caveira Cyber Glitch',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 36,
    baseColor: '#090D16',
    accentColor: '#22D3EE',
    secondaryColor: '#D946EF',
    description: 'Estampa preta com caveira cibernética em neon ciano e verde.',
    imageUrl: '/assets/shop/sedas/seda-caveira-glitch.png',
  },
  {
    id: 'seda-luchador-azul',
    name: 'Seda Luchador Rubro & Azul',
    category: 'Ilustradas',
    kind: 'ilustrada',
    price: 30,
    baseColor: '#991B1B',
    accentColor: '#1D4ED8',
    secondaryColor: '#FACC15',
    description: 'Seda vermelha com máscara tradicional de luta livre azul e ouro.',
    imageUrl: '/assets/shop/sedas/seda-luchador-azul.png',
  },
  {
    id: 'seda-oni-chifres',
    name: 'Seda Oni Chifres Dourados',
    category: 'Demônios',
    kind: 'ilustrada',
    price: 36,
    baseColor: '#121212',
    accentColor: '#DC2626',
    secondaryColor: '#FACC15',
    description: 'Seda preta com demônio Oni vermelho e raios dourados ao fundo.',
    imageUrl: '/assets/shop/sedas/seda-oni-chifres.png',
  },
  {
    id: 'seda-vampiro-noturno',
    name: 'Seda Vampiro Noturno',
    category: 'Monstros',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#3B1D5A',
    accentColor: '#A855F7',
    secondaryColor: '#DC2626',
    description: 'Folha roxa com rosto de vampiro clássico de capa vermelha.',
    imageUrl: '/assets/shop/sedas/seda-vampiro-noturno.png',
  },
  {
    id: 'seda-palhaco-sombrio',
    name: 'Seda Olhar do Palhaço',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 28,
    baseColor: '#0E0E10',
    accentColor: '#FACC15',
    secondaryColor: '#DC2626',
    description: 'Estampa minimalista dark com olhos amarelos e sorriso afiado.',
    imageUrl: '/assets/shop/sedas/seda-palhaco-sombrio.png',
  },
  {
    id: 'seda-goblin-violeta',
    name: 'Seda Goblin Violeta',
    category: 'Monstros',
    kind: 'ilustrada',
    price: 30,
    baseColor: '#4C1D95',
    accentColor: '#84CC16',
    secondaryColor: '#C084FC',
    description: 'Seda roxa intensa com duende verde sorridente em destaque.',
    imageUrl: '/assets/shop/sedas/seda-goblin-violeta.png',
  },
  {
    id: 'seda-demonio-chamas',
    name: 'Seda Demônio em Chamas',
    category: 'Demônios',
    kind: 'ilustrada',
    price: 36,
    baseColor: '#111111',
    accentColor: '#F97316',
    secondaryColor: '#DC2626',
    description: 'Seda preta com máscara demoníaca ardente em fogo laranja e amarelo.',
    imageUrl: '/assets/shop/sedas/seda-demonio-chamas.png',
  },
  {
    id: 'seda-bobo-escarlate',
    name: 'Seda Bobo Escarlate',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#7F1D1D',
    accentColor: '#111827',
    secondaryColor: '#FACC15',
    description: 'Papel de seda vermelho e preto com bobo da corte ameaçador.',
    imageUrl: '/assets/shop/sedas/seda-bobo-escarlate.png',
  },
  {
    id: 'seda-lobo-eletrico',
    name: 'Seda Lobo Elétrico',
    category: 'Lobo',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#0B1320',
    accentColor: '#38BDF8',
    secondaryColor: '#FACC15',
    description: 'Seda azul-noturna com lobo feroz cercado por faíscas elétricas.',
    imageUrl: '/assets/shop/sedas/seda-lobo-eletrico.png',
  },
  {
    id: 'seda-palhaco-retro',
    name: 'Seda Palhaço Retrô',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 28,
    baseColor: '#141414',
    accentColor: '#F97316',
    secondaryColor: '#EF4444',
    description: 'Folha preta com palhaço estilo cartoon clássico de olhos hipnóticos.',
    imageUrl: '/assets/shop/sedas/seda-palhaco-retro.png',
  },
  {
    id: 'seda-caveira-acida',
    name: 'Seda Caveira Ácida',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#0B120C',
    accentColor: '#4ADE80',
    secondaryColor: '#84CC16',
    description: 'Estampa negra com crânio ácido derretendo em verde limão.',
    imageUrl: '/assets/shop/sedas/seda-caveira-acida.png',
  },

  // === Prancha C: 20 Novas Sedas Ilustradas ===
  {
    id: 'seda-coringa-prism',
    name: 'Seda Coringa Prisma Roxo',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 38,
    baseColor: '#2E1065',
    accentColor: '#22C55E',
    secondaryColor: '#A855F7',
    description: 'Seda facetada roxa com retrato sombrio do Coringa sorridente.',
    imageUrl: '/assets/shop/sedas/seda-coringa-prism.png',
  },
  {
    id: 'seda-caveira-bone',
    name: 'Seda Caveira Boné Rubro',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#141416',
    accentColor: '#DC2626',
    secondaryColor: '#E5E7EB',
    description: 'Estampa de rua preta com caveira usando boné vermelho virado.',
    imageUrl: '/assets/shop/sedas/seda-caveira-bone.png',
  },
  {
    id: 'seda-caveira-osso',
    name: 'Seda Crânio Clássico',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 30,
    baseColor: '#121316',
    accentColor: '#E5E7EB',
    secondaryColor: '#64748B',
    description: 'Seda preta com crânio branco detalhado e textura geométrica.',
    imageUrl: '/assets/shop/sedas/seda-caveira-osso.png',
  },
  {
    id: 'seda-caveira-radioativa',
    name: 'Seda Caveira Radioativa',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 38,
    baseColor: '#071412',
    accentColor: '#4ADE80',
    secondaryColor: '#22D3EE',
    description: 'Folha escura com caveira esmeralda brilhante e faíscas neon.',
    imageUrl: '/assets/shop/sedas/seda-caveira-radioativa.png',
  },
  {
    id: 'seda-caveira-ouro-x',
    name: 'Seda Caveira Ouro Cruzado',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 42,
    baseColor: '#141210',
    accentColor: '#EAB308',
    secondaryColor: '#FACC15',
    description: 'Seda preta e dourada em X com crânio metálico em ouro puro.',
    imageUrl: '/assets/shop/sedas/seda-caveira-ouro-x.png',
  },
  {
    id: 'seda-palhaco-multicolor',
    name: 'Seda Palhaço Arco-Íris',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#111214',
    accentColor: '#38BDF8',
    secondaryColor: '#F97316',
    description: 'Seda preta com palhaço sombrio de cabelo arco-íris vibrante.',
    imageUrl: '/assets/shop/sedas/seda-palhaco-multicolor.png',
  },
  {
    id: 'seda-ciborgue-neon',
    name: 'Seda Ciborgue Neon',
    category: 'Neon',
    kind: 'ilustrada',
    price: 40,
    baseColor: '#090916',
    accentColor: '#22D3EE',
    secondaryColor: '#EC4899',
    description: 'Estampa futurista com capacete cibernético em neon ciano e rosa.',
    imageUrl: '/assets/shop/sedas/seda-ciborgue-neon.png',
  },
  {
    id: 'seda-farao-luz',
    name: 'Seda Faraó Sol Real',
    category: 'Faraó',
    kind: 'ilustrada',
    price: 38,
    baseColor: '#1E3A8A',
    accentColor: '#FACC15',
    secondaryColor: '#38BDF8',
    description: 'Seda azul real e raios dourados com máscara imperial de faraó.',
    imageUrl: '/assets/shop/sedas/seda-farao-luz.png',
  },
  {
    id: 'seda-samurai-oni',
    name: 'Seda Samurai Oni Imperial',
    category: 'Demônios',
    kind: 'ilustrada',
    price: 40,
    baseColor: '#7F1D1D',
    accentColor: '#FACC15',
    secondaryColor: '#111827',
    description: 'Estampa japonesa com máscara Samurai Oni sobre raios dourados.',
    imageUrl: '/assets/shop/sedas/seda-samurai-oni.png',
  },
  {
    id: 'seda-caveira-fogo',
    name: 'Seda Caveira Flamejante',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 38,
    baseColor: '#1C0D09',
    accentColor: '#F97316',
    secondaryColor: '#FACC15',
    description: 'Folha escura com caveira envolvida em labaredas vivas.',
    imageUrl: '/assets/shop/sedas/seda-caveira-fogo.png',
  },
  {
    id: 'seda-bobo-dourado',
    name: 'Seda Bobo Coroa Dourada',
    category: 'Palhaços',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#CA8A04',
    accentColor: '#7E22CE',
    secondaryColor: '#16A34A',
    description: 'Seda amarela vibrante com bobo da corte de gorro roxo e verde.',
    imageUrl: '/assets/shop/sedas/seda-bobo-dourado.png',
  },
  {
    id: 'seda-asas-celestiais',
    name: 'Seda Asas Celestiais',
    category: 'Ilustradas',
    kind: 'ilustrada',
    price: 36,
    baseColor: '#0284C7',
    accentColor: '#FACC15',
    secondaryColor: '#F8FAFC',
    description: 'Seda azul celeste e branca com asas douradas e auréola brilhante.',
    imageUrl: '/assets/shop/sedas/seda-asas-celestiais.png',
  },
  {
    id: 'seda-tigre-laranja',
    name: 'Seda Tigre Selvagem',
    category: 'Ilustradas',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#C2410C',
    accentColor: '#FB923C',
    secondaryColor: '#111827',
    description: 'Folha laranja rajada com rosto de tigre em destaque central.',
    imageUrl: '/assets/shop/sedas/seda-tigre-laranja.png',
  },
  {
    id: 'seda-alien-neon',
    name: 'Seda Alienígena Violeta',
    category: 'Monstros',
    kind: 'ilustrada',
    price: 36,
    baseColor: '#3B0764',
    accentColor: '#4ADE80',
    secondaryColor: '#A855F7',
    description: 'Seda roxa espacial com alienígena de olhos verdes brilhantes.',
    imageUrl: '/assets/shop/sedas/seda-alien-neon.png',
  },
  {
    id: 'seda-mascara-vendetta',
    name: 'Seda Máscara Anônima',
    category: 'Ilustradas',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#111114',
    accentColor: '#DC2626',
    secondaryColor: '#F8FAFC',
    description: 'Estampa preta e vermelha com icônica máscara branca sorridente.',
    imageUrl: '/assets/shop/sedas/seda-mascara-vendetta.png',
  },
  {
    id: 'seda-dragao-dourado',
    name: 'Seda Dragão Imperial Ouro',
    category: 'Dragão',
    kind: 'ilustrada',
    price: 44,
    baseColor: '#7F1D1D',
    accentColor: '#FACC15',
    secondaryColor: '#111827',
    description: 'Seda nobre preta e rubra com dragão chinês em ouro reluzente.',
    imageUrl: '/assets/shop/sedas/seda-dragao-dourado.png',
  },
  {
    id: 'seda-ceifador-ciano',
    name: 'Seda Ceifador Espectral',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 38,
    baseColor: '#0A161A',
    accentColor: '#22D3EE',
    secondaryColor: '#94A3B8',
    description: 'Folha escura com ceifador encapuzado e brilho ciano frio.',
    imageUrl: '/assets/shop/sedas/seda-ceifador-ciano.png',
  },
  {
    id: 'seda-luchador-ouro',
    name: 'Seda Campeão Luchador',
    category: 'Ilustradas',
    kind: 'ilustrada',
    price: 34,
    baseColor: '#7F1D1D',
    accentColor: '#FACC15',
    secondaryColor: '#111827',
    description: 'Seda rubra, preta e dourada com máscara dourada de lutador.',
    imageUrl: '/assets/shop/sedas/seda-luchador-ouro.png',
  },
  {
    id: 'seda-lobo-cyber',
    name: 'Seda Lobo Cyber Gelo',
    category: 'Lobo',
    kind: 'ilustrada',
    price: 40,
    baseColor: '#08182E',
    accentColor: '#38BDF8',
    secondaryColor: '#E2E8F0',
    description: 'Estampa azul-escura com lobo cibernético de circuitos brilhantes.',
    imageUrl: '/assets/shop/sedas/seda-lobo-cyber.png',
  },
  {
    id: 'seda-caveira-pirata',
    name: 'Seda Caveira Pirata',
    category: 'Caveiras',
    kind: 'ilustrada',
    price: 32,
    baseColor: '#121316',
    accentColor: '#DC2626',
    secondaryColor: '#E5E7EB',
    description: 'Seda preta de pirata com crânio, bandana vermelha e ossos cruzados.',
    imageUrl: '/assets/shop/sedas/seda-caveira-pirata.png',
  },

  // === Prancha B: 12 Sedas Metalizadas Luminosas (Brilham à noite) ===
  {
    id: 'seda-lum-azul',
    name: 'Seda Luminosa Azul Safira',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 44,
    baseColor: '#1D4ED8',
    accentColor: '#60A5FA',
    secondaryColor: '#93C5FD',
    description: 'Seda laminada azul safira com brilho próprio noturno suave e reflexo metálico.',
    imageUrl: '/assets/shop/sedas/seda-lum-azul.png',
    isLuminous: true,
    glowColor: '#60A5FA',
    glowIntensity: 0.92,
  },
  {
    id: 'seda-lum-rubi',
    name: 'Seda Luminosa Vermelho Rubi',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 44,
    baseColor: '#BE123C',
    accentColor: '#FB7185',
    secondaryColor: '#FDA4AF',
    description: 'Seda metalizada rubi com luminescência noturna elegante e reflexo espelhado.',
    imageUrl: '/assets/shop/sedas/seda-lum-rubi.png',
    isLuminous: true,
    glowColor: '#FB7185',
    glowIntensity: 0.9,
  },
  {
    id: 'seda-lum-cobre',
    name: 'Seda Luminosa Cobre Solar',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 44,
    baseColor: '#C2410C',
    accentColor: '#FB923C',
    secondaryColor: '#FDBA74',
    description: 'Seda metálica cobre quente que destaca sua pipa ao entardecer e à noite.',
    imageUrl: '/assets/shop/sedas/seda-lum-cobre.png',
    isLuminous: true,
    glowColor: '#FB923C',
    glowIntensity: 0.88,
  },
  {
    id: 'seda-lum-ouro',
    name: 'Seda Luminosa Ouro Puro',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 48,
    baseColor: '#CA8A04',
    accentColor: '#FACC15',
    secondaryColor: '#FEF08A',
    description: 'Folha dourada luminosa de alto destaque visual no céu noturno.',
    imageUrl: '/assets/shop/sedas/seda-lum-ouro.png',
    isLuminous: true,
    glowColor: '#FACC15',
    glowIntensity: 0.95,
  },
  {
    id: 'seda-lum-esmeralda',
    name: 'Seda Luminosa Verde Esmeralda',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 46,
    baseColor: '#15803D',
    accentColor: '#4ADE80',
    secondaryColor: '#86EFAC',
    description: 'Seda foil esmeralda com emissão esverdeada suave visível à distância.',
    imageUrl: '/assets/shop/sedas/seda-lum-esmeralda.png',
    isLuminous: true,
    glowColor: '#4ADE80',
    glowIntensity: 0.92,
  },
  {
    id: 'seda-lum-roxo',
    name: 'Seda Luminosa Roxo Ametista',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 46,
    baseColor: '#6D28D9',
    accentColor: '#C084FC',
    secondaryColor: '#E9D5FF',
    description: 'Seda roxa metalizada com brilho ultravioleta equilibrado no céu noturno.',
    imageUrl: '/assets/shop/sedas/seda-lum-roxo.png',
    isLuminous: true,
    glowColor: '#C084FC',
    glowIntensity: 0.92,
  },
  {
    id: 'seda-lum-prata',
    name: 'Seda Luminosa Prata Lunar',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 44,
    baseColor: '#94A3B8',
    accentColor: '#F1F5F9',
    secondaryColor: '#E2E8F0',
    description: 'Seda prateada cromada com brilho lunar limpo e reflexos suaves.',
    imageUrl: '/assets/shop/sedas/seda-lum-prata.png',
    isLuminous: true,
    glowColor: '#E2E8F0',
    glowIntensity: 0.85,
  },
  {
    id: 'seda-lum-pink',
    name: 'Seda Luminosa Pink Neon',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 48,
    baseColor: '#DB2777',
    accentColor: '#F472B6',
    secondaryColor: '#FBCFE8',
    description: 'Seda magenta espelhada com brilho rosa vibrante sem ofuscar o cenário.',
    imageUrl: '/assets/shop/sedas/seda-lum-pink.png',
    isLuminous: true,
    glowColor: '#F472B6',
    glowIntensity: 0.95,
  },
  {
    id: 'seda-lum-ciano',
    name: 'Seda Luminosa Azul Ciano',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 48,
    baseColor: '#0891B2',
    accentColor: '#22D3EE',
    secondaryColor: '#A5F3FC',
    description: 'Seda turquesa metálica com luminescência ciano cristalina à noite.',
    imageUrl: '/assets/shop/sedas/seda-lum-ciano.png',
    isLuminous: true,
    glowColor: '#22D3EE',
    glowIntensity: 0.95,
  },
  {
    id: 'seda-lum-rose',
    name: 'Seda Luminosa Rosé Champanhe',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 46,
    baseColor: '#D98276',
    accentColor: '#FDBA74',
    secondaryColor: '#FECDD3',
    description: 'Seda rosé metálica com toque perolado quente e brilho sutil à noite.',
    imageUrl: '/assets/shop/sedas/seda-lum-rose.png',
    isLuminous: true,
    glowColor: '#FDBA74',
    glowIntensity: 0.84,
  },
  {
    id: 'seda-lum-onix',
    name: 'Seda Luminosa Ônix Cromada',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 48,
    baseColor: '#27272A',
    accentColor: '#CBD5E1',
    secondaryColor: '#94A3B8',
    description: 'Seda grafite escura cromada com borda brilhante prateada no escuro.',
    imageUrl: '/assets/shop/sedas/seda-lum-onix.png',
    isLuminous: true,
    glowColor: '#94A3B8',
    glowIntensity: 0.86,
  },
  {
    id: 'seda-lum-limao',
    name: 'Seda Luminosa Limão Fluorescente',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 50,
    baseColor: '#65A30D',
    accentColor: '#BEF264',
    secondaryColor: '#D9F99D',
    description: 'Seda verde limão fluorescente de máxima nitidez durante voos noturnos.',
    imageUrl: '/assets/shop/sedas/seda-lum-limao.png',
    isLuminous: true,
    glowColor: '#BEF264',
    glowIntensity: 0.98,
  },

];

const LEGACY_SEDA_CATALOG: SedaCatalogSpec[] = [
  // Retired from shop catalog — kept only for players who already own/equipped it
  {
    id: 'seda-lum-raios-neon',
    name: 'Seda Luminosa Raios Laser',
    category: 'Luminosas',
    kind: 'luminosa',
    price: 52,
    baseColor: '#1E1B4B',
    accentColor: '#A3E635',
    secondaryColor: '#22D3EE',
    description: 'Estampa de raios elétricos luminosos sobre azul-escuro noturno.',
    imageUrl: '',
    shapes: [
      mkSilkShape('lrn-1', 'bolt', '#a3e635', -0.28, 0.06, 0.62, 1.38, -8),
      mkSilkShape('lrn-2', 'bolt', '#22d3ee', 0.28, -0.04, 0.62, 1.38, 8),
    ],
    isLuminous: true,
    glowColor: '#A3E635',
    glowIntensity: 0.95,
  },
];

export function getSedaSpecById(sedaId?: string | null): SedaCatalogSpec | null {
  if (!sedaId) return null;
  return (
    SEDA_CATALOG.find((s) => s.id === sedaId) ??
    LEGACY_SEDA_CATALOG.find((s) => s.id === sedaId) ??
    null
  );
}

interface SedaImageCacheEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
  listeners: Set<() => void>;
}

const sedaImageCache = new Map<string, SedaImageCacheEntry>();

function requestSedaImage(imageUrl: string, onLoad?: () => void): HTMLImageElement | null {
  if (!imageUrl || typeof Image === 'undefined') return null;
  let entry = sedaImageCache.get(imageUrl);
  if (!entry) {
    const img = new Image();
    const listeners = new Set<() => void>();
    entry = { img, loaded: false, failed: false, listeners };
    sedaImageCache.set(imageUrl, entry);

    img.onload = () => {
      if (!entry) return;
      entry.loaded = true;
      for (const cb of Array.from(entry.listeners)) {
        try {
          cb();
        } catch {
          // ignore listener errors
        }
      }
      entry.listeners.clear();
    };
    img.onerror = () => {
      if (!entry) return;
      entry.failed = true;
      entry.listeners.clear();
    };
    img.src = imageUrl;
    if (img.complete && img.naturalWidth > 0) {
      entry.loaded = true;
    }
  }
  if (entry.loaded) return entry.img;
  if (!entry.failed && onLoad) {
    entry.listeners.add(onLoad);
  }
  return null;
}

/**
 * Paints the selected Seda (PNG artwork, geometric cut-outs, luminous foil, or solid single color)
 * onto a [size x size] canvas UV space for 3D kite meshes, triggering onImageReady when a PNG finishes decoding.
 */
export function paintSedaPatternOnCanvas(
  ctx: CanvasRenderingContext2D,
  sedaId: string,
  size: number,
  onImageReady?: () => void,
  uvAspect = 1,
): boolean {
  const spec = getSedaSpecById(sedaId);
  if (!spec) return false;

  ctx.save();
  ctx.fillStyle = spec.baseColor;
  ctx.fillRect(0, 0, size, size);

  // Draw procedural/geometric silk shapes if defined (used by bot-derived & neon luminous patterns)
  if (spec.shapes && spec.shapes.length > 0) {
    for (let i = 0; i < spec.shapes.length; i++) {
      drawSilkShapeOnCanvas(ctx, spec.shapes[i], size, uvAspect);
    }
  }

  // Only attempt image loading/drawing if the seda explicitly provides a PNG asset
  if (spec.imageUrl) {
    const loadedImg = requestSedaImage(spec.imageUrl, onImageReady);
    if (loadedImg && loadedImg.naturalWidth > 0) {
      const imgW = loadedImg.naturalWidth;
      const imgH = loadedImg.naturalHeight;
      const imgAspect = imgW / Math.max(1, imgH);
      const targetAspect = uvAspect > 0.25 && uvAspect < 4 ? uvAspect : 1;
      let sx = 0;
      let sy = 0;
      let sw = imgW;
      let sh = imgH;
      if (imgAspect > targetAspect) {
        sw = imgH * targetAspect;
        sx = (imgW - sw) * 0.5;
      } else if (imgAspect < targetAspect) {
        sh = imgW / targetAspect;
        sy = (imgH - sh) * 0.5;
      }
      ctx.drawImage(loadedImg, sx, sy, sw, sh, 0, 0, size, size);
      ctx.restore();
      return true;
    }

    if (!spec.shapes || spec.shapes.length === 0) {
      // Fallback gradient only while an illustrated/foil PNG is decoding
      const grad = ctx.createRadialGradient(
        size * 0.5,
        size * 0.45,
        size * 0.05,
        size * 0.5,
        size * 0.5,
        size * 0.62,
      );
      grad.addColorStop(0, spec.accentColor);
      grad.addColorStop(0.55, spec.secondaryColor);
      grad.addColorStop(1, spec.baseColor);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
  }

  ctx.restore();
  return true;
}

function makeCarretilhaSpec(
  id: string,
  name: string,
  stampStyle: string,
  colorLabel: string,
  price: number,
  description: string,
): CarretilhaShopSpec {
  // Every shop carretilha has a matching 3D variant in BOT_CARRETILHA_VARIANTS or SHOP_NEW_CARRETILHA_VARIANTS
  const hasVariant =
    BOT_CARRETILHA_VARIANTS.some((v) => v.id === id) ||
    SHOP_NEW_CARRETILHA_VARIANTS.some((v) => v.id === id);
  const variantId = hasVariant ? id : BOT_CARRETILHA_VARIANTS[0].id;
  return {
    id,
    variantId,
    name,
    stampStyle,
    colorLabel,
    price,
    description,
    imageUrl: `/assets/shop/carretilhas/${id}.png`,
    modelUrl: null, // Reserved slot for external 3D GLB/GLTF models
  };
}

/**
 * 21 Real Carretilhas extracted from the 2 uploaded product sheets.
 */
export const CARRETILHA_SHOP_CATALOG: CarretilhaShopSpec[] = [
  // === Prancha 1 (9 Carretilhas Clássicas & Esportivas) ===
  makeCarretilhaSpec(
    'carretilha-sorriso-ouro',
    'Carretilha Sorriso Dourado',
    '8 Furos Madeira & Preta',
    'Preto & Ouro',
    20,
    'Carretilha preta fosca com estampa de sorriso dourado e borda em madeira natural.',
  ),
  makeCarretilhaSpec(
    'carretilha-tinta-splash',
    'Carretilha Madeira Graffiti',
    '8 Furos Artesanal',
    'Madeira & Colorida',
    24,
    'Madeira clara envernizada com respingos artísticos em azul, vermelho e amarelo.',
  ),
  makeCarretilhaSpec(
    'carretilha-coringa-neon',
    'Carretilha Sorriso Neon',
    '8 Furos Urbana',
    'Roxo & Verde Neon',
    26,
    'Modelo roxo vibrante com sorriso verde fluorescente e acabamento em madeira.',
  ),
  makeCarretilhaSpec(
    'carretilha-escamas-verde',
    'Carretilha Escamas Esmeralda',
    '8 Furos Escamada',
    'Verde Esmeralda',
    28,
    'Visual réptil verde esmeralda com escamas marcadas e giro leve na mão.',
  ),
  makeCarretilhaSpec(
    'carretilha-samurai',
    'Carretilha Samurai Rubra',
    '8 Furos Oriental',
    'Vermelho & Dourado',
    32,
    'Frente vermelha com elmo de samurai dourado em alto relevo ilustrado.',
  ),
  makeCarretilhaSpec(
    'carretilha-tigre-listrado',
    'Carretilha Tigre Listrado',
    '8 Furos Animal Print',
    'Laranja Tigrada',
    38,
    'Aro e face laranja listrados com tigre feroz estampado no cubo central.',
  ),
  makeCarretilhaSpec(
    'carretilha-dragao-fogo',
    'Carretilha Dragão Imperial',
    '8 Furos Grafite',
    'Laranja & Ciano',
    42,
    'Dragão chinês dourado e vermelho sobre degradê pôr-do-sol com base grafite neon.',
  ),
  makeCarretilhaSpec(
    'carretilha-caveira-rei',
    'Carretilha Caveira Rei',
    '8 Furos Black Gloss',
    'Preto & Neon',
    45,
    'Black piano com caveira coroada dourada e borda geométrica azul e magenta.',
  ),
  makeCarretilhaSpec(
    'carretilha-carbono-red',
    'Carretilha Fibra Carbono GT',
    '8 Furos Carbono',
    'Carbono & Vermelho',
    55,
    'Estrutura em fibra de carbono trançada com frisos vermelhos esportivos.',
  ),

  // === Prancha 2 (12 Carretilhas Com Linha & Edição Pro) ===
  makeCarretilhaSpec(
    'carretilha-velocidade',
    'Carretilha Turbo Geométrica',
    '8 Furos Sport',
    'Vermelho & Azul',
    34,
    'Cortes esportivos vermelhos, pretos e dourados com enrolamento de alta firmeza.',
  ),
  makeCarretilhaSpec(
    'carretilha-vampiro-duo',
    'Carretilha Riso Bicolor',
    '8 Furos Bicolor',
    'Azul & Vermelho',
    36,
    'Face dividida azul e vermelha com máscara sombria e detalhe de linha amarela.',
  ),
  makeCarretilhaSpec(
    'carretilha-graffiti-urbana',
    'Carretilha Street Graffiti',
    '8 Furos Hip-Hop',
    'Arco-Íris Grafite',
    44,
    'Frente listrada vibrante com tag urbana em azul ciano e borda envernizada.',
  ),
  makeCarretilhaSpec(
    'carretilha-caveira-raios',
    'Carretilha Caveira Raios',
    '8 Furos Elétrica',
    'Vermelho & Raios',
    46,
    'Carretilha vermelha com crânio central e raios elétricos amarelos.',
  ),
  makeCarretilhaSpec(
    'carretilha-ouro-x',
    'Carretilha Dourada X-Cut',
    '8 Furos CNC Ouro',
    'Dourado & Preto',
    48,
    'Acabamento dourado metálico com faixas pretas em X e aro reforçado.',
  ),
  makeCarretilhaSpec(
    'carretilha-caveira-chamas',
    'Carretilha Caveira Fogo Azul',
    '8 Furos Flame',
    'Azul & Fogo',
    48,
    'Degradê azul-celeste e chamas laranja com caveira e raios dourados.',
  ),
  makeCarretilhaSpec(
    'carretilha-coringa-rubra',
    'Carretilha Palhaço Rubro',
    '8 Furos Arlequim',
    'Vermelho & Verde',
    50,
    'Fundo vermelho vivo com ilustração completa de palhaço de terno roxo.',
  ),
  makeCarretilhaSpec(
    'carretilha-coringa-roxa',
    'Carretilha Palhaço Roxo',
    '8 Furos Arlequim',
    'Roxo & Verde',
    52,
    'Face dividida em roxo e verde contrastante com estampa clássica de palhaço.',
  ),
  makeCarretilhaSpec(
    'carretilha-tigre-ouro',
    'Carretilha Tigre Dourado',
    '8 Furos Selva Pro',
    'Laranja & Ouro',
    54,
    'Estampa de tigre rugindo com listras pretas e equilíbrio rápido no rolamento.',
  ),
  makeCarretilhaSpec(
    'carretilha-oni-chamas',
    'Carretilha Oni em Chamas',
    '8 Furos Infernal',
    'Preto & Fogo',
    60,
    'Máscara Oni vermelha cercada de chamas vivas sobre fundo preto fosco.',
  ),
  makeCarretilhaSpec(
    'carretilha-alien-cyber',
    'Carretilha Alien Cyber Neon',
    '8 Furos Futurista',
    'Roxo & Ciano Neon',
    68,
    'Circuitos neon ciano e violeta com emblema alienígena iluminado no centro.',
  ),
  makeCarretilhaSpec(
    'carretilha-espiral-hipnose',
    'Carretilha Espiral Hipnose',
    '8 Furos Pro Max',
    'Multicolor Ciano',
    75,
    'Edição top com espiral hipnótica neon azul, rosa e amarela de giro suave.',
  ),

  // === Novas Carretilhas Grandes de Competição (16 Geométricas, R$ 100 – R$ 165) ===
  makeCarretilhaSpec(
    'carretilha-brasil-diagonal',
    'Carretilha Brasil Diagonal',
    'Dupla 16/12 Grande',
    'Verde & Amarelo',
    100,
    'Carretilha grande com faixas diagonais verde, amarela, branca e azul e dupla furação 16/12.',
  ),
  makeCarretilhaSpec(
    'carretilha-rubro-negro-listra',
    'Carretilha Rubro-Negro Listra',
    'Dupla 16/12 Grande',
    'Vermelho & Preto',
    105,
    'Diâmetro ampliado com listras centrais preto e branco, copo vermelho e detalhe chevron.',
  ),
  makeCarretilhaSpec(
    'carretilha-ciano-lima-tech',
    'Carretilha Ciano Lima Tech',
    'Dupla 16/12 Grande',
    'Ciano & Verde Lima',
    110,
    'Carretilha de porte grande com traços geométricos diagonais azul-ciano, preto e verde-lima.',
  ),
  makeCarretilhaSpec(
    'carretilha-laranja-nautica',
    'Carretilha Laranja Náutica',
    'Dupla 16/12 Grande',
    'Laranja & Marinho',
    115,
    'Aro grande laranja fosco atravessado por faixa horizontal azul-marinho e branco.',
  ),
  makeCarretilhaSpec(
    'carretilha-nogueira-turquesa',
    'Carretilha Nogueira Turquesa',
    '16 Furos Grande',
    'Nogueira & Turquesa',
    120,
    'Madeira escura envernizada com anéis concêntricos dourados e azul-turquesa.',
  ),
  makeCarretilhaSpec(
    'carretilha-madeira-x-roxo',
    'Carretilha Madeira X-Roxo',
    'Dupla 16/12 Grande',
    'Madeira & Roxo',
    124,
    'Carretilha grande em nogueira com desenho em X violeta, magenta e rosa e dupla furação.',
  ),
  makeCarretilhaSpec(
    'carretilha-chevron-vulcao',
    'Carretilha Chevron Vulcão',
    'Dupla 16/12 Grande',
    'Vermelho & Amarelo',
    128,
    'Estampa zigue-zague vermelha, preta e amarela com aro largo de alta capacidade de linha.',
  ),
  makeCarretilhaSpec(
    'carretilha-madeira-losango-neon',
    'Carretilha Madeira Losango Neon',
    'Dupla 16/12 Grande',
    'Rosa & Laranja',
    132,
    'Nogueira grande com losangos vibrantes em laranja, rosa choque e filetes brancos.',
  ),
  makeCarretilhaSpec(
    'carretilha-azul-oceano-degrade',
    'Carretilha Azul Oceano Degradê',
    'Dupla 16/12 Grande',
    'Azul Degradê',
    136,
    'Faixas horizontais em degradê do azul-marinho profundo ao azul-celeste claro.',
  ),
  makeCarretilhaSpec(
    'carretilha-mosaico-fogo',
    'Carretilha Mosaico Fogo',
    'Dupla 16/12 Grande',
    'Laranja & Preto',
    140,
    'Triângulos geométricos quentes em amarelo, vermelho e preto sobre aro largo.',
  ),
  makeCarretilhaSpec(
    'carretilha-raios-esmeralda',
    'Carretilha Raios Esmeralda',
    'Dupla 16/12 Grande',
    'Preto & Verde Neon',
    145,
    'Base preta acetinada com feixes diagonais em verde-esmeralda e amarelo-lima.',
  ),
  makeCarretilhaSpec(
    'carretilha-mandala-purpura',
    'Carretilha Mandala Púrpura',
    '16 Raios Grande',
    'Roxo & Dourado',
    150,
    'Mandala concêntrica roxa, magenta e dourada com 16 rasgos radiais alongados.',
  ),
  makeCarretilhaSpec(
    'carretilha-tricolor-bordo',
    'Carretilha Tricolor Bordô',
    'Dupla 16/12 Grande',
    'Bordô, Creme & Azul',
    152,
    'Visual retrô de competição com faixas horizontais bordô, creme e azul com filete dourado.',
  ),
  makeCarretilhaSpec(
    'carretilha-zebra-rosa-optical',
    'Carretilha Zebra Rosa Optical',
    'Dupla 16/12 Grande',
    'Rosa & Preto',
    156,
    'Padrão óptico radiante em quadrantes rosa choque, branco e preto fosco.',
  ),
  makeCarretilhaSpec(
    'carretilha-mosaico-turquesa',
    'Carretilha Mosaico Turquesa',
    'Dupla 16/12 Grande',
    'Turquesa & Ouro',
    160,
    'Losangos concêntricos turquesa, azul-petróleo e amarelo sobre carretilha larga.',
  ),
  makeCarretilhaSpec(
    'carretilha-marchetaria-x',
    'Carretilha Marchetaria X',
    'Dupla 16/12 Grande',
    'Nogueira & Marfim',
    165,
    'Trabalho artesanal em marchetaria geométrica de madeiras claras, escuras e preto.',
  ),

  // === Novas Carretilhas Madeira Gigantes Ilustradas (16 Modelos, R$ 170 – R$ 250) ===
  makeCarretilhaSpec(
    'carretilha-coringa-classico-g',
    'Carretilha Coringa Clássico 12',
    '12 Furos Gigante',
    'Verde & Roxo',
    170,
    'Modelo gigante em madeira clara com rosto ilustrado do Coringa clássico e 12 furos.',
  ),
  makeCarretilhaSpec(
    'carretilha-palhaco-sinistro-g',
    'Carretilha Palhaço Sinistro 12',
    '12 Furos Gigante',
    'Vermelho & Madeira',
    175,
    'Carretilha gigante marchetada escura com estampa sombria de palhaço e listras rubras.',
  ),
  makeCarretilhaSpec(
    'carretilha-bobo-corte-xadrez-g',
    'Carretilha Bobo da Corte Xadrez',
    '12 Furos Gigante',
    'Rubro & Xadrez',
    180,
    'Aro gigante com borda quadriculada e ilustração detalhada de bobo da corte.',
  ),
  makeCarretilhaSpec(
    'carretilha-caveira-chamas-g',
    'Carretilha Caveira em Chamas 12',
    '12 Furos Gigante',
    'Preto & Fogo',
    185,
    'Carretilha gigante de 12 furos com crânio dourado envolto por labaredas intensas.',
  ),
  makeCarretilhaSpec(
    'carretilha-duende-toxico-g',
    'Carretilha Duende Tóxico 12',
    '12 Furos Gigante',
    'Verde Ácido & Roxo',
    190,
    'Estampa de duende feroz em verde-limão e roxo neon sobre aro gigante de 12 furos.',
  ),
  makeCarretilhaSpec(
    'carretilha-olho-psicodelico-g',
    'Carretilha Olho Psicodélico 12',
    '12 Furos Gigante',
    'Madeira & Colorido',
    195,
    'Arte psicodélica de olho derretendo em tintas neon sobre madeira clara gigante.',
  ),
  makeCarretilhaSpec(
    'carretilha-tigre-selvagem-g',
    'Carretilha Tigre Selvagem 12',
    '12 Furos Gigante',
    'Laranja & Tigre',
    200,
    'Tigre rugindo em destaque central com listras laranja e pretas na lateral.',
  ),
  makeCarretilhaSpec(
    'carretilha-oni-infernal-g',
    'Carretilha Oni Infernal 12',
    '12 Furos Gigante',
    'Vermelho & Chamas',
    205,
    'Máscara Oni com chifres em meio às chamas sobre carretilha gigante de 12 furos.',
  ),
  makeCarretilhaSpec(
    'carretilha-grafiteiro-pipa-g',
    'Carretilha Grafiteiro Pipa 12',
    '12 Furos Gigante',
    'Grafite Street',
    212,
    'Personagem urbano segurando spray ao lado de tag PIPA sobre aro preto gigante.',
  ),
  makeCarretilhaSpec(
    'carretilha-gato-risonho-g',
    'Carretilha Gato Risonho 12',
    '12 Furos Gigante',
    'Roxo & Violeta',
    218,
    'Gato sorridente de olhos brilhantes sobre listras roxas em carretilha gigante.',
  ),
  makeCarretilhaSpec(
    'carretilha-lobo-alfa-g',
    'Carretilha Lobo Alfa 12',
    '12 Furos Gigante',
    'Azul Gelo & Preto',
    224,
    'Lobo de aura azul-elétrica em edição gigante de alto torque e rolamento macio.',
  ),
  makeCarretilhaSpec(
    'carretilha-totem-tribal-g',
    'Carretilha Totem Tribal 12',
    '12 Furos Gigante',
    'Madeira & Tribal',
    230,
    'Entalhe visual de máscara tribal entalhada em madeira com grafismos vermelhos.',
  ),
  makeCarretilhaSpec(
    'carretilha-cranio-ciborgue-g',
    'Carretilha Crânio Ciborgue 12',
    '12 Furos Gigante',
    'Aço & Ciano',
    235,
    'Caveira robótica metálica conectada a trilhas luminosas ciano de alta precisão.',
  ),
  makeCarretilhaSpec(
    'carretilha-caveira-pirata-g',
    'Carretilha Caveira Pirata 12',
    '12 Furos Gigante',
    'Madeira & Ouro',
    240,
    'Corsário esquelético sobre fundo rústico cercado por moedas douradas.',
  ),
  makeCarretilhaSpec(
    'carretilha-zumbi-radioativo-g',
    'Carretilha Zumbi Radioativo 12',
    '12 Furos Gigante',
    'Verde Tóxico',
    245,
    'Criatura radioativa verde neon com símbolos nucleares na lateral de aro gigante.',
  ),
  makeCarretilhaSpec(
    'carretilha-tubarao-oceano-g',
    'Carretilha Tubarão Oceano 12',
    '12 Furos Gigante',
    'Azul Oceano',
    250,
    'Edição máxima gigante 12 furos com tubarão branco saltando entre ondas azuis.',
  ),
];

export function getCarretilhaShopSpecById(id?: string | null): CarretilhaShopSpec {
  if (id) {
    const found = CARRETILHA_SHOP_CATALOG.find((c) => c.id === id);
    if (found) return found;
  }
  return CARRETILHA_SHOP_CATALOG[0];
}

export const VARETA_SHOP_CATALOG: VaretaShopSpec[] = [
  {
    id: 'bambu_natural',
    name: ROD_FINISH_LABELS.bambu_natural,
    materialLabel: 'Bambu Clássico',
    price: 0,
    swatchHex: '#C5A268',
    compatibilityNote: 'Compatível com todos os modelos',
    description: 'Bambu natural leve e flexível, ideal para pipas de bairro.',
  },
  {
    id: 'bambu_tostado',
    name: ROD_FINISH_LABELS.bambu_tostado,
    materialLabel: 'Bambu Temperado',
    price: 8,
    swatchHex: '#7A542E',
    compatibilityNote: 'Compatível com Tradicional, Peixinho, Flechinha e Raia',
    description: 'Bambu tostado no fogo com rigidez extra para puxões fortes.',
  },
  {
    id: 'envernizada',
    name: ROD_FINISH_LABELS.envernizada,
    materialLabel: 'Bambu Envernizado',
    price: 12,
    swatchHex: '#9C5E22',
    compatibilityNote: 'Compatível com todos os modelos',
    description: 'Acabamento brilhante protegido contra umidade e vento forte.',
  },
  {
    id: 'fibra_preta',
    name: ROD_FINISH_LABELS.fibra_preta,
    materialLabel: 'Fibra de Carbono/Vidro',
    price: 18,
    swatchHex: '#1E242C',
    compatibilityNote: 'Ideal para Tradicional, Raia e Flechinha',
    description: 'Vareta escura de alta resposta elástica e retorno rápido no tenteio.',
  },
  {
    id: 'fibra_branca',
    name: ROD_FINISH_LABELS.fibra_branca,
    materialLabel: 'Fibra Branca Fina',
    price: 18,
    swatchHex: '#F1F5F9',
    compatibilityNote: 'Compatível com todos os modelos',
    description: 'Fibra leve de perfil limpo, perfeita com sedas coloridas e neon.',
  },
  {
    id: 'fibra_colorida',
    name: ROD_FINISH_LABELS.fibra_colorida,
    materialLabel: 'Fibra Personalizada',
    price: 22,
    swatchHex: '#38BDF8',
    compatibilityNote: 'Compatível com Tradicional (customização por vareta)',
    description: 'Permite escolher cores individuais para espinha, superior e inferior.',
  },
];

// ============================================================
// Pure Economy Helpers: Cut Rewards & Kite Selling
// ============================================================

/**
 * Generates an integer reward strictly between R$ 1 and R$ 100 inclusive
 * for a valid opponent kite cut.
 */
export function generateCutKiteReward(rng: () => number = Math.random): number {
  const r = Math.max(0, Math.min(0.9999999, rng()));
  return Math.floor(r * 100) + 1;
}

export interface CutRewardLedger {
  rewardedCutIds: Set<string>;
}

export function createCutRewardLedger(): CutRewardLedger {
  return { rewardedCutIds: new Set<string>() };
}

export interface ValidCutRewardResult {
  rewarded: boolean;
  amount: number;
  nextCoins: number;
  cutId: string | null;
  message: string | null;
}

/**
 * Processes a valid cut event exactly once per unique cutId to guarantee
 * zero duplicate payouts across substeps or edge re-triggers.
 */
export function processValidCutReward(
  ledger: CutRewardLedger,
  currentCoins: number,
  cutId: string | null | undefined,
  botName: string | null | undefined,
  kiteName: string | null | undefined,
  rng: () => number = Math.random,
): ValidCutRewardResult {
  if (!cutId || typeof cutId !== 'string') {
    return {
      rewarded: false,
      amount: 0,
      nextCoins: currentCoins,
      cutId: null,
      message: null,
    };
  }
  if (ledger.rewardedCutIds.has(cutId)) {
    return {
      rewarded: false,
      amount: 0,
      nextCoins: currentCoins,
      cutId,
      message: null,
    };
  }

  ledger.rewardedCutIds.add(cutId);
  const amount = generateCutKiteReward(rng);
  const safeCurrent = Math.max(0, Math.floor(Number.isFinite(currentCoins) ? currentCoins : 0));
  const nextCoins = safeCurrent + amount;
  const label = botName
    ? `${botName}${kiteName ? ` (${kiteName})` : ''}`
    : kiteName || 'Pipa adversária';

  return {
    rewarded: true,
    amount,
    nextCoins,
    cutId,
    message: `+ R$ ${amount} por cortar ${label}!`,
  };
}

const KITE_BASE_PRICES: Record<KiteModelId, number> = {
  peixinho: 15,
  raia: 30,
  raia_azul: 35,
  raia_veloster: 40,
  flechinha: 25,
  tradicional: 20,
};

export interface KiteSellValuationInput {
  modelId: KiteModelId;
  extraRabiolaMeters: number;
  silkPatternId?: string | null;
  shapesCount?: number;
  rodFinish?: RodFinishId;
  capturedCutId?: string;
}

/**
 * Computes a coherent resale price for an owned kite at Loja do Seu Zé.
 * Scales smoothly with model base value, applied seda, rod finish, and rabiola meters.
 */
export function calculateKiteSellPrice(item: KiteSellValuationInput): number {
  const basePrice = KITE_BASE_PRICES[item.modelId] ?? 15;
  let value = Math.round(basePrice * 0.65);

  if (item.silkPatternId) {
    const sedaSpec = getSedaSpecById(item.silkPatternId);
    if (sedaSpec) {
      value += Math.max(4, Math.round(sedaSpec.price * 0.45));
    }
  }
  if (item.shapesCount && item.shapesCount > 0) {
    value += Math.min(8, item.shapesCount * 2);
  }
  if (item.extraRabiolaMeters > 0) {
    value += Math.min(12, Math.round(item.extraRabiolaMeters * 0.8));
  }
  if (item.rodFinish && item.rodFinish !== 'bambu_natural') {
    const rodSpec = VARETA_SHOP_CATALOG.find((r) => r.id === item.rodFinish);
    if (rodSpec && rodSpec.price > 0) {
      value += Math.max(2, Math.round(rodSpec.price * 0.4));
    }
  }
  if (item.capturedCutId) {
    value += 4;
  }

  return Math.max(5, value);
}

// ============================================================
// Bamboo Poles ("Barraca de Bambu" at the Kite Festival)
// ============================================================

export type BambooId = 'bambu-pequeno' | 'bambu-medio' | 'bambu-grande';

export interface BambooPoleSpec {
  id: BambooId;
  name: string;
  shortLabel: string;
  lengthMeters: number;
  reachMeters: number;
  price: number;
  tierLabel: string;
  colorHex: string;
  description: string;
  weightKg: number;
  inertiaLag: number;
  flexDroopM: number;
  baseRadius: number;
  tipRadius: number;
  nodeCount: number;
  hookSpreadM: number;
}

export const BAMBOO_CATALOG: BambooPoleSpec[] = [
  {
    id: 'bambu-pequeno',
    name: 'Bambu Pequeno (4,5m)',
    shortLabel: 'Bambu P · 4,5m',
    lengthMeters: 4.5,
    reachMeters: 4.8,
    price: 18,
    tierLabel: 'Galhos Baixos',
    colorHex: '#65a30d',
    description:
      'Vara leve e ágil de 4,5 metros. Ideal para manuseio rápido e para desenroscar pipas presas em arbustos e galhos baixos da mata.',
    weightKg: 0.9,
    inertiaLag: 0.18,
    flexDroopM: 0.06,
    baseRadius: 0.024,
    tipRadius: 0.011,
    nodeCount: 7,
    hookSpreadM: 0.16,
  },
  {
    id: 'bambu-medio',
    name: 'Bambu Médio (7,5m)',
    shortLabel: 'Bambu M · 7,5m',
    lengthMeters: 7.5,
    reachMeters: 7.8,
    price: 38,
    tierLabel: 'Galhos Médios',
    colorHex: '#ca8a04',
    description:
      'Vara reforçada de 7,5 metros com equilíbrio firme. Alcança galhos médios das mangueiras e ipês na entrada da mata.',
    weightKg: 1.9,
    inertiaLag: 0.36,
    flexDroopM: 0.24,
    baseRadius: 0.031,
    tipRadius: 0.014,
    nodeCount: 11,
    hookSpreadM: 0.22,
  },
  {
    id: 'bambu-grande',
    name: 'Bambu Grande (11,5m)',
    shortLabel: 'Bambu G · 11,5m',
    lengthMeters: 11.5,
    reachMeters: 12.0,
    price: 72,
    tierLabel: 'Copa Alta',
    colorHex: '#15803d',
    description:
      'Bambu gigante profissional de 11,5 metros com ponteira reforçada e flexão realista. Alcança até as copas mais altas da mata.',
    weightKg: 3.6,
    inertiaLag: 0.62,
    flexDroopM: 0.68,
    baseRadius: 0.041,
    tipRadius: 0.017,
    nodeCount: 16,
    hookSpreadM: 0.28,
  },
];

export function isValidBambooId(id: unknown): id is BambooId {
  return id === 'bambu-pequeno' || id === 'bambu-medio' || id === 'bambu-grande';
}

export function getBambooSpecById(id: string | null | undefined): BambooPoleSpec | null {
  if (!id) return null;
  return BAMBOO_CATALOG.find((b) => b.id === id) ?? null;
}

