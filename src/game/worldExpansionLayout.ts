import type {
  HouseSpec,
  PoleSpec,
  RoadSegmentSpec,
  TreeSpec,
  WallSpec,
  WireLinkSpec,
  WorldPropSpec,
} from './types';
import {
  isPipaoRabioludoDomain,
  pipaoRabioludoTerrainHeightAt,
} from './pipaoRabioludoLayout';
import {
  isMorrosEstradaDomain,
  morrosEstradaHeightAt,
} from './morrosEstradaLayout';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ============================================================
// ZONE COORDINATE CONSTANTS & CURVES
// ============================================================

export const BAIRRO_Z_START = 104;
export const BAIRRO_Z_END = 580;
export const ROAD_Z_START = 580;
export const ROAD_Z_END = 2680; // 2,100m long varied scenic countryside trip
export const FESTIVAL_Z_START = 2680;
export const FESTIVAL_Z_END = 3140; // 460m deep kite festival plateau
export const MATA_Z_START = 3140;
export const MATA_Z_END = 3740; // 600m deep irregular Brazilian forest

export const CAMPINHO_BAIRRO_BOUNDS = {
  minX: -112,
  maxX: -72,
  minZ: 312,
  maxZ: 350,
};

export const FESTIVAL_PARKING_BOUNDS = {
  minX: -76,
  maxX: 76,
  minZ: 2700,
  maxZ: 2774,
};

export const FESTIVAL_ZONE_BOUNDS = {
  minX: -220,
  maxX: 220,
  minZ: FESTIVAL_Z_START,
  maxZ: FESTIVAL_Z_END,
};

export const MATA_ZONE_BOUNDS = {
  minX: -260,
  maxX: 260,
  minZ: MATA_Z_START,
  maxZ: MATA_Z_END,
};

export const BAMBOO_SHOP_ANCHOR = {
  x: 28,
  z: 3110.2,
  // Facing North (-Z) toward Alameda das Barracas & the Festival grounds, off all roads
  rotationY: Math.PI,
};

export const PLAYER_CAR_SPAWN = {
  x: 9.0,
  z: 95.5,
  yaw: Math.PI, // Facing South (+Z) down Avenida Brasil toward the Festival!
};

export type PlantationCropKind = 'milho' | 'horta' | 'bananal';

export interface PlantationPlotSpec {
  id: string;
  label: string;
  crop: PlantationCropKind;
  centerX: number;
  centerZ: number;
  width: number;
  length: number;
  baseY: number;
  rowSpacing: number;
}

/**
 * Agricultural plantation plots nestled in the Vale das Plantações (z = 1095..1605)
 * along both sides of Estrada do Festival.
 */
export const PLANTATION_PLOTS: PlantationPlotSpec[] = (() => {
  const specs: Array<{
    id: string;
    label: string;
    crop: PlantationCropKind;
    side: -1 | 1;
    centerZ: number;
    offsetFromRoad: number;
    width: number;
    length: number;
    rowSpacing: number;
  }> = [
    {
      id: 'plant-milho-1',
      label: 'Milharal do Vale',
      crop: 'milho',
      side: -1,
      centerZ: 1135,
      offsetFromRoad: 36,
      width: 40,
      length: 62,
      rowSpacing: 3.1,
    },
    {
      id: 'plant-horta-1',
      label: 'Horta da Roça',
      crop: 'horta',
      side: 1,
      centerZ: 1175,
      offsetFromRoad: 32,
      width: 34,
      length: 52,
      rowSpacing: 2.6,
    },
    {
      id: 'plant-bananal-1',
      label: 'Bananal da Encosta',
      crop: 'bananal',
      side: 1,
      centerZ: 1275,
      offsetFromRoad: 38,
      width: 40,
      length: 64,
      rowSpacing: 5.2,
    },
    {
      id: 'plant-milho-2',
      label: 'Plantação de Milho Sul',
      crop: 'milho',
      side: -1,
      centerZ: 1320,
      offsetFromRoad: 38,
      width: 44,
      length: 72,
      rowSpacing: 3.1,
    },
    {
      id: 'plant-horta-2',
      label: 'Mandiocal do Sítio',
      crop: 'horta',
      side: 1,
      centerZ: 1415,
      offsetFromRoad: 34,
      width: 38,
      length: 58,
      rowSpacing: 2.8,
    },
    {
      id: 'plant-bananal-2',
      label: 'Pomar & Bananal',
      crop: 'bananal',
      side: -1,
      centerZ: 1480,
      offsetFromRoad: 36,
      width: 38,
      length: 56,
      rowSpacing: 5.0,
    },
    {
      id: 'plant-milho-3',
      label: 'Lavoura da Colina',
      crop: 'milho',
      side: 1,
      centerZ: 1550,
      offsetFromRoad: 37,
      width: 40,
      length: 60,
      rowSpacing: 3.2,
    },
  ];

  return specs.map((s) => {
    const zMin = s.centerZ - s.length * 0.5 - 6;
    const zMax = s.centerZ + s.length * 0.5 + 6;
    let minRoadX = Infinity;
    let maxRoadX = -Infinity;
    for (let sz = zMin; sz <= zMax; sz += 2) {
      const rx = scenicRoadCenterX(sz);
      if (rx < minRoadX) minRoadX = rx;
      if (rx > maxRoadX) maxRoadX = rx;
    }
    const minEdgeClearanceFromCenter = 18.5;
    const centerX =
      s.side === -1
        ? minRoadX - minEdgeClearanceFromCenter - s.width * 0.5
        : maxRoadX + minEdgeClearanceFromCenter + s.width * 0.5;
    const roadY = scenicRoadHeightY(s.centerZ);
    return {
      id: s.id,
      label: s.label,
      crop: s.crop,
      centerX,
      centerZ: s.centerZ,
      width: s.width,
      length: s.length,
      baseY: roadY + 0.25,
      rowSpacing: s.rowSpacing,
    };
  });
})();

/**
 * Wide curved main avenue ("Avenida Brasil") running from Largo da Entrada (x = 2, z = 104)
 * smoothly through the dense Bairro Brasileiro to Estrada do Festival (z = 580).
 * Matches the gently sweeping main boulevard in bairrobr_35435197.webp.
 */
export function bairroMainAvenueCenterX(z: number): number {
  if (z <= BAIRRO_Z_START) return 2.0;
  const clampedZ = Math.min(BAIRRO_Z_END, z);
  const t = (clampedZ - BAIRRO_Z_START) / (BAIRRO_Z_END - BAIRRO_Z_START);
  const easeStart = smoothstep(0, 0.16, t);
  const sCurve = Math.sin(t * Math.PI * 1.65) * 26.0 * easeStart;
  const endJoin = smoothstep(0.75, 1.0, t) * 4.0;
  return 2.0 + sCurve + endJoin;
}

/**
 * Long scenic winding journey road ("Estrada do Festival") spanning 2,100m (z = 580..2680).
 * Connects smoothly from Avenida Brasil through rural sítios, open plantation valley,
 * dense vegetated forest corridor, and high mountain overlook to the distant Festival plateau.
 */
export function scenicRoadCenterX(z: number): number {
  const joinX = bairroMainAvenueCenterX(BAIRRO_Z_END); // ~ -17.3
  if (z <= ROAD_Z_START) return joinX;
  if (z >= FESTIVAL_Z_START) return 0.0;
  const t = (z - ROAD_Z_START) / (ROAD_Z_END - ROAD_Z_START);
  const joinSlope =
    bairroMainAvenueCenterX(BAIRRO_Z_END) - bairroMainAvenueCenterX(BAIRRO_Z_END - 1);
  const entryTangent = joinSlope * (z - ROAD_Z_START) * (1 - smoothstep(0.0, 0.045, t));
  const baseLine = joinX * (1 - smoothstep(0, 1, t));
  const envelope = Math.sin(t * Math.PI);
  const sweepA = Math.sin(t * Math.PI * 4.2) * 66.0 * envelope;
  const sweepB =
    Math.sin(t * Math.PI * 9.0 + 0.5) * 22.0 * envelope * smoothstep(0.08, 0.92, t);
  return baseLine + entryTangent + sweepA + sweepB;
}

/**
 * Rolling vertical elevation profile along the 2,100m Estrada do Festival:
 * - Anchored smoothly to y = 2.0m at Bairro junction (z = 580) and y = 18.0m at Festival (z = 2680)
 * - Rural climb leaving the Bairro (z ~ 820, y ~ 13m)
 * - Gentle Vale das Plantações floor (z = 1100..1600, y ~ 9..12m)
 * - Rising curve through Corredor da Mata (z = 1620..2160, y ~ 15..24m)
 * - Mirante da Serra ridge overlook (z ~ 2280, y ~ 29m) with smooth descent onto the 18m Festival plateau!
 */
export function scenicRoadHeightY(z: number): number {
  if (z <= ROAD_Z_START) return 2.0;
  if (z >= FESTIVAL_Z_START) return 18.0;
  const t = (z - ROAD_Z_START) / (ROAD_Z_END - ROAD_Z_START);
  const endEase = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.94, t);
  const rampToPlateau = 2.0 + 16.0 * smoothstep(0.0, 1.0, t);
  const ruralHill = Math.exp(-Math.pow((t - 0.13) / 0.09, 2)) * 9.5;
  const plantationValley = -Math.exp(-Math.pow((t - 0.36) / 0.13, 2)) * 5.2;
  const serraOverlook = Math.exp(-Math.pow((t - 0.80) / 0.11, 2)) * 14.5;
  const subtleWave = Math.sin(t * Math.PI * 7.0) * 2.2 * Math.sin(t * Math.PI);
  return Math.max(
    1.5,
    rampToPlateau + (ruralHill + plantationValley + serraOverlook + subtleWave) * endEase,
  );
}

