import type { RoadSegmentSpec, TreeSpec, WallSpec, WorldPropSpec } from './types';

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

// ============================================================
// PIPÃO RABIOLUDO COORDINATE CONSTANTS & CURVES
// ============================================================

/**
 * Junction off Estrada do Festival (East / +X side), cleanly south of plant-milho-3 (z = 1520..1580)
 * and north of Corredor da Mata dense roadside woods.
 */
export const PIPAO_JUNCTION_Z = 1612;
export const PIPAO_JUNCTION_ROAD_X = 14.68; // matches scenicRoadCenterX(1612) ≈ 14.68
export const PIPAO_JUNCTION_HEIGHT_Y = 5.77; // matches scenicRoadHeightY(1612) ≈ 5.77

export const PIPAO_WORLD_BOUNDS = {
  minX: 460,
  maxX: 2820,
  minZ: 1320,
  maxZ: 2880,
};

export const CANAVIAL_BOUNDS = {
  minX: 1120,
  maxX: 2560,
  minZ: 1510,
  maxZ: 2720,
};

/**
 * Huge flat, obstacle-free kite-flying clearing positioned BEFORE the Canavial entrance.
 * Zero cane, zero trees, zero houses, zero tents inside ARENA_PIPAO_BOUNDS (+ 26m clear buffer).
 */
export const ARENA_PIPAO_BOUNDS = {
  minX: 740,
  maxX: 1060,
  minZ: 1938,
  maxZ: 2238,
  centerX: 900,
  centerZ: 2088,
  floorY: 14.0,
  bufferMeters: 26,
};

export const PIPAO_TURNAROUND_CENTER = {
  x: 1515,
  z: 1995,
  radius: 38,
};

export const PIPAO_HIGHWAY_START_X = PIPAO_JUNCTION_ROAD_X;
export const PIPAO_HIGHWAY_END_X = 2580;

/**
 * Long scenic winding dirt highway ("Estrada do Canavial") running >2.5km East from Estrada do Festival
 * across rural pasturelands, sweeping around the northern edge of the giant Arena, and deep into the Canavial.
 */
export function estradaCanavialCenterZ(x: number): number {
  if (x <= PIPAO_HIGHWAY_START_X) return PIPAO_JUNCTION_Z;
  const clampedX = Math.min(PIPAO_HIGHWAY_END_X, x);
  const u = (clampedX - PIPAO_HIGHWAY_START_X) / (PIPAO_HIGHWAY_END_X - PIPAO_HIGHWAY_START_X);

  // Start tangent horizontally East at z = 1612, then sweep smoothly into the canavial valley (z ~ 1925..2140)
  const enterT = smoothstep(0.0, 0.44, u);
  const mainSouthDrift = enterT * 318.0; // reaches ~1930 around x ~ 1150

  // Gentle organic rural curves across the pasture approach, then a calm curve past the Arena edge (z ~ 1930)
  const approachWave =
    Math.sin(u * Math.PI * 3.1) * 42.0 * smoothstep(0.06, 0.25, u) * (1 - smoothstep(0.42, 0.65, u));
  const eastSweep = smoothstep(0.68, 1.0, u) * 145.0;
  const fineCurve = Math.sin(u * Math.PI * 5.2 + 0.4) * 18.0 * smoothstep(0.08, 0.92, u);

  return PIPAO_JUNCTION_Z + mainSouthDrift + approachWave + eastSweep + fineCurve;
}

/**
 * Elevation profile along Estrada do Canavial (starts seamlessly at scenicRoadHeightY(1612) ≈ 12.63m).
 */
export function estradaCanavialHeightY(x: number): number {
  const junctionY = PIPAO_JUNCTION_HEIGHT_Y;
  if (x <= PIPAO_HIGHWAY_START_X) return junctionY;
  const clampedX = Math.min(PIPAO_HIGHWAY_END_X, x);
  const u = (clampedX - PIPAO_HIGHWAY_START_X) / (PIPAO_HIGHWAY_END_X - PIPAO_HIGHWAY_START_X);

  const riseToPlateau = junctionY + (ARENA_PIPAO_BOUNDS.floorY - junctionY) * smoothstep(0.03, 0.27, u);
  const ruralSwell =
    Math.sin(u * Math.PI * 5.0) * 1.9 * smoothstep(0.04, 0.16, u) * (1 - smoothstep(0.22, 0.30, u));
  const deepCaneWave = Math.sin(u * Math.PI * 6.0 + 1.1) * 0.85 * smoothstep(0.75, 0.98, u);

  return Math.max(5.5, riseToPlateau + ruralSwell + deepCaneWave);
}

export interface CarreadorSpec {
  id: string;
  name: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  width: number;
}

/**
 * Wide secondary red-earth agricultural carreadores cutting across the giant Canavial
 * at natural slightly skewed angles (drivable by cars & bikes, creating field blocks).
 */
