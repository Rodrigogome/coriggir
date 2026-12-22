import * as THREE from 'three';
import type { BoxCollider, CylinderCollider, PlayerState, TreeSpec } from './types';
import type { AirborneLineLayout, AirborneLineSpan } from './recoveredLine';
import { CANAVIAL_BOUNDS, getCaneVegetationAt } from './pipaoRabioludoLayout';
import { queryTreesInBounds, type ColliderQueryFn } from './worldLayout';
import type { WorldObstacleSnagIndex } from './obstacleSnag';

const _nearbyTreeSpecsScratch: TreeSpec[] = [];
const _nearbyWireIdxScratch: number[] = [];

interface TreeCapsuleEntry {
  ax: number;
  ayOff: number;
  az: number;
  bx: number;
  byOff: number;
  bz: number;
  r: number;
}

interface CachedTreeCollision {
  x: number;
  z: number;
  baseY: number;
  scale: number;
  rotationY: number;
  kind: TreeSpec['kind'];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  capsules: TreeCapsuleEntry[];
  canopyX: number;
  canopyY: number;
  canopyZ: number;
  canopyRx: number;
  canopyRy: number;
  canopyRz: number;
}

const TREE_LIMB_DEFS: ReadonlyArray<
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

const _treeCollisionCache = new WeakMap<TreeSpec, CachedTreeCollision>();

function getTreeCollisionData(
  tr: TreeSpec,
  groundHeightFn: (x: number, z: number) => number,
): CachedTreeCollision {
  const scale = tr.scale || 1;
  const rotationY = tr.rotationY || 0;
  const cached = _treeCollisionCache.get(tr);
  const baseY = tr.baseY ?? (cached && cached.x === tr.x && cached.z === tr.z ? cached.baseY : groundHeightFn(tr.x, tr.z));
  if (
    cached &&
    cached.x === tr.x &&
    cached.z === tr.z &&
    cached.baseY === baseY &&
    cached.scale === scale &&
    cached.rotationY === rotationY &&
    cached.kind === tr.kind
  ) {
    return cached;
  }

  const capsules: TreeCapsuleEntry[] = [];
  let canopyX = tr.x;
  let canopyY = baseY + 3.48 * scale;
  let canopyZ = tr.z;
  let canopyRx = 2.34 * scale;
  let canopyRy = 1.52 * scale;
  let canopyRz = 2.34 * scale;

  if (tr.kind === 'palm') {
    const sinR = Math.sin(rotationY);
    const cosR = Math.cos(rotationY);
    // Matches curved 6-segment palm trunk in builders.ts (reaches curY ~ 6.24*s, curZ ~ 0.70*s)
    const midOff = 0.14 * scale;
    const midY = 3.15 * scale;
    const tipOff = 0.70 * scale;
    const tipY = 6.18 * scale;
    capsules.push(
      {
        ax: tr.x,
        ayOff: baseY,
        az: tr.z,
        bx: tr.x + sinR * midOff,
        byOff: baseY + midY,
        bz: tr.z + cosR * midOff,
        r: 0.28 * scale,
      },
      {
        ax: tr.x + sinR * midOff,
        ayOff: baseY + midY,
        az: tr.z + cosR * midOff,
        bx: tr.x + sinR * tipOff,
        byOff: baseY + tipY,
        bz: tr.z + cosR * tipOff,
        r: 0.22 * scale,
      },
    );
    canopyX = tr.x + sinR * tipOff;
    canopyY = baseY + 6.08 * scale;
    canopyZ = tr.z + cosR * tipOff;
    canopyRx = 2.40 * scale;
    canopyRy = 1.32 * scale;
    canopyRz = 2.40 * scale;
  } else {
    const cosTreeY = Math.cos(rotationY);
    const sinTreeY = Math.sin(rotationY);
    for (let i = 0; i < TREE_LIMB_DEFS.length; i++) {
      const [px, py, pz, rx, ry, rz, len, r] = TREE_LIMB_DEFS[i];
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
      const laX = (px - ux * half) * scale;
      const laY = (py - uy * half) * scale;
      const laZ = (pz - uz * half) * scale;
      const lbX = (px + ux * half) * scale;
      const lbY = (py + uy * half) * scale;
      const lbZ = (pz + uz * half) * scale;
      capsules.push({
        ax: tr.x + laX * cosTreeY + laZ * sinTreeY,
        ayOff: baseY + laY,
        az: tr.z - laX * sinTreeY + laZ * cosTreeY,
        bx: tr.x + lbX * cosTreeY + lbZ * sinTreeY,
        byOff: baseY + lbY,
        bz: tr.z - lbX * sinTreeY + lbZ * cosTreeY,
        r: r * scale,
      });
    }
  }

  let minX = canopyX - canopyRx;
  let maxX = canopyX + canopyRx;
  let minY = canopyY - canopyRy;
  let maxY = canopyY + canopyRy;
  let minZ = canopyZ - canopyRz;
  let maxZ = canopyZ + canopyRz;
  for (let c = 0; c < capsules.length; c++) {
    const cap = capsules[c];
    minX = Math.min(minX, cap.ax - cap.r, cap.bx - cap.r);
    maxX = Math.max(maxX, cap.ax + cap.r, cap.bx + cap.r);
    minY = Math.min(minY, cap.ayOff - cap.r, cap.byOff - cap.r);
    maxY = Math.max(maxY, cap.ayOff + cap.r, cap.byOff + cap.r);
    minZ = Math.min(minZ, cap.az - cap.r, cap.bz - cap.r);
    maxZ = Math.max(maxZ, cap.az + cap.r, cap.bz + cap.r);
  }

  const built: CachedTreeCollision = {
    x: tr.x,
    z: tr.z,
    baseY,
    scale,
    rotationY,
    kind: tr.kind,
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    capsules,
    canopyX,
    canopyY,
    canopyZ,
    canopyRx,
    canopyRy,
    canopyRz,
  };
  _treeCollisionCache.set(tr, built);
  return built;
}

interface PowerWireSpatialIndex {
  spanCount: number;
  cellSize: number;
  cells: Map<number, number[]>;
  minX: Float32Array;
  maxX: Float32Array;
  minY: Float32Array;
  maxY: Float32Array;
  minZ: Float32Array;
  maxZ: Float32Array;
  globalMinY: number;
  globalMaxY: number;
  seenStamp: Uint32Array;
  stampSeq: number;
}

const _wireSpatialCache = new WeakMap<readonly PowerWireSpan[], PowerWireSpatialIndex>();

function wireCellKey(gx: number, gz: number): number {
  return (gx + 8192) * 16384 + (gz + 8192);
}

function getPowerWireSpatialIndex(wires: readonly PowerWireSpan[]): PowerWireSpatialIndex {
  const cached = _wireSpatialCache.get(wires);
  if (cached && cached.spanCount === wires.length) {
    return cached;
  }
  const n = wires.length;
  const cellSize = 24;
  const cells = new Map<number, number[]>();
  const minXArr = new Float32Array(n);
  const maxXArr = new Float32Array(n);
  const minYArr = new Float32Array(n);
  const maxYArr = new Float32Array(n);
  const minZArr = new Float32Array(n);
  const maxZArr = new Float32Array(n);
  let globalMinY = Infinity;
  let globalMaxY = -Infinity;

  for (let i = 0; i < n; i++) {
    const w = wires[i];
    const x0 = Math.min(w.ax, w.mx, w.bx);
    const x1 = Math.max(w.ax, w.mx, w.bx);
    const y0 = Math.min(w.ay, w.my, w.by);
    const y1 = Math.max(w.ay, w.my, w.by);
    const z0 = Math.min(w.az, w.mz, w.bz);
    const z1 = Math.max(w.az, w.mz, w.bz);
    minXArr[i] = x0;
    maxXArr[i] = x1;
    minYArr[i] = y0;
    maxYArr[i] = y1;
    minZArr[i] = z0;
    maxZArr[i] = z1;
    if (y0 < globalMinY) globalMinY = y0;
    if (y1 > globalMaxY) globalMaxY = y1;

    const gx0 = Math.floor(x0 / cellSize);
    const gx1 = Math.floor(x1 / cellSize);
    const gz0 = Math.floor(z0 / cellSize);
    const gz1 = Math.floor(z1 / cellSize);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = wireCellKey(gx, gz);
        let bucket = cells.get(key);
        if (!bucket) {
          bucket = [];
          cells.set(key, bucket);
        }
        bucket.push(i);
      }
    }
  }

  const built: PowerWireSpatialIndex = {
    spanCount: n,
    cellSize,
    cells,
    minX: minXArr,
    maxX: maxXArr,
    minY: minYArr,
    maxY: maxYArr,
    minZ: minZArr,
    maxZ: maxZArr,
    globalMinY,
    globalMaxY,
    seenStamp: new Uint32Array(n),
    stampSeq: 1,
  };
  _wireSpatialCache.set(wires, built);
  return built;
}

function queryPowerWiresInBounds(
  index: PowerWireSpatialIndex,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  out: number[],
): void {
  out.length = 0;
  if (index.spanCount === 0) return;
  index.stampSeq += 1;
  if (index.stampSeq >= 0xfffffffe) {
    index.seenStamp.fill(0);
    index.stampSeq = 1;
  }
  const stamp = index.stampSeq;
  const cs = index.cellSize;
  const gx0 = Math.floor(minX / cs);
  const gx1 = Math.floor(maxX / cs);
  const gz0 = Math.floor(minZ / cs);
  const gz1 = Math.floor(maxZ / cs);
  const seen = index.seenStamp;
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const bucket = index.cells.get(wireCellKey(gx, gz));
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) {
        const idx = bucket[k];
        if (seen[idx] !== stamp) {
          seen[idx] = stamp;
          out.push(idx);
        }
      }
    }
  }
}

const _segPairA = {
  u: 0,
  v: 0,
  c1x: 0,
  c1y: 0,
  c1z: 0,
  c2x: 0,
  c2y: 0,
  c2z: 0,
  distSq: 0,
};

const _segPairB = {
  u: 0,
  v: 0,
  c1x: 0,
  c1y: 0,
  c1z: 0,
  c2x: 0,
  c2y: 0,
  c2z: 0,
  distSq: 0,
};

function closestSegmentPairInline(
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
  out: typeof _segPairA,
): void {
  const d1x = q1x - p1x;
  const d1y = q1y - p1y;
  const d1z = q1z - p1z;
  const d2x = q2x - p2x;
  const d2y = q2y - p2y;
  const d2z = q2z - p2z;
  const rx = p1x - p2x;
  const ry = p1y - p2y;
  const rz = p1z - p2z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;

  let s = 0;
  let t = 0;
  const EPS = 1e-8;
  if (a <= EPS && e <= EPS) {
    s = 0;
    t = 0;
  } else if (a <= EPS) {
    s = 0;
    t = Math.max(0, Math.min(1, f / e));
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= EPS) {
      t = 0;
      s = Math.max(0, Math.min(1, -c / a));
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      if (denom > 1e-10 || denom < -1e-10) {
        s = Math.max(0, Math.min(1, (b * f - c * e) / denom));
      } else {
        s = 0;
      }
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.max(0, Math.min(1, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.max(0, Math.min(1, (b - c) / a));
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

  out.u = s;
  out.v = t;
  out.c1x = c1x;
  out.c1y = c1y;
  out.c1z = c1z;
  out.c2x = c2x;
  out.c2y = c2y;
  out.c2z = c2z;
  out.distSq = dx * dx + dy * dy + dz * dz;
}

export interface ReelAnchorInfo {
  exitPosition: { x: number; y: number; z: number };
  forwardDir: { x: number; y: number; z: number };
  connectedToKite: boolean;
  isRetracting: boolean;
  isWinding: boolean;
  windingDirection: -1 | 0 | 1; // +1 = recolhendo, -1 = soltando, 0 = parado
  windingSpeed: number; // rad/s ready for future 3D carretilha spool rotation
  windingPhase: number; // accumulated spool angle (rad)
  tension: number; // 0..1
  remainingLength: number;
}

export interface LineCruzoPin {
  paramU: number; // 0..1 along flying span (hand -> kite)
  contactPoint: { x: number; y: number; z: number };
  hookNormal: { x: number; y: number; z: number };
  hookOffset: number; // meters of hook wrap around opposing line
  strength: number; // 0..1 coupling strength
  softBend?: boolean; // true for smooth organic aparo/rabiola curve (no sharp V-kink)
}

export interface LineObstacleContact {
  collided: boolean;
  snagged: boolean;
  snagPoint: { x: number; y: number; z: number } | null;
  contactKind: 'tree_branch' | 'cane_stalk' | 'power_wire' | 'obstacle' | null;
  dragStrength: number; // 0..1
}

export interface KiteLineStepParams {
  reelExit: { x: number; y: number; z: number };
  guidePoints?: Array<{ x: number; y: number; z: number }>; // e.g. [spoolWorld, cupLipWorld] before rightHand reelExit
  kiteAttach: { x: number; y: number; z: number };
  connectedToKite: boolean;
  lineLength: number; // active nominal line length (m)
  tension: number; // 0..1
  desbiqueActive: boolean;
  desbiqueSlack: number; // meters of slack during desbique
  desbiquePulse: number; // 0..1
  isPulling: boolean;
  letOutSlack: number; // extra slack when player pays out line (m)
  reelVelocity: number; // + = reeling in (m/s), - = letting out (m/s)
  windX: number;
  windY: number;
  windZ: number;
  kiteVx: number;
  kiteVy: number;
  kiteVz: number;
  elapsedTime: number;
  dt: number;
  groundHeightFn: (x: number, z: number) => number;
  boxColliders?: BoxCollider[];
  cylinderColliders?: CylinderCollider[];
  trees?: readonly TreeSpec[];
  powerWireSpans?: readonly PowerWireSpan[];
  obstacleIndex?: WorldObstacleSnagIndex | null;
  colliderQuery?: ColliderQueryFn;
  cruzoPin?: LineCruzoPin | null;
  cruzoPins?: readonly LineCruzoPin[] | null;
  slowRetract?: boolean;
  retractSpeedMax?: number;
  cameraPos?: { x: number; y: number; z: number };
  isManivelaEquipped?: boolean;
  isCarretilhaEquipped?: boolean;
  isBot?: boolean;
}

export type LineSimQualityTier = 'muito_baixo' | 'baixa' | 'media' | 'alta' | 'ultra';

let _globalLineSimQuality: LineSimQualityTier = 'alta';

export function setGlobalLineSimQuality(tier: LineSimQualityTier): void {
  _globalLineSimQuality = tier;
}

export function getGlobalLineSimQuality(): LineSimQualityTier {
  return _globalLineSimQuality;
}

const _activeCruzoPinsScratch: LineCruzoPin[] = [];
const _activeCruzoPinNodesScratch: number[] = [];

export interface PowerWireSpan {
  ax: number;
  ay: number;
  az: number;
  mx: number;
  my: number;
  mz: number;
  bx: number;
  by: number;
  bz: number;
}

/**
 * Returns the player's carretilha / reel exit point in world space.
 * Structured so future 3D hands + carretilha models can override or attach directly here.
 */
export function getPlayerReelExitPosition(
  player: Pick<PlayerState, 'x' | 'y' | 'z' | 'yaw'>,
  customWorldOrigin?: { x: number; y: number; z: number } | null,
): { x: number; y: number; z: number } {
  if (customWorldOrigin) {
    return {
      x: customWorldOrigin.x,
      y: customWorldOrigin.y,
      z: customWorldOrigin.z,
    };
  }
  const sinY = Math.sin(player.yaw);
  const cosY = Math.cos(player.yaw);
  return {
    x: player.x - sinY * 0.45 + cosY * 0.28,
    y: player.y + 1.32,
    z: player.z - cosY * 0.45 - sinY * 0.28,
  };
}

/**
 * Computes the kite-local bridle knot position from the kite's top & bottom bridle anchors.
 * Ensures the physical line meets the cabresto cleanly even when frame proportions are customized.
 */
export function computeLocalBridleKnot(
  bridleTop: THREE.Vector3,
  bridleBottom: THREE.Vector3,
  kiteScale: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  out.copy(bridleTop).lerp(bridleBottom, 0.42);
  out.z += 0.21 * kiteScale;
  return out;
}

/**
 * Checks if a world-space point (the kite or bridle) touches an overhead street power wire.
 */
export function checkKitePowerWireContact(
  px: number,
  py: number,
  pz: number,
  wires: readonly PowerWireSpan[],
  hitRadius = 0.52,
): boolean {
  const rSq = hitRadius * hitRadius;
  for (let i = 0; i < wires.length; i++) {
    const w = wires[i];
    // Quick AABB precheck
    const minX = Math.min(w.ax, w.mx, w.bx) - hitRadius;
    const maxX = Math.max(w.ax, w.mx, w.bx) + hitRadius;
    if (px < minX || px > maxX) continue;
    const minZ = Math.min(w.az, w.mz, w.bz) - hitRadius;
    const maxZ = Math.max(w.az, w.mz, w.bz) + hitRadius;
    if (pz < minZ || pz > maxZ) continue;
    const minY = Math.min(w.ay, w.my, w.by) - hitRadius;
    const maxY = Math.max(w.ay, w.my, w.by) + hitRadius;
    if (py < minY || py > maxY) continue;

    // Sample 2 segments of the catenary wire (A -> M, M -> B)
    if (
      distSqPointToSegment(px, py, pz, w.ax, w.ay, w.az, w.mx, w.my, w.mz) <= rSq ||
      distSqPointToSegment(px, py, pz, w.mx, w.my, w.mz, w.bx, w.by, w.bz) <= rSq
    ) {
      return true;
    }
  }
  return false;
}

function distSqPointToSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-6) {
    const dx = px - ax;
    const dy = py - ay;
    const dz = pz - az;
    return dx * dx + dy * dy + dz * dz;
  }
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq),
  );
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Pure Verlet-based continuous physical kite line simulation.
 * Handles variable tension, catenary curvature, desbique slack, wind oscillation,
 * obstacle/ground clearance, and progressive retraction when the kite is lost.
 */
export class KiteLineSimulation {
  public readonly nodeCount: number;
  public readonly positions: Float32Array;
  public readonly preStepPositions: Float32Array;
  private readonly prevPositions: Float32Array;
  private readonly lastResolvedPositions: Float32Array;
  private readonly nodeSnaggedMask: Float32Array;
  public lastHandNode = 0;

  public initialized = false;
  public connectedToKite = true;
  public currentArcLength = 15.5;
  public effectiveSag = 0.25;
  public stretchRatio = 1.0;

  // Lost-kite progressive retraction state
  public isRetracting = false;
  public retractCompleted = false;
  public retractInitialLength = 0;
  public retractRemainingLength = 0;
  public retractProgress = 0; // 0 = just detached, 1 = fully reeled in
  private retractElapsed = 0;
  public visible = true;
  public opacity = 0.96;

  // Carretilha / spool integration telemetry
  public windingSpeed = 0;
  public windingPhase = 0;
  public windingDirection: -1 | 0 | 1 = 0;
  private lastDirectDist = 0;
  private lastStepDt = 1 / 60;

  // Obstacle & tree-branch collision/snag feedback
  public obstacleContact: LineObstacleContact = {
    collided: false,
    snagged: false,
    snagPoint: null,
    contactKind: null,
    dragStrength: 0,
  };
  private _nodeGroundYScratch = new Float32Array(64);
  private _nodeGroundXCache = new Float32Array(64);
  private _nodeGroundZCache = new Float32Array(64);
  private _nodeGroundValid = new Uint8Array(64);
  private lastGroundFn: ((x: number, z: number) => number) | null = null;
  private lastHasLowNodes = true;
  private readonly _effectiveHandScratch = { x: 0, y: 0, z: 0 };
  private readonly _snagPointScratch = { x: 0, y: 0, z: 0 };

  constructor(nodeCount = 29) {
    this.nodeCount = Math.max(6, nodeCount);
    this.positions = new Float32Array(this.nodeCount * 3);
    this.preStepPositions = new Float32Array(this.nodeCount * 3);
    this.prevPositions = new Float32Array(this.nodeCount * 3);
    this.lastResolvedPositions = new Float32Array(this.nodeCount * 3);
    this.nodeSnaggedMask = new Float32Array(this.nodeCount);
    if (this.nodeCount > this._nodeGroundYScratch.length) {
      this._nodeGroundYScratch = new Float32Array(this.nodeCount);
      this._nodeGroundXCache = new Float32Array(this.nodeCount);
      this._nodeGroundZCache = new Float32Array(this.nodeCount);
      this._nodeGroundValid = new Uint8Array(this.nodeCount);
    }
  }

  public resetConnected(
    reelExit: { x: number; y: number; z: number },
    kiteAttach: { x: number; y: number; z: number },
    initialSag = 0.24,
    guidePoints: Array<{ x: number; y: number; z: number }> = [],
  ): void {
    this._nodeGroundValid.fill(0);
    this.connectedToKite = true;
    this.isRetracting = false;
    this.retractCompleted = false;
    this.retractProgress = 0;
    this.retractInitialLength = 0;
    this.retractRemainingLength = 0;
    this.visible = true;
    this.opacity = 0.96;
    this.windingSpeed = 0;
    this.windingDirection = 0;
    this.obstacleContact.collided = false;
    this.obstacleContact.snagged = false;
    this.obstacleContact.snagPoint = null;
    this.obstacleContact.contactKind = null;
    this.obstacleContact.dragStrength = 0;

    const leadCount = Math.min(guidePoints.length, this.nodeCount - 4);
    for (let g = 0; g < leadCount; g++) {
      const gp = guidePoints[g];
      const idx = g * 3;
      this.positions[idx] = gp.x;
      this.positions[idx + 1] = gp.y;
      this.positions[idx + 2] = gp.z;
      this.prevPositions[idx] = gp.x;
      this.prevPositions[idx + 1] = gp.y;
      this.prevPositions[idx + 2] = gp.z;
    }

    const dx = kiteAttach.x - reelExit.x;
    const dy = kiteAttach.y - reelExit.y;
    const dz = kiteAttach.z - reelExit.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    this.lastDirectDist = dist;
    this.lastStepDt = 1 / 60;
    this.currentArcLength = dist + initialSag * 0.5;
    this.effectiveSag = initialSag;

    const freeCount = this.nodeCount - leadCount;
    for (let i = 0; i < freeCount; i++) {
      const u = i / (freeCount - 1);
      const drop = 4 * u * (1 - u) * initialSag;
      const x = reelExit.x + dx * u;
      const y = reelExit.y + dy * u - drop;
      const z = reelExit.z + dz * u;
      const idx = (leadCount + i) * 3;
      this.positions[idx] = x;
      this.positions[idx + 1] = y;
      this.positions[idx + 2] = z;
      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;
    }
    this.nodeSnaggedMask.fill(0);
    this.lastHandNode = leadCount;
    this.preStepPositions.set(this.positions);
    this.lastResolvedPositions.set(this.positions);
    this.initialized = true;
  }

