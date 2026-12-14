import * as THREE from 'three';
import {
  buildCustomCarretilha,
  getBotCarretilhaVariantById,
  type CustomCarretilhaInstance,
} from './botCarretilha';
import {
  EYE_COLOR_OPTIONS,
  resolveSkinColors,
  type BottomStyleId,
  type FacialHairId,
  type HairStyleId,
  type HatStyleId,
  type PlayerAppearanceConfig,
  type ShoeStyleId,
  type TopStyleId,
} from './characterAppearance';
import { buildBrazilianKite, type BrazilianKiteInstance } from './kiteModel';
import { buildMarimbaModel, type MarimbaModelInstance } from './marimbaModels';
import type { MarimbaColorId, MarimbaId } from './marimbaCatalog';
import { getCarretilhaShopSpecById, getBambooSpecById, type BambooId } from './shopCatalog';
import { getManivelaShopSpecById } from './manivelaCatalog';
import { buildCustomManivela, type CustomManivelaInstance } from './manivelaModels';
import { buildBambooPoleModel, type BambooModelInstance } from './bambooModels';
import { buildTubinhoSpool3D, type TubinhoSpoolInstance } from './tubinhoModel';
import type { KiteCustomizationConfig } from './kiteCustomization';
import { kiteHasRabiola } from './kiteInventory';
import { naturalizeFabricColor } from './materialShaders';

export interface HumanCharacterAnimationInput {
  mode:
    | 'idle'
    | 'walk'
    | 'run'
    | 'airborne'
    | 'bike'
    | 'car'
    | 'kite_launching'
    | 'kite_collecting'
    | 'kite_pickup_ground'
    | 'kite_flying'
    | 'kite_reeling_broken'
    | 'kite_shocked'
    | 'recovering'
    | 'bamboo'
    | 'marimba';
  elapsedTime: number;
  walkDistance: number;
  speedMps: number;
  aiSeed?: number;
  /** Local head target look pitch (+up, -down) and yaw */
  headPitch?: number;
  headYaw?: number;
  /** Kite flight & action details */
  isPulling?: boolean;
  isReelingIn?: boolean;
  isLettingOut?: boolean;
  windingPhase?: number;
  launchProgress?: number;
  collectProgress?: number;
  pickupProgress?: number;
  /** Left hand holding carretilha/manivela while walking/idle on foot */
  holdingLeftGear?: boolean;
  hasManivelaEquipped?: boolean;
  /** Bike / Car steering details */
  pedalPhase?: number;
  steerAngle?: number;
  isCarDriver?: boolean;
  headOffsetX?: number;
  headOffsetY?: number;
  headOffsetZ?: number;
  /** Bamboo poke alpha 0..1 */
  bambooSwingAlpha?: number;
  bambooBlockedFraction?: number;
  bambooBendX?: number;
  /** Marimba phase & charge/reel kinematics */
  marimbaPhase?: string;
  marimbaChargeAlpha?: number;
  marimbaThrowAlpha?: number;
  marimbaReelPhase?: number;
}

interface SharedHumanGeometries {
  torsoBareGeo: THREE.BufferGeometry;
  torsoShirtGeo: THREE.BufferGeometry;
  torsoTankGeo: THREE.BufferGeometry;
  collarCrewGeo: THREE.BufferGeometry;
  collarTankGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;
  pelvisBareGeo: THREE.BufferGeometry;
  pelvisShortsGeo: THREE.BufferGeometry;
  pelvisJeansGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  noseGeo: THREE.BufferGeometry;
  earGeo: THREE.BufferGeometry;
  eyeScleraGeo: THREE.BufferGeometry;
  eyeIrisGeo: THREE.BufferGeometry;
  eyePupilGeo: THREE.BufferGeometry;
  eyebrowGeo: THREE.BufferGeometry;
  mouthGeo: THREE.BufferGeometry;
  deltoidGeo: THREE.BufferGeometry;
  sleeveCapGeo: THREE.BufferGeometry;
  upperArmGeo: THREE.BufferGeometry;
  sleeveShortGeo: THREE.BufferGeometry;
  sleeveLongUpperGeo: THREE.BufferGeometry;
  elbowGeo: THREE.BufferGeometry;
  sleeveLongElbowGeo: THREE.BufferGeometry;
  forearmGeo: THREE.BufferGeometry;
  sleeveLongForearmGeo: THREE.BufferGeometry;
  cuffLongGeo: THREE.BufferGeometry;
  handPalmGeo: THREE.BufferGeometry;
  handThumbGeo: THREE.BufferGeometry;
  handFingersGeo: THREE.BufferGeometry;
  thighGeo: THREE.BufferGeometry;
  shortTactelThighGeo: THREE.BufferGeometry;
  bermudaJeansThighGeo: THREE.BufferGeometry;
  pantsThighGeo: THREE.BufferGeometry;
  kneeGeo: THREE.BufferGeometry;
  pantsKneeGeo: THREE.BufferGeometry;
  shinGeo: THREE.BufferGeometry;
  pantsJeansShinGeo: THREE.BufferGeometry;
  pantsJoggerShinGeo: THREE.BufferGeometry;
  joggerCuffGeo: THREE.BufferGeometry;
  drawstringGeo: THREE.BufferGeometry;
  beltLoopGeo: THREE.BufferGeometry;
  buttonGeo: THREE.BufferGeometry;
  footBareGeo: THREE.BufferGeometry;
  chineloSoleGeo: THREE.BufferGeometry;
  chineloStrapGeo: THREE.BufferGeometry;
  sneakerSkateGeo: THREE.BufferGeometry;
  sneakerSportGeo: THREE.BufferGeometry;
  sneakerHighGeo: THREE.BufferGeometry;
  sneakerSoleGeo: THREE.BufferGeometry;
  sneakerLacesGeo: THREE.BufferGeometry;
  hairGeos: Record<Exclude<HairStyleId, 'careca'>, THREE.BufferGeometry>;
  hatCapCrownGeo: THREE.BufferGeometry;
  hatCapButtonGeo: THREE.BufferGeometry;
  hatCapCurvedBrimGeo: THREE.BufferGeometry;
  hatCapFlatBrimGeo: THREE.BufferGeometry;
  hatSunCrownGeo: THREE.BufferGeometry;
  hatSunBrimGeo: THREE.BufferGeometry;
  hatSunNeckFlapGeo: THREE.BufferGeometry;
  hatSunCordGeo: THREE.BufferGeometry;
  hatBucketCrownGeo: THREE.BufferGeometry;
  hatBucketBrimGeo: THREE.BufferGeometry;
  facialHairGeos: Record<Exclude<FacialHairId, 'liso'>, THREE.BufferGeometry>;
  strapChestGeo: THREE.BufferGeometry;
  strapWaistGeo: THREE.BufferGeometry;
  coiledRabiolaGeo: THREE.BufferGeometry;
  coiledRabiolaBandGeo: THREE.BufferGeometry;
}

interface SharedFabricTextures {
  cottonMap: THREE.CanvasTexture | null;
  denimMap: THREE.CanvasTexture | null;
  skinMicroMap: THREE.CanvasTexture | null;
}

let cachedGeometries: SharedHumanGeometries | null = null;
let cachedTextures: SharedFabricTextures | null = null;

function createLoftedGeometry(
  rings: ReadonlyArray<{
    y: number;
    zOffset?: number;
    rx: number;
    rz: number;
    frontBulge?: number;
    backHollow?: number;
  }>,
  radialSegs = 16,
  capBottom = false,
  capTop = false,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = r / Math.max(1, rings.length - 1);
    const zOff = ring.zOffset ?? 0;
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const x = cosT * ring.rx;
      let z = sinT * ring.rz + zOff;

      // In Three.js forward is -Z (sinT < 0)
      if (ring.frontBulge && sinT < 0) {
        const chestLobe = Math.abs(Math.sin(theta * 2)) * 0.35 + 0.65;
        z -= -sinT * ring.frontBulge * chestLobe;
      }
      if (ring.backHollow && sinT > 0.4) {
        z -= (sinT - 0.4) * ring.backHollow * Math.max(0, 1 - Math.abs(cosT) * 2.4);
      }
      positions.push(x, ring.y, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = r * stride + j;
      const b = a + 1;
      const c = (r + 1) * stride + j;
      const d = c + 1;
      // Outward CCW winding when rings ascend (+Y) and theta steps +X -> +Z
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capBottom && rings.length > 0) {
    const cIdx = positions.length / 3;
    const first = rings[0];
    positions.push(0, first.y, first.zOffset ?? 0);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j++) {
      indices.push(j, j + 1, cIdx);
    }
  }
  if (capTop && rings.length > 0) {
    const cIdx = positions.length / 3;
    const last = rings[rings.length - 1];
    positions.push(0, last.y, last.zOffset ?? 0);
    uvs.push(0.5, 1);
    const start = (rings.length - 1) * stride;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(start + j + 1, start + j, cIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function deformHeadSpherePoint(ix: number, iy: number, iz: number): [number, number, number] {
  let x = ix * 0.84;
  let y = iy * 1.15;
  let z = iz * 0.96;

  // Taper lower jaw & project chin forward (-Z)
  if (y < 0.0) {
    const jawT = Math.min(1, -y / 0.125);
    x *= 1 - jawT * 0.34;
    if (z < 0) {
      z *= 1 - jawT * 0.14;
      if (y < -0.06 && Math.abs(x) < 0.04) {
        z -= 0.012 * (1 - Math.abs(x) / 0.04);
      }
    } else {
      z *= 1 - jawT * 0.35;
    }
  }

  // Subtle brow ridge & flattened temples
  if (y > 0.01 && y < 0.055 && z < -0.05) {
    z -= 0.006 * (1 - Math.min(1, Math.abs(x) / 0.06));
  }
  if (y > -0.02 && y < 0.07) {
    x *= 0.96;
  }

  return [x, y + 0.115, z];
}

function createSculptedHeadGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.108, 24, 20);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = deformHeadSpherePoint(pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedFootGeo(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(0.088, 0.052, 0.225, 4, 3, 8);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const frontT = Math.max(0, Math.min(1, (-z + 0.1125) / 0.225)); // 0 heel (+Z), 1 toes (-Z)

    // Taper heel narrow, widen forefoot slightly, round toe tip
    const widthScale =
      frontT < 0.35
        ? 0.74 + (frontT / 0.35) * 0.22
        : frontT < 0.8
          ? 0.96 + ((frontT - 0.35) / 0.45) * 0.08
          : 1.04 - ((frontT - 0.8) / 0.2) * 0.24;
    x *= widthScale;

    // Top slope (instep down toward toes)
    if (y > 0) {
      const topH = 1.05 - frontT * 0.52;
      y = -0.026 + (y + 0.026) * topH;
      // Subtle toe ridge separation near tip
      if (frontT > 0.84) {
        y -= 0.004 * Math.abs(Math.sin(x * 110));
      }
    } else {
      // Flat sole bottom at local y = 0 (shifted +0.026 later)
      y = -0.026;
    }

    pos.setXYZ(i, x, y + 0.026, z - 0.044);
  }
  geo.computeVertexNormals();
  return geo;
}

function mergeBufferGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const converted = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of converted) {
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let vOffset = 0;
  for (const g of converted) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const idx3 = (vOffset + i) * 3;
      const idx2 = (vOffset + i) * 2;
      positions[idx3] = pos.getX(i);
      positions[idx3 + 1] = pos.getY(i);
      positions[idx3 + 2] = pos.getZ(i);
      normals[idx3] = norm ? norm.getX(i) : 0;
      normals[idx3 + 1] = norm ? norm.getY(i) : 1;
      normals[idx3 + 2] = norm ? norm.getZ(i) : 0;
      uvs[idx2] = uv ? uv.getX(i) : 0;
      uvs[idx2 + 1] = uv ? uv.getY(i) : 0;
    }
    vOffset += pos.count;
    if (g !== geos[converted.indexOf(g)]) {
      g.dispose();
    }
  }
  for (const g of geos) {
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return merged;
}

