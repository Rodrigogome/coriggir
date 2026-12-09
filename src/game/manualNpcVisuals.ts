import * as THREE from 'three';
import { buildCompositeBicycleMesh } from './bikeShopWorld';
import type { CustomCarretilhaInstance } from './botCarretilha';
import { generateBotAppearanceFromSeed } from './characterAppearance';
import {
  applyHumanCharacterAnimation,
  buildHumanCharacterRig,
  type HumanCharacterRig,
} from './humanCharacterRig';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import { kiteHasRabiola } from './kiteInventory';
import type { BotPlacementSpec, XepeiroPlacementSpec } from './types';

export interface ManualBotActor {
  spec: BotPlacementSpec;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  carretilha: CustomCarretilhaInstance;
  spoolGroup: THREE.Group;
  humanRig: HumanCharacterRig;
  handLineLocal: THREE.Vector3;
  handLineWorld: THREE.Vector3;
  spoolWorld: THREE.Vector3;
  cupLipWorld: THREE.Vector3;
  aiState: 'idle' | 'launching' | 'flying' | 'paused';
  animPhase: number;
  dispose: () => void;
}

export interface ManualXepeiroActor {
  spec: XepeiroPlacementSpec;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  carretilha: CustomCarretilhaInstance;
  humanRig: HumanCharacterRig;
  handLineLocal: THREE.Vector3;
  handLineWorld: THREE.Vector3;
  spoolWorld: THREE.Vector3;
  cupLipWorld: THREE.Vector3;
  bikeVisual?: {
    group: THREE.Group;
    frontWheel: THREE.Group;
    rearWheel: THREE.Group;
    forkGroup: THREE.Group;
    crankGroup: THREE.Group;
  };
  state: 'idle' | 'patrol' | 'chasing' | 'recovering' | 'launching' | 'flying';
  targetCutId: string | null;
  speed: number;
  animPhase: number;
  dispose: () => void;
}

function applyPreviewTint(root: THREE.Object3D, emissiveHex: number): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.transparent = true;
        mat.opacity = 0.88;
        mat.emissive.setHex(emissiveHex);
        mat.emissiveIntensity = 0.26;
      }
    }
  });
}

function disposeObjectTree(root: THREE.Object3D): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !seenGeos.has(obj.geometry)) {
        seenGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !seenMats.has(m)) {
          seenMats.add(m);
          m.dispose();
        }
      }
    }
  });
}

/**
 * Builds the 3D realistic human rig for a manually placed Bot (pipeiro with carretilha).
 * Used for world placement, live kite-flying animation, and the F10 Editor hover preview.
 */