function perpRoadDist(
  x: number,
  z: number,
  centerFn: (zVal: number) => number,
): number {
  const cx = centerFn(z);
  const slope = centerFn(z + 0.5) - centerFn(z - 0.5);
  return Math.abs(x - cx) / Math.sqrt(1 + slope * slope);
}

export function getPlantationPlotAt(x: number, z: number): PlantationPlotSpec | null {
  if (z < 1085 || z > 1600) return null;
  for (let i = 0; i < PLANTATION_PLOTS.length; i++) {
    const p = PLANTATION_PLOTS[i];
    if (
      Math.abs(x - p.centerX) <= p.width * 0.5 &&
      Math.abs(z - p.centerZ) <= p.length * 0.5
    ) {
      return p;
    }
  }
  return null;
}

/**
 * Unified terrain height evaluation south of Morro da Pedra Grande:
 * - For z <= 96: 100% IDENTICAL to the original Morro terrain height!
 * - Smooth transition across z ∈ [96, 114] into Bairro Brasileiro (y ~ 2.0m..4.0m)
 * - Varied 2,100m Estrada do Festival (z = 580..2680) with plantation terraces, closed forest corridors & tall distant mountains
 * - Broad sunlit dusty/grassy Festival plateau & parking grounds (z = 2680..3140, y ~ 18m with outer hills)
 * - Irregular hilly forest (Mata do Festival, z = 3140..3740, y = 18..42m)
 */
export function expandedBaseTerrainHeightAt(
  x: number,
  z: number,
  morroTerrainFn: (px: number, pz: number) => number,
): number {
  if (isMorrosEstradaDomain(x, z)) {
    return morrosEstradaHeightAt(x, z);
  }
  if (z <= 96) {
    return morroTerrainFn(x, z);
  }

  const evalBairroH = (bx: number, bz: number): number => {
    const gentleUndulation =
      Math.sin(bz * 0.018) * Math.cos(bx * 0.022) * 0.55 * smoothstep(125, 220, bz);
    let h = 2.0 + gentleUndulation;

    if (
      bx >= CAMPINHO_BAIRRO_BOUNDS.minX - 6 &&
      bx <= CAMPINHO_BAIRRO_BOUNDS.maxX + 6 &&
      bz >= CAMPINHO_BAIRRO_BOUNDS.minZ - 6 &&
      bz <= CAMPINHO_BAIRRO_BOUNDS.maxZ + 6
    ) {
      h = 2.0;
    }

    const absX = Math.abs(bx);
    if (absX > 172) {
      const hillT = smoothstep(172, 420, absX);
      const ridge =
        28.0 +
        14.0 * Math.sin(bz * 0.022 + (bx > 0 ? 0.5 : 2.1)) +
        6.0 * Math.cos(bx * 0.031 - bz * 0.015);
      h += hillT * ridge;
    }

    const dAve = perpRoadDist(bx, bz, bairroMainAvenueCenterX);
    if (dAve < 9.5) {
      const blend = 1 - smoothstep(5.8, 9.5, dAve);
      h = h + (2.0 - h) * blend;
    }
    return h;
  };

  const evalRoadH = (rx: number, rz: number): number => {
    const roadX = scenicRoadCenterX(rz);
    const roadY = scenicRoadHeightY(rz);
    const distFromRoad = Math.abs(rx - roadX);

    // Chapter envelopes to alternate open valley panoramas vs closed mountain ridges
    const valleyOpenness =
      Math.exp(-Math.pow((rz - 1340) / 310, 2)) +
      0.7 * Math.exp(-Math.pow((rz - 2340) / 210, 2));
    const flankScale = clamp(1.0 - valleyOpenness * 0.52, 0.42, 1.15);

    const countrysideWave =
      Math.sin(rx * 0.022 + rz * 0.011) * 5.8 +
      Math.cos(rz * 0.016 - rx * 0.019) * 4.2;
    const flankClimb =
      smoothstep(20, 195, distFromRoad) * (24.0 + countrysideWave) * flankScale;

    // Dramatic multi-peak distant mountains ("morros e montanhas ao longe")
    const absX = Math.abs(rx);
    const mountainPeaks =
      62.0 +
      26.0 * Math.sin(rz * 0.0095 + (rx > 0 ? 0.4 : 2.2)) +
      16.0 * Math.cos(rx * 0.018 - rz * 0.014) +
      10.0 * Math.sin((rx + rz) * 0.027);
    const distantMountains = smoothstep(162, 435, absX) * mountainPeaks;

    let h = roadY + flankClimb + distantMountains;

    // Gently terrace agricultural plantation plots so crop rows sit cleanly on soil beds
    if (rz >= 1075 && rz <= 1615) {
      for (let i = 0; i < PLANTATION_PLOTS.length; i++) {
        const p = PLANTATION_PLOTS[i];
        const dxPad = Math.max(0, Math.abs(rx - p.centerX) - p.width * 0.5);
        const dzPad = Math.max(0, Math.abs(rz - p.centerZ) - p.length * 0.5);
        const edgeDist = Math.hypot(dxPad, dzPad);
        if (edgeDist < 12) {
          const blend = 1 - smoothstep(0, 12, edgeDist);
          h = h + (p.baseY - h) * blend;
        }
      }
    }

    // Flatten roadbed generously across curved highway width so terrain grid triangles never clip over asphalt
    if (distFromRoad < 28) {
      const slope = scenicRoadCenterX(rz + 0.5) - scenicRoadCenterX(rz - 0.5);
      const perpD = distFromRoad / Math.sqrt(1 + slope * slope);
      if (perpD < 19.5) {
        const roadBlend = 1 - smoothstep(8.6, 19.5, perpD);
        h = h + (roadY - h) * roadBlend;
      }
    }
    return h;
  };

  const evalFestivalH = (fx: number, fz: number): number => {
    const sideRatio = Math.abs(fx) / 96;
    const endNorthEase = smoothstep(FESTIVAL_Z_START - 20, FESTIVAL_Z_START + 45, fz);
    const rollingTurf =
      Math.sin(fx * 0.029 + fz * 0.022) * 0.78 +
      Math.cos(fx * 0.052 - fz * 0.04) * 0.4;
    const flankSlope = smoothstep(0.86, 1.9, sideRatio) * 18.0 * endNorthEase;
    const outerMountain =
      smoothstep(178, 440, Math.abs(fx)) *
      (56.0 + 18.0 * Math.cos(fz * 0.017) + 12.0 * Math.sin(fx * 0.021));
    let h =
      18.0 +
      rollingTurf * smoothstep(0.58, 1.15, sideRatio) +
      flankSlope +
      outerMountain;

    // Keep parking zone, central kite arena, & Barraca de Bambu pad flat around 18.0m
    if (
      fz >= FESTIVAL_PARKING_BOUNDS.minZ - 12 &&
      fz <= FESTIVAL_PARKING_BOUNDS.maxZ + 12 &&
      Math.abs(fx) < 82
    ) {
      const pxBlend = 1 - smoothstep(66, 82, Math.abs(fx));
      h = h + (18.0 - h) * pxBlend;
    }
    if (fz <= FESTIVAL_Z_START + 95 && Math.abs(fx) < 13) {
      const b = 1 - smoothstep(5.5, 13.0, Math.abs(fx));
      h = h + (18.0 - h) * b;
    }
    if (
      Math.abs(fx - BAMBOO_SHOP_ANCHOR.x) < 18 &&
      Math.abs(fz - BAMBOO_SHOP_ANCHOR.z) < 18
    ) {
      const dBamboo = Math.hypot(fx - BAMBOO_SHOP_ANCHOR.x, fz - BAMBOO_SHOP_ANCHOR.z);
      if (dBamboo < 18) {
        const b = 1 - smoothstep(9, 18, dBamboo);
        h = h + (18.0 - h) * b;
      }
    }
    if (fz >= 3094 && fz <= 3118 && Math.abs(fx) <= 46) {
      const edgeX = smoothstep(36, 46, Math.abs(fx));
      const edgeZ = fz < 3100 ? smoothstep(3094, 3100, fz) : fz > 3113 ? smoothstep(3118, 3113, fz) : 1.0;
      const alamedaBlend = (1 - edgeX) * edgeZ;
      h = h + (18.0 - h) * alamedaBlend;
    }
    return h;
  };

  const evalMataH = (mx: number, mz: number): number => {
    const enterT = smoothstep(MATA_Z_START, MATA_Z_START + 85, mz);
    const forestHills =
      Math.sin(mx * 0.031 + 0.7) * 8.4 +
      Math.cos(mz * 0.035 - mx * 0.021) * 6.8 +
      Math.sin((mx - mz) * 0.068) * 3.1 +
      Math.cos(mx * 0.11 + mz * 0.08) * 1.4 +
      13.5 * smoothstep(0.12, 0.96, (mz - MATA_Z_START) / (MATA_Z_END - MATA_Z_START));
    const flankRise = smoothstep(135, 420, Math.abs(mx)) * 42.0;

    // Winding footpath cuts a slightly smoother corridor through the irregular ridges
    const trailX = Math.sin((mz - MATA_Z_START) * 0.017) * 30.0;
    const distTrail = Math.abs(mx - trailX);
    const trailEase = smoothstep(3.8, 17, distTrail);
    let h = 18.0 + enterT * (forestHills * (0.42 + 0.58 * trailEase) + flankRise);

    // Southern mountain horizon rim enclosing deep Mata past z = 3700
    if (mz > MATA_Z_END - 40) {
      h += smoothstep(MATA_Z_END - 40, MATA_Z_END + 140, mz) * 54.0;
    }
    return h;
  };

  let expH: number;
  if (z < 556) {
    expH = evalBairroH(x, z);
  } else if (z <= 612) {
    const hb = evalBairroH(x, z);
    const hr = evalRoadH(x, z);
    expH = hb + (hr - hb) * smoothstep(556, 612, z);
  } else if (z < 2640) {
    expH = evalRoadH(x, z);
  } else if (z <= 2720) {
    const hr = evalRoadH(x, z);
    const hf = evalFestivalH(x, z);
    expH = hr + (hf - hr) * smoothstep(2640, 2720, z);
  } else if (z < 3100) {
    expH = evalFestivalH(x, z);
  } else if (z <= 3180) {
    const hf = evalFestivalH(x, z);
    const hm = evalMataH(x, z);
    expH = hf + (hm - hf) * smoothstep(3100, 3180, z);
  } else {
    expH = evalMataH(x, z);
  }

  // Smooth blend across z ∈ [96, 114] so Morro's Largo da Entrada transitions seamlessly to Bairro
  if (z < 114) {
    const tBlend = smoothstep(96, 114, z);
    const morroH = morroTerrainFn(x, z);
    return morroH + (expH - morroH) * tBlend;
  }

  // Smoothly branch East into Estrada do Canavial & Pipão Rabioludo (keeping x <= 415 outside the z=1612 junction 100% preserved)
  if (isPipaoRabioludoDomain(x, z)) {
    return pipaoRabioludoTerrainHeightAt(x, z, expH);
  }

  return expH;
}

