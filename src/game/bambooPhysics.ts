import {
  closestSegmentPair3D,
  computeTreeCanopySphere,
  isCutKiteSnagged,
  type CutKiteEntityState,
  type Vec3,
} from './kiteCruzo';
import type { WorldObstacleSnagIndex } from './obstacleSnag';
import type { BambooPoleSpec } from './shopCatalog';
import type { BoxCollider, CylinderCollider, TreeSpec } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function wrapAngleDelta(target: number, current: number): number {
  return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

export interface SolidCapsule {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  radius: number;
}

/**
 * Exact solid wood trunk + 3 forked upper bough capsules matching
 * `createOrganicTreeTrunkGeo` in organicMeshes.ts (and straight palm trunk).
 * Foliage canopies are intentionally NOT solid wood colliders so the pole can
 * reach into leaves to free snagged kites while still strictly stopping on trunks/branches.
 */
export function extractTreeSolidCapsules(
  tree: TreeSpec,
  groundHeightFn: (x: number, z: number) => number,
): SolidCapsule[] {
  const baseY = tree.baseY ?? groundHeightFn(tree.x, tree.z);
  const scale = Math.max(0.45, tree.scale || 1);

  if (tree.kind === 'palm') {
    const leanX = Math.sin(tree.rotationY) * 0.25 * scale;
    const leanZ = Math.cos(tree.rotationY) * 0.25 * scale;
    return [
      {
        ax: tree.x,
        ay: baseY,
        az: tree.z,
        bx: tree.x + leanX,
        by: baseY + 5.45 * scale,
        bz: tree.z + leanZ,
        radius: 0.24 * scale,
      },
    ];
  }

  const limbDefs: ReadonlyArray<
    [number, number, number, number, number, number, number, number]
  > = [
    // [px, py, pz, rx, ry, rz, len, radius] matching organicMeshes.ts createOrganicTreeTrunkGeo
    [0, 0.28, 0, 0, 0, 0.03, 0.58, 0.36],
    [0.04, 1.06, 0.02, 0.03, 0, -0.05, 1.15, 0.28],
    [0.09, 2.06, -0.02, -0.04, 0, 0.04, 1.10, 0.22],
    [0.44, 2.78, 0.18, 0.24, 0.2, -0.58, 1.45, 0.11],
    [-0.38, 2.72, -0.20, -0.22, -0.15, 0.54, 1.38, 0.105],
    [-0.06, 2.94, 0.40, 0.48, 0, 0.18, 1.24, 0.095],
  ];

  const cosTreeY = Math.cos(tree.rotationY);
  const sinTreeY = Math.sin(tree.rotationY);
  const out: SolidCapsule[] = [];

  for (let i = 0; i < limbDefs.length; i++) {
    const [px, py, pz, rx, ry, rz, len, r] = limbDefs[i];
    // Local Y axis rotated by Euler(rx, ry, rz, 'XYZ') -> R = Rx * Ry * Rz
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);

    // Column 1 (up vector (0,1,0)) of R = Rx * Ry * Rz
    const ux = -cy * sz;
    const uy = cx * cz - sx * sy * sz;
    const uz = sx * cz + cx * sy * sz;

    const half = len * 0.5;
    const laX = (px - ux * half) * scale;
    const laY = (py - uy * half) * scale;
    const laZ = (pz - uz * half) * scale;
    const lbX = (px + ux * half) * scale;
    const lbY = (py + uy * half) * scale;
    const lbZ = (pz + uz * half) * scale;

    // Rotate around tree Y axis
    const ax = tree.x + laX * cosTreeY + laZ * sinTreeY;
    const az = tree.z - laX * sinTreeY + laZ * cosTreeY;
    const bx = tree.x + lbX * cosTreeY + lbZ * sinTreeY;
    const bz = tree.z - lbX * sinTreeY + lbZ * cosTreeY;

    out.push({
      ax,
      ay: baseY + laY,
      az,
      bx,
      by: baseY + lbY,
      bz,
      radius: r * scale,
    });
  }

  return out;
}

export type BambooCollisionKind = 'tree_wood' | 'structure' | 'ground';

export interface BambooWorldCollisionResult {
  resolvedTip: Vec3;
  collided: boolean;
  collidedKind: BambooCollisionKind | null;
  blockedFraction: number; // 1 = unblocked full length, < 1 = shortened at obstacle
  impactPoint: Vec3 | null;
  impactNormal: Vec3;
  inFoliage: boolean;
}