function createSculptedHairCap(opts: {
  frontRimY: number;
  sideRimY: number;
  backRimY: number;
  sideThickness: number;
  topThickness: number;
  crownBoost: number;
  flatTop?: boolean;
}): THREE.BufferGeometry {
  const radSegs = 28;
  const ringSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const R = 0.108;

  for (let r = 0; r <= ringSegs; r++) {
    const s = r / ringSegs; // 0 = hairline rim, 1 = crown apex
    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const theta = u * Math.PI * 2; // 0 = -Z front, +PI/2 = +X, PI = +Z back
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Smooth hairline around forehead, temples, and nape
      let rimY: number;
      if (cosT >= 0) {
        // Front (-Z) -> Sides
        rimY = opts.sideRimY + (opts.frontRimY - opts.sideRimY) * Math.pow(cosT, 1.4);
      } else {
        // Sides -> Back (+Z)
        rimY = opts.sideRimY + (opts.backRimY - opts.sideRimY) * Math.pow(-cosT, 1.25);
      }

      const targetHeadY = rimY + (0.239 - rimY) * s;
      const ySphere = Math.max(-0.08, Math.min(R, (targetHeadY - 0.115) / 1.15));
      const sinPhi = Math.max(-0.999, Math.min(1, ySphere / R));
      const cosPhi = Math.sqrt(Math.max(0, 1 - sinPhi * sinPhi));

      const ix = sinT * cosPhi * R;
      const iy = sinPhi * R;
      const iz = -cosT * cosPhi * R;
      const [hx, hy, hz] = deformHeadSpherePoint(ix, iy, iz);

      const dx = hx;
      const dy = hy - 0.115;
      const dz = hz;
      const len = Math.hypot(dx, dy, dz) || 1;
      const nx = dx / len;
      const ny = dy / len;
      const nz = dz / len;

      // Tuck rim -1.5mm inside skull at s=0 so hairline never floats, ramp smoothly outward
      const sideMix = Math.min(1, s / 0.25);
      const radialBase =
        opts.sideThickness + (opts.topThickness - opts.sideThickness) * Math.pow(s, 0.75);
      const thick = s === 0 ? -0.0015 : -0.0015 * (1 - sideMix) + radialBase * sideMix;

      let px = hx + nx * thick;
      let py = hy + ny * thick + Math.pow(s, 1.4) * opts.crownBoost;
      const pz = hz + nz * thick;

      if (opts.flatTop && s > 0.78) {
        const flattenT = (s - 0.78) / 0.22;
        py = py * (1 - flattenT * 0.25) + (0.239 + opts.topThickness + opts.crownBoost) * (flattenT * 0.25);
      }

      positions.push(px, py, pz);
      uvs.push(u, s);
    }
  }

  const stride = radSegs + 1;
  for (let r = 0; r < ringSegs; r++) {
    for (let j = 0; j < radSegs; j++) {
      const a = r * stride + j;
      const b = a + 1;
      const c = (r + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildHairGeometries(): Record<
  Exclude<HairStyleId, 'careca'>,
  THREE.BufferGeometry
> {
  // 1. Degradê militar (tight top crop + high skin fade)
  const degrade_militar = createSculptedHairCap({
    frontRimY: 0.174,
    sideRimY: 0.156,
    backRimY: 0.128,
    sideThickness: 0.0035,
    topThickness: 0.009,
    crownBoost: 0.006,
    flatTop: true,
  });

  // 2. Curto social
  const curto_social = (() => {
    const base = createSculptedHairCap({
      frontRimY: 0.170,
      sideRimY: 0.136,
      backRimY: 0.098,
      sideThickness: 0.009,
      topThickness: 0.014,
      crownBoost: 0.010,
    });
    const sweep = new THREE.SphereGeometry(0.062, 12, 10);
    sweep.scale(1.18, 0.42, 1.32);
    sweep.rotateZ(-0.14);
    sweep.translate(0.014, 0.238, -0.022);
    return mergeBufferGeometries([base, sweep]);
  })();

  // 3. Topete ondulado
  const topete_ondulado = (() => {
    const base = createSculptedHairCap({
      frontRimY: 0.172,
      sideRimY: 0.146,
      backRimY: 0.108,
      sideThickness: 0.007,
      topThickness: 0.013,
      crownBoost: 0.011,
    });
    const crest = new THREE.SphereGeometry(0.062, 14, 12);
    crest.scale(1.06, 0.78, 1.48);
    crest.rotateX(-0.26);
    crest.translate(0, 0.246, -0.036);
    const wave = new THREE.SphereGeometry(0.044, 12, 10);
    wave.scale(1.12, 0.70, 1.15);
    wave.rotateX(-0.35);
    wave.translate(0, 0.236, -0.072);
    return mergeBufferGeometries([base, crest, wave]);
  })();

  // 4. Moicano disfarçado
  const moicano_disfarcado = (() => {
    const parts: THREE.BufferGeometry[] = [
      createSculptedHairCap({
        frontRimY: 0.174,
        sideRimY: 0.156,
        backRimY: 0.122,
        sideThickness: 0.0035,
        topThickness: 0.009,
        crownBoost: 0.006,
      }),
    ];
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.ConeGeometry(0.032, 0.064, 8);
      puff.rotateX(-0.28 + i * 0.24);
      const t = i / 5;
      puff.translate(0, 0.258 - Math.abs(t - 0.35) * 0.032, -0.062 + i * 0.030);
      parts.push(puff);
    }
    return mergeBufferGeometries(parts);
  })();

  // 5. Cacheado médio
  const cacheado_medio = (() => {
    const parts: THREE.BufferGeometry[] = [
      createSculptedHairCap({
        frontRimY: 0.168,
        sideRimY: 0.132,
        backRimY: 0.092,
        sideThickness: 0.012,
        topThickness: 0.016,
        crownBoost: 0.012,
      }),
    ];
    const curls: Array<[number, number, number, number]> = [
      [0, 0.255, -0.056, 0.038],
      [-0.046, 0.244, -0.046, 0.036],
      [0.046, 0.244, -0.046, 0.036],
      [-0.074, 0.214, -0.012, 0.035],
      [0.074, 0.214, -0.012, 0.035],
      [-0.080, 0.178, 0.025, 0.032],
      [0.080, 0.178, 0.025, 0.032],
      [0, 0.264, 0.004, 0.044],
      [-0.046, 0.252, 0.006, 0.040],
      [0.046, 0.252, 0.006, 0.040],
      [-0.052, 0.236, 0.054, 0.038],
      [0.052, 0.236, 0.054, 0.038],
      [0, 0.246, 0.058, 0.040],
      [0, 0.205, 0.088, 0.038],
      [-0.044, 0.182, 0.082, 0.034],
      [0.044, 0.182, 0.082, 0.034],
    ];
    for (const [cx, cy, cz, r] of curls) {
      const c = new THREE.SphereGeometry(r, 9, 8);
      c.translate(cx, cy, cz);
      parts.push(c);
    }
    return mergeBufferGeometries(parts);
  })();

  // 6. Black Power / Afro
  const afro_black = (() => {
    const parts: THREE.BufferGeometry[] = [
      createSculptedHairCap({
        frontRimY: 0.168,
        sideRimY: 0.128,
        backRimY: 0.088,
        sideThickness: 0.018,
        topThickness: 0.028,
        crownBoost: 0.024,
      }),
    ];
    const main = new THREE.SphereGeometry(0.140, 18, 14);
    main.scale(1.02, 0.96, 1.02);
    main.translate(0, 0.194, 0.014);
    parts.push(main);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const lobe = new THREE.SphereGeometry(0.054, 8, 8);
      lobe.translate(
        Math.cos(ang) * 0.098,
        0.214 + (i % 2) * 0.022,
        0.014 + Math.sin(ang) * 0.094,
      );
      parts.push(lobe);
    }
    return mergeBufferGeometries(parts);
  })();

  // 7. Franja Skater
  const franja_skater = (() => {
    const base = createSculptedHairCap({
      frontRimY: 0.162,
      sideRimY: 0.118,
      backRimY: 0.072,
      sideThickness: 0.014,
      topThickness: 0.018,
      crownBoost: 0.014,
    });
    const bangs = new THREE.BoxGeometry(0.146, 0.044, 0.074);
    bangs.rotateZ(-0.18);
    bangs.rotateX(0.22);
    bangs.translate(-0.010, 0.186, -0.072);
    const back = new THREE.CylinderGeometry(
      0.092,
      0.100,
      0.078,
      14,
      1,
      false,
      -Math.PI * 0.35,
      Math.PI * 0.70,
    );
    back.translate(0, 0.096, 0.018);
    return mergeBufferGeometries([base, bangs, back]);
  })();

  // 8. Tranças Nagô
  const trancas_nago = (() => {
    const parts: THREE.BufferGeometry[] = [
      createSculptedHairCap({
        frontRimY: 0.174,
        sideRimY: 0.144,
        backRimY: 0.104,
        sideThickness: 0.006,
        topThickness: 0.009,
        crownBoost: 0.006,
      }),
    ];
    for (let b = -3; b <= 3; b++) {
      const xBase = b * 0.020;
      const curvePts: THREE.Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const frac = s / 10;
        const zAng = -0.92 + frac * 2.15; // front (-Z) -> crown -> nape (+Z)
        const iy = Math.cos(zAng) * 0.108;
        const iz = Math.sin(zAng) * 0.108;
        const ix = xBase * (1 - Math.abs(zAng) * 0.14);
        const rLen = Math.hypot(ix, iy, iz) || 1;
        const [hx, hy, hz] = deformHeadSpherePoint(
          (ix / rLen) * 0.108,
          (iy / rLen) * 0.108,
          (iz / rLen) * 0.108,
        );
        const outLen = Math.hypot(hx, hy - 0.115, hz) || 1;
        const lift = 0.012;
        curvePts.push(
          new THREE.Vector3(
            hx + (hx / outLen) * lift,
            hy + ((hy - 0.115) / outLen) * lift,
            hz + (hz / outLen) * lift,
          ),
        );
      }
      const braidArch = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(curvePts),
        14,
        0.0085,
        6,
        false,
      );
      parts.push(braidArch);

      // Hanging back braid tail
      const tail = new THREE.CylinderGeometry(0.008, 0.0055, 0.088, 6);
      tail.rotateX(0.16);
      tail.translate(xBase * 0.85, 0.068, 0.098);
      parts.push(tail);
    }
    return mergeBufferGeometries(parts);
  })();

  // 9. Coque Samurai
  const coque_samurai = (() => {
    const base = createSculptedHairCap({
      frontRimY: 0.172,
      sideRimY: 0.144,
      backRimY: 0.108,
      sideThickness: 0.009,
      topThickness: 0.014,
      crownBoost: 0.010,
    });
    const tie = new THREE.TorusGeometry(0.024, 0.007, 6, 10);
    tie.rotateX(Math.PI * 0.35);
    tie.translate(0, 0.205, 0.102);
    const bun = new THREE.SphereGeometry(0.044, 12, 10);
    bun.scale(0.95, 0.88, 1.15);
    bun.translate(0, 0.212, 0.128);
    return mergeBufferGeometries([base, tie, bun]);
  })();

  return {
    degrade_militar,
    curto_social,
    topete_ondulado,
    moicano_disfarcado,
    cacheado_medio,
    afro_black,
    franja_skater,
    trancas_nago,
    coque_samurai,
  };
}

