import * as THREE from 'three';
import { buildBambooPoleModel } from './bambooModels';
import type { BambooRigPhysicsState } from './bambooPhysics';
import {
  buildCustomCarretilha,
  computeReelWoundFillRatio,
  getBotCarretilhaVariantById,
  type BotCarretilhaVariant,
  type SpoolWoundLayerVisual,
} from './botCarretilha';
import {
  getCarretilhaShopSpecById,
  type BambooId,
  type BambooPoleSpec,
} from './shopCatalog';
import type { BikeModelSpec } from './bikeCatalog';
import type { BikeRideState } from './bikePhysics';
import type { ReelAnchorInfo } from './kiteLine';
import type { KitePhysicsState } from './kitePhysics';
import { getManivelaShopSpecById } from './manivelaCatalog';
import { buildCustomManivela, type CustomManivelaInstance } from './manivelaModels';
import type { LineTierId } from './kiteLineTypes';
import { buildTubinhoSpool3D, type TubinhoSpoolInstance } from './tubinhoModel';
import { PLAYER_EYE_HEIGHT } from './physics';
import type { WoundSpoolLayer } from './recoveredLine';
import {
  createDefaultPlayerAppearance,
  resolveSkinColors,
  type PlayerAppearanceConfig,
} from './characterAppearance';
import { buildBrazilianKite, type BrazilianKiteInstance } from './kiteModel';
import type { KiteCustomizationConfig } from './kiteCustomization';
import type { OwnedMarimbaItem } from './kiteInventory';
import { buildMarimbaModel, type MarimbaModelInstance } from './marimbaModels';
import type { MarimbaPhysicsState } from './marimbaPhysics';
import { naturalizeFabricColor } from './materialShaders';
import type { PlayerState } from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export interface FirstPersonRigInput {
  playerYaw: number;
  playerPitch: number;
  walkDistance: number;
  isGrounded: boolean;
  isSprinting: boolean;
  kiteMode: 'flying' | 'stowed' | 'lost';
  isPulling: boolean;
  desbiqueActive: boolean;
  desbiquePulse: number;
  tension: number;
  reelVelocity: number;
  letOutSlack: number;
  windingPhase: number;
  windingSpeed: number;
  isRetracting?: boolean;
  bareHandLineMode?: boolean;
  isManivelaEquipped?: boolean;
  isCarretilhaEquipped?: boolean;
  knotTieAlpha?: number;
  launchProgress?: number;
  collectProgress?: number;
  groundPickupProgress?: number;
  isZooming: boolean;
  zoomLevel?: number;
  elapsedTime: number;
  dt: number;
}

export interface FirstPersonRigState {
  initialized: boolean;
  bodyYaw: number;
  armPitch: number;
  zoomFactor: number;
  zoomDropY: number;
  bareHandMode: boolean;
  isManivelaEquipped: boolean;
  bareHandBlend: number;
  knotTieBlend: number;
  launchProgress: number;
  launchBlend: number;
  collectProgress: number;
  collectBlend: number;
  groundPickupProgress: number;
  groundPickupBlend: number;
  cameraCrouchDropY: number;
  bareReelPullBlend: number;
  bareReelCyclePhase: number;
  giveLineBlend: number;
  reelInBlend: number;
  reelHoldTimer: number;
  lineReleasedToSpool: number;
  desbiqueBlend: number;
  puxaoBlend: number;
  rightPalmRollRad: number;
  rightPalmRollDeg: number;
  cuppedAmount: number;
  lineFlowPhase: number;
  desbiqueCyclePhase: number;
  spoolAngle: number;
  walkBobX: number;
  walkBobY: number;
  rightHandOffsetX: number;
  rightHandOffsetY: number;
  rightHandOffsetZ: number;
  leftHandOffsetY: number;
  carretilhaCounterPitch: number;
}

export function createInitialRigState(playerYaw = 0, playerPitch = 0): FirstPersonRigState {
  return {
    initialized: false,
    bodyYaw: playerYaw,
    armPitch: clamp(playerPitch * 0.72, -0.22, 0.72),
    zoomFactor: 0,
    zoomDropY: 0,
    bareHandMode: false,
    isManivelaEquipped: false,
    bareHandBlend: 0,
    knotTieBlend: 0,
    launchProgress: 0,
    launchBlend: 0,
    collectProgress: 0,
    collectBlend: 0,
    groundPickupProgress: 0,
    groundPickupBlend: 0,
    cameraCrouchDropY: 0,
    bareReelPullBlend: 0,
    bareReelCyclePhase: 0,
    giveLineBlend: 0,
    reelInBlend: 0,
    reelHoldTimer: 0,
    lineReleasedToSpool: 0,
    desbiqueBlend: 0,
    puxaoBlend: 0,
    rightPalmRollRad: 0,
    rightPalmRollDeg: 0,
    cuppedAmount: 0,
    lineFlowPhase: 0,
    desbiqueCyclePhase: 0,
    spoolAngle: 0,
    walkBobX: 0,
    walkBobY: 0,
    rightHandOffsetX: 0,
    rightHandOffsetY: 0,
    rightHandOffsetZ: 0,
    leftHandOffsetY: 0,
    carretilhaCounterPitch: 0,
  };
}

/**
 * Pure deterministic rig kinematics solver (unit-tested in node:test).
 * Decouples torso yaw/carretilha horizon attitude from twitchy camera pitch/look,
 * drives "Enrolando" (finger-in-hole cranking + releasing line), "Dando Linha"
 * (palm-up cupped conchinha), "Desbique", "Puxão", spool rotation, and zoom exit.
 */
export function stepFirstPersonRigState(
  state: FirstPersonRigState,
  input: FirstPersonRigInput,
): FirstPersonRigState {
  const dt = clamp(input.dt, 0, 0.05);
  if (!state.initialized) {
    state.initialized = true;
    state.bodyYaw = input.playerYaw;
    state.armPitch = clamp(input.playerPitch * 0.72, -0.22, 0.72);
  }

  // 1. Torso-space yaw lag + horizon-friendly pitch tracking (carretilha does not spin 1:1 with camera)
  const yawErr = wrapAngle(input.playerYaw - state.bodyYaw);
  const yawRate = 1 - Math.exp(-9.2 * dt);
  state.bodyYaw = wrapAngle(state.bodyYaw + yawErr * yawRate);

  const targetArmPitch = clamp(input.playerPitch * 0.72, -0.22, 0.72);
  state.armPitch += (targetArmPitch - state.armPitch) * (1 - Math.exp(-10.5 * dt));

  // Counter-pitch carretilha against steep pitch so the reel remains naturally horizon-grounded
  state.carretilhaCounterPitch = -state.armPitch * 0.58;

  // 2. Smooth Zoom Transition (hands & arms exit cleanly below camera FOV during zoom)
  const zoomTarget =
    input.zoomLevel !== undefined ? clamp(input.zoomLevel, 0, 1) : input.isZooming ? 1 : 0;
  state.zoomFactor += (zoomTarget - state.zoomFactor) * (1 - Math.exp(-9.5 * dt));
  const smoothZoom = state.zoomFactor * state.zoomFactor * (3 - 2 * state.zoomFactor);
  state.zoomDropY = -0.56 * smoothZoom;

  // 3. Reeling In ("Enrolando a Linha") vs Manivela Reverse/Forward Cranking vs Bare-Hand Line Mode:
  const bareHand = Boolean(input.bareHandLineMode);
  const manivelaActive = Boolean(input.isManivelaEquipped) && !bareHand;
  const carretilhaActive = Boolean(input.isCarretilhaEquipped) && !bareHand && !manivelaActive;
  state.bareHandMode = bareHand;
  state.isManivelaEquipped = manivelaActive;
  const knotTarget = clamp(input.knotTieAlpha ?? 0, 0, 1);
  state.knotTieBlend += (knotTarget - state.knotTieBlend) * (1 - Math.exp(-22.0 * dt));
  const bareRate = !bareHand && knotTarget > 0.02 ? 32.0 : 16.0;
  state.bareHandBlend += ((bareHand ? 1 : 0) - state.bareHandBlend) * (1 - Math.exp(-bareRate * dt));

  const isGearCrankPull =
    (manivelaActive || carretilhaActive) &&
    input.kiteMode === 'flying' &&
    input.isPulling;
  const isReelingInRaw =
    (input.kiteMode === 'flying' && input.reelVelocity > 0.12) ||
    (input.kiteMode === 'lost' && Boolean(input.isRetracting)) ||
    isGearCrankPull;
  const isManivelaLettingOutRaw =
    manivelaActive &&
    input.kiteMode === 'flying' &&
    !input.isPulling &&
    input.reelVelocity < -0.12;
  const isCrankingRaw = isReelingInRaw || isManivelaLettingOutRaw;
  if (isCrankingRaw) {
    state.reelHoldTimer = isGearCrankPull ? 0.06 : 0.36;
  } else {
    state.reelHoldTimer = Math.max(0, state.reelHoldTimer - dt);
  }
  const isReelingIn = isCrankingRaw || state.reelHoldTimer > 0;
  const reelTarget = !bareHand && isReelingIn ? 1 : 0;
  const reelRate = reelTarget > 0 ? 15.0 : 8.5;
  state.reelInBlend += (reelTarget - state.reelInBlend) * (1 - Math.exp(-reelRate * dt));
  state.lineReleasedToSpool = bareHand ? 0 : clamp((state.reelInBlend - 0.12) / 0.52, 0, 1);

  const barePullTarget = bareHand && isReelingInRaw ? 1 : 0;
  state.bareReelPullBlend +=
    (barePullTarget - state.bareReelPullBlend) * (1 - Math.exp(-12.0 * dt));
  if (state.bareReelPullBlend > 0.02) {
    const pullCycleSpeed = clamp(Math.abs(input.reelVelocity) * 0.9, 4.2, 8.8);
    state.bareReelCyclePhase += pullCycleSpeed * dt;
  }

  // 4. Giving Line ("Dando Linha"): active when Scroll Up lets line out (Carretilha opens conchinha; Manivela spins wheel in reverse)
  const isGivingLine =
    !manivelaActive &&
    !isReelingIn &&
    input.kiteMode === 'flying' &&
    !input.isPulling &&
    (input.reelVelocity < -0.15 || input.letOutSlack > 0.035);
  const giveTarget = isGivingLine ? 1 : 0;
  const giveRate = isGivingLine ? 14.0 : 8.5;
  state.giveLineBlend += (giveTarget - state.giveLineBlend) * (1 - Math.exp(-giveRate * dt));

  if (state.giveLineBlend > 0.02) {
    const flowRate = Math.max(4.5, Math.abs(input.reelVelocity) * 1.45);
    state.lineFlowPhase += flowRate * dt;
  }

  // 5. Puxão vs Desbique blends
  const puxaoTarget = !isReelingIn && input.kiteMode === 'flying' && input.isPulling ? 1 : 0;
  state.puxaoBlend += (puxaoTarget - state.puxaoBlend) * (1 - Math.exp(-18.0 * dt));

  const desbiqueTarget =
    input.kiteMode === 'flying' && input.desbiqueActive && !input.isPulling && !isGivingLine && !isReelingIn
      ? 1
      : 0;
  state.desbiqueBlend += (desbiqueTarget - state.desbiqueBlend) * (1 - Math.exp(-11.0 * dt));

  if (state.desbiqueBlend > 0.02) {
    state.desbiqueCyclePhase += (5.8 + input.desbiquePulse * 4.0) * dt;
  }

  // 6. Right Palm Roll & Cupped Shape ("palma de lado" -> "palma para cima + conchinha")
  const baseSidewaysRoll = -0.04;
  const giveSupination = -1.45; // rotates inner palm skyward (+Y) into open "conchinha"
  const puxaoGripTilt = 0.14; // firmer vertical pull grip during Puxão
  const desbiqueWristTilt =
    state.desbiqueBlend * (-0.20 + Math.sin(state.desbiqueCyclePhase) * 0.15);

  state.rightPalmRollRad =
    (baseSidewaysRoll +
      state.giveLineBlend * giveSupination +
      state.puxaoBlend * puxaoGripTilt +
      desbiqueWristTilt) *
    (1 - state.reelInBlend * 0.65);
  state.rightPalmRollDeg = Math.round((-state.rightPalmRollRad * 180) / Math.PI);
  state.cuppedAmount = clamp(state.giveLineBlend * (1 - state.reelInBlend), 0, 1);

  // 7. Right Hand & Left Hand Spatial Choreography
  const tensionJitter =
    state.puxaoBlend > 0.25
      ? Math.sin(input.elapsedTime * 34.0) * 0.0022 * input.tension * state.puxaoBlend
      : 0;

  // Subtle human breathing micro-motion even when standing still (fades smoothly during zoom)
  const breathFactor = 1 - smoothZoom;
  const idleBreathY = Math.sin(input.elapsedTime * 1.55) * 0.0026 * breathFactor;
  const idleBreathX = Math.cos(input.elapsedTime * 0.92) * 0.0018 * breathFactor;

  // Walk sway synced to footsteps
  const walkAmp = input.isGrounded ? (input.isSprinting ? 0.012 : 0.006) : 0;
  state.walkBobX = Math.cos(input.walkDistance * 1.8) * walkAmp + idleBreathX;
  state.walkBobY = Math.sin(input.walkDistance * 3.6) * walkAmp * 0.85 + idleBreathY;

  const desbiqueFlickZ =
    state.desbiqueBlend *
    (Math.sin(state.desbiqueCyclePhase) * 0.018 - input.desbiquePulse * 0.014);
  const desbiqueFlickY =
    state.desbiqueBlend * Math.cos(state.desbiqueCyclePhase) * 0.012;

  const giveSlideOffset =
    state.giveLineBlend * (Math.sin(state.lineFlowPhase) * 0.014);

  const knotTie = state.knotTieBlend * (1 - smoothZoom);
  const knotCinchX = knotTie * Math.sin(input.elapsedTime * 22.0) * 0.012;
  const knotCinchY = knotTie * Math.cos(input.elapsedTime * 14.0) * 0.008;

  state.rightHandOffsetX =
    state.walkBobX * 0.7 -
    state.giveLineBlend * 0.025 +
    state.puxaoBlend * 0.018 +
    smoothZoom * 0.11 -
    knotTie * 0.078 +
    knotCinchX +
    tensionJitter;

  state.rightHandOffsetY =
    state.walkBobY +
    state.zoomDropY -
    state.puxaoBlend * 0.024 +
    state.giveLineBlend * 0.012 +
    knotTie * 0.018 +
    knotCinchY +
    desbiqueFlickY;

  state.rightHandOffsetZ =
    state.puxaoBlend * 0.055 -
    state.giveLineBlend * 0.02 +
    knotTie * 0.016 +
    desbiqueFlickZ +
    giveSlideOffset +
    smoothZoom * 0.09;

  state.leftHandOffsetY =
    state.walkBobY * 0.85 +
    state.zoomDropY +
    knotTie * 0.018 -
    state.puxaoBlend * 0.008;

  // 7b. Launch, Collect/Retract, and Ground Pickup Gesture State
  const lp = clamp(input.launchProgress ?? 0, 0, 1);
  state.launchProgress = lp;
  state.launchBlend =
    lp > 0.001 && lp < 0.999
      ? smoothstep(0, 0.1, lp) * (1 - smoothstep(0.84, 1.0, lp))
      : 0;

  const cp = clamp(input.collectProgress ?? 0, 0, 1);
  state.collectProgress = cp;
  state.collectBlend =
    cp > 0.001 && cp < 0.999
      ? smoothstep(0, 0.1, cp) * (1 - smoothstep(0.86, 1.0, cp))
      : 0;

  const gp = clamp(input.groundPickupProgress ?? 0, 0, 1);
  state.groundPickupProgress = gp;
  state.groundPickupBlend =
    gp > 0.001 && gp < 0.999
      ? smoothstep(0, 0.12, gp) * (1 - smoothstep(0.86, 1.0, gp))
      : 0;
  if (gp > 0.001 && gp < 0.999) {
    const crouchCurve = smoothstep(0.18, 0.44, gp) * (1 - smoothstep(0.56, 0.84, gp));
    state.cameraCrouchDropY = -0.48 * crouchCurve;
  } else {
    state.cameraCrouchDropY = 0;
  }

  // 8. Carretilha / Manivela Spool Angle (calm natural human cranking speed, forward on reel-in, reverse on let-out)
  if (!bareHand) {
    if (Math.abs(input.windingPhase) > 1e-5) {
      state.spoolAngle = input.windingPhase;
    } else if (Math.abs(input.windingSpeed) > 0.05) {
      state.spoolAngle += input.windingSpeed * dt;
    } else if (isReelingIn) {
      const sign = input.reelVelocity < -0.05 ? -1 : 1;
      const proportionalSpeed = clamp(Math.abs(input.reelVelocity) * 0.95, 4.5, 11.5);
      state.spoolAngle += sign * proportionalSpeed * dt;
    }
  }

  return state;
}

interface SkinTextureSet {
  skinMap: THREE.CanvasTexture | null;
  palmMap: THREE.CanvasTexture | null;
  skinCanvas: HTMLCanvasElement | null;
  palmCanvas: HTMLCanvasElement | null;
  armBump: THREE.CanvasTexture | null;
  fingerBump: THREE.CanvasTexture | null;
  sleeveMap: THREE.CanvasTexture | null;
  sleeveBump: THREE.CanvasTexture | null;
  metalMap: THREE.CanvasTexture | null;
  dispose: () => void;
}

