import * as THREE from 'three';
import type { SharedBuilderResources } from './builders';
import {
  buildCatalogCarretilhaDisplayItem,
  buildCatalogKiteDisplayItem,
  buildCatalogLineDisplayItem,
  buildShopExpositionPlan,
  resolveShopDisplayCatalog,
  type ShopDisplayCatalogSource,
} from './shopExposition';
import {
  naturalizeArchitecturalColor,
  naturalizeFabricColor,
} from './materialShaders';
import type { BoxCollider, PlayerState, WorldPropSpec } from './types';

export const KITE_SHOP_BOUNDS = {
  minX: -26.5,
  maxX: -17.0,
  minZ: 63.0,
  maxZ: 73.0,
  baseY: 2.0,
  floorY: 2.16,
  ceilingY: 6.1,
  doorMinZ: 66.1,
  doorMaxZ: 69.9,
};

export const KITE_SHOP_COUNTER = {
  minX: -24.0,
  maxX: -22.7,
  minZ: 65.4,
  maxZ: 70.6,
  height: 1.06,
};

export function isInsideBairroShop(x: number, z: number, y?: number): boolean {
  return (
    x >= KITE_SHOP_BOUNDS.minX &&
    x <= KITE_SHOP_BOUNDS.maxX &&
    z >= KITE_SHOP_BOUNDS.minZ &&
    z <= KITE_SHOP_BOUNDS.maxZ &&
    (y === undefined || Math.abs(y - KITE_SHOP_BOUNDS.floorY) < 3.5)
  );
}

export function isInsideKiteShop(x: number, z: number, y?: number): boolean {
  return isInsideBairroShop(x, z, y);
}

export function isNearShopCounter(
  player: Pick<PlayerState, 'x' | 'z'> & { y?: number },
): boolean {
  // Check Bairro shop counter
  if (
    player.x >= KITE_SHOP_BOUNDS.minX - 0.5 &&
    player.x <= KITE_SHOP_BOUNDS.maxX + 1.0 &&
    player.z >= KITE_SHOP_BOUNDS.minZ &&
    player.z <= KITE_SHOP_BOUNDS.maxZ &&
    (player.y === undefined || Math.abs(player.y - KITE_SHOP_BOUNDS.floorY) < 2.8)
  ) {
    const cx = Math.max(KITE_SHOP_COUNTER.minX, Math.min(player.x, KITE_SHOP_COUNTER.maxX));
    const cz = Math.max(KITE_SHOP_COUNTER.minZ, Math.min(player.z, KITE_SHOP_COUNTER.maxZ));
    if (Math.hypot(player.x - cx, player.z - cz) <= 3.4) {
      return true;
    }
  }

  return false;
}

export function findNearestKiteStall(
  player: Pick<PlayerState, 'x' | 'z'> & { y?: number },
  props: readonly WorldPropSpec[],
  groundHeightAt?: (x: number, z: number) => number,
): WorldPropSpec | null {
  let best: WorldPropSpec | null = null;
  let bestDist = Infinity;

  for (const pr of props) {
    if (pr.kind !== 'kite_stall') continue;
    const scale = Math.max(0.25, Number.isFinite(pr.scale) ? pr.scale : 1);
    const stallY = pr.baseY ?? (groundHeightAt ? groundHeightAt(pr.x, pr.z) : player.y ?? 0);
    if (
      player.y !== undefined &&
      Math.abs(player.y - stallY) > Math.max(2.8, 3.0 * scale)
    ) {
      continue;
    }

    const dx = player.x - pr.x;
    const dz = player.z - pr.z;
    const cos = Math.cos(pr.rotationY);
    const sin = Math.sin(pr.rotationY);
    // Inverse of world transform: wx = pr.x + (lx * cos + lz * sin) * scale, wz = pr.z + (-lx * sin + lz * cos) * scale
    const lx = (dx * cos - dz * sin) / scale;
    const lz = (dx * sin + dz * cos) / scale;

    const clampedX = Math.max(-2.1, Math.min(2.1, lx));
    const clampedZ = Math.max(-1.15, Math.min(1.25, lz));
    const dist = Math.hypot((lx - clampedX) * scale, (lz - clampedZ) * scale);
    const maxInteractDist = Math.max(2.75, 2.5 * Math.min(2.0, scale));
    if (dist <= maxInteractDist && dist < bestDist) {
      bestDist = dist;
      best = pr;
    }
  }

  return best;
}

export function isNearKiteStall(
  player: Pick<PlayerState, 'x' | 'z'> & { y?: number },
  props: readonly WorldPropSpec[],
  groundHeightAt?: (x: number, z: number) => number,
): boolean {
  return findNearestKiteStall(player, props, groundHeightAt) !== null;
}

