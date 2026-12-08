import * as THREE from 'three';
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
  private readonly _carStateScratch = {
    routeIndex: 0,
    waypointIndex: 0,
    segmentT: 0,
    speedMps: 0,
    x: 0,
    z: 0,
    yaw: 0,
  };

  constructor(surfaceHeightAt: (x: number, z: number) => number) {
    this.surfaceHeightAt = surfaceHeightAt;
    this.root.name = 'bairro-traffic-cars';
    this.spawnInitialCars();
  }

  private spawnInitialCars(): void {
    // 14 autonomous vehicles distributed evenly across the 4 street loops
    const allocations: Array<{ routeIndex: number; count: number }> = [
      { routeIndex: 0, count: 5 },
      { routeIndex: 1, count: 5 },
      { routeIndex: 2, count: 2 },
      { routeIndex: 3, count: 2 },
    ];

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

        const { group, wheels } = buildCompositeCarMesh(bodyColor, variant);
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
    // Skip heavy updates when player is very far away at Festival/Mata
    const nearBairro = playerZ < 850;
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
    return this.cars.map((c) => ({ x: c.x, z: c.z, yaw: c.yaw }));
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
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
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
 * Pure simulation step for the player's drivable car.
 * Respects world bounds, house/tree/pole/wall colliders, and rolling terrain elevation.
 */
export function stepPlayerCarPhysics(
  car: PlayerCarState,
  input: CarDrivingInput,
  dt: number,
  surfaceHeightAt: (x: number, z: number, hintY?: number) => number,
  boxColliders: BoxCollider[],
  cylinderColliders: CylinderCollider[],
): void {
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));

  if (input.brake) {
    if (Math.abs(car.speed) <= PLAYER_CAR_CONSTANTS.brakeDecelMps2 * clampedDt) {
      car.speed = 0;
    } else {
      car.speed -= Math.sign(car.speed) * PLAYER_CAR_CONSTANTS.brakeDecelMps2 * clampedDt;
    }
  } else if (Math.abs(input.throttle) > 0.05) {
    car.speed += input.throttle * PLAYER_CAR_CONSTANTS.accelMps2 * clampedDt;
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
    WORLD_BOUNDS.minX + 3,
    Math.min(WORLD_BOUNDS.maxX - 3, car.x + fwdX * car.speed * clampedDt),
  );
  const nextZ = Math.max(
    WORLD_BOUNDS.minZ + 3,
    Math.min(WORLD_BOUNDS.maxZ - 3, car.z + fwdZ * car.speed * clampedDt),
  );

  const resolved = resolveHorizontalCollisions(
    nextX,
    nextZ,
    car.y,
    boxColliders,
    cylinderColliders,
    PLAYER_CAR_CONSTANTS.collisionRadius,
    1.55,
  );

  const bumpDist = Math.hypot(resolved.x - nextX, resolved.z - nextZ);
  if (bumpDist > 0.14) {
    // Damp speed cleanly on wall/obstacle scrape
    car.speed *= 0.65;
  }

  let finalX = resolved.x;
  let finalZ = resolved.z;

  // Prevent vehicles from entering the tall sugarcane plantation (cars must stick to roads & carreadores)
  const carRadius = PLAYER_CAR_CONSTANTS.collisionRadius;
  const midX = (car.x + finalX) * 0.5;
  const midZ = (car.z + finalZ) * 0.5;
  if (
    isPointBlockedForVehicleByCane(finalX, finalZ, carRadius) ||
    isPointBlockedForVehicleByCane(midX, midZ, carRadius)
  ) {
    if (!isPointBlockedForVehicleByCane(finalX, car.z, carRadius)) {
      finalZ = car.z;
      car.speed *= 0.72;
    } else if (!isPointBlockedForVehicleByCane(car.x, finalZ, carRadius)) {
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
  car.wheelSpin += car.speed * clampedDt * 2.8;
}

export class PlayerCarVisual {
  public readonly group: THREE.Group;
  private readonly wheels: THREE.Mesh[];

  constructor() {
    // Bright sporty Brazilian hatchback (yellow-gold with dark trim) easy to spot near Largo/Bairro
    const built = buildCompositeCarMesh('#eab308', 'hatch');
    this.group = built.group;
    this.wheels = built.wheels;
    this.group.name = 'player-drivable-car';
  }

  public sync(car: PlayerCarState, isDriving: boolean): void {
    // Hide exterior car shell while camera is seated inside 1st-person cockpit
    this.group.visible = !isDriving;
    if (!this.group.visible) return;
    this.group.position.set(car.x, car.y, car.z);
    // Mesh model uses +Z as forward, whereas player yaw=0 faces -Z -> rotate by yaw + Math.PI
    this.group.rotation.y = car.yaw + Math.PI;
    for (let i = 0; i < this.wheels.length; i++) {
      this.wheels[i].rotation.x = car.wheelSpin;
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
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
