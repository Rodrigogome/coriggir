import * as THREE from 'three';
import type { WorldPropSpec } from './types';

export interface FestivalPropBuildContext {
  unitBoxGeo: THREE.BoxGeometry;
  darkSteelMat: THREE.MeshStandardMaterial;
  woodBenchMat: THREE.MeshStandardMaterial;
  concreteMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
  castShadows: boolean;
  cache: Map<string, unknown>;
}

function getOrCreate<T>(
  ctx: FestivalPropBuildContext,
  key: string,
  factory: () => T,
  trackDisposable = true,
): T {
  if (ctx.cache.has(key)) {
    return ctx.cache.get(key) as T;
  }
  const value = factory();
  ctx.cache.set(key, value);
  const maybeDisposable = value as unknown as { dispose?: () => void };
  if (
    trackDisposable &&
    value &&
    typeof maybeDisposable.dispose === 'function'
  ) {
    ctx.disposables.push(maybeDisposable as { dispose: () => void });
  }
  return value;
}

function createCanvasTexture(
  ctx: FestivalPropBuildContext,
  cacheKey: string,
  width: number,
  height: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  return getOrCreate(ctx, `tex:${cacheKey}`, () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const c2d = canvas.getContext('2d');
    if (c2d) {
      draw(c2d, width, height);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    return tex;
  });
}

function getStdMaterial(
  ctx: FestivalPropBuildContext,
  key: string,
  params: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  return getOrCreate(
    ctx,
    `mat:${key}`,
    () => new THREE.MeshStandardMaterial(params),
  );
}

function getCylGeo(
  ctx: FestivalPropBuildContext,
  key: string,
  rt: number,
  rb: number,
  h: number,
  segs = 10,
): THREE.CylinderGeometry {
  return getOrCreate(
    ctx,
    `geo:cyl:${key}`,
    () => new THREE.CylinderGeometry(rt, rb, h, segs),
  );
}

function getConeGeo(
  ctx: FestivalPropBuildContext,
  key: string,
  r: number,
  h: number,
  segs = 4,
): THREE.ConeGeometry {
  return getOrCreate(
    ctx,
    `geo:cone:${key}`,
    () => new THREE.ConeGeometry(r, h, segs),
  );
}

function getSphereGeo(
  ctx: FestivalPropBuildContext,
  key: string,
  r: number,
  wSeg = 12,
  hSeg = 10,
): THREE.SphereGeometry {
  return getOrCreate(
    ctx,
    `geo:sph:${key}`,
    () => new THREE.SphereGeometry(r, wSeg, hSeg),
  );
}

