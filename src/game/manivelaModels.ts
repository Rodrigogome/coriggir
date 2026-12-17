import * as THREE from 'three';
import {
  getSharedWoodGrainBumpTexture,
  getSharedWoundThreadBumpTexture,
  woundFillToRadialScale,
} from './botCarretilha';
import type { ManivelaBladeStyle, ManivelaShopSpec } from './manivelaCatalog';

export interface CustomManivelaInstance {
  group: THREE.Group;
  /** Stationary support frame + lower line guide (never rotates) */
  stationaryGroup: THREE.Group;
  /** Rotating radial wheel (central disc + 16 notched blades + knob + polygonal line wrap) */
  wheelGroup: THREE.Group;
  /** Outer notched polygonal coiled line ring inside wheelGroup */
  lineRollGroup: THREE.Group;
  /** Stationary line exit anchor tangent to the outer wrapped line heading into guide */
  spoolExitAnchor: THREE.Object3D;
  /** Stationary lower line guide eyelet anchor (prevents line clipping wood or escaping) */
  guideAnchor: THREE.Object3D;
  /** Rotating crank contact anchor on the wheel for right index finger */
  crankAnchor: THREE.Object3D;
  /** Local center on stationary handle bar where left hand grips */
  manoplaLocalCenter: THREE.Vector3;
  setWoundFillRatio: (fillRatio: number) => void;
  setLineColor: (hex: number) => void;
  setWoundSegments?: (
    layers: ReadonlyArray<{ colorHex: number; fillFraction: number }>,
  ) => void;
  dispose: () => void;
}

const manivelaTextureCache = new Map<string, THREE.Texture>();
const manivelaLoadCallbacks = new Map<string, Set<() => void>>();

function loadManivelaTexture(
  url: string,
  onReady?: () => void,
): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cached = manivelaTextureCache.get(url);
  if (cached) {
    if (onReady && cached.image && (cached.image as HTMLImageElement).complete) {
      onReady();
    } else if (onReady) {
      let cbs = manivelaLoadCallbacks.get(url);
      if (!cbs) {
        cbs = new Set();
        manivelaLoadCallbacks.set(url, cbs);
      }
      cbs.add(onReady);
    }
    return cached;
  }

  const loader = new THREE.TextureLoader();
  let cbs = manivelaLoadCallbacks.get(url);
  if (!cbs) {
    cbs = new Set();
    manivelaLoadCallbacks.set(url, cbs);
  }
  if (onReady) cbs.add(onReady);

  const tex = loader.load(url, () => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const pending = manivelaLoadCallbacks.get(url);
    if (pending) {
      for (const cb of pending) cb();
      pending.clear();
    }
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  manivelaTextureCache.set(url, tex);
  return tex;
}

/**
 * Builds a single radial blade centered along +Y from y=rInner to y=rOuter,
 * complete with the authentic outer V/U-notch ("rasgo na ponta", Images 1-5)
 * or wavy flame tips when style === 'flame'.
 */
