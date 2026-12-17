import * as THREE from 'three';
import type { WoundSpoolLayer } from './recoveredLine';

export type CarretilhaCutStyle =
  | 'simple_3_cutout'
  | 'classic_5_hole'
  | 'sport_6_hole'
  | 'pro_8_hole'
  | 'radial_6_slot'
  | 'dual_16_12'
  | 'outer_16'
  | 'radial_16'
  | 'wood_12';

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
  wheelRadiusScale?: number;
  barrelWidthScale?: number;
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

// === 32 New Large Tournament & Illustrated Carretilhas (exclusively from reference sheets) ===
export const SHOP_NEW_CARRETILHA_VARIANTS: readonly BotCarretilhaVariant[] = [
  // Prancha A: 16 Carretilhas Geométricas / Torneio (Grande porte: 1.48x – 1.58x diâmetro)
  {
    id: 'carretilha-brasil-diagonal',
    label: 'Brasil Diagonal',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0x16a34a,
    cupHex: 0x2563eb,
    rimAccentHex: 0xfacc15,
    hubHex: 0xfacc15,
    lineHex: 0xf8fafc,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-brasil-diagonal.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-brasil-diagonal.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.48,
    barrelWidthScale: 1.34,
  },
  {
    id: 'carretilha-rubro-negro-listra',
    label: 'Rubro-Negro Listra',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0xdc2626,
    cupHex: 0xb91c1c,
    rimAccentHex: 0x18181b,
    hubHex: 0x18181b,
    lineHex: 0xf8fafc,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-rubro-negro-listra.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-rubro-negro-listra.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.48,
    barrelWidthScale: 1.34,
  },
  {
    id: 'carretilha-ciano-lima-tech',
    label: 'Ciano Lima Tech',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0x06b6d4,
    cupHex: 0x0e7490,
    rimAccentHex: 0x84cc16,
    hubHex: 0x0f172a,
    lineHex: 0xd9f99d,
    metalness: 0.16,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-ciano-lima-tech.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-ciano-lima-tech.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.50,
    barrelWidthScale: 1.35,
  },
  {
    id: 'carretilha-laranja-nautica',
    label: 'Laranja Náutica',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0xea580c,
    cupHex: 0x1e3a8a,
    rimAccentHex: 0xf97316,
    hubHex: 0x1e3a8a,
    lineHex: 0xf8fafc,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-laranja-nautica.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-laranja-nautica.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.48,
    barrelWidthScale: 1.34,
  },
  {
    id: 'carretilha-nogueira-turquesa',
    label: 'Nogueira Turquesa',
    tier: 'elaborate',
    cutStyle: 'outer_16',
    holeCount: 16,
    wheelHex: 0x7c4a2d,
    cupHex: 0x5c341d,
    rimAccentHex: 0x14b8a6,
    hubHex: 0x7c4a2d,
    lineHex: 0x99f6e4,
    metalness: 0.12,
    roughness: 0.38,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-nogueira-turquesa.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-nogueira-turquesa.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.52,
    barrelWidthScale: 1.36,
  },
  {
    id: 'carretilha-madeira-x-roxo',
    label: 'Madeira X-Roxo',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0x7c3aed,
    cupHex: 0x6b4423,
    rimAccentHex: 0xd946ef,
    hubHex: 0x6b4423,
    lineHex: 0xf5d0fe,
    metalness: 0.14,
    roughness: 0.36,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-madeira-x-roxo.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-madeira-x-roxo.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.50,
    barrelWidthScale: 1.35,
  },
  {
    id: 'carretilha-chevron-vulcao',
    label: 'Chevron Vulcão',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0xdc2626,
    cupHex: 0xb91c1c,
    rimAccentHex: 0xfacc15,
    hubHex: 0x18181b,
    lineHex: 0xfef08a,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-chevron-vulcao.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-chevron-vulcao.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.52,
    barrelWidthScale: 1.36,
  },
  {
    id: 'carretilha-madeira-losango-neon',
    label: 'Madeira Losango Neon',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0xec4899,
    cupHex: 0x784828,
    rimAccentHex: 0xf97316,
    hubHex: 0xf97316,
    lineHex: 0xfde047,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-madeira-losango-neon.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-madeira-losango-neon.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.52,
    barrelWidthScale: 1.36,
  },
  {
    id: 'carretilha-azul-oceano-degrade',
    label: 'Azul Oceano Degradê',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0x0284c7,
    cupHex: 0x1e40af,
    rimAccentHex: 0x7dd3fc,
    hubHex: 0x1e3a8a,
    lineHex: 0xe0f2fe,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-azul-oceano-degrade.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-azul-oceano-degrade.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.54,
    barrelWidthScale: 1.36,
  },
  {
    id: 'carretilha-mosaico-fogo',
    label: 'Mosaico Fogo',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0xea580c,
    cupHex: 0x991b1b,
    rimAccentHex: 0xfacc15,
    hubHex: 0x18181b,
    lineHex: 0xfdba74,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-mosaico-fogo.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-mosaico-fogo.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.54,
    barrelWidthScale: 1.37,
  },
  {
    id: 'carretilha-raios-esmeralda',
    label: 'Raios Esmeralda',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0x16a34a,
    cupHex: 0x14532d,
    rimAccentHex: 0xa3e635,
    hubHex: 0x0f172a,
    lineHex: 0xbef264,
    metalness: 0.16,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-raios-esmeralda.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-raios-esmeralda.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.55,
    barrelWidthScale: 1.38,
  },
  {
    id: 'carretilha-mandala-purpura',
    label: 'Mandala Púrpura',
    tier: 'elaborate',
    cutStyle: 'radial_16',
    holeCount: 16,
    wheelHex: 0x7e22ce,
    cupHex: 0x6b21a8,
    rimAccentHex: 0xfacc15,
    hubHex: 0x6b21a8,
    lineHex: 0xfef08a,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-mandala-purpura.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-mandala-purpura.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.56,
    barrelWidthScale: 1.38,
  },
  {
    id: 'carretilha-tricolor-bordo',
    label: 'Tricolor Bordô',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0x991b1b,
    cupHex: 0x1e3a8a,
    rimAccentHex: 0xd4af37,
    hubHex: 0xf8fafc,
    lineHex: 0xf8fafc,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-tricolor-bordo.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-tricolor-bordo.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.54,
    barrelWidthScale: 1.37,
  },
  {
    id: 'carretilha-zebra-rosa-optical',
    label: 'Zebra Rosa Optical',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0xdb2777,
    cupHex: 0x18181b,
    rimAccentHex: 0xf472b6,
    hubHex: 0x18181b,
    lineHex: 0xfbcfe8,
    metalness: 0.16,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-zebra-rosa-optical.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-zebra-rosa-optical.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.56,
    barrelWidthScale: 1.38,
  },
  {
    id: 'carretilha-mosaico-turquesa',
    label: 'Mosaico Turquesa',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0x0d9488,
    cupHex: 0x14b8a6,
    rimAccentHex: 0xfacc15,
    hubHex: 0x0f766e,
    lineHex: 0x99f6e4,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-mosaico-turquesa.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-mosaico-turquesa.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.56,
    barrelWidthScale: 1.39,
  },
  {
    id: 'carretilha-marchetaria-x',
    label: 'Marchetaria X',
    tier: 'elaborate',
    cutStyle: 'dual_16_12',
    holeCount: 16,
    wheelHex: 0x92400e,
    cupHex: 0x78350f,
    rimAccentHex: 0xe2e8f0,
    hubHex: 0x18181b,
    lineHex: 0xfef3c7,
    metalness: 0.12,
    roughness: 0.38,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-marchetaria-x.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-marchetaria-x.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.58,
    barrelWidthScale: 1.40,
  },

  // Prancha B: 16 Carretilhas Madeira Ilustradas Gigantes (1.64x – 1.76x diâmetro)
  {
    id: 'carretilha-coringa-classico-g',
    label: 'Coringa Clássico 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x16a34a,
    cupHex: 0xb68652,
    rimAccentHex: 0x7c3aed,
    hubHex: 0xf8fafc,
    lineHex: 0x4ade80,
    metalness: 0.12,
    roughness: 0.36,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-coringa-classico-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-coringa-classico-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.64,
    barrelWidthScale: 1.42,
  },
  {
    id: 'carretilha-palhaco-sinistro-g',
    label: 'Palhaço Sinistro 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x7f1d1d,
    cupHex: 0x5c2018,
    rimAccentHex: 0xdc2626,
    hubHex: 0xf8fafc,
    lineHex: 0xf87171,
    metalness: 0.12,
    roughness: 0.36,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-palhaco-sinistro-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-palhaco-sinistro-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.64,
    barrelWidthScale: 1.42,
  },
  {
    id: 'carretilha-bobo-corte-xadrez-g',
    label: 'Bobo da Corte Xadrez',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0xb91c1c,
    cupHex: 0x18181b,
    rimAccentHex: 0xf8fafc,
    hubHex: 0x18181b,
    lineHex: 0xfef2f2,
    metalness: 0.12,
    roughness: 0.36,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-bobo-corte-xadrez-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-bobo-corte-xadrez-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.66,
    barrelWidthScale: 1.43,
  },
  {
    id: 'carretilha-caveira-chamas-g',
    label: 'Caveira em Chamas 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0xf97316,
    cupHex: 0x7c2d12,
    rimAccentHex: 0xfacc15,
    hubHex: 0xfef3c7,
    lineHex: 0xfdba74,
    metalness: 0.12,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-caveira-chamas-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-caveira-chamas-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.66,
    barrelWidthScale: 1.44,
  },
  {
    id: 'carretilha-duende-toxico-g',
    label: 'Duende Tóxico 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x65a30d,
    cupHex: 0x3b0764,
    rimAccentHex: 0xa3e635,
    hubHex: 0x65a30d,
    lineHex: 0xd9f99d,
    metalness: 0.12,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-duende-toxico-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-duende-toxico-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.68,
    barrelWidthScale: 1.44,
  },
  {
    id: 'carretilha-olho-psicodelico-g',
    label: 'Olho Psicodélico 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0xd97706,
    cupHex: 0xb68652,
    rimAccentHex: 0x22d3ee,
    hubHex: 0x16a34a,
    lineHex: 0x67e8f9,
    metalness: 0.12,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-olho-psicodelico-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-olho-psicodelico-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.68,
    barrelWidthScale: 1.45,
  },
  {
    id: 'carretilha-tigre-selvagem-g',
    label: 'Tigre Selvagem 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0xf97316,
    cupHex: 0x9a3412,
    rimAccentHex: 0x18181b,
    hubHex: 0xfdba74,
    lineHex: 0xfef08a,
    metalness: 0.12,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-tigre-selvagem-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-tigre-selvagem-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.70,
    barrelWidthScale: 1.46,
  },
  {
    id: 'carretilha-oni-infernal-g',
    label: 'Oni Infernal 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0xb91c1c,
    cupHex: 0x7c2d12,
    rimAccentHex: 0xf97316,
    hubHex: 0xdc2626,
    lineHex: 0xfb923c,
    metalness: 0.12,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-oni-infernal-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-oni-infernal-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.70,
    barrelWidthScale: 1.46,
  },
  {
    id: 'carretilha-grafiteiro-pipa-g',
    label: 'Grafiteiro Pipa 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x0ea5e9,
    cupHex: 0x18181b,
    rimAccentHex: 0xfacc15,
    hubHex: 0xec4899,
    lineHex: 0x38bdf8,
    metalness: 0.14,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-grafiteiro-pipa-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-grafiteiro-pipa-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.72,
    barrelWidthScale: 1.47,
  },
  {
    id: 'carretilha-gato-risonho-g',
    label: 'Gato Risonho 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x7e22ce,
    cupHex: 0x4c1d95,
    rimAccentHex: 0xd946ef,
    hubHex: 0xc084fc,
    lineHex: 0xf0abfc,
    metalness: 0.12,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-gato-risonho-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-gato-risonho-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.72,
    barrelWidthScale: 1.47,
  },
  {
    id: 'carretilha-lobo-alfa-g',
    label: 'Lobo Alfa 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x0369a1,
    cupHex: 0x0f172a,
    rimAccentHex: 0x38bdf8,
    hubHex: 0x0ea5e9,
    lineHex: 0x7dd3fc,
    metalness: 0.14,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-lobo-alfa-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-lobo-alfa-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.74,
    barrelWidthScale: 1.48,
  },
  {
    id: 'carretilha-totem-tribal-g',
    label: 'Totem Tribal 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0xb45309,
    cupHex: 0x92400e,
    rimAccentHex: 0xdc2626,
    hubHex: 0xfde68a,
    lineHex: 0xfef08a,
    metalness: 0.12,
    roughness: 0.36,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-totem-tribal-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-totem-tribal-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.74,
    barrelWidthScale: 1.48,
  },
  {
    id: 'carretilha-cranio-ciborgue-g',
    label: 'Crânio Ciborgue 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x0891b2,
    cupHex: 0x0f172a,
    rimAccentHex: 0x22d3ee,
    hubHex: 0x94a3b8,
    lineHex: 0x67e8f9,
    metalness: 0.18,
    roughness: 0.30,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-cranio-ciborgue-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-cranio-ciborgue-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.75,
    barrelWidthScale: 1.49,
  },
  {
    id: 'carretilha-caveira-pirata-g',
    label: 'Caveira Pirata 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x78350f,
    cupHex: 0x5c341d,
    rimAccentHex: 0xeab308,
    hubHex: 0xf8fafc,
    lineHex: 0xfde047,
    metalness: 0.12,
    roughness: 0.36,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-caveira-pirata-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-caveira-pirata-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.75,
    barrelWidthScale: 1.50,
  },
  {
    id: 'carretilha-zumbi-radioativo-g',
    label: 'Zumbi Radioativo 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x65a30d,
    cupHex: 0x3f6212,
    rimAccentHex: 0xbef264,
    hubHex: 0x84cc16,
    lineHex: 0xd9f99d,
    metalness: 0.12,
    roughness: 0.34,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-zumbi-radioativo-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-zumbi-radioativo-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.76,
    barrelWidthScale: 1.51,
  },
  {
    id: 'carretilha-tubarao-oceano-g',
    label: 'Tubarão Oceano 12',
    tier: 'elaborate',
    cutStyle: 'wood_12',
    holeCount: 12,
    wheelHex: 0x0284c7,
    cupHex: 0x0369a1,
    rimAccentHex: 0xbae6fd,
    hubHex: 0x38bdf8,
    lineHex: 0xe0f2fe,
    metalness: 0.14,
    roughness: 0.32,
    artworkTextureUrl: '/assets/shop/carretilhas/textures/carretilha-tubarao-oceano-g.png',
    cupTextureUrl: '/assets/shop/carretilhas/textures/cup-tubarao-oceano-g.png',
    showCenterHub: false,
    showRimTorus: false,
    wheelRadiusScale: 1.76,
    barrelWidthScale: 1.52,
  },
];

