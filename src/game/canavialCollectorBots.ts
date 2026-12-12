import * as THREE from 'three';
import { generateBotAppearanceFromSeed } from './characterAppearance';
import {
  applyHumanCharacterAnimation,
  buildHumanCharacterRig,
  type HumanCharacterRig,
} from './humanCharacterRig';
import { isCutKiteSnagged, type CutKiteEntityState, type Vec3 } from './kiteCruzo';
import type { WorldObstacleSnagIndex } from './obstacleSnag';
import { kiteHasRabiola } from './kiteInventory';
import { createDefaultCustomizationForModel, cloneCustomization } from './kiteCustomization';
import {
  getMarimbaColorById,
  getMarimbaSpecById,
  MARIMBA_CATALOG,
  type MarimbaColorId,
  type MarimbaId,
  type MarimbaSpec,
} from './marimbaCatalog';
import {
  buildMarimbaProjectileVisual,
  type MarimbaProjectileVisual,
} from './marimbaModels';
import {
  createMarimbaPhysicsState,
  MARIMBA_ROPE_NODE_COUNT,
  releaseMarimbaThrow,
  resetMarimbaPhysicsState,
  startMarimbaCharge,
  startMarimbaReel,
  stepMarimbaPhysics,
  type MarimbaCharacterObstacle,
  type MarimbaCutKiteCandidate,
  type MarimbaHookSegmentKind,
  type MarimbaPhysicsState,
} from './marimbaPhysics';
import { resolveHorizontalCollisions } from './physics';
import {
  ARENA_PIPAO_BOUNDS,
  CANAVIAL_BOUNDS,
  CANAVIAL_CARREADORES,
  CANAVIAL_TRAILS,
  estradaCanavialCenterZ,
  getCaneVegetationAt,
  isPointBlockedForVehicleByCane,
  PIPAO_HIGHWAY_END_X,
  PIPAO_TURNAROUND_CENTER,
} from './pipaoRabioludoLayout';
import {
  buildCompositeCarMesh,
  buildGolG2CarMesh,
  CAR_SEATS,
  carLocalToWorld,
  PLAYER_CAR_COLOR_OPTIONS,
} from './trafficCars';
import type {
  BoxCollider,
  CollectorBotPlacementSpec,
  CollectorVehicleKind,
  CylinderCollider,
  TreeSpec,
} from './types';

export type CollectorBotPhase =
  | 'driving_patrol'
  | 'driving_to_park'
  | 'exiting_car'
  | 'walking_to_target'
  | 'aiming_marimba'
  | 'throwing_marimba'
  | 'reeling_marimba'
  | 'returning_to_car'
  | 'entering_car';

export interface CollectorCarRuntimeState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
  bodyPitch: number;
  bodyRoll: number;
  maneuverMode: 'forward' | 'reverse';
  reverseTimer: number;
  reverseCooldown: number;
  reverseSteerSign: number;
  carStuckTimer: number;
  lastCarCheckX: number;
  lastCarCheckZ: number;
}

export interface CollectorMarimbaHookRef {
  cutId: string;
  segmentKind: MarimbaHookSegmentKind;
  paramU: number;
  point: Vec3;
  activePull: boolean;
}

export interface CollectorBotSimState {
  id: string;
  spec: CollectorBotPlacementSpec;
  phase: CollectorBotPhase;
  phaseTimer: number;
  isInsideCar: boolean;

  car: CollectorCarRuntimeState;

  personX: number;
  personY: number;
  personZ: number;
  personYaw: number;
  personSpeed: number;
  walkDistance: number;

  marimbaSpec: MarimbaSpec;
  marimbaColorId: MarimbaColorId;
  marimba: MarimbaPhysicsState;
  throwFlightTimer: number;
  throwAttempts: number;
  retryDelayTimer: number;
  marimbaThrowAnimTimer: number;
  aimJitterSign: number;

  targetCutId: string | null;
  targetAimPoint: Vec3;
  targetAimKind: 'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line';
  parkTarget: { x: number; z: number; yaw: number } | null;
  parkTargetAimRef: { x: number; z: number } | null;

  exitStart: { x: number; z: number } | null;
  exitTarget: { x: number; z: number } | null;

  routeWaypoints: Array<{ x: number; z: number }>;
  routeCursor: number;

  lastProgressDist: number;
  stuckTimer: number;
  carRouteProgressDist: number;
  carRouteStuckTimer: number;
  alternateRouteAttempts: number;
  unreachableCooldowns: Map<string, number>;

  collectedCount: number;
  stowedKiteInfo: {
    modelId: CutKiteEntityState['modelId'];
    customization: CutKiteEntityState['customization'];
    hasRabiola: boolean;
    rabiolaPalette?: string[];
  } | null;

  patrolForwardDir: 1 | -1;
  patrolStopIndex: number;
}

export interface StepCollectorBotOptions {
  dt: number;
  elapsedTime: number;
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number;
  boxColliders: readonly BoxCollider[];
  cylinderColliders: readonly CylinderCollider[];
  trees: readonly TreeSpec[];
  cutKites: readonly MarimbaCutKiteCandidate[];
  otherCharacters?: readonly MarimbaCharacterObstacle[];
  otherVehicles?: readonly { id: string; x: number; z: number; yaw?: number; speed?: number }[];
  claimedCutIds?: Set<string>;
  obstacleIndex?: WorldObstacleSnagIndex | null;
  onCutKiteCollected?: (cutId: string) => void;
}

export interface CollectorVehicleChoice {
  kind: CollectorVehicleKind;
  label: string;
}

export const COLLECTOR_VEHICLE_CHOICES: readonly CollectorVehicleChoice[] = [
  { kind: 'gol_g2', label: 'VW Gol G2 (4 Portas)' },
  { kind: 'hatch', label: 'Hatch Compacto' },
  { kind: 'sedan', label: 'Sedan Clássico' },
  { kind: 'van', label: 'Van / Utilitário' },
];

export const COLLECTOR_VEHICLE_COLOR_OPTIONS = PLAYER_CAR_COLOR_OPTIONS;

const MAX_CAR_PATROL_SPEED = 11.2;
const MAX_CAR_PARK_SPEED = 9.2;
const MAX_CAR_REVERSE_SPEED = 3.6;
const COLLECTOR_WALK_SPEED = 4.35;
const COLLECTOR_RUN_SPEED = 6.2;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * clamp(alpha, 0, 1));
}

function hashStringSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ============================================================
// CANAVIAL ROAD & FOOT GRAPH (DRIVABLE CAR PATH + TRAILS)
// ============================================================

interface GraphNode {
  x: number;
  z: number;
  drivable: boolean;
  neighbors: Array<{ idx: number; dist: number }>;
}

let cachedGraph: { nodes: GraphNode[] } | null = null;

function addEdge(nodes: GraphNode[], a: number, b: number): void {
  if (a === b) return;
  const na = nodes[a];
  const nb = nodes[b];
  const dist = Math.hypot(nb.x - na.x, nb.z - na.z);
  if (!na.neighbors.some((e) => e.idx === b)) {
    na.neighbors.push({ idx: b, dist });
  }
  if (!nb.neighbors.some((e) => e.idx === a)) {
    nb.neighbors.push({ idx: a, dist });
  }
}

function findOrAddNode(
  nodes: GraphNode[],
  x: number,
  z: number,
  drivable: boolean,
  mergeDist = 6.5,
): number {
  let bestIdx = -1;
  let bestD = mergeDist;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.drivable !== drivable && mergeDist > 4) continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bestD) {
      bestD = d;
      bestIdx = i;
    }
  }
  if (bestIdx >= 0) {
    if (drivable) nodes[bestIdx].drivable = true;
    return bestIdx;
  }
  nodes.push({ x, z, drivable, neighbors: [] });
  return nodes.length - 1;
}

function isDrivableEdgeClearOfCane(
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  const samples = [0.18, 0.35, 0.5, 0.65, 0.82];
  for (let i = 0; i < samples.length; i++) {
    const t = samples[i];
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    if (isPointBlockedForVehicleByCane(px, pz, 0.95)) {
      return false;
    }
  }
  return true;
}

function intersectSegments2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): { x: number; z: number; tA: number; tB: number } | null {
  const rX = bx - ax;
  const rZ = bz - az;
  const sX = dx - cx;
  const sZ = dz - cz;
  const denom = rX * sZ - rZ * sX;
  if (Math.abs(denom) < 1e-6) return null;
  const qpx = cx - ax;
  const qpz = cz - az;
  const tA = (qpx * sZ - qpz * sX) / denom;
  const tB = (qpx * rZ - qpz * rX) / denom;
  if (tA < -0.02 || tA > 1.02 || tB < -0.02 || tB > 1.02) return null;
  const ctA = clamp(tA, 0, 1);
  return {
    x: ax + rX * ctA,
    z: az + rZ * ctA,
    tA: ctA,
    tB: clamp(tB, 0, 1),
  };
}

function getCanavialNavGraph(): { nodes: GraphNode[] } {
  if (cachedGraph) return cachedGraph;
  const nodes: GraphNode[] = [];

  // 1. Estrada do Canavial spine (from rural approach x=40 all the way through deep Canavial x=2570)
  const highwayPoints: Array<{ x: number; idx: number }> = [];
  for (let x = 40; x <= PIPAO_HIGHWAY_END_X - 10; x += 28) {
    const z = estradaCanavialCenterZ(x);
    const idx = findOrAddNode(nodes, x, z, true, 3.5);
    highwayPoints.push({ x, idx });
  }

  // 2. Turnaround hub & Arena entrance apron
  const turnIdx = findOrAddNode(
    nodes,
    PIPAO_TURNAROUND_CENTER.x,
    PIPAO_TURNAROUND_CENTER.z,
    true,
    12,
  );
  const arenaNorthIdx = findOrAddNode(
    nodes,
    ARENA_PIPAO_BOUNDS.centerX,
    ARENA_PIPAO_BOUNDS.minZ + 12,
    true,
    8,
  );
  const arenaCenterIdx = findOrAddNode(
    nodes,
    ARENA_PIPAO_BOUNDS.centerX,
    ARENA_PIPAO_BOUNDS.centerZ,
    true,
    8,
  );
  addEdge(nodes, arenaNorthIdx, arenaCenterIdx);

  // 3. Drivable Canavial Carreadores (dense nodes + exact intersections with highway & other carreadores)
  const carreadorEntries: Array<Array<{ t: number; idx: number }>> = [];
  for (let cIdx = 0; cIdx < CANAVIAL_CARREADORES.length; cIdx++) {
    const c = CANAVIAL_CARREADORES[cIdx];
    const totalLen = Math.hypot(c.x1 - c.x0, c.z1 - c.z0);
    const steps = Math.max(4, Math.round(totalLen / 30));
    const entries: Array<{ t: number; idx: number }> = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const nx = c.x0 + (c.x1 - c.x0) * t;
      const nz = c.z0 + (c.z1 - c.z0) * t;
      entries.push({ t, idx: findOrAddNode(nodes, nx, nz, true, 5.5) });
    }

    // Splice exact intersection with Estrada do Canavial for any carreador crossing it
    const minCZ = Math.min(c.z0, c.z1);
    const maxCZ = Math.max(c.z0, c.z1);
    const midX = (c.x0 + c.x1) * 0.5;
    const approxHwyZ = estradaCanavialCenterZ(midX);
    if (approxHwyZ >= minCZ - 18 && approxHwyZ <= maxCZ + 18) {
      let approxX = midX;
      let crossT = 0.5;
      for (let iter = 0; iter < 4; iter++) {
        const hz = estradaCanavialCenterZ(approxX);
        const denomZ = c.z1 - c.z0;
        crossT = Math.abs(denomZ) > 1e-4 ? clamp((hz - c.z0) / denomZ, 0, 1) : 0.5;
        approxX = c.x0 + (c.x1 - c.x0) * crossT;
      }
      const crossZ = estradaCanavialCenterZ(approxX);
      const crossIdx = findOrAddNode(nodes, approxX, crossZ, true, 5.0);
      if (!highwayPoints.some((hp) => hp.idx === crossIdx)) {
        highwayPoints.push({ x: approxX, idx: crossIdx });
      }
      if (!entries.some((e) => e.idx === crossIdx)) {
        entries.push({ t: crossT, idx: crossIdx });
      }
    }

    carreadorEntries.push(entries);
  }

  // Splice every carreador-to-carreador intersection (e.g. N-S carreadores crossing Norte & Sul E-W carreadores)
  for (let i = 0; i < CANAVIAL_CARREADORES.length; i++) {
    const a = CANAVIAL_CARREADORES[i];
    for (let j = i + 1; j < CANAVIAL_CARREADORES.length; j++) {
      const b = CANAVIAL_CARREADORES[j];
      const hit = intersectSegments2D(a.x0, a.z0, a.x1, a.z1, b.x0, b.z0, b.x1, b.z1);
      if (!hit) continue;
      const interIdx = findOrAddNode(nodes, hit.x, hit.z, true, 5.0);
      if (!carreadorEntries[i].some((e) => e.idx === interIdx)) {
        carreadorEntries[i].push({ t: hit.tA, idx: interIdx });
      }
      if (!carreadorEntries[j].some((e) => e.idx === interIdx)) {
        carreadorEntries[j].push({ t: hit.tB, idx: interIdx });
      }
    }
  }

  // Link sorted highway chain
  highwayPoints.sort((a, b) => a.x - b.x);
  for (let i = 0; i < highwayPoints.length - 1; i++) {
    addEdge(nodes, highwayPoints[i].idx, highwayPoints[i + 1].idx);
  }

  // Link each sorted carreador chain
  for (let i = 0; i < carreadorEntries.length; i++) {
    const entries = carreadorEntries[i];
    entries.sort((a, b) => a.t - b.t);
    for (let s = 0; s < entries.length - 1; s++) {
      addEdge(nodes, entries[s].idx, entries[s + 1].idx);
    }
  }

  // Connect Arena entrance apron directly to carreador-entrada-arena south end
  for (let i = 0; i < nodes.length; i++) {
    if (!nodes[i].drivable) continue;
    if (i !== arenaNorthIdx && Math.hypot(nodes[i].x - nodes[arenaNorthIdx].x, nodes[i].z - nodes[arenaNorthIdx].z) < 28) {
      addEdge(nodes, arenaNorthIdx, i);
    }
  }

  // Connect intersecting drivable roads ONLY when the full segment stays clear of sugarcane
  for (let i = 0; i < nodes.length; i++) {
    if (!nodes[i].drivable) continue;
    for (let j = i + 1; j < nodes.length; j++) {
      if (!nodes[j].drivable) continue;
      const d = Math.hypot(nodes[j].x - nodes[i].x, nodes[j].z - nodes[i].z);
      if (d <= 44 && isDrivableEdgeClearOfCane(nodes[i].x, nodes[i].z, nodes[j].x, nodes[j].z)) {
        addEdge(nodes, i, j);
      }
    }
  }

  // Ensure turnaround connects smoothly to nearby carreador/highway without crossing cane
  for (let i = 0; i < nodes.length; i++) {
    if (i === turnIdx || !nodes[i].drivable) continue;
    const d = Math.hypot(nodes[i].x - nodes[turnIdx].x, nodes[i].z - nodes[turnIdx].z);
    if (d < 52 && isDrivableEdgeClearOfCane(nodes[i].x, nodes[i].z, nodes[turnIdx].x, nodes[turnIdx].z)) {
      addEdge(nodes, turnIdx, i);
    }
  }

  // 4. Winding Foot Trails (pedestrian-only paths weaving between cane blocks)
  for (const tr of CANAVIAL_TRAILS) {
    const chain: number[] = [];
    const stride = Math.max(1, Math.floor(tr.points.length / 8));
    for (let k = 0; k < tr.points.length; k += stride) {
      const p = tr.points[k];
      chain.push(findOrAddNode(nodes, p.x, p.z, false, 8));
    }
    const last = tr.points[tr.points.length - 1];
    chain.push(findOrAddNode(nodes, last.x, last.z, false, 8));
    for (let s = 0; s < chain.length - 1; s++) {
      addEdge(nodes, chain[s], chain[s + 1]);
    }

    // Connect trail endpoints (and close midpoints) to nearest drivable road nodes
    for (let c = 0; c < chain.length; c++) {
      const nodeIdx = chain[c];
      const isEnd = c === 0 || c === chain.length - 1;
      const maxSearch = isEnd ? 75 : 34;
      let bestRoad = -1;
      let bestDist = maxSearch;
      for (let r = 0; r < nodes.length; r++) {
        if (!nodes[r].drivable) continue;
        const d = Math.hypot(nodes[r].x - nodes[nodeIdx].x, nodes[r].z - nodes[nodeIdx].z);
        if (d < bestDist) {
          const mx = (nodes[r].x + nodes[nodeIdx].x) * 0.5;
          const mz = (nodes[r].z + nodes[nodeIdx].z) * 0.5;
          if (!getCaneVegetationAt(mx, mz).inCane || isEnd) {
            bestDist = d;
            bestRoad = r;
          }
        }
      }
      if (bestRoad >= 0) {
        addEdge(nodes, nodeIdx, bestRoad);
      }
    }
  }

  // Connect adjacent trail nodes that share open ground
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].drivable) continue;
    for (let j = 0; j < nodes.length; j++) {
      if (i === j) continue;
      const d = Math.hypot(nodes[j].x - nodes[i].x, nodes[j].z - nodes[i].z);
      if (d <= 48) {
        const mx = (nodes[i].x + nodes[j].x) * 0.5;
        const mz = (nodes[i].z + nodes[j].z) * 0.5;
        if (!getCaneVegetationAt(mx, mz).inCane) {
          addEdge(nodes, i, j);
        }
      }
    }
  }

  cachedGraph = { nodes };
  return cachedGraph;
}