export const CANAVIAL_CARREADORES: CarreadorSpec[] = [
  {
    id: 'carreador-oeste',
    name: 'Carreador Oeste · Canavial',
    x0: 1265,
    z0: 1525,
    x1: 1335,
    z1: 2700,
    width: 6.8,
  },
  {
    id: 'carreador-virada',
    name: 'Carreador da Virada · Canavial',
    x0: 1500,
    z0: 1525,
    x1: 1585,
    z1: 2700,
    width: 7.2,
  },
  {
    id: 'carreador-norte',
    name: 'Carreador Norte · Canavial',
    x0: 1135,
    z0: 1690,
    x1: 2545,
    z1: 1745,
    width: 6.6,
  },
  {
    id: 'carreador-sul',
    name: 'Carreador Sul · Canavial',
    x0: 1135,
    z0: 2495,
    x1: 2545,
    z1: 2435,
    width: 6.6,
  },
  {
    id: 'carreador-leste',
    name: 'Carreador Leste · Canavial',
    x0: 2295,
    z0: 1525,
    x1: 2365,
    z1: 2700,
    width: 6.8,
  },
  {
    id: 'carreador-central',
    name: 'Carreador Central · Canavial',
    x0: 1905,
    z0: 1525,
    x1: 1965,
    z1: 2700,
    width: 7.4,
  },
  {
    id: 'carreador-entrada-arena',
    name: 'Entrada da Arena · Pipão Rabioludo',
    x0: 900,
    z0: estradaCanavialCenterZ(900) - 2,
    x1: 900,
    z1: ARENA_PIPAO_BOUNDS.minZ + 4,
    width: 12.0,
  },
];

export interface CaneTrailSpec {
  id: string;
  name: string;
  baseHalfWidth: number;
  widthVariation: number;
  points: Array<{ x: number; z: number }>;
}

function buildWindingTrailPoints(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  ampPerp: number,
  freq: number,
  phase: number,
  steps = 20,
): Array<{ x: number; z: number }> {
  const pts: Array<{ x: number; z: number }> = [];
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len;
  const nz = dx / len;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const env = Math.sin(t * Math.PI);
    const offset =
      (Math.sin(t * Math.PI * freq + phase) * 0.72 +
        Math.cos(t * Math.PI * (freq * 1.85) - phase * 0.6) * 0.28) *
      ampPerp *
      env;
    pts.push({
      x: x0 + dx * t + nx * offset,
      z: z0 + dz * t + nz * offset,
    });
  }
  return pts;
}

/**
 * Multiple irregular curved/winding footpaths & exploratory tracks weaving inside the tall cane blocks,
 * with varying narrow (2.6m) and wider (4.8m) sections and multiple entrances from roads & Arena edges.
 */
export const CANAVIAL_TRAILS: CaneTrailSpec[] = [
  {
    id: 'trilha-oeste-curva',
    name: 'Trilha da Cana · Oeste',
    baseHalfWidth: 1.55,
    widthVariation: 0.42,
    points: buildWindingTrailPoints(1108, 1985, 1465, 2320, 26, 2.5, 0.3, 22),
  },
  {
    id: 'trilha-virada-sul',
    name: 'Trilha da Virada',
    baseHalfWidth: 1.9,
    widthVariation: 0.48,
    points: buildWindingTrailPoints(1515, 2030, 1925, 2195, 24, 2.4, 1.4, 20),
  },
  {
    id: 'trilha-entrada-sul-cana',
    name: 'Trilha da Borda Oeste',
    baseHalfWidth: 1.45,
    widthVariation: 0.35,
    points: buildWindingTrailPoints(1110, 2180, 1565, 2460, 24, 3.0, 2.1, 20),
  },
  {
    id: 'trilha-central-norte',
    name: 'Trilha Norte do Canavial',
    baseHalfWidth: 1.8,
    widthVariation: 0.45,
    points: buildWindingTrailPoints(1620, 1720, 1930, 2030, 20, 2.4, 0.9, 18),
  },
  {
    id: 'trilha-central-leste',
    name: 'Trilha do Vento Leste',
    baseHalfWidth: 1.6,
    widthVariation: 0.45,
    points: buildWindingTrailPoints(1945, 2135, 2345, 2380, 28, 2.6, 1.8, 22),
  },
  {
    id: 'trilha-central-sul',
    name: 'Trilha da Baixada Sul',
    baseHalfWidth: 1.85,
    widthVariation: 0.46,
    points: buildWindingTrailPoints(1785, 2180, 2050, 2640, 28, 2.7, 0.5, 22),
  },
  {
    id: 'trilha-leste-profunda',
    name: 'Trilha Fundão da Cana',
    baseHalfWidth: 1.45,
    widthVariation: 0.38,
    points: buildWindingTrailPoints(2125, 1730, 2495, 2020, 30, 3.1, 2.6, 22),
  },
  {
    id: 'trilha-diagonal-sul',
    name: 'Atalho do Canavial Sul',
    baseHalfWidth: 2.0,
    widthVariation: 0.5,
    points: buildWindingTrailPoints(1340, 2500, 1785, 2660, 24, 2.1, 1.2, 18),
  },
];

interface CarreadorBounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  halfW: number;
  caneClearDist: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const CARREADOR_BOUNDS: CarreadorBounds[] = CANAVIAL_CARREADORES.map((c) => ({
  x0: c.x0,
  z0: c.z0,
  x1: c.x1,
  z1: c.z1,
  halfW: c.width * 0.5,
  caneClearDist: c.width * 0.5 + 1.9,
  minX: Math.min(c.x0, c.x1),
  maxX: Math.max(c.x0, c.x1),
  minZ: Math.min(c.z0, c.z1),
  maxZ: Math.max(c.z0, c.z1),
}));

interface TrailSegmentBounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  vx: number;
  vz: number;
  invLenSq: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface TrailBounds {
  spec: CaneTrailSpec;
  trailIdx: number;
  maxHalfW: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  segments: TrailSegmentBounds[];
}