function segmentAabbEntryT(
  ax: number,
  ay: number,
  az: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): { tEnter: number; normal: Vec3 } | null {
  let tMin = 0;
  let tMax = 1;
  let hitNx = 0;
  let hitNy = 0;
  let hitNz = 0;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ax < minX || ax > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    let nx = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      nx = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitNx = nx;
      hitNy = 0;
      hitNz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (ay < minY || ay > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - ay) * inv;
    let t2 = (maxY - ay) * inv;
    let ny = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      ny = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitNx = 0;
      hitNy = ny;
      hitNz = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (az < minZ || az > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    let nz = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      nz = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitNx = 0;
      hitNy = 0;
      hitNz = nz;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }

  if (tMin <= 0.001 || tMin > 1) return null;
  return {
    tEnter: tMin,
    normal: { x: hitNx, y: hitNy, z: hitNz },
  };
}

function pointToSegmentDistAndNormal(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): { dist: number; nx: number; ny: number; nz: number } {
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
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 1e-6) {
    return { dist, nx: dx / dist, ny: dy / dist, nz: dz / dist };
  }
  return { dist: 0, nx: 0, ny: 1, nz: 0 };
}

/**
 * Resolves solid physical collision for the bamboo pole segment `[basePos -> desiredTipPos]`
 * against tree wood trunks/boughs, buildings/walls (`boxColliders`), poles/rocks (`cylinderColliders`),
 * and terrain floor (`groundHeightFn`).
 *
 * Guarantees the returned `[basePos -> resolvedTip]` segment never passes through solid obstacles.
 */
