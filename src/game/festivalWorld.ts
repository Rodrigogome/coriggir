import * as THREE from 'three';
import {
  applyFoliageWindShader,
  naturalizeFabricColor,
} from './materialShaders';
import {
  BAMBOO_SHOP_ANCHOR,
  FESTIVAL_PARKING_BOUNDS,
  FESTIVAL_Z_END,
  FESTIVAL_Z_START,
  MATA_Z_END,
  MATA_Z_START,
  PLANTATION_PLOTS,
  scenicRoadCenterX,
} from './worldExpansionLayout';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface SpectatorArmSlot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  phase: number;
}

export interface FestivalTentLayoutSpec {
  id: string;
  x: number;
  z: number;
  color: string;
  rot: number;
  hasKioskSign?: boolean;
}

const FESTIVAL_TENT_Z_BASE = FESTIVAL_Z_START + 115;

/**
 * Organized Festival vendor tents & food stalls, all placed off dirt roads & clear of Barraca de Bambu.
 */
export const FESTIVAL_TENT_LAYOUTS: FestivalTentLayoutSpec[] = [
  { id: 'tent-w-1', x: -46, z: FESTIVAL_TENT_Z_BASE + 15, color: '#2563eb', rot: 0.2, hasKioskSign: true },
  { id: 'tent-w-2', x: -46.5, z: FESTIVAL_TENT_Z_BASE + 65, color: '#f8fafc', rot: 0.08 },
  { id: 'tent-w-3', x: -46, z: FESTIVAL_TENT_Z_BASE + 120, color: '#dc2626', rot: 0.14, hasKioskSign: true },
  { id: 'tent-w-4', x: -46.5, z: FESTIVAL_TENT_Z_BASE + 185, color: '#eab308', rot: -0.05 },
  { id: 'tent-w-5', x: -45, z: FESTIVAL_TENT_Z_BASE + 255, color: '#0ea5e9', rot: 0.1, hasKioskSign: true },
  { id: 'tent-e-1', x: 46.5, z: FESTIVAL_TENT_Z_BASE + 25, color: '#f8fafc', rot: -0.15 },
  { id: 'tent-e-2', x: 46.5, z: FESTIVAL_TENT_Z_BASE + 85, color: '#16a34a', rot: -0.08, hasKioskSign: true },
  { id: 'tent-e-3', x: 46.5, z: FESTIVAL_TENT_Z_BASE + 165, color: '#2563eb', rot: -0.18 },
  { id: 'tent-e-4', x: 46, z: FESTIVAL_TENT_Z_BASE + 240, color: '#ef4444', rot: -0.12, hasKioskSign: true },
  // Southern Alameda stalls lined south of Alameda das Barracas (facing -Z, clear of road & Barraca de Bambu)
  { id: 'tent-s-1', x: -32, z: 3110.0, color: '#f97316', rot: Math.PI, hasKioskSign: true },
  { id: 'tent-s-2', x: -16, z: 3110.0, color: '#16a34a', rot: Math.PI },
  { id: 'tent-s-3', x: 13, z: 3110.0, color: '#eab308', rot: Math.PI, hasKioskSign: true },
];

/**
 * Builds the Vale das Plantações 3D crop plots (Estrada chapter 2),
 * the open-sky Kite Festival grounds (explicit Estacionamento parking lot,
 * parked cars, festive stalls/barracas, pennant banners, spectators — with ZERO
 * automatic bots/kites so the player can place bots manually via F10 Editor),
 * and dense irregular Mata undergrowth (bushes, fern tufts, fallen logs, stray lines).
 */
export interface FestivalWorldUpdateOptions {
  playerX?: number;
  maxDistM?: number;
  detailScale?: number;
}

export class FestivalWorldManager {
  public readonly root = new THREE.Group();
  private readonly spectators: SpectatorArmSlot[] = [];
  private spectatorRightArmInst: THREE.InstancedMesh | null = null;
  private readonly _armDummy = new THREE.Object3D();
  private readonly plantationsGroup = new THREE.Group();
  private readonly festivalGroup = new THREE.Group();
  private readonly mataPropsGroup = new THREE.Group();
  private readonly scalableVegetation: Array<{ mesh: THREE.InstancedMesh; maxCount: number }> = [];
  private lastDetailScale = 1;

  constructor(
    terrainHeightAt: (x: number, z: number) => number,
    options?: { includePlantations?: boolean },
  ) {
    this.root.name = 'estrada-festival-mata-world';
    this.plantationsGroup.name = 'estrada-plantations-props';
    this.festivalGroup.name = 'festival-grounds-props';
    this.mataPropsGroup.name = 'mata-undergrowth-and-lines';
    this.root.add(this.plantationsGroup, this.festivalGroup, this.mataPropsGroup);

    const rand = seededRandom(20261209);
    if (options?.includePlantations !== false) {
      this.buildRoadPlantations(terrainHeightAt, rand);
    }
    this.buildFestivalParkingAndCars(terrainHeightAt, rand);
    this.buildFestivalTentsAndStalls(terrainHeightAt);
    this.buildFestivalCrowd(terrainHeightAt, rand);
    this.buildMataUndergrowthAndCrossedLines(terrainHeightAt, rand);
  }

