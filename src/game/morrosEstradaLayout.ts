import {
  createDefaultCustomizationForModel,
  type KiteCustomizationConfig,
  type KiteModelId,
  type RodFinishId,
  type SilkShape,
} from './kiteCustomization.ts';
import {
  BOT_SILK_PATTERNS,
  mkSilkShape,
} from './silkPatternCatalog.ts';
import type {
  DecorativeSnaggedKiteSpec,
  HouseSpec,
  PoleSpec,
  TreeSpec,
  WallSpec,
  WireLinkSpec,
  WorldPropSpec,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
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

/**
 * Configurable coherent wind direction for the entire "MORROS E ESTRADA DE TERRA" map.
 * Used uniformly by kitePhysics.evaluateWindFieldAt, foliage shaders, bushes/grass,
 * decorative snagged kites, hanging rabiolas, player kites, and bot kites.
 */
export const MORROS_WIND_CONFIG = {
  /** Compass heading matching the in-game HUD ("L · Rumo 73°" from reference). 0° = N (-Z), 90° = L (+X). */
  directionDeg: 73,
  baseSpeedMs: 7.6,
  gustAmpMs: 1.95,
  crossGustAmpMs: 0.72,
};

/**
 * Isolated expanded Northeast rural domain for "MORROS E ESTRADA DE TERRA".
 * 3,080m × 1,960m (~6.04 km²) real terrain — disjoint from Bairro + Favela (x <= 560),
 * Estrada (x <= 560), Festival (z >= 2000), and Canavial de Pipão (z >= 880 / 1320).
 */
export const MORROS_WORLD_BOUNDS = {
  minX: 1120,
  maxX: 4200,
  minZ: -1080,
  maxZ: 880,
};

export const MORROS_PLAYABLE_BOUNDS = {
  minX: 1320,
  maxX: 3880,
  minZ: -860,
  maxZ: 660,
};

export const MORROS_SPAWN_POINT = {
  x: 1760,
  z: 118,
  yaw: 0.24, // Facing slightly East-North across Vale dos Ventos toward the dirt road, poles, snagged kites & Morro do Cruzeiro / Morro do Vento
  pitch: 0.08,
};

export const MORROS_VALE_VENTOS_BOUNDS = {
  minX: 1695,
  maxX: 1845,
  minZ: 102,
  maxZ: 188,
  centerX: 1765,
  centerZ: 145,
};

interface MorrosHillDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  height: number;
  rot: number;
  power: number;
}

/**
 * Curated Brazilian countryside hills (morros) of varied sizes, heights, and gentle rolling slopes.
 * Integrated directly into the real terrain heightfield — broad lush domes, zero pointy rock cones!
 */
export const MORROS_HILLS: readonly MorrosHillDef[] = [
  // Original core hills preserved in place (softened & broadened into rolling Brazilian green morros)
  { x: 1615, z: -150, rx: 195, rz: 165, height: 42, rot: 0.32, power: 1.18 }, // Morro do Cruzeiro
  { x: 2075, z: -135, rx: 220, rz: 175, height: 39, rot: -0.28, power: 1.2 }, // Morro do Vento
  { x: 2215, z: 215, rx: 185, rz: 158, height: 31, rot: 0.45, power: 1.15 },  // Morro da Capela
  { x: 1465, z: 270, rx: 172, rz: 152, height: 24, rot: -0.18, power: 1.14 }, // Morro Redondo
  { x: 1850, z: -190, rx: 158, rz: 132, height: 27, rot: 0.14, power: 1.16 },
  { x: 1380, z: -90, rx: 168, rz: 150, height: 29, rot: -0.4, power: 1.15 },
  { x: 2350, z: -55, rx: 178, rz: 152, height: 33, rot: 0.25, power: 1.18 },
  { x: 1925, z: 295, rx: 148, rz: 124, height: 19, rot: -0.35, power: 1.12 },  // Colina do Ipê
  { x: 1695, z: 290, rx: 128, rz: 112, height: 14, rot: 0.2, power: 1.12 },
  { x: 1915, z: -12, rx: 108, rz: 92, height: 11.5, rot: 0.5, power: 1.12 },   // Colina da Estrada
  { x: 1595, z: 190, rx: 98, rz: 82, height: 8.5, rot: -0.22, power: 1.12 },
  { x: 2110, z: 95, rx: 96, rz: 80, height: 9.8, rot: 0.12, power: 1.14 },
  { x: 1475, z: 120, rx: 92, rz: 78, height: 7.5, rot: 0.35, power: 1.14 },

  // Expanded North rolling range (behind Cruzeiro & Vento for huge layered depth)
  { x: 1520, z: -560, rx: 245, rz: 195, height: 48, rot: 0.22, power: 1.22 },
  { x: 1960, z: -690, rx: 280, rz: 215, height: 54, rot: -0.18, power: 1.24 },
  { x: 2480, z: -620, rx: 255, rz: 205, height: 46, rot: 0.31, power: 1.2 },
  { x: 2980, z: -540, rx: 265, rz: 215, height: 52, rot: -0.25, power: 1.22 },
  { x: 3520, z: -640, rx: 295, rz: 225, height: 56, rot: 0.15, power: 1.24 },
  { x: 2680, z: -320, rx: 190, rz: 155, height: 28, rot: 0.42, power: 1.15 },
  { x: 3210, z: -260, rx: 215, rz: 175, height: 38, rot: -0.32, power: 1.18 },

  // Expanded East rolling hills & ridges along prolonged dirt road
  { x: 2660, z: 240, rx: 210, rz: 170, height: 32, rot: -0.22, power: 1.16 },
  { x: 2960, z: 165, rx: 175, rz: 145, height: 22, rot: 0.28, power: 1.14 },
  { x: 3120, z: -55, rx: 165, rz: 140, height: 25, rot: -0.18, power: 1.16 },
  { x: 3480, z: -165, rx: 245, rz: 195, height: 44, rot: 0.36, power: 1.2 },
  { x: 3690, z: 245, rx: 235, rz: 185, height: 41, rot: -0.3, power: 1.2 },
  { x: 3920, z: -85, rx: 265, rz: 215, height: 50, rot: 0.12, power: 1.22 },

  // Expanded South hills framing the southern fork and horizon
  { x: 1450, z: 565, rx: 225, rz: 175, height: 36, rot: 0.18, power: 1.2 },
  { x: 2080, z: 585, rx: 240, rz: 180, height: 39, rot: -0.26, power: 1.2 },
  { x: 2580, z: 560, rx: 255, rz: 195, height: 42, rot: 0.22, power: 1.2 },
  { x: 3140, z: 530, rx: 260, rz: 190, height: 45, rot: -0.14, power: 1.22 },
  { x: 3640, z: 565, rx: 270, rz: 205, height: 48, rot: 0.35, power: 1.22 },
];

export const MORROS_MAIN_ROAD_START_X = 1140;
export const MORROS_MAIN_ROAD_CORE_END_X = 2780;
export const MORROS_MAIN_ROAD_END_X = 4140;
export const MORROS_ROAD_HALF_WIDTH = 3.65; // ~7.3m wide rural dirt road (with irregular organic shoulder)

/**
 * Core winding curve (x ∈ [1140, 2780]) preserved identically so existing poles, fences, and
 * snagged kites remain perfectly seated on the shoulders. East of 2780 it continues smoothly
 * with C¹ continuity all the way to x = 4140!
 */
export function morrosRoadCenterZ(x: number): number {
  const coreX = Math.min(x, MORROS_MAIN_ROAD_CORE_END_X);
  const u = clamp(
    (coreX - MORROS_MAIN_ROAD_START_X) / (MORROS_MAIN_ROAD_CORE_END_X - MORROS_MAIN_ROAD_START_X),
    0,
    1,
  );
  const macroCurve = Math.sin(u * Math.PI * 2.15 - 0.35) * 62.0;
  const secondaryBend =
    Math.cos(u * Math.PI * 4.1 + 0.8) * 26.0 * Math.sin(u * Math.PI * 0.92 + 0.08);
  const gentleWiggle = Math.sin(coreX * 0.011 + 1.2) * 11.0;
  const baseZ = 48 + macroCurve + secondaryBend + gentleWiggle;

  if (x <= MORROS_MAIN_ROAD_CORE_END_X) return baseZ;

  // Smooth C¹ East continuation across the expanded countryside (x = 2780 -> 4140)
  const dx = x - MORROS_MAIN_ROAD_CORE_END_X;
  const extT = clamp(dx / (MORROS_MAIN_ROAD_END_X - MORROS_MAIN_ROAD_CORE_END_X), 0, 1);
  // Match exact tangent at x = 2780 using finite difference on core formula
  const eps = 1.0;
  const cxPrev = MORROS_MAIN_ROAD_CORE_END_X - eps;
  const uPrev = (cxPrev - MORROS_MAIN_ROAD_START_X) / (MORROS_MAIN_ROAD_CORE_END_X - MORROS_MAIN_ROAD_START_X);
  const zPrev =
    48 +
    Math.sin(uPrev * Math.PI * 2.15 - 0.35) * 62.0 +
    Math.cos(uPrev * Math.PI * 4.1 + 0.8) * 26.0 * Math.sin(uPrev * Math.PI * 0.92 + 0.08) +
    Math.sin(cxPrev * 0.011 + 1.2) * 11.0;
  const startSlope = clamp((baseZ - zPrev) / eps, -0.35, 0.35);
  const slopeDecay = Math.exp(-extT * 3.8);
  const eastSweep = Math.sin(extT * Math.PI * 2.0) * 68.0 + Math.sin(dx * 0.0085) * 18.0 * smoothstep(0, 0.18, extT);
  return baseZ + startSlope * dx * slopeDecay + eastSweep * smoothstep(0, 0.2, extT);
}

