import type { PowerWireSpan } from './kiteLine';
import type {
  TailObstacleContactOut,
  TailObstacleResolver,
  TailObstacleSegmentOut,
} from './TailPhysics';
import type { HouseSpec, PoleSpec, TreeSpec, WallSpec, WorldPropSpec } from './types';

export type ObstacleSnagKind =
  | 'power_wire'
  | 'pole'
  | 'tree_branch'
  | 'tree_canopy'
  | 'palm'
  | 'roof'
  | 'antenna'
  | 'balcony_eave'
  | 'wall'
  | 'prop';

export type ObstacleSnagBy = 'body' | 'rabiola' | 'line';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface ObstacleWireSegment {
  id: string;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  radius: number;
  tx: number;
  ty: number;
  tz: number;
}

export interface ObstacleCapsule {
  id: string;
  kind: ObstacleSnagKind;
  partLabel: string;
  solid: boolean;
  resistance: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  radius: number;
}

export interface ObstacleSphere {
  id: string;
  kind: ObstacleSnagKind;
  partLabel: string;
  solid: boolean;
  resistance: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  radiusY?: number;
}

export interface RabiolaClearanceResult {
  collided: boolean;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  softContact: boolean;
}

export interface RabiolaSegmentClearanceResult {
  collided: boolean;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  nx: number;
  ny: number;
  nz: number;
  softContact: boolean;
}

export interface ObstacleHouseEntry {
  id: string;
  spec: HouseSpec;
  cosY: number;
  sinY: number;
  maxHalfExtentXZ: number;
  maxTopY: number;
}

export interface ObstacleOrientedBox {
  id: string;
  kind: ObstacleSnagKind;
  partLabel: string;
  solid: boolean;
  resistance: number;
  cx: number;
  cy: number;
  cz: number;
  halfW: number;
  halfH: number;
  halfD: number;
  cosY: number;
  sinY: number;
  tiltX: number; // local X rotation (e.g. pitched roof / awning)
}

export interface ObstacleSnagHit {
  snagKind: ObstacleSnagKind;
  snagBy: ObstacleSnagBy;
  obstacleId: string;
  partLabel: string;
  contactPoint: Vec3Like;
  normal: Vec3Like;
  tangent: Vec3Like;
  resistance: number;
  rabiolaParamU: number;
  lineParamU: number;
  solidPushOut: Vec3Like | null;
}

export interface ObstacleSegmentHit {
  obstacleId: string;
  kind: ObstacleSnagKind;
  partLabel: string;
  t: number;
  point: Vec3Like;
  normal: Vec3Like;
}

export interface BotObstacleRiskResult {
  hasRisk: boolean;
  riskLevel: number;
  kind: ObstacleSnagKind | null;
  avoidX: number;
  avoidY: number;
  avoidZ: number;
  linePathRisk: number;
  nearestDist: number;
}

export interface ObstacleExtraBoxInput {
  id: string;
  kind?: ObstacleSnagKind;
  partLabel?: string;
  solid?: boolean;
  resistance?: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  rotationY?: number;
}

export interface ObstacleIndexInput {
  houses?: readonly HouseSpec[];
  poles?: readonly PoleSpec[];
  walls?: readonly WallSpec[];
  trees?: readonly TreeSpec[];
  props?: readonly WorldPropSpec[];
  powerWireSpans?: readonly PowerWireSpan[];
  extraSolidBoxes?: readonly ObstacleExtraBoxInput[];
  groundHeightFn?: (x: number, z: number) => number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hashGridKey(gx: number, gz: number): number {
  return ((gx + 2048) << 14) ^ (gz + 2048);
}

interface ClosestPointScratch {
  x: number;
  y: number;
  z: number;
  t: number;
  distSq: number;
}

function closestPointOnSegmentInto(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  out: ClosestPointScratch,
): void {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  const t = lenSq > 1e-8 ? clamp(((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq, 0, 1) : 0;
  const x = ax + abx * t;
  const y = ay + aby * t;
  const z = az + abz * t;
  const dx = px - x;
  const dy = py - y;
  const dz = pz - z;
  out.x = x;
  out.y = y;
  out.z = z;
  out.t = t;
  out.distSq = dx * dx + dy * dy + dz * dz;
}

function closestPointOnSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): { x: number; y: number; z: number; t: number; distSq: number } {
  const out = { x: 0, y: 0, z: 0, t: 0, distSq: 0 };
  closestPointOnSegmentInto(px, py, pz, ax, ay, az, bx, by, bz, out);
  return out;
}

interface ClosestSegmentPairScratch {
  distSq: number;
  tA: number;
  tB: number;
  ptAx: number;
  ptAy: number;
  ptAz: number;
  ptBx: number;
  ptBy: number;
  ptBz: number;
}

function closestSegmentPairInto(
  a0x: number,
  a0y: number,
  a0z: number,
  a1x: number,
  a1y: number,
  a1z: number,
  b0x: number,
  b0y: number,
  b0z: number,
  b1x: number,
  b1y: number,
  b1z: number,
  out: ClosestSegmentPairScratch,
): void {
  const ux = a1x - a0x;
  const uy = a1y - a0y;
  const uz = a1z - a0z;
  const vx = b1x - b0x;
  const vy = b1y - b0y;
  const vz = b1z - b0z;
  const wx = a0x - b0x;
  const wy = a0y - b0y;
  const wz = a0z - b0z;

  const a = ux * ux + uy * uy + uz * uz;
  const b = ux * vx + uy * vy + uz * vz;
  const c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz;
  const e = vx * wx + vy * wy + vz * wz;
  const denom = a * c - b * b;

  let sN: number;
  let sD = denom;
  let tN: number;
  let tD = denom;

  if (denom < 1e-8) {
    sN = 0;
    sD = 1;
    tN = e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0) {
      sN = 0;
      tN = e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = e + b;
      tD = c;
    }
  }

  if (tN < 0) {
    tN = 0;
    if (-d < 0) {
      sN = 0;
    } else if (-d > a) {
      sN = sD;
    } else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0) {
      sN = 0;
    } else if (-d + b > a) {
      sN = sD;
    } else {
      sN = -d + b;
      sD = a;
    }
  }

  const sc = Math.abs(sN) < 1e-8 ? 0 : sN / sD;
  const tc = Math.abs(tN) < 1e-8 ? 0 : tN / tD;

  const ptAx = a0x + sc * ux;
  const ptAy = a0y + sc * uy;
  const ptAz = a0z + sc * uz;
  const ptBx = b0x + tc * vx;
  const ptBy = b0y + tc * vy;
  const ptBz = b0z + tc * vz;
  const dx = ptAx - ptBx;
  const dy = ptAy - ptBy;
  const dz = ptAz - ptBz;
  out.distSq = dx * dx + dy * dy + dz * dz;
  out.tA = sc;
  out.tB = tc;
  out.ptAx = ptAx;
  out.ptAy = ptAy;
  out.ptAz = ptAz;
  out.ptBx = ptBx;
  out.ptBy = ptBy;
  out.ptBz = ptBz;
}

function closestSegmentPair(
  a0x: number,
  a0y: number,
  a0z: number,
  a1x: number,
  a1y: number,
  a1z: number,
  b0x: number,
  b0y: number,
  b0z: number,
  b1x: number,
  b1y: number,
  b1z: number,
): { distSq: number; tA: number; tB: number; ptA: Vec3Like; ptB: Vec3Like } {
  const tmp: ClosestSegmentPairScratch = {
    distSq: 0,
    tA: 0,
    tB: 0,
    ptAx: 0,
    ptAy: 0,
    ptAz: 0,
    ptBx: 0,
    ptBy: 0,
    ptBz: 0,
  };
  closestSegmentPairInto(a0x, a0y, a0z, a1x, a1y, a1z, b0x, b0y, b0z, b1x, b1y, b1z, tmp);
  return {
    distSq: tmp.distSq,
    tA: tmp.tA,
    tB: tmp.tB,
    ptA: { x: tmp.ptAx, y: tmp.ptAy, z: tmp.ptAz },
    ptB: { x: tmp.ptBx, y: tmp.ptBy, z: tmp.ptBz },
  };
}

function worldToLocalXZ(
  wx: number,
  wz: number,
  ox: number,
  oz: number,
  cosY: number,
  sinY: number,
): { lx: number; lz: number } {
  const dx = wx - ox;
  const dz = wz - oz;
  // R_y(rotationY)^T = R_y(-rotationY): lx = dx*cos - dz*sin, lz = dx*sin + dz*cos
  return {
    lx: dx * cosY - dz * sinY,
    lz: dx * sinY + dz * cosY,
  };
}

function localToWorldVecXZ(
  vx: number,
  vz: number,
  cosY: number,
  sinY: number,
): { x: number; z: number } {
  return {
    x: vx * cosY + vz * sinY,
    z: -vx * sinY + vz * cosY,
  };
}

function rotateLocalPointEuler(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  cz: number,
  cosY: number,
  sinY: number,
): Vec3Like {
  return {
    x: cx + px * cosY + pz * sinY,
    y: cy + py,
    z: cz - px * sinY + pz * cosY,
  };
}

/**
 * Exact palm trunk curve matching organicMeshes.ts `createCoconutPalmGeo`:
 * 6 stacked tapered cylinders leaning along local +Z, rotated by tree.rotationY.
 */
export function buildPalmCapsules(
  tree: TreeSpec,
  baseY: number,
): { trunkCapsules: ObstacleCapsule[]; frondCapsules: ObstacleCapsule[]; crownSphere: ObstacleSphere } {
  const scale = Math.max(0.45, tree.scale || 1);
  const cosY = Math.cos(tree.rotationY);
  const sinY = Math.sin(tree.rotationY);

  const trunkSegs = 6;
  const trunkCapsules: ObstacleCapsule[] = [];
  let curX = 0;
  let curY = 0;
  let curZ = 0;

  for (let s = 0; s < trunkSegs; s++) {
    const segLen = 1.05 * scale;
    const tiltZ = 0.15 * (0.28 + s * 0.25);
    const dirY = Math.cos(tiltZ);
    const dirZ = Math.sin(tiltZ);
    const nextX = curX;
    const nextY = curY + dirY * segLen;
    const nextZ = curZ + dirZ * segLen;

    const aW = rotateLocalPointEuler(curX, curY, curZ, tree.x, baseY, tree.z, cosY, sinY);
    const bW = rotateLocalPointEuler(nextX, nextY, nextZ, tree.x, baseY, tree.z, cosY, sinY);
    const r = (0.22 - s * 0.022) * scale;
    trunkCapsules.push({
      id: tree.id,
      kind: 'palm',
      partLabel: 'tronco de coqueiro',
      solid: true,
      resistance: 1.05,
      ax: aW.x,
      ay: aW.y,
      az: aW.z,
      bx: bW.x,
      by: bW.y,
      bz: bW.z,
      radius: Math.max(0.11, r),
    });
    curX = nextX;
    curY = nextY;
    curZ = nextZ;
  }

  const crownW = rotateLocalPointEuler(curX, curY, curZ, tree.x, baseY, tree.z, cosY, sinY);
  const frondCapsules: ObstacleCapsule[] = [];
  const frondCount = 10;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + tree.rotationY;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const pitchLift = i % 2 === 0 ? 0.56 : 0.18;
    const midR = 1.28 * scale;
    const tipR = 2.48 * scale;
    const midY = crownW.y + pitchLift * scale;
    const tipY = crownW.y + (pitchLift - 0.88) * scale;

    // Inner rising section + outer arching tip section
    frondCapsules.push({
      id: tree.id,
      kind: 'palm',
      partLabel: 'folha de coqueiro',
      solid: false,
      resistance: 0.92,
      ax: crownW.x,
      ay: crownW.y,
      az: crownW.z,
      bx: crownW.x + dirX * midR,
      by: midY,
      bz: crownW.z + dirZ * midR,
      radius: 0.22 * scale,
    });
    frondCapsules.push({
      id: tree.id,
      kind: 'palm',
      partLabel: 'ponta da folha de coqueiro',
      solid: false,
      resistance: 0.78,
      ax: crownW.x + dirX * midR,
      ay: midY,
      az: crownW.z + dirZ * midR,
      bx: crownW.x + dirX * tipR,
      by: tipY,
      bz: crownW.z + dirZ * tipR,
      radius: 0.18 * scale,
    });
  }

  const crownSphere: ObstacleSphere = {
    id: tree.id,
    kind: 'palm',
    partLabel: 'copa do coqueiro',
    solid: false,
    resistance: 0.95,
    x: crownW.x,
    y: crownW.y - 0.08 * scale,
    z: crownW.z,
    radius: 2.15 * scale,
    radiusY: 1.18 * scale,
  };

  return { trunkCapsules, frondCapsules, crownSphere };
}

/**
 * Exact broadleaf/pine/ipe limbs matching `createOrganicTreeTrunkGeo` in organicMeshes.ts.
 */
export function buildBroadleafTreePrimitives(
  tree: TreeSpec,
  baseY: number,
): { limbs: ObstacleCapsule[]; canopy: ObstacleSphere[] } {
  const scale = Math.max(0.45, tree.scale || 1);
  const cosY = Math.cos(tree.rotationY);
  const sinY = Math.sin(tree.rotationY);

  const limbDefs: ReadonlyArray<[number, number, number, number, number, number, number, number, string]> = [
    [0, 0.28, 0, 0, 0, 0.03, 0.58, 0.36, 'tronco'],
    [0.04, 1.06, 0.02, 0.03, 0, -0.05, 1.15, 0.28, 'tronco'],
    [0.09, 2.06, -0.02, -0.04, 0, 0.04, 1.10, 0.22, 'tronco'],
    [0.44, 2.78, 0.18, 0.24, 0.2, -0.58, 1.45, 0.125, 'galho direito'],
    [-0.38, 2.72, -0.20, -0.22, -0.15, 0.54, 1.38, 0.12, 'galho esquerdo'],
    [-0.06, 2.94, 0.40, 0.48, 0, 0.18, 1.24, 0.11, 'galho frontal'],
  ];

  const limbs: ObstacleCapsule[] = [];
  for (let i = 0; i < limbDefs.length; i++) {
    const [px, py, pz, rx, ry, rz, len, r, label] = limbDefs[i];
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);

    const ux = -cy * sz;
    const uy = cx * cz - sx * sy * sz;
    const uz = sx * cz + cx * sy * sz;
    const half = len * 0.5;

    const lax = (px - ux * half) * scale;
    const lay = (py - uy * half) * scale;
    const laz = (pz - uz * half) * scale;
    const lbx = (px + ux * half) * scale;
    const lby = (py + uy * half) * scale;
    const lbz = (pz + uz * half) * scale;

    limbs.push({
      id: tree.id,
      kind: 'tree_branch',
      partLabel: label,
      solid: i < 3,
      resistance: i < 3 ? 1.15 : 0.98,
      ax: tree.x + lax * cosY + laz * sinY,
      ay: baseY + lay,
      az: tree.z - lax * sinY + laz * cosY,
      bx: tree.x + lbx * cosY + lbz * sinY,
      by: baseY + lby,
      bz: tree.z - lbx * sinY + lbz * cosY,
      radius: r * scale,
    });
  }

  // Main canopy + lateral foliage clusters matching `buildInstancedTrees` / `createLeafClusterGeo` in builders.ts
  const canopyCenterY =
    baseY + (tree.kind === 'mango' ? 3.56 : 3.48) * scale;
  const canopyRadius =
    (tree.kind === 'mango' ? 1.85 : 1.72) * scale;
  const canopyRadiusY =
    (tree.kind === 'mango' ? 1.38 : 1.32) * scale;
  const canopy: ObstacleSphere[] = [
    {
      id: tree.id,
      kind: 'tree_canopy',
      partLabel: 'copa da árvore',
      solid: false,
      resistance: 0.92,
      x: tree.x,
      y: canopyCenterY,
      z: tree.z,
      radius: canopyRadius,
      radiusY: canopyRadiusY,
    },
    {
      id: tree.id,
      kind: 'tree_canopy',
      partLabel: 'folhagem lateral',
      solid: false,
      resistance: 0.78,
      x: tree.x + (0.94 * cosY + 0.42 * sinY) * scale,
      y: baseY + 3.12 * scale,
      z: tree.z + (-0.94 * sinY + 0.42 * cosY) * scale,
      radius: 1.12 * scale,
      radiusY: 0.94 * scale,
    },
    {
      id: tree.id,
      kind: 'tree_canopy',
      partLabel: 'folhagem lateral',
      solid: false,
      resistance: 0.78,
      x: tree.x + (-0.88 * cosY - 0.36 * sinY) * scale,
      y: baseY + 3.08 * scale,
      z: tree.z + (0.88 * sinY - 0.36 * cosY) * scale,
      radius: 1.14 * scale,
      radiusY: 0.94 * scale,
    },
    {
      id: tree.id,
      kind: 'tree_canopy',
      partLabel: 'folhagem superior',
      solid: false,
      resistance: 0.78,
      x: tree.x + (-0.24 * cosY + 0.32 * sinY) * scale,
      y: baseY + 4.02 * scale,
      z: tree.z + (0.24 * sinY + 0.32 * cosY) * scale,
      radius: 1.02 * scale,
      radiusY: 0.86 * scale,
    },
  ];

  return { limbs, canopy };
}

interface CellBucket {
  wires: ObstacleWireSegment[];
  capsules: ObstacleCapsule[];
  spheres: ObstacleSphere[];
  boxes: ObstacleOrientedBox[];
  houses: ObstacleHouseEntry[];
  maxY: number;
  maxSolidAndRabiolaY: number;
}

export class WorldObstacleSnagIndex {
  private readonly cellSize = 24;
  private readonly buckets = new Map<number, CellBucket>();
  public maxObstacleY = -Infinity;
  public maxSolidAndRabiolaY = -Infinity;
  public readonly wires: ObstacleWireSegment[] = [];
  public readonly capsules: ObstacleCapsule[] = [];
  public readonly spheres: ObstacleSphere[] = [];
  public readonly boxes: ObstacleOrientedBox[] = [];
  public readonly houses: ObstacleHouseEntry[] = [];
  private _regionActive = false;
  private _regionHasAny = false;
  private _regionMinY = Infinity;
  private _regionMaxY = -Infinity;
  private readonly _regWires: ObstacleWireSegment[] = [];
  private readonly _regCaps: ObstacleCapsule[] = [];
  private readonly _regSpheres: ObstacleSphere[] = [];
  private readonly _regBoxes: ObstacleOrientedBox[] = [];
  private readonly _regHouses: ObstacleHouseEntry[] = [];

  public readonly rabiolaResolver: TailObstacleResolver = {
    beginRegion: (
      minX: number,
      minY: number,
      minZ: number,
      maxX: number,
      maxY: number,
      maxZ: number,
    ): boolean => this.beginRabiolaRegion(minX, minY, minZ, maxX, maxY, maxZ),
    endRegion: (): void => {
      this._regionActive = false;
    },
    hasNearbyObstacle: (x: number, y: number, z: number, radius: number): boolean =>
      this.hasRegionObstacleNear(x, y, z, radius),
    resolvePoint: (
      x: number,
      y: number,
      z: number,
      prevX: number,
      prevY: number,
      prevZ: number,
      radius: number,
      out: TailObstacleContactOut,
      skipSoftCanopy = false,
    ): boolean =>
      this.resolveRabiolaPointClearance(
        x,
        y,
        z,
        radius,
        prevX,
        prevY,
        prevZ,
        out as RabiolaClearanceResult,
        skipSoftCanopy,
      ).collided,
    resolveSegment: (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      pax: number,
      pay: number,
      paz: number,
      pbx: number,
      pby: number,
      pbz: number,
      radius: number,
      lockA: boolean,
      out: TailObstacleSegmentOut,
      skipSoftCanopy = false,
    ): boolean =>
      this.resolveRabiolaSegmentClearance(
        ax,
        ay,
        az,
        bx,
        by,
        bz,
        radius,
        pax,
        pay,
        paz,
        pbx,
        pby,
        pbz,
        lockA,
        out as RabiolaSegmentClearanceResult,
        skipSoftCanopy,
      ).collided,
  };

