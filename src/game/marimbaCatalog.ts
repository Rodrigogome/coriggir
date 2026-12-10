export type MarimbaId =
  | 'marimba-lata-simples'
  | 'marimba-carretel-reforcado'
  | 'marimba-carretel-pro'
  | 'marimba-mestra-cnc';

export type MarimbaSpoolKind = 'lata' | 'carretel';

export type MarimbaColorId =
  | 'preta'
  | 'branca'
  | 'vermelha'
  | 'azul'
  | 'verde'
  | 'amarela'
  | 'rosa'
  | 'laranja'
  | 'roxa'
  | 'colorida';

export interface MarimbaColorSpec {
  id: MarimbaColorId;
  name: string;
  cssHex: string;
  swatchCss: string;
  hex: number;
  isMulticolor: boolean;
  bandHexes: readonly number[];
  bandCssHexes: readonly string[];
}

export const MARIMBA_COLOR_CATALOG: readonly MarimbaColorSpec[] = [
  {
    id: 'preta',
    name: 'Preta',
    cssHex: '#18181b',
    swatchCss: '#18181b',
    hex: 0x18181b,
    isMulticolor: false,
    bandHexes: [0x18181b],
    bandCssHexes: ['#18181b'],
  },
  {
    id: 'branca',
    name: 'Branca',
    cssHex: '#f8fafc',
    swatchCss: '#f8fafc',
    hex: 0xf8fafc,
    isMulticolor: false,
    bandHexes: [0xf8fafc],
    bandCssHexes: ['#f8fafc'],
  },
  {
    id: 'vermelha',
    name: 'Vermelha',
    cssHex: '#ef4444',
    swatchCss: '#ef4444',
    hex: 0xef4444,
    isMulticolor: false,
    bandHexes: [0xef4444],
    bandCssHexes: ['#ef4444'],
  },
  {
    id: 'azul',
    name: 'Azul',
    cssHex: '#2563eb',
    swatchCss: '#2563eb',
    hex: 0x2563eb,
    isMulticolor: false,
    bandHexes: [0x2563eb],
    bandCssHexes: ['#2563eb'],
  },
  {
    id: 'verde',
    name: 'Verde',
    cssHex: '#16a34a',
    swatchCss: '#16a34a',
    hex: 0x16a34a,
    isMulticolor: false,
    bandHexes: [0x16a34a],
    bandCssHexes: ['#16a34a'],
  },
  {
    id: 'amarela',
    name: 'Amarela',
    cssHex: '#facc15',
    swatchCss: '#facc15',
    hex: 0xfacc15,
    isMulticolor: false,
    bandHexes: [0xfacc15],
    bandCssHexes: ['#facc15'],
  },
  {
    id: 'rosa',
    name: 'Rosa',
    cssHex: '#ec4899',
    swatchCss: '#ec4899',
    hex: 0xec4899,
    isMulticolor: false,
    bandHexes: [0xec4899],
    bandCssHexes: ['#ec4899'],
  },
  {
    id: 'laranja',
    name: 'Laranja',
    cssHex: '#f97316',
    swatchCss: '#f97316',
    hex: 0xf97316,
    isMulticolor: false,
    bandHexes: [0xf97316],
    bandCssHexes: ['#f97316'],
  },
  {
    id: 'roxa',
    name: 'Roxa',
    cssHex: '#9333ea',
    swatchCss: '#9333ea',
    hex: 0x9333ea,
    isMulticolor: false,
    bandHexes: [0x9333ea],
    bandCssHexes: ['#9333ea'],
  },
  {
    id: 'colorida',
    name: 'Colorida',
    cssHex: '#ec4899',
    swatchCss:
      'linear-gradient(135deg, #ef4444 0%, #facc15 22%, #22c55e 45%, #38bdf8 68%, #9333ea 85%, #f97316 100%)',
    hex: 0xec4899,
    isMulticolor: true,
    bandHexes: [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0x9333ea, 0xf97316],
    bandCssHexes: ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#9333ea', '#f97316'],
  },
];

export const DEFAULT_MARIMBA_COLOR_ID: MarimbaColorId = 'verde';

export interface MarimbaSpec {
  id: MarimbaId;
  name: string;
  shortLabel: string;
  spoolKind: MarimbaSpoolKind;
  tierLabel: string;
  price: number;
  maxRangeMeters: number;
  nylonThicknessMm: number;
  weightGrams: number;
  throwSpeedMps: number;
  reelSpeedMps: number;
  snagPullBonus: number;
  hookRadiusBonus: number;
  spoolFinishLabel: string;
  weightMaterialLabel: string;
  spoolColorHex: number;
  spoolAccentHex: number;
  spoolMetalness: number;
  spoolRoughness: number;
  weightColorHex: number;
  weightCollarHex: number;
  description: string;
}