function buildSingleShopColliders(
  prefix: string,
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    floorY: number;
    ceilingY: number;
    doorMinZ: number;
    doorMaxZ: number;
    baseY?: number;
  },
  counter: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    height: number;
  },
): BoxCollider[] {
  const { minX, maxX, minZ, maxZ, doorMinZ, doorMaxZ } = bounds;
  const baseY = bounds.baseY ?? 0;
  const wallT = 0.34;
  const wallH = bounds.ceilingY - baseY + 0.1;

  return [
    {
      id: `${prefix}shop-wall-back`,
      minX: minX - 0.1,
      maxX: minX + wallT,
      minZ,
      maxZ,
      minY: baseY,
      maxY: baseY + wallH,
    },
    {
      id: `${prefix}shop-wall-north`,
      minX,
      maxX,
      minZ: minZ - 0.1,
      maxZ: minZ + wallT,
      minY: baseY,
      maxY: baseY + wallH,
    },
    {
      id: `${prefix}shop-wall-south`,
      minX,
      maxX,
      minZ: maxZ - wallT,
      maxZ: maxZ + 0.1,
      minY: baseY,
      maxY: baseY + wallH,
    },
    {
      id: `${prefix}shop-wall-front-n`,
      minX: maxX - wallT,
      maxX: maxX + 0.1,
      minZ,
      maxZ: doorMinZ,
      minY: baseY,
      maxY: baseY + wallH,
    },
    {
      id: `${prefix}shop-wall-front-s`,
      minX: maxX - wallT,
      maxX: maxX + 0.1,
      minZ: doorMaxZ,
      maxZ,
      minY: baseY,
      maxY: baseY + wallH,
    },
    {
      id: `${prefix}shop-counter`,
      minX: counter.minX,
      maxX: counter.maxX,
      minZ: counter.minZ,
      maxZ: counter.maxZ,
      minY: baseY,
      maxY: bounds.floorY + counter.height + 0.3,
    },
    {
      id: `${prefix}shop-shelf-north`,
      minX: minX + 1.4,
      maxX: maxX - 0.9,
      minZ: minZ + wallT,
      maxZ: minZ + wallT + 0.56,
      minY: baseY,
      maxY: baseY + 2.6,
    },
    {
      id: `${prefix}shop-shelf-south`,
      minX: minX + 1.4,
      maxX: maxX - 0.9,
      minZ: maxZ - wallT - 0.56,
      maxZ: maxZ - wallT,
      minY: baseY,
      maxY: baseY + 2.6,
    },
    {
      id: `${prefix}shop-shelf-back`,
      minX: minX + wallT,
      maxX: minX + wallT + 0.56,
      minZ: minZ + 1.5,
      maxZ: maxZ - 1.5,
      minY: baseY,
      maxY: baseY + 2.8,
    },
  ];
}

export function getShopColliders(): BoxCollider[] {
  return buildSingleShopColliders('', KITE_SHOP_BOUNDS, KITE_SHOP_COUNTER);
}

function createCheckeredTileTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const tile = 64;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const even = ((x / tile) + (y / tile)) % 2 === 0;
      ctx.fillStyle = even ? '#e7dec8' : '#c97b53';
      ctx.fillRect(x, y, tile, tile);
      ctx.strokeStyle = 'rgba(60, 45, 35, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, tile, tile);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function spreadPositions(center: number, span: number, count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [center];
  const out: number[] = [];
  const start = center - span * 0.5;
  const step = span / (count - 1);
  for (let i = 0; i < count; i++) {
    out.push(start + i * step);
  }
  return out;
}