const TRAIL_BOUNDS: TrailBounds[] = CANAVIAL_TRAILS.map((tr, trailIdx) => {
  const pts = tr.points;
  const maxHalfW = tr.baseHalfWidth + tr.widthVariation;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  const segments: TrailSegmentBounds[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = pts[k];
    const p1 = pts[k + 1];
    const sMinX = p0.x < p1.x ? p0.x : p1.x;
    const sMaxX = p0.x > p1.x ? p0.x : p1.x;
    const sMinZ = p0.z < p1.z ? p0.z : p1.z;
    const sMaxZ = p0.z > p1.z ? p0.z : p1.z;
    if (sMinX < minX) minX = sMinX;
    if (sMaxX > maxX) maxX = sMaxX;
    if (sMinZ < minZ) minZ = sMinZ;
    if (sMaxZ > maxZ) maxZ = sMaxZ;
    const vx = p1.x - p0.x;
    const vz = p1.z - p0.z;
    const lenSq = vx * vx + vz * vz;
    segments.push({
      x0: p0.x,
      z0: p0.z,
      x1: p1.x,
      z1: p1.z,
      vx,
      vz,
      invLenSq: lenSq > 1e-6 ? 1 / lenSq : 0,
      minX: sMinX,
      maxX: sMaxX,
      minZ: sMinZ,
      maxZ: sMaxZ,
    });
  }
  return {
    spec: tr,
    trailIdx,
    maxHalfW,
    minX,
    maxX,
    minZ,
    maxZ,
    segments,
  };
});

function distToSegment(
  px: number,
  pz: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
): { dist: number; t: number } {
  const vx = x1 - x0;
  const vz = z1 - z0;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-6) {
    return { dist: Math.hypot(px - x0, pz - z0), t: 0 };
  }
  const t = clamp(((px - x0) * vx + (pz - z0) * vz) / lenSq, 0, 1);
  const cx = x0 + vx * t;
  const cz = z0 + vz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t };
}

function distSqToPrecomputedSegment(
  px: number,
  pz: number,
  s: TrailSegmentBounds,
): { distSq: number; t: number } {
  if (s.invLenSq === 0) {
    const dx = px - s.x0;
    const dz = pz - s.z0;
    return { distSq: dx * dx + dz * dz, t: 0 };
  }
  const rawT = ((px - s.x0) * s.vx + (pz - s.z0) * s.vz) * s.invLenSq;
  const t = rawT < 0 ? 0 : rawT > 1 ? 1 : rawT;
  const dx = px - (s.x0 + s.vx * t);
  const dz = pz - (s.z0 + s.vz * t);
  return { distSq: dx * dx + dz * dz, t };
}

function perpDistToHighway(x: number, z: number): number {
  const cz = estradaCanavialCenterZ(x);
  const slope =
    estradaCanavialCenterZ(Math.min(PIPAO_HIGHWAY_END_X, x + 0.5)) -
    estradaCanavialCenterZ(Math.max(PIPAO_HIGHWAY_START_X, x - 0.5));
  return Math.abs(z - cz) / Math.sqrt(1 + slope * slope);
}

export type PipaoSurfaceKind =
  | 'main_road'
  | 'carreador'
  | 'turnaround'
  | 'trail'
  | 'arena'
  | null;

export interface PipaoRoadSurfaceInfo {
  kind: PipaoSurfaceKind;
  edgeFactor: number; // 0 = road centerline, 1 = edge
  tireTrackFactor: number; // 0..1 intensity along twin wheel tracks
}

/**
 * Returns true for coordinates inside Pipão Rabioludo OR inside its East-branch junction corridor off Estrada do Festival.
 */
export function isPipaoRabioludoDomain(x: number, z: number): boolean {
  if (x > 415 && z >= 500 && z <= 3750) return true;
  if (x > PIPAO_JUNCTION_ROAD_X + 4.5 && x <= 415 && z >= 1530 && z <= 2280) {
    const roadZ = estradaCanavialCenterZ(x);
    if (Math.abs(z - roadZ) <= 68) return true;
  }
  return false;
}

export function isInsidePipaoArena(x: number, z: number, pad = 0): boolean {
  return (
    x >= ARENA_PIPAO_BOUNDS.minX - pad &&
    x <= ARENA_PIPAO_BOUNDS.maxX + pad &&
    z >= ARENA_PIPAO_BOUNDS.minZ - pad &&
    z <= ARENA_PIPAO_BOUNDS.maxZ + pad
  );
}

