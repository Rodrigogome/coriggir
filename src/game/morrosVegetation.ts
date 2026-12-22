import * as THREE from 'three';
import type { SharedBuilderResources } from './builders.ts';
import { applyFoliageWindShader } from './materialShaders.ts';
import {
  MORROS_HILLS,
  MORROS_PLAYABLE_BOUNDS,
  MORROS_SPAWN_POINT,
  MORROS_VALE_VENTOS_BOUNDS,
  getMorrosRoadSurfaceAt,
} from './morrosEstradaLayout.ts';
import type { TreeSpec } from './types';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Builds a multi-card volumetric rural bush cluster geometry (4 intersecting curved foliage planes)
 * for lush Brazilian countryside shrubs with zero boxy sphere silhouettes.
 */
function createBushClusterGeo(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const specs = [
    { ry: 0.0, rx: -0.08, s: 1.0, dy: 0.42 },
    { ry: Math.PI * 0.34, rx: 0.12, s: 0.94, dy: 0.45 },
    { ry: Math.PI * 0.68, rx: -0.1, s: 0.96, dy: 0.4 },
    { ry: 0.25, rx: -0.62, s: 0.88, dy: 0.56 },
  ];
  for (const sp of specs) {
    const g = new THREE.PlaneGeometry(1.45 * sp.s, 1.08 * sp.s, 2, 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const bulge = (1 - Math.min(1, (px * px + py * py) / 0.85)) * 0.16;
      pos.setZ(i, bulge);
    }
    g.rotateX(sp.rx);
    g.rotateY(sp.ry);
    g.translate(0, sp.dy, 0);
    g.computeVertexNormals();
    planes.push(g);
  }
  return mergeSimpleGeometries(planes);
}

/**
 * Builds a natural 3-plane crossed wild grass tuft ("capim") tapered at the tips.
 */
function createWildGrassTuftGeo(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const angles = [0, Math.PI / 3, (Math.PI * 2) / 3];
  for (let a = 0; a < angles.length; a++) {
    const g = new THREE.PlaneGeometry(0.92, 0.66, 2, 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i) + 0.33;
      const t = Math.max(0, Math.min(1, py / 0.66));
      const px = pos.getX(i) * (1.0 - t * 0.32);
      const bend = t * t * 0.12 * (a % 2 === 0 ? 1 : -1);
      pos.setXYZ(i, px, py, bend);
    }
    g.rotateY(angles[a]);
    g.computeVertexNormals();
    planes.push(g);
  }
  return mergeSimpleGeometries(planes);
}

/**
 * Builds a low spreading fern / broadleaf ground plant ("samambaia / planta rasteira").
 */
function createFernClumpGeo(): THREE.BufferGeometry {
  const fronds: THREE.BufferGeometry[] = [];
  const count = 5;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + 0.25;
    const g = new THREE.PlaneGeometry(0.46, 0.95, 1, 3);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const py = pos.getY(v) + 0.475;
      const t = py / 0.95;
      const px = pos.getX(v) * (0.45 + Math.sin(t * Math.PI) * 0.72);
      const archY = Math.sin(t * Math.PI * 0.72) * 0.38;
      const archZ = t * 0.78;
      pos.setXYZ(v, px, archY + 0.04, archZ);
    }
    g.rotateY(ang);
    g.computeVertexNormals();
    fronds.push(g);
  }
  return mergeSimpleGeometries(fronds);
}

function mergeSimpleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      positions[(vOffset + i) * 3] = pos.getX(i);
      positions[(vOffset + i) * 3 + 1] = pos.getY(i);
      positions[(vOffset + i) * 3 + 2] = pos.getZ(i);
      if (norm) {
        normals[(vOffset + i) * 3] = norm.getX(i);
        normals[(vOffset + i) * 3 + 1] = norm.getY(i);
        normals[(vOffset + i) * 3 + 2] = norm.getZ(i);
      } else {
        normals[(vOffset + i) * 3 + 1] = 1;
      }
      if (uv) {
        uvs[(vOffset + i) * 2] = uv.getX(i);
        uvs[(vOffset + i) * 2 + 1] = uv.getY(i);
      }
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOffset + i] = g.index.getX(i) + vOffset;
      }
      iOffset += g.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = i + vOffset;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