function buildShopVendorNpc(
  opts: {
    shirtColor: number;
    pantsColor: number;
    skinColor: number;
    capColor: number;
    hasCap: boolean;
    hasApron?: boolean;
  },
  disposables: Array<{ dispose: () => void }>,
): { group: THREE.Group; headGroup: THREE.Group } {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinColor, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: naturalizeFabricColor(opts.shirtColor, 0.72),
    roughness: 0.85,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: naturalizeFabricColor(opts.pantsColor, 0.72),
    roughness: 0.88,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: naturalizeFabricColor(opts.capColor, 0.72),
    roughness: 0.80,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });
  disposables.push(skinMat, shirtMat, pantsMat, capMat, eyeMat);

  // Legs
  const legGeo = new THREE.CylinderGeometry(0.08, 0.068, 0.78, 8);
  const torsoGeo = new THREE.BoxGeometry(0.42, 0.56, 0.24);
  const armGeo = new THREE.CylinderGeometry(0.052, 0.045, 0.48, 8);
  const headGeo = new THREE.SphereGeometry(0.145, 12, 10);
  const eyeGeo = new THREE.SphereGeometry(0.018, 6, 6);
  disposables.push(legGeo, torsoGeo, armGeo, headGeo, eyeGeo);

  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.set(s * 0.11, 0.39, 0);
    group.add(leg);
  }

  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.position.set(0, 1.05, 0);
  group.add(torso);

  if (opts.hasApron) {
    const apronGeo = new THREE.BoxGeometry(0.36, 0.54, 0.04);
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(0, 0.92, -0.13);
    group.add(apron);
    disposables.push(apronGeo, apronMat);
  }

  // Arms resting toward the counter (-Z in local space when rotated +PI/2 toward +X)
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, skinMat);
    arm.position.set(s * 0.26, 1.05, -0.14);
    arm.rotation.x = 0.65;
    group.add(arm);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.44, 0);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.04;
  headGroup.add(head);

  // Eyes facing customer (-Z local)
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(s * 0.052, 0.06, -0.13);
    headGroup.add(eye);
  }

  if (opts.hasCap) {
    const crownGeo = new THREE.SphereGeometry(0.152, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const brimGeo = new THREE.BoxGeometry(0.22, 0.025, 0.16);
    const crown = new THREE.Mesh(crownGeo, capMat);
    crown.position.y = 0.06;
    const brim = new THREE.Mesh(brimGeo, capMat);
    brim.position.set(0, 0.09, -0.13);
    headGroup.add(crown, brim);
    disposables.push(crownGeo, brimGeo);
  } else {
    const hairGeo = new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.position.y = 0.055;
    headGroup.add(hair);
    disposables.push(hairGeo, hairMat);
  }

  group.add(headGroup);
  return { group, headGroup };
}

export interface KiteShopBuildResult {
  group: THREE.Group;
  vendorHeads: THREE.Object3D[];
  dispose: () => void;
}

/**
 * Builds the full walkable 3D "Loja de Pipas do Seu Zé" replacing the solid house-w3-shop box.
 */