export function getPipaoRoadSurfaceAt(x: number, z: number): PipaoRoadSurfaceInfo {
  // Fast exit outside Pipão X/Z span
  if (x < PIPAO_JUNCTION_ROAD_X - 4 || x > PIPAO_WORLD_BOUNDS.maxX + 60 || z < 1300 || z > 3000) {
    return { kind: null, edgeFactor: 1, tireTrackFactor: 0 };
  }

  // 1. Main Estrada do Canavial (11.5m wide drivable dirt highway)
  if (x >= PIPAO_JUNCTION_ROAD_X - 2 && x <= PIPAO_HIGHWAY_END_X + 6) {
    const dMain = perpDistToHighway(x, z);
    const halfW = 5.75;
    if (dMain <= halfW) {
      const edgeFactor = dMain / halfW;
      const trackA = Math.exp(-Math.pow((dMain - 1.85) / 0.72, 2));
      const trackB = Math.exp(-Math.pow((dMain - 0.15) / 0.55, 2)) * 0.25;
      return {
        kind: 'main_road',
        edgeFactor,
        tireTrackFactor: clamp(trackA + trackB, 0, 1),
      };
    }
  }

  // 2. Curved Red-Earth Turnaround / Patio (visual match to cana2.jpg)
  const dTurnX = x - PIPAO_TURNAROUND_CENTER.x;
  const dTurnZ = z - PIPAO_TURNAROUND_CENTER.z;
  const dTurnSq = dTurnX * dTurnX + dTurnZ * dTurnZ;
  if (dTurnSq <= PIPAO_TURNAROUND_CENTER.radius * PIPAO_TURNAROUND_CENTER.radius) {
    const dTurn = Math.sqrt(dTurnSq);
    const edgeFactor = dTurn / PIPAO_TURNAROUND_CENTER.radius;
    const loopTrack = Math.exp(-Math.pow((dTurn - 22.0) / 2.2, 2));
    return {
      kind: 'turnaround',
      edgeFactor,
      tireTrackFactor: clamp(loopTrack, 0, 1),
    };
  }

  // 3. Open Arena Pipão Rabioludo (clean flat turf)
  if (isInsidePipaoArena(x, z, 0)) {
    return { kind: 'arena', edgeFactor: 0, tireTrackFactor: 0 };
  }

  // 4. Carreadores (secondary dirt roads inside Canavial) with spatial AABB cull
  if (x >= 1110 && x <= 2580 && z >= 1495 && z <= 2740) {
    for (let i = 0; i < CARREADOR_BOUNDS.length; i++) {
      const c = CARREADOR_BOUNDS[i];
      if (
        x < c.minX - c.halfW ||
        x > c.maxX + c.halfW ||
        z < c.minZ - c.halfW ||
        z > c.maxZ + c.halfW
      ) {
        continue;
      }
      const seg = distToSegment(x, z, c.x0, c.z0, c.x1, c.z1);
      if (seg.dist <= c.halfW) {
        const track = Math.exp(-Math.pow((seg.dist - 1.35) / 0.65, 2));
        return {
          kind: 'carreador',
          edgeFactor: seg.dist / c.halfW,
          tireTrackFactor: clamp(track, 0, 1),
        };
      }
    }

    // 5. Winding Cane Trails with trail + segment AABB cull
    for (let i = 0; i < TRAIL_BOUNDS.length; i++) {
      const tb = TRAIL_BOUNDS[i];
      const maxPad = tb.maxHalfW;
      if (
        x < tb.minX - maxPad ||
        x > tb.maxX + maxPad ||
        z < tb.minZ - maxPad ||
        z > tb.maxZ + maxPad
      ) {
        continue;
      }
      const tr = tb.spec;
      const segs = tb.segments;
      const segCount = segs.length;
      const maxPadSq = maxPad * maxPad;
      for (let k = 0; k < segCount; k++) {
        const s = segs[k];
        if (
          x < s.minX - maxPad ||
          x > s.maxX + maxPad ||
          z < s.minZ - maxPad ||
          z > s.maxZ + maxPad
        ) {
          continue;
        }
        const { distSq, t } = distSqToPrecomputedSegment(x, z, s);
        if (distSq > maxPadSq) continue;
        const u = (k + t) / segCount;
        const localHalfW =
          tr.baseHalfWidth + Math.sin(u * Math.PI * 5.0 + tb.trailIdx * 1.7) * tr.widthVariation;
        if (distSq <= localHalfW * localHalfW) {
          const dist = Math.sqrt(distSq);
          return {
            kind: 'trail',
            edgeFactor: dist / Math.max(0.5, localHalfW),
            tireTrackFactor: 0.25 * (1 - dist / Math.max(0.5, localHalfW)),
          };
        }
      }
    }
  }

  return { kind: null, edgeFactor: 1, tireTrackFactor: 0 };
}

export interface CaneVegetationInfo {
  inCane: boolean;
  heightM: number;
  density: number; // 0..1
  bedVariant: number; // 0..1
}

const NO_CANE: CaneVegetationInfo = { inCane: false, heightM: 0, density: 0, bedVariant: 0 };

/**
 * Spatial AABB-accelerated sugarcane field query used by both InstancedMesh chunk placement
 * and runtime cut-kite / kite-line cane snag & drag physics.
 */