export const MORROS_BRANCH_START_Z = morrosRoadCenterZ(1910);
export const MORROS_BRANCH_END_Z = 620;
export const MORROS_BRANCH_HALF_WIDTH = 2.75;

/**
 * Secondary narrow dirt fork turning South from the main road around Colina do Ipê toward the southern hills.
 */
export function morrosBranchRoadCenterX(z: number): number {
  const t = clamp((z - MORROS_BRANCH_START_Z) / (MORROS_BRANCH_END_Z - MORROS_BRANCH_START_Z), 0, 1);
  const bend = Math.sin(t * Math.PI * 1.85) * 52.0 + Math.sin(t * Math.PI * 3.4) * 15.0;
  const eastDrift = smoothstep(0.0, 1.0, t) * 92.0;
  return 1910 + bend + eastDrift;
}

export const MORROS_NORTH_BRANCH_START_X = 2590;
export const MORROS_NORTH_BRANCH_START_Z = morrosRoadCenterZ(MORROS_NORTH_BRANCH_START_X);
export const MORROS_NORTH_BRANCH_END_Z = -720;
export const MORROS_NORTH_BRANCH_HALF_WIDTH = 2.65;

/**
 * Scenic northern dirt road fork climbing between the northern morros toward Campina Norte.
 */
export function morrosNorthBranchCenterX(z: number): number {
  const span = Math.max(1, MORROS_NORTH_BRANCH_START_Z - MORROS_NORTH_BRANCH_END_Z);
  const t = clamp((MORROS_NORTH_BRANCH_START_Z - z) / span, 0, 1);
  const bend = Math.sin(t * Math.PI * 1.65) * 64.0 - Math.sin(t * Math.PI * 3.1) * 18.0;
  const westDrift = smoothstep(0.0, 1.0, t) * -140.0;
  return MORROS_NORTH_BRANCH_START_X + bend + westDrift;
}

function morrosRawHillHeight(x: number, z: number): number {
  // Subtle natural rolling countryside base around 7.8m
  let h =
    7.8 +
    Math.sin(x * 0.0072 + z * 0.0054) * 2.6 +
    Math.cos(z * 0.0098 - x * 0.0062) * 1.9 +
    Math.sin(x * 0.021 + z * 0.017) * 0.85;

  for (let i = 0; i < MORROS_HILLS.length; i++) {
    const hill = MORROS_HILLS[i];
    const dx = x - hill.x;
    const dz = z - hill.z;
    const maxR = Math.max(hill.rx, hill.rz) * 1.25;
    if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;
    const c = Math.cos(hill.rot);
    const s = Math.sin(hill.rot);
    const lx = (dx * c - dz * s) / hill.rx;
    const lz = (dx * s + dz * c) / hill.rz;
    const d2 = lx * lx + lz * lz;
    if (d2 >= 1.0) continue;
    // Soft rounded cosine-like Brazilian morro dome (never pointy cones!)
    const falloff = 1.0 - smoothstep(0.0, 1.0, Math.sqrt(d2));
    const ridgeNoise =
      1.0 +
      0.06 * Math.sin(x * 0.032 + z * 0.024 + i * 1.7) +
      0.03 * Math.cos(x * 0.072 - z * 0.064);
    h += hill.height * Math.pow(falloff, hill.power) * ridgeNoise;
  }

  // Broad multi-layered distant horizon ridges on all 4 sides so edges are never visible
  const westRim = smoothstep(1400, 1130, x) * (44 + 18 * Math.sin(z * 0.009 + 0.5) + 8 * Math.cos(z * 0.021));
  const eastRim = smoothstep(3760, 4180, x) * (52 + 20 * Math.cos(z * 0.008 - 0.8) + 9 * Math.sin(z * 0.018));
  const northRim = smoothstep(-740, -1060, z) * (58 + 22 * Math.sin(x * 0.008 + 1.1) + 10 * Math.cos(x * 0.019));
  const southRim = smoothstep(560, 860, z) * (46 + 18 * Math.cos(x * 0.009 + 0.3) + 8 * Math.sin(x * 0.02));
  h += westRim + eastRim + northRim + southRim;

  return h;
}

/**
 * Evaluates true perpendicular distance from (x, z) to the main dirt road centerline.
 */
export function getMorrosMainRoadDistance(x: number, z: number): {
  dist: number;
  centerZ: number;
  slopeX: number;
} {
  const cx = clamp(x, MORROS_MAIN_ROAD_START_X, MORROS_MAIN_ROAD_END_X);
  const centerZ = morrosRoadCenterZ(cx);
  const dzdx = (morrosRoadCenterZ(cx + 1.0) - morrosRoadCenterZ(cx - 1.0)) * 0.5;
  const dist = Math.abs(z - centerZ) / Math.sqrt(1 + dzdx * dzdx);
  return { dist, centerZ, slopeX: dzdx };
}

/**
 * Evaluates true perpendicular distance from (x, z) to the southern branch fork.
 */
export function getMorrosBranchRoadDistance(x: number, z: number): {
  dist: number;
  centerX: number;
  slopeZ: number;
} {
  if (z < MORROS_BRANCH_START_Z - 4 || z > MORROS_BRANCH_END_Z + 8) {
    return { dist: 999, centerX: 1910, slopeZ: 0 };
  }
  const cz = clamp(z, MORROS_BRANCH_START_Z, MORROS_BRANCH_END_Z);
  const centerX = morrosBranchRoadCenterX(cz);
  const dxdz = (morrosBranchRoadCenterX(cz + 1.0) - morrosBranchRoadCenterX(cz - 1.0)) * 0.5;
  const dist = Math.abs(x - centerX) / Math.sqrt(1 + dxdz * dxdz);
  return { dist, centerX, slopeZ: dxdz };
}

/**
 * Evaluates true perpendicular distance from (x, z) to the northern branch fork.
 */
export function getMorrosNorthBranchRoadDistance(x: number, z: number): {
  dist: number;
  centerX: number;
  slopeZ: number;
} {
  if (z > MORROS_NORTH_BRANCH_START_Z + 4 || z < MORROS_NORTH_BRANCH_END_Z - 8) {
    return { dist: 999, centerX: MORROS_NORTH_BRANCH_START_X, slopeZ: 0 };
  }
  const cz = clamp(z, MORROS_NORTH_BRANCH_END_Z, MORROS_NORTH_BRANCH_START_Z);
  const centerX = morrosNorthBranchCenterX(cz);
  const dxdz = (morrosNorthBranchCenterX(cz + 1.0) - morrosNorthBranchCenterX(cz - 1.0)) * 0.5;
  const dist = Math.abs(x - centerX) / Math.sqrt(1 + dxdz * dxdz);
  return { dist, centerX, slopeZ: dxdz };
}

export const MORROS_CLEARINGS: ReadonlyArray<{ x: number; z: number; rx: number; rz: number; targetY: number }> = [
  { x: 1765, z: 145, rx: 86, rz: 62, targetY: 8.6 },  // Vale dos Ventos (spawn)
  { x: 1555, z: 62, rx: 60, rz: 48, targetY: 9.2 },   // Clareira Oeste
  { x: 2065, z: 62, rx: 68, rz: 50, targetY: 9.8 },   // Clareira Leste
  { x: 2760, z: -70, rx: 115, rz: 82, targetY: 10.4 }, // Vale do Horizonte (novo)
  { x: 2220, z: -460, rx: 108, rz: 76, targetY: 12.2 }, // Campina Norte (novo)
  { x: 3340, z: 140, rx: 124, rz: 88, targetY: 10.0 },  // Vale da Serra Leste (novo)
];

