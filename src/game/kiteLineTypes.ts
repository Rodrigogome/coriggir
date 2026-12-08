export interface LineTypeSpec {
  id: string;
  name: string;
  typeName: string;
  colorName: string;
  cutPower: number; // Cutting power during cruzo (higher = cuts opponent faster)
  durability: number; // Resistance against being cut (higher = takes longer to sever)
  frictionGrip: number; // Line-on-line bite / snag friction in cruzo
  colorHex: number;
  price: number;
  maxLineMeters: number;
  resistanceStars: number;
  description: string;
  imageUrl: string;
}

/**
 * 15 Real Linhas from the uploaded product sheets (7 sports spools + 8 pro cans).
 * All generic placeholder lines have been completely removed from the store catalog.
 */
export const LINE_TYPE_CATALOG: Record<string, LineTypeSpec> = {
  'linha-krypton-x': {
    id: 'linha-krypton-x',
    name: 'Linha Krypton X',
    typeName: 'Esportiva 500m',
    colorName: 'Verde Esmeralda',
    cutPower: 1.0,
    durability: 1.05,
    frictionGrip: 1.0,
    colorHex: 0x059669,
    price: 15,
    maxLineMeters: 500,
    resistanceStars: 3,
    description: 'Carretel esportivo de 500m com ótimo equilíbrio para subir e cruzar.',
    imageUrl: '/assets/shop/linhas/linha-krypton-x.png',
  },
  'linha-blazor': {
    id: 'linha-blazor',
    name: 'Linha Blazor',
    typeName: 'Trançada 600m',
    colorName: 'Rosa Magenta',
    cutPower: 1.12,
    durability: 1.12,
    frictionGrip: 1.06,
    colorHex: 0xdb2777,
    price: 18,
    maxLineMeters: 600,
    resistanceStars: 3,
    description: 'Carretel de 600m em rosa vibrante com resposta rápida no desbique.',
    imageUrl: '/assets/shop/linhas/linha-blazor.png',
  },
  'linha-furyon': {
    id: 'linha-furyon',
    name: 'Linha Furyon',
    typeName: 'Nylon Turbo 700m',
    colorName: 'Roxo Violeta',
    cutPower: 1.24,
    durability: 1.2,
    frictionGrip: 1.12,
    colorHex: 0x7c3aed,
    price: 22,
    maxLineMeters: 700,
    resistanceStars: 3,
    description: 'Carretel roxo de 700m com alta aderência para disputas em média altitude.',
    imageUrl: '/assets/shop/linhas/linha-furyon.png',
  },
  'linha-zorvex': {
    id: 'linha-zorvex',
    name: 'Linha Zorvex',
    typeName: 'Nylon CNC 800m',
    colorName: 'Azul Cobalto',
    cutPower: 1.38,
    durability: 1.32,
    frictionGrip: 1.2,
    colorHex: 0x1d4ed8,
    price: 26,
    maxLineMeters: 800,
    resistanceStars: 4,
    description: '800m de linha azul reforçada para puxões firmes e controle preciso.',
    imageUrl: '/assets/shop/linhas/linha-zorvex.png',
  },
  'linha-omega-z': {
    id: 'linha-omega-z',
    name: 'Linha Omega Z',
    typeName: 'Cerol Pro 900m',
    colorName: 'Amarelo Ouro',
    cutPower: 1.52,
    durability: 1.42,
    frictionGrip: 1.28,
    colorHex: 0xeab308,
    price: 30,
    maxLineMeters: 900,
    resistanceStars: 4,
    description: '900m dourados de alto contraste no céu com corte ágil no cruzo.',
    imageUrl: '/assets/shop/linhas/linha-omega-z.png',
  },
  'linha-drako-z': {
    id: 'linha-drako-z',
    name: 'Linha Drako Z',
    typeName: 'Chilena Pro 1000m',
    colorName: 'Vermelho Carmim',
    cutPower: 1.66,
    durability: 1.52,
    frictionGrip: 1.36,
    colorHex: 0xb91c1c,
    price: 34,
    maxLineMeters: 1000,
    resistanceStars: 4,
    description: '1000m em carretel de ataque com mordida forte nos cruzamentos aéreos.',
    imageUrl: '/assets/shop/linhas/linha-drako-z.png',
  },
  'linha-cyberfio': {
    id: 'linha-cyberfio',
    name: 'Linha Cyberfio',
    typeName: 'Chilena Neon 1000m',
    colorName: 'Laranja Neon',
    cutPower: 1.72,
    durability: 1.58,
    frictionGrip: 1.4,
    colorHex: 0xf97316,
    price: 36,
    maxLineMeters: 1000,
    resistanceStars: 4,
    description: '1000m laranja fluorescente com alta resistência à tração contínua.',
    imageUrl: '/assets/shop/linhas/linha-cyberfio.png',
  },
  'linha-viper-pro': {
    id: 'linha-viper-pro',
    name: 'Linha Viper Pro',
    typeName: 'Lata Combate 2000m',
    colorName: 'Azul Royal',
    cutPower: 1.82,
    durability: 1.66,
    frictionGrip: 1.44,
    colorHex: 0x2563eb,
    price: 45,
    maxLineMeters: 2000,
    resistanceStars: 4,
    description: 'Lata pesada de 2000m azul royal preparada para longas batalhas.',
    imageUrl: '/assets/shop/linhas/linha-viper-pro.png',
  },
  'linha-nexus-line': {
    id: 'linha-nexus-line',
    name: 'Linha Nexus Line',
    typeName: 'Lata Combate 2000m',
    colorName: 'Verde Esmeralda',
    cutPower: 1.86,
    durability: 1.7,
    frictionGrip: 1.46,
    colorHex: 0x16a34a,
    price: 48,
    maxLineMeters: 2000,
    resistanceStars: 4,
    description: 'Lata de 2000m verde com fio calibrado para segurar rajadas fortes.',
    imageUrl: '/assets/shop/linhas/linha-nexus-line.png',
  },
  'linha-shadowx': {
    id: 'linha-shadowx',
    name: 'Linha ShadowX',
    typeName: 'Lata Combate 2000m',
    colorName: 'Ouro Solar',
    cutPower: 1.9,
    durability: 1.74,
    frictionGrip: 1.48,
    colorHex: 0xfacc15,
    price: 50,
    maxLineMeters: 2000,
    resistanceStars: 4,
    description: 'Lata dourada de 2000m com alta velocidade de serra no puxão.',
    imageUrl: '/assets/shop/linhas/linha-shadowx.png',
  },
  'linha-vortexia': {
    id: 'linha-vortexia',
    name: 'Linha Vortexia',
    typeName: 'Lata Master 2500m',
    colorName: 'Roxo Escuro',
    cutPower: 2.02,
    durability: 1.84,
    frictionGrip: 1.54,
    colorHex: 0x7e22ce,
    price: 58,
    maxLineMeters: 2500,
    resistanceStars: 5,
    description: 'Lata master de 2500m em roxo profundo com resistência superior.',
    imageUrl: '/assets/shop/linhas/linha-vortexia.png',
  },
  'linha-hyperion': {
    id: 'linha-hyperion',
    name: 'Linha Hyperion',
    typeName: 'Lata Master 2500m',
    colorName: 'Ciano Elétrico',
    cutPower: 2.08,
    durability: 1.88,
    frictionGrip: 1.56,
    colorHex: 0x0ea5e9,
    price: 62,
    maxLineMeters: 2500,
    resistanceStars: 5,
    description: '2500m azul ciano para lançamentos altos com estabilidade máxima.',
    imageUrl: '/assets/shop/linhas/linha-hyperion.png',
  },
  'linha-titanio-v9': {
    id: 'linha-titanio-v9',
    name: 'Linha Titânio V9',
    typeName: 'Lata Suprema 3000m',
    colorName: 'Vermelho Rubi',
    cutPower: 2.18,
    durability: 1.96,
    frictionGrip: 1.62,
    colorHex: 0xbe123c,
    price: 72,
    maxLineMeters: 3000,
    resistanceStars: 5,
    description: '3000m rubi de altíssima tenacidade para dominar o céu do bairro.',
    imageUrl: '/assets/shop/linhas/linha-titanio-v9.png',
  },
  'linha-kronos-4d': {
    id: 'linha-kronos-4d',
    name: 'Linha Kronos 4D',
    typeName: 'Lata Suprema 3000m',
    colorName: 'Laranja Brasa',
    cutPower: 2.24,
    durability: 2.0,
    frictionGrip: 1.65,
    colorHex: 0xea580c,
    price: 76,
    maxLineMeters: 3000,
    resistanceStars: 5,
    description: '3000m laranja brasa com fio reforçado para duelo contra os bots fortes.',
    imageUrl: '/assets/shop/linhas/linha-kronos-4d.png',
  },
  'linha-aetheron': {
    id: 'linha-aetheron',
    name: 'Linha Aetheron',
    typeName: 'Lata Lendária 3000m',
    colorName: 'Pink Neon',
    cutPower: 2.35,
    durability: 2.1,
    frictionGrip: 1.7,
    colorHex: 0xec4899,
    price: 85,
    maxLineMeters: 3000,
    resistanceStars: 5,
    description: 'Edição lendária de 3000m em magenta neon com poder de corte máximo.',
    imageUrl: '/assets/shop/linhas/linha-aetheron.png',
  },
};

