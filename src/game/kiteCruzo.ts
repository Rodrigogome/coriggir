import { cloneCustomization, type KiteCustomizationConfig, type KiteModelId } from './kiteCustomization';
import { kiteHasRabiola } from './kiteInventory';
import type { LineCruzoPin } from './kiteLine';
import { computeLineDuelRates, getLineTypeSpec } from './kiteLineTypes';
import { computeRabiolaLossProfile, type KitePhysicsState } from './kitePhysics';
import type { RabiolaSnagPin } from './kiteRabiola';
import { CANAVIAL_BOUNDS, getCaneVegetationAt } from './pipaoRabioludoLayout';
import type { TreeSpec } from './types';
import { queryTreesInBounds } from './worldLayout';
import {
  computeKiteFrameSamplePoints,
  type ObstacleSnagBy,
  type ObstacleSnagHit,
  type ObstacleSnagKind,
  type WorldObstacleSnagIndex,
} from './obstacleSnag';

const _cutTreeQueryScratch: TreeSpec[] = [];

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const CRUZO_CONSTANTS = {
  engageDistanceM: 1.05, // Closest 3D polyline distance to catch into a cruzo
  contactDistanceM: 1.2, // Max 3D separation where active main-line abrasion/cutting can advance
  breakDistanceM: 1.85, // Distance beyond which crossed lines slip apart and reset contest
  minParamU: 0.05,
  maxParamU: 0.95,
  // Walkable neighborhood, Bairro, Festival, Mata & Pipão Rabioludo bounds so cut kites remain recoverable
  playableMinX: -420,
  playableMaxX: 2780,
  playableMinZ: -404,
  playableMaxZ: 3720,
  pickupRadiusHoriz: 3.4,
  pickupRadiusVert: 3.0,
};

// =============================================================================
// VARIÁVEIS CONFIGURÁVEIS — RESISTÊNCIA DA LINHA E REGRAS DE APARO
// =============================================================================
/** Multiplicador global de resistência das linhas no cruzo (1.0 = padrão; >1 = demora mais para cortar). */
export const LINE_RESISTANCE_MULTIPLIER = 1.0;
/** Distância máxima real (m) mantida para referência geométrica do cabresto (APARO DESATIVADO). */
export const CABRESTO_APARO_DISTANCE_M = 0.62;
/** Distância máxima de contato físico real (m) entre linhas principais para permitir atrito/corte no cruzo. */
export const REAL_CRUZO_CONTACT_DISTANCE_M = 0.65;
/** Peso base extra aplicado na linha do jogador/bot quando uma pipa aparada pendura na rabiola (mais leve e natural). */
export const HANGING_RABIOLA_WEIGHT = 0.24;
/** Chance independente (0..1) de cada pipa voada (com rabiola) embolar durante a queda (~30%, faixa 25%-35%). */
export const VOADA_EMBOLADA_CHANCE = 0.30;
/** Chance adicional (0..1) de embolar ao sofrer giro brusco em queda livre. */
export const VOADA_EMBOLADA_SHARP_SPIN_CHANCE = 0.18;
/** Tempo mínimo (s) após o corte antes de uma pipa voada começar a embolar. */
export const VOADA_EMBOLADA_MIN_DELAY_SEC = 1.4;
/** Tempo máximo (s) após o corte para iniciar a embolada. */
export const VOADA_EMBOLADA_MAX_DELAY_SEC = 4.6;
/** Âncoras locais reais do cabresto (triângulo de amarração da pipa). */
export interface CabrestoGeometry {
  top: Vec3;
  bottom: Vec3;
  knot: Vec3;
}
export interface ModelAparoRules {
  line: boolean;
  rabiola: boolean;
  cabresto: boolean;
}
/**
 * Regras obrigatórias de aparo por modelo (iguais para jogador e bots):
 * - Nenhuma pipa pode ser aparada pelo cabresto.
 * - Raia e Veloster NÃO possuem rabiola: aparo exclusivamente pela linha.
 * - Pipa comum (tradicional), Flexinha (flechinha) e Peixinho: linha e rabiola.
 */
export function getAparoRulesForModel(modelId?: KiteModelId | null): ModelAparoRules {
  const hasRab = modelId ? kiteHasRabiola(modelId) : true;
  return {
    line: true,
    rabiola: hasRab,
    cabresto: false,
  };
}
/** Verifica se uma parte específica pode ser usada para aparar o modelo informado. */
export function canAparoHitPartForModel(
  modelId: KiteModelId | null | undefined,
  hitPart: string | null | undefined,
): boolean {
  if (!hitPart) return false;
  const p = hitPart.toLowerCase();
  if (p.includes('cabresto') || p.includes('bridle')) return false;
  if (p.includes('rabiola') || p.includes('tail')) {
    return modelId ? kiteHasRabiola(modelId) : true;
  }
  return p === 'line' || p === 'trailing_line' || p === 'kite_body';
}
/** Nenhuma pipa (incluindo Raia e Veloster) pode ser aparada pelo cabresto. */
export function isIgnoredAparoHitPart(hitPart: string | null | undefined): boolean {
  if (!hitPart) return false;
  const p = hitPart.toLowerCase();
  return p.includes('cabresto') || p.includes('bridle');
}

export interface ClosestLineMatch {
  dist: number;
  paramA: number;
  paramB: number;
  ptA: Vec3;
  ptB: Vec3;
  dirA: Vec3;
  dirB: Vec3;
}

export type CruzoContactPhase = 'sliding' | 'locked_one' | 'locked_two';

export interface CruzoContactState {
  active: boolean;
  botId: string | null;
  sPlayer: number;
  sBot: number;
  contactPoint: Vec3;
  hookNormalPlayer: Vec3;
  hookNormalBot: Vec3;
  botCutDamage: number; // 0..1 (>=1 => bot line cut)
  playerCutDamage: number; // 0..1 (>=1 => player line cut)
  relativeSlideSpeed: number;
  hasPrevContact: boolean;
  prevContactPoint: Vec3;
  cooldownTimer: number;
  lastMatchDist?: number;
  // Etapa 9: sliding -> 1/2-point lock, secondary contact wear & break hysteresis
  contactPhase?: CruzoContactPhase;
  hasSecondaryContact?: boolean;
  sPlayer2?: number;
  sBot2?: number;
  contactPoint2?: Vec3;
  hookNormalPlayer2?: Vec3;
  hookNormalBot2?: Vec3;
  botCutDamage2?: number;
  playerCutDamage2?: number;
  lockGrip?: number;
  contactElapsedSec?: number;
  breakGraceTimer?: number;
}

export function createInitialCruzoState(): CruzoContactState {
  return {
    active: false,
    botId: null,
    sPlayer: 0.5,
    sBot: 0.5,
    contactPoint: { x: 0, y: 0, z: 0 },
    hookNormalPlayer: { x: 0, y: 1, z: 0 },
    hookNormalBot: { x: 0, y: -1, z: 0 },
    botCutDamage: 0,
    playerCutDamage: 0,
    relativeSlideSpeed: 0,
    hasPrevContact: false,
    prevContactPoint: { x: 0, y: 0, z: 0 },
    cooldownTimer: 0,
    lastMatchDist: 0,
    contactPhase: 'sliding',
    hasSecondaryContact: false,
    sPlayer2: 0.5,
    sBot2: 0.5,
    contactPoint2: { x: 0, y: 0, z: 0 },
    hookNormalPlayer2: { x: 0, y: 1, z: 0 },
    hookNormalBot2: { x: 0, y: -1, z: 0 },
    botCutDamage2: 0,
    playerCutDamage2: 0,
    lockGrip: 0,
    contactElapsedSec: 0,
    breakGraceTimer: 0,
  };
}

export function resetCruzoState(state: CruzoContactState): void {
  state.active = false;
  state.botId = null;
  state.botCutDamage = 0;
  state.playerCutDamage = 0;
  state.relativeSlideSpeed = 0;
  state.hasPrevContact = false;
  state.lastMatchDist = 0;
  state.contactPhase = 'sliding';
  state.hasSecondaryContact = false;
  state.sPlayer2 = 0.5;
  state.sBot2 = 0.5;
  state.botCutDamage2 = 0;
  state.playerCutDamage2 = 0;
  state.lockGrip = 0;
  state.contactElapsedSec = 0;
  state.breakGraceTimer = 0;
}

export interface LineContactExclusion {
  sLine: number;
  contactPoint: Vec3;
  dist: number;
  attachMode?: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line';
}

export function isSameLineContact(
  sLineA: number,
  ptA: Vec3,
  sLineB: number,
  ptB: Vec3,
): boolean {
  const dU = Math.abs(sLineA - sLineB);
  const dist3D = Math.hypot(ptA.x - ptB.x, ptA.y - ptB.y, ptA.z - ptB.z);
  return (dU < 0.14 && dist3D < 8.5) || dist3D < 2.6;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dot3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  return ax * bx + ay * by + az * bz;
}

export interface ClosestSegmentPairOut {
  distSq: number;
  t1: number;
  t2: number;
  c1x: number;
  c1y: number;
  c1z: number;
  c2x: number;
  c2y: number;
  c2z: number;
}

/**
 * Zero-allocation exact closest points between two 3D line segments P1->Q1 and P2->Q2.
 */
export function closestSegmentPair3DInto(
  p1x: number,
  p1y: number,
  p1z: number,
  q1x: number,
  q1y: number,
  q1z: number,
  p2x: number,
  p2y: number,
  p2z: number,
  q2x: number,
  q2y: number,
  q2z: number,
  out: ClosestSegmentPairOut,
): ClosestSegmentPairOut {
  const d1x = q1x - p1x;
  const d1y = q1y - p1y;
  const d1z = q1z - p1z;
  const d2x = q2x - p2x;
  const d2y = q2y - p2y;
  const d2z = q2z - p2z;
  const rx = p1x - p2x;
  const ry = p1y - p2y;
  const rz = p1z - p2z;

  const a = dot3(d1x, d1y, d1z, d1x, d1y, d1z);
  const e = dot3(d2x, d2y, d2z, d2x, d2y, d2z);
  const f = dot3(d2x, d2y, d2z, rx, ry, rz);

  let s = 0;
  let t = 0;

  if (a <= 1e-6 && e <= 1e-6) {
    out.distSq = dot3(rx, ry, rz, rx, ry, rz);
    out.t1 = 0;
    out.t2 = 0;
    out.c1x = p1x;
    out.c1y = p1y;
    out.c1z = p1z;
    out.c2x = p2x;
    out.c2y = p2y;
    out.c2z = p2z;
    return out;
  }
  if (a <= 1e-6) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = dot3(d1x, d1y, d1z, rx, ry, rz);
    if (e <= 1e-6) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = dot3(d1x, d1y, d1z, d2x, d2y, d2z);
      const denom = a * e - b * b;
      if (denom !== 0) {
        s = clamp((b * f - c * e) / denom, 0, 1);
      } else {
        s = 0;
      }
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }

  const c1x = p1x + d1x * s;
  const c1y = p1y + d1y * s;
  const c1z = p1z + d1z * s;
  const c2x = p2x + d2x * t;
  const c2y = p2y + d2y * t;
  const c2z = p2z + d2z * t;
  const dx = c1x - c2x;
  const dy = c1y - c2y;
  const dz = c1z - c2z;

  out.distSq = dx * dx + dy * dy + dz * dz;
  out.t1 = s;
  out.t2 = t;
  out.c1x = c1x;
  out.c1y = c1y;
  out.c1z = c1z;
  out.c2x = c2x;
  out.c2y = c2y;
  out.c2z = c2z;
  return out;
}

/**
 * Computes exact closest points between two 3D line segments P1->Q1 and P2->Q2.
 */
export function closestSegmentPair3D(
  p1x: number,
  p1y: number,
  p1z: number,
  q1x: number,
  q1y: number,
  q1z: number,
  p2x: number,
  p2y: number,
  p2z: number,
  q2x: number,
  q2y: number,
  q2z: number,
): { distSq: number; t1: number; t2: number; c1: Vec3; c2: Vec3 } {
  const d1x = q1x - p1x;
  const d1y = q1y - p1y;
  const d1z = q1z - p1z;
  const d2x = q2x - p2x;
  const d2y = q2y - p2y;
  const d2z = q2z - p2z;
  const rx = p1x - p2x;
  const ry = p1y - p2y;
  const rz = p1z - p2z;

  const a = dot3(d1x, d1y, d1z, d1x, d1y, d1z);
  const e = dot3(d2x, d2y, d2z, d2x, d2y, d2z);
  const f = dot3(d2x, d2y, d2z, rx, ry, rz);

  let s = 0;
  let t = 0;

  if (a <= 1e-6 && e <= 1e-6) {
    return {
      distSq: dot3(rx, ry, rz, rx, ry, rz),
      t1: 0,
      t2: 0,
      c1: { x: p1x, y: p1y, z: p1z },
      c2: { x: p2x, y: p2y, z: p2z },
    };
  }
  if (a <= 1e-6) {
    s = 0;
    t = clamp(f / e, 0, 1);
  } else {
    const c = dot3(d1x, d1y, d1z, rx, ry, rz);
    if (e <= 1e-6) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else {
      const b = dot3(d1x, d1y, d1z, d2x, d2y, d2z);
      const denom = a * e - b * b;
      if (denom !== 0) {
        s = clamp((b * f - c * e) / denom, 0, 1);
      } else {
        s = 0;
      }
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = clamp((b - c) / a, 0, 1);
      }
    }
  }

  const c1x = p1x + d1x * s;
  const c1y = p1y + d1y * s;
  const c1z = p1z + d1z * s;
  const c2x = p2x + d2x * t;
  const c2y = p2y + d2y * t;
  const c2z = p2z + d2z * t;
  const dx = c1x - c2x;
  const dy = c1y - c2y;
  const dz = c1z - c2z;

  return {
    distSq: dx * dx + dy * dy + dz * dz,
    t1: s,
    t2: t,
    c1: { x: c1x, y: c1y, z: c1z },
    c2: { x: c2x, y: c2y, z: c2z },
  };
}

export interface PolylineExcludeWindow {
  paramA: number;
  paramB: number;
  minSepA: number;
  minSepB: number;
}

/**
 * Finds the closest crossing between two 3D polylines within custom U/V bounds.
 * Zero per-pair heap allocations; skips polylines/segments outside maxDistThreshold when given.
 */
export function findClosestPolylineCrossing(
  posA: Float32Array,
  startNodeA: number,
  nodeCountA: number,
  posB: Float32Array,
  startNodeB: number,
  nodeCountB: number,
  minParamA = CRUZO_CONSTANTS.minParamU,
  maxParamA = CRUZO_CONSTANTS.maxParamU,
  minParamB = CRUZO_CONSTANTS.minParamU,
  maxParamB = CRUZO_CONSTANTS.maxParamU,
  maxDistThreshold?: number,
  excludeWindow?: PolylineExcludeWindow,
): ClosestLineMatch | null {
  const spanA = nodeCountA - 1 - startNodeA;
  const spanB = nodeCountB - 1 - startNodeB;
  if (spanA < 2 || spanB < 2) return null;

  const hasMaxThreshold =
    maxDistThreshold !== undefined && Number.isFinite(maxDistThreshold) && maxDistThreshold >= 0;

  let bMinX = Infinity;
  let bMaxX = -Infinity;
  let bMinY = Infinity;
  let bMaxY = -Infinity;
  let bMinZ = Infinity;
  let bMaxZ = -Infinity;
  if (hasMaxThreshold) {
    let aMinX = Infinity;
    let aMaxX = -Infinity;
    let aMinY = Infinity;
    let aMaxY = -Infinity;
    let aMinZ = Infinity;
    let aMaxZ = -Infinity;
    for (let i = startNodeA; i < nodeCountA; i++) {
      const idx = i * 3;
      const x = posA[idx];
      const y = posA[idx + 1];
      const z = posA[idx + 2];
      if (x < aMinX) aMinX = x;
      if (x > aMaxX) aMaxX = x;
      if (y < aMinY) aMinY = y;
      if (y > aMaxY) aMaxY = y;
      if (z < aMinZ) aMinZ = z;
      if (z > aMaxZ) aMaxZ = z;
    }
    for (let j = startNodeB; j < nodeCountB; j++) {
      const idx = j * 3;
      const x = posB[idx];
      const y = posB[idx + 1];
      const z = posB[idx + 2];
      if (x < bMinX) bMinX = x;
      if (x > bMaxX) bMaxX = x;
      if (y < bMinY) bMinY = y;
      if (y > bMaxY) bMaxY = y;
      if (z < bMinZ) bMinZ = z;
      if (z > bMaxZ) bMaxZ = z;
    }
    const pad = maxDistThreshold!;
    if (
      aMaxX < bMinX - pad ||
      aMinX > bMaxX + pad ||
      aMaxY < bMinY - pad ||
      aMinY > bMaxY + pad ||
      aMaxZ < bMinZ - pad ||
      aMinZ > bMaxZ + pad
    ) {
      return null;
    }
  }

  let bestDistSq = hasMaxThreshold ? maxDistThreshold! * maxDistThreshold! + 1e-6 : Infinity;
  let bestParamA = 0.5;
  let bestParamB = 0.5;
  let bestAx = 0;
  let bestAy = 0;
  let bestAz = 0;
  let bestBx = 0;
  let bestBy = 0;
  let bestBz = 0;
  let bestD1x = 0;
  let bestD1y = 1;
  let bestD1z = 0;
  let bestD2x = 0;
  let bestD2y = 1;
  let bestD2z = 0;
  let found = false;

  let boundDist = hasMaxThreshold ? maxDistThreshold! : Infinity;

  for (let i = startNodeA; i < nodeCountA - 1; i++) {
    const i0 = i * 3;
    const i1 = (i + 1) * 3;
    const p1x = posA[i0];
    const p1y = posA[i0 + 1];
    const p1z = posA[i0 + 2];
    const q1x = posA[i1];
    const q1y = posA[i1 + 1];
    const q1z = posA[i1 + 2];

    const segAMinX = (p1x < q1x ? p1x : q1x) - boundDist;
    const segAMaxX = (p1x > q1x ? p1x : q1x) + boundDist;
    const segAMinY = (p1y < q1y ? p1y : q1y) - boundDist;
    const segAMaxY = (p1y > q1y ? p1y : q1y) + boundDist;
    const segAMinZ = (p1z < q1z ? p1z : q1z) - boundDist;
    const segAMaxZ = (p1z > q1z ? p1z : q1z) + boundDist;

    if (
      hasMaxThreshold &&
      (segAMaxX < bMinX ||
        segAMinX > bMaxX ||
        segAMaxY < bMinY ||
        segAMinY > bMaxY ||
        segAMaxZ < bMinZ ||
        segAMinZ > bMaxZ)
    ) {
      continue;
    }

    const d1x = q1x - p1x;
    const d1y = q1y - p1y;
    const d1z = q1z - p1z;
    const a = d1x * d1x + d1y * d1y + d1z * d1z;

    for (let j = startNodeB; j < nodeCountB - 1; j++) {
      const j0 = j * 3;
      const j1 = (j + 1) * 3;
      const p2x = posB[j0];
      const p2y = posB[j0 + 1];
      const p2z = posB[j0 + 2];
      const q2x = posB[j1];
      const q2y = posB[j1 + 1];
      const q2z = posB[j1 + 2];

      if (Number.isFinite(boundDist)) {
        const s2MaxX = p2x > q2x ? p2x : q2x;
        const s2MinX = p2x < q2x ? p2x : q2x;
        if (s2MaxX < segAMinX || s2MinX > segAMaxX) continue;
        const s2MaxY = p2y > q2y ? p2y : q2y;
        const s2MinY = p2y < q2y ? p2y : q2y;
        if (s2MaxY < segAMinY || s2MinY > segAMaxY) continue;
        const s2MaxZ = p2z > q2z ? p2z : q2z;
        const s2MinZ = p2z < q2z ? p2z : q2z;
        if (s2MaxZ < segAMinZ || s2MinZ > segAMaxZ) continue;
      }

      const d2x = q2x - p2x;
      const d2y = q2y - p2y;
      const d2z = q2z - p2z;
      const rx = p1x - p2x;
      const ry = p1y - p2y;
      const rz = p1z - p2z;

      const e = d2x * d2x + d2y * d2y + d2z * d2z;
      const f = d2x * rx + d2y * ry + d2z * rz;

      let s = 0;
      let t = 0;

      if (a <= 1e-6 && e <= 1e-6) {
        s = 0;
        t = 0;
      } else if (a <= 1e-6) {
        s = 0;
        t = f / e;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
      } else {
        const c = d1x * rx + d1y * ry + d1z * rz;
        if (e <= 1e-6) {
          t = 0;
          s = -c / a;
          if (s < 0) s = 0;
          else if (s > 1) s = 1;
        } else {
          const b = d1x * d2x + d1y * d2y + d1z * d2z;
          const denom = a * e - b * b;
          if (denom !== 0) {
            s = (b * f - c * e) / denom;
            if (s < 0) s = 0;
            else if (s > 1) s = 1;
          } else {
            s = 0;
          }
          t = (b * s + f) / e;
          if (t < 0) {
            t = 0;
            s = -c / a;
            if (s < 0) s = 0;
            else if (s > 1) s = 1;
          } else if (t > 1) {
            t = 1;
            s = (b - c) / a;
            if (s < 0) s = 0;
            else if (s > 1) s = 1;
          }
        }
      }

      const c1x = p1x + d1x * s;
      const c1y = p1y + d1y * s;
      const c1z = p1z + d1z * s;
      const c2x = p2x + d2x * t;
      const c2y = p2y + d2y * t;
      const c2z = p2z + d2z * t;
      const dx = c1x - c2x;
      const dy = c1y - c2y;
      const dz = c1z - c2z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq < bestDistSq) {
        const uA = (i - startNodeA + s) / spanA;
        const uB = (j - startNodeB + t) / spanB;
        if (uA < minParamA || uA > maxParamA || uB < minParamB || uB > maxParamB) {
          continue;
        }
        if (
          excludeWindow &&
          (Math.abs(uA - excludeWindow.paramA) < excludeWindow.minSepA ||
            Math.abs(uB - excludeWindow.paramB) < excludeWindow.minSepB)
        ) {
          continue;
        }
        bestDistSq = distSq;
        boundDist = Math.sqrt(distSq);
        bestParamA = uA;
        bestParamB = uB;
        bestAx = c1x;
        bestAy = c1y;
        bestAz = c1z;
        bestBx = c2x;
        bestBy = c2y;
        bestBz = c2z;
        bestD1x = d1x;
        bestD1y = d1y;
        bestD1z = d1z;
        bestD2x = d2x;
        bestD2y = d2y;
        bestD2z = d2z;
        found = true;
      }
    }
  }

  if (!found || !Number.isFinite(bestDistSq)) return null;
  const lenA = Math.sqrt(bestD1x * bestD1x + bestD1y * bestD1y + bestD1z * bestD1z) || 1;
  const lenB = Math.sqrt(bestD2x * bestD2x + bestD2y * bestD2y + bestD2z * bestD2z) || 1;
  return {
    dist: Math.sqrt(bestDistSq),
    paramA: bestParamA,
    paramB: bestParamB,
    ptA: { x: bestAx, y: bestAy, z: bestAz },
    ptB: { x: bestBx, y: bestBy, z: bestBz },
    dirA: { x: bestD1x / lenA, y: bestD1y / lenA, z: bestD1z / lenA },
    dirB: { x: bestD2x / lenB, y: bestD2y / lenB, z: bestD2z / lenB },
  };
}

export function findSecondaryPolylineCrossing(
  posA: Float32Array,
  startNodeA: number,
  nodeCountA: number,
  posB: Float32Array,
  startNodeB: number,
  nodeCountB: number,
  primaryParamA: number,
  primaryParamB: number,
  minSepA: number,
  minSepB: number,
  minParamA = CRUZO_CONSTANTS.minParamU,
  maxParamA = CRUZO_CONSTANTS.maxParamU,
  minParamB = CRUZO_CONSTANTS.minParamU,
  maxParamB = CRUZO_CONSTANTS.maxParamU,
  maxDistThreshold?: number,
): ClosestLineMatch | null {
  return findClosestPolylineCrossing(
    posA,
    startNodeA,
    nodeCountA,
    posB,
    startNodeB,
    nodeCountB,
    minParamA,
    maxParamA,
    minParamB,
    maxParamB,
    maxDistThreshold,
    {
      paramA: primaryParamA,
      paramB: primaryParamB,
      minSepA,
      minSepB,
    },
  );
}

let _sweptScratchA = new Float32Array(128 * 3);
let _sweptScratchB = new Float32Array(128 * 3);

function ensureSweptScratch(which: 'A' | 'B', minFloats: number): Float32Array {
  if (which === 'A') {
    if (_sweptScratchA.length < minFloats) {
      _sweptScratchA = new Float32Array(Math.max(minFloats, _sweptScratchA.length * 2));
    }
    return _sweptScratchA;
  }
  if (_sweptScratchB.length < minFloats) {
    _sweptScratchB = new Float32Array(Math.max(minFloats, _sweptScratchB.length * 2));
  }
  return _sweptScratchB;
}

/**
 * Zero-tunneling continuous crossing detector across [prev -> curr] motion.
 * Checks current positions first (fast path); if missed and previous positions are provided,
 * sweeps intermediate sub-steps (tau = 0.5, 0.25, 0.75) and opposing-side sign flips
 * so fast line sweeps never pass through each other undetected.
 */
export function findSweptPolylineCrossing(
  posA: Float32Array,
  prevPosA: Float32Array | undefined,
  startNodeA: number,
  nodeCountA: number,
  posB: Float32Array,
  prevPosB: Float32Array | undefined,
  startNodeB: number,
  nodeCountB: number,
  minParamA = CRUZO_CONSTANTS.minParamU,
  maxParamA = CRUZO_CONSTANTS.maxParamU,
  minParamB = CRUZO_CONSTANTS.minParamU,
  maxParamB = CRUZO_CONSTANTS.maxParamU,
  maxDistThreshold?: number,
): ClosestLineMatch | null {
  const direct = findClosestPolylineCrossing(
    posA,
    startNodeA,
    nodeCountA,
    posB,
    startNodeB,
    nodeCountB,
    minParamA,
    maxParamA,
    minParamB,
    maxParamB,
    maxDistThreshold,
  );
  if (direct) return direct;

  const hasPrevA =
    prevPosA !== undefined && prevPosA !== posA && prevPosA.length >= nodeCountA * 3;
  const hasPrevB =
    prevPosB !== undefined && prevPosB !== posB && prevPosB.length >= nodeCountB * 3;
  if (!hasPrevA && !hasPrevB) return null;

  let maxDispSq = 0;
  if (hasPrevA) {
    for (let i = startNodeA; i < nodeCountA; i++) {
      const idx = i * 3;
      const dx = posA[idx] - prevPosA![idx];
      const dy = posA[idx + 1] - prevPosA![idx + 1];
      const dz = posA[idx + 2] - prevPosA![idx + 2];
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq > maxDispSq) maxDispSq = dSq;
    }
  }
  if (hasPrevB) {
    for (let j = startNodeB; j < nodeCountB; j++) {
      const idx = j * 3;
      const dx = posB[idx] - prevPosB![idx];
      const dy = posB[idx + 1] - prevPosB![idx + 1];
      const dz = posB[idx + 2] - prevPosB![idx + 2];
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq > maxDispSq) maxDispSq = dSq;
    }
  }
  if (maxDispSq < 0.0025) return null;

  const neededA = nodeCountA * 3;
  const neededB = nodeCountB * 3;
  const bufA = hasPrevA ? ensureSweptScratch('A', neededA) : posA;
  const bufB = hasPrevB ? ensureSweptScratch('B', neededB) : posB;

  const maxDisp = Math.sqrt(maxDispSq);
  const subStepCount = maxDisp > 2.2 ? 7 : maxDisp > 0.65 ? 3 : 1;

  let bestTauMatch: ClosestLineMatch | null = null;
  for (let k = 1; k <= subStepCount; k++) {
    const tau = k / (subStepCount + 1);
    const invTau = 1 - tau;
    if (hasPrevA) {
      for (let i = startNodeA * 3; i < neededA; i++) {
        bufA[i] = prevPosA![i] * invTau + posA[i] * tau;
      }
    }
    if (hasPrevB) {
      for (let j = startNodeB * 3; j < neededB; j++) {
        bufB[j] = prevPosB![j] * invTau + posB[j] * tau;
      }
    }
    const m = findClosestPolylineCrossing(
      bufA,
      startNodeA,
      nodeCountA,
      bufB,
      startNodeB,
      nodeCountB,
      minParamA,
      maxParamA,
      minParamB,
      maxParamB,
      maxDistThreshold,
    );
    if (m && (!bestTauMatch || m.dist < bestTauMatch.dist)) {
      bestTauMatch = m;
      if (m.dist <= 0.15) break;
    }
  }

  if (bestTauMatch) {
    // Map swept crossing onto current endpoints while preserving swept contact accuracy
    const sA = samplePolylineAtParam(posA, startNodeA, nodeCountA, bestTauMatch.paramA);
    const sB = samplePolylineAtParam(posB, startNodeB, nodeCountB, bestTauMatch.paramB);
    const midDist = Math.hypot(
      sA.point.x - sB.point.x,
      sA.point.y - sB.point.y,
      sA.point.z - sB.point.z,
    );
    const capDist =
      maxDistThreshold !== undefined
        ? Math.min(bestTauMatch.dist, maxDistThreshold * 0.92, midDist)
        : bestTauMatch.dist;
    return {
      dist: capDist,
      paramA: bestTauMatch.paramA,
      paramB: bestTauMatch.paramB,
      ptA: bestTauMatch.ptA,
      ptB: bestTauMatch.ptB,
      dirA: sA.tangent,
      dirB: sB.tangent,
    };
  }

  // Fallback check: fast step jumped completely across the opposing line between t=0 and t=1
  const prevBest = findClosestPolylineCrossing(
    hasPrevA ? prevPosA! : posA,
    startNodeA,
    nodeCountA,
    hasPrevB ? prevPosB! : posB,
    startNodeB,
    nodeCountB,
    minParamA,
    maxParamA,
    minParamB,
    maxParamB,
    maxDistThreshold !== undefined ? maxDistThreshold + maxDisp * 1.1 : undefined,
  );
  if (prevBest) {
    const sA0 = prevBest.ptA;
    const sB0 = prevBest.ptB;
    const sA1 = samplePolylineAtParam(posA, startNodeA, nodeCountA, prevBest.paramA);
    const sB1 = samplePolylineAtParam(posB, startNodeB, nodeCountB, prevBest.paramB);
    const dotSign =
      (sA0.x - sB0.x) * (sA1.point.x - sB1.point.x) +
      (sA0.y - sB0.y) * (sA1.point.y - sB1.point.y) +
      (sA0.z - sB0.z) * (sA1.point.z - sB1.point.z);
    if (dotSign < 0) {
      return {
        dist: Math.min(prevBest.dist, maxDistThreshold ?? prevBest.dist) * 0.5,
        paramA: prevBest.paramA,
        paramB: prevBest.paramB,
        ptA: {
          x: (sA0.x + sA1.point.x) * 0.5,
          y: (sA0.y + sA1.point.y) * 0.5,
          z: (sA0.z + sA1.point.z) * 0.5,
        },
        ptB: {
          x: (sB0.x + sB1.point.x) * 0.5,
          y: (sB0.y + sB1.point.y) * 0.5,
          z: (sB0.z + sB1.point.z) * 0.5,
        },
        dirA: sA1.tangent,
        dirB: sB1.tangent,
      };
    }
  }

  return null;
}

/**
 * Finds the closest crossing between two 3D line polylines within their flying spans.
 */
export function findClosestLineCrossing(
  posA: Float32Array,
  startNodeA: number,
  nodeCountA: number,
  posB: Float32Array,
  startNodeB: number,
  nodeCountB: number,
  maxDistThreshold?: number,
): ClosestLineMatch | null {
  return findClosestPolylineCrossing(
    posA,
    startNodeA,
    nodeCountA,
    posB,
    startNodeB,
    nodeCountB,
    CRUZO_CONSTANTS.minParamU,
    CRUZO_CONSTANTS.maxParamU,
    CRUZO_CONSTANTS.minParamU,
    CRUZO_CONSTANTS.maxParamU,
    maxDistThreshold,
  );
}

export interface CruzoStepCandidate {
  botId: string;
  botLineId: string;
  botKite: KitePhysicsState;
  linePositions: Float32Array;
  prevLinePositions?: Float32Array;
  startNode: number;
  nodeCount: number;
  modelId?: string;
  kiteScale?: number;
}

export interface CruzoStepResult {
  active: boolean;
  engagedBotId: string | null;
  playerPin: LineCruzoPin | null;
  botPin: LineCruzoPin | null;
  playerPins?: LineCruzoPin[];
  botPins?: LineCruzoPin[];
  contactPhase?: CruzoContactPhase;
  botCut: boolean;
  playerCut: boolean;
  botCutProgress: number; // 0..1
  playerCutProgress: number; // 0..1
  cutParamPlayer?: number | null;
  cutParamBot?: number | null;
  cutPoint?: Vec3 | null;
}

/**
 * Splits a kite's total nominal line length at the exact cut parameter (0 = hand, 1 = kite)
 * into the reel-side stub that stays on the hand/carretilha and the trailing piece
 * that remains anchored to the severed kite.
 */
export function computeCutLineSegments(
  totalLineLength: number,
  cutParamU: number,
): {
  normalizedCutParam: number;
  reelStubMeters: number;
  trailingKiteMeters: number;
} {
  const normalizedCutParam = clamp(
    cutParamU,
    CRUZO_CONSTANTS.minParamU,
    CRUZO_CONSTANTS.maxParamU,
  );
  const total = Math.max(0.5, totalLineLength);
  return {
    normalizedCutParam,
    reelStubMeters: Math.max(0.35, total * normalizedCutParam),
    trailingKiteMeters: Math.max(0.35, total * (1 - normalizedCutParam)),
  };
}

/**
 * Measures the exact 3D polyline arc length from startNode (hand/reel exit, u=0)
 * up to cutParamU (reelStubMeters) and from cutParamU to the bridle knot (u=1, trailingKiteMeters).
 * Ensures severed lines match the real 3D cut position even when nominal lineLength has slack.
 */
export function measurePolylineSliceLengths(
  positions: Float32Array,
  startNode: number,
  nodeCount: number,
  cutParamU: number,
): {
  normalizedCutParam: number;
  totalCurveMeters: number;
  reelStubMeters: number;
  trailingKiteMeters: number;
  cutPoint: Vec3;
} {
  const normalizedCutParam = clamp(
    cutParamU,
    CRUZO_CONSTANTS.minParamU,
    0.985,
  );
  const span = nodeCount - 1 - startNode;
  if (span < 1 || positions.length < nodeCount * 3) {
    return {
      normalizedCutParam,
      totalCurveMeters: 1.0,
      reelStubMeters: Math.max(0.35, normalizedCutParam),
      trailingKiteMeters: Math.max(0.35, 1 - normalizedCutParam),
      cutPoint: { x: 0, y: 0, z: 0 },
    };
  }

  const fIdx = startNode + normalizedCutParam * span;
  const cutSeg = Math.max(startNode, Math.min(nodeCount - 2, Math.floor(fIdx)));
  const alpha = clamp(fIdx - cutSeg, 0, 1);

  let reelSide = 0;
  let kiteSide = 0;
  for (let i = startNode; i < nodeCount - 1; i++) {
    const i0 = i * 3;
    const i1 = (i + 1) * 3;
    const segLen = Math.hypot(
      positions[i1] - positions[i0],
      positions[i1 + 1] - positions[i0 + 1],
      positions[i1 + 2] - positions[i0 + 2],
    );
    if (i < cutSeg) {
      reelSide += segLen;
    } else if (i === cutSeg) {
      reelSide += segLen * alpha;
      kiteSide += segLen * (1 - alpha);
    } else {
      kiteSide += segLen;
    }
  }

  const p0 = cutSeg * 3;
  const p1 = (cutSeg + 1) * 3;
  const cutPoint: Vec3 = {
    x: positions[p0] + (positions[p1] - positions[p0]) * alpha,
    y: positions[p0 + 1] + (positions[p1 + 1] - positions[p0 + 1]) * alpha,
    z: positions[p0 + 2] + (positions[p1 + 2] - positions[p0 + 2]) * alpha,
  };

  const reelStubMeters = Math.max(0.35, reelSide);
  const trailingKiteMeters = Math.max(0.35, kiteSide);
  return {
    normalizedCutParam,
    totalCurveMeters: Math.max(0.7, reelSide + kiteSide),
    reelStubMeters,
    trailingKiteMeters,
    cutPoint,
  };
}

export interface StepCruzoOptions {
  playerPrevPositions?: Float32Array;
  playerModelId?: string;
  playerKiteScale?: number;
  resolvePlayerLineAtParam?: (paramU: number) => {
    lineId: string;
    playerDurabilityMult?: number;
  };
}

/**
 * Evaluates and solves physical 3D line crossing (cruzo) between the player's
 * active flying line and all flying bot lines, applying swept zero-tunneling detection,
 * 1-or-2-point sliding lock & friction wear, coupled snag reaction, hook-pin deflection,
 * and strong-pull rupture at the point of greatest wear.
 */