interface GraphPathObstacles {
  boxColliders?: readonly BoxCollider[];
  cylinderColliders?: readonly CylinderCollider[];
  trees?: readonly TreeSpec[];
  surfaceHeightAt?: (x: number, z: number, hintY?: number) => number;
  avoidPoint?: { x: number; z: number; radius: number };
}

function isGraphPointBlocked(
  x: number,
  z: number,
  drivable: boolean,
  obs?: GraphPathObstacles,
): boolean {
  if (!obs) return false;
  if (obs.avoidPoint && Math.hypot(x - obs.avoidPoint.x, z - obs.avoidPoint.z) < obs.avoidPoint.radius) {
    return true;
  }
  const y = obs.surfaceHeightAt ? obs.surfaceHeightAt(x, z) : 0;
  const rad = drivable ? 1.15 : 0.4;
  if (obs.boxColliders && obs.boxColliders.length > 0) {
    const res = resolveHorizontalCollisions(
      x,
      z,
      y,
      obs.boxColliders as BoxCollider[],
      (obs.cylinderColliders ?? []) as CylinderCollider[],
      rad,
      1.7,
    );
    if (Math.hypot(res.x - x, res.z - z) > 0.1) return true;
  } else if (obs.cylinderColliders && obs.cylinderColliders.length > 0) {
    const res = resolveHorizontalCollisions(
      x,
      z,
      y,
      [],
      obs.cylinderColliders as CylinderCollider[],
      rad,
      1.7,
    );
    if (Math.hypot(res.x - x, res.z - z) > 0.1) return true;
  }
  if (obs.trees) {
    for (let i = 0; i < obs.trees.length; i++) {
      const tr = obs.trees[i];
      const trunkR = 0.42 * (tr.scale ?? 1) + rad;
      if (Math.hypot(x - tr.x, z - tr.z) < trunkR) return true;
    }
  }
  return false;
}

function findNearestGraphNode(
  x: number,
  z: number,
  drivableOnly: boolean,
  obs?: GraphPathObstacles,
): number {
  const { nodes } = getCanavialNavGraph();
  let best = -1;
  let bestSq = Infinity;
  let fallback = -1;
  let fallbackSq = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    if (drivableOnly && !nodes[i].drivable) continue;
    const dx = nodes[i].x - x;
    const dz = nodes[i].z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < fallbackSq) {
      fallbackSq = dSq;
      fallback = i;
    }
    if (obs && isGraphPointBlocked(nodes[i].x, nodes[i].z, drivableOnly, obs)) {
      continue;
    }
    if (dSq < bestSq) {
      bestSq = dSq;
      best = i;
    }
  }
  return best >= 0 ? best : fallback;
}

function computeGraphPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  drivableOnly: boolean,
  obs?: GraphPathObstacles,
): Array<{ x: number; z: number }> {
  const { nodes } = getCanavialNavGraph();
  const startIdx = findNearestGraphNode(startX, startZ, drivableOnly);
  const goalIdx = findNearestGraphNode(goalX, goalZ, drivableOnly, obs);
  if (startIdx < 0 || goalIdx < 0) return [{ x: goalX, z: goalZ }];

  if (startIdx === goalIdx) {
    return [{ x: nodes[goalIdx].x, z: nodes[goalIdx].z }, { x: goalX, z: goalZ }];
  }

  const n = nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const visited = new Uint8Array(n);
  dist[startIdx] = 0;

  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i] < bestD) {
        bestD = dist[i];
        u = i;
      }
    }
    if (u < 0 || u === goalIdx) break;
    visited[u] = 1;

    const edges = nodes[u].neighbors;
    for (let e = 0; e < edges.length; e++) {
      const edge = edges[e];
      if (drivableOnly && !nodes[edge.idx].drivable) continue;
      let penalty = 0;
      if (obs && edge.idx !== startIdx) {
        const na = nodes[u];
        const nb = nodes[edge.idx];
        const mx = (na.x + nb.x) * 0.5;
        const mz = (na.z + nb.z) * 0.5;
        if (
          isGraphPointBlocked(nb.x, nb.z, drivableOnly, obs) ||
          isGraphPointBlocked(mx, mz, drivableOnly, obs)
        ) {
          penalty = 600;
        }
      }
      const alt = dist[u] + edge.dist + penalty;
      if (alt < dist[edge.idx]) {
        dist[edge.idx] = alt;
        prev[edge.idx] = u;
      }
    }
  }

  if (prev[goalIdx] === -1) {
    return [{ x: goalX, z: goalZ }];
  }

  const chain: Array<{ x: number; z: number }> = [];
  let cur = goalIdx;
  while (cur !== -1) {
    chain.push({ x: nodes[cur].x, z: nodes[cur].z });
    if (cur === startIdx) break;
    cur = prev[cur];
  }
  chain.reverse();

  // Drop starting node if already very close or behind direct heading to node 1
  if (chain.length > 1 && Math.hypot(chain[0].x - startX, chain[0].z - startZ) < 11) {
    chain.shift();
  }
  chain.push({ x: goalX, z: goalZ });
  return chain;
}

// ============================================================
// OBSTACLE & SUGARCANE CLEARANCE QUERIES
// ============================================================

export function isFootPositionClearOfObstacles(
  x: number,
  z: number,
  y: number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  radius = 0.42,
  trees?: readonly TreeSpec[],
): boolean {
  // 1. Sugarcane clumps (solid stalks: check center + 4 perimeter points)
  if (getCaneVegetationAt(x, z).inCane) return false;
  if (
    getCaneVegetationAt(x + radius, z).inCane ||
    getCaneVegetationAt(x - radius, z).inCane ||
    getCaneVegetationAt(x, z + radius).inCane ||
    getCaneVegetationAt(x, z - radius).inCane
  ) {
    return false;
  }

  // 2. Houses, walls, props, tree trunks, poles
  const resolved = resolveHorizontalCollisions(
    x,
    z,
    y,
    boxColliders as BoxCollider[],
    cylinderColliders as CylinderCollider[],
    radius,
    1.78,
  );
  if (Math.hypot(resolved.x - x, resolved.z - z) > 0.06) {
    return false;
  }

  if (trees) {
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      const trunkR = 0.38 * (tr.scale ?? 1) + radius;
      if (Math.hypot(x - tr.x, z - tr.z) < trunkR) {
        return false;
      }
    }
  }
  return true;
}

export function isCarPositionSafeAndClear(
  x: number,
  z: number,
  y: number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  otherVehicles?: readonly { id: string; x: number; z: number }[],
  selfId?: string,
  trees?: readonly TreeSpec[],
  minVehicleSep = 4.5,
): boolean {
  if (isPointBlockedForVehicleByCane(x, z, 1.48)) return false;

  const resolved = resolveHorizontalCollisions(
    x,
    z,
    y,
    boxColliders as BoxCollider[],
    cylinderColliders as CylinderCollider[],
    1.22,
    1.7,
  );
  if (Math.hypot(resolved.x - x, resolved.z - z) > 0.08) {
    return false;
  }

  if (trees) {
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      const trunkR = 0.42 * (tr.scale ?? 1) + 1.22;
      if (Math.hypot(x - tr.x, z - tr.z) < trunkR) {
        return false;
      }
    }
  }

  if (otherVehicles) {
    for (let i = 0; i < otherVehicles.length; i++) {
      const ov = otherVehicles[i];
      if (ov.id === selfId) continue;
      if (Math.hypot(x - ov.x, z - ov.z) < minVehicleSep) return false;
    }
  }
  return true;
}

export function findSafeRoadParkingSpot(
  targetX: number,
  targetZ: number,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  otherVehicles?: readonly { id: string; x: number; z: number }[],
  selfId?: string,
  trees?: readonly TreeSpec[],
): { x: number; z: number; yaw: number } {
  const { nodes } = getCanavialNavGraph();
  const candidates: Array<{ x: number; z: number; yaw: number; dist: number; shoulderBonus: number }> = [];

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.drivable) continue;
    let dirX = 1;
    let dirZ = 0;
    for (const edge of n.neighbors) {
      if (nodes[edge.idx].drivable) {
        const dx = nodes[edge.idx].x - n.x;
        const dz = nodes[edge.idx].z - n.z;
        const l = Math.hypot(dx, dz) || 1;
        dirX = dx / l;
        dirZ = dz / l;
        break;
      }
    }
    const yaw = Math.atan2(-dirX, -dirZ);
    const rightX = -dirZ;
    const rightZ = dirX;
    for (const shoulder of [1.45, -1.45, 0]) {
      const px = n.x + rightX * shoulder;
      const pz = n.z + rightZ * shoulder;
      candidates.push({
        x: px,
        z: pz,
        yaw,
        dist: Math.hypot(px - targetX, pz - targetZ),
        shoulderBonus: shoulder !== 0 ? -1.8 : 0,
      });
    }
  }

  // Also sample interpolated points + shifted offsets along each Canavial carreador close to target
  for (const c of CANAVIAL_CARREADORES) {
    const dx = c.x1 - c.x0;
    const dz = c.z1 - c.z0;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1) continue;
    const l = Math.sqrt(lenSq);
    const baseT = clamp(((targetX - c.x0) * dx + (targetZ - c.z0) * dz) / lenSq, 0.04, 0.96);
    const yaw = Math.atan2(-dx / l, -dz / l);
    const rightX = -dz / l;
    const rightZ = dx / l;
    for (const alongM of [0, 12, -12, 24, -24]) {
      const t = clamp(baseT + alongM / l, 0.03, 0.97);
      const px = c.x0 + dx * t;
      const pz = c.z0 + dz * t;
      for (const shoulder of [1.35, -1.35, 0]) {
        const sx = px + rightX * shoulder;
        const sz = pz + rightZ * shoulder;
        candidates.push({
          x: sx,
          z: sz,
          yaw,
          dist: Math.hypot(sx - targetX, sz - targetZ),
          shoulderBonus: shoulder !== 0 ? -2.0 : 0,
        });
      }
    }
  }

  // Sample Estrada do Canavial around targetX (clamped to highway bounds)
  const baseHX = clamp(targetX, 60, PIPAO_HIGHWAY_END_X - 20);
  for (const alongX of [0, 14, -14, 28, -28]) {
    const hX = clamp(baseHX + alongX, 60, PIPAO_HIGHWAY_END_X - 20);
    const hZ = estradaCanavialCenterZ(hX);
    const hZNext = estradaCanavialCenterZ(hX + 4);
    const hLen = Math.hypot(4, hZNext - hZ) || 1;
    const dirX = 4 / hLen;
    const dirZ = (hZNext - hZ) / hLen;
    const rightX = -dirZ;
    const rightZ = dirX;
    const yaw = Math.atan2(-dirX, -dirZ);
    for (const shoulder of [1.55, -1.55, 0]) {
      const sx = hX + rightX * shoulder;
      const sz = hZ + rightZ * shoulder;
      candidates.push({
        x: sx,
        z: sz,
        yaw,
        dist: Math.hypot(sx - targetX, sz - targetZ),
        shoulderBonus: shoulder !== 0 ? -1.8 : 0,
      });
    }
  }

  candidates.sort((a, b) => a.dist + a.shoulderBonus - (b.dist + b.shoulderBonus));

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const py = surfaceHeightAt(c.x, c.z);
    if (
      !isCarPositionSafeAndClear(
        c.x,
        c.z,
        py,
        boxColliders,
        cylinderColliders,
        otherVehicles,
        selfId,
        trees,
        5.5,
      )
    ) {
      continue;
    }
    const leftDoor = carLocalToWorld({ x: c.x, y: py, z: c.z, yaw: c.yaw }, 1.38, 0, 0.15);
    const rightDoor = carLocalToWorld({ x: c.x, y: py, z: c.z, yaw: c.yaw }, -1.38, 0, 0.15);
    const leftClear = isFootPositionClearOfObstacles(
      leftDoor.x,
      leftDoor.z,
      py,
      boxColliders,
      cylinderColliders,
      0.42,
      trees,
    );
    const rightClear = isFootPositionClearOfObstacles(
      rightDoor.x,
      rightDoor.z,
      py,
      boxColliders,
      cylinderColliders,
      0.42,
      trees,
    );
    if (!leftClear && !rightClear) {
      continue;
    }
    return { x: c.x, z: c.z, yaw: c.yaw };
  }

  const fallbackIdx = findNearestGraphNode(targetX, targetZ, true, {
    boxColliders,
    cylinderColliders,
    trees,
    surfaceHeightAt,
  });
  if (fallbackIdx >= 0) {
    const fn = nodes[fallbackIdx];
    return { x: fn.x, z: fn.z, yaw: 0 };
  }
  return { x: 1515, z: 1995, yaw: 0 };
}