  private buildRoadPlantations(
    terrainHeightAt: (x: number, z: number) => number,
    rand: () => number,
  ): void {
    if (PLANTATION_PLOTS.length === 0) return;

    const soilMatrices: THREE.Matrix4[] = [];
    const cornMatrices: THREE.Matrix4[] = [];
    const hortaMatrices: THREE.Matrix4[] = [];
    const bananaTrunkMatrices: THREE.Matrix4[] = [];
    const bananaCrownMatrices: THREE.Matrix4[] = [];

    const dummy = new THREE.Object3D();

    for (const plot of PLANTATION_PLOTS) {
      const xStart = plot.centerX - plot.width * 0.5 + 2.2;
      const xEnd = plot.centerX + plot.width * 0.5 - 2.2;
      const zStart = plot.centerZ - plot.length * 0.5 + 2.5;
      const zEnd = plot.centerZ + plot.length * 0.5 - 2.5;

      for (let x = xStart; x <= xEnd; x += plot.rowSpacing) {
        // Segment tilled soil furrow ridge along terrain contours, strictly clear of highway corridor
        const segStep = 5.0;
        for (let z = zStart; z <= zEnd; z += segStep) {
          const segLen = Math.min(segStep, zEnd - z + 0.4);
          const sz = z + segLen * 0.5 - 0.2;
          if (Math.abs(x - scenicRoadCenterX(sz)) < 12.5) continue;
          const midY = terrainHeightAt(x, sz);
          dummy.position.set(x, midY + 0.04, sz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(0.85, 0.2, Math.max(1.0, segLen));
          dummy.updateMatrix();
          soilMatrices.push(dummy.matrix.clone());
        }

        if (plot.crop === 'milho') {
          for (let z = zStart; z <= zEnd; z += 1.65) {
            const jx = x + (rand() - 0.5) * 0.22;
            const jz = z + (rand() - 0.5) * 0.22;
            if (Math.abs(jx - scenicRoadCenterX(jz)) < 12.5) continue;
            const py = terrainHeightAt(jx, jz);
            const h = 1.45 + rand() * 0.75;
            dummy.position.set(jx, py + h * 0.5 - 0.04, jz);
            dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
            dummy.scale.set(0.28 + rand() * 0.08, h, 0.28 + rand() * 0.08);
            dummy.updateMatrix();
            cornMatrices.push(dummy.matrix.clone());
          }
        } else if (plot.crop === 'horta') {
          for (let z = zStart; z <= zEnd; z += 1.45) {
            const jx = x + (rand() - 0.5) * 0.18;
            const jz = z + (rand() - 0.5) * 0.18;
            if (Math.abs(jx - scenicRoadCenterX(jz)) < 12.5) continue;
            const py = terrainHeightAt(jx, jz);
            const s = 0.42 + rand() * 0.22;
            dummy.position.set(jx, py + s * 0.4, jz);
            dummy.rotation.set(0, rand() * Math.PI * 2, 0);
            dummy.scale.set(s * 1.15, s * 0.78, s * 1.15);
            dummy.updateMatrix();
            hortaMatrices.push(dummy.matrix.clone());
          }
        } else {
          // Bananal / Citrus grove spaced cleanly in wide orchard rows
          for (let z = zStart; z <= zEnd; z += 4.6) {
            const jx = x + (rand() - 0.5) * 0.45;
            const jz = z + (rand() - 0.5) * 0.45;
            if (Math.abs(jx - scenicRoadCenterX(jz)) < 12.5) continue;
            const py = terrainHeightAt(jx, jz);
            const th = 2.0 + rand() * 0.85;
            dummy.position.set(jx, py + th * 0.5 - 0.08, jz);
            dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
            dummy.scale.set(0.26, th, 0.26);
            dummy.updateMatrix();
            bananaTrunkMatrices.push(dummy.matrix.clone());

            dummy.position.set(jx, py + th + 0.27, jz);
            dummy.rotation.set(0, rand() * Math.PI * 2, 0);
            const cs = 1.15 + rand() * 0.45;
            dummy.scale.set(cs * 1.35, cs * 0.72, cs * 1.35);
            dummy.updateMatrix();
            bananaCrownMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }

    const shuffleMatrices = (arr: THREE.Matrix4[]) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
    };
    shuffleMatrices(cornMatrices);
    shuffleMatrices(hortaMatrices);

    const pushInstanced = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      matrices: THREE.Matrix4[],
      tintBaseH: number,
      tintS: number,
      tintL: number,
      scalable = false,
    ) => {
      if (matrices.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
      inst.castShadow = false;
      inst.receiveShadow = false;
      const col = new THREE.Color();
      for (let i = 0; i < matrices.length; i++) {
        inst.setMatrixAt(i, matrices[i]);
        col.setHSL(
          tintBaseH + (rand() - 0.5) * 0.04,
          tintS * 0.78,
          tintL + (rand() - 0.5) * 0.06,
        );
        inst.setColorAt(i, col);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      this.plantationsGroup.add(inst);
      if (scalable) {
        this.scalableVegetation.push({ mesh: inst, maxCount: matrices.length });
      }
    };

    pushInstanced(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.96, envMapIntensity: 0.25 }),
      soilMatrices,
      0.07,
      0.44,
      0.27,
      false,
    );
    pushInstanced(
      new THREE.CylinderGeometry(0.18, 0.34, 1, 5),
      applyFoliageWindShader(
        new THREE.MeshStandardMaterial({ color: '#567827', roughness: 0.88, flatShading: true, envMapIntensity: 0.28 }),
        { mode: 'vertical', pivotY: -0.5, invHeight: 1.0, swayAmp: 0.18, flutterAmp: 0.032, cacheKey: 'fest-corn-wind-v1' },
      ),
      cornMatrices,
      0.25,
      0.56,
      0.34,
      true,
    );
    pushInstanced(
      new THREE.DodecahedronGeometry(0.65, 0),
      applyFoliageWindShader(
        new THREE.MeshStandardMaterial({ color: '#4c8e3c', roughness: 0.90, flatShading: true, envMapIntensity: 0.28 }),
        { mode: 'vertical', pivotY: -0.65, invHeight: 0.77, swayAmp: 0.06, flutterAmp: 0.024, cacheKey: 'fest-horta-wind-v1' },
      ),
      hortaMatrices,
      0.30,
      0.52,
      0.34,
      true,
    );
    pushInstanced(
      new THREE.CylinderGeometry(0.42, 0.62, 1, 6),
      new THREE.MeshStandardMaterial({ color: '#6c8b36', roughness: 0.90, envMapIntensity: 0.28 }),
      bananaTrunkMatrices,
      0.22,
      0.40,
      0.30,
      false,
    );
    pushInstanced(
      new THREE.DodecahedronGeometry(0.85, 0),
      applyFoliageWindShader(
        new THREE.MeshStandardMaterial({ color: '#3b823c', roughness: 0.86, flatShading: true, envMapIntensity: 0.30 }),
        { mode: 'vertical', pivotY: -0.85, invHeight: 0.59, swayAmp: 0.14, flutterAmp: 0.034, cacheKey: 'fest-banana-wind-v1' },
      ),
      bananaCrownMatrices,
      0.28,
      0.54,
      0.32,
      false,
    );
  }

  private buildFestivalParkingAndCars(
    terrainHeightAt: (x: number, z: number) => number,
    rand: () => number,
  ): void {
    // Timber wheel-stops & entrance posts delineating Estacionamento do Festival
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.88 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.65 });
    const pMinZ = FESTIVAL_PARKING_BOUNDS.minZ;
    const pMaxZ = FESTIVAL_PARKING_BOUNDS.maxZ;

    for (const side of [-1, 1] as const) {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(52, 0.28, 0.32), woodMat);
      const sx = side * 42;
      const sz = pMinZ + 12;
      stop.position.set(sx, terrainHeightAt(sx, sz) + 0.14, sz);
      this.festivalGroup.add(stop);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.35, 8), postMat);
      post.position.set(side * 12.5, terrainHeightAt(side * 12.5, pMinZ + 4) + 0.65, pMinZ + 4);
      this.festivalGroup.add(post);
    }

    const colors = ['#f8fafc', '#94a3b8', '#dc2626', '#1e293b', '#2563eb', '#d97706', '#059669'];
    const carCoords: Array<{ x: number; z: number; yaw: number }> = [];

    // 1) Organized parking rows inside Estacionamento do Festival (north arrival)
    for (let i = 0; i < 6; i++) {
      carCoords.push({
        x: -20 - i * 8.2,
        z: pMinZ + 18 + (rand() - 0.5) * 1.4,
        yaw: Math.PI + (rand() - 0.5) * 0.08,
      });
      carCoords.push({
        x: 20 + i * 8.2,
        z: pMinZ + 18 + (rand() - 0.5) * 1.4,
        yaw: Math.PI + (rand() - 0.5) * 0.08,
      });
      if (i < 5) {
        carCoords.push({
          x: -22 - i * 8.8,
          z: pMaxZ - 14 + (rand() - 0.5) * 1.4,
          yaw: (rand() - 0.5) * 0.08,
        });
        carCoords.push({
          x: 22 + i * 8.8,
          z: pMaxZ - 14 + (rand() - 0.5) * 1.4,
          yaw: (rand() - 0.5) * 0.08,
        });
      }
    }

    // 2) Overflow parked cars framing East & West dirt roads (matching festival.jpg & festival2.jpg)
    for (let i = 0; i < 8; i++) {
      carCoords.push({
        x: -64 + (rand() - 0.5) * 3.0,
        z: FESTIVAL_Z_START + 125 + i * 28 + rand() * 4,
        yaw: 0.08 + (rand() - 0.5) * 0.2,
      });
      carCoords.push({
        x: 65 + (rand() - 0.5) * 3.0,
        z: FESTIVAL_Z_START + 135 + i * 28 + rand() * 4,
        yaw: Math.PI - 0.1 + (rand() - 0.5) * 0.2,
      });
    }

    if (carCoords.length === 0) return;

    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.26, 8);
    rimGeo.rotateZ(Math.PI / 2);

    const paintMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0.25 });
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

    const carCount = carCoords.length;
    const paintInst = new THREE.InstancedMesh(unitBoxGeo, paintMat, carCount * 2); // chassis + cabin
    const bumperInst = new THREE.InstancedMesh(unitBoxGeo, bumperMat, carCount * 2);
    const glassInst = new THREE.InstancedMesh(unitBoxGeo, cabinGlassMat, carCount);
    const headInst = new THREE.InstancedMesh(unitBoxGeo, headMat, carCount * 2);
    const tailInst = new THREE.InstancedMesh(unitBoxGeo, tailMat, carCount * 2);
    const tireInst = new THREE.InstancedMesh(wheelGeo, tireMat, carCount * 4);
    const rimInst = new THREE.InstancedMesh(rimGeo, rimMat, carCount * 4);

    const rootObj = new THREE.Object3D();
    const partObj = new THREE.Object3D();
    const worldMat = new THREE.Matrix4();
    const carColor = new THREE.Color();

    let paintIdx = 0;
    let bumperIdx = 0;
    let glassIdx = 0;
    let lightIdx = 0;
    let wheelIdx = 0;

    for (let idx = 0; idx < carCount; idx++) {
      const c = carCoords[idx];
      const variant = idx % 4 === 0 ? 'van' : idx % 2 === 0 ? 'sedan' : 'hatch';
      const bodyLen = variant === 'sedan' ? 4.25 : variant === 'van' ? 4.4 : 3.85;
      const bodyW = variant === 'van' ? 1.88 : 1.78;
      const lowerH = variant === 'van' ? 0.85 : 0.66;
      const cabinLen = variant === 'van' ? 2.95 : variant === 'sedan' ? 2.1 : 2.25;
      const cabinH = variant === 'van' ? 0.72 : 0.58;
      const cabinZ = variant === 'van' ? -0.15 : -0.22;

      rootObj.position.set(c.x, terrainHeightAt(c.x, c.z), c.z);
      rootObj.rotation.set(0, c.yaw, 0);
      rootObj.scale.set(1, 1, 1);
      rootObj.updateMatrix();
      carColor.set(colors[idx % colors.length]);

      const stamp = (
        inst: THREE.InstancedMesh,
        slot: number,
        lx: number,
        ly: number,
        lz: number,
        sx: number,
        sy: number,
        sz: number,
      ) => {
        partObj.position.set(lx, ly, lz);
        partObj.scale.set(sx, sy, sz);
        partObj.updateMatrix();
        worldMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
        inst.setMatrixAt(slot, worldMat);
      };

      // Chassis & Cabin
      stamp(paintInst, paintIdx, 0, 0.28 + lowerH * 0.5, 0, bodyW, lowerH, bodyLen);
      paintInst.setColorAt(paintIdx++, carColor);
      stamp(paintInst, paintIdx, 0, 0.28 + lowerH + cabinH * 0.5 - 0.02, cabinZ, bodyW - 0.22, cabinH, cabinLen);
      paintInst.setColorAt(paintIdx++, carColor);

      // Front & Rear bumpers
      stamp(bumperInst, bumperIdx++, 0, 0.34, bodyLen * 0.5 + 0.04, bodyW + 0.04, 0.22, 0.22);
      stamp(bumperInst, bumperIdx++, 0, 0.34, -bodyLen * 0.5 - 0.04, bodyW + 0.04, 0.22, 0.22);

      // Cabin Glass
      stamp(glassInst, glassIdx++, 0, 0.28 + lowerH + cabinH * 0.45, cabinZ, bodyW - 0.18, cabinH * 0.68, cabinLen + 0.03);

      // Headlights & Taillights
      for (const sx of [-0.6, 0.6]) {
        stamp(headInst, lightIdx, sx, 0.64, bodyLen * 0.5 + 0.01, 0.32, 0.16, 0.06);
        stamp(tailInst, lightIdx, sx, 0.66, -bodyLen * 0.5 - 0.01, 0.34, 0.16, 0.06);
        lightIdx++;
      }

      // 4 Wheels + Rims
      const axleZ = bodyLen * 0.32;
      for (const [wx, wz] of [
        [-bodyW * 0.48, axleZ],
        [bodyW * 0.48, axleZ],
        [-bodyW * 0.48, -axleZ],
        [bodyW * 0.48, -axleZ],
      ] as const) {
        stamp(tireInst, wheelIdx, wx, 0.33, wz, 1, 1, 1);
        stamp(rimInst, wheelIdx, wx, 0.33, wz, 1, 1, 1);
        wheelIdx++;
      }
    }

    for (const inst of [paintInst, bumperInst, glassInst, headInst, tailInst, tireInst, rimInst]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      this.festivalGroup.add(inst);
    }
  }

  private buildFestivalTentsAndStalls(terrainHeightAt: (x: number, z: number) => number): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.5 });
    const tableMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    const coolerMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5 });

    const tentLegGeo = new THREE.CylinderGeometry(0.045, 0.045, 2.5, 6);
    const canopyGeo = new THREE.ConeGeometry(2.85, 0.95, 4);
    const tableGeo = new THREE.BoxGeometry(2.3, 0.78, 0.92);
    const coolerGeo = new THREE.BoxGeometry(0.62, 0.46, 0.42);
    const canopyMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const getCanopyMat = (color: string): THREE.MeshStandardMaterial => {
      let mat = canopyMatCache.get(color);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({
          color: naturalizeFabricColor(color),
          roughness: 0.78,
          envMapIntensity: 0.36,
          side: THREE.DoubleSide,
        });
        canopyMatCache.set(color, mat);
      }
      return mat;
    };

    for (const t of FESTIVAL_TENT_LAYOUTS) {
      const g = new THREE.Group();
      g.position.set(t.x, terrainHeightAt(t.x, t.z), t.z);
      g.rotation.y = t.rot;

      for (const [px, pz] of [
        [-1.8, -1.8],
        [1.8, -1.8],
        [-1.8, 1.8],
        [1.8, 1.8],
      ]) {
        const leg = new THREE.Mesh(tentLegGeo, poleMat);
        leg.position.set(px, 1.25, pz);
        g.add(leg);
      }

      const canopy = new THREE.Mesh(canopyGeo, getCanopyMat(t.color));
      canopy.rotation.y = Math.PI / 4;
      canopy.position.y = 2.85;
      g.add(canopy);

      const table = new THREE.Mesh(tableGeo, tableMat);
      table.position.set(0, 0.39, 0);
      g.add(table);

      if (t.hasKioskSign) {
        const cooler = new THREE.Mesh(coolerGeo, coolerMat);
        cooler.position.set(1.25, 0.23, 0.4);
        g.add(cooler);
      }

      this.festivalGroup.add(g);
    }

    // Colorful pennant banner lines across festival entrance & southern Barraca plaza
    const bannerSpan = [
      { ax: -38, az: FESTIVAL_Z_START + 102, bx: 38, bz: FESTIVAL_Z_START + 102 },
      { ax: -38, az: BAMBOO_SHOP_ANCHOR.z - 28, bx: 24, bz: BAMBOO_SHOP_ANCHOR.z - 22 },
    ];
    const flagColors = ['#d14b4b', '#d9b53b', '#3b9b5e', '#4697c9', '#d67432', '#955ac9'];
    const postGeo = new THREE.CylinderGeometry(0.07, 0.08, 4.6, 8);
    const wireMat = new THREE.LineBasicMaterial({ color: '#1e293b' });
    const triGeo = new THREE.ConeGeometry(0.24, 0.45, 3);
    triGeo.rotateX(Math.PI);
    const flagMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.78,
        envMapIntensity: 0.34,
        side: THREE.DoubleSide,
      }),
      { mode: 'pendant', pivotY: 0.23, invHeight: 2.2, swayAmp: 0.18, flutterAmp: 0.045, cacheKey: 'fest-flag-wind-v1' },
    );
    const steps = 26;
    const maxFlags = bannerSpan.length * (steps - 1);
    const flagInst = new THREE.InstancedMesh(triGeo, flagMat, maxFlags);
    const flagDummy = new THREE.Object3D();
    const flagColor = new THREE.Color();
    let flagIdx = 0;

    for (const sp of bannerSpan) {
      const ya = terrainHeightAt(sp.ax, sp.az) + 4.4;
      const yb = terrainHeightAt(sp.bx, sp.bz) + 4.4;

      const pA = new THREE.Mesh(postGeo, poleMat);
      pA.position.set(sp.ax, ya - 2.3, sp.az);
      const pB = new THREE.Mesh(postGeo, poleMat);
      pB.position.set(sp.bx, yb - 2.3, sp.bz);
      this.festivalGroup.add(pA, pB);

      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const px = sp.ax + (sp.bx - sp.ax) * u;
        const pz = sp.az + (sp.bz - sp.az) * u;
        const sag = Math.sin(u * Math.PI) * 1.1;
        const py = ya + (yb - ya) * u - sag;
        pts.push(new THREE.Vector3(px, py, pz));

        if (i > 0 && i < steps) {
          flagDummy.position.set(px, py - 0.22, pz);
          flagDummy.rotation.set(0, 0, 0);
          flagDummy.scale.set(1, 1, 1);
          flagDummy.updateMatrix();
          flagInst.setMatrixAt(flagIdx, flagDummy.matrix);
          flagColor.set(flagColors[i % flagColors.length]);
          flagInst.setColorAt(flagIdx, flagColor);
          flagIdx += 1;
        }
      }
      const wire = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        wireMat,
      );
      this.festivalGroup.add(wire);
    }
    flagInst.count = flagIdx;
    flagInst.instanceMatrix.needsUpdate = true;
    if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
    flagInst.computeBoundingSphere();
    this.festivalGroup.add(flagInst);
  }

  private buildFestivalCrowd(
    terrainHeightAt: (x: number, z: number) => number,
    rand: () => number,
  ): void {
    const shirts = ['#ef4444', '#f8fafc', '#2563eb', '#eab308', '#16a34a', '#111827', '#f97316', '#ec4899'];
    const shorts = ['#1e293b', '#334155', '#0f172a', '#475569'];
    const skins = ['#c68b59', '#8d5524', '#e0ac69', '#a5694f'];

    const legGeo = new THREE.BoxGeometry(0.32, 0.78, 0.22);
    const torsoGeo = new THREE.BoxGeometry(0.38, 0.62, 0.24);
    const headGeo = new THREE.SphereGeometry(0.14, 8, 6);
    const armGeo = new THREE.BoxGeometry(0.11, 0.52, 0.11);

    const baseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    const skinInstMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });

    const crowdPlacements: Array<{ x: number; y: number; z: number; rotY: number; idx: number }> = [];
    for (let i = 0; i < 42; i++) {
      // Cluster spectators near perimeter tents & parking while leaving middle arena open for user F10 bots
      const side = i % 2 === 0 ? -1 : 1;
      const px = side * (22 + rand() * 32);
      const pz = FESTIVAL_Z_START + 100 + rand() * 290;
      if (Math.hypot(px - BAMBOO_SHOP_ANCHOR.x, pz - BAMBOO_SHOP_ANCHOR.z) < 8) continue;
      crowdPlacements.push({
        x: px,
        y: terrainHeightAt(px, pz),
        z: pz,
        rotY: rand() * Math.PI * 2,
        idx: i,
      });
    }
    const count = crowdPlacements.length;
    if (count === 0) return;

    const legsInst = new THREE.InstancedMesh(legGeo, baseMat, count);
    const torsoInst = new THREE.InstancedMesh(torsoGeo, baseMat, count);
    const headInst = new THREE.InstancedMesh(headGeo, skinInstMat, count);
    const armInst = new THREE.InstancedMesh(armGeo, skinInstMat, count);

    const rootObj = new THREE.Object3D();
    const partObj = new THREE.Object3D();
    const worldMat = new THREE.Matrix4();
    const cWork = new THREE.Color();

    for (let k = 0; k < count; k++) {
      const p = crowdPlacements[k];
      rootObj.position.set(p.x, p.y, p.z);
      rootObj.rotation.set(0, p.rotY, 0);
      rootObj.updateMatrix();

      partObj.rotation.set(0, 0, 0);
      partObj.position.set(0, 0.39, 0);
      partObj.updateMatrix();
      worldMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
      legsInst.setMatrixAt(k, worldMat);
      cWork.set(shorts[p.idx % shorts.length]);
      legsInst.setColorAt(k, cWork);

      partObj.position.set(0, 1.08, 0);
      partObj.updateMatrix();
      worldMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
      torsoInst.setMatrixAt(k, worldMat);
      cWork.set(shirts[p.idx % shirts.length]);
      torsoInst.setColorAt(k, cWork);

      partObj.position.set(0, 1.54, 0);
      partObj.updateMatrix();
      worldMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
      headInst.setMatrixAt(k, worldMat);
      cWork.set(skins[p.idx % skins.length]);
      headInst.setColorAt(k, cWork);

      partObj.position.set(0.24, 1.24, 0.14);
      partObj.rotation.set(-0.95, 0, 0);
      partObj.updateMatrix();
      worldMat.multiplyMatrices(rootObj.matrix, partObj.matrix);
      armInst.setMatrixAt(k, worldMat);
      armInst.setColorAt(k, cWork);

      const cosY = Math.cos(p.rotY);
      const sinY = Math.sin(p.rotY);
      this.spectators.push({
        x: p.x + 0.24 * cosY + 0.14 * sinY,
        y: p.y + 1.24,
        z: p.z - 0.24 * sinY + 0.14 * cosY,
        rotY: p.rotY,
        phase: rand() * Math.PI * 2,
      });
    }

    for (const inst of [legsInst, torsoInst, headInst, armInst]) {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      this.festivalGroup.add(inst);
    }
    this.spectatorRightArmInst = armInst;
  }

  private buildMataUndergrowthAndCrossedLines(
    terrainHeightAt: (x: number, z: number) => number,
    rand: () => number,
  ): void {
    // 1. Dense undergrowth bushes across the Mata floor (slope-filtered & rooted)
    const bushCount = 1400;
    const bushGeo = new THREE.DodecahedronGeometry(0.85, 0);
    const bushMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({
        color: '#345e2e',
        roughness: 0.93,
        flatShading: true,
        envMapIntensity: 0.28,
      }),
      { mode: 'vertical', pivotY: -0.85, invHeight: 0.59, swayAmp: 0.09, flutterAmp: 0.028, cacheKey: 'mata-bush-wind-v1' },
    );
    const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    let placedBushes = 0;
    for (let i = 0; i < bushCount * 2 && placedBushes < bushCount; i++) {
      const bx = (rand() - 0.5) * 430;
      const bz = MATA_Z_START + 10 + rand() * (MATA_Z_END - MATA_Z_START - 35);
      const trailX = Math.sin((bz - MATA_Z_START) * 0.017) * 30.0;
      if (Math.abs(bx - trailX) < 3.9) continue;
      const by = terrainHeightAt(bx, bz);
      const slope = Math.max(
        Math.abs(terrainHeightAt(bx + 1.5, bz) - by),
        Math.abs(terrainHeightAt(bx - 1.5, bz) - by),
        Math.abs(terrainHeightAt(bx, bz + 1.5) - by),
        Math.abs(terrainHeightAt(bx, bz - 1.5) - by),
      );
      if (slope > 1.85) continue;
      const s = 0.72 + rand() * 1.45;
      const minBushY = Math.min(
        by,
        terrainHeightAt(bx + 0.75 * s, bz),
        terrainHeightAt(bx - 0.75 * s, bz),
        terrainHeightAt(bx, bz + 0.75 * s),
        terrainHeightAt(bx, bz - 0.75 * s),
      );
      dummy.position.set(bx, minBushY + 0.12 * s, bz);
      dummy.scale.set(s * 1.32, s * 0.84, s * 1.22);
      dummy.rotation.y = rand() * Math.PI * 2;
      dummy.updateMatrix();
      bushInst.setMatrixAt(placedBushes, dummy.matrix);

      color.setHSL(0.27 + (rand() - 0.5) * 0.07, 0.38, 0.21 + rand() * 0.13);
      bushInst.setColorAt(placedBushes, color);
      placedBushes += 1;
    }
    bushInst.count = placedBushes;
    bushInst.castShadow = false;
    bushInst.receiveShadow = false;
    bushInst.instanceMatrix.needsUpdate = true;
    if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
    bushInst.computeBoundingSphere();
    this.mataPropsGroup.add(bushInst);
    this.scalableVegetation.push({ mesh: bushInst, maxCount: placedBushes });

    // 2. Woodland fern/undergrowth crossed-frond rosettes (deeply rooted, zero inverted flat discs) & mossy logs
    const fernCount = 700;
    const fernVerts: number[] = [];
    const frondAngles = [0, Math.PI * 0.33, Math.PI * 0.67, Math.PI, Math.PI * 1.33, Math.PI * 1.67];
    for (let f = 0; f < frondAngles.length; f++) {
      const a = frondAngles[f];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = -sa;
      const pz = ca;
      const rTip = 0.78 + (f % 2) * 0.18;
      const hTip = 0.52 + (f % 2) * 0.16;
      const wHalf = 0.16;
      // Two triangles forming an upward-arching tapered frond blade anchored at y = -0.18
      fernVerts.push(
        px * -wHalf * 0.45, -0.18, pz * -wHalf * 0.45,
        px * wHalf * 0.45, -0.18, pz * wHalf * 0.45,
        ca * (rTip * 0.52) + px * wHalf, hTip * 0.72, sa * (rTip * 0.52) + pz * wHalf,

        px * -wHalf * 0.45, -0.18, pz * -wHalf * 0.45,
        ca * (rTip * 0.52) + px * wHalf, hTip * 0.72, sa * (rTip * 0.52) + pz * wHalf,
        ca * (rTip * 0.52) - px * wHalf, hTip * 0.72, sa * (rTip * 0.52) - pz * wHalf,

        ca * (rTip * 0.52) - px * wHalf, hTip * 0.72, sa * (rTip * 0.52) - pz * wHalf,
        ca * (rTip * 0.52) + px * wHalf, hTip * 0.72, sa * (rTip * 0.52) + pz * wHalf,
        ca * rTip, hTip * 0.88, sa * rTip,
      );
    }
    const fernGeo = new THREE.BufferGeometry();
    fernGeo.setAttribute('position', new THREE.Float32BufferAttribute(fernVerts, 3));
    fernGeo.computeVertexNormals();
    const fernMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({
        color: '#467d2a',
        roughness: 0.90,
        side: THREE.DoubleSide,
        flatShading: true,
        envMapIntensity: 0.28,
      }),
      { mode: 'radial', invHeight: 1.05, swayAmp: 0.11, flutterAmp: 0.032, cacheKey: 'mata-fern-wind-v1' },
    );
    const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
    let placedFerns = 0;
    for (let i = 0; i < fernCount * 2 && placedFerns < fernCount; i++) {
      const fx = (rand() - 0.5) * 390;
      const fz = MATA_Z_START + 12 + rand() * (MATA_Z_END - MATA_Z_START - 40);
      const trailX = Math.sin((fz - MATA_Z_START) * 0.017) * 30.0;
      if (Math.abs(fx - trailX) < 3.6) continue;
      const fy = terrainHeightAt(fx, fz);
      const slope = Math.max(
        Math.abs(terrainHeightAt(fx + 1.2, fz) - fy),
        Math.abs(terrainHeightAt(fx - 1.2, fz) - fy),
        Math.abs(terrainHeightAt(fx, fz + 1.2) - fy),
        Math.abs(terrainHeightAt(fx, fz - 1.2) - fy),
      );
      if (slope > 1.45) continue;
      const minFernY = Math.min(
        fy,
        terrainHeightAt(fx + 0.65, fz),
        terrainHeightAt(fx - 0.65, fz),
        terrainHeightAt(fx, fz + 0.65),
        terrainHeightAt(fx, fz - 0.65),
      );
      const s = 0.75 + rand() * 0.85;
      dummy.position.set(fx, minFernY + 0.04, fz);
      dummy.scale.set(s * 1.15, s, s * 1.15);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.updateMatrix();
      fernInst.setMatrixAt(placedFerns, dummy.matrix);
      color.setHSL(0.26 + (rand() - 0.5) * 0.05, 0.52, 0.25 + rand() * 0.12);
      fernInst.setColorAt(placedFerns, color);
      placedFerns += 1;
    }
    fernInst.count = placedFerns;
    fernInst.castShadow = false;
    fernInst.receiveShadow = false;
    fernInst.instanceMatrix.needsUpdate = true;
    if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
    fernInst.computeBoundingSphere();
    this.mataPropsGroup.add(fernInst);
    this.scalableVegetation.push({ mesh: fernInst, maxCount: placedFerns });

    const logCount = 56;
    const logGeo = new THREE.CylinderGeometry(0.24, 0.3, 4.4, 7);
    logGeo.rotateZ(Math.PI / 2);
    const logMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.95 });
    const logInst = new THREE.InstancedMesh(logGeo, logMat, logCount);
    let placedLogs = 0;
    for (let i = 0; i < logCount * 2 && placedLogs < logCount; i++) {
      const lx = (rand() - 0.5) * 320;
      const lz = MATA_Z_START + 25 + rand() * (MATA_Z_END - MATA_Z_START - 60);
      const trailX = Math.sin((lz - MATA_Z_START) * 0.017) * 30.0;
      if (Math.abs(lx - trailX) < 5.0) continue;
      const ly = terrainHeightAt(lx, lz);
      dummy.position.set(lx, ly + 0.12, lz);
      dummy.rotation.set((rand() - 0.5) * 0.16, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
      dummy.scale.set(0.8 + rand() * 0.65, 1, 0.8 + rand() * 0.65);
      dummy.updateMatrix();
      logInst.setMatrixAt(placedLogs, dummy.matrix);
      placedLogs += 1;
    }
    logInst.count = placedLogs;
    logInst.instanceMatrix.needsUpdate = true;
    logInst.computeBoundingSphere();
    this.mataPropsGroup.add(logInst);
  }

  public update(
    elapsedSec: number,
    playerZ: number,
    options?: FestivalWorldUpdateOptions,
  ): void {
    const playerX = options?.playerX ?? 0;
    const distM = Math.min(760, Math.max(320, options?.maxDistM ?? 680));
    const detailScale = Math.max(0.28, Math.min(1, options?.detailScale ?? 1));

    if (Math.abs(detailScale - this.lastDetailScale) > 0.01) {
      this.lastDetailScale = detailScale;
      for (let i = 0; i < this.scalableVegetation.length; i++) {
        const entry = this.scalableVegetation[i];
        entry.mesh.count = Math.max(1, Math.round(entry.maxCount * detailScale));
      }
    }

    const inWesternCorridor = playerX < 580;
    const showPlantations =
      inWesternCorridor && playerZ >= 1040 - distM && playerZ <= 1680 + distM;
    const showFestival =
      inWesternCorridor &&
      playerZ >= FESTIVAL_Z_START - distM &&
      playerZ <= FESTIVAL_Z_END + distM;
    const showMata = inWesternCorridor && playerZ >= MATA_Z_START - distM;

    this.plantationsGroup.visible = showPlantations;
    this.festivalGroup.visible = showFestival;
    this.mataPropsGroup.visible = showMata;

    if (!showFestival || !this.spectatorRightArmInst) return;

    const armDummy = this._armDummy;
    armDummy.rotation.order = 'YXZ';
    for (let i = 0; i < this.spectators.length; i++) {
      const sp = this.spectators[i];
      armDummy.position.set(sp.x, sp.y, sp.z);
      armDummy.rotation.set(-0.95 + Math.sin(elapsedSec * 2.4 + sp.phase) * 0.25, sp.rotY, 0);
      armDummy.updateMatrix();
      this.spectatorRightArmInst.setMatrixAt(i, armDummy.matrix);
    }
    this.spectatorRightArmInst.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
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
    mats.forEach((m) => m.dispose());
  }
}