function biasNormalsUpward(geo: THREE.BufferGeometry, upBias = 0.62): THREE.BufferGeometry {
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < norm.count; i++) {
    v.set(norm.getX(i), norm.getY(i), norm.getZ(i));
    v.lerp(new THREE.Vector3(0, 1, 0), upBias).normalize();
    norm.setXYZ(i, v.x, v.y, v.z);
  }
  norm.needsUpdate = true;
  return geo;
}

function createGrassBladeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const rng = seededRandom(88421);
    const bladeCount = 30;
    for (let i = 0; i < bladeCount; i++) {
      const bx = 8 + rng() * (size - 16);
      const bh = size * (0.42 + rng() * 0.54);
      const lean = (rng() - 0.5) * 26;
      const bw = 2.0 + rng() * 2.2;
      // Neutral light-to-cream gradient so instanceColor drives the true warm olive/straw hue without double-darkening!
      const grad = ctx.createLinearGradient(bx, size, bx + lean, size - bh);
      grad.addColorStop(0, '#9fa68f');
      grad.addColorStop(0.45, '#d7ddc7');
      grad.addColorStop(1, '#f7f4db');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.5, size);
      ctx.quadraticCurveTo(bx + lean * 0.4, size - bh * 0.55, bx + lean, size - bh);
      ctx.quadraticCurveTo(bx + lean * 0.4 + bw * 0.45, size - bh * 0.55, bx + bw * 0.5, size);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Instanced GPU wind-animated rural vegetation manager for Morros e Estrada de Terra:
 * - Volumetric shrubs/arbustos
 * - Tall wild grass / capim clumps
 * - Low ferns / broadleaf ground plants
 *
 * Strictly excludes the painted dirt roads, keeps the Vale dos Ventos spawn clearing walkable,
 * and shares `sharedFoliageWindUniforms` with trees & palms so wind direction is 100% coherent.
 */