  /**
   * Seamlessly initializes the connected player line directly along an existing
   * CutTrailingLineSim (node 0 = kite bridle knot -> node N-1 = severed tip)
   * without snapping or jumping on grab.
   */
  public resetFromTrailingLine(
    reelExit: { x: number; y: number; z: number },
    kiteAttach: { x: number; y: number; z: number },
    trailingPos: Float32Array,
    trailingNodeCount: number,
    guidePoints: Array<{ x: number; y: number; z: number }> = [],
  ): void {
    this.connectedToKite = true;
    this.isRetracting = false;
    this.retractCompleted = false;
    this.retractProgress = 0;
    this.retractInitialLength = 0;
    this.retractRemainingLength = 0;
    this.visible = true;
    this.opacity = 0.96;
    this.windingSpeed = 0;
    this.windingDirection = 0;

    const leadCount = Math.min(guidePoints.length, this.nodeCount - 4);
    for (let g = 0; g < leadCount; g++) {
      const gp = guidePoints[g];
      const idx = g * 3;
      this.positions[idx] = gp.x;
      this.positions[idx + 1] = gp.y;
      this.positions[idx + 2] = gp.z;
      this.prevPositions[idx] = gp.x;
      this.prevPositions[idx + 1] = gp.y;
      this.prevPositions[idx + 2] = gp.z;
    }

    const dx = kiteAttach.x - reelExit.x;
    const dy = kiteAttach.y - reelExit.y;
    const dz = kiteAttach.z - reelExit.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    this.lastDirectDist = dist;
    this.currentArcLength = dist + 0.12;
    this.effectiveSag = 0.12;

    const freeCount = this.nodeCount - leadCount;
    const tSpan = Math.max(1, trailingNodeCount - 1);
    for (let i = 0; i < freeCount; i++) {
      const u = i / (freeCount - 1); // 0 = hand reelExit, 1 = kite bridle knot
      // trailingPos runs 0 (kite) -> tSpan (tip), so map (1 - u) * tSpan
      const fIdx = (1 - u) * tSpan;
      const i0 = Math.max(0, Math.min(trailingNodeCount - 2, Math.floor(fIdx)));
      const i1 = Math.min(trailingNodeCount - 1, i0 + 1);
      const alpha = Math.max(0, Math.min(1, fIdx - i0));
      const p0 = i0 * 3;
      const p1 = i1 * 3;
      const sx = trailingPos[p0] + (trailingPos[p1] - trailingPos[p0]) * alpha;
      const sy = trailingPos[p0 + 1] + (trailingPos[p1 + 1] - trailingPos[p0 + 1]) * alpha;
      const sz = trailingPos[p0 + 2] + (trailingPos[p1 + 2] - trailingPos[p0 + 2]) * alpha;

      // Smoothly anchor hand end (u < 0.28) to reelExit while preserving mid-air curve
      const handBlend = u < 0.28 ? 1 - u / 0.28 : 0;
      const x = i === 0 ? reelExit.x : i === freeCount - 1 ? kiteAttach.x : sx + (reelExit.x - sx) * handBlend;
      const y = i === 0 ? reelExit.y : i === freeCount - 1 ? kiteAttach.y : sy + (reelExit.y - sy) * handBlend;
      const z = i === 0 ? reelExit.z : i === freeCount - 1 ? kiteAttach.z : sz + (reelExit.z - sz) * handBlend;
      const idx = (leadCount + i) * 3;
      this.positions[idx] = x;
      this.positions[idx + 1] = y;
      this.positions[idx + 2] = z;
      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;
    }
    this.nodeSnaggedMask.fill(0);
    this.lastHandNode = leadCount;
    this.preStepPositions.set(this.positions);
    this.lastResolvedPositions.set(this.positions);
    this.initialized = true;
  }

  /**
   * Begins progressive retraction of the remaining line when the kite is lost/severed.
   * When cutParamU is provided (0 = hand, 1 = kite), resamples the retracting span
   * strictly to [0 .. cutParamU] so only the hand-side stub reels back.
   */
  public beginRetract(
    remainingLineLength?: number,
    cutParamU?: number,
    startNode = 0,
  ): void {
    if (this.isRetracting) return;
    if (
      cutParamU !== undefined &&
      this.initialized &&
      this.nodeCount - startNode >= 4
    ) {
      const clampedU = Math.max(0.05, Math.min(0.98, cutParamU));
      const span = this.nodeCount - 1 - startNode;
      const snap = new Float32Array(this.positions);
      for (let i = startNode; i < this.nodeCount; i++) {
        const u = ((i - startNode) / span) * clampedU;
        const fIdx = startNode + u * span;
        const i0 = Math.max(startNode, Math.min(this.nodeCount - 2, Math.floor(fIdx)));
        const i1 = Math.min(this.nodeCount - 1, i0 + 1);
        const alpha = Math.max(0, Math.min(1, fIdx - i0));
        const p0 = i0 * 3;
        const p1 = i1 * 3;
        const x = snap[p0] + (snap[p1] - snap[p0]) * alpha;
        const y = snap[p0 + 1] + (snap[p1 + 1] - snap[p0 + 1]) * alpha;
        const z = snap[p0 + 2] + (snap[p1 + 2] - snap[p0 + 2]) * alpha;
        const idx = i * 3;
        this.positions[idx] = x;
        this.positions[idx + 1] = y;
        this.positions[idx + 2] = z;
        this.prevPositions[idx] = x;
        this.prevPositions[idx + 1] = y;
        this.prevPositions[idx + 2] = z;
      }
    }

    this.connectedToKite = false;
    this.isRetracting = true;
    this.retractCompleted = false;
    const currentCurveLen = this.computeCurrentCurveLength();
    const len =
      remainingLineLength !== undefined
        ? Math.max(0.25, remainingLineLength)
        : Math.max(0.25, currentCurveLen);
    this.retractInitialLength = len;
    this.retractRemainingLength = len;
    this.retractProgress = 0;
    this.retractElapsed = 0;
    this.visible = true;
    this.opacity = 0.96;
    this.nodeSnaggedMask.fill(0);
    this.preStepPositions.set(this.positions);
    this.lastResolvedPositions.set(this.positions);
  }

  public computeCurrentCurveLength(): number {
    if (!this.initialized) return 0;
    let total = 0;
    for (let i = 0; i < this.nodeCount - 1; i++) {
      const i0 = i * 3;
      const i1 = (i + 1) * 3;
      total += Math.hypot(
        this.positions[i1] - this.positions[i0],
        this.positions[i1 + 1] - this.positions[i0 + 1],
        this.positions[i1 + 2] - this.positions[i0 + 2],
      );
    }
    return total;
  }

  public step(params: KiteLineStepParams): void {
    const dt = Math.min(Math.max(params.dt, 0), 0.05);
    if (dt <= 0) return;

    if (!this.initialized) {
      this.resetConnected(params.reelExit, params.kiteAttach, 0.25, params.guidePoints);
      return;
    }

    if (params.connectedToKite && (this.isRetracting || this.retractCompleted)) {
      // Re-attached via launchKite / reset
      this.resetConnected(params.reelExit, params.kiteAttach, 0.25, params.guidePoints);
      return;
    }

    if (!params.connectedToKite) {
      if (this.retractCompleted) {
        this.visible = false;
        this.opacity = 0;
        this.windingSpeed = 0;
        this.windingDirection = 0;
        return;
      }
      if (!this.isRetracting) {
        this.beginRetract(params.lineLength);
      }
    }

    if (this.isRetracting) {
      this.stepRetracting(params, dt);
      return;
    }

    this.stepConnected(params, dt);
  }

  private stepConnected(params: KiteLineStepParams, dt: number): void {
    this.connectedToKite = true;
    this.visible = true;
    this.opacity = 0.96;

    const { reelExit, kiteAttach } = params;
    const dx = kiteAttach.x - reelExit.x;
    const dy = kiteAttach.y - reelExit.y;
    const dz = kiteAttach.z - reelExit.z;
    const directDist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;

    // Detect rapid approach/dive toward player so the line billows naturally
    const radialVel = this.lastDirectDist > 0 ? (directDist - this.lastDirectDist) / dt : 0;
    this.lastDirectDist = directDist;
    const diveSlackBoost = radialVel < -1.2 ? Math.min(1.1, (-radialVel - 1.2) * 0.14) : 0;

    // Target physical arc length responds to tension, desbique slack, let-out slack, and dives
    const tensionNorm = Math.max(0, Math.min(1, params.tension));
    const desbiqueFactor = params.desbiqueActive ? 1.0 : 0.0;
    const tautBonus = params.isPulling ? 0.002 * directDist : 0;

    const targetSlackMeters =
      (1 - tensionNorm) * (0.28 + directDist * 0.022) +
      params.desbiqueSlack * (0.85 + desbiqueFactor * 0.45) +
      params.letOutSlack * 1.15 +
      diveSlackBoost;

    // Controlled visual stretch during high-tension Puxão vs soft slack during Desbique
    this.stretchRatio = params.isPulling
      ? 1.0 + tensionNorm * 0.0045
      : 1.0;

    // Account for active bent detour around snag obstacle so Puxão tightens against the obstacle rather than crushing through it
    let effectiveChordDist = directDist;
    if (this.obstacleContact.snagged && this.obstacleContact.snagPoint) {
      const sp = this.obstacleContact.snagPoint;
      const dHandToSnag = Math.hypot(sp.x - reelExit.x, sp.y - reelExit.y, sp.z - reelExit.z);
      const dSnagToKite = Math.hypot(kiteAttach.x - sp.x, kiteAttach.y - sp.y, kiteAttach.z - sp.z);
      const detourDist = dHandToSnag + dSnagToKite;
      if (detourDist > directDist) {
        effectiveChordDist = Math.min(
          Math.max(directDist + 2.6, params.lineLength + params.desbiqueSlack + 0.8),
          detourDist,
        );
      }
    }

    const rawDesiredArc = Math.max(
      effectiveChordDist * 1.001,
      Math.min(
        Math.max(effectiveChordDist + 2.6, params.lineLength + params.desbiqueSlack + 0.8),
        effectiveChordDist + (params.isPulling ? targetSlackMeters * 0.14 : targetSlackMeters),
      ),
    ) * this.stretchRatio + tautBonus * 0.1;

    // Smoothly blend arc length; tighten rapidly during Puxão without 1-frame snap or buckling
    const arcBlendRate = params.isPulling ? 34.0 : 9.5;
    this.currentArcLength +=
      (rawDesiredArc - this.currentArcLength) * (1 - Math.exp(-arcBlendRate * dt));
    if (params.isPulling && this.currentArcLength > effectiveChordDist * 1.03) {
      const capTarget = effectiveChordDist * 1.015;
      this.currentArcLength += (capTarget - this.currentArcLength) * (1 - Math.exp(-28.0 * dt));
    }

    this.effectiveSag = Math.max(0.02, this.currentArcLength - directDist);

    // Update spool winding telemetry proportional to real retraction speed (keeps 9.2 m/s inside 4..11.5 rad/s while scaling briskly at faster manivela crank speeds)
    if (Math.abs(params.reelVelocity) > 0.05) {
      this.windingDirection = params.reelVelocity > 0 ? 1 : -1;
      const radPerMeter =
        params.isManivelaEquipped && params.isPulling && params.reelVelocity > 0
          ? 1.05
          : params.isCarretilhaEquipped && params.isPulling && params.reelVelocity > 0
            ? 0.95
            : 0.78;
      this.windingSpeed =
        this.windingDirection * Math.min(17.0, Math.abs(params.reelVelocity) * radPerMeter);
      this.windingPhase += this.windingSpeed * dt;
    } else {
      this.windingDirection = 0;
      this.windingSpeed *= Math.exp(-10.0 * dt);
      if (Math.abs(this.windingSpeed) > 0.02) {
        this.windingPhase += this.windingSpeed * dt;
      } else {
        this.windingSpeed = 0;
      }
    }

    // Orthonormal sideways vector perpendicular to line chord for wind bow & oscillation
    const ux = dx / directDist;
    const uz = dz / directDist;
    let sideX = -uz;
    let sideZ = ux;
    const sideLen = Math.sqrt(sideX * sideX + sideZ * sideZ) || 1;
    sideX /= sideLen;
    sideZ /= sideLen;

    const crossWind = params.windX * sideX + params.windZ * sideZ;
    const kiteSpeed = Math.sqrt(
      params.kiteVx * params.kiteVx +
        params.kiteVy * params.kiteVy +
        params.kiteVz * params.kiteVz,
    );
    const motionInfluence = Math.min(1.4, kiteSpeed * 0.08);

    // Smooth catenary + wind equilibrium guide (prevents odd/even node buckling)
    const rawSag = Math.sqrt(
      Math.max(0, (this.currentArcLength * this.currentArcLength - directDist * directDist) * 0.18),
    );
    const maxReasonableSag = params.isPulling
      ? Math.min(2.2, 0.3 + directDist * 0.008)
      : Math.min(8.5, 0.6 + directDist * 0.032);
    const sagAmount = Math.max(0.03, Math.min(maxReasonableSag, rawSag));
    const windBow = crossWind * (params.isPulling ? 0.012 : 0.068 + (1 - tensionNorm) * 0.04);

    // Verlet integration for intermediate nodes
    const damping = params.isPulling ? 0.78 : params.desbiqueActive ? 0.89 : 0.87;
    const gravityScale = params.isPulling
      ? 1.8
      : 6.4 + params.desbiqueSlack * 3.2 + params.letOutSlack * 2.0;
    const windScale = params.isPulling ? 0.14 : 0.52 + (1 - tensionNorm) * 0.3;
    const guideSpring = params.isPulling ? 16.0 : 5.5 + tensionNorm * 4.0;

    const N = this.nodeCount;
    const guides = params.guidePoints ?? [];
    const leadCount = Math.min(guides.length, N - 4);
    const handNode = leadCount;
    const spanCount = N - handNode;
    this.lastHandNode = handNode;
    this.preStepPositions.set(this.positions);

    // Pin lead guide points (spool -> cup lip) before right-hand reelExit
    for (let g = 0; g < leadCount; g++) {
      const gp = guides[g];
      const gIdx = g * 3;
      this.positions[gIdx] = gp.x;
      this.positions[gIdx + 1] = gp.y;
      this.positions[gIdx + 2] = gp.z;
      this.prevPositions[gIdx] = gp.x;
      this.prevPositions[gIdx + 1] = gp.y;
      this.prevPositions[gIdx + 2] = gp.z;
    }

    // Pin hand exit & kite attach endpoints
    const handIdx = handNode * 3;
    this.positions[handIdx] = reelExit.x;
    this.positions[handIdx + 1] = reelExit.y;
    this.positions[handIdx + 2] = reelExit.z;
    this.prevPositions[handIdx] = reelExit.x;
    this.prevPositions[handIdx + 1] = reelExit.y;
    this.prevPositions[handIdx + 2] = reelExit.z;

    const lastIdx = (N - 1) * 3;
    this.positions[lastIdx] = kiteAttach.x;
    this.positions[lastIdx + 1] = kiteAttach.y;
    this.positions[lastIdx + 2] = kiteAttach.z;
    this.prevPositions[lastIdx] = kiteAttach.x;
    this.prevPositions[lastIdx + 1] = kiteAttach.y;
    this.prevPositions[lastIdx + 2] = kiteAttach.z;

    const velTimeRatio = Math.max(0.5, Math.min(2.0, dt / Math.max(1e-4, this.lastStepDt)));
    this.lastStepDt = dt;
    for (let i = handNode + 1; i < N - 1; i++) {
      const u = (i - handNode) / (spanCount - 1);
      const envelope = 4 * u * (1 - u); // 0 at ends, 1 at center
      const idx = i * 3;
      const x = this.positions[idx];
      const y = this.positions[idx + 1];
      const z = this.positions[idx + 2];

      const snagW = this.nodeSnaggedMask[i];
      const localDamp = snagW > 0 ? damping * (1 - 0.34 * snagW) : damping;
      const dampPow = Math.pow(Math.max(0.05, localDamp), dt * 60);
      const vx = (x - this.prevPositions[idx]) * velTimeRatio * dampPow;
      const vy = (y - this.prevPositions[idx + 1]) * velTimeRatio * dampPow;
      const vz = (z - this.prevPositions[idx + 2]) * velTimeRatio * dampPow;

      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;

      // Smooth long-wavelength wind oscillation + kite-velocity ripple (damped right at snagged nodes)
      const waveFreq = params.isPulling ? 8.5 : 4.0 + motionInfluence * 1.8;
      const wavePhase = params.elapsedTime * waveFreq - u * 4.2;
      const rippleAmp =
        envelope *
        (1 - 0.72 * snagW) *
        (params.isPulling
          ? 0.14
          : 0.65 + params.desbiquePulse * 1.15 + motionInfluence * 0.45);

      const waveSide = Math.sin(wavePhase) * rippleAmp;
      const waveVert = Math.cos(wavePhase * 0.8 + 0.6) * rippleAmp * 0.25;

      // Smooth catenary equilibrium target curve
      const eqX = reelExit.x + dx * u + sideX * windBow * envelope;
      const eqY = reelExit.y + dy * u - sagAmount * envelope;
      const eqZ = reelExit.z + dz * u + sideZ * windBow * envelope;
      const localGuide = guideSpring * (1 - 0.88 * snagW);

      const ax =
        (params.windX * 0.42 + sideX * crossWind * 0.18) * windScale * envelope +
        sideX * waveSide +
        (eqX - x) * localGuide -
        params.kiteVx * 0.06 * u * envelope;
      const ay =
        -gravityScale * envelope * 0.35 +
        params.windY * 0.25 * windScale * envelope +
        waveVert +
        (eqY - y) * localGuide;
      const az =
        (params.windZ * 0.42 + sideZ * crossWind * 0.18) * windScale * envelope +
        sideZ * waveSide +
        (eqZ - z) * localGuide -
        params.kiteVz * 0.06 * u * envelope;

      this.positions[idx] = x + vx + ax * dt * dt;
      this.positions[idx + 1] = y + vy + ay * dt * dt;
      this.positions[idx + 2] = z + vz + az * dt * dt;
    }

    // Distance constraints + Laplacian bending smoothness + continuous ground/obstacle/tree/wire clearance
    const segLen = Math.max(0.05, this.currentArcLength / (spanCount - 1));
    let solverPasses = params.isPulling ? 8 : 7;
    if (params.isBot) {
      const q = _globalLineSimQuality;
      if (q === 'muito_baixo') solverPasses = params.isPulling ? 5 : 4;
      else if (q === 'baixa') solverPasses = params.isPulling ? 6 : 5;
      else if (q === 'media') solverPasses = params.isPulling ? 7 : 6;
    }
    const midClearanceIter =
      params.isBot && (_globalLineSimQuality === 'muito_baixo' || _globalLineSimQuality === 'baixa')
        ? (this.lastHasLowNodes || this.obstacleContact.collided || Boolean(params.obstacleIndex)
            ? Math.floor(solverPasses * 0.5)
            : -1)
        : Math.floor(solverPasses * 0.5);
    const bendSmooth = params.isPulling ? 0.38 : 0.26;

    const activePins = _activeCruzoPinsScratch;
    const pinNodes = _activeCruzoPinNodesScratch;
    activePins.length = 0;
    pinNodes.length = 0;
    if (params.cruzoPins && params.cruzoPins.length > 0) {
      for (let p = 0; p < params.cruzoPins.length; p++) {
        const pin = params.cruzoPins[p];
        if (pin && pin.strength > 0.01) {
          activePins.push(pin);
          pinNodes.push(
            handNode + Math.max(0.03, Math.min(0.97, pin.paramU)) * (spanCount - 1),
          );
        }
      }
    } else if (params.cruzoPin && params.cruzoPin.strength > 0.01) {
      activePins.push(params.cruzoPin);
      pinNodes.push(
        handNode + Math.max(0.03, Math.min(0.97, params.cruzoPin.paramU)) * (spanCount - 1),
      );
    }
    const pinRadiusNodes = 3.2;

    for (let iter = 0; iter < solverPasses; iter++) {
      for (let g = 0; g < leadCount; g++) {
        const gp = guides[g];
        const gIdx = g * 3;
        this.positions[gIdx] = gp.x;
        this.positions[gIdx + 1] = gp.y;
        this.positions[gIdx + 2] = gp.z;
      }
      this.positions[handIdx] = reelExit.x;
      this.positions[handIdx + 1] = reelExit.y;
      this.positions[handIdx + 2] = reelExit.z;
      this.positions[lastIdx] = kiteAttach.x;
      this.positions[lastIdx + 1] = kiteAttach.y;
      this.positions[lastIdx + 2] = kiteAttach.z;

      // Apply physical cruzo crossing contacts + hook bends around opposing lines
      // (preserve axial spacing along ux/uy/uz so adjacent nodes never bunch up)
      if (activePins.length > 0 && iter < 4) {
        const lineDirLen = directDist || 1;
        const ltx = dx / lineDirLen;
        const lty = dy / lineDirLen;
        const ltz = dz / lineDirLen;
        for (let p = 0; p < activePins.length; p++) {
          const pin = activePins[p];
          const pinNodeF = pinNodes[p];
          const effectiveRadius = pin.softBend ? 4.8 : pinRadiusNodes;
          const minI = Math.max(handNode + 1, Math.floor(pinNodeF - effectiveRadius));
          const maxI = Math.min(N - 2, Math.ceil(pinNodeF + effectiveRadius));
          for (let i = minI; i <= maxI; i++) {
            const relNode = i - pinNodeF;
            const dNode = Math.abs(relNode);
            if (dNode <= effectiveRadius) {
              const w = Math.max(0, 1 - dNode / effectiveRadius);
              const maxPull = pin.softBend ? 0.26 : 0.62;
              const pullWeight = Math.min(
                maxPull,
                w * pin.strength * (dNode < 0.8 ? maxPull : maxPull * 0.58),
              );
              const hookMag = pin.hookOffset * Math.pow(w, 1.35);
              const axial = relNode * segLen * 0.92;
              const targetX = pin.contactPoint.x + ltx * axial + pin.hookNormal.x * hookMag;
              const targetY = pin.contactPoint.y + lty * axial + pin.hookNormal.y * hookMag;
              const targetZ = pin.contactPoint.z + ltz * axial + pin.hookNormal.z * hookMag;
              const idx = i * 3;
              this.positions[idx] += (targetX - this.positions[idx]) * pullWeight;
              this.positions[idx + 1] += (targetY - this.positions[idx + 1]) * pullWeight;
              this.positions[idx + 2] += (targetZ - this.positions[idx + 2]) * pullWeight;
            }
          }
        }
      }

      const segLenSq = segLen * segLen;
      for (let i = handNode; i < N - 1; i++) {
        const i0 = i * 3;
        const i1 = (i + 1) * 3;
        const sdx = this.positions[i1] - this.positions[i0];
        const sdy = this.positions[i1 + 1] - this.positions[i0 + 1];
        const sdz = this.positions[i1 + 2] - this.positions[i0 + 2];
        const distSq = sdx * sdx + sdy * sdy + sdz * sdz;
        // Only pull inward when stretched beyond segLen (prevents compression zig-zag!)
        if (distSq > segLenSq) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const diff = (dist - segLen) / dist;
          if (i === handNode) {
            this.positions[i1] -= sdx * diff;
            this.positions[i1 + 1] -= sdy * diff;
            this.positions[i1 + 2] -= sdz * diff;
          } else if (i === N - 2) {
            this.positions[i0] += sdx * diff;
            this.positions[i0 + 1] += sdy * diff;
            this.positions[i0 + 2] += sdz * diff;
          } else {
            this.positions[i0] += sdx * diff * 0.5;
            this.positions[i0 + 1] += sdy * diff * 0.5;
            this.positions[i0 + 2] += sdz * diff * 0.5;
            this.positions[i1] -= sdx * diff * 0.5;
            this.positions[i1 + 1] -= sdy * diff * 0.5;
            this.positions[i1 + 2] -= sdz * diff * 0.5;
          }
        }
      }

      // Laplacian bending stiffness pass keeps the cotton line silky smooth without kinks
      // (preserve crisp contact bend right at cruzo and snag contact nodes)
      for (let i = handNode + 1; i < N - 1; i++) {
        const idx = i * 3;
        const prev = (i - 1) * 3;
        const next = (i + 1) * 3;
        const midX = (this.positions[prev] + this.positions[next]) * 0.5;
        const midY = (this.positions[prev + 1] + this.positions[next + 1]) * 0.5;
        const midZ = (this.positions[prev + 2] + this.positions[next + 2]) * 0.5;
        let localSmooth = bendSmooth * (1 - 0.78 * this.nodeSnaggedMask[i]);
        for (let p = 0; p < activePins.length; p++) {
          const pin = activePins[p];
          if (!pin.softBend) {
            const dNode = Math.abs(i - pinNodes[p]);
            if (dNode < 2.2) {
              localSmooth = Math.min(localSmooth, bendSmooth * Math.max(0.08, dNode / 2.2));
            }
          }
        }
        this.positions[idx] += (midX - this.positions[idx]) * localSmooth;
        this.positions[idx + 1] += (midY - this.positions[idx + 1]) * localSmooth;
        this.positions[idx + 2] += (midZ - this.positions[idx + 2]) * localSmooth;
      }

      if (iter === midClearanceIter) {
        this.applyWorldClearance(
          params.groundHeightFn,
          params.boxColliders,
          params.cylinderColliders,
          handNode,
          N,
          true,
          params.colliderQuery,
          params.trees,
          params.powerWireSpans,
          false,
          params.obstacleIndex,
          true,
        );
      }
    }