export const LINE_SHOP_ORDER: string[] = [
  'linha-krypton-x',
  'linha-blazor',
  'linha-furyon',
  'linha-zorvex',
  'linha-omega-z',
  'linha-drako-z',
  'linha-cyberfio',
  'linha-viper-pro',
  'linha-nexus-line',
  'linha-shadowx',
  'linha-vortexia',
  'linha-hyperion',
  'linha-titanio-v9',
  'linha-kronos-4d',
  'linha-aetheron',
];

/**
 * Legacy/bot internal physics fallback ONLY (never shown in Loja do Seu Zé).
 */
const LEGACY_LINE_SPECS: Record<string, LineTypeSpec> = {
  'linha-comum': {
    id: 'linha-comum',
    name: 'Linha Comum Fio 10',
    typeName: 'Algodão Simples',
    colorName: 'Branca Fosca',
    cutPower: 0.72,
    durability: 0.85,
    frictionGrip: 0.88,
    colorHex: 0xf8fafc,
    price: 5,
    maxLineMeters: 180,
    resistanceStars: 2,
    description: 'Linha leve de algodão.',
    imageUrl: '/assets/shop/linhas/linha-krypton-x.png',
  },
  'linha-pura-55': {
    id: 'linha-pura-55',
    name: 'Linha Pura Branca 55m',
    typeName: 'Pura Fio 10',
    colorName: 'Branca Clássica',
    cutPower: 1.05,
    durability: 1.08,
    frictionGrip: 1.0,
    colorHex: 0xffffff,
    price: 10,
    maxLineMeters: 260,
    resistanceStars: 3,
    description: 'Linha pura clássica.',
    imageUrl: '/assets/shop/linhas/linha-krypton-x.png',
  },
  'linha-encerada': {
    id: 'linha-encerada',
    name: 'Linha Encerada Colorida',
    typeName: 'Encerada Reforçada',
    colorName: 'Dourada',
    cutPower: 1.25,
    durability: 1.25,
    frictionGrip: 1.15,
    colorHex: 0xfacc15,
    price: 16,
    maxLineMeters: 360,
    resistanceStars: 3,
    description: 'Linha encerada clássica.',
    imageUrl: '/assets/shop/linhas/linha-omega-z.png',
  },
  'linha-chilena': {
    id: 'linha-chilena',
    name: 'Linha Chilena Azul',
    typeName: 'Nylon Trançado',
    colorName: 'Azul Elétrico',
    cutPower: 1.7,
    durability: 1.55,
    frictionGrip: 1.4,
    colorHex: 0x38bdf8,
    price: 28,
    maxLineMeters: 550,
    resistanceStars: 4,
    description: 'Linha chilena clássica.',
    imageUrl: '/assets/shop/linhas/linha-zorvex.png',
  },
  'linha-indiana': {
    id: 'linha-indiana',
    name: 'Linha Indiana Roxa',
    typeName: 'Fibra Indiana',
    colorName: 'Roxa Neon',
    cutPower: 1.95,
    durability: 1.8,
    frictionGrip: 1.5,
    colorHex: 0xc084fc,
    price: 45,
    maxLineMeters: 850,
    resistanceStars: 5,
    description: 'Linha indiana clássica.',
    imageUrl: '/assets/shop/linhas/linha-furyon.png',
  },
};