export function buildKiteShopBuilding(
  res: SharedBuilderResources,
  castShadows: boolean,
  catalogSource?: ShopDisplayCatalogSource,
): KiteShopBuildResult {
  const group = new THREE.Group();
  group.name = 'kite_shop_seu_ze';
  const disposables: Array<{ dispose: () => void }> = [];

  const { minX, maxX, minZ, maxZ, baseY, floorY, ceilingY, doorMinZ, doorMaxZ } =
    KITE_SHOP_BOUNDS;
  const wX = maxX - minX; // 9.5m
  const dZ = maxZ - minZ; // 10.0m
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const wallT = 0.34;
  const wallH = ceilingY - baseY;

  // Materials
  const maxAniso = res.textures.asphaltMap.anisotropy || 4;
  const floorTex = createCheckeredTileTexture(maxAniso);
  if (floorTex) disposables.push(floorTex);

  const floorMat = new THREE.MeshStandardMaterial({
    color: floorTex ? 0xffffff : 0xe5dcc8,
    map: floorTex,
    normalMap: res.textures.concreteNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.68,
    roughnessMap: res.textures.concreteRoughness,
    metalness: 0.04,
  });
  const extWallMat = new THREE.MeshStandardMaterial({
    color: naturalizeArchitecturalColor('#4f9fd8', 14, 0.56),
    map: res.textures.plasterMap,
    normalMap: res.textures.plasterNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.90,
    roughnessMap: res.textures.plasterRoughness,
  });
  const intWallMat = new THREE.MeshStandardMaterial({
    color: 0xeae3d4,
    map: res.textures.plasterMap,
    normalMap: res.textures.plasterNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.92,
    roughnessMap: res.textures.plasterRoughness,
  });
  const counterWoodMat = new THREE.MeshStandardMaterial({
    color: 0xc29b72,
    map: res.textures.woodMap,
    normalMap: res.textures.woodNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.76,
  });
  const counterTopMat = new THREE.MeshStandardMaterial({
    color: naturalizeArchitecturalColor('#facc15', 7, 0.68),
    roughness: 0.56,
    metalness: 0.06,
  });
  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0x9b724b,
    map: res.textures.woodMap,
    normalMap: res.textures.woodNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.82,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    color: 0x3b4552,
    normalMap: res.textures.metalDoorNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.52,
    roughnessMap: res.textures.metalDoorRoughness,
    metalness: 0.58,
  });
  disposables.push(
    floorMat,
    extWallMat,
    intWallMat,
    counterWoodMat,
    counterTopMat,
    shelfMat,
    shutterMat,
  );

  // 1. Floor Slab + Sidewalk Entry Ramp Apron
  const floor = new THREE.Mesh(res.unitBoxGeo, floorMat);
  floor.scale.set(wX, 0.28, dZ);
  floor.position.set(cx, floorY - 0.14, cz);
  floor.receiveShadow = true;
  group.add(floor);

  const ramp = new THREE.Mesh(res.unitBoxGeo, res.concreteMat);
  ramp.scale.set(1.6, 0.24, doorMaxZ - doorMinZ + 0.4);
  ramp.position.set(maxX + 0.75, baseY + 0.03, (doorMinZ + doorMaxZ) * 0.5);
  ramp.receiveShadow = true;
  group.add(ramp);

  // 2. Interior & Exterior Walls (with open storefront doorway on +X side)
  const addWall = (x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(res.unitBoxGeo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = castShadows;
    m.receiveShadow = true;
    group.add(m);
  };

  // Back wall (West)
  addWall(minX + wallT * 0.5, baseY + wallH * 0.5, cz, wallT, wallH, dZ, extWallMat);
  addWall(minX + wallT + 0.02, baseY + wallH * 0.5, cz, 0.04, wallH - 0.2, dZ - wallT * 2, intWallMat);

  // North & South walls
  addWall(cx, baseY + wallH * 0.5, minZ + wallT * 0.5, wX, wallH, wallT, extWallMat);
  addWall(cx, baseY + wallH * 0.5, minZ + wallT + 0.02, wX - wallT * 2, wallH - 0.2, 0.04, intWallMat);

  addWall(cx, baseY + wallH * 0.5, maxZ - wallT * 0.5, wX, wallH, wallT, extWallMat);
  addWall(cx, baseY + wallH * 0.5, maxZ - wallT - 0.02, wX - wallT * 2, wallH - 0.2, 0.04, intWallMat);

  // Front Wall Wings (+X) + Door Header + Rolled Metal Shutter Box
  const northWingLen = doorMinZ - minZ;
  addWall(maxX - wallT * 0.5, baseY + wallH * 0.5, minZ + northWingLen * 0.5, wallT, wallH, northWingLen, extWallMat);
  const southWingLen = maxZ - doorMaxZ;
  addWall(maxX - wallT * 0.5, baseY + wallH * 0.5, doorMaxZ + southWingLen * 0.5, wallT, wallH, southWingLen, extWallMat);

  const doorW = doorMaxZ - doorMinZ;
  const doorH = 2.95;
  addWall(maxX - wallT * 0.5, baseY + (wallH + doorH) * 0.5, (doorMinZ + doorMaxZ) * 0.5, wallT, wallH - doorH, doorW, extWallMat);

  // Rolled-up metal shutter drum above doorway
  const shutterDrum = new THREE.Mesh(res.unitBoxGeo, shutterMat);
  shutterDrum.scale.set(0.32, 0.34, doorW + 0.2);
  shutterDrum.position.set(maxX + 0.06, baseY + doorH + 0.14, (doorMinZ + doorMaxZ) * 0.5);
  group.add(shutterDrum);

  // Front display windows on North & South wings
  [minZ + northWingLen * 0.5, doorMaxZ + southWingLen * 0.5].forEach((wz) => {
    const frame = new THREE.Mesh(res.unitBoxGeo, res.ceramicMat);
    frame.scale.set(0.14, 1.35, 1.85);
    frame.position.set(maxX + 0.04, baseY + 1.85, wz);
    group.add(frame);

    const glass = new THREE.Mesh(res.unitBoxGeo, res.glassWindowMat);
    glass.scale.set(0.08, 1.15, 1.65);
    glass.position.set(maxX + 0.08, baseY + 1.85, wz);
    group.add(glass);
  });

  // 3. Ceiling Slab + Second Story & Roof Caixa d'Água (preserves outside skyline)
  const laje1 = new THREE.Mesh(res.unitBoxGeo, res.concreteMat);
  laje1.scale.set(wX + 0.2, 0.26, dZ + 0.2);
  laje1.position.set(cx, ceilingY + 0.13, cz);
  laje1.castShadow = castShadows;
  laje1.receiveShadow = true;
  group.add(laje1);

  const upperH = 3.6;
  const upperBody = new THREE.Mesh(res.unitBoxGeo, extWallMat);
  upperBody.scale.set(wX, upperH, dZ);
  upperBody.position.set(cx, ceilingY + 0.26 + upperH * 0.5, cz);
  upperBody.castShadow = castShadows;
  group.add(upperBody);

  // Second-floor windows
  [cz - 2.4, cz + 2.4].forEach((wz) => {
    const f = new THREE.Mesh(res.unitBoxGeo, res.ceramicMat);
    f.scale.set(0.14, 1.08, 1.38);
    f.position.set(maxX + 0.04, ceilingY + 2.1, wz);
    group.add(f);
    const p = new THREE.Mesh(res.unitBoxGeo, res.glassWindowMat);
    p.scale.set(0.1, 0.86, 1.16);
    p.position.set(maxX + 0.08, ceilingY + 2.1, wz);
    group.add(p);
  });

  const roofY = ceilingY + 0.26 + upperH;
  const topSlab = new THREE.Mesh(res.unitBoxGeo, res.concreteMat);
  topSlab.scale.set(wX + 0.36, 0.22, dZ + 0.36);
  topSlab.position.set(cx, roofY + 0.11, cz);
  group.add(topSlab);

  const tankStand = new THREE.Mesh(res.unitBoxGeo, res.concreteMat);
  tankStand.scale.set(1.25, 0.55, 1.25);
  tankStand.position.set(cx - 1.4, roofY + 0.5, cz - 1.6);
  group.add(tankStand);

  const tank = new THREE.Mesh(res.tankBodyGeo, res.waterTankBlueMat);
  tank.position.set(cx - 1.4, roofY + 0.78, cz - 1.6);
  group.add(tank);

  // Exterior Awning & Shop Sign ("MERCEARIA & PIPAS DO SEU ZÉ")
  const awning = new THREE.Mesh(res.unitBoxGeo, counterTopMat);
  awning.scale.set(1.45, 0.12, dZ * 0.78);
  awning.position.set(maxX + 0.65, baseY + 3.22, cz);
  awning.rotation.z = -0.22;
  group.add(awning);

  const signGeo = new THREE.PlaneGeometry(5.2, 1.45);
  const signMat = new THREE.MeshStandardMaterial({
    map: res.textures.shopSignMap,
    roughness: 0.45,
    metalness: 0.05,
  });
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.rotation.y = Math.PI / 2;
  signMesh.position.set(maxX + 0.14, ceilingY + 0.62, cz);
  group.add(signMesh);
  disposables.push(signGeo, signMat);

  // 4. Warm Interior Lighting & Ceiling Fixtures
  if (castShadows) {
    const shopLight = new THREE.PointLight(0xfff1d6, 3.2, 15, 1.3);
    shopLight.position.set(cx + 0.6, ceilingY - 0.55, cz);
    group.add(shopLight);
  }

  [cz - 2.2, cz + 2.2].forEach((lz) => {
    const fixture = new THREE.Mesh(res.unitBoxGeo, res.lampBulbMat);
    fixture.scale.set(1.4, 0.08, 0.24);
    fixture.position.set(cx + 0.5, ceilingY - 0.06, lz);
    group.add(fixture);
  });

  // 5. Service Counter (Balcão de Atendimento)
  const cntX = (KITE_SHOP_COUNTER.minX + KITE_SHOP_COUNTER.maxX) * 0.5;
  const cntZ = (KITE_SHOP_COUNTER.minZ + KITE_SHOP_COUNTER.maxZ) * 0.5;
  const cntW = KITE_SHOP_COUNTER.maxX - KITE_SHOP_COUNTER.minX;
  const cntD = KITE_SHOP_COUNTER.maxZ - KITE_SHOP_COUNTER.minZ;

  const counterBody = new THREE.Mesh(res.unitBoxGeo, counterWoodMat);
  counterBody.scale.set(cntW - 0.08, KITE_SHOP_COUNTER.height - 0.08, cntD - 0.08);
  counterBody.position.set(cntX, floorY + (KITE_SHOP_COUNTER.height - 0.08) * 0.5, cntZ);
  counterBody.castShadow = castShadows;
  counterBody.receiveShadow = true;
  group.add(counterBody);

  const counterTop = new THREE.Mesh(res.unitBoxGeo, counterTopMat);
  counterTop.scale.set(cntW + 0.14, 0.09, cntD + 0.14);
  counterTop.position.set(cntX, floorY + KITE_SHOP_COUNTER.height - 0.03, cntZ);
  group.add(counterTop);

  const counterSurfaceY = floorY + KITE_SHOP_COUNTER.height + 0.015;
  const displayPlan = buildShopExpositionPlan(resolveShopDisplayCatalog(catalogSource));
  const expositionGroup = new THREE.Group();
  expositionGroup.name = 'shop_catalog_exposition';
  group.add(expositionGroup);

  const addDisplayStand = (x: number, surfaceY: number, z: number, rotY: number) => {
    const base = new THREE.Mesh(res.unitBoxGeo, shelfMat);
    base.scale.set(0.14, 0.012, 0.14);
    base.position.set(x, surfaceY + 0.006, z);
    base.rotation.y = rotY;
    expositionGroup.add(base);
  };

  // Counter Showcase: Hero Kite + Armação + Featured Carretilhas + Tiered Line Spools
  const counterKiteZPositions = spreadPositions(cntZ - 1.32, 0.78, displayPlan.counterKites.length);
  displayPlan.counterKites.forEach((kSpec, i) => {
    const kite = buildCatalogKiteDisplayItem({
      spec: kSpec,
      scale: kSpec.frameOnly ? 0.68 : 0.74,
      maxAnisotropy: maxAniso,
      castShadow: castShadows,
    });
    const kz = counterKiteZPositions[i] ?? cntZ - 1.35;
    kite.group.position.set(cntX + 0.18, counterSurfaceY + 0.24, kz);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(-0.22, Math.PI * 0.45, kSpec.frameOnly ? -0.06 : 0.06);
    expositionGroup.add(kite.group);
    disposables.push(kite);
  });

  const counterCarZPositions = spreadPositions(cntZ + 0.25, 0.56, displayPlan.counterCarretilhas.length);
  displayPlan.counterCarretilhas.forEach((carSpec, i) => {
    const built = buildCatalogCarretilhaDisplayItem({
      item: carSpec,
      scale: 1.24,
      disposables,
    });
    const czPos = counterCarZPositions[i] ?? cntZ + 0.25;
    const rotY = -0.35 + i * 0.55;
    addDisplayStand(cntX + 0.14, counterSurfaceY, czPos, rotY);
    built.instance.group.position.set(
      cntX + 0.14,
      counterSurfaceY + 0.010 + built.outerRadius,
      czPos,
    );
    built.instance.group.rotation.y = rotY;
    expositionGroup.add(built.instance.group);
  });

  const counterLineZPositions = spreadPositions(cntZ + 1.68, 0.92, displayPlan.counterLines.length);
  displayPlan.counterLines.forEach((lineSpec, i) => {
    const spool = buildCatalogLineDisplayItem({
      spec: lineSpec,
      scale: 1.52,
      disposables,
    });
    spool.instance.group.position.set(
      cntX + 0.02 + (i % 2 === 0 ? 0.06 : -0.06),
      counterSurfaceY + spool.halfHeight,
      counterLineZPositions[i] ?? cntZ + 1.5,
    );
    expositionGroup.add(spool.instance.group);
  });

  // 6. Wall Shelves (North, South, and Back Wall behind Counter)
  const buildShelfUnit = (x: number, z: number, len: number, alongX: boolean) => {
    const rack = new THREE.Group();
    rack.position.set(x, floorY, z);
    if (!alongX) rack.rotation.y = Math.PI / 2;

    // 2 uprights + 3 shelf planks
    [-len * 0.48, len * 0.48].forEach((ux) => {
      const post = new THREE.Mesh(res.unitBoxGeo, res.darkSteelMat);
      post.scale.set(0.08, 2.35, 0.46);
      post.position.set(ux, 1.175, 0);
      rack.add(post);
    });
    [0.65, 1.35, 2.05].forEach((py) => {
      const plank = new THREE.Mesh(res.unitBoxGeo, shelfMat);
      plank.scale.set(len, 0.06, 0.48);
      plank.position.set(0, py, 0);
      rack.add(plank);
    });
    group.add(rack);
  };

  const northRackX = cx + 0.25;
  const northRackZ = minZ + wallT + 0.28;
  const southRackZ = maxZ - wallT - 0.28;
  const backRackX = minX + wallT + 0.28;

  buildShelfUnit(northRackX, northRackZ, 7.0, true);
  buildShelfUnit(northRackX, southRackZ, 7.0, true);
  buildShelfUnit(backRackX, cz, 6.8, false);

  const bottomPlankTopY = floorY + 0.68;
  const middlePlankTopY = floorY + 1.38;
  const topPlankTopY = floorY + 2.08;

  // 7. Exposed Real Catalog 3D Products on Shelves, Walls & Hanging from Ceiling!
  // 7a. North Shelf (facing +Z): Real Carretilhas (bottom & top) + All Real Line Tubinhos (middle)
  const northBottomX = spreadPositions(northRackX, 5.8, displayPlan.northCarretilhasBottom.length);
  displayPlan.northCarretilhasBottom.forEach((carSpec, i) => {
    const built = buildCatalogCarretilhaDisplayItem({
      item: carSpec,
      scale: 1.24,
      disposables,
    });
    const xPos = northBottomX[i] ?? northRackX;
    const rotY = -Math.PI / 2 + (i % 2 === 0 ? 0.22 : -0.18);
    addDisplayStand(xPos, bottomPlankTopY, northRackZ, rotY);
    built.instance.group.position.set(
      xPos,
      bottomPlankTopY + 0.010 + built.outerRadius,
      northRackZ,
    );
    built.instance.group.rotation.y = rotY;
    expositionGroup.add(built.instance.group);
  });

  const northLinesX = spreadPositions(northRackX, 6.0, displayPlan.northLinesMiddle.length);
  displayPlan.northLinesMiddle.forEach((lineSpec, i) => {
    const spool = buildCatalogLineDisplayItem({
      spec: lineSpec,
      scale: 1.48,
      disposables,
    });
    spool.instance.group.position.set(
      northLinesX[i] ?? northRackX,
      middlePlankTopY + spool.halfHeight,
      northRackZ + (i % 2 === 0 ? 0.04 : -0.04),
    );
    expositionGroup.add(spool.instance.group);
  });

  const northTopX = spreadPositions(northRackX, 5.7, displayPlan.northCarretilhasTop.length);
  displayPlan.northCarretilhasTop.forEach((carSpec, i) => {
    const built = buildCatalogCarretilhaDisplayItem({
      item: carSpec,
      scale: 1.18,
      disposables,
    });
    const xPos = northTopX[i] ?? northRackX;
    const rotY = -Math.PI / 2 + (i % 2 === 0 ? -0.18 : 0.20);
    addDisplayStand(xPos, topPlankTopY, northRackZ, rotY);
    built.instance.group.position.set(
      xPos,
      topPlankTopY + 0.010 + built.outerRadius,
      northRackZ,
    );
    built.instance.group.rotation.y = rotY;
    expositionGroup.add(built.instance.group);
  });

  // Upper North Wall above Shelf: Real Kites with SEDA_CATALOG prints
  const northWallX = spreadPositions(northRackX, 5.7, displayPlan.northWallKites.length);
  displayPlan.northWallKites.forEach((kSpec, i) => {
    const kite = buildCatalogKiteDisplayItem({
      spec: kSpec,
      scale: 0.90,
      maxAnisotropy: maxAniso,
      castShadow: castShadows,
    });
    kite.group.position.set(northWallX[i] ?? northRackX, floorY + 3.12, minZ + wallT + 0.18);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(-0.08, 0, (i % 2 === 0 ? 1 : -1) * 0.05);
    expositionGroup.add(kite.group);
    disposables.push(kite);
  });

  // 7b. South Shelf (facing -Z): Carretilhas (bottom) + Official Kite Models (middle) + Sedas Showcase (top & upper wall)
  const southBottomX = spreadPositions(northRackX, 5.6, displayPlan.southCarretilhasBottom.length);
  displayPlan.southCarretilhasBottom.forEach((carSpec, i) => {
    const built = buildCatalogCarretilhaDisplayItem({
      item: carSpec,
      scale: 1.20,
      disposables,
    });
    const xPos = southBottomX[i] ?? northRackX;
    const rotY = Math.PI / 2 + (i % 2 === 0 ? -0.22 : 0.18);
    addDisplayStand(xPos, bottomPlankTopY, southRackZ, rotY);
    built.instance.group.position.set(
      xPos,
      bottomPlankTopY + 0.010 + built.outerRadius,
      southRackZ,
    );
    built.instance.group.rotation.y = rotY;
    expositionGroup.add(built.instance.group);
  });

  const southMiddleX = spreadPositions(northRackX, 5.6, displayPlan.southKitesMiddle.length);
  displayPlan.southKitesMiddle.forEach((kSpec, i) => {
    const kite = buildCatalogKiteDisplayItem({
      spec: kSpec,
      scale: 0.84,
      maxAnisotropy: maxAniso,
      castShadow: castShadows,
    });
    kite.group.position.set(southMiddleX[i] ?? northRackX, middlePlankTopY + 0.27, southRackZ);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(-0.14, Math.PI, 0);
    expositionGroup.add(kite.group);
    disposables.push(kite);
  });

  const southTopX = spreadPositions(northRackX, 5.6, displayPlan.southKitesTop.length);
  displayPlan.southKitesTop.forEach((kSpec, i) => {
    const kite = buildCatalogKiteDisplayItem({
      spec: kSpec,
      scale: 0.90,
      maxAnisotropy: maxAniso,
      castShadow: castShadows,
    });
    kite.group.position.set(southTopX[i] ?? northRackX, topPlankTopY + 0.29, southRackZ);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(-0.14, Math.PI, (i % 2 === 0 ? 1 : -1) * 0.04);
    expositionGroup.add(kite.group);
    disposables.push(kite);
  });

  const southWallX = spreadPositions(northRackX, 5.7, displayPlan.southWallKites.length);
  displayPlan.southWallKites.forEach((kSpec, i) => {
    const kite = buildCatalogKiteDisplayItem({
      spec: kSpec,
      scale: 0.90,
      maxAnisotropy: maxAniso,
      castShadow: castShadows,
    });
    kite.group.position.set(southWallX[i] ?? northRackX, floorY + 3.12, maxZ - wallT - 0.18);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(-0.08, Math.PI, (i % 2 === 0 ? -1 : 1) * 0.05);
    expositionGroup.add(kite.group);
    disposables.push(kite);
  });

  // 7c. Back Wall behind Counter (facing +X directly toward entrance): Hero Carretilhas, Lines & Kites
  const backCarZ = spreadPositions(cz, 2.5, displayPlan.backCarretilhasMiddle.length);
  displayPlan.backCarretilhasMiddle.forEach((carSpec, i) => {
    const built = buildCatalogCarretilhaDisplayItem({
      item: carSpec,
      scale: 1.22,
      disposables,
    });
    const zPos = backCarZ[i] ?? cz;
    const rotY = i % 2 === 0 ? 0.18 : -0.18;
    addDisplayStand(backRackX, middlePlankTopY, zPos, rotY);
    built.instance.group.position.set(
      backRackX,
      middlePlankTopY + 0.010 + built.outerRadius,
      zPos,
    );
    built.instance.group.rotation.y = rotY;
    expositionGroup.add(built.instance.group);
  });

  const backLineSideSlots = [cz - 2.65, cz - 2.15, cz + 2.15, cz + 2.65];
  displayPlan.backLinesMiddle.forEach((lineSpec, i) => {
    const spool = buildCatalogLineDisplayItem({
      spec: lineSpec,
      scale: 1.52,
      disposables,
    });
    spool.instance.group.position.set(
      backRackX + (i % 2 === 0 ? 0.04 : -0.04),
      middlePlankTopY + spool.halfHeight,
      backLineSideSlots[i % backLineSideSlots.length],
    );
    expositionGroup.add(spool.instance.group);
  });

  const backWallKiteZ = spreadPositions(cz, 5.2, displayPlan.backWallKites.length);
  displayPlan.backWallKites.forEach((kSpec, i) => {
    const kite = buildCatalogKiteDisplayItem({
      spec: kSpec,
      scale: 1.0,
      maxAnisotropy: maxAniso,
      castShadow: castShadows,
    });
    kite.group.position.set(minX + wallT + 0.34, floorY + 2.62, backWallKiteZ[i] ?? cz);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(-0.10, Math.PI / 2, (i % 2 === 0 ? 1 : -1) * 0.06);
    expositionGroup.add(kite.group);
    disposables.push(kite);
  });

  // 7d. Hanging Real Catalog Kites from Shop Ceiling
  const ceilingHangingAnchors = [
    { x: cx + 1.85, z: cz - 2.25, y: ceilingY - 0.94, rotY: 0.65 },
    { x: cx + 2.35, z: cz + 2.25, y: ceilingY - 0.88, rotY: -0.58 },
    { x: cx + 0.25, z: cz - 2.75, y: ceilingY - 0.98, rotY: 0.32 },
    { x: cx + 0.30, z: cz + 2.75, y: ceilingY - 0.92, rotY: -0.38 },
    { x: cx - 1.25, z: cz - 1.55, y: ceilingY - 0.86, rotY: Math.PI * 0.42 },
    { x: cx - 1.25, z: cz + 1.55, y: ceilingY - 0.90, rotY: Math.PI * 0.58 },
  ] as const;

  displayPlan.ceilingKites.forEach((kSpec, i) => {
    const hs = ceilingHangingAnchors[i % ceilingHangingAnchors.length];
    const strGeo = new THREE.CylinderGeometry(0.006, 0.006, ceilingY - hs.y, 4);
    const strMesh = new THREE.Mesh(strGeo, res.darkSteelMat);
    strMesh.position.set(hs.x, (ceilingY + hs.y) * 0.5, hs.z);
    expositionGroup.add(strMesh);
    disposables.push(strGeo);

    const k = buildCatalogKiteDisplayItem({
      spec: kSpec,
      scale: 0.94,
      maxAnisotropy: maxAniso,
      castShadow: castShadows,
    });
    k.group.position.set(hs.x, hs.y, hs.z);
    k.group.rotation.order = 'YXZ';
    k.group.rotation.set(0.16, hs.rotY, (i % 2 === 0 ? 1 : -1) * 0.06);
    expositionGroup.add(k.group);
    disposables.push(k);
  });

  const vendorHeads: THREE.Object3D[] = [];
  const seuZe = buildShopVendorNpc(
    {
      shirtColor: 0x2563eb,
      pantsColor: 0x334155,
      skinColor: 0xc99268,
      capColor: 0xfacc15,
      hasCap: false,
      hasApron: true,
    },
    disposables,
  );
  seuZe.group.position.set(cntX - 0.95, floorY, cz);
  seuZe.group.rotation.y = -Math.PI / 2;
  group.add(seuZe.group);
  vendorHeads.push(seuZe.headGroup);

  return {
    group,
    vendorHeads,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