// ============================================================
// AUTONOMOUS TRAFFIC ROUTES (BAIRRO BRASILEIRO)
// ============================================================

export interface TrafficWaypoint {
  x: number;
  z: number;
}

export interface TrafficRouteSpec {
  id: string;
  speedMin: number;
  speedMax: number;
  waypoints: TrafficWaypoint[];
}

function sampleAvenuePoints(
  zFrom: number,
  zTo: number,
  stepZ: number,
  laneOffsetX: number,
): TrafficWaypoint[] {
  const pts: TrafficWaypoint[] = [];
  const dir = zTo >= zFrom ? 1 : -1;
  for (let z = zFrom; dir > 0 ? z <= zTo : z >= zTo; z += dir * stepZ) {
    pts.push({ x: bairroMainAvenueCenterX(z) + laneOffsetX, z });
  }
  return pts;
}

export const BAIRRO_TRAFFIC_ROUTES: TrafficRouteSpec[] = [
  {
    id: 'route-ave-east-loop',
    speedMin: 8.5,
    speedMax: 12.0,
    waypoints: [
      ...sampleAvenuePoints(132, 546, 22, -2.75),
      { x: 66, z: 546.3 },
      { x: 124.2, z: 546.3 },
      { x: 124.2, z: 466 },
      { x: 124.2, z: 382 },
      { x: 124.2, z: 300 },
      { x: 124.2, z: 224 },
      { x: 124.2, z: 149.7 },
      { x: 66, z: 149.7 },
      { x: bairroMainAvenueCenterX(149.7) - 2.75, z: 149.7 },
    ],
  },
  {
    id: 'route-ave-west-loop',
    speedMin: 8.0,
    speedMax: 11.5,
    waypoints: [
      ...sampleAvenuePoints(544, 150, 22, +2.75),
      { x: -64, z: 146.3 },
      { x: -125.7, z: 146.3 },
      { x: -125.7, z: 224 },
      { x: -125.7, z: 300 },
      { x: -125.7, z: 382 },
      { x: -125.7, z: 466 },
      { x: -125.7, z: 549.7 },
      { x: -64, z: 549.7 },
      { x: bairroMainAvenueCenterX(549.7) + 2.75, z: 549.7 },
    ],
  },
  {
    id: 'route-inner-campinho',
    speedMin: 6.5,
    speedMax: 9.2,
    waypoints: [
      { x: -62.3, z: 225.7 },
      { x: 64.3, z: 225.7 },
      { x: 64.3, z: 300 },
      { x: 64.3, z: 380.3 },
      { x: -62.3, z: 380.3 },
      { x: -62.3, z: 300 },
    ],
  },
  {
    id: 'route-east-district',
    speedMin: 6.8,
    speedMax: 9.8,
    waypoints: [
      { x: 67.7, z: 301.7 },
      { x: 124.3, z: 301.7 },
      { x: 124.3, z: 464.3 },
      { x: 67.7, z: 464.3 },
    ],
  },
];

// ============================================================
// EXPANDED WORLD BUILDER (BAIRRO + ESTRADA + FESTIVAL + MATA)
// ============================================================

const BAIRRO_FACADE_COLORS = [
  '#e7e1d5',
  '#d8cfc0',
  '#f0c987',
  '#df8c6c',
  '#8fc1d4',
  '#94cfa1',
  '#c99b84',
  '#b4bac2',
  '#ebd8b7',
  '#79aec8',
  '#d36e55',
  '#c8d4bf',
];

const BAIRRO_TRIM_COLORS = ['#f8fafc', '#e2e8f0', '#cbd5e1', '#f3e9d2'];
const BAIRRO_ACCENT_COLORS = ['#1e3a5f', '#7f2c22', '#265c42', '#9a4d12', '#334155', '#0f5c5c'];

export interface PopulateExpandedWorldParams {
  houses: HouseSpec[];
  trees: TreeSpec[];
  poles: PoleSpec[];
  wireLinks: WireLinkSpec[];
  asphaltRoads: RoadSegmentSpec[];
  dirtRoads: RoadSegmentSpec[];
  sidewalks: RoadSegmentSpec[];
  walls: WallSpec[];
  props: WorldPropSpec[];
  terrainHeightAt: (x: number, z: number) => number;
  isSpotClear: (hx: number, hz: number, hw: number, hd: number, extraFrontZ?: number) => boolean;
  registerHouseBox: (cx: number, cz: number, hw: number, hd: number, extraFrontZ?: number) => void;
  pushWire: (fromId: string, toId: string) => void;
}

const BAIRRO_NS_STREETS = [-124, -64, 66, 126];
const BAIRRO_EW_STREETS = [148, 224, 300, 382, 466, 548];

function isClearOfBairroStreets(
  hx: number,
  hz: number,
  hw: number,
  hd: number,
): boolean {
  for (const sz of [hz - hd - 0.8, hz, hz + hd + 0.8]) {
    if (Math.abs(hx - bairroMainAvenueCenterX(sz)) < hw + 8.3) {
      return false;
    }
  }
  for (const sx of BAIRRO_NS_STREETS) {
    if (Math.abs(hx - sx) < hw + 5.5) return false;
  }
  for (const sz of BAIRRO_EW_STREETS) {
    if (Math.abs(hz - sz) < hd + 5.5) return false;
  }
  if (
    hx + hw > CAMPINHO_BAIRRO_BOUNDS.minX - 2.6 &&
    hx - hw < CAMPINHO_BAIRRO_BOUNDS.maxX + 2.6 &&
    hz + hd > CAMPINHO_BAIRRO_BOUNDS.minZ - 2.6 &&
    hz - hd < CAMPINHO_BAIRRO_BOUNDS.maxZ + 2.6
  ) {
    return false;
  }
  if (hz - hd < 116) return false;
  return true;
}