export function getLineTypeSpec(lineId?: string | null): LineTypeSpec {
  if (lineId && LINE_TYPE_CATALOG[lineId]) {
    return LINE_TYPE_CATALOG[lineId];
  }
  if (lineId && LEGACY_LINE_SPECS[lineId]) {
    return LEGACY_LINE_SPECS[lineId];
  }
  return LINE_TYPE_CATALOG['linha-krypton-x'];
}

export interface LineDuelRateInput {
  playerLineId: string;
  botLineId: string;
  playerTension: number; // 0..1
  botTension: number; // 0..1
  playerPulling: boolean;
  botPulling: boolean;
  relativeSlideSpeed: number; // m/s at crossing point
  botDurabilityMult?: number; // <1 when bot rabiola is snagged (easier cut), 1.0 normal
  crossingAngleSin?: number; // |dirA x dirB| in 0..1 (higher = sharper orthogonal cut)
  playerPullDirectionDot?: number; // 0..1 directional sawing alignment across opponent line
  botPullDirectionDot?: number; // 0..1 directional sawing alignment across opponent line
}

export interface LineDuelRates {
  botDamagePerSec: number;
  playerDamagePerSec: number;
}

/**
 * Computes abrasion / cutting rates (damage per second, 1.0 = severed)
 * for both crossed lines based on line types, crossing angle, tension, pull state, and sawing speed.
 */
