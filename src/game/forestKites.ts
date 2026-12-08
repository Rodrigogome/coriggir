import * as THREE from 'three';
import type { KiteModelId } from './kiteCustomization';
import type { TreeSpec } from './types';
import { MATA_Z_END, MATA_Z_START } from './worldExpansionLayout';

export type ForestKiteStatus = 'snagged' | 'falling' | 'grounded' | 'collected';
export type ForestSnagTier = 'low' | 'medium' | 'high';

export interface ForestKiteState {
  id: string;
  name: string;
  modelId: KiteModelId;
  colorHex: string;
  accentHex: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  status: ForestKiteStatus;
  snagTier: ForestSnagTier;
  snagHeightAboveGround: number;
  lineTrailX: number;
  lineTrailY: number;
  lineTrailZ: number;
  rotationY: number;
  damaged: boolean;
}

export interface ForestLinePullResult {
  pulled: boolean;
  blockedBySnag: boolean;
  arrived: boolean;
  message: string | null;
}

export interface BambooPokeResult {
  hit: boolean;
  freedKite: ForestKiteState | null;
  tooHighNeededMeters: number | null;
  nearestDistanceM: number | null;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates deterministic lost/snagged weathered kites inside the Mata region:
 * - ~10 grounded kites with long trailing lines across clearings & trail borders
 * - ~18 tree-snagged kites anchored at Low (3.2-4.4m), Medium (5.4-7.4m), and High (8.6-11.3m) branches!
 */
export function generateForestKites(
  _trees: TreeSpec[],
  _terrainHeightAt: (x: number, z: number) => number,
): ForestKiteState[] {
  // No fake pre-planted static kites or hanging branch lines;
  // only real kites severed during gameplay drift and snag in tree canopies.
  return [];
}

export function findNearestForestKiteLine(
  px: number,
  py: number,
  pz: number,
  kites: ReadonlyArray<ForestKiteState>,
  maxRadius = 4.6,
): ForestKiteState | null {
  let best: ForestKiteState | null = null;
  let bestDist = maxRadius;

  for (let i = 0; i < kites.length; i++) {
    const k = kites[i];
    if (k.status !== 'grounded' && k.status !== 'snagged') continue;
    // Distance to line midpoint or trailing end
    const dTrail = Math.hypot(px - k.lineTrailX, pz - k.lineTrailZ);
    const midX = (k.x + k.lineTrailX) * 0.5;
    const midZ = (k.z + k.lineTrailZ) * 0.5;
    const dMid = Math.hypot(px - midX, pz - midZ);
    const d = Math.min(dTrail, dMid);
    if (d < bestDist && Math.abs(py - k.lineTrailY) < 4.5) {
      bestDist = d;
      best = k;
    }
  }
  return best;
}

export function findNearestCollectibleForestKite(
  px: number,
  py: number,
  pz: number,
  kites: ReadonlyArray<ForestKiteState>,
  maxRadius = 3.2,
): ForestKiteState | null {
  let best: ForestKiteState | null = null;
  let bestDist = maxRadius;
  for (let i = 0; i < kites.length; i++) {
    const k = kites[i];
    if (k.status !== 'grounded') continue;
    const d = Math.hypot(px - k.x, pz - k.z);
    if (d < bestDist && Math.abs(py - k.y) < 3.0) {
      bestDist = d;
      best = k;
    }
  }
  return best;
}

/**
 * Pure simulation for grabbing & pulling a trailing/dangling kite line in the Mata:
 * - Grounded kite: pulls toward player over ground friction, arriving for collection!
 * - Snagged kite: pulls taut and locks in the tree branches — requires a Bamboo pole!
 */
export function stepForestKiteLinePull(
  kite: ForestKiteState,
  playerX: number,
  playerZ: number,
  terrainHeightAt: (x: number, z: number) => number,
  dt: number,
): ForestLinePullResult {
  if (kite.status === 'snagged') {
    return {
      pulled: false,
      blockedBySnag: true,
      arrived: false,
      message: `Linha presa nos galhos (~${kite.snagHeightAboveGround.toFixed(1)}m)! Use um Bambu [F] ou Clique para derrubar.`,
    };
  }
  if (kite.status !== 'grounded') {
    return { pulled: false, blockedBySnag: false, arrived: false, message: null };
  }

  const dx = playerX - kite.x;
  const dz = playerZ - kite.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= 2.3) {
    return {
      pulled: true,
      blockedBySnag: false,
      arrived: true,
      message: `${kite.name} puxada! Aperte [E] para recolher.`,
    };
  }

