import * as THREE from 'three';
import { sharedFoliageWindUniforms } from './materialShaders';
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

export interface PipaoWorldUpdateOptions {
  maxDistM?: number;
  lod0DistM?: number;
  lod1DistM?: number;
  densityScale?: number;
  receiveShadow?: boolean;
  frustum?: THREE.Frustum | null;
}

export interface PipaoWorldRenderStats {
  totalChunks: number;
  visibleChunks: number;
  lod0Chunks: number;
  lod1Chunks: number;
  lod2Chunks: number;
  visibleClumps: number;
  visibleTriangles: number;
  densityScale: number;
}

interface CaneChunkRecord {
  lod0: THREE.InstancedMesh;
  lod1: THREE.InstancedMesh;
  lod2: THREE.InstancedMesh;
  grassTufts: THREE.InstancedMesh | null;
  grassMaxCount: number;
  maxCount: number;
  cx: number;
  cz: number;
  boundingSphere: THREE.Sphere;
  horizRadius: number;
}

const LOD0_TRIS = 36;
const LOD1_TRIS = 12;
const LOD2_TRIS = 4;
const GRASS_TUFT_TRIS = 4;

function pushTri(
  positions: number[],
  normals: number[],
  colors: number[],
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
): void {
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
}

function pushQuad(
  positions: number[],
  normals: number[],
  colors: number[],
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
): void {
  pushTri(positions, normals, colors, ax, ay, az, bx, by, bz, cx, cy, cz, cBottom, cBottom, cTop);
  pushTri(positions, normals, colors, ax, ay, az, cx, cy, cz, dx, dy, dz, cBottom, cTop, cTop);
}

