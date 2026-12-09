export type ManivelaBladeStyle = 'standard' | 'flame' | 'rope_ring' | 'katana';

export interface ManivelaShopSpec {
  id: string;
  name: string;
  price: number;
  colorTag: string;
  description: string;
  thumbnailUrl: string;
  discTextureUrl: string;
  bladeTextureUrl: string;
  bladeStyle: ManivelaBladeStyle;
  handleColor: string;
  knobColor: string;
  edgeColor: string;
  /** Real multiplier applied to line reel-in and let-out speed (m/s) in kitePhysics */
  reelSpeedMultiplier: number;
  /** Real multiplier applied to puxão acceleration & line snap force in kitePhysics */
  pullResponseMultiplier: number;
}

function makeManivela(params: {
  id: string;
  name: string;
  price: number;
  colorTag: string;
  description: string;
  bladeStyle?: ManivelaBladeStyle;
  handleColor: string;
  knobColor: string;
  edgeColor: string;
  reelSpeedMultiplier: number;
  pullResponseMultiplier: number;
}): ManivelaShopSpec {
  return {
    id: params.id,
    name: params.name,
    price: params.price,
    colorTag: params.colorTag,
    description: params.description,
    thumbnailUrl: `/assets/shop/manivelas/${params.id}.png`,
    discTextureUrl: `/assets/shop/manivelas/textures/${params.id}-disc.png`,
    bladeTextureUrl: `/assets/shop/manivelas/textures/${params.id}-blades.png`,
    bladeStyle: params.bladeStyle ?? 'standard',
    handleColor: params.handleColor,
    knobColor: params.knobColor,
    edgeColor: params.edgeColor,
    reelSpeedMultiplier: params.reelSpeedMultiplier,
    pullResponseMultiplier: params.pullResponseMultiplier,
  };
}

/**
 * 36 authentic large radial-spoke Manivelas built strictly from the 2 user reference sheets.
 * Prices range strictly between R$ 150 and R$ 280 with progressive real reel & pull speed stats.
 */