export function stepCruzoSystem(
  cruzo: CruzoContactState,
  playerKite: KitePhysicsState,
  playerLinePos: Float32Array,
  playerStartNode: number,
  playerNodeCount: number,
  playerLineId: string,
  candidates: readonly CruzoStepCandidate[],
  dt: number,
  botDurabilityOverrides?: Record<string, number>,
  snagExclusions?: ReadonlyMap<string, LineContactExclusion>,
  options?: StepCruzoOptions,
): CruzoStepResult {
  if (cruzo.cooldownTimer > 0) {
    cruzo.cooldownTimer = Math.max(0, cruzo.cooldownTimer - dt);
  }

  if (playerKite.mode !== 'flying' || dt <= 0) {
    resetCruzoState(cruzo);
    return {
      active: false,
      engagedBotId: null,
      playerPin: null,
      botPin: null,
      botCut: false,
      playerCut: false,
      botCutProgress: 0,
      playerCutProgress: 0,
    };
  }

  const playerPrevPos = options?.playerPrevPositions;
  let matched: CruzoStepCandidate | null = null;
  let matchInfo: ClosestLineMatch | null = null;

  if (cruzo.active && cruzo.botId) {
    let currentTarget: CruzoStepCandidate | undefined;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (c.botId === cruzo.botId && c.botKite.mode === 'flying') {
        currentTarget = c;
        break;
      }
    }
    if (currentTarget) {
      const m = findSweptPolylineCrossing(
        playerLinePos,
        playerPrevPos,
        playerStartNode,
        playerNodeCount,
        currentTarget.linePositions,
        currentTarget.prevLinePositions,
        currentTarget.startNode,
        currentTarget.nodeCount,
        0.025,
        0.985,
        0.025,
        0.99,
        CRUZO_CONSTANTS.breakDistanceM,
      );
      if (m && m.dist <= CRUZO_CONSTANTS.breakDistanceM) {
        const excl = snagExclusions?.get(currentTarget.botId);
        const midPt = {
          x: (m.ptA.x + m.ptB.x) * 0.5,
          y: (m.ptA.y + m.ptB.y) * 0.5,
          z: (m.ptA.z + m.ptB.z) * 0.5,
        };
        const blockedBySnag =
          excl !== undefined &&
          excl.attachMode !== 'kite_body' &&
          isSameLineContact(m.paramA, midPt, excl.sLine, excl.contactPoint) &&
          excl.dist + 0.10 < m.dist;
        if (!blockedBySnag) {
          matched = currentTarget;
          matchInfo = m;
          cruzo.breakGraceTimer = 0;
        }
      } else if ((cruzo.breakGraceTimer ?? 0) < 0.22 && (cruzo.contactElapsedSec ?? 0) > 0.04) {
        // Brief break hysteresis prevents sub-frame oscillation or fast sweep drop-off
        const mGrace = findClosestPolylineCrossing(
          playerLinePos,
          playerStartNode,
          playerNodeCount,
          currentTarget.linePositions,
          currentTarget.startNode,
          currentTarget.nodeCount,
          0.025,
          0.985,
          0.025,
          0.99,
          CRUZO_CONSTANTS.breakDistanceM * 1.22,
        );
        if (mGrace) {
          cruzo.breakGraceTimer = (cruzo.breakGraceTimer ?? 0) + dt;
          matched = currentTarget;
          matchInfo = mGrace;
        }
      }
    }
    if (!matched) {
      resetCruzoState(cruzo);
    }
  }

  if (!matched && cruzo.cooldownTimer <= 0) {
    let bestDist = CRUZO_CONSTANTS.engageDistanceM;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      if (cand.botKite.mode !== 'flying') continue;
      const m = findSweptPolylineCrossing(
        playerLinePos,
        playerPrevPos,
        playerStartNode,
        playerNodeCount,
        cand.linePositions,
        cand.prevLinePositions,
        cand.startNode,
        cand.nodeCount,
        0.025,
        0.985,
        0.025,
        0.99,
        bestDist,
      );
      if (m && m.dist <= bestDist) {
        const excl = snagExclusions?.get(cand.botId);
        const midPt = {
          x: (m.ptA.x + m.ptB.x) * 0.5,
          y: (m.ptA.y + m.ptB.y) * 0.5,
          z: (m.ptA.z + m.ptB.z) * 0.5,
        };
        if (
          excl &&
          excl.attachMode !== 'kite_body' &&
          isSameLineContact(m.paramA, midPt, excl.sLine, excl.contactPoint) &&
          excl.dist + 0.10 < m.dist
        ) {
          continue;
        }
        bestDist = m.dist;
        matched = cand;
        matchInfo = m;
      }
    }
    if (matched && matchInfo) {
      cruzo.active = true;
      cruzo.botId = matched.botId;
      cruzo.sPlayer = matchInfo.paramA;
      cruzo.sBot = matchInfo.paramB;
      cruzo.botCutDamage = 0;
      cruzo.playerCutDamage = 0;
      cruzo.botCutDamage2 = 0;
      cruzo.playerCutDamage2 = 0;
      cruzo.hasSecondaryContact = false;
      cruzo.sPlayer2 = matchInfo.paramA;
      cruzo.sBot2 = matchInfo.paramB;
      cruzo.contactPhase = 'sliding';
      cruzo.lockGrip = 0;
      cruzo.contactElapsedSec = 0;
      cruzo.breakGraceTimer = 0;
      cruzo.hasPrevContact = false;
      cruzo.lastMatchDist = matchInfo.dist;
    }
  }

  if (!matched || !matchInfo) {
    return {
      active: false,
      engagedBotId: null,
      playerPin: null,
      botPin: null,
      botCut: false,
      playerCut: false,
      botCutProgress: 0,
      playerCutProgress: 0,
    };
  }

  cruzo.lastMatchDist = matchInfo.dist;
  cruzo.contactElapsedSec = (cruzo.contactElapsedSec ?? 0) + dt;

  // Check if the two crossed lines wrap/cross at a second separated contact point
  const secondaryMatch = findSecondaryPolylineCrossing(
    playerLinePos,
    playerStartNode,
    playerNodeCount,
    matched.linePositions,
    matched.startNode,
    matched.nodeCount,
    matchInfo.paramA,
    matchInfo.paramB,
    0.14,
    0.14,
    0.025,
    0.985,
    0.025,
    0.99,
    CRUZO_CONSTANTS.contactDistanceM * 1.08,
  );

  // Smooth parameter slide along both lines (reduced slip once friction locks)
  const lockBlendScale = cruzo.contactPhase === 'sliding' ? 1.0 : 0.72;
  const paramBlend = 1 - Math.exp(-14 * lockBlendScale * dt);
  cruzo.sPlayer += (matchInfo.paramA - cruzo.sPlayer) * paramBlend;
  cruzo.sBot += (matchInfo.paramB - cruzo.sBot) * paramBlend;

  // Tension-weighted shared crossing point so higher-tension line holds straighter
  // and lower-tension line bends & hooks around the crossing point
  const tP = clamp(playerKite.tension + (playerKite.isPulling ? 0.25 : 0), 0.1, 1.25);
  const tB = clamp(matched.botKite.tension + (matched.botKite.isPulling ? 0.25 : 0), 0.1, 1.25);
  const weightPlayer = tP / (tP + tB);

  const sharedX = matchInfo.ptB.x + (matchInfo.ptA.x - matchInfo.ptB.x) * weightPlayer;
  const sharedY = matchInfo.ptB.y + (matchInfo.ptA.y - matchInfo.ptB.y) * weightPlayer;
  const sharedZ = matchInfo.ptB.z + (matchInfo.ptA.z - matchInfo.ptB.z) * weightPlayer;

  const kiteRelSpeed = Math.hypot(
    playerKite.vx - matched.botKite.vx,
    playerKite.vy - matched.botKite.vy,
    playerKite.vz - matched.botKite.vz,
  );
  if (cruzo.hasPrevContact) {
    const moveDist = Math.hypot(
      sharedX - cruzo.prevContactPoint.x,
      sharedY - cruzo.prevContactPoint.y,
      sharedZ - cruzo.prevContactPoint.z,
    );
    cruzo.relativeSlideSpeed = moveDist / Math.max(0.004, dt) + kiteRelSpeed * 0.45;
  } else {
    cruzo.relativeSlideSpeed = kiteRelSpeed * 0.45;
  }

  cruzo.prevContactPoint = { x: sharedX, y: sharedY, z: sharedZ };
  cruzo.hasPrevContact = true;
  cruzo.contactPoint = { x: sharedX, y: sharedY, z: sharedZ };

  // Compute perpendicular wrap/hook vector from cross(dirA, dirB) so lines visibly pinch & hook
  let nx = matchInfo.dirA.y * matchInfo.dirB.z - matchInfo.dirA.z * matchInfo.dirB.y;
  let ny = matchInfo.dirA.z * matchInfo.dirB.x - matchInfo.dirA.x * matchInfo.dirB.z;
  let nz = matchInfo.dirA.x * matchInfo.dirB.y - matchInfo.dirA.y * matchInfo.dirB.x;
  const nLen = Math.hypot(nx, ny, nz);
  const crossingAngleSin = clamp(nLen, 0, 1);
  if (nLen < 1e-4) {
    nx = 0;
    ny = 1;
    nz = 0;
  } else {
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
  }
  if (ny < -0.25) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }

  cruzo.hookNormalPlayer = { x: nx, y: ny, z: nz };
  cruzo.hookNormalBot = { x: -nx, y: -ny, z: -nz };

  const pSpec = getLineTypeSpec(playerLineId);
  const bSpec = getLineTypeSpec(matched.botLineId);
  const combinedGrip = (pSpec.frictionGrip + bSpec.frictionGrip) * 0.5;
  if (matchInfo.dist <= CRUZO_CONSTANTS.contactDistanceM) {
    const gripGain =
      (0.75 + combinedGrip * 0.72) *
      (playerKite.isPulling || matched.botKite.isPulling ? 1.35 : 0.9);
    cruzo.lockGrip = clamp((cruzo.lockGrip ?? 0) + gripGain * dt, 0, 1);
  } else {
    cruzo.lockGrip = clamp((cruzo.lockGrip ?? 0) - 0.55 * dt, 0, 1);
  }

  // Secondary contact point tracking (2-point line lock)
  if (secondaryMatch && secondaryMatch.dist <= CRUZO_CONSTANTS.contactDistanceM * 1.08) {
    if (!cruzo.hasSecondaryContact) {
      cruzo.hasSecondaryContact = true;
      cruzo.sPlayer2 = secondaryMatch.paramA;
      cruzo.sBot2 = secondaryMatch.paramB;
      cruzo.botCutDamage2 = Math.min(cruzo.botCutDamage, 0.25);
      cruzo.playerCutDamage2 = Math.min(cruzo.playerCutDamage, 0.25);
    } else {
      cruzo.sPlayer2 = (cruzo.sPlayer2 ?? secondaryMatch.paramA) +
        (secondaryMatch.paramA - (cruzo.sPlayer2 ?? secondaryMatch.paramA)) * paramBlend;
      cruzo.sBot2 = (cruzo.sBot2 ?? secondaryMatch.paramB) +
        (secondaryMatch.paramB - (cruzo.sBot2 ?? secondaryMatch.paramB)) * paramBlend;
    }
    const sx2 = secondaryMatch.ptB.x + (secondaryMatch.ptA.x - secondaryMatch.ptB.x) * weightPlayer;
    const sy2 = secondaryMatch.ptB.y + (secondaryMatch.ptA.y - secondaryMatch.ptB.y) * weightPlayer;
    const sz2 = secondaryMatch.ptB.z + (secondaryMatch.ptA.z - secondaryMatch.ptB.z) * weightPlayer;
    cruzo.contactPoint2 = { x: sx2, y: sy2, z: sz2 };
    let nx2 = secondaryMatch.dirA.y * secondaryMatch.dirB.z - secondaryMatch.dirA.z * secondaryMatch.dirB.y;
    let ny2 = secondaryMatch.dirA.z * secondaryMatch.dirB.x - secondaryMatch.dirA.x * secondaryMatch.dirB.z;
    let nz2 = secondaryMatch.dirA.x * secondaryMatch.dirB.y - secondaryMatch.dirA.y * secondaryMatch.dirB.x;
    const n2Len = Math.hypot(nx2, ny2, nz2) || 1;
    nx2 /= n2Len;
    ny2 /= n2Len;
    nz2 /= n2Len;
    if (ny2 < -0.25) {
      nx2 = -nx2;
      ny2 = -ny2;
      nz2 = -nz2;
    }
    cruzo.hookNormalPlayer2 = { x: nx2, y: ny2, z: nz2 };
    cruzo.hookNormalBot2 = { x: -nx2, y: -ny2, z: -nz2 };
  } else {
    cruzo.hasSecondaryContact = false;
    cruzo.botCutDamage2 = Math.max(0, (cruzo.botCutDamage2 ?? 0) - dt * 0.28);
    cruzo.playerCutDamage2 = Math.max(0, (cruzo.playerCutDamage2 ?? 0) - dt * 0.28);
  }

  if (cruzo.hasSecondaryContact) {
    cruzo.contactPhase = 'locked_two';
  } else if (
    (cruzo.contactElapsedSec ?? 0) >= 0.08 &&
    ((cruzo.lockGrip ?? 0) >= 0.22 || playerKite.isPulling || matched.botKite.isPulling)
  ) {
    cruzo.contactPhase = 'locked_one';
  } else {
    cruzo.contactPhase = 'sliding';
  }

  // Lower-tension line shows deeper hook wrap around the taut cutting line
  const playerHookOffset = clamp((1 - weightPlayer) * 0.28 + 0.05, 0.04, 0.30);
  const botHookOffset = clamp(weightPlayer * 0.28 + 0.05, 0.04, 0.30);
  const pinStrengthScale = cruzo.contactPhase === 'sliding' ? 0.92 : 1.0;

  const playerPin: LineCruzoPin = {
    paramU: cruzo.sPlayer,
    contactPoint: { ...cruzo.contactPoint },
    hookNormal: { ...cruzo.hookNormalPlayer },
    hookOffset: playerHookOffset,
    strength: 0.86 * pinStrengthScale,
    softBend: false,
  };
  const botPin: LineCruzoPin = {
    paramU: cruzo.sBot,
    contactPoint: { ...cruzo.contactPoint },
    hookNormal: { ...cruzo.hookNormalBot },
    hookOffset: botHookOffset,
    strength: 0.90 * pinStrengthScale,
    softBend: false,
  };

  const playerPins: LineCruzoPin[] = [playerPin];
  const botPins: LineCruzoPin[] = [botPin];
  if (cruzo.hasSecondaryContact && cruzo.contactPoint2) {
    playerPins.push({
      paramU: cruzo.sPlayer2 ?? cruzo.sPlayer,
      contactPoint: { ...cruzo.contactPoint2 },
      hookNormal: { ...(cruzo.hookNormalPlayer2 ?? cruzo.hookNormalPlayer) },
      hookOffset: playerHookOffset * 0.85,
      strength: 0.74,
      softBend: true,
    });
    botPins.push({
      paramU: cruzo.sBot2 ?? cruzo.sBot,
      contactPoint: { ...cruzo.contactPoint2 },
      hookNormal: { ...(cruzo.hookNormalBot2 ?? cruzo.hookNormalBot) },
      hookOffset: botHookOffset * 0.85,
      strength: 0.78,
      softBend: true,
    });
  }

  // Physical snag coupling: both kites experience realistic line-crossing drag & tension feedback
  const snagFactor = clamp(1 - matchInfo.dist / CRUZO_CONSTANTS.breakDistanceM, 0.2, 1.0);
  const twoPtDragMult = cruzo.hasSecondaryContact ? 1.28 : 1.0;
  const dragPlayer = (1.6 + tB * 1.4) * snagFactor * twoPtDragMult;
  const dragBot = (1.8 + tP * 1.5) * snagFactor * twoPtDragMult;

  playerKite.vx *= Math.exp(-dragPlayer * dt);
  playerKite.vz *= Math.exp(-dragPlayer * dt);
  playerKite.tension = clamp(
    Math.max(playerKite.tension, (0.34 + (cruzo.hasSecondaryContact ? 0.08 : 0)) * snagFactor),
    0.03,
    1.0,
  );

  matched.botKite.vx *= Math.exp(-dragBot * dt);
  matched.botKite.vz *= Math.exp(-dragBot * dt);
  matched.botKite.tension = clamp(
    Math.max(matched.botKite.tension, (0.38 + (cruzo.hasSecondaryContact ? 0.08 : 0)) * snagFactor),
    0.03,
    1.0,
  );

  // Pull both kites slightly toward each other's crossing tension vector
  const pToCX = sharedX - playerKite.x;
  const pToCZ = sharedZ - playerKite.z;
  const pToCLen = Math.hypot(pToCX, pToCZ) || 1;
  playerKite.vx += (pToCX / pToCLen) * tB * 1.35 * twoPtDragMult * dt;
  playerKite.vz += (pToCZ / pToCLen) * tB * 1.35 * twoPtDragMult * dt;

  const bToCX = sharedX - matched.botKite.x;
  const bToCZ = sharedZ - matched.botKite.z;
  const bToCLen = Math.hypot(bToCX, bToCZ) || 1;
  matched.botKite.vx += (bToCX / bToCLen) * tP * 1.45 * twoPtDragMult * dt;
  matched.botKite.vz += (bToCZ / bToCLen) * tP * 1.45 * twoPtDragMult * dt;

  // Compute cutting duel wear ONLY while main lines remain in valid physical contact.
  // Gradual wear accumulates at contact points 1 & 2, NEVER rupturing on light initial contact or mere visual proximity;
  // rupture requires real contact (<= REAL_CRUZO_CONTACT_DISTANCE_M), established hold (>= 0.14s), friction & active strong pull!
  const realContactLimit = Math.min(CRUZO_CONSTANTS.contactDistanceM, REAL_CRUZO_CONTACT_DISTANCE_M);
  const hasValidContact = matchInfo.dist <= realContactLimit;
  const hasValidFriction =
    cruzo.relativeSlideSpeed >= 0.45 ||
    (cruzo.lockGrip ?? 0) >= 0.18 ||
    playerKite.isPulling ||
    matched.botKite.isPulling;
  const hasValidContest =
    hasValidFriction &&
    (playerKite.isPulling ||
      matched.botKite.isPulling ||
      (cruzo.relativeSlideSpeed >= 0.45 &&
        playerKite.tension >= 0.22 &&
        matched.botKite.tension >= 0.22) ||
      (cruzo.contactPhase !== 'sliding' &&
        playerKite.tension >= 0.22 &&
        matched.botKite.tension >= 0.22));
  const strongPullPlayer =
    (playerKite.isPulling && playerKite.letOutSlack <= 0.22 && playerKite.tension >= 0.30) ||
    (cruzo.relativeSlideSpeed >= 2.2 && playerKite.letOutSlack <= 0.08 && playerKite.tension >= 0.54);
  const strongPullBot =
    (matched.botKite.isPulling && matched.botKite.letOutSlack <= 0.22 && matched.botKite.tension >= 0.30) ||
    (cruzo.relativeSlideSpeed >= 2.2 && matched.botKite.letOutSlack <= 0.08 && matched.botKite.tension >= 0.54);
  const passiveWearCap = 0.84;

  if (hasValidContact && hasValidContest) {
    const durabilityMult = botDurabilityOverrides?.[matched.botId] ?? 1.0;
    const pSpd = Math.hypot(playerKite.vx, playerKite.vy, playerKite.vz) || 0.001;
    const bSpd = Math.hypot(matched.botKite.vx, matched.botKite.vy, matched.botKite.vz) || 0.001;
    const playerSawDot = clamp(
      (playerKite.isPulling ? 0.6 * crossingAngleSin : 0.18) +
        Math.min(
          0.45,
          Math.abs(
            (playerKite.vx * matchInfo.dirB.x +
              playerKite.vy * matchInfo.dirB.y +
              playerKite.vz * matchInfo.dirB.z) /
              pSpd,
          ) * 0.45,
        ),
      0,
      1,
    );
    const botSawDot = clamp(
      (matched.botKite.isPulling ? 0.6 * crossingAngleSin : 0.18) +
        Math.min(
          0.45,
          Math.abs(
            (matched.botKite.vx * matchInfo.dirA.x +
              matched.botKite.vy * matchInfo.dirA.y +
              matched.botKite.vz * matchInfo.dirA.z) /
              bSpd,
          ) * 0.45,
        ),
      0,
      1,
    );
    const resolvedPlayerSeg = options?.resolvePlayerLineAtParam?.(cruzo.sPlayer);
    const activePlayerLineId = resolvedPlayerSeg?.lineId ?? playerLineId;
    const playerKnotDurabilityMult = Math.max(
      0.35,
      Math.min(2.0, resolvedPlayerSeg?.playerDurabilityMult ?? 1.0),
    );
    const rates = computeLineDuelRates({
      playerLineId: activePlayerLineId,
      botLineId: matched.botLineId,
      playerTension: playerKite.tension,
      botTension: matched.botKite.tension,
      playerPulling: playerKite.isPulling,
      botPulling: matched.botKite.isPulling,
      relativeSlideSpeed: cruzo.relativeSlideSpeed,
      botDurabilityMult: durabilityMult,
      crossingAngleSin,
      playerPullDirectionDot: playerSawDot,
      botPullDirectionDot: botSawDot,
      playerModelId: options?.playerModelId,
      playerKiteScale: options?.playerKiteScale,
      botModelId: matched.modelId,
      botKiteScale: matched.kiteScale,
    });
    const playerKnotWearScale = 1 / playerKnotDurabilityMult;

    const lockWearMult =
      (cruzo.contactPhase === 'locked_two' ? 1.16 : cruzo.contactPhase === 'sliding' ? 0.88 : 1.02) /
      Math.max(0.25, LINE_RESISTANCE_MULTIPLIER);
    const maxBotPt = strongPullPlayer ? 1.0 : passiveWearCap;
    const maxPlayerPt = strongPullBot ? 1.0 : passiveWearCap;

    cruzo.botCutDamage = Math.min(
      maxBotPt,
      cruzo.botCutDamage + rates.botDamagePerSec * lockWearMult * dt,
    );
    cruzo.playerCutDamage = Math.min(
      maxPlayerPt,
      cruzo.playerCutDamage + rates.playerDamagePerSec * lockWearMult * playerKnotWearScale * dt,
    );

    if (cruzo.hasSecondaryContact && secondaryMatch) {
      const n2 = Math.hypot(
        secondaryMatch.dirA.y * secondaryMatch.dirB.z - secondaryMatch.dirA.z * secondaryMatch.dirB.y,
        secondaryMatch.dirA.z * secondaryMatch.dirB.x - secondaryMatch.dirA.x * secondaryMatch.dirB.z,
        secondaryMatch.dirA.x * secondaryMatch.dirB.y - secondaryMatch.dirA.y * secondaryMatch.dirB.x,
      );
      const pt2TightMult = clamp(0.78 + n2 * 0.36, 0.65, 1.14);
      cruzo.botCutDamage2 = Math.min(
        maxBotPt,
        (cruzo.botCutDamage2 ?? 0) + rates.botDamagePerSec * pt2TightMult * dt,
      );
      cruzo.playerCutDamage2 = Math.min(
        maxPlayerPt,
        (cruzo.playerCutDamage2 ?? 0) +
          rates.playerDamagePerSec * pt2TightMult * playerKnotWearScale * dt,
      );
    }
  } else {
    cruzo.botCutDamage = Math.max(0, cruzo.botCutDamage - dt * 0.28);
    cruzo.playerCutDamage = Math.max(0, cruzo.playerCutDamage - dt * 0.28);
    cruzo.botCutDamage2 = Math.max(0, (cruzo.botCutDamage2 ?? 0) - dt * 0.28);
    cruzo.playerCutDamage2 = Math.max(0, (cruzo.playerCutDamage2 ?? 0) - dt * 0.28);
  }

  const maxBotWear = cruzo.hasSecondaryContact
    ? Math.max(cruzo.botCutDamage, cruzo.botCutDamage2 ?? 0)
    : cruzo.botCutDamage;
  const maxPlayerWear = cruzo.hasSecondaryContact
    ? Math.max(cruzo.playerCutDamage, cruzo.playerCutDamage2 ?? 0)
    : cruzo.playerCutDamage;

  const minHoldMet = (cruzo.contactElapsedSec ?? 0) >= 0.14;
  const botCut = hasValidContact && minHoldMet && strongPullPlayer && maxBotWear >= 1.0;
  const playerCut =
    !botCut && hasValidContact && minHoldMet && strongPullBot && maxPlayerWear >= 1.0;
  const botCutProgress = maxBotWear;
  const playerCutProgress = maxPlayerWear;

  if (botCut || playerCut) {
    // Always rupture at the contact point with the greatest accumulated wear
    const usePt2 =
      cruzo.hasSecondaryContact &&
      cruzo.contactPoint2 !== undefined &&
      (botCut
        ? (cruzo.botCutDamage2 ?? 0) > cruzo.botCutDamage
        : (cruzo.playerCutDamage2 ?? 0) > cruzo.playerCutDamage);
    const cutParamPlayer = usePt2 ? (cruzo.sPlayer2 ?? cruzo.sPlayer) : cruzo.sPlayer;
    const cutParamBot = usePt2 ? (cruzo.sBot2 ?? cruzo.sBot) : cruzo.sBot;
    const cutPoint = usePt2 && cruzo.contactPoint2 ? { ...cruzo.contactPoint2 } : { ...cruzo.contactPoint };
    cruzo.cooldownTimer = 0.8;
    resetCruzoState(cruzo);
    return {
      active: false,
      engagedBotId: matched.botId,
      playerPin: null,
      botPin: null,
      playerPins: undefined,
      botPins: undefined,
      contactPhase: 'sliding',
      botCut,
      playerCut,
      botCutProgress,
      playerCutProgress,
      cutParamPlayer,
      cutParamBot,
      cutPoint,
    };
  }

  return {
    active: true,
    engagedBotId: matched.botId,
    playerPin,
    botPin,
    playerPins,
    botPins,
    contactPhase: cruzo.contactPhase,
    botCut: false,
    playerCut: false,
    botCutProgress,
    playerCutProgress,
    cutParamPlayer: null,
    cutParamBot: null,
    cutPoint: null,
  };
}

export interface CutKiteEntityState {
  cutId: string;
  botId: string;
  botName: string;
  modelId: KiteModelId;
  kiteName: string;
  customization: KiteCustomizationConfig;
  rabiolaMeters: number;
  initialRabiolaMeters?: number;
  rabiolaPalette?: string[];
  kiteScale?: number;
  lineId?: string;
  lineColorHex?: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  cutElapsed: number;
  hasLanded: boolean;
  collected: boolean;
  swayPhase: number;
  ageAfterLanding: number;
  fromPlayer?: boolean;
  cutParamU?: number;
  trailingLineMeters?: number;
  hookedToPlayer?: boolean;
  hookedToBotId?: string | null;
  attachMode?: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line';
  ownerAttachPoint?: 'line' | 'rabiola';
  localAttachOffset?: Vec3;
  // Real momentum ("embalo") captured at the exact cut instant
  cutInitSpeed?: number;
  cutInitDirX?: number;
  cutInitDirY?: number;
  cutInitDirZ?: number;
  cutWhileMoving?: boolean;
  cutWasPulling?: boolean;
  // Aparada orbital/hanging state around rabiola attachment pivot
  aparoOrbitAngle?: number;
  aparoSpinOmega?: number;
  aparoHangRadius?: number;
  aparoAnchorY?: number;
  aparoHangDrop?: number;
  // Tree-canopy & world obstacle snagging state (wires, poles, trees, palms, roofs, antennas, walls)
  treeSnagged?: boolean;
  snaggedTreeId?: string | null;
  snagHeightAboveGround?: number;
  treeReleaseImmunitySec?: number;
  snagLocalYaw?: number;
  snagUntangleProgress?: number;
  snagResistance?: number;
  snagLineCaughtOnBranch?: boolean;
  snagBranchPoint?: Vec3 | null;
  snagShoveOffset?: Vec3;
  snagShoveVel?: Vec3;
  lastBambooContactTime?: number;
  obstacleSnagged?: boolean;
  snagKind?: ObstacleSnagKind | null;
  snagBy?: ObstacleSnagBy | null;
  snagObstacleId?: string | null;
  snagPartLabel?: string | null;
  snagAnchor?: Vec3 | null;
  snagNormal?: Vec3 | null;
  snagTangent?: Vec3 | null;
  snagRabiolaParamU?: number | null;
  snagLineParamU?: number | null;
  snagWindLoad?: number;
  snagReleaseThreshold?: number;
  // Continuous voada ("pipa voada") aerodynamic state
  voadaInitialized?: boolean;
  voadaStability?: number;
  voadaInstabilityRate?: number;
  voadaSpinDir?: number;
  voadaOscPhase?: number;
  voadaSpinOmegaYaw?: number;
  voadaSpinOmegaPitch?: number;
  voadaSpinOmegaRoll?: number;
  voadaEmboloIntensity?: number;
  voadaBicoAngVel?: number;
  // Explicit separated flight states (avoada / embolada / aparada)
  isAvoada?: boolean;
  isEmbolada?: boolean;
  isAparada?: boolean;
  parentAnchor?: {
    ownerAttachPoint: 'line' | 'rabiola';
    paramU: number;
    worldPoint: Vec3;
  } | null;
  emboloteiraTurns?: number;
  emboloteiraFactor?: number;
  emboloteiraAnchorWorld?: Vec3 | null;
  // Shared hooked-on-line pivot spin physics state (player & bots)
  tangleFactor?: number; // 0..1 normalized rabiola wrapping around the line (always 0 for Raia/Veloster)
  hookOrbitAngle?: number; // rad around the exact line segment axis
  hookSpinOmega?: number; // rad/s angular velocity around the line axis
  hookImpactSpeed?: number; // preserved speed at moment of initial hook
  hookLineTangent?: Vec3 | null; // unit axis of the line segment at anchorPoint
  hookPivotPoint?: Vec3 | null; // exact anchorPoint on the line segment
  hookSlideSpeed?: number; // current sliding speed along sLine
  // Independent per-kite embolada roll (only evaluated after kite is cut / voada)
  voadaEmboladaRolled?: boolean;
  voadaSpinEmboladaChecked?: boolean;
  voadaWillEmbolar?: boolean;
  voadaEmboladaTriggerSec?: number;
  voadaEmboladaStrength?: number;
  voadaEmboladaPhase?: number;
}

export function createCutKiteFromPlayerState(params: {
  playerKite: KitePhysicsState;
  modelId: KiteModelId;
  kiteName: string;
  customization: KiteCustomizationConfig;
  rabiolaMeters: number;
  cutParamPlayer: number;
  cutSeq: number;
  lineId?: string;
  lineColorHex?: number;
  kiteScale?: number;
  rabiolaPalette?: string[];
}): CutKiteEntityState {
  const {
    playerKite,
    modelId,
    kiteName,
    customization,
    rabiolaMeters,
    cutParamPlayer,
    cutSeq,
    lineId,
    lineColorHex,
    kiteScale,
    rabiolaPalette,
  } = params;
  const { normalizedCutParam, trailingKiteMeters } = computeCutLineSegments(
    playerKite.lineLength,
    cutParamPlayer,
  );
  const initSpeed = Math.hypot(playerKite.vx, playerKite.vy, playerKite.vz);
  const invSpd = initSpeed > 1e-4 ? 1 / initSpeed : 1;
  const cutWasPulling = Boolean(playerKite.isPulling);
  const cutWhileMoving = Boolean(
    (cutWasPulling && initSpeed > 1.35) || initSpeed > 2.45 || playerKite.vy < -0.85,
  );
  const initialRab =
    playerKite.initialRabiolaMeters !== undefined && Number.isFinite(playerKite.initialRabiolaMeters)
      ? Math.max(0, playerKite.initialRabiolaMeters)
      : Math.max(0, rabiolaMeters);
  return {
    cutId: `player-cut-${cutSeq}`,
    botId: 'player',
    botName: 'Você',
    modelId,
    kiteName,
    customization: cloneCustomization(customization),
    rabiolaMeters: Math.max(0, rabiolaMeters),
    initialRabiolaMeters: initialRab,
    rabiolaPalette: rabiolaPalette ? [...rabiolaPalette] : undefined,
    kiteScale,
    lineId,
    lineColorHex: lineColorHex ?? (lineId ? getLineTypeSpec(lineId).colorHex : undefined),
    x: playerKite.x,
    y: playerKite.y,
    z: playerKite.z,
    vx: playerKite.vx,
    vy: playerKite.vy,
    vz: playerKite.vz,
    yaw: playerKite.yaw,
    pitch: playerKite.pitch,
    roll: playerKite.roll,
    cutElapsed: 0,
    hasLanded: false,
    collected: false,
    swayPhase: (cutSeq * 1.37) % (Math.PI * 2),
    ageAfterLanding: 0,
    fromPlayer: true,
    cutParamU: normalizedCutParam,
    trailingLineMeters: trailingKiteMeters,
    hookedToPlayer: false,
    isAvoada: true,
    isEmbolada: false,
    isAparada: false,
    parentAnchor: null,
    emboloteiraTurns: 0,
    emboloteiraFactor: 0,
    emboloteiraAnchorWorld: null,
    cutInitSpeed: initSpeed,
    cutInitDirX: initSpeed > 0.5 ? playerKite.vx * invSpd : 0,
    cutInitDirY: initSpeed > 0.5 ? playerKite.vy * invSpd : 0,
    cutInitDirZ: initSpeed > 0.5 ? playerKite.vz * invSpd : 0,
    cutWhileMoving,
    cutWasPulling,
    ...(playerKite.obstacleSnagged
      ? {
          obstacleSnagged: true,
          treeSnagged:
            playerKite.snagKind === 'tree_branch' ||
            playerKite.snagKind === 'tree_canopy' ||
            playerKite.snagKind === 'palm',
          snaggedTreeId:
            playerKite.snagKind === 'tree_branch' ||
            playerKite.snagKind === 'tree_canopy' ||
            playerKite.snagKind === 'palm'
              ? (playerKite.snagObstacleId ?? null)
              : null,
          snagKind: playerKite.snagKind ?? null,
          snagBy: playerKite.snagBy ?? null,
          snagObstacleId: playerKite.snagObstacleId ?? null,
          snagPartLabel: playerKite.snagPartLabel ?? null,
          snagAnchor: playerKite.snagAnchor ? { ...playerKite.snagAnchor } : null,
          snagNormal: playerKite.snagNormal ? { ...playerKite.snagNormal } : null,
          snagTangent: playerKite.snagTangent ? { ...playerKite.snagTangent } : null,
          snagRabiolaParamU: playerKite.snagRabiolaParamU ?? null,
          snagResistance: playerKite.snagResistance ?? 0.9,
          snagReleaseThreshold: clamp(1.9 * (playerKite.snagResistance ?? 0.9), 1.3, 3.6),
          snagWindLoad: 0,
          snagLocalYaw: playerKite.yaw,
          snagUntangleProgress: 0,
          snagShoveOffset: { x: 0, y: 0, z: 0 },
          snagShoveVel: { x: 0, y: 0, z: 0 },
        }
      : {}),
  };
}

export function isCutKiteSnagged(cut: Pick<CutKiteEntityState, 'obstacleSnagged' | 'treeSnagged'>): boolean {
  return Boolean(cut.obstacleSnagged || cut.treeSnagged);
}

export function clearCutKiteObstacleSnagFields(cut: CutKiteEntityState): void {
  cut.treeSnagged = false;
  cut.snaggedTreeId = null;
  cut.obstacleSnagged = false;
  cut.snagKind = null;
  cut.snagBy = null;
  cut.snagObstacleId = null;
  cut.snagPartLabel = null;
  cut.snagAnchor = null;
  cut.snagNormal = null;
  cut.snagTangent = null;
  cut.snagRabiolaParamU = null;
  cut.snagLineParamU = null;
  cut.snagWindLoad = 0;
  cut.snagReleaseThreshold = undefined;
  cut.snagLineCaughtOnBranch = false;
  cut.snagBranchPoint = null;
  cut.snagShoveOffset = { x: 0, y: 0, z: 0 };
  cut.snagShoveVel = { x: 0, y: 0, z: 0 };
}

export function applyObstacleSnagToCutKite(
  cut: CutKiteEntityState,
  hit: ObstacleSnagHit,
  groundHeightFn: (x: number, z: number) => number = () => 0,
): void {
  const isTreeOrPalm =
    hit.snagKind === 'tree_branch' || hit.snagKind === 'tree_canopy' || hit.snagKind === 'palm';
  cut.obstacleSnagged = true;
  cut.treeSnagged = isTreeOrPalm;
  cut.snaggedTreeId = isTreeOrPalm ? hit.obstacleId : null;
  cut.snagKind = hit.snagKind;
  cut.snagBy = hit.snagBy;
  cut.snagObstacleId = hit.obstacleId;
  cut.snagPartLabel = hit.partLabel;
  cut.snagAnchor = { x: hit.contactPoint.x, y: hit.contactPoint.y, z: hit.contactPoint.z };
  cut.snagNormal = { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z };
  cut.snagTangent = { x: hit.tangent.x, y: hit.tangent.y, z: hit.tangent.z };
  cut.snagRabiolaParamU = hit.snagBy === 'rabiola' ? hit.rabiolaParamU : null;
  cut.snagLineParamU = hit.snagBy === 'line' ? hit.lineParamU : null;
  cut.snagResistance = hit.resistance;
  cut.snagWindLoad = 0;
  cut.snagReleaseThreshold = clamp(
    2.1 * hit.resistance + (cut.rabiolaMeters > 0 ? 0.35 : 0),
    1.35,
    3.8,
  );
  cut.snagUntangleProgress = 0;
  cut.snagLocalYaw = cut.yaw;
  cut.snagShoveOffset = { x: 0, y: 0, z: 0 };
  cut.snagShoveVel = { x: 0, y: 0, z: 0 };

  const rawGroundY = groundHeightFn(hit.contactPoint.x, hit.contactPoint.z);
  if (hit.snagBy === 'body') {
    if (hit.solidPushOut) {
      cut.x = hit.solidPushOut.x;
      cut.y = Math.max(rawGroundY + 0.36, hit.solidPushOut.y);
      cut.z = hit.solidPushOut.z;
    } else {
      cut.x = hit.contactPoint.x + hit.normal.x * 0.08;
      cut.y = Math.max(rawGroundY + 0.36, hit.contactPoint.y + hit.normal.y * 0.08);
      cut.z = hit.contactPoint.z + hit.normal.z * 0.08;
    }
    cut.snagLineCaughtOnBranch = (cut.trailingLineMeters ?? 0) >= 1.2 && isTreeOrPalm;
    cut.snagBranchPoint = cut.snagLineCaughtOnBranch ? { ...hit.contactPoint } : null;
  } else if (hit.snagBy === 'rabiola') {
    const hangDrop = clamp(
      0.72 + (1 - hit.rabiolaParamU * 0.45) * Math.max(0.8, cut.rabiolaMeters) * 0.2,
      0.72,
      2.6,
    );
    cut.x = hit.contactPoint.x + hit.normal.x * 0.16;
    cut.y = Math.max(rawGroundY + 0.38, hit.contactPoint.y - hangDrop);
    cut.z = hit.contactPoint.z + hit.normal.z * 0.16;
    cut.snagLineCaughtOnBranch = false;
    cut.snagBranchPoint = { ...hit.contactPoint };
  } else {
    // snagged by trailing line
    const lineDrop = clamp(
      0.85 + (1 - hit.lineParamU) * Math.min(4.2, cut.trailingLineMeters ?? 3.0) * 0.42,
      0.85,
      3.1,
    );
    cut.x = hit.contactPoint.x + hit.normal.x * 0.14;
    cut.y = Math.max(rawGroundY + 0.38, hit.contactPoint.y - lineDrop);
    cut.z = hit.contactPoint.z + hit.normal.z * 0.14;
    cut.snagLineCaughtOnBranch = true;
    cut.snagBranchPoint = { ...hit.contactPoint };
  }

  cut.snagHeightAboveGround = Math.max(0.4, cut.y - rawGroundY);
  cut.vx = 0;
  cut.vy = 0;
  cut.vz = 0;
  cut.hasLanded = false;
}

export function releaseCutKiteObstacleSnag(
  cut: CutKiteEntityState,
  releaseVel?: Vec3,
  immunitySec = 3.0,
): void {
  const shove = cut.snagShoveOffset;
  if (shove) {
    cut.x += shove.x;
    cut.y += shove.y;
    cut.z += shove.z;
  }
  clearCutKiteObstacleSnagFields(cut);
  cut.snagUntangleProgress = 1;
  cut.treeReleaseImmunitySec = immunitySec;
  cut.hasLanded = false;
  cut.vx = releaseVel?.x ?? 0.35;
  cut.vy = releaseVel?.y ?? -1.65;
  cut.vz = releaseVel?.z ?? 0.35;
}

export const KITE_TAIL_LOCAL_OFFSET: Vec3 = { x: 0, y: -0.66, z: 0 };