/**
 * True terrain heightfield for "MORROS E ESTRADA DE TERRA".
 * Shapes broad lush rolling hills, flat kite-flying valleys between them, and smoothly
 * graded dirt roadbeds that naturally climb and descend with the terrain!
 */
export function morrosEstradaHeightAt(x: number, z: number): number {
  let h = morrosRawHillHeight(x, z);

  // Gently flatten the 6 natural kite-flying valleys between hills
  for (let i = 0; i < MORROS_CLEARINGS.length; i++) {
    const c = MORROS_CLEARINGS[i];
    const nx = (x - c.x) / c.rx;
    const nz = (z - c.z) / c.rz;
    const d = Math.hypot(nx, nz);
    if (d < 1.3) {
      const blend = 1.0 - smoothstep(0.55, 1.3, d);
      const gentleRoll = Math.sin(x * 0.036) * Math.cos(z * 0.034) * 0.35;
      h = h + (c.targetY + gentleRoll - h) * blend * 0.88;
    }
  }

  // Grade roadbed cross-section along main road
  const main = getMorrosMainRoadDistance(x, z);
  if (main.dist < 15.0) {
    const centerH = morrosRawHillHeight(x, main.centerZ);
    const gradeBlend = 1.0 - smoothstep(MORROS_ROAD_HALF_WIDTH + 0.6, 15.0, main.dist);
    const crown =
      main.dist < MORROS_ROAD_HALF_WIDTH
        ? 0.08 * (1.0 - Math.pow(main.dist / MORROS_ROAD_HALF_WIDTH, 2))
        : 0;
    const rut =
      main.dist < MORROS_ROAD_HALF_WIDTH
        ? -0.035 * Math.exp(-Math.pow((main.dist - 0.96) / 0.38, 2))
        : 0;
    const targetRoadY = centerH * 0.96 + 0.25 + crown + rut;
    h = h + (targetRoadY - h) * gradeBlend * 0.84;
  }

  // Grade southern branch roadbed
  const branch = getMorrosBranchRoadDistance(x, z);
  if (branch.dist < 11.5 && z >= MORROS_BRANCH_START_Z) {
    const startEase = smoothstep(MORROS_BRANCH_START_Z - 1, MORROS_BRANCH_START_Z + 12, z);
    const endEase = smoothstep(MORROS_BRANCH_END_Z + 4, MORROS_BRANCH_END_Z - 18, z);
    const gradeBlend = (1.0 - smoothstep(MORROS_BRANCH_HALF_WIDTH + 0.5, 11.5, branch.dist)) * startEase * endEase;
    const centerH = morrosRawHillHeight(branch.centerX, z);
    h = h + (centerH - h) * gradeBlend * 0.78;
  }

  // Grade northern branch roadbed
  const northBranch = getMorrosNorthBranchRoadDistance(x, z);
  if (northBranch.dist < 11.5 && z <= MORROS_NORTH_BRANCH_START_Z) {
    const startEase = smoothstep(MORROS_NORTH_BRANCH_START_Z + 1, MORROS_NORTH_BRANCH_START_Z - 12, z);
    const endEase = smoothstep(MORROS_NORTH_BRANCH_END_Z - 4, MORROS_NORTH_BRANCH_END_Z + 18, z);
    const gradeBlend = (1.0 - smoothstep(MORROS_NORTH_BRANCH_HALF_WIDTH + 0.5, 11.5, northBranch.dist)) * startEase * endEase;
    const centerH = morrosRawHillHeight(northBranch.centerX, z);
    h = h + (centerH - h) * gradeBlend * 0.78;
  }

  return h;
}

export function isMorrosEstradaDomain(x: number, z: number): boolean {
  return x >= 1060 && z < 880;
}

export interface MorrosRoadSurfaceInfo {
  kind: 'main_road' | 'branch_road' | 'none';
  roadMask: number; // 0 = grass, 1 = full packed dirt road
  shoulderMask: number; // 0..1 irregular blended earthy transition
  tireTrackFactor: number; // 0..1 subtle dual wheel tracks
  centerDistance: number;
}

/**
 * Deterministic organic edge noise matching the GLSL road shader so vertex colors,
 * zone detection, vegetation exclusion, and per-pixel terrain painting all stay aligned!
 */
function edgeWarpNoise(x: number, z: number): number {
  return (
    Math.sin(x * 0.19 + z * 0.13) * 0.42 +
    Math.cos(x * 0.47 - z * 0.39) * 0.28 +
    Math.sin(x * 0.91 + z * 0.77) * 0.16
  );
}

export function getMorrosRoadSurfaceAt(x: number, z: number): MorrosRoadSurfaceInfo {
  if (!isMorrosEstradaDomain(x, z)) {
    return { kind: 'none', roadMask: 0, shoulderMask: 0, tireTrackFactor: 0, centerDistance: 999 };
  }
  const warp = edgeWarpNoise(x, z);
  const main = getMorrosMainRoadDistance(x, z);
  const mainHW = MORROS_ROAD_HALF_WIDTH + warp * 0.65;
  const mainRoadMask = 1.0 - smoothstep(mainHW - 0.85, mainHW + 1.15, main.dist);
  const mainShoulder = 1.0 - smoothstep(mainHW, mainHW + 3.4, main.dist);
  const mainRut =
    mainRoadMask *
    Math.exp(-Math.pow((main.dist - 0.96) / 0.36, 2));

  let branchRoadMask = 0;
  let branchShoulder = 0;
  let branchRut = 0;
  let branchDist = 999;
  if (z >= MORROS_BRANCH_START_Z - 3 && z <= MORROS_BRANCH_END_Z) {
    const branch = getMorrosBranchRoadDistance(x, z);
    branchDist = branch.dist;
    const bFade = smoothstep(MORROS_BRANCH_END_Z, MORROS_BRANCH_END_Z - 18, z);
    const bHW = MORROS_BRANCH_HALF_WIDTH + warp * 0.48;
    branchRoadMask = (1.0 - smoothstep(bHW - 0.7, bHW + 0.95, branch.dist)) * bFade;
    branchShoulder = (1.0 - smoothstep(bHW, bHW + 2.6, branch.dist)) * bFade;
    branchRut = branchRoadMask * Math.exp(-Math.pow((branch.dist - 0.8) / 0.3, 2));
  }

  let northRoadMask = 0;
  let northShoulder = 0;
  let northRut = 0;
  let northDist = 999;
  if (z <= MORROS_NORTH_BRANCH_START_Z + 3 && z >= MORROS_NORTH_BRANCH_END_Z) {
    const nb = getMorrosNorthBranchRoadDistance(x, z);
    northDist = nb.dist;
    const nFade = smoothstep(MORROS_NORTH_BRANCH_END_Z, MORROS_NORTH_BRANCH_END_Z + 18, z);
    const nHW = MORROS_NORTH_BRANCH_HALF_WIDTH + warp * 0.48;
    northRoadMask = (1.0 - smoothstep(nHW - 0.7, nHW + 0.95, nb.dist)) * nFade;
    northShoulder = (1.0 - smoothstep(nHW, nHW + 2.6, nb.dist)) * nFade;
    northRut = northRoadMask * Math.exp(-Math.pow((nb.dist - 0.78) / 0.3, 2));
  }

  const maxBranchMask = Math.max(branchRoadMask, northRoadMask);
  const roadMask = Math.max(mainRoadMask, maxBranchMask);
  const shoulderMask = Math.max(mainShoulder, branchShoulder, northShoulder);
  const tireTrackFactor = clamp(Math.max(mainRut, branchRut, northRut), 0, 1);

  if (mainRoadMask >= maxBranchMask && mainRoadMask > 0.25) {
    return {
      kind: 'main_road',
      roadMask,
      shoulderMask,
      tireTrackFactor,
      centerDistance: main.dist,
    };
  }
  if (maxBranchMask > 0.25) {
    return {
      kind: 'branch_road',
      roadMask,
      shoulderMask,
      tireTrackFactor,
      centerDistance: Math.min(branchDist, northDist),
    };
  }
  return {
    kind: 'none',
    roadMask,
    shoulderMask,
    tireTrackFactor,
    centerDistance: Math.min(main.dist, branchDist, northDist),
  };
}

/**
 * Evaluates exact canopy attachment offset for a tree kind & scale matching `builders.ts`
 * so snagged kites sit directly inside real branches and foliage!
 */
