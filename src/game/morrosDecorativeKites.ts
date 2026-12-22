import * as THREE from 'three';
import { kiteHasRabiola } from './kiteInventory.ts';
import { createDelicateThreadMaterial, type DelicateThreadMaterial } from './kiteLine.ts';
import { buildBrazilianKite, type BrazilianKiteInstance } from './kiteModel.ts';
import { evaluateWindFieldAt } from './kitePhysics.ts';
import type {
  DecorativeSnaggedKiteSpec,
  PoleSpec,
  TreeSpec,
  WireLinkSpec,
} from './types';

function hashUInt(n: number): number {
  let x = (n + 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function pseudoRand(seed: number): number {
  return (hashUInt(seed) % 100000) / 100000;
}

interface HangingRibbonNode {
  mesh: THREE.Mesh;
  baseRotX: number;
  baseRotY: number;
  baseRotZ: number;
  phase: number;
  flutterAmp: number;
}

interface HangingTailSegment {
  pivot: THREE.Group;
  depthFactor: number; // 0.35 near wrap -> 1.0 near tip
  curRoll: number;
  curPitch: number;
  velRoll: number;
  velPitch: number;
  ribbons: HangingRibbonNode[];
}

interface AnimatedDecorativeKite {
  spec: DecorativeSnaggedKiteSpec;
  anchorGroup: THREE.Group;
  kitePivot: THREE.Group;
  kiteInstance: BrazilianKiteInstance;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  basePitch: number;
  baseYaw: number;
  baseRoll: number;
  // Inertia-damped wind sway state on kite body
  curRoll: number;
  curPitch: number;
  curYaw: number;
  velRoll: number;
  velPitch: number;
  velYaw: number;
  phase: number;
  freqScale: number;
  swayScale: number;
  tailSegments: HangingTailSegment[];
  frameCounter: number;
}

interface ResolvedAnchor {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
}

const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpTangent = new THREE.Vector3();
const _tmpWorldWind = new THREE.Vector3();
const _tmpLocalWind = new THREE.Vector3();
const _tmpInvQuat = new THREE.Quaternion();

function createCurledRibbonGeo(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(0.017, 1.0, 1, 3);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    const drop = 0.5 - py; // 0 at knot -> 1 at tip
    const px = pos.getX(i);
    const curlX = Math.sin(drop * 4.5) * 0.02 * drop;
    const curlZ = Math.cos(drop * 3.8) * 0.019 * drop;
    pos.setXYZ(i, px + curlX, -drop, curlZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function resolveLiveAnchor(
  spec: DecorativeSnaggedKiteSpec,
  poleById: Map<string, PoleSpec>,
  wireById: Map<string, WireLinkSpec>,
  treeById: Map<string, TreeSpec>,
  surfaceHeightAt: (x: number, z: number) => number,
): ResolvedAnchor {
  // 1. Live wire span anchor (follows pole edits in F10!)
  if (spec.host === 'wire' && spec.hostId) {
    const wl = wireById.get(spec.hostId);
    if (wl) {
      const pA = poleById.get(wl.fromPoleId);
      const pB = poleById.get(wl.toPoleId);
      if (pA && pB) {
        const offset = spec.wireOffset ?? 0.58;
        const t = Math.max(0.06, Math.min(0.94, spec.wireT ?? 0.5));
        const axDir = Math.cos(pA.rotationY);
        const azDir = -Math.sin(pA.rotationY);
        const bxDir = Math.cos(pB.rotationY);
        const bzDir = -Math.sin(pB.rotationY);
        const signB = axDir * bxDir + azDir * bzDir >= 0 ? 1 : -1;
        const ay = (pA.baseY ?? surfaceHeightAt(pA.x, pA.z)) + 8.22;
        const by = (pB.baseY ?? surfaceHeightAt(pB.x, pB.z)) + 8.22;
        const sx = pA.x + axDir * offset;
        const sz = pA.z + azDir * offset;
        const ex = pB.x + bxDir * offset * signB;
        const ez = pB.z + bzDir * offset * signB;
        const mx = (sx + ex) * 0.5;
        const my = (ay + by) * 0.5 - (0.52 + Math.abs(offset) * 0.1);
        const mz = (sz + ez) * 0.5;
        const omt = 1 - t;
        const px = omt * omt * sx + 2 * omt * t * mx + t * t * ex;
        const py = omt * omt * ay + 2 * omt * t * my + t * t * by;
        const pz = omt * omt * sz + 2 * omt * t * mz + t * t * ez;
        const tx = 2 * omt * (mx - sx) + 2 * t * (ex - mx);
        const ty = 2 * omt * (my - ay) + 2 * t * (by - my);
        const tz = 2 * omt * (mz - sz) + 2 * t * (ez - mz);
        const len = Math.hypot(tx, ty, tz) || 1;
        return { x: px, y: py, z: pz, tx: tx / len, ty: ty / len, tz: tz / len };
      }
    }
  }

  // 2. Live pole crossarm anchor
  if (spec.host === 'pole' && spec.hostId) {
    const p = poleById.get(spec.hostId);
    if (p) {
      const py = p.baseY ?? surfaceHeightAt(p.x, p.z);
      const ox = spec.localOffsetX ?? 0.52;
      const oy = spec.localOffsetY ?? 8.18;
      const oz = spec.localOffsetZ ?? 0;
      const cosY = Math.cos(p.rotationY);
      const sinY = Math.sin(p.rotationY);
      return {
        x: p.x + ox,
        y: py + oy,
        z: p.z + oz,
        tx: spec.tangentX ?? cosY,
        ty: spec.tangentY ?? 0,
        tz: spec.tangentZ ?? -sinY,
      };
    }
  }

  // 3. Live tree branch anchor
  if (spec.host === 'tree' && spec.hostId) {
    const tr = treeById.get(spec.hostId);
    if (tr) {
      const ty = tr.baseY ?? surfaceHeightAt(tr.x, tr.z);
      const ox = spec.localOffsetX ?? 1.2;
      const oy = spec.localOffsetY ?? 3.1 * tr.scale;
      const oz = spec.localOffsetZ ?? 0.4;
      const tl = Math.hypot(spec.tangentX ?? ox, spec.tangentY ?? 0.15, spec.tangentZ ?? oz) || 1;
      return {
        x: tr.x + ox,
        y: ty + oy,
        z: tr.z + oz,
        tx: (spec.tangentX ?? ox) / tl,
        ty: (spec.tangentY ?? 0.15) / tl,
        tz: (spec.tangentZ ?? oz) / tl,
      };
    }
  }

  // Fallback to stored absolute world position
  const fl = Math.hypot(spec.tangentX ?? 1, spec.tangentY ?? 0, spec.tangentZ ?? 0) || 1;
  return {
    x: spec.x,
    y: spec.y,
    z: spec.z,
    tx: (spec.tangentX ?? 1) / fl,
    ty: (spec.tangentY ?? 0) / fl,
    tz: (spec.tangentZ ?? 0) / fl,
  };
}

/**
 * Manages purely decorative snagged kites on wires, poles, and trees in Morros e Estrada de Terra.
 * Strictly visual/scenic: never registers in bot, cruzo, aparo, or embolada physics systems!
 */
export class DecorativeSnaggedKitesManager {
  public readonly root = new THREE.Group();
  private readonly items: AnimatedDecorativeKite[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly sharedRibbonGeo: THREE.PlaneGeometry;
  private readonly cordMat: DelicateThreadMaterial;
  private readonly ribbonMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly isLowEnd: boolean;

  constructor(
    specs: readonly DecorativeSnaggedKiteSpec[],
    poles: readonly PoleSpec[],
    wireLinks: readonly WireLinkSpec[],
    trees: readonly TreeSpec[],
    surfaceHeightAt: (x: number, z: number) => number,
    options: { maxAnisotropy?: number; castShadows?: boolean; isSoftwareGl?: boolean } = {},
  ) {
    this.root.name = 'morros-decorative-snagged-kites';
    this.isLowEnd = Boolean(options.isSoftwareGl);
    this.sharedRibbonGeo = createCurledRibbonGeo();
    this.cordMat = createDelicateThreadMaterial({
      color: 0xcfd6df,
      opacity: 0.5,
      nearAlpha: 0.18,
      farAlpha: 0.036,
      attenRate: 0.095,
      enableVibration: false,
    });
    this.disposables.push(this.sharedRibbonGeo, this.cordMat);

    const poleById = new Map(poles.map((p) => [p.id, p]));
    const wireById = new Map(wireLinks.map((w) => [w.id, w]));
    const treeById = new Map(trees.map((t) => [t.id, t]));
    const maxAniso = options.maxAnisotropy ?? 4;

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const anchor = resolveLiveAnchor(spec, poleById, wireById, treeById, surfaceHeightAt);
      const item = this.buildSingleSnaggedKite(spec, anchor, maxAniso, Boolean(options.castShadows));
      this.items.push(item);
      this.root.add(item.anchorGroup);
    }
  }

  private getRibbonMaterial(hex: string): THREE.MeshStandardMaterial {
    const key = hex.toLowerCase();
    const cached = this.ribbonMatCache.get(key);
    if (cached) return cached;
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      roughness: 0.52,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    this.ribbonMatCache.set(key, mat);
    this.disposables.push(mat);
    return mat;
  }

  private buildSingleSnaggedKite(
    spec: DecorativeSnaggedKiteSpec,
    anchor: ResolvedAnchor,
    maxAnisotropy: number,
    castShadow: boolean,
  ): AnimatedDecorativeKite {
    const anchorGroup = new THREE.Group();
    anchorGroup.position.set(anchor.x, anchor.y, anchor.z);

    // Local basis aligned to the wire or tree branch tangent so wrapped coils hug it tightly
    _tmpTangent.set(anchor.tx, anchor.ty, anchor.tz).normalize();
    const sideAxis = new THREE.Vector3().crossVectors(_tmpTangent, _upAxis);
    if (sideAxis.lengthSq() < 0.001) {
      sideAxis.set(1, 0, 0);
    } else {
      sideAxis.normalize();
    }
    const normalAxis = new THREE.Vector3().crossVectors(sideAxis, _tmpTangent).normalize();

    // Real game kite model (preserves exact silk, sticks, proportions & shaders!)
    const kitePivot = new THREE.Group();
    kitePivot.rotation.order = 'YXZ';
    kitePivot.rotation.set(spec.pitchAngle, spec.yawAngle, spec.tiltAngle);
    // Offset slightly downward/beside the snag point so the kite frame leans naturally off the wire/branch
    const hangDrop = spec.host === 'wire' ? -0.14 : -0.1;
    kitePivot.position.set(0, hangDrop, 0);

    const kiteInstance = buildBrazilianKite({
      scale: spec.scale,
      maxAnisotropy,
      castShadow: castShadow && !this.isLowEnd,
      customization: spec.customization,
    });
    this.disposables.push(kiteInstance);

    // Anchor the kite near its bridle/upper shoulder so it swings realistically from where it got caught
    const mountOffsetY = (0.04 + (pseudoRand(spec.seed + 3) - 0.5) * 0.18) * spec.scale;
    kiteInstance.group.position.set(
      (pseudoRand(spec.seed + 5) - 0.5) * 0.1 * spec.scale,
      mountOffsetY,
      0.02 * spec.scale,
    );
    kitePivot.add(kiteInstance.group);
    anchorGroup.add(kitePivot);

    // Build authentic coiled & draped rabiola ONLY if the kite model supports a rabiola!
    const tailSegments: HangingTailSegment[] = [];
    const allowRabiola = kiteHasRabiola(spec.modelId) && spec.rabiolaMeters > 0.2;

    if (allowRabiola) {
      const palette =
        spec.rabiolaPalette && spec.rabiolaPalette.length > 0
          ? spec.rabiolaPalette
          : ['#f8fafc', '#111827'];
      const wrapRadius = spec.host === 'tree' ? 0.055 : spec.host === 'pole' ? 0.045 : 0.016;
      const coilSpan = spec.host === 'tree' ? 0.42 : spec.host === 'pole' ? 0.28 : 0.34;
      const coilTurns = spec.host === 'tree' ? 2.5 : 2.0;

      // A) Static wrapped helical cord tightly coiled around the wire/branch (NEVER detaches!)
      const coilPts: THREE.Vector3[] = [];
      const coilSteps = 24;
      for (let s = 0; s <= coilSteps; s++) {
        const u = s / coilSteps;
        const angle = u * Math.PI * 2 * coilTurns + spec.seed * 0.23;
        const along = (u - 0.5) * coilSpan;
        const r = wrapRadius * (0.9 + 0.16 * Math.sin(u * Math.PI * 3));
        coilPts.push(
          new THREE.Vector3(
            _tmpTangent.x * along + sideAxis.x * Math.cos(angle) * r + normalAxis.x * Math.sin(angle) * r,
            _tmpTangent.y * along + sideAxis.y * Math.cos(angle) * r + normalAxis.y * Math.sin(angle) * r,
            _tmpTangent.z * along + sideAxis.z * Math.cos(angle) * r + normalAxis.z * Math.sin(angle) * r,
          ),
        );
      }
      const coilGeo = new THREE.BufferGeometry().setFromPoints(coilPts);
      this.disposables.push(coilGeo);
      anchorGroup.add(new THREE.Line(coilGeo, this.cordMat));

      // Small wrapped ribbons tucked directly into the wire/branch coil
      const wrapRibbonCount = 2;
      for (let wr = 0; wr < wrapRibbonCount; wr++) {
        const idx = Math.floor(((wr + 0.5) / wrapRibbonCount) * (coilPts.length - 1));
        const cp = coilPts[idx];
        const rMat = this.getRibbonMaterial(palette[wr % palette.length]);
        const rMesh = new THREE.Mesh(this.sharedRibbonGeo, rMat);
        rMesh.position.copy(cp);
        rMesh.scale.set(0.88, 0.22 + pseudoRand(spec.seed + 20 + wr) * 0.08, 1);
        rMesh.rotation.set(
          (pseudoRand(spec.seed + 30 + wr) - 0.5) * 0.5,
          pseudoRand(spec.seed + 40 + wr) * Math.PI * 2,
          (pseudoRand(spec.seed + 50 + wr) - 0.5) * 0.6,
        );
        anchorGroup.add(rMesh);
      }

      // B) Optional secondary catch point draped cleanly along the wire/branch in a natural sag loop!
      const secOff = spec.secondaryWrapOffset ?? 0;
      if (Math.abs(secOff) > 0.25) {
        const catPts: THREE.Vector3[] = [];
        const catSteps = 16;
        const startX = _tmpTangent.x * (coilSpan * 0.45 * Math.sign(secOff));
        const startY = _tmpTangent.y * (coilSpan * 0.45 * Math.sign(secOff));
        const startZ = _tmpTangent.z * (coilSpan * 0.45 * Math.sign(secOff));
        const endX = _tmpTangent.x * secOff;
        const endY = _tmpTangent.y * secOff;
        const endZ = _tmpTangent.z * secOff;
        const sagDepth = 0.28 + Math.abs(secOff) * 0.26;
        for (let k = 0; k <= catSteps; k++) {
          const u = k / catSteps;
          const sag = Math.sin(u * Math.PI) * sagDepth;
          catPts.push(
            new THREE.Vector3(
              startX + (endX - startX) * u,
              startY + (endY - startY) * u - sag,
              startZ + (endZ - startZ) * u + Math.sin(u * Math.PI * 2 + spec.seed) * 0.04,
            ),
          );
        }
        const catGeo = new THREE.BufferGeometry().setFromPoints(catPts);
        this.disposables.push(catGeo);
        anchorGroup.add(new THREE.Line(catGeo, this.cordMat));

        // Add 3 small ribbons dangling from the draped catenary cord
        for (let dr = 0; dr < 3; dr++) {
          const p = catPts[Math.floor(((dr + 1) / 4) * catSteps)];
          const rMat = this.getRibbonMaterial(palette[(dr + 1) % palette.length]);
          const rMesh = new THREE.Mesh(this.sharedRibbonGeo, rMat);
          rMesh.position.copy(p);
          rMesh.scale.set(0.88, 0.24 + pseudoRand(spec.seed + 70 + dr) * 0.1, 1);
          rMesh.rotation.set(0.1, pseudoRand(spec.seed + 80 + dr) * Math.PI * 2, (dr - 1) * 0.15);
          anchorGroup.add(rMesh);
        }

        // Secondary tight catch coil around wire/branch at end of catenary
        const secCoilPts: THREE.Vector3[] = [];
        for (let sc = 0; sc <= 14; sc++) {
          const u = sc / 14;
          const a = u * Math.PI * 2 * 1.5;
          const al = secOff + (u - 0.5) * 0.14;
          secCoilPts.push(
            new THREE.Vector3(
              _tmpTangent.x * al + sideAxis.x * Math.cos(a) * wrapRadius + normalAxis.x * Math.sin(a) * wrapRadius,
              _tmpTangent.y * al + sideAxis.y * Math.cos(a) * wrapRadius + normalAxis.y * Math.sin(a) * wrapRadius,
              _tmpTangent.z * al + sideAxis.z * Math.cos(a) * wrapRadius + normalAxis.z * Math.sin(a) * wrapRadius,
            ),
          );
        }
        const secCoilGeo = new THREE.BufferGeometry().setFromPoints(secCoilPts);
        this.disposables.push(secCoilGeo);
        anchorGroup.add(new THREE.Line(secCoilGeo, this.cordMat));
      }

      // C) Articulated hanging rabiola tail (3 chained pivot segments for smooth wave physics!)
      const totalHangLen = Math.min(4.6, Math.max(1.8, spec.rabiolaMeters * 0.62));
      const segCount = 3;
      const segLen = totalHangLen / segCount;
      let parentNode: THREE.Group = anchorGroup;
      const ribbonsPerSeg = this.isLowEnd ? 3 : 4;

      for (let s = 0; s < segCount; s++) {
        const segPivot = new THREE.Group();
        if (s === 0) {
          segPivot.position.set(
            _tmpTangent.x * (coilSpan * 0.18),
            -0.02,
            _tmpTangent.z * (coilSpan * 0.18),
          );
        } else {
          segPivot.position.set(0, -segLen, 0);
        }

        const segCurvePts: THREE.Vector3[] = [];
        const sub = 6;
        const curveSign = (s + spec.seed) % 2 === 0 ? 1 : -1;
        for (let k = 0; k <= sub; k++) {
          const u = k / sub;
          segCurvePts.push(
            new THREE.Vector3(
              Math.sin(u * Math.PI) * 0.045 * curveSign,
              -u * segLen,
              Math.sin(u * Math.PI * 1.4 + s) * 0.035,
            ),
          );
        }
        const segGeo = new THREE.BufferGeometry().setFromPoints(segCurvePts);
        this.disposables.push(segGeo);
        segPivot.add(new THREE.Line(segGeo, this.cordMat));

        const ribbons: HangingRibbonNode[] = [];
        for (let r = 0; r < ribbonsPerSeg; r++) {
          const frac = (r + 0.5) / ribbonsPerSeg;
          const rMat = this.getRibbonMaterial(palette[(s * ribbonsPerSeg + r) % palette.length]);
          const rMesh = new THREE.Mesh(this.sharedRibbonGeo, rMat);
          const ry = -frac * segLen;
          const rx = Math.sin(frac * Math.PI) * 0.045 * curveSign;
          const rz = Math.sin(frac * Math.PI * 1.4 + s) * 0.035;
          rMesh.position.set(rx, ry, rz);
          const stripLen = 0.28 + pseudoRand(spec.seed + s * 19 + r * 7) * 0.18;
          rMesh.scale.set(0.9, stripLen, 1.0);
          const brx = (pseudoRand(spec.seed + s * 13 + r * 3) - 0.5) * 0.18;
          const bry = pseudoRand(spec.seed + s * 23 + r * 11) * Math.PI * 2;
          const brz = (pseudoRand(spec.seed + s * 17 + r * 5) - 0.5) * 0.28;
          rMesh.rotation.set(brx, bry, brz);
          segPivot.add(rMesh);
          ribbons.push({
            mesh: rMesh,
            baseRotX: brx,
            baseRotY: bry,
            baseRotZ: brz,
            phase: spec.seed * 0.37 + s * 1.2 + r * 0.9,
            flutterAmp: 0.18 + (s / segCount) * 0.2 + pseudoRand(spec.seed + r) * 0.14,
          });
        }

        parentNode.add(segPivot);
        tailSegments.push({
          pivot: segPivot,
          depthFactor: 0.42 + (s / Math.max(1, segCount - 1)) * 0.58,
          curRoll: 0,
          curPitch: 0,
          velRoll: 0,
          velPitch: 0,
          ribbons,
        });
        parentNode = segPivot;
      }
    }

    return {
      spec,
      anchorGroup,
      kitePivot,
      kiteInstance,
      anchorX: anchor.x,
      anchorY: anchor.y,
      anchorZ: anchor.z,
      basePitch: spec.pitchAngle,
      baseYaw: spec.yawAngle,
      baseRoll: spec.tiltAngle,
      curRoll: 0,
      curPitch: 0,
      curYaw: 0,
      velRoll: 0,
      velPitch: 0,
      velYaw: 0,
      phase: (spec.seed % 628) * 0.01,
      freqScale: 0.78 + pseudoRand(spec.seed + 11) * 0.48,
      swayScale: 0.8 + pseudoRand(spec.seed + 15) * 0.45,
      tailSegments,
      frameCounter: spec.seed & 3,
    };
  }

  public getCount(): number {
    return this.items.length;
  }

  public update(dt: number, elapsedTime: number, focusX: number, focusZ: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const maxAnimDist = this.isLowEnd ? 115 : 210;
    const medAnimDist = this.isLowEnd ? 55 : 95;

    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i];
      const dist = Math.hypot(item.anchorX - focusX, item.anchorZ - focusZ);
      if (dist > maxAnimDist) continue;

      // Throttle medium-distance kites to every 2nd frame for smooth mobile/PC perf
      item.frameCounter = (item.frameCounter + 1) & 3;
      const isMed = dist > medAnimDist;
      if (isMed && (item.frameCounter & 1) !== 0) continue;
      const stepDt = isMed ? safeDt * 2.0 : safeDt;

      // Evaluate real world wind field at the snagged kite's exact position
      const wind = evaluateWindFieldAt(item.anchorX, item.anchorZ, elapsedTime);
      const windMag = Math.hypot(wind.windX, wind.windZ);
      const windStrength = Math.max(0.18, Math.min(1.65, windMag / 7.5));
      const wDirX = windMag > 0.01 ? wind.windX / windMag : 0.7;
      const wDirZ = windMag > 0.01 ? wind.windZ / windMag : 0.7;

      // Smooth multi-frequency gust wave unique to each kite
      const t = elapsedTime * item.freqScale + item.phase;
      const gust =
        0.55 +
        0.28 * Math.sin(t * 1.15) +
        0.17 * Math.cos(t * 2.35 + item.phase * 0.7);
      const swayMag = windStrength * gust * item.swayScale;

      // Transform world wind vector into this kite's anchor local space so every kite & rabiola
      // responds coherently to the SAME world wind direction regardless of wire/branch orientation.
      _tmpInvQuat.copy(item.anchorGroup.quaternion).invert();
      _tmpWorldWind.set(wDirX, 0, wDirZ);
      _tmpLocalWind.copy(_tmpWorldWind).applyQuaternion(_tmpInvQuat);

      // Target kite oscillation around its snag point (tensioned, leaning with the wind!)
      const windLeanRoll = -_tmpLocalWind.x * windStrength * 0.16;
      const windLeanPitch = _tmpLocalWind.z * windStrength * 0.16;
      const targetRoll =
        (Math.sin(t * 1.65) * 0.12 + Math.sin(t * 3.1 + 0.8) * 0.04) * swayMag +
        windLeanRoll;
      const targetPitch =
        (Math.cos(t * 1.35 + 0.4) * 0.09 + Math.sin(t * 2.6) * 0.028) * swayMag +
        windLeanPitch;
      const targetYaw =
        Math.sin(t * 0.92 + 1.1) * 0.09 * swayMag +
        _tmpLocalWind.x * 0.08 * windStrength;

      // Second-order damped spring physics for real inertia & zero jitter
      const stiffness = 14.0;
      const damping = 5.2;
      item.velRoll += ((targetRoll - item.curRoll) * stiffness - item.velRoll * damping) * stepDt;
      item.velPitch += ((targetPitch - item.curPitch) * stiffness - item.velPitch * damping) * stepDt;
      item.velYaw += ((targetYaw - item.curYaw) * stiffness - item.velYaw * damping) * stepDt;
      item.curRoll += item.velRoll * stepDt;
      item.curPitch += item.velPitch * stepDt;
      item.curYaw += item.velYaw * stepDt;

      item.kitePivot.rotation.set(
        item.basePitch + item.curPitch,
        item.baseYaw + item.curYaw,
        item.baseRoll + item.curRoll,
      );

      // Hanging rabiola segments lag behind with progressive wave propagation strictly along world wind
      // Right-handed check on hanging (0,-1,0): +rotZ -> +X, -rotX -> +Z.
      if (item.tailSegments.length > 0) {
        const biasPitch = -_tmpLocalWind.z * windStrength * 0.34;
        const biasRoll = _tmpLocalWind.x * windStrength * 0.34;

        for (let s = 0; s < item.tailSegments.length; s++) {
          const seg = item.tailSegments[s];
          const lag = s * 0.68;
          const wave = Math.sin(t * 2.4 - lag) * 0.14 + Math.cos(t * 3.9 - lag * 1.1) * 0.05;
          const targetTailRoll = (wave * _tmpLocalWind.z + biasRoll) * seg.depthFactor * Math.max(0.55, swayMag);
          const targetTailPitch =
            (wave * _tmpLocalWind.x + biasPitch) * seg.depthFactor * Math.max(0.55, swayMag);

          const ts = 11.5 - s * 1.6;
          const td = 4.6 - s * 0.4;
          seg.velRoll += ((targetTailRoll - seg.curRoll) * ts - seg.velRoll * td) * stepDt;
          seg.velPitch += ((targetTailPitch - seg.curPitch) * ts - seg.velPitch * td) * stepDt;
          seg.curRoll += seg.velRoll * stepDt;
          seg.curPitch += seg.velPitch * stepDt;

          seg.pivot.rotation.set(seg.curPitch, 0, seg.curRoll);

          // Individual paper fitinhas flutter softly on close/medium views
          if (!isMed || s === item.tailSegments.length - 1) {
            for (let r = 0; r < seg.ribbons.length; r++) {
              const rib = seg.ribbons[r];
              const fl = Math.sin(elapsedTime * 5.2 + rib.phase) * windStrength * rib.flutterAmp;
              const flZ = Math.cos(elapsedTime * 3.8 + rib.phase * 1.3) * windStrength * rib.flutterAmp * 0.7;
              rib.mesh.rotation.set(
                rib.baseRotX + fl * 0.65,
                rib.baseRotY + fl * 0.25,
                rib.baseRotZ + flZ,
              );
            }
          }
        }
      }
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
    this.items.length = 0;
    this.ribbonMatCache.clear();
  }
}
