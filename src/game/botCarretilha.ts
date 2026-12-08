import * as THREE from 'three';
import type { WoundSpoolLayer } from './recoveredLine';

export type CarretilhaCutStyle =
  | 'simple_3_cutout'
  | 'classic_5_hole'
  | 'sport_6_hole'
  | 'pro_8_hole'
  | 'radial_6_slot';

export interface BotCarretilhaVariant {
  id: string;
  label: string;
  tier: 'simple' | 'elaborate';
  cutStyle: CarretilhaCutStyle;
  holeCount: number;
  wheelHex: number;
  cupHex: number;
  rimAccentHex: number | null;
  hubHex: number;
  lineHex: number;
  metalness: number;
  roughness: number;
  artworkTextureUrl?: string;
  cupTextureUrl?: string;
  showCenterHub?: boolean;
  showRimTorus?: boolean;
}

export const BOT_CARRETILHA_VARIANTS: readonly BotCarretilhaVariant[] = [
  {
    id: 'simples-vermelha',
    label: 'Simples Vermelha 5 Furos',
    tier: 'simple',
    cutStyle: 'classic_5_hole',
    holeCount: 5,
    wheelHex: 0xdc2626,
    cupHex: 0x161920,
    rimAccentHex: null,
    hubHex: 0x101318,
    lineHex: 0xf8fafc,
    metalness: 0.14,
    roughness: 0.28,
  },
  {
    id: 'madeira-classica',
    label: 'Madeira Clássica 5 Furos',
    tier: 'simple',
    cutStyle: 'classic_5_hole',
    holeCount: 5,
    wheelHex: 0xc88d55,
    cupHex: 0x6f4322,
    rimAccentHex: 0x8b5a2b,
    hubHex: 0x452711,
    lineHex: 0xf8fafc,
    metalness: 0.08,
    roughness: 0.56,
  },
  {
    id: 'simples-azul',
    label: 'Simples Azul 3 Recortes',
    tier: 'simple',
    cutStyle: 'simple_3_cutout',
    holeCount: 3,
    wheelHex: 0x2563eb,
    cupHex: 0x1e2430,
    rimAccentHex: null,
    hubHex: 0x0f172a,
    lineHex: 0xf8fafc,
    metalness: 0.12,
    roughness: 0.32,
  },
  {
    id: 'simples-amarela',
    label: 'Simples Amarela 5 Furos',
    tier: 'simple',
    cutStyle: 'classic_5_hole',
    holeCount: 5,
    wheelHex: 0xfacc15,
    cupHex: 0x181c24,
    rimAccentHex: null,
    hubHex: 0x111827,
    lineHex: 0xfef9c3,
    metalness: 0.1,
    roughness: 0.34,
  },
  {
    id: 'simples-verde',
    label: 'Simples Verde 3 Recortes',
    tier: 'simple',
    cutStyle: 'simple_3_cutout',
    holeCount: 3,
    wheelHex: 0x16a34a,
    cupHex: 0x14171f,
    rimAccentHex: null,
    hubHex: 0x101318,
    lineHex: 0xd9f99d,
    metalness: 0.12,
    roughness: 0.32,
  },
  {
    id: 'simples-preta',
    label: 'Simples Preta Fosca 5 Furos',
    tier: 'simple',
    cutStyle: 'classic_5_hole',
    holeCount: 5,
    wheelHex: 0x1f2937,
    cupHex: 0x0f131a,
    rimAccentHex: null,
    hubHex: 0x090b10,
    lineHex: 0xfdba74,
    metalness: 0.2,
    roughness: 0.42,
  },
  {
    id: 'luxo-dourada-6',
    label: 'Alumínio Dourada CNC 6 Furos',
    tier: 'elaborate',
    cutStyle: 'sport_6_hole',
    holeCount: 6,
    wheelHex: 0xd97706,
    cupHex: 0x14161c,
    rimAccentHex: 0xfde047,
    hubHex: 0xf59e0b,
    lineHex: 0xf8fafc,
    metalness: 0.72,
    roughness: 0.2,
  },
  {
    id: 'luxo-roxa-8',
    label: 'Roxa Anodizada 8 Furos',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x9333ea,
    cupHex: 0x1e1b2e,
    rimAccentHex: 0xe2e8f0,
    hubHex: 0xcbd5e1,
    lineHex: 0xe0f2fe,
    metalness: 0.68,
    roughness: 0.22,
  },
  {
    id: 'luxo-azul-cnc',
    label: 'Azul Cobalto 6 Raios',
    tier: 'elaborate',
    cutStyle: 'radial_6_slot',
    holeCount: 6,
    wheelHex: 0x0284c7,
    cupHex: 0x1e293b,
    rimAccentHex: 0x7dd3fc,
    hubHex: 0xe2e8f0,
    lineHex: 0xf8fafc,
    metalness: 0.7,
    roughness: 0.2,
  },
  {
    id: 'luxo-laranja-pro',
    label: 'Laranja Pro 8 Furos',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xea580c,
    cupHex: 0x12141a,
    rimAccentHex: 0xf1f5f9,
    hubHex: 0x1e293b,
    lineHex: 0xfef08a,
    metalness: 0.62,
    roughness: 0.22,
  },
  {
    id: 'luxo-turquesa-6',
    label: 'Turquesa Sport 6 Furos',
    tier: 'elaborate',
    cutStyle: 'sport_6_hole',
    holeCount: 6,
    wheelHex: 0x0d9488,
    cupHex: 0x0f172a,
    rimAccentHex: 0xfacc15,
    hubHex: 0xfacc15,
    lineHex: 0xf8fafc,
    metalness: 0.66,
    roughness: 0.21,
  },
  {
    id: 'luxo-prata-cnc',
    label: 'Prata Polida 8 Furos',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xcbd5e1,
    cupHex: 0x991b1b,
    rimAccentHex: 0xef4444,
    hubHex: 0xb91c1c,
    lineHex: 0xf8fafc,
    metalness: 0.78,
    roughness: 0.18,
  },
  {
    id: 'luxo-rosa-neon',
    label: 'Magenta CNC 6 Raios',
    tier: 'elaborate',
    cutStyle: 'radial_6_slot',
    holeCount: 6,
    wheelHex: 0xdb2777,
    cupHex: 0x16141e,
    rimAccentHex: 0xfde047,
    hubHex: 0xf8fafc,
    lineHex: 0xfce7f3,
    metalness: 0.64,
    roughness: 0.22,
  },
  // === 21 Real Loja do Seu Zé Carretilha 3D Variants ===
  {
    id: 'carretilha-sorriso-ouro',
    label: 'Sorriso Dourado',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x18181b,
    cupHex: 0xb68652,
    rimAccentHex: 0xd4af37,
    hubHex: 0xfacc15,
    lineHex: 0xf8fafc,
    metalness: 0.14,
    roughness: 0.36,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-sorriso-ouro.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-coringa-neon',
    label: 'Sorriso Neon',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x6b21a8,
    cupHex: 0xb68652,
    rimAccentHex: 0x4ade80,
    hubHex: 0x4ade80,
    lineHex: 0xc084fc,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-coringa-neon.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-samurai',
    label: 'Samurai Rubra',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x991b1b,
    cupHex: 0xb68652,
    rimAccentHex: 0xeab308,
    hubHex: 0xfacc15,
    lineHex: 0xfef08a,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-samurai.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-dragao-fogo',
    label: 'Dragão Imperial',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xea580c,
    cupHex: 0xb68652,
    rimAccentHex: 0x38bdf8,
    hubHex: 0xfacc15,
    lineHex: 0xfdba74,
    metalness: 0.14,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-dragao-fogo.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-dragao.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-caveira-rei',
    label: 'Caveira Rei',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x09090b,
    cupHex: 0x7e22ce,
    rimAccentHex: 0x22d3ee,
    hubHex: 0xd4af37,
    lineHex: 0x38bdf8,
    metalness: 0.16,
    roughness: 0.28,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-caveira-rei.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-caveira.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-tigre-listrado',
    label: 'Tigre Listrado',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xf97316,
    cupHex: 0xb68652,
    rimAccentHex: 0x18181b,
    hubHex: 0xea580c,
    lineHex: 0xfef08a,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-tigre-listrado.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-tigre.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-escamas-verde',
    label: 'Escamas Esmeralda',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x065f46,
    cupHex: 0xb68652,
    rimAccentHex: 0x22c55e,
    hubHex: 0x16a34a,
    lineHex: 0x86efac,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-escamas-verde.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-tinta-splash',
    label: 'Madeira Graffiti',
    tier: 'simple',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xd4a373,
    cupHex: 0xb07d4f,
    rimAccentHex: 0x0ea5e9,
    hubHex: 0xef4444,
    lineHex: 0xf8fafc,
    metalness: 0.08,
    roughness: 0.44,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-tinta-splash.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-carbono-red',
    label: 'Fibra Carbono GT',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x18181b,
    cupHex: 0x1f2937,
    rimAccentHex: 0xdc2626,
    hubHex: 0x1f2937,
    lineHex: 0xf87171,
    metalness: 0.2,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-carbono-red.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-carbon.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-ouro-x',
    label: 'Dourada X-Cut',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xd9a74a,
    cupHex: 0x9c6b3b,
    rimAccentHex: 0x18181b,
    hubHex: 0x18181b,
    lineHex: 0xef4444,
    metalness: 0.18,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-ouro-x.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-velocidade',
    label: 'Turbo Geométrica',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xdc2626,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0x38bdf8,
    hubHex: 0xfacc15,
    lineHex: 0xef4444,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-velocidade.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-vampiro-duo',
    label: 'Riso Bicolor',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x0284c7,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0xdc2626,
    hubHex: 0xe2e8f0,
    lineHex: 0xfacc15,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-vampiro-duo.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-coringa-rubra',
    label: 'Palhaço Rubro',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xdc2626,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0x22c55e,
    hubHex: 0x7c3aed,
    lineHex: 0x22c55e,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-coringa-rubra.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-graffiti-urbana',
    label: 'Street Graffiti',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x9333ea,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0x22d3ee,
    hubHex: 0xfacc15,
    lineHex: 0xf43f5e,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-graffiti-urbana.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-coringa-roxa',
    label: 'Palhaço Roxo',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x7e22ce,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0x16a34a,
    hubHex: 0x22c55e,
    lineHex: 0x22c55e,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-coringa-roxa.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-oni-chamas',
    label: 'Oni em Chamas',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x111827,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0xf97316,
    hubHex: 0xdc2626,
    lineHex: 0x22c55e,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-oni-chamas.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-caveira-raios',
    label: 'Caveira Raios',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xb91c1c,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0xfacc15,
    hubHex: 0xf8fafc,
    lineHex: 0x2563eb,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-caveira-raios.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-caveira-chamas',
    label: 'Caveira Fogo Azul',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x0284c7,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0xf97316,
    hubHex: 0xf8fafc,
    lineHex: 0xef4444,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-caveira-chamas.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-tigre-ouro',
    label: 'Tigre Dourado',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0xf97316,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0xfacc15,
    hubHex: 0xfef08a,
    lineHex: 0xfacc15,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-tigre-ouro.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-alien-cyber',
    label: 'Alien Cyber Neon',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x1e1b4b,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0x22d3ee,
    hubHex: 0xc026d3,
    lineHex: 0xd946ef,
    metalness: 0.14,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-alien-cyber.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
  {
    id: 'carretilha-espiral-hipnose',
    label: 'Espiral Hipnose',
    tier: 'elaborate',
    cutStyle: 'pro_8_hole',
    holeCount: 8,
    wheelHex: 0x0f172a,
    cupHex: 0x8b5a2b,
    rimAccentHex: 0x14b8a6,
    hubHex: 0xec4899,
    lineHex: 0x06b6d4,
    metalness: 0.14,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-espiral-hipnose.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-wood.png',
    showCenterHub: false,
    showRimTorus: false,
  },
];

export function pickBotCarretilhaVariant(rng: () => number = Math.random): BotCarretilhaVariant {
  const r = Math.max(0, Math.min(0.999999, rng()));
  const idx = Math.floor(r * BOT_CARRETILHA_VARIANTS.length);
  return BOT_CARRETILHA_VARIANTS[idx];
}

export function getBotCarretilhaVariantById(id?: string): BotCarretilhaVariant {
  if (id) {
    const found = BOT_CARRETILHA_VARIANTS.find((v) => v.id === id);
    if (found) return found;
  }
  return BOT_CARRETILHA_VARIANTS[0];
}

/**
 * Computes a normalized spool fill ratio (0..1) so the visible wound line barrel
 * thins subtly when line is out in the sky and visibly thickens while reeling in.
 */
export function computeReelWoundFillRatio(params: {
  connected: boolean;
  lineLength: number;
  maxLineLength: number;
  isRetracting: boolean;
  retractProgress: number;
  baseFillAtCut?: number;
}): number {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const cap = Math.max(20, params.maxLineLength);
  if (params.isRetracting) {
    const startFill = clamp01(params.baseFillAtCut ?? 0.34);
    const targetFill = Math.max(startFill + 0.18, 0.94);
    return clamp01(startFill + (targetFill - startFill) * clamp01(params.retractProgress));
  }
  if (!params.connected) {
    return 0.94;
  }
  const outRatio = clamp01(params.lineLength / cap);
  return clamp01(0.96 - outRatio * 0.62);
}

export function woundFillToRadialScale(fillRatio: number): number {
  const t = Math.max(0, Math.min(1, fillRatio));
  return 0.72 + t * 0.32;
}

export interface SpoolWoundLayerVisual {
  colorHex: number;
  fillFraction: number;
}

export function attachMultiLayerCoilsToLineRoll(
  lineRollGroup: THREE.Group,
  coreRadius: number,
  baseMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): (layers: ReadonlyArray<SpoolWoundLayerVisual>) => void {
  const MAX_OUTER = 3;
  const sleeves: Array<{
    group: THREE.Group;
    mat: THREE.MeshStandardMaterial;
  }> = [];

  for (let i = 0; i < MAX_OUTER; i++) {
    const r = coreRadius + 0.0018 * (i + 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.76,
      metalness: 0.02,
    });
    const sleeveGeo = new THREE.CylinderGeometry(r, r, 0.040, 22);
    sleeveGeo.rotateZ(-Math.PI / 2);
    const sleeveMesh = new THREE.Mesh(sleeveGeo, mat);

    const ridgeGeo = new THREE.TorusGeometry(r + 0.0005, 0.0016, 6, 20);
    ridgeGeo.rotateY(Math.PI / 2);
    const rLeft = new THREE.Mesh(ridgeGeo, mat);
    rLeft.position.x = -0.010;
    const rMid = new THREE.Mesh(ridgeGeo, mat);
    rMid.position.x = 0.0;
    const rRight = new THREE.Mesh(ridgeGeo, mat);
    rRight.position.x = 0.010;

    const g = new THREE.Group();
    g.position.x = -0.020;
    g.visible = false;
    g.add(sleeveMesh, rLeft, rMid, rRight);
    lineRollGroup.add(g);

    sleeves.push({ group: g, mat });
    disposables.push(mat, sleeveGeo, ridgeGeo);
  }

  return (layers: ReadonlyArray<SpoolWoundLayerVisual>) => {
    const visibleLayers = layers.filter((l) => l.fillFraction > 0.001);
    if (visibleLayers.length === 0) {
      for (let i = 0; i < MAX_OUTER; i++) {
        sleeves[i].group.visible = false;
      }
      return;
    }

    baseMat.color.setHex(visibleLayers[0].colorHex);

    if (visibleLayers.length === 1) {
      for (let i = 0; i < MAX_OUTER; i++) {
        sleeves[i].group.visible = false;
      }
      return;
    }

    // Inner base barrel stays visible along the spool sides while outer captured segments
    // wrap distinctly around the middle bands.
    for (let i = 0; i < MAX_OUTER; i++) {
      const layer = visibleLayers[i + 1];
      if (!layer) {
        sleeves[i].group.visible = false;
        continue;
      }
      sleeves[i].mat.color.setHex(layer.colorHex);
      const maxBand = Math.max(0.32, 0.78 - i * 0.14);
      const widthFrac = Math.max(0.28, Math.min(maxBand, 0.28 + layer.fillFraction * 1.45));
      sleeves[i].group.scale.set(widthFrac, 1, 1);
      sleeves[i].group.visible = true;
    }
  };
}