export function getTreeBranchLocalOffset(
  kind: TreeSpec['kind'],
  scale: number,
  rotY: number,
  seed: number,
): { ox: number; oy: number; oz: number; tx: number; ty: number; tz: number } {
  const rng = seededRandom(seed);
  if (kind === 'palm') {
    const angle = rng() * Math.PI * 2;
    const dist = (1.45 + rng() * 0.85) * scale;
    const oy = (5.45 + rng() * 0.85) * scale;
    return {
      ox: Math.cos(angle) * dist,
      oy,
      oz: Math.sin(angle) * dist,
      tx: Math.cos(angle),
      ty: -0.25,
      tz: Math.sin(angle),
    };
  }
  // Mango / Ipê clusters in builders.ts sit around y = 3.10..4.14 (minus ~0.34 rootSink)
  // outer perimeter radius ~1.4..2.2 * scale
  const localClusters = [
    { x: 0.98, y: 2.86, z: 0.44 },
    { x: -0.92, y: 2.80, z: -0.36 },
    { x: 0.24, y: 2.98, z: -0.94 },
    { x: -0.28, y: 3.82, z: 0.34 },
    { x: 0.18, y: 2.92, z: 0.88 },
  ];
  const cl = localClusters[seed % localClusters.length];
  const outPush = 1.28 + rng() * 0.42;
  const lx = cl.x * outPush * scale;
  const lz = cl.z * outPush * scale;
  const ly = (cl.y + (rng() - 0.35) * 0.45) * scale;
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const ox = lx * c + lz * s;
  const oz = -lx * s + lz * c;
  // Branch tangent runs roughly radially outward
  const tLen = Math.hypot(ox, oz) || 1;
  return {
    ox,
    oy: ly,
    oz,
    tx: ox / tLen,
    ty: 0.18,
    tz: oz / tLen,
  };
}

function buildDecorativeKiteCustomization(
  modelId: KiteModelId,
  silkStyle: 'lisa' | 'listrada' | 'estampada',
  idx: number,
  rng: () => number,
): { customization: KiteCustomizationConfig; rabiolaPalette: string[] } {
  const solidColors = [
    '#dc2626', // Vermelho
    '#facc15', // Amarelo Ouro
    '#1d4ed8', // Azul Royal
    '#16a34a', // Verde Bandeira
    '#ec4899', // Rosa Choque
    '#7c3aed', // Roxo
    '#f97316', // Laranja
    '#06b6d4', // Ciano
    '#f8fafc', // Branco
    '#111827', // Preto
    '#84cc16', // Verde Limão
    '#0d9488', // Turquesa
  ];
  const stripePairs: ReadonlyArray<[string, string]> = [
    ['#dc2626', '#f8fafc'], // Vermelho com listras brancas
    ['#1d4ed8', '#facc15'], // Azul com listras amarelas
    ['#111827', '#facc15'], // Preto com listras amarelas
    ['#16a34a', '#f8fafc'], // Verde com listras brancas
    ['#f8fafc', '#111827'], // Branco com listras pretas
    ['#7c3aed', '#f8fafc'], // Roxo com listras brancas
    ['#f97316', '#111827'], // Laranja com listras pretas
    ['#ec4899', '#f8fafc'], // Rosa com listras brancas
    ['#facc15', '#dc2626'], // Amarelo com listras vermelhas
    ['#0284c7', '#f8fafc'], // Celeste com listras brancas
  ];
  const catalogPrintIds = [
    'seda-geo-azul',
    'seda-raios-neon',
    'seda-chamas-rubro',
    'seda-coringa-roxo',
    'seda-caveira-rei',
    'seda-dragao-esmeralda',
    'seda-farao-ouro',
    'seda-palhaco-rubro',
    'seda-caveira-neon',
    'seda-tigre-laranja',
    'seda-leque-ciano',
    'seda-oni-rubro',
  ];
  const rodFinishes: readonly RodFinishId[] = [
    'bambu_natural',
    'bambu_tostado',
    'fibra_preta',
    'fibra_branca',
  ];
  const rabiolaPalettes: readonly (readonly string[])[] = [
    ['#f8fafc', '#111827'],
    ['#dc2626', '#f8fafc'],
    ['#facc15', '#16a34a', '#1d4ed8'],
    ['#111827', '#dc2626'],
    ['#f8fafc', '#f8fafc'],
    ['#111827', '#111827'],
    ['#0284c7', '#f8fafc'],
    ['#7c3aed', '#facc15'],
    ['#f97316', '#111827'],
    ['#ec4899', '#f8fafc'],
  ];

  const base = createDefaultCustomizationForModel(modelId);
  base.useClassicSilk = false;
  base.frame.rodStyle = { finish: rodFinishes[idx % rodFinishes.length] };
  base.shapes = [];
  base.silkPatternId = undefined;

  if (silkStyle === 'lisa') {
    const color = solidColors[(idx * 3 + Math.floor(rng() * 2)) % solidColors.length];
    base.silkBaseColor = color;
    base.shapes = [];
  } else if (silkStyle === 'listrada') {
    const [bg, stripe] = stripePairs[idx % stripePairs.length];
    base.silkBaseColor = bg;
    const stripeKind = idx % 3;
    const shapes: SilkShape[] = [];
    if (stripeKind === 0) {
      // Crisp horizontal single-color stripes across silk
      shapes.push(mkSilkShape(`st-${idx}-0`, 'band', stripe, 0, -0.45, 2.2, 0.22, 0));
      shapes.push(mkSilkShape(`st-${idx}-1`, 'band', stripe, 0, 0.02, 2.2, 0.22, 0));
      shapes.push(mkSilkShape(`st-${idx}-2`, 'band', stripe, 0, 0.48, 2.2, 0.22, 0));
    } else if (stripeKind === 1) {
      // Vertical single-color stripes
      shapes.push(mkSilkShape(`stv-${idx}-0`, 'stripe_v', stripe, -0.42, 0, 0.22, 2.2, 0));
      shapes.push(mkSilkShape(`stv-${idx}-1`, 'stripe_v', stripe, 0, 0, 0.22, 2.2, 0));
      shapes.push(mkSilkShape(`stv-${idx}-2`, 'stripe_v', stripe, 0.42, 0, 0.22, 2.2, 0));
    } else {
      // Diagonal single-color pinstripes
      shapes.push(mkSilkShape(`std-${idx}-0`, 'pinstripes', stripe, 0, 0, 2.2, 2.2, 28));
    }
    base.shapes = shapes;
  } else {
    // Mix between rich catalog silk prints and crisp geometric BOT_SILK_PATTERNS
    if (idx % 2 === 0) {
      base.silkPatternId = catalogPrintIds[(idx / 2) % catalogPrintIds.length | 0];
      base.silkBaseColor = '#111827';
      base.shapes = [];
    } else {
      const geoPatterns = BOT_SILK_PATTERNS.filter((p) => !p.isSolid);
      const pat = geoPatterns[(idx * 5) % geoPatterns.length];
      const [bg, pri] = stripePairs[(idx + 4) % stripePairs.length];
      const sec = solidColors[(idx + 6) % solidColors.length];
      base.silkBaseColor = bg;
      base.shapes = pat.buildShapes(
        {
          id: `morros-pal-${idx}`,
          label: 'Rural',
          base: bg,
          primary: pri,
          secondary: sec,
          highlight: '#f8fafc',
          rodAccent: pri,
        },
        idx * 17 + 3,
      );
    }
  }

  const pal = rabiolaPalettes[idx % rabiolaPalettes.length];
  return { customization: base, rabiolaPalette: [...pal] };
}

function modelHasRabiola(modelId: KiteModelId): boolean {
  return modelId === 'tradicional' || modelId === 'peixinho' || modelId === 'flechinha';
}

