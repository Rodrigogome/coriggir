import { extractTreeSolidCapsules, type SolidCapsule } from './bambooPhysics';
import type { ForestKiteState } from './forestKites';
import {
  closestSegmentPair3D,
  isCutKiteSnagged,
  releaseCutKiteObstacleSnag,
  type CutKiteEntityState,
  type Vec3,
} from './kiteCruzo';
import type { WorldObstacleSnagIndex } from './obstacleSnag';
import type { MarimbaSpec } from './marimbaCatalog';
import type { BoxCollider, CylinderCollider, TreeSpec } from './types';

export const MARIMBA_ROPE_NODE_COUNT = 12;

export type MarimbaPhase =
  | 'idle'
  | 'charging'
  | 'flying'
  | 'snagged_target'
  | 'reeling';

export type MarimbaHookTargetKind =
  | 'trailing_line'
  | 'rabiola'
  | 'snagged_kite'
  | 'snagged_branch_line';

export type MarimbaHookSegmentKind =
  | 'main_line'
  | 'rabiola'
  | 'kite_body'
  | 'branch_line';

export interface MarimbaCharacterObstacle {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
}

export interface MarimbaCutKiteCandidate {
  cutState: CutKiteEntityState;
  trailingPositions?: Float32Array;
  trailingNodeCount?: number;
  rabiolaPositions?: Float32Array;
  rabiolaNodeCount?: number;
}

export interface MarimbaPhysicsState {
  phase: MarimbaPhase;
  chargeAlpha: number;
  throwAnimTimer: number;
  reelPhase: number;
  deployedLengthMeters: number;
  woundFillRatio: number;
  tipPos: Vec3;
  tipVel: Vec3;
  tipSpinAngle: number;
  nodePositions: Vec3[];
  hookedCutId: string | null;
  hookedForestKiteId: string | null;
  hookedKiteName: string | null;
  hookedTargetKind: MarimbaHookTargetKind | null;
  hookedSegmentKind: MarimbaHookSegmentKind | null;
  hookedParamU: number | null;
  hookAttachOffset: Vec3;
  lastBlockedKind: string | null;
  impactAudioCooldown: number;
  throwCooldown: number;
}

export interface StepMarimbaInput {
  spec: MarimbaSpec;
  handOrigin: Vec3;
  aimDir: Vec3;
  isChargingHeld: boolean;
  isReelingHeld: boolean;
  reelPulseTriggered: boolean;
  trees: readonly TreeSpec[];
  boxColliders: readonly BoxCollider[];
  cylinderColliders: readonly CylinderCollider[];
  characters?: readonly MarimbaCharacterObstacle[];
  cutKites?: readonly MarimbaCutKiteCandidate[];
  forestKites?: readonly ForestKiteState[];
  obstacleIndex?: WorldObstacleSnagIndex | null;
  groundHeightFn: (x: number, z: number) => number;
  dt: number;
}