  constructor(input: ObstacleIndexInput) {
    const groundFn = input.groundHeightFn ?? (() => 0);

    if (input.powerWireSpans) {
      for (let i = 0; i < input.powerWireSpans.length; i++) {
        this.addPowerWireSpan(`wire-${i}`, input.powerWireSpans[i]);
      }
    }

    if (input.poles) {
      for (let i = 0; i < input.poles.length; i++) {
        this.addPole(input.poles[i], groundFn);
      }
    }

    if (input.trees) {
      for (let i = 0; i < input.trees.length; i++) {
        this.addTree(input.trees[i], groundFn);
      }
    }

    if (input.houses) {
      for (let i = 0; i < input.houses.length; i++) {
        this.addHouse(input.houses[i]);
      }
    }

    if (input.walls) {
      for (let i = 0; i < input.walls.length; i++) {
        this.addWall(input.walls[i], groundFn);
      }
    }

    if (input.props) {
      for (let i = 0; i < input.props.length; i++) {
        this.addProp(input.props[i], groundFn);
      }
    }

    if (input.extraSolidBoxes) {
      for (let i = 0; i < input.extraSolidBoxes.length; i++) {
        const eb = input.extraSolidBoxes[i];
        const rot = eb.rotationY ?? 0;
        const halfW = Math.max(0.05, (eb.maxX - eb.minX) * 0.5);
        const halfH = Math.max(0.05, (eb.maxY - eb.minY) * 0.5);
        const halfD = Math.max(0.05, (eb.maxZ - eb.minZ) * 0.5);
        this.pushBox({
          id: eb.id,
          kind: eb.kind ?? 'wall',
          partLabel: eb.partLabel ?? 'estrutura',
          solid: eb.solid ?? true,
          resistance: eb.resistance ?? 0.9,
          cx: (eb.minX + eb.maxX) * 0.5,
          cy: (eb.minY + eb.maxY) * 0.5,
          cz: (eb.minZ + eb.maxZ) * 0.5,
          halfW,
          halfH,
          halfD,
          cosY: Math.cos(rot),
          sinY: Math.sin(rot),
          tiltX: 0,
        });
      }
    }
  }

  private getOrCreateBucket(gx: number, gz: number): CellBucket {
    const key = hashGridKey(gx, gz);
    let b = this.buckets.get(key);
    if (!b) {
      b = {
        wires: [],
        capsules: [],
        spheres: [],
        boxes: [],
        houses: [],
        maxY: -Infinity,
        maxSolidAndRabiolaY: -Infinity,
      };
      this.buckets.set(key, b);
    }
    return b;
  }