export function resolveBambooPoleWorldCollision(
  basePos: Vec3,
  desiredTipPos: Vec3,
  poleRadius: number,
  trees: readonly TreeSpec[],
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  groundHeightFn: (x: number, z: number) => number,
): BambooWorldCollisionResult {
  const dx = desiredTipPos.x - basePos.x;
  const dy = desiredTipPos.y - basePos.y;
  const dz = desiredTipPos.z - basePos.z;
  const fullLen = Math.hypot(dx, dy, dz);
  if (fullLen < 0.05) {
    return {
      resolvedTip: { ...desiredTipPos },
      collided: false,
      collidedKind: null,
      blockedFraction: 1,
      impactPoint: null,
      impactNormal: { x: 0, y: 1, z: 0 },
      inFoliage: false,
    };
  }

  const segMinX = Math.min(basePos.x, desiredTipPos.x) - 1.5;
  const segMaxX = Math.max(basePos.x, desiredTipPos.x) + 1.5;
  const segMinZ = Math.min(basePos.z, desiredTipPos.z) - 1.5;
  const segMaxZ = Math.max(basePos.z, desiredTipPos.z) + 1.5;

  let bestT = 1.0;
  let collided = false;
  let collidedKind: BambooCollisionKind | null = null;
  let impactNormal: Vec3 = { x: 0, y: 1, z: 0 };

  const safeMinT = Math.min(0.92, Math.max(0.05, 0.42 / fullLen));

  const tryCapsuleCollision = (
    cap: SolidCapsule,
    kind: BambooCollisionKind,
  ) => {
    const minDist = cap.radius + poleRadius + 0.015;
    const pair = closestSegmentPair3D(
      basePos.x,
      basePos.y,
      basePos.z,
      desiredTipPos.x,
      desiredTipPos.y,
      desiredTipPos.z,
      cap.ax,
      cap.ay,
      cap.az,
      cap.bx,
      cap.by,
      cap.bz,
    );
    if (pair.distSq >= minDist * minDist) return;

    // Sweep along [0, bestT] to find the earliest entering sample and bisect cleanly
    const samples = 22;
    let prevSafeT = 0;
    let hitFound = false;
    let hitHi = bestT;
    let hitNx = 0;
    let hitNy = 1;
    let hitNz = 0;

    for (let s = 1; s <= samples; s++) {
      const t = (s / samples) * bestT;
      const px = basePos.x + dx * t;
      const py = basePos.y + dy * t;
      const pz = basePos.z + dz * t;
      const check = pointToSegmentDistAndNormal(
        px,
        py,
        pz,
        cap.ax,
        cap.ay,
        cap.az,
        cap.bx,
        cap.by,
        cap.bz,
      );
      if (check.dist < minDist) {
        hitFound = true;
        hitHi = t;
        hitNx = check.nx;
        hitNy = check.ny;
        hitNz = check.nz;
        break;
      }
      prevSafeT = t;
    }

    if (!hitFound) {
      // Closest point fell between sample points; fall back to pair.t1
      hitHi = Math.min(bestT, pair.t1);
      prevSafeT = Math.max(0, hitHi - 1 / samples);
      const px = basePos.x + dx * hitHi;
      const py = basePos.y + dy * hitHi;
      const pz = basePos.z + dz * hitHi;
      const check = pointToSegmentDistAndNormal(
        px,
        py,
        pz,
        cap.ax,
        cap.ay,
        cap.az,
        cap.bx,
        cap.by,
        cap.bz,
      );
      hitNx = check.nx;
      hitNy = check.ny;
      hitNz = check.nz;
    }

    let lo = prevSafeT;
    let hi = hitHi;
    for (let iter = 0; iter < 6; iter++) {
      const mid = (lo + hi) * 0.5;
      const px = basePos.x + dx * mid;
      const py = basePos.y + dy * mid;
      const pz = basePos.z + dz * mid;
      const check = pointToSegmentDistAndNormal(
        px,
        py,
        pz,
        cap.ax,
        cap.ay,
        cap.az,
        cap.bx,
        cap.by,
        cap.bz,
      );
      if (check.dist < minDist) {
        hi = mid;
        hitNx = check.nx;
        hitNy = check.ny;
        hitNz = check.nz;
      } else {
        lo = mid;
      }
    }

    const clampedT = Math.max(safeMinT, lo - 0.005);
    if (clampedT < bestT) {
      bestT = clampedT;
      collided = true;
      collidedKind = kind;
      impactNormal = { x: hitNx, y: hitNy, z: hitNz };
    }
  };

  // 1. Check nearby tree solid trunks & forked boughs + foliage presence
  let inFoliage = false;
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    if (
      t.x < segMinX - 4.5 ||
      t.x > segMaxX + 4.5 ||
      t.z < segMinZ - 4.5 ||
      t.z > segMaxZ + 4.5
    ) {
      continue;
    }
    const caps = extractTreeSolidCapsules(t, groundHeightFn);
    for (let c = 0; c < caps.length; c++) {
      tryCapsuleCollision(caps[c], 'tree_wood');
    }

    const canopy = computeTreeCanopySphere(t, groundHeightFn);
    const tipToCanopy = pointToSegmentDistAndNormal(
      canopy.x,
      canopy.y,
      canopy.z,
      basePos.x,
      basePos.y,
      basePos.z,
      basePos.x + dx * bestT,
      basePos.y + dy * bestT,
      basePos.z + dz * bestT,
    );
    if (tipToCanopy.dist <= canopy.radius) {
      inFoliage = true;
    }
  }

  // 2. Check world cylinder colliders (poles, rocks, kiosks)
  for (let i = 0; i < cylinderColliders.length; i++) {
    const col = cylinderColliders[i];
    if (
      col.x + col.radius < segMinX ||
      col.x - col.radius > segMaxX ||
      col.z + col.radius < segMinZ ||
      col.z - col.radius > segMaxZ
    ) {
      continue;
    }
    tryCapsuleCollision(
      {
        ax: col.x,
        ay: col.minY,
        az: col.z,
        bx: col.x,
        by: col.maxY,
        bz: col.z,
        radius: col.radius,
      },
      'structure',
    );
  }

  // 3. Check world box colliders (houses, walls, shops, stalls)
  for (let i = 0; i < boxColliders.length; i++) {
    const box = boxColliders[i];
    if (
      box.maxX < segMinX ||
      box.minX > segMaxX ||
      box.maxZ < segMinZ ||
      box.minZ > segMaxZ
    ) {
      continue;
    }
    const pad = poleRadius + 0.015;
    const hit = segmentAabbEntryT(
      basePos.x,
      basePos.y,
      basePos.z,
      dx,
      dy,
      dz,
      box.minX - pad,
      box.maxX + pad,
      box.minY - pad,
      box.maxY + pad,
      box.minZ - pad,
      box.maxZ + pad,
    );
    if (hit && hit.tEnter < bestT) {
      bestT = Math.max(safeMinT, hit.tEnter - 0.008);
      collided = true;
      collidedKind = 'structure';
      impactNormal = hit.normal;
    }
  }

  // 4. Check terrain floor along the remaining valid pole length [0, bestT]
  const groundSamples = 18;
  const minClear = poleRadius + 0.03;
  let prevGroundSafe = 0;
  for (let s = 1; s <= groundSamples; s++) {
    const t = (s / groundSamples) * bestT;
    const px = basePos.x + dx * t;
    const py = basePos.y + dy * t;
    const pz = basePos.z + dz * t;
    const gy = groundHeightFn(px, pz) + minClear;
    if (py < gy) {
      let lo = prevGroundSafe;
      let hi = t;
      for (let iter = 0; iter < 6; iter++) {
        const mid = (lo + hi) * 0.5;
        const mx = basePos.x + dx * mid;
        const my = basePos.y + dy * mid;
        const mz = basePos.z + dz * mid;
        if (my < groundHeightFn(mx, mz) + minClear) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      const clampedT = Math.max(safeMinT, lo - 0.005);
      if (clampedT < bestT) {
        bestT = clampedT;
        collided = true;
        collidedKind = 'ground';
        impactNormal = { x: 0, y: 1, z: 0 };
      }
      break;
    }
    prevGroundSafe = t;
  }

  const resolvedTip: Vec3 = {
    x: basePos.x + dx * bestT,
    y: basePos.y + dy * bestT,
    z: basePos.z + dz * bestT,
  };

  return {
    resolvedTip,
    collided,
    collidedKind,
    blockedFraction: bestT,
    impactPoint: collided ? { ...resolvedTip } : null,
    impactNormal,
    inFoliage,
  };
}