export interface StepMarimbaResult {
  phase: MarimbaPhase;
  justHitObstacle: boolean;
  hitKind: 'character' | 'structure' | 'tree_wood' | 'ground' | null;
  justHookedKiteName: string | null;
  justHookedKind: MarimbaHookTargetKind | null;
  freedSnaggedCutKite: CutKiteEntityState | null;
  freedSnaggedForestKite: ForestKiteState | null;
  arrivedCutKite: CutKiteEntityState | null;
  arrivedForestKite: ForestKiteState | null;
  slippedOff: boolean;
  untangleProgressPct: number;
  statusMessage: string | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createZeroNodes(origin: Vec3): Vec3[] {
  const arr: Vec3[] = [];
  for (let i = 0; i < MARIMBA_ROPE_NODE_COUNT; i++) {
    arr.push({ x: origin.x, y: origin.y, z: origin.z });
  }
  return arr;
}

const prevRopeNodesMap = new WeakMap<MarimbaPhysicsState, Vec3[]>();

function getOrCopyPrevNodes(state: MarimbaPhysicsState): Vec3[] {
  let prev = prevRopeNodesMap.get(state);
  if (!prev || prev.length !== state.nodePositions.length) {
    prev = state.nodePositions.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    prevRopeNodesMap.set(state, prev);
  }
  return prev;
}

function syncPrevNodesFromCurrent(state: MarimbaPhysicsState): void {
  const prev = getOrCopyPrevNodes(state);
  for (let i = 0; i < state.nodePositions.length; i++) {
    prev[i].x = state.nodePositions[i].x;
    prev[i].y = state.nodePositions[i].y;
    prev[i].z = state.nodePositions[i].z;
  }
}

function samplePolylineAtU(pos: Float32Array, nodeCount: number, u: number): Vec3 {
  const safeN = Math.min(nodeCount, Math.floor(pos.length / 3));
  if (safeN <= 0) return { x: 0, y: 0, z: 0 };
  if (safeN === 1) return { x: pos[0], y: pos[1], z: pos[2] };
  const clampedU = clamp(u, 0, 1);
  const f = clampedU * (safeN - 1);
  const i0 = Math.min(safeN - 2, Math.max(0, Math.floor(f)));
  const i1 = i0 + 1;
  const frac = f - i0;
  const p0 = i0 * 3;
  const p1 = i1 * 3;
  return {
    x: pos[p0] + (pos[p1] - pos[p0]) * frac,
    y: pos[p0 + 1] + (pos[p1 + 1] - pos[p0 + 1]) * frac,
    z: pos[p0 + 2] + (pos[p1 + 2] - pos[p0 + 2]) * frac,
  };
}

function computePolylineLength(pos: Float32Array, nodeCount: number): number {
  const safeN = Math.min(nodeCount, Math.floor(pos.length / 3));
  if (safeN < 2) return 0;
  let total = 0;
  for (let i = 0; i < safeN - 1; i++) {
    const a = i * 3;
    const b = (i + 1) * 3;
    total += Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
  }
  return total;
}

export function createMarimbaPhysicsState(origin?: Vec3): MarimbaPhysicsState {
  const base = origin ?? { x: 0, y: 1.4, z: 0 };
  const state: MarimbaPhysicsState = {
    phase: 'idle',
    chargeAlpha: 0,
    throwAnimTimer: 0,
    reelPhase: 0,
    deployedLengthMeters: 0,
    woundFillRatio: 1,
    tipPos: { x: base.x, y: base.y, z: base.z },
    tipVel: { x: 0, y: 0, z: 0 },
    tipSpinAngle: 0,
    nodePositions: createZeroNodes(base),
    hookedCutId: null,
    hookedForestKiteId: null,
    hookedKiteName: null,
    hookedTargetKind: null,
    hookedSegmentKind: null,
    hookedParamU: null,
    hookAttachOffset: { x: 0, y: 0, z: 0 },
    lastBlockedKind: null,
    impactAudioCooldown: 0,
    throwCooldown: 0,
  };
  syncPrevNodesFromCurrent(state);
  return state;
}

export function resetMarimbaPhysicsState(state: MarimbaPhysicsState, origin?: Vec3): void {
  const base = origin ?? { x: 0, y: 1.4, z: 0 };
  state.phase = 'idle';
  state.chargeAlpha = 0;
  state.throwAnimTimer = 0;
  state.reelPhase = 0;
  state.deployedLengthMeters = 0;
  state.woundFillRatio = 1;
  state.tipPos.x = base.x;
  state.tipPos.y = base.y;
  state.tipPos.z = base.z;
  state.tipVel.x = 0;
  state.tipVel.y = 0;
  state.tipVel.z = 0;
  state.tipSpinAngle = 0;
  for (let i = 0; i < state.nodePositions.length; i++) {
    state.nodePositions[i].x = base.x;
    state.nodePositions[i].y = base.y;
    state.nodePositions[i].z = base.z;
  }
  state.hookedCutId = null;
  state.hookedForestKiteId = null;
  state.hookedKiteName = null;
  state.hookedTargetKind = null;
  state.hookedSegmentKind = null;
  state.hookedParamU = null;
  state.hookAttachOffset = { x: 0, y: 0, z: 0 };
  state.lastBlockedKind = null;
  state.impactAudioCooldown = 0;
  state.throwCooldown = 0;
  syncPrevNodesFromCurrent(state);
}

export function startMarimbaCharge(state: MarimbaPhysicsState): boolean {
  if (state.phase !== 'idle' || state.throwCooldown > 0) return false;
  state.phase = 'charging';
  state.chargeAlpha = 0.08;
  return true;
}

export function releaseMarimbaThrow(
  state: MarimbaPhysicsState,
  spec: MarimbaSpec,
  handOrigin: Vec3,
  aimDir: Vec3,
  playerVel?: Vec3,
): boolean {
  if (state.phase !== 'charging' && state.phase !== 'idle') return false;

  const power = state.phase === 'charging' ? clamp(state.chargeAlpha, 0.15, 1.0) : 0.55;
  const speed = spec.throwSpeedMps * (0.48 + 0.52 * power);

  // Add subtle ergonomic upward pitch lift so flat-horizon throws arc smoothly
  const rawX = aimDir.x;
  const rawY = aimDir.y + 0.19;
  const rawZ = aimDir.z;
  const len = Math.hypot(rawX, rawY, rawZ) || 1;
  const dx = rawX / len;
  const dy = rawY / len;
  const dz = rawZ / len;

  state.phase = 'flying';
  state.chargeAlpha = 0;
  state.throwAnimTimer = 0.34;
  state.hookedCutId = null;
  state.hookedForestKiteId = null;
  state.hookedKiteName = null;
  state.hookedTargetKind = null;
  state.hookedSegmentKind = null;
  state.hookedParamU = null;
  state.lastBlockedKind = null;

  state.tipPos.x = handOrigin.x + dx * 0.28;
  state.tipPos.y = handOrigin.y + dy * 0.28;
  state.tipPos.z = handOrigin.z + dz * 0.28;

  state.tipVel.x = dx * speed + (playerVel?.x ?? 0) * 0.32;
  state.tipVel.y = dy * speed + (playerVel?.y ?? 0) * 0.18;
  state.tipVel.z = dz * speed + (playerVel?.z ?? 0) * 0.32;

  for (let i = 0; i < state.nodePositions.length; i++) {
    const frac = i / (state.nodePositions.length - 1);
    state.nodePositions[i].x = handOrigin.x + (state.tipPos.x - handOrigin.x) * frac;
    state.nodePositions[i].y = handOrigin.y + (state.tipPos.y - handOrigin.y) * frac;
    state.nodePositions[i].z = handOrigin.z + (state.tipPos.z - handOrigin.z) * frac;
  }
  syncPrevNodesFromCurrent(state);
  state.deployedLengthMeters = Math.hypot(
    state.tipPos.x - handOrigin.x,
    state.tipPos.y - handOrigin.y,
    state.tipPos.z - handOrigin.z,
  );
  return true;
}

export function startMarimbaReel(state: MarimbaPhysicsState): boolean {
  if (state.phase === 'flying') {
    state.phase = 'reeling';
    return true;
  }
  return state.phase === 'snagged_target' || state.phase === 'reeling';
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): { distSq: number; cx: number; cy: number; cz: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  const t =
    abLenSq > 1e-8
      ? clamp(((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / abLenSq, 0, 1)
      : 0;
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return { distSq: dx * dx + dy * dy + dz * dz, cx, cy, cz };
}

interface CollisionResolution {
  hit: boolean;
  kind: 'character' | 'structure' | 'tree_wood' | 'ground' | null;
  nx: number;
  ny: number;
  nz: number;
}

function resolvePointAgainstObstacles(
  pt: Vec3,
  radius: number,
  trees: readonly TreeSpec[],
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  characters: readonly MarimbaCharacterObstacle[] | undefined,
  groundHeightFn: (x: number, z: number) => number,
  cachedCapsules?: SolidCapsule[],
): CollisionResolution {
  let hit = false;
  let kind: CollisionResolution['kind'] = null;
  let nx = 0;
  let ny = 1;
  let nz = 0;

  // 1. Box colliders (houses, walls, props)
  for (let i = 0; i < boxColliders.length; i++) {
    const b = boxColliders[i];
    if (
      pt.x < b.minX - radius ||
      pt.x > b.maxX + radius ||
      pt.y < b.minY - radius ||
      pt.y > b.maxY + radius ||
      pt.z < b.minZ - radius ||
      pt.z > b.maxZ + radius
    ) {
      continue;
    }
    const cx = clamp(pt.x, b.minX, b.maxX);
    const cy = clamp(pt.y, b.minY, b.maxY);
    const cz = clamp(pt.z, b.minZ, b.maxZ);
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    const dz = pt.z - cz;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq < radius * radius) {
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        nx = dx / d;
        ny = dy / d;
        nz = dz / d;
        pt.x = cx + nx * radius;
        pt.y = cy + ny * radius;
        pt.z = cz + nz * radius;
      } else {
        // Point fell strictly inside box: push out through nearest face
        const dLeft = pt.x - b.minX;
        const dRight = b.maxX - pt.x;
        const dBot = pt.y - b.minY;
        const dTop = b.maxY - pt.y;
        const dFront = pt.z - b.minZ;
        const dBack = b.maxZ - pt.z;
        const minFace = Math.min(dLeft, dRight, dBot, dTop, dFront, dBack);
        if (minFace === dTop) {
          pt.y = b.maxY + radius;
          nx = 0;
          ny = 1;
          nz = 0;
        } else if (minFace === dLeft) {
          pt.x = b.minX - radius;
          nx = -1;
          ny = 0;
          nz = 0;
        } else if (minFace === dRight) {
          pt.x = b.maxX + radius;
          nx = 1;
          ny = 0;
          nz = 0;
        } else if (minFace === dFront) {
          pt.z = b.minZ - radius;
          nx = 0;
          ny = 0;
          nz = -1;
        } else if (minFace === dBack) {
          pt.z = b.maxZ + radius;
          nx = 0;
          ny = 0;
          nz = 1;
        } else {
          pt.y = b.minY - radius;
          nx = 0;
          ny = -1;
          nz = 0;
        }
      }
      hit = true;
      kind = 'structure';
    }
  }

  // 2. Cylinder colliders (poles, rocks)
  for (let i = 0; i < cylinderColliders.length; i++) {
    const c = cylinderColliders[i];
    if (pt.y < c.minY - radius || pt.y > c.maxY + radius) continue;
    const dx = pt.x - c.x;
    const dz = pt.z - c.z;
    const minDist = c.radius + radius;
    const horizSq = dx * dx + dz * dz;
    if (horizSq < minDist * minDist) {
      if (pt.y > c.maxY - 0.08 && pt.y <= c.maxY + radius) {
        pt.y = c.maxY + radius;
        nx = 0;
        ny = 1;
        nz = 0;
      } else {
        const d = Math.sqrt(horizSq);
        if (d > 1e-6) {
          nx = dx / d;
          ny = 0;
          nz = dz / d;
        } else {
          nx = 1;
          ny = 0;
          nz = 0;
        }
        pt.x = c.x + nx * minDist;
        pt.z = c.z + nz * minDist;
      }
      hit = true;
      kind = 'structure';
    }
  }

  // 3. Characters (bots, xepeiros, bystanders)
  if (characters) {
    for (let i = 0; i < characters.length; i++) {
      const ch = characters[i];
      if (pt.y < ch.y - radius || pt.y > ch.y + ch.height + radius) continue;
      const dx = pt.x - ch.x;
      const dz = pt.z - ch.z;
      const minDist = ch.radius + radius;
      const horizSq = dx * dx + dz * dz;
      if (horizSq < minDist * minDist) {
        if (pt.y > ch.y + ch.height - 0.12) {
          pt.y = ch.y + ch.height + radius;
          nx = 0;
          ny = 1;
          nz = 0;
        } else {
          const d = Math.sqrt(horizSq);
          if (d > 1e-6) {
            nx = dx / d;
            ny = 0;
            nz = dz / d;
          } else {
            nx = 0;
            ny = 0;
            nz = 1;
          }
          pt.x = ch.x + nx * minDist;
          pt.z = ch.z + nz * minDist;
        }
        hit = true;
        kind = 'character';
      }
    }
  }

  // 4. Tree solid trunks & major boughs
  if (cachedCapsules) {
    for (let i = 0; i < cachedCapsules.length; i++) {
      const cap = cachedCapsules[i];
      const seg = pointToSegmentDistSq(
        pt.x,
        pt.y,
        pt.z,
        cap.ax,
        cap.ay,
        cap.az,
        cap.bx,
        cap.by,
        cap.bz,
      );
      const minDist = cap.radius + radius;
      if (seg.distSq < minDist * minDist) {
        const d = Math.sqrt(seg.distSq);
        if (d > 1e-6) {
          nx = (pt.x - seg.cx) / d;
          ny = (pt.y - seg.cy) / d;
          nz = (pt.z - seg.cz) / d;
        } else {
          nx = 0;
          ny = 1;
          nz = 0;
        }
        pt.x = seg.cx + nx * minDist;
        pt.y = seg.cy + ny * minDist;
        pt.z = seg.cz + nz * minDist;
        hit = true;
        kind = 'tree_wood';
      }
    }
  } else {
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      if (Math.abs(pt.x - t.x) > 4.5 || Math.abs(pt.z - t.z) > 4.5) continue;
      const caps = extractTreeSolidCapsules(t, groundHeightFn);
      for (let c = 0; c < caps.length; c++) {
        const cap = caps[c];
        const seg = pointToSegmentDistSq(
          pt.x,
          pt.y,
          pt.z,
          cap.ax,
          cap.ay,
          cap.az,
          cap.bx,
          cap.by,
          cap.bz,
        );
        const minDist = cap.radius + radius;
        if (seg.distSq < minDist * minDist) {
          const d = Math.sqrt(seg.distSq);
          if (d > 1e-6) {
            nx = (pt.x - seg.cx) / d;
            ny = (pt.y - seg.cy) / d;
            nz = (pt.z - seg.cz) / d;
          } else {
            nx = 0;
            ny = 1;
            nz = 0;
          }
          pt.x = seg.cx + nx * minDist;
          pt.y = seg.cy + ny * minDist;
          pt.z = seg.cz + nz * minDist;
          hit = true;
          kind = 'tree_wood';
        }
      }
    }
  }