/**
 * Rotates a local kite-space offset into world space using Three.js 'YXZ' Euler order
 * (R = Ry(yaw) * Rx(pitch) * Rz(roll)).
 */
export function rotateLocalToWorld(
  local: Vec3,
  yaw: number,
  pitch: number,
  roll: number,
): Vec3 {
  const c1 = Math.cos(pitch);
  const s1 = Math.sin(pitch);
  const c2 = Math.cos(yaw);
  const s2 = Math.sin(yaw);
  const c3 = Math.cos(roll);
  const s3 = Math.sin(roll);

  const m00 = c2 * c3 + s2 * s1 * s3;
  const m01 = -c2 * s3 + s2 * s1 * c3;
  const m02 = s2 * c1;
  const m10 = c1 * s3;
  const m11 = c1 * c3;
  const m12 = -s1;
  const m20 = -s2 * c3 + c2 * s1 * s3;
  const m21 = s2 * s3 + c2 * s1 * c3;
  const m22 = c2 * c1;

  return {
    x: m00 * local.x + m01 * local.y + m02 * local.z,
    y: m10 * local.x + m11 * local.y + m12 * local.z,
    z: m20 * local.x + m21 * local.y + m22 * local.z,
  };
}

/**
 * Inverse of rotateLocalToWorld (transpose of orthonormal R) converting a world offset
 * from the kite center into local kite coordinates.
 */
export function worldToLocalOffset(
  worldOffset: Vec3,
  yaw: number,
  pitch: number,
  roll: number,
): Vec3 {
  const c1 = Math.cos(pitch);
  const s1 = Math.sin(pitch);
  const c2 = Math.cos(yaw);
  const s2 = Math.sin(yaw);
  const c3 = Math.cos(roll);
  const s3 = Math.sin(roll);

  const m00 = c2 * c3 + s2 * s1 * s3;
  const m01 = -c2 * s3 + s2 * s1 * c3;
  const m02 = s2 * c1;
  const m10 = c1 * s3;
  const m11 = c1 * c3;
  const m12 = -s1;
  const m20 = -s2 * c3 + c2 * s1 * s3;
  const m21 = s2 * s3 + c2 * s1 * c3;
  const m22 = c2 * c1;

  return {
    x: m00 * worldOffset.x + m10 * worldOffset.y + m20 * worldOffset.z,
    y: m01 * worldOffset.x + m11 * worldOffset.y + m21 * worldOffset.z,
    z: m02 * worldOffset.x + m12 * worldOffset.y + m22 * worldOffset.z,
  };
}

export function getHookedKiteAttachWorld(
  kitePos: Vec3,
  yaw: number,
  pitch: number,
  roll: number,
  attachMode: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line' = 'rabiola',
  localAttachOffset?: Vec3,
): Vec3 {
  const local =
    (attachMode === 'kite_body' || attachMode === 'cabresto' || attachMode === 'trailing_line') && localAttachOffset
      ? localAttachOffset
      : attachMode === 'cabresto'
        ? KITE_CABRESTO_KNOT_LOCAL
        : attachMode === 'trailing_line'
          ? { x: 0, y: 0.06, z: 0.06 }
          : KITE_TAIL_LOCAL_OFFSET;
  const rot = rotateLocalToWorld(local, yaw, pitch, roll);
  return {
    x: kitePos.x + rot.x,
    y: kitePos.y + rot.y,
    z: kitePos.z + rot.z,
  };
}

/** Local position of the front bridle knot ("nó do cabresto") in kite space. */
export const KITE_CABRESTO_KNOT_LOCAL: Vec3 = { x: 0, y: 0.08, z: 0.28 };

/** 2-leg bridle triangle ("cabresto") segments for exact 3-point aparo (rabiola / linha / cabresto). */
export const KITE_CABRESTO_LOCAL_SEGMENTS: ReadonlyArray<[Vec3, Vec3]> = [
  // Upper bridle leg (top spine anchor -> front bridle knot)
  [
    { x: 0, y: 0.42, z: 0.02 },
    KITE_CABRESTO_KNOT_LOCAL,
  ],
  // Lower bridle leg (bottom spine anchor -> front bridle knot)
  [
    { x: 0, y: -0.32, z: 0.02 },
    KITE_CABRESTO_KNOT_LOCAL,
  ],
];

const KITE_BODY_LOCAL_SEGMENTS: ReadonlyArray<[Vec3, Vec3]> = [
  // Spine (bottom tip -> top bico)
  [
    { x: 0, y: -0.66, z: 0 },
    { x: 0, y: 0.66, z: 0 },
  ],
  // Upper spar (left wing -> right wing)
  [
    { x: -0.44, y: 0.29, z: -0.05 },
    { x: 0.44, y: 0.29, z: -0.05 },
  ],
  // Lower spar
  [
    { x: -0.42, y: -0.05, z: -0.05 },
    { x: 0.42, y: -0.05, z: -0.05 },
  ],
  // Side outlines
  [
    { x: -0.44, y: 0.29, z: -0.05 },
    { x: 0, y: -0.66, z: 0 },
  ],
  [
    { x: 0.44, y: 0.29, z: -0.05 },
    { x: 0, y: -0.66, z: 0 },
  ],
];

export interface KiteBodyCrossingMatch extends ClosestLineMatch {
  localAttachOffset: Vec3;
}

/**
 * Finds the exact closest point where an opposing line crosses a kite's 2-leg front cabresto (bridle).
 * Shared by both player and bot aparo checks.
 */
export function findLineToCabrestoCrossing(
  linePos: Float32Array,
  startNode: number,
  nodeCount: number,
  kitePos: Vec3,
  yaw: number,
  pitch: number,
  roll: number,
  maxDistThreshold?: number,
  kiteScale = 1,
  cabrestoAnchors?: CabrestoGeometry | null,
): KiteBodyCrossingMatch | null {
  const spanA = nodeCount - 1 - startNode;
  if (spanA < 2) return null;

  const hasMax =
    maxDistThreshold !== undefined && Number.isFinite(maxDistThreshold) && maxDistThreshold >= 0;
  let bestDistSq = hasMax ? maxDistThreshold! * maxDistThreshold! + 1e-6 : Infinity;
  let bestParamA = 0.5;
  let bestPtA: Vec3 = { x: 0, y: 0, z: 0 };
  let bestPtB: Vec3 = { x: 0, y: 0, z: 0 };
  let bestDirA: Vec3 = { x: 0, y: 1, z: 0 };
  let bestDirB: Vec3 = { x: 0, y: 1, z: 0 };
  const sScale = (Number.isFinite(kiteScale) && kiteScale > 0.25 ? kiteScale : 2.2) / 2.2;
  const localSegments: ReadonlyArray<[Vec3, Vec3]> = cabrestoAnchors
    ? [
        [cabrestoAnchors.top, cabrestoAnchors.knot],
        [cabrestoAnchors.bottom, cabrestoAnchors.knot],
      ]
    : KITE_CABRESTO_LOCAL_SEGMENTS.map(([a, b]) => [
        { x: a.x * sScale, y: a.y * sScale, z: a.z * sScale },
        { x: b.x * sScale, y: b.y * sScale, z: b.z * sScale },
      ]);
  let bestLocalB: Vec3 = cabrestoAnchors
    ? { ...cabrestoAnchors.knot }
    : {
        x: KITE_CABRESTO_KNOT_LOCAL.x * sScale,
        y: KITE_CABRESTO_KNOT_LOCAL.y * sScale,
        z: KITE_CABRESTO_KNOT_LOCAL.z * sScale,
      };
  let found = false;

  for (let s = 0; s < localSegments.length; s++) {
    const [la, lb] = localSegments[s];
    const waRot = rotateLocalToWorld(la, yaw, pitch, roll);
    const wbRot = rotateLocalToWorld(lb, yaw, pitch, roll);
    const p2x = kitePos.x + waRot.x;
    const p2y = kitePos.y + waRot.y;
    const p2z = kitePos.z + waRot.z;
    const q2x = kitePos.x + wbRot.x;
    const q2y = kitePos.y + wbRot.y;
    const q2z = kitePos.z + wbRot.z;

    const lenB = Math.hypot(q2x - p2x, q2y - p2y, q2z - p2z) || 1;
    const dirB: Vec3 = {
      x: (q2x - p2x) / lenB,
      y: (q2y - p2y) / lenB,
      z: (q2z - p2z) / lenB,
    };

    for (let i = startNode; i < nodeCount - 1; i++) {
      const i0 = i * 3;
      const i1 = (i + 1) * 3;
      const p1x = linePos[i0];
      const p1y = linePos[i0 + 1];
      const p1z = linePos[i0 + 2];
      const q1x = linePos[i1];
      const q1y = linePos[i1 + 1];
      const q1z = linePos[i1 + 2];

      const res = closestSegmentPair3D(
        p1x, p1y, p1z,
        q1x, q1y, q1z,
        p2x, p2y, p2z,
        q2x, q2y, q2z,
      );
      if (res.distSq < bestDistSq) {
        const uA = (i - startNode + res.t1) / spanA;
        if (
          uA < RABIOLA_SNAG_CONSTANTS.minLineParamU ||
          uA > RABIOLA_SNAG_CONSTANTS.maxLineParamU
        ) {
          continue;
        }
        bestDistSq = res.distSq;
        bestParamA = uA;
        bestPtA = res.c1;
        bestPtB = res.c2;
        const lenA = Math.hypot(q1x - p1x, q1y - p1y, q1z - p1z) || 1;
        bestDirA = {
          x: (q1x - p1x) / lenA,
          y: (q1y - p1y) / lenA,
          z: (q1z - p1z) / lenA,
        };
        bestDirB = dirB;
        bestLocalB = {
          x: la.x + (lb.x - la.x) * res.t2,
          y: la.y + (lb.y - la.y) * res.t2,
          z: la.z + (lb.z - la.z) * res.t2,
        };
        found = true;
      }
    }
  }

  if (!found || !Number.isFinite(bestDistSq)) return null;
  return {
    dist: Math.sqrt(bestDistSq),
    paramA: bestParamA,
    paramB: 0,
    ptA: bestPtA,
    ptB: bestPtB,
    dirA: bestDirA,
    dirB: bestDirB,
    localAttachOffset: bestLocalB,
  };
}

/**
 * Finds the exact closest point where the player's line crosses the 3D kite body frame,
 * returning both the world contact point and its local offset on the kite.
 */
export function findLineToKiteBodyCrossing(
  playerLinePos: Float32Array,
  playerStartNode: number,
  playerNodeCount: number,
  kitePos: Vec3,
  yaw: number,
  pitch: number,
  roll: number,
  maxDistThreshold?: number,
  minParamA = RABIOLA_SNAG_CONSTANTS.minLineParamU,
  maxParamA = RABIOLA_SNAG_CONSTANTS.maxLineParamU,
): KiteBodyCrossingMatch | null {
  const spanA = playerNodeCount - 1 - playerStartNode;
  if (spanA < 2) return null;

  const hasMax = maxDistThreshold !== undefined && Number.isFinite(maxDistThreshold) && maxDistThreshold >= 0;
  if (hasMax) {
    const bodyPad = 0.72 + maxDistThreshold!;
    const minKx = kitePos.x - bodyPad;
    const maxKx = kitePos.x + bodyPad;
    const minKy = kitePos.y - bodyPad;
    const maxKy = kitePos.y + bodyPad;
    const minKz = kitePos.z - bodyPad;
    const maxKz = kitePos.z + bodyPad;
    let overlaps = false;
    for (let i = playerStartNode; i < playerNodeCount - 1; i++) {
      const i0 = i * 3;
      const i1 = (i + 1) * 3;
      const x0 = playerLinePos[i0];
      const x1 = playerLinePos[i1];
      if ((x0 > x1 ? x0 : x1) < minKx || (x0 < x1 ? x0 : x1) > maxKx) continue;
      const y0 = playerLinePos[i0 + 1];
      const y1 = playerLinePos[i1 + 1];
      if ((y0 > y1 ? y0 : y1) < minKy || (y0 < y1 ? y0 : y1) > maxKy) continue;
      const z0 = playerLinePos[i0 + 2];
      const z1 = playerLinePos[i1 + 2];
      if ((z0 > z1 ? z0 : z1) < minKz || (z0 < z1 ? z0 : z1) > maxKz) continue;
      overlaps = true;
      break;
    }
    if (!overlaps) return null;
  }

  let bestDistSq = hasMax ? maxDistThreshold! * maxDistThreshold! + 1e-6 : Infinity;
  let bestParamA = 0.5;
  let bestPtA: Vec3 = { x: 0, y: 0, z: 0 };
  let bestPtB: Vec3 = { x: 0, y: 0, z: 0 };
  let bestDirA: Vec3 = { x: 0, y: 1, z: 0 };
  let bestDirB: Vec3 = { x: 0, y: 1, z: 0 };
  let bestLocalB: Vec3 = { x: 0, y: 0, z: 0 };
  let found = false;

  for (let s = 0; s < KITE_BODY_LOCAL_SEGMENTS.length; s++) {
    const [la, lb] = KITE_BODY_LOCAL_SEGMENTS[s];
    const waRot = rotateLocalToWorld(la, yaw, pitch, roll);
    const wbRot = rotateLocalToWorld(lb, yaw, pitch, roll);
    const p2x = kitePos.x + waRot.x;
    const p2y = kitePos.y + waRot.y;
    const p2z = kitePos.z + waRot.z;
    const q2x = kitePos.x + wbRot.x;
    const q2y = kitePos.y + wbRot.y;
    const q2z = kitePos.z + wbRot.z;

    const lenB = Math.hypot(q2x - p2x, q2y - p2y, q2z - p2z) || 1;
    const dirB: Vec3 = {
      x: (q2x - p2x) / lenB,
      y: (q2y - p2y) / lenB,
      z: (q2z - p2z) / lenB,
    };

    const segPad = hasMax ? maxDistThreshold! : Infinity;
    const bMinX = (p2x < q2x ? p2x : q2x) - segPad;
    const bMaxX = (p2x > q2x ? p2x : q2x) + segPad;
    const bMinY = (p2y < q2y ? p2y : q2y) - segPad;
    const bMaxY = (p2y > q2y ? p2y : q2y) + segPad;
    const bMinZ = (p2z < q2z ? p2z : q2z) - segPad;
    const bMaxZ = (p2z > q2z ? p2z : q2z) + segPad;

    for (let i = playerStartNode; i < playerNodeCount - 1; i++) {
      const i0 = i * 3;
      const i1 = (i + 1) * 3;
      const p1x = playerLinePos[i0];
      const p1y = playerLinePos[i0 + 1];
      const p1z = playerLinePos[i0 + 2];
      const q1x = playerLinePos[i1];
      const q1y = playerLinePos[i1 + 1];
      const q1z = playerLinePos[i1 + 2];
      if (hasMax) {
        if ((p1x > q1x ? p1x : q1x) < bMinX || (p1x < q1x ? p1x : q1x) > bMaxX) continue;
        if ((p1y > q1y ? p1y : q1y) < bMinY || (p1y < q1y ? p1y : q1y) > bMaxY) continue;
        if ((p1z > q1z ? p1z : q1z) < bMinZ || (p1z < q1z ? p1z : q1z) > bMaxZ) continue;
      }

      const res = closestSegmentPair3D(
        p1x,
        p1y,
        p1z,
        q1x,
        q1y,
        q1z,
        p2x,
        p2y,
        p2z,
        q2x,
        q2y,
        q2z,
      );
      if (res.distSq < bestDistSq) {
        const uA = (i - playerStartNode + res.t1) / spanA;
        if (uA < minParamA || uA > maxParamA) {
          continue;
        }
        bestDistSq = res.distSq;
        bestParamA = uA;
        bestPtA = res.c1;
        bestPtB = res.c2;
        const lenA = Math.hypot(q1x - p1x, q1y - p1y, q1z - p1z) || 1;
        bestDirA = {
          x: (q1x - p1x) / lenA,
          y: (q1y - p1y) / lenA,
          z: (q1z - p1z) / lenA,
        };
        bestDirB = dirB;
        bestLocalB = {
          x: la.x + (lb.x - la.x) * res.t2,
          y: la.y + (lb.y - la.y) * res.t2,
          z: la.z + (lb.z - la.z) * res.t2,
        };
        found = true;
      }
    }
  }

  if (!found || !Number.isFinite(bestDistSq)) return null;
  return {
    dist: Math.sqrt(bestDistSq),
    paramA: bestParamA,
    paramB: 0,
    ptA: bestPtA,
    ptB: bestPtB,
    dirA: bestDirA,
    dirB: bestDirB,
    localAttachOffset: bestLocalB,
  };
}

/**
 * Finds the closest point on a 3D polyline to an arbitrary point P.
 */