  private insertXZBounds(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    cb: (b: CellBucket) => void,
  ): void {
    const gx0 = Math.floor(minX / this.cellSize);
    const gx1 = Math.floor(maxX / this.cellSize);
    const gz0 = Math.floor(minZ / this.cellSize);
    const gz1 = Math.floor(maxZ / this.cellSize);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        cb(this.getOrCreateBucket(gx, gz));
      }
    }
  }

  private addPowerWireSpan(baseId: string, span: PowerWireSpan): void {
    // Sample quadratic catenary curve matching A -> M -> B (6 accurate sub-segments)
    const steps = 6;
    let px = span.ax;
    let py = span.ay;
    let pz = span.az;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      // Quadratic Bezier passing near midpoint M at t=0.5 (control C = 2*M - 0.5*(A+B))
      const cx = 2 * span.mx - 0.5 * (span.ax + span.bx);
      const cy = 2 * span.my - 0.5 * (span.ay + span.by);
      const cz = 2 * span.mz - 0.5 * (span.az + span.bz);
      const nx = u * u * span.ax + 2 * u * t * cx + t * t * span.bx;
      const ny = u * u * span.ay + 2 * u * t * cy + t * t * span.by;
      const nz = u * u * span.az + 2 * u * t * cz + t * t * span.bz;

      const dx = nx - px;
      const dy = ny - py;
      const dz = nz - pz;
      const len = Math.hypot(dx, dy, dz) || 1;
      const seg: ObstacleWireSegment = {
        id: baseId,
        ax: px,
        ay: py,
        az: pz,
        bx: nx,
        by: ny,
        bz: nz,
        radius: 0.06,
        tx: dx / len,
        ty: dy / len,
        tz: dz / len,
      };
      this.wires.push(seg);
      const wireMaxY = Math.max(py, ny) + 0.1;
      if (wireMaxY > this.maxObstacleY) this.maxObstacleY = wireMaxY;
      this.insertXZBounds(
        Math.min(px, nx) - 0.5,
        Math.max(px, nx) + 0.5,
        Math.min(pz, nz) - 0.5,
        Math.max(pz, nz) + 0.5,
        (b) => {
          b.wires.push(seg);
          if (wireMaxY > b.maxY) b.maxY = wireMaxY;
        },
      );
      px = nx;
      py = ny;
      pz = nz;
    }
  }

  private pushCapsule(cap: ObstacleCapsule): void {
    this.capsules.push(cap);
    const maxY = Math.max(cap.ay, cap.by) + cap.radius + 0.05;
    if (maxY > this.maxObstacleY) this.maxObstacleY = maxY;
    if (maxY > this.maxSolidAndRabiolaY) this.maxSolidAndRabiolaY = maxY;
    const pad = cap.radius + 0.4;
    this.insertXZBounds(
      Math.min(cap.ax, cap.bx) - pad,
      Math.max(cap.ax, cap.bx) + pad,
      Math.min(cap.az, cap.bz) - pad,
      Math.max(cap.az, cap.bz) + pad,
      (b) => {
        b.capsules.push(cap);
        if (maxY > b.maxY) b.maxY = maxY;
        if (maxY > b.maxSolidAndRabiolaY) b.maxSolidAndRabiolaY = maxY;
      },
    );
  }

  private pushSphere(sph: ObstacleSphere): void {
    this.spheres.push(sph);
    const maxY = sph.y + (sph.radiusY ?? sph.radius) + 0.05;
    if (maxY > this.maxObstacleY) this.maxObstacleY = maxY;
    if (maxY > this.maxSolidAndRabiolaY) this.maxSolidAndRabiolaY = maxY;
    const pad = sph.radius + 0.4;
    this.insertXZBounds(sph.x - pad, sph.x + pad, sph.z - pad, sph.z + pad, (b) => {
      b.spheres.push(sph);
      if (maxY > b.maxY) b.maxY = maxY;
      if (maxY > b.maxSolidAndRabiolaY) b.maxSolidAndRabiolaY = maxY;
    });
  }

  private pushBox(box: ObstacleOrientedBox): void {
    this.boxes.push(box);
    const maxY = box.cy + box.halfH + Math.abs(Math.sin(box.tiltX || 0)) * box.halfD + 0.2;
    if (maxY > this.maxObstacleY) this.maxObstacleY = maxY;
    if (maxY > this.maxSolidAndRabiolaY) this.maxSolidAndRabiolaY = maxY;
    const r = Math.hypot(box.halfW, box.halfD) + 0.5;
    this.insertXZBounds(box.cx - r, box.cx + r, box.cz - r, box.cz + r, (b) => {
      b.boxes.push(box);
      if (maxY > b.maxY) b.maxY = maxY;
      if (maxY > b.maxSolidAndRabiolaY) b.maxSolidAndRabiolaY = maxY;
    });
  }

  private addPole(pole: PoleSpec, groundFn: (x: number, z: number) => number): void {
    const baseY = pole.baseY ?? groundFn(pole.x, pole.z);
    const cosY = Math.cos(pole.rotationY);
    const sinY = Math.sin(pole.rotationY);
    const toWorld = (lx: number, ly: number, lz: number) =>
      rotateLocalPointEuler(lx, ly, lz, pole.x, baseY, pole.z, cosY, sinY);

    // 1. Concrete pole shaft (h=8.6, visual r=0.14..0.20)
    this.pushCapsule({
      id: pole.id,
      kind: 'pole',
      partLabel: 'poste de concreto',
      solid: true,
      resistance: 1.05,
      ax: pole.x,
      ay: baseY,
      az: pole.z,
      bx: pole.x,
      by: baseY + 8.6,
      bz: pole.z,
      radius: 0.24,
    });

    // 2. Crossarm (1.9m wide, 0.12x0.12 steel beam at y=8.15)
    const cL = toWorld(-0.95, 8.15, 0);
    const cR = toWorld(0.95, 8.15, 0);
    this.pushCapsule({
      id: pole.id,
      kind: 'pole',
      partLabel: 'cruzeta do poste',
      solid: true,
      resistance: 1.1,
      ax: cL.x,
      ay: cL.y,
      az: cL.z,
      bx: cR.x,
      by: cR.y,
      bz: cR.z,
      radius: 0.08,
    });

    // 3. Insulator pins (-0.82, 0, +0.82 at y=8.22..8.39, visual r=0.06..0.07)
    for (const ix of [-0.82, 0, 0.82]) {
      const iBot = toWorld(ix, 8.22, 0);
      const iTop = toWorld(ix, 8.39, 0);
      this.pushCapsule({
        id: pole.id,
        kind: 'pole',
        partLabel: 'isolador do poste',
        solid: true,
        resistance: 1.0,
        ax: iBot.x,
        ay: iBot.y,
        az: iBot.z,
        bx: iTop.x,
        by: iTop.y,
        bz: iTop.z,
        radius: 0.068,
      });
    }

    // 4. Lamp arm + luminaire hood (arm z=0.18..1.24, hood z=1.18..1.56 at y=6.90)
    const armStart = toWorld(0, 6.62, 0.18);
    const armEnd = toWorld(0, 6.89, 1.24);
    this.pushCapsule({
      id: pole.id,
      kind: 'pole',
      partLabel: 'braço da luminária',
      solid: true,
      resistance: 1.05,
      ax: armStart.x,
      ay: armStart.y,
      az: armStart.z,
      bx: armEnd.x,
      by: armEnd.y,
      bz: armEnd.z,
      radius: 0.068,
    });
    const hoodStart = toWorld(0, 6.9, 1.18);
    const hoodEnd = toWorld(0, 6.9, 1.56);
    this.pushCapsule({
      id: pole.id,
      kind: 'pole',
      partLabel: 'luminária do poste',
      solid: true,
      resistance: 1.05,
      ax: hoodStart.x,
      ay: hoodStart.y,
      az: hoodStart.z,
      bx: hoodEnd.x,
      by: hoodEnd.y,
      bz: hoodEnd.z,
      radius: 0.13,
    });

    // 5. Optional transformer drum (y=5.38..6.42, z=-0.45, visual r=0.34)
    if (pole.hasTransformer) {
      const trBot = toWorld(0, 5.38, -0.45);
      const trTop = toWorld(0, 6.42, -0.45);
      this.pushCapsule({
        id: pole.id,
        kind: 'pole',
        partLabel: 'transformador do poste',
        solid: true,
        resistance: 1.15,
        ax: trBot.x,
        ay: trBot.y,
        az: trBot.z,
        bx: trTop.x,
        by: trTop.y,
        bz: trTop.z,
        radius: 0.35,
      });
    }
  }

  private addTree(tree: TreeSpec, groundFn: (x: number, z: number) => number): void {
    const baseY = tree.baseY ?? groundFn(tree.x, tree.z);
    if (tree.kind === 'palm') {
      const palm = buildPalmCapsules(tree, baseY);
      for (const c of palm.trunkCapsules) this.pushCapsule(c);
      for (const f of palm.frondCapsules) this.pushCapsule(f);
      this.pushSphere(palm.crownSphere);
    } else {
      const { limbs, canopy } = buildBroadleafTreePrimitives(tree, baseY);
      for (const l of limbs) this.pushCapsule(l);
      for (const s of canopy) this.pushSphere(s);
    }
  }

  private addHouse(spec: HouseSpec): void {
    const cosY = Math.cos(spec.rotationY);
    const sinY = Math.sin(spec.rotationY);
    const storyH = spec.height;
    const totalH = storyH * spec.stories;
    const roofY = spec.baseY + totalH + 0.2;
    const roofPeak =
      spec.roofStyle === 'colonial'
        ? Math.tan(0.34) * (spec.depth * 0.5 + 0.28) + 0.25
        : spec.roofStyle === 'brasilit'
          ? Math.sin(0.12) * (spec.depth * 0.5 + 0.35) + 0.35
          : (spec.roofStyle === 'platibanda' ? 0.92 : 0.55) + 0.3;
    const extraAnt = spec.hasAntenna ? 1.55 : spec.hasWaterTank ? 1.35 : spec.hasClothesline ? 1.3 : 0.4;
    const maxTopY = roofY + Math.max(roofPeak, extraAnt) + 0.5;
    const wingPad = spec.styleVariant === 'puxadinho' ? 2.9 : 0;
    const maxHalfExtentXZ = Math.hypot(spec.width * 0.5 + wingPad + 0.9, spec.depth * 0.5 + 1.65);

    const entry: ObstacleHouseEntry = {
      id: spec.id,
      spec,
      cosY,
      sinY,
      maxHalfExtentXZ,
      maxTopY,
    };
    this.houses.push(entry);
    const houseMaxY = maxTopY + 0.25;
    if (houseMaxY > this.maxObstacleY) this.maxObstacleY = houseMaxY;
    if (houseMaxY > this.maxSolidAndRabiolaY) this.maxSolidAndRabiolaY = houseMaxY;
    this.insertXZBounds(
      spec.x - maxHalfExtentXZ,
      spec.x + maxHalfExtentXZ,
      spec.z - maxHalfExtentXZ,
      spec.z + maxHalfExtentXZ,
      (b) => {
        b.houses.push(entry);
        if (houseMaxY > b.maxY) b.maxY = houseMaxY;
        if (houseMaxY > b.maxSolidAndRabiolaY) b.maxSolidAndRabiolaY = houseMaxY;
      },
    );

    // Register rooftop micro-structures (antennas, varal clothesline, favela rebars) as snag capsules
    const toWorld = (lx: number, ly: number, lz: number) =>
      rotateLocalPointEuler(lx, ly, lz, spec.x, spec.baseY, spec.z, cosY, sinY);
    const isFlatSlab = spec.roofStyle === 'laje' || spec.roofStyle === 'platibanda';
    const localRoofY = totalH + 0.2;

    if (spec.hasAntenna) {
      const antBaseY = isFlatSlab
        ? localRoofY + 0.22
        : localRoofY + (spec.roofStyle === 'colonial' ? 0.62 : 0.42);
      const ax = spec.width * 0.28;
      const az = -spec.depth * 0.22;
      const mastBot = toWorld(ax, antBaseY, az);
      const mastTop = toWorld(ax, antBaseY + 1.28, az);
      this.pushCapsule({
        id: spec.id,
        kind: 'antenna',
        partLabel: 'antena do telhado',
        solid: true,
        resistance: 1.0,
        ax: mastBot.x,
        ay: mastBot.y,
        az: mastBot.z,
        bx: mastTop.x,
        by: mastTop.y,
        bz: mastTop.z,
        radius: 0.24,
      });
      const dishCenter = toWorld(ax, antBaseY + 1.06, az + 0.12);
      this.pushSphere({
        id: spec.id,
        kind: 'antenna',
        partLabel: 'parabólica',
        solid: true,
        resistance: 1.08,
        x: dishCenter.x,
        y: dishCenter.y,
        z: dishCenter.z,
        radius: 0.46,
      });
    }

    if (spec.hasClothesline && isFlatSlab && !spec.isWalkableLaje) {
      const vY = localRoofY + 0.22;
      const vSpan = Math.min(spec.width * 0.54, 3.6);
      const vz = spec.depth * 0.16;
      const leftTop = toWorld(-vSpan * 0.5, vY + 1.18, vz);
      const rightTop = toWorld(vSpan * 0.5, vY + 1.18, vz);
      this.pushCapsule({
        id: spec.id,
        kind: 'roof',
        partLabel: 'varal na laje',
        solid: false,
        resistance: 0.85,
        ax: leftTop.x,
        ay: leftTop.y,
        az: leftTop.z,
        bx: rightTop.x,
        by: rightTop.y,
        bz: rightTop.z,
        radius: 0.16,
      });
    }

    if (
      isFlatSlab &&
      (spec.region === 'favela' ||
        spec.styleVariant === 'favela_mista' ||
        spec.styleVariant === 'favela_sobrado')
    ) {
      for (const cx of [-spec.width * 0.46, spec.width * 0.46]) {
        for (const cz of [-spec.depth * 0.46, spec.depth * 0.46]) {
          const rBot = toWorld(cx, localRoofY + 0.22, cz);
          const rTop = toWorld(cx, localRoofY + 0.76, cz);
          this.pushCapsule({
            id: spec.id,
            kind: 'roof',
            partLabel: 'ferragem da laje',
            solid: true,
            resistance: 1.12,
            ax: rBot.x,
            ay: rBot.y,
            az: rBot.z,
            bx: rTop.x,
            by: rTop.y,
            bz: rTop.z,
            radius: 0.12,
          });
        }
      }
    }
  }

  private addWall(wall: WallSpec, groundFn: (x: number, z: number) => number): void {
    const baseY = wall.baseY ?? groundFn(wall.x, wall.z);
    const cosY = Math.cos(wall.rotationY);
    const sinY = Math.sin(wall.rotationY);
    this.pushBox({
      id: wall.id,
      kind: 'wall',
      partLabel: wall.style === 'grade' ? 'grade/portão' : wall.style === 'madeira' ? 'cerca' : 'muro',
      solid: true,
      resistance: 0.92,
      cx: wall.x,
      cy: baseY + wall.height * 0.5,
      cz: wall.z,
      halfW: wall.length * 0.5,
      halfH: wall.height * 0.5,
      halfD: Math.max(0.14, wall.thickness * 0.5),
      cosY,
      sinY,
      tiltX: 0,
    });
  }

  private addProp(prop: WorldPropSpec, groundFn: (x: number, z: number) => number): void {
    const baseY = prop.baseY ?? groundFn(prop.x, prop.z);
    const sc = Math.max(0.5, prop.scale || 1);
    const cosY = Math.cos(prop.rotationY);
    const sinY = Math.sin(prop.rotationY);
    const toWorld = (lx: number, ly: number, lz: number) =>
      rotateLocalPointEuler(lx, ly, lz, prop.x, baseY, prop.z, cosY, sinY);

    if (prop.kind === 'soccer_goal') {
      const goalW = (prop.width ?? 4.2) * sc;
      const goalH = 2.2 * sc;
      const lBot = toWorld(-goalW * 0.5, 0, 0);
      const lTop = toWorld(-goalW * 0.5, goalH, 0);
      const rBot = toWorld(goalW * 0.5, 0, 0);
      const rTop = toWorld(goalW * 0.5, goalH, 0);
      this.pushCapsule({
        id: prop.id,
        kind: 'prop',
        partLabel: 'trave do gol',
        solid: true,
        resistance: 0.9,
        ax: lBot.x,
        ay: lBot.y,
        az: lBot.z,
        bx: lTop.x,
        by: lTop.y,
        bz: lTop.z,
        radius: 0.14,
      });
      this.pushCapsule({
        id: prop.id,
        kind: 'prop',
        partLabel: 'trave do gol',
        solid: true,
        resistance: 0.9,
        ax: rBot.x,
        ay: rBot.y,
        az: rBot.z,
        bx: rTop.x,
        by: rTop.y,
        bz: rTop.z,
        radius: 0.14,
      });
      this.pushCapsule({
        id: prop.id,
        kind: 'prop',
        partLabel: 'travessão do gol',
        solid: true,
        resistance: 0.95,
        ax: lTop.x,
        ay: lTop.y,
        az: lTop.z,
        bx: rTop.x,
        by: rTop.y,
        bz: rTop.z,
        radius: 0.14,
      });
    } else if (prop.kind === 'water_tower') {
      this.pushCapsule({
        id: prop.id,
        kind: 'prop',
        partLabel: 'torre d’água',
        solid: true,
        resistance: 1.15,
        ax: prop.x,
        ay: baseY,
        az: prop.z,
        bx: prop.x,
        by: baseY + 8.5 * sc,
        bz: prop.z,
        radius: 1.35 * sc,
      });
    } else if (prop.kind === 'bus_stop') {
      this.pushBox({
        id: prop.id,
        kind: 'balcony_eave',
        partLabel: 'cobertura do ponto',
        solid: true,
        resistance: 0.9,
        cx: prop.x,
        cy: baseY + 2.35 * sc,
        cz: prop.z,
        halfW: 1.75 * sc,
        halfH: 0.14 * sc,
        halfD: 0.9 * sc,
        cosY,
        sinY,
        tiltX: 0,
      });
    } else if (prop.kind === 'rock') {
      this.pushSphere({
        id: prop.id,
        kind: 'prop',
        partLabel: 'pedra',
        solid: true,
        resistance: 0.8,
        x: prop.x,
        y: baseY + 0.65 * sc,
        z: prop.z,
        radius: 0.95 * sc,
      });
    } else if (prop.kind === 'crate_stack') {
      this.pushBox({
        id: prop.id,
        kind: 'prop',
        partLabel: 'caixotes',
        solid: true,
        resistance: 0.8,
        cx: prop.x,
        cy: baseY + 0.75 * sc,
        cz: prop.z,
        halfW: 0.95 * sc,
        halfH: 0.75 * sc,
        halfD: 0.95 * sc,
        cosY,
        sinY,
        tiltX: 0,
      });
    } else if (prop.kind === 'kite_stall' || prop.kind === 'support_tent' || prop.kind === 'festival_gazebo') {
      const hw = prop.kind === 'kite_stall' ? 2.25 : prop.kind === 'festival_gazebo' ? 1.7 : 1.72;
      const hd = prop.kind === 'kite_stall' ? 1.42 : prop.kind === 'festival_gazebo' ? 1.7 : 1.25;
      const hh = prop.kind === 'festival_gazebo' ? 1.55 : 1.38;
      this.pushBox({
        id: prop.id,
        kind: 'prop',
        partLabel: prop.kind === 'kite_stall' ? 'barraca de pipas' : 'barraca/tenda',
        solid: true,
        resistance: 0.92,
        cx: prop.x,
        cy: baseY + hh * sc,
        cz: prop.z,
        halfW: hw * sc,
        halfH: hh * sc,
        halfD: hd * sc,
        cosY,
        sinY,
        tiltX: 0,
      });
    } else if (
      prop.kind === 'festival_banner' ||
      prop.kind === 'festival_flags' ||
      prop.kind === 'decorative_lights'
    ) {
      const span = prop.kind === 'festival_banner' ? 2.9 : prop.kind === 'festival_flags' ? 2.8 : 2.6;
      const label =
        prop.kind === 'festival_banner'
          ? 'faixa do festival'
          : prop.kind === 'festival_flags'
            ? 'bandeirinhas'
            : 'varal de luzes';
      this.pushCapsule({
        id: prop.id,
        kind: 'prop',
        partLabel: label,
        solid: true,
        resistance: 0.85,
        ax: prop.x - cosY * span * sc,
        ay: baseY + 3.05 * sc,
        az: prop.z + sinY * span * sc,
        bx: prop.x + cosY * span * sc,
        by: baseY + 3.05 * sc,
        bz: prop.z - sinY * span * sc,
        radius: 0.24 * sc,
      });
    } else if (
      prop.kind === 'speaker_stack' ||
      prop.kind === 'festival_spotlight' ||
      prop.kind === 'festival_sign'
    ) {
      const topH = prop.kind === 'festival_spotlight' ? 2.9 : prop.kind === 'festival_sign' ? 2.4 : 1.85;
      this.pushCapsule({
        id: prop.id,
        kind: 'prop',
        partLabel: 'estrutura do festival',
        solid: true,
        resistance: 0.88,
        ax: prop.x,
        ay: baseY,
        az: prop.z,
        bx: prop.x,
        by: baseY + topH * sc,
        bz: prop.z,
        radius: 0.45 * sc,
      });
    } else if (prop.kind === 'bench' || prop.kind === 'festival_barrier') {
      const halfW = (prop.kind === 'bench' ? 1.75 : 1.42) * sc;
      const halfH = (prop.kind === 'bench' ? 0.45 : 0.56) * sc;
      const halfD = (prop.kind === 'bench' ? 0.45 : 0.25) * sc;
      this.pushBox({
        id: prop.id,
        kind: 'prop',
        partLabel: prop.kind === 'bench' ? 'banco' : 'gradil do festival',
        solid: true,
        resistance: 0.82,
        cx: prop.x,
        cy: baseY + halfH,
        cz: prop.z,
        halfW,
        halfH,
        halfD,
        cosY,
        sinY,
        tiltX: 0,
      });
    }
  }

  private readonly _seenW = new Set<ObstacleWireSegment>();
  private readonly _seenC = new Set<ObstacleCapsule>();
  private readonly _seenS = new Set<ObstacleSphere>();
  private readonly _seenB = new Set<ObstacleOrientedBox>();
  private readonly _seenH = new Set<ObstacleHouseEntry>();

  private queryNearbyBucketUnion(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    outWires: ObstacleWireSegment[],
    outCaps: ObstacleCapsule[],
    outSpheres: ObstacleSphere[],
    outBoxes: ObstacleOrientedBox[],
    outHouses: ObstacleHouseEntry[],
    minCheckY = -Infinity,
    includeWires = true,
  ): void {
    outWires.length = 0;
    outCaps.length = 0;
    outSpheres.length = 0;
    outBoxes.length = 0;
    outHouses.length = 0;

    const gx0 = Math.floor(minX / this.cellSize);
    const gx1 = Math.floor(maxX / this.cellSize);
    const gz0 = Math.floor(minZ / this.cellSize);
    const gz1 = Math.floor(maxZ / this.cellSize);

    const singleCell = gx0 === gx1 && gz0 === gz1;
    if (singleCell) {
      const b = this.buckets.get(hashGridKey(gx0, gz0));
      if (!b) return;
      const cellMaxY = includeWires ? b.maxY : b.maxSolidAndRabiolaY;
      if (minCheckY > cellMaxY) return;
      if (includeWires) {
        for (let i = 0; i < b.wires.length; i++) outWires.push(b.wires[i]);
      }
      for (let i = 0; i < b.capsules.length; i++) outCaps.push(b.capsules[i]);
      for (let i = 0; i < b.spheres.length; i++) outSpheres.push(b.spheres[i]);
      for (let i = 0; i < b.boxes.length; i++) outBoxes.push(b.boxes[i]);
      for (let i = 0; i < b.houses.length; i++) outHouses.push(b.houses[i]);
      return;
    }

    const seenW = this._seenW;
    const seenC = this._seenC;
    const seenS = this._seenS;
    const seenB = this._seenB;
    const seenH = this._seenH;
    seenW.clear();
    seenC.clear();
    seenS.clear();
    seenB.clear();
    seenH.clear();

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const b = this.buckets.get(hashGridKey(gx, gz));
        if (!b) continue;
        const cellMaxY = includeWires ? b.maxY : b.maxSolidAndRabiolaY;
        if (minCheckY > cellMaxY) continue;
        if (includeWires) {
          for (let i = 0; i < b.wires.length; i++) {
            const item = b.wires[i];
            if (!seenW.has(item)) {
              seenW.add(item);
              outWires.push(item);
            }
          }
        }
        for (let i = 0; i < b.capsules.length; i++) {
          const item = b.capsules[i];
          if (!seenC.has(item)) {
            seenC.add(item);
            outCaps.push(item);
          }
        }
        for (let i = 0; i < b.spheres.length; i++) {
          const item = b.spheres[i];
          if (!seenS.has(item)) {
            seenS.add(item);
            outSpheres.push(item);
          }
        }
        for (let i = 0; i < b.boxes.length; i++) {
          const item = b.boxes[i];
          if (!seenB.has(item)) {
            seenB.add(item);
            outBoxes.push(item);
          }
        }
        for (let i = 0; i < b.houses.length; i++) {
          const item = b.houses[i];
          if (!seenH.has(item)) {
            seenH.add(item);
            outHouses.push(item);
          }
        }
      }
    }
  }

  private readonly _houseBest = {
    found: false,
    kind: 'wall' as ObstacleSnagKind,
    partLabel: '',
    lcx: 0,
    lcy: 0,
    lcz: 0,
    lnx: 0,
    lny: 1,
    lnz: 0,
    ltx: 1,
    lty: 0,
    ltz: 0,
    resistance: 0.8,
    hasPush: false,
    lpx: 0,
    lpy: 0,
    lpz: 0,
    distSq: Infinity,
  };

  private readonly _surfScratch = {
    hit: false,
    kind: 'wall' as ObstacleSnagKind,
    partLabel: '',
    cx: 0,
    cy: 0,
    cz: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    tx: 1,
    ty: 0,
    tz: 0,
    resistance: 0.8,
    hasPush: false,
    px: 0,
    py: 0,
    pz: 0,
    distSq: Infinity,
  };

  private considerHouseBoxLocal(
    lx: number,
    ly: number,
    lz: number,
    marginSq: number,
    margin: number,
    kind: ObstacleSnagKind,
    partLabel: string,
    cx: number,
    cy: number,
    cz: number,
    bx: number,
    by: number,
    bz: number,
    resistance: number,
    solid = true,
    exactRadius = -1,
  ): void {
    const rx = lx - cx;
    const ry = ly - cy;
    const rz = lz - cz;
    const clx = rx < -bx ? -bx : rx > bx ? bx : rx;
    const cly = ry < -by ? -by : ry > by ? by : ry;
    const clz = rz < -bz ? -bz : rz > bz ? bz : rz;
    const dx = rx - clx;
    const dy = ry - cly;
    const dz = rz - clz;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq > marginSq) return;

    const best = this._houseBest;
    if (best.found && dSq >= best.distSq) return;

    let nx = 0;
    let ny = 1;
    let nz = 0;
    let pushX = cx + clx;
    let pushY = cy + cly;
    let pushZ = cz + clz;
    if (dSq > 1e-6) {
      const inv = 1 / Math.sqrt(dSq);
      nx = dx * inv;
      ny = dy * inv;
      nz = dz * inv;
      if (solid) {
        const pushStep =
          exactRadius >= 0 ? exactRadius : margin * 0.45 > 0.14 ? margin * 0.45 : 0.14;
        pushX = cx + clx + nx * pushStep;
        pushY = cy + cly + ny * pushStep;
        pushZ = cz + clz + nz * pushStep;
      }
    } else {
      const penX = bx - Math.abs(rx);
      const penY = by - Math.abs(ry);
      const penZ = bz - Math.abs(rz);
      const insidePad = exactRadius >= 0 ? exactRadius : 0.16;
      const canPushDown = cy - by > 0.35 || ry >= 0;
      const effectivePenY = canPushDown ? penY : Infinity;
      if (effectivePenY <= penX && effectivePenY <= penZ) {
        ny = ry >= 0 ? 1 : -1;
        nx = 0;
        nz = 0;
        pushY = cy + ny * (by + insidePad);
      } else if (penX <= penZ) {
        nx = rx >= 0 ? 1 : -1;
        ny = 0;
        nz = 0;
        pushX = cx + nx * (bx + insidePad);
      } else {
        nz = rz >= 0 ? 1 : -1;
        nx = 0;
        ny = 0;
        pushZ = cz + nz * (bz + insidePad);
      }
    }

    best.found = true;
    best.kind = kind;
    best.partLabel = partLabel;
    best.lcx = cx + clx;
    best.lcy = cy + cly;
    best.lcz = cz + clz;
    best.lnx = nx;
    best.lny = ny;
    best.lnz = nz;
    if (Math.abs(ny) > 0.7) {
      best.ltx = 1;
      best.lty = 0;
      best.ltz = 0;
    } else {
      best.ltx = -nz;
      best.lty = 0;
      best.ltz = nx;
    }
    best.resistance = resistance;
    best.hasPush = solid;
    best.lpx = pushX;
    best.lpy = pushY;
    best.lpz = pushZ;
    best.distSq = dSq;
  }

  private evaluateHouseSurfaceInto(
    house: ObstacleHouseEntry,
    px: number,
    py: number,
    pz: number,
    margin: number,
    includeLowWalls = false,
    exactRadius = -1,
  ): boolean {
    const spec = house.spec;
    if (py < spec.baseY - margin || py > house.maxTopY + margin) return false;

    const dxW = px - spec.x;
    const dzW = pz - spec.z;
    const cosY = house.cosY;
    const sinY = house.sinY;
    const lx = dxW * cosY - dzW * sinY;
    const lz = dxW * sinY + dzW * cosY;
    const maxExt = house.maxHalfExtentXZ + margin;
    if (lx > maxExt || lx < -maxExt || lz > maxExt || lz < -maxExt) {
      return false;
    }

    const ly = py - spec.baseY;
    const w = spec.width;
    const d = spec.depth;
    const hw = w * 0.5;
    const hd = d * 0.5;
    const storyH = spec.height;
    const totalH = storyH * spec.stories;
    const localRoofY = totalH + 0.2;
    const marginSq = margin * margin;

    const best = this._houseBest;
    best.found = false;
    best.distSq = Infinity;

    // 1. Roof structure (exact by roofStyle, including solid attic volume above localRoofY)
    if (spec.roofStyle === 'colonial') {
      const slopeAngle = 0.34;
      const tanSlope = Math.tan(slopeAngle);
      const roofPeak = tanSlope * (hd + 0.28);
      const eaveZ = hd + 0.55;
      const eaveX = hw + 0.36;
      if (Math.abs(lx) <= eaveX + margin && Math.abs(lz) <= eaveZ + margin && ly >= localRoofY - 0.35) {
        const clampedX = clamp(lx, -eaveX, eaveX);
        const clampedZ = clamp(lz, -eaveZ, eaveZ);
        const slopeTopY = localRoofY + Math.max(0.02, roofPeak + 0.08 - Math.abs(clampedZ) * tanSlope);
        const slopeBotY = exactRadius >= 0 ? localRoofY - 0.16 : slopeTopY - 0.22;
        if (ly >= slopeBotY - margin && ly <= slopeTopY + margin) {
          const onEdge = Math.abs(lx) > eaveX - 0.28 || Math.abs(lz) > eaveZ - 0.28;
          const signZ = clampedZ >= 0 ? 1 : -1;
          const nY = Math.cos(slopeAngle);
          const nZ = signZ * Math.sin(slopeAngle);
          const cY = clamp(ly, slopeBotY, slopeTopY);
          const dy = ly - cY;
          const dx = lx - clampedX;
          const dz = lz - clampedZ;
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq <= marginSq) {
            best.found = true;
            best.kind = onEdge ? 'balcony_eave' : 'roof';
            best.partLabel = onEdge ? 'beiral do telhado' : 'telhado colonial';
            best.lcx = clampedX;
            best.lcy = cY;
            best.lcz = clampedZ;
            best.lnx = 0;
            best.lny = nY;
            best.lnz = nZ;
            best.ltx = 1;
            best.lty = 0;
            best.ltz = 0;
            best.resistance = onEdge ? 0.96 : 0.78;
            best.hasPush = true;
            if (exactRadius >= 0) {
              const xEdgeDist = eaveX - Math.abs(lx);
              const zEdgeDist = eaveZ - Math.abs(lz);
              const minHorizEdge = Math.min(xEdgeDist, zEdgeDist);
              const roofPen = Math.max(0, slopeTopY + exactRadius - ly);
              if (
                dSq <= 1e-6 &&
                ly < localRoofY + 0.16 &&
                minHorizEdge >= 0 &&
                minHorizEdge + exactRadius < roofPen * 0.85 &&
                (Math.abs(lx) > hw + 0.05 || Math.abs(lz) > hd + 0.05)
              ) {
                if (xEdgeDist <= zEdgeDist) {
                  const sx = lx >= 0 ? 1 : -1;
                  best.lnx = sx;
                  best.lny = 0;
                  best.lnz = 0;
                  best.lpx = sx * (eaveX + exactRadius);
                  best.lpy = ly;
                  best.lpz = lz;
                } else {
                  best.lnx = 0;
                  best.lny = 0;
                  best.lnz = signZ;
                  best.lpx = lx;
                  best.lpy = ly;
                  best.lpz = signZ * (eaveZ + exactRadius);
                }
              } else if (dSq > 1e-6) {
                const inv = 1 / Math.sqrt(dSq);
                best.lnx = dx * inv;
                best.lny = dy * inv;
                best.lnz = dz * inv;
                best.lpx = clampedX + best.lnx * exactRadius;
                best.lpy = cY + best.lny * exactRadius;
                best.lpz = clampedZ + best.lnz * exactRadius;
              } else {
                const perpPush = (slopeTopY - ly) * nY + exactRadius;
                best.lpx = clampedX;
                best.lpy = ly + nY * perpPush;
                best.lpz = clampedZ + nZ * perpPush;
              }
            } else {
              best.lpx = clampedX + (dx > 0 ? 0.14 : dx < 0 ? -0.14 : 0);
              best.lpy = slopeTopY + 0.16;
              best.lpz = clampedZ + nZ * 0.14;
            }
            best.distSq = dSq;
          }
        }
      }
    } else if (spec.roofStyle === 'laje' || spec.roofStyle === 'platibanda') {
      const pH = spec.roofStyle === 'platibanda' ? 0.92 : 0.55;
      const pyBand = localRoofY + 0.22 + pH * 0.5;
      const openSide = spec.isWalkableLaje ? (spec.ladderSide ?? 'front') : null;
      if (openSide !== 'front') {
        this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'roof', 'platibanda da laje', 0, pyBand, hd, hw + 0.11, pH * 0.5, 0.12, 0.95, true, exactRadius);
      }
      if (openSide !== 'back') {
        this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'roof', 'platibanda da laje', 0, pyBand, -hd, hw + 0.11, pH * 0.5, 0.12, 0.95, true, exactRadius);
      }
      if (openSide !== 'left') {
        this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'roof', 'platibanda da laje', -hw, pyBand, 0, 0.12, pH * 0.5, hd, 0.95, true, exactRadius);
      }
      if (openSide !== 'right') {
        this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'roof', 'platibanda da laje', hw, pyBand, 0, 0.12, pH * 0.5, hd, 0.95, true, exactRadius);
      }
      this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'roof', 'borda da laje', 0, localRoofY + 0.11, 0, hw + 0.18, 0.12, hd + 0.18, 0.76, true, exactRadius);
    } else {
      // Brasilit tilted roof (including solid wedge down to localRoofY)
      const sin12 = Math.sin(0.12);
      const cos12 = Math.cos(0.12);
      const liftY = localRoofY + sin12 * (hd + 0.35) + 0.12;
      const slopeY = liftY - lz * sin12;
      const eaveX = hw + 0.325;
      const eaveZ = hd + 0.375;
      const roofBotY = exactRadius >= 0 ? Math.min(localRoofY - 0.14, slopeY - 0.14) : slopeY - 0.14;
      if (Math.abs(lx) <= eaveX + margin && Math.abs(lz) <= eaveZ + margin && ly >= roofBotY - margin && ly <= slopeY + 0.14 + margin) {
        const clampedX = clamp(lx, -eaveX, eaveX);
        const clampedZ = clamp(lz, -eaveZ, eaveZ);
        const cBot = exactRadius >= 0 ? Math.min(localRoofY - 0.12, slopeY - 0.08) : slopeY - 0.08;
        const cTop = slopeY + 0.08;
        const cY = clamp(ly, cBot, cTop);
        const dx = lx - clampedX;
        const dy = ly - cY;
        const dz = lz - clampedZ;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq <= marginSq) {
          best.found = true;
          best.kind = 'roof';
          best.partLabel = 'telhado brasilit';
          best.lcx = clampedX;
          best.lcy = cY;
          best.lcz = clampedZ;
          best.lnx = 0;
          best.lny = cos12;
          best.lnz = sin12;
          best.ltx = 1;
          best.lty = 0;
          best.ltz = 0;
          best.resistance = 0.8;
          best.hasPush = true;
          if (exactRadius >= 0) {
            const xEdgeDist = eaveX - Math.abs(lx);
            const zEdgeDist = eaveZ - Math.abs(lz);
            const minHorizEdge = Math.min(xEdgeDist, zEdgeDist);
            const roofPen = Math.max(0, cTop + exactRadius - ly);
            if (
              dSq <= 1e-6 &&
              ly < localRoofY + 0.14 &&
              minHorizEdge >= 0 &&
              minHorizEdge + exactRadius < roofPen * 0.85 &&
              (Math.abs(lx) > hw + 0.05 || Math.abs(lz) > hd + 0.05)
            ) {
              if (xEdgeDist <= zEdgeDist) {
                const sx = lx >= 0 ? 1 : -1;
                best.lnx = sx;
                best.lny = 0;
                best.lnz = 0;
                best.lpx = sx * (eaveX + exactRadius);
                best.lpy = ly;
                best.lpz = lz;
              } else {
                const sz = lz >= 0 ? 1 : -1;
                best.lnx = 0;
                best.lny = 0;
                best.lnz = sz;
                best.lpx = lx;
                best.lpy = ly;
                best.lpz = sz * (eaveZ + exactRadius);
              }
            } else if (dSq > 1e-6) {
              const inv = 1 / Math.sqrt(dSq);
              best.lnx = dx * inv;
              best.lny = dy * inv;
              best.lnz = dz * inv;
              best.lpx = clampedX + best.lnx * exactRadius;
              best.lpy = cY + best.lny * exactRadius;
              best.lpz = clampedZ + best.lnz * exactRadius;
            } else {
              const perpPush = (cTop - ly) * cos12 + exactRadius;
              best.lpx = clampedX;
              best.lpy = ly + cos12 * perpPush;
              best.lpz = clampedZ + sin12 * perpPush;
            }
          } else {
            best.lpx = clampedX;
            best.lpy = slopeY + 0.18;
            best.lpz = clampedZ;
          }
          best.distSq = dSq;
        }
      }
    }

    // 2. Rooftop Caixa d'Água
    if (spec.hasWaterTank) {
      const tankBaseY =
        spec.roofStyle === 'laje' || spec.roofStyle === 'platibanda'
          ? localRoofY + 0.22
          : localRoofY + (spec.roofStyle === 'colonial' ? 0.68 : 0.48);
      this.considerHouseBoxLocal(
        lx,
        ly,
        lz,
        marginSq,
        margin,
        'roof',
        'caixa d’água',
        -w * 0.22,
        tankBaseY + 0.85,
        -d * 0.18,
        0.66,
        0.85,
        0.66,
        0.92,
        true,
        exactRadius,
      );
    }

    // 3. Balcony / Sobrado Varanda / Favela Terrace railings
    if (spec.hasBalcony && spec.stories >= 2) {
      this.considerHouseBoxLocal(
        lx,
        ly,
        lz,
        marginSq,
        margin,
        'balcony_eave',
        'sacada',
        w * 0.18,
        storyH + 0.65,
        hd + 1.05,
        w * 0.26,
        0.52,
        0.16,
        0.94,
        true,
        exactRadius,
      );
      this.considerHouseBoxLocal(
        lx,
        ly,
        lz,
        marginSq,
        margin,
        'balcony_eave',
        'laje da sacada',
        w * 0.18,
        storyH + 0.2,
        hd + 0.55,
        w * 0.26,
        0.12,
        0.58,
        0.85,
        true,
        exactRadius,
      );
    }
    if (spec.styleVariant === 'favela_sobrado' && spec.stories >= 2) {
      this.considerHouseBoxLocal(
        lx,
        ly,
        lz,
        marginSq,
        margin,
        'balcony_eave',
        'guarda-corpo da varanda',
        -w * 0.1,
        storyH + 0.65,
        hd + 0.84,
        w * 0.36,
        0.48,
        0.14,
        0.94,
        true,
        exactRadius,
      );
    }
    if (spec.hasVeranda || spec.styleVariant === 'sobrado_varanda') {
      this.considerHouseBoxLocal(
        lx,
        ly,
        lz,
        marginSq,
        margin,
        'balcony_eave',
        'marquise da varanda',
        0,
        2.92,
        hd + 0.72,
        w * 0.45,
        0.14,
        0.75,
        0.86,
        true,
        exactRadius,
      );
    }

    // 4. Awning
    if (spec.hasAwning) {
      this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'balcony_eave', 'toldo', 0, 2.85, hd + 0.62, w * 0.39, 0.14, 0.68, 0.84, true, exactRadius);
    }

    // 5. Puxadinho wing
    if (spec.styleVariant === 'puxadinho') {
      const wingW = Math.min(2.6, w * 0.34);
      const wingD = d * 0.72;
      const wingH = Math.min(2.85, storyH * 0.88);
      const wx = hw + wingW * 0.48;
      this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'roof', 'telhado do puxadinho', wx, wingH + 0.32, -d * 0.08, wingW * 0.5 + 0.22, 0.12, wingD * 0.5 + 0.22, 0.82, true, exactRadius);
      this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'wall', 'parede do puxadinho', wx, wingH * 0.5 + 0.2, -d * 0.08, wingW * 0.5, wingH * 0.5, wingD * 0.5, 0.72, true, exactRadius);
    }

    // 6. Main house exterior walls (kite/rabiola ignore bottom 0.4m floor skim; solid lines block down to base)
    const minWallLocalY = includeLowWalls ? 0.02 : 0.4;
    if (ly >= minWallLocalY && ly <= localRoofY) {
      this.considerHouseBoxLocal(lx, ly, lz, marginSq, margin, 'wall', 'parede da casa', 0, totalH * 0.5 + 0.2, 0, hw, totalH * 0.5, hd, 0.74, true, exactRadius);
    }

    if (!best.found) return false;

    const out = this._surfScratch;
    out.hit = true;
    out.kind = best.kind;
    out.partLabel = best.partLabel;
    out.cx = spec.x + best.lcx * cosY + best.lcz * sinY;
    out.cy = spec.baseY + best.lcy;
    out.cz = spec.z - best.lcx * sinY + best.lcz * cosY;
    out.nx = best.lnx * cosY + best.lnz * sinY;
    out.ny = best.lny;
    out.nz = -best.lnx * sinY + best.lnz * cosY;
    out.tx = best.ltx * cosY + best.ltz * sinY;
    out.ty = best.lty;
    out.tz = -best.ltx * sinY + best.ltz * cosY;
    out.resistance = best.resistance;
    out.hasPush = best.hasPush;
    if (best.hasPush) {
      out.px = spec.x + best.lpx * cosY + best.lpz * sinY;
      out.py = spec.baseY + best.lpy;
      out.pz = spec.z - best.lpx * sinY + best.lpz * cosY;
    }
    out.distSq = best.distSq;
    return true;
  }

  private evaluateHouseSurfaceAtPoint(
    house: ObstacleHouseEntry,
    px: number,
    py: number,
    pz: number,
    margin: number,
    includeLowWalls = false,
  ): {
    kind: ObstacleSnagKind;
    partLabel: string;
    contactPoint: Vec3Like;
    normal: Vec3Like;
    tangent: Vec3Like;
    resistance: number;
    solidPushOut: Vec3Like | null;
    distSq: number;
  } | null {
    if (!this.evaluateHouseSurfaceInto(house, px, py, pz, margin, includeLowWalls)) return null;
    const s = this._surfScratch;
    return {
      kind: s.kind,
      partLabel: s.partLabel,
      contactPoint: { x: s.cx, y: s.cy, z: s.cz },
      normal: { x: s.nx, y: s.ny, z: s.nz },
      tangent: { x: s.tx, y: s.ty, z: s.tz },
      resistance: s.resistance,
      solidPushOut: s.hasPush ? { x: s.px, y: s.py, z: s.pz } : null,
      distSq: s.distSq,
    };
  }

  private evaluateOrientedBoxInto(
    box: ObstacleOrientedBox,
    px: number,
    py: number,
    pz: number,
    margin: number,
    exactRadius = -1,
  ): boolean {
    const ly = py - box.cy;
    if (ly > box.halfH + margin || ly < -box.halfH - margin) return false;

    const dxW = px - box.cx;
    const dzW = pz - box.cz;
    const cosY = box.cosY;
    const sinY = box.sinY;
    const lx = dxW * cosY - dzW * sinY;
    const lz = dxW * sinY + dzW * cosY;
    if (lx > box.halfW + margin || lx < -box.halfW - margin || lz > box.halfD + margin || lz < -box.halfD - margin) {
      return false;
    }

    const clx = lx < -box.halfW ? -box.halfW : lx > box.halfW ? box.halfW : lx;
    const cly = ly < -box.halfH ? -box.halfH : ly > box.halfH ? box.halfH : ly;
    const clz = lz < -box.halfD ? -box.halfD : lz > box.halfD ? box.halfD : lz;
    const dx = lx - clx;
    const dy = ly - cly;
    const dz = lz - clz;
    const dSq = dx * dx + dy * dy + dz * dz;
    if (dSq > margin * margin) return false;

    let nx = 0;
    let ny = 1;
    let nz = 0;
    let pushX = clx;
    let pushY = cly;
    let pushZ = clz;
    if (dSq > 1e-6) {
      const inv = 1 / Math.sqrt(dSq);
      nx = dx * inv;
      ny = dy * inv;
      nz = dz * inv;
      if (box.solid) {
        const pushStep =
          exactRadius >= 0 ? exactRadius : margin * 0.45 > 0.14 ? margin * 0.45 : 0.14;
        pushX = clx + nx * pushStep;
        pushY = cly + ny * pushStep;
        pushZ = clz + nz * pushStep;
      }
    } else {
      const penX = box.halfW - Math.abs(lx);
      const penY = box.halfH - Math.abs(ly);
      const penZ = box.halfD - Math.abs(lz);
      const insidePad = exactRadius >= 0 ? exactRadius : 0.16;
      const canPushDown = box.cy - box.halfH > 0.35 || ly >= 0;
      const effectivePenY = canPushDown ? penY : Infinity;
      if (effectivePenY <= penX && effectivePenY <= penZ) {
        ny = ly >= 0 ? 1 : -1;
        nx = 0;
        nz = 0;
        pushY = ny * (box.halfH + insidePad);
      } else if (penX <= penZ) {
        nx = lx >= 0 ? 1 : -1;
        ny = 0;
        nz = 0;
        pushX = nx * (box.halfW + insidePad);
      } else {
        nz = lz >= 0 ? 1 : -1;
        nx = 0;
        ny = 0;
        pushZ = nz * (box.halfD + insidePad);
      }
    }

    const out = this._surfScratch;
    out.hit = true;
    out.kind = box.kind;
    out.partLabel = box.partLabel;
    out.cx = box.cx + clx * cosY + clz * sinY;
    out.cy = box.cy + cly;
    out.cz = box.cz - clx * sinY + clz * cosY;
    out.nx = nx * cosY + nz * sinY;
    out.ny = ny;
    out.nz = -nx * sinY + nz * cosY;
    const ltx = Math.abs(ny) > 0.7 ? 1 : -nz;
    const ltz = Math.abs(ny) > 0.7 ? 0 : nx;
    out.tx = ltx * cosY + ltz * sinY;
    out.ty = 0;
    out.tz = -ltx * sinY + ltz * cosY;
    out.resistance = box.resistance;
    out.hasPush = box.solid;
    if (box.solid) {
      out.px = box.cx + pushX * cosY + pushZ * sinY;
      out.py = box.cy + pushY;
      out.pz = box.cz - pushX * sinY + pushZ * cosY;
    }
    out.distSq = dSq;
    return true;
  }

  private evaluateOrientedBoxAtPoint(
    box: ObstacleOrientedBox,
    px: number,
    py: number,
    pz: number,
    margin: number,
  ): {
    contactPoint: Vec3Like;
    normal: Vec3Like;
    tangent: Vec3Like;
    solidPushOut: Vec3Like | null;
    distSq: number;
  } | null {
    if (!this.evaluateOrientedBoxInto(box, px, py, pz, margin)) return null;
    const s = this._surfScratch;
    return {
      contactPoint: { x: s.cx, y: s.cy, z: s.cz },
      normal: { x: s.nx, y: s.ny, z: s.nz },
      tangent: { x: s.tx, y: s.ty, z: s.tz },
      solidPushOut: s.hasPush ? { x: s.px, y: s.py, z: s.pz } : null,
      distSq: s.distSq,
    };
  }

  private beginRabiolaRegion(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
  ): boolean {
    this._regionActive = true;
    const maxAnyY = Math.max(this.maxSolidAndRabiolaY, this.maxObstacleY);
    if (minY > maxAnyY) {
      this._regionHasAny = false;
      this._regionMinY = Infinity;
      this._regionMaxY = -Infinity;
      return false;
    }

    this.queryNearbyBucketUnion(
      minX,
      maxX,
      minZ,
      maxZ,
      this._qWires,
      this._qCaps,
      this._qSpheres,
      this._qBoxes,
      this._qHouses,
      minY,
      true,
    );

    const rWires = this._regWires;
    const rCaps = this._regCaps;
    const rSpheres = this._regSpheres;
    const rBoxes = this._regBoxes;
    const rHouses = this._regHouses;
    rWires.length = 0;
    rCaps.length = 0;
    rSpheres.length = 0;
    rBoxes.length = 0;
    rHouses.length = 0;

    let regMinY = Infinity;
    let regMaxY = -Infinity;

    for (let i = 0; i < this._qWires.length; i++) {
      const w = this._qWires[i];
      const pad = w.radius + 0.15;
      const wMinY = (w.ay < w.by ? w.ay : w.by) - pad;
      const wMaxY = (w.ay > w.by ? w.ay : w.by) + pad;
      if (wMaxY < minY || wMinY > maxY) continue;
      const wMinX = (w.ax < w.bx ? w.ax : w.bx) - pad;
      const wMaxX = (w.ax > w.bx ? w.ax : w.bx) + pad;
      if (wMaxX < minX || wMinX > maxX) continue;
      const wMinZ = (w.az < w.bz ? w.az : w.bz) - pad;
      const wMaxZ = (w.az > w.bz ? w.az : w.bz) + pad;
      if (wMaxZ < minZ || wMinZ > maxZ) continue;
      rWires.push(w);
      if (wMinY < regMinY) regMinY = wMinY;
      if (wMaxY > regMaxY) regMaxY = wMaxY;
    }

    for (let i = 0; i < this._qCaps.length; i++) {
      const c = this._qCaps[i];
      const isTreeLimb = c.kind === 'tree_branch' || c.kind === 'palm';
      if (!c.solid && !isTreeLimb) continue;
      const pad = c.radius + 0.15;
      const cMinY = (c.ay < c.by ? c.ay : c.by) - pad;
      const cMaxY = (c.ay > c.by ? c.ay : c.by) + pad;
      if (cMaxY < minY || cMinY > maxY) continue;
      const cMinX = (c.ax < c.bx ? c.ax : c.bx) - pad;
      const cMaxX = (c.ax > c.bx ? c.ax : c.bx) + pad;
      if (cMaxX < minX || cMinX > maxX) continue;
      const cMinZ = (c.az < c.bz ? c.az : c.bz) - pad;
      const cMaxZ = (c.az > c.bz ? c.az : c.bz) + pad;
      if (cMaxZ < minZ || cMinZ > maxZ) continue;
      rCaps.push(c);
      if (cMinY < regMinY) regMinY = cMinY;
      if (cMaxY > regMaxY) regMaxY = cMaxY;
    }

    for (let i = 0; i < this._qSpheres.length; i++) {
      const s = this._qSpheres[i];
      if (!s.solid && s.kind !== 'tree_canopy' && s.kind !== 'palm') continue;
      const rx = s.radius + 0.15;
      const ry = (s.radiusY ?? s.radius) + 0.15;
      const sMinY = s.y - ry;
      const sMaxY = s.y + ry;
      if (sMaxY < minY || sMinY > maxY) continue;
      if (s.x + rx < minX || s.x - rx > maxX || s.z + rx < minZ || s.z - rx > maxZ) continue;
      rSpheres.push(s);
      if (sMinY < regMinY) regMinY = sMinY;
      if (sMaxY > regMaxY) regMaxY = sMaxY;
    }

    for (let i = 0; i < this._qBoxes.length; i++) {
      const box = this._qBoxes[i];
      if (!box.solid) continue;
      const tiltExtra = Math.abs(Math.sin(box.tiltX || 0)) * box.halfD + 0.25;
      const bMinY = box.cy - box.halfH - tiltExtra;
      const bMaxY = box.cy + box.halfH + tiltExtra;
      if (bMaxY < minY || bMinY > maxY) continue;
      const rXZ = Math.sqrt(box.halfW * box.halfW + box.halfD * box.halfD) + 0.25;
      if (box.cx + rXZ < minX || box.cx - rXZ > maxX || box.cz + rXZ < minZ || box.cz - rXZ > maxZ) continue;
      rBoxes.push(box);
      if (bMinY < regMinY) regMinY = bMinY;
      if (bMaxY > regMaxY) regMaxY = bMaxY;
    }

    for (let i = 0; i < this._qHouses.length; i++) {
      const h = this._qHouses[i];
      const hMinY = h.spec.baseY - 0.25;
      const hMaxY = h.maxTopY + 0.25;
      if (hMaxY < minY || hMinY > maxY) continue;
      const rXZ = h.maxHalfExtentXZ + 0.25;
      if (h.spec.x + rXZ < minX || h.spec.x - rXZ > maxX || h.spec.z + rXZ < minZ || h.spec.z - rXZ > maxZ) continue;
      rHouses.push(h);
      if (hMinY < regMinY) regMinY = hMinY;
      if (hMaxY > regMaxY) regMaxY = hMaxY;
    }

    this._regionMinY = regMinY;
    this._regionMaxY = regMaxY;
    this._regionHasAny =
      rWires.length > 0 ||
      rCaps.length > 0 ||
      rSpheres.length > 0 ||
      rBoxes.length > 0 ||
      rHouses.length > 0;
    return this._regionHasAny;
  }

  private hasRegionObstacleNear(x: number, y: number, z: number, radius: number): boolean {
    if (!this._regionActive) return true;
    if (!this._regionHasAny) return false;
    if (y - radius > this._regionMaxY || y + radius < this._regionMinY) return false;

    const rWires = this._regWires;
    for (let i = 0; i < rWires.length; i++) {
      const w = rWires[i];
      const pad = w.radius + radius;
      if (
        y + pad >= (w.ay < w.by ? w.ay : w.by) &&
        y - pad <= (w.ay > w.by ? w.ay : w.by) &&
        x + pad >= (w.ax < w.bx ? w.ax : w.bx) &&
        x - pad <= (w.ax > w.bx ? w.ax : w.bx) &&
        z + pad >= (w.az < w.bz ? w.az : w.bz) &&
        z - pad <= (w.az > w.bz ? w.az : w.bz)
      ) {
        return true;
      }
    }

    const rCaps = this._regCaps;
    for (let i = 0; i < rCaps.length; i++) {
      const c = rCaps[i];
      const pad = c.radius + radius;
      if (
        y + pad >= (c.ay < c.by ? c.ay : c.by) &&
        y - pad <= (c.ay > c.by ? c.ay : c.by) &&
        x + pad >= (c.ax < c.bx ? c.ax : c.bx) &&
        x - pad <= (c.ax > c.bx ? c.ax : c.bx) &&
        z + pad >= (c.az < c.bz ? c.az : c.bz) &&
        z - pad <= (c.az > c.bz ? c.az : c.bz)
      ) {
        return true;
      }
    }

    const rSpheres = this._regSpheres;
    for (let i = 0; i < rSpheres.length; i++) {
      const s = rSpheres[i];
      const rx = s.radius + radius;
      const ry = (s.radiusY ?? s.radius) + radius;
      if (
        Math.abs(y - s.y) <= ry &&
        Math.abs(x - s.x) <= rx &&
        Math.abs(z - s.z) <= rx
      ) {
        return true;
      }
    }

    const rBoxes = this._regBoxes;
    for (let i = 0; i < rBoxes.length; i++) {
      const box = rBoxes[i];
      const rXZ = Math.sqrt(box.halfW * box.halfW + box.halfD * box.halfD) + radius;
      if (
        Math.abs(y - box.cy) <= box.halfH + radius + 0.25 &&
        Math.abs(x - box.cx) <= rXZ &&
        Math.abs(z - box.cz) <= rXZ
      ) {
        return true;
      }
    }

    const rHouses = this._regHouses;
    for (let i = 0; i < rHouses.length; i++) {
      const h = rHouses[i];
      const rXZ = h.maxHalfExtentXZ + radius;
      if (
        y + radius >= h.spec.baseY - 0.1 &&
        y - radius <= h.maxTopY + 0.1 &&
        Math.abs(x - h.spec.x) <= rXZ &&
        Math.abs(z - h.spec.z) <= rXZ
      ) {
        return true;
      }
    }

    return false;
  }

  private readonly _qWires: ObstacleWireSegment[] = [];
  private readonly _qCaps: ObstacleCapsule[] = [];
  private readonly _qSpheres: ObstacleSphere[] = [];
  private readonly _qBoxes: ObstacleOrientedBox[] = [];
  private readonly _qHouses: ObstacleHouseEntry[] = [];

  private readonly _cpPtScratch: ClosestPointScratch = {
    x: 0,
    y: 0,
    z: 0,
    t: 0,
    distSq: 0,
  };
  private readonly _cpPtPrevScratch: ClosestPointScratch = {
    x: 0,
    y: 0,
    z: 0,
    t: 0,
    distSq: 0,
  };
  private readonly _cpSegScratchA: ClosestSegmentPairScratch = {
    distSq: 0,
    tA: 0,
    tB: 0,
    ptAx: 0,
    ptAy: 0,
    ptAz: 0,
    ptBx: 0,
    ptBy: 0,
    ptBz: 0,
  };
  private readonly _cpSegScratchB: ClosestSegmentPairScratch = {
    distSq: 0,
    tA: 0,
    tB: 0,
    ptAx: 0,
    ptAy: 0,
    ptAz: 0,
    ptBx: 0,
    ptBy: 0,
    ptBz: 0,
  };

  /**
   * Tests a kite body (frame vertices + center), its rabiola spine, and optional trailing line
   * against real world obstacles at exact contact points.
   */
  public detectKiteSnag(params: {
    x?: number;
    y?: number;
    z?: number;
    kiteX?: number;
    kiteY?: number;
    kiteZ?: number;
    vx?: number;
    vy?: number;
    vz?: number;
    yaw?: number;
    pitch?: number;
    roll?: number;
    kiteScale?: number;
    modelId?: string;
    framePoints?: readonly Vec3Like[];
    samplePoints?: readonly Vec3Like[];
    kiteBodyRadius?: number;
    rabiolaPositions?: Float32Array | null;
    rabiolaCount?: number;
    rabiolaNodeCount?: number;
    rabiolaMeters?: number;
    trailingPositions?: Float32Array | null;
    trailingCount?: number;
    trailingNodeCount?: number;
    skipTreeCanopy?: boolean;
    ignoreRabiolaTreeSnag?: boolean;
    groundHeightFn?: (x: number, z: number) => number;
  }): ObstacleSnagHit | null {
    const kiteX = params.x ?? params.kiteX ?? 0;
    const kiteY = params.y ?? params.kiteY ?? 0;
    const kiteZ = params.z ?? params.kiteZ ?? 0;
    if (!Number.isFinite(kiteX) || !Number.isFinite(kiteY) || !Number.isFinite(kiteZ)) {
      return null;
    }

    const kiteScale = params.kiteScale ?? 2.2;
    const bodyRadius = params.kiteBodyRadius ?? 0.48 * Math.max(0.75, kiteScale / 2.2);
    const rabPos = params.rabiolaPositions;
    const rabCount = params.rabiolaCount ?? params.rabiolaNodeCount ?? 0;
    const trailPos = params.trailingPositions;
    const trailCount = params.trailingCount ?? params.trailingNodeCount ?? 0;

    let minX = kiteX - 2.2;
    let maxX = kiteX + 2.2;
    let minZ = kiteZ - 2.2;
    let maxZ = kiteZ + 2.2;
    let minY = kiteY - Math.max(1.8, kiteScale * 0.9);

    const expandForPolyline = (pos: Float32Array | null | undefined, count: number) => {
      if (!pos || count < 2) return;
      const limit = Math.min(count, Math.floor(pos.length / 3));
      const stride = limit > 16 ? 2 : 1;
      for (let i = 0; i < limit; i += stride) {
        const x = pos[i * 3];
        const y = pos[i * 3 + 1];
        const z = pos[i * 3 + 2];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const last = (limit - 1) * 3;
      const ly = pos[last + 1];
      if (ly < minY) minY = ly;
    };
    expandForPolyline(rabPos, rabCount);
    expandForPolyline(trailPos, trailCount);

    if (minY - 1.0 > this.maxObstacleY) {
      return null;
    }

    this.queryNearbyBucketUnion(
      minX - 1.5,
      maxX + 1.5,
      minZ - 1.5,
      maxZ + 1.5,
      this._qWires,
      this._qCaps,
      this._qSpheres,
      this._qBoxes,
      this._qHouses,
      minY - 1.0,
      true,
    );

    if (
      this._qWires.length === 0 &&
      this._qCaps.length === 0 &&
      this._qSpheres.length === 0 &&
      this._qBoxes.length === 0 &&
      this._qHouses.length === 0
    ) {
      return null;
    }

    const explicitPts = params.framePoints ?? params.samplePoints;
    const bodyPoints =
      explicitPts && explicitPts.length > 0
        ? explicitPts
        : params.yaw !== undefined && params.pitch !== undefined && params.roll !== undefined
          ? computeKiteFrameSamplePoints(
              kiteX,
              kiteY,
              kiteZ,
              params.yaw,
              params.pitch,
              params.roll,
              kiteScale,
            )
          : [{ x: kiteX, y: kiteY, z: kiteZ }];

    let bestHit: ObstacleSnagHit | null = null;
    let bestPriorityScore = Infinity; // lower is better (real structural wire/pole/branch/roof beats outer canopy)

    const registerHit = (hit: ObstacleSnagHit, rawDist: number, structuralBias: number) => {
      const score = rawDist + structuralBias;
      if (score < bestPriorityScore) {
        bestPriorityScore = score;
        bestHit = hit;
      }
    };

    // --- 1. KITE BODY / FRAME VERTICES ---
    for (let pIdx = 0; pIdx < bodyPoints.length; pIdx++) {
      const pt = bodyPoints[pIdx];
      const ptRadius = pIdx === 0 ? bodyRadius : Math.max(0.24, bodyRadius * 0.62);

      // 1a. Power wires
      for (let i = 0; i < this._qWires.length; i++) {
        const w = this._qWires[i];
        const cp = closestPointOnSegment(pt.x, pt.y, pt.z, w.ax, w.ay, w.az, w.bx, w.by, w.bz);
        const reach = w.radius + ptRadius;
        if (cp.distSq <= reach * reach) {
          const dist = Math.sqrt(cp.distSq);
          const dx = pt.x - cp.x;
          const dy = pt.y - cp.y;
          const dz = pt.z - cp.z;
          const nLen = Math.hypot(dx, dy, dz) || 1;
          registerHit(
            {
              snagKind: 'power_wire',
              snagBy: 'body',
              obstacleId: w.id,
              partLabel: 'fio do poste',
              contactPoint: { x: cp.x, y: cp.y, z: cp.z },
              normal: { x: dx / nLen, y: dy / nLen, z: dz / nLen },
              tangent: { x: w.tx, y: w.ty, z: w.tz },
              resistance: 0.92,
              rabiolaParamU: 0,
              lineParamU: 0,
              solidPushOut: null,
            },
            dist,
            0.0,
          );
        }
      }

      // 1b. Poles, tree branches, palm trunks/fronds, antennas, props
      for (let i = 0; i < this._qCaps.length; i++) {
        const c = this._qCaps[i];
        const cp = closestPointOnSegment(pt.x, pt.y, pt.z, c.ax, c.ay, c.az, c.bx, c.by, c.bz);
        const reach = c.radius + ptRadius;
        if (cp.distSq <= reach * reach) {
          const dist = Math.sqrt(cp.distSq);
          const dx = pt.x - cp.x;
          const dy = pt.y - cp.y;
          const dz = pt.z - cp.z;
          const nLen = Math.hypot(dx, dy, dz) || 1;
          const nx = nLen > 1e-4 ? dx / nLen : 0;
          const ny = nLen > 1e-4 ? dy / nLen : 1;
          const nz = nLen > 1e-4 ? dz / nLen : 0;
          const tx = c.bx - c.ax;
          const ty = c.by - c.ay;
          const tz = c.bz - c.az;
          const tLen = Math.hypot(tx, ty, tz) || 1;
          registerHit(
            {
              snagKind: c.kind,
              snagBy: 'body',
              obstacleId: c.id,
              partLabel: c.partLabel,
              contactPoint: { x: cp.x, y: cp.y, z: cp.z },
              normal: { x: nx, y: ny, z: nz },
              tangent: { x: tx / tLen, y: ty / tLen, z: tz / tLen },
              resistance: c.resistance,
              rabiolaParamU: 0,
              lineParamU: 0,
              solidPushOut: c.solid
                ? {
                    x: cp.x + nx * (c.radius + 0.18),
                    y: cp.y + ny * (c.radius + 0.18),
                    z: cp.z + nz * (c.radius + 0.18),
                  }
                : null,
            },
            dist,
            c.solid ? 0.04 : 0.12,
          );
        }
      }

      // 1c. Houses (real oriented roof/eave/balcony/wall parts)
      for (let i = 0; i < this._qHouses.length; i++) {
        const hHit = this.evaluateHouseSurfaceAtPoint(this._qHouses[i], pt.x, pt.y, pt.z, ptRadius);
        if (hHit) {
          registerHit(
            {
              snagKind: hHit.kind,
              snagBy: 'body',
              obstacleId: this._qHouses[i].id,
              partLabel: hHit.partLabel,
              contactPoint: hHit.contactPoint,
              normal: hHit.normal,
              tangent: hHit.tangent,
              resistance: hHit.resistance,
              rabiolaParamU: 0,
              lineParamU: 0,
              solidPushOut: hHit.solidPushOut,
            },
            Math.sqrt(hHit.distSq),
            hHit.kind === 'roof' || hHit.kind === 'balcony_eave' ? 0.05 : 0.2,
          );
        }
      }

      // 1d. Walls & Props boxes
      for (let i = 0; i < this._qBoxes.length; i++) {
        const box = this._qBoxes[i];
        const bHit = this.evaluateOrientedBoxAtPoint(box, pt.x, pt.y, pt.z, ptRadius);
        if (bHit) {
          registerHit(
            {
              snagKind: box.kind,
              snagBy: 'body',
              obstacleId: box.id,
              partLabel: box.partLabel,
              contactPoint: bHit.contactPoint,
              normal: bHit.normal,
              tangent: bHit.tangent,
              resistance: box.resistance,
              rabiolaParamU: 0,
              lineParamU: 0,
              solidPushOut: bHit.solidPushOut,
            },
            Math.sqrt(bHit.distSq),
            0.14,
          );
        }
      }

      // 1e. Tree canopies / palm crowns / rocks / parabolic dishes
      for (let i = 0; i < this._qSpheres.length; i++) {
        const s = this._qSpheres[i];
        if (params.skipTreeCanopy && (s.kind === 'tree_canopy' || s.kind === 'palm')) continue;
        const rx = s.radius + ptRadius * 0.6;
        const ry = (s.radiusY ?? s.radius) + ptRadius * 0.6;
        const dx = pt.x - s.x;
        const dy = pt.y - s.y;
        const dz = pt.z - s.z;
        const eX = dx / rx;
        const eY = dy / ry;
        const eZ = dz / rx;
        const eSq = eX * eX + eY * eY + eZ * eZ;
        if (eSq <= 1.0) {
          const eLen = Math.sqrt(eSq);
          const d = Math.hypot(dx, dy, dz);
          const inv = d > 1e-4 ? 1 / d : 1;
          const nx = d > 1e-4 ? dx * inv : 0;
          const ny = d > 1e-4 ? dy * inv : 1;
          const nz = d > 1e-4 ? dz * inv : 0;
          const surfRx = s.radius;
          const surfRy = s.radiusY ?? s.radius;
          const clampedScale = eLen > 1 ? 1 / eLen : 1;
          registerHit(
            {
              snagKind: s.kind,
              snagBy: 'body',
              obstacleId: s.id,
              partLabel: s.partLabel,
              contactPoint: {
                x: s.x + dx * clampedScale,
                y: s.y + dy * clampedScale,
                z: s.z + dz * clampedScale,
              },
              normal: { x: nx, y: ny, z: nz },
              tangent: { x: -nz, y: 0, z: nx },
              resistance: s.resistance,
              rabiolaParamU: 0,
              lineParamU: 0,
              solidPushOut: s.solid
                ? {
                    x: s.x + nx * (surfRx + 0.16),
                    y: s.y + ny * (surfRy + 0.16),
                    z: s.z + nz * (surfRx + 0.16),
                  }
                : null,
            },
            Math.max(0, (eLen - 0.6) * Math.min(surfRx, surfRy)),
            s.solid ? 0.08 : 0.34,
          );
        }
      }
    }

    // --- 2. RABIOLA SPINE CROSSING TREE BRANCHES, PALMS, AND UTILITY POLE CROSSARMS ---
    // Note: Rabiolas glide cleanly over electric wires and building roofs/walls/eaves/antennas
    // without locking the kite body or freezing flight.
    if (rabPos && rabCount >= 4) {
      const limit = Math.min(rabCount, Math.floor(rabPos.length / 3));
      const span = Math.max(1, limit - 1);
      for (let n = 0; n < limit - 1; n++) {
        const i0 = n * 3;
        const i1 = (n + 1) * 3;
        const ax = rabPos[i0];
        const ay = rabPos[i0 + 1];
        const az = rabPos[i0 + 2];
        const bx = rabPos[i1];
        const by = rabPos[i1 + 1];
        const bz = rabPos[i1 + 2];

        // 2b. Pole crossarms/lamps, tree branches, palm fronds vs rabiola segment (skip constructions)
        for (let cIdx = 0; cIdx < this._qCaps.length; cIdx++) {
          const c = this._qCaps[cIdx];
          if (
            c.kind === 'antenna' ||
            c.kind === 'roof' ||
            c.kind === 'wall' ||
            c.kind === 'balcony_eave' ||
            c.kind === 'prop'
          ) {
            continue;
          }
          if (
            params.ignoreRabiolaTreeSnag &&
            (c.kind === 'tree_branch' ||
              c.kind === 'palm' ||
              c.kind === 'tree_canopy' ||
              c.kind === 'pole')
          ) {
            continue;
          }
          const pair = closestSegmentPair(ax, ay, az, bx, by, bz, c.ax, c.ay, c.az, c.bx, c.by, c.bz);
          const catchR = c.radius + 0.16;
          if (pair.distSq <= catchR * catchR) {
            const paramU = clamp((n + pair.tA) / span, 0.05, 0.96);
            const tx = c.bx - c.ax;
            const ty = c.by - c.ay;
            const tz = c.bz - c.az;
            const tLen = Math.hypot(tx, ty, tz) || 1;
            const dx = pair.ptA.x - pair.ptB.x;
            const dy = pair.ptA.y - pair.ptB.y;
            const dz = pair.ptA.z - pair.ptB.z;
            const dLen = Math.hypot(dx, dy, dz) || 1;
            registerHit(
              {
                snagKind: c.kind,
                snagBy: 'rabiola',
                obstacleId: c.id,
                partLabel: `${c.partLabel} (rabiola)`,
                contactPoint: pair.ptB,
                normal: { x: dx / dLen, y: dy / dLen, z: dz / dLen },
                tangent: { x: tx / tLen, y: ty / tLen, z: tz / tLen },
                resistance: Math.max(0.65, c.resistance * 0.9),
                rabiolaParamU: paramU,
                lineParamU: 0,
                solidPushOut: null,
              },
              Math.sqrt(pair.distSq),
              0.16,
            );
          }
        }
      }
    }

    return bestHit;
  }

  /**
   * Pushes a world point outside any solid building/pole/wall/trunk without creating fake invisible bounds.
   */
  public resolvePointSolidClearance(
    px: number,
    py: number,
    pz: number,
    radius = 0.22,
  ): { x: number; y: number; z: number; collided: boolean } {
    this.queryNearbyBucketUnion(
      px - 1.5,
      px + 1.5,
      pz - 1.5,
      pz + 1.5,
      this._qWires,
      this._qCaps,
      this._qSpheres,
      this._qBoxes,
      this._qHouses,
    );

    let x = px;
    let y = py;
    let z = pz;
    let collided = false;

    for (let i = 0; i < this._qCaps.length; i++) {
      const c = this._qCaps[i];
      if (!c.solid) continue;
      const cp = closestPointOnSegment(x, y, z, c.ax, c.ay, c.az, c.bx, c.by, c.bz);
      const minDist = c.radius + radius;
      if (cp.distSq < minDist * minDist) {
        const d = Math.sqrt(cp.distSq);
        if (d > 1e-4) {
          const push = (minDist - d) / d;
          x += (x - cp.x) * push;
          y += (y - cp.y) * push;
          z += (z - cp.z) * push;
        } else {
          // Point sits right on capsule axis: push radially perpendicular to axis (never along vertical shaft)
          const ax = c.bx - c.ax;
          const ay = c.by - c.ay;
          const az = c.bz - c.az;
          const aLen = Math.hypot(ax, ay, az) || 1;
          const ux = ax / aLen;
          const uy = ay / aLen;
          const uz = az / aLen;
          // Cross with reference axis non-parallel to u
          const rx = Math.abs(ux) < 0.8 ? 1 : 0;
          const ry = Math.abs(ux) < 0.8 ? 0 : 1;
          const rz = 0;
          let px_ = uy * rz - uz * ry;
          let py_ = uz * rx - ux * rz;
          let pz_ = ux * ry - uy * rx;
          const pLen = Math.hypot(px_, py_, pz_) || 1;
          px_ /= pLen;
          py_ /= pLen;
          pz_ /= pLen;
          x = cp.x + px_ * minDist;
          y = cp.y + py_ * minDist;
          z = cp.z + pz_ * minDist;
        }
        collided = true;
      }
    }

    for (let i = 0; i < this._qHouses.length; i++) {
      const hHit = this.evaluateHouseSurfaceAtPoint(this._qHouses[i], x, y, z, radius, true);
      if (hHit && hHit.solidPushOut && hHit.distSq < radius * radius) {
        x = hHit.solidPushOut.x;
        y = hHit.solidPushOut.y;
        z = hHit.solidPushOut.z;
        collided = true;
      }
    }

    for (let i = 0; i < this._qBoxes.length; i++) {
      const box = this._qBoxes[i];
      if (!box.solid) continue;
      const bHit = this.evaluateOrientedBoxAtPoint(box, x, y, z, radius);
      if (bHit && bHit.solidPushOut && bHit.distSq < radius * radius) {
        x = bHit.solidPushOut.x;
        y = bHit.solidPushOut.y;
        z = bHit.solidPushOut.z;
        collided = true;
      }
    }

    for (let i = 0; i < this._qSpheres.length; i++) {
      const s = this._qSpheres[i];
      if (!s.solid) continue;
      const dx = x - s.x;
      const dy = y - s.y;
      const dz = z - s.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      const minD = s.radius + radius;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        if (d > 1e-4) {
          const scale = minD / d;
          x = s.x + dx * scale;
          y = s.y + dy * scale;
          z = s.z + dz * scale;
        } else {
          y = s.y + minD;
        }
        collided = true;
      }
    }

    return { x, y, z, collided };
  }

  /**
   * Resolves a rabiola node against solid structures PLUS tree trunks, branches, palm fronds, and canopies
   * with swept anti-flip/anti-teleport protection so nodes slide smoothly over the contour.
   */
  public resolveRabiolaPointClearance(
    px: number,
    py: number,
    pz: number,
    radius = 0.06,
    prevX = px,
    prevY = py,
    prevZ = pz,
    out?: RabiolaClearanceResult,
    skipSoftCanopy = false,
  ): RabiolaClearanceResult {
    const res = out ?? {
      collided: false,
      x: px,
      y: py,
      z: pz,
      nx: 0,
      ny: 1,
      nz: 0,
      softContact: false,
    };
    const qMinY = Math.min(py, prevY) - radius - 0.3;
    const regionActive = this._regionActive;
    const maxAnyY = Math.max(this.maxSolidAndRabiolaY, this.maxObstacleY);
    if ((regionActive && !this._regionHasAny) || qMinY > maxAnyY) {
      res.collided = false;
      res.x = px;
      res.y = py;
      res.z = pz;
      res.nx = 0;
      res.ny = 1;
      res.nz = 0;
      res.softContact = false;
      return res;
    }

    const qWires = regionActive ? this._regWires : this._qWires;
    const qCaps = regionActive ? this._regCaps : this._qCaps;
    const qSpheres = regionActive ? this._regSpheres : this._qSpheres;
    const qBoxes = regionActive ? this._regBoxes : this._qBoxes;
    const qHouses = regionActive ? this._regHouses : this._qHouses;

    if (!regionActive) {
      const qPad = 3.8;
      this.queryNearbyBucketUnion(
        px - qPad,
        px + qPad,
        pz - qPad,
        pz + qPad,
        this._qWires,
        this._qCaps,
        this._qSpheres,
        this._qBoxes,
        this._qHouses,
        qMinY,
        true,
      );
    }

    if (
      qWires.length === 0 &&
      qCaps.length === 0 &&
      qSpheres.length === 0 &&
      qBoxes.length === 0 &&
      qHouses.length === 0
    ) {
      res.collided = false;
      res.x = px;
      res.y = py;
      res.z = pz;
      res.nx = 0;
      res.ny = 1;
      res.nz = 0;
      res.softContact = false;
      return res;
    }

    let x = px;
    let y = py;
    let z = pz;
    let collided = false;
    let softContact = false;
    let accNx = 0;
    let accNy = 0;
    let accNz = 0;
    const hasPrev =
      Math.abs(px - prevX) + Math.abs(py - prevY) + Math.abs(pz - prevZ) > 1e-6;
    const boundSlack = radius + 0.35;
    const bMinX = (px < prevX ? px : prevX) - boundSlack;
    const bMaxX = (px > prevX ? px : prevX) + boundSlack;
    const bMinY = (py < prevY ? py : prevY) - boundSlack;
    const bMaxY = (py > prevY ? py : prevY) + boundSlack;
    const bMinZ = (pz < prevZ ? pz : prevZ) - boundSlack;
    const bMaxZ = (pz > prevZ ? pz : prevZ) + boundSlack;

    // 1. Soft foliage first (tree canopies, palm crowns) capped across all overlapping lobes to <= 0.045m/step
    if (!skipSoftCanopy && qSpheres.length > 0) {
      let softAccum = 0;
      const softBudget = 0.045;
      for (let i = 0; i < qSpheres.length; i++) {
        if (softAccum >= softBudget) break;
        const s = qSpheres[i];
        if (s.solid || (s.kind !== 'tree_canopy' && s.kind !== 'palm')) continue;
        const rx = s.radius + radius;
        const ry = (s.radiusY ?? s.radius) + radius;
        if (
          x - rx > s.x + 0.1 ||
          x + rx < s.x - 0.1 ||
          y - ry > s.y + 0.1 ||
          y + ry < s.y - 0.1 ||
          z - rx > s.z + 0.1 ||
          z + rx < s.z - 0.1
        ) {
          continue;
        }
        const dx = x - s.x;
        const dy = y - s.y;
        const dz = z - s.z;
        const ex = dx / rx;
        const ey = dy / ry;
        const ez = dz / rx;
        const eSq = ex * ex + ey * ey + ez * ez;
        if (eSq < 1.0) {
          const eLen = Math.sqrt(eSq);
          let dirX = 0;
          let dirY = 1;
          let dirZ = 0;
          if (eLen > 1e-4) {
            const invE = 1 / eLen;
            dirX = ex * invE;
            dirY = ey * invE;
            dirZ = ez * invE;
          }
          const surfX = s.x + dirX * rx;
          const surfY = s.y + dirY * ry;
          const surfZ = s.z + dirZ * rx;
          const pushX = surfX - x;
          const pushY = surfY - y;
          const pushZ = surfZ - z;
          const pushLen = Math.sqrt(pushX * pushX + pushY * pushY + pushZ * pushZ);
          if (pushLen > 1e-5) {
            const remain = softBudget - softAccum;
            const stepScale = pushLen > remain ? remain / pushLen : 1;
            x += pushX * stepScale;
            y += pushY * stepScale;
            z += pushZ * stepScale;
            softAccum += pushLen * stepScale;
            const gx = (dirX * rx) / (rx * rx);
            const gy = (dirY * ry) / (ry * ry);
            const gz = (dirZ * rx) / (rx * rx);
            const gLen = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
            accNx += gx / gLen;
            accNy += gy / gLen;
            accNz += gz / gLen;
            collided = true;
            softContact = true;
          }
        }
      }
    }

    // 2. Capsules: soft palm fronds first, then wooden tree trunks/branches and solid structures (2 solid iterations for overlapping pole parts)
    if (qCaps.length > 0) {
      const cp = this._cpPtScratch;
      const pCp = this._cpPtPrevScratch;
      for (let pass = 0; pass < 3; pass++) {
        const isWoodPass = pass >= 1;
        for (let i = 0; i < qCaps.length; i++) {
          const c = qCaps[i];
          const isTreeLimb = c.kind === 'tree_branch' || c.kind === 'palm';
          if (!c.solid && !isTreeLimb) continue;
          const isWoodOrSolid = c.solid || c.kind === 'tree_branch';
          if ((!isWoodPass && isWoodOrSolid) || (isWoodPass && !isWoodOrSolid)) continue;
          const cR = c.radius;
          if (
            bMaxY < (c.ay < c.by ? c.ay : c.by) - cR ||
            bMinY > (c.ay > c.by ? c.ay : c.by) + cR ||
            bMaxX < (c.ax < c.bx ? c.ax : c.bx) - cR ||
            bMinX > (c.ax > c.bx ? c.ax : c.bx) + cR ||
            bMaxZ < (c.az < c.bz ? c.az : c.bz) - cR ||
            bMinZ > (c.az > c.bz ? c.az : c.bz) + cR
          ) {
            continue;
          }
          closestPointOnSegmentInto(x, y, z, c.ax, c.ay, c.az, c.bx, c.by, c.bz, cp);
          const minDist = cR + radius;
          if (cp.distSq < minDist * minDist) {
            let dirX = x - cp.x;
            let dirY = y - cp.y;
            let dirZ = z - cp.z;
            const d = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ);

            // Smooth circumferential slide on swept centerline crossing (never snap straight back behind trunk/branch)
            if (hasPrev && pass === 1 && isWoodOrSolid) {
              closestPointOnSegmentInto(prevX, prevY, prevZ, c.ax, c.ay, c.az, c.bx, c.by, c.bz, pCp);
              const pdx = prevX - pCp.x;
              const pdy = prevY - pCp.y;
              const pdz = prevZ - pCp.z;
              const pLen = Math.sqrt(pdx * pdx + pdy * pdy + pdz * pdz);
              if (pLen > 1e-4 && (dirX * pdx + dirY * pdy + dirZ * pdz < 0 || d <= 1e-4)) {
                const pnx = pdx / pLen;
                const pny = pdy / pLen;
                const pnz = pdz / pLen;
                const cax = c.bx - c.ax;
                const cay = c.by - c.ay;
                const caz = c.bz - c.az;
                const cLen = Math.sqrt(cax * cax + cay * cay + caz * caz) || 1;
                const ux = cax / cLen;
                const uy = cay / cLen;
                const uz = caz / cLen;
                let latX = uy * pnz - uz * pny;
                let latY = uz * pnx - ux * pnz;
                let latZ = ux * pny - uy * pnx;
                const latLen = Math.sqrt(latX * latX + latY * latY + latZ * latZ);
                let outX = pnx;
                let outY = pny;
                let outZ = pnz;
                if (latLen > 1e-4) {
                  latX /= latLen;
                  latY /= latLen;
                  latZ /= latLen;
                  const mvDot = (x - prevX) * latX + (y - prevY) * latY + (z - prevZ) * latZ;
                  if (mvDot < 0) {
                    latX = -latX;
                    latY = -latY;
                    latZ = -latZ;
                  }
                  outX = pnx * 0.48 + latX * 0.88;
                  outY = pny * 0.48 + latY * 0.88;
                  outZ = pnz * 0.48 + latZ * 0.88;
                  const outL = Math.sqrt(outX * outX + outY * outY + outZ * outZ) || 1;
                  outX /= outL;
                  outY /= outL;
                  outZ /= outL;
                }
                const targetX = cp.x + outX * minDist;
                const targetY = cp.y + outY * minDist;
                const targetZ = cp.z + outZ * minDist;
                const sdx = targetX - x;
                const sdy = targetY - y;
                const sdz = targetZ - z;
                const sDist = Math.sqrt(sdx * sdx + sdy * sdy + sdz * sdz);
                const maxSlide = 0.28;
                const sc = sDist > maxSlide ? maxSlide / sDist : 1;
                x += sdx * sc;
                y += sdy * sc;
                z += sdz * sc;
                // Guarantee radial clearance outside solid trunk/branch/pole radius
                closestPointOnSegmentInto(x, y, z, c.ax, c.ay, c.az, c.bx, c.by, c.bz, cp);
                const rdx = x - cp.x;
                const rdy = y - cp.y;
                const rdz = z - cp.z;
                const rd = Math.sqrt(rdx * rdx + rdy * rdy + rdz * rdz);
                if (rd < minDist && rd > 1e-4) {
                  const rPush = minDist - rd;
                  x += (rdx / rd) * rPush;
                  y += (rdy / rd) * rPush;
                  z += (rdz / rd) * rPush;
                }
                accNx += outX;
                accNy += outY;
                accNz += outZ;
                collided = true;
                continue;
              }
            }

            if (d > 1e-4) {
              const inv = 1 / d;
              const nx = dirX * inv;
              const ny = dirY * inv;
              const nz = dirZ * inv;
              const push = minDist - d;
              // Full clearance for trunks, wooden branches & poles; gentle glide on palm fronds
              const stepPush = isWoodOrSolid ? push : Math.min(push, 0.14);
              x += nx * stepPush;
              y += ny * stepPush;
              z += nz * stepPush;
              accNx += nx;
              accNy += ny;
              accNz += nz;
            } else {
              const ax = c.bx - c.ax;
              const ay = c.by - c.ay;
              const az = c.bz - c.az;
              const aLen = Math.sqrt(ax * ax + ay * ay + az * az) || 1;
              const ux = ax / aLen;
              const uy = ay / aLen;
              const uz = az / aLen;
              const rx = Math.abs(ux) < 0.8 ? 1 : 0;
              const ry = Math.abs(ux) < 0.8 ? 0 : 1;
              let px_ = -uz * ry;
              let py_ = uz * rx;
              let pz_ = ux * ry - uy * rx;
              const pLen = Math.sqrt(px_ * px_ + py_ * py_ + pz_ * pz_) || 1;
              px_ /= pLen;
              py_ /= pLen;
              pz_ /= pLen;
              x = cp.x + px_ * minDist;
              y = cp.y + py_ * minDist;
              z = cp.z + pz_ * minDist;
              accNx += px_;
              accNy += py_;
              accNz += pz_;
            }
            collided = true;
            if (!isWoodOrSolid) softContact = true;
          }
        }
      }
    }

    // 2b. Power wires: smooth thin-cylinder deflection without snagging or snapping inward
    if (qWires.length > 0) {
      const cp = this._cpPtScratch;
      for (let i = 0; i < qWires.length; i++) {
        const w = qWires[i];
        const minDist = w.radius + radius;
        if (
          bMaxY < (w.ay < w.by ? w.ay : w.by) - w.radius ||
          bMinY > (w.ay > w.by ? w.ay : w.by) + w.radius ||
          bMaxX < (w.ax < w.bx ? w.ax : w.bx) - w.radius ||
          bMinX > (w.ax > w.bx ? w.ax : w.bx) + w.radius ||
          bMaxZ < (w.az < w.bz ? w.az : w.bz) - w.radius ||
          bMinZ > (w.az > w.bz ? w.az : w.bz) + w.radius
        ) {
          continue;
        }
        closestPointOnSegmentInto(x, y, z, w.ax, w.ay, w.az, w.bx, w.by, w.bz, cp);
        if (cp.distSq < minDist * minDist) {
          const dx = x - cp.x;
          const dy = y - cp.y;
          const dz = z - cp.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          let nx = 0;
          let ny = 1;
          let nz = 0;
          if (d > 1e-4) {
            nx = dx / d;
            ny = dy / d;
            nz = dz / d;
          }
          const push = minDist - d;
          x += nx * push;
          y += ny * push;
          z += nz * push;
          accNx += nx;
          accNy += ny;
          accNz += nz;
          collided = true;
        }
      }
    }

    // 3. Houses, solid boxes & solid spheres (zero-alloc scratch evaluation)
    const surf = this._surfScratch;
    const radiusSq = radius * radius;
    for (let i = 0; i < qHouses.length; i++) {
      if (this.evaluateHouseSurfaceInto(qHouses[i], x, y, z, radius) && surf.hasPush && surf.distSq < radiusSq) {
        x = surf.px;
        y = surf.py;
        z = surf.pz;
        accNx += surf.nx;
        accNy += surf.ny;
        accNz += surf.nz;
        collided = true;
      }
    }

    for (let i = 0; i < qBoxes.length; i++) {
      const box = qBoxes[i];
      if (!box.solid) continue;
      if (this.evaluateOrientedBoxInto(box, x, y, z, radius) && surf.hasPush && surf.distSq < radiusSq) {
        x = surf.px;
        y = surf.py;
        z = surf.pz;
        accNx += surf.nx;
        accNy += surf.ny;
        accNz += surf.nz;
        collided = true;
      }
    }

    for (let i = 0; i < qSpheres.length; i++) {
      const s = qSpheres[i];
      if (!s.solid) continue;
      const rx = s.radius + radius;
      const ry = (s.radiusY ?? s.radius) + radius;
      const dx = x - s.x;
      const dy = y - s.y;
      const dz = z - s.z;
      const ex = dx / rx;
      const ey = dy / ry;
      const ez = dz / rx;
      const eSq = ex * ex + ey * ey + ez * ez;
      if (eSq < 1.0) {
        const eLen = Math.sqrt(eSq);
        let dirX = 0;
        let dirY = 1;
        let dirZ = 0;
        if (eLen > 1e-4) {
          const invE = 1 / eLen;
          dirX = ex * invE;
          dirY = ey * invE;
          dirZ = ez * invE;
        }
        x = s.x + dirX * rx;
        y = s.y + dirY * ry;
        z = s.z + dirZ * rx;
        const gx = (dirX * rx) / (rx * rx);
        const gy = (dirY * ry) / (ry * ry);
        const gz = (dirZ * rx) / (rx * rx);
        const gLen = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        accNx += gx / gLen;
        accNy += gy / gLen;
        accNz += gz / gLen;
        collided = true;
      }
    }

    const nLen = Math.sqrt(accNx * accNx + accNy * accNy + accNz * accNz);
    res.collided = collided;
    res.x = x;
    res.y = y;
    res.z = z;
    res.nx = nLen > 1e-5 ? accNx / nLen : 0;
    res.ny = nLen > 1e-5 ? accNy / nLen : 1;
    res.nz = nLen > 1e-5 ? accNz / nLen : 0;
    res.softContact = softContact;
    return res;
  }

  /**
   * Resolves a rabiola cord/ribbon segment (A->B) continuously against solid trunks, branches, poles, and canopies
   * so segments never clip visually through tree geometry.
   */
  public resolveRabiolaSegmentClearance(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    radius = 0.05,
    pax = ax,
    pay = ay,
    paz = az,
    pbx = bx,
    pby = by,
    pbz = bz,
    lockA = false,
    out?: RabiolaSegmentClearanceResult,
    skipSoftCanopy = false,
  ): RabiolaSegmentClearanceResult {
    const res = out ?? {
      collided: false,
      ax,
      ay,
      az,
      bx,
      by,
      bz,
      nx: 0,
      ny: 1,
      nz: 0,
      softContact: false,
    };

    const segMinY = Math.min(ay, by, pay, pby) - radius - 0.3;
    const regionActive = this._regionActive;
    const maxAnyY = Math.max(this.maxSolidAndRabiolaY, this.maxObstacleY);
    if ((regionActive && !this._regionHasAny) || segMinY > maxAnyY) {
      res.collided = false;
      res.ax = ax;
      res.ay = ay;
      res.az = az;
      res.bx = bx;
      res.by = by;
      res.bz = bz;
      res.nx = 0;
      res.ny = 1;
      res.nz = 0;
      res.softContact = false;
      return res;
    }

    const qWires = regionActive ? this._regWires : this._qWires;
    const qCaps = regionActive ? this._regCaps : this._qCaps;
    const qSpheres = regionActive ? this._regSpheres : this._qSpheres;

    if (!regionActive) {
      const minX = Math.min(ax, bx) - 2.8;
      const maxX = Math.max(ax, bx) + 2.8;
      const minZ = Math.min(az, bz) - 2.8;
      const maxZ = Math.max(az, bz) + 2.8;
      this.queryNearbyBucketUnion(
        minX,
        maxX,
        minZ,
        maxZ,
        this._qWires,
        this._qCaps,
        this._qSpheres,
        this._qBoxes,
        this._qHouses,
        segMinY,
        true,
      );
    }

    if (qWires.length === 0 && qCaps.length === 0 && qSpheres.length === 0) {
      res.collided = false;
      res.ax = ax;
      res.ay = ay;
      res.az = az;
      res.bx = bx;
      res.by = by;
      res.bz = bz;
      res.nx = 0;
      res.ny = 1;
      res.nz = 0;
      res.softContact = false;
      return res;
    }

    let curAx = ax;
    let curAy = ay;
    let curAz = az;
    let curBx = bx;
    let curBy = by;
    let curBz = bz;
    let collided = false;
    let softContact = false;
    let accNx = 0;
    let accNy = 0;
    let accNz = 0;

    const hasPrev =
      Math.abs(ax - pax) +
        Math.abs(ay - pay) +
        Math.abs(az - paz) +
        Math.abs(bx - pbx) +
        Math.abs(by - pby) +
        Math.abs(bz - pbz) >
      1e-6;
    const boundSlack = radius + 0.35;
    const sMinX = Math.min(ax, bx, pax, pbx) - boundSlack;
    const sMaxX = Math.max(ax, bx, pax, pbx) + boundSlack;
    const sMinY = Math.min(ay, by, pay, pby) - boundSlack;
    const sMaxY = Math.max(ay, by, pay, pby) + boundSlack;
    const sMinZ = Math.min(az, bz, paz, pbz) - boundSlack;
    const sMaxZ = Math.max(az, bz, paz, pbz) + boundSlack;

    // 1. Segment vs Canopies / Solid Spheres FIRST (soft canopies capped to <= 0.045m total across lobes)
    let segSoftAccum = 0;
    const segSoftBudget = 0.045;
    for (let i = 0; i < qSpheres.length; i++) {
      const s = qSpheres[i];
      const isCanopy = s.kind === 'tree_canopy' || s.kind === 'palm';
      if (!s.solid && (!isCanopy || skipSoftCanopy)) continue;
      if (!s.solid && segSoftAccum >= segSoftBudget) continue;

      const rx = s.radius + radius;
      const ry = (s.radiusY ?? s.radius) + radius;
      if (sMaxY < s.y - ry || sMinY > s.y + ry || sMaxX < s.x - rx || sMinX > s.x + rx || sMaxZ < s.z - rx || sMinZ > s.z + rx) {
        continue;
      }
      const invRx = 1 / rx;
      const invRy = 1 / ry;
      const eAx = (curAx - s.x) * invRx;
      const eAy = (curAy - s.y) * invRy;
      const eAz = (curAz - s.z) * invRx;
      const eBx = (curBx - s.x) * invRx;
      const eBy = (curBy - s.y) * invRy;
      const eBz = (curBz - s.z) * invRx;
      const edx = eBx - eAx;
      const edy = eBy - eAy;
      const edz = eBz - eAz;
      const eLenSq = edx * edx + edy * edy + edz * edz;
      const u =
        eLenSq > 1e-8
          ? clamp(-(eAx * edx + eAy * edy + eAz * edz) / eLenSq, 0, 1)
          : 0;
      const px = eAx + edx * u;
      const py = eAy + edy * u;
      const pz = eAz + edz * u;
      const rSq = px * px + py * py + pz * pz;
      if (rSq < 1.0) {
        const rLen = Math.sqrt(rSq);
        let enx = 0;
        let eny = 1;
        let enz = 0;
        if (rLen > 1e-4) {
          const invR = 1 / rLen;
          enx = px * invR;
          eny = py * invR;
          enz = pz * invR;
        }
        const surfX = s.x + enx * rx;
        const surfY = s.y + eny * ry;
        const surfZ = s.z + enz * rx;
        const curWorldX = curAx + (curBx - curAx) * u;
        const curWorldY = curAy + (curBy - curAy) * u;
        const curWorldZ = curAz + (curBz - curAz) * u;
        const dispX = surfX - curWorldX;
        const dispY = surfY - curWorldY;
        const dispZ = surfZ - curWorldZ;
        const dispLen = Math.sqrt(dispX * dispX + dispY * dispY + dispZ * dispZ);
        if (dispLen > 1e-5) {
          const maxPush = s.solid ? dispLen : segSoftBudget - segSoftAccum;
          const sc = dispLen > maxPush ? maxPush / dispLen : 1;
          const wA = lockA ? 0 : 1 - u;
          const wB = u;
          const wSumSq = wA * wA + wB * wB;
          if (wSumSq > 1e-6) {
            const sA = Math.min(1.05, wA / wSumSq);
            const sB = Math.min(1.05, wB / wSumSq);
            curAx += dispX * sc * sA;
            curAy += dispY * sc * sA;
            curAz += dispZ * sc * sA;
            curBx += dispX * sc * sB;
            curBy += dispY * sc * sB;
            curBz += dispZ * sc * sB;
            if (!s.solid) segSoftAccum += dispLen * sc;
            const gx = (enx * rx) / (rx * rx);
            const gy = (eny * ry) / (ry * ry);
            const gz = (enz * rx) / (rx * rx);
            const gLen = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
            accNx += gx / gLen;
            accNy += gy / gLen;
            accNz += gz / gLen;
            collided = true;
            if (!s.solid) softContact = true;
          }
        }
      }
    }

    // 2. Segment vs Capsules (soft palm fronds first, then wooden tree trunks/branches and solid poles with full clearance)
    if (qCaps.length > 0) {
      const pair = this._cpSegScratchA;
      const prevPair = this._cpSegScratchB;
      for (let pass = 0; pass < 2; pass++) {
        const innerPasses = pass === 1 ? 2 : 1;
        for (let sub = 0; sub < innerPasses; sub++) {
          for (let i = 0; i < qCaps.length; i++) {
            const c = qCaps[i];
            const isTreeLimb = c.kind === 'tree_branch' || c.kind === 'palm';
            if (!c.solid && !isTreeLimb) continue;
            const isWoodOrSolid = c.solid || c.kind === 'tree_branch';
            if ((pass === 0 && isWoodOrSolid) || (pass === 1 && !isWoodOrSolid)) continue;
            const cR = c.radius;
            if (
              sMaxY < (c.ay < c.by ? c.ay : c.by) - cR ||
              sMinY > (c.ay > c.by ? c.ay : c.by) + cR ||
              sMaxX < (c.ax < c.bx ? c.ax : c.bx) - cR ||
              sMinX > (c.ax > c.bx ? c.ax : c.bx) + cR ||
              sMaxZ < (c.az < c.bz ? c.az : c.bz) - cR ||
              sMinZ > (c.az > c.bz ? c.az : c.bz) + cR
            ) {
              continue;
            }

            const minDist = cR + radius;
            closestSegmentPairInto(
              curAx,
              curAy,
              curAz,
              curBx,
              curBy,
              curBz,
              c.ax,
              c.ay,
              c.az,
              c.bx,
              c.by,
              c.bz,
              pair,
            );
            if (pair.distSq >= minDist * minDist) continue;

            let dx = pair.ptAx - pair.ptBx;
            let dy = pair.ptAy - pair.ptBy;
            let dz = pair.ptAz - pair.ptBz;
            let d = Math.sqrt(dx * dx + dy * dy + dz * dz);

            if (hasPrev && sub === 0 && isWoodOrSolid) {
              closestSegmentPairInto(
                pax,
                pay,
                paz,
                pbx,
                pby,
                pbz,
                c.ax,
                c.ay,
                c.az,
                c.bx,
                c.by,
                c.bz,
                prevPair,
              );
              const pdx = prevPair.ptAx - prevPair.ptBx;
              const pdy = prevPair.ptAy - prevPair.ptBy;
              const pdz = prevPair.ptAz - prevPair.ptBz;
              const pdLen = Math.sqrt(pdx * pdx + pdy * pdy + pdz * pdz);
              if (pdLen > 1e-4 && (dx * pdx + dy * pdy + dz * pdz < 0 || d <= 1e-4)) {
                const pnx = pdx / pdLen;
                const pny = pdy / pdLen;
                const pnz = pdz / pdLen;
                const cax = c.bx - c.ax;
                const cay = c.by - c.ay;
                const caz = c.bz - c.az;
                const cLen = Math.sqrt(cax * cax + cay * cay + caz * caz) || 1;
                const ux = cax / cLen;
                const uy = cay / cLen;
                const uz = caz / cLen;
                let latX = uy * pnz - uz * pny;
                let latY = uz * pnx - ux * pnz;
                let latZ = ux * pny - uy * pnx;
                const latLen = Math.sqrt(latX * latX + latY * latY + latZ * latZ);
                let outX = pnx;
                let outY = pny;
                let outZ = pnz;
                if (latLen > 1e-4) {
                  latX /= latLen;
                  latY /= latLen;
                  latZ /= latLen;
                  const mvX = (curAx + curBx - pax - pbx) * 0.5;
                  const mvY = (curAy + curBy - pay - pby) * 0.5;
                  const mvZ = (curAz + curBz - paz - pbz) * 0.5;
                  if (mvX * latX + mvY * latY + mvZ * latZ < 0) {
                    latX = -latX;
                    latY = -latY;
                    latZ = -latZ;
                  }
                  outX = pnx * 0.48 + latX * 0.88;
                  outY = pny * 0.48 + latY * 0.88;
                  outZ = pnz * 0.48 + latZ * 0.88;
                  const outL = Math.sqrt(outX * outX + outY * outY + outZ * outZ) || 1;
                  outX /= outL;
                  outY /= outL;
                  outZ /= outL;
                }
                const push = minDist + d * 0.25;
                const maxStepPush = Math.min(push, 0.22);
                const wA = lockA ? 0 : 1 - pair.tA;
                const wB = pair.tA;
                const wSumSq = wA * wA + wB * wB;
                if (wSumSq > 1e-6) {
                  const maxScale = 1.05;
                  const sA = Math.min(maxScale, wA / wSumSq);
                  const sB = Math.min(maxScale, wB / wSumSq);
                  curAx += outX * maxStepPush * sA;
                  curAy += outY * maxStepPush * sA;
                  curAz += outZ * maxStepPush * sA;
                  curBx += outX * maxStepPush * sB;
                  curBy += outY * maxStepPush * sB;
                  curBz += outZ * maxStepPush * sB;
                  accNx += outX;
                  accNy += outY;
                  accNz += outZ;
                  collided = true;
                  closestSegmentPairInto(
                    curAx,
                    curAy,
                    curAz,
                    curBx,
                    curBy,
                    curBz,
                    c.ax,
                    c.ay,
                    c.az,
                    c.bx,
                    c.by,
                    c.bz,
                    pair,
                  );
                  if (pair.distSq >= minDist * minDist) continue;
                  dx = pair.ptAx - pair.ptBx;
                  dy = pair.ptAy - pair.ptBy;
                  dz = pair.ptAz - pair.ptBz;
                  d = Math.sqrt(dx * dx + dy * dy + dz * dz);
                }
              }
            }

            let nx = 0;
            let ny = 1;
            let nz = 0;
            if (d > 1e-4) {
              nx = dx / d;
              ny = dy / d;
              nz = dz / d;
            } else {
              const cax = c.bx - c.ax;
              const cay = c.by - c.ay;
              const caz = c.bz - c.az;
              const cLen = Math.sqrt(cax * cax + cay * cay + caz * caz) || 1;
              const ux = cax / cLen;
              const uy = cay / cLen;
              const uz = caz / cLen;
              const rx = Math.abs(ux) < 0.8 ? 1 : 0;
              const ry = Math.abs(ux) < 0.8 ? 0 : 1;
              nx = -uz * ry;
              ny = uz * rx;
              nz = ux * ry - uy * rx;
              const nL = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
              nx /= nL;
              ny /= nL;
              nz /= nL;
            }
            const push = minDist - d;
            const stepPush = isWoodOrSolid
              ? sub === innerPasses - 1
                ? push
                : Math.min(push, 0.35)
              : Math.min(push, 0.14);
            const wA = lockA ? 0 : 1 - pair.tA;
            const wB = pair.tA;
            const wSumSq = wA * wA + wB * wB;
            if (wSumSq > 1e-6 && stepPush > 1e-5) {
              const maxScale = 1.05;
              const sA = Math.min(maxScale, wA / wSumSq);
              const sB = Math.min(maxScale, wB / wSumSq);
              curAx += nx * stepPush * sA;
              curAy += ny * stepPush * sA;
              curAz += nz * stepPush * sA;
              curBx += nx * stepPush * sB;
              curBy += ny * stepPush * sB;
              curBz += nz * stepPush * sB;
              accNx += nx;
              accNy += ny;
              accNz += nz;
              collided = true;
              if (!isWoodOrSolid) softContact = true;
            }
          }
        }
      }
    }

    // 3. Segment vs Power wires (gentle thin-cylinder deflection so cords/ribbons glide around wires)
    if (qWires.length > 0) {
      const pair = this._cpSegScratchA;
      for (let i = 0; i < qWires.length; i++) {
        const w = qWires[i];
        const minDist = w.radius + radius;
        if (
          sMaxY < (w.ay < w.by ? w.ay : w.by) - w.radius ||
          sMinY > (w.ay > w.by ? w.ay : w.by) + w.radius ||
          sMaxX < (w.ax < w.bx ? w.ax : w.bx) - w.radius ||
          sMinX > (w.ax > w.bx ? w.ax : w.bx) + w.radius ||
          sMaxZ < (w.az < w.bz ? w.az : w.bz) - w.radius ||
          sMinZ > (w.az > w.bz ? w.az : w.bz) + w.radius
        ) {
          continue;
        }
        closestSegmentPairInto(
          curAx,
          curAy,
          curAz,
          curBx,
          curBy,
          curBz,
          w.ax,
          w.ay,
          w.az,
          w.bx,
          w.by,
          w.bz,
          pair,
        );
        if (pair.distSq >= minDist * minDist) continue;
        const dx = pair.ptAx - pair.ptBx;
        const dy = pair.ptAy - pair.ptBy;
        const dz = pair.ptAz - pair.ptBz;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        let nx = 0;
        let ny = 1;
        let nz = 0;
        if (d > 1e-4) {
          nx = dx / d;
          ny = dy / d;
          nz = dz / d;
        }
        const push = minDist - d;
        const wA = lockA ? 0 : 1 - pair.tA;
        const wB = pair.tA;
        const wSumSq = wA * wA + wB * wB;
        if (wSumSq > 1e-6 && push > 1e-5) {
          const maxScale = 1.05;
          const sA = Math.min(maxScale, wA / wSumSq);
          const sB = Math.min(maxScale, wB / wSumSq);
          curAx += nx * push * sA;
          curAy += ny * push * sA;
          curAz += nz * push * sA;
          curBx += nx * push * sB;
          curBy += ny * push * sB;
          curBz += nz * push * sB;
          accNx += nx;
          accNy += ny;
          accNz += nz;
          collided = true;
        }
      }
    }

    const nLen = Math.sqrt(accNx * accNx + accNy * accNy + accNz * accNz);
    res.collided = collided;
    res.ax = curAx;
    res.ay = curAy;
    res.az = curAz;
    res.bx = curBx;
    res.by = curBy;
    res.bz = curBz;
    res.nx = nLen > 1e-5 ? accNx / nLen : 0;
    res.ny = nLen > 1e-5 ? accNy / nLen : 1;
    res.nz = nLen > 1e-5 ? accNz / nLen : 0;
    res.softContact = softContact;
    return res;
  }

  private _lineInitPos = new Float32Array(0);
  private _lineSlideResult = {
    collided: false,
    contactKind: null as ObstacleSnagKind | null,
  };

  /**
   * Zero-allocation continuous polyline collision and surface/edge sliding against all map
   * structures (houses, roofs, walls, balconies, antennas, water tanks, poles, wires, shops, tents).
   * Pushes nodes cleanly onto exterior contours with velocity-preserving tangential slide.
   */
  public resolvePolylineObstacleSliding(
    positions: Float32Array,
    prevPositions: Float32Array | null,
    startNode: number,
    endNodeExclusive: number,
    radius = 0.05,
    options?: {
      pinStart?: boolean;
      pinEnd?: boolean;
      includeWires?: boolean;
      includeLowWalls?: boolean;
      tangentialFriction?: number;
      groundYs?: Float32Array | null;
      groundMinOffset?: number;
    },
  ): { collided: boolean; contactKind: ObstacleSnagKind | null } {
    const out = this._lineSlideResult;
    out.collided = false;
    out.contactKind = null;

    const maxNodes = Math.floor(positions.length / 3);
    const startIdx = Math.max(0, startNode);
    const endIdx = Math.min(maxNodes, endNodeExclusive);
    const count = endIdx - startIdx;
    if (count < 2) return out;

    const topCutoff = this.maxObstacleY + radius + 0.55;
    let anyLow = false;
    for (let i = startIdx; i < endIdx; i++) {
      if (positions[i * 3 + 1] <= topCutoff) {
        anyLow = true;
        break;
      }
    }
    if (!anyLow) return out;

    const pinStart = options?.pinStart ?? false;
    const pinEnd = options?.pinEnd ?? false;
    const includeWires = options?.includeWires ?? true;
    const includeLowWalls = options?.includeLowWalls ?? true;
    const friction = clamp(options?.tangentialFriction ?? 0.025, 0, 0.5);
    const groundYs = options?.groundYs ?? null;
    const groundMinOffset = options?.groundMinOffset ?? 0.045;

    if (prevPositions) {
      const needed = endIdx * 3;
      if (this._lineInitPos.length < needed) {
        this._lineInitPos = new Float32Array(Math.max(needed, 256 * 3));
      }
      this._lineInitPos.set(positions.subarray(startIdx * 3, endIdx * 3), startIdx * 3);
    }

    const qWires = this._qWires;
    const qCaps = this._qCaps;
    const qSpheres = this._qSpheres;
    const qBoxes = this._qBoxes;
    const qHouses = this._qHouses;
    const pair = this._cpSegScratchA;
    const surf = this._surfScratch;

    let collided = false;
    let contactKind: ObstacleSnagKind | null = null;
    let lastGx0 = 0x7fffffff;
    let lastGx1 = 0x7fffffff;
    let lastGz0 = 0x7fffffff;
    let lastGz1 = 0x7fffffff;

    const qPad = 1.6;

    for (let s = startIdx; s < endIdx - 1; s++) {
      const iA = s * 3;
      const iB = (s + 1) * 3;
      const ax = positions[iA];
      const ay = positions[iA + 1];
      const az = positions[iA + 2];
      const bx = positions[iB];
      const by = positions[iB + 1];
      const bz = positions[iB + 2];

      const minY = (ay < by ? ay : by) - radius - 0.35;
      if (minY > topCutoff) continue;

      const minX = (ax < bx ? ax : bx) - qPad;
      const maxX = (ax > bx ? ax : bx) + qPad;
      const minZ = (az < bz ? az : bz) - qPad;
      const maxZ = (az > bz ? az : bz) + qPad;

      const gx0 = Math.floor(minX / this.cellSize);
      const gx1 = Math.floor(maxX / this.cellSize);
      const gz0 = Math.floor(minZ / this.cellSize);
      const gz1 = Math.floor(maxZ / this.cellSize);

      if (gx0 !== lastGx0 || gx1 !== lastGx1 || gz0 !== lastGz0 || gz1 !== lastGz1) {
        this.queryNearbyBucketUnion(
          minX,
          maxX,
          minZ,
          maxZ,
          qWires,
          qCaps,
          qSpheres,
          qBoxes,
          qHouses,
          -Infinity,
          includeWires,
        );
        lastGx0 = gx0;
        lastGx1 = gx1;
        lastGz0 = gz0;
        lastGz1 = gz1;
      }

      if (
        qHouses.length === 0 &&
        qBoxes.length === 0 &&
        qCaps.length === 0 &&
        qSpheres.length === 0 &&
        (!includeWires || qWires.length === 0)
      ) {
        continue;
      }

      const lockA = pinStart && s === startIdx;
      const lockB = pinEnd && s + 1 === endIdx - 1;
      if (lockA && lockB) continue;

      let curAx = ax;
      let curAy = ay;
      let curAz = az;
      let curBx = bx;
      let curBy = by;
      let curBz = bz;
      let segChanged = false;

      const applyDeltaAtT = (
        t: number,
        dx: number,
        dy: number,
        dz: number,
        kind: ObstacleSnagKind,
      ): void => {
        const wA = lockA ? 0 : 1 - t;
        const wB = lockB ? 0 : t;
        const wSumSq = wA * wA + wB * wB;
        if (wSumSq <= 1e-6) return;
        const maxScale = 1.25;
        const sA = Math.min(maxScale, wA / wSumSq);
        const sB = Math.min(maxScale, wB / wSumSq);
        curAx += dx * sA;
        curAy += dy * sA;
        curAz += dz * sA;
        curBx += dx * sB;
        curBy += dy * sB;
        curBz += dz * sB;
        segChanged = true;
        collided = true;
        if (!contactKind) contactKind = kind;
      };

      // 1. Solid & wooden capsules (poles, crossarms, antennas, water tower legs, tree trunks/branches)
      if (qCaps.length > 0) {
        const sMinX = Math.min(curAx, curBx) - radius;
        const sMaxX = Math.max(curAx, curBx) + radius;
        const sMinY = Math.min(curAy, curBy) - radius;
        const sMaxY = Math.max(curAy, curBy) + radius;
        const sMinZ = Math.min(curAz, curBz) - radius;
        const sMaxZ = Math.max(curAz, curBz) + radius;

        for (let i = 0; i < qCaps.length; i++) {
          const c = qCaps[i];
          if (!c.solid && c.kind !== 'tree_branch' && c.kind !== 'palm') continue;
          const cR = c.radius;
          if (
            sMaxY < (c.ay < c.by ? c.ay : c.by) - cR ||
            sMinY > (c.ay > c.by ? c.ay : c.by) + cR ||
            sMaxX < (c.ax < c.bx ? c.ax : c.bx) - cR ||
            sMinX > (c.ax > c.bx ? c.ax : c.bx) + cR ||
            sMaxZ < (c.az < c.bz ? c.az : c.bz) - cR ||
            sMinZ > (c.az > c.bz ? c.az : c.bz) + cR
          ) {
            continue;
          }
          closestSegmentPairInto(
            curAx,
            curAy,
            curAz,
            curBx,
            curBy,
            curBz,
            c.ax,
            c.ay,
            c.az,
            c.bx,
            c.by,
            c.bz,
            pair,
          );
          const minDist = cR + radius;
          if (pair.distSq >= minDist * minDist) continue;
          const dx = pair.ptAx - pair.ptBx;
          const dy = pair.ptAy - pair.ptBy;
          const dz = pair.ptAz - pair.ptBz;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          let nx = 0;
          let ny = 1;
          let nz = 0;
          if (d > 1e-4) {
            nx = dx / d;
            ny = dy / d;
            nz = dz / d;
          } else {
            const cax = c.bx - c.ax;
            const cay = c.by - c.ay;
            const caz = c.bz - c.az;
            const rx = Math.abs(cax) < 0.8 ? 1 : 0;
            const ry = Math.abs(cax) < 0.8 ? 0 : 1;
            nx = -caz * ry;
            ny = caz * rx;
            nz = cax * ry - cay * rx;
            const nL = Math.hypot(nx, ny, nz) || 1;
            nx /= nL;
            ny /= nL;
            nz /= nL;
          }
          const push = c.solid || c.kind === 'tree_branch' ? minDist - d : Math.min(minDist - d, 0.1);
          applyDeltaAtT(pair.tA, nx * push, ny * push, nz * push, c.kind);
        }
      }

      // 2. Overhead power / banner wires (smooth cylindrical glide)
      if (includeWires && qWires.length > 0) {
        const sMinX = Math.min(curAx, curBx) - radius;
        const sMaxX = Math.max(curAx, curBx) + radius;
        const sMinY = Math.min(curAy, curBy) - radius;
        const sMaxY = Math.max(curAy, curBy) + radius;
        const sMinZ = Math.min(curAz, curBz) - radius;
        const sMaxZ = Math.max(curAz, curBz) + radius;

        for (let i = 0; i < qWires.length; i++) {
          const w = qWires[i];
          const minDist = w.radius + radius;
          if (
            sMaxY < (w.ay < w.by ? w.ay : w.by) - minDist ||
            sMinY > (w.ay > w.by ? w.ay : w.by) + minDist ||
            sMaxX < (w.ax < w.bx ? w.ax : w.bx) - minDist ||
            sMinX > (w.ax > w.bx ? w.ax : w.bx) + minDist ||
            sMaxZ < (w.az < w.bz ? w.az : w.bz) - minDist ||
            sMinZ > (w.az > w.bz ? w.az : w.bz) + minDist
          ) {
            continue;
          }
          closestSegmentPairInto(
            curAx,
            curAy,
            curAz,
            curBx,
            curBy,
            curBz,
            w.ax,
            w.ay,
            w.az,
            w.bx,
            w.by,
            w.bz,
            pair,
          );
          if (pair.distSq >= minDist * minDist) continue;
          const dx = pair.ptAx - pair.ptBx;
          const dy = pair.ptAy - pair.ptBy;
          const dz = pair.ptAz - pair.ptBz;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          let nx = 0;
          let ny = 1;
          let nz = 0;
          if (d > 1e-4) {
            nx = dx / d;
            ny = dy / d;
            nz = dz / d;
          }
          const push = minDist - d;
          applyDeltaAtT(pair.tA, nx * push, ny * push, nz * push, 'power_wire');
        }
      }

      // 3. Solid spheres (parabolic dishes)
      if (qSpheres.length > 0) {
        const ptScratch = this._cpPtScratch;
        for (let i = 0; i < qSpheres.length; i++) {
          const sph = qSpheres[i];
          if (!sph.solid) continue;
          closestPointOnSegmentInto(
            sph.x,
            sph.y,
            sph.z,
            curAx,
            curAy,
            curAz,
            curBx,
            curBy,
            curBz,
            ptScratch,
          );
          const minD = sph.radius + radius;
          if (ptScratch.distSq >= minD * minD) continue;
          const dx = ptScratch.x - sph.x;
          const dy = ptScratch.y - sph.y;
          const dz = ptScratch.z - sph.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const nx = d > 1e-4 ? dx / d : 0;
          const ny = d > 1e-4 ? dy / d : 1;
          const nz = d > 1e-4 ? dz / d : 0;
          const push = minD - d;
          applyDeltaAtT(ptScratch.t, nx * push, ny * push, nz * push, sph.kind);
        }
      }

      // 4. Houses (walls, colonial/brasilit/laje/platibanda roofs, balconies, awnings, water tanks) & solid boxes (muros, shops, tents)
      if (qHouses.length > 0 || qBoxes.length > 0) {
        const segLen = Math.hypot(curBx - curAx, curBy - curAy, curBz - curAz);
        const steps = segLen > 0.05 ? Math.min(7, Math.max(3, Math.ceil(segLen / 0.35))) : 2;
        const marginSq = radius * radius;
        for (let k = 0; k < steps; k++) {
          const t = steps > 1 ? k / (steps - 1) : 0;
          let qx = curAx + (curBx - curAx) * t;
          let qy = curAy + (curBy - curAy) * t;
          let qz = curAz + (curBz - curAz) * t;

          for (let hIdx = 0; hIdx < qHouses.length; hIdx++) {
            const house = qHouses[hIdx];
            if (
              this.evaluateHouseSurfaceInto(house, qx, qy, qz, radius, includeLowWalls, radius) &&
              surf.hasPush &&
              surf.distSq < marginSq
            ) {
              const pdx = surf.px - qx;
              const pdy = surf.py - qy;
              const pdz = surf.pz - qz;
              applyDeltaAtT(t, pdx, pdy, pdz, surf.kind);
              qx = curAx + (curBx - curAx) * t;
              qy = curAy + (curBy - curAy) * t;
              qz = curAz + (curBz - curAz) * t;
            }
          }

          for (let bIdx = 0; bIdx < qBoxes.length; bIdx++) {
            const box = qBoxes[bIdx];
            if (!box.solid) continue;
            if (
              this.evaluateOrientedBoxInto(box, qx, qy, qz, radius, radius) &&
              surf.hasPush &&
              surf.distSq < marginSq
            ) {
              const pdx = surf.px - qx;
              const pdy = surf.py - qy;
              const pdz = surf.pz - qz;
              applyDeltaAtT(t, pdx, pdy, pdz, surf.kind);
              qx = curAx + (curBx - curAx) * t;
              qy = curAy + (curBy - curAy) * t;
              qz = curAz + (curBz - curAz) * t;
            }
          }
        }
      }

      if (segChanged) {
        if (!lockA) {
          if (groundYs) {
            const minGroundY = groundYs[s] + groundMinOffset;
            if (curAy < minGroundY) curAy = minGroundY;
          }
          positions[iA] = curAx;
          positions[iA + 1] = curAy;
          positions[iA + 2] = curAz;
        }
        if (!lockB) {
          if (groundYs) {
            const minGroundY = groundYs[s + 1] + groundMinOffset;
            if (curBy < minGroundY) curBy = minGroundY;
          }
          positions[iB] = curBx;
          positions[iB + 1] = curBy;
          positions[iB + 2] = curBz;
        }
      }
    }

    // Apply tangential velocity preservation to prevPositions so nodes glide along surfaces/corners instead of sticking or bouncing
    if (prevPositions && collided) {
      const initPos = this._lineInitPos;
      for (let i = startIdx; i < endIdx; i++) {
        if ((pinStart && i === startIdx) || (pinEnd && i === endIdx - 1)) continue;
        const idx = i * 3;
        const dispX = positions[idx] - initPos[idx];
        const dispY = positions[idx + 1] - initPos[idx + 1];
        const dispZ = positions[idx + 2] - initPos[idx + 2];
        const dispLenSq = dispX * dispX + dispY * dispY + dispZ * dispZ;
        if (dispLenSq <= 1e-8) continue;

        const invD = 1 / Math.sqrt(dispLenSq);
        const nx = dispX * invD;
        const ny = dispY * invD;
        const nz = dispZ * invD;

        const vx = initPos[idx] - prevPositions[idx];
        const vy = initPos[idx + 1] - prevPositions[idx + 1];
        const vz = initPos[idx + 2] - prevPositions[idx + 2];
        const vn = vx * nx + vy * ny + vz * nz;

        const tanX = vx - nx * vn;
        const tanY = vy - ny * vn;
        const tanZ = vz - nz * vn;
        const slip = vn < 0 ? 1 - friction : 1 - friction * 0.5;
        const keepVn = vn < 0 ? 0 : vn;

        prevPositions[idx] = positions[idx] - (tanX * slip + nx * keepVn);
        prevPositions[idx + 1] = positions[idx + 1] - (tanY * slip + ny * keepVn);
        prevPositions[idx + 2] = positions[idx + 2] - (tanZ * slip + nz * keepVn);
      }
    }

    out.collided = collided;
    out.contactKind = contactKind;
    return out;
  }

  /**
   * Checks whether the physical line of action / reach `[ax,ay,az] -> [bx,by,bz]` is blocked by a solid
   * wall, building roof, concrete pole, or solid tree trunk (ignoring porous leaves and thin wires).
   */
  public evaluateSolidSegmentBlock(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    probeRadius = 0.14,
  ): ObstacleSegmentHit | null {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.25) return null;

    this.queryNearbyBucketUnion(
      Math.min(ax, bx) - 1.5,
      Math.max(ax, bx) + 1.5,
      Math.min(az, bz) - 1.5,
      Math.max(az, bz) + 1.5,
      this._qWires,
      this._qCaps,
      this._qSpheres,
      this._qBoxes,
      this._qHouses,
    );

    const steps = Math.max(4, Math.min(36, Math.ceil(len / 0.75)));
    // Ignore tiny endpoints very close to start/target so touching a target ON a roof/pole isn't marked blocked
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (t * len < 0.35 || (1 - t) * len < 0.55) continue;
      const px = ax + dx * t;
      const py = ay + dy * t;
      const pz = az + dz * t;

      for (let i = 0; i < this._qHouses.length; i++) {
        const hHit = this.evaluateHouseSurfaceAtPoint(this._qHouses[i], px, py, pz, probeRadius);
        if (hHit && hHit.solidPushOut) {
          return {
            obstacleId: this._qHouses[i].id,
            kind: hHit.kind,
            partLabel: hHit.partLabel,
            t,
            point: hHit.contactPoint,
            normal: hHit.normal,
          };
        }
      }

      for (let i = 0; i < this._qBoxes.length; i++) {
        const box = this._qBoxes[i];
        if (!box.solid) continue;
        const bHit = this.evaluateOrientedBoxAtPoint(box, px, py, pz, probeRadius);
        if (bHit && bHit.solidPushOut) {
          return {
            obstacleId: box.id,
            kind: box.kind,
            partLabel: box.partLabel,
            t,
            point: bHit.contactPoint,
            normal: bHit.normal,
          };
        }
      }

      for (let i = 0; i < this._qCaps.length; i++) {
        const c = this._qCaps[i];
        if (!c.solid) continue;
        const cp = closestPointOnSegment(px, py, pz, c.ax, c.ay, c.az, c.bx, c.by, c.bz);
        const r = c.radius + probeRadius;
        if (cp.distSq < r * r) {
          const dist = Math.sqrt(cp.distSq);
          const inv = dist > 1e-4 ? 1 / dist : 1;
          return {
            obstacleId: c.id,
            kind: c.kind,
            partLabel: c.partLabel,
            t,
            point: { x: cp.x, y: cp.y, z: cp.z },
            normal: {
              x: dist > 1e-4 ? (px - cp.x) * inv : 0,
              y: dist > 1e-4 ? (py - cp.y) * inv : 1,
              z: dist > 1e-4 ? (pz - cp.z) * inv : 0,
            },
          };
        }
      }
    }

    return null;
  }

  /**
   * Fast lookahead obstacle risk query for autonomous bot flight (trees, wires, poles, buildings).
   * Writes into `out` when provided to avoid per-frame allocations.
   */
  public queryBotFlightObstacleRisk(
    handX: number,
    handY: number,
    handZ: number,
    kiteX: number,
    kiteY: number,
    kiteZ: number,
    vx: number,
    vy: number,
    vz: number,
    kiteScale = 2.2,
    out?: BotObstacleRiskResult,
  ): BotObstacleRiskResult {
    const res: BotObstacleRiskResult = out ?? {
      hasRisk: false,
      riskLevel: 0,
      kind: null,
      avoidX: 0,
      avoidY: 1,
      avoidZ: 0,
      linePathRisk: 0,
      nearestDist: Infinity,
    };
    res.hasRisk = false;
    res.riskLevel = 0;
    res.kind = null;
    res.avoidX = 0;
    res.avoidY = 0;
    res.avoidZ = 0;
    res.linePathRisk = 0;
    res.nearestDist = Infinity;

    const kiteRadius = Math.max(1.2, kiteScale * 0.72);
    const lookSec = 1.4;
    const predDx = Math.max(-16, Math.min(16, vx * lookSec));
    const predDy = Math.max(-10, Math.min(10, vy * lookSec));
    const predDz = Math.max(-16, Math.min(16, vz * lookSec));
    const endX = kiteX + predDx;
    const endY = kiteY + predDy;
    const endZ = kiteZ + predDz;

    const safePad = kiteRadius + 6.5;
    const minX = Math.min(kiteX, endX) - safePad;
    const maxX = Math.max(kiteX, endX) + safePad;
    const minZ = Math.min(kiteZ, endZ) - safePad;
    const maxZ = Math.max(kiteZ, endZ) + safePad;

    this.queryNearbyBucketUnion(
      minX,
      maxX,
      minZ,
      maxZ,
      this._qWires,
      this._qCaps,
      this._qSpheres,
      this._qBoxes,
      this._qHouses,
    );

    const consider = (
      kind: ObstacleSnagKind,
      dist: number,
      warnDist: number,
      nx: number,
      ny: number,
      nz: number,
      isLinePath = false,
    ) => {
      if (dist >= warnDist) return;
      const urgency = Math.max(0, Math.min(1, 1 - dist / Math.max(0.5, warnDist)));
      if (isLinePath) {
        if (urgency > res.linePathRisk) res.linePathRisk = urgency;
        if (urgency * 0.85 > res.riskLevel) {
          res.riskLevel = urgency * 0.85;
          res.kind = kind;
          res.hasRisk = true;
          res.nearestDist = Math.min(res.nearestDist, dist);
        }
        res.avoidX += nx * urgency * 0.5;
        res.avoidY += Math.max(0.35, ny) * urgency * 0.9;
        res.avoidZ += nz * urgency * 0.5;
        return;
      }
      if (urgency > res.riskLevel) {
        res.riskLevel = urgency;
        res.kind = kind;
        res.hasRisk = true;
      }
      if (dist < res.nearestDist) {
        res.nearestDist = dist;
      }
      const w = urgency * urgency + 0.15;
      res.avoidX += nx * w;
      res.avoidY += ny * w;
      res.avoidZ += nz * w;
    };

    const warnWire = kiteRadius + 6.0;
    const warnTree = kiteRadius + 5.8;
    const warnPole = kiteRadius + 4.8;
    const warnBuild = kiteRadius + 6.4;

    // Sample current + two forward kite positions along velocity
    const midX = kiteX + predDx * 0.5;
    const midY = kiteY + predDy * 0.5;
    const midZ = kiteZ + predDz * 0.5;
    const pCount = Math.hypot(predDx, predDy, predDz) > 1.2 ? 3 : 1;

    for (let s = 0; s < pCount; s++) {
      const px = s === 0 ? kiteX : s === 1 ? midX : endX;
      const py = s === 0 ? kiteY : s === 1 ? midY : endY;
      const pz = s === 0 ? kiteZ : s === 1 ? midZ : endZ;
      const lookWeight = s === 0 ? 1.0 : s === 1 ? 0.85 : 0.65;

      for (let i = 0; i < this._qWires.length; i++) {
        const w = this._qWires[i];
        const cp = closestPointOnSegment(px, py, pz, w.ax, w.ay, w.az, w.bx, w.by, w.bz);
        const d = Math.sqrt(cp.distSq);
        if (d < warnWire) {
          const inv = d > 1e-3 ? 1 / d : 1;
          consider(
            'power_wire',
            d / lookWeight,
            warnWire,
            d > 1e-3 ? (px - cp.x) * inv : 0,
            Math.max(0.45, d > 1e-3 ? (py - cp.y) * inv : 1),
            d > 1e-3 ? (pz - cp.z) * inv : 0,
          );
        }
      }

      for (let i = 0; i < this._qSpheres.length; i++) {
        const sp = this._qSpheres[i];
        const dx = px - sp.x;
        const dy = py - sp.y;
        const dz = pz - sp.z;
        const rawDist = Math.hypot(dx, dy, dz);
        const surfDist = Math.max(0, rawDist - sp.radius);
        if (surfDist < warnTree) {
          const inv = rawDist > 1e-3 ? 1 / rawDist : 1;
          consider(
            sp.kind,
            surfDist / lookWeight,
            warnTree,
            rawDist > 1e-3 ? dx * inv : 0,
            Math.max(0.28, rawDist > 1e-3 ? dy * inv : 1),
            rawDist > 1e-3 ? dz * inv : 0,
          );
        }
      }

      for (let i = 0; i < this._qCaps.length; i++) {
        const c = this._qCaps[i];
        const cp = closestPointOnSegment(px, py, pz, c.ax, c.ay, c.az, c.bx, c.by, c.bz);
        const rawDist = Math.sqrt(cp.distSq);
        const surfDist = Math.max(0, rawDist - c.radius);
        const wDist = c.kind === 'pole' ? warnPole : warnTree;
        if (surfDist < wDist) {
          const inv = rawDist > 1e-3 ? 1 / rawDist : 1;
          consider(
            c.kind,
            surfDist / lookWeight,
            wDist,
            rawDist > 1e-3 ? (px - cp.x) * inv : 0,
            Math.max(0.22, rawDist > 1e-3 ? (py - cp.y) * inv : 0.7),
            rawDist > 1e-3 ? (pz - cp.z) * inv : 0,
          );
        }
      }

      for (let i = 0; i < this._qBoxes.length; i++) {
        const b = this._qBoxes[i];
        if (!b.solid) continue;
        const dx = px - b.cx;
        const dy = py - b.cy;
        const dz = pz - b.cz;
        const rad = Math.hypot(b.halfW, b.halfH, b.halfD);
        const rawDist = Math.hypot(dx, dy, dz);
        if (rawDist > rad + warnBuild) continue;
        const surfDist = Math.max(
          Math.abs(dx) - b.halfW,
          Math.abs(dy) - b.halfH,
          Math.abs(dz) - b.halfD,
        );
        if (surfDist < warnBuild) {
          const inv = rawDist > 1e-3 ? 1 / rawDist : 1;
          consider(
            b.kind,
            Math.max(0, surfDist) / lookWeight,
            warnBuild,
            rawDist > 1e-3 ? dx * inv : 0,
            Math.max(0.32, rawDist > 1e-3 ? dy * inv : 1),
            rawDist > 1e-3 ? dz * inv : 0,
          );
        }
      }

      for (let i = 0; i < this._qHouses.length; i++) {
        const h = this._qHouses[i];
        const wx = px - h.spec.x;
        const wz = pz - h.spec.z;
        if (
          Math.abs(wx) > h.maxHalfExtentXZ + warnBuild ||
          Math.abs(wz) > h.maxHalfExtentXZ + warnBuild
        ) {
          continue;
        }
        const lx = wx * h.cosY - wz * h.sinY;
        const lz = wx * h.sinY + wz * h.cosY;
        const halfW = h.spec.width * 0.5;
        const halfD = h.spec.depth * 0.5;
        const topDist = py - h.maxTopY;
        const sideDist = Math.max(Math.abs(lx) - halfW, Math.abs(lz) - halfD);
        const baseY = h.spec.baseY ?? 0;
        const surfDist = Math.max(sideDist, topDist, baseY - py);
        if (surfDist < warnBuild) {
          const inv = Math.hypot(wx, wz) || 1;
          consider(
            'roof',
            Math.max(0, surfDist) / lookWeight,
            warnBuild,
            (wx / inv) * 0.65,
            topDist > -1.5 ? 0.92 : 0.45,
            (wz / inv) * 0.65,
          );
        }
      }
    }

    // Also inspect 3 mid-to-upper line chord points so paying out won't drape the line onto wires/trees/roofs
    const chordLen = Math.hypot(kiteX - handX, kiteY - handY, kiteZ - handZ);
    if (chordLen > 12) {
      const sampleTs = [0.5, 0.72, 0.88];
      for (let k = 0; k < sampleTs.length; k++) {
        const t = sampleTs[k];
        const lx = handX + (kiteX - handX) * t;
        const ly = handY + (kiteY - handY) * t;
        const lz = handZ + (kiteZ - handZ) * t;
        for (let i = 0; i < this._qWires.length; i++) {
          const w = this._qWires[i];
          const cp = closestPointOnSegment(lx, ly, lz, w.ax, w.ay, w.az, w.bx, w.by, w.bz);
          const d = Math.sqrt(cp.distSq);
          if (d < 4.5 && ly < cp.y + 3.0) {
            consider('power_wire', d, 4.5, 0, 1, 0, true);
          }
        }
        for (let i = 0; i < this._qSpheres.length; i++) {
          const sp = this._qSpheres[i];
          const d = Math.max(0, Math.hypot(lx - sp.x, ly - sp.y, lz - sp.z) - sp.radius);
          if (d < 3.6 && ly < sp.y + sp.radius + 1.5) {
            consider(sp.kind, d, 3.6, (lx - sp.x) * 0.2, 0.95, (lz - sp.z) * 0.2, true);
          }
        }
      }
    }

    if (res.hasRisk) {
      const alen = Math.hypot(res.avoidX, res.avoidY, res.avoidZ) || 1;
      res.avoidX /= alen;
      res.avoidY /= alen;
      res.avoidZ /= alen;
    } else {
      res.avoidX = 0;
      res.avoidY = 1;
      res.avoidZ = 0;
    }
    return res;
  }
}

