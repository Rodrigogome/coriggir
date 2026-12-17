import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkNormal: THREE.CanvasTexture;
  sidewalkRoughness: THREE.CanvasTexture;
  dirtRoadMap: THREE.CanvasTexture;
  dirtRoadBump: THREE.CanvasTexture;
  dirtRoadNormal: THREE.CanvasTexture;
  dirtRoadRoughness: THREE.CanvasTexture;
  dirtPitchMap: THREE.CanvasTexture;
  dirtPitchNormal: THREE.CanvasTexture;
  grassHillMap: THREE.CanvasTexture;
  grassHillNormal: THREE.CanvasTexture;
  grassHillRoughness: THREE.CanvasTexture;
  caneGroundMap: THREE.CanvasTexture;
  caneGroundNormal: THREE.CanvasTexture;
  caneGroundRoughness: THREE.CanvasTexture;
  terrainDetailMap: THREE.CanvasTexture;
  terrainBumpMap: THREE.CanvasTexture;
  rockMap: THREE.CanvasTexture;
  rockNormal: THREE.CanvasTexture;
  rockRoughness: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  brickNormal: THREE.CanvasTexture;
  brickRoughness: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  plasterNormal: THREE.CanvasTexture;
  plasterRoughness: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  clayTileMap: THREE.CanvasTexture;
  clayTileBump: THREE.CanvasTexture;
  clayTileNormal: THREE.CanvasTexture;
  clayTileRoughness: THREE.CanvasTexture;
  brasilitMap: THREE.CanvasTexture;
  brasilitNormal: THREE.CanvasTexture;
  brasilitRoughness: THREE.CanvasTexture;
  corrugatedBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
  foliageBump: THREE.CanvasTexture;
  foliageNormal: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  palmFrondNormal: THREE.CanvasTexture;
  windowMap: THREE.CanvasTexture;
  windowRoughness: THREE.CanvasTexture;
  metalDoorMap: THREE.CanvasTexture;
  metalDoorNormal: THREE.CanvasTexture;
  metalDoorRoughness: THREE.CanvasTexture;
  shopSignMap: THREE.CanvasTexture;
  favelaShopSignMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  return [c, ctx];
}

function makeSeededRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTexture(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  clamp = false,
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function hashGrid(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hashGrid(ix, iy, period, seed);
  const b = hashGrid(ix + 1, iy, period, seed);
  const c = hashGrid(ix, iy + 1, period, seed);
  const d = hashGrid(ix + 1, iy + 1, period, seed);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

function tileableFbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileableValueNoise(u, v, p, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

/**
 * Helper to stamp seamless wrapped shapes across all 3x3 periodic offsets when near edges.
 */
function fillWrapped(
  size: number,
  x: number,
  y: number,
  margin: number,
  draw: (ox: number, oy: number) => void,
): void {
  draw(x, y);
  const nearL = x < margin;
  const nearR = x > size - margin;
  const nearT = y < margin;
  const nearB = y > size - margin;
  if (nearL) draw(x + size, y);
  if (nearR) draw(x - size, y);
  if (nearT) draw(x, y + size);
  if (nearB) draw(x, y - size);
  if (nearL && nearT) draw(x + size, y + size);
  if (nearR && nearT) draw(x - size, y + size);
  if (nearL && nearB) draw(x + size, y - size);
  if (nearR && nearB) draw(x - size, y - size);
}

/**
 * Converts a grayscale height canvas into a tangent-space normal map via 3x3 Sobel filter.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clamp = false,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const out = outImg.data;

  const sample = (x: number, y: number): number => {
    const sx = clamp ? Math.max(0, Math.min(w - 1, x)) : ((x % w) + w) % w;
    const sy = clamp ? Math.max(0, Math.min(h - 1, y)) : ((y % h) + h) % h;
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const inv = 1.0 / Math.hypot(nx, ny, nz);

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return configureTexture(
    new THREE.CanvasTexture(outCanvas),
    maxAnisotropy,
    false,
    repeatX,
    repeatY,
    clamp,
  );
}

/**
 * Applies fast pixel-buffer micro-grain directly via ImageData.
 */
function applyFastGrain(
  canvas: HTMLCanvasElement,
  amplitude: number,
  blockSize: number,
  seed: number,
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let s = (seed | 0) || 1337;
  const half = amplitude * 0.5;
  for (let y = 0; y < h; y += blockSize) {
    for (let x = 0; x < w; x += blockSize) {
      s = (s * 1664525 + 1013904223) | 0;
      const delta = Math.round(((s >>> 16) / 65535) * amplitude - half);
      for (let by = 0; by < blockSize && y + by < h; by++) {
        const rowOff = ((y + by) * w + x) * 4;
        for (let bx = 0; bx < blockSize && x + bx < w; bx++) {
          const i = rowOff + bx * 4;
          d[i] = Math.max(0, Math.min(255, d[i] + delta));
          d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + delta));
          d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + delta));
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const rand = makeSeededRng(90210);

  // 1. Weathered Brazilian Asphalt Albedo + Height/Normal + Roughness (512x512)
  const [aspC, aspCtx] = makeCanvas(512, 512);
  const [aspBC, aspBCtx] = makeCanvas(512, 512);
  const [aspRC, aspRCtx] = makeCanvas(512, 512);
  {
    const aspImg = aspCtx.createImageData(512, 512);
    const aspBImg = aspBCtx.createImageData(512, 512);
    const aspRImg = aspRCtx.createImageData(512, 512);
    const ad = aspImg.data;
    const bd = aspBImg.data;
    const rd = aspRImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const macro = tileableFbm(u, v, 4, 3, 111);
        const micro = tileableValueNoise(u, v, 96, 113);
        const pebble = tileableValueNoise(u, v, 192, 117);
        const edgeWear = Math.exp(-Math.pow(Math.min(u, 1 - u) * 14, 2));
        const trackL = Math.exp(-Math.pow((u - 0.23) * 11, 2));
        const trackR = Math.exp(-Math.pow((u - 0.77) * 11, 2));
        const track = Math.max(trackL, trackR);

        const lum = 54 + macro * 18 + (micro - 0.5) * 16 + (pebble > 0.74 ? 10 : 0) - track * 10;
        const dustMix = edgeWear * 0.28;
        const idx = (y * 512 + x) * 4;
        ad[idx] = Math.round(THREE.MathUtils.lerp(lum, 126, dustMix));
        ad[idx + 1] = Math.round(THREE.MathUtils.lerp(lum + 2, 116, dustMix));
        ad[idx + 2] = Math.round(THREE.MathUtils.lerp(lum + 5, 102, dustMix));
        ad[idx + 3] = 255;

        const hVal = Math.round(122 + (micro - 0.5) * 42 + (pebble > 0.72 ? 28 : -8));
        bd[idx] = bd[idx + 1] = bd[idx + 2] = Math.max(0, Math.min(255, hVal));
        bd[idx + 3] = 255;

        const rVal = Math.round(224 - track * 34 + (micro - 0.5) * 20);
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(150, Math.min(248, rVal));
        rd[idx + 3] = 255;
      }
    }
    aspCtx.putImageData(aspImg, 0, 0);
    aspBCtx.putImageData(aspBImg, 0, 0);
    aspRCtx.putImageData(aspRImg, 0, 0);
  }
  // Subtle repaired asphalt patches & hairline tar cracks
  for (let p = 0; p < 16; p++) {
    const shade = 44 + Math.floor(rand() * 18);
    aspCtx.fillStyle = `rgba(${shade},${shade + 2},${shade + 4},0.16)`;
    const px = rand() * 512;
    const py = rand() * 512;
    const rx = 18 + rand() * 36;
    const ry = 14 + rand() * 28;
    const rot = rand() * Math.PI;
    fillWrapped(512, px, py, 48, (ox, oy) => {
      aspCtx.beginPath();
      aspCtx.ellipse(ox, oy, rx, ry, rot, 0, Math.PI * 2);
      aspCtx.fill();
    });
  }
  for (let c = 0; c < 6; c++) {
    let cx = rand() * 512;
    let cy = rand() * 512;
    const pts: Array<[number, number]> = [[cx, cy]];
    for (let s = 0; s < 6; s++) {
      cx += (rand() - 0.5) * 38;
      cy += 18 + rand() * 28;
      pts.push([cx, cy]);
    }
    const strokePts = (ctx: CanvasRenderingContext2D, strokeStyle: string, lw: number) => {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.stroke();
    };
    strokePts(aspCtx, 'rgba(20, 22, 26, 0.45)', 2.1);
    strokePts(aspBCtx, '#343434', 2.2);
    strokePts(aspRCtx, '#8a8a8a', 2.6);
  }
  const asphaltMap = configureTexture(new THREE.CanvasTexture(aspC), maxAnisotropy, true, 1, 1);
  const asphaltBump = configureTexture(new THREE.CanvasTexture(aspBC), maxAnisotropy, false, 1, 1);
  const asphaltNormal = heightCanvasToNormalTexture(aspBC, 1.55, maxAnisotropy, 1, 1);
  const asphaltRoughness = configureTexture(new THREE.CanvasTexture(aspRC), maxAnisotropy, false, 1, 1);

  // 2. Brazilian Sidewalk Concrete Slabs + Joint Normal + Roughness (512x512)
  const [swC, swCtx] = makeCanvas(512, 512);
  const [swBC, swBCtx] = makeCanvas(512, 512);
  const [swRC, swRCtx] = makeCanvas(512, 512);
  {
    const swImg = swCtx.createImageData(512, 512);
    const swBImg = swBCtx.createImageData(512, 512);
    const swRImg = swRCtx.createImageData(512, 512);
    const d = swImg.data;
    const bd = swBImg.data;
    const rd = swRImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const n = tileableFbm(u, v, 5, 3, 211);
        const broom = tileableValueNoise(u * 0.25, v, 64, 213);
        const fine = tileableValueNoise(u, v, 128, 217);
        const idx = (y * 512 + x) * 4;
        const base = 166 + (n - 0.5) * 28 + (broom - 0.5) * 10 + (fine - 0.5) * 12;
        d[idx] = Math.round(base + 4);
        d[idx + 1] = Math.round(base);
        d[idx + 2] = Math.round(base - 10);
        d[idx + 3] = 255;

        const hVal = Math.round(142 + (broom - 0.5) * 26 + (fine - 0.5) * 22);
        bd[idx] = bd[idx + 1] = bd[idx + 2] = Math.max(0, Math.min(255, hVal));
        bd[idx + 3] = 255;

        const rVal = Math.round(224 + (n - 0.5) * 22);
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(185, Math.min(248, rVal));
        rd[idx + 3] = 255;
      }
    }
    swCtx.putImageData(swImg, 0, 0);
    swBCtx.putImageData(swBImg, 0, 0);
    swRCtx.putImageData(swRImg, 0, 0);
  }
  swCtx.strokeStyle = 'rgba(62, 56, 48, 0.54)';
  swCtx.lineWidth = 4;
  swBCtx.strokeStyle = '#383838';
  swBCtx.lineWidth = 5;
  for (let p = 0; p <= 512; p += 128) {
    for (const targetCtx of [swCtx, swBCtx]) {
      targetCtx.beginPath();
      targetCtx.moveTo(p, 0);
      targetCtx.lineTo(p, 512);
      targetCtx.stroke();
      targetCtx.beginPath();
      targetCtx.moveTo(0, p);
      targetCtx.lineTo(512, p);
      targetCtx.stroke();
    }
  }
  const sidewalkMap = configureTexture(new THREE.CanvasTexture(swC), maxAnisotropy, true, 1, 1);
  const sidewalkNormal = heightCanvasToNormalTexture(swBC, 1.85, maxAnisotropy, 1, 1);
  const sidewalkRoughness = configureTexture(new THREE.CanvasTexture(swRC), maxAnisotropy, false, 1, 1);

  // 2b. Brazilian Estrada de Terra (512x512 packed red-ochre terra roxa + gravel pebbles + ruts)
  const [drC, drCtx] = makeCanvas(512, 512);
  const [drBC, drBCtx] = makeCanvas(512, 512);
  const [drRC, drRCtx] = makeCanvas(512, 512);
  {
    const drImg = drCtx.createImageData(512, 512);
    const drBImg = drBCtx.createImageData(512, 512);
    const drRImg = drRCtx.createImageData(512, 512);
    const d = drImg.data;
    const bd = drBImg.data;
    const rd = drRImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const soilFbm = tileableFbm(u, v, 6, 4, 305);
        const grit = tileableValueNoise(u, v, 112, 309);
        const pebbles = tileableValueNoise(u, v, 72, 313);
        const rutL = Math.exp(-Math.pow((u - 0.27) * 10, 2));
        const rutR = Math.exp(-Math.pow((u - 0.73) * 10, 2));
        const rut = Math.max(rutL, rutR);
        const centerCrown = Math.exp(-Math.pow((u - 0.5) * 6, 2)) * (0.5 + 0.5 * pebbles);
        const grassVerge = Math.max(0, 1 - Math.min(u, 1 - u) * 12);

        const idx = (y * 512 + x) * 4;
        let r = 136 + (soilFbm - 0.5) * 34 + (grit - 0.5) * 20 + centerCrown * 22 - rut * 22;
        let g = 82 + (soilFbm - 0.5) * 24 + (grit - 0.5) * 14 + centerCrown * 16 - rut * 16;
        let b = 52 + (soilFbm - 0.5) * 18 + (grit - 0.5) * 10 + centerCrown * 12 - rut * 10;
        if (pebbles > 0.76) {
          r += 24;
          g += 20;
          b += 16;
        }
        r = THREE.MathUtils.lerp(r, 82, grassVerge * 0.52);
        g = THREE.MathUtils.lerp(g, 98, grassVerge * 0.52);
        b = THREE.MathUtils.lerp(b, 48, grassVerge * 0.52);

        d[idx] = Math.max(0, Math.min(255, Math.round(r)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        d[idx + 3] = 255;

        const hVal = 134 + (soilFbm - 0.5) * 38 + (grit - 0.5) * 30 + (pebbles > 0.74 ? 32 : 0) - rut * 32;
        bd[idx] = bd[idx + 1] = bd[idx + 2] = Math.max(0, Math.min(255, Math.round(hVal)));
        bd[idx + 3] = 255;

        const rVal = 236 - rut * 28 + (grit - 0.5) * 14;
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(185, Math.min(250, Math.round(rVal)));
        rd[idx + 3] = 255;
      }
    }
    drCtx.putImageData(drImg, 0, 0);
    drBCtx.putImageData(drBImg, 0, 0);
    drRCtx.putImageData(drRImg, 0, 0);
  }
  const dirtRoadMap = configureTexture(new THREE.CanvasTexture(drC), maxAnisotropy, true, 1, 1);
  const dirtRoadBump = configureTexture(new THREE.CanvasTexture(drBC), maxAnisotropy, false, 1, 1);
  const dirtRoadNormal = heightCanvasToNormalTexture(drBC, 1.9, maxAnisotropy, 1, 1);
  const dirtRoadRoughness = configureTexture(new THREE.CanvasTexture(drRC), maxAnisotropy, false, 1, 1);

  // 3. Campinho de Terra (512x512) + Normal
  const [dpC, dpCtx] = makeCanvas(512, 512);
  const [dpBC, dpBCtx] = makeCanvas(512, 512);
  dpCtx.fillStyle = '#925236';
  dpCtx.fillRect(0, 0, 512, 512);
  dpBCtx.fillStyle = '#808080';
  dpBCtx.fillRect(0, 0, 512, 512);
  applyFastGrain(dpC, 24, 3, 401);
  applyFastGrain(dpBC, 34, 3, 402);
  const grad = dpCtx.createRadialGradient(256, 256, 20, 256, 256, 210);
  grad.addColorStop(0, 'rgba(176, 114, 78, 0.34)');
  grad.addColorStop(1, 'rgba(120, 62, 36, 0)');
  dpCtx.fillStyle = grad;
  dpCtx.fillRect(0, 0, 512, 512);
  dpCtx.strokeStyle = 'rgba(235, 232, 220, 0.72)';
  dpCtx.lineWidth = 6;
  dpCtx.strokeRect(18, 22, 476, 468);
  dpCtx.beginPath();
  dpCtx.moveTo(256, 22);
  dpCtx.lineTo(256, 490);
  dpCtx.stroke();
  dpCtx.beginPath();
  dpCtx.arc(256, 256, 66, 0, Math.PI * 2);
  dpCtx.stroke();
  dpCtx.strokeRect(18, 136, 76, 240);
  dpCtx.strokeRect(418, 136, 76, 240);
  const dirtPitchMap = configureTexture(new THREE.CanvasTexture(dpC), maxAnisotropy, true, 1, 1, true);
  const dirtPitchNormal = heightCanvasToNormalTexture(dpBC, 1.4, maxAnisotropy, 1, 1, true);

  // 4. Crisp Seamless Tropical Meadow / Pasture / Arena Grass Map + Normal + Roughness (512x512)
  const [grC, grCtx] = makeCanvas(512, 512);
  const [grBC, grBCtx] = makeCanvas(512, 512);
  const [grRC, grRCtx] = makeCanvas(512, 512);
  {
    const grImg = grCtx.createImageData(512, 512);
    const grBImg = grBCtx.createImageData(512, 512);
    const grRImg = grRCtx.createImageData(512, 512);
    const gd = grImg.data;
    const gbd = grBImg.data;
    const grd = grRImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const soilPatch = tileableFbm(u, v, 5, 3, 503);
        const tuft = tileableFbm(u, v, 24, 3, 509);
        const fine = tileableValueNoise(u, v, 144, 521);
        const idx = (y * 512 + x) * 4;
        const dryMix = THREE.MathUtils.clamp((soilPatch - 0.56) * 2.1, 0, 0.55);
        const r = THREE.MathUtils.lerp(144 + tuft * 34 + (fine - 0.5) * 18, 178, dryMix);
        const g = THREE.MathUtils.lerp(174 + tuft * 44 + (fine - 0.5) * 22, 162, dryMix * 0.72);
        const b = THREE.MathUtils.lerp(116 + tuft * 22 + (fine - 0.5) * 14, 108, dryMix);
        gd[idx] = Math.max(0, Math.min(255, Math.round(r)));
        gd[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        gd[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        gd[idx + 3] = 255;

        const hVal = Math.round(112 + tuft * 72 + (fine - 0.5) * 44);
        gbd[idx] = gbd[idx + 1] = gbd[idx + 2] = Math.max(0, Math.min(255, hVal));
        gbd[idx + 3] = 255;

        const rVal = Math.round(224 + (1 - tuft) * 22);
        grd[idx] = grd[idx + 1] = grd[idx + 2] = Math.max(196, Math.min(248, rVal));
        grd[idx + 3] = 255;
      }
    }
    grCtx.putImageData(grImg, 0, 0);
    grBCtx.putImageData(grBImg, 0, 0);
    grRCtx.putImageData(grRImg, 0, 0);
  }
  // Crisp overlapping wrapped grass blades (neutral sunlit luminance so terrain vertexColors tint naturally!)
  for (let i = 0; i < 2400; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    const ang = -Math.PI * 0.5 + (rand() - 0.5) * 1.45;
    const len = 5 + rand() * 9;
    const tipX = Math.cos(ang) * len;
    const tipY = Math.sin(ang) * len;
    const lum = 165 + Math.floor(rand() * 75);
    const isDry = rand() > 0.84;
    const col = isDry
      ? `rgba(${Math.min(255, lum + 18)},${lum},${Math.floor(lum * 0.68)},0.48)`
      : `rgba(${Math.floor(lum * 0.84)},${Math.min(255, lum + 14)},${Math.floor(lum * 0.68)},0.52)`;
    const hLum = 135 + Math.floor(rand() * 95);
    fillWrapped(512, gx, gy, 16, (ox, oy) => {
      grCtx.strokeStyle = col;
      grCtx.lineWidth = 1.2 + rand() * 0.8;
      grCtx.beginPath();
      grCtx.moveTo(ox, oy);
      grCtx.lineTo(ox + tipX, oy + tipY);
      grCtx.stroke();

      grBCtx.strokeStyle = `rgb(${hLum},${hLum},${hLum})`;
      grBCtx.lineWidth = 1.4;
      grBCtx.beginPath();
      grBCtx.moveTo(ox, oy);
      grBCtx.lineTo(ox + tipX, oy + tipY);
      grBCtx.stroke();
    });
  }
  const grassHillMap = configureTexture(new THREE.CanvasTexture(grC), maxAnisotropy, true, 1, 1);
  const grassHillNormal = heightCanvasToNormalTexture(grBC, 2.05, maxAnisotropy, 1, 1);
  const grassHillRoughness = configureTexture(new THREE.CanvasTexture(grRC), maxAnisotropy, false, 1, 1);

  // 4a. Canavial Ground Floor Map + Normal + Roughness (512x512: dark tropical soil + coarse grass tufts + dry sugarcane straw mulch "palhada")
  const [cgC, cgCtx] = makeCanvas(512, 512);
  const [cgBC, cgBCtx] = makeCanvas(512, 512);
  const [cgRC, cgRCtx] = makeCanvas(512, 512);
  {
    const cgImg = cgCtx.createImageData(512, 512);
    const cgBImg = cgBCtx.createImageData(512, 512);
    const cgRImg = cgRCtx.createImageData(512, 512);
    const d = cgImg.data;
    const bd = cgBImg.data;
    const rd = cgRImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const soilFbm = tileableFbm(u, v, 6, 4, 541);
        const tuftNoise = tileableFbm(u, v, 20, 3, 547);
        const micro = tileableValueNoise(u, v, 140, 557);
        const idx = (y * 512 + x) * 4;
        // Neutralized organic soil + moss-green grass base that multiplies cleanly with terrain vertexColors
        const tuftMix = THREE.MathUtils.clamp((tuftNoise - 0.42) * 2.2, 0, 1);
        const r = THREE.MathUtils.lerp(132 + (soilFbm - 0.5) * 32, 146, tuftMix) + (micro - 0.5) * 18;
        const g = THREE.MathUtils.lerp(118 + (soilFbm - 0.5) * 28, 184, tuftMix) + (micro - 0.5) * 22;
        const b = THREE.MathUtils.lerp(96 + (soilFbm - 0.5) * 20, 112, tuftMix) + (micro - 0.5) * 14;
        d[idx] = Math.max(0, Math.min(255, Math.round(r)));
        d[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
        d[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
        d[idx + 3] = 255;

        const hVal = Math.round(108 + tuftMix * 68 + (micro - 0.5) * 42);
        bd[idx] = bd[idx + 1] = bd[idx + 2] = Math.max(0, Math.min(255, hVal));
        bd[idx + 3] = 255;

        const rVal = Math.round(234 - tuftMix * 16 + (micro - 0.5) * 12);
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(198, Math.min(250, rVal));
        rd[idx + 3] = 255;
      }
    }
    cgCtx.putImageData(cgImg, 0, 0);
    cgBCtx.putImageData(cgBImg, 0, 0);
    cgRCtx.putImageData(cgRImg, 0, 0);
  }
  // Wild coarse grass clumps + fallen golden-tan sugarcane straw ("palhada")
  for (let i = 0; i < 1650; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    const isStraw = i % 3 === 0;
    const ang = isStraw ? rand() * Math.PI * 2 : -Math.PI * 0.5 + (rand() - 0.5) * 1.9;
    const len = isStraw ? 8 + rand() * 14 : 6 + rand() * 10;
    const tipX = Math.cos(ang) * len;
    const tipY = Math.sin(ang) * len;
    const col = isStraw
      ? `rgba(${196 + Math.floor(rand() * 34)},${172 + Math.floor(rand() * 28)},${114 + Math.floor(rand() * 24)},0.62)`
      : `rgba(${128 + Math.floor(rand() * 44)},${176 + Math.floor(rand() * 48)},${96 + Math.floor(rand() * 32)},0.56)`;
    const hVal = isStraw ? 186 + Math.floor(rand() * 46) : 148 + Math.floor(rand() * 68);
    fillWrapped(512, gx, gy, 18, (ox, oy) => {
      cgCtx.strokeStyle = col;
      cgCtx.lineWidth = isStraw ? 1.8 : 1.3;
      cgCtx.beginPath();
      cgCtx.moveTo(ox, oy);
      cgCtx.lineTo(ox + tipX, oy + tipY);
      cgCtx.stroke();

      cgBCtx.strokeStyle = `rgb(${hVal},${hVal},${hVal})`;
      cgBCtx.lineWidth = isStraw ? 2.0 : 1.4;
      cgBCtx.beginPath();
      cgBCtx.moveTo(ox, oy);
      cgBCtx.lineTo(ox + tipX, oy + tipY);
      cgBCtx.stroke();
    });
  }
  const caneGroundMap = configureTexture(new THREE.CanvasTexture(cgC), maxAnisotropy, true, 1, 1);
  const caneGroundNormal = heightCanvasToNormalTexture(cgBC, 2.25, maxAnisotropy, 1, 1);
  const caneGroundRoughness = configureTexture(new THREE.CanvasTexture(cgRC), maxAnisotropy, false, 1, 1);

  // 4b. Multi-Biome Terrain Detail + Bump (512x512 seamless organic micro-contrast fallback)
  const [tdC, tdCtx] = makeCanvas(512, 512);
  const [tbC, tbCtx] = makeCanvas(512, 512);
  {
    const tdImg = tdCtx.createImageData(512, 512);
    const tbImg = tbCtx.createImageData(512, 512);
    const tdd = tdImg.data;
    const tbd = tbImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const f = tileableFbm(u, v, 8, 4, 607);
        const micro = tileableValueNoise(u, v, 128, 613);
        const idx = (y * 512 + x) * 4;
        const val = Math.round(202 + (f - 0.5) * 42 + (micro - 0.5) * 24);
        tdd[idx] = tdd[idx + 1] = tdd[idx + 2] = Math.max(150, Math.min(255, val));
        tdd[idx + 3] = 255;

        const bVal = Math.round(128 + (f - 0.5) * 70 + (micro - 0.5) * 52);
        tbd[idx] = tbd[idx + 1] = tbd[idx + 2] = Math.max(0, Math.min(255, bVal));
        tbd[idx + 3] = 255;
      }
    }
    tdCtx.putImageData(tdImg, 0, 0);
    tbCtx.putImageData(tbImg, 0, 0);
  }
  const terrainDetailMap = configureTexture(new THREE.CanvasTexture(tdC), maxAnisotropy, true, 64, 64);
  const terrainBumpMap = configureTexture(new THREE.CanvasTexture(tbC), maxAnisotropy, false, 64, 64);

  // 4c. Granite / Rio Gneiss Rock Map + Normal + Roughness (512x512)
  const [rkC, rkCtx] = makeCanvas(512, 512);
  const [rkBC, rkBCtx] = makeCanvas(512, 512);
  const [rkRC, rkRCtx] = makeCanvas(512, 512);
  {
    const rkImg = rkCtx.createImageData(512, 512);
    const rkBImg = rkBCtx.createImageData(512, 512);
    const rkRImg = rkRCtx.createImageData(512, 512);
    const rd = rkImg.data;
    const rbd = rkBImg.data;
    const rrd = rkRImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const strata = tileableFbm(u * 0.4, v * 1.4, 6, 4, 701);
        const streak = tileableFbm(u * 2.2, v * 0.35, 8, 3, 709);
        const crystal = tileableValueNoise(u, v, 128, 719);
        const idx = (y * 512 + x) * 4;
        const streakDark = THREE.MathUtils.clamp((streak - 0.54) * 2.2, 0, 0.48);
        const lum = (128 + (strata - 0.5) * 58 + (crystal - 0.5) * 16) * (1 - streakDark);
        rd[idx] = Math.round(lum + 5);
        rd[idx + 1] = Math.round(lum);
        rd[idx + 2] = Math.round(lum - 7);
        rd[idx + 3] = 255;

        const hVal = Math.round(128 + (strata - 0.5) * 90 + (crystal - 0.5) * 28);
        rbd[idx] = rbd[idx + 1] = rbd[idx + 2] = Math.max(0, Math.min(255, hVal));
        rbd[idx + 3] = 255;

        const rVal = Math.round(218 + streakDark * 28 + (crystal - 0.5) * 16);
        rrd[idx] = rrd[idx + 1] = rrd[idx + 2] = Math.max(175, Math.min(248, rVal));
        rrd[idx + 3] = 255;
      }
    }
    rkCtx.putImageData(rkImg, 0, 0);
    rkBCtx.putImageData(rkBImg, 0, 0);
    rkRCtx.putImageData(rkRImg, 0, 0);
  }
  for (let c = 0; c < 18; c++) {
    let cx = rand() * 512;
    let cy = rand() * 512;
    const horiz = rand() > 0.4;
    rkCtx.strokeStyle = 'rgba(28, 25, 23, 0.52)';
    rkBCtx.strokeStyle = '#242424';
    rkCtx.lineWidth = 2 + rand() * 2.0;
    rkBCtx.lineWidth = 3 + rand() * 2.2;
    for (const target of [rkCtx, rkBCtx]) {
      target.beginPath();
      target.moveTo(cx, cy);
      let px = cx;
      let py = cy;
      for (let k = 0; k < 5; k++) {
        px += horiz ? 16 + rand() * 34 : (rand() - 0.5) * 24;
        py += horiz ? (rand() - 0.5) * 22 : 18 + rand() * 32;
        target.lineTo(px, py);
      }
      target.stroke();
    }
  }
  const rockMap = configureTexture(new THREE.CanvasTexture(rkC), maxAnisotropy, true, 1, 1);
  const rockNormal = heightCanvasToNormalTexture(rkBC, 1.75, maxAnisotropy, 1, 1);
  const rockRoughness = configureTexture(new THREE.CanvasTexture(rkRC), maxAnisotropy, false, 1, 1);

  // 5. Realistic Tijolo Baiano (512x512 Brick Wall + Mortar Normal + Roughness)
  const [brC, brCtx] = makeCanvas(512, 512);
  const [brBC, brBCtx] = makeCanvas(512, 512);
  const [brRC, brRCtx] = makeCanvas(512, 512);
  brCtx.fillStyle = '#8d8479';
  brCtx.fillRect(0, 0, 512, 512);
  brBCtx.fillStyle = '#363636';
  brBCtx.fillRect(0, 0, 512, 512);
  brRCtx.fillStyle = '#f2f2f2';
  brRCtx.fillRect(0, 0, 512, 512);

  const bRows = 12;
  const bCols = 6;
  const bh = 512 / bRows;
  const bw = 512 / bCols;
  for (let r = 0; r < bRows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= bCols; c++) {
      const bx = c * bw + offset + 3.5;
      const by = r * bh + 3.5;
      const rw = bw - 7;
      const rh = bh - 7;
      const tone = Math.floor(rand() * 34);
      const redShift = Math.floor(rand() * 16);
      const cr = Math.min(206, 138 + tone + redShift);
      const cg = Math.min(134, 70 + Math.floor(tone * 0.52));
      const cb = Math.min(102, 48 + Math.floor(tone * 0.36));
      brCtx.fillStyle = `rgb(${cr},${cg},${cb})`;
      brCtx.fillRect(bx, by, rw, rh);

      brCtx.fillStyle = 'rgba(245,212,182,0.14)';
      brCtx.fillRect(bx, by, rw, 3);
      brCtx.fillStyle = 'rgba(38,16,10,0.24)';
      brCtx.fillRect(bx, by + rh - 4, rw, 4);
      brCtx.fillStyle = 'rgba(72,44,32,0.18)';
      brCtx.fillRect(bx + 2, by + rh * 0.34, rw - 4, 2);
      brCtx.fillRect(bx + 2, by + rh * 0.68, rw - 4, 2);

      const bumpBase = 178 + Math.floor(rand() * 48);
      brBCtx.fillStyle = `rgb(${bumpBase},${bumpBase},${bumpBase})`;
      brBCtx.fillRect(bx, by, rw, rh);
      brBCtx.fillStyle = 'rgba(104,104,104,0.48)';
      brBCtx.fillRect(bx + 2, by + rh * 0.34, rw - 4, 2);
      brBCtx.fillRect(bx + 2, by + rh * 0.68, rw - 4, 2);

      const rg = 204 + Math.floor(rand() * 28);
      brRCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
      brRCtx.fillRect(bx, by, rw, rh);
    }
  }
  applyFastGrain(brC, 18, 2, 801);
  applyFastGrain(brBC, 14, 2, 803);
  for (let i = 0; i < 16; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const rad = 16 + rand() * 34;
    brCtx.fillStyle = 'rgba(42, 34, 28, 0.14)';
    fillWrapped(512, px, py, 50, (ox, oy) => {
      brCtx.beginPath();
      brCtx.arc(ox, oy, rad, 0, Math.PI * 2);
      brCtx.fill();
    });
  }
  const brickMap = configureTexture(new THREE.CanvasTexture(brC), maxAnisotropy, true, 1, 1);
  const brickBump = configureTexture(new THREE.CanvasTexture(brBC), maxAnisotropy, false, 1, 1);
  const brickNormal = heightCanvasToNormalTexture(brBC, 2.35, maxAnisotropy, 1, 1);
  const brickRoughness = configureTexture(new THREE.CanvasTexture(brRC), maxAnisotropy, false, 1, 1);

  // 6. Plaster Stucco Map + Normal + Roughness (512x512 seamless weathered Brazilian reboco)
  const [pmC, pmCtx] = makeCanvas(512, 512);
  const [plC, plCtx] = makeCanvas(512, 512);
  const [plRC, plRCtx] = makeCanvas(512, 512);
  {
    const pmImg = pmCtx.createImageData(512, 512);
    const plImg = plCtx.createImageData(512, 512);
    const plRImg = plRCtx.createImageData(512, 512);
    const d = pmImg.data;
    const bd = plImg.data;
    const rd = plRImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const trowel = tileableFbm(u, v, 5, 3, 907);
        const sand = tileableValueNoise(u, v, 144, 911);
        const idx = (y * 512 + x) * 4;
        const lum = 228 + (trowel - 0.5) * 26 + (sand - 0.5) * 14;
        d[idx] = Math.round(lum + 2);
        d[idx + 1] = Math.round(lum);
        d[idx + 2] = Math.round(lum - 5);
        d[idx + 3] = 255;

        const hVal = 128 + (trowel - 0.5) * 48 + (sand - 0.5) * 32;
        bd[idx] = bd[idx + 1] = bd[idx + 2] = Math.max(0, Math.min(255, Math.round(hVal)));
        bd[idx + 3] = 255;

        const rVal = 224 + (sand - 0.5) * 24;
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(195, Math.min(248, Math.round(rVal)));
        rd[idx + 3] = 255;
      }
    }
    pmCtx.putImageData(pmImg, 0, 0);
    plCtx.putImageData(plImg, 0, 0);
    plRCtx.putImageData(plRImg, 0, 0);
  }
  for (let s = 0; s < 24; s++) {
    const sx = rand() * 512;
    const sy = rand() * 420;
    const sg = pmCtx.createLinearGradient(sx, sy, sx, sy + 70 + rand() * 110);
    sg.addColorStop(0, 'rgba(92, 86, 78, 0.13)');
    sg.addColorStop(1, 'rgba(92, 86, 78, 0)');
    pmCtx.fillStyle = sg;
    pmCtx.fillRect(sx, sy, 3 + rand() * 6, 90 + rand() * 90);
  }
  pmCtx.strokeStyle = 'rgba(110, 104, 96, 0.22)';
  pmCtx.lineWidth = 1.2;
  plCtx.strokeStyle = '#505050';
  plCtx.lineWidth = 1.5;
  for (let c = 0; c < 6; c++) {
    let cx = rand() * 512;
    let cy = rand() * 512;
    const pts: Array<[number, number]> = [[cx, cy]];
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 32;
      cy += 12 + rand() * 24;
      pts.push([cx, cy]);
    }
    for (const ctx of [pmCtx, plCtx]) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.stroke();
    }
  }
  const plasterMap = configureTexture(new THREE.CanvasTexture(pmC), maxAnisotropy, true, 1, 1);
  const plasterBump = configureTexture(new THREE.CanvasTexture(plC), maxAnisotropy, false, 1, 1);
  const plasterNormal = heightCanvasToNormalTexture(plC, 1.55, maxAnisotropy, 1, 1);
  const plasterRoughness = configureTexture(new THREE.CanvasTexture(plRC), maxAnisotropy, false, 1, 1);

  // 6b. Poured Concrete / Laje Albedo + Normal + Roughness (512x512)
  const [cnC, cnCtx] = makeCanvas(512, 512);
  const [cnBC, cnBCtx] = makeCanvas(512, 512);
  const [cnRC, cnRCtx] = makeCanvas(512, 512);
  {
    const cnImg = cnCtx.createImageData(512, 512);
    const cnBImg = cnBCtx.createImageData(512, 512);
    const cnRImg = cnRCtx.createImageData(512, 512);
    const d = cnImg.data;
    const bd = cnBImg.data;
    const rd = cnRImg.data;
    for (let y = 0; y < 512; y++) {
      const v = y / 512;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const n = tileableFbm(u, v, 5, 4, 1007);
        const pits = tileableValueNoise(u, v, 96, 1013);
        const idx = (y * 512 + x) * 4;
        const pitDark = pits < 0.14 ? -18 : 0;
        const base = 176 + (n - 0.5) * 32 + pitDark;
        d[idx] = Math.round(base + 4);
        d[idx + 1] = Math.round(base);
        d[idx + 2] = Math.round(base - 8);
        d[idx + 3] = 255;

        const hVal = 132 + (n - 0.5) * 36 + (pits < 0.14 ? -44 : 0);
        bd[idx] = bd[idx + 1] = bd[idx + 2] = Math.max(0, Math.min(255, Math.round(hVal)));
        bd[idx + 3] = 255;

        const rVal = 228 + (n - 0.5) * 20;
        rd[idx] = rd[idx + 1] = rd[idx + 2] = Math.max(190, Math.min(248, Math.round(rVal)));
        rd[idx + 3] = 255;
      }
    }
    cnCtx.putImageData(cnImg, 0, 0);
    cnBCtx.putImageData(cnBImg, 0, 0);
    cnRCtx.putImageData(cnRImg, 0, 0);
  }
  cnCtx.strokeStyle = 'rgba(66, 62, 56, 0.30)';
  cnCtx.lineWidth = 2;
  cnBCtx.strokeStyle = '#484848';
  cnBCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 128) {
    for (const ctx of [cnCtx, cnBCtx]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }
  const concreteMap = configureTexture(new THREE.CanvasTexture(cnC), maxAnisotropy, true, 1, 1);
  const concreteBump = configureTexture(new THREE.CanvasTexture(cnBC), maxAnisotropy, false, 1, 1);
  const concreteNormal = heightCanvasToNormalTexture(cnBC, 1.75, maxAnisotropy, 1, 1);
  const concreteRoughness = configureTexture(new THREE.CanvasTexture(cnRC), maxAnisotropy, false, 1, 1);

  // 6c. Telha Colonial Ceramic Roof Tiles Albedo + Normal + Roughness (512x512)
  const [ctC, ctCtx] = makeCanvas(512, 512);
  const [ctBC, ctBCtx] = makeCanvas(512, 512);
  const [ctRC, ctRCtx] = makeCanvas(512, 512);
  ctCtx.fillStyle = '#924831';
  ctCtx.fillRect(0, 0, 512, 512);
  ctBCtx.fillStyle = '#707070';
  ctBCtx.fillRect(0, 0, 512, 512);
  ctRCtx.fillStyle = '#c8c8c8';
  ctRCtx.fillRect(0, 0, 512, 512);

  const tCols = 12;
  const tRows = 8;
  const tw = 512 / tCols;
  const th = 512 / tRows;
  for (let r = 0; r < tRows; r++) {
    for (let c = 0; c < tCols; c++) {
      const tx = c * tw;
      const ty = r * th;
      const tone = Math.floor(rand() * 28);
      const soot = rand() > 0.7 ? 16 : 0;
      const tileGrad = ctCtx.createLinearGradient(tx, ty, tx + tw, ty);
      tileGrad.addColorStop(0, `rgb(${116 + tone - soot},${52 + Math.floor(tone * 0.4)},${35 + Math.floor(tone * 0.25)})`);
      tileGrad.addColorStop(0.5, `rgb(${172 + tone - soot},${88 + Math.floor(tone * 0.45)},${56 + Math.floor(tone * 0.35)})`);
      tileGrad.addColorStop(1, `rgb(${106 + tone - soot},${46 + Math.floor(tone * 0.4)},${30 + Math.floor(tone * 0.2)})`);
      ctCtx.fillStyle = tileGrad;
      ctCtx.fillRect(tx, ty, tw - 1, th - 2);
      ctCtx.fillStyle = 'rgba(38, 18, 12, 0.45)';
      ctCtx.fillRect(tx, ty + th - 5, tw, 5);

      const bumpGrad = ctBCtx.createLinearGradient(tx, ty, tx + tw, ty);
      bumpGrad.addColorStop(0, '#444444');
      bumpGrad.addColorStop(0.5, '#e8e8e8');
      bumpGrad.addColorStop(1, '#3e3e3e');
      ctBCtx.fillStyle = bumpGrad;
      ctBCtx.fillRect(tx, ty, tw - 1, th - 3);
      ctBCtx.fillStyle = '#282828';
      ctBCtx.fillRect(tx, ty + th - 4, tw, 4);
    }
  }
  applyFastGrain(ctC, 14, 2, 1103);
  for (let i = 0; i < 48; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const rad = 10 + rand() * 20;
    ctCtx.fillStyle = 'rgba(42, 48, 30, 0.16)';
    fillWrapped(512, px, py, 32, (ox, oy) => {
      ctCtx.beginPath();
      ctCtx.arc(ox, oy, rad, 0, Math.PI * 2);
      ctCtx.fill();
    });
  }
  const clayTileMap = configureTexture(new THREE.CanvasTexture(ctC), maxAnisotropy, true, 1, 1);
  const clayTileBump = configureTexture(new THREE.CanvasTexture(ctBC), maxAnisotropy, false, 1, 1);
  const clayTileNormal = heightCanvasToNormalTexture(ctBC, 2.55, maxAnisotropy, 1, 1);
  const clayTileRoughness = configureTexture(new THREE.CanvasTexture(ctRC), maxAnisotropy, false, 1, 1);

  // 6c2. Corrugated Brasilit Fiber-Cement Roof Map + Normal + Roughness (256x256)
  const [crC, crCtx] = makeCanvas(256, 256);
  const [brsC, brsCtx] = makeCanvas(256, 256);
  const [brsRC, brsRCtx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const s = Math.sin((x / 256) * Math.PI * 16);
    const wave = Math.floor(128 + s * 112);
    crCtx.fillStyle = `rgb(${wave},${wave},${wave})`;
    crCtx.fillRect(x, 0, 1, 256);

    const alb = Math.floor(146 + s * 24);
    brsCtx.fillStyle = `rgb(${alb},${alb + 2},${alb + 4})`;
    brsCtx.fillRect(x, 0, 1, 256);

    const rg = Math.floor(204 - s * 26);
    brsRCtx.fillStyle = `rgb(${rg},${rg},${rg})`;
    brsRCtx.fillRect(x, 0, 1, 256);
  }
  applyFastGrain(brsC, 14, 2, 1151);
  brsCtx.strokeStyle = 'rgba(54, 58, 62, 0.36)';
  brsCtx.lineWidth = 2;
  for (const y of [64, 192]) {
    brsCtx.beginPath();
    brsCtx.moveTo(0, y);
    brsCtx.lineTo(256, y);
    brsCtx.stroke();
  }
  for (let i = 0; i < 42; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const rad = 8 + rand() * 18;
    brsCtx.fillStyle = 'rgba(72, 76, 68, 0.14)';
    fillWrapped(256, px, py, 26, (ox, oy) => {
      brsCtx.beginPath();
      brsCtx.arc(ox, oy, rad, 0, Math.PI * 2);
      brsCtx.fill();
    });
  }
  const corrugatedBump = configureTexture(new THREE.CanvasTexture(crC), maxAnisotropy, false, 2, 1);
  const brasilitMap = configureTexture(new THREE.CanvasTexture(brsC), maxAnisotropy, true, 1, 1);
  const brasilitNormal = heightCanvasToNormalTexture(crC, 2.6, maxAnisotropy, 1, 1);
  const brasilitRoughness = configureTexture(new THREE.CanvasTexture(brsRC), maxAnisotropy, false, 1, 1);

  // 6d. Construction Lumber Wood Grain + Normal (256x256)
  const [wdC, wdCtx] = makeCanvas(256, 256);
  const [wdBC, wdBCtx] = makeCanvas(256, 256);
  wdCtx.fillStyle = '#9c6a3c';
  wdCtx.fillRect(0, 0, 256, 256);
  wdBCtx.fillStyle = '#808080';
  wdBCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 2) {
    const wave = Math.sin(x * 0.14) * 14 + (rand() - 0.5) * 20;
    const r = Math.max(85, Math.min(195, 152 + wave));
    const g = Math.max(52, Math.min(140, 102 + wave * 0.7));
    const b = Math.max(28, Math.min(90, 58 + wave * 0.4));
    wdCtx.fillStyle = `rgb(${Math.floor(r)},${Math.floor(g)},${Math.floor(b)})`;
    wdCtx.fillRect(x, 0, 2, 256);

    const bg = Math.max(70, Math.min(190, Math.floor(128 + wave * 1.4)));
    wdBCtx.fillStyle = `rgb(${bg},${bg},${bg})`;
    wdBCtx.fillRect(x, 0, 2, 256);
  }
  const woodMap = configureTexture(new THREE.CanvasTexture(wdC), maxAnisotropy, true, 1, 2);
  const woodBump = configureTexture(new THREE.CanvasTexture(wdBC), maxAnisotropy, false, 1, 2);
  const woodNormal = heightCanvasToNormalTexture(wdBC, 1.7, maxAnisotropy, 1, 2);

  // 6e. Tree Bark + Normal (256x256)
  const [bkC, bkCtx] = makeCanvas(256, 256);
  const [bkBC, bkBCtx] = makeCanvas(256, 256);
  bkCtx.fillStyle = '#564130';
  bkCtx.fillRect(0, 0, 256, 256);
  bkBCtx.fillStyle = '#7c7c7c';
  bkBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 560; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const h = 16 + rand() * 48;
    const shade = Math.floor(rand() * 46);
    bkCtx.fillStyle = `rgb(${64 + shade},${48 + Math.floor(shade * 0.75)},${34 + Math.floor(shade * 0.55)})`;
    bkCtx.fillRect(x, y, 3, h);
    const bg = 60 + shade * 2.2;
    bkBCtx.fillStyle = `rgb(${bg},${bg},${bg})`;
    bkBCtx.fillRect(x, y, 3, h);
  }
  const barkMap = configureTexture(new THREE.CanvasTexture(bkC), maxAnisotropy, true, 2, 2);
  const barkBump = configureTexture(new THREE.CanvasTexture(bkBC), maxAnisotropy, false, 2, 2);
  const barkNormal = heightCanvasToNormalTexture(bkBC, 2.35, maxAnisotropy, 2, 2);

  // 6f. Organic Alpha-Cutout Tropical Leaf Cluster Texture + Normal (256x256)
  const [flC, flCtx] = makeCanvas(256, 256);
  const [flBC, flBCtx] = makeCanvas(256, 256);
  flCtx.clearRect(0, 0, 256, 256);
  flBCtx.fillStyle = '#707070';
  flBCtx.fillRect(0, 0, 256, 256);

  flCtx.strokeStyle = '#544634';
  flCtx.lineWidth = 4;
  for (let t = 0; t < 7; t++) {
    const ang = (t / 7) * Math.PI * 2 + rand() * 0.4;
    flCtx.beginPath();
    flCtx.moveTo(128, 128);
    flCtx.lineTo(128 + Math.cos(ang) * 76, 128 + Math.sin(ang) * 76);
    flCtx.stroke();
  }

  for (let i = 0; i < 185; i++) {
    const rad = Math.pow(rand(), 0.58) * 102;
    const theta = rand() * Math.PI * 2;
    const lx = 128 + Math.cos(theta) * rad;
    const ly = 128 + Math.sin(theta) * rad;
    const len = 15 + rand() * 18;
    const wid = 6.5 + rand() * 7;
    const ang = theta + (rand() - 0.5) * 1.1;

    const depthFactor = 0.62 + 0.38 * (rad / 102);
    const val = Math.floor((184 + rand() * 66) * depthFactor);
    const rCol = Math.min(255, Math.floor(val * 0.90));
    const gCol = Math.min(255, val);
    const bCol = Math.min(255, Math.floor(val * 0.84));

    const drawLeaf = (ctx: CanvasRenderingContext2D, fill: string, midrib?: string) => {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.quadraticCurveTo(0, -wid, len * 0.55, 0);
      ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      if (midrib) {
        ctx.strokeStyle = midrib;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-len * 0.42, 0);
        ctx.lineTo(len * 0.46, 0);
        ctx.stroke();
      }
      ctx.restore();
    };

    drawLeaf(
      flCtx,
      `rgb(${rCol},${gCol},${bCol})`,
      `rgba(${Math.floor(rCol * 0.72)},${Math.floor(gCol * 0.80)},${Math.floor(bCol * 0.68)},0.55)`,
    );
    const bg = Math.floor(96 + 135 * depthFactor);
    drawLeaf(flBCtx, `rgb(${bg},${bg},${bg})`);
  }
  const foliageMap = configureTexture(new THREE.CanvasTexture(flC), maxAnisotropy, true, 1, 1, true);
  const foliageBump = configureTexture(new THREE.CanvasTexture(flBC), maxAnisotropy, false, 1, 1, true);
  const foliageNormal = heightCanvasToNormalTexture(flBC, 1.9, maxAnisotropy, 1, 1, true);

  // 6g. Pinnate Coconut Palm Frond Alpha-Cutout + Normal (256x256)
  const [pfC, pfCtx] = makeCanvas(256, 256);
  const [pfBC, pfBCtx] = makeCanvas(256, 256);
  pfCtx.clearRect(0, 0, 256, 256);
  pfBCtx.fillStyle = '#808080';
  pfBCtx.fillRect(0, 0, 256, 256);

  pfCtx.strokeStyle = '#9aa86c';
  pfCtx.lineWidth = 5;
  pfCtx.beginPath();
  pfCtx.moveTo(128, 254);
  pfCtx.lineTo(128, 8);
  pfCtx.stroke();
  pfBCtx.strokeStyle = '#d4d4d4';
  pfBCtx.lineWidth = 5;
  pfBCtx.beginPath();
  pfBCtx.moveTo(128, 254);
  pfBCtx.lineTo(128, 8);
  pfBCtx.stroke();

  const leafletPairs = 28;
  for (let i = 0; i < leafletPairs; i++) {
    const t = i / (leafletPairs - 1);
    const py = 240 - t * 224;
    const span = 114 * Math.sin(Math.pow(t, 0.65) * Math.PI * 0.92 + 0.14) * (0.85 + rand() * 0.25);
    const sweepUp = 28 + t * 18;
    const shade = Math.floor(175 + rand() * 64);

    for (const side of [-1, 1]) {
      const tipX = 128 + side * span;
      const tipY = py - sweepUp;
      const midX = 128 + side * span * 0.52;
      const midY = py - sweepUp * 0.56;

      pfCtx.fillStyle = `rgb(${Math.floor(shade * 0.84)},${shade},${Math.floor(shade * 0.72)})`;
      pfCtx.beginPath();
      pfCtx.moveTo(128, py - 3.5);
      pfCtx.quadraticCurveTo(midX, midY - 4.5, tipX, tipY);
      pfCtx.quadraticCurveTo(midX, midY + 4.5, 128, py + 3.5);
      pfCtx.closePath();
      pfCtx.fill();

      const bg = 110 + (side > 0 ? 35 : 0) + Math.floor(rand() * 45);
      pfBCtx.fillStyle = `rgb(${bg},${bg},${bg})`;
      pfBCtx.beginPath();
      pfBCtx.moveTo(128, py - 3.5);
      pfBCtx.quadraticCurveTo(midX, midY - 4.5, tipX, tipY);
      pfBCtx.quadraticCurveTo(midX, midY + 4.5, 128, py + 3.5);
      pfBCtx.closePath();
      pfBCtx.fill();
    }
  }
  const palmFrondMap = configureTexture(new THREE.CanvasTexture(pfC), maxAnisotropy, true, 1, 1, true);
  const palmFrondNormal = heightCanvasToNormalTexture(pfBC, 1.85, maxAnisotropy, 1, 1, true);

  // 7. Realistic House Window Albedo + Roughness (256x256)
  const [wnC, wnCtx] = makeCanvas(256, 256);
  const [wnRC, wnRCtx] = makeCanvas(256, 256);
  const winGrad = wnCtx.createLinearGradient(0, 0, 0, 256);
  winGrad.addColorStop(0, '#162432');
  winGrad.addColorStop(0.55, '#22364a');
  winGrad.addColorStop(1, '#121b24');
  wnCtx.fillStyle = winGrad;
  wnCtx.fillRect(0, 0, 256, 256);

  for (let cx = 16; cx < 112; cx += 16) {
    wnCtx.fillStyle = 'rgba(218, 212, 198, 0.14)';
    wnCtx.fillRect(cx, 16, 8, 224);
  }
  for (let cx = 152; cx < 240; cx += 16) {
    wnCtx.fillStyle = 'rgba(210, 204, 192, 0.10)';
    wnCtx.fillRect(cx, 16, 8, 224);
  }
  wnRCtx.fillStyle = '#181818';
  wnRCtx.fillRect(0, 0, 256, 256);

  wnCtx.strokeStyle = '#252a30';
  wnCtx.lineWidth = 18;
  wnCtx.strokeRect(9, 9, 238, 238);
  wnCtx.fillStyle = '#2b3138';
  wnCtx.fillRect(122, 0, 12, 256);
  wnCtx.fillRect(0, 124, 256, 8);

  wnRCtx.strokeStyle = '#909090';
  wnRCtx.lineWidth = 18;
  wnRCtx.strokeRect(9, 9, 238, 238);
  wnRCtx.fillStyle = '#909090';
  wnRCtx.fillRect(122, 0, 12, 256);
  wnRCtx.fillRect(0, 124, 256, 8);

  const windowMap = configureTexture(new THREE.CanvasTexture(wnC), maxAnisotropy, true, 1, 1, true);
  const windowRoughness = configureTexture(new THREE.CanvasTexture(wnRC), maxAnisotropy, false, 1, 1, true);

  // 7b. Slatted Metal Door / Portão / Awning Subtle Ribbed Detail (256x256)
  const [mdC, mdCtx] = makeCanvas(256, 256);
  const [mdBC, mdBCtx] = makeCanvas(256, 256);
  const [mdRC, mdRCtx] = makeCanvas(256, 256);
  mdCtx.fillStyle = '#ebebeb';
  mdCtx.fillRect(0, 0, 256, 256);
  mdBCtx.fillStyle = '#828282';
  mdBCtx.fillRect(0, 0, 256, 256);
  mdRCtx.fillStyle = '#8c8c8c';
  mdRCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    mdCtx.fillStyle = 'rgba(0,0,0,0.08)';
    mdCtx.fillRect(x, 0, 3, 256);
    mdCtx.fillStyle = 'rgba(255,255,255,0.08)';
    mdCtx.fillRect(x + 3, 0, 2, 256);
    mdBCtx.fillStyle = '#4c4c4c';
    mdBCtx.fillRect(x, 0, 3, 256);
    mdBCtx.fillStyle = '#b4b4b4';
    mdBCtx.fillRect(x + 3, 0, 3, 256);
  }
  for (let y = 0; y < 256; y += 64) {
    mdCtx.fillStyle = 'rgba(0,0,0,0.10)';
    mdCtx.fillRect(0, y, 256, 3);
    mdBCtx.fillStyle = '#383838';
    mdBCtx.fillRect(0, y, 256, 3);
  }
  const metalDoorMap = configureTexture(new THREE.CanvasTexture(mdC), maxAnisotropy, true, 1, 1);
  const metalDoorNormal = heightCanvasToNormalTexture(mdBC, 1.5, maxAnisotropy, 1, 1);
  const metalDoorRoughness = configureTexture(new THREE.CanvasTexture(mdRC), maxAnisotropy, false, 1, 1);

  // 8. Mercearia & Pipas do Seu Zé Painted Sign
  const [sgC, sgCtx] = makeCanvas(512, 160);
  sgCtx.fillStyle = '#dfb44b';
  sgCtx.fillRect(0, 0, 512, 160);
  sgCtx.strokeStyle = '#1b4965';
  sgCtx.lineWidth = 10;
  sgCtx.strokeRect(8, 8, 496, 144);
  sgCtx.fillStyle = '#b84339';
  sgCtx.beginPath();
  sgCtx.moveTo(58, 28);
  sgCtx.lineTo(88, 68);
  sgCtx.lineTo(58, 128);
  sgCtx.lineTo(28, 68);
  sgCtx.closePath();
  sgCtx.fill();
  sgCtx.fillStyle = '#16324f';
  sgCtx.font = 'bold 34px sans-serif';
  sgCtx.fillText('MERCEARIA & PIPAS', 112, 66);
  sgCtx.fillStyle = '#9e3226';
  sgCtx.font = 'bold 38px sans-serif';
  sgCtx.fillText('DO SEU ZÉ', 175, 114);
  const shopSignMap = configureTexture(new THREE.CanvasTexture(sgC), maxAnisotropy, true, 1, 1, true);

  // 8b. Pipas da Laje · Favela Painted Sign
  const [fsgC, fsgCtx] = makeCanvas(512, 160);
  fsgCtx.fillStyle = '#202a38';
  fsgCtx.fillRect(0, 0, 512, 160);
  fsgCtx.strokeStyle = '#d16a2a';
  fsgCtx.lineWidth = 10;
  fsgCtx.strokeRect(8, 8, 496, 144);
  fsgCtx.fillStyle = '#389957';
  fsgCtx.beginPath();
  fsgCtx.moveTo(58, 26);
  fsgCtx.lineTo(94, 72);
  fsgCtx.lineTo(58, 130);
  fsgCtx.lineTo(22, 72);
  fsgCtx.closePath();
  fsgCtx.fill();
  fsgCtx.fillStyle = '#e5bd3e';
  fsgCtx.font = 'bold 34px sans-serif';
  fsgCtx.fillText('PIPAS DA LAJE', 118, 68);
  fsgCtx.fillStyle = '#edece6';
  fsgCtx.font = 'bold 30px sans-serif';
  fsgCtx.fillText('MORRO DO PAREDÃO', 118, 114);
  const favelaShopSignMap = configureTexture(new THREE.CanvasTexture(fsgC), maxAnisotropy, true, 1, 1, true);

  // 9. Soft Contact Shadow Radial Disc
  const [csC, csCtx] = makeCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(12, 16, 22, 0.52)');
  csGrad.addColorStop(0.55, 'rgba(12, 16, 22, 0.22)');
  csGrad.addColorStop(1, 'rgba(12, 16, 22, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(csC);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  const allTextures = [
    asphaltMap,
    asphaltBump,
    asphaltNormal,
    asphaltRoughness,
    sidewalkMap,
    sidewalkNormal,
    sidewalkRoughness,
    dirtRoadMap,
    dirtRoadBump,
    dirtRoadNormal,
    dirtRoadRoughness,
    dirtPitchMap,
    dirtPitchNormal,
    grassHillMap,
    grassHillNormal,
    grassHillRoughness,
    caneGroundMap,
    caneGroundNormal,
    caneGroundRoughness,
    terrainDetailMap,
    terrainBumpMap,
    rockMap,
    rockNormal,
    rockRoughness,
    brickMap,
    brickBump,
    brickNormal,
    brickRoughness,
    plasterMap,
    plasterBump,
    plasterNormal,
    plasterRoughness,
    concreteMap,
    concreteBump,
    concreteNormal,
    concreteRoughness,
    clayTileMap,
    clayTileBump,
    clayTileNormal,
    clayTileRoughness,
    brasilitMap,
    brasilitNormal,
    brasilitRoughness,
    corrugatedBump,
    woodMap,
    woodBump,
    woodNormal,
    barkMap,
    barkBump,
    barkNormal,
    foliageMap,
    foliageBump,
    foliageNormal,
    palmFrondMap,
    palmFrondNormal,
    windowMap,
    windowRoughness,
    metalDoorMap,
    metalDoorNormal,
    metalDoorRoughness,
    shopSignMap,
    favelaShopSignMap,
    contactShadowMap,
  ];

  return {
    asphaltMap,
    asphaltBump,
    asphaltNormal,
    asphaltRoughness,
    sidewalkMap,
    sidewalkNormal,
    sidewalkRoughness,
    dirtRoadMap,
    dirtRoadBump,
    dirtRoadNormal,
    dirtRoadRoughness,
    dirtPitchMap,
    dirtPitchNormal,
    grassHillMap,
    grassHillNormal,
    grassHillRoughness,
    caneGroundMap,
    caneGroundNormal,
    caneGroundRoughness,
    terrainDetailMap,
    terrainBumpMap,
    rockMap,
    rockNormal,
    rockRoughness,
    brickMap,
    brickBump,
    brickNormal,
    brickRoughness,
    plasterMap,
    plasterBump,
    plasterNormal,
    plasterRoughness,
    concreteMap,
    concreteBump,
    concreteNormal,
    concreteRoughness,
    clayTileMap,
    clayTileBump,
    clayTileNormal,
    clayTileRoughness,
    brasilitMap,
    brasilitNormal,
    brasilitRoughness,
    corrugatedBump,
    woodMap,
    woodBump,
    woodNormal,
    barkMap,
    barkBump,
    barkNormal,
    foliageMap,
    foliageBump,
    foliageNormal,
    palmFrondMap,
    palmFrondNormal,
    windowMap,
    windowRoughness,
    metalDoorMap,
    metalDoorNormal,
    metalDoorRoughness,
    shopSignMap,
    favelaShopSignMap,
    contactShadowMap,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