export interface CustomCarretilhaInstance {
  group: THREE.Group;
  spoolGroup: THREE.Group;
  lineRollGroup: THREE.Group;
  cupLipAnchor: THREE.Object3D;
  spoolExitAnchor: THREE.Object3D;
  crankHoleAnchor: THREE.Object3D;
  manoplaLocalCenter: THREE.Vector3;
  variant: BotCarretilhaVariant;
  setWoundFillRatio: (fillRatio: number) => void;
  setLineColor?: (hex: number) => void;
  setWoundSegments?: (layers: ReadonlyArray<SpoolWoundLayerVisual>) => void;
  dispose: () => void;
}

interface CarretilhaImageCacheEntry {
  img: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
  listeners: Set<() => void>;
}

const carretilhaImageCache = new Map<string, CarretilhaImageCacheEntry>();

function createCarretilhaCanvasTexture(
  url: string,
  fallbackHex: number,
  size: number,
  repeatU: number,
  disposables: Array<{ dispose: () => void }>,
  onTextureUpdate?: () => void,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = `#${fallbackHex.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeatU > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatU > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatU > 1) {
    tex.repeat.set(repeatU, 1);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  disposables.push(tex);

  const paintFromImage = (img: HTMLImageElement) => {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    tex.needsUpdate = true;
  };

  let entry = carretilhaImageCache.get(url);
  if (!entry) {
    const img = new Image();
    const listeners = new Set<() => void>();
    entry = { img, loaded: false, failed: false, listeners };
    carretilhaImageCache.set(url, entry);

    img.onload = () => {
      if (!entry) return;
      entry.loaded = true;
      for (const cb of Array.from(entry.listeners)) {
        try {
          cb();
        } catch {
          // ignore callback errors
        }
      }
      entry.listeners.clear();
    };
    img.onerror = () => {
      if (!entry) return;
      entry.failed = true;
      entry.listeners.clear();
    };
    img.src = url;
    if (img.complete && img.naturalWidth > 0) {
      entry.loaded = true;
    }
  }

  if (entry.loaded && entry.img.naturalWidth > 0) {
    paintFromImage(entry.img);
  } else if (!entry.failed) {
    const loadedEntry = entry;
    entry.listeners.add(() => {
      if (loadedEntry.img.naturalWidth > 0) {
        paintFromImage(loadedEntry.img);
        onTextureUpdate?.();
      }
    });
  }

  return tex;
}

/**
 * Builds a multi-part Brazilian carretilha with the exact functional geometry of
 * the player's reel (flared rear cup, manopla bearing cylinder, growing/shrinking
 * wound line barrel, and perforated front crank wheel) customized by variant.
 */
export function buildCustomCarretilha(
  variant: BotCarretilhaVariant,
  disposables: Array<{ dispose: () => void }>,
  scale = 1.0,
  onTextureUpdate?: () => void,
): CustomCarretilhaInstance {
  const group = new THREE.Group();
  group.name = `carretilha_${variant.id}`;
  group.scale.setScalar(scale);

  const hasArtwork = Boolean(variant.artworkTextureUrl);
  const wheelMap = variant.artworkTextureUrl
    ? createCarretilhaCanvasTexture(
        variant.artworkTextureUrl,
        variant.wheelHex,
        512,
        1,
        disposables,
        onTextureUpdate,
      )
    : null;
  const cupMap = variant.cupTextureUrl
    ? createCarretilhaCanvasTexture(
        variant.cupTextureUrl,
        variant.cupHex,
        256,
        variant.cupTextureUrl.includes('carbon') ? 4 : 2,
        disposables,
        onTextureUpdate,
      )
    : null;

  const wheelMat = new THREE.MeshStandardMaterial({
    color: wheelMap ? 0xffffff : variant.wheelHex,
    map: wheelMap ?? null,
    roughness: hasArtwork ? Math.max(0.28, variant.roughness) : variant.roughness,
    metalness: hasArtwork ? Math.min(0.22, variant.metalness) : variant.metalness,
  });
  const wheelSideMat = new THREE.MeshStandardMaterial({
    color: variant.cupHex,
    map: cupMap ?? null,
    roughness: 0.46,
    metalness: hasArtwork ? 0.08 : 0.22,
  });
  const cupMat = new THREE.MeshStandardMaterial({
    color: cupMap ? 0xffffff : variant.cupHex,
    map: cupMap ?? null,
    roughness: variant.id === 'carretilha-carbono-red' ? 0.34 : 0.42,
    metalness: hasArtwork ? 0.14 : variant.tier === 'elaborate' ? 0.34 : 0.2,
    side: THREE.DoubleSide,
  });
  const cylinderMat = new THREE.MeshStandardMaterial({
    color: 0x101318,
    roughness: 0.44,
    metalness: 0.18,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: variant.hubHex,
    roughness: variant.tier === 'elaborate' ? 0.24 : 0.42,
    metalness: variant.tier === 'elaborate' ? 0.66 : 0.16,
  });
  const lineRollMat = new THREE.MeshStandardMaterial({
    color: variant.lineHex,
    roughness: 0.78,
    metalness: 0.02,
  });
  disposables.push(wheelMat, wheelSideMat, cupMat, cylinderMat, hubMat, lineRollMat);

  // 1. Rear Flared Cup (LatheGeometry around +X)
  const cupProfile = [
    new THREE.Vector2(0.019, -0.028),
    new THREE.Vector2(0.088, -0.036),
    new THREE.Vector2(0.091, -0.031),
    new THREE.Vector2(0.077, -0.022),
    new THREE.Vector2(0.073, 0.015),
    new THREE.Vector2(0.079, 0.024),
    new THREE.Vector2(0.072, 0.024),
    new THREE.Vector2(0.068, -0.018),
    new THREE.Vector2(0.020, -0.022),
  ];
  const cupGeo = new THREE.LatheGeometry(cupProfile, 26);
  cupGeo.rotateZ(-Math.PI / 2);
  const cupMesh = new THREE.Mesh(cupGeo, cupMat);
  group.add(cupMesh);
  disposables.push(cupGeo);

  // 2. Central Bearing Cylinder ("manopla" gripped by left hand)
  const manoplaLocalCenter = new THREE.Vector3(-0.064, 0.0, 0.0);
  const cylGeo = new THREE.CylinderGeometry(0.0175, 0.0175, 0.104, 16);
  cylGeo.rotateZ(-Math.PI / 2);
  const cylMesh = new THREE.Mesh(cylGeo, cylinderMat);
  cylMesh.position.set(-0.044, 0, 0);
  group.add(cylMesh);

  const capRingGeo = new THREE.TorusGeometry(0.0145, 0.0022, 6, 16);
  capRingGeo.rotateY(Math.PI / 2);
  const capRingMesh = new THREE.Mesh(capRingGeo, cylinderMat);
  capRingMesh.position.set(-0.096, 0, 0);
  group.add(capRingMesh);
  disposables.push(cylGeo, capRingGeo);

  // 3. Rotating Front Wheel + Wound Line Roll
  const spoolGroup = new THREE.Group();
  spoolGroup.position.set(0.024, 0, 0);
  group.add(spoolGroup);

  const lineRollGroup = new THREE.Group();
  spoolGroup.add(lineRollGroup);

  const coreGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.040, 20);
  coreGeo.rotateZ(-Math.PI / 2);
  const coreMesh = new THREE.Mesh(coreGeo, lineRollMat);
  coreMesh.position.x = -0.020;
  lineRollGroup.add(coreMesh);

  const ridgeGeo = new THREE.TorusGeometry(0.0465, 0.0018, 6, 18);
  ridgeGeo.rotateY(Math.PI / 2);
  [-0.032, -0.020, -0.008].forEach((rx) => {
    const rMesh = new THREE.Mesh(ridgeGeo, lineRollMat);
    rMesh.position.x = rx;
    lineRollGroup.add(rMesh);
  });

  // Distinct outer wound layer sleeves for tied voada lines (preserving each segment's color)
  const sleeveEntries: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; radius: number }> = [];
  for (let sIdx = 0; sIdx < 3; sIdx++) {
    const sleeveRadius = 0.0485 + sIdx * 0.0022;
    const sleeveWidth = 0.036 - sIdx * 0.005;
    const sleeveGeo = new THREE.CylinderGeometry(sleeveRadius, sleeveRadius, sleeveWidth, 20, 1, false);
    sleeveGeo.rotateZ(-Math.PI / 2);
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: variant.lineHex,
      roughness: 0.76,
      metalness: 0.03,
    });
    const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeveMesh.position.x = -0.020;
    sleeveMesh.visible = false;
    lineRollGroup.add(sleeveMesh);
    disposables.push(sleeveGeo, sleeveMat);
    sleeveEntries.push({ mesh: sleeveMesh, mat: sleeveMat, radius: sleeveRadius });
  }

  // Perforated Front Wheel Geometry based on variant.cutStyle
  const outerRadius = 0.086;
  const wheelShape = new THREE.Shape();
  wheelShape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);

  let crankAnchorX = 0.0535;
  let crankAnchorY = 0;
  if (variant.cutStyle === 'simple_3_cutout') {
    for (let i = 0; i < 3; i++) {
      const midAng = (i * Math.PI * 2) / 3;
      const spread = 0.56;
      const rIn = 0.030;
      const rOut = 0.072;
      const hole = new THREE.Path();
      const steps = 10;
      for (let s = 0; s <= steps; s++) {
        const a = midAng - spread + (2 * spread * s) / steps;
        const px = Math.cos(a) * rOut;
        const py = Math.sin(a) * rOut;
        if (s === 0) hole.moveTo(px, py);
        else hole.lineTo(px, py);
      }
      for (let s = steps; s >= 0; s--) {
        const a = midAng - spread * 0.72 + (2 * spread * 0.72 * s) / steps;
        hole.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      hole.closePath();
      wheelShape.holes.push(hole);
    }
  } else if (variant.cutStyle === 'radial_6_slot') {
    crankAnchorX = 0.054;
    for (let i = 0; i < 6; i++) {
      const midAng = (i * Math.PI * 2) / 6;
      const spread = 0.25;
      const rIn = 0.032;
      const rOut = 0.073;
      const hole = new THREE.Path();
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const a = midAng - spread + (2 * spread * s) / steps;
        const px = Math.cos(a) * rOut;
        const py = Math.sin(a) * rOut;
        if (s === 0) hole.moveTo(px, py);
        else hole.lineTo(px, py);
      }
      for (let s = steps; s >= 0; s--) {
        const a = midAng - spread * 0.68 + (2 * spread * 0.68 * s) / steps;
        hole.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      hole.closePath();
      wheelShape.holes.push(hole);
    }
  } else {
    const holeCount = variant.holeCount;
    const holeRingRadius = hasArtwork
      ? outerRadius * 0.706
      : holeCount >= 8
        ? 0.0575
        : holeCount === 6
          ? 0.055
          : 0.0535;
    const holeRadius = hasArtwork
      ? 0.0132
      : holeCount >= 8
        ? 0.0124
        : holeCount === 6
          ? 0.0148
          : 0.0168;
    const phaseOffset = hasArtwork || holeCount === 8 ? 0.5 : 0;
    crankAnchorX = Math.cos((phaseOffset * Math.PI * 2) / holeCount) * holeRingRadius;
    crankAnchorY = Math.sin((phaseOffset * Math.PI * 2) / holeCount) * holeRingRadius;

    for (let i = 0; i < holeCount; i++) {
      const ang = ((i + phaseOffset) * Math.PI * 2) / holeCount;
      const hx = Math.cos(ang) * holeRingRadius;
      const hy = Math.sin(ang) * holeRingRadius;
      const hole = new THREE.Path();
      hole.absarc(hx, hy, holeRadius, 0, Math.PI * 2, true);
      wheelShape.holes.push(hole);
    }
  }

  const wheelGeo = new THREE.ExtrudeGeometry(wheelShape, {
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.0016,
    bevelSegments: 2,
    curveSegments: 20,
  });
  wheelGeo.rotateY(Math.PI / 2);

  // Remap UVs to normalized [0..1] planar front-disc projection and isolate front cap from back/side walls
  const posAttr = wheelGeo.attributes.position;
  const uvAttr = wheelGeo.attributes.uv;
  if (posAttr && uvAttr) {
    const invDiameter = 1 / (outerRadius * 2);
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const u = 0.5 + (-z) * invDiameter;
      const v = 0.5 + y * invDiameter;
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;
  }

  if (hasArtwork && wheelGeo.groups.length >= 2) {
    const capGroup = wheelGeo.groups[0];
    const sideGroup = wheelGeo.groups[1];
    const halfCap = Math.floor(capGroup.count / 2);
    const firstTriAvgX =
      halfCap >= 3 && posAttr
        ? (posAttr.getX(capGroup.start) +
            posAttr.getX(capGroup.start + 1) +
            posAttr.getX(capGroup.start + 2)) /
          3
        : -0.001;
    wheelGeo.clearGroups();
    if (firstTriAvgX < 0.003) {
      // First half is rear face (-X), second half is front artwork face (+X)
      wheelGeo.addGroup(capGroup.start, halfCap, 1);
      wheelGeo.addGroup(capGroup.start + halfCap, capGroup.count - halfCap, 0);
    } else {
      wheelGeo.addGroup(capGroup.start, halfCap, 0);
      wheelGeo.addGroup(capGroup.start + halfCap, capGroup.count - halfCap, 1);
    }
    wheelGeo.addGroup(sideGroup.start, sideGroup.count, 1);
  }

  const wheelMesh = new THREE.Mesh(
    wheelGeo,
    hasArtwork ? [wheelMat, wheelSideMat] : wheelMat,
  );
  spoolGroup.add(wheelMesh);

  // Contrast anodized outer rim ring for procedural CNC models without custom full-face artwork
  const showRimTorus = variant.showRimTorus ?? (!hasArtwork && variant.rimAccentHex !== null);
  const showCenterHub = variant.showCenterHub ?? !hasArtwork;
  if (showRimTorus && variant.rimAccentHex !== null) {
    const rimMat = new THREE.MeshStandardMaterial({
      color: variant.rimAccentHex,
      roughness: 0.2,
      metalness: 0.78,
    });
    const rimGeo = new THREE.TorusGeometry(outerRadius - 0.001, 0.0038, 8, 28);
    rimGeo.rotateY(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.position.x = 0.0045;
    spoolGroup.add(rimMesh);

    if (showCenterHub) {
      const innerBevelGeo = new THREE.TorusGeometry(0.0235, 0.0022, 6, 20);
      innerBevelGeo.rotateY(Math.PI / 2);
      const innerBevelMesh = new THREE.Mesh(innerBevelGeo, rimMat);
      innerBevelMesh.position.x = 0.0075;
      spoolGroup.add(innerBevelMesh);
      disposables.push(innerBevelGeo);
    }
    disposables.push(rimMat, rimGeo);
  }

  // Central bearing hub cap (omitted on custom-artwork wheels so center illustrations stay 100% visible)
  if (showCenterHub) {
    const hubCapGeo = new THREE.CylinderGeometry(0.021, 0.022, 0.012, 18);
    hubCapGeo.rotateZ(-Math.PI / 2);
    const hubCapMesh = new THREE.Mesh(hubCapGeo, hubMat);
    hubCapMesh.position.x = 0.004;
    spoolGroup.add(hubCapMesh);
    disposables.push(hubCapGeo);
  }

  const crankHoleAnchor = new THREE.Object3D();
  crankHoleAnchor.position.set(0.004, crankAnchorY, -crankAnchorX);
  spoolGroup.add(crankHoleAnchor);

  disposables.push(coreGeo, ridgeGeo, wheelGeo);

  const spoolExitAnchor = new THREE.Object3D();
  spoolExitAnchor.position.set(0.004, 0.044, -0.010);
  group.add(spoolExitAnchor);

  const cupLipAnchor = new THREE.Object3D();
  cupLipAnchor.position.set(0.026, 0.085, -0.010);
  group.add(cupLipAnchor);

  const setWoundSegments = attachMultiLayerCoilsToLineRoll(
    lineRollGroup,
    0.046,
    lineRollMat,
    disposables,
  );

  const setWoundFillRatio = (fillRatio: number) => {
    const radialScale = woundFillToRadialScale(fillRatio);
    lineRollGroup.scale.set(1, radialScale, radialScale);
  };
  const setLineColor = (hex: number) => {
    lineRollMat.color.setHex(hex);
  };
  setWoundFillRatio(0.8);

  return {
    group,
    spoolGroup,
    lineRollGroup,
    cupLipAnchor,
    spoolExitAnchor,
    crankHoleAnchor,
    manoplaLocalCenter,
    variant,
    setWoundFillRatio,
    setLineColor,
    setWoundSegments,
    dispose: () => {},
  };
}