  // 5. Terrain floor
  const floorY = groundHeightFn(pt.x, pt.z) + radius;
  if (pt.y < floorY) {
    pt.y = floorY;
    hit = true;
    if (!kind) {
      kind = 'ground';
      nx = 0;
      ny = 1;
      nz = 0;
    }
  }

  return { hit, kind, nx, ny, nz };
}

function updateNylonRopeNodes(
  state: MarimbaPhysicsState,
  handOrigin: Vec3,
  tipPos: Vec3,
  trees: readonly TreeSpec[],
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  characters: readonly MarimbaCharacterObstacle[] | undefined,
  groundHeightFn: (x: number, z: number) => number,
  isTaut: boolean,
  dt: number,
  nearbyCapsules?: SolidCapsule[],
  obstacleIndex?: WorldObstacleSnagIndex | null,
): void {
  const n = state.nodePositions.length;
  state.nodePositions[0].x = handOrigin.x;
  state.nodePositions[0].y = handOrigin.y;
  state.nodePositions[0].z = handOrigin.z;
  state.nodePositions[n - 1].x = tipPos.x;
  state.nodePositions[n - 1].y = tipPos.y;
  state.nodePositions[n - 1].z = tipPos.z;

  const spanDist = Math.hypot(
    tipPos.x - handOrigin.x,
    tipPos.y - handOrigin.y,
    tipPos.z - handOrigin.z,
  );
  const sagScale = isTaut
    ? 0.025
    : clamp(spanDist * 0.045, 0.02, 0.95);

  const followRate = clamp(dt * (isTaut ? 20 : 12), 0.15, 0.85);
  for (let i = 1; i < n - 1; i++) {
    const frac = i / (n - 1);
    const sag = Math.sin(frac * Math.PI) * sagScale;
    const targetX = handOrigin.x + (tipPos.x - handOrigin.x) * frac;
    const targetY = handOrigin.y + (tipPos.y - handOrigin.y) * frac - sag;
    const targetZ = handOrigin.z + (tipPos.z - handOrigin.z) * frac;

    const pt = state.nodePositions[i];
    pt.x += (targetX - pt.x) * followRate;
    pt.y += (targetY - pt.y) * followRate;
    pt.z += (targetZ - pt.z) * followRate;

    // Prevent nylon line from clipping through solid objects, ground, or characters
    resolvePointAgainstObstacles(
      pt,
      0.03,
      trees,
      boxColliders,
      cylinderColliders,
      characters,
      groundHeightFn,
      nearbyCapsules,
    );
    if (obstacleIndex) {
      const sc = obstacleIndex.resolvePointSolidClearance(pt.x, pt.y, pt.z, 0.03);
      if (sc.collided) {
        pt.x = sc.x;
        pt.y = sc.y;
        pt.z = sc.z;
      }
    }
  }
}