export function getCaneVegetationAt(x: number, z: number): CaneVegetationInfo {
  if (
    x < CANAVIAL_BOUNDS.minX - 22 ||
    x > CANAVIAL_BOUNDS.maxX ||
    z < CANAVIAL_BOUNDS.minZ ||
    z > CANAVIAL_BOUNDS.maxZ
  ) {
    return NO_CANE;
  }
  const organicWestEdge =
    CANAVIAL_BOUNDS.minX + Math.sin(z * 0.015) * 14 + Math.cos(z * 0.037) * 7;
  if (x < organicWestEdge) {
    return NO_CANE;
  }

  // Keep Arena + generous obstacle-free buffer completely clear of tall cane
  if (isInsidePipaoArena(x, z, ARENA_PIPAO_BOUNDS.bufferMeters)) {
    return NO_CANE;
  }

  // Keep highway shoulders clear
  if (perpDistToHighway(x, z) < 7.8) {
    return NO_CANE;
  }

  // Keep turnaround apron + rim clear
  const dxTurn = x - PIPAO_TURNAROUND_CENTER.x;
  const dzTurn = z - PIPAO_TURNAROUND_CENTER.z;
  const turnClearR = PIPAO_TURNAROUND_CENTER.radius + 2.6;
  if (dxTurn * dxTurn + dzTurn * dzTurn < turnClearR * turnClearR) {
    return NO_CANE;
  }

  // Keep carreadores + verge clear of overhanging cane blades (AABB filtered)
  for (let i = 0; i < CARREADOR_BOUNDS.length; i++) {
    const c = CARREADOR_BOUNDS[i];
    const clear = c.caneClearDist;
    if (
      x < c.minX - clear ||
      x > c.maxX + clear ||
      z < c.minZ - clear ||
      z > c.maxZ + clear
    ) {
      continue;
    }
    if (distToSegment(x, z, c.x0, c.z0, c.x1, c.z1).dist < clear) {
      return NO_CANE;
    }
  }

  // Keep varied curved trails open so players can explore deep inside the canavial (AABB filtered)
  for (let i = 0; i < TRAIL_BOUNDS.length; i++) {
    const tb = TRAIL_BOUNDS[i];
    const maxClear = tb.maxHalfW + 0.65;
    if (
      x < tb.minX - maxClear ||
      x > tb.maxX + maxClear ||
      z < tb.minZ - maxClear ||
      z > tb.maxZ + maxClear
    ) {
      continue;
    }
    const tr = tb.spec;
    const segs = tb.segments;
    const segCount = segs.length;
    const maxClearSq = maxClear * maxClear;
    for (let k = 0; k < segCount; k++) {
      const s = segs[k];
      if (
        x < s.minX - maxClear ||
        x > s.maxX + maxClear ||
        z < s.minZ - maxClear ||
        z > s.maxZ + maxClear
      ) {
        continue;
      }
      const { distSq, t } = distSqToPrecomputedSegment(x, z, s);
      if (distSq >= maxClearSq) continue;
      const u = (k + t) / segCount;
      const localHalfW =
        tr.baseHalfWidth + Math.sin(u * Math.PI * 5.0 + tb.trailIdx * 1.7) * tr.widthVariation;
      const clearW = localHalfW + 0.65;
      if (distSq < clearW * clearW) {
        return NO_CANE;
      }
    }
  }

  // Tall, dense mature sugarcane (~4.35m - 5.65m, towering above player eye level & hiding fallen kites)
  const patchWave = 0.5 + 0.5 * Math.sin(x * 0.023 + z * 0.019);
  const microWave = 0.5 + 0.5 * Math.cos(x * 0.071 - z * 0.053);
  const heightM = 4.35 + patchWave * 0.85 + microWave * 0.45;
  const density = clamp(0.84 + patchWave * 0.12 + microWave * 0.04, 0.8, 1.0);
  const bedVariant = 0.5 + 0.5 * Math.sin(x * 0.0085 - z * 0.0065);

  return { inCane: true, heightM, density, bedVariant };
}

/**
 * Physical vehicle blocker for the sugarcane field: cars may only travel on Estrada do Canavial,
 * Carreadores, Viradouro, and the open Arena—never cutting across sugarcane or narrow footpaths.
 * Pedestrians on foot do NOT query this blocker so they remain free to walk inside the cane.
 */
export function isPointBlockedForVehicleByCane(
  x: number,
  z: number,
  vehicleRadius = 1.55,
): boolean {
  if (
    x < CANAVIAL_BOUNDS.minX - 24 ||
    x > CANAVIAL_BOUNDS.maxX + vehicleRadius ||
    z < CANAVIAL_BOUNDS.minZ - vehicleRadius ||
    z > CANAVIAL_BOUNDS.maxZ + vehicleRadius
  ) {
    return false;
  }

  if (getPipaoRoadSurfaceAt(x, z).kind === 'trail') {
    return true;
  }
  if (getCaneVegetationAt(x, z).inCane) {
    return true;
  }
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const px = x + Math.cos(ang) * vehicleRadius;
    const pz = z + Math.sin(ang) * vehicleRadius;
    if (getCaneVegetationAt(px, pz).inCane) {
      return true;
    }
  }
  return false;
}

/**
 * Evaluates terrain elevation for Estrada do Canavial + Pipão Rabioludo,
 * blending smoothly into the original western terrain along the z = 1612 junction.
 */
