import * as THREE from 'three';
import type { BoxCollider, CylinderCollider } from './types';
import { BAMBOO_SHOP_ANCHOR } from './worldExpansionLayout';

export const BAMBOO_SHOP_BOUNDS = {
  centerX: BAMBOO_SHOP_ANCHOR.x, // 28
  centerZ: BAMBOO_SHOP_ANCHOR.z, // 3110.2
  minX: BAMBOO_SHOP_ANCHOR.x - 3.6,
  maxX: BAMBOO_SHOP_ANCHOR.x + 3.6,
  minZ: BAMBOO_SHOP_ANCHOR.z - 2.4,
  maxZ: BAMBOO_SHOP_ANCHOR.z + 2.4,
  baseY: 18.0,
  counterX: BAMBOO_SHOP_ANCHOR.x,
  counterZ: BAMBOO_SHOP_ANCHOR.z - 1.5,
};

export function isNearBambooShopCounter(x: number, z: number, y?: number): boolean {
  if (y !== undefined && Math.abs(y - BAMBOO_SHOP_BOUNDS.baseY) > 3.5) {
    return false;
  }
  const dist = Math.hypot(
    x - BAMBOO_SHOP_BOUNDS.counterX,
    z - (BAMBOO_SHOP_BOUNDS.counterZ - 1.2),
  );
  return dist <= 4.8;
}

export function getBambooShopColliders(): {
  boxes: BoxCollider[];
  cylinders: CylinderCollider[];
} {
  const bx = BAMBOO_SHOP_BOUNDS.centerX;
  const bz = BAMBOO_SHOP_BOUNDS.centerZ;
  const by = BAMBOO_SHOP_BOUNDS.baseY;

  return {
    boxes: [
      // Main wooden & bamboo counter block
      {
        id: 'col-bamboo-shop-counter',
        minX: bx - 2.9,
        maxX: bx + 2.9,
        minZ: bz - 1.85,
        maxZ: bz + 1.5,
        minY: by - 1.0,
        maxY: by + 2.8,
      },
      // Side bamboo rack holding sample poles
      {
        id: 'col-bamboo-shop-rack',
        minX: bx + 2.9,
        maxX: bx + 4.3,
        minZ: bz - 1.3,
        maxZ: bz + 1.3,
        minY: by - 1.0,
        maxY: by + 2.4,
      },
    ],
    cylinders: [],
  };
}

function createSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Rustic toasted bamboo plank background
  ctx.fillStyle = '#3f2e18';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BARRACA DE BAMBU', 256, 62);

  ctx.fillStyle = '#a3e635';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('PEQUENO · MÉDIO · GRANDE', 256, 100);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the rustic "Barraca de Bambu" stall at the Kite Festival border with the Mata.
 * Crafted from bamboo posts, lashed horizontal rails, slatted counter, tarp-and-thatch roof,
 * vendor NPC, sign, and a 3-size bamboo pole display rack!
 */