export function buildManualBotActor(
  spec: BotPlacementSpec,
  opts?: { isPreview?: boolean; castShadow?: boolean },
): ManualBotActor {
  const isPreview = Boolean(opts?.isPreview);
  const castShadow = Boolean(opts?.castShadow) && !isPreview;
  const disposables: Array<{ dispose: () => void }> = [];

  const appearance = generateBotAppearanceFromSeed(`${spec.id}:${spec.name}:${spec.presetKey}`, {
    skinHex: spec.skinHex,
    shirtHex: spec.shirtHex,
    shortsHex: spec.shortsHex,
    capHex: spec.capHex,
  });

  const humanRig = buildHumanCharacterRig({
    appearance,
    castShadow,
    carretilhaVariantId: spec.carretilhaVariantId ?? 'madeira-ouro',
  });
  humanRig.group.name = isPreview ? `preview_bot_${spec.id}` : `manual_bot_${spec.id}`;

  const defaultConfig = createDefaultCustomizationForModel(spec.modelId);
  humanRig.setBackKite(defaultConfig, kiteHasRabiola(spec.modelId));
  humanRig.setBackKiteVisible(true);

  applyHumanCharacterAnimation(humanRig, {
    mode: 'idle',
    elapsedTime: 0,
    walkDistance: 0,
    speedMps: 0,
  });
  humanRig.updateAnchorMatrices(false);

  if (isPreview) {
    applyPreviewTint(humanRig.group, 0x0ea5e9);
    addPreviewGroundIndicator(humanRig.group, 0x38bdf8, 0.82, disposables);
  }

  return {
    spec,
    group: humanRig.group,
    bodyGroup: humanRig.bodyGroup,
    headGroup: humanRig.headGroup,
    leftArm: humanRig.leftArm,
    rightArm: humanRig.rightArm,
    leftLeg: humanRig.leftLeg,
    rightLeg: humanRig.rightLeg,
    carretilha: humanRig.carretilha,
    spoolGroup: humanRig.carretilha.spoolGroup,
    humanRig,
    handLineLocal: humanRig.handLineLocal,
    handLineWorld: humanRig.handLineWorld,
    spoolWorld: humanRig.spoolWorld,
    cupLipWorld: humanRig.cupLipWorld,
    aiState: 'idle',
    animPhase: 0,
    dispose: () => {
      humanRig.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Builds the 3D realistic human rig for a manually placed Xepeiro (foot runner or cyclist).
 * Includes articulated limbs, optional bicycle, stowed back kite when applicable, and toggleable carretilha.
 */
export function buildManualXepeiroActor(
  spec: XepeiroPlacementSpec,
  opts?: { isPreview?: boolean; castShadow?: boolean },
): ManualXepeiroActor {
  const isPreview = Boolean(opts?.isPreview);
  const castShadow = Boolean(opts?.castShadow) && !isPreview;
  const isBike = spec.transport === 'bike';
  const disposables: Array<{ dispose: () => void }> = [];

  const appearance = generateBotAppearanceFromSeed(`${spec.id}:${spec.name}:${spec.presetKey}`, {
    skinHex: spec.skinHex,
    shirtHex: spec.shirtHex,
    shortsHex: spec.shortsHex,
    capHex: spec.capHex,
    preferBikeShoe: isBike,
  });

  const humanRig = buildHumanCharacterRig({
    appearance,
    castShadow,
    carretilhaVariantId: spec.carretilhaVariantId ?? 'metal-azul',
  });
  humanRig.group.name = isPreview ? `preview_xepeiro_${spec.id}` : `manual_xepeiro_${spec.id}`;
  humanRig.carretilha.group.visible = false;

  const canFlyKite = spec.role === 'empinar' || spec.role === 'hibrido';
  if (canFlyKite) {
    const kiteModel = spec.modelId ?? 'raia';
    const config = createDefaultCustomizationForModel(kiteModel);
    humanRig.setBackKite(config, kiteHasRabiola(kiteModel));
    humanRig.setBackKiteVisible(true);
  } else {
    humanRig.setBackKiteVisible(false);
  }

  let bikeVisual: ManualXepeiroActor['bikeVisual'];
  if (isBike) {
    bikeVisual = buildCompositeBicycleMesh(
      spec.bikeColor ?? '#2563eb',
      spec.bikeAccent ?? '#facc15',
      castShadow,
    );
    humanRig.group.add(bikeVisual.group);
  }

  applyHumanCharacterAnimation(humanRig, {
    mode: isBike ? 'bike' : 'idle',
    elapsedTime: 0,
    walkDistance: 0,
    speedMps: 0,
    pedalPhase: 0.4,
    steerAngle: 0,
  });
  humanRig.updateAnchorMatrices(false);

  if (isPreview) {
    applyPreviewTint(humanRig.group, 0x16a34a);
    addPreviewGroundIndicator(humanRig.group, 0x22c55e, isBike ? 1.15 : 0.82, disposables);
  }

  return {
    spec,
    group: humanRig.group,
    bodyGroup: humanRig.bodyGroup,
    headGroup: humanRig.headGroup,
    leftArm: humanRig.leftArm,
    rightArm: humanRig.rightArm,
    leftLeg: humanRig.leftLeg,
    rightLeg: humanRig.rightLeg,
    carretilha: humanRig.carretilha,
    humanRig,
    handLineLocal: humanRig.handLineLocal,
    handLineWorld: humanRig.handLineWorld,
    spoolWorld: humanRig.spoolWorld,
    cupLipWorld: humanRig.cupLipWorld,
    bikeVisual,
    state: 'idle',
    targetCutId: null,
    speed: 0,
    animPhase: 0,
    dispose: () => {
      if (bikeVisual) {
        disposeObjectTree(bikeVisual.group);
      }
      humanRig.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

function addPreviewGroundIndicator(
  group: THREE.Group,
  colorHex: number,
  radius: number,
  disposables: Array<{ dispose: () => void }>,
): void {
  const ringGeo = new THREE.RingGeometry(Math.max(0.4, radius - 0.16), radius + 0.14, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.12;
  group.add(ring);

  // Forward direction arrow (-Z) so user knows where bot/xepeiro faces while rotating
  const arrowGeo = new THREE.ConeGeometry(0.24, 0.56, 8);
  arrowGeo.rotateX(-Math.PI / 2);
  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
  });
  const arrow = new THREE.Mesh(arrowGeo, arrowMat);
  arrow.position.set(0, 0.2, -(radius + 0.36));
  group.add(arrow);

  disposables.push(ringGeo, ringMat, arrowGeo, arrowMat);
}