function closestPointOnPolyline(
  px: number,
  py: number,
  pz: number,
  linePos: Float32Array,
  startNode: number,
  nodeCount: number,
): { distSq: number; pt: Vec3 } {
  let bestDistSq = Infinity;
  let bestPt: Vec3 = { x: px, y: py, z: pz };
  for (let i = startNode; i < nodeCount - 1; i++) {
    const i0 = i * 3;
    const i1 = (i + 1) * 3;
    const ax = linePos[i0];
    const ay = linePos[i0 + 1];
    const az = linePos[i0 + 2];
    const bx = linePos[i1];
    const by = linePos[i1 + 1];
    const bz = linePos[i1 + 2];
    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const abLenSq = abx * abx + aby * aby + abz * abz;
    const t = abLenSq > 1e-6
      ? clamp(((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / abLenSq, 0, 1)
      : 0;
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dy = py - cy;
    const dz = pz - cz;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestPt = { x: cx, y: cy, z: cz };
    }
  }
  return { distSq: bestDistSq, pt: bestPt };
}

/**
 * Enforces strict hanging-below-attachment and non-clipping radial clearance
 * around the holding line for an aparada kite hooked via rabiola.
 */
export function enforceHookedRabiolaConstraints(
  cut: CutKiteEntityState,
  attachKnot: Vec3,
  playerLinePos: Float32Array,
  playerStartNode: number,
  playerNodeCount: number,
  groundHeightFn: (x: number, z: number) => number,
  dt = 0.016,
  minLineClearance = 0.62,
): void {
  if (!cut.hookedToPlayer || cut.attachMode !== 'rabiola') return;

  const minAirY = groundHeightFn(cut.x, cut.z) + 0.45;
  const minDrop = Math.max(0.42, (cut.aparoHangDrop ?? 0.72) * 0.52);
  const maxAllowedY = Math.max(minAirY, attachKnot.y - minDrop);
  if (cut.y > maxAllowedY) {
    const excess = cut.y - maxAllowedY;
    // If far above the attachment knot (e.g. just transferred from a high cruzo), glide smoothly
    // downward rather than teleporting in a single frame; otherwise strictly clamp below the knot.
    const maxStepDrop = Math.max(0.18, 6.2 * Math.max(0.008, dt));
    if (excess > 1.25) {
      cut.y -= Math.min(excess, maxStepDrop);
      cut.vy = Math.max(-7.5, Math.min(cut.vy, -2.8));
    } else {
      cut.y = maxAllowedY;
      if (cut.vy > 0) cut.vy = 0;
    }
  }

  if (playerNodeCount - playerStartNode >= 2) {
    const near = closestPointOnPolyline(
      cut.x,
      cut.y,
      cut.z,
      playerLinePos,
      playerStartNode,
      playerNodeCount,
    );
    const dist = Math.sqrt(near.distSq);
    if (dist < minLineClearance) {
      let rx = cut.x - near.pt.x;
      let ry = Math.min(0, cut.y - near.pt.y); // Prefer radial push outward/downward, never upward above knot
      let rz = cut.z - near.pt.z;
      let rLen = Math.hypot(rx, ry, rz);
      if (rLen < 1e-4) {
        const ang = cut.aparoOrbitAngle ?? cut.swayPhase;
        rx = Math.cos(ang);
        ry = 0;
        rz = Math.sin(ang);
        rLen = 1;
      }
      rx /= rLen;
      ry /= rLen;
      rz /= rLen;
      const needed = minLineClearance - dist;
      const maxPush = Math.max(0.18, 8.5 * Math.max(0.008, dt));
      const push = Math.min(needed, maxPush);
      cut.x += rx * push;
      if (cut.y <= maxAllowedY + 1.25) {
        cut.y = Math.min(maxAllowedY, Math.max(minAirY, cut.y + ry * push));
      } else {
        cut.y = Math.max(minAirY, cut.y + ry * push);
      }
      cut.z += rz * push;

      const vn = cut.vx * rx + cut.vy * ry + cut.vz * rz;
      if (vn < 0) {
        cut.vx -= rx * vn;
        cut.vy -= ry * vn;
        cut.vz -= rz * vn;
      }
    }
  }
}

export function computeTreeCanopySphere(
  tree: TreeSpec,
  groundHeightFn: (x: number, z: number) => number,
): { x: number; y: number; z: number; radius: number } {
  const baseY = tree.baseY ?? groundHeightFn(tree.x, tree.z);
  const scale = Math.max(0.45, tree.scale || 1);
  if (tree.kind === 'palm') {
    return {
      x: tree.x,
      y: baseY + 5.75 * scale,
      z: tree.z,
      radius: 2.35 * scale,
    };
  }
  return {
    x: tree.x,
    y: baseY + 3.45 * scale,
    z: tree.z,
    radius: 1.85 * scale,
  };
}

export type VoadaArchetypeId =
  | 'tradicional'
  | 'pipao_latao'
  | 'raia'
  | 'raia_veloster'
  | 'peixinho'
  | 'flechinha';

export interface VoadaModelProfile {
  archetype: VoadaArchetypeId;
  massInertia: number;
  windCoupling: number;
  baseLift: number;
  lateralAgility: number;
  baseSwayFreq: number;
  rollAuthority: number;
  yawTurnCoupling: number;
  stabilityMargin: number;
  spinRateScale: number;
  idealRabiolaMeters: number;
  baseClearanceRadius: number;
  stallSinkRate: number;
}

const VOADA_PROFILES: Record<VoadaArchetypeId, VoadaModelProfile> = {
  tradicional: {
    archetype: 'tradicional',
    massInertia: 1.0,
    windCoupling: 0.72,
    baseLift: 0.70,
    lateralAgility: 1.0,
    baseSwayFreq: 1.55,
    rollAuthority: 0.56,
    yawTurnCoupling: 0.92,
    stabilityMargin: 0.58,
    spinRateScale: 1.35,
    idealRabiolaMeters: 16,
    baseClearanceRadius: 0.40,
    stallSinkRate: 1.50,
  },
  pipao_latao: {
    archetype: 'pipao_latao',
    massInertia: 1.48,
    windCoupling: 0.58,
    baseLift: 0.65,
    lateralAgility: 0.72,
    baseSwayFreq: 1.05,
    rollAuthority: 0.42,
    yawTurnCoupling: 0.62,
    stabilityMargin: 0.70,
    spinRateScale: 0.88,
    idealRabiolaMeters: 48,
    baseClearanceRadius: 0.62,
    stallSinkRate: 1.78,
  },
  raia: {
    archetype: 'raia',
    massInertia: 0.88,
    windCoupling: 0.80,
    baseLift: 0.68,
    lateralAgility: 1.42,
    baseSwayFreq: 2.05,
    rollAuthority: 0.78,
    yawTurnCoupling: 1.28,
    stabilityMargin: 0.34,
    spinRateScale: 1.65,
    idealRabiolaMeters: 0,
    baseClearanceRadius: 0.44,
    stallSinkRate: 1.60,
  },
  raia_veloster: {
    archetype: 'raia_veloster',
    massInertia: 0.80,
    windCoupling: 0.84,
    baseLift: 0.67,
    lateralAgility: 1.56,
    baseSwayFreq: 2.22,
    rollAuthority: 0.86,
    yawTurnCoupling: 1.38,
    stabilityMargin: 0.31,
    spinRateScale: 1.78,
    idealRabiolaMeters: 0,
    baseClearanceRadius: 0.46,
    stallSinkRate: 1.64,
  },
  peixinho: {
    archetype: 'peixinho',
    massInertia: 0.78,
    windCoupling: 0.76,
    baseLift: 0.67,
    lateralAgility: 1.26,
    baseSwayFreq: 2.15,
    rollAuthority: 0.68,
    yawTurnCoupling: 1.10,
    stabilityMargin: 0.52,
    spinRateScale: 1.55,
    idealRabiolaMeters: 10,
    baseClearanceRadius: 0.34,
    stallSinkRate: 1.48,
  },
  flechinha: {
    archetype: 'flechinha',
    massInertia: 0.84,
    windCoupling: 0.74,
    baseLift: 0.66,
    lateralAgility: 1.18,
    baseSwayFreq: 1.92,
    rollAuthority: 0.64,
    yawTurnCoupling: 1.18,
    stabilityMargin: 0.46,
    spinRateScale: 1.75,
    idealRabiolaMeters: 12,
    baseClearanceRadius: 0.36,
    stallSinkRate: 1.52,
  },
};

export function resolveVoadaArchetype(
  modelId: KiteModelId,
  customization?: KiteCustomizationConfig | null,
  kiteScale?: number,
): VoadaArchetypeId {
  if (modelId === 'raia') return 'raia';
  if (modelId === 'raia_veloster') return 'raia_veloster';
  if (modelId === 'peixinho') return 'peixinho';
  if (modelId === 'flechinha') return 'flechinha';
  const presetId = customization?.frame?.presetId ?? '';
  const spineLenCm = customization?.frame?.spine?.lengthCm ?? 60;
  if (
    (kiteScale ?? 2.2) >= 2.65 ||
    presetId === 'latao' ||
    presetId === 'latao_grande' ||
    presetId === 'pipao_murcho' ||
    spineLenCm >= 70
  ) {
    return 'pipao_latao';
  }
  return 'tradicional';
}

export function getVoadaModelPhysicsProfile(
  modelId: KiteModelId,
  customization?: KiteCustomizationConfig | null,
  kiteScale?: number,
): VoadaModelProfile {
  const archetype = resolveVoadaArchetype(modelId, customization, kiteScale);
  return VOADA_PROFILES[archetype];
}

// =============================================================================
// CONFIGURAÇÕES FÍSICAS POR MODELO — PIPAS ENGATADAS NA LINHA (GIRO 3D, PESO, ATRITO)
// =============================================================================
export interface HookedKiteModelPhysics {
  /** Massa relativa da pipa (influencia inércia, peso e barriga na linha). */
  mass: number;
  /** Resistência aerodinâmica do ar durante o giro e o deslizamento. */
  drag: number;
  /** Intensidade do giro ao redor do eixo da linha. */
  spinFactor: number;
  /** Amortecimento angular para evitar giros infinitos ou tremores. */
  angularDamping: number;
  /** Sensibilidade ao torque gerado pela direção/velocidade do vento. */
  windSensitivity: number;
  /** Atrito de deslizamento ao longo da linha no ponto de contato. */
  lineFriction: number;
  /** Taxa/fator base de enrolamento da rabiola (0 obrigatório para Raia e Veloster). */
  tangleFactor: number;
  /** Limite máximo de velocidade angular (rad/s). */
  maxOmega: number;
  /** Raio base de órbita ao redor do eixo da linha (m). */
  orbitRadiusBase: number;
  /** Inclinação lateral característica em giro / efeito hélice (rad). */
  propellerTilt: number;
}

export const HOOKED_KITE_MODEL_PHYSICS: Record<VoadaArchetypeId, HookedKiteModelPhysics> = {
  // Pipa comum (tradicional): giro mais pesado e aberto, maior arrasto
  tradicional: {
    mass: 1.0,
    drag: 1.18,
    spinFactor: 0.90,
    angularDamping: 2.35,
    windSensitivity: 0.95,
    lineFriction: 0.42,
    tangleFactor: 0.85,
    maxOmega: 4.2,
    orbitRadiusBase: 0.62,
    propellerTilt: 0.36,
  },
  // Pipão / Latão: ainda mais pesado, arco longo e lento
  pipao_latao: {
    mass: 1.48,
    drag: 1.42,
    spinFactor: 0.66,
    angularDamping: 2.75,
    windSensitivity: 0.82,
    lineFriction: 0.50,
    tangleFactor: 0.92,
    maxOmega: 3.1,
    orbitRadiusBase: 0.86,
    propellerTilt: 0.28,
  },
  // Flexinha: giro leve e rápido com pequenas desbicadas e resposta ágil
  flechinha: {
    mass: 0.72,
    drag: 0.82,
    spinFactor: 1.38,
    angularDamping: 1.65,
    windSensitivity: 1.18,
    lineFriction: 0.30,
    tangleFactor: 0.78,
    maxOmega: 6.2,
    orbitRadiusBase: 0.46,
    propellerTilt: 0.48,
  },
  // Peixinho: giro rápido estilo hélice em vento lateral, círculos mais fechados
  peixinho: {
    mass: 0.66,
    drag: 0.76,
    spinFactor: 1.56,
    angularDamping: 1.55,
    windSensitivity: 1.28,
    lineFriction: 0.26,
    tangleFactor: 0.74,
    maxOmega: 7.4,
    orbitRadiusBase: 0.34,
    propellerTilt: 0.64,
  },
  // Raia: sem rabiola (tangleFactor = 0), giro governado pela área da seda e linha
  raia: {
    mass: 0.86,
    drag: 0.98,
    spinFactor: 1.18,
    angularDamping: 1.95,
    windSensitivity: 1.12,
    lineFriction: 0.34,
    tangleFactor: 0,
    maxOmega: 5.4,
    orbitRadiusBase: 0.52,
    propellerTilt: 0.44,
  },
  // Veloster: sem rabiola (tangleFactor = 0), aerodinâmica ágil e resposta rápida
  raia_veloster: {
    mass: 0.80,
    drag: 0.92,
    spinFactor: 1.32,
    angularDamping: 1.82,
    windSensitivity: 1.22,
    lineFriction: 0.31,
    tangleFactor: 0,
    maxOmega: 6.0,
    orbitRadiusBase: 0.48,
    propellerTilt: 0.50,
  },
};

export function getHookedKiteModelPhysics(
  modelId: KiteModelId,
  customization?: KiteCustomizationConfig | null,
  kiteScale?: number,
): HookedKiteModelPhysics {
  const archetype = resolveVoadaArchetype(modelId, customization, kiteScale);
  return HOOKED_KITE_MODEL_PHYSICS[archetype];
}

const _hookWrapSignMap = new WeakMap<CutKiteEntityState, number>();

export interface HookedKitePivotParams {
  cut: CutKiteEntityState;
  linePositions: Float32Array;
  startNode: number;
  nodeCount: number;
  sLine: number;
  sRabiola: number;
  attachMode: 'rabiola' | 'kite_body' | 'trailing_line';
  wind: Vec3;
  knotVel: Vec3;
  ownerPulling: boolean;
  ownerReelingIn: boolean;
  ownerLettingOut: boolean;
  ownerTension: number;
  ownerReelVelocity: number;
  ownerSpinning: boolean;
  ownerAngDelta: number;
  elapsedSec: number;
  dt: number;
  groundHeightFn: (x: number, z: number) => number;
  ownerAttachPoint?: 'line' | 'rabiola';
}

export interface HookedKitePivotResult {
  sLine: number;
  sRabiola: number;
  anchorPoint: Vec3;
  lineTangent: Vec3;
  hookTension: number;
  weightLoad: number;
  tangleFactor: number;
  tangleTurns: number;
  dirToKnot: Vec3;
  sagMagnitude: number;
  hookNormal: Vec3;
}

/**
 * Física compartilhada (jogador e bots) para uma pipa engatada na linha:
 * - Pivô real no ponto exato do segmento (`anchorPoint`) sem teleporte.
 * - Preservação de inércia no engate com desaceleração progressiva.
 * - Giro 3D contínuo ao redor do eixo da linha gerado por torque do vento e puxões.
 * - Deslizamento com atrito conforme inclinação, peso, vento e enrolamento.
 * - `tangleFactor` / emboloteira apenas para modelos com rabiola (nunca Raia/Veloster).
 * - Transferência real de peso e curvatura (barriga) para a linha.
 */
export function stepHookedKiteAroundLinePivot(
  params: HookedKitePivotParams,
): HookedKitePivotResult {
  const {
    cut,
    linePositions,
    startNode,
    nodeCount,
    attachMode,
    wind,
    knotVel,
    ownerPulling,
    ownerReelingIn,
    ownerLettingOut,
    ownerTension,
    ownerReelVelocity,
    ownerSpinning,
    ownerAngDelta,
    elapsedSec,
    groundHeightFn,
    ownerAttachPoint = 'line',
  } = params;

  const dt = Math.min(Math.max(params.dt, 0), 0.033);
  const phys = getHookedKiteModelPhysics(cut.modelId, cut.customization, cut.kiteScale);
  const scaleFactor = clamp((cut.kiteScale ?? 2.2) / 2.2, 0.7, 1.8);
  const supportsRabiola = kiteHasRabiola(cut.modelId) && cut.rabiolaMeters > 0.45;
  const effectiveMass = phys.mass * (0.85 + 0.15 * scaleFactor);
  const safeMode: 'rabiola' | 'kite_body' | 'trailing_line' =
    attachMode === 'rabiola' && !supportsRabiola ? 'kite_body' : attachMode;

  let sLine = clamp(params.sLine, ownerAttachPoint === 'rabiola' ? 0.14 : 0.06, ownerAttachPoint === 'rabiola' ? 0.96 : 0.91);
  let sRabiola = params.sRabiola;

  // Amostra inicial do eixo da linha no ponto de pivô
  const initialSample = samplePolylineAtParam(linePositions, startNode, nodeCount, sLine);
  let ax = initialSample.tangent.x;
  let ay = initialSample.tangent.y;
  let az = initialSample.tangent.z;
  const aLen = Math.hypot(ax, ay, az) || 1;
  ax /= aLen;
  ay /= aLen;
  az /= aLen;

  // Emboloteira / tangleFactor SOMENTE para modelos que realmente têm rabiola
  let prevTurns = supportsRabiola ? (cut.emboloteiraTurns ?? 0) : 0;
  let tangleFactor = supportsRabiola ? clamp(cut.tangleFactor ?? cut.emboloteiraFactor ?? 0, 0, 1) : 0;

  // 1) Deslizamento vs travamento por enrolamento ("Manda Busca"):
  //    Sem girar a pipa dona (wrapCount baixo), a rabiola escorrega lisa pela linha;
  //    girar a pipa aumenta wrapCount/lockRatio e trava a pipa exatamente no ponto de contato.
  const lockRatio = supportsRabiola ? clamp(prevTurns / 1.15, 0, 1) : 0;
  if (dt > 0) {
    const isSlack = ownerLettingOut || (!ownerPulling && !ownerReelingIn && ownerTension < 0.28);
    if (ownerReelingIn) {
      const reelVelPos = Math.max(0, ownerReelVelocity);
      const reelSlide = clamp(0.03 + reelVelPos * 0.022, 0.028, 0.14);
      sLine = Math.max(0.06, sLine - reelSlide * dt);
      if (safeMode === 'rabiola') {
        sRabiola = Math.max(0.06, sRabiola - clamp(0.025 + reelVelPos * 0.02, 0.025, 0.09) * dt);
      } else if (safeMode === 'trailing_line') {
        const totalTrail = Math.max(3.5, cut.trailingLineMeters ?? 8);
        const reelMps = clamp(0.65 + reelVelPos * 0.85, 0.65, 3.2);
        sRabiola = Math.max(0.03, sRabiola - (reelMps / totalTrail) * dt);
      }
    } else if (ownerAttachPoint !== 'rabiola') {
      const unlockedSlip = 1 + (1 - lockRatio) * 1.45;
      // Inclinação para baixo ao longo da linha (-ay = desce em direção à mão se positivo)
      const gravitySlopeForce = -ay * effectiveMass * (isSlack ? 0.34 : 0.20) * unlockedSlip;
      const windAlongLine = (wind.x * ax + wind.y * ay + wind.z * az) * phys.windSensitivity * 0.016 * unlockedSlip;
      const pullBias = ownerPulling ? -0.075 * (0.5 + ownerTension * 0.5) * (1 - lockRatio * 0.55) : 0;
      const drive = gravitySlopeForce + windAlongLine + pullBias;
      // Baixo atrito quando sem voltas (escorrega lisa); alto atrito quando enrolada (trava no ponto t)
      const frictionResist = phys.lineFriction * (0.34 + lockRatio * 1.25 + tangleFactor * 1.75) * (isSlack ? 0.26 : 0.72);
      const staticThresh = frictionResist * 0.055;
      const slideAccel = (drive - Math.sign(drive) * Math.min(Math.abs(drive), staticThresh)) / Math.max(0.5, effectiveMass);
      const prevSlide = cut.hookSlideSpeed ?? 0;
      const nextSlide = clamp((prevSlide + slideAccel * dt) * Math.exp(-(1.35 + frictionResist * 3.4) * dt), -0.55, 0.55);
      cut.hookSlideSpeed = Math.abs(nextSlide) < 0.002 ? 0 : nextSlide;
      sLine = clamp(sLine + cut.hookSlideSpeed * dt, 0.06, 0.91);
    }
  }

  // Reamostra o ponto exato de pivô (anchorPoint) após deslizamento
  const lineSample = samplePolylineAtParam(linePositions, startNode, nodeCount, sLine);
  const anchorX = lineSample.point.x;
  const anchorY = lineSample.point.y;
  const anchorZ = lineSample.point.z;
  ax = lineSample.tangent.x;
  ay = lineSample.tangent.y;
  az = lineSample.tangent.z;
  const tLen = Math.hypot(ax, ay, az) || 1;
  ax /= tLen;
  ay /= tLen;
  az /= tLen;

  // Base ortonormal (uAxis, vAxis) perpendicular ao eixo da linha (sem alocações heap)
  const refX = Math.abs(ay) < 0.9 ? 0 : 1;
  const refY = Math.abs(ay) < 0.9 ? 1 : 0;
  const refZ = 0;
  let ux = ay * refZ - az * refY;
  let uy = az * refX - ax * refZ;
  let uz = ax * refY - ay * refX;
  const uLen = Math.hypot(ux, uy, uz) || 1;
  ux /= uLen;
  uy /= uLen;
  uz /= uLen;
  const vx = ay * uz - az * uy;
  const vy = az * ux - ax * uz;
  const vz = ax * uy - ay * ux;

  // Estado inicial preservado no momento do engate (sem teleporte!)
  if (elapsedSec <= 0.05 && cut.hookImpactSpeed === undefined) {
    cut.hookImpactSpeed = Math.hypot(cut.vx, cut.vy, cut.vz);
  }
  const spinDir = Math.floor(Math.abs(cut.swayPhase) * 10) % 2 === 0 ? 1 : -1;
  const windSpeed = Math.hypot(wind.x, wind.z);
  const windNorm = clamp(windSpeed / 7.5, 0.08, 1.85);
  const windU = wind.x * ux + wind.y * uy + wind.z * uz;
  const windV = wind.x * vx + wind.y * vy + wind.z * vz;
  const crossWindMag = Math.hypot(windU, windV);
  const crossWindNorm = clamp(crossWindMag / 6.5, 0.0, 2.0);
  const oscPhase = cut.cutElapsed * (1.45 + windNorm * 1.15) + cut.swayPhase;
  const isSlack = ownerLettingOut || (!ownerPulling && !ownerReelingIn && ownerTension < 0.25);

  const isPeixinho = cut.modelId === 'peixinho';
  const isFlechinha = cut.modelId === 'flechinha';
  const isRaiaOrVeloster = cut.modelId === 'raia' || cut.modelId === 'raia_veloster';

  // 2) Aparada Rodando (pêndulo cônico controlado pela tensão da linha + vento):
  //    - Linha frouxa / dando linha: para de rodar e cai pendurada pela gravidade.
  //    - Linha esticada (parado): roda suavemente conforme o vento.
  //    - Puxando a linha: acelera significativamente o giro ao redor do ponto preso.
  const knotSpeed = Math.hypot(knotVel.x, knotVel.y, knotVel.z);
  const tensionStateMult = isSlack
    ? 0.0
    : ownerPulling || ownerReelingIn
      ? 1.75
      : 0.72;
  const pullBoost =
    (ownerPulling ? 0.95 + ownerTension * 1.35 : 0) +
    (ownerReelingIn ? 0.72 + clamp(Math.max(0, ownerReelVelocity) / 4.5, 0, 1.35) : 0) +
    clamp(knotSpeed * 0.09, 0, 0.65);

  // Rampa suave no engate: primeiro absorve inércia, depois acelera o giro ao redor da linha
  const engageRamp = clamp((elapsedSec - 0.06) / 0.55, 0.12, 1.0);
  const windTorqueSign = Math.abs(windU) > 0.25 ? Math.sign(windU) : spinDir;
  const wobbleTorque = Math.sin(oscPhase * (isFlechinha ? 1.85 : 1.1)) * (isFlechinha ? 0.85 : 0.36) * phys.windSensitivity * (isSlack ? 0.12 : 1.0);
  const propellerBonus = isPeixinho ? 1.0 + crossWindNorm * 0.62 : 1.0;
  const baseSpinTorque =
    (windTorqueSign * (0.48 + crossWindNorm * 2.05 * phys.windSensitivity + pullBoost * 1.25) * propellerBonus * tensionStateMult +
      wobbleTorque) *
    phys.spinFactor *
    engageRamp;

  // Amortecimento alto quando frouxa (para de rodar rápido e pendura sob a gravidade)
  const effectiveDamping = phys.angularDamping * (1 + tangleFactor * 0.68) * (isSlack ? 2.65 : 1.0);
  const prevOmega = cut.hookSpinOmega ?? 0;
  let nextOmega = prevOmega;
  if (dt > 0) {
    const accelAng = (baseSpinTorque - prevOmega * effectiveDamping) / Math.max(0.45, effectiveMass);
    nextOmega = clamp(prevOmega + accelAng * dt, -phys.maxOmega, phys.maxOmega);
    if (isSlack && Math.abs(nextOmega) < 0.06) {
      nextOmega = 0;
    }
  }
  cut.hookSpinOmega = nextOmega;

  const prevOrbit = cut.hookOrbitAngle ?? Math.atan2(
    (cut.x - anchorX) * vx + (cut.y - anchorY) * vy + (cut.z - anchorZ) * vz,
    (cut.x - anchorX) * ux + (cut.y - anchorY) * uy + (cut.z - anchorZ) * uz,
  );
  const orbitAngle = prevOrbit + nextOmega * dt;
  cut.hookOrbitAngle = orbitAngle;

  // 3) Evolução do enrolamento (wrapCount / emboloteira) — girar a pipa dona trava no ponto t!
  //    (NUNCA aplicado para Raia/Veloster)
  if (supportsRabiola && dt > 0) {
    const spinAccum = Math.abs(nextOmega) * dt * 0.28 * phys.tangleFactor;
    // Girar a pipa dona ("dar rodadinha") aumenta rapidamente o wrapCount e prende a rabiola ali
    const ownerAccum = (ownerSpinning ? 2.15 * dt : ownerAngDelta * 0.92) * Math.max(0.55, phys.tangleFactor);
    const omegaSign = Math.abs(nextOmega) > 0.12 ? Math.sign(nextOmega) : 0;
    let wrapSign = _hookWrapSignMap.get(cut) ?? 0;
    if (prevTurns <= 0.02 && omegaSign !== 0) {
      wrapSign = omegaSign;
      _hookWrapSignMap.set(cut, wrapSign);
    }
    if (isSlack || ownerLettingOut) {
      // Aliviar tensão desenrola suavemente parte da emboloteira
      prevTurns = Math.max(0, prevTurns - dt * 0.36);
      if (prevTurns <= 0.01) _hookWrapSignMap.delete(cut);
    } else if (!ownerSpinning && wrapSign !== 0 && omegaSign !== 0 && omegaSign !== wrapSign) {
      // Girar no sentido contrário ao enrolamento atual reduz a emboloteira
      prevTurns = Math.max(0, prevTurns - Math.abs(nextOmega) * dt * 0.42);
      if (prevTurns <= 0.01) _hookWrapSignMap.set(cut, omegaSign);
    } else {
      prevTurns = clamp(prevTurns + (spinAccum + ownerAccum) / (Math.PI * 0.55), 0, 6.0);
    }
    tangleFactor = clamp(prevTurns / 3.8, 0, 1);
    cut.emboloteiraTurns = prevTurns;
    cut.emboloteiraFactor = tangleFactor;
    cut.tangleFactor = tangleFactor;
    cut.emboloteiraAnchorWorld = { x: anchorX, y: anchorY, z: anchorZ };
  } else {
    _hookWrapSignMap.delete(cut);
    cut.emboloteiraTurns = 0;
    cut.emboloteiraFactor = 0;
    cut.tangleFactor = 0;
    cut.emboloteiraAnchorWorld = null;
  }

  // 4) Raio real de órbita ao redor da linha (peixinho = círculos menores; rabiola encolhe com tangleFactor)
  const spinNorm = clamp(Math.abs(nextOmega) / Math.max(1, phys.maxOmega), 0, 1);
  let targetRadius = phys.orbitRadiusBase * scaleFactor * (0.78 + spinNorm * 0.32);
  let hangDrop = 0;

  if (safeMode === 'rabiola') {
    const rawTether = clamp(
      Math.max(0.85, cut.rabiolaMeters * Math.max(0.14, sRabiola) * (ownerReelingIn ? 0.42 : 0.62)),
      0.8,
      3.1,
    );
    const tightenedTether = Math.max(0.42, rawTether * (1 - tangleFactor * 0.58));
    targetRadius = clamp(
      Math.max(phys.orbitRadiusBase * 0.72, tightenedTether * (0.20 + spinNorm * 0.32)),
      0.34,
      Math.max(0.75, tightenedTether * 0.85),
    );
    hangDrop = clamp(
      Math.sqrt(Math.max(0.20, tightenedTether * tightenedTether - targetRadius * targetRadius * 0.35)),
      0.42,
      tightenedTether,
    );
  } else if (safeMode === 'trailing_line') {
    const trailLen = clamp((cut.trailingLineMeters ?? 4.5) * clamp(sRabiola, 0.06, 0.95), 0.42, 2.4);
    targetRadius = clamp(Math.max(phys.orbitRadiusBase * 0.8, trailLen * (0.36 + spinNorm * 0.28)), 0.36, trailLen);
    hangDrop = clamp(trailLen * 0.45 * (1 - spinNorm * 0.32), 0.14, 1.4);
  } else {
    // kite_body: pendura e gira ao redor do ponto exato de contato na linha (sem soldar/grudar na seda da pipa dona)
    const minClearance = Math.max(0.36, phys.orbitRadiusBase * 0.66);
    targetRadius = clamp(
      minClearance + (isPeixinho ? 0.07 : isRaiaOrVeloster ? 0.16 : 0.20) * (1 - spinNorm * 0.17),
      minClearance,
      1.18 * scaleFactor,
    );
    const liftLossDrop = Math.min(1.0, elapsedSec * 0.54) * (isSlack ? 1.25 : 0.56);
    hangDrop = clamp((0.30 * effectiveMass + liftLossDrop) * (1 - spinNorm * 0.28), 0.16, 1.42);
  }

  const cosA = Math.cos(orbitAngle);
  const sinA = Math.sin(orbitAngle);
  const radX = ux * cosA + vx * sinA;
  const radY = uy * cosA + vy * sinA;
  const radZ = uz * cosA + vz * sinA;

  const targetX = anchorX + radX * targetRadius;
  // SEMPRE abaixo do ponto preso na linha (pêndulo cônico real — nunca sobe acima da linha nem bate nela)
  const minBelowAnchor = safeMode === 'rabiola' ? 0.42 : 0.24;
  const targetY = Math.min(anchorY - minBelowAnchor, anchorY + radY * targetRadius - hangDrop);
  const targetZ = anchorZ + radZ * targetRadius;

  // 5) Transição física com preservação de inércia (NUNCA teleporta para o anchorPoint)
  const errX = targetX - cut.x;
  const errY = targetY - cut.y;
  const errZ = targetZ - cut.z;
  const errDist = Math.hypot(errX, errY, errZ);
  const springGain = (ownerReelingIn ? 6.2 : ownerPulling ? 5.2 : 3.8) * (0.45 + 0.55 * engageRamp);
  const tangSpeed = nextOmega * targetRadius;
  const tangX = (-ux * sinA + vx * cosA) * tangSpeed;
  const tangY = (-uy * sinA + vy * cosA) * tangSpeed;
  const tangZ = (-uz * sinA + vz * cosA) * tangSpeed;

  const desiredVx = knotVel.x + tangX + errX * springGain;
  const desiredVy = knotVel.y + tangY + errY * (springGain + 1.2);
  const desiredVz = knotVel.z + tangZ + errZ * springGain;
  const velBlend = dt > 0 ? 1 - Math.exp(-(3.4 + 4.4 * engageRamp) * dt / Math.max(0.7, Math.sqrt(effectiveMass))) : 0;
  cut.vx += (desiredVx - cut.vx) * velBlend;
  cut.vy += (desiredVy - cut.vy) * velBlend;
  cut.vz += (desiredVz - cut.vz) * velBlend;

  // Impede que a pipa aparada suba acima do ponto preso na linha
  const maxHangY = anchorY - minBelowAnchor;
  if (cut.y + cut.vy * dt > maxHangY && cut.vy > 0) {
    cut.vy = Math.min(0, (maxHangY - cut.y) * 5.0);
  }

  // Impede que a pipa atravesse o chão
  const minFloorY = groundHeightFn(cut.x, cut.z) + 0.45;
  if (cut.y + cut.vy * dt < minFloorY && cut.vy < 0) {
    cut.vy = Math.max(0, (minFloorY - cut.y) * 4.0);
  }

  // 6) Orientação 3D natural acompanhando a órbita ao redor do eixo da linha
  const targetYaw = Math.atan2(radX, radZ);
  const yawDiff = Math.atan2(Math.sin(targetYaw - cut.yaw), Math.cos(targetYaw - cut.yaw));
  const orientBlend = dt > 0 ? 1 - Math.exp(-(4.2 + spinNorm * 3.0) * dt) : 0;
  cut.yaw = Math.atan2(Math.sin(cut.yaw + yawDiff * orientBlend), Math.cos(cut.yaw + yawDiff * orientBlend));

  const flechinhaJitter = isFlechinha ? Math.sin(oscPhase * 2.7) * 0.14 * (0.4 + windNorm * 0.6) : 0;
  const basePitch = safeMode === 'rabiola'
    ? (isSlack ? 1.88 : 1.62 - spinNorm * 0.24)
    : isPeixinho
      ? 1.18 - crossWindNorm * 0.28
      : 0.92 - spinNorm * 0.22;
  const targetPitch = clamp(basePitch + Math.cos(oscPhase) * 0.10 + flechinhaJitter, -0.85, 2.25);
  cut.pitch += (targetPitch - cut.pitch) * orientBlend;

  // Inclinação lateral + rotação contínua ao redor do eixo (sem travar em ângulo fixo)
  const rollBank = phys.propellerTilt * spinNorm * Math.sign(nextOmega || spinDir);
  if (isSlack && Math.abs(nextOmega) < 0.08) {
    const swayTarget = Math.sin(oscPhase * 0.9) * 0.20;
    const rollDiff = Math.atan2(Math.sin(swayTarget - cut.roll), Math.cos(swayTarget - cut.roll));
    cut.roll = Math.atan2(Math.sin(cut.roll + rollDiff * orientBlend), Math.cos(cut.roll + rollDiff * orientBlend));
  } else {
    const spinStep = nextOmega * (isPeixinho ? 0.92 : isRaiaOrVeloster ? 0.78 : 0.62) * dt;
    const nextRoll = cut.roll + spinStep + (isPeixinho ? 0 : rollBank * 0.08 * dt);
    cut.roll = Math.atan2(Math.sin(nextRoll), Math.cos(nextRoll));
  }

  // Atualiza campos de leitura/diagnóstico na própria entidade (sem alocações extras desnecessárias)
  cut.hookPivotPoint = { x: anchorX, y: anchorY, z: anchorZ };
  cut.hookLineTangent = { x: ax, y: ay, z: az };
  cut.aparoOrbitAngle = orbitAngle;
  cut.aparoSpinOmega = nextOmega;
  cut.aparoAnchorY = anchorY;
  cut.aparoHangDrop = hangDrop;
  cut.aparoHangRadius = targetRadius;
  cut.voadaSpinOmegaRoll = nextOmega;
  cut.voadaBicoAngVel = nextOmega * 0.75;

  // 7) Tensão e peso real transferidos para a linha (e barriga/sag próximo ao anchorPoint)
  const toKnotX = anchorX - cut.x;
  const toKnotY = anchorY - cut.y;
  const toKnotZ = anchorZ - cut.z;
  const distToKnot = Math.hypot(toKnotX, toKnotY, toKnotZ) || 0.001;
  const dirToKnot = { x: toKnotX / distToKnot, y: toKnotY / distToKnot, z: toKnotZ / distToKnot };

  const modeWeightMult = safeMode === 'rabiola' ? 1.0 : safeMode === 'trailing_line' ? 0.78 : 0.88;
  const weightLoad = clamp(
    effectiveMass * HANGING_RABIOLA_WEIGHT * modeWeightMult +
      tangleFactor * 0.32 +
      crossWindNorm * phys.drag * 0.14,
    0.12,
    1.25,
  );
  const hookTension = clamp(
    (isSlack ? 0.16 : 0.30) +
      weightLoad * 0.36 +
      Math.min(0.32, errDist * 0.22) +
      (ownerPulling ? 0.22 + ownerTension * 0.22 : 0) +
      (ownerReelingIn ? 0.18 : 0) +
      Math.min(0.16, knotSpeed * 0.03),
    0.12,
    1.0,
  );
  // Pequena barriga (sag) puxando a linha para baixo e levemente na direção da pipa
  const hx = -dirToKnot.x * 0.45;
  const hy = -Math.max(0.55, dirToKnot.y * 0.55 + 0.55);
  const hz = -dirToKnot.z * 0.45;
  const hLen = Math.hypot(hx, hy, hz) || 1;
  const sagMagnitude = clamp(0.035 + weightLoad * 0.16 + hookTension * 0.06, 0.035, 0.28);

  return {
    sLine,
    sRabiola,
    anchorPoint: { x: anchorX, y: anchorY, z: anchorZ },
    lineTangent: { x: ax, y: ay, z: az },
    hookTension,
    weightLoad,
    tangleFactor,
    tangleTurns: prevTurns,
    dirToKnot,
    sagMagnitude,
    hookNormal: { x: hx / hLen, y: hy / hLen, z: hz / hLen },
  };
}

export function getCutKiteFaceNormal(yaw: number, pitch: number, roll: number): Vec3 {
  return rotateLocalToWorld({ x: 0, y: 0, z: 1 }, yaw, pitch, roll);
}

function rollCutKiteEmbolada(
  cut: CutKiteEntityState,
  rng: () => number = Math.random,
): void {
  const hasTail = cut.rabiolaMeters > 0.45;
  const delaySpan = Math.max(0.1, VOADA_EMBOLADA_MAX_DELAY_SEC - VOADA_EMBOLADA_MIN_DELAY_SEC);
  cut.voadaEmboladaRolled = true;
  cut.voadaSpinEmboladaChecked = false;
  cut.voadaWillEmbolar = hasTail && rng() < VOADA_EMBOLADA_CHANCE;
  cut.voadaEmboladaTriggerSec = VOADA_EMBOLADA_MIN_DELAY_SEC + rng() * delaySpan;
  cut.voadaEmboladaStrength = 0.62 + rng() * 0.38;
  cut.voadaEmboladaPhase = rng() * Math.PI * 2;
  cut.voadaEmboloIntensity = 0;
  cut.isEmbolada = false;
}

function initializeCutKiteVoadaState(
  cut: CutKiteEntityState,
  wind: Vec3,
  profile: VoadaModelProfile,
  emboladaRng?: () => number,
): void {
  const lineLen = cut.trailingLineMeters ?? 8.0;
  const lineRatio = clamp((lineLen - 1.5) / 26.5, 0, 1);
  const windSpeed = Math.hypot(wind.x, wind.z);
  const initSpd = cut.cutInitSpeed ?? Math.hypot(cut.vx, cut.vy, cut.vz);

  const rabRatio =
    profile.idealRabiolaMeters > 0
      ? clamp(cut.rabiolaMeters / profile.idealRabiolaMeters, 0, 1.35)
      : 0.28;

  const rollStress = clamp(Math.abs(cut.roll) / 0.75, 0, 1.2);
  const pitchStress = clamp(Math.abs(cut.pitch - 0.55) / 0.65, 0, 1.2);
  const speedMismatch = clamp(Math.abs(initSpd - windSpeed) / 7.5, 0, 1.0);
  const shortLineStress = (1 - lineRatio) * 0.46;
  const missingRabStress = Math.max(0, 1 - rabRatio) * 0.58;
  const gustStress = clamp((windSpeed - 3.2) / 6.5, 0, 0.42);
  const trimAsymmetry = Math.sin(cut.swayPhase * 1.7 + initSpd * 0.31) * 0.08;

  const instabilityDrive =
    shortLineStress +
    missingRabStress +
    rollStress * 0.36 +
    pitchStress * 0.28 +
    speedMismatch * 0.22 +
    gustStress +
    trimAsymmetry;

  const excess = instabilityDrive - profile.stabilityMargin;
  let instabilityRate = 0;
  if (excess > 0.14) {
    instabilityRate = clamp(excess * 0.42, 0.06, 0.55);
  } else if (excess > -0.10) {
    instabilityRate = 0.025 + Math.max(0, excess + 0.10) * 0.18;
  }

  const initialStability = clamp(
    1.0 - Math.max(0, excess - 0.35) * 0.45 - rollStress * 0.12,
    0.45,
    1.0,
  );

  const crossTorque = cut.vx * wind.z - cut.vz * wind.x + cut.roll * 1.8 + Math.sin(cut.swayPhase) * 0.25;
  cut.voadaInitialized = true;
  cut.voadaStability = initialStability;
  cut.voadaInstabilityRate = instabilityRate;
  cut.voadaSpinDir = crossTorque >= 0 ? 1 : -1;
  cut.voadaOscPhase = cut.swayPhase;
  cut.voadaSpinOmegaYaw = 0;
  cut.voadaSpinOmegaPitch = 0;
  cut.voadaSpinOmegaRoll = 0;
  cut.voadaEmboloIntensity = 0;
  cut.voadaBicoAngVel = 0;
  rollCutKiteEmbolada(cut, emboladaRng);
}

export interface CutKiteGlideStepExtra {
  obstacleIndex?: WorldObstacleSnagIndex | null;
  rabiolaPositions?: Float32Array | null;
  rabiolaNodeCount?: number;
  trailingPositions?: Float32Array | null;
  trailingNodeCount?: number;
  /** Optional deterministic RNG for independent per-kite voada embolada rolls. */
  emboladaRng?: () => number;
}

/**
 * Simulates both hooked (aparada) kite motion and unhooked (avoada) post-cut glide & descent,
 * including real physical snagging on wires, poles, trees, palms, roofs, antennas, and walls.
 */
export function stepCutKiteGlideFall(
  cut: CutKiteEntityState,
  wind: { x: number; y: number; z: number },
  rawDt: number,
  groundHeightFn: (x: number, z: number) => number,
  trees?: readonly TreeSpec[],
  extra?: CutKiteGlideStepExtra,
): void {
  if (cut.collected) return;
  const dt = Math.min(Math.max(rawDt, 0), 0.033);
  if (dt <= 0) return;

  if (cut.treeReleaseImmunitySec && cut.treeReleaseImmunitySec > 0) {
    cut.treeReleaseImmunitySec = Math.max(0, cut.treeReleaseImmunitySec - dt);
  }

  if (cut.hookedToPlayer || cut.hookedToBotId) {
    clearCutKiteObstacleSnagFields(cut);
    cut.cutElapsed += dt;
    cut.hasLanded = false;
    cut.isAparada = true;
    cut.isAvoada = false;
    cut.voadaEmboloIntensity = 0;
    cut.voadaBicoAngVel = 0;

    const relVx = wind.x - cut.vx;
    const relVz = wind.z - cut.vz;
    const isRabHang = cut.attachMode === 'rabiola';
    if (isRabHang) {
      const ax = relVx * 0.25 - cut.vx * 0.65;
      const az = relVz * 0.25 - cut.vz * 0.65;
      const ay = -5.4 * 0.34 + wind.y * 0.1 - cut.vy * 0.72;
      cut.vx += ax * dt;
      cut.vy += ay * dt;
      cut.vz += az * dt;
    } else {
      const profile = getVoadaModelPhysicsProfile(
        cut.modelId,
        cut.customization,
        cut.kiteScale,
      );
      const liftFade = Math.exp(-cut.cutElapsed / (3.6 * Math.sqrt(profile.massInertia)));
      const swayPhase = cut.cutElapsed * (1.35 + profile.baseSwayFreq * 0.35) + cut.swayPhase;
      const windLen = Math.hypot(wind.x, wind.z) || 1;
      const crossX = -wind.z / windLen;
      const crossZ = wind.x / windLen;
      const sailWeave = Math.sin(swayPhase) * (0.65 + profile.lateralAgility * 0.45) * liftFade;
      const coupling = 0.48 + 0.28 * liftFade;
      const ax = relVx * coupling * profile.windCoupling + crossX * sailWeave - cut.vx * 0.24;
      const az = relVz * coupling * profile.windCoupling + crossZ * sailWeave - cut.vz * 0.24;
      const gravityNet = -9.81 * (0.46 - 0.34 * liftFade);
      const ay = gravityNet + wind.y * 0.22 - cut.vy * 0.44;
      cut.vx += ax * dt;
      cut.vy += ay * dt;
      cut.vz += az * dt;
    }

    const speed = Math.hypot(cut.vx, cut.vy, cut.vz);
    if (speed > 13.5) {
      const s = 13.5 / speed;
      cut.vx *= s;
      cut.vy *= s;
      cut.vz *= s;
    }

    cut.x += cut.vx * dt;
    cut.y += cut.vy * dt;
    cut.z += cut.vz * dt;

    if (cut.x < CRUZO_CONSTANTS.playableMinX) {
      cut.x = CRUZO_CONSTANTS.playableMinX;
      cut.vx = Math.abs(cut.vx) * 0.35;
    } else if (cut.x > CRUZO_CONSTANTS.playableMaxX) {
      cut.x = CRUZO_CONSTANTS.playableMaxX;
      cut.vx = -Math.abs(cut.vx) * 0.35;
    }
    if (cut.z < CRUZO_CONSTANTS.playableMinZ) {
      cut.z = CRUZO_CONSTANTS.playableMinZ;
      cut.vz = Math.abs(cut.vz) * 0.35;
    } else if (cut.z > CRUZO_CONSTANTS.playableMaxZ) {
      cut.z = CRUZO_CONSTANTS.playableMaxZ;
      cut.vz = -Math.abs(cut.vz) * 0.35;
    }

    const minAirY = groundHeightFn(cut.x, cut.z) + 0.48;
    if (cut.y < minAirY) {
      cut.y = minAirY;
      cut.vy = Math.max(0, cut.vy);
    }

    if (isRabHang && cut.aparoAnchorY !== undefined) {
      const minDrop = Math.max(0.42, (cut.aparoHangDrop ?? 0.72) * 0.52);
      const maxHangY = Math.max(minAirY, cut.aparoAnchorY - minDrop);
      if (cut.y > maxHangY && cut.y - maxHangY <= 1.25) {
        cut.y = maxHangY;
        if (cut.vy > 0) cut.vy = 0;
      }
    }
    return;
  }

  if (isCutKiteSnagged(cut)) {
    cut.cutElapsed += dt;
    cut.hasLanded = false;
    cut.isAvoada = false;
    cut.isAparada = false;
    cut.parentAnchor = null;
    cut.vx = 0;
    cut.vy = 0;
    cut.vz = 0;
    cut.voadaEmboloIntensity = 0;
    cut.voadaBicoAngVel = 0;

    // Live wind-driven structural oscillation & pendulum sway around real snag point
    if (!cut.snagShoveOffset) cut.snagShoveOffset = { x: 0, y: 0, z: 0 };
    if (!cut.snagShoveVel) cut.snagShoveVel = { x: 0, y: 0, z: 0 };

    const windHoriz = Math.hypot(wind.x, wind.z);
    const wDirX = windHoriz > 0.12 ? wind.x / windHoriz : 0;
    const wDirZ = windHoriz > 0.12 ? wind.z / windHoriz : 1;
    const crossX = -wDirZ;
    const crossZ = wDirX;
    const swayFreq = 2.1 + Math.min(2.2, windHoriz * 0.15);
    const sway = cut.cutElapsed * swayFreq + cut.swayPhase;
    const gustFlutter = Math.sin(sway) * 0.72 + Math.cos(sway * 1.73 + 0.6) * 0.28;
    const windPushGain = clamp(windHoriz * 0.28, 0.35, 3.6);
    const isHanging = cut.snagBy === 'rabiola' || cut.snagBy === 'line';
    const hangAmp = isHanging ? 1.55 : 0.78;

    const windForceX =
      (wDirX * (0.45 + 0.35 * Math.sin(sway * 0.7)) + crossX * gustFlutter * 0.95) *
      windPushGain *
      hangAmp;
    const windForceY =
      (Math.cos(sway * 1.35) * 0.42 + wind.y * 0.22) * windPushGain * (isHanging ? 0.52 : 0.35);
    const windForceZ =
      (wDirZ * (0.45 + 0.35 * Math.sin(sway * 0.7)) + crossZ * gustFlutter * 0.95) *
      windPushGain *
      hangAmp;

    const stiff = isHanging ? 15.0 : 26.0;
    const damp = isHanging ? 5.2 : 7.4;
    cut.snagShoveVel.x += (-cut.snagShoveOffset.x * stiff + windForceX - cut.snagShoveVel.x * damp) * dt;
    cut.snagShoveVel.y += (-cut.snagShoveOffset.y * stiff + windForceY - cut.snagShoveVel.y * damp) * dt;
    cut.snagShoveVel.z += (-cut.snagShoveOffset.z * stiff + windForceZ - cut.snagShoveVel.z * damp) * dt;

    const maxShoveXZ = isHanging ? 0.85 : 0.48;
    const maxShoveY = isHanging ? 0.45 : 0.36;
    cut.snagShoveOffset.x = clamp(cut.snagShoveOffset.x + cut.snagShoveVel.x * dt, -maxShoveXZ, maxShoveXZ);
    cut.snagShoveOffset.y = clamp(cut.snagShoveOffset.y + cut.snagShoveVel.y * dt, -maxShoveY, maxShoveY);
    cut.snagShoveOffset.z = clamp(cut.snagShoveOffset.z + cut.snagShoveVel.z * dt, -maxShoveXZ, maxShoveXZ);

    // Keep dangling kites physically tethered below their anchor without clipping through solid geometry
    if (extra?.obstacleIndex && cut.snagAnchor) {
      const solidCheck = extra.obstacleIndex.resolvePointSolidClearance(
        cut.x + cut.snagShoveOffset.x,
        cut.y + cut.snagShoveOffset.y,
        cut.z + cut.snagShoveOffset.z,
        0.18,
      );
      if (solidCheck.collided) {
        cut.snagShoveOffset.x = clamp(solidCheck.x - cut.x, -maxShoveXZ, maxShoveXZ);
        cut.snagShoveOffset.y = clamp(solidCheck.y - cut.y, -maxShoveY, maxShoveY);
        cut.snagShoveOffset.z = clamp(solidCheck.z - cut.z, -maxShoveXZ, maxShoveXZ);
      }
    }

    const minGroundClear = groundHeightFn(cut.x, cut.z) + 0.32;
    if (cut.y + cut.snagShoveOffset.y < minGroundClear) {
      cut.snagShoveOffset.y = Math.max(-maxShoveY, minGroundClear - cut.y);
    }

    const shoveTilt = (cut.snagShoveOffset.x + cut.snagShoveOffset.z) * 0.68;
    const windPitch = isHanging ? -0.34 : -0.52;
    cut.pitch = windPitch + Math.sin(sway) * (0.09 + Math.min(0.12, windHoriz * 0.01)) + cut.snagShoveOffset.y * 0.72;
    cut.roll = Math.cos(sway * 0.85) * (0.16 + Math.min(0.22, windHoriz * 0.015)) + shoveTilt;
    if (cut.snagLocalYaw !== undefined) {
      cut.yaw = cut.snagLocalYaw + Math.sin(sway * 0.65) * 0.14 + shoveTilt * 0.45;
    }

    // Strong wind gusts can eventually shake loose lightly-snagged kites back into natural freefall
    if (cut.snagReleaseThreshold !== undefined && windHoriz > 8.8) {
      const gustExcess = windHoriz - 8.8;
      cut.snagWindLoad = (cut.snagWindLoad ?? 0) + gustExcess * 0.42 * dt;
      if (cut.snagWindLoad >= cut.snagReleaseThreshold) {
        releaseCutKiteObstacleSnag(
          cut,
          { x: wind.x * 0.38, y: -1.45, z: wind.z * 0.38 },
          3.2,
        );
      }
    }
    return;
  }

  if (cut.hasLanded) {
    cut.ageAfterLanding += dt;
    const floorY = groundHeightFn(cut.x, cut.z) + 0.24;
    cut.y = floorY;
    cut.vx = 0;
    cut.vy = 0;
    cut.vz = 0;
    cut.voadaBicoAngVel = 0;
    cut.voadaEmboloIntensity = Math.max(0, (cut.voadaEmboloIntensity ?? 0) * Math.exp(-3.5 * dt));
    return;
  }

  const profile = getVoadaModelPhysicsProfile(cut.modelId, cut.customization, cut.kiteScale);
  if (!cut.voadaInitialized) {
    initializeCutKiteVoadaState(cut, wind, profile, extra?.emboladaRng);
  } else if (!cut.voadaEmboladaRolled) {
    rollCutKiteEmbolada(cut, extra?.emboladaRng);
  }

  cut.cutElapsed += dt;

  // Delayed, independent per-kite embolada progression (only on voada kites with original rabiola)
  cut.isAvoada = true;
  cut.isAparada = false;
  cut.parentAnchor = null;
  cut.emboloteiraAnchorWorld = null;
  cut.hookPivotPoint = null;
  cut.hookLineTangent = null;
  cut.hookSlideSpeed = 0;
  if ((cut.hookSpinOmega ?? 0) !== 0) {
    cut.hookSpinOmega = (cut.hookSpinOmega ?? 0) * Math.exp(-3.2 * dt);
    if (Math.abs(cut.hookSpinOmega) < 0.02) cut.hookSpinOmega = 0;
  }
  const hasOriginalTail = kiteHasRabiola(cut.modelId) && cut.rabiolaMeters > 0.45;
  if (!hasOriginalTail) {
    cut.emboloteiraFactor = 0;
    cut.emboloteiraTurns = 0;
    cut.tangleFactor = 0;
  } else if ((cut.emboloteiraFactor ?? 0) > 0) {
    cut.emboloteiraFactor = Math.max(0, (cut.emboloteiraFactor ?? 0) - dt * 0.45);
    cut.tangleFactor = cut.emboloteiraFactor;
  }
  // Extra small chance when a non-embolada avoada kite hits a sharp spin during free fall
  if (
    hasOriginalTail &&
    !cut.voadaWillEmbolar &&
    !cut.voadaSpinEmboladaChecked &&
    cut.cutElapsed > 0.8 &&
    Math.abs(cut.voadaSpinOmegaYaw ?? 0) > 2.4
  ) {
    cut.voadaSpinEmboladaChecked = true;
    const spinRng = extra?.emboladaRng ?? Math.random;
    if (spinRng() < VOADA_EMBOLADA_SHARP_SPIN_CHANCE) {
      cut.voadaWillEmbolar = true;
      cut.voadaEmboladaTriggerSec = cut.cutElapsed;
      cut.voadaEmboladaStrength = 0.65 + spinRng() * 0.35;
    }
  }
  let emboloNow = cut.voadaEmboloIntensity ?? 0;
  if (
    hasOriginalTail &&
    cut.voadaWillEmbolar &&
    cut.cutElapsed >= (cut.voadaEmboladaTriggerSec ?? VOADA_EMBOLADA_MIN_DELAY_SEC)
  ) {
    const targetEmbolo = clamp(cut.voadaEmboladaStrength ?? 0.8, 0.4, 1.0);
    emboloNow += (targetEmbolo - emboloNow) * (1 - Math.exp(-0.95 * dt));
    cut.voadaEmboloIntensity = clamp(emboloNow, 0, 1);
    cut.isEmbolada = emboloNow > 0.08;
  } else if (!hasOriginalTail || !cut.voadaWillEmbolar) {
    emboloNow = 0;
    cut.voadaEmboloIntensity = 0;
    cut.isEmbolada = false;
  }
  const emboloPhase = cut.voadaEmboladaPhase ?? cut.swayPhase;

  const lineLen = cut.trailingLineMeters ?? 0;
  const lineRatio = clamp((lineLen - 1.2) / 26.8, 0, 1);
  const shortLineFactor = 1 - lineRatio;
  const rabRatio =
    profile.idealRabiolaMeters > 0
      ? clamp(cut.rabiolaMeters / profile.idealRabiolaMeters, 0, 1.35)
      : 0.22;
  const windHoriz = Math.hypot(wind.x, wind.z);
  const wDirX = windHoriz > 0.08 ? wind.x / windHoriz : 0;
  const wDirZ = windHoriz > 0.08 ? wind.z / windHoriz : 1;
  const perpX = -wDirZ;
  const perpZ = wDirX;

  const justKnockedFree = (cut.treeReleaseImmunitySec ?? 0) > 0;

  const rabLoss = computeRabiolaLossProfile(cut.rabiolaMeters, cut.initialRabiolaMeters);

  // Live stability evolution coupled directly to remaining rabiola, trailing line, wind & attitude
  let stability = cut.voadaStability ?? 1.0;
  const baseInstabRate = cut.voadaInstabilityRate ?? 0;
  if (justKnockedFree) {
    stability = Math.min(stability, 0.25);
  } else if (rabLoss.hasInitialTail) {
    // Explicit rabiola-loss curve: <=50% lost stays mostly stable, 50%..85% gradually destabilizes without spinning out, >=85% spins loose
    if (rabLoss.lostFraction <= 0.5) {
      const targetStable = clamp(0.86 - shortLineFactor * 0.14, 0.68, 0.96);
      stability += (targetStable - stability) * (1 - Math.exp(-1.4 * dt));
    } else if (!rabLoss.allowLooseSpin) {
      // Between 50% and 85% rabiola lost: gradual instability target (never drops to full loose spin)
      const targetMid = clamp(0.82 - rabLoss.instability * 0.44 - shortLineFactor * 0.08, 0.34, 0.85);
      stability += (targetMid - stability) * (1 - Math.exp(-1.6 * dt));
    } else {
      const windExtra = Math.max(0, windHoriz - 3.6) * 0.04;
      const lossRate = (0.34 + rabLoss.instability * 0.35 + windExtra) / Math.sqrt(profile.massInertia);
      stability = clamp(stability - lossRate * dt, 0.04, 1.0);
    }
  } else {
    const missingRabStress = Math.max(0, 1 - rabRatio) * 0.56;
    const shortLineStress = shortLineFactor * 0.36;
    const windStress =
      Math.max(0, windHoriz - 3.6) *
      0.044 *
      (1 - lineRatio * 0.58) *
      (1 - Math.min(0.85, rabRatio * 0.52));
    const tiltStress = clamp((Math.abs(cut.roll) - 0.40) / 0.72, 0, 0.52) * (1 - lineRatio * 0.48);
    const liveExcess = missingRabStress + shortLineStress + windStress + tiltStress - profile.stabilityMargin;
    const liveRate =
      liveExcess > 0.08
        ? clamp(liveExcess * 0.44, 0.04, 0.62)
        : Math.max(0, liveExcess + 0.10) * 0.14;
    const effectiveRate = Math.max(baseInstabRate * 0.45, liveRate) + Math.max(0, windHoriz - 4.4) * 0.014 * (1 - lineRatio * 0.65);
    stability = clamp(stability - (effectiveRate / Math.sqrt(profile.massInertia)) * dt, 0.04, 1.0);
  }
  if (emboloNow > 0.05) {
    // Embolada gradually reduces stability during the fall without snapping instantly
    stability = clamp(stability - emboloNow * 0.16 * dt, 0.12, 1.0);
  }
  cut.voadaStability = stability;
  const unstableFactor = clamp(1 - stability, 0, 1);

  // Moving vs stationary cut:
  // - Moving cut (sideways/downward or actively pulled):
  //   1) ~0.50s embalo following pre-cut momentum
  //   2) ~0.88s forward aerodynamic darts ("disparos") with nose forward & rabiola trailing
  //   3) Lift loss & natural wind-influenced descent (NO immediate spin!)
  // - Stationary cut: zero extra 0.5s impulse or darts; keeps baseline descent behavior.
  const initSpd = cut.cutInitSpeed ?? 0;
  const isMovingCut =
    cut.cutWhileMoving !== undefined
      ? cut.cutWhileMoving
      : initSpd > 2.55 || cut.vy < -0.9;
  const embaloDuration = isMovingCut ? 0.50 * clamp(Math.sqrt(profile.massInertia), 0.88, 1.18) : 0;
  const dartsDuration = isMovingCut ? 0.88 : 0;
  const embaloWeight = isMovingCut
    ? clamp(1 - Math.max(0, cut.cutElapsed - embaloDuration * 0.72) / Math.max(0.14, embaloDuration * 0.35), 0, 1)
    : 0;
  const inDartWindow = isMovingCut && cut.cutElapsed > embaloDuration * 0.78 && cut.cutElapsed <= embaloDuration + dartsDuration;
  const dartFrac = inDartWindow
    ? clamp((cut.cutElapsed - embaloDuration * 0.78) / Math.max(0.2, dartsDuration + embaloDuration * 0.22), 0, 1)
    : 0;
  const dartEnvelope = inDartWindow ? Math.sin(dartFrac * Math.PI) : 0;
  // 2-3 natural aerodynamic forward darts after initial ~0.5s embalo
  const dartPulse = inDartWindow
    ? dartEnvelope * (0.45 + 0.55 * Math.max(0, Math.sin(dartFrac * Math.PI * 2.5)))
    : 0;
  const forwardNoseControl = Math.max(embaloWeight, dartEnvelope * 0.92);

  // Aerodynamic oscillation frequency: calmer with long line + full rabiola, brisker when trimmed short
  const swayFreq =
    (profile.baseSwayFreq *
      (0.58 + 0.72 * shortLineFactor) *
      (0.84 + Math.min(0.45, windHoriz * 0.07)) *
      (1.12 - Math.min(0.24, rabRatio * 0.18))) /
    Math.sqrt(profile.massInertia);
  const oscPhase = (cut.voadaOscPhase ?? cut.swayPhase) + swayFreq * dt;
  cut.voadaOscPhase = oscPhase;

  const decayStart = isMovingCut ? embaloDuration + dartsDuration * 0.72 : 0.15;
  const sqrtMass = Math.sqrt(profile.massInertia);
  const liftDecayT = clamp((cut.cutElapsed - decayStart) / (3.2 * sqrtMass), 0, 1);
  const lateGlideFade = clamp((cut.cutElapsed - (decayStart + 9.0)) / (7.0 * sqrtMass), 0, 1);

  // Kite frame orientation & true relative airflow for angle-of-attack lift & pressure torque
  const faceNormal = rotateLocalToWorld({ x: 0, y: 0, z: 1 }, cut.yaw, cut.pitch, cut.roll);
  const topAxis = rotateLocalToWorld({ x: 0, y: 1, z: 0 }, cut.yaw, cut.pitch, cut.roll);
  const rightAxis = rotateLocalToWorld({ x: 1, y: 0, z: 0 }, cut.yaw, cut.pitch, cut.roll);

  const relVx = wind.x - cut.vx;
  const relVy = wind.y - cut.vy;
  const relVz = wind.z - cut.vz;
  const relSpeed = Math.hypot(relVx, relVy, relVz);
  const relDirX = relSpeed > 0.06 ? relVx / relSpeed : wDirX;
  const relDirY = relSpeed > 0.06 ? relVy / relSpeed : 0;
  const relDirZ = relSpeed > 0.06 ? relVz / relSpeed : wDirZ;

  // Sail angle-of-attack exposure: catching airflow broadside sustains lift briefly; edge-on slips downward
  const faceDotAir = Math.abs(
    faceNormal.x * relDirX + faceNormal.y * relDirY + faceNormal.z * relDirZ,
  );
  const sailCatch = 0.55 + 0.45 * Math.sin(faceDotAir * Math.PI * 0.5);
  const aoaLiftMod = 0.78 + 0.26 * sailCatch;

  // Weight, size, airspeed & progressive glide fade govern how quickly lift falls away
  const sizeWeightFactor = clamp(
    0.94 + (profile.massInertia - 1.0) * 0.20 + Math.max(0, (cut.kiteScale ?? 2.2) - 2.35) * 0.08,
    0.88,
    1.24,
  );
  const curAirflowSpeed = Math.hypot(cut.vx - wind.x * 0.4, cut.vy, cut.vz - wind.z * 0.4);
  const airspeedLiftScale = clamp(0.84 + curAirflowSpeed * 0.032, 0.82, 1.12);
  const stableLift =
    (profile.baseLift / sizeWeightFactor) *
    (0.98 - liftDecayT * 0.28 - lateGlideFade * 0.28 + 0.05 * lineRatio) *
    airspeedLiftScale;
  const effectiveLift = clamp(stableLift * aoaLiftMod - unstableFactor * 0.22 - emboloNow * 0.24, 0.18, 0.86);
  const residualLiftRatio = justKnockedFree
    ? 0.20
    : effectiveLift * (1 - forwardNoseControl * 0.08) + forwardNoseControl * 0.08;
  const gravity = 6.2;

  // Continuous crosswind lateral weave (gentle wide arcs on long line, lively left-right darts on short line)
  const windDriveScale = 0.65 + Math.min(1.15, windHoriz * 0.22);
  const lateralWave =
    Math.sin(oscPhase) +
    0.36 * Math.sin(oscPhase * 1.63 + 0.85) +
    0.18 * Math.cos(oscPhase * 0.57 - 0.4);
  const lateralMag =
    profile.lateralAgility *
    windDriveScale *
    (0.85 + 1.55 * shortLineFactor) *
    (1 - embaloWeight * 0.78) *
    (1 - unstableFactor * 0.28);
  const alongGustWave =
    Math.cos(oscPhase * 0.74 + 0.5) * (0.42 + 0.38 * lineRatio) * windDriveScale * (1 - embaloWeight * 0.75);

  // Asymmetric sail/keel deflection pushes the tumbling kite in wide wind-blown arcs
  const spinDir = cut.voadaSpinDir ?? 1;
  const allowSpiral = !rabLoss.hasInitialTail || rabLoss.allowLooseSpin;
  const spiralStrength =
    allowSpiral && unstableFactor > 0.24 && forwardNoseControl < 0.2
      ? ((unstableFactor - 0.24) / 0.76) * 2.25 * profile.lateralAgility
      : 0;
  const spiralAngle = cut.yaw + spinDir * 1.15;
  const spiralX = Math.sin(spiralAngle) * spiralStrength;
  const spiralZ = Math.cos(spiralAngle) * spiralStrength;

  const emboloSwayX =
    emboloNow > 0.02
      ? Math.sin(oscPhase * 1.12 + emboloPhase) * emboloNow * 1.35 * windDriveScale
      : 0;
  const swayForceX = perpX * (lateralWave * lateralMag + emboloSwayX) + wDirX * alongGustWave + spiralX;
  const swayForceZ = perpZ * (lateralWave * lateralMag + emboloSwayX) + wDirZ * alongGustWave + spiralZ;

  // Pre-cut embalo momentum & post-embalo forward aerodynamic darts ("alguns disparos")
  const curSpeed = Math.hypot(cut.vx, cut.vy, cut.vz);
  let dartX = 0;
  let dartY = 0;
  let dartZ = 0;
  if (isMovingCut && curSpeed > 0.8) {
    const dirX = curSpeed > 0.2 ? cut.vx / curSpeed : (cut.cutInitDirX ?? wDirX);
    const dirY = curSpeed > 0.2 ? cut.vy / curSpeed : (cut.cutInitDirY ?? 0);
    const dirZ = curSpeed > 0.2 ? cut.vz / curSpeed : (cut.cutInitDirZ ?? wDirZ);
    if (embaloWeight > 0.04) {
      const embaloCarry = 1.25 * embaloWeight;
      dartX += dirX * embaloCarry;
      dartY += dirY * embaloCarry * 0.75;
      dartZ += dirZ * embaloCarry;
    }
    if (dartPulse > 0.04) {
      // Forward surge aligned with travel + mild S-curve banking sideways across wind
      const dartAccel = (4.8 + Math.min(3.2, initSpd * 0.28)) * dartPulse;
      const bankSway = Math.sin(dartFrac * Math.PI * 3.0 + cut.swayPhase) * 2.2 * dartEnvelope;
      const rightMoveX = -dirZ;
      const rightMoveZ = dirX;
      dartX += dirX * dartAccel + rightMoveX * bankSway;
      dartY += Math.max(-1.8, dirY * dartAccel * 0.55 - 0.35 * dartFrac);
      dartZ += dirZ * dartAccel + rightMoveZ * bankSway;
    }
  }

  const windCoupling =
    profile.windCoupling *
    (0.86 + 0.18 * lineRatio) *
    (1 - lateGlideFade * 0.26) *
    (1 - embaloWeight * 0.78 - dartEnvelope * 0.25);
  const linDrag =
    ((0.40 + 0.18 * lineRatio + liftDecayT * 0.24 + lateGlideFade * 0.28 + unstableFactor * 0.24) /
      sqrtMass) *
    (1 - embaloWeight * 0.68 - dartEnvelope * 0.34);
  const ax = relVx * windCoupling + swayForceX - cut.vx * linDrag + dartX;
  const az = relVz * windCoupling + swayForceZ - cut.vz * linDrag + dartZ;

  // Natural up/down heave coupled with sail wind-catch pulses
  const heaveAmp =
    (0.42 + 0.68 * lineRatio) *
    (0.55 + Math.min(1.0, windHoriz * 0.18)) *
    (1 - embaloWeight * 0.7) *
    (1 - unstableFactor * 0.45) *
    (1 - lateGlideFade * 0.45);
  const heaveAccel = Math.sin(oscPhase * 0.78 + 0.65) * heaveAmp;

  const sinkDragMag =
    (cut.vy < 0 ? 1.28 - unstableFactor * 0.14 : 1.08) *
    (1 - embaloWeight * 0.72 - dartEnvelope * 0.35);
  const sinkDrag = -cut.vy * sinkDragMag;
  const ay =
    -gravity * (1 - residualLiftRatio) * (1 - embaloWeight * 0.58 - dartEnvelope * 0.24) +
    wind.y * (0.10 + 0.05 * lineRatio) * (1 - embaloWeight * 0.55) * (1 - lateGlideFade * 0.75) +
    heaveAccel +
    sinkDrag +
    dartY;

  cut.vx += ax * dt;
  cut.vy += ay * dt;
  cut.vz += az * dt;

  // Safeguard: unhooked cut kite never stalls frozen in midair after glide momentum fades
  if (cut.cutElapsed > 1.2 && !cut.hookedToPlayer && !cut.hookedToBotId && cut.vy > -0.35 && Math.abs(wind.y) < 0.8) {
    cut.vy = Math.min(cut.vy, cut.vy - 1.25 * dt);
  }

  const maxHorizSpeed =
    (5.6 + 1.4 * shortLineFactor + Math.min(1.8, windHoriz * 0.28)) * (1 - lateGlideFade * 0.24) +
    Math.max(embaloWeight, dartEnvelope * 0.75) * Math.max(0, initSpd - 5.6);
  const horizSpeed = Math.hypot(cut.vx, cut.vz);
  if (horizSpeed > maxHorizSpeed) {
    const s = maxHorizSpeed / horizSpeed;
    cut.vx *= s;
    cut.vz *= s;
  }

  const emboloBuoyancyCap = emboloNow > 0.05 ? Math.max(-1.65, -2.1 + emboloNow * 0.45) : -2.25;
  const maxModelSink = Math.max(
    emboloBuoyancyCap,
    -profile.stallSinkRate - unstableFactor * 0.12 - lateGlideFade * 0.42,
  );
  const minVy = (justKnockedFree ? -3.8 : maxModelSink) - Math.max(embaloWeight, dartEnvelope * 0.55) * 8.0;
  const maxVy = 3.0 + Math.max(embaloWeight, dartEnvelope * 0.55) * 7.0;
  if (cut.vy < minVy) {
    cut.vy = minVy;
  } else if (cut.vy > maxVy) {
    cut.vy = maxVy;
  }

  cut.x += cut.vx * dt;
  cut.y += cut.vy * dt;
  cut.z += cut.vz * dt;

  // Keep cut kite within walkable bounds so it remains recoverable
  if (cut.x < CRUZO_CONSTANTS.playableMinX) {
    cut.x = CRUZO_CONSTANTS.playableMinX;
    cut.vx = Math.abs(cut.vx) * 0.4;
  } else if (cut.x > CRUZO_CONSTANTS.playableMaxX) {
    cut.x = CRUZO_CONSTANTS.playableMaxX;
    cut.vx = -Math.abs(cut.vx) * 0.4;
  }
  if (cut.z < CRUZO_CONSTANTS.playableMinZ) {
    cut.z = CRUZO_CONSTANTS.playableMinZ;
    cut.vz = Math.abs(cut.vz) * 0.4;
  } else if (cut.z > CRUZO_CONSTANTS.playableMaxZ) {
    cut.z = CRUZO_CONSTANTS.playableMaxZ;
    cut.vz = -Math.abs(cut.vz) * 0.4;
  }

  // Real physics-driven 3D rotational dynamics (inertia + wind pressure torque + rabiola damping)
  const rotBlend = 1 - Math.exp(-(4.2 + forwardNoseControl * 5.2) * dt);
  const invInertia = 1 / Math.max(0.65, profile.massInertia);
  let omegaYaw = cut.voadaSpinOmegaYaw ?? 0;
  let omegaRoll = cut.voadaSpinOmegaRoll ?? 0;
  let omegaPitch = cut.voadaSpinOmegaPitch ?? 0;

  if (forwardNoseControl > 0.14 && curSpeed > 1.0) {
    // During embalo (~0.5s) and forward darts ("disparos"):
    // Point bico along movement velocity with rabiola trailing behind; NEVER spin immediately!
    const dirX = cut.vx / curSpeed;
    const dirY = cut.vy / curSpeed;
    const dirZ = cut.vz / curSpeed;
    const targetYaw = Math.atan2(dirX, dirZ);
    const targetPitch = Math.acos(clamp(dirY, -0.96, 0.96));
    const yawDiff = Math.atan2(
      Math.sin(targetYaw - cut.yaw),
      Math.cos(targetYaw - cut.yaw),
    );
    cut.yaw = Math.atan2(
      Math.sin(cut.yaw + yawDiff * rotBlend),
      Math.cos(cut.yaw + yawDiff * rotBlend),
    );
    cut.pitch += (targetPitch - cut.pitch) * rotBlend;
    const targetRoll =
      inDartWindow
        ? Math.sin(dartFrac * Math.PI * 3.0 + cut.swayPhase) * 0.36 * profile.rollAuthority
        : Math.sin(oscPhase * 1.1) * 0.16 * profile.rollAuthority;
    cut.roll += (targetRoll - cut.roll) * rotBlend;
    const rawAlignYawRate = (yawDiff * rotBlend) / Math.max(1e-4, dt);
    const dampedAlignYaw = clamp(rawAlignYawRate * 0.35, -0.95, 0.95);
    omegaYaw += (dampedAlignYaw - omegaYaw) * Math.min(1, 5.5 * dt);
    omegaYaw = clamp(omegaYaw, -0.95, 0.95);
    omegaRoll = clamp((targetRoll - cut.roll) * 1.8, -1.2, 1.2);
    omegaPitch = clamp((targetPitch - cut.pitch) * 1.8, -1.2, 1.2);
    cut.voadaEmboloIntensity = 0;
  } else {
    // Orientation-dependent wind catches: rotation naturally accelerates when wings catch wind side-on
    // and slows/resists when the rabiola trails into the stream or kite briefly passes edge-on
    const edgeExposure = Math.abs(rightAxis.x * relDirX + rightAxis.z * relDirZ);
    const broadExposure = Math.abs(faceNormal.x * relDirX + faceNormal.z * relDirZ);
    const windPressure = clamp(relSpeed / 4.0, 0.25, 2.25);

    // Roll torque: aerodynamic lateral weave + pendulum trailing line & rabiola restoring stiffness
    const swayBank = Math.sin(oscPhase) + 0.36 * Math.sin(oscPhase * 1.63 + 0.85);
    const bankExcite =
      swayBank * profile.rollAuthority * (1.55 + 2.55 * shortLineFactor) * (0.65 + 0.45 * windPressure);
    const unstableRollExcite =
      unstableFactor > 0.28
        ? (allowSpiral
            ? spinDir * ((unstableFactor - 0.28) / 0.72) * (1.85 + 1.45 * edgeExposure) * windPressure
            : 0) +
          Math.sin(oscPhase * 1.45 + cut.yaw * 0.7) * (0.95 + 1.15 * unstableFactor)
        : 0;
    const emboloTiltExcite =
      emboloNow > 0.02
        ? (spinDir * 0.85 + Math.sin(oscPhase * 1.15 + emboloPhase) * 1.25) * emboloNow
        : 0;
    const rollRestore = -Math.sin(cut.roll) * (2.6 + 2.2 * lineRatio + 1.1 * rabRatio) * (1 - emboloNow * 0.48);
    const rollDamp = (2.4 + 1.4 * rabRatio + 0.9 * lineRatio) * invInertia;
    const torqueRoll = (bankExcite + unstableRollExcite + emboloTiltExcite + rollRestore) * invInertia - omegaRoll * rollDamp;

    const maxRollOmega = emboloNow > 0.05 ? 3.2 : 4.8;
    omegaRoll = clamp(omegaRoll + torqueRoll * dt, -maxRollOmega, maxRollOmega);
    cut.roll += omegaRoll * dt;
    if ((!allowSpiral || unstableFactor < 0.46) && emboloNow < 0.25) {
      cut.roll = clamp(cut.roll, -1.12, 1.12);
    }

    // Pitch torque: wind pitching moment + progressive stall nose-drop + tail drag trim
    const targetTrimPitch =
      0.56 +
      liftDecayT * 0.36 +
      unstableFactor * 0.42 +
      emboloNow * 0.38 -
      clamp(cut.vy * 0.14, -0.22, 0.22) +
      Math.cos(oscPhase * 1.15) * (0.12 + 0.08 * lineRatio) +
      Math.sin(oscPhase * 1.18 + cut.yaw * 0.5) * unstableFactor * 0.22 +
      Math.sin(oscPhase * 0.92 + emboloPhase) * emboloNow * 0.28;
    const pitchDiff = targetTrimPitch - cut.pitch;
    const pitchDamp = (2.8 + 1.1 * rabRatio) * invInertia;
    const torquePitch = pitchDiff * (5.2 * invInertia) - omegaPitch * pitchDamp;
    omegaPitch = clamp(omegaPitch + torquePitch * dt, -3.2, 3.2);
    cut.pitch = clamp(cut.pitch + omegaPitch * dt, -0.95, 2.35);

    // Yaw torque: coupled banking turn + wind-vortex spin torque vs rabiola weathercock drag
    const bankTurnMoment =
      -Math.sin(cut.roll) *
      profile.yawTurnCoupling *
      (1.35 + 1.75 * shortLineFactor) *
      (0.85 + 0.35 * windPressure);
    const velHoriz = Math.hypot(cut.vx, cut.vz);
    let velWeathercockTorque = 0;
    if (velHoriz > 0.35) {
      const velYaw = Math.atan2(cut.vx, cut.vz);
      const diff = Math.atan2(Math.sin(velYaw - cut.yaw), Math.cos(velYaw - cut.yaw));
      velWeathercockTorque = diff * (1.25 + 1.35 * rabRatio + 0.65 * lineRatio);
    }
    const tailAlignmentTorque =
      -(topAxis.x * relDirZ - topAxis.z * relDirX) * (0.55 + 1.25 * rabRatio) * windPressure;

    // Spin gate: if initial rabiola length is tracked, NEVER engage full loose spin before ~85% loss!
    const spinDrive = rabLoss.hasInitialTail
      ? rabLoss.allowLooseSpin
        ? clamp(0.62 + (rabLoss.lostFraction - 0.85) * 2.5, 0.62, 1.0)
        : 0
      : clamp((unstableFactor - 0.34) / 0.66, 0, 1);

    const vortexPulse =
      0.58 +
      0.72 * edgeExposure +
      0.30 * broadExposure +
      0.34 * Math.sin(oscPhase * 0.79 + cut.yaw * 1.25) +
      0.18 * Math.cos(oscPhase * 1.41 - cut.roll);
    const windSpinTorque =
      spinDrive > 0.02
        ? spinDir *
          profile.spinRateScale *
          (1.65 + 3.15 * spinDrive) *
          windPressure *
          vortexPulse *
          (1.18 - Math.min(0.42, rabRatio * 0.36))
        : 0;

    const emboloYawWobble =
      emboloNow > 0.02
        ? spinDir * emboloNow * (1.15 + Math.sin(oscPhase * 0.85 + emboloPhase) * 0.72) * windPressure
        : 0;
    const yawDamp =
      (1.18 + rabRatio * 1.48 + lineRatio * 0.72 + (1 - spinDrive) * 1.15 + emboloNow * 0.65) * invInertia;
    const torqueYaw =
      (bankTurnMoment +
        velWeathercockTorque * (1 - spinDrive * 0.82 - emboloNow * 0.5) +
        tailAlignmentTorque * (1 - spinDrive * 0.75 - emboloNow * 0.45) +
        windSpinTorque +
        emboloYawWobble) *
        invInertia -
      omegaYaw * yawDamp;

    // Keep embolada rotation irregular and controlled (no exaggerated spinning or jitter)
    const maxYawOmega = emboloNow > 0.05 ? 3.1 : 5.2;
    omegaYaw = clamp(omegaYaw + torqueYaw * dt, -maxYawOmega, maxYawOmega);
    cut.yaw = Math.atan2(Math.sin(cut.yaw + omegaYaw * dt), Math.cos(cut.yaw + omegaYaw * dt));
  }

  cut.voadaSpinOmegaYaw = omegaYaw;
  cut.voadaSpinOmegaPitch = omegaPitch;
  cut.voadaSpinOmegaRoll = omegaRoll;
  cut.voadaBicoAngVel = omegaYaw * 0.85 + omegaRoll * 0.55;

  const rawGroundY = groundHeightFn(cut.x, cut.z);
  const floorY = rawGroundY + 0.24;

  // Full-world real-geometry obstacle snag detection (wires, poles, trees, palms, roofs, antennas, eaves, walls)
  if (extra?.obstacleIndex) {
    if (!(cut.treeReleaseImmunitySec && cut.treeReleaseImmunitySec > 0) && cut.y > floorY + 0.35) {
      const framePts = computeKiteFrameSamplePoints(
        cut.x,
        cut.y,
        cut.z,
        cut.yaw,
        cut.pitch,
        cut.roll,
        cut.kiteScale ?? 2.2,
      );
      const hit = extra.obstacleIndex.detectKiteSnag({
        x: cut.x,
        y: cut.y,
        z: cut.z,
        yaw: cut.yaw,
        pitch: cut.pitch,
        roll: cut.roll,
        kiteScale: cut.kiteScale ?? 2.2,
        samplePoints: framePts,
        rabiolaPositions: extra.rabiolaPositions ?? null,
        rabiolaNodeCount: extra.rabiolaNodeCount ?? 0,
        trailingPositions: extra.trailingPositions ?? null,
        trailingNodeCount: extra.trailingNodeCount ?? 0,
      });
      if (hit) {
        applyObstacleSnagToCutKite(cut, hit, groundHeightFn);
        return;
      }
    }

    // Even during release immunity, prevent free-falling kites from penetrating solid walls, roofs, or poles
    const solidClear = extra.obstacleIndex.resolvePointSolidClearance(cut.x, cut.y, cut.z, 0.24);
    if (solidClear.collided) {
      const pDx = solidClear.x - cut.x;
      const pDy = solidClear.y - cut.y;
      const pDz = solidClear.z - cut.z;
      const pLen = Math.hypot(pDx, pDy, pDz);
      cut.x = solidClear.x;
      cut.y = Math.max(floorY, solidClear.y);
      cut.z = solidClear.z;
      if (pLen > 1e-4) {
        const nx = pDx / pLen;
        const ny = pDy / pLen;
        const nz = pDz / pLen;
        const vDot = cut.vx * nx + cut.vy * ny + cut.vz * nz;
        if (vDot < 0) {
          cut.vx -= nx * vDot * 1.18;
          cut.vy -= ny * vDot * 1.18;
          cut.vz -= nz * vDot * 1.18;
        }
      }
    }
  } else if (
    trees &&
    trees.length > 0 &&
    !(cut.treeReleaseImmunitySec && cut.treeReleaseImmunitySec > 0) &&
    cut.y > floorY + 1.1 &&
    cut.y <= floorY + 22.0
  ) {
    // Legacy canopy snag fallback when no WorldObstacleSnagIndex is supplied
    queryTreesInBounds(
      trees,
      cut.x - 6,
      cut.x + 6,
      cut.z - 6,
      cut.z + 6,
      _cutTreeQueryScratch,
    );
    for (let i = 0; i < _cutTreeQueryScratch.length; i++) {
      const tree = _cutTreeQueryScratch[i];
      if (Math.abs(tree.x - cut.x) > 5.5 || Math.abs(tree.z - cut.z) > 5.5) {
        continue;
      }
      const canopy = computeTreeCanopySphere(tree, groundHeightFn);
      const distSq =
        (cut.x - canopy.x) * (cut.x - canopy.x) +
        (cut.y - canopy.y) * (cut.y - canopy.y) +
        (cut.z - canopy.z) * (cut.z - canopy.z);
      const catchR = canopy.radius + 0.45;
      if (distSq <= catchR * catchR) {
        cut.y = Math.max(rawGroundY + 1.6, Math.min(canopy.y + canopy.radius * 0.55, cut.y));
        cut.treeSnagged = true;
        cut.obstacleSnagged = true;
        cut.snagKind = 'tree_canopy';
        cut.snagBy = 'body';
        cut.snagObstacleId = tree.id;
        cut.snagPartLabel = 'copa da árvore';
        cut.snaggedTreeId = tree.id;
        cut.snagHeightAboveGround = Math.max(1.5, cut.y - rawGroundY);
        cut.snagLocalYaw = cut.yaw;
        cut.snagUntangleProgress = 0;
        cut.snagResistance =
          0.72 +
          (cut.rabiolaMeters > 0 ? 0.25 : 0) +
          ((cut.trailingLineMeters ?? 0) > 1.5 ? 0.22 : 0);
        cut.snagLineCaughtOnBranch = (cut.trailingLineMeters ?? 0) >= 1.2;
        cut.snagBranchPoint = {
          x: cut.x + (canopy.x - cut.x) * 0.25,
          y: cut.y + 0.12,
          z: cut.z + (canopy.z - cut.z) * 0.25,
        };
        cut.snagAnchor = { x: cut.x, y: cut.y, z: cut.z };
        cut.snagShoveOffset = { x: 0, y: 0, z: 0 };
        cut.snagShoveVel = { x: 0, y: 0, z: 0 };
        cut.vx = 0;
        cut.vy = 0;
        cut.vz = 0;
        cut.hasLanded = false;
        return;
      }
    }
  }

  // If the kite detached from obstacle/canopy while its trailing line is still draped,
  // simulate physical line tension tethering below snagBranchPoint until line clears or hits ground.
  if (!isCutKiteSnagged(cut) && cut.snagLineCaughtOnBranch && cut.snagBranchPoint) {
    const bp = cut.snagBranchPoint;
    const maxTether = Math.max(2.6, Math.min(cut.trailingLineMeters ?? 4.5, 5.8));
    const dx = cut.x - bp.x;
    const dy = cut.y - bp.y;
    const dz = cut.z - bp.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxTether && dist > 1e-4) {
      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;
      cut.x = bp.x + nx * maxTether;
      cut.y = bp.y + ny * maxTether;
      cut.z = bp.z + nz * maxTether;
      const vDot = cut.vx * nx + cut.vy * ny + cut.vz * nz;
      if (vDot > 0) {
        cut.vx -= nx * vDot * 1.15;
        cut.vy -= ny * vDot * 1.15;
        cut.vz -= nz * vDot * 1.15;
      }
    }
  }

  // Tall dense sugarcane decelerates wind-drifted cut kites and guides them down into the stalks
  if (
    cut.x >= CANAVIAL_BOUNDS.minX &&
    cut.x <= CANAVIAL_BOUNDS.maxX &&
    cut.z >= CANAVIAL_BOUNDS.minZ &&
    cut.z <= CANAVIAL_BOUNDS.maxZ
  ) {
    const cane = getCaneVegetationAt(cut.x, cut.z);
    if (cane.inCane && cut.y <= rawGroundY + cane.heightM) {
      const stalkBrake = Math.exp(-(4.2 + cane.density * 2.2) * dt);
      cut.vx *= stalkBrake;
      cut.vz *= stalkBrake;
      if (cut.vy > 0) cut.vy *= Math.exp(-5.0 * dt);
      cut.vy = Math.max(-2.1, cut.vy - 3.6 * dt);
    }
  }

  if (cut.y <= floorY) {
    cut.y = floorY;
    cut.vx = 0;
    cut.vy = 0;
    cut.vz = 0;
    cut.pitch = 1.28;
    cut.roll = Math.sin(cut.swayPhase) * 0.25;
    cut.hasLanded = true;
    cut.isAvoada = false;
    cut.isAparada = false;
    cut.hookedToPlayer = false;
    cut.hookedToBotId = null;
    cut.parentAnchor = null;
    cut.emboloteiraAnchorWorld = null;
  }
}

