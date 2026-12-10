import * as THREE from 'three';
import {
  getMarimbaColorById,
  getMarimbaSpecById,
  MARIMBA_CATALOG,
  type MarimbaColorId,
  type MarimbaColorSpec,
  type MarimbaId,
  type MarimbaSpec,
} from './marimbaCatalog';

export interface DisposableResource {
  dispose: () => void;
}

export interface MarimbaModelInstance {
  group: THREE.Group;
  spoolBodyGroup: THREE.Group;
  woundCoilsGroup: THREE.Group;
  restingTipGroup: THREE.Group;
  lineExitAnchor: THREE.Object3D;
  gripAnchor: THREE.Object3D;
  spec: MarimbaSpec;
  colorSpec: MarimbaColorSpec;
  setWoundFillRatio: (ratio: number) => void;
  setShowHangingTip: (visible: boolean) => void;
  dispose: () => void;
}

export interface MarimbaProjectileVisual {
  group: THREE.Group;
  weightMesh: THREE.Mesh;
  knotMesh: THREE.Mesh;
  setStyle: (spec: MarimbaSpec, colorSpec: MarimbaColorSpec) => void;
  dispose: () => void;
}

function trackGeo<T extends THREE.BufferGeometry>(
  geo: T,
  disposables: DisposableResource[],
): T {
  disposables.push(geo);
  return geo;
}

function trackMat<T extends THREE.Material>(
  mat: T,
  disposables: DisposableResource[],
): T {
  disposables.push(mat);
  return mat;
}

/**
 * Creates sculpted pear/drop rubber tip geometry ("peso de borracha") with
 * grip grooves and recessed waist where the nylon knot grips tightly.
 */
function createRubberWeightLatheGeometry(radiusScale = 1.0): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.022),
    new THREE.Vector2(0.0085 * radiusScale, -0.0205),
    new THREE.Vector2(0.0145 * radiusScale, -0.015),
    new THREE.Vector2(0.0165 * radiusScale, -0.007),
    new THREE.Vector2(0.0155 * radiusScale, -0.001),
    // Recessed knot groove
    new THREE.Vector2(0.0102 * radiusScale, 0.0045),
    new THREE.Vector2(0.0100 * radiusScale, 0.0085),
    // Upper collar rim
    new THREE.Vector2(0.0132 * radiusScale, 0.0125),
    new THREE.Vector2(0.0108 * radiusScale, 0.0175),
    new THREE.Vector2(0.0055 * radiusScale, 0.0205),
    new THREE.Vector2(0.0, 0.0215),
  ];
  return new THREE.LatheGeometry(pts, 20);
}

/**
 * Builds the weighted rubber tip + tied nylon collar/knot mesh used both
 * hanging on the resting marimba and flying at the end of the world nylon tether.
 */