function finalizeCaneGeometry(
  positions: number[],
  normals: number[],
  colors: number[],
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * LOD0 (Near, 36 tris): 3 crossed upright stalks + 8 arching broadleaf blades.
 * Preserves the full lush, towering, tactile sugarcane clump look up close while cutting 40% tris vs 60-tri baseline.
 */
function buildSugarcaneClumpLod0Geometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const cStalkBase = new THREE.Color('#807537');
  const cStalkTop = new THREE.Color('#6a9b31');
  const cBladeBase = new THREE.Color('#4a8325');
  const cBladeMid = new THREE.Color('#66a52f');
  const cBladeTip = new THREE.Color('#87bf3d');

  const stalkOffsets: Array<{ ox: number; oz: number; leanX: number; leanZ: number; h: number }> = [
    { ox: -0.22, oz: -0.16, leanX: -0.07, leanZ: -0.05, h: 0.96 },
    { ox: 0.24, oz: -0.1, leanX: 0.08, leanZ: -0.03, h: 1.0 },
    { ox: -0.02, oz: 0.24, leanX: 0.02, leanZ: 0.08, h: 0.94 },
  ];

  const halfStalkW = 0.078;
  for (let s = 0; s < stalkOffsets.length; s++) {
    const st = stalkOffsets[s];
    const ang = s * 2.094;
    const px = Math.cos(ang) * halfStalkW;
    const pz = Math.sin(ang) * halfStalkW;
    const px2 = -Math.sin(ang) * halfStalkW;
    const pz2 = Math.cos(ang) * halfStalkW;
    const topX = st.ox + st.leanX;
    const topZ = st.oz + st.leanZ;

    pushQuad(
      positions,
      normals,
      colors,
      st.ox - px,
      0,
      st.oz - pz,
      st.ox + px,
      0,
      st.oz + pz,
      topX + px * 0.65,
      st.h,
      topZ + pz * 0.65,
      topX - px * 0.65,
      st.h,
      topZ - pz * 0.65,
      cStalkBase,
      cStalkTop,
    );
    pushQuad(
      positions,
      normals,
      colors,
      st.ox - px2,
      0,
      st.oz - pz2,
      st.ox + px2,
      0,
      st.oz + pz2,
      topX + px2 * 0.65,
      st.h,
      topZ + pz2 * 0.65,
      topX - px2 * 0.65,
      st.h,
      topZ - pz2 * 0.65,
      cStalkBase,
      cStalkTop,
    );
  }

  const leafCount = 8;
  for (let l = 0; l < leafCount; l++) {
    const ang = (l / leafCount) * Math.PI * 2 + (l % 2 === 0 ? 0.16 : -0.14);
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    const perpX = -dirZ;
    const perpZ = dirX;

    const isUpperCrown = l % 2 === 0;
    const baseY = isUpperCrown ? 0.62 + (l % 3) * 0.09 : 0.34 + (l % 3) * 0.08;
    const midY = baseY + (isUpperCrown ? 0.24 : 0.21);
    const tipY = baseY + (isUpperCrown ? 0.08 : 0.02) + (l % 2) * 0.05;
    const reachMid = isUpperCrown ? 0.76 + (l % 2) * 0.14 : 0.88 + (l % 2) * 0.14;
    const reachTip = isUpperCrown ? 1.58 + (l % 3) * 0.16 : 1.76 + (l % 3) * 0.16;
    const w0 = 0.17;
    const w1 = 0.14;

    const rx0 = dirX * 0.12;
    const rz0 = dirZ * 0.12;
    const rx1 = dirX * reachMid;
    const rz1 = dirZ * reachMid;
    const rx2 = dirX * reachTip;
    const rz2 = dirZ * reachTip;

    pushQuad(
      positions,
      normals,
      colors,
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
    pushTri(
      positions,
      normals,
      colors,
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

  return finalizeCaneGeometry(positions, normals, colors);
}

/**
 * LOD1 (Mid distance, 12 tris): 2 full-height crossed leafy stem ribbons + 4 wide arching crown fronds.
 * 5x fewer triangles than baseline while preserving tall dense silhouette.
 */
function buildSugarcaneClumpLod1Geometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const cBase = new THREE.Color('#5a752a');
  const cMid = new THREE.Color('#649c2f');
  const cTip = new THREE.Color('#83ba3a');

  // 2 wide crossed leafy cane cores (4 tris)
  const coreW = 0.62;
  pushQuad(positions, normals, colors, -coreW, 0, 0, coreW, 0, 0, coreW * 0.85, 1.0, 0, -coreW * 0.85, 1.0, 0, cBase, cMid);
  pushQuad(positions, normals, colors, 0, 0, -coreW, 0, 0, coreW, 0, 1.0, coreW * 0.85, 0, 1.0, -coreW * 0.85, cBase, cMid);

  // 4 broad arching crown fronds (8 tris)
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.35;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const px = -dz * 0.34;
    const pz = dx * 0.34;
    const baseY = i % 2 === 0 ? 0.56 : 0.44;
    const tipY = i % 2 === 0 ? 0.88 : 0.72;
    const reach = 1.48;
    pushQuad(
      positions,
      normals,
      colors,
      dx * 0.14 - px,
      baseY,
      dz * 0.14 - pz,
      dx * 0.14 + px,
      baseY,
      dz * 0.14 + pz,
      dx * reach + px * 0.55,
      tipY,
      dz * reach + pz * 0.55,
      dx * reach - px * 0.55,
      tipY,
      dz * reach - pz * 0.55,
      cMid,
      cTip,
    );
  }

  return finalizeCaneGeometry(positions, normals, colors);
}

/**
 * LOD2 (Far distance, 4 tris): 2 orthogonal tall crossed canopy planes.
 * 15x fewer triangles than baseline; pairs with smooth vertical ground-taper near cutoff distance.
 */
function buildSugarcaneClumpLod2Geometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const cBase = new THREE.Color('#537328');
  const cTop = new THREE.Color('#7eb438');
  const span = 1.18;

  pushQuad(positions, normals, colors, -span, 0, 0, span, 0, 0, span * 0.95, 1.0, 0, -span * 0.95, 1.0, 0, cBase, cTop);
  pushQuad(positions, normals, colors, 0, 0, -span, 0, 0, span, 0, 1.0, span * 0.95, 0, 1.0, -span * 0.95, cBase, cTop);

  return finalizeCaneGeometry(positions, normals, colors);
}

/**
 * 4-triangle crossed ground grass & dry sugarcane straw tuft for close-range Canavial ground relief.
 */
function buildGroundGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const cBase = new THREE.Color('#4c5c26');
  const cTip = new THREE.Color('#7ca236');
  const cStraw = new THREE.Color('#a48d4e');
  pushQuad(positions, normals, colors, -0.34, 0, -0.06, 0.34, 0, 0.06, 0.42, 0.42, 0.10, -0.42, 0.42, -0.10, cBase, cTip);
  pushQuad(positions, normals, colors, -0.06, 0, -0.34, 0.06, 0, 0.34, 0.10, 0.36, 0.40, -0.10, 0.36, -0.40, cBase, cStraw);
  return finalizeCaneGeometry(positions, normals, colors);
}

