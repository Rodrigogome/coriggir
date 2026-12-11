import * as THREE from 'three';
import type { BoxCollider, CylinderCollider, PlayerState, TreeSpec } from './types';
import type { AirborneLineLayout, AirborneLineSpan } from './recoveredLine';
import { CANAVIAL_BOUNDS, getCaneVegetationAt } from './pipaoRabioludoLayout';
import { queryTreesInBounds, type ColliderQueryFn } from './worldLayout';

const _nearbyTreeSpecsScratch: TreeSpec[] = [];
const _nearbyTreeSpheresScratch: Array<{ x: number; y: number; z: number; r: number }> = [];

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
  contactKind: 'tree_branch' | 'cane_stalk' | 'obstacle' | null;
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
  colliderQuery?: ColliderQueryFn;
  cruzoPin?: LineCruzoPin | null;
  cruzoPins?: readonly LineCruzoPin[] | null;
  slowRetract?: boolean;
  retractSpeedMax?: number;
  cameraPos?: { x: number; y: number; z: number };
  isManivelaEquipped?: boolean;
  isCarretilhaEquipped?: boolean;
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
  private readonly prevPositions: Float32Array;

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
  private readonly _effectiveHandScratch = { x: 0, y: 0, z: 0 };

  constructor(nodeCount = 29) {
    this.nodeCount = Math.max(6, nodeCount);
    this.positions = new Float32Array(this.nodeCount * 3);
    this.prevPositions = new Float32Array(this.nodeCount * 3);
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
    const len = Math.max(
      0.4,
      remainingLineLength !== undefined
        ? cutParamU !== undefined
          ? remainingLineLength
          : Math.max(currentCurveLen * 0.85, remainingLineLength)
        : currentCurveLen,
    );
    this.retractInitialLength = len;
    this.retractRemainingLength = len;
    this.retractProgress = 0;
    this.retractElapsed = 0;
    this.visible = true;
    this.opacity = 0.96;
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

    const rawDesiredArc = Math.max(
      directDist * 1.001,
      Math.min(
        Math.max(directDist + 2.6, params.lineLength + params.desbiqueSlack + 0.8),
        directDist + (params.isPulling ? targetSlackMeters * 0.14 : targetSlackMeters),
      ),
    ) * this.stretchRatio + tautBonus * 0.1;

    // Smoothly blend arc length; tighten rapidly during Puxão without causing buckling
    const arcBlendRate = params.isPulling ? 26.0 : 9.5;
    this.currentArcLength +=
      (rawDesiredArc - this.currentArcLength) * (1 - Math.exp(-arcBlendRate * dt));
    if (params.isPulling && this.currentArcLength > directDist * 1.02) {
      this.currentArcLength = directDist * 1.015;
    }

    this.effectiveSag = Math.max(0.02, this.currentArcLength - directDist);

    // Update spool winding telemetry proportional to real retraction speed (keeps 9.2 m/s inside 4..11.5 rad/s while scaling briskly at faster manivela crank speeds)
    if (Math.abs(params.reelVelocity) > 0.05) {
      this.windingDirection = params.reelVelocity > 0 ? 1 : -1;
      const radPerMeter =
        params.isManivelaEquipped && params.isPulling && params.reelVelocity > 0
          ? 1.35
          : params.isCarretilhaEquipped && params.isPulling && params.reelVelocity > 0
            ? 1.18
            : 0.92;
      this.windingSpeed =
        this.windingDirection * Math.min(22.0, Math.abs(params.reelVelocity) * radPerMeter);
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

    for (let i = handNode + 1; i < N - 1; i++) {
      const u = (i - handNode) / (spanCount - 1);
      const envelope = 4 * u * (1 - u); // 0 at ends, 1 at center
      const idx = i * 3;
      const x = this.positions[idx];
      const y = this.positions[idx + 1];
      const z = this.positions[idx + 2];

      const vx = (x - this.prevPositions[idx]) * damping;
      const vy = (y - this.prevPositions[idx + 1]) * damping;
      const vz = (z - this.prevPositions[idx + 2]) * damping;

      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;

      // Smooth long-wavelength wind oscillation + kite-velocity ripple (no high-freq zig-zag)
      const waveFreq = params.isPulling ? 8.5 : 4.0 + motionInfluence * 1.8;
      const wavePhase = params.elapsedTime * waveFreq - u * 4.2;
      const rippleAmp =
        envelope *
        (params.isPulling
          ? 0.14
          : 0.65 + params.desbiquePulse * 1.15 + motionInfluence * 0.45);

      const waveSide = Math.sin(wavePhase) * rippleAmp;
      const waveVert = Math.cos(wavePhase * 0.8 + 0.6) * rippleAmp * 0.25;

      // Smooth catenary equilibrium target curve
      const eqX = reelExit.x + dx * u + sideX * windBow * envelope;
      const eqY = reelExit.y + dy * u - sagAmount * envelope;
      const eqZ = reelExit.z + dz * u + sideZ * windBow * envelope;

      const ax =
        (params.windX * 0.42 + sideX * crossWind * 0.18) * windScale * envelope +
        sideX * waveSide +
        (eqX - x) * guideSpring -
        params.kiteVx * 0.06 * u * envelope;
      const ay =
        -gravityScale * envelope * 0.35 +
        params.windY * 0.25 * windScale * envelope +
        waveVert +
        (eqY - y) * guideSpring;
      const az =
        (params.windZ * 0.42 + sideZ * crossWind * 0.18) * windScale * envelope +
        sideZ * waveSide +
        (eqZ - z) * guideSpring -
        params.kiteVz * 0.06 * u * envelope;

      this.positions[idx] = x + vx + ax * dt * dt;
      this.positions[idx + 1] = y + vy + ay * dt * dt;
      this.positions[idx + 2] = z + vz + az * dt * dt;
    }

    // Distance constraints + Laplacian bending smoothness + ground/obstacle clearance
    const segLen = Math.max(0.05, this.currentArcLength / (spanCount - 1));
    const solverPasses = params.isPulling ? 8 : 7;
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
          const minI = Math.max(handNode + 1, Math.floor(pinNodeF - pinRadiusNodes));
          const maxI = Math.min(N - 2, Math.ceil(pinNodeF + pinRadiusNodes));
          for (let i = minI; i <= maxI; i++) {
            const relNode = i - pinNodeF;
            const dNode = Math.abs(relNode);
            if (dNode <= pinRadiusNodes) {
              const w = Math.max(0, 1 - dNode / pinRadiusNodes);
              const maxPull = pin.softBend ? 0.34 : 0.62;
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
      // (preserve crisp bend right at cruzo contact nodes)
      for (let i = handNode + 1; i < N - 1; i++) {
        const idx = i * 3;
        const prev = (i - 1) * 3;
        const next = (i + 1) * 3;
        const midX = (this.positions[prev] + this.positions[next]) * 0.5;
        const midY = (this.positions[prev + 1] + this.positions[next + 1]) * 0.5;
        const midZ = (this.positions[prev + 2] + this.positions[next + 2]) * 0.5;
        let localSmooth = bendSmooth;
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
    }

    this.applyWorldClearance(
      params.groundHeightFn,
      params.boxColliders,
      params.cylinderColliders,
      handNode + 1,
      N - 1,
      params.colliderQuery,
      params.trees,
      true,
    );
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
      ? Math.min(4.8, Math.max(2.2, retractSpeed * 1.05))
      : Math.min(13.5, Math.max(10.4, retractSpeed * 0.88));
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

    this.applyWorldClearance(
      params.groundHeightFn,
      params.boxColliders,
      params.cylinderColliders,
      handNode + 1,
      N,
      params.colliderQuery,
      params.trees,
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
  }

  private applyWorldClearance(
    groundHeightFn: (x: number, z: number) => number,
    boxColliders: BoxCollider[] | undefined,
    cylinderColliders: CylinderCollider[] | undefined,
    startIdx: number,
    endExclusive: number,
    colliderQuery?: ColliderQueryFn,
    trees?: readonly TreeSpec[],
    recordContact = false,
  ): void {
    const margin = 0.06;
    let collided = false;
    let snagged = false;
    let snagPoint: { x: number; y: number; z: number } | null = null;
    let contactKind: 'tree_branch' | 'cane_stalk' | 'obstacle' | null = null;
    let dragStrength = 0;

    let nMinY = Infinity;
    let nMaxY = -Infinity;
    let lowMinX = Infinity;
    let lowMaxX = -Infinity;
    let lowMinZ = Infinity;
    let lowMaxZ = -Infinity;
    let hasLowNodes = false;
    const hasNodes = endExclusive > startIdx;
    if (this._nodeGroundYScratch.length < endExclusive) {
      this._nodeGroundYScratch = new Float32Array(endExclusive);
      this._nodeGroundXCache = new Float32Array(endExclusive);
      this._nodeGroundZCache = new Float32Array(endExclusive);
      this._nodeGroundValid = new Uint8Array(endExclusive);
    }
    if (this.lastGroundFn !== groundHeightFn) {
      this.lastGroundFn = groundHeightFn;
      this._nodeGroundValid.fill(0);
    }
    const groundYs = this._nodeGroundYScratch;
    const gCacheX = this._nodeGroundXCache;
    const gCacheZ = this._nodeGroundZCache;
    const gValid = this._nodeGroundValid;
    if (hasNodes) {
      for (let i = startIdx; i < endExclusive; i++) {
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
        if (ny < nMinY) nMinY = ny;
        if (ny > nMaxY) nMaxY = ny;
        // Skip spatial grid/tree lookups for sky segments high above terrain/buildings
        if (ny < gy + 24.0) {
          hasLowNodes = true;
          if (nx < lowMinX) lowMinX = nx;
          if (nx > lowMaxX) lowMaxX = nx;
          if (nz < lowMinZ) lowMinZ = nz;
          if (nz > lowMaxZ) lowMaxZ = nz;
        }
      }
    }

    let nearbyTreeCount = 0;
    let nearbyTrees: Array<{ x: number; y: number; z: number; r: number }> | null = null;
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
      for (let t = 0; t < _nearbyTreeSpecsScratch.length; t++) {
        const tr = _nearbyTreeSpecsScratch[t];
        if (
          tr.x < lowMinX - pad ||
          tr.x > lowMaxX + pad ||
          tr.z < lowMinZ - pad ||
          tr.z > lowMaxZ + pad
        ) {
          continue;
        }
        const scale = tr.scale || 1;
        const baseY = tr.baseY ?? groundHeightFn(tr.x, tr.z);
        const cy = tr.kind === 'palm' ? baseY + 5.75 * scale : baseY + 3.45 * scale;
        const r = tr.kind === 'palm' ? 2.6 * scale * 0.92 : 2.55 * scale * 1.05;
        let entry = _nearbyTreeSpheresScratch[nearbyTreeCount];
        if (!entry) {
          entry = { x: tr.x, y: cy, z: tr.z, r };
          _nearbyTreeSpheresScratch[nearbyTreeCount] = entry;
        } else {
          entry.x = tr.x;
          entry.y = cy;
          entry.z = tr.z;
          entry.r = r;
        }
        nearbyTreeCount += 1;
      }
      if (nearbyTreeCount > 0) {
        nearbyTrees = _nearbyTreeSpheresScratch;
      }
    }

    const qPad = margin + (recordContact ? 0.08 : 0);
    const localCols =
      hasLowNodes && colliderQuery
        ? colliderQuery(lowMinX - qPad, lowMaxX + qPad, lowMinZ - qPad, lowMaxZ + qPad)
        : null;
    const boxes = hasLowNodes ? (localCols ? localCols.boxes : boxColliders) : undefined;
    const cylinders = hasLowNodes ? (localCols ? localCols.cylinders : cylinderColliders) : undefined;

    for (let i = startIdx; i < endExclusive; i++) {
      const idx = i * 3;
      let x = this.positions[idx];
      let y = this.positions[idx + 1];
      let z = this.positions[idx + 2];

      const minGroundY = groundYs[i] + 0.06;
      if (y < minGroundY) {
        y = minGroundY;
      }

      if (boxes) {
        const touchPad = recordContact ? 0.08 : 0;
        const boxPad = margin + touchPad;
        for (let b = 0; b < boxes.length; b++) {
          const box = boxes[b];
          if (nMaxY <= box.minY || nMinY >= box.maxY + boxPad) continue;
          // Skip player's immediate shop interior walls/counter so walking near doorway stays clean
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
                snagPoint = snagPoint ?? { x, y, z };
              }
              if (minHoriz > 0.14 || dTop > 0.25) {
                snagged = true;
                snagPoint = { x, y, z };
                dragStrength = Math.max(dragStrength, 0.42);
              }
            }
          } else if (touching) {
            collided = true;
            if (!contactKind) contactKind = 'obstacle';
            if (dragStrength < 0.35) {
              dragStrength = 0.35;
              snagPoint = snagPoint ?? { x, y, z };
            }
          }
        }
      }

      if (cylinders) {
        const touchPad = recordContact ? 0.08 : 0;
        const cylPad = margin + touchPad;
        for (let c = 0; c < cylinders.length; c++) {
          const cyl = cylinders[c];
          if (nMaxY < cyl.minY || nMinY > cyl.maxY + cylPad) continue;
          if (y < cyl.minY || y > cyl.maxY + cylPad) continue;
          const dx = x - cyl.x;
          const dz = z - cyl.z;
          const r = cyl.radius + margin;
          const touchR = r + touchPad;
          const distSq = dx * dx + dz * dz;
          if (distSq < r * r) {
            const d = Math.sqrt(distSq) || 0.001;
            x = cyl.x + (dx / d) * r;
            z = cyl.z + (dz / d) * r;
            if (recordContact) {
              collided = true;
              if (!contactKind) contactKind = 'obstacle';
              if (r - d > 0.1) {
                snagged = true;
                snagPoint = { x, y, z };
                dragStrength = Math.max(dragStrength, 0.48);
              }
            }
          } else if (recordContact && distSq < touchR * touchR) {
            collided = true;
            if (!contactKind) contactKind = 'obstacle';
            snagPoint = snagPoint ?? { x, y, z };
            dragStrength = Math.max(dragStrength, 0.35);
          }
        }
      }

      if (nearbyTrees) {
        const touchPad = recordContact ? 0.08 : 0;
        for (let t = 0; t < nearbyTreeCount; t++) {
          const c = nearbyTrees[t];
          const dx = x - c.x;
          const dy = y - c.y;
          const dz = z - c.z;
          const pushR = c.r + margin;
          const touchR = pushR + touchPad;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < pushR * pushR) {
            const d = Math.sqrt(distSq) || 0.001;
            const nx = dx / d;
            const ny = dy / d;
            const nz = dz / d;
            const depth = pushR - d;
            x = c.x + nx * pushR;
            y = Math.max(minGroundY, c.y + ny * pushR);
            z = c.z + nz * pushR;
            if (recordContact) {
              collided = true;
              contactKind = 'tree_branch';
              if (ny < 0.85 || depth > 0.14) {
                snagged = true;
                snagPoint = { x, y, z };
                dragStrength = Math.max(
                  dragStrength,
                  Math.min(0.92, 0.45 + depth * 0.45),
                );
              }
            }
          } else if (recordContact && distSq < touchR * touchR) {
            const d = Math.sqrt(distSq) || 0.001;
            const ny = dy / d;
            collided = true;
            contactKind = 'tree_branch';
            if (ny < 0.85) {
              snagged = true;
              snagPoint = { x, y, z };
              dragStrength = Math.max(dragStrength, 0.45);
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
            // Dense sugarcane leaves resist lateral whip and cushion line slightly
            const pxPrev = this.prevPositions[idx];
            const pzPrev = this.prevPositions[idx + 2];
            this.prevPositions[idx] = x + (pxPrev - x) * 0.45;
            this.prevPositions[idx + 2] = z + (pzPrev - z) * 0.45;
            y += Math.min(0.16, pen * 0.12);
            if (recordContact) {
              collided = true;
              if (!contactKind) contactKind = 'cane_stalk';
              dragStrength = Math.max(dragStrength, 0.25 + cane.density * 0.34);
              if (pen > 0.55) {
                snagged = true;
                snagPoint = snagPoint ?? { x, y, z };
              }
            }
          }
        }
      }

      this.positions[idx] = x;
      this.positions[idx + 1] = y;
      this.positions[idx + 2] = z;
    }

    if (recordContact) {
      this.obstacleContact.collided = collided;
      this.obstacleContact.snagged = snagged;
      this.obstacleContact.snagPoint = snagPoint;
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
  nearAlpha: 0.21,
  farAlpha: 0.068,
  attenRate: 0.105,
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
        float thickAlphaBoost = clamp(0.86 + (activeThick - 1.0) * 0.28, 0.78, 1.25);
        float baseAlpha = mix(uFarAlpha, uNearAlpha * thickAlphaBoost, distFactor);
        float farLod = smoothstep(38.0, 150.0, vViewDist);
        baseAlpha = mix(baseAlpha, uFarAlpha, farLod * 0.65);

        // Close-range twisted cotton/nylon/cerol thread micro-sheen preserving true segment hue
        float closeMask = smoothstep(14.0, 1.2, vViewDist);
        float twistPhase = sin((vThreadWorldPos.x * 185.0 + vThreadWorldPos.y * 235.0 + vThreadWorldPos.z * 185.0) * activeFiber);
        vec3 fiberColor = activeColor * (0.94 + 0.12 * twistPhase * closeMask + clamp(uTension, 0.0, 1.0) * 0.04);
        fiberColor = mix(fiberColor, fiberColor * vec3(0.90, 0.92, 0.96), farLod * 0.22);

        float fogMix = 1.0 - exp(-pow(uFogDensity * vViewDist, 2.0));
        vec3 finalColor = mix(fiberColor, uFogColor, clamp(fogMix * 0.24, 0.0, 0.20));
        float finalAlpha = clamp(baseAlpha * (0.92 + 0.10 * twistPhase * closeMask) * uOpacity, 0.0, 1.0);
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

  private readonly nearRibbonMaxSegs = 22;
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
  private lastForwardDir = { x: 0, y: 0.4, z: -1 };
  private lastCameraPos = { x: 0, y: 1.6, z: 1 };
  private lastTension = 0.2;
  private lastLineLength = 15.5;
  private staticAttrsDirty = true;
  private lastSolidR = -1;
  private lastSolidG = -1;
  private lastSolidB = -1;

  constructor(nodeCount = 29, visualOpts: KiteThreadVisualOptions = {}) {
    this.sim = new KiteLineSimulation(nodeCount);
    this.maxRenderSegs = Math.max(12, nodeCount - 1 + 8);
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

    // Fine cotton/cerol hairline thread that stays crisp near and delicately thin at distance
    this.material = createDelicateThreadMaterial({
      color: visualOpts.color ?? 0xffffff,
      opacity: visualOpts.opacity ?? 1.0,
      nearAlpha: visualOpts.nearAlpha ?? 0.25,
      farAlpha: visualOpts.farAlpha ?? 0.18,
      attenRate: visualOpts.attenRate ?? 0.072,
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
          float centerMask = 1.0 - smoothstep(0.18, 0.96, abs(vUv.x * 2.0 - 1.0));
          float twist = 0.86 + 0.18 * sin((vWorldPos.x * 210.0 + vWorldPos.y * 260.0 + vWorldPos.z * 210.0) * vFiber + vUv.x * 3.14159);
          float fadeOut = 1.0 - smoothstep(4.2, 8.2, vDist);
          float alpha = centerMask * fadeOut * (0.72 + clamp(uTension, 0.0, 1.0) * 0.16) * uOpacity;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(vColor * twist, alpha);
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
    this.lastTension = params.tension;
    this.lastLineLength = params.lineLength;
    if (params.cameraPos) {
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

    let staticDirty = this.staticAttrsDirty;
    if (spans.length === 0) {
      _tmpSegColor.copy(this.material.color);
      const r = _tmpSegColor.r;
      const g = _tmpSegColor.g;
      const b = _tmpSegColor.b;
      if (r !== this.lastSolidR || g !== this.lastSolidG || b !== this.lastSolidB) {
        staticDirty = true;
        this.lastSolidR = r;
        this.lastSolidG = g;
        this.lastSolidB = b;
      }
      if (staticDirty) {
        for (let i = 0; i < N - 1 && segCount < this.maxRenderSegs; i++) {
          const i0 = i * 3;
          const i1 = (i + 1) * 3;
          this.pushRenderSegment(
            segCount++,
            pos[i0],
            pos[i0 + 1],
            pos[i0 + 2],
            pos[i1],
            pos[i1 + 1],
            pos[i1 + 2],
            i * invSpanCount,
            (i + 1) * invSpanCount,
            r,
            g,
            b,
            1.0,
            1.0,
          );
        }
      } else {
        // Hot path for single-color lines (all bots): update position buffer only
        const rp = this.renderPositions;
        for (let i = 0; i < N - 1 && segCount < this.maxRenderSegs; i++) {
          const i0 = i * 3;
          const i1 = (i + 1) * 3;
          const p0 = segCount * 6;
          rp[p0] = pos[i0];
          rp[p0 + 1] = pos[i0 + 1];
          rp[p0 + 2] = pos[i0 + 2];
          rp[p0 + 3] = pos[i1];
          rp[p0 + 4] = pos[i1 + 1];
          rp[p0 + 5] = pos[i1 + 2];
          segCount++;
        }
      }
      this.nearRibbonGeo.setDrawRange(0, 0);
    } else {
      staticDirty = true;
      for (let i = 0; i < N - 1 && segCount < this.maxRenderSegs; i++) {
        const u0 = i * invSpanCount;
        const u1 = (i + 1) * invSpanCount;
        const i0 = i * 3;
        const i1 = (i + 1) * 3;
        const x0 = pos[i0];
        const y0 = pos[i0 + 1];
        const z0 = pos[i0 + 2];
        const x1 = pos[i1];
        const y1 = pos[i1 + 1];
        const z1 = pos[i1 + 2];

        for (let s = 0; s < spans.length && segCount < this.maxRenderSegs; s++) {
          const sp = spans[s];
          const ov0 = Math.max(u0, sp.uStart);
          const ov1 = Math.min(u1, sp.uEnd);
          if (ov1 - ov0 <= 1e-5) continue;

          const f0 = (ov0 - u0) / Math.max(1e-6, u1 - u0);
          const f1 = (ov1 - u0) / Math.max(1e-6, u1 - u0);
          const ax = x0 + (x1 - x0) * f0;
          const ay = y0 + (y1 - y0) * f0;
          const az = z0 + (z1 - z0) * f0;
          const bx = x0 + (x1 - x0) * f1;
          const by = y0 + (y1 - y0) * f1;
          const bz = z0 + (z1 - z0) * f1;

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

          // Add close-range camera-facing micro-ribbon quad for exact thickness & texture readability
          if (ribCount < this.nearRibbonMaxSegs && ov0 > 0.002) {
            const mx = (ax + bx) * 0.5;
            const my = (ay + by) * 0.5;
            const mz = (az + bz) * 0.5;
            const distCam = Math.hypot(mx - _tmpCam.x, my - _tmpCam.y, mz - _tmpCam.z);
            if (distCam < 8.4) {
              _tmpDirA.set(bx - ax, by - ay, bz - az);
              const segLen = _tmpDirA.length();
              if (segLen > 1e-4) {
                _tmpDirA.divideScalar(segLen);
                _tmpDirB.set(_tmpCam.x - mx, _tmpCam.y - my, _tmpCam.z - mz).normalize();
                _tmpPos.crossVectors(_tmpDirA, _tmpDirB);
                if (_tmpPos.lengthSq() < 1e-6) {
                  _tmpPos.set(1, 0, 0);
                } else {
                  _tmpPos.normalize();
                }
                const halfW = 0.00145 * sp.segment.thickness * Math.max(1.0, Math.min(2.2, 0.8 + distCam * 0.16));
                const ox = _tmpPos.x * halfW;
                const oy = _tmpPos.y * halfW;
                const oz = _tmpPos.z * halfW;

                const vBase = ribCount * 4;
                const pBase = vBase * 3;
                const uvBase = vBase * 2;
                // v0 = A - side, v1 = A + side, v2 = B - side, v3 = B + side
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
                  this.nearRibbonFiber[vBase + k] = sp.segment.fiberScale;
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
    const fullDetach = candidateKept < 0.35 || rawCutU <= 0.08;
    const cutU = fullDetach ? 0.0 : Math.min(0.92, rawCutU);

    const keptMeters = fullDetach ? 0 : Math.max(0.35, candidateKept);
    const severedMeters = Math.max(0.25, oldTotal - keptMeters);

    let pieceCount = 1;
    if (severedMeters >= 1.8) {
      pieceCount = Math.max(2, Math.min(5, Math.round(severedMeters / 2.6)));
    }

    const rng = createLineSliceRng(Math.round(this.phaseOffset * 1000) + seedOffset * 7919 + 421);
    const weights: number[] = [];
    let weightSum = 0;
    for (let p = 0; p < pieceCount; p++) {
      const w = 0.72 + rng() * 0.56;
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
      const pieceMeters = Math.max(0.25, oldTotal * pieceSpanU);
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
      const ax = wind.x * windDrag + wave;
      const ay = -11.2 + wind.y * 0.18 * nodeFlutter;
      const az = wind.z * windDrag + crossWave;

      this.positions[idx] = x + vx + ax * dt * dt;
      this.positions[idx + 1] = y + vy + ay * dt * dt;
      this.positions[idx + 2] = z + vz + az * dt * dt;
    }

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

/**
 * Three.js visual controller for the severed line segment carried by a cut kite.
 */
export class KiteTrailingLine {
  public readonly sim: CutTrailingLineSim;
  public readonly geometry: THREE.BufferGeometry;
  public readonly material: DelicateThreadMaterial;
  public readonly lineMesh: THREE.Line;
  private readonly visualOpts: KiteThreadVisualOptions;

  constructor(nodeCount = 18, phaseOffset = 0, visualOpts: KiteThreadVisualOptions = {}) {
    this.visualOpts = { ...visualOpts };
    this.sim = new CutTrailingLineSim(nodeCount, phaseOffset);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.sim.positions, 3),
    );
    this.material = createDelicateThreadMaterial({
      color: visualOpts.color ?? 0xf1f5fa,
      opacity: visualOpts.opacity ?? 1.0,
      nearAlpha: visualOpts.nearAlpha ?? 0.21,
      farAlpha: visualOpts.farAlpha ?? 0.08,
      attenRate: visualOpts.attenRate ?? 0.095,
      thickness: visualOpts.thickness ?? 1.0,
      fiberScale: visualOpts.fiberScale ?? 1.0,
    });
    this.lineMesh = new THREE.Line(this.geometry, this.material);
    this.lineMesh.name = 'cut_kite_trailing_line';
    this.lineMesh.frustumCulled = false;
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
    } else {
      this.lineMesh.visible = true;
      (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    return res;
  }

  public createDetachedPiece(piece: DetachedLinePieceData): DetachedLinePieceEntity {
    return new DetachedLinePieceEntity(piece, this.visualOpts);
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
  ): void {
    if (!this.sim.initialized && this.sim.totalLengthMeters <= 0.05) {
      this.lineMesh.visible = false;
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
    );
    if (!skipVisualUpload && this.lineMesh.visible) {
      (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Independent free-falling severed line segment created when slicing a cut kite's line.
 * Neither endpoint is pinned; each piece reacts to gravity, wind drag, and ground contact.
 */
export class DetachedLinePieceEntity {
  public readonly nodeCount: number;
  public readonly totalLengthMeters: number;
  public readonly positions: Float32Array;
  private readonly prevPositions: Float32Array;
  private readonly phaseOffset: number;
  public readonly geometry: THREE.BufferGeometry;
  public readonly material: DelicateThreadMaterial;
  public readonly lineMesh: THREE.Line;
  public hasLanded = false;
  public ageAfterLanding = 0;

  constructor(piece: DetachedLinePieceData, visualOpts: KiteThreadVisualOptions = {}) {
    this.nodeCount = Math.max(4, piece.nodeCount);
    this.totalLengthMeters = Math.max(0.25, piece.meters);
    this.positions = new Float32Array(piece.positions);
    this.prevPositions = new Float32Array(piece.prevPositions);
    this.phaseOffset = piece.phaseOffset;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.material = createDelicateThreadMaterial({
      color: visualOpts.color ?? 0xf1f5fa,
      opacity: visualOpts.opacity ?? 1.0,
      nearAlpha: visualOpts.nearAlpha ?? 0.21,
      farAlpha: visualOpts.farAlpha ?? 0.08,
      attenRate: visualOpts.attenRate ?? 0.095,
      thickness: visualOpts.thickness ?? 1.0,
      fiberScale: visualOpts.fiberScale ?? 1.0,
    });
    this.lineMesh = new THREE.Line(this.geometry, this.material);
    this.lineMesh.name = 'detached_line_piece';
    this.lineMesh.frustumCulled = false;
  }

  public getHeadPosition(): { x: number; y: number; z: number } {
    return {
      x: this.positions[0] ?? 0,
      y: this.positions[1] ?? 0,
      z: this.positions[2] ?? 0,
    };
  }

  public update(
    wind: { x: number; y: number; z: number },
    elapsedTime: number,
    rawDt: number,
    groundHeightFn: (x: number, z: number) => number,
    skipVisualUpload = false,
  ): void {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    if (dt <= 0) return;

    if (this.hasLanded && this.ageAfterLanding > 0.85) {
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
      const onGround = y <= floorY + 0.04;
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

    const segLenSq = segLen * segLen;
    for (let iter = 0; iter < 6; iter++) {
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

    if (maxClearance < 0.28) {
      this.hasLanded = true;
      this.ageAfterLanding += dt;
    }

    if (!skipVisualUpload) {
      (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