export function buildBambooShopBuilding(
  baseY: number = BAMBOO_SHOP_BOUNDS.baseY,
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'barraca-de-bambu';
  root.position.set(BAMBOO_SHOP_BOUNDS.centerX, baseY, BAMBOO_SHOP_BOUNDS.centerZ);

  const bambooFreshMat = new THREE.MeshStandardMaterial({ color: '#789b3b', roughness: 0.62 });
  const bambooToastedMat = new THREE.MeshStandardMaterial({ color: '#b48a48', roughness: 0.68 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#3e2c18', roughness: 0.9 });
  const counterWoodMat = new THREE.MeshStandardMaterial({ color: '#6e4726', roughness: 0.78 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: '#c4a35a', roughness: 0.88 });
  const tarpMat = new THREE.MeshStandardMaterial({
    color: '#1e3a8a',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  // Compact packed-earth & timber deck pad
  const floorPad = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 0.14, 5.2),
    new THREE.MeshStandardMaterial({ color: '#8f6c47', roughness: 0.92 }),
  );
  floorPad.position.set(0.5, 0.04, 0);
  root.add(floorPad);

  // 4 Vertical thick bamboo corner posts + middle back post
  const postPositions: Array<[number, number, number]> = [
    [-2.8, -1.6, 2.75],
    [2.8, -1.6, 2.75],
    [-2.8, 1.5, 2.35],
    [2.8, 1.5, 2.35],
    [0, 1.5, 2.35],
  ];
  for (const [px, pz, ph] of postPositions) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, ph, 10), bambooToastedMat);
    post.position.set(px, ph * 0.5, pz);
    root.add(post);

    // Joint ring knots along bamboo culm
    for (let ry = 0.6; ry < ph - 0.3; ry += 0.75) {
      const knot = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 6, 12), ropeMat);
      knot.rotation.x = Math.PI / 2;
      knot.position.set(px, ry, pz);
      root.add(knot);
    }
  }

  // Horizontal bamboo roof rafters & cross beams
  const frontBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 6.2, 8), bambooToastedMat);
  frontBeam.rotation.z = Math.PI / 2;
  frontBeam.position.set(0, 2.72, -1.6);
  root.add(frontBeam);

  const backBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 6.2, 8), bambooToastedMat);
  backBeam.rotation.z = Math.PI / 2;
  backBeam.position.set(0, 2.32, 1.5);
  root.add(backBeam);

  // Slanted Rustic Bamboo + Thatch + Tarp Roof
  const roofGroup = new THREE.Group();
  roofGroup.position.set(0, 2.58, -0.05);
  roofGroup.rotation.x = 0.14;

  const thatchRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.14, 3.9), thatchMat);
  roofGroup.add(thatchRoof);

  // Subtle blue tarp valance hanging from front awning lip
  const frontLip = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.42), tarpMat);
  frontLip.position.set(0, -0.21, -1.92);
  roofGroup.add(frontLip);

  // Decorative bamboo slats across roof front edge
  for (let rx = -2.8; rx <= 2.8; rx += 0.7) {
    const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.1, 7), bambooFreshMat);
    slat.rotation.x = Math.PI / 2;
    slat.position.set(rx, -0.09, 0);
    roofGroup.add(slat);
  }
  root.add(roofGroup);

  // Slatted Bamboo & Timber Front Counter (facing -Z toward the Festival)
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.02, 0.85), counterWoodMat);
  counterBase.position.set(0, 0.52, -1.45);
  root.add(counterBase);

  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 0.1, 1.05),
    bambooToastedMat,
  );
  counterTop.position.set(0, 1.06, -1.45);
  root.add(counterTop);

  // Decorative vertical bamboo reeds glued across counter front face
  for (let bx = -2.65; bx <= 2.65; bx += 0.22) {
    const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 1.0, 7), bambooFreshMat);
    reed.position.set(bx, 0.52, -1.89);
    root.add(reed);
  }

  // Painted Signboard ("BARRACA DE BAMBU")
  const signTex = createSignTexture();
  const signBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 0.92),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  signBoard.position.set(0, 3.48, -1.68);
  signBoard.rotation.y = Math.PI; // Faces -Z!
  root.add(signBoard);

  const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.88, 0.98, 0.08), counterWoodMat);
  signBack.position.set(0, 3.48, -1.63);
  root.add(signBack);

  // Bamboo Display Rack on the right side (+X) showcasing Pequeno, Médio, Grande poles!
  const rackPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.2, 8), bambooToastedMat);
  rackPostL.position.set(3.55, 1.1, -0.8);
  root.add(rackPostL);
  const rackPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.2, 8), bambooToastedMat);
  rackPostR.position.set(3.55, 1.1, 0.8);
  root.add(rackPostR);
  const rackRail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.9, 8), bambooToastedMat);
  rackRail.rotation.x = Math.PI / 2;
  rackRail.position.set(3.55, 1.75, 0);
  root.add(rackRail);

  const displaySpecs = [
    { len: 3.4, zOff: -0.52, color: '#65a30d' }, // Pequeno
    { len: 5.2, zOff: 0.0, color: '#ca8a04' }, // Médio
    { len: 7.4, zOff: 0.52, color: '#15803d' }, // Grande
  ];
  for (const ds of displaySpecs) {
    for (let k = 0; k < 2; k++) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.04, ds.len, 8),
        new THREE.MeshStandardMaterial({ color: ds.color, roughness: 0.58 }),
      );
      pole.position.set(3.4 + k * 0.14, ds.len * 0.45, ds.zOff + (k - 0.5) * 0.09);
      pole.rotation.z = -0.26;
      root.add(pole);
    }
  }

  // Friendly Vendor NPC behind the counter
  const vendor = new THREE.Group();
  vendor.position.set(0, 0.06, -0.35);
  const skinMat = new THREE.MeshStandardMaterial({ color: '#c68b59', roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.78 });
  const hatMat = new THREE.MeshStandardMaterial({ color: '#d4b483', roughness: 0.85 });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.72, 10), shirtMat);
  torso.position.y = 1.18;
  vendor.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), skinMat);
  head.position.y = 1.66;
  vendor.add(head);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.04, 14), hatMat);
  hatBrim.position.y = 1.77;
  vendor.add(hatBrim);
  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.16, 12), hatMat);
  hatCrown.position.y = 1.86;
  vendor.add(hatCrown);
  root.add(vendor);

  return root;
}