export function buildRubberTipAssembly(
  spec: MarimbaSpec,
  colorSpec: MarimbaColorSpec,
  disposables: DisposableResource[],
  castShadow = true,
): {
  group: THREE.Group;
  weightMesh: THREE.Mesh;
  knotMesh: THREE.Mesh;
  eyeletMesh: THREE.Mesh;
  collarRingMesh: THREE.Mesh;
  weightMat: THREE.MeshStandardMaterial;
  collarMat: THREE.MeshStandardMaterial;
  knotMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  group.name = 'marimba_rubber_tip';

  const weightScale = 0.88 + (spec.weightGrams / 82) * 0.28;
  const weightGeo = trackGeo(createRubberWeightLatheGeometry(weightScale), disposables);
  const weightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.weightColorHex,
      roughness: 0.86,
      metalness: 0.04,
    }),
    disposables,
  );
  const weightMesh = new THREE.Mesh(weightGeo, weightMat);
  weightMesh.castShadow = castShadow;
  weightMesh.receiveShadow = true;
  group.add(weightMesh);

  // Colored vulcanized rubber identification band / collar
  const collarGeo = trackGeo(
    new THREE.TorusGeometry(0.0156 * weightScale, 0.0023 * weightScale, 10, 22),
    disposables,
  );
  const collarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.weightCollarHex,
      roughness: 0.65,
      metalness: 0.12,
    }),
    disposables,
  );
  const collarRingMesh = new THREE.Mesh(collarGeo, collarMat);
  collarRingMesh.rotation.x = Math.PI / 2;
  collarRingMesh.position.y = -0.004;
  group.add(collarRingMesh);

  // Brass/steel eyelet ring molded into top of rubber weight
  const eyeletGeo = trackGeo(
    new THREE.TorusGeometry(0.0052 * weightScale, 0.0014 * weightScale, 8, 16),
    disposables,
  );
  const eyeletMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.28,
      metalness: 0.82,
    }),
    disposables,
  );
  const eyeletMesh = new THREE.Mesh(eyeletGeo, eyeletMat);
  eyeletMesh.position.y = 0.0235;
  group.add(eyeletMesh);

  // Tightly tied nylon wrap + knot sitting inside the groove & around eyelet
  const knotGeo = trackGeo(
    new THREE.TorusGeometry(0.0108 * weightScale, 0.0021, 10, 20),
    disposables,
  );
  const knotMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: colorSpec.bandHexes[0],
      roughness: 0.35,
      metalness: 0.08,
    }),
    disposables,
  );
  const knotMesh = new THREE.Mesh(knotGeo, knotMat);
  knotMesh.rotation.x = Math.PI / 2;
  knotMesh.position.y = 0.0065;
  group.add(knotMesh);

  const knotLoopGeo = trackGeo(new THREE.SphereGeometry(0.0036, 10, 8), disposables);
  const knotBead = new THREE.Mesh(knotLoopGeo, knotMat);
  knotBead.position.set(0.0115 * weightScale, 0.0068, 0);
  group.add(knotBead);

  const neckWrapGeo = trackGeo(
    new THREE.CylinderGeometry(0.0024, 0.0024, 0.018, 10),
    disposables,
  );
  const neckWrap = new THREE.Mesh(neckWrapGeo, knotMat);
  neckWrap.position.y = 0.016;
  group.add(neckWrap);

  return {
    group,
    weightMesh,
    knotMesh,
    eyeletMesh,
    collarRingMesh,
    weightMat,
    collarMat,
    knotMat,
  };
}

/**
 * Builds a realistic composite 3D Marimba ("lata" or "carretel") with coiled
 * nylon line wound evenly around the spool core, nylon exit strand, and tied
 * rubber tip weight. Zero flat image textures are used.
 */
