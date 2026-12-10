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

function createThreadWindingTexture(baseColorHex: number, thicknessMm: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const col = new THREE.Color(baseColorHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 128, 128);

  // Spacing scales subtly with mm line thickness so thicker lines show slightly bolder strands
  const pitch = Math.max(3, Math.round(2.5 + (thicknessMm - 0.25) * 6.5));
  for (let y = 0; y < 128; y += pitch) {
    const shade = (y / pitch) % 2 === 0 ? 0.14 : -0.14;
    ctx.strokeStyle =
      shade > 0 ? `rgba(255,255,255,${shade})` : `rgba(0,0,0,${-shade})`;
    ctx.lineWidth = Math.max(1, pitch * 0.45);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + pitch * 0.6);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared 3D builder for a realistic Brazilian kite line spool ("Tubinho de Linha"):
 * - Central cylindrical core with hollow bore caps
 * - Exposed top & bottom molded plastic flange rims
 * - Textured wound line strictly contained between the rims without covering tube ends
 * - Dynamic thread volume & visual thickness compatible with line tier and mm gauge
 */
export function buildTubinhoSpool3D(opts: TubinhoSpoolOptions = {}): TubinhoSpoolInstance {
  const colorHex = opts.colorHex ?? 0x059669;
  const thicknessMm = opts.thicknessMm ?? 0.32;
  const tier = opts.tier ?? 'simples';
  const scale = opts.scale ?? 1.0;
  const radialSeg = opts.radialSegments ?? 24;
  const ownDisposables: Array<{ dispose: () => void }> = [];
  const register = <T extends { dispose: () => void }>(item: T): T => {
    ownDisposables.push(item);
    opts.disposables?.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'tubinho_de_linha';

  const tubeHeight = 0.136;
  const coreRadius = 0.0145;
  const rimRadius = 0.0315;
  const rimHeight = 0.0085;
  const rimOffsetY = tubeHeight * 0.5 - rimHeight * 0.5;
  const woundHeight = tubeHeight - rimHeight * 2.45; // Leaves clean plastic shoulders exposed at both ends

  const plasticColor =
    opts.plasticColorHex ??
    (tier === 'premium'
      ? 0x0f172a
      : tier === 'profissional'
      ? 0x1e293b
      : 0x334155);

  const tubeMat = register(
    new THREE.MeshStandardMaterial({
      color: plasticColor,
      roughness: 0.42,
      metalness: tier === 'premium' ? 0.34 : 0.18,
    }),
  );
  const rimMat = register(
    new THREE.MeshStandardMaterial({
      color: tier === 'premium' ? 0xfacc15 : 0x0b1220,
      roughness: 0.32,
      metalness: tier === 'premium' ? 0.42 : 0.25,
    }),
  );
  const boreMat = register(
    new THREE.MeshStandardMaterial({
      color: 0x05080f,
      roughness: 0.85,
      metalness: 0.05,
    }),
  );
  const threadTex = createThreadWindingTexture(colorHex, thicknessMm);
  if (threadTex) register(threadTex);
  const threadMat = register(
    new THREE.MeshStandardMaterial({
      color: threadTex ? 0xffffff : colorHex,
      map: threadTex,
      roughness: 0.62,
      metalness: 0.04,
    }),
  );
  const labelMat = register(
    new THREE.MeshStandardMaterial({
      color: tier === 'premium' ? 0xfacc15 : tier === 'profissional' ? 0x38bdf8 : 0xe2e8f0,
      roughness: 0.45,
      metalness: 0.12,
    }),
  );

  // Central cylindrical tube core extending full height (ends stay visible beyond wound line)
  const coreGeo = register(new THREE.CylinderGeometry(coreRadius, coreRadius, tubeHeight, radialSeg));
  const coreMesh = new THREE.Mesh(coreGeo, tubeMat);
  group.add(coreMesh);

  // Exposed plastic inner sleeves just inside the rims
  const shoulderGeo = register(
    new THREE.CylinderGeometry(coreRadius * 1.18, coreRadius * 1.18, tubeHeight - rimHeight * 0.4, radialSeg),
  );
  const shoulderMesh = new THREE.Mesh(shoulderGeo, tubeMat);
  group.add(shoulderMesh);

  // Top & Bottom molded flange rims + hollow bore caps
  const rimGeo = register(new THREE.CylinderGeometry(rimRadius, rimRadius, rimHeight, radialSeg));
  const innerRimGeo = register(
    new THREE.CylinderGeometry(rimRadius * 0.92, coreRadius * 1.18, rimHeight * 0.65, radialSeg),
  );
  const boreGeo = register(new THREE.CylinderGeometry(coreRadius * 0.72, coreRadius * 0.72, 0.002, 16));

  for (const sign of [-1, 1] as const) {
    const cap = new THREE.Mesh(rimGeo, rimMat);
    cap.position.y = sign * rimOffsetY;
    group.add(cap);

    const taper = new THREE.Mesh(innerRimGeo, tubeMat);
    taper.position.y = sign * (rimOffsetY - rimHeight * 0.65);
    if (sign < 0) taper.rotation.x = Math.PI;
    group.add(taper);

    const bore = new THREE.Mesh(boreGeo, boreMat);
    bore.position.y = sign * (tubeHeight * 0.5 + 0.0004);
    group.add(bore);
  }

  // Subtle decorative plastic collar ring near bottom rim
  const bandGeo = register(
    new THREE.CylinderGeometry(coreRadius * 1.24, coreRadius * 1.24, 0.011, radialSeg),
  );
  const bandMesh = new THREE.Mesh(bandGeo, labelMat);
  bandMesh.position.y = -rimOffsetY + rimHeight * 1.15;
  group.add(bandMesh);

  // Wound thread cylinder strictly inside rims; radial scale responds to woundFillRatio + gauge thickness
  const woundGroup = new THREE.Group();
  const baseThreadRadius = 0.0292;
  const threadGeo = register(
    new THREE.CylinderGeometry(baseThreadRadius, baseThreadRadius, woundHeight, radialSeg),
  );
  const threadMesh = new THREE.Mesh(threadGeo, threadMat);
  woundGroup.add(threadMesh);

  // Crisp wound cord ridge rings strictly within wound span
  const ridgeGeo = register(new THREE.TorusGeometry(baseThreadRadius * 1.012, 0.0009, 6, radialSeg));
  ridgeGeo.rotateX(Math.PI / 2);
  for (let i = -3; i <= 3; i++) {
    const r = new THREE.Mesh(ridgeGeo, threadMat);
    r.position.y = i * (woundHeight * 0.12);
    woundGroup.add(r);
  }

  group.add(woundGroup);

  const lineExitAnchor = new THREE.Object3D();
  lineExitAnchor.position.set(0, woundHeight * 0.25, -baseThreadRadius * 1.02);
  group.add(lineExitAnchor);

  let curThicknessMm = thicknessMm;
  let curFillRatio = opts.woundFillRatio ?? 0.86;
  let curColorHex = colorHex;
  let activeTex = threadTex;

  const applyWoundScale = () => {
    const clampedFill = Math.max(0.05, Math.min(1, curFillRatio));
    const gaugeFactor = Math.max(0.92, Math.min(1.06, 0.94 + (curThicknessMm - 0.28) * 0.45));
    const radialScale = (0.58 + 0.40 * clampedFill) * gaugeFactor;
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
      const colorChanged = nextColorHex !== curColorHex || Math.abs(nextThick - curThicknessMm) > 0.02;
      curColorHex = nextColorHex;
      curThicknessMm = nextThick;
      if (colorChanged) {
        const nextTex = createThreadWindingTexture(nextColorHex, nextThick);
        if (nextTex) {
          activeTex?.dispose();
          activeTex = nextTex;
          threadMat.map = nextTex;
          threadMat.color.setHex(0xffffff);
          threadMat.needsUpdate = true;
        } else {
          threadMat.color.setHex(nextColorHex);
        }
      }
      if (nextTier) {
        rimMat.color.setHex(nextTier === 'premium' ? 0xfacc15 : 0x0b1220);
        labelMat.color.setHex(
          nextTier === 'premium' ? 0xfacc15 : nextTier === 'profissional' ? 0x38bdf8 : 0xe2e8f0,
        );
      }
      applyWoundScale();
    },
    dispose: () => {
      activeTex?.dispose();
      ownDisposables.forEach((d) => d.dispose());
    },
  };
}