export function canRecoverCutKite(
  cut: CutKiteEntityState,
  playerPos: Vec3,
): boolean {
  if (cut.collected || isCutKiteSnagged(cut)) return false;
  const dx = cut.x - playerPos.x;
  const dz = cut.z - playerPos.z;
  const horiz = Math.hypot(dx, dz);
  const vert = Math.abs(cut.y - (playerPos.y + 1.0));
  return (
    horiz <= CRUZO_CONSTANTS.pickupRadiusHoriz &&
    vert <= CRUZO_CONSTANTS.pickupRadiusVert
  );
}

export interface CutKiteBambooPokeResult {
  hit: boolean;
  freedKite: CutKiteEntityState | null;
  tooHighNeededMeters: number | null;
  nearestDistanceM: number | null;
}

/**
 * Checks whether an upward Bamboo pole poke aimed from the player reaches a
 * real snagged CutKiteEntityState, releasing it to fall cleanly to the ground.
 */
export function attemptBambooFreeCutKite(
  cutKites: CutKiteEntityState[],
  originX: number,
  originY: number,
  originZ: number,
  aimDirX: number,
  aimDirY: number,
  aimDirZ: number,
  reachMeters: number,
): CutKiteBambooPokeResult {
  const dirLen = Math.hypot(aimDirX, aimDirY, aimDirZ) || 1;
  const dx = aimDirX / dirLen;
  const dy = aimDirY / dirLen;
  const dz = aimDirZ / dirLen;

  let bestInReach: CutKiteEntityState | null = null;
  let bestInReachDist = Infinity;
  let bestOutOfReach: CutKiteEntityState | null = null;
  let bestOutOfReachDist = Infinity;

  for (let i = 0; i < cutKites.length; i++) {
    const k = cutKites[i];
    if (k.collected || !isCutKiteSnagged(k)) continue;
    const vx = k.x - originX;
    const vy = k.y - originY;
    const vz = k.z - originZ;
    const dist = Math.hypot(vx, vy, vz);
    if (dist > 18.0 || dist < 0.2) continue;

    const dot = (vx / dist) * dx + (vy / dist) * dy + (vz / dist) * dz;
    if (dot < 0.76) continue;

    if (dist <= reachMeters) {
      if (dist < bestInReachDist) {
        bestInReachDist = dist;
        bestInReach = k;
      }
    } else if (dist < bestOutOfReachDist) {
      bestOutOfReachDist = dist;
      bestOutOfReach = k;
    }
  }

  if (bestInReach) {
    releaseCutKiteObstacleSnag(
      bestInReach,
      { x: dx * 1.45, y: -2.4, z: dz * 1.45 },
      3.2,
    );
    return {
      hit: true,
      freedKite: bestInReach,
      tooHighNeededMeters: null,
      nearestDistanceM: bestInReachDist,
    };
  }

  if (bestOutOfReach) {
    return {
      hit: false,
      freedKite: null,
      tooHighNeededMeters: bestOutOfReachDist,
      nearestDistanceM: bestOutOfReachDist,
    };
  }

  return {
    hit: false,
    freedKite: null,
    tooHighNeededMeters: null,
    nearestDistanceM: null,
  };
}

export interface CutKiteLineDragResult {
  pulled: boolean;
  blockedBySnag: boolean;
  arrived: boolean;
  message: string | null;
}

/**
 * Handles pulling a severed kite's trailing line ([T]):
 * - If obstacle-snagged, line locks taut and requires reaching/freeing with Bamboo or Marimba.
 * - If only the trailing line is caught on a branch after the kite dropped, pulling slides it free!
 * - If landed or gliding freely, drags the kite toward the player for [E] collection.
 */
export function stepCutKiteLineDrag(
  cut: CutKiteEntityState,
  playerX: number,
  playerZ: number,
  groundHeightFn: (x: number, z: number) => number,
  dt: number,
  obstacleIndex?: WorldObstacleSnagIndex | null,
): CutKiteLineDragResult {
  if (cut.collected) {
    return { pulled: false, blockedBySnag: false, arrived: false, message: null };
  }
  if (isCutKiteSnagged(cut)) {
    const h = cut.snagHeightAboveGround ?? 4.0;
    const where = cut.snagPartLabel ?? 'nos galhos';
    return {
      pulled: false,
      blockedBySnag: true,
      arrived: false,
      message: `Linha presa em ${where} (~${h.toFixed(1)}m)! Use o Bambu [F] ou Marimba [H].`,
    };
  }
  if (cut.snagLineCaughtOnBranch) {
    cut.snagLineCaughtOnBranch = false;
    cut.snagBranchPoint = null;
    cut.hasLanded = false;
    cut.vy = Math.min(cut.vy, -1.8);
  }

  const dx = playerX - cut.x;
  const dz = playerZ - cut.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= 2.3) {
    return {
      pulled: true,
      blockedBySnag: false,
      arrived: true,
      message: `${cut.kiteName} puxada! Aperte [E] para pegar.`,
    };
  }

  const inCane =
    cut.x >= CANAVIAL_BOUNDS.minX &&
    cut.x <= CANAVIAL_BOUNDS.maxX &&
    cut.z >= CANAVIAL_BOUNDS.minZ &&
    cut.z <= CANAVIAL_BOUNDS.maxZ &&
    getCaneVegetationAt(cut.x, cut.z).inCane;

  const pullSpeed = Math.min(7.8, 3.8 + dist * 0.25) * (inCane ? 0.68 : 1.0);
  const step = Math.min(dist - 1.8, pullSpeed * Math.max(0.01, dt));
  cut.x += (dx / dist) * step;
  cut.z += (dz / dist) * step;
  if (cut.hasLanded) {
    cut.y = groundHeightFn(cut.x, cut.z) + 0.24;
  } else {
    cut.vy = Math.min(cut.vy, -0.6);
  }
  if (obstacleIndex) {
    const cleared = obstacleIndex.resolvePointSolidClearance(cut.x, cut.y, cut.z, 0.24);
    if (cleared.collided) {
      cut.x = cleared.x;
      cut.y = Math.max(groundHeightFn(cleared.x, cleared.z) + 0.24, cleared.y);
      cut.z = cleared.z;
    }
  }
  cut.yaw = Math.atan2(dx, dz);

  return {
    pulled: true,
    blockedBySnag: false,
    arrived: dist - step <= 2.5,
    message: inCane
      ? `Puxando ${cut.kiteName} por entre a cana (${Math.max(1, Math.round(dist))}m)...`
      : `Puxando ${cut.kiteName} pela linha (${Math.max(1, Math.round(dist))}m)...`,
  };
}

// === RABIOLA SNAG, DRAG & APARO PHYSICS ===

export const RABIOLA_SNAG_CONSTANTS = {
  engageDistanceM: 0.72, // Real 3D segment crossing distance (rejects >=0.9m near-misses & eliminates giant halos)
  breakDistanceM: 2.15, // Distance beyond which unhooked/live bot rabiola slips off
  minSnagBeforeCutSec: 0.85, // Physical tangle/wrap must stabilize before cutting can complete
  autoReleaseSec: 4.8, // Auto-release timeout for live bot rabiola drag
  voadaAparoReleaseSec: 6.5, // Idle slack timeout for cut kite hooked to line (never releases while reeling)
  rabiolaBotDurabilityMult: 0.42, // Easier bot line cut while bot's rabiola is snagged
  reSnagCooldownSec: 1.4, // Prevents instant re-hook immediately after auto-release
  minLineParamU: 0.06,
  maxLineParamU: 0.91,
  minOwnerRabParamU: 0.14, // Skip root of owner's rabiola tucked behind owner's own kite frame
  minRabiolaParamU: 0.008,
  maxRabiolaParamU: 0.99,
};

export type RabiolaSnagMode = 'bot_flying' | 'cut_voada';
export type RabiolaContactPhase =
  | 'sliding'
  | 'caught_fitinha'
  | 'caught_volta'
  | 'caught_two_points';

export interface RabiolaSnagState {
  active: boolean;
  mode: RabiolaSnagMode | null;
  targetId: string | null; // botId for 'bot_flying', cutId for 'cut_voada'
  targetName: string | null;
  targetLineId?: string;
  attachMode: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line';
  ownerAttachPoint?: 'line' | 'rabiola';
  localAttachOffset: Vec3;
  sLine: number;
  sRabiola: number;
  contactPoint: Vec3;
  hookNormalLine: Vec3;
  hookNormalRabiola: Vec3;
  elapsedSec: number;
  idleSlackSec: number;
  initialDistanceM: number;
  aparoProgress: number; // 0..1 proximity/reeling progress toward player
  slicePullStress: number; // 0..1 accumulated tension/cut force from strong pull to slice free
  botCutDamage: number; // 0..1 abrasion when directly hooking/cutting a flying kite body
  picotadaFriction: number; // 0..1 accumulated friction on caught rabiola fitinha/spine
  caughtLoopParam: number | null;
  relativeSlideSpeed: number;
  hookTension: number;
  hasPrevContact: boolean;
  prevContactPoint: Vec3;
  hasPrevLineKnot: boolean;
  prevLineKnot: Vec3;
  lineKnotVel: Vec3;
  cooldownTimer: number;
  lastReleasedTargetId: string | null;
  lastMatchDist?: number;
  // Etapa 9: rabiola sliding -> fitinha/volta/two-point catch
  contactPhase?: RabiolaContactPhase;
  hasSecondaryPin?: boolean;
  sLine2?: number;
  sRabiola2?: number;
  contactPoint2?: Vec3;
  hookNormalLine2?: Vec3;
  hookNormalRabiola2?: Vec3;
  // Emboloteira accumulated when player spins/pulls an aparada kite
  emboloteiraTurns?: number;
  emboloteiraFactor?: number;
  hasPrevPlayerAngles?: boolean;
  prevPlayerBicoAngle?: number;
  prevPlayerYaw?: number;
}

export function createInitialRabiolaSnagState(): RabiolaSnagState {
  return {
    active: false,
    mode: null,
    targetId: null,
    targetName: null,
    targetLineId: 'linha-comum',
    attachMode: 'rabiola',
    ownerAttachPoint: 'line',
    localAttachOffset: { ...KITE_TAIL_LOCAL_OFFSET },
    sLine: 0.5,
    sRabiola: 0.5,
    contactPoint: { x: 0, y: 0, z: 0 },
    hookNormalLine: { x: 0, y: 1, z: 0 },
    hookNormalRabiola: { x: 0, y: -1, z: 0 },
    elapsedSec: 0,
    idleSlackSec: 0,
    initialDistanceM: 12,
    aparoProgress: 0,
    slicePullStress: 0,
    botCutDamage: 0,
    picotadaFriction: 0,
    caughtLoopParam: null,
    relativeSlideSpeed: 0,
    hookTension: 0.25,
    hasPrevContact: false,
    prevContactPoint: { x: 0, y: 0, z: 0 },
    hasPrevLineKnot: false,
    prevLineKnot: { x: 0, y: 0, z: 0 },
    lineKnotVel: { x: 0, y: 0, z: 0 },
    cooldownTimer: 0,
    lastReleasedTargetId: null,
    lastMatchDist: 0,
    contactPhase: 'sliding',
    hasSecondaryPin: false,
    sLine2: 0.5,
    sRabiola2: 0.5,
    contactPoint2: { x: 0, y: 0, z: 0 },
    hookNormalLine2: { x: 0, y: 1, z: 0 },
    hookNormalRabiola2: { x: 0, y: -1, z: 0 },
  };
}

