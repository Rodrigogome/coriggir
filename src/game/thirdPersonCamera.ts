import type { BoxCollider, CylinderCollider } from './types';
import type { ColliderQueryFn } from './worldLayout';

export type CameraViewMode = 'first_person' | 'third_person' | 'kite_cam';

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
  playerCapsuleRadius?: number;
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

  // 4. Prevent camera from clipping inside the player's own torso/head capsule when orbiting steeply
  const relCamX = camX - input.pivotX;
  const relCamZ = camZ - input.pivotZ;
  const horizFromBody = Math.hypot(relCamX, relCamZ);
  const minSelfClearR = input.playerCapsuleRadius ?? 0.44;
  if (
    minSelfClearR > 0 &&
    horizFromBody < minSelfClearR &&
    camY >= input.pivotY - 1.25 &&
    camY <= input.pivotY + 0.42
  ) {
    const pushDirX = horizFromBody > 1e-4 ? relCamX / horizFromBody : sinY;
    const pushDirZ = horizFromBody > 1e-4 ? relCamZ / horizFromBody : cosY;
    camX = input.pivotX + pushDirX * minSelfClearR;
    camZ = input.pivotZ + pushDirZ * minSelfClearR;
  }

  // 5. Final terrain/surface clearance guard at actual resolved (camX, camZ)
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

export interface KiteChaseCameraInput {
  kiteX: number;
  kiteY: number;
  kiteZ: number;
  kiteScale?: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  windX?: number;
  windZ?: number;
  /** Controlled user horizontal orbit offset (radians) around the kite chase axis */
  yawOffset?: number;
  /** Controlled pitch offset (radians; positive lifts camera higher / tilts steeper down) */
  pitchOffset?: number;
  boxColliders: readonly BoxCollider[];
  cylinderColliders: readonly CylinderCollider[];
  colliderQuery?: ColliderQueryFn;
  groundHeightFn?: (x: number, z: number, refY?: number) => number;
}

export interface KiteChaseCameraResult extends ThirdPersonCameraResult {
  /** Horizontal yaw angle (Three.js YXZ convention) of the camera view direction */
  viewYaw: number;
}

/**
 * Computes aerial chase-cam framing inspired by real kite-cam footage:
 * sits slightly behind and above the flying kite on the far downwind side,
 * framing the kite in foreground/lower-mid while looking forward and downward
 * toward the neighborhood, rooftops, and player below.
 */
