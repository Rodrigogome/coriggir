import * as THREE from 'three';
import type { LineTierId } from './kiteLineTypes';

export interface TubinhoSpoolOptions {
  colorHex?: number;
  thicknessMm?: number;
  tier?: LineTierId;
  scale?: number;
  woundFillRatio?: number;
  plasticColorHex?: number;
  radialSegments?: number;
  disposables?: Array<{ dispose: () => void }>;
}

export interface TubinhoSpoolInstance {
  group: THREE.Group;
  woundGroup: THREE.Group;
  lineExitAnchor: THREE.Object3D;
  setWoundFillRatio: (ratio: number) => void;
  setLineStyle: (colorHex: number, thicknessMm?: number, tier?: LineTierId) => void;
  dispose: () => void;
}

function createThreadWindingMaps(
  baseColorHex: number,
  thicknessMm: number,
  tier: LineTierId,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');
  if (!ctx || !bCtx) return null;

  const col = new THREE.Color(baseColorHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Criss-cross spool winding strands: strand spacing scales with line thickness (mm)
  const pitch = Math.max(4, Math.round(3.6 + (thicknessMm - 0.25) * 10.5));
  const strandW = Math.max(1.2, pitch * 0.44);

  // Subtle horizontal fiber weave
  for (let y = 0; y < size; y += pitch) {
    const even = Math.floor(y / pitch) % 2 === 0;
    const highlight = tier === 'premium' ? 0.22 : tier === 'profissional' ? 0.18 : 0.14;
    ctx.strokeStyle = even
      ? `rgba(255,255,255,${highlight})`
      : `rgba(0,0,0,${highlight * 0.95})`;
    ctx.lineWidth = strandW;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + pitch * 0.45);
    ctx.stroke();

    bCtx.strokeStyle = even ? '#c8c8c8' : '#404040';
    bCtx.lineWidth = strandW;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(size, y + pitch * 0.45);
    bCtx.stroke();
  }

  // Opposite diagonal cross-winding layer characteristic of real machine-wound tubinhos
  for (let y = -size; y < size * 2; y += pitch * 2.1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = Math.max(1, strandW * 0.65);
    ctx.beginPath();
    ctx.moveTo(0, y + pitch * 1.4);
    ctx.lineTo(size, y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0,0,0,0.09)';
    ctx.beginPath();
    ctx.moveTo(0, y + pitch * 2.2);
    ctx.lineTo(size, y + pitch * 0.8);
    ctx.stroke();

    bCtx.strokeStyle = '#a8a8a8';
    bCtx.lineWidth = Math.max(1, strandW * 0.65);
    bCtx.beginPath();
    bCtx.moveTo(0, y + pitch * 1.4);
    bCtx.lineTo(size, y);
    bCtx.stroke();
  }

  // Fine cotton / cerol micro-speckles
  if (tier === 'intermediaria' || tier === 'profissional' || tier === 'premium') {
    const gritCount = tier === 'premium' ? 320 : tier === 'profissional' ? 210 : 120;
    for (let i = 0; i < gritCount; i++) {
      const gx = ((i * 73 + 19) % size);
      const gy = ((i * 137 + 41) % size);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.20)' : 'rgba(15,23,42,0.16)';
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 3.5);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 3.5);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function getTierPlasticTheme(tier: LineTierId, overridePlasticHex?: number): {
  bodyHex: number;
  rimHex: number;
  accentHex: number;
  roughness: number;
  metalness: number;
} {
  if (tier === 'premium') {
    return {
      bodyHex: overridePlasticHex ?? 0x111827,
      rimHex: 0xd97706,
      accentHex: 0xfacc15,
      roughness: 0.30,
      metalness: 0.32,
    };
  }
  if (tier === 'profissional') {
    return {
      bodyHex: overridePlasticHex ?? 0x1e293b,
      rimHex: 0x0f172a,
      accentHex: 0x38bdf8,
      roughness: 0.34,
      metalness: 0.22,
    };
  }
  if (tier === 'intermediaria') {
    return {
      bodyHex: overridePlasticHex ?? 0x263244,
      rimHex: 0x111827,
      accentHex: 0x22c55e,
      roughness: 0.38,
      metalness: 0.14,
    };
  }
  return {
    bodyHex: overridePlasticHex ?? 0x334155,
    rimHex: 0x182232,
    accentHex: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.08,
  };
}

/**
 * Shared 3D builder for a realistic Brazilian kite line spool ("Tubinho de Linha"):
 * - Natural tall cylindrical proportions with hollow molded inner tube and end collars
 * - Molded plastic top & bottom flanges with smooth beveled inner shoulders
 * - Diagonal crossed fiber-textured thread strictly contained between the plastic rims
 * - Dynamic wound volume driven by player stock / deployed line length & line gauge (mm)
 */
