import * as THREE from 'three';
import {
  ARENA_PIPAO_BOUNDS,
  CANAVIAL_BOUNDS,
  estradaCanavialCenterZ,
  getCaneVegetationAt,
  PIPAO_JUNCTION_ROAD_X,
  PIPAO_JUNCTION_Z,
} from './pipaoRabioludoLayout';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

interface CaneChunkRecord {
  mesh: THREE.InstancedMesh;
  cx: number;
  cz: number;
}

/**
 * Merges a collection of vertex-colored triangular buffers into a single compact BufferGeometry
 * (normalized so y ∈ [0, 1] represents stalk height, allowing vertical scale = caneHeightM).
 */
function buildSugarcaneClumpGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    ca: THREE.Color,
    cb: THREE.Color,
    cc: THREE.Color,
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    colors.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  };

  const pushQuad = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dy: number,
    dz: number,
    cBottom: THREE.Color,
    cTop: THREE.Color,
  ) => {
    pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, cBottom, cBottom, cTop);
    pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, cBottom, cTop, cTop);
  };

  const cStalkBase = new THREE.Color('#6f7432');
  const cStalkMid = new THREE.Color('#5c7e2a');
  const cStalkTop = new THREE.Color('#6c9e32');
  const cBladeBase = new THREE.Color('#4c8526');
  const cBladeMid = new THREE.Color('#67a630');
  const cBladeTip = new THREE.Color('#86be3b');

  // 4 slender upright sugarcane stalks clustered naturally in a clump
  const stalkOffsets: Array<{ ox: number; oz: number; leanX: number; leanZ: number; h: number }> = [
    { ox: -0.24, oz: -0.16, leanX: -0.07, leanZ: -0.05, h: 0.96 },
    { ox: 0.24, oz: -0.12, leanX: 0.08, leanZ: -0.03, h: 1.0 },
    { ox: -0.06, oz: 0.26, leanX: -0.02, leanZ: 0.09, h: 0.93 },
    { ox: 0.18, oz: 0.2, leanX: 0.06, leanZ: 0.07, h: 0.97 },
  ];

  const halfStalkW = 0.068;
  for (let s = 0; s < stalkOffsets.length; s++) {
    const st = stalkOffsets[s];
    const ang = s * 2.094;
    const px = Math.cos(ang) * halfStalkW;
    const pz = Math.sin(ang) * halfStalkW;
    const px2 = -Math.sin(ang) * halfStalkW;
    const pz2 = Math.cos(ang) * halfStalkW;

    // Crossed upright stalk planes for solid 360-degree silhouette
    const midY = st.h * 0.52;
    const midX = st.ox + st.leanX * 0.4;
    const midZ = st.oz + st.leanZ * 0.4;
    const topX = st.ox + st.leanX;
    const topZ = st.oz + st.leanZ;

    pushQuad(
      st.ox - px,
      0,
      st.oz - pz,
      st.ox + px,
      0,
      st.oz + pz,
      midX + px * 0.85,
      midY,
      midZ + pz * 0.85,
      midX - px * 0.85,
      midY,
      midZ - pz * 0.85,
      cStalkBase,
      cStalkMid,
    );
    pushQuad(
      st.ox - px2,
      0,
      st.oz - pz2,
      st.ox + px2,
      0,
      st.oz + pz2,
      midX + px2 * 0.85,
      midY,
      midZ + pz2 * 0.85,
      midX - px2 * 0.85,
      midY,
      midZ - pz2 * 0.85,
      cStalkBase,
      cStalkMid,
    );
    pushQuad(
      midX - px * 0.85,
      midY,
      midZ - pz * 0.85,
      midX + px * 0.85,
      midY,
      midZ + pz * 0.85,
      topX + px * 0.55,
      st.h,
      topZ + pz * 0.55,
      topX - px * 0.55,
      st.h,
      topZ - pz * 0.55,
      cStalkMid,
      cStalkTop,
    );
  }

  // 12 arching broadleaf sugarcane blades across mid-stalk and upper crown for tall dense wall visibility
  const leafCount = 12;
  for (let l = 0; l < leafCount; l++) {
    const ang = (l / leafCount) * Math.PI * 2 + (l % 2 === 0 ? 0.16 : -0.14);
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    const perpX = -dirZ;
    const perpZ = dirX;

    const isUpperCrown = l % 2 === 0;
    const baseY = isUpperCrown ? 0.62 + (l % 3) * 0.11 : 0.32 + (l % 3) * 0.09;
    const midY = baseY + (isUpperCrown ? 0.24 : 0.21);
    const tipY = baseY + (isUpperCrown ? 0.08 : 0.02) + (l % 2) * 0.05;
    const reachMid = isUpperCrown ? 0.72 + (l % 2) * 0.14 : 0.84 + (l % 2) * 0.14;
    const reachTip = isUpperCrown ? 1.54 + (l % 3) * 0.16 : 1.72 + (l % 3) * 0.16;
    const w0 = 0.14;
    const w1 = 0.12;

    const rx0 = dirX * 0.12;
    const rz0 = dirZ * 0.12;
    const rx1 = dirX * reachMid;
    const rz1 = dirZ * reachMid;
    const rx2 = dirX * reachTip;
    const rz2 = dirZ * reachTip;

    // Inner rising blade segment
    pushQuad(
      rx0 - perpX * w0,
      baseY,
      rz0 - perpZ * w0,
      rx0 + perpX * w0,
      baseY,
      rz0 + perpZ * w0,
      rx1 + perpX * w1,
      midY,
      rz1 + perpZ * w1,
      rx1 - perpX * w1,
      midY,
      rz1 - perpZ * w1,
      cBladeBase,
      cBladeMid,
    );
    // Arching tapered outer leaf tip
    pushTri(
      rx1 - perpX * w1,
      midY,
      rz1 - perpZ * w1,
      rx1 + perpX * w1,
      midY,
      rz1 + perpZ * w1,
      rx2,
      tipY,
      rz2,
      cBladeMid,
      cBladeMid,
      cBladeTip,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildSignCanvasTexture(line1: string, line2: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5a381e';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#d9b578';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 488, 232);

    ctx.fillStyle = '#f8f0dc';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(line1, 256, 108);

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(line2, 256, 174);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Renders the giant Pipão Rabioludo sugarcane field (chunked InstancedMesh with distance culling
 * & GPU breeze sway) plus rural roadside wayfinding signage—zero decorative kites, zero auto-bots,
 * and zero obstacles inside the giant open kite-flying arena.
 */
export class PipaoRabioludoWorldManager {
  public readonly root = new THREE.Group();
  private readonly chunks: CaneChunkRecord[] = [];
  private readonly caneGeo: THREE.BufferGeometry;
  private readonly caneMat: THREE.MeshStandardMaterial;
  private readonly signDisposables: Array<{ dispose: () => void }> = [];
  private readonly windUniform = { value: 0 };
  private readonly isSoftwareGl: boolean;

  constructor(
    terrainHeightAt: (x: number, z: number) => number,
    isSoftwareGl = false,
  ) {
    this.root.name = 'pipao-rabioludo-world';
    this.isSoftwareGl = isSoftwareGl;
    this.caneGeo = buildSugarcaneClumpGeometry();

    this.caneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.caneMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uWindTime;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float caneHeightFactor = max(0.0, position.y);
          float worldSeed = 0.0;
          #ifdef USE_INSTANCING
            worldSeed = instanceMatrix[3][0] * 0.09 + instanceMatrix[3][2] * 0.07;
          #endif
          float sway = (0.045 + sin(uWindTime * 1.9 + worldSeed) * 0.085) * caneHeightFactor * caneHeightFactor;
          float crossSway = cos(uWindTime * 1.35 + worldSeed * 1.2) * 0.028 * caneHeightFactor * caneHeightFactor;
          transformed.x += sway;
          transformed.z += sway * 0.12 + crossSway;`,
        );
    };

    this.buildChunkedSugarcane(terrainHeightAt);
    this.buildRoadsideSigns(terrainHeightAt);
  }

  private buildChunkedSugarcane(terrainHeightAt: (x: number, z: number) => number): void {
    const rand = seededRandom(20261215);
    const cols = 9;
    const rows = 8;
    const spanMinX = CANAVIAL_BOUNDS.minX - 24;
    const spanX = CANAVIAL_BOUNDS.maxX - spanMinX;
    const spanZ = CANAVIAL_BOUNDS.maxZ - CANAVIAL_BOUNDS.minZ;
    const cellW = spanX / cols;
    const cellL = spanZ / rows;

    const rowStep = this.isSoftwareGl ? 3.35 : 2.85;
    const clumpStep = this.isSoftwareGl ? 3.25 : 2.75;

    const dummy = new THREE.Object3D();
    const colorWork = new THREE.Color();
    const cFresh = new THREE.Color('#ffffff');
    const cSunlit = new THREE.Color('#eef9be');
    const cDeep = new THREE.Color('#c7e29f');

    for (let c = 0; c < cols; c++) {
      const xMin = spanMinX + c * cellW;
      const xMax = xMin + cellW;
      for (let r = 0; r < rows; r++) {
        const zMin = CANAVIAL_BOUNDS.minZ + r * cellL;
        const zMax = zMin + cellL;

        const placements: Array<{
          x: number;
          y: number;
          z: number;
          rotY: number;
          sx: number;
          sy: number;
          sz: number;
          tint: number;
        }> = [];

        let rowIdx = 0;
        for (let z = zMin + 1.0; z < zMax - 0.6; z += rowStep) {
          const stagger = (rowIdx % 2) * (clumpStep * 0.5);
          rowIdx += 1;
          for (let x = xMin + 0.9 + stagger; x < xMax - 0.6; x += clumpStep) {
            const px = x + (rand() - 0.5) * 1.15;
            const pz = z + (rand() - 0.5) * 1.05;
            const cane = getCaneVegetationAt(px, pz);
            if (!cane.inCane) continue;

            const py = terrainHeightAt(px, pz);
            const horizScale = (this.isSoftwareGl ? 1.24 : 1.12) + rand() * 0.24;
            placements.push({
              x: px,
              y: py - 0.05,
              z: pz,
              rotY: rand() * Math.PI * 2,
              sx: horizScale,
              sy: cane.heightM * (0.94 + rand() * 0.14),
              sz: horizScale,
              tint: cane.bedVariant * 0.65 + rand() * 0.35,
            });
          }
        }

        if (placements.length === 0) continue;

        const mesh = new THREE.InstancedMesh(this.caneGeo, this.caneMat, placements.length);
        mesh.name = `canavial-chunk-${c}-${r}`;
        mesh.castShadow = false;
        mesh.receiveShadow = true;

        for (let i = 0; i < placements.length; i++) {
          const p = placements[i];
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.scale.set(p.sx, p.sy, p.sz);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);

          if (p.tint < 0.45) {
            colorWork.copy(cDeep).lerp(cFresh, p.tint / 0.45);
          } else {
            colorWork.copy(cFresh).lerp(cSunlit, (p.tint - 0.45) / 0.55);
          }
          mesh.setColorAt(i, colorWork);
        }

        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();

        const cx = (xMin + xMax) * 0.5;
        const cz = (zMin + zMax) * 0.5;
        this.root.add(mesh);
        this.chunks.push({ mesh, cx, cz });
      }
    }
  }

  private buildRoadsideSigns(terrainHeightAt: (x: number, z: number) => number): void {
    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 2.5, 8);
    const boardGeo = new THREE.BoxGeometry(2.8, 1.35, 0.12);
    const postMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 });
    this.signDisposables.push(postGeo, boardGeo, postMat);

    const makeSign = (
      x: number,
      z: number,
      rotY: number,
      line1: string,
      line2: string,
    ) => {
      const tex = buildSignCanvasTexture(line1, line2);
      const faceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: tex,
        roughness: 0.85,
      });
      this.signDisposables.push(tex, faceMat);

      const g = new THREE.Group();
      const y = terrainHeightAt(x, z);
      g.position.set(x, y, z);
      g.rotation.y = rotY;

      const postL = new THREE.Mesh(postGeo, postMat);
      postL.position.set(-0.95, 1.25, 0);
      const postR = new THREE.Mesh(postGeo, postMat);
      postR.position.set(0.95, 1.25, 0);
      const board = new THREE.Mesh(boardGeo, [
        postMat,
        postMat,
        postMat,
        postMat,
        faceMat,
        faceMat,
      ]);
      board.position.set(0, 2.15, 0);
      g.add(postL, postR, board);
      this.root.add(g);
    };

    // 1. Directional wooden signpost at the Estrada do Festival junction pointing East
    makeSign(
      PIPAO_JUNCTION_ROAD_X + 12.5,
      PIPAO_JUNCTION_Z - 9.2,
      -Math.PI / 2,
      'PIPÃO RABIOLUDO →',
      'Estrada do Canavial (1,9 km)',
    );

    // 2. Roadside welcome board at the open Arena entrance (strictly off road & outside Arena)
    const arenaSignX = ARENA_PIPAO_BOUNDS.centerX - 18;
    const arenaSignZ = estradaCanavialCenterZ(arenaSignX) + 9.4;
    makeSign(
      arenaSignX,
      arenaSignZ,
      0,
      'PIPÃO RABIOLUDO',
      'Arena Livre · Antes do Canavial',
    );

    // 3. Canavial border sign where sugarcane begins
    const caneSignX = CANAVIAL_BOUNDS.minX - 24;
    const caneSignZ = estradaCanavialCenterZ(caneSignX) - 9.4;
    makeSign(
      caneSignX,
      caneSignZ,
      Math.PI,
      'CANAVIAL GIGANTE',
      'Carros apenas nas estradas',
    );
  }

  public update(
    elapsedSec: number,
    focusX: number,
    focusZ: number,
    isEditor: boolean,
  ): void {
    this.windUniform.value = elapsedSec;

    // Show roadside junction signage near Estrada do Festival turnoff, and keep chunks distance-culled
    const nearJunction = Math.abs(focusZ - PIPAO_JUNCTION_Z) < 320 && focusX > -80;
    const inExtendedEast = focusX > 460;
    if (!inExtendedEast && !nearJunction && !isEditor) {
      this.root.visible = false;
      return;
    }
    this.root.visible = true;

    const visRadius = isEditor ? 980 : this.isSoftwareGl ? 360 : 470;
    const maxDistSq = visRadius * visRadius;
    for (let i = 0; i < this.chunks.length; i++) {
      const ch = this.chunks[i];
      const dx = ch.cx - focusX;
      const dz = ch.cz - focusZ;
      ch.mesh.visible = dx * dx + dz * dz <= maxDistSq;
    }
  }

  public dispose(): void {
    this.caneGeo.dispose();
    this.caneMat.dispose();
    for (const d of this.signDisposables) {
      d.dispose();
    }
  }
}