export function pipaoRabioludoTerrainHeightAt(
  x: number,
  z: number,
  westernBaseHeight: number,
): number {
  const highwayY = estradaCanavialHeightY(x);
  const eastOpenT = smoothstep(690, 1110, x);

  const hasRoadCorridor = x >= PIPAO_JUNCTION_ROAD_X - 4 && x <= PIPAO_HIGHWAY_END_X + 20;
  let roadZ = PIPAO_JUNCTION_Z;
  let dRoad = Infinity;
  if (hasRoadCorridor || eastOpenT < 1) {
    roadZ = estradaCanavialCenterZ(x);
    const slope =
      estradaCanavialCenterZ(Math.min(PIPAO_HIGHWAY_END_X, x + 0.5)) -
      estradaCanavialCenterZ(Math.max(PIPAO_HIGHWAY_START_X, x - 0.5));
    dRoad = Math.abs(z - roadZ) / Math.sqrt(1 + slope * slope);
  }

  let pastureH = 0;
  if (eastOpenT < 1) {
    const pastureRoll =
      Math.sin(x * 0.017 + z * 0.013) * 3.8 +
      Math.cos(z * 0.021 - x * 0.011) * 2.6 +
      Math.sin((x - z) * 0.032) * 1.1;
    const flankRise = dRoad > 22 ? smoothstep(22, 185, dRoad) * (8.5 + pastureRoll) : 0;
    const farBorderHills =
      dRoad > 230
        ? smoothstep(230, 520, dRoad) * (34.0 + Math.sin(x * 0.012 + z * 0.01) * 11.0)
        : 0;
    pastureH = highwayY + flankRise + farBorderHills;
  }

  let plateauH = 0;
  if (eastOpenT > 0) {
    const inCanavial =
      x >= CANAVIAL_BOUNDS.minX - 60 &&
      x <= CANAVIAL_BOUNDS.maxX + 60 &&
      z >= CANAVIAL_BOUNDS.minZ - 60 &&
      z <= CANAVIAL_BOUNDS.maxZ + 60;
    const caneRoll =
      Math.sin(x * 0.014 + 0.4) * 1.15 +
      Math.cos(z * 0.016 - x * 0.009) * 0.95 +
      Math.sin((x + z) * 0.038) * 0.35;
    let hillRise = 0;
    if (!inCanavial) {
      const outX = Math.max(0, CANAVIAL_BOUNDS.minX - x, x - CANAVIAL_BOUNDS.maxX);
      const outZ = Math.max(0, CANAVIAL_BOUNDS.minZ - z, z - CANAVIAL_BOUNDS.maxZ);
      const outDist = Math.hypot(outX, outZ);
      if (outDist > 25) {
        hillRise =
          smoothstep(25, 340, outDist) *
          (34.0 + 11.0 * Math.sin(x * 0.009 + z * 0.011) + 5.5 * Math.cos(x * 0.02 - z * 0.015));
      }
    }
    plateauH = ARENA_PIPAO_BOUNDS.floorY + (inCanavial ? caneRoll : caneRoll * 1.6) + hillRise;
  }

  let pH =
    eastOpenT <= 0
      ? pastureH
      : eastOpenT >= 1
        ? plateauH
        : pastureH + (plateauH - pastureH) * eastOpenT;

  // Keep Arena Pipão Rabioludo + 26m skirt completely flat at floorY (14.0m) for multi-bot kite flying
  if (
    x > ARENA_PIPAO_BOUNDS.minX - 36 &&
    x < ARENA_PIPAO_BOUNDS.maxX + 36 &&
    z > ARENA_PIPAO_BOUNDS.minZ - 36 &&
    z < ARENA_PIPAO_BOUNDS.maxZ + 36
  ) {
    const dxArena = Math.max(0, ARENA_PIPAO_BOUNDS.minX - x, x - ARENA_PIPAO_BOUNDS.maxX);
    const dzArena = Math.max(0, ARENA_PIPAO_BOUNDS.minZ - z, z - ARENA_PIPAO_BOUNDS.maxZ);
    const distArena = Math.hypot(dxArena, dzArena);
    if (distArena < 36) {
      const arenaBlend = 1 - smoothstep(10, 36, distArena);
      pH = pH + (ARENA_PIPAO_BOUNDS.floorY - pH) * arenaBlend;
    }
  }

  // Keep turnaround apron gently leveled around highway height
  const turnRPad = PIPAO_TURNAROUND_CENTER.radius + 14;
  if (
    Math.abs(x - PIPAO_TURNAROUND_CENTER.x) < turnRPad &&
    Math.abs(z - PIPAO_TURNAROUND_CENTER.z) < turnRPad
  ) {
    const dTurn = Math.hypot(x - PIPAO_TURNAROUND_CENTER.x, z - PIPAO_TURNAROUND_CENTER.z);
    if (dTurn < turnRPad) {
      const turnBlend = 1 - smoothstep(PIPAO_TURNAROUND_CENTER.radius - 4, turnRPad, dTurn);
      const padY = estradaCanavialHeightY(PIPAO_TURNAROUND_CENTER.x);
      pH = pH + (padY - pH) * turnBlend;
    }
  }

  // Flatten Estrada do Canavial roadbed cleanly across a wide margin (11m flat plateau + 24m shoulder)
  // so 8-10m terrain grid triangles never clip upward through the dirt road edges.
  if (hasRoadCorridor && dRoad < 24.0) {
    const roadBlend = 1 - smoothstep(11.0, 24.0, dRoad);
    // Tiny realistic dirt road irregularity (±3.5cm) confined to road centerline
    const rutMicro = dRoad < 6.0 ? Math.sin(x * 0.16) * 0.035 * (1 - smoothstep(3.5, 6.0, dRoad)) : 0;
    pH = pH + (highwayY + rutMicro - pH) * roadBlend;
  }

  // Smoothly blend with western Estrada do Festival world across the curved junction corridor (x <= 510)
  if (x <= 510) {
    const eastBlend = smoothstep(415, 510, x);
    const jxBlend = smoothstep(PIPAO_JUNCTION_ROAD_X + 4.5, PIPAO_JUNCTION_ROAD_X + 22, x);
    const jzBlend = 1 - smoothstep(22, 62, Math.abs(z - roadZ));
    const junctionCorridorBlend = jxBlend * jzBlend;
    const totalBlend = eastBlend > junctionCorridorBlend ? eastBlend : junctionCorridorBlend;
    return westernBaseHeight + (pH - westernBaseHeight) * totalBlend;
  }

  return pH;
}

export interface PopulatePipaoParams {
  trees: TreeSpec[];
  dirtRoads: RoadSegmentSpec[];
  walls: WallSpec[];
  props: WorldPropSpec[];
  terrainHeightAt: (x: number, z: number) => number;
}

/**
 * Populates drivable dirt highways, carreadores, turnaround apron, curved cane trails,
 * rural border fences, and perimeter native tree groves for Pipão Rabioludo.
 * STRICT: Spawns ZERO bots, ZERO xepeiros, ZERO decorative kites, and ZERO obstacles inside ARENA_PIPAO_BOUNDS.
 */
