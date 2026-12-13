import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BoxCollider, CylinderCollider } from './types';
import { resolveHorizontalCollisions } from './physics';
import {
  BAIRRO_TRAFFIC_ROUTES,
  PLAYER_CAR_SPAWN,
  type TrafficRouteSpec,
} from './worldExpansionLayout';
import { isPointBlockedForVehicleByCane } from './pipaoRabioludoLayout';
import { WORLD_BOUNDS } from './worldLayout';

export interface TrafficCarSpec {
  id: string;
  routeIndex: number;
  waypointIndex: number;
  segmentT: number;
  speedMps: number;
  bodyColor: string;
  accentColor: string;
  variant: 'sedan' | 'hatch' | 'van';
}

export interface TrafficCarRuntime {
  spec: TrafficCarSpec;
  x: number;
  y: number;
  z: number;
  yaw: number;
  wheelAngle: number;
  group: THREE.Group;
  wheels: THREE.Mesh[];
}

export interface PlayerCarState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number; // signed forward speed (m/s)
  steerAngle: number;
  wheelSpin: number;
}

export interface CarDrivingInput {
  throttle: number; // -1..1 (W/S)
  steer: number; // -1..1 (A/D)
  brake: boolean; // Space
}

const CAR_PALETTE = [
  '#f8fafc', // Branco
  '#94a3b8', // Prata
  '#1e293b', // Preto
  '#b91c1c', // Vermelho
  '#1d4ed8', // Azul
  '#ca8a04', // Amarelo táxi/esportivo
  '#334155', // Grafite
  '#0f766e', // Verde petróleo
];

function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = normalizeAngle(target - current);
  return current + diff * Math.min(1, alpha);
}

/**
 * Pure simulation step for autonomous Bairro traffic cars.
 * Guarantees cars strictly stay along street waypoint segments and keep bumper spacing.
 */
export function advanceTrafficCarPose(
  routes: TrafficRouteSpec[],
  car: { routeIndex: number; waypointIndex: number; segmentT: number; speedMps: number; x: number; z: number; yaw: number },
  allCars: ReadonlyArray<{ routeIndex: number; x: number; z: number }>,
  carSelfIndex: number,
  dt: number,
): void {
  const route = routes[car.routeIndex];
  if (!route || route.waypoints.length < 2) return;
  const pts = route.waypoints;
  const count = pts.length;

  const currIdx = ((car.waypointIndex % count) + count) % count;
  const nextIdx = (currIdx + 1) % count;
  const a = pts[currIdx];
  const b = pts[nextIdx];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const segLen = Math.max(0.5, Math.hypot(dx, dz));
  const dirX = dx / segLen;
  const dirZ = dz / segLen;

  // Check if another traffic car is immediately ahead in our lane
  let blockedAhead = false;
  for (let i = 0; i < allCars.length; i++) {
    if (i === carSelfIndex) continue;
    const other = allCars[i];
    const odx = other.x - car.x;
    const odz = other.z - car.z;
    const dist = Math.hypot(odx, odz);
    if (dist > 0.1 && dist < 8.5) {
      const forwardDot = (odx / dist) * dirX + (odz / dist) * dirZ;
      if (forwardDot > 0.72) {
        blockedAhead = true;
        break;
      }
    }
  }

  const effectiveSpeed = blockedAhead ? car.speedMps * 0.15 : car.speedMps;
  let nextDist = car.segmentT * segLen + effectiveSpeed * dt;

  let wIdx = currIdx;
  while (nextDist >= segLen) {
    nextDist -= segLen;
    wIdx = (wIdx + 1) % count;
    const na = pts[wIdx];
    const nb = pts[(wIdx + 1) % count];
    const nLen = Math.max(0.5, Math.hypot(nb.x - na.x, nb.z - na.z));
    if (nextDist < nLen) {
      car.waypointIndex = wIdx;
      car.segmentT = nextDist / nLen;
      car.x = na.x + (nb.x - na.x) * car.segmentT;
      car.z = na.z + (nb.z - na.z) * car.segmentT;
      const targetYaw = Math.atan2(nb.x - na.x, nb.z - na.z);
      car.yaw = lerpAngle(car.yaw, targetYaw, dt * 8.0);
      return;
    }
  }

  car.waypointIndex = wIdx;
  car.segmentT = nextDist / segLen;
  const pa = pts[wIdx];
  const pb = pts[(wIdx + 1) % count];
  car.x = pa.x + (pb.x - pa.x) * car.segmentT;
  car.z = pa.z + (pb.z - pa.z) * car.segmentT;
  const targetYaw = Math.atan2(pb.x - pa.x, pb.z - pa.z);
  car.yaw = lerpAngle(car.yaw, targetYaw, dt * 8.0);
}

/**
 * Builds a multi-part composite Brazilian street car (+Z forward, wheels grounded at y=0).
 */
export function buildCompositeCarMesh(
  bodyHex: string,
  variant: 'sedan' | 'hatch' | 'van' = 'hatch',
): { group: THREE.Group; wheels: THREE.Mesh[] } {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: 0.36,
    metalness: 0.25,
  });
  const cabinGlassMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.18,
    metalness: 0.5,
  });
  const bumperMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.8 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.65 });
  const headMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });

  const bodyLen = variant === 'sedan' ? 4.25 : variant === 'van' ? 4.4 : 3.85;
  const bodyW = variant === 'van' ? 1.88 : 1.78;
  const lowerH = variant === 'van' ? 0.85 : 0.66;

  // Lower chassis body
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(bodyW, lowerH, bodyLen), bodyMat);
  chassis.position.set(0, 0.28 + lowerH * 0.5, 0);
  chassis.castShadow = false;
  group.add(chassis);

  // Front & rear dark bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.04, 0.22, 0.22), bumperMat);
  frontBumper.position.set(0, 0.34, bodyLen * 0.5 + 0.04);
  group.add(frontBumper);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.04, 0.22, 0.22), bumperMat);
  rearBumper.position.set(0, 0.34, -bodyLen * 0.5 - 0.04);
  group.add(rearBumper);

  // Upper cabin & windshield profile
  const cabinLen = variant === 'van' ? 2.95 : variant === 'sedan' ? 2.1 : 2.25;
  const cabinH = variant === 'van' ? 0.72 : 0.58;
  const cabinZ = variant === 'van' ? -0.15 : -0.22;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.22, cabinH, cabinLen), bodyMat);
  cabin.position.set(0, 0.28 + lowerH + cabinH * 0.5 - 0.02, cabinZ);
  group.add(cabin);

  // Wrap-around dark glass strip
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW - 0.18, cabinH * 0.68, cabinLen + 0.03),
    cabinGlassMat,
  );
  glass.position.set(0, 0.28 + lowerH + cabinH * 0.45, cabinZ);
  group.add(glass);

  // Headlights (+Z front) & Taillights (-Z rear)
  for (const sx of [-0.6, 0.6]) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), headMat);
    head.position.set(sx, 0.64, bodyLen * 0.5 + 0.01);
    group.add(head);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.06), tailMat);
    tail.position.set(sx, 0.66, -bodyLen * 0.5 - 0.01);
    group.add(tail);
  }

  // 4 Wheels + alloy rims
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10);
  rimGeo.rotateZ(Math.PI / 2);

  const axleZ = bodyLen * 0.32;
  const wheelOffsets: Array<[number, number]> = [
    [-bodyW * 0.48, axleZ],
    [bodyW * 0.48, axleZ],
    [-bodyW * 0.48, -axleZ],
    [bodyW * 0.48, -axleZ],
  ];

  for (const [wx, wz] of wheelOffsets) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.33, wz);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    tire.add(rim);
    group.add(tire);
    wheels.push(tire);
  }

  return { group, wheels };
}

export class BairroTrafficManager {
  public readonly root = new THREE.Group();
  private readonly cars: TrafficCarRuntime[] = [];
  private readonly surfaceHeightAt: (x: number, z: number) => number;
  private readonly _posesScratch: Array<{ routeIndex: number; x: number; z: number }> = [];
  private readonly _carPositionsScratch: Array<{ x: number; z: number; yaw: number }> = [];
  private readonly _carStateScratch = {
    routeIndex: 0,
    waypointIndex: 0,
    segmentT: 0,
    speedMps: 0,
    x: 0,
    z: 0,
    yaw: 0,
  };

  private readonly sharedDisposables: Array<{ dispose: () => void }> = [];

  constructor(surfaceHeightAt: (x: number, z: number) => number) {
    this.surfaceHeightAt = surfaceHeightAt;
    this.root.name = 'bairro-traffic-cars';
    this.spawnInitialCars();
  }