function getSharedHumanGeometries(): SharedHumanGeometries {
  if (cachedGeometries) return cachedGeometries;

  // Anatomical Bare Torso (waist y=0.0 -> clavicle y=0.49)
  const torsoBareGeo = createLoftedGeometry(
    [
      { y: 0.0, rx: 0.138, rz: 0.096 },
      { y: 0.10, rx: 0.134, rz: 0.094 },
      { y: 0.22, rx: 0.152, rz: 0.104, frontBulge: 0.012, backHollow: 0.01 },
      { y: 0.35, rx: 0.178, rz: 0.114, frontBulge: 0.022, backHollow: 0.014 },
      { y: 0.44, rx: 0.184, rz: 0.104, frontBulge: 0.014 },
      { y: 0.49, rx: 0.092, rz: 0.072 },
    ],
    20,
    true,
    true,
  );

  // Fitted Shirt Torso (camiseta / manga longa)
  const torsoShirtGeo = createLoftedGeometry(
    [
      { y: -0.020, rx: 0.168, rz: 0.122 },
      { y: 0.09, rx: 0.155, rz: 0.112 },
      { y: 0.22, rx: 0.166, rz: 0.118, frontBulge: 0.014, backHollow: 0.008 },
      { y: 0.35, rx: 0.190, rz: 0.126, frontBulge: 0.022, backHollow: 0.01 },
      { y: 0.445, rx: 0.196, rz: 0.116, frontBulge: 0.014 },
      { y: 0.494, rx: 0.114, rz: 0.082 },
    ],
    20,
    true,
    true,
  );

  // Tank top (regata) leaving collarbone/deltoids cleanly exposed while staying outside chest/back skin
  const torsoTankGeo = createLoftedGeometry(
    [
      { y: -0.020, rx: 0.167, rz: 0.121 },
      { y: 0.09, rx: 0.153, rz: 0.111 },
      { y: 0.22, rx: 0.164, rz: 0.117, frontBulge: 0.016 },
      { y: 0.35, rx: 0.184, rz: 0.126, frontBulge: 0.026 },
      { y: 0.435, rx: 0.136, rz: 0.116, frontBulge: 0.018 },
      { y: 0.482, rx: 0.098, rz: 0.086 },
    ],
    20,
    true,
    true,
  );

  const collarCrewGeo = new THREE.TorusGeometry(0.078, 0.013, 8, 20);
  collarCrewGeo.rotateX(Math.PI / 2 + 0.18);
  collarCrewGeo.scale(1.12, 1, 0.98);
  collarCrewGeo.translate(0, 0.490, -0.01);

  const collarTankGeo = new THREE.TorusGeometry(0.084, 0.011, 8, 20);
  collarTankGeo.rotateX(Math.PI / 2 + 0.34);
  collarTankGeo.scale(1.04, 1, 1.14);
  collarTankGeo.translate(0, 0.456, -0.022);

  const neckGeo = createLoftedGeometry(
    [
      { y: 0.455, zOffset: -0.004, rx: 0.064, rz: 0.062 },
      { y: 0.525, zOffset: -0.008, rx: 0.053, rz: 0.053 },
      { y: 0.585, zOffset: -0.010, rx: 0.051, rz: 0.052 },
    ],
    14,
  );

  const pelvisBareGeo = createLoftedGeometry(
    [
      { y: -0.09, rx: 0.145, rz: 0.102 },
      { y: -0.02, rx: 0.152, rz: 0.105 },
      { y: 0.06, rx: 0.142, rz: 0.098 },
    ],
    16,
    true,
    true,
  );

  const pelvisShortsGeo = createLoftedGeometry(
    [
      { y: -0.108, rx: 0.168, rz: 0.120 },
      { y: -0.02, rx: 0.166, rz: 0.118 },
      { y: 0.058, rx: 0.154, rz: 0.110 },
    ],
    18,
    true,
    true,
  );

  const pelvisJeansGeo = createLoftedGeometry(
    [
      { y: -0.108, rx: 0.166, rz: 0.118 },
      { y: -0.02, rx: 0.164, rz: 0.116 },
      { y: 0.058, rx: 0.152, rz: 0.109 },
    ],
    18,
    true,
    true,
  );

  const headGeo = createSculptedHeadGeo();

  const noseGeo = new THREE.ConeGeometry(0.015, 0.044, 6);
  noseGeo.rotateX(-Math.PI * 0.44);
  noseGeo.scale(0.85, 1, 1.05);
  noseGeo.translate(0, 0.104, -0.098);

  const earGeo = new THREE.SphereGeometry(0.021, 8, 8);
  earGeo.scale(0.36, 1.15, 0.72);

  const eyeScleraGeo = new THREE.SphereGeometry(0.0125, 10, 8);
  eyeScleraGeo.scale(1.15, 0.72, 0.7);
  const eyeIrisGeo = new THREE.CircleGeometry(0.0068, 12);
  eyeIrisGeo.rotateY(Math.PI);
  const eyePupilGeo = new THREE.CircleGeometry(0.0034, 10);
  eyePupilGeo.rotateY(Math.PI);

  const eyebrowGeo = new THREE.BoxGeometry(0.030, 0.006, 0.009);
  const mouthGeo = new THREE.SphereGeometry(0.017, 10, 6);
  mouthGeo.scale(1.25, 0.34, 0.52);

  // Arms
  const deltoidGeo = new THREE.SphereGeometry(0.055, 12, 10);
  deltoidGeo.scale(0.95, 1.04, 0.95);

  const sleeveCapGeo = new THREE.SphereGeometry(0.062, 14, 12);
  sleeveCapGeo.scale(0.98, 1.04, 0.98);

  const upperArmGeo = createLoftedGeometry(
    [
      { y: -0.27, rx: 0.041, rz: 0.040 },
      { y: -0.14, rx: 0.048, rz: 0.047 },
      { y: -0.03, rx: 0.051, rz: 0.050 },
      { y: 0.01, rx: 0.048, rz: 0.048 },
    ],
    14,
    true,
    true,
  );

  const sleeveShortGeo = createLoftedGeometry(
    [
      { y: -0.175, rx: 0.059, rz: 0.058 },
      { y: -0.10, rx: 0.060, rz: 0.059 },
      { y: -0.02, rx: 0.062, rz: 0.061 },
      { y: 0.018, rx: 0.059, rz: 0.059 },
    ],
    16,
    true,
    true,
  );

  const sleeveLongUpperGeo = createLoftedGeometry(
    [
      { y: -0.275, rx: 0.049, rz: 0.048 },
      { y: -0.14, rx: 0.056, rz: 0.055 },
      { y: -0.02, rx: 0.061, rz: 0.060 },
      { y: 0.018, rx: 0.059, rz: 0.059 },
    ],
    16,
    true,
    true,
  );

  const elbowGeo = new THREE.SphereGeometry(0.040, 10, 8);
  const sleeveLongElbowGeo = new THREE.SphereGeometry(0.049, 12, 10);

  const forearmGeo = createLoftedGeometry(
    [
      { y: -0.24, rx: 0.029, rz: 0.024 },
      { y: -0.14, rx: 0.036, rz: 0.033 },
      { y: -0.05, rx: 0.042, rz: 0.040 },
      { y: 0.0, rx: 0.039, rz: 0.038 },
    ],
    14,
    true,
    true,
  );

  const sleeveLongForearmGeo = createLoftedGeometry(
    [
      { y: -0.222, rx: 0.037, rz: 0.033 },
      { y: -0.13, rx: 0.044, rz: 0.041 },
      { y: -0.04, rx: 0.049, rz: 0.047 },
      { y: 0.005, rx: 0.047, rz: 0.046 },
    ],
    16,
    true,
    true,
  );

  const cuffLongGeo = new THREE.CylinderGeometry(0.036, 0.034, 0.026, 14);
  cuffLongGeo.scale(1.0, 1, 0.88);
  cuffLongGeo.translate(0, -0.215, 0);

  // Hand (palm + curled fingers + thumb extending along -Y)
  const handPalmGeo = new THREE.BoxGeometry(0.052, 0.072, 0.026);
  handPalmGeo.translate(0, -0.036, 0);

  const handFingersGeo = new THREE.BoxGeometry(0.048, 0.062, 0.022);
  handFingersGeo.rotateX(0.32);
  handFingersGeo.translate(0, -0.088, -0.011);

  const handThumbGeo = new THREE.CylinderGeometry(0.009, 0.010, 0.046, 8);
  handThumbGeo.rotateX(0.52);
  handThumbGeo.translate(0, -0.045, -0.022);

  // Legs (hip -> knee y=-0.42, knee -> ankle y=-0.40)
  const thighGeo = createLoftedGeometry(
    [
      { y: -0.42, rx: 0.056, rz: 0.056 },
      { y: -0.28, rx: 0.069, rz: 0.070 },
      { y: -0.12, rx: 0.079, rz: 0.081 },
      { y: 0.01, rx: 0.082, rz: 0.082 },
    ],
    14,
    true,
    true,
  );

  const shortTactelThighGeo = createLoftedGeometry(
    [
      { y: -0.23, rx: 0.098, rz: 0.098 },
      { y: -0.12, rx: 0.100, rz: 0.100 },
      { y: 0.04, rx: 0.106, rz: 0.105 },
    ],
    16,
    true,
    true,
  );

  const bermudaJeansThighGeo = createLoftedGeometry(
    [
      { y: -0.35, rx: 0.084, rz: 0.085 },
      { y: -0.18, rx: 0.094, rz: 0.095 },
      { y: 0.04, rx: 0.105, rz: 0.104 },
    ],
    16,
    true,
    true,
  );

  const pantsThighGeo = createLoftedGeometry(
    [
      { y: -0.42, rx: 0.074, rz: 0.075 },
      { y: -0.22, rx: 0.088, rz: 0.089 },
      { y: 0.04, rx: 0.105, rz: 0.104 },
    ],
    16,
    true,
    true,
  );

  const kneeGeo = new THREE.SphereGeometry(0.055, 10, 8);
  const pantsKneeGeo = new THREE.SphereGeometry(0.073, 12, 10);

  const shinGeo = createLoftedGeometry(
    [
      { y: -0.40, rx: 0.038, rz: 0.040 },
      { y: -0.26, rx: 0.044, rz: 0.046 },
      { y: -0.13, rx: 0.056, rz: 0.060, backHollow: -0.012 },
      { y: 0.0, rx: 0.054, rz: 0.054 },
    ],
    14,
    true,
    true,
  );

  const pantsJeansShinGeo = createLoftedGeometry(
    [
      { y: -0.405, rx: 0.068, rz: 0.070 },
      { y: -0.22, rx: 0.071, rz: 0.073 },
      { y: 0.01, rx: 0.074, rz: 0.075 },
    ],
    16,
    true,
    true,
  );

  const pantsJoggerShinGeo = createLoftedGeometry(
    [
      { y: -0.365, rx: 0.061, rz: 0.063 },
      { y: -0.20, rx: 0.068, rz: 0.070 },
      { y: 0.01, rx: 0.073, rz: 0.074 },
    ],
    16,
    true,
    true,
  );

  const joggerCuffGeo = new THREE.CylinderGeometry(0.054, 0.045, 0.046, 14);
  joggerCuffGeo.translate(0, -0.382, 0);

  // Shorts drawstring (hanging below shirt hem) & Denim details (tucked cleanly inside shirt hem)
  const drawstringGeo = (() => {
    const l = new THREE.CylinderGeometry(0.0042, 0.0042, 0.088, 6);
    l.rotateZ(0.14);
    l.translate(-0.012, -0.058, -0.122);
    const r = new THREE.CylinderGeometry(0.0042, 0.0042, 0.088, 6);
    r.rotateZ(-0.14);
    r.translate(0.012, -0.058, -0.122);
    return mergeBufferGeometries([l, r]);
  })();

  const beltLoopGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const bx of [-0.11, -0.045, 0.045, 0.11]) {
      const lp = new THREE.BoxGeometry(0.012, 0.036, 0.008);
      lp.translate(bx, 0.018, -0.114);
      parts.push(lp);
    }
    return mergeBufferGeometries(parts);
  })();

  const buttonGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.006, 10);
  buttonGeo.rotateX(Math.PI / 2);
  buttonGeo.translate(0, 0.018, -0.116);

  // Footwear
  const footBareGeo = createSculptedFootGeo();

  const chineloSoleGeo = (() => {
    const g = new THREE.BoxGeometry(0.110, 0.019, 0.246, 4, 2, 10);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const frontT = Math.max(0, Math.min(1, (-z + 0.123) / 0.246));
      const scaleW =
        frontT < 0.30
          ? 0.80 + (frontT / 0.30) * 0.22
          : frontT < 0.82
            ? 1.02
            : 1.02 - ((frontT - 0.82) / 0.18) * 0.24;
      x *= scaleW;
      pos.setXYZ(i, x, y + 0.0095, z - 0.045);
    }
    g.computeVertexNormals();
    return g;
  })();

  const chineloStrapGeo = (() => {
    const leftWing = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.047, 0.018, -0.028),
        new THREE.Vector3(-0.040, 0.050, -0.052),
        new THREE.Vector3(-0.025, 0.064, -0.080),
        new THREE.Vector3(-0.010, 0.056, -0.106),
      ]),
      12,
      0.0072,
      8,
      false,
    );
    const rightWing = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.047, 0.018, -0.028),
        new THREE.Vector3(0.040, 0.052, -0.054),
        new THREE.Vector3(0.018, 0.065, -0.082),
        new THREE.Vector3(-0.010, 0.056, -0.106),
      ]),
      12,
      0.0072,
      8,
      false,
    );
    const toePost = new THREE.CylinderGeometry(0.0052, 0.0052, 0.040, 8);
    toePost.translate(-0.010, 0.038, -0.106);
    return mergeBufferGeometries([leftWing, rightWing, toePost]);
  })();

  const sneakerSoleGeo = (() => {
    const g = new THREE.BoxGeometry(0.104, 0.028, 0.254, 4, 2, 6);
    g.translate(0, 0.014, -0.046);
    return g;
  })();

  const sneakerLacesGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const lace = new THREE.BoxGeometry(0.046, 0.006, 0.009);
      lace.translate(0, 0.068 - i * 0.004, -0.048 - i * 0.022);
      parts.push(lace);
    }
    return mergeBufferGeometries(parts);
  })();

  const sneakerSkateGeo = (() => {
    const body = new THREE.BoxGeometry(0.098, 0.064, 0.242);
    body.translate(0, 0.052, -0.046);
    const collar = new THREE.CylinderGeometry(0.046, 0.050, 0.042, 12);
    collar.translate(0, 0.072, 0.01);
    return mergeBufferGeometries([body, collar]);
  })();

  const sneakerSportGeo = (() => {
    const body = new THREE.BoxGeometry(0.095, 0.058, 0.246);
    const pos = body.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > 0 && z < -0.04) y -= (-z - 0.04) * 0.28;
      pos.setY(i, y);
    }
    body.computeVertexNormals();
    body.translate(0, 0.050, -0.048);
    const heel = new THREE.CylinderGeometry(0.045, 0.048, 0.05, 10);
    heel.translate(0, 0.064, 0.018);
    return mergeBufferGeometries([body, heel]);
  })();

  const sneakerHighGeo = (() => {
    const body = new THREE.BoxGeometry(0.098, 0.066, 0.244);
    body.translate(0, 0.052, -0.046);
    const ankleCuff = new THREE.CylinderGeometry(0.050, 0.052, 0.092, 12);
    ankleCuff.translate(0, 0.105, 0.006);
    return mergeBufferGeometries([body, ankleCuff]);
  })();

  // Hair styles
  const hairGeos = buildHairGeometries();

  // Hats (sized cleanly over degrade_militar crown at y=0.255)
  const hatCapCrownGeo = (() => {
    const dome = new THREE.SphereGeometry(0.115, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54);
    dome.scale(0.94, 1.00, 1.08);
    dome.translate(0, 0.156, 0.008);
    return dome;
  })();

  const hatCapButtonGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.008, 8);
  hatCapButtonGeo.translate(0, 0.272, 0.008);

  const hatCapCurvedBrimGeo = (() => {
    const g = new THREE.CylinderGeometry(0.108, 0.120, 0.010, 14, 1, false, Math.PI * 0.68, Math.PI * 0.64);
    g.scale(0.96, 1, 1.38);
    g.rotateX(0.12);
    g.translate(0, 0.164, -0.054);
    return g;
  })();

  const hatCapFlatBrimGeo = (() => {
    const g = new THREE.CylinderGeometry(0.114, 0.116, 0.010, 14, 1, false, Math.PI * 0.64, Math.PI * 0.72);
    g.scale(0.98, 1, 1.32);
    g.rotateX(0.02);
    g.translate(0, 0.166, -0.060);
    return g;
  })();

  // Chapéu de sol (wide brim sun/fisherman hat with rear neck flap + tucked jaw cord)
  const hatSunCrownGeo = (() => {
    const c = new THREE.CylinderGeometry(0.096, 0.112, 0.102, 18);
    c.scale(0.98, 1, 1.10);
    c.translate(0, 0.214, 0.006);
    return c;
  })();

  const hatSunBrimGeo = (() => {
    const b = new THREE.CylinderGeometry(0.114, 0.208, 0.024, 24, 1, true);
    b.scale(1.0, 1, 1.08);
    b.translate(0, 0.160, 0.004);
    return b;
  })();

  const hatSunNeckFlapGeo = (() => {
    const flap = new THREE.CylinderGeometry(0.122, 0.142, 0.20, 14, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
    flap.rotateX(-0.08);
    flap.translate(0, 0.062, 0.018);
    return flap;
  })();

  const hatSunCordGeo = (() => {
    const cord = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.096, 0.152, -0.010),
        new THREE.Vector3(-0.072, 0.078, -0.032),
        new THREE.Vector3(0.0, 0.024, -0.056),
        new THREE.Vector3(0.072, 0.078, -0.032),
        new THREE.Vector3(0.096, 0.152, -0.010),
      ]),
      18,
      0.0028,
      6,
      false,
    );
    return cord;
  })();

  const hatBucketCrownGeo = (() => {
    const c = new THREE.CylinderGeometry(0.098, 0.110, 0.100, 18);
    c.scale(0.96, 1, 1.08);
    c.translate(0, 0.214, 0.006);
    return c;
  })();

  const hatBucketBrimGeo = (() => {
    const b = new THREE.CylinderGeometry(0.109, 0.154, 0.044, 18, 1, true);
    b.scale(0.96, 1, 1.08);
    b.translate(0, 0.154, 0.006);
    return b;
  })();

  // Conforming volumetric facial hair shells built directly onto deformHeadSpherePoint (-Z = face front!)
  const createFacePatchShell = (
    yawMin: number,
    yawMax: number,
    yMin: number,
    yMax: number,
    thicknessFn: (yawNorm: number, yNorm: number) => number,
    yawSegs = 12,
    ySegs = 5,
  ): THREE.BufferGeometry => {
    const R = 0.108;
    const outerPts: THREE.Vector3[] = [];
    const innerPts: THREE.Vector3[] = [];
    for (let r = 0; r <= ySegs; r++) {
      const v = r / ySegs;
      const yHead = yMin + (yMax - yMin) * v;
      const ySphere = Math.max(-0.102, Math.min(0.09, (yHead - 0.115) / 1.15));
      const rXz = Math.sqrt(Math.max(0.0001, R * R - ySphere * ySphere));
      for (let j = 0; j <= yawSegs; j++) {
        const u = j / yawSegs;
        const yaw = yawMin + (yawMax - yawMin) * u;
        const yawNorm = u * 2 - 1;
        const ix = Math.sin(yaw) * rXz;
        const iy = ySphere;
        const iz = -Math.cos(yaw) * rXz; // yaw=0 -> -Z front of face
        const [hx, hy, hz] = deformHeadSpherePoint(ix, iy, iz);
        const ny = (hy - 0.115) * 0.45;
        const nLen = Math.hypot(hx, ny, hz) || 1;
        const nx = hx / nLen;
        const uny = ny / nLen;
        const nz = hz / nLen;
        const thick = thicknessFn(yawNorm, v);
        outerPts.push(new THREE.Vector3(hx + nx * thick, hy + uny * thick, hz + nz * thick));
        innerPts.push(new THREE.Vector3(hx - nx * 0.0015, hy - uny * 0.0015, hz - nz * 0.0015));
      }
    }

    const stride = yawSegs + 1;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const pushVert = (p: THREE.Vector3, u: number, v: number) => {
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    };

    // Outer vertices [0 .. count-1], Inner vertices [count .. 2*count-1]
    const count = outerPts.length;
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / stride);
      const j = i % stride;
      pushVert(outerPts[i], j / yawSegs, r / ySegs);
    }
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / stride);
      const j = i % stride;
      pushVert(innerPts[i], j / yawSegs, r / ySegs);
    }

    // Front (outer) face: yaw steps -X -> +X, y steps bottom -> top
    // (c-a) x (b-a) = (+Y) x (+X) = -Z (outward toward viewer!)
    for (let r = 0; r < ySegs; r++) {
      for (let j = 0; j < yawSegs; j++) {
        const a = r * stride + j;
        const b = a + 1;
        const c = (r + 1) * stride + j;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);

        const ia = count + a;
        const ib = count + b;
        const ic = count + c;
        const id = count + d;
        indices.push(ia, ib, ic);
        indices.push(ib, id, ic);
      }
    }

    // Perimeter rim stitching so edges look clean and solid
    for (let j = 0; j < yawSegs; j++) {
      // Bottom edge (r=0)
      const o0 = j;
      const o1 = j + 1;
      const i0 = count + o0;
      const i1 = count + o1;
      indices.push(o0, o1, i0);
      indices.push(o1, i1, i0);

      // Top edge (r=ySegs)
      const to0 = ySegs * stride + j;
      const to1 = to0 + 1;
      const ti0 = count + to0;
      const ti1 = count + to1;
      indices.push(to0, ti0, to1);
      indices.push(to1, ti0, ti1);
    }
    for (let r = 0; r < ySegs; r++) {
      // Left edge (j=0)
      const lo0 = r * stride;
      const lo1 = (r + 1) * stride;
      const li0 = count + lo0;
      const li1 = count + lo1;
      indices.push(lo0, li0, lo1);
      indices.push(lo1, li0, li1);

      // Right edge (j=yawSegs)
      const ro0 = r * stride + yawSegs;
      const ro1 = (r + 1) * stride + yawSegs;
      const ri0 = count + ro0;
      const ri1 = count + ro1;
      indices.push(ro0, ro1, ri0);
      indices.push(ro1, ri1, ri0);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  // Facial hair geometries (all conforming to -Z sculpted face)
  const facialHairGeos: Record<Exclude<FacialHairId, 'liso'>, THREE.BufferGeometry> = {
    barba_ralinha: (() => {
      const chin = createFacePatchShell(
        -1.22,
        1.22,
        0.010,
        0.044,
        (yn, v) => 0.0026 * (1 - Math.abs(yn) * 0.25) * (0.7 + v * 0.3),
        16,
        4,
      );
      const cheekL = createFacePatchShell(-1.26, -0.35, 0.042, 0.088, () => 0.0024, 8, 4);
      const cheekR = createFacePatchShell(0.35, 1.26, 0.042, 0.088, () => 0.0024, 8, 4);
      const stache = createFacePatchShell(
        -0.42,
        0.42,
        0.064,
        0.074,
        (yn) => 0.0026 * (1 - Math.abs(yn) * 0.3),
        10,
        2,
      );
      return mergeBufferGeometries([chin, cheekL, cheekR, stache]);
    })(),
    cavanhaque: (() => {
      const chin = createFacePatchShell(
        -0.38,
        0.38,
        0.006,
        0.043,
        (yn, v) => 0.0046 * (1 - Math.abs(yn) * 0.35) * (0.65 + v * 0.35),
        10,
        4,
      );
      const connL = createFacePatchShell(-0.40, -0.26, 0.041, 0.066, () => 0.0034, 4, 3);
      const connR = createFacePatchShell(0.26, 0.40, 0.041, 0.066, () => 0.0034, 4, 3);
      const stache = createFacePatchShell(
        -0.42,
        0.42,
        0.064,
        0.076,
        (yn) => 0.0042 * (1 - Math.abs(yn) * 0.3),
        10,
        2,
      );
      return mergeBufferGeometries([chin, connL, connR, stache]);
    })(),
    bigode: createFacePatchShell(
      -0.46,
      0.46,
      0.064,
      0.077,
      (yn) => 0.0042 * (1 - Math.abs(yn) * 0.32),
      12,
      3,
    ),
    barba_cheia: (() => {
      const jaw = createFacePatchShell(
        -1.32,
        1.32,
        0.003,
        0.045,
        (yn, v) => (0.0044 + (1 - Math.abs(yn)) * 0.0042) * (0.75 + v * 0.25),
        18,
        5,
      );
      const cheekL = createFacePatchShell(
        -1.34,
        -0.33,
        0.043,
        0.098,
        (_, v) => 0.0052 * (1 - v * 0.35),
        8,
        5,
      );
      const cheekR = createFacePatchShell(
        0.33,
        1.34,
        0.043,
        0.098,
        (_, v) => 0.0052 * (1 - v * 0.35),
        8,
        5,
      );
      const stache = createFacePatchShell(
        -0.46,
        0.46,
        0.063,
        0.077,
        (yn) => 0.0052 * (1 - Math.abs(yn) * 0.25),
        12,
        3,
      );
      return mergeBufferGeometries([jaw, cheekL, cheekR, stache]);
    })(),
  };

  // Back kite harness straps (tightly sculpted around torso geometry) + coiled rabiola bundle
  const strapChestGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0.095, 0.488, -0.025),
        new THREE.Vector3(0.065, 0.375, -0.146),
        new THREE.Vector3(-0.025, 0.235, -0.144),
        new THREE.Vector3(-0.158, 0.105, -0.055),
        new THREE.Vector3(-0.148, 0.110, 0.082),
        new THREE.Vector3(-0.020, 0.255, 0.128),
        new THREE.Vector3(0.088, 0.435, 0.092),
      ],
      true,
    ),
    28,
    0.0075,
    6,
    true,
  );

  const strapWaistGeo = (() => {
    const belt = new THREE.TorusGeometry(0.154, 0.0075, 6, 22);
    belt.rotateX(Math.PI / 2);
    belt.scale(1.06, 1, 0.77);
    belt.translate(0, 0.095, 0.002);
    return belt;
  })();

  const coiledRabiolaGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const loop = new THREE.TorusGeometry(0.082 + i * 0.008, 0.012, 6, 16);
      loop.scale(0.75, 1.28, 0.55);
      loop.rotateY(0.12 * (i - 1.5));
      loop.translate(0, 0, i * 0.009 - 0.012);
      parts.push(loop);
    }
    return mergeBufferGeometries(parts);
  })();

  const coiledRabiolaBandGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.068, 10);
  coiledRabiolaBandGeo.rotateZ(Math.PI / 2);

  cachedGeometries = {
    torsoBareGeo,
    torsoShirtGeo,
    torsoTankGeo,
    collarCrewGeo,
    collarTankGeo,
    neckGeo,
    pelvisBareGeo,
    pelvisShortsGeo,
    pelvisJeansGeo,
    headGeo,
    noseGeo,
    earGeo,
    eyeScleraGeo,
    eyeIrisGeo,
    eyePupilGeo,
    eyebrowGeo,
    mouthGeo,
    deltoidGeo,
    sleeveCapGeo,
    upperArmGeo,
    sleeveShortGeo,
    sleeveLongUpperGeo,
    elbowGeo,
    sleeveLongElbowGeo,
    forearmGeo,
    sleeveLongForearmGeo,
    cuffLongGeo,
    handPalmGeo,
    handThumbGeo,
    handFingersGeo,
    thighGeo,
    shortTactelThighGeo,
    bermudaJeansThighGeo,
    pantsThighGeo,
    kneeGeo,
    pantsKneeGeo,
    shinGeo,
    pantsJeansShinGeo,
    pantsJoggerShinGeo,
    joggerCuffGeo,
    drawstringGeo,
    beltLoopGeo,
    buttonGeo,
    footBareGeo,
    chineloSoleGeo,
    chineloStrapGeo,
    sneakerSkateGeo,
    sneakerSportGeo,
    sneakerHighGeo,
    sneakerSoleGeo,
    sneakerLacesGeo,
    hairGeos,
    hatCapCrownGeo,
    hatCapButtonGeo,
    hatCapCurvedBrimGeo,
    hatCapFlatBrimGeo,
    hatSunCrownGeo,
    hatSunBrimGeo,
    hatSunNeckFlapGeo,
    hatSunCordGeo,
    hatBucketCrownGeo,
    hatBucketBrimGeo,
    facialHairGeos,
    strapChestGeo,
    strapWaistGeo,
    coiledRabiolaGeo,
    coiledRabiolaBandGeo,
  };
  return cachedGeometries;
}