export function stepMarimbaPhysics(
  state: MarimbaPhysicsState,
  input: StepMarimbaInput,
): StepMarimbaResult {
  const dt = clamp(input.dt, 0.001, 0.05);
  const {
    spec,
    handOrigin,
    aimDir,
    isChargingHeld,
    isReelingHeld,
    reelPulseTriggered,
    trees,
    boxColliders,
    cylinderColliders,
    characters,
    cutKites,
    forestKites,
    groundHeightFn,
  } = input;

  state.impactAudioCooldown = Math.max(0, state.impactAudioCooldown - dt);
  state.throwCooldown = Math.max(0, state.throwCooldown - dt);
  state.throwAnimTimer = Math.max(0, state.throwAnimTimer - dt);

  const result: StepMarimbaResult = {
    phase: state.phase,
    justHitObstacle: false,
    hitKind: null,
    justHookedKiteName: null,
    justHookedKind: null,
    freedSnaggedCutKite: null,
    freedSnaggedForestKite: null,
    arrivedCutKite: null,
    arrivedForestKite: null,
    slippedOff: false,
    untangleProgressPct: 0,
    statusMessage: null,
  };

  if (state.phase === 'idle') {
    state.tipPos.x = handOrigin.x;
    state.tipPos.y = handOrigin.y;
    state.tipPos.z = handOrigin.z;
    state.deployedLengthMeters = 0;
    state.woundFillRatio = 1;
    updateNylonRopeNodes(
      state,
      handOrigin,
      state.tipPos,
      trees,
      boxColliders,
      cylinderColliders,
      characters,
      groundHeightFn,
      true,
      dt,
      undefined,
      input.obstacleIndex,
    );
    return result;
  }

  if (state.phase === 'charging') {
    if (isChargingHeld) {
      state.chargeAlpha = clamp(state.chargeAlpha + dt / 0.65, 0, 1);
      state.tipPos.x = handOrigin.x;
      state.tipPos.y = handOrigin.y;
      state.tipPos.z = handOrigin.z;
      state.deployedLengthMeters = 0;
      state.woundFillRatio = 1;
      result.phase = 'charging';
      return result;
    } else {
      releaseMarimbaThrow(state, spec, handOrigin, aimDir);
      result.phase = state.phase;
    }
  }

  // Gather nearby solid tree wood capsules once per step for fast accurate collisions
  const midX = (handOrigin.x + state.tipPos.x) * 0.5;
  const midZ = (handOrigin.z + state.tipPos.z) * 0.5;
  const scanRad = spec.maxRangeMeters * 0.75 + 6;
  const nearbyCapsules: SolidCapsule[] = [];
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    if (Math.abs(t.x - midX) > scanRad || Math.abs(t.z - midZ) > scanRad) continue;
    const caps = extractTreeSolidCapsules(t, groundHeightFn);
    for (let c = 0; c < caps.length; c++) nearbyCapsules.push(caps[c]);
  }

  // Snapshot previous rope node positions before stepping so swept nylon motion cannot tunnel
  const prevNodes = getOrCopyPrevNodes(state);
  let tipPath: Vec3[] | null = null;
  let ropeUpdatedThisStep = false;

  if (state.phase === 'flying') {
    tipPath = [{ x: state.tipPos.x, y: state.tipPos.y, z: state.tipPos.z }];

    // Ballistic gravity + mild air/nylon drag
    const drag = Math.exp(-0.26 * dt);
    state.tipVel.x *= drag;
    state.tipVel.y = state.tipVel.y * drag - 9.81 * dt;
    state.tipVel.z *= drag;
    state.tipSpinAngle += dt * 14;

    // Integrate substeps so high-speed throws never tunnel past walls, characters, or lines
    const substeps = 4;
    const subDt = dt / substeps;
    let bounceHitKind: CollisionResolution['kind'] = null;
    for (let s = 0; s < substeps; s++) {
      state.tipPos.x += state.tipVel.x * subDt;
      state.tipPos.y += state.tipVel.y * subDt;
      state.tipPos.z += state.tipVel.z * subDt;

      // Enforce physical nylon tether length limit from hand spool
      const hx = state.tipPos.x - handOrigin.x;
      const hy = state.tipPos.y - handOrigin.y;
      const hz = state.tipPos.z - handOrigin.z;
      const distFromHand = Math.hypot(hx, hy, hz);
      if (distFromHand > spec.maxRangeMeters && distFromHand > 1e-4) {
        const rx = hx / distFromHand;
        const ry = hy / distFromHand;
        const rz = hz / distFromHand;
        state.tipPos.x = handOrigin.x + rx * spec.maxRangeMeters;
        state.tipPos.y = handOrigin.y + ry * spec.maxRangeMeters;
        state.tipPos.z = handOrigin.z + rz * spec.maxRangeMeters;
        const vDot = state.tipVel.x * rx + state.tipVel.y * ry + state.tipVel.z * rz;
        if (vDot > 0) {
          state.tipVel.x -= rx * vDot * 1.18;
          state.tipVel.y -= ry * vDot * 1.18;
          state.tipVel.z -= rz * vDot * 1.18;
        }
      }

      const col = resolvePointAgainstObstacles(
        state.tipPos,
        0.055,
        trees,
        boxColliders,
        cylinderColliders,
        characters,
        groundHeightFn,
        nearbyCapsules,
      );
      if (col.hit) {
        bounceHitKind = col.kind;
        const vDot =
          state.tipVel.x * col.nx +
          state.tipVel.y * col.ny +
          state.tipVel.z * col.nz;
        if (vDot < 0) {
          const restitution =
            col.kind === 'ground'
              ? 0.14
              : col.kind === 'character'
                ? 0.22
                : 0.26;
          state.tipVel.x -= (1 + restitution) * vDot * col.nx;
          state.tipVel.y -= (1 + restitution) * vDot * col.ny;
          state.tipVel.z -= (1 + restitution) * vDot * col.nz;
          // Tangential friction on rubber tip
          state.tipVel.x *= col.kind === 'ground' ? 0.62 : 0.78;
          state.tipVel.z *= col.kind === 'ground' ? 0.62 : 0.78;
        }
      } else if (input.obstacleIndex) {
        const prevX = state.tipPos.x;
        const prevY = state.tipPos.y;
        const prevZ = state.tipPos.z;
        const sc = input.obstacleIndex.resolvePointSolidClearance(prevX, prevY, prevZ, 0.055);
        if (sc.collided) {
          state.tipPos.x = sc.x;
          state.tipPos.y = sc.y;
          state.tipPos.z = sc.z;
          const ndx = sc.x - prevX;
          const ndy = sc.y - prevY;
          const ndz = sc.z - prevZ;
          const nLen = Math.hypot(ndx, ndy, ndz);
          if (nLen > 1e-4) {
            const nx = ndx / nLen;
            const ny = ndy / nLen;
            const nz = ndz / nLen;
            bounceHitKind = 'structure';
            const vDot = state.tipVel.x * nx + state.tipVel.y * ny + state.tipVel.z * nz;
            if (vDot < 0) {
              state.tipVel.x -= 1.24 * vDot * nx;
              state.tipVel.y -= 1.24 * vDot * ny;
              state.tipVel.z -= 1.24 * vDot * nz;
              state.tipVel.x *= 0.76;
              state.tipVel.z *= 0.76;
            }
          }
        }
      }
      tipPath.push({ x: state.tipPos.x, y: state.tipPos.y, z: state.tipPos.z });
    }

    if (bounceHitKind) {
      state.lastBlockedKind = bounceHitKind;
      if (state.impactAudioCooldown <= 0 && bounceHitKind !== 'ground') {
        result.justHitObstacle = true;
        result.hitKind = bounceHitKind;
        state.impactAudioCooldown = 0.25;
      }
    }

    // Update current nylon rope nodes before collision sweep so both tip weight & entire nylon line detect hits
    updateNylonRopeNodes(
      state,
      handOrigin,
      state.tipPos,
      trees,
      boxColliders,
      cylinderColliders,
      characters,
      groundHeightFn,
      false,
      dt,
      nearbyCapsules,
      input.obstacleIndex,
    );
    ropeUpdatedThisStep = true;
  } else if (state.phase === 'reeling') {
    tipPath = [{ x: state.tipPos.x, y: state.tipPos.y, z: state.tipPos.z }];
    state.reelPhase += dt * 15;
    const dx = handOrigin.x - state.tipPos.x;
    const dy = handOrigin.y - state.tipPos.y;
    const dz = handOrigin.z - state.tipPos.z;
    const dist = Math.hypot(dx, dy, dz);
    const speed = spec.reelSpeedMps * 1.25;
    if (dist <= 0.45 || dist <= speed * dt) {
      state.tipPos.x = handOrigin.x;
      state.tipPos.y = handOrigin.y;
      state.tipPos.z = handOrigin.z;
      state.tipVel.x = 0;
      state.tipVel.y = 0;
      state.tipVel.z = 0;
      state.phase = 'idle';
      state.throwCooldown = 0.2;
      tipPath = null;
    } else {
      const step = speed * dt;
      state.tipPos.x += (dx / dist) * step;
      state.tipPos.y += (dy / dist) * step;
      state.tipPos.z += (dz / dist) * step;
      // Keep retracting rubber tip above terrain/buildings cleanly
      const floorY = groundHeightFn(state.tipPos.x, state.tipPos.z) + 0.06;
      if (state.tipPos.y < floorY) state.tipPos.y = floorY;
      tipPath.push({ x: state.tipPos.x, y: state.tipPos.y, z: state.tipPos.z });

      updateNylonRopeNodes(
        state,
        handOrigin,
        state.tipPos,
        trees,
        boxColliders,
        cylinderColliders,
        characters,
        groundHeightFn,
        true,
        dt,
        nearbyCapsules,
      );
      ropeUpdatedThisStep = true;
    }
  }

  // Continuous swept detection against main trailing lines, rabiola segments, branch lines, and kite bodies
  if ((state.phase === 'flying' || state.phase === 'reeling') && tipPath) {
    const lineCatchRadius = 0.95 + spec.hookRadiusBonus;
    const lineCatchRadiusSq = lineCatchRadius * lineCatchRadius;
    const nylonCatchRadius = 0.64 + spec.hookRadiusBonus * 0.85;
    const nylonCatchRadiusSq = nylonCatchRadius * nylonCatchRadius;
    const bodyCatchRadius = 0.85 + spec.hookRadiusBonus;
    const bodyCatchRadiusSq = bodyCatchRadius * bodyCatchRadius;

    const currNodes = state.nodePositions;
    const ropeCount = currNodes.length;

    const testSegmentAgainstMarimba = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      tipRadSq: number,
      ropeRadSq: number,
    ): { distSq: number; t2: number; c2: Vec3 } | null => {
      let bestSq = Infinity;
      let bestT2 = 0;
      let bestC2: Vec3 | null = null;

      // A. Swept rubber weight trajectory across all substeps
      for (let k = 0; k < tipPath.length - 1; k++) {
        const tp0 = tipPath[k];
        const tp1 = tipPath[k + 1];
        const pair = closestSegmentPair3D(
          tp0.x,
          tp0.y,
          tp0.z,
          tp1.x,
          tp1.y,
          tp1.z,
          ax,
          ay,
          az,
          bx,
          by,
          bz,
        );
        if (pair.distSq <= tipRadSq && pair.distSq < bestSq) {
          bestSq = pair.distSq;
          bestT2 = pair.t2;
          bestC2 = pair.c2;
        }
      }

      // B. Entire nylon line segments (from spool exit to tip weight)
      for (let s = 0; s < ropeCount - 1; s++) {
        const rn0 = currNodes[s];
        const rn1 = currNodes[s + 1];
        const isTipSeg = s >= ropeCount - 2;
        const radSq = isTipSeg ? tipRadSq : ropeRadSq;
        const pair = closestSegmentPair3D(
          rn0.x,
          rn0.y,
          rn0.z,
          rn1.x,
          rn1.y,
          rn1.z,
          ax,
          ay,
          az,
          bx,
          by,
          bz,
        );
        if (pair.distSq <= radSq && pair.distSq < bestSq) {
          const dHand = Math.hypot(
            pair.c1.x - handOrigin.x,
            pair.c1.y - handOrigin.y,
            pair.c1.z - handOrigin.z,
          );
          if (isTipSeg || dHand >= 0.42) {
            bestSq = pair.distSq;
            bestT2 = pair.t2;
            bestC2 = pair.c2;
          }
        }
      }

      // C. Swept motion of nylon rope nodes between previous and current frame
      for (let s = 1; s < ropeCount - 1; s++) {
        const pn = prevNodes[s];
        const cn = currNodes[s];
        const dx = cn.x - pn.x;
        const dy = cn.y - pn.y;
        const dz = cn.z - pn.z;
        if (dx * dx + dy * dy + dz * dz < 1e-5) continue;
        const pair = closestSegmentPair3D(
          pn.x,
          pn.y,
          pn.z,
          cn.x,
          cn.y,
          cn.z,
          ax,
          ay,
          az,
          bx,
          by,
          bz,
        );
        if (pair.distSq <= ropeRadSq && pair.distSq < bestSq) {
          const dHand = Math.hypot(
            pair.c1.x - handOrigin.x,
            pair.c1.y - handOrigin.y,
            pair.c1.z - handOrigin.z,
          );
          if (dHand >= 0.42) {
            bestSq = pair.distSq;
            bestT2 = pair.t2;
            bestC2 = pair.c2;
          }
        }
      }

      return bestC2 ? { distSq: bestSq, t2: bestT2, c2: bestC2 } : null;
    };

    let hookedCut: CutKiteEntityState | null = null;
    let hookedKind: MarimbaHookTargetKind | null = null;
    let hookedSegKind: MarimbaHookSegmentKind | null = null;
    let hookedParamU: number | null = null;
    let bestHookDistSq = Infinity;
    let attachPoint: Vec3 = { x: state.tipPos.x, y: state.tipPos.y, z: state.tipPos.z };

    if (cutKites) {
      for (let i = 0; i < cutKites.length; i++) {
        const cand = cutKites[i];
        const k = cand.cutState;
        if (k.collected) continue;

        // 1. Check ENTIRE main trailing line (no early skip based on kite body distance!)
        if (cand.trailingPositions && (cand.trailingNodeCount ?? 0) >= 2) {
          const pos = cand.trailingPositions;
          const nCount = Math.min(cand.trailingNodeCount!, Math.floor(pos.length / 3));
          for (let n = 0; n < nCount - 1; n++) {
            const p0 = n * 3;
            const p1 = (n + 1) * 3;
            const hit = testSegmentAgainstMarimba(
              pos[p0],
              pos[p0 + 1],
              pos[p0 + 2],
              pos[p1],
              pos[p1 + 1],
              pos[p1 + 2],
              lineCatchRadiusSq,
              nylonCatchRadiusSq,
            );
            if (
              hit &&
              hit.distSq < bestHookDistSq &&
              !input.obstacleIndex?.evaluateSolidSegmentBlock(
                handOrigin.x,
                handOrigin.y,
                handOrigin.z,
                hit.c2.x,
                hit.c2.y,
                hit.c2.z,
              )
            ) {
              bestHookDistSq = hit.distSq;
              hookedCut = k;
              hookedKind =
                isCutKiteSnagged(k) || k.snagLineCaughtOnBranch
                  ? 'snagged_branch_line'
                  : 'trailing_line';
              hookedSegKind = 'main_line';
              hookedParamU = clamp((n + hit.t2) / Math.max(1, nCount - 1), 0, 1);
              attachPoint = { x: hit.c2.x, y: hit.c2.y, z: hit.c2.z };
            }
          }
        }

        // 2. Check ENTIRE rabiola spine segments
        if (cand.rabiolaPositions && (cand.rabiolaNodeCount ?? 0) >= 2) {
          const rPos = cand.rabiolaPositions;
          const rCount = Math.min(cand.rabiolaNodeCount!, Math.floor(rPos.length / 3));
          for (let n = 0; n < rCount - 1; n++) {
            const p0 = n * 3;
            const p1 = (n + 1) * 3;
            const hit = testSegmentAgainstMarimba(
              rPos[p0],
              rPos[p0 + 1],
              rPos[p0 + 2],
              rPos[p1],
              rPos[p1 + 1],
              rPos[p1 + 2],
              lineCatchRadiusSq,
              nylonCatchRadiusSq,
            );
            if (
              hit &&
              hit.distSq < bestHookDistSq &&
              !input.obstacleIndex?.evaluateSolidSegmentBlock(
                handOrigin.x,
                handOrigin.y,
                handOrigin.z,
                hit.c2.x,
                hit.c2.y,
                hit.c2.z,
              )
            ) {
              bestHookDistSq = hit.distSq;
              hookedCut = k;
              hookedKind = isCutKiteSnagged(k) ? 'snagged_kite' : 'rabiola';
              hookedSegKind = 'rabiola';
              hookedParamU = clamp((n + hit.t2) / Math.max(1, rCount - 1), 0, 1);
              attachPoint = { x: hit.c2.x, y: hit.c2.y, z: hit.c2.z };
            }
          }
        }

        // 3. Check snagged branch point when line hangs down from tree
        if (k.snagLineCaughtOnBranch && k.snagBranchPoint) {
          const bp = k.snagBranchPoint;
          const hit = testSegmentAgainstMarimba(
            k.x,
            k.y,
            k.z,
            bp.x,
            bp.y - 1.5,
            bp.z,
            lineCatchRadiusSq,
            nylonCatchRadiusSq,
          );
          if (
            hit &&
            hit.distSq < bestHookDistSq &&
            !input.obstacleIndex?.evaluateSolidSegmentBlock(
              handOrigin.x,
              handOrigin.y,
              handOrigin.z,
              hit.c2.x,
              hit.c2.y,
              hit.c2.z,
            )
          ) {
            bestHookDistSq = hit.distSq;
            hookedCut = k;
            hookedKind = 'snagged_branch_line';
            hookedSegKind = 'branch_line';
            hookedParamU = null;
            attachPoint = { x: hit.c2.x, y: hit.c2.y, z: hit.c2.z };
          }
        }

        // 4. Check kite body itself
        const bodyHit = testSegmentAgainstMarimba(
          k.x,
          k.y,
          k.z,
          k.x,
          k.y + 0.01,
          k.z,
          bodyCatchRadiusSq,
          nylonCatchRadiusSq,
        );
        if (
          bodyHit &&
          bodyHit.distSq < bestHookDistSq &&
          !input.obstacleIndex?.evaluateSolidSegmentBlock(
            handOrigin.x,
            handOrigin.y,
            handOrigin.z,
            k.x,
            k.y,
            k.z,
          )
        ) {
          bestHookDistSq = bodyHit.distSq;
          hookedCut = k;
          hookedKind = isCutKiteSnagged(k) ? 'snagged_kite' : 'trailing_line';
          hookedSegKind = 'kite_body';
          hookedParamU = null;
          attachPoint = { x: k.x, y: k.y, z: k.z };
        }
      }
    }

    if (hookedCut && hookedKind) {
      state.phase = 'snagged_target';
      state.hookedCutId = hookedCut.cutId;
      state.hookedForestKiteId = null;
      state.hookedKiteName = hookedCut.kiteName;
      state.hookedTargetKind = hookedKind;
      state.hookedSegmentKind = hookedSegKind;
      state.hookedParamU = hookedParamU;
      state.hookAttachOffset = {
        x: attachPoint.x - hookedCut.x,
        y: attachPoint.y - hookedCut.y,
        z: attachPoint.z - hookedCut.z,
      };
      state.tipPos.x = attachPoint.x;
      state.tipPos.y = attachPoint.y;
      state.tipPos.z = attachPoint.z;
      state.tipVel.x = 0;
      state.tipVel.y = 0;
      state.tipVel.z = 0;
      result.justHookedKiteName = hookedCut.kiteName;
      result.justHookedKind = hookedKind;
      const snagLocLabel = hookedCut.snagPartLabel ?? 'nos galhos';
      result.statusMessage =
        hookedKind === 'rabiola'
          ? `Laçou a rabiola de ${hookedCut.kiteName}! Segure [H] ou Clique para puxar.`
          : hookedKind === 'trailing_line'
            ? `Laçou a linha de ${hookedCut.kiteName}! Segure [H] ou Clique para puxar.`
            : `Engatou em ${hookedCut.kiteName} (${snagLocLabel})! Puxe [H] ou Clique para soltar.`;
    } else if (forestKites && forestKites.length > 0) {
      let bestFk: ForestKiteState | null = null;
      let bestFkDistSq = Infinity;
      let bestFkAttach: Vec3 = { x: 0, y: 0, z: 0 };
      for (let i = 0; i < forestKites.length; i++) {
        const fk = forestKites[i];
        if (fk.status === 'collected') continue;
        const bodyHit = testSegmentAgainstMarimba(
          fk.x,
          fk.y,
          fk.z,
          fk.x,
          fk.y + 0.01,
          fk.z,
          bodyCatchRadiusSq,
          nylonCatchRadiusSq,
        );
        const lineHit = testSegmentAgainstMarimba(
          fk.x,
          fk.y,
          fk.z,
          fk.lineTrailX,
          fk.lineTrailY,
          fk.lineTrailZ,
          lineCatchRadiusSq,
          nylonCatchRadiusSq,
        );
        if (bodyHit && bodyHit.distSq < bestFkDistSq) {
          bestFkDistSq = bodyHit.distSq;
          bestFk = fk;
          bestFkAttach = { x: fk.x, y: fk.y, z: fk.z };
        }
        if (lineHit && lineHit.distSq < bestFkDistSq) {
          bestFkDistSq = lineHit.distSq;
          bestFk = fk;
          bestFkAttach = { x: lineHit.c2.x, y: lineHit.c2.y, z: lineHit.c2.z };
        }
      }
      if (bestFk) {
        state.phase = 'snagged_target';
        state.hookedForestKiteId = bestFk.id;
        state.hookedCutId = null;
        state.hookedKiteName = bestFk.name;
        state.hookedTargetKind = bestFk.status === 'snagged' ? 'snagged_kite' : 'trailing_line';
        state.hookedSegmentKind = bestFk.status === 'snagged' ? 'kite_body' : 'main_line';
        state.hookedParamU = null;
        state.hookAttachOffset = {
          x: bestFkAttach.x - bestFk.x,
          y: bestFkAttach.y - bestFk.y,
          z: bestFkAttach.z - bestFk.z,
        };
        state.tipPos.x = bestFkAttach.x;
        state.tipPos.y = bestFkAttach.y;
        state.tipPos.z = bestFkAttach.z;
        state.tipVel.x = 0;
        state.tipVel.y = 0;
        state.tipVel.z = 0;
        result.justHookedKiteName = bestFk.name;
        result.justHookedKind = state.hookedTargetKind;
        result.statusMessage =
          bestFk.status === 'snagged'
            ? `Laçou ${bestFk.name} na árvore! Puxe [H] ou Clique para derrubar.`
            : `Laçou ${bestFk.name}! Segure [H] ou Clique para puxar.`;
      }
    }

    // If player hits reel input while flying without having caught anything yet -> retract cleanly
    if (state.phase === 'flying' && (isReelingHeld || reelPulseTriggered)) {
      state.phase = 'reeling';
    }
  } else if (state.phase === 'snagged_target') {
    const activeCand = state.hookedCutId
      ? cutKites?.find((c) => c.cutState.cutId === state.hookedCutId) ?? null
      : null;
    const activeCut = activeCand?.cutState ?? null;
    const activeForest = state.hookedForestKiteId
      ? forestKites?.find((f) => f.id === state.hookedForestKiteId) ?? null
      : null;

    if (activeCut && activeCand && !activeCut.collected) {
      // Compute live world position of the exact hooked point (line segment, rabiola segment, or body)
      const resolveLiveHookPoint = (): Vec3 => {
        if (
          state.hookedSegmentKind === 'main_line' &&
          activeCand.trailingPositions &&
          (activeCand.trailingNodeCount ?? 0) >= 2 &&
          state.hookedParamU !== null
        ) {
          const pos = activeCand.trailingPositions;
          const nCount = Math.min(activeCand.trailingNodeCount!, Math.floor(pos.length / 3));
          const pt = samplePolylineAtU(pos, nCount, state.hookedParamU);
          const headDist = Math.hypot(
            pos[0] - activeCut.x,
            pos[1] - activeCut.y,
            pos[2] - activeCut.z,
          );
          if (headDist <= 1.25) {
            return pt;
          }
          return {
            x: pt.x + (activeCut.x - pos[0]),
            y: pt.y + (activeCut.y - pos[1]),
            z: pt.z + (activeCut.z - pos[2]),
          };
        }
        if (
          state.hookedSegmentKind === 'rabiola' &&
          activeCand.rabiolaPositions &&
          (activeCand.rabiolaNodeCount ?? 0) >= 2 &&
          state.hookedParamU !== null
        ) {
          const rPos = activeCand.rabiolaPositions;
          const rCount = Math.min(activeCand.rabiolaNodeCount!, Math.floor(rPos.length / 3));
          const pt = samplePolylineAtU(rPos, rCount, state.hookedParamU);
          const headDist = Math.hypot(
            rPos[0] - activeCut.x,
            rPos[1] - activeCut.y,
            rPos[2] - activeCut.z,
          );
          if (headDist <= 1.55) {
            return pt;
          }
          return {
            x: pt.x + (activeCut.x - rPos[0]),
            y: pt.y + (activeCut.y - rPos[1]),
            z: pt.z + (activeCut.z - rPos[2]),
          };
        }
        return {
          x: activeCut.x + state.hookAttachOffset.x,
          y: activeCut.y + state.hookAttachOffset.y,
          z: activeCut.z + state.hookAttachOffset.z,
        };
      };

      const hookWorldPos = resolveLiveHookPoint();
      const hookDxToHand = handOrigin.x - hookWorldPos.x;
      const hookDyToHand = handOrigin.y - hookWorldPos.y;
      const hookDzToHand = handOrigin.z - hookWorldPos.z;
      const hookDistToHand = Math.hypot(hookDxToHand, hookDyToHand, hookDzToHand) || 1;

      const kiteDxToHand = handOrigin.x - activeCut.x;
      const kiteDyToHand = handOrigin.y - activeCut.y;
      const kiteDzToHand = handOrigin.z - activeCut.z;
      const kiteDistToHand = Math.hypot(kiteDxToHand, kiteDyToHand, kiteDzToHand) || 1;

      if (hookDistToHand > spec.maxRangeMeters + 3.0) {
        // Too far beyond nylon capacity -> slips free cleanly
        state.phase = 'reeling';
        state.hookedCutId = null;
        state.hookedKiteName = null;
        state.hookedTargetKind = null;
        state.hookedSegmentKind = null;
        state.hookedParamU = null;
        result.slippedOff = true;
        result.statusMessage = 'A marimba escapou porque passou do limite da linha de nylon!';
      } else if (isCutKiteSnagged(activeCut)) {
        state.tipPos.x = hookWorldPos.x;
        state.tipPos.y = hookWorldPos.y;
        state.tipPos.z = hookWorldPos.z;
        const snagLocLabel = activeCut.snagPartLabel ?? 'nos galhos';

        if (isReelingHeld || reelPulseTriggered) {
          const solidPullBlock = input.obstacleIndex?.evaluateSolidSegmentBlock(
            handOrigin.x,
            handOrigin.y,
            handOrigin.z,
            hookWorldPos.x,
            hookWorldPos.y,
            hookWorldPos.z,
          );
          if (solidPullBlock) {
            result.untangleProgressPct = Math.round((activeCut.snagUntangleProgress ?? 0) * 100);
            result.statusMessage = `Puxada bloqueada por ${solidPullBlock.partLabel} — contorne o obstáculo para puxar ${activeCut.kiteName}.`;
          } else {
            state.reelPhase += dt * 12;
            if (!activeCut.snagShoveOffset) activeCut.snagShoveOffset = { x: 0, y: 0, z: 0 };
            if (!activeCut.snagShoveVel) activeCut.snagShoveVel = { x: 0, y: 0, z: 0 };
            const tugDirX = kiteDxToHand / kiteDistToHand;
            const tugDirY = kiteDyToHand / kiteDistToHand;
            const tugDirZ = kiteDzToHand / kiteDistToHand;
            const impulse = (reelPulseTriggered ? 1.85 : 1.15 * dt * 10) * spec.snagPullBonus;
            activeCut.snagShoveVel.x = clamp(activeCut.snagShoveVel.x + tugDirX * impulse, -2.6, 2.6);
            activeCut.snagShoveVel.y = clamp(activeCut.snagShoveVel.y + tugDirY * impulse * 0.8, -2.2, 2.2);
            activeCut.snagShoveVel.z = clamp(activeCut.snagShoveVel.z + tugDirZ * impulse, -2.6, 2.6);

            const res = Math.max(0.45, activeCut.snagResistance ?? 1.0);
            const progStep =
              ((isReelingHeld ? 0.56 * dt : 0) + (reelPulseTriggered ? 0.34 : 0)) *
              (spec.snagPullBonus / res);
            activeCut.snagUntangleProgress = clamp(
              (activeCut.snagUntangleProgress ?? 0) + progStep,
              0,
              1,
            );
            result.untangleProgressPct = Math.round(activeCut.snagUntangleProgress * 100);

            if (activeCut.snagUntangleProgress >= 1.0) {
              releaseCutKiteObstacleSnag(
                activeCut,
                { x: tugDirX * 2.2, y: -1.6, z: tugDirZ * 2.2 },
                3.2,
              );
              if (state.hookedSegmentKind === 'rabiola') {
                state.hookedTargetKind = 'rabiola';
              } else {
                state.hookedTargetKind = 'trailing_line';
              }
              result.freedSnaggedCutKite = activeCut;
              result.untangleProgressPct = 100;
              result.statusMessage = `${activeCut.kiteName} soltou (${snagLocLabel})! Continue puxando para recolher.`;
            } else {
              result.statusMessage = `Puxando ${activeCut.kiteName} (${snagLocLabel}) (${result.untangleProgressPct}%)...`;
            }
          }
        } else {
          result.untangleProgressPct = Math.round((activeCut.snagUntangleProgress ?? 0) * 100);
        }
      } else {
        // Gliding, falling, or landed cut kite hooked by main line, rabiola, or body!
        if (activeCut.snagLineCaughtOnBranch && (isReelingHeld || reelPulseTriggered)) {
          activeCut.snagLineCaughtOnBranch = false;
          activeCut.snagBranchPoint = null;
          activeCut.hasLanded = false;
          activeCut.vy = Math.min(activeCut.vy, -1.4);
        }

        let nextTipPos: Vec3 = hookWorldPos;

        if (isReelingHeld || reelPulseTriggered) {
          state.reelPhase += dt * 13;
          const horizDx = handOrigin.x - activeCut.x;
          const horizDz = handOrigin.z - activeCut.z;
          const horizDist = Math.hypot(horizDx, horizDz);
          const totalDist = Math.hypot(horizDx, handOrigin.y - activeCut.y, horizDz);

          if (totalDist <= 2.65 || horizDist <= 2.35) {
            // Reeled right into player's reach — complete recovery handoff without teleporting!
            result.arrivedCutKite = activeCut;
            state.phase = 'idle';
            state.hookedCutId = null;
            state.hookedKiteName = null;
            state.hookedTargetKind = null;
            state.hookedSegmentKind = null;
            state.hookedParamU = null;
            state.throwCooldown = 0.25;
            result.statusMessage = `${activeCut.kiteName} puxada com a marimba!`;
          } else {
            const pullSpeed = Math.min(12.0, spec.reelSpeedMps * 0.76);
            const pullStep = Math.min(totalDist - 1.9, pullSpeed * dt);
            const dirX = horizDx / Math.max(0.01, totalDist);
            const dirY = (handOrigin.y - 0.15 - activeCut.y) / Math.max(0.01, totalDist);
            const dirZ = horizDz / Math.max(0.01, totalDist);

            const nextPt: Vec3 = {
              x: activeCut.x + dirX * pullStep,
              y: activeCut.y + dirY * pullStep * (activeCut.hasLanded ? 0.15 : 0.75),
              z: activeCut.z + dirZ * pullStep,
            };
            resolvePointAgainstObstacles(
              nextPt,
              0.22,
              trees,
              boxColliders,
              cylinderColliders,
              characters,
              groundHeightFn,
              nearbyCapsules,
            );
            if (input.obstacleIndex) {
              const sc = input.obstacleIndex.resolvePointSolidClearance(
                nextPt.x,
                nextPt.y,
                nextPt.z,
                0.22,
              );
              if (sc.collided) {
                nextPt.x = sc.x;
                nextPt.y = sc.y;
                nextPt.z = sc.z;
              }
            }
            activeCut.x = nextPt.x;
            activeCut.z = nextPt.z;
            if (activeCut.hasLanded) {
              activeCut.y = groundHeightFn(activeCut.x, activeCut.z) + 0.24;
            } else {
              activeCut.y = Math.max(groundHeightFn(activeCut.x, activeCut.z) + 0.26, nextPt.y);
            }
            activeCut.vx = dirX * pullSpeed * 0.5;
            activeCut.vz = dirZ * pullSpeed * 0.5;
            activeCut.yaw = Math.atan2(horizDx, horizDz);

            if (
              (state.hookedSegmentKind === 'main_line' ||
                state.hookedSegmentKind === 'rabiola') &&
              state.hookedParamU !== null
            ) {
              const measuredSpan =
                state.hookedSegmentKind === 'main_line' &&
                activeCand.trailingPositions &&
                (activeCand.trailingNodeCount ?? 0) >= 2
                  ? computePolylineLength(
                      activeCand.trailingPositions,
                      activeCand.trailingNodeCount!,
                    )
                  : state.hookedSegmentKind === 'rabiola' &&
                      activeCand.rabiolaPositions &&
                      (activeCand.rabiolaNodeCount ?? 0) >= 2
                    ? computePolylineLength(
                        activeCand.rabiolaPositions,
                        activeCand.rabiolaNodeCount!,
                      )
                    : 0;
              const totalSpan = Math.max(
                state.hookedSegmentKind === 'main_line' ? 4 : 2,
                measuredSpan > 0.5
                  ? measuredSpan
                  : state.hookedSegmentKind === 'main_line'
                    ? activeCut.trailingLineMeters || 18
                    : 6,
              );

              if (hookDistToHand > 2.25) {
                const hookDistFromKite = Math.hypot(
                  hookWorldPos.x - activeCut.x,
                  hookWorldPos.y - activeCut.y,
                  hookWorldPos.z - activeCut.z,
                );
                const tautSpan = totalSpan * Math.max(0.15, state.hookedParamU);
                const isLineTaut = hookDistFromKite >= tautSpan * 0.85;
                const maxHookStep = isLineTaut
                  ? pullStep
                  : Math.max(pullSpeed * 1.15, spec.reelSpeedMps * 0.78) * dt;
                const hookPullStep = Math.min(hookDistToHand - 1.85, maxHookStep);
                nextTipPos = {
                  x: hookWorldPos.x + (hookDxToHand / hookDistToHand) * hookPullStep,
                  y: Math.max(
                    groundHeightFn(hookWorldPos.x, hookWorldPos.z) + 0.08,
                    hookWorldPos.y + (hookDyToHand / hookDistToHand) * hookPullStep,
                  ),
                  z: hookWorldPos.z + (hookDzToHand / hookDistToHand) * hookPullStep,
                };
              } else {
                // Hooked section already reached hand reach: keep hook steady in front of player
                // while reeling along the line/rabiola toward the kite without snapping or teleporting.
                const reachDist = Math.min(1.85, Math.max(0.65, totalDist * 0.65));
                const toKiteX = -dirX;
                const toKiteY = (activeCut.y - handOrigin.y) / Math.max(0.01, totalDist);
                const toKiteZ = -dirZ;
                nextTipPos = {
                  x: handOrigin.x + toKiteX * reachDist,
                  y: Math.max(
                    groundHeightFn(handOrigin.x, handOrigin.z) + 0.12,
                    handOrigin.y + toKiteY * reachDist,
                  ),
                  z: handOrigin.z + toKiteZ * reachDist,
                };
                const desiredU = clamp((totalDist - reachDist) / totalSpan, 0.02, 1.0);
                if (desiredU < state.hookedParamU) {
                  state.hookedParamU = desiredU;
                }
              }
            } else {
              nextTipPos = {
                x: activeCut.x + state.hookAttachOffset.x,
                y: activeCut.y + state.hookAttachOffset.y,
                z: activeCut.z + state.hookAttachOffset.z,
              };
            }

            result.statusMessage = `Recolhendo ${activeCut.kiteName} (${Math.max(1, Math.round(totalDist))}m)...`;
          }
        } else if (hookDistToHand > spec.maxRangeMeters * 0.96) {
          // Mild tether drag keeps caught kite/line from drifting beyond nylon capacity
          const pullBack = hookDistToHand - spec.maxRangeMeters * 0.96;
          const dragAmt = Math.min(pullBack, 0.45);
          activeCut.x += (hookDxToHand / hookDistToHand) * dragAmt;
          activeCut.z += (hookDzToHand / hookDistToHand) * dragAmt;
        }

        if (state.phase === 'snagged_target') {
          state.tipPos.x = nextTipPos.x;
          state.tipPos.y = nextTipPos.y;
          state.tipPos.z = nextTipPos.z;
          state.hookAttachOffset.x = nextTipPos.x - activeCut.x;
          state.hookAttachOffset.y = nextTipPos.y - activeCut.y;
          state.hookAttachOffset.z = nextTipPos.z - activeCut.z;
        }
      }
    } else if (activeForest && activeForest.status !== 'collected') {
      const attachWorld: Vec3 = {
        x: activeForest.x + state.hookAttachOffset.x,
        y: activeForest.y + state.hookAttachOffset.y,
        z: activeForest.z + state.hookAttachOffset.z,
      };
      const dxToHand = handOrigin.x - attachWorld.x;
      const dyToHand = handOrigin.y - attachWorld.y;
      const dzToHand = handOrigin.z - attachWorld.z;
      const distToHand = Math.hypot(dxToHand, dyToHand, dzToHand) || 1;
      const kiteDistToHand = Math.hypot(
        handOrigin.x - activeForest.x,
        handOrigin.y - activeForest.y,
        handOrigin.z - activeForest.z,
      ) || 1;
      if (distToHand > spec.maxRangeMeters + 3.0) {
        state.phase = 'reeling';
        state.hookedForestKiteId = null;
        state.hookedKiteName = null;
        state.hookedTargetKind = null;
        state.hookedSegmentKind = null;
        state.hookedParamU = null;
        result.slippedOff = true;
      } else if (isReelingHeld || reelPulseTriggered) {
        state.reelPhase += dt * 12;
        if (activeForest.status === 'snagged') {
          activeForest.status = 'falling';
          activeForest.vx = ((handOrigin.x - activeForest.x) / kiteDistToHand) * 1.8;
          activeForest.vy = -1.8;
          activeForest.vz = ((handOrigin.z - activeForest.z) / kiteDistToHand) * 1.8;
          result.freedSnaggedForestKite = activeForest;
          result.statusMessage = `${activeForest.name} soltou da árvore! Continue recolhendo.`;
        } else if (kiteDistToHand <= 2.65) {
          result.arrivedForestKite = activeForest;
          state.phase = 'idle';
          state.hookedForestKiteId = null;
          state.hookedKiteName = null;
          state.hookedTargetKind = null;
          state.hookedSegmentKind = null;
          state.hookedParamU = null;
        } else {
          const pullStep = Math.min(kiteDistToHand - 1.9, spec.reelSpeedMps * 0.72 * dt);
          activeForest.x += ((handOrigin.x - activeForest.x) / kiteDistToHand) * pullStep;
          activeForest.y = Math.max(
            groundHeightFn(activeForest.x, activeForest.z) + 0.24,
            activeForest.y + ((handOrigin.y - activeForest.y) / kiteDistToHand) * pullStep * 0.65,
          );
          activeForest.z += ((handOrigin.z - activeForest.z) / kiteDistToHand) * pullStep;
        }
      }
      if (state.phase === 'snagged_target') {
        state.tipPos.x = activeForest.x + state.hookAttachOffset.x;
        state.tipPos.y = activeForest.y + state.hookAttachOffset.y;
        state.tipPos.z = activeForest.z + state.hookAttachOffset.z;
      }
    } else {
      state.phase = 'reeling';
      state.hookedCutId = null;
      state.hookedForestKiteId = null;
      state.hookedKiteName = null;
      state.hookedTargetKind = null;
      state.hookedSegmentKind = null;
      state.hookedParamU = null;
    }
  }

  state.deployedLengthMeters = Math.hypot(
    state.tipPos.x - handOrigin.x,
    state.tipPos.y - handOrigin.y,
    state.tipPos.z - handOrigin.z,
  );
  state.woundFillRatio = clamp(
    1 - (state.deployedLengthMeters / Math.max(1, spec.maxRangeMeters)) * 0.68,
    0.32,
    1.0,
  );

  const isTaut = state.phase === 'snagged_target' || state.phase === 'reeling';
  if (!ropeUpdatedThisStep || state.phase === 'snagged_target') {
    updateNylonRopeNodes(
      state,
      handOrigin,
      state.tipPos,
      trees,
      boxColliders,
      cylinderColliders,
      characters,
      groundHeightFn,
      isTaut,
      dt,
      nearbyCapsules,
      input.obstacleIndex,
    );
  }
  syncPrevNodesFromCurrent(state);

  result.phase = state.phase;
  return result;
}