export function buildTubinhoSpool3D(opts: TubinhoSpoolOptions = {}): TubinhoSpoolInstance {
  const colorHex = opts.colorHex ?? 0x059669;
  const thicknessMm = opts.thicknessMm ?? 0.32;
  const tier = opts.tier ?? 'simples';
  const scale = opts.scale ?? 1.0;
  const radialSeg = opts.radialSegments ?? 28;
  const ownDisposables: Array<{ dispose: () => void }> = [];
  const register = <T extends { dispose: () => void }>(item: T): T => {
    ownDisposables.push(item);
    opts.disposables?.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'tubinho_de_linha';

  // Authentic Brazilian tubinho proportions: ~13.2cm tall, slim molded barrel, 5.4cm rim diameter
  const tubeHeight = 0.132;
  const coreRadius = 0.0112;
  const barrelRadius = 0.0132;
  const rimRadius = 0.0272;
  const rimHeight = 0.0068;
  const rimOffsetY = tubeHeight * 0.5 - rimHeight * 0.5;
  // Thread stays strictly between the tapered plastic shoulders, never covering either end
  const woundHeight = tubeHeight - rimHeight * 3.1;

  const theme = getTierPlasticTheme(tier, opts.plasticColorHex);

  const tubeMat = register(
    new THREE.MeshStandardMaterial({
      color: theme.bodyHex,
      roughness: theme.roughness,
      metalness: theme.metalness,
    }),
  );
  const rimMat = register(
    new THREE.MeshStandardMaterial({
      color: theme.rimHex,
      roughness: 0.28,
      metalness: tier === 'premium' ? 0.38 : 0.18,
    }),
  );
  const boreMat = register(
    new THREE.MeshStandardMaterial({
      color: 0x05080f,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const labelMat = register(
    new THREE.MeshStandardMaterial({
      color: theme.accentHex,
      roughness: 0.42,
      metalness: 0.14,
    }),
  );

  const initMaps = createThreadWindingMaps(colorHex, thicknessMm, tier);
  if (initMaps) register(initMaps.map);
  if (initMaps) register(initMaps.bumpMap);

  const threadMat = register(
    new THREE.MeshStandardMaterial({
      color: initMaps ? 0xffffff : colorHex,
      map: initMaps?.map ?? null,
      bumpMap: initMaps?.bumpMap ?? null,
      bumpScale: 0.0014,
      roughness: tier === 'premium' ? 0.50 : 0.64,
      metalness: tier === 'premium' ? 0.08 : 0.03,
    }),
  );

  // Full inner hollow tube extending cleanly past the wound core at both ends
  const coreGeo = register(new THREE.CylinderGeometry(coreRadius, coreRadius, tubeHeight, radialSeg));
  const coreMesh = new THREE.Mesh(coreGeo, tubeMat);
  group.add(coreMesh);

  // Exposed plastic spool barrel (visible when line runs low)
  const barrelGeo = register(
    new THREE.CylinderGeometry(barrelRadius, barrelRadius, tubeHeight - rimHeight * 0.5, radialSeg),
  );
  const barrelMesh = new THREE.Mesh(barrelGeo, tubeMat);
  group.add(barrelMesh);

  // Top & Bottom molded plastic flanges: outer rounded rim torus + disk flange + tapered collar + bore ring
  const flangeDiskGeo = register(
    new THREE.CylinderGeometry(rimRadius * 0.97, rimRadius * 0.97, rimHeight * 0.72, radialSeg),
  );
  const flangeLipGeo = register(new THREE.TorusGeometry(rimRadius * 0.96, 0.0018, 10, radialSeg));
  flangeLipGeo.rotateX(Math.PI / 2);

  const taperNeckGeo = register(
    new THREE.CylinderGeometry(rimRadius * 0.86, barrelRadius * 1.04, rimHeight * 0.95, radialSeg),
  );
  const endTipCollarGeo = register(
    new THREE.CylinderGeometry(coreRadius * 1.15, coreRadius * 1.15, 0.0032, radialSeg),
  );
  const boreGeo = register(new THREE.CylinderGeometry(coreRadius * 0.72, coreRadius * 0.72, 0.0022, 18));

  for (const sign of [-1, 1] as const) {
    const flange = new THREE.Mesh(flangeDiskGeo, rimMat);
    flange.position.y = sign * (rimOffsetY - 0.0015);
    group.add(flange);

    const lip = new THREE.Mesh(flangeLipGeo, rimMat);
    lip.position.y = sign * (rimOffsetY - 0.0015);
    group.add(lip);

    const taper = new THREE.Mesh(taperNeckGeo, tubeMat);
    taper.position.y = sign * (rimOffsetY - rimHeight * 1.05);
    if (sign < 0) taper.rotation.x = Math.PI;
    group.add(taper);

    // Molded end lip & open central bore at top/bottom tube opening
    const tipCollar = new THREE.Mesh(endTipCollarGeo, tubeMat);
    tipCollar.position.y = sign * (tubeHeight * 0.5 - 0.0008);
    group.add(tipCollar);

    const bore = new THREE.Mesh(boreGeo, boreMat);
    bore.position.y = sign * (tubeHeight * 0.5 + 0.0005);
    group.add(bore);
  }

  // Printed quality band / plastic collar just above bottom flange
  const bandGeo = register(
    new THREE.CylinderGeometry(barrelRadius * 1.045, barrelRadius * 1.045, 0.0065, radialSeg),
  );
  const bandMesh = new THREE.Mesh(bandGeo, labelMat);
  bandMesh.position.y = -rimOffsetY + rimHeight * 1.48;
  group.add(bandMesh);

  // Wound thread spool strictly contained between flanges, with gently crowned shoulders
  const woundGroup = new THREE.Group();
  const baseThreadRadius = 0.0252;
  const profilePoints = [
    new THREE.Vector2(barrelRadius * 0.98, -woundHeight * 0.5),
    new THREE.Vector2(baseThreadRadius * 0.965, -woundHeight * 0.46),
    new THREE.Vector2(baseThreadRadius, -woundHeight * 0.34),
    new THREE.Vector2(baseThreadRadius * 1.01, 0),
    new THREE.Vector2(baseThreadRadius, woundHeight * 0.34),
    new THREE.Vector2(baseThreadRadius * 0.965, woundHeight * 0.46),
    new THREE.Vector2(barrelRadius * 0.98, woundHeight * 0.5),
  ];
  const threadGeo = register(new THREE.LatheGeometry(profilePoints, radialSeg));
  const threadMesh = new THREE.Mesh(threadGeo, threadMat);
  woundGroup.add(threadMesh);

  // Subtle wound strand groove rings along thread body
  const ridgeGeo = register(new THREE.TorusGeometry(baseThreadRadius * 1.006, 0.00055, 6, radialSeg));
  ridgeGeo.rotateX(Math.PI / 2);
  for (let i = -2; i <= 2; i++) {
    const r = new THREE.Mesh(ridgeGeo, threadMat);
    r.position.y = i * (woundHeight * 0.14);
    woundGroup.add(r);
  }

  group.add(woundGroup);

  const lineExitAnchor = new THREE.Object3D();
  lineExitAnchor.position.set(0, woundHeight * 0.22, -baseThreadRadius * 1.02);
  group.add(lineExitAnchor);

  let curThicknessMm = thicknessMm;
  let curFillRatio = opts.woundFillRatio ?? 0.92;
  let curColorHex = colorHex;
  let curTier: LineTierId = tier;
  let activeMap = initMaps?.map ?? null;
  let activeBumpMap = initMaps?.bumpMap ?? null;

  const applyWoundScale = () => {
    const clampedFill = Math.max(0.01, Math.min(1, curFillRatio));
    const gaugeFactor = Math.max(0.94, Math.min(1.05, 0.95 + (curThicknessMm - 0.28) * 0.42));
    // Radial scale cleanly seats from empty barrel (~0.52) up to inside flange (~0.98)
    const radialScale = Math.min(0.99, (0.52 + 0.45 * clampedFill) * gaugeFactor);
    woundGroup.visible = curFillRatio > 0.001;
    woundGroup.scale.set(radialScale, 1, radialScale);
    lineExitAnchor.position.z = -baseThreadRadius * radialScale * 1.02;
  };

  applyWoundScale();
  group.scale.setScalar(scale);

  return {
    group,
    woundGroup,
    lineExitAnchor,
    setWoundFillRatio: (ratio: number) => {
      curFillRatio = ratio;
      applyWoundScale();
    },
    setLineStyle: (nextColorHex: number, nextThicknessMm?: number, nextTier?: LineTierId) => {
      const nextThick = nextThicknessMm ?? curThicknessMm;
      const resolvedTier = nextTier ?? curTier;
      const needsMapUpdate =
        nextColorHex !== curColorHex ||
        Math.abs(nextThick - curThicknessMm) > 0.015 ||
        resolvedTier !== curTier;

      curColorHex = nextColorHex;
      curThicknessMm = nextThick;
      curTier = resolvedTier;

      if (needsMapUpdate) {
        const nextMaps = createThreadWindingMaps(nextColorHex, nextThick, resolvedTier);
        if (nextMaps) {
          activeMap?.dispose();
          activeBumpMap?.dispose();
          activeMap = nextMaps.map;
          activeBumpMap = nextMaps.bumpMap;
          threadMat.map = nextMaps.map;
          threadMat.bumpMap = nextMaps.bumpMap;
          threadMat.color.setHex(0xffffff);
          threadMat.roughness = resolvedTier === 'premium' ? 0.50 : 0.64;
          threadMat.metalness = resolvedTier === 'premium' ? 0.08 : 0.03;
          threadMat.needsUpdate = true;
        } else {
          threadMat.color.setHex(nextColorHex);
        }
      }

      if (nextTier) {
        const nextTheme = getTierPlasticTheme(nextTier, opts.plasticColorHex);
        tubeMat.color.setHex(nextTheme.bodyHex);
        tubeMat.roughness = nextTheme.roughness;
        tubeMat.metalness = nextTheme.metalness;
        rimMat.color.setHex(nextTheme.rimHex);
        rimMat.metalness = nextTier === 'premium' ? 0.38 : 0.18;
        labelMat.color.setHex(nextTheme.accentHex);
      }
      applyWoundScale();
    },
    dispose: () => {
      activeMap?.dispose();
      activeBumpMap?.dispose();
      ownDisposables.forEach((d) => d.dispose());
    },
  };
}