export function populateMorrosEstradaGeometry(params: {
  houses: HouseSpec[];
  trees: TreeSpec[];
  poles: PoleSpec[];
  wireLinks: WireLinkSpec[];
  walls: WallSpec[];
  props: WorldPropSpec[];
  decorativeKites: DecorativeSnaggedKiteSpec[];
  terrainHeightAt: (x: number, z: number) => number;
}): void {
  const { houses, trees, poles, wireLinks, walls, props, decorativeKites, terrainHeightAt } = params;
  const rng = seededRandom(20261221);

  const pushMorrosWire = (fromPoleId: string, toPoleId: string, id: string) => {
    wireLinks.push({ id, fromPoleId, toPoleId });
  };

  // 1. Rural Utility Poles along the winding dirt road (main corridor + southern & northern forks)
  // Carefully offset ~5.4m..6.2m from centerline so poles stand cleanly on grassy shoulders, never blocking the road!
  // Original poles 0..18 are preserved identically; poles 19..42 extend East into the expanded countryside.
  const mainPoleIds: string[] = [];
  const mainPoleCount = 43;
  for (let i = 0; i < mainPoleCount; i++) {
    const px = 1345 + i * 58;
    const pzCenter = morrosRoadCenterZ(px);
    const dzdx = (morrosRoadCenterZ(px + 1.0) - morrosRoadCenterZ(px - 1.0)) * 0.5;
    const invLen = 1 / Math.hypot(1, dzdx);
    const sideOffset = -6.0;
    const poleX = px - dzdx * invLen * sideOffset;
    const poleZ = pzCenter + invLen * sideOffset;
    const baseY = terrainHeightAt(poleX, poleZ);
    const id = `morros-pole-main-${i}`;
    const rotY = Math.atan2(dzdx, 1) + Math.PI * 0.5;
    poles.push({
      id,
      x: poleX,
      z: poleZ,
      baseY,
      rotationY: rotY,
      hasTransformer: i === 4 || i === 10 || i === 15 || i === 22 || i === 30 || i === 38,
    });
    mainPoleIds.push(id);
    if (i > 0) {
      pushMorrosWire(mainPoleIds[i - 1], id, `morros-wire-main-${i}`);
    }
  }

  // Secondary feeder line running along the southern dirt road fork (original 0..6 preserved, extended South)
  const branchPoleIds: string[] = [];
  const branchPoleCount = 12;
  for (let i = 0; i < branchPoleCount; i++) {
    const pz = MORROS_BRANCH_START_Z + 18 + i * 48;
    if (pz > MORROS_BRANCH_END_Z - 16) break;
    const cx = morrosBranchRoadCenterX(pz);
    const dxdz = (morrosBranchRoadCenterX(pz + 1.0) - morrosBranchRoadCenterX(pz - 1.0)) * 0.5;
    const invLen = 1 / Math.hypot(dxdz, 1);
    const poleX = cx + invLen * 5.2;
    const poleZ = pz - dxdz * invLen * 5.2;
    const baseY = terrainHeightAt(poleX, poleZ);
    const id = `morros-pole-branch-${i}`;
    const rotY = Math.atan2(1, dxdz) + Math.PI * 0.5;
    poles.push({
      id,
      x: poleX,
      z: poleZ,
      baseY,
      rotationY: rotY,
      hasTransformer: i === 3 || i === 8,
    });
    branchPoleIds.push(id);
    if (i > 0) {
      pushMorrosWire(branchPoleIds[i - 1], id, `morros-wire-branch-${i}`);
    }
  }

  // Connect a clean short crossing from main pole 10 to branch pole 0 if within safe wire span
  const pMain10 = poles.find((p) => p.id === 'morros-pole-main-10');
  const pBranch0 = poles.find((p) => p.id === 'morros-pole-branch-0');
  if (pMain10 && pBranch0 && Math.hypot(pBranch0.x - pMain10.x, pBranch0.z - pMain10.z) < 68) {
    pushMorrosWire(pMain10.id, pBranch0.id, 'morros-wire-junction-0');
  }

  // Northern branch feeder line climbing toward Campina Norte
  const northPoleIds: string[] = [];
  const northPoleCount = 11;
  for (let i = 0; i < northPoleCount; i++) {
    const pz = MORROS_NORTH_BRANCH_START_Z - 26 - i * 62;
    if (pz < MORROS_NORTH_BRANCH_END_Z + 22) break;
    const cx = morrosNorthBranchCenterX(pz);
    const dxdz = (morrosNorthBranchCenterX(pz + 1.0) - morrosNorthBranchCenterX(pz - 1.0)) * 0.5;
    const invLen = 1 / Math.hypot(dxdz, 1);
    const poleX = cx - invLen * 5.2;
    const poleZ = pz + dxdz * invLen * 5.2;
    const baseY = terrainHeightAt(poleX, poleZ);
    const id = `morros-pole-north-${i}`;
    const rotY = Math.atan2(-1, -dxdz) + Math.PI * 0.5;
    poles.push({
      id,
      x: poleX,
      z: poleZ,
      baseY,
      rotationY: rotY,
      hasTransformer: i === 4 || i === 8,
    });
    northPoleIds.push(id);
    if (i > 0) {
      pushMorrosWire(northPoleIds[i - 1], id, `morros-wire-north-${i}`);
    }
  }
  const pNorth0 = poles.find((p) => p.id === 'morros-pole-north-0');
  if (pNorth0) {
    let bestMain: PoleSpec | null = null;
    let bestD = 72;
    for (const id of mainPoleIds) {
      const mp = poles.find((p) => p.id === id);
      if (!mp) continue;
      const d = Math.hypot(mp.x - pNorth0.x, mp.z - pNorth0.z);
      if (d < bestD) {
        bestD = d;
        bestMain = mp;
      }
    }
    if (bestMain) {
      pushMorrosWire(bestMain.id, pNorth0.id, 'morros-wire-north-junction-0');
    }
  }

  // Pre-build wire segments so trees NEVER spawn blocking a wire span or standing inside any road!
  const poleById = new Map(poles.map((p) => [p.id, p]));
  const wireSegments: Array<{ ax: number; az: number; bx: number; bz: number; linkId: string }> = [];
  for (const wl of wireLinks) {
    if (!wl.id.startsWith('morros-wire-')) continue;
    const pA = poleById.get(wl.fromPoleId);
    const pB = poleById.get(wl.toPoleId);
    if (!pA || !pB) continue;
    wireSegments.push({ ax: pA.x, az: pA.z, bx: pB.x, bz: pB.z, linkId: wl.id });
  }

  const distPointToSeg = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz || 1;
    const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
    return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
  };

  const isSpotSafeForTree = (tx: number, tz: number, minRoadClearance = 8.8): boolean => {
    // Stay off main, south branch & north branch dirt roads
    if (getMorrosMainRoadDistance(tx, tz).dist < minRoadClearance) return false;
    if (getMorrosBranchRoadDistance(tx, tz).dist < minRoadClearance - 1.2) return false;
    if (getMorrosNorthBranchRoadDistance(tx, tz).dist < minRoadClearance - 1.2) return false;
    // Keep spawn kite-flying valley open
    if (
      tx >= MORROS_VALE_VENTOS_BOUNDS.minX + 12 &&
      tx <= MORROS_VALE_VENTOS_BOUNDS.maxX - 12 &&
      tz >= MORROS_VALE_VENTOS_BOUNDS.minZ + 6 &&
      tz <= MORROS_VALE_VENTOS_BOUNDS.maxZ - 14
    ) {
      return false;
    }
    // Keep open kite-flying centers inside the 3 new valleys clear
    for (let i = 3; i < MORROS_CLEARINGS.length; i++) {
      const c = MORROS_CLEARINGS[i];
      const d = Math.hypot((tx - c.x) / (c.rx * 0.62), (tz - c.z) / (c.rz * 0.62));
      if (d < 1.0) return false;
    }
    // Keep clear of poles & power wires so wires never clip tree canopies
    for (let i = 0; i < wireSegments.length; i++) {
      const ws = wireSegments[i];
      if (distPointToSeg(tx, tz, ws.ax, ws.az, ws.bx, ws.bz) < 9.5) return false;
    }
    // Prevent trunk overlap with other Morros trees
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      if (!t.id.startsWith('morros-tree-')) continue;
      if (Math.hypot(tx - t.x, tz - t.z) < 7.8) return false;
    }
    return true;
  };

  // 2. Hero roadside & valley-edge trees (original 12 preserved for sightlines & snagged kites!)
  const heroTreeSpots: Array<{ x: number; z: number; kind: TreeSpec['kind']; scale: number }> = [
    { x: 1732, z: 109, kind: 'mango', scale: 1.48 },
    { x: 1796, z: 112, kind: 'ipe', scale: 1.42 },
    { x: 1712, z: 138, kind: 'mango', scale: 1.56 },
    { x: 1824, z: 132, kind: 'palm', scale: 1.38 },
    { x: 1682, z: 98, kind: 'ipe', scale: 1.34 },
    { x: 1852, z: 104, kind: 'mango', scale: 1.45 },
    { x: 1748, z: 62, kind: 'ipe', scale: 1.35 },
    { x: 1808, z: 68, kind: 'mango', scale: 1.5 },
    { x: 1648, z: 72, kind: 'mango', scale: 1.4 },
    { x: 1945, z: 110, kind: 'ipe', scale: 1.52 },
    { x: 1998, z: 86, kind: 'mango', scale: 1.44 },
    { x: 1588, z: 122, kind: 'palm', scale: 1.32 },
  ];
  let treeIdx = 0;
  for (const spot of heroTreeSpots) {
    if (!isSpotSafeForTree(spot.x, spot.z, 7.8)) continue;
    trees.push({
      id: `morros-tree-${treeIdx++}`,
      x: spot.x,
      z: spot.z,
      kind: spot.kind,
      scale: spot.scale,
      rotationY: rng() * Math.PI * 2,
      baseY: terrainHeightAt(spot.x, spot.z),
    });
  }

  // Original core grove density (keeps tree indices 0..103 stable for existing saves)
  const coreTreeTarget = 104;
  for (let attempt = 0; attempt < 900 && treeIdx < coreTreeTarget; attempt++) {
    const tx = 1310 + rng() * 1160;
    const tz = -335 + rng() * 755;
    if (!isSpotSafeForTree(tx, tz, 9.2)) continue;
    const r = rng();
    const kind: TreeSpec['kind'] = r < 0.56 ? 'mango' : r < 0.84 ? 'ipe' : 'palm';
    const scale = kind === 'palm' ? 1.05 + rng() * 0.52 : 0.92 + rng() * 0.68;
    trees.push({
      id: `morros-tree-${treeIdx++}`,
      x: tx,
      z: tz,
      kind,
      scale,
      rotationY: rng() * Math.PI * 2,
      baseY: terrainHeightAt(tx, tz),
    });
  }

  // Expanded lush Brazilian countryside groves across hills, slopes & outer horizon (104..319)
  const expandedTreeTarget = 320;
  for (let attempt = 0; attempt < 2600 && treeIdx < expandedTreeTarget; attempt++) {
    // Cluster ~45% of trees naturally around hill flanks so groves feel organic rather than uniform
    let tx: number;
    let tz: number;
    if (attempt % 9 < 4) {
      const hill = MORROS_HILLS[Math.floor(rng() * MORROS_HILLS.length)];
      const ang = rng() * Math.PI * 2;
      const rad = 0.25 + rng() * 0.85;
      tx = hill.x + Math.cos(ang) * hill.rx * rad;
      tz = hill.z + Math.sin(ang) * hill.rz * rad;
      if (tx < 1260 || tx > 3980 || tz < -900 || tz > 740) continue;
    } else {
      tx = 1270 + rng() * 2700;
      tz = -890 + rng() * 1610;
    }
    if (!isSpotSafeForTree(tx, tz, 9.4)) continue;
    const r = rng();
    const kind: TreeSpec['kind'] = r < 0.64 ? 'mango' : r < 0.86 ? 'ipe' : 'palm';
    const scale =
      kind === 'palm'
        ? 1.02 + rng() * 0.62
        : 0.9 + rng() * 0.85;
    trees.push({
      id: `morros-tree-${treeIdx++}`,
      x: tx,
      z: tz,
      kind,
      scale,
      rotationY: rng() * Math.PI * 2,
      baseY: terrainHeightAt(tx, tz),
    });
  }

  // 3. Rustic wooden fences bordering parts of the dirt road & small hillside ranch houses (Brazilian rural feel)
  const fenceRunOffsets = [
    { xStart: 1520, xEnd: 1680, side: 1 },
    { xStart: 1790, xEnd: 1900, side: 1 },
    { xStart: 2010, xEnd: 2180, side: 1 },
    { xStart: 2420, xEnd: 2560, side: 1 },
    { xStart: 2880, xEnd: 3090, side: 1 },
    { xStart: 3260, xEnd: 3440, side: 1 },
  ];
  let wallIdx = 0;
  for (const run of fenceRunOffsets) {
    const segLen = 14;
    for (let x = run.xStart; x + segLen <= run.xEnd; x += segLen + 0.5) {
      const mx = x + segLen * 0.5;
      const cz0 = morrosRoadCenterZ(x);
      const cz1 = morrosRoadCenterZ(x + segLen);
      const angle = Math.atan2(cz1 - cz0, segLen);
      const nx = -Math.sin(angle);
      const nz = Math.cos(angle);
      const wx = mx + nx * run.side * 6.8;
      const wz = (cz0 + cz1) * 0.5 + nz * run.side * 6.8;
      walls.push({
        id: `morros-wall-fence-${wallIdx++}`,
        x: wx,
        z: wz,
        baseY: terrainHeightAt(wx, wz),
        length: segLen,
        height: 1.15,
        thickness: 0.22,
        rotationY: -angle,
        style: 'madeira',
        color: '#6b4d33',
      });
    }
  }

  // Authentic Brazilian hillside farmhouses ("casinhas de sítio") — original 2 + 2 new in expanded East/North valleys
  const farmSpots: Array<{ x: number; z: number; rotY: number; wall: string; roof: 'colonial' | 'brasilit' }> = [
    { x: 1650, z: 210, rotY: -0.35, wall: '#e8dcc6', roof: 'colonial' },
    { x: 2135, z: -32, rotY: 0.45, wall: '#d9c4a3', roof: 'colonial' },
    { x: 2690, z: -145, rotY: -0.22, wall: '#e4d5bc', roof: 'colonial' },
    { x: 3280, z: 215, rotY: 0.38, wall: '#d8c3a5', roof: 'colonial' },
  ];
  farmSpots.forEach((f, idx) => {
    houses.push({
      id: `morros-house-${idx}`,
      x: f.x,
      z: f.z,
      baseY: terrainHeightAt(f.x, f.z),
      width: 9.2,
      depth: 7.4,
      height: 3.15,
      rotationY: f.rotY,
      wallColor: f.wall,
      trimColor: '#6f4e37',
      accentColor: '#92400e',
      roofStyle: f.roof,
      stories: 1,
      hasWaterTank: true,
      hasVeranda: true,
      styleVariant: 'terrea',
      region: 'morros',
    });
  });

  // 4. Natural rural props (boulders, wooden bench at Vale dos Ventos, water towers)
  const propSpots: Array<{ kind: WorldPropSpec['kind']; x: number; z: number; scale: number; rot: number; color?: string }> = [
    { kind: 'bench', x: 1752, z: 128, scale: 1.1, rot: 0.25 },
    { kind: 'water_tower', x: 1662, z: 214, scale: 1.0, rot: 0.2 },
    { kind: 'crate_stack', x: 1744, z: 130, scale: 0.95, rot: 0.5 },
    { kind: 'water_tower', x: 2704, z: -149, scale: 1.0, rot: -0.4 },
    { kind: 'water_tower', x: 3294, z: 219, scale: 1.0, rot: 0.15 },
    { kind: 'bench', x: 2766, z: -64, scale: 1.1, rot: -0.3 },
    { kind: 'bench', x: 3348, z: 146, scale: 1.1, rot: 0.18 },
  ];
  propSpots.forEach((ps, i) => {
    props.push({
      id: `morros-prop-${i}`,
      kind: ps.kind,
      x: ps.x,
      z: ps.z,
      baseY: terrainHeightAt(ps.x, ps.z),
      rotationY: ps.rot,
      scale: ps.scale,
      color: ps.color,
    });
  });

  // Scattered hillside boulders (original 42 core + 64 expanded across new regions)
  for (let i = 0; i < 42; i++) {
    const rx = 1330 + rng() * 1110;
    const rz = -310 + rng() * 710;
    if (getMorrosMainRoadDistance(rx, rz).dist < 7.2) continue;
    if (getMorrosBranchRoadDistance(rx, rz).dist < 6.0) continue;
    if (Math.hypot(rx - MORROS_SPAWN_POINT.x, rz - MORROS_SPAWN_POINT.z) < 20) continue;
    props.push({
      id: `morros-prop-rock-${i}`,
      kind: 'rock',
      x: rx,
      z: rz,
      baseY: terrainHeightAt(rx, rz) - 0.12,
      rotationY: rng() * Math.PI * 2,
      scale: 0.75 + rng() * 1.45,
      color: i % 3 === 0 ? '#7c746a' : i % 3 === 1 ? '#6e6257' : '#8a8275',
    });
  }
  for (let i = 42; i < 106; i++) {
    const rx = 1300 + rng() * 2600;
    const rz = -860 + rng() * 1560;
    if (getMorrosMainRoadDistance(rx, rz).dist < 7.5) continue;
    if (getMorrosBranchRoadDistance(rx, rz).dist < 6.4) continue;
    if (getMorrosNorthBranchRoadDistance(rx, rz).dist < 6.4) continue;
    if (Math.hypot(rx - MORROS_SPAWN_POINT.x, rz - MORROS_SPAWN_POINT.z) < 24) continue;
    props.push({
      id: `morros-prop-rock-${i}`,
      kind: 'rock',
      x: rx,
      z: rz,
      baseY: terrainHeightAt(rx, rz) - 0.14,
      rotationY: rng() * Math.PI * 2,
      scale: 0.8 + rng() * 1.65,
      color: i % 3 === 0 ? '#6e675e' : i % 3 === 1 ? '#635b52' : '#7a7368',
    });
  }

  // 5. CURATED DECORATIVE SNAGGED KITES ON WIRES, POLES & TREES
  // Real game kite models (tradicional, peixinho, flechinha, raia, raia_veloster)
  // Real silk variety: lisa (solid), listrada (single-color stripes), estampada (prints/patterns)
  const modelCycle: readonly KiteModelId[] = [
    'tradicional',
    'peixinho',
    'raia',
    'flechinha',
    'raia_veloster',
  ];
  const styleCycle: readonly ('lisa' | 'listrada' | 'estampada')[] = [
    'lisa',
    'listrada',
    'estampada',
  ];

  let dkiteIdx = 0;
  const morrosTrees = trees.filter((t) => t.id.startsWith('morros-tree-'));
  const morrosPoles = poles.filter((p) => p.id.startsWith('morros-pole-'));

  const evalWirePoint = (pA: PoleSpec, pB: PoleSpec, offset: number, t: number) => {
    const axDir = Math.cos(pA.rotationY);
    const azDir = -Math.sin(pA.rotationY);
    const bxDir = Math.cos(pB.rotationY);
    const bzDir = -Math.sin(pB.rotationY);
    const signB = axDir * bxDir + azDir * bzDir >= 0 ? 1 : -1;
    const ay = (pA.baseY ?? terrainHeightAt(pA.x, pA.z)) + 8.22;
    const by = (pB.baseY ?? terrainHeightAt(pB.x, pB.z)) + 8.22;
    const sx = pA.x + axDir * offset;
    const sz = pA.z + azDir * offset;
    const ex = pB.x + bxDir * offset * signB;
    const ez = pB.z + bzDir * offset * signB;
    const mx = (sx + ex) * 0.5;
    const my = (ay + by) * 0.5 - (0.52 + Math.abs(offset) * 0.1);
    const mz = (sz + ez) * 0.5;
    const omt = 1 - t;
    const px = omt * omt * sx + 2 * omt * t * mx + t * t * ex;
    const py = omt * omt * ay + 2 * omt * t * my + t * t * by;
    const pz = omt * omt * sz + 2 * omt * t * mz + t * t * ez;
    const tx = 2 * omt * (mx - sx) + 2 * t * (ex - mx);
    const ty = 2 * omt * (my - ay) + 2 * t * (by - my);
    const tz = 2 * omt * (mz - sz) + 2 * t * (ez - mz);
    const tl = Math.hypot(tx, ty, tz) || 1;
    return {
      x: px,
      y: py,
      z: pz,
      tx: tx / tl,
      ty: ty / tl,
      tz: tz / tl,
    };
  };

  // A) Original 22 kites snagged on power wires between poles (preserved identically!)
  const wireLinksMorros = wireLinks.filter((w) => w.id.startsWith('morros-wire-'));
  for (let i = 0; i < wireLinksMorros.length && dkiteIdx < 22; i++) {
    const wl = wireLinksMorros[i];
    const pA = poleById.get(wl.fromPoleId);
    const pB = poleById.get(wl.toPoleId);
    if (!pA || !pB) continue;
    const countOnSpan = i >= 5 && i <= 9 ? 2 : 1;
    for (let c = 0; c < countOnSpan && dkiteIdx < 22; c++) {
      const wireOffset = dkiteIdx % 2 === 0 ? -0.58 : 0.58;
      const wireT = countOnSpan === 2
        ? c === 0 ? 0.28 + rng() * 0.14 : 0.62 + rng() * 0.18
        : 0.22 + rng() * 0.56;
      const pt = evalWirePoint(pA, pB, wireOffset, wireT);
      const modelId = modelCycle[dkiteIdx % modelCycle.length];
      const silkStyle = styleCycle[(dkiteIdx + Math.floor(dkiteIdx / 5)) % styleCycle.length];
      const { customization, rabiolaPalette } = buildDecorativeKiteCustomization(
        modelId,
        silkStyle,
        dkiteIdx,
        rng,
      );
      const hasRab = modelHasRabiola(modelId);
      decorativeKites.push({
        id: `morros-dkite-wire-${dkiteIdx}`,
        host: 'wire',
        hostId: wl.id,
        wireOffset,
        wireT,
        x: pt.x,
        y: pt.y,
        z: pt.z,
        tangentX: pt.tx,
        tangentY: pt.ty,
        tangentZ: pt.tz,
        modelId,
        silkStyle,
        customization,
        rabiolaMeters: hasRab ? 3.2 + rng() * 4.4 : 0,
        rabiolaPalette: hasRab ? rabiolaPalette : undefined,
        secondaryWrapOffset: hasRab && dkiteIdx % 2 === 0 ? (dkiteIdx % 4 === 0 ? 1.15 : -1.25) : 0,
        scale: modelId === 'raia' || modelId === 'raia_veloster' ? 1.7 + rng() * 0.4 : 1.85 + rng() * 0.55,
        tiltAngle: (dkiteIdx % 2 === 0 ? 1 : -1) * (0.28 + rng() * 0.72),
        yawAngle: Math.atan2(pt.tz, -pt.tx) + (rng() - 0.5) * 0.65,
        pitchAngle: 0.18 + rng() * 0.42,
        seed: 1000 + dkiteIdx * 37,
      });
      dkiteIdx++;
    }
  }

  // B) Original 9 kites snagged near utility pole crossarms & insulators (preserved identically!)
  const polePicks = [1, 3, 5, 7, 8, 9, 11, 14, 17];
  for (let i = 0; i < polePicks.length; i++) {
    const pole = morrosPoles[polePicks[i] % morrosPoles.length];
    if (!pole) continue;
    const armSide = (i % 2 === 0 ? 1 : -1) * (0.48 + rng() * 0.25);
    const cosY = Math.cos(pole.rotationY);
    const sinY = Math.sin(pole.rotationY);
    const localOffsetX = armSide * cosY;
    const localOffsetY = 8.18 + (rng() - 0.5) * 0.14;
    const localOffsetZ = -armSide * sinY;
    const py = pole.baseY ?? terrainHeightAt(pole.x, pole.z);
    const modelId = modelCycle[(dkiteIdx + 2) % modelCycle.length];
    const silkStyle = styleCycle[dkiteIdx % styleCycle.length];
    const { customization, rabiolaPalette } = buildDecorativeKiteCustomization(
      modelId,
      silkStyle,
      dkiteIdx,
      rng,
    );
    const hasRab = modelHasRabiola(modelId);
    decorativeKites.push({
      id: `morros-dkite-pole-${dkiteIdx}`,
      host: 'pole',
      hostId: pole.id,
      localOffsetX,
      localOffsetY,
      localOffsetZ,
      x: pole.x + localOffsetX,
      y: py + localOffsetY,
      z: pole.z + localOffsetZ,
      tangentX: cosY,
      tangentY: 0,
      tangentZ: -sinY,
      modelId,
      silkStyle,
      customization,
      rabiolaMeters: hasRab ? 3.0 + rng() * 3.8 : 0,
      rabiolaPalette: hasRab ? rabiolaPalette : undefined,
      secondaryWrapOffset: hasRab ? (i % 2 === 0 ? 0.65 : -0.65) : 0,
      scale: modelId === 'raia' || modelId === 'raia_veloster' ? 1.65 + rng() * 0.35 : 1.75 + rng() * 0.45,
      tiltAngle: (i % 2 === 0 ? -1 : 1) * (0.35 + rng() * 0.68),
      yawAngle: pole.rotationY + (rng() - 0.5) * 0.9,
      pitchAngle: 0.22 + rng() * 0.38,
      seed: 2000 + dkiteIdx * 43,
    });
    dkiteIdx++;
  }

  // C) Original 17 kites snagged in tree canopies (preserved identically!)
  const treeCountForKites = Math.min(17, morrosTrees.length);
  for (let i = 0; i < treeCountForKites; i++) {
    const tree =
      i < 10
        ? morrosTrees[i]
        : morrosTrees[Math.min(morrosTrees.length - 1, 10 + (i - 10) * Math.max(1, Math.floor((Math.min(104, morrosTrees.length) - 10) / 8)))];
    if (!tree) continue;
    const baseY = tree.baseY ?? terrainHeightAt(tree.x, tree.z);
    const off = getTreeBranchLocalOffset(tree.kind, tree.scale, tree.rotationY, 3100 + i * 29);
    const modelId = modelCycle[(dkiteIdx + 1) % modelCycle.length];
    const silkStyle = styleCycle[(dkiteIdx + 2) % styleCycle.length];
    const { customization, rabiolaPalette } = buildDecorativeKiteCustomization(
      modelId,
      silkStyle,
      dkiteIdx,
      rng,
    );
    const hasRab = modelHasRabiola(modelId);
    decorativeKites.push({
      id: `morros-dkite-tree-${dkiteIdx}`,
      host: 'tree',
      hostId: tree.id,
      localOffsetX: off.ox,
      localOffsetY: off.oy,
      localOffsetZ: off.oz,
      x: tree.x + off.ox,
      y: baseY + off.oy,
      z: tree.z + off.oz,
      tangentX: off.tx,
      tangentY: off.ty,
      tangentZ: off.tz,
      modelId,
      silkStyle,
      customization,
      rabiolaMeters: hasRab ? 2.8 + rng() * 4.2 : 0,
      rabiolaPalette: hasRab ? rabiolaPalette : undefined,
      secondaryWrapOffset: hasRab && i % 2 === 0 ? (i % 4 === 0 ? 0.85 : -0.85) : 0,
      scale: modelId === 'raia' || modelId === 'raia_veloster' ? 1.6 + rng() * 0.45 : 1.7 + rng() * 0.5,
      tiltAngle: (i % 2 === 0 ? 1 : -1) * (0.24 + rng() * 0.78),
      yawAngle: Math.atan2(off.ox, off.oz) + (rng() - 0.5) * 1.1,
      pitchAngle: 0.14 + rng() * 0.46,
      seed: 3000 + dkiteIdx * 53,
    });
    dkiteIdx++;
  }

  // D) Expanded 28 additional snagged kites across new East/North/South wires, poles & hillside trees
  const expandedWires = wireLinksMorros.filter(
    (w) =>
      (w.id.startsWith('morros-wire-main-') && Number(w.id.split('-').pop()) >= 19) ||
      w.id.startsWith('morros-wire-north-') ||
      (w.id.startsWith('morros-wire-branch-') && Number(w.id.split('-').pop()) >= 7),
  );
  for (let i = 0; i < expandedWires.length && dkiteIdx < 62; i += 2) {
    const wl = expandedWires[i];
    const pA = poleById.get(wl.fromPoleId);
    const pB = poleById.get(wl.toPoleId);
    if (!pA || !pB) continue;
    const wireOffset = dkiteIdx % 2 === 0 ? -0.58 : 0.58;
    const wireT = 0.24 + rng() * 0.52;
    const pt = evalWirePoint(pA, pB, wireOffset, wireT);
    const modelId = modelCycle[dkiteIdx % modelCycle.length];
    const silkStyle = styleCycle[(dkiteIdx + 1) % styleCycle.length];
    const { customization, rabiolaPalette } = buildDecorativeKiteCustomization(
      modelId,
      silkStyle,
      dkiteIdx,
      rng,
    );
    const hasRab = modelHasRabiola(modelId);
    decorativeKites.push({
      id: `morros-dkite-wire-${dkiteIdx}`,
      host: 'wire',
      hostId: wl.id,
      wireOffset,
      wireT,
      x: pt.x,
      y: pt.y,
      z: pt.z,
      tangentX: pt.tx,
      tangentY: pt.ty,
      tangentZ: pt.tz,
      modelId,
      silkStyle,
      customization,
      rabiolaMeters: hasRab ? 3.2 + rng() * 4.4 : 0,
      rabiolaPalette: hasRab ? rabiolaPalette : undefined,
      secondaryWrapOffset: hasRab && dkiteIdx % 2 === 0 ? 1.1 : 0,
      scale: modelId === 'raia' || modelId === 'raia_veloster' ? 1.7 + rng() * 0.4 : 1.85 + rng() * 0.55,
      tiltAngle: (dkiteIdx % 2 === 0 ? 1 : -1) * (0.28 + rng() * 0.72),
      yawAngle: Math.atan2(pt.tz, -pt.tx) + (rng() - 0.5) * 0.65,
      pitchAngle: 0.18 + rng() * 0.42,
      seed: 4000 + dkiteIdx * 37,
    });
    dkiteIdx++;
  }

  const expandedPoleIds = ['morros-pole-main-22', 'morros-pole-main-29', 'morros-pole-main-36', 'morros-pole-north-3', 'morros-pole-north-7', 'morros-pole-branch-9'];
  for (let i = 0; i < expandedPoleIds.length; i++) {
    const pole = poleById.get(expandedPoleIds[i]);
    if (!pole) continue;
    const armSide = (i % 2 === 0 ? 1 : -1) * (0.5 + rng() * 0.24);
    const cosY = Math.cos(pole.rotationY);
    const sinY = Math.sin(pole.rotationY);
    const localOffsetX = armSide * cosY;
    const localOffsetY = 8.18 + (rng() - 0.5) * 0.14;
    const localOffsetZ = -armSide * sinY;
    const py = pole.baseY ?? terrainHeightAt(pole.x, pole.z);
    const modelId = modelCycle[(dkiteIdx + 2) % modelCycle.length];
    const silkStyle = styleCycle[dkiteIdx % styleCycle.length];
    const { customization, rabiolaPalette } = buildDecorativeKiteCustomization(
      modelId,
      silkStyle,
      dkiteIdx,
      rng,
    );
    const hasRab = modelHasRabiola(modelId);
    decorativeKites.push({
      id: `morros-dkite-pole-${dkiteIdx}`,
      host: 'pole',
      hostId: pole.id,
      localOffsetX,
      localOffsetY,
      localOffsetZ,
      x: pole.x + localOffsetX,
      y: py + localOffsetY,
      z: pole.z + localOffsetZ,
      tangentX: cosY,
      tangentY: 0,
      tangentZ: -sinY,
      modelId,
      silkStyle,
      customization,
      rabiolaMeters: hasRab ? 3.0 + rng() * 3.8 : 0,
      rabiolaPalette: hasRab ? rabiolaPalette : undefined,
      secondaryWrapOffset: hasRab ? (i % 2 === 0 ? 0.65 : -0.65) : 0,
      scale: modelId === 'raia' || modelId === 'raia_veloster' ? 1.65 + rng() * 0.35 : 1.75 + rng() * 0.45,
      tiltAngle: (i % 2 === 0 ? -1 : 1) * (0.35 + rng() * 0.68),
      yawAngle: pole.rotationY + (rng() - 0.5) * 0.9,
      pitchAngle: 0.22 + rng() * 0.38,
      seed: 5000 + dkiteIdx * 43,
    });
    dkiteIdx++;
  }

  for (let i = 0; i < 8 && morrosTrees.length > 130; i++) {
    const tIdx = Math.min(morrosTrees.length - 1, 118 + i * Math.floor((morrosTrees.length - 120) / 8));
    const tree = morrosTrees[tIdx];
    if (!tree) continue;
    const baseY = tree.baseY ?? terrainHeightAt(tree.x, tree.z);
    const off = getTreeBranchLocalOffset(tree.kind, tree.scale, tree.rotationY, 6100 + i * 29);
    const modelId = modelCycle[(dkiteIdx + 1) % modelCycle.length];
    const silkStyle = styleCycle[(dkiteIdx + 2) % styleCycle.length];
    const { customization, rabiolaPalette } = buildDecorativeKiteCustomization(
      modelId,
      silkStyle,
      dkiteIdx,
      rng,
    );
    const hasRab = modelHasRabiola(modelId);
    decorativeKites.push({
      id: `morros-dkite-tree-${dkiteIdx}`,
      host: 'tree',
      hostId: tree.id,
      localOffsetX: off.ox,
      localOffsetY: off.oy,
      localOffsetZ: off.oz,
      x: tree.x + off.ox,
      y: baseY + off.oy,
      z: tree.z + off.oz,
      tangentX: off.tx,
      tangentY: off.ty,
      tangentZ: off.tz,
      modelId,
      silkStyle,
      customization,
      rabiolaMeters: hasRab ? 2.8 + rng() * 4.2 : 0,
      rabiolaPalette: hasRab ? rabiolaPalette : undefined,
      secondaryWrapOffset: hasRab && i % 2 === 0 ? 0.8 : 0,
      scale: modelId === 'raia' || modelId === 'raia_veloster' ? 1.6 + rng() * 0.45 : 1.7 + rng() * 0.5,
      tiltAngle: (i % 2 === 0 ? 1 : -1) * (0.24 + rng() * 0.78),
      yawAngle: Math.atan2(off.ox, off.oz) + (rng() - 0.5) * 1.1,
      pitchAngle: 0.14 + rng() * 0.46,
      seed: 6000 + dkiteIdx * 53,
    });
    dkiteIdx++;
  }
}