function paintRigSkinCanvases(
  skinCanvas: HTMLCanvasElement,
  palmCanvas: HTMLCanvasElement,
  skinHex: string,
  palmHex: string,
): void {
  const sCtx = skinCanvas.getContext('2d')!;
  const cMain = new THREE.Color(skinHex);
  const cHi = cMain.clone().offsetHSL(0, -0.02, 0.035);
  const cLo = cMain.clone().offsetHSL(0, 0.01, -0.045);

  const skinBaseGrad = sCtx.createLinearGradient(0, 0, 256, 256);
  skinBaseGrad.addColorStop(0, `#${cMain.getHexString()}`);
  skinBaseGrad.addColorStop(0.5, `#${cHi.getHexString()}`);
  skinBaseGrad.addColorStop(1, `#${cLo.getHexString()}`);
  sCtx.fillStyle = skinBaseGrad;
  sCtx.fillRect(0, 0, 256, 256);

  // Subtle dorsal knuckle warmth + fine natural pore/freckle micro-variation
  const knuckleGlow = sCtx.createLinearGradient(0, 175, 0, 256);
  knuckleGlow.addColorStop(0, 'rgba(135, 62, 40, 0.0)');
  knuckleGlow.addColorStop(0.65, 'rgba(135, 62, 40, 0.11)');
  knuckleGlow.addColorStop(1, 'rgba(112, 48, 30, 0.08)');
  sCtx.fillStyle = knuckleGlow;
  sCtx.fillRect(0, 175, 256, 81);
  for (let i = 0; i < 1800; i++) {
    const px = (i * 73) % 256;
    const py = (i * 139) % 256;
    sCtx.fillStyle =
      i % 3 === 0
        ? 'rgba(72, 36, 22, 0.045)'
        : i % 3 === 1
          ? 'rgba(220, 178, 152, 0.035)'
          : 'rgba(115, 62, 40, 0.03)';
    sCtx.fillRect(px, py, 2, 2);
  }

  // Ventral palm warmth + creases
  const pCtx = palmCanvas.getContext('2d')!;
  pCtx.drawImage(skinCanvas, 0, 0);

  const cPalm = new THREE.Color(palmHex);
  const rP = Math.round(cPalm.r * 255);
  const gP = Math.round(cPalm.g * 255);
  const bP = Math.round(cPalm.b * 255);
  const palmGlow = pCtx.createRadialGradient(192, 48, 6, 192, 48, 48);
  palmGlow.addColorStop(0, `rgba(${rP}, ${gP}, ${bP}, 0.52)`);
  palmGlow.addColorStop(0.65, `rgba(${rP}, ${gP}, ${bP}, 0.22)`);
  palmGlow.addColorStop(1, `rgba(${rP}, ${gP}, ${bP}, 0.03)`);
  pCtx.fillStyle = palmGlow;
  pCtx.fillRect(128, 6, 124, 90);

  pCtx.strokeStyle = 'rgba(78, 36, 20, 0.22)';
  pCtx.lineCap = 'round';
  pCtx.lineWidth = 1.5;
  pCtx.beginPath();
  pCtx.moveTo(162, 72);
  pCtx.quadraticCurveTo(176, 48, 170, 22);
  pCtx.stroke();
  pCtx.lineWidth = 1.3;
  pCtx.beginPath();
  pCtx.moveTo(156, 54);
  pCtx.quadraticCurveTo(192, 46, 226, 38);
  pCtx.stroke();
  pCtx.beginPath();
  pCtx.moveTo(228, 22);
  pCtx.quadraticCurveTo(194, 30, 168, 20);
  pCtx.stroke();
  pCtx.lineWidth = 0.9;
  pCtx.strokeStyle = 'rgba(78, 36, 20, 0.14)';
  pCtx.beginPath();
  pCtx.moveTo(186, 62);
  pCtx.lineTo(196, 28);
  pCtx.stroke();
}

function createRigTextures(maxAnisotropy: number): SkinTextureSet {
  if (typeof document === 'undefined') {
    return {
      skinMap: null,
      palmMap: null,
      skinCanvas: null,
      palmCanvas: null,
      armBump: null,
      fingerBump: null,
      sleeveMap: null,
      sleeveBump: null,
      metalMap: null,
      dispose: () => {},
    };
  }

  const disposables: THREE.Texture[] = [];
  const defaultSkin = resolveSkinColors(createDefaultPlayerAppearance());

  const skinCanvas = document.createElement('canvas');
  skinCanvas.width = 256;
  skinCanvas.height = 256;

  const palmCanvas = document.createElement('canvas');
  palmCanvas.width = 256;
  palmCanvas.height = 256;

  paintRigSkinCanvases(skinCanvas, palmCanvas, defaultSkin.skinHex, defaultSkin.palmHex);

  const skinMap = new THREE.CanvasTexture(skinCanvas);
  skinMap.colorSpace = THREE.SRGBColorSpace;
  skinMap.anisotropy = maxAnisotropy;
  disposables.push(skinMap);

  const palmMap = new THREE.CanvasTexture(palmCanvas);
  palmMap.colorSpace = THREE.SRGBColorSpace;
  palmMap.anisotropy = maxAnisotropy;
  disposables.push(palmMap);

  // 3a. Smooth Forearm/Palm Skin Micro-Texture Bump
  const armBumpCanvas = document.createElement('canvas');
  armBumpCanvas.width = 256;
  armBumpCanvas.height = 256;
  const abCtx = armBumpCanvas.getContext('2d')!;
  abCtx.fillStyle = '#808080';
  abCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const px = (i * 97) % 256;
    const py = (i * 53) % 256;
    abCtx.fillStyle = i % 2 === 0 ? 'rgba(114,114,114,0.18)' : 'rgba(142,142,142,0.14)';
    abCtx.fillRect(px, py, 2, 1);
  }
  const armBump = new THREE.CanvasTexture(armBumpCanvas);
  armBump.anisotropy = maxAnisotropy;
  disposables.push(armBump);

  // 3b. Subtle Finger Joint Crease Bump Map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.drawImage(armBumpCanvas, 0, 0);
  bCtx.strokeStyle = 'rgba(84,84,84,0.38)';
  bCtx.lineWidth = 2.0;
  [74, 146, 205].forEach((gy) => {
    bCtx.beginPath();
    bCtx.moveTo(20, gy);
    bCtx.quadraticCurveTo(128, gy + 4, 236, gy);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(28, gy + 6);
    bCtx.quadraticCurveTo(128, gy + 9, 228, gy + 6);
    bCtx.stroke();
  });
  const fingerBump = new THREE.CanvasTexture(bumpCanvas);
  fingerBump.anisotropy = maxAnisotropy;
  disposables.push(fingerBump);

  // 4. High-Key Neutral Cotton Knit Sleeve Texture (tinted cleanly by sleeveMat.color)
  const sleeveCanvas = document.createElement('canvas');
  sleeveCanvas.width = 256;
  sleeveCanvas.height = 256;
  const slCtx = sleeveCanvas.getContext('2d')!;
  const sleeveGrad = slCtx.createLinearGradient(0, 0, 0, 256);
  sleeveGrad.addColorStop(0, '#dfe4ea');
  sleeveGrad.addColorStop(0.75, '#edf1f5');
  sleeveGrad.addColorStop(1, '#d3d9e1');
  slCtx.fillStyle = sleeveGrad;
  slCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    slCtx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(20,25,35,0.06)';
    slCtx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 3) {
    slCtx.fillStyle = 'rgba(255,255,255,0.08)';
    slCtx.fillRect(x, 0, 1, 256);
  }
  slCtx.fillStyle = 'rgba(20, 24, 32, 0.22)';
  slCtx.fillRect(0, 224, 256, 5);
  slCtx.fillStyle = '#d6dce4';
  slCtx.fillRect(0, 229, 256, 27);
  for (let x = 0; x < 256; x += 6) {
    slCtx.fillStyle = 'rgba(255,255,255,0.18)';
    slCtx.fillRect(x, 229, 2, 27);
  }

  const sleeveMap = new THREE.CanvasTexture(sleeveCanvas);
  sleeveMap.colorSpace = THREE.SRGBColorSpace;
  sleeveMap.anisotropy = maxAnisotropy;
  disposables.push(sleeveMap);

  const sleeveBumpCanvas = document.createElement('canvas');
  sleeveBumpCanvas.width = 256;
  sleeveBumpCanvas.height = 256;
  const sbCtx = sleeveBumpCanvas.getContext('2d')!;
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 20; i++) {
    const y = 20 + i * 10.5;
    const grad = sbCtx.createLinearGradient(0, y - 5, 0, y + 6);
    grad.addColorStop(0, '#555555');
    grad.addColorStop(0.5, '#c2c2c2');
    grad.addColorStop(1, '#525252');
    sbCtx.fillStyle = grad;
    sbCtx.beginPath();
    sbCtx.moveTo(0, y);
    sbCtx.bezierCurveTo(80, y + (i % 2 === 0 ? 7 : -6), 175, y - (i % 2 === 0 ? 5 : -7), 256, y);
    sbCtx.lineTo(256, y + 8);
    sbCtx.lineTo(0, y + 8);
    sbCtx.closePath();
    sbCtx.fill();
  }
  const sleeveBump = new THREE.CanvasTexture(sleeveBumpCanvas);
  sleeveBump.anisotropy = maxAnisotropy;
  disposables.push(sleeveBump);

  // 5. Brushed Aluminum Texture for Carretilha
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 256;
  metalCanvas.height = 256;
  const mCtx = metalCanvas.getContext('2d')!;
  mCtx.fillStyle = '#d8dee6';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const shade = 205 + Math.round(Math.sin(y * 0.7) * 14 + ((y * 37) % 16));
    mCtx.fillStyle = `rgb(${shade},${shade + 4},${shade + 9})`;
    mCtx.fillRect(0, y, 256, 1);
  }
  const metalMap = new THREE.CanvasTexture(metalCanvas);
  metalMap.colorSpace = THREE.SRGBColorSpace;
  metalMap.anisotropy = maxAnisotropy;
  disposables.push(metalMap);

  return {
    skinMap,
    palmMap,
    skinCanvas,
    palmCanvas,
    armBump,
    fingerBump,
    sleeveMap,
    sleeveBump,
    metalMap,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

interface ArmRingSpec {
  z: number;
  y: number;
  x: number;
  rx: number;
  ry: number;
  flattenPalm?: number;
}

/**
 * Builds a single seamless lofted mesh from upper forearm (behind eye plane) -> elbow -> slim forearm -> wrist -> palm.
 * Zero wrist seam, zero floating bicep gap!
 */
export function buildSeamlessArmAndPalmGeometry(side: 'left' | 'right'): THREE.BufferGeometry {
  const s = side === 'right' ? 1 : -1;
  // Local hand/wrist origin = (0, 0, 0) at center of palm base. +Z goes back toward player's elbow/shoulder!
  // Slender anatomical forearm taper + slim wrist + ulnar contour + sculpted palm matching reference screenshot.
  const rings: ArmRingSpec[] = [
    { z: 0.49, y: -0.106, x: s * 0.142, rx: 0.035, ry: 0.033 }, // Rear upper forearm (offscreen behind eye)
    { z: 0.39, y: -0.088, x: s * 0.114, rx: 0.0335, ry: 0.0315 }, // Elbow / upper forearm
    { z: 0.29, y: -0.068, x: s * 0.084, rx: 0.0315, ry: 0.0285 }, // Brachioradialis belly
    { z: 0.20, y: -0.046, x: s * 0.056, rx: 0.0265, ry: 0.0225 }, // Tapered mid-lower forearm
    { z: 0.13, y: -0.025, x: s * 0.031, rx: 0.0225, ry: 0.0180 }, // Lower forearm approaching wrist
    { z: 0.086, y: -0.012, x: s * 0.015, rx: 0.0215, ry: 0.0160 }, // Slim anatomical wrist + ulnar edge
    { z: 0.048, y: -0.003, x: s * 0.004, rx: 0.0242, ry: 0.0148 }, // Wrist-to-palm bridge
    { z: 0.018, y: 0.001, x: 0, rx: 0.0325, ry: 0.0140, flattenPalm: 0.38 }, // Palm heel (thenar/hypothenar)
    { z: -0.018, y: 0.0025, x: 0, rx: 0.0365, ry: 0.0132, flattenPalm: 0.52 }, // Mid palm + dorsal arch
    { z: -0.049, y: 0.001, x: 0, rx: 0.0355, ry: 0.0120, flattenPalm: 0.42 }, // Knuckle bridge
    { z: -0.062, y: -0.001, x: 0, rx: 0.027, ry: 0.0085, flattenPalm: 0.3 }, // Rounded knuckle edge cap
  ];

  const radialSegs = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = r / (rings.length - 1);
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let lx = cosT * ring.rx;
      let ly = sinT * ring.ry;

      // Subtle ulnar styloid bone prominence on lateral wrist (r === 5)
      if (r === 5 && cosT * s > 0.35) {
        lx += s * 0.0016 * (cosT * s - 0.35);
      }

      // Subtle anatomical palm hollowing on ventral face + dorsal metacarpal arch
      if (ring.flattenPalm && sinT < 0) {
        ly *= 1 - ring.flattenPalm * 0.30;
        if (cosT * s < -0.15) {
          ly -= 0.0032 * ring.flattenPalm;
        }
      } else if (ring.flattenPalm && sinT > 0.25) {
        ly += 0.0012 * Math.sin(theta) * ring.flattenPalm;
      }

      positions.push(ring.x + lx, ring.y + ly, ring.z);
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
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Close knuckle front tip cleanly so hand never shows open backface
  const tipCenterIdx = positions.length / 3;
  const last = rings[rings.length - 1];
  positions.push(last.x, last.y - 0.001, last.z - 0.004);
  uvs.push(0.5, 1.0);
  const lastRingStart = (rings.length - 1) * stride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(lastRingStart + j, tipCenterIdx, lastRingStart + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted dark cloth sleeve (manga de moletom dobrada no antebraço) with natural gathers
 * ending mid-forearm so slim human forearm and wrist show cleanly like the reference screenshot.
 */
export function buildClothSleeveGeometry(side: 'left' | 'right'): {
  sleeveGeo: THREE.BufferGeometry;
  cuffGeo: THREE.BufferGeometry;
} {
  const s = side === 'right' ? 1 : -1;
  // Rolled mid-forearm sleeve from behind eye (z = 0.50) to lower-mid forearm (z = 0.145)
  const rings = [
    { z: 0.50, y: -0.109, x: s * 0.145, rx: 0.046, ry: 0.044, fold: 0.0028 },
    { z: 0.41, y: -0.094, x: s * 0.120, rx: 0.0445, ry: 0.0425, fold: 0.0046 },
    { z: 0.33, y: -0.078, x: s * 0.096, rx: 0.042, ry: 0.040, fold: 0.0056 },
    { z: 0.26, y: -0.062, x: s * 0.075, rx: 0.0395, ry: 0.0365, fold: 0.0050 },
    { z: 0.195, y: -0.046, x: s * 0.054, rx: 0.0355, ry: 0.0325, fold: 0.0044 },
    { z: 0.145, y: -0.032, x: s * 0.037, rx: 0.0315, ry: 0.0285, fold: 0.0028 },
  ];

  const radialSegs = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = r / (rings.length - 1);
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const ripple =
        Math.sin(theta * 5 + r * 1.65) * ring.fold +
        Math.cos(theta * 3 - r * 2.1) * ring.fold * 0.65;
      const drapeY = Math.sin(theta) < 0 ? Math.abs(Math.sin(theta)) * 0.0038 : 0;

      const lx = Math.cos(theta) * (ring.rx + ripple);
      const ly = Math.sin(theta) * (ring.ry + ripple) - drapeY;
      positions.push(ring.x + lx, ring.y + ly, ring.z);
      uvs.push(u, v * 0.88);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = r * stride + j;
      const b = a + 1;
      const c = (r + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const sleeveGeo = new THREE.BufferGeometry();
  sleeveGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  sleeveGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  sleeveGeo.setIndex(indices);
  sleeveGeo.computeVertexNormals();

  // Rolled folded cuff band hugging mid-forearm cleanly without exposing an open tube
  const cuffRings = [
    { z: 0.155, y: -0.035, x: s * 0.040, rx: 0.0325, ry: 0.0295 },
    { z: 0.140, y: -0.030, x: s * 0.035, rx: 0.0332, ry: 0.0302 },
    { z: 0.126, y: -0.025, x: s * 0.030, rx: 0.0302, ry: 0.0272 },
    { z: 0.121, y: -0.023, x: s * 0.028, rx: 0.0235, ry: 0.0195 }, // Tucked inner edge meeting forearm skin cleanly
  ];
  const cuffPos: number[] = [];
  const cuffUv: number[] = [];
  const cuffIdx: number[] = [];

  for (let r = 0; r < cuffRings.length; r++) {
    const ring = cuffRings[r];
    const v = 0.86 + (r / (cuffRings.length - 1)) * 0.14;
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const gather = Math.sin(theta * 7 + r * 1.1) * 0.0012;
      cuffPos.push(
        ring.x + Math.cos(theta) * (ring.rx + gather),
        ring.y + Math.sin(theta) * (ring.ry + gather),
        ring.z,
      );
      cuffUv.push(u, v);
    }
  }
  for (let r = 0; r < cuffRings.length - 1; r++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = r * stride + j;
      const b = a + 1;
      const c = (r + 1) * stride + j;
      const d = c + 1;
      cuffIdx.push(a, c, b);
      cuffIdx.push(b, c, d);
    }
  }

  const cuffGeo = new THREE.BufferGeometry();
  cuffGeo.setAttribute('position', new THREE.Float32BufferAttribute(cuffPos, 3));
  cuffGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cuffUv, 2));
  cuffGeo.setIndex(cuffIdx);
  cuffGeo.computeVertexNormals();

  return { sleeveGeo, cuffGeo };
}