export interface BambooRigPhysicsState {
  initialized: boolean;
  currentYaw: number;
  currentPitch: number;
  yawVel: number;
  pitchVel: number;
  bendX: number;
  bendY: number;
  pokeOffset: number;
  pokeVel: number;
  pokeActiveTimer: number;
  blockedFraction: number;
  collidedKind: BambooCollisionKind | null;
  inFoliage: boolean;
  prevTipWorld: Vec3;
  hasPrevTipWorld: boolean;
  tipSpeed: number;
  tipVelocity: Vec3;
  resolvedBaseWorld: Vec3;
  resolvedTipWorld: Vec3;
  audioCooldownSec: number;
}

export function createInitialBambooRigPhysicsState(): BambooRigPhysicsState {
  return {
    initialized: false,
    currentYaw: 0,
    currentPitch: 0,
    yawVel: 0,
    pitchVel: 0,
    bendX: 0,
    bendY: 0,
    pokeOffset: 0,
    pokeVel: 0,
    pokeActiveTimer: 0,
    blockedFraction: 1,
    collidedKind: null,
    inFoliage: false,
    prevTipWorld: { x: 0, y: 0, z: 0 },
    hasPrevTipWorld: false,
    tipSpeed: 0,
    tipVelocity: { x: 0, y: 0, z: 0 },
    resolvedBaseWorld: { x: 0, y: 0, z: 0 },
    resolvedTipWorld: { x: 0, y: 0, z: 0 },
    audioCooldownSec: 0,
  };
}

export function resetBambooRigPhysicsState(state: BambooRigPhysicsState): void {
  state.initialized = false;
  state.yawVel = 0;
  state.pitchVel = 0;
  state.bendX = 0;
  state.bendY = 0;
  state.pokeOffset = 0;
  state.pokeVel = 0;
  state.pokeActiveTimer = 0;
  state.blockedFraction = 1;
  state.collidedKind = null;
  state.inFoliage = false;
  state.hasPrevTipWorld = false;
  state.tipSpeed = 0;
  state.tipVelocity = { x: 0, y: 0, z: 0 };
  state.audioCooldownSec = 0;
}

export interface StepBambooRigPhysicsInput {
  spec: BambooPoleSpec;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  playerPitch: number;
  eyeHeight: number;
  walkDistance: number;
  playerHorizSpeed: number;
  isGrounded: boolean;
  pokeTriggered?: boolean;
  trees: readonly TreeSpec[];
  boxColliders: readonly BoxCollider[];
  cylinderColliders: readonly CylinderCollider[];
  groundHeightFn: (x: number, z: number) => number;
  dt: number;
}

export interface StepBambooRigPhysicsOutput {
  baseWorld: Vec3;
  tipWorld: Vec3;
  collision: BambooWorldCollisionResult;
  justHitWood: boolean;
  justEnteredFoliage: boolean;
}

/**
 * Computes realistic bamboo pole kinematics (weight-based angular inertia, natural flex droop,
 * walking sway, forward poke thrust) and enforces solid physical obstacle collisions in world space.
 */