export const MANIVELA_SHOP_CATALOG: ManivelaShopSpec[] = [
  // ---- Folha 1 (17 modelos) ----
  makeManivela({
    id: 'manivela-brasil-ouro',
    name: 'Manivela Brasil Raiz',
    price: 150,
    colorTag: 'Verde, Amarelo & Azul',
    description: 'Roda radial grande nas cores do Brasil com 16 tábuas chanfradas e guia inferior fixo.',
    handleColor: '#c29c1d',
    knobColor: '#d4a724',
    edgeColor: '#374c83',
    reelSpeedMultiplier: 1.18,
    pullResponseMultiplier: 1.12,
  }),
  makeManivela({
    id: 'manivela-arco-iris-pastel',
    name: 'Manivela Arco-Íris Pastel',
    price: 154,
    colorTag: 'Multicolor Suave',
    description: 'Tábuas radiais em degradê arco-íris pastel com giro macio e puxão ágil.',
    handleColor: '#a47b4f',
    knobColor: '#d48fb0',
    edgeColor: '#e3746d',
    reelSpeedMultiplier: 1.20,
    pullResponseMultiplier: 1.14,
  }),
  makeManivela({
    id: 'manivela-escudo-rustico',
    name: 'Manivela Escudo Rústico',
    price: 158,
    colorTag: 'Nogueira Escura',
    description: 'Madeira nogueira envernizada com disco central estilo escudo rebitado e alto torque.',
    handleColor: '#441c12',
    knobColor: '#5c2c1d',
    edgeColor: '#7b4d3d',
    reelSpeedMultiplier: 1.22,
    pullResponseMultiplier: 1.15,
  }),
  makeManivela({
    id: 'manivela-camuflado-tatico',
    name: 'Manivela Tática Laranja',
    price: 162,
    colorTag: 'Camo Oliva & Laranja',
    description: 'Acabamento camuflado tático com pontas em laranja vivo para localização rápida.',
    handleColor: '#c8420f',
    knobColor: '#d94e16',
    edgeColor: '#51543f',
    reelSpeedMultiplier: 1.24,
    pullResponseMultiplier: 1.16,
  }),
  makeManivela({
    id: 'manivela-arlequim-losango',
    name: 'Manivela Arlequim',
    price: 164,
    colorTag: 'Roxo, Verde & Vermelho',
    description: 'Losangos arlequim no centro e tábuas alternadas em roxo, verde e vermelho.',
    handleColor: '#47295f',
    knobColor: '#692978',
    edgeColor: '#63a567',
    reelSpeedMultiplier: 1.25,
    pullResponseMultiplier: 1.17,
  }),
  makeManivela({
    id: 'manivela-circuito-tech',
    name: 'Manivela Circuito Tech',
    price: 168,
    colorTag: 'Preto & Ciano',
    description: 'Trilhas eletrônicas em ciano sobre base grafite fosca com rolamento rápido.',
    handleColor: '#171719',
    knobColor: '#0e9ab0',
    edgeColor: '#259ca3',
    reelSpeedMultiplier: 1.27,
    pullResponseMultiplier: 1.19,
  }),
  makeManivela({
    id: 'manivela-alta-voltagem',
    name: 'Manivela Alta Voltagem',
    price: 172,
    colorTag: 'Amarelo & Preto',
    description: 'Faixas diagonais de alta tensão com símbolo de raio central e recolhimento firme.',
    handleColor: '#c4931c',
    knobColor: '#eab308',
    edgeColor: '#86753f',
    reelSpeedMultiplier: 1.29,
    pullResponseMultiplier: 1.20,
  }),
  makeManivela({
    id: 'manivela-xadrez-racing',
    name: 'Manivela Xadrez Racing',
    price: 176,
    colorTag: 'Preto, Branco & Vermelho',
    description: 'Estampa quadriculada de corrida combinada com tábuas vermelhas de resposta rápida.',
    handleColor: '#9d161a',
    knobColor: '#b91c1c',
    edgeColor: '#71675e',
    reelSpeedMultiplier: 1.31,
    pullResponseMultiplier: 1.22,
  }),
  makeManivela({
    id: 'manivela-biohazard-verde',
    name: 'Manivela Risco Tóxico',
    price: 178,
    colorTag: 'Verde Ácido & Preto',
    description: 'Respingos em verde tóxico com emblema central de perigo biológico.',
    handleColor: '#2a3f18',
    knobColor: '#4d9e19',
    edgeColor: '#4b7a2a',
    reelSpeedMultiplier: 1.32,
    pullResponseMultiplier: 1.23,
  }),
  makeManivela({
    id: 'manivela-chamas-fogo',
    name: 'Manivela Chamas do Sol',
    price: 180,
    colorTag: 'Lâminas de Fogo',
    description: 'Tábuas recortadas em formato de labaredas com resposta explosiva nos puxões.',
    bladeStyle: 'flame',
    handleColor: '#a1613b',
    knobColor: '#c93e1e',
    edgeColor: '#e25c22',
    reelSpeedMultiplier: 1.34,
    pullResponseMultiplier: 1.25,
  }),
  makeManivela({
    id: 'manivela-grafite-pipa',
    name: 'Manivela Grafite PIPA',
    price: 184,
    colorTag: 'Madeira & Spray Pastel',
    description: 'Arte urbana PIPA com spray colorido sobre madeira clara de competição.',
    handleColor: '#a97f55',
    knobColor: '#b58d63',
    edgeColor: '#c7af8d',
    reelSpeedMultiplier: 1.36,
    pullResponseMultiplier: 1.26,
  }),
  makeManivela({
    id: 'manivela-tigre-selvagem',
    name: 'Manivela Tigre Selvagem',
    price: 188,
    colorTag: 'Laranja & Listras',
    description: 'Tigre feroz no cubo central com 16 hastes rajadas em laranja e preto.',
    handleColor: '#b65b22',
    knobColor: '#d96918',
    edgeColor: '#d68f5b',
    reelSpeedMultiplier: 1.38,
    pullResponseMultiplier: 1.28,
  }),
  makeManivela({
    id: 'manivela-mandala-tribal',
    name: 'Manivela Mandala Tribal',
    price: 192,
    colorTag: 'Terracota & Turquesa',
    description: 'Grafismos tribais entalhados com mandala geométrica em terracota e azul-turquesa.',
    handleColor: '#6f350f',
    knobColor: '#8d532b',
    edgeColor: '#837f64',
    reelSpeedMultiplier: 1.40,
    pullResponseMultiplier: 1.29,
  }),
  makeManivela({
    id: 'manivela-imperial-vermelha',
    name: 'Manivela Imperial Rubi',
    price: 196,
    colorTag: 'Vermelho & Dourado',
    description: 'Vermelho imperial com pontas douradas e rolamento suave de alta rotação.',
    handleColor: '#920903',
    knobColor: '#b91c1c',
    edgeColor: '#c13633',
    reelSpeedMultiplier: 1.42,
    pullResponseMultiplier: 1.31,
  }),
  makeManivela({
    id: 'manivela-onda-oceano',
    name: 'Manivela Onda Tsunami',
    price: 200,
    colorTag: 'Azul & Branco',
    description: 'Onda estilizada no centro com hastes azul-oceano e branco perolado.',
    handleColor: '#185b88',
    knobColor: '#0284c7',
    edgeColor: '#368cbb',
    reelSpeedMultiplier: 1.44,
    pullResponseMultiplier: 1.32,
  }),
  makeManivela({
    id: 'manivela-mandala-dourada',
    name: 'Manivela Mandala Real',
    price: 206,
    colorTag: 'Madeira & Ouro',
    description: 'Mandala dourada e turquesa com entalhe fino e puxão equilibrado.',
    handleColor: '#b38456',
    knobColor: '#c79a66',
    edgeColor: '#876540',
    reelSpeedMultiplier: 1.46,
    pullResponseMultiplier: 1.34,
  }),
  makeManivela({
    id: 'manivela-estrelas-listras',
    name: 'Manivela Estrelas & Listras',
    price: 210,
    colorTag: 'Azul, Vermelho & Branco',
    description: 'Listras tricolor com estrelas no disco e pegada firme em madeira clara.',
    handleColor: '#b9b0a7',
    knobColor: '#e2e8f0',
    edgeColor: '#2f4f80',
    reelSpeedMultiplier: 1.48,
    pullResponseMultiplier: 1.35,
  }),

  // ---- Folha 2 (19 modelos exclusivos) ----
  makeManivela({
    id: 'manivela-camuflado-deserto',
    name: 'Manivela Camo Deserto',
    price: 212,
    colorTag: 'Areia & Terra',
    description: 'Estampa camuflada de deserto com pontas laranja de alta resistência.',
    handleColor: '#c24815',
    knobColor: '#d96523',
    edgeColor: '#ac936b',
    reelSpeedMultiplier: 1.49,
    pullResponseMultiplier: 1.36,
  }),
  makeManivela({
    id: 'manivela-camuflado-digital',
    name: 'Manivela Pixel Militar',
    price: 214,
    colorTag: 'Camo Digital',
    description: 'Camuflagem digital pixelada em verde-oliva e cinza com rolamento veloz.',
    handleColor: '#212d1f',
    knobColor: '#3a4a35',
    edgeColor: '#535c57',
    reelSpeedMultiplier: 1.50,
    pullResponseMultiplier: 1.37,
  }),
  makeManivela({
    id: 'manivela-onca-selvagem',
    name: 'Manivela Onça Pintada',
    price: 216,
    colorTag: 'Estampa Leopardo',
    description: 'Padrão onça-pintada completo nas 16 tábuas e no prato central.',
    handleColor: '#1d1d1d',
    knobColor: '#27272a',
    edgeColor: '#9b6b36',
    reelSpeedMultiplier: 1.51,
    pullResponseMultiplier: 1.38,
  }),
  makeManivela({
    id: 'manivela-celta-entalhada',
    name: 'Manivela Nórdica Entalhada',
    price: 220,
    colorTag: 'Carvalho Entalhado',
    description: 'Nós celtas esculpidos em baixo-relevo sobre carvalho maciço de torneio.',
    handleColor: '#5d3826',
    knobColor: '#754731',
    edgeColor: '#8f6348',
    reelSpeedMultiplier: 1.53,
    pullResponseMultiplier: 1.39,
  }),
  makeManivela({
    id: 'manivela-reggae-leao',
    name: 'Manivela Reggae Leão',
    price: 224,
    colorTag: 'Verde, Amarelo & Vermelho',
    description: 'Leão de Judá no centro com tábuas listradas em verde, amarelo e vermelho.',
    handleColor: '#b98a32',
    knobColor: '#2d8a3e',
    edgeColor: '#c63b38',
    reelSpeedMultiplier: 1.55,
    pullResponseMultiplier: 1.41,
  }),
  makeManivela({
    id: 'manivela-coringa-palhaco',
    name: 'Manivela Coringa Caos',
    price: 228,
    colorTag: 'Roxo & Verde',
    description: 'Rosto do Coringa ao centro com hastes roxas e verdes e manopla carmesim.',
    handleColor: '#8f1919',
    knobColor: '#b91c1c',
    edgeColor: '#6eb046',
    reelSpeedMultiplier: 1.57,
    pullResponseMultiplier: 1.42,
  }),
  makeManivela({
    id: 'manivela-rosa-estelar',
    name: 'Manivela Estrela Magenta',
    price: 234,
    colorTag: 'Rosa & Branco Neon',
    description: 'Brilho cósmico magenta com reflexos estelares e giro ultraleve.',
    handleColor: '#9b3e6d',
    knobColor: '#db2777',
    edgeColor: '#e879b9',
    reelSpeedMultiplier: 1.59,
    pullResponseMultiplier: 1.44,
  }),
  makeManivela({
    id: 'manivela-galaxia-nebulosa',
    name: 'Manivela Galáxia Cósmica',
    price: 242,
    colorTag: 'Azul & Violeta Espacial',
    description: 'Espiral galáctica profunda com tábuas estreladas de recolhimento veloz.',
    handleColor: '#30285b',
    knobColor: '#6d28d9',
    edgeColor: '#563f75',
    reelSpeedMultiplier: 1.62,
    pullResponseMultiplier: 1.46,
  }),
  makeManivela({
    id: 'manivela-biohazard-neon',
    name: 'Manivela Biohazard Neon',
    price: 246,
    colorTag: 'Roxo & Ciano Neon',
    description: 'Estrutura grafite com filetes neon em ciano e violeta de altíssima rotação.',
    handleColor: '#1c2828',
    knobColor: '#06b6d4',
    edgeColor: '#9333ea',
    reelSpeedMultiplier: 1.64,
    pullResponseMultiplier: 1.47,
  }),
  makeManivela({
    id: 'manivela-relampago-tempestade',
    name: 'Manivela Tempestade Elétrica',
    price: 250,
    colorTag: 'Azul Raio',
    description: 'Raios azuis percorrendo cada tábua radial com esfera elétrica central.',
    handleColor: '#13749e',
    knobColor: '#0ea5e9',
    edgeColor: '#427d9f',
    reelSpeedMultiplier: 1.66,
    pullResponseMultiplier: 1.49,
  }),
  makeManivela({
    id: 'manivela-caveira-chamas',
    name: 'Manivela Caveira em Chamas',
    price: 255,
    colorTag: 'Fogo & Crânio',
    description: 'Lâminas flamejantes ao redor de uma caveira em brasa com puxões agressivos.',
    bladeStyle: 'flame',
    handleColor: '#ae3d1d',
    knobColor: '#c2410c',
    edgeColor: '#ea580c',
    reelSpeedMultiplier: 1.68,
    pullResponseMultiplier: 1.50,
  }),
  makeManivela({
    id: 'manivela-preto-ouro-real',
    name: 'Manivela Nobreza Ouro',
    price: 258,
    colorTag: 'Preto Fosco & Dourado',
    description: 'Acabamento preto fosco com filetes dourados reais e rolamento de precisão.',
    handleColor: '#a3793f',
    knobColor: '#ca8a04',
    edgeColor: '#424443',
    reelSpeedMultiplier: 1.70,
    pullResponseMultiplier: 1.52,
  }),
  makeManivela({
    id: 'manivela-pirata-timao',
    name: 'Manivela Timão Pirata',
    price: 262,
    colorTag: 'Madeira, Corda & Caveira',
    description: 'Formato autêntico de timão naval com aro amarrado em corda e caveira pirata.',
    bladeStyle: 'rope_ring',
    handleColor: '#473425',
    knobColor: '#27272a',
    edgeColor: '#7a5b47',
    reelSpeedMultiplier: 1.72,
    pullResponseMultiplier: 1.53,
  }),
  makeManivela({
    id: 'manivela-tubarao-oceano',
    name: 'Manivela Tubarão Branco',
    price: 265,
    colorTag: 'Azul Marinho & Gelo',
    description: 'Tubarão branco atacando entre ondas azuis com recolhimento feroz no cruzo.',
    handleColor: '#153a57',
    knobColor: '#0369a1',
    edgeColor: '#314e70',
    reelSpeedMultiplier: 1.74,
    pullResponseMultiplier: 1.54,
  }),
  makeManivela({
    id: 'manivela-dragao-dourado',
    name: 'Manivela Dragão Imperial',
    price: 268,
    colorTag: 'Preto, Ouro & Rubi',
    description: 'Dragão dourado oriental sobre escudo escuro com resposta instantânea nos puxões.',
    handleColor: '#841011',
    knobColor: '#b91c1c',
    edgeColor: '#c8a667',
    reelSpeedMultiplier: 1.75,
    pullResponseMultiplier: 1.55,
  }),
  makeManivela({
    id: 'manivela-steampunk-engrenagens',
    name: 'Manivela Steampunk Bronze',
    price: 270,
    colorTag: 'Cobre & Engrenagens',
    description: 'Engrenagens em bronze e hastes mecânicas cobreadas de alto rendimento.',
    handleColor: '#64361f',
    knobColor: '#9a5b32',
    edgeColor: '#9a6e55',
    reelSpeedMultiplier: 1.76,
    pullResponseMultiplier: 1.56,
  }),
  makeManivela({
    id: 'manivela-samurai-katana',
    name: 'Manivela Samurai Oni',
    price: 274,
    colorTag: 'Katana Carmesim & Ouro',
    description: 'Hastes inspiradas em cabos de katana ao redor da máscara Oni samurai.',
    bladeStyle: 'katana',
    handleColor: '#aa2327',
    knobColor: '#dc2626',
    edgeColor: '#8f342f',
    reelSpeedMultiplier: 1.78,
    pullResponseMultiplier: 1.58,
  }),
  makeManivela({
    id: 'manivela-magma-vulcao',
    name: 'Manivela Magma Vulcânico',
    price: 276,
    colorTag: 'Obsidiana & Lava',
    description: 'Rocha vulcânica trincada com veios incandescentes e máxima tração na linha.',
    handleColor: '#562a21',
    knobColor: '#b91c1c',
    edgeColor: '#882311',
    reelSpeedMultiplier: 1.79,
    pullResponseMultiplier: 1.59,
  }),
  makeManivela({
    id: 'manivela-hipnose-psicodelica',
    name: 'Manivela Hipnose Suprema',
    price: 280,
    colorTag: 'Espiral Psicodélica',
    description: 'Edição suprema em espiral hipnótica multicolorida com maior velocidade de recolhimento e puxão.',
    handleColor: '#4f246c',
    knobColor: '#7e22ce',
    edgeColor: '#8b6483',
    reelSpeedMultiplier: 1.80,
    pullResponseMultiplier: 1.60,
  }),
];

export function getManivelaShopSpecById(id: string | null | undefined): ManivelaShopSpec | null {
  if (!id) return null;
  return MANIVELA_SHOP_CATALOG.find((m) => m.id === id) ?? null;
}

export interface EquippedReelPerformanceStats {
  reelSpeedMultiplier: number;
  pullResponseMultiplier: number;
}

/**
 * Pure physics performance resolver:
 * Carretilhas keep standard baseline (1.0x), while Manivelas apply their real
 * reel speed & pull response multipliers (1.18x..1.80x) into kitePhysics.
 */
export function getEquippedReelPerformanceStats(
  equippedManivelaId: string | null | undefined,
): EquippedReelPerformanceStats {
  const manivela = getManivelaShopSpecById(equippedManivelaId);
  if (!manivela) {
    return { reelSpeedMultiplier: 1.0, pullResponseMultiplier: 1.0 };
  }
  return {
    reelSpeedMultiplier: manivela.reelSpeedMultiplier,
    pullResponseMultiplier: manivela.pullResponseMultiplier,
  };
}