export function populatePipaoRabioludoGeometry(params: PopulatePipaoParams): void {
  const { trees, dirtRoads, walls, props, terrainHeightAt } = params;
  const rand = seededRandom(20261211);

  // 1. Long curved Estrada do Canavial (wide 11.5m terra batida dirt highway from Estrada do Festival to x = 2580)
  const stepX = 18;
  let segIdx = 0;
  for (let x = PIPAO_HIGHWAY_START_X; x < PIPAO_HIGHWAY_END_X; x += stepX) {
    const xNext = Math.min(PIPAO_HIGHWAY_END_X, x + stepX);
    const xm = (x + xNext) * 0.5;
    const z0 = estradaCanavialCenterZ(x);
    const z1 = estradaCanavialCenterZ(xNext);
    const zm = (z0 + z1) * 0.5;
    const dx = xNext - x;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) + 1.2;
    const rotY = Math.atan2(dx, dz);

    dirtRoads.push({
      id: `pipao-estrada-${segIdx++}`,
      name: 'Estrada do Canavial',
      kind: 'dirt',
      x: xm,
      z: zm,
      width: 11.5,
      length: len,
      rotationY: rotY,
      baseY: terrainHeightAt(xm, zm),
      followTerrain: true,
    });
  }

  // 2. Curved Red-Earth Turnaround Apron ("Viradouro do Canavial" matching cana2.jpg) & Arena gate apron
  dirtRoads.push({
    id: 'pipao-turnaround-main',
    name: 'Viradouro do Canavial',
    kind: 'dirt',
    x: PIPAO_TURNAROUND_CENTER.x,
    z: PIPAO_TURNAROUND_CENTER.z,
    width: PIPAO_TURNAROUND_CENTER.radius * 1.45,
    length: PIPAO_TURNAROUND_CENTER.radius * 1.55,
    rotationY: 0.28,
    baseY: terrainHeightAt(PIPAO_TURNAROUND_CENTER.x, PIPAO_TURNAROUND_CENTER.z),
    followTerrain: true,
  });
  dirtRoads.push({
    id: 'pipao-arena-gate-apron',
    name: 'Chegada da Arena',
    kind: 'dirt',
    x: ARENA_PIPAO_BOUNDS.centerX,
    z: ARENA_PIPAO_BOUNDS.minZ - 1,
    width: 22,
    length: 16,
    rotationY: 0,
    baseY: terrainHeightAt(ARENA_PIPAO_BOUNDS.centerX, ARENA_PIPAO_BOUNDS.minZ - 1),
    followTerrain: true,
  });

  // 3. Intersecting dirt Carreadores (wide enough for cars to drive inside Canavial)
  for (const c of CANAVIAL_CARREADORES) {
    const totalLen = Math.hypot(c.x1 - c.x0, c.z1 - c.z0);
    const chunks = Math.max(1, Math.ceil(totalLen / 180));
    const dx = c.x1 - c.x0;
    const dz = c.z1 - c.z0;
    const rotY = Math.atan2(dx, dz);
    for (let k = 0; k < chunks; k++) {
      const t0 = k / chunks;
      const t1 = (k + 1) / chunks;
      const tm = (t0 + t1) * 0.5;
      const mx = c.x0 + dx * tm;
      const mz = c.z0 + dz * tm;
      const segLen = totalLen / chunks + 1.4;
      dirtRoads.push({
        id: `${c.id}-${k}`,
        name: c.name,
        kind: 'dirt',
        x: mx,
        z: mz,
        width: c.width,
        length: segLen,
        rotationY: rotY,
        baseY: terrainHeightAt(mx, mz),
        followTerrain: true,
      });
    }
  }

  // 4. Curved & varied dirt footpaths inside the Canavial (so trails show worn earth beneath the tall cane)
  for (const tr of CANAVIAL_TRAILS) {
    for (let k = 0; k < tr.points.length - 1; k++) {
      const p0 = tr.points[k];
      const p1 = tr.points[k + 1];
      const mx = (p0.x + p1.x) * 0.5;
      const mz = (p0.z + p1.z) * 0.5;
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const u = (k + 0.5) / (tr.points.length - 1);
      const localWidth = Math.max(
        2.2,
        2 * (tr.baseHalfWidth + Math.sin(u * Math.PI * 5.0) * tr.widthVariation * 0.6),
      );
      dirtRoads.push({
        id: `${tr.id}-seg-${k}`,
        name: tr.name,
        kind: 'dirt',
        x: mx,
        z: mz,
        width: localWidth,
        length: Math.hypot(dx, dz) + 0.9,
        rotationY: Math.atan2(dx, dz),
        baseY: terrainHeightAt(mx, mz),
        followTerrain: true,
      });
    }
  }

  // 5. Wooden pasture fences strictly along the rural approach corridor (x = 90..1080), never inside Arena or Cane trails
  let fenceIdx = 0;
  for (let x = 90; x < 1070; x += 48) {
    const zc = estradaCanavialCenterZ(x);
    const zNext = estradaCanavialCenterZ(x + 12);
    const dx = 12;
    const dz = zNext - zc;
    const rotY = Math.atan2(dx, dz);
    const perpX = Math.cos(rotY);
    const perpZ = -Math.sin(rotY);
    const fwdX = Math.sin(rotY);
    const fwdZ = Math.cos(rotY);
    const side = (Math.floor(x / 48) % 2 === 0 ? 1 : -1) as 1 | -1;
    // Keep Arena entrance corridor open without pasture fences blocking access
    if (x >= 700 && x <= 1080 && side === 1) continue;
    const bx = x + perpX * side * 9.6;
    const bz = zc + perpZ * side * 9.6;

    for (let sub = 0; sub < 2; sub++) {
      const off = (sub - 0.5) * 4.6;
      const wx = bx + fwdX * off;
      const wz = bz + fwdZ * off;
      if (isInsidePipaoArena(wx, wz, ARENA_PIPAO_BOUNDS.bufferMeters + 16)) continue;
      walls.push({
        id: `pipao-fence-${fenceIdx++}`,
        x: wx,
        z: wz,
        baseY: terrainHeightAt(wx, wz),
        length: 4.5,
        height: 1.05,
        thickness: 0.2,
        rotationY: rotY + Math.PI / 2,
        style: 'madeira',
        color: '#7d502d',
        hasGate: false,
      });
    }
  }

  // 6. Native Brazilian trees strictly along rural corridor & outer Canavial capões (NEVER inside ARENA_PIPAO_BOUNDS!)
  let treeSeq = 0;
  const isClearForTree = (tx: number, tz: number): boolean => {
    if (isInsidePipaoArena(tx, tz, ARENA_PIPAO_BOUNDS.bufferMeters + 14)) return false;
    if (tx >= 710 && tx <= 1140 && tz >= estradaCanavialCenterZ(tx) - 8 && tz <= 2295) {
      return false;
    }
    if (perpDistToHighway(tx, tz) < 11.0) return false;
    if (
      Math.hypot(tx - PIPAO_TURNAROUND_CENTER.x, tz - PIPAO_TURNAROUND_CENTER.z) <
      PIPAO_TURNAROUND_CENTER.radius + 8
    ) {
      return false;
    }
    if (getCaneVegetationAt(tx, tz).inCane) return false;
    for (const c of CANAVIAL_CARREADORES) {
      if (distToSegment(tx, tz, c.x0, c.z0, c.x1, c.z1).dist < c.width * 0.5 + 5.0) {
        return false;
      }
    }
    return true;
  };

  // Rural approach trees (x = 95..1095)
  for (let i = 0; i < 240; i++) {
    const tx = 95 + rand() * 995;
    const zc = estradaCanavialCenterZ(tx);
    const side = rand() < 0.5 ? -1 : 1;
    const offset = 15 + rand() * 210;
    const tz = zc + side * offset;
    if (!isClearForTree(tx, tz)) continue;

    const ty = terrainHeightAt(tx, tz);
    const slope = Math.max(
      Math.abs(terrainHeightAt(tx + 2.5, tz) - ty),
      Math.abs(terrainHeightAt(tx - 2.5, tz) - ty),
      Math.abs(terrainHeightAt(tx, tz + 2.5) - ty),
      Math.abs(terrainHeightAt(tx, tz - 2.5) - ty),
    );
    if (slope > 1.45) continue;

    const rKind = rand();
    const kind: TreeSpec['kind'] = rKind < 0.55 ? 'mango' : rKind < 0.85 ? 'ipe' : 'palm';
    trees.push({
      id: `t-pipao-rural-${treeSeq++}`,
      x: tx,
      z: tz,
      kind,
      scale: 0.95 + rand() * 0.85,
      rotationY: rand() * Math.PI * 2,
      baseY: ty,
    });
  }

  // Outer perimeter capão clusters framing the distant horizon outside Canavial borders (as in cana2.jpg)
  const capaoClusters: Array<{ x: number; z: number; count: number; radius: number }> = [
    { x: 1180, z: 1455, count: 24, radius: 48 },
    { x: 1850, z: 1445, count: 28, radius: 56 },
    { x: 2420, z: 1460, count: 24, radius: 46 },
    { x: 2645, z: 1920, count: 26, radius: 52 },
    { x: 2635, z: 2450, count: 28, radius: 55 },
    { x: 1960, z: 2785, count: 30, radius: 60 },
    { x: 1360, z: 2775, count: 24, radius: 50 },
  ];
  for (const cl of capaoClusters) {
    for (let i = 0; i < cl.count; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * cl.radius;
      const tx = cl.x + Math.cos(ang) * dist;
      const tz = cl.z + Math.sin(ang) * dist;
      if (!isClearForTree(tx, tz)) continue;
      const ty = terrainHeightAt(tx, tz);
      const rKind = rand();
      trees.push({
        id: `t-pipao-capao-${treeSeq++}`,
        x: tx,
        z: tz,
        kind: rKind < 0.62 ? 'mango' : rKind < 0.9 ? 'ipe' : 'palm',
        scale: 1.0 + rand() * 0.9,
        rotationY: rand() * Math.PI * 2,
        baseY: ty,
      });
    }
  }

  // Sparse roadside rocks outside roadbeds & outside Arena
  for (let r = 0; r < 24; r++) {
    const rx = 140 + rand() * 920;
    const rz = estradaCanavialCenterZ(rx) + (rand() < 0.5 ? -1 : 1) * (14 + rand() * 95);
    if (!isClearForTree(rx, rz)) continue;
    props.push({
      id: `prop-pipao-rock-${r}`,
      kind: 'rock',
      x: rx,
      z: rz,
      baseY: terrainHeightAt(rx, rz),
      rotationY: rand() * Math.PI * 2,
      scale: 0.8 + rand() * 1.1,
    });
  }
}
