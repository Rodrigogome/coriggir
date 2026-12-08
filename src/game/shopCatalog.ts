import { BOT_CARRETILHA_VARIANTS, type BotCarretilhaVariant } from './botCarretilha';
import { ROD_FINISH_LABELS, type RodFinishId } from './kiteCustomization';
import type { KiteModelId } from './kiteCustomization';

export type SedaThemeCategory =
  | 'Geométricas'
  | 'Neon'
  | 'Tribais'
  | 'Palhaços'
  | 'Demônios'
  | 'Monstros'
  | 'Caveiras'
  | 'Raposa'
  | 'Dragão'
  | 'Lobo'
  | 'Faraó';

export interface SedaCatalogSpec {
  id: string;
  name: string;
  category: SedaThemeCategory;
  price: number;
  baseColor: string;
  accentColor: string;
  secondaryColor: string;
  description: string;
  imageUrl: string;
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
 * 19 Real Sedas extracted from the 3 uploaded sprite sheets.
 * Every imageUrl points to the trimmed square tissue-paper swatch (NO bridle strings / NO complete kite frame).
 */
export const SEDA_CATALOG: SedaCatalogSpec[] = [
  // === Prancha 1: Geométricas & Raios (4) ===
  {
    id: 'seda-geo-azul',
    name: 'Seda Cruz Azul Geométrica',
    category: 'Geométricas',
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
    price: 22,
    baseColor: '#991B1B',
    accentColor: '#111827',
    secondaryColor: '#F8FAFC',
    description: 'Seda recortada com traços tribais em vermelho sangue, preto e branco.',
    imageUrl: '/assets/shop/sedas/seda-chamas-rubro.png',
  },

  // === Prancha 2: Estampas Ilustradas (9) ===
  {
    id: 'seda-coringa-roxo',
    name: 'Seda Coringa Sombrio',
    category: 'Palhaços',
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
    price: 36,
    baseColor: '#0E2242',
    accentColor: '#EAB308',
    secondaryColor: '#38BDF8',
    description: 'Seda azul-marinho real com máscara egípcia de faraó em ouro e lápis-lazúli.',
    imageUrl: '/assets/shop/sedas/seda-farao-ouro.png',
  },

  // === Prancha 3: Dark & Neon Pro (6) ===
  {
    id: 'seda-coringa-caos',
    name: 'Seda Coringa Realista',
    category: 'Palhaços',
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
    price: 36,
    baseColor: '#0C0E0E',
    accentColor: '#84CC16',
    secondaryColor: '#22C55E',
    description: 'Seda preta encapuzada com caveira neon verde fluorescente.',
    imageUrl: '/assets/shop/sedas/seda-caveira-neon.png',
  },
];

export function getSedaSpecById(sedaId?: string | null): SedaCatalogSpec | null {
  if (!sedaId) return null;
  return SEDA_CATALOG.find((s) => s.id === sedaId) ?? null;
}

interface SedaImageCacheEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
  listeners: Set<() => void>;
}

const sedaImageCache = new Map<string, SedaImageCacheEntry>();

function requestSedaImage(imageUrl: string, onLoad?: () => void): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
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
 * Paints the selected real Seda print onto a [size x size] canvas UV space
 * for 3D kite meshes, triggering onImageReady when the PNG finishes decoding.
 */
export function paintSedaPatternOnCanvas(
  ctx: CanvasRenderingContext2D,
  sedaId: string,
  size: number,
  onImageReady?: () => void,
): boolean {
  const spec = getSedaSpecById(sedaId);
  if (!spec) return false;

  ctx.save();
  ctx.fillStyle = spec.baseColor;
  ctx.fillRect(0, 0, size, size);

  const loadedImg = requestSedaImage(spec.imageUrl, onImageReady);
  if (loadedImg && loadedImg.naturalWidth > 0) {
    ctx.drawImage(loadedImg, 0, 0, size, size);
    ctx.restore();
    return true;
  }

  // Fallback gradient while PNG is decoding or in headless Node tests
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
  // Every shop carretilha has a matching 3D variant in BOT_CARRETILHA_VARIANTS
  const hasVariant = BOT_CARRETILHA_VARIANTS.some((v) => v.id === id);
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