function buildSignCanvasTexture(line1: string, line2: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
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
 * Renders the giant Pipão Rabioludo sugarcane field using:
 * - 3-tier LOD chunked InstancedMesh (36 / 12 / 4 tris per clump)
 * - Shared instanceMatrix + instanceColor GPU buffers across LODs (0 extra matrix memory)
 * - 3D Frustum + distance culling on a fine 16x14 grid
 * - Deterministic shuffled instance order for smooth quality-tier density scaling
 * - Lightweight MeshLambertMaterial for mid/far LODs + smooth horizon taper (no abrupt pop-out)
 */
export class PipaoRabioludoWorldManager {
  public readonly root = new THREE.Group();
  private readonly chunks: CaneChunkRecord[] = [];
  private readonly caneGeoLod0: THREE.BufferGeometry;
  private readonly caneGeoLod1: THREE.BufferGeometry;
  private readonly caneGeoLod2: THREE.BufferGeometry;
  private readonly grassTuftGeo: THREE.BufferGeometry;
  private readonly caneMatLod0: THREE.MeshStandardMaterial;
  private readonly caneMatLod1: THREE.MeshLambertMaterial;
  private readonly caneMatLod2: THREE.MeshLambertMaterial;
  private readonly grassTuftMat: THREE.MeshStandardMaterial;
  private readonly signDisposables: Array<{ dispose: () => void }> = [];
  private readonly windUniform = { value: 0 };
  private readonly focusXZUniform = { value: new THREE.Vector2(ARENA_PIPAO_BOUNDS.centerX, ARENA_PIPAO_BOUNDS.centerZ) };
  private readonly fadeRangeUniform = { value: new THREE.Vector2(310, 420) };
  private readonly isSoftwareGl: boolean;
  private lastReceiveShadow: boolean;
  private lastDensityScale = 1.0;
  private lastStats: PipaoWorldRenderStats = {
    totalChunks: 0,
    visibleChunks: 0,
    lod0Chunks: 0,
    lod1Chunks: 0,
    lod2Chunks: 0,
    visibleClumps: 0,
    visibleTriangles: 0,
    densityScale: 1.0,
  };

  constructor(
    terrainHeightAt: (x: number, z: number) => number,
    isSoftwareGl = false,
  ) {
    this.root.name = 'pipao-rabioludo-world';
    this.isSoftwareGl = isSoftwareGl;
    this.lastReceiveShadow = !isSoftwareGl;

    this.caneGeoLod0 = buildSugarcaneClumpLod0Geometry();
    this.caneGeoLod1 = buildSugarcaneClumpLod1Geometry();
    this.caneGeoLod2 = buildSugarcaneClumpLod2Geometry();
    this.grassTuftGeo = buildGroundGrassTuftGeometry();

    const applyWindShader = (mat: THREE.Material, withLeafDetail = false) => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = this.windUniform;
        shader.uniforms.uWindDirXZ = sharedFoliageWindUniforms.uWindDirXZ;
        shader.uniforms.uWindStrength = sharedFoliageWindUniforms.uWindStrength;
        shader.uniforms.uWindDetail = sharedFoliageWindUniforms.uWindDetail;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>\nuniform float uWindTime;\nuniform vec2 uWindDirXZ;\nuniform float uWindStrength;\nuniform float uWindDetail;${
              withLeafDetail ? '\nvarying vec3 vCaneLocalPos;\nvarying vec3 vCaneWorldPos;' : ''
            }`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            ${
              withLeafDetail
                ? `vCaneLocalPos = position;
            #ifdef USE_INSTANCING
              vCaneWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
            #else
              vCaneWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
            #endif`
                : ''
            }
            float caneHeightFactor = max(0.0, position.y);
            vec2 instWorldXZ = vec2(0.0);
            vec2 localWind = uWindDirXZ;
            #ifdef USE_INSTANCING
              instWorldXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
              float c0 = max(length(instanceMatrix[0].xyz), 0.001);
              float c2 = max(length(instanceMatrix[2].xyz), 0.001);
              vec2 rawLw = vec2(
                dot(uWindDirXZ, instanceMatrix[0].xz) / (c0 * c0),
                dot(uWindDirXZ, instanceMatrix[2].xz) / (c2 * c2)
              );
              float lwL = length(rawLw);
              if (lwL > 0.0001) localWind = rawLw / lwL;
            #endif
            float gustProj = dot(instWorldXZ, uWindDirXZ);
            float worldSeed = instWorldXZ.x * 0.09 + instWorldXZ.y * 0.07;
            float wave = sin(uWindTime * 1.75 - gustProj * 0.095) * 0.62
              + cos(uWindTime * 1.12 + worldSeed) * 0.38;
            float swayMag = (0.036 + 0.078 * wave) * uWindStrength * caneHeightFactor * caneHeightFactor;
            vec2 perpWind = vec2(-localWind.y, localWind.x);
            float crossSway = cos(uWindTime * 1.45 + worldSeed * 1.35) * 0.024 * uWindStrength * caneHeightFactor * caneHeightFactor;
            transformed.x += localWind.x * swayMag + perpWind.x * crossSway;
            transformed.z += localWind.y * swayMag + perpWind.y * crossSway;
            if (uWindDetail > 0.05) {
              float bladeRipple = sin(uWindTime * 3.8 + worldSeed * 2.1 + position.x * 2.4) * 0.016 * uWindStrength * uWindDetail * caneHeightFactor;
              transformed.y += bladeRipple;
            }`,
          );
        if (withLeafDetail) {
          shader.fragmentShader =
            `varying vec3 vCaneLocalPos;\nvarying vec3 vCaneWorldPos;\n` +
            shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            // Sugarcane node rings near stalk base + fibrous leaf ribs & golden straw mulch transition
            float caneFibers = 0.92 + 0.08 * sin(vCaneWorldPos.x * 26.0 + vCaneWorldPos.z * 22.0);
            float nodeBands = 1.0 - 0.14 * exp(-pow(fract(vCaneLocalPos.y * 5.2) - 0.5, 2.0) * 48.0) * (1.0 - smoothstep(0.15, 0.72, vCaneLocalPos.y));
            float dryBaseMix = (1.0 - smoothstep(0.02, 0.28, vCaneLocalPos.y)) * 0.36;
            diffuseColor.rgb = mix(diffuseColor.rgb * caneFibers * nodeBands, vec3(0.48, 0.42, 0.20), dryBaseMix);
            `,
          );
        }
      };
    };

    this.caneMatLod0 = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    });
    applyWindShader(this.caneMatLod0, true);

    this.caneMatLod1 = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    applyWindShader(this.caneMatLod1, false);

    this.grassTuftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.22,
      side: THREE.DoubleSide,
    });
    applyWindShader(this.grassTuftMat, false);

    this.caneMatLod2 = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    this.caneMatLod2.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windUniform;
      shader.uniforms.uWindDirXZ = sharedFoliageWindUniforms.uWindDirXZ;
      shader.uniforms.uWindStrength = sharedFoliageWindUniforms.uWindStrength;
      shader.uniforms.uFocusXZ = this.focusXZUniform;
      shader.uniforms.uFadeRange = this.fadeRangeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uWindTime;\nuniform vec2 uWindDirXZ;\nuniform float uWindStrength;\nuniform vec2 uFocusXZ;\nuniform vec2 uFadeRange;',
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec2 instXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
            float caneH = max(0.0, position.y);
            float gustProj = dot(instXZ, uWindDirXZ);
            float wave = sin(uWindTime * 1.75 - gustProj * 0.095) * 0.62;
            float swayMag = (0.030 + 0.055 * wave) * uWindStrength * caneH * caneH;
            float c0 = max(length(instanceMatrix[0].xyz), 0.001);
            float c2 = max(length(instanceMatrix[2].xyz), 0.001);
            vec2 rawLw = vec2(
              dot(uWindDirXZ, instanceMatrix[0].xz) / (c0 * c0),
              dot(uWindDirXZ, instanceMatrix[2].xz) / (c2 * c2)
            );
            float lwL = length(rawLw);
            vec2 localWind = lwL > 0.0001 ? rawLw / lwL : uWindDirXZ;
            transformed.x += localWind.x * swayMag;
            transformed.z += localWind.y * swayMag;
            float distHoriz = length(instXZ - uFocusXZ);
            float farFade = 1.0 - smoothstep(uFadeRange.x, uFadeRange.y, distHoriz);
            transformed.y *= mix(0.05, 1.0, farFade);
          #endif`,
        );
    };

    this.buildChunkedSugarcane(terrainHeightAt);
    this.buildRoadsideSigns(terrainHeightAt);
    this.lastStats.totalChunks = this.chunks.length;
  }

  private buildChunkedSugarcane(terrainHeightAt: (x: number, z: number) => number): void {
    const rand = seededRandom(20261215);
    const cols = 16;
    const rows = 14;
    const spanMinX = CANAVIAL_BOUNDS.minX - 24;
    const spanX = CANAVIAL_BOUNDS.maxX - spanMinX;
    const spanZ = CANAVIAL_BOUNDS.maxZ - CANAVIAL_BOUNDS.minZ;
    const cellW = spanX / cols;
    const cellL = spanZ / rows;

    const rowStep = this.isSoftwareGl ? 3.35 : 2.85;
    const clumpStep = this.isSoftwareGl ? 3.25 : 2.75;

    const colorWork = new THREE.Color();
    const cFresh = new THREE.Color('#ffffff');
    const cSunlit = new THREE.Color('#eef9be');
    const cDeep = new THREE.Color('#c7e29f');
    const chunkHorizRadius = Math.hypot(cellW * 0.5, cellL * 0.5) + 2.5;
    const chunkSphereRadius = Math.hypot(cellW * 0.5 + 3.0, cellL * 0.5 + 3.0, 8.0);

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
            const horizScale = (this.isSoftwareGl ? 1.24 : 1.14) + rand() * 0.24;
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

        const count = placements.length;
        if (count === 0) continue;

        // Shuffle deterministically so scaling mesh.count thins clumps uniformly across each chunk
        for (let i = count - 1; i > 0; i--) {
          const j = Math.floor(rand() * (i + 1));
          const tmp = placements[i];
          placements[i] = placements[j];
          placements[j] = tmp;
        }

        const lod0 = new THREE.InstancedMesh(this.caneGeoLod0, this.caneMatLod0, count);
        lod0.name = `canavial-chunk-${c}-${r}-lod0`;
        lod0.castShadow = false;
        lod0.receiveShadow = this.lastReceiveShadow;
        lod0.frustumCulled = false; // managed cleanly per-chunk via update() frustum check

        const matArray = lod0.instanceMatrix.array as Float32Array;
        const colArray = new Float32Array(count * 3);
        let ySum = 0;

        for (let i = 0; i < count; i++) {
          const p = placements[i];
          ySum += p.y;
          const cosY = Math.cos(p.rotY);
          const sinY = Math.sin(p.rotY);
          const mOff = i * 16;
          matArray[mOff] = cosY * p.sx;
          matArray[mOff + 1] = 0;
          matArray[mOff + 2] = -sinY * p.sx;
          matArray[mOff + 3] = 0;
          matArray[mOff + 4] = 0;
          matArray[mOff + 5] = p.sy;
          matArray[mOff + 6] = 0;
          matArray[mOff + 7] = 0;
          matArray[mOff + 8] = sinY * p.sz;
          matArray[mOff + 9] = 0;
          matArray[mOff + 10] = cosY * p.sz;
          matArray[mOff + 11] = 0;
          matArray[mOff + 12] = p.x;
          matArray[mOff + 13] = p.y;
          matArray[mOff + 14] = p.z;
          matArray[mOff + 15] = 1;

          if (p.tint < 0.45) {
            colorWork.copy(cDeep).lerp(cFresh, p.tint / 0.45);
          } else {
            colorWork.copy(cFresh).lerp(cSunlit, (p.tint - 0.45) / 0.55);
          }
          const cOff = i * 3;
          colArray[cOff] = colorWork.r;
          colArray[cOff + 1] = colorWork.g;
          colArray[cOff + 2] = colorWork.b;
        }

        const sharedColorAttr = new THREE.InstancedBufferAttribute(colArray, 3);
        lod0.instanceColor = sharedColorAttr;
        lod0.instanceMatrix.needsUpdate = true;
        sharedColorAttr.needsUpdate = true;

        const lod1 = new THREE.InstancedMesh(this.caneGeoLod1, this.caneMatLod1, count);
        lod1.name = `canavial-chunk-${c}-${r}-lod1`;
        lod1.castShadow = false;
        lod1.receiveShadow = false;
        lod1.frustumCulled = false;
        lod1.instanceMatrix = lod0.instanceMatrix;
        lod1.instanceColor = sharedColorAttr;
        lod1.visible = false;

        const lod2 = new THREE.InstancedMesh(this.caneGeoLod2, this.caneMatLod2, count);
        lod2.name = `canavial-chunk-${c}-${r}-lod2`;
        lod2.castShadow = false;
        lod2.receiveShadow = false;
        lod2.frustumCulled = false;
        lod2.instanceMatrix = lod0.instanceMatrix;
        lod2.instanceColor = sharedColorAttr;
        lod2.visible = false;

        const cx = (xMin + xMax) * 0.5;
        const cz = (zMin + zMax) * 0.5;
        const cy = ySum / count + 2.6;
        const boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), chunkSphereRadius);

        // Lightweight close-range ground grass & straw tufts anchored in cane soil
        const tuftStride = Math.max(4, Math.floor(count / 16));
        const tuftCount = Math.min(18, Math.floor(count / tuftStride));
        let grassTufts: THREE.InstancedMesh | null = null;
        if (tuftCount > 0) {
          grassTufts = new THREE.InstancedMesh(this.grassTuftGeo, this.grassTuftMat, tuftCount);
          grassTufts.name = `canavial-chunk-${c}-${r}-grass`;
          grassTufts.castShadow = false;
          grassTufts.receiveShadow = this.lastReceiveShadow;
          grassTufts.frustumCulled = false;
          grassTufts.visible = false;
          const gMat = grassTufts.instanceMatrix.array as Float32Array;
          for (let ti = 0; ti < tuftCount; ti++) {
            const p = placements[ti * tuftStride];
            const ang = p.rotY + ti * 1.1;
            const sc = 0.85 + (ti % 3) * 0.22;
            const cA = Math.cos(ang);
            const sA = Math.sin(ang);
            const mO = ti * 16;
            gMat[mO] = cA * sc;
            gMat[mO + 1] = 0;
            gMat[mO + 2] = -sA * sc;
            gMat[mO + 3] = 0;
            gMat[mO + 4] = 0;
            gMat[mO + 5] = sc * 0.95;
            gMat[mO + 6] = 0;
            gMat[mO + 7] = 0;
            gMat[mO + 8] = sA * sc;
            gMat[mO + 9] = 0;
            gMat[mO + 10] = cA * sc;
            gMat[mO + 11] = 0;
            gMat[mO + 12] = p.x + 0.55 * cA;
            gMat[mO + 13] = p.y + 0.03;
            gMat[mO + 14] = p.z + 0.55 * sA;
            gMat[mO + 15] = 1;
          }
          grassTufts.instanceMatrix.needsUpdate = true;
          this.root.add(grassTufts);
        }

        this.root.add(lod0, lod1, lod2);
        this.chunks.push({
          lod0,
          lod1,
          lod2,
          grassTufts,
          grassMaxCount: tuftCount,
          maxCount: count,
          cx,
          cz,
          boundingSphere,
          horizRadius: chunkHorizRadius,
        });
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
      if (tex) this.signDisposables.push(tex);
      this.signDisposables.push(faceMat);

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
    options?: PipaoWorldUpdateOptions,
  ): void {
    this.windUniform.value = elapsedSec;
    this.focusXZUniform.value.set(focusX, focusZ);

    const maxDistM = options?.maxDistM ?? (isEditor ? 980 : this.isSoftwareGl ? 320 : 420);
    const lod0DistM = options?.lod0DistM ?? (isEditor ? 190 : 95);
    const lod1DistM = options?.lod1DistM ?? (isEditor ? 420 : 215);
    const densityScale = Math.max(0.25, Math.min(1, options?.densityScale ?? (this.isSoftwareGl ? 0.72 : 1.0)));
    const receiveShadow = options?.receiveShadow ?? !this.isSoftwareGl;
    const frustum = options?.frustum ?? null;

    this.fadeRangeUniform.value.set(maxDistM * 0.76, maxDistM);

    const nearJunction = Math.abs(focusZ - PIPAO_JUNCTION_Z) < 320 && focusX > -80;
    const inExtendedEast = focusX > 460;
    if (!inExtendedEast && !nearJunction && !isEditor) {
      this.root.visible = false;
      this.lastStats.visibleChunks = 0;
      this.lastStats.lod0Chunks = 0;
      this.lastStats.lod1Chunks = 0;
      this.lastStats.lod2Chunks = 0;
      this.lastStats.visibleClumps = 0;
      this.lastStats.visibleTriangles = 0;
      this.lastStats.densityScale = densityScale;
      return;
    }
    this.root.visible = true;

    const shadowChanged = receiveShadow !== this.lastReceiveShadow;
    const densityChanged = Math.abs(densityScale - this.lastDensityScale) > 0.005;
    if (shadowChanged) this.lastReceiveShadow = receiveShadow;
    if (densityChanged) this.lastDensityScale = densityScale;

    let visibleChunks = 0;
    let lod0Chunks = 0;
    let lod1Chunks = 0;
    let lod2Chunks = 0;
    let visibleClumps = 0;
    let visibleTriangles = 0;

    const showTuftsTier = !this.isSoftwareGl && densityScale >= 0.60;
    const fastCull = !shadowChanged && !densityChanged;
    for (let i = 0; i < this.chunks.length; i++) {
      const ch = this.chunks[i];
      if (shadowChanged) {
        ch.lod0.receiveShadow = receiveShadow;
        if (ch.grassTufts) ch.grassTufts.receiveShadow = receiveShadow;
      }
      if (densityChanged) {
        const activeCount = Math.max(1, Math.round(ch.maxCount * densityScale));
        ch.lod0.count = activeCount;
        ch.lod1.count = activeCount;
        ch.lod2.count = activeCount;
        if (ch.grassTufts) {
          ch.grassTufts.count = Math.max(1, Math.round(ch.grassMaxCount * densityScale));
        }
      }

      const dx = ch.cx - focusX;
      const dz = ch.cz - focusZ;
      const maxAxisDist = maxDistM + ch.horizRadius;
      if (fastCull && (Math.abs(dx) > maxAxisDist || Math.abs(dz) > maxAxisDist)) {
        ch.lod0.visible = false;
        ch.lod1.visible = false;
        ch.lod2.visible = false;
        if (ch.grassTufts) ch.grassTufts.visible = false;
        continue;
      }
      const centerDist = Math.hypot(dx, dz);
      const edgeDist = Math.max(0, centerDist - ch.horizRadius);

      if (edgeDist > maxDistM || (frustum && !frustum.intersectsSphere(ch.boundingSphere))) {
        ch.lod0.visible = false;
        ch.lod1.visible = false;
        ch.lod2.visible = false;
        if (ch.grassTufts) ch.grassTufts.visible = false;
        continue;
      }

      const count = ch.lod0.count;
      visibleChunks++;
      visibleClumps += count;

      if (edgeDist <= lod0DistM) {
        ch.lod0.visible = true;
        ch.lod1.visible = false;
        ch.lod2.visible = false;
        lod0Chunks++;
        visibleTriangles += count * LOD0_TRIS;
        if (ch.grassTufts) {
          const showTufts = showTuftsTier && edgeDist <= 56;
          ch.grassTufts.visible = showTufts;
          if (showTufts) {
            visibleTriangles += ch.grassTufts.count * GRASS_TUFT_TRIS;
          }
        }
      } else if (edgeDist <= lod1DistM) {
        ch.lod0.visible = false;
        ch.lod1.visible = true;
        ch.lod2.visible = false;
        if (ch.grassTufts) ch.grassTufts.visible = false;
        lod1Chunks++;
        visibleTriangles += count * LOD1_TRIS;
      } else {
        ch.lod0.visible = false;
        ch.lod1.visible = false;
        ch.lod2.visible = true;
        if (ch.grassTufts) ch.grassTufts.visible = false;
        lod2Chunks++;
        visibleTriangles += count * LOD2_TRIS;
      }
    }

    this.lastStats.totalChunks = this.chunks.length;
    this.lastStats.visibleChunks = visibleChunks;
    this.lastStats.lod0Chunks = lod0Chunks;
    this.lastStats.lod1Chunks = lod1Chunks;
    this.lastStats.lod2Chunks = lod2Chunks;
    this.lastStats.visibleClumps = visibleClumps;
    this.lastStats.visibleTriangles = visibleTriangles;
    this.lastStats.densityScale = densityScale;
  }

  public getStats(): PipaoWorldRenderStats {
    return { ...this.lastStats };
  }

  public dispose(): void {
    this.caneGeoLod0.dispose();
    this.caneGeoLod1.dispose();
    this.caneGeoLod2.dispose();
    this.grassTuftGeo.dispose();
    this.caneMatLod0.dispose();
    this.caneMatLod1.dispose();
    this.caneMatLod2.dispose();
    this.grassTuftMat.dispose();
    for (const d of this.signDisposables) {
      d.dispose();
    }
  }
}