/**
 * Helper to compute the 5 real physical frame vertices (center + top/bottom/left/right wing tips)
 * of a kite given world position, Euler YXZ rotation, and scale.
 */
export function computeKiteFrameSamplePoints(
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  roll: number,
  kiteScale = 2.2,
): Vec3Like[] {
  const s = kiteScale / 2.2;
  const c1 = Math.cos(pitch);
  const s1 = Math.sin(pitch);
  const c2 = Math.cos(yaw);
  const s2 = Math.sin(yaw);
  const c3 = Math.cos(roll);
  const s3 = Math.sin(roll);

  const m00 = c2 * c3 + s2 * s1 * s3;
  const m01 = -c2 * s3 + s2 * s1 * c3;
  const m10 = c1 * s3;
  const m11 = c1 * c3;
  const m20 = -s2 * c3 + c2 * s1 * s3;
  const m21 = s2 * s3 + c2 * s1 * c3;

  const toWorld = (lx: number, ly: number): Vec3Like => ({
    x: x + m00 * lx + m01 * ly,
    y: y + m10 * lx + m11 * ly,
    z: z + m20 * lx + m21 * ly,
  });

  return [
    { x, y, z },
    toWorld(0, 0.56 * s),     // bico / top tip
    toWorld(0, -0.56 * s),    // rabo / bottom tip
    toWorld(-0.46 * s, 0.1 * s), // left wing tip
    toWorld(0.46 * s, 0.1 * s),  // right wing tip
  ];
}