// ============================================================
// TARGET KITE & ACCESSIBLE LINE POINT SELECTION
// ============================================================

function sampleCandidateAimPoint(
  cand: MarimbaCutKiteCandidate,
  fromX: number,
  fromZ: number,
  preferredKind?: 'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line',
): { point: Vec3; kind: 'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line' } {
  const k = cand.cutState;
  let bestPt: Vec3 = { x: k.x, y: k.y, z: k.z };
  let bestKind: 'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line' = 'kite_body';
  let bestDist =
    Math.hypot(k.x - fromX, k.z - fromZ) + (preferredKind && preferredKind !== 'kite_body' ? 3.5 : 0);

  if (cand.trailingPositions && (cand.trailingNodeCount ?? 0) >= 2) {
    const pos = cand.trailingPositions;
    const nCount = Math.min(cand.trailingNodeCount!, Math.floor(pos.length / 3));
    const step = Math.max(1, Math.floor(nCount / 10));
    const prefBonus = preferredKind === 'trailing_line' ? 3.5 : 0;
    for (let i = 0; i < nCount; i += step) {
      const idx = i * 3;
      const px = pos[idx];
      const py = pos[idx + 1];
      const pz = pos[idx + 2];
      const d =
        Math.hypot(px - fromX, pz - fromZ) -
        (getCaneVegetationAt(px, pz).inCane ? 0 : 4.0) -
        prefBonus;
      if (d < bestDist) {
        bestDist = d;
        bestPt = { x: px, y: py, z: pz };
        bestKind = 'trailing_line';
      }
    }
    const lastIdx = (nCount - 1) * 3;
    const lx = pos[lastIdx];
    const ly = pos[lastIdx + 1];
    const lz = pos[lastIdx + 2];
    const ld =
      Math.hypot(lx - fromX, lz - fromZ) -
      (getCaneVegetationAt(lx, lz).inCane ? 0 : 4.5) -
      prefBonus;
    if (ld < bestDist) {
      bestDist = ld;
      bestPt = { x: lx, y: ly, z: lz };
      bestKind = 'trailing_line';
    }
  }

  if (cand.rabiolaPositions && (cand.rabiolaNodeCount ?? 0) >= 2) {
    const rPos = cand.rabiolaPositions;
    const rCount = Math.min(cand.rabiolaNodeCount!, Math.floor(rPos.length / 3));
    const step = Math.max(1, Math.floor(rCount / 8));
    const prefBonus = preferredKind === 'rabiola' ? 4.5 : 0;
    for (let i = 0; i < rCount; i += step) {
      const idx = i * 3;
      const px = rPos[idx];
      const py = rPos[idx + 1];
      const pz = rPos[idx + 2];
      const d =
        Math.hypot(px - fromX, pz - fromZ) -
        (getCaneVegetationAt(px, pz).inCane ? 0 : 2.5) -
        prefBonus;
      if (d < bestDist) {
        bestDist = d;
        bestPt = { x: px, y: py, z: pz };
        bestKind = 'rabiola';
      }
    }
  }

  if (k.snagLineCaughtOnBranch && k.snagBranchPoint) {
    const bp = k.snagBranchPoint;
    const d = Math.hypot(bp.x - fromX, bp.z - fromZ) - 1.5;
    if (d < bestDist) {
      bestPt = { x: bp.x, y: Math.max(0.8, bp.y - 0.8), z: bp.z };
      bestKind = 'branch_line';
    }
  }

  return { point: bestPt, kind: bestKind };
}

function isVoadaInCollectorTerritory(
  cand: MarimbaCutKiteCandidate,
  sim: CollectorBotSimState,
): boolean {
  const k = cand.cutState;
  const inCanavialOrArena =
    k.x >= 720 &&
    k.x <= CANAVIAL_BOUNDS.maxX + 140 &&
    k.z >= CANAVIAL_BOUNDS.minZ - 140 &&
    k.z <= CANAVIAL_BOUNDS.maxZ + 140;
  if (inCanavialOrArena) return true;

  if (cand.trailingPositions && (cand.trailingNodeCount ?? 0) >= 2) {
    const pos = cand.trailingPositions;
    const lastIdx = (Math.min(cand.trailingNodeCount!, Math.floor(pos.length / 3)) - 1) * 3;
    if (pos[lastIdx] >= 720 && pos[lastIdx + 2] >= 1350 && pos[lastIdx + 2] <= 2900) {
      return true;
    }
  }

  const dCar = Math.hypot(k.x - sim.car.x, k.z - sim.car.z);
  return dCar <= 360;
}

function selectTargetVoada(
  sim: CollectorBotSimState,
  cutKites: readonly MarimbaCutKiteCandidate[],
  elapsedTime: number,
  claimedCutIds?: Set<string>,
): {
  candidate: MarimbaCutKiteCandidate;
  aimPoint: Vec3;
  aimKind: 'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line';
} | null {
  let bestCand: MarimbaCutKiteCandidate | null = null;
  let bestAim: Vec3 = { x: 0, y: 0, z: 0 };
  let bestKind: 'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line' = 'kite_body';
  let bestScore = Infinity;

  const refX = sim.isInsideCar ? sim.car.x : sim.personX;
  const refZ = sim.isInsideCar ? sim.car.z : sim.personZ;

  for (let i = 0; i < cutKites.length; i++) {
    const cand = cutKites[i];
    const k = cand.cutState;
    if (k.collected) continue;
    const cd = sim.unreachableCooldowns.get(k.cutId);
    if (cd !== undefined && elapsedTime < cd) continue;
    if (claimedCutIds && claimedCutIds.has(k.cutId) && sim.targetCutId !== k.cutId) {
      continue;
    }
    if (!isVoadaInCollectorTerritory(cand, sim)) continue;

    const snagged = isCutKiteSnagged(k);
    if (k.y > 48 && !k.hasLanded && !snagged && (cand.trailingNodeCount ?? 0) < 2) {
      continue;
    }

    const sampled = sampleCandidateAimPoint(cand, refX, refZ);
    const dist = Math.hypot(sampled.point.x - refX, sampled.point.z - refZ);
    const bonusLanded = k.hasLanded || snagged ? -35 : 0;
    const score = dist + bonusLanded;
    if (score < bestScore) {
      bestScore = score;
      bestCand = cand;
      bestAim = sampled.point;
      bestKind = sampled.kind;
    }
  }

  if (!bestCand) return null;
  return { candidate: bestCand, aimPoint: bestAim, aimKind: bestKind };
}

// ============================================================
// PURE SIMULATION CREATION & STEPPER
// ============================================================

export function createCollectorBotSimState(
  spec: CollectorBotPlacementSpec,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
): CollectorBotSimState {
  const startY = spec.baseY ?? surfaceHeightAt(spec.x, spec.z);
  const mSpec =
    getMarimbaSpecById(spec.marimbaSpecId) ??
    getMarimbaSpecById('marimba-carretel-reforcado') ??
    MARIMBA_CATALOG[1] ??
    MARIMBA_CATALOG[0];
  const mColorId: MarimbaColorId = (spec.marimbaColorId as MarimbaColorId) ?? 'verde';

  // F10 preview mesh uses +Z forward at rotationY = 0; physics yaw uses -Z forward.
  // Therefore car.yaw = spec.rotationY + Math.PI keeps gameplay facing identical to F10 preview!
  const initialYaw = normalizeAngle(spec.rotationY + Math.PI);
  const driverSeatY = 0.05 + (CAR_SEATS[0].seatY - 0.42);
  const driverPos = carLocalToWorld(
    { x: spec.x, y: startY, z: spec.z, yaw: initialYaw },
    CAR_SEATS[0].localX,
    driverSeatY,
    CAR_SEATS[0].localZ,
  );
  const seed = hashStringSeed(spec.id);

  return {
    id: spec.id,
    spec,
    phase: 'driving_patrol',
    phaseTimer: 0,
    isInsideCar: true,
    car: {
      x: spec.x,
      y: startY,
      z: spec.z,
      yaw: initialYaw,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      bodyPitch: 0,
      bodyRoll: 0,
      maneuverMode: 'forward',
      reverseTimer: 0,
      reverseCooldown: 0,
      reverseSteerSign: 1,
      carStuckTimer: 0,
      lastCarCheckX: spec.x,
      lastCarCheckZ: spec.z,
    },
    personX: driverPos.x,
    personY: startY,
    personZ: driverPos.z,
    personYaw: initialYaw,
    personSpeed: 0,
    walkDistance: 0,
    marimbaSpec: mSpec,
    marimbaColorId: mColorId,
    marimba: createMarimbaPhysicsState({ x: driverPos.x, y: startY + 1.35, z: driverPos.z }),
    throwFlightTimer: 0,
    throwAttempts: 0,
    retryDelayTimer: 0,
    marimbaThrowAnimTimer: 0,
    aimJitterSign: 1,
    targetCutId: null,
    targetAimPoint: { x: spec.x, y: startY, z: spec.z },
    targetAimKind: 'kite_body',
    parkTarget: null,
    parkTargetAimRef: null,
    exitStart: null,
    exitTarget: null,
    routeWaypoints: [],
    routeCursor: 0,
    lastProgressDist: Infinity,
    stuckTimer: 0,
    carRouteProgressDist: Infinity,
    carRouteStuckTimer: 0,
    alternateRouteAttempts: 0,
    unreachableCooldowns: new Map(),
    collectedCount: 0,
    stowedKiteInfo: null,
    patrolForwardDir: seed % 2 === 0 ? 1 : -1,
    patrolStopIndex: seed % 10,
  };
}

const CANAVIAL_PATROL_STOPS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 1280, z: 1705 }, // Carreador Oeste x Norte
  { x: 1515, z: 1715 }, // Carreador Virada x Norte
  { x: 1920, z: 1725 }, // Carreador Central x Norte
  { x: 2315, z: 1735 }, // Carreador Leste x Norte
  { x: 2345, z: 2445 }, // Carreador Leste x Sul
  { x: 1950, z: 2455 }, // Carreador Central x Sul
  { x: 1565, z: 2470 }, // Carreador Virada x Sul
  { x: 1315, z: 2480 }, // Carreador Oeste x Sul
  { x: 1515, z: PIPAO_TURNAROUND_CENTER.z }, // Viradouro central
  { x: 2150, z: estradaCanavialCenterZ(2150) }, // Estrada do Canavial Leste
];

function buildPatrolRouteForCollector(
  sim: CollectorBotSimState,
  obs?: GraphPathObstacles,
): Array<{ x: number; z: number }> {
  const n = CANAVIAL_PATROL_STOPS.length;
  const fwdX = -Math.sin(sim.car.yaw);
  const fwdZ = -Math.cos(sim.car.yaw);

  let bestStopIdx = ((sim.patrolStopIndex + sim.patrolForwardDir) % n + n) % n;
  let bestRoute: Array<{ x: number; z: number }> | null = null;
  let bestScore = -Infinity;

  for (let step = 1; step <= n; step++) {
    const idx = ((sim.patrolStopIndex + step * sim.patrolForwardDir) % n + n) % n;
    const cand = CANAVIAL_PATROL_STOPS[idx];
    const d = Math.hypot(cand.x - sim.car.x, cand.z - sim.car.z);
    if (d < 45) continue;

    const route = computeGraphPath(sim.car.x, sim.car.z, cand.x, cand.z, true, obs);
    const probePt = route.length >= 2 ? route[1] : route[0] ?? cand;
    const rdx = probePt.x - sim.car.x;
    const rdz = probePt.z - sim.car.z;
    const rLen = Math.hypot(rdx, rdz) || 1;
    const dotFwd = (rdx * fwdX + rdz * fwdZ) / rLen;

    // Strongly prefer patrol legs whose initial heading goes forward along the car's nose
    const score = dotFwd * 2.5 - step * 0.08 + Math.min(1, d / 350) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      bestStopIdx = idx;
      bestRoute = route;
    }
  }

  sim.patrolStopIndex = bestStopIdx;
  if (bestRoute && bestRoute.length > 0) {
    return bestRoute;
  }
  const fallbackDest = CANAVIAL_PATROL_STOPS[sim.patrolStopIndex];
  return computeGraphPath(sim.car.x, sim.car.z, fallbackDest.x, fallbackDest.z, true, obs);
}