    this.applyWorldClearance(
      params.groundHeightFn,
      params.boxColliders,
      params.cylinderColliders,
      handNode,
      N,
      true,
      params.colliderQuery,
      params.trees,
      params.powerWireSpans,
      true,
      params.obstacleIndex,
      true,
    );
    this.lastResolvedPositions.set(this.positions);
  }

  private stepRetracting(params: KiteLineStepParams, dt: number): void {
    this.obstacleContact.collided = false;
    this.obstacleContact.snagged = false;
    this.obstacleContact.snagPoint = null;
    this.obstacleContact.contactKind = null;
    this.obstacleContact.dragStrength = 0;
    this.connectedToKite = false;
    const { reelExit } = params;
    const N = this.nodeCount;
    const guides = params.guidePoints ?? [];
    const leadCount = Math.min(guides.length, N - 4);
    const handNode = leadCount;
    const spanCount = N - handNode;
    this.lastHandNode = handNode;
    this.preStepPositions.set(this.positions);
    const spoolOrigin = leadCount > 0 ? guides[0] : reelExit;

    this.retractElapsed += dt;

    // Progressive winding rate (calm ~2.1-4.0 m/s for slowRetract with gentle initial tension-release ramp)
    let retractSpeed = params.slowRetract
      ? Math.max(2.1, Math.min(4.0, this.retractInitialLength * 0.16))
      : Math.max(7.2, this.retractInitialLength * 0.78);
    if (params.retractSpeedMax !== undefined && params.retractSpeedMax > 0) {
      retractSpeed = Math.min(retractSpeed, params.retractSpeedMax);
    }
    if (params.slowRetract) {
      const ramp = this.retractElapsed < 0.45 ? 0.45 + 0.55 * (this.retractElapsed / 0.45) : 1.0;
      retractSpeed *= ramp;
    }

    this.retractRemainingLength = Math.max(0, this.retractRemainingLength - retractSpeed * dt);
    this.retractProgress =
      this.retractInitialLength > 0
        ? Math.min(1, 1 - this.retractRemainingLength / this.retractInitialLength)
        : 1;

    this.windingDirection = 1;
    this.windingSpeed = params.slowRetract
      ? Math.min(4.2, Math.max(2.0, retractSpeed * 0.88))
      : Math.min(12.2, Math.max(10.1, retractSpeed * 0.78));
    this.windingPhase += this.windingSpeed * dt;

    // Keep line clearly visible on ground until the final ~1.2m / last 8%
    if (this.retractRemainingLength <= 1.2 || this.retractProgress > 0.92) {
      const fadeByProg = this.retractProgress > 0.92 ? (this.retractProgress - 0.92) / 0.08 : 0;
      const fadeByLen = this.retractRemainingLength <= 1.2 ? 1 - this.retractRemainingLength / 1.2 : 0;
      const fadeT = Math.max(fadeByProg, fadeByLen);
      this.opacity = Math.max(0, 0.96 * (1 - fadeT));
    } else {
      this.opacity = 0.96;
    }

    if (this.retractRemainingLength <= 0.08) {
      this.retractRemainingLength = 0;
      this.retractProgress = 1;
      this.isRetracting = false;
      this.retractCompleted = true;
      this.visible = false;
      this.opacity = 0;
      this.windingSpeed = 0;
      this.windingDirection = 0;
      for (let i = 0; i < N; i++) {
        const idx = i * 3;
        this.positions[idx] = spoolOrigin.x;
        this.positions[idx + 1] = spoolOrigin.y;
        this.positions[idx + 2] = spoolOrigin.z;
        this.prevPositions[idx] = spoolOrigin.x;
        this.prevPositions[idx + 1] = spoolOrigin.y;
        this.prevPositions[idx + 2] = spoolOrigin.z;
      }
      return;
    }

    // Pin spool -> cupLip -> hand during sky/ground retraction; in final 0.45m collapse smoothly toward spool
    const finalSpoolPull =
      leadCount > 0 && this.retractRemainingLength < 0.45
        ? 1 - this.retractRemainingLength / 0.45
        : 0;
    let effectiveHand = reelExit;
    if (finalSpoolPull > 0 && leadCount > 0) {
      this._effectiveHandScratch.x = reelExit.x + (spoolOrigin.x - reelExit.x) * finalSpoolPull;
      this._effectiveHandScratch.y = reelExit.y + (spoolOrigin.y - reelExit.y) * finalSpoolPull;
      this._effectiveHandScratch.z = reelExit.z + (spoolOrigin.z - reelExit.z) * finalSpoolPull;
      effectiveHand = this._effectiveHandScratch;
    }

    for (let g = 0; g < leadCount; g++) {
      const gp = guides[g];
      const gIdx = g * 3;
      this.positions[gIdx] = gp.x;
      this.positions[gIdx + 1] = gp.y;
      this.positions[gIdx + 2] = gp.z;
      this.prevPositions[gIdx] = gp.x;
      this.prevPositions[gIdx + 1] = gp.y;
      this.prevPositions[gIdx + 2] = gp.z;
    }

    const handIdx = handNode * 3;
    this.positions[handIdx] = effectiveHand.x;
    this.positions[handIdx + 1] = effectiveHand.y;
    this.positions[handIdx + 2] = effectiveHand.z;
    this.prevPositions[handIdx] = effectiveHand.x;
    this.prevPositions[handIdx + 1] = effectiveHand.y;
    this.prevPositions[handIdx + 2] = effectiveHand.z;

    const airHorizDamp = Math.exp(-2.4 * dt);
    const airVertDamp = Math.exp(-0.45 * dt);
    const groundDamp = Math.exp(-10.0 * dt);

    if (this._nodeGroundYScratch.length < N) {
      this._nodeGroundYScratch = new Float32Array(N);
    }
    const groundYs = this._nodeGroundYScratch;
    for (let i = handNode + 1; i < N; i++) {
      const u = (i - handNode) / (spanCount - 1);
      const idx = i * 3;
      const x = this.positions[idx];
      const y = this.positions[idx + 1];
      const z = this.positions[idx + 2];

      const gy = params.groundHeightFn(x, z);
      groundYs[i] = gy;
      const minNodeGroundY = gy + 0.06;
      const onGround = y <= minNodeGroundY + 0.04;
      const horizDamp = onGround ? groundDamp : airHorizDamp;
      const vertDamp = onGround ? 0.2 : airVertDamp;
      const groundFlutter = onGround ? 0.05 : 1.0;

      const vx = (x - this.prevPositions[idx]) * horizDamp;
      const vy = (y - this.prevPositions[idx + 1]) * vertDamp;
      const vz = (z - this.prevPositions[idx + 2]) * horizDamp;

      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;

      // Real gravity drops the slack broken line cleanly to the ground before & during slow winding
      const sway = Math.sin(params.elapsedTime * 4.2 - u * 3.5) * 0.42 * u * groundFlutter;
      const ax = params.windX * 0.38 * groundFlutter + sway;
      const ay = -11.5 + params.windY * 0.18 * groundFlutter;
      const az = params.windZ * 0.38 * groundFlutter;

      this.positions[idx] = x + vx + ax * dt * dt;
      this.positions[idx + 1] = y + vy + ay * dt * dt;
      this.positions[idx + 2] = z + vz + az * dt * dt;
    }

    const segLen = Math.max(0.005, this.retractRemainingLength / (spanCount - 1));
    const segLenSq = segLen * segLen;
    for (let iter = 0; iter < 8; iter++) {
      for (let g = 0; g < leadCount; g++) {
        const gp = guides[g];
        const gIdx = g * 3;
        this.positions[gIdx] = gp.x;
        this.positions[gIdx + 1] = gp.y;
        this.positions[gIdx + 2] = gp.z;
      }
      this.positions[handIdx] = effectiveHand.x;
      this.positions[handIdx + 1] = effectiveHand.y;
      this.positions[handIdx + 2] = effectiveHand.z;

      for (let i = handNode; i < N - 1; i++) {
        const i0 = i * 3;
        const i1 = (i + 1) * 3;
        const sdx = this.positions[i1] - this.positions[i0];
        const sdy = this.positions[i1 + 1] - this.positions[i0 + 1];
        const sdz = this.positions[i1 + 2] - this.positions[i0 + 2];
        const distSq = sdx * sdx + sdy * sdy + sdz * sdz;
        if (distSq > segLenSq) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const diff = (dist - segLen) / dist;
          if (i === handNode) {
            this.positions[i1] -= sdx * diff;
            this.positions[i1 + 1] -= sdy * diff;
            this.positions[i1 + 2] -= sdz * diff;
          } else {
            // Pull mostly outer tip along ground toward hand so grounded line reels in smoothly
            this.positions[i0] += sdx * diff * 0.15;
            this.positions[i0 + 1] += sdy * diff * 0.15;
            this.positions[i0 + 2] += sdz * diff * 0.15;
            this.positions[i1] -= sdx * diff * 0.85;
            this.positions[i1 + 1] -= sdy * diff * 0.85;
            this.positions[i1 + 2] -= sdz * diff * 0.85;
          }
        }
      }

      for (let i = handNode + 1; i < N - 1; i++) {
        const idx = i * 3;
        const prev = (i - 1) * 3;
        const next = (i + 1) * 3;
        this.positions[idx] += ((this.positions[prev] + this.positions[next]) * 0.5 - this.positions[idx]) * 0.2;
        this.positions[idx + 1] += ((this.positions[prev + 1] + this.positions[next + 1]) * 0.5 - this.positions[idx + 1]) * 0.2;
        this.positions[idx + 2] += ((this.positions[prev + 2] + this.positions[next + 2]) * 0.5 - this.positions[idx + 2]) * 0.2;
      }
    }

    // NOTE: Retracting severed lines (avoadas / lost kites) intentionally disable power wires so they wind smoothly over walls/roofs without wire-snagging
    this.applyWorldClearance(
      params.groundHeightFn,
      params.boxColliders,
      params.cylinderColliders,
      handNode + 1,
      N,
      false,
      params.colliderQuery,
      params.trees,
      undefined,
      false,
      params.obstacleIndex,
      false,
    );
    // Prevent vertical ground-bounce on settled nodes (reuse groundYs populated by applyWorldClearance)
    for (let i = handNode + 1; i < N; i++) {
      const idx = i * 3;
      const minY = groundYs[i] + 0.06;
      if (this.positions[idx + 1] <= minY + 0.005) {
        this.prevPositions[idx + 1] = Math.min(this.prevPositions[idx + 1], this.positions[idx + 1]);
      }
    }
    this.lastResolvedPositions.set(this.positions);
  }

  private applyWorldClearance(
    groundHeightFn: (x: number, z: number) => number,
    boxColliders: BoxCollider[] | undefined,
    cylinderColliders: CylinderCollider[] | undefined,
    handOrStartIdx: number,
    endSpanExclusive: number,
    isConnectedSpan: boolean,
    colliderQuery?: ColliderQueryFn,
    trees?: readonly TreeSpec[],
    _powerWireSpans?: readonly PowerWireSpan[],
    recordContact = false,
    obstacleIndex?: WorldObstacleSnagIndex | null,
    includeWires = true,
  ): void {
    const margin = 0.06;
    const freeStart = isConnectedSpan ? handOrStartIdx + 1 : handOrStartIdx;
    const freeEnd = isConnectedSpan ? endSpanExclusive - 1 : endSpanExclusive;
    const segStart = Math.max(0, isConnectedSpan ? handOrStartIdx : handOrStartIdx - 1);
    const segEnd = endSpanExclusive - 1;

    let collided = false;
    let snagged = false;
    let hasSnagPoint = false;
    let snagPtX = 0;
    let snagPtY = 0;
    let snagPtZ = 0;
    let contactKind: LineObstacleContact['contactKind'] = null;
    let dragStrength = 0;

    if (recordContact) {
      this.nodeSnaggedMask.fill(0);
    }

    let lowMinX = Infinity;
    let lowMaxX = -Infinity;
    let lowMinZ = Infinity;
    let lowMaxZ = -Infinity;
    let hasLowNodes = false;

    if (this._nodeGroundYScratch.length < endSpanExclusive) {
      this._nodeGroundYScratch = new Float32Array(endSpanExclusive);
      this._nodeGroundXCache = new Float32Array(endSpanExclusive);
      this._nodeGroundZCache = new Float32Array(endSpanExclusive);
      this._nodeGroundValid = new Uint8Array(endSpanExclusive);
    }
    if (this.lastGroundFn !== groundHeightFn) {
      this.lastGroundFn = groundHeightFn;
      this._nodeGroundValid.fill(0);
    }
    const groundYs = this._nodeGroundYScratch;
    const gCacheX = this._nodeGroundXCache;
    const gCacheZ = this._nodeGroundZCache;
    const gValid = this._nodeGroundValid;

    const boundStart = Math.min(freeStart, segStart);
    for (let i = boundStart; i < endSpanExclusive; i++) {
      const idx = i * 3;
      const nx = this.positions[idx];
      const ny = this.positions[idx + 1];
      const nz = this.positions[idx + 2];
      let gy: number;
      if (gValid[i]) {
        const prevGy = groundYs[i];
        const thresh = ny > prevGy + 16 ? 4.5 : ny > prevGy + 2.5 ? 1.4 : 0.25;
        if (Math.abs(nx - gCacheX[i]) < thresh && Math.abs(nz - gCacheZ[i]) < thresh) {
          gy = prevGy;
        } else {
          gy = groundHeightFn(nx, nz);
          groundYs[i] = gy;
          gCacheX[i] = nx;
          gCacheZ[i] = nz;
        }
      } else {
        gy = groundHeightFn(nx, nz);
        groundYs[i] = gy;
        gCacheX[i] = nx;
        gCacheZ[i] = nz;
        gValid[i] = 1;
      }
      // Skip spatial grid/tree lookups for sky segments high above terrain/buildings
      if (ny < gy + 24.0) {
        hasLowNodes = true;
        if (nx < lowMinX) lowMinX = nx;
        if (nx > lowMaxX) lowMaxX = nx;
        if (nz < lowMinZ) lowMinZ = nz;
        if (nz > lowMaxZ) lowMaxZ = nz;
      }
    }
    this.lastHasLowNodes = hasLowNodes;

    const pos = this.positions;
    const prevPos = this.prevPositions;
    const lastRes = this.lastResolvedPositions;
    const touchPad = recordContact ? 0.08 : 0;

    // Helper: apply continuous segment-vs-capsule clearance with swept crossing prevention
    const resolveSegmentVsCapsule = (
      segIdxA: number,
      segIdxB: number,
      capAx: number,
      capAy: number,
      capAz: number,
      capBx: number,
      capBy: number,
      capBz: number,
      capR: number,
      kind: LineObstacleContact['contactKind'],
      baseDrag: number,
      allowSnagMask: boolean,
    ): void => {
      const i0 = segIdxA * 3;
      const i1 = segIdxB * 3;
      const ax = pos[i0];
      const ay = pos[i0 + 1];
      const az = pos[i0 + 2];
      const bx = pos[i1];
      const by = pos[i1 + 1];
      const bz = pos[i1 + 2];

      const pushR = capR + margin;
      const touchR = pushR + touchPad;
      const segMinX = Math.min(ax, bx) - touchR;
      const segMaxX = Math.max(ax, bx) + touchR;
      if (segMaxX < Math.min(capAx, capBx) - capR || segMinX > Math.max(capAx, capBx) + capR) return;
      const segMinZ = Math.min(az, bz) - touchR;
      const segMaxZ = Math.max(az, bz) + touchR;
      if (segMaxZ < Math.min(capAz, capBz) - capR || segMinZ > Math.max(capAz, capBz) + capR) return;
      const segMinY = Math.min(ay, by) - touchR;
      const segMaxY = Math.max(ay, by) + touchR;
      if (segMaxY < Math.min(capAy, capBy) - capR || segMinY > Math.max(capAy, capBy) + capR) return;

      closestSegmentPairInline(
        ax, ay, az, bx, by, bz,
        capAx, capAy, capAz, capBx, capBy, capBz,
        _segPairA,
      );

      const currDx = _segPairA.c1x - _segPairA.c2x;
      const currDy = _segPairA.c1y - _segPairA.c2y;
      const currDz = _segPairA.c1z - _segPairA.c2z;
      const distSq = _segPairA.distSq;

      let crossed = false;
      let prevDx = 0;
      let prevDy = 0;
      let prevDz = 0;
      let prevLen = 0;

      // Swept crossing test against previous frame resolved positions (only for interior obstacle spans)
      if (_segPairA.v > 0.002 && _segPairA.v < 0.998 && distSq < 12.0) {
        closestSegmentPairInline(
          lastRes[i0], lastRes[i0 + 1], lastRes[i0 + 2],
          lastRes[i1], lastRes[i1 + 1], lastRes[i1 + 2],
          capAx, capAy, capAz, capBx, capBy, capBz,
          _segPairB,
        );
        if (_segPairB.v > 0.002 && _segPairB.v < 0.998) {
          prevDx = _segPairB.c1x - _segPairB.c2x;
          prevDy = _segPairB.c1y - _segPairB.c2y;
          prevDz = _segPairB.c1z - _segPairB.c2z;
          const prevLenSq = prevDx * prevDx + prevDy * prevDy + prevDz * prevDz;
          const dotSide = currDx * prevDx + currDy * prevDy + currDz * prevDz;
          if (dotSide < -1e-6 && prevLenSq > 1e-8 && prevLenSq < 16.0) {
            const ddx = currDx - prevDx;
            const ddy = currDy - prevDy;
            const ddz = currDz - prevDz;
            const ddSq = ddx * ddx + ddy * ddy + ddz * ddz;
            const pDotD = prevDx * ddx + prevDy * ddy + prevDz * ddz;
            const minSweepDistSq = ddSq > 1e-8 ? Math.max(0, prevLenSq - (pDotD * pDotD) / ddSq) : prevLenSq;
            if (minSweepDistSq <= (pushR + 0.16) * (pushR + 0.16)) {
              crossed = true;
              prevLen = Math.sqrt(prevLenSq);
            }
          }
        }
      }

      if (distSq < pushR * pushR || crossed) {
        let nx = 0;
        let ny = 0;
        let nz = 0;
        let shift = 0;
        if (crossed) {
          const invP = 1 / (prevLen || 1);
          nx = prevDx * invP;
          ny = prevDy * invP;
          nz = prevDz * invP;
          const alongN = currDx * nx + currDy * ny + currDz * nz;
          shift = pushR - alongN;
        } else if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          nx = currDx / dist;
          ny = currDy / dist;
          nz = currDz / dist;
          shift = pushR - dist;
        } else {
          // Exact centerline hit: push upward for wires/horizontal limbs, outward horizontal for vertical poles/trunks
          const capDy = Math.abs(capBy - capAy);
          const capHoriz = Math.hypot(capBx - capAx, capBz - capAz);
          if (capDy > capHoriz * 1.5) {
            nx = 1;
            ny = 0;
            nz = 0;
          } else {
            nx = 0;
            ny = 1;
            nz = 0;
          }
          shift = pushR;
        }

        const canMove0 = segIdxA >= freeStart && segIdxA < freeEnd;
        const canMove1 = segIdxB >= freeStart && segIdxB < freeEnd;
        const u = _segPairA.u;
        const w0 = canMove0 ? 1 - u : 0;
        const w1 = canMove1 ? u : 0;
        const wSumSq = w0 * w0 + w1 * w1;
        if (wSumSq > 1e-6 && shift > 0) {
          const s0 = Math.min(1.25, w0 / wSumSq) * shift;
          const s1 = Math.min(1.25, w1 / wSumSq) * shift;
          if (canMove0 && s0 > 1e-5) {
            pos[i0] += nx * s0;
            pos[i0 + 1] = Math.max(groundYs[segIdxA] + 0.06, pos[i0 + 1] + ny * s0);
            pos[i0 + 2] += nz * s0;
            // Dampen inward velocity into obstacle
            const vn = (pos[i0] - prevPos[i0]) * nx + (pos[i0 + 1] - prevPos[i0 + 1]) * ny + (pos[i0 + 2] - prevPos[i0 + 2]) * nz;
            if (vn < 0) {
              prevPos[i0] += nx * vn * 0.45;
              prevPos[i0 + 1] += ny * vn * 0.45;
              prevPos[i0 + 2] += nz * vn * 0.45;
            }
          }
          if (canMove1 && s1 > 1e-5) {
            pos[i1] += nx * s1;
            pos[i1 + 1] = Math.max(groundYs[segIdxB] + 0.06, pos[i1 + 1] + ny * s1);
            pos[i1 + 2] += nz * s1;
            const vn = (pos[i1] - prevPos[i1]) * nx + (pos[i1 + 1] - prevPos[i1 + 1]) * ny + (pos[i1 + 2] - prevPos[i1 + 2]) * nz;
            if (vn < 0) {
              prevPos[i1] += nx * vn * 0.45;
              prevPos[i1 + 1] += ny * vn * 0.45;
              prevPos[i1 + 2] += nz * vn * 0.45;
            }
          }
        }

        if (allowSnagMask) {
          if (canMove0 && u < 0.85) {
            this.nodeSnaggedMask[segIdxA] = Math.max(this.nodeSnaggedMask[segIdxA], 1 - u * 0.6);
          }
          if (canMove1 && u > 0.15) {
            this.nodeSnaggedMask[segIdxB] = Math.max(this.nodeSnaggedMask[segIdxB], 0.4 + u * 0.6);
          }
        }

        if (recordContact) {
          collided = true;
          snagged = true;
          const depth = Math.max(0.05, shift);
          const localDrag = Math.min(0.92, baseDrag + depth * 0.35);
          if (!contactKind || kind === 'power_wire' || kind === 'tree_branch') {
            contactKind = kind;
          }
          if (localDrag >= dragStrength) {
            dragStrength = localDrag;
            hasSnagPoint = true;
            snagPtX = _segPairA.c2x + nx * capR;
            snagPtY = Math.max(groundYs[segIdxA] + 0.06, _segPairA.c2y + ny * capR);
            snagPtZ = _segPairA.c2z + nz * capR;
          }
        }
      } else if (recordContact && distSq < touchR * touchR && _segPairA.v > 0.002 && _segPairA.v < 0.998) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = currDx / dist;
        const ny = currDy / dist;
        const nz = currDz / dist;
        collided = true;
        snagged = true;
        if (!contactKind || kind === 'power_wire' || kind === 'tree_branch') {
          contactKind = kind;
        }
        if (allowSnagMask) {
          const u = _segPairA.u;
          if (segIdxA >= freeStart && segIdxA < freeEnd && u < 0.85) {
            this.nodeSnaggedMask[segIdxA] = Math.max(this.nodeSnaggedMask[segIdxA], (1 - u * 0.6) * 0.75);
          }
          if (segIdxB >= freeStart && segIdxB < freeEnd && u > 0.15) {
            this.nodeSnaggedMask[segIdxB] = Math.max(this.nodeSnaggedMask[segIdxB], (0.4 + u * 0.6) * 0.75);
          }
        }
        if (baseDrag >= dragStrength) {
          dragStrength = baseDrag;
          hasSnagPoint = true;
          snagPtX = _segPairA.c2x + nx * capR;
          snagPtY = Math.max(groundYs[segIdxA] + 0.06, _segPairA.c2y + ny * capR);
          snagPtZ = _segPairA.c2z + nz * capR;
        }
      }
    };

    // Helper: apply continuous segment-vs-canopy ellipsoid clearance with swept crossing check
    const resolveSegmentVsEllipsoid = (
      segIdxA: number,
      segIdxB: number,
      cx: number,
      cy: number,
      cz: number,
      rx: number,
      ry: number,
      rz: number,
    ): void => {
      const i0 = segIdxA * 3;
      const i1 = segIdxB * 3;
      const ax = pos[i0];
      const ay = pos[i0 + 1];
      const az = pos[i0 + 2];
      const bx = pos[i1];
      const by = pos[i1 + 1];
      const bz = pos[i1 + 2];

      const minR = Math.min(rx, ry, rz);
      const padWorld = margin + touchPad;
      const segMinX = Math.min(ax, bx) - padWorld;
      const segMaxX = Math.max(ax, bx) + padWorld;
      if (segMaxX < cx - rx || segMinX > cx + rx) return;
      const segMinZ = Math.min(az, bz) - padWorld;
      const segMaxZ = Math.max(az, bz) + padWorld;
      if (segMaxZ < cz - rz || segMinZ > cz + rz) return;
      const segMinY = Math.min(ay, by) - padWorld;
      const segMaxY = Math.max(ay, by) + padWorld;
      if (segMaxY < cy - ry || segMinY > cy + ry) return;

      const invRx = 1 / rx;
      const invRy = 1 / ry;
      const invRz = 1 / rz;
      const eAx = (ax - cx) * invRx;
      const eAy = (ay - cy) * invRy;
      const eAz = (az - cz) * invRz;
      const eBx = (bx - cx) * invRx;
      const eBy = (by - cy) * invRy;
      const eBz = (bz - cz) * invRz;

      const edx = eBx - eAx;
      const edy = eBy - eAy;
      const edz = eBz - eAz;
      const eLenSq = edx * edx + edy * edy + edz * edz;
      const u = eLenSq > 1e-8 ? Math.max(0, Math.min(1, -(eAx * edx + eAy * edy + eAz * edz) / eLenSq)) : 0;
      const px = eAx + edx * u;
      const py = eAy + edy * u;
      const pz = eAz + edz * u;
      const rSq = px * px + py * py + pz * pz;

      const pushScale = 1 + margin / minR;
      const touchScale = 1 + padWorld / minR;

      // Swept check against lastResolvedPositions so high-speed swings don't snap to far side of canopy
      let crossed = false;
      let prevPx = 0;
      let prevPy = 0;
      let prevPz = 0;
      let prevRLen = 0;
      if (rSq < 6.5) {
        const pAx = (lastRes[i0] - cx) * invRx;
        const pAy = (lastRes[i0 + 1] - cy) * invRy;
        const pAz = (lastRes[i0 + 2] - cz) * invRz;
        const pBx = (lastRes[i1] - cx) * invRx;
        const pBy = (lastRes[i1 + 1] - cy) * invRy;
        const pBz = (lastRes[i1 + 2] - cz) * invRz;
        const pdx = pBx - pAx;
        const pdy = pBy - pAy;
        const pdz = pBz - pAz;
        const pLenSq = pdx * pdx + pdy * pdy + pdz * pdz;
        const pu = pLenSq > 1e-8 ? Math.max(0, Math.min(1, -(pAx * pdx + pAy * pdy + pAz * pdz) / pLenSq)) : 0;
        prevPx = pAx + pdx * pu;
        prevPy = pAy + pdy * pu;
        prevPz = pAz + pdz * pu;
        const prevRSq = prevPx * prevPx + prevPy * prevPy + prevPz * prevPz;
        const dotSide = px * prevPx + py * prevPy + pz * prevPz;
        if (dotSide < -1e-5 && prevRSq > 1e-6 && prevRSq < 9.0) {
          const ddx = px - prevPx;
          const ddy = py - prevPy;
          const ddz = pz - prevPz;
          const ddSq = ddx * ddx + ddy * ddy + ddz * ddz;
          const pDotD = prevPx * ddx + prevPy * ddy + prevPz * ddz;
          const minSweepSq = ddSq > 1e-8 ? Math.max(0, prevRSq - (pDotD * pDotD) / ddSq) : prevRSq;
          if (minSweepSq <= (pushScale + 0.08) * (pushScale + 0.08)) {
            crossed = true;
            prevRLen = Math.sqrt(prevRSq);
          }
        }
      }

      if (rSq < pushScale * pushScale || crossed) {
        let enx = 0;
        let eny = 1;
        let enz = 0;
        if (crossed) {
          const invP = 1 / (prevRLen || 1);
          enx = prevPx * invP;
          eny = prevPy * invP;
          enz = prevPz * invP;
        } else if (rSq > 1e-8) {
          const rLen = Math.sqrt(rSq);
          enx = px / rLen;
          eny = py / rLen;
          enz = pz / rLen;
        }
        const surfX = cx + enx * rx * pushScale;
        const surfY = cy + eny * ry * pushScale;
        const surfZ = cz + enz * rz * pushScale;
        const currWorldX = ax + (bx - ax) * u;
        const currWorldY = ay + (by - ay) * u;
        const currWorldZ = az + (bz - az) * u;
        const dispX = surfX - currWorldX;
        const dispY = surfY - currWorldY;
        const dispZ = surfZ - currWorldZ;
        const dispMag = Math.hypot(dispX, dispY, dispZ);

        const canMove0 = segIdxA >= freeStart && segIdxA < freeEnd;
        const canMove1 = segIdxB >= freeStart && segIdxB < freeEnd;
        const w0 = canMove0 ? 1 - u : 0;
        const w1 = canMove1 ? u : 0;
        const wSumSq = w0 * w0 + w1 * w1;
        if (wSumSq > 1e-6 && dispMag > 1e-5) {
          const s0 = Math.min(1.25, w0 / wSumSq);
          const s1 = Math.min(1.25, w1 / wSumSq);
          if (canMove0) {
            pos[i0] += dispX * s0;
            pos[i0 + 1] = Math.max(groundYs[segIdxA] + 0.06, pos[i0 + 1] + dispY * s0);
            pos[i0 + 2] += dispZ * s0;
            this.nodeSnaggedMask[segIdxA] = Math.max(this.nodeSnaggedMask[segIdxA], 1 - u * 0.55);
          }
          if (canMove1) {
            pos[i1] += dispX * s1;
            pos[i1 + 1] = Math.max(groundYs[segIdxB] + 0.06, pos[i1 + 1] + dispY * s1);
            pos[i1 + 2] += dispZ * s1;
            this.nodeSnaggedMask[segIdxB] = Math.max(this.nodeSnaggedMask[segIdxB], 0.45 + u * 0.55);
          }
        }

        if (recordContact) {
          collided = true;
          contactKind = 'tree_branch';
          const rLen = Math.sqrt(rSq);
          const depthWorld = Math.max(0.05, (pushScale - rLen) * minR);
          if (eny < 0.90 || depthWorld > 0.10 || crossed) {
            snagged = true;
            const localDrag = Math.min(0.92, 0.46 + depthWorld * 0.42);
            if (localDrag >= dragStrength) {
              dragStrength = localDrag;
              hasSnagPoint = true;
              snagPtX = surfX;
              snagPtY = Math.max(groundYs[segIdxA] + 0.06, surfY);
              snagPtZ = surfZ;
            }
          }
        }
      } else if (recordContact && rSq < touchScale * touchScale) {
        const rLen = Math.sqrt(rSq) || 0.001;
        const enx = px / rLen;
        const eny = py / rLen;
        const enz = pz / rLen;
        collided = true;
        contactKind = 'tree_branch';
        if (eny < 0.90) {
          snagged = true;
          this.nodeSnaggedMask[segIdxA] = Math.max(this.nodeSnaggedMask[segIdxA], (1 - u * 0.55) * 0.7);
          this.nodeSnaggedMask[segIdxB] = Math.max(this.nodeSnaggedMask[segIdxB], (0.45 + u * 0.55) * 0.7);
          if (dragStrength < 0.46) {
            dragStrength = 0.46;
            hasSnagPoint = true;
            snagPtX = cx + enx * rx * pushScale;
            snagPtY = Math.max(groundYs[segIdxA] + 0.06, cy + eny * ry * pushScale);
            snagPtZ = cz + enz * rz * pushScale;
          }
        }
      }
    };

    // 1. Pre-query nearby trees, colliders, and power wires once for this clearance pass
    let nearbyTreesCount = 0;
    if (hasLowNodes && trees && trees.length > 0) {
      const pad = 7.5;
      queryTreesInBounds(
        trees,
        lowMinX - pad,
        lowMaxX + pad,
        lowMinZ - pad,
        lowMaxZ + pad,
        _nearbyTreeSpecsScratch,
      );
      nearbyTreesCount = _nearbyTreeSpecsScratch.length;
    }

    const qPad = margin + touchPad;
    const localCols =
      hasLowNodes && colliderQuery
        ? colliderQuery(lowMinX - qPad, lowMaxX + qPad, lowMinZ - qPad, lowMaxZ + qPad)
        : null;
    const boxes = hasLowNodes ? (localCols ? localCols.boxes : boxColliders) : undefined;
    const cylinders = hasLowNodes ? (localCols ? localCols.cylinders : cylinderColliders) : undefined;

    let obsMaxY = -Infinity;
    for (let t = 0; t < nearbyTreesCount; t++) {
      const tc = getTreeCollisionData(_nearbyTreeSpecsScratch[t], groundHeightFn);
      if (tc.maxY > obsMaxY) obsMaxY = tc.maxY;
    }
    if (cylinders) {
      for (let c = 0; c < cylinders.length; c++) {
        if (cylinders[c].maxY > obsMaxY) obsMaxY = cylinders[c].maxY;
      }
    }
    if (boxes) {
      for (let b = 0; b < boxes.length; b++) {
        const bx = boxes[b];
        if (!bx.id.endsWith('shop-counter') && bx.maxY > obsMaxY) obsMaxY = bx.maxY;
      }
    }

    // 2. Continuous segment-level clearance against trees (trunks, branches, palms, canopies) and cylinders.
    // Overhead power wires are intentionally NOT trapped here so active & voada lines glide past wires smoothly.
    if (obsMaxY > -Infinity) {
      for (let s = segStart; s < segEnd; s++) {
        const s0 = s * 3;
        const s1 = (s + 1) * 3;
        if (Math.min(pos[s0 + 1], pos[s1 + 1]) - 0.5 > obsMaxY) continue;

        // Trees & Coconut Palms
        for (let t = 0; t < nearbyTreesCount; t++) {
          const tc = getTreeCollisionData(_nearbyTreeSpecsScratch[t], groundHeightFn);
          const smaxX = Math.max(pos[s0], pos[s1]) + 0.5;
          const sminX = Math.min(pos[s0], pos[s1]) - 0.5;
          if (smaxX < tc.minX || sminX > tc.maxX) continue;
        const smaxZ = Math.max(pos[s0 + 2], pos[s1 + 2]) + 0.5;
        const sminZ = Math.min(pos[s0 + 2], pos[s1 + 2]) - 0.5;
        if (smaxZ < tc.minZ || sminZ > tc.maxZ) continue;
        const smaxY = Math.max(pos[s0 + 1], pos[s1 + 1]) + 0.5;
        const sminY = Math.min(pos[s0 + 1], pos[s1 + 1]) - 0.5;
        if (smaxY < tc.minY || sminY > tc.maxY) continue;

        for (let c = 0; c < tc.capsules.length; c++) {
          const cap = tc.capsules[c];
          resolveSegmentVsCapsule(
            s, s + 1,
            cap.ax, cap.ayOff, cap.az,
            cap.bx, cap.byOff, cap.bz,
            cap.r,
            'tree_branch',
            0.54,
            true,
          );
        }
        resolveSegmentVsEllipsoid(
          s, s + 1,
          tc.canopyX, tc.canopyY, tc.canopyZ,
          tc.canopyRx, tc.canopyRy, tc.canopyRz,
        );
      }

      // Utility pole & structural cylinder colliders (skip if already overlapped by palm/tree cylinder inside tree capsule)
      if (cylinders && cylinders.length > 0) {
        for (let c = 0; c < cylinders.length; c++) {
          const cyl = cylinders[c];
          if (cyl.id.startsWith('tree-') && nearbyTreesCount > 0) continue;
          resolveSegmentVsCapsule(
            s, s + 1,
            cyl.x, cyl.minY, cyl.z,
            cyl.x, cyl.maxY, cyl.z,
            cyl.radius,
            'obstacle',
            0.46,
            true,
          );
        }
      }

      // BoxCollider segment-midpoint safeguard so long segments don't cut building corners (skipped when exact obstacleIndex handles buildings)
      if (!obstacleIndex && boxes && boxes.length > 0 && s >= freeStart && s + 1 < freeEnd) {
        const s0 = s * 3;
        const s1 = (s + 1) * 3;
        const mx = (pos[s0] + pos[s1]) * 0.5;
        const my = (pos[s0 + 1] + pos[s1 + 1]) * 0.5;
        const mz = (pos[s0 + 2] + pos[s1 + 2]) * 0.5;
        for (let b = 0; b < boxes.length; b++) {
          const box = boxes[b];
          if (box.id.endsWith('shop-counter')) continue;
          if (
            mx > box.minX - margin &&
            mx < box.maxX + margin &&
            mz > box.minZ - margin &&
            mz < box.maxZ + margin &&
            my > box.minY &&
            my < box.maxY + margin
          ) {
            const dTop = box.maxY + margin - my;
            const dMinX = mx - (box.minX - margin);
            const dMaxX = box.maxX + margin - mx;
            const dMinZ = mz - (box.minZ - margin);
            const dMaxZ = box.maxZ + margin - mz;
            const minHoriz = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
            let pushX = 0;
            let pushY = 0;
            let pushZ = 0;
            if (dTop <= minHoriz * 1.35 || dTop < 1.2) {
              pushY = dTop;
            } else if (minHoriz === dMinX) {
              pushX = -dMinX;
            } else if (minHoriz === dMaxX) {
              pushX = dMaxX;
            } else if (minHoriz === dMinZ) {
              pushZ = -dMinZ;
            } else {
              pushZ = dMaxZ;
            }
            pos[s0] += pushX * 0.5;
            pos[s0 + 1] = Math.max(groundYs[s] + 0.06, pos[s0 + 1] + pushY * 0.5);
            pos[s0 + 2] += pushZ * 0.5;
            pos[s1] += pushX * 0.5;
            pos[s1 + 1] = Math.max(groundYs[s + 1] + 0.06, pos[s1 + 1] + pushY * 0.5);
            pos[s1 + 2] += pushZ * 0.5;
          }
        }
      }
      }
    }

    if (obstacleIndex) {
      const obsStart = isConnectedSpan ? handOrStartIdx : segStart;
      const obsPrev = recordContact || !isConnectedSpan ? prevPos : null;
      const slideRes = obstacleIndex.resolvePolylineObstacleSliding(
        pos,
        obsPrev,
        obsStart,
        endSpanExclusive,
        0.05,
        {
          pinStart: true,
          pinEnd: isConnectedSpan,
          includeWires,
          includeLowWalls: true,
          tangentialFriction: 0.02,
          groundYs,
          groundMinOffset: 0.06,
        },
      );
      if (recordContact && slideRes.collided) {
        collided = true;
        if (!contactKind) {
          contactKind =
            slideRes.contactKind === 'power_wire'
              ? 'power_wire'
              : slideRes.contactKind === 'tree_branch' || slideRes.contactKind === 'palm'
                ? 'tree_branch'
                : 'obstacle';
        }
      }
    }

    // 3. Node-level ground, BoxCollider, fallback CylinderCollider, and sugarcane checks
    for (let i = freeStart; i < freeEnd; i++) {
      const idx = i * 3;
      let x = pos[idx];
      let y = pos[idx + 1];
      let z = pos[idx + 2];

      const minGroundY = groundYs[i] + 0.06;
      if (y < minGroundY) {
        y = minGroundY;
      }

      if (!obstacleIndex && boxes) {
        const boxPad = margin + touchPad;
        for (let b = 0; b < boxes.length; b++) {
          const box = boxes[b];
          if (y <= box.minY || y >= box.maxY + boxPad) continue;
          if (box.id.endsWith('shop-counter')) continue;
          const insideStrict =
            x > box.minX - margin &&
            x < box.maxX + margin &&
            z > box.minZ - margin &&
            z < box.maxZ + margin &&
            y > box.minY &&
            y < box.maxY + margin;
          const touching =
            insideStrict ||
            (recordContact &&
              x > box.minX - margin - touchPad &&
              x < box.maxX + margin + touchPad &&
              z > box.minZ - margin - touchPad &&
              z < box.maxZ + margin + touchPad &&
              y > box.minY &&
              y < box.maxY + margin + touchPad);
          if (insideStrict) {
            const dTop = box.maxY + margin - y;
            const dMinX = x - (box.minX - margin);
            const dMaxX = box.maxX + margin - x;
            const dMinZ = z - (box.minZ - margin);
            const dMaxZ = box.maxZ + margin - z;
            const minHoriz = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
            if (dTop <= minHoriz * 1.35 || dTop < 1.2) {
              y = box.maxY + margin;
            } else if (minHoriz === dMinX) {
              x = box.minX - margin;
            } else if (minHoriz === dMaxX) {
              x = box.maxX + margin;
            } else if (minHoriz === dMinZ) {
              z = box.minZ - margin;
            } else {
              z = box.maxZ + margin;
            }
            if (recordContact) {
              collided = true;
              if (!contactKind) contactKind = 'obstacle';
              if (dragStrength < 0.35) {
                dragStrength = 0.35;
                if (!hasSnagPoint) {
                  hasSnagPoint = true;
                  snagPtX = x;
                  snagPtY = y;
                  snagPtZ = z;
                }
              }
              if (minHoriz > 0.14 || dTop > 0.25) {
                snagged = true;
                hasSnagPoint = true;
                snagPtX = x;
                snagPtY = y;
                snagPtZ = z;
                dragStrength = Math.max(dragStrength, 0.42);
              }
            }
          } else if (touching) {
            collided = true;
            if (!contactKind) contactKind = 'obstacle';
            if (dragStrength < 0.35) {
              dragStrength = 0.35;
              if (!hasSnagPoint) {
                hasSnagPoint = true;
                snagPtX = x;
                snagPtY = y;
                snagPtZ = z;
              }
            }
          }
        }
      }

      if (
        x >= CANAVIAL_BOUNDS.minX &&
        x <= CANAVIAL_BOUNDS.maxX &&
        z >= CANAVIAL_BOUNDS.minZ &&
        z <= CANAVIAL_BOUNDS.maxZ
      ) {
        const cane = getCaneVegetationAt(x, z);
        if (cane.inCane) {
          const caneTopY = minGroundY - 0.06 + cane.heightM;
          if (y < caneTopY) {
            const pen = caneTopY - y;
            const pxPrev = prevPos[idx];
            const pzPrev = prevPos[idx + 2];
            prevPos[idx] = x + (pxPrev - x) * 0.45;
            prevPos[idx + 2] = z + (pzPrev - z) * 0.45;
            y += Math.min(0.16, pen * 0.12);
            if (recordContact) {
              collided = true;
              if (!contactKind) contactKind = 'cane_stalk';
              dragStrength = Math.max(dragStrength, 0.25 + cane.density * 0.34);
              if (pen > 0.55) {
                snagged = true;
                if (!hasSnagPoint) {
                  hasSnagPoint = true;
                  snagPtX = x;
                  snagPtY = y;
                  snagPtZ = z;
                }
              }
            }
          }
        }
      }

      pos[idx] = x;
      pos[idx + 1] = y;
      pos[idx + 2] = z;
    }

    if (recordContact) {
      this.obstacleContact.collided = collided;
      this.obstacleContact.snagged = snagged;
      if (hasSnagPoint) {
        this._snagPointScratch.x = snagPtX;
        this._snagPointScratch.y = snagPtY;
        this._snagPointScratch.z = snagPtZ;
        this.obstacleContact.snagPoint = this._snagPointScratch;
      } else {
        this.obstacleContact.snagPoint = null;
      }
      this.obstacleContact.contactKind = contactKind;
      this.obstacleContact.dragStrength = dragStrength;
    }
  }
}

