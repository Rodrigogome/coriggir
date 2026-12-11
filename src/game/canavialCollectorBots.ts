import * as THREE from 'three';
import { generateBotAppearanceFromSeed } from './characterAppearance';
import {
  applyHumanCharacterAnimation,
  buildHumanCharacterRig,
  type HumanCharacterRig,
} from './humanCharacterRig';
import type { CutKiteEntityState, Vec3 } from './kiteCruzo';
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

  routeWaypoints: Array<{ x: number; z: number }>;
  routeCursor: number;

  lastProgressDist: number;
  stuckTimer: number;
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
  otherVehicles?: readonly { id: string; x: number; z: number }[];
  claimedCutIds?: Set<string>;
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

function getCanavialNavGraph(): { nodes: GraphNode[] } {
  if (cachedGraph) return cachedGraph;
  const nodes: GraphNode[] = [];

  // 1. Estrada do Canavial spine (from rural approach x=720 through deep Canavial x=2565)
  const highwayIds: number[] = [];
  for (let x = 720; x <= PIPAO_HIGHWAY_END_X - 10; x += 28) {
    const z = estradaCanavialCenterZ(x);
    highwayIds.push(findOrAddNode(nodes, x, z, true, 3.5));
  }
  for (let i = 0; i < highwayIds.length - 1; i++) {
    addEdge(nodes, highwayIds[i], highwayIds[i + 1]);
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

  // 3. Drivable Canavial Carreadores (dense nodes + explicit intersection links with Estrada do Canavial)
  const carreadorChains: number[][] = [];
  for (const c of CANAVIAL_CARREADORES) {
    const totalLen = Math.hypot(c.x1 - c.x0, c.z1 - c.z0);
    const steps = Math.max(4, Math.round(totalLen / 30));
    const chain: number[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const nx = c.x0 + (c.x1 - c.x0) * t;
      const nz = c.z0 + (c.z1 - c.z0) * t;
      chain.push(findOrAddNode(nodes, nx, nz, true, 6));
    }

    // If this carreador runs roughly N-S and crosses Estrada do Canavial, splice in the exact intersection node
    const spanZ = Math.abs(c.z1 - c.z0);
    if (spanZ > 300) {
      let approxX = (c.x0 + c.x1) * 0.5;
      for (let iter = 0; iter < 3; iter++) {
        const hz = estradaCanavialCenterZ(approxX);
        const t = clamp((hz - c.z0) / (c.z1 - c.z0), 0, 1);
        approxX = c.x0 + (c.x1 - c.x0) * t;
      }
      const crossZ = estradaCanavialCenterZ(approxX);
      const crossIdx = findOrAddNode(nodes, approxX, crossZ, true, 5);
      // Connect intersection node into the highway chain cleanly
      let bestPrevHwy = -1;
      let bestNextHwy = -1;
      let bestPrevD = Infinity;
      let bestNextD = Infinity;
      for (let h = 0; h < highwayIds.length; h++) {
        const hn = nodes[highwayIds[h]];
        const dx = hn.x - approxX;
        if (dx <= 0 && -dx < bestPrevD) {
          bestPrevD = -dx;
          bestPrevHwy = highwayIds[h];
        }
        if (dx >= 0 && dx < bestNextD) {
          bestNextD = dx;
          bestNextHwy = highwayIds[h];
        }
      }
      if (bestPrevHwy >= 0) addEdge(nodes, crossIdx, bestPrevHwy);
      if (bestNextHwy >= 0) addEdge(nodes, crossIdx, bestNextHwy);

      // Insert crossIdx at matching Z order inside carreador chain
      let insertAt = chain.length;
      for (let k = 0; k < chain.length; k++) {
        if (nodes[chain[k]].z >= crossZ) {
          insertAt = k;
          break;
        }
      }
      if (!chain.includes(crossIdx)) {
        chain.splice(insertAt, 0, crossIdx);
      }
    }

    for (let s = 0; s < chain.length - 1; s++) {
      addEdge(nodes, chain[s], chain[s + 1]);
    }
    carreadorChains.push(chain);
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
    for (const endIdx of [chain[0], chain[chain.length - 1]]) {
      let bestRoad = -1;
      let bestDist = 75;
      for (let r = 0; r < nodes.length; r++) {
        if (!nodes[r].drivable) continue;
        const d = Math.hypot(nodes[r].x - nodes[endIdx].x, nodes[r].z - nodes[endIdx].z);
        if (d < bestDist) {
          bestDist = d;
          bestRoad = r;
        }
      }
      if (bestRoad >= 0) {
        addEdge(nodes, endIdx, bestRoad);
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

  void carreadorChains;
  cachedGraph = { nodes };
  return cachedGraph;
}

function findNearestGraphNode(
  x: number,
  z: number,
  drivableOnly: boolean,
): number {
  const { nodes } = getCanavialNavGraph();
  let best = -1;
  let bestSq = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    if (drivableOnly && !nodes[i].drivable) continue;
    const dx = nodes[i].x - x;
    const dz = nodes[i].z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestSq) {
      bestSq = dSq;
      best = i;
    }
  }
  return best;
}

function computeGraphPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  drivableOnly: boolean,
): Array<{ x: number; z: number }> {
  const { nodes } = getCanavialNavGraph();
  const startIdx = findNearestGraphNode(startX, startZ, drivableOnly);
  const goalIdx = findNearestGraphNode(goalX, goalZ, drivableOnly);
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
      const alt = dist[u] + edge.dist;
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

  // Drop starting node if already very close so car doesn't spin backward
  if (chain.length > 1 && Math.hypot(chain[0].x - startX, chain[0].z - startZ) < 10) {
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

  if (otherVehicles) {
    for (let i = 0; i < otherVehicles.length; i++) {
      const ov = otherVehicles[i];
      if (ov.id === selfId) continue;
      if (Math.hypot(x - ov.x, z - ov.z) < 4.5) return false;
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
): { x: number; z: number; yaw: number } {
  const { nodes } = getCanavialNavGraph();
  const candidates: Array<{ x: number; z: number; yaw: number; dist: number }> = [];

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!n.drivable) continue;
    // Pick road direction from first drivable neighbor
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
    // Offset slightly to right shoulder so car parks neatly without blocking center
    const rightX = -dirZ;
    const rightZ = dirX;
    for (const shoulder of [1.4, 0, -1.4]) {
      const px = n.x + rightX * shoulder;
      const pz = n.z + rightZ * shoulder;
      candidates.push({
        x: px,
        z: pz,
        yaw,
        dist: Math.hypot(px - targetX, pz - targetZ),
      });
    }
  }

  // Also sample interpolated points along each Canavial carreador close to target
  for (const c of CANAVIAL_CARREADORES) {
    const dx = c.x1 - c.x0;
    const dz = c.z1 - c.z0;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1) continue;
    const t = clamp(((targetX - c.x0) * dx + (targetZ - c.z0) * dz) / lenSq, 0.04, 0.96);
    const px = c.x0 + dx * t;
    const pz = c.z0 + dz * t;
    const l = Math.sqrt(lenSq);
    const yaw = Math.atan2(-dx / l, -dz / l);
    const rightX = -dz / l;
    const rightZ = dx / l;
    for (const shoulder of [1.3, 0]) {
      const sx = px + rightX * shoulder;
      const sz = pz + rightZ * shoulder;
      candidates.push({
        x: sx,
        z: sz,
        yaw,
        dist: Math.hypot(sx - targetX, sz - targetZ),
      });
    }
  }

  // Sample Estrada do Canavial at targetX (clamped to Canavial/highway bounds)
  const hX = clamp(targetX, 740, PIPAO_HIGHWAY_END_X - 20);
  const hZ = estradaCanavialCenterZ(hX);
  const hZNext = estradaCanavialCenterZ(hX + 4);
  const hLen = Math.hypot(4, hZNext - hZ) || 1;
  candidates.push({
    x: hX,
    z: hZ + 1.5,
    yaw: Math.atan2(-4 / hLen, -(hZNext - hZ) / hLen),
    dist: Math.hypot(hX - targetX, hZ + 1.5 - targetZ),
  });

  candidates.sort((a, b) => a.dist - b.dist);

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const py = surfaceHeightAt(c.x, c.z);
    if (!isCarPositionSafeAndClear(c.x, c.z, py, boxColliders, cylinderColliders, otherVehicles, selfId)) {
      continue;
    }
    // Check driver left exit door point (local +X = +1.35) is clear for walking out
    const exitPt = carLocalToWorld({ x: c.x, y: py, z: c.z, yaw: c.yaw }, 1.35, 0, 0.15);
    if (!isFootPositionClearOfObstacles(exitPt.x, exitPt.z, py, boxColliders, cylinderColliders, 0.42)) {
      continue;
    }
    return { x: c.x, z: c.z, yaw: c.yaw };
  }

  // Fallback to nearest drivable node
  const fallbackIdx = findNearestGraphNode(targetX, targetZ, true);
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
): { point: Vec3; kind: 'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line' } {
  const k = cand.cutState;
  let bestPt: Vec3 = { x: k.x, y: k.y, z: k.z };
  let bestKind: 'trailing_line' | 'rabiola' | 'kite_body' | 'branch_line' = 'kite_body';
  let bestDist = Math.hypot(k.x - fromX, k.z - fromZ);

  // Prefer accessible point along trailing line (especially when kite itself is in dense cane or high in a tree!)
  if (cand.trailingPositions && (cand.trailingNodeCount ?? 0) >= 2) {
    const pos = cand.trailingPositions;
    const nCount = Math.min(cand.trailingNodeCount!, Math.floor(pos.length / 3));
    const step = Math.max(1, Math.floor(nCount / 10));
    for (let i = 0; i < nCount; i += step) {
      const idx = i * 3;
      const px = pos[idx];
      const py = pos[idx + 1];
      const pz = pos[idx + 2];
      const d = Math.hypot(px - fromX, pz - fromZ) - (getCaneVegetationAt(px, pz).inCane ? 0 : 4.0);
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
    const ld = Math.hypot(lx - fromX, lz - fromZ) - (getCaneVegetationAt(lx, lz).inCane ? 0 : 4.5);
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
    for (let i = 0; i < rCount; i += step) {
      const idx = i * 3;
      const px = rPos[idx];
      const py = rPos[idx + 1];
      const pz = rPos[idx + 2];
      const d = Math.hypot(px - fromX, pz - fromZ) - (getCaneVegetationAt(px, pz).inCane ? 0 : 2.5);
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

  // Also check if trailing line reaches into Canavial/Arena
  if (cand.trailingPositions && (cand.trailingNodeCount ?? 0) >= 2) {
    const pos = cand.trailingPositions;
    const lastIdx = (Math.min(cand.trailingNodeCount!, Math.floor(pos.length / 3)) - 1) * 3;
    if (pos[lastIdx] >= 720 && pos[lastIdx + 2] >= 1350 && pos[lastIdx + 2] <= 2900) {
      return true;
    }
  }

  // If collector was manually placed outside Canavial by user in F10, allow local radius
  const dCar = Math.hypot(k.x - sim.car.x, k.z - sim.car.z);
  return dCar <= 260;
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

    // Prefer kites low enough / landed / snagged or gliding below 34m so car chases real recoverable pipões
    if (k.y > 48 && !k.hasLanded && !k.treeSnagged && (cand.trailingNodeCount ?? 0) < 2) {
      continue;
    }

    const sampled = sampleCandidateAimPoint(cand, refX, refZ);
    const dist = Math.hypot(sampled.point.x - refX, sampled.point.z - refZ);
    const bonusLanded = k.hasLanded || k.treeSnagged ? -35 : 0;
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
  const driverPos = carLocalToWorld(
    { x: spec.x, y: startY, z: spec.z, yaw: spec.rotationY },
    CAR_SEATS[0].localX,
    CAR_SEATS[0].seatY,
    CAR_SEATS[0].localZ,
  );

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
      yaw: spec.rotationY,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
    },
    personX: driverPos.x,
    personY: startY,
    personZ: driverPos.z,
    personYaw: spec.rotationY,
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
    routeWaypoints: [],
    routeCursor: 0,
    lastProgressDist: Infinity,
    stuckTimer: 0,
    alternateRouteAttempts: 0,
    unreachableCooldowns: new Map(),
    collectedCount: 0,
    stowedKiteInfo: null,
    patrolForwardDir: 1,
  };
}

function buildPatrolRouteForCollector(sim: CollectorBotSimState): Array<{ x: number; z: number }> {
  // Patrol along Estrada do Canavial & Carreadores inside Canavial so collector scans the full cane plantation
  const patrolStops: Array<{ x: number; z: number }> =
    sim.patrolForwardDir > 0
      ? [
          { x: 1300, z: estradaCanavialCenterZ(1300) },
          { x: 1515, z: PIPAO_TURNAROUND_CENTER.z },
          { x: 1935, z: estradaCanavialCenterZ(1935) },
          { x: 2330, z: 1735 },
          { x: 2330, z: 2445 },
          { x: 1550, z: 2475 },
        ]
      : [
          { x: 1550, z: 2475 },
          { x: 2330, z: 2445 },
          { x: 2330, z: 1735 },
          { x: 1935, z: estradaCanavialCenterZ(1935) },
          { x: 1515, z: PIPAO_TURNAROUND_CENTER.z },
          { x: 1300, z: estradaCanavialCenterZ(1300) },
        ];
  sim.patrolForwardDir = sim.patrolForwardDir > 0 ? -1 : 1;

  // Find closest stop to jump cleanly onto the Canavial loop from current car pose
  let bestStopIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < patrolStops.length; i++) {
    const d = Math.hypot(patrolStops[i].x - sim.car.x, patrolStops[i].z - sim.car.z);
    if (d > 24 && d < bestD) {
      bestD = d;
      bestStopIdx = i;
    }
  }
  const dest = patrolStops[bestStopIdx];
  return computeGraphPath(sim.car.x, sim.car.z, dest.x, dest.z, true);
}