  private spawnInitialCars(): void {
    // 14 autonomous vehicles distributed evenly across the 4 street loops with shared materials & merged static sub-meshes
    const allocations: Array<{ routeIndex: number; count: number }> = [
      { routeIndex: 0, count: 5 },
      { routeIndex: 1, count: 5 },
      { routeIndex: 2, count: 2 },
      { routeIndex: 3, count: 2 },
    ];

    const bodyMats = new Map<string, THREE.MeshStandardMaterial>();
    for (const hex of CAR_PALETTE) {
      const mat = new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.36,
        metalness: 0.25,
      });
      bodyMats.set(hex, mat);
      this.sharedDisposables.push(mat);
    }

    const cabinGlassMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.18, metalness: 0.5 });
    const bumperMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.8 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.88 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.65 });
    const headMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fef08a',
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    this.sharedDisposables.push(cabinGlassMat, bumperMat, tireMat, rimMat, headMat, tailMat);

    const tireGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10);
    rimGeo.rotateZ(Math.PI / 2);
    const mergedWheelGeo = mergeGeometries([tireGeo, rimGeo], true);
    tireGeo.dispose();
    rimGeo.dispose();
    if (mergedWheelGeo) this.sharedDisposables.push(mergedWheelGeo);
    const wheelMats = [tireMat, rimMat];

    const variantMeshCache = new Map<
      TrafficCarSpec['variant'],
      { bodyGeo: THREE.BufferGeometry; trimGeo: THREE.BufferGeometry; bodyLen: number; bodyW: number }
    >();
    const trimMats = [bumperMat, cabinGlassMat, headMat, tailMat];

    for (const variant of ['hatch', 'sedan', 'van'] as const) {
      const bodyLen = variant === 'sedan' ? 4.25 : variant === 'van' ? 4.4 : 3.85;
      const bodyW = variant === 'van' ? 1.88 : 1.78;
      const lowerH = variant === 'van' ? 0.85 : 0.66;
      const cabinLen = variant === 'van' ? 2.95 : variant === 'sedan' ? 2.1 : 2.25;
      const cabinH = variant === 'van' ? 0.72 : 0.58;
      const cabinZ = variant === 'van' ? -0.15 : -0.22;

      const chassisGeo = new THREE.BoxGeometry(bodyW, lowerH, bodyLen);
      chassisGeo.translate(0, 0.28 + lowerH * 0.5, 0);
      const cabinGeo = new THREE.BoxGeometry(bodyW - 0.22, cabinH, cabinLen);
      cabinGeo.translate(0, 0.28 + lowerH + cabinH * 0.5 - 0.02, cabinZ);
      const bodyGeo = mergeGeometries([chassisGeo, cabinGeo], false)!;
      chassisGeo.dispose();
      cabinGeo.dispose();

      const frontBumperGeo = new THREE.BoxGeometry(bodyW + 0.04, 0.22, 0.22);
      frontBumperGeo.translate(0, 0.34, bodyLen * 0.5 + 0.04);
      const rearBumperGeo = new THREE.BoxGeometry(bodyW + 0.04, 0.22, 0.22);
      rearBumperGeo.translate(0, 0.34, -bodyLen * 0.5 - 0.04);
      const bumperCombined = mergeGeometries([frontBumperGeo, rearBumperGeo], false)!;
      frontBumperGeo.dispose();
      rearBumperGeo.dispose();

      const glassGeo = new THREE.BoxGeometry(bodyW - 0.18, cabinH * 0.68, cabinLen + 0.03);
      glassGeo.translate(0, 0.28 + lowerH + cabinH * 0.45, cabinZ);

      const hlL = new THREE.BoxGeometry(0.32, 0.16, 0.06);
      hlL.translate(-0.6, 0.64, bodyLen * 0.5 + 0.01);
      const hlR = new THREE.BoxGeometry(0.32, 0.16, 0.06);
      hlR.translate(0.6, 0.64, bodyLen * 0.5 + 0.01);
      const headsCombined = mergeGeometries([hlL, hlR], false)!;
      hlL.dispose();
      hlR.dispose();

      const tlL = new THREE.BoxGeometry(0.34, 0.16, 0.06);
      tlL.translate(-0.6, 0.66, -bodyLen * 0.5 - 0.01);
      const tlR = new THREE.BoxGeometry(0.34, 0.16, 0.06);
      tlR.translate(0.6, 0.66, -bodyLen * 0.5 - 0.01);
      const tailsCombined = mergeGeometries([tlL, tlR], false)!;
      tlL.dispose();
      tlR.dispose();

      const trimGeo = mergeGeometries([bumperCombined, glassGeo, headsCombined, tailsCombined], true)!;
      bumperCombined.dispose();
      glassGeo.dispose();
      headsCombined.dispose();
      tailsCombined.dispose();

      this.sharedDisposables.push(bodyGeo, trimGeo);
      variantMeshCache.set(variant, { bodyGeo, trimGeo, bodyLen, bodyW });
    }

    let seq = 0;
    for (const alloc of allocations) {
      const route = BAIRRO_TRAFFIC_ROUTES[alloc.routeIndex];
      if (!route || route.waypoints.length < 2) continue;
      const wpCount = route.waypoints.length;

      for (let i = 0; i < alloc.count; i++) {
        const wIdx = Math.floor((i / alloc.count) * wpCount) % wpCount;
        const nextIdx = (wIdx + 1) % wpCount;
        const pa = route.waypoints[wIdx];
        const pb = route.waypoints[nextIdx];
        const variant: TrafficCarSpec['variant'] =
          seq % 5 === 0 ? 'van' : seq % 2 === 0 ? 'sedan' : 'hatch';
        const bodyColor = CAR_PALETTE[seq % CAR_PALETTE.length];
        const speedRatio = ((seq * 37) % 100) / 100;
        const speedMps =
          route.speedMin + (route.speedMax - route.speedMin) * speedRatio;

        const vCache = variantMeshCache.get(variant)!;
        const group = new THREE.Group();
        const bodyMesh = new THREE.Mesh(vCache.bodyGeo, bodyMats.get(bodyColor)!);
        const trimMesh = new THREE.Mesh(vCache.trimGeo, trimMats);
        group.add(bodyMesh, trimMesh);

        const wheels: THREE.Mesh[] = [];
        const axleZ = vCache.bodyLen * 0.32;
        for (const [wx, wz] of [
          [-vCache.bodyW * 0.48, axleZ],
          [vCache.bodyW * 0.48, axleZ],
          [-vCache.bodyW * 0.48, -axleZ],
          [vCache.bodyW * 0.48, -axleZ],
        ] as const) {
          const wMesh = new THREE.Mesh(mergedWheelGeo!, wheelMats);
          wMesh.position.set(wx, 0.33, wz);
          group.add(wMesh);
          wheels.push(wMesh);
        }

        const y = this.surfaceHeightAt(pa.x, pa.z);
        const yaw = Math.atan2(pb.x - pa.x, pb.z - pa.z);
        group.position.set(pa.x, y, pa.z);
        group.rotation.y = yaw;
        this.root.add(group);

        this.cars.push({
          spec: {
            id: `traffic-car-${seq}`,
            routeIndex: alloc.routeIndex,
            waypointIndex: wIdx,
            segmentT: 0.15,
            speedMps,
            bodyColor,
            accentColor: '#1e293b',
            variant,
          },
          x: pa.x,
          y,
          z: pa.z,
          yaw,
          wheelAngle: 0,
          group,
          wheels,
        });
        seq += 1;
      }
    }
  }

  public update(dt: number, playerX: number, playerZ: number): void {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    // Skip heavy updates when player is very far away at Festival/Mata or Pipão Rabioludo
    const nearBairro = playerX < 580 && playerZ < 850;
    this.root.visible = nearBairro;
    if (!nearBairro) return;

    const poses = this._posesScratch;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      let p = poses[i];
      if (!p) {
        p = { routeIndex: c.spec.routeIndex, x: c.x, z: c.z };
        poses[i] = p;
      } else {
        p.routeIndex = c.spec.routeIndex;
        p.x = c.x;
        p.z = c.z;
      }
    }
    poses.length = this.cars.length;

    const state = this._carStateScratch;
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      state.routeIndex = car.spec.routeIndex;
      state.waypointIndex = car.spec.waypointIndex;
      state.segmentT = car.spec.segmentT;
      state.speedMps = car.spec.speedMps;
      state.x = car.x;
      state.z = car.z;
      state.yaw = car.yaw;

      advanceTrafficCarPose(BAIRRO_TRAFFIC_ROUTES, state, poses, i, clampedDt);

      car.spec.waypointIndex = state.waypointIndex;
      car.spec.segmentT = state.segmentT;
      car.x = state.x;
      car.z = state.z;
      car.yaw = state.yaw;
      poses[i].x = car.x;
      poses[i].z = car.z;

      const dx = car.x - playerX;
      const dz = car.z - playerZ;
      const distSq = dx * dx + dz * dz;
      const visible = distSq < 520 * 520;
      car.group.visible = visible;
      if (visible) {
        car.y = this.surfaceHeightAt(car.x, car.z);
        car.wheelAngle += car.spec.speedMps * clampedDt * 2.9;
        car.group.position.set(car.x, car.y, car.z);
        car.group.rotation.y = car.yaw;
        for (let w = 0; w < car.wheels.length; w++) {
          car.wheels[w].rotation.x = car.wheelAngle;
        }
      }
    }
  }

  public getCarCount(): number {
    return this.cars.length;
  }

  public getCarPositions(): Array<{ x: number; z: number; yaw: number }> {
    const out = this._carPositionsScratch;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      let slot = out[i];
      if (!slot) {
        slot = { x: c.x, z: c.z, yaw: c.yaw };
        out[i] = slot;
      } else {
        slot.x = c.x;
        slot.z = c.z;
        slot.yaw = c.yaw;
      }
    }
    out.length = this.cars.length;
    return out;
  }

  public getNearestCarTo(
    x: number,
    z: number,
  ): { dist: number; speedMps: number } | null {
    if (!this.root.visible || this.cars.length === 0) return null;
    let bestDistSq = Infinity;
    let bestSpeed = 0;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const dx = c.x - x;
      const dz = c.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSpeed = c.spec.speedMps;
      }
    }
    if (!Number.isFinite(bestDistSq)) return null;
    return { dist: Math.sqrt(bestDistSq), speedMps: bestSpeed };
  }

  public dispose(): void {
    for (const d of this.sharedDisposables) {
      d.dispose();
    }
    this.sharedDisposables.length = 0;
  }
}

// ============================================================
// DRIVABLE PLAYER CAR SYSTEM ([V] TO ENTER / EXIT)
// ============================================================

export const PLAYER_CAR_CONSTANTS = {
  maxForwardSpeedMps: 24.5, // ~88 km/h for fast scenic driving along Estrada do Festival
  maxReverseSpeedMps: 8.5,
  accelMps2: 14.0,
  brakeDecelMps2: 26.0,
  dragDecelMps2: 5.5,
  steerRateRad: 2.3,
  collisionRadius: 1.05,
  mountDistanceM: 4.8,
};

export const CAR_SEAT_COUNT = 4;

export interface CarSeatSpec {
  id: 0 | 1 | 2 | 3;
  name: string;
  shortName: string;
  isDriver: boolean;
  side: 'left' | 'right';
  localX: number;
  seatY: number;
  eyeY: number;
  localZ: number;
  /** Outward side sign in car-local X (+1 = left/+X, -1 = right/-X) */
  outwardSignX: 1 | -1;
}

export const CAR_SEATS: readonly CarSeatSpec[] = [
  {
    id: 0,
    name: 'Motorista (Dianteiro Esquerdo)',
    shortName: 'Motorista',
    isDriver: true,
    side: 'left',
    localX: 0.35,
    seatY: 0.42,
    eyeY: 1.18,
    localZ: 0.14,
    outwardSignX: 1,
  },
  {
    id: 1,
    name: 'Carona (Dianteiro Direito)',
    shortName: 'Carona',
    isDriver: false,
    side: 'right',
    localX: -0.35,
    seatY: 0.42,
    eyeY: 1.18,
    localZ: 0.14,
    outwardSignX: -1,
  },
  {
    id: 2,
    name: 'Passageiro Traseiro Esquerdo',
    shortName: 'Trás Esq.',
    isDriver: false,
    side: 'left',
    localX: 0.33,
    seatY: 0.43,
    eyeY: 1.17,
    localZ: -0.64,
    outwardSignX: 1,
  },
  {
    id: 3,
    name: 'Passageiro Traseiro Direito',
    shortName: 'Trás Dir.',
    isDriver: false,
    side: 'right',
    localX: -0.33,
    seatY: 0.43,
    eyeY: 1.17,
    localZ: -0.64,
    outwardSignX: -1,
  },
];