export function resetRabiolaSnagState(state: RabiolaSnagState): void {
  state.active = false;
  state.mode = null;
  state.targetId = null;
  state.targetName = null;
  state.targetLineId = 'linha-comum';
  state.attachMode = 'rabiola';
  state.ownerAttachPoint = 'line';
  state.localAttachOffset = { ...KITE_TAIL_LOCAL_OFFSET };
  state.elapsedSec = 0;
  state.idleSlackSec = 0;
  state.initialDistanceM = 12;
  state.aparoProgress = 0;
  state.slicePullStress = 0;
  state.botCutDamage = 0;
  state.picotadaFriction = 0;
  state.caughtLoopParam = null;
  state.relativeSlideSpeed = 0;
  state.hookTension = 0.25;
  state.hasPrevContact = false;
  state.hasPrevLineKnot = false;
  state.lineKnotVel = { x: 0, y: 0, z: 0 };
  state.lastMatchDist = 0;
  state.contactPhase = 'sliding';
  state.hasSecondaryPin = false;
  state.sLine2 = 0.5;
  state.sRabiola2 = 0.5;
  state.emboloteiraTurns = 0;
  state.emboloteiraFactor = 0;
  state.hasPrevPlayerAngles = false;
  state.prevPlayerBicoAngle = 0;
  state.prevPlayerYaw = 0;
}

export type RabiolaSnagCandidate =
  | {
      mode: 'bot_flying';
      targetId: string; // botId
      targetName: string;
      botLineId: string;
      botKite: KitePhysicsState;
      rabiolaPositions: Float32Array;
      prevRabiolaPositions?: Float32Array;
      rabiolaAnchorUs?: number[];
      rabiolaCount: number;
      modelId?: KiteModelId;
      kiteScale?: number;
      cabrestoAnchors?: CabrestoGeometry | null;
    }
  | {
      mode: 'cut_voada';
      targetId: string; // cutId
      targetName: string;
      cutKite: CutKiteEntityState;
      rabiolaPositions: Float32Array;
      prevRabiolaPositions?: Float32Array;
      rabiolaAnchorUs?: number[];
      rabiolaCount: number;
      trailingLinePositions?: Float32Array;
      prevTrailingLinePositions?: Float32Array;
      trailingLineCount?: number;
      cabrestoAnchors?: CabrestoGeometry | null;
    };

export interface CutVoadaSliceEvent {
  cutId: string;
  attachMode: 'rabiola' | 'trailing_line' | 'kite_body' | 'cabresto';
  cutParamU: number;
  shearDir: Vec3;
  contactPoint: Vec3;
}

export interface RabiolaSnagResult {
  active: boolean;
  mode: RabiolaSnagMode | null;
  targetId: string | null;
  targetName: string | null;
  playerPin: LineCruzoPin | null;
  rabiolaPin: RabiolaSnagPin | null;
  playerPins?: LineCruzoPin[];
  rabiolaPins?: RabiolaSnagPin[];
  contactPhase?: RabiolaContactPhase;
  aparoProgress: number;
  sliceProgress?: number;
  remainingSec: number;
  aparoCapturedCutId: string | null;
  slicedFreeCutId?: string | null;
  cutVoadaSliceEvent?: CutVoadaSliceEvent | null;
  snagBotCutId: string | null;
  snagBotCutParam?: number | null;
  rabiolaPicotadaTargetId?: string | null;
  rabiolaPicotadaParamU?: number | null;
  rabiolaPicotadaPoint?: Vec3 | null;
  rabiolaPicotadaShearDir?: Vec3 | null;
  justReleased: boolean;
  durabilityOverrideBotId: string | null;
  durabilityOverrideMult: number;
}

export function findLineToRabiolaCrossing(
  playerLinePos: Float32Array,
  playerStartNode: number,
  playerNodeCount: number,
  rabiolaPositions: Float32Array,
  rabiolaCount: number,
  maxDistThreshold?: number,
  playerPrevLinePos?: Float32Array,
  prevRabiolaPos?: Float32Array,
): ClosestLineMatch | null {
  return findSweptPolylineCrossing(
    playerLinePos,
    playerPrevLinePos,
    playerStartNode,
    playerNodeCount,
    rabiolaPositions,
    prevRabiolaPos,
    0,
    rabiolaCount,
    RABIOLA_SNAG_CONSTANTS.minLineParamU,
    RABIOLA_SNAG_CONSTANTS.maxLineParamU,
    RABIOLA_SNAG_CONSTANTS.minRabiolaParamU,
    RABIOLA_SNAG_CONSTANTS.maxRabiolaParamU,
    maxDistThreshold,
  );
}

/**
 * Evaluates and solves physical interaction between the player's flying line
 * and bot/voada rabiolas:
 *  - 'cut_voada': hooks into trailing rabiola, physically tows the cut kite, and completes aparo.
 *  - 'bot_flying': hooks into live bot rabiola, drags the bot kite against wind & tension,
 *    and lowers bot durability temporarily so cutting is easier.
 *  - Auto-releases cleanly after a short duration so rabiolas never remain stuck.
 */
export function samplePolylineAtParam(
  pos: Float32Array,
  startNode: number,
  nodeCount: number,
  paramU: number,
): { point: Vec3; tangent: Vec3 } {
  const span = Math.max(1, nodeCount - 1 - startNode);
  const clampedU = clamp(paramU, 0, 1);
  const fIdx = startNode + clampedU * span;
  const i0 = clamp(Math.floor(fIdx), startNode, Math.max(startNode, nodeCount - 2));
  const i1 = Math.min(nodeCount - 1, i0 + 1);
  const alpha = clamp(fIdx - i0, 0, 1);

  const p0 = i0 * 3;
  const p1 = i1 * 3;
  const x = pos[p0] + (pos[p1] - pos[p0]) * alpha;
  const y = pos[p0 + 1] + (pos[p1 + 1] - pos[p0 + 1]) * alpha;
  const z = pos[p0 + 2] + (pos[p1 + 2] - pos[p0 + 2]) * alpha;

  const dx = pos[p1] - pos[p0];
  const dy = pos[p1 + 1] - pos[p0 + 1];
  const dz = pos[p1 + 2] - pos[p0 + 2];
  const len = Math.hypot(dx, dy, dz) || 1;
  return {
    point: { x, y, z },
    tangent: { x: dx / len, y: dy / len, z: dz / len },
  };
}

/**
 * Transfers an active live-bot rabiola snag seamlessly onto the newly severed
 * CutKiteEntityState so the cut kite remains physically hooked & coiled on the
 * player's line until reeled in with the carretilha.
 */
export function transferSnagToCutKite(
  snag: RabiolaSnagState,
  cut: CutKiteEntityState,
  playerPos?: Vec3,
  attachModeOverride?: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line',
  sLineOverride?: number,
  sRabiolaOverride?: number,
): void {
  snag.active = true;
  snag.mode = 'cut_voada';
  snag.targetId = cut.cutId;
  snag.targetName = cut.kiteName;
  snag.targetLineId = cut.lineId ?? 'linha-comum';
  if (attachModeOverride) {
    const modelSupportsRab = kiteHasRabiola(cut.modelId) && cut.rabiolaMeters > 0.45;
    if (attachModeOverride === 'cabresto') {
      // Cabresto é proibido para aparo em todas as pipas
      snag.attachMode = 'kite_body';
      snag.localAttachOffset = { x: 0, y: 0.08, z: 0 };
    } else if (attachModeOverride === 'rabiola' && !modelSupportsRab) {
      snag.attachMode = 'kite_body';
      snag.localAttachOffset = { x: 0, y: 0.08, z: 0 };
    } else {
      snag.attachMode = attachModeOverride;
      if (attachModeOverride === 'trailing_line') {
        snag.localAttachOffset = { x: 0, y: 0.06, z: 0.06 };
      }
    }
  }
  if (sLineOverride !== undefined) snag.sLine = clamp(sLineOverride, 0.06, 0.91);
  if (sRabiolaOverride !== undefined) snag.sRabiola = clamp(sRabiolaOverride, 0.04, 0.98);
  snag.elapsedSec = 0;
  snag.idleSlackSec = 0;
  snag.slicePullStress = 0;
  snag.botCutDamage = 0;
  snag.aparoProgress = 0;
  snag.hasPrevLineKnot = false;
  snag.lineKnotVel = { x: 0, y: 0, z: 0 };
  const refX = playerPos ? playerPos.x : snag.contactPoint.x;
  const refY = playerPos ? playerPos.y + 1.0 : snag.contactPoint.y;
  const refZ = playerPos ? playerPos.z : snag.contactPoint.z;
  snag.initialDistanceM = Math.max(
    4.0,
    Math.hypot(cut.x - refX, cut.y - refY, cut.z - refZ),
  );
  cut.hookedToPlayer = true;
  cut.hookedToBotId = null;
  cut.isAparada = true;
  cut.isAvoada = false;
  cut.hasLanded = false;
  cut.attachMode = snag.attachMode;
  cut.localAttachOffset = { ...snag.localAttachOffset };
}

export interface StepRabiolaSnagOptions {
  playerPos?: Vec3;
  playerReelingIn?: boolean;
  wind?: Vec3;
  cruzoExclusions?: ReadonlyMap<string, LineContactExclusion>;
  playerPrevPositions?: Float32Array;
  /** Optional owner's rabiola spine so falling bot kites can also catch & hang from YOUR rabiola. */
  ownerRabiolaPositions?: Float32Array;
  ownerPrevRabiolaPositions?: Float32Array;
  ownerRabiolaCount?: number;
  /** Optional terrain height callback so hooked kites never clip below ground. */
  groundHeightFn?: (x: number, z: number) => number;
}

function findNearestFitinhaAnchorU(
  paramU: number,
  anchorUs?: readonly number[],
): number | null {
  if (!anchorUs || anchorUs.length === 0) return null;
  let bestU: number | null = null;
  let bestDiff = 0.085;
  for (let i = 0; i < anchorUs.length; i++) {
    const diff = Math.abs(anchorUs[i] - paramU);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestU = anchorUs[i];
    }
  }
  return bestU;
}

/**
 * Evaluates and solves physical interaction between the player's flying line
 * and bot/voada rabiolas:
 *  - Touching a bot rabiola first hooks and tangles ("embola") without instant cut.
 *  - 'bot_flying': drags the bot kite against wind & tension; cutting requires
 *    established entanglement (>= minSnagBeforeCutSec) + active pull/contest.
 *  - 'cut_voada': stays physically hooked to the player's line via its rabiola;
 *    reeling in with the carretilha progressively brings it closer along the line
 *    corridor and collects automatically once within reach of the player.
 */
export function stepRabiolaSnagSystem(
  snag: RabiolaSnagState,
  _cruzo: CruzoContactState,
  playerKite: KitePhysicsState,
  playerLinePos: Float32Array,
  playerStartNode: number,
  playerNodeCount: number,
  _playerLineId: string,
  candidates: readonly RabiolaSnagCandidate[],
  rawDt: number,
  options?: StepRabiolaSnagOptions,
): RabiolaSnagResult {
  const dt = Math.min(Math.max(rawDt, 0), 0.033);
  if (snag.cooldownTimer > 0) {
    snag.cooldownTimer = Math.max(0, snag.cooldownTimer - dt);
    if (snag.cooldownTimer === 0) {
      snag.lastReleasedTargetId = null;
    }
  }

  const inactiveResult = (justReleased = false): RabiolaSnagResult => ({
    active: false,
    mode: null,
    targetId: null,
    targetName: null,
    playerPin: null,
    rabiolaPin: null,
    aparoProgress: 0,
    sliceProgress: 0,
    remainingSec: 0,
    aparoCapturedCutId: null,
    slicedFreeCutId: null,
    snagBotCutId: null,
    justReleased,
    durabilityOverrideBotId: null,
    durabilityOverrideMult: 1.0,
  });

  if (playerKite.mode !== 'flying' || dt <= 0) {
    resetRabiolaSnagState(snag);
    return inactiveResult(false);
  }

  const pHandIdx = Math.max(0, playerStartNode) * 3;
  const playerAnchorX = playerLinePos[pHandIdx] ?? playerKite.x;
  const playerAnchorY = playerLinePos[pHandIdx + 1] ?? 1.3;
  const playerAnchorZ = playerLinePos[pHandIdx + 2] ?? playerKite.z;
  const effectivePlayerPos: Vec3 = options?.playerPos ?? {
    x: playerAnchorX,
    y: Math.max(0, playerAnchorY - 1.3),
    z: playerAnchorZ,
  };
  const playerReelingIn = Boolean(options?.playerReelingIn || playerKite.reelVelocity > 0.08);

  const effectiveWind: Vec3 = options?.wind ?? { x: 1.4, y: 0.2, z: 2.6 };

  let matched: RabiolaSnagCandidate | null = null;
  let matchInfo: ClosestLineMatch | null = null;
  let matchedAttachMode: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line' = snag.attachMode;
  let matchedOwnerAttachPoint: 'line' | 'rabiola' = snag.ownerAttachPoint ?? 'line';
  let matchedLocalOffset: Vec3 = { ...snag.localAttachOffset };
  const ownerRabCount = options?.ownerRabiolaCount ?? 0;
  const ownerRabPos = options?.ownerRabiolaPositions;
  const hasOwnerRab = Boolean(ownerRabPos && ownerRabCount >= 4);

  if (snag.active && snag.targetId) {
    const current = candidates.find(
      (c) =>
        c.targetId === snag.targetId &&
        c.mode === snag.mode &&
        (c.mode === 'bot_flying'
          ? c.botKite.mode === 'flying'
          : !c.cutKite.collected),
    );
    if (current) {
      if (current.mode === 'cut_voada') {
        const cutValidForMode =
          snag.attachMode !== 'cabresto' &&
          (snag.attachMode !== 'rabiola' || kiteHasRabiola(current.cutKite.modelId));
        if (!cutValidForMode) {
          current.cutKite.hookedToPlayer = false;
          current.cutKite.isAparada = false;
          current.cutKite.isAvoada = !current.cutKite.hasLanded;
          current.cutKite.hookPivotPoint = null;
          current.cutKite.hookLineTangent = null;
          current.cutKite.hookSlideSpeed = 0;
          current.cutKite.parentAnchor = null;
          matched = null;
        } else {
        matched = current;
        matchedAttachMode = snag.attachMode;
        matchedLocalOffset = { ...snag.localAttachOffset };
        const lineSample =
          snag.ownerAttachPoint === 'rabiola' && hasOwnerRab
            ? samplePolylineAtParam(ownerRabPos!, 0, ownerRabCount, snag.sLine)
            : samplePolylineAtParam(
                playerLinePos,
                playerStartNode,
                playerNodeCount,
                snag.sLine,
              );
        const attachPt = getHookedKiteAttachWorld(
          current.cutKite,
          current.cutKite.yaw,
          current.cutKite.pitch,
          current.cutKite.roll,
          snag.attachMode,
          snag.localAttachOffset,
        );
        if (snag.attachMode === 'rabiola' && current.rabiolaCount >= 4) {
          const rabSample = samplePolylineAtParam(
            current.rabiolaPositions,
            0,
            current.rabiolaCount,
            snag.sRabiola,
          );
          matchInfo = {
            dist: Math.hypot(
              lineSample.point.x - rabSample.point.x,
              lineSample.point.y - rabSample.point.y,
              lineSample.point.z - rabSample.point.z,
            ),
            paramA: snag.sLine,
            paramB: snag.sRabiola,
            ptA: lineSample.point,
            ptB: rabSample.point,
            dirA: lineSample.tangent,
            dirB: rabSample.tangent,
          };
        } else if (
          snag.attachMode === 'trailing_line' &&
          current.trailingLinePositions &&
          (current.trailingLineCount ?? 0) >= 2
        ) {
          const trailSample = samplePolylineAtParam(
            current.trailingLinePositions,
            0,
            current.trailingLineCount!,
            snag.sRabiola,
          );
          matchInfo = {
            dist: Math.hypot(
              lineSample.point.x - trailSample.point.x,
              lineSample.point.y - trailSample.point.y,
              lineSample.point.z - trailSample.point.z,
            ),
            paramA: snag.sLine,
            paramB: snag.sRabiola,
            ptA: lineSample.point,
            ptB: trailSample.point,
            dirA: lineSample.tangent,
            dirB: trailSample.tangent,
          };
        } else {
          matchInfo = {
            dist: Math.hypot(
              lineSample.point.x - attachPt.x,
              lineSample.point.y - attachPt.y,
              lineSample.point.z - attachPt.z,
            ),
            paramA: snag.sLine,
            paramB: 0,
            ptA: lineSample.point,
            ptB: attachPt,
            dirA: lineSample.tangent,
            dirB: { x: 0, y: 1, z: 0 },
          };
        }
        }
      } else if (snag.attachMode === 'rabiola' && current.rabiolaCount >= 4 && (!current.modelId || kiteHasRabiola(current.modelId))) {
        const m = findLineToRabiolaCrossing(
          playerLinePos,
          playerStartNode,
          playerNodeCount,
          current.rabiolaPositions,
          current.rabiolaCount,
          RABIOLA_SNAG_CONSTANTS.breakDistanceM,
          options?.playerPrevPositions,
          current.prevRabiolaPositions,
        );
        if (m && m.dist <= RABIOLA_SNAG_CONSTANTS.breakDistanceM) {
          matched = current;
          matchInfo = m;
        }
      } else if (snag.attachMode === 'cabresto') {
        // Aparo pelo cabresto é proibido para todas as pipas
        matched = null;
      } else if (snag.attachMode === 'kite_body') {
        const kState = current.botKite;
        const mBody = findLineToKiteBodyCrossing(
          playerLinePos,
          playerStartNode,
          playerNodeCount,
          kState,
          kState.yaw,
          kState.pitch,
          kState.roll,
          RABIOLA_SNAG_CONSTANTS.breakDistanceM,
        );
        if (mBody && mBody.dist <= RABIOLA_SNAG_CONSTANTS.breakDistanceM) {
          matched = current;
          matchInfo = mBody;
        }
      }
    }
    if (!matched) {
      if (snag.mode === 'cut_voada' && current && current.mode === 'cut_voada') {
        current.cutKite.hookedToPlayer = false;
        current.cutKite.isAparada = false;
        current.cutKite.isAvoada = !current.cutKite.hasLanded;
        current.cutKite.hookPivotPoint = null;
        current.cutKite.hookLineTangent = null;
        current.cutKite.hookSlideSpeed = 0;
        current.cutKite.parentAnchor = null;
      }
      snag.lastReleasedTargetId = snag.targetId;
      snag.cooldownTimer = RABIOLA_SNAG_CONSTANTS.reSnagCooldownSec;
      resetRabiolaSnagState(snag);
      return inactiveResult(true);
    }
  }

  if (!matched) {
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      if (snag.cooldownTimer > 0 && snag.lastReleasedTargetId === cand.targetId) {
        continue;
      }
      if (cand.mode === 'bot_flying' && cand.botKite.mode !== 'flying') continue;
      if (
        cand.mode === 'cut_voada' &&
        (cand.cutKite.collected || cand.cutKite.hasLanded)
      ) {
        continue;
      }

      const candModelId: KiteModelId | undefined =
        cand.mode === 'cut_voada' ? cand.cutKite.modelId : cand.modelId;
      const candSupportsRabiola = candModelId ? kiteHasRabiola(candModelId) : true;

      const mRab =
        candSupportsRabiola && cand.rabiolaCount >= 4
          ? findLineToRabiolaCrossing(
              playerLinePos,
              playerStartNode,
              playerNodeCount,
              cand.rabiolaPositions,
              cand.rabiolaCount,
              RABIOLA_SNAG_CONSTANTS.engageDistanceM,
              options?.playerPrevPositions,
              cand.prevRabiolaPositions,
            )
          : null;

      const kObj = cand.mode === 'cut_voada' ? cand.cutKite : cand.botKite;
      const bodyMaxDist = 0.64;
      // NENHUMA pipa pode ser aparada pelo cabresto.
      // Raia e Veloster são aparados EXCLUSIVAMENTE pela linha (trailing_line ou contato físico real no corpo/vareta).
      // Exclui os últimos 9% próximos à armação do dono (maxLineParamU = 0.91) para nunca grudar na pipa do jogador.
      const mBody = findLineToKiteBodyCrossing(
        playerLinePos,
        playerStartNode,
        playerNodeCount,
        kObj,
        kObj.yaw,
        kObj.pitch,
        kObj.roll,
        bodyMaxDist,
        RABIOLA_SNAG_CONSTANTS.minLineParamU,
        RABIOLA_SNAG_CONSTANTS.maxLineParamU,
      );

      // Aparo mútuo pela rabiola do dono:
      // SOMENTE permitido para modelos que realmente possuem rabiola (nunca Raia / Veloster, nunca cabresto).
      // Ignora os primeiros 14% da rabiola colados atrás da pipa dona (evita soldar na lateral/armação da pipa).
      const ownerRabMinU = RABIOLA_SNAG_CONSTANTS.minOwnerRabParamU;
      const mOwnerRab =
        cand.mode === 'cut_voada' && hasOwnerRab && candSupportsRabiola
          ? (cand.rabiolaCount >= 4
              ? (() => {
                  const cr = findSweptPolylineCrossing(
                    ownerRabPos!,
                    options?.ownerPrevRabiolaPositions,
                    0,
                    ownerRabCount,
                    cand.rabiolaPositions,
                    cand.prevRabiolaPositions,
                    0,
                    cand.rabiolaCount,
                    ownerRabMinU,
                    0.98,
                    RABIOLA_SNAG_CONSTANTS.minRabiolaParamU,
                    RABIOLA_SNAG_CONSTANTS.maxRabiolaParamU,
                    RABIOLA_SNAG_CONSTANTS.engageDistanceM,
                  );
                  return cr
                    ? { ...cr, localAttachOffset: { ...KITE_TAIL_LOCAL_OFFSET }, mode: 'rabiola' as const }
                    : null;
                })()
              : null) ??
            (cand.trailingLinePositions &&
            (cand.trailingLineCount ?? 0) >= 2 &&
            (cand.cutKite.trailingLineMeters ?? 0) >= 0.45
              ? (() => {
                  const tr = findSweptPolylineCrossing(
                    ownerRabPos!,
                    options?.ownerPrevRabiolaPositions,
                    0,
                    ownerRabCount,
                    cand.trailingLinePositions!,
                    cand.prevTrailingLinePositions,
                    0,
                    cand.trailingLineCount!,
                    ownerRabMinU,
                    0.98,
                    0.03,
                    0.985,
                    RABIOLA_SNAG_CONSTANTS.engageDistanceM,
                  );
                  return tr
                    ? { ...tr, localAttachOffset: { x: 0, y: 0.06, z: 0.06 }, mode: 'trailing_line' as const }
                    : null;
                })()
              : null) ??
            (() => {
              const kb = findLineToKiteBodyCrossing(
                ownerRabPos!,
                0,
                ownerRabCount,
                kObj,
                kObj.yaw,
                kObj.pitch,
                kObj.roll,
                0.48,
                ownerRabMinU,
                0.98,
              );
              return kb ? { ...kb, mode: 'kite_body' as const } : null;
            })()
          : null;

      const mTrail =
        cand.mode === 'cut_voada' &&
        cand.trailingLinePositions &&
        (cand.trailingLineCount ?? 0) >= 2 &&
        (cand.cutKite.trailingLineMeters ?? 0) >= 0.45
          ? findSweptPolylineCrossing(
              playerLinePos,
              options?.playerPrevPositions,
              playerStartNode,
              playerNodeCount,
              cand.trailingLinePositions,
              cand.prevTrailingLinePositions,
              0,
              cand.trailingLineCount!,
              RABIOLA_SNAG_CONSTANTS.minLineParamU,
              RABIOLA_SNAG_CONSTANTS.maxLineParamU,
              0.03,
              0.985,
              RABIOLA_SNAG_CONSTANTS.engageDistanceM,
            )
          : null;

      const rabHit = mRab && mRab.dist <= RABIOLA_SNAG_CONSTANTS.engageDistanceM;
      const bodyHit = mBody && mBody.dist <= bodyMaxDist;
      const trailHit = mTrail && mTrail.dist <= RABIOLA_SNAG_CONSTANTS.engageDistanceM;
      const ownerRabHit = mOwnerRab && mOwnerRab.dist <= RABIOLA_SNAG_CONSTANTS.engageDistanceM;

      let chosenMatch: ClosestLineMatch | null = null;
      let chosenMode: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line' = 'rabiola';
      let chosenOwnerPt: 'line' | 'rabiola' = 'line';
      let chosenOffset: Vec3 = { ...KITE_TAIL_LOCAL_OFFSET };

      if (trailHit && (!rabHit || mTrail!.dist + 0.12 < mRab!.dist) && (!bodyHit || mTrail!.dist <= mBody!.dist + 0.18)) {
        chosenMatch = mTrail;
        chosenMode = 'trailing_line';
        chosenOffset = { x: 0, y: 0.06, z: 0.06 };
      } else if (rabHit && (!bodyHit || mRab!.dist <= mBody!.dist + 0.32)) {
        chosenMatch = mRab;
        chosenMode = 'rabiola';
        chosenOffset = { ...KITE_TAIL_LOCAL_OFFSET };
      } else if (ownerRabHit) {
        chosenMatch = mOwnerRab;
        chosenMode = mOwnerRab!.mode;
        chosenOwnerPt = 'rabiola';
        chosenOffset = { ...mOwnerRab!.localAttachOffset };
      } else if (trailHit && (!bodyHit || mTrail!.dist <= mBody!.dist + 0.18)) {
        chosenMatch = mTrail;
        chosenMode = 'trailing_line';
        chosenOffset = { x: 0, y: 0.06, z: 0.06 };
      } else if (bodyHit) {
        chosenMatch = mBody;
        chosenMode = 'kite_body';
        chosenOffset = { ...mBody!.localAttachOffset };
      }

      if (chosenMatch && cand.mode === 'bot_flying') {
        const cruzoExcl = options?.cruzoExclusions?.get(cand.targetId);
        if (cruzoExcl) {
          const midPt = {
            x: (chosenMatch.ptA.x + chosenMatch.ptB.x) * 0.5,
            y: (chosenMatch.ptA.y + chosenMatch.ptB.y) * 0.5,
            z: (chosenMatch.ptA.z + chosenMatch.ptB.z) * 0.5,
          };
          if (isSameLineContact(chosenMatch.paramA, midPt, cruzoExcl.sLine, cruzoExcl.contactPoint)) {
            if (chosenMode !== 'rabiola' || !(chosenMatch.dist + 0.12 < cruzoExcl.dist)) {
              chosenMatch = null;
            }
          }
        }
      }

      if (chosenMatch) {
        const score = cand.mode === 'cut_voada' ? chosenMatch.dist * 0.85 : chosenMatch.dist;
        if (score < bestScore) {
          bestScore = score;
          matched = cand;
          matchInfo = chosenMatch;
          matchedAttachMode = chosenMode;
          matchedOwnerAttachPoint = chosenOwnerPt;
          matchedLocalOffset = chosenOffset;
        }
      }
    }

    if (matched && matchInfo) {
      snag.active = true;
      snag.mode = matched.mode;
      snag.targetId = matched.targetId;
      snag.targetName = matched.targetName;
      snag.targetLineId =
        matched.mode === 'bot_flying'
          ? matched.botLineId
          : matched.cutKite.lineId ?? 'linha-comum';
      snag.attachMode = matchedAttachMode;
      snag.ownerAttachPoint = matchedOwnerAttachPoint;
      snag.localAttachOffset = { ...matchedLocalOffset };
      if (matched.mode === 'cut_voada') {
        matched.cutKite.ownerAttachPoint = matchedOwnerAttachPoint;
      }
      snag.sLine = matchInfo.paramA;
      snag.sRabiola =
        matchedAttachMode === 'rabiola' || matchedAttachMode === 'trailing_line'
          ? matchInfo.paramB
          : 0;
      snag.elapsedSec = 0;
      snag.idleSlackSec = 0;
      snag.aparoProgress = 0;
      snag.slicePullStress = 0;
      snag.botCutDamage = 0;
      snag.picotadaFriction = 0;
      snag.caughtLoopParam = null;
      snag.contactPhase = 'sliding';
      snag.hasSecondaryPin = false;
      snag.hasPrevContact = false;
      snag.hasPrevLineKnot = false;
      snag.lineKnotVel = { x: 0, y: 0, z: 0 };
      snag.lastMatchDist = matchInfo.dist;
      if (matched.mode === 'cut_voada') {
        matched.cutKite.hookedToPlayer = true;
        matched.cutKite.hasLanded = false;
        matched.cutKite.attachMode = matchedAttachMode;
        matched.cutKite.localAttachOffset = { ...matchedLocalOffset };
        snag.initialDistanceM = Math.max(
          4.0,
          Math.hypot(
            matched.cutKite.x - effectivePlayerPos.x,
            matched.cutKite.y - (effectivePlayerPos.y + 1.0),
            matched.cutKite.z - effectivePlayerPos.z,
          ),
        );
      }
    }
  }

  if (!matched || !matchInfo) {
    return inactiveResult(false);
  }

  snag.lastMatchDist = matchInfo.dist;
  snag.elapsedSec += dt;

  const remainingSec = 0;
  if (matched.mode === 'cut_voada') {
    snag.idleSlackSec = 0;
  }

  // Secondary contact point detection along rabiola (two-point lock)
  let secondaryRabMatch: ClosestLineMatch | null = null;
  if (
    matched.mode === 'bot_flying' &&
    snag.attachMode === 'rabiola' &&
    matched.rabiolaCount >= 6
  ) {
    secondaryRabMatch = findSecondaryPolylineCrossing(
      playerLinePos,
      playerStartNode,
      playerNodeCount,
      matched.rabiolaPositions,
      0,
      matched.rabiolaCount,
      matchInfo.paramA,
      matchInfo.paramB,
      0.12,
      0.14,
      RABIOLA_SNAG_CONSTANTS.minLineParamU,
      RABIOLA_SNAG_CONSTANTS.maxLineParamU,
      RABIOLA_SNAG_CONSTANTS.minRabiolaParamU,
      RABIOLA_SNAG_CONSTANTS.maxRabiolaParamU,
      RABIOLA_SNAG_CONSTANTS.engageDistanceM * 1.12,
    );
  }

  // Update contact parameters along line & rabiola/trailing_line
  if (matched.mode === 'cut_voada') {
    // Sliding along sLine/sRabiola is handled by the shared stepHookedKiteAroundLinePivot solver below.
  } else {
    const paramBlend = 1 - Math.exp(-13 * dt);
    snag.sLine += (matchInfo.paramA - snag.sLine) * paramBlend;
    if (snag.attachMode === 'rabiola') {
      // Phase 1: Slide freely along rabiola until catching a real fitinha, forming a volta, or locking 2 points
      const fitinhaU = findNearestFitinhaAnchorU(matchInfo.paramB, matched.rabiolaAnchorUs);
      if (fitinhaU !== null && snag.elapsedSec >= 0.06) {
        snag.caughtLoopParam = fitinhaU;
      } else if (
        snag.caughtLoopParam === null &&
        snag.elapsedSec >= 0.25 &&
        (playerKite.isPulling || matched.botKite.isPulling || snag.relativeSlideSpeed < 2.2)
      ) {
        // Forms a volta wrap catch on the rabiola cord
        snag.caughtLoopParam = clamp(matchInfo.paramB, 0.12, 0.92);
      } else if (
        snag.caughtLoopParam !== null &&
        Math.abs(matchInfo.paramB - snag.caughtLoopParam) > 0.16 &&
        !playerKite.isPulling
      ) {
        // Slides onward along rabiola if line slips past light snag without pulling
        snag.caughtLoopParam = fitinhaU;
      }

      if (secondaryRabMatch) {
        snag.contactPhase = 'caught_two_points';
      } else if (fitinhaU !== null && snag.caughtLoopParam !== null && Math.abs(snag.caughtLoopParam - fitinhaU) < 0.025) {
        snag.contactPhase = 'caught_fitinha';
      } else if (snag.caughtLoopParam !== null) {
        snag.contactPhase = 'caught_volta';
      } else {
        snag.contactPhase = 'sliding';
      }

      const catchPull =
        snag.contactPhase === 'sliding'
          ? 0
          : snag.contactPhase === 'caught_fitinha'
            ? 0.62
            : 0.45;
      const targetRabU =
        snag.caughtLoopParam !== null
          ? matchInfo.paramB + (snag.caughtLoopParam - matchInfo.paramB) * catchPull
          : matchInfo.paramB;
      snag.sRabiola += (targetRabU - snag.sRabiola) * (1 - Math.exp(-9.0 * dt));
    }
  }

  const lineSample =
    matched.mode === 'cut_voada' && snag.ownerAttachPoint === 'rabiola' && hasOwnerRab
      ? samplePolylineAtParam(ownerRabPos!, 0, ownerRabCount, snag.sLine)
      : samplePolylineAtParam(
          playerLinePos,
          playerStartNode,
          playerNodeCount,
          snag.sLine,
        );
  const knotPos = lineSample.point;

  if (snag.hasPrevLineKnot) {
    const invDt = 1 / Math.max(0.004, dt);
    snag.lineKnotVel = {
      x: clamp((knotPos.x - snag.prevLineKnot.x) * invDt, -22, 22),
      y: clamp((knotPos.y - snag.prevLineKnot.y) * invDt, -22, 22),
      z: clamp((knotPos.z - snag.prevLineKnot.z) * invDt, -22, 22),
    };
  } else {
    snag.lineKnotVel = { x: 0, y: 0, z: 0 };
  }
  snag.prevLineKnot = { ...knotPos };
  snag.hasPrevLineKnot = true;

  const tP = clamp(playerKite.tension + (playerKite.isPulling ? 0.25 : 0), 0.12, 1.25);
  const rabResistance =
    matched.mode === 'bot_flying'
      ? clamp(0.28 + matched.botKite.tension * 0.42, 0.22, 0.72)
      : 0.22;
  const weightLine = tP / (tP + rabResistance);

  let sharedX: number;
  let sharedY: number;
  let sharedZ: number;
  if (matched.mode === 'cut_voada') {
    sharedX = knotPos.x;
    sharedY = knotPos.y;
    sharedZ = knotPos.z;
  } else {
    const targetX = matchInfo.ptB.x + (matchInfo.ptA.x - matchInfo.ptB.x) * weightLine;
    const targetY = matchInfo.ptB.y + (matchInfo.ptA.y - matchInfo.ptB.y) * weightLine;
    const targetZ = matchInfo.ptB.z + (matchInfo.ptA.z - matchInfo.ptB.z) * weightLine;
    const knotBlend = snag.hasPrevContact ? 1 - Math.exp(-18 * dt) : 1;
    sharedX = snag.hasPrevContact
      ? snag.contactPoint.x + (targetX - snag.contactPoint.x) * knotBlend
      : targetX;
    sharedY = snag.hasPrevContact
      ? snag.contactPoint.y + (targetY - snag.contactPoint.y) * knotBlend
      : targetY;
    sharedZ = snag.hasPrevContact
      ? snag.contactPoint.z + (targetZ - snag.contactPoint.z) * knotBlend
      : targetZ;
  }

  const targetVx = matched.mode === 'bot_flying' ? matched.botKite.vx : matched.cutKite.vx;
  const targetVy = matched.mode === 'bot_flying' ? matched.botKite.vy : matched.cutKite.vy;
  const targetVz = matched.mode === 'bot_flying' ? matched.botKite.vz : matched.cutKite.vz;

  if (snag.hasPrevContact) {
    const moveDist = Math.hypot(
      sharedX - snag.prevContactPoint.x,
      sharedY - snag.prevContactPoint.y,
      sharedZ - snag.prevContactPoint.z,
    );
    const kiteRelSpeed = Math.hypot(
      playerKite.vx - targetVx,
      playerKite.vy - targetVy,
      playerKite.vz - targetVz,
    );
    snag.relativeSlideSpeed = moveDist / Math.max(0.004, dt) + kiteRelSpeed * 0.5;
  } else {
    snag.relativeSlideSpeed = 0.6;
  }

  snag.prevContactPoint = { x: sharedX, y: sharedY, z: sharedZ };
  snag.hasPrevContact = true;
  snag.contactPoint = { x: sharedX, y: sharedY, z: sharedZ };

  const lineDir = lineSample.tangent;
  let nx = lineDir.y * matchInfo.dirB.z - lineDir.z * matchInfo.dirB.y;
  let ny = lineDir.z * matchInfo.dirB.x - lineDir.x * matchInfo.dirB.z;
  let nz = lineDir.x * matchInfo.dirB.y - lineDir.y * matchInfo.dirB.x;
  const nLen = Math.hypot(nx, ny, nz);
  if (nLen < 1e-4) {
    nx = 0;
    ny = 1;
    nz = 0;
  } else {
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
  }
  if (ny < -0.25) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }

  snag.hookNormalLine = { x: nx, y: ny, z: nz };
  snag.hookNormalRabiola = { x: -nx, y: -ny, z: -nz };

  const tangleTightness = clamp(
    0.42 +
      Math.min(0.32, snag.elapsedSec * 0.25) +
      (playerKite.isPulling ? 0.22 : 0) +
      (playerReelingIn ? 0.22 : 0) +
      (secondaryRabMatch ? 0.14 : 0),
    0.35,
    1.0,
  );

  let playerPin: LineCruzoPin = {
    paramU: snag.sLine,
    contactPoint: { ...snag.contactPoint },
    hookNormal: { ...snag.hookNormalLine },
    hookOffset: clamp((1 - weightLine) * 0.12 + 0.03, 0.02, 0.14),
    strength: snag.contactPhase === 'sliding' ? 0.34 : 0.48,
    softBend: true,
  };

  const rabiolaPin: RabiolaSnagPin | null =
    snag.attachMode === 'rabiola'
      ? {
          paramU: snag.sRabiola,
          contactPoint: { ...snag.contactPoint },
          hookNormal: { ...snag.hookNormalRabiola },
          hookOffset: clamp(weightLine * 0.16 + 0.05, 0.05, 0.22),
          strength: snag.contactPhase === 'sliding' ? 0.65 : 0.96,
          lineTangent: { ...lineDir },
          tangleTightness,
        }
      : null;

  const playerPins: LineCruzoPin[] = [playerPin];
  const rabiolaPins: RabiolaSnagPin[] = rabiolaPin ? [rabiolaPin] : [];

  if (secondaryRabMatch && snag.attachMode === 'rabiola') {
    snag.hasSecondaryPin = true;
    snag.sLine2 = secondaryRabMatch.paramA;
    snag.sRabiola2 = secondaryRabMatch.paramB;
    const sx2 = secondaryRabMatch.ptB.x + (secondaryRabMatch.ptA.x - secondaryRabMatch.ptB.x) * weightLine;
    const sy2 = secondaryRabMatch.ptB.y + (secondaryRabMatch.ptA.y - secondaryRabMatch.ptB.y) * weightLine;
    const sz2 = secondaryRabMatch.ptB.z + (secondaryRabMatch.ptA.z - secondaryRabMatch.ptB.z) * weightLine;
    snag.contactPoint2 = { x: sx2, y: sy2, z: sz2 };
    snag.hookNormalLine2 = { ...snag.hookNormalLine };
    snag.hookNormalRabiola2 = { ...snag.hookNormalRabiola };
    playerPins.push({
      paramU: snag.sLine2,
      contactPoint: { ...snag.contactPoint2 },
      hookNormal: { ...snag.hookNormalLine2 },
      hookOffset: clamp((1 - weightLine) * 0.10 + 0.02, 0.02, 0.12),
      strength: 0.42,
      softBend: true,
    });
    rabiolaPins.push({
      paramU: snag.sRabiola2,
      contactPoint: { ...snag.contactPoint2 },
      hookNormal: { ...snag.hookNormalRabiola2 },
      hookOffset: clamp(weightLine * 0.14 + 0.04, 0.04, 0.18),
      strength: 0.88,
      lineTangent: { ...lineDir },
      tangleTightness,
    });
  } else {
    snag.hasSecondaryPin = false;
  }

  const snagFactor =
    matched.mode === 'cut_voada'
      ? 1.0
      : clamp(1 - matchInfo.dist / RABIOLA_SNAG_CONSTANTS.breakDistanceM, 0.25, 1.0);

  // Player's line feels realistic snag load & velocity damping
  const catchLoadMult = snag.contactPhase === 'caught_two_points' ? 1.25 : snag.contactPhase === 'sliding' ? 0.65 : 1.0;
  const playerDrag = (matched.mode === 'bot_flying' ? 1.25 : 0.68) * snagFactor * catchLoadMult;
  playerKite.vx *= Math.exp(-playerDrag * dt);
  playerKite.vz *= Math.exp(-playerDrag * dt);
  playerKite.tension = clamp(
    Math.max(playerKite.tension, (matched.mode === 'bot_flying' ? 0.42 : 0.34) * snagFactor),
    0.04,
    1.0,
  );

  if (matched.mode === 'bot_flying') {
    const bot = matched.botKite;
    const toLineX = sharedX - bot.x;
    const toLineY = sharedY - bot.y;
    const toLineZ = sharedZ - bot.z;
    const toPlayerX = playerAnchorX - bot.x;
    const toPlayerZ = playerAnchorZ - bot.z;
    const toPlayerLen = Math.hypot(toPlayerX, toPlayerZ) || 1;

    const pullForce =
      (playerKite.isPulling ? 7.6 : 4.2) *
      (0.55 + playerKite.tension * 0.85) *
      snagFactor *
      catchLoadMult;
    const resistInv = clamp(1 - rabResistance * 0.55, 0.45, 0.92);

    bot.vx +=
      ((playerKite.vx - bot.vx) * 1.8 +
        (toPlayerX / toPlayerLen) * pullForce * 0.65 +
        toLineX * 0.35 +
        bot.windX * 0.14) *
      resistInv *
      dt;
    bot.vy +=
      ((playerKite.vy - bot.vy) * 0.95 + toLineY * 0.18) *
      resistInv *
      dt;
    bot.vz +=
      ((playerKite.vz - bot.vz) * 1.8 +
        (toPlayerZ / toPlayerLen) * pullForce * 0.65 +
        toLineZ * 0.35 +
        bot.windZ * 0.14) *
      resistInv *
      dt;

    bot.roll += clamp((playerKite.vx - bot.vx) * 0.04, -0.35, 0.35) * dt * 3.0;
    bot.tension = clamp(Math.max(bot.tension, 0.48 * snagFactor), 0.05, 1.0);

    if (snag.attachMode === 'kite_body' || snag.attachMode === 'cabresto') {
      snag.picotadaFriction = 0;
      const pullingContest =
        (playerKite.isPulling ||
          playerReelingIn ||
          (snag.relativeSlideSpeed >= 0.85 && playerKite.tension >= 0.35)) &&
        playerKite.tension >= 0.28;
      const realCutDist = snag.attachMode === 'cabresto' ? 0.68 : 0.72;
      if (snag.elapsedSec >= 0.25 && pullingContest && matchInfo.dist <= realCutDist) {
        const rates = computeLineDuelRates({
          playerLineId: _playerLineId,
          botLineId: matched.botLineId,
          playerTension: Math.max(0.55, playerKite.tension),
          botTension: bot.tension,
          playerPulling: playerKite.isPulling || playerReelingIn,
          botPulling: bot.isPulling,
          relativeSlideSpeed: Math.max(1.2, snag.relativeSlideSpeed),
          botDurabilityMult: snag.attachMode === 'cabresto' ? 0.58 : 0.65,
        });
        const resScale = 1 / Math.max(0.25, LINE_RESISTANCE_MULTIPLIER);
        snag.botCutDamage = Math.min(
          1.0,
          snag.botCutDamage + rates.botDamagePerSec * (snag.attachMode === 'cabresto' ? 1.55 : 1.45) * resScale * dt,
        );
      } else {
        snag.botCutDamage = Math.max(0, snag.botCutDamage - 0.24 * dt);
      }

      if (snag.botCutDamage >= 1.0) {
        const cutTargetId = matched.targetId;
        const cutTargetName = matched.targetName;
        snag.botCutDamage = 0;
        return {
          active: true,
          mode: 'bot_flying',
          targetId: cutTargetId,
          targetName: cutTargetName,
          playerPin,
          rabiolaPin: null,
          playerPins,
          rabiolaPins,
          contactPhase: snag.contactPhase,
          aparoProgress: 0.1,
          remainingSec: RABIOLA_SNAG_CONSTANTS.voadaAparoReleaseSec,
          aparoCapturedCutId: null,
          snagBotCutId: cutTargetId,
          snagBotCutParam: 0.96,
          justReleased: false,
          durabilityOverrideBotId: null,
          durabilityOverrideMult: 1.0,
        };
      }

      return {
        active: true,
        mode: 'bot_flying',
        targetId: matched.targetId,
        targetName: matched.targetName,
        playerPin,
        rabiolaPin,
        playerPins,
        rabiolaPins,
        contactPhase: snag.contactPhase,
        aparoProgress: snag.botCutDamage * 0.5,
        remainingSec,
        aparoCapturedCutId: null,
        snagBotCutId: null,
        justReleased: false,
        durabilityOverrideBotId: null,
        durabilityOverrideMult: 1.0,
      };
    }

    // === 'rabiola' snag against a flying bot ===
    // Slides along line, catches on fitinha / volta / two points, builds mutual tension & friction,
    // NEVER cuts on weak pull, and only picota on a sufficiently strong pull at the caught point!
    snag.botCutDamage = 0;
    const lineSpec = getLineTypeSpec(_playerLineId);
    const strongPull = playerKite.isPulling && playerKite.tension >= 0.58;
    const activeAbrasion =
      strongPull ||
      (playerReelingIn && playerKite.tension >= 0.58) ||
      (snag.relativeSlideSpeed >= 1.35 && playerKite.tension >= 0.35);

    if (snag.elapsedSec >= 0.20 && activeAbrasion && matchInfo.dist <= 0.95) {
      const slideFactor = clamp(0.45 + snag.relativeSlideSpeed * 0.32, 0.45, 2.2);
      const pullMult = strongPull ? 1.55 : playerReelingIn ? 1.05 : 0.5;
      const catchBoost =
        snag.contactPhase === 'caught_two_points'
          ? 1.25
          : snag.contactPhase === 'caught_fitinha'
            ? 1.15
            : snag.contactPhase === 'caught_volta'
              ? 1.0
              : 0.55;
      const tensionMult = 0.45 + playerKite.tension * 0.85;
      const frictionGain =
        0.34 * lineSpec.cutPower * lineSpec.frictionGrip * slideFactor * pullMult * tensionMult * catchBoost;
      const maxFriction = strongPull ? 1.0 : 0.55;
      snag.picotadaFriction = Math.min(maxFriction, snag.picotadaFriction + frictionGain * dt);
    } else {
      snag.picotadaFriction = Math.max(0, snag.picotadaFriction - 0.24 * dt);
    }

    const isCaught = snag.contactPhase !== 'sliding' || snag.caughtLoopParam !== null;
    const canPicotar =
      snag.elapsedSec >= 0.48 &&
      isCaught &&
      strongPull &&
      snag.picotadaFriction >= 0.72;

    if (canPicotar) {
      const picotadaParam = clamp(snag.caughtLoopParam ?? snag.sRabiola, 0.14, 0.88);
      const picotadaPt = { ...snag.contactPoint };
      const sLen = Math.hypot(-lineDir.z, lineDir.x) || 1;
      const picotadaShearDir: Vec3 = {
        x: (-lineDir.z / sLen) || 0.7,
        y: 0.16,
        z: (lineDir.x / sLen) || 0.7,
      };
      const tId = matched.targetId;
      const tName = matched.targetName;
      snag.lastReleasedTargetId = tId;
      snag.cooldownTimer = 0.75;
      resetRabiolaSnagState(snag);
      return {
        active: false,
        mode: 'bot_flying',
        targetId: tId,
        targetName: tName,
        playerPin: null,
        rabiolaPin: null,
        contactPhase: snag.contactPhase,
        aparoProgress: 0,
        remainingSec: 0,
        aparoCapturedCutId: null,
        snagBotCutId: null,
        rabiolaPicotadaTargetId: tId,
        rabiolaPicotadaParamU: picotadaParam,
        rabiolaPicotadaPoint: picotadaPt,
        rabiolaPicotadaShearDir: picotadaShearDir,
        justReleased: true,
        durabilityOverrideBotId: null,
        durabilityOverrideMult: 1.0,
      };
    }

    return {
      active: true,
      mode: 'bot_flying',
      targetId: matched.targetId,
      targetName: matched.targetName,
      playerPin,
      rabiolaPin,
      playerPins,
      rabiolaPins,
      contactPhase: snag.contactPhase,
      aparoProgress: snag.picotadaFriction,
      remainingSec,
      aparoCapturedCutId: null,
      snagBotCutId: null,
      justReleased: false,
      durabilityOverrideBotId: null,
      durabilityOverrideMult: 1.0,
    };
  }

  // === 'cut_voada': Physically connected at exact contact point; shared 3D pivot spin physics ===
  const cut = matched.cutKite;
  cut.hookedToPlayer = true;
  cut.isAparada = true;
  cut.isAvoada = false;
  cut.hasLanded = false;
  if (snag.attachMode === 'cabresto' || (snag.attachMode === 'rabiola' && (!kiteHasRabiola(cut.modelId) || cut.rabiolaMeters <= 0.45))) {
    snag.attachMode = 'kite_body';
  }
  cut.attachMode = snag.attachMode;
  cut.localAttachOffset = { ...snag.localAttachOffset };

  // Variação angular do jogador em relação à pipa (usada para emboloteira SOMENTE se o modelo tiver rabiola)
  const pBico = playerKite.bicoAngle ?? 0;
  const pYaw = playerKite.yaw ?? 0;
  let relAngDelta = Math.abs(playerKite.bicoAngVel ?? 0) * dt * 0.45;
  if (snag.hasPrevPlayerAngles) {
    const dBico = Math.abs(Math.atan2(Math.sin(pBico - (snag.prevPlayerBicoAngle ?? pBico)), Math.cos(pBico - (snag.prevPlayerBicoAngle ?? pBico))));
    const dYaw = Math.abs(Math.atan2(Math.sin(pYaw - (snag.prevPlayerYaw ?? pYaw)), Math.cos(pYaw - (snag.prevPlayerYaw ?? pYaw))));
    relAngDelta += (dBico * 0.55 + dYaw * 0.35);
  }
  if (playerKite.isPulling && playerReelingIn) {
    relAngDelta += 0.38 * dt;
  }
  snag.prevPlayerBicoAngle = pBico;
  snag.prevPlayerYaw = pYaw;
  snag.hasPrevPlayerAngles = true;

  const isActivelyPulling =
    playerKite.isPulling || playerReelingIn || playerKite.reelVelocity > 0.08;
  const isActivelyLettingOut =
    playerKite.letOutSlack > 0.05 || playerKite.reelVelocity < -0.05;
  const ownerRabActive = snag.ownerAttachPoint === 'rabiola' && hasOwnerRab;
  const pivotRes = stepHookedKiteAroundLinePivot({
    cut,
    linePositions: ownerRabActive ? ownerRabPos! : playerLinePos,
    startNode: ownerRabActive ? 0 : playerStartNode,
    nodeCount: ownerRabActive ? ownerRabCount : playerNodeCount,
    sLine: snag.sLine,
    sRabiola: snag.sRabiola,
    attachMode: snag.attachMode as 'rabiola' | 'kite_body' | 'trailing_line',
    wind: effectiveWind,
    knotVel: snag.lineKnotVel,
    ownerPulling: isActivelyPulling,
    ownerReelingIn: Boolean(playerReelingIn),
    ownerLettingOut: isActivelyLettingOut,
    ownerTension: playerKite.tension,
    ownerReelVelocity: playerKite.reelVelocity,
    ownerSpinning: Boolean(playerKite.isSpinning),
    ownerAngDelta: relAngDelta,
    elapsedSec: snag.elapsedSec,
    dt,
    groundHeightFn: options?.groundHeightFn ?? (() => -1e6),
    ownerAttachPoint: snag.ownerAttachPoint ?? 'line',
  });

  snag.sLine = pivotRes.sLine;
  snag.sRabiola = pivotRes.sRabiola;
  snag.contactPoint = { ...pivotRes.anchorPoint };
  snag.hookTension = pivotRes.hookTension;
  snag.emboloteiraTurns = pivotRes.tangleTurns;
  snag.emboloteiraFactor = pivotRes.tangleFactor;
  cut.parentAnchor = {
    ownerAttachPoint: snag.ownerAttachPoint ?? 'line',
    paramU: snag.sLine,
    worldPoint: { ...pivotRes.anchorPoint },
  };
  const emboloteiraTie = pivotRes.tangleFactor;
  const knotSpeed = Math.hypot(
    snag.lineKnotVel.x,
    snag.lineKnotVel.y,
    snag.lineKnotVel.z,
  );
  const dirX = pivotRes.dirToKnot.x;
  const dirY = pivotRes.dirToKnot.y;
  const dirZ = pivotRes.dirToKnot.z;

  if (snag.attachMode === 'rabiola') {
    enforceHookedRabiolaConstraints(
      cut,
      pivotRes.anchorPoint,
      playerLinePos,
      playerStartNode,
      playerNodeCount,
      options?.groundHeightFn ?? (() => -1e6),
      dt,
    );
  }

  // Real very strong pull ("puxão muito forte") to slice free an aparada kite or xepar rabiola
  // Never slices automatically or on a weak button press: requires sustained high tension + real pull force & cut power
  const hasRealPullForce =
    playerKite.isPulling &&
    playerKite.tension >= 0.86 &&
    (knotSpeed >= 0.45 ||
      playerKite.reelVelocity >= 0.35 ||
      snag.hookTension >= 0.62 ||
      playerKite.tension >= 0.90);

  if (snag.elapsedSec >= 0.28 && hasRealPullForce) {
    const lineSpec = getLineTypeSpec(_playerLineId);
    const targetSpec = getLineTypeSpec(cut.lineId ?? snag.targetLineId ?? 'linha-comum');
    const duelRatio = clamp(
      (lineSpec.cutPower / Math.max(0.28, targetSpec.durability)) * 0.85 + 0.35,
      0.45,
      2.4,
    );
    const tensionFactor = clamp((playerKite.tension - 0.82) / 0.16, 0.25, 1.25);
    const speedFactor =
      0.75 +
      Math.min(0.85, knotSpeed * 0.12 + Math.max(0, playerKite.reelVelocity) * 0.08);
    // Quanto mais embolada na linha, mais firme ela fica presa (menor chance de escapar ao dar tenteio)
    const holdFactor = 1 - emboloteiraTie * 0.65;
    snag.slicePullStress = Math.min(
      1.0,
      snag.slicePullStress + 0.88 * duelRatio * tensionFactor * speedFactor * holdFactor * dt,
    );
  } else {
    snag.slicePullStress = Math.max(0, snag.slicePullStress - 0.9 * dt);
  }

  if (snag.slicePullStress >= 1.0) {
    const slicedId = matched.targetId;
    const slicedName = matched.targetName;
    const sliceMode = snag.attachMode;
    const cutParamU = snag.sRabiola;
    const shearSpeed = Math.hypot(snag.lineKnotVel.x, snag.lineKnotVel.y, snag.lineKnotVel.z);
    const shearDir: Vec3 =
      shearSpeed > 0.2
        ? {
            x: snag.lineKnotVel.x / shearSpeed,
            y: snag.lineKnotVel.y / shearSpeed,
            z: snag.lineKnotVel.z / shearSpeed,
          }
        : { x: -dirZ || 0.7, y: 0.1, z: dirX || 0.7 };
    const contactPt = { ...snag.contactPoint };

    cut.hookedToPlayer = false;
    cut.isAparada = false;
    cut.isAvoada = true;
    cut.parentAnchor = null;
    cut.emboloteiraAnchorWorld = null;
    cut.hookPivotPoint = null;
    cut.hookLineTangent = null;
    cut.hookSlideSpeed = 0;
    if (sliceMode === 'trailing_line' && cut.trailingLineMeters !== undefined) {
      const fullDetach = cut.trailingLineMeters * cutParamU < 0.35 || cutParamU <= 0.08;
      cut.trailingLineMeters = fullDetach ? 0 : Math.max(0.35, cut.trailingLineMeters * cutParamU);
      cut.voadaStability = clamp((cut.voadaStability ?? 0.8) - 0.14, 0.08, 1.0);
    } else if (sliceMode === 'rabiola' && cut.rabiolaMeters > 0) {
      const fullDetach = cut.rabiolaMeters * cutParamU < 0.55 || cutParamU <= 0.10;
      cut.rabiolaMeters = fullDetach ? 0 : Math.max(0.55, cut.rabiolaMeters * cutParamU);
      cut.voadaStability = clamp((cut.voadaStability ?? 0.8) - 0.22, 0.08, 1.0);
    }
    cut.vx += effectiveWind.x * 0.35 - dirX * 1.4;
    cut.vy += 1.1;
    cut.vz += effectiveWind.z * 0.35 - dirZ * 1.4;
    snag.lastReleasedTargetId = slicedId;
    snag.cooldownTimer = 0.75;
    resetRabiolaSnagState(snag);
    return {
      active: false,
      mode: 'cut_voada',
      targetId: slicedId,
      targetName: slicedName,
      playerPin: null,
      rabiolaPin: null,
      aparoProgress: 0,
      sliceProgress: 1,
      remainingSec: 0,
      aparoCapturedCutId: null,
      slicedFreeCutId: slicedId,
      cutVoadaSliceEvent: {
        cutId: slicedId,
        attachMode: sliceMode,
        cutParamU,
        shearDir,
        contactPoint: contactPt,
      },
      snagBotCutId: null,
      justReleased: true,
      durabilityOverrideBotId: null,
      durabilityOverrideMult: 1.0,
    };
  }

  // Barriga (sag) proporcional ao peso real da pipa engatada próximo ao anchorPoint
  const sagMag = pivotRes.sagMagnitude;
  playerPin = {
    paramU: snag.sLine,
    contactPoint: {
      x: pivotRes.anchorPoint.x + pivotRes.hookNormal.x * sagMag * 0.45,
      y: pivotRes.anchorPoint.y + pivotRes.hookNormal.y * sagMag * 0.45,
      z: pivotRes.anchorPoint.z + pivotRes.hookNormal.z * sagMag * 0.45,
    },
    hookNormal: { ...pivotRes.hookNormal },
    hookOffset: clamp(sagMag * 0.9, 0.03, 0.24),
    strength: clamp(0.28 + pivotRes.weightLoad * 0.24 + snag.hookTension * 0.14, 0.24, 0.62),
    softBend: true,
  };

  // Real physical proximity progress (100% once within auto-collect range of the player)
  const horizToPlayer = Math.hypot(cut.x - effectivePlayerPos.x, cut.z - effectivePlayerPos.z);
  const vertToPlayer = Math.abs(cut.y - (effectivePlayerPos.y + 1.0));
  const curDistToPlayer = Math.hypot(horizToPlayer, vertToPlayer);
  snag.aparoProgress = clamp(
    1 -
      Math.max(0, curDistToPlayer - CRUZO_CONSTANTS.pickupRadiusHoriz * 0.9) /
        Math.max(3.0, snag.initialDistanceM),
    0,
    0.99,
  );

  // Automatic collection ONLY once the hooked kite physically approaches near the player
  if (canRecoverCutKite(cut, effectivePlayerPos)) {
    const capturedId = matched.targetId;
    const capturedName = matched.targetName;
    cut.hookedToPlayer = false;
    cut.isAparada = false;
    cut.isAvoada = false;
    cut.parentAnchor = null;
    cut.emboloteiraAnchorWorld = null;
    cut.hookPivotPoint = null;
    cut.hookLineTangent = null;
    cut.hookSlideSpeed = 0;
    cut.hookSpinOmega = 0;
    resetRabiolaSnagState(snag);
    return {
      active: false,
      mode: 'cut_voada',
      targetId: capturedId,
      targetName: capturedName,
      playerPin: null,
      rabiolaPin: null,
      aparoProgress: 1,
      sliceProgress: 0,
      remainingSec: 0,
      aparoCapturedCutId: capturedId,
      slicedFreeCutId: null,
      snagBotCutId: null,
      justReleased: false,
      durabilityOverrideBotId: null,
      durabilityOverrideMult: 1.0,
    };
  }

  return {
    active: true,
    mode: 'cut_voada',
    targetId: matched.targetId,
    targetName: matched.targetName,
    playerPin,
    rabiolaPin,
    aparoProgress: snag.aparoProgress,
    sliceProgress: snag.slicePullStress,
    remainingSec,
    aparoCapturedCutId: null,
    slicedFreeCutId: null,
    snagBotCutId: null,
    justReleased: false,
    durabilityOverrideBotId: null,
    durabilityOverrideMult: 1.0,
  };
}

