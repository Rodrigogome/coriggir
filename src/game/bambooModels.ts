import * as THREE from 'three';
import { getBambooSpecById, type BambooId } from './shopCatalog';

export interface BambooModelInstance {
  group: THREE.Group;
  hookTipGroup: THREE.Group;
  lengthMeters: number;
  baseRadius: number;
  tipRadius: number;
  localTipPos: THREE.Vector3;
}

export interface BuildBambooModelOptions {
  /** Uniform scale multiplier (e.g. for 3D shop preview framing). Defaults to 1.0 (real meters). */
  scale?: number;
  /** Optional droop/bend override in meters along +Z (forward droop in hand). */
  droopMeters?: number;
}

type DisposableResource = { dispose: () => void };

/**
 * Builds one of the 3 distinct procedural 3D bamboo poles:
 * - bambu-pequeno: 4.5m slender fresh lime-green cane, sisal cord wrap, compact single-loop forquilha
 * - bambu-medio:   7.5m seasoned golden cane, scorched dark nodes, dual rubber grip, twin-prong forquilha
 * - bambu-grande:  11.5m heavy olive-emerald giant culm, cloth+brass ferrules, noticeable natural flex, wide Y-forquilha
 *
 * Local coordinate convention:
 * - Base butt sits at (0, 0, 0)
 * - Pole extends upward along +Y up to y = lengthMeters
 * - Natural gravity/flex curve bends gently toward +Z
 */