function addMiniKite(
  parent: THREE.Group,
  ctx: FestivalPropBuildContext,
  x: number,
  y: number,
  z: number,
  rotZ: number,
  rotY: number,
  colorHex: string,
  accentHex: string,
  scale = 1,
  variant: 'pipa' | 'raia' = 'pipa',
): void {
  const kGrp = new THREE.Group();
  kGrp.position.set(x, y, z);
  kGrp.rotation.set(0, rotY, rotZ);
  kGrp.scale.setScalar(scale);

  const silkMat = getStdMaterial(ctx, `silk-${colorHex}`, {
    color: colorHex,
    roughness: 0.58,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const accMat = getStdMaterial(ctx, `silk-${accentHex}`, {
    color: accentHex,
    roughness: 0.58,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const stickMat = getStdMaterial(ctx, 'bamboo-stick', {
    color: '#d6b47a',
    roughness: 0.82,
  });

  const silkGeo = getOrCreate(ctx, `geo:minikite-${variant}`, () => {
    const shape = new THREE.Shape();
    if (variant === 'raia') {
      shape.moveTo(0, 0.24);
      shape.lineTo(0.22, 0.02);
      shape.lineTo(0, -0.24);
      shape.lineTo(-0.22, 0.02);
      shape.closePath();
    } else {
      shape.moveTo(0, 0.27);
      shape.lineTo(0.20, 0.07);
      shape.lineTo(0.11, -0.25);
      shape.lineTo(-0.11, -0.25);
      shape.lineTo(-0.20, 0.07);
      shape.closePath();
    }
    return new THREE.ShapeGeometry(shape);
  });

  const body = new THREE.Mesh(silkGeo, silkMat);
  kGrp.add(body);

  // Two-tone center stripe / diamond accent
  const badge = new THREE.Mesh(ctx.unitBoxGeo, accMat);
  badge.scale.set(0.12, 0.14, 0.012);
  badge.position.set(0, 0.03, 0.005);
  badge.rotation.z = Math.PI * 0.25;
  kGrp.add(badge);

  // Crossed bamboo sticks
  const vStick = new THREE.Mesh(ctx.unitBoxGeo, stickMat);
  vStick.scale.set(0.014, 0.52, 0.014);
  vStick.position.set(0, 0, -0.006);
  kGrp.add(vStick);

  const hStick = new THREE.Mesh(ctx.unitBoxGeo, stickMat);
  hStick.scale.set(0.38, 0.014, 0.014);
  hStick.position.set(0, 0.06, -0.006);
  kGrp.add(hStick);

  // Tail ribbon
  if (variant === 'pipa') {
    const tail = new THREE.Mesh(ctx.unitBoxGeo, accMat);
    tail.scale.set(0.022, 0.28, 0.01);
    tail.position.set(0, -0.39, 0);
    kGrp.add(tail);
  }

  parent.add(kGrp);
}

/**
 * 1. Barraca de Loja de Pipas (Lojas e barracas)
 * Realistic Brazilian street festival kite stall:
 * - Timber/metal corner posts
 * - Striped canvas canopy (lona) with scalloped valance
 * - Front counter (balcão) with spools/carretéis & rabiola rolls
 * - Painted signboard ("LOJA DE PIPAS")
 * - Display racks & hanging colorful pipas, raias & pipões
 */
function buildKiteStall(
  pr: WorldPropSpec,
  ctx: FestivalPropBuildContext,
): THREE.Group {
  const grp = new THREE.Group();
  const accentHex = pr.color && pr.color.startsWith('#') ? pr.color : '#dc2626';

  const canopyTex = createCanvasTexture(
    ctx,
    `kite-canopy-${accentHex}`,
    256,
    128,
    (c, w, h) => {
      const stripes = 8;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i++) {
        c.fillStyle = i % 2 === 0 ? accentHex : '#fefce8';
        c.fillRect(i * sw, 0, sw + 1, h);
      }
      c.fillStyle = 'rgba(0,0,0,0.08)';
      c.fillRect(0, h - 10, w, 10);
    },
  );
  const canopyMat = getStdMaterial(ctx, `kite-canopy-mat-${accentHex}`, {
    map: canopyTex,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const signTex = createCanvasTexture(
    ctx,
    `kite-sign-${accentHex}`,
    512,
    128,
    (c, w, h) => {
      c.fillStyle = '#0f172a';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#facc15';
      c.lineWidth = 8;
      c.strokeRect(8, 8, w - 16, h - 16);

      // Decorative left kite icon
      c.fillStyle = '#ef4444';
      c.beginPath();
      c.moveTo(56, 24);
      c.lineTo(84, 52);
      c.lineTo(56, 98);
      c.lineTo(28, 52);
      c.closePath();
      c.fill();

      c.fillStyle = '#facc15';
      c.font = 'bold 50px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('LOJA DE PIPAS', w * 0.54, h * 0.52);
    },
  );
  const signMat = getStdMaterial(ctx, `kite-sign-mat-${accentHex}`, {
    map: signTex,
    roughness: 0.48,
    metalness: 0.06,
  });

  const woodDarkMat = getStdMaterial(ctx, 'stall-wood-dark', {
    color: '#6b4226',
    roughness: 0.86,
  });
  const counterFrontMat = getStdMaterial(ctx, `stall-skirt-${accentHex}`, {
    color: accentHex,
    roughness: 0.72,
  });
  const tarpBackMat = getStdMaterial(ctx, 'stall-back-tarp', {
    color: '#e2e8f0',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });

  // 4 Galvanized steel/wood support posts (footprint 4.2m x 2.3m)
  const postCoords: Array<[number, number, number]> = [
    [-2.0, 2.35, 1.05],
    [2.0, 2.35, 1.05],
    [-2.0, 2.55, -1.05],
    [2.0, 2.55, -1.05],
  ];
  const postGeo = getCylGeo(ctx, 'stall-post', 0.045, 0.05, 1, 8);
  for (const [px, ph, pz] of postCoords) {
    const post = new THREE.Mesh(postGeo, ctx.darkSteelMat);
    post.scale.set(1, ph, 1);
    post.position.set(px, ph * 0.5, pz);
    post.castShadow = ctx.castShadows;
    grp.add(post);

    // Base foot plate
    const foot = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    foot.scale.set(0.18, 0.04, 0.18);
    foot.position.set(px, 0.02, pz);
    grp.add(foot);
  }

  // Roof perimeter bars & central ridge bar
  for (const zBar of [-1.05, 1.05]) {
    const h = zBar < 0 ? 2.55 : 2.35;
    const beam = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    beam.scale.set(4.12, 0.055, 0.055);
    beam.position.set(0, h, zBar);
    grp.add(beam);
  }
  for (const xSide of [-2.0, 2.0]) {
    const sideBeam = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    sideBeam.scale.set(0.055, 0.055, 2.25);
    sideBeam.position.set(xSide, 2.45, 0);
    sideBeam.rotation.x = 0.095;
    grp.add(sideBeam);
  }

  // Sloped striped canvas roof (cobertura de lona) + overhanging front eaves
  const roof = new THREE.Mesh(ctx.unitBoxGeo, canopyMat);
  roof.scale.set(4.48, 0.06, 2.86);
  roof.position.set(0, 2.48, 0.12);
  roof.rotation.x = 0.095;
  roof.castShadow = ctx.castShadows;
  roof.receiveShadow = true;
  grp.add(roof);

  // Front scalloped canvas valance + side valances
  const frontValance = new THREE.Mesh(ctx.unitBoxGeo, canopyMat);
  frontValance.scale.set(4.48, 0.24, 0.03);
  frontValance.position.set(0, 2.24, 1.52);
  grp.add(frontValance);

  // Back wall backdrop panel (displays more kites cleanly & blocks wind)
  const backBackdrop = new THREE.Mesh(ctx.unitBoxGeo, tarpBackMat);
  backBackdrop.scale.set(3.92, 1.65, 0.04);
  backBackdrop.position.set(0, 1.62, -1.04);
  backBackdrop.castShadow = ctx.castShadows;
  grp.add(backBackdrop);

  // Painted signboard "LOJA DE PIPAS"
  const sign = new THREE.Mesh(ctx.unitBoxGeo, signMat);
  sign.scale.set(2.35, 0.44, 0.05);
  sign.position.set(0, 2.08, 1.10);
  sign.castShadow = ctx.castShadows;
  grp.add(sign);

  // Service counter (balcão de atendimento)
  const counterSkirt = new THREE.Mesh(ctx.unitBoxGeo, counterFrontMat);
  counterSkirt.scale.set(3.86, 0.94, 0.62);
  counterSkirt.position.set(0, 0.47, 0.80);
  counterSkirt.castShadow = ctx.castShadows;
  counterSkirt.receiveShadow = true;
  grp.add(counterSkirt);

  const counterTop = new THREE.Mesh(ctx.unitBoxGeo, ctx.woodBenchMat);
  counterTop.scale.set(4.06, 0.08, 0.80);
  counterTop.position.set(0, 0.98, 0.82);
  counterTop.castShadow = ctx.castShadows;
  counterTop.receiveShadow = true;
  grp.add(counterTop);

  // Inside wooden shelf at back
  const backShelf = new THREE.Mesh(ctx.unitBoxGeo, woodDarkMat);
  backShelf.scale.set(3.75, 0.06, 0.46);
  backShelf.position.set(0, 0.92, -0.78);
  grp.add(backShelf);

  // Colorful spools / carretéis + rabiola rolls placed on the service counter
  const spoolGeo = getCylGeo(ctx, 'counter-spool', 0.10, 0.10, 0.16, 12);
  const spoolFlangeGeo = getCylGeo(ctx, 'counter-spool-flange', 0.135, 0.135, 0.024, 12);
  const spoolColors = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];
  for (let i = 0; i < 5; i++) {
    const sx = -1.45 + i * 0.34;
    const sz = 0.80 + (i % 2 === 0 ? 0.12 : -0.10);
    const spMat = getStdMaterial(ctx, `spool-line-${spoolColors[i]}`, {
      color: spoolColors[i],
      roughness: 0.42,
      metalness: 0.12,
    });
    const core = new THREE.Mesh(spoolGeo, spMat);
    core.position.set(sx, 1.10, sz);
    grp.add(core);
    for (const fy of [1.03, 1.17]) {
      const fl = new THREE.Mesh(spoolFlangeGeo, woodDarkMat);
      fl.position.set(sx, fy, sz);
      grp.add(fl);
    }
  }

  // Stacked kite bundle box on right end of counter
  const bundleBox = new THREE.Mesh(ctx.unitBoxGeo, woodDarkMat);
  bundleBox.scale.set(0.55, 0.18, 0.42);
  bundleBox.position.set(1.38, 1.11, 0.82);
  grp.add(bundleBox);

  // Hanging colorful exposed kites along front overhead rail & back display board!
  const kiteShowcase: Array<{
    x: number;
    y: number;
    z: number;
    rz: number;
    ry: number;
    c1: string;
    c2: string;
    s: number;
    v: 'pipa' | 'raia';
  }> = [
    // Front hanging kites under awning (facing customers)
    { x: -1.55, y: 1.82, z: 1.18, rz: 0.08, ry: 0.05, c1: '#ef4444', c2: '#facc15', s: 1.05, v: 'pipa' },
    { x: -1.05, y: 1.74, z: 1.18, rz: -0.09, ry: -0.04, c1: '#22c55e', c2: '#ffffff', s: 1.0, v: 'raia' },
    { x: 1.05, y: 1.76, z: 1.18, rz: 0.10, ry: 0.04, c1: '#3b82f6', c2: '#facc15', s: 1.0, v: 'raia' },
    { x: 1.55, y: 1.82, z: 1.18, rz: -0.07, ry: -0.05, c1: '#f97316', c2: '#0f172a', s: 1.05, v: 'pipa' },
    // Back display wall kites (bright visible gallery inside booth)
    { x: -1.35, y: 1.98, z: -0.98, rz: 0.05, ry: 0, c1: '#eab308', c2: '#16a34a', s: 1.18, v: 'pipa' },
    { x: -0.45, y: 1.98, z: -0.98, rz: -0.06, ry: 0, c1: '#ec4899', c2: '#fef08a', s: 1.15, v: 'raia' },
    { x: 0.45, y: 1.98, z: -0.98, rz: 0.04, ry: 0, c1: '#06b6d4', c2: '#ffffff', s: 1.18, v: 'pipa' },
    { x: 1.35, y: 1.98, z: -0.98, rz: -0.05, ry: 0, c1: '#dc2626', c2: '#f8fafc', s: 1.15, v: 'raia' },
    // Side hanging kites
    { x: -1.96, y: 1.72, z: 0.05, rz: 0.06, ry: Math.PI / 2, c1: '#a855f7', c2: '#facc15', s: 1.0, v: 'pipa' },
    { x: 1.96, y: 1.72, z: 0.05, rz: -0.06, ry: -Math.PI / 2, c1: '#16a34a', c2: '#facc15', s: 1.0, v: 'pipa' },
  ];

  for (const k of kiteShowcase) {
    addMiniKite(grp, ctx, k.x, k.y, k.z, k.rz, k.ry, k.c1, k.c2, k.s, k.v);
  }

  return grp;
}

/**
 * 2. Barraca de Apoio (Lojas e barracas / Decoração)
 */
function buildSupportTent(
  pr: WorldPropSpec,
  ctx: FestivalPropBuildContext,
): THREE.Group {
  const grp = new THREE.Group();
  const colorHex = pr.color && pr.color.startsWith('#') ? pr.color : '#0284c7';

  const tarpMat = getStdMaterial(ctx, `support-tarp-${colorHex}`, {
    color: colorHex,
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  const whiteMat = getStdMaterial(ctx, 'support-white', {
    color: '#f8fafc',
    roughness: 0.72,
  });
  const coolerMat = getStdMaterial(ctx, 'support-cooler', {
    color: '#ef4444',
    roughness: 0.42,
  });
  const jugMat = getStdMaterial(ctx, 'support-water-jug', {
    color: '#38bdf8',
    roughness: 0.25,
    metalness: 0.05,
  });

  const postGeo = getCylGeo(ctx, 'support-post', 0.04, 0.045, 2.38, 8);
  for (const [px, pz] of [
    [-1.55, 1.0],
    [1.55, 1.0],
    [-1.55, -1.0],
    [1.55, -1.0],
  ]) {
    const p = new THREE.Mesh(postGeo, ctx.darkSteelMat);
    p.position.set(px, 1.19, pz);
    p.castShadow = ctx.castShadows;
    grp.add(p);
  }

  // Peaked roof canopy
  const roof = new THREE.Mesh(ctx.unitBoxGeo, tarpMat);
  roof.scale.set(3.45, 0.08, 2.45);
  roof.position.set(0, 2.42, 0);
  roof.rotation.x = 0.08;
  roof.castShadow = ctx.castShadows;
  grp.add(roof);

  const sideFlap = new THREE.Mesh(ctx.unitBoxGeo, whiteMat);
  sideFlap.scale.set(3.45, 0.22, 0.03);
  sideFlap.position.set(0, 2.22, 1.22);
  grp.add(sideFlap);

  // Folding support table + cooler & water dispenser
  const tableTop = new THREE.Mesh(ctx.unitBoxGeo, whiteMat);
  tableTop.scale.set(2.4, 0.07, 0.78);
  tableTop.position.set(0, 0.88, 0.15);
  tableTop.castShadow = ctx.castShadows;
  grp.add(tableTop);

  for (const lx of [-1.05, 1.05]) {
    const leg = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    leg.scale.set(0.06, 0.86, 0.66);
    leg.position.set(lx, 0.43, 0.15);
    grp.add(leg);
  }

  const cooler = new THREE.Mesh(ctx.unitBoxGeo, coolerMat);
  cooler.scale.set(0.58, 0.42, 0.40);
  cooler.position.set(-0.65, 1.12, 0.15);
  grp.add(cooler);

  const jug = new THREE.Mesh(getCylGeo(ctx, 'water-jug', 0.18, 0.18, 0.46, 10), jugMat);
  jug.position.set(0.72, 1.15, 0.15);
  grp.add(jug);

  return grp;
}

/**
 * 3. Cordão de Bandeirinhas Coloridas (Decoração do Festival)
 */
function buildFestivalFlags(ctx: FestivalPropBuildContext): THREE.Group {
  const grp = new THREE.Group();
  const postGeo = getCylGeo(ctx, 'flag-post', 0.055, 0.068, 3.35, 8);
  for (const px of [-2.8, 2.8]) {
    const post = new THREE.Mesh(postGeo, ctx.woodBenchMat);
    post.position.set(px, 1.675, 0);
    post.castShadow = ctx.castShadows;
    grp.add(post);

    const cap = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    cap.scale.set(0.16, 0.08, 0.16);
    cap.position.set(px, 3.36, 0);
    grp.add(cap);
  }

  // Rope segments & 11 colorful triangular pennants along catenary arc
  const colors = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f97316', '#ec4899'];
  const ropeMat = getStdMaterial(ctx, 'flags-rope', { color: '#e2e8f0', roughness: 0.85 });
  const flagGeo = getOrCreate(ctx, 'geo:flag-pennant', () => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.16, 0);
    shape.lineTo(0.16, 0);
    shape.lineTo(0, -0.34);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  });

  const ropeSegs = 12;
  for (let i = 0; i < ropeSegs; i++) {
    const t0 = i / ropeSegs;
    const t1 = (i + 1) / ropeSegs;
    const x0 = -2.8 + t0 * 5.6;
    const x1 = -2.8 + t1 * 5.6;
    const y0 = 3.22 - Math.sin(t0 * Math.PI) * 0.42;
    const y1 = 3.22 - Math.sin(t1 * Math.PI) * 0.42;
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const seg = new THREE.Mesh(ctx.unitBoxGeo, ropeMat);
    seg.scale.set(len, 0.022, 0.022);
    seg.position.set(mx, my, 0);
    seg.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    grp.add(seg);

    if (i < ropeSegs - 1) {
      const fx = x1;
      const fy = y1;
      const fMat = getStdMaterial(ctx, `flag-col-${colors[i % colors.length]}`, {
        color: colors[i % colors.length],
        roughness: 0.65,
        side: THREE.DoubleSide,
      });
      const flag = new THREE.Mesh(flagGeo, fMat);
      flag.position.set(fx, fy - 0.01, 0);
      flag.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.12;
      grp.add(flag);
    }
  }

  return grp;
}

/**
 * 4. Faixa de Festival (Decoração do Festival)
 */
function buildFestivalBanner(
  pr: WorldPropSpec,
  ctx: FestivalPropBuildContext,
): THREE.Group {
  const grp = new THREE.Group();
  const colorHex = pr.color && pr.color.startsWith('#') ? pr.color : '#2563eb';
  const bannerTex = createCanvasTexture(
    ctx,
    `fest-banner-${colorHex}`,
    512,
    128,
    (c, w, h) => {
      c.fillStyle = colorHex;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#facc15';
      c.fillRect(0, 0, w, 12);
      c.fillRect(0, h - 12, w, 12);
      c.fillStyle = '#ffffff';
      c.font = 'bold 42px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('FESTIVAL DE PIPAS', w * 0.5, h * 0.52);
    },
  );
  const bannerMat = getStdMaterial(ctx, `fest-banner-mat-${colorHex}`, {
    map: bannerTex,
    roughness: 0.58,
    side: THREE.DoubleSide,
  });

  const postGeo = getCylGeo(ctx, 'banner-post', 0.06, 0.075, 3.65, 8);
  for (const px of [-2.9, 2.9]) {
    const p = new THREE.Mesh(postGeo, ctx.darkSteelMat);
    p.position.set(px, 1.825, 0);
    p.castShadow = ctx.castShadows;
    grp.add(p);
  }

  const banner = new THREE.Mesh(ctx.unitBoxGeo, bannerMat);
  banner.scale.set(5.55, 0.92, 0.04);
  banner.position.set(0, 3.02, 0);
  banner.castShadow = ctx.castShadows;
  grp.add(banner);

  return grp;
}

/**
 * 5. Balões e Enfeites (Decoração do Festival)
 */
function buildFestivalBalloons(ctx: FestivalPropBuildContext): THREE.Group {
  const grp = new THREE.Group();
  const base = new THREE.Mesh(getCylGeo(ctx, 'bal-base', 0.28, 0.34, 0.16, 12), ctx.darkSteelMat);
  base.position.set(0, 0.08, 0);
  grp.add(base);

  const pole = new THREE.Mesh(getCylGeo(ctx, 'bal-pole', 0.025, 0.025, 1.85, 8), ctx.darkSteelMat);
  pole.position.set(0, 0.96, 0);
  grp.add(pole);

  const bGeo = getSphereGeo(ctx, 'balloon-sph', 0.24, 14, 12);
  const colors = ['#ef4444', '#facc15', '#3b82f6', '#22c55e', '#ec4899', '#f97316', '#a855f7'];
  const offsets: Array<[number, number, number, number]> = [
    [0, 2.55, 0, 1.05],
    [-0.32, 2.34, 0.14, 0.95],
    [0.32, 2.36, -0.14, 0.95],
    [0.14, 2.30, 0.30, 0.92],
    [-0.16, 2.28, -0.28, 0.92],
    [-0.24, 1.98, 0.12, 0.85],
    [0.24, 1.98, -0.10, 0.85],
  ];
  offsets.forEach(([bx, by, bz, bs], idx) => {
    const bMat = getStdMaterial(ctx, `balloon-mat-${colors[idx % colors.length]}`, {
      color: colors[idx % colors.length],
      roughness: 0.24,
      metalness: 0.08,
    });
    const b = new THREE.Mesh(bGeo, bMat);
    b.position.set(bx, by, bz);
    b.scale.set(bs, bs * 1.18, bs);
    b.castShadow = ctx.castShadows;
    grp.add(b);
  });

  return grp;
}

/**
 * 6. Placa de Sinalização do Festival (Decoração do Festival)
 */
function buildFestivalSign(ctx: FestivalPropBuildContext): THREE.Group {
  const grp = new THREE.Group();
  const base = new THREE.Mesh(ctx.unitBoxGeo, ctx.concreteMat);
  base.scale.set(0.46, 0.12, 0.46);
  base.position.set(0, 0.06, 0);
  grp.add(base);

  const post = new THREE.Mesh(getCylGeo(ctx, 'sign-post', 0.055, 0.065, 2.35, 8), ctx.woodBenchMat);
  post.position.set(0, 1.18, 0);
  post.castShadow = ctx.castShadows;
  grp.add(post);

  const boards: Array<{ text: string; bg: string; fg: string; y: number; rotY: number }> = [
    { text: 'FESTIVAL ARENA →', bg: '#facc15', fg: '#0f172a', y: 2.08, rotY: 0.12 },
    { text: '← LOJAS & BARRACAS', bg: '#0284c7', fg: '#ffffff', y: 1.72, rotY: -0.18 },
    { text: 'ESTACIONAMENTO', bg: '#16a34a', fg: '#ffffff', y: 1.38, rotY: 0.05 },
  ];

  boards.forEach((b, i) => {
    const tex = createCanvasTexture(ctx, `sign-board-${i}`, 256, 64, (c, w, h) => {
      c.fillStyle = b.bg;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#0f172a';
      c.lineWidth = 4;
      c.strokeRect(2, 2, w - 4, h - 4);
      c.fillStyle = b.fg;
      c.font = 'bold 22px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(b.text, w * 0.5, h * 0.52);
    });
    const mat = getStdMaterial(ctx, `sign-board-mat-${i}`, {
      map: tex,
      roughness: 0.5,
    });
    const plank = new THREE.Mesh(ctx.unitBoxGeo, mat);
    plank.scale.set(1.22, 0.28, 0.06);
    plank.position.set(0, b.y, 0.05);
    plank.rotation.y = b.rotY;
    plank.castShadow = ctx.castShadows;
    grp.add(plank);
  });

  return grp;
}

/**
 * 7. Tambores e Objetos Decorativos (Decoração do Festival)
 */
function buildDecorativeDrums(
  pr: WorldPropSpec,
  ctx: FestivalPropBuildContext,
): THREE.Group {
  const grp = new THREE.Group();
  const baseColor = pr.color && pr.color.startsWith('#') ? pr.color : '#2563eb';
  const colors = [baseColor, '#eab308', '#dc2626'];
  const coords: Array<[number, number, number]> = [
    [-0.36, 0.46, 0.15],
    [0.36, 0.46, 0.15],
    [0.0, 0.46, -0.34],
  ];

  const bodyGeo = getCylGeo(ctx, 'drum-body', 0.29, 0.29, 0.90, 14);
  const ribGeo = getCylGeo(ctx, 'drum-rib', 0.31, 0.31, 0.05, 14);

  coords.forEach(([dx, dy, dz], i) => {
    const mat = getStdMaterial(ctx, `drum-mat-${colors[i]}`, {
      color: colors[i],
      roughness: 0.46,
      metalness: 0.34,
    });
    const drum = new THREE.Mesh(bodyGeo, mat);
    drum.position.set(dx, dy, dz);
    drum.castShadow = ctx.castShadows;
    drum.receiveShadow = true;
    grp.add(drum);

    for (const ry of [0.18, 0.46, 0.74, 0.90]) {
      const rib = new THREE.Mesh(ribGeo, ctx.darkSteelMat);
      rib.position.set(dx, ry, dz);
      grp.add(rib);
    }
  });

  return grp;
}

/**
 * 8. Caixas de Som (Decoração do Festival)
 */
function buildSpeakerStack(ctx: FestivalPropBuildContext): THREE.Group {
  const grp = new THREE.Group();
  const cabMat = getStdMaterial(ctx, 'speaker-cab', { color: '#18181b', roughness: 0.72, metalness: 0.18 });
  const grilleMat = getStdMaterial(ctx, 'speaker-grille', { color: '#334155', roughness: 0.45, metalness: 0.55 });
  const coneMat = getStdMaterial(ctx, 'speaker-cone', { color: '#09090b', roughness: 0.32, metalness: 0.2 });
  const trimMat = getStdMaterial(ctx, 'speaker-trim', { color: '#f59e0b', roughness: 0.4 });

  // Lower subwoofer cabinet
  const sub = new THREE.Mesh(ctx.unitBoxGeo, cabMat);
  sub.scale.set(0.95, 0.85, 0.75);
  sub.position.set(0, 0.425, 0);
  sub.castShadow = ctx.castShadows;
  grp.add(sub);

  // Upper PA cabinet
  const top = new THREE.Mesh(ctx.unitBoxGeo, cabMat);
  top.scale.set(0.84, 0.92, 0.62);
  top.position.set(0, 1.32, 0);
  top.castShadow = ctx.castShadows;
  grp.add(top);

  // Front grilles & woofer cones
  const subGrille = new THREE.Mesh(ctx.unitBoxGeo, grilleMat);
  subGrille.scale.set(0.82, 0.72, 0.04);
  subGrille.position.set(0, 0.425, 0.38);
  grp.add(subGrille);

  const wooferGeo = getCylGeo(ctx, 'speaker-woofer', 0.24, 0.24, 0.05, 14);
  const woofer1 = new THREE.Mesh(wooferGeo, coneMat);
  woofer1.rotation.x = Math.PI / 2;
  woofer1.position.set(0, 0.425, 0.40);
  grp.add(woofer1);

  const woofer2 = new THREE.Mesh(wooferGeo, coneMat);
  woofer2.scale.set(0.8, 1, 0.8);
  woofer2.rotation.x = Math.PI / 2;
  woofer2.position.set(0, 1.18, 0.32);
  grp.add(woofer2);

  const horn = new THREE.Mesh(ctx.unitBoxGeo, trimMat);
  horn.scale.set(0.42, 0.18, 0.05);
  horn.position.set(0, 1.56, 0.32);
  grp.add(horn);

  return grp;
}

/**
 * 9. Mesas e Cadeiras (Móveis e estruturas)
 */
function buildFestivalTableChairs(
  pr: WorldPropSpec,
  ctx: FestivalPropBuildContext,
): THREE.Group {
  const grp = new THREE.Group();
  const colorHex = pr.color && pr.color.startsWith('#') ? pr.color : '#f8fafc';
  const plasticMat = getStdMaterial(ctx, `table-plastic-${colorHex}`, {
    color: colorHex,
    roughness: 0.46,
    metalness: 0.05,
  });
  const clothMat = getStdMaterial(ctx, 'table-cloth', {
    color: '#ef4444',
    roughness: 0.78,
  });

  // Table top
  const top = new THREE.Mesh(ctx.unitBoxGeo, plasticMat);
  top.scale.set(1.06, 0.06, 1.06);
  top.position.set(0, 0.76, 0);
  top.castShadow = ctx.castShadows;
  grp.add(top);

  // Decorative runner strip
  const runner = new THREE.Mesh(ctx.unitBoxGeo, clothMat);
  runner.scale.set(0.45, 0.065, 1.08);
  runner.position.set(0, 0.765, 0);
  grp.add(runner);

  // 4 table legs
  const legGeo = getCylGeo(ctx, 'table-leg', 0.025, 0.02, 0.74, 6);
  for (const [lx, lz] of [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ]) {
    const leg = new THREE.Mesh(legGeo, plasticMat);
    leg.position.set(lx, 0.37, lz);
    grp.add(leg);
  }

  // 4 chairs tucked neatly around table
  const chairSpots: Array<[number, number, number]> = [
    [0, 0.78, Math.PI],
    [0, -0.78, 0],
    [0.78, 0, -Math.PI / 2],
    [-0.78, 0, Math.PI / 2],
  ];
  for (const [cx, cz, crot] of chairSpots) {
    const cGrp = new THREE.Group();
    cGrp.position.set(cx, 0, cz);
    cGrp.rotation.y = crot;

    const seat = new THREE.Mesh(ctx.unitBoxGeo, plasticMat);
    seat.scale.set(0.42, 0.045, 0.42);
    seat.position.set(0, 0.44, 0);
    seat.castShadow = ctx.castShadows;
    cGrp.add(seat);

    const back = new THREE.Mesh(ctx.unitBoxGeo, plasticMat);
    back.scale.set(0.40, 0.44, 0.045);
    back.position.set(0, 0.68, -0.19);
    back.castShadow = ctx.castShadows;
    cGrp.add(back);

    for (const [clx, clz] of [
      [-0.17, -0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [0.17, 0.17],
    ]) {
      const cLeg = new THREE.Mesh(ctx.unitBoxGeo, plasticMat);
      cLeg.scale.set(0.04, 0.43, 0.04);
      cLeg.position.set(clx, 0.215, clz);
      cGrp.add(cLeg);
    }

    grp.add(cGrp);
  }

  return grp;
}

/**
 * 10. Tenda de Festival (Móveis e estruturas)
 */
function buildFestivalGazebo(
  pr: WorldPropSpec,
  ctx: FestivalPropBuildContext,
): THREE.Group {
  const grp = new THREE.Group();
  const colorHex = pr.color && pr.color.startsWith('#') ? pr.color : '#2563eb';
  const canopyMat = getStdMaterial(ctx, `gazebo-${colorHex}`, {
    color: colorHex,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const trimMat = getStdMaterial(ctx, 'gazebo-trim', {
    color: '#f8fafc',
    roughness: 0.78,
  });

  const postGeo = getCylGeo(ctx, 'gazebo-leg', 0.04, 0.045, 2.22, 8);
  for (const [px, pz] of [
    [-1.6, -1.6],
    [1.6, -1.6],
    [-1.6, 1.6],
    [1.6, 1.6],
  ]) {
    const leg = new THREE.Mesh(postGeo, ctx.darkSteelMat);
    leg.position.set(px, 1.11, pz);
    leg.castShadow = ctx.castShadows;
    grp.add(leg);
  }

  // Peaked pyramidal canvas roof
  const peak = new THREE.Mesh(getConeGeo(ctx, 'gazebo-cone', 2.48, 0.92, 4), canopyMat);
  peak.position.set(0, 2.66, 0);
  peak.rotation.y = Math.PI / 4;
  peak.castShadow = ctx.castShadows;
  grp.add(peak);

  // Perimeter valance fascia
  for (const [vx, vz, sx, sz] of [
    [0, 1.65, 3.36, 0.05],
    [0, -1.65, 3.36, 0.05],
    [1.65, 0, 0.05, 3.36],
    [-1.65, 0, 0.05, 3.36],
  ]) {
    const val = new THREE.Mesh(ctx.unitBoxGeo, trimMat);
    val.scale.set(sx, 0.24, sz);
    val.position.set(vx, 2.16, vz);
    grp.add(val);
  }

  return grp;
}

/**
 * 11. Cerca / Divisória (Móveis e estruturas)
 */
function buildFestivalBarrier(
  pr: WorldPropSpec,
  ctx: FestivalPropBuildContext,
): THREE.Group {
  const grp = new THREE.Group();
  const colorHex = pr.color && pr.color.startsWith('#') ? pr.color : '#f59e0b';
  const railMat = getStdMaterial(ctx, `barrier-${colorHex}`, {
    color: colorHex,
    roughness: 0.56,
    metalness: 0.22,
  });

  // Top & bottom horizontal rails (2.8m wide)
  const topRail = new THREE.Mesh(ctx.unitBoxGeo, railMat);
  topRail.scale.set(2.8, 0.08, 0.06);
  topRail.position.set(0, 1.02, 0);
  topRail.castShadow = ctx.castShadows;
  grp.add(topRail);

  const botRail = new THREE.Mesh(ctx.unitBoxGeo, railMat);
  botRail.scale.set(2.8, 0.07, 0.06);
  botRail.position.set(0, 0.24, 0);
  grp.add(botRail);

  // Vertical balusters
  for (let i = -3; i <= 3; i++) {
    const vx = i * 0.42;
    const bar = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    bar.scale.set(0.04, 0.78, 0.04);
    bar.position.set(vx, 0.63, 0);
    grp.add(bar);
  }

  // Side uprights + splayed floor feet
  for (const fx of [-1.36, 1.36]) {
    const leg = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    leg.scale.set(0.06, 1.08, 0.06);
    leg.position.set(fx, 0.54, 0);
    grp.add(leg);

    const foot = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    foot.scale.set(0.12, 0.05, 0.58);
    foot.position.set(fx, 0.025, 0);
    grp.add(foot);
  }

  return grp;
}

/**
 * 12. Iluminação Decorativa — Varal de Luzes (Iluminação)
 */
function buildDecorativeLights(ctx: FestivalPropBuildContext): THREE.Group {
  const grp = new THREE.Group();
  const postGeo = getCylGeo(ctx, 'light-pole', 0.05, 0.065, 3.3, 8);
  for (const px of [-2.6, 2.6]) {
    const post = new THREE.Mesh(postGeo, ctx.darkSteelMat);
    post.position.set(px, 1.65, 0);
    post.castShadow = ctx.castShadows;
    grp.add(post);
  }

  const cordMat = getStdMaterial(ctx, 'light-cord', { color: '#18181b', roughness: 0.85 });
  const bulbMat = getStdMaterial(ctx, 'festoon-bulb', {
    color: '#fef08a',
    emissive: '#fbbf24',
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const bulbGeo = getSphereGeo(ctx, 'festoon-bulb-sph', 0.075, 10, 8);

  const segs = 10;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const x0 = -2.6 + t0 * 5.2;
    const x1 = -2.6 + t1 * 5.2;
    const y0 = 3.20 - Math.sin(t0 * Math.PI) * 0.45;
    const y1 = 3.20 - Math.sin(t1 * Math.PI) * 0.45;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const seg = new THREE.Mesh(ctx.unitBoxGeo, cordMat);
    seg.scale.set(len, 0.024, 0.024);
    seg.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0);
    seg.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    grp.add(seg);

    if (i < segs - 1) {
      const socket = new THREE.Mesh(ctx.unitBoxGeo, cordMat);
      socket.scale.set(0.05, 0.08, 0.05);
      socket.position.set(x1, y1 - 0.04, 0);
      grp.add(socket);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(x1, y1 - 0.13, 0);
      grp.add(bulb);
    }
  }

  return grp;
}

/**
 * 13. Torre / Refletor Decorativo de Festival (Iluminação)
 */
function buildFestivalSpotlight(ctx: FestivalPropBuildContext): THREE.Group {
  const grp = new THREE.Group();
  const lensMat = getStdMaterial(ctx, 'spotlight-lens', {
    color: '#fffbeb',
    emissive: '#fde68a',
    emissiveIntensity: 1.5,
    roughness: 0.18,
  });

  // Tripod legs
  const legGeo = getCylGeo(ctx, 'tripod-leg', 0.024, 0.028, 1.15, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(legGeo, ctx.darkSteelMat);
    leg.position.set(Math.sin(a) * 0.28, 0.50, Math.cos(a) * 0.28);
    leg.rotation.z = -Math.sin(a) * 0.42;
    leg.rotation.x = Math.cos(a) * 0.42;
    grp.add(leg);
  }

  // Mast & crossbar
  const mast = new THREE.Mesh(getCylGeo(ctx, 'tripod-mast', 0.032, 0.036, 2.55, 8), ctx.darkSteelMat);
  mast.position.set(0, 1.40, 0);
  mast.castShadow = ctx.castShadows;
  grp.add(mast);

  const bar = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
  bar.scale.set(0.95, 0.055, 0.055);
  bar.position.set(0, 2.68, 0);
  grp.add(bar);

  // Twin floodlight heads
  for (const fx of [-0.32, 0.32]) {
    const head = new THREE.Mesh(ctx.unitBoxGeo, ctx.darkSteelMat);
    head.scale.set(0.34, 0.26, 0.16);
    head.position.set(fx, 2.82, 0);
    head.rotation.x = 0.22;
    grp.add(head);

    const lens = new THREE.Mesh(ctx.unitBoxGeo, lensMat);
    lens.scale.set(0.28, 0.20, 0.03);
    lens.position.set(fx, 2.81, 0.08);
    lens.rotation.x = 0.22;
    grp.add(lens);
  }

  return grp;
}

export function buildFestivalOrShopPropGroup(
  pr: WorldPropSpec,
  ctx: FestivalPropBuildContext,
): THREE.Group | null {
  switch (pr.kind) {
    case 'kite_stall':
      return buildKiteStall(pr, ctx);
    case 'support_tent':
      return buildSupportTent(pr, ctx);
    case 'festival_flags':
      return buildFestivalFlags(ctx);
    case 'festival_banner':
      return buildFestivalBanner(pr, ctx);
    case 'festival_balloons':
      return buildFestivalBalloons(ctx);
    case 'festival_sign':
      return buildFestivalSign(ctx);
    case 'decorative_drums':
      return buildDecorativeDrums(pr, ctx);
    case 'speaker_stack':
      return buildSpeakerStack(ctx);
    case 'festival_table_chairs':
      return buildFestivalTableChairs(pr, ctx);
    case 'festival_gazebo':
      return buildFestivalGazebo(pr, ctx);
    case 'festival_barrier':
      return buildFestivalBarrier(pr, ctx);
    case 'decorative_lights':
      return buildDecorativeLights(ctx);
    case 'festival_spotlight':
      return buildFestivalSpotlight(ctx);
    default:
      return null;
  }
}