export function stepBambooRigPhysics(
  state: BambooRigPhysicsState,
  input: StepBambooRigPhysicsInput,
): StepBambooRigPhysicsOutput {
  const dt = clamp(input.dt, 0.001, 0.05);
  const { spec } = input;

  if (state.audioCooldownSec > 0) {
    state.audioCooldownSec = Math.max(0, state.audioCooldownSec - dt);
  }

  // Slight upward base tilt from hip/hands so long poles sit naturally angled ahead
  const targetPitch = clamp(input.playerPitch + 0.14, -1.25, 1.38);
  const targetYaw = input.playerYaw;

  if (!state.initialized) {
    state.initialized = true;
    state.currentYaw = targetYaw;
    state.currentPitch = targetPitch;
    state.yawVel = 0;
    state.pitchVel = 0;
  }

  // Weight/length-proportional inertia lag: light small bamboo tracks fast; giant 11.5m bamboo swings with mass
  const followStiffness = 1.0 / (0.045 + spec.inertiaLag * 0.24);
  const damping = 1.0 - Math.exp(-followStiffness * dt);

  const yawDelta = wrapAngleDelta(targetYaw, state.currentYaw);
  const pitchDelta = targetPitch - state.currentPitch;

  const prevYaw = state.currentYaw;
  const prevPitch = state.currentPitch;
  state.currentYaw += yawDelta * damping;
  state.currentPitch += pitchDelta * damping;

  const instYawVel = clamp(wrapAngleDelta(state.currentYaw, prevYaw) / dt, -14, 14);
  const instPitchVel = clamp((state.currentPitch - prevPitch) / dt, -14, 14);
  state.yawVel += (instYawVel - state.yawVel) * (1 - Math.exp(-12 * dt));
  state.pitchVel += (instPitchVel - state.pitchVel) * (1 - Math.exp(-12 * dt));

  // Lateral & vertical whip flex induced by weight + angular acceleration
  const flexScale = 0.03 + spec.flexDroopM * 0.18;
  const targetBendX = clamp(-state.yawVel * flexScale, -0.35, 0.35);
  const walkBobAmp = input.isGrounded ? Math.min(1, input.playerHorizSpeed / 5) * 0.035 : 0.01;
  const walkSwayY = Math.sin(input.walkDistance * 3.6) * walkBobAmp;
  const gravDroop = spec.flexDroopM * Math.max(0.25, Math.cos(state.currentPitch));
  const targetBendY = -gravDroop + clamp(-state.pitchVel * flexScale, -0.25, 0.25);

  const bendBlend = 1 - Math.exp(-9.5 * dt);
  state.bendX += (targetBendX - state.bendX) * bendBlend;
  state.bendY += (targetBendY - state.bendY) * bendBlend;

  if (input.pokeTriggered) {
    state.pokeActiveTimer = 0.36;
    state.pokeVel = 4.6 / (0.75 + spec.weightKg * 0.18);
  }
  if (state.pokeActiveTimer > 0) {
    state.pokeActiveTimer = Math.max(0, state.pokeActiveTimer - dt);
  }
  // Spring-damper thrust along pole axis
  const springAccel = -state.pokeOffset * 28.0 - state.pokeVel * 9.0;
  state.pokeVel += springAccel * dt;
  state.pokeOffset = clamp(state.pokeOffset + state.pokeVel * dt, -0.1, 0.56);

  // Hand grip base world position slightly right & below eye height (natural two-handed grip)
  const cosY = Math.cos(state.currentYaw);
  const sinY = Math.sin(state.currentYaw);
  const cosP = Math.cos(state.currentPitch);
  const sinP = Math.sin(state.currentPitch);

  const fwdX = -sinY * cosP;
  const fwdY = sinP;
  const fwdZ = -cosY * cosP;

  const rightX = cosY;
  const rightZ = -sinY;

  const baseWorld: Vec3 = {
    x: input.playerX + rightX * 0.16 + fwdX * (0.18 + state.pokeOffset),
    y: input.playerY + input.eyeHeight - 0.22 + walkSwayY + fwdY * (0.18 + state.pokeOffset),
    z: input.playerZ + rightZ * 0.16 + fwdZ * (0.18 + state.pokeOffset),
  };

  // Pole extends forward by its real lengthMeters (with natural gravity/whip bend at tip)
  const reachDist = spec.lengthMeters;
  const desiredTip: Vec3 = {
    x: baseWorld.x + fwdX * reachDist + rightX * state.bendX,
    y: baseWorld.y + fwdY * reachDist + state.bendY * 0.65,
    z: baseWorld.z + fwdZ * reachDist + rightZ * state.bendX,
  };

  const prevInFoliage = state.inFoliage;
  const prevCollidedWood = state.collidedKind === 'tree_wood' && state.blockedFraction < 0.98;

  const avgRadius = (spec.baseRadius + spec.tipRadius) * 0.5;
  const collision = resolveBambooPoleWorldCollision(
    baseWorld,
    desiredTip,
    avgRadius,
    input.trees,
    input.boxColliders,
    input.cylinderColliders,
    input.groundHeightFn,
  );

  // Smooth blockedFraction slightly on retraction recovery so it never snaps abruptly
  if (collision.blockedFraction < state.blockedFraction) {
    state.blockedFraction = collision.blockedFraction;
  } else {
    state.blockedFraction += (collision.blockedFraction - state.blockedFraction) * (1 - Math.exp(-14 * dt));
  }
  state.collidedKind = collision.collidedKind;
  state.inFoliage = collision.inFoliage;

  const tipWorld = collision.resolvedTip;
  if (state.hasPrevTipWorld) {
    const tvx = clamp((tipWorld.x - state.prevTipWorld.x) / dt, -26, 26);
    const tvy = clamp((tipWorld.y - state.prevTipWorld.y) / dt, -26, 26);
    const tvz = clamp((tipWorld.z - state.prevTipWorld.z) / dt, -26, 26);
    state.tipVelocity = { x: tvx, y: tvy, z: tvz };
    state.tipSpeed = Math.hypot(tvx, tvy, tvz);
  } else {
    state.tipVelocity = { x: 0, y: 0, z: 0 };
    state.tipSpeed = 0;
  }

  state.prevTipWorld = { ...tipWorld };
  state.hasPrevTipWorld = true;
  state.resolvedBaseWorld = { ...baseWorld };
  state.resolvedTipWorld = { ...tipWorld };

  let justHitWood = false;
  let justEnteredFoliage = false;
  if (state.audioCooldownSec <= 0) {
    if (!prevCollidedWood && collision.collidedKind === 'tree_wood' && collision.blockedFraction < 0.98) {
      justHitWood = true;
      state.audioCooldownSec = 0.22;
    } else if (!prevInFoliage && collision.inFoliage && state.tipSpeed > 1.8) {
      justEnteredFoliage = true;
      state.audioCooldownSec = 0.28;
    }
  }

  return {
    baseWorld,
    tipWorld,
    collision,
    justHitWood,
    justEnteredFoliage,
  };
}