function advanceCollectorCarAlongRoute(
  sim: CollectorBotSimState,
  targetSpeed: number,
  dt: number,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  otherVehicles?: readonly { id: string; x: number; z: number; yaw?: number; speed?: number }[],
  trees?: readonly TreeSpec[],
): { reachedEnd: boolean; blockedDist: number } {
  const prevSpeed = sim.car.speed;
  sim.car.reverseCooldown = Math.max(0, sim.car.reverseCooldown - dt);

  const settleStopped = (reachedEnd: boolean): { reachedEnd: boolean; blockedDist: number } => {
    if (Math.abs(sim.car.speed) <= 14 * dt) {
      sim.car.speed = 0;
    } else {
      sim.car.speed -= Math.sign(sim.car.speed) * 14 * dt;
    }
    const accel = (sim.car.speed - prevSpeed) / dt;
    const targetPitch = clamp(-accel * 0.0038, -0.034, 0.038);
    sim.car.bodyPitch += (targetPitch - sim.car.bodyPitch) * Math.min(1, dt * 10);
    sim.car.bodyRoll += (0 - sim.car.bodyRoll) * Math.min(1, dt * 10);
    sim.car.steerAngle += (0 - sim.car.steerAngle) * Math.min(1, dt * 8);
    return { reachedEnd, blockedDist: 0 };
  };

  if (sim.routeWaypoints.length === 0 || sim.routeCursor >= sim.routeWaypoints.length) {
    return settleStopped(true);
  }

  // Advance route cursor cleanly across intermediate nodes (including passed nodes)
  while (sim.routeCursor < sim.routeWaypoints.length - 1) {
    const wp = sim.routeWaypoints[sim.routeCursor];
    const nextWp = sim.routeWaypoints[sim.routeCursor + 1];
    const dWp = Math.hypot(wp.x - sim.car.x, wp.z - sim.car.z);
    if (dWp <= 5.8) {
      sim.routeCursor += 1;
      continue;
    }
    const segX = nextWp.x - wp.x;
    const segZ = nextWp.z - wp.z;
    const segLenSq = segX * segX + segZ * segZ;
    if (segLenSq > 1 && dWp < 12) {
      const proj = ((sim.car.x - wp.x) * segX + (sim.car.z - wp.z) * segZ) / segLenSq;
      if (proj > 0.12) {
        sim.routeCursor += 1;
        continue;
      }
    }
    break;
  }

  const lastWp = sim.routeWaypoints[sim.routeWaypoints.length - 1];
  const distToFinal = Math.hypot(lastWp.x - sim.car.x, lastWp.z - sim.car.z);
  const isLast = sim.routeCursor >= sim.routeWaypoints.length - 1;
  if (isLast && distToFinal <= 2.1) {
    return settleStopped(true);
  }

  // Pure-pursuit polyline lookahead for natural curve following
  const lookaheadDist = isLast
    ? Math.min(distToFinal, 3.4)
    : clamp(3.4 + Math.abs(sim.car.speed) * 0.5, 3.6, 9.2);
  let lookTarget = sim.routeWaypoints[sim.routeCursor];
  {
    let prevPt = { x: sim.car.x, z: sim.car.z };
    let remaining = lookaheadDist;
    for (let idx = sim.routeCursor; idx < sim.routeWaypoints.length; idx++) {
      const pt = sim.routeWaypoints[idx];
      const segDx = pt.x - prevPt.x;
      const segDz = pt.z - prevPt.z;
      const segL = Math.hypot(segDx, segDz);
      if (segL >= remaining && segL > 1e-4) {
        const f = remaining / segL;
        lookTarget = { x: prevPt.x + segDx * f, z: prevPt.z + segDz * f };
        break;
      }
      remaining -= segL;
      lookTarget = pt;
      prevPt = pt;
    }
  }

  const dx = lookTarget.x - sim.car.x;
  const dz = lookTarget.z - sim.car.z;
  const desiredYaw = Math.atan2(-dx, -dz);
  const yawDiff = normalizeAngle(desiredYaw - sim.car.yaw);

  const curFwdX = -Math.sin(sim.car.yaw);
  const curFwdZ = -Math.cos(sim.car.yaw);
  const curRightX = Math.cos(sim.car.yaw);
  const curRightZ = -Math.sin(sim.car.yaw);

  // Car-to-car traffic awareness & keep-right lateral passing
  let trafficSlowFactor = 1.0;
  let trafficLateralBias = 0;
  let blockedAheadByVehicle = false;
  if (otherVehicles) {
    for (let i = 0; i < otherVehicles.length; i++) {
      const ov = otherVehicles[i];
      if (ov.id === sim.id) continue;
      const odx = ov.x - sim.car.x;
      const odz = ov.z - sim.car.z;
      const d = Math.hypot(odx, odz);
      if (d < 13.5 && d > 0.05) {
        const longDist = odx * curFwdX + odz * curFwdZ;
        const latDist = odx * curRightX + odz * curRightZ;
        if (longDist > -0.5 && longDist < 12.0 && Math.abs(latDist) < 3.0) {
          // Steer slightly right to pass safely around parked or oncoming car
          const rightTestX = sim.car.x + curFwdX * 2.5 + curRightX * 1.65;
          const rightTestZ = sim.car.z + curFwdZ * 2.5 + curRightZ * 1.65;
          const rightClear = isCarPositionSafeAndClear(
            rightTestX,
            rightTestZ,
            surfaceHeightAt(rightTestX, rightTestZ, sim.car.y),
            boxColliders,
            cylinderColliders,
            undefined,
            sim.id,
            trees,
          );
          if (rightClear && latDist > -1.8 && latDist < 1.1) {
            trafficLateralBias = -0.55;
          } else if (latDist >= 1.1) {
            trafficLateralBias = 0.42;
          }
          if (longDist < 5.2 && Math.abs(latDist) < 2.2) {
            const shouldYield = sim.id > ov.id || (ov.speed !== undefined && Math.abs(ov.speed) < 0.3);
            if (shouldYield) {
              trafficSlowFactor = 0.0;
              blockedAheadByVehicle = true;
            } else {
              trafficSlowFactor = 0.35;
            }
          } else if (longDist < 9.5 && Math.abs(latDist) < 2.4) {
            trafficSlowFactor = Math.min(trafficSlowFactor, 0.45);
          }
        }
      }
    }
  }

  // Probe forward & rear clearances to decide if reverse maneuver is genuinely needed
  const probeAtDist = (distMeters: number, yawVal: number): boolean => {
    const px = sim.car.x + -Math.sin(yawVal) * distMeters;
    const pz = sim.car.z + -Math.cos(yawVal) * distMeters;
    const py = surfaceHeightAt(px, pz, sim.car.y);
    return isCarPositionSafeAndClear(
      px,
      pz,
      py,
      boxColliders,
      cylinderColliders,
      otherVehicles,
      sim.id,
      trees,
      3.85,
    );
  };

  const probeFwdNear = probeAtDist(1.85, sim.car.yaw);
  const probeFwdFar = probeAtDist(3.25, sim.car.yaw);
  const probeFwdClear = probeFwdNear && probeFwdFar;
  const turnSign = yawDiff >= 0 ? 1 : -1;
  const turnArcClear =
    probeAtDist(2.2, sim.car.yaw + turnSign * 0.42) &&
    probeAtDist(3.4, sim.car.yaw + turnSign * 0.72);
  const probeRearNear = probeAtDist(-1.75, sim.car.yaw);
  const probeRearFar = probeAtDist(-2.95, sim.car.yaw);
  const probeRearClear = probeRearNear && probeRearFar;

  // Stuck progress detector while trying to advance
  const checkDistMoved = Math.hypot(sim.car.x - sim.car.lastCarCheckX, sim.car.z - sim.car.lastCarCheckZ);
  if (checkDistMoved > 0.45) {
    sim.car.lastCarCheckX = sim.car.x;
    sim.car.lastCarCheckZ = sim.car.z;
    sim.car.carStuckTimer = 0;
  } else if (sim.car.maneuverMode === 'forward' && !blockedAheadByVehicle) {
    sim.car.carStuckTimer += dt;
  }

  // Trigger reverse ONLY when genuinely needed (blocked ahead, tight U-turn without forward clearance, or pinned)
  if (sim.car.maneuverMode === 'forward' && sim.car.reverseCooldown <= 0 && probeRearNear) {
    const needTightTurnReverse = Math.abs(yawDiff) > 1.85 && !turnArcClear;
    const needObstacleReverse = !probeFwdNear || (!probeFwdFar && !turnArcClear);
    const needUnstickReverse = sim.car.carStuckTimer >= 0.95;
    if (needTightTurnReverse || needObstacleReverse || needUnstickReverse) {
      sim.car.maneuverMode = 'reverse';
      sim.car.reverseTimer = 0;
      sim.car.carStuckTimer = 0;
      // Steer front wheels opposite to desired yaw direction so nose swings toward desiredYaw while reversing
      sim.car.reverseSteerSign = yawDiff >= 0 ? -1 : 1;
    }
  } else if (sim.car.maneuverMode === 'reverse') {
    sim.car.reverseTimer += dt;
    const alignedAndClear = Math.abs(yawDiff) < 0.85 && probeFwdClear;
    const backedEnoughAndClear = sim.car.reverseTimer >= 1.9 && probeFwdNear;
    const rearBlocked = !probeRearNear || (sim.car.reverseTimer > 0.35 && !probeRearFar && Math.abs(yawDiff) < 1.35);
    const maxReverseReached = sim.car.reverseTimer >= 2.8;
    if (alignedAndClear || backedEnoughAndClear || rearBlocked || maxReverseReached) {
      sim.car.maneuverMode = 'forward';
      sim.car.reverseTimer = 0;
      sim.car.reverseCooldown = 0.85;
      sim.car.carStuckTimer = 0;
    }
  }

  let goalSpeed: number;
  let targetSteer: number;
  if (sim.car.maneuverMode === 'reverse') {
    goalSpeed = -MAX_CAR_REVERSE_SPEED * (isLast && distToFinal < 6 ? 0.72 : 1.0);
    targetSteer = sim.car.reverseSteerSign * 0.56;
  } else {
    // Forward driving: natural cornering slowdown and lookahead steering
    const turnFactor = 1 - Math.min(0.68, Math.abs(yawDiff) / Math.PI);
    const finalApproachFactor = isLast && distToFinal < 14 ? clamp(distToFinal / 14, 0.24, 1) : 1;
    const aheadFactor = probeFwdClear ? 1 : turnArcClear ? 0.55 : 0.0;
    goalSpeed = targetSpeed * turnFactor * finalApproachFactor * trafficSlowFactor * aheadFactor;
    targetSteer = clamp(yawDiff * 0.96 + trafficLateralBias, -0.56, 0.56);
  }

  if (sim.car.speed < goalSpeed) {
    sim.car.speed = Math.min(goalSpeed, sim.car.speed + 8.8 * dt);
  } else {
    sim.car.speed = Math.max(goalSpeed, sim.car.speed - 14.5 * dt);
  }

  sim.car.steerAngle += (targetSteer - sim.car.steerAngle) * Math.min(1, dt * 8.5);

  // Speed-coupled bicycle kinematics (zero tank-turning at 0 speed)
  if (Math.abs(sim.car.speed) > 0.08) {
    const wheelbase = 2.35;
    const angularVel = (sim.car.speed / wheelbase) * Math.tan(sim.car.steerAngle);
    sim.car.yaw = normalizeAngle(sim.car.yaw + angularVel * dt);
  }

  // Natural suspension pitch (accel squat / brake dive) & roll (cornering lean)
  const accel = (sim.car.speed - prevSpeed) / dt;
  const targetPitch = clamp(-accel * 0.0038, -0.034, 0.038);
  const targetRoll = clamp(sim.car.speed * Math.sin(sim.car.steerAngle) * 0.0082, -0.044, 0.044);
  sim.car.bodyPitch += (targetPitch - sim.car.bodyPitch) * Math.min(1, dt * 9.5);
  sim.car.bodyRoll += (targetRoll - sim.car.bodyRoll) * Math.min(1, dt * 9.5);

  const fwdX = -Math.sin(sim.car.yaw);
  const fwdZ = -Math.cos(sim.car.yaw);

  let nextX = sim.car.x + fwdX * sim.car.speed * dt;
  let nextZ = sim.car.z + fwdZ * sim.car.speed * dt;
  let probeYawOffset = 0;

  const probeY = surfaceHeightAt(nextX, nextZ, sim.car.y);
  const probeClear = isCarPositionSafeAndClear(
    nextX,
    nextZ,
    probeY,
    boxColliders,
    cylinderColliders,
    otherVehicles,
    sim.id,
    trees,
    3.85,
  );
  if (!probeClear && Math.abs(sim.car.speed) > 0.01) {
    const angles = [0.24, -0.24, 0.48, -0.48, 0.78, -0.78];
    let foundClear = false;
    for (let a = 0; a < angles.length; a++) {
      const testYaw = sim.car.yaw + angles[a];
      const tx = sim.car.x + -Math.sin(testYaw) * sim.car.speed * dt;
      const tz = sim.car.z + -Math.cos(testYaw) * sim.car.speed * dt;
      const ty = surfaceHeightAt(tx, tz, sim.car.y);
      if (
        isCarPositionSafeAndClear(
          tx,
          tz,
          ty,
          boxColliders,
          cylinderColliders,
          otherVehicles,
          sim.id,
          trees,
          3.85,
        )
      ) {
        nextX = tx;
        nextZ = tz;
        probeYawOffset = angles[a] * 0.4;
        foundClear = true;
        break;
      }
    }
    if (!foundClear) {
      const resolved = resolveHorizontalCollisions(
        nextX,
        nextZ,
        sim.car.y,
        boxColliders as BoxCollider[],
        cylinderColliders as CylinderCollider[],
        1.18,
        1.7,
      );
      if (
        !isPointBlockedForVehicleByCane(resolved.x, resolved.z, 1.32) &&
        isCarPositionSafeAndClear(
          resolved.x,
          resolved.z,
          sim.car.y,
          boxColliders,
          cylinderColliders,
          otherVehicles,
          sim.id,
          trees,
          3.75,
        )
      ) {
        nextX = resolved.x;
        nextZ = resolved.z;
      } else {
        nextX = sim.car.x;
        nextZ = sim.car.z;
        sim.car.speed *= 0.25;
      }
    }
  }

  const movedDist = Math.hypot(nextX - sim.car.x, nextZ - sim.car.z);
  sim.car.x = nextX;
  sim.car.z = nextZ;
  sim.car.y = surfaceHeightAt(sim.car.x, sim.car.z, sim.car.y);
  sim.car.yaw = normalizeAngle(sim.car.yaw + probeYawOffset * dt * 2.5);
  sim.car.wheelSpin += sim.car.speed * dt * 3.1;

  // Keep driver seated properly inside driver seat while inside car
  const driverSeatY = 0.05 + (CAR_SEATS[0].seatY - 0.42);
  const seatWorld = carLocalToWorld(
    sim.car,
    CAR_SEATS[0].localX,
    driverSeatY,
    CAR_SEATS[0].localZ,
  );
  sim.personX = seatWorld.x;
  sim.personY = sim.car.y;
  sim.personZ = seatWorld.z;
  sim.personYaw = sim.car.yaw;

  const expectedStep = Math.max(0.01, Math.abs(sim.car.speed) * dt);
  return {
    reachedEnd: false,
    blockedDist: Math.max(0, expectedStep - movedDist),
  };
}

