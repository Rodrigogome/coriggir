import * as THREE from 'three';
import {
  computeFrameLayout,
  computeRaiaLayout,
  createDefaultCustomization,
  getModelId,
  isTwoStickEditableModel,
  normalizeNoseOrnament,
  supportsNoseOrnament,
  type ComputedFrameLayout,
  type KiteCustomizationConfig,
  type KiteModelId,
  type NoseOrnamentConfig,
  type RaiaLayout,
  raiaHalfWidthAtY,
  type RodFinishId,
  type RodStyleConfig,
  type SilkShape,
  type StickId,
} from './kiteCustomization';
import { getSedaSpecById, paintSedaPatternOnCanvas } from './shopCatalog';
import { drawSilkShapeOnCanvas } from './silkPatternCatalog';

/**
 * Traditional Brazilian 60cm Pipa proportions matching the reference frame (60 : 40 : 38)
 * and bare top "bico" silk coverage.
 */
export const KITE_PROPORTIONS = {
  spineLength: 0.60, // 60 cm
  upperWidth: 0.40,  // 40 cm (1.8mm stick)
  lowerWidth: 0.38,  // 38 cm (1.6mm stick)
  yTop: 0.30,
  yUpper: 0.132,     // ~28% down from top tip
  yLower: -0.024,    // ~54% down from top tip (waist corners)
  yBot: -0.30,
  bowDepth: 0.022,   // Subtle realistic backward bow on horizontal sticks
  yellowBandEndT: 0.22,
  purpleBandEndT: 0.36, // Aligns with lower horizontal stick (yLower)
};

export interface KiteFramePoints {
  topTip: THREE.Vector3;
  bottomTip: THREE.Vector3;
  upperLeft: THREE.Vector3;
  upperRight: THREE.Vector3;
  lowerLeft: THREE.Vector3;
  lowerRight: THREE.Vector3;
  upperCenter: THREE.Vector3;
  lowerCenter: THREE.Vector3;
  spineMid: THREE.Vector3;
  // Attachment anchors for cabresto, linha, and rabiola
  bridleTop: THREE.Vector3;
  bridleBottom: THREE.Vector3;
  tailAnchor: THREE.Vector3;
}

export function createKiteFramePoints(scale = 1): KiteFramePoints {
  const { yTop, yUpper, yLower, yBot, upperWidth, lowerWidth, bowDepth } = KITE_PROPORTIONS;
  const hwU = (upperWidth / 2) * scale;
  const hwL = (lowerWidth / 2) * scale;
  const bow = bowDepth * scale;

  return {
    topTip: new THREE.Vector3(0, yTop * scale, -0.004 * scale),
    bottomTip: new THREE.Vector3(0, yBot * scale, -0.004 * scale),
    upperLeft: new THREE.Vector3(-hwU, yUpper * scale, -bow),
    upperRight: new THREE.Vector3(hwU, yUpper * scale, -bow),
    lowerLeft: new THREE.Vector3(-hwL, yLower * scale, -bow * 0.92),
    lowerRight: new THREE.Vector3(hwL, yLower * scale, -bow * 0.92),
    upperCenter: new THREE.Vector3(0, yUpper * scale, -0.002 * scale),
    lowerCenter: new THREE.Vector3(0, yLower * scale, -0.002 * scale),
    spineMid: new THREE.Vector3(0, ((yTop + yBot) * 0.5) * scale, -0.0055 * scale),
    bridleTop: new THREE.Vector3(0, yUpper * scale, 0.004 * scale),
    bridleBottom: new THREE.Vector3(0, (yLower - 0.05) * scale, 0.004 * scale),
    tailAnchor: new THREE.Vector3(0, yBot * scale, -0.004 * scale),
  };
}

export function createCustomKiteFramePoints(
  layout: ComputedFrameLayout,
  scale = 1,
): KiteFramePoints {
  const hwU = (layout.upperWidth / 2) * scale;
  const hwL = (layout.lowerWidth / 2) * scale;
  const sx = layout.spineOffsetX * scale;
  const ux = layout.upperOffsetX * scale;
  const lx = layout.lowerOffsetX * scale;
  const uBow = layout.upperBow * scale;
  const lBow = layout.lowerBow * scale;
  const sCurve = layout.spineCurvature * scale;

  const uArch = layout.upperArchDown * scale;
  const lArch = layout.lowerArchDown * scale;

  return {
    topTip: new THREE.Vector3(sx, layout.yTop * scale, -0.004 * scale),
    bottomTip: new THREE.Vector3(sx, layout.yBot * scale, -0.004 * scale),
    upperLeft: new THREE.Vector3(ux - hwU, layout.yUpper * scale - uArch, -uBow),
    upperRight: new THREE.Vector3(ux + hwU, layout.yUpper * scale - uArch, -uBow),
    lowerLeft: new THREE.Vector3(lx - hwL, layout.yLower * scale - lArch, -lBow),
    lowerRight: new THREE.Vector3(lx + hwL, layout.yLower * scale - lArch, -lBow),
    upperCenter: new THREE.Vector3(ux, layout.yUpper * scale, -0.002 * scale + sCurve * 0.35),
    lowerCenter: new THREE.Vector3(lx, layout.yLower * scale, -0.002 * scale + sCurve * 0.55),
    spineMid: new THREE.Vector3(
      sx,
      ((layout.yTop + layout.yBot) * 0.5) * scale,
      -0.004 * scale + sCurve,
    ),
    bridleTop: new THREE.Vector3(ux, layout.yUpper * scale, 0.004 * scale),
    bridleBottom: new THREE.Vector3(lx, (layout.yLower - 0.05) * scale, 0.004 * scale),
    tailAnchor: new THREE.Vector3(sx, layout.yBot * scale, -0.004 * scale),
  };
}

export function kiteHalfWidthAtY(yNorm: number): number {
  const { yUpper, yLower, yBot, upperWidth, lowerWidth } = KITE_PROPORTIONS;
  const hwU = upperWidth / 2;
  const hwL = lowerWidth / 2;
  if (yNorm >= yLower) {
    const t = Math.max(0, Math.min(1, (yNorm - yLower) / (yUpper - yLower)));
    return hwL + (hwU - hwL) * t;
  }
  const t = Math.max(0, Math.min(1, (yNorm - yBot) / (yLower - yBot)));
  return 0.003 + (hwL - 0.003) * t;
}

function customBoundsAtY(
  yNorm: number,
  layout: ComputedFrameLayout,
): { minX: number; maxX: number; bow: number; maxHalfW: number } {
  const hwU = layout.upperWidth / 2;
  const hwL = layout.lowerWidth / 2;
  const maxHalfW = Math.max(hwU, hwL, 0.05);

  if (yNorm >= layout.yLower) {
    const span = Math.max(0.001, layout.yUpper - layout.yLower);
    const t = Math.max(0, Math.min(1, (yNorm - layout.yLower) / span));
    const leftX = (layout.lowerOffsetX - hwL) * (1 - t) + (layout.upperOffsetX - hwU) * t;
    const rightX = (layout.lowerOffsetX + hwL) * (1 - t) + (layout.upperOffsetX + hwU) * t;
    const bow = layout.lowerBow * (1 - t) + layout.upperBow * t;
    return { minX: leftX, maxX: rightX, bow, maxHalfW };
  }

  const span = Math.max(0.001, layout.yLower - layout.yBot);
  const t = Math.max(0, Math.min(1, (yNorm - layout.yBot) / span));
  const leftX = (layout.spineOffsetX - 0.003) * (1 - t) + (layout.lowerOffsetX - hwL) * t;
  const rightX = (layout.spineOffsetX + 0.003) * (1 - t) + (layout.lowerOffsetX + hwL) * t;
  const bow = 0.004 * (1 - t) + layout.lowerBow * t;
  return { minX: leftX, maxX: rightX, bow, maxHalfW };
}

export function silkOvalHalfWidth(tTop: number): number {
  const clamped = Math.max(0, Math.min(1, tTop));
  return 0.092 * Math.sin(Math.PI * Math.pow(0.14 + 0.86 * clamped, 0.88));
}

export type SilkRegionColor = 'yellow' | 'purple' | 'red';

/**
 * Evaluates the exact "corte e recorte" geometric silk region color matching Reference Image 2.
 * xNorm in [-0.20, +0.20], tTop in [0, 1] where 0 = yUpper and 1 = yBot.
 */
export function evaluateKiteSilkColor(xNorm: number, tTop: number): SilkRegionColor {
  const inOval = Math.abs(xNorm) <= silkOvalHalfWidth(tTop);
  const isLeft = xNorm < 0;

  if (tTop < KITE_PROPORTIONS.yellowBandEndT) {
    if (!inOval) return 'yellow';
    return isLeft ? 'red' : 'purple';
  }
  if (tTop < KITE_PROPORTIONS.purpleBandEndT) {
    if (!inOval) return 'purple';
    return isLeft ? 'yellow' : 'red';
  }
  if (!inOval) return 'red';
  return isLeft ? 'purple' : 'yellow';
}

const SILK_RGB: Record<SilkRegionColor, [number, number, number]> = {
  yellow: [214, 198, 16],
  purple: [110, 44, 166],
  red: [198, 24, 20],
};

const sharedBambooTextureCache = new Map<string, THREE.CanvasTexture>();
const sharedSilkMapsCache = new Map<number, SilkSurfaceMaps>();
const sharedClassicSilkTexCache = new Map<number, THREE.CanvasTexture>();
const sharedPeixinhoSilkTexCache = new Map<number, THREE.CanvasTexture>();
const sharedRaiaVelosterSilkTexCache = new Map<number, THREE.CanvasTexture>();
const sharedProceduralSilkTexCache = new Map<string, THREE.CanvasTexture>();
const MAX_PROCEDURAL_SILK_CACHE = 64;
const sharedRodMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
let sharedCordMat: THREE.MeshStandardMaterial | null = null;
let sharedLashingMat: THREE.MeshStandardMaterial | null = null;
let sharedTapeMat: THREE.MeshStandardMaterial | null = null;

function setCachedProceduralSilkTex(key: string, tex: THREE.CanvasTexture): void {
  if (sharedProceduralSilkTexCache.size >= MAX_PROCEDURAL_SILK_CACHE) {
    const oldestKey = sharedProceduralSilkTexCache.keys().next().value;
    if (oldestKey !== undefined) {
      sharedProceduralSilkTexCache.delete(oldestKey);
    }
  }
  sharedProceduralSilkTexCache.set(key, tex);
}

const sharedBambooBumpCache = new Map<number, THREE.CanvasTexture>();

function getSharedBambooBumpTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = sharedBambooBumpCache.get(maxAnisotropy);
  if (cached) return cached;

  const width = 64;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(width, height);
  const data = img.data;
  for (let y = 0; y < height; y++) {
    // Internode bamboo ridges at 48, 128, 208
    let nodeBump = 0;
    for (const ny of [48, 128, 208]) {
      const d = Math.abs(y - ny);
      if (d < 5) {
        nodeBump = Math.max(nodeBump, (1 - d / 5) * 48);
      }
    }
    for (let x = 0; x < width; x++) {
      const fiber =
        Math.sin(x * 1.45 + Math.sin(y * 0.06) * 0.8) * 14 +
        Math.cos(x * 3.1 - y * 0.14) * 6;
      const v = Math.max(0, Math.min(255, Math.round(128 + fiber + nodeBump)));
      const idx = (y * width + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  sharedBambooBumpCache.set(maxAnisotropy, tex);
  return tex;
}

function createBambooTextureForFinish(
  finish: RodFinishId,
  maxAnisotropy: number,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${finish}:${maxAnisotropy}`;
  const existing = sharedBambooTextureCache.get(cacheKey);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isToasted = finish === 'bambu_tostado';
  const isVarnished = finish === 'envernizada';
  ctx.fillStyle = isToasted ? '#583b1d' : isVarnished ? '#a36b2f' : '#8d6939';
  ctx.fillRect(0, 0, 128, 512);

  for (let x = 0; x < 128; x += 2) {
    const fiberWave = Math.sin(x * 0.72) * 14 + Math.cos(x * 1.95) * 9;
    const shade = (isToasted ? 92 : isVarnished ? 158 : 138) + Math.floor(fiberWave);
    ctx.fillStyle = `rgba(${shade}, ${Math.floor(shade * (isToasted ? 0.66 : 0.78))}, ${Math.floor(shade * 0.44)}, 0.36)`;
    ctx.fillRect(x, 0, 1, 512);
  }

  // Subtle vascular bamboo flecks along vertical culm grain
  for (let i = 0; i < 420; i++) {
    const fx = (i * 53) % 128;
    const fy = (i * 97) % 512;
    const fh = 8 + (i % 18);
    ctx.fillStyle = isToasted
      ? 'rgba(34, 20, 8, 0.24)'
      : 'rgba(78, 54, 24, 0.16)';
    ctx.fillRect(fx, fy, 1, fh);
  }

  [96, 256, 416].forEach((ny) => {
    ctx.fillStyle = isToasted ? 'rgba(38, 22, 9, 0.85)' : 'rgba(78, 52, 24, 0.74)';
    ctx.fillRect(0, ny, 128, 6);
    ctx.fillStyle = isToasted ? 'rgba(155, 112, 68, 0.44)' : 'rgba(222, 196, 142, 0.46)';
    ctx.fillRect(0, ny + 6, 128, 3);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  sharedBambooTextureCache.set(cacheKey, tex);
  return tex;
}

function getSharedRodMaterial(
  rodStyle: RodStyleConfig | undefined,
  stickId: StickId,
  fallbackHex: number,
  isHighlighted: boolean,
  maxAnisotropy: number,
): { mat: THREE.MeshStandardMaterial; isShared: boolean } {
  if (isHighlighted) {
    const bambooTex = createBambooTextureForFinish('bambu_natural', maxAnisotropy);
    return {
      mat: new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        map: bambooTex,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.45,
        metalness: 0.04,
      }),
      isShared: false,
    };
  }

  const finish: RodFinishId = rodStyle?.finish ?? 'bambu_natural';
  const customColor =
    stickId === 'spine'
      ? rodStyle?.spineColor
      : stickId === 'upper'
      ? rodStyle?.upperColor
      : rodStyle?.lowerColor;

  let colorKey = customColor || `def:${fallbackHex.toString(16)}`;
  let roughness = 0.72;
  let metalness = 0.04;
  let useBambooGrain = true;

  if (finish === 'bambu_tostado') {
    colorKey = customColor || '#ffffff';
    roughness = 0.76;
    metalness = 0.03;
  } else if (finish === 'envernizada') {
    colorKey = customColor || '#ffffff';
    roughness = 0.34;
    metalness = 0.08;
  } else if (finish === 'fibra_preta') {
    useBambooGrain = false;
    colorKey = customColor || '#1e242c';
    roughness = 0.42;
    metalness = 0.14;
  } else if (finish === 'fibra_branca') {
    useBambooGrain = false;
    colorKey = customColor || '#f1f5f9';
    roughness = 0.38;
    metalness = 0.06;
  } else if (finish === 'fibra_colorida') {
    useBambooGrain = false;
    colorKey = customColor || `#${fallbackHex.toString(16).padStart(6, '0')}`;
    roughness = 0.36;
    metalness = 0.10;
  } else if (!rodStyle) {
    // Preserve exact legacy fallback colors when no rodStyle override is set
    useBambooGrain = fallbackHex === 0xa88754 || fallbackHex === 0xc5a268;
    colorKey = useBambooGrain ? 'tex_natural' : `flat:${fallbackHex.toString(16)}`;
    roughness = useBambooGrain ? 0.72 : 0.48;
    metalness = useBambooGrain ? 0.04 : 0.06;
  }

  const cacheKey = `${finish}|${colorKey}|${useBambooGrain ? maxAnisotropy : 'flat'}`;
  const cached = sharedRodMaterialCache.get(cacheKey);
  if (cached) {
    return { mat: cached, isShared: true };
  }

  const map = useBambooGrain ? createBambooTextureForFinish(finish, maxAnisotropy) : null;
  const bumpMap = useBambooGrain ? getSharedBambooBumpTexture(maxAnisotropy) : null;
  const matColor: THREE.ColorRepresentation =
    colorKey === 'tex_natural'
      ? map
        ? 0xffffff
        : fallbackHex
      : colorKey.startsWith('flat:') || colorKey.startsWith('def:')
      ? fallbackHex
      : colorKey;

  const mat = new THREE.MeshStandardMaterial({
    color: matColor,
    map,
    ...(bumpMap ? { bumpMap, bumpScale: 0.0022 } : {}),
    roughness,
    metalness,
  });
  sharedRodMaterialCache.set(cacheKey, mat);
  return { mat, isShared: true };
}

function getSharedCordMat(): THREE.MeshStandardMaterial {
  if (!sharedCordMat) {
    sharedCordMat = new THREE.MeshStandardMaterial({
      color: 0x2f3640,
      roughness: 0.85,
      metalness: 0.05,
    });
  }
  return sharedCordMat;
}

function getSharedLashingMat(): THREE.MeshStandardMaterial {
  if (!sharedLashingMat) {
    sharedLashingMat = new THREE.MeshStandardMaterial({
      color: 0x161b22,
      roughness: 0.9,
      metalness: 0.0,
    });
  }
  return sharedLashingMat;
}

function getSharedTapeMat(): THREE.MeshStandardMaterial {
  if (!sharedTapeMat) {
    sharedTapeMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.75,
      metalness: 0.02,
    });
  }
  return sharedTapeMat;
}

function createClassicSilkTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = sharedClassicSilkTexCache.get(maxAnisotropy);
  if (cached) return cached;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const { upperWidth } = KITE_PROPORTIONS;

  for (let py = 0; py < size; py++) {
    const tTop = py / (size - 1);
    const ovalW = silkOvalHalfWidth(tTop);
    for (let px = 0; px < size; px++) {
      const u = px / (size - 1);
      const xNorm = (u - 0.5) * upperWidth;
      const colorKey = evaluateKiteSilkColor(xNorm, tTop);
      const [baseR, baseG, baseB] = SILK_RGB[colorKey];

      const grain =
        (Math.sin(px * 0.7 + py * 0.3) +
          Math.cos(px * 0.25 - py * 0.85) +
          Math.sin(px * 1.9 - py * 1.4) * 0.45) *
        3.6;

      const distBand1 = Math.abs(tTop - KITE_PROPORTIONS.yellowBandEndT);
      const distBand2 = Math.abs(tTop - KITE_PROPORTIONS.purpleBandEndT);
      const distCenter = Math.abs(xNorm);
      const distOval = Math.abs(Math.abs(xNorm) - ovalW);
      const overlapBand =
        distBand1 < 0.009 || distBand2 < 0.009 || distCenter < 0.0024 || distOval < 0.0036;
      const seamFactor = overlapBand ? 0.85 : 1.0;

      // Subtle paper fiber tone modulation & radial corner sheen
      const edgeDist = Math.abs(u - 0.5) * 2.0;
      const tensionLight = 1.0 + Math.sin(tTop * 11.0 + edgeDist * 6.0) * 0.022;
      const spineGhost = distCenter < 0.0024 ? 0.90 : 1.0;
      const lowerStickGhost = Math.abs(tTop - KITE_PROPORTIONS.purpleBandEndT) < 0.0034 ? 0.93 : 1.0;

      const mult = seamFactor * spineGhost * lowerStickGhost * tensionLight;
      const idx = (py * size + px) * 4;
      data[idx] = Math.max(0, Math.min(255, (baseR + grain) * mult));
      data[idx + 1] = Math.max(0, Math.min(255, (baseG + grain) * mult));
      data[idx + 2] = Math.max(0, Math.min(255, (baseB + grain) * mult));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  sharedClassicSilkTexCache.set(maxAnisotropy, tex);
  return tex;
}

interface SilkSurfaceMaps {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates procedural stretched-silk (papel de seda) normal + roughness maps
 * with radial tension creases from anchor corners and fine paper fiber weave.
 */
function getSharedSilkSurfaceMaps(maxAnisotropy: number): SilkSurfaceMaps | null {
  if (typeof document === 'undefined') return null;
  const cached = sharedSilkMapsCache.get(maxAnisotropy);
  if (cached) return cached;
  const size = 384;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');
  if (!nCtx || !rCtx) return null;

  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const nData = nImg.data;
  const rData = rImg.data;

  const heightAt = (u: number, v: number): number => {
    // Radial tension folds converging toward side wing corners & bottom tip
    const dxL = u - 0.05;
    const dyL = v - 0.56;
    const angL = Math.atan2(dyL, dxL);
    const distL = Math.hypot(dxL, dyL);
    const foldL = Math.sin(angL * 15.0 + distL * 8.5) * Math.exp(-distL * 2.05);

    const dxR = u - 0.95;
    const dyR = v - 0.56;
    const angR = Math.atan2(dyR, dxR);
    const distR = Math.hypot(dxR, dyR);
    const foldR = Math.sin(angR * 15.0 - distR * 8.5) * Math.exp(-distR * 2.05);

    const dxB = u - 0.5;
    const dyB = v - 0.04;
    const angB = Math.atan2(dyB, dxB);
    const distB = Math.hypot(dxB, dyB);
    const foldB = Math.sin(angB * 13.0) * Math.exp(-distB * 2.75);

    // Tissue-paper ripples & crisscrossed cellulose micro-fiber mesh
    const ripple =
      Math.sin(u * 21.0 + Math.cos(v * 16.0) * 1.45) * 0.40 +
      Math.cos(v * 25.0 - Math.sin(u * 18.0) * 1.25) * 0.36;
    const fiber =
      Math.sin(u * 112.0 + v * 64.0) * 0.16 +
      Math.cos(u * 74.0 - v * 118.0) * 0.14 +
      Math.sin((u + v) * 168.0) * 0.08;

    return (foldL + foldR) * 0.58 + foldB * 0.42 + ripple * 0.46 + fiber * 0.42;
  };

  const eps = 1 / size;
  for (let py = 0; py < size; py++) {
    const v = 1 - py / (size - 1);
    for (let px = 0; px < size; px++) {
      const u = px / (size - 1);
      const hC = heightAt(u, v);
      const hX = heightAt(Math.min(1, u + eps), v);
      const hY = heightAt(u, Math.min(1, v + eps));

      const strength = 4.2;
      let nx = (hC - hX) * strength;
      let ny = (hC - hY) * strength;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      const nzz = nz * inv;

      const idx = (py * size + px) * 4;
      nData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((nzz * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;

      // Natural satin-paper roughness variation (0.40..0.82 -> 102..209 grayscale)
      const fiberR =
        Math.sin(u * 96.0 + v * 54.0) * 0.045 + Math.cos(v * 82.0 - u * 64.0) * 0.045;
      const roughVal = Math.max(0.40, Math.min(0.84, 0.61 - hC * 0.10 + fiberR));
      const rv = Math.round(roughVal * 255);
      rData[idx] = rv;
      rData[idx + 1] = rv;
      rData[idx + 2] = rv;
      rData[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.anisotropy = maxAnisotropy;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.generateMipmaps = true;
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.needsUpdate = true;

  const maps = { normalMap, roughnessMap };
  sharedSilkMapsCache.set(maxAnisotropy, maps);
  return maps;
}

export interface SilkShaderUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
  uAirSpeed: { value: number };
  uTension: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uScaleInv: { value: number };
  uLuminousStrength: { value: number };
  uLuminousColor: { value: THREE.Color };
  uNightMix: { value: number };
}

/**
 * Adds subtle wind-pressure membrane vibration, natural tension ripples, warm backlit
 * paper/plastic translucency, and optional localized silk luminescence (especially vivid at night)
 * without illuminating surrounding world geometry.
 */
function applySilkWindAndTranslucencyShader(
  material: THREE.MeshStandardMaterial,
  scale: number,
  isTradicional: boolean,
  cacheTag: string,
  luminousOptions?: { strength?: number; colorHex?: string },
): SilkShaderUniforms {
  const uniforms: SilkShaderUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.45 },
    uAirSpeed: { value: 7.5 },
    uTension: { value: 0.25 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
    uScaleInv: { value: 1 / Math.max(0.2, scale) },
    uLuminousStrength: { value: luminousOptions?.strength ?? 0 },
    uLuminousColor: { value: new THREE.Color(luminousOptions?.colorHex || '#38bdf8') },
    uNightMix: { value: 0 },
  };

  material.customProgramCacheKey = () => `kite-silk-wind-translucency-${cacheTag}-v2`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uAirSpeed = uniforms.uAirSpeed;
    shader.uniforms.uTension = uniforms.uTension;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uScaleInv = uniforms.uScaleInv;
    shader.uniforms.uLuminousStrength = uniforms.uLuminousStrength;
    shader.uniforms.uLuminousColor = uniforms.uLuminousColor;
    shader.uniforms.uNightMix = uniforms.uNightMix;

    shader.vertexShader =
      `uniform float uTime;\nuniform float uWindStrength;\nuniform float uAirSpeed;\nuniform float uTension;\nuniform float uScaleInv;\nvarying vec3 vSilkWorldPos;\nvarying vec2 vSilkPanelUv;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec2 normP = transformed.xy * uScaleInv;
      vSilkPanelUv = uv;
      // Pin central spine (x=0) and upper/lower perimeter corners cleanly; ripple slack silk bays
      float spinePin = smoothstep(0.012, 0.085, abs(normP.x));
      float edgePin = 1.0 - smoothstep(0.68, 1.0, abs(uv.x - 0.5) * 2.0) * 0.55;
      float vertPin = sin(clamp(uv.y, 0.02, 0.98) * 3.14159265);
      float membraneMask = spinePin * edgePin * (0.38 + 0.62 * vertPin);
      float flutterFreq = 7.5 + clamp(uAirSpeed, 0.0, 26.0) * 0.72 + uTension * 4.5;
      float rippleA = sin(uTime * flutterFreq + normP.y * 17.5 + abs(normP.x) * 14.0);
      float rippleB = cos(uTime * (flutterFreq * 1.47) - normP.y * 23.0 + normP.x * 19.0) * 0.55;
      float bellyLift = (0.0022 + clamp(uWindStrength, 0.0, 1.5) * 0.0032 + uTension * 0.0025) * membraneMask;
      float flutterAmp = (0.0014 + clamp(uWindStrength, 0.0, 1.5) * 0.0028 + uTension * 0.0014) * membraneMask;
      transformed.z += (bellyLift + (rippleA + rippleB) * flutterAmp) / max(uScaleInv, 0.1);
      `,
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vSilkWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `,
    );

    shader.fragmentShader =
      `uniform vec3 uSunDir;\nuniform float uTime;\nuniform float uTension;\nuniform float uWindStrength;\nuniform float uLuminousStrength;\nuniform vec3 uLuminousColor;\nuniform float uNightMix;\nvarying vec3 vSilkWorldPos;\nvarying vec2 vSilkPanelUv;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      vec3 viewDirW = normalize(cameraPosition - vSilkWorldPos);
      // Warm sunlit paper translucency when light shines from behind the kite
      float sunAlign = max(dot(viewDirW, -normalize(uSunDir)), 0.0);
      float dayAtten = mix(1.0, 0.25, clamp(uNightMix, 0.0, 1.0));
      float backlit = pow(sunAlign, 2.15) * ${isTradicional ? '0.52' : '0.38'} * dayAtten;
      // Subtle translucent bamboo silhouette when sun strongly backlights the paper
      float centerStickShadow = 1.0 - (1.0 - smoothstep(0.0, 0.018, abs(vSilkPanelUv.x - 0.5))) * 0.44;
      ${
        isTradicional
          ? 'float crossStickShadow = 1.0 - (1.0 - smoothstep(0.0, 0.022, abs(vSilkPanelUv.y - 0.36))) * 0.30;'
          : 'float crossStickShadow = 1.0;'
      }
      float skyWrapGlow = (0.065 + 0.045 * clamp(uWindStrength, 0.0, 1.2)) * dayAtten;
      vec3 warmScatterTint = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.04, 0.86), backlit * 0.48);
      vec3 transColor = warmScatterTint * (backlit * centerStickShadow * crossStickShadow + skyWrapGlow);
      // Soft fiber micro-glint at grazing angles
      float grazing = pow(1.0 - abs(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0))), 2.1);
      totalEmissiveRadiance += transColor + diffuseColor.rgb * (grazing * (0.055 + uTension * 0.035) * dayAtten);
      // Localized self-glow for luminous silks (visible softly by day, vivid & balanced at night)
      if (uLuminousStrength > 0.001) {
        float lumPulse = 0.90 + 0.10 * sin(uTime * 2.4 + vSilkPanelUv.y * 5.0);
        float lumFresnel = pow(1.0 - abs(dot(normalize(vNormal), viewDirW)), 1.85);
        float nightBoost = mix(0.38, 1.08, clamp(uNightMix, 0.0, 1.0));
        vec3 lumTint = mix(diffuseColor.rgb, uLuminousColor, 0.36);
        float lumFactor = uLuminousStrength * nightBoost * lumPulse * (0.48 + 0.46 * lumFresnel);
        totalEmissiveRadiance += lumTint * lumFactor;
      }
      `,
    );
  };
  material.needsUpdate = true;
  return uniforms;
}

function createCustomSilkTexture(
  baseColor: string,
  shapes: SilkShape[],
  layout: ComputedFrameLayout,
  maxAnisotropy: number,
  silkPatternId?: string | null,
  onTextureUpdate?: () => void,
  isDisposed?: () => boolean,
): { tex: THREE.CanvasTexture | null; isShared: boolean } {
  if (typeof document === 'undefined') return { tex: null, isShared: false };
  const uvAspect = layout.upperWidth / Math.max(0.01, layout.yUpper - layout.yBot);
  const canCache = !silkPatternId;
  const cacheKey = canCache
    ? `custom|${baseColor}|${layout.yUpper.toFixed(3)}|${layout.yLower.toFixed(3)}|${layout.yBot.toFixed(3)}|${maxAnisotropy}|${JSON.stringify(shapes)}`
    : '';
  if (canCache) {
    const cached = sharedProceduralSilkTexCache.get(cacheKey);
    if (cached) return { tex: cached, isShared: true };
  }
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { tex: null, isShared: false };

  let tex: THREE.CanvasTexture | null = null;
  const sedaSpec = silkPatternId ? getSedaSpecById(silkPatternId) : null;
  const isPureSolid = sedaSpec?.kind === 'solida';

  const paintAll = (registerAsync: boolean) => {
    const onSedaReady = registerAsync
      ? () => {
          if (isDisposed?.()) return;
          paintAll(false);
          if (tex) tex.needsUpdate = true;
          onTextureUpdate?.();
        }
      : undefined;

    // 1. Base silk color or Seda print sheet
    if (!silkPatternId || !paintSedaPatternOnCanvas(ctx, silkPatternId, size, onSedaReady, uvAspect)) {
      ctx.fillStyle = baseColor || '#f8fafc';
      ctx.fillRect(0, 0, size, size);
    }

    // 2. Added shapes in layer order
    for (let i = 0; i < shapes.length; i++) {
      drawSilkShapeOnCanvas(ctx, shapes[i], size, uvAspect);
    }

    // 3. Subtle translucent silk paper texture & bamboo stick shadows (keep minimal on pure solid sedas)
    if (!isPureSolid) {
      const lowerT = clamp01((layout.yUpper - layout.yLower) / Math.max(0.01, layout.yUpper - layout.yBot));
      const lowerPy = lowerT * size;
      ctx.fillStyle = 'rgba(72, 52, 26, 0.08)';
      ctx.fillRect(size * 0.5 - 1.5, 0, 3, size);
      ctx.fillRect(0, lowerPy - 1, size, 2);

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.03)';
      ctx.lineWidth = 1;
      for (let y = 0; y < size; y += 8) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(size, y);
        ctx.stroke();
      }
    }
  };

  paintAll(true);

  tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  if (canCache) {
    setCachedProceduralSilkTex(cacheKey, tex);
  }
  return { tex, isShared: canCache };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Builds the curved 3D Silk Mesh covering ONLY from yUpper down to yBot.
 * The upper triangle (yUpper -> yTop) remains completely uncovered!
 */
export function buildSilkGeometry(scale: number): THREE.BufferGeometry {
  const { yUpper, yBot, upperWidth, bowDepth } = KITE_PROPORTIONS;
  const cols = 18;
  const rows = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rows; r++) {
    const vFrac = r / rows;
    const yNorm = yBot + (yUpper - yBot) * vFrac;
    const hw = kiteHalfWidthAtY(yNorm);
    const vTex = (yNorm - yBot) / (yUpper - yBot);

    for (let c = 0; c <= cols; c++) {
      const s = (c / cols) * 2 - 1;
      const xNorm = s * hw;
      const zNorm = -bowDepth * s * s * (hw / (upperWidth / 2));

      positions.push(xNorm * scale, yNorm * scale, zNorm * scale);
      const uTex = 0.5 + xNorm / upperWidth;
      uvs.push(uTex, vTex);
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, b, e);
      indices.push(a, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds the curved 3D Silk Mesh following modified stick endpoints, widths, offsets, and curvatures.
 */
export function buildCustomSilkGeometry(
  layout: ComputedFrameLayout,
  scale: number,
): THREE.BufferGeometry {
  const cols = 18;
  const rows = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const hwU = layout.upperWidth * 0.5;
  const hwL = layout.lowerWidth * 0.5;
  const maxHalfW = Math.max(hwU, hwL, 0.05);
  const totalHeight = Math.max(0.01, layout.yUpper - layout.yBot);
  const vSplit = (layout.yLower - layout.yBot) / totalHeight;

  for (let r = 0; r <= rows; r++) {
    const vFrac = r / rows;
    const baseYNorm = layout.yBot + totalHeight * vFrac;
    const vTex = (baseYNorm - layout.yBot) / totalHeight;

    for (let c = 0; c <= cols; c++) {
      const s = (c / cols) * 2 - 1;
      const s2 = s * s;

      let xNorm: number;
      let yNorm: number;
      let bowAtPoint: number;

      if (vFrac >= vSplit) {
        const tBand = clamp01((vFrac - vSplit) / Math.max(0.001, 1 - vSplit));
        const xLow = layout.lowerOffsetX + s * hwL;
        const xUp = layout.upperOffsetX + s * hwU;
        const yLow = layout.yLower - layout.lowerArchDown * s2;
        const yUp = layout.yUpper - layout.upperArchDown * s2;
        xNorm = xLow * (1 - tBand) + xUp * tBand;
        yNorm = yLow * (1 - tBand) + yUp * tBand;
        bowAtPoint = (layout.lowerBow * (1 - tBand) + layout.upperBow * tBand) * s2;
      } else {
        const tBand = clamp01(vFrac / Math.max(0.001, vSplit));
        const xBot = layout.spineOffsetX + s * 0.003;
        const xLow = layout.lowerOffsetX + s * hwL;
        const yLow = layout.yLower - layout.lowerArchDown * s2;
        xNorm = xBot * (1 - tBand) + xLow * tBand;
        yNorm = layout.yBot * (1 - tBand) + yLow * tBand;
        bowAtPoint = (0.004 * (1 - tBand) + layout.lowerBow * tBand) * s2;
      }

      const zNorm =
        -bowAtPoint +
        layout.spineCurvature * (1 - s2) * Math.sin(Math.PI * vFrac) * 0.45;

      positions.push(xNorm * scale, yNorm * scale, zNorm * scale);
      const centerX =
        vFrac >= vSplit
          ? layout.lowerOffsetX * (1 - clamp01((vFrac - vSplit) / Math.max(0.001, 1 - vSplit))) +
            layout.upperOffsetX * clamp01((vFrac - vSplit) / Math.max(0.001, 1 - vSplit))
          : layout.spineOffsetX * (1 - clamp01(vFrac / Math.max(0.001, vSplit))) +
            layout.lowerOffsetX * clamp01(vFrac / Math.max(0.001, vSplit));
      const uTex = 0.5 + (xNorm - centerX) / Math.max(0.04, maxHalfW * 2);
      uvs.push(clamp01(uTex), clamp01(vTex));
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, b, e);
      indices.push(a, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export interface KiteFlightVisualParams {
  elapsedTime: number;
  windSpeed: number;
  airSpeed: number;
  tension: number;
  sunDir?: { x: number; y: number; z: number };
  nightMix?: number;
}

export interface BrazilianKiteInstance {
  group: THREE.Group;
  scale: number;
  anchors: KiteFramePoints;
  stickMeshes: THREE.Mesh[];
  silkMesh: THREE.Mesh;
  setWingFlex: (flexAmount: number) => void;
  setEmboladaVisual?: (amount: number, elapsedTime: number, wrapNorm?: number) => void;
  updateFlightVisuals?: (params: KiteFlightVisualParams) => void;
  updateIdle: (elapsedTime: number, basePos: THREE.Vector3, baseRotY: number) => void;
  dispose: () => void;
}

let sharedEmboladaRibbonMat: THREE.LineBasicMaterial | null = null;
let sharedEmboladaLineMat: THREE.LineBasicMaterial | null = null;

function buildEmboladaTangleOverlay(
  group: THREE.Group,
  scale: number,
  disposables: Array<{ dispose: () => void }>,
): (amount: number, elapsedTime: number, wrapNorm?: number) => void {
  const tangleGroup = new THREE.Group();
  tangleGroup.name = 'EmboladaTangleOverlay';
  tangleGroup.visible = false;

  if (!sharedEmboladaRibbonMat) {
    sharedEmboladaRibbonMat = new THREE.LineBasicMaterial({
      color: 0x161618,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
  }
  if (!sharedEmboladaLineMat) {
    sharedEmboladaLineMat = new THREE.LineBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
  }

  // Dark tangled plastic rabiola strands across sail + dense knot cluster ("bolo de fios") at bottom/tail edge
  const ribVerts: number[] = [];
  const pushSeg = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    ribVerts.push(x0 * scale, y0 * scale, z0 * scale, x1 * scale, y1 * scale, z1 * scale);
  };
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // 1) Long chaotic dark strands sweeping across the sail face (like reference photo)
  for (let i = 0; i < 22; i++) {
    const yStart = -0.34 + rand() * 0.52;
    const xStart = (rand() - 0.5) * 0.56;
    const zSide = rand() < 0.75 ? 0.024 + rand() * 0.032 : -(0.024 + rand() * 0.026);
    let px = xStart;
    let py = yStart;
    let pz = zSide;
    const segs = 3;
    for (let s = 0; s < segs; s++) {
      const nx = Math.max(-0.46, Math.min(0.46, px + (0.12 + rand() * 0.2) * (i % 2 === 0 ? 1 : -1)));
      const ny = Math.max(-0.56, Math.min(0.32, py + (rand() - 0.56) * 0.24));
      const nz = pz + (rand() - 0.5) * 0.028;
      pushSeg(px, py, pz, nx, ny, nz);
      px = nx;
      py = ny;
      pz = nz;
    }
  }
  // 2) Dense dark tangled cluster ("bolo de fios") on bottom & lower-right tail edge
  for (let i = 0; i < 28; i++) {
    const a0 = rand() * Math.PI * 2;
    const r0 = 0.04 + rand() * 0.16;
    const cx = i < 16 ? 0.16 : -0.02;
    const cy = i < 16 ? -0.32 : -0.44;
    const x0 = cx + Math.cos(a0) * r0;
    const y0 = cy + Math.sin(a0) * r0 * 0.85;
    const z0 = (rand() - 0.35) * 0.09;
    const a1 = a0 + 0.9 + rand() * 1.9;
    const r1 = 0.05 + rand() * 0.17;
    const x1 = cx + Math.cos(a1) * r1;
    const y1 = cy + Math.sin(a1) * r1 * 0.85;
    const z1 = (rand() - 0.35) * 0.09;
    pushSeg(x0, y0, z0, x1, y1, z1);
  }
  const ribGeo = new THREE.BufferGeometry();
  ribGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribVerts, 3));
  disposables.push(ribGeo);
  const ribLines = new THREE.LineSegments(ribGeo, sharedEmboladaRibbonMat);
  ribLines.frustumCulled = false;
  tangleGroup.add(ribLines);

  // 3) White/light main-line loops wrapped diagonally across the kite body & bridle
  const lineVerts: number[] = [];
  const pushLine = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    lineVerts.push(x0 * scale, y0 * scale, z0 * scale, x1 * scale, y1 * scale, z1 * scale);
  };
  for (let loop = 0; loop < 5; loop++) {
    const tilt = -0.35 + loop * 0.28;
    const ox = (loop - 2) * 0.04;
    const oy = -0.18 + loop * 0.09;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const t0 = (s / steps) * Math.PI * 2;
      const t1 = ((s + 1) / steps) * Math.PI * 2;
      const x0 = ox + Math.cos(t0) * 0.36;
      const y0 = oy + Math.sin(t0) * (0.14 + Math.abs(tilt) * 0.18);
      const z0 = Math.sin(t0) * 0.065 + 0.015;
      const x1 = ox + Math.cos(t1) * 0.36;
      const y1 = oy + Math.sin(t1) * (0.14 + Math.abs(tilt) * 0.18);
      const z1 = Math.sin(t1) * 0.065 + 0.015;
      pushLine(x0, y0, z0, x1, y1, z1);
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
  disposables.push(lineGeo);
  const loopLines = new THREE.LineSegments(lineGeo, sharedEmboladaLineMat);
  loopLines.frustumCulled = false;
  tangleGroup.add(loopLines);

  group.add(tangleGroup);

  return (amount: number, elapsedTime: number, wrapNorm = 0) => {
    const visAmount = Math.max(amount, wrapNorm * 0.85);
    if (visAmount <= 0.025) {
      if (tangleGroup.visible) tangleGroup.visible = false;
      return;
    }
    tangleGroup.visible = true;
    const s = 0.72 + Math.min(1, visAmount) * 0.36;
    tangleGroup.scale.set(
      s,
      s * (0.94 + Math.sin(elapsedTime * 5.4) * 0.04 * visAmount),
      s,
    );
    tangleGroup.rotation.z =
      Math.sin(elapsedTime * 3.9) * 0.08 * visAmount +
      (wrapNorm > 0.1 ? Math.sin(elapsedTime * 2.2) * 0.12 * wrapNorm : 0);
    // Keep pure rabiola-on-line wrap focused more toward tail cluster
    ribLines.visible = true;
    loopLines.visible = visAmount > 0.22;
  };
}

export interface BuildKiteOptions {
  scale?: number;
  maxAnisotropy?: number;
  castShadow?: boolean;
  customization?: KiteCustomizationConfig;
  frameOnly?: boolean;
  whiteSilkPreview?: boolean;
  highlightStick?: StickId | null;
  perimeterCordRadiusScale?: number;
  onTextureUpdate?: () => void;
}

type VariantModelId = Exclude<KiteModelId, 'tradicional'>;

export interface VariantKiteDimensions {
  yTop: number;
  yBot: number;
  yWaist: number;
  halfW: number;
  bowDepth: number;
  archHeight: number;
  upperConvex: number;
  lowerTaperPow: number;
  spineRadius: number;
  archRadius: number;
  spineColor: number;
  archColor: number;
  archCrossTopFrac: number;
  archEdgeEndFrac: number;
  archCrossHandleFrac: number;
  archEdgeApproachFrac: number;
  archOverSpine: boolean;
  hasCenterSpliceTape: boolean;
  hasRabiola: boolean;
}

export const VARIANT_KITE_SPECS: Record<VariantModelId, VariantKiteDimensions> = {
  // Peixinho (Reference Image 3): bamboo spine tip-to-tip over thin white fiberglass upper arch (~19.5% down, ~67% upper edges)
  peixinho: {
    yTop: 0.25,
    yBot: -0.25,
    yWaist: 0.0,
    halfW: 0.24,
    bowDepth: 0.022,
    archHeight: 0.142,
    upperConvex: 0.012,
    lowerTaperPow: 1.0,
    spineRadius: 0.0024,
    archRadius: 0.0017,
    spineColor: 0xc5a268,
    archColor: 0xedf4fb,
    archCrossTopFrac: 0.195,
    archEdgeEndFrac: 0.67,
    archCrossHandleFrac: 0.45,
    archEdgeApproachFrac: 0.36,
    archOverSpine: false,
    hasCenterSpliceTape: false,
    hasRabiola: true,
  },
  // Raia Verde: thin dark fiberglass spine tip-to-tip & curved in-plane fiberglass bow (zero -Z pullback), NO rabiola
  raia: {
    yTop: 0.30,
    yBot: -0.30,
    yWaist: 0.02,
    halfW: 0.29,
    bowDepth: 0,
    archHeight: 0.165,
    upperConvex: 0.028,
    lowerTaperPow: 1.03,
    spineRadius: 0.0022,
    archRadius: 0.0018,
    spineColor: 0x1b222a,
    archColor: 0x1b222a,
    archCrossTopFrac: 0.266,
    archEdgeEndFrac: 0.77,
    archCrossHandleFrac: 0.50,
    archEdgeApproachFrac: 0.27,
    archOverSpine: true,
    hasCenterSpliceTape: false,
    hasRabiola: false,
  },
  // Raia Veloster: asa delta esportiva agressiva com cauda afiada, sem rabiola
  raia_veloster: {
    yTop: 0.29,
    yBot: -0.29,
    yWaist: 0.068,
    halfW: 0.32,
    bowDepth: 0,
    archHeight: 0.155,
    upperConvex: 0.020,
    lowerTaperPow: 1.48,
    spineRadius: 0.0021,
    archRadius: 0.0017,
    spineColor: 0x1b222a,
    archColor: 0x1b222a,
    archCrossTopFrac: 0.225,
    archEdgeEndFrac: 0.73,
    archCrossHandleFrac: 0.45,
    archEdgeApproachFrac: 0.31,
    archOverSpine: true,
    hasCenterSpliceTape: false,
    hasRabiola: false,
  },
  // Flechinha (Reference Image 2): bamboo spine tip-to-tip with mid splice wrap + thinner white fiberglass broad upper arch (~16.5% down, ~72% upper edges)
  flechinha: {
    yTop: 0.28,
    yBot: -0.28,
    yWaist: 0.025,
    halfW: 0.23,
    bowDepth: 0.024,
    archHeight: 0.158,
    upperConvex: 0.015,
    lowerTaperPow: 1.24,
    spineRadius: 0.0025,
    archRadius: 0.0017,
    spineColor: 0xc5a268,
    archColor: 0xf1f5f9,
    archCrossTopFrac: 0.165,
    archEdgeEndFrac: 0.72,
    archCrossHandleFrac: 0.43,
    archEdgeApproachFrac: 0.38,
    archOverSpine: true,
    hasCenterSpliceTape: true,
    hasRabiola: true,
  },
};

export function variantHalfWidthAtY(
  modelId: VariantModelId,
  yNorm: number,
  raiaLayout?: RaiaLayout | null,
): number {
  if (isTwoStickEditableModel(modelId) && raiaLayout) {
    return raiaHalfWidthAtY(raiaLayout, yNorm);
  }
  const spec = VARIANT_KITE_SPECS[modelId];
  if (yNorm >= spec.yWaist) {
    const t = clamp01((spec.yTop - yNorm) / Math.max(0.001, spec.yTop - spec.yWaist));
    const swept = modelId === 'raia_veloster' ? Math.pow(t, 0.88) : t;
    const curve = Math.sin(t * Math.PI) * spec.upperConvex;
    return Math.max(0.002, spec.halfW * swept + curve);
  }
  const t = clamp01((yNorm - spec.yBot) / Math.max(0.001, spec.yWaist - spec.yBot));
  return Math.max(0.002, spec.halfW * Math.pow(t, spec.lowerTaperPow));
}

export function buildVariantSilkGeometry(
  modelId: VariantModelId,
  scale: number,
  raiaLayout?: RaiaLayout | null,
): THREE.BufferGeometry {
  const spec = VARIANT_KITE_SPECS[modelId];
  const useRaia = Boolean(raiaLayout && isTwoStickEditableModel(modelId));
  const yTop = useRaia && raiaLayout ? raiaLayout.yTop : spec.yTop;
  const yBot = useRaia && raiaLayout ? raiaLayout.yBot : spec.yBot;
  const halfW = useRaia && raiaLayout ? raiaLayout.halfW : spec.halfW;
  const bowDepth = isTwoStickEditableModel(modelId) ? 0 : spec.bowDepth;

  const cols = 22;
  const rows = 26;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rows; r++) {
    const vFrac = r / rows;
    const yNorm = yBot + (yTop - yBot) * vFrac;
    const hw = variantHalfWidthAtY(modelId, yNorm, raiaLayout);
    const vTex = (yNorm - yBot) / Math.max(0.001, yTop - yBot);
    const bowEnvelope = Math.sin(vFrac * Math.PI);

    for (let c = 0; c <= cols; c++) {
      const s = (c / cols) * 2 - 1;
      const xNorm = s * hw;
      const zNorm = -bowDepth * bowEnvelope * s * s;

      positions.push(xNorm * scale, yNorm * scale, zNorm * scale);
      const uTex = clamp01(0.5 + xNorm / (halfW * 2));
      uvs.push(uTex, clamp01(vTex));
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      indices.push(a, b, e);
      indices.push(a, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Reproduces the Peixinho Azul geometric pattern from Reference Image 2 cleanly with NO sticks on front.
 */
function createPeixinhoClassicTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = sharedPeixinhoSilkTexCache.get(maxAnisotropy);
  if (cached) return cached;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size * 0.5;
  const blue = '#669ec2';
  const cream = '#ded9cf';
  const charcoal = '#585046';

  // Background pale blue across full diamond
  ctx.fillStyle = blue;
  ctx.fillRect(0, 0, size, size);

  // Dark charcoal curved wing wedges on all 4 diagonal corners (matching Image 2)
  const wingOffset = size * 0.105;
  const curveR = size * 0.36;
  const quadrants: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [sx, sy] of quadrants) {
    ctx.save();
    ctx.translate(half, half);
    ctx.scale(sx, sy);

    // Outer cream arc band framing each charcoal wedge
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.moveTo(size * 0.06, size * 0.06);
    ctx.lineTo(size * 0.48, size * 0.04);
    ctx.lineTo(size * 0.48, size * 0.48);
    ctx.lineTo(size * 0.04, size * 0.48);
    ctx.closePath();
    ctx.fill();

    // Charcoal wedge slightly inset from cream arc
    ctx.fillStyle = charcoal;
    ctx.beginPath();
    ctx.moveTo(wingOffset, wingOffset);
    ctx.quadraticCurveTo(wingOffset + curveR * 0.35, wingOffset + size * 0.015, size * 0.48, wingOffset - size * 0.025);
    ctx.lineTo(size * 0.48, size * 0.48);
    ctx.lineTo(wingOffset - size * 0.025, size * 0.48);
    ctx.quadraticCurveTo(wingOffset + size * 0.015, wingOffset + curveR * 0.35, wingOffset, wingOffset);
    ctx.closePath();
    ctx.fill();

    // Re-carve sweeping pale-blue arm boundaries cleanly
    ctx.fillStyle = cream;
    ctx.beginPath();
    ctx.moveTo(size * 0.062, size * 0.062);
    ctx.quadraticCurveTo(size * 0.14, size * 0.095, size * 0.48, size * 0.088);
    ctx.lineTo(size * 0.48, size * 0.056);
    ctx.quadraticCurveTo(size * 0.13, size * 0.062, size * 0.062, size * 0.062);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(size * 0.062, size * 0.062);
    ctx.quadraticCurveTo(size * 0.095, size * 0.14, size * 0.088, size * 0.48);
    ctx.lineTo(size * 0.056, size * 0.48);
    ctx.quadraticCurveTo(size * 0.062, size * 0.13, size * 0.062, size * 0.062);
    ctx.closePath();
    ctx.fill();

    // Blue sweeping arm inside the cross
    ctx.fillStyle = blue;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size * 0.058, 0);
    ctx.lineTo(size * 0.058, size * 0.48);
    ctx.lineTo(0, size * 0.48);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size * 0.48, 0);
    ctx.lineTo(size * 0.48, size * 0.058);
    ctx.lineTo(0, size * 0.058);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // Central grid motif: 3x3 mosaic (cream center, charcoal sides, pale-blue corners)
  const cell = size * 0.044;
  const c0 = half - cell * 1.5;
  for (let gx = 0; gx < 3; gx++) {
    for (let gy = 0; gy < 3; gy++) {
      if (gx === 1 && gy === 1) ctx.fillStyle = cream;
      else if (gx === 1 || gy === 1) ctx.fillStyle = charcoal;
      else ctx.fillStyle = '#7bb3d4';
      ctx.fillRect(c0 + gx * cell, c0 + gy * cell, cell + 0.5, cell + 0.5);
    }
  }

  // Subtle cream hem along lower left & lower right edges (visible in Image 2)
  ctx.strokeStyle = cream;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, half);
  ctx.lineTo(half, size);
  ctx.lineTo(size, half);
  ctx.stroke();

  // Subtle paper fiber grain & cut-paper edge crispness without painting sticks on front
  const imgData = ctx.getImageData(0, 0, size, size);
  const pxData = imgData.data;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const idx = (py * size + px) * 4;
      const grain =
        (Math.sin(px * 0.8 + py * 0.35) +
          Math.cos(px * 0.3 - py * 0.9) +
          Math.sin(px * 2.1 - py * 1.3) * 0.5) *
        2.8;
      pxData[idx] = Math.max(0, Math.min(255, pxData[idx] + grain));
      pxData[idx + 1] = Math.max(0, Math.min(255, pxData[idx + 1] + grain));
      pxData[idx + 2] = Math.max(0, Math.min(255, pxData[idx + 2] + grain));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  sharedPeixinhoSilkTexCache.set(maxAnisotropy, tex);
  return tex;
}

/**
 * Generates aggressive crimson + carbon delta racing graphic silk for Raia Veloster (zero sticks painted).
 */
function createRaiaVelosterClassicTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = sharedRaiaVelosterSilkTexCache.get(maxAnisotropy);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size * 0.5;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, size, size);

  // Crimson red upper aero nose wing wedge
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(half, 0);
  ctx.lineTo(size, size * 0.42);
  ctx.lineTo(half, size * 0.62);
  ctx.lineTo(0, size * 0.42);
  ctx.closePath();
  ctx.fill();

  // Sharp white & amber delta speed chevrons
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(half, size * 0.14);
  ctx.lineTo(size * 0.88, size * 0.39);
  ctx.lineTo(half, size * 0.49);
  ctx.lineTo(size * 0.12, size * 0.39);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.moveTo(half, size * 0.22);
  ctx.lineTo(size * 0.78, size * 0.40);
  ctx.lineTo(half, size * 0.45);
  ctx.lineTo(size * 0.22, size * 0.40);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(half, size * 0.52);
  ctx.lineTo(size * 0.72, size * 0.44);
  ctx.lineTo(half, size * 0.74);
  ctx.lineTo(size * 0.28, size * 0.44);
  ctx.closePath();
  ctx.fill();

  const imgData = ctx.getImageData(0, 0, size, size);
  const pxData = imgData.data;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const idx = (py * size + px) * 4;
      const micro = (Math.sin(px * 0.65 + py * 0.35) + Math.cos(px * 0.3 - py * 0.85)) * 2.0;
      pxData[idx] = Math.max(0, Math.min(255, pxData[idx] + micro));
      pxData[idx + 1] = Math.max(0, Math.min(255, pxData[idx + 1] + micro));
      pxData[idx + 2] = Math.max(0, Math.min(255, pxData[idx + 2] + micro));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  sharedRaiaVelosterSilkTexCache.set(maxAnisotropy, tex);
  return tex;
}

/**
 * Generates clean silk/film front texture for Raia Verde or Flechinha with ZERO sticks drawn.
 */
function createCleanVariantSilkTexture(
  baseColor: string,
  shapes: SilkShape[],
  highlightSheen: boolean,
  maxAnisotropy: number,
  silkPatternId?: string | null,
  onTextureUpdate?: () => void,
  isDisposed?: () => boolean,
  uvAspect = 1,
): { tex: THREE.CanvasTexture | null; isShared: boolean } {
  if (typeof document === 'undefined') return { tex: null, isShared: false };
  const canCache = !silkPatternId;
  const cacheKey = canCache
    ? `variant|${baseColor}|${highlightSheen ? 1 : 0}|${uvAspect.toFixed(2)}|${maxAnisotropy}|${JSON.stringify(shapes)}`
    : '';
  if (canCache) {
    const cached = sharedProceduralSilkTexCache.get(cacheKey);
    if (cached) return { tex: cached, isShared: true };
  }
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { tex: null, isShared: false };

  let tex: THREE.CanvasTexture | null = null;

  const silkSedaSpec = silkPatternId ? getSedaSpecById(silkPatternId) : null;
  const isPureSolid = silkSedaSpec?.kind === 'solida';

  const paintAll = (registerAsync: boolean) => {
    const onSedaReady = registerAsync
      ? () => {
          if (isDisposed?.()) return;
          paintAll(false);
          if (tex) tex.needsUpdate = true;
          onTextureUpdate?.();
        }
      : undefined;

    if (!silkPatternId || !paintSedaPatternOnCanvas(ctx, silkPatternId, size, onSedaReady, uvAspect)) {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, size, size);
    }

    if (highlightSheen && !isPureSolid) {
      const grad = ctx.createLinearGradient(0, 0, size, size * 0.85);
      grad.addColorStop(0, 'rgba(255,255,255,0.12)');
      grad.addColorStop(0.45, 'rgba(255,255,255,0.0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.09)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    for (let i = 0; i < shapes.length; i++) {
      drawSilkShapeOnCanvas(ctx, shapes[i], size, uvAspect);
    }

    if (!isPureSolid) {
      // Subtle surface fiber/film variation so stretched silk never reads as flat toy color
      const imgData = ctx.getImageData(0, 0, size, size);
      const pxData = imgData.data;
      for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
          const idx = (py * size + px) * 4;
          const micro =
            (Math.sin(px * 0.65 + py * 0.4) + Math.cos(px * 0.25 - py * 0.75)) * 2.2;
          pxData[idx] = Math.max(0, Math.min(255, pxData[idx] + micro));
          pxData[idx + 1] = Math.max(0, Math.min(255, pxData[idx + 1] + micro));
          pxData[idx + 2] = Math.max(0, Math.min(255, pxData[idx + 2] + micro));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }
  };

  paintAll(true);

  tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  if (canCache) {
    setCachedProceduralSilkTex(cacheKey, tex);
  }
  return { tex, isShared: canCache };
}

const BLUE_MINI_KITE_DEFAULT_HEX = 0x1d4ed8;

/**
 * Builds the single decorative blue mini-kite mounted directly onto the tip of the
 * existing central stick (bico) of the classic Pipa — zero extra rods, no antenna mast,
 * no additional threads or floating parts.
 */
function buildNoseOrnamentGroup(
  rawOrnament: Partial<NoseOrnamentConfig> | undefined,
  topTipAnchor: THREE.Vector3,
  spineRadiusNorm: number,
  scale: number,
  disposables: Array<{ dispose: () => void }>,
  silkMaps: SilkSurfaceMaps | null,
  castShadow: boolean,
): THREE.Group | null {
  const ornament = normalizeNoseOrnament(rawOrnament, 'tradicional');
  if (ornament.modelId !== 'pipinha_diamante') return null;

  const ornGroup = new THREE.Group();
  ornGroup.name = `kite_nose_ornament_${ornament.modelId}`;

  const sizeScale = ornament.sizeScale ?? 1.0;
  const verticalOffsetCm = ornament.verticalOffsetCm ?? 0;
  const miniH = 0.088 * sizeScale * scale;
  const miniHalfW = 0.036 * sizeScale * scale;
  // Mounted directly onto the central stick tip (anchors.topTip) along spine Y axis ONLY
  const rawBaseY = topTipAnchor.y - miniH * 0.42 + verticalOffsetCm * 0.01 * scale;
  const miniBaseY = Math.min(topTipAnchor.y - 0.008 * scale, rawBaseY);
  const miniMidY = miniBaseY + miniH * 0.56;
  const miniTopY = miniBaseY + miniH;
  const miniZ = topTipAnchor.z + (Math.max(spineRadiusNorm, 0.0028) + 0.0010) * scale;

  // Always keep the mini-kite in its iconic royal blue (allowing only blue variants such as #2563eb)
  const rawHex = ornament.colorHex.trim().toLowerCase();
  const isExplicitBlue = rawHex === '#1d4ed8' || rawHex === '#2563eb' || rawHex === '#3b82f6';
  const silkMat = new THREE.MeshStandardMaterial({
    color: isExplicitBlue ? rawHex : BLUE_MINI_KITE_DEFAULT_HEX,
    normalMap: silkMaps?.normalMap ?? null,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: silkMaps?.roughnessMap ?? null,
    roughness: 0.56,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  disposables.push(silkMat);

  const shape = new THREE.Shape();
  shape.moveTo(0, miniTopY);
  shape.lineTo(miniHalfW, miniMidY);
  shape.lineTo(0, miniBaseY);
  shape.lineTo(-miniHalfW, miniMidY);
  shape.closePath();

  const miniGeo = new THREE.ShapeGeometry(shape);
  const miniMesh = new THREE.Mesh(miniGeo, silkMat);
  miniMesh.name = 'nose_ornament_mini_kite_silk';
  miniMesh.position.set(topTipAnchor.x, 0, miniZ);
  miniMesh.castShadow = castShadow;
  ornGroup.add(miniMesh);
  disposables.push(miniGeo);

  return ornGroup;
}

function buildVariantKite(
  modelId: VariantModelId,
  options: BuildKiteOptions,
): BrazilianKiteInstance {
  const scale = options.scale ?? 2.2;
  const maxAnisotropy = options.maxAnisotropy ?? 4;
  const castShadow = options.castShadow ?? false;
  const config = options.customization ?? createDefaultCustomization();
  const frameOnly = options.frameOnly ?? false;
  const whiteSilkPreview = options.whiteSilkPreview ?? false;
  const spec = VARIANT_KITE_SPECS[modelId];
  const raiaLayout = isTwoStickEditableModel(modelId)
    ? computeRaiaLayout(config.frame, modelId)
    : null;
  const yTop = raiaLayout ? raiaLayout.yTop : spec.yTop;
  const yBot = raiaLayout ? raiaLayout.yBot : spec.yBot;
  const yWaist = raiaLayout ? raiaLayout.yWaist : spec.yWaist;
  const halfW = raiaLayout ? raiaLayout.halfW : spec.halfW;
  const bowDepth = raiaLayout ? 0 : spec.bowDepth;

  const group = new THREE.Group();
  group.name = `brazilian_kite_${modelId}`;
  const disposables: Array<{ dispose: () => void }> = [];
  let disposed = false;

  const spineSpan = yTop - yBot;
  const archCrossYNorm = raiaLayout ? raiaLayout.archCrossY : yTop - spec.archCrossTopFrac * spineSpan;
  const anchors: KiteFramePoints = {
    topTip: new THREE.Vector3(0, yTop * scale, 0),
    bottomTip: new THREE.Vector3(0, yBot * scale, 0),
    upperLeft: new THREE.Vector3(-halfW * scale, yWaist * scale, -bowDepth * scale),
    upperRight: new THREE.Vector3(halfW * scale, yWaist * scale, -bowDepth * scale),
    lowerLeft: new THREE.Vector3(-halfW * 0.72 * scale, (yBot * 0.5) * scale, -bowDepth * 0.5 * scale),
    lowerRight: new THREE.Vector3(halfW * 0.72 * scale, (yBot * 0.5) * scale, -bowDepth * 0.5 * scale),
    upperCenter: new THREE.Vector3(0, archCrossYNorm * scale, -((raiaLayout ? raiaLayout.spineRadius : spec.spineRadius) + 0.003) * scale),
    lowerCenter: new THREE.Vector3(0, (yWaist - 0.05) * scale, -((raiaLayout ? raiaLayout.spineRadius : spec.spineRadius) + 0.003) * scale),
    spineMid: new THREE.Vector3(0, 0, -((raiaLayout ? raiaLayout.spineRadius : spec.spineRadius) + 0.003) * scale),
    bridleTop: new THREE.Vector3(0, archCrossYNorm * scale, 0.004 * scale),
    bridleBottom: new THREE.Vector3(0, (yBot * 0.34) * scale, 0.004 * scale),
    tailAnchor: new THREE.Vector3(0, yBot * scale, -0.004 * scale),
  };

  // Textures & cached materials (opaque paper, zero stick shadows painted on front)
  const defaultBase =
    modelId === 'raia'
      ? '#59c800'
      : modelId === 'raia_veloster'
      ? '#dc2626'
      : modelId === 'flechinha'
      ? '#e64005'
      : '#669ec2';

  const uvAspect = (halfW * 2) / Math.max(0.01, yTop - yBot);
  let silkTex: THREE.CanvasTexture | null = null;
  let silkTexShared = false;
  if (!frameOnly) {
    if (whiteSilkPreview) {
      const res = createCleanVariantSilkTexture('#f8fafc', [], false, maxAnisotropy, null, undefined, undefined, uvAspect);
      silkTex = res.tex;
      silkTexShared = res.isShared;
    } else if (config.useClassicSilk) {
      if (modelId === 'peixinho') {
        silkTex = createPeixinhoClassicTexture(maxAnisotropy);
        silkTexShared = true;
      } else if (modelId === 'raia_veloster') {
        silkTex = createRaiaVelosterClassicTexture(maxAnisotropy);
        silkTexShared = true;
      } else {
        const res = createCleanVariantSilkTexture(defaultBase, [], true, maxAnisotropy, null, undefined, undefined, uvAspect);
        silkTex = res.tex;
        silkTexShared = res.isShared;
      }
    } else {
      const res = createCleanVariantSilkTexture(
        config.silkBaseColor || defaultBase,
        config.shapes,
        true,
        maxAnisotropy,
        config.silkPatternId,
        options.onTextureUpdate,
        () => disposed,
        uvAspect,
      );
      silkTex = res.tex;
      silkTexShared = res.isShared;
    }
  }
  if (silkTex && !silkTexShared) disposables.push(silkTex);

  const silkMaps = getSharedSilkSurfaceMaps(maxAnisotropy);
  const silkSedaSpec =
    !frameOnly && !whiteSilkPreview && !config.useClassicSilk && config.silkPatternId
      ? getSedaSpecById(config.silkPatternId)
      : null;
  const isLuminousSilk = Boolean(silkSedaSpec?.isLuminous);

  const silkRoughness = isLuminousSilk
    ? 0.26
    : modelId === 'raia_veloster'
    ? 0.34
    : modelId === 'peixinho'
    ? 0.62
    : 0.46;
  const silkMetalness = isLuminousSilk
    ? 0.24
    : modelId === 'raia_veloster'
    ? 0.08
    : 0.02;

  const silkMat = new THREE.MeshStandardMaterial({
    color: silkTex ? 0xffffff : defaultBase,
    map: silkTex,
    normalMap: silkMaps?.normalMap ?? null,
    normalScale: new THREE.Vector2(isLuminousSilk ? 0.34 : 0.48, isLuminousSilk ? 0.34 : 0.48),
    roughnessMap: silkMaps?.roughnessMap ?? null,
    roughness: silkRoughness,
    metalness: silkMetalness,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1.0,
  });
  const silkUniforms = applySilkWindAndTranslucencyShader(silkMat, scale, false, modelId, {
    strength: isLuminousSilk ? (silkSedaSpec?.glowIntensity ?? 0.9) : 0,
    colorHex: silkSedaSpec?.glowColor || silkSedaSpec?.accentColor,
  });

  const highlightStick = options.highlightStick ?? null;
  const spineMatRes = getSharedRodMaterial(
    config.frame.rodStyle,
    'spine',
    spec.spineColor,
    highlightStick === 'spine',
    maxAnisotropy,
  );
  const archMatRes = getSharedRodMaterial(
    config.frame.rodStyle,
    'upper',
    spec.archColor,
    highlightStick === 'upper',
    maxAnisotropy,
  );
  const spineMat = spineMatRes.mat;
  const archMat = archMatRes.mat;
  const tapeMat = getSharedTapeMat();

  disposables.push(silkMat);
  if (!spineMatRes.isShared) disposables.push(spineMat);
  if (!archMatRes.isShared) disposables.push(archMat);

  // === 1. PAPER / PLASTIC SILK SURFACE (Front +Z completely clean) ===
  const silkGeo = buildVariantSilkGeometry(modelId, scale, raiaLayout);
  const silkMesh = new THREE.Mesh(silkGeo, silkMat);
  silkMesh.name = 'kite_silk_surface';
  silkMesh.visible = !frameOnly;
  silkMesh.castShadow = castShadow;
  silkMesh.receiveShadow = true;
  group.add(silkMesh);
  disposables.push(silkGeo);

  // === 2. BACK-ONLY STICKS (-Z strictly behind silk paper) ===
  const stickMeshes: THREE.Mesh[] = [];
  const flexGeos: Array<{ geo: THREE.BufferGeometry; rest: Float32Array }> = [];
  const registerFlexGeo = (geo: THREE.BufferGeometry) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    flexGeos.push({ geo, rest: new Float32Array(pos.array as Float32Array) });
  };
  registerFlexGeo(silkGeo);

  const spineThickScale = clamp01((config.frame.spine.thicknessMm - 1.0) / 3.5);
  const archThickScale = clamp01((config.frame.upper.thicknessMm - 1.0) / 3.5);
  const effSpineRadius = raiaLayout ? raiaLayout.spineRadius : spec.spineRadius * (0.78 + spineThickScale * 0.46);
  const effArchRadius = raiaLayout ? raiaLayout.archRadius : spec.archRadius * (0.78 + archThickScale * 0.46);

  // Back Stick 1: Straight central axis tip-to-tip on the -Z side (no nose ornaments on variant models)
  const spineBackZNorm = spec.archOverSpine
    ? -(effSpineRadius + 0.0030)
    : -(effSpineRadius + effArchRadius * 2.0 + 0.0030);
  const spineBackZ = spineBackZNorm * scale;
  const tipExt = raiaLayout?.exposedTipExt ?? 0;
  const spineTopY = tipExt > 0 ? yTop + tipExt : yTop - 0.004;
  const spineBotY = tipExt > 0 ? yBot - tipExt : yBot + 0.004;
  const spineCurve = new THREE.LineCurve3(
    new THREE.Vector3(0, spineTopY * scale, spineBackZ),
    new THREE.Vector3(0, spineBotY * scale, spineBackZ),
  );
  const spineGeo = new THREE.TubeGeometry(spineCurve, 18, effSpineRadius * scale, 8, false);
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  spineMesh.name = 'stick_spine_vertical';
  spineMesh.castShadow = castShadow;
  group.add(spineMesh);
  stickMeshes.push(spineMesh);
  disposables.push(spineGeo);

  // Back Stick 2: Smooth per-model transverse bow anchored along the upper lateral edges on -Z (pure X-Y arch on Raia, zero -Z pullback)
  const yCross = raiaLayout
    ? raiaLayout.archCrossY
    : clampVal(
        archCrossYNorm + (config.frame.upper.curvature - 0.022) * 0.22,
        yWaist + 0.04,
        yTop - 0.024,
      );
  const yEnd = raiaLayout
    ? raiaLayout.archEndY
    : clampVal(
        yTop - spec.archEdgeEndFrac * (yTop - yWaist),
        yWaist + 0.008,
        yCross - 0.025,
      );
  const edgeMargin = effArchRadius + 0.0045;
  const xEnd = Math.max(0.02, variantHalfWidthAtY(modelId, yEnd, raiaLayout) - edgeMargin);
  const hwAtCross = Math.max(0.015, variantHalfWidthAtY(modelId, yCross, raiaLayout) - edgeMargin);
  const xB1 = Math.min(
    xEnd * (raiaLayout ? raiaLayout.archCrossHandleFrac : spec.archCrossHandleFrac),
    hwAtCross,
  );
  const effectiveApproachFrac = raiaLayout
    ? raiaLayout.archApproachFrac
    : Math.max(0.16, spec.archEdgeApproachFrac);
  const yB2 = yEnd + (yCross - yEnd) * effectiveApproachFrac;
  const hwAtB2 = Math.max(0.015, variantHalfWidthAtY(modelId, yB2, raiaLayout) - edgeMargin);
  const xB2 = Math.min(xEnd * 0.84, hwAtB2);

  const archPoints: THREE.Vector3[] = [];
  const archSamples = 32;
  for (let i = 0; i <= archSamples; i++) {
    const u = (i / archSamples) * 2 - 1; // -1..1
    const s = Math.abs(u);
    const inv = 1 - s;
    const xHalf =
      3 * inv * inv * s * xB1 +
      3 * inv * s * s * xB2 +
      s * s * s * xEnd;
    const yNorm =
      inv * inv * inv * yCross +
      3 * inv * inv * s * yCross +
      3 * inv * s * s * yB2 +
      s * s * s * yEnd;

    const maxAllowedX = Math.max(0.005, variantHalfWidthAtY(modelId, yNorm, raiaLayout) - edgeMargin);
    const xAbs = Math.min(xHalf, maxAllowedX);
    const xNorm = (u < 0 ? -1 : 1) * xAbs;

    const hwPaper = Math.max(0.01, variantHalfWidthAtY(modelId, yNorm, raiaLayout));
    const sPaper = xNorm / hwPaper;
    const vFrac = clamp01((yNorm - yBot) / Math.max(0.001, yTop - yBot));
    const zPaper = bowDepth > 0 ? -bowDepth * Math.sin(vFrac * Math.PI) * sPaper * sPaper : 0;
    const crossClear = spec.archOverSpine
      ? Math.exp(-Math.pow(xNorm / 0.024, 2)) * (effSpineRadius * 1.9 + 0.001)
      : 0;
    const zStick = zPaper - effArchRadius - 0.0032 - crossClear;
    archPoints.push(new THREE.Vector3(xNorm * scale, yNorm * scale, zStick * scale));
  }
  const archCurve = new THREE.CatmullRomCurve3(archPoints);
  const archGeo = new THREE.TubeGeometry(archCurve, 40, effArchRadius * scale, 8, false);
  const archMesh = new THREE.Mesh(archGeo, archMat);
  archMesh.name = 'stick_arch_bow';
  archMesh.castShadow = castShadow;
  group.add(archMesh);
  stickMeshes.push(archMesh);
  registerFlexGeo(archGeo);
  disposables.push(archGeo);

  if (tipExt > 0) {
    const tipCapGeo = new THREE.CylinderGeometry(effSpineRadius * 1.15 * scale, effSpineRadius * 1.15 * scale, 0.008 * scale, 8);
    disposables.push(tipCapGeo);
    for (const tipY of [spineTopY, spineBotY]) {
      const capMesh = new THREE.Mesh(tipCapGeo, tapeMat);
      capMesh.position.set(0, tipY * scale, spineBackZ);
      group.add(capMesh);
    }
  }

  if (isTwoStickEditableModel(modelId)) {
    const knotGeo = new THREE.SphereGeometry(effSpineRadius * 1.65 * scale, 8, 8);
    disposables.push(knotGeo);
    const knotMesh = new THREE.Mesh(knotGeo, getSharedLashingMat());
    knotMesh.position.set(0, yCross * scale, spineBackZ - effArchRadius * 0.5 * scale);
    group.add(knotMesh);
  }

  if (spec.hasCenterSpliceTape) {
    const spliceRadius = effSpineRadius * 1.18 * scale;
    const spliceGeo = new THREE.CylinderGeometry(spliceRadius, spliceRadius, 0.022 * scale, 10);
    disposables.push(spliceGeo);
    const spliceMesh = new THREE.Mesh(spliceGeo, tapeMat);
    spliceMesh.position.set(0, 0, spineBackZ);
    group.add(spliceMesh);
  }

  const maxHalfW = halfW * scale;
  let lastFlex = 0;
  const setWingFlex = (flexAmount: number) => {
    const clamped = Math.max(0, Math.min(1, flexAmount));
    if (Math.abs(clamped - lastFlex) < 0.002) return;
    lastFlex = clamped;

    for (let g = 0; g < flexGeos.length; g++) {
      const { geo, rest } = flexGeos[g];
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const x0 = rest[i];
        const y0 = rest[i + 1];
        const z0 = rest[i + 2];
        const s = Math.min(1, Math.abs(x0) / maxHalfW);
        const s2 = s * s;
        arr[i] = x0 * (1 - 0.075 * s2 * clamped);
        arr[i + 1] = y0;
        arr[i + 2] = z0 - s2 * clamped * 0.135 * scale;
      }
      posAttr.needsUpdate = true;
      if (geo === silkGeo) {
        geo.computeVertexNormals();
      }
    }
  };

  const updateFlightVisuals = (params: KiteFlightVisualParams) => {
    silkUniforms.uTime.value = params.elapsedTime;
    silkUniforms.uWindStrength.value = Math.max(0, Math.min(1.5, params.windSpeed / 10.0));
    silkUniforms.uAirSpeed.value = params.airSpeed;
    silkUniforms.uTension.value = Math.max(0, Math.min(1, params.tension));
    if (params.nightMix !== undefined) {
      silkUniforms.uNightMix.value = clamp01(params.nightMix);
    }
    if (params.sunDir) {
      silkUniforms.uSunDir.value.set(params.sunDir.x, params.sunDir.y, params.sunDir.z).normalize();
    }
  };

  const updateIdle = (elapsedTime: number, basePos: THREE.Vector3, baseRotY: number) => {
    const hoverY = Math.sin(elapsedTime * 1.45) * 0.14;
    const driftX = Math.sin(elapsedTime * 0.72) * 0.22;
    const driftZ = Math.cos(elapsedTime * 0.95) * 0.09;
    group.position.set(basePos.x + driftX, basePos.y + hoverY, basePos.z + driftZ);

    group.rotation.order = 'YXZ';
    group.rotation.y = baseRotY + Math.sin(elapsedTime * 0.85) * 0.12;
    group.rotation.x = 0.26 + Math.sin(elapsedTime * 1.65) * 0.05;
    group.rotation.z = Math.sin(elapsedTime * 1.15) * 0.09;
    setWingFlex(0);
    updateFlightVisuals({
      elapsedTime,
      windSpeed: 7.5,
      airSpeed: 7.5,
      tension: 0.22,
    });
  };

  const setEmboladaVisual = buildEmboladaTangleOverlay(group, scale, disposables);

  return {
    group,
    scale,
    anchors,
    stickMeshes,
    silkMesh,
    setWingFlex,
    setEmboladaVisual,
    updateFlightVisuals,
    updateIdle,
    dispose: () => {
      disposed = true;
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildBrazilianKite(options: BuildKiteOptions = {}): BrazilianKiteInstance {
  const scale = options.scale ?? 2.2;
  const maxAnisotropy = options.maxAnisotropy ?? 4;
  const castShadow = options.castShadow ?? false;
  const config = options.customization ?? createDefaultCustomization();
  const modelId = getModelId(config);
  if (modelId !== 'tradicional') {
    return buildVariantKite(modelId, options);
  }
  const frameOnly = options.frameOnly ?? false;
  const whiteSilkPreview = options.whiteSilkPreview ?? false;
  const highlightStick = options.highlightStick ?? null;

  const layout = computeFrameLayout(config.frame);
  const group = new THREE.Group();
  group.name = 'brazilian_pipa_3d';
  const anchors = options.customization
    ? createCustomKiteFramePoints(layout, scale)
    : createKiteFramePoints(scale);

  const disposables: Array<{ dispose: () => void }> = [];
  let disposed = false;

  // Textures & cached materials
  let silkTex: THREE.CanvasTexture | null = null;
  let silkTexShared = false;
  if (!frameOnly) {
    if (whiteSilkPreview) {
      const res = createCustomSilkTexture('#f8fafc', [], layout, maxAnisotropy);
      silkTex = res.tex;
      silkTexShared = res.isShared;
    } else if (config.useClassicSilk) {
      silkTex = createClassicSilkTexture(maxAnisotropy);
      silkTexShared = true;
    } else {
      const res = createCustomSilkTexture(
        config.silkBaseColor,
        config.shapes,
        layout,
        maxAnisotropy,
        config.silkPatternId,
        options.onTextureUpdate,
        () => disposed,
      );
      silkTex = res.tex;
      silkTexShared = res.isShared;
    }
  }
  if (silkTex && !silkTexShared) disposables.push(silkTex);

  const makeStickMat = (id: StickId) => {
    const isHighlighted = highlightStick === id;
    const res = getSharedRodMaterial(
      config.frame.rodStyle,
      id,
      0xa88754,
      isHighlighted,
      maxAnisotropy,
    );
    if (!res.isShared) {
      disposables.push(res.mat);
    }
    return res.mat;
  };

  const cordMat = getSharedCordMat();
  const lashingMat = getSharedLashingMat();
  const silkMaps = getSharedSilkSurfaceMaps(maxAnisotropy);
  const silkSedaSpec =
    !frameOnly && !whiteSilkPreview && !config.useClassicSilk && config.silkPatternId
      ? getSedaSpecById(config.silkPatternId)
      : null;
  const isLuminousSilk = Boolean(silkSedaSpec?.isLuminous);

  const silkMat = new THREE.MeshStandardMaterial({
    color: silkTex ? 0xffffff : 0xd4d024,
    map: silkTex,
    normalMap: silkMaps?.normalMap ?? null,
    normalScale: new THREE.Vector2(isLuminousSilk ? 0.38 : 0.56, isLuminousSilk ? 0.38 : 0.56),
    roughnessMap: silkMaps?.roughnessMap ?? null,
    roughness: isLuminousSilk ? 0.28 : 0.66,
    metalness: isLuminousSilk ? 0.22 : 0.015,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1.0,
  });
  const silkUniforms = applySilkWindAndTranslucencyShader(silkMat, scale, true, 'tradicional', {
    strength: isLuminousSilk ? (silkSedaSpec?.glowIntensity ?? 0.9) : 0,
    colorHex: silkSedaSpec?.glowColor || silkSedaSpec?.accentColor,
  });
  disposables.push(silkMat);

  // === 1. EXACTLY 3 BAMBOO STICKS (Armação) ===
  const stickMeshes: THREE.Mesh[] = [];
  const hasBlueMiniKite =
    !frameOnly &&
    supportsNoseOrnament(modelId) &&
    normalizeNoseOrnament(config.noseOrnament, modelId).modelId === 'pipinha_diamante';

  // Stick 1: Central Vertical Spine (exact original structure; no mast extension)
  const spineCurve =
    Math.abs(layout.spineCurvature) < 1e-5
      ? new THREE.LineCurve3(anchors.topTip, anchors.bottomTip)
      : new THREE.QuadraticBezierCurve3(
          anchors.topTip,
          anchors.spineMid,
          anchors.bottomTip,
        );
  const spineGeo = new THREE.TubeGeometry(
    spineCurve,
    16,
    layout.spineRadius * scale,
    10,
    false,
  );
  const spineMesh = new THREE.Mesh(spineGeo, makeStickMat('spine'));
  spineMesh.name = 'stick_spine_vertical';
  spineMesh.castShadow = castShadow;
  group.add(spineMesh);
  stickMeshes.push(spineMesh);
  disposables.push(spineGeo);

  // Stick 2: Upper Horizontal Stick (parabolic Bezier: downward arch -Y in kite plane + optional bow -Z)
  const upperCtrl = anchors.upperCenter.clone();
  upperCtrl.y = (layout.yUpper + layout.upperArchDown) * scale;
  upperCtrl.z = layout.upperBow * scale + layout.spineCurvature * scale * 0.35;
  const upperCurve = new THREE.QuadraticBezierCurve3(
    anchors.upperLeft,
    upperCtrl,
    anchors.upperRight,
  );
  const upperStickGeo = new THREE.TubeGeometry(upperCurve, 20, layout.upperRadius * scale, 8, false);
  const upperStickMesh = new THREE.Mesh(upperStickGeo, makeStickMat('upper'));
  upperStickMesh.name = 'stick_upper_horizontal';
  upperStickMesh.castShadow = castShadow;
  group.add(upperStickMesh);
  stickMeshes.push(upperStickMesh);
  disposables.push(upperStickGeo);

  // Stick 3: Lower Horizontal Stick (parabolic Bezier: downward arch -Y in kite plane + optional bow -Z)
  const lowerCtrl = anchors.lowerCenter.clone();
  lowerCtrl.y = (layout.yLower + layout.lowerArchDown) * scale;
  lowerCtrl.z = layout.lowerBow * scale + layout.spineCurvature * scale * 0.55;
  const lowerCurve = new THREE.QuadraticBezierCurve3(
    anchors.lowerLeft,
    lowerCtrl,
    anchors.lowerRight,
  );
  const lowerStickGeo = new THREE.TubeGeometry(lowerCurve, 20, layout.lowerRadius * scale, 8, false);
  const lowerStickMesh = new THREE.Mesh(lowerStickGeo, makeStickMat('lower'));
  lowerStickMesh.name = 'stick_lower_horizontal';
  lowerStickMesh.castShadow = castShadow;
  group.add(lowerStickMesh);
  stickMeshes.push(lowerStickMesh);
  disposables.push(lowerStickGeo);

  // === 2. PERIMETER FRAME CORD (Linha de Armação) ===
  const flexGeos: Array<{ geo: THREE.BufferGeometry; rest: Float32Array }> = [];
  const registerFlexGeo = (geo: THREE.BufferGeometry) => {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    flexGeos.push({ geo, rest: new Float32Array(pos.array as Float32Array) });
  };
  registerFlexGeo(upperStickGeo);
  registerFlexGeo(lowerStickGeo);

  const perimeterLoop: Array<[THREE.Vector3, THREE.Vector3]> = [
    [anchors.topTip, anchors.upperRight],
    [anchors.upperRight, anchors.lowerRight],
    [anchors.lowerRight, anchors.bottomTip],
    [anchors.bottomTip, anchors.lowerLeft],
    [anchors.lowerLeft, anchors.upperLeft],
    [anchors.upperLeft, anchors.topTip],
  ];
  const cordRadiusScale = options.perimeterCordRadiusScale ?? 1.0;
  const lashingScale = Math.min(1, 0.25 + 0.75 * cordRadiusScale);

  for (const [pA, pB] of perimeterLoop) {
    const segCurve = new THREE.LineCurve3(pA, pB);
    const cordGeo = new THREE.TubeGeometry(segCurve, 10, 0.00095 * cordRadiusScale * scale, 6, false);
    const cordMesh = new THREE.Mesh(cordGeo, cordMat);
    group.add(cordMesh);
    registerFlexGeo(cordGeo);
    disposables.push(cordGeo);
  }

  // === 3. LASHING KNOTS AT STICK CROSSINGS & TIPS ===
  const knotGeo = new THREE.SphereGeometry(0.0030 * lashingScale * scale, 8, 6);
  const tipCapGeo = new THREE.CylinderGeometry(
    0.0026 * lashingScale * scale,
    0.0026 * lashingScale * scale,
    0.006 * lashingScale * scale,
    8,
  );
  disposables.push(knotGeo, tipCapGeo);

  [anchors.upperCenter, anchors.lowerCenter].forEach((pos) => {
    const knot = new THREE.Mesh(knotGeo, lashingMat);
    knot.position.copy(pos);
    knot.position.z -= 0.002 * scale;
    group.add(knot);
  });

  [anchors.topTip, anchors.bottomTip].forEach((pos) => {
    const cap = new THREE.Mesh(tipCapGeo, lashingMat);
    cap.position.copy(pos);
    group.add(cap);
  });

  // === 4. SILK COVERAGE (Seda, strictly from yUpper down to yBot) ===
  const silkGeo = options.customization
    ? buildCustomSilkGeometry(layout, scale)
    : buildSilkGeometry(scale);
  const silkMesh = new THREE.Mesh(silkGeo, silkMat);
  silkMesh.name = 'kite_silk_surface';
  silkMesh.visible = !frameOnly;
  silkMesh.castShadow = castShadow;
  silkMesh.receiveShadow = true;
  group.add(silkMesh);
  registerFlexGeo(silkGeo);
  disposables.push(silkGeo);

  if (hasBlueMiniKite) {
    const ornGroup = buildNoseOrnamentGroup(
      config.noseOrnament,
      anchors.topTip,
      layout.spineRadius,
      scale,
      disposables,
      silkMaps,
      castShadow,
    );
    if (ornGroup) group.add(ornGroup);
  }

  const maxHalfW = Math.max(layout.upperWidth / 2, layout.lowerWidth / 2, 0.1) * scale;
  let lastFlex = 0;
  const setWingFlex = (flexAmount: number) => {
    const clamped = Math.max(0, Math.min(1, flexAmount));
    if (Math.abs(clamped - lastFlex) < 0.002) return;
    lastFlex = clamped;

    for (let g = 0; g < flexGeos.length; g++) {
      const { geo, rest } = flexGeos[g];
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const x0 = rest[i];
        const y0 = rest[i + 1];
        const z0 = rest[i + 2];
        const s = Math.min(1, Math.abs(x0) / maxHalfW);
        const s2 = s * s;
        arr[i] = x0 * (1 - 0.075 * s2 * clamped);
        arr[i + 1] = y0;
        arr[i + 2] = z0 - s2 * clamped * 0.135 * scale;
      }
      posAttr.needsUpdate = true;
      if (geo === silkGeo) {
        geo.computeVertexNormals();
      }
    }
  };

  const updateFlightVisuals = (params: KiteFlightVisualParams) => {
    silkUniforms.uTime.value = params.elapsedTime;
    silkUniforms.uWindStrength.value = Math.max(0, Math.min(1.5, params.windSpeed / 10.0));
    silkUniforms.uAirSpeed.value = params.airSpeed;
    silkUniforms.uTension.value = Math.max(0, Math.min(1, params.tension));
    if (params.nightMix !== undefined) {
      silkUniforms.uNightMix.value = clamp01(params.nightMix);
    }
    if (params.sunDir) {
      silkUniforms.uSunDir.value.set(params.sunDir.x, params.sunDir.y, params.sunDir.z).normalize();
    }
  };

  const updateIdle = (elapsedTime: number, basePos: THREE.Vector3, baseRotY: number) => {
    const hoverY = Math.sin(elapsedTime * 1.45) * 0.14;
    const driftX = Math.sin(elapsedTime * 0.72) * 0.22;
    const driftZ = Math.cos(elapsedTime * 0.95) * 0.09;
    group.position.set(basePos.x + driftX, basePos.y + hoverY, basePos.z + driftZ);

    group.rotation.order = 'YXZ';
    group.rotation.y = baseRotY + Math.sin(elapsedTime * 0.85) * 0.12;
    group.rotation.x = 0.26 + Math.sin(elapsedTime * 1.65) * 0.05;
    group.rotation.z = Math.sin(elapsedTime * 1.15) * 0.09;
    setWingFlex(0);
    updateFlightVisuals({
      elapsedTime,
      windSpeed: 7.5,
      airSpeed: 7.5,
      tension: 0.22,
    });
  };

  const setEmboladaVisual = buildEmboladaTangleOverlay(group, scale, disposables);

  return {
    group,
    scale,
    anchors,
    stickMeshes,
    silkMesh,
    setWingFlex,
    setEmboladaVisual,
    updateFlightVisuals,
    updateIdle,
    dispose: () => {
      disposed = true;
      disposables.forEach((d) => d.dispose());
    },
  };
}