export function computeLineDuelRates(input: LineDuelRateInput): LineDuelRates {
  const pSpec = getLineTypeSpec(input.playerLineId);
  const bSpec = getLineTypeSpec(input.botLineId);

  const slideFactor = 0.65 + Math.min(2.2, input.relativeSlideSpeed * 0.24);
  const tensionClampP = Math.max(0.1, Math.min(1, input.playerTension));
  const tensionClampB = Math.max(0.1, Math.min(1, input.botTension));

  // Crossing geometry: perpendicular crossing transfers friction cleanly; near-parallel grazing cuts poorly
  const angleSin =
    input.crossingAngleSin !== undefined
      ? Math.max(0.15, Math.min(1, input.crossingAngleSin))
      : 0.85;
  const angleFactor = 0.24 + 0.92 * Math.pow(angleSin, 1.15);

  const pDirGain =
    input.playerPullDirectionDot !== undefined
      ? 0.8 + Math.max(0, Math.min(1, input.playerPullDirectionDot)) * 0.44
      : 1.0;
  const bDirGain =
    input.botPullDirectionDot !== undefined
      ? 0.8 + Math.max(0, Math.min(1, input.botPullDirectionDot)) * 0.44
      : 1.0;

  // Taut vs slack asymmetry during pulling contest
  const pTensionAdv =
    input.playerPulling && !input.botPulling && tensionClampB < 0.26 ? 1.12 : 1.0;
  const bTensionAdv =
    input.botPulling && !input.playerPulling && tensionClampP < 0.26 ? 1.12 : 1.0;

  // Pulling saws faster against the opposing line; an over-taut stationary target stretches thinner
  const playerAttack =
    (input.playerPulling ? 1.48 : 0.78) *
    (0.72 + tensionClampP * 0.55) *
    slideFactor *
    angleFactor *
    pDirGain *
    pTensionAdv;
  const botAttack =
    (input.botPulling ? 1.25 : 0.65) *
    (0.7 + tensionClampB * 0.48) *
    slideFactor *
    angleFactor *
    bDirGain *
    bTensionAdv;

  const baseRate = 0.34; // ~1.4s - 3.2s depending on line type & maneuvers
  const botDurability = Math.max(
    0.25,
    bSpec.durability * (input.botDurabilityMult ?? 1.0),
  );
  const botDamagePerSec =
    (baseRate * pSpec.cutPower * pSpec.frictionGrip * playerAttack) /
    botDurability;
  const playerDamagePerSec =
    (baseRate * 0.78 * bSpec.cutPower * bSpec.frictionGrip * botAttack) /
    Math.max(0.35, pSpec.durability);

  return {
    botDamagePerSec,
    playerDamagePerSec,
  };
}