function getSharedFabricTextures(): SharedFabricTextures {
  if (cachedTextures) return cachedTextures;
  if (typeof document === 'undefined') {
    cachedTextures = { cottonMap: null, denimMap: null, skinMicroMap: null };
    return cachedTextures;
  }

  // Neutral grayscale cotton knit weave (tinted cleanly by material.color)
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 64;
  cCanvas.height = 64;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#ececec';
  cCtx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 2) {
    cCtx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)';
    cCtx.fillRect(0, y, 64, 1);
  }
  const cottonMap = new THREE.CanvasTexture(cCanvas);
  cottonMap.wrapS = THREE.RepeatWrapping;
  cottonMap.wrapT = THREE.RepeatWrapping;
  cottonMap.repeat.set(3, 3);
  cottonMap.colorSpace = THREE.SRGBColorSpace;

  // Neutral grayscale diagonal denim twill
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 64;
  dCanvas.height = 64;
  const dCtx = dCanvas.getContext('2d')!;
  dCtx.fillStyle = '#e2e2e2';
  dCtx.fillRect(0, 0, 64, 64);
  dCtx.strokeStyle = 'rgba(0,0,0,0.09)';
  dCtx.lineWidth = 1;
  for (let i = -64; i < 128; i += 4) {
    dCtx.beginPath();
    dCtx.moveTo(i, 0);
    dCtx.lineTo(i + 64, 64);
    dCtx.stroke();
  }
  const denimMap = new THREE.CanvasTexture(dCanvas);
  denimMap.wrapS = THREE.RepeatWrapping;
  denimMap.wrapT = THREE.RepeatWrapping;
  denimMap.repeat.set(3, 3);
  denimMap.colorSpace = THREE.SRGBColorSpace;

  // Subtle neutral skin micro-tone variation
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sCtx = sCanvas.getContext('2d')!;
  sCtx.fillStyle = '#f6f3f1';
  sCtx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 240; i++) {
    sCtx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.025)' : 'rgba(255,255,255,0.025)';
    sCtx.fillRect((i * 19) % 64, (i * 31) % 64, 2, 2);
  }
  const skinMicroMap = new THREE.CanvasTexture(sCanvas);
  skinMicroMap.wrapS = THREE.RepeatWrapping;
  skinMicroMap.wrapT = THREE.RepeatWrapping;
  skinMicroMap.colorSpace = THREE.SRGBColorSpace;

  cachedTextures = { cottonMap, denimMap, skinMicroMap };
  return cachedTextures;
}

export interface HumanCharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  pelvisGroup: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  leftHand: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  rightHand: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  leftFoot: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  rightFoot: THREE.Group;
  carretilha: CustomCarretilhaInstance;
  manivela: CustomManivelaInstance | null;
  tubinho: TubinhoSpoolInstance;
  handLineLocal: THREE.Vector3;
  handLineWorld: THREE.Vector3;
  spoolWorld: THREE.Vector3;
  cupLipWorld: THREE.Vector3;
  marimbaExitWorld: THREE.Vector3;
  backKiteMount: THREE.Group;
  setAppearance: (cfg: PlayerAppearanceConfig) => void;
  setCarretilhaVariant: (shopCarretilhaId: string | null) => void;
  setManivelaVariant: (shopManivelaId: string | null) => void;
  setBambooAppearance: (
    bambooId: BambooId | null,
    blockedFraction?: number,
    bendX?: number,
  ) => void;
  setBackKite: (
    config: KiteCustomizationConfig | null,
    hasRabiola?: boolean,
    rabiolaColors?: string[],
  ) => void;
  setBackKiteVisible: (visible: boolean) => void;
  setHeldHandKite: (
    config: KiteCustomizationConfig | null,
    visible: boolean,
    poseMode?: 'launch' | 'collect' | 'pickup',
  ) => void;
  setMarimbaAppearance: (
    specId: MarimbaId | null,
    colorId?: MarimbaColorId,
    showRestingTip?: boolean,
    woundFillRatio?: number,
  ) => void;
  updateAnchorMatrices: (includeCrank?: boolean) => void;
  dispose: () => void;
}

export interface BuildHumanCharacterOptions {
  appearance: PlayerAppearanceConfig;
  carretilhaVariantId?: string;
  castShadow?: boolean;
  isPreviewGhost?: boolean;
  previewTintHex?: number;
  withCarretilha?: boolean;
}