function stepFootNavigationTowards(
  sim: CollectorBotSimState,
  goalX: number,
  goalZ: number,
  speedMps: number,
  dt: number,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  trees?: readonly TreeSpec[],
): { moved: number; distToGoal: number } {
  let targetX = goalX;
  let targetZ = goalZ;
  if (sim.routeWaypoints.length > 0 && sim.routeCursor < sim.routeWaypoints.length) {
    const wp = sim.routeWaypoints[sim.routeCursor];
    const dWp = Math.hypot(wp.x - sim.personX, wp.z - sim.personZ);
    if (dWp < 2.2 && sim.routeCursor < sim.routeWaypoints.length - 1) {
      sim.routeCursor += 1;
    }
    const activeWp = sim.routeWaypoints[sim.routeCursor];
    targetX = activeWp.x;
    targetZ = activeWp.z;
  }

  const dx = targetX - sim.personX;
  const dz = targetZ - sim.personZ;
  const distToTarget = Math.hypot(dx, dz);
  const distToGoal = Math.hypot(goalX - sim.personX, goalZ - sim.personZ);

  if (distToTarget < 0.08) {
    sim.personSpeed = 0;
    return { moved: 0, distToGoal };
  }

  const desiredYaw = Math.atan2(-dx, -dz);
  const stepDist = Math.min(distToTarget, speedMps * dt);

  const candidateAngles = [
    0,
    0.36,
    -0.36,
    0.72,
    -0.72,
    1.12,
    -1.12,
    1.57,
    -1.57,
    2.1,
    -2.1,
  ];
  let bestX = sim.personX;
  let bestZ = sim.personZ;
  let bestYaw = desiredYaw;
  let foundClear = false;
  let bestProgressScore = -Infinity;

  for (let i = 0; i < candidateAngles.length; i++) {
    const offset = candidateAngles[i];
    const tryYaw = desiredYaw + offset;
    const vx = -Math.sin(tryYaw);
    const vz = -Math.cos(tryYaw);

    const lookX = sim.personX + vx * Math.max(stepDist, 0.78);
    const lookZ = sim.personZ + vz * Math.max(stepDist, 0.78);
    const lookY = surfaceHeightAt(lookX, lookZ, sim.personY);

    if (
      isFootPositionClearOfObstacles(
        lookX,
        lookZ,
        lookY,
        boxColliders,
        cylinderColliders,
        0.44,
        trees,
      )
    ) {
      const tx = sim.personX + vx * stepDist;
      const tz = sim.personZ + vz * stepDist;
      const ty = surfaceHeightAt(tx, tz, sim.personY);
      if (
        isFootPositionClearOfObstacles(
          tx,
          tz,
          ty,
          boxColliders,
          cylinderColliders,
          0.38,
          trees,
        )
      ) {
        const score = Math.cos(offset) - Math.abs(offset) * 0.12;
        if (score > bestProgressScore) {
          bestProgressScore = score;
          bestX = tx;
          bestZ = tz;
          bestYaw = tryYaw;
          foundClear = true;
          if (i === 0) break;
        }
      }
    }
  }

  if (!foundClear) {
    const vx = -Math.sin(desiredYaw);
    const vz = -Math.cos(desiredYaw);
    const rawX = sim.personX + vx * stepDist * 0.6;
    const rawZ = sim.personZ + vz * stepDist * 0.6;
    const resolved = resolveHorizontalCollisions(
      rawX,
      rawZ,
      sim.personY,
      boxColliders as BoxCollider[],
      cylinderColliders as CylinderCollider[],
      0.42,
      1.78,
    );
    if (
      isFootPositionClearOfObstacles(
        resolved.x,
        resolved.z,
        sim.personY,
        boxColliders,
        cylinderColliders,
        0.38,
        trees,
      )
    ) {
      bestX = resolved.x;
      bestZ = resolved.z;
    }
  }

  const moved = Math.hypot(bestX - sim.personX, bestZ - sim.personZ);
  sim.personX = bestX;
  sim.personZ = bestZ;
  sim.personY = surfaceHeightAt(sim.personX, sim.personZ, sim.personY);
  sim.personYaw = lerpAngle(sim.personYaw, bestYaw, dt * 10);
  sim.personSpeed = moved / Math.max(0.001, dt);
  sim.walkDistance += moved;

  return { moved, distToGoal: Math.hypot(goalX - sim.personX, goalZ - sim.personZ) };
}

function hasClearThrowSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  trees?: readonly TreeSpec[],
  obstacleIndex?: WorldObstacleSnagIndex | null,
  ay?: number,
  by?: number,
): boolean {
  if (
    obstacleIndex &&
    ay !== undefined &&
    by !== undefined &&
    obstacleIndex.evaluateSolidSegmentBlock(ax, ay, az, bx, by, bz)
  ) {
    return false;
  }
  const dx = bx - ax;
  const dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.8) return true;
  const steps = Math.max(4, Math.ceil(len / 0.85));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const px = ax + dx * t;
    const pz = az + dz * t;
    // Parabolic throw passes around 1.2..2.8m high; check obstacles reaching into throw corridor
    for (let i = 0; i < boxColliders.length; i++) {
      const b = boxColliders[i];
      if (b.maxY < 1.1 || b.minY > 3.2) continue;
      if (px >= b.minX - 0.35 && px <= b.maxX + 0.35 && pz >= b.minZ - 0.35 && pz <= b.maxZ + 0.35) {
        return false;
      }
    }
    for (let i = 0; i < cylinderColliders.length; i++) {
      const c = cylinderColliders[i];
      if (c.maxY < 1.1 || c.minY > 3.2) continue;
      const r = c.radius + 0.35;
      if ((px - c.x) * (px - c.x) + (pz - c.z) * (pz - c.z) <= r * r) {
        return false;
      }
    }
    if (trees) {
      for (let i = 0; i < trees.length; i++) {
        const tr = trees[i];
        const r = 0.52 * tr.scale;
        if ((px - tr.x) * (px - tr.x) + (pz - tr.z) * (pz - tr.z) <= r * r) {
          return false;
        }
      }
    }
  }
  return true;
}

function findAlternateFootAccessPoint(
  sim: CollectorBotSimState,
  targetCand: MarimbaCutKiteCandidate | null,
  goalX: number,
  goalZ: number,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  trees?: readonly TreeSpec[],
): Array<{ x: number; z: number }> {
  let altGoalX = goalX;
  let altGoalZ = goalZ;
  if (targetCand) {
    const pos = targetCand.trailingPositions;
    const nCount = pos ? Math.min(targetCand.trailingNodeCount ?? 0, Math.floor(pos.length / 3)) : 0;
    let bestClearDist = Infinity;
    for (let i = 0; i < nCount; i++) {
      const px = pos![i * 3];
      const pz = pos![i * 3 + 2];
      const py = surfaceHeightAt(px, pz);
      if (isFootPositionClearOfObstacles(px, pz, py, boxColliders, cylinderColliders, 0.44, trees)) {
        const d = Math.hypot(px - sim.personX, pz - sim.personZ);
        if (d < bestClearDist) {
          bestClearDist = d;
          altGoalX = px;
          altGoalZ = pz;
        }
      }
    }
  }

  // Prefer clear staging spot at comfortable marimba throw distance (3.5..13.5m) with clear throw sight
  const range = Math.min(13.0, sim.marimbaSpec.maxRangeMeters * 0.72);
  let bestSpot = { x: altGoalX, z: altGoalZ };
  let bestScore = Infinity;
  const radii = [4.0, 6.5, 9.5, range];
  for (let rIdx = 0; rIdx < radii.length; rIdx++) {
    const rad = radii[rIdx];
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const sx = altGoalX + Math.cos(ang) * rad;
      const sz = altGoalZ + Math.sin(ang) * rad;
      const sy = surfaceHeightAt(sx, sz);
      if (isFootPositionClearOfObstacles(sx, sz, sy, boxColliders, cylinderColliders, 0.45, trees)) {
        const dFromMe = Math.hypot(sx - sim.personX, sz - sim.personZ);
        const clearThrow = hasClearThrowSight(sx, sz, goalX, goalZ, boxColliders, cylinderColliders, trees);
        const penalty = (clearThrow ? 0 : 120) + (dFromMe < 1.8 ? 14 : 0);
        const score = dFromMe + penalty;
        if (score < bestScore) {
          bestScore = score;
          bestSpot = { x: sx, z: sz };
        }
      }
    }
  }

  const graphRoute = computeGraphPath(sim.personX, sim.personZ, bestSpot.x, bestSpot.z, false, {
    boxColliders,
    cylinderColliders,
    trees,
    surfaceHeightAt,
  });
  return [...graphRoute, bestSpot];
}

function getBestCarDoorPoint(
  car: Pick<CollectorCarRuntimeState, 'x' | 'y' | 'z' | 'yaw'>,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  trees?: readonly TreeSpec[],
): Vec3 {
  const leftDoor = carLocalToWorld(car, 1.38, 0, 0.15);
  if (
    isFootPositionClearOfObstacles(
      leftDoor.x,
      leftDoor.z,
      car.y,
      boxColliders,
      cylinderColliders,
      0.4,
      trees,
    )
  ) {
    return leftDoor;
  }
  const rightDoor = carLocalToWorld(car, -1.38, 0, 0.15);
  if (
    isFootPositionClearOfObstacles(
      rightDoor.x,
      rightDoor.z,
      car.y,
      boxColliders,
      cylinderColliders,
      0.4,
      trees,
    )
  ) {
    return rightDoor;
  }
  return leftDoor;
}