export interface PlayerCarColorOption {
  id: string;
  name: string;
  hex: string;
}

export const DEFAULT_PLAYER_CAR_COLOR = '#c4c9ce';

export const PLAYER_CAR_COLOR_OPTIONS: readonly PlayerCarColorOption[] = [
  { id: 'prata', name: 'Prata', hex: '#c4c9ce' },
  { id: 'branco', name: 'Branco', hex: '#f1f5f9' },
  { id: 'preto', name: 'Preto', hex: '#181a1f' },
  { id: 'cinza', name: 'Cinza', hex: '#6b7280' },
  { id: 'vermelho', name: 'Vermelho', hex: '#b91c1c' },
  { id: 'azul', name: 'Azul', hex: '#1d4ed8' },
  { id: 'verde', name: 'Verde', hex: '#15803d' },
  { id: 'amarelo', name: 'Amarelo', hex: '#eab308' },
];

export function carLocalToWorld(
  car: Pick<PlayerCarState, 'x' | 'y' | 'z' | 'yaw'>,
  localX: number,
  localY: number,
  localZ: number,
  out?: THREE.Vector3,
): THREE.Vector3 {
  const cosY = Math.cos(car.yaw);
  const sinY = Math.sin(car.yaw);
  const wx = car.x - localX * cosY - localZ * sinY;
  const wy = car.y + localY;
  const wz = car.z + localX * sinY - localZ * cosY;
  if (out) {
    return out.set(wx, wy, wz);
  }
  return new THREE.Vector3(wx, wy, wz);
}

export function getCarSeatSpec(seatIndex: number): CarSeatSpec {
  const idx = ((Math.trunc(seatIndex) % CAR_SEATS.length) + CAR_SEATS.length) % CAR_SEATS.length;
  return CAR_SEATS[idx];
}

export function createInitialPlayerCarState(
  surfaceHeightAt: (x: number, z: number) => number,
): PlayerCarState {
  return {
    x: PLAYER_CAR_SPAWN.x,
    y: surfaceHeightAt(PLAYER_CAR_SPAWN.x, PLAYER_CAR_SPAWN.z),
    z: PLAYER_CAR_SPAWN.z,
    yaw: PLAYER_CAR_SPAWN.yaw,
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
  };
}

/**
 * Checks whether a candidate car center pose (x, z) is unobstructed from buildings,
 * cylindrical props, traffic vehicles, sugarcane walls, and the player avatar.
 */
export function isCarSpawnSpotClear(
  x: number,
  z: number,
  y: number,
  boxColliders: BoxCollider[],
  cylinderColliders: CylinderCollider[],
  trafficCars: ReadonlyArray<{ x: number; z: number }>,
  playerX: number,
  playerZ: number,
  minPlayerDist = 2.6,
): boolean {
  if (
    x < WORLD_BOUNDS.minX + 4.5 ||
    x > WORLD_BOUNDS.maxX - 4.5 ||
    z < WORLD_BOUNDS.minZ + 4.5 ||
    z > WORLD_BOUNDS.maxZ - 4.5
  ) {
    return false;
  }
  if (isPointBlockedForVehicleByCane(x, z, 1.45)) return false;

  const pDist = Math.hypot(x - playerX, z - playerZ);
  if (pDist < minPlayerDist) return false;

  for (let i = 0; i < trafficCars.length; i++) {
    const tc = trafficCars[i];
    if (Math.hypot(x - tc.x, z - tc.z) < 4.8) return false;
  }

  // Test multiple perimeter points of car footprint (~2.15m x 0.95m) against colliders
  const checkRadius = 1.15;
  const resolved = resolveHorizontalCollisions(
    x,
    z,
    y,
    boxColliders,
    cylinderColliders,
    checkRadius,
    1.7,
  );
  if (Math.hypot(resolved.x - x, resolved.z - z) > 0.08) {
    return false;
  }
  return true;
}

/**
 * Finds the cleanest collision-free vehicle spawn position near the anchor point,
 * preventing spawning inside objects, walls, traffic cars, or the player.
 */
export function findSafeCarSpawnPose(
  anchor: { x: number; z: number; yaw: number },
  surfaceHeightAt: (x: number, z: number) => number,
  boxColliders: BoxCollider[],
  cylinderColliders: CylinderCollider[],
  trafficCars: ReadonlyArray<{ x: number; z: number }>,
  playerX: number,
  playerZ: number,
): { x: number; y: number; z: number; yaw: number } {
  const candidates: Array<{ dx: number; dz: number }> = [{ dx: 0, dz: 0 }];
  const radii = [2.8, 4.6, 6.6, 8.8];
  for (const r of radii) {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      candidates.push({ dx: Math.cos(ang) * r, dz: Math.sin(ang) * r });
    }
  }

  for (const cand of candidates) {
    const cx = anchor.x + cand.dx;
    const cz = anchor.z + cand.dz;
    const cy = surfaceHeightAt(cx, cz);
    if (
      isCarSpawnSpotClear(
        cx,
        cz,
        cy,
        boxColliders,
        cylinderColliders,
        trafficCars,
        playerX,
        playerZ,
        2.5,
      )
    ) {
      return { x: cx, y: cy, z: cz, yaw: anchor.yaw };
    }
  }

  // Fallback with relaxed player clearance if neighborhood is crowded
  const fy = surfaceHeightAt(anchor.x, anchor.z);
  const resolved = resolveHorizontalCollisions(
    anchor.x,
    anchor.z,
    fy,
    boxColliders,
    cylinderColliders,
    1.25,
    1.7,
  );
  return {
    x: resolved.x,
    y: surfaceHeightAt(resolved.x, resolved.z),
    z: resolved.z,
    yaw: anchor.yaw,
  };
}

export interface GtaCarHeadOffset {
  localX: number;
  localY: number;
  localZ: number;
  outwardFactor: number;
}

/**
 * Computes GTA 5-inspired smooth camera & head movement inside the 4-seat Gol G2.
 * - Looking toward the open window on the passenger/driver's side smoothly slides
 *   the head/eyes closer to (and slightly past) the window frame while clamping
 *   roof cantrail, window sill, and A/B/C pillars so the camera never clips body panels.
 * - Looking inward shifts slightly toward the cabin center without entering the next seat.
 * Coordinate convention: car-mesh local +X = left, -X = right, +Z = front, -Z = rear.
 * Camera yaw offset localLookYaw > 0 turns LEFT (+Math.sin > 0), < 0 turns RIGHT.
 */
export function computeGtaCarWindowHeadOffset(
  seat: CarSeatSpec,
  localLookYaw: number,
  localLookPitch: number,
): GtaCarHeadOffset {
  let yaw = localLookYaw % (Math.PI * 2);
  if (yaw > Math.PI) yaw -= Math.PI * 2;
  if (yaw < -Math.PI) yaw += Math.PI * 2;

  const sideAlign = Math.sin(yaw) * seat.outwardSignX;
  const smoothstep = (e0: number, e1: number, x: number): number => {
    const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const outwardFactor = smoothstep(0.26, 0.88, sideAlign);
  const inwardFactor = smoothstep(0.32, 0.92, -sideAlign);

  const cosYaw = Math.cos(yaw);
  const rearLookFactor = smoothstep(0.25, 0.88, -cosYaw) * (1 - outwardFactor * 0.65);

  const doorWindowEdgeX = 0.77;
  const maxOutShift = Math.max(0.24, doorWindowEdgeX - Math.abs(seat.localX));
  const rawLatShift =
    seat.outwardSignX * (outwardFactor * maxOutShift - inwardFactor * 0.11 - rearLookFactor * 0.08);

  const windowForwardPull = outwardFactor * cosYaw * 0.11 + rearLookFactor * 0.06;
  const clampedLocalZ = Math.max(-0.15, Math.min(0.15, windowForwardPull));

  const pitchUpDip = localLookPitch > 0.25 && outwardFactor > 0.15 ? -0.05 * outwardFactor * smoothstep(0.25, 1.0, localLookPitch) : 0;
  const pitchDownLookOut = localLookPitch < -0.15 && outwardFactor > 0.2 ? -0.04 * outwardFactor * smoothstep(-0.15, -0.8, localLookPitch) : 0;
  const rawLocalY = outwardFactor * 0.018 + pitchUpDip + pitchDownLookOut;
  const minRelY = 1.0 - seat.eyeY;
  const maxRelY = (outwardFactor > 0.35 ? 1.26 : 1.34) - seat.eyeY;
  const clampedLocalY = Math.max(minRelY, Math.min(maxRelY, rawLocalY));

  const absTargetX = seat.localX + rawLatShift;
  const clampedAbsX = Math.max(-0.79, Math.min(0.79, absTargetX));

  return {
    localX: clampedAbsX - seat.localX,
    localY: clampedLocalY,
    localZ: clampedLocalZ,
    outwardFactor,
  };
}

/**
 * Ensures 3rd-person car camera stays smoothly outside the Gol G2 hatchback shell
 * so rotating up, down, or sideways around the car never clips inside cabin/roof.
 */
export function clampThirdPersonCameraOutsideCar(
  car: Pick<PlayerCarState, 'x' | 'y' | 'z' | 'yaw'>,
  camX: number,
  camY: number,
  camZ: number,
): { x: number; y: number; z: number } {
  const cosY = Math.cos(car.yaw);
  const sinY = Math.sin(car.yaw);
  const dx = camX - car.x;
  const dz = camZ - car.z;
  const localX = -dx * cosY + dz * sinY;
  const localZ = -dx * sinY - dz * cosY;
  const localY = camY - car.y;

  const halfW = 1.04;
  const halfL = 2.22;
  const roofH = 1.65;
  if (
    Math.abs(localX) < halfW &&
    Math.abs(localZ) < halfL &&
    localY > -0.1 &&
    localY < roofH
  ) {
    const penX = halfW - Math.abs(localX);
    const penZ = halfL - Math.abs(localZ);
    const penY = roofH - localY;
    let outLX = localX;
    let outLY = localY;
    let outLZ = localZ;
    if (penY <= penX && penY <= penZ) {
      outLY = roofH + 0.08;
    } else if (penX <= penZ) {
      outLX = (localX >= 0 ? 1 : -1) * (halfW + 0.08);
    } else {
      outLZ = (localZ >= 0 ? 1 : -1) * (halfL + 0.08);
    }
    const world = carLocalToWorld(car, outLX, outLY, outLZ);
    return { x: world.x, y: world.y, z: world.z };
  }
  return { x: camX, y: camY, z: camZ };
}

/**
 * Builds the physical neighborhood free car spawn pad + sign beside the Bairro car bay.
 */
export function buildCarSpawnerMarker(
  surfaceHeightAt: (x: number, z: number) => number,
  anchor: { x: number; z: number; yaw: number } = PLAYER_CAR_SPAWN,
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  group.name = 'car-spawner-bay-marker';
  const y = surfaceHeightAt(anchor.x, anchor.z);

  const textures: THREE.Texture[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const stripeMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    roughness: 0.72,
    metalness: 0.05,
  });
  mats.push(stripeMat);

  const bayFrame = new THREE.Group();
  bayFrame.position.set(anchor.x, y + 0.025, anchor.z);
  bayFrame.rotation.y = anchor.yaw;

  const sideGeo = new THREE.BoxGeometry(0.11, 0.02, 4.7);
  const frontGeo = new THREE.BoxGeometry(2.35, 0.02, 0.11);
  geos.push(sideGeo, frontGeo);

  for (const sx of [-1.14, 1.14]) {
    const sLine = new THREE.Mesh(sideGeo, stripeMat);
    sLine.position.set(sx, 0, 0);
    bayFrame.add(sLine);
  }
  for (const sz of [-2.35, 2.35]) {
    const eLine = new THREE.Mesh(frontGeo, stripeMat);
    eLine.position.set(0, 0, sz);
    bayFrame.add(eLine);
  }
  group.add(bayFrame);

  const cosY = Math.cos(anchor.yaw);
  const sinY = Math.sin(anchor.yaw);
  const signX = anchor.x + cosY * 3.1;
  const signZ = anchor.z - sinY * 3.1;
  const signY = surfaceHeightAt(signX, signZ);

  const totemGroup = new THREE.Group();
  totemGroup.position.set(signX, signY, signZ);

  const postMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.4 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45, metalness: 0.25 });
  mats.push(postMat, trimMat);

  const basePad = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 14), postMat);
  basePad.position.y = 0.06;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.05, 12), postMat);
  post.position.y = 1.05;
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.66, 0.08), postMat);
  signBoard.position.y = 1.98;
  const signTrim = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.72, 0.05), trimMat);
  signTrim.position.y = 1.98;
  geos.push(basePad.geometry, post.geometry, signBoard.geometry, signTrim.geometry);
  totemGroup.add(basePad, post, signTrim, signBoard);

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 288;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 512, 288);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 272);
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GARAGEM GRÁTIS', 256, 78);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('VW GOL G2 · 4 LUGARES', 256, 136);
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText('[G] ESCOLHER COR', 256, 206);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('SPAWN LIVRE NA FAVELA', 256, 250);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    textures.push(tex);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex });
    mats.push(faceMat);
    const faceGeo = new THREE.PlaneGeometry(1.12, 0.60);
    geos.push(faceGeo);
    const frontFace = new THREE.Mesh(faceGeo, faceMat);
    frontFace.position.set(0, 1.98, 0.044);
    const backFace = new THREE.Mesh(faceGeo, faceMat);
    backFace.position.set(0, 1.98, -0.044);
    backFace.rotation.y = Math.PI;
    totemGroup.add(frontFace, backFace);
  }

  group.add(totemGroup);

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