export function populateExpandedWorldGeometry(params: PopulateExpandedWorldParams): void {
  const {
    houses,
    trees,
    poles,
    asphaltRoads,
    dirtRoads,
    sidewalks,
    walls,
    props,
    terrainHeightAt,
    registerHouseBox,
    pushWire,
  } = params;

  const rand = seededRandom(20261206);

  const expRects: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  const overlapsExpHouse = (cx: number, cz: number, hw: number, hd: number, minGap = 0.05): boolean => {
    for (let i = 0; i < expRects.length; i++) {
      const r = expRects[i];
      if (
        cx + hw + minGap > r.minX &&
        cx - hw - minGap < r.maxX &&
        cz + hd + minGap > r.minZ &&
        cz - hd - minGap < r.maxZ
      ) {
        return true;
      }
    }
    return false;
  };
  const registerExpHouse = (cx: number, cz: number, hw: number, hd: number) => {
    expRects.push({ minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd });
    registerHouseBox(cx, cz, hw, hd, 0);
  };

  // =========================================================================
  // 1. BAIRRO BRASILEIRO: ROADS, SIDEWALKS, ALLEYS (BECOS) & UTILITY POLES
  // =========================================================================

  const aveStep = 14;
  let prevAvePoleL: string | null = null;
  let prevAvePoleR: string | null = null;
  let aveIdx = 0;
  for (let z = 92; z < BAIRRO_Z_END; z += aveStep) {
    const zNext = Math.min(BAIRRO_Z_END, z + aveStep);
    const zMid = (z + zNext) * 0.5;
    const x0 = bairroMainAvenueCenterX(z);
    const x1 = bairroMainAvenueCenterX(zNext);
    const xm = (x0 + x1) * 0.5;
    const dx = x1 - x0;
    const dz = zNext - z;
    const isEndTaper = zNext >= BAIRRO_Z_END - 14;
    const segWidth = isEndTaper
      ? 11.5 - (11.5 - 8.8) * smoothstep(BAIRRO_Z_END - 22, BAIRRO_Z_END, zMid)
      : 11.5;
    const segLen = Math.hypot(dx, dz) + (zNext >= BAIRRO_Z_END - 1 ? 1.6 : 0.9);
    const rotY = Math.atan2(dx, dz);
    const yMid = terrainHeightAt(xm, zMid);

    asphaltRoads.push({
      id: `bairro-ave-${aveIdx}`,
      name: 'Avenida Brasil',
      kind: 'asphalt',
      x: xm,
      z: zMid,
      width: segWidth,
      length: segLen,
      rotationY: rotY,
      baseY: yMid,
      followTerrain: true,
    });

    if (z >= BAIRRO_Z_START) {
      const perpX = Math.cos(rotY);
      const perpZ = -Math.sin(rotY);
      const swOffset = 6.9;
      if (zNext <= 564) {
        sidewalks.push(
          {
            id: `bairro-ave-swL-${aveIdx}`,
            kind: 'sidewalk',
            x: xm - perpX * swOffset,
            z: zMid - perpZ * swOffset,
            width: 2.2,
            length: segLen,
            rotationY: rotY,
            baseY: yMid,
            followTerrain: true,
          },
          {
            id: `bairro-ave-swR-${aveIdx}`,
            kind: 'sidewalk',
            x: xm + perpX * swOffset,
            z: zMid + perpZ * swOffset,
            width: 2.2,
            length: segLen,
            rotationY: rotY,
            baseY: yMid,
            followTerrain: true,
          },
        );
      }

      if (aveIdx % 2 === 0 && z >= 118) {
        const pL = `bp-aveL-${aveIdx}`;
        const pR = `bp-aveR-${aveIdx}`;
        const pxL = xm - perpX * 6.5;
        const pzL = zMid - perpZ * 6.5;
        const pxR = xm + perpX * 6.5;
        const pzR = zMid + perpZ * 6.5;
        poles.push(
          {
            id: pL,
            x: pxL,
            z: pzL,
            rotationY: rotY + Math.PI / 2,
            hasTransformer: aveIdx % 6 === 0,
            baseY: terrainHeightAt(pxL, pzL),
          },
          {
            id: pR,
            x: pxR,
            z: pzR,
            rotationY: rotY - Math.PI / 2,
            baseY: terrainHeightAt(pxR, pzR),
          },
        );
        if (!prevAvePoleL && poles.some((p) => p.id === 'pp-l1')) {
          pushWire('pp-l1', pL);
        }
        if (!prevAvePoleR && poles.some((p) => p.id === 'pp-r1')) {
          pushWire('pp-r1', pR);
        }
        if (prevAvePoleL) pushWire(prevAvePoleL, pL);
        if (prevAvePoleR) pushWire(prevAvePoleR, pR);
        if (aveIdx % 4 === 0) pushWire(pL, pR);
        prevAvePoleL = pL;
        prevAvePoleR = pR;
      }
    }
    aveIdx += 1;
  }

  // Helper to split a continuous sidewalk span cleanly at street intersections so concrete never slices across asphalt
  const subtractIntervals = (
    start: number,
    end: number,
    gaps: Array<[number, number]>,
  ): Array<[number, number]> => {
    const sorted = [...gaps].sort((a, b) => a[0] - b[0]);
    const out: Array<[number, number]> = [];
    let cursor = start;
    for (const [gMin, gMax] of sorted) {
      if (gMax <= cursor) continue;
      if (gMin >= end) break;
      if (gMin - cursor > 1.2) {
        out.push([cursor, gMin]);
      }
      cursor = Math.max(cursor, gMax);
    }
    if (end - cursor > 1.2) {
      out.push([cursor, end]);
    }
    return out;
  };

  const ewCrossingGaps: Array<[number, number]> = BAIRRO_EW_STREETS.map((ez) => [ez - 3.7, ez + 3.7]);

  for (let sIdx = 0; sIdx < BAIRRO_NS_STREETS.length; sIdx++) {
    const sx = BAIRRO_NS_STREETS[sIdx];
    asphaltRoads.push({
      id: `bairro-ns-${sIdx}`,
      name: `Rua Secundária ${sIdx + 1}`,
      kind: 'asphalt',
      x: sx,
      z: 348,
      width: 7.4,
      length: 416,
      rotationY: 0,
      baseY: 2.0,
      followTerrain: true,
    });
    const zSpans = subtractIntervals(140, 556, ewCrossingGaps);
    for (let spIdx = 0; spIdx < zSpans.length; spIdx++) {
      const [z0, z1] = zSpans[spIdx];
      const zMid = (z0 + z1) * 0.5;
      const len = z1 - z0;
      sidewalks.push(
        {
          id: `bairro-ns-swL-${sIdx}-${spIdx}`,
          kind: 'sidewalk',
          x: sx - 4.55,
          z: zMid,
          width: 1.7,
          length: len,
          rotationY: 0,
          baseY: 2.0,
          followTerrain: true,
        },
        {
          id: `bairro-ns-swR-${sIdx}-${spIdx}`,
          kind: 'sidewalk',
          x: sx + 4.55,
          z: zMid,
          width: 1.7,
          length: len,
          rotationY: 0,
          baseY: 2.0,
          followTerrain: true,
        },
      );
    }

    let prevNsPole: string | null = null;
    for (let pz = 162; pz <= 532; pz += 38) {
      let adjPz = pz;
      for (const ez of BAIRRO_EW_STREETS) {
        if (Math.abs(adjPz - ez) < 6.4) {
          adjPz = adjPz <= ez ? ez - 6.8 : ez + 6.8;
        }
      }
      const pid = `bp-ns-${sIdx}-${pz}`;
      const px = sx + (sIdx % 2 === 0 ? -4.35 : 4.35);
      poles.push({
        id: pid,
        x: px,
        z: adjPz,
        rotationY: sIdx % 2 === 0 ? Math.PI / 2 : -Math.PI / 2,
        hasTransformer: pz === 314 && sIdx === 1,
        baseY: terrainHeightAt(px, adjPz),
      });
      if (prevNsPole) pushWire(prevNsPole, pid);
      prevNsPole = pid;
    }
  }

  for (let eIdx = 0; eIdx < BAIRRO_EW_STREETS.length; eIdx++) {
    const ez = BAIRRO_EW_STREETS[eIdx];
    asphaltRoads.push({
      id: `bairro-ew-${eIdx}`,
      name: `Travessa do Bairro ${eIdx + 1}`,
      kind: 'asphalt',
      x: 1,
      z: ez,
      width: 7.4,
      length: 306,
      rotationY: Math.PI / 2,
      baseY: 2.0,
      followTerrain: true,
    });
    for (const [sideSuffix, sz] of [
      ['swN', ez - 4.55],
      ['swS', ez + 4.55],
    ] as const) {
      const aveX = bairroMainAvenueCenterX(sz);
      const xGaps: Array<[number, number]> = [
        ...BAIRRO_NS_STREETS.map((sx): [number, number] => [sx - 3.7, sx + 3.7]),
        [aveX - 5.85, aveX + 5.85],
      ];
      const xSpans = subtractIntervals(-152, 154, xGaps);
      for (let spIdx = 0; spIdx < xSpans.length; spIdx++) {
        const [x0, x1] = xSpans[spIdx];
        sidewalks.push({
          id: `bairro-ew-${sideSuffix}-${eIdx}-${spIdx}`,
          kind: 'sidewalk',
          x: (x0 + x1) * 0.5,
          z: sz,
          width: 1.7,
          length: x1 - x0,
          rotationY: Math.PI / 2,
          baseY: 2.0,
          followTerrain: true,
        });
      }
    }
  }

  const bairroBecos: Array<{ x: number; zMin: number; zMax: number; id: string }> = [
    { id: 'bairro-beco-1', x: -94, zMin: 152, zMax: 220 },
    { id: 'bairro-beco-2', x: 96, zMin: 228, zMax: 296 },
    { id: 'bairro-beco-3', x: 96, zMin: 386, zMax: 462 },
    { id: 'bairro-beco-4', x: -94, zMin: 386, zMax: 462 },
    { id: 'bairro-beco-5', x: -34, zMin: 152, zMax: 220 },
    { id: 'bairro-beco-6', x: 34, zMin: 228, zMax: 296 },
    { id: 'bairro-beco-7', x: -34, zMin: 304, zMax: 378 },
    { id: 'bairro-beco-8', x: 34, zMin: 386, zMax: 462 },
    { id: 'bairro-beco-9', x: -34, zMin: 470, zMax: 544 },
    { id: 'bairro-beco-10', x: 96, zMin: 470, zMax: 544 },
  ];
  for (const beco of bairroBecos) {
    asphaltRoads.push({
      id: beco.id,
      name: 'Beco do Bairro',
      kind: 'alley',
      x: beco.x,
      z: (beco.zMin + beco.zMax) * 0.5,
      width: 3.1,
      length: beco.zMax - beco.zMin,
      rotationY: 0,
      baseY: 2.0,
      followTerrain: true,
    });
  }

  // East-West street utility poles & multi-span overhead wiring across Bairro intersections (Photos 2, 3, 4)
  const ewPoleXs = [-144, -94, -32, 34, 96, 144];
  const bairroPolesByEw: string[][] = [];
  for (let eIdx = 0; eIdx < BAIRRO_EW_STREETS.length; eIdx++) {
    const ez = BAIRRO_EW_STREETS[eIdx];
    const rowIds: string[] = [];
    for (let xIdx = 0; xIdx < ewPoleXs.length; xIdx++) {
      const px = ewPoleXs[xIdx];
      // Skip if right inside Avenida Brasil or NS street intersection
      if (Math.abs(px - bairroMainAvenueCenterX(ez)) < 9.0) continue;
      if (BAIRRO_NS_STREETS.some((sx) => Math.abs(px - sx) < 6.2)) continue;
      const side = (eIdx + xIdx) % 2 === 0 ? -1 : 1;
      const pz = ez + side * 4.35;
      const pid = `bp-ew-${eIdx}-${xIdx}`;
      poles.push({
        id: pid,
        x: px,
        z: pz,
        rotationY: side < 0 ? 0 : Math.PI,
        hasTransformer: (eIdx + xIdx) % 5 === 2,
        baseY: terrainHeightAt(px, pz),
      });
      rowIds.push(pid);
    }
    bairroPolesByEw.push(rowIds);
  }

  // Connect EW poles cleanly to nearest NS / Avenida poles (strictly <= 65m per span)
  const poleByIdLocal = new Map<string, PoleSpec>();
  for (const p of poles) {
    if (p.id.startsWith('bp-')) poleByIdLocal.set(p.id, p);
  }
  const allBairroPoles = [...poleByIdLocal.values()];
  for (let eIdx = 0; eIdx < bairroPolesByEw.length; eIdx++) {
    const rowIds = bairroPolesByEw[eIdx];
    for (let i = 0; i < rowIds.length; i++) {
      const cur = poleByIdLocal.get(rowIds[i]);
      if (!cur) continue;
      // Wire to nearest 2 neighboring Bairro poles within 58m on different X so EW streets have realistic overhead lines
      const neighbors = allBairroPoles
        .filter((other) => other.id !== cur.id && Math.hypot(other.x - cur.x, other.z - cur.z) <= 56)
        .sort(
          (a, b) =>
            Math.hypot(a.x - cur.x, a.z - cur.z) - Math.hypot(b.x - cur.x, b.z - cur.z),
        );
      let linked = 0;
      for (const nb of neighbors) {
        const dist = Math.hypot(nb.x - cur.x, nb.z - cur.z);
        if (dist < 10) continue;
        pushWire(cur.id, nb.id);
        linked++;
        if (linked >= 2) break;
      }
    }
  }

  // =========================================================================
  // 2. CAMPINHO DO BAIRRO (ENCLOSED NEIGHBORHOOD SOCCER FIELD)
  // =========================================================================
  const cb = CAMPINHO_BAIRRO_BOUNDS;
  const campCenterX = (cb.minX + cb.maxX) * 0.5;
  const campCenterZ = (cb.minZ + cb.maxZ) * 0.5;
  const campW = cb.maxX - cb.minX;
  const campL = cb.maxZ - cb.minZ;

  props.push(
    {
      id: 'prop-campinho-bairro-field',
      kind: 'soccer_field',
      x: campCenterX,
      z: campCenterZ,
      baseY: 2.0,
      rotationY: 0,
      scale: 1,
      width: campW - 2.0,
      length: campL - 2.0,
    },
    {
      id: 'prop-campinho-bairro-goal-n',
      kind: 'soccer_goal',
      x: campCenterX,
      z: cb.minZ + 3.2,
      baseY: 2.0,
      rotationY: Math.PI / 2,
      scale: 1,
    },
    {
      id: 'prop-campinho-bairro-goal-s',
      kind: 'soccer_goal',
      x: campCenterX,
      z: cb.maxZ - 3.2,
      baseY: 2.0,
      rotationY: -Math.PI / 2,
      scale: 1,
    },
    {
      id: 'prop-campinho-bairro-bench-1',
      kind: 'bench',
      x: cb.maxX - 2.5,
      z: campCenterZ - 6.0,
      baseY: 2.0,
      rotationY: -Math.PI / 2,
      scale: 1,
    },
    {
      id: 'prop-campinho-bairro-bench-2',
      kind: 'bench',
      x: cb.maxX - 2.5,
      z: campCenterZ + 6.0,
      baseY: 2.0,
      rotationY: -Math.PI / 2,
      scale: 1,
    },
  );

  walls.push(
    {
      id: 'wall-cb-n',
      x: campCenterX,
      z: cb.minZ,
      baseY: 2.0,
      length: campW,
      height: 1.9,
      thickness: 0.3,
      rotationY: 0,
      style: 'tijolo',
      color: '#b85b44',
      hasGate: false,
    },
    {
      id: 'wall-cb-s',
      x: campCenterX,
      z: cb.maxZ,
      baseY: 2.0,
      length: campW,
      height: 1.9,
      thickness: 0.3,
      rotationY: 0,
      style: 'tijolo',
      color: '#b85b44',
      hasGate: false,
    },
    {
      id: 'wall-cb-w',
      x: cb.minX,
      z: campCenterZ,
      baseY: 2.0,
      length: campL,
      height: 2.1,
      thickness: 0.3,
      rotationY: Math.PI / 2,
      style: 'alvenaria',
      color: '#d8cfc0',
      hasGate: false,
    },
    {
      id: 'wall-cb-e',
      x: cb.maxX,
      z: campCenterZ,
      baseY: 2.0,
      length: campL,
      height: 1.9,
      thickness: 0.3,
      rotationY: Math.PI / 2,
      style: 'grade',
      color: '#334155',
      hasGate: true,
    },
  );

  // =========================================================================
  // 3. DENSE BRAZILIAN NEIGHBORHOOD HOUSES, WALLS & GATES
  // =========================================================================
  let bHouseSeq = 0;
  let bWallSeq = 0;

  const isClearOfBairroBecos = (
    hx: number,
    hz: number,
    hw: number,
    hd: number,
  ): boolean => {
    for (const beco of bairroBecos) {
      if (
        hz + hd > beco.zMin - 0.6 &&
        hz - hd < beco.zMax + 0.6 &&
        Math.abs(hx - beco.x) < hw + 1.85
      ) {
        return false;
      }
    }
    return true;
  };

  const tryPlaceBairroHouse = (
    hx: number,
    hz: number,
    w: number,
    d: number,
    rotY: number,
    allowTightGap: boolean,
    isCommercialFront = false,
  ): boolean => {
    const isRot90 = Math.abs(Math.sin(rotY)) > 0.7;
    const hw = (isRot90 ? d : w) * 0.5;
    const hd = (isRot90 ? w : d) * 0.5;
    if (hz + hd > 572) return false;
    if (!isClearOfBairroStreets(hx, hz, hw + 0.25, hd + 0.25)) return false;
    if (!isClearOfBairroBecos(hx, hz, hw, hd)) return false;

    const minGap = allowTightGap ? 0.06 : 0.45;
    if (overlapsExpHouse(hx, hz, hw, hd, minGap)) return false;

    const storiesRoll = rand();
    const stories: 1 | 2 | 3 =
      storiesRoll < 0.40 ? 1 : storiesRoll < 0.87 ? 2 : 3;
    const height = stories === 1 ? 3.2 + rand() * 0.55 : 2.9 + rand() * 0.36;

    const roofRoll = rand();
    const roofStyle: HouseSpec['roofStyle'] =
      roofRoll < 0.39
        ? 'colonial'
        : roofRoll < 0.70
          ? 'laje'
          : roofRoll < 0.88
            ? 'brasilit'
            : 'platibanda';

    let styleVariant: HouseSpec['styleVariant'];
    if (isCommercialFront && rand() < 0.48) {
      const commRoll = rand();
      styleVariant = commRoll < 0.44 ? 'comercio' : commRoll < 0.78 ? 'mercadinho' : 'bar';
    } else if (allowTightGap) {
      const tightRoll = rand();
      styleVariant =
        stories >= 2
          ? tightRoll < 0.45
            ? 'sobrado_varanda'
            : 'sobrado'
          : tightRoll < 0.55
            ? 'geminada'
            : 'vila';
    } else {
      styleVariant =
        stories >= 2
          ? rand() < 0.52
            ? 'sobrado_varanda'
            : 'sobrado'
          : rand() < 0.58
            ? 'terrea'
            : 'puxadinho';
    }

    const isWalkable =
      roofStyle === 'laje' && stories <= 2 && rand() < 0.14;

    const houseSpec: HouseSpec = {
      id: `bh-${bHouseSeq++}`,
      x: hx,
      z: hz,
      baseY: terrainHeightAt(hx, hz),
      width: w,
      depth: d,
      height,
      rotationY: rotY,
      wallColor: BAIRRO_FACADE_COLORS[Math.floor(rand() * BAIRRO_FACADE_COLORS.length)],
      trimColor: BAIRRO_TRIM_COLORS[Math.floor(rand() * BAIRRO_TRIM_COLORS.length)],
      accentColor: BAIRRO_ACCENT_COLORS[Math.floor(rand() * BAIRRO_ACCENT_COLORS.length)],
      roofStyle,
      stories,
      hasWaterTank: rand() < 0.68,
      hasAwning: styleVariant === 'comercio' || styleVariant === 'bar' || styleVariant === 'mercadinho',
      hasBalcony: stories >= 2 && rand() < 0.52,
      isBrickExposed: rand() < 0.16,
      isWalkableLaje: isWalkable,
      hasLadder: isWalkable,
      ladderSide: 'back',
      styleVariant,
      hasGarage: !isCommercialFront && styleVariant !== 'comercio' && styleVariant !== 'bar' && rand() < 0.44,
      hasVeranda: !isCommercialFront && stories === 1 && rand() < 0.36,
      hasAntenna: rand() < 0.46,
      region: 'bairro',
    };
    houses.push(houseSpec);
    registerExpHouse(hx, hz, hw, hd);
    return true;
  };

  // Continuous Avenue Frontage (shops, townhouses, and sobrados flanking Avenida Brasil)
  for (let z = 122; z <= 562; z += 6.9) {
    const cx = bairroMainAvenueCenterX(z);
    const dx = bairroMainAvenueCenterX(z + 4) - bairroMainAvenueCenterX(z - 4);
    const aveRot = Math.atan2(dx, 8);

    for (const side of [-1, 1] as const) {
      const lotW = 5.6 + rand() * 2.2;
      const lotD = 7.2 + rand() * 2.6;
      const setback = rand() < 0.65 ? 8.35 : 9.4;
      const offsetDist = setback + lotD * 0.5;
      const hx = cx + side * offsetDist;
      const rot = side === -1 ? Math.PI / 2 + aveRot * 0.5 : -Math.PI / 2 + aveRot * 0.5;
      tryPlaceBairroHouse(hx, z, lotW, lotD, rot, true, true);
    }
  }

  const blockXSpans: Array<[number, number]> = [
    [-162, -130],
    [-118, -70],
    [-58, 58],
    [72, 120],
    [132, 168],
  ];
  const blockZSpans: Array<[number, number]> = [
    [118, 142],
    [154, 218],
    [230, 294],
    [306, 376],
    [388, 460],
    [472, 542],
  ];

  // Street-facing residential walls + metal gates (Photo 4 / bairro5) & dense block infill
  for (const [bx0, bx1] of blockXSpans) {
    for (const [bz0, bz1] of blockZSpans) {
      // North & South EW street-facing house rows with varied setbacks & contiguous front walls/gates
      for (const zEdgeBase of [bz0 + 3.8, bz1 - 3.8]) {
        const isNorthFace = zEdgeBase < (bz0 + bz1) * 0.5;
        const rot = isNorthFace ? Math.PI : 0;
        let xCursor = bx0 + 3.2;
        while (xCursor < bx1 - 3.0) {
          const w = 5.0 + rand() * 3.0;
          const d = 6.6 + rand() * 2.6;
          const tight = rand() < 0.56;
          const setback = tight ? 0.35 : 1.35 + rand() * 0.65;
          const hz = isNorthFace
            ? bz0 + d * 0.5 + setback
            : bz1 - d * 0.5 - setback;
          const placed = tryPlaceBairroHouse(xCursor, hz, w, d, rot, tight, rand() < 0.14);
          if (placed && (!tight || rand() < 0.55)) {
            const wallZ = isNorthFace ? bz0 - 0.08 : bz1 + 0.08;
            if (
              isClearOfBairroStreets(xCursor, wallZ, w * 0.48, 0.22) &&
              isClearOfBairroBecos(xCursor, wallZ, w * 0.48, 0.22)
            ) {
              const wallStyleRand = rand();
              walls.push({
                id: `bw-${bWallSeq++}`,
                x: xCursor,
                z: wallZ,
                baseY: terrainHeightAt(xCursor, wallZ),
                length: w * 0.96,
                height: 1.55 + rand() * 0.55,
                thickness: 0.24,
                rotationY: 0,
                style:
                  wallStyleRand < 0.52
                    ? 'alvenaria'
                    : wallStyleRand < 0.88
                      ? 'grade'
                      : 'tijolo',
                color: BAIRRO_FACADE_COLORS[Math.floor(rand() * 6)],
                hasGate: rand() < 0.78,
              });
            }
          }
          xCursor += w + (tight ? 0.12 + rand() * 0.28 : 0.65 + rand() * 0.95);
        }
      }

      // West & East NS street-facing house rows with front muros & gates
      let zEdgeCursor = bz0 + 11.2;
      while (zEdgeCursor <= bz1 - 11.2) {
        const w = 5.2 + rand() * 2.6;
        const d = 6.6 + rand() * 2.4;
        for (const xEdgeKind of ['west', 'east'] as const) {
          const isWest = xEdgeKind === 'west';
          const rot = isWest ? -Math.PI / 2 : Math.PI / 2;
          const tight = rand() < 0.58;
          const setback = tight ? 0.35 : 1.25 + rand() * 0.65;
          const hx = isWest ? bx0 + d * 0.5 + setback : bx1 - d * 0.5 - setback;
          const placed = tryPlaceBairroHouse(hx, zEdgeCursor, w, d, rot, tight, rand() < 0.16);
          if (placed && (!tight || rand() < 0.50)) {
            const wallX = isWest ? bx0 - 0.08 : bx1 + 0.08;
            if (isClearOfBairroStreets(wallX, zEdgeCursor, 0.22, w * 0.48)) {
              const wallStyleRand = rand();
              walls.push({
                id: `bw-${bWallSeq++}`,
                x: wallX,
                z: zEdgeCursor,
                baseY: terrainHeightAt(wallX, zEdgeCursor),
                length: w * 0.96,
                height: 1.55 + rand() * 0.55,
                thickness: 0.24,
                rotationY: Math.PI / 2,
                style:
                  wallStyleRand < 0.52
                    ? 'alvenaria'
                    : wallStyleRand < 0.88
                      ? 'grade'
                      : 'tijolo',
                color: BAIRRO_FACADE_COLORS[Math.floor(rand() * 6)],
                hasGate: rand() < 0.76,
              });
            }
          }
        }
        zEdgeCursor += w + 0.55 + rand() * 0.85;
      }

      // Dense interior block rows & beco-facing townhouses (eliminates hollow block interiors!)
      if (bx1 - bx0 >= 32) {
        const innerStepZ = 8.4;
        for (let z = bz0 + 11.5; z <= bz1 - 11.5; z += innerStepZ) {
          for (let ix = bx0 + 12.0; ix <= bx1 - 12.0; ix += 8.6) {
            if (rand() < 0.84) {
              const rot = (Math.floor(rand() * 4) * Math.PI) / 2;
              tryPlaceBairroHouse(
                ix + (rand() - 0.5) * 1.4,
                z + (rand() - 0.5) * 1.2,
                5.2 + rand() * 2.4,
                5.8 + rand() * 2.2,
                rot,
                rand() < 0.62,
                false,
              );
            }
          }
        }
      }
    }
  }

  // Sidewalk & Yard Trees across Bairro (Images 1, 3, 4: trees framing streets & yards without blocking traffic)
  let bTreeSeq = 0;
  const placedBairroTrees: Array<{ x: number; z: number }> = [];
  const pushBairroTreeIfClear = (tx: number, tz: number, scaleMin: number, scaleMax: number) => {
    if (!isClearOfBairroStreets(tx, tz, 1.15, 1.15)) return;
    if (!isClearOfBairroBecos(tx, tz, 1.0, 1.0)) return;
    if (overlapsExpHouse(tx, tz, 1.15, 1.15, 0.35)) return;
    for (let i = 0; i < placedBairroTrees.length; i++) {
      if (Math.hypot(placedBairroTrees[i].x - tx, placedBairroTrees[i].z - tz) < 7.5) {
        return;
      }
    }
    const kindRoll = rand();
    const kind: TreeSpec['kind'] = kindRoll < 0.56 ? 'mango' : kindRoll < 0.86 ? 'ipe' : 'palm';
    placedBairroTrees.push({ x: tx, z: tz });
    trees.push({
      id: `t-bairro-${bTreeSeq++}`,
      x: tx,
      z: tz,
      kind,
      scale: scaleMin + rand() * (scaleMax - scaleMin),
      rotationY: rand() * Math.PI * 2,
      baseY: terrainHeightAt(tx, tz),
    });
  };

  // Curated street-edge planter trees along Bairro block edges & Avenida Brasil shoulders
  for (const [bx0, bx1] of blockXSpans) {
    for (const [bz0, bz1] of blockZSpans) {
      for (const tx of [bx0 + 2.2, (bx0 + bx1) * 0.5, bx1 - 2.2]) {
        if (rand() < 0.65) pushBairroTreeIfClear(tx, bz0 - 0.5, 0.78, 1.08);
        if (rand() < 0.65) pushBairroTreeIfClear(tx, bz1 + 0.5, 0.78, 1.08);
      }
      for (const tz of [bz0 + 18, bz1 - 18]) {
        if (rand() < 0.6) pushBairroTreeIfClear(bx0 - 0.5, tz, 0.78, 1.05);
        if (rand() < 0.6) pushBairroTreeIfClear(bx1 + 0.5, tz, 0.78, 1.05);
      }
    }
  }
  // Courtyard & outer green pocket trees
  for (let i = 0; i < 160; i++) {
    const tx = (rand() - 0.5) * 336;
    const tz = 122 + rand() * 442;
    pushBairroTreeIfClear(tx, tz, 0.82, 1.24);
  }

  props.push(
    {
      id: 'prop-bairro-bus-1',
      kind: 'bus_stop',
      x: bairroMainAvenueCenterX(210) + 7.6,
      z: 210,
      baseY: 2.0,
      rotationY: -Math.PI / 2,
      scale: 1,
    },
    {
      id: 'prop-bairro-bus-2',
      kind: 'bus_stop',
      x: bairroMainAvenueCenterX(420) - 7.6,
      z: 420,
      baseY: 2.0,
      rotationY: Math.PI / 2,
      scale: 1,
    },
    {
      id: 'prop-bairro-watertower',
      kind: 'water_tower',
      x: -146,
      z: 344,
      baseY: terrainHeightAt(-146, 344),
      rotationY: 0,
      scale: 1.05,
    },
    {
      id: 'prop-bairro-bin-1',
      kind: 'trash_bin',
      x: bairroMainAvenueCenterX(182) - 7.4,
      z: 182,
      baseY: terrainHeightAt(bairroMainAvenueCenterX(182) - 7.4, 182),
      rotationY: 0,
      scale: 1.0,
    },
    {
      id: 'prop-bairro-bin-2',
      kind: 'trash_bin',
      x: bairroMainAvenueCenterX(344) + 7.4,
      z: 344,
      baseY: terrainHeightAt(bairroMainAvenueCenterX(344) + 7.4, 344),
      rotationY: 0,
      scale: 1.0,
    },
  );

  // =========================================================================
  // 4. ESTRADA DO FESTIVAL (2,100m SCENIC JOURNEY ROAD: z = 580..2680)
  // =========================================================================
  const roadStep = 16;
  let prevRoadPole: string | null = null;
  let roadSegIdx = 0;

  const isNearAnyPlantation = (x: number, z: number, padM: number): boolean => {
    for (let i = 0; i < PLANTATION_PLOTS.length; i++) {
      const p = PLANTATION_PLOTS[i];
      if (
        Math.abs(x - p.centerX) <= p.width * 0.5 + padM &&
        Math.abs(z - p.centerZ) <= p.length * 0.5 + padM
      ) {
        return true;
      }
    }
    return false;
  };

  const canPlaceRuralHouse = (
    hx: number,
    hz: number,
    hw: number,
    hd: number,
    rotY: number,
  ): { ok: boolean; baseY: number } => {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    let minY = Infinity;
    let maxY = -Infinity;
    const sampleOffsets: Array<[number, number]> = [
      [0, 0],
      [-hw - 0.8, -hd - 0.8],
      [hw + 0.8, -hd - 0.8],
      [-hw - 0.8, hd + 0.8],
      [hw + 0.8, hd + 0.8],
    ];
    for (const [lx, lz] of sampleOffsets) {
      const wx = hx + lx * cos + lz * sin;
      const wz = hz - lx * sin + lz * cos;
      if (isNearAnyPlantation(wx, wz, 4.5)) return { ok: false, baseY: 0 };
      if (perpRoadDist(wx, wz, scenicRoadCenterX) < 7.2) return { ok: false, baseY: 0 };
      const y = terrainHeightAt(wx, wz);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const centerRoadY = scenicRoadHeightY(hz);
    if (maxY - minY > 1.35 || maxY - centerRoadY > 4.2 || centerRoadY - minY > 2.5) {
      return { ok: false, baseY: 0 };
    }
    return { ok: true, baseY: terrainHeightAt(hx, hz) };
  };

  for (let z = ROAD_Z_START; z < ROAD_Z_END; z += roadStep) {
    const zNext = Math.min(ROAD_Z_END, z + roadStep);
    const zMid = (z + zNext) * 0.5;
    const x0 = scenicRoadCenterX(z);
    const x1 = scenicRoadCenterX(zNext);
    const xm = (x0 + x1) * 0.5;
    const dx = x1 - x0;
    const dz = zNext - z;
    const segLen = Math.hypot(dx, dz) + 1.0;
    const rotY = Math.atan2(dx, dz);
    const yMid = scenicRoadHeightY(zMid);

    asphaltRoads.push({
      id: `estrada-seg-${roadSegIdx}`,
      name: 'Estrada do Festival',
      kind: 'asphalt',
      x: xm,
      z: zMid,
      width: 8.8,
      length: segLen,
      rotationY: rotY,
      baseY: yMid,
      followTerrain: true,
    });

    // Utility poles running tightly along the right shoulder every 2 segments (~32m)
    if (roadSegIdx % 2 === 0 && z < ROAD_Z_END - 16) {
      const perpX = Math.cos(rotY);
      const perpZ = -Math.sin(rotY);
      const px = xm + perpX * 6.3;
      const pz = zMid + perpZ * 6.3;
      const pid = `ep-road-${roadSegIdx}`;
      poles.push({
        id: pid,
        x: px,
        z: pz,
        rotationY: rotY - Math.PI / 2,
        hasTransformer: roadSegIdx % 12 === 0,
        baseY: terrainHeightAt(px, pz),
      });
      if (!prevRoadPole && prevAvePoleR) {
        const lastAve = poles.find((p) => p.id === prevAvePoleR);
        if (lastAve && Math.hypot(lastAve.x - px, lastAve.z - pz) <= 68) {
          pushWire(prevAvePoleR, pid);
        }
      }
      if (prevRoadPole) pushWire(prevRoadPole, pid);
      prevRoadPole = pid;
    }

    // Varied rural buildings placed cleanly off asphalt, off plantations, and on gentle terrain
    if (roadSegIdx % 8 === 3 && z > 660 && z < ROAD_Z_END - 110) {
      const side = roadSegIdx % 16 === 3 ? -1 : 1;
      const perpX = Math.cos(rotY);
      const perpZ = -Math.sin(rotY);
      const isBarn = z >= 1080 && z <= 1620 && roadSegIdx % 16 === 11;
      const wHouse = isBarn ? 10.2 : 7.6;
      const dHouse = isBarn ? 8.2 : 6.4;
      const houseRot = rotY + (side === -1 ? Math.PI / 2 : -Math.PI / 2);

      let placedAt: { x: number; z: number; baseY: number } | null = null;
      for (const latOffset of [14.2, 12.2, 16.2]) {
        const cx = xm + perpX * side * latOffset;
        const cz = zMid + perpZ * side * latOffset;
        const check = canPlaceRuralHouse(cx, cz, wHouse * 0.5, dHouse * 0.5, houseRot);
        if (check.ok) {
          placedAt = { x: cx, z: cz, baseY: check.baseY };
          break;
        }
      }

      if (placedAt) {
        const isVenda = !isBarn && roadSegIdx % 2 === 1;
        houses.push({
          id: `road-house-${roadSegIdx}`,
          x: placedAt.x,
          z: placedAt.z,
          baseY: placedAt.baseY,
          width: wHouse,
          depth: dHouse,
          height: isBarn ? 3.8 : 3.3,
          rotationY: houseRot,
          wallColor: isBarn
            ? '#d9cdb8'
            : BAIRRO_FACADE_COLORS[(roadSegIdx * 3) % BAIRRO_FACADE_COLORS.length],
          trimColor: '#f1f5f9',
          accentColor: isBarn ? '#7c2d12' : '#92400e',
          roofStyle: isBarn ? 'brasilit' : roadSegIdx % 2 === 0 ? 'colonial' : 'brasilit',
          stories: 1,
          hasWaterTank: !isBarn,
          hasAwning: isVenda,
          styleVariant: isBarn ? 'galpao' : isVenda ? 'bar' : 'terrea',
          hasVeranda: !isBarn,
          region: 'road',
        });

        if (isBarn) {
          const wtx = placedAt.x + perpX * side * 8.2;
          const wtz = placedAt.z + perpZ * side * 8.2;
          if (!isNearAnyPlantation(wtx, wtz, 3.0)) {
            props.push({
              id: `prop-road-wt-${roadSegIdx}`,
              kind: 'water_tower',
              x: wtx,
              z: wtz,
              baseY: terrainHeightAt(wtx, wtz),
              rotationY: 0,
              scale: 0.9,
            });
          }
        }
      }
    }

    // Wooden roadside pasture fences split into 4.5m terrain-following segments
    if (roadSegIdx % 4 === 0 && z > 630 && z < 1660) {
      const side = roadSegIdx % 8 === 0 ? 1 : -1;
      const perpX = Math.cos(rotY);
      const perpZ = -Math.sin(rotY);
      const fwdX = Math.sin(rotY);
      const fwdZ = Math.cos(rotY);
      const baseX = xm + perpX * side * 8.2;
      const baseZ = zMid + perpZ * side * 8.2;
      const fenceRot = rotY + Math.PI / 2;
      for (let sub = 0; sub < 3; sub++) {
        const off = (sub - 1) * 4.5;
        const wx = baseX + fwdX * off;
        const wz = baseZ + fwdZ * off;
        if (isNearAnyPlantation(wx, wz, 2.0)) continue;
        walls.push({
          id: `road-fence-${roadSegIdx}-${sub}`,
          x: wx,
          z: wz,
          baseY: terrainHeightAt(wx, wz),
          length: 4.5,
          height: 1.05,
          thickness: 0.22,
          rotationY: fenceRot,
          style: 'madeira',
          color: '#8c5a32',
          hasGate: false,
        });
      }
    }

    roadSegIdx += 1;
  }

  // Farmstead fences & crate stacks near plantation plots (segmented to follow terrain)
  for (let i = 0; i < PLANTATION_PLOTS.length; i++) {
    const p = PLANTATION_PLOTS[i];
    const sideSign = p.centerX > scenicRoadCenterX(p.centerZ) ? 1 : -1;
    const fenceX = p.centerX - sideSign * (p.width * 0.5 + 1.5);
    const totalLen = Math.min(48, p.length * 0.78);
    const segCount = Math.max(2, Math.round(totalLen / 4.5));
    const subLen = totalLen / segCount;
    for (let s = 0; s < segCount; s++) {
      const sz = p.centerZ - totalLen * 0.5 + (s + 0.5) * subLen;
      walls.push({
        id: `plant-fence-${p.id}-${s}`,
        x: fenceX,
        z: sz,
        baseY: terrainHeightAt(fenceX, sz),
        length: subLen,
        height: 1.0,
        thickness: 0.2,
        rotationY: Math.PI / 2,
        style: 'madeira',
        color: '#7c4e2a',
        hasGate: false,
      });
    }
    props.push({
      id: `plant-crates-${p.id}`,
      kind: 'crate_stack',
      x: fenceX - sideSign * 2.2,
      z: p.centerZ + 4,
      baseY: terrainHeightAt(fenceX - sideSign * 2.2, p.centerZ + 4),
      rotationY: 0.3,
      scale: 1.05,
    });
  }

  // Countryside pasture trees + tight closed forest corridor in Corredor da Mata (z = 1620..2160)
  let roadTreeSeq = 0;
  for (let i = 0; i < 680; i++) {
    const tz = ROAD_Z_START + 20 + rand() * (ROAD_Z_END - ROAD_Z_START - 40);
    const cx = scenicRoadCenterX(tz);
    const side = rand() < 0.5 ? -1 : 1;

    // Dense closed forest corridor in z ∈ [1620, 2160]: pull trees tightly to shoulders (9.2m..98m)
    const inCorridor = tz >= 1620 && tz <= 2160;
    const dist = inCorridor ? 9.2 + rand() * 90 : 18 + rand() * 185;
    const tx = cx + side * dist;

    // Keep agricultural plantation beds clear of random tall trees
    if (isNearAnyPlantation(tx, tz, 3.0)) continue;
    if (perpRoadDist(tx, tz, scenicRoadCenterX) < 8.5) continue;

    const ty = terrainHeightAt(tx, tz);
    const slope = Math.max(
      Math.abs(terrainHeightAt(tx + 2.5, tz) - ty),
      Math.abs(terrainHeightAt(tx - 2.5, tz) - ty),
      Math.abs(terrainHeightAt(tx, tz + 2.5) - ty),
      Math.abs(terrainHeightAt(tx, tz - 2.5) - ty),
    );
    if (slope > 1.38 || (Math.abs(tx - cx) > 135 && slope > 1.15)) continue;

    const kindRoll = rand();
    const kind: TreeSpec['kind'] =
      inCorridor
        ? kindRoll < 0.68
          ? 'mango'
          : kindRoll < 0.92
            ? 'ipe'
            : 'palm'
        : kindRoll < 0.56
          ? 'mango'
          : kindRoll < 0.86
            ? 'ipe'
            : 'palm';

    trees.push({
      id: `t-road-${roadTreeSeq++}`,
      x: tx,
      z: tz,
      kind,
      scale: inCorridor ? 1.05 + rand() * 0.9 : 0.9 + rand() * 0.85,
      rotationY: rand() * Math.PI * 2,
      baseY: ty,
    });
  }

  // =========================================================================
  // 5. FESTIVAL DE PIPAS (z = 2680..3140) & MATA DO FESTIVAL (z = 3140..3740)
  // =========================================================================

  // Entry asphalt tongue into Festival parking zone + clean connected dirt loops into Mata
  asphaltRoads.push({
    id: 'festival-entry-apron',
    name: 'Chegada ao Festival',
    kind: 'asphalt',
    x: 0,
    z: FESTIVAL_Z_START + 30,
    width: 11.0,
    length: 66,
    rotationY: 0,
    baseY: 18.0,
    followTerrain: true,
  });

  // Dirt festival roads framing parking lot, open kite arena, Barraca de Bambu & Mata entry
  dirtRoads.push(
    {
      id: 'festival-dirt-parking-e',
      name: 'Estacionamento do Festival',
      kind: 'dirt',
      x: -44,
      z: 2736,
      width: 58,
      length: 66,
      rotationY: 0,
      baseY: 18.0,
      followTerrain: true,
    },
    {
      id: 'festival-dirt-parking-w',
      name: 'Estacionamento do Festival',
      kind: 'dirt',
      x: 44,
      z: 2736,
      width: 58,
      length: 66,
      rotationY: 0,
      baseY: 18.0,
      followTerrain: true,
    },
    {
      id: 'festival-dirt-main',
      name: 'Estrada de Terra do Festival',
      kind: 'dirt',
      x: -54,
      z: 2936,
      width: 6.4,
      length: 344,
      rotationY: 0,
      baseY: 18.0,
      followTerrain: true,
    },
    {
      id: 'festival-dirt-east',
      name: 'Acesso Leste do Festival',
      kind: 'dirt',
      x: 54,
      z: 2936,
      width: 6.4,
      length: 344,
      rotationY: 0,
      baseY: 18.0,
      followTerrain: true,
    },
    {
      id: 'festival-dirt-cross-s',
      name: 'Alameda das Barracas',
      kind: 'dirt',
      x: 0,
      z: 3102,
      width: 7.4,
      length: 116,
      rotationY: Math.PI / 2,
      baseY: 18.0,
      followTerrain: true,
    },
    {
      id: 'festival-dirt-to-mata',
      name: 'Entrada da Mata',
      kind: 'dirt',
      x: 0,
      z: 3122,
      width: 5.2,
      length: 44,
      rotationY: 0,
      baseY: 18.0,
      followTerrain: true,
    },
  );

  // Winding dirt footpath trails leading cleanly from z = 3140 into Mata do Festival
  for (let z = MATA_Z_START; z < MATA_Z_END - 70; z += 22) {
    const z1 = z + 22;
    const xm0 = Math.sin((z - MATA_Z_START) * 0.017) * 30.0;
    const xm1 = Math.sin((z1 - MATA_Z_START) * 0.017) * 30.0;
    const xm = (xm0 + xm1) * 0.5;
    const dx = xm1 - xm0;
    dirtRoads.push({
      id: `mata-trail-${z}`,
      name: 'Trilha da Mata',
      kind: 'dirt',
      x: xm,
      z: (z + z1) * 0.5,
      width: 4.4,
      length: Math.hypot(dx, 22) + 0.8,
      rotationY: Math.atan2(dx, 22),
      baseY: terrainHeightAt(xm, (z + z1) * 0.5),
      followTerrain: true,
    });
  }

  // Scattered ipe & framing trees around outer Festival ridges (slope-checked, central sky stays wide open!)
  let festTreeSeq = 0;
  for (let i = 0; i < 160; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const tx = side * (96 + rand() * 140);
    const tz = FESTIVAL_Z_START + 25 + rand() * (FESTIVAL_Z_END - FESTIVAL_Z_START - 45);
    const ty = terrainHeightAt(tx, tz);
    const slope = Math.max(
      Math.abs(terrainHeightAt(tx + 2.5, tz) - ty),
      Math.abs(terrainHeightAt(tx - 2.5, tz) - ty),
      Math.abs(terrainHeightAt(tx, tz + 2.5) - ty),
      Math.abs(terrainHeightAt(tx, tz - 2.5) - ty),
    );
    if (slope > 1.75) continue;
    const kind: TreeSpec['kind'] = rand() < 0.45 ? 'ipe' : rand() < 0.85 ? 'mango' : 'palm';
    trees.push({
      id: `t-fest-${festTreeSeq++}`,
      x: tx,
      z: tz,
      kind,
      scale: 0.9 + rand() * 0.8,
      rotationY: rand() * Math.PI * 2,
      baseY: ty,
    });
  }
  trees.push(
    {
      id: 't-fest-ipe-hero-1',
      x: -28,
      z: 2860,
      kind: 'ipe',
      scale: 1.35,
      rotationY: 0.6,
      baseY: terrainHeightAt(-28, 2860),
    },
    {
      id: 't-fest-ipe-hero-2',
      x: 30,
      z: 2980,
      kind: 'ipe',
      scale: 1.25,
      rotationY: 2.1,
      baseY: terrainHeightAt(30, 2980),
    },
  );

  // Dense, rich, varied Mata do Festival woods (z = 3148..3726) with natural spacing & walkable corridors
  const clearings = [
    { x: -16, z: MATA_Z_START + 165, r: 9.5 },
    { x: 20, z: MATA_Z_START + 390, r: 9.5 },
  ];
  const mataGrid = new Map<string, Array<{ x: number; z: number }>>();
  const mataCellSize = 4.0;
  const hasNearbyMataTrunk = (px: number, pz: number, minSpacing: number): boolean => {
    const gx = Math.floor(px / mataCellSize);
    const gz = Math.floor(pz / mataCellSize);
    const rSq = minSpacing * minSpacing;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = mataGrid.get(`${gx + dx},${gz + dz}`);
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const t = bucket[k];
          const ddx = t.x - px;
          const ddz = t.z - pz;
          if (ddx * ddx + ddz * ddz < rSq) return true;
        }
      }
    }
    return false;
  };
  const registerMataTrunk = (px: number, pz: number) => {
    const key = `${Math.floor(px / mataCellSize)},${Math.floor(pz / mataCellSize)}`;
    const list = mataGrid.get(key);
    if (list) {
      list.push({ x: px, z: pz });
    } else {
      mataGrid.set(key, [{ x: px, z: pz }]);
    }
  };

  let mataTreeSeq = 0;
  for (let i = 0; i < 4200 && mataTreeSeq < 1720; i++) {
    const innerCore = i < 2900;
    const tx = innerCore ? (rand() - 0.5) * 260 : (rand() - 0.5) * 430;
    const tz = MATA_Z_START + 10 + rand() * (MATA_Z_END - MATA_Z_START - 26);

    if (Math.hypot(tx - BAMBOO_SHOP_ANCHOR.x, tz - BAMBOO_SHOP_ANCHOR.z) < 18) continue;

    const trailX = Math.sin((tz - MATA_Z_START) * 0.017) * 30.0;
    if (Math.abs(tx - trailX) < 3.8) continue;

    if (clearings.some((c) => Math.hypot(tx - c.x, tz - c.z) < c.r)) continue;
    if (hasNearbyMataTrunk(tx, tz, 3.3)) continue;

    const ty = terrainHeightAt(tx, tz);
    const slope = Math.max(
      Math.abs(terrainHeightAt(tx + 2.5, tz) - ty),
      Math.abs(terrainHeightAt(tx - 2.5, tz) - ty),
      Math.abs(terrainHeightAt(tx, tz + 2.5) - ty),
      Math.abs(terrainHeightAt(tx, tz - 2.5) - ty),
    );
    if (slope > 1.48) continue;

    const kindRoll = rand();
    const kind: TreeSpec['kind'] =
      kindRoll < 0.62 ? 'mango' : kindRoll < 0.88 ? 'ipe' : 'palm';

    const tierRoll = rand();
    const scale =
      tierRoll < 0.30
        ? 0.72 + rand() * 0.25
        : tierRoll < 0.68
          ? 1.05 + rand() * 0.44
          : 1.56 + rand() * 0.68;

    registerMataTrunk(tx, tz);
    trees.push({
      id: `t-mata-${mataTreeSeq++}`,
      x: tx,
      z: tz,
      kind,
      scale,
      rotationY: rand() * Math.PI * 2,
      baseY: ty,
    });
  }

  for (let r = 0; r < 48; r++) {
    const rx = (rand() - 0.5) * 320;
    const rz = MATA_Z_START + 25 + rand() * (MATA_Z_END - MATA_Z_START - 60);
    const trailX = Math.sin((rz - MATA_Z_START) * 0.017) * 30.0;
    if (Math.abs(rx - trailX) < 4.5) continue;
    const ry = terrainHeightAt(rx, rz);
    const slope = Math.max(
      Math.abs(terrainHeightAt(rx + 2, rz) - ry),
      Math.abs(terrainHeightAt(rx - 2, rz) - ry),
      Math.abs(terrainHeightAt(rx, rz + 2) - ry),
      Math.abs(terrainHeightAt(rx, rz - 2) - ry),
    );
    if (slope > 1.75) continue;
    props.push({
      id: `prop-mata-rock-${r}`,
      kind: 'rock',
      x: rx,
      z: rz,
      baseY: ry,
      rotationY: rand() * Math.PI * 2,
      scale: 0.9 + rand() * 1.45,
    });
  }
}