// === TRAILING CUT-LINE REACH DETECTION (INTERAGIR — T) ===

export const TRAILING_LINE_GRAB_CONSTANTS = {
  maxHorizReachM: 2.35,
  maxReachDist3DM: 2.25,
  minHeightBelowFeetM: 0.35,
  maxHeightAboveFeetM: 2.35,
  minTrailingLengthM: 0.5,
};

export interface GrabbableTrailingLineCandidate {
  cutState: CutKiteEntityState;
  trailingPositions: Float32Array;
  trailingNodeCount: number;
  trailingLengthMeters: number;
}

export interface GrabbableTrailingLineMatch {
  cutState: CutKiteEntityState;
  contactPoint: Vec3;
  distance: number;
  trailingLengthMeters: number;
  paramU: number; // 0 = kite bridle knot, 1 = severed tip
}

export interface FindGrabbableTrailingLineOptions {
  obstacleIndex?: WorldObstacleSnagIndex | null;
  maxHeightAboveFeetM?: number;
}

/**
 * Finds the most accessible severed trailing line segment within arm's reach of the player
 * (evaluating 3D distance, reachable height, and solid obstacle occlusion — works for both
 * free voadas and kites snagged on wires, roofs, buildings, antennas, or trees).
 */
export function findNearestGrabbableTrailingLine(
  playerPos: Vec3,
  candidates: ReadonlyArray<GrabbableTrailingLineCandidate>,
  options?: FindGrabbableTrailingLineOptions,
): GrabbableTrailingLineMatch | null {
  const reachBotY = playerPos.y + 0.02;
  const reachTopY = playerPos.y + 2.15;
  const maxHeightAboveFeet =
    options?.maxHeightAboveFeetM ?? TRAILING_LINE_GRAB_CONSTANTS.maxHeightAboveFeetM;
  const obstacleIndex = options?.obstacleIndex ?? null;
  const handEyeY = playerPos.y + 1.25;

  let best: GrabbableTrailingLineMatch | null = null;
  let bestScore = Infinity;

  for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
    const c = candidates[cIdx];
    const st = c.cutState;
    if (st.collected || st.hookedToPlayer) continue;
    if (c.trailingNodeCount < 2) continue;
    const realLen = Math.max(0, st.trailingLineMeters ?? c.trailingLengthMeters);
    if (realLen < TRAILING_LINE_GRAB_CONSTANTS.minTrailingLengthM) continue;

    const pos = c.trailingPositions;
    const span = c.trailingNodeCount - 1;
    let candidateBestScore = Infinity;
    let closestDist = Infinity;
    let closestPt: Vec3 | null = null;
    let closestU = 1;

    for (let i = 0; i < span; i++) {
      const i0 = i * 3;
      const i1 = (i + 1) * 3;
      const res = closestSegmentPair3D(
        playerPos.x,
        reachBotY,
        playerPos.z,
        playerPos.x,
        reachTopY,
        playerPos.z,
        pos[i0],
        pos[i0 + 1],
        pos[i0 + 2],
        pos[i1],
        pos[i1 + 1],
        pos[i1 + 2],
      );
      const pt = res.c2;
      const horiz = Math.hypot(pt.x - playerPos.x, pt.z - playerPos.z);
      if (
        horiz > TRAILING_LINE_GRAB_CONSTANTS.maxHorizReachM ||
        pt.y < playerPos.y - TRAILING_LINE_GRAB_CONSTANTS.minHeightBelowFeetM ||
        pt.y > playerPos.y + maxHeightAboveFeet
      ) {
        continue;
      }
      const dist = Math.sqrt(res.distSq);
      if (dist > TRAILING_LINE_GRAB_CONSTANTS.maxReachDist3DM) continue;
      if (
        obstacleIndex &&
        dist > 0.35 &&
        obstacleIndex.evaluateSolidSegmentBlock(
          playerPos.x,
          handEyeY,
          playerPos.z,
          pt.x,
          pt.y,
          pt.z,
          0.12,
        )
      ) {
        continue;
      }

      // Prefer segments comfortably within hand/chest reach over extreme overhead stretches
      const heightPenalty =
        pt.y > playerPos.y + 1.75 ? (pt.y - (playerPos.y + 1.75)) * 1.35 : 0;
      const segScore = dist + heightPenalty;
      if (segScore < candidateBestScore) {
        candidateBestScore = segScore;
        closestDist = dist;
        closestPt = pt;
        closestU = (i + res.t2) / span;
      }
    }

    if (!closestPt) continue;

    // Slight preference for bot voada kites when accessibility scores are virtually tied
    const score = candidateBestScore + (st.fromPlayer ? 0.12 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = {
        cutState: st,
        contactPoint: closestPt,
        distance: closestDist,
        trailingLengthMeters: realLen,
        paramU: closestU,
      };
    }
  }

  return best;
}

// === GENERALIZED RABIOLA PICOTADA CONTEST (BOT LINE vs PLAYER RABIOLA, RABIOLA vs RABIOLA, BOT vs BOT) ===

export interface RabiolaPicotadaPairState {
  active: boolean;
  sCutter: number;
  sTargetRab: number;
  friction: number;
  elapsedSec: number;
  hasPrev: boolean;
  prevPoint: Vec3;
  contactPoint: Vec3;
  cooldownTimer: number;
  contactPhase?: RabiolaContactPhase;
  caughtLoopParam?: number | null;
  hasSecondaryPin?: boolean;
  sCutter2?: number;
  sTargetRab2?: number;
  contactPoint2?: Vec3;
}

export function createRabiolaPicotadaPairState(): RabiolaPicotadaPairState {
  return {
    active: false,
    sCutter: 0.5,
    sTargetRab: 0.5,
    friction: 0,
    elapsedSec: 0,
    hasPrev: false,
    prevPoint: { x: 0, y: 0, z: 0 },
    contactPoint: { x: 0, y: 0, z: 0 },
    cooldownTimer: 0,
    contactPhase: 'sliding',
    caughtLoopParam: null,
    hasSecondaryPin: false,
    sCutter2: 0.5,
    sTargetRab2: 0.5,
    contactPoint2: { x: 0, y: 0, z: 0 },
  };
}

export interface StepRabiolaPicotadaPairOptions {
  cutterPrevPositions?: Float32Array;
  targetRabPrevPositions?: Float32Array;
  rabiolaAnchorUs?: number[];
}

export function stepRabiolaPicotadaPair(
  pair: RabiolaPicotadaPairState,
  cutterPositions: Float32Array,
  cutterStartNode: number,
  cutterNodeCount: number,
  cutterLineId: string,
  cutterKite: KitePhysicsState,
  targetRabPositions: Float32Array,
  targetRabCount: number,
  targetKite: KitePhysicsState,
  dt: number,
  options?: StepRabiolaPicotadaPairOptions,
): {
  active: boolean;
  picotada: boolean;
  paramU: number;
  contactPoint: Vec3;
  rabiolaPin: RabiolaSnagPin | null;
  rabiolaPins?: RabiolaSnagPin[];
  cutterPin?: LineCruzoPin | null;
  cutterPins?: LineCruzoPin[];
  contactPhase?: RabiolaContactPhase;
  shearDir?: Vec3;
} {
  if (pair.cooldownTimer > 0) {
    pair.cooldownTimer = Math.max(0, pair.cooldownTimer - dt);
  }
  if (
    dt <= 0 ||
    pair.cooldownTimer > 0 ||
    cutterNodeCount < 4 ||
    targetRabCount < 6 ||
    cutterKite.mode !== 'flying' ||
    targetKite.mode !== 'flying'
  ) {
    pair.active = false;
    pair.friction = 0;
    pair.elapsedSec = 0;
    pair.hasPrev = false;
    pair.contactPhase = 'sliding';
    pair.caughtLoopParam = null;
    pair.hasSecondaryPin = false;
    return {
      active: false,
      picotada: false,
      paramU: 0.5,
      contactPoint: pair.contactPoint,
      rabiolaPin: null,
      contactPhase: 'sliding',
    };
  }

  const maxDist = pair.active
    ? RABIOLA_SNAG_CONSTANTS.breakDistanceM * 0.85
    : RABIOLA_SNAG_CONSTANTS.engageDistanceM;

  const m = findSweptPolylineCrossing(
    cutterPositions,
    options?.cutterPrevPositions,
    cutterStartNode,
    cutterNodeCount,
    targetRabPositions,
    options?.targetRabPrevPositions,
    0,
    targetRabCount,
    0.08,
    0.995,
    0.06,
    0.985,
    maxDist,
  );

  if (!m || m.dist > maxDist) {
    pair.active = false;
    pair.friction = Math.max(0, pair.friction - 0.5 * dt);
    pair.elapsedSec = 0;
    pair.hasPrev = false;
    pair.contactPhase = 'sliding';
    pair.caughtLoopParam = null;
    pair.hasSecondaryPin = false;
    return {
      active: false,
      picotada: false,
      paramU: pair.sTargetRab,
      contactPoint: pair.contactPoint,
      rabiolaPin: null,
      contactPhase: 'sliding',
    };
  }

  const wasActive = pair.active;
  pair.active = true;
  pair.elapsedSec += dt;
  const blend = 1 - Math.exp(-11 * dt);
  if (!wasActive) {
    pair.sCutter = m.paramA;
    pair.sTargetRab = m.paramB;
    pair.caughtLoopParam = null;
    pair.contactPhase = 'sliding';
  } else {
    pair.sCutter += (m.paramA - pair.sCutter) * blend;
  }

  // Secondary contact point along rabiola
  const secondaryMatch = findSecondaryPolylineCrossing(
    cutterPositions,
    cutterStartNode,
    cutterNodeCount,
    targetRabPositions,
    0,
    targetRabCount,
    m.paramA,
    m.paramB,
    0.12,
    0.14,
    0.08,
    0.96,
    0.06,
    0.985,
    RABIOLA_SNAG_CONSTANTS.engageDistanceM * 1.12,
  );

  const fitinhaU = findNearestFitinhaAnchorU(m.paramB, options?.rabiolaAnchorUs);
  if (fitinhaU !== null && pair.elapsedSec >= 0.06) {
    pair.caughtLoopParam = fitinhaU;
  } else if (
    pair.caughtLoopParam === null &&
    pair.elapsedSec >= 0.22 &&
    (cutterKite.isPulling || targetKite.isPulling)
  ) {
    pair.caughtLoopParam = clamp(m.paramB, 0.06, 0.98);
  }

  if (secondaryMatch) {
    pair.contactPhase = 'caught_two_points';
  } else if (
    fitinhaU !== null &&
    pair.caughtLoopParam != null &&
    Math.abs(pair.caughtLoopParam - fitinhaU) < 0.025
  ) {
    pair.contactPhase = 'caught_fitinha';
  } else if (pair.caughtLoopParam != null) {
    pair.contactPhase = 'caught_volta';
  } else {
    pair.contactPhase = 'sliding';
  }

  const catchPull =
    pair.contactPhase === 'sliding'
      ? 0
      : pair.contactPhase === 'caught_fitinha'
        ? 0.62
        : 0.45;
  const caughtTargetU =
    pair.caughtLoopParam != null
      ? m.paramB + (pair.caughtLoopParam - m.paramB) * catchPull
      : m.paramB;
  pair.sTargetRab += (caughtTargetU - pair.sTargetRab) * (1 - Math.exp(-8.5 * dt));

  const pt = {
    x: (m.ptA.x + m.ptB.x) * 0.5,
    y: (m.ptA.y + m.ptB.y) * 0.5,
    z: (m.ptA.z + m.ptB.z) * 0.5,
  };
  const relMove = pair.hasPrev
    ? Math.hypot(
        pt.x - pair.prevPoint.x,
        pt.y - pair.prevPoint.y,
        pt.z - pair.prevPoint.z,
      ) / Math.max(0.004, dt)
    : 0.4;
  const relKite = Math.hypot(
    cutterKite.vx - targetKite.vx,
    cutterKite.vy - targetKite.vy,
    cutterKite.vz - targetKite.vz,
  );
  const slideSpeed = relMove + relKite * 0.45;
  pair.prevPoint = pt;
  pair.contactPoint = pt;
  pair.hasPrev = true;

  let nx = m.dirA.y * m.dirB.z - m.dirA.z * m.dirB.y;
  let ny = m.dirA.z * m.dirB.x - m.dirA.x * m.dirB.z;
  let nz = m.dirA.x * m.dirB.y - m.dirA.y * m.dirB.x;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  const tangleTightness = clamp(0.4 + pair.friction * 0.55 + (secondaryMatch ? 0.14 : 0), 0.35, 0.98);

  const rabiolaPin: RabiolaSnagPin = {
    paramU: pair.sTargetRab,
    contactPoint: pt,
    hookNormal: { x: -nx, y: -ny, z: -nz },
    hookOffset: 0.1,
    strength: pair.contactPhase === 'sliding' ? 0.65 : 0.94,
    lineTangent: { ...m.dirA },
    tangleTightness,
  };
  const cutterPin: LineCruzoPin = {
    paramU: pair.sCutter,
    contactPoint: pt,
    hookNormal: { x: nx, y: ny, z: nz },
    hookOffset: 0.08,
    strength: pair.contactPhase === 'sliding' ? 0.32 : 0.48,
    softBend: true,
  };

  const rabiolaPins: RabiolaSnagPin[] = [rabiolaPin];
  const cutterPins: LineCruzoPin[] = [cutterPin];

  if (secondaryMatch) {
    pair.hasSecondaryPin = true;
    pair.sCutter2 = secondaryMatch.paramA;
    pair.sTargetRab2 = secondaryMatch.paramB;
    const pt2 = {
      x: (secondaryMatch.ptA.x + secondaryMatch.ptB.x) * 0.5,
      y: (secondaryMatch.ptA.y + secondaryMatch.ptB.y) * 0.5,
      z: (secondaryMatch.ptA.z + secondaryMatch.ptB.z) * 0.5,
    };
    pair.contactPoint2 = pt2;
    rabiolaPins.push({
      paramU: pair.sTargetRab2,
      contactPoint: pt2,
      hookNormal: { x: -nx, y: -ny, z: -nz },
      hookOffset: 0.08,
      strength: 0.86,
      lineTangent: { ...m.dirA },
      tangleTightness,
    });
    cutterPins.push({
      paramU: pair.sCutter2,
      contactPoint: pt2,
      hookNormal: { x: nx, y: ny, z: nz },
      hookOffset: 0.06,
      strength: 0.42,
      softBend: true,
    });
  } else {
    pair.hasSecondaryPin = false;
  }

  // Mutual tension and drag feedback while snagged
  const snagFactor = clamp(1 - m.dist / RABIOLA_SNAG_CONSTANTS.breakDistanceM, 0.25, 1.0);
  const catchLoad = pair.contactPhase === 'caught_two_points' ? 1.25 : pair.contactPhase === 'sliding' ? 0.65 : 1.0;
  cutterKite.vx *= Math.exp(-0.95 * snagFactor * catchLoad * dt);
  cutterKite.vz *= Math.exp(-0.95 * snagFactor * catchLoad * dt);
  cutterKite.tension = clamp(Math.max(cutterKite.tension, 0.36 * snagFactor), 0.04, 1.0);
  targetKite.vx *= Math.exp(-1.1 * snagFactor * catchLoad * dt);
  targetKite.vz *= Math.exp(-1.1 * snagFactor * catchLoad * dt);
  targetKite.tension = clamp(Math.max(targetKite.tension, 0.42 * snagFactor), 0.04, 1.0);

  const strongPull =
    (cutterKite.isPulling && cutterKite.tension >= 0.56) ||
    (targetKite.isPulling && targetKite.tension >= 0.65);

  if (pair.elapsedSec >= 0.2 && (strongPull || slideSpeed >= 1.4)) {
    const spec = getLineTypeSpec(cutterLineId);
    const catchBoost =
      pair.contactPhase === 'caught_two_points'
        ? 1.25
        : pair.contactPhase === 'caught_fitinha'
          ? 1.15
          : pair.contactPhase === 'caught_volta'
            ? 1.0
            : 0.55;
    const rate =
      0.34 *
      spec.cutPower *
      spec.frictionGrip *
      clamp(0.45 + slideSpeed * 0.3, 0.45, 2.1) *
      (strongPull ? 1.55 : 0.55) *
      catchBoost;
    const maxFric = strongPull ? 1.0 : 0.55;
    pair.friction = Math.min(maxFric, pair.friction + rate * dt);
  } else {
    pair.friction = Math.max(0, pair.friction - 0.25 * dt);
  }

  const isCaught = pair.contactPhase !== 'sliding' || pair.caughtLoopParam !== null;
  const picotada =
    pair.elapsedSec >= 0.48 && isCaught && strongPull && pair.friction >= 0.7;

  if (picotada) {
    const outParam = clamp(pair.caughtLoopParam ?? pair.sTargetRab, 0.06, 0.985);
    const sLen = Math.hypot(-m.dirA.z, m.dirA.x) || 1;
    const shearDir: Vec3 = {
      x: (-m.dirA.z / sLen) || 0.7,
      y: 0.16,
      z: (m.dirA.x / sLen) || 0.7,
    };
    pair.active = false;
    pair.friction = 0;
    pair.elapsedSec = 0;
    pair.hasPrev = false;
    pair.contactPhase = 'sliding';
    pair.caughtLoopParam = null;
    pair.hasSecondaryPin = false;
    pair.cooldownTimer = 1.6;
    return {
      active: false,
      picotada: true,
      paramU: outParam,
      contactPoint: pt,
      rabiolaPin: null,
      contactPhase: 'caught_fitinha',
      shearDir,
    };
  }

  return {
    active: true,
    picotada: false,
    paramU: pair.sTargetRab,
    contactPoint: pt,
    rabiolaPin,
    rabiolaPins,
    cutterPin,
    cutterPins,
    contactPhase: pair.contactPhase,
  };
}

