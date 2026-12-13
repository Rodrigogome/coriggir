import * as THREE from 'three';
import { createDelicateThreadMaterial } from './kiteLine';
import { getBotTailIterationBudget, type TailConfig } from './tailConfig';
import type { TailPhysics, Vec3Like } from './TailPhysics';

const sharedPaperGrainTextures = new Map<number, THREE.DataTexture>();
let sharedSerratedAlphaTex: THREE.DataTexture | null = null;

function getSharedPaperGrainTexture(strength: number): THREE.DataTexture {
  const key = Math.round(strength * 1000);
  const existing = sharedPaperGrainTextures.get(key);
  if (existing) return existing;

  const width = 48;
  const height = 96;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Micro-fibra orgânica de papel de seda + amassado diagonal suave
      const fiberA = Math.sin(x * 1.7 + y * 0.65) * 0.5 + Math.cos(y * 1.15 - x * 0.9) * 0.5;
      const fiberB = Math.sin(x * 3.1 - y * 2.2) * 0.35;
      const crease = Math.sin((y / height) * Math.PI * 4.5 + (x / width) * 1.6) * 0.45;
      const lum = Math.max(
        175,
        Math.min(
          255,
          Math.round(255 * (1 - strength * 0.30 + (fiberA * 0.42 + fiberB * 0.20 + crease * 0.38) * strength * 0.34)),
        ),
      );
      const idx = (y * width + x) * 4;
      data[idx] = lum;
      data[idx + 1] = lum;
      data[idx + 2] = lum;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  sharedPaperGrainTextures.set(key, tex);
  return tex;
}

function getSharedSerratedAlphaTexture(): THREE.DataTexture {
  if (sharedSerratedAlphaTex) return sharedSerratedAlphaTex;

  const width = 32;
  const height = 64;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1); // 0 = nó na linha, 1 = ponta livre
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      const edgeDist = Math.min(u, 1 - u);
      // Borda cortada à mão preservando a largura visível da fitinha
      const edgeSerra = 0.015 + Math.sin(v * Math.PI * 10) * 0.011;
      const tipV = 1.0 - Math.abs(u - 0.5) * 0.14;
      const inside = edgeDist > edgeSerra && v < tipV;
      const alpha = inside ? 255 : 0;
      const idx = (y * width + x) * 4;
      data[idx] = alpha;
      data[idx + 1] = alpha;
      data[idx + 2] = alpha;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  sharedSerratedAlphaTex = tex;
  return tex;
}

let sharedTailCameraZoom = 1.0;

export function setSharedTailCameraZoom(zoomMultiplier: number): void {
  sharedTailCameraZoom =
    Number.isFinite(zoomMultiplier) && zoomMultiplier >= 1.0 ? zoomMultiplier : 1.0;
}

export function getSharedTailCameraZoom(): number {
  return sharedTailCameraZoom;
}

/**
 * Renderizador 3D modular da rabiola:
 * - 1 linha fina contínua (`THREE.Line`) para o cordão central de algodão.
 * - 1 único `THREE.Mesh` dinâmico (`BufferGeometry`) agrupando todas as fitinhas
 *   com textura procedural de papel/seda, alphaMap serrilhado, vertex colors e LOD por distância e zoom.
 */
export const RABIOLA_LOD_TUNING = {
  cacheKey: 'rabiola_paper_lod_std_v10',
  maxFarHalfWidthM: 0.046,
  distHalfWidthSlope: 0.00024,
  maxLodScale: 4.2,
  farGroupPull: 0.38,
  minWorldGapSlope: 0.0033,
} as const;

export class TailRenderer {
  public readonly group = new THREE.Group();
  public cordLineGeo: THREE.BufferGeometry | null = null;
  public cordLineMat: THREE.ShaderMaterial;
  public cordLine: THREE.Line | null = null;

  public ribbonGeo: THREE.BufferGeometry | null = null;
  public ribbonMat: THREE.MeshStandardMaterial;
  public ribbonMesh: THREE.Mesh | null = null;

  private paperTex: THREE.DataTexture;
  private alphaTex: THREE.DataTexture;
  private ribbonUniforms = {
    uZoomFactor: { value: 1.0 },
  };