function buildSingleRadialBladeGeometry(
  spokeIndex: number,
  style: ManivelaBladeStyle,
  rInner: number,
  rOuter: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const baseHalfW = 0.0082;
  const tipHalfW = style === 'flame' ? 0.0095 : 0.0102;
  const notchHalfW = 0.0036;
  const notchDepth = 0.0135;

  if (style === 'flame') {
    // Organic flame contour tapering toward a twin-forked tip notch so line still nests securely
    shape.moveTo(-baseHalfW, rInner);
    shape.bezierCurveTo(
      -baseHalfW * 1.45,
      rInner + (rOuter - rInner) * 0.35,
      -tipHalfW * 0.65,
      rInner + (rOuter - rInner) * 0.68,
      -tipHalfW * 0.92,
      rOuter - 0.004,
    );
    shape.lineTo(-notchHalfW, rOuter - 0.001);
    shape.lineTo(-notchHalfW * 0.72, rOuter - notchDepth);
    shape.lineTo(notchHalfW * 0.72, rOuter - notchDepth);
    shape.lineTo(notchHalfW, rOuter - 0.001);
    shape.lineTo(tipHalfW * 0.92, rOuter - 0.004);
    shape.bezierCurveTo(
      tipHalfW * 1.35,
      rInner + (rOuter - rInner) * 0.64,
      baseHalfW * 1.35,
      rInner + (rOuter - rInner) * 0.32,
      baseHalfW,
      rInner,
    );
    shape.closePath();
  } else if (style === 'katana') {
    // Katana handle silhouette: subtle tsuba guard flare near inner hub, slender wrapped tsuka, kashira pommel notch
    const tsubaR = rInner + (rOuter - rInner) * 0.14;
    shape.moveTo(-baseHalfW * 1.1, rInner);
    shape.lineTo(-baseHalfW * 1.38, tsubaR - 0.004);
    shape.lineTo(-baseHalfW * 1.38, tsubaR + 0.004);
    shape.lineTo(-baseHalfW * 0.96, tsubaR + 0.008);
    shape.lineTo(-tipHalfW * 0.96, rOuter - 0.0015);
    shape.lineTo(-notchHalfW, rOuter);
    shape.lineTo(-notchHalfW * 0.78, rOuter - notchDepth);
    shape.lineTo(notchHalfW * 0.78, rOuter - notchDepth);
    shape.lineTo(notchHalfW, rOuter);
    shape.lineTo(tipHalfW * 0.96, rOuter - 0.0015);
    shape.lineTo(baseHalfW * 0.96, tsubaR + 0.008);
    shape.lineTo(baseHalfW * 1.38, tsubaR + 0.004);
    shape.lineTo(baseHalfW * 1.38, tsubaR - 0.004);
    shape.lineTo(baseHalfW * 1.1, rInner);
    shape.closePath();
  } else {
    // Crisp straight radial wooden slat with authentic outer line-rest notch
    shape.moveTo(-baseHalfW, rInner);
    shape.lineTo(-tipHalfW, rOuter - 0.0015);
    shape.lineTo(-notchHalfW, rOuter);
    shape.lineTo(-notchHalfW * 0.78, rOuter - notchDepth);
    shape.lineTo(notchHalfW * 0.78, rOuter - notchDepth);
    shape.lineTo(notchHalfW, rOuter);
    shape.lineTo(tipHalfW, rOuter - 0.0015);
    shape.lineTo(baseHalfW, rInner);
    shape.closePath();
  }

  const depth = 0.0086;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.001,
    bevelSegments: 1,
    curveSegments: 8,
  });

  // Center extrusion around X=0 by rotating XY -> ZY (face +X)
  geo.translate(0, 0, -depth * 0.5);
  geo.rotateY(Math.PI / 2);

  // Remap UVs so front/back faces sample column `spokeIndex` of the 16-spoke blade atlas
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
  const uStart = spokeIndex / 16 + 0.006;
  const uEnd = (spokeIndex + 1) / 16 - 0.006;
  const spanR = rOuter - rInner;
  const maxHalf = Math.max(tipHalfW, baseHalfW) + 0.002;

  for (let i = 0; i < posAttr.count; i++) {
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i); // lateral coordinate (original -X after rotateY(PI/2))
    const uNorm = Math.max(0, Math.min(1, (-pz + maxHalf) / (2 * maxHalf)));
    const vNorm = Math.max(0, Math.min(1, (py - rInner) / spanR));
    const u = uStart + uNorm * (uEnd - uStart);
    uvAttr.setXY(i, u, 0.03 + vNorm * 0.94);
  }
  uvAttr.needsUpdate = true;
  return geo;
}

/**
 * Builds the 3D Manivela rig in authentic oversized Brazilian radial-spoke proportions:
 * - `stationaryGroup`: Straight diagonal support handle bar (for left hand), center axle/bearing,
 *   and lower line-guide eyelet (Image 5) that keeps the line clear of rotating wood.
 * - `wheelGroup`: Only the central illustrated disc + 16 radial notched blades + crank knob +
 *   outer 16-sided polygonal coiled kite line (Image 3).
 */