export function pickBotCarretilhaVariant(rng: () => number = Math.random): BotCarretilhaVariant {
  const r = Math.max(0, Math.min(0.999999, rng()));
  const idx = Math.floor(r * BOT_CARRETILHA_VARIANTS.length);
  return BOT_CARRETILHA_VARIANTS[idx];
}

export function getBotCarretilhaVariantById(id?: string): BotCarretilhaVariant {
  if (id) {
    const found =
      BOT_CARRETILHA_VARIANTS.find((v) => v.id === id) ??
      SHOP_NEW_CARRETILHA_VARIANTS.find((v) => v.id === id);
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
  remainingStockMeters?: number;
  capacityMeters?: number;
}): number {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  if (
    params.remainingStockMeters !== undefined &&
    params.capacityMeters !== undefined &&
    params.capacityMeters > 0
  ) {
    const stockRatio = clamp01(params.remainingStockMeters / params.capacityMeters);
    const targetFill = stockRatio <= 0.0005 ? 0 : clamp01(0.01 + stockRatio * 0.99);
    if (params.isRetracting) {
      const startFill = clamp01(params.baseFillAtCut ?? 0.34);
      return clamp01(startFill + (targetFill - startFill) * clamp01(params.retractProgress));
    }
    return targetFill;
  }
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
  return 0.972 + t * 0.126;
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
  barrelLength = 0.078,
): (layers: ReadonlyArray<SpoolWoundLayerVisual>) => void {
  const MAX_OUTER = 3;
  const sleeves: Array<{
    group: THREE.Group;
    mat: THREE.MeshStandardMaterial;
  }> = [];

  const halfBarrel = barrelLength * 0.5;
  const coilSpan = barrelLength * 0.88;
  const ridgeSpan = coilSpan * 0.28;
  const innerWallR = Math.max(coreRadius - 0.0042, coreRadius * 0.94);

  const woundBump = getSharedWoundThreadBumpTexture();
  for (let i = 0; i < MAX_OUTER; i++) {
    const r = coreRadius + 0.0008 * (i + 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      ...(woundBump ? { bumpMap: woundBump, bumpScale: 0.0024 } : {}),
      roughness: 0.74,
      metalness: 0.02,
    });
    const sleeveProfile = [
      new THREE.Vector2(innerWallR, -coilSpan * 0.5),
      new THREE.Vector2(r, -coilSpan * 0.5),
      new THREE.Vector2(r, coilSpan * 0.5),
      new THREE.Vector2(innerWallR, coilSpan * 0.5),
      new THREE.Vector2(innerWallR, -coilSpan * 0.5),
    ];
    const sleeveGeo = new THREE.LatheGeometry(sleeveProfile, 24);
    sleeveGeo.rotateZ(-Math.PI / 2);
    const sleeveMesh = new THREE.Mesh(sleeveGeo, mat);

    const ridgeGeo = new THREE.TorusGeometry(r + 0.0003, 0.0012, 6, 22);
    ridgeGeo.rotateY(Math.PI / 2);
    const rLeft = new THREE.Mesh(ridgeGeo, mat);
    rLeft.position.x = -ridgeSpan;
    const rMid = new THREE.Mesh(ridgeGeo, mat);
    rMid.position.x = 0.0;
    const rRight = new THREE.Mesh(ridgeGeo, mat);
    rRight.position.x = ridgeSpan;

    const g = new THREE.Group();
    g.position.x = -halfBarrel;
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

const WOOD_TEXTURE_URL = '/assets/shop/carretilhas/textures/cup-wood.png';

let sharedWoundThreadBumpTex: THREE.DataTexture | null = null;
let sharedWoodGrainBumpTex: THREE.DataTexture | null = null;

/**
 * Generates a tileable procedural bump texture representing fine tightly-wound kite thread coils.
 */
export function getSharedWoundThreadBumpTexture(): THREE.DataTexture {
  if (sharedWoundThreadBumpTex) return sharedWoundThreadBumpTex;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Parallel wrapped thread ridges + subtle cross-winding herringbone
      const groove = Math.sin(v * Math.PI * 2 * 18.0 + Math.sin(u * Math.PI * 2 * 2.0) * 0.65);
      const cross = Math.cos((v * 18.0 + u * 2.0) * Math.PI * 2) * 0.25;
      const micro = Math.sin(u * 96.0 + v * 48.0) * 0.10;
      const val = Math.max(0, Math.min(255, Math.round(128 + (groove * 0.68 + cross + micro) * 78)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 4);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  sharedWoundThreadBumpTex = tex;
  return tex;
}

/**
 * Generates a tileable subtle wood grain bump texture for turned handles, beams, and wooden flanges.
 */
export function getSharedWoodGrainBumpTexture(): THREE.DataTexture {
  if (sharedWoodGrainBumpTex) return sharedWoodGrainBumpTex;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ring = Math.sin(u * Math.PI * 2 * 7.0 + Math.sin(v * Math.PI * 2 * 2.0) * 1.3);
      const pore = Math.cos(u * Math.PI * 2 * 23.0 + v * Math.PI * 2 * 4.0) * 0.35;
      const val = Math.max(0, Math.min(255, Math.round(128 + (ring * 0.65 + pore) * 52)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  sharedWoodGrainBumpTex = tex;
  return tex;
}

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
 * Splits an ExtrudeGeometry (rotated so extrusion runs along +X) so that ONLY
 * the outer +X front face receives materialIndex 0 (front artwork/color), while
 * the back face, outer rim, bevels, and inner hole walls receive materialIndex 1 (natural wood).
 */
function assignFrontOnlyMaterialGroups(
  geo: THREE.BufferGeometry,
  frontThresholdX: number,
): void {
  const posAttr = geo.attributes.position;
  if (!posAttr) return;
  const triCount = Math.floor(posAttr.count / 3);
  if (triCount <= 0) return;

  geo.clearGroups();
  let runStart = 0;
  let currentMatIdx = -1;

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const x0 = posAttr.getX(i0);
    const y0 = posAttr.getY(i0);
    const z0 = posAttr.getZ(i0);
    const x1 = posAttr.getX(i0 + 1);
    const y1 = posAttr.getY(i0 + 1);
    const z1 = posAttr.getZ(i0 + 1);
    const x2 = posAttr.getX(i0 + 2);
    const y2 = posAttr.getY(i0 + 2);
    const z2 = posAttr.getZ(i0 + 2);

    const ux = x1 - x0;
    const uy = y1 - y0;
    const uz = z1 - z0;
    const vx = x2 - x0;
    const vy = y2 - y0;
    const vz = z2 - z0;

    // Triangle face normal X component
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const avgX = (x0 + x1 + x2) / 3;

    const isFrontCap = nx / len > 0.985 && avgX >= frontThresholdX;
    const matIdx = isFrontCap ? 0 : 1;

    if (currentMatIdx === -1) {
      currentMatIdx = matIdx;
      runStart = i0;
    } else if (matIdx !== currentMatIdx) {
      geo.addGroup(runStart, i0 - runStart, currentMatIdx);
      currentMatIdx = matIdx;
      runStart = i0;
    }
  }

  if (currentMatIdx !== -1 && posAttr.count > runStart) {
    geo.addGroup(runStart, posAttr.count - runStart, currentMatIdx);
  }
}

/**
 * Builds a realistic wooden Brazilian two-flange carretilha:
 * - Front perforated circular disc with custom artwork/color strictly on its +X front face
 * - Natural wood/MDF on the back face, edges, central winding drum, rear perforated flange, and rear grip peg
 * - Open central cylinder channel between both circular flanges where kite line coils visibly
 * - Left hand grips the stationary rear wooden central cylinder (manopla)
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
  const woodMap = createCarretilhaCanvasTexture(
    WOOD_TEXTURE_URL,
    0xb88954,
    256,
    2,
    disposables,
    onTextureUpdate,
  );

  const woodBump = getSharedWoodGrainBumpTexture();
  const threadBump = getSharedWoundThreadBumpTexture();

  // Material 0: Front circular artwork/finish ONLY (never spread onto drum, back, or edges)
  const wheelMat = new THREE.MeshStandardMaterial({
    color: wheelMap ? 0xffffff : variant.wheelHex,
    map: wheelMap ?? null,
    roughness: hasArtwork ? Math.max(0.28, variant.roughness) : variant.roughness,
    metalness: hasArtwork ? Math.min(0.22, variant.metalness) : variant.metalness,
  });

  // Material 1 & structure: Natural warm MDF/wood for back face, hollow drum, rear flange ring & handle peg
  const woodMat = new THREE.MeshStandardMaterial({
    color: woodMap ? 0xf6e6d0 : 0xb88954,
    map: woodMap ?? null,
    bumpMap: woodBump,
    bumpScale: 0.0014,
    roughness: 0.62,
    metalness: 0.04,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x24180f,
    bumpMap: woodBump,
    bumpScale: 0.0012,
    roughness: 0.76,
    metalness: 0.02,
  });
  const woodHandleMat = new THREE.MeshStandardMaterial({
    color: woodMap ? 0xc89258 : 0xa57544,
    map: woodMap ?? null,
    bumpMap: woodBump,
    bumpScale: 0.0018,
    roughness: 0.64,
    metalness: 0.03,
  });
  const bearingMat = new THREE.MeshStandardMaterial({
    color: 0x1b2028,
    roughness: 0.30,
    metalness: 0.62,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: variant.hubHex,
    roughness: variant.tier === 'elaborate' ? 0.22 : 0.40,
    metalness: variant.tier === 'elaborate' ? 0.72 : 0.18,
  });
  const lineRollMat = new THREE.MeshStandardMaterial({
    color: variant.lineHex,
    bumpMap: threadBump,
    bumpScale: 0.0024,
    roughness: 0.74,
    metalness: 0.02,
  });
  disposables.push(wheelMat, woodMat, darkWoodMat, woodHandleMat, bearingMat, hubMat, lineRollMat);

  const wScale = variant.wheelRadiusScale ?? 1.0;
  const bScale = variant.barrelWidthScale ?? 1.0;
  const barrelLength = 0.078 * bScale;
  const halfBarrel = barrelLength * 0.5;
  const outerRadius = 0.086 * wScale;
  const rearOuterRadius = outerRadius * 0.985;
  const drumInnerRadius = 0.0650 * wScale;
  const drumOuterRadius = 0.0695 * wScale;
  const lineInnerRadius = 0.0666 * wScale;
  const lineBaseRadius = 0.0710 * wScale;
  const wheelDepth = 0.0074 * (1 + (wScale - 1) * 0.35);
  const bevelThickness = 0.0018;
  const rearPlateThickness = 0.0068 * (1 + (wScale - 1) * 0.3);
  const rearBevel = 0.0014;

  // 1. Stationary Recessed Internal Wooden Grip Peg ("pegador embutido") anchored at the inner (-X) center of front disc
  const frontInnerFaceX = halfBarrel - bevelThickness;
  const rearOuterEdgeX = -halfBarrel - rearPlateThickness - rearBevel;
  const pegStart = frontInnerFaceX - 0.001;
  const pegOuterEnd = Math.max(-halfBarrel + 0.002, rearOuterEdgeX + 0.009);
  const manoplaLocalCenter = new THREE.Vector3((pegStart - 0.006 + pegOuterEnd) * 0.5, 0.0, 0.0);

  // Turned wooden cylindrical grip recessed completely inside the hollow drum (never protruding past rear rim)
  const toHandleY = (xVal: number) => pegStart - xVal;
  const pegSpan = Math.max(0.032, pegStart - pegOuterEnd);
  const handleProfile = [
    new THREE.Vector2(0.0, toHandleY(pegStart)),
    new THREE.Vector2(0.0175, toHandleY(pegStart)),
    new THREE.Vector2(0.0206, toHandleY(pegStart - pegSpan * 0.14)),
    new THREE.Vector2(0.0218, toHandleY(pegStart - pegSpan * 0.48)),
    new THREE.Vector2(0.0216, toHandleY(pegStart - pegSpan * 0.84)),
    new THREE.Vector2(0.0196, toHandleY(pegOuterEnd + 0.0035)),
    new THREE.Vector2(0.0145, toHandleY(pegOuterEnd + 0.0008)),
    new THREE.Vector2(0.0, toHandleY(pegOuterEnd)),
  ];
  const cylGeo = new THREE.LatheGeometry(handleProfile, 24);
  cylGeo.rotateZ(Math.PI / 2);
  const cylMesh = new THREE.Mesh(cylGeo, woodHandleMat);
  cylMesh.position.set(pegStart, 0, 0);
  group.add(cylMesh);

  // Inner wooden mounting boss + compact ball-bearing collar fixed against inner center of front disc (between holes)
  const innerHubRadius = Math.min(0.0285, 0.0265 * wScale);
  const innerHubGeo = new THREE.CylinderGeometry(innerHubRadius * 0.92, innerHubRadius, 0.0085, 22);
  innerHubGeo.rotateZ(-Math.PI / 2);
  const innerHubMesh = new THREE.Mesh(innerHubGeo, woodMat);
  innerHubMesh.position.set(pegStart - 0.004, 0, 0);
  group.add(innerHubMesh);

  const bearingOuterGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.0055, 20);
  bearingOuterGeo.rotateZ(-Math.PI / 2);
  const bearingOuterMesh = new THREE.Mesh(bearingOuterGeo, bearingMat);
  bearingOuterMesh.position.set(pegStart - 0.0095, 0, 0);
  group.add(bearingOuterMesh);

  const bearingRingGeo = new THREE.TorusGeometry(0.021, 0.0018, 8, 22);
  bearingRingGeo.rotateY(Math.PI / 2);
  const bearingRingMesh = new THREE.Mesh(bearingRingGeo, bearingMat);
  bearingRingMesh.position.set(pegStart - 0.0115, 0, 0);
  group.add(bearingRingMesh);

  const pegCapGeo = new THREE.TorusGeometry(0.016, 0.0020, 8, 18);
  pegCapGeo.rotateY(Math.PI / 2);
  const pegCapMesh = new THREE.Mesh(pegCapGeo, woodHandleMat);
  pegCapMesh.position.set(pegOuterEnd + 0.0022, 0, 0);
  group.add(pegCapMesh);

  const pegPinGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 0.003, 14);
  pegPinGeo.rotateZ(-Math.PI / 2);
  const pegPinMesh = new THREE.Mesh(pegPinGeo, bearingMat);
  pegPinMesh.position.set(pegOuterEnd - 0.0002, 0, 0);
  group.add(pegPinMesh);
  disposables.push(cylGeo, innerHubGeo, bearingOuterGeo, bearingRingGeo, pegCapGeo, pegPinGeo);

  // 2. Rotating Front Wheel + Wide Hollow Wooden Drum + Open Rear Wooden Flange Ring + Wound Line Roll
  const spoolGroup = new THREE.Group();
  spoolGroup.position.set(halfBarrel, 0, 0);
  group.add(spoolGroup);

  const lineRollGroup = new THREE.Group();
  spoolGroup.add(lineRollGroup);

  // Hollow wound kite line bands wrapped directly on top of the outer wooden drum (no solid cap closing the interior)
  const coilWidth = barrelLength * 0.86;
  const lineWallProfile = [
    new THREE.Vector2(lineInnerRadius, -coilWidth * 0.5),
    new THREE.Vector2(lineBaseRadius, -coilWidth * 0.5),
    new THREE.Vector2(lineBaseRadius, coilWidth * 0.5),
    new THREE.Vector2(lineInnerRadius, coilWidth * 0.5),
    new THREE.Vector2(lineInnerRadius, -coilWidth * 0.5),
  ];
  const coreLineGeo = new THREE.LatheGeometry(lineWallProfile, 32);
  coreLineGeo.rotateZ(-Math.PI / 2);

  const baseLineMesh = new THREE.Mesh(coreLineGeo, lineRollMat);
  baseLineMesh.position.x = -halfBarrel;
  const midLineMesh = new THREE.Mesh(coreLineGeo, lineRollMat);
  midLineMesh.position.x = -halfBarrel;
  midLineMesh.visible = false;
  const coreLineMesh = new THREE.Mesh(coreLineGeo, lineRollMat);
  coreLineMesh.position.x = -halfBarrel;
  lineRollGroup.add(baseLineMesh, midLineMesh, coreLineMesh);

  const ridgeGeo = new THREE.TorusGeometry(lineBaseRadius + 0.0003, 0.0012, 6, 28);
  ridgeGeo.rotateY(Math.PI / 2);
  [-0.32 * coilWidth, -0.11 * coilWidth, 0.11 * coilWidth, 0.32 * coilWidth].forEach((offsetX) => {
    const rMesh = new THREE.Mesh(ridgeGeo, lineRollMat);
    rMesh.position.x = -halfBarrel + offsetX;
    lineRollGroup.add(rMesh);
  });

  // Perforated Front Wheel Geometry based on variant.cutStyle
  const wheelShape = new THREE.Shape();
  wheelShape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);

  if (variant.cutStyle === 'simple_3_cutout') {
    for (let i = 0; i < 3; i++) {
      const midAng = (i * Math.PI * 2) / 3;
      const spread = 0.56;
      const rIn = 0.030 * wScale;
      const rOut = 0.072 * wScale;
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
    for (let i = 0; i < 6; i++) {
      const midAng = (i * Math.PI * 2) / 6;
      const spread = 0.25;
      const rIn = 0.032 * wScale;
      const rOut = 0.073 * wScale;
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
  } else if (variant.cutStyle === 'dual_16_12' || variant.cutStyle === 'outer_16') {
    const outerRingRadius = outerRadius * 0.755;
    const outerHoleRadius = outerRadius * 0.092;
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI * 2) / 16;
      const hole = new THREE.Path();
      hole.absarc(
        Math.cos(ang) * outerRingRadius,
        Math.sin(ang) * outerRingRadius,
        outerHoleRadius,
        0,
        Math.PI * 2,
        true,
      );
      wheelShape.holes.push(hole);
    }
    if (variant.cutStyle === 'dual_16_12') {
      const innerRingRadius = outerRadius * 0.49;
      const innerHoleRadius = outerRadius * 0.07;
      for (let i = 0; i < 12; i++) {
        const ang = (i * Math.PI * 2) / 12;
        const hole = new THREE.Path();
        hole.absarc(
          Math.cos(ang) * innerRingRadius,
          Math.sin(ang) * innerRingRadius,
          innerHoleRadius,
          0,
          Math.PI * 2,
          true,
        );
        wheelShape.holes.push(hole);
      }
    }
  } else if (variant.cutStyle === 'radial_16') {
    const slotMidRadius = outerRadius * 0.74;
    const rIn = outerRadius * 0.61;
    const rOut = outerRadius * 0.87;
    const spread = 0.115;
    for (let i = 0; i < 16; i++) {
      const midAng = (i * Math.PI * 2) / 16;
      const slot = new THREE.Path();
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const a = midAng - spread + (2 * spread * s) / steps;
        const px = Math.cos(a) * rOut;
        const py = Math.sin(a) * rOut;
        if (s === 0) slot.moveTo(px, py);
        else slot.lineTo(px, py);
      }
      for (let s = steps; s >= 0; s--) {
        const a = midAng - spread * 0.76 + (2 * spread * 0.76 * s) / steps;
        slot.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      slot.closePath();
      wheelShape.holes.push(slot);
    }
    const innerRingRadius = outerRadius * 0.505;
    const innerHoleRadius = outerRadius * 0.064;
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI * 2) / 16;
      const hole = new THREE.Path();
      hole.absarc(
        Math.cos(ang) * innerRingRadius,
        Math.sin(ang) * innerRingRadius,
        innerHoleRadius,
        0,
        Math.PI * 2,
        true,
      );
      wheelShape.holes.push(hole);
    }
  } else if (variant.cutStyle === 'wood_12') {
    const ringRadius = outerRadius * 0.745;
    const holeRadius = outerRadius * 0.096;
    for (let i = 0; i < 12; i++) {
      const ang = (i * Math.PI * 2) / 12;
      const hole = new THREE.Path();
      hole.absarc(
        Math.cos(ang) * ringRadius,
        Math.sin(ang) * ringRadius,
        holeRadius,
        0,
        Math.PI * 2,
        true,
      );
      wheelShape.holes.push(hole);
    }
  } else {
    const holeCount = variant.holeCount;
    const holeRingRadius = hasArtwork
      ? outerRadius * 0.706
      : holeCount >= 8
        ? 0.0575 * wScale
        : holeCount === 6
          ? 0.055 * wScale
          : 0.0535 * wScale;
    const holeRadius =
      (hasArtwork
        ? 0.0132
        : holeCount >= 8
          ? 0.0124
          : holeCount === 6
            ? 0.0148
            : 0.0168) * wScale;
    const phaseOffset = hasArtwork || holeCount === 8 ? 0.5 : 0;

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
    depth: wheelDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize: 0.0015,
    bevelSegments: 3,
    curveSegments: 24,
  });
  wheelGeo.rotateY(Math.PI / 2);

  // Remap UVs to normalized [0..1] planar front-disc projection and strictly isolate +X front cap vs wood back/sides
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

  assignFrontOnlyMaterialGroups(wheelGeo, wheelDepth + bevelThickness * 0.95);

  const wheelMesh = new THREE.Mesh(wheelGeo, [wheelMat, woodMat]);
  spoolGroup.add(wheelMesh);

  // Wide Hollow Wooden Drum connecting front disc and rear wooden ring (child 0 = woodenDrumMesh)
  const drumProfile = [
    new THREE.Vector2(drumInnerRadius, -halfBarrel),
    new THREE.Vector2(drumOuterRadius, -halfBarrel),
    new THREE.Vector2(drumOuterRadius, halfBarrel),
    new THREE.Vector2(drumInnerRadius, halfBarrel),
    new THREE.Vector2(drumInnerRadius, -halfBarrel),
  ];
  const woodenDrumGeo = new THREE.LatheGeometry(drumProfile, 36);
  woodenDrumGeo.rotateZ(-Math.PI / 2);
  const woodenDrumMesh = new THREE.Mesh(woodenDrumGeo, woodMat);
  woodenDrumMesh.name = 'carretilha_hollow_drum';
  woodenDrumMesh.position.x = -halfBarrel;
  wheelMesh.add(woodenDrumMesh);

  // Turned outer channel shoulder collars hugging drumOuterRadius at both ends of the drum
  const innerShoulderGeo = new THREE.TorusGeometry(drumOuterRadius + 0.0010, 0.0016, 6, 32);
  innerShoulderGeo.rotateY(Math.PI / 2);
  const frontShoulderMesh = new THREE.Mesh(innerShoulderGeo, woodMat);
  frontShoulderMesh.position.x = -0.0018;
  const rearShoulderMesh = new THREE.Mesh(innerShoulderGeo, woodMat);
  rearShoulderMesh.position.x = -barrelLength + 0.0018;
  wheelMesh.add(frontShoulderMesh, rearShoulderMesh);

  // Open Hollow Rear Wooden Flange Ring (wide outer rim ring leaving interior completely open for hand entry)
  const rearShape = new THREE.Shape();
  rearShape.absarc(0, 0, rearOuterRadius, 0, Math.PI * 2, false);
  const rearCavityHole = new THREE.Path();
  rearCavityHole.absarc(0, 0, drumInnerRadius, 0, Math.PI * 2, true);
  rearShape.holes.push(rearCavityHole);

  const rearDiscGeo = new THREE.ExtrudeGeometry(rearShape, {
    depth: rearPlateThickness,
    bevelEnabled: true,
    bevelThickness: rearBevel,
    bevelSize: 0.0012,
    bevelSegments: 2,
    curveSegments: 36,
  });
  rearDiscGeo.rotateY(Math.PI / 2);
  const rearDiscMesh = new THREE.Mesh(rearDiscGeo, woodMat);
  rearDiscMesh.name = 'carretilha_rear_open_ring';
  rearDiscMesh.position.x = -barrelLength - rearPlateThickness;
  wheelMesh.add(rearDiscMesh);

  // Laser-cut dark wooden edge rings & 16 mortise tenon slots around rear ring (12" wooden reel detail)
  const rearOuterEdgeGeo = new THREE.TorusGeometry(rearOuterRadius, 0.0016, 6, 36);
  rearOuterEdgeGeo.rotateY(Math.PI / 2);
  const rearOuterEdgeMesh = new THREE.Mesh(rearOuterEdgeGeo, darkWoodMat);
  rearOuterEdgeMesh.position.x = -barrelLength - rearPlateThickness * 0.5;
  wheelMesh.add(rearOuterEdgeMesh);

  const rearInnerEdgeGeo = new THREE.TorusGeometry(drumInnerRadius + 0.0006, 0.0018, 6, 36);
  rearInnerEdgeGeo.rotateY(Math.PI / 2);
  const rearInnerEdgeMesh = new THREE.Mesh(rearInnerEdgeGeo, darkWoodMat);
  rearInnerEdgeMesh.position.x = -barrelLength - rearPlateThickness - 0.0004;
  wheelMesh.add(rearInnerEdgeMesh);

  const slotGeo = new THREE.BoxGeometry(0.0014, 0.0026 * wScale, 0.0052 * wScale);
  const slotRingR = (drumInnerRadius + rearOuterRadius) * 0.52;
  const slotX = -barrelLength - rearPlateThickness - rearBevel * 0.72;
  for (let i = 0; i < 16; i++) {
    const ang = (i * Math.PI * 2) / 16;
    const slotMesh = new THREE.Mesh(slotGeo, darkWoodMat);
    slotMesh.position.set(slotX, Math.sin(ang) * slotRingR, Math.cos(ang) * slotRingR);
    slotMesh.rotation.x = -ang;
    wheelMesh.add(slotMesh);
  }

  const crankAnchorX = -barrelLength - rearPlateThickness * 0.65;

  disposables.push(
    woodenDrumGeo,
    innerShoulderGeo,
    rearDiscGeo,
    rearOuterEdgeGeo,
    rearInnerEdgeGeo,
    slotGeo,
  );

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
    rimMesh.position.x = wheelDepth * 0.64;
    spoolGroup.add(rimMesh);

    if (showCenterHub) {
      const innerBevelGeo = new THREE.TorusGeometry(0.0235 * wScale, 0.0022, 6, 20);
      innerBevelGeo.rotateY(Math.PI / 2);
      const innerBevelMesh = new THREE.Mesh(innerBevelGeo, rimMat);
      innerBevelMesh.position.x = wheelDepth + 0.0005;
      spoolGroup.add(innerBevelMesh);
      disposables.push(innerBevelGeo);
    }
    disposables.push(rimMat, rimGeo);
  }

  // Central bearing hub cap (omitted on custom-artwork wheels so center illustrations stay 100% visible)
  if (showCenterHub) {
    const hubCapGeo = new THREE.CylinderGeometry(0.021 * wScale, 0.022 * wScale, 0.011, 18);
    hubCapGeo.rotateZ(-Math.PI / 2);
    const hubCapMesh = new THREE.Mesh(hubCapGeo, hubMat);
    hubCapMesh.position.x = wheelDepth * 0.58;
    spoolGroup.add(hubCapMesh);
    disposables.push(hubCapGeo);
  }

  // Crank contact anchor on the front perforated wheel face (+X, clear of wound line drum)
  let crankHoleRadius = 0.0535 * wScale;
  let crankHoleAng = 0;
  if (variant.cutStyle === 'simple_3_cutout' || variant.cutStyle === 'radial_6_slot') {
    crankHoleRadius = 0.055 * wScale;
  } else if (variant.cutStyle === 'dual_16_12' || variant.cutStyle === 'outer_16') {
    crankHoleRadius = outerRadius * 0.755;
  } else if (variant.cutStyle === 'radial_16') {
    crankHoleRadius = outerRadius * 0.74;
  } else if (variant.cutStyle === 'wood_12') {
    crankHoleRadius = outerRadius * 0.745;
  } else {
    const hc = variant.holeCount;
    const phaseOff = hasArtwork || hc === 8 ? 0.5 : 0;
    crankHoleAng = (phaseOff * Math.PI * 2) / hc;
    crankHoleRadius = hasArtwork
      ? outerRadius * 0.706
      : hc >= 8
        ? 0.0575 * wScale
        : hc === 6
          ? 0.055 * wScale
          : 0.0535 * wScale;
  }
  const crankHoleAnchor = new THREE.Object3D();
  crankHoleAnchor.position.set(
    wheelDepth + bevelThickness * 0.4,
    Math.sin(crankHoleAng) * crankHoleRadius,
    -Math.cos(crankHoleAng) * crankHoleRadius,
  );
  spoolGroup.add(crankHoleAnchor);
  void crankAnchorX;

  disposables.push(coreLineGeo, ridgeGeo, wheelGeo);

  // Anchors for the SINGLE continuous physical line:
  // Leaves directly from the wound cylinder surface between the two flanges -> glides over top front disc rim
  const spoolExitAnchor = new THREE.Object3D();
  spoolExitAnchor.position.set(0.0, lineBaseRadius * 1.15, -lineBaseRadius * 0.28);
  group.add(spoolExitAnchor);

  const cupLipAnchor = new THREE.Object3D();
  cupLipAnchor.position.set(
    halfBarrel + wheelDepth * 0.55,
    outerRadius + 0.002,
    -0.012 * wScale,
  );
  group.add(cupLipAnchor);

  const setWoundSegments = attachMultiLayerCoilsToLineRoll(
    lineRollGroup,
    lineBaseRadius,
    lineRollMat,
    disposables,
    barrelLength,
  );

  const setWoundFillRatio = (fillRatio: number) => {
    const clampedFill = Math.max(0, Math.min(1, fillRatio));
    const radialScale = woundFillToRadialScale(clampedFill);
    lineRollGroup.scale.set(1, radialScale, radialScale);
    const invScale = 1 / radialScale;
    const minSleeveScale = (drumOuterRadius + 0.0005) / lineBaseRadius;
    baseLineMesh.scale.set(1, minSleeveScale * invScale, minSleeveScale * invScale);
    if (radialScale > 1.03) {
      midLineMesh.visible = true;
      const midScale = (1.0 + (radialScale - 1.0) * 0.48) * invScale;
      midLineMesh.scale.set(1, midScale, midScale);
    } else {
      midLineMesh.visible = false;
    }
    const currentLineR = lineBaseRadius * radialScale;
    spoolExitAnchor.position.set(0.0, currentLineR * 0.96, -currentLineR * 0.28);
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