export const MARIMBA_CATALOG: readonly MarimbaSpec[] = [
  {
    id: 'marimba-lata-simples',
    name: 'Marimba Lata Tradicional',
    shortLabel: 'Lata Simples',
    spoolKind: 'lata',
    tierLabel: 'Clássica',
    price: 22,
    maxRangeMeters: 15,
    nylonThicknessMm: 0.55,
    weightGrams: 38,
    throwSpeedMps: 18.0,
    reelSpeedMps: 8.8,
    snagPullBonus: 1.0,
    hookRadiusBonus: 0.0,
    spoolFinishLabel: 'Lata Estanhada',
    weightMaterialLabel: 'Borracha Macia Compacta',
    spoolColorHex: 0xcbd5e1,
    spoolAccentHex: 0xd97706,
    spoolMetalness: 0.78,
    spoolRoughness: 0.34,
    weightColorHex: 0x1f2937,
    weightCollarHex: 0x334155,
    description:
      'Lata clássica de bairro com linha de nylon 0,55mm (15m) e ponteira de borracha leve para pegar rabiolas e voadas baixas.',
  },
  {
    id: 'marimba-carretel-reforcado',
    name: 'Marimba Carretel Reforçado',
    shortLabel: 'Carretel ABS',
    spoolKind: 'carretel',
    tierLabel: 'Intermediária',
    price: 45,
    maxRangeMeters: 21,
    nylonThicknessMm: 0.7,
    weightGrams: 52,
    throwSpeedMps: 21.0,
    reelSpeedMps: 11.2,
    snagPullBonus: 1.28,
    hookRadiusBonus: 0.12,
    spoolFinishLabel: 'Polímero ABS Fosco',
    weightMaterialLabel: 'Borracha Maciça Alta Densidade',
    spoolColorHex: 0x1e293b,
    spoolAccentHex: 0x38bdf8,
    spoolMetalness: 0.18,
    spoolRoughness: 0.52,
    weightColorHex: 0x18181b,
    weightCollarHex: 0x0284c7,
    description:
      'Carretel ergonômico em ABS com 21m de nylon 0,70mm e peso de borracha maciça para arremessos firmes e boa tração.',
  },
  {
    id: 'marimba-carretel-pro',
    name: 'Marimba Pro Madeira & Latão',
    shortLabel: 'Carretel Pro',
    spoolKind: 'carretel',
    tierLabel: 'Profissional',
    price: 78,
    maxRangeMeters: 28,
    nylonThicknessMm: 0.85,
    weightGrams: 68,
    throwSpeedMps: 24.0,
    reelSpeedMps: 13.8,
    snagPullBonus: 1.58,
    hookRadiusBonus: 0.22,
    spoolFinishLabel: 'Madeira Torneada + Latão',
    weightMaterialLabel: 'Borracha Vulcanizada Pesada',
    spoolColorHex: 0x854d0e,
    spoolAccentHex: 0xfacc15,
    spoolMetalness: 0.24,
    spoolRoughness: 0.44,
    weightColorHex: 0x292524,
    weightCollarHex: 0xeab308,
    description:
      'Carretel torneado com buchas de latão, 28m de nylon grosso 0,85mm e chumbada de borracha vulcanizada para copas médias e pipas velozes.',
  },
  {
    id: 'marimba-mestra-cnc',
    name: 'Marimba Mestra CNC',
    shortLabel: 'Mestra CNC',
    spoolKind: 'carretel',
    tierLabel: 'Mestra',
    price: 115,
    maxRangeMeters: 35,
    nylonThicknessMm: 1.0,
    weightGrams: 82,
    throwSpeedMps: 27.0,
    reelSpeedMps: 16.5,
    snagPullBonus: 1.92,
    hookRadiusBonus: 0.3,
    spoolFinishLabel: 'Alumínio CNC Anodizado',
    weightMaterialLabel: 'Borracha Composta Balanceada',
    spoolColorHex: 0x475569,
    spoolAccentHex: 0xf43f5e,
    spoolMetalness: 0.86,
    spoolRoughness: 0.22,
    weightColorHex: 0x0f172a,
    weightCollarHex: 0xf43f5e,
    description:
      'Carretel usinado em alumínio CNC com guia anti-enrosco, 35m de nylon extra-forte 1,00mm e peso balanceado de máxima precisão.',
  },
];

export function isValidMarimbaId(id: unknown): id is MarimbaId {
  return (
    id === 'marimba-lata-simples' ||
    id === 'marimba-carretel-reforcado' ||
    id === 'marimba-carretel-pro' ||
    id === 'marimba-mestra-cnc'
  );
}

export function isValidMarimbaColorId(id: unknown): id is MarimbaColorId {
  return MARIMBA_COLOR_CATALOG.some((c) => c.id === id);
}

export function getMarimbaSpecById(id: MarimbaId | string | null | undefined): MarimbaSpec | null {
  if (!id) return null;
  return MARIMBA_CATALOG.find((m) => m.id === id) ?? null;
}

export function getMarimbaColorById(
  id: MarimbaColorId | string | null | undefined,
): MarimbaColorSpec {
  return MARIMBA_COLOR_CATALOG.find((c) => c.id === id) ?? MARIMBA_COLOR_CATALOG[4];
}