export function buildCustomManivela(
  spec: ManivelaShopSpec,
  disposables: Array<{ dispose: () => void }>,
  uniformScale = 0.95,
  onTextureLoaded?: () => void,
): CustomManivelaInstance {
  const group = new THREE.Group();
  group.name = `manivela_${spec.id}`;
  group.scale.setScalar(uniformScale);

  const stationaryGroup = new THREE.Group();
  stationaryGroup.name = 'manivela_stationary_frame';
  group.add(stationaryGroup);

  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'manivela_rotating_wheel';
  group.add(wheelGroup);

  const discTex = loadManivelaTexture(spec.discTextureUrl, onTextureLoaded);
  const bladesTex = loadManivelaTexture(spec.bladeTextureUrl, onTextureLoaded);

  const woodBump = getSharedWoodGrainBumpTexture();
  const threadBump = getSharedWoundThreadBumpTexture();

  const discFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...(discTex ? { map: discTex } : {}),
    roughness: 0.38,
    metalness: 0.10,
  });
  const bladeFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    ...(bladesTex ? { map: bladesTex } : {}),
    bumpMap: woodBump,
    bumpScale: 0.0010,
    roughness: 0.52,
    metalness: 0.05,
  });
  const bladeEdgeMat = new THREE.MeshStandardMaterial({
    color: spec.edgeColor,
    bumpMap: woodBump,
    bumpScale: 0.0012,
    roughness: 0.56,
    metalness: 0.08,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: spec.handleColor,
    bumpMap: woodBump,
    bumpScale: 0.0016,
    roughness: 0.52,
    metalness: 0.05,
  });
  const gripWrapMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.80,
    metalness: 0.06,
  });
  const knobMat = new THREE.MeshStandardMaterial({
    color: spec.knobColor,
    bumpMap: woodBump,
    bumpScale: 0.0010,
    roughness: 0.42,
    metalness: 0.10,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.24,
    metalness: 0.82,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d4a338',
    roughness: 0.26,
    metalness: 0.76,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: '#c2a376',
    bumpMap: threadBump,
    bumpScale: 0.0020,
    roughness: 0.86,
    metalness: 0.02,
  });
  const lineRollMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    bumpMap: threadBump,
    bumpScale: 0.0025,
    roughness: 0.72,
    metalness: 0.04,
  });

  disposables.push(
    discFaceMat,
    bladeFaceMat,
    bladeEdgeMat,
    handleMat,
    gripWrapMat,
    knobMat,
    metalMat,
    brassMat,
    ropeMat,
    lineRollMat,
  );

  // =========================================================================
  // 1. STATIONARY FRAME ("Estrutura fixa de apoio + Guia Inferior", Referência Real + Imagens 3 & 5)
  // =========================================================================
  // Horizontal fore-aft central support beam behind the wheel at X = -0.044
  // (provides generous knuckle clearance behind the rotating blades so fingers never clip spokes).
  const spineX = -0.044;
  const barDir = new THREE.Vector3(0, -0.07, 0.9975).normalize();
  const barQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), barDir);

  // Straight horizontal wooden center beam extending past both front and rear rims
  const spineLen = 0.405;
  const spineGeo = new THREE.BoxGeometry(0.015, spineLen, 0.025);
  const spineMesh = new THREE.Mesh(spineGeo, handleMat);
  spineMesh.quaternion.copy(barQuat);
  spineMesh.position.set(spineX, 0, 0);
  stationaryGroup.add(spineMesh);
  disposables.push(spineGeo);

  // Black ergonomic central-rear grip wrap held firmly by the left hand
  const gripLen = 0.128;
  const gripGeo = new THREE.CylinderGeometry(0.0138, 0.0128, gripLen, 14);
  const gripMesh = new THREE.Mesh(gripGeo, gripWrapMat);
  gripMesh.quaternion.copy(barQuat);
  const manoplaDist = 0.068;
  const manoplaLocalCenter = new THREE.Vector3(spineX, 0, 0).addScaledVector(barDir, manoplaDist);
  gripMesh.position.copy(manoplaLocalCenter);
  stationaryGroup.add(gripMesh);
  disposables.push(gripGeo);

  // Front & rear trim caps at ends of horizontal wooden beam
  const pommelGeo = new THREE.BoxGeometry(0.016, 0.022, 0.028);
  const pommelMesh = new THREE.Mesh(pommelGeo, handleMat);
  pommelMesh.quaternion.copy(barQuat);
  pommelMesh.position.set(spineX, 0, 0).addScaledVector(barDir, 0.205);
  stationaryGroup.add(pommelMesh);
  disposables.push(pommelGeo);

  // Stationary steel axle spindle + wooden/brass bearing spacer connecting horizontal beam to wheel hub
  const axleGeo = new THREE.CylinderGeometry(0.0082, 0.0082, 0.062, 16);
  axleGeo.rotateZ(-Math.PI / 2);
  const axleMesh = new THREE.Mesh(axleGeo, metalMat);
  axleMesh.position.set(-0.022, 0, 0);
  stationaryGroup.add(axleMesh);
  disposables.push(axleGeo);

  const spacerGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.032, 18);
  spacerGeo.rotateZ(-Math.PI / 2);
  const spacerMesh = new THREE.Mesh(spacerGeo, handleMat);
  spacerMesh.position.set(-0.026, 0, 0);
  stationaryGroup.add(spacerMesh);
  disposables.push(spacerGeo);

  // Lower Stationary Line Guide / Limiter ("Guia / Limitador Inferior", Imagem 5):
  // Drops down behind the wheel (X = -0.044, clear of rotating blades & left grip)
  // to below the outer rim (r = 0.192 > 0.168), then turns forward with a closed brass eyelet guide.
  const guideMountPos = new THREE.Vector3(spineX, -0.012, -0.032);
  const guideElbowPos = new THREE.Vector3(spineX, -0.178, -0.072);
  const guideTipPos = new THREE.Vector3(0.018, -0.178, -0.072);

  const dropDelta = guideElbowPos.clone().sub(guideMountPos);
  const dropGeo = new THREE.BoxGeometry(0.009, dropDelta.length(), 0.015);
  const dropMesh = new THREE.Mesh(dropGeo, handleMat);
  dropMesh.position.copy(guideMountPos).addScaledVector(dropDelta, 0.5);
  dropMesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dropDelta.clone().normalize(),
  );
  stationaryGroup.add(dropMesh);
  disposables.push(dropGeo);

  const footDelta = guideTipPos.clone().sub(guideElbowPos);
  const footGeo = new THREE.BoxGeometry(0.009, footDelta.length(), 0.014);
  const footMesh = new THREE.Mesh(footGeo, handleMat);
  footMesh.position.copy(guideElbowPos).addScaledVector(footDelta, 0.5);
  footMesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    footDelta.clone().normalize(),
  );
  stationaryGroup.add(footMesh);
  disposables.push(footGeo);

  // Metal/brass closed ring eyelet + limiter collar at the lower guide tip
  const guideEyeGeo = new THREE.TorusGeometry(0.011, 0.0028, 10, 20);
  guideEyeGeo.rotateY(Math.PI / 2);
  const guideEyeMesh = new THREE.Mesh(guideEyeGeo, brassMat);
  guideEyeMesh.position.copy(guideTipPos);
  stationaryGroup.add(guideEyeMesh);
  disposables.push(guideEyeGeo);

  // Anchors on stationaryGroup for continuous physical kite line routing:
  // outer rim departure -> lower guide eyelet -> right hand -> sky
  const spoolExitAnchor = new THREE.Object3D();
  spoolExitAnchor.position.set(0.004, -0.146, -0.058);
  stationaryGroup.add(spoolExitAnchor);

  const guideAnchor = new THREE.Object3D();
  guideAnchor.position.copy(guideTipPos);
  stationaryGroup.add(guideAnchor);

  // =========================================================================
  // 2. ROTATING WHEEL ("Somente a roda redonda com tábuas retas radiais gira")
  // =========================================================================
  const discRadius = 0.058;
  const discThickness = 0.015;
  const discSideGeo = new THREE.CylinderGeometry(discRadius, discRadius, discThickness, 36, 1, true);
  discSideGeo.rotateZ(-Math.PI / 2);
  const discSideMesh = new THREE.Mesh(discSideGeo, bladeEdgeMat);
  wheelGroup.add(discSideMesh);
  disposables.push(discSideGeo);

  // Front illustrated hub cap (+X face)
  const capFrontGeo = new THREE.CircleGeometry(discRadius, 36);
  capFrontGeo.rotateY(Math.PI / 2);
  const capFrontUv = capFrontGeo.attributes.uv as THREE.BufferAttribute;
  const capFrontPos = capFrontGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < capFrontPos.count; i++) {
    const py = capFrontPos.getY(i);
    const pz = capFrontPos.getZ(i);
    const u = 0.5 + (-pz / discRadius) * 0.485;
    const v = 0.5 + (py / discRadius) * 0.485;
    capFrontUv.setXY(i, u, v);
  }
  capFrontUv.needsUpdate = true;
  const capFrontMesh = new THREE.Mesh(capFrontGeo, discFaceMat);
  capFrontMesh.position.x = discThickness * 0.5 + 0.0005;
  wheelGroup.add(capFrontMesh);
  disposables.push(capFrontGeo);

  // Rear wood-toned hub cap (-X face)
  const capBackGeo = new THREE.CircleGeometry(discRadius, 36);
  capBackGeo.rotateY(-Math.PI / 2);
  const capBackMesh = new THREE.Mesh(capBackGeo, handleMat);
  capBackMesh.position.x = -discThickness * 0.5 - 0.0005;
  wheelGroup.add(capBackMesh);
  disposables.push(capBackGeo);

  // Center rotating brass bearing nut on front hub
  const hubNutGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.007, 18);
  hubNutGeo.rotateZ(-Math.PI / 2);
  const hubNutMesh = new THREE.Mesh(hubNutGeo, brassMat);
  hubNutMesh.position.x = discThickness * 0.5 + 0.003;
  wheelGroup.add(hubNutMesh);
  disposables.push(hubNutGeo);

  // 16 Radial Straight Blades ("tábuas retas radiais", r = 0.048 -> 0.168)
  const rBladeInner = 0.048;
  const rBladeOuter = 0.168;
  const spokeAngleRad = (k: number) => -(((11.25 + k * 22.5 + 90) * Math.PI) / 180);
  for (let k = 0; k < 16; k++) {
    const bladeGeo = buildSingleRadialBladeGeometry(k, spec.bladeStyle, rBladeInner, rBladeOuter);
    const bladeMesh = new THREE.Mesh(bladeGeo, [bladeFaceMat, bladeEdgeMat]);
    bladeMesh.rotation.x = spokeAngleRad(k);
    bladeMesh.position.x = 0.0;
    wheelGroup.add(bladeMesh);
    disposables.push(bladeGeo);
  }

  // Pirata Timão special detail: outer circular rope-lashed ring connecting all 16 spokes
  if (spec.bladeStyle === 'rope_ring') {
    const ringRadius = 0.118;
    const ringGeo = new THREE.TorusGeometry(ringRadius, 0.0055, 8, 48);
    ringGeo.rotateY(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, bladeEdgeMat);
    wheelGroup.add(ringMesh);
    disposables.push(ringGeo);

    const lashingGeo = new THREE.TorusGeometry(0.010, 0.0026, 6, 12);
    for (let k = 0; k < 16; k++) {
      const theta = spokeAngleRad(k);
      const lash = new THREE.Mesh(lashingGeo, ropeMat);
      lash.position.set(0, Math.cos(theta) * ringRadius, Math.sin(theta) * ringRadius);
      lash.rotation.x = theta;
      wheelGroup.add(lash);
    }
    disposables.push(lashingGeo);
  }

  // Rotating Crank Finger Knob ("pino giratório na roda") at upper-right (~1:30 = spoke 13) + crankAnchor
  const crankTheta = spokeAngleRad(13);
  const knobRadiusPos = 0.128;
  const knobGroup = new THREE.Group();
  knobGroup.position.set(
    0.012,
    Math.cos(crankTheta) * knobRadiusPos,
    Math.sin(crankTheta) * knobRadiusPos,
  );
  wheelGroup.add(knobGroup);

  const knobShaftGeo = new THREE.CylinderGeometry(0.0065, 0.0085, 0.022, 14);
  knobShaftGeo.rotateZ(-Math.PI / 2);
  const knobShaft = new THREE.Mesh(knobShaftGeo, knobMat);
  knobShaft.position.x = 0.008;
  knobGroup.add(knobShaft);

  const knobBulbGeo = new THREE.SphereGeometry(0.0125, 14, 12);
  const knobBulb = new THREE.Mesh(knobBulbGeo, knobMat);
  knobBulb.position.x = 0.018;
  knobGroup.add(knobBulb);

  const knobBoltGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 12);
  knobBoltGeo.rotateZ(-Math.PI / 2);
  const knobBolt = new THREE.Mesh(knobBoltGeo, brassMat);
  knobBolt.position.x = 0.029;
  knobGroup.add(knobBolt);
  disposables.push(knobShaftGeo, knobBulbGeo, knobBoltGeo);

  // Crank contact point centered on the protruding crank handle knob ("cabo da manivela"), clear of blades & outer line
  const crankAnchor = new THREE.Object3D();
  crankAnchor.position.set(
    0.012 + 0.018,
    Math.cos(crankTheta) * knobRadiusPos,
    Math.sin(crankTheta) * knobRadiusPos,
  );
  wheelGroup.add(crankAnchor);

  // =========================================================================
  // 3. POLYGONAL OUTER WOUND LINE ("Linha enrolada nas pontas das tábuas", Imagem 3)
  // =========================================================================
  // Wraps around the outer 16 blade notches (r ≈ 0.157) in multi-layer 16-sided loops!
  const lineRollGroup = new THREE.Group();
  lineRollGroup.name = 'manivela_polygonal_line_wrap';
  wheelGroup.add(lineRollGroup);

  const notchCoilRadius = 0.157;
  const layerMatList: THREE.MeshStandardMaterial[] = [];
  const ringMeshes: THREE.Mesh[] = [];
  const coilTiers = 4;
  for (let t = 0; t < coilTiers; t++) {
    const rRing = notchCoilRadius - 0.0018 + t * 0.0014;
    const xOffset = (t - (coilTiers - 1) * 0.5) * 0.0018;
    const tierMat =
      t === 0
        ? lineRollMat
        : new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            roughness: 0.65,
            metalness: 0.05,
          });
    if (t > 0) disposables.push(tierMat);
    layerMatList.push(tierMat);
    // 16 tubular segments exactly matching the 16 radial blade notches -> crisp polygon wrap!
    const ringGeo = new THREE.TorusGeometry(rRing, 0.0022, 6, 16);
    ringGeo.rotateY(Math.PI / 2);
    // Align vertex corners with the 16 blade angles (11.25 + k * 22.5 deg)
    ringGeo.rotateX((11.25 * Math.PI) / 180);
    const ringMesh = new THREE.Mesh(ringGeo, tierMat);
    ringMesh.position.x = xOffset;
    lineRollGroup.add(ringMesh);
    ringMeshes.push(ringMesh);
    disposables.push(ringGeo);
  }

  const setWoundFillRatio = (fillRatio: number) => {
    const clamped = Math.max(0, Math.min(1, fillRatio));
    const rScale = woundFillToRadialScale(clamped);
    // Keep outer polygonal line snug within the 0.155..0.161 outer notch range while visibly shrinking toward empty
    const s = 0.945 + ((rScale - 0.972) / 0.126) * 0.072;
    lineRollGroup.scale.set(0.55 + clamped * 0.65, s, s);
    for (let i = 0; i < ringMeshes.length; i++) {
      ringMeshes[i].visible = clamped > (i === 0 ? 0.005 : i * 0.24);
    }
  };

  const setLineColor = (hex: number) => {
    for (const mat of layerMatList) {
      mat.color.setHex(hex);
    }
  };

  const setWoundSegments = (
    layers: ReadonlyArray<{ colorHex: number; fillFraction: number }>,
  ) => {
    const visibleLayers = layers.filter((l) => l.fillFraction > 0.001);
    if (visibleLayers.length === 0) return;
    const baseHex = visibleLayers[0].colorHex;
    for (let t = 0; t < layerMatList.length; t++) {
      const layer = visibleLayers[Math.min(t, visibleLayers.length - 1)];
      layerMatList[t].color.setHex(layer?.colorHex ?? baseHex);
    }
  };

  return {
    group,
    stationaryGroup,
    wheelGroup,
    lineRollGroup,
    spoolExitAnchor,
    guideAnchor,
    crankAnchor,
    manoplaLocalCenter,
    setWoundFillRatio,
    setLineColor,
    setWoundSegments,
    dispose: () => {},
  };
}