export class MorrosVegetationManager {
  public readonly group = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(params: {
    trees: TreeSpec[];
    res: SharedBuilderResources;
    terrainHeightAt: (x: number, z: number) => number;
    isLowEnd: boolean;
    castShadows: boolean;
  }) {
    const { trees, res, terrainHeightAt, isLowEnd, castShadows } = params;
    this.group.name = 'morros-vegetation-group';
    const rng = seededRandom(20261229);

    const morrosTrees = trees.filter((t) => t.id.startsWith('morros-tree-'));
    const bushTarget = isLowEnd ? 680 : 1550;
    const grassTarget = isLowEnd ? 1550 : 3800;
    const fernTarget = isLowEnd ? 360 : 820;

    // Materials — all wired to sharedFoliageWindUniforms for unified wind direction
    const bushMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: res.textures.foliageMap,
        normalMap: res.textures.foliageNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.25,
      }),
      {
        mode: 'vertical',
        pivotY: 0.0,
        invHeight: 0.92,
        swayAmp: 0.14,
        flutterAmp: 0.032,
        cacheKey: 'morros-bush-wind-v1',
      },
    );

    const grassTex = createGrassBladeTexture();
    const grassMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: grassTex,
        alphaTest: 0.32,
        side: THREE.DoubleSide,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.18,
      }),
      {
        mode: 'vertical',
        pivotY: 0.0,
        invHeight: 1.5,
        swayAmp: 0.22,
        flutterAmp: 0.048,
        cacheKey: 'morros-grass-wind-v1',
      },
    );

    const fernMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: res.textures.foliageMap,
        alphaTest: 0.38,
        side: THREE.DoubleSide,
        roughness: 0.86,
        metalness: 0.0,
        envMapIntensity: 0.24,
      }),
      {
        mode: 'radial',
        invHeight: 0.75,
        swayAmp: 0.16,
        flutterAmp: 0.038,
        cacheKey: 'morros-fern-wind-v1',
      },
    );

    const bushGeo = biasNormalsUpward(createBushClusterGeo(), 0.58);
    const grassGeo = biasNormalsUpward(createWildGrassTuftGeo(), 0.85);
    const fernGeo = biasNormalsUpward(createFernClumpGeo(), 0.65);
    this.disposables.push(bushGeo, grassGeo, fernGeo, bushMat, grassMat, fernMat, grassTex);

    const minX = MORROS_PLAYABLE_BOUNDS.minX - 90;
    const maxX = MORROS_PLAYABLE_BOUNDS.maxX + 160;
    const minZ = MORROS_PLAYABLE_BOUNDS.minZ - 110;
    const maxZ = MORROS_PLAYABLE_BOUNDS.maxZ + 110;

    const isInsideSpawnCore = (x: number, z: number) =>
      Math.hypot(x - MORROS_SPAWN_POINT.x, z - MORROS_SPAWN_POINT.z) < 18 ||
      (x >= MORROS_VALE_VENTOS_BOUNDS.minX + 18 &&
        x <= MORROS_VALE_VENTOS_BOUNDS.maxX - 18 &&
        z >= MORROS_VALE_VENTOS_BOUNDS.minZ + 14 &&
        z <= MORROS_VALE_VENTOS_BOUNDS.maxZ - 20);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. Rural Shrubs / Arbustos (natural medium-olive/forest greens matching Images 2 & 3)
    const bushPalette = ['#4b7a30', '#588938', '#416c29', '#649240', '#4f7e34'];
    const bushMats: THREE.Matrix4[] = [];
    const bushCols: number[] = [];
    for (let attempt = 0; attempt < bushTarget * 5 && bushMats.length < bushTarget; attempt++) {
      let bx: number;
      let bz: number;
      const mode = attempt % 10;
      if (mode < 5 && morrosTrees.length > 0) {
        // Cluster organically under/around tree groves
        const t = morrosTrees[Math.floor(rng() * morrosTrees.length)];
        const ang = rng() * Math.PI * 2;
        const rad = 2.6 + rng() * 11.5;
        bx = t.x + Math.cos(ang) * rad;
        bz = t.z + Math.sin(ang) * rad;
      } else if (mode < 8) {
        // Follow rolling morro slopes
        const h = MORROS_HILLS[Math.floor(rng() * MORROS_HILLS.length)];
        const ang = rng() * Math.PI * 2;
        const rad = 0.2 + rng() * 0.9;
        bx = h.x + Math.cos(ang) * h.rx * rad;
        bz = h.z + Math.sin(ang) * h.rz * rad;
      } else {
        bx = minX + rng() * (maxX - minX);
        bz = minZ + rng() * (maxZ - minZ);
      }
      if (bx < minX || bx > maxX || bz < minZ || bz > maxZ) continue;
      if (isInsideSpawnCore(bx, bz)) continue;
      if (getMorrosRoadSurfaceAt(bx, bz).shoulderMask > 0.35) continue;

      const by = terrainHeightAt(bx, bz) - 0.08;
      const s = 0.85 + rng() * 1.45;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
      dummy.scale.set(s * (0.9 + rng() * 0.35), s * (0.72 + rng() * 0.45), s * (0.9 + rng() * 0.35));
      dummy.updateMatrix();
      bushMats.push(dummy.matrix.clone());
      color.set(bushPalette[Math.floor(rng() * bushPalette.length)]);
      bushCols.push(color.getHex());
    }

    if (bushMats.length > 0) {
      const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushMats.length);
      bushMesh.castShadow = castShadows && !isLowEnd;
      bushMesh.receiveShadow = true;
      for (let i = 0; i < bushMats.length; i++) {
        bushMesh.setMatrixAt(i, bushMats[i]);
        bushMesh.setColorAt(i, color.setHex(bushCols[i]));
      }
      bushMesh.instanceMatrix.needsUpdate = true;
      if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
      bushMesh.computeBoundingSphere();
      this.group.add(bushMesh);
    }

    // 2. Wild Grass / Capim clumps (soft olive-sage/golden-straw tones blending smoothly into terrain degradê)
    const grassPalette = ['#73823d', '#819046', '#677535', '#8c964e', '#7a8742'];
    const grassMats: THREE.Matrix4[] = [];
    const grassCols: number[] = [];
    for (let attempt = 0; attempt < grassTarget * 3 && grassMats.length < grassTarget; attempt++) {
      let gx: number;
      let gz: number;
      if (attempt % 5 === 0) {
        // Extra detail near spawn valley & visible slopes
        gx = MORROS_SPAWN_POINT.x + (rng() - 0.5) * 340;
        gz = MORROS_SPAWN_POINT.z + (rng() - 0.5) * 300;
      } else {
        gx = minX + rng() * (maxX - minX);
        gz = minZ + rng() * (maxZ - minZ);
      }
      if (gx < minX || gx > maxX || gz < minZ || gz > maxZ) continue;
      const road = getMorrosRoadSurfaceAt(gx, gz);
      if (road.shoulderMask > 0.52) continue;

      // Shorter, sparser tufts inside Vale dos Ventos center so player sightline stays clean
      const inSpawn = isInsideSpawnCore(gx, gz);
      if (inSpawn && rng() > 0.25) continue;

      const gy = terrainHeightAt(gx, gz) - 0.04;
      const s = inSpawn ? 0.55 + rng() * 0.45 : 0.78 + rng() * 1.1;
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s * (0.9 + rng() * 0.4), s * (0.65 + rng() * 0.65), s * (0.9 + rng() * 0.4));
      dummy.updateMatrix();
      grassMats.push(dummy.matrix.clone());
      color.set(grassPalette[Math.floor(rng() * grassPalette.length)]);
      grassCols.push(color.getHex());
    }

    if (grassMats.length > 0) {
      const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassMats.length);
      grassMesh.castShadow = false;
      grassMesh.receiveShadow = true;
      for (let i = 0; i < grassMats.length; i++) {
        grassMesh.setMatrixAt(i, grassMats[i]);
        grassMesh.setColorAt(i, color.setHex(grassCols[i]));
      }
      grassMesh.instanceMatrix.needsUpdate = true;
      if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
      grassMesh.computeBoundingSphere();
      this.group.add(grassMesh);
    }

    // 3. Ferns / Broadleaf ground plants tucked around shaded tree bases & hill hollows
    const fernPalette = ['#46702d', '#548035', '#608c3c', '#3d6327'];
    const fernMats: THREE.Matrix4[] = [];
    const fernCols: number[] = [];
    for (let attempt = 0; attempt < fernTarget * 4 && fernMats.length < fernTarget; attempt++) {
      let fx: number;
      let fz: number;
      if (morrosTrees.length > 0 && attempt % 4 !== 0) {
        const t = morrosTrees[Math.floor(rng() * morrosTrees.length)];
        const ang = rng() * Math.PI * 2;
        const rad = 1.6 + rng() * 6.8;
        fx = t.x + Math.cos(ang) * rad;
        fz = t.z + Math.sin(ang) * rad;
      } else {
        fx = minX + rng() * (maxX - minX);
        fz = minZ + rng() * (maxZ - minZ);
      }
      if (fx < minX || fx > maxX || fz < minZ || fz > maxZ) continue;
      if (isInsideSpawnCore(fx, fz)) continue;
      if (getMorrosRoadSurfaceAt(fx, fz).shoulderMask > 0.35) continue;

      const fy = terrainHeightAt(fx, fz) - 0.02;
      const s = 0.72 + rng() * 0.85;
      dummy.position.set(fx, fy, fz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.85 + rng() * 0.45), s);
      dummy.updateMatrix();
      fernMats.push(dummy.matrix.clone());
      color.set(fernPalette[Math.floor(rng() * fernPalette.length)]);
      fernCols.push(color.getHex());
    }

    if (fernMats.length > 0) {
      const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, fernMats.length);
      fernMesh.castShadow = false;
      fernMesh.receiveShadow = true;
      for (let i = 0; i < fernMats.length; i++) {
        fernMesh.setMatrixAt(i, fernMats[i]);
        fernMesh.setColorAt(i, color.setHex(fernCols[i]));
      }
      fernMesh.instanceMatrix.needsUpdate = true;
      if (fernMesh.instanceColor) fernMesh.instanceColor.needsUpdate = true;
      fernMesh.computeBoundingSphere();
      this.group.add(fernMesh);
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
  }
}