export function buildBambooPoleModel(
  bambooId: BambooId,
  disposables: DisposableResource[],
  options: BuildBambooModelOptions = {},
): BambooModelInstance {
  const spec = getBambooSpecById(bambooId) ?? getBambooSpecById('bambu-pequeno')!;
  const uniformScale = options.scale ?? 1.0;
  const droop = options.droopMeters ?? spec.flexDroopM;

  const root = new THREE.Group();
  root.name = `bamboo_pole_${spec.id}`;

  const poleMat = new THREE.MeshStandardMaterial({
    color: spec.colorHex,
    roughness: spec.id === 'bambu-medio' ? 0.5 : 0.56,
    metalness: 0.04,
  });
  const nodeMat = new THREE.MeshStandardMaterial({
    color:
      spec.id === 'bambu-pequeno'
        ? '#3f6212'
        : spec.id === 'bambu-medio'
          ? '#451a03'
          : '#064e3b',
    roughness: 0.72,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color:
      spec.id === 'bambu-pequeno'
        ? '#a16207'
        : spec.id === 'bambu-medio'
          ? '#1e293b'
          : '#78350f',
    roughness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'bambu-grande' ? '#d97706' : '#64748b',
    roughness: 0.34,
    metalness: 0.68,
  });
  const wireMat = new THREE.MeshStandardMaterial({
    color: spec.id === 'bambu-grande' ? '#cbd5e1' : '#94a3b8',
    roughness: 0.36,
    metalness: 0.76,
  });
  disposables.push(poleMat, nodeMat, gripMat, brassMat, wireMat);

  const length = spec.lengthMeters;
  const rBase = spec.baseRadius;
  const rTip = spec.tipRadius;
  const nodeCount = spec.nodeCount;

  // Segmented tapered bamboo shaft following a subtle natural droop curve (+Z)
  const segments = Math.max(8, nodeCount);
  const segLen = length / segments;
  const pointAt = (t: number): THREE.Vector3 => {
    const bend = droop * Math.pow(t, 2.2);
    return new THREE.Vector3(0, t * length, bend);
  };
  const tangentAt = (t: number): THREE.Vector3 => {
    const dt = 0.02;
    const a = pointAt(Math.max(0, t - dt));
    const b = pointAt(Math.min(1, t + dt));
    return b.sub(a).normalize();
  };

  const upVec = new THREE.Vector3(0, 1, 0);
  const nodeRingGeo = new THREE.TorusGeometry(1, 0.22, 6, 12);
  nodeRingGeo.rotateX(Math.PI / 2);
  disposables.push(nodeRingGeo);

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const tMid = (t0 + t1) * 0.5;
    const p0 = pointAt(t0);
    const p1 = pointAt(t1);
    const segRadiusBot = rBase + (rTip - rBase) * t0;
    const segRadiusTop = rBase + (rTip - rBase) * t1;
    const actualLen = p0.distanceTo(p1) + 0.008;

    const segGeo = new THREE.CylinderGeometry(segRadiusTop, segRadiusBot, actualLen, 10);
    disposables.push(segGeo);
    const segMesh = new THREE.Mesh(segGeo, poleMat);
    segMesh.position.copy(p0).lerp(p1, 0.5);
    const dir = tangentAt(tMid);
    segMesh.quaternion.setFromUnitVectors(upVec, dir);
    root.add(segMesh);

    if (i > 0) {
      const knot = new THREE.Mesh(nodeRingGeo, nodeMat);
      knot.position.copy(p0);
      knot.scale.setScalar(segRadiusBot * 1.12);
      knot.quaternion.setFromUnitVectors(upVec, tangentAt(t0));
      root.add(knot);
    }
  }

  // Butt end cap so close-ups look solid
  const buttGeo = new THREE.CylinderGeometry(rBase * 1.06, rBase * 1.06, 0.06, 10);
  disposables.push(buttGeo);
  const buttCap = new THREE.Mesh(buttGeo, nodeMat);
  buttCap.position.set(0, 0.02, 0);
  root.add(buttCap);

  // Hand grip wrap near lower handle zone (y = 0.28..1.05m)
  const gripGeo = new THREE.CylinderGeometry(rBase * 1.14, rBase * 1.15, 0.56, 10);
  disposables.push(gripGeo);
  const grip = new THREE.Mesh(gripGeo, gripMat);
  grip.position.set(0, Math.min(0.65, length * 0.16), 0);
  root.add(grip);

  if (spec.id === 'bambu-medio' || spec.id === 'bambu-grande') {
    const upperGripGeo = new THREE.CylinderGeometry(rBase * 1.08, rBase * 1.1, 0.24, 10);
    disposables.push(upperGripGeo);
    const upperGrip = new THREE.Mesh(upperGripGeo, gripMat);
    upperGrip.position.set(0, Math.min(1.22, length * 0.26), 0.004);
    root.add(upperGrip);
  }

  // Brass reinforcement ferrules for Bambu Grande
  if (spec.id === 'bambu-grande') {
    for (const frac of [0.22, 0.48, 0.74]) {
      const p = pointAt(frac);
      const rAt = rBase + (rTip - rBase) * frac;
      const ferruleGeo = new THREE.CylinderGeometry(rAt * 1.16, rAt * 1.16, 0.09, 10);
      disposables.push(ferruleGeo);
      const ferrule = new THREE.Mesh(ferruleGeo, brassMat);
      ferrule.position.copy(p);
      ferrule.quaternion.setFromUnitVectors(upVec, tangentAt(frac));
      root.add(ferrule);
    }
  }

  // Tip "Forquilha" hook assembly mounted cleanly on the flexed tip
  const tipPos = pointAt(1.0);
  const tipDir = tangentAt(1.0);
  const hookTipGroup = new THREE.Group();
  hookTipGroup.position.copy(tipPos);
  hookTipGroup.quaternion.setFromUnitVectors(upVec, tipDir);

  const collarGeo = new THREE.CylinderGeometry(rTip * 1.35, rTip * 1.25, 0.09, 8);
  disposables.push(collarGeo);
  const collar = new THREE.Mesh(collarGeo, gripMat);
  collar.position.y = 0.02;
  hookTipGroup.add(collar);

  const wireThick = spec.id === 'bambu-grande' ? 0.009 : 0.007;
  const spread = spec.hookSpreadM;

  if (spec.id === 'bambu-pequeno') {
    // Compact curved hook loop
    const stemGeo = new THREE.CylinderGeometry(wireThick, wireThick, 0.2, 6);
    const loopGeo = new THREE.TorusGeometry(spread * 0.34, wireThick, 6, 12, Math.PI * 1.35);
    disposables.push(stemGeo, loopGeo);
    const stem = new THREE.Mesh(stemGeo, wireMat);
    stem.position.y = 0.14;
    const loop = new THREE.Mesh(loopGeo, wireMat);
    loop.position.set(0, 0.24, spread * 0.25);
    loop.rotation.y = Math.PI / 2;
    hookTipGroup.add(stem, loop);
  } else {
    // Twin-prong Y-forquilha (+ crossbar on Grande)
    const prongH = spec.id === 'bambu-grande' ? 0.3 : 0.24;
    const prongGeo = new THREE.CylinderGeometry(wireThick * 0.85, wireThick, prongH, 6);
    const tipBallGeo = new THREE.SphereGeometry(wireThick * 1.4, 6, 6);
    disposables.push(prongGeo, tipBallGeo);

    for (const side of [-1, 1] as const) {
      const prong = new THREE.Mesh(prongGeo, wireMat);
      prong.position.set(side * spread * 0.34, prongH * 0.5 + 0.04, 0);
      prong.rotation.z = -side * 0.38;
      hookTipGroup.add(prong);

      const cap = new THREE.Mesh(tipBallGeo, brassMat);
      cap.position.set(side * spread * 0.48, prongH + 0.03, 0);
      hookTipGroup.add(cap);
    }

    if (spec.id === 'bambu-grande') {
      const barGeo = new THREE.CylinderGeometry(wireThick * 0.7, wireThick * 0.7, spread * 0.8, 6);
      barGeo.rotateZ(Math.PI / 2);
      disposables.push(barGeo);
      const bar = new THREE.Mesh(barGeo, wireMat);
      bar.position.set(0, prongH * 0.62, 0.01);
      hookTipGroup.add(bar);
    }
  }

  root.add(hookTipGroup);

  if (uniformScale !== 1.0) {
    root.scale.setScalar(uniformScale);
  }

  // Keep unused variable warning away if segLen is inspected
  void segLen;

  return {
    group: root,
    hookTipGroup,
    lengthMeters: length,
    baseRadius: rBase,
    tipRadius: rTip,
    localTipPos: tipPos.clone().add(new THREE.Vector3(0, 0.22, 0)),
  };
}