function buildSleeveSegmentGeometry(
  side: 'left' | 'right',
  rings: ReadonlyArray<{ z: number; y: number; x: number; rx: number; ry: number; fold: number }>,
  vStart: number,
  vEnd: number,
): THREE.BufferGeometry {
  const radialSegs = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = radialSegs + 1;

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const t = rings.length > 1 ? r / (rings.length - 1) : 0;
    const v = vStart + t * (vEnd - vStart);
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const ripple =
        Math.sin(theta * 5 + r * 1.55) * ring.fold +
        Math.cos(theta * 3 - r * 1.9) * ring.fold * 0.55;
      const drapeY = Math.sin(theta) < 0 ? Math.abs(Math.sin(theta)) * 0.0028 : 0;
      const sx = side === 'right' ? 1 : -1;
      positions.push(
        sx * ring.x + Math.cos(theta) * (ring.rx + ripple),
        ring.y + Math.sin(theta) * (ring.ry + ripple) - drapeY,
        ring.z,
      );
      uvs.push(u, v);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let j = 0; j < radialSegs; j++) {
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

/**
 * Short-sleeve camiseta hem higher up the arm (leaves elbow, forearm & wrist bare),
 * plus full long-sleeve + snug wrist cuff ending behind the palm (z = 0.088).
 */
function buildWardrobeSleeveGeometries(side: 'left' | 'right'): {
  shortSleeveGeo: THREE.BufferGeometry;
  longSleeveGeo: THREE.BufferGeometry;
  longCuffGeo: THREE.BufferGeometry;
} {
  const shortSleeveGeo = buildSleeveSegmentGeometry(
    side,
    [
      { z: 0.50, y: -0.109, x: 0.145, rx: 0.045, ry: 0.043, fold: 0.0024 },
      { z: 0.42, y: -0.095, x: 0.123, rx: 0.043, ry: 0.041, fold: 0.0032 },
      { z: 0.355, y: -0.082, x: 0.105, rx: 0.040, ry: 0.038, fold: 0.0022 },
      { z: 0.342, y: -0.079, x: 0.101, rx: 0.036, ry: 0.034, fold: 0.0008 },
    ],
    0,
    0.96,
  );

  const longSleeveGeo = buildSleeveSegmentGeometry(
    side,
    [
      { z: 0.50, y: -0.109, x: 0.145, rx: 0.046, ry: 0.044, fold: 0.0026 },
      { z: 0.40, y: -0.091, x: 0.117, rx: 0.0435, ry: 0.0415, fold: 0.0042 },
      { z: 0.30, y: -0.071, x: 0.088, rx: 0.0405, ry: 0.0375, fold: 0.0048 },
      { z: 0.21, y: -0.050, x: 0.060, rx: 0.0355, ry: 0.0315, fold: 0.0038 },
      { z: 0.135, y: -0.028, x: 0.033, rx: 0.0295, ry: 0.0245, fold: 0.0024 },
      { z: 0.104, y: -0.017, x: 0.021, rx: 0.0265, ry: 0.0210, fold: 0.0014 },
    ],
    0,
    0.88,
  );

  const longCuffGeo = buildSleeveSegmentGeometry(
    side,
    [
      { z: 0.110, y: -0.019, x: 0.023, rx: 0.0272, ry: 0.0218, fold: 0.0009 },
      { z: 0.096, y: -0.015, x: 0.0185, rx: 0.0262, ry: 0.0205, fold: 0.0008 },
      { z: 0.088, y: -0.0125, x: 0.016, rx: 0.0222, ry: 0.0168, fold: 0.0003 },
    ],
    0.88,
    1.0,
  );

  return { shortSleeveGeo, longSleeveGeo, longCuffGeo };
}

interface FingerRig {
  root: THREE.Group;
  proximal: THREE.Group;
  middle: THREE.Group;
  distal: THREE.Group;
}

/**
 * Builds an organic lofted human phalanx segment along -Z with smooth knuckle joints
 * that bend cleanly without pinched black shadow creases.
 */
function buildSculptedPhalanxGeometry(
  len: number,
  rBase: number,
  rTip: number,
  isDistal: boolean,
): THREE.BufferGeometry {
  const rings = isDistal
    ? [
        { z: rBase * 0.26, rx: rBase * 0.88, ry: rBase * 0.84, yOff: 0 },
        { z: 0.0, rx: rBase * 1.02, ry: rBase * 0.94, yOff: 0 },
        { z: -len * 0.35, rx: (rBase * 0.65 + rTip * 0.35), ry: (rBase * 0.6 + rTip * 0.35) * 0.88, yOff: -0.0002 },
        { z: -len * 0.78, rx: rTip * 1.02, ry: rTip * 0.86, yOff: -0.0002 },
        { z: -len * 0.96, rx: rTip * 0.78, ry: rTip * 0.66, yOff: 0 },
        { z: -len * 1.04, rx: rTip * 0.38, ry: rTip * 0.32, yOff: 0 },
      ]
    : [
        { z: rBase * 0.28, rx: rBase * 0.88, ry: rBase * 0.84, yOff: 0 },
        { z: 0.0, rx: rBase * 1.03, ry: rBase * 0.96, yOff: 0.0003 },
        { z: -len * 0.48, rx: (rBase + rTip) * 0.49, ry: (rBase + rTip) * 0.45, yOff: -0.0002 },
        { z: -len, rx: rTip * 1.02, ry: rTip * 0.95, yOff: 0.0002 },
        { z: -len - rTip * 0.28, rx: rTip * 0.88, ry: rTip * 0.84, yOff: 0 },
      ];

  const radialSegs = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = r / (rings.length - 1);
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      // Soft palmar pad bulge underneath
      const pad = sinT < 0 ? 1.06 : 1.0;
      positions.push(cosT * ring.rx, ring.yOff + sinT * ring.ry * pad, ring.z);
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
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Cap both ends cleanly
  const backIdx = positions.length / 3;
  positions.push(0, 0, rings[0].z + 0.0015);
  uvs.push(0.5, 0);
  for (let j = 0; j < radialSegs; j++) {
    indices.push(backIdx, j, j + 1);
  }

  const frontIdx = positions.length / 3;
  const last = rings[rings.length - 1];
  positions.push(0, last.yOff, last.z - 0.0015);
  uvs.push(0.5, 1);
  const lastStart = (rings.length - 1) * stride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(lastStart + j, frontIdx, lastStart + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildArticulatedFinger(
  lengths: [number, number, number],
  radii: [number, number, number, number],
  skinMat: THREE.MeshStandardMaterial,
  nailMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): FingerRig {
  const root = new THREE.Group();
  const proximal = new THREE.Group();
  const middle = new THREE.Group();
  const distal = new THREE.Group();

  const mkSegment = (len: number, rBase: number, rTip: number, addNail = false) => {
    const segGroup = new THREE.Group();
    const geo = buildSculptedPhalanxGeometry(len, rBase, rTip, addNail);
    const mesh = new THREE.Mesh(geo, skinMat);
    segGroup.add(mesh);
    disposables.push(geo);

    if (addNail) {
      // Flush anatomically curved nail plate conforming to dorsal fingertip contour
      const nailGeo = new THREE.CylinderGeometry(
        rTip * 0.78,
        rTip * 0.84,
        len * 0.44,
        10,
        1,
        true,
        -Math.PI * 0.34,
        Math.PI * 0.68,
      );
      nailGeo.rotateX(-Math.PI / 2);
      nailGeo.scale(1.0, 0.42, 1.0);
      const nailMesh = new THREE.Mesh(nailGeo, nailMat);
      nailMesh.position.set(0, rTip * 0.56, -len * 0.68);
      segGroup.add(nailMesh);
      disposables.push(nailGeo);
    }
    return segGroup;
  };

  const pMesh = mkSegment(lengths[0], radii[0], radii[1], false);
  proximal.add(pMesh);

  middle.position.z = -lengths[0];
  const mMesh = mkSegment(lengths[1], radii[1], radii[2], false);
  middle.add(mMesh);

  distal.position.z = -lengths[1];
  const dMesh = mkSegment(lengths[2], radii[2], radii[3], true);
  distal.add(dMesh);

  middle.add(distal);
  proximal.add(middle);
  root.add(proximal);

  return { root, proximal, middle, distal };
}

export interface AluminumCarretilhaInstance {
  group: THREE.Group;
  spoolGroup: THREE.Group;
  lineRollGroup: THREE.Group;
  cupLipAnchor: THREE.Object3D;
  spoolExitAnchor: THREE.Object3D;
  crankHoleAnchor: THREE.Object3D;
  manoplaLocalCenter: THREE.Vector3;
  setWoundFillRatio: (fillRatio: number) => void;
  setLineColor?: (hex: number) => void;
  setWoundSegments?: (layers: ReadonlyArray<SpoolWoundLayerVisual>) => void;
  dispose: () => void;
}

const STARTER_RED_CARRETILHA_VARIANT: BotCarretilhaVariant = {
  id: 'carretilha-vermelha',
  label: 'Carretilha Vermelha 5 Furos',
  tier: 'simple',
  cutStyle: 'classic_5_hole',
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
};

/**
 * Builds the classic Brazilian Red 5-Hole Carretilha using the two-flange wooden
 * spool structure (red 5-hole front face only, wood back/sides/central drum/rear flange
 * & wooden left-hand grip peg, with visible wound line coiled on the central cylinder).
 */
export function buildAluminumCarretilha(
  _metalMap: THREE.Texture | null,
  disposables: Array<{ dispose: () => void }>,
): AluminumCarretilhaInstance {
  const inst = buildCustomCarretilha(STARTER_RED_CARRETILHA_VARIANT, disposables, 1.0);
  inst.group.name = 'carretilha_vermelha';
  return inst;
}

export interface FirstPersonHandlebarInstance {
  group: THREE.Group;
  steerPivot: THREE.Group;
  leftGripAnchor: THREE.Object3D;
  rightGripAnchor: THREE.Object3D;
  leftBrakeLever: THREE.Group;
  rightBrakeLever: THREE.Group;
  stemMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  gripMat: THREE.MeshStandardMaterial;
}

function buildFirstPersonHandlebar(
  disposables: Array<{ dispose: () => void }>,
): FirstPersonHandlebarInstance {
  const group = new THREE.Group();
  group.name = 'first_person_handlebar';
  const steerPivot = new THREE.Group();
  steerPivot.rotation.order = 'YXZ';
  group.add(steerPivot);

  const stemMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.34, metalness: 0.65 });
  const barMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.42, metalness: 0.55 });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.88, metalness: 0.05 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#2563EB', roughness: 0.45, metalness: 0.25 });
  const leverMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.35, metalness: 0.7 });
  disposables.push(stemMat, barMat, gripMat, accentMat, leverMat);

  // Top of steering column & headset cap (subtle 1st-person anchor — NO whole bike hull)
  const steererGeo = new THREE.CylinderGeometry(0.017, 0.019, 0.09, 12);
  const steerer = new THREE.Mesh(steererGeo, accentMat);
  steerer.position.set(0, -0.05, 0.02);
  steerer.rotation.x = 0.24;
  steerPivot.add(steerer);

  const topCapGeo = new THREE.CylinderGeometry(0.019, 0.019, 0.012, 12);
  const topCap = new THREE.Mesh(topCapGeo, stemMat);
  topCap.position.set(0, -0.005, 0.032);
  topCap.rotation.x = 0.24;
  steerPivot.add(topCap);

  // Forward stem ("mesa") reaching to handlebar clamp
  const stemGeo = new THREE.CylinderGeometry(0.015, 0.017, 0.085, 10);
  stemGeo.rotateX(Math.PI / 2 - 0.16);
  const stem = new THREE.Mesh(stemGeo, stemMat);
  stem.position.set(0, 0.006, 0.002);
  steerPivot.add(stem);

  // Center clamp
  const clampGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.046, 12);
  clampGeo.rotateZ(Math.PI / 2);
  const clampMesh = new THREE.Mesh(clampGeo, stemMat);
  clampMesh.position.set(0, 0.015, -0.025);
  steerPivot.add(clampMesh);

  // Center handlebar tube + bend weld joints (zero seam/gap)
  const centerHalfW = 0.115;
  const centerBarGeo = new THREE.CylinderGeometry(0.0125, 0.0125, centerHalfW * 2, 12);
  centerBarGeo.rotateZ(Math.PI / 2);
  const centerBar = new THREE.Mesh(centerBarGeo, barMat);
  centerBar.position.set(0, 0.015, -0.025);
  steerPivot.add(centerBar);

  const jointGeo = new THREE.SphereGeometry(0.0128, 10, 8);
  for (const sx of [-centerHalfW, centerHalfW]) {
    const joint = new THREE.Mesh(jointGeo, barMat);
    joint.position.set(sx, 0.015, -0.025);
    steerPivot.add(joint);
  }

  // Colored BMX/MTB crossbar pad detail
  const padGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.135, 10);
  padGeo.rotateZ(Math.PI / 2);
  const padMesh = new THREE.Mesh(padGeo, accentMat);
  padMesh.position.set(0, 0.015, -0.025);
  steerPivot.add(padMesh);

  // Coaxial Left & Right swept wing + grip groups anchored directly at bend joints
  const wingLen = 0.195;
  const wingGeo = new THREE.CylinderGeometry(0.0122, 0.0125, wingLen, 10);
  wingGeo.rotateZ(Math.PI / 2);
  const gripGeo = new THREE.CylinderGeometry(0.0172, 0.0172, 0.122, 14);
  gripGeo.rotateZ(Math.PI / 2);
  const endCapGeo = new THREE.SphereGeometry(0.0175, 10, 8);
  const flangeGeo = new THREE.CylinderGeometry(0.0225, 0.0225, 0.008, 12);
  flangeGeo.rotateZ(Math.PI / 2);
  const perchGeo = new THREE.BoxGeometry(0.024, 0.020, 0.032);
  const leverGeo = new THREE.BoxGeometry(0.088, 0.009, 0.013);

  const buildWingSide = (side: -1 | 1) => {
    const wingGroup = new THREE.Group();
    wingGroup.position.set(side * centerHalfW, 0.015, -0.025);
    // Subtle backsweep & slight ergonomic rise
    wingGroup.rotation.set(0, side * 0.21, side * 0.09, 'YXZ');
    steerPivot.add(wingGroup);

    const wingTube = new THREE.Mesh(wingGeo, barMat);
    wingTube.position.set(side * (wingLen * 0.5), 0, 0);
    wingGroup.add(wingTube);

    const flange = new THREE.Mesh(flangeGeo, gripMat);
    flange.position.set(side * 0.072, 0, 0);
    wingGroup.add(flange);

    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.set(side * 0.136, 0, 0);
    wingGroup.add(grip);

    const endCap = new THREE.Mesh(endCapGeo, gripMat);
    endCap.scale.set(0.65, 1, 1);
    endCap.position.set(side * 0.197, 0, 0);
    wingGroup.add(endCap);

    // Brake lever clamp collar & pivot group in front of grip
    const perch = new THREE.Mesh(perchGeo, barMat);
    perch.position.set(side * 0.056, -0.002, -0.010);
    wingGroup.add(perch);

    const leverPivot = new THREE.Group();
    leverPivot.position.set(side * 0.064, -0.003, -0.024);
    leverPivot.rotation.y = side * 0.24;
    const leverMesh = new THREE.Mesh(leverGeo, leverMat);
    leverMesh.position.set(side * 0.042, 0, 0);
    leverPivot.add(leverMesh);
    wingGroup.add(leverPivot);

    const gripAnchor = new THREE.Object3D();
    gripAnchor.position.set(side * 0.132, 0, 0);
    wingGroup.add(gripAnchor);

    return { leverPivot, gripAnchor };
  };

  const leftSide = buildWingSide(-1);
  const rightSide = buildWingSide(1);
  const leftBrakeLever = leftSide.leverPivot;
  const rightBrakeLever = rightSide.leverPivot;
  const leftGripAnchor = leftSide.gripAnchor;
  const rightGripAnchor = rightSide.gripAnchor;

  disposables.push(
    steererGeo,
    topCapGeo,
    stemGeo,
    clampGeo,
    centerBarGeo,
    jointGeo,
    padGeo,
    wingGeo,
    gripGeo,
    endCapGeo,
    flangeGeo,
    perchGeo,
    leverGeo,
  );

  return {
    group,
    steerPivot,
    leftGripAnchor,
    rightGripAnchor,
    leftBrakeLever,
    rightBrakeLever,
    stemMat,
    accentMat,
    gripMat,
  };
}

interface FirstPersonBambooInstance {
  group: THREE.Group;
  poleSlidePivot: THREE.Group;
  modelsById: Record<BambooId, THREE.Group>;
  leftHandAnchor: THREE.Object3D;
  rightHandAnchor: THREE.Object3D;
}

