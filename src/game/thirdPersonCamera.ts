import type { BoxCollider, CylinderCollider } from './types';
import type { ColliderQueryFn } from './worldLayout';

export type CameraViewMode = 'first_person' | 'third_person';

export interface ThirdPersonCameraInput {
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  yaw: number;
  pitch: number;
  desiredDistance: number;
  shoulderOffsetX?: number;
  minDistance?: number;
  wallMargin?: number;
  minGroundClearance?: number;
  lookAheadDistance?: number;
  boxColliders: readonly BoxCollider[];
  cylinderColliders: readonly CylinderCollider[];
  colliderQuery?: ColliderQueryFn;
  groundHeightFn?: (x: number, z: number, refY?: number) => number;
}

export interface ThirdPersonCameraResult {
  x: number;
  y: number;
  z: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  effectiveDistance: number;
  collided: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Ray-AABB slab intersection on segment P(t) = A + t * (B - A), t in [0, 1].
 * Returns earliest hit fraction t in [0, 1], or null if no hit.
 */
function intersectSegmentBox(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  box: BoxCollider,
  margin: number,
): number | null {
  const minX = box.minX - margin;
  const maxX = box.maxX + margin;
  const minY = box.minY - margin * 0.6;
  const maxY = box.maxY + margin * 0.6;
  const minZ = box.minZ - margin;
  const maxZ = box.maxZ + margin;

  // Skip if origin itself is already strictly inside expanded box (e.g. roof/doorway overlap)
  if (
    ax > minX &&
    ax < maxX &&
    ay > minY &&
    ay < maxY &&
    az > minZ &&
    az < maxZ
  ) {
    return null;
  }

  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;

  let tMin = 0;
  let tMax = 1;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ax < minX || ax > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (ay < minY || ay > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - ay) * inv;
    let t2 = (maxY - ay) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (az < minZ || az > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}

/**
 * Segment vs vertical finite cylinder intersection (ray-circle in XZ + Y interval check).
 */
function intersectSegmentCylinder(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cyl: CylinderCollider,
  margin: number,
): number | null {
  const r = cyl.radius + margin;
  const r2 = r * r;

  const fx = ax - cyl.x;
  const fz = az - cyl.z;
  // Ignore if origin is inside expanded cylinder
  if (fx * fx + fz * fz < r2 && ay >= cyl.minY - margin && ay <= cyl.maxY + margin) {
    return null;
  }

  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;

  const a = dx * dx + dz * dz;
  if (a < 1e-8) return null;

  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - r2;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const sqrtDisc = Math.sqrt(disc);
  const t = (-b - sqrtDisc) / (2 * a);
  if (t < 0 || t > 1) return null;

  const hitY = ay + dy * t;
  if (hitY < cyl.minY - margin * 0.5 || hitY > cyl.maxY + margin * 0.5) {
    return null;
  }
  return t;
}

function sweepSegmentAgainstWorld(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  boxes: readonly BoxCollider[],
  cylinders: readonly CylinderCollider[],
  margin: number,
): number {
  let bestT = 1;
  for (let i = 0; i < boxes.length; i++) {
    const t = intersectSegmentBox(ax, ay, az, bx, by, bz, boxes[i], margin);
    if (t !== null && t < bestT) {
      bestT = t;
    }
  }
  for (let i = 0; i < cylinders.length; i++) {
    const t = intersectSegmentCylinder(ax, ay, az, bx, by, bz, cylinders[i], margin);
    if (t !== null && t < bestT) {
      bestT = t;
    }
  }
  return bestT;
}

/**
 * Computes collision-safe third-person camera placement behind the character.
 * Sweeps both lateral shoulder offset and backward boom against walls, houses,
 * trees/poles, and terrain surfaces so obstacles never clip between camera and player.
 */
export function computeThirdPersonCameraPlacement(
  input: ThirdPersonCameraInput,
): ThirdPersonCameraResult {
  const wallMargin = input.wallMargin ?? 0.26;
  const minDist = input.minDistance ?? 0.55;
  const minGroundClearance = input.minGroundClearance ?? 0.36;
  const shoulderOffsetX = input.shoulderOffsetX ?? 0.26;
  const lookAheadDist = input.lookAheadDistance ?? 10.0;

  const cosP = Math.cos(input.pitch);
  const sinP = Math.sin(input.pitch);
  const sinY = Math.sin(input.yaw);
  const cosY = Math.cos(input.yaw);

  // Forward look unit vector (matches FirstPerson camera orientation: yaw=0 -> -Z, pitch>0 -> +Y)
  const fwdX = -sinY * cosP;
  const fwdY = sinP;
  const fwdZ = -cosY * cosP;

  // Camera right vector
  const rightX = cosY;
  const rightZ = -sinY;

  const reach = Math.max(input.desiredDistance, minDist) + Math.abs(shoulderOffsetX) + 1.5;
  const queryResult = input.colliderQuery
    ? input.colliderQuery(
        input.pivotX - reach,
        input.pivotX + reach,
        input.pivotZ - reach,
        input.pivotZ + reach,
      )
    : { boxes: input.boxColliders, cylinders: input.cylinderColliders };

  // 1. Sweep lateral shoulder offset first so standing beside a wall slides shoulder inward cleanly
  const desiredShoulderX = input.pivotX + rightX * shoulderOffsetX;
  const desiredShoulderY = input.pivotY;
  const desiredShoulderZ = input.pivotZ + rightZ * shoulderOffsetX;

  let shoulderT = 1;
  if (Math.abs(shoulderOffsetX) > 1e-4) {
    shoulderT = sweepSegmentAgainstWorld(
      input.pivotX,
      input.pivotY,
      input.pivotZ,
      desiredShoulderX,
      desiredShoulderY,
      desiredShoulderZ,
      queryResult.boxes,
      queryResult.cylinders,
      wallMargin,
    );
    if (shoulderT < 1) {
      shoulderT = clamp(shoulderT - 0.05, 0, 1);
    }
  }

  const originX = input.pivotX + (desiredShoulderX - input.pivotX) * shoulderT;
  const originY = input.pivotY;
  const originZ = input.pivotZ + (desiredShoulderZ - input.pivotZ) * shoulderT;

  // 2. Desired rear camera position along -fwd
  const dist = Math.max(minDist, input.desiredDistance);
  let targetCamX = originX - fwdX * dist;
  let targetCamY = originY - fwdY * dist;
  let targetCamZ = originZ - fwdZ * dist;

  // Lift camera cleanly above ground/roof when player looks high into the sky
  if (input.groundHeightFn) {
    const floorAtDesired = input.groundHeightFn(targetCamX, targetCamZ, input.pivotY);
    if (targetCamY < floorAtDesired + minGroundClearance) {
      targetCamY = floorAtDesired + minGroundClearance;
    }
  }

  // 3. Sweep boom segment from shoulder origin to desired camera position
  const hitT = sweepSegmentAgainstWorld(
    originX,
    originY,
    originZ,
    targetCamX,
    targetCamY,
    targetCamZ,
    queryResult.boxes,
    queryResult.cylinders,
    wallMargin,
  );

  let collided = false;
  let camX = targetCamX;
  let camY = targetCamY;
  let camZ = targetCamZ;

  if (hitT < 1) {
    collided = true;
    const safeT = clamp(hitT * 0.94, Math.min(0.22, minDist / dist), 1);
    camX = originX + (targetCamX - originX) * safeT;
    camY = originY + (targetCamY - originY) * safeT;
    camZ = originZ + (targetCamZ - originZ) * safeT;
  }

  // 4. Final terrain/surface clearance guard at actual resolved (camX, camZ)
  if (input.groundHeightFn) {
    const floorAtCam = input.groundHeightFn(camX, camZ, input.pivotY);
    if (camY < floorAtCam + minGroundClearance) {
      camY = floorAtCam + minGroundClearance;
    }
  }

  const effectiveDistance = Math.hypot(
    camX - originX,
    camY - originY,
    camZ - originZ,
  );

  // Look-at target projects along player's aim ray from shoulder origin so crosshair matches view
  const lookAtX = originX + fwdX * lookAheadDist;
  const lookAtY = originY + fwdY * lookAheadDist;
  const lookAtZ = originZ + fwdZ * lookAheadDist;

  return {
    x: camX,
    y: camY,
    z: camZ,
    lookAtX,
    lookAtY,
    lookAtZ,
    effectiveDistance,
    collided,
  };
}