export function buildMarimbaModel(opts?: {
  specId?: MarimbaId | string | null;
  colorId?: MarimbaColorId | string | null;
  scale?: number;
  castShadow?: boolean;
  woundFillRatio?: number;
  showHangingTip?: boolean;
  disposables?: DisposableResource[];
}): MarimbaModelInstance {
  const localDisposables: DisposableResource[] = opts?.disposables ?? [];
  const ownsDisposables = !opts?.disposables;

  const spec = getMarimbaSpecById(opts?.specId) ?? MARIMBA_CATALOG[0];
  const colorSpec = getMarimbaColorById(opts?.colorId);
  const scale = opts?.scale ?? 1.0;
  const castShadow = opts?.castShadow ?? true;

  const group = new THREE.Group();
  group.name = `marimba_3d_${spec.id}`;
  group.scale.setScalar(scale);

  const spoolBodyGroup = new THREE.Group();
  spoolBodyGroup.name = 'marimba_spool_body';
  group.add(spoolBodyGroup);

  const woundCoilsGroup = new THREE.Group();
  woundCoilsGroup.name = 'marimba_nylon_coils';
  group.add(woundCoilsGroup);

  const spoolHeight = spec.spoolKind === 'lata' ? 0.118 : 0.108;
  const barrelRadius = spec.spoolKind === 'lata' ? 0.0365 : 0.0315;
  const flangeRadius = spec.spoolKind === 'lata' ? 0.0415 : 0.0465;

  const bodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.spoolColorHex,
      metalness: spec.spoolMetalness,
      roughness: spec.spoolRoughness,
    }),
    localDisposables,
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.spoolAccentHex,
      metalness: spec.spoolKind === 'lata' ? 0.65 : 0.55,
      roughness: 0.32,
    }),
    localDisposables,
  );
  const darkCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.25,
      roughness: 0.68,
    }),
    localDisposables,
  );

  if (spec.spoolKind === 'lata') {
    // Recycled tin can ("lata") with recessed label waist, bottom cap, open top rim & stiffening beads
    const canGeo = trackGeo(
      new THREE.CylinderGeometry(barrelRadius, barrelRadius, spoolHeight, 26, 1, false),
      localDisposables,
    );
    const canMesh = new THREE.Mesh(canGeo, bodyMat);
    canMesh.castShadow = castShadow;
    canMesh.receiveShadow = true;
    spoolBodyGroup.add(canMesh);

    // Top & bottom crimped rolled tin rims
    const rimGeo = trackGeo(
      new THREE.TorusGeometry(barrelRadius + 0.0022, 0.0032, 10, 28),
      localDisposables,
    );
    const topRim = new THREE.Mesh(rimGeo, bodyMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = spoolHeight * 0.5;
    topRim.castShadow = castShadow;
    spoolBodyGroup.add(topRim);

    const botRim = new THREE.Mesh(rimGeo, bodyMat);
    botRim.rotation.x = Math.PI / 2;
    botRim.position.y = -spoolHeight * 0.5;
    botRim.castShadow = castShadow;
    spoolBodyGroup.add(botRim);

    // Interior hollow shadow recess on top of the tin can
    const innerHoleGeo = trackGeo(
      new THREE.CylinderGeometry(barrelRadius * 0.84, barrelRadius * 0.84, 0.006, 24),
      localDisposables,
    );
    const innerHole = new THREE.Mesh(innerHoleGeo, darkCoreMat);
    innerHole.position.y = spoolHeight * 0.49;
    spoolBodyGroup.add(innerHole);

    // Decorative & grip painted tin band at lower grip portion (below wound coils)
    const bandGeo = trackGeo(
      new THREE.CylinderGeometry(barrelRadius + 0.0012, barrelRadius + 0.0012, 0.022, 26),
      localDisposables,
    );
    const bandMesh = new THREE.Mesh(bandGeo, accentMat);
    bandMesh.position.y = -spoolHeight * 0.34;
    spoolBodyGroup.add(bandMesh);

    // 2 tin stiffening ribs
    const ribGeo = trackGeo(
      new THREE.TorusGeometry(barrelRadius + 0.0011, 0.0012, 8, 28),
      localDisposables,
    );
    for (const ry of [-spoolHeight * 0.22, spoolHeight * 0.32]) {
      const rib = new THREE.Mesh(ribGeo, bodyMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      spoolBodyGroup.add(rib);
    }
  } else {
    // Turned / molded ergonomic spool ("carretel") with flared flanges & central barrel
    const barrelGeo = trackGeo(
      new THREE.CylinderGeometry(barrelRadius * 0.84, barrelRadius * 0.84, spoolHeight * 0.88, 24),
      localDisposables,
    );
    const barrelMesh = new THREE.Mesh(barrelGeo, bodyMat);
    barrelMesh.castShadow = castShadow;
    barrelMesh.receiveShadow = true;
    spoolBodyGroup.add(barrelMesh);

    // Top & bottom contoured flanges
    const flangePts: THREE.Vector2[] = [
      new THREE.Vector2(0.011, -0.007),
      new THREE.Vector2(flangeRadius * 0.85, -0.007),
      new THREE.Vector2(flangeRadius, -0.003),
      new THREE.Vector2(flangeRadius, 0.003),
      new THREE.Vector2(flangeRadius * 0.72, 0.007),
      new THREE.Vector2(0.011, 0.007),
    ];
    const flangeGeo = trackGeo(new THREE.LatheGeometry(flangePts, 28), localDisposables);

    const topFlange = new THREE.Mesh(flangeGeo, bodyMat);
    topFlange.position.y = spoolHeight * 0.44;
    topFlange.castShadow = castShadow;
    topFlange.receiveShadow = true;
    spoolBodyGroup.add(topFlange);

    const botFlange = new THREE.Mesh(flangeGeo, bodyMat);
    botFlange.position.y = -spoolHeight * 0.44;
    botFlange.castShadow = castShadow;
    botFlange.receiveShadow = true;
    spoolBodyGroup.add(botFlange);

    // Accent rings + center bearing bushing
    const ringGeo = trackGeo(
      new THREE.TorusGeometry(flangeRadius * 0.78, 0.0022, 10, 28),
      localDisposables,
    );
    for (const ry of [spoolHeight * 0.44 + 0.0055, -spoolHeight * 0.44 - 0.0055]) {
      const rMesh = new THREE.Mesh(ringGeo, accentMat);
      rMesh.rotation.x = Math.PI / 2;
      rMesh.position.y = ry;
      spoolBodyGroup.add(rMesh);
    }

    const boreGeo = trackGeo(
      new THREE.CylinderGeometry(0.011, 0.011, spoolHeight + 0.012, 16),
      localDisposables,
    );
    const boreMesh = new THREE.Mesh(boreGeo, darkCoreMat);
    spoolBodyGroup.add(boreMesh);

    // Lower ergonomic palm grip ring
    const gripCollarGeo = trackGeo(
      new THREE.CylinderGeometry(barrelRadius * 0.94, barrelRadius * 0.94, 0.016, 22),
      localDisposables,
    );
    const gripCollar = new THREE.Mesh(gripCollarGeo, accentMat);
    gripCollar.position.y = -spoolHeight * 0.34;
    spoolBodyGroup.add(gripCollar);
  }

  // Wound nylon coils tightly stacked around the spool core
  const coilZoneMinY = spec.spoolKind === 'lata' ? -spoolHeight * 0.16 : -spoolHeight * 0.24;
  const coilZoneMaxY = spec.spoolKind === 'lata' ? spoolHeight * 0.31 : spoolHeight * 0.36;
  const coilCount = 14;
  const coilSpan = coilZoneMaxY - coilZoneMinY;
  const coilBaseRadius =
    spec.spoolKind === 'lata' ? barrelRadius + 0.0038 : barrelRadius * 0.96;
  const strandTubeRadius =
    0.0022 + Math.max(0, spec.nylonThicknessMm - 0.55) * 0.0014;

  const coilMaterials: THREE.MeshStandardMaterial[] = colorSpec.bandHexes.map((hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.26,
        metalness: 0.12,
      }),
      localDisposables,
    ),
  );

  // Inner backing cylinder so coils look densely layered with zero gaps
  const backingGeo = trackGeo(
    new THREE.CylinderGeometry(
      coilBaseRadius - 0.0014,
      coilBaseRadius - 0.0014,
      coilSpan,
      24,
    ),
    localDisposables,
  );
  const backingMesh = new THREE.Mesh(backingGeo, coilMaterials[0]);
  backingMesh.position.y = (coilZoneMinY + coilZoneMaxY) * 0.5;
  woundCoilsGroup.add(backingMesh);

  const ringCoilGeo = trackGeo(
    new THREE.TorusGeometry(coilBaseRadius, strandTubeRadius, 8, 26),
    localDisposables,
  );
  for (let i = 0; i < coilCount; i++) {
    const t = i / (coilCount - 1);
    const y = coilZoneMinY + t * coilSpan;
    const mat = coilMaterials[i % coilMaterials.length];
    const coil = new THREE.Mesh(ringCoilGeo, mat);
    coil.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.045 : -0.045);
    coil.position.y = y;
    coil.castShadow = castShadow;
    woundCoilsGroup.add(coil);
  }

  // Nylon exit anchor at upper-front edge of coiled spool
  const lineExitAnchor = new THREE.Object3D();
  lineExitAnchor.name = 'marimba_line_exit_anchor';
  lineExitAnchor.position.set(0, coilZoneMaxY + 0.005, -(flangeRadius * 0.96));
  group.add(lineExitAnchor);

  const gripAnchor = new THREE.Object3D();
  gripAnchor.name = 'marimba_grip_anchor';
  gripAnchor.position.set(0, -spoolHeight * 0.18, 0);
  group.add(gripAnchor);

  // Resting exit nylon strand + knotted rubber weight dangling naturally off the spool
  const restingTipGroup = new THREE.Group();
  restingTipGroup.name = 'marimba_resting_tip';
  restingTipGroup.position.copy(lineExitAnchor.position);
  group.add(restingTipGroup);

  const leadCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.006, -0.012, -0.016),
    new THREE.Vector3(0.010, -0.036, -0.020),
    new THREE.Vector3(0.010, -0.064, -0.018),
  ]);
  const leadGeo = trackGeo(
    new THREE.TubeGeometry(leadCurve, 12, 0.0014, 8, false),
    localDisposables,
  );
  const leadMesh = new THREE.Mesh(leadGeo, coilMaterials[0]);
  restingTipGroup.add(leadMesh);

  const rubberTip = buildRubberTipAssembly(spec, colorSpec, localDisposables, castShadow);
  rubberTip.group.position.set(0.010, -0.084, -0.018);
  restingTipGroup.add(rubberTip.group);

  const setWoundFillRatio = (ratio: number) => {
    const r = Math.max(0.28, Math.min(1.0, ratio));
    const radialScale = spec.spoolKind === 'lata' ? 0.94 + r * 0.08 : 0.72 + r * 0.28;
    woundCoilsGroup.scale.set(radialScale, 1.0, radialScale);
  };

  const setShowHangingTip = (visible: boolean) => {
    restingTipGroup.visible = visible;
  };

  setWoundFillRatio(opts?.woundFillRatio ?? 1.0);
  setShowHangingTip(opts?.showHangingTip ?? true);

  return {
    group,
    spoolBodyGroup,
    woundCoilsGroup,
    restingTipGroup,
    lineExitAnchor,
    gripAnchor,
    spec,
    colorSpec,
    setWoundFillRatio,
    setShowHangingTip,
    dispose: () => {
      if (ownsDisposables) {
        localDisposables.forEach((d) => d.dispose());
        localDisposables.length = 0;
      }
    },
  };
}

/**
 * Standalone world-space rubber tip projectile + tied nylon knot visual
 * tracked at the end of the flying marimba nylon line.
 */
export function buildMarimbaProjectileVisual(
  specId?: MarimbaId | string | null,
  colorId?: MarimbaColorId | string | null,
): MarimbaProjectileVisual {
  const disposables: DisposableResource[] = [];
  const initSpec = getMarimbaSpecById(specId) ?? MARIMBA_CATALOG[0];
  const initColor = getMarimbaColorById(colorId);

  const built = buildRubberTipAssembly(initSpec, initColor, disposables, true);
  // Scale slightly for crisp world-space visibility while keeping realistic palm-sized proportions
  built.group.scale.setScalar(1.35);

  return {
    group: built.group,
    weightMesh: built.weightMesh,
    knotMesh: built.knotMesh,
    setStyle: (spec: MarimbaSpec, colorSpec: MarimbaColorSpec) => {
      built.weightMat.color.setHex(spec.weightColorHex);
      built.collarMat.color.setHex(spec.weightCollarHex);
      built.knotMat.color.setHex(colorSpec.bandHexes[0]);
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
      disposables.length = 0;
    },
  };
}