export interface CutKiteBambooCandidate {
  cutState: CutKiteEntityState;
  trailingPositions?: Float32Array;
  trailingNodeCount?: number;
}

export interface BambooCutKiteInteractionResult {
  touching: boolean;
  touchTarget: 'kite' | 'line' | null;
  targetKite: CutKiteEntityState | null;
  untangleProgressPct: number;
  lineStillCaughtInBranches: boolean;
  freedKite: CutKiteEntityState | null;
  freedLineFromBranch: boolean;
  tooHighNeededMeters: number | null;
  tooHighKiteName: string | null;
}

/**
 * Contact-and-motion-based untangling ("desenroscar"):
 * - The player's non-penetrating bamboo pole (`[baseWorld -> tipWorld]`) must physically touch
 *   a tree-snagged kite (or its branch-caught trailing line).
 * - Moving, sweeping, or poking with `[F]`/Click shakes the kite on the branches, builds untangle
 *   progress against `snagResistance`, and releases the kite to fall physically under gravity when freed!
 * - Out-of-reach kites (beyond `reachMeters` or shielded behind solid trunks) cannot be dislodged.
 */
export function stepBambooCutKiteInteraction(
  candidates: readonly CutKiteBambooCandidate[],
  spec: BambooPoleSpec,
  baseWorld: Vec3,
  tipWorld: Vec3,
  tipVelocity: Vec3,
  tipSpeed: number,
  pokeTriggered: boolean,
  dt: number,
  nowSec = 0,
  obstacleIndex?: WorldObstacleSnagIndex | null,
): BambooCutKiteInteractionResult {
  const clampedDt = clamp(dt, 0.001, 0.05);
  const bx = baseWorld.x;
  const by = baseWorld.y;
  const bz = baseWorld.z;
  const tx = tipWorld.x;
  const ty = tipWorld.y;
  const tz = tipWorld.z;

  const poleDx = tx - bx;
  const poleDy = ty - by;
  const poleDz = tz - bz;
  const resolvedLen = Math.hypot(poleDx, poleDy, poleDz) || 1;
  const aimDirX = poleDx / resolvedLen;
  const aimDirY = poleDy / resolvedLen;
  const aimDirZ = poleDz / resolvedLen;

  // Forquilha / upper working section spans t in [0.35, 1.0] so even slightly low branches can be hooked
  const hookStartX = bx + poleDx * 0.32;
  const hookStartY = by + poleDy * 0.32;
  const hookStartZ = bz + poleDz * 0.32;

  let touchedCand: CutKiteBambooCandidate | null = null;
  let touchTarget: 'kite' | 'line' | null = null;
  let bestContactDist = Infinity;

  let tooHighKite: CutKiteEntityState | null = null;
  let tooHighDist = Infinity;

  const kiteContactRadius = 0.88 + spec.hookSpreadM * 0.9;
  const lineContactRadius = 0.72 + spec.hookSpreadM * 0.75;

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    const k = cand.cutState;
    if (k.collected) continue;

    // 1. Snagged kite on obstacle/branches OR dangling only by caught branch line
    if (isCutKiteSnagged(k)) {
      const kx = k.x + (k.snagShoveOffset?.x ?? 0);
      const ky = k.y + (k.snagShoveOffset?.y ?? 0);
      const kz = k.z + (k.snagShoveOffset?.z ?? 0);

      const distFromBase = Math.hypot(kx - bx, ky - by, kz - bz);

      // Check pole contact against kite body (using resolved non-penetrating pole segment!)
      const kitePt = pointToSegmentDistAndNormal(
        kx,
        ky,
        kz,
        hookStartX,
        hookStartY,
        hookStartZ,
        tx,
        ty,
        tz,
      );

      if (
        kitePt.dist <= kiteContactRadius &&
        distFromBase <= spec.reachMeters + 0.55 &&
        !obstacleIndex?.evaluateSolidSegmentBlock(bx, by, bz, kx, ky, kz)
      ) {
        if (kitePt.dist < bestContactDist) {
          bestContactDist = kitePt.dist;
          touchedCand = cand;
          touchTarget = 'kite';
        }
        continue;
      }

      // Check pole contact against caught branch line segment if trailing line is snagged
      if (k.snagLineCaughtOnBranch) {
        if (k.snagBranchPoint) {
          const lineSeg = closestSegmentPair3D(
            hookStartX,
            hookStartY,
            hookStartZ,
            tx,
            ty,
            tz,
            kx,
            ky,
            kz,
            k.snagBranchPoint.x,
            k.snagBranchPoint.y - 1.4,
            k.snagBranchPoint.z,
          );
          const lineD = Math.sqrt(lineSeg.distSq);
          if (lineD <= lineContactRadius && lineD < bestContactDist) {
            bestContactDist = lineD;
            touchedCand = cand;
            touchTarget = 'line';
            continue;
          }
        }
        if (cand.trailingPositions && (cand.trailingNodeCount ?? 0) >= 2) {
          const pos = cand.trailingPositions;
          const nCount = Math.min(cand.trailingNodeCount!, 12);
          for (let n = 0; n < nCount - 1; n++) {
            const p0 = n * 3;
            const p1 = (n + 1) * 3;
            const segPair = closestSegmentPair3D(
              hookStartX,
              hookStartY,
              hookStartZ,
              tx,
              ty,
              tz,
              pos[p0],
              pos[p0 + 1],
              pos[p0 + 2],
              pos[p1],
              pos[p1 + 1],
              pos[p1 + 2],
            );
            const segD = Math.sqrt(segPair.distSq);
            if (segD <= lineContactRadius && segD < bestContactDist) {
              bestContactDist = segD;
              touchedCand = cand;
              touchTarget = 'line';
            }
          }
        }
      }

      // Track whether player is aiming directly at an out-of-reach tree kite
      if (distFromBase > spec.reachMeters && distFromBase < 18.0) {
        const dot =
          ((kx - bx) / Math.max(0.01, distFromBase)) * aimDirX +
          ((ky - by) / Math.max(0.01, distFromBase)) * aimDirY +
          ((kz - bz) / Math.max(0.01, distFromBase)) * aimDirZ;
        if (dot > 0.78 && distFromBase < tooHighDist) {
          tooHighDist = distFromBase;
          tooHighKite = k;
        }
      }
    } else if (k.snagLineCaughtOnBranch && k.snagBranchPoint) {
      // Kite already shook off canopy leaves, but trailing line is still draped/taut on branch!
      const bp = k.snagBranchPoint;
      const distFromBase = Math.hypot(bp.x - bx, bp.y - by, bp.z - bz);
      const bpPt = pointToSegmentDistAndNormal(
        bp.x,
        bp.y,
        bp.z,
        hookStartX,
        hookStartY,
        hookStartZ,
        tx,
        ty,
        tz,
      );
      if (bpPt.dist <= lineContactRadius + 0.15 && distFromBase <= spec.reachMeters + 0.55) {
        if (bpPt.dist < bestContactDist) {
          bestContactDist = bpPt.dist;
          touchedCand = cand;
          touchTarget = 'line';
        }
      }
    }
  }

  // Slowly let unworked snags settle back slightly if untouched for > 2.5s
  for (let i = 0; i < candidates.length; i++) {
    const k = candidates[i].cutState;
    if (!isCutKiteSnagged(k) || candMatches(k, touchedCand?.cutState)) continue;
    if (
      (k.snagUntangleProgress ?? 0) > 0 &&
      nowSec - (k.lastBambooContactTime ?? 0) > 2.5
    ) {
      k.snagUntangleProgress = Math.max(0, (k.snagUntangleProgress ?? 0) - clampedDt * 0.08);
    }
  }

  if (!touchedCand || !touchTarget) {
    return {
      touching: false,
      touchTarget: null,
      targetKite: null,
      untangleProgressPct: 0,
      lineStillCaughtInBranches: false,
      freedKite: null,
      freedLineFromBranch: false,
      tooHighNeededMeters: tooHighKite ? tooHighDist : null,
      tooHighKiteName: tooHighKite ? tooHighKite.kiteName : null,
    };
  }

  const k = touchedCand.cutState;
  k.lastBambooContactTime = nowSec;

  // Case A: Kite already dropped from foliage, player pokes/lifts caught trailing line off branch
  if (!isCutKiteSnagged(k) && k.snagLineCaughtOnBranch) {
    const sweepEnergy = tipSpeed + (pokeTriggered ? 4.8 : 0);
    if (pokeTriggered || sweepEnergy > 1.2) {
      k.snagLineCaughtOnBranch = false;
      k.snagBranchPoint = null;
      k.hasLanded = false;
      k.vy = Math.min(k.vy, -1.5);
      return {
        touching: true,
        touchTarget: 'line',
        targetKite: k,
        untangleProgressPct: 100,
        lineStillCaughtInBranches: false,
        freedKite: null,
        freedLineFromBranch: true,
        tooHighNeededMeters: null,
        tooHighKiteName: null,
      };
    }
    return {
      touching: true,
      touchTarget: 'line',
      targetKite: k,
      untangleProgressPct: 90,
      lineStillCaughtInBranches: true,
      freedKite: null,
      freedLineFromBranch: false,
      tooHighNeededMeters: null,
      tooHighKiteName: null,
    };
  }

  // Case B: Tree-snagged kite! Physical contact + pole motion / poke works the snag loose
  if (!k.snagShoveOffset) k.snagShoveOffset = { x: 0, y: 0, z: 0 };
  if (!k.snagShoveVel) k.snagShoveVel = { x: 0, y: 0, z: 0 };

  const shoveStrength = pokeTriggered ? 2.6 : Math.min(2.2, tipSpeed * 0.35);
  if (shoveStrength > 0.08) {
    const impulseDirX = tipSpeed > 0.5 ? tipVelocity.x / tipSpeed : aimDirX;
    const impulseDirY = tipSpeed > 0.5 ? tipVelocity.y / tipSpeed : aimDirY;
    const impulseDirZ = tipSpeed > 0.5 ? tipVelocity.z / tipSpeed : aimDirZ;
    k.snagShoveVel.x = clamp(k.snagShoveVel.x + impulseDirX * shoveStrength * 0.75, -2.5, 2.5);
    k.snagShoveVel.y = clamp(k.snagShoveVel.y + impulseDirY * shoveStrength * 0.65, -2.2, 2.2);
    k.snagShoveVel.z = clamp(k.snagShoveVel.z + impulseDirZ * shoveStrength * 0.75, -2.5, 2.5);
  }

  const resistance = Math.max(0.45, k.snagResistance ?? 1.0);
  // Active pole movement/sweeping advances untangle progress; steady light contact ticks gently
  const continuousWork = Math.max(0.18, tipSpeed * 0.24) * clampedDt;
  const pokeWork = pokeTriggered ? 0.42 : 0;
  const targetBonus = touchTarget === 'line' && k.snagLineCaughtOnBranch ? 1.25 : 1.0;

  let progress = (k.snagUntangleProgress ?? 0) + ((continuousWork + pokeWork) * targetBonus) / resistance;

  // Touching/moving the caught branch line frees the branch line entanglement partway through
  if (touchTarget === 'line' && k.snagLineCaughtOnBranch && progress >= 0.42) {
    k.snagLineCaughtOnBranch = false;
  }

  k.snagUntangleProgress = clamp(progress, 0, 1);

  if (k.snagUntangleProgress >= 1.0) {
    // Freed from obstacle/branches! Apply realistic release momentum so it falls physically to the floor
    const keepLineCaught = Boolean(k.snagLineCaughtOnBranch);
    const prevBranchPt = k.snagBranchPoint ?? null;
    k.treeSnagged = false;
    k.snaggedTreeId = null;
    k.obstacleSnagged = false;
    k.snagKind = null;
    k.snagBy = null;
    k.snagObstacleId = null;
    k.snagPartLabel = null;
    k.snagAnchor = null;
    k.snagNormal = null;
    k.snagTangent = null;
    k.snagRabiolaParamU = null;
    k.snagLineParamU = null;
    k.snagWindLoad = 0;
    k.snagReleaseThreshold = undefined;
    k.snagLineCaughtOnBranch = keepLineCaught;
    k.snagBranchPoint = keepLineCaught ? prevBranchPt : null;
    k.treeReleaseImmunitySec = 3.2;
    k.hasLanded = false;
    k.x += k.snagShoveOffset.x;
    k.y += k.snagShoveOffset.y;
    k.z += k.snagShoveOffset.z;
    k.snagShoveOffset = { x: 0, y: 0, z: 0 };
    k.snagShoveVel = { x: 0, y: 0, z: 0 };

    const pushSpeed = 1.15 + (pokeTriggered ? 0.55 : 0.2);
    k.vx = aimDirX * pushSpeed * 0.7 + (tipSpeed > 0.4 ? (tipVelocity.x / tipSpeed) * 0.65 : 0);
    k.vy = -1.95;
    k.vz = aimDirZ * pushSpeed * 0.7 + (tipSpeed > 0.4 ? (tipVelocity.z / tipSpeed) * 0.65 : 0);

    return {
      touching: true,
      touchTarget,
      targetKite: k,
      untangleProgressPct: 100,
      lineStillCaughtInBranches: Boolean(k.snagLineCaughtOnBranch),
      freedKite: k,
      freedLineFromBranch: false,
      tooHighNeededMeters: null,
      tooHighKiteName: null,
    };
  }

  return {
    touching: true,
    touchTarget,
    targetKite: k,
    untangleProgressPct: Math.round(k.snagUntangleProgress * 100),
    lineStillCaughtInBranches: Boolean(k.snagLineCaughtOnBranch),
    freedKite: null,
    freedLineFromBranch: false,
    tooHighNeededMeters: null,
    tooHighKiteName: null,
  };
}

function candMatches(a: CutKiteEntityState, b: CutKiteEntityState | undefined): boolean {
  return Boolean(b && a.cutId === b.cutId);
}