export function stepCollectorBotSimulation(
  sim: CollectorBotSimState,
  opts: StepCollectorBotOptions,
): CollectorMarimbaHookRef | null {
  const dt = clamp(opts.dt, 0.001, 0.05);
  const {
    elapsedTime,
    surfaceHeightAt,
    boxColliders,
    cylinderColliders,
    trees,
    cutKites,
    otherCharacters,
    otherVehicles,
    claimedCutIds,
    obstacleIndex,
    onCutKiteCollected,
  } = opts;

  const pathObs: GraphPathObstacles = {
    boxColliders,
    cylinderColliders,
    trees,
    surfaceHeightAt,
  };

  sim.phaseTimer += dt;
  sim.marimbaThrowAnimTimer = Math.max(0, sim.marimbaThrowAnimTimer - dt);
  sim.retryDelayTimer = Math.max(0, sim.retryDelayTimer - dt);

  const handOrigin: Vec3 = {
    x: sim.personX - Math.cos(sim.personYaw) * 0.24 - Math.sin(sim.personYaw) * 0.28,
    y: sim.personY + 1.24,
    z: sim.personZ + Math.sin(sim.personYaw) * 0.24 - Math.cos(sim.personYaw) * 0.28,
  };

  const targetCand = sim.targetCutId
    ? cutKites.find((c) => c.cutState.cutId === sim.targetCutId && !c.cutState.collected) ?? null
    : null;

  const segmentCycle: ReadonlyArray<'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line'> = [
    'trailing_line',
    'rabiola',
    'kite_body',
    'branch_line',
  ];
  const preferredSeg =
    sim.throwAttempts > 0 ? segmentCycle[sim.throwAttempts % segmentCycle.length] : undefined;

  if (targetCand) {
    claimedCutIds?.add(targetCand.cutState.cutId);
    const sampled = sampleCandidateAimPoint(targetCand, sim.personX, sim.personZ, preferredSeg);
    sim.targetAimPoint = sampled.point;
    sim.targetAimKind = sampled.kind;
  } else if (
    sim.phase !== 'driving_patrol' &&
    sim.phase !== 'returning_to_car' &&
    sim.phase !== 'entering_car'
  ) {
    resetMarimbaPhysicsState(sim.marimba, handOrigin);
    sim.targetCutId = null;
    const nextMatch = selectTargetVoada(sim, cutKites, elapsedTime, claimedCutIds);
    if (nextMatch && !sim.isInsideCar && sim.phase !== 'exiting_car') {
      sim.targetCutId = nextMatch.candidate.cutState.cutId;
      sim.targetAimPoint = nextMatch.aimPoint;
      sim.targetAimKind = nextMatch.aimKind;
      claimedCutIds?.add(sim.targetCutId);
      sim.phase = 'walking_to_target';
      sim.phaseTimer = 0;
      sim.routeWaypoints = findAlternateFootAccessPoint(
        sim,
        nextMatch.candidate,
        sim.targetAimPoint.x,
        sim.targetAimPoint.z,
        surfaceHeightAt,
        boxColliders,
        cylinderColliders,
        trees,
      );
      sim.routeCursor = 0;
      sim.stuckTimer = 0;
      sim.alternateRouteAttempts = 0;
    } else if (!sim.isInsideCar && sim.phase !== 'exiting_car') {
      const doorPos = getBestCarDoorPoint(sim.car, boxColliders, cylinderColliders, trees);
      sim.phase = 'returning_to_car';
      sim.phaseTimer = 0;
      sim.routeWaypoints = computeGraphPath(
        sim.personX,
        sim.personZ,
        doorPos.x,
        doorPos.z,
        false,
        pathObs,
      );
      sim.routeCursor = 0;
    } else {
      sim.isInsideCar = true;
      sim.phase = 'driving_patrol';
      sim.phaseTimer = 0;
      sim.parkTarget = null;
      sim.parkTargetAimRef = null;
      sim.routeWaypoints = buildPatrolRouteForCollector(sim, pathObs);
      sim.routeCursor = 0;
    }
  }

  // ----------------------------------------------------------------
  // PHASE 1: DRIVING PATROL (inside car along Estrada & Canavial carreadores)
  // ----------------------------------------------------------------
  if (sim.phase === 'driving_patrol') {
    sim.isInsideCar = true;

    const targetMatch = selectTargetVoada(sim, cutKites, elapsedTime, claimedCutIds);
    if (targetMatch) {
      sim.targetCutId = targetMatch.candidate.cutState.cutId;
      sim.targetAimPoint = targetMatch.aimPoint;
      sim.targetAimKind = targetMatch.aimKind;
      claimedCutIds?.add(sim.targetCutId);
      const park = findSafeRoadParkingSpot(
        sim.targetAimPoint.x,
        sim.targetAimPoint.z,
        surfaceHeightAt,
        boxColliders,
        cylinderColliders,
        otherVehicles,
        sim.id,
        trees,
      );
      sim.parkTarget = park;
      sim.parkTargetAimRef = { x: sim.targetAimPoint.x, z: sim.targetAimPoint.z };
      sim.routeWaypoints = computeGraphPath(sim.car.x, sim.car.z, park.x, park.z, true, pathObs);
      sim.routeCursor = 0;
      sim.carRouteProgressDist = Math.hypot(park.x - sim.car.x, park.z - sim.car.z);
      sim.carRouteStuckTimer = 0;
      sim.alternateRouteAttempts = 0;
      sim.phase = 'driving_to_park';
      sim.phaseTimer = 0;
      return null;
    }

    if (sim.routeWaypoints.length === 0 || sim.routeCursor >= sim.routeWaypoints.length) {
      sim.routeWaypoints = buildPatrolRouteForCollector(sim, pathObs);
      sim.routeCursor = 0;
      sim.carRouteStuckTimer = 0;
    }
    const step = advanceCollectorCarAlongRoute(
      sim,
      MAX_CAR_PATROL_SPEED,
      dt,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
      otherVehicles,
      trees,
    );
    if (step.blockedDist > 0.08 && Math.abs(sim.car.speed) < 0.6) {
      sim.carRouteStuckTimer += dt;
    } else {
      sim.carRouteStuckTimer = Math.max(0, sim.carRouteStuckTimer - dt * 0.5);
    }
    if (step.reachedEnd || sim.carRouteStuckTimer > 4.5) {
      sim.carRouteStuckTimer = 0;
      sim.routeWaypoints = buildPatrolRouteForCollector(sim, pathObs);
      sim.routeCursor = 0;
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 2: DRIVING TO SAFE PARKING SPOT NEAR TARGET VOADA
  // ----------------------------------------------------------------
  if (sim.phase === 'driving_to_park') {
    sim.isInsideCar = true;
    const aimMovedFar =
      sim.parkTargetAimRef !== null &&
      Math.hypot(
        sim.targetAimPoint.x - sim.parkTargetAimRef.x,
        sim.targetAimPoint.z - sim.parkTargetAimRef.z,
      ) > 14;

    if (!sim.parkTarget || aimMovedFar) {
      sim.parkTarget = findSafeRoadParkingSpot(
        sim.targetAimPoint.x,
        sim.targetAimPoint.z,
        surfaceHeightAt,
        boxColliders,
        cylinderColliders,
        otherVehicles,
        sim.id,
        trees,
      );
      sim.parkTargetAimRef = { x: sim.targetAimPoint.x, z: sim.targetAimPoint.z };
      sim.routeWaypoints = computeGraphPath(
        sim.car.x,
        sim.car.z,
        sim.parkTarget.x,
        sim.parkTarget.z,
        true,
        pathObs,
      );
      sim.routeCursor = 0;
      sim.carRouteProgressDist = Math.hypot(sim.parkTarget.x - sim.car.x, sim.parkTarget.z - sim.car.z);
      sim.carRouteStuckTimer = 0;
    }

    const distToPark = Math.hypot(sim.car.x - sim.parkTarget.x, sim.car.z - sim.parkTarget.z);
    if (distToPark <= 2.6) {
      // Slow gently to a safe stop before opening door
      sim.car.speed = Math.abs(sim.car.speed) <= 18 * dt ? 0 : sim.car.speed - Math.sign(sim.car.speed) * 18 * dt;
      sim.car.bodyPitch += (0 - sim.car.bodyPitch) * Math.min(1, dt * 10);
      sim.car.bodyRoll += (0 - sim.car.bodyRoll) * Math.min(1, dt * 10);
      if (Math.abs(sim.car.speed) <= 0.25) {
        sim.car.speed = 0;
        sim.car.bodyPitch = 0;
        sim.car.bodyRoll = 0;
        const driverSeatY = 0.05 + (CAR_SEATS[0].seatY - 0.42);
        const seatWorld = carLocalToWorld(
          sim.car,
          CAR_SEATS[0].localX,
          driverSeatY,
          CAR_SEATS[0].localZ,
        );
        const exitPt = getBestCarDoorPoint(sim.car, boxColliders, cylinderColliders, trees);
        sim.isInsideCar = false;
        sim.personX = seatWorld.x;
        sim.personY = sim.car.y;
        sim.personZ = seatWorld.z;
        sim.personYaw = sim.car.yaw;
        sim.personSpeed = 0;
        sim.exitStart = { x: seatWorld.x, z: seatWorld.z };
        sim.exitTarget = { x: exitPt.x, z: exitPt.z };
        sim.phase = 'exiting_car';
        sim.phaseTimer = 0;
      }
      return null;
    }

    const step = advanceCollectorCarAlongRoute(
      sim,
      MAX_CAR_PARK_SPEED,
      dt,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
      otherVehicles,
      trees,
    );

    const newDistToPark = Math.hypot(sim.car.x - sim.parkTarget.x, sim.car.z - sim.parkTarget.z);
    if (step.reachedEnd && newDistToPark <= 5.8) {
      sim.car.speed = 0;
      const driverSeatY = 0.05 + (CAR_SEATS[0].seatY - 0.42);
      const seatWorld = carLocalToWorld(
        sim.car,
        CAR_SEATS[0].localX,
        driverSeatY,
        CAR_SEATS[0].localZ,
      );
      const exitPt = getBestCarDoorPoint(sim.car, boxColliders, cylinderColliders, trees);
      sim.isInsideCar = false;
      sim.personX = seatWorld.x;
      sim.personY = sim.car.y;
      sim.personZ = seatWorld.z;
      sim.personYaw = sim.car.yaw;
      sim.personSpeed = 0;
      sim.exitStart = { x: seatWorld.x, z: seatWorld.z };
      sim.exitTarget = { x: exitPt.x, z: exitPt.z };
      sim.phase = 'exiting_car';
      sim.phaseTimer = 0;
      return null;
    }

    if (newDistToPark < sim.carRouteProgressDist - 0.65) {
      sim.carRouteProgressDist = newDistToPark;
      sim.carRouteStuckTimer = 0;
    } else {
      sim.carRouteStuckTimer += dt;
      if (sim.carRouteStuckTimer >= 5.5) {
        sim.carRouteStuckTimer = 0;
        sim.alternateRouteAttempts += 1;
        if (sim.alternateRouteAttempts <= 2) {
          sim.routeWaypoints = computeGraphPath(
            sim.car.x,
            sim.car.z,
            sim.parkTarget.x,
            sim.parkTarget.z,
            true,
            {
              ...pathObs,
              avoidPoint: { x: sim.car.x, z: sim.car.z, radius: 10 },
            },
          );
          sim.routeCursor = 0;
        } else {
          // Route to kite is blocked -> cooldown and pick another kite or resume patrol
          if (sim.targetCutId) {
            sim.unreachableCooldowns.set(sim.targetCutId, elapsedTime + 15);
          }
          sim.targetCutId = null;
          sim.parkTarget = null;
          sim.parkTargetAimRef = null;
          sim.phase = 'driving_patrol';
          sim.phaseTimer = 0;
          sim.routeWaypoints = buildPatrolRouteForCollector(sim, pathObs);
          sim.routeCursor = 0;
        }
      }
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 3: CHARACTER EXITS PARKED CAR SMOOTHLY (WALK STEP-OUT ANIMATION)
  // ----------------------------------------------------------------
  if (sim.phase === 'exiting_car') {
    sim.car.speed = 0;
    sim.isInsideCar = false;
    const exitPt =
      sim.exitTarget ?? getBestCarDoorPoint(sim.car, boxColliders, cylinderColliders, trees);
    const startPt = sim.exitStart ?? { x: sim.personX, z: sim.personZ };

    const exitDuration = 0.45;
    const alpha = clamp(sim.phaseTimer / exitDuration, 0, 1);
    const prevX = sim.personX;
    const prevZ = sim.personZ;
    const candX = startPt.x + (exitPt.x - startPt.x) * alpha;
    const candZ = startPt.z + (exitPt.z - startPt.z) * alpha;
    const stepMoved = Math.hypot(candX - prevX, candZ - prevZ);
    sim.personX = candX;
    sim.personZ = candZ;
    sim.personY = surfaceHeightAt(sim.personX, sim.personZ, sim.car.y);
    const faceTargetYaw = Math.atan2(
      -(sim.targetAimPoint.x - sim.personX),
      -(sim.targetAimPoint.z - sim.personZ),
    );
    const doorOutYaw = Math.atan2(-(exitPt.x - startPt.x), -(exitPt.z - startPt.z));
    sim.personYaw = lerpAngle(sim.personYaw, alpha < 0.7 ? doorOutYaw : faceTargetYaw, dt * 10);
    sim.personSpeed = Math.max(1.8, stepMoved / Math.max(0.001, dt));
    sim.walkDistance += stepMoved;

    if (alpha >= 1) {
      sim.personSpeed = 0;
      sim.exitStart = null;
      sim.exitTarget = null;
      sim.phase = 'walking_to_target';
      sim.phaseTimer = 0;
      sim.routeWaypoints = findAlternateFootAccessPoint(
        sim,
        targetCand,
        sim.targetAimPoint.x,
        sim.targetAimPoint.z,
        surfaceHeightAt,
        boxColliders,
        cylinderColliders,
        trees,
      );
      sim.routeCursor = 0;
      sim.lastProgressDist = Math.hypot(
        sim.targetAimPoint.x - sim.personX,
        sim.targetAimPoint.z - sim.personZ,
      );
      sim.stuckTimer = 0;
      sim.alternateRouteAttempts = 0;
      resetMarimbaPhysicsState(sim.marimba, handOrigin);
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 4: WALKING TOWARDS TARGET PIPÃO / TRAILING LINE (NO OBSTACLE/CANE CLIPPING)
  // ----------------------------------------------------------------
  if (sim.phase === 'walking_to_target' && targetCand) {
    sim.isInsideCar = false;
    const k = targetCand.cutState;
    const distToAim = Math.hypot(
      sim.targetAimPoint.x - sim.personX,
      sim.targetAimPoint.z - sim.personZ,
    );
    const dist3DAim = Math.hypot(
      sim.targetAimPoint.x - handOrigin.x,
      sim.targetAimPoint.y - handOrigin.y,
      sim.targetAimPoint.z - handOrigin.z,
    );

    const minThrowDist = 2.6;
    const throwEngageDist = Math.max(4.8, sim.marimbaSpec.maxRangeMeters * 0.78);

    // If too close to aim point (<2.6m), step back to a clear throwing standoff rather than auto-collecting
    if (distToAim < minThrowDist) {
      const awayDx = sim.personX - sim.targetAimPoint.x;
      const awayDz = sim.personZ - sim.targetAimPoint.z;
      const awayLen = Math.hypot(awayDx, awayDz) || 1;
      const standoffX = sim.targetAimPoint.x + (awayDx / awayLen) * 4.2;
      const standoffZ = sim.targetAimPoint.z + (awayDz / awayLen) * 4.2;
      stepFootNavigationTowards(
        sim,
        standoffX,
        standoffZ,
        COLLECTOR_WALK_SPEED,
        dt,
        surfaceHeightAt,
        boxColliders,
        cylinderColliders,
        trees,
      );
      return null;
    }

    const clearThrow = hasClearThrowSight(
      sim.personX,
      sim.personZ,
      sim.targetAimPoint.x,
      sim.targetAimPoint.z,
      boxColliders,
      cylinderColliders,
      trees,
      obstacleIndex,
      handOrigin.y,
      sim.targetAimPoint.y,
    );
    const atEndOfRoute =
      sim.routeWaypoints.length === 0 ||
      (sim.routeCursor >= sim.routeWaypoints.length - 1 &&
        Math.hypot(
          sim.routeWaypoints[sim.routeWaypoints.length - 1].x - sim.personX,
          sim.routeWaypoints[sim.routeWaypoints.length - 1].z - sim.personZ,
        ) <= 1.6);

    // Enter real marimba throwing stance once in valid throwing range with clear line (or at best reachable vantage)
    if (
      (dist3DAim <= throwEngageDist && clearThrow) ||
      (atEndOfRoute && dist3DAim <= sim.marimbaSpec.maxRangeMeters * 0.92)
    ) {
      sim.personSpeed = 0;
      sim.personYaw = Math.atan2(
        -(sim.targetAimPoint.x - sim.personX),
        -(sim.targetAimPoint.z - sim.personZ),
      );
      sim.phase = 'aiming_marimba';
      sim.phaseTimer = 0;
      sim.throwAttempts = 0;
      resetMarimbaPhysicsState(sim.marimba, handOrigin);
      startMarimbaCharge(sim.marimba);
      return null;
    }

    const walkSpeed = distToAim > 16 ? COLLECTOR_RUN_SPEED : COLLECTOR_WALK_SPEED;
    stepFootNavigationTowards(
      sim,
      sim.targetAimPoint.x,
      sim.targetAimPoint.z,
      walkSpeed,
      dt,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
      trees,
    );

    if (distToAim < sim.lastProgressDist - 0.35) {
      sim.lastProgressDist = distToAim;
      sim.stuckTimer = 0;
    } else {
      sim.stuckTimer += dt;
      // If stopped at cane/obstacle edge already within max marimba throw reach, throw from here!
      if (sim.stuckTimer >= 0.85 && dist3DAim <= sim.marimbaSpec.maxRangeMeters * 0.92) {
        sim.personSpeed = 0;
        sim.personYaw = Math.atan2(
          -(sim.targetAimPoint.x - sim.personX),
          -(sim.targetAimPoint.z - sim.personZ),
        );
        sim.phase = 'aiming_marimba';
        sim.phaseTimer = 0;
        sim.throwAttempts = 0;
        sim.stuckTimer = 0;
        resetMarimbaPhysicsState(sim.marimba, handOrigin);
        startMarimbaCharge(sim.marimba);
        return null;
      }

      if (sim.stuckTimer >= 1.55) {
        sim.stuckTimer = 0;
        sim.alternateRouteAttempts += 1;
        if (sim.alternateRouteAttempts <= 2) {
          sim.routeWaypoints = findAlternateFootAccessPoint(
            sim,
            targetCand,
            sim.targetAimPoint.x,
            sim.targetAimPoint.z,
            surfaceHeightAt,
            boxColliders,
            cylinderColliders,
            trees,
          );
          sim.routeCursor = 0;
        } else {
          sim.unreachableCooldowns.set(k.cutId, elapsedTime + 12);
          sim.targetCutId = null;
          const doorPos = getBestCarDoorPoint(sim.car, boxColliders, cylinderColliders, trees);
          sim.phase = 'returning_to_car';
          sim.phaseTimer = 0;
          sim.routeWaypoints = computeGraphPath(
            sim.personX,
            sim.personZ,
            doorPos.x,
            doorPos.z,
            false,
            pathObs,
          );
          sim.routeCursor = 0;
        }
      }
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 5-7: REAL MARIMBA AIM -> THROW -> REEL & NATURAL RETRY
  // ----------------------------------------------------------------
  if (
    (sim.phase === 'aiming_marimba' ||
      sim.phase === 'throwing_marimba' ||
      sim.phase === 'reeling_marimba') &&
    targetCand
  ) {
    sim.isInsideCar = false;
    sim.personSpeed = 0;

    const dx = sim.targetAimPoint.x - sim.personX;
    const dz = sim.targetAimPoint.z - sim.personZ;
    const horizAimDist = Math.hypot(dx, dz);
    sim.personYaw = lerpAngle(sim.personYaw, Math.atan2(-dx, -dz), dt * 9);

    if (
      sim.phase === 'aiming_marimba' &&
      horizAimDist > sim.marimbaSpec.maxRangeMeters * 0.94 &&
      sim.marimba.phase !== 'snagged_target'
    ) {
      resetMarimbaPhysicsState(sim.marimba, handOrigin);
      sim.phase = 'walking_to_target';
      sim.phaseTimer = 0;
      sim.routeWaypoints = findAlternateFootAccessPoint(
        sim,
        targetCand,
        sim.targetAimPoint.x,
        sim.targetAimPoint.z,
        surfaceHeightAt,
        boxColliders,
        cylinderColliders,
        trees,
      );
      sim.routeCursor = 0;
      return null;
    }

    // Ballistic aim compensating gravity vs built-in ergonomic +0.19 lift in releaseMarimbaThrow
    const desiredCharge = clamp(
      horizAimDist / Math.max(8, sim.marimbaSpec.maxRangeMeters * 0.88) +
        (sim.throwAttempts > 0 ? (sim.throwAttempts % 2 === 1 ? 0.08 : -0.05) : 0),
      0.28,
      0.97,
    );
    const estSpeed = sim.marimbaSpec.throwSpeedMps * (0.48 + 0.52 * desiredCharge);
    const estFlightT = horizAimDist / Math.max(6, estSpeed * 0.9);
    const gravDrop = 0.5 * 9.81 * estFlightT * estFlightT;
    const builtInLift = 0.18 * horizAimDist;
    const retryLiftAdj =
      sim.throwAttempts > 0 ? ((sim.throwAttempts % 3) - 1) * 0.055 * horizAimDist : 0;

    const dy = sim.targetAimPoint.y - handOrigin.y;
    const rawAimX = sim.targetAimPoint.x - handOrigin.x;
    const rawAimY =
      dy + clamp(gravDrop - builtInLift + retryLiftAdj, -0.1 * horizAimDist, 0.45 * horizAimDist);
    const rawAimZ = sim.targetAimPoint.z - handOrigin.z;
    const aimLen = Math.hypot(rawAimX, rawAimY, rawAimZ) || 1;
    const aimDir: Vec3 = {
      x: rawAimX / aimLen,
      y: rawAimY / aimLen,
      z: rawAimZ / aimLen,
    };

    if (sim.phase === 'aiming_marimba') {
      if (sim.retryDelayTimer > 0) {
        if (sim.retryDelayTimer > 0.1) {
          const perpX = -dz / Math.max(1, horizAimDist);
          const perpZ = dx / Math.max(1, horizAimDist);
          const stepM = 2.65 * dt;
          let candX = sim.personX + perpX * sim.aimJitterSign * stepM;
          let candZ = sim.personZ + perpZ * sim.aimJitterSign * stepM;
          let candY = surfaceHeightAt(candX, candZ, sim.personY);
          if (
            !isFootPositionClearOfObstacles(
              candX,
              candZ,
              candY,
              boxColliders,
              cylinderColliders,
              0.42,
              trees,
            )
          ) {
            // Flip flank side only if current direction hits obstacle/cane
            sim.aimJitterSign = sim.aimJitterSign > 0 ? -1 : 1;
            candX = sim.personX + perpX * sim.aimJitterSign * stepM;
            candZ = sim.personZ + perpZ * sim.aimJitterSign * stepM;
            candY = surfaceHeightAt(candX, candZ, sim.personY);
          }
          if (
            isFootPositionClearOfObstacles(
              candX,
              candZ,
              candY,
              boxColliders,
              cylinderColliders,
              0.42,
              trees,
            )
          ) {
            const moved = Math.hypot(candX - sim.personX, candZ - sim.personZ);
            sim.personX = candX;
            sim.personY = candY;
            sim.personZ = candZ;
            sim.personSpeed = moved / Math.max(0.001, dt);
            sim.walkDistance += moved;
          }
        }
        stepMarimbaPhysics(sim.marimba, {
          spec: sim.marimbaSpec,
          handOrigin,
          aimDir,
          isChargingHeld: false,
          isReelingHeld: false,
          reelPulseTriggered: false,
          trees,
          boxColliders,
          cylinderColliders,
          characters: otherCharacters,
          cutKites,
          obstacleIndex,
          groundHeightFn: surfaceHeightAt,
          dt,
        });
        return null;
      }

      if (sim.marimba.phase === 'idle') {
        startMarimbaCharge(sim.marimba);
      }

      const stillCharging = sim.marimba.chargeAlpha < desiredCharge && sim.phaseTimer < 0.72;
      stepMarimbaPhysics(sim.marimba, {
        spec: sim.marimbaSpec,
        handOrigin,
        aimDir,
        isChargingHeld: stillCharging,
        isReelingHeld: false,
        reelPulseTriggered: false,
        trees,
        boxColliders,
        cylinderColliders,
        characters: otherCharacters,
        cutKites,
        obstacleIndex,
        groundHeightFn: surfaceHeightAt,
        dt,
      });

      if (!stillCharging && sim.marimba.phase === 'charging') {
        releaseMarimbaThrow(sim.marimba, sim.marimbaSpec, handOrigin, aimDir);
        sim.phase = 'throwing_marimba';
        sim.phaseTimer = 0;
        sim.throwFlightTimer = 0;
        sim.marimbaThrowAnimTimer = 0.34;
        sim.throwAttempts += 1;
      } else if (sim.marimba.phase === 'flying') {
        sim.phase = 'throwing_marimba';
        sim.phaseTimer = 0;
        sim.throwFlightTimer = 0;
        sim.marimbaThrowAnimTimer = 0.34;
        sim.throwAttempts += 1;
      }
      return null;
    }

    // Throwing or Reeling: step real marimba physics
    sim.throwFlightTimer += dt;
    const isSnagged = sim.marimba.phase === 'snagged_target';
    const isRetracting = sim.marimba.phase === 'reeling';
    const shouldHoldReel = isSnagged || isRetracting;

    const mRes = stepMarimbaPhysics(sim.marimba, {
      spec: sim.marimbaSpec,
      handOrigin,
      aimDir,
      isChargingHeld: false,
      isReelingHeld: shouldHoldReel,
      reelPulseTriggered:
        isSnagged && Math.floor(sim.phaseTimer * 3) !== Math.floor((sim.phaseTimer - dt) * 3),
      trees,
      boxColliders,
      cylinderColliders,
      characters: otherCharacters,
      cutKites,
      obstacleIndex,
      groundHeightFn: surfaceHeightAt,
      dt,
    });

    if (mRes.arrivedCutKite) {
      const arrived = mRes.arrivedCutKite;
      onCutKiteCollected?.(arrived.cutId);
      sim.collectedCount += 1;
      sim.stowedKiteInfo = {
        modelId: arrived.modelId,
        customization: arrived.customization
          ? cloneCustomization(arrived.customization)
          : createDefaultCustomizationForModel(arrived.modelId),
        hasRabiola: kiteHasRabiola(arrived.modelId),
        rabiolaPalette: arrived.rabiolaPalette ? [...arrived.rabiolaPalette] : undefined,
      };
      sim.targetCutId = null;
      resetMarimbaPhysicsState(sim.marimba, handOrigin);
      const doorPos = getBestCarDoorPoint(sim.car, boxColliders, cylinderColliders, trees);
      sim.phase = 'returning_to_car';
      sim.phaseTimer = 0;
      sim.routeWaypoints = computeGraphPath(
        sim.personX,
        sim.personZ,
        doorPos.x,
        doorPos.z,
        false,
        pathObs,
      );
      sim.routeCursor = 0;
      return null;
    }

    if (sim.marimba.phase === 'snagged_target') {
      sim.phase = 'reeling_marimba';
      if (
        sim.marimba.hookedCutId &&
        sim.marimba.hookedSegmentKind &&
        sim.marimba.hookedParamU !== null
      ) {
        return {
          cutId: sim.marimba.hookedCutId,
          segmentKind: sim.marimba.hookedSegmentKind,
          paramU: sim.marimba.hookedParamU,
          point: { ...sim.marimba.tipPos },
          activePull: true,
        };
      }
      return null;
    }

    // Handle miss or obstacle block or slipped-off: reel back cleanly and retry naturally
    const tipSpeed = Math.hypot(sim.marimba.tipVel.x, sim.marimba.tipVel.y, sim.marimba.tipVel.z);
    const tipGroundY = surfaceHeightAt(sim.marimba.tipPos.x, sim.marimba.tipPos.z);
    const missedOnGround =
      sim.marimba.phase === 'flying' &&
      sim.throwFlightTimer > 0.35 &&
      tipSpeed < 0.85 &&
      sim.marimba.tipPos.y <= tipGroundY + 0.18;
    const hitObstacle = mRes.justHitObstacle && sim.throwFlightTimer > 0.12;
    const missedTimedOut = sim.marimba.phase === 'flying' && sim.throwFlightTimer > 1.7;

    if (missedOnGround || hitObstacle || missedTimedOut || mRes.slippedOff) {
      startMarimbaReel(sim.marimba);
      sim.phase = 'reeling_marimba';
    }

    if (sim.marimba.phase === 'idle') {
      const clearLineNow = hasClearThrowSight(
        sim.personX,
        sim.personZ,
        sim.targetAimPoint.x,
        sim.targetAimPoint.z,
        boxColliders,
        cylinderColliders,
        trees,
      );
      if (sim.throwAttempts >= 4 || (!clearLineNow && sim.throwAttempts >= 2)) {
        sim.alternateRouteAttempts += 1;
        if (sim.alternateRouteAttempts > 3) {
          sim.unreachableCooldowns.set(targetCand.cutState.cutId, elapsedTime + 15);
          sim.targetCutId = null;
          const doorPos = getBestCarDoorPoint(sim.car, boxColliders, cylinderColliders, trees);
          sim.phase = 'returning_to_car';
          sim.phaseTimer = 0;
          sim.routeWaypoints = computeGraphPath(
            sim.personX,
            sim.personZ,
            doorPos.x,
            doorPos.z,
            false,
            pathObs,
          );
          sim.routeCursor = 0;
          return null;
        }
        sim.phase = 'walking_to_target';
        sim.phaseTimer = 0;
        sim.throwAttempts = 0;
        sim.routeWaypoints = findAlternateFootAccessPoint(
          sim,
          targetCand,
          sim.targetAimPoint.x,
          sim.targetAimPoint.z,
          surfaceHeightAt,
          boxColliders,
          cylinderColliders,
          trees,
        );
        sim.routeCursor = 0;
      } else {
        sim.phase = 'aiming_marimba';
        sim.phaseTimer = 0;
        sim.retryDelayTimer = 0.65;
      }
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 8: RETURNING TO CAR ON FOOT (AROUND OBSTACLES & CANE)
  // ----------------------------------------------------------------
  if (sim.phase === 'returning_to_car') {
    sim.isInsideCar = false;
    resetMarimbaPhysicsState(sim.marimba, handOrigin);

    if (!sim.stowedKiteInfo) {
      const nextMatch = selectTargetVoada(sim, cutKites, elapsedTime, claimedCutIds);
      if (
        nextMatch &&
        Math.hypot(nextMatch.aimPoint.x - sim.personX, nextMatch.aimPoint.z - sim.personZ) < 42
      ) {
        sim.targetCutId = nextMatch.candidate.cutState.cutId;
        sim.targetAimPoint = nextMatch.aimPoint;
        sim.targetAimKind = nextMatch.aimKind;
        claimedCutIds?.add(sim.targetCutId);
        sim.phase = 'walking_to_target';
        sim.phaseTimer = 0;
        sim.routeWaypoints = findAlternateFootAccessPoint(
          sim,
          nextMatch.candidate,
          sim.targetAimPoint.x,
          sim.targetAimPoint.z,
          surfaceHeightAt,
          boxColliders,
          cylinderColliders,
          trees,
        );
        sim.routeCursor = 0;
        return null;
      }
    }

    const doorPos = getBestCarDoorPoint(sim.car, boxColliders, cylinderColliders, trees);
    const step = stepFootNavigationTowards(
      sim,
      doorPos.x,
      doorPos.z,
      COLLECTOR_WALK_SPEED,
      dt,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
      trees,
    );
    if (step.distToGoal <= 1.45 || sim.phaseTimer > 35) {
      sim.personSpeed = 0;
      const driverSeatY = 0.05 + (CAR_SEATS[0].seatY - 0.42);
      const seatWorld = carLocalToWorld(
        sim.car,
        CAR_SEATS[0].localX,
        driverSeatY,
        CAR_SEATS[0].localZ,
      );
      sim.exitStart = { x: sim.personX, z: sim.personZ };
      sim.exitTarget = { x: seatWorld.x, z: seatWorld.z };
      sim.phase = 'entering_car';
      sim.phaseTimer = 0;
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 9: ENTERING CAR SMOOTHLY & RESUMING CANAVIAL PATROL
  // ----------------------------------------------------------------
  if (sim.phase === 'entering_car') {
    sim.car.speed = 0;
    const driverSeatY = 0.05 + (CAR_SEATS[0].seatY - 0.42);
    const seatWorld = carLocalToWorld(
      sim.car,
      CAR_SEATS[0].localX,
      driverSeatY,
      CAR_SEATS[0].localZ,
    );
    const startPt = sim.exitStart ?? { x: sim.personX, z: sim.personZ };
    const enterDuration = 0.42;
    const alpha = clamp(sim.phaseTimer / enterDuration, 0, 1);
    const prevX = sim.personX;
    const prevZ = sim.personZ;
    sim.personX = startPt.x + (seatWorld.x - startPt.x) * alpha;
    sim.personZ = startPt.z + (seatWorld.z - startPt.z) * alpha;
    sim.personY = surfaceHeightAt(sim.personX, sim.personZ, sim.car.y);
    sim.personYaw = lerpAngle(sim.personYaw, sim.car.yaw, dt * 10);
    const moved = Math.hypot(sim.personX - prevX, sim.personZ - prevZ);
    sim.personSpeed = moved / Math.max(0.001, dt);
    sim.walkDistance += moved;

    if (alpha >= 1) {
      sim.isInsideCar = true;
      sim.stowedKiteInfo = null;
      sim.exitStart = null;
      sim.exitTarget = null;
      sim.personSpeed = 0;
      sim.phase = 'driving_patrol';
      sim.phaseTimer = 0;
      sim.parkTarget = null;
      sim.parkTargetAimRef = null;
      sim.routeWaypoints = buildPatrolRouteForCollector(sim, pathObs);
      sim.routeCursor = 0;
      sim.personX = seatWorld.x;
      sim.personY = sim.car.y;
      sim.personZ = seatWorld.z;
      sim.personYaw = sim.car.yaw;
    }
    return null;
  }

  return null;
}

// ============================================================
// 3D VISUAL ACTOR & MANAGER (REUSES EXISTING CAR + RIG + MARIMBA)
// ============================================================

export interface CollectorCarVisual {
  group: THREE.Group;
  chassisPivot: THREE.Group;
  wheelSpinPivots: THREE.Object3D[];
  wheelSteerPivots: THREE.Object3D[];
  steeringWheelPivot: THREE.Object3D | null;
  dispose: () => void;
}

export function buildCollectorVehicleMesh(
  vehicleKind: CollectorVehicleKind,
  colorHex: string,
): CollectorCarVisual {
  if (vehicleKind === 'gol_g2') {
    const gol = buildGolG2CarMesh(colorHex);
    const disposables: THREE.Texture[] = gol.textures;
    const chassisPivot = new THREE.Group();
    chassisPivot.name = 'collector-chassis-pivot';
    const wheelSet = new Set<THREE.Object3D>(gol.wheelSteerPivots);
    const existingChildren = [...gol.group.children];
    for (let i = 0; i < existingChildren.length; i++) {
      const child = existingChildren[i];
      if (!wheelSet.has(child)) {
        chassisPivot.add(child);
      }
    }
    gol.group.add(chassisPivot);

    return {
      group: gol.group,
      chassisPivot,
      wheelSpinPivots: gol.wheelSpinPivots,
      wheelSteerPivots: gol.wheelSteerPivots.slice(0, 2),
      steeringWheelPivot: gol.steeringWheelPivot,
      dispose: () => {
        disposables.forEach((t) => t.dispose());
        gol.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) m?.dispose();
          }
        });
      },
    };
  }

  const built = buildCompositeCarMesh(colorHex, vehicleKind);
  const chassisPivot = new THREE.Group();
  chassisPivot.name = 'collector-chassis-pivot';
  const wheelMeshSet = new Set<THREE.Object3D>(built.wheels);
  const existingChildren = [...built.group.children];
  for (let i = 0; i < existingChildren.length; i++) {
    const child = existingChildren[i];
    if (!wheelMeshSet.has(child)) {
      chassisPivot.add(child);
    }
  }
  built.group.add(chassisPivot);

  // Wrap front wheels [0, 1] in steer pivots so front wheels turn visually on hatch/sedan/van too
  const frontSteerPivots: THREE.Group[] = [];
  for (let w = 0; w < 2 && w < built.wheels.length; w++) {
    const wheel = built.wheels[w];
    const steerPivot = new THREE.Group();
    steerPivot.position.copy(wheel.position);
    wheel.position.set(0, 0, 0);
    steerPivot.add(wheel);
    built.group.add(steerPivot);
    frontSteerPivots.push(steerPivot);
  }

  return {
    group: built.group,
    chassisPivot,
    wheelSpinPivots: built.wheels,
    wheelSteerPivots: frontSteerPivots,
    steeringWheelPivot: null,
    dispose: () => {
      built.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m?.dispose();
        }
      });
    },
  };
}

export interface ManualCollectorBotPreviewActor {
  spec: CollectorBotPlacementSpec;
  group: THREE.Group;
  dispose: () => void;
}

export function buildManualCollectorBotPreview(
  spec: CollectorBotPlacementSpec,
  opts?: { isPreview?: boolean },
): ManualCollectorBotPreviewActor {
  const isPreview = Boolean(opts?.isPreview);
  const root = new THREE.Group();
  root.name = isPreview ? `preview_collector_${spec.id}` : `static_collector_${spec.id}`;

  const carVis = buildCollectorVehicleMesh(spec.vehicleKind, spec.vehicleColorHex);
  root.add(carVis.group);

  const appearance = generateBotAppearanceFromSeed(`${spec.id}:${spec.name}:${spec.presetKey}`, {
    skinHex: spec.skinHex,
    shirtHex: spec.shirtHex,
    shortsHex: spec.shortsHex,
    capHex: spec.capHex,
  });
  const rig = buildHumanCharacterRig({
    appearance,
    castShadow: false,
    carretilhaVariantId: 'metal-azul',
  });
  rig.carretilha.group.visible = false;
  rig.setBackKiteVisible(false);
  rig.group.position.set(
    CAR_SEATS[0].localX,
    0.05 + (CAR_SEATS[0].seatY - 0.42),
    CAR_SEATS[0].localZ,
  );
  rig.group.rotation.y = Math.PI; // preview car faces +Z, rig local forward is -Z
  applyHumanCharacterAnimation(rig, {
    mode: 'car',
    elapsedTime: 0,
    walkDistance: 0,
    speedMps: 0,
    isCarDriver: true,
    steerAngle: 0,
  });
  root.add(rig.group);

  const previewDisposables: Array<{ dispose: () => void }> = [];
  if (isPreview) {
    const ringGeo = new THREE.RingGeometry(2.15, 2.5, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.14;
    root.add(ring);

    const arrowGeo = new THREE.ConeGeometry(0.32, 0.72, 8);
    arrowGeo.rotateX(Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const arrow = new THREE.Mesh(arrowGeo, arrowMat);
    arrow.position.set(0, 0.28, 2.75);
    root.add(arrow);
    previewDisposables.push(ringGeo, ringMat, arrowGeo, arrowMat);
  }

  return {
    spec,
    group: root,
    dispose: () => {
      carVis.dispose();
      rig.dispose();
      previewDisposables.forEach((d) => d.dispose());
    },
  };
}

interface CollectorSlot {
  sim: CollectorBotSimState;
  carVis: CollectorCarVisual;
  rig: HumanCharacterRig;
  marimbaTip: MarimbaProjectileVisual;
  marimbaLinePositions: Float32Array;
  marimbaLineGeo: THREE.BufferGeometry;
  marimbaLineMat: THREE.LineBasicMaterial;
  marimbaLineMesh: THREE.Line;
}

export class CanavialCollectorBotManager {
  public readonly root = new THREE.Group();
  public readonly slots: CollectorSlot[] = [];
  private readonly _claimedCutIds = new Set<string>();
  private readonly _otherVehiclesScratch: Array<{
    id: string;
    x: number;
    z: number;
    yaw?: number;
    speed?: number;
  }> = [];
  private readonly _hooksScratch: CollectorMarimbaHookRef[] = [];
  private readonly _tmpOrigin = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    placements: readonly CollectorBotPlacementSpec[],
    surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
    castShadow = false,
  ) {
    this.root.name = 'canavial-collector-bots';
    scene.add(this.root);

    // Zero automatic spawns: strictly build ONLY what was manually placed via F10
    for (let i = 0; i < placements.length; i++) {
      const spec = placements[i];
      const sim = createCollectorBotSimState(spec, surfaceHeightAt);
      const carVis = buildCollectorVehicleMesh(spec.vehicleKind, spec.vehicleColorHex);
      carVis.group.position.set(sim.car.x, sim.car.y, sim.car.z);
      carVis.group.rotation.y = sim.car.yaw + Math.PI;
      this.root.add(carVis.group);

      const appearance = generateBotAppearanceFromSeed(`${spec.id}:${spec.name}:${spec.presetKey}`, {
        skinHex: spec.skinHex,
        shirtHex: spec.shirtHex,
        shortsHex: spec.shortsHex,
        capHex: spec.capHex,
      });
      const rig = buildHumanCharacterRig({
        appearance,
        castShadow,
        carretilhaVariantId: 'metal-azul',
      });
      rig.carretilha.group.visible = false;
      rig.setBackKiteVisible(false);
      this.root.add(rig.group);

      const marimbaTip = buildMarimbaProjectileVisual(sim.marimbaSpec.id, sim.marimbaColorId);
      marimbaTip.group.visible = false;
      this.root.add(marimbaTip.group);

      const marimbaLinePositions = new Float32Array(MARIMBA_ROPE_NODE_COUNT * 3);
      const marimbaLineGeo = new THREE.BufferGeometry();
      marimbaLineGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(marimbaLinePositions, 3),
      );
      const colorSpec = getMarimbaColorById(sim.marimbaColorId);
      const marimbaLineMat = new THREE.LineBasicMaterial({
        color: colorSpec.hex,
        transparent: true,
        opacity: 0.9,
      });
      const marimbaLineMesh = new THREE.Line(marimbaLineGeo, marimbaLineMat);
      marimbaLineMesh.visible = false;
      marimbaLineMesh.frustumCulled = false;
      this.root.add(marimbaLineMesh);

      this.slots.push({
        sim,
        carVis,
        rig,
        marimbaTip,
        marimbaLinePositions,
        marimbaLineGeo,
        marimbaLineMat,
        marimbaLineMesh,
      });
    }
  }

  public update(params: {
    dt: number;
    elapsedTime: number;
    playerX: number;
    playerZ: number;
    playerCar?: { x: number; z: number } | null;
    surfaceHeightAt: (x: number, z: number, hintY?: number) => number;
    boxColliders: readonly BoxCollider[];
    cylinderColliders: readonly CylinderCollider[];
    trees: readonly TreeSpec[];
    cutKites: readonly MarimbaCutKiteCandidate[];
    otherCharacters?: readonly MarimbaCharacterObstacle[];
    obstacleIndex?: WorldObstacleSnagIndex | null;
    onCutKiteCollected?: (cutId: string) => void;
  }): CollectorMarimbaHookRef[] {
    this._hooksScratch.length = 0;
    if (this.slots.length === 0) return this._hooksScratch;

    // Pre-populate claimed targets across all bots BEFORE stepping so no two bots claim the same kite
    this._claimedCutIds.clear();
    this._otherVehiclesScratch.length = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i].sim;
      if (s.targetCutId) {
        this._claimedCutIds.add(s.targetCutId);
      }
      this._otherVehiclesScratch.push({
        id: s.id,
        x: s.car.x,
        z: s.car.z,
        yaw: s.car.yaw,
        speed: s.car.speed,
      });
    }
    if (params.playerCar) {
      this._otherVehiclesScratch.push({
        id: '__player_car__',
        x: params.playerCar.x,
        z: params.playerCar.z,
      });
    }

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const sim = slot.sim;

      const hook = stepCollectorBotSimulation(sim, {
        dt: params.dt,
        elapsedTime: params.elapsedTime,
        surfaceHeightAt: params.surfaceHeightAt,
        boxColliders: params.boxColliders,
        cylinderColliders: params.cylinderColliders,
        trees: params.trees,
        cutKites: params.cutKites,
        otherCharacters: params.otherCharacters,
        otherVehicles: this._otherVehiclesScratch,
        claimedCutIds: this._claimedCutIds,
        obstacleIndex: params.obstacleIndex,
        onCutKiteCollected: params.onCutKiteCollected,
      });
      if (hook) {
        this._hooksScratch.push(hook);
      }

      this._otherVehiclesScratch[i].x = sim.car.x;
      this._otherVehiclesScratch[i].z = sim.car.z;
      this._otherVehiclesScratch[i].yaw = sim.car.yaw;
      this._otherVehiclesScratch[i].speed = sim.car.speed;

      const dxCam = sim.car.x - params.playerX;
      const dzCam = sim.car.z - params.playerZ;
      const distSq = dxCam * dxCam + dzCam * dzCam;
      const isVisible = distSq < 620 * 620;

      slot.carVis.group.visible = isVisible;
      slot.rig.group.visible = isVisible;

      if (!isVisible) {
        slot.marimbaTip.group.visible = false;
        slot.marimbaLineMesh.visible = false;
        continue;
      }

      // Mesh forward is +Z while physics yaw=0 faces -Z -> rotate by yaw + Math.PI (same as PlayerCarVisual)
      slot.carVis.group.position.set(sim.car.x, sim.car.y, sim.car.z);
      slot.carVis.group.rotation.y = sim.car.yaw + Math.PI;
      slot.carVis.chassisPivot.rotation.x = sim.car.bodyPitch;
      slot.carVis.chassisPivot.rotation.z = sim.car.bodyRoll;

      for (let w = 0; w < slot.carVis.wheelSpinPivots.length; w++) {
        slot.carVis.wheelSpinPivots[w].rotation.x = sim.car.wheelSpin;
      }
      for (let w = 0; w < 2 && w < slot.carVis.wheelSteerPivots.length; w++) {
        slot.carVis.wheelSteerPivots[w].rotation.y = sim.car.steerAngle;
      }
      if (slot.carVis.steeringWheelPivot) {
        slot.carVis.steeringWheelPivot.rotation.z = -sim.car.steerAngle * 2.2;
      }

      // Update human character pose (inside car vs exiting/walking/using marimba)
      if (sim.isInsideCar) {
        const seatWorld = carLocalToWorld(
          sim.car,
          CAR_SEATS[0].localX,
          0.05 + (CAR_SEATS[0].seatY - 0.42),
          CAR_SEATS[0].localZ,
          this._tmpOrigin,
        );
        slot.rig.group.position.copy(seatWorld);
        slot.rig.group.rotation.set(0, sim.car.yaw, 0, 'YXZ'); // rig forward is -Z, car physics yaw=0 is -Z
        slot.rig.setMarimbaAppearance(null);
        slot.rig.setBackKiteVisible(false);
        applyHumanCharacterAnimation(slot.rig, {
          mode: 'car',
          elapsedTime: params.elapsedTime,
          walkDistance: 0,
          speedMps: Math.abs(sim.car.speed),
          isCarDriver: true,
          steerAngle: sim.car.steerAngle,
        });
        slot.marimbaTip.group.visible = false;
        slot.marimbaLineMesh.visible = false;
      } else {
        slot.rig.group.position.set(sim.personX, sim.personY, sim.personZ);
        slot.rig.group.rotation.y = sim.personYaw;

        if (sim.stowedKiteInfo) {
          slot.rig.setBackKite(
            sim.stowedKiteInfo.customization,
            sim.stowedKiteInfo.hasRabiola,
            sim.stowedKiteInfo.rabiolaPalette,
          );
          slot.rig.setBackKiteVisible(true);
        } else {
          slot.rig.setBackKiteVisible(false);
        }

        const usingMarimba =
          sim.phase === 'aiming_marimba' ||
          sim.phase === 'throwing_marimba' ||
          sim.phase === 'reeling_marimba';

        if (usingMarimba) {
          const showResting = sim.marimba.phase === 'idle' || sim.marimba.phase === 'charging';
          slot.rig.setMarimbaAppearance(
            sim.marimbaSpec.id,
            sim.marimbaColorId,
            showResting,
            sim.marimba.woundFillRatio,
          );
          applyHumanCharacterAnimation(slot.rig, {
            mode: 'marimba',
            elapsedTime: params.elapsedTime,
            walkDistance: sim.walkDistance,
            speedMps: sim.personSpeed,
            marimbaPhase: sim.marimba.phase,
            marimbaChargeAlpha: sim.marimba.chargeAlpha,
            marimbaThrowAlpha:
              sim.marimbaThrowAnimTimer > 0 ? 1 - sim.marimbaThrowAnimTimer / 0.34 : 0,
            marimbaReelPhase: sim.marimba.reelPhase,
          });
        } else {
          slot.rig.setMarimbaAppearance(null);
          applyHumanCharacterAnimation(slot.rig, {
            mode:
              sim.personSpeed > 5.0
                ? 'run'
                : sim.personSpeed > 0.25
                  ? 'walk'
                  : 'idle',
            elapsedTime: params.elapsedTime,
            walkDistance: sim.walkDistance,
            speedMps: sim.personSpeed,
          });
        }

        slot.rig.updateAnchorMatrices(false);

        const showDeployed =
          usingMarimba &&
          (sim.marimba.phase === 'flying' ||
            sim.marimba.phase === 'snagged_target' ||
            sim.marimba.phase === 'reeling');

        if (showDeployed) {
          slot.marimbaTip.group.visible = true;
          slot.marimbaTip.group.position.set(
            sim.marimba.tipPos.x,
            sim.marimba.tipPos.y,
            sim.marimba.tipPos.z,
          );
          slot.marimbaTip.group.rotation.x = sim.marimba.tipSpinAngle;
          slot.marimbaTip.group.rotation.z = sim.marimba.tipSpinAngle * 0.65;

          const exitPt = slot.rig.marimbaExitWorld;
          const nodes = sim.marimba.nodePositions;
          const nCount = Math.min(MARIMBA_ROPE_NODE_COUNT, nodes.length);
          for (let n = 0; n < nCount; n++) {
            const p = n === 0 ? exitPt : nodes[n];
            const idx = n * 3;
            slot.marimbaLinePositions[idx] = p.x;
            slot.marimbaLinePositions[idx + 1] = p.y;
            slot.marimbaLinePositions[idx + 2] = p.z;
          }
          (slot.marimbaLineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          slot.marimbaLineMesh.visible = true;
        } else {
          slot.marimbaTip.group.visible = false;
          slot.marimbaLineMesh.visible = false;
        }
      }
    }

    return this._hooksScratch;
  }

  public getCharacterObstacles(out: MarimbaCharacterObstacle[] = []): MarimbaCharacterObstacle[] {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i].sim;
      if (s.isInsideCar) continue;
      out.push({
        id: s.id,
        x: s.personX,
        y: s.personY,
        z: s.personZ,
        radius: 0.38,
        height: 1.78,
      });
    }
    return out;
  }

  public dispose(): void {
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      slot.carVis.dispose();
      slot.rig.dispose();
      slot.marimbaTip.dispose();
      slot.marimbaLineGeo.dispose();
      slot.marimbaLineMat.dispose();
    }
    this.slots.length = 0;
    this.root.parent?.remove(this.root);
  }
}