function buildFirstPersonBamboo(
  disposables: Array<{ dispose: () => void }>,
): FirstPersonBambooInstance {
  const group = new THREE.Group();
  group.name = 'first_person_bamboo';

  const poleSlidePivot = new THREE.Group();
  group.add(poleSlidePivot);

  const ids: BambooId[] = ['bambu-pequeno', 'bambu-medio', 'bambu-grande'];
  const modelsById = {} as Record<BambooId, THREE.Group>;

  for (const id of ids) {
    // Negative droop in local +Z flips to downward (-Y) gravity sag after -90deg X rotation!
    const droop = id === 'bambu-pequeno' ? -0.05 : id === 'bambu-medio' ? -0.18 : -0.46;
    const built = buildBambooPoleModel(id, disposables, { scale: 1.0, droopMeters: droop });
    // Rotate +Y shaft to extend forward along -Z from grip butt at (0,0,0)
    built.group.rotation.set(-Math.PI / 2, 0, 0);
    // Shift butt slightly back behind right hand so hands naturally grip lower handle zone
    built.group.position.set(0, 0, 0.18);
    built.group.visible = false;
    poleSlidePivot.add(built.group);
    modelsById[id] = built.group;
  }

  const rightHandAnchor = new THREE.Object3D();
  rightHandAnchor.position.set(0, 0, -0.04);
  group.add(rightHandAnchor);

  const leftHandAnchor = new THREE.Object3D();
  leftHandAnchor.position.set(0, 0, -0.32);
  group.add(leftHandAnchor);

  return { group, poleSlidePivot, modelsById, leftHandAnchor, rightHandAnchor };
}

interface FirstPersonCarCockpitInstance {
  group: THREE.Group;
  wheelPivot: THREE.Group;
  leftGripAnchor: THREE.Object3D;
  rightGripAnchor: THREE.Object3D;
}

function buildFirstPersonCarCockpit(
  disposables: Array<{ dispose: () => void }>,
): FirstPersonCarCockpitInstance {
  const group = new THREE.Group();
  group.name = 'first_person_car_cockpit';

  const dashMat = new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35, metalness: 0.3 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55, metalness: 0.12 });
  const spokeMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.4, metalness: 0.6 });
  const glassFrameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 });
  disposables.push(dashMat, trimMat, wheelMat, spokeMat, glassFrameMat);

  // Dashboard hood & cluster eyebrow
  const dashGeo = new THREE.BoxGeometry(1.18, 0.18, 0.34);
  const dash = new THREE.Mesh(dashGeo, dashMat);
  dash.position.set(-0.08, -0.35, -0.46);
  group.add(dash);

  // Exterior yellow sporty hood crest visible forward through windshield
  const hoodGeo = new THREE.BoxGeometry(1.15, 0.08, 0.85);
  const hood = new THREE.Mesh(hoodGeo, trimMat);
  hood.position.set(-0.1, -0.34, -1.06);
  hood.rotation.x = 0.05;
  group.add(hood);

  // Left & Right A-Pillars framing peripheral road view
  const pillarGeo = new THREE.BoxGeometry(0.055, 0.68, 0.06);
  const leftPillar = new THREE.Mesh(pillarGeo, glassFrameMat);
  leftPillar.position.set(-0.52, -0.02, -0.46);
  leftPillar.rotation.set(-0.34, 0, -0.14);
  const rightPillar = new THREE.Mesh(pillarGeo, glassFrameMat);
  rightPillar.position.set(0.56, -0.02, -0.46);
  rightPillar.rotation.set(-0.34, 0, 0.12);
  group.add(leftPillar, rightPillar);

  // Steering column & angled steering wheel
  const colGeo = new THREE.CylinderGeometry(0.042, 0.05, 0.16, 12);
  colGeo.rotateX(Math.PI / 2 - 0.35);
  const col = new THREE.Mesh(colGeo, dashMat);
  col.position.set(0, -0.22, -0.36);
  group.add(col);

  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, -0.19, -0.30);
  wheelPivot.rotation.set(-0.35, 0, 0, 'YXZ');
  group.add(wheelPivot);

  const rimGeo = new THREE.TorusGeometry(0.145, 0.017, 10, 28);
  const rim = new THREE.Mesh(rimGeo, wheelMat);
  wheelPivot.add(rim);

  const hubGeo = new THREE.CylinderGeometry(0.042, 0.045, 0.024, 16);
  hubGeo.rotateX(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, wheelMat);
  wheelPivot.add(hub);

  const crestGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.028, 12);
  crestGeo.rotateX(Math.PI / 2);
  const crest = new THREE.Mesh(crestGeo, trimMat);
  wheelPivot.add(crest);

  const horizSpokeGeo = new THREE.BoxGeometry(0.26, 0.022, 0.014);
  const horizSpoke = new THREE.Mesh(horizSpokeGeo, spokeMat);
  wheelPivot.add(horizSpoke);

  const vertSpokeGeo = new THREE.BoxGeometry(0.024, 0.13, 0.014);
  const vertSpoke = new THREE.Mesh(vertSpokeGeo, spokeMat);
  vertSpoke.position.y = -0.075;
  wheelPivot.add(vertSpoke);

  const leftGripAnchor = new THREE.Object3D();
  leftGripAnchor.position.set(-0.142, 0.02, 0.008);
  wheelPivot.add(leftGripAnchor);

  const rightGripAnchor = new THREE.Object3D();
  rightGripAnchor.position.set(0.142, 0.02, 0.008);
  wheelPivot.add(rightGripAnchor);

  disposables.push(
    dashGeo,
    hoodGeo,
    pillarGeo,
    colGeo,
    rimGeo,
    hubGeo,
    crestGeo,
    horizSpokeGeo,
    vertSpokeGeo,
  );

  return { group, wheelPivot, leftGripAnchor, rightGripAnchor };
}

export interface FirstPersonRigSnapshot {
  spoolWorld: { x: number; y: number; z: number };
  cupLipWorld: { x: number; y: number; z: number };
  rightHandLineWorld: { x: number; y: number; z: number };
  leftHandLineWorld: { x: number; y: number; z: number };
  leftManoplaWorld: { x: number; y: number; z: number };
  crankHoleWorld: { x: number; y: number; z: number };
  rightIndexTipWorld: { x: number; y: number; z: number };
  rightPalmRollDeg: number;
  cuppedAmount: number;
  reelInBlend: number;
  lineReleasedToSpool: number;
  zoomDropY: number;
  spoolAngle: number;
  bareHandMode: boolean;
  holdTubinho: boolean;
  hasManivela: boolean;
  isRidingBike: boolean;
  holdingMarimba?: boolean;
  marimbaExitWorld?: { x: number; y: number; z: number };
  visible: boolean;
}

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _tmpV4 = new THREE.Vector3();
const _tmpV5 = new THREE.Vector3();
const _tmpHoleWorld = new THREE.Vector3();
const _tmpTipWorld = new THREE.Vector3();
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();

/**
 * First-person realistic arms, cloth sleeves, hands, carretilha rig, and 1st-person bicycle handlebar.
 */
export class FirstPersonRig {
  public readonly rootGroup = new THREE.Group();
  public readonly state: FirstPersonRigState = createInitialRigState();

  private readonly torsoPivot = new THREE.Group();
  private readonly rightArmGroup = new THREE.Group();
  private readonly leftArmGroup = new THREE.Group();

  private readonly rightPalmGroup = new THREE.Group();
  private readonly rightThumb: FingerRig;
  private readonly rightIndex: FingerRig;
  private readonly rightMiddle: FingerRig;
  private readonly rightRing: FingerRig;
  private readonly rightPinky: FingerRig;
  private readonly rightIndexTipMarker = new THREE.Object3D();
  private readonly rightBambooGripMarker = new THREE.Object3D();
  private readonly rightLineAnchor = new THREE.Object3D();

  private readonly leftPalmGroup = new THREE.Group();
  private readonly leftThumb: FingerRig;
  private readonly leftFingers: FingerRig[] = [];
  private readonly leftBambooGripMarker = new THREE.Object3D();
  private readonly leftLineAnchor = new THREE.Object3D();
  public carretilha: AluminumCarretilhaInstance;
  public manivela: CustomManivelaInstance | null = null;
  public readonly tubinho: TubinhoSpoolInstance;
  public readonly bikeHandlebar: FirstPersonHandlebarInstance;
  private readonly bambooRig: FirstPersonBambooInstance;
  private readonly carCockpit: FirstPersonCarCockpitInstance;

  private readonly textures: SkinTextureSet;
  private readonly armPalmSkinMat: THREE.MeshStandardMaterial;
  private readonly leftArmSkinMat: THREE.MeshStandardMaterial;
  private readonly armSkinMat: THREE.MeshStandardMaterial;
  private readonly nailMat: THREE.MeshStandardMaterial;
  private readonly sleeveMat: THREE.MeshStandardMaterial;
  private readonly shortSleeveMeshes: THREE.Mesh[] = [];
  private readonly longSleeveMeshes: THREE.Mesh[] = [];
  private currentAppearance: PlayerAppearanceConfig = createDefaultPlayerAppearance();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private carretilhaDisposables: Array<{ dispose: () => void }> = [];
  private manivelaDisposables: Array<{ dispose: () => void }> = [];
  private currentCarretilhaId: string | null = 'carretilha-vermelha';
  private currentManivelaId: string | null = null;
  private currentCarretilhaWheelScale = 1.0;
  private currentCarretilhaBarrelScale = 1.0;
  private readonly manivelaScale = 0.82;
  private currentLineColorHex = 0xffffff;
  private currentLineThicknessMm = 0.34;
  private currentLineTier: LineTierId = 'simples';
  private holdTubinhoMode = false;
  private currentWoundLayers: SpoolWoundLayerVisual[] = [];
  private readonly heldKiteMount = new THREE.Group();
  private heldKiteInstance: { sig: string; kite: BrazilianKiteInstance } | null = null;
  private activeHeldKiteMode: 'none' | 'launch' | 'collect' | 'pickup' = 'none';
  private marimbaModel: MarimbaModelInstance | null = null;
  private marimbaDisposables: Array<{ dispose: () => void }> = [];
  private currentMarimbaSig = '';

  private lastSnapshot: FirstPersonRigSnapshot = {
    spoolWorld: { x: 0, y: 1.3, z: 0 },
    cupLipWorld: { x: 0, y: 1.35, z: 0 },
    rightHandLineWorld: { x: 0.18, y: 1.32, z: -0.34 },
    leftHandLineWorld: { x: -0.08, y: 1.28, z: -0.31 },
    leftManoplaWorld: { x: -0.18, y: 1.25, z: -0.34 },
    crankHoleWorld: { x: -0.14, y: 1.28, z: -0.34 },
    rightIndexTipWorld: { x: 0.14, y: 1.34, z: -0.38 },
    rightPalmRollDeg: -6,
    cuppedAmount: 0,
    reelInBlend: 0,
    lineReleasedToSpool: 0,
    zoomDropY: 0,
    spoolAngle: 0,
    bareHandMode: false,
    holdTubinho: false,
    hasManivela: false,
    isRidingBike: false,
    visible: false,
  };