export interface DelicateThreadMaterialOptions {
  color?: number;
  opacity?: number;
  nearAlpha?: number;
  farAlpha?: number;
  attenRate?: number;
  fogColor?: number;
  fogDensity?: number;
  enableVibration?: boolean;
  enableSegments?: boolean;
  thickness?: number;
  fiberScale?: number;
}

export type KiteThreadVisualOptions = Pick<
  DelicateThreadMaterialOptions,
  'color' | 'opacity' | 'nearAlpha' | 'farAlpha' | 'attenRate' | 'thickness' | 'fiberScale'
>;

export const BOT_LINE_THREAD_VISUAL_OPTS: Readonly<Omit<KiteThreadVisualOptions, 'color'>> = {
  opacity: 0.92,
  nearAlpha: 0.46,
  farAlpha: 0.30,
  attenRate: 0.036,
};

export type DelicateThreadMaterial = THREE.ShaderMaterial & {
  color: THREE.Color;
};

/**
 * Optical sub-pixel hairline thread shader for WebGL gl.LINES.
 * Prevents 1px WebGL lines from looking like thick white plastic cables up close
 * or at long range while adding close-up twisted cotton/cerol fiber texture,
 * taut string micro-vibration under high tension, and optional zero-bleed
 * per-segment color/thickness/fiber variation for tied multi-line carretilhas.
 */