  const pullSpeed = Math.min(7.4, 3.8 + dist * 0.25);
  const step = Math.min(dist - 1.8, pullSpeed * dt);
  kite.x += (dx / dist) * step;
  kite.z += (dz / dist) * step;
  kite.y = terrainHeightAt(kite.x, kite.z) + 0.18;
  kite.lineTrailX = playerX;
  kite.lineTrailY = terrainHeightAt(playerX, playerZ) + 0.9;
  kite.lineTrailZ = playerZ;
  kite.rotationY = Math.atan2(dx, dz);

  return {
    pulled: true,
    blockedBySnag: false,
    arrived: dist - step <= 2.5,
    message: `Puxando ${kite.name} pela linha (${Math.max(1, Math.round(dist))}m)...`,
  };
}

/**
 * Pure Bamboo pole reach & aim check against tree-snagged kites.
 * Poking within cone & `dist <= reachMeters` knocks the snagged kite loose!
 */
export function attemptBambooFreeKite(
  kites: ForestKiteState[],
  originX: number,
  originY: number,
  originZ: number,
  aimDirX: number,
  aimDirY: number,
  aimDirZ: number,
  reachMeters: number,
): BambooPokeResult {
  const dirLen = Math.hypot(aimDirX, aimDirY, aimDirZ) || 1;
  const dx = aimDirX / dirLen;
  const dy = aimDirY / dirLen;
  const dz = aimDirZ / dirLen;

  let bestInReach: ForestKiteState | null = null;
  let bestInReachDist = Infinity;
  let bestOutOfReach: ForestKiteState | null = null;
  let bestOutOfReachDist = Infinity;

  for (let i = 0; i < kites.length; i++) {
    const k = kites[i];
    if (k.status !== 'snagged') continue;
    const vx = k.x - originX;
    const vy = k.y - originY;
    const vz = k.z - originZ;
    const dist = Math.hypot(vx, vy, vz);
    if (dist > 18.0 || dist < 0.2) continue;

    const dot = (vx / dist) * dx + (vy / dist) * dy + (vz / dist) * dz;
    if (dot < 0.78) continue;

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
    bestInReach.status = 'falling';
    bestInReach.vx = (dx * 1.4);
    bestInReach.vy = -1.2;
    bestInReach.vz = (dz * 1.4);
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

export function stepFallingForestKites(
  kites: ForestKiteState[],
  terrainHeightAt: (x: number, z: number) => number,
  dt: number,
): void {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  for (let i = 0; i < kites.length; i++) {
    const k = kites[i];
    if (k.status !== 'falling') continue;
    k.vy -= 11.5 * clampedDt;
    k.x += k.vx * clampedDt;
    k.y += k.vy * clampedDt;
    k.z += k.vz * clampedDt;
    k.rotationY += 3.2 * clampedDt;

    const floorY = terrainHeightAt(k.x, k.z) + 0.16;
    if (k.y <= floorY) {
      k.y = floorY;
      k.vx = 0;
      k.vy = 0;
      k.vz = 0;
      k.status = 'grounded';
      k.lineTrailX = k.x + 1.8;
      k.lineTrailZ = k.z + 1.4;
      k.lineTrailY = terrainHeightAt(k.lineTrailX, k.lineTrailZ) + 0.14;
    }
  }
}

interface ForestKiteVisualEntry {
  state: ForestKiteState;
  group: THREE.Group;
  lineMesh: THREE.Line;
}

export class ForestKiteManager {
  public readonly root = new THREE.Group();
  public readonly kites: ForestKiteState[];
  private readonly visuals: ForestKiteVisualEntry[] = [];
  private readonly terrainHeightAt: (x: number, z: number) => number;
  public recoveredCount = 0;

  constructor(trees: TreeSpec[], terrainHeightAt: (x: number, z: number) => number) {
    this.root.name = 'forest-lost-kites';
    this.terrainHeightAt = terrainHeightAt;
    this.kites = generateForestKites(trees, terrainHeightAt);
    this.buildMeshes();
  }

  private buildMeshes(): void {
    const stickMat = new THREE.MeshStandardMaterial({ color: '#c49a5a', roughness: 0.78 });
    const lineMat = new THREE.LineBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.85 });

    for (const k of this.kites) {
      const g = new THREE.Group();
      g.position.set(k.x, k.y, k.z);

      // Weathered kite silk geometry (with torn notch if damaged)
      const shape = new THREE.Shape();
      if (k.modelId === 'raia') {
        shape.moveTo(0, 0.48);
        shape.lineTo(0.45, 0.08);
        shape.lineTo(k.damaged ? 0.12 : 0, -0.44);
        shape.lineTo(-0.44, 0.08);
        shape.closePath();
      } else {
        shape.moveTo(0, 0.44);
        shape.lineTo(0.35, 0.16);
        shape.lineTo(k.damaged ? 0.16 : 0.27, -0.42);
        shape.lineTo(-0.27, -0.42);
        shape.lineTo(-0.35, 0.16);
        shape.closePath();
      }

      const body = new THREE.Mesh(
        new THREE.ShapeGeometry(shape),
        new THREE.MeshStandardMaterial({
          color: k.colorHex,
          roughness: 0.85,
          side: THREE.DoubleSide,
        }),
      );
      g.add(body);

      const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.86, 5), stickMat);
      spine.position.z = -0.015;
      g.add(spine);

      // Scrap/tattered rabiola ribbons
      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(
          new THREE.PlaneGeometry(0.24, 0.06),
          new THREE.MeshBasicMaterial({ color: k.accentHex, side: THREE.DoubleSide }),
        );
        rib.position.set((r % 2 === 0 ? 1 : -1) * 0.1, -0.52 - r * 0.34, 0.02);
        rib.rotation.z = (r - 1.5) * 0.25;
        g.add(rib);
      }

      this.root.add(g);

      const pts = [
        new THREE.Vector3(k.x, k.y, k.z),
        new THREE.Vector3(
          (k.x + k.lineTrailX) * 0.5,
          (k.y + k.lineTrailY) * 0.5 - 0.35,
          (k.z + k.lineTrailZ) * 0.5,
        ),
        new THREE.Vector3(k.lineTrailX, k.lineTrailY, k.lineTrailZ),
      ];
      const lineMesh = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
      this.root.add(lineMesh);

      this.visuals.push({ state: k, group: g, lineMesh });
    }
  }

  public update(dt: number, elapsedSec: number, playerZ: number): void {
    const nearMata = playerZ >= MATA_Z_START - 450;
    this.root.visible = nearMata;
    if (!nearMata) return;

    stepFallingForestKites(this.kites, this.terrainHeightAt, dt);

    for (let i = 0; i < this.visuals.length; i++) {
      const v = this.visuals[i];
      const k = v.state;
      const alive = k.status !== 'collected';
      v.group.visible = alive;
      v.lineMesh.visible = alive;
      if (!alive) continue;

      v.group.position.set(k.x, k.y, k.z);
      if (k.status === 'snagged') {
        v.group.rotation.set(
          -0.65 + Math.sin(elapsedSec * 2.2 + i) * 0.08,
          k.rotationY,
          Math.cos(elapsedSec * 1.9 + i) * 0.14,
        );
      } else if (k.status === 'falling') {
        v.group.rotation.set(0.4, k.rotationY, Math.sin(elapsedSec * 7 + i) * 0.45);
      } else {
        // Resting flat/tilted on forest floor
        v.group.rotation.set(-Math.PI / 2 + 0.15, k.rotationY, 0);
      }

      const attr = v.lineMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.setXYZ(0, k.x, k.y, k.z);
      attr.setXYZ(
        1,
        (k.x + k.lineTrailX) * 0.5,
        (k.y + k.lineTrailY) * 0.5 - (k.status === 'snagged' ? 0.6 : 0.05),
        (k.z + k.lineTrailZ) * 0.5,
      );
      attr.setXYZ(2, k.lineTrailX, k.lineTrailY, k.lineTrailZ);
      attr.needsUpdate = true;
    }
  }

  public markCollected(kiteId: string): ForestKiteState | null {
    const k = this.kites.find((item) => item.id === kiteId);
    if (!k || k.status === 'collected') return null;
    k.status = 'collected';
    this.recoveredCount += 1;
    return k;
  }

  public dispose(): void {
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material.dispose();
        }
      }
    });
  }
}