  constructor(maxAnisotropy = 4) {
    this.rootGroup.name = 'first_person_rig';
    this.rootGroup.rotation.order = 'YXZ';
    this.torsoPivot.rotation.order = 'YXZ';
    this.rootGroup.add(this.torsoPivot);

    this.textures = createRigTextures(maxAnisotropy);

    // Unified matte-natural skin material across seamless arm-wrist-palm + fingers
    const armPalmSkinMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.palmMap,
      bumpMap: this.textures.armBump,
      bumpScale: 0.0014,
      roughness: 0.72,
      metalness: 0.0,
    });
    const leftArmSkinMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.skinMap,
      bumpMap: this.textures.armBump,
      bumpScale: 0.0014,
      roughness: 0.72,
      metalness: 0.0,
    });
    const armSkinMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.skinMap,
      bumpMap: this.textures.fingerBump,
      bumpScale: 0.0012,
      roughness: 0.72,
      metalness: 0.0,
    });
    const nailMat = new THREE.MeshStandardMaterial({
      color: 0xc29380,
      roughness: 0.50,
      metalness: 0.0,
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: naturalizeFabricColor(this.currentAppearance.topColorHex, 0.84),
      map: this.textures.sleeveMap,
      bumpMap: this.textures.sleeveBump,
      bumpScale: 0.0062,
      roughness: 0.90,
      metalness: 0.01,
    });
    this.armPalmSkinMat = armPalmSkinMat;
    this.leftArmSkinMat = leftArmSkinMat;
    this.armSkinMat = armSkinMat;
    this.nailMat = nailMat;
    this.sleeveMat = sleeveMat;
    this.disposables.push(armPalmSkinMat, leftArmSkinMat, armSkinMat, nailMat, sleeveMat);

    // === RIGHT ARM & HAND (Mão da Linha - natural upright pinch framing from bottom-right) ===
    this.rightArmGroup.position.set(0.145, -0.150, -0.425);
    this.rightArmGroup.rotation.order = 'YXZ';
    this.torsoPivot.add(this.rightArmGroup);

    this.rightPalmGroup.rotation.order = 'YXZ';
    this.rightArmGroup.add(this.rightPalmGroup);

    const rightArmGeo = buildSeamlessArmAndPalmGeometry('right');
    const rightArmMesh = new THREE.Mesh(rightArmGeo, armPalmSkinMat);
    rightArmMesh.name = 'right_seamless_arm_palm';
    this.rightPalmGroup.add(rightArmMesh);
    this.disposables.push(rightArmGeo);

    // Cloth sleeves per top style (camiseta short sleeve vs manga longa + wrist cuff vs regata none)
    const rightWardrobeSleeves = buildWardrobeSleeveGeometries('right');
    const rightShortMesh = new THREE.Mesh(rightWardrobeSleeves.shortSleeveGeo, sleeveMat);
    const rightLongMesh = new THREE.Mesh(rightWardrobeSleeves.longSleeveGeo, sleeveMat);
    const rightLongCuffMesh = new THREE.Mesh(rightWardrobeSleeves.longCuffGeo, sleeveMat);
    this.rightPalmGroup.add(rightShortMesh, rightLongMesh, rightLongCuffMesh);
    this.shortSleeveMeshes.push(rightShortMesh);
    this.longSleeveMeshes.push(rightLongMesh, rightLongCuffMesh);
    this.disposables.push(
      rightWardrobeSleeves.shortSleeveGeo,
      rightWardrobeSleeves.longSleeveGeo,
      rightWardrobeSleeves.longCuffGeo,
    );

    // Articulated right fingers
    this.rightIndex = buildArticulatedFinger(
      [0.034, 0.022, 0.017],
      [0.0085, 0.0074, 0.0064, 0.0052],
      armSkinMat,
      nailMat,
      this.disposables,
    );
    this.rightIndex.root.position.set(-0.023, 0.001, -0.056);
    this.rightIndexTipMarker.position.set(0, 0, -0.014);
    this.rightIndex.distal.add(this.rightIndexTipMarker);
    this.rightPalmGroup.add(this.rightIndex.root);

    this.rightMiddle = buildArticulatedFinger(
      [0.037, 0.024, 0.018],
      [0.0086, 0.0075, 0.0065, 0.0053],
      armSkinMat,
      nailMat,
      this.disposables,
    );
    this.rightMiddle.root.position.set(-0.007, 0.002, -0.059);
    this.rightPalmGroup.add(this.rightMiddle.root);

    this.rightRing = buildArticulatedFinger(
      [0.034, 0.022, 0.017],
      [0.0081, 0.0071, 0.0062, 0.005],
      armSkinMat,
      nailMat,
      this.disposables,
    );
    this.rightRing.root.position.set(0.009, 0.001, -0.057);
    this.rightPalmGroup.add(this.rightRing.root);

    this.rightPinky = buildArticulatedFinger(
      [0.027, 0.018, 0.014],
      [0.0073, 0.0064, 0.0055, 0.0046],
      armSkinMat,
      nailMat,
      this.disposables,
    );
    this.rightPinky.root.position.set(0.024, -0.001, -0.053);
    this.rightPalmGroup.add(this.rightPinky.root);

    this.rightThumb = buildArticulatedFinger(
      [0.028, 0.022, 0.017],
      [0.0098, 0.0086, 0.0074, 0.006],
      armSkinMat,
      nailMat,
      this.disposables,
    );
    this.rightThumb.root.position.set(-0.032, 0.003, -0.024);
    this.rightPalmGroup.add(this.rightThumb.root);

    // Line passage channel inside the right hand (between palm crease, index finger & thumb)
    this.rightLineAnchor.position.set(-0.017, -0.018, -0.056);
    this.rightPalmGroup.add(this.rightLineAnchor);
    // Cylindrical grip pocket inside curled right fist for Bamboo pole
    this.rightBambooGripMarker.position.set(-0.004, -0.022, -0.036);
    this.rightPalmGroup.add(this.rightBambooGripMarker);

    // Temporary held-kite mount (shown during launch preparation, final retract stow, and ground pickup)
    this.heldKiteMount.name = 'fp_held_kite_mount';
    this.heldKiteMount.visible = false;
    this.rightPalmGroup.add(this.heldKiteMount);

    // === LEFT ARM, FIST & RED 5-HOLE CARRETILHA (natural bottom-left framing) ===
    this.leftArmGroup.position.set(-0.158, -0.154, -0.432);
    this.leftArmGroup.rotation.order = 'YXZ';
    this.torsoPivot.add(this.leftArmGroup);

    this.leftPalmGroup.rotation.order = 'YXZ';
    this.leftArmGroup.add(this.leftPalmGroup);

    const leftArmGeo = buildSeamlessArmAndPalmGeometry('left');
    const leftArmMesh = new THREE.Mesh(leftArmGeo, leftArmSkinMat);
    leftArmMesh.name = 'left_seamless_arm_palm';
    this.leftPalmGroup.add(leftArmMesh);
    this.disposables.push(leftArmGeo);

    const leftWardrobeSleeves = buildWardrobeSleeveGeometries('left');
    const leftShortMesh = new THREE.Mesh(leftWardrobeSleeves.shortSleeveGeo, sleeveMat);
    const leftLongMesh = new THREE.Mesh(leftWardrobeSleeves.longSleeveGeo, sleeveMat);
    const leftLongCuffMesh = new THREE.Mesh(leftWardrobeSleeves.longCuffGeo, sleeveMat);
    this.leftPalmGroup.add(leftShortMesh, leftLongMesh, leftLongCuffMesh);
    this.shortSleeveMeshes.push(leftShortMesh);
    this.longSleeveMeshes.push(leftLongMesh, leftLongCuffMesh);
    this.disposables.push(
      leftWardrobeSleeves.shortSleeveGeo,
      leftWardrobeSleeves.longSleeveGeo,
      leftWardrobeSleeves.longCuffGeo,
    );

    // Left fingers curling firmly around the black central bearing cylinder (cilindro preto, Imagem 3)
    const leftSpecs: Array<{
      x: number;
      z: number;
      lens: [number, number, number];
      rads: [number, number, number, number];
    }> = [
      { x: 0.023, z: -0.056, lens: [0.033, 0.022, 0.017], rads: [0.0084, 0.0074, 0.0064, 0.0052] },
      { x: 0.007, z: -0.059, lens: [0.036, 0.024, 0.018], rads: [0.0086, 0.0075, 0.0065, 0.0053] },
      { x: -0.009, z: -0.057, lens: [0.033, 0.022, 0.017], rads: [0.0081, 0.0071, 0.0061, 0.005] },
      { x: -0.024, z: -0.053, lens: [0.027, 0.018, 0.014], rads: [0.0073, 0.0064, 0.0055, 0.0046] },
    ];
    for (const spec of leftSpecs) {
      const f = buildArticulatedFinger(spec.lens, spec.rads, armSkinMat, nailMat, this.disposables);
      f.root.position.set(spec.x, 0.001, spec.z);
      this.leftPalmGroup.add(f.root);
      this.leftFingers.push(f);
    }

    this.leftThumb = buildArticulatedFinger(
      [0.027, 0.021, 0.016],
      [0.0096, 0.0085, 0.0072, 0.0058],
      armSkinMat,
      nailMat,
      this.disposables,
    );
    this.leftThumb.root.position.set(0.031, -0.004, -0.010);
    this.leftPalmGroup.add(this.leftThumb.root);

    // Bare-hand left line pinch channel (between left index finger & thumb)
    this.leftLineAnchor.position.set(0.017, -0.014, -0.054);
    this.leftPalmGroup.add(this.leftLineAnchor);
    // Cylindrical grip pocket inside curled left fist for Bamboo pole
    this.leftBambooGripMarker.position.set(0.004, -0.022, -0.036);
    this.leftPalmGroup.add(this.leftBambooGripMarker);

    // Carretilha scaled cleanly (~13% larger for fuller 1st-person proportion) and aligned upright
    this.carretilha = buildAluminumCarretilha(this.textures.metalMap, this.carretilhaDisposables);
    this.carretilha.group.scale.setScalar(0.86);
    this.leftPalmGroup.add(this.carretilha.group);

    // 3D Tubinho de Linha held in left fist when flying without Carretilha or Manivela
    this.tubinho = buildTubinhoSpool3D({
      colorHex: this.currentLineColorHex,
      thicknessMm: this.currentLineThicknessMm,
      tier: this.currentLineTier,
      scale: 0.98,
      woundFillRatio: 0.86,
      disposables: this.disposables,
    });
    this.tubinho.group.visible = false;
    this.leftPalmGroup.add(this.tubinho.group);

    // First-person bicycle handlebar assembly (hidden until player mounts bicycle)
    this.bikeHandlebar = buildFirstPersonHandlebar(this.disposables);
    this.bikeHandlebar.group.visible = false;
    this.torsoPivot.add(this.bikeHandlebar.group);

    // First-person Bamboo pole rig (hidden unless a Bamboo pole is equipped)
    this.bambooRig = buildFirstPersonBamboo(this.disposables);
    this.bambooRig.group.visible = false;
    this.torsoPivot.add(this.bambooRig.group);

    // First-person Car Cockpit & Steering Wheel (hidden unless driving player car)
    this.carCockpit = buildFirstPersonCarCockpit(this.disposables);
    this.carCockpit.group.visible = false;
    this.torsoPivot.add(this.carCockpit.group);

    this.setAppearance(this.currentAppearance);
    this.applyPoseToMeshes();
  }

  public setAppearance(cfg: PlayerAppearanceConfig): void {
    this.currentAppearance = { ...cfg };
    const skin = resolveSkinColors(cfg);
    if (
      this.textures.skinCanvas &&
      this.textures.palmCanvas &&
      this.textures.skinMap &&
      this.textures.palmMap
    ) {
      paintRigSkinCanvases(
        this.textures.skinCanvas,
        this.textures.palmCanvas,
        skin.skinHex,
        skin.palmHex,
      );
      this.textures.skinMap.needsUpdate = true;
      this.textures.palmMap.needsUpdate = true;
      this.armPalmSkinMat.color.setHex(0xffffff);
      this.leftArmSkinMat.color.setHex(0xffffff);
      this.armSkinMat.color.setHex(0xffffff);
    } else {
      this.armPalmSkinMat.color.set(skin.palmHex);
      this.leftArmSkinMat.color.set(skin.skinHex);
      this.armSkinMat.color.set(skin.skinHex);
    }
    this.nailMat.color.set(skin.nailHex);

    this.sleeveMat.color.set(naturalizeFabricColor(cfg.topColorHex, 0.84));
    const showShort = cfg.topStyleId === 'camiseta';
    const showLong = cfg.topStyleId === 'mangalonga';
    for (const m of this.shortSleeveMeshes) m.visible = showShort;
    for (const m of this.longSleeveMeshes) m.visible = showLong;
  }

  public getAppearance(): PlayerAppearanceConfig {
    return { ...this.currentAppearance };
  }

  public getSleeveVisibilityState(): {
    topStyleId: PlayerAppearanceConfig['topStyleId'];
    shortVisible: boolean;
    longVisible: boolean;
    skinColorHex: string;
    sleeveColorHex: string;
  } {
    return {
      topStyleId: this.currentAppearance.topStyleId,
      shortVisible: this.shortSleeveMeshes.some((m) => m.visible),
      longVisible: this.longSleeveMeshes.some((m) => m.visible),
      skinColorHex: `#${this.nailMat.color.getHexString()}`,
      sleeveColorHex: `#${this.sleeveMat.color.getHexString()}`,
    };
  }

  private applyBikePoseToMeshes(
    ride: BikeRideState,
    spec: BikeModelSpec,
    isZooming: boolean,
    zoomLevel?: number,
  ): void {
    this.carretilha.group.visible = false;
    if (this.manivela) this.manivela.group.visible = false;
    if (this.marimbaModel) this.marimbaModel.group.visible = false;
    this.bambooRig.group.visible = false;
    this.carCockpit.group.visible = false;
    this.bikeHandlebar.group.visible = true;
    this.bikeHandlebar.accentMat.color.set(spec.frameColor);
    this.bikeHandlebar.gripMat.color.set(spec.gripColor);
    this.bikeHandlebar.stemMat.color.set(spec.stemColor);

    const zoomAmount = zoomLevel !== undefined ? clamp(zoomLevel, 0, 1) : isZooming ? 1 : 0;
    const zoomDrop = -0.34 * zoomAmount;
    const pedalRockX = Math.sin(ride.pedalPhase) * (ride.isPedaling ? 0.012 : 0.002);
    const pedalRockY = Math.sin(ride.pedalPhase * 2) * (ride.isPedaling ? 0.008 : 0.001);

    this.bikeHandlebar.group.position.set(pedalRockX, -0.228 + pedalRockY + zoomDrop, -0.43);
    this.bikeHandlebar.group.rotation.set(0.05, 0, -ride.leanRoll * 0.65, 'YXZ');
    this.bikeHandlebar.steerPivot.rotation.set(0, ride.steerAngle, 0, 'YXZ');

    // Subtle brake lever squeeze when player presses S
    const leverPull = ride.isBraking ? 0.16 : 0;
    this.bikeHandlebar.leftBrakeLever.rotation.y = -0.24 - leverPull;
    this.bikeHandlebar.rightBrakeLever.rotation.y = 0.24 + leverPull;

    this.rootGroup.updateMatrixWorld(true);

    // Position left and right palms snugly over left & right rubber manoplas
    this.bikeHandlebar.leftGripAnchor.getWorldPosition(_tmpV1);
    this.torsoPivot.worldToLocal(_tmpV1);
    this.leftArmGroup.position.set(_tmpV1.x + 0.004, _tmpV1.y + 0.017, _tmpV1.z + 0.022);
    this.leftArmGroup.rotation.set(0.04, ride.steerAngle * 0.35, -ride.leanRoll * 0.35, 'YXZ');
    this.leftPalmGroup.rotation.set(-0.14, -0.20, -0.14, 'YXZ');

    this.bikeHandlebar.rightGripAnchor.getWorldPosition(_tmpV2);
    this.torsoPivot.worldToLocal(_tmpV2);
    this.rightArmGroup.position.set(_tmpV2.x - 0.004, _tmpV2.y + 0.017, _tmpV2.z + 0.022);
    this.rightArmGroup.rotation.set(0.04, ride.steerAngle * 0.35, -ride.leanRoll * 0.35, 'YXZ');
    this.rightPalmGroup.rotation.set(-0.14, 0.20, 0.14, 'YXZ');

    // Wrap all 4 fingers over front of grip + wrap thumb inward along underside of manopla
    const brakeReach = ride.isBraking ? 0.48 : 0;
    for (let i = 0; i < this.leftFingers.length; i++) {
      const f = this.leftFingers[i];
      const reach = i === 0 ? brakeReach : 0;
      f.root.rotation.set(0, 0, 0);
      f.proximal.rotation.x = -0.92 + reach * 0.52;
      f.middle.rotation.x = -1.28 + reach * 0.40;
      f.distal.rotation.x = -0.84 + reach * 0.25;
    }
    this.leftThumb.root.position.set(0.031, -0.004, -0.010);
    this.leftThumb.root.rotation.set(-0.08, -0.95, 0.16, 'YXZ');
    this.leftThumb.proximal.rotation.x = -0.32;
    this.leftThumb.middle.rotation.x = -0.44;
    this.leftThumb.distal.rotation.x = -0.26;

    this.rightIndex.root.rotation.set(0, 0.04, 0);
    this.rightIndex.proximal.rotation.x = -0.92 + brakeReach * 0.52;
    this.rightIndex.middle.rotation.x = -1.28 + brakeReach * 0.40;
    this.rightIndex.distal.rotation.x = -0.84 + brakeReach * 0.25;

    for (const f of [this.rightMiddle, this.rightRing, this.rightPinky]) {
      f.root.rotation.set(0, 0, 0);
      f.proximal.rotation.x = -0.95;
      f.middle.rotation.x = -1.28;
      f.distal.rotation.x = -0.86;
    }
    this.rightThumb.root.rotation.set(-0.08, 0.95, -0.16, 'YXZ');
    this.rightThumb.proximal.rotation.x = -0.32;
    this.rightThumb.middle.rotation.x = -0.44;
    this.rightThumb.distal.rotation.x = -0.26;
  }

  private applyCarDrivingPoseToMeshes(
    steerAngle: number,
    speedMps: number,
    elapsedTime: number,
  ): void {
    this.carretilha.group.visible = false;
    if (this.manivela) this.manivela.group.visible = false;
    if (this.marimbaModel) this.marimbaModel.group.visible = false;
    this.bikeHandlebar.group.visible = false;
    this.bambooRig.group.visible = false;
    this.carCockpit.group.visible = true;

    const vib = Math.abs(speedMps) > 1 ? Math.sin(elapsedTime * 28) * 0.0012 : 0;
    this.carCockpit.group.position.set(0, vib, 0);
    // Rotate wheel around local Z matching steerAngle (A=+steer turns wheel counter-clockwise)
    this.carCockpit.wheelPivot.rotation.z = steerAngle * 1.85;
    this.rootGroup.updateMatrixWorld(true);

    this.carCockpit.leftGripAnchor.getWorldPosition(_tmpV1);
    this.torsoPivot.worldToLocal(_tmpV1);
    this.leftArmGroup.position.set(_tmpV1.x + 0.004, _tmpV1.y + 0.012, _tmpV1.z + 0.025);
    this.leftArmGroup.rotation.set(0.18, -0.05, 0.25, 'YXZ');
    this.leftPalmGroup.rotation.set(-0.22, -0.18, Math.PI * 0.44, 'YXZ');

    this.carCockpit.rightGripAnchor.getWorldPosition(_tmpV2);
    this.torsoPivot.worldToLocal(_tmpV2);
    this.rightArmGroup.position.set(_tmpV2.x - 0.004, _tmpV2.y + 0.012, _tmpV2.z + 0.025);
    this.rightArmGroup.rotation.set(0.18, 0.05, -0.25, 'YXZ');
    this.rightPalmGroup.rotation.set(-0.22, 0.18, -Math.PI * 0.44, 'YXZ');

    for (const f of this.leftFingers) {
      f.root.rotation.set(0, 0, 0);
      f.proximal.rotation.x = -0.95;
      f.middle.rotation.x = -1.25;
      f.distal.rotation.x = -0.82;
    }
    this.leftThumb.root.position.set(0.031, -0.004, -0.010);
    this.leftThumb.root.rotation.set(-0.1, -0.85, 0.18, 'YXZ');
    this.leftThumb.proximal.rotation.x = -0.35;

    for (const f of [this.rightIndex, this.rightMiddle, this.rightRing, this.rightPinky]) {
      f.proximal.rotation.x = -0.95;
      f.middle.rotation.x = -1.25;
      f.distal.rotation.x = -0.82;
    }
    this.rightThumb.root.rotation.set(-0.1, 0.85, -0.18, 'YXZ');
    this.rightThumb.proximal.rotation.x = -0.35;
  }

  private applyBambooPoseToMeshes(
    spec: BambooPoleSpec,
    swingAlpha: number,
    elapsedTime: number,
    bambooPhys?: BambooRigPhysicsState | null,
  ): void {
    this.carretilha.group.visible = false;
    if (this.manivela) this.manivela.group.visible = false;
    if (this.marimbaModel) this.marimbaModel.group.visible = false;
    this.bikeHandlebar.group.visible = false;
    this.carCockpit.group.visible = false;
    this.bambooRig.group.visible = true;

    const ids: BambooId[] = ['bambu-pequeno', 'bambu-medio', 'bambu-grande'];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      this.bambooRig.modelsById[id].visible = id === spec.id;
    }

    const poke = bambooPhys
      ? bambooPhys.pokeOffset * 1.4
      : Math.sin(swingAlpha * Math.PI) * 0.36;
    const swayY = Math.sin(elapsedTime * 2.1) * 0.007;
    const swayX = Math.cos(elapsedTime * 1.4) * 0.005;
    const bendYaw = bambooPhys ? bambooPhys.bendX * 0.14 : 0;
    const weightPitchOffset = spec.id === 'bambu-grande' ? -0.035 : spec.id === 'bambu-medio' ? -0.015 : 0.01;
    const blockedFrac = bambooPhys ? bambooPhys.blockedFraction : 1.0;

    // Slide pole smoothly back through hands when tip hits solid bark, walls, or ground
    const slideBackZ = (1.0 - blockedFrac) * spec.lengthMeters;
    this.bambooRig.poleSlidePivot.position.set(0, 0, slideBackZ);
    this.bambooRig.poleSlidePivot.rotation.set(0, bendYaw * 0.55, 0, 'YXZ');

    this.bambooRig.group.position.set(
      0.165 + swayX - poke * 0.025,
      -0.195 + swayY + poke * 0.03,
      -0.24 - poke * 0.52,
    );
    this.bambooRig.group.rotation.set(
      0.13 + weightPitchOffset + poke * 0.08,
      0.065 + bendYaw * 0.3,
      -0.04,
      'YXZ',
    );

    // Orient right (rear) and left (front guide) arms ergonomically from shoulders
    this.rightArmGroup.rotation.set(0.08 + poke * 0.08, 0.24, 0, 'YXZ');
    this.rightPalmGroup.rotation.set(0.14, 0.08, -Math.PI * 0.26, 'YXZ');

    this.leftArmGroup.rotation.set(0.06 + poke * 0.08, -0.46, 0, 'YXZ');
    this.leftPalmGroup.rotation.set(0.08, -0.14, Math.PI * 0.14, 'YXZ');

    // Wrap all fingers and thumbs cleanly around the bamboo shaft
    for (const f of this.leftFingers) {
      f.root.rotation.set(0, 0, 0);
      f.proximal.rotation.x = -1.06;
      f.middle.rotation.x = -1.24;
      f.distal.rotation.x = -0.82;
    }
    this.leftThumb.root.position.set(0.031, -0.004, -0.010);
    this.leftThumb.root.rotation.set(-0.12, -0.82, 0.16, 'YXZ');
    this.leftThumb.proximal.rotation.x = -0.48;
    this.leftThumb.middle.rotation.x = -0.46;
    this.leftThumb.distal.rotation.x = -0.24;

    for (const f of [this.rightIndex, this.rightMiddle, this.rightRing, this.rightPinky]) {
      f.root.rotation.set(0, 0, 0);
      f.proximal.rotation.x = -1.06;
      f.middle.rotation.x = -1.24;
      f.distal.rotation.x = -0.82;
    }
    this.rightThumb.root.rotation.set(-0.12, 0.82, -0.16, 'YXZ');
    this.rightThumb.proximal.rotation.x = -0.48;
    this.rightThumb.middle.rotation.x = -0.46;
    this.rightThumb.distal.rotation.x = -0.24;

    // Snap both fist grip pockets mathematically onto the bamboo shaft anchors
    this.rootGroup.updateMatrixWorld(true);
    this.torsoPivot.getWorldQuaternion(_tmpQuatB).invert();

    this.bambooRig.rightHandAnchor.getWorldPosition(_tmpV1);
    this.rightBambooGripMarker.getWorldPosition(_tmpV2);
    _tmpV1.sub(_tmpV2).applyQuaternion(_tmpQuatB);
    this.rightArmGroup.position.add(_tmpV1);

    this.bambooRig.leftHandAnchor.getWorldPosition(_tmpV1);
    this.leftBambooGripMarker.getWorldPosition(_tmpV2);
    _tmpV1.sub(_tmpV2).applyQuaternion(_tmpQuatB);
    this.leftArmGroup.position.add(_tmpV1);
  }

  private ensureMarimbaModel(item: OwnedMarimbaItem): MarimbaModelInstance {
    const sig = `${item.specId}:${item.colorId}`;
    if (this.marimbaModel && this.currentMarimbaSig === sig) {
      return this.marimbaModel;
    }
    if (this.marimbaModel) {
      this.leftPalmGroup.remove(this.marimbaModel.group);
      this.marimbaModel.dispose();
      this.marimbaModel = null;
    }
    this.marimbaDisposables.forEach((d) => d.dispose());
    this.marimbaDisposables = [];

    const built = buildMarimbaModel({
      specId: item.specId,
      colorId: item.colorId,
      scale: 0.84,
      showHangingTip: true,
      disposables: this.marimbaDisposables,
    });
    this.marimbaModel = built;
    this.currentMarimbaSig = sig;
    this.leftPalmGroup.add(built.group);
    return built;
  }

  private applyMarimbaPoseToMeshes(
    item: OwnedMarimbaItem,
    mState: MarimbaPhysicsState,
    elapsedTime: number,
    walkDistance: number,
    horizSpeed: number,
  ): void {
    this.carretilha.group.visible = false;
    if (this.manivela) this.manivela.group.visible = false;
    this.tubinho.group.visible = false;
    this.bikeHandlebar.group.visible = false;
    this.bambooRig.group.visible = false;
    this.carCockpit.group.visible = false;

    const model = this.ensureMarimbaModel(item);
    model.group.visible = true;
    model.setWoundFillRatio(mState.woundFillRatio);
    const tipAtHand = mState.phase === 'idle' || mState.phase === 'charging';
    model.setShowHangingTip(tipAtHand);

    const bobScale = Math.min(1, horizSpeed * 0.35);
    const walkBobX = Math.sin(walkDistance * 2.1) * 0.008 * bobScale;
    const walkBobY = Math.abs(Math.cos(walkDistance * 2.1)) * -0.006 * bobScale;
    const charge = mState.phase === 'charging' ? clamp(mState.chargeAlpha, 0, 1) : 0;
    const throwWave =
      mState.phase === 'flying' && mState.throwAnimTimer > 0
        ? Math.sin(clamp(1 - mState.throwAnimTimer / 0.34, 0, 1) * Math.PI)
        : 0;
    const isReeling =
      mState.phase === 'reeling' || mState.phase === 'snagged_target';
    const reelPull = isReeling ? Math.sin(mState.reelPhase) : 0;
    const reelLift = isReeling ? Math.cos(mState.reelPhase) : 0;

    if (tipAtHand && model.restingTipGroup) {
      model.restingTipGroup.rotation.z =
        Math.sin(elapsedTime * 3.8) * 0.07 + charge * 0.34;
    }

    // Left arm cradles the marimba lata/carretel stably inside view
    this.leftArmGroup.position.set(
      -0.145 + walkBobX * 0.6 + (isReeling ? reelPull * -0.012 : 0),
      -0.170 + walkBobY + charge * 0.014,
      -0.415 - throwWave * 0.018,
    );
    this.leftArmGroup.rotation.set(
      0.06 + charge * 0.08 - throwWave * 0.06,
      -0.14,
      0,
      'YXZ',
    );
    this.leftPalmGroup.rotation.set(0.16, -0.32, Math.PI * 0.40, 'YXZ');

    for (let i = 0; i < this.leftFingers.length; i++) {
      const f = this.leftFingers[i];
      f.root.rotation.set(0, 0, 0);
      f.proximal.rotation.x = -(0.88 + i * 0.03);
      f.middle.rotation.x = -1.12;
      f.distal.rotation.x = -0.66;
    }
    this.leftThumb.root.position.set(0.031, -0.004, -0.010);
    this.leftThumb.root.rotation.set(-0.14, -0.58, 0.16, 'YXZ');
    this.leftThumb.proximal.rotation.x = -0.46;
    this.leftThumb.middle.rotation.x = -0.42;
    this.leftThumb.distal.rotation.x = -0.22;

    // Counter-rotate marimba upright relative to torso so spool/can & nylon coils stay legible
    _tmpEuler.set(0.18, 0.30, -0.10, 'YXZ');
    _tmpQuatA.setFromEuler(_tmpEuler);
    _tmpQuatB.copy(this.leftPalmGroup.quaternion).invert();
    model.group.quaternion.copy(_tmpQuatB).multiply(_tmpQuatA);
    model.group.position.set(0.004, -0.022, -0.044);

    // Right arm: holds & winds back rubber tip during charge, whips forward on throw, pulls nylon on reel
    const rightX =
      0.165 +
      walkBobX * 0.4 +
      charge * 0.095 -
      throwWave * 0.085 +
      (isReeling ? -0.035 + reelPull * 0.014 : 0);
    const rightY =
      -0.162 +
      walkBobY +
      charge * 0.115 +
      throwWave * 0.095 +
      (isReeling ? 0.022 + reelLift * 0.024 : 0);
    const rightZ =
      -0.385 +
      charge * 0.145 -
      throwWave * 0.155 +
      (isReeling ? -0.025 + reelPull * 0.048 : 0);

    this.rightArmGroup.position.set(rightX, rightY, rightZ);
    this.rightArmGroup.rotation.set(
      charge * 0.32 - throwWave * 0.28,
      0.12 - charge * 0.46 + throwWave * 0.24,
      -charge * 0.18,
      'YXZ',
    );
    this.rightPalmGroup.rotation.set(
      0.14 + charge * 0.38 - throwWave * 0.44 + (isReeling ? reelPull * 0.14 : 0),
      0.18 - charge * 0.24,
      -Math.PI * 0.38 + charge * 0.25,
      'YXZ',
    );

    const openThrow = throwWave * 0.55;
    const pinchHold = charge * 0.25 + (isReeling ? 0.22 : 0);
    for (const f of [this.rightMiddle, this.rightRing, this.rightPinky]) {
      f.root.rotation.set(0, 0, 0);
      f.proximal.rotation.x = -(0.95 + pinchHold - openThrow);
      f.middle.rotation.x = -(1.08 + pinchHold * 0.7 - openThrow);
      f.distal.rotation.x = -0.64 + openThrow * 0.4;
    }
    this.rightIndex.root.rotation.set(0, 0.04, 0);
    this.rightIndex.proximal.rotation.x = -(0.72 + pinchHold - openThrow * 0.8);
    this.rightIndex.middle.rotation.x = -(0.86 + pinchHold * 0.6 - openThrow * 0.7);
    this.rightIndex.distal.rotation.x = -0.46 + openThrow * 0.35;

    this.rightThumb.root.rotation.set(-0.22, -0.44 + openThrow * 0.4, -0.1, 'YXZ');
    this.rightThumb.proximal.rotation.x = -(0.46 + pinchHold * 0.4 - openThrow * 0.3);
    this.rightThumb.middle.rotation.x = -0.42;
    this.rightThumb.distal.rotation.x = -0.22;

    this.rightLineAnchor.position.set(-0.017, -0.018, -0.052);
  }

  private applyPoseToMeshes(): void {
    if (this.marimbaModel) this.marimbaModel.group.visible = false;
    this.bikeHandlebar.group.visible = false;
    this.bambooRig.group.visible = false;
    this.carCockpit.group.visible = false;
    const st = this.state;
    const bare = st.bareHandMode ? 1 : st.bareHandBlend * (1 - st.knotTieBlend * 0.85);
    const reel = st.reelInBlend * (1 - bare);
    const reelEase = reel * reel * (3 - 2 * reel);

    const hasManivela = this.manivela !== null;
    const holdTubinho = this.holdTubinhoMode && !hasManivela && this.currentCarretilhaId === null;
    // Never show carretilha or manivela when flying strictly by the line or when unequipped
    this.carretilha.group.visible = !st.bareHandMode && !hasManivela && this.currentCarretilhaId !== null;
    if (this.manivela) {
      this.manivela.group.visible = !st.bareHandMode;
    }
    this.tubinho.group.visible = holdTubinho;

    // Alternating hand-over-hand line pull offsets when reeling in bare-handed
    const pullAmt = st.bareReelPullBlend * bare;
    const rightPullZ = pullAmt * Math.sin(st.bareReelCyclePhase) * 0.032;
    const rightPullY = pullAmt * Math.cos(st.bareReelCyclePhase) * 0.016;
    const leftPullZ = pullAmt * -Math.sin(st.bareReelCyclePhase) * 0.032;
    const leftPullY = pullAmt * -Math.cos(st.bareReelCyclePhase) * 0.016;

    // 1. Left Hand Pose:
    //    - bare = 0: Horizon-Grounded upright Carretilha (Image 1 & 2 grip) or Stationary Manivela Handle Bar
    //    - bare = 1: Bare left hand pinching & guiding the rear line smoothly toward right hand
    const oversizeT = Math.max(0, this.currentCarretilhaWheelScale - 1.0);
    const knotTie = st.knotTieBlend * (1 - bare);
    const carLeftX = hasManivela
      ? -0.205 - st.zoomFactor * 0.11 + st.walkBobX * 0.45 + reelEase * 0.010 + knotTie * 0.048
      : -0.127 -
        oversizeT * 0.026 -
        st.zoomFactor * 0.11 +
        st.walkBobX * 0.5 +
        reelEase * 0.024 +
        knotTie * 0.048;
    const carLeftY = hasManivela
      ? -0.165 + st.leftHandOffsetY + reelEase * 0.008 + knotTie * 0.022
      : -0.137 - oversizeT * 0.008 + st.leftHandOffsetY + reelEase * 0.018 + knotTie * 0.022;
    const carLeftZ = hasManivela
      ? -0.428 + st.zoomFactor * 0.08 + knotTie * 0.022
      : -0.446 - oversizeT * 0.040 + st.zoomFactor * 0.08 + knotTie * 0.022;

    const bareLeftX = holdTubinho
      ? -0.122 - st.zoomFactor * 0.11 + st.walkBobX * 0.55 + st.puxaoBlend * 0.008
      : -0.092 - st.zoomFactor * 0.11 + st.walkBobX * 0.65 + st.puxaoBlend * 0.008;
    const bareLeftY =
      (holdTubinho ? -0.156 : -0.168) +
      st.leftHandOffsetY +
      st.desbiqueBlend * Math.sin(st.desbiqueCyclePhase) * 0.006 +
      leftPullY;
    const bareLeftZ =
      (holdTubinho ? -0.392 : -0.360) +
      st.zoomFactor * 0.08 +
      st.puxaoBlend * 0.032 +
      leftPullZ;

    this.leftArmGroup.position.set(
      carLeftX * (1 - bare) + bareLeftX * bare,
      carLeftY * (1 - bare) + bareLeftY * bare,
      carLeftZ * (1 - bare) + bareLeftZ * bare,
    );
    this.leftArmGroup.rotation.set(
      st.carretilhaCounterPitch * (hasManivela ? 0.52 : 0.72) * (1 - bare) - st.zoomFactor * 0.22,
      ((hasManivela ? -0.14 : -0.18) + reelEase * (hasManivela ? 0.02 : 0.05)) * (1 - bare) +
        (holdTubinho ? -0.14 : 0.02) * bare,
      0,
      'YXZ',
    );
    const carPalmPitch = hasManivela ? 0.10 : 0.22;
    const carPalmYaw = hasManivela ? -0.24 : -1.22;
    const carPalmRoll = hasManivela ? Math.PI * 0.43 : 0.42;
    this.leftPalmGroup.rotation.set(
      carPalmPitch * (1 - bare) + (holdTubinho ? 0.14 : 0.18 + st.giveLineBlend * 0.08) * bare,
      carPalmYaw * (1 - bare) + (holdTubinho ? -0.34 : -0.26) * bare,
      carPalmRoll * (1 - bare) + Math.PI * (holdTubinho ? 0.41 : 0.44) * bare,
      'YXZ',
    );

    // Left fingers: curl cleanly around the recessed internal cylinder, or grip the Tubinho body cleanly
    const bareLeftOpen = holdTubinho ? 0 : st.giveLineBlend * 0.26;
    const carFingerRootAngles: ReadonlyArray<[number, number]> = [
      [0.15, 0.30],
      [-0.08, 0.08],
      [-0.10, 0.04],
      [-0.10, 0.00],
    ];
    const carFingerCurvature: ReadonlyArray<[number, number, number]> = [
      [-0.65, -0.85, -0.55],
      [-0.65, -0.95, -0.62],
      [-0.65, -0.95, -0.62],
      [-0.68, -0.92, -0.60],
    ];
    for (let i = 0; i < this.leftFingers.length; i++) {
      const f = this.leftFingers[i];
      const [rootRx, rootRy] = hasManivela ? [0, 0] : carFingerRootAngles[i];
      const [proxCar, midCar, distCar] = carFingerCurvature[i];
      const carProx = hasManivela ? -1.04 - i * 0.025 : proxCar;
      const carMid = hasManivela ? -1.18 : midCar;
      const carDist = hasManivela ? -0.68 : distCar;

      const bareProx = holdTubinho
        ? -(0.96 + i * 0.03)
        : i === 0
          ? -(0.54 - bareLeftOpen)
          : -(0.86 - bareLeftOpen + i * 0.05);
      const bareMid = holdTubinho
        ? -1.14
        : i === 0
          ? -(0.62 - bareLeftOpen)
          : -(0.96 - bareLeftOpen);
      const bareDist = holdTubinho ? -0.66 : i === 0 ? -0.34 : -0.54;

      f.root.rotation.set(rootRx * (1 - bare), rootRy * (1 - bare), 0);
      f.proximal.rotation.x = carProx * (1 - bare) + bareProx * bare;
      f.middle.rotation.x = carMid * (1 - bare) + bareMid * bare;
      f.distal.rotation.x = carDist * (1 - bare) + bareDist * bare;
    }
    const carThumbX = hasManivela ? 0.031 : 0.029;
    const carThumbZ = hasManivela ? -0.010 : -0.012;
    this.leftThumb.root.position.set(
      carThumbX * (1 - bare) + 0.031 * bare,
      -0.004,
      carThumbZ * (1 - bare) - 0.010 * bare,
    );
    this.leftThumb.root.rotation.set(
      (hasManivela ? -0.16 : -0.24) * (1 - bare) - (holdTubinho ? 0.14 : 0.22) * bare,
      (hasManivela ? -0.58 : 0.35) * (1 - bare) -
        (holdTubinho ? 0.62 : 0.36 - bareLeftOpen * 0.6) * bare,
      (hasManivela ? 0.22 : 0.0) * (1 - bare) + 0.18 * bare,
      'YXZ',
    );
    this.leftThumb.proximal.rotation.x = (hasManivela ? -0.46 : -0.68) * (1 - bare) - (holdTubinho ? 0.48 : 0.42) * bare;
    this.leftThumb.middle.rotation.x = (hasManivela ? -0.42 : -0.58) * (1 - bare) - (holdTubinho ? 0.44 : 0.36) * bare;
    this.leftThumb.distal.rotation.x = (hasManivela ? -0.22 : -0.27) * (1 - bare) - (holdTubinho ? 0.22 : 0.18) * bare;

    // Orient carretilha, manivela, or tubinho upright in leftArmGroup/torso space (compensating leftPalmGroup roll!)
    if (holdTubinho) {
      _tmpEuler.set(0.16, 0.24, -0.08, 'YXZ');
      _tmpQuatA.setFromEuler(_tmpEuler);
      _tmpQuatB.copy(this.leftPalmGroup.quaternion).invert();
      this.tubinho.group.quaternion.copy(_tmpQuatB).multiply(_tmpQuatA);
      this.tubinho.group.position.set(0.004, -0.020, -0.038);
    }

    if (this.manivela) {
      _tmpEuler.set(0.04, -0.52, 0.04, 'YXZ');
      _tmpQuatA.setFromEuler(_tmpEuler);
      _tmpQuatB.copy(this.leftPalmGroup.quaternion).invert();
      this.manivela.group.quaternion.copy(_tmpQuatB).multiply(_tmpQuatA);
      _tmpV1
        .copy(this.manivela.manoplaLocalCenter)
        .multiplyScalar(this.manivela.group.scale.x)
        .applyQuaternion(this.manivela.group.quaternion);
      this.manivela.group.position.set(
        0.004 - _tmpV1.x,
        -0.028 - _tmpV1.y,
        -0.048 - _tmpV1.z,
      );
    } else {
      _tmpEuler.set(0.06, -0.62, 0.04, 'YXZ');
      _tmpQuatA.setFromEuler(_tmpEuler);
      _tmpQuatB.copy(this.leftPalmGroup.quaternion).invert();
      this.carretilha.group.quaternion.copy(_tmpQuatB).multiply(_tmpQuatA);
      _tmpV1
        .copy(this.carretilha.manoplaLocalCenter)
        .add(_tmpV2.set(-0.018 * this.currentCarretilhaBarrelScale, 0, 0))
        .multiplyScalar(this.carretilha.group.scale.x)
        .applyQuaternion(this.carretilha.group.quaternion);
      this.carretilha.group.position.set(
        0.002 - _tmpV1.x,
        -0.027 - _tmpV1.y,
        -0.044 - _tmpV1.z,
      );
    }

    // Spin ONLY the rotating wheel (never the stationary frame / left-hand handle!)
    if (this.manivela) {
      this.manivela.wheelGroup.rotation.x = st.spoolAngle;
    } else {
      this.carretilha.spoolGroup.rotation.x = st.spoolAngle;
    }

    // 2. Right Hand Pose:
    //    - reelEase = 0: Natural upright-tilted thumb-index pinch (or Dando Linha conchinha / Desbique flick)
    //    - reelEase = 1: Right hand releases line and inserts index finger into Hole #0 to crank the wheel!
    const bareRightShiftX = -0.022 * bare;
    const bareRightShiftY = 0.010 * bare + rightPullY;
    const bareRightShiftZ = -0.018 * bare + rightPullZ;

    this.rightArmGroup.position.set(
      0.145 + bareRightShiftX + st.rightHandOffsetX * (1 - reelEase),
      -0.150 + bareRightShiftY + st.rightHandOffsetY * (1 - reelEase) + st.zoomDropY * reelEase,
      -0.425 + bareRightShiftZ + st.rightHandOffsetZ * (1 - reelEase),
    );
    this.rightArmGroup.rotation.set(
      0,
      0.16 * (1 - reelEase) + 0.06 * reelEase,
      0,
      'YXZ',
    );

    const cup = st.cuppedAmount;
    const pinchTight = st.puxaoBlend * 0.22 * (1 - reelEase);
    const desbiqueRelax =
      st.desbiqueBlend * (0.28 + Math.sin(st.desbiqueCyclePhase) * 0.16) * (1 - reelEase);

    const baseSideTilt = -Math.PI * 0.38;
    const normalPitch =
      0.14 +
      st.giveLineBlend * 0.14 -
      st.puxaoBlend * 0.08 +
      st.desbiqueBlend * Math.sin(st.desbiqueCyclePhase) * 0.08 -
      st.zoomFactor * 0.25;
    const normalYaw = 0.18 - st.giveLineBlend * 0.18 + st.puxaoBlend * 0.06;
    const normalRoll = baseSideTilt + st.rightPalmRollRad;

    // Cranking orientation aims right index finger cleanly onto the front carretilha crank hole (+X) or Manivela crank knob
    const crankPitch = (hasManivela ? 0.08 : 0.14) - st.zoomFactor * 0.25;
    const crankYaw = hasManivela ? 0.52 : 0.72;
    const crankRoll = hasManivela ? -Math.PI * 0.40 : -Math.PI * 0.44;

    this.rightPalmGroup.rotation.set(
      normalPitch * (1 - reelEase) + crankPitch * reelEase,
      normalYaw * (1 - reelEase) + crankYaw * reelEase,
      normalRoll * (1 - reelEase) + crankRoll * reelEase,
      'YXZ',
    );

    // Three lower fingers (Middle, Ring, Pinky): natural gentle cascade normally; tucked safely clear of disc/line/blades when cranking
    const threeCurlProx =
      -(0.98 + pinchTight - cup * 0.62 - desbiqueRelax * 0.42) * (1 - reelEase) +
      (hasManivela ? -1.32 : -1.46) * reelEase;
    const threeCurlMid =
      -(1.10 + pinchTight * 0.8 - cup * 0.72 - desbiqueRelax * 0.35) * (1 - reelEase) +
      (hasManivela ? -1.38 : -1.54) * reelEase;
    const threeCurlDist =
      -(0.62 + pinchTight * 0.4 - cup * 0.42) * (1 - reelEase) +
      (hasManivela ? -0.84 : -0.94) * reelEase;

    this.rightMiddle.root.rotation.set(0, 0.02 * cup * (1 - reelEase), 0);
    this.rightMiddle.proximal.rotation.x = threeCurlProx;
    this.rightMiddle.middle.rotation.x = threeCurlMid;
    this.rightMiddle.distal.rotation.x = threeCurlDist;

    this.rightRing.root.rotation.set(0, -0.05 * cup * (1 - reelEase), 0);
    this.rightRing.proximal.rotation.x = threeCurlProx - 0.06;
    this.rightRing.middle.rotation.x = threeCurlMid - 0.05;
    this.rightRing.distal.rotation.x = threeCurlDist;

    this.rightPinky.root.rotation.set(0, -0.10 * cup * (1 - reelEase), 0);
    this.rightPinky.proximal.rotation.x = threeCurlProx - 0.10;
    this.rightPinky.middle.rotation.x = threeCurlMid - 0.06;
    this.rightPinky.distal.rotation.x = threeCurlDist;

    // Index finger: relaxed curl forming soft O-pinch with thumb normally, engages outer crank hole / knob cleanly when cranking
    const normalIdxProx = -(0.72 + pinchTight * 0.65 - cup * 0.35 - desbiqueRelax * 0.28);
    const normalIdxMid = -(0.86 + pinchTight * 0.55 - cup * 0.45 - desbiqueRelax * 0.22);
    const normalIdxDist = -(0.46 + pinchTight * 0.40 - cup * 0.24);

    const crankIdxProx = hasManivela ? -0.34 : -0.26;
    const crankIdxMid = hasManivela ? -0.44 : -0.34;
    const crankIdxDist = hasManivela ? -0.24 : -0.18;

    this.rightIndex.root.rotation.set(0, (0.08 * cup + 0.04) * (1 - reelEase), 0);
    this.rightIndex.proximal.rotation.x = normalIdxProx * (1 - reelEase) + crankIdxProx * reelEase;
    this.rightIndex.middle.rotation.x = normalIdxMid * (1 - reelEase) + crankIdxMid * reelEase;
    this.rightIndex.distal.rotation.x = normalIdxDist * (1 - reelEase) + crankIdxDist * reelEase;

    // Thumb: opposes index finger normally, lightly opposes crank knob on Manivela or tucks safely clear on Carretilha
    this.rightThumb.root.rotation.set(
      (-0.22 - cup * 0.12) * (1 - reelEase) + (hasManivela ? -0.24 : -0.38) * reelEase,
      (-0.42 + cup * 0.72) * (1 - reelEase) + (hasManivela ? -0.38 : -0.62) * reelEase,
      (-0.12 + cup * 0.34) * (1 - reelEase) + 0.14 * reelEase,
      'YXZ',
    );
    this.rightThumb.proximal.rotation.x =
      -(0.44 + pinchTight * 0.42 - cup * 0.30) * (1 - reelEase) +
      (hasManivela ? -0.54 : -0.78) * reelEase;
    this.rightThumb.middle.rotation.x =
      -(0.42 + pinchTight * 0.35 - cup * 0.24) * (1 - reelEase) +
      (hasManivela ? -0.48 : -0.66) * reelEase;
    this.rightThumb.distal.rotation.x = -0.22 * (1 - reelEase) - 0.30 * reelEase;

    // Line passage channel inside the right hand pinch
    this.rightLineAnchor.position.set(
      -0.017 + cup * 0.014,
      -0.018 + cup * 0.004,
      -0.052 + cup * 0.022,
    );

    // 3. Exact Finger-On-Dedeira / Finger-On-Knob Circular Cranking Solver (always strictly on +X exterior face)
    if (reelEase > 0.005 && !st.bareHandMode) {
      this.rootGroup.updateMatrixWorld(true);
      if (this.manivela) {
        this.manivela.crankAnchor.getWorldPosition(_tmpHoleWorld);
        this.rightIndexTipMarker.getWorldPosition(_tmpTipWorld);
        // Grip protruding crank knob cleanly from the +X exterior face without touching blades or outer line
        this.manivela.group.getWorldQuaternion(_tmpQuatA);
        _tmpV1.set(0.007, 0, 0).applyQuaternion(_tmpQuatA);
        _tmpHoleWorld.add(_tmpV1);
      } else {
        this.carretilha.crankHoleAnchor.getWorldPosition(_tmpHoleWorld);
        this.rightIndexTipMarker.getWorldPosition(_tmpTipWorld);
        // Contact front perforated wheel hole cleanly along +X exterior normal (zero penetration into disc/drum/line)
        this.carretilha.group.getWorldQuaternion(_tmpQuatA);
        _tmpV1.set(0.0075, 0, 0).applyQuaternion(_tmpQuatA);
        _tmpHoleWorld.add(_tmpV1);
      }
      _tmpTipWorld.subVectors(_tmpHoleWorld, _tmpTipWorld); // delta needed in world space
      // Convert world delta to torsoPivot local space & apply proportional to reelEase
      this.torsoPivot.getWorldQuaternion(_tmpQuatB).invert();
      _tmpTipWorld.applyQuaternion(_tmpQuatB);
      this.rightArmGroup.position.addScaledVector(_tmpTipWorld, reelEase);
    }

    // 4. Launch / Retract-Collect / Ground Pickup Animated Arm & Finger Overrides
    if (st.launchBlend > 0.005) {
      const lp = st.launchProgress;
      const w = st.launchBlend;
      const prep = smoothstep(0.0, 0.34, lp) * (1 - smoothstep(0.38, 0.62, lp));
      const raise = smoothstep(0.18, 0.44, lp) * (1 - smoothstep(0.56, 0.88, lp));
      const toss = Math.sin(clamp((lp - 0.36) / 0.28, 0, 1) * Math.PI);

      // Right arm prepares kite centered-right, raises naturally, and tosses forward-up
      this.rightArmGroup.position.x += (-0.055 * prep + 0.02 * raise) * w;
      this.rightArmGroup.position.y += (0.045 * prep + 0.145 * raise + 0.055 * toss) * w;
      this.rightArmGroup.position.z += (-0.04 * prep - 0.065 * raise - 0.075 * toss) * w;
      this.rightArmGroup.rotation.x += (0.28 * raise + 0.22 * toss) * w;
      this.rightArmGroup.rotation.y += (-0.22 * prep + 0.1 * toss) * w;

      this.rightPalmGroup.rotation.x += (-0.18 * prep + 0.34 * raise + 0.16 * toss) * w;
      this.rightPalmGroup.rotation.y += (-0.25 * prep) * w;
      this.rightPalmGroup.rotation.z += (0.42 * prep - 0.18 * toss) * w;

      // Left arm (with carretilha/manivela or bare hand) steadies then raises cleanly to flying stance
      this.leftArmGroup.position.y += (-0.03 * prep + 0.035 * raise) * w;
      this.leftArmGroup.position.z += (0.02 * prep - 0.02 * toss) * w;
      this.leftArmGroup.rotation.x += (0.14 * raise) * w;

      // Open right fingers cleanly right at kite release (lp >= 0.42)
      const releaseOpen = smoothstep(0.38, 0.48, lp) * (1 - smoothstep(0.58, 0.86, lp)) * w;
      for (const f of [this.rightIndex, this.rightMiddle, this.rightRing, this.rightPinky]) {
        f.proximal.rotation.x *= 1 - releaseOpen * 0.68;
        f.middle.rotation.x *= 1 - releaseOpen * 0.62;
        f.distal.rotation.x *= 1 - releaseOpen * 0.55;
      }

      if (this.heldKiteInstance && lp < 0.44 && this.activeHeldKiteMode === 'launch') {
        this.heldKiteMount.visible = true;
        this.heldKiteMount.position.set(-0.015, 0.02, -0.155);
        this.heldKiteMount.rotation.set(-0.35 + raise * 0.28, 0.18, -0.12, 'YXZ');
        this.heldKiteMount.scale.setScalar(0.34);
      } else {
        this.heldKiteMount.visible = false;
      }
    } else if (st.collectBlend > 0.005) {
      const cp = st.collectProgress;
      const w = st.collectBlend;
      const pull = Math.sin(clamp(cp / 0.52, 0, 1) * Math.PI);
      const grab = smoothstep(0.42, 0.58, cp) * (1 - smoothstep(0.7, 0.92, cp));
      const stow = smoothstep(0.62, 1.0, cp);

      // First half: crisp pull/crank inward; second half: catch kite and tuck down-back to stow
      this.rightArmGroup.position.x += (0.02 * pull - 0.03 * grab - 0.16 * stow) * w;
      this.rightArmGroup.position.y += (0.03 * pull + 0.08 * grab - 0.18 * stow) * w;
      this.rightArmGroup.position.z += (0.06 * pull - 0.07 * grab + 0.20 * stow) * w;
      this.rightArmGroup.rotation.x += (0.24 * grab - 0.28 * stow) * w;
      this.rightArmGroup.rotation.y += (-0.2 * grab - 0.35 * stow) * w;

      this.rightPalmGroup.rotation.x += (0.22 * grab - 0.35 * stow) * w;
      this.rightPalmGroup.rotation.z += (0.32 * grab + 0.25 * stow) * w;

      this.leftArmGroup.position.y += (0.02 * pull - 0.05 * stow) * w;
      this.leftArmGroup.position.z += (0.04 * stow) * w;

      if (this.heldKiteInstance && cp >= 0.50 && cp <= 0.94 && this.activeHeldKiteMode === 'collect') {
        this.heldKiteMount.visible = true;
        this.heldKiteMount.position.set(-0.012, 0.015, -0.14);
        this.heldKiteMount.rotation.set(-0.22 - stow * 0.45, 0.12 + stow * 0.4, -0.18, 'YXZ');
        this.heldKiteMount.scale.setScalar(0.32 * (1 - stow * 0.25));
      } else {
        this.heldKiteMount.visible = false;
      }
    } else if (st.groundPickupBlend > 0.005) {
      const gp = st.groundPickupProgress;
      const w = st.groundPickupBlend;
      const reachDown = smoothstep(0.18, 0.48, gp) * (1 - smoothstep(0.56, 0.80, gp));
      const holdUp = smoothstep(0.52, 0.78, gp) * (1 - smoothstep(0.84, 1.0, gp));
      const stow = smoothstep(0.76, 1.0, gp);

      // Right arm reaches downward to the ground kite, picks it up, raises it, and stows to side/back
      this.rightArmGroup.position.x += (-0.055 * reachDown - 0.04 * holdUp - 0.17 * stow) * w;
      this.rightArmGroup.position.y += (-0.155 * reachDown + 0.04 * holdUp - 0.18 * stow) * w;
      this.rightArmGroup.position.z += (-0.135 * reachDown - 0.04 * holdUp + 0.22 * stow) * w;
      this.rightArmGroup.rotation.x += (-0.52 * reachDown + 0.16 * holdUp - 0.24 * stow) * w;
      this.rightArmGroup.rotation.y += (-0.18 * reachDown - 0.14 * holdUp - 0.36 * stow) * w;

      this.rightPalmGroup.rotation.x += (-0.22 * reachDown + 0.12 * holdUp) * w;
      this.rightPalmGroup.rotation.z += (0.58 * reachDown + 0.34 * holdUp) * w;

      // Open hand when reaching down before grab, then close around kite after gp >= 0.52
      const preGrabOpen = smoothstep(0.24, 0.48, gp) * (1 - smoothstep(0.49, 0.56, gp)) * w;
      for (const f of [this.rightIndex, this.rightMiddle, this.rightRing, this.rightPinky]) {
        f.proximal.rotation.x *= 1 - preGrabOpen * 0.65;
        f.middle.rotation.x *= 1 - preGrabOpen * 0.62;
        f.distal.rotation.x *= 1 - preGrabOpen * 0.55;
      }

      // Left arm (with carretilha if equipped) drops gracefully out of lower FOV while crouching
      this.leftArmGroup.position.x += (-0.045 * reachDown - 0.03 * holdUp) * w;
      this.leftArmGroup.position.y += (-0.095 * reachDown - 0.04 * stow) * w;
      this.leftArmGroup.position.z += (0.04 * reachDown + 0.05 * stow) * w;

      if (this.heldKiteInstance && gp >= 0.54 && gp <= 0.95 && this.activeHeldKiteMode === 'pickup') {
        this.heldKiteMount.visible = true;
        this.heldKiteMount.position.set(-0.014, 0.015, -0.145);
        this.heldKiteMount.rotation.set(-0.62 + holdUp * 0.32 - stow * 0.4, 0.16 + stow * 0.45, -0.1, 'YXZ');
        this.heldKiteMount.scale.setScalar(0.32 * (1 - stow * 0.25));
      } else {
        this.heldKiteMount.visible = false;
      }
    } else {
      this.heldKiteMount.visible = false;
    }
  }

  private syncHeldKiteConfig(
    config: KiteCustomizationConfig | null | undefined,
    mode: 'none' | 'launch' | 'collect' | 'pickup',
  ): void {
    this.activeHeldKiteMode = mode;
    if (!config || mode === 'none') {
      this.heldKiteMount.visible = false;
      return;
    }
    const sig = JSON.stringify(config);
    if (!this.heldKiteInstance || this.heldKiteInstance.sig !== sig) {
      if (this.heldKiteInstance) {
        this.heldKiteMount.remove(this.heldKiteInstance.kite.group);
        this.heldKiteInstance.kite.dispose();
        this.heldKiteInstance = null;
      }
      const built = buildBrazilianKite({
        scale: 0.95,
        castShadow: false,
        customization: config,
      });
      this.heldKiteMount.add(built.group);
      this.heldKiteInstance = { sig, kite: built };
    }
  }

  public update(
    player: PlayerState,
    kite: KitePhysicsState,
    reelAnchor: ReelAnchorInfo | null,
    isZooming: boolean,
    visible: boolean,
    elapsedTime: number,
    dt: number,
    bareHandLineMode = false,
    bikeRide?: { ride: BikeRideState; spec: BikeModelSpec } | null,
    woundFillRatio?: number,
    zoomLevel?: number,
    extraRigState?: {
      bambooSpec?: BambooPoleSpec | null;
      bambooSwingAlpha?: number;
      bambooPhysics?: BambooRigPhysicsState | null;
      carDrive?: { isDriving: boolean; steerAngle: number; speedMps: number } | null;
      knotTieAlpha?: number;
      launchProgress?: number;
      collectProgress?: number;
      groundPickupProgress?: number;
      heldKiteConfig?: KiteCustomizationConfig | null;
      holdTubinho?: boolean;
      marimba?: { item: OwnedMarimbaItem; state: MarimbaPhysicsState } | null;
    } | null,
  ): FirstPersonRigSnapshot {
    const isRidingBike = Boolean(bikeRide?.ride.isRiding);
    const isDrivingCar = Boolean(extraRigState?.carDrive?.isDriving);
    this.holdTubinhoMode = Boolean(
      extraRigState?.holdTubinho &&
        this.currentCarretilhaId === null &&
        this.manivela === null &&
        !isRidingBike &&
        !isDrivingCar,
    );
    const launchProg = clamp(extraRigState?.launchProgress ?? 0, 0, 1);
    const collectProg = clamp(extraRigState?.collectProgress ?? 0, 0, 1);
    const pickupProg = clamp(extraRigState?.groundPickupProgress ?? 0, 0, 1);
    const activeHeldMode: 'none' | 'launch' | 'collect' | 'pickup' =
      launchProg > 0 && launchProg < 0.44
        ? 'launch'
        : collectProg >= 0.5 && collectProg < 0.96
          ? 'collect'
          : pickupProg >= 0.54 && pickupProg < 0.96
            ? 'pickup'
            : 'none';
    this.syncHeldKiteConfig(extraRigState?.heldKiteConfig ?? null, activeHeldMode);
    const bambooSpec = !isRidingBike && !isDrivingCar && kite.mode !== 'flying'
      ? (extraRigState?.bambooSpec ?? null)
      : null;
    const activeMarimba =
      !isRidingBike &&
      !isDrivingCar &&
      kite.mode !== 'flying' &&
      !bambooSpec &&
      activeHeldMode === 'none'
        ? (extraRigState?.marimba ?? null)
        : null;

    this.rootGroup.visible = visible;
    this.lastSnapshot.visible = visible;

    const fill =
      woundFillRatio ??
      computeReelWoundFillRatio({
        connected: kite.mode === 'flying',
        lineLength: kite.lineLength,
        maxLineLength: kite.maxLineLength ?? 1000,
        isRetracting: Boolean(reelAnchor?.isRetracting),
        retractProgress:
          reelAnchor?.isRetracting && kite.lineLength > 0
            ? Math.max(0, Math.min(1, 1 - reelAnchor.remainingLength / kite.lineLength))
            : 0,
      });
    this.carretilha.setWoundFillRatio(fill);
    this.manivela?.setWoundFillRatio(fill);
    this.tubinho.setWoundFillRatio(fill);

    if (isDrivingCar && extraRigState?.carDrive) {
      this.state.bodyYaw = player.yaw;
      this.state.armPitch = 0;
      this.rootGroup.position.set(player.x, player.y + 1.24, player.z);
      this.rootGroup.rotation.set(0, player.yaw, 0, 'YXZ');
      this.torsoPivot.rotation.set(0, 0, 0, 'YXZ');
      this.applyCarDrivingPoseToMeshes(
        extraRigState.carDrive.steerAngle,
        extraRigState.carDrive.speedMps,
        elapsedTime,
      );
      this.rootGroup.updateMatrixWorld(true);
    } else if (isRidingBike && bikeRide) {
      this.state.bodyYaw = player.yaw;
      this.state.armPitch = clamp(player.pitch * 0.25, -0.18, 0.14);
      this.rootGroup.position.set(
        player.x,
        player.y + PLAYER_EYE_HEIGHT + bikeRide.ride.cameraBobY * 0.45,
        player.z,
      );
      this.rootGroup.rotation.set(0, player.yaw, 0, 'YXZ');
      this.torsoPivot.rotation.set(this.state.armPitch, 0, 0, 'YXZ');
      this.applyBikePoseToMeshes(bikeRide.ride, bikeRide.spec, isZooming, zoomLevel);
      this.rootGroup.updateMatrixWorld(true);
    } else if (bambooSpec) {
      const bPhys = extraRigState?.bambooPhysics ?? null;
      this.state.bodyYaw = bPhys?.initialized ? bPhys.currentYaw : player.yaw;
      this.state.armPitch = bPhys?.initialized
        ? clamp(bPhys.currentPitch - 0.14, -1.25, 1.25)
        : clamp(player.pitch * 0.95, -1.25, 1.25);
      this.rootGroup.position.set(player.x, player.y + PLAYER_EYE_HEIGHT, player.z);
      this.rootGroup.rotation.set(0, this.state.bodyYaw, 0, 'YXZ');
      this.torsoPivot.rotation.set(this.state.armPitch, 0, 0, 'YXZ');
      this.applyBambooPoseToMeshes(
        bambooSpec,
        extraRigState?.bambooSwingAlpha ?? 0,
        elapsedTime,
        bPhys,
      );
      this.rootGroup.updateMatrixWorld(true);
    } else if (activeMarimba) {
      this.state.bodyYaw = player.yaw;
      this.state.armPitch = clamp(player.pitch * 0.78, -0.55, 0.82);
      this.rootGroup.position.set(player.x, player.y + PLAYER_EYE_HEIGHT, player.z);
      this.rootGroup.rotation.set(0, this.state.bodyYaw, 0, 'YXZ');
      this.torsoPivot.rotation.set(this.state.armPitch, 0, 0, 'YXZ');
      this.applyMarimbaPoseToMeshes(
        activeMarimba.item,
        activeMarimba.state,
        elapsedTime,
        player.walkDistance,
        Math.hypot(player.vx, player.vz),
      );
      this.rootGroup.updateMatrixWorld(true);
    } else {
      stepFirstPersonRigState(this.state, {
        playerYaw: player.yaw,
        playerPitch: player.pitch,
        walkDistance: player.walkDistance,
        isGrounded: player.isGrounded,
        isSprinting: player.isSprinting,
        kiteMode: kite.mode,
        isPulling: kite.isPulling,
        desbiqueActive: kite.desbiqueActive,
        desbiquePulse: kite.desbiquePulse,
        tension: kite.tension,
        reelVelocity: kite.reelVelocity,
        letOutSlack: kite.letOutSlack,
        windingPhase: reelAnchor?.windingPhase ?? 0,
        windingSpeed: reelAnchor?.windingSpeed ?? 0,
        isRetracting: reelAnchor?.isRetracting ?? false,
        bareHandLineMode,
        isManivelaEquipped: this.manivela !== null,
        isCarretilhaEquipped: !bareHandLineMode && this.manivela === null && this.currentCarretilhaId !== null,
        knotTieAlpha: extraRigState?.knotTieAlpha ?? 0,
        launchProgress: launchProg,
        collectProgress: collectProg,
        groundPickupProgress: pickupProg,
        isZooming,
        zoomLevel,
        elapsedTime,
        dt,
      });

      // Anchor rig to player eye world position (including smooth crouch drop during ground pickup)
      this.rootGroup.position.set(
        player.x,
        player.y + PLAYER_EYE_HEIGHT + this.state.cameraCrouchDropY,
        player.z,
      );
      this.rootGroup.rotation.set(0, this.state.bodyYaw, 0, 'YXZ');
      this.torsoPivot.rotation.set(this.state.armPitch, 0, 0, 'YXZ');

      this.applyPoseToMeshes();
      this.rootGroup.updateMatrixWorld(true);
    }

    if (this.manivela) {
      this.manivela.spoolExitAnchor.getWorldPosition(_tmpV1);
      this.manivela.guideAnchor.getWorldPosition(_tmpV2);
      _tmpV4.copy(this.manivela.manoplaLocalCenter).applyMatrix4(this.manivela.group.matrixWorld);
      this.manivela.crankAnchor.getWorldPosition(_tmpHoleWorld);
    } else if (this.holdTubinhoMode && this.tubinho.group.visible) {
      this.tubinho.lineExitAnchor.getWorldPosition(_tmpV1);
      _tmpV2.copy(_tmpV1);
      this.tubinho.group.getWorldPosition(_tmpV4);
      _tmpHoleWorld.copy(_tmpV4);
    } else {
      this.carretilha.spoolExitAnchor.getWorldPosition(_tmpV1);
      this.carretilha.cupLipAnchor.getWorldPosition(_tmpV2);
      _tmpV4.copy(this.carretilha.manoplaLocalCenter).applyMatrix4(this.carretilha.group.matrixWorld);
      this.carretilha.crankHoleAnchor.getWorldPosition(_tmpHoleWorld);
    }
    this.rightLineAnchor.getWorldPosition(_tmpV3);
    this.leftLineAnchor.getWorldPosition(_tmpV5);
    this.rightIndexTipMarker.getWorldPosition(_tmpTipWorld);

    let marimbaExitWorld: { x: number; y: number; z: number } | undefined;
    if (this.marimbaModel && this.marimbaModel.group.visible) {
      this.marimbaModel.lineExitAnchor.getWorldPosition(_tmpTipWorld);
      marimbaExitWorld = { x: _tmpTipWorld.x, y: _tmpTipWorld.y, z: _tmpTipWorld.z };
      this.rightIndexTipMarker.getWorldPosition(_tmpTipWorld);
    }

    this.lastSnapshot = {
      spoolWorld: { x: _tmpV1.x, y: _tmpV1.y, z: _tmpV1.z },
      cupLipWorld: { x: _tmpV2.x, y: _tmpV2.y, z: _tmpV2.z },
      rightHandLineWorld: { x: _tmpV3.x, y: _tmpV3.y, z: _tmpV3.z },
      leftHandLineWorld: { x: _tmpV5.x, y: _tmpV5.y, z: _tmpV5.z },
      leftManoplaWorld: { x: _tmpV4.x, y: _tmpV4.y, z: _tmpV4.z },
      crankHoleWorld: { x: _tmpHoleWorld.x, y: _tmpHoleWorld.y, z: _tmpHoleWorld.z },
      rightIndexTipWorld: { x: _tmpTipWorld.x, y: _tmpTipWorld.y, z: _tmpTipWorld.z },
      rightPalmRollDeg: this.state.rightPalmRollDeg,
      cuppedAmount: Math.round(this.state.cuppedAmount * 100) / 100,
      reelInBlend: Math.round(this.state.reelInBlend * 100) / 100,
      lineReleasedToSpool: Math.round(this.state.lineReleasedToSpool * 100) / 100,
      zoomDropY: Math.round(this.state.zoomDropY * 1000) / 1000,
      spoolAngle: Math.round(this.state.spoolAngle * 100) / 100,
      bareHandMode: this.state.bareHandMode,
      holdTubinho: this.holdTubinhoMode && this.tubinho.group.visible,
      hasManivela: this.manivela !== null,
      isRidingBike,
      holdingMarimba: Boolean(activeMarimba),
      marimbaExitWorld,
      visible,
    };

    return this.lastSnapshot;
  }

  public setCarretilhaVariant(shopCarretilhaId: string | null): void {
    if (shopCarretilhaId !== null && this.currentManivelaId !== null) {
      this.setManivelaVariant(null);
    }
    if (this.currentCarretilhaId === shopCarretilhaId) return;
    this.currentCarretilhaId = shopCarretilhaId;

    if (shopCarretilhaId === null) {
      this.currentCarretilhaWheelScale = 1.0;
      this.currentCarretilhaBarrelScale = 1.0;
      this.carretilha.group.visible = false;
      this.applyPoseToMeshes();
      return;
    }

    this.leftPalmGroup.remove(this.carretilha.group);
    this.carretilhaDisposables.forEach((d) => d.dispose());
    this.carretilhaDisposables = [];

    if (shopCarretilhaId === 'carretilha-vermelha') {
      this.carretilha = buildAluminumCarretilha(this.textures.metalMap, this.carretilhaDisposables);
      this.currentCarretilhaWheelScale = 1.0;
      this.currentCarretilhaBarrelScale = 1.0;
    } else {
      const spec = getCarretilhaShopSpecById(shopCarretilhaId);
      const variant = getBotCarretilhaVariantById(spec.variantId);
      this.carretilha = buildCustomCarretilha(variant, this.carretilhaDisposables, 1.0);
      this.currentCarretilhaWheelScale = variant.wheelRadiusScale ?? 1.0;
      this.currentCarretilhaBarrelScale = variant.barrelWidthScale ?? 1.0;
    }

    this.carretilha.group.scale.setScalar(0.86);
    this.carretilha.setLineColor?.(this.currentLineColorHex);
    if (this.currentWoundLayers.length > 0) {
      this.carretilha.setWoundSegments?.(this.currentWoundLayers);
    }
    this.leftPalmGroup.add(this.carretilha.group);
    this.applyPoseToMeshes();
  }

  public setManivelaVariant(shopManivelaId: string | null): void {
    if (shopManivelaId !== null && this.currentCarretilhaId !== null) {
      this.setCarretilhaVariant(null);
    }
    if (this.currentManivelaId === shopManivelaId) return;
    this.currentManivelaId = shopManivelaId;

    if (this.manivela) {
      this.leftPalmGroup.remove(this.manivela.group);
      this.manivela = null;
    }
    this.manivelaDisposables.forEach((d) => d.dispose());
    this.manivelaDisposables = [];

    if (shopManivelaId !== null) {
      const spec = getManivelaShopSpecById(shopManivelaId);
      if (spec) {
        const instance = buildCustomManivela(spec, this.manivelaDisposables, this.manivelaScale);
        instance.setLineColor(this.currentLineColorHex);
        if (this.currentWoundLayers.length > 0) {
          instance.setWoundSegments?.(this.currentWoundLayers);
        }
        this.manivela = instance;
        this.leftPalmGroup.add(instance.group);
      } else {
        this.currentManivelaId = null;
      }
    }

    this.applyPoseToMeshes();
  }

  public setLineColor(colorHex: number, thicknessMm?: number, tier?: LineTierId): void {
    this.currentLineColorHex = colorHex;
    if (thicknessMm !== undefined) this.currentLineThicknessMm = thicknessMm;
    if (tier !== undefined) this.currentLineTier = tier;
    this.carretilha.setLineColor?.(colorHex);
    this.manivela?.setLineColor(colorHex);
    this.tubinho.setLineStyle(colorHex, this.currentLineThicknessMm, this.currentLineTier);
    if (this.currentWoundLayers.length > 0) {
      this.carretilha.setWoundSegments?.(this.currentWoundLayers);
      this.manivela?.setWoundSegments?.(this.currentWoundLayers);
    }
  }

  public setWoundSegments(layers: ReadonlyArray<SpoolWoundLayerVisual>): void {
    this.currentWoundLayers = layers.map((l) => ({ ...l }));
    this.carretilha.setWoundSegments?.(this.currentWoundLayers);
    this.manivela?.setWoundSegments?.(this.currentWoundLayers);
  }

  public getSnapshot(): FirstPersonRigSnapshot {
    return this.lastSnapshot;
  }

  public dispose(): void {
    if (this.heldKiteInstance) {
      this.heldKiteMount.remove(this.heldKiteInstance.kite.group);
      this.heldKiteInstance.kite.dispose();
      this.heldKiteInstance = null;
    }
    this.carretilhaDisposables.forEach((d) => d.dispose());
    this.carretilhaDisposables = [];
    this.manivelaDisposables.forEach((d) => d.dispose());
    this.manivelaDisposables = [];
    if (this.marimbaModel) {
      this.leftPalmGroup.remove(this.marimbaModel.group);
      this.marimbaModel.dispose();
      this.marimbaModel = null;
    }
    this.marimbaDisposables.forEach((d) => d.dispose());
    this.marimbaDisposables = [];
    this.tubinho.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.textures.dispose();
  }
}