export function createDelicateThreadMaterial(
  opts: DelicateThreadMaterialOptions = {},
): DelicateThreadMaterial {
  const opacity = opts.opacity ?? 1.0;
  const enableVib = Boolean(opts.enableVibration);
  const enableSegs = Boolean(opts.enableSegments);
  const colorObj = new THREE.Color(opts.color ?? 0xf0f4fa);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: colorObj },
      uOpacity: { value: opacity },
      uNearAlpha: { value: opts.nearAlpha ?? 0.25 },
      uFarAlpha: { value: opts.farAlpha ?? 0.19 },
      uAttenRate: { value: opts.attenRate ?? 0.058 },
      uFogColor: { value: new THREE.Color(opts.fogColor ?? 0xaad6fb) },
      uFogDensity: { value: opts.fogDensity ?? 0.00058 },
      uTime: { value: 0 },
      uTension: { value: 0.2 },
      uIsPulling: { value: 0 },
      uUseSegments: { value: 0 },
      uBaseThickness: { value: opts.thickness ?? 1.0 },
      uBaseFiberScale: { value: opts.fiberScale ?? 1.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uTension;
      uniform float uIsPulling;
      uniform float uBaseThickness;
      uniform float uBaseFiberScale;
      ${enableVib || enableSegs ? 'attribute float aLineU;' : ''}
      ${
        enableSegs
          ? `
      attribute vec3 aSegColor;
      attribute float aSegThickness;
      attribute float aSegFiberScale;
      varying vec3 vSegColor;
      varying float vSegThickness;
      varying float vSegFiberScale;
      `
          : ''
      }
      varying float vViewDist;
      varying vec3 vThreadWorldPos;
      void main() {
        vec3 pos = position;
        ${
          enableSegs
            ? `
        vSegColor = aSegColor;
        vSegThickness = aSegThickness;
        vSegFiberScale = aSegFiberScale;
        `
            : ''
        }
        ${
          enableVib
            ? `
        float vibStrength = clamp((uTension - 0.52) * 1.45 + uIsPulling * 0.45, 0.0, 1.0);
        if (vibStrength > 0.01 && aLineU > 0.06) {
          float env = sin(clamp(aLineU, 0.0, 1.0) * 3.14159265) * smoothstep(0.06, 0.18, aLineU);
          float harmonic = sin(uTime * 58.0 + aLineU * 25.13274) * 0.65
                         + cos(uTime * 87.0 - aLineU * 37.699) * 0.35;
          float vibAmp = 0.0042 * vibStrength * env;
          pos.x += harmonic * vibAmp;
          pos.y += cos(uTime * 64.0 + aLineU * 18.85) * vibAmp * 0.6;
        }
        `
            : ''
        }
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vThreadWorldPos = wp.xyz;
        vec4 mvPos = viewMatrix * wp;
        vViewDist = length(mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uNearAlpha;
      uniform float uFarAlpha;
      uniform float uAttenRate;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uTension;
      uniform float uUseSegments;
      uniform float uBaseThickness;
      uniform float uBaseFiberScale;
      ${
        enableSegs
          ? `
      varying vec3 vSegColor;
      varying float vSegThickness;
      varying float vSegFiberScale;
      `
          : ''
      }
      varying float vViewDist;
      varying vec3 vThreadWorldPos;
      void main() {
        vec3 activeColor = ${enableSegs ? 'mix(uColor, vSegColor, uUseSegments)' : 'uColor'};
        float activeThick = ${enableSegs ? 'mix(uBaseThickness, vSegThickness, uUseSegments)' : 'uBaseThickness'};
        float activeFiber = ${enableSegs ? 'mix(uBaseFiberScale, vSegFiberScale, uUseSegments)' : 'uBaseFiberScale'};

        float distFactor = 1.0 / (1.0 + vViewDist * uAttenRate);
        float thickAlphaBoost = clamp(0.76 + (activeThick - 1.0) * 0.14, 0.68, 0.98);
        float baseAlpha = mix(uFarAlpha, uNearAlpha * thickAlphaBoost, distFactor);
        float farLod = smoothstep(70.0, 260.0, vViewDist);
        baseAlpha = mix(baseAlpha, uFarAlpha, farLod * 0.52);

        // Close-range twisted cotton/nylon/cerol thread micro-sheen preserving true segment hue
        float closeMask = smoothstep(14.0, 1.2, vViewDist);
        float twistPhase = sin((vThreadWorldPos.x * 185.0 + vThreadWorldPos.y * 235.0 + vThreadWorldPos.z * 185.0) * activeFiber);
        float filamentGlint = pow(max(0.0, twistPhase), 4.0) * closeMask * (0.12 + clamp(uTension, 0.0, 1.0) * 0.10);
        vec3 fiberColor = activeColor * (0.94 + 0.10 * twistPhase * closeMask + clamp(uTension, 0.0, 1.0) * 0.02)
                        + vec3(0.18, 0.17, 0.15) * filamentGlint;
        fiberColor = mix(fiberColor, fiberColor * vec3(0.92, 0.94, 0.98), farLod * 0.16);

        float fogMix = 1.0 - exp(-pow(uFogDensity * vViewDist, 2.0));
        vec3 finalColor = mix(fiberColor, uFogColor, clamp(fogMix * 0.16, 0.0, 0.14));
        float finalAlpha = clamp(baseAlpha * (0.94 + 0.06 * twistPhase * closeMask) * uOpacity, 0.0, 1.0);
        if (finalAlpha < 0.01) discard;
        gl_FragColor = vec4(finalColor, finalAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
  }) as DelicateThreadMaterial;
  mat.opacity = opacity;
  Object.defineProperty(mat, 'color', {
    get: () => mat.uniforms.uColor.value as THREE.Color,
    enumerable: true,
  });
  return mat;
}

interface KnotVisualEntry {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  wrapRingMesh: THREE.Mesh;
  prevCollarMesh: THREE.Mesh;
  nextCollarMesh: THREE.Mesh;
  tailPrevMesh: THREE.Mesh;
  tailNextMesh: THREE.Mesh;
  prevMat: THREE.MeshStandardMaterial;
  nextMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
}

const _tmpSegColor = new THREE.Color();
const _tmpDirA = new THREE.Vector3();
const _tmpDirB = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();
const _tmpCam = new THREE.Vector3();
const _tmpUp = new THREE.Vector3(0, 1, 0);
const _tmpKnotQuat = new THREE.Quaternion();

/**
 * Three.js visual controller for the single continuous fine kite flying line.
 * Supports multi-segment carretilha+captured voada lines with zero color bleeding,
 * close-range thickness/fiber micro-ribbon rendering, and 3D knot meshes at every join.
 */
export class KitePhysicalLine {
  public readonly sim: KiteLineSimulation;
  public readonly geometry: THREE.BufferGeometry;
  public readonly material: DelicateThreadMaterial;
  public readonly lineMesh: THREE.LineSegments;

  private readonly maxRenderSegs: number;
  private readonly renderPositions: Float32Array;
  private readonly renderLineU: Float32Array;
  private readonly renderSegColor: Float32Array;
  private readonly renderSegThick: Float32Array;
  private readonly renderSegFiber: Float32Array;

  private readonly nearRibbonMaxSegs = 112;
  private readonly nearRibbonPositions: Float32Array;
  private readonly nearRibbonColors: Float32Array;
  private readonly nearRibbonFiber: Float32Array;
  private readonly nearRibbonUv: Float32Array;
  private readonly nearRibbonGeo: THREE.BufferGeometry;
  private readonly nearRibbonMat: THREE.ShaderMaterial;
  private readonly nearRibbonMesh: THREE.Mesh;

  private readonly knotGroup: THREE.Group;
  private readonly knotPool: KnotVisualEntry[] = [];
  private readonly sharedKnotCoreGeo: THREE.IcosahedronGeometry;
  private readonly sharedKnotWrapGeo: THREE.TorusGeometry;
  private readonly sharedCollarGeo: THREE.CylinderGeometry;
  private readonly sharedTailGeo: THREE.CylinderGeometry;

  private activeSpans: AirborneLineSpan[] = [];
  private activeKnots: Array<{ u: number; prevColorHex: number; nextColorHex: number }> = [];
  private knotAnimAlpha = 0;

  private lastReelExit = { x: 0, y: 1.32, z: 0 };
  private lastKiteAttach = { x: 0, y: 20, z: 20 };
  private lastForwardDir = { x: 0, y: 0.4, z: -1 };
  private lastCameraPos = { x: 0, y: 1.6, z: 1 };
  private hasCameraPos = false;
  private lastTension = 0.2;
  private lastLineLength = 15.5;
  private staticAttrsDirty = true;
  private lastSolidR = -1;
  private lastSolidG = -1;
  private lastSolidB = -1;

  constructor(nodeCount = 29, visualOpts: KiteThreadVisualOptions = {}) {
    this.sim = new KiteLineSimulation(nodeCount);
    this.maxRenderSegs = Math.max(32, (nodeCount - 1) * 2 + 24);
    const maxVerts = this.maxRenderSegs * 2;
    this.renderPositions = new Float32Array(maxVerts * 3);
    this.renderLineU = new Float32Array(maxVerts);
    this.renderSegColor = new Float32Array(maxVerts * 3);
    this.renderSegThick = new Float32Array(maxVerts);
    this.renderSegFiber = new Float32Array(maxVerts);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.renderPositions, 3));
    this.geometry.setAttribute('aLineU', new THREE.BufferAttribute(this.renderLineU, 1));
    this.geometry.setAttribute('aSegColor', new THREE.BufferAttribute(this.renderSegColor, 3));
    this.geometry.setAttribute('aSegThickness', new THREE.BufferAttribute(this.renderSegThick, 1));
    this.geometry.setAttribute('aSegFiberScale', new THREE.BufferAttribute(this.renderSegFiber, 1));

    // Fine cotton/cerol hairline thread that stays crisp near and delicate at distance
    this.material = createDelicateThreadMaterial({
      color: visualOpts.color ?? 0xffffff,
      opacity: visualOpts.opacity ?? 1.0,
      nearAlpha: visualOpts.nearAlpha ?? 0.42,
      farAlpha: visualOpts.farAlpha ?? 0.25,
      attenRate: visualOpts.attenRate ?? 0.042,
      enableVibration: true,
      enableSegments: true,
      thickness: visualOpts.thickness ?? 1.0,
      fiberScale: visualOpts.fiberScale ?? 1.0,
    });
    this.lineMesh = new THREE.LineSegments(this.geometry, this.material);
    this.lineMesh.name = 'kite_physical_line';
    this.lineMesh.frustumCulled = false;

    // Close-range thickness & twisted fiber micro-ribbon (renders 0..8m ahead of carretilha/hand)
    const maxRibVerts = this.nearRibbonMaxSegs * 4;
    const ribIndices = new Uint16Array(this.nearRibbonMaxSegs * 6);
    for (let s = 0; s < this.nearRibbonMaxSegs; s++) {
      const v0 = s * 4;
      const idx0 = s * 6;
      ribIndices[idx0] = v0;
      ribIndices[idx0 + 1] = v0 + 1;
      ribIndices[idx0 + 2] = v0 + 2;
      ribIndices[idx0 + 3] = v0 + 1;
      ribIndices[idx0 + 4] = v0 + 3;
      ribIndices[idx0 + 5] = v0 + 2;
    }
    this.nearRibbonPositions = new Float32Array(maxRibVerts * 3);
    this.nearRibbonColors = new Float32Array(maxRibVerts * 3);
    this.nearRibbonFiber = new Float32Array(maxRibVerts);
    this.nearRibbonUv = new Float32Array(maxRibVerts * 2);

    this.nearRibbonGeo = new THREE.BufferGeometry();
    this.nearRibbonGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.nearRibbonPositions, 3),
    );
    this.nearRibbonGeo.setAttribute(
      'aRibColor',
      new THREE.BufferAttribute(this.nearRibbonColors, 3),
    );
    this.nearRibbonGeo.setAttribute(
      'aRibFiber',
      new THREE.BufferAttribute(this.nearRibbonFiber, 1),
    );
    this.nearRibbonGeo.setAttribute('aRibUv', new THREE.BufferAttribute(this.nearRibbonUv, 2));
    this.nearRibbonGeo.setIndex(new THREE.BufferAttribute(ribIndices, 1));
    this.nearRibbonGeo.setDrawRange(0, 0);

    this.nearRibbonMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 1.0 },
        uTension: { value: 0.2 },
      },
      vertexShader: `
        attribute vec3 aRibColor;
        attribute float aRibFiber;
        attribute vec2 aRibUv;
        varying vec3 vColor;
        varying float vFiber;
        varying vec2 vUv;
        varying float vDist;
        varying vec3 vWorldPos;
        void main() {
          vColor = aRibColor;
          vFiber = aRibFiber;
          vUv = aRibUv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vDist = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform float uTension;
        varying vec3 vColor;
        varying float vFiber;
        varying vec2 vUv;
        varying float vDist;
        varying vec3 vWorldPos;
        void main() {
          float centerMask = 1.0 - smoothstep(0.10, 0.88, abs(vUv.x * 2.0 - 1.0));
          float closeMask = smoothstep(14.0, 0.9, vDist);
          float twistWave = sin((vWorldPos.x * 210.0 + vWorldPos.y * 260.0 + vWorldPos.z * 210.0) * vFiber + vUv.x * 3.14159);
          float twist = 0.92 + 0.08 * closeMask * twistWave;
          float glint = pow(max(0.0, twistWave), 4.0) * closeMask * (0.10 + clamp(uTension, 0.0, 1.0) * 0.08);
          float nearToMidAlpha = mix(0.28, 0.10, smoothstep(2.0, 95.0, vDist));
          float farFade = 1.0 - smoothstep(140.0, 390.0, vDist);
          float alpha = centerMask * nearToMidAlpha * farFade * (0.90 + clamp(uTension, 0.0, 1.0) * 0.06) * uOpacity;
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(vColor * twist + vec3(0.18, 0.17, 0.15) * glint, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: true,
    });
    this.nearRibbonMesh = new THREE.Mesh(this.nearRibbonGeo, this.nearRibbonMat);
    this.nearRibbonMesh.name = 'kite_near_thread_ribbon';
    this.nearRibbonMesh.frustumCulled = false;
    this.lineMesh.add(this.nearRibbonMesh);

    // Pooled 3D knot meshes anchored at exact line-join points
    this.knotGroup = new THREE.Group();
    this.knotGroup.name = 'kite_line_knots';
    this.lineMesh.add(this.knotGroup);

    this.sharedKnotCoreGeo = new THREE.IcosahedronGeometry(0.0085, 1);
    this.sharedKnotWrapGeo = new THREE.TorusGeometry(0.0072, 0.0028, 6, 12);
    this.sharedCollarGeo = new THREE.CylinderGeometry(0.0046, 0.0046, 0.014, 8);
    this.sharedTailGeo = new THREE.CylinderGeometry(0.0022, 0.0014, 0.022, 6);

    for (let k = 0; k < 3; k++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const prevMat = new THREE.MeshStandardMaterial({
        color: 0x059669,
        roughness: 0.65,
        metalness: 0.05,
      });
      const nextMat = new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.65,
        metalness: 0.05,
      });
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.7,
        metalness: 0.04,
      });

      const coreMesh = new THREE.Mesh(this.sharedKnotCoreGeo, coreMat);
      coreMesh.scale.set(1.05, 1.35, 1.05);
      grp.add(coreMesh);

      const wrapRingMesh = new THREE.Mesh(this.sharedKnotWrapGeo, nextMat);
      wrapRingMesh.rotation.x = Math.PI * 0.35;
      grp.add(wrapRingMesh);

      const prevCollarMesh = new THREE.Mesh(this.sharedCollarGeo, prevMat);
      prevCollarMesh.position.y = -0.01;
      grp.add(prevCollarMesh);

      const nextCollarMesh = new THREE.Mesh(this.sharedCollarGeo, nextMat);
      nextCollarMesh.position.y = 0.01;
      grp.add(nextCollarMesh);

      // Loose knot tag-ends ("pontinhas do nó") clearly visible up close
      const tailPrevMesh = new THREE.Mesh(this.sharedTailGeo, prevMat);
      tailPrevMesh.position.set(0.008, -0.004, 0.006);
      tailPrevMesh.rotation.set(0.55, 0.1, -0.78);
      grp.add(tailPrevMesh);

      const tailNextMesh = new THREE.Mesh(this.sharedTailGeo, nextMat);
      tailNextMesh.position.set(-0.008, 0.004, -0.005);
      tailNextMesh.rotation.set(-0.55, 0.2, 0.82);
      grp.add(tailNextMesh);

      this.knotGroup.add(grp);
      this.knotPool.push({
        group: grp,
        coreMesh,
        wrapRingMesh,
        prevCollarMesh,
        nextCollarMesh,
        tailPrevMesh,
        tailNextMesh,
        prevMat,
        nextMat,
        coreMat,
      });
    }

    this.rebuildRenderGeometry();
  }

  public setLineSegmentsLayout(
    layout: AirborneLineLayout | null,
    knotAnimAlpha = 0,
    baseColorHex?: number,
  ): void {
    this.knotAnimAlpha = Math.max(0, Math.min(1, knotAnimAlpha));
    if (!layout || layout.spans.length === 0) {
      this.activeSpans = [];
      this.activeKnots = [];
      this.material.uniforms.uUseSegments.value = 0;
      if (baseColorHex !== undefined) {
        this.material.color.setHex(baseColorHex);
      }
    } else {
      this.activeSpans = layout.spans;
      this.activeKnots = layout.knotSegments;
      this.material.uniforms.uUseSegments.value = 1.0;
      this.material.color.setHex(baseColorHex ?? layout.spans[0].segment.colorHex);
    }
    this.staticAttrsDirty = true;
    this.rebuildRenderGeometry();
  }

  public getActiveSpans(): ReadonlyArray<AirborneLineSpan> {
    return this.activeSpans;
  }

  public getVisibleKnotCount(): number {
    let count = 0;
    for (let i = 0; i < this.knotPool.length; i++) {
      if (this.knotPool[i].group.visible) count++;
    }
    return count;
  }

  public resetAt(
    reelExit: { x: number; y: number; z: number },
    kiteAttach: { x: number; y: number; z: number },
    guidePoints: Array<{ x: number; y: number; z: number }> = [],
  ): void {
    this.lastReelExit.x = reelExit.x;
    this.lastReelExit.y = reelExit.y;
    this.lastReelExit.z = reelExit.z;
    this.lastKiteAttach.x = kiteAttach.x;
    this.lastKiteAttach.y = kiteAttach.y;
    this.lastKiteAttach.z = kiteAttach.z;
    this.sim.resetConnected(reelExit, kiteAttach, 0.24, guidePoints);
    this.syncVisualState(reelExit, kiteAttach);
  }

  public resetFromTrailingLine(
    reelExit: { x: number; y: number; z: number },
    kiteAttach: { x: number; y: number; z: number },
    trailingPos: Float32Array,
    trailingNodeCount: number,
    guidePoints: Array<{ x: number; y: number; z: number }> = [],
  ): void {
    this.lastReelExit.x = reelExit.x;
    this.lastReelExit.y = reelExit.y;
    this.lastReelExit.z = reelExit.z;
    this.lastKiteAttach.x = kiteAttach.x;
    this.lastKiteAttach.y = kiteAttach.y;
    this.lastKiteAttach.z = kiteAttach.z;
    this.sim.resetFromTrailingLine(
      reelExit,
      kiteAttach,
      trailingPos,
      trailingNodeCount,
      guidePoints,
    );
    this.syncVisualState(reelExit, kiteAttach);
  }

  public beginRetract(
    remainingLineLength?: number,
    cutParamU?: number,
    startNode = 0,
  ): void {
    this.sim.beginRetract(remainingLineLength, cutParamU, startNode);
    this.material.opacity = this.sim.opacity;
    this.material.uniforms.uOpacity.value = this.sim.opacity;
    this.nearRibbonMat.uniforms.uOpacity.value = this.sim.opacity;
    this.lineMesh.visible = this.sim.visible;
  }

  public update(params: KiteLineStepParams, skipVisualUpload = false): void {
    this.lastReelExit.x = params.reelExit.x;
    this.lastReelExit.y = params.reelExit.y;
    this.lastReelExit.z = params.reelExit.z;
    this.lastKiteAttach.x = params.kiteAttach.x;
    this.lastKiteAttach.y = params.kiteAttach.y;
    this.lastKiteAttach.z = params.kiteAttach.z;
    this.lastTension = params.tension;
    this.lastLineLength = params.lineLength;
    if (params.cameraPos) {
      this.hasCameraPos = true;
      this.lastCameraPos.x = params.cameraPos.x;
      this.lastCameraPos.y = params.cameraPos.y;
      this.lastCameraPos.z = params.cameraPos.z;
    }
    this.sim.step(params);
    if (!skipVisualUpload) {
      this.material.uniforms.uTime.value = params.elapsedTime;
      this.material.uniforms.uTension.value = params.tension;
      this.material.uniforms.uIsPulling.value = params.isPulling ? 1.0 : 0.0;
      this.nearRibbonMat.uniforms.uTension.value = params.tension;
      this.syncVisualState(params.reelExit, params.kiteAttach);
    }
  }

  /**
   * Applies resolved cruzo pins to already-stepped geometry without advancing Verlet dt,
   * and uploads the synchronized render buffers.
   */
  public applyCruzoPinsAndSyncGeometry(
    cruzoPins?: readonly LineCruzoPin[] | null,
    cameraPos?: { x: number; y: number; z: number } | null,
  ): void {
    if (cameraPos) {
      this.hasCameraPos = true;
      this.lastCameraPos.x = cameraPos.x;
      this.lastCameraPos.y = cameraPos.y;
      this.lastCameraPos.z = cameraPos.z;
    }
    if (
      this.sim.initialized &&
      this.sim.connectedToKite &&
      this.sim.visible &&
      cruzoPins &&
      cruzoPins.length > 0
    ) {
      const N = this.sim.nodeCount;
      const handNode = Math.max(0, Math.min(N - 4, this.sim.lastHandNode));
      const spanCount = N - handNode;
      const dx = this.lastKiteAttach.x - this.lastReelExit.x;
      const dy = this.lastKiteAttach.y - this.lastReelExit.y;
      const dz = this.lastKiteAttach.z - this.lastReelExit.z;
      const directDist = Math.hypot(dx, dy, dz) || 1;
      const ltx = dx / directDist;
      const lty = dy / directDist;
      const ltz = dz / directDist;
      const segLen = Math.max(0.05, this.sim.currentArcLength / Math.max(1, spanCount - 1));
      const pos = this.sim.positions;

      for (let p = 0; p < cruzoPins.length; p++) {
        const pin = cruzoPins[p];
        if (!pin || pin.strength <= 0.01) continue;
        const pinNodeF = handNode + Math.max(0.03, Math.min(0.97, pin.paramU)) * (spanCount - 1);
        const effectiveRadius = pin.softBend ? 4.4 : 3.6;
        const minI = Math.max(handNode + 1, Math.floor(pinNodeF - effectiveRadius));
        const maxI = Math.min(N - 2, Math.ceil(pinNodeF + effectiveRadius));
        for (let i = minI; i <= maxI; i++) {
          const relNode = i - pinNodeF;
          const dNode = Math.abs(relNode);
          if (dNode <= effectiveRadius) {
            const w = Math.max(0, 1 - dNode / effectiveRadius);
            const maxPull = pin.softBend ? 0.34 : 0.74;
            const pullWeight = Math.min(maxPull, w * pin.strength * maxPull);
            const hookMag = pin.hookOffset * Math.pow(w, 1.18);
            const axial = relNode * segLen * 0.92;
            const targetX = pin.contactPoint.x + ltx * axial + pin.hookNormal.x * hookMag;
            const targetY = pin.contactPoint.y + lty * axial + pin.hookNormal.y * hookMag;
            const targetZ = pin.contactPoint.z + ltz * axial + pin.hookNormal.z * hookMag;
            const idx = i * 3;
            pos[idx] += (targetX - pos[idx]) * pullWeight;
            pos[idx + 1] += (targetY - pos[idx + 1]) * pullWeight;
            pos[idx + 2] += (targetZ - pos[idx + 2]) * pullWeight;
          }
        }
      }

      const segLenSq = segLen * segLen;
      for (let pass = 0; pass < 3; pass++) {
        for (let i = handNode; i < N - 1; i++) {
          const i0 = i * 3;
          const i1 = (i + 1) * 3;
          const sdx = pos[i1] - pos[i0];
          const sdy = pos[i1 + 1] - pos[i0 + 1];
          const sdz = pos[i1 + 2] - pos[i0 + 2];
          const distSq = sdx * sdx + sdy * sdy + sdz * sdz;
          if (distSq > segLenSq) {
            const dist = Math.sqrt(distSq) || 1e-4;
            const diff = (dist - segLen) / dist;
            if (i === handNode) {
              pos[i1] -= sdx * diff;
              pos[i1 + 1] -= sdy * diff;
              pos[i1 + 2] -= sdz * diff;
            } else if (i === N - 2) {
              pos[i0] += sdx * diff;
              pos[i0 + 1] += sdy * diff;
              pos[i0 + 2] += sdz * diff;
            } else {
              pos[i0] += sdx * diff * 0.5;
              pos[i0 + 1] += sdy * diff * 0.5;
              pos[i0 + 2] += sdz * diff * 0.5;
              pos[i1] -= sdx * diff * 0.5;
              pos[i1 + 1] -= sdy * diff * 0.5;
              pos[i1 + 2] -= sdz * diff * 0.5;
            }
          }
        }
      }
    }
    this.syncVisualState(this.lastReelExit, this.lastKiteAttach);
  }

  private sampleSimAtU(u: number, out: THREE.Vector3): THREE.Vector3 {
    const N = this.sim.nodeCount;
    const clampedU = Math.max(0, Math.min(1, u));
    const f = clampedU * (N - 1);
    const i0 = Math.min(N - 2, Math.floor(f));
    const i1 = Math.min(N - 1, i0 + 1);
    const a = f - i0;
    const p = this.sim.positions;
    const o0 = i0 * 3;
    const o1 = i1 * 3;
    out.set(
      p[o0] + (p[o1] - p[o0]) * a,
      p[o0 + 1] + (p[o1 + 1] - p[o0 + 1]) * a,
      p[o0 + 2] + (p[o1 + 2] - p[o0 + 2]) * a,
    );
    return out;
  }

  private pushRenderSegment(
    segIdx: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    uA: number,
    uB: number,
    r: number,
    g: number,
    b: number,
    thick: number,
    fiber: number,
  ): void {
    const v0 = segIdx * 2;
    const v1 = v0 + 1;
    const p0 = v0 * 3;
    const p1 = v1 * 3;

    this.renderPositions[p0] = ax;
    this.renderPositions[p0 + 1] = ay;
    this.renderPositions[p0 + 2] = az;
    this.renderPositions[p1] = bx;
    this.renderPositions[p1 + 1] = by;
    this.renderPositions[p1 + 2] = bz;

    this.renderLineU[v0] = uA;
    this.renderLineU[v1] = uB;

    this.renderSegColor[p0] = r;
    this.renderSegColor[p0 + 1] = g;
    this.renderSegColor[p0 + 2] = b;
    this.renderSegColor[p1] = r;
    this.renderSegColor[p1 + 1] = g;
    this.renderSegColor[p1 + 2] = b;

    this.renderSegThick[v0] = thick;
    this.renderSegThick[v1] = thick;
    this.renderSegFiber[v0] = fiber;
    this.renderSegFiber[v1] = fiber;
  }

  private rebuildRenderGeometry(): void {
    const N = this.sim.nodeCount;
    const pos = this.sim.positions;
    const spans = this.activeSpans;
    const invSpanCount = 1 / Math.max(1, N - 1);

    let segCount = 0;
    let ribCount = 0;
    _tmpCam.set(this.lastCameraPos.x, this.lastCameraPos.y, this.lastCameraPos.z);

    const pushRibbonSegment = (
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
      r: number,
      g: number,
      b: number,
      segThick: number,
      segFiber: number,
    ): void => {
      if (ribCount >= this.nearRibbonMaxSegs) return;
      const mx = (ax + bx) * 0.5;
      const my = (ay + by) * 0.5;
      const mz = (az + bz) * 0.5;
      const distCam = Math.hypot(mx - _tmpCam.x, my - _tmpCam.y, mz - _tmpCam.z);
      if (distCam >= 380.0 || distCam < 0.02) return;
      _tmpDirA.set(bx - ax, by - ay, bz - az);
      const segLen = _tmpDirA.length();
      if (segLen <= 1e-4) return;
      _tmpDirA.divideScalar(segLen);
      _tmpDirB.set(_tmpCam.x - mx, _tmpCam.y - my, _tmpCam.z - mz).divideScalar(distCam);
      _tmpPos.crossVectors(_tmpDirA, _tmpDirB);
      if (_tmpPos.lengthSq() < 1e-6) {
        _tmpPos.set(1, 0, 0);
      } else {
        _tmpPos.normalize();
      }
      const halfW = Math.max(0.00062, Math.min(0.0068, 0.00026 * distCam + 0.00038)) * (0.60 + 0.24 * segThick);
      const ox = _tmpPos.x * halfW;
      const oy = _tmpPos.y * halfW;
      const oz = _tmpPos.z * halfW;

      const vBase = ribCount * 4;
      const pBase = vBase * 3;
      const uvBase = vBase * 2;
      this.nearRibbonPositions[pBase] = ax - ox;
      this.nearRibbonPositions[pBase + 1] = ay - oy;
      this.nearRibbonPositions[pBase + 2] = az - oz;
      this.nearRibbonPositions[pBase + 3] = ax + ox;
      this.nearRibbonPositions[pBase + 4] = ay + oy;
      this.nearRibbonPositions[pBase + 5] = az + oz;
      this.nearRibbonPositions[pBase + 6] = bx - ox;
      this.nearRibbonPositions[pBase + 7] = by - oy;
      this.nearRibbonPositions[pBase + 8] = bz - oz;
      this.nearRibbonPositions[pBase + 9] = bx + ox;
      this.nearRibbonPositions[pBase + 10] = by + oy;
      this.nearRibbonPositions[pBase + 11] = bz + oz;

      for (let k = 0; k < 4; k++) {
        const cp = (vBase + k) * 3;
        this.nearRibbonColors[cp] = r;
        this.nearRibbonColors[cp + 1] = g;
        this.nearRibbonColors[cp + 2] = b;
        this.nearRibbonFiber[vBase + k] = segFiber;
      }
      this.nearRibbonUv[uvBase] = 0;
      this.nearRibbonUv[uvBase + 1] = 0;
      this.nearRibbonUv[uvBase + 2] = 1;
      this.nearRibbonUv[uvBase + 3] = 0;
      this.nearRibbonUv[uvBase + 4] = 0;
      this.nearRibbonUv[uvBase + 5] = 1;
      this.nearRibbonUv[uvBase + 6] = 1;
      this.nearRibbonUv[uvBase + 7] = 1;
      ribCount++;
    };

    let staticDirty = this.staticAttrsDirty;
    if (spans.length === 0) {
      _tmpSegColor.copy(this.material.color);
      const r = _tmpSegColor.r;
      const g = _tmpSegColor.g;
      const b = _tmpSegColor.b;
      const baseThick = (this.material.uniforms.uBaseThickness?.value as number) ?? 1.0;
      const baseFiber = (this.material.uniforms.uBaseFiberScale?.value as number) ?? 1.0;
      if (r !== this.lastSolidR || g !== this.lastSolidG || b !== this.lastSolidB) {
        staticDirty = true;
        this.lastSolidR = r;
        this.lastSolidG = g;
        this.lastSolidB = b;
      }
      if (staticDirty) {
        for (let i = 0; i < N - 1 && segCount + 1 < this.maxRenderSegs; i++) {
          const im = Math.max(0, i - 1) * 3;
          const i0 = i * 3;
          const i1 = (i + 1) * 3;
          const i2 = Math.min(N - 1, i + 2) * 3;
          const mx = (-pos[im] + 9 * pos[i0] + 9 * pos[i1] - pos[i2]) * 0.0625;
          const my = (-pos[im + 1] + 9 * pos[i0 + 1] + 9 * pos[i1 + 1] - pos[i2 + 1]) * 0.0625;
          const mz = (-pos[im + 2] + 9 * pos[i0 + 2] + 9 * pos[i1 + 2] - pos[i2 + 2]) * 0.0625;
          const u0 = i * invSpanCount;
          const u1 = (i + 1) * invSpanCount;
          const um = (u0 + u1) * 0.5;
          this.pushRenderSegment(segCount++, pos[i0], pos[i0 + 1], pos[i0 + 2], mx, my, mz, u0, um, r, g, b, baseThick, baseFiber);
          this.pushRenderSegment(segCount++, mx, my, mz, pos[i1], pos[i1 + 1], pos[i1 + 2], um, u1, r, g, b, baseThick, baseFiber);
          if (this.hasCameraPos) {
            pushRibbonSegment(pos[i0], pos[i0 + 1], pos[i0 + 2], mx, my, mz, r, g, b, baseThick, baseFiber);
            pushRibbonSegment(mx, my, mz, pos[i1], pos[i1 + 1], pos[i1 + 2], r, g, b, baseThick, baseFiber);
          }
        }
      } else {
        // Hot path for single-color lines (all bots): Catmull-Rom midpoint subdivision removes zig-zag corners
        const rp = this.renderPositions;
        for (let i = 0; i < N - 1 && segCount + 1 < this.maxRenderSegs; i++) {
          const im = Math.max(0, i - 1) * 3;
          const i0 = i * 3;
          const i1 = (i + 1) * 3;
          const i2 = Math.min(N - 1, i + 2) * 3;
          const mx = (-pos[im] + 9 * pos[i0] + 9 * pos[i1] - pos[i2]) * 0.0625;
          const my = (-pos[im + 1] + 9 * pos[i0 + 1] + 9 * pos[i1 + 1] - pos[i2 + 1]) * 0.0625;
          const mz = (-pos[im + 2] + 9 * pos[i0 + 2] + 9 * pos[i1 + 2] - pos[i2 + 2]) * 0.0625;
          let p0 = segCount * 6;
          rp[p0] = pos[i0];
          rp[p0 + 1] = pos[i0 + 1];
          rp[p0 + 2] = pos[i0 + 2];
          rp[p0 + 3] = mx;
          rp[p0 + 4] = my;
          rp[p0 + 5] = mz;
          segCount++;
          p0 = segCount * 6;
          rp[p0] = mx;
          rp[p0 + 1] = my;
          rp[p0 + 2] = mz;
          rp[p0 + 3] = pos[i1];
          rp[p0 + 4] = pos[i1 + 1];
          rp[p0 + 5] = pos[i1 + 2];
          segCount++;
          if (this.hasCameraPos) {
            pushRibbonSegment(pos[i0], pos[i0 + 1], pos[i0 + 2], mx, my, mz, r, g, b, baseThick, baseFiber);
            pushRibbonSegment(mx, my, mz, pos[i1], pos[i1 + 1], pos[i1 + 2], r, g, b, baseThick, baseFiber);
          }
        }
      }
    } else {
      staticDirty = true;
      for (let i = 0; i < N - 1 && segCount + 1 < this.maxRenderSegs; i++) {
        const u0 = i * invSpanCount;
        const u1 = (i + 1) * invSpanCount;
        const um = (u0 + u1) * 0.5;
        const im = Math.max(0, i - 1) * 3;
        const i0 = i * 3;
        const i1 = (i + 1) * 3;
        const i2 = Math.min(N - 1, i + 2) * 3;
        const x0 = pos[i0];
        const y0 = pos[i0 + 1];
        const z0 = pos[i0 + 2];
        const x1 = pos[i1];
        const y1 = pos[i1 + 1];
        const z1 = pos[i1 + 2];
        const mx = (-pos[im] + 9 * x0 + 9 * x1 - pos[i2]) * 0.0625;
        const my = (-pos[im + 1] + 9 * y0 + 9 * y1 - pos[i2 + 1]) * 0.0625;
        const mz = (-pos[im + 2] + 9 * z0 + 9 * z1 - pos[i2 + 2]) * 0.0625;

        for (let half = 0; half < 2; half++) {
          const hu0 = half === 0 ? u0 : um;
          const hu1 = half === 0 ? um : u1;
          const hx0 = half === 0 ? x0 : mx;
          const hy0 = half === 0 ? y0 : my;
          const hz0 = half === 0 ? z0 : mz;
          const hx1 = half === 0 ? mx : x1;
          const hy1 = half === 0 ? my : y1;
          const hz1 = half === 0 ? mz : z1;
          const hSpan = Math.max(1e-6, hu1 - hu0);

          for (let s = 0; s < spans.length && segCount < this.maxRenderSegs; s++) {
            const sp = spans[s];
            const ov0 = Math.max(hu0, sp.uStart);
            const ov1 = Math.min(hu1, sp.uEnd);
            if (ov1 - ov0 <= 1e-5) continue;

            const f0 = (ov0 - hu0) / hSpan;
            const f1 = (ov1 - hu0) / hSpan;
            const ax = hx0 + (hx1 - hx0) * f0;
            const ay = hy0 + (hy1 - hy0) * f0;
            const az = hz0 + (hz1 - hz0) * f0;
            const bx = hx0 + (hx1 - hx0) * f1;
            const by = hy0 + (hy1 - hy0) * f1;
            const bz = hz0 + (hz1 - hz0) * f1;

            _tmpSegColor.setHex(sp.segment.colorHex);
            const r = _tmpSegColor.r;
            const g = _tmpSegColor.g;
            const b = _tmpSegColor.b;

            this.pushRenderSegment(
              segCount++,
              ax,
              ay,
              az,
              bx,
              by,
              bz,
              ov0,
              ov1,
              r,
              g,
              b,
              sp.segment.thickness,
              sp.segment.fiberScale,
            );

            if (this.hasCameraPos && ov0 > 0.002) {
              pushRibbonSegment(
                ax,
                ay,
                az,
                bx,
                by,
                bz,
                r,
                g,
                b,
                sp.segment.thickness,
                sp.segment.fiberScale,
              );
            }
          }
        }
      }
    }

    if (ribCount > 0) {
      this.nearRibbonGeo.setDrawRange(0, ribCount * 6);
      (this.nearRibbonGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.nearRibbonGeo.attributes.aRibColor as THREE.BufferAttribute).needsUpdate = true;
      (this.nearRibbonGeo.attributes.aRibFiber as THREE.BufferAttribute).needsUpdate = true;
      (this.nearRibbonGeo.attributes.aRibUv as THREE.BufferAttribute).needsUpdate = true;
    } else {
      this.nearRibbonGeo.setDrawRange(0, 0);
    }

    this.geometry.setDrawRange(0, segCount * 2);
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (staticDirty) {
      (this.geometry.attributes.aLineU as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.attributes.aSegColor as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.attributes.aSegThickness as THREE.BufferAttribute).needsUpdate = true;
      (this.geometry.attributes.aSegFiberScale as THREE.BufferAttribute).needsUpdate = true;
      this.staticAttrsDirty = false;
    }

    // Position pooled 3D Knot Meshes cleanly at every join parameter u
    for (let k = 0; k < this.knotPool.length; k++) {
      const item = this.knotPool[k];
      if (k < this.activeKnots.length && this.sim.connectedToKite && this.sim.visible) {
        const ks = this.activeKnots[k];
        this.sampleSimAtU(ks.u, _tmpPos);
        this.sampleSimAtU(Math.max(0, ks.u - 0.015), _tmpDirA);
        this.sampleSimAtU(Math.min(1, ks.u + 0.015), _tmpDirB);
        _tmpDirB.sub(_tmpDirA);
        if (_tmpDirB.lengthSq() > 1e-6) {
          _tmpDirB.normalize();
          _tmpKnotQuat.setFromUnitVectors(_tmpUp, _tmpDirB);
          item.group.quaternion.copy(_tmpKnotQuat);
        }
        item.group.position.copy(_tmpPos);
        item.prevMat.color.setHex(ks.prevColorHex);
        item.nextMat.color.setHex(ks.nextColorHex);
        item.coreMat.color.setHex(ks.prevColorHex).lerp(_tmpSegColor.setHex(ks.nextColorHex), 0.5);
        const pulse =
          this.knotAnimAlpha > 0.01
            ? 1.0 + Math.sin(this.knotAnimAlpha * Math.PI) * 0.65
            : 1.0;
        item.group.scale.setScalar(1.35 * pulse);
        item.group.visible = true;
      } else {
        item.group.visible = false;
      }
    }
  }

  private syncVisualState(
    reelExit: { x: number; y: number; z: number },
    kiteAttach: { x: number; y: number; z: number },
  ): void {
    const dx = kiteAttach.x - reelExit.x;
    const dy = kiteAttach.y - reelExit.y;
    const dz = kiteAttach.z - reelExit.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    this.lastForwardDir.x = dx / len;
    this.lastForwardDir.y = dy / len;
    this.lastForwardDir.z = dz / len;

    this.lineMesh.visible = this.sim.visible;
    this.material.opacity = this.sim.opacity;
    this.material.uniforms.uOpacity.value = this.sim.opacity;
    this.nearRibbonMat.uniforms.uOpacity.value = this.sim.opacity;
    this.rebuildRenderGeometry();
  }

  public setVisible(visible: boolean): void {
    this.lineMesh.visible = visible && this.sim.visible;
  }

  public getReelAnchorInfo(): ReelAnchorInfo {
    return {
      exitPosition: { ...this.lastReelExit },
      forwardDir: { ...this.lastForwardDir },
      connectedToKite: this.sim.connectedToKite,
      isRetracting: this.sim.isRetracting,
      isWinding: Math.abs(this.sim.windingSpeed) > 0.1 || this.sim.isRetracting,
      windingDirection: this.sim.windingDirection,
      windingSpeed: this.sim.windingSpeed,
      windingPhase: this.sim.windingPhase,
      tension: this.lastTension,
      remainingLength: this.sim.isRetracting
        ? this.sim.retractRemainingLength
        : this.lastLineLength,
    };
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.nearRibbonGeo.dispose();
    this.nearRibbonMat.dispose();
    this.sharedKnotCoreGeo.dispose();
    this.sharedKnotWrapGeo.dispose();
    this.sharedCollarGeo.dispose();
    this.sharedTailGeo.dispose();
    for (let i = 0; i < this.knotPool.length; i++) {
      this.knotPool[i].prevMat.dispose();
      this.knotPool[i].nextMat.dispose();
      this.knotPool[i].coreMat.dispose();
    }
  }
}

/**
 * Pure Verlet simulation for the severed trailing line piece that remains
 * anchored to a cut kite's bridle knot (cabresto), with length determined by
 * the exact cut position along the original line.
 */
export interface MarimbaTrailingLinePin {
  paramU: number;
  point: { x: number; y: number; z: number };
  strength?: number;
}

export interface DetachedLinePieceData {
  meters: number;
  positions: Float32Array;
  prevPositions: Float32Array;
  nodeCount: number;
  phaseOffset: number;
}

export interface TrailingLineMultiSplitResult {
  keptMeters: number;
  severedMeters: number;
  pieces: DetachedLinePieceData[];
}

function createLineSliceRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class CutTrailingLineSim {
  public readonly nodeCount: number;
  public readonly positions: Float32Array;
  private readonly prevPositions: Float32Array;
  private readonly groundCache: Float32Array;
  private readonly groundCacheX: Float32Array;
  private readonly groundCacheZ: Float32Array;
  private readonly groundCacheValid: Uint8Array;
  public totalLengthMeters = 5.0;
  public initialized = false;
  public phaseOffset = 0;

  constructor(nodeCount = 18, phaseOffset = 0) {
    this.nodeCount = Math.max(6, nodeCount);
    this.positions = new Float32Array(this.nodeCount * 3);
    this.prevPositions = new Float32Array(this.nodeCount * 3);
    this.groundCache = new Float32Array(this.nodeCount);
    this.groundCacheX = new Float32Array(this.nodeCount);
    this.groundCacheZ = new Float32Array(this.nodeCount);
    this.groundCacheValid = new Uint8Array(this.nodeCount);
    this.phaseOffset = phaseOffset;
  }

  /**
   * Initializes the trailing line directly along the original flying line
   * from the bridle knot (param = 1.0, node 0) down to the exact cut point
   * (param = cutParamU, node N-1), avoiding any snap or opponent connection.
   */
  public resetFromLineSlice(
    sourcePos: Float32Array,
    startNode: number,
    sourceNodeCount: number,
    cutParamU: number,
    bridleKnot: { x: number; y: number; z: number },
    trailingLengthMeters: number,
  ): void {
    this.totalLengthMeters = Math.max(0.35, trailingLengthMeters);
    const clampedCut = Math.max(0.05, Math.min(0.95, cutParamU));
    const sourceSpan = Math.max(1, sourceNodeCount - 1 - startNode);
    const N = this.nodeCount;

    for (let i = 0; i < N; i++) {
      const t = i / (N - 1); // 0 = bridle knot, 1 = severed tip
      const srcU = 1.0 - t * (1.0 - clampedCut);
      const fIdx = startNode + srcU * sourceSpan;
      const i0 = Math.max(startNode, Math.min(sourceNodeCount - 2, Math.floor(fIdx)));
      const i1 = Math.min(sourceNodeCount - 1, i0 + 1);
      const alpha = Math.max(0, Math.min(1, fIdx - i0));
      const p0 = i0 * 3;
      const p1 = i1 * 3;

      const x = i === 0 ? bridleKnot.x : sourcePos[p0] + (sourcePos[p1] - sourcePos[p0]) * alpha;
      const y = i === 0 ? bridleKnot.y : sourcePos[p0 + 1] + (sourcePos[p1 + 1] - sourcePos[p0 + 1]) * alpha;
      const z = i === 0 ? bridleKnot.z : sourcePos[p0 + 2] + (sourcePos[p1 + 2] - sourcePos[p0 + 2]) * alpha;
      const idx = i * 3;
      this.positions[idx] = x;
      this.positions[idx + 1] = y;
      this.positions[idx + 2] = z;
      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;
    }

    this.initialized = true;
  }

  public resetHanging(
    bridleKnot: { x: number; y: number; z: number },
    wind: { x: number; y: number; z: number },
    trailingLengthMeters: number,
  ): void {
    this.totalLengthMeters = Math.max(0.35, trailingLengthMeters);
    const wLen = Math.hypot(wind.x, wind.z) || 1;
    const dx = (wind.x / wLen) * 0.45;
    const dz = (wind.z / wLen) * 0.45;
    const N = this.nodeCount;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const dist = t * this.totalLengthMeters;
      const x = bridleKnot.x - dx * dist * 0.35;
      const y = bridleKnot.y - dist * 0.86;
      const z = bridleKnot.z - dz * dist * 0.35;
      const idx = i * 3;
      this.positions[idx] = x;
      this.positions[idx + 1] = y;
      this.positions[idx + 2] = z;
      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;
    }
    this.initialized = true;
  }

  private sampleVec3(arr: Float32Array, count: number, u: number): { x: number; y: number; z: number } {
    const span = Math.max(1, count - 1);
    const f = Math.max(0, Math.min(1, u)) * span;
    const i0 = Math.min(span, Math.floor(f));
    const i1 = Math.min(span, i0 + 1);
    const t = f - i0;
    const p0 = i0 * 3;
    const p1 = i1 * 3;
    return {
      x: arr[p0] + (arr[p1] - arr[p0]) * t,
      y: arr[p0 + 1] + (arr[p1 + 1] - arr[p0 + 1]) * t,
      z: arr[p0 + 2] + (arr[p1 + 2] - arr[p0 + 2]) * t,
    };
  }

  /**
   * Splits the trailing line at its real contact parameter `paramU` (0 = bridle knot, 1 = tip)
   * and breaks the severed outer span into multiple independent physical pieces.
   */
  public splitIntoPieces(
    paramU: number,
    shearDir?: { x: number; y: number; z: number } | null,
    seedOffset = 0,
  ): TrailingLineMultiSplitResult | null {
    if (!this.initialized || this.totalLengthMeters < 0.35 || this.nodeCount < 4) {
      return null;
    }

    const oldPos = new Float32Array(this.positions);
    const oldPrev = new Float32Array(this.prevPositions);
    const oldCount = this.nodeCount;
    const oldTotal = this.totalLengthMeters;

    const rawCutU = Number.isFinite(paramU) ? Math.max(0.03, Math.min(0.94, paramU)) : 0.5;
    const candidateKept = oldTotal * rawCutU;
    const fullDetach = candidateKept < 0.35 || rawCutU <= 0.08 || oldTotal < 0.72;
    const cutU = fullDetach ? 0.0 : Math.min(0.92, candidateKept / oldTotal);

    const keptMeters = fullDetach
      ? 0
      : Math.min(oldTotal - 0.25, Math.max(0.35, oldTotal * cutU));
    const severedMeters = Math.max(0, oldTotal - keptMeters);

    const pieceCount = 1;

    const rng = createLineSliceRng(Math.round(this.phaseOffset * 1000) + seedOffset * 7919 + 421);
    const weights: number[] = [];
    let weightSum = 0;
    for (let p = 0; p < pieceCount; p++) {
      const w = 0.76 + rng() * 0.48;
      weights.push(w);
      weightSum += w;
    }

    const sxRaw = shearDir?.x ?? 0.7;
    const szRaw = shearDir?.z ?? 0.7;
    const sLen = Math.hypot(sxRaw, szRaw) || 1;
    const dirX = sxRaw / sLen;
    const dirZ = szRaw / sLen;
    const perpX = -dirZ;
    const perpZ = dirX;

    const refDt = 0.016;
    const pieces: DetachedLinePieceData[] = [];
    let uCursor = cutU;
    const severedSpanU = 1.0 - cutU;

    for (let p = 0; p < pieceCount; p++) {
      const frac = weights[p] / weightSum;
      const uNext = p === pieceCount - 1 ? 1.0 : Math.min(1.0, uCursor + severedSpanU * frac);
      const pieceSpanU = Math.max(1e-4, uNext - uCursor);
      const pieceMeters = Math.max(0.15, severedMeters * frac);
      const dstCount = Math.max(6, Math.min(18, Math.round(pieceMeters / 0.35) + 1));
      const dstPos = new Float32Array(dstCount * 3);
      const dstPrev = new Float32Array(dstCount * 3);

      const sideSign = p % 2 === 0 ? 1 : -1;
      const scatter = 0.9 + p * 0.45 + rng() * 0.45;
      const sepVx = dirX * (0.45 + p * 0.28) + perpX * sideSign * scatter;
      const sepVy = -0.45 - p * 0.32 + (rng() - 0.5) * 0.5;
      const sepVz = dirZ * (0.45 + p * 0.28) + perpZ * sideSign * scatter;

      for (let i = 0; i < dstCount; i++) {
        const localU = i / (dstCount - 1);
        const srcU = uCursor + localU * pieceSpanU;
        const pt = this.sampleVec3(oldPos, oldCount, srcU);
        const pv = this.sampleVec3(oldPrev, oldCount, srcU);
        const idx = i * 3;
        dstPos[idx] = pt.x;
        dstPos[idx + 1] = pt.y;
        dstPos[idx + 2] = pt.z;
        dstPrev[idx] = pv.x - sepVx * refDt;
        dstPrev[idx + 1] = pv.y - sepVy * refDt;
        dstPrev[idx + 2] = pv.z - sepVz * refDt;
      }

      pieces.push({
        meters: pieceMeters,
        positions: dstPos,
        prevPositions: dstPrev,
        nodeCount: dstCount,
        phaseOffset: this.phaseOffset + p * 1.73 + rng() * 2.1,
      });
      uCursor = uNext;
    }

    if (fullDetach) {
      this.totalLengthMeters = 0;
      this.initialized = false;
      this.groundCacheValid.fill(0);
    } else {
      for (let i = 0; i < this.nodeCount; i++) {
        const localU = i / (this.nodeCount - 1);
        const srcU = localU * cutU;
        const pt = this.sampleVec3(oldPos, oldCount, srcU);
        const pv = this.sampleVec3(oldPrev, oldCount, srcU);
        const idx = i * 3;
        this.positions[idx] = pt.x;
        this.positions[idx + 1] = pt.y;
        this.positions[idx + 2] = pt.z;
        this.prevPositions[idx] = pv.x;
        this.prevPositions[idx + 1] = pv.y;
        this.prevPositions[idx + 2] = pv.z;
      }
      this.totalLengthMeters = keptMeters;
      this.groundCacheValid.fill(0);
      this.initialized = true;
    }

    return {
      keptMeters,
      severedMeters,
      pieces,
    };
  }

  public syncPrevPositions(): void {
    this.prevPositions.set(this.positions);
  }

  public step(
    bridleKnot: { x: number; y: number; z: number },
    wind: { x: number; y: number; z: number },
    elapsedTime: number,
    rawDt: number,
    groundHeightFn: (x: number, z: number) => number,
    kiteLanded = false,
    branchPin: { x: number; y: number; z: number } | null = null,
    marimbaHookPin: MarimbaTrailingLinePin | null = null,
    obstacleIndex: WorldObstacleSnagIndex | null = null,
    emboloIntensity = 0,
    emboloSpinDir = 1,
  ): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    if (dt <= 0) return;
    if (!this.initialized) {
      if (this.totalLengthMeters <= 0.05) return;
      this.resetHanging(bridleKnot, wind, this.totalLengthMeters);
      return;
    }

    const N = this.nodeCount;
    const segLen = Math.max(0.018, this.totalLengthMeters / (N - 1));
    const branchNode = branchPin ? Math.max(1, Math.min(N - 3, Math.floor((N - 1) * 0.42))) : -1;
    let marimbaNode0 = -1;
    let marimbaNode1 = -1;
    let marimbaAlpha = 0;
    let marimbaStrength = 0;
    if (marimbaHookPin && N >= 2) {
      const clampedU = Math.max(0, Math.min(1, marimbaHookPin.paramU));
      const fNode = clampedU * (N - 1);
      marimbaNode0 = Math.min(N - 2, Math.max(1, Math.floor(fNode)));
      marimbaNode1 = Math.min(N - 1, marimbaNode0 + 1);
      marimbaAlpha = Math.max(0, Math.min(1, fNode - marimbaNode0));
      marimbaStrength = Math.max(0.1, Math.min(0.95, marimbaHookPin.strength ?? 0.68));
    }

    // Pin node 0 strictly to the kite's bridle knot
    this.positions[0] = bridleKnot.x;
    this.positions[1] = bridleKnot.y;
    this.positions[2] = bridleKnot.z;
    this.prevPositions[0] = bridleKnot.x;
    this.prevPositions[1] = bridleKnot.y;
    this.prevPositions[2] = bridleKnot.z;

    const flutterScale = kiteLanded ? 0.10 : 1.0;
    const airHorizDamp = Math.exp(-3.2 * dt);
    const airVertDamp = Math.exp(-0.55 * dt);
    const groundDamp = Math.exp(-12.0 * dt);

    const lenScale = Math.min(1.42, 0.78 + this.totalLengthMeters * 0.022);
    const waveFreq = this.totalLengthMeters < 10 ? 4.8 : 3.4;

    for (let i = 1; i < N; i++) {
      const u = i / (N - 1);
      const idx = i * 3;
      const x = this.positions[idx];
      const y = this.positions[idx + 1];
      const z = this.positions[idx + 2];

      let baseGy: number;
      if (this.groundCacheValid[i] === 1) {
        const clearance = y - this.groundCache[i];
        const thresh = clearance > 10.0 ? 2.5 : clearance > 2.0 ? 0.5 : 0.02;
        if (Math.abs(x - this.groundCacheX[i]) <= thresh && Math.abs(z - this.groundCacheZ[i]) <= thresh) {
          baseGy = this.groundCache[i];
        } else {
          baseGy = groundHeightFn(x, z);
          this.groundCache[i] = baseGy;
          this.groundCacheX[i] = x;
          this.groundCacheZ[i] = z;
        }
      } else {
        baseGy = groundHeightFn(x, z);
        this.groundCache[i] = baseGy;
        this.groundCacheX[i] = x;
        this.groundCacheZ[i] = z;
        this.groundCacheValid[i] = 1;
      }

      const minGroundY = baseGy + 0.045;
      const onGround = y <= minGroundY + 0.04;
      let inCaneStalks = false;
      if (
        !onGround &&
        x >= CANAVIAL_BOUNDS.minX &&
        x <= CANAVIAL_BOUNDS.maxX &&
        z >= CANAVIAL_BOUNDS.minZ &&
        z <= CANAVIAL_BOUNDS.maxZ
      ) {
        const cane = getCaneVegetationAt(x, z);
        if (cane.inCane && y < baseGy + cane.heightM) {
          inCaneStalks = true;
        }
      }
      const horizDamp = onGround ? groundDamp : inCaneStalks ? groundDamp : airHorizDamp;
      const vertDamp = onGround ? 0.2 : inCaneStalks ? 0.55 : airVertDamp;
      const nodeFlutter = onGround
        ? 0.05 * flutterScale
        : inCaneStalks
          ? 0.18 * flutterScale
          : flutterScale;

      const vx = (x - this.prevPositions[idx]) * horizDamp;
      const vy = (y - this.prevPositions[idx + 1]) * vertDamp;
      const vz = (z - this.prevPositions[idx + 2]) * horizDamp;

      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;

      const wave =
        Math.sin(elapsedTime * waveFreq - u * 4.2 + this.phaseOffset) * 0.38 * u * nodeFlutter * lenScale;
      const crossWave =
        Math.cos(elapsedTime * (waveFreq * 0.76) - u * 3.1 + this.phaseOffset * 0.7) * 0.28 * u * nodeFlutter * lenScale;

      const windDrag = (0.34 + 0.14 * Math.min(1, this.totalLengthMeters / 22)) * nodeFlutter;
      let emboloAx = 0;
      let emboloAz = 0;
      if (!kiteLanded && !onGround && emboloIntensity > 0.02 && i <= 7) {
        const rx = x - bridleKnot.x;
        const rz = z - bridleKnot.z;
        const rLen = Math.hypot(rx, rz) || 1;
        const falloff = 1 - (i - 1) / 7;
        const swirl = 2.1 * emboloIntensity * falloff;
        emboloAx = (-rz / rLen) * swirl * emboloSpinDir - (rx / rLen) * 0.45 * emboloIntensity * falloff;
        emboloAz = (rx / rLen) * swirl * emboloSpinDir - (rz / rLen) * 0.45 * emboloIntensity * falloff;
      }
      const ax = wind.x * windDrag + wave + emboloAx;
      const ay = -11.2 + wind.y * 0.18 * nodeFlutter;
      const az = wind.z * windDrag + crossWave + emboloAz;

      this.positions[idx] = x + vx + ax * dt * dt;
      this.positions[idx + 1] = y + vy + ay * dt * dt;
      this.positions[idx + 2] = z + vz + az * dt * dt;
    }

    this.groundCache[0] = groundHeightFn(bridleKnot.x, bridleKnot.z);
    this.groundCacheX[0] = bridleKnot.x;
    this.groundCacheZ[0] = bridleKnot.z;
    this.groundCacheValid[0] = 1;

    const segLenSq = segLen * segLen;
    for (let iter = 0; iter < 8; iter++) {
      this.positions[0] = bridleKnot.x;
      this.positions[1] = bridleKnot.y;
      this.positions[2] = bridleKnot.z;
      if (branchPin && branchNode >= 1) {
        const bi = branchNode * 3;
        this.positions[bi] += (branchPin.x - this.positions[bi]) * 0.55;
        this.positions[bi + 1] += (branchPin.y - this.positions[bi + 1]) * 0.55;
        this.positions[bi + 2] += (branchPin.z - this.positions[bi + 2]) * 0.55;
      }
      if (marimbaHookPin && marimbaNode0 >= 1) {
        const w0 = (1 - marimbaAlpha) * marimbaStrength;
        const w1 = marimbaAlpha * marimbaStrength;
        const m0 = marimbaNode0 * 3;
        const m1 = marimbaNode1 * 3;
        this.positions[m0] += (marimbaHookPin.point.x - this.positions[m0]) * w0;
        this.positions[m0 + 1] += (marimbaHookPin.point.y - this.positions[m0 + 1]) * w0;
        this.positions[m0 + 2] += (marimbaHookPin.point.z - this.positions[m0 + 2]) * w0;
        if (w1 > 0.001) {
          this.positions[m1] += (marimbaHookPin.point.x - this.positions[m1]) * w1;
          this.positions[m1 + 1] += (marimbaHookPin.point.y - this.positions[m1 + 1]) * w1;
          this.positions[m1 + 2] += (marimbaHookPin.point.z - this.positions[m1 + 2]) * w1;
        }
      }

      for (let i = 0; i < N - 1; i++) {
        const i0 = i * 3;
        const i1 = (i + 1) * 3;
        const dx = this.positions[i1] - this.positions[i0];
        const dy = this.positions[i1 + 1] - this.positions[i0 + 1];
        const dz = this.positions[i1 + 2] - this.positions[i0 + 2];
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > segLenSq) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const diff = (dist - segLen) / dist;
          if (i === 0) {
            this.positions[i1] -= dx * diff;
            this.positions[i1 + 1] -= dy * diff;
            this.positions[i1 + 2] -= dz * diff;
          } else {
            this.positions[i0] += dx * diff * 0.5;
            this.positions[i0 + 1] += dy * diff * 0.5;
            this.positions[i0 + 2] += dz * diff * 0.5;
            this.positions[i1] -= dx * diff * 0.5;
            this.positions[i1 + 1] -= dy * diff * 0.5;
            this.positions[i1 + 2] -= dz * diff * 0.5;
          }
        }
      }
      if (obstacleIndex && (iter === 3 || iter === 6)) {
        obstacleIndex.resolvePolylineObstacleSliding(this.positions, null, 0, N, 0.05, {
          pinStart: true,
          pinEnd: false,
          includeWires: true,
          includeLowWalls: true,
          groundYs: this.groundCache,
          groundMinOffset: 0.045,
        });
      }
    }

    if (obstacleIndex) {
      obstacleIndex.resolvePolylineObstacleSliding(
        this.positions,
        this.prevPositions,
        0,
        N,
        0.05,
        {
          pinStart: true,
          pinEnd: false,
          includeWires: true,
          includeLowWalls: true,
          tangentialFriction: 0.025,
          groundYs: this.groundCache,
          groundMinOffset: 0.045,
        },
      );
    }

    for (let i = 1; i < N; i++) {
      const idx = i * 3;
      const ny = this.positions[idx + 1];
      const cachedGy = this.groundCache[i];
      if (ny > cachedGy + 3.0) continue;
      const nx = this.positions[idx];
      const nz = this.positions[idx + 2];
      const gy =
        Math.abs(nx - this.groundCacheX[i]) < 0.02 && Math.abs(nz - this.groundCacheZ[i]) < 0.02
          ? cachedGy
          : groundHeightFn(nx, nz);
      this.groundCache[i] = gy;
      this.groundCacheX[i] = nx;
      this.groundCacheZ[i] = nz;
      const minY = gy + 0.045;
      if (ny < minY) {
        this.positions[idx + 1] = minY;
        this.prevPositions[idx + 1] = minY;
      }
    }
  }
}

function createFineThreadRibbonVisual(
  maxSegs: number,
  colorHex: number,
  opacity: number,
  thickness: number,
  fiberScale: number,
): {
  positions: Float32Array;
  uvs: Float32Array;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  mesh: THREE.Mesh;
  maxSegs: number;
  thickness: number;
} {
  const maxVerts = maxSegs * 4;
  const indices = new Uint16Array(maxSegs * 6);
  for (let s = 0; s < maxSegs; s++) {
    const v0 = s * 4;
    const i0 = s * 6;
    indices[i0] = v0;
    indices[i0 + 1] = v0 + 1;
    indices[i0 + 2] = v0 + 2;
    indices[i0 + 3] = v0 + 1;
    indices[i0 + 4] = v0 + 3;
    indices[i0 + 5] = v0 + 2;
  }
  const positions = new Float32Array(maxVerts * 3);
  const uvs = new Float32Array(maxVerts * 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aRibUv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.setDrawRange(0, 0);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uFiber: { value: fiberScale },
    },
    vertexShader: `
      attribute vec2 aRibUv;
      varying vec2 vUv;
      varying float vDist;
      varying vec3 vWorldPos;
      void main() {
        vUv = aRibUv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFiber;
      varying vec2 vUv;
      varying float vDist;
      varying vec3 vWorldPos;
      void main() {
        float centerMask = 1.0 - smoothstep(0.14, 0.92, abs(vUv.x * 2.0 - 1.0));
        float closeMask = smoothstep(14.0, 0.9, vDist);
        float twist = 0.90 + 0.10 * closeMask * sin((vWorldPos.x * 210.0 + vWorldPos.y * 260.0 + vWorldPos.z * 210.0) * uFiber + vUv.x * 3.14159);
        float nearToMidAlpha = mix(0.36, 0.13, smoothstep(2.0, 95.0, vDist));
        float farFade = 1.0 - smoothstep(140.0, 390.0, vDist);
        float alpha = centerMask * nearToMidAlpha * farFade * uOpacity;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(uColor * twist, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { positions, uvs, geo, mat, mesh, maxSegs, thickness };
}

function updateFineThreadRibbonFromPolyline(
  ribbon: ReturnType<typeof createFineThreadRibbonVisual>,
  polyline: Float32Array,
  nodeCount: number,
  cameraPos?: { x: number; y: number; z: number } | null,
): void {
  if (!cameraPos || nodeCount < 2) {
    ribbon.geo.setDrawRange(0, 0);
    ribbon.mesh.visible = false;
    return;
  }
  const segTotal = Math.min(ribbon.maxSegs, nodeCount - 1);
  let ribCount = 0;
  for (let i = 0; i < segTotal; i++) {
    const i0 = i * 3;
    const i1 = (i + 1) * 3;
    const ax = polyline[i0];
    const ay = polyline[i0 + 1];
    const az = polyline[i0 + 2];
    const bx = polyline[i1];
    const by = polyline[i1 + 1];
    const bz = polyline[i1 + 2];
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    const mz = (az + bz) * 0.5;
    const distCam = Math.hypot(mx - cameraPos.x, my - cameraPos.y, mz - cameraPos.z);
    if (distCam >= 380.0 || distCam < 0.02) continue;
    _tmpDirA.set(bx - ax, by - ay, bz - az);
    const segLen = _tmpDirA.length();
    if (segLen <= 1e-4) continue;
    _tmpDirA.divideScalar(segLen);
    _tmpDirB.set(cameraPos.x - mx, cameraPos.y - my, cameraPos.z - mz).divideScalar(distCam);
    _tmpPos.crossVectors(_tmpDirA, _tmpDirB);
    if (_tmpPos.lengthSq() < 1e-6) {
      _tmpPos.set(1, 0, 0);
    } else {
      _tmpPos.normalize();
    }
    const halfW = Math.max(0.00062, Math.min(0.0068, 0.00026 * distCam + 0.00038)) * (0.60 + 0.24 * ribbon.thickness);
    const ox = _tmpPos.x * halfW;
    const oy = _tmpPos.y * halfW;
    const oz = _tmpPos.z * halfW;

    const vBase = ribCount * 4;
    const pBase = vBase * 3;
    const uvBase = vBase * 2;
    ribbon.positions[pBase] = ax - ox;
    ribbon.positions[pBase + 1] = ay - oy;
    ribbon.positions[pBase + 2] = az - oz;
    ribbon.positions[pBase + 3] = ax + ox;
    ribbon.positions[pBase + 4] = ay + oy;
    ribbon.positions[pBase + 5] = az + oz;
    ribbon.positions[pBase + 6] = bx - ox;
    ribbon.positions[pBase + 7] = by - oy;
    ribbon.positions[pBase + 8] = bz - oz;
    ribbon.positions[pBase + 9] = bx + ox;
    ribbon.positions[pBase + 10] = by + oy;
    ribbon.positions[pBase + 11] = bz + oz;

    ribbon.uvs[uvBase] = 0;
    ribbon.uvs[uvBase + 1] = 0;
    ribbon.uvs[uvBase + 2] = 1;
    ribbon.uvs[uvBase + 3] = 0;
    ribbon.uvs[uvBase + 4] = 0;
    ribbon.uvs[uvBase + 5] = 1;
    ribbon.uvs[uvBase + 6] = 1;
    ribbon.uvs[uvBase + 7] = 1;
    ribCount++;
  }
  if (ribCount > 0) {
    ribbon.mesh.visible = true;
    ribbon.geo.setDrawRange(0, ribCount * 6);
    (ribbon.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (ribbon.geo.attributes.aRibUv as THREE.BufferAttribute).needsUpdate = true;
  } else {
    ribbon.mesh.visible = false;
    ribbon.geo.setDrawRange(0, 0);
  }
}

/**
 * Three.js visual controller for the severed line segment carried by a cut kite.
 */
export class KiteTrailingLine {
  public readonly sim: CutTrailingLineSim;
  public readonly geometry: THREE.BufferGeometry;
  public readonly material: DelicateThreadMaterial;
  public readonly lineMesh: THREE.Line;
  private readonly visualOpts: KiteThreadVisualOptions;
  private readonly ribbonVisual: ReturnType<typeof createFineThreadRibbonVisual>;

  constructor(nodeCount = 18, phaseOffset = 0, visualOpts: KiteThreadVisualOptions = {}) {
    this.visualOpts = { ...visualOpts };
    this.sim = new CutTrailingLineSim(nodeCount, phaseOffset);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.sim.positions, 3),
    );
    const colorHex = visualOpts.color ?? 0xf1f5fa;
    const opacity = visualOpts.opacity ?? 1.0;
    const thickness = visualOpts.thickness ?? 1.0;
    const fiberScale = visualOpts.fiberScale ?? 1.0;
    this.material = createDelicateThreadMaterial({
      color: colorHex,
      opacity,
      nearAlpha: visualOpts.nearAlpha ?? 0.38,
      farAlpha: visualOpts.farAlpha ?? 0.22,
      attenRate: visualOpts.attenRate ?? 0.038,
      thickness,
      fiberScale,
    });
    this.lineMesh = new THREE.Line(this.geometry, this.material);
    this.lineMesh.name = 'cut_kite_trailing_line';
    this.lineMesh.frustumCulled = false;

    this.ribbonVisual = createFineThreadRibbonVisual(
      Math.max(12, this.sim.nodeCount - 1),
      colorHex,
      opacity,
      thickness,
      fiberScale,
    );
    this.ribbonVisual.mesh.name = 'cut_kite_trailing_ribbon';
    this.lineMesh.add(this.ribbonVisual.mesh);
  }

  public resetFromLineSlice(
    sourcePos: Float32Array,
    startNode: number,
    sourceNodeCount: number,
    cutParamU: number,
    bridleKnot: { x: number; y: number; z: number },
    trailingLengthMeters: number,
  ): void {
    this.lineMesh.visible = true;
    this.sim.resetFromLineSlice(
      sourcePos,
      startNode,
      sourceNodeCount,
      cutParamU,
      bridleKnot,
      trailingLengthMeters,
    );
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public resetHanging(
    bridleKnot: { x: number; y: number; z: number },
    wind: { x: number; y: number; z: number },
    trailingLengthMeters: number,
  ): void {
    this.lineMesh.visible = true;
    this.sim.resetHanging(bridleKnot, wind, trailingLengthMeters);
    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public splitIntoPieces(
    paramU: number,
    shearDir?: { x: number; y: number; z: number } | null,
    seedOffset = 0,
  ): TrailingLineMultiSplitResult | null {
    const res = this.sim.splitIntoPieces(paramU, shearDir, seedOffset);
    if (!res) return null;
    if (res.keptMeters <= 0.05 || !this.sim.initialized) {
      this.lineMesh.visible = false;
      this.ribbonVisual.mesh.visible = false;
    } else {
      this.lineMesh.visible = true;
      (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    return res;
  }

  public createDetachedPiece(
    piece: DetachedLinePieceData,
    pieceMeta?: { id?: string; lineId?: string; colorHex?: number },
  ): DetachedLinePieceEntity {
    return new DetachedLinePieceEntity(piece, this.visualOpts, pieceMeta);
  }

  public update(
    bridleKnot: { x: number; y: number; z: number },
    wind: { x: number; y: number; z: number },
    elapsedTime: number,
    dt: number,
    groundHeightFn: (x: number, z: number) => number,
    kiteLanded = false,
    branchPin: { x: number; y: number; z: number } | null = null,
    skipVisualUpload = false,
    marimbaHookPin: MarimbaTrailingLinePin | null = null,
    cameraPos: { x: number; y: number; z: number } | null = null,
    obstacleIndex: WorldObstacleSnagIndex | null = null,
    emboloIntensity = 0,
    emboloSpinDir = 1,
  ): void {
    if (!this.sim.initialized && this.sim.totalLengthMeters <= 0.05) {
      this.lineMesh.visible = false;
      this.ribbonVisual.mesh.visible = false;
      return;
    }
    this.sim.step(
      bridleKnot,
      wind,
      elapsedTime,
      dt,
      groundHeightFn,
      kiteLanded,
      branchPin,
      marimbaHookPin,
      obstacleIndex,
      emboloIntensity,
      emboloSpinDir,
    );
    if (!skipVisualUpload && this.lineMesh.visible) {
      (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      updateFineThreadRibbonFromPolyline(
        this.ribbonVisual,
        this.sim.positions,
        this.sim.nodeCount,
        cameraPos,
      );
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.ribbonVisual.geo.dispose();
    this.ribbonVisual.mat.dispose();
  }
}

let detachedLinePieceSeq = 0;

/**
 * Independent free-falling severed line segment created when slicing a cut kite's line.
 * Neither endpoint is pinned; each piece reacts to gravity, wind drag, ground contact,
 * and optional hooking onto another kite's line (aparo).
 */
export class DetachedLinePieceEntity {
  public readonly id: string;
  public lineId: string;
  public colorHex: number;
  public readonly nodeCount: number;
  public readonly totalLengthMeters: number;
  public readonly positions: Float32Array;
  private readonly prevPositions: Float32Array;
  private readonly phaseOffset: number;
  public readonly geometry: THREE.BufferGeometry;
  public readonly material: DelicateThreadMaterial;
  public readonly lineMesh: THREE.Line;
  public hasLanded = false;
  public collected = false;
  public hookedById: string | null = null;
  public hookParamPiece = 0.5;
  public hookParamLine = 0.5;
  public hookElapsed = 0;
  public sliceStress = 0;
  public unhookableById: string | null = null;
  public unhookableRemainingSec = 0;
  public ageAfterLanding = 0;
  private readonly visualOpts: KiteThreadVisualOptions;
  private readonly ribbonVisual: ReturnType<typeof createFineThreadRibbonVisual>;

  constructor(
    piece: DetachedLinePieceData,
    visualOpts: KiteThreadVisualOptions = {},
    pieceMeta?: { id?: string; lineId?: string; colorHex?: number },
  ) {
    detachedLinePieceSeq += 1;
    this.id = pieceMeta?.id ?? `detached-line-${detachedLinePieceSeq}`;
    this.lineId = pieceMeta?.lineId ?? 'linha-zorvex';
    this.colorHex = pieceMeta?.colorHex ?? visualOpts.color ?? 0xf1f5fa;
    this.visualOpts = { ...visualOpts, color: this.colorHex };
    this.nodeCount = Math.max(4, piece.nodeCount);
    this.totalLengthMeters = Math.max(0.15, piece.meters);
    this.positions = new Float32Array(piece.positions);
    this.prevPositions = new Float32Array(piece.prevPositions);
    this.phaseOffset = piece.phaseOffset;

    const opacity = visualOpts.opacity ?? 1.0;
    const thickness = visualOpts.thickness ?? 1.0;
    const fiberScale = visualOpts.fiberScale ?? 1.0;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = createDelicateThreadMaterial({
      color: this.colorHex,
      opacity,
      nearAlpha: visualOpts.nearAlpha ?? 0.38,
      farAlpha: visualOpts.farAlpha ?? 0.22,
      attenRate: visualOpts.attenRate ?? 0.038,
      thickness,
      fiberScale,
    });
    this.lineMesh = new THREE.Line(this.geometry, this.material);
    this.lineMesh.name = 'detached_line_piece';
    this.lineMesh.frustumCulled = false;

    this.ribbonVisual = createFineThreadRibbonVisual(
      Math.max(6, this.nodeCount - 1),
      this.colorHex,
      opacity,
      thickness,
      fiberScale,
    );
    this.ribbonVisual.mesh.name = 'detached_line_piece_ribbon';
    this.lineMesh.add(this.ribbonVisual.mesh);
  }

  public getHeadPosition(): { x: number; y: number; z: number } {
    return {
      x: this.positions[0] ?? 0,
      y: this.positions[1] ?? 0,
      z: this.positions[2] ?? 0,
    };
  }

  private sampleVec3(arr: Float32Array, count: number, u: number): { x: number; y: number; z: number } {
    const span = Math.max(1, count - 1);
    const f = Math.max(0, Math.min(1, u)) * span;
    const i0 = Math.min(span, Math.floor(f));
    const i1 = Math.min(span, i0 + 1);
    const t = f - i0;
    const p0 = i0 * 3;
    const p1 = i1 * 3;
    return {
      x: arr[p0] + (arr[p1] - arr[p0]) * t,
      y: arr[p0 + 1] + (arr[p1 + 1] - arr[p0 + 1]) * t,
      z: arr[p0 + 2] + (arr[p1 + 2] - arr[p0 + 2]) * t,
    };
  }

  /**
   * Further slices a falling detached line piece around `paramU` into multiple smaller
   * physical pieces whose lengths sum cleanly to `totalLengthMeters` (zero meter inflation).
   */
  public splitAtParamIntoPieces(
    paramU: number,
    shearDir?: { x: number; y: number; z: number } | null,
    seedOffset = 0,
  ): DetachedLinePieceEntity[] | null {
    if (this.collected || this.totalLengthMeters < 0.85 || this.nodeCount < 4) {
      return null;
    }

    const pieceCount = 2;
    const rng = createLineSliceRng(Math.round(this.phaseOffset * 1000) + seedOffset * 7919 + 811);
    const cutU = Math.max(0.15, Math.min(0.85, Number.isFinite(paramU) ? paramU : 0.5));
    const fracs = [cutU, 1.0 - cutU];

    const sxRaw = shearDir?.x ?? 0.7;
    const szRaw = shearDir?.z ?? 0.7;
    const sLen = Math.hypot(sxRaw, szRaw) || 1;
    const dirX = sxRaw / sLen;
    const dirZ = szRaw / sLen;
    const perpX = -dirZ;
    const perpZ = dirX;

    const refDt = 0.016;
    const result: DetachedLinePieceEntity[] = [];
    let uCursor = 0;

    for (let p = 0; p < pieceCount; p++) {
      const frac = fracs[p];
      const uNext = p === pieceCount - 1 ? 1.0 : cutU;
      const spanU = Math.max(1e-4, uNext - uCursor);
      const pieceMeters = this.totalLengthMeters * frac;
      const dstCount = Math.max(4, Math.min(18, Math.round(pieceMeters / 0.35) + 1));
      const dstPos = new Float32Array(dstCount * 3);
      const dstPrev = new Float32Array(dstCount * 3);

      const dirSign = p === 0 ? -1 : 1;
      const sideSign = p % 2 === 0 ? 1 : -1;
      const scatter = 0.8 + p * 0.35 + rng() * 0.4;
      const sepVx = dirX * (0.45 * dirSign) + perpX * sideSign * scatter;
      const sepVy = -0.35 - p * 0.25 + (rng() - 0.5) * 0.4;
      const sepVz = dirZ * (0.45 * dirSign) + perpZ * sideSign * scatter;

      for (let i = 0; i < dstCount; i++) {
        const localU = i / (dstCount - 1);
        const srcU = uCursor + localU * spanU;
        const pt = this.sampleVec3(this.positions, this.nodeCount, srcU);
        const pv = this.sampleVec3(this.prevPositions, this.nodeCount, srcU);
        const idx = i * 3;
        dstPos[idx] = pt.x;
        dstPos[idx + 1] = pt.y;
        dstPos[idx + 2] = pt.z;
        dstPrev[idx] = pv.x - sepVx * refDt;
        dstPrev[idx + 1] = pv.y - sepVy * refDt;
        dstPrev[idx + 2] = pv.z - sepVz * refDt;
      }

      result.push(
        new DetachedLinePieceEntity(
          {
            meters: pieceMeters,
            positions: dstPos,
            prevPositions: dstPrev,
            nodeCount: dstCount,
            phaseOffset: this.phaseOffset + p * 1.47 + rng() * 1.9,
          },
          this.visualOpts,
          { lineId: this.lineId, colorHex: this.colorHex },
        ),
      );
      uCursor = uNext;
    }

    return result;
  }

  public update(
    wind: { x: number; y: number; z: number },
    elapsedTime: number,
    rawDt: number,
    groundHeightFn: (x: number, z: number) => number,
    skipVisualUpload = false,
    hookPin: { point: { x: number; y: number; z: number }; paramU: number } | null = null,
    cameraPos: { x: number; y: number; z: number } | null = null,
    obstacleIndex: WorldObstacleSnagIndex | null = null,
  ): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    if (dt <= 0) return;

    if (this.unhookableRemainingSec > 0) {
      this.unhookableRemainingSec = Math.max(0, this.unhookableRemainingSec - dt);
      if (this.unhookableRemainingSec <= 0) {
        this.unhookableById = null;
      }
    }

    if (hookPin) {
      this.hasLanded = false;
      this.ageAfterLanding = 0;
    } else if (this.hasLanded && this.ageAfterLanding > 0.85) {
      this.ageAfterLanding += dt;
      return;
    }

    const N = this.nodeCount;
    const segLen = Math.max(0.025, this.totalLengthMeters / (N - 1));
    const airHorizDamp = Math.exp(-2.8 * dt);
    const airVertDamp = Math.exp(-0.52 * dt);
    const groundDamp = Math.exp(-12.0 * dt);
    const windDrag = 0.42 + 0.16 * Math.min(1, this.totalLengthMeters / 6);

    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const idx = i * 3;
      const x = this.positions[idx];
      const y = this.positions[idx + 1];
      const z = this.positions[idx + 2];

      const gy = groundHeightFn(x, z);
      const floorY = gy + 0.035;
      const onGround = !hookPin && y <= floorY + 0.04;
      let inCane = false;
      if (
        !onGround &&
        x >= CANAVIAL_BOUNDS.minX &&
        x <= CANAVIAL_BOUNDS.maxX &&
        z >= CANAVIAL_BOUNDS.minZ &&
        z <= CANAVIAL_BOUNDS.maxZ
      ) {
        const cane = getCaneVegetationAt(x, z);
        if (cane.inCane && y < gy + cane.heightM) {
          inCane = true;
        }
      }

      const hDamp = onGround || inCane ? groundDamp : airHorizDamp;
      const vDamp = onGround ? 0.18 : inCane ? 0.5 : airVertDamp;
      const flutter = onGround ? 0.04 : inCane ? 0.2 : 1.0;

      const vx = (x - this.prevPositions[idx]) * hDamp;
      const vy = (y - this.prevPositions[idx + 1]) * vDamp;
      const vz = (z - this.prevPositions[idx + 2]) * hDamp;

      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;

      const wave = Math.sin(elapsedTime * 3.8 + u * 4.5 + this.phaseOffset) * 0.48 * flutter;
      const cross = Math.cos(elapsedTime * 2.9 - u * 3.4 + this.phaseOffset * 0.7) * 0.36 * flutter;

      const ax = wind.x * windDrag * flutter + wave;
      const ay = (onGround ? 0 : -7.4) + wind.y * 0.22 * flutter;
      const az = wind.z * windDrag * flutter + cross;

      this.positions[idx] = x + vx + ax * dt * dt;
      this.positions[idx + 1] = y + vy + ay * dt * dt;
      this.positions[idx + 2] = z + vz + az * dt * dt;
    }

    const clampedHookU = hookPin ? Math.max(0, Math.min(1, hookPin.paramU)) : 0.5;
    const hookNode = hookPin ? Math.round(clampedHookU * (N - 1)) : -1;
    const segLenSq = segLen * segLen;
    for (let iter = 0; iter < 6; iter++) {
      if (hookPin && hookNode >= 0 && hookNode < N) {
        const hi = hookNode * 3;
        this.positions[hi] += (hookPin.point.x - this.positions[hi]) * 0.82;
        this.positions[hi + 1] += (hookPin.point.y - this.positions[hi + 1]) * 0.82;
        this.positions[hi + 2] += (hookPin.point.z - this.positions[hi + 2]) * 0.82;
        if (hookNode > 0) {
          const hPrev = (hookNode - 1) * 3;
          this.positions[hPrev] += (hookPin.point.x - this.positions[hPrev]) * 0.35;
          this.positions[hPrev + 1] += (hookPin.point.y - this.positions[hPrev + 1]) * 0.35;
          this.positions[hPrev + 2] += (hookPin.point.z - this.positions[hPrev + 2]) * 0.35;
        }
        if (hookNode < N - 1) {
          const hNext = (hookNode + 1) * 3;
          this.positions[hNext] += (hookPin.point.x - this.positions[hNext]) * 0.35;
          this.positions[hNext + 1] += (hookPin.point.y - this.positions[hNext + 1]) * 0.35;
          this.positions[hNext + 2] += (hookPin.point.z - this.positions[hNext + 2]) * 0.35;
        }
      }
      for (let i = 0; i < N - 1; i++) {
        const i0 = i * 3;
        const i1 = (i + 1) * 3;
        const dx = this.positions[i1] - this.positions[i0];
        const dy = this.positions[i1 + 1] - this.positions[i0 + 1];
        const dz = this.positions[i1 + 2] - this.positions[i0 + 2];
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq > segLenSq) {
          const dist = Math.sqrt(distSq) || 1e-4;
          const diff = ((dist - segLen) / dist) * 0.5;
          this.positions[i0] += dx * diff;
          this.positions[i0 + 1] += dy * diff;
          this.positions[i0 + 2] += dz * diff;
          this.positions[i1] -= dx * diff;
          this.positions[i1 + 1] -= dy * diff;
          this.positions[i1 + 2] -= dz * diff;
        }
      }
      if (obstacleIndex && iter === 2) {
        obstacleIndex.resolvePolylineObstacleSliding(this.positions, null, 0, N, 0.045, {
          pinStart: false,
          pinEnd: false,
          includeWires: true,
          includeLowWalls: true,
        });
      }
    }

    if (obstacleIndex) {
      obstacleIndex.resolvePolylineObstacleSliding(
        this.positions,
        this.prevPositions,
        0,
        N,
        0.045,
        {
          pinStart: false,
          pinEnd: false,
          includeWires: true,
          includeLowWalls: true,
          tangentialFriction: 0.025,
        },
      );
    }

    let maxClearance = 0;
    for (let i = 0; i < N; i++) {
      const idx = i * 3;
      const gy = groundHeightFn(this.positions[idx], this.positions[idx + 2]);
      const floorY = gy + 0.035;
      if (this.positions[idx + 1] < floorY) {
        this.positions[idx + 1] = floorY;
        this.prevPositions[idx + 1] = floorY;
      }
      const c = this.positions[idx + 1] - gy;
      if (c > maxClearance) maxClearance = c;
    }

    if (!hookPin && maxClearance < 0.28) {
      this.hasLanded = true;
      this.ageAfterLanding += dt;
    } else if (!hookPin && maxClearance >= 0.28) {
      this.hasLanded = false;
      this.ageAfterLanding = 0;
    }

    if (!skipVisualUpload) {
      (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      updateFineThreadRibbonFromPolyline(
        this.ribbonVisual,
        this.positions,
        this.nodeCount,
        cameraPos,
      );
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.ribbonVisual.geo.dispose();
    this.ribbonVisual.mat.dispose();
  }
}