function advanceCollectorCarAlongRoute(
  sim: CollectorBotSimState,
  targetSpeed: number,
  dt: number,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
  otherVehicles?: readonly { id: string; x: number; z: number }[],
): { reachedEnd: boolean; blockedDist: number } {
  if (sim.routeWaypoints.length === 0 || sim.routeCursor >= sim.routeWaypoints.length) {
    sim.car.speed = Math.max(0, sim.car.speed - 14 * dt);
    return { reachedEnd: true, blockedDist: 0 };
  }

  let wp = sim.routeWaypoints[sim.routeCursor];
  let dx = wp.x - sim.car.x;
  let dz = wp.z - sim.car.z;
  let dist = Math.hypot(dx, dz);

  const isLast = sim.routeCursor >= sim.routeWaypoints.length - 1;
  const reachRadius = isLast ? 2.1 : 6.2;
  if (dist <= reachRadius) {
    if (!isLast) {
      sim.routeCursor += 1;
      wp = sim.routeWaypoints[sim.routeCursor];
      dx = wp.x - sim.car.x;
      dz = wp.z - sim.car.z;
      dist = Math.hypot(dx, dz);
    } else {
      sim.car.speed = Math.max(0, sim.car.speed - 18 * dt);
      return { reachedEnd: true, blockedDist: 0 };
    }
  }

  const desiredYaw = Math.atan2(-dx, -dz);
  const yawDiff = normalizeAngle(desiredYaw - sim.car.yaw);

  // Check if another vehicle is right ahead
  let trafficSlowFactor = 1.0;
  if (otherVehicles) {
    const fwdX = -Math.sin(sim.car.yaw);
    const fwdZ = -Math.cos(sim.car.yaw);
    for (let i = 0; i < otherVehicles.length; i++) {
      const ov = otherVehicles[i];
      if (ov.id === sim.id) continue;
      const odx = ov.x - sim.car.x;
      const odz = ov.z - sim.car.z;
      const d = Math.hypot(odx, odz);
      if (d > 0.1 && d < 9.5) {
        const dot = (odx / d) * fwdX + (odz / d) * fwdZ;
        if (dot > 0.65) {
          trafficSlowFactor = d < 5.0 ? 0.0 : 0.35;
          break;
        }
      }
    }
  }

  // Slow gently for tight turns or final parking approach
  const turnFactor = 1 - Math.min(0.62, Math.abs(yawDiff) / Math.PI);
  const finalApproachFactor = isLast && dist < 14 ? clamp(dist / 14, 0.28, 1) : 1;
  const goalSpeed = targetSpeed * turnFactor * finalApproachFactor * trafficSlowFactor;

  if (sim.car.speed < goalSpeed) {
    sim.car.speed = Math.min(goalSpeed, sim.car.speed + 8.5 * dt);
  } else {
    sim.car.speed = Math.max(goalSpeed, sim.car.speed - 13.0 * dt);
  }

  // Steer smoothly using bicycle-like steering limit
  const targetSteer = clamp(yawDiff * 0.9, -0.52, 0.52);
  sim.car.steerAngle += (targetSteer - sim.car.steerAngle) * Math.min(1, dt * 8);
  const turnRate = 2.45 * clamp(Math.abs(sim.car.speed) / 3.2 + 0.35, 0.35, 1.0);
  sim.car.yaw = lerpAngle(sim.car.yaw, desiredYaw, dt * turnRate);

  const fwdX = -Math.sin(sim.car.yaw);
  const fwdZ = -Math.cos(sim.car.yaw);

  // Lookahead probe to steer around cane edges or tree trunks without clipping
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
    undefined,
    sim.id,
  );
  if (!probeClear) {
    // Test small left/right avoidance angles to stay on drivable lane clear of cane/trees
    const angles = [0.28, -0.28, 0.56, -0.56, 0.9, -0.9];
    let foundClear = false;
    for (let a = 0; a < angles.length; a++) {
      const testYaw = sim.car.yaw + angles[a];
      const tx = sim.car.x + -Math.sin(testYaw) * sim.car.speed * dt;
      const tz = sim.car.z + -Math.cos(testYaw) * sim.car.speed * dt;
      const ty = surfaceHeightAt(tx, tz, sim.car.y);
      if (isCarPositionSafeAndClear(tx, tz, ty, boxColliders, cylinderColliders, undefined, sim.id)) {
        nextX = tx;
        nextZ = tz;
        probeYawOffset = angles[a] * 0.45;
        foundClear = true;
        break;
      }
    }
    if (!foundClear) {
      // Fall back to hard collider pushback + cane boundary enforcement
      const resolved = resolveHorizontalCollisions(
        nextX,
        nextZ,
        sim.car.y,
        boxColliders as BoxCollider[],
        cylinderColliders as CylinderCollider[],
        1.15,
        1.7,
      );
      if (!isPointBlockedForVehicleByCane(resolved.x, resolved.z, 1.25)) {
        nextX = resolved.x;
        nextZ = resolved.z;
      } else {
        nextX = sim.car.x;
        nextZ = sim.car.z;
        sim.car.speed *= 0.2;
      }
    }
  }

  const movedDist = Math.hypot(nextX - sim.car.x, nextZ - sim.car.z);
  sim.car.x = nextX;
  sim.car.z = nextZ;
  sim.car.y = surfaceHeightAt(sim.car.x, sim.car.z, sim.car.y);
  sim.car.yaw = normalizeAngle(sim.car.yaw + probeYawOffset * dt * 3.0);
  sim.car.wheelSpin += sim.car.speed * dt * 3.1;

  // Keep driver seated right inside driver seat while inside car
  const seatWorld = carLocalToWorld(
    sim.car,
    CAR_SEATS[0].localX,
    CAR_SEATS[0].seatY,
    CAR_SEATS[0].localZ,
  );
  sim.personX = seatWorld.x;
  sim.personY = sim.car.y;
  sim.personZ = seatWorld.z;
  sim.personYaw = sim.car.yaw;

  const expectedStep = Math.max(0.01, sim.car.speed * dt);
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
): { moved: number; distToGoal: number } {
  // Follow graph waypoints first if routeWaypoints remain, else direct goal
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

  // Test fan of steering angles to weave cleanly around trees, houses, walls, and sugarcane stalks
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

    // Look slightly ahead (~0.85m) so bot smoothly steers around trunks & cane edge before touching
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
    // Try gentle collider-resolved nudge without entering sugarcane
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
    if (!getCaneVegetationAt(resolved.x, resolved.z).inCane) {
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

function findAlternateFootAccessPoint(
  sim: CollectorBotSimState,
  targetCand: MarimbaCutKiteCandidate | null,
  goalX: number,
  goalZ: number,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
  boxColliders: readonly BoxCollider[],
  cylinderColliders: readonly CylinderCollider[],
): Array<{ x: number; z: number }> {
  // Check if another node along the target's trailing line or rabiola sits on open trail/carreador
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
      if (isFootPositionClearOfObstacles(px, pz, py, boxColliders, cylinderColliders, 0.44)) {
        const d = Math.hypot(px - sim.personX, pz - sim.personZ);
        if (d < bestClearDist) {
          bestClearDist = d;
          altGoalX = px;
          altGoalZ = pz;
        }
      }
    }
  }

  // Find clear staging spot around altGoal within marimba throw range (5..14m)
  const range = Math.min(13.5, sim.marimbaSpec.maxRangeMeters * 0.72);
  let bestSpot = { x: altGoalX, z: altGoalZ };
  let bestScore = Infinity;
  const radii = [3.5, 6.5, 9.5, range];
  for (let rIdx = 0; rIdx < radii.length; rIdx++) {
    const rad = radii[rIdx];
    for (let a = 0; a < 10; a++) {
      const ang = (a / 10) * Math.PI * 2;
      const sx = altGoalX + Math.cos(ang) * rad;
      const sz = altGoalZ + Math.sin(ang) * rad;
      const sy = surfaceHeightAt(sx, sz);
      if (isFootPositionClearOfObstacles(sx, sz, sy, boxColliders, cylinderColliders, 0.45)) {
        const dFromMe = Math.hypot(sx - sim.personX, sz - sim.personZ);
        if (dFromMe < bestScore) {
          bestScore = dFromMe;
          bestSpot = { x: sx, z: sz };
        }
      }
    }
  }

  return computeGraphPath(sim.personX, sim.personZ, bestSpot.x, bestSpot.z, false);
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
    onCutKiteCollected,
  } = opts;

  sim.phaseTimer += dt;
  sim.marimbaThrowAnimTimer = Math.max(0, sim.marimbaThrowAnimTimer - dt);
  sim.retryDelayTimer = Math.max(0, sim.retryDelayTimer - dt);

  const handOrigin: Vec3 = {
    x: sim.personX - Math.cos(sim.personYaw) * 0.24 - Math.sin(sim.personYaw) * 0.28,
    y: sim.personY + 1.24,
    z: sim.personZ + Math.sin(sim.personYaw) * 0.24 - Math.cos(sim.personYaw) * 0.28,
  };

  // Validate active target still exists and is not already collected
  const targetCand = sim.targetCutId
    ? cutKites.find((c) => c.cutState.cutId === sim.targetCutId && !c.cutState.collected) ?? null
    : null;

  if (targetCand) {
    claimedCutIds?.add(targetCand.cutState.cutId);
    // Keep aim point fresh with real moving kite / trailing line
    const sampled = sampleCandidateAimPoint(targetCand, sim.personX, sim.personZ);
    sim.targetAimPoint = sampled.point;
    sim.targetAimKind = sampled.kind;
  } else if (
    sim.phase !== 'driving_patrol' &&
    sim.phase !== 'returning_to_car' &&
    sim.phase !== 'entering_car'
  ) {
    // Target disappeared / collected by someone else -> reset marimba cleanly and check next or return to car
    resetMarimbaPhysicsState(sim.marimba, handOrigin);
    sim.targetCutId = null;
    const nextMatch = selectTargetVoada(sim, cutKites, elapsedTime, claimedCutIds);
    if (nextMatch && !sim.isInsideCar) {
      sim.targetCutId = nextMatch.candidate.cutState.cutId;
      sim.targetAimPoint = nextMatch.aimPoint;
      sim.targetAimKind = nextMatch.aimKind;
      claimedCutIds?.add(sim.targetCutId);
      sim.phase = 'walking_to_target';
      sim.phaseTimer = 0;
      sim.routeWaypoints = computeGraphPath(
        sim.personX,
        sim.personZ,
        sim.targetAimPoint.x,
        sim.targetAimPoint.z,
        false,
      );
      sim.routeCursor = 0;
      sim.stuckTimer = 0;
      sim.alternateRouteAttempts = 0;
    } else if (!sim.isInsideCar) {
      const doorPos = carLocalToWorld(sim.car, 1.35, 0, 0.15);
      sim.phase = 'returning_to_car';
      sim.phaseTimer = 0;
      sim.routeWaypoints = computeGraphPath(sim.personX, sim.personZ, doorPos.x, doorPos.z, false);
      sim.routeCursor = 0;
    } else {
      sim.phase = 'driving_patrol';
      sim.phaseTimer = 0;
      sim.parkTarget = null;
      sim.routeWaypoints = buildPatrolRouteForCollector(sim);
      sim.routeCursor = 0;
    }
  }

  // ----------------------------------------------------------------
  // PHASE 1: DRIVING PATROL (inside car along Canavial roads)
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
      );
      sim.parkTarget = park;
      sim.routeWaypoints = computeGraphPath(sim.car.x, sim.car.z, park.x, park.z, true);
      sim.routeCursor = 0;
      sim.phase = 'driving_to_park';
      sim.phaseTimer = 0;
      return null;
    }

    if (sim.routeWaypoints.length === 0 || sim.routeCursor >= sim.routeWaypoints.length) {
      sim.routeWaypoints = buildPatrolRouteForCollector(sim);
      sim.routeCursor = 0;
    }
    const step = advanceCollectorCarAlongRoute(
      sim,
      MAX_CAR_PATROL_SPEED,
      dt,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
      otherVehicles,
    );
    if (step.reachedEnd) {
      sim.routeWaypoints = buildPatrolRouteForCollector(sim);
      sim.routeCursor = 0;
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 2: DRIVING TO SAFE PARKING SPOT NEAR TARGET VOADA
  // ----------------------------------------------------------------
  if (sim.phase === 'driving_to_park') {
    sim.isInsideCar = true;
    if (!sim.parkTarget) {
      sim.parkTarget = findSafeRoadParkingSpot(
        sim.targetAimPoint.x,
        sim.targetAimPoint.z,
        surfaceHeightAt,
        boxColliders,
        cylinderColliders,
        otherVehicles,
        sim.id,
      );
      sim.routeWaypoints = computeGraphPath(
        sim.car.x,
        sim.car.z,
        sim.parkTarget.x,
        sim.parkTarget.z,
        true,
      );
      sim.routeCursor = 0;
    }

    const step = advanceCollectorCarAlongRoute(
      sim,
      MAX_CAR_PARK_SPEED,
      dt,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
      otherVehicles,
    );

    const distToPark = Math.hypot(sim.car.x - sim.parkTarget.x, sim.car.z - sim.parkTarget.z);
    if (step.reachedEnd || distToPark <= 2.4 || sim.phaseTimer > 28) {
      sim.car.speed = 0;
      // Align gracefully if already right beside park shoulder
      sim.phase = 'exiting_car';
      sim.phaseTimer = 0;
      return null;
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 3: CHARACTER EXITS PARKED CAR
  // ----------------------------------------------------------------
  if (sim.phase === 'exiting_car') {
    sim.car.speed = 0;
    const leftDoor = carLocalToWorld(sim.car, 1.38, 0, 0.15);
    const doorClear = isFootPositionClearOfObstacles(
      leftDoor.x,
      leftDoor.z,
      sim.car.y,
      boxColliders,
      cylinderColliders,
      0.4,
    );
    const exitPt = doorClear
      ? leftDoor
      : carLocalToWorld(sim.car, -1.38, 0, 0.15);

    if (sim.phaseTimer >= 0.42) {
      sim.isInsideCar = false;
      sim.personX = exitPt.x;
      sim.personZ = exitPt.z;
      sim.personY = surfaceHeightAt(sim.personX, sim.personZ, sim.car.y);
      sim.personYaw = Math.atan2(
        -(sim.targetAimPoint.x - sim.personX),
        -(sim.targetAimPoint.z - sim.personZ),
      );
      sim.personSpeed = 0;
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
    const distToKite = Math.hypot(k.x - sim.personX, k.z - sim.personZ);
    const distToAim = Math.hypot(
      sim.targetAimPoint.x - sim.personX,
      sim.targetAimPoint.z - sim.personZ,
    );
    const dist3DAim = Math.hypot(
      sim.targetAimPoint.x - handOrigin.x,
      sim.targetAimPoint.y - handOrigin.y,
      sim.targetAimPoint.z - handOrigin.z,
    );

    // Direct close-range recovery if already walked right up to a landed pipão
    if (distToKite <= 2.1 && Math.abs(k.y - sim.personY) <= 2.3 && !k.treeSnagged) {
      onCutKiteCollected?.(k.cutId);
      sim.collectedCount += 1;
      sim.stowedKiteInfo = {
        modelId: k.modelId,
        customization: k.customization ? cloneCustomization(k.customization) : createDefaultCustomizationForModel(k.modelId),
        hasRabiola: kiteHasRabiola(k.modelId),
        rabiolaPalette: k.rabiolaPalette ? [...k.rabiolaPalette] : undefined,
      };
      sim.targetCutId = null;
      const doorPos = carLocalToWorld(sim.car, 1.35, 0, 0.15);
      sim.phase = 'returning_to_car';
      sim.phaseTimer = 0;
      sim.routeWaypoints = computeGraphPath(sim.personX, sim.personZ, doorPos.x, doorPos.z, false);
      sim.routeCursor = 0;
      return null;
    }

    // Enter marimba throwing distance once comfortably inside maxRangeMeters
    const throwEngageDist = Math.max(4.5, sim.marimbaSpec.maxRangeMeters * 0.78);
    if (dist3DAim <= throwEngageDist && distToAim >= 2.1) {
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
    );

    // Monitor progress; search an alternate accessible path if blocked by cane/obstacles
    if (distToAim < sim.lastProgressDist - 0.35) {
      sim.lastProgressDist = distToAim;
      sim.stuckTimer = 0;
    } else {
      sim.stuckTimer += dt;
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
          );
          sim.routeCursor = 0;
        } else {
          // Completely unreachable from available paths -> cool down and return to car / find another
          sim.unreachableCooldowns.set(k.cutId, elapsedTime + 12);
          sim.targetCutId = null;
          const doorPos = carLocalToWorld(sim.car, 1.35, 0, 0.15);
          sim.phase = 'returning_to_car';
          sim.phaseTimer = 0;
          sim.routeWaypoints = computeGraphPath(sim.personX, sim.personZ, doorPos.x, doorPos.z, false);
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

    // Face target point smoothly
    const dx = sim.targetAimPoint.x - sim.personX;
    const dz = sim.targetAimPoint.z - sim.personZ;
    const horizAimDist = Math.hypot(dx, dz);
    sim.personYaw = lerpAngle(sim.personYaw, Math.atan2(-dx, -dz), dt * 9);

    // If target drifted far beyond marimba reach before we threw or hooked, walk closer first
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
      );
      sim.routeCursor = 0;
      return null;
    }

    // Aim vector toward target with mild gravity arc elevation
    const dy = sim.targetAimPoint.y - handOrigin.y;
    const arcLift = clamp(horizAimDist * 0.024, 0.04, 0.36);
    const rawAimX = sim.targetAimPoint.x - handOrigin.x;
    const rawAimY = dy + arcLift * horizAimDist * 0.25;
    const rawAimZ = sim.targetAimPoint.z - handOrigin.z;
    const aimLen = Math.hypot(rawAimX, rawAimY, rawAimZ) || 1;
    const aimDir: Vec3 = {
      x: rawAimX / aimLen,
      y: rawAimY / aimLen,
      z: rawAimZ / aimLen,
    };

    if (sim.phase === 'aiming_marimba') {
      if (sim.retryDelayTimer > 0) {
        // Gentle lateral reposition if retrying after a miss
        if (sim.retryDelayTimer > 0.15) {
          const perpX = -dz / Math.max(1, horizAimDist);
          const perpZ = dx / Math.max(1, horizAimDist);
          const candX = sim.personX + perpX * sim.aimJitterSign * 1.8 * dt;
          const candZ = sim.personZ + perpZ * sim.aimJitterSign * 1.8 * dt;
          const candY = surfaceHeightAt(candX, candZ, sim.personY);
          if (
            isFootPositionClearOfObstacles(
              candX,
              candZ,
              candY,
              boxColliders,
              cylinderColliders,
              0.42,
            )
          ) {
            sim.personX = candX;
            sim.personY = candY;
            sim.personZ = candZ;
            sim.walkDistance += 1.8 * dt;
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
          groundHeightFn: surfaceHeightAt,
          dt,
        });
        return null;
      }

      if (sim.marimba.phase === 'idle') {
        startMarimbaCharge(sim.marimba);
      }

      const desiredCharge = clamp(horizAimDist / Math.max(8, sim.marimbaSpec.maxRangeMeters), 0.35, 0.96);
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
      reelPulseTriggered: isSnagged && Math.floor(sim.phaseTimer * 3) !== Math.floor((sim.phaseTimer - dt) * 3),
      trees,
      boxColliders,
      cylinderColliders,
      characters: otherCharacters,
      cutKites,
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
      const doorPos = carLocalToWorld(sim.car, 1.35, 0, 0.15);
      sim.phase = 'returning_to_car';
      sim.phaseTimer = 0;
      sim.routeWaypoints = computeGraphPath(sim.personX, sim.personZ, doorPos.x, doorPos.z, false);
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

    // Handle miss or slipped-off: reel back cleanly and retry naturally
    const tipSpeed = Math.hypot(sim.marimba.tipVel.x, sim.marimba.tipVel.y, sim.marimba.tipVel.z);
    const tipGroundY = surfaceHeightAt(sim.marimba.tipPos.x, sim.marimba.tipPos.z);
    const missedOnGround =
      sim.marimba.phase === 'flying' &&
      sim.throwFlightTimer > 0.35 &&
      tipSpeed < 0.85 &&
      sim.marimba.tipPos.y <= tipGroundY + 0.18;
    const missedTimedOut = sim.marimba.phase === 'flying' && sim.throwFlightTimer > 1.7;

    if (missedOnGround || missedTimedOut || mRes.slippedOff) {
      startMarimbaReel(sim.marimba);
      sim.phase = 'reeling_marimba';
    }

    if (sim.marimba.phase === 'idle') {
      // Finished reeling after a miss -> retry naturally (or walk closer if >3 misses)
      if (sim.throwAttempts >= 4) {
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
        );
        sim.routeCursor = 0;
      } else {
        sim.phase = 'aiming_marimba';
        sim.phaseTimer = 0;
        sim.retryDelayTimer = 0.35;
        sim.aimJitterSign = sim.aimJitterSign > 0 ? -1 : 1;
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

    // Opportunistically notice another close voada if not carrying a kite yet
    if (!sim.stowedKiteInfo) {
      const nextMatch = selectTargetVoada(sim, cutKites, elapsedTime, claimedCutIds);
      if (nextMatch && Math.hypot(nextMatch.aimPoint.x - sim.personX, nextMatch.aimPoint.z - sim.personZ) < 42) {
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
        );
        sim.routeCursor = 0;
        return null;
      }
    }

    const doorPos = carLocalToWorld(sim.car, 1.35, 0, 0.15);
    const step = stepFootNavigationTowards(
      sim,
      doorPos.x,
      doorPos.z,
      COLLECTOR_WALK_SPEED,
      dt,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
    );
    if (step.distToGoal <= 1.45 || sim.phaseTimer > 35) {
      sim.personSpeed = 0;
      sim.phase = 'entering_car';
      sim.phaseTimer = 0;
    }
    return null;
  }

  // ----------------------------------------------------------------
  // PHASE 9: ENTERING CAR & RESUMING CANAVIAL PATROL
  // ----------------------------------------------------------------
  if (sim.phase === 'entering_car') {
    sim.car.speed = 0;
    if (sim.phaseTimer >= 0.42) {
      sim.isInsideCar = true;
      sim.stowedKiteInfo = null;
      sim.phase = 'driving_patrol';
      sim.phaseTimer = 0;
      sim.parkTarget = null;
      sim.routeWaypoints = buildPatrolRouteForCollector(sim);
      sim.routeCursor = 0;
      const seatWorld = carLocalToWorld(
        sim.car,
        CAR_SEATS[0].localX,
        CAR_SEATS[0].seatY,
        CAR_SEATS[0].localZ,
      );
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
    return {
      group: gol.group,
      wheelSpinPivots: gol.wheelSpinPivots,
      wheelSteerPivots: gol.wheelSteerPivots,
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
  return {
    group: built.group,
    wheelSpinPivots: built.wheels,
    wheelSteerPivots: [],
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
  rig.group.position.set(CAR_SEATS[0].localX, CAR_SEATS[0].seatY, CAR_SEATS[0].localZ);
  rig.group.rotation.y = Math.PI; // car faces +Z, rig faces -Z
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
  private readonly _otherVehiclesScratch: Array<{ id: string; x: number; z: number }> = [];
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
      carVis.group.rotation.y = sim.car.yaw;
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
    onCutKiteCollected?: (cutId: string) => void;
  }): CollectorMarimbaHookRef[] {
    this._hooksScratch.length = 0;
    if (this.slots.length === 0) return this._hooksScratch;

    this._claimedCutIds.clear();
    this._otherVehiclesScratch.length = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i].sim;
      this._otherVehiclesScratch.push({ id: s.id, x: s.car.x, z: s.car.z });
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
        onCutKiteCollected: params.onCutKiteCollected,
      });
      if (hook) {
        this._hooksScratch.push(hook);
      }

      // Sync vehicle list coordinates for subsequent collectors in same frame
      this._otherVehiclesScratch[i].x = sim.car.x;
      this._otherVehiclesScratch[i].z = sim.car.z;

      // Distance LOD for rendering smoothness on multi-collector placements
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

      // Update vehicle visual transform & wheel rotation
      slot.carVis.group.position.set(sim.car.x, sim.car.y, sim.car.z);
      slot.carVis.group.rotation.y = sim.car.yaw;
      for (let w = 0; w < slot.carVis.wheelSpinPivots.length; w++) {
        slot.carVis.wheelSpinPivots[w].rotation.x = sim.car.wheelSpin;
      }
      for (let w = 0; w < slot.carVis.wheelSteerPivots.length; w++) {
        slot.carVis.wheelSteerPivots[w].rotation.y = sim.car.steerAngle;
      }
      if (slot.carVis.steeringWheelPivot) {
        slot.carVis.steeringWheelPivot.rotation.z = -sim.car.steerAngle * 2.2;
      }

      // Update human character pose (inside car vs walking / using marimba)
      if (sim.isInsideCar) {
        const seatWorld = carLocalToWorld(
          sim.car,
          CAR_SEATS[0].localX,
          CAR_SEATS[0].seatY,
          CAR_SEATS[0].localZ,
          this._tmpOrigin,
        );
        slot.rig.group.position.copy(seatWorld);
        slot.rig.group.rotation.y = sim.car.yaw + Math.PI; // rig forward is -Z, car forward is +Z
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

        // Render flying / snagged / reeling marimba nylon rope & rubber weight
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