// Per-gear acceleration multipliers for realistic 1.0/1.6 VW Gol G2 acceleration pull & shift pauses
const GEAR_ACCEL_MULT: readonly number[] = [1.0, 1.28, 0.96, 0.72, 0.56, 0.44];

/**
 * Pure simulation step for the player's drivable VW Gol G2.
 * Couples gearbox ratio & upshift torque-cut pause with vehicle speed,
 * and respects world bounds, house/tree/pole/wall colliders, and rolling terrain elevation.
 */
export function stepPlayerCarPhysics(
  car: PlayerCarState,
  input: CarDrivingInput,
  dt: number,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
  boxColliders: BoxCollider[],
  cylinderColliders: CylinderCollider[],
  gearboxState?: { gear: number; shiftDipTimer: number },
  worldBounds: { minX: number; maxX: number; minZ: number; maxZ: number } = WORLD_BOUNDS,
): void {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));

  if (input.brake) {
    if (Math.abs(car.speed) <= PLAYER_CAR_CONSTANTS.brakeDecelMps2 * clampedDt) {
      car.speed = 0;
    } else {
      car.speed -= Math.sign(car.speed) * PLAYER_CAR_CONSTANTS.brakeDecelMps2 * clampedDt;
    }
  } else if (Math.abs(input.throttle) > 0.05) {
    // During an automatic gear shift cut, briefly release drive torque so shifts are physically felt
    if (gearboxState && gearboxState.shiftDipTimer > 0.015 && input.throttle > 0 && car.speed > 1.5) {
      car.speed = Math.max(0, car.speed - 1.15 * clampedDt);
    } else {
      const gIdx = gearboxState ? Math.max(1, Math.min(5, Math.abs(gearboxState.gear || 1))) : 1;
      const gearMult = input.throttle < 0 ? 0.85 : (GEAR_ACCEL_MULT[gIdx] ?? 0.65);
      car.speed += input.throttle * PLAYER_CAR_CONSTANTS.accelMps2 * gearMult * clampedDt;
    }
  } else {
    const drag = PLAYER_CAR_CONSTANTS.dragDecelMps2 * clampedDt;
    if (Math.abs(car.speed) <= drag) {
      car.speed = 0;
    } else {
      car.speed -= Math.sign(car.speed) * drag;
    }
  }

  car.speed = Math.max(
    -PLAYER_CAR_CONSTANTS.maxReverseSpeedMps,
    Math.min(PLAYER_CAR_CONSTANTS.maxForwardSpeedMps, car.speed),
  );

  // Speed-sensitive steering (Note: yaw = 0 faces -Z; A=+1 turns left/+yaw, D=-1 turns right/-yaw)
  const targetSteer = input.steer * 0.55;
  car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, clampedDt * 9);

  if (Math.abs(car.speed) > 0.25) {
    const speedFactor = Math.min(1, Math.abs(car.speed) / 5.5);
    const reverseSign = car.speed >= 0 ? 1 : -1;
    car.yaw +=
      input.steer *
      PLAYER_CAR_CONSTANTS.steerRateRad *
      speedFactor *
      reverseSign *
      clampedDt;
  }

  // Forward direction matching player camera yaw convention: ( -sin(yaw), -cos(yaw) )
  const fwdX = -Math.sin(car.yaw);
  const fwdZ = -Math.cos(car.yaw);
  const nextX = Math.max(
    worldBounds.minX + 3,
    Math.min(worldBounds.maxX - 3, car.x + fwdX * car.speed * clampedDt),
  );
  const nextZ = Math.max(
    worldBounds.minZ + 3,
    Math.min(worldBounds.maxZ - 3, car.z + fwdZ * car.speed * clampedDt),
  );

  const resolved = resolveHorizontalCollisions(
    nextX,
    nextZ,
    car.y,
    boxColliders,
    cylinderColliders,
    PLAYER_CAR_CONSTANTS.collisionRadius,
    1.55,
    worldBounds,
  );

  const bumpDist = Math.hypot(resolved.x - nextX, resolved.z - nextZ);
  if (bumpDist > 0.14) {
    car.speed *= 0.65;
  }

  let finalX = resolved.x;
  let finalZ = resolved.z;

  if (
    isPointBlockedForVehicleByCane(finalX, finalZ, PLAYER_CAR_CONSTANTS.collisionRadius) ||
    isPointBlockedForVehicleByCane((car.x + finalX) * 0.5, (car.z + finalZ) * 0.5, PLAYER_CAR_CONSTANTS.collisionRadius)
  ) {
    if (!isPointBlockedForVehicleByCane(finalX, car.z, PLAYER_CAR_CONSTANTS.collisionRadius)) {
      finalZ = car.z;
      car.speed *= 0.72;
    } else if (!isPointBlockedForVehicleByCane(car.x, finalZ, PLAYER_CAR_CONSTANTS.collisionRadius)) {
      finalX = car.x;
      car.speed *= 0.72;
    } else {
      finalX = car.x;
      finalZ = car.z;
      car.speed *= -0.15;
    }
  }

  car.x = finalX;
  car.z = finalZ;
  car.y = surfaceHeightAt(car.x, car.z, car.y);
  car.wheelSpin += car.speed * clampedDt * 3.1;
}

function createGaugeClusterTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 112;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#11141a';
  ctx.fillRect(0, 0, 256, 112);

  // Classic VW Gol G2 twin large dials (Speedometer left, RPM/Clock right) + small fuel/temp pods
  const drawDial = (cx: number, cy: number, r: number, label: string, sub: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#3f4654';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#161b23';
    ctx.fill();

    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.78 + (i / 10) * Math.PI * 1.44;
      const x0 = cx + Math.cos(a) * (r - 8);
      const y0 = cy + Math.sin(a) * (r - 8);
      const x1 = cx + Math.cos(a) * (r - 2);
      const y1 = cy + Math.sin(a) * (r - 2);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = i >= 8 && label === 'RPM' ? '#ef4444' : '#e5e7eb';
      ctx.lineWidth = i % 2 === 0 ? 2 : 1;
      ctx.stroke();
    }

    const needleAng = label === 'RPM' ? Math.PI * 0.94 : Math.PI * 0.84;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleAng) * (r - 6), cy + Math.sin(needleAng) * (r - 6));
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + 17);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '7px monospace';
    ctx.fillText(sub, cx, cy - 15);
  };

  drawDial(64, 56, 40, 'KM/H', '200');
  drawDial(192, 56, 40, 'RPM', 'x1000');

  // Center indicator lights + digital odometer strip (classic VW green backlight)
  ctx.fillStyle = '#1c2430';
  ctx.fillRect(111, 24, 34, 62);
  ctx.strokeStyle = '#334155';
  ctx.strokeRect(111, 24, 34, 62);
  const lights = ['#22c55e', '#ef4444', '#f59e0b', '#38bdf8'];
  lights.forEach((col, idx) => {
    ctx.fillStyle = col;
    ctx.fillRect(117 + (idx % 2) * 14, 31 + Math.floor(idx / 2) * 12, 8, 6);
  });
  ctx.fillStyle = '#0f291e';
  ctx.fillRect(114, 63, 28, 16);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('94821', 128, 74);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLicensePlateTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 80);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 256, 18);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 76);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BRASIL', 128, 13);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('KXQ-7284', 128, 59);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createVwBadgeTexture(darkBg = '#14171c'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 128, 128);
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fillStyle = darkBg;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#e5e7eb';
  ctx.stroke();

  // Crisp VW V+W strokes
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(42, 24);
  ctx.lineTo(64, 64);
  ctx.lineTo(86, 24);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(28, 44);
  ctx.lineTo(50, 96);
  ctx.lineTo(64, 66);
  ctx.lineTo(78, 96);
  ctx.lineTo(100, 44);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createVwHubcapTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Classic VW Gol G2 silver wheel cover with 7 radial vent holes + VW center logo
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 126);
  grad.addColorStop(0, '#dce2e8');
  grad.addColorStop(0.7, '#c2c8d0');
  grad.addColorStop(1, '#8d959f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Outer lip ring
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.strokeStyle = '#737c86';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 7 dark steel-wheel cooling slots around circumference
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const x = 128 + Math.cos(a) * 78;
    const y = 128 + Math.sin(a) * 78;
    ctx.beginPath();
    ctx.ellipse(x, y, 16, 11, a, 0, Math.PI * 2);
    ctx.fillStyle = '#1d2229';
    ctx.fill();
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Center raised cap + VW emblem
  ctx.beginPath();
  ctx.arc(128, 128, 36, 0, Math.PI * 2);
  ctx.fillStyle = '#b6bec7';
  ctx.fill();
  ctx.strokeStyle = '#68707a';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.strokeStyle = '#434a54';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(116, 108);
  ctx.lineTo(128, 127);
  ctx.lineTo(140, 108);
  ctx.moveTo(109, 118);
  ctx.lineTo(120, 145);
  ctx.lineTo(128, 128);
  ctx.lineTo(136, 145);
  ctx.lineTo(147, 118);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGolSeatFabricTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Classic 90s Gol G2 speckled charcoal/grey cloth weave
  ctx.fillStyle = '#383d44';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 240; i++) {
    const x = (i * 53) % 128;
    const y = (i * 97) % 128;
    ctx.fillStyle = i % 3 === 0 ? '#555c66' : i % 3 === 1 ? '#292d33' : '#6b7280';
    ctx.fillRect(x, y, 4 + (i % 4), 2 + (i % 3));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createGolWordmarkTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'italic bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Gol', 64, 34);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGolCenterConsoleTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 240;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1b1f25';
  ctx.fillRect(0, 0, 160, 240);

  // Top twin rectangular air vents
  for (const vx of [14, 86]) {
    ctx.fillStyle = '#0d1014';
    ctx.fillRect(vx, 14, 60, 42);
    ctx.strokeStyle = '#333a45';
    ctx.lineWidth = 2;
    ctx.strokeRect(vx, 14, 60, 42);
    for (let s = 22; s <= 50; s += 7) {
      ctx.beginPath();
      ctx.moveTo(vx + 4, s);
      ctx.lineTo(vx + 56, s);
      ctx.strokeStyle = '#252b34';
      ctx.stroke();
    }
  }

  // Single-DIN cassette / CD car stereo
  ctx.fillStyle = '#0c0e12';
  ctx.fillRect(14, 74, 132, 42);
  ctx.strokeStyle = '#475569';
  ctx.strokeRect(14, 74, 132, 42);
  ctx.fillStyle = '#134e4a';
  ctx.fillRect(46, 84, 66, 16);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('FM 98.5', 79, 95);
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.arc(28, 95, 7, 0, Math.PI * 2);
  ctx.fill();

  // Classic Gol G2 3 rotary climate control dials
  for (const dx of [36, 80, 124]) {
    ctx.beginPath();
    ctx.arc(dx, 162, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#262b34';
    ctx.fill();
    ctx.strokeStyle = '#525b68';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(dx - 2, 149, 4, 13);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a realistic 3D Volkswagen Gol G2 (1995-2000) 4-door Brazilian street hatchback
 * matching Ficha de Referência Volkswagen Gol G2.png:
 * - Stock factory ride height (zero lowering), proportional 13" steel/hubcap VW wheels
 * - Unpainted matte dark charcoal plastic front & rear bumpers, side rub strips, handles & mirrors
 * - Horizontal 2-slat front grille + VW emblem, rectangular headlights + orange corner indicators
 * - Rounded-square rear taillights, Mercosul KXQ-7284 plates, Gol & VW badges, left exhaust
 * - Complete Gol G2 interior: 4-spoke VW steering wheel, twin-dial dash cluster, vents/radio/3 knobs, 4 cloth seats
 * Coordinate frame: +Z forward, +X driver-left, wheels grounded at y = 0.
 */
export function buildGolG2CarMesh(bodyColorHex = DEFAULT_PLAYER_CAR_COLOR): {
  group: THREE.Group;
  bodyPaintMat: THREE.MeshPhysicalMaterial;
  wheelSteerPivots: THREE.Group[];
  wheelSpinPivots: THREE.Group[];
  steeringWheelPivot: THREE.Group;
  textures: THREE.Texture[];
} {
  const group = new THREE.Group();
  const textures: THREE.Texture[] = [];

  const bodyPaintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColorHex,
    metalness: 0.32,
    roughness: 0.25,
    clearcoat: 0.76,
    clearcoatRoughness: 0.14,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#d6e7ec',
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // Unpainted textured charcoal plastic for Gol G2 bumpers, rub strips, mirrors, handles, grille
  const bumperPlasticMat = new THREE.MeshStandardMaterial({
    color: '#1f2227',
    roughness: 0.84,
    metalness: 0.05,
  });
  const trimBlackMat = new THREE.MeshStandardMaterial({
    color: '#15171c',
    roughness: 0.76,
    metalness: 0.08,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#111317',
    roughness: 0.90,
    metalness: 0.04,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#b7bec6',
    roughness: 0.34,
    metalness: 0.65,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.16,
    metalness: 0.90,
  });
  const headlightLensMat = new THREE.MeshPhysicalMaterial({
    color: '#f4f7fa',
    transparent: true,
    opacity: 0.42,
    roughness: 0.10,
    metalness: 0.10,
    depthWrite: false,
  });
  const reflectorMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    emissive: '#fef9c3',
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.65,
  });
  const amberTurnMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    emissive: '#d97706',
    emissiveIntensity: 0.25,
    roughness: 0.26,
  });
  const tailRedMat = new THREE.MeshStandardMaterial({
    color: '#c81e1e',
    emissive: '#7f1d1d',
    emissiveIntensity: 0.32,
    roughness: 0.25,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: '#1e2228',
    roughness: 0.78,
    metalness: 0.05,
  });
  const dashTrimMat = new THREE.MeshStandardMaterial({
    color: '#2e343e',
    roughness: 0.68,
    metalness: 0.08,
  });
  const carpetMat = new THREE.MeshStandardMaterial({
    color: '#17191d',
    roughness: 0.94,
  });
  const headlinerMat = new THREE.MeshStandardMaterial({
    color: '#d4d4ce',
    roughness: 0.88,
  });

  const fabricTex = createGolSeatFabricTexture();
  if (fabricTex) textures.push(fabricTex);
  const seatCenterMat = fabricTex
    ? new THREE.MeshStandardMaterial({ map: fabricTex, roughness: 0.88, metalness: 0.02 })
    : new THREE.MeshStandardMaterial({ color: '#3b4047', roughness: 0.88 });
  const seatBolsterMat = new THREE.MeshStandardMaterial({
    color: '#24282e',
    roughness: 0.86,
    metalness: 0.03,
  });

  const vwBadgeTex = createVwBadgeTexture('#14171c');
  if (vwBadgeTex) textures.push(vwBadgeTex);
  const vwBadgeMat = vwBadgeTex
    ? new THREE.MeshStandardMaterial({ map: vwBadgeTex, transparent: true, roughness: 0.35 })
    : chromeMat;

  // === GEOMETRY HELPERS FOR GAP-FREE PILLARS, GLASS & CURVED PANELS ===
  const addOrientedBeam = (
    pA: THREE.Vector3,
    pB: THREE.Vector3,
    widthX: number,
    depthY: number,
    mat: THREE.Material,
    castShadow = false,
  ) => {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = dir.length();
    if (len < 1e-4) return;
    dir.divideScalar(len);
    const yLocal = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(1, 0, 0));
    if (yLocal.lengthSq() < 1e-6) {
      yLocal.set(0, 0, 1);
    } else {
      yLocal.normalize();
    }
    const xLocal = new THREE.Vector3().crossVectors(yLocal, dir).normalize();
    const rotMat = new THREE.Matrix4().makeBasis(xLocal, yLocal, dir);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(widthX, depthY, len), mat);
    mesh.position.copy(pA).add(pB).multiplyScalar(0.5);
    mesh.quaternion.setFromRotationMatrix(rotMat);
    mesh.castShadow = castShadow;
    group.add(mesh);
    return mesh;
  };

  const addSurfacePatch = (
    uSegs: number,
    vSegs: number,
    evalPt: (u: number, v: number) => THREE.Vector3,
    mat: THREE.Material,
    castShadow = false,
    flipWinding = false,
  ) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = iu / uSegs;
        const p = evalPt(u, v);
        pos.push(p.x, p.y, p.z);
      }
    }
    const stride = uSegs + 1;
    for (let iv = 0; iv < vSegs; iv++) {
      for (let iu = 0; iu < uSegs; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = (iv + 1) * stride + iu;
        const d = c + 1;
        if (flipWinding) {
          idx.push(a, d, b, a, c, d);
        } else {
          idx.push(a, b, d, a, d, c);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    group.add(mesh);
    return mesh;
  };

  const addSolidQuadPrism = (
    bl: THREE.Vector3,
    br: THREE.Vector3,
    tr: THREE.Vector3,
    tl: THREE.Vector3,
    insetVec: THREE.Vector3,
    mat: THREE.Material,
    castShadow = false,
    flipWinding = false,
  ) => {
    const outer = [bl, br, tr, tl];
    const inner = outer.map((p) => p.clone().add(insetVec));
    const verts = [...outer, ...inner];
    const positions: number[] = [];
    for (const v of verts) positions.push(v.x, v.y, v.z);
    const baseIndices = [
      // outer face
      0, 1, 2, 0, 2, 3,
      // inner face
      4, 6, 5, 4, 7, 6,
      // bottom
      0, 4, 5, 0, 5, 1,
      // top
      3, 2, 6, 3, 6, 7,
      // left edge
      0, 3, 7, 0, 7, 4,
      // right edge
      1, 5, 6, 1, 6, 2,
    ];
    const indices: number[] = [];
    if (flipWinding) {
      for (let i = 0; i < baseIndices.length; i += 3) {
        indices.push(baseIndices[i], baseIndices[i + 2], baseIndices[i + 1]);
      }
    } else {
      indices.push(...baseIndices);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    group.add(mesh);
    return mesh;
  };

  // === 1. FLOORPAN & STOCK-HEIGHT UNDERBODY (generous stock ground clearance) ===
  const floorpan = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 3.44), carpetMat);
  floorpan.position.set(0, 0.23, -0.02);
  group.add(floorpan);

  const centerTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 2.18), carpetMat);
  centerTunnel.position.set(0, 0.30, -0.04);
  group.add(centerTunnel);

  const underTray = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.04, 3.52), trimBlackMat);
  underTray.position.set(0, 0.20, 0);
  group.add(underTray);

  // Dark inner wheel-well liners + inner fender tubs (prevents seeing daylight through wheel wells)
  for (const sx of [1, -1]) {
    for (const wz of [1.26, -1.22]) {
      const liner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.355, 0.355, 0.24, 16, 1, false, 0, Math.PI),
        trimBlackMat,
      );
      liner.position.set(sx * 0.69, 0.295, wz);
      liner.rotation.z = Math.PI / 2;
      group.add(liner);

      const innerWall = new THREE.Mesh(new THREE.CircleGeometry(0.35, 16, 0, Math.PI), trimBlackMat);
      innerWall.position.set(sx * 0.58, 0.295, wz);
      innerWall.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(innerWall);
    }
  }

  // === 2. CONTINUOUS CONTOURED BODY FLANKS WITH INTEGRATED WHEEL ARCHES ===
  const sideProfile = new THREE.Shape();
  // Bottom edge (Z -> -Z -> +Z mapped cleanly via rotateY(-PI/2): shape.x = world Z, shape.y = world Y)
  sideProfile.moveTo(-1.80, 0.35);
  sideProfile.lineTo(-1.59, 0.28);
  sideProfile.absarc(-1.22, 0.295, 0.365, Math.PI, 0, true);
  sideProfile.lineTo(-0.855, 0.235);
  sideProfile.lineTo(0.895, 0.235);
  sideProfile.absarc(1.26, 0.295, 0.365, Math.PI, 0, true);
  sideProfile.lineTo(1.625, 0.295);
  sideProfile.lineTo(1.85, 0.35);
  // Front fender nose + sloped Bolinha shoulder + continuous beltline to tailgate
  sideProfile.lineTo(1.87, 0.715);
  sideProfile.quadraticCurveTo(1.42, 0.825, 0.88, 0.90);
  sideProfile.lineTo(0.62, 0.895);
  sideProfile.lineTo(-0.14, 0.895);
  sideProfile.lineTo(-0.92, 0.90);
  sideProfile.lineTo(-1.77, 0.905);
  sideProfile.lineTo(-1.81, 0.64);
  sideProfile.closePath();

  const bodyFlankGeo = new THREE.ExtrudeGeometry(sideProfile, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 18,
  });
  bodyFlankGeo.rotateY(-Math.PI / 2);

  const doorInnerMat = new THREE.MeshStandardMaterial({ color: '#24272d', roughness: 0.80 });
  for (const sx of [1, -1]) {
    const flank = new THREE.Mesh(bodyFlankGeo, bodyPaintMat);
    // Depth along -X: Left (+1) sits at x=0.805 (spans 0.72..0.805); Right (-1) sits at x=-0.72 (spans -0.805..-0.72)
    flank.position.set(sx > 0 ? 0.805 : -0.72, 0, 0);
    flank.castShadow = true;
    flank.receiveShadow = true;
    group.add(flank);

    // Subtle charcoal lower rocker trim beneath doors
    const sillUnder = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 1.70), bumperPlasticMat);
    sillUnder.position.set(sx * 0.785, 0.23, 0.02);
    group.add(sillUnder);

    // Continuous wide unpainted charcoal rub strip across fender + front/rear doors + rear quarter
    const rubStrip = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.074, 1.98), bumperPlasticMat);
    rubStrip.position.set(sx * 0.818, 0.515, -0.01);
    group.add(rubStrip);

    // Subtle vertical door shut seams (front fender seam, B-pillar door split, rear door shut)
    for (const sz of [0.84, -0.14, -0.92]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.63, 0.010), trimBlackMat);
      seam.position.set(sx * 0.818, 0.57, sz);
      group.add(seam);
    }

    // Interior door panels & armrests
    const doorCard = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 1.66), doorInnerMat);
    doorCard.position.set(sx * 0.71, 0.61, 0.02);
    group.add(doorCard);

    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.048, 1.24), dashMat);
    armrest.position.set(sx * 0.68, 0.68, -0.02);
    group.add(armrest);

    // Unpainted black door handles on front & rear doors (matching reference sheet)
    for (const hz of [0.04, -0.74]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.038, 0.145), bumperPlasticMat);
      handle.position.set(sx * 0.824, 0.80, hz);
      group.add(handle);
    }

    // Matte black VW Gol G2 side mirrors cleanly mounted at A-pillar corner triangle
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(sx * 0.79, 0.93, 0.68);
    const mountTri = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.10), trimBlackMat);
    mirrorGroup.add(mountTri);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.042, 0.055), bumperPlasticMat);
    neck.position.set(sx * 0.04, 0.01, -0.01);
    mirrorGroup.add(neck);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.098, 0.095), bumperPlasticMat);
    housing.position.set(sx * 0.105, 0.02, -0.03);
    housing.rotation.y = sx * 0.16;
    mirrorGroup.add(housing);
    const mirrorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.074, 0.012), chromeMat);
    mirrorGlass.position.set(sx * 0.105, 0.02, -0.079);
    mirrorGlass.rotation.y = sx * 0.16;
    mirrorGroup.add(mirrorGlass);
    group.add(mirrorGroup);
  }

  // === 3. ENGINE BAY, FIREWALL & FLUSH SCULPTED BOLINHA HOOD (+Z) ===
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.42, 0.84), trimBlackMat);
  engineBlock.position.set(0, 0.48, 1.38);
  group.add(engineBlock);

  const firewall = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.56, 0.07), carpetMat);
  firewall.position.set(0, 0.56, 0.91);
  group.add(firewall);

  // Smooth contoured Gol G2 hood flush with top edge of side fenders
  addSurfacePatch(
    10,
    8,
    (u, v) => {
      const xFrac = u * 2 - 1; // -1..1 across hood width
      const wHalf = 0.745 - v * 0.015; // slight front taper matching Bolinha nose
      const x = xFrac * wHalf;
      const zCurve = (1 - xFrac * xFrac) * 0.045 * v; // gentle front grille bow
      const z = 0.88 + v * 1.00 + zCurve;
      // Match fender profile curve cleanly + subtle center dome
      const yBase = 0.90 - v * 0.185 + Math.sin(v * Math.PI) * 0.016;
      const yDome = (1 - xFrac * xFrac) * (0.024 + (1 - v) * 0.008);
      return new THREE.Vector3(x, yBase + yDome, z);
    },
    bodyPaintMat,
    true,
    true,
  );

  // Hood front fascia apron above headlights & grille
  const noseHeader = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.05, 0.06), bodyPaintMat);
  noseHeader.position.set(0, 0.71, 1.885);
  group.add(noseHeader);

  // === 4. UNPAINTED CHARCOAL PLASTIC FRONT BUMPER, 2-SLAT GRILLE, VW EMBLEM & KXQ-7284 PLATE ===
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.28, 0.22), bumperPlasticMat);
  frontBumper.position.set(0, 0.39, 1.89);
  group.add(frontBumper);

  const frontBumperLip = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.065, 0.15), trimBlackMat);
  frontBumperLip.position.set(0, 0.245, 1.90);
  group.add(frontBumperLip);

  for (const sx of [1, -1]) {
    const fCorner = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.27), bumperPlasticMat);
    fCorner.position.set(sx * 0.76, 0.39, 1.79);
    fCorner.rotation.y = -sx * 0.26;
    group.add(fCorner);
  }

  const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.06), trimBlackMat);
  lowerIntake.position.set(0, 0.31, 1.99);
  group.add(lowerIntake);

  // Classic Gol G2 horizontal matte-black 2-slat grille + prominent center VW roundel
  const grilleRecess = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.145, 0.06), trimBlackMat);
  grilleRecess.position.set(0, 0.625, 1.915);
  group.add(grilleRecess);

  for (const gy of [0.59, 0.655]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.022, 0.075), bumperPlasticMat);
    slat.position.set(0, gy, 1.93);
    group.add(slat);
  }

  const frontVwRoundel = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.024, 20), vwBadgeMat);
  frontVwRoundel.rotation.x = Math.PI / 2;
  frontVwRoundel.position.set(0, 0.625, 1.965);
  group.add(frontVwRoundel);

  // Rectangular clear glass headlights + outer amber turn indicators (exact Gol G2 face)
  for (const sx of [1, -1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(sx * 0.57, 0.625, 1.885);
    hlGroup.rotation.y = -sx * 0.15;
    hlGroup.rotation.x = 0.06;

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.095), trimBlackMat);
    hlGroup.add(housing);

    const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.048), reflectorMat);
    reflector.position.set(-sx * 0.035, 0, 0.04);
    hlGroup.add(reflector);

    const cornerSignal = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.125, 0.058), amberTurnMat);
    cornerSignal.position.set(sx * 0.125, 0, 0.034);
    hlGroup.add(cornerSignal);

    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.155, 0.026), headlightLensMat);
    lens.position.set(0, 0, 0.062);
    hlGroup.add(lens);

    group.add(hlGroup);
  }

  // Front & Rear KXQ-7284 Plates
  const plateTex = createLicensePlateTexture();
  if (plateTex) textures.push(plateTex);
  const plateMat = plateTex
    ? new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.44 })
    : new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.44 });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.022), plateMat);
  frontPlate.position.set(0, 0.41, 2.005);
  group.add(frontPlate);

  // === 5. EXACT VERTEX-LOCKED GREENHOUSE: ROOF, A/B/C PILLARS, FLUSH WINDSHIELD & REAR HATCH ===
  // Exact shared structural corners (guarantees ZERO floating beams & ZERO gaps)
  const roofFrontY = 1.44;
  const roofFrontZ = 0.25;
  const roofRearY = 1.435;
  const roofRearZ = -1.26;
  const roofHalfW = 0.635;

  const cowlY = 0.90;
  const cowlZ = 0.88;
  const cowlHalfW = 0.745;

  const hatchBaseY = 0.905;
  const hatchBaseZ = -1.76;
  const hatchBaseHalfW = 0.72;

  // Sculpted gently crowned Gol G2 Roof (outer painted shell + inner light-grey headliner)
  addSurfacePatch(
    10,
    8,
    (u, v) => {
      const xFrac = u * 2 - 1;
      const x = xFrac * roofHalfW;
      const z = roofRearZ + v * (roofFrontZ - roofRearZ) + (1 - xFrac * xFrac) * 0.025 * (v - 0.5);
      const crownY = (1 - xFrac * xFrac) * 0.034 + Math.sin(v * Math.PI) * 0.012;
      const y = roofRearY + v * (roofFrontY - roofRearY) + crownY;
      return new THREE.Vector3(x, y, z);
    },
    bodyPaintMat,
    true,
    true,
  );
  addSurfacePatch(
    8,
    6,
    (u, v) => {
      const xFrac = u * 2 - 1;
      const x = xFrac * (roofHalfW - 0.03);
      const z = roofRearZ + 0.03 + v * (roofFrontZ - roofRearZ - 0.06);
      const crownY = (1 - xFrac * xFrac) * 0.022;
      const y = roofRearY - 0.022 + v * (roofFrontY - roofRearY) + crownY;
      return new THREE.Vector3(x, y, z);
    },
    headlinerMat,
    false,
    false,
  );

  // Flush gently curved front windshield spanning exactly from cowl (z=0.88) to roof front header (z=0.25)
  addSurfacePatch(
    10,
    6,
    (u, v) => {
      const xFrac = u * 2 - 1;
      const x = xFrac * (cowlHalfW - v * (cowlHalfW - roofHalfW));
      const bowZ = (1 - xFrac * xFrac) * 0.032;
      const z = cowlZ + v * (roofFrontZ - cowlZ) + bowZ;
      const y = cowlY + v * (roofFrontY - cowlY) + (1 - xFrac * xFrac) * 0.014 * v;
      return new THREE.Vector3(x, y, z);
    },
    glassMat,
  );

  // Cowl plenum & windshield wipers
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.05, 0.13), trimBlackMat);
  cowl.position.set(0, 0.90, 0.89);
  group.add(cowl);
  for (const wx of [0.22, -0.22]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.016, 0.020), trimBlackMat);
    wiper.position.set(wx, 0.935, 0.86);
    wiper.rotation.y = 0.12;
    wiper.rotation.z = 0.08;
    group.add(wiper);
  }

  // Exact Flush Rear Hatch Window spanning from roof rear header (z=-1.26) down to tailgate (z=-1.76)
  addSurfacePatch(
    10,
    6,
    (u, v) => {
      const xFrac = u * 2 - 1;
      const innerSpan = 0.56 - v * 0.04; // frames cleanly inside C-pillars
      const x = xFrac * innerSpan;
      const bowZ = -(1 - xFrac * xFrac) * 0.025;
      const z = hatchBaseZ + v * (roofRearZ - hatchBaseZ) + bowZ;
      const y = hatchBaseY + 0.04 + v * (roofRearY - hatchBaseY - 0.04);
      return new THREE.Vector3(x, y, z);
    },
    glassMat,
  );

  // Rear wiper parked horizontally across bottom of rear hatch glass
  const rearWiper = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.016, 0.018), trimBlackMat);
  rearWiper.position.set(0.08, 0.98, -1.72);
  rearWiper.rotation.z = 0.06;
  group.add(rearWiper);

  // Left & Right side greenhouse pillars + seamless C-pillars + side glass
  for (const sx of [1, -1]) {
    // 1) A-pillar: exact beam connecting cowl outer corner directly up to roof front header corner!
    addOrientedBeam(
      new THREE.Vector3(sx * (cowlHalfW - 0.025), cowlY - 0.01, cowlZ),
      new THREE.Vector3(sx * (roofHalfW - 0.015), roofFrontY + 0.005, roofFrontZ),
      0.062,
      0.062,
      bodyPaintMat,
      true,
    );

    // 2) Roof cantrail connecting A-pillar top cleanly back to C-pillar top
    addOrientedBeam(
      new THREE.Vector3(sx * (roofHalfW - 0.015), roofFrontY + 0.005, roofFrontZ),
      new THREE.Vector3(sx * (roofHalfW - 0.02), roofRearY + 0.002, roofRearZ),
      0.068,
      0.056,
      bodyPaintMat,
      true,
    );

    // 3) Black B-pillar connecting beltline cleanly up to roof cantrail
    addOrientedBeam(
      new THREE.Vector3(sx * 0.745, 0.89, -0.14),
      new THREE.Vector3(sx * (roofHalfW - 0.01), roofFrontY - 0.005, -0.14),
      0.050,
      0.092,
      trimBlackMat,
    );

    // 4) Black rear-door quarter glass divider bar
    addOrientedBeam(
      new THREE.Vector3(sx * 0.74, 0.89, -0.88),
      new THREE.Vector3(sx * (roofHalfW - 0.012), roofRearY - 0.005, -0.88),
      0.036,
      0.052,
      trimBlackMat,
    );

    // 5) Solid contoured C-pillar connecting rear quarter beltline cleanly up to rear roof edge & hatch stile!
    const cBl = new THREE.Vector3(sx * 0.755, 0.895, -1.30);
    const cBr = new THREE.Vector3(sx * (hatchBaseHalfW + 0.02), hatchBaseY, hatchBaseZ);
    const cTr = new THREE.Vector3(sx * (roofHalfW - 0.015), roofRearY + 0.005, roofRearZ);
    const cTl = new THREE.Vector3(sx * (roofHalfW - 0.012), roofRearY + 0.005, -1.03);
    addSolidQuadPrism(
      cBl,
      cBr,
      cTr,
      cTl,
      new THREE.Vector3(-sx * 0.085, -0.01, 0),
      bodyPaintMat,
      true,
      sx < 0,
    );

    // Subtle upper tailgate header connecting left & right C-pillars cleanly above rear glass
    addOrientedBeam(
      new THREE.Vector3(-roofHalfW + 0.02, roofRearY - 0.005, roofRearZ + 0.02),
      new THREE.Vector3(roofHalfW - 0.02, roofRearY - 0.005, roofRearZ + 0.02),
      0.06,
      0.08,
      bodyPaintMat,
    );

    // Rolled-down front side door glass (subtle edge visible, upper open)
    addSurfacePatch(
      2,
      2,
      (u, v) => {
        const z = 0.64 - u * 0.76;
        const y = 0.89 + v * 0.14;
        const x = sx * (0.745 - v * 0.032);
        return new THREE.Vector3(x, y, z);
      },
      glassMat,
    );

    // Rear door glass (closed flush between B-pillar and quarter divider bar)
    addSurfacePatch(
      2,
      2,
      (u, v) => {
        const z = -0.17 - u * 0.69;
        const y = 0.89 + v * (roofRearY - 0.90);
        const x = sx * (0.742 - v * (0.742 - (roofHalfW - 0.015)));
        return new THREE.Vector3(x, y, z);
      },
      glassMat,
    );

    // Small rear quarter triangle glass (closed flush between divider bar and C-pillar)
    addSurfacePatch(
      2,
      2,
      (u, v) => {
        const zTop = -0.90 - u * 0.14;
        const zBot = -0.90 - u * 0.39;
        const z = zBot + v * (zTop - zBot);
        const y = 0.89 + v * (roofRearY - 0.90);
        const x = sx * (0.742 - v * (0.742 - (roofHalfW - 0.015)));
        return new THREE.Vector3(x, y, z);
      },
      glassMat,
    );
  }

  // === 6. TAILGATE LOWER PANEL, GOL & VW BADGES, CHARCOAL REAR BUMPER & TAILLIGHTS ===
  const tailgateLower = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.42, 0.16), bodyPaintMat);
  tailgateLower.position.set(0, 0.705, -1.75);
  tailgateLower.rotation.x = -0.06;
  tailgateLower.castShadow = true;
  group.add(tailgateLower);

  const tailgateTopLip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.11), bodyPaintMat);
  tailgateTopLip.position.set(0, 0.90, -1.75);
  group.add(tailgateTopLip);

  const rearVwRoundel = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.02, 20), vwBadgeMat);
  rearVwRoundel.rotation.x = Math.PI / 2;
  rearVwRoundel.position.set(0, 0.80, -1.835);
  group.add(rearVwRoundel);

  const golWordTex = createGolWordmarkTexture();
  if (golWordTex) textures.push(golWordTex);
  if (golWordTex) {
    const golBadgeMat = new THREE.MeshBasicMaterial({ map: golWordTex });
    const golBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), golBadgeMat);
    golBadge.position.set(0.38, 0.68, -1.836);
    golBadge.rotation.y = Math.PI;
    group.add(golBadge);
  }

  // Classic Gol G2 unpainted dark charcoal plastic rear bumper + recessed KXQ-7284 plate + left exhaust
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.29, 0.22), bumperPlasticMat);
  rearBumper.position.set(0, 0.37, -1.83);
  group.add(rearBumper);

  for (const sx of [1, -1]) {
    const rCorner = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.29, 0.26), bumperPlasticMat);
    rCorner.position.set(sx * 0.76, 0.37, -1.73);
    rCorner.rotation.y = sx * 0.24;
    group.add(rCorner);
  }

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.022), plateMat);
  rearPlate.position.set(0, 0.415, -1.945);
  rearPlate.rotation.y = Math.PI;
  group.add(rearPlate);

  // Single left exhaust tailpipe matching reference rear-quarter & rear shots
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.032, 0.14, 12), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.46, 0.21, -1.93);
  group.add(exhaust);

  // Characteristic Gol G2 rounded-square taillights (red top/bottom + amber turn band)
  for (const sx of [1, -1]) {
    const tlGroup = new THREE.Group();
    tlGroup.position.set(sx * 0.62, 0.735, -1.815);
    tlGroup.rotation.y = sx * 0.16;

    const tlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.08), tailRedMat);
    tlGroup.add(tlHousing);

    const tlAmber = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.062, 0.025), amberTurnMat);
    tlAmber.position.set(0, 0.03, -0.038);
    tlGroup.add(tlAmber);

    const tlReverse = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.058, 0.025), reflectorMat);
    tlReverse.position.set(-sx * 0.04, -0.04, -0.038);
    tlGroup.add(tlReverse);

    group.add(tlGroup);
  }

  // === 6. DETAILED GOL G2 INTERIOR: ROUNDED DASH, TWIN DIALS, CONSOLE, 4-SPOKE VW WHEEL, 4 SEATS ===
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.42), dashMat);
  dashUpper.position.set(0, 0.84, 0.72);
  group.add(dashUpper);

  // Rounded Gol G2 instrument binnacle hood over twin dials
  const binnacleHood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.22), dashMat);
  binnacleHood.position.set(0.35, 0.94, 0.60);
  group.add(binnacleHood);

  const gaugeTex = createGaugeClusterTexture();
  if (gaugeTex) textures.push(gaugeTex);
  const gaugeMat = gaugeTex
    ? new THREE.MeshBasicMaterial({ map: gaugeTex })
    : new THREE.MeshBasicMaterial({ color: '#1e293b' });
  const gaugeFace = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.12), gaugeMat);
  gaugeFace.position.set(0.35, 0.92, 0.515);
  gaugeFace.rotation.y = Math.PI;
  group.add(gaugeFace);

  // Center console panel (air vents + single-DIN radio + 3 climate dials)
  const centerConsoleTex = createGolCenterConsoleTexture();
  if (centerConsoleTex) textures.push(centerConsoleTex);
  const centerStackBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.20), dashTrimMat);
  centerStackBody.position.set(0, 0.69, 0.54);
  centerStackBody.rotation.x = -0.18;
  group.add(centerStackBody);

  if (centerConsoleTex) {
    const cFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.21, 0.32),
      new THREE.MeshBasicMaterial({ map: centerConsoleTex }),
    );
    cFace.position.set(0, 0.69, 0.435);
    cFace.rotation.x = 0.18;
    cFace.rotation.y = Math.PI;
    group.add(cFace);
  }

  // Passenger dashboard upper shelf / glovebox contour
  const glovebox = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.05), dashTrimMat);
  glovebox.position.set(-0.42, 0.75, 0.50);
  group.add(glovebox);

  // Floor center console + manual 5-speed shifter
  const consoleArm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, 0.98), dashMat);
  consoleArm.position.set(0, 0.35, 0.12);
  group.add(consoleArm);

  const shifterBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.056, 0.12, 10), rubberMat);
  shifterBoot.position.set(0, 0.46, 0.30);
  group.add(shifterBoot);

  const shifterStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.09, 8), trimBlackMat);
  shifterStem.position.set(0, 0.54, 0.30);
  group.add(shifterStem);

  const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), bumperPlasticMat);
  shifterKnob.position.set(0, 0.59, 0.30);
  group.add(shifterKnob);

  // Interior Rearview Mirror
  const rvStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.08, 8), trimBlackMat);
  rvStem.position.set(0, 1.37, 0.30);
  group.add(rvStem);
  const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.052, 0.028), trimBlackMat);
  rvMirror.position.set(0, 1.33, 0.29);
  group.add(rvMirror);

  // 4-Spoke VW Gol G2 Steering Wheel (Driver Front-Left x = +0.35)
  const steeringColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.046, 0.26, 12), dashMat);
  steeringColumn.position.set(0.35, 0.84, 0.55);
  steeringColumn.rotation.x = Math.PI / 2 - 0.34;
  group.add(steeringColumn);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0.35, 0.88, 0.42);
  steeringWheelPivot.rotation.x = -0.34;
  const swRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 10, 24), dashMat);
  steeringWheelPivot.add(swRim);
  const swHub = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.095, 0.038), dashMat);
  steeringWheelPivot.add(swHub);
  const swVwLogo = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 16), vwBadgeMat);
  swVwLogo.rotation.x = Math.PI / 2;
  swVwLogo.position.set(0, 0, -0.022);
  steeringWheelPivot.add(swVwLogo);
  // 4 angled spokes matching VW Gol G2 steering wheel photo
  for (const ang of [Math.PI * 0.86, Math.PI * 0.14, -Math.PI * 0.24, -Math.PI * 0.76]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.016), dashMat);
    spoke.position.set(Math.cos(ang) * 0.085, Math.sin(ang) * 0.085, -0.005);
    spoke.rotation.z = ang;
    steeringWheelPivot.add(spoke);
  }
  group.add(steeringWheelPivot);

  // 4 Patterned Charcoal Fabric Seats + Headrests (exact match to interior reference photos)
  const buildGolSeat = (seatSpec: CarSeatSpec, isRear: boolean) => {
    const sg = new THREE.Group();
    sg.position.set(seatSpec.localX, seatSpec.seatY - 0.14, seatSpec.localZ);

    const cushionCore = new THREE.Mesh(
      new THREE.BoxGeometry(isRear ? 0.50 : 0.36, 0.12, 0.44),
      seatCenterMat,
    );
    cushionCore.position.set(0, 0.08, 0.04);
    sg.add(cushionCore);

    if (!isRear) {
      for (const bx of [-0.18, 0.18]) {
        const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.44), seatBolsterMat);
        bolster.position.set(bx, 0.10, 0.04);
        sg.add(bolster);
      }
    }

    const backrestGroup = new THREE.Group();
    backrestGroup.position.set(0, 0.14, -0.16);
    backrestGroup.rotation.x = -0.18;

    const backCore = new THREE.Mesh(
      new THREE.BoxGeometry(isRear ? 0.48 : 0.34, isRear ? 0.50 : 0.54, 0.10),
      seatCenterMat,
    );
    backCore.position.set(0, 0.26, 0);
    backrestGroup.add(backCore);

    for (const bx of [isRear ? -0.24 : -0.175, isRear ? 0.24 : 0.175]) {
      const bSide = new THREE.Mesh(new THREE.BoxGeometry(0.075, isRear ? 0.48 : 0.52, 0.11), seatBolsterMat);
      bSide.position.set(bx, 0.26, 0.012);
      backrestGroup.add(bSide);
    }

    for (const px of [-0.062, 0.062]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.11, 8), trimBlackMat);
      post.position.set(px, isRear ? 0.52 : 0.56, 0);
      backrestGroup.add(post);
    }
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.09), seatBolsterMat);
    headrest.position.set(0, isRear ? 0.60 : 0.64, 0.01);
    backrestGroup.add(headrest);

    sg.add(backrestGroup);
    group.add(sg);
  };

  for (let i = 0; i < CAR_SEATS.length; i++) {
    buildGolSeat(CAR_SEATS[i], i >= 2);
  }

  // Rear center bench bridge & parcel shelf
  const rearBenchBridge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.50, 0.44), seatBolsterMat);
  rearBenchBridge.position.set(0, 0.52, -0.68);
  group.add(rearBenchBridge);

  const parcelShelf = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.04, 0.44), carpetMat);
  parcelShelf.position.set(0, 0.85, -1.30);
  group.add(parcelShelf);

  // === 7. STOCK 13" VW GOL G2 WHEELS: TALL RUBBER TIRES + SILVER HUBCAPS WITH VW LOGO ===
  const hubcapTex = createVwHubcapTexture();
  if (hubcapTex) textures.push(hubcapTex);
  const hubcapMat = hubcapTex
    ? new THREE.MeshStandardMaterial({ map: hubcapTex, roughness: 0.34, metalness: 0.55 })
    : alloyMat;

  const wheelSteerPivots: THREE.Group[] = [];
  const wheelSpinPivots: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, boolean]> = [
    [0.74, 1.26, true],   // Front-Left
    [-0.74, 1.26, true],  // Front-Right
    [0.74, -1.22, false], // Rear-Left
    [-0.74, -1.22, false], // Rear-Right
  ];

  // Stock tire outer radius = 0.295m, wheel hubcap radius = 0.185m (tall realistic 13"/14" sidewall!)
  const tireGeo = new THREE.CylinderGeometry(0.295, 0.295, 0.185, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const steelDrumGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.16, 16);
  steelDrumGeo.rotateZ(Math.PI / 2);
  const hubcapDiscGeo = new THREE.CircleGeometry(0.182, 22);

  for (const [wx, wz] of wheelCoords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, 0.295, wz);

    const sx = wx > 0 ? 1 : -1;
    const spinPivot = new THREE.Group();

    const tire = new THREE.Mesh(tireGeo, rubberMat);
    spinPivot.add(tire);

    const steelDrum = new THREE.Mesh(steelDrumGeo, trimBlackMat);
    spinPivot.add(steelDrum);

    const hubcapOuter = new THREE.Mesh(hubcapDiscGeo, hubcapMat);
    hubcapOuter.position.set(sx * 0.095, 0, 0);
    hubcapOuter.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    spinPivot.add(hubcapOuter);

    steerPivot.add(spinPivot);
    group.add(steerPivot);
    wheelSteerPivots.push(steerPivot);
    wheelSpinPivots.push(spinPivot);
  }

  return {
    group,
    bodyPaintMat,
    wheelSteerPivots,
    wheelSpinPivots,
    steeringWheelPivot,
    textures,
  };
}