export function computeKiteChaseCameraPlacement(
  input: KiteChaseCameraInput,
): KiteChaseCameraResult {
  const kScale = Math.max(0.8, Math.min(3.4, input.kiteScale ?? 2.2));
  const sizeBoost = Math.max(0, (kScale - 1.8) * 0.65);

  const dxPK = input.kiteX - input.playerX;
  const dyPK = input.kiteY - input.playerY;
  const dzPK = input.kiteZ - input.playerZ;
  const horizSpan = Math.hypot(dxPK, dzPK);

  // Base vector pointing from player outward to kite (where camera sits behind the kite)
  let awayX = 0;
  let awayZ = -1;
  if (horizSpan > 0.6) {
    awayX = dxPK / horizSpan;
    awayZ = dzPK / horizSpan;
  } else {
    const windLen = Math.hypot(input.windX ?? 0, input.windZ ?? 0);
    if (windLen > 0.1) {
      awayX = (input.windX ?? 0) / windLen;
      awayZ = (input.windZ ?? 0) / windLen;
    }
  }

  // Rotate chase offset gently by user-controlled yawOffset
  const yawOff = input.yawOffset ?? 0;
  const cosO = Math.cos(yawOff);
  const sinO = Math.sin(yawOff);
  const offsetDirX = awayX * cosO + awayZ * sinO;
  const offsetDirZ = -awayX * sinO + awayZ * cosO;

  // Pitch offset allows controlled elevation look adjustments without losing kite framing
  const pitchOff = clamp(input.pitchOffset ?? 0, -0.45, 0.72);
  const baseBackDist = 4.6 + sizeBoost;
  const backDist = Math.max(2.6, baseBackDist * Math.cos(pitchOff * 0.45));
  const upOffset = Math.max(0.75, 2.25 + sizeBoost * 0.45 + pitchOff * 2.5);

  const desiredCamX = input.kiteX + offsetDirX * backDist;
  const desiredCamY = input.kiteY + upOffset;
  const desiredCamZ = input.kiteZ + offsetDirZ * backDist;

  const reach = backDist + 2.5;
  const queryResult = input.colliderQuery
    ? input.colliderQuery(
        Math.min(input.kiteX, desiredCamX) - 2.0,
        Math.max(input.kiteX, desiredCamX) + 2.0,
        Math.min(input.kiteZ, desiredCamZ) - 2.0,
        Math.max(input.kiteZ, desiredCamZ) + 2.0,
      )
    : { boxes: input.boxColliders, cylinders: input.cylinderColliders };

  const wallMargin = 0.42;
  const hitT = sweepSegmentAgainstWorld(
    input.kiteX,
    input.kiteY,
    input.kiteZ,
    desiredCamX,
    desiredCamY,
    desiredCamZ,
    queryResult.boxes,
    queryResult.cylinders,
    wallMargin,
  );

  let collided = false;
  let camX = desiredCamX;
  let camY = desiredCamY;
  let camZ = desiredCamZ;
  const minKiteClearDist = 2.0 + sizeBoost * 0.35;

  if (hitT < 1) {
    collided = true;
    const totalDist = Math.hypot(
      desiredCamX - input.kiteX,
      desiredCamY - input.kiteY,
      desiredCamZ - input.kiteZ,
    );
    const minT = totalDist > 1e-3 ? clamp(minKiteClearDist / totalDist, 0.25, 0.92) : 0.45;
    const safeT = clamp(hitT * 0.92, minT, 1);
    camX = input.kiteX + (desiredCamX - input.kiteX) * safeT;
    camY = input.kiteY + (desiredCamY - input.kiteY) * safeT;
    camZ = input.kiteZ + (desiredCamZ - input.kiteZ) * safeT;
  }

  // Ensure minimum distance from the kite itself so the kite mesh never clips the near lens
  const dxCK = camX - input.kiteX;
  const dyCK = camY - input.kiteY;
  const dzCK = camZ - input.kiteZ;
  const distFromKite = Math.hypot(dxCK, dyCK, dzCK);
  if (distFromKite < minKiteClearDist) {
    if (distFromKite > 1e-4) {
      const s = minKiteClearDist / distFromKite;
      camX = input.kiteX + dxCK * s;
      camY = input.kiteY + dyCK * s;
      camZ = input.kiteZ + dzCK * s;
    } else {
      camX = input.kiteX + offsetDirX * minKiteClearDist;
      camY = input.kiteY + 1.4;
      camZ = input.kiteZ + offsetDirZ * minKiteClearDist;
    }
  }

  // Prevent dipping into terrain or rooftops
  if (input.groundHeightFn) {
    const floorAtCam = input.groundHeightFn(camX, camZ, input.kiteY);
    if (camY < floorAtCam + 1.05) {
      camY = floorAtCam + 1.05;
    }
  }

  // Frame kite cleanly in the lower-mid / foreground while keeping rooftops & player below in view
  const totalSpan3d = Math.hypot(dxPK, dyPK, dzPK);
  const downwardBlend = totalSpan3d > 2 ? 0.36 : 0.22;
  const lookAtX = input.kiteX + (input.playerX - input.kiteX) * downwardBlend;
  const lookAtY = input.kiteY + (input.playerY + 0.9 - input.kiteY) * (downwardBlend * 0.88);
  const lookAtZ = input.kiteZ + (input.playerZ - input.kiteZ) * downwardBlend;

  // Horizontal yaw of the camera forward direction (Three.js -sin(yaw), -cos(yaw))
  const fwdX = lookAtX - camX;
  const fwdZ = lookAtZ - camZ;
  const viewYaw = Math.hypot(fwdX, fwdZ) > 1e-4 ? Math.atan2(-fwdX, -fwdZ) : 0;

  void reach;
  return {
    x: camX,
    y: camY,
    z: camZ,
    lookAtX,
    lookAtY,
    lookAtZ,
    effectiveDistance: Math.hypot(camX - input.kiteX, camY - input.kiteY, camZ - input.kiteZ),
    collided,
    viewYaw,
  };
}