export function buildHumanCharacterRig(
  opts: BuildHumanCharacterOptions,
): HumanCharacterRig {
  const geos = getSharedHumanGeometries();
  const texs = getSharedFabricTextures();
  const castShadow = Boolean(opts.castShadow) && !opts.isPreviewGhost;
  const isGhost = Boolean(opts.isPreviewGhost);
  const ghostEmissive = isGhost
    ? new THREE.Color(opts.previewTintHex ?? 0x0ea5e9)
    : new THREE.Color(0x000000);
  const ghostEmissiveIntensity = isGhost ? 0.24 : 0;

  const disposables: Array<{ dispose: () => void }> = [];
  const mkStdMat = (
    color: string | number,
    roughness: number,
    map: THREE.Texture | null = null,
    metalness = 0.0,
    doubleSide = false,
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      ...(map ? { map } : {}),
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      transparent: isGhost,
      opacity: isGhost ? 0.92 : 1.0,
      emissive: ghostEmissive,
      emissiveIntensity: ghostEmissiveIntensity,
    });
    disposables.push(mat);
    return mat;
  };

  const skinMat = mkStdMat('#a36b47', 0.68, texs.skinMicroMap);
  const lipMat = mkStdMat('#764639', 0.56);
  const eyeScleraMat = mkStdMat('#f3f2ef', 0.35);
  const eyeIrisMat = mkStdMat('#2e1d14', 0.25);
  const eyePupilMat = mkStdMat('#0b0b0c', 0.18);
  const hairMat = mkStdMat('#161618', 0.78);
  const topMat = mkStdMat('#e7e8ec', 0.86, texs.cottonMap);
  const bottomMat = mkStdMat('#3b5d85', 0.88, texs.denimMap);
  const bottomTrimMat = mkStdMat('#eef2f6', 0.82);
  const metalTrimMat = mkStdMat('#b8bcc4', 0.35, null, 0.7);
  const hatMat = mkStdMat('#1e222a', 0.82, texs.cottonMap, 0, true);
  const hatUnderMat = mkStdMat('#13161b', 0.9, null, 0, true);
  const shoeMat = mkStdMat('#1e222a', 0.78);
  const shoeSoleMat = mkStdMat('#f1f5f9', 0.76);
  const strapMat = mkStdMat('#1e293b', 0.82);
  const rabiolaCoilMat = mkStdMat('#f8fafc', 0.78);

  const group = new THREE.Group();
  group.name = 'human_character_root';
  group.rotation.order = 'YXZ';

  const bodyGroup = new THREE.Group();
  bodyGroup.rotation.order = 'YXZ';
  group.add(bodyGroup);

  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.91, 0);
  bodyGroup.add(pelvisGroup);

  const pelvisBareMesh = new THREE.Mesh(geos.pelvisBareGeo, skinMat);
  const pelvisShortsMesh = new THREE.Mesh(geos.pelvisShortsGeo, bottomMat);
  const pelvisJeansMesh = new THREE.Mesh(geos.pelvisJeansGeo, bottomMat);
  const drawstringMesh = new THREE.Mesh(geos.drawstringGeo, bottomTrimMat);
  const beltLoopMesh = new THREE.Mesh(geos.beltLoopGeo, bottomMat);
  const buttonMesh = new THREE.Mesh(geos.buttonGeo, metalTrimMat);
  for (const m of [pelvisBareMesh, pelvisShortsMesh, pelvisJeansMesh]) {
    m.castShadow = castShadow;
  }
  pelvisGroup.add(
    pelvisBareMesh,
    pelvisShortsMesh,
    pelvisJeansMesh,
    drawstringMesh,
    beltLoopMesh,
    buttonMesh,
  );

  // Torso pivot sits slightly inside pelvis
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.93, 0);
  torsoPivot.rotation.order = 'YXZ';
  bodyGroup.add(torsoPivot);

  const torsoBareMesh = new THREE.Mesh(geos.torsoBareGeo, skinMat);
  const torsoShirtMesh = new THREE.Mesh(geos.torsoShirtGeo, topMat);
  const torsoTankMesh = new THREE.Mesh(geos.torsoTankGeo, topMat);
  const collarCrewMesh = new THREE.Mesh(geos.collarCrewGeo, topMat);
  const collarTankMesh = new THREE.Mesh(geos.collarTankGeo, topMat);
  const neckMesh = new THREE.Mesh(geos.neckGeo, skinMat);
  for (const m of [torsoBareMesh, torsoShirtMesh, torsoTankMesh, neckMesh]) {
    m.castShadow = castShadow;
  }
  torsoPivot.add(
    torsoBareMesh,
    torsoShirtMesh,
    torsoTankMesh,
    collarCrewMesh,
    collarTankMesh,
    neckMesh,
  );

  // Back-mounted kite harness + dynamic kite mount
  const backKiteMount = new THREE.Group();
  backKiteMount.name = 'back_kite_mount';
  backKiteMount.visible = false;
  torsoPivot.add(backKiteMount);

  const strapChest = new THREE.Mesh(geos.strapChestGeo, strapMat);
  const strapWaist = new THREE.Mesh(geos.strapWaistGeo, strapMat);
  backKiteMount.add(strapChest, strapWaist);

  const kiteHolder = new THREE.Group();
  kiteHolder.name = 'back_kite_holder';
  kiteHolder.position.set(0, 0.28, 0.148);
  // Decorative silk (+Z in kiteModel) faces outward behind character; -Z bamboo frame rests flush against back
  kiteHolder.rotation.set(0.04, 0, -0.30, 'YXZ');
  backKiteMount.add(kiteHolder);

  // Head & Face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, -0.008);
  headGroup.rotation.order = 'YXZ';
  torsoPivot.add(headGroup);

  const headMesh = new THREE.Mesh(geos.headGeo, skinMat);
  headMesh.castShadow = castShadow;
  const noseMesh = new THREE.Mesh(geos.noseGeo, skinMat);
  const leftEar = new THREE.Mesh(geos.earGeo, skinMat);
  leftEar.position.set(-0.088, 0.112, 0.004);
  leftEar.rotation.y = -0.22;
  const rightEar = new THREE.Mesh(geos.earGeo, skinMat);
  rightEar.position.set(0.088, 0.112, 0.004);
  rightEar.rotation.y = 0.22;
  const mouthMesh = new THREE.Mesh(geos.mouthGeo, lipMat);
  mouthMesh.position.set(0, 0.054, -0.090);

  headGroup.add(headMesh, noseMesh, leftEar, rightEar, mouthMesh);

  for (const sx of [-1, 1]) {
    const eyeX = sx * 0.031;
    const sclera = new THREE.Mesh(geos.eyeScleraGeo, eyeScleraMat);
    sclera.position.set(eyeX, 0.128, -0.086);
    const iris = new THREE.Mesh(geos.eyeIrisGeo, eyeIrisMat);
    iris.position.set(eyeX, 0.128, -0.0955);
    const pupil = new THREE.Mesh(geos.eyePupilGeo, eyePupilMat);
    pupil.position.set(eyeX, 0.128, -0.0962);
    const brow = new THREE.Mesh(geos.eyebrowGeo, hairMat);
    brow.position.set(eyeX, 0.147, -0.091);
    brow.rotation.z = sx * -0.07;
    headGroup.add(sclera, iris, pupil, brow);
  }

  // Facial hair meshes
  const facialHairMeshes = {} as Record<Exclude<FacialHairId, 'liso'>, THREE.Mesh>;
  for (const key of Object.keys(geos.facialHairGeos) as Array<Exclude<FacialHairId, 'liso'>>) {
    const m = new THREE.Mesh(geos.facialHairGeos[key], hairMat);
    m.visible = false;
    headGroup.add(m);
    facialHairMeshes[key] = m;
  }

  // Hair meshes
  const hairMeshes = {} as Record<Exclude<HairStyleId, 'careca'>, THREE.Mesh>;
  for (const key of Object.keys(geos.hairGeos) as Array<Exclude<HairStyleId, 'careca'>>) {
    const m = new THREE.Mesh(geos.hairGeos[key], hairMat);
    m.castShadow = castShadow;
    m.visible = false;
    headGroup.add(m);
    hairMeshes[key] = m;
  }

  // Hats
  const hatPivot = new THREE.Group();
  headGroup.add(hatPivot);

  const buildBaseballCapGroup = (brimGeo: THREE.BufferGeometry, backwards = false) => {
    const g = new THREE.Group();
    const crown = new THREE.Mesh(geos.hatCapCrownGeo, hatMat);
    crown.castShadow = castShadow;
    const btn = new THREE.Mesh(geos.hatCapButtonGeo, hatMat);
    const brim = new THREE.Mesh(brimGeo, hatMat);
    const underBrim = new THREE.Mesh(brimGeo, hatUnderMat);
    underBrim.position.y -= 0.002;
    g.add(crown, btn, brim, underBrim);
    if (backwards) {
      g.rotation.y = Math.PI;
    }
    g.visible = false;
    hatPivot.add(g);
    return g;
  };

  const hatBoneCurva = buildBaseballCapGroup(geos.hatCapCurvedBrimGeo, false);
  const hatBoneReta = buildBaseballCapGroup(geos.hatCapFlatBrimGeo, false);
  const hatBoneTras = buildBaseballCapGroup(geos.hatCapCurvedBrimGeo, true);

  const hatChapeuSol = new THREE.Group();
  const sunCrown = new THREE.Mesh(geos.hatSunCrownGeo, hatMat);
  sunCrown.castShadow = castShadow;
  const sunBrim = new THREE.Mesh(geos.hatSunBrimGeo, hatMat);
  sunBrim.castShadow = castShadow;
  const sunFlap = new THREE.Mesh(geos.hatSunNeckFlapGeo, hatMat);
  const sunCord = new THREE.Mesh(geos.hatSunCordGeo, strapMat);
  hatChapeuSol.add(sunCrown, sunBrim, sunFlap, sunCord);
  hatChapeuSol.visible = false;
  hatPivot.add(hatChapeuSol);

  const hatBucket = new THREE.Group();
  const buckCrown = new THREE.Mesh(geos.hatBucketCrownGeo, hatMat);
  buckCrown.castShadow = castShadow;
  const buckBrim = new THREE.Mesh(geos.hatBucketBrimGeo, hatMat);
  hatBucket.add(buckCrown, buckBrim);
  hatBucket.visible = false;
  hatPivot.add(hatBucket);

  // Arms (left = -X, right = +X)
  interface ArmRigParts {
    armPivot: THREE.Group;
    forearmPivot: THREE.Group;
    handGroup: THREE.Group;
    deltoid: THREE.Mesh;
    sleeveCap: THREE.Mesh;
    upperArm: THREE.Mesh;
    elbow: THREE.Mesh;
    forearm: THREE.Mesh;
    sleeveShort: THREE.Mesh;
    sleeveLongUpper: THREE.Mesh;
    sleeveLongElbow: THREE.Mesh;
    sleeveLongForearm: THREE.Mesh;
    cuffLong: THREE.Mesh;
  }

  const buildArm = (side: -1 | 1): ArmRigParts => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.218, 0.435, 0);
    armPivot.rotation.order = 'YXZ';
    torsoPivot.add(armPivot);

    const deltoid = new THREE.Mesh(geos.deltoidGeo, skinMat);
    const sleeveCap = new THREE.Mesh(geos.sleeveCapGeo, topMat);
    sleeveCap.castShadow = castShadow;
    const upperArm = new THREE.Mesh(geos.upperArmGeo, skinMat);
    upperArm.castShadow = castShadow;
    const elbow = new THREE.Mesh(geos.elbowGeo, skinMat);
    elbow.position.y = -0.27;

    const sleeveShort = new THREE.Mesh(geos.sleeveShortGeo, topMat);
    sleeveShort.castShadow = castShadow;
    const sleeveLongUpper = new THREE.Mesh(geos.sleeveLongUpperGeo, topMat);
    sleeveLongUpper.castShadow = castShadow;
    const sleeveLongElbow = new THREE.Mesh(geos.sleeveLongElbowGeo, topMat);
    sleeveLongElbow.position.y = -0.27;

    armPivot.add(
      deltoid,
      sleeveCap,
      upperArm,
      elbow,
      sleeveShort,
      sleeveLongUpper,
      sleeveLongElbow,
    );

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.27, 0);
    forearmPivot.rotation.order = 'YXZ';
    armPivot.add(forearmPivot);

    const forearm = new THREE.Mesh(geos.forearmGeo, skinMat);
    forearm.castShadow = castShadow;
    const sleeveLongForearm = new THREE.Mesh(geos.sleeveLongForearmGeo, topMat);
    sleeveLongForearm.castShadow = castShadow;
    const cuffLong = new THREE.Mesh(geos.cuffLongGeo, topMat);
    forearmPivot.add(forearm, sleeveLongForearm, cuffLong);

    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.24, 0);
    handGroup.rotation.order = 'YXZ';
    forearmPivot.add(handGroup);

    const palm = new THREE.Mesh(geos.handPalmGeo, skinMat);
    const fingers = new THREE.Mesh(geos.handFingersGeo, skinMat);
    const thumb = new THREE.Mesh(geos.handThumbGeo, skinMat);
    thumb.position.x = -side * 0.025;
    handGroup.add(palm, fingers, thumb);

    return {
      armPivot,
      forearmPivot,
      handGroup,
      deltoid,
      sleeveCap,
      upperArm,
      elbow,
      forearm,
      sleeveShort,
      sleeveLongUpper,
      sleeveLongElbow,
      sleeveLongForearm,
      cuffLong,
    };
  };

  const leftArmParts = buildArm(-1);
  const rightArmParts = buildArm(1);

  // Carretilha inside left hand (swappable live via setCarretilhaVariant)
  let carretilhaDisposables: Array<{ dispose: () => void }> = [];
  let currentCarretilha = buildCustomCarretilha(
    getBotCarretilhaVariantById(opts.carretilhaVariantId ?? 'madeira-ouro'),
    carretilhaDisposables,
    1.18,
  );
  const attachLeftHandCarretilha = (inst: CustomCarretilhaInstance) => {
    inst.group.rotation.set(Math.PI * 0.42, 0.25, 0.12, 'YXZ');
    const offset = inst.manoplaLocalCenter
      .clone()
      .multiplyScalar(inst.group.scale.x)
      .applyQuaternion(inst.group.quaternion);
    inst.group.position.set(
      0.004 - offset.x,
      -0.062 - offset.y,
      -0.018 - offset.z,
    );
    leftArmParts.handGroup.add(inst.group);
  };
  attachLeftHandCarretilha(currentCarretilha);
  if (opts.withCarretilha === false) {
    currentCarretilha.group.visible = false;
  }
  let currentCarretilhaVariantSig = opts.carretilhaVariantId ?? 'madeira-ouro';

  // Manivela inside left hand (swappable live via setManivelaVariant)
  let currentManivela: CustomManivelaInstance | null = null;
  let currentManivelaSig: string | null = null;
  let manivelaDisposables: Array<{ dispose: () => void }> = [];

  const tubinho = buildTubinhoSpool3D({
    colorHex: 0xffffff,
    thicknessMm: 0.34,
    tier: 'simples',
    scale: 1.05,
    woundFillRatio: 0.86,
    radialSegments: 16,
    disposables,
  });
  tubinho.group.rotation.set(Math.PI * 0.44, 0.18, 0.08, 'YXZ');
  tubinho.group.position.set(0.004, -0.056, -0.022);
  tubinho.group.visible = false;
  leftArmParts.handGroup.add(tubinho.group);

  const marimbaMount = new THREE.Group();
  marimbaMount.name = 'left_hand_marimba_mount';
  marimbaMount.rotation.set(Math.PI * 0.42, 0.18, 0.06, 'YXZ');
  marimbaMount.position.set(0.004, -0.058, -0.024);
  marimbaMount.visible = false;
  leftArmParts.handGroup.add(marimbaMount);
  let currentMarimbaModel: MarimbaModelInstance | null = null;
  let currentMarimbaSig = '';
  let marimbaDisposables: Array<{ dispose: () => void }> = [];

  // Bamboo pole mount inside right hand (swappable live via setBambooAppearance)
  const bambooMount = new THREE.Group();
  bambooMount.name = 'right_hand_bamboo_mount';
  bambooMount.rotation.set(-Math.PI * 0.48, -0.04, 0.04, 'YXZ');
  bambooMount.position.set(-0.004, -0.062, 0.14);
  bambooMount.visible = false;
  rightArmParts.handGroup.add(bambooMount);
  let currentBambooModel: BambooModelInstance | null = null;
  let currentBambooId: BambooId | null = null;
  let bambooDisposables: Array<{ dispose: () => void }> = [];

  // Legs (left = -X, right = +X)
  interface LegRigParts {
    legPivot: THREE.Group;
    shinPivot: THREE.Group;
    footGroup: THREE.Group;
    thigh: THREE.Mesh;
    knee: THREE.Mesh;
    shin: THREE.Mesh;
    shortTactel: THREE.Mesh;
    bermudaJeans: THREE.Mesh;
    pantsThigh: THREE.Mesh;
    pantsKnee: THREE.Mesh;
    pantsJeansShin: THREE.Mesh;
    pantsJoggerShin: THREE.Mesh;
    joggerCuff: THREE.Mesh;
    bareFoot: THREE.Mesh;
    chineloGroup: THREE.Group;
    skateShoe: THREE.Group;
    sportShoe: THREE.Group;
    highShoe: THREE.Group;
  }

  const buildLeg = (side: -1 | 1): LegRigParts => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.102, 0.86, 0);
    legPivot.rotation.order = 'YXZ';
    bodyGroup.add(legPivot);

    const thigh = new THREE.Mesh(geos.thighGeo, skinMat);
    thigh.castShadow = castShadow;
    const knee = new THREE.Mesh(geos.kneeGeo, skinMat);
    knee.position.y = -0.42;

    const shortTactel = new THREE.Mesh(geos.shortTactelThighGeo, bottomMat);
    shortTactel.castShadow = castShadow;
    const bermudaJeans = new THREE.Mesh(geos.bermudaJeansThighGeo, bottomMat);
    bermudaJeans.castShadow = castShadow;
    const pantsThigh = new THREE.Mesh(geos.pantsThighGeo, bottomMat);
    pantsThigh.castShadow = castShadow;
    const pantsKnee = new THREE.Mesh(geos.pantsKneeGeo, bottomMat);
    pantsKnee.position.y = -0.42;

    legPivot.add(
      thigh,
      knee,
      shortTactel,
      bermudaJeans,
      pantsThigh,
      pantsKnee,
    );

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.42, 0);
    shinPivot.rotation.order = 'YXZ';
    legPivot.add(shinPivot);

    const shin = new THREE.Mesh(geos.shinGeo, skinMat);
    shin.castShadow = castShadow;
    const pantsJeansShin = new THREE.Mesh(geos.pantsJeansShinGeo, bottomMat);
    pantsJeansShin.castShadow = castShadow;
    const pantsJoggerShin = new THREE.Mesh(geos.pantsJoggerShinGeo, bottomMat);
    pantsJoggerShin.castShadow = castShadow;
    const joggerCuff = new THREE.Mesh(geos.joggerCuffGeo, bottomMat);
    shinPivot.add(shin, pantsJeansShin, pantsJoggerShin, joggerCuff);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.44, 0);
    footGroup.rotation.order = 'YXZ';
    shinPivot.add(footGroup);

    const bareFoot = new THREE.Mesh(geos.footBareGeo, skinMat);
    bareFoot.position.y = 0.008;
    bareFoot.castShadow = castShadow;
    footGroup.add(bareFoot);

    const chineloGroup = new THREE.Group();
    const cFoot = new THREE.Mesh(geos.footBareGeo, skinMat);
    cFoot.position.y = 0.018;
    cFoot.scale.set(0.92, 0.92, 0.95);
    const cSole = new THREE.Mesh(geos.chineloSoleGeo, shoeMat);
    cSole.castShadow = castShadow;
    const cStrap = new THREE.Mesh(geos.chineloStrapGeo, shoeMat);
    chineloGroup.add(cFoot, cSole, cStrap);
    footGroup.add(chineloGroup);

    const buildSneaker = (upperGeo: THREE.BufferGeometry) => {
      const g = new THREE.Group();
      const sole = new THREE.Mesh(geos.sneakerSoleGeo, shoeSoleMat);
      sole.castShadow = castShadow;
      const upper = new THREE.Mesh(upperGeo, shoeMat);
      upper.castShadow = castShadow;
      const laces = new THREE.Mesh(geos.sneakerLacesGeo, shoeSoleMat);
      g.add(sole, upper, laces);
      footGroup.add(g);
      return g;
    };

    const skateShoe = buildSneaker(geos.sneakerSkateGeo);
    const sportShoe = buildSneaker(geos.sneakerSportGeo);
    const highShoe = buildSneaker(geos.sneakerHighGeo);

    return {
      legPivot,
      shinPivot,
      footGroup,
      thigh,
      knee,
      shin,
      shortTactel,
      bermudaJeans,
      pantsThigh,
      pantsKnee,
      pantsJeansShin,
      pantsJoggerShin,
      joggerCuff,
      bareFoot,
      chineloGroup,
      skateShoe,
      sportShoe,
      highShoe,
    };
  };

  const leftLegParts = buildLeg(-1);
  const rightLegParts = buildLeg(1);

  let currentBackKite: BrazilianKiteInstance | null = null;
  let currentBackKiteSig = '';
  const heldHandKiteMount = new THREE.Group();
  heldHandKiteMount.name = 'held_hand_kite_mount';
  heldHandKiteMount.visible = false;
  rightArmParts.handGroup.add(heldHandKiteMount);
  let currentHeldHandKite: BrazilianKiteInstance | null = null;
  let currentHeldHandKiteSig = '';

  const applyTopStyle = (style: TopStyleId) => {
    const isTank = style === 'regata';
    const isShort = style === 'camiseta';
    const isLong = style === 'mangalonga';

    torsoBareMesh.visible = isTank;
    torsoShirtMesh.visible = !isTank;
    torsoTankMesh.visible = isTank;
    collarCrewMesh.visible = !isTank;
    collarTankMesh.visible = isTank;

    for (const arm of [leftArmParts, rightArmParts]) {
      arm.deltoid.visible = isTank;
      arm.sleeveCap.visible = !isTank;
      arm.upperArm.visible = !isLong;
      arm.elbow.visible = !isLong;
      arm.forearm.visible = !isLong;
      arm.sleeveShort.visible = isShort;
      arm.sleeveLongUpper.visible = isLong;
      arm.sleeveLongElbow.visible = isLong;
      arm.sleeveLongForearm.visible = isLong;
      arm.cuffLong.visible = isLong;
    }
  };

  const applyBottomStyle = (style: BottomStyleId, colorHex: string) => {
    const isTactel = style === 'short_tactel';
    const isBermuda = style === 'bermuda_jeans';
    const isJeans = style === 'calca_jeans';
    const isJogger = style === 'calca_jogger';
    const isPants = isJeans || isJogger;

    bottomMat.map = isBermuda || isJeans ? texs.denimMap : texs.cottonMap;
    bottomMat.color.set(naturalizeFabricColor(colorHex, 0.78));
    bottomMat.needsUpdate = true;

    pelvisBareMesh.visible = false;
    pelvisShortsMesh.visible = isTactel || isJogger;
    pelvisJeansMesh.visible = isBermuda || isJeans;
    drawstringMesh.visible = isTactel || isJogger;
    beltLoopMesh.visible = isBermuda || isJeans;
    buttonMesh.visible = isBermuda || isJeans;

    for (const leg of [leftLegParts, rightLegParts]) {
      leg.thigh.visible = !isPants;
      leg.knee.visible = !isPants;
      leg.shin.visible = !isPants;
      leg.shortTactel.visible = isTactel;
      leg.bermudaJeans.visible = isBermuda;
      leg.pantsThigh.visible = isPants;
      leg.pantsKnee.visible = isPants;
      leg.pantsJeansShin.visible = isJeans;
      leg.pantsJoggerShin.visible = isJogger;
      leg.joggerCuff.visible = isJogger;
    }
  };

  const applyShoeStyle = (style: ShoeStyleId, colorHex: string) => {
    shoeMat.color.set(naturalizeFabricColor(colorHex, 0.85));
    for (const leg of [leftLegParts, rightLegParts]) {
      leg.bareFoot.visible = style === 'descalco';
      leg.chineloGroup.visible = style === 'chinelo';
      leg.skateShoe.visible = style === 'tenis_skate';
      leg.sportShoe.visible = style === 'tenis_esportivo';
      leg.highShoe.visible = style === 'tenis_cano_alto';
    }
  };

  const setAppearance = (cfg: PlayerAppearanceConfig) => {
    const skin = resolveSkinColors(cfg);
    skinMat.color.set(skin.skinHex);
    lipMat.color.set(skin.lipHex);

    const eyeSpec =
      EYE_COLOR_OPTIONS.find((e) => e.id === cfg.eyeColorId) ?? EYE_COLOR_OPTIONS[0];
    eyeIrisMat.color.set(eyeSpec.hex);

    hairMat.color.set(naturalizeFabricColor(cfg.hairColorHex, 0.88));
    topMat.color.set(naturalizeFabricColor(cfg.topColorHex, 0.78));
    hatMat.color.set(naturalizeFabricColor(cfg.hatColorHex, 0.8));

    applyTopStyle(cfg.topStyleId);
    applyBottomStyle(cfg.bottomStyleId, cfg.bottomColorHex);
    applyShoeStyle(cfg.shoeStyleId, cfg.shoeColorHex);

    // Facial hair
    for (const key of Object.keys(facialHairMeshes) as Array<Exclude<FacialHairId, 'liso'>>) {
      facialHairMeshes[key].visible = key === cfg.facialHairId;
    }

    // Hat & smart hair tucking (high-volume crowns tuck under caps/hats without leaving skull bare)
    const hatId: HatStyleId = cfg.hatStyleId;
    hatBoneCurva.visible = hatId === 'bone_aba_curva';
    hatBoneReta.visible = hatId === 'bone_aba_reta';
    hatBoneTras.visible = hatId === 'bone_para_tras';
    hatChapeuSol.visible = hatId === 'chapeu_sol';
    hatBucket.visible = hatId === 'bucket_hat';

    const hasHat = hatId !== 'none';
    const effectiveHair: HairStyleId =
      hasHat &&
      (cfg.hairStyleId === 'afro_black' ||
        cfg.hairStyleId === 'topete_ondulado' ||
        cfg.hairStyleId === 'moicano_disfarcado' ||
        cfg.hairStyleId === 'coque_samurai' ||
        cfg.hairStyleId === 'cacheado_medio' ||
        cfg.hairStyleId === 'franja_skater')
        ? 'degrade_militar'
        : cfg.hairStyleId;

    for (const key of Object.keys(hairMeshes) as Array<Exclude<HairStyleId, 'careca'>>) {
      hairMeshes[key].visible = key === effectiveHair;
    }
  };

  const setBackKite = (
    config: KiteCustomizationConfig | null,
    _hasRabiola?: boolean,
    _rabiolaColors?: string[],
  ) => {
    if (!config) {
      if (currentBackKite) {
        kiteHolder.remove(currentBackKite.group);
        currentBackKite.dispose();
        currentBackKite = null;
      }
      currentBackKiteSig = '';
      backKiteMount.visible = false;
      return;
    }

    const sig = JSON.stringify(config);
    if (sig !== currentBackKiteSig) {
      if (currentBackKite) {
        kiteHolder.remove(currentBackKite.group);
        currentBackKite.dispose();
      }
      currentBackKite = buildBrazilianKite({
        scale: 0.92,
        castShadow,
        customization: config,
      });
      kiteHolder.add(currentBackKite.group);
      currentBackKiteSig = sig;
    }
  };

  const setBackKiteVisible = (visible: boolean) => {
    backKiteMount.visible = visible && Boolean(currentBackKite);
  };

  const setHeldHandKite = (
    config: KiteCustomizationConfig | null,
    visible: boolean,
    poseMode: 'launch' | 'collect' | 'pickup' = 'launch',
  ) => {
    if (!config || !visible) {
      heldHandKiteMount.visible = false;
      return;
    }
    const sig = JSON.stringify(config);
    if (sig !== currentHeldHandKiteSig) {
      if (currentHeldHandKite) {
        heldHandKiteMount.remove(currentHeldHandKite.group);
        currentHeldHandKite.dispose();
        currentHeldHandKite = null;
      }
      currentHeldHandKite = buildBrazilianKite({
        scale: 0.85,
        castShadow,
        customization: config,
      });
      heldHandKiteMount.add(currentHeldHandKite.group);
      currentHeldHandKiteSig = sig;
    }
    if (poseMode === 'launch') {
      heldHandKiteMount.position.set(0.02, -0.09, -0.06);
      heldHandKiteMount.rotation.set(-0.28, 0.15, -0.1, 'YXZ');
    } else if (poseMode === 'pickup') {
      heldHandKiteMount.position.set(0.0, -0.08, -0.06);
      heldHandKiteMount.rotation.set(-1.15, 0.18, 0.08, 'YXZ');
    } else {
      heldHandKiteMount.position.set(0.0, -0.085, -0.05);
      heldHandKiteMount.rotation.set(-0.35, 0.22, -0.12, 'YXZ');
    }
    heldHandKiteMount.visible = true;
  };

  const setMarimbaAppearance = (
    specId: MarimbaId | null,
    colorId: MarimbaColorId = 'azul',
    showRestingTip = true,
    woundFillRatio = 1,
  ) => {
    if (!specId) {
      marimbaMount.visible = false;
      return;
    }
    const sig = `${specId}:${colorId}`;
    if (!currentMarimbaModel || currentMarimbaSig !== sig) {
      if (currentMarimbaModel) {
        marimbaMount.remove(currentMarimbaModel.group);
        currentMarimbaModel.dispose();
        currentMarimbaModel = null;
      }
      marimbaDisposables.forEach((d) => d.dispose());
      marimbaDisposables = [];
      currentMarimbaModel = buildMarimbaModel({
        specId,
        colorId,
        scale: 0.96,
        showHangingTip: true,
        disposables: marimbaDisposables,
      });
      marimbaMount.add(currentMarimbaModel.group);
      currentMarimbaSig = sig;
    }
    currentMarimbaModel.setShowHangingTip(showRestingTip);
    currentMarimbaModel.setWoundFillRatio(woundFillRatio);
    marimbaMount.visible = true;
  };

  const setCarretilhaVariant = (shopCarretilhaId: string | null) => {
    const targetSig = shopCarretilhaId ?? '__none__';
    if (targetSig === currentCarretilhaVariantSig) {
      if (!shopCarretilhaId) currentCarretilha.group.visible = false;
      return;
    }
    currentCarretilhaVariantSig = targetSig;
    if (!shopCarretilhaId) {
      currentCarretilha.group.visible = false;
      return;
    }
    const wasVisible = currentCarretilha.group.visible;
    leftArmParts.handGroup.remove(currentCarretilha.group);
    currentCarretilha.dispose();
    carretilhaDisposables.forEach((d) => d.dispose());
    carretilhaDisposables = [];

    const variant =
      shopCarretilhaId === 'carretilha-vermelha'
        ? {
            id: 'carretilha-vermelha',
            label: 'Carretilha Vermelha 5 Furos',
            tier: 'simple' as const,
            cutStyle: 'classic_5_hole' as const,
            holeCount: 5,
            wheelHex: 0xdc2626,
            cupHex: 0xb88954,
            rimAccentHex: null,
            hubHex: 0x101318,
            lineHex: 0xf8fafc,
            metalness: 0.12,
            roughness: 0.28,
            showCenterHub: true,
            showRimTorus: false,
          }
        : getBotCarretilhaVariantById(
            getCarretilhaShopSpecById(shopCarretilhaId).variantId,
          );
    currentCarretilha = buildCustomCarretilha(variant, carretilhaDisposables, 1.12);
    attachLeftHandCarretilha(currentCarretilha);
    currentCarretilha.group.visible = wasVisible;
    rigInstance.carretilha = currentCarretilha;
  };

  const setManivelaVariant = (shopManivelaId: string | null) => {
    if (shopManivelaId === currentManivelaSig) return;
    currentManivelaSig = shopManivelaId;

    if (currentManivela) {
      leftArmParts.handGroup.remove(currentManivela.group);
      currentManivela.dispose();
      currentManivela = null;
    }
    manivelaDisposables.forEach((d) => d.dispose());
    manivelaDisposables = [];

    if (shopManivelaId) {
      const spec = getManivelaShopSpecById(shopManivelaId);
      if (spec) {
        const built = buildCustomManivela(spec, manivelaDisposables, 0.90);
        built.group.rotation.set(Math.PI * 0.44, 0.22, 0.10, 'YXZ');
        const offset = built.manoplaLocalCenter
          .clone()
          .multiplyScalar(built.group.scale.x)
          .applyQuaternion(built.group.quaternion);
        built.group.position.set(
          0.004 - offset.x,
          -0.062 - offset.y,
          -0.018 - offset.z,
        );
        built.group.visible = true;
        leftArmParts.handGroup.add(built.group);
        currentManivela = built;
        currentCarretilha.group.visible = false;
      } else {
        currentManivelaSig = null;
      }
    }
    if (!currentManivela) {
      currentCarretilha.group.visible = Boolean(
        currentCarretilhaVariantSig && currentCarretilhaVariantSig !== '__none__',
      );
    }
    rigInstance.manivela = currentManivela;
  };

  const setBambooAppearance = (
    bambooId: BambooId | null,
    blockedFraction = 1.0,
    bendX = 0,
  ) => {
    if (!bambooId) {
      bambooMount.visible = false;
      return;
    }
    if (!currentBambooModel || currentBambooId !== bambooId) {
      if (currentBambooModel) {
        bambooMount.remove(currentBambooModel.group);
        currentBambooModel = null;
      }
      bambooDisposables.forEach((d) => d.dispose());
      bambooDisposables = [];
      const droop = bambooId === 'bambu-pequeno' ? -0.05 : bambooId === 'bambu-medio' ? -0.18 : -0.46;
      currentBambooModel = buildBambooPoleModel(bambooId, bambooDisposables, {
        scale: 1.0,
        droopMeters: droop,
      });
      bambooMount.add(currentBambooModel.group);
      currentBambooId = bambooId;
    }
    const spec = getBambooSpecById(bambooId);
    const len = spec?.lengthMeters ?? 4.5;
    const clampedFrac = Math.max(0.18, Math.min(1.0, blockedFraction));
    const slideBack = (1.0 - clampedFrac) * len;
    currentBambooModel.group.position.set(0, -slideBack, 0);
    bambooMount.rotation.set(-Math.PI * 0.48, -0.04 + bendX * 0.14, 0.04, 'YXZ');
    bambooMount.visible = true;
  };

  setAppearance(opts.appearance);

  const handLineLocal = new THREE.Vector3(0, -0.072, -0.025);
  const handLineWorld = new THREE.Vector3();
  const spoolWorld = new THREE.Vector3();
  const cupLipWorld = new THREE.Vector3();
  const marimbaExitWorld = new THREE.Vector3();

  const updateAnchorMatrices = (includeCrank = false) => {
    group.updateMatrix();
    group.matrixWorld.copy(group.matrix);
    bodyGroup.updateMatrix();
    bodyGroup.matrixWorld.multiplyMatrices(group.matrixWorld, bodyGroup.matrix);
    torsoPivot.updateMatrix();
    torsoPivot.matrixWorld.multiplyMatrices(bodyGroup.matrixWorld, torsoPivot.matrix);

    rightArmParts.armPivot.updateMatrix();
    rightArmParts.armPivot.matrixWorld.multiplyMatrices(
      torsoPivot.matrixWorld,
      rightArmParts.armPivot.matrix,
    );
    rightArmParts.forearmPivot.updateMatrix();
    rightArmParts.forearmPivot.matrixWorld.multiplyMatrices(
      rightArmParts.armPivot.matrixWorld,
      rightArmParts.forearmPivot.matrix,
    );
    rightArmParts.handGroup.updateMatrix();
    rightArmParts.handGroup.matrixWorld.multiplyMatrices(
      rightArmParts.forearmPivot.matrixWorld,
      rightArmParts.handGroup.matrix,
    );

    leftArmParts.armPivot.updateMatrix();
    leftArmParts.armPivot.matrixWorld.multiplyMatrices(
      torsoPivot.matrixWorld,
      leftArmParts.armPivot.matrix,
    );
    leftArmParts.forearmPivot.updateMatrix();
    leftArmParts.forearmPivot.matrixWorld.multiplyMatrices(
      leftArmParts.armPivot.matrixWorld,
      leftArmParts.forearmPivot.matrix,
    );
    leftArmParts.handGroup.updateMatrix();
    leftArmParts.handGroup.matrixWorld.multiplyMatrices(
      leftArmParts.forearmPivot.matrixWorld,
      leftArmParts.handGroup.matrix,
    );

    currentCarretilha.group.updateMatrix();
    currentCarretilha.group.matrixWorld.multiplyMatrices(
      leftArmParts.handGroup.matrixWorld,
      currentCarretilha.group.matrix,
    );
    currentCarretilha.spoolExitAnchor.updateMatrixWorld(true);
    currentCarretilha.cupLipAnchor.updateMatrixWorld(true);
    if (includeCrank) {
      currentCarretilha.crankHoleAnchor.updateMatrixWorld(true);
    }
    if (currentManivela && currentManivela.group.visible) {
      currentManivela.group.updateMatrix();
      currentManivela.group.matrixWorld.multiplyMatrices(
        leftArmParts.handGroup.matrixWorld,
        currentManivela.group.matrix,
      );
      currentManivela.spoolExitAnchor.updateMatrixWorld(true);
      currentManivela.guideAnchor.updateMatrixWorld(true);
      if (includeCrank) {
        currentManivela.crankAnchor.updateMatrixWorld(true);
      }
    }
    tubinho.group.updateMatrix();
    tubinho.group.matrixWorld.multiplyMatrices(
      leftArmParts.handGroup.matrixWorld,
      tubinho.group.matrix,
    );
    tubinho.lineExitAnchor.updateMatrixWorld(true);
    marimbaMount.updateMatrix();
    marimbaMount.matrixWorld.multiplyMatrices(
      leftArmParts.handGroup.matrixWorld,
      marimbaMount.matrix,
    );
    if (currentMarimbaModel && marimbaMount.visible) {
      currentMarimbaModel.lineExitAnchor.updateMatrixWorld(true);
      currentMarimbaModel.lineExitAnchor.getWorldPosition(marimbaExitWorld);
    } else {
      marimbaExitWorld.copy(handLineLocal).applyMatrix4(leftArmParts.handGroup.matrixWorld);
    }
    handLineWorld.copy(handLineLocal).applyMatrix4(rightArmParts.handGroup.matrixWorld);
    if (currentManivela && currentManivela.group.visible) {
      currentManivela.spoolExitAnchor.getWorldPosition(spoolWorld);
      currentManivela.guideAnchor.getWorldPosition(cupLipWorld);
    } else if (tubinho.group.visible && !currentCarretilha.group.visible) {
      tubinho.lineExitAnchor.getWorldPosition(spoolWorld);
      cupLipWorld.copy(spoolWorld);
    } else {
      currentCarretilha.spoolExitAnchor.getWorldPosition(spoolWorld);
      currentCarretilha.cupLipAnchor.getWorldPosition(cupLipWorld);
    }
  };

  const rigInstance: HumanCharacterRig = {
    group,
    bodyGroup,
    pelvisGroup,
    torsoPivot,
    headGroup,
    leftArm: leftArmParts.armPivot,
    leftForearm: leftArmParts.forearmPivot,
    leftHand: leftArmParts.handGroup,
    rightArm: rightArmParts.armPivot,
    rightForearm: rightArmParts.forearmPivot,
    rightHand: rightArmParts.handGroup,
    leftLeg: leftLegParts.legPivot,
    leftShin: leftLegParts.shinPivot,
    leftFoot: leftLegParts.footGroup,
    rightLeg: rightLegParts.legPivot,
    rightShin: rightLegParts.shinPivot,
    rightFoot: rightLegParts.footGroup,
    carretilha: currentCarretilha,
    manivela: currentManivela,
    tubinho,
    handLineLocal,
    handLineWorld,
    spoolWorld,
    cupLipWorld,
    marimbaExitWorld,
    backKiteMount,
    setAppearance,
    setCarretilhaVariant,
    setManivelaVariant,
    setBambooAppearance,
    setBackKite,
    setBackKiteVisible,
    setHeldHandKite,
    setMarimbaAppearance,
    updateAnchorMatrices,
    dispose: () => {
      if (currentBackKite) {
        kiteHolder.remove(currentBackKite.group);
        currentBackKite.dispose();
        currentBackKite = null;
      }
      if (currentHeldHandKite) {
        heldHandKiteMount.remove(currentHeldHandKite.group);
        currentHeldHandKite.dispose();
        currentHeldHandKite = null;
      }
      if (currentMarimbaModel) {
        marimbaMount.remove(currentMarimbaModel.group);
        currentMarimbaModel.dispose();
        currentMarimbaModel = null;
      }
      if (currentBambooModel) {
        bambooMount.remove(currentBambooModel.group);
        currentBambooModel = null;
      }
      bambooDisposables.forEach((d) => d.dispose());
      bambooDisposables = [];
      marimbaDisposables.forEach((d) => d.dispose());
      marimbaDisposables = [];
      currentCarretilha.dispose();
      carretilhaDisposables.forEach((d) => d.dispose());
      carretilhaDisposables = [];
      if (currentManivela) {
        currentManivela.dispose();
        currentManivela = null;
      }
      manivelaDisposables.forEach((d) => d.dispose());
      manivelaDisposables = [];
      tubinho.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
  return rigInstance;
}

/**
 * Applies natural anatomical poses & locomotion across player 3rd-person, bots, and xepeiros.
 * Positive X rotation swings a hanging -Y limb forward (-Z).
 */
export function applyHumanCharacterAnimation(
  rig: HumanCharacterRig,
  input: HumanCharacterAnimationInput,
): void {
  const t = input.elapsedTime;
  const seed = input.aiSeed ?? 0;
  const headPitch = input.headPitch ?? 0;
  const headYaw = input.headYaw ?? 0;

  // Reset baseline body heights/offsets
  rig.bodyGroup.position.set(0, 0, 0);
  rig.bodyGroup.rotation.set(0, 0, 0, 'YXZ');
  rig.pelvisGroup.position.set(0, 0.91, 0);
  rig.pelvisGroup.rotation.set(0, 0, 0, 'YXZ');
  rig.torsoPivot.position.set(0, 0.93, 0);
  rig.torsoPivot.rotation.set(0, 0, 0, 'YXZ');
  rig.headGroup.position.set(0, 0.56, -0.008);
  rig.leftHand.rotation.set(0, 0, 0, 'YXZ');
  rig.rightHand.rotation.set(0, 0, 0, 'YXZ');
  rig.leftFoot.rotation.set(0, 0, 0, 'YXZ');
  rig.rightFoot.rotation.set(0, 0, 0, 'YXZ');

  // Helper for natural bipedal gait
  const applyGaitLegs = (amp: number, stridePhase: number) => {
    const sL = Math.sin(stridePhase);
    const sR = -sL;
    rig.leftLeg.rotation.set(sL * amp, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(sR * amp, 0, 0, 'YXZ');
    // Bend knees backward (-X) during swing phase
    rig.leftShin.rotation.set(-Math.max(0, -sL * 0.65 + 0.12) * amp * 1.45, 0, 0, 'YXZ');
    rig.rightShin.rotation.set(-Math.max(0, -sR * 0.65 + 0.12) * amp * 1.45, 0, 0, 'YXZ');
    const bob = Math.abs(Math.sin(stridePhase)) * 0.025 * amp;
    rig.bodyGroup.position.y = bob;
  };

  if (input.mode === 'bike') {
    const pedalPhase = input.pedalPhase ?? t * 4;
    const steer = input.steerAngle ?? 0;
    rig.bodyGroup.position.set(0, -0.02, 0.16);
    rig.torsoPivot.rotation.set(-0.28, steer * 0.15, 0, 'YXZ');
    rig.headGroup.rotation.set(0.18 + headPitch * 0.5, headYaw * 0.6, 0, 'YXZ');

    rig.leftArm.rotation.set(0.88, -0.1, 0.08, 'YXZ');
    rig.leftForearm.rotation.set(0.32, 0.05, 0, 'YXZ');
    rig.rightArm.rotation.set(0.88, 0.1, -0.08, 'YXZ');
    rig.rightForearm.rotation.set(0.32, -0.05, 0, 'YXZ');

    const pL = Math.sin(pedalPhase);
    const pR = Math.sin(pedalPhase + Math.PI);
    rig.leftLeg.rotation.set(0.68 + pL * 0.36, 0, 0.04, 'YXZ');
    rig.leftShin.rotation.set(-0.78 - pL * 0.38, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(0.68 + pR * 0.36, 0, -0.04, 'YXZ');
    rig.rightShin.rotation.set(-0.78 - pR * 0.38, 0, 0, 'YXZ');
    return;
  }

  if (input.mode === 'car') {
    const isDriver = input.isCarDriver !== false;
    const steer = input.steerAngle ?? 0;
    const hx = input.headOffsetX ?? 0;
    const hy = input.headOffsetY ?? 0;
    const hz = input.headOffsetZ ?? 0;
    rig.bodyGroup.position.set(0, -0.49, 0.04);
    rig.torsoPivot.rotation.set(-0.16, 0, Math.max(-0.14, Math.min(0.14, hx * 0.28)), 'YXZ');
    rig.headGroup.position.set(hx * 0.72, 0.56 + hy, -0.008 + hz);
    rig.headGroup.rotation.set(
      headPitch * 0.72,
      headYaw,
      Math.max(-0.18, Math.min(0.18, -hx * 0.45)),
      'YXZ',
    );
    if (isDriver) {
      rig.leftArm.rotation.set(0.76 - steer * 0.22, -0.16, 0.08, 'YXZ');
      rig.leftForearm.rotation.set(0.46, 0, 0, 'YXZ');
      rig.rightArm.rotation.set(0.76 + steer * 0.22, 0.16, -0.08, 'YXZ');
      rig.rightForearm.rotation.set(0.46, 0, 0, 'YXZ');
    } else {
      rig.leftArm.rotation.set(0.42, -0.1, 0.08, 'YXZ');
      rig.leftForearm.rotation.set(0.64, 0, 0, 'YXZ');
      rig.rightArm.rotation.set(0.42, 0.1, -0.08, 'YXZ');
      rig.rightForearm.rotation.set(0.64, 0, 0, 'YXZ');
    }
    rig.leftLeg.rotation.set(1.26, 0, 0.05, 'YXZ');
    rig.leftShin.rotation.set(-1.18, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(1.26, 0, -0.05, 'YXZ');
    rig.rightShin.rotation.set(-1.18, 0, 0, 'YXZ');
    return;
  }

  if (input.mode === 'airborne') {
    rig.torsoPivot.rotation.set(-0.08, 0, 0, 'YXZ');
    rig.headGroup.rotation.set(headPitch, headYaw, 0, 'YXZ');
    rig.leftLeg.rotation.set(0.32, 0, 0.05, 'YXZ');
    rig.leftShin.rotation.set(-0.56, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(-0.18, 0, -0.05, 'YXZ');
    rig.rightShin.rotation.set(-0.32, 0, 0, 'YXZ');
    rig.leftArm.rotation.set(0.28, 0, 0.25, 'YXZ');
    rig.leftForearm.rotation.set(0.42, 0, 0, 'YXZ');
    rig.rightArm.rotation.set(0.28, 0, -0.25, 'YXZ');
    rig.rightForearm.rotation.set(0.42, 0, 0, 'YXZ');
    return;
  }

  if (input.mode === 'recovering') {
    const pullWave = Math.sin(t * 7.2 + seed);
    rig.torsoPivot.rotation.set(0.08, 0, 0, 'YXZ');
    rig.headGroup.rotation.set(-0.14 + headPitch * 0.4, headYaw, 0, 'YXZ');
    rig.leftArm.rotation.set(0.92 + pullWave * 0.34, -0.15, 0, 'YXZ');
    rig.leftForearm.rotation.set(0.42 + pullWave * 0.2, 0, 0, 'YXZ');
    rig.rightArm.rotation.set(0.92 - pullWave * 0.34, 0.15, 0, 'YXZ');
    rig.rightForearm.rotation.set(0.42 - pullWave * 0.2, 0, 0, 'YXZ');
    rig.leftLeg.rotation.set(0.14, 0, 0, 'YXZ');
    rig.leftShin.rotation.set(-0.12, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(-0.14, 0, 0, 'YXZ');
    rig.rightShin.rotation.set(-0.08, 0, 0, 'YXZ');
    return;
  }

  if (input.mode === 'bamboo') {
    const poke = Math.sin((input.bambooSwingAlpha ?? 0) * Math.PI) * 0.42;
    const stride = input.speedMps > 0.2 ? Math.min(0.55, input.speedMps * 0.14) : 0;
    if (stride > 0) applyGaitLegs(stride, input.walkDistance * 2.4);
    else {
      rig.leftLeg.rotation.set(0.06, 0, 0, 'YXZ');
      rig.leftShin.rotation.set(-0.08, 0, 0, 'YXZ');
      rig.rightLeg.rotation.set(-0.08, 0, 0, 'YXZ');
      rig.rightShin.rotation.set(-0.04, 0, 0, 'YXZ');
    }
    rig.torsoPivot.rotation.set(-0.06 - poke * 0.18, -0.14, 0, 'YXZ');
    rig.headGroup.rotation.set(headPitch, headYaw, 0, 'YXZ');
    rig.rightArm.rotation.set(0.75 + poke * 0.45, 0.12, 0, 'YXZ');
    rig.rightForearm.rotation.set(0.55, 0, 0, 'YXZ');
    rig.leftArm.rotation.set(0.92 + poke * 0.45, -0.22, 0, 'YXZ');
    rig.leftForearm.rotation.set(0.35, 0, 0, 'YXZ');
    return;
  }

  if (input.mode === 'marimba') {
    const stride = input.speedMps > 0.2 ? Math.min(0.55, input.speedMps * 0.14) : 0;
    if (stride > 0) applyGaitLegs(stride, input.walkDistance * 2.4);
    else {
      rig.leftLeg.rotation.set(0.08, 0, 0.03, 'YXZ');
      rig.leftShin.rotation.set(-0.08, 0, 0, 'YXZ');
      rig.rightLeg.rotation.set(-0.08, 0, -0.03, 'YXZ');
      rig.rightShin.rotation.set(-0.05, 0, 0, 'YXZ');
    }
    const phase = input.marimbaPhase ?? 'idle';
    const charge = Math.max(0, Math.min(1, input.marimbaChargeAlpha ?? 0));
    const throwWave = Math.sin(Math.max(0, Math.min(1, input.marimbaThrowAlpha ?? 0)) * Math.PI);
    const isReeling = phase === 'reeling' || phase === 'snagged_target';
    const reelWave = isReeling ? Math.sin(input.marimbaReelPhase ?? t * 10) : 0;

    rig.torsoPivot.rotation.set(
      0.04 * charge - 0.12 * throwWave,
      -0.28 * charge + 0.18 * throwWave,
      0,
      'YXZ',
    );
    rig.headGroup.rotation.set(headPitch, headYaw, 0, 'YXZ');
    // Left arm holds marimba spool stably in front-left
    rig.leftArm.rotation.set(0.62, -0.22, 0.06, 'YXZ');
    rig.leftForearm.rotation.set(0.58, 0.06, 0, 'YXZ');

    if (phase === 'charging') {
      rig.rightArm.rotation.set(-0.55 * charge + 0.35, -0.35 * charge, -0.28 * charge, 'YXZ');
      rig.rightForearm.rotation.set(0.95 * charge + 0.4, 0, 0, 'YXZ');
    } else if (throwWave > 0.01) {
      rig.rightArm.rotation.set(0.65 + 1.15 * throwWave, 0.2 * throwWave, -0.08, 'YXZ');
      rig.rightForearm.rotation.set(0.6 - 0.35 * throwWave, 0, 0, 'YXZ');
    } else if (isReeling) {
      rig.rightArm.rotation.set(0.88 + reelWave * 0.32, 0.16, 0, 'YXZ');
      rig.rightForearm.rotation.set(0.62 - reelWave * 0.28, 0, 0, 'YXZ');
    } else {
      rig.rightArm.rotation.set(0.45 + Math.sin(t * 2.2) * 0.04, 0.08, -0.06, 'YXZ');
      rig.rightForearm.rotation.set(0.55, 0, 0, 'YXZ');
    }
    return;
  }

  if (input.mode === 'kite_shocked') {
    const wave = Math.sin(t * 9.5 + seed);
    rig.torsoPivot.rotation.set(0.08 + wave * 0.025, 0, 0, 'YXZ');
    rig.headGroup.rotation.set(0.46, headYaw, wave * 0.04, 'YXZ');
    rig.leftLeg.rotation.set(0.08, 0, 0, 'YXZ');
    rig.leftShin.rotation.set(-0.08, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(-0.08, 0, 0, 'YXZ');
    rig.rightShin.rotation.set(-0.06, 0, 0, 'YXZ');
    rig.leftArm.rotation.set(0.72, -0.22, 0, 'YXZ');
    rig.leftForearm.rotation.set(0.45, 0, 0, 'YXZ');
    rig.rightArm.rotation.set(0.42 + wave * 0.18, -0.12, -0.2, 'YXZ');
    rig.rightForearm.rotation.set(0.68, 0, 0, 'YXZ');
    return;
  }

  if (input.mode === 'kite_reeling_broken') {
    rig.torsoPivot.rotation.set(-0.05, 0, 0, 'YXZ');
    rig.headGroup.rotation.set(-0.24, 0, 0, 'YXZ');
    rig.leftLeg.rotation.set(0.06, 0, 0, 'YXZ');
    rig.leftShin.rotation.set(-0.06, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(-0.06, 0, 0, 'YXZ');
    rig.rightShin.rotation.set(-0.06, 0, 0, 'YXZ');
    rig.leftArm.rotation.set(0.68, -0.28, 0, 'YXZ');
    rig.leftForearm.rotation.set(0.62, 0, 0, 'YXZ');
    const crank = input.windingPhase ?? t * 6;
    rig.rightArm.rotation.set(0.62 + Math.sin(crank) * 0.14, 0.34, 0, 'YXZ');
    rig.rightForearm.rotation.set(0.78 + Math.cos(crank) * 0.18, 0, 0, 'YXZ');
    return;
  }

  if (input.mode === 'kite_launching') {
    const p = Math.max(0, Math.min(1, input.launchProgress ?? 0));
    const prep = Math.min(1, p / 0.34);
    const smooth = (a: number, b: number, x: number) => {
      const u = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
      return u * u * (3 - 2 * u);
    };
    const raise = smooth(0.16, 0.44, p) * (1 - smooth(0.68, 1.0, p));
    const follow = smooth(0.42, 0.7, p) * (1 - smooth(0.75, 1.0, p));
    const settle = smooth(0.62, 1.0, p);

    rig.torsoPivot.rotation.set(
      0.08 * prep * (1 - follow) - 0.12 * follow - 0.02 * settle,
      -0.14 * prep * (1 - follow) + 0.08 * follow,
      0,
      'YXZ',
    );
    rig.leftLeg.rotation.set(0.16, 0, 0.03, 'YXZ');
    rig.leftShin.rotation.set(-0.16, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(-0.18, 0, -0.03, 'YXZ');
    rig.rightShin.rotation.set(-0.1, 0, 0, 'YXZ');

    // Left arm holds carretilha / bare ready, then moves up to active flight grip
    rig.leftArm.rotation.set(0.45 + 0.25 * settle, -0.22, 0.06, 'YXZ');
    rig.leftForearm.rotation.set(0.45 + 0.16 * settle, 0.05, 0, 'YXZ');

    // Right arm prepares kite, raises high, tosses into wind, then returns to flying pinch
    rig.rightArm.rotation.set(
      0.75 * prep + 1.15 * raise - 0.35 * follow + 0.92 * settle,
      -0.18 * prep + 0.12 * follow + 0.08 * settle,
      -0.14 * raise - 0.06 * (1 - settle),
      'YXZ',
    );
    rig.rightForearm.rotation.set(
      0.72 * prep + 0.35 * raise - 0.45 * follow + 0.58 * settle,
      0,
      0,
      'YXZ',
    );
    rig.headGroup.rotation.set(0.18 + 0.26 * raise - 0.1 * settle, headYaw, 0, 'YXZ');
    return;
  }

  if (input.mode === 'kite_collecting') {
    const p = Math.max(0, Math.min(1, input.collectProgress ?? 0));
    const smooth = (a: number, b: number, x: number) => {
      const u = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
      return u * u * (3 - 2 * u);
    };
    const crank = input.windingPhase ?? t * 11;
    const pullPhase = 1 - smooth(0.46, 0.62, p);
    const catchPhase = smooth(0.42, 0.6, p) * (1 - smooth(0.68, 0.92, p));
    const stowPhase = smooth(0.64, 1.0, p);

    rig.torsoPivot.rotation.set(-0.04 * pullPhase + 0.06 * stowPhase, -0.18 * stowPhase, 0, 'YXZ');
    rig.headGroup.rotation.set(
      0.22 * pullPhase + 0.1 * catchPhase - 0.06 * stowPhase,
      -0.12 * stowPhase,
      0,
      'YXZ',
    );
    rig.leftLeg.rotation.set(0.08, 0, 0.03, 'YXZ');
    rig.leftShin.rotation.set(-0.08, 0, 0, 'YXZ');
    rig.rightLeg.rotation.set(-0.08, 0, -0.03, 'YXZ');
    rig.rightShin.rotation.set(-0.05, 0, 0, 'YXZ');

    rig.leftArm.rotation.set(0.68 * pullPhase + 0.2 * (1 - pullPhase), -0.24 * pullPhase, 0.05, 'YXZ');
    rig.leftForearm.rotation.set(0.62 * pullPhase + 0.22 * (1 - pullPhase), 0.04, 0, 'YXZ');

    // Pull/crank -> reach up to catch kite -> sweep backward over shoulder to stow
    rig.rightArm.rotation.set(
      (0.68 + Math.sin(crank) * 0.16) * pullPhase + 1.35 * catchPhase - 0.55 * stowPhase,
      0.28 * pullPhase - 0.22 * catchPhase - 0.45 * stowPhase,
      -0.18 * stowPhase,
      'YXZ',
    );
    rig.rightForearm.rotation.set(
      (0.76 + Math.cos(crank) * 0.18) * pullPhase + 0.48 * catchPhase + 1.05 * stowPhase,
      0,
      0,
      'YXZ',
    );
    return;
  }

  if (input.mode === 'kite_pickup_ground') {
    const p = Math.max(0, Math.min(1, input.pickupProgress ?? 0));
    const smooth = (a: number, b: number, x: number) => {
      const u = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
      return u * u * (3 - 2 * u);
    };
    const crouch = smooth(0.18, 0.44, p) * (1 - smooth(0.56, 0.84, p));
    const reach = smooth(0.24, 0.48, p) * (1 - smooth(0.54, 0.74, p));
    const lift = smooth(0.54, 0.82, p) * (1 - smooth(0.84, 1.0, p));
    const stow = smooth(0.76, 1.0, p);

    // Lower pelvis & bend legs/knees into an authentic squat while leaning torso forward
    rig.bodyGroup.position.set(0, -0.36 * crouch, 0.04 * crouch);
    rig.pelvisGroup.rotation.set(-0.24 * crouch, 0, 0, 'YXZ');
    rig.torsoPivot.rotation.set(-0.56 * crouch - 0.08 * reach, -0.14 * reach - 0.22 * stow, 0, 'YXZ');
    rig.headGroup.rotation.set(-0.34 * crouch + 0.08 * lift, headYaw, 0, 'YXZ');

    rig.leftLeg.rotation.set(1.06 * crouch + 0.05, 0, 0.08 * crouch, 'YXZ');
    rig.leftShin.rotation.set(-1.62 * crouch - 0.05, 0, 0, 'YXZ');
    rig.leftFoot.rotation.set(0.54 * crouch, 0, 0, 'YXZ');

    rig.rightLeg.rotation.set(0.92 * crouch - 0.06, 0, -0.08 * crouch, 'YXZ');
    rig.rightShin.rotation.set(-1.46 * crouch - 0.04, 0, 0, 'YXZ');
    rig.rightFoot.rotation.set(0.52 * crouch, 0, 0, 'YXZ');

    // Left arm stays balanced out of the way; right arm reaches to ground kite, lifts it, and stows
    rig.leftArm.rotation.set(0.28 * crouch + 0.08, -0.14, 0.14 * crouch + 0.06, 'YXZ');
    rig.leftForearm.rotation.set(0.38 * crouch + 0.16, 0, 0, 'YXZ');

    rig.rightArm.rotation.set(
      1.18 * reach + 0.92 * lift - 0.48 * stow,
      -0.18 * reach + 0.12 * lift - 0.42 * stow,
      -0.12 * reach - 0.16 * stow,
      'YXZ',
    );
    rig.rightForearm.rotation.set(
      0.22 * reach + 0.88 * lift + 1.02 * stow,
      0,
      0,
      'YXZ',
    );
    return;
  }

  if (input.mode === 'kite_flying') {
    const walkAmp = input.speedMps > 0.15 ? Math.min(0.45, input.speedMps * 0.18) : 0;
    if (walkAmp > 0) {
      applyGaitLegs(walkAmp, input.walkDistance * 2.8 + seed);
    } else {
      rig.leftLeg.rotation.set(0.07, 0, 0.03, 'YXZ');
      rig.leftShin.rotation.set(-0.08, 0, 0, 'YXZ');
      rig.rightLeg.rotation.set(-0.07, 0, -0.03, 'YXZ');
      rig.rightShin.rotation.set(-0.04, 0, 0, 'YXZ');
    }

    const pullWave = Math.sin(t * 10.5 + seed);
    const torsoLean = input.isPulling
      ? -0.07 - Math.sin(t * 9.5 + seed) * 0.03
      : Math.sin(t * 1.6 + seed) * 0.015;
    rig.torsoPivot.rotation.set(torsoLean, 0, 0, 'YXZ');
    rig.headGroup.rotation.set(headPitch, headYaw, 0, 'YXZ');

    // Left arm cradles carretilha or manivela stably in front-left
    rig.leftArm.rotation.set(0.68, -0.24, 0.04, 'YXZ');
    rig.leftForearm.rotation.set(0.62, 0.08, 0, 'YXZ');

    const isCrankingManivela = Boolean(input.hasManivelaEquipped && input.isLettingOut);
    if ((input.isReelingIn && !input.isPulling) || isCrankingManivela) {
      const crankAng = input.windingPhase ?? t * 7;
      // Right hand orbits just outside the +X crank wheel / knob without passing into the wound line drum
      rig.rightArm.rotation.set(0.68 + Math.sin(crankAng) * 0.11, 0.28 + Math.cos(crankAng) * 0.08, 0.06, 'YXZ');
      rig.rightForearm.rotation.set(0.84 + Math.cos(crankAng) * 0.13, -0.14, 0, 'YXZ');
    } else if (input.isPulling) {
      rig.rightArm.rotation.set(0.95 + pullWave * 0.26, 0.08, pullWave * 0.08, 'YXZ');
      rig.rightForearm.rotation.set(0.68 - pullWave * 0.28, 0, 0, 'YXZ');
    } else if (input.isLettingOut) {
      const feedWave = Math.sin(t * 5.2 + seed);
      rig.rightArm.rotation.set(0.84 + feedWave * 0.08, -0.04, -0.08, 'YXZ');
      rig.rightForearm.rotation.set(0.42 + feedWave * 0.10, 0.04, 0, 'YXZ');
    } else {
      const flickSide = Math.sin(t * 4.8 + seed);
      const flickPitch = Math.sin(t * 2.9 + seed * 0.7);
      rig.rightArm.rotation.set(
        0.92 + flickPitch * 0.14,
        0.08 + flickSide * 0.14,
        flickSide * 0.1,
        'YXZ',
      );
      rig.rightForearm.rotation.set(0.58 + flickPitch * 0.18, 0, 0, 'YXZ');
    }
    return;
  }

  // Standard locomotion (idle / walk / run)
  if (input.mode === 'run' || input.mode === 'walk') {
    const isRun = input.mode === 'run';
    const amp = isRun ? 0.78 : Math.min(0.55, Math.max(0.24, input.speedMps * 0.14));
    const phase = input.walkDistance * (isRun ? 2.1 : 2.5) + seed;
    applyGaitLegs(amp, phase);

    const s = Math.sin(phase);
    rig.torsoPivot.rotation.set(
      isRun ? -0.16 : -0.05,
      -s * (isRun ? 0.12 : 0.06),
      0,
      'YXZ',
    );
    rig.headGroup.rotation.set(headPitch, headYaw + s * 0.04, 0, 'YXZ');
    if (input.holdingLeftGear) {
      rig.leftArm.rotation.set(0.38 - s * amp * 0.18, -0.14, 0.08, 'YXZ');
      rig.leftForearm.rotation.set(0.56, 0.05, 0, 'YXZ');
    } else {
      rig.leftArm.rotation.set(-s * amp * 0.75, 0, 0.06, 'YXZ');
      rig.leftForearm.rotation.set((isRun ? 0.92 : 0.36) + Math.max(0, -s) * 0.25, 0, 0, 'YXZ');
    }
    rig.rightArm.rotation.set(s * amp * 0.75, 0, -0.06, 'YXZ');
    rig.rightForearm.rotation.set((isRun ? 0.92 : 0.36) + Math.max(0, s) * 0.25, 0, 0, 'YXZ');
    return;
  }

  // Idle breathing stance
  const breath = Math.sin(t * 1.7 + seed);
  rig.torsoPivot.rotation.set(breath * 0.014, 0, 0, 'YXZ');
  rig.headGroup.rotation.set(headPitch + breath * 0.015, headYaw, 0, 'YXZ');
  rig.leftLeg.rotation.set(0.02, 0, 0.025, 'YXZ');
  rig.leftShin.rotation.set(-0.03, 0, 0, 'YXZ');
  rig.rightLeg.rotation.set(-0.02, 0, -0.025, 'YXZ');
  rig.rightShin.rotation.set(-0.03, 0, 0, 'YXZ');
  if (input.holdingLeftGear) {
    rig.leftArm.rotation.set(0.42 + breath * 0.02, -0.16, 0.08, 'YXZ');
    rig.leftForearm.rotation.set(0.54, 0.04, 0, 'YXZ');
  } else {
    rig.leftArm.rotation.set(0.04 + breath * 0.02, 0, 0.055, 'YXZ');
    rig.leftForearm.rotation.set(0.14, 0, 0, 'YXZ');
  }
  rig.rightArm.rotation.set(-0.03 - breath * 0.02, 0, -0.055, 'YXZ');
  rig.rightForearm.rotation.set(0.14, 0, 0, 'YXZ');
}