// === MULTI-CRUZO & MULTI-APARADA (SIMULTANEOUS LINE CROSSINGS & HOOKED KITES) ===

export const MAX_SIMULTANEOUS_CRUZO_SLOTS = 8;
export const MAX_SIMULTANEOUS_APARO_SLOTS = 6;

export interface MultiCruzoState {
  slots: CruzoContactState[];
  cooldowns: Map<string, number>;
}

export interface MultiCruzoBotCutEvent {
  botId: string;
  cutParamPlayer: number;
  cutParamBot: number;
  cutPoint: Vec3;
}

export interface MultiCruzoResult {
  primary: CruzoStepResult;
  activeCount: number;
  engagedBotIds: string[];
  playerPins: LineCruzoPin[];
  botPinsById: Map<string, LineCruzoPin | LineCruzoPin[]>;
  botCutEvents: MultiCruzoBotCutEvent[];
  playerCut: boolean;
  playerCutParam: number | null;
}

export function createInitialMultiCruzoState(): MultiCruzoState {
  const slots: CruzoContactState[] = [];
  for (let i = 0; i < MAX_SIMULTANEOUS_CRUZO_SLOTS; i++) {
    slots.push(createInitialCruzoState());
  }
  return {
    slots,
    cooldowns: new Map(),
  };
}

export function resetMultiCruzoState(multi: MultiCruzoState): void {
  for (let i = 0; i < multi.slots.length; i++) {
    resetCruzoState(multi.slots[i]);
    multi.slots[i].cooldownTimer = 0;
  }
  multi.cooldowns.clear();
}

const _multiCruzoSingleCandScratch: CruzoStepCandidate[] = [];
const _multiCruzoEngagedSetScratch = new Set<string>();

export function stepMultiCruzoSystem(
  multi: MultiCruzoState,
  playerKite: KitePhysicsState,
  playerLinePos: Float32Array,
  playerStartNode: number,
  playerNodeCount: number,
  playerLineId: string,
  candidates: readonly CruzoStepCandidate[],
  dt: number,
  botDurabilityOverrides?: Record<string, number>,
  snagExclusions?: ReadonlyMap<string, LineContactExclusion>,
  options?: StepCruzoOptions,
): MultiCruzoResult {
  if (dt > 0 && multi.cooldowns.size > 0) {
    for (const [id, cd] of multi.cooldowns) {
      if (cd <= dt) multi.cooldowns.delete(id);
      else multi.cooldowns.set(id, cd - dt);
    }
  }

  const playerPins: LineCruzoPin[] = [];
  const botPinsById = new Map<string, LineCruzoPin | LineCruzoPin[]>();
  const engagedBotIds: string[] = [];
  const botCutEvents: MultiCruzoBotCutEvent[] = [];
  let playerCut = false;
  let playerCutParam: number | null = null;
  let playerCutEvent: {
    botId: string;
    cutParamPlayer: number;
    cutParamBot: number;
    cutPoint: Vec3;
    playerCutProgress: number;
  } | null = null;
  let primary: CruzoStepResult = {
    active: false,
    engagedBotId: null,
    playerPin: null,
    botPin: null,
    botCut: false,
    playerCut: false,
    botCutProgress: 0,
    playerCutProgress: 0,
    cutParamPlayer: null,
    cutParamBot: null,
    cutPoint: null,
  };

  if (playerKite.mode !== 'flying' || dt <= 0) {
    for (let i = 0; i < multi.slots.length; i++) {
      resetCruzoState(multi.slots[i]);
    }
    return {
      primary,
      activeCount: 0,
      engagedBotIds,
      playerPins,
      botPinsById,
      botCutEvents,
      playerCut: false,
      playerCutParam: null,
    };
  }

  _multiCruzoEngagedSetScratch.clear();

  // 1. Step existing active cruzo slots independently against their own bot
  for (let s = 0; s < multi.slots.length; s++) {
    const slot = multi.slots[s];
    slot.cooldownTimer = 0;
    if (!slot.active || !slot.botId) continue;
    const cand = candidates.find((c) => c.botId === slot.botId && c.botKite.mode === 'flying');
    if (!cand) {
      resetCruzoState(slot);
      continue;
    }
    _multiCruzoSingleCandScratch.length = 1;
    _multiCruzoSingleCandScratch[0] = cand;
    const res = stepCruzoSystem(
      slot,
      playerKite,
      playerLinePos,
      playerStartNode,
      playerNodeCount,
      playerLineId,
      _multiCruzoSingleCandScratch,
      dt,
      botDurabilityOverrides,
      snagExclusions,
      options,
    );
    slot.cooldownTimer = 0;

    if (res.botCut && res.engagedBotId) {
      multi.cooldowns.set(res.engagedBotId, 0.9);
      botCutEvents.push({
        botId: res.engagedBotId,
        cutParamPlayer: res.cutParamPlayer ?? 0.5,
        cutParamBot: res.cutParamBot ?? 0.5,
        cutPoint: res.cutPoint ?? { ...slot.contactPoint },
      });
    } else if (res.playerCut) {
      const winnerId = res.engagedBotId ?? cand.botId;
      multi.cooldowns.set(winnerId, 0.9);
      if (!playerCut) {
        playerCut = true;
        playerCutParam = res.cutParamPlayer ?? 0.5;
        playerCutEvent = {
          botId: winnerId,
          cutParamPlayer: res.cutParamPlayer ?? 0.5,
          cutParamBot: res.cutParamBot ?? 0.5,
          cutPoint: res.cutPoint ?? { ...slot.contactPoint },
          playerCutProgress: res.playerCutProgress,
        };
      }
      if (!primary.active && !primary.botCut) {
        primary = res;
      }
    } else if (res.active && res.engagedBotId) {
      _multiCruzoEngagedSetScratch.add(res.engagedBotId);
      engagedBotIds.push(res.engagedBotId);
      if (res.playerPins && res.playerPins.length > 0) {
        for (let k = 0; k < res.playerPins.length; k++) playerPins.push(res.playerPins[k]);
      } else if (res.playerPin) {
        playerPins.push(res.playerPin);
      }
      if (res.botPins && res.botPins.length > 1) {
        botPinsById.set(res.engagedBotId, res.botPins);
      } else if (res.botPin) {
        botPinsById.set(res.engagedBotId, res.botPin);
      }
      if (!primary.active || res.botCutProgress >= primary.botCutProgress) {
        primary = res;
      }
    }
  }

  // 2. Engage any additional unengaged opponent lines crossing ANY valid segment of the player's line
  for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
    const cand = candidates[cIdx];
    if (cand.botKite.mode !== 'flying') continue;
    if (_multiCruzoEngagedSetScratch.has(cand.botId)) continue;
    if ((multi.cooldowns.get(cand.botId) ?? 0) > 0) continue;

    let freeSlot: CruzoContactState | null = null;
    for (let s = 0; s < multi.slots.length; s++) {
      if (!multi.slots[s].active) {
        freeSlot = multi.slots[s];
        break;
      }
    }
    if (!freeSlot) break;

    freeSlot.cooldownTimer = 0;
    _multiCruzoSingleCandScratch.length = 1;
    _multiCruzoSingleCandScratch[0] = cand;
    const res = stepCruzoSystem(
      freeSlot,
      playerKite,
      playerLinePos,
      playerStartNode,
      playerNodeCount,
      playerLineId,
      _multiCruzoSingleCandScratch,
      dt,
      botDurabilityOverrides,
      snagExclusions,
      options,
    );
    freeSlot.cooldownTimer = 0;

    if (res.botCut && res.engagedBotId) {
      multi.cooldowns.set(res.engagedBotId, 0.9);
      botCutEvents.push({
        botId: res.engagedBotId,
        cutParamPlayer: res.cutParamPlayer ?? 0.5,
        cutParamBot: res.cutParamBot ?? 0.5,
        cutPoint: res.cutPoint ?? { ...freeSlot.contactPoint },
      });
    } else if (res.playerCut) {
      const winnerId = res.engagedBotId ?? cand.botId;
      multi.cooldowns.set(winnerId, 0.9);
      if (!playerCut) {
        playerCut = true;
        playerCutParam = res.cutParamPlayer ?? 0.5;
        playerCutEvent = {
          botId: winnerId,
          cutParamPlayer: res.cutParamPlayer ?? 0.5,
          cutParamBot: res.cutParamBot ?? 0.5,
          cutPoint: res.cutPoint ?? { ...freeSlot.contactPoint },
          playerCutProgress: res.playerCutProgress,
        };
      }
      if (!primary.active && !primary.botCut) {
        primary = res;
      }
    } else if (res.active && res.engagedBotId) {
      _multiCruzoEngagedSetScratch.add(res.engagedBotId);
      engagedBotIds.push(res.engagedBotId);
      if (res.playerPins && res.playerPins.length > 0) {
        for (let k = 0; k < res.playerPins.length; k++) playerPins.push(res.playerPins[k]);
      } else if (res.playerPin) {
        playerPins.push(res.playerPin);
      }
      if (res.botPins && res.botPins.length > 1) {
        botPinsById.set(res.engagedBotId, res.botPins);
      } else if (res.botPin) {
        botPinsById.set(res.engagedBotId, res.botPin);
      }
      if (!primary.active) {
        primary = res;
      }
    }
  }

  if (botCutEvents.length > 0 && !primary.botCut) {
    const first = botCutEvents[0];
    primary = {
      ...primary,
      engagedBotId: primary.engagedBotId ?? first.botId,
      botCut: true,
      cutParamPlayer: first.cutParamPlayer,
      cutParamBot: first.cutParamBot,
      cutPoint: first.cutPoint,
    };
  }
  if (playerCutEvent && !primary.playerCut) {
    primary = {
      ...primary,
      engagedBotId: primary.engagedBotId ?? playerCutEvent.botId,
      playerCut: true,
      playerCutProgress: Math.max(primary.playerCutProgress, playerCutEvent.playerCutProgress),
      cutParamPlayer: primary.botCut ? primary.cutParamPlayer : playerCutEvent.cutParamPlayer,
      cutParamBot: primary.botCut ? primary.cutParamBot : playerCutEvent.cutParamBot,
      cutPoint: primary.botCut ? primary.cutPoint : playerCutEvent.cutPoint,
    };
  }

  return {
    primary,
    activeCount: engagedBotIds.length,
    engagedBotIds,
    playerPins,
    botPinsById,
    botCutEvents,
    playerCut,
    playerCutParam,
  };
}

export interface MultiRabiolaSnagState {
  slots: RabiolaSnagState[];
  cooldowns: Map<string, number>;
}

export interface MultiRabiolaSnagResult {
  primary: RabiolaSnagResult;
  activeCount: number;
  hookedNames: string[];
  hookedCutIds: Set<string>;
  hookedBotIds: Set<string>;
  slotAttachByCutId: Map<string, RabiolaSnagState>;
  playerPins: LineCruzoPin[];
  rabiolaPinsByTargetId: Map<string, RabiolaSnagPin | RabiolaSnagPin[]>;
  aparoCapturedCutIds: string[];
  slicedFreeCutIds: string[];
  cutVoadaSliceEvents: CutVoadaSliceEvent[];
  snagBotCutEvents: Array<{ botId: string; cutParam: number; slotIndex: number }>;
  rabiolaPicotadaEvents: Array<{ targetId: string; paramU: number; point: Vec3 | null; shearDir?: Vec3 | null }>;
  durabilityOverrideByBotId: Record<string, number>;
  maxSliceProgress: number;
  /** Peso extra somado de pipas aparadas penduradas na rabiola do jogador/bot. */
  extraHangingWeight: number;
}

export function createInitialMultiRabiolaSnagState(): MultiRabiolaSnagState {
  const slots: RabiolaSnagState[] = [];
  for (let i = 0; i < MAX_SIMULTANEOUS_APARO_SLOTS; i++) {
    slots.push(createInitialRabiolaSnagState());
  }
  return {
    slots,
    cooldowns: new Map(),
  };
}

export function resetMultiRabiolaSnagState(multi: MultiRabiolaSnagState): void {
  for (let i = 0; i < multi.slots.length; i++) {
    resetRabiolaSnagState(multi.slots[i]);
    multi.slots[i].cooldownTimer = 0;
  }
  multi.cooldowns.clear();
}

export function transferMultiSnagToCutKite(
  multi: MultiRabiolaSnagState,
  cut: CutKiteEntityState,
  playerPos?: Vec3,
  options?: {
    sourceBotId?: string | null;
    attachModeOverride?: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line';
    sLineOverride?: number;
    sRabiolaOverride?: number;
    contactPoint?: Vec3;
    preferredSlotIndex?: number;
  },
): RabiolaSnagState | null {
  let targetSlot: RabiolaSnagState | null = null;
  if (
    options?.preferredSlotIndex !== undefined &&
    options.preferredSlotIndex >= 0 &&
    options.preferredSlotIndex < multi.slots.length
  ) {
    targetSlot = multi.slots[options.preferredSlotIndex];
  }
  if (!targetSlot && options?.sourceBotId) {
    targetSlot =
      multi.slots.find(
        (s) => s.active && s.mode === 'bot_flying' && s.targetId === options.sourceBotId,
      ) ?? null;
  }
  if (!targetSlot) {
    targetSlot = multi.slots.find((s) => !s.active) ?? null;
  }
  if (!targetSlot) return null;

  if (options?.contactPoint) {
    targetSlot.contactPoint = { ...options.contactPoint };
  }
  transferSnagToCutKite(
    targetSlot,
    cut,
    playerPos,
    options?.attachModeOverride,
    options?.sLineOverride,
    options?.sRabiolaOverride,
  );
  return targetSlot;
}

const _multiSnagSingleCandScratch: RabiolaSnagCandidate[] = [];
const _multiSnagDummyCruzo = createInitialCruzoState();
const _multiSnagActiveIdsScratch = new Set<string>();

export function stepMultiRabiolaSnagSystem(
  multi: MultiRabiolaSnagState,
  playerKite: KitePhysicsState,
  playerLinePos: Float32Array,
  playerStartNode: number,
  playerNodeCount: number,
  playerLineId: string,
  candidates: readonly RabiolaSnagCandidate[],
  dt: number,
  options?: StepRabiolaSnagOptions,
): MultiRabiolaSnagResult {
  if (dt > 0 && multi.cooldowns.size > 0) {
    for (const [id, cd] of multi.cooldowns) {
      if (cd <= dt) multi.cooldowns.delete(id);
      else multi.cooldowns.set(id, cd - dt);
    }
  }

  const playerPins: LineCruzoPin[] = [];
  const rabiolaPinsByTargetId = new Map<string, RabiolaSnagPin | RabiolaSnagPin[]>();
  const hookedNames: string[] = [];
  const hookedCutIds = new Set<string>();
  const hookedBotIds = new Set<string>();
  const slotAttachByCutId = new Map<string, RabiolaSnagState>();
  const aparoCapturedCutIds: string[] = [];
  const slicedFreeCutIds: string[] = [];
  const cutVoadaSliceEvents: CutVoadaSliceEvent[] = [];
  const snagBotCutEvents: Array<{ botId: string; cutParam: number; slotIndex: number }> = [];
  const rabiolaPicotadaEvents: Array<{ targetId: string; paramU: number; point: Vec3 | null; shearDir?: Vec3 | null }> = [];
  const durabilityOverrideByBotId: Record<string, number> = {};
  let maxSliceProgress = 0;

  let primary: RabiolaSnagResult = {
    active: false,
    mode: null,
    targetId: null,
    targetName: null,
    playerPin: null,
    rabiolaPin: null,
    aparoProgress: 0,
    sliceProgress: 0,
    remainingSec: 0,
    aparoCapturedCutId: null,
    slicedFreeCutId: null,
    cutVoadaSliceEvent: null,
    snagBotCutId: null,
    justReleased: false,
    durabilityOverrideBotId: null,
    durabilityOverrideMult: 1.0,
  };

  if (playerKite.mode !== 'flying' || dt <= 0) {
    for (let i = 0; i < multi.slots.length; i++) {
      resetRabiolaSnagState(multi.slots[i]);
    }
    return {
      primary,
      activeCount: 0,
      hookedNames,
      hookedCutIds,
      hookedBotIds,
      slotAttachByCutId,
      playerPins,
      rabiolaPinsByTargetId,
      aparoCapturedCutIds,
      slicedFreeCutIds,
      cutVoadaSliceEvents,
      snagBotCutEvents,
      rabiolaPicotadaEvents,
      durabilityOverrideByBotId,
      maxSliceProgress: 0,
      extraHangingWeight: 0,
    };
  }

  _multiSnagActiveIdsScratch.clear();

  // 1. Step every active slot independently
  for (let s = 0; s < multi.slots.length; s++) {
    const slot = multi.slots[s];
    slot.cooldownTimer = 0;
    if (!slot.active || !slot.targetId) continue;

    const cand = candidates.find(
      (c) =>
        c.targetId === slot.targetId &&
        c.mode === slot.mode &&
        (c.mode === 'bot_flying' ? c.botKite.mode === 'flying' : !c.cutKite.collected),
    );
    if (!cand) {
      resetRabiolaSnagState(slot);
      continue;
    }

    _multiSnagSingleCandScratch.length = 1;
    _multiSnagSingleCandScratch[0] = cand;
    const res = stepRabiolaSnagSystem(
      slot,
      _multiSnagDummyCruzo,
      playerKite,
      playerLinePos,
      playerStartNode,
      playerNodeCount,
      playerLineId,
      _multiSnagSingleCandScratch,
      dt,
      options,
    );
    slot.cooldownTimer = 0;

    if (res.aparoCapturedCutId) {
      aparoCapturedCutIds.push(res.aparoCapturedCutId);
    } else if (res.slicedFreeCutId) {
      multi.cooldowns.set(res.slicedFreeCutId, 0.75);
      slicedFreeCutIds.push(res.slicedFreeCutId);
      if (res.cutVoadaSliceEvent) {
        cutVoadaSliceEvents.push(res.cutVoadaSliceEvent);
      }
    } else if (res.snagBotCutId) {
      snagBotCutEvents.push({
        botId: res.snagBotCutId,
        cutParam: res.snagBotCutParam ?? 0.96,
        slotIndex: s,
      });
      _multiSnagActiveIdsScratch.add(res.snagBotCutId);
      hookedBotIds.add(res.snagBotCutId);
      if (res.playerPins && res.playerPins.length > 0) {
        for (let k = 0; k < res.playerPins.length; k++) playerPins.push(res.playerPins[k]);
      } else if (res.playerPin) {
        playerPins.push(res.playerPin);
      }
      if (res.rabiolaPins && res.rabiolaPins.length > 1) {
        rabiolaPinsByTargetId.set(res.snagBotCutId, res.rabiolaPins);
      } else if (res.rabiolaPin) {
        rabiolaPinsByTargetId.set(res.snagBotCutId, res.rabiolaPin);
      }
    } else if (res.rabiolaPicotadaTargetId) {
      multi.cooldowns.set(res.rabiolaPicotadaTargetId, 0.85);
      rabiolaPicotadaEvents.push({
        targetId: res.rabiolaPicotadaTargetId,
        paramU: res.rabiolaPicotadaParamU ?? 0.5,
        point: res.rabiolaPicotadaPoint ?? null,
        shearDir: res.rabiolaPicotadaShearDir ?? null,
      });
    } else if (res.justReleased && cand.targetId) {
      multi.cooldowns.set(cand.targetId, RABIOLA_SNAG_CONSTANTS.reSnagCooldownSec);
    } else if (res.active && res.targetId) {
      _multiSnagActiveIdsScratch.add(res.targetId);
      if (res.targetName) hookedNames.push(res.targetName);
      if (res.mode === 'cut_voada') {
        hookedCutIds.add(res.targetId);
        slotAttachByCutId.set(res.targetId, slot);
      } else {
        hookedBotIds.add(res.targetId);
      }
      if (res.playerPins && res.playerPins.length > 0) {
        for (let k = 0; k < res.playerPins.length; k++) playerPins.push(res.playerPins[k]);
      } else if (res.playerPin) {
        playerPins.push(res.playerPin);
      }
      if (res.rabiolaPins && res.rabiolaPins.length > 1) {
        rabiolaPinsByTargetId.set(res.targetId, res.rabiolaPins);
      } else if (res.rabiolaPin) {
        rabiolaPinsByTargetId.set(res.targetId, res.rabiolaPin);
      }
      if (res.durabilityOverrideBotId) {
        durabilityOverrideByBotId[res.durabilityOverrideBotId] = res.durabilityOverrideMult;
      }
      const sp = res.sliceProgress ?? 0;
      if (sp > maxSliceProgress) maxSliceProgress = sp;
      if (!primary.active || (res.mode === 'cut_voada' && primary.mode !== 'cut_voada')) {
        primary = res;
      }
    }
  }

  // 2. Scan remaining unhooked candidates so multiple crossed kites hook cleanly into free slots
  for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
    const cand = candidates[cIdx];
    if (_multiSnagActiveIdsScratch.has(cand.targetId)) continue;
    if ((multi.cooldowns.get(cand.targetId) ?? 0) > 0) continue;
    if (cand.mode === 'bot_flying' && cand.botKite.mode !== 'flying') continue;
    if (cand.mode === 'cut_voada' && (cand.cutKite.collected || cand.cutKite.hasLanded)) continue;

    let freeSlot: RabiolaSnagState | null = null;
    for (let s = 0; s < multi.slots.length; s++) {
      if (!multi.slots[s].active) {
        freeSlot = multi.slots[s];
        break;
      }
    }
    if (!freeSlot) break;

    freeSlot.cooldownTimer = 0;
    _multiSnagSingleCandScratch.length = 1;
    _multiSnagSingleCandScratch[0] = cand;
    const res = stepRabiolaSnagSystem(
      freeSlot,
      _multiSnagDummyCruzo,
      playerKite,
      playerLinePos,
      playerStartNode,
      playerNodeCount,
      playerLineId,
      _multiSnagSingleCandScratch,
      dt,
      options,
    );
    freeSlot.cooldownTimer = 0;

    if (res.active && res.targetId) {
      _multiSnagActiveIdsScratch.add(res.targetId);
      if (res.targetName) hookedNames.push(res.targetName);
      if (res.mode === 'cut_voada') {
        hookedCutIds.add(res.targetId);
        slotAttachByCutId.set(res.targetId, freeSlot);
      } else {
        hookedBotIds.add(res.targetId);
      }
      if (res.playerPins && res.playerPins.length > 0) {
        for (let k = 0; k < res.playerPins.length; k++) playerPins.push(res.playerPins[k]);
      } else if (res.playerPin) {
        playerPins.push(res.playerPin);
      }
      if (res.rabiolaPins && res.rabiolaPins.length > 1) {
        rabiolaPinsByTargetId.set(res.targetId, res.rabiolaPins);
      } else if (res.rabiolaPin) {
        rabiolaPinsByTargetId.set(res.targetId, res.rabiolaPin);
      }
      const sp = res.sliceProgress ?? 0;
      if (sp > maxSliceProgress) maxSliceProgress = sp;
      if (!primary.active) {
        primary = res;
      }
    }
  }

  let extraHangingWeight = 0;
  for (const [cutId, slot] of slotAttachByCutId) {
    let modelMass = 1.0;
    for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
      const c = candidates[cIdx];
      if (c.mode === 'cut_voada' && c.targetId === cutId) {
        const phys = getHookedKiteModelPhysics(c.cutKite.modelId, c.cutKite.customization, c.cutKite.kiteScale);
        modelMass = phys.mass * (0.85 + 0.15 * clamp((c.cutKite.kiteScale ?? 2.2) / 2.2, 0.7, 1.8));
        break;
      }
    }
    const embDrag = (slot.emboloteiraFactor ?? 0) * 0.35;
    if (slot.ownerAttachPoint === 'rabiola') {
      extraHangingWeight += HANGING_RABIOLA_WEIGHT * modelMass + embDrag;
    } else if (slot.attachMode === 'rabiola' || slot.attachMode === 'trailing_line') {
      extraHangingWeight += HANGING_RABIOLA_WEIGHT * 0.58 * modelMass + embDrag;
    } else {
      extraHangingWeight += HANGING_RABIOLA_WEIGHT * 0.42 * modelMass + embDrag;
    }
  }

  return {
    primary: {
      ...primary,
      aparoCapturedCutId: aparoCapturedCutIds[0] ?? primary.aparoCapturedCutId,
      slicedFreeCutId: slicedFreeCutIds[0] ?? primary.slicedFreeCutId,
      cutVoadaSliceEvent: cutVoadaSliceEvents[0] ?? primary.cutVoadaSliceEvent,
      sliceProgress: Math.max(maxSliceProgress, primary.sliceProgress ?? 0),
    },
    activeCount: hookedCutIds.size + hookedBotIds.size,
    hookedNames,
    hookedCutIds,
    hookedBotIds,
    slotAttachByCutId,
    playerPins,
    rabiolaPinsByTargetId,
    aparoCapturedCutIds,
    slicedFreeCutIds,
    cutVoadaSliceEvents,
    snagBotCutEvents,
    rabiolaPicotadaEvents,
    durabilityOverrideByBotId,
    maxSliceProgress,
    extraHangingWeight: Math.min(1.5, extraHangingWeight),
  };
}

// === INDEPENDENT FALLING LINE & RABIOLA PIECE COLLISION, APARO & XEPA ===

export interface DetachedPieceCarrier {
  id: string;
  kind: 'player' | 'bot';
  lineId: string;
  kite: KitePhysicsState;
  linePositions: Float32Array;
  prevLinePositions?: Float32Array;
  startNode: number;
  nodeCount: number;
  anchorPos: Vec3;
  isReelingIn?: boolean;
}

export interface DetachedLinePieceInteractable {
  id: string;
  lineId: string;
  colorHex: number;
  totalLengthMeters: number;
  positions: Float32Array;
  nodeCount: number;
  hasLanded: boolean;
  collected: boolean;
  hookedById?: string | null;
  hookParamPiece?: number;
  hookParamLine?: number;
  hookElapsed?: number;
  sliceStress?: number;
  unhookableById?: string | null;
  unhookableRemainingSec?: number;
}

export interface DetachedRabiolaPieceInteractable {
  id: string;
  totalLengthMeters: number;
  positions: Float32Array;
  prevPositions?: Float32Array;
  nodeCount: number;
  hasLanded: boolean;
  collected: boolean;
  hookedById?: string | null;
  hookParamPiece?: number;
  hookParamLine?: number;
  hookElapsed?: number;
  sliceStress?: number;
  unhookableById?: string | null;
  unhookableRemainingSec?: number;
}

export interface CapturedDetachedLinePieceEvent {
  pieceId: string;
  carrierId: string;
  carrierKind: 'player' | 'bot';
  lineId: string;
  colorHex: number;
  meters: number;
}

export interface CapturedDetachedRabiolaEvent {
  pieceId: string;
  carrierId: string;
  carrierKind: 'player' | 'bot';
  meters: number;
}

export interface SplitDetachedRabiolaEvent {
  pieceId: string;
  carrierId: string;
  paramU: number;
  shearDir: Vec3;
}

export interface SplitDetachedLinePieceEvent {
  pieceId: string;
  carrierId: string;
  paramU: number;
  shearDir: Vec3;
}

export interface DetachedPiecesInteractionResult {
  linePiecePins: Map<string, { point: Vec3; paramU: number }>;
  rabiolaPiecePins: Map<string, RabiolaSnagPin>;
  carrierPinsById: Map<string, LineCruzoPin>;
  capturedLinePieces: CapturedDetachedLinePieceEvent[];
  capturedRabiolas: CapturedDetachedRabiolaEvent[];
  splitRabiolas: SplitDetachedRabiolaEvent[];
  splitLinePieces: SplitDetachedLinePieceEvent[];
}

export function stepDetachedPiecesCollisionAndAparo(
  carriers: readonly DetachedPieceCarrier[],
  linePieces: readonly DetachedLinePieceInteractable[],
  rabiolaPieces: readonly DetachedRabiolaPieceInteractable[],
  dt: number,
): DetachedPiecesInteractionResult {
  const linePiecePins = new Map<string, { point: Vec3; paramU: number }>();
  const rabiolaPiecePins = new Map<string, RabiolaSnagPin>();
  const carrierPinsById = new Map<string, LineCruzoPin>();
  const capturedLinePieces: CapturedDetachedLinePieceEvent[] = [];
  const capturedRabiolas: CapturedDetachedRabiolaEvent[] = [];
  const splitRabiolas: SplitDetachedRabiolaEvent[] = [];
  const splitLinePieces: SplitDetachedLinePieceEvent[] = [];

  if (dt <= 0 || carriers.length === 0) {
    return {
      linePiecePins,
      rabiolaPiecePins,
      carrierPinsById,
      capturedLinePieces,
      capturedRabiolas,
      splitRabiolas,
      splitLinePieces,
    };
  }

  const carrierById = new Map<string, DetachedPieceCarrier>();
  for (let i = 0; i < carriers.length; i++) {
    const c = carriers[i];
    if (c.kite.mode === 'flying' && c.nodeCount >= 4) {
      carrierById.set(c.id, c);
    }
  }

  // 1. Detached severed line pieces: player or bot line can collide & aparar in 3D
  for (let i = 0; i < linePieces.length; i++) {
    const lp = linePieces[i];
    if (lp.collected || lp.nodeCount < 2) continue;

    let carrier = lp.hookedById ? carrierById.get(lp.hookedById) : undefined;
    if (!carrier) {
      lp.hookedById = null;
      if (lp.hasLanded) continue;

      let bestMatch: ClosestLineMatch | null = null;
      let bestCarrier: DetachedPieceCarrier | null = null;
      for (let cIdx = 0; cIdx < carriers.length; cIdx++) {
        const c = carriers[cIdx];
        if (c.kite.mode !== 'flying' || c.nodeCount < 4) continue;
        if (lp.unhookableById === c.id && (lp.unhookableRemainingSec ?? 0) > 0) continue;
        const m = findSweptPolylineCrossing(
          c.linePositions,
          c.prevLinePositions,
          c.startNode,
          c.nodeCount,
          lp.positions,
          undefined,
          0,
          lp.nodeCount,
          0.05,
          0.97,
          0.02,
          0.98,
          1.25,
        );
        if (m && m.dist <= 1.25 && (!bestMatch || m.dist < bestMatch.dist)) {
          bestMatch = m;
          bestCarrier = c;
        }
      }
      if (bestMatch && bestCarrier) {
        lp.hookedById = bestCarrier.id;
        lp.hookParamLine = bestMatch.paramA;
        lp.hookParamPiece = bestMatch.paramB;
        lp.hookElapsed = 0;
        lp.sliceStress = 0;
        lp.hasLanded = false;
        carrier = bestCarrier;
      }
    }

    if (!carrier) continue;

    lp.hookElapsed = (lp.hookElapsed ?? 0) + dt;
    const pullOrReel =
      Boolean(carrier.isReelingIn) ||
      carrier.kite.isPulling ||
      carrier.kite.reelVelocity > 0.15;
    const strongPull = carrier.kite.isPulling && carrier.kite.tension >= 0.65;
    const slideSpeed = pullOrReel ? 0.34 : 0.16;
    lp.hookParamLine = Math.max(0.06, (lp.hookParamLine ?? 0.5) - slideSpeed * dt);

    const lineSample = samplePolylineAtParam(
      carrier.linePositions,
      carrier.startNode,
      carrier.nodeCount,
      lp.hookParamLine,
    );
    const knotPt = lineSample.point;

    linePiecePins.set(lp.id, {
      point: { ...knotPt },
      paramU: lp.hookParamPiece ?? 0.5,
    });

    if (!carrierPinsById.has(carrier.id)) {
      carrierPinsById.set(carrier.id, {
        paramU: lp.hookParamLine,
        contactPoint: { ...knotPt },
        hookNormal: { x: 0, y: -1, z: 0 },
        hookOffset: 0.05,
        strength: 0.42,
        softBend: true,
      });
    }

    // Strong pull on a falling line piece slices it cleanly into two whole halves (zero meter inflation)
    if (strongPull && lp.totalLengthMeters >= 0.85 && lp.hookElapsed >= 0.25) {
      const lineSpec = getLineTypeSpec(carrier.lineId);
      lp.sliceStress = Math.min(1.0, (lp.sliceStress ?? 0) + 1.35 * lineSpec.cutPower * dt);
      if (lp.sliceStress >= 1.0) {
        const pieceU = clamp(lp.hookParamPiece ?? 0.5, 0.2, 0.8);
        lp.hookedById = null;
        lp.sliceStress = 0;
        splitLinePieces.push({
          pieceId: lp.id,
          carrierId: carrier.id,
          paramU: pieceU,
          shearDir: {
            x: -lineSample.tangent.z || 0.7,
            y: 0.12,
            z: lineSample.tangent.x || 0.7,
          },
        });
        continue;
      }
    } else {
      lp.sliceStress = Math.max(0, (lp.sliceStress ?? 0) - 0.65 * dt);
    }

    const distToAnchor = Math.hypot(
      knotPt.x - carrier.anchorPos.x,
      knotPt.y - (carrier.anchorPos.y + 1.1),
      knotPt.z - carrier.anchorPos.z,
    );
    if (
      lp.hookParamLine <= 0.11 ||
      distToAnchor <= 3.6 ||
      (lp.hookElapsed >= 1.45 && pullOrReel) ||
      lp.hookElapsed >= 2.8
    ) {
      lp.collected = true;
      lp.hookedById = null;
      capturedLinePieces.push({
        pieceId: lp.id,
        carrierId: carrier.id,
        carrierKind: carrier.kind,
        lineId: lp.lineId,
        colorHex: lp.colorHex,
        meters: lp.totalLengthMeters,
      });
    }
  }

  // 2. Detached severed rabiola pieces: real 3D line collision -> hook/xepa or 2-half picotada
  for (let i = 0; i < rabiolaPieces.length; i++) {
    const rp = rabiolaPieces[i];
    if (rp.collected || rp.nodeCount < 3) continue;

    let carrier = rp.hookedById ? carrierById.get(rp.hookedById) : undefined;
    if (!carrier) {
      rp.hookedById = null;
      if (rp.hasLanded) continue;

      let bestMatch: ClosestLineMatch | null = null;
      let bestCarrier: DetachedPieceCarrier | null = null;
      for (let cIdx = 0; cIdx < carriers.length; cIdx++) {
        const c = carriers[cIdx];
        if (c.kite.mode !== 'flying' || c.nodeCount < 4) continue;
        if (rp.unhookableById === c.id && (rp.unhookableRemainingSec ?? 0) > 0) continue;
        const m = findSweptPolylineCrossing(
          c.linePositions,
          c.prevLinePositions,
          c.startNode,
          c.nodeCount,
          rp.positions,
          rp.prevPositions,
          0,
          rp.nodeCount,
          0.05,
          0.97,
          0.05,
          0.95,
          1.25,
        );
        if (m && m.dist <= 1.25 && (!bestMatch || m.dist < bestMatch.dist)) {
          bestMatch = m;
          bestCarrier = c;
        }
      }
      if (bestMatch && bestCarrier) {
        rp.hookedById = bestCarrier.id;
        rp.hookParamLine = bestMatch.paramA;
        rp.hookParamPiece = bestMatch.paramB;
        rp.hookElapsed = 0;
        rp.sliceStress = 0;
        rp.hasLanded = false;
        carrier = bestCarrier;
      }
    }

    if (!carrier) continue;

    rp.hookElapsed = (rp.hookElapsed ?? 0) + dt;
    const pullOrReel =
      Boolean(carrier.isReelingIn) ||
      carrier.kite.reelVelocity > 0.15;
    const strongPull = carrier.kite.isPulling && carrier.kite.tension >= 0.65;
    // Only slide toward the player when actively reeling/pulling; otherwise stay hooked at contact point
    const slideSpeed = pullOrReel
      ? Math.max(0.24, Math.min(0.45, (carrier.kite.reelVelocity || 4.0) * 0.05))
      : carrier.kite.isPulling
        ? 0.12
        : 0.008;
    rp.hookParamLine = Math.max(0.02, (rp.hookParamLine ?? 0.5) - slideSpeed * dt);

    const lineSample = samplePolylineAtParam(
      carrier.linePositions,
      carrier.startNode,
      carrier.nodeCount,
      rp.hookParamLine,
    );
    const knotPt = lineSample.point;

    rabiolaPiecePins.set(rp.id, {
      paramU: rp.hookParamPiece ?? 0.5,
      contactPoint: { ...knotPt },
      hookNormal: { x: 0, y: 1, z: 0 },
      hookOffset: 0.08,
      strength: 0.92,
      lineTangent: { ...lineSample.tangent },
      tangleTightness: clamp(0.45 + rp.hookElapsed * 0.35, 0.45, 0.95),
    });

    if (!carrierPinsById.has(carrier.id)) {
      carrierPinsById.set(carrier.id, {
        paramU: rp.hookParamLine,
        contactPoint: { ...knotPt },
        hookNormal: { x: 0, y: -1, z: 0 },
        hookOffset: 0.06,
        strength: 0.45,
        softBend: true,
      });
    }

    // Strong pull on a falling rabiola cuts it into two whole halves
    if (strongPull && rp.totalLengthMeters >= 0.85 && rp.hookElapsed >= 0.28) {
      const lineSpec = getLineTypeSpec(carrier.lineId);
      rp.sliceStress = Math.min(1.0, (rp.sliceStress ?? 0) + 1.25 * lineSpec.cutPower * dt);
      if (rp.sliceStress >= 1.0) {
        const pieceU = clamp(rp.hookParamPiece ?? 0.5, 0.2, 0.8);
        rp.hookedById = null;
        rp.sliceStress = 0;
        splitRabiolas.push({
          pieceId: rp.id,
          carrierId: carrier.id,
          paramU: pieceU,
          shearDir: {
            x: -lineSample.tangent.z || 0.7,
            y: 0.12,
            z: lineSample.tangent.x || 0.7,
          },
        });
        continue;
      }
    } else {
      rp.sliceStress = Math.max(0, (rp.sliceStress ?? 0) - 0.65 * dt);
    }

    // Collect ONLY when reeled/brought within physical reach of the carrier (never midair on a timer)
    const distToAnchor = Math.hypot(
      knotPt.x - carrier.anchorPos.x,
      knotPt.y - (carrier.anchorPos.y + 1.1),
      knotPt.z - carrier.anchorPos.z,
    );
    if (
      distToAnchor <= 3.6 ||
      (rp.hookParamLine <= 0.07 && distToAnchor <= 5.5)
    ) {
      rp.collected = true;
      rp.hookedById = null;
      capturedRabiolas.push({
        pieceId: rp.id,
        carrierId: carrier.id,
        carrierKind: carrier.kind,
        meters: rp.totalLengthMeters,
      });
    }
  }

  return {
    linePiecePins,
    rabiolaPiecePins,
    carrierPinsById,
    capturedLinePieces,
    capturedRabiolas,
    splitRabiolas,
    splitLinePieces,
  };
}