  private cordRenderPos!: Float32Array;
  private ribbonPositions!: Float32Array;
  private ribbonNormals!: Float32Array;
  private ribbonUvs!: Float32Array;
  private ribbonColors!: Float32Array;
  private ribbonSideOffsets!: Float32Array;
  private ribbonTipOffsets!: Float32Array;
  private ribbonIndices!: Uint16Array;

  private maxRibbons = 0;
  private ribbonSegments = 6;
  private vertsPerRibbon = 0;
  private trisPerRibbon = 0;
  private paletteColors: THREE.Color[] = [];
  private disposed = false;
  private lastRibbonCount = -1;
  private lastRibbonStride = -1;
  private lastSegStride = -1;

  constructor(config: TailConfig) {
    this.group.name = 'kite_rabiola';
    this.paperTex = getSharedPaperGrainTexture(config.paperGrainStrength);
    this.alphaTex = getSharedSerratedAlphaTexture();

    this.cordLineMat = createDelicateThreadMaterial({
      color: new THREE.Color(config.cordColor).getHex(),
      opacity: 0.52,
      nearAlpha: 0.22,
      farAlpha: 0.045,
      attenRate: 0.068,
    });

    this.ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.paperTex,
      alphaMap: this.alphaTex,
      alphaTest: 0.10,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.04,
      side: THREE.DoubleSide,
    });

    // Preserva aparência natural 1x de perto/no zoom e fitinhas finas, coloridas e agrupadas à distância
    this.ribbonMat.customProgramCacheKey = () => RABIOLA_LOD_TUNING.cacheKey;
    this.ribbonMat.onBeforeCompile = (shader) => {
      shader.uniforms.uZoomFactor = this.ribbonUniforms.uZoomFactor;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uZoomFactor;
attribute vec3 aSideOffset;
attribute vec3 aTipOffset;
varying float vTailEffDist;
varying vec3 vTailAlbedo;`,
        )
        .replace(
          '#include <color_vertex>',
          `#include <color_vertex>
#ifdef USE_COLOR
  vTailAlbedo = color;
#else
  vTailAlbedo = vec3(1.0);
#endif`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
float rViewDist = length((modelViewMatrix * vec4(transformed, 1.0)).xyz);
float rEffDist = rViewDist / max(1.0, uZoomFactor);
vTailEffDist = rEffDist;
// Perto ou no zoom (<=18m): escala 1.0 fiel; à distância: fitas finas, visíveis e agrupadas sem virar faixa grossa
float rDistRamp = smoothstep(18.0, 56.0, rEffDist);
float rTargetHalfW = min(${RABIOLA_LOD_TUNING.maxFarHalfWidthM.toFixed(4)}, rDistRamp * rEffDist * ${RABIOLA_LOD_TUNING.distHalfWidthSlope.toFixed(6)});
float rBaseHalfW = max(0.004, length(aSideOffset));
float rMinScale = clamp(rTargetHalfW / rBaseHalfW, 1.0, ${RABIOLA_LOD_TUNING.maxLodScale.toFixed(2)});
float rRampScale = clamp(1.0 + max(0.0, rEffDist - 18.0) * 0.0045, 1.0, 1.12);
float rLodScale = max(rRampScale, rMinScale);
float rGroupPull = smoothstep(22.0, 115.0, rEffDist) * ${RABIOLA_LOD_TUNING.farGroupPull.toFixed(3)};
transformed += aSideOffset * (rLodScale - 1.0) - aTipOffset * rGroupPull;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying float vTailEffDist;
varying vec3 vTailAlbedo;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
float tailFarLift = smoothstep(22.0, 92.0, vTailEffDist);
if (tailFarLift > 0.001) {
  float litLuma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 shadedAlbedo = vTailAlbedo * clamp(0.68 + litLuma * 0.36, 0.72, 1.08);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, shadedAlbedo, tailFarLift * 0.78);
}`,
        );
    };

    this.rebuildBuffers(config);
  }

  public rebuildBuffers(config: TailConfig): void {
    if (this.disposed) return;

    if (this.cordLine) {
      this.group.remove(this.cordLine);
      this.cordLine = null;
    }
    if (this.cordLineGeo) {
      this.cordLineGeo.dispose();
      this.cordLineGeo = null;
    }
    if (this.ribbonMesh) {
      this.group.remove(this.ribbonMesh);
      this.ribbonMesh = null;
    }
    if (this.ribbonGeo) {
      this.ribbonGeo.dispose();
      this.ribbonGeo = null;
    }

    this.paletteColors = config.colorPalette.map((hex) => new THREE.Color(hex));
    if (this.paletteColors.length === 0) {
      this.paletteColors.push(new THREE.Color(0x161920));
    }

    const cordNodeCount = Math.max(4, config.cordSegments + 1);
    this.cordRenderPos = new Float32Array(cordNodeCount * 3);
    this.cordLineGeo = new THREE.BufferGeometry();
    this.cordLineGeo.setAttribute('position', new THREE.BufferAttribute(this.cordRenderPos, 3));
    this.cordLineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
    this.cordLine = new THREE.Line(this.cordLineGeo, this.cordLineMat);
    this.cordLine.frustumCulled = true;
    this.cordLine.castShadow = false;
    this.cordLine.receiveShadow = false;
    this.group.add(this.cordLine);

    this.maxRibbons = Math.max(2, config.ribbonCount);
    this.ribbonSegments = Math.max(3, config.ribbonSegments);
    this.vertsPerRibbon = (this.ribbonSegments + 1) * 2;
    this.trisPerRibbon = this.ribbonSegments * 2;

    const totalVerts = this.maxRibbons * this.vertsPerRibbon;
    this.ribbonPositions = new Float32Array(totalVerts * 3);
    this.ribbonNormals = new Float32Array(totalVerts * 3);
    this.ribbonUvs = new Float32Array(totalVerts * 2);
    this.ribbonColors = new Float32Array(totalVerts * 3);
    this.ribbonSideOffsets = new Float32Array(totalVerts * 3);
    this.ribbonTipOffsets = new Float32Array(totalVerts * 3);
    this.ribbonIndices = new Uint16Array(this.maxRibbons * this.trisPerRibbon * 3);

    this.ribbonGeo = new THREE.BufferGeometry();
    this.ribbonGeo.setAttribute('position', new THREE.BufferAttribute(this.ribbonPositions, 3));
    this.ribbonGeo.setAttribute('normal', new THREE.BufferAttribute(this.ribbonNormals, 3));
    this.ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(this.ribbonUvs, 2));
    this.ribbonGeo.setAttribute('color', new THREE.BufferAttribute(this.ribbonColors, 3));
    this.ribbonGeo.setAttribute(
      'aSideOffset',
      new THREE.BufferAttribute(this.ribbonSideOffsets, 3),
    );
    this.ribbonGeo.setAttribute(
      'aTipOffset',
      new THREE.BufferAttribute(this.ribbonTipOffsets, 3),
    );
    this.ribbonGeo.setIndex(new THREE.BufferAttribute(this.ribbonIndices, 1));
    this.ribbonGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
    this.lastRibbonCount = -1;
    this.lastRibbonStride = -1;
    this.lastSegStride = -1;

    this.ribbonMesh = new THREE.Mesh(this.ribbonGeo, this.ribbonMat);
    this.ribbonMesh.frustumCulled = true;
    this.ribbonMesh.castShadow = false;
    this.ribbonMesh.receiveShadow = false;
    this.group.add(this.ribbonMesh);
  }

  public updatePalette(palette: readonly string[]): void {
    if (this.disposed) return;
    this.paletteColors = palette.map((hex) => new THREE.Color(hex));
    if (this.paletteColors.length === 0) {
      this.paletteColors.push(new THREE.Color(0x161920));
    }
    this.lastRibbonCount = -1;
  }

  /**
   * Atualiza os buffers da linha central e da malha única das fitinhas a partir do estado físico.
   * Aplica LOD progressivo conforme distância da câmera sem alterar a simulação física.
   */
  public sync(physics: TailPhysics, cameraPos?: Vec3Like | null, zoomMultiplier?: number): void {
    if (this.disposed) return;
    const activeZoom =
      typeof zoomMultiplier === 'number' && Number.isFinite(zoomMultiplier) && zoomMultiplier >= 1.0
        ? zoomMultiplier
        : sharedTailCameraZoom;
    this.ribbonUniforms.uZoomFactor.value = activeZoom;

    // 1. Linha central + bounding sphere apertada para frustum culling
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const sp = physics.spinePos;
    for (let i = 0; i < physics.spineNodeCount; i++) {
      const idx = i * 3;
      const sx = sp[idx];
      const sy = sp[idx + 1];
      const sz = sp[idx + 2];
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
      if (sz < minZ) minZ = sz;
      if (sz > maxZ) maxZ = sz;
    }

    const expectedCordFloats = physics.spineNodeCount * 3;
    if (this.cordRenderPos.length === expectedCordFloats && this.cordLineGeo) {
      this.cordRenderPos.set(sp);
      (this.cordLineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      if (minX <= maxX) {
        const cx = (minX + maxX) * 0.5;
        const cy = (minY + maxY) * 0.5;
        const cz = (minZ + maxZ) * 0.5;
        const dx = maxX - cx;
        const dy = maxY - cy;
        const dz = maxZ - cz;
        const baseRad = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.5;
        this.cordLineGeo.boundingSphere?.center.set(cx, cy, cz);
        if (this.cordLineGeo.boundingSphere) {
          this.cordLineGeo.boundingSphere.radius = baseRad;
        }
        if (this.ribbonGeo?.boundingSphere) {
          this.ribbonGeo.boundingSphere.center.set(cx, cy, cz);
          this.ribbonGeo.boundingSphere.radius =
            baseRad + physics.config.ribbonLengthMax * 1.85 + 1.0;
        }
      }
    }

    if (!this.ribbonGeo || physics.ribbons.length === 0) return;

    // 2. Determinação de LOD por distância efetiva (zoom-aware), preservando fitinhas individualmente espaçadas
    let ribbonStride = 1;
    let segStride = 1;
    let effDist = 0;
    if (cameraPos && physics.spineNodeCount >= 2) {
      const midIdx = Math.floor(physics.spineNodeCount * 0.35) * 3;
      const dx = sp[midIdx] - cameraPos.x;
      const dy = sp[midIdx + 1] - cameraPos.y;
      const dz = sp[midIdx + 2] - cameraPos.z;
      const camDist = Math.hypot(dx, dy, dz);
      effDist = camDist / activeZoom;
      const budget =
        physics.config.performanceProfile === 'bot' ? getBotTailIterationBudget() : null;
      const lodNear = budget ? Math.min(physics.config.lodDistances.near, budget.lodNear) : physics.config.lodDistances.near;
      const lodMid = budget ? Math.min(physics.config.lodDistances.mid, budget.lodMid) : physics.config.lodDistances.mid;
      const lodFar = budget ? Math.min(physics.config.lodDistances.far, budget.lodFar) : physics.config.lodDistances.far;

      const spanFrac = Math.max(
        0.1,
        physics.config.ribbonAttachmentEnd - physics.config.ribbonAttachmentStart,
      );
      const ribbonStepMeters =
        (physics.config.tailLength * spanFrac) / Math.max(1, physics.ribbons.length);
      // Garante separação nítida entre fitinhas individuais à distância sem dispersar ou virar faixa sólida
      const minWorldGap = effDist > lodNear ? effDist * RABIOLA_LOD_TUNING.minWorldGapSlope : 0;
      const gapStride =
        minWorldGap > 0
          ? Math.max(1, Math.floor(minWorldGap / Math.max(0.06, ribbonStepMeters)))
          : 1;

      if (effDist > 240) {
        ribbonStride = Math.max(gapStride, 4);
        segStride = 3;
      } else if (effDist > lodFar) {
        ribbonStride = Math.max(gapStride, 3);
        segStride = 2;
      } else if (effDist > lodMid) {
        ribbonStride = Math.max(gapStride, 2);
        segStride = 2;
      } else if (effDist > lodNear) {
        ribbonStride = 1;
        segStride = 1;
      }
      const maxReadableStride = Math.max(1, Math.floor(physics.ribbons.length / 7));
      ribbonStride = Math.min(ribbonStride, maxReadableStride);
    }

    // Suaviza torção vista de lado apenas em média/longa distância, mantendo torção 3D natural de perto e no zoom
    const distT = cameraPos ? Math.max(0, Math.min(1, (effDist - 22) / 46)) : 0;
    const billboardBlend = distT * distT * (3 - 2 * distT);
    const twistDistScale = 1 - billboardBlend * 0.85;

    const staticDirty =
      physics.ribbons.length !== this.lastRibbonCount ||
      ribbonStride !== this.lastRibbonStride ||
      segStride !== this.lastSegStride;
    if (staticDirty) {
      this.lastRibbonCount = physics.ribbons.length;
      this.lastRibbonStride = ribbonStride;
      this.lastSegStride = segStride;
    }

    const rNodes = physics.ribbonNodeCount;
    const totalSections = this.ribbonSegments + 1;
    let vPtr = 0;
    let uvPtr = 0;
    let idxPtr = 0;
    let activeVertOffset = 0;

    for (let r = 0; r < physics.ribbons.length && r < this.maxRibbons; r += ribbonStride) {
      const rb = physics.ribbons[r];
      const baseColor = this.paletteColors[rb.colorIndex % this.paletteColors.length];
      const halfW = rb.width * 0.5;

      const rootX = rb.pos[0];
      const rootY = rb.pos[1];
      const rootZ = rb.pos[2];

      // Eixo de largura inicial consistente com a torção natural da fita
      let prevWx = 0;
      let prevWy = 0;
      let prevWz = 0;
      let hasPrevW = false;
      let camPerpSign = 0;
      let activeCrossSections = 0;

      for (let s = 0; s < totalSections; s++) {
        // Em LOD distante, pula seções intermediárias mas sempre preserva nó inicial (0) e ponta final
        if (segStride > 1 && s > 0 && s < totalSections - 1 && s % segStride !== 0) {
          continue;
        }

        const uFrac = s / (totalSections - 1);
        const fNode = uFrac * (rNodes - 1);
        const k0 = Math.min(rNodes - 2, Math.floor(fNode));
        const k1 = k0 + 1;
        const alpha = fNode - k0;

        const i0 = k0 * 3;
        const i1 = k1 * 3;
        const cx = rb.pos[i0] + (rb.pos[i1] - rb.pos[i0]) * alpha;
        const cy = rb.pos[i0 + 1] + (rb.pos[i1 + 1] - rb.pos[i0 + 1]) * alpha;
        const cz = rb.pos[i0 + 2] + (rb.pos[i1 + 2] - rb.pos[i0 + 2]) * alpha;

        // Tangente local ao longo da fitinha
        const kPrev = Math.max(0, k0 - 1) * 3;
        const kNext = Math.min(rNodes - 1, k1) * 3;
        const tx = rb.pos[kNext] - rb.pos[kPrev];
        const ty = rb.pos[kNext + 1] - rb.pos[kPrev + 1];
        const tz = rb.pos[kNext + 2] - rb.pos[kPrev + 2];
        const tLen = Math.hypot(tx, ty, tz) || 1;
        const ux = tx / tLen;
        const uy = ty / tLen;
        const uz = tz / tLen;

        // Transporte paralelo suave + leve torção helicoidal da tira de papel
        let px: number;
        let py: number;
        let pz: number;
        if (!hasPrevW) {
          px = 1 - Math.abs(ux) * 0.35;
          py = -ux * 0.18;
          pz = 0.28;
          if (Math.abs(ux * px + uy * py + uz * pz) > 0.85) {
            px = 0.2;
            py = 0.25;
            pz = 1;
          }
        } else {
          px = prevWx;
          py = prevWy;
          pz = prevWz;
        }

        const dot = px * ux + py * uy + pz * uz;
        px -= ux * dot;
        py -= uy * dot;
        pz -= uz * dot;
        const pLen = Math.hypot(px, py, pz) || 1;
        px /= pLen;
        py /= pLen;
        pz /= pLen;
        prevWx = px;
        prevWy = py;
        prevWz = pz;
        hasPrevW = true;

        // Binormal ortogonal para torcer sutilmente ao longo do comprimento sem achatar
        const bx = uy * pz - uz * py;
        const by = uz * px - ux * pz;
        const bz = ux * py - uy * px;

        const twistAngle = rb.naturalTwist + uFrac * 2.6 * twistDistScale;
        const cosT = Math.cos(twistAngle);
        const sinT = Math.sin(twistAngle);

        let wx = px * cosT + bx * sinT;
        let wy = py * cosT + by * sinT;
        let wz = pz * cosT + bz * sinT;

        if (billboardBlend > 0.001 && cameraPos) {
          const vx = cx - cameraPos.x;
          const vy = cy - cameraPos.y;
          const vz = cz - cameraPos.z;
          const vLen = Math.hypot(vx, vy, vz) || 1;
          const vdx = vx / vLen;
          const vdy = vy / vLen;
          const vdz = vz / vLen;
          let cpx = vdy * uz - vdz * uy;
          let cpy = vdz * ux - vdx * uz;
          let cpz = vdx * uy - vdy * ux;
          const cpLen = Math.hypot(cpx, cpy, cpz);
          if (cpLen > 1e-4) {
            cpx /= cpLen;
            cpy /= cpLen;
            cpz /= cpLen;
            if (camPerpSign === 0) {
              camPerpSign = wx * cpx + wy * cpy + wz * cpz >= 0 ? 1 : -1;
            }
            cpx *= camPerpSign;
            cpy *= camPerpSign;
            cpz *= camPerpSign;
            const mx = wx + (cpx - wx) * billboardBlend;
            const my = wy + (cpy - wy) * billboardBlend;
            const mz = wz + (cpz - wz) * billboardBlend;
            const mLen = Math.hypot(mx, my, mz);
            if (mLen > 0.05) {
              wx = mx / mLen;
              wy = my / mLen;
              wz = mz / mLen;
            } else {
              wx = cpx;
              wy = cpy;
              wz = cpz;
            }
          }
        }

        // Normal da superfície para iluminação crinkle realista
        const nx = uy * wz - uz * wy;
        const ny = uz * wx - ux * wz;
        const nz = ux * wy - uy * wx;

        // Nó pinçado no fio ultrafino (s=0), abrindo suavemente na largura real da fitinha de papel
        const widthProfile = s === 0 ? 0.48 : s === 1 ? 0.94 : 1.0 - uFrac * 0.10;
        const ox = wx * halfW * widthProfile;
        const oy = wy * halfW * widthProfile;
        const oz = wz * halfW * widthProfile;
        const tipX = cx - rootX;
        const tipY = cy - rootY;
        const tipZ = cz - rootZ;

        // Lado esquerdo (-o) e direito (+o)
        this.ribbonPositions[vPtr] = cx - ox;
        this.ribbonPositions[vPtr + 1] = cy - oy;
        this.ribbonPositions[vPtr + 2] = cz - oz;
        this.ribbonNormals[vPtr] = nx;
        this.ribbonNormals[vPtr + 1] = ny;
        this.ribbonNormals[vPtr + 2] = nz;
        this.ribbonSideOffsets[vPtr] = -ox;
        this.ribbonSideOffsets[vPtr + 1] = -oy;
        this.ribbonSideOffsets[vPtr + 2] = -oz;
        this.ribbonTipOffsets[vPtr] = tipX;
        this.ribbonTipOffsets[vPtr + 1] = tipY;
        this.ribbonTipOffsets[vPtr + 2] = tipZ;

        this.ribbonPositions[vPtr + 3] = cx + ox;
        this.ribbonPositions[vPtr + 4] = cy + oy;
        this.ribbonPositions[vPtr + 5] = cz + oz;
        this.ribbonNormals[vPtr + 3] = nx;
        this.ribbonNormals[vPtr + 4] = ny;
        this.ribbonNormals[vPtr + 5] = nz;
        this.ribbonSideOffsets[vPtr + 3] = ox;
        this.ribbonSideOffsets[vPtr + 4] = oy;
        this.ribbonSideOffsets[vPtr + 5] = oz;
        this.ribbonTipOffsets[vPtr + 3] = tipX;
        this.ribbonTipOffsets[vPtr + 4] = tipY;
        this.ribbonTipOffsets[vPtr + 5] = tipZ;

        if (staticDirty) {
          const knotShade = s === 0 ? 0.86 : 0.94 + uFrac * 0.06;
          const cr = baseColor.r * knotShade;
          const cg = baseColor.g * knotShade;
          const cb = baseColor.b * knotShade;
          this.ribbonColors[vPtr] = cr;
          this.ribbonColors[vPtr + 1] = cg;
          this.ribbonColors[vPtr + 2] = cb;
          this.ribbonUvs[uvPtr] = 0;
          this.ribbonUvs[uvPtr + 1] = uFrac;

          this.ribbonColors[vPtr + 3] = cr;
          this.ribbonColors[vPtr + 4] = cg;
          this.ribbonColors[vPtr + 5] = cb;
          this.ribbonUvs[uvPtr + 2] = 1;
          this.ribbonUvs[uvPtr + 3] = uFrac;
        }

        vPtr += 6;
        uvPtr += 4;
        activeCrossSections++;
      }

      if (staticDirty) {
        for (let s = 0; s < activeCrossSections - 1; s++) {
          const v0 = activeVertOffset + s * 2;
          const v1 = v0 + 1;
          const v2 = v0 + 2;
          const v3 = v0 + 3;
          this.ribbonIndices[idxPtr++] = v0;
          this.ribbonIndices[idxPtr++] = v1;
          this.ribbonIndices[idxPtr++] = v2;
          this.ribbonIndices[idxPtr++] = v1;
          this.ribbonIndices[idxPtr++] = v3;
          this.ribbonIndices[idxPtr++] = v2;
        }
      } else {
        idxPtr += Math.max(0, activeCrossSections - 1) * 6;
      }

      activeVertOffset += activeCrossSections * 2;
    }

    this.ribbonGeo.setDrawRange(0, idxPtr);
    const posAttr = this.ribbonGeo.attributes.position as THREE.BufferAttribute;
    const normAttr = this.ribbonGeo.attributes.normal as THREE.BufferAttribute;
    const sideAttr = this.ribbonGeo.attributes.aSideOffset as THREE.BufferAttribute;
    const tipAttr = this.ribbonGeo.attributes.aTipOffset as THREE.BufferAttribute;
    if (vPtr > 0) {
      posAttr.clearUpdateRanges();
      posAttr.addUpdateRange(0, vPtr);
      normAttr.clearUpdateRanges();
      normAttr.addUpdateRange(0, vPtr);
      sideAttr.clearUpdateRanges();
      sideAttr.addUpdateRange(0, vPtr);
      tipAttr.clearUpdateRanges();
      tipAttr.addUpdateRange(0, vPtr);
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    sideAttr.needsUpdate = true;
    tipAttr.needsUpdate = true;
    if (staticDirty) {
      const uvAttr = this.ribbonGeo.attributes.uv as THREE.BufferAttribute;
      const colAttr = this.ribbonGeo.attributes.color as THREE.BufferAttribute;
      if (uvPtr > 0) {
        uvAttr.clearUpdateRanges();
        uvAttr.addUpdateRange(0, uvPtr);
      }
      if (vPtr > 0) {
        colAttr.clearUpdateRanges();
        colAttr.addUpdateRange(0, vPtr);
      }
      uvAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      if (this.ribbonGeo.index) {
        if (idxPtr > 0) {
          this.ribbonGeo.index.clearUpdateRanges();
          this.ribbonGeo.index.addUpdateRange(0, idxPtr);
        }
        this.ribbonGeo.index.needsUpdate = true;
      }
    }
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cordLineGeo?.dispose();
    this.cordLineGeo = null;
    this.cordLineMat.dispose();
    this.ribbonGeo?.dispose();
    this.ribbonGeo = null;
    this.ribbonMat.dispose();
  }
}