// Backward-compatible alias for any callers/tests referencing the previous name
export const buildAstraCarMesh = buildGolG2CarMesh;

export class PlayerCarVisual {
  public readonly group: THREE.Group;
  private readonly bodyPaintMat: THREE.MeshPhysicalMaterial;
  private readonly wheelSteerPivots: THREE.Group[];
  private readonly wheelSpinPivots: THREE.Group[];
  private readonly steeringWheelPivot: THREE.Group;
  private readonly textures: THREE.Texture[];
  private bodyColorHex: string = DEFAULT_PLAYER_CAR_COLOR;

  constructor(initialColorHex = DEFAULT_PLAYER_CAR_COLOR) {
    this.bodyColorHex = initialColorHex;
    const built = buildGolG2CarMesh(initialColorHex);
    this.group = built.group;
    this.bodyPaintMat = built.bodyPaintMat;
    this.wheelSteerPivots = built.wheelSteerPivots;
    this.wheelSpinPivots = built.wheelSpinPivots;
    this.steeringWheelPivot = built.steeringWheelPivot;
    this.textures = built.textures;
    this.group.name = 'player-drivable-car';
  }

  public setBodyColor(colorHex: string): void {
    this.bodyColorHex = colorHex;
    this.bodyPaintMat.color.set(colorHex);
  }

  public getBodyColor(): string {
    return this.bodyColorHex;
  }

  public sync(car: PlayerCarState, _hideShell = false): void {
    // Keep the detailed Gol G2 interior + clear windows visible in BOTH 1st-person and 3rd-person!
    this.group.visible = true;
    this.group.position.set(car.x, car.y, car.z);
    // Mesh model uses +Z as forward, whereas player yaw=0 faces -Z -> rotate by yaw + Math.PI
    this.group.rotation.y = car.yaw + Math.PI;
    for (let i = 0; i < 2 && i < this.wheelSteerPivots.length; i++) {
      this.wheelSteerPivots[i].rotation.y = car.steerAngle;
    }
    for (let i = 0; i < this.wheelSpinPivots.length; i++) {
      this.wheelSpinPivots[i].rotation.x = car.wheelSpin;
    }
    this.steeringWheelPivot.rotation.z = -car.steerAngle * 1.85;
  }

  public dispose(): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.geometry) geos.add(m.geometry);
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mats.add(mat));
        } else if (m.material) {
          mats.add(m.material);
        }
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((mat) => mat.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}

