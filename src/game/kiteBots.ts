import * as THREE from 'three';
import {
  cloneCustomization,
  createDefaultCustomizationForModel,
  type KiteCustomizationConfig,
  type KiteModelId,
} from './kiteCustomization';
import {
  computeReelWoundFillRatio,
  pickBotCarretilhaVariant,
  type CustomCarretilhaInstance,
} from './botCarretilha';
import { generateBotAppearanceFromSeed } from './characterAppearance';
import {
  applyHumanCharacterAnimation,
  buildHumanCharacterRig,
  type HumanCharacterRig,
} from './humanCharacterRig';
import { getLineVisualProfile } from './recoveredLine';
import { classifyEntityToMapZone } from './mapPartition';
import { DEFAULT_KITE_AUDIO_ATTENUATION, type KiteSpatialAudioInput } from './audio';
import {
  attemptBambooFreeCutKite,
  canRecoverCutKite,
  closestSegmentPair3D,
  closestSegmentPair3DInto,
  type ClosestSegmentPairOut,
  computeCutLineSegments,
  createCutKiteFromPlayerState,
  createInitialCruzoState,
  createInitialMultiCruzoState,
  createInitialMultiRabiolaSnagState,
  createInitialRabiolaSnagState,
  createRabiolaPicotadaPairState,
  CRUZO_CONSTANTS,
  enforceHookedRabiolaConstraints,
  findClosestLineCrossing,
  findClosestPolylineCrossing,
  findLineToKiteBodyCrossing,
  findLineToRabiolaCrossing,
  type CabrestoGeometry,
  findNearestGrabbableTrailingLine,
  findSecondaryPolylineCrossing,
  findSweptPolylineCrossing,
  getCutKiteFaceNormal,
  getHookedKiteAttachWorld,
  getVoadaModelPhysicsProfile,
  isCutKiteSnagged,
  isSameLineContact,
  measurePolylineSliceLengths,
  RABIOLA_SNAG_CONSTANTS,
  resetCruzoState,
  resetMultiCruzoState,
  resetMultiRabiolaSnagState,
  resetRabiolaSnagState,
  samplePolylineAtParam,
  stepCruzoSystem,
  stepCutKiteGlideFall,
  stepCutKiteLineDrag,
  stepHookedKiteAroundLinePivot,
  stepDetachedPiecesCollisionAndAparo,
  stepMultiCruzoSystem,
  stepMultiRabiolaSnagSystem,
  stepRabiolaPicotadaPair,
  stepRabiolaSnagSystem,
  transferMultiSnagToCutKite,
  transferSnagToCutKite,
  type CapturedDetachedLinePieceEvent,
  type CapturedDetachedRabiolaEvent,
  type ClosestLineMatch,
  type CruzoContactPhase,
  type CruzoContactState,
  type CruzoStepCandidate,
  type CruzoStepResult,
  type CutKiteBambooPokeResult,
  type CutKiteEntityState,
  type CutKiteLineDragResult,
  type CutVoadaSliceEvent,
  type DetachedLinePieceInteractable,
  type DetachedPieceCarrier,
  type DetachedRabiolaPieceInteractable,
  type GrabbableTrailingLineCandidate,
  type GrabbableTrailingLineMatch,
  type LineContactExclusion,
  type MultiCruzoState,
  type MultiRabiolaSnagState,
  type RabiolaPicotadaPairState,
  type RabiolaSnagCandidate,
  type RabiolaSnagResult,
  type RabiolaSnagState,
  type Vec3,
} from './kiteCruzo';
import {
  KITE_CATALOG,
  kiteHasRabiola,
} from './kiteInventory';
import {
  stepBambooCutKiteInteraction,
  type BambooCutKiteInteractionResult,
  type CutKiteBambooCandidate,
} from './bambooPhysics';
import type {
  MarimbaCharacterObstacle,
  MarimbaCutKiteCandidate,
  MarimbaHookSegmentKind,
} from './marimbaPhysics';
import type { BambooPoleSpec } from './shopCatalog';
import {
  BOT_LINE_THREAD_VISUAL_OPTS,
  computeLocalBridleKnot,
  createDelicateThreadMaterial,
  DetachedLinePieceEntity,
  getPlayerReelExitPosition,
  KitePhysicalLine,
  KiteTrailingLine,
  type KiteLineStepParams,
  type LineCruzoPin,
  type LineObstacleContact,
  type MarimbaTrailingLinePin,
  type PowerWireSpan,
} from './kiteLine';
import { computeLineDuelRates, getLineTypeSpec } from './kiteLineTypes';
import { buildBrazilianKite, type BrazilianKiteInstance } from './kiteModel';
import {
  applyObstacleSnagToFlyingKite,
  createInitialKiteState,
  createKiteActionsController,
  evaluateWindFieldAt,
  getPlayerHandPosition,
  KITE_PHYSICS_CONSTANTS,
  launchKite,
  loseKite,
  stepKitePhysics,
  type KiteActionsInterface,
  type KitePhysicsState,
} from './kitePhysics';
import {
  createInitialBotCarretilhaState,
  evaluateBotCarretilhaDecision,
  type BotCarretilhaDecision,
  type BotCarretilhaState,
} from './botCarretilhaAI';
import {
  WorldObstacleSnagIndex,
  type BotObstacleRiskResult,
} from './obstacleSnag';
import { CANAVIAL_BOUNDS } from './pipaoRabioludoLayout';
import {
  DetachedRabiolaEntity,
  KiteRabiola,
  type DetachedTailPieceData,
  type RabiolaSnagPin,
  type RabiolaWindState,
} from './kiteRabiola';
import { getSharedTailCameraZoom } from './TailRenderer';
import {
  buildManualBotActor,
} from './manualNpcVisuals';
import {
  generateBotKiteBundle,
  isPipaoLataoBot,
  pickBotLineId,
} from './botKiteRandomizer';
import type {
  BotCombatIntensity,
  BotPersonality,
  BotPlacementSpec,
  BoxCollider,
  CylinderCollider,
  PlayerState,
  TreeSpec,
} from './types';
import { surfaceHeightAt, terrainHeightAt, type ColliderQueryFn } from './worldLayout';

export const BOT_RESPAWN_COOLDOWN_SEC = 60.0;
export const BOT_LINE_LIMIT_MIN = 300;
export const BOT_LINE_LIMIT_MAX = 500;

export function rollBotMaxLineLength(rng: () => number = Math.random): number {
  const r = Math.max(0, Math.min(0.999999, rng()));
  return BOT_LINE_LIMIT_MIN + Math.round(r * (BOT_LINE_LIMIT_MAX - BOT_LINE_LIMIT_MIN));
}

export type BotAiPhase = 'desbique_calm' | 'desbique_aim' | 'puxao_sweep' | 'reeling';
export type { BotPersonality };
export type BotAiMode =
  | 'patrol'
  | 'hunting_cruzo'
  | 'attacking_cruzo'
  | 'hunting_aparo'
  | 'defending_evade'
  | 'reeling_recover'
  | 'cut_shock';

export interface BotAiOpponentInfo {
  id: string;
  kiteX: number;
  kiteY: number;
  kiteZ: number;
  kiteVx: number;
  kiteVy: number;
  kiteVz: number;
  lineLength: number;
  lineId: string;
  isPulling: boolean;
  tension: number;
  inCruzoWithMe?: boolean;
  bicoAngle?: number;
  desbiqueActive?: boolean;
  playerX?: number;
  playerY?: number;
  playerZ?: number;
}

export interface BotAiAparoTarget {
  cutId: string;
  botId?: string;
  kiteX: number;
  kiteY: number;
  kiteZ: number;
  vx: number;
  vy: number;
  vz: number;
  hookedToPlayer?: boolean;
  hookedToBotId?: string | null;
  hasLanded?: boolean;
  collected?: boolean;
  fromPlayer?: boolean;
}

export type BotCombatSubMode =
  | 'tenteio_lateral'
  | 'puxao_corte'
  | 'soltar_linha'
  | 'recolher_ajuste';

export interface BotCombatStats {
  puxoes: number;
  tenteios: number;
  soltarLinhas: number;
  directionChanges: number;
}

export interface BotCruzoHint {
  contactPoint: Vec3;
  oppLineDir: Vec3;
  selfCutDamage?: number;
  oppCutDamage?: number;
}

export type BotCombatStyle =
  | 'agressivo_cacador'
  | 'defensivo_esquivo'
  | 'tatico_misto';

export const BOT_COMBAT_STYLES: readonly BotCombatStyle[] = [
  'agressivo_cacador',
  'defensivo_esquivo',
  'tatico_misto',
];

export function resolveBotCombatStyle(sim: Pick<BotSimState, 'combatStyle' | 'aiSeed'>): BotCombatStyle {
  if (sim.combatStyle) return sim.combatStyle;
  const idx = Math.abs(Math.floor(sim.aiSeed * 10)) % BOT_COMBAT_STYLES.length;
  const resolved = BOT_COMBAT_STYLES[idx];
  (sim as BotSimState).combatStyle = resolved;
  return resolved;
}

interface BotStyleProfile {
  readonly pullMult: number;
  readonly tenteioMult: number;
  readonly largadaMult: number;
  readonly huntRadiusMult: number;
  readonly proactiveThreatDist: number;
  readonly cruzoEvadeDmgThresh: number;
  readonly cruzoEvadeDmgLead: number;
  readonly cruzoSlackEvade: number;
}

const BOT_STYLE_PROFILES: Record<BotCombatStyle, BotStyleProfile> = {
  agressivo_cacador: {
    pullMult: 1.22,
    tenteioMult: 0.80,
    largadaMult: 0.80,
    huntRadiusMult: 1.18,
    proactiveThreatDist: 1.8,
    cruzoEvadeDmgThresh: 0.60,
    cruzoEvadeDmgLead: 0.16,
    cruzoSlackEvade: 0.24,
  },
  defensivo_esquivo: {
    pullMult: 0.94,
    tenteioMult: 1.12,
    largadaMult: 1.10,
    huntRadiusMult: 0.96,
    proactiveThreatDist: 3.1,
    cruzoEvadeDmgThresh: 0.34,
    cruzoEvadeDmgLead: 0.06,
    cruzoSlackEvade: 0.36,
  },
  tatico_misto: {
    pullMult: 1.05,
    tenteioMult: 0.98,
    largadaMult: 0.98,
    huntRadiusMult: 1.06,
    proactiveThreatDist: 2.4,
    cruzoEvadeDmgThresh: 0.46,
    cruzoEvadeDmgLead: 0.10,
    cruzoSlackEvade: 0.31,
  },
};

function wrapBicoAngleErr(targetAngle: number, currentBicoAngle: number): number {
  let err = targetAngle - currentBicoAngle;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  return err;
}

const _stepChosenOppBase: Vec3 = { x: 0, y: 0, z: 0 };
const _stepChosenOppLinePt: Vec3 = { x: 0, y: 0, z: 0 };
const _stepChosenOppLineDir: Vec3 = { x: 0, y: 0, z: 1 };
const _stepChosenMyLinePt: Vec3 = { x: 0, y: 0, z: 0 };
const _stepNearestThreatLineDir: Vec3 = { x: 0, y: 0, z: 1 };
const _stepAnchorPtScratch: Vec3 = { x: 0, y: 0, z: 0 };
const _stepSegPairScratch: ClosestSegmentPairOut = {
  distSq: 0,
  t1: 0,
  t2: 0,
  c1x: 0,
  c1y: 0,
  c1z: 0,
  c2x: 0,
  c2y: 0,
  c2z: 0,
};

const _stepObstacleRiskScratch: BotObstacleRiskResult = {
  hasRisk: false,
  riskLevel: 0,
  kind: null,
  avoidX: 0,
  avoidY: 1,
  avoidZ: 0,
  linePathRisk: 0,
  nearestDist: Infinity,
};

export interface BotAiEnvironment {
  opponents: readonly BotAiOpponentInfo[];
  cruzoOpponentIds?: ReadonlySet<string>;
  cruzoHintsByBotId?: ReadonlyMap<string, BotCruzoHint>;
  globalCombatIntensity?: BotCombatIntensity;
  rabiolaSnagged?: boolean;
  lineObstacleContact?: LineObstacleContact | null;
  aparoTargets?: readonly BotAiAparoTarget[];
  /** Live observer/local player position for continuous player-to-bot-kite distance awareness. */
  playerPos?: Vec3;
  /** Optional spatial obstacle index for predictive tree/wire/pole/building avoidance. */
  obstacleIndex?: WorldObstacleSnagIndex | null;
}

export const UNIFIED_BOT_PERSONALITY: BotPersonality = 'agressivo';

export const BOT_PERSONALITIES: readonly BotPersonality[] = [
  UNIFIED_BOT_PERSONALITY,
];

export function normalizeBotPersonality(_raw?: BotPersonality | string): BotPersonality {
  return UNIFIED_BOT_PERSONALITY;
}

export type { BotCombatIntensity };

export const BOT_COMBAT_INTENSITIES: readonly BotCombatIntensity[] = [
  'normal',
  'intenso',
  'extremo',
];

export function normalizeBotCombatIntensity(raw?: BotCombatIntensity | string | null): BotCombatIntensity {
  if (raw === 'extremo' || raw === 'intenso' || raw === 'normal') return raw;
  return 'normal';
}

export interface BotCombatIntensityProfile {
  intensity: BotCombatIntensity;
  engageRadius: number;
  cadenceMult: number;
  tenteioRateMult: number;
  lineRateMult: number;
  pullBurstMin: number;
  pullBurstMax: number;
  tenteioBurstMin: number;
  tenteioBurstMax: number;
  largadaBurstMin: number;
  largadaBurstMax: number;
  respawnSpeedMult: number;
}

const COMBAT_INTENSITY_PROFILES: Record<BotCombatIntensity, BotCombatIntensityProfile> = {
  normal: {
    intensity: 'normal',
    engageRadius: 215,
    cadenceMult: 1.0,
    tenteioRateMult: 1.0,
    lineRateMult: 1.0,
    pullBurstMin: 0.34,
    pullBurstMax: 0.62,
    tenteioBurstMin: 0.16,
    tenteioBurstMax: 0.34,
    largadaBurstMin: 0.28,
    largadaBurstMax: 0.56,
    respawnSpeedMult: 1.0,
  },
  intenso: {
    intensity: 'intenso',
    engageRadius: 295,
    cadenceMult: 1.32,
    tenteioRateMult: 1.35,
    lineRateMult: 1.25,
    pullBurstMin: 0.32,
    pullBurstMax: 0.56,
    tenteioBurstMin: 0.13,
    tenteioBurstMax: 0.25,
    largadaBurstMin: 0.22,
    largadaBurstMax: 0.44,
    respawnSpeedMult: 2.5,
  },
  extremo: {
    intensity: 'extremo',
    engageRadius: 380,
    cadenceMult: 1.58,
    tenteioRateMult: 1.62,
    lineRateMult: 1.45,
    pullBurstMin: 0.30,
    pullBurstMax: 0.52,
    tenteioBurstMin: 0.11,
    tenteioBurstMax: 0.21,
    largadaBurstMin: 0.18,
    largadaBurstMax: 0.36,
    respawnSpeedMult: 6.0,
  },
};

export function getBotCombatIntensityProfile(
  intensity?: BotCombatIntensity | string | null,
): BotCombatIntensityProfile {
  return COMBAT_INTENSITY_PROFILES[normalizeBotCombatIntensity(intensity)];
}

export interface BotPreset {
  id: string;
  name: string;
  shirtHex: string;
  shortsHex: string;
  capHex: string;
  skinHex: string;
  homeX: number;
  homeZ: number;
  baseYaw: number;
  modelId: KiteModelId;
  kiteName: string;
  lineId: string;
  targetLineLength: number;
  rabiolaMeters: number;
  customization: KiteCustomizationConfig;
  region?: 'bairro' | 'favela' | 'favela_laje';
}

export interface BotSimState {
  id: string;
  name: string;
  shirtHex: string;
  shortsHex: string;
  capHex: string;
  skinHex: string;
  homeX: number;
  homeZ: number;
  player: PlayerState;
  kite: KitePhysicsState;
  modelId: KiteModelId;
  kiteName: string;
  kiteScale: number;
  lineId: string;
  rabiolaMeters: number;
  initialRabiolaMeters?: number;
  rabiolaPalette: string[];
  customization: KiteCustomizationConfig;
  personality: BotPersonality;
  combatStyle?: BotCombatStyle;
  combatIntensity?: BotCombatIntensity;
  aiMode: BotAiMode;
  aiTargetId: string | null;
  aiPhase: BotAiPhase;
  aiTimer: number;
  aiDuration: number;
  aiSeed: number;
  desiredLineLength: number;
  maxLineLength: number;
  lineStockMeters: number;
  initialLineStockMeters: number;
  spinSign: number;
  walkPhase: number;
  cutCooldown: number; // >0 while waiting to relaunch a fresh kite after being cut
  cutReactionTimer: number; // >0 shock animation looking at severed kite before reeling stub
  picotadaReactionTimer: number; // >0 brief surprise reaction when bot's rabiola is picotada
  kiteSerial: number;
  region: 'bairro' | 'favela' | 'favela_laje';
  carretilhaVariantId: string;
  homeY?: number;
  isRooftop?: boolean;
  isManualBot?: boolean;
  launchDelay?: number;
  launchPhaseActive?: boolean;
  launchProgress?: number;
  placementSpec?: BotPlacementSpec;
  reactionDelayTimer?: number;
  cachedDecisionPull?: boolean;
  cachedDecisionSpin?: boolean;
  cachedDecisionSide?: number;
  aiManeuver?: 'descarregar' | 'tenteio_carve' | 'puxao_diagonal' | 'largada';
  aiManeuverTimer?: number;
  aiManeuverDuration?: number;
  aiTargetBicoAngle?: number;
  tenteioDir?: -1 | 1;
  combatSubMode?: BotCombatSubMode;
  combatTimer?: number;
  combatDuration?: number;
  combatTargetSide?: -1 | 1;
  combatTargetTilt?: number;
  combatCycleCount?: number;
  combatActions?: KiteActionsInterface;
  combatStats?: BotCombatStats;
  lastGroundBelowKite?: number;
  lastGroundKiteX?: number;
  lastGroundKiteZ?: number;
  lastPlayerGroundX?: number;
  lastPlayerGroundZ?: number;
  lastPlayerGroundY?: number;
  pendingDesbiqueAudio?: boolean;
  desbiqueAudioCooldown?: number;
  lataoPhase?: 'soltar_linha' | 'relogio_combate';
  lataoPlannedLineLength?: number;
  lataoPhaseTime?: number;
  lataoRelogioTargetLen?: number;
  lataoStyle?: 'cortador_baixo' | 'puxador_cruzado' | 'tenteador_misto';
  lataoActionMode?: 'relogio' | 'puxao_forte' | 'tenteio_lateral' | 'soltar_controle';
  lataoActionTimer?: number;
  lataoActionDuration?: number;
  lataoSide?: -1 | 1;
  lataoTargetTilt?: number;
  lataoCanavialTargetX?: number;
  lataoCanavialTargetZ?: number;
  pendingWireSnap?: boolean;
  carretilhaAI?: BotCarretilhaState;
  combatStallTimer?: number;
  combatBestSegDist?: number;
  combatStrategyMode?: 'attack' | 'reposition' | 'defend';
}

function makeBotCustomConfig(
  modelId: KiteModelId,
  opts: {
    useClassicSilk: boolean;
    silkBaseColor: string;
    accentColor?: string;
    secondaryColor?: string;
  },
): KiteCustomizationConfig {
  const cfg = createDefaultCustomizationForModel(modelId);
  cfg.useClassicSilk = opts.useClassicSilk;
  cfg.silkBaseColor = opts.silkBaseColor;
  if (!opts.useClassicSilk && opts.accentColor) {
    cfg.shapes = [
      {
        id: 'bot-band',
        kind: 'band',
        color: opts.accentColor,
        x: 0,
        y: 0.25,
        scale: 1,
        width: 2.0,
        height: 0.48,
        rotationDeg: 0,
      },
      {
        id: 'bot-diamond',
        kind: 'diamond',
        color: opts.secondaryColor ?? '#ffffff',
        x: 0,
        y: -0.1,
        scale: 0.85,
        width: 0.65,
        height: 0.65,
        rotationDeg: 0,
      },
    ];
  }
  return cfg;
}

export const BOT_PRESETS: BotPreset[] = [
  // === CORE BAIRRO BOTS (LARGE SQUARE COMBAT PIPÕES WITH SMALL BICO & LONG RABIOLÃO) ===
  {
    id: 'bot-juninho',
    name: 'Juninho',
    shirtHex: '#f59e0b',
    shortsHex: '#1e293b',
    capHex: '#dc2626',
    skinHex: '#c68b5e',
    homeX: 11.5,
    homeZ: 27.5,
    baseYaw: 0.05,
    modelId: 'tradicional',
    kiteName: 'Pipão do Juninho',
    lineId: 'linha-comum',
    targetLineLength: 92.0,
    rabiolaMeters: 48,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#e64005',
      accentColor: '#facc15',
      secondaryColor: '#ffffff',
    }),
  },
  {
    id: 'bot-biel',
    name: 'Biel',
    shirtHex: '#0ea5e9',
    shortsHex: '#334155',
    capHex: '#facc15',
    skinHex: '#8d5a3b',
    homeX: -6.0,
    homeZ: 25.5,
    baseYaw: -0.06,
    modelId: 'tradicional',
    kiteName: 'Pipão do Biel',
    lineId: 'linha-comum',
    targetLineLength: 85.0,
    rabiolaMeters: 52,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#0ea5e9',
      accentColor: '#ffffff',
      secondaryColor: '#1e293b',
    }),
  },
  {
    id: 'bot-zequinha',
    name: 'Zequinha',
    shirtHex: '#22c55e',
    shortsHex: '#0f172a',
    capHex: '#0284c7',
    skinHex: '#d9a47c',
    homeX: -4.5,
    homeZ: -6.5,
    baseYaw: 0.08,
    modelId: 'tradicional',
    kiteName: 'Pipão Verde do Zequinha',
    lineId: 'linha-pura-55',
    targetLineLength: 118.0,
    rabiolaMeters: 56,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#16a34a',
      accentColor: '#facc15',
      secondaryColor: '#ffffff',
    }),
  },
  {
    id: 'bot-pedrinho',
    name: 'Pedrinho',
    shirtHex: '#ef4444',
    shortsHex: '#1e3a8a',
    capHex: '#f8fafc',
    skinHex: '#b87d52',
    homeX: 9.0,
    homeZ: -8.5,
    baseYaw: -0.08,
    modelId: 'tradicional',
    kiteName: 'Pipão Clássico do Pedrinho',
    lineId: 'linha-encerada',
    targetLineLength: 135.0,
    rabiolaMeters: 58,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#d4d024',
      accentColor: '#ef4444',
      secondaryColor: '#7c3aed',
    }),
  },

  // === EXPANDED BAIRRO PARKS & AVENUES ===
  {
    id: 'bot-cauanzinho',
    name: 'Cauanzinho',
    shirtHex: '#8b5cf6',
    shortsHex: '#0f172a',
    capHex: '#f97316',
    skinHex: '#9c6744',
    homeX: -42.0,
    homeZ: 84.0,
    baseYaw: 0.14,
    modelId: 'tradicional',
    kiteName: 'Pipão Roxo do Cauanzinho',
    lineId: 'linha-encerada',
    targetLineLength: 175.0,
    rabiolaMeters: 60,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#7c3aed',
      accentColor: '#facc15',
      secondaryColor: '#ffffff',
    }),
  },
  {
    id: 'bot-luan',
    name: 'Luan',
    shirtHex: '#10b981',
    shortsHex: '#1e293b',
    capHex: '#1e40af',
    skinHex: '#d49d75',
    homeX: -34.0,
    homeZ: 89.0,
    baseYaw: -0.15,
    modelId: 'tradicional',
    kiteName: 'Pipão Azul do Luan',
    lineId: 'linha-pura-55',
    targetLineLength: 195.0,
    rabiolaMeters: 54,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#0284c7',
      accentColor: '#ffffff',
      secondaryColor: '#facc15',
    }),
  },
  {
    id: 'bot-renatinho',
    name: 'Renatinho',
    shirtHex: '#dc2626',
    shortsHex: '#1e293b',
    capHex: '#f8fafc',
    skinHex: '#c08256',
    homeX: 46.5,
    homeZ: 82.0,
    baseYaw: 0.12,
    modelId: 'tradicional',
    kiteName: 'Pipão do Renatinho',
    lineId: 'linha-chilena',
    targetLineLength: 235.0,
    rabiolaMeters: 64,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#dc2626',
      accentColor: '#fde047',
      secondaryColor: '#1e293b',
    }),
  },
  {
    id: 'bot-thierry',
    name: 'Thierry',
    shirtHex: '#eab308',
    shortsHex: '#1e3a8a',
    capHex: '#dc2626',
    skinHex: '#7d4b2d',
    homeX: 54.0,
    homeZ: 87.5,
    baseYaw: -0.16,
    modelId: 'tradicional',
    kiteName: 'Pipão do Thierry',
    lineId: 'linha-encerada',
    targetLineLength: 215.0,
    rabiolaMeters: 50,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#16a34a',
      accentColor: '#facc15',
      secondaryColor: '#ffffff',
    }),
  },
  {
    id: 'bot-gustavo',
    name: 'Gustavo',
    shirtHex: '#3b82f6',
    shortsHex: '#334155',
    capHex: '#ef4444',
    skinHex: '#cfa07a',
    homeX: -88.5,
    homeZ: -12.0,
    baseYaw: 0.05,
    modelId: 'tradicional',
    kiteName: 'Pipão do Gustavo',
    lineId: 'linha-pura-55',
    targetLineLength: 280.0,
    rabiolaMeters: 62,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#2563eb',
      accentColor: '#f8fafc',
      secondaryColor: '#ef4444',
    }),
  },
  {
    id: 'bot-mateus',
    name: 'Mateus',
    shirtHex: '#f97316',
    shortsHex: '#0f172a',
    capHex: '#facc15',
    skinHex: '#a76e47',
    homeX: 4.0,
    homeZ: 129.0,
    baseYaw: 0.02,
    modelId: 'tradicional',
    kiteName: 'Pipão do Mateus',
    lineId: 'linha-chilena',
    targetLineLength: 340.0,
    rabiolaMeters: 68,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#0ea5e9',
      accentColor: '#ffffff',
      secondaryColor: '#ef4444',
    }),
  },

  // === FAVELA ENTRANCE PLAZA & HILLSIDE STREETS ===
  {
    id: 'bot-menorzera',
    name: 'Menorzera',
    shirtHex: '#dc2626',
    shortsHex: '#0f172a',
    capHex: '#f8fafc',
    skinHex: '#8d5a3b',
    homeX: -4.5,
    homeZ: -241.0,
    baseYaw: 0.12,
    modelId: 'tradicional',
    kiteName: 'Pipão da Laje do Menorzera',
    lineId: 'linha-chilena',
    targetLineLength: 185.0,
    rabiolaMeters: 66,
    region: 'favela',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#ef4444',
      accentColor: '#facc15',
      secondaryColor: '#0f172a',
    }),
  },
  {
    id: 'bot-vitinho',
    name: 'Vitinho',
    shirtHex: '#0284c7',
    shortsHex: '#1e293b',
    capHex: '#eab308',
    skinHex: '#c68b5e',
    homeX: 6.0,
    homeZ: -245.5,
    baseYaw: -0.14,
    modelId: 'tradicional',
    kiteName: 'Pipão do Vitinho',
    lineId: 'linha-encerada',
    targetLineLength: 210.0,
    rabiolaMeters: 54,
    region: 'favela',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#ea580c',
      accentColor: '#ffffff',
      secondaryColor: '#111827',
    }),
  },
  {
    id: 'bot-ryan',
    name: 'Ryan',
    shirtHex: '#16a34a',
    shortsHex: '#1e293b',
    capHex: '#ffffff',
    skinHex: '#b37a52',
    homeX: 11.5,
    homeZ: -296.0,
    baseYaw: 0.04,
    modelId: 'tradicional',
    kiteName: 'Pipão do Ryan',
    lineId: 'linha-pura-55',
    targetLineLength: 265.0,
    rabiolaMeters: 58,
    region: 'favela',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#10b981',
      accentColor: '#111827',
      secondaryColor: '#facc15',
    }),
  },
  {
    id: 'bot-paulinho',
    name: 'Paulinho',
    shirtHex: '#f59e0b',
    shortsHex: '#0f172a',
    capHex: '#dc2626',
    skinHex: '#d9a47c',
    homeX: -18.5,
    homeZ: -342.0,
    baseYaw: -0.05,
    modelId: 'tradicional',
    kiteName: 'Pipão do Paulinho',
    lineId: 'linha-chilena',
    targetLineLength: 315.0,
    rabiolaMeters: 70,
    region: 'favela',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#facc15',
      accentColor: '#111827',
      secondaryColor: '#ef4444',
    }),
  },

  // === BOTS EMPINANDO PIPÃO NO ALTO DAS LAJES DA FAVELA ===
  {
    id: 'bot-dudu-laje',
    name: 'Dudu da Laje',
    shirtHex: '#facc15',
    shortsHex: '#1e293b',
    capHex: '#0284c7',
    skinHex: '#8d5a3b',
    homeX: -11.0,
    homeZ: -268.0, // favela-laje-0
    baseYaw: 0.1,
    modelId: 'tradicional',
    kiteName: 'Pipão do Dudu',
    lineId: 'linha-chilena',
    targetLineLength: 225.0,
    rabiolaMeters: 62,
    region: 'favela_laje',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#f59e0b',
      accentColor: '#1e293b',
      secondaryColor: '#ffffff',
    }),
  },
  {
    id: 'bot-kauan-laje',
    name: 'Kauan da Laje',
    shirtHex: '#a855f7',
    shortsHex: '#0f172a',
    capHex: '#facc15',
    skinHex: '#c68b5e',
    homeX: 34.5,
    homeZ: -268.0, // favela-laje-1
    baseYaw: -0.1,
    modelId: 'tradicional',
    kiteName: 'Pipão do Kauan',
    lineId: 'linha-encerada',
    targetLineLength: 255.0,
    rabiolaMeters: 56,
    region: 'favela_laje',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#7c3aed',
      accentColor: '#facc15',
      secondaryColor: '#ffffff',
    }),
  },
  {
    id: 'bot-igor-laje',
    name: 'Igor da Laje',
    shirtHex: '#1d4ed8',
    shortsHex: '#1e3a8a',
    capHex: '#ef4444',
    skinHex: '#a66e46',
    homeX: -14.0,
    homeZ: -324.0, // favela-laje-4
    baseYaw: 0.06,
    modelId: 'tradicional',
    kiteName: 'Pipão do Igor',
    lineId: 'linha-chilena',
    targetLineLength: 310.0,
    rabiolaMeters: 68,
    region: 'favela_laje',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#1d4ed8',
      accentColor: '#ffffff',
      secondaryColor: '#eab308',
    }),
  },
  {
    id: 'bot-erick-laje',
    name: 'Erick do Alto',
    shirtHex: '#ea580c',
    shortsHex: '#0f172a',
    capHex: '#f8fafc',
    skinHex: '#d49d75',
    homeX: 4.0,
    homeZ: -378.0, // favela-laje-9
    baseYaw: 0.0,
    modelId: 'tradicional',
    kiteName: 'Pipão do Erick',
    lineId: 'linha-encerada',
    targetLineLength: 385.0,
    rabiolaMeters: 72,
    region: 'favela_laje',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#facc15',
      accentColor: '#dc2626',
      secondaryColor: '#111827',
    }),
  },

  // === EXPANDED OUTER BAIRRO FIELDS & PLAZAS ===
  {
    id: 'bot-marquinhos-sul',
    name: 'Marquinhos',
    shirtHex: '#2563eb',
    shortsHex: '#0f172a',
    capHex: '#facc15',
    skinHex: '#b37a52',
    homeX: -42.0,
    homeZ: 234.0,
    baseYaw: 0.08,
    modelId: 'tradicional',
    kiteName: 'Pipão do Marquinhos',
    lineId: 'linha-encerada',
    targetLineLength: 260.0,
    rabiolaMeters: 60,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#2563eb',
      accentColor: '#facc15',
      secondaryColor: '#ffffff',
    }),
  },
  {
    id: 'bot-netinho-leste',
    name: 'Netinho',
    shirtHex: '#16a34a',
    shortsHex: '#1e293b',
    capHex: '#ffffff',
    skinHex: '#c68b5e',
    homeX: 196.0,
    homeZ: 82.0,
    baseYaw: -0.1,
    modelId: 'tradicional',
    kiteName: 'Pipão do Netinho',
    lineId: 'linha-chilena',
    targetLineLength: 295.0,
    rabiolaMeters: 66,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#15803d',
      accentColor: '#f8fafc',
      secondaryColor: '#111827',
    }),
  },
  {
    id: 'bot-igor-oeste',
    name: 'Fabinho',
    shirtHex: '#ef4444',
    shortsHex: '#0f172a',
    capHex: '#38bdf8',
    skinHex: '#8d5a3b',
    homeX: -188.0,
    homeZ: -12.0,
    baseYaw: 0.11,
    modelId: 'tradicional',
    kiteName: 'Pipão do Fabinho',
    lineId: 'linha-pura-55',
    targetLineLength: 245.0,
    rabiolaMeters: 54,
    region: 'bairro',
    customization: makeBotCustomConfig('tradicional', {
      useClassicSilk: false,
      silkBaseColor: '#dc2626',
      accentColor: '#38bdf8',
      secondaryColor: '#ffffff',
    }),
  },
];

export interface BotKiteVariantSpec {
  modelId: KiteModelId;
  kiteName: string;
  kiteScale: number;
  lineId: string;
  rabiolaMeters: number;
  rabiolaPalette: string[];
  customization: KiteCustomizationConfig;
}

const ALL_BOT_MODELS: readonly KiteModelId[] = [
  'raia',
  'raia_veloster',
  'peixinho',
  'flechinha',
  'tradicional',
];

const BOT_MODEL_DISPLAY_NAMES: Record<KiteModelId, string> = {
  raia: 'Raia',
  raia_veloster: 'Raia Veloster',
  peixinho: 'Peixinho',
  flechinha: 'Flechinha',
  tradicional: 'Pipa',
};

export function pickNextBotKiteSpec(
  botName: string,
  prevModelId: KiteModelId,
  activeOtherModels: readonly KiteModelId[] = [],
  rng: () => number = Math.random,
  placementSpec?: BotPlacementSpec,
  usedSignatures?: Set<string>,
): BotKiteVariantSpec {
  void activeOtherModels;
  const pipaoLatao = isPipaoLataoBot(placementSpec);
  const isCanavial = Boolean(
    placementSpec &&
      classifyEntityToMapZone(placementSpec.x, placementSpec.z, placementSpec.id) ===
        'pipao_rabioludo',
  );
  const allowRandomModel = !pipaoLatao && !isCanavial && placementSpec?.randomModel === true;
  const forcedModelId: KiteModelId | undefined =
    pipaoLatao || isCanavial
      ? 'tradicional'
      : !placementSpec
      ? prevModelId
      : !allowRandomModel && placementSpec.modelId
      ? placementSpec.modelId
      : undefined;

  const bundle = generateBotKiteBundle({
    spec: placementSpec,
    mapId: isCanavial ? 'pipao_rabioludo' : undefined,
    forcedModelId,
    avoidModelId: allowRandomModel ? prevModelId : undefined,
    usedSignatures,
    rng,
  });

  const displayName = pipaoLatao
    ? 'Pipão Latão'
    : bundle.category === 'pipao'
    ? 'Pipão'
    : bundle.category === 'tradicional'
    ? 'Pipa Tradicional'
    : BOT_MODEL_DISPLAY_NAMES[bundle.modelId];

  return {
    modelId: bundle.modelId,
    kiteName: `${displayName} do ${botName}`,
    kiteScale: bundle.kiteScale,
    lineId: bundle.lineId,
    rabiolaMeters: bundle.rabiolaMeters,
    rabiolaPalette: [...bundle.rabiolaPalette],
    customization: bundle.customization,
  };
}

function createBotPlayer(preset: BotPreset): PlayerState {
  const y = surfaceHeightAt(preset.homeX, preset.homeZ);
  return {
    x: preset.homeX,
    y,
    z: preset.homeZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI + preset.baseYaw,
    pitch: 0.35,
    isGrounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };
}

function hashPlacementId(id: string, fallbackIdx: number): number {
  let h = 2166136261 ^ (fallbackIdx + 1);
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolvePlacementKiteName(spec: BotPlacementSpec, resolvedModelId: KiteModelId): string {
  if (isPipaoLataoBot(spec)) {
    return spec.kiteName?.trim() || `Pipão Latão do ${spec.name}`;
  }
  const expectedPrefix = BOT_MODEL_DISPLAY_NAMES[resolvedModelId];
  if (spec.randomModel) {
    return `${expectedPrefix} do ${spec.name}`;
  }
  const raw = spec.kiteName?.trim() || `${expectedPrefix} do ${spec.name}`;
  const lower = raw.toLowerCase();
  const mentionsOtherModel = ALL_BOT_MODELS.some(
    (m) => m !== resolvedModelId && lower.includes(BOT_MODEL_DISPLAY_NAMES[m].toLowerCase()),
  );
  if (mentionsOtherModel) {
    return `${expectedPrefix} do ${spec.name}`;
  }
  return raw;
}

const BOT_LINE_BY_MODEL: Record<KiteModelId, string[]> = {
  flechinha: ['linha-comum', 'linha-pura-55'],
  peixinho: ['linha-comum', 'linha-encerada'],
  raia: ['linha-pura-55', 'linha-encerada'],
  raia_veloster: ['linha-pura-55', 'linha-encerada'],
  tradicional: ['linha-encerada', 'linha-pura-55', 'linha-chilena'],
};

/**
 * Builds autonomous BotSimStates strictly from editor-placed BotPlacementSpec entries.
 * Bots begin stowed and execute a staggered real launch animation into the wind.
 */
export function createBotSimsFromPlacements(
  placements: readonly BotPlacementSpec[],
  rng: () => number = Math.random,
): BotSimState[] {
  const usedSignatures = new Set<string>();
  const groupStyleOffset =
    placements.length > 0 ? hashPlacementId(placements[0].id, 0) % BOT_COMBAT_STYLES.length : 0;
  return placements.map((spec, idx) => {
    const hash = hashPlacementId(spec.id, idx);
    const groundY = surfaceHeightAt(spec.x, spec.z);
    const terrainY = terrainHeightAt(spec.x, spec.z);
    const homeY = spec.baseY ?? groundY;
    const isRooftop = Math.abs(homeY - terrainY) > 1.1;
    const player: PlayerState = {
      x: spec.x,
      y: homeY,
      z: spec.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: spec.rotationY,
      pitch: 0.35,
      isGrounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      walkDistance: 0,
      isSprinting: false,
    };

    const isCanavialSpec =
      classifyEntityToMapZone(spec.x, spec.z, spec.id) === 'pipao_rabioludo';
    const effectiveSpec: BotPlacementSpec = isCanavialSpec
      ? {
          ...spec,
          modelId: 'tradicional',
          randomModel: false,
        }
      : spec;

    const bundle = generateBotKiteBundle({
      spec: effectiveSpec,
      mapId: isCanavialSpec ? 'pipao_rabioludo' : undefined,
      usedSignatures,
      rng,
    });
    const resolvedModelId = bundle.modelId;
    const pipaoLatao = isPipaoLataoBot(effectiveSpec);

    const kite = createInitialKiteState(player);
    kite.mode = 'stowed';
    kite.lineLength = 10.5;
    kite.targetLineLength = 10.5;
    kite.desbiqueSide = idx % 2 === 0 ? 1 : -1;

    const inCanavialCorridor = pipaoLatao && isInPipaoCanavialZone(spec.x, spec.z);
    const aiSeed = (idx + 1) * 1.73 + (hash % 17) * 0.19;
    const lataoPlan = pipaoLatao
      ? computePipaoLataoPlan(spec.x, spec.z, spec, aiSeed, 1, hash, rng)
      : null;

    const maxLineLength = lataoPlan ? lataoPlan.maxLineLength : rollBotMaxLineLength(rng);
    const desiredLineLength = lataoPlan
      ? Math.min(maxLineLength, lataoPlan.plannedLineLength)
      : Math.min(maxLineLength, Math.max(45, spec.targetLineLength ?? 95));
    const lineId = spec.lineId ?? bundle.lineId ?? pickBotLineId(rng);
    const rabiolaMeters = bundle.rabiolaMeters;
    const initRabMeters = kiteHasRabiola(resolvedModelId) ? rabiolaMeters : 0;
    kite.initialRabiolaMeters = initRabMeters;
    kite.rabiolaMeters = initRabMeters;
    const region: BotSimState['region'] = isRooftop
      ? 'favela_laje'
      : spec.z < -25
      ? 'favela'
      : 'bairro';

    return {
      id: spec.id,
      name: spec.name,
      shirtHex: spec.shirtHex,
      shortsHex: spec.shortsHex,
      capHex: spec.capHex,
      skinHex: spec.skinHex,
      homeX: spec.x,
      homeZ: spec.z,
      homeY,
      isRooftop,
      isManualBot: true,
      launchDelay: 0.08 + ((idx * 0.37) % 1.35),
      launchPhaseActive: false,
      launchProgress: 0,
      placementSpec: effectiveSpec,
      player,
      kite,
      modelId: resolvedModelId,
      kiteName: resolvePlacementKiteName(effectiveSpec, resolvedModelId),
      kiteScale: bundle.kiteScale,
      lineId,
      rabiolaMeters,
      initialRabiolaMeters: initRabMeters,
      rabiolaPalette: [...bundle.rabiolaPalette],
      customization: bundle.customization,
      aiPhase: idx % 2 === 0 ? 'puxao_sweep' : 'desbique_calm',
      personality: normalizeBotPersonality(spec.personality),
      combatStyle:
        placements.length >= 3
          ? BOT_COMBAT_STYLES[(idx + groupStyleOffset) % BOT_COMBAT_STYLES.length]
          : BOT_COMBAT_STYLES[(idx + (hash % 3)) % BOT_COMBAT_STYLES.length],
      combatIntensity: normalizeBotCombatIntensity(spec.combatIntensity),
      aiMode: 'patrol',
      aiTargetId: null,
      aiTimer: (idx * 0.41) % 1.2,
      aiDuration: 1.3 + ((hash % 7) * 0.25),
      aiSeed,
      desiredLineLength,
      maxLineLength,
      lineStockMeters: maxLineLength,
      initialLineStockMeters: maxLineLength,
      spinSign: idx % 2 === 0 ? 1 : -1,
      walkPhase: idx * 1.4,
      cutCooldown: 0,
      cutReactionTimer: 0,
      picotadaReactionTimer: 0,
      kiteSerial: 1,
      region,
      carretilhaVariantId: spec.carretilhaVariantId ?? pickBotCarretilhaVariant(rng).id,
      aiManeuver: 'descarregar',
      aiManeuverTimer: 0,
      aiManeuverDuration: 1.8 + (hash % 5) * 0.35,
      tenteioDir: idx % 2 === 0 ? 1 : -1,
      aiTargetBicoAngle: (idx % 2 === 0 ? 1 : -1) * 0.58,
      combatSubMode: 'tenteio_lateral',
      combatTimer: 0,
      combatDuration: 0.2,
      combatTargetSide: idx % 2 === 0 ? 1 : -1,
      combatTargetTilt: (idx % 2 === 0 ? 1 : -1) * 0.72,
      combatCycleCount: idx,
      combatActions: createKiteActionsController(kite, resolvedModelId),
      combatStats: {
        puxoes: 0,
        tenteios: 0,
        soltarLinhas: 0,
        directionChanges: 0,
      },
      ...(lataoPlan
        ? {
            lataoPhase: 'soltar_linha' as const,
            lataoPlannedLineLength: lataoPlan.plannedLineLength,
            lataoPhaseTime: 0,
            lataoRelogioTargetLen: inCanavialCorridor
              ? Math.max(450, Math.round(lataoPlan.plannedLineLength * 0.78))
              : Math.max(52, Math.round(lataoPlan.plannedLineLength * 0.78)),
            lataoStyle: lataoPlan.style,
            lataoActionMode: 'soltar_controle' as const,
            lataoActionTimer: 0,
            lataoActionDuration: 1.6,
            lataoSide: (idx % 2 === 0 ? 1 : -1) as -1 | 1,
            lataoTargetTilt: (idx % 2 === 0 ? 1 : -1) * 0.85,
            lataoCanavialTargetX: lataoPlan.canavialTargetX,
            lataoCanavialTargetZ: lataoPlan.canavialTargetZ,
          }
        : {}),
      carretilhaAI: createInitialBotCarretilhaState(desiredLineLength),
    };
  });
}

export function createInitialBotSims(rng: () => number = Math.random): BotSimState[] {
  const usedSignatures = new Set<string>();
  return BOT_PRESETS.map((preset, idx) => {
    const player = createBotPlayer(preset);
    const kite = createInitialKiteState(player);
    const maxLineLength = rollBotMaxLineLength(rng);
    const initialLen = Math.min(maxLineLength, preset.targetLineLength);
    kite.maxLineLength = maxLineLength;
    kite.lineLength = initialLen;
    kite.targetLineLength = initialLen;
    kite.desbiqueSide = idx % 2 === 0 ? 1 : -1;

    // Place initial bot kites downwind (+Z, Favela -> Bairro) high and far at natural ~42-52 deg flight angle
    const hand = getPlayerHandPosition(player);
    const elevAngle = 0.74 + (idx % 4) * 0.045;
    const lateralAngle = preset.baseYaw * 1.4;
    const horizDist = Math.cos(elevAngle) * initialLen * 0.94;
    kite.x = hand.x + Math.sin(lateralAngle) * horizDist;
    kite.y = hand.y + Math.sin(elevAngle) * initialLen * 0.94;
    kite.z = hand.z + Math.cos(lateralAngle) * horizDist;
    kite.vx = 0.4;
    kite.vy = 0.6;
    kite.vz = 1.8;

    const bundle = generateBotKiteBundle({
      forcedModelId: 'tradicional',
      usedSignatures,
      rng,
    });

    const initRabMeters = kiteHasRabiola(bundle.modelId) ? bundle.rabiolaMeters : 0;
    kite.initialRabiolaMeters = initRabMeters;
    kite.rabiolaMeters = initRabMeters;

    const sim: BotSimState = {
      id: preset.id,
      name: preset.name,
      shirtHex: preset.shirtHex,
      shortsHex: preset.shortsHex,
      capHex: preset.capHex,
      skinHex: preset.skinHex,
      homeX: preset.homeX,
      homeZ: preset.homeZ,
      player,
      kite,
      modelId: bundle.modelId,
      kiteName: preset.kiteName,
      kiteScale: bundle.kiteScale,
      lineId: bundle.lineId || preset.lineId,
      rabiolaMeters: bundle.rabiolaMeters,
      initialRabiolaMeters: initRabMeters,
      rabiolaPalette: [...bundle.rabiolaPalette],
      customization: bundle.customization,
      aiPhase: idx % 2 === 0 ? 'desbique_calm' : 'desbique_aim',
      personality: UNIFIED_BOT_PERSONALITY,
      combatStyle: BOT_COMBAT_STYLES[idx % BOT_COMBAT_STYLES.length],
      combatIntensity: 'normal',
      aiMode: 'patrol',
      aiTargetId: null,
      aiTimer: 0,
      aiDuration: 1.4 + (idx % 5) * 0.45,
      aiSeed: (idx + 1) * 1.73,
      desiredLineLength: Math.min(maxLineLength, preset.targetLineLength),
      maxLineLength,
      lineStockMeters: maxLineLength,
      initialLineStockMeters: maxLineLength,
      spinSign: idx % 2 === 0 ? 1 : -1,
      walkPhase: idx * 1.4,
      cutCooldown: 0,
      cutReactionTimer: 0,
      picotadaReactionTimer: 0,
      kiteSerial: 1,
      region: preset.region ?? 'bairro',
      carretilhaVariantId: pickBotCarretilhaVariant(rng).id,
      combatSubMode: 'tenteio_lateral',
      combatTimer: 0,
      combatDuration: 0.22,
      combatTargetSide: idx % 2 === 0 ? 1 : -1,
      combatTargetTilt: (idx % 2 === 0 ? 1 : -1) * 0.72,
      combatCycleCount: idx,
      combatActions: createKiteActionsController(kite, bundle.modelId),
      combatStats: {
        puxoes: 0,
        tenteios: 0,
        soltarLinhas: 0,
        directionChanges: 0,
      },
      carretilhaAI: createInitialBotCarretilhaState(Math.min(maxLineLength, preset.targetLineLength)),
    };

    // Pre-step 60 ticks so bot kites start aloft naturally at varied heights & positions
    for (let i = 0; i < 60; i++) {
      stepBotSim(sim, i * 0.03, 0.03, false, surfaceHeightAt, [], rng);
    }
    // Start bots neutral without residual warmup slack so initial duel pulls engage immediately
    sim.kite.letOutSlack = 0;

    return sim;
  });
}

function nextPhase(sim: BotSimState, inCruzo: boolean, elapsedTime: number): void {
  const wave = Math.sin(elapsedTime * 2.1 + sim.aiSeed);
  if (inCruzo) {
    if (sim.aiPhase === 'puxao_sweep') {
      sim.aiPhase = 'desbique_aim';
      sim.aiDuration = 0.45 + Math.abs(wave) * 0.45;
    } else {
      sim.aiPhase = 'puxao_sweep';
      sim.aiDuration = 0.4 + Math.abs(wave) * 0.45;
      sim.kite.desbiqueSide = wave >= 0 ? 1 : -1;
    }
    sim.aiTimer = 0;
    return;
  }

  switch (sim.aiPhase) {
    case 'desbique_calm':
      sim.aiPhase = 'desbique_aim';
      sim.aiDuration = 0.65 + Math.abs(wave) * 0.65;
      sim.spinSign = wave >= 0 ? 1 : -1;
      sim.kite.desbiqueSide = sim.spinSign;
      break;
    case 'desbique_aim':
      sim.aiPhase = 'puxao_sweep';
      sim.aiDuration = 0.35 + Math.abs(wave) * 0.42;
      break;
    case 'puxao_sweep':
      sim.aiPhase = Math.abs(wave) > 0.62 ? 'reeling' : 'desbique_calm';
      sim.aiDuration = sim.aiPhase === 'reeling' ? 0.9 + Math.abs(wave) * 0.6 : 1.5 + Math.abs(wave) * 1.1;
      break;
    case 'reeling':
      sim.aiPhase = 'desbique_calm';
      sim.aiDuration = 1.4 + Math.abs(wave) * 0.9;
      break;
  }
  sim.aiTimer = 0;
}

function computeSafeDownwindYaw(sim: BotSimState): number {
  const wind = evaluateWindFieldAt(sim.homeX, sim.homeZ, 0);
  const spread = Math.sin(sim.aiSeed * 2.3) * 0.22;
  return Math.atan2(-wind.windX, -wind.windZ) + spread;
}

function advanceBotPatrolManeuver(sim: BotSimState, elapsedTime: number): void {
  const wave = Math.sin(elapsedTime * 1.73 + sim.aiSeed * 2.1);
  const wave2 = Math.cos(elapsedTime * 0.91 + sim.aiSeed * 3.7);
  const prev = sim.aiManeuver ?? 'descarregar';
  const curDir: -1 | 1 = sim.tenteioDir ?? (sim.spinSign >= 0 ? 1 : -1);

  if (prev === 'descarregar') {
    sim.aiManeuver = 'tenteio_carve';
    sim.aiManeuverDuration = 1.6 + Math.abs(wave) * 1.4;
    sim.tenteioDir = (wave >= 0 ? 1 : -1) as -1 | 1;
    sim.aiTargetBicoAngle = sim.tenteioDir * (0.58 + Math.abs(wave2) * 0.36);
  } else if (prev === 'tenteio_carve') {
    if (wave2 > -0.22) {
      sim.aiManeuver = 'puxao_diagonal';
      sim.aiManeuverDuration = 0.72 + Math.abs(wave) * 0.68;
      sim.tenteioDir = (curDir * -1) as -1 | 1;
      sim.aiTargetBicoAngle = sim.tenteioDir * (0.52 + Math.abs(wave2) * 0.38);
    } else {
      sim.aiManeuver = 'largada';
      sim.aiManeuverDuration = 1.25 + Math.abs(wave) * 1.1;
      sim.aiTargetBicoAngle = curDir * 0.42;
    }
  } else if (prev === 'puxao_diagonal') {
    sim.aiManeuver = wave > 0.15 ? 'largada' : 'tenteio_carve';
    sim.aiManeuverDuration =
      sim.aiManeuver === 'largada' ? 1.3 + Math.abs(wave2) * 1.2 : 1.7 + Math.abs(wave) * 1.2;
    sim.tenteioDir = (curDir * -1) as -1 | 1;
    sim.aiTargetBicoAngle = sim.tenteioDir * (0.62 + Math.abs(wave2) * 0.34);
  } else {
    // largada -> switch between descarregar / tenteio_carve and vary line length smoothly
    sim.aiManeuver = sim.kite.lineLength < sim.desiredLineLength - 12 ? 'descarregar' : 'tenteio_carve';
    sim.aiManeuverDuration = 1.6 + Math.abs(wave) * 1.5;
    sim.tenteioDir = (wave >= 0 ? 1 : -1) as -1 | 1;
    sim.aiTargetBicoAngle = sim.tenteioDir * (0.54 + Math.abs(wave2) * 0.35);

    const minExplore = 58;
    const maxExplore = Math.min(sim.maxLineLength, 250);
    if (maxExplore > minExplore + 12) {
      const targetFrac = 0.5 + 0.45 * Math.sin(elapsedTime * 0.27 + sim.aiSeed * 1.9);
      sim.desiredLineLength = Math.round(minExplore + (maxExplore - minExplore) * targetFrac);
    }
  }
  sim.aiManeuverTimer = 0;
}

const LATAO_STYLES: ReadonlyArray<'cortador_baixo' | 'puxador_cruzado' | 'tenteador_misto'> = [
  'cortador_baixo',
  'puxador_cruzado',
  'tenteador_misto',
];

function isInPipaoCanavialZone(x: number, z: number): boolean {
  return x >= 480 && x <= CANAVIAL_BOUNDS.maxX + 40 && z >= 1350 && z <= 2950;
}

function computePipaoLataoPlan(
  homeX: number,
  homeZ: number,
  spec: BotPlacementSpec | undefined,
  aiSeed: number,
  serial: number,
  hashSeed: number,
  rng: () => number,
): {
  maxLineLength: number;
  plannedLineLength: number;
  canavialTargetX: number;
  canavialTargetZ: number;
  style: 'cortador_baixo' | 'puxador_cruzado' | 'tenteador_misto';
} {
  const r1 = Math.max(0, Math.min(0.999999, rng()));
  const r2 = Math.max(0, Math.min(0.999999, rng()));
  const styleIdx = (Math.abs(hashSeed) + serial + Math.floor(r1 * 3)) % LATAO_STYLES.length;
  const style = LATAO_STYLES[styleIdx];

  if (isInPipaoCanavialZone(homeX, homeZ)) {
    const xSpan = CANAVIAL_BOUNDS.minX + 180 + r1 * 230 + ((Math.sin(aiSeed + serial) * 0.5 + 0.5) * 60);
    const canavialTargetX = Math.max(
      CANAVIAL_BOUNDS.minX + 160,
      Math.min(CANAVIAL_BOUNDS.minX + 490, Math.round(xSpan)),
    );
    const canavialCenterZ = (CANAVIAL_BOUNDS.minZ + CANAVIAL_BOUNDS.maxZ) * 0.5;
    const zOffsetFromCenter = Math.max(-145, Math.min(145, (homeZ - 2088) * 1.15));
    const zScatter = (r2 - 0.5) * 120 + Math.cos(aiSeed * 1.9 + serial) * 32;
    const canavialTargetZ = Math.round(
      Math.max(CANAVIAL_BOUNDS.minZ + 220, Math.min(CANAVIAL_BOUNDS.maxZ - 220, canavialCenterZ + zOffsetFromCenter + zScatter)),
    );
    const distToCanavial = Math.hypot(canavialTargetX - homeX, canavialTargetZ - homeZ);
    const plannedLineLength = Math.max(
      580,
      Math.min(750, Math.round(distToCanavial * (1.03 + r1 * 0.06))),
    );
    const maxLineLength = Math.min(
      KITE_PHYSICS_CONSTANTS.maxLineLength,
      Math.max(720, plannedLineLength + 120),
    );
    return {
      maxLineLength,
      plannedLineLength,
      canavialTargetX,
      canavialTargetZ,
      style,
    };
  }

  const baseTarget = spec?.targetLineLength ?? 145;
  const maxLineLength = rollBotMaxLineLength(rng);
  const plannedLineLength = Math.min(
    maxLineLength,
    Math.max(65, Math.round(baseTarget * (0.94 + r1 * 0.14))),
  );
  return {
    maxLineLength,
    plannedLineLength,
    canavialTargetX: homeX,
    canavialTargetZ: homeZ + plannedLineLength * 0.85,
    style,
  };
}

interface PipaoLataoStepParams {
  sim: BotSimState;
  actions: KiteActionsInterface;
  elapsedTime: number;
  dt: number;
  effectiveIntensity: BotCombatIntensity;
  intensityProfile: BotCombatIntensityProfile;
  myHand: Vec3;
  myRightX: number;
  myRightZ: number;
  horizDistFromBot: number;
  altAboveBot: number;
  clearanceAboveGround: number;
  activeTarget: BotAiOpponentInfo | null;
  cruzoOpponent: BotAiOpponentInfo | null;
  chosenOppBase: Vec3;
  chosenOppLinePt: Vec3;
  chosenOppLineDir: Vec3;
  chosenMyLinePt?: Vec3;
  chosenMyLineParam?: number;
  chosenDist: number;
  chosenSegDist: number;
  chosenSinCross: number;
  isThreatened: boolean;
  env?: BotAiEnvironment;
  carretilhaDecision: BotCarretilhaDecision;
  obstacleRisk: BotObstacleRiskResult | null;
  availableBotStock: number;
}

function stepPipaoLataoStrategy(p: PipaoLataoStepParams): BotCombatSubMode {
  const {
    sim,
    actions,
    elapsedTime,
    dt,
    effectiveIntensity,
    intensityProfile,
    myHand,
    myRightX,
    myRightZ,
    horizDistFromBot,
    altAboveBot,
    clearanceAboveGround,
    activeTarget,
    cruzoOpponent,
    chosenOppBase,
    chosenOppLinePt,
    chosenOppLineDir,
    chosenMyLinePt,
    chosenMyLineParam,
    chosenDist,
    chosenSegDist,
    isThreatened,
    env,
    carretilhaDecision,
    obstacleRisk,
    availableBotStock,
  } = p;

  if (!sim.lataoPhase) {
    sim.lataoPhase = 'soltar_linha';
    sim.lataoPhaseTime = 0;
  }
  sim.lataoPhaseTime = (sim.lataoPhaseTime ?? 0) + dt;

  const inCanavialZone = isInPipaoCanavialZone(sim.homeX, sim.homeZ);
  const plannedLen = Math.min(
    sim.maxLineLength - 4,
    Math.max(65, sim.lataoPlannedLineLength ?? sim.desiredLineLength),
  );
  const targetX = sim.lataoCanavialTargetX ?? CANAVIAL_BOUNDS.minX + 260;
  const targetZ = sim.lataoCanavialTargetZ ?? (CANAVIAL_BOUNDS.minZ + CANAVIAL_BOUNDS.maxZ) * 0.5;
  const absBicoAngle = Math.abs(sim.kite.bicoAngle);
  const elevDeg = (Math.atan2(altAboveBot, Math.max(1, horizDistFromBot)) * 180) / Math.PI;
  const distToHand = Math.hypot(
    sim.kite.x - myHand.x,
    sim.kite.y - myHand.y,
    sim.kite.z - myHand.z,
  );
  const steerLinearErr = (targetAngle: number) =>
    Math.max(-2.06, Math.min(2.06, targetAngle)) - sim.kite.bicoAngle;
  const applyTilt = (targetAngle: number) => {
    const clampedTarget = Math.max(-2.02, Math.min(2.02, targetAngle));
    const err = clampedTarget - sim.kite.bicoAngle;
    const absTarget = Math.abs(clampedTarget);
    const highTilt = absTarget > 1.5;
    const stopThresh = highTilt ? 0.09 : 0.1;
    const spinCap = highTilt ? Math.min(1.94, absTarget) : 1.55;
    const movingOutward =
      Math.sign(sim.kite.bicoAngVel) === Math.sign(sim.kite.bicoAngle) &&
      Math.sign(err) === Math.sign(sim.kite.bicoAngle);
    const brakeMargin = Math.abs(sim.kite.bicoAngVel) > 1.4 ? 0.24 : 0.06;
    const coastingOutward = absBicoAngle >= spinCap - brakeMargin && movingOutward;
    if (
      Math.abs(err) > stopThresh &&
      !coastingOutward &&
      (absBicoAngle < spinCap || Math.sign(err) !== Math.sign(sim.kite.bicoAngle))
    ) {
      actions.girarBico(err >= 0 ? 1 : -1);
    } else {
      actions.pararGiro();
    }
  };

  const rand01 = (offset: number): number => {
    const s = Math.sin((elapsedTime + offset) * 6.47 + sim.aiSeed * 3.17);
    return 0.5 + 0.5 * s;
  };

  // === FASE 1 — SOLTAR MUITA LINHA (PROGRESSIVAMENTE RUMO AO CANAVIAL) ===
  if (sim.lataoPhase === 'soltar_linha') {
    sim.aiMode = 'patrol';
    sim.aiTargetId = null;

    // Alternating left & right tenteios biased smoothly toward Canavial target Z so kites fly East (+X) and descend cleanly
    const prevSide: -1 | 1 = sim.lataoSide ?? 1;
    const zErr = targetZ - sim.kite.z;
    const dirToTarget: -1 | 1 = (zErr * myRightZ + (targetX - sim.kite.x) * myRightX) >= 0 ? 1 : -1;
    const movingTowardTargetZ = prevSide === dirToTarget;
    const weavePeriod = inCanavialZone
      ? elevDeg > 25
        ? movingTowardTargetZ
          ? 5.6
          : 2.3
        : Math.abs(zErr) > 36
          ? movingTowardTargetZ
            ? 4.2
            : 2.2
          : 3.1
      : 0.85;
    sim.lataoActionTimer = (sim.lataoActionTimer ?? 0) + dt;
    if (sim.lataoActionTimer >= weavePeriod) {
      sim.lataoActionTimer = 0;
      sim.lataoSide = (prevSide * -1) as -1 | 1;
      sim.combatTargetSide = sim.lataoSide;
    }
    const side: -1 | 1 = sim.lataoSide ?? 1;

    // Gradual, non-instant line payout synchronized with actual downwind kite travel,
    // wind conditions, tension, obstacle clearance, and strict spool stock.
    const remainingSpoolP1 = Math.max(0, availableBotStock - sim.kite.lineLength);
    const slackLeadMargin = sim.kite.lineLength < 55 ? 24 : inCanavialZone ? 54 : 28;
    const obsBlocksPayOutP1 = Boolean(
      obstacleRisk && (obstacleRisk.linePathRisk > 0.35 || obstacleRisk.riskLevel > 0.55),
    );
    const canPayOut =
      remainingSpoolP1 > 0.8 &&
      !obsBlocksPayOutP1 &&
      sim.kite.lineLength < plannedLen - 1.5 &&
      (sim.kite.lineLength < distToHand + slackLeadMargin || sim.kite.tension > 0.14);

    const longLineScale =
      sim.kite.lineLength > 380 ? 6.5 : sim.kite.lineLength > 140 ? 3.2 : sim.kite.lineLength > 45 ? 2.0 : 1.0;
    const tensionPayFactor =
      sim.kite.tension > 0.65 ? 1.18 : sim.kite.tension < 0.16 ? 0.55 : 1.0;
    const windSpdP1 = Math.hypot(sim.kite.windX, sim.kite.windZ);
    const windPayFactor = windSpdP1 > 9.0 ? 1.15 : windSpdP1 < 5.0 ? 0.72 : 1.0;
    const spoolTaperP1 = remainingSpoolP1 < 22 ? Math.max(0.28, remainingSpoolP1 / 22) : 1.0;
    const desiredMeterRate =
      (inCanavialZone
        ? sim.kite.lineLength < 65
          ? 13.0
          : 20.5 + (sim.aiSeed % 4) * 1.1
        : effectiveIntensity === 'extremo'
          ? 22.0
          : 15.0) *
      tensionPayFactor *
      windPayFactor *
      spoolTaperP1;
    const baseWheelStep = KITE_PHYSICS_CONSTANTS.reelStepMeters * longLineScale;
    const stepPerSec = desiredMeterRate / Math.max(1.5, baseWheelStep);

    // Target low-to-medium Canavial altitude as line grows (descends naturally instead of rocketing overhead)
    const targetAltAboveGround = inCanavialZone
      ? horizDistFromBot < 65
        ? 18 + horizDistFromBot * 0.2
        : Math.max(22, Math.min(72, 20 + horizDistFromBot * 0.075))
      : Math.max(20, Math.min(54, 18 + horizDistFromBot * 0.28));
    const minDescentElev = inCanavialZone ? (horizDistFromBot > 70 ? 11.5 : 16.0) : 19.5;
    const needLowerDescent =
      !carretilhaDecision.suggestClimb &&
      horizDistFromBot > 18 &&
      clearanceAboveGround > targetAltAboveGround + 2.0 &&
      elevDeg > minDescentElev;

    const cycleT = ((elapsedTime * 0.85 + sim.aiSeed * 0.37) % 1 + 1) % 1;
    const pullThreshold = inCanavialZone && elevDeg > 22 ? 0.15 : 0.34;
    // Never pull upright during Phase 1 (upright pulls launch the kite straight overhead to 77 deg!);
    // execute downward-Eastward pulls when tilted past horizontal (~1.62..2.12 rad) to descend naturally toward Canavial.
    const wantPullBurst =
      needLowerDescent &&
      absBicoAngle >= 1.62 &&
      absBicoAngle <= 2.12 &&
      cycleT > pullThreshold &&
      clearanceAboveGround > 20.0;

    let subMode: BotCombatSubMode = 'soltar_linha';
    if (obsBlocksPayOutP1 && sim.kite.lineLength > 28) {
      // Anticipate trees/wires/poles/buildings ahead: climb & reel in gently instead of feeding line into hazard
      sim.aiPhase = 'reeling';
      actions.soltarTenteio();
      const avoidSign = carretilhaDecision.activeMotionSide;
      applyTilt(avoidSign * 0.62);
      actions.recolherLinha(dt * Math.max(0.85, carretilhaDecision.stepMultiplier * 0.9));
      subMode = 'recolher_ajuste';
    } else if (wantPullBurst) {
      sim.aiPhase = 'puxao_sweep';
      actions.puxar();
      subMode = 'puxao_corte';
      if (canPayOut && sim.kite.tension > 0.22) {
        actions.soltarLinha(dt * stepPerSec * 1.05);
      }
    } else {
      sim.aiPhase = 'desbique_calm';
      actions.soltarTenteio();
      const obsNudge = carretilhaDecision.suggestTiltBias * 0.45;
      const targetTilt = needLowerDescent
        ? side * 1.98
        : carretilhaDecision.suggestClimb
          ? side * 0.56 + obsNudge
          : side * (0.78 + Math.sin(elapsedTime * 1.4 + sim.aiSeed) * 0.18) + obsNudge;
      applyTilt(targetTilt);
      if (canPayOut) {
        actions.soltarLinha(dt * stepPerSec);
        subMode = 'soltar_linha';
      } else {
        subMode = 'tenteio_lateral';
      }
    }

    sim.desiredLineLength = Math.max(
      sim.desiredLineLength,
      Math.min(availableBotStock, plannedLen),
    );

    // Transition to Phase 2 (Relógio) once planned line is out in the Canavial airspace
    const phaseTime = sim.lataoPhaseTime ?? 0;
    const reachedPlannedLen = sim.kite.lineLength >= plannedLen * 0.92;
    const reachedCanavialSky =
      sim.kite.x >= CANAVIAL_BOUNDS.minX + 40 || horizDistFromBot >= plannedLen * 0.65;
    const shouldStartRelogio = inCanavialZone
      ? (reachedPlannedLen && (reachedCanavialSky || phaseTime >= 52)) || phaseTime >= 72
      : reachedPlannedLen || phaseTime >= (effectiveIntensity === 'extremo' ? 2.4 : 4.8);

    if (shouldStartRelogio) {
      sim.lataoPhase = 'relogio_combate';
      sim.lataoPhaseTime = 0;
      sim.lataoActionMode = 'relogio';
      sim.lataoActionTimer = 0;
      sim.lataoActionDuration = inCanavialZone ? 1.35 + rand01(0.3) * 0.75 : 0.75 + rand01(0.3) * 0.4;
      sim.lataoRelogioTargetLen = inCanavialZone
        ? Math.max(470, Math.min(plannedLen - 50, Math.round(sim.kite.lineLength * (0.80 + rand01(0.9) * 0.10))))
        : Math.max(46, Math.round(sim.kite.lineLength * 0.78));
      sim.desiredLineLength = sim.lataoRelogioTargetLen;
    }

    sim.combatSubMode = subMode;
    return subMode;
  }

  // === FASES 2, 3 & 4 — RELÓGIO + PUXÕES + TENTEIOS + COMBATE CONTÍNUO ===

  const cruzoHint = env?.cruzoHintsByBotId?.get(sim.id);
  const inCruzoNow = Boolean(cruzoOpponent || cruzoHint);
  const selfCruzoDmg = cruzoHint?.selfCutDamage ?? 0;
  const oppCruzoDmg = cruzoHint?.oppCutDamage ?? 0;

  // Defense against stronger line / active danger / rising cruzo wear
  const myLataoSpec = getLineTypeSpec(sim.lineId);
  const oppLataoSpec = activeTarget ? getLineTypeSpec(activeTarget.lineId) : null;
  const lataoOutmatched = Boolean(oppLataoSpec && oppLataoSpec.cutPower > myLataoSpec.cutPower * 1.32);
  const lataoThreatened = Boolean(
    isThreatened ||
      (inCruzoNow &&
        ((selfCruzoDmg > 0.46 && selfCruzoDmg > oppCruzoDmg + 0.10) ||
          (cruzoOpponent?.isPulling &&
            cruzoOpponent.tension > 0.56 &&
            (lataoOutmatched || (sim.kite.tension < 0.26 && oppCruzoDmg < 0.25))))),
  );
  if (lataoThreatened && activeTarget) {
    sim.aiMode = 'defending_evade';
    sim.aiTargetId = activeTarget.id;

    const oppDirVec = cruzoHint ? cruzoHint.oppLineDir : chosenOppLineDir;
    const oppPerpX = -oppDirVec.z;
    const oppPerpZ = oppDirVec.x;
    const oppPerpLen = Math.hypot(oppPerpX, oppPerpZ) || 1;
    const awayFromKiteX = sim.kite.x - activeTarget.kiteX;
    const awayFromKiteZ = sim.kite.z - activeTarget.kiteZ;
    const perpSign = awayFromKiteX * oppPerpX + awayFromKiteZ * oppPerpZ >= 0 ? 1 : -1;

    const oppAboveMe = activeTarget.kiteY > sim.kite.y + 1.8;
    const evadeVariant = ((sim.combatCycleCount ?? 0) + Math.floor(elapsedTime * 1.3)) % 3;
    const climbBias =
      clearanceAboveGround < 16.5
        ? 3.0
        : elevDeg > 36
          ? -1.8
          : oppAboveMe && evadeVariant === 1 && clearanceAboveGround > 20
            ? -1.8
            : 1.4 + Math.max(0, sim.kite.y - activeTarget.kiteY) * 0.2;

    let evX = awayFromKiteX * 0.52 + (oppPerpX / oppPerpLen) * perpSign * 10.5;
    let evY = climbBias;
    let evZ = awayFromKiteZ * 0.52 + (oppPerpZ / oppPerpLen) * perpSign * 10.5;
    const evLen = Math.hypot(evX, evY, evZ) || 1;
    evX /= evLen;
    evY /= evLen;
    evZ /= evLen;

    const align =
      sim.kite.bicoDirX * evX + sim.kite.bicoDirY * evY + sim.kite.bicoDirZ * evZ;
    const oppCuttingHard = Boolean(
      activeTarget.isPulling && activeTarget.tension > 0.52,
    );
    const evadePulse = Math.sin(elapsedTime * 4.0 + sim.aiSeed);
    const evLat = evX * myRightX + evZ * myRightZ;
    const evSide: -1 | 1 =
      Math.abs(evLat) > 0.32 && evadeVariant !== 2 && (!inCruzoNow ? evadePulse > -0.35 : true)
        ? (evLat >= 0 ? 1 : -1)
        : (evadePulse >= 0 ? 1 : -1);
    sim.lataoSide = evSide;
    sim.combatTargetSide = evSide;
    const evTiltMag =
      elevDeg > 36
        ? 1.34 + 0.16 * Math.abs(evadePulse)
        : 1.08 + 0.22 * Math.abs(evadePulse);

    if (
      !oppCuttingHard &&
      (inCruzoNow || evadePulse > -0.22) &&
      (elevDeg < 46 || absBicoAngle >= 0.92) &&
      absBicoAngle >= 0.24 &&
      absBicoAngle < 1.68
    ) {
      // Counter-pull strike the moment opponent pauses pull or drops tension
      sim.aiPhase = 'puxao_sweep';
      actions.puxar();
      sim.combatSubMode = 'puxao_corte';
      return 'puxao_corte';
    } else if (
      oppCuttingHard &&
      (!inCruzoNow || selfCruzoDmg > oppCruzoDmg + 0.18) &&
      sim.kite.lineLength > activeTarget.lineLength + 14 &&
      clearanceAboveGround > 16 &&
      evadePulse > 0.05
    ) {
      sim.aiPhase = 'reeling';
      actions.soltarTenteio();
      applyTilt(evSide * 1.08);
      actions.recolherLinha(dt * (inCanavialZone ? 1.15 : 2.25));
      sim.combatSubMode = 'recolher_ajuste';
      return 'recolher_ajuste';
    } else if (
      inCruzoNow &&
      !(lataoOutmatched && selfCruzoDmg > oppCruzoDmg + 0.18) &&
      align > -0.15 &&
      (elevDeg < 46 || absBicoAngle >= 0.85) &&
      absBicoAngle >= 0.22 &&
      absBicoAngle < 1.62
    ) {
      // Inside cruzo lock: fire explosive escape/counter pull instead of going slack
      sim.aiPhase = 'puxao_sweep';
      actions.puxar();
      sim.combatSubMode = 'puxao_corte';
      return 'puxao_corte';
    } else if (!inCruzoNow && oppCuttingHard && evadePulse < 0.25 && sim.kite.lineLength < sim.maxLineLength - 4) {
      sim.aiPhase = 'desbique_aim';
      actions.soltarTenteio();
      applyTilt(evSide * evTiltMag);
      actions.soltarLinha(dt * (inCanavialZone ? 1.25 : 2.9));
      sim.combatSubMode = 'soltar_linha';
      return 'soltar_linha';
    } else {
      sim.aiPhase = 'desbique_aim';
      actions.soltarTenteio();
      applyTilt(evSide * evTiltMag);
      if (!inCruzoNow && sim.kite.lineLength < sim.maxLineLength - 4 && sim.kite.tension > 0.6) {
        actions.soltarLinha(dt * (inCanavialZone ? 0.95 : 2.1));
      }
      sim.combatSubMode = 'tenteio_lateral';
      return 'tenteio_lateral';
    }
  }

  // Evaluate target geometry & crossing opportunity (Phase 3)
  const inActiveDuel = Boolean(
    activeTarget && (inCruzoNow || chosenSegDist < 12.5 || chosenDist < 18.0),
  );

  if (activeTarget) {
    sim.aiTargetId = activeTarget.id;
    sim.aiMode = inActiveDuel ? 'attacking_cruzo' : 'hunting_cruzo';
  } else {
    sim.aiTargetId = null;
    sim.aiMode = 'patrol';
  }

  let rawOppLat = 0;
  let anchorLat = 0;
  let deltaY = 0;
  let depthDiff = 0;
  let crossDirSign: -1 | 1 = sim.lataoSide ?? 1;
  let sideToOpp: -1 | 1 = sim.lataoSide ?? 1;

  if (activeTarget) {
    const leadT = inActiveDuel ? 0.2 : 0.4;
    const oppSpanFrac = inActiveDuel ? 0.72 : 0.78;
    const predKiteX = activeTarget.kiteX + activeTarget.kiteVx * leadT;
    const predKiteY = activeTarget.kiteY + activeTarget.kiteVy * leadT;
    const predKiteZ = activeTarget.kiteZ + activeTarget.kiteVz * leadT;
    const fallbackCrossX = chosenOppBase.x + (predKiteX - chosenOppBase.x) * oppSpanFrac;
    const fallbackCrossY = chosenOppBase.y + (predKiteY - chosenOppBase.y) * oppSpanFrac;
    const fallbackCrossZ = chosenOppBase.z + (predKiteZ - chosenOppBase.z) * oppSpanFrac;
    const useMidLineCross = Boolean(
      !cruzoHint &&
        chosenMyLinePt &&
        chosenMyLineParam !== undefined &&
        chosenMyLineParam >= 0.14 &&
        chosenMyLineParam <= 0.95 &&
        chosenSegDist < chosenDist * 0.90,
    );
    const anchorPt = cruzoHint
      ? cruzoHint.contactPoint
      : chosenSegDist < chosenDist * 0.90
        ? {
            x: chosenOppLinePt.x + activeTarget.kiteVx * leadT * 0.65,
            y: chosenOppLinePt.y + activeTarget.kiteVy * leadT * 0.65,
            z: chosenOppLinePt.z + activeTarget.kiteVz * leadT * 0.65,
          }
        : { x: fallbackCrossX, y: fallbackCrossY, z: fallbackCrossZ };

    const oppLineVec = cruzoHint ? cruzoHint.oppLineDir : chosenOppLineDir;
    const sawPerpX = -oppLineVec.z;
    const sawPerpZ = oppLineVec.x;
    const sawPerpLen = Math.hypot(sawPerpX, sawPerpZ) || 1;
    const sawNormX = sawPerpX / sawPerpLen;
    const sawNormZ = sawPerpZ / sawPerpLen;
    const sawSideAlign = sawNormX * myRightX + sawNormZ * myRightZ;
    crossDirSign = sawSideAlign >= 0 ? 1 : -1;

    const myRefPt = useMidLineCross && chosenMyLinePt ? chosenMyLinePt : sim.kite;
    const anchorToBotSign =
      (anchorPt.x - myRefPt.x) * sawNormX + (anchorPt.z - myRefPt.z) * sawNormZ >= 0 ? 1 : -1;
    anchorLat = (anchorPt.x - myRefPt.x) * myRightX + (anchorPt.z - myRefPt.z) * myRightZ;
    const throughOvershoot = inCruzoNow ? 1.8 : inActiveDuel ? 2.6 : 3.2;
    const aimPtX = anchorPt.x + sawNormX * anchorToBotSign * throughOvershoot;
    const aimPtY = anchorPt.y;
    const aimPtZ = anchorPt.z + sawNormZ * anchorToBotSign * throughOvershoot;

    const spanAmplify =
      useMidLineCross && chosenMyLineParam !== undefined
        ? Math.min(2.0, 1 / Math.max(0.36, chosenMyLineParam))
        : 1.0;
    rawOppLat = ((aimPtX - myRefPt.x) * myRightX + (aimPtZ - myRefPt.z) * myRightZ) * spanAmplify;
    sideToOpp = Math.abs(rawOppLat) > 0.55 ? (rawOppLat >= 0 ? 1 : -1) : (sim.lataoSide ?? crossDirSign);

    const predOppY = aimPtY;
    deltaY = useMidLineCross && chosenMyLinePt ? (predOppY - chosenMyLinePt.y) * Math.min(1.5, spanAmplify) : predOppY - sim.kite.y;

    const oppRefLen = Math.max(46, activeTarget.lineLength);
    const aimHandDist = Math.hypot(
      anchorPt.x - myHand.x,
      Math.max(myHand.y + 8.0, predOppY) - myHand.y,
      anchorPt.z - myHand.z,
    );
    const tooLongForDuel =
      !inCanavialZone &&
      (sim.kite.lineLength > aimHandDist + 38 && (deltaY < -8 || sim.kite.lineLength > aimHandDist * 1.45 + 18));
    const desiredCombatLen = inCanavialZone
      ? Math.max(
          400,
          Math.min(
            plannedLen + 20,
            Math.max(oppRefLen * 0.97, Math.min(oppRefLen + 20, aimHandDist * 1.01)),
          ),
        )
      : tooLongForDuel
        ? Math.max(36, Math.min(sim.maxLineLength - 4, aimHandDist + 14))
        : Math.max(
            36,
            Math.min(
              sim.maxLineLength - 4,
              sim.kite.lineLength >= aimHandDist + 2 && sim.kite.lineLength <= aimHandDist + 34
                ? sim.kite.lineLength
                : aimHandDist + 10,
            ),
          );
    depthDiff = desiredCombatLen - sim.kite.lineLength;
  } else {
    const minPatrolLen = inCanavialZone
      ? Math.max(390, Math.round(plannedLen * 0.74))
      : Math.max(52, Math.round(plannedLen * 0.65));
    const maxPatrolLen = plannedLen;
    const patrolTarget = sim.lataoRelogioTargetLen ?? minPatrolLen;
    depthDiff = patrolTarget - sim.kite.lineLength;
    if (Math.abs(depthDiff) < 22) {
      const nextTarget =
        patrolTarget < (minPatrolLen + maxPatrolLen) * 0.5 ? maxPatrolLen : minPatrolLen;
      sim.lataoRelogioTargetLen = nextTarget;
    }
    const zErr = targetZ - sim.kite.z;
    sideToOpp =
      Math.abs(zErr) > 36
        ? ((zErr * myRightZ >= 0 ? 1 : -1) as -1 | 1)
        : (((sim.lataoSide ?? 1) * -1) as -1 | 1);
  }

  // Keep Canavial altitude natural & low-to-medium (12..25 deg) so kites stay inside Canavial sky
  const tooHighInCanavial = inCanavialZone && (elevDeg > 23 || clearanceAboveGround > 135);
  const needPushBackIntoCanavial =
    inCanavialZone && !tooHighInCanavial && sim.kite.x < CANAVIAL_BOUNDS.minX + 30;

  const computeLataoTiltMag = (mode: NonNullable<BotSimState['lataoActionMode']>, cycleIdx: number): number => {
    const veryLowCanavial = clearanceAboveGround < 22;

    if (veryLowCanavial) {
      return 0.56 + (cycleIdx % 2) * 0.14;
    }
    if (tooHighInCanavial && !inCruzoNow) {
      return 1.98;
    }
    if (activeTarget) {
      if (deltaY < -3.0) {
        return 1.98;
      }
      if (deltaY > 3.5 && !inCanavialZone) {
        return Math.max(0.55, 0.88 - Math.min(0.3, (deltaY - 3.5) * 0.035));
      }
    }
    if (mode === 'relogio') {
      return inCanavialZone ? 1.88 + (cycleIdx % 2) * 0.08 : 0.78 + (cycleIdx % 2) * 0.16;
    }
    if (mode === 'puxao_forte') {
      return inCruzoNow ? 1.25 + (cycleIdx % 3) * 0.18 : 1.92 + (cycleIdx % 3) * 0.04;
    }
    if (mode === 'soltar_controle') {
      return inCanavialZone ? 1.94 + (cycleIdx % 2) * 0.06 : 0.92 + (cycleIdx % 2) * 0.15;
    }
    return inCanavialZone ? 1.78 + (cycleIdx % 3) * 0.08 : 0.92 + (cycleIdx % 3) * 0.18;
  };

  // Phase 2/3/4 Action State Machine (continuous variety across relógio, puxão, tenteio, soltar linha)
  sim.lataoActionTimer = (sim.lataoActionTimer ?? 0) + dt;
  let actionMode = sim.lataoActionMode ?? 'relogio';
  const actionDur = Math.max(0.14, sim.lataoActionDuration ?? 1.4);

  const pickNextLataoAction = (prevMode: NonNullable<BotSimState['lataoActionMode']>) => {
    const nextCycle = (sim.combatCycleCount ?? 0) + 1;
    sim.combatCycleCount = nextCycle;
    const style = sim.lataoStyle ?? 'tenteador_misto';
    const rA = rand01(0.19);
    const rB = rand01(0.73);
    const initialRelogioWindow =
      (sim.lataoPhaseTime ?? 0) < (inCanavialZone ? 4.8 : 1.5) &&
      (inCanavialZone || chosenDist > 22);

    let nextMode: NonNullable<BotSimState['lataoActionMode']>;
    let nextSide: -1 | 1 = sim.lataoSide ?? sideToOpp;
    let nextDur: number;

    if (initialRelogioWindow && !inCruzoNow) {
      // Phase 2 start: visible relógio reeling + varied strong puxões + lateral tenteios
      if (prevMode === 'relogio') {
        nextMode = rA > 0.35 ? 'puxao_forte' : 'tenteio_lateral';
        nextDur = nextMode === 'puxao_forte'
          ? (tooHighInCanavial ? 0.72 + rB * 0.3 : 0.45 + rB * 0.3)
          : 0.38 + rB * 0.28;
      } else if (prevMode === 'puxao_forte') {
        nextMode = 'tenteio_lateral';
        nextDur = 0.36 + rB * 0.28;
      } else {
        nextMode = 'relogio';
        nextDur = inCanavialZone ? 1.05 + rB * 0.65 : 0.45 + rB * 0.35;
      }
      if (!tooHighInCanavial || nextCycle % 4 === 0) {
        nextSide = activeTarget ? sideToOpp : (((nextSide * -1) as -1 | 1));
      }
    } else if (inCruzoNow) {
      // Phase 3 active line crossing duel: saw laterally across opponent line & finish cuts decisively
      if (prevMode === 'tenteio_lateral') {
        if (
          sim.kite.tension > 0.92 &&
          selfCruzoDmg > oppCruzoDmg + 0.14 &&
          rA < 0.35 &&
          sim.kite.lineLength < plannedLen + 15
        ) {
          nextMode = 'soltar_controle';
          nextDur = 0.20 + rB * 0.18;
        } else {
          nextMode = 'puxao_forte';
          nextDur = 0.56 + rB * 0.38;
        }
      } else if (prevMode === 'puxao_forte') {
        nextSide = (crossDirSign * (nextCycle % 2 === 0 ? 1 : -1)) as -1 | 1;
        if (
          oppCruzoDmg < 0.25 &&
          nextCycle % 5 === 0 &&
          sim.kite.tension > 0.84 &&
          sim.kite.lineLength < plannedLen + 15
        ) {
          nextMode = 'soltar_controle';
          nextDur = 0.22 + rB * 0.16;
        } else if (oppCruzoDmg < 0.25 && nextCycle % 6 === 0 && sim.kite.lineLength > (inCanavialZone ? 430 : 48)) {
          nextMode = 'relogio';
          nextDur = 0.34 + rB * 0.22;
        } else {
          nextMode = 'tenteio_lateral';
          nextDur = Math.max(0.11, intensityProfile.tenteioBurstMin * 0.7) + rB * 0.14;
        }
      } else {
        nextSide = (crossDirSign * (nextCycle % 2 === 0 ? 1 : -1)) as -1 | 1;
        nextMode = 'tenteio_lateral';
        nextDur = Math.max(0.12, intensityProfile.tenteioBurstMin * 0.75) + rB * 0.15;
      }
    } else if (activeTarget) {
      // Hunting crossing opportunity: align depth (relogio / soltar) + slice laterally across opponent line with feints
      const quickDuel = !inCanavialZone && inActiveDuel;
      if (prevMode === 'tenteio_lateral') {
        if ((needPushBackIntoCanavial || (depthDiff > 10 && !tooHighInCanavial)) && sim.kite.lineLength < Math.max(plannedLen + 15, sim.maxLineLength - 4)) {
          nextMode = 'soltar_controle';
          nextDur = quickDuel ? 0.26 + rB * 0.22 : 0.45 + rB * 0.4;
        } else if (depthDiff < -10 && sim.kite.lineLength > (inCanavialZone ? 430 : 38)) {
          nextMode = 'relogio';
          nextDur = quickDuel ? 0.38 + rB * 0.32 : 0.65 + rB * 0.6;
        } else {
          nextMode = 'puxao_forte';
          nextDur = tooHighInCanavial
            ? 0.72 + rB * 0.32
            : intensityProfile.pullBurstMin +
              rB * (intensityProfile.pullBurstMax - intensityProfile.pullBurstMin) +
              (style === 'puxador_cruzado' ? 0.16 : 0.08);
        }
      } else if (prevMode === 'puxao_forte') {
        if (
          (sim.kite.tension > 0.80 || needPushBackIntoCanavial || (depthDiff > 8 && !tooHighInCanavial)) &&
          sim.kite.lineLength < Math.max(plannedLen + 15, sim.maxLineLength - 4)
        ) {
          nextMode = 'soltar_controle';
          nextDur = quickDuel ? 0.22 + rB * 0.18 : 0.34 + rB * 0.36;
        } else if (depthDiff < -10 || (!quickDuel && nextCycle % 4 === 0)) {
          nextMode = 'relogio';
          nextDur = quickDuel ? 0.34 + rB * 0.28 : 0.55 + rB * 0.55;
        } else {
          nextMode = 'tenteio_lateral';
          nextDur = quickDuel ? 0.16 + rB * 0.14 : 0.22 + rB * 0.22;
        }
      } else {
        nextMode =
          prevMode === 'soltar_controle'
            ? 'tenteio_lateral'
            : (tooHighInCanavial && absBicoAngle >= 1.55) ||
                (quickDuel && absBicoAngle >= 0.32 && nextCycle % 2 === 0)
              ? 'puxao_forte'
              : 'tenteio_lateral';
        nextDur =
          nextMode === 'puxao_forte'
            ? tooHighInCanavial
              ? 0.75 + rB * 0.3
              : intensityProfile.pullBurstMin + rB * (intensityProfile.pullBurstMax - intensityProfile.pullBurstMin)
            : quickDuel
              ? 0.16 + rB * 0.14
              : 0.22 + rB * 0.24;
      }

      const shouldFlip =
        nextMode !== 'puxao_forte' &&
        (inCruzoNow ||
          Math.abs(anchorLat) < 3.8 ||
          Math.abs(rawOppLat) < 3.8 ||
          (prevMode === 'puxao_forte' && nextCycle % 2 === 1) ||
          (!inCruzoNow && nextCycle % 3 === 2));
      if (tooHighInCanavial && Math.sign(sim.kite.bicoAngle || 1) === sideToOpp && nextCycle % 3 !== 0) {
        nextSide = sim.lataoSide ?? sideToOpp;
      } else if (nextMode === 'puxao_forte') {
        nextSide = sim.lataoSide ?? sideToOpp;
      } else {
        nextSide = shouldFlip ? (((sim.lataoSide ?? 1) * -1) as -1 | 1) : sideToOpp;
      }
    } else {
      // Phase 4 continuous varied solo/patrol cycling
      if (!tooHighInCanavial || nextCycle % 4 === 0) {
        nextSide = ((sim.lataoSide ?? 1) * (rA > 0.35 ? -1 : 1)) as -1 | 1;
      }
      if (prevMode === 'relogio') {
        nextMode = rA > 0.35 || tooHighInCanavial ? 'puxao_forte' : 'tenteio_lateral';
        nextDur = nextMode === 'puxao_forte'
          ? (tooHighInCanavial ? 0.8 + rB * 0.35 : 0.52 + rB * 0.4)
          : 0.65 + rB * 0.55;
      } else if (prevMode === 'puxao_forte') {
        nextMode =
          (sim.kite.tension > 0.72 || needPushBackIntoCanavial || (depthDiff > 24 && !tooHighInCanavial)) &&
          sim.kite.lineLength < plannedLen + 15
            ? 'soltar_controle'
            : 'tenteio_lateral';
        nextDur = nextMode === 'soltar_controle' ? 0.75 + rB * 0.65 : 0.65 + rB * 0.5;
      } else if (prevMode === 'tenteio_lateral') {
        nextMode = tooHighInCanavial ? 'puxao_forte' : depthDiff < -18 || rA < 0.45 ? 'relogio' : 'puxao_forte';
        nextDur = nextMode === 'relogio' ? 1.1 + rB * 0.8 : (tooHighInCanavial ? 0.8 + rB * 0.3 : 0.48 + rB * 0.38);
      } else {
        nextMode = depthDiff < -10 ? 'relogio' : 'tenteio_lateral';
        nextDur = nextMode === 'relogio' ? 1.1 + rB * 0.85 : 0.6 + rB * 0.5;
      }
    }

    sim.lataoActionMode = nextMode;
    sim.lataoActionTimer = 0;
    sim.lataoActionDuration = nextDur;
    sim.lataoSide = nextSide;
    sim.lataoTargetTilt = nextSide * computeLataoTiltMag(nextMode, nextCycle);
    sim.combatTargetSide = nextSide;
    actionMode = nextMode;
  };

  // Early tension-control interrupt when line gets artificially taut
  const overTautGuard =
    !inCruzoNow &&
    actionMode !== 'soltar_controle' &&
    sim.kite.tension > 0.86 &&
    (sim.lataoActionTimer ?? 0) > 0.34;
  const finishLataoCutHold =
    inCruzoNow &&
    actionMode === 'puxao_forte' &&
    oppCruzoDmg >= 0.30 &&
    oppCruzoDmg >= selfCruzoDmg - 0.16 &&
    sim.kite.tension < 0.94 &&
    (sim.lataoActionTimer ?? 0) < actionDur + 0.55;
  if (!finishLataoCutHold && ((sim.lataoActionTimer ?? 0) >= actionDur || overTautGuard)) {
    pickNextLataoAction(actionMode);
  }

  const targetTilt =
    sim.lataoTargetTilt ??
    (sim.lataoSide ?? sideToOpp) * computeLataoTiltMag(actionMode, sim.combatCycleCount ?? 0);

  let subMode: BotCombatSubMode;
  const lineStepBase = inCanavialZone ? 0.75 : 1.15;
  const phase2MaxLen = Math.min(
    availableBotStock - 1.5,
    inCanavialZone
      ? Math.min(sim.maxLineLength - 6, plannedLen + 25)
      : sim.maxLineLength - 4,
  );
  const obsHighRiskP2 = Boolean(
    !inCruzoNow && obstacleRisk && (obstacleRisk.linePathRisk > 0.32 || obstacleRisk.riskLevel > 0.50),
  );
  const remainingSpoolP2 = Math.max(0, availableBotStock - sim.kite.lineLength);
  const spoolScaleP2 = remainingSpoolP2 < 24 ? Math.max(0.3, remainingSpoolP2 / 24) : 1.0;

  if (obsHighRiskP2 && sim.kite.lineLength > 28) {
    // Preventive obstacle avoidance in Phase 2/3/4: steer away & climb/reel gently off wires/trees/roofs
    sim.aiPhase = 'reeling';
    actions.soltarTenteio();
    applyTilt(carretilhaDecision.activeMotionSide * 0.68 + carretilhaDecision.suggestTiltBias * 0.35);
    actions.recolherLinha(dt * Math.max(0.95, carretilhaDecision.stepMultiplier));
    subMode = 'recolher_ajuste';
  } else if (actionMode === 'relogio') {
    sim.aiPhase = 'reeling';
    actions.soltarTenteio();
    applyTilt(targetTilt);
    const minSafeLen = inCanavialZone ? 465 : 34;
    if (sim.kite.lineLength > minSafeLen) {
      // Ease off reel-in if tension already near max to avoid snapping/unnatural tension lock
      const tensionEase = sim.kite.tension > 0.90 ? 0.35 : 1.0;
      const reelBoost = !inCanavialZone && depthDiff < -24 ? 2.4 : 1.45;
      actions.recolherLinha(
        dt * lineStepBase * reelBoost * intensityProfile.lineRateMult * tensionEase,
      );
    }
    subMode = 'recolher_ajuste';
  } else if (actionMode === 'puxao_forte') {
    if (
      (!inCruzoNow && absBicoAngle < 0.20) ||
      (inCruzoNow && absBicoAngle < 0.10) ||
      (tooHighInCanavial && absBicoAngle < 1.65)
    ) {
      sim.aiPhase = 'desbique_aim';
      actions.soltarTenteio();
      applyTilt(targetTilt);
    } else {
      sim.aiPhase = 'puxao_sweep';
      actions.puxar();
    }
    subMode = 'puxao_corte';
  } else if (actionMode === 'soltar_controle') {
    sim.aiPhase = 'desbique_calm';
    actions.soltarTenteio();
    applyTilt(targetTilt);
    if (sim.kite.lineLength < phase2MaxLen && remainingSpoolP2 > 0.8 && !obsHighRiskP2) {
      const catchupBoost = !inCanavialZone && depthDiff > 16 ? 2.6 : 1.25;
      const tensionFactor = sim.kite.tension < 0.12 ? 0.55 : sim.kite.tension > 0.72 ? 1.22 : 1.0;
      actions.soltarLinha(
        dt * lineStepBase * catchupBoost * intensityProfile.lineRateMult * tensionFactor * spoolScaleP2,
      );
    } else if (
      !inCruzoNow &&
      carretilhaDecision.mode === 'recolher' &&
      sim.kite.lineLength > (inCanavialZone ? 465 : 34)
    ) {
      // Smoothly reverse to reeling if the kite went too far out or lost wind tension
      actions.recolherLinha(dt * lineStepBase * 0.9 * intensityProfile.lineRateMult);
    }
    subMode = 'soltar_linha';
  } else {
    sim.aiPhase = 'desbique_aim';
    actions.soltarTenteio();
    applyTilt(targetTilt);
    if (
      (depthDiff < -16 || (!activeTarget && carretilhaDecision.mode === 'recolher')) &&
      !inCruzoNow &&
      sim.kite.lineLength > (inCanavialZone ? 465 : 34)
    ) {
      actions.recolherLinha(dt * lineStepBase * 0.85 * intensityProfile.lineRateMult);
    } else if (
      (depthDiff > 16 || needPushBackIntoCanavial || (!activeTarget && carretilhaDecision.mode === 'soltar')) &&
      !tooHighInCanavial &&
      elevDeg < 45 &&
      !obsHighRiskP2 &&
      remainingSpoolP2 > 0.8 &&
      sim.kite.lineLength < phase2MaxLen
    ) {
      actions.soltarLinha(dt * lineStepBase * 0.8 * intensityProfile.lineRateMult * spoolScaleP2);
    }
    subMode = 'tenteio_lateral';
  }

  sim.combatSubMode = subMode;
  return subMode;
}

/**
 * Steps one bot's ground micro-movement, launch sequence, AI state machine, and kite flight physics.
 */
export function stepBotSim(
  sim: BotSimState,
  elapsedTime: number,
  rawDt: number,
  inCruzo: boolean,
  groundHeightFn: (x: number, z: number, hintY?: number) => number,
  activeOtherModels: readonly KiteModelId[] = [],
  rng: () => number = Math.random,
  env?: BotAiEnvironment,
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return;

  const effectiveIntensity = env?.globalCombatIntensity ?? sim.combatIntensity ?? 'normal';
  const intensityProfile = getBotCombatIntensityProfile(effectiveIntensity);

  if (!sim.combatActions) {
    sim.combatActions = createKiteActionsController(sim.kite, sim.modelId);
  }
  const actions = sim.combatActions;
  actions.resetStep();
  if (sim.initialRabiolaMeters === undefined) {
    sim.initialRabiolaMeters = kiteHasRabiola(sim.modelId) ? sim.rabiolaMeters : 0;
  }
  sim.kite.initialRabiolaMeters = kiteHasRabiola(sim.modelId) ? sim.initialRabiolaMeters : 0;
  sim.kite.rabiolaMeters = kiteHasRabiola(sim.modelId) ? sim.rabiolaMeters : 0;
  actions.definirContexto({
    modelId: sim.modelId,
    customization: sim.customization,
    kiteScale: sim.kiteScale,
    lineObstacleContact: env?.lineObstacleContact ?? null,
  });

  // 1. Handle stowed launch sequence AND cut-cooldown / shock reaction / relaunch
  if (sim.kite.mode === 'stowed') {
    sim.aiMode = 'patrol';
    sim.cutReactionTimer = 0;
    if ((sim.launchDelay ?? 0) > 0) {
      sim.launchDelay = Math.max(0, (sim.launchDelay ?? 0) - dt);
      sim.launchPhaseActive = false;
      sim.launchProgress = 0;
      const readyYaw = computeSafeDownwindYaw(sim);
      let yawDiff = readyYaw - sim.player.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      sim.player.yaw += yawDiff * (1 - Math.exp(-3.0 * dt));
      return;
    }

    sim.launchPhaseActive = true;
    const nextProgress = Math.min(1, (sim.launchProgress ?? 0) + dt / 0.85);
    sim.launchProgress = nextProgress;

    const launchYaw = computeSafeDownwindYaw(sim);
    let yawDiff = launchYaw - sim.player.yaw;
    while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    sim.player.yaw += yawDiff * (1 - Math.exp(-9.0 * dt));

    if (nextProgress >= 1) {
      sim.launchPhaseActive = false;
      sim.launchProgress = 0;
      sim.player.yaw = launchYaw;
      launchKite(sim.kite, sim.player);
      sim.kite.maxLineLength = sim.maxLineLength;
      sim.kite.lineLength = Math.min(sim.maxLineLength, 10.5);
      sim.kite.targetLineLength = Math.min(sim.maxLineLength, 18.0);
      sim.aiPhase = 'desbique_calm';
      sim.aiTimer = 0;
      sim.aiDuration = 1.6;
      sim.aiManeuver = 'descarregar';
      sim.aiManeuverTimer = 0;
      sim.aiManeuverDuration = 2.0;
      sim.tenteioDir = sim.spinSign >= 0 ? 1 : -1;
      sim.aiTargetBicoAngle = (sim.tenteioDir ?? 1) * 0.52;
      sim.combatSubMode = 'tenteio_lateral';
      sim.combatTimer = 0;
      sim.combatDuration = 0.2;
    }
    return;
  }

  if (sim.kite.mode !== 'flying') {
    sim.aiMode = 'cut_shock';
    sim.aiTargetId = null;
    if (sim.cutReactionTimer > 0) {
      sim.cutReactionTimer = Math.max(0, sim.cutReactionTimer - dt);
    }
    if (sim.cutCooldown > 0) {
      sim.cutCooldown = Math.max(0, sim.cutCooldown - dt * intensityProfile.respawnSpeedMult);
    }
    if (sim.cutCooldown <= 0 && sim.kite.mode === 'lost') {
      const nextSpec = pickNextBotKiteSpec(
        sim.name,
        sim.modelId,
        activeOtherModels,
        rng,
        sim.placementSpec,
      );
      sim.modelId = nextSpec.modelId;
      sim.kiteName = nextSpec.kiteName;
      sim.kiteScale = nextSpec.kiteScale;
      sim.lineId = sim.placementSpec?.lineId ?? nextSpec.lineId;
      sim.rabiolaMeters = nextSpec.rabiolaMeters;
      sim.initialRabiolaMeters = kiteHasRabiola(nextSpec.modelId) ? nextSpec.rabiolaMeters : 0;
      sim.kite.initialRabiolaMeters = sim.initialRabiolaMeters;
      sim.kite.rabiolaMeters = sim.initialRabiolaMeters;
      sim.rabiolaPalette = [...nextSpec.rabiolaPalette];
      sim.customization = cloneCustomization(nextSpec.customization);
      sim.kiteSerial += 1;
      const relaunchHash = hashPlacementId(sim.id, sim.kiteSerial);
      const relaunchPlan = isPipaoLataoBot(sim.placementSpec)
        ? computePipaoLataoPlan(
            sim.homeX,
            sim.homeZ,
            sim.placementSpec,
            sim.aiSeed,
            sim.kiteSerial,
            relaunchHash,
            rng,
          )
        : null;
      const remainingBotStock = Math.max(
        0,
        sim.lineStockMeters ?? sim.maxLineLength,
      );
      if (remainingBotStock < 18) {
        // Spool is empty: bot equips a fresh replacement spool without duplicating old meters
        const freshCapacity = relaunchPlan
          ? relaunchPlan.maxLineLength
          : rollBotMaxLineLength(rng);
        sim.lineStockMeters = freshCapacity;
        sim.initialLineStockMeters = freshCapacity;
        sim.maxLineLength = freshCapacity;
      } else {
        // Continue with the exact remaining meters still on this bot's carretilha
        sim.maxLineLength = remainingBotStock;
        sim.lineStockMeters = remainingBotStock;
      }
      sim.desiredLineLength = relaunchPlan
        ? Math.min(sim.maxLineLength, relaunchPlan.plannedLineLength)
        : Math.min(
            sim.maxLineLength,
            sim.placementSpec?.targetLineLength ??
              Math.min(
                sim.maxLineLength,
                65 + rng() * Math.min(260, Math.max(20, sim.maxLineLength - 65)),
              ),
          );
      if (relaunchPlan) {
        sim.lataoPhase = 'soltar_linha';
        sim.lataoPlannedLineLength = relaunchPlan.plannedLineLength;
        sim.lataoPhaseTime = 0;
        sim.lataoRelogioTargetLen = isInPipaoCanavialZone(sim.homeX, sim.homeZ)
          ? Math.max(450, Math.round(relaunchPlan.plannedLineLength * 0.78))
          : Math.max(52, Math.round(relaunchPlan.plannedLineLength * 0.78));
        sim.lataoStyle = relaunchPlan.style;
        sim.lataoActionMode = 'soltar_controle';
        sim.lataoActionTimer = 0;
        sim.lataoActionDuration = 1.6;
        sim.lataoCanavialTargetX = relaunchPlan.canavialTargetX;
        sim.lataoCanavialTargetZ = relaunchPlan.canavialTargetZ;
      }
      sim.cutReactionTimer = 0;
      sim.picotadaReactionTimer = 0;
      sim.aiMode = 'patrol';
      sim.combatSubMode = 'tenteio_lateral';
      sim.combatTimer = 0;
      sim.combatDuration = 0.2;
      if (sim.isManualBot) {
        sim.kite.mode = 'stowed';
        sim.kite.lineLength = 10.5;
        sim.kite.targetLineLength = 10.5;
        sim.launchDelay = 0.2;
        sim.launchPhaseActive = false;
        sim.launchProgress = 0;
      } else {
        launchKite(sim.kite, sim.player);
        sim.kite.maxLineLength = sim.maxLineLength;
        sim.kite.lineLength = Math.min(sim.maxLineLength, 45);
        sim.kite.targetLineLength = Math.min(sim.maxLineLength, sim.desiredLineLength);
        sim.aiPhase = 'desbique_calm';
        sim.aiTimer = 0;
        sim.aiDuration = 1.6;
      }
    } else if (sim.kite.mode === 'lost') {
      sim.kite.lostTimer += dt;
    }
    return;
  }

  if (sim.picotadaReactionTimer > 0) {
    sim.picotadaReactionTimer = Math.max(0, sim.picotadaReactionTimer - dt);
  }

  // 2. Natural footwork around home spot (tighter sway radius on rooftops/lajes so bot never drops off edge)
  sim.walkPhase += dt * (sim.aiPhase === 'puxao_sweep' ? 1.55 : 0.8);
  const swayAmpX = sim.isRooftop ? 0.38 : sim.region === 'favela_laje' ? 0.9 : 1.35;
  const swayAmpZ = sim.isRooftop ? 0.28 : sim.region === 'favela_laje' ? 0.6 : 0.9;
  let targetX = sim.homeX + Math.sin(sim.walkPhase) * swayAmpX;
  let targetZ = sim.homeZ + Math.cos(sim.walkPhase * 0.7) * swayAmpZ;
  if (env?.lineObstacleContact?.snagged && env.lineObstacleContact.snagPoint) {
    const sp = env.lineObstacleContact.snagPoint;
    const toKiteX = sim.kite.x - sim.player.x;
    const toKiteZ = sim.kite.z - sim.player.z;
    const chordLen = Math.hypot(toKiteX, toKiteZ) || 1;
    const sideX = -toKiteZ / chordLen;
    const sideZ = toKiteX / chordLen;
    const snagLat = (sp.x - sim.player.x) * sideX + (sp.z - sim.player.z) * sideZ;
    const escapeSign = snagLat >= 0 ? 1 : -1;
    targetX = sim.homeX + sideX * escapeSign * swayAmpX;
    targetZ = sim.homeZ + sideZ * escapeSign * swayAmpZ;
  }
  const prevX = sim.player.x;
  const prevZ = sim.player.z;
  const stepBlend = 1 - Math.exp(-2.8 * dt);
  sim.player.x += (targetX - sim.player.x) * stepBlend;
  sim.player.z += (targetZ - sim.player.z) * stepBlend;
  let sampledY: number;
  if (
    sim.lastPlayerGroundY !== undefined &&
    Math.abs(sim.player.x - (sim.lastPlayerGroundX ?? 0)) < 0.12 &&
    Math.abs(sim.player.z - (sim.lastPlayerGroundZ ?? 0)) < 0.12
  ) {
    sampledY = sim.lastPlayerGroundY;
  } else {
    sampledY = groundHeightFn(sim.player.x, sim.player.z, sim.homeY);
    sim.lastPlayerGroundX = sim.player.x;
    sim.lastPlayerGroundZ = sim.player.z;
    sim.lastPlayerGroundY = sampledY;
  }
  if (sim.isRooftop && sim.homeY != null) {
    sim.player.y = Math.max(sim.homeY - 0.08, Math.min(sim.homeY + 0.12, sampledY < sim.homeY - 0.5 ? sim.homeY : sampledY));
  } else {
    sim.player.y = sampledY;
  }
  sim.player.vx = (sim.player.x - prevX) / dt;
  sim.player.vz = (sim.player.z - prevZ) / dt;
  sim.player.walkDistance += Math.hypot(sim.player.x - prevX, sim.player.z - prevZ);

  // Orient bot smoothly toward its flying kite
  const dxK = sim.kite.x - sim.player.x;
  const dzK = sim.kite.z - sim.player.z;
  const targetYaw = Math.atan2(-dxK, -dzK);
  let yawDiff = targetYaw - sim.player.yaw;
  while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
  while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
  sim.player.yaw += yawDiff * (1 - Math.exp(-4.5 * dt));

  // 3. Tactical Perception & Autonomous AI Control (strictly via KiteControlInput -> stepKitePhysics)
  sim.aiTimer += dt;
  if (sim.aiTimer >= sim.aiDuration) {
    nextPhase(sim, inCruzo, elapsedTime);
  }
  if (!sim.aiManeuver || !sim.aiManeuverDuration) {
    sim.aiManeuver = 'descarregar';
    sim.aiManeuverTimer = 0;
    sim.aiManeuverDuration = 1.8;
    sim.tenteioDir = sim.spinSign >= 0 ? 1 : -1;
    sim.aiTargetBicoAngle = sim.tenteioDir * 0.56;
  }
  sim.aiManeuverTimer = (sim.aiManeuverTimer ?? 0) + dt;
  if (sim.aiManeuverTimer >= (sim.aiManeuverDuration ?? 1.6)) {
    advanceBotPatrolManeuver(sim, elapsedTime);
  }

  let groundBelowKite: number;
  if (
    sim.lastGroundBelowKite !== undefined &&
    sim.kite.y > sim.lastGroundBelowKite + 16 &&
    Math.abs(sim.kite.x - (sim.lastGroundKiteX ?? 0)) < 3.5 &&
    Math.abs(sim.kite.z - (sim.lastGroundKiteZ ?? 0)) < 3.5
  ) {
    groundBelowKite = sim.lastGroundBelowKite;
  } else {
    groundBelowKite = groundHeightFn(sim.kite.x, sim.kite.z);
    sim.lastGroundBelowKite = groundBelowKite;
    sim.lastGroundKiteX = sim.kite.x;
    sim.lastGroundKiteZ = sim.kite.z;
  }
  const pipaoLatao = isPipaoLataoBot(sim.placementSpec);
  const lataoCanavialFlight =
    pipaoLatao && (sim.lataoPhase === 'soltar_linha' || isInPipaoCanavialZone(sim.homeX, sim.homeZ));
  const clearanceAboveGround = sim.kite.y - groundBelowKite;
  const horizDistFromBot = Math.max(4, Math.hypot(sim.kite.x - sim.player.x, sim.kite.z - sim.player.z));
  const altAboveBot = sim.kite.y - sim.player.y;
  const minSafeSlope =
    lataoCanavialFlight && horizDistFromBot > 110
      ? 0.068
      : pipaoLatao && horizDistFromBot > 90
        ? 0.14
        : 0.23;
  const tooLowAngle = altAboveBot < horizDistFromBot * minSafeSlope;
  const tooLowGround = pipaoLatao
    ? clearanceAboveGround < 9.5 || (clearanceAboveGround < 14.5 && sim.kite.bicoDirY < -0.18)
    : clearanceAboveGround < 6.5 || (clearanceAboveGround < 11.5 && sim.kite.bicoDirY < -0.04);
  const lowSafety = tooLowGround || tooLowAngle;
  const tooOverhead = altAboveBot > horizDistFromBot * 1.48 && horizDistFromBot > 6.5;
  const combatTooOverhead = altAboveBot > horizDistFromBot * 1.72 && horizDistFromBot > 6.5;

  // True physical instability & branch snag detection
  const absBicoAngle = Math.abs(sim.kite.bicoAngle);
  const bicoUpright = absBicoAngle < 0.72;
  const isInvertedOrDiving = pipaoLatao
    ? absBicoAngle > 2.24 ||
      Math.abs(sim.kite.bicoAngVel) > 7.4 ||
      (clearanceAboveGround < 16.5 && sim.kite.bicoDirY < -0.22)
    : sim.kite.bicoDirY < -0.22 || absBicoAngle > 1.72 || Math.abs(sim.kite.bicoAngVel) > 6.4;
  const isStalling =
    sim.kite.tension < 0.06 &&
    sim.kite.vy < -1.4 &&
    clearanceAboveGround < (pipaoLatao ? 12.5 : 14.0) &&
    altAboveBot > 5.0;
  const lineBranchSnagged = Boolean(env?.lineObstacleContact?.snagged);

  const windSpd = Math.hypot(sim.kite.windX, sim.kite.windZ);
  const strongGust = windSpd > 9.4;
  const weakWind = windSpd < 5.4;
  const windInv = windSpd > 1e-4 ? 1 / windSpd : 1;
  const windDirX = windSpd > 1e-4 ? sim.kite.windX * windInv : 0;
  const windDirZ = windSpd > 1e-4 ? sim.kite.windZ * windInv : 1;

  // Orthonormal basis around bot's own kite line (matches kitePhysics.ts rightX/rightZ sign)
  const myHand = getPlayerHandPosition(sim.player);
  const myLineVx = sim.kite.x - myHand.x;
  const myLineVy = sim.kite.y - myHand.y;
  const myLineVz = sim.kite.z - myHand.z;
  const myLineVecLen = Math.hypot(myLineVx, myLineVy, myLineVz) || 1;
  const myLineDirX = myLineVx / myLineVecLen;
  const myLineDirY = myLineVy / myLineVecLen;
  const myLineDirZ = myLineVz / myLineVecLen;
  let myRightX = -myLineDirZ;
  let myRightZ = myLineDirX;
  const myRightLen = Math.hypot(myRightX, myRightZ) || 1;
  myRightX /= myRightLen;
  myRightZ /= myRightLen;

  const combatStyle = resolveBotCombatStyle(sim);
  const styleProfile = BOT_STYLE_PROFILES[combatStyle];

  const myLineSpec = getLineTypeSpec(sim.lineId);
  const engageRadius = lataoCanavialFlight
    ? Math.max(intensityProfile.engageRadius, 380)
    : intensityProfile.engageRadius * styleProfile.huntRadiusMult;

  let chosenOpponent: BotAiOpponentInfo | null = null;
  let chosenScore = -Infinity;
  let chosenDist = engageRadius;
  let chosenSegDist = engageRadius;
  let chosenSinCross = 0.5;
  _stepChosenOppBase.x = sim.player.x;
  _stepChosenOppBase.y = sim.player.y + 1.4;
  _stepChosenOppBase.z = sim.player.z;
  _stepChosenOppLinePt.x = sim.kite.x;
  _stepChosenOppLinePt.y = sim.kite.y;
  _stepChosenOppLinePt.z = sim.kite.z;
  _stepChosenOppLineDir.x = 0;
  _stepChosenOppLineDir.y = 0;
  _stepChosenOppLineDir.z = 1;
  _stepChosenMyLinePt.x = sim.kite.x;
  _stepChosenMyLinePt.y = sim.kite.y;
  _stepChosenMyLinePt.z = sim.kite.z;
  let chosenMyLineParam = 1;
  let chosenOppLineParam = 1;
  let cruzoOpponent: BotAiOpponentInfo | null = null;
  let nearestThreatOpp: BotAiOpponentInfo | null = null;
  let nearestThreatSegDist = Infinity;
  let nearestThreatPredDist = Infinity;
  let nearestThreatClosingSpeed = 0;
  _stepNearestThreatLineDir.x = 0;
  _stepNearestThreatLineDir.y = 0;
  _stepNearestThreatLineDir.z = 1;

  if (env && env.opponents.length > 0) {
    for (let i = 0; i < env.opponents.length; i++) {
      const opp = env.opponents[i];
      if (opp.id === sim.id) continue;
      const isCruzoOpp = Boolean(
        opp.inCruzoWithMe || (env.cruzoOpponentIds !== undefined && env.cruzoOpponentIds.has(opp.id)),
      );
      if (isCruzoOpp) {
        cruzoOpponent = opp;
      }
      const d = Math.hypot(
        opp.kiteX - sim.kite.x,
        opp.kiteY - sim.kite.y,
        opp.kiteZ - sim.kite.z,
      );

      // Estimate opponent 3D line segment (playerHand -> oppKite) to evaluate true line-to-line crossing distance & angle
      const oppBaseX = opp.playerX ?? opp.kiteX - windDirX * opp.lineLength * 0.68;
      const oppBaseY = (opp.playerY ?? sim.player.y) + 1.4;
      const oppBaseZ = opp.playerZ ?? opp.kiteZ - windDirZ * opp.lineLength * 0.68;
      const segPair = closestSegmentPair3DInto(
        myHand.x,
        myHand.y,
        myHand.z,
        sim.kite.x,
        sim.kite.y,
        sim.kite.z,
        oppBaseX,
        oppBaseY,
        oppBaseZ,
        opp.kiteX,
        opp.kiteY,
        opp.kiteZ,
        _stepSegPairScratch,
      );
      const segDist = Math.sqrt(Math.max(0, segPair.distSq));
      const effectiveDist = Math.min(d, segDist * 1.12);

      const oVx = opp.kiteX - oppBaseX;
      const oVy = opp.kiteY - oppBaseY;
      const oVz = opp.kiteZ - oppBaseZ;
      const oLen = Math.hypot(oVx, oVy, oVz) || 1;
      const oDx = oVx / oLen;
      const oDy = oVy / oLen;
      const oDz = oVz / oLen;

      // Predictive closing threat toward bot's line (catches fast-closing attackers before they snap pull)
      const relVx = opp.kiteVx - sim.kite.vx;
      const relVy = opp.kiteVy - sim.kite.vy;
      const relVz = opp.kiteVz - sim.kite.vz;
      const toMySegX = segPair.c1x - segPair.c2x;
      const toMySegY = segPair.c1y - segPair.c2y;
      const toMySegZ = segPair.c1z - segPair.c2z;
      const toMySegLen = Math.hypot(toMySegX, toMySegY, toMySegZ);
      const closingSpeed =
        toMySegLen > 1e-4
          ? (relVx * toMySegX + relVy * toMySegY + relVz * toMySegZ) / toMySegLen
          : 0;
      const predSegDist = Math.max(0, segDist - Math.max(0, closingSpeed) * 0.30);
      const isClosingOrTight = closingSpeed > 0.35 || segDist < 2.25;
      const isActiveThreat =
        isClosingOrTight &&
        ((opp.isPulling && opp.tension > 0.44) ||
          (closingSpeed > 2.0 && predSegDist < 4.5 && opp.tension > 0.14));

      if (isActiveThreat && predSegDist < nearestThreatPredDist) {
        nearestThreatSegDist = segDist;
        nearestThreatPredDist = predSegDist;
        nearestThreatClosingSpeed = closingSpeed;
        nearestThreatOpp = opp;
        _stepNearestThreatLineDir.x = oDx;
        _stepNearestThreatLineDir.y = oDy;
        _stepNearestThreatLineDir.z = oDz;
      }

      if (!isCruzoOpp && effectiveDist > engageRadius) continue;

      const cX = myLineDirY * oDz - myLineDirZ * oDy;
      const cY = myLineDirZ * oDx - myLineDirX * oDz;
      const cZ = myLineDirX * oDy - myLineDirY * oDx;
      const sinCross = Math.hypot(cX, cY, cZ);

      const oppSpec = getLineTypeSpec(opp.lineId);
      const powerAdvantage = (myLineSpec.cutPower - oppSpec.cutPower) * 18;
      const isOppVulnerable =
        (!opp.isPulling && opp.tension < 0.44) ||
        opp.kiteVy < -2.0 ||
        Math.abs(opp.bicoAngle ?? 0) > 1.15;
      const slackBonus = isOppVulnerable ? 32 : opp.isPulling ? -2 : 8;
      const depthDelta = Math.abs(sim.kite.lineLength - opp.lineLength);
      const crossAngleBonus = sinCross * 18;
      const lineCrossBonus = Math.max(0, 52 - segDist * 1.5);
      const cruzoPriority = isCruzoOpp ? 185 : 0;
      const styleHunterBonus = combatStyle === 'agressivo_cacador' && isOppVulnerable ? 14 : 0;
      // Wind-corridor & multi-bot formation awareness:
      // Prefer opponents reachable downwind/crosswind with favorable height/line stock instead of blindly pulling against strong wind.
      const toOppX = opp.kiteX - sim.kite.x;
      const toOppZ = opp.kiteZ - sim.kite.z;
      const toOppHoriz = Math.hypot(toOppX, toOppZ) || 1;
      const windChaseDot = (toOppX * windDirX + toOppZ * windDirZ) / toOppHoriz;
      const upwindPenalty = windSpd > 6.5 && windChaseDot < -0.55 && segDist > 16 ? 18 : 0;
      const stockRatio = sim.maxLineLength > 1 ? sim.kite.lineLength / sim.maxLineLength : 1;
      const lowStockPenalty = opp.lineLength > sim.maxLineLength + 10 ? 22 : stockRatio > 0.92 && opp.lineLength > sim.kite.lineLength + 8 ? 12 : 0;
      const myHeightAdv = sim.kite.y - opp.kiteY;
      const altControlBonus = Math.abs(myHeightAdv) < 12 ? 8 : myHeightAdv > 4 && myHeightAdv < 26 ? 5 : 0;
      const crossReadyBonus = sinCross > 0.45 && segDist < 22 ? 12 : 0;
      // Front-bot awareness: if 2+ opponents are behind/upwind along the wind corridor, favor the closest reachable line to cut cleanly
      const oppIsBehindInWind = windChaseDot < -0.18;
      const frontCutBonus = oppIsBehindInWind && segDist < 28 && opp.tension >= 0.35 ? 10 : 0;
      const score =
        cruzoPriority +
        lineCrossBonus +
        (engageRadius - effectiveDist) +
        powerAdvantage +
        slackBonus +
        styleHunterBonus +
        crossAngleBonus +
        altControlBonus +
        crossReadyBonus +
        frontCutBonus -
        upwindPenalty -
        lowStockPenalty -
        depthDelta * 0.12;

      if (score > chosenScore) {
        chosenScore = score;
        chosenDist = d;
        chosenSegDist = segDist;
        chosenSinCross = sinCross;
        _stepChosenOppBase.x = oppBaseX;
        _stepChosenOppBase.y = oppBaseY;
        _stepChosenOppBase.z = oppBaseZ;
        _stepChosenOppLinePt.x = segPair.c2x;
        _stepChosenOppLinePt.y = segPair.c2y;
        _stepChosenOppLinePt.z = segPair.c2z;
        _stepChosenOppLineDir.x = oDx;
        _stepChosenOppLineDir.y = oDy;
        _stepChosenOppLineDir.z = oDz;
        _stepChosenMyLinePt.x = segPair.c1x;
        _stepChosenMyLinePt.y = segPair.c1y;
        _stepChosenMyLinePt.z = segPair.c1z;
        chosenMyLineParam = segPair.t1;
        chosenOppLineParam = segPair.t2;
        chosenOpponent = opp;
      }
    }
  }

  const activeTarget = cruzoOpponent ?? chosenOpponent;
  const oppLineSpec = activeTarget ? getLineTypeSpec(activeTarget.lineId) : null;
  const outmatched = Boolean(
    oppLineSpec && oppLineSpec.cutPower > myLineSpec.cutPower * 1.32,
  );

  // Evaluate real Aparo opportunities against airborne drifting severed kites
  let chosenAparo: BotAiAparoTarget | null = null;
  let chosenAparoUrgency = -Infinity;
  if (env?.aparoTargets && env.aparoTargets.length > 0 && !env.rabiolaSnagged) {
    for (let i = 0; i < env.aparoTargets.length; i++) {
      const t = env.aparoTargets[i];
      if (t.collected || t.hasLanded || t.hookedToPlayer) continue;
      if (t.hookedToBotId && t.hookedToBotId !== sim.id) continue;
      if (t.botId === sim.id) continue;

      const dKite = Math.hypot(t.kiteX - sim.kite.x, t.kiteY - sim.kite.y, t.kiteZ - sim.kite.z);
      const dHand = Math.hypot(t.kiteX - myHand.x, t.kiteY - myHand.y, t.kiteZ - myHand.z);
      if (t.hookedToBotId === sim.id) {
        chosenAparo = t;
        chosenAparoUrgency = 1000;
        break;
      }
      if (dHand > sim.maxLineLength + 18) continue;
      const gBelow = groundHeightFn(t.kiteX, t.kiteZ);
      const cutClearance = t.kiteY - gBelow;
      if (cutClearance < 3.2 || dKite > 92) continue;

      // Closest point along bot's line to the drifting kite
      const segDot = Math.max(
        0.15,
        Math.min(
          1,
          ((t.kiteX - myHand.x) * myLineVx +
            (t.kiteY - myHand.y) * myLineVy +
            (t.kiteZ - myHand.z) * myLineVz) /
            Math.max(1, myLineVecLen * myLineVecLen),
        ),
      );
      const nearX = myHand.x + myLineVx * segDot;
      const nearY = myHand.y + myLineVy * segDot;
      const nearZ = myHand.z + myLineVz * segDot;
      const distToLine = Math.hypot(t.kiteX - nearX, t.kiteY - nearY, t.kiteZ - nearZ);

      const urgency = (95 - Math.min(dKite, distToLine * 1.15)) + Math.min(24, cutClearance * 1.1);
      if (urgency > chosenAparoUrgency) {
        chosenAparoUrgency = urgency;
        chosenAparo = t;
      }
    }
  }

  const shouldPursueAparo = Boolean(
    chosenAparo &&
      (chosenAparo.hookedToBotId === sim.id ||
        (!(pipaoLatao && sim.lataoPhase === 'soltar_linha') &&
          !(lataoCanavialFlight && chosenDist > 55) &&
          !cruzoOpponent &&
          (!activeTarget || chosenDist > 26 || chosenAparoUrgency > chosenScore * 0.72))),
  );

  // Proactive & reactive tactical threat perception:
  // - Rabiola snag / picotada shock
  // - Losing cruzo wear trade (selfCutDamage rising ahead of oppCutDamage)
  // - Outmatched or slack under heavy opponent pull inside cruzo
  // - Predictive approach threat when a pulling or fast-closing opponent sweeps toward bot's line
  const cruzoHintForThreat = env?.cruzoHintsByBotId?.get(sim.id);
  const selfCruzoDmg = cruzoHintForThreat?.selfCutDamage ?? 0;
  const oppCruzoDmg = cruzoHintForThreat?.oppCutDamage ?? 0;
  const winningCruzoTrade = Boolean(
    cruzoOpponent && oppCruzoDmg > selfCruzoDmg + 0.08 && sim.kite.tension >= 0.42 && !outmatched,
  );
  const oppThreatSpec = nearestThreatOpp ? getLineTypeSpec(nearestThreatOpp.lineId) : null;
  const botStrongCounterReady = Boolean(
    sim.kite.isPulling &&
      sim.kite.tension > 0.65 &&
      (!oppThreatSpec || myLineSpec.cutPower >= oppThreatSpec.cutPower),
  );
  const proactiveApproachThreat = Boolean(
    !cruzoOpponent &&
      nearestThreatOpp &&
      !botStrongCounterReady &&
      ((nearestThreatSegDist < styleProfile.proactiveThreatDist &&
        nearestThreatOpp.isPulling &&
        nearestThreatOpp.tension > (combatStyle === 'defensivo_esquivo' ? 0.46 : 0.56)) ||
        (nearestThreatPredDist < styleProfile.proactiveThreatDist * 0.9 &&
          nearestThreatClosingSpeed > (combatStyle === 'defensivo_esquivo' ? 1.8 : 2.6) &&
          sim.kite.tension < (combatStyle === 'defensivo_esquivo' ? 0.54 : 0.42))),
  );
  const threatTarget = cruzoOpponent ?? (proactiveApproachThreat ? nearestThreatOpp : activeTarget);
  const isThreatened = Boolean(
    env?.rabiolaSnagged ||
      sim.picotadaReactionTimer > 0.25 ||
      proactiveApproachThreat ||
      (cruzoOpponent &&
        !winningCruzoTrade &&
        ((outmatched &&
          cruzoOpponent.isPulling &&
          cruzoOpponent.tension > 0.56) ||
          (selfCruzoDmg > styleProfile.cruzoEvadeDmgThresh &&
            selfCruzoDmg > oppCruzoDmg + styleProfile.cruzoEvadeDmgLead) ||
          (cruzoOpponent.isPulling &&
            cruzoOpponent.tension > 0.54 &&
            sim.kite.tension < styleProfile.cruzoSlackEvade * 0.85 &&
            oppCruzoDmg < 0.25))),
  );

  const wrapBicoErr = (targetAngle: number): number =>
    wrapBicoAngleErr(targetAngle, sim.kite.bicoAngle);

  if (!sim.combatStats) {
    sim.combatStats = { puxoes: 0, tenteios: 0, soltarLinhas: 0, directionChanges: 0 };
  }
  const prevSubMode = sim.combatSubMode;
  const prevTargetSide = sim.combatTargetSide ?? (sim.spinSign >= 0 ? 1 : -1);
  let nextCombatSubMode = sim.combatSubMode ?? 'tenteio_lateral';

  const availableBotStock = Math.max(
    0,
    Math.min(sim.maxLineLength, sim.lineStockMeters ?? sim.maxLineLength),
  );
  sim.maxLineLength = availableBotStock;
  sim.kite.maxLineLength = availableBotStock;
  sim.desiredLineLength = Math.min(
    availableBotStock,
    Math.max(Math.min(45, availableBotStock), sim.desiredLineLength),
  );

  // Continuous flight intelligence: obstacle lookahead (trees, wires, poles, buildings),
  // player-to-bot-kite distance, wind direction/strength, tension, speed, and spool stock.
  if (!sim.carretilhaAI) {
    sim.carretilhaAI = createInitialBotCarretilhaState(sim.desiredLineLength);
  }
  const obstacleRisk: BotObstacleRiskResult | null = env?.obstacleIndex
    ? env.obstacleIndex.queryBotFlightObstacleRisk(
        myHand.x,
        myHand.y,
        myHand.z,
        sim.kite.x,
        sim.kite.y,
        sim.kite.z,
        sim.kite.vx,
        sim.kite.vy,
        sim.kite.vz,
        sim.kiteScale,
        _stepObstacleRiskScratch,
      )
    : null;
  const playerPosForAwareness = env?.playerPos ?? null;
  const playerDistToKite = playerPosForAwareness
    ? Math.hypot(
        sim.kite.x - playerPosForAwareness.x,
        sim.kite.y - playerPosForAwareness.y,
        sim.kite.z - playerPosForAwareness.z,
      )
    : null;
  const playerAltDelta = playerPosForAwareness
    ? sim.kite.y - playerPosForAwareness.y
    : null;
  const isPipaoKite = sim.modelId === 'tradicional' && sim.kiteScale >= 1.8;
  const elevDegNow = (Math.atan2(altAboveBot, Math.max(1, horizDistFromBot)) * 180) / Math.PI;
  const horizDirInv = 1 / Math.max(0.5, Math.hypot(myLineVx, myLineVz));
  const carretilhaDecision = evaluateBotCarretilhaDecision(sim.carretilhaAI, {
    aiSeed: sim.aiSeed,
    elapsedTime,
    dt,
    isPipao: isPipaoKite,
    isLatão: pipaoLatao,
    inCanavialZone: lataoCanavialFlight,
    inCruzo: Boolean(cruzoOpponent || inCruzo),
    inActiveDuel: Boolean(activeTarget && (chosenSegDist < 14 || chosenDist < 20)),
    lineLength: sim.kite.lineLength,
    availableStockMeters: availableBotStock,
    distToHand: myLineVecLen,
    horizDistFromBot,
    altAboveBot,
    clearanceAboveGround,
    elevDeg: elevDegNow,
    tension: sim.kite.tension,
    isPulling: sim.kite.isPulling,
    bicoAngle: sim.kite.bicoAngle,
    kiteVx: sim.kite.vx,
    kiteVy: sim.kite.vy,
    kiteVz: sim.kite.vz,
    windSpeed: windSpd,
    windDirX,
    windDirZ,
    kiteDirFromHandX: myLineVx * horizDirInv,
    kiteDirFromHandZ: myLineVz * horizDirInv,
    myRightX,
    myRightZ,
    playerDistToKite,
    playerAltDelta,
    obstacleRisk,
    lineSnagged: lineBranchSnagged || Boolean(sim.kite.obstacleSnagged),
    plannedLineLength: pipaoLatao
      ? (sim.lataoPlannedLineLength ?? sim.desiredLineLength)
      : sim.placementSpec?.targetLineLength,
    tacticalTargetLength: null,
    intensityRateMult: intensityProfile.lineRateMult,
  });
  const preventiveObstacleAlert = Boolean(
    !cruzoOpponent &&
      !shouldPursueAparo &&
      obstacleRisk &&
      obstacleRisk.hasRisk &&
      (obstacleRisk.riskLevel > 0.44 || obstacleRisk.linePathRisk > 0.36),
  );

  if (lowSafety || isInvertedOrDiving || isStalling || lineBranchSnagged) {
    // 1. True physics recovery via unified actions interface
    sim.aiMode = 'reeling_recover';
    sim.aiTargetId = null;
    const uprightThreshold = 0.56;
    const isClimbingFresh = sim.kite.lineLength < Math.min(28, sim.desiredLineLength * 0.5);
    const climbPulse = Math.sin(elapsedTime * 2.8 + sim.aiSeed) > -0.18;

    if (absBicoAngle > uprightThreshold || sim.kite.bicoDirY < -0.15) {
      const err = wrapBicoErr(0);
      actions.soltarTenteio();
      actions.girarBico(err >= 0 ? 1 : -1);
    } else {
      actions.pararGiro();
      if (bicoUpright && !tooOverhead && (!isClimbingFresh || climbPulse)) {
        actions.puxar();
      } else {
        actions.soltarTenteio();
      }
    }

    if (lineBranchSnagged) {
      if (bicoUpright && sim.kite.tension > 0.40) {
        actions.soltarLinha(dt * 1.9);
      } else {
        actions.recolherLinha(dt * 1.1);
      }
    } else if (
      (isStalling && sim.kite.lineLength > 18) ||
      (altAboveBot < 4.5 && sim.kite.lineLength > 26)
    ) {
      actions.recolherLinha(dt * (isStalling ? 1.55 : 1.15));
    } else if (
      bicoUpright &&
      sim.kite.lineLength < Math.min(sim.maxLineLength, sim.desiredLineLength) - 1.5
    ) {
      actions.soltarLinha(dt * (strongGust ? 2.8 : 2.1));
    }
  } else if (shouldPursueAparo && chosenAparo) {
    // 2. Real Aparo opportunity: steer line cleanly across drifting cut kite and reel in when hooked
    sim.aiMode = 'hunting_aparo';
    sim.aiTargetId = chosenAparo.cutId;

    if (chosenAparo.hookedToBotId === sim.id) {
      // Calm, gradual post-aparo recovery: keep kite stable and reel slowly according to real line tension
      const err = wrapBicoErr(0);
      if (absBicoAngle > 0.46) {
        actions.soltarTenteio();
        actions.girarBico(err >= 0 ? 1 : -1);
      } else {
        actions.pararGiro();
        actions.soltarTenteio();
      }
      if (sim.kite.lineLength > 16) {
        const calmReelRate =
          sim.kite.tension > 0.72
            ? 0.58
            : sim.kite.tension > 0.48
              ? 0.92
              : 1.24;
        actions.recolherLinha(dt * calmReelRate);
      }
    } else {
      const leadSec = 0.48;
      const weave = Math.sin(elapsedTime * 2.2 + sim.aiSeed) * 3.8;
      const aimX = chosenAparo.kiteX + chosenAparo.vx * leadSec + myRightX * weave;
      const aimY = Math.max(myHand.y + 6.5, chosenAparo.kiteY + chosenAparo.vy * leadSec + 1.2);
      const aimZ = chosenAparo.kiteZ + chosenAparo.vz * leadSec + myRightZ * weave;

      const toX = aimX - sim.kite.x;
      const toY = aimY - sim.kite.y;
      const toZ = aimZ - sim.kite.z;
      const toLen = Math.hypot(toX, toY, toZ) || 1;
      const latDot = toX * myRightX + toZ * myRightZ;
      const latNorm = Math.max(-1, Math.min(1, latDot / Math.max(4, toLen)));
      const desiredTilt =
        Math.abs(latNorm) > 0.14
          ? Math.sign(latNorm) * (0.46 + Math.abs(latNorm) * 0.48)
          : (Math.sin(elapsedTime * 2.4 + sim.aiSeed) >= 0 ? 1 : -1) * 0.45;
      const bicoErr = wrapBicoErr(desiredTilt);
      const align =
        (sim.kite.bicoDirX * toX + sim.kite.bicoDirY * toY + sim.kite.bicoDirZ * toZ) / toLen;
      const aparoPulse = Math.sin(elapsedTime * 2.9 + sim.aiSeed);

      if (tooOverhead) {
        actions.soltarTenteio();
        if (absBicoAngle < 0.9) {
          actions.girarBico(bicoErr >= 0 ? 1 : -1);
        }
        actions.soltarLinha(dt * 3.4);
      } else if (align > 0.42 && absBicoAngle > 0.22 && absBicoAngle < 1.18 && aparoPulse > -0.25) {
        actions.puxar();
      } else {
        actions.soltarTenteio();
        if (Math.abs(bicoErr) > 0.14 && absBicoAngle < 1.08) {
          actions.girarBico(bicoErr >= 0 ? 1 : -1);
        }
      }

      const targetDistFromHand = Math.min(
        sim.maxLineLength,
        Math.max(26, Math.hypot(aimX - myHand.x, aimY - myHand.y, aimZ - myHand.z) + 3.0),
      );
      if (sim.kite.lineLength < targetDistFromHand - 3.0) {
        actions.soltarLinha(dt * 3.2);
      } else if (sim.kite.lineLength > targetDistFromHand + 3.5) {
        actions.recolherLinha(dt * 2.7);
      }
    }
  } else if (pipaoLatao) {
    // 2.5 Exclusive Bot Pipa Latão-Festival 4-Phase Strategy (Soltar Muita Linha -> Relógio -> Combate -> Contínuo)
    nextCombatSubMode = stepPipaoLataoStrategy({
      sim,
      actions,
      elapsedTime,
      dt,
      effectiveIntensity,
      intensityProfile,
      myHand,
      myRightX,
      myRightZ,
      horizDistFromBot,
      altAboveBot,
      clearanceAboveGround,
      activeTarget,
      cruzoOpponent,
      chosenOppBase: _stepChosenOppBase,
      chosenOppLinePt: _stepChosenOppLinePt,
      chosenOppLineDir: _stepChosenOppLineDir,
      chosenMyLinePt: _stepChosenMyLinePt,
      chosenMyLineParam,
      chosenDist,
      chosenSegDist,
      chosenSinCross,
      isThreatened,
      env,
      carretilhaDecision,
      obstacleRisk,
      availableBotStock,
    });
  } else if (isThreatened && threatTarget) {
    // 3. Multi-vector tactical defense & evasion:
    //    Perpendicular dodge + climb/dive shift + defensive tenteios + escape puxões inside cruzo + timed counter-puxões
    sim.aiMode = 'defending_evade';
    sim.aiTargetId = threatTarget.id;

    const threatLineVec =
      cruzoHintForThreat?.oppLineDir ??
      (proactiveApproachThreat ? _stepNearestThreatLineDir : _stepChosenOppLineDir);
    const threatPerpX = -threatLineVec.z;
    const threatPerpZ = threatLineVec.x;
    const threatPerpLen = Math.hypot(threatPerpX, threatPerpZ) || 1;
    const awayKiteX = sim.kite.x - threatTarget.kiteX;
    const awayKiteZ = sim.kite.z - threatTarget.kiteZ;
    const awayPerpSign = awayKiteX * threatPerpX + awayKiteZ * threatPerpZ >= 0 ? 1 : -1;

    // Vary escape strategy cyclically based on situation so bots never repeat static loops
    const evadeVariant = ((sim.combatCycleCount ?? 0) + Math.floor(elapsedTime * 1.4)) % 3;
    const perpEscapeSign =
      !cruzoOpponent && evadeVariant === 2 && nearestThreatSegDist > 2.2
        ? -awayPerpSign
        : awayPerpSign;

    const oppAboveMe = threatTarget.kiteY > sim.kite.y + 1.8;
    const escapeClimbBias =
      clearanceAboveGround < 14.5
        ? 3.4
        : oppAboveMe && clearanceAboveGround > 16.5 && evadeVariant !== 0
          ? -1.8
          : 2.0 + Math.max(0, sim.kite.y - threatTarget.kiteY) * 0.22;

    let evX = awayKiteX * 0.48 + (threatPerpX / threatPerpLen) * perpEscapeSign * 10.5;
    let evY = escapeClimbBias;
    let evZ = awayKiteZ * 0.48 + (threatPerpZ / threatPerpLen) * perpEscapeSign * 10.5;
    const evLen = Math.hypot(evX, evY, evZ) || 1;
    evX /= evLen;
    evY /= evLen;
    evZ /= evLen;

    const align =
      sim.kite.bicoDirX * evX + sim.kite.bicoDirY * evY + sim.kite.bicoDirZ * evZ;
    const oppCuttingHard = Boolean(
      threatTarget.isPulling && threatTarget.tension > 0.50,
    );
    const evadeBeat = Math.sin(
      elapsedTime * (combatStyle === 'defensivo_esquivo' ? 4.6 : 3.9) +
        sim.aiSeed +
        (sim.combatCycleCount ?? 0) * 0.6,
    );
    const evLat = evX * myRightX + evZ * myRightZ;
    const evSide: -1 | 1 =
      Math.abs(evLat) > 0.14
        ? (evLat >= 0 ? 1 : -1)
        : evadeBeat >= 0
          ? 1
          : -1;
    sim.combatTargetSide = evSide;
    const evTiltMag =
      oppAboveMe && clearanceAboveGround > 16 && evadeVariant !== 0
        ? 1.06 + Math.abs(evadeBeat) * 0.30
        : 0.70 + Math.abs(evadeBeat) * 0.38;
    const evTilt = evSide * evTiltMag;
    const evErr = wrapBicoErr(evTilt);
    const inCruzoThreat = Boolean(cruzoOpponent || cruzoHintForThreat);

    if (
      !oppCuttingHard &&
      (inCruzoThreat ? !combatTooOverhead : !tooOverhead) &&
      (inCruzoThreat || evadeBeat > -0.22) &&
      (align > 0.28 || combatStyle === 'tatico_misto' || inCruzoThreat) &&
      absBicoAngle > 0.22 &&
      absBicoAngle < 1.32
    ) {
      // Timed defensive counter-puxão ("bote na folga") whenever attacker pauses or relaxes pull
      actions.puxar();
      nextCombatSubMode = 'puxao_corte';
    } else if (
      oppCuttingHard &&
      (!inCruzoThreat || selfCruzoDmg > oppCruzoDmg + 0.18) &&
      sim.kite.lineLength > threatTarget.lineLength + 14 &&
      clearanceAboveGround > 14.0 &&
      (evadeVariant === 1 || evadeBeat > 0.12)
    ) {
      // Tactical reel-in pulls the crossing point inward off the opponent's line
      actions.soltarTenteio();
      if (Math.abs(evErr) > 0.14 && absBicoAngle < 1.18) {
        actions.girarBico(evErr >= 0 ? 1 : -1);
      }
      actions.recolherLinha(dt * 2.3);
      nextCombatSubMode = 'recolher_ajuste';
    } else if (
      inCruzoThreat &&
      !tooOverhead &&
      !(outmatched && selfCruzoDmg > oppCruzoDmg + 0.18) &&
      align > -0.14 &&
      absBicoAngle >= 0.64 &&
      absBicoAngle < 1.44
    ) {
      // Inside active cruzo, fire a sharp angled perpendicular counter-puxão without climbing straight overhead
      actions.puxar();
      nextCombatSubMode = 'puxao_corte';
    } else if (!inCruzoThreat && oppCuttingHard && evadeBeat < 0.28 && sim.kite.lineLength < sim.maxLineLength - 2) {
      // Pre-cruzo lateral dodge + largada to slip clear of incoming cut angle
      actions.soltarTenteio();
      if (Math.abs(evErr) > 0.14 && absBicoAngle < 1.24) {
        actions.girarBico(evErr >= 0 ? 1 : -1);
      }
      actions.soltarLinha(dt * (strongGust ? 3.8 : 3.2));
      nextCombatSubMode = 'soltar_linha';
    } else if ((align > 0.42 || evadeBeat > 0.32) && !tooOverhead && absBicoAngle >= 0.24 && absBicoAngle < 1.18) {
      actions.puxar();
      nextCombatSubMode = 'puxao_corte';
    } else {
      // High-agility defensive lateral tenteios to change height and direction cleanly
      actions.soltarTenteio();
      if (Math.abs(evErr) > 0.12 && absBicoAngle < 1.24) {
        actions.girarBico(evErr >= 0 ? 1 : -1);
      }
      if (!inCruzoThreat && sim.kite.lineLength < sim.maxLineLength - 2 && sim.kite.tension > 0.62) {
        actions.soltarLinha(dt * 2.2);
      }
      nextCombatSubMode = 'tenteio_lateral';
    }
    sim.combatSubMode = nextCombatSubMode;
  } else if (activeTarget) {
    // 4. Real Rhythmic Combat Intelligence:
    //    3D full-span line crossing aim + immediate cruzo counter-tension + varied puxões/feints + strategic line control
    sim.aiTargetId = activeTarget.id;
    const cruzoHint = env?.cruzoHintsByBotId?.get(sim.id);
    const inCruzoNow = Boolean(cruzoOpponent || cruzoHint);
    const inActiveDuel = inCruzoNow || chosenSegDist < 11.5 || chosenDist < 15.0;
    sim.aiMode = inActiveDuel ? 'attacking_cruzo' : 'hunting_cruzo';

    const oppVulnerable =
      (!activeTarget.isPulling && activeTarget.tension < 0.44) ||
      activeTarget.kiteVy < -2.0 ||
      Math.abs(activeTarget.bicoAngle ?? 0) > 1.15;

    // Predict opponent kite & crossing span point in 3D (supports crossings anywhere along the line)
    const leadT = inActiveDuel ? 0.18 : 0.40;
    const spanMod = ((sim.combatCycleCount ?? 0) % 3);
    const oppSpanFrac = inActiveDuel
      ? 0.68
      : chosenOppLineParam >= 0.15 && chosenOppLineParam <= 0.92
        ? chosenOppLineParam
        : spanMod === 0
          ? 0.56
          : spanMod === 1
            ? 0.72
            : 0.84;
    const predKiteX = activeTarget.kiteX + activeTarget.kiteVx * leadT;
    const predKiteY = activeTarget.kiteY + activeTarget.kiteVy * leadT;
    const predKiteZ = activeTarget.kiteZ + activeTarget.kiteVz * leadT;
    const fallbackCrossX = _stepChosenOppBase.x + (predKiteX - _stepChosenOppBase.x) * oppSpanFrac;
    const fallbackCrossY = _stepChosenOppBase.y + (predKiteY - _stepChosenOppBase.y) * oppSpanFrac;
    const fallbackCrossZ = _stepChosenOppBase.z + (predKiteZ - _stepChosenOppBase.z) * oppSpanFrac;

    const useMidLineCross = Boolean(
      !cruzoHint &&
        chosenMyLineParam >= 0.14 &&
        chosenMyLineParam <= 0.95 &&
        chosenSegDist < chosenDist * 0.90,
    );
    let anchorPt: Vec3;
    if (cruzoHint) {
      anchorPt = cruzoHint.contactPoint;
    } else if (chosenSegDist < chosenDist * 0.90) {
      _stepAnchorPtScratch.x = _stepChosenOppLinePt.x + activeTarget.kiteVx * leadT * 0.65;
      _stepAnchorPtScratch.y = _stepChosenOppLinePt.y + activeTarget.kiteVy * leadT * 0.65;
      _stepAnchorPtScratch.z = _stepChosenOppLinePt.z + activeTarget.kiteVz * leadT * 0.65;
      anchorPt = _stepAnchorPtScratch;
    } else {
      _stepAnchorPtScratch.x = fallbackCrossX;
      _stepAnchorPtScratch.y = fallbackCrossY;
      _stepAnchorPtScratch.z = fallbackCrossZ;
      anchorPt = _stepAnchorPtScratch;
    }

    // Aim THROUGH the opponent's line plane along sawNorm so the crossing segment slices cleanly across at sharp angle & speed
    const oppLineVec = cruzoHint ? cruzoHint.oppLineDir : _stepChosenOppLineDir;
    const sawPerpX = -oppLineVec.z;
    const sawPerpZ = oppLineVec.x;
    const sawPerpLen = Math.hypot(sawPerpX, sawPerpZ) || 1;
    const sawNormX = sawPerpX / sawPerpLen;
    const sawNormZ = sawPerpZ / sawPerpLen;
    const sawSideAlign = sawNormX * myRightX + sawNormZ * myRightZ;
    const crossDirSign: -1 | 1 = sawSideAlign >= 0 ? 1 : -1;

    const myRefPt = useMidLineCross ? _stepChosenMyLinePt : sim.kite;
    const anchorToBotSign =
      (anchorPt.x - myRefPt.x) * sawNormX + (anchorPt.z - myRefPt.z) * sawNormZ >= 0 ? 1 : -1;
    const anchorLat = (anchorPt.x - myRefPt.x) * myRightX + (anchorPt.z - myRefPt.z) * myRightZ;
    const throughOvershoot = inCruzoNow ? 1.9 : inActiveDuel ? 2.6 : 3.4;
    const aimPtX = anchorPt.x + sawNormX * anchorToBotSign * throughOvershoot;
    const aimPtY = anchorPt.y;
    const aimPtZ = anchorPt.z + sawNormZ * anchorToBotSign * throughOvershoot;

    const spanAmplify = useMidLineCross
      ? Math.min(2.1, 1 / Math.max(0.35, chosenMyLineParam))
      : 1.0;
    const rawOppLat = ((aimPtX - myRefPt.x) * myRightX + (aimPtZ - myRefPt.z) * myRightZ) * spanAmplify;
    const sideToOpp: -1 | 1 =
      Math.abs(rawOppLat) > 0.55
        ? (rawOppLat >= 0 ? 1 : -1)
        : (sim.combatTargetSide ?? crossDirSign);

    // Height & radial depth matching: use true distance from this bot's hand to the crossing anchorPt
    const predOppY = aimPtY;
    const deltaY = useMidLineCross
      ? (predOppY - _stepChosenMyLinePt.y) * Math.min(1.6, spanAmplify)
      : predOppY - sim.kite.y;
    const aimHandDist = Math.hypot(
      anchorPt.x - myHand.x,
      Math.max(myHand.y + 6.0, predOppY) - myHand.y,
      anchorPt.z - myHand.z,
    );
    const angleShift =
      !inCruzoNow && chosenSinCross < 0.30 && chosenSegDist < 24
        ? ((sim.combatCycleCount ?? 0) % 2 === 0 ? 6.0 : -6.0)
        : 0;
    const needMoreLineToReach = sim.kite.lineLength < aimHandDist + 2.0;
    const tooLongForDuel =
      sim.kite.lineLength > aimHandDist + 38 &&
      (deltaY < -6.5 || combatTooOverhead || sim.kite.lineLength > aimHandDist * 1.48 + 18);
    const desiredDepth = Math.min(
      sim.maxLineLength - 1.5,
      Math.max(
        34,
        needMoreLineToReach
          ? aimHandDist + 8.0 + Math.max(0, angleShift)
          : tooLongForDuel
            ? aimHandDist + 14.0
            : sim.kite.lineLength >= aimHandDist + 1.5 && sim.kite.lineLength <= aimHandDist + 34
              ? sim.kite.lineLength + angleShift * 0.5
              : aimHandDist + 10.0 + angleShift,
      ),
    );
    const depthDiff = desiredDepth - sim.kite.lineLength;
    const combatLineCap = Math.min(
      sim.maxLineLength - 1.5,
      Math.max(sim.desiredLineLength + 16, desiredDepth + 16, aimHandDist + 20, 72),
    );

    const computeSliceTiltMag = (cycleIdx: number): number => {
      const pattern = cycleIdx % 3;
      if (combatTooOverhead) {
        return Math.min(1.64, 1.46 + (cycleIdx % 2) * 0.12);
      }
      if (deltaY < -2.0) {
        const diveExtra = Math.min(0.48, (-deltaY - 2.0) * 0.056);
        return Math.min(1.66, 1.16 + diveExtra + (pattern === 1 ? 0.08 : 0));
      }
      if (deltaY > 2.2) {
        return Math.max(0.44, 0.74 - Math.min(0.28, (deltaY - 2.2) * 0.042));
      }
      if (!inCruzoNow && chosenSinCross < 0.30 && chosenSegDist < 24) {
        return 1.06 + (cycleIdx % 2) * 0.18;
      }
      // Mix fast snap tilts (pattern 0) and deep sweeping cuts (pattern 1/2)
      const baseTilt = inCruzoNow ? 0.90 : 0.76;
      return baseTilt + (pattern === 0 ? 0.04 : pattern === 1 ? 0.22 : 0.36);
    };

    if (!sim.combatSubMode || !sim.combatDuration) {
      sim.combatSubMode = 'tenteio_lateral';
      sim.combatTimer = 0;
      sim.combatDuration = Math.max(0.14, intensityProfile.tenteioBurstMin * styleProfile.tenteioMult);
      sim.combatTargetSide = sideToOpp;
      sim.combatTargetTilt = sideToOpp * computeSliceTiltMag(sim.combatCycleCount ?? 0);
    }

    sim.combatTimer = (sim.combatTimer ?? 0) + dt;
    let subMode = sim.combatSubMode;
    const subDur = Math.max(0.08, sim.combatDuration);

    const targetSide = sim.combatTargetSide ?? sideToOpp;
    const targetTilt =
      sim.combatTargetTilt ?? targetSide * computeSliceTiltMag(sim.combatCycleCount ?? 0);
    const bicoErr = wrapBicoErr(targetTilt);

    // Anti-stall & multi-opponent strategy tracking:
    // If an approach stalls without closing crossing distance, switch strategy (give line / reel in / lateral tenteio)
    const prevBestSeg = sim.combatBestSegDist ?? chosenSegDist;
    if (inCruzoNow || chosenSegDist < prevBestSeg - 0.9) {
      sim.combatBestSegDist = chosenSegDist;
      sim.combatStallTimer = 0;
    } else {
      sim.combatStallTimer = (sim.combatStallTimer ?? 0) + dt;
    }
    const stalledApproach = !inCruzoNow && (sim.combatStallTimer ?? 0) > 2.4;
    const myPosToTargetX = activeTarget.kiteX - sim.kite.x;
    const myPosToTargetZ = activeTarget.kiteZ - sim.kite.z;
    const myToTargetLen = Math.hypot(myPosToTargetX, myPosToTargetZ) || 1;
    const chasingHardUpwind =
      !inCruzoNow &&
      windSpd > 6.5 &&
      (myPosToTargetX * windDirX + myPosToTargetZ * windDirZ) / myToTargetLen < -0.58;
    sim.combatStrategyMode = isThreatened
      ? 'defend'
      : stalledApproach || chosenSinCross < 0.28 || chasingHardUpwind
        ? 'reposition'
        : 'attack';

    const switchCombatSubMode = (
      nextMode: BotCombatSubMode,
      nextSide: -1 | 1,
      dur: number,
    ) => {
      const nextCycle = (sim.combatCycleCount ?? 0) + 1;
      sim.combatCycleCount = nextCycle;
      sim.combatSubMode = nextMode;
      sim.combatTimer = 0;
      sim.combatDuration = dur;
      sim.combatTargetSide = nextSide;
      sim.combatTargetTilt = nextSide * computeSliceTiltMag(nextCycle);
      subMode = nextMode;
    };

    const rand01 = (offset: number): number => {
      const s = Math.sin((elapsedTime + offset) * 7.13 + sim.aiSeed * 3.31);
      return 0.5 + 0.5 * s;
    };

    if (subMode === 'tenteio_lateral') {
      const sameSide = Math.sign(sim.kite.bicoAngle || 0.001) === targetSide;
      const angleReady =
        sameSide && absBicoAngle >= 0.26 && Math.abs(bicoErr) < 0.44;
      // Immediate cruzo readiness: never linger slack in active cruzo or against a vulnerable opponent
      const urgentCruzoStrike =
        (inCruzoNow && absBicoAngle >= 0.20 && (sim.kite.tension < 0.52 || activeTarget.isPulling || oppVulnerable)) ||
        (oppVulnerable && chosenSegDist < 14 && absBicoAngle >= 0.24);
      const minAimTime = urgentCruzoStrike
        ? 0.04
        : Math.max(0.09, intensityProfile.tenteioBurstMin * styleProfile.tenteioMult * 0.75);
      const maxAimTime = urgentCruzoStrike
        ? 0.10
        : Math.max(subDur, sameSide ? 0.20 : 0.30);

      if (sim.combatTimer >= maxAimTime || (angleReady && sim.combatTimer >= minAimTime)) {
        const cycle = (sim.combatCycleCount ?? 0) + 1;
        const attackPattern = cycle % 3;
        const needDescendToCross =
          !inCruzoNow &&
          chosenSegDist > 5.5 &&
          deltaY < -7.5 &&
          clearanceAboveGround > 16.0;
        if (depthDiff < -20.0 && !inCruzoNow && !oppVulnerable && sim.kite.lineLength > 34) {
          const dur = 0.58 + rand01(0.7) * 0.42;
          switchCombatSubMode('recolher_ajuste', sideToOpp, dur);
        } else if (
          !inCruzoNow &&
          !combatTooOverhead &&
          !oppVulnerable &&
          (depthDiff > 5.0 || (needDescendToCross && depthDiff > -4.0) || (chosenSinCross < 0.24 && cycle % 3 === 0)) &&
          sim.kite.lineLength < combatLineCap - 2.0
        ) {
          const nextSide = sideToOpp;
          const dur =
            (intensityProfile.largadaBurstMin +
              rand01(0.4) * (intensityProfile.largadaBurstMax - intensityProfile.largadaBurstMin)) *
            styleProfile.largadaMult *
            (depthDiff > 22 || needDescendToCross ? 1.55 : 1.0);
          switchCombatSubMode('soltar_linha', nextSide, dur);
        } else if (depthDiff < -4.2 && !inCruzoNow && !oppVulnerable && sim.kite.lineLength > 34) {
          const dur = 0.22 + rand01(0.7) * 0.18;
          switchCombatSubMode('recolher_ajuste', sideToOpp, dur);
        } else if (needDescendToCross && cycle % 3 !== 0) {
          // Glide laterally downward toward the opponent's altitude instead of pulling upward
          switchCombatSubMode('tenteio_lateral', sideToOpp, 0.28 + rand01(0.5) * 0.16);
        } else if (stalledApproach && sim.kite.lineLength < combatLineCap - 3.0) {
          // Approach stalled: reset the angle by releasing or reeling line instead of repeating useless pulls
          sim.combatStallTimer = 0;
          sim.combatBestSegDist = chosenSegDist + 2.0;
          if (sim.kite.lineLength > 48 && (cycle % 2 === 0 || chasingHardUpwind)) {
            switchCombatSubMode('recolher_ajuste', (targetSide * -1) as -1 | 1, 0.45 + rand01(0.9) * 0.3);
          } else {
            switchCombatSubMode('soltar_linha', (targetSide * -1) as -1 | 1, 0.38 + rand01(0.6) * 0.25);
          }
        } else if (chasingHardUpwind && sim.kite.tension > 0.78 && !oppVulnerable && sim.kite.lineLength < combatLineCap - 2.0) {
          // Avoid pulling endlessly against strong wind without a crossing angle
          switchCombatSubMode('soltar_linha', sideToOpp, 0.26 + rand01(0.5) * 0.16);
        } else {
          // Vary pull intensity/duration: longer bursts inside active cruzo so strongPullBot finishes the cut
          const patternScale = attackPattern === 0 ? 0.78 : attackPattern === 1 ? 1.24 : 1.04;
          const slackClearExtra = sim.kite.letOutSlack > 0.12 ? 0.18 : 0;
          const dur =
            ((inCruzoNow ? 0.24 : 0) +
              (oppVulnerable ? 0.14 : 0) +
              slackClearExtra +
              (intensityProfile.pullBurstMin +
                rand01(0.2) * (intensityProfile.pullBurstMax - intensityProfile.pullBurstMin)) *
                patternScale) *
            styleProfile.pullMult;
          switchCombatSubMode('puxao_corte', targetSide, dur);
        }
      }
    } else if (subMode === 'puxao_corte') {
      const finishCutHold =
        inCruzoNow &&
        oppCruzoDmg >= 0.30 &&
        oppCruzoDmg >= selfCruzoDmg - 0.18 &&
        sim.kite.tension < 0.94 &&
        sim.combatTimer < subDur + 0.55;
      if (!finishCutHold && sim.combatTimer >= subDur) {
        const cycle = (sim.combatCycleCount ?? 0) + 1;
        const shouldLargada =
          !combatTooOverhead &&
          sim.kite.lineLength < combatLineCap - 2.5 &&
          (inCruzoNow
            ? sim.kite.tension > 0.92 && oppCruzoDmg < 0.22 && cycle % 6 === 0
            : depthDiff > 4.2 || (inActiveDuel && chosenSegDist > 2.2 && cycle % 4 === 0) || (chosenSinCross < 0.24 && cycle % 3 === 1));
        const shouldFeintFlip =
          inCruzoNow ||
          Math.abs(anchorLat) < 2.8 ||
          Math.abs(rawOppLat) < 2.8 ||
          (!inCruzoNow && inActiveDuel && cycle % 3 === 2);
        const nextSide: -1 | 1 = shouldFeintFlip
          ? ((targetSide * -1) as -1 | 1)
          : sideToOpp;

        if (shouldLargada) {
          const dur =
            (inCruzoNow ? 0.14 : intensityProfile.largadaBurstMin) +
            rand01(1.1) *
              (inCruzoNow ? 0.12 : intensityProfile.largadaBurstMax - intensityProfile.largadaBurstMin) *
              styleProfile.largadaMult;
          switchCombatSubMode('soltar_linha', nextSide, dur);
        } else if (depthDiff < -4.2 && !inCruzoNow && sim.kite.lineLength > 34) {
          const bigReel = depthDiff < -24;
          switchCombatSubMode('recolher_ajuste', nextSide, bigReel ? 0.40 + rand01(1.3) * 0.30 : 0.18 + rand01(1.3) * 0.16);
        } else {
          const baseTenteioMin =
            Math.max(0.11, intensityProfile.tenteioBurstMin) * styleProfile.tenteioMult;
          const baseTenteioMax =
            Math.max(0.18, intensityProfile.tenteioBurstMax) * styleProfile.tenteioMult;
          const dur =
            (inCruzoNow ? 0.52 : oppVulnerable ? 0.72 : 1.0) *
            (baseTenteioMin + rand01(0.8) * Math.max(0.06, baseTenteioMax - baseTenteioMin));
          switchCombatSubMode('tenteio_lateral', nextSide, dur);
        }
      }
    } else if (subMode === 'soltar_linha') {
      if (sim.combatTimer >= subDur || sim.kite.lineLength >= combatLineCap) {
        const nextSide = inCruzoNow
          ? ((crossDirSign * ((sim.combatCycleCount ?? 0) % 2 === 0 ? 1 : -1)) as -1 | 1)
          : sideToOpp;
        const dur =
          (Math.max(0.12, intensityProfile.tenteioBurstMin) +
            rand01(1.7) * Math.max(0.07, intensityProfile.tenteioBurstMax - intensityProfile.tenteioBurstMin)) *
          styleProfile.tenteioMult;
        switchCombatSubMode('tenteio_lateral', nextSide, dur);
      }
    } else {
      // recolher_ajuste
      if (sim.combatTimer >= subDur || depthDiff > -1.5) {
        const dur =
          (Math.max(0.12, intensityProfile.tenteioBurstMin) +
            rand01(2.1) * Math.max(0.07, intensityProfile.tenteioBurstMax - intensityProfile.tenteioBurstMin)) *
          styleProfile.tenteioMult;
        switchCombatSubMode('tenteio_lateral', sideToOpp, dur);
      }
    }

    // Execute the chosen combat maneuver via the REAL KiteActionsInterface (zero fake physics)
    const activeTargetTilt =
      sim.combatTargetTilt ??
      (sim.combatTargetSide ?? sideToOpp) * computeSliceTiltMag(sim.combatCycleCount ?? 0);
    const activeBicoErr = wrapBicoErr(activeTargetTilt);

    if (subMode === 'puxao_corte') {
      if (absBicoAngle < (inCruzoNow ? 0.10 : 0.20)) {
        actions.soltarTenteio();
        actions.girarBico(activeBicoErr >= 0 ? 1 : -1);
      } else {
        actions.puxar();
      }
    } else if (subMode === 'tenteio_lateral') {
      actions.soltarTenteio();
      if (Math.abs(activeBicoErr) > 0.12 && absBicoAngle < 1.62) {
        actions.girarBico(activeBicoErr >= 0 ? 1 : -1);
      } else {
        actions.pararGiro();
      }
      const lineAlignUrgency = Math.abs(depthDiff) > 20.0 ? 2.1 : Math.abs(depthDiff) > 8.0 ? 1.45 : 1.0;
      if (
        depthDiff > 2.8 &&
        !combatTooOverhead &&
        !inCruzoNow &&
        sim.kite.lineLength < combatLineCap
      ) {
        actions.soltarLinha(dt * 1.15 * lineAlignUrgency * intensityProfile.lineRateMult);
      } else if (depthDiff < -2.8 && !inCruzoNow && sim.kite.lineLength > 34) {
        actions.recolherLinha(dt * 1.2 * lineAlignUrgency * intensityProfile.lineRateMult);
      }
    } else if (subMode === 'soltar_linha') {
      actions.soltarTenteio();
      if (Math.abs(activeBicoErr) > 0.12 && absBicoAngle < 1.56) {
        actions.girarBico(activeBicoErr >= 0 ? 1 : -1);
      }
      if (sim.kite.lineLength < combatLineCap) {
        const payBoost = depthDiff > 20 ? 2.4 : 1.35;
        actions.soltarLinha(dt * payBoost * intensityProfile.lineRateMult);
      }
    } else {
      // recolher_ajuste
      actions.soltarTenteio();
      if (Math.abs(activeBicoErr) > 0.12 && absBicoAngle < 1.5) {
        actions.girarBico(activeBicoErr >= 0 ? 1 : -1);
      }
      if (sim.kite.lineLength > 28) {
        const reelBoost = depthDiff < -24 ? 2.7 : 1.5;
        actions.recolherLinha(dt * reelBoost * intensityProfile.lineRateMult);
      }
    }

    nextCombatSubMode = subMode;
  } else {
    // 5. Intelligent Pipeiro Patrol (when no opponents or aparo targets exist):
    //    Continuously balances carretilha release/reel-in against distance, height,
    //    player-to-kite proximity, wind speed/direction, tension, kite velocity, and obstacles
    //    while keeping the pipão smoothly gliding & carving (never frozen).
    sim.aiMode = 'patrol';
    sim.aiTargetId = null;

    sim.desiredLineLength = Math.min(availableBotStock, carretilhaDecision.desiredLineLength);

    const maneuver = sim.aiManeuver ?? 'descarregar';
    const manT = sim.aiManeuverTimer ?? 0;
    const manDur = Math.max(0.4, sim.aiManeuverDuration ?? 1.8);
    const frac = Math.min(1, manT / manDur);
    const baseDirSign: -1 | 1 = sim.tenteioDir ?? 1;
    const dirSign: -1 | 1 =
      preventiveObstacleAlert && Math.abs(carretilhaDecision.suggestTiltBias) > 0.15
        ? (carretilhaDecision.suggestTiltBias >= 0 ? 1 : -1)
        : baseDirSign;
    const obsBiasTilt = carretilhaDecision.suggestTiltBias * 0.42;

    // Step 5a: Steering & dynamic motion so the kite stays alive while carretilha works
    if (preventiveObstacleAlert) {
      sim.aiPhase = 'desbique_aim';
      actions.soltarTenteio();
      const climbAngle = dirSign * 0.56 + obsBiasTilt;
      const err = wrapBicoErr(climbAngle);
      if (Math.abs(err) > 0.12 && absBicoAngle < 1.15) {
        actions.girarBico(err >= 0 ? 1 : -1);
      } else if (absBicoAngle < 0.58 && sim.kite.tension < 0.65 && !tooOverhead) {
        actions.puxar();
      }
    } else if (tooOverhead) {
      sim.aiPhase = 'desbique_aim';
      actions.soltarTenteio();
      const err = wrapBicoErr(dirSign * 0.78);
      if (Math.abs(err) > 0.14 && absBicoAngle < 1.05) {
        actions.girarBico(err >= 0 ? 1 : -1);
      }
    } else if (maneuver === 'descarregar') {
      sim.aiPhase = carretilhaDecision.mode === 'recolher' ? 'reeling' : 'desbique_calm';
      actions.soltarTenteio();
      const mag = carretilhaDecision.suggestClimb ? 0.36 : 0.44;
      const targetAngle = dirSign * (mag + 0.18 * Math.sin(frac * Math.PI * 2)) + obsBiasTilt;
      const err = wrapBicoErr(targetAngle);
      if (Math.abs(err) > 0.14 && absBicoAngle < 0.88) {
        actions.girarBico(err >= 0 ? 1 : -1);
      }
    } else if (maneuver === 'tenteio_carve') {
      const targetTilt = (sim.aiTargetBicoAngle ?? dirSign * 0.72) + obsBiasTilt;
      const err = wrapBicoErr(targetTilt);
      const subPhase = (manT * 1.45) % 1;
      if (
        subPhase >= 0.44 &&
        subPhase <= 0.78 &&
        absBicoAngle >= 0.38 &&
        absBicoAngle <= 1.18 &&
        sim.kite.tension < 0.82 &&
        carretilhaDecision.mode !== 'soltar'
      ) {
        sim.aiPhase = 'puxao_sweep';
        actions.puxar();
      } else {
        sim.aiPhase = carretilhaDecision.mode === 'recolher' ? 'reeling' : 'desbique_aim';
        actions.soltarTenteio();
        if (Math.abs(err) > 0.14 && absBicoAngle < 1.08) {
          actions.girarBico(err >= 0 ? 1 : -1);
        }
      }
    } else if (maneuver === 'puxao_diagonal') {
      const targetTilt = (sim.aiTargetBicoAngle ?? dirSign * 0.68) + obsBiasTilt;
      const err = wrapBicoErr(targetTilt);
      if (absBicoAngle < 0.42) {
        sim.aiPhase = 'desbique_aim';
        actions.soltarTenteio();
        actions.girarBico(err >= 0 ? 1 : -1);
      } else if (
        frac < 0.76 &&
        absBicoAngle < 1.18 &&
        sim.kite.tension < 0.82 &&
        carretilhaDecision.mode !== 'soltar'
      ) {
        sim.aiPhase = 'puxao_sweep';
        actions.puxar();
      } else {
        sim.aiPhase = 'desbique_calm';
        actions.soltarTenteio();
        actions.pararGiro();
      }
    } else {
      sim.aiPhase = carretilhaDecision.mode === 'recolher' ? 'reeling' : 'desbique_calm';
      actions.soltarTenteio();
      const err = wrapBicoErr(dirSign * 0.48 + obsBiasTilt);
      if (Math.abs(err) > 0.16 && absBicoAngle < 0.84) {
        actions.girarBico(err >= 0 ? 1 : -1);
      }
    }

    // Step 5b: Coherent progressive carretilha action driven by flight intelligence
    if (carretilhaDecision.mode === 'soltar' && sim.kite.lineLength < availableBotStock - 0.5) {
      const releaseRate = Math.max(1.15, carretilhaDecision.stepMultiplier * (isPipaoKite ? 1.85 : 1.55));
      actions.soltarLinha(dt * releaseRate);
    } else if (carretilhaDecision.mode === 'recolher' && sim.kite.lineLength > 20) {
      const reelRate = Math.max(0.95, carretilhaDecision.stepMultiplier * (isPipaoKite ? 1.45 : 1.25));
      actions.recolherLinha(dt * reelRate);
    }
  }

  const preInput = actions.getControlInput();
  // Coherent tension/wind/stock safety refinement during non-combat flight
  if (
    sim.aiMode === 'patrol' &&
    !preventiveObstacleAlert &&
    strongGust &&
    sim.kite.tension > 0.84 &&
    sim.kite.lineLength < availableBotStock - 2
  ) {
    actions.soltarLinha(dt * 2.1);
  }
  if (
    sim.aiMode === 'patrol' &&
    weakWind &&
    sim.kite.tension < 0.09 &&
    !preInput.isPulling &&
    sim.kite.lineLength > 26
  ) {
    actions.recolherLinha(dt * 0.95);
  }

  if (sim.kite.obstacleSnagged) {
    actions.soltarTenteio();
    if (sim.kite.snagKind === 'power_wire') {
      if (sim.kite.lineLength < availableBotStock - 2) {
        actions.soltarLinha(dt * 1.35);
      }
    } else {
      const wiggleSide = ((Math.floor(elapsedTime * 1.4) + (sim.tenteioDir ?? 1)) % 2 === 0 ? 1 : -1) as -1 | 1;
      actions.girarBico(wiggleSide);
      if (sim.kite.lineLength > 12) {
        actions.recolherLinha(dt * 0.85);
      }
    }
  }

  // Final hard stock invariant: bots may never request paying out beyond available spool stock
  const finalCtrlCheck = actions.getControlInput();
  if (finalCtrlCheck.letOutSteps > 0 && sim.kite.lineLength >= availableBotStock - 0.15) {
    finalCtrlCheck.letOutSteps = 0;
  }

  const ctrl = actions.getControlInput();
  ctrl.lineCrossed = Boolean(inCruzo || env?.rabiolaSnagged);
  const wasPulling = sim.kite.isPulling;
  const wasReleasing = sim.kite.reelVelocity < -0.35;
  const stepRes = stepKitePhysics(sim.kite, sim.player, ctrl, elapsedTime, dt, groundHeightFn);
  if (stepRes.snagWireSnap) {
    sim.pendingWireSnap = true;
  }

  // Track real maneuver telemetry on BotSimState for confrontation verification
  if (!wasPulling && sim.kite.isPulling) {
    sim.combatStats.puxoes += 1;
  }
  if (
    (prevSubMode !== 'tenteio_lateral' && nextCombatSubMode === 'tenteio_lateral') ||
    (sim.aiMode === 'patrol' && stepRes.enteredDesbique)
  ) {
    sim.combatStats.tenteios += 1;
  }
  if (
    (prevSubMode !== 'soltar_linha' && nextCombatSubMode === 'soltar_linha') ||
    (!wasReleasing && sim.kite.reelVelocity < -0.55)
  ) {
    sim.combatStats.soltarLinhas += 1;
  }
  if (
    sim.combatTargetSide !== undefined &&
    sim.combatTargetSide !== prevTargetSide
  ) {
    sim.combatStats.directionChanges += 1;
  }

  if ((sim.desbiqueAudioCooldown ?? 0) > 0) {
    sim.desbiqueAudioCooldown = Math.max(0, (sim.desbiqueAudioCooldown ?? 0) - dt);
  }
  if (
    wasPulling &&
    !sim.kite.isPulling &&
    stepRes.enteredDesbique &&
    (sim.desbiqueAudioCooldown ?? 0) <= 0
  ) {
    sim.pendingDesbiqueAudio = true;
    sim.desbiqueAudioCooldown = 0.42;
  }
}

/**
 * Transitions a bot into cut state and creates an independent CutKiteEntityState
 * for natural slow gliding fall and recovery/aparo.
 */
export function severBotKite(
  sim: BotSimState,
  cutSeq: number,
  lostTrailingMeters?: number,
): CutKiteEntityState {
  const cutId = `cut-${sim.id}-${sim.kiteSerial}-${cutSeq}`;
  const initSpeed = Math.hypot(sim.kite.vx, sim.kite.vy, sim.kite.vz);
  const invSpd = initSpeed > 1e-4 ? 1 / initSpeed : 1;
  const lineColorHex = getLineTypeSpec(sim.lineId).colorHex;
  const hasRab = kiteHasRabiola(sim.modelId);
  const lineOutBeforeCut = Math.max(0, sim.kite.lineLength);
  const resolvedLostMeters =
    lostTrailingMeters !== undefined && Number.isFinite(lostTrailingMeters)
      ? Math.max(0, Math.min(lineOutBeforeCut, Math.round(lostTrailingMeters * 100) / 100))
      : Math.max(0, Math.min(lineOutBeforeCut, Math.round(lineOutBeforeCut * 0.5 * 100) / 100));
  const cutWhileMoving =
    (sim.kite.isPulling && initSpeed > 1.35) ||
    initSpeed > 2.45 ||
    sim.kite.vy < -0.85;
  const cutKite: CutKiteEntityState = {
    cutId,
    botId: sim.id,
    botName: sim.name,
    modelId: sim.modelId,
    kiteName: sim.kiteName,
    customization: cloneCustomization(sim.customization),
    rabiolaMeters: hasRab ? sim.rabiolaMeters : 0,
    initialRabiolaMeters: hasRab ? (sim.initialRabiolaMeters ?? sim.rabiolaMeters) : 0,
    rabiolaPalette: [...sim.rabiolaPalette],
    kiteScale: sim.kiteScale,
    lineId: sim.lineId,
    lineColorHex,
    trailingLineMeters: resolvedLostMeters,
    x: sim.kite.x,
    y: sim.kite.y,
    z: sim.kite.z,
    vx: sim.kite.vx,
    vy: sim.kite.vy,
    vz: sim.kite.vz,
    yaw: sim.kite.yaw,
    pitch: sim.kite.pitch,
    roll: sim.kite.roll,
    cutElapsed: 0,
    hasLanded: false,
    collected: false,
    swayPhase: sim.aiSeed + cutSeq * 1.1,
    ageAfterLanding: 0,
    hookedToPlayer: false,
    hookedToBotId: null,
    cutInitSpeed: initSpeed,
    cutInitDirX: initSpeed > 0.5 ? sim.kite.vx * invSpd : 0,
    cutInitDirY: initSpeed > 0.5 ? sim.kite.vy * invSpd : 0,
    cutInitDirZ: initSpeed > 0.5 ? sim.kite.vz * invSpd : 0,
    cutWhileMoving,
    cutWasPulling: sim.kite.isPulling,
    obstacleSnagged: Boolean(sim.kite.obstacleSnagged),
    treeSnagged: Boolean(
      sim.kite.obstacleSnagged &&
      (sim.kite.snagKind === 'tree_branch' ||
        sim.kite.snagKind === 'tree_canopy' ||
        sim.kite.snagKind === 'palm'),
    ),
    snaggedTreeId:
      sim.kite.obstacleSnagged &&
      (sim.kite.snagKind === 'tree_branch' ||
        sim.kite.snagKind === 'tree_canopy' ||
        sim.kite.snagKind === 'palm')
        ? (sim.kite.snagObstacleId ?? null)
        : null,
    snagKind: sim.kite.snagKind ?? null,
    snagBy: sim.kite.snagBy ?? null,
    snagObstacleId: sim.kite.snagObstacleId ?? null,
    snagPartLabel: sim.kite.snagPartLabel ?? null,
    snagAnchor: sim.kite.snagAnchor ? { ...sim.kite.snagAnchor } : null,
    snagNormal: sim.kite.snagNormal ? { ...sim.kite.snagNormal } : null,
    snagTangent: sim.kite.snagTangent ? { ...sim.kite.snagTangent } : null,
    snagRabiolaParamU: sim.kite.snagRabiolaParamU ?? null,
    snagResistance: sim.kite.snagResistance ?? undefined,
    snagWindLoad: sim.kite.snagWindLoad ?? 0,
  };

  const preservedStock = Math.max(
    0,
    sim.lineStockMeters ?? sim.initialLineStockMeters ?? sim.maxLineLength,
  );
  sim.lineStockMeters = preservedStock;
  sim.maxLineLength = preservedStock;
  loseKite(sim.kite);
  sim.kite.maxLineLength = preservedStock;
  sim.aiMode = 'cut_shock';
  sim.aiTargetId = null;
  sim.cutReactionTimer = 2.4;
  sim.cutCooldown = BOT_RESPAWN_COOLDOWN_SEC;
  return cutKite;
}

// === BOT-VS-BOT CRUZO & BOT-VS-CUT APARO PURE SOLVERS ===

export interface BotVsBotCruzoPairState {
  pairKey: string;
  botAId: string;
  botBId: string;
  sA: number;
  sB: number;
  contactPoint: Vec3;
  hookNormalA: Vec3;
  hookNormalB: Vec3;
  damageToA: number;
  damageToB: number;
  relativeSlideSpeed: number;
  hasPrevContact: boolean;
  prevContactPoint: Vec3;
  contactPhase?: CruzoContactPhase;
  hasSecondaryContact?: boolean;
  sA2?: number;
  sB2?: number;
  contactPoint2?: Vec3;
  hookNormalA2?: Vec3;
  hookNormalB2?: Vec3;
  damageToA2?: number;
  damageToB2?: number;
  breakGraceTimer?: number;
  contactElapsedSec?: number;
  lockGrip?: number;
}

export interface BotVsBotCruzoParticipant {
  botId: string;
  botName?: string;
  lineId: string;
  kite: KitePhysicsState;
  linePositions: Float32Array;
  prevLinePositions?: Float32Array;
  startNode: number;
  nodeCount: number;
  modelId?: KiteModelId;
  kiteScale?: number;
}

export interface BotVsBotCruzoStepResult {
  active: boolean;
  pinA: LineCruzoPin | null;
  pinB: LineCruzoPin | null;
  pinsA?: LineCruzoPin[];
  pinsB?: LineCruzoPin[];
  loserBotId: string | null;
  winnerBotId: string | null;
  cutParamLoser: number;
}

export function makeBotPairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

export function createBotVsBotPairState(botAId: string, botBId: string): BotVsBotCruzoPairState {
  return {
    pairKey: makeBotPairKey(botAId, botBId),
    botAId,
    botBId,
    sA: 0.5,
    sB: 0.5,
    contactPoint: { x: 0, y: 0, z: 0 },
    hookNormalA: { x: 0, y: 1, z: 0 },
    hookNormalB: { x: 0, y: -1, z: 0 },
    damageToA: 0,
    damageToB: 0,
    relativeSlideSpeed: 0,
    hasPrevContact: false,
    prevContactPoint: { x: 0, y: 0, z: 0 },
    contactPhase: 'sliding',
    hasSecondaryContact: false,
    sA2: 0.5,
    sB2: 0.5,
    contactPoint2: { x: 0, y: 0, z: 0 },
    hookNormalA2: { x: 0, y: 1, z: 0 },
    hookNormalB2: { x: 0, y: -1, z: 0 },
    damageToA2: 0,
    damageToB2: 0,
    breakGraceTimer: 0,
    contactElapsedSec: 0,
    lockGrip: 0,
  };
}

export function stepBotVsBotCruzoPair(
  pair: BotVsBotCruzoPairState,
  botA: BotVsBotCruzoParticipant,
  botB: BotVsBotCruzoParticipant,
  dt: number,
): BotVsBotCruzoStepResult {
  const inactive: BotVsBotCruzoStepResult = {
    active: false,
    pinA: null,
    pinB: null,
    loserBotId: null,
    winnerBotId: null,
    cutParamLoser: 0.5,
  };

  if (botA.kite.mode !== 'flying' || botB.kite.mode !== 'flying' || dt <= 0) {
    pair.damageToA = 0;
    pair.damageToB = 0;
    pair.damageToA2 = 0;
    pair.damageToB2 = 0;
    pair.hasPrevContact = false;
    pair.hasSecondaryContact = false;
    pair.breakGraceTimer = 0;
    pair.contactElapsedSec = 0;
    pair.lockGrip = 0;
    pair.contactPhase = 'sliding';
    return inactive;
  }

  let m = findSweptPolylineCrossing(
    botA.linePositions,
    botA.prevLinePositions,
    botA.startNode,
    botA.nodeCount,
    botB.linePositions,
    botB.prevLinePositions,
    botB.startNode,
    botB.nodeCount,
    CRUZO_CONSTANTS.minParamU,
    CRUZO_CONSTANTS.maxParamU,
    CRUZO_CONSTANTS.minParamU,
    CRUZO_CONSTANTS.maxParamU,
    CRUZO_CONSTANTS.breakDistanceM,
  );
  if (!m || m.dist > CRUZO_CONSTANTS.breakDistanceM) {
    if (pair.hasPrevContact && (pair.breakGraceTimer ?? 0) < 0.22) {
      pair.breakGraceTimer = (pair.breakGraceTimer ?? 0) + dt;
      const sampleA = samplePolylineAtParam(botA.linePositions, botA.startNode, botA.nodeCount, pair.sA);
      const sampleB = samplePolylineAtParam(botB.linePositions, botB.startNode, botB.nodeCount, pair.sB);
      const bridgeDist = Math.hypot(
        sampleA.point.x - sampleB.point.x,
        sampleA.point.y - sampleB.point.y,
        sampleA.point.z - sampleB.point.z,
      );
      if (bridgeDist <= CRUZO_CONSTANTS.breakDistanceM * 1.04) {
        m = {
          dist: Math.min(bridgeDist, CRUZO_CONSTANTS.breakDistanceM * 0.96),
          paramA: pair.sA,
          paramB: pair.sB,
          ptA: sampleA.point,
          ptB: sampleB.point,
          dirA: sampleA.tangent,
          dirB: sampleB.tangent,
        };
      }
    }
    if (!m) {
      pair.damageToA = 0;
      pair.damageToB = 0;
      pair.damageToA2 = 0;
      pair.damageToB2 = 0;
      pair.hasPrevContact = false;
      pair.hasSecondaryContact = false;
      pair.breakGraceTimer = 0;
      pair.contactElapsedSec = 0;
      pair.lockGrip = 0;
      pair.contactPhase = 'sliding';
      return inactive;
    }
  } else {
    pair.breakGraceTimer = 0;
  }

  // Need initial tight engage distance before pair activates
  if (!pair.hasPrevContact && m.dist > CRUZO_CONSTANTS.engageDistanceM) {
    return inactive;
  }

  pair.contactElapsedSec = (pair.contactElapsedSec ?? 0) + dt;
  const secondaryMatch = findSecondaryPolylineCrossing(
    botA.linePositions,
    botA.startNode,
    botA.nodeCount,
    botB.linePositions,
    botB.startNode,
    botB.nodeCount,
    m.paramA,
    m.paramB,
    0.11,
    1.15,
    CRUZO_CONSTANTS.minParamU,
    CRUZO_CONSTANTS.maxParamU,
    CRUZO_CONSTANTS.minParamU,
    CRUZO_CONSTANTS.maxParamU,
    CRUZO_CONSTANTS.contactDistanceM * 1.15,
  );

  const shouldLock =
    Boolean(secondaryMatch) ||
    (pair.contactElapsedSec >= 0.08 &&
      (botA.kite.isPulling ||
        botB.kite.isPulling ||
        botA.kite.tension >= 0.34 ||
        botB.kite.tension >= 0.34));
  pair.lockGrip = Math.max(
    0,
    Math.min(1, (pair.lockGrip ?? 0) + (shouldLock ? dt * 4.5 : -dt * 3.0)),
  );
  pair.contactPhase = secondaryMatch
    ? 'locked_two'
    : pair.lockGrip >= 0.32
      ? 'locked_one'
      : 'sliding';

  const slideFreeze = 1 - (pair.lockGrip ?? 0) * 0.65;
  const paramBlend = (1 - Math.exp(-14 * dt)) * slideFreeze;
  if (!pair.hasPrevContact) {
    pair.sA = m.paramA;
    pair.sB = m.paramB;
  } else {
    pair.sA += (m.paramA - pair.sA) * paramBlend;
    pair.sB += (m.paramB - pair.sB) * paramBlend;
  }

  const tA = Math.max(0.1, Math.min(1.25, botA.kite.tension + (botA.kite.isPulling ? 0.25 : 0)));
  const tB = Math.max(0.1, Math.min(1.25, botB.kite.tension + (botB.kite.isPulling ? 0.25 : 0)));
  const weightA = tA / (tA + tB);

  const sharedX = m.ptB.x + (m.ptA.x - m.ptB.x) * weightA;
  const sharedY = m.ptB.y + (m.ptA.y - m.ptB.y) * weightA;
  const sharedZ = m.ptB.z + (m.ptA.z - m.ptB.z) * weightA;

  const kiteRelSpeed = Math.hypot(
    botA.kite.vx - botB.kite.vx,
    botA.kite.vy - botB.kite.vy,
    botA.kite.vz - botB.kite.vz,
  );
  if (pair.hasPrevContact) {
    const moveDist = Math.hypot(
      sharedX - pair.prevContactPoint.x,
      sharedY - pair.prevContactPoint.y,
      sharedZ - pair.prevContactPoint.z,
    );
    pair.relativeSlideSpeed = moveDist / Math.max(0.004, dt) + kiteRelSpeed * 0.45;
  } else {
    pair.relativeSlideSpeed = kiteRelSpeed * 0.45;
  }
  pair.prevContactPoint = { x: sharedX, y: sharedY, z: sharedZ };
  pair.hasPrevContact = true;
  pair.contactPoint = { x: sharedX, y: sharedY, z: sharedZ };

  let nx = m.dirA.y * m.dirB.z - m.dirA.z * m.dirB.y;
  let ny = m.dirA.z * m.dirB.x - m.dirA.x * m.dirB.z;
  let nz = m.dirA.x * m.dirB.y - m.dirA.y * m.dirB.x;
  const nLen = Math.hypot(nx, ny, nz);
  const crossingAngleSin = Math.max(0, Math.min(1, nLen));
  if (nLen < 1e-4) {
    nx = 0;
    ny = 1;
    nz = 0;
  } else {
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
  }
  if (ny < -0.25) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  pair.hookNormalA = { x: nx, y: ny, z: nz };
  pair.hookNormalB = { x: -nx, y: -ny, z: -nz };

  const pinA: LineCruzoPin = {
    paramU: pair.sA,
    contactPoint: { ...pair.contactPoint },
    hookNormal: { ...pair.hookNormalA },
    hookOffset: Math.max(0.04, Math.min(0.30, (1 - weightA) * 0.28 + 0.05)),
    strength: pair.contactPhase === 'sliding' ? 0.84 : 0.94,
    softBend: false,
  };
  const pinB: LineCruzoPin = {
    paramU: pair.sB,
    contactPoint: { ...pair.contactPoint },
    hookNormal: { ...pair.hookNormalB },
    hookOffset: Math.max(0.04, Math.min(0.30, weightA * 0.28 + 0.05)),
    strength: pair.contactPhase === 'sliding' ? 0.84 : 0.94,
    softBend: false,
  };
  const pinsA: LineCruzoPin[] = [pinA];
  const pinsB: LineCruzoPin[] = [pinB];

  if (secondaryMatch) {
    const s2Blend = !pair.hasSecondaryContact ? 1 : Math.min(1, 12 * dt);
    pair.sA2 = !pair.hasSecondaryContact
      ? secondaryMatch.paramA
      : (pair.sA2 ?? secondaryMatch.paramA) + (secondaryMatch.paramA - (pair.sA2 ?? secondaryMatch.paramA)) * s2Blend;
    pair.sB2 = !pair.hasSecondaryContact
      ? secondaryMatch.paramB
      : (pair.sB2 ?? secondaryMatch.paramB) + (secondaryMatch.paramB - (pair.sB2 ?? secondaryMatch.paramB)) * s2Blend;
    pair.contactPoint2 = {
      x: secondaryMatch.ptB.x + (secondaryMatch.ptA.x - secondaryMatch.ptB.x) * weightA,
      y: secondaryMatch.ptB.y + (secondaryMatch.ptA.y - secondaryMatch.ptB.y) * weightA,
      z: secondaryMatch.ptB.z + (secondaryMatch.ptA.z - secondaryMatch.ptB.z) * weightA,
    };
    let n2x = secondaryMatch.dirA.y * secondaryMatch.dirB.z - secondaryMatch.dirA.z * secondaryMatch.dirB.y;
    let n2y = secondaryMatch.dirA.z * secondaryMatch.dirB.x - secondaryMatch.dirA.x * secondaryMatch.dirB.z;
    let n2z = secondaryMatch.dirA.x * secondaryMatch.dirB.y - secondaryMatch.dirA.y * secondaryMatch.dirB.x;
    const n2Len = Math.hypot(n2x, n2y, n2z);
    if (n2Len < 1e-4) {
      n2x = nx;
      n2y = ny;
      n2z = nz;
    } else {
      n2x /= n2Len;
      n2y /= n2Len;
      n2z /= n2Len;
    }
    pair.hookNormalA2 = { x: n2x, y: n2y, z: n2z };
    pair.hookNormalB2 = { x: -n2x, y: -n2y, z: -n2z };
    pair.hasSecondaryContact = true;
    pinsA.push({
      paramU: pair.sA2,
      contactPoint: { ...pair.contactPoint2 },
      hookNormal: { ...pair.hookNormalA2 },
      hookOffset: Math.max(0.03, Math.min(0.20, (1 - weightA) * 0.20 + 0.04)),
      strength: 0.78,
      softBend: true,
    });
    pinsB.push({
      paramU: pair.sB2,
      contactPoint: { ...pair.contactPoint2 },
      hookNormal: { ...pair.hookNormalB2 },
      hookOffset: Math.max(0.03, Math.min(0.20, weightA * 0.20 + 0.04)),
      strength: 0.78,
      softBend: true,
    });
  } else {
    pair.hasSecondaryContact = false;
    pair.damageToA2 = Math.max(0, (pair.damageToA2 ?? 0) - dt * 0.25);
    pair.damageToB2 = Math.max(0, (pair.damageToB2 ?? 0) - dt * 0.25);
  }

  // Physical snag coupling between both bots
  const snagFactor = Math.max(0.2, Math.min(1.0, 1 - m.dist / CRUZO_CONSTANTS.breakDistanceM));
  const twoPtDrag = pair.hasSecondaryContact ? 1.28 : 1.0;
  botA.kite.vx *= Math.exp(-(1.5 + tB * 1.3) * snagFactor * twoPtDrag * dt);
  botA.kite.vz *= Math.exp(-(1.5 + tB * 1.3) * snagFactor * twoPtDrag * dt);
  botB.kite.vx *= Math.exp(-(1.5 + tA * 1.3) * snagFactor * twoPtDrag * dt);
  botB.kite.vz *= Math.exp(-(1.5 + tA * 1.3) * snagFactor * twoPtDrag * dt);

  const hasValidContact = m.dist <= CRUZO_CONSTANTS.contactDistanceM;
  const hasValidContest =
    botA.kite.isPulling ||
    botB.kite.isPulling ||
    (pair.relativeSlideSpeed >= 0.42 &&
      botA.kite.tension >= 0.2 &&
      botB.kite.tension >= 0.2);
  const strongPullA =
    (botA.kite.isPulling && botA.kite.letOutSlack <= 0.22 && botA.kite.tension >= 0.30) ||
    (pair.relativeSlideSpeed >= 2.2 && botA.kite.letOutSlack <= 0.08 && botA.kite.tension >= 0.54);
  const strongPullB =
    (botB.kite.isPulling && botB.kite.letOutSlack <= 0.22 && botB.kite.tension >= 0.30) ||
    (pair.relativeSlideSpeed >= 2.2 && botB.kite.letOutSlack <= 0.08 && botB.kite.tension >= 0.54);
  const passiveWearCap = 0.84;

  if (hasValidContact && hasValidContest) {
    const aSpd = Math.hypot(botA.kite.vx, botA.kite.vy, botA.kite.vz) || 0.001;
    const bSpd = Math.hypot(botB.kite.vx, botB.kite.vy, botB.kite.vz) || 0.001;
    const sawDotA = Math.max(
      0,
      Math.min(
        1,
        (botA.kite.isPulling ? 0.6 * crossingAngleSin : 0.18) +
          Math.min(
            0.45,
            Math.abs(
              (botA.kite.vx * m.dirB.x + botA.kite.vy * m.dirB.y + botA.kite.vz * m.dirB.z) / aSpd,
            ) * 0.45,
          ),
      ),
    );
    const sawDotB = Math.max(
      0,
      Math.min(
        1,
        (botB.kite.isPulling ? 0.6 * crossingAngleSin : 0.18) +
          Math.min(
            0.45,
            Math.abs(
              (botB.kite.vx * m.dirA.x + botB.kite.vy * m.dirA.y + botB.kite.vz * m.dirA.z) / bSpd,
            ) * 0.45,
          ),
      ),
    );
    const rates = computeLineDuelRates({
      playerLineId: botA.lineId,
      botLineId: botB.lineId,
      playerTension: botA.kite.tension,
      botTension: botB.kite.tension,
      playerPulling: botA.kite.isPulling,
      botPulling: botB.kite.isPulling,
      relativeSlideSpeed: pair.relativeSlideSpeed,
      crossingAngleSin,
      playerPullDirectionDot: sawDotA,
      botPullDirectionDot: sawDotB,
      playerModelId: botA.modelId,
      playerKiteScale: botA.kiteScale,
      botModelId: botB.modelId,
      botKiteScale: botB.kiteScale,
    });
    const lockWearMult =
      pair.contactPhase === 'locked_two' ? 1.16 : pair.contactPhase === 'sliding' ? 0.88 : 1.02;
    const maxWearOnB = strongPullA ? 1.0 : passiveWearCap;
    const maxWearOnA = strongPullB ? 1.0 : passiveWearCap;
    pair.damageToB = Math.min(maxWearOnB, pair.damageToB + rates.botDamagePerSec * lockWearMult * dt);
    pair.damageToA = Math.min(maxWearOnA, pair.damageToA + rates.playerDamagePerSec * lockWearMult * dt);

    if (pair.hasSecondaryContact && secondaryMatch) {
      const secProximity = Math.max(0.45, 1 - secondaryMatch.dist / (CRUZO_CONSTANTS.contactDistanceM * 1.15));
      pair.damageToB2 = Math.min(
        maxWearOnB,
        (pair.damageToB2 ?? 0) + rates.botDamagePerSec * 0.82 * secProximity * dt,
      );
      pair.damageToA2 = Math.min(
        maxWearOnA,
        (pair.damageToA2 ?? 0) + rates.playerDamagePerSec * 0.82 * secProximity * dt,
      );
    }
  } else {
    pair.damageToA = Math.max(0, pair.damageToA - dt * 0.25);
    pair.damageToB = Math.max(0, pair.damageToB - dt * 0.25);
    pair.damageToA2 = Math.max(0, (pair.damageToA2 ?? 0) - dt * 0.25);
    pair.damageToB2 = Math.max(0, (pair.damageToB2 ?? 0) - dt * 0.25);
  }

  const maxDmgB = Math.max(pair.damageToB, pair.damageToB2 ?? 0);
  const maxDmgA = Math.max(pair.damageToA, pair.damageToA2 ?? 0);
  const canRuptureB = strongPullA && (pair.contactElapsedSec ?? 0) >= 0.14;
  const canRuptureA = strongPullB && (pair.contactElapsedSec ?? 0) >= 0.14;

  if (hasValidContact && hasValidContest && canRuptureB && maxDmgB >= 1.0) {
    const cutParam =
      pair.hasSecondaryContact && (pair.damageToB2 ?? 0) > pair.damageToB
        ? (pair.sB2 ?? pair.sB)
        : pair.sB;
    pair.damageToA = 0;
    pair.damageToB = 0;
    pair.damageToA2 = 0;
    pair.damageToB2 = 0;
    pair.hasPrevContact = false;
    pair.hasSecondaryContact = false;
    pair.contactElapsedSec = 0;
    return {
      active: false,
      pinA: null,
      pinB: null,
      loserBotId: botB.botId,
      winnerBotId: botA.botId,
      cutParamLoser: cutParam,
    };
  }
  if (hasValidContact && hasValidContest && canRuptureA && maxDmgA >= 1.0) {
    const cutParam =
      pair.hasSecondaryContact && (pair.damageToA2 ?? 0) > pair.damageToA
        ? (pair.sA2 ?? pair.sA)
        : pair.sA;
    pair.damageToA = 0;
    pair.damageToB = 0;
    pair.damageToA2 = 0;
    pair.damageToB2 = 0;
    pair.hasPrevContact = false;
    pair.hasSecondaryContact = false;
    pair.contactElapsedSec = 0;
    return {
      active: false,
      pinA: null,
      pinB: null,
      loserBotId: botA.botId,
      winnerBotId: botB.botId,
      cutParamLoser: cutParam,
    };
  }

  return {
    active: true,
    pinA,
    pinB,
    pinsA,
    pinsB,
    loserBotId: null,
    winnerBotId: null,
    cutParamLoser: 0.5,
  };
}

export interface BotCutAparoLinkState {
  botId: string;
  cutId: string;
  sLine: number;
  sRabiola: number;
  attachMode: 'rabiola' | 'kite_body' | 'cabresto' | 'trailing_line';
  localAttachOffset: Vec3;
  contactPoint: Vec3;
  elapsedSec: number;
  prevKnotPos?: Vec3;
  hasPrevKnot?: boolean;
}

export interface BotCutAparoCandidate {
  botId: string;
  botPos: Vec3;
  botKite: KitePhysicsState;
  linePositions: Float32Array;
  startNode: number;
  nodeCount: number;
}

export interface BotCutAparoStepResult {
  hooked: boolean;
  capturedByBotId: string | null;
  botPin: LineCruzoPin | null;
  rabiolaPin: RabiolaSnagPin | null;
  weightLoad?: number;
}

/**
 * Steps Bot Aparo against an uncollected airborne CutKiteEntityState:
 * Uses the EXACT same rules and shared 3D pivot spin physics as the player:
 * - Cabresto aparo is forbidden for ALL kites.
 * - Raia & Veloster have no rabiola and are hooked exclusively by line (trailing_line / kite_body).
 * - Hooked kites spin in 3D around the exact anchorPoint on the bot's line and transfer weight back to the bot.
 */
export function stepBotVsCutKiteAparo(
  link: BotCutAparoLinkState | null,
  cut: CutKiteEntityState,
  cutRabiolaPositions: Float32Array,
  cutRabiolaCount: number,
  bots: readonly BotCutAparoCandidate[],
  dt: number,
  groundHeightFn: (x: number, z: number) => number,
  cutTrailingPositions?: Float32Array,
  cutTrailingCount = 0,
  _cutCabrestoAnchors?: CabrestoGeometry | null,
  wind?: Vec3,
): { link: BotCutAparoLinkState | null; result: BotCutAparoStepResult } {
  const empty: BotCutAparoStepResult = {
    hooked: false,
    capturedByBotId: null,
    botPin: null,
    rabiolaPin: null,
    weightLoad: 0,
  };
  const safeDt = Math.min(Math.max(dt, 0), 0.033);
  if (cut.collected || cut.hasLanded || cut.hookedToPlayer || safeDt <= 0) {
    cut.hookedToBotId = null;
    if (!cut.hookedToPlayer && cut.isAparada) {
      cut.isAparada = false;
      cut.isAvoada = !cut.hasLanded && !cut.collected;
      cut.hookPivotPoint = null;
      cut.hookLineTangent = null;
      cut.hookSlideSpeed = 0;
    }
    return { link: null, result: empty };
  }

  let activeLink = link;
  let holder: BotCutAparoCandidate | undefined;

  if (activeLink && activeLink.cutId === cut.cutId) {
    // Reject forbidden attach modes on stale links
    if (
      activeLink.attachMode === 'cabresto' ||
      (activeLink.attachMode === 'rabiola' && (!kiteHasRabiola(cut.modelId) || cut.rabiolaMeters <= 0.45))
    ) {
      activeLink = null;
    } else {
      holder = bots.find((b) => b.botId === activeLink!.botId && b.botKite.mode === 'flying');
      if (!holder) {
        cut.hookedToBotId = null;
        cut.isAparada = false;
        cut.isAvoada = true;
        cut.hookPivotPoint = null;
        cut.hookLineTangent = null;
        cut.hookSlideSpeed = 0;
        activeLink = null;
      }
    }
  } else {
    activeLink = null;
  }

  if (!activeLink) {
    const modelSupportsRab = kiteHasRabiola(cut.modelId) && cut.rabiolaMeters > 0.45;
    let bestMatch: ClosestLineMatch | null = null;
    let bestHolder: BotCutAparoCandidate | null = null;
    let bestAttachMode: 'rabiola' | 'kite_body' | 'trailing_line' = 'kite_body';
    let bestLocalOffset: Vec3 = { x: 0, y: -0.66, z: 0 };

    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      if (b.botKite.mode !== 'flying' || b.nodeCount < 2) continue;
      // Fast XZ distance pre-filter against the bot's full line span (hand -> kite, supports 300-500m lines)
      const s0 = b.startNode * 3;
      const s1 = (b.nodeCount - 1) * 3;
      const ax = b.linePositions[s0];
      const az = b.linePositions[s0 + 2];
      const bx = b.linePositions[s1];
      const bz = b.linePositions[s1 + 2];
      const segDx = bx - ax;
      const segDz = bz - az;
      const segLenSq = segDx * segDx + segDz * segDz;
      const segT = segLenSq > 1e-4 ? Math.max(0, Math.min(1, ((cut.x - ax) * segDx + (cut.z - az) * segDz) / segLenSq)) : 0;
      const nearX = ax + segDx * segT;
      const nearZ = az + segDz * segT;
      if (Math.hypot(cut.x - nearX, cut.z - nearZ) > 36) continue;

      if (modelSupportsRab && cutRabiolaCount >= 4) {
        const rabM = findLineToRabiolaCrossing(
          b.linePositions,
          b.startNode,
          b.nodeCount,
          cutRabiolaPositions,
          cutRabiolaCount,
          RABIOLA_SNAG_CONSTANTS.engageDistanceM,
        );
        if (rabM && rabM.dist <= RABIOLA_SNAG_CONSTANTS.engageDistanceM && (!bestMatch || rabM.dist < bestMatch.dist)) {
          bestMatch = rabM;
          bestHolder = b;
          bestAttachMode = 'rabiola';
          bestLocalOffset = { x: 0, y: -0.66, z: 0 };
        }
      }

      if (cutTrailingPositions && cutTrailingCount >= 4 && cut.cutElapsed >= 0.9) {
        const trailM = findClosestPolylineCrossing(
          b.linePositions,
          b.startNode,
          b.nodeCount,
          cutTrailingPositions,
          0,
          cutTrailingCount,
          0.08,
          0.98,
          0.04,
          0.98,
          RABIOLA_SNAG_CONSTANTS.engageDistanceM,
        );
        if (trailM && trailM.dist <= RABIOLA_SNAG_CONSTANTS.engageDistanceM && (!bestMatch || trailM.dist < bestMatch.dist)) {
          bestMatch = trailM;
          bestHolder = b;
          bestAttachMode = 'trailing_line';
          bestLocalOffset = { x: 0, y: 0.06, z: 0.06 };
        }
      }

      // Cabresto aparo is forbidden for ALL kites.
      // Raia & Veloster (and any kite) can be hooked directly by line onto frame/sail (kite_body).
      const bodyM = findLineToKiteBodyCrossing(
        b.linePositions,
        b.startNode,
        b.nodeCount,
        cut,
        cut.yaw,
        cut.pitch,
        cut.roll,
        0.64,
        RABIOLA_SNAG_CONSTANTS.minLineParamU,
        RABIOLA_SNAG_CONSTANTS.maxLineParamU,
      );
      if (bodyM && bodyM.dist <= 0.64 && (!bestMatch || bodyM.dist < bestMatch.dist)) {
        bestMatch = bodyM;
        bestHolder = b;
        bestAttachMode = 'kite_body';
        bestLocalOffset = bodyM.localAttachOffset;
      }
    }

    if (!bestMatch || !bestHolder) {
      cut.hookedToBotId = null;
      return { link: null, result: empty };
    }

    activeLink = {
      botId: bestHolder.botId,
      cutId: cut.cutId,
      sLine: bestMatch.paramA,
      sRabiola: bestMatch.paramB,
      attachMode: bestAttachMode,
      localAttachOffset: bestLocalOffset,
      contactPoint: { ...bestMatch.ptA },
      elapsedSec: 0,
      prevKnotPos: { ...bestMatch.ptA },
      hasPrevKnot: true,
    };
    holder = bestHolder;
  }

  if (!holder || !activeLink) {
    cut.hookedToBotId = null;
    cut.isAparada = false;
    cut.isAvoada = true;
    return { link: null, result: empty };
  }

  cut.hookedToBotId = holder.botId;
  cut.isAparada = true;
  cut.isAvoada = false;
  cut.hasLanded = false;
  cut.attachMode = activeLink.attachMode;
  cut.localAttachOffset = { ...activeLink.localAttachOffset };
  activeLink.elapsedSec += safeDt;

  const sampleBefore = samplePolylineAtParam(
    holder.linePositions,
    holder.startNode,
    holder.nodeCount,
    activeLink.sLine,
  );
  const invDt = 1 / Math.max(0.004, safeDt);
  const knotVel: Vec3 =
    activeLink.hasPrevKnot && activeLink.prevKnotPos
      ? {
          x: Math.max(-22, Math.min(22, (sampleBefore.point.x - activeLink.prevKnotPos.x) * invDt)),
          y: Math.max(-22, Math.min(22, (sampleBefore.point.y - activeLink.prevKnotPos.y) * invDt)),
          z: Math.max(-22, Math.min(22, (sampleBefore.point.z - activeLink.prevKnotPos.z) * invDt)),
        }
      : { x: 0, y: 0, z: 0 };

  const botWind: Vec3 = wind ?? { x: 2.2, y: 0.1, z: 1.6 };
  const safeMode = (activeLink.attachMode === 'cabresto' ? 'kite_body' : activeLink.attachMode) as
    | 'rabiola'
    | 'kite_body'
    | 'trailing_line';
  const actualBotReelVel = holder.botKite.reelVelocity ?? 0;
  const botReelingNow = actualBotReelVel > 0.08;
  const botLettingOutNow =
    actualBotReelVel < -0.05 || (holder.botKite.letOutSlack ?? 0) > 0.05;
  const pivotRes = stepHookedKiteAroundLinePivot({
    cut,
    linePositions: holder.linePositions,
    startNode: holder.startNode,
    nodeCount: holder.nodeCount,
    sLine: activeLink.sLine,
    sRabiola: activeLink.sRabiola,
    attachMode: safeMode,
    wind: botWind,
    knotVel,
    ownerPulling: Boolean(holder.botKite.isPulling),
    ownerReelingIn: botReelingNow,
    ownerLettingOut: botLettingOutNow,
    ownerTension: holder.botKite.tension ?? 0.38,
    ownerReelVelocity: Math.max(0, actualBotReelVel),
    ownerSpinning: Boolean(holder.botKite.isSpinning),
    ownerAngDelta: Math.abs(holder.botKite.bicoAngVel ?? 0) * safeDt * 0.45,
    elapsedSec: activeLink.elapsedSec,
    dt: safeDt,
    groundHeightFn,
    ownerAttachPoint: 'line',
  });

  activeLink.sLine = pivotRes.sLine;
  activeLink.sRabiola = pivotRes.sRabiola;
  activeLink.contactPoint = { ...pivotRes.anchorPoint };
  activeLink.prevKnotPos = { ...pivotRes.anchorPoint };
  activeLink.hasPrevKnot = true;
  cut.parentAnchor = {
    ownerAttachPoint: 'line',
    paramU: activeLink.sLine,
    worldPoint: { ...pivotRes.anchorPoint },
  };

  // Integrate position cleanly from pivot velocity (matches player cut_voada step)
  cut.x += cut.vx * safeDt;
  cut.y = Math.max(groundHeightFn(cut.x, cut.z) + 0.45, cut.y + cut.vy * safeDt);
  cut.z += cut.vz * safeDt;

  const botDist = Math.hypot(cut.x - holder.botPos.x, cut.z - holder.botPos.z);
  const heightDiff = Math.abs(cut.y - (holder.botPos.y + 1.5));
  if (
    (botDist < 2.2 && heightDiff < 2.2 && activeLink.sLine <= 0.14 && activeLink.elapsedSec >= 1.8) ||
    (botDist < 3.4 && heightDiff < 3.2 && activeLink.sLine <= 0.12 && activeLink.elapsedSec >= 22.0)
  ) {
    cut.collected = true;
    cut.hookedToBotId = null;
    cut.isAparada = false;
    cut.isAvoada = false;
    cut.hookPivotPoint = null;
    cut.hookLineTangent = null;
    cut.hookSlideSpeed = 0;
    cut.hookSpinOmega = 0;
    return {
      link: null,
      result: {
        hooked: false,
        capturedByBotId: holder.botId,
        botPin: null,
        rabiolaPin: null,
        weightLoad: 0,
      },
    };
  }

  const botPin: LineCruzoPin = {
    paramU: activeLink.sLine,
    contactPoint: {
      x: pivotRes.anchorPoint.x + pivotRes.hookNormal.x * pivotRes.sagMagnitude * 0.45,
      y: pivotRes.anchorPoint.y + pivotRes.hookNormal.y * pivotRes.sagMagnitude * 0.45,
      z: pivotRes.anchorPoint.z + pivotRes.hookNormal.z * pivotRes.sagMagnitude * 0.45,
    },
    hookNormal: { ...pivotRes.hookNormal },
    hookOffset: Math.min(0.24, Math.max(0.03, pivotRes.sagMagnitude * 0.9)),
    strength: Math.min(0.62, Math.max(0.28, 0.28 + pivotRes.weightLoad * 0.24 + pivotRes.hookTension * 0.14)),
    softBend: true,
  };
  const rabiolaPin: RabiolaSnagPin | null =
    safeMode === 'rabiola'
      ? {
          paramU: activeLink.sRabiola,
          contactPoint: { ...activeLink.contactPoint },
          hookNormal: { x: 0, y: 1, z: 0 },
          hookOffset: 0.1,
          strength: 0.92,
          lineTangent: pivotRes.lineTangent,
          tangleTightness: Math.max(0.45, Math.min(1.0, 0.48 + pivotRes.tangleFactor * 0.5)),
        }
      : null;

  return {
    link: activeLink,
    result: {
      hooked: true,
      capturedByBotId: null,
      botPin,
      rabiolaPin,
      weightLoad: pivotRes.weightLoad,
    },
  };
}

// === 3D VISUAL CONTROLLERS ===

interface BotCharacterRig {
  group: THREE.Group;
  bodyGroup?: THREE.Group;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  headGroup: THREE.Group;
  carretilha: CustomCarretilhaInstance;
  humanRig: HumanCharacterRig;
  handLineLocal: THREE.Vector3;
  handLineWorld: THREE.Vector3;
  spoolWorld: THREE.Vector3;
  cupLipWorld: THREE.Vector3;
  dispose: () => void;
}

function buildBotCharacterRig(sim: BotSimState, castShadow: boolean): BotCharacterRig {
  const appearance = generateBotAppearanceFromSeed(`${sim.id}:${sim.name}`, {
    skinHex: sim.skinHex,
    shirtHex: sim.shirtHex,
    shortsHex: sim.shortsHex,
    capHex: sim.capHex,
  });

  const humanRig = buildHumanCharacterRig({
    appearance,
    castShadow,
    carretilhaVariantId: sim.carretilhaVariantId,
  });
  humanRig.group.name = `bot_char_${sim.id}`;
  humanRig.setBackKite(sim.customization, kiteHasRabiola(sim.modelId), sim.rabiolaPalette);
  humanRig.setBackKiteVisible(sim.kite.mode === 'stowed');

  return {
    group: humanRig.group,
    bodyGroup: humanRig.bodyGroup,
    leftLeg: humanRig.leftLeg,
    rightLeg: humanRig.rightLeg,
    rightArm: humanRig.rightArm,
    leftArm: humanRig.leftArm,
    headGroup: humanRig.headGroup,
    carretilha: humanRig.carretilha,
    humanRig,
    handLineLocal: humanRig.handLineLocal,
    handLineWorld: humanRig.handLineWorld,
    spoolWorld: humanRig.spoolWorld,
    cupLipWorld: humanRig.cupLipWorld,
    dispose: () => {
      humanRig.dispose();
    },
  };
}

interface BotVisualEntry {
  sim: BotSimState;
  rig: BotCharacterRig;
  kite: BrazilianKiteInstance;
  builtKiteSerial: number;
  rabiola: KiteRabiola | null;
  line: KitePhysicalLine;
  lineStartNode: number;
  cutBaseFill: number;
  cabrestoGeo: THREE.BufferGeometry;
  cabrestoPos: Float32Array;
  cabrestoMat: THREE.ShaderMaterial;
  cabrestoMesh: THREE.Line;
  pendingLaunchReset?: boolean;
  accumVisualDt: number;
  lastAppliedWingFlex: number;
  lineMinX: number;
  lineMaxX: number;
  lineMinY: number;
  lineMaxY: number;
  lineMinZ: number;
  lineMaxZ: number;
  lastCruzoPin: LineCruzoPin | readonly LineCruzoPin[] | null;
  lastRabiolaPin: RabiolaSnagPin | readonly RabiolaSnagPin[] | null;
}

interface CutKiteVisualEntry {
  state: CutKiteEntityState;
  kite: BrazilianKiteInstance;
  rabiola: KiteRabiola | null;
  cabrestoGeo: THREE.BufferGeometry;
  cabrestoPos: Float32Array;
  cabrestoMat: THREE.ShaderMaterial;
  cabrestoMesh: THREE.Line;
  trailingLine: KiteTrailingLine;
}

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const EMPTY_FLOAT32 = new Float32Array(0);

export class KiteBotWorldManager {
  private scene: THREE.Scene;
  private maxAnisotropy: number;
  private castShadows: boolean;

  public bots: BotVisualEntry[] = [];
  public cutKites: CutKiteVisualEntry[] = [];
  public detachedRabiolas: DetachedRabiolaEntity[] = [];
  public detachedLinePieces: DetachedLinePieceEntity[] = [];
  public multiCruzo: MultiCruzoState = createInitialMultiCruzoState();
  public multiRabiolaSnag: MultiRabiolaSnagState = createInitialMultiRabiolaSnagState();
  public get cruzo(): CruzoContactState {
    return this.multiCruzo.slots[0];
  }
  public get rabiolaSnag(): RabiolaSnagState {
    return this.multiRabiolaSnag.slots[0];
  }
  private readonly _playerPinsScratch: LineCruzoPin[] = [];
  private readonly _emptySnagSlotByCutId = new Map<string, RabiolaSnagState>();
  private readonly _emptyRabPinByTargetId = new Map<string, RabiolaSnagPin | RabiolaSnagPin[]>();
  private readonly _emptyEngagedBotPins = new Map<string, LineCruzoPin | LineCruzoPin[]>();
  private botCruzoPairs = new Map<string, BotVsBotCruzoPairState>();
  private botPairCooldowns = new Map<string, number>();
  private playerRabiolaPairs = new Map<string, RabiolaPicotadaPairState>();
  private botRabiolaPairs = new Map<string, RabiolaPicotadaPairState>();
  private botAparoLinks = new Map<string, BotCutAparoLinkState>();
  private botById = new Map<string, BotVisualEntry>();
  private _cruzoBotIdsScratch = new Set<string>();
  private readonly _flyingOpponentsScratch: BotAiOpponentInfo[] = [];
  private readonly _flyingOpponentsPool: BotAiOpponentInfo[] = [];
  private readonly _otherModelsScratch: KiteModelId[] = [];
  private readonly _rabiolaCandidatesScratch: RabiolaSnagCandidate[] = [];
  private readonly _rabiolaCutCandidatesPool: Array<Extract<RabiolaSnagCandidate, { mode: 'cut_voada' }>> = [];
  private readonly _rabiolaBotCandidatesPool: Array<Extract<RabiolaSnagCandidate, { mode: 'bot_flying' }>> = [];
  private readonly _cruzoCandidatesScratch: CruzoStepCandidate[] = [];
  private readonly _cruzoCandidatesPool: CruzoStepCandidate[] = [];
  private readonly _botAparoCandidatesScratch: BotCutAparoCandidate[] = [];
  private readonly _botAparoCandidatesPool: BotCutAparoCandidate[] = [];
  private readonly _botPinsByIdScratch = new Map<string, LineCruzoPin | LineCruzoPin[]>();
  private readonly _botPicotadaPinsByIdScratch = new Map<string, RabiolaSnagPin | RabiolaSnagPin[]>();
  private readonly _botRabiolaAparoPinsScratch = new Map<string, LineCruzoPin | LineCruzoPin[]>();
  private readonly _cruzoExclusionsScratch = new Map<string, LineContactExclusion>();
  private readonly _snagExclusionsScratch = new Map<string, LineContactExclusion>();
  private readonly _botGuidesScratch: Array<{ x: number; y: number; z: number }> = [
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 },
  ];
  private readonly _cruzoBotAScratch: BotVsBotCruzoParticipant = {
    botId: '',
    lineId: 'linha-comum',
    kite: null as unknown as KitePhysicsState,
    linePositions: EMPTY_FLOAT32,
    startNode: 0,
    nodeCount: 0,
  };
  private readonly _cruzoBotBScratch: BotVsBotCruzoParticipant = {
    botId: '',
    lineId: 'linha-comum',
    kite: null as unknown as KitePhysicsState,
    linePositions: EMPTY_FLOAT32,
    startNode: 0,
    nodeCount: 0,
  };
  private readonly _obsPosScratch = { x: 0, y: 0, z: 0 };
  private readonly _detachedRabWindScratch = { x: 0, y: 0, z: 0 };
  private readonly _rabCenterScratch = { x: 0, y: 0, z: 0 };
  private readonly _rabTopScratch = { x: 0, y: 0, z: 0 };
  private readonly _rabFaceScratch = { x: 0, y: 0, z: 1 };
  private readonly _rabWindScratch: RabiolaWindState = {
    windX: 0,
    windY: 0,
    windZ: 0,
    kiteVx: 0,
    kiteVy: 0,
    kiteVz: 0,
    desbiquePulse: 0,
    isPulling: false,
    desbiqueActive: false,
    kiteBicoAngVel: 0,
    tension: 0,
    kiteCenterWorld: { x: 0, y: 0, z: 0 },
    kiteTopWorld: { x: 0, y: 0, z: 0 },
    kiteFaceNormal: { x: 0, y: 0, z: 1 },
    kiteClearanceRadius: 0.58,
    cameraPos: undefined,
  };
  private readonly _cutKiteStatesScratch: CutKiteEntityState[] = [];
  private readonly _aparoTargetsScratch: BotAiAparoTarget[] = [];
  private readonly _aparoTargetsPool: BotAiAparoTarget[] = [];
  private readonly _cruzoHintsScratch = new Map<string, BotCruzoHint>();
  private readonly _cruzoHintsPool: BotCruzoHint[] = [];
  private readonly _stepBotEnvScratch: BotAiEnvironment = {
    opponents: [],
    cruzoOpponentIds: undefined,
    cruzoHintsByBotId: undefined,
    globalCombatIntensity: undefined,
    rabiolaSnagged: false,
    lineObstacleContact: null,
    aparoTargets: undefined,
    playerPos: undefined,
    obstacleIndex: null,
  };
  private readonly _snagDetectScratch: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    pitch: number;
    roll: number;
    kiteScale: number;
    modelId: string;
    rabiolaPositions: Float32Array | null;
    rabiolaNodeCount: number;
    rabiolaMeters: number;
    groundHeightFn: (x: number, z: number) => number;
    ignoreRabiolaTreeSnag: boolean;
  } = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    kiteScale: 1,
    modelId: 'pipa',
    rabiolaPositions: null,
    rabiolaNodeCount: 0,
    rabiolaMeters: 0,
    groundHeightFn: surfaceHeightAt,
    ignoreRabiolaTreeSnag: true,
  };
  private readonly _allCombatFlyersScratch: Array<{
    id: string;
    entry: BotVisualEntry | null;
    ext: {
      botId: string;
      name: string;
      sim: BotSimState;
      line: KitePhysicalLine;
      rabiola: KiteRabiola | null;
      kite: BrazilianKiteInstance;
      lineStartNode: number;
      onCut: (
        cutParamBot: number,
        trailingKiteMeters: number,
        reelStubMeters: number,
        normalizedCutParam: number,
      ) => void;
      onApplyPins: (
        cruzoPin: LineCruzoPin | LineCruzoPin[] | null,
        rabiolaPin: RabiolaSnagPin | RabiolaSnagPin[] | null,
      ) => void;
    } | null;
    sim: BotSimState;
    line: KitePhysicalLine;
    rabiola: KiteRabiola | null;
    lineStartNode: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  }> = [];
  private readonly _allCombatFlyersPool: Array<{
    id: string;
    entry: BotVisualEntry | null;
    ext: {
      botId: string;
      name: string;
      sim: BotSimState;
      line: KitePhysicalLine;
      rabiola: KiteRabiola | null;
      kite: BrazilianKiteInstance;
      lineStartNode: number;
      onCut: (
        cutParamBot: number,
        trailingKiteMeters: number,
        reelStubMeters: number,
        normalizedCutParam: number,
      ) => void;
      onApplyPins: (
        cruzoPin: LineCruzoPin | LineCruzoPin[] | null,
        rabiolaPin: RabiolaSnagPin | RabiolaSnagPin[] | null,
      ) => void;
    } | null;
    sim: BotSimState;
    line: KitePhysicalLine;
    rabiola: KiteRabiola | null;
    lineStartNode: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  }> = [];
  private readonly _pieceCarriersScratch: DetachedPieceCarrier[] = [];
  private readonly _pieceCarriersPool: DetachedPieceCarrier[] = [];
  private readonly _rabiolaInteractablesScratch: DetachedRabiolaPieceInteractable[] = [];
  private readonly _rabiolaInteractablesPool: DetachedRabiolaPieceInteractable[] = [];
  private readonly _emptyCapturedLinePieces: CapturedDetachedLinePieceEvent[] = [];
  private readonly _emptyCapturedRabiolas: CapturedDetachedRabiolaEvent[] = [];
  private readonly _cutRabCameraScratch = { x: 0, y: 0, z: 0 };
  private readonly _cutRabCenterScratch = { x: 0, y: 0, z: 0 };
  private readonly _cutRabTopScratch = { x: 0, y: 0, z: 0 };
  private readonly _cutRabFaceScratch = { x: 0, y: 0, z: 1 };
  private readonly _cutRabWindScratch: RabiolaWindState = {
    windX: 0,
    windY: 0,
    windZ: 0,
    kiteVx: 0,
    kiteVy: 0,
    kiteVz: 0,
    desbiquePulse: 0,
    isPulling: false,
    desbiqueActive: false,
    kiteBicoAngVel: 0,
    tension: 0,
    kiteCenterWorld: { x: 0, y: 0, z: 0 },
    kiteTopWorld: { x: 0, y: 0, z: 0 },
    kiteFaceNormal: { x: 0, y: 0, z: 1 },
    kiteClearanceRadius: 0.58,
    cameraPos: undefined,
    obstacleResolver: null,
  };
  private readonly _botLineParamsScratch: KiteLineStepParams = {
    reelExit: { x: 0, y: 0, z: 0 },
    guidePoints: undefined,
    kiteAttach: { x: 0, y: 0, z: 0 },
    connectedToKite: true,
    lineLength: 0,
    tension: 0,
    desbiqueActive: false,
    desbiqueSlack: 0,
    desbiquePulse: 0,
    isPulling: false,
    letOutSlack: 0,
    reelVelocity: 0,
    windX: 0,
    windY: 0,
    windZ: 0,
    kiteVx: 0,
    kiteVy: 0,
    kiteVz: 0,
    elapsedTime: 0,
    dt: 0,
    groundHeightFn: surfaceHeightAt,
    boxColliders: undefined,
    cylinderColliders: undefined,
    trees: undefined,
    powerWireSpans: undefined,
    colliderQuery: undefined,
    cruzoPin: null,
    cruzoPins: undefined,
    slowRetract: false,
    retractSpeedMax: undefined,
    cameraPos: undefined,
    isBot: true,
  };
  private combatIntensityOverride: BotCombatIntensity | null = null;
  private marimbaHookState: {
    cutId: string;
    segmentKind: MarimbaHookSegmentKind;
    paramU: number;
    point: Vec3;
    activePull: boolean;
  } | null = null;
  private extraMarimbaHookStates: Array<{
    cutId: string;
    segmentKind: MarimbaHookSegmentKind;
    paramU: number;
    point: Vec3;
    activePull: boolean;
  }> = [];
  private _visualTick = 0;
  private worldTrees: readonly TreeSpec[] = [];
  private worldPowerWireSpans: readonly PowerWireSpan[] = [];
  private worldObstacleIndex: WorldObstacleSnagIndex | null = null;
  private fallbackObstacleIndex: WorldObstacleSnagIndex | null = null;
  private cutCounter = 0;

  public setWorldObstacleIndex(index: WorldObstacleSnagIndex | null): void {
    this.worldObstacleIndex = index;
  }

  private getEffectiveObstacleIndex(): WorldObstacleSnagIndex | null {
    if (this.worldObstacleIndex) return this.worldObstacleIndex;
    if (this.worldTrees.length === 0 && this.worldPowerWireSpans.length === 0) {
      return null;
    }
    if (!this.fallbackObstacleIndex) {
      this.fallbackObstacleIndex = new WorldObstacleSnagIndex({
        trees: this.worldTrees,
        powerWireSpans: this.worldPowerWireSpans,
        groundHeightFn: surfaceHeightAt,
      });
    }
    return this.fallbackObstacleIndex;
  }

  public setMarimbaHookState(
    hook: {
      cutId: string;
      segmentKind: MarimbaHookSegmentKind;
      paramU: number;
      point: Vec3;
      activePull: boolean;
    } | null,
  ): void {
    this.marimbaHookState = hook
      ? {
          cutId: hook.cutId,
          segmentKind: hook.segmentKind,
          paramU: hook.paramU,
          point: { x: hook.point.x, y: hook.point.y, z: hook.point.z },
          activePull: hook.activePull,
        }
      : null;
  }

  public setExtraMarimbaHookStates(
    hooks: ReadonlyArray<{
      cutId: string;
      segmentKind: MarimbaHookSegmentKind;
      paramU: number;
      point: Vec3;
      activePull: boolean;
    }>,
  ): void {
    this.extraMarimbaHookStates.length = 0;
    for (let i = 0; i < hooks.length; i++) {
      const h = hooks[i];
      this.extraMarimbaHookStates.push({
        cutId: h.cutId,
        segmentKind: h.segmentKind,
        paramU: h.paramU,
        point: { x: h.point.x, y: h.point.y, z: h.point.z },
        activePull: h.activePull,
      });
    }
  }

  public setCombatIntensity(intensity: BotCombatIntensity | null): void {
    this.combatIntensityOverride = intensity ? normalizeBotCombatIntensity(intensity) : null;
  }

  public getCombatIntensity(): BotCombatIntensity {
    return this.combatIntensityOverride ?? 'normal';
  }

  constructor(
    scene: THREE.Scene,
    maxAnisotropy: number,
    castShadows: boolean,
    opts?: {
      manualPlacements?: readonly BotPlacementSpec[];
      trees?: readonly TreeSpec[];
      powerWireSpans?: readonly PowerWireSpan[];
      obstacleIndex?: WorldObstacleSnagIndex | null;
    },
  ) {
    this.scene = scene;
    this.maxAnisotropy = maxAnisotropy;
    this.castShadows = castShadows;
    this.worldTrees = opts?.trees ?? [];
    this.worldPowerWireSpans = opts?.powerWireSpans ?? [];
    this.worldObstacleIndex = opts?.obstacleIndex ?? null;

    const sims = opts?.manualPlacements
      ? createBotSimsFromPlacements(opts.manualPlacements)
      : createInitialBotSims();
    for (const sim of sims) {
      const rig: BotCharacterRig = sim.placementSpec
        ? buildManualBotActor(sim.placementSpec, { castShadow: this.castShadows })
        : buildBotCharacterRig(sim, this.castShadows);
      rig.humanRig.setBackKite(sim.customization, kiteHasRabiola(sim.modelId), sim.rabiolaPalette);
      this.scene.add(rig.group);

      const kite = buildBrazilianKite({
        scale: sim.kiteScale || 2.2,
        maxAnisotropy: this.maxAnisotropy,
        castShadow: this.castShadows,
        customization: sim.customization,
      });
      this.scene.add(kite.group);

      const hasRab = kiteHasRabiola(sim.modelId);
      const botSeed = 1901 + this.bots.length * 257;
      const rabiola = hasRab
        ? new KiteRabiola({
            totalLengthMeters: sim.rabiolaMeters,
            randomSeed: botSeed,
            colorPalette: sim.rabiolaPalette,
            performanceProfile: 'bot',
          })
        : null;
      if (rabiola) {
        this.scene.add(rabiola.group);
      }

      const lineColorHex = getLineTypeSpec(sim.lineId).colorHex;
      const lineNodeCount = sim.maxLineLength > 450 ? 40 : sim.maxLineLength > 240 ? 34 : 26;
      const line = new KitePhysicalLine(lineNodeCount, {
        color: lineColorHex,
        ...BOT_LINE_THREAD_VISUAL_OPTS,
      });
      this.scene.add(line.lineMesh);

      const cabrestoPos = new Float32Array(9);
      const cabrestoGeo = new THREE.BufferGeometry();
      cabrestoGeo.setAttribute('position', new THREE.BufferAttribute(cabrestoPos, 3));
      const cabrestoMat = createDelicateThreadMaterial({
        color: 0xe8eff7,
        nearAlpha: 0.34,
        farAlpha: 0.18,
        attenRate: 0.042,
      });
      const cabrestoMesh = new THREE.Line(cabrestoGeo, cabrestoMat);
      cabrestoMesh.frustumCulled = false;
      this.scene.add(cabrestoMesh);

      const entry: BotVisualEntry = {
        sim,
        rig,
        kite,
        builtKiteSerial: sim.kiteSerial,
        rabiola,
        line,
        lineStartNode: 2,
        cutBaseFill: 0.36,
        cabrestoGeo,
        cabrestoPos,
        cabrestoMat,
        cabrestoMesh,
        accumVisualDt: 0,
        lastAppliedWingFlex: 0,
        lineMinX: 0,
        lineMaxX: 0,
        lineMinY: 0,
        lineMaxY: 0,
        lineMinZ: 0,
        lineMaxZ: 0,
        lastCruzoPin: null,
        lastRabiolaPin: null,
      };
      this.bots.push(entry);
      this.botById.set(sim.id, entry);
      this.syncBotVisuals(entry, 0, 0.016, true, null, null);
    }
  }

  private rebuildBotKiteAndRabiola(entry: BotVisualEntry): void {
    this.scene.remove(entry.kite.group);
    entry.kite.dispose();
    entry.kite = buildBrazilianKite({
      scale: entry.sim.kiteScale || 2.2,
      maxAnisotropy: this.maxAnisotropy,
      castShadow: this.castShadows,
      customization: entry.sim.customization,
    });
    this.scene.add(entry.kite.group);

    entry.line.material.color.setHex(getLineTypeSpec(entry.sim.lineId).colorHex);

    if (entry.rabiola) {
      this.scene.remove(entry.rabiola.group);
      entry.rabiola.dispose();
      entry.rabiola = null;
    }
    if (kiteHasRabiola(entry.sim.modelId)) {
      const botIdx = Math.max(0, this.bots.indexOf(entry));
      entry.rabiola = new KiteRabiola({
        totalLengthMeters: entry.sim.rabiolaMeters,
        randomSeed: 1901 + botIdx * 257,
        colorPalette: entry.sim.rabiolaPalette,
        performanceProfile: 'bot',
      });
      this.scene.add(entry.rabiola.group);
    }

    entry.rig.humanRig.setBackKite(
      entry.sim.customization,
      kiteHasRabiola(entry.sim.modelId),
      entry.sim.rabiolaPalette,
    );
  }

  private spawnDetachedRabiola(
    severedMeters: number,
    severedSpineSlice: Float32Array,
    severedNodeCount: number,
    colorPalette?: string[],
  ): void {
    const entity = new DetachedRabiolaEntity(
      severedMeters,
      severedSpineSlice,
      severedNodeCount,
      4100 + this.detachedRabiolas.length * 131,
      colorPalette,
    );
    this.scene.add(entity.rabiola.group);
    this.detachedRabiolas.push(entity);
  }

  private spawnDetachedRabiolaPieces(
    pieces: ReadonlyArray<DetachedTailPieceData>,
    colorPalette?: readonly string[],
    cutterId?: string | null,
    graceSec = 0.85,
  ): void {
    const paletteCopy = colorPalette ? [...colorPalette] : undefined;
    for (let i = 0; i < pieces.length; i++) {
      const entity = DetachedRabiolaEntity.fromExtractedPiece(
        pieces[i],
        4100 + (this.detachedRabiolas.length + i) * 131,
        paletteCopy,
      );
      if (cutterId) {
        entity.unhookableById = cutterId;
        entity.unhookableRemainingSec = graceSec;
      }
      this.scene.add(entity.rabiola.group);
      this.detachedRabiolas.push(entity);
    }
  }

  public prewarmShaders(compileFn: (obj: THREE.Object3D) => void): void {
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      const wasKiteVis = b.kite.group.visible;
      const wasCabVis = b.cabrestoMesh.visible;
      const wasLineVis = b.line.lineMesh.visible;
      const wasRabVis = b.rabiola ? b.rabiola.group.visible : false;

      b.kite.group.visible = true;
      b.cabrestoMesh.visible = true;
      b.line.lineMesh.visible = true;
      if (b.rabiola) b.rabiola.group.visible = true;

      compileFn(b.kite.group);
      compileFn(b.cabrestoMesh);
      compileFn(b.line.lineMesh);
      if (b.rabiola) compileFn(b.rabiola.group);

      b.kite.group.visible = wasKiteVis;
      b.cabrestoMesh.visible = wasCabVis;
      b.line.lineMesh.visible = wasLineVis;
      if (b.rabiola) b.rabiola.group.visible = wasRabVis;
    }
  }

  public update(
    elapsedTime: number,
    dt: number,
    playerKite: KitePhysicsState,
    playerLine: KitePhysicalLine | null,
    playerLineId: string,
    isPlaying: boolean,
    boxColliders: BoxCollider[],
    cylinderColliders: CylinderCollider[],
    playerPos?: Vec3,
    playerReelingIn = false,
    colliderQuery?: ColliderQueryFn,
    playerRabiola?: KiteRabiola | null,
    skipVisualUploads = false,
    visualLodOpts?: { farDistM?: number; farStride?: number },
    playerModelId?: KiteModelId,
    playerKiteScale?: number,
    externalFlyers?: readonly {
      botId: string;
      name: string;
      sim: BotSimState;
      line: KitePhysicalLine;
      rabiola: KiteRabiola | null;
      kite: BrazilianKiteInstance;
      lineStartNode: number;
      onCut: (
        cutParamBot: number,
        trailingKiteMeters: number,
        reelStubMeters: number,
        normalizedCutParam: number,
      ) => void;
      onApplyPins: (
        cruzoPin: LineCruzoPin | LineCruzoPin[] | null,
        rabiolaPin: RabiolaSnagPin | RabiolaSnagPin[] | null,
      ) => void;
    }[],
    resolvePlayerLineAtParam?: (paramU: number) => {
      lineId: string;
      playerDurabilityMult?: number;
    },
  ): {
    cruzoResult: CruzoStepResult;
    rabiolaSnagResult: RabiolaSnagResult;
    playerPin: LineCruzoPin | null;
    playerPins: LineCruzoPin[];
    playerRabiolaPin: RabiolaSnagPin | null;
    justCutId: string | null;
    justCutBotName: string | null;
    justCutKiteName: string | null;
    justPicotadaBotName: string | null;
    playerRabiolaPicotadaByBotName: string | null;
    aparoCapturedCut: CutKiteEntityState | null;
    aparoCapturedCuts: CutKiteEntityState[];
    slicedFreeCutIds: string[];
    cutVoadaSliceEvents: CutVoadaSliceEvent[];
    capturedLinePieces: CapturedDetachedLinePieceEvent[];
    capturedRabiolaEvents: CapturedDetachedRabiolaEvent[];
    multiCruzoCount: number;
    multiAparoCount: number;
    sliceProgressPct: number;
  } {
    // Tick down Bot-vs-Bot pair cooldowns
    if (dt > 0) {
      for (const [k, cd] of this.botPairCooldowns) {
        if (cd <= dt) this.botPairCooldowns.delete(k);
        else this.botPairCooldowns.set(k, cd - dt);
      }
    }

    // Build shared opponent snapshot & airborne aparo targets for tactical Bot AI perception (pooled, zero-alloc)
    const flyingOpponents = this._flyingOpponentsScratch;
    flyingOpponents.length = 0;
    const pushFlyingOpponent = (
      id: string,
      kite: KitePhysicsState,
      lineId: string,
      px: number | undefined,
      py: number | undefined,
      pz: number | undefined,
    ) => {
      const idx = flyingOpponents.length;
      let slot = this._flyingOpponentsPool[idx];
      if (!slot) {
        slot = {
          id,
          kiteX: kite.x,
          kiteY: kite.y,
          kiteZ: kite.z,
          kiteVx: kite.vx,
          kiteVy: kite.vy,
          kiteVz: kite.vz,
          lineLength: kite.lineLength,
          lineId,
          isPulling: kite.isPulling,
          tension: kite.tension,
          bicoAngle: kite.bicoAngle,
          desbiqueActive: kite.desbiqueActive,
          playerX: px,
          playerY: py,
          playerZ: pz,
        };
        this._flyingOpponentsPool[idx] = slot;
      } else {
        slot.id = id;
        slot.kiteX = kite.x;
        slot.kiteY = kite.y;
        slot.kiteZ = kite.z;
        slot.kiteVx = kite.vx;
        slot.kiteVy = kite.vy;
        slot.kiteVz = kite.vz;
        slot.lineLength = kite.lineLength;
        slot.lineId = lineId;
        slot.isPulling = kite.isPulling;
        slot.tension = kite.tension;
        slot.bicoAngle = kite.bicoAngle;
        slot.desbiqueActive = kite.desbiqueActive;
        slot.playerX = px;
        slot.playerY = py;
        slot.playerZ = pz;
      }
      flyingOpponents.push(slot);
    };
    if (isPlaying && playerKite.mode === 'flying') {
      pushFlyingOpponent(
        'player',
        playerKite,
        playerLineId,
        playerPos?.x,
        playerPos?.y,
        playerPos?.z,
      );
    }
    for (let j = 0; j < this.bots.length; j++) {
      const bj = this.bots[j].sim;
      if (bj.kite.mode === 'flying') {
        pushFlyingOpponent(
          bj.id,
          bj.kite,
          bj.lineId,
          bj.player.x,
          bj.player.y,
          bj.player.z,
        );
      }
    }
    const extList = externalFlyers ?? [];
    for (let j = 0; j < extList.length; j++) {
      const ej = extList[j];
      if (ej.sim.kite.mode === 'flying') {
        pushFlyingOpponent(
          ej.botId,
          ej.sim.kite,
          ej.sim.lineId,
          ej.sim.player.x,
          ej.sim.player.y,
          ej.sim.player.z,
        );
      }
    }

    const aparoTargets = this._aparoTargetsScratch;
    aparoTargets.length = 0;
    for (let k = 0; k < this.cutKites.length; k++) {
      const st = this.cutKites[k].state;
      if (st.collected || st.hasLanded || isCutKiteSnagged(st) || st.hookedToPlayer) continue;
      if (st.fromPlayer && st.cutElapsed < 0.75) continue;
      const idx = aparoTargets.length;
      let slot = this._aparoTargetsPool[idx];
      if (!slot) {
        slot = {
          cutId: st.cutId,
          botId: st.botId,
          kiteX: st.x,
          kiteY: st.y,
          kiteZ: st.z,
          vx: st.vx,
          vy: st.vy,
          vz: st.vz,
          hookedToPlayer: st.hookedToPlayer,
          hookedToBotId: st.hookedToBotId,
          hasLanded: st.hasLanded,
          collected: st.collected,
          fromPlayer: st.fromPlayer,
        };
        this._aparoTargetsPool[idx] = slot;
      } else {
        slot.cutId = st.cutId;
        slot.botId = st.botId;
        slot.kiteX = st.x;
        slot.kiteY = st.y;
        slot.kiteZ = st.z;
        slot.vx = st.vx;
        slot.vy = st.vy;
        slot.vz = st.vz;
        slot.hookedToPlayer = st.hookedToPlayer;
        slot.hookedToBotId = st.hookedToBotId;
        slot.hasLanded = st.hasLanded;
        slot.collected = st.collected;
        slot.fromPlayer = st.fromPlayer;
      }
      aparoTargets.push(slot);
    }

    // Build live cruzo line-crossing hints so bots in active cruzo saw directly across the contact plane
    const cruzoHints = this._cruzoHintsScratch;
    cruzoHints.clear();
    let cruzoHintPoolIdx = 0;
    const setPooledCruzoHint = (
      botId: string,
      cx: number,
      cy: number,
      cz: number,
      dx: number,
      dy: number,
      dz: number,
      selfCutDamage = 0,
      oppCutDamage = 0,
    ) => {
      const len = Math.hypot(dx, dy, dz) || 1;
      let hint = this._cruzoHintsPool[cruzoHintPoolIdx];
      if (!hint) {
        hint = {
          contactPoint: { x: cx, y: cy, z: cz },
          oppLineDir: { x: dx / len, y: dy / len, z: dz / len },
          selfCutDamage,
          oppCutDamage,
        };
        this._cruzoHintsPool[cruzoHintPoolIdx] = hint;
      } else {
        hint.contactPoint.x = cx;
        hint.contactPoint.y = cy;
        hint.contactPoint.z = cz;
        hint.oppLineDir.x = dx / len;
        hint.oppLineDir.y = dy / len;
        hint.oppLineDir.z = dz / len;
        hint.selfCutDamage = selfCutDamage;
        hint.oppCutDamage = oppCutDamage;
      }
      cruzoHintPoolIdx += 1;
      cruzoHints.set(botId, hint);
    };
    if (isPlaying && playerKite.mode === 'flying') {
      for (let s = 0; s < this.multiCruzo.slots.length; s++) {
        const slot = this.multiCruzo.slots[s];
        if (!slot.active || !slot.botId) continue;
        setPooledCruzoHint(
          slot.botId,
          slot.contactPoint.x,
          slot.contactPoint.y,
          slot.contactPoint.z,
          playerKite.x - (playerPos?.x ?? playerKite.x),
          playerKite.y - ((playerPos?.y ?? 0) + 1.4),
          playerKite.z - (playerPos?.z ?? playerKite.z),
          Math.max(slot.botCutDamage, slot.botCutDamage2 ?? 0),
          Math.max(slot.playerCutDamage, slot.playerCutDamage2 ?? 0),
        );
      }
    }
    for (const pair of this.botCruzoPairs.values()) {
      if (!pair.hasPrevContact) continue;
      const bAEntry = this.botById.get(pair.botAId);
      const bBEntry = this.botById.get(pair.botBId);
      if (!bAEntry || !bBEntry) continue;
      const dmgA = Math.max(pair.damageToA, pair.damageToA2 ?? 0);
      const dmgB = Math.max(pair.damageToB, pair.damageToB2 ?? 0);
      setPooledCruzoHint(
        pair.botAId,
        pair.contactPoint.x,
        pair.contactPoint.y,
        pair.contactPoint.z,
        bBEntry.sim.kite.x - bBEntry.sim.player.x,
        bBEntry.sim.kite.y - (bBEntry.sim.player.y + 1.4),
        bBEntry.sim.kite.z - bBEntry.sim.player.z,
        dmgA,
        dmgB,
      );
      setPooledCruzoHint(
        pair.botBId,
        pair.contactPoint.x,
        pair.contactPoint.y,
        pair.contactPoint.z,
        bAEntry.sim.kite.x - bAEntry.sim.player.x,
        bAEntry.sim.kite.y - (bAEntry.sim.player.y + 1.4),
        bAEntry.sim.kite.z - bAEntry.sim.player.z,
        dmgB,
        dmgA,
      );
    }

    const farDistM = Math.max(25, visualLodOpts?.farDistM ?? 90);
    const farDistSq = farDistM * farDistM;
    const farStride = Math.max(1, Math.round(visualLodOpts?.farStride ?? 2));
    const obsX = playerPos ? playerPos.x : 0;
    const obsY = playerPos ? playerPos.y : 0;
    const obsZ = playerPos ? playerPos.z : 0;

    // 1. Step all bot AIs and kite physics
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      const wasFlying = b.sim.kite.mode === 'flying';
      let inPlayerCruzo = false;
      for (let s = 0; s < this.multiCruzo.slots.length; s++) {
        const slot = this.multiCruzo.slots[s];
        if (slot.active && slot.botId === b.sim.id) {
          inPlayerCruzo = true;
          break;
        }
      }
      let inBotCruzo = false;
      this._cruzoBotIdsScratch.clear();
      if (inPlayerCruzo) this._cruzoBotIdsScratch.add('player');
      for (const p of this.botCruzoPairs.values()) {
        if (p.hasPrevContact && (p.botAId === b.sim.id || p.botBId === b.sim.id)) {
          inBotCruzo = true;
          this._cruzoBotIdsScratch.add(p.botAId === b.sim.id ? p.botBId : p.botAId);
        }
      }
      const inCruzo = inPlayerCruzo || inBotCruzo;
      const otherModels = this._otherModelsScratch;
      otherModels.length = 0;
      if (!wasFlying && b.sim.cutCooldown <= dt && b.sim.kite.mode === 'lost') {
        for (let j = 0; j < this.bots.length; j++) {
          if (j !== i && this.bots[j].sim.kite.mode === 'flying') {
            otherModels.push(this.bots[j].sim.modelId);
          }
        }
      }

      let rabiolaSnagged = false;
      for (let s = 0; s < this.multiRabiolaSnag.slots.length; s++) {
        const slot = this.multiRabiolaSnag.slots[s];
        if (slot.active && slot.mode === 'bot_flying' && slot.targetId === b.sim.id) {
          rabiolaSnagged = true;
          break;
        }
      }

      const stepEnv = this._stepBotEnvScratch;
      stepEnv.opponents = flyingOpponents;
      stepEnv.cruzoOpponentIds = this._cruzoBotIdsScratch;
      stepEnv.cruzoHintsByBotId = cruzoHints;
      stepEnv.globalCombatIntensity = this.combatIntensityOverride ?? undefined;
      stepEnv.rabiolaSnagged = rabiolaSnagged;
      stepEnv.lineObstacleContact = b.line.sim.obstacleContact;
      stepEnv.aparoTargets = aparoTargets;
      stepEnv.playerPos = playerPos;
      stepEnv.obstacleIndex = this.getEffectiveObstacleIndex();
      stepBotSim(b.sim, elapsedTime, dt, inCruzo, surfaceHeightAt, otherModels, Math.random, stepEnv);
      const isFlyingNow = b.sim.kite.mode === 'flying';
      if (!wasFlying && isFlyingNow) {
        if (b.builtKiteSerial !== b.sim.kiteSerial) {
          this.rebuildBotKiteAndRabiola(b);
          b.builtKiteSerial = b.sim.kiteSerial;
        }
        b.line.setVisible(true);
        b.pendingLaunchReset = true;
      }
      if (isFlyingNow) {
        if (b.sim.pendingWireSnap) {
          b.sim.pendingWireSnap = false;
          this.spawnCutKiteFromBot(b, 0.65);
          continue;
        }
        const obsIndex = this.getEffectiveObstacleIndex();
        const bdx = b.sim.kite.x - obsX;
        const bdz = b.sim.kite.z - obsZ;
        const bDistSq = bdx * bdx + bdz * bdz;
        const skipDistantSnag =
          playerPos != null &&
          farStride > 1 &&
          bDistSq > farDistSq &&
          b.sim.kite.y >= 14 &&
          (i + this._visualTick) % farStride !== 0;
        if (
          obsIndex &&
          !skipDistantSnag &&
          !b.sim.kite.obstacleSnagged &&
          !(b.sim.kite.snagReleaseCooldownSec && b.sim.kite.snagReleaseCooldownSec > 0)
        ) {
          const rabReady = Boolean(b.rabiola && b.rabiola.isInitialized() && b.rabiola.group.visible);
          const snagParams = this._snagDetectScratch;
          snagParams.x = b.sim.kite.x;
          snagParams.y = b.sim.kite.y;
          snagParams.z = b.sim.kite.z;
          snagParams.vx = b.sim.kite.vx;
          snagParams.vy = b.sim.kite.vy;
          snagParams.vz = b.sim.kite.vz;
          snagParams.yaw = b.sim.kite.yaw;
          snagParams.pitch = b.sim.kite.pitch;
          snagParams.roll = b.sim.kite.roll;
          snagParams.kiteScale = b.sim.kiteScale;
          snagParams.modelId = b.sim.modelId;
          snagParams.rabiolaPositions = rabReady ? b.rabiola!.getSpinePositions() : null;
          snagParams.rabiolaNodeCount = rabReady ? b.rabiola!.getSpineCount() : 0;
          snagParams.rabiolaMeters = b.sim.rabiolaMeters;
          snagParams.groundHeightFn = surfaceHeightAt;
          snagParams.ignoreRabiolaTreeSnag = true;
          const snagHit = obsIndex.detectKiteSnag(snagParams);
          if (snagHit) {
            applyObstacleSnagToFlyingKite(b.sim.kite, snagHit, surfaceHeightAt);
          }
        }
      } else {
        b.sim.pendingWireSnap = false;
      }
    }

    let obsPos: { x: number; y: number; z: number } | undefined;
    if (playerPos) {
      this._obsPosScratch.x = playerPos.x;
      this._obsPosScratch.y = playerPos.y + 1.6;
      this._obsPosScratch.z = playerPos.z;
      obsPos = this._obsPosScratch;
    }

    // 1b. Sync bot rigs, kites, rabiolas, and physical lines BEFORE combat/cruzo/picotada
    // so all line & rabiola polylines (plus preStepPositions) match current-frame kinematics with zero 1-frame lag.
    this._visualTick = (this._visualTick + 1) & 1023;
    const allowDistThrottle = !skipVisualUploads && playerPos != null && getSharedTailCameraZoom() < 2.6;

    // Precompute padded player line AABB so distant bots whose mid-line crosses the player or another bot NEVER throttle
    const aabbPadThrottle = 24;
    let playerLineActiveAabb = false;
    let pMinX = 0;
    let pMaxX = 0;
    let pMinY = 0;
    let pMaxY = 0;
    let pMinZ = 0;
    let pMaxZ = 0;
    if (isPlaying && playerKite.mode === 'flying' && playerPos && playerLine?.sim.initialized) {
      playerLineActiveAabb = true;
      pMinX = Math.min(playerPos.x, playerKite.x) - aabbPadThrottle;
      pMaxX = Math.max(playerPos.x, playerKite.x) + aabbPadThrottle;
      pMinY = Math.min(playerPos.y, playerKite.y) - aabbPadThrottle;
      pMaxY = Math.max(playerPos.y, playerKite.y) + aabbPadThrottle;
      pMinZ = Math.min(playerPos.z, playerKite.z) - aabbPadThrottle;
      pMaxZ = Math.max(playerPos.z, playerKite.z) + aabbPadThrottle;
    }

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      const needsLaunchReset = Boolean(b.pendingLaunchReset);
      b.pendingLaunchReset = false;

      let stepDt = dt;
      if (
        allowDistThrottle &&
        !needsLaunchReset &&
        !b.lastCruzoPin &&
        !b.lastRabiolaPin &&
        !b.line.sim.obstacleContact.snagged &&
        farStride > 1 &&
        b.sim.kite.mode === 'flying'
      ) {
        // Never skip stepping when another flying bot/player line overlaps our line's padded 3D span
        let hasNearbyFlyer = false;
        const bMinX = b.line.sim.initialized
          ? Math.min(b.sim.player.x, b.sim.kite.x, b.lineMinX) - aabbPadThrottle
          : Math.min(b.sim.player.x, b.sim.kite.x) - aabbPadThrottle;
        const bMaxX = b.line.sim.initialized
          ? Math.max(b.sim.player.x, b.sim.kite.x, b.lineMaxX) + aabbPadThrottle
          : Math.max(b.sim.player.x, b.sim.kite.x) + aabbPadThrottle;
        const bMinY = b.line.sim.initialized
          ? Math.min(b.sim.player.y, b.sim.kite.y, b.lineMinY) - aabbPadThrottle
          : Math.min(b.sim.player.y, b.sim.kite.y) - aabbPadThrottle;
        const bMaxY = b.line.sim.initialized
          ? Math.max(b.sim.player.y, b.sim.kite.y, b.lineMaxY) + aabbPadThrottle
          : Math.max(b.sim.player.y, b.sim.kite.y) + aabbPadThrottle;
        const bMinZ = b.line.sim.initialized
          ? Math.min(b.sim.player.z, b.sim.kite.z, b.lineMinZ) - aabbPadThrottle
          : Math.min(b.sim.player.z, b.sim.kite.z) - aabbPadThrottle;
        const bMaxZ = b.line.sim.initialized
          ? Math.max(b.sim.player.z, b.sim.kite.z, b.lineMaxZ) + aabbPadThrottle
          : Math.max(b.sim.player.z, b.sim.kite.z) + aabbPadThrottle;

        if (
          playerLineActiveAabb &&
          !(bMaxX < pMinX || pMaxX < bMinX || bMaxY < pMinY || pMaxY < bMinY || bMaxZ < pMinZ || pMaxZ < bMinZ)
        ) {
          hasNearbyFlyer = true;
        }
        if (!hasNearbyFlyer) {
          for (let j = 0; j < this.bots.length; j++) {
            if (j === i) continue;
            const ob = this.bots[j];
            if (ob.sim.kite.mode !== 'flying') continue;
            const oMinX = Math.min(ob.sim.player.x, ob.sim.kite.x);
            const oMaxX = Math.max(ob.sim.player.x, ob.sim.kite.x);
            const oMinY = Math.min(ob.sim.player.y, ob.sim.kite.y);
            const oMaxY = Math.max(ob.sim.player.y, ob.sim.kite.y);
            const oMinZ = Math.min(ob.sim.player.z, ob.sim.kite.z);
            const oMaxZ = Math.max(ob.sim.player.z, ob.sim.kite.z);
            if (!(bMaxX < oMinX || oMaxX < bMinX || bMaxY < oMinY || oMaxY < bMinY || bMaxZ < oMinZ || oMaxZ < bMinZ)) {
              hasNearbyFlyer = true;
              break;
            }
          }
        }
        if (!hasNearbyFlyer && extList.length > 0) {
          for (let j = 0; j < extList.length; j++) {
            const oe = extList[j];
            if (oe.sim.kite.mode !== 'flying') continue;
            const oMinX = Math.min(oe.sim.player.x, oe.sim.kite.x);
            const oMaxX = Math.max(oe.sim.player.x, oe.sim.kite.x);
            const oMinY = Math.min(oe.sim.player.y, oe.sim.kite.y);
            const oMaxY = Math.max(oe.sim.player.y, oe.sim.kite.y);
            const oMinZ = Math.min(oe.sim.player.z, oe.sim.kite.z);
            const oMaxZ = Math.max(oe.sim.player.z, oe.sim.kite.z);
            if (!(bMaxX < oMinX || oMaxX < bMinX || bMaxY < oMinY || oMaxY < bMinY || bMaxZ < oMinZ || oMaxZ < bMinZ)) {
              hasNearbyFlyer = true;
              break;
            }
          }
        }
        const kdx = b.sim.kite.x - obsX;
        const kdy = b.sim.kite.y - obsY;
        const kdz = b.sim.kite.z - obsZ;
        const bdx = b.sim.player.x - obsX;
        const bdz = b.sim.player.z - obsZ;
        const kiteDistSq = kdx * kdx + kdy * kdy + kdz * kdz;
        const botPlayerDistSq = bdx * bdx + bdz * bdz;
        if (!hasNearbyFlyer && Math.min(kiteDistSq, botPlayerDistSq) > farDistSq) {
          b.accumVisualDt += dt;
          if (((i + this._visualTick) % farStride) !== 0) {
            b.kite.group.position.set(b.sim.kite.x, b.sim.kite.y, b.sim.kite.z);
            b.kite.group.rotation.order = 'YXZ';
            b.kite.group.rotation.set(b.sim.kite.pitch, b.sim.kite.yaw, b.sim.kite.roll, 'YXZ');
            continue;
          }
          stepDt = Math.min(0.06, b.accumVisualDt);
          b.accumVisualDt = 0;
        } else {
          b.accumVisualDt = 0;
        }
      } else {
        b.accumVisualDt = 0;
      }

      this.syncBotVisuals(
        b,
        elapsedTime,
        stepDt,
        needsLaunchReset,
        b.lastCruzoPin,
        b.lastRabiolaPin,
        boxColliders,
        cylinderColliders,
        colliderQuery,
        obsPos,
        skipVisualUploads && !needsLaunchReset,
      );
    }

    // 2. Evaluate Player Multi-Rabiola Snag / Multi-Aparo AND Player Multi-Line Cruzo interaction
    let cruzoResult: CruzoStepResult = {
      active: false,
      engagedBotId: null,
      playerPin: null,
      botPin: null,
      botCut: false,
      playerCut: false,
      botCutProgress: 0,
      playerCutProgress: 0,
      cutParamPlayer: null,
      cutParamBot: null,
      cutPoint: null,
    };
    let rabiolaSnagResult: RabiolaSnagResult = {
      active: false,
      mode: null,
      targetId: null,
      targetName: null,
      playerPin: null,
      rabiolaPin: null,
      aparoProgress: 0,
      sliceProgress: 0,
      remainingSec: 0,
      aparoCapturedCutId: null,
      slicedFreeCutId: null,
      snagBotCutId: null,
      justReleased: false,
      durabilityOverrideBotId: null,
      durabilityOverrideMult: 1.0,
    };
    let justCutId: string | null = null;
    let justCutBotName: string | null = null;
    let justCutKiteName: string | null = null;
    let justPicotadaBotName: string | null = null;
    let playerRabiolaPicotadaByBotName: string | null = null;
    let playerRabiolaPin: RabiolaSnagPin | null = null;
    let aparoCapturedCut: CutKiteEntityState | null = null;
    const aparoCapturedCuts: CutKiteEntityState[] = [];
    const slicedFreeCutIds: string[] = [];
    const cutVoadaSliceEvents: CutVoadaSliceEvent[] = [];
    let multiCruzoCount = 0;
    let multiAparoCount = 0;
    let sliceProgressPct = 0;
    const playerPins = this._playerPinsScratch;
    playerPins.length = 0;
    let snagSlotByCutId = this._emptySnagSlotByCutId;
    let rabPinByTargetId = this._emptyRabPinByTargetId;
    let cruzoBotPinsById = this._emptyEngagedBotPins;

    if (isPlaying && playerLine && playerKite.mode === 'flying') {
      const pStart = Math.min(2, playerLine.sim.nodeCount - 4);

      const rabiolaCandidates = this._rabiolaCandidatesScratch;
      rabiolaCandidates.length = 0;
      let cutPoolIdx = 0;
      for (let i = 0; i < this.cutKites.length; i++) {
        const c = this.cutKites[i];
        if (!c.state.collected && !c.state.hasLanded) {
          const hasRab = Boolean(
            c.rabiola &&
            c.rabiola.isInitialized() &&
            c.rabiola.group.visible &&
            c.state.rabiolaMeters >= 0.45,
          );
          const trailMeters = c.state.trailingLineMeters ?? c.trailingLine.sim.totalLengthMeters;
          const hasTrail = Boolean(
            c.trailingLine &&
            c.trailingLine.sim.initialized &&
            c.trailingLine.lineMesh.visible &&
            trailMeters >= 0.35,
          );
          const kTop = c.kite.anchors.bridleTop;
          const kBot = c.kite.anchors.bridleBottom;
          const kKnot = computeLocalBridleKnot(kTop, kBot, c.kite.scale, _tmpV3);
          const cabGeom: CabrestoGeometry = {
            top: { x: kTop.x, y: kTop.y, z: kTop.z },
            bottom: { x: kBot.x, y: kBot.y, z: kBot.z },
            knot: { x: kKnot.x, y: kKnot.y, z: kKnot.z },
          };
          let slot = this._rabiolaCutCandidatesPool[cutPoolIdx];
          if (!slot) {
            slot = {
              mode: 'cut_voada',
              targetId: c.state.cutId,
              targetName: c.state.kiteName,
              cutKite: c.state,
              rabiolaPositions: hasRab ? c.rabiola!.getSpinePositions() : EMPTY_FLOAT32,
              prevRabiolaPositions: hasRab ? c.rabiola!.getSpinePreStepPositions() : EMPTY_FLOAT32,
              rabiolaAnchorUs: hasRab ? c.rabiola!.getRibbonAnchorUs() : undefined,
              rabiolaCount: hasRab ? c.rabiola!.getSpineCount() : 0,
              trailingLinePositions: hasTrail ? c.trailingLine.sim.positions : EMPTY_FLOAT32,
              trailingLineCount: hasTrail ? c.trailingLine.sim.nodeCount : 0,
              cabrestoAnchors: cabGeom,
            };
            this._rabiolaCutCandidatesPool[cutPoolIdx] = slot;
          } else {
            slot.targetId = c.state.cutId;
            slot.targetName = c.state.kiteName;
            slot.cutKite = c.state;
            slot.rabiolaPositions = hasRab ? c.rabiola!.getSpinePositions() : EMPTY_FLOAT32;
            slot.prevRabiolaPositions = hasRab ? c.rabiola!.getSpinePreStepPositions() : EMPTY_FLOAT32;
            slot.rabiolaAnchorUs = hasRab ? c.rabiola!.getRibbonAnchorUs() : undefined;
            slot.rabiolaCount = hasRab ? c.rabiola!.getSpineCount() : 0;
            slot.trailingLinePositions = hasTrail ? c.trailingLine.sim.positions : EMPTY_FLOAT32;
            slot.trailingLineCount = hasTrail ? c.trailingLine.sim.nodeCount : 0;
            slot.cabrestoAnchors = cabGeom;
          }
          cutPoolIdx += 1;
          rabiolaCandidates.push(slot);
        }
      }
      let botPoolIdx = 0;
      const pushFlyingBotRabiolaCandidate = (
        id: string,
        name: string,
        lineId: string,
        kite: KitePhysicsState,
        rabiola: KiteRabiola | null,
        rabiolaMeters: number,
        modelId: KiteModelId,
        kiteVisual?: { anchors: { bridleTop: THREE.Vector3; bridleBottom: THREE.Vector3 }; scale: number } | null,
        kiteScale = 1,
      ) => {
        if (kite.mode !== 'flying') return;
        const hasRab = Boolean(
          rabiola &&
          rabiola.isInitialized() &&
          rabiolaMeters >= 0.45 &&
          kiteHasRabiola(modelId),
        );
        let cabGeom: CabrestoGeometry | null = null;
        if (kiteVisual) {
          const bTop = kiteVisual.anchors.bridleTop;
          const bBot = kiteVisual.anchors.bridleBottom;
          const bKnot = computeLocalBridleKnot(bTop, bBot, kiteVisual.scale, _tmpV3);
          cabGeom = {
            top: { x: bTop.x, y: bTop.y, z: bTop.z },
            bottom: { x: bBot.x, y: bBot.y, z: bBot.z },
            knot: { x: bKnot.x, y: bKnot.y, z: bKnot.z },
          };
        }
        let slot = this._rabiolaBotCandidatesPool[botPoolIdx];
        if (!slot) {
          slot = {
            mode: 'bot_flying',
            targetId: id,
            targetName: name,
            botLineId: lineId,
            botKite: kite,
            rabiolaPositions: hasRab ? rabiola!.getSpinePositions() : EMPTY_FLOAT32,
            prevRabiolaPositions: hasRab ? rabiola!.getSpinePreStepPositions() : EMPTY_FLOAT32,
            rabiolaAnchorUs: hasRab ? rabiola!.getRibbonAnchorUs() : undefined,
            rabiolaCount: hasRab ? rabiola!.getSpineCount() : 0,
            modelId,
            kiteScale: kiteVisual?.scale ?? kiteScale,
            cabrestoAnchors: cabGeom,
          };
          this._rabiolaBotCandidatesPool[botPoolIdx] = slot;
        } else {
          slot.targetId = id;
          slot.targetName = name;
          slot.botLineId = lineId;
          slot.botKite = kite;
          slot.rabiolaPositions = hasRab ? rabiola!.getSpinePositions() : EMPTY_FLOAT32;
          slot.prevRabiolaPositions = hasRab ? rabiola!.getSpinePreStepPositions() : EMPTY_FLOAT32;
          slot.rabiolaAnchorUs = hasRab ? rabiola!.getRibbonAnchorUs() : undefined;
          slot.rabiolaCount = hasRab ? rabiola!.getSpineCount() : 0;
          slot.modelId = modelId;
          slot.kiteScale = kiteVisual?.scale ?? kiteScale;
          slot.cabrestoAnchors = cabGeom;
        }
        botPoolIdx += 1;
        rabiolaCandidates.push(slot);
      };
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        pushFlyingBotRabiolaCandidate(
          b.sim.id,
          b.sim.name,
          b.sim.lineId,
          b.sim.kite,
          b.rabiola,
          b.sim.rabiolaMeters,
          b.sim.modelId,
          b.kite,
          b.sim.kiteScale,
        );
      }
      for (let i = 0; i < extList.length; i++) {
        const ef = extList[i];
        pushFlyingBotRabiolaCandidate(
          ef.botId,
          ef.name,
          ef.sim.lineId,
          ef.sim.kite,
          ef.rabiola,
          ef.sim.rabiolaMeters,
          ef.sim.modelId,
          null,
          ef.sim.kiteScale,
        );
      }

      this._cruzoExclusionsScratch.clear();
      for (let s = 0; s < this.multiCruzo.slots.length; s++) {
        const cs = this.multiCruzo.slots[s];
        if (cs.active && cs.botId) {
          this._cruzoExclusionsScratch.set(cs.botId, {
            sLine: cs.sPlayer,
            contactPoint: cs.contactPoint,
            dist: cs.lastMatchDist ?? 0.5,
          });
        }
      }

      const refWind = this.bots[0]?.sim.kite ?? playerKite;
      const hasPlayerRab = Boolean(playerRabiola && playerRabiola.isInitialized());
      const multiSnagRes = stepMultiRabiolaSnagSystem(
        this.multiRabiolaSnag,
        playerKite,
        playerLine.sim.positions,
        pStart,
        playerLine.sim.nodeCount,
        playerLineId,
        rabiolaCandidates,
        dt,
        {
          playerPos,
          playerReelingIn,
          wind: { x: refWind.windX, y: refWind.windY, z: refWind.windZ },
          cruzoExclusions: this._cruzoExclusionsScratch,
          playerPrevPositions: playerLine.sim.preStepPositions,
          ownerRabiolaPositions: hasPlayerRab ? playerRabiola!.getSpinePositions() : undefined,
          ownerPrevRabiolaPositions: hasPlayerRab ? playerRabiola!.getSpinePreStepPositions() : undefined,
          ownerRabiolaCount: hasPlayerRab ? playerRabiola!.getSpineCount() : 0,
          groundHeightFn: surfaceHeightAt,
        },
      );
      playerKite.extraHangingWeight = multiSnagRes.extraHangingWeight;
      rabiolaSnagResult = multiSnagRes.primary;
      snagSlotByCutId = multiSnagRes.slotAttachByCutId;
      rabPinByTargetId = multiSnagRes.rabiolaPinsByTargetId;
      multiAparoCount = multiSnagRes.hookedCutIds.size;
      sliceProgressPct = Math.round(multiSnagRes.maxSliceProgress * 100);
      for (let i = 0; i < multiSnagRes.playerPins.length; i++) {
        playerPins.push(multiSnagRes.playerPins[i]);
      }
      for (let i = 0; i < multiSnagRes.slicedFreeCutIds.length; i++) {
        slicedFreeCutIds.push(multiSnagRes.slicedFreeCutIds[i]);
      }

      // Split hooked cut kite rabiola or trailing line at the exact cut point into independent falling pieces
      for (let i = 0; i < multiSnagRes.cutVoadaSliceEvents.length; i++) {
        const ev = multiSnagRes.cutVoadaSliceEvents[i];
        cutVoadaSliceEvents.push(ev);
        const cutEntry = this.cutKites.find((c) => c.state.cutId === ev.cutId);
        if (!cutEntry) continue;

        if (ev.attachMode === 'rabiola' && cutEntry.rabiola && cutEntry.rabiola.isInitialized()) {
          const splitRes = cutEntry.rabiola.splitAtParamIntoPieces(
            ev.cutParamU,
            ev.shearDir,
            this.detachedRabiolas.length,
          );
          if (splitRes) {
            cutEntry.state.rabiolaMeters = splitRes.keptMeters;
            if (splitRes.keptMeters <= 0.05 || !cutEntry.rabiola.isInitialized()) {
              this.scene.remove(cutEntry.rabiola.group);
              cutEntry.rabiola.dispose();
              cutEntry.rabiola = null;
            }
            this.spawnDetachedRabiolaPieces(
              splitRes.pieces,
              cutEntry.state.rabiolaPalette,
              'player',
              0.75,
            );
          }
        } else if (
          ev.attachMode === 'trailing_line' &&
          cutEntry.trailingLine &&
          cutEntry.trailingLine.sim.initialized
        ) {
          const splitRes = cutEntry.trailingLine.splitIntoPieces(
            ev.cutParamU,
            ev.shearDir,
            this.detachedLinePieces.length,
          );
          if (splitRes) {
            cutEntry.state.trailingLineMeters = splitRes.keptMeters;
            const pieceLineId = cutEntry.state.lineId ?? 'linha-zorvex';
            const pieceColorHex =
              cutEntry.state.lineColorHex ?? getLineTypeSpec(pieceLineId).colorHex;
            for (let p = 0; p < splitRes.pieces.length; p++) {
              const dl = cutEntry.trailingLine.createDetachedPiece(splitRes.pieces[p], {
                lineId: pieceLineId,
                colorHex: pieceColorHex,
              });
              this.scene.add(dl.lineMesh);
              this.detachedLinePieces.push(dl);
            }
          }
        }
      }

      for (let i = 0; i < multiSnagRes.aparoCapturedCutIds.length; i++) {
        const capId = multiSnagRes.aparoCapturedCutIds[i];
        const foundCut = this.cutKites.find((c) => c.state.cutId === capId);
        if (foundCut) {
          aparoCapturedCuts.push(foundCut.state);
          if (!aparoCapturedCut) aparoCapturedCut = foundCut.state;
        }
      }

      // Handle bot kites severed during direct kite_body aparo/hook
      for (let i = 0; i < multiSnagRes.snagBotCutEvents.length; i++) {
        const ev = multiSnagRes.snagBotCutEvents[i];
        const targetEntry = this.botById.get(ev.botId);
        const extTarget = targetEntry ? undefined : extList.find((e) => e.botId === ev.botId);
        let cutState: CutKiteEntityState | null = null;
        if (targetEntry && targetEntry.sim.kite.mode === 'flying') {
          justCutBotName = targetEntry.sim.name;
          justCutKiteName = targetEntry.sim.kiteName;
          cutState = this.spawnCutKiteFromBot(targetEntry, ev.cutParam);
        } else if (extTarget && extTarget.sim.kite.mode === 'flying') {
          justCutBotName = extTarget.name;
          justCutKiteName = extTarget.sim.kiteName;
          cutState = this.spawnCutKiteFromSim(
            extTarget.sim,
            extTarget.line,
            extTarget.rabiola,
            extTarget.lineStartNode,
            ev.cutParam,
            (trailM, stubM, normU) => extTarget.onCut(ev.cutParam, trailM, stubM, normU),
          );
        }
        if (cutState) {
          justCutId = cutState.cutId;
          const transferredSlot = transferMultiSnagToCutKite(
            this.multiRabiolaSnag,
            cutState,
            playerPos,
            { preferredSlotIndex: ev.slotIndex },
          );
          if (transferredSlot) {
            snagSlotByCutId.set(cutState.cutId, transferredSlot);
            multiAparoCount = snagSlotByCutId.size;
            const lineSample = samplePolylineAtParam(
              playerLine.sim.positions,
              pStart,
              playerLine.sim.nodeCount,
              transferredSlot.sLine,
            );
            const preservedPlayerPin: LineCruzoPin = rabiolaSnagResult.playerPin ?? {
              paramU: transferredSlot.sLine,
              contactPoint: { ...lineSample.point },
              hookNormal: { ...transferredSlot.hookNormalLine },
              hookOffset: 0.08,
              strength: 0.58,
              softBend: true,
            };
            const preservedRabPin: RabiolaSnagPin = rabiolaSnagResult.rabiolaPin ?? {
              paramU: transferredSlot.sRabiola,
              contactPoint: { ...lineSample.point },
              hookNormal: { ...transferredSlot.hookNormalRabiola },
              hookOffset: 0.12,
              strength: 0.96,
              lineTangent: { ...lineSample.tangent },
              tangleTightness: 0.72,
            };
            rabPinByTargetId.set(cutState.cutId, preservedRabPin);
            rabiolaSnagResult = {
              active: true,
              mode: 'cut_voada',
              targetId: cutState.cutId,
              targetName: cutState.kiteName,
              playerPin: preservedPlayerPin,
              rabiolaPin: preservedRabPin,
              aparoProgress: transferredSlot.aparoProgress,
              sliceProgress: 0,
              remainingSec: 0,
              aparoCapturedCutId: null,
              slicedFreeCutId: null,
              snagBotCutId: null,
              justReleased: false,
              durabilityOverrideBotId: null,
              durabilityOverrideMult: 1.0,
            };
          }
        }
      }

      // Handle real rabiola picotadas on flying bots
      for (let i = 0; i < multiSnagRes.rabiolaPicotadaEvents.length; i++) {
        const picEv = multiSnagRes.rabiolaPicotadaEvents[i];
        const targetEntry = this.botById.get(picEv.targetId);
        const extTarget = targetEntry ? undefined : extList.find((e) => e.botId === picEv.targetId);
        const targetRab = targetEntry?.rabiola ?? extTarget?.rabiola ?? null;
        const targetSim = targetEntry?.sim ?? extTarget?.sim ?? null;
        if (targetSim && targetRab && targetRab.isInitialized()) {
          const splitRes = targetRab.splitAtParamIntoPieces(
            picEv.paramU,
            picEv.shearDir ?? null,
            this.detachedRabiolas.length,
          );
          if (splitRes) {
            targetSim.rabiolaMeters =
              splitRes.keptMeters <= 0.05 || !targetRab.isInitialized()
                ? 0
                : splitRes.keptMeters;
            targetSim.picotadaReactionTimer = 1.4;
            justPicotadaBotName = targetEntry?.sim.name ?? extTarget?.name ?? targetSim.name;
            this.spawnDetachedRabiolaPieces(
              splitRes.pieces,
              targetSim.rabiolaPalette,
              'player',
              0.85,
            );
          }
        }
      }

      const candidates = this._cruzoCandidatesScratch;
      candidates.length = 0;
      const pushCruzoCand = (
        id: string,
        sim: BotSimState,
        line: KitePhysicalLine,
        startNode: number,
      ) => {
        if (sim.kite.mode !== 'flying' || !line.sim.initialized) return;
        const idx = candidates.length;
        let slot = this._cruzoCandidatesPool[idx];
        if (!slot) {
          slot = {
            botId: id,
            botLineId: sim.lineId,
            botKite: sim.kite,
            linePositions: line.sim.positions,
            prevLinePositions: line.sim.preStepPositions,
            startNode,
            nodeCount: line.sim.nodeCount,
            modelId: sim.modelId,
            kiteScale: sim.kiteScale,
          };
          this._cruzoCandidatesPool[idx] = slot;
        } else {
          slot.botId = id;
          slot.botLineId = sim.lineId;
          slot.botKite = sim.kite;
          slot.linePositions = line.sim.positions;
          slot.prevLinePositions = line.sim.preStepPositions;
          slot.startNode = startNode;
          slot.nodeCount = line.sim.nodeCount;
          slot.modelId = sim.modelId;
          slot.kiteScale = sim.kiteScale;
        }
        candidates.push(slot);
      };
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        pushCruzoCand(b.sim.id, b.sim, b.line, b.lineStartNode);
      }
      for (let i = 0; i < extList.length; i++) {
        const ef = extList[i];
        pushCruzoCand(ef.botId, ef.sim, ef.line, ef.lineStartNode);
      }

      this._snagExclusionsScratch.clear();
      for (let s = 0; s < this.multiRabiolaSnag.slots.length; s++) {
        const ss = this.multiRabiolaSnag.slots[s];
        if (
          ss.active &&
          ss.mode === 'bot_flying' &&
          ss.targetId &&
          ss.attachMode === 'rabiola' &&
          (ss.contactPhase !== 'sliding' || (ss.lastMatchDist ?? 1) < 0.32)
        ) {
          this._snagExclusionsScratch.set(ss.targetId, {
            sLine: ss.sLine,
            contactPoint: ss.contactPoint,
            dist: ss.lastMatchDist ?? 0.5,
            attachMode: ss.attachMode,
          });
        }
      }

      const multiCruzoRes = stepMultiCruzoSystem(
        this.multiCruzo,
        playerKite,
        playerLine.sim.positions,
        pStart,
        playerLine.sim.nodeCount,
        playerLineId,
        candidates,
        dt,
        multiSnagRes.durabilityOverrideByBotId,
        this._snagExclusionsScratch,
        {
          playerPrevPositions: playerLine.sim.preStepPositions,
          playerModelId,
          playerKiteScale,
          resolvePlayerLineAtParam,
        },
      );

      // Reconcile same-frame tie if cruzo legitimately won strictly closer contact over a snag
      for (let i = 0; i < multiCruzoRes.engagedBotIds.length; i++) {
        const engagedBotId = multiCruzoRes.engagedBotIds[i];
        const cruzoSlot = this.multiCruzo.slots.find((cs) => cs.active && cs.botId === engagedBotId);
        const snagSlot = this.multiRabiolaSnag.slots.find(
          (ss) => ss.active && ss.mode === 'bot_flying' && ss.targetId === engagedBotId,
        );
        if (
          cruzoSlot &&
          snagSlot &&
          isSameLineContact(cruzoSlot.sPlayer, cruzoSlot.contactPoint, snagSlot.sLine, snagSlot.contactPoint)
        ) {
          resetRabiolaSnagState(snagSlot);
          multiSnagRes.hookedBotIds.delete(engagedBotId);
          rabPinByTargetId.delete(engagedBotId);
          for (let p = playerPins.length - 1; p >= 0; p--) {
            const pin = playerPins[p];
            if (isSameLineContact(pin.paramU, pin.contactPoint, snagSlot.sLine, snagSlot.contactPoint)) {
              playerPins.splice(p, 1);
            }
          }
          if (rabiolaSnagResult.targetId === engagedBotId) {
            rabiolaSnagResult = {
              ...rabiolaSnagResult,
              active: false,
              mode: null,
              targetId: null,
              targetName: null,
              playerPin: null,
              rabiolaPin: null,
              aparoProgress: 0,
            };
          }
        }
      }

      cruzoResult =
        multiCruzoRes.playerCut && !multiCruzoRes.primary.playerCut
          ? {
              ...multiCruzoRes.primary,
              playerCut: true,
              cutParamPlayer: multiCruzoRes.primary.botCut
                ? multiCruzoRes.primary.cutParamPlayer
                : (multiCruzoRes.playerCutParam ?? multiCruzoRes.primary.cutParamPlayer ?? 0.5),
            }
          : multiCruzoRes.primary;
      multiCruzoCount = multiCruzoRes.activeCount;
      cruzoBotPinsById = multiCruzoRes.botPinsById;
      for (let i = 0; i < multiCruzoRes.playerPins.length; i++) {
        playerPins.push(multiCruzoRes.playerPins[i]);
      }

      for (let i = 0; i < multiCruzoRes.botCutEvents.length; i++) {
        const cutEv = multiCruzoRes.botCutEvents[i];
        const targetEntry = this.botById.get(cutEv.botId);
        const extTarget = targetEntry ? undefined : extList.find((e) => e.botId === cutEv.botId);
        const cutTargetId = targetEntry?.sim.id ?? extTarget?.botId ?? null;
        let cutState: CutKiteEntityState | null = null;
        if (targetEntry && targetEntry.sim.kite.mode === 'flying') {
          justCutBotName = targetEntry.sim.name;
          justCutKiteName = targetEntry.sim.kiteName;
          cutState = this.spawnCutKiteFromBot(targetEntry, cutEv.cutParamBot);
        } else if (extTarget && extTarget.sim.kite.mode === 'flying') {
          justCutBotName = extTarget.name;
          justCutKiteName = extTarget.sim.kiteName;
          cutState = this.spawnCutKiteFromSim(
            extTarget.sim,
            extTarget.line,
            extTarget.rabiola,
            extTarget.lineStartNode,
            cutEv.cutParamBot,
            (trailM, stubM, normU) => extTarget.onCut(cutEv.cutParamBot, trailM, stubM, normU),
          );
        }
        if (cutState && cutTargetId) {
          justCutId = cutState.cutId;
          const hadBotSnag = multiSnagRes.hookedBotIds.has(cutTargetId);

          if (hadBotSnag) {
            const transferredSlot = transferMultiSnagToCutKite(
              this.multiRabiolaSnag,
              cutState,
              playerPos,
              { sourceBotId: cutTargetId },
            );
            if (transferredSlot) {
              snagSlotByCutId.set(cutState.cutId, transferredSlot);
              multiAparoCount = snagSlotByCutId.size;
              const lineSample = samplePolylineAtParam(
                playerLine.sim.positions,
                pStart,
                playerLine.sim.nodeCount,
                transferredSlot.sLine,
              );
              const preservedPlayerPin: LineCruzoPin = {
                paramU: transferredSlot.sLine,
                contactPoint: { ...lineSample.point },
                hookNormal: { ...transferredSlot.hookNormalLine },
                hookOffset: 0.08,
                strength: 0.55,
                softBend: true,
              };
              playerPins.push(preservedPlayerPin);
              const preservedRabPin: RabiolaSnagPin = {
                paramU: transferredSlot.sRabiola,
                contactPoint: { ...lineSample.point },
                hookNormal: { ...transferredSlot.hookNormalRabiola },
                hookOffset: 0.12,
                strength: 0.96,
                lineTangent: { ...lineSample.tangent },
                tangleTightness: 0.72,
              };
              rabPinByTargetId.set(cutState.cutId, preservedRabPin);
              rabiolaSnagResult = {
                active: true,
                mode: 'cut_voada',
                targetId: cutState.cutId,
                targetName: cutState.kiteName,
                playerPin: preservedPlayerPin,
                rabiolaPin: preservedRabPin,
                aparoProgress: transferredSlot.aparoProgress,
                sliceProgress: 0,
                remainingSec: 0,
                aparoCapturedCutId: null,
                slicedFreeCutId: null,
                snagBotCutId: null,
                justReleased: false,
                durabilityOverrideBotId: null,
                durabilityOverrideMult: 1.0,
              };
            }
          }
        }
      }

      // Check Bot main-line or Bot-rabiola picotada against Player's rabiola (and Player-rabiola vs Bot-rabiola)
      if (playerRabiola && playerRabiola.isInitialized() && dt > 0) {
        const pRabPos = playerRabiola.getSpinePositions();
        const pRabPrev = playerRabiola.getSpinePreStepPositions();
        const pRabAnchors = playerRabiola.getRibbonAnchorUs();
        const pRabCount = playerRabiola.getSpineCount();
        const maxRabCheckDist = Math.max(42, (playerKite.rabiolaMeters ?? 0) + 16);
        const totalBotCount = this.bots.length + extList.length;
        for (let i = 0; i < totalBotCount; i++) {
          const isExt = i >= this.bots.length;
          const bId = isExt ? extList[i - this.bots.length].botId : this.bots[i].sim.id;
          const bName = isExt ? extList[i - this.bots.length].name : this.bots[i].sim.name;
          const bSim = isExt ? extList[i - this.bots.length].sim : this.bots[i].sim;
          const bLine = isExt ? extList[i - this.bots.length].line : this.bots[i].line;
          const bRab = isExt ? extList[i - this.bots.length].rabiola : this.bots[i].rabiola;
          const bStartNode = isExt ? extList[i - this.bots.length].lineStartNode : this.bots[i].lineStartNode;
          if (bSim.kite.mode !== 'flying' || !bLine.sim.initialized) continue;
          const kd = Math.hypot(bSim.kite.x - playerKite.x, bSim.kite.z - playerKite.z);
          if (kd > Math.max(maxRabCheckDist, bSim.rabiolaMeters + 16)) continue;

          // A. Bot main line vs player rabiola
          const keyLine = `botline:${bId}->player`;
          let pairLine = this.playerRabiolaPairs.get(keyLine);
          if (!pairLine) {
            pairLine = createRabiolaPicotadaPairState();
            this.playerRabiolaPairs.set(keyLine, pairLine);
          }
          const resLine = stepRabiolaPicotadaPair(
            pairLine,
            bLine.sim.positions,
            bStartNode,
            bLine.sim.nodeCount,
            bSim.lineId,
            bSim.kite,
            pRabPos,
            pRabCount,
            playerKite,
            dt,
            {
              cutterPrevPositions: bLine.sim.preStepPositions,
              targetRabPrevPositions: pRabPrev,
              rabiolaAnchorUs: pRabAnchors,
            },
          );
          if (resLine.rabiolaPin && !playerRabiolaPin) {
            playerRabiolaPin = resLine.rabiolaPin;
          }
          if (resLine.cutterPins && resLine.cutterPins.length > 0 && !cruzoBotPinsById.has(bId)) {
            cruzoBotPinsById.set(
              bId,
              resLine.cutterPins.length > 1 ? resLine.cutterPins : resLine.cutterPins[0],
            );
          }
          if (resLine.picotada) {
            const splitRes = playerRabiola.splitAtParamIntoPieces(
              resLine.paramU,
              resLine.shearDir ?? null,
              this.detachedRabiolas.length,
            );
            if (splitRes) {
              playerKite.rabiolaMeters =
                splitRes.keptMeters <= 0.05 || !playerRabiola.isInitialized()
                  ? 0
                  : splitRes.keptMeters;
              playerRabiolaPicotadaByBotName = bName;
              this.spawnDetachedRabiolaPieces(
                splitRes.pieces,
                playerRabiola.tail.config.colorPalette,
                bId,
                0.85,
              );
              break;
            }
          }

          // B. Player rabiola vs Bot rabiola entanglement & mutual picotada
          if (
            bRab &&
            bRab.isInitialized() &&
            bSim.rabiolaMeters >= 0.45 &&
            kiteHasRabiola(bSim.modelId)
          ) {
            const keyRab = `playerrab->botrab:${bId}`;
            let pairRab = this.playerRabiolaPairs.get(keyRab);
            if (!pairRab) {
              pairRab = createRabiolaPicotadaPairState();
              this.playerRabiolaPairs.set(keyRab, pairRab);
            }
            const resRab = stepRabiolaPicotadaPair(
              pairRab,
              pRabPos,
              0,
              pRabCount,
              playerLineId,
              playerKite,
              bRab.getSpinePositions(),
              bRab.getSpineCount(),
              bSim.kite,
              dt,
              {
                cutterPrevPositions: pRabPrev,
                targetRabPrevPositions: bRab.getSpinePreStepPositions(),
                rabiolaAnchorUs: bRab.getRibbonAnchorUs(),
              },
            );
            if (resRab.picotada) {
              const splitRes = bRab.splitAtParamIntoPieces(
                resRab.paramU,
                resRab.shearDir ?? null,
                this.detachedRabiolas.length,
              );
              if (splitRes) {
                bSim.rabiolaMeters =
                  splitRes.keptMeters <= 0.05 || !bRab.isInitialized()
                    ? 0
                    : splitRes.keptMeters;
                bSim.picotadaReactionTimer = 1.4;
                justPicotadaBotName = bName;
                this.spawnDetachedRabiolaPieces(
                  splitRes.pieces,
                  bSim.rabiolaPalette,
                  'player',
                  0.85,
                );
              }
            }
          }
        }
      }
    } else if (!isPlaying || playerKite.mode !== 'flying') {
      resetMultiCruzoState(this.multiCruzo);
      resetMultiRabiolaSnagState(this.multiRabiolaSnag);
      this.playerRabiolaPairs.clear();
      this.releaseAllPlayerHookedCutKites();
    }

    // 2c. Bot-vs-Bot Real Line Cruzo & Rabiola Picotada across Bairro & Favela
    const botPinsById = this._botPinsByIdScratch;
    const botPicotadaPinsById = this._botPicotadaPinsByIdScratch;
    botPinsById.clear();
    botPicotadaPinsById.clear();
    for (const [bId, bPin] of cruzoBotPinsById) {
      botPinsById.set(bId, bPin);
    }

    const allCombatFlyers = this._allCombatFlyersScratch;
    allCombatFlyers.length = 0;

    if (dt > 0) {
      let acfIdx = 0;
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.sim.kite.mode !== 'flying' || !b.line.sim.initialized) continue;
        let slot = this._allCombatFlyersPool[acfIdx];
        if (!slot) {
          slot = {
            id: b.sim.id,
            entry: b,
            ext: null,
            sim: b.sim,
            line: b.line,
            rabiola: b.rabiola,
            lineStartNode: b.lineStartNode,
            minX: b.lineMinX,
            maxX: b.lineMaxX,
            minY: b.lineMinY,
            maxY: b.lineMaxY,
            minZ: b.lineMinZ,
            maxZ: b.lineMaxZ,
          };
          this._allCombatFlyersPool[acfIdx] = slot;
        } else {
          slot.id = b.sim.id;
          slot.entry = b;
          slot.ext = null;
          slot.sim = b.sim;
          slot.line = b.line;
          slot.rabiola = b.rabiola;
          slot.lineStartNode = b.lineStartNode;
          slot.minX = b.lineMinX;
          slot.maxX = b.lineMaxX;
          slot.minY = b.lineMinY;
          slot.maxY = b.lineMaxY;
          slot.minZ = b.lineMinZ;
          slot.maxZ = b.lineMaxZ;
        }
        acfIdx += 1;
        allCombatFlyers.push(slot);
      }
      for (let i = 0; i < extList.length; i++) {
        const ef = extList[i];
        if (ef.sim.kite.mode !== 'flying' || !ef.line.sim.initialized) continue;
        const pos = ef.line.sim.positions;
        const count = ef.line.sim.nodeCount;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (let n = ef.lineStartNode; n < count; n++) {
          const idx = n * 3;
          const x = pos[idx];
          const y = pos[idx + 1];
          const z = pos[idx + 2];
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
        let slot = this._allCombatFlyersPool[acfIdx];
        if (!slot) {
          slot = {
            id: ef.botId,
            entry: null,
            ext: ef,
            sim: ef.sim,
            line: ef.line,
            rabiola: ef.rabiola,
            lineStartNode: ef.lineStartNode,
            minX,
            maxX,
            minY,
            maxY,
            minZ,
            maxZ,
          };
          this._allCombatFlyersPool[acfIdx] = slot;
        } else {
          slot.id = ef.botId;
          slot.entry = null;
          slot.ext = ef;
          slot.sim = ef.sim;
          slot.line = ef.line;
          slot.rabiola = ef.rabiola;
          slot.lineStartNode = ef.lineStartNode;
          slot.minX = minX;
          slot.maxX = maxX;
          slot.minY = minY;
          slot.maxY = maxY;
          slot.minZ = minZ;
          slot.maxZ = maxZ;
        }
        acfIdx += 1;
        allCombatFlyers.push(slot);
      }

      const aabbPad = CRUZO_CONSTANTS.breakDistanceM + 0.35;
      const partA = this._cruzoBotAScratch;
      const partB = this._cruzoBotBScratch;

      for (let i = 0; i < allCombatFlyers.length; i++) {
        const fA = allCombatFlyers[i];
        if (fA.sim.kite.mode !== 'flying' || !fA.line.sim.initialized) continue;

        for (let j = i + 1; j < allCombatFlyers.length; j++) {
          const fB = allCombatFlyers[j];
          if (fB.sim.kite.mode !== 'flying' || !fB.line.sim.initialized) continue;

          // Exact 3D line AABB rejection (cannot cross within breakDistance if boxes do not overlap)
          const disjoint =
            fA.maxX + aabbPad < fB.minX ||
            fB.maxX + aabbPad < fA.minX ||
            fA.maxZ + aabbPad < fB.minZ ||
            fB.maxZ + aabbPad < fA.minZ ||
            fA.maxY + aabbPad < fB.minY ||
            fB.maxY + aabbPad < fA.minY;

          const kdx = fA.sim.kite.x - fB.sim.kite.x;
          const kdz = fA.sim.kite.z - fB.sim.kite.z;
          const kiteDistSq = kdx * kdx + kdz * kdz;

          if (!disjoint) {
            const key = makeBotPairKey(fA.id, fB.id);
            if ((this.botPairCooldowns.get(key) ?? 0) <= 0) {
              let pair = this.botCruzoPairs.get(key);
              if (!pair) {
                pair = createBotVsBotPairState(fA.id, fB.id);
                this.botCruzoPairs.set(key, pair);
              }

              partA.botId = fA.id;
              partA.lineId = fA.sim.lineId;
              partA.kite = fA.sim.kite;
              partA.linePositions = fA.line.sim.positions;
              partA.prevLinePositions = fA.line.sim.preStepPositions;
              partA.startNode = fA.lineStartNode;
              partA.nodeCount = fA.line.sim.nodeCount;
              partA.modelId = fA.sim.modelId;
              partA.kiteScale = fA.sim.kiteScale;

              partB.botId = fB.id;
              partB.lineId = fB.sim.lineId;
              partB.kite = fB.sim.kite;
              partB.linePositions = fB.line.sim.positions;
              partB.prevLinePositions = fB.line.sim.preStepPositions;
              partB.startNode = fB.lineStartNode;
              partB.nodeCount = fB.line.sim.nodeCount;
              partB.modelId = fB.sim.modelId;
              partB.kiteScale = fB.sim.kiteScale;

              const res = stepBotVsBotCruzoPair(pair, partA, partB, dt);

              if (res.loserBotId) {
                const loserF = res.loserBotId === fA.id ? fA : fB;
                for (let s = 0; s < this.multiCruzo.slots.length; s++) {
                  if (
                    this.multiCruzo.slots[s].active &&
                    this.multiCruzo.slots[s].botId === loserF.id
                  ) {
                    resetCruzoState(this.multiCruzo.slots[s]);
                  }
                }
                if (loserF.sim.kite.mode === 'flying') {
                  if (loserF.entry) {
                    this.spawnCutKiteFromBot(loserF.entry, res.cutParamLoser);
                  } else if (loserF.ext) {
                    const extLoser = loserF.ext;
                    this.spawnCutKiteFromSim(
                      extLoser.sim,
                      extLoser.line,
                      extLoser.rabiola,
                      extLoser.lineStartNode,
                      res.cutParamLoser,
                      (trailM, stubM, normU) => extLoser.onCut(res.cutParamLoser, trailM, stubM, normU),
                    );
                  }
                }
                this.botCruzoPairs.delete(key);
                this.botPairCooldowns.set(key, 3.0);
              } else if (res.active) {
                const pAVal = res.pinsA && res.pinsA.length > 1 ? res.pinsA : res.pinA;
                const pBVal = res.pinsB && res.pinsB.length > 1 ? res.pinsB : res.pinB;
                if (pAVal && !botPinsById.has(fA.id)) {
                  botPinsById.set(fA.id, pAVal);
                }
                if (pBVal && !botPinsById.has(fB.id)) {
                  botPinsById.set(fB.id, pBVal);
                }
              } else {
                this.botCruzoPairs.delete(key);
              }
            }
          } else if (this.botCruzoPairs.size > 0) {
            const key = makeBotPairKey(fA.id, fB.id);
            this.botCruzoPairs.delete(key);
          }

          // Bot-vs-Bot Rabiola Picotada when lines/rabiolas are within overlapping range
          const rabRange = Math.max(32, fA.sim.rabiolaMeters + 14, fB.sim.rabiolaMeters + 14);
          if (!disjoint || kiteDistSq < rabRange * rabRange) {
            this.stepBotRabiolaPicotada(fA, fB, botPicotadaPinsById, botPinsById, dt);
            this.stepBotRabiolaPicotada(fB, fA, botPicotadaPinsById, botPinsById, dt);
          }
        }
      }
    }

    // 3. Step & sync severed falling/voada kites + Bot-vs-Bot Aparo + cabresto + trailing cut line + rabiolas
    const botAparoCandidates = this._botAparoCandidatesScratch;
    botAparoCandidates.length = 0;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (b.sim.kite.mode === 'flying' && b.line.sim.initialized) {
        const idx = botAparoCandidates.length;
        let slot = this._botAparoCandidatesPool[idx];
        if (!slot) {
          slot = {
            botId: b.sim.id,
            botPos: b.sim.player,
            botKite: b.sim.kite,
            linePositions: b.line.sim.positions,
            startNode: b.lineStartNode,
            nodeCount: b.line.sim.nodeCount,
          };
          this._botAparoCandidatesPool[idx] = slot;
        } else {
          slot.botId = b.sim.id;
          slot.botPos = b.sim.player;
          slot.botKite = b.sim.kite;
          slot.linePositions = b.line.sim.positions;
          slot.startNode = b.lineStartNode;
          slot.nodeCount = b.line.sim.nodeCount;
        }
        botAparoCandidates.push(slot);
      }
    }
    for (let i = 0; i < extList.length; i++) {
      const ef = extList[i];
      if (ef.sim.kite.mode === 'flying' && ef.line.sim.initialized) {
        const idx = botAparoCandidates.length;
        let slot = this._botAparoCandidatesPool[idx];
        if (!slot) {
          slot = {
            botId: ef.botId,
            botPos: ef.sim.player,
            botKite: ef.sim.kite,
            linePositions: ef.line.sim.positions,
            startNode: ef.lineStartNode,
            nodeCount: ef.line.sim.nodeCount,
          };
          this._botAparoCandidatesPool[idx] = slot;
        } else {
          slot.botId = ef.botId;
          slot.botPos = ef.sim.player;
          slot.botKite = ef.sim.kite;
          slot.linePositions = ef.line.sim.positions;
          slot.startNode = ef.lineStartNode;
          slot.nodeCount = ef.line.sim.nodeCount;
        }
        botAparoCandidates.push(slot);
      }
    }

    const botRabiolaAparoPins = this._botRabiolaAparoPinsScratch;
    botRabiolaAparoPins.clear();
    for (let bi = 0; bi < this.bots.length; bi++) {
      this.bots[bi].sim.kite.extraHangingWeight = 0;
    }

    for (let i = this.cutKites.length - 1; i >= 0; i--) {
      const c = this.cutKites[i];
      if (c.state.collected) {
        this.botAparoLinks.delete(c.state.cutId);
        this.removeCutKiteVisual(i);
        continue;
      }

      const hookedSlot = snagSlotByCutId.get(c.state.cutId) ?? null;
      const isHookedCutKite = Boolean(hookedSlot);
      const wasHookedToPlayer = Boolean(c.state.hookedToPlayer);
      c.state.hookedToPlayer = isHookedCutKite;
      if (!isHookedCutKite && wasHookedToPlayer && !c.state.hookedToBotId) {
        c.state.isAparada = false;
        c.state.isAvoada = !c.state.hasLanded && !c.state.collected;
        c.state.hookPivotPoint = null;
        c.state.hookLineTangent = null;
        c.state.hookSlideSpeed = 0;
        c.state.hookSpinOmega = 0;
        c.state.parentAnchor = null;
        c.state.emboloteiraFactor = 0;
        c.state.emboloteiraAnchorWorld = null;
      }

      const cutObsIndex = this.getEffectiveObstacleIndex();
      const hasRabForSnag = Boolean(
        c.rabiola &&
        c.rabiola.isInitialized() &&
        c.rabiola.group.visible &&
        c.state.rabiolaMeters >= 0.45,
      );
      const trailMetersForSnag = c.state.trailingLineMeters ?? c.trailingLine.sim.totalLengthMeters;
      const hasTrailForSnag = Boolean(
        c.trailingLine &&
        c.trailingLine.sim.initialized &&
        c.trailingLine.lineMesh.visible &&
        trailMetersForSnag >= 0.35,
      );

      const cutWind = evaluateWindFieldAt(c.state.x, c.state.z, elapsedTime);
      stepCutKiteGlideFall(
        c.state,
        { x: cutWind.windX, y: cutWind.windY, z: cutWind.windZ },
        dt,
        surfaceHeightAt,
        this.worldTrees,
        {
          obstacleIndex: cutObsIndex,
          rabiolaPositions: hasRabForSnag ? c.rabiola!.getSpinePositions() : null,
          rabiolaNodeCount: hasRabForSnag ? c.rabiola!.getSpineCount() : 0,
          trailingPositions: hasTrailForSnag ? c.trailingLine.sim.positions : null,
          trailingNodeCount: hasTrailForSnag ? c.trailingLine.sim.nodeCount : 0,
        },
      );

      let botAparoRabPin: RabiolaSnagPin | null = null;
      if (isHookedCutKite && hookedSlot) {
        c.state.hookedToBotId = null;
        this.botAparoLinks.delete(c.state.cutId);
        c.state.hasLanded = false;
        const minAirY = surfaceHeightAt(c.state.x, c.state.z) + 0.55;
        const useOwnerRab =
          hookedSlot.ownerAttachPoint === 'rabiola' &&
          Boolean(playerRabiola && playerRabiola.isInitialized() && playerRabiola.getSpineCount() >= 4);
        const ownerPosArr = useOwnerRab
          ? playerRabiola!.getSpinePositions()
          : playerLine
            ? playerLine.sim.positions
            : null;
        const ownerStart = useOwnerRab ? 0 : playerLine ? Math.min(2, playerLine.sim.nodeCount - 4) : 0;
        const ownerCount = useOwnerRab
          ? playerRabiola!.getSpineCount()
          : playerLine
            ? playerLine.sim.nodeCount
            : 0;
        const knot =
          ownerPosArr && ownerCount >= 2
            ? samplePolylineAtParam(ownerPosArr, ownerStart, ownerCount, hookedSlot.sLine).point
            : hookedSlot.contactPoint;

        if (hookedSlot.attachMode === 'rabiola' && ownerPosArr && ownerCount >= 2) {
          enforceHookedRabiolaConstraints(
            c.state,
            knot,
            ownerPosArr,
            ownerStart,
            ownerCount,
            surfaceHeightAt,
            dt,
          );
        } else {
          const attachWorld = getHookedKiteAttachWorld(
            c.state,
            c.state.yaw,
            c.state.pitch,
            c.state.roll,
            hookedSlot.attachMode,
            hookedSlot.localAttachOffset,
          );
          const dx = attachWorld.x - knot.x;
          const dy = attachWorld.y - knot.y;
          const dz = attachWorld.z - knot.z;
          const dist = Math.hypot(dx, dy, dz);
          const maxTether =
            hookedSlot.attachMode === 'trailing_line'
              ? Math.max(0.45, (c.state.trailingLineMeters ?? 6.0) * Math.max(0.03, hookedSlot.sRabiola))
              : playerReelingIn || playerKite.isPulling
                ? 0.58
                : 1.05;
          const minBelowAnchor = hookedSlot.attachMode === 'rabiola' ? 0.42 : 0.24;
          const maxHookedY = Math.max(minAirY, knot.y - minBelowAnchor);
          if (dist > maxTether && dist > 1e-4) {
            const targetDist = dist + (maxTether - dist) * (1 - Math.exp(-6.2 * dt));
            const ratio = targetDist / dist;
            const desiredAttachX = knot.x + dx * ratio;
            const desiredAttachY = knot.y + dy * ratio;
            const desiredAttachZ = knot.z + dz * ratio;
            c.state.x += desiredAttachX - attachWorld.x;
            c.state.y = Math.max(minAirY, Math.min(maxHookedY, c.state.y + (desiredAttachY - attachWorld.y)));
            c.state.z += desiredAttachZ - attachWorld.z;
            const radialVel = (c.state.vx * dx + c.state.vy * dy + c.state.vz * dz) / dist;
            if (radialVel > 0) {
              c.state.vx -= (dx / dist) * radialVel * 0.72;
              c.state.vy -= (dy / dist) * radialVel * 0.72;
              c.state.vz -= (dz / dist) * radialVel * 0.72;
            }
          } else if (c.state.y > maxHookedY) {
            c.state.y = maxHookedY;
            if (c.state.vy > 0) c.state.vy = 0;
          }
        }
      } else if (
        !c.state.hasLanded &&
        !isCutKiteSnagged(c.state) &&
        (!c.state.fromPlayer || c.state.cutElapsed > 0.75) &&
        botAparoCandidates.length > 0 &&
        dt > 0
      ) {
        // Bot Aparo: nearby flying bots can catch drifting cut kites via rabiola/frame!
        const hasRab = Boolean(
          c.rabiola &&
          c.rabiola.isInitialized() &&
          c.rabiola.group.visible &&
          c.state.rabiolaMeters >= 0.45,
        );
        const rabPos = hasRab ? c.rabiola!.getSpinePositions() : EMPTY_FLOAT32;
        const rabCount = hasRab ? c.rabiola!.getSpineCount() : 0;
        const trailMeters = c.state.trailingLineMeters ?? c.trailingLine.sim.totalLengthMeters;
        const hasTrail = Boolean(
          c.trailingLine &&
          c.trailingLine.sim.initialized &&
          c.trailingLine.lineMesh.visible &&
          trailMeters >= 0.35,
        );
        const trailPos = hasTrail ? c.trailingLine.sim.positions : EMPTY_FLOAT32;
        const trailCount = hasTrail ? c.trailingLine.sim.nodeCount : 0;
        const prevLink = this.botAparoLinks.get(c.state.cutId) ?? null;
        const cTop = c.kite.anchors.bridleTop;
        const cBot = c.kite.anchors.bridleBottom;
        const cKnot = computeLocalBridleKnot(cTop, cBot, c.kite.scale, _tmpV3);
        const cutCabAnchors: CabrestoGeometry = {
          top: { x: cTop.x, y: cTop.y, z: cTop.z },
          bottom: { x: cBot.x, y: cBot.y, z: cBot.z },
          knot: { x: cKnot.x, y: cKnot.y, z: cKnot.z },
        };
        const aparoStep = stepBotVsCutKiteAparo(
          prevLink,
          c.state,
          rabPos,
          rabCount,
          botAparoCandidates,
          dt,
          surfaceHeightAt,
          trailPos,
          trailCount,
          cutCabAnchors,
          { x: cutWind.windX, y: cutWind.windY, z: cutWind.windZ },
        );
        if (aparoStep.link) {
          this.botAparoLinks.set(c.state.cutId, aparoStep.link);
          const holderBot = this.bots.find((b) => b.sim.id === aparoStep.link!.botId);
          if (holderBot) {
            holderBot.sim.kite.extraHangingWeight = Math.min(
              1.5,
              (holderBot.sim.kite.extraHangingWeight ?? 0) + (aparoStep.result.weightLoad ?? 0),
            );
          }
          if (aparoStep.result.botPin && !botPinsById.has(aparoStep.link.botId)) {
            const existingPin = botRabiolaAparoPins.get(aparoStep.link.botId);
            if (!existingPin) {
              botRabiolaAparoPins.set(aparoStep.link.botId, aparoStep.result.botPin);
            } else if (Array.isArray(existingPin)) {
              existingPin.push(aparoStep.result.botPin);
            } else {
              botRabiolaAparoPins.set(aparoStep.link.botId, [existingPin, aparoStep.result.botPin]);
            }
          }
          botAparoRabPin = aparoStep.result.rabiolaPin;
        } else {
          this.botAparoLinks.delete(c.state.cutId);
        }
        if (aparoStep.result.capturedByBotId) {
          this.removeCutKiteVisual(i);
          continue;
        }
      }

      const cutIsSnagged = isCutKiteSnagged(c.state);
      const shoveX = cutIsSnagged && c.state.snagShoveOffset ? c.state.snagShoveOffset.x : 0;
      const shoveY = cutIsSnagged && c.state.snagShoveOffset ? c.state.snagShoveOffset.y : 0;
      const shoveZ = cutIsSnagged && c.state.snagShoveOffset ? c.state.snagShoveOffset.z : 0;
      c.kite.group.position.set(c.state.x + shoveX, c.state.y + shoveY, c.state.z + shoveZ);
      c.kite.group.rotation.order = 'YXZ';
      c.kite.group.rotation.set(c.state.pitch, c.state.yaw, c.state.roll, 'YXZ');
      c.kite.setWingFlex(0);
      c.kite.group.updateMatrix();
      c.kite.group.matrixWorld.copy(c.kite.group.matrix);

      _tmpV1.copy(c.kite.anchors.bridleTop).applyMatrix4(c.kite.group.matrixWorld);
      _tmpV2.copy(c.kite.anchors.bridleBottom).applyMatrix4(c.kite.group.matrixWorld);
      computeLocalBridleKnot(
        c.kite.anchors.bridleTop,
        c.kite.anchors.bridleBottom,
        c.kite.scale,
        _tmpV3,
      ).applyMatrix4(c.kite.group.matrixWorld);

      if (!skipVisualUploads) {
        c.cabrestoPos[0] = _tmpV1.x;
        c.cabrestoPos[1] = _tmpV1.y;
        c.cabrestoPos[2] = _tmpV1.z;
        c.cabrestoPos[3] = _tmpV3.x;
        c.cabrestoPos[4] = _tmpV3.y;
        c.cabrestoPos[5] = _tmpV3.z;
        c.cabrestoPos[6] = _tmpV2.x;
        c.cabrestoPos[7] = _tmpV2.y;
        c.cabrestoPos[8] = _tmpV2.z;
        (c.cabrestoGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }

      const branchPin =
        c.state.snagLineCaughtOnBranch && c.state.snagBranchPoint
          ? c.state.snagBranchPoint
          : null;

      let activeMarimbaHook =
        this.marimbaHookState &&
        this.marimbaHookState.cutId === c.state.cutId &&
        this.marimbaHookState.activePull
          ? this.marimbaHookState
          : null;
      if (!activeMarimbaHook && this.extraMarimbaHookStates.length > 0) {
        for (let h = 0; h < this.extraMarimbaHookStates.length; h++) {
          const eh = this.extraMarimbaHookStates[h];
          if (eh.cutId === c.state.cutId && eh.activePull) {
            activeMarimbaHook = eh;
            break;
          }
        }
      }

      const hookedLinePin: MarimbaTrailingLinePin | null =
        activeMarimbaHook && activeMarimbaHook.segmentKind === 'main_line'
          ? {
              paramU: activeMarimbaHook.paramU,
              point: activeMarimbaHook.point,
              strength: 0.72,
            }
          : isHookedCutKite && hookedSlot && hookedSlot.attachMode === 'trailing_line'
            ? {
                paramU: hookedSlot.sRabiola,
                point: hookedSlot.contactPoint,
                strength: 0.78,
              }
            : null;

      c.trailingLine.update(
        { x: _tmpV3.x, y: _tmpV3.y, z: _tmpV3.z },
        { x: cutWind.windX, y: cutWind.windY, z: cutWind.windZ },
        elapsedTime,
        dt,
        surfaceHeightAt,
        c.state.hasLanded,
        branchPin,
        skipVisualUploads,
        hookedLinePin,
        obsPos ?? null,
        cutObsIndex,
        c.state.voadaEmboloIntensity ?? 0,
        c.state.voadaSpinDir ?? 1,
      );

      if (c.rabiola) {
        const marimbaRabPin: RabiolaSnagPin | null =
          activeMarimbaHook && activeMarimbaHook.segmentKind === 'rabiola'
            ? {
                paramU: activeMarimbaHook.paramU,
                contactPoint: activeMarimbaHook.point,
                hookNormal: { x: 0, y: 1, z: 0 },
                lineTangent: { x: 0, y: 0.707, z: -0.707 },
                hookOffset: 0.03,
                strength: 0.86,
                tangleTightness: 0.76,
              }
            : null;
        const obstacleRabPin: RabiolaSnagPin | null =
          isCutKiteSnagged(c.state) && c.state.snagBy === 'rabiola' && c.state.snagAnchor
            ? {
                paramU: c.state.snagRabiolaParamU ?? 0.45,
                contactPoint: c.state.snagAnchor,
                hookNormal: c.state.snagNormal ?? { x: 0, y: 1, z: 0 },
                lineTangent: c.state.snagTangent ?? { x: 1, y: 0, z: 0 },
                hookOffset: 0.03,
                strength: 0.94,
                tangleTightness: 0.85,
              }
            : null;
        const cutRabRaw = isHookedCutKite
          ? rabPinByTargetId.get(c.state.cutId) ?? rabiolaSnagResult.rabiolaPin
          : botAparoRabPin ?? marimbaRabPin ?? obstacleRabPin;
        const cutRabPin = Array.isArray(cutRabRaw) ? (cutRabRaw[0] ?? null) : cutRabRaw;
        const cutRabPinExtra = Array.isArray(cutRabRaw) && cutRabRaw.length > 1 ? cutRabRaw[1] : null;
        const cutProfile = getVoadaModelPhysicsProfile(
          c.state.modelId,
          c.state.customization,
          c.state.kiteScale,
        );
        const scaleRatio = (c.state.kiteScale ?? 2.2) / 2.2;
        const embolo = c.state.voadaEmboloIntensity ?? 0;
        const bicoAngVel = c.state.voadaBicoAngVel ?? 0;
        const dynPulse = c.state.hasLanded
          ? 0.05
          : Math.min(0.85, 0.24 + Math.abs(bicoAngVel) * 0.14 + embolo * 0.36);
        const faceNorm = getCutKiteFaceNormal(c.state.yaw, c.state.pitch, c.state.roll);
        _tmpV1.copy(c.kite.anchors.tailAnchor).applyMatrix4(c.kite.group.matrixWorld);
        _tmpV3.copy(c.kite.anchors.topTip).applyMatrix4(c.kite.group.matrixWorld);
        const effectiveCutRabPin =
          cutRabPin && cutRabPinExtra
            ? [cutRabPin, cutRabPinExtra]
            : cutRabPin;
        const crw = this._cutRabWindScratch;
        crw.windX = cutWind.windX;
        crw.windY = cutWind.windY;
        crw.windZ = cutWind.windZ;
        crw.kiteVx = c.state.vx;
        crw.kiteVy = c.state.vy;
        crw.kiteVz = c.state.vz;
        crw.kiteBicoAngVel = bicoAngVel;
        crw.desbiquePulse = dynPulse;
        crw.isPulling = Boolean(cutRabPin);
        crw.desbiqueActive = !c.state.hasLanded;
        this._cutRabCenterScratch.x = c.state.x;
        this._cutRabCenterScratch.y = c.state.y;
        this._cutRabCenterScratch.z = c.state.z;
        crw.kiteCenterWorld = this._cutRabCenterScratch;
        this._cutRabTopScratch.x = _tmpV3.x;
        this._cutRabTopScratch.y = _tmpV3.y;
        this._cutRabTopScratch.z = _tmpV3.z;
        crw.kiteTopWorld = this._cutRabTopScratch;
        this._cutRabFaceScratch.x = faceNorm.x;
        this._cutRabFaceScratch.y = faceNorm.y;
        this._cutRabFaceScratch.z = faceNorm.z;
        crw.kiteFaceNormal = this._cutRabFaceScratch;
        crw.kiteClearanceRadius = cutProfile.baseClearanceRadius * scaleRatio;
        crw.voadaEmboloIntensity = embolo;
        crw.voadaSpinDir = c.state.voadaSpinDir ?? 1;
        crw.emboloteiraAnchorWorld = c.state.isAparada ? (c.state.emboloteiraAnchorWorld ?? null) : null;
        crw.emboloteiraFactor = c.state.isAparada ? (c.state.emboloteiraFactor ?? 0) : 0;
        if (playerPos) {
          this._cutRabCameraScratch.x = playerPos.x;
          this._cutRabCameraScratch.y = playerPos.y + 1.6;
          this._cutRabCameraScratch.z = playerPos.z;
          crw.cameraPos = this._cutRabCameraScratch;
        } else {
          crw.cameraPos = undefined;
        }
        crw.obstacleResolver = cutObsIndex ? cutObsIndex.rabiolaResolver : null;
        c.rabiola.update(
          _tmpV1,
          crw,
          elapsedTime,
          dt,
          surfaceHeightAt,
          effectiveCutRabPin,
          skipVisualUploads,
        );
      }
    }

    // 3b & 3c. Collision / aparo / xepa of independent detached line and rabiola pieces with Player & Bots
    let capturedLinePiecesResult = this._emptyCapturedLinePieces;
    let capturedRabiolaEventsResult = this._emptyCapturedRabiolas;

    if (this.detachedLinePieces.length > 0 || this.detachedRabiolas.length > 0) {
      const pieceCarriers = this._pieceCarriersScratch;
      pieceCarriers.length = 0;
      let carrierIdx = 0;
      const pushPieceCarrier = (
        id: string,
        kind: 'player' | 'bot',
        lineId: string,
        kite: KitePhysicsState,
        linePositions: Float32Array,
        prevLinePositions: Float32Array,
        startNode: number,
        nodeCount: number,
        anchorPos: Vec3,
        isReelingIn: boolean,
      ) => {
        let slot = this._pieceCarriersPool[carrierIdx];
        if (!slot) {
          slot = {
            id,
            kind,
            lineId,
            kite,
            linePositions,
            prevLinePositions,
            startNode,
            nodeCount,
            anchorPos,
            isReelingIn,
          };
          this._pieceCarriersPool[carrierIdx] = slot;
        } else {
          slot.id = id;
          slot.kind = kind;
          slot.lineId = lineId;
          slot.kite = kite;
          slot.linePositions = linePositions;
          slot.prevLinePositions = prevLinePositions;
          slot.startNode = startNode;
          slot.nodeCount = nodeCount;
          slot.anchorPos = anchorPos;
          slot.isReelingIn = isReelingIn;
        }
        carrierIdx += 1;
        pieceCarriers.push(slot);
      };

      if (isPlaying && playerLine && playerKite.mode === 'flying' && playerPos) {
        pushPieceCarrier(
          'player',
          'player',
          playerLineId,
          playerKite,
          playerLine.sim.positions,
          playerLine.sim.preStepPositions,
          Math.min(2, playerLine.sim.nodeCount - 4),
          playerLine.sim.nodeCount,
          playerPos,
          playerReelingIn,
        );
      }
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.sim.kite.mode === 'flying' && b.line.sim.initialized) {
          pushPieceCarrier(
            b.sim.id,
            'bot',
            b.sim.lineId,
            b.sim.kite,
            b.line.sim.positions,
            b.line.sim.preStepPositions,
            b.lineStartNode,
            b.line.sim.nodeCount,
            b.sim.player,
            b.sim.aiPhase === 'reeling',
          );
        }
      }

      const rabiolaInteractables = this._rabiolaInteractablesScratch;
      rabiolaInteractables.length = 0;
      for (let i = 0; i < this.detachedRabiolas.length; i++) {
        const dr = this.detachedRabiolas[i];
        let rSlot = this._rabiolaInteractablesPool[i];
        if (!rSlot) {
          rSlot = {
            id: dr.id,
            nodeCount: dr.rabiola.getSpineCount(),
            totalLengthMeters: dr.rabiola.getTotalLengthMeters(),
            positions: dr.rabiola.getSpinePositions(),
            prevPositions: dr.rabiola.getSpinePreStepPositions(),
            hasLanded: dr.hasLanded,
            collected: dr.collected,
            hookedById: dr.hookedById,
            hookParamPiece: dr.hookParamPiece,
            hookParamLine: dr.hookParamLine,
            hookElapsed: dr.hookElapsed,
            sliceStress: dr.sliceStress,
            unhookableById: dr.unhookableById,
            unhookableRemainingSec: dr.unhookableRemainingSec,
          };
          this._rabiolaInteractablesPool[i] = rSlot;
        } else {
          rSlot.id = dr.id;
          rSlot.nodeCount = dr.rabiola.getSpineCount();
          rSlot.totalLengthMeters = dr.rabiola.getTotalLengthMeters();
          rSlot.positions = dr.rabiola.getSpinePositions();
          rSlot.prevPositions = dr.rabiola.getSpinePreStepPositions();
          rSlot.hasLanded = dr.hasLanded;
          rSlot.collected = dr.collected;
          rSlot.hookedById = dr.hookedById;
          rSlot.hookParamPiece = dr.hookParamPiece;
          rSlot.hookParamLine = dr.hookParamLine;
          rSlot.hookElapsed = dr.hookElapsed;
          rSlot.sliceStress = dr.sliceStress;
          rSlot.unhookableById = dr.unhookableById;
          rSlot.unhookableRemainingSec = dr.unhookableRemainingSec;
        }
        rabiolaInteractables.push(rSlot);
      }

      const pieceRes = stepDetachedPiecesCollisionAndAparo(
        pieceCarriers,
        this.detachedLinePieces,
        rabiolaInteractables,
        dt,
      );
      capturedLinePiecesResult = pieceRes.capturedLinePieces;
      capturedRabiolaEventsResult = pieceRes.capturedRabiolas;

      // Sync interactable hook/collection flags back onto DetachedRabiolaEntity instances
      for (let i = 0; i < this.detachedRabiolas.length; i++) {
        const dr = this.detachedRabiolas[i];
        const rInt = rabiolaInteractables[i];
        dr.hasLanded = rInt.hasLanded;
        dr.collected = rInt.collected;
        dr.hookedById = rInt.hookedById ?? null;
        dr.hookParamPiece = rInt.hookParamPiece ?? 0;
        dr.hookParamLine = rInt.hookParamLine ?? 0;
        dr.hookElapsed = rInt.hookElapsed ?? 0;
        dr.sliceStress = rInt.sliceStress ?? 0;
      }

      // Apply further picotada/split events on long falling rabiola pieces
      for (let i = 0; i < pieceRes.splitRabiolas.length; i++) {
        const sp = pieceRes.splitRabiolas[i];
        const dr = this.detachedRabiolas.find((item) => item.id === sp.pieceId);
        if (!dr || !dr.rabiola.isInitialized()) continue;
        const splitRes = dr.rabiola.splitAtParamIntoPieces(
          sp.paramU,
          sp.shearDir,
          this.detachedRabiolas.length + i,
        );
        if (splitRes) {
          if (splitRes.keptMeters <= 0.05 || !dr.rabiola.isInitialized()) {
            dr.collected = true;
          }
          this.spawnDetachedRabiolaPieces(
            splitRes.pieces,
            dr.rabiola.tail.config.colorPalette,
            sp.carrierId,
            0.65,
          );
        }
      }

      // Apply further slicing on long falling detached line pieces (zero meter inflation)
      for (let i = 0; i < pieceRes.splitLinePieces.length; i++) {
        const sp = pieceRes.splitLinePieces[i];
        const dl = this.detachedLinePieces.find((item) => item.id === sp.pieceId);
        if (!dl || dl.collected) continue;
        const subPieces = dl.splitAtParamIntoPieces(
          sp.paramU,
          sp.shearDir,
          this.detachedLinePieces.length + i,
        );
        if (subPieces && subPieces.length > 0) {
          dl.collected = true;
          for (let p = 0; p < subPieces.length; p++) {
            subPieces[p].unhookableById = sp.carrierId;
            subPieces[p].unhookableRemainingSec = 0.55;
            this.scene.add(subPieces[p].lineMesh);
            this.detachedLinePieces.push(subPieces[p]);
          }
        }
      }

      for (const [carrierId, cPin] of pieceRes.carrierPinsById) {
        if (carrierId === 'player') {
          playerPins.push(cPin);
        } else if (!botPinsById.has(carrierId)) {
          botPinsById.set(carrierId, cPin);
        }
      }

      // Step independent falling severed rabiola pieces
      const drObsIndex = this.detachedRabiolas.length > 0 ? this.getEffectiveObstacleIndex() : null;
      const drRabResolver = drObsIndex ? drObsIndex.rabiolaResolver : null;
      for (let i = this.detachedRabiolas.length - 1; i >= 0; i--) {
        const dr = this.detachedRabiolas[i];
        if (dr.collected) {
          this.scene.remove(dr.rabiola.group);
          dr.dispose();
          this.detachedRabiolas.splice(i, 1);
          continue;
        }
        const drHead = dr.rabiola.getSpinePositions();
        const drWind = evaluateWindFieldAt(
          drHead.length >= 3 ? drHead[0] : playerKite.x,
          drHead.length >= 3 ? drHead[2] : playerKite.z,
          elapsedTime,
        );
        const drSnagPin = pieceRes.rabiolaPiecePins.get(dr.id) ?? null;
        this._detachedRabWindScratch.x = drWind.windX;
        this._detachedRabWindScratch.y = drWind.windY;
        this._detachedRabWindScratch.z = drWind.windZ;
        dr.update(
          this._detachedRabWindScratch,
          elapsedTime,
          dt,
          surfaceHeightAt,
          obsPos,
          skipVisualUploads,
          drSnagPin,
          null,
          drRabResolver,
        );
        if (dr.ageAfterLanding > 45) {
          this.scene.remove(dr.rabiola.group);
          dr.dispose();
          this.detachedRabiolas.splice(i, 1);
        }
      }

      // Step independent falling severed trailing line pieces
      const detachedObsIndex =
        this.detachedLinePieces.length > 0 ? this.getEffectiveObstacleIndex() : null;
      for (let i = this.detachedLinePieces.length - 1; i >= 0; i--) {
        const dl = this.detachedLinePieces[i];
        if (dl.collected) {
          this.scene.remove(dl.lineMesh);
          dl.dispose();
          this.detachedLinePieces.splice(i, 1);
          continue;
        }
        const dlHead = dl.getHeadPosition();
        const dlWind = evaluateWindFieldAt(dlHead.x, dlHead.z, elapsedTime);
        const dlHookPin = pieceRes.linePiecePins.get(dl.id) ?? null;
        dl.update(
          { x: dlWind.windX, y: dlWind.windY, z: dlWind.windZ },
          elapsedTime,
          dt,
          surfaceHeightAt,
          skipVisualUploads,
          dlHookPin,
          obsPos ?? null,
          detachedObsIndex,
        );
        if (dl.ageAfterLanding > 35) {
          this.scene.remove(dl.lineMesh);
          dl.dispose();
          this.detachedLinePieces.splice(i, 1);
        }
      }
    }

    // 4. Sync newly resolved cruzo & picotada pins onto bot lines immediately (no Verlet double-step!)
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      const botPin = botPinsById.get(b.sim.id) ?? botRabiolaAparoPins.get(b.sim.id) ?? null;
      const botRabiolaPin =
        rabPinByTargetId.get(b.sim.id) ??
        botPicotadaPinsById.get(b.sim.id) ??
        null;
      const hadCruzoPin = b.lastCruzoPin !== null;
      b.lastCruzoPin = botPin;
      b.lastRabiolaPin = botRabiolaPin;

      if (b.sim.kite.mode === 'flying') {
        if (b.line.sim.initialized && (botPin !== null || hadCruzoPin) && !skipVisualUploads) {
          const pinArr = Array.isArray(botPin)
            ? botPin
            : botPin
              ? [botPin as LineCruzoPin]
              : null;
          b.line.applyCruzoPinsAndSyncGeometry(pinArr, obsPos ?? null);
        }
      } else {
        b.kite.group.visible = Boolean(b.sim.launchPhaseActive && b.sim.kite.mode === 'stowed');
        b.cabrestoMesh.visible = false;
        b.rabiola?.setVisible(false);
        if (!skipVisualUploads && b.line.sim.initialized) {
          b.line.applyCruzoPinsAndSyncGeometry(null, obsPos ?? null);
        }
      }
    }

    for (let i = 0; i < extList.length; i++) {
      const ef = extList[i];
      const botPin = botPinsById.get(ef.botId) ?? botRabiolaAparoPins.get(ef.botId) ?? null;
      const botRabiolaPin =
        rabPinByTargetId.get(ef.botId) ??
        botPicotadaPinsById.get(ef.botId) ??
        null;
      ef.onApplyPins(botPin, botRabiolaPin);
      if (ef.sim.kite.mode === 'flying' && ef.line.sim.initialized && botPin !== null && !skipVisualUploads) {
        const pinArr = Array.isArray(botPin)
          ? botPin
          : [botPin as LineCruzoPin];
        ef.line.applyCruzoPinsAndSyncGeometry(pinArr, obsPos ?? null);
      }
    }

    return {
      cruzoResult,
      rabiolaSnagResult,
      playerPin: playerPins[0] ?? cruzoResult.playerPin ?? rabiolaSnagResult.playerPin,
      playerPins,
      playerRabiolaPin,
      justCutId,
      justCutBotName,
      justCutKiteName,
      justPicotadaBotName,
      playerRabiolaPicotadaByBotName,
      aparoCapturedCut,
      aparoCapturedCuts,
      slicedFreeCutIds,
      cutVoadaSliceEvents,
      capturedLinePieces: capturedLinePiecesResult,
      capturedRabiolaEvents: capturedRabiolaEventsResult,
      multiCruzoCount,
      multiAparoCount,
      sliceProgressPct,
    };
  }

  private stepBotRabiolaPicotada(
    cutter: { id: string; sim: BotSimState; line: KitePhysicalLine; lineStartNode: number },
    victim: { id: string; sim: BotSimState; rabiola: KiteRabiola | null },
    botPicotadaPinsById: Map<string, RabiolaSnagPin | RabiolaSnagPin[]>,
    botPinsById: Map<string, LineCruzoPin | LineCruzoPin[]>,
    dt: number,
  ): void {
    if (
      !victim.rabiola ||
      !victim.rabiola.isInitialized() ||
      victim.sim.rabiolaMeters < 0.45 ||
      !kiteHasRabiola(victim.sim.modelId)
    ) {
      return;
    }
    const rKey = `${cutter.id}->${victim.id}`;
    let rPair = this.botRabiolaPairs.get(rKey);
    if (!rPair) {
      rPair = createRabiolaPicotadaPairState();
      this.botRabiolaPairs.set(rKey, rPair);
    }
    const rRes = stepRabiolaPicotadaPair(
      rPair,
      cutter.line.sim.positions,
      cutter.lineStartNode,
      cutter.line.sim.nodeCount,
      cutter.sim.lineId,
      cutter.sim.kite,
      victim.rabiola.getSpinePositions(),
      victim.rabiola.getSpineCount(),
      victim.sim.kite,
      dt,
      {
        cutterPrevPositions: cutter.line.sim.preStepPositions,
        targetRabPrevPositions: victim.rabiola.getSpinePreStepPositions(),
        rabiolaAnchorUs: victim.rabiola.getRibbonAnchorUs(),
      },
    );
    if (rRes.rabiolaPins && rRes.rabiolaPins.length > 0 && !botPicotadaPinsById.has(victim.id)) {
      botPicotadaPinsById.set(
        victim.id,
        rRes.rabiolaPins.length > 1 ? rRes.rabiolaPins : rRes.rabiolaPins[0],
      );
    } else if (rRes.rabiolaPin && !botPicotadaPinsById.has(victim.id)) {
      botPicotadaPinsById.set(victim.id, rRes.rabiolaPin);
    }
    if (rRes.cutterPins && rRes.cutterPins.length > 0 && !botPinsById.has(cutter.id)) {
      botPinsById.set(
        cutter.id,
        rRes.cutterPins.length > 1 ? rRes.cutterPins : rRes.cutterPins[0],
      );
    }
    if (rRes.picotada) {
      const splitRes = victim.rabiola.splitAtParamIntoPieces(
        rRes.paramU,
        rRes.shearDir ?? null,
        this.detachedRabiolas.length,
      );
      if (splitRes) {
        victim.sim.rabiolaMeters =
          splitRes.keptMeters <= 0.05 || !victim.rabiola.isInitialized()
            ? 0
            : splitRes.keptMeters;
        victim.sim.picotadaReactionTimer = 1.4;
        this.spawnDetachedRabiolaPieces(
          splitRes.pieces,
          victim.sim.rabiolaPalette,
          cutter.id,
          0.85,
        );
      }
    }
  }

  private buildCutKiteCabrestoAndTrailingLine(
    cutState: CutKiteEntityState,
    kite: BrazilianKiteInstance,
    sourcePos: Float32Array | null,
    sourceStartNode: number,
    sourceNodeCount: number,
    cutParamU: number,
    trailingLengthMeters: number,
    wind: Vec3,
  ): {
    cabrestoGeo: THREE.BufferGeometry;
    cabrestoPos: Float32Array;
    cabrestoMat: THREE.ShaderMaterial;
    cabrestoMesh: THREE.Line;
    trailingLine: KiteTrailingLine;
  } {
    _tmpV1.copy(kite.anchors.bridleTop).applyMatrix4(kite.group.matrixWorld);
    _tmpV2.copy(kite.anchors.bridleBottom).applyMatrix4(kite.group.matrixWorld);
    computeLocalBridleKnot(
      kite.anchors.bridleTop,
      kite.anchors.bridleBottom,
      kite.scale,
      _tmpV3,
    ).applyMatrix4(kite.group.matrixWorld);

    const cabrestoPos = new Float32Array(9);
    cabrestoPos[0] = _tmpV1.x;
    cabrestoPos[1] = _tmpV1.y;
    cabrestoPos[2] = _tmpV1.z;
    cabrestoPos[3] = _tmpV3.x;
    cabrestoPos[4] = _tmpV3.y;
    cabrestoPos[5] = _tmpV3.z;
    cabrestoPos[6] = _tmpV2.x;
    cabrestoPos[7] = _tmpV2.y;
    cabrestoPos[8] = _tmpV2.z;
    const cabrestoGeo = new THREE.BufferGeometry();
    cabrestoGeo.setAttribute('position', new THREE.BufferAttribute(cabrestoPos, 3));
    const cabrestoMat = createDelicateThreadMaterial({
      color: 0xe8eff7,
      nearAlpha: 0.34,
      farAlpha: 0.18,
      attenRate: 0.042,
    });
    const cabrestoMesh = new THREE.Line(cabrestoGeo, cabrestoMat);
    cabrestoMesh.frustumCulled = false;
    this.scene.add(cabrestoMesh);

    const resolvedColorHex =
      cutState.lineColorHex ??
      (cutState.lineId ? getLineTypeSpec(cutState.lineId).colorHex : 0xf1f5fa);
    const lineProfile = getLineVisualProfile(cutState.lineId, resolvedColorHex);
    const trailingLine = new KiteTrailingLine(28, cutState.swayPhase, {
      color: lineProfile.colorHex,
      thickness: lineProfile.thickness,
      fiberScale: lineProfile.fiberScale,
      ...(cutState.fromPlayer
        ? { opacity: 0.94, nearAlpha: 0.40, farAlpha: 0.23, attenRate: 0.038 }
        : BOT_LINE_THREAD_VISUAL_OPTS),
    });
    const knotWorld = { x: _tmpV3.x, y: _tmpV3.y, z: _tmpV3.z };
    if (sourcePos && sourceNodeCount >= 4) {
      trailingLine.resetFromLineSlice(
        sourcePos,
        sourceStartNode,
        sourceNodeCount,
        cutParamU,
        knotWorld,
        trailingLengthMeters,
      );
    } else {
      trailingLine.resetHanging(knotWorld, wind, trailingLengthMeters);
    }
    this.scene.add(trailingLine.lineMesh);

    return { cabrestoGeo, cabrestoPos, cabrestoMat, cabrestoMesh, trailingLine };
  }

  private spawnCutKiteFromBot(
    entry: BotVisualEntry,
    cutParamBot = 0.5,
  ): CutKiteEntityState {
    return this.spawnCutKiteFromSim(
      entry.sim,
      entry.line,
      entry.rabiola,
      entry.lineStartNode,
      cutParamBot,
      () => {
        const botCapBeforeCut = Math.max(
          1,
          entry.sim.initialLineStockMeters ?? entry.sim.maxLineLength,
        );
        const botStockBeforeCut = Math.max(0, entry.sim.lineStockMeters ?? entry.sim.maxLineLength);
        entry.cutBaseFill = computeReelWoundFillRatio({
          connected: true,
          lineLength: entry.sim.kite.lineLength,
          maxLineLength: botCapBeforeCut,
          isRetracting: false,
          retractProgress: 0,
          remainingStockMeters: Math.max(0, botStockBeforeCut - entry.sim.kite.lineLength),
          capacityMeters: botCapBeforeCut,
        });
      },
    );
  }

  public spawnCutKiteFromSim(
    sim: BotSimState,
    line: KitePhysicalLine,
    prevRabiola: KiteRabiola | null,
    lineStartNode: number,
    cutParamBot = 0.5,
    onBeforeSever?: (
      trailingKiteMeters: number,
      reelStubMeters: number,
      normalizedCutParam: number,
    ) => void,
  ): CutKiteEntityState {
    const totalLineLen = sim.kite.lineLength;
    const lineSnap = line.sim.initialized ? new Float32Array(line.sim.positions) : null;
    const lineNodeCount = line.sim.nodeCount;
    const startNode = Math.min(lineStartNode, Math.max(0, lineNodeCount - 4));
    const rawSegs = lineSnap
      ? measurePolylineSliceLengths(lineSnap, startNode, lineNodeCount, cutParamBot)
      : computeCutLineSegments(totalLineLen, cutParamBot);
    const normalizedCutParam = rawSegs.normalizedCutParam;
    const rawPolyTotal = rawSegs.reelStubMeters + rawSegs.trailingKiteMeters;
    const trailingKiteMeters =
      rawPolyTotal > 1e-4 && totalLineLen > 0
        ? Math.min(
            totalLineLen,
            Math.max(
              0.4,
              Math.round((rawSegs.trailingKiteMeters / rawPolyTotal) * totalLineLen * 100) / 100,
            ),
          )
        : Math.min(totalLineLen, Math.max(0.4, rawSegs.trailingKiteMeters));
    const reelStubMeters = Math.max(0, totalLineLen - trailingKiteMeters);
    const wind = {
      x: sim.kite.windX,
      y: sim.kite.windY,
      z: sim.kite.windZ,
    };

    onBeforeSever?.(trailingKiteMeters, reelStubMeters, normalizedCutParam);

    this.cutCounter += 1;
    const cutState = severBotKite(sim, this.cutCounter, trailingKiteMeters);
    cutState.cutParamU = normalizedCutParam;
    cutState.trailingLineMeters = trailingKiteMeters;

    if (reelStubMeters >= 0.25) {
      line.beginRetract(reelStubMeters, normalizedCutParam, startNode);
    } else {
      line.sim.isRetracting = false;
      line.sim.retractRemainingLength = 0;
      line.sim.visible = false;
    }

    const kite = buildBrazilianKite({
      scale: cutState.kiteScale ?? 2.2,
      maxAnisotropy: this.maxAnisotropy,
      castShadow: this.castShadows,
      customization: cutState.customization,
    });
    kite.group.position.set(cutState.x, cutState.y, cutState.z);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(cutState.pitch, cutState.yaw, cutState.roll, 'YXZ');
    kite.group.updateMatrixWorld(true);
    this.scene.add(kite.group);

    let rabiola: KiteRabiola | null = null;
    if (kiteHasRabiola(cutState.modelId)) {
      rabiola = new KiteRabiola({
        totalLengthMeters: cutState.rabiolaMeters,
        randomSeed: prevRabiola?.tail.config.randomSeed,
        colorPalette: cutState.rabiolaPalette,
        performanceProfile: 'bot',
      });
      if (prevRabiola && prevRabiola.isInitialized()) {
        rabiola.copyStateFrom(prevRabiola);
      } else {
        _tmpV1.copy(kite.anchors.tailAnchor).applyMatrix4(kite.group.matrixWorld);
        _tmpV2.set(wind.x, -0.25, wind.z);
        rabiola.resetAt(_tmpV1, _tmpV2);
      }
      this.scene.add(rabiola.group);
    }

    const { cabrestoGeo, cabrestoPos, cabrestoMat, cabrestoMesh, trailingLine } =
      this.buildCutKiteCabrestoAndTrailingLine(
        cutState,
        kite,
        lineSnap,
        startNode,
        lineNodeCount,
        normalizedCutParam,
        trailingKiteMeters,
        wind,
      );

    this.cutKites.push({
      state: cutState,
      kite,
      rabiola,
      cabrestoGeo,
      cabrestoPos,
      cabrestoMat,
      cabrestoMesh,
      trailingLine,
    });
    return cutState;
  }

  public releaseAllPlayerHookedCutKites(): void {
    resetMultiRabiolaSnagState(this.multiRabiolaSnag);
    for (let i = 0; i < this.cutKites.length; i++) {
      const st = this.cutKites[i].state;
      if (st.hookedToPlayer) {
        st.hookedToPlayer = false;
        if (!st.hookedToBotId) {
          st.isAparada = false;
          st.isAvoada = !st.hasLanded && !st.collected;
          st.hookPivotPoint = null;
          st.hookLineTangent = null;
          st.hookSlideSpeed = 0;
          st.hookSpinOmega = 0;
          st.parentAnchor = null;
          st.emboloteiraFactor = 0;
          st.emboloteiraAnchorWorld = null;
        }
      }
    }
  }

  public spawnCutKiteFromPlayer(params: {
    playerKite: KitePhysicsState;
    playerLine: KitePhysicalLine | null;
    playerRabiola: KiteRabiola | null;
    modelId: KiteModelId;
    kiteName: string;
    customization: KiteCustomizationConfig;
    rabiolaMeters: number;
    cutParamPlayer: number;
    lineId?: string;
    lineColorHex?: number;
    kiteScale?: number;
    rabiolaPalette?: string[];
  }): CutKiteEntityState {
    const {
      playerKite,
      playerLine,
      playerRabiola,
      modelId,
      kiteName,
      customization,
      rabiolaMeters,
      cutParamPlayer,
      lineId,
      lineColorHex,
      kiteScale,
      rabiolaPalette,
    } = params;

    this.cutCounter += 1;
    const cutState = createCutKiteFromPlayerState({
      playerKite,
      modelId,
      kiteName,
      customization,
      rabiolaMeters,
      cutParamPlayer,
      cutSeq: this.cutCounter,
      lineId,
      lineColorHex,
      kiteScale,
      rabiolaPalette,
    });

    const kite = buildBrazilianKite({
      scale: cutState.kiteScale ?? 2.2,
      maxAnisotropy: this.maxAnisotropy,
      castShadow: this.castShadows,
      customization: cutState.customization,
    });
    kite.group.position.set(cutState.x, cutState.y, cutState.z);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(cutState.pitch, cutState.yaw, cutState.roll, 'YXZ');
    kite.group.updateMatrixWorld(true);
    this.scene.add(kite.group);

    let rabiola: KiteRabiola | null = null;
    if (kiteHasRabiola(cutState.modelId)) {
      rabiola = new KiteRabiola({
        totalLengthMeters: cutState.rabiolaMeters,
        randomSeed: playerRabiola?.tail.config.randomSeed,
        colorPalette: cutState.rabiolaPalette,
      });
      if (playerRabiola && playerRabiola.isInitialized()) {
        rabiola.copyStateFrom(playerRabiola);
      } else {
        _tmpV1.copy(kite.anchors.tailAnchor).applyMatrix4(kite.group.matrixWorld);
        _tmpV2.set(playerKite.windX, -0.25, playerKite.windZ);
        rabiola.resetAt(_tmpV1, _tmpV2);
      }
      this.scene.add(rabiola.group);
    }

    const pStart = playerLine ? Math.min(2, playerLine.sim.nodeCount - 4) : 0;
    const sourcePos =
      playerLine && playerLine.sim.initialized
        ? new Float32Array(playerLine.sim.positions)
        : null;
    const sourceCount = playerLine ? playerLine.sim.nodeCount : 0;
    if (sourcePos && sourceCount >= 4) {
      const measured = measurePolylineSliceLengths(
        sourcePos,
        pStart,
        sourceCount,
        cutParamPlayer,
      );
      const totalPoly = measured.reelStubMeters + measured.trailingKiteMeters;
      const normTrailing =
        totalPoly > 1e-4 && playerKite.lineLength > 0
          ? Math.max(
              0.4,
              Math.min(
                playerKite.lineLength,
                (measured.trailingKiteMeters / totalPoly) * playerKite.lineLength,
              ),
            )
          : Math.max(0.4, Math.min(playerKite.lineLength, measured.trailingKiteMeters));
      cutState.cutParamU = measured.normalizedCutParam;
      cutState.trailingLineMeters = Math.round(normTrailing * 100) / 100;
    }
    const { cabrestoGeo, cabrestoPos, cabrestoMat, cabrestoMesh, trailingLine } =
      this.buildCutKiteCabrestoAndTrailingLine(
        cutState,
        kite,
        sourcePos,
        pStart,
        sourceCount,
        cutState.cutParamU ?? 0.5,
        cutState.trailingLineMeters ?? Math.max(0.4, playerKite.lineLength * 0.5),
        { x: playerKite.windX, y: playerKite.windY, z: playerKite.windZ },
      );

    this.cutKites.push({
      state: cutState,
      kite,
      rabiola,
      cabrestoGeo,
      cabrestoPos,
      cabrestoMat,
      cabrestoMesh,
      trailingLine,
    });
    return cutState;
  }

  private removeCutKiteVisual(index: number): void {
    const entry = this.cutKites[index];
    this.scene.remove(entry.kite.group);
    entry.kite.dispose();
    if (entry.rabiola) {
      this.scene.remove(entry.rabiola.group);
      entry.rabiola.dispose();
    }
    this.scene.remove(entry.cabrestoMesh);
    entry.cabrestoGeo.dispose();
    entry.cabrestoMat.dispose();
    this.scene.remove(entry.trailingLine.lineMesh);
    entry.trailingLine.dispose();
    this.cutKites.splice(index, 1);
  }

  public findNearestCollectibleCutKite(player: PlayerState): CutKiteEntityState | null {
    if (this.cutKites.length === 0) return null;
    let best: CutKiteEntityState | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.cutKites.length; i++) {
      const st = this.cutKites[i].state;
      if (!canRecoverCutKite(st, player)) continue;
      const d = Math.hypot(st.x - player.x, st.z - player.z);
      if (d < bestDist) {
        bestDist = d;
        best = st;
      }
    }
    return best;
  }

  public markCutKiteCollected(cutId: string): void {
    const idx = this.cutKites.findIndex((c) => c.state.cutId === cutId);
    if (idx >= 0) {
      this.cutKites[idx].state.collected = true;
      this.removeCutKiteVisual(idx);
    }
  }

  public findNearestCollectibleDetachedRabiola(
    player: PlayerState,
  ): { id: string; meters: number; x: number; y: number; z: number } | null {
    if (this.detachedRabiolas.length === 0) return null;
    let best: { id: string; meters: number; x: number; y: number; z: number } | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < this.detachedRabiolas.length; i++) {
      const dr = this.detachedRabiolas[i];
      if (dr.collected || dr.hookedById) continue;
      if (!dr.rabiola.isInitialized()) continue;
      const pos = dr.rabiola.getSpinePositions();
      const count = dr.rabiola.getSpineCount();
      if (count < 2) continue;
      const midIdx = Math.floor(count * 0.5) * 3;
      const rx = pos[midIdx] ?? pos[0] ?? 0;
      const ry = pos[midIdx + 1] ?? pos[1] ?? 0;
      const rz = pos[midIdx + 2] ?? pos[2] ?? 0;
      const d = Math.hypot(rx - player.x, rz - player.z);
      if (d > 2.65 || ry > player.y + 2.35 || ry < player.y - 2.0) continue;
      if (d < bestDist) {
        bestDist = d;
        best = {
          id: dr.id,
          meters: dr.rabiola.getTotalLengthMeters(),
          x: rx,
          y: ry,
          z: rz,
        };
      }
    }
    return best;
  }

  public markDetachedRabiolaCollected(id: string): boolean {
    const idx = this.detachedRabiolas.findIndex((d) => d.id === id);
    if (idx < 0) return false;
    const dr = this.detachedRabiolas[idx];
    if (dr.collected) return false;
    dr.collected = true;
    this.scene.remove(dr.rabiola.group);
    dr.dispose();
    this.detachedRabiolas.splice(idx, 1);
    return true;
  }

  public findNearestGrabbableTrailingLine(
    player: PlayerState,
  ): GrabbableTrailingLineMatch | null {
    if (this.cutKites.length === 0) return null;
    const candidates: GrabbableTrailingLineCandidate[] = [];
    for (let i = 0; i < this.cutKites.length; i++) {
      const c = this.cutKites[i];
      const remMeters = c.state.trailingLineMeters ?? c.trailingLine.sim.totalLengthMeters;
      if (!c.trailingLine.sim.initialized || !c.trailingLine.lineMesh.visible || remMeters < 0.35) continue;
      candidates.push({
        cutState: c.state,
        trailingPositions: c.trailingLine.sim.positions,
        trailingNodeCount: c.trailingLine.sim.nodeCount,
        trailingLengthMeters: remMeters,
      });
    }
    if (candidates.length === 0) return null;
    return findNearestGrabbableTrailingLine(player, candidates, {
      obstacleIndex: this.getEffectiveObstacleIndex(),
    });
  }

  public setWorldTrees(trees: readonly TreeSpec[]): void {
    this.worldTrees = trees;
    this.fallbackObstacleIndex = null;
  }

  public setWorldPowerWires(wires: readonly PowerWireSpan[]): void {
    this.worldPowerWireSpans = wires;
    this.fallbackObstacleIndex = null;
  }

  private readonly bambooCandScratch: CutKiteBambooCandidate[] = [];

  public stepPlayerBambooInteraction(
    spec: BambooPoleSpec,
    baseWorld: Vec3,
    tipWorld: Vec3,
    tipVelocity: Vec3,
    tipSpeed: number,
    pokeTriggered: boolean,
    dt: number,
    nowSec: number,
  ): BambooCutKiteInteractionResult | null {
    if (this.cutKites.length === 0) return null;
    this.bambooCandScratch.length = 0;
    for (let i = 0; i < this.cutKites.length; i++) {
      const c = this.cutKites[i];
      const remMeters = c.state.trailingLineMeters ?? c.trailingLine.sim.totalLengthMeters;
      const hasTrail = Boolean(
        c.trailingLine.sim.initialized &&
        c.trailingLine.lineMesh.visible &&
        remMeters >= 0.35,
      );
      this.bambooCandScratch.push({
        cutState: c.state,
        trailingPositions: hasTrail ? c.trailingLine.sim.positions : undefined,
        trailingNodeCount: hasTrail ? c.trailingLine.sim.nodeCount : 0,
      });
    }
    return stepBambooCutKiteInteraction(
      this.bambooCandScratch,
      spec,
      baseWorld,
      tipWorld,
      tipVelocity,
      tipSpeed,
      pokeTriggered,
      dt,
      nowSec,
      this.getEffectiveObstacleIndex(),
    );
  }

  public attemptBambooFreeCutKites(
    originX: number,
    originY: number,
    originZ: number,
    aimDirX: number,
    aimDirY: number,
    aimDirZ: number,
    reachMeters: number,
  ): CutKiteBambooPokeResult {
    return attemptBambooFreeCutKite(
      this.getCutKiteStates(),
      originX,
      originY,
      originZ,
      aimDirX,
      aimDirY,
      aimDirZ,
      reachMeters,
    );
  }

  public attemptPullCutKiteTrailingLine(
    player: PlayerState,
    dt: number,
  ): CutKiteLineDragResult | null {
    const obsIndex = this.getEffectiveObstacleIndex();
    const match = this.findNearestGrabbableTrailingLine(player);
    if (match) {
      return stepCutKiteLineDrag(
        match.cutState,
        player.x,
        player.z,
        surfaceHeightAt,
        dt,
        obsIndex,
      );
    }
    const snaggedNear = this.findNearestSnaggedCutKite(player, 4.8);
    if (snaggedNear) {
      return stepCutKiteLineDrag(
        snaggedNear,
        player.x,
        player.z,
        surfaceHeightAt,
        dt,
        obsIndex,
      );
    }
    return null;
  }

  public findNearestSnaggedCutKite(
    player: PlayerState,
    maxRadius = 6.5,
  ): CutKiteEntityState | null {
    if (this.cutKites.length === 0) return null;
    let best: CutKiteEntityState | null = null;
    let bestDist = maxRadius;
    for (let i = 0; i < this.cutKites.length; i++) {
      const st = this.cutKites[i].state;
      if (st.collected || !isCutKiteSnagged(st)) continue;
      const d = Math.hypot(st.x - player.x, st.z - player.z);
      if (d < bestDist) {
        bestDist = d;
        best = st;
      }
    }
    return best;
  }

  public extractCutKiteForHandFlight(
    cutId: string,
    targetRabiola?: KiteRabiola | null,
  ): {
    state: CutKiteEntityState;
    rabiolaSpinePositions: Float32Array | null;
    trailingPositions: Float32Array;
    trailingNodeCount: number;
    trailingLengthMeters: number;
  } | null {
    const idx = this.cutKites.findIndex((c) => c.state.cutId === cutId);
    if (idx < 0) return null;
    const entry = this.cutKites[idx];
    const state: CutKiteEntityState = {
      ...entry.state,
      customization: cloneCustomization(entry.state.customization),
      snagAnchor: entry.state.snagAnchor ? { ...entry.state.snagAnchor } : null,
      snagNormal: entry.state.snagNormal ? { ...entry.state.snagNormal } : null,
      snagTangent: entry.state.snagTangent ? { ...entry.state.snagTangent } : null,
      snagShoveOffset: entry.state.snagShoveOffset ? { ...entry.state.snagShoveOffset } : undefined,
    };
    const rabiolaSpinePositions =
      entry.rabiola && entry.rabiola.isInitialized()
        ? new Float32Array(entry.rabiola.getSpinePositions())
        : null;
    if (
      targetRabiola &&
      entry.rabiola &&
      entry.rabiola.isInitialized() &&
      kiteHasRabiola(state.modelId)
    ) {
      targetRabiola.setTotalLengthMeters(state.rabiolaMeters);
      targetRabiola.copyStateFrom(entry.rabiola);
    }
    const trailingPositions = new Float32Array(entry.trailingLine.sim.positions);
    const trailingNodeCount = entry.trailingLine.sim.nodeCount;
    const trailingLengthMeters = Math.max(
      0.5,
      state.trailingLineMeters ?? entry.trailingLine.sim.totalLengthMeters,
    );
    entry.state.collected = true;
    this.removeCutKiteVisual(idx);
    return {
      state,
      rabiolaSpinePositions,
      trailingPositions,
      trailingNodeCount,
      trailingLengthMeters,
    };
  }

  public extractCutKiteForPlayerRecovery(
    cutId: string,
    targetRabiola?: KiteRabiola | null,
  ) {
    return this.extractCutKiteForHandFlight(cutId, targetRabiola);
  }

  public getFlyingBotsCount(): number {
    let count = 0;
    for (let i = 0; i < this.bots.length; i++) {
      if (this.bots[i].sim.kite.mode === 'flying') count++;
    }
    return count;
  }

  public getCutKiteStates(): CutKiteEntityState[] {
    this._cutKiteStatesScratch.length = 0;
    for (let i = 0; i < this.cutKites.length; i++) {
      this._cutKiteStatesScratch.push(this.cutKites[i].state);
    }
    return this._cutKiteStatesScratch;
  }

  private readonly _marimbaCandScratch: MarimbaCutKiteCandidate[] = [];

  public getMarimbaCutKiteCandidates(): MarimbaCutKiteCandidate[] {
    this._marimbaCandScratch.length = 0;
    for (let i = 0; i < this.cutKites.length; i++) {
      const c = this.cutKites[i];
      if (c.state.collected) continue;
      const hasRab = Boolean(
        c.rabiola &&
        c.rabiola.isInitialized() &&
        c.rabiola.group.visible &&
        c.state.rabiolaMeters >= 0.45,
      );
      const remTrail = c.state.trailingLineMeters ?? c.trailingLine.sim.totalLengthMeters;
      const hasTrail = Boolean(
        c.trailingLine.sim.initialized &&
        c.trailingLine.lineMesh.visible &&
        remTrail >= 0.35,
      );
      this._marimbaCandScratch.push({
        cutState: c.state,
        trailingPositions: hasTrail ? c.trailingLine.sim.positions : undefined,
        trailingNodeCount: hasTrail ? c.trailingLine.sim.nodeCount : 0,
        rabiolaPositions: hasRab ? c.rabiola!.getSpinePositions() : undefined,
        rabiolaNodeCount: hasRab ? c.rabiola!.getSpineCount() : 0,
      });
    }
    return this._marimbaCandScratch;
  }

  public getCharacterObstacles(
    out: MarimbaCharacterObstacle[] = [],
  ): MarimbaCharacterObstacle[] {
    for (let i = 0; i < this.bots.length; i++) {
      const p = this.bots[i].sim.player;
      out.push({
        id: this.bots[i].sim.id,
        x: p.x,
        y: p.y,
        z: p.z,
        radius: 0.38,
        height: 1.78,
      });
    }
    return out;
  }

  public getBotMaxLineRange(): { min: number; max: number } {
    if (this.bots.length === 0) {
      return { min: BOT_LINE_LIMIT_MIN, max: BOT_LINE_LIMIT_MAX };
    }
    let min = Infinity;
    let max = -Infinity;
    for (const b of this.bots) {
      const cap = b.sim.maxLineLength;
      if (cap < min) min = cap;
      if (cap > max) max = cap;
    }
    return { min: Math.round(min), max: Math.round(max) };
  }

  public collectAudioSources(
    camX: number,
    camY: number,
    camZ: number,
    camRightX: number,
    camRightZ: number,
    out: KiteSpatialAudioInput[],
  ): void {
    for (let i = 0; i < this.bots.length; i++) {
      const sim = this.bots[i].sim;
      const kp = sim.kite;
      const trigDesbique = Boolean(sim.pendingDesbiqueAudio);
      sim.pendingDesbiqueAudio = false;
      if (kp.mode !== 'flying') continue;
      const dx = kp.x - camX;
      const dy = kp.y - camY;
      const dz = kp.z - camZ;
      const distanceM = Math.hypot(dx, dy, dz);
      if (distanceM >= DEFAULT_KITE_AUDIO_ATTENUATION.maxDistM) continue;
      const horizDist = Math.max(0.5, Math.hypot(dx, dz));
      const pan = Math.max(-0.85, Math.min(0.85, (dx * camRightX + dz * camRightZ) / horizDist));
      out.push({
        id: sim.id,
        modelId: sim.modelId,
        distanceM,
        pan,
        speedMps: Math.hypot(kp.vx, kp.vy, kp.vz),
        windSpeedMps: Math.hypot(kp.windX, kp.windY, kp.windZ),
        tension: kp.tension,
        isPulling: kp.isPulling,
        action: kp.isPulling ? 'puxao' : 'none',
        triggerDesbique: trigDesbique,
        tenteioImpulse: kp.desbiquePulse,
        angularSpeedRad: Math.abs(kp.bicoAngVel),
        isPlayer: false,
      });
    }
  }

  private syncBotVisuals(
    entry: BotVisualEntry,
    elapsedTime: number,
    dt: number,
    resetAll: boolean,
    cruzoPin: LineCruzoPin | readonly LineCruzoPin[] | null,
    rabiolaPin: RabiolaSnagPin | readonly RabiolaSnagPin[] | null,
    boxColliders?: BoxCollider[],
    cylinderColliders?: CylinderCollider[],
    colliderQuery?: ColliderQueryFn,
    observerPos?: { x: number; y: number; z: number },
    skipVisualUploads = false,
  ): void {
    const { sim, rig, kite, rabiola, line } = entry;
    const kp = sim.kite;
    const isReelingBroken = kp.mode !== 'flying' && line.sim.isRetracting;
    const isLaunching = kp.mode === 'stowed' && Boolean(sim.launchPhaseActive);

    // 1. Update Bot Character pose (standing on street, park, OR walkable Favela laje)
    rig.group.position.set(sim.player.x, sim.player.y, sim.player.z);
    rig.group.rotation.y = sim.player.yaw;

    // Spin carretilha spool proportionally when feeding out line, reeling in, or retracting broken line
    if (kp.mode === 'flying' && Math.abs(kp.reelVelocity) > 0.05) {
      line.sim.windingPhase += kp.reelVelocity * dt * 2.2;
    } else if (isLaunching && (sim.launchProgress ?? 0) > 0.55) {
      line.sim.windingPhase -= dt * 6.5;
    }
    rig.carretilha.spoolGroup.rotation.x = line.sim.windingPhase;

    if (!skipVisualUploads || resetAll) {
      const botStock = Math.max(0, sim.lineStockMeters ?? sim.maxLineLength);
      const botCapacity = Math.max(1, sim.initialLineStockMeters ?? sim.maxLineLength);
      const botOutOrRetracting =
        kp.mode === 'flying'
          ? Math.min(botStock, Math.max(0, kp.lineLength))
          : isReelingBroken
            ? Math.min(botStock, Math.max(0, line.sim.retractRemainingLength))
            : 0;
      const botSpooledRemaining = Math.max(0, botStock - botOutOrRetracting);
      const woundFill = computeReelWoundFillRatio({
        connected: kp.mode === 'flying',
        lineLength: kp.lineLength,
        maxLineLength: botCapacity,
        isRetracting: false,
        retractProgress: line.sim.retractProgress,
        baseFillAtCut: entry.cutBaseFill,
        remainingStockMeters: botSpooledRemaining,
        capacityMeters: botCapacity,
      });
      rig.carretilha.setWoundFillRatio(woundFill);

      const speedMag = Math.hypot(sim.player.vx, sim.player.vz);
      const isShockedFromCut = kp.mode !== 'flying' && sim.cutReactionTimer > 0.65;

      let headPitch = 0.14;
      let headYaw = Math.sin(elapsedTime * 0.8 + sim.aiSeed) * 0.18;
      if (isShockedFromCut || kp.mode === 'flying') {
        const dxK = kp.x - sim.player.x;
        const dyK = kp.y - (sim.player.y + 1.48);
        const dzK = kp.z - sim.player.z;
        const horizK = Math.max(0.5, Math.hypot(dxK, dzK));
        let localYaw = Math.atan2(-dxK, -dzK) - sim.player.yaw;
        while (localYaw > Math.PI) localYaw -= Math.PI * 2;
        while (localYaw < -Math.PI) localYaw += Math.PI * 2;
        headYaw = Math.max(-0.55, Math.min(0.55, localYaw));
        const picotadaJolt =
          kp.mode === 'flying' && sim.picotadaReactionTimer > 0
            ? Math.sin(sim.picotadaReactionTimer * 18) * 0.08
            : 0;
        headPitch =
          isShockedFromCut
            ? 0.46
            : Math.max(0.08, Math.min(0.75, Math.atan2(dyK, horizK) * 0.65)) + picotadaJolt;
      }

      const animMode = isShockedFromCut
        ? 'kite_shocked'
        : isReelingBroken
          ? 'kite_reeling_broken'
          : isLaunching
            ? 'kite_launching'
            : kp.mode === 'flying'
              ? 'kite_flying'
              : speedMag > 0.2
                ? 'walk'
                : 'idle';

      applyHumanCharacterAnimation(rig.humanRig, {
        mode: animMode,
        elapsedTime,
        walkDistance: sim.player.walkDistance,
        speedMps: speedMag,
        aiSeed: sim.aiSeed,
        headPitch,
        headYaw,
        isPulling: kp.isPulling,
        isReelingIn: kp.reelVelocity > 0.35,
        isLettingOut: kp.reelVelocity < -0.35,
        windingPhase: line.sim.windingPhase,
        launchProgress: sim.launchProgress ?? 0,
      });

      const showBackKite =
        kp.mode === 'stowed' && !isLaunching && !isReelingBroken && !isShockedFromCut;
      rig.humanRig.setBackKiteVisible(showBackKite);
      rig.carretilha.group.visible = true;
    }
    rig.humanRig.updateAnchorMatrices(false);

    const botGuides = this._botGuidesScratch;
    botGuides[0].x = rig.spoolWorld.x;
    botGuides[0].y = rig.spoolWorld.y;
    botGuides[0].z = rig.spoolWorld.z;
    botGuides[1].x = rig.cupLipWorld.x;
    botGuides[1].y = rig.cupLipWorld.y;
    botGuides[1].z = rig.cupLipWorld.z;
    entry.lineStartNode = botGuides.length;

    const showKite = kp.mode === 'flying';
    kite.group.visible = showKite || isLaunching;
    entry.cabrestoMesh.visible = showKite;
    rabiola?.setVisible(showKite && sim.rabiolaMeters > 0.05 && rabiola.isInitialized());

    if (isLaunching) {
      // Hold kite visibly near the tossing right hand during launch wind-up & release
      const p = sim.launchProgress ?? 0;
      const forwardX = -Math.sin(sim.player.yaw);
      const forwardZ = -Math.cos(sim.player.yaw);
      const liftOut = Math.max(0, (p - 0.45) / 0.55);
      kite.group.position.set(
        rig.handLineWorld.x + forwardX * (0.28 + liftOut * 1.65),
        rig.handLineWorld.y + 0.32 + liftOut * 1.15,
        rig.handLineWorld.z + forwardZ * (0.28 + liftOut * 1.65),
      );
      kite.group.rotation.order = 'YXZ';
      kite.group.rotation.set(0.24 + liftOut * 0.1, sim.player.yaw + 0.12, 0, 'YXZ');
      kite.setWingFlex(0);
      kite.group.updateMatrix();
      kite.group.matrixWorld.copy(kite.group.matrix);
    }

    if (!showKite) {
      const lp = this._botLineParamsScratch;
      if (isLaunching) {
        line.setVisible(true);
        // Keep short taut segment from spool -> hand -> held kite during launch toss
        _tmpV3.copy(kite.anchors.bridleBottom).applyMatrix4(kite.group.matrixWorld);
        lp.reelExit = rig.handLineWorld;
        lp.guidePoints = botGuides;
        lp.kiteAttach = _tmpV3;
        lp.connectedToKite = true;
        lp.lineLength = 2.8;
        lp.tension = 0.25;
        lp.desbiqueActive = false;
        lp.desbiqueSlack = 0;
        lp.desbiquePulse = 0;
        lp.isPulling = false;
        lp.letOutSlack = 0;
        lp.reelVelocity = 0;
        lp.windX = kp.windX;
        lp.windY = kp.windY;
        lp.windZ = kp.windZ;
        lp.kiteVx = 0;
        lp.kiteVy = 0;
        lp.kiteVz = 0;
        lp.elapsedTime = elapsedTime;
        lp.dt = dt;
        lp.groundHeightFn = surfaceHeightAt;
        lp.boxColliders = boxColliders;
        lp.cylinderColliders = cylinderColliders;
        lp.trees = this.worldTrees;
        lp.powerWireSpans = this.worldPowerWireSpans;
        lp.obstacleIndex = this.getEffectiveObstacleIndex();
        lp.colliderQuery = colliderQuery;
        lp.cruzoPin = null;
        lp.cruzoPins = undefined;
        lp.slowRetract = false;
        lp.retractSpeedMax = undefined;
        lp.cameraPos = observerPos;
        lp.isBot = true;
        line.update(lp, skipVisualUploads);
        return;
      }

      if (kp.mode === 'stowed') {
        line.setVisible(false);
        return;
      }

      // Drop broken line onto ground and slowly wind it visibly onto the bot's carretilha
      lp.reelExit = rig.handLineWorld;
      lp.guidePoints = botGuides;
      lp.kiteAttach = rig.handLineWorld;
      lp.connectedToKite = false;
      lp.lineLength = kp.lineLength;
      lp.tension = 0;
      lp.desbiqueActive = false;
      lp.desbiqueSlack = 0;
      lp.desbiquePulse = 0;
      lp.isPulling = false;
      lp.letOutSlack = 0;
      lp.reelVelocity = 0;
      lp.windX = kp.windX;
      lp.windY = kp.windY;
      lp.windZ = kp.windZ;
      lp.kiteVx = 0;
      lp.kiteVy = 0;
      lp.kiteVz = 0;
      lp.elapsedTime = elapsedTime;
      lp.dt = dt;
      lp.groundHeightFn = surfaceHeightAt;
      lp.boxColliders = boxColliders;
      lp.cylinderColliders = cylinderColliders;
      lp.trees = this.worldTrees;
      lp.powerWireSpans = undefined;
      lp.obstacleIndex = this.getEffectiveObstacleIndex();
      lp.colliderQuery = colliderQuery;
      lp.cruzoPin = null;
      lp.cruzoPins = undefined;
      lp.slowRetract = true;
      lp.retractSpeedMax = 3.4;
      lp.cameraPos = observerPos;
      lp.isBot = true;
      line.update(lp, skipVisualUploads);
      return;
    }

    // 2. Position bot kite
    kite.group.position.set(kp.x, kp.y, kp.z);
    kite.group.rotation.order = 'YXZ';
    kite.group.rotation.set(kp.pitch, kp.yaw, kp.roll, 'YXZ');
    if (resetAll || kp.wingFlex === 0 || Math.abs(kp.wingFlex - entry.lastAppliedWingFlex) >= 0.014) {
      kite.setWingFlex(kp.wingFlex);
      entry.lastAppliedWingFlex = kp.wingFlex;
    }
    kite.group.updateMatrix();
    kite.group.matrixWorld.copy(kite.group.matrix);

    // 3. Bot rabiola (with kite sail anti-clipping capsule + distance LOD)
    if (rabiola) {
      _tmpV1.copy(kite.anchors.tailAnchor).applyMatrix4(kite.group.matrixWorld);
      if (resetAll) {
        _tmpV2.set(kp.windX, Math.min(-0.18, kp.windY * 0.35 - 0.18), kp.windZ);
        rabiola.resetAt(_tmpV1, _tmpV2);
      } else {
        _tmpV3.copy(kite.anchors.topTip).applyMatrix4(kite.group.matrixWorld);
        const rw = this._rabWindScratch;
        rw.windX = kp.windX;
        rw.windY = kp.windY;
        rw.windZ = kp.windZ;
        rw.kiteVx = kp.vx;
        rw.kiteVy = kp.vy;
        rw.kiteVz = kp.vz;
        rw.desbiquePulse = kp.desbiquePulse;
        rw.isPulling = kp.isPulling || Boolean(rabiolaPin);
        rw.desbiqueActive = kp.desbiqueActive;
        rw.kiteBicoAngVel = kp.bicoAngVel;
        rw.tension = kp.tension;
        // Embolada só ocorre em pipas voadas (cortadas), nunca enquanto o bot empina.
        rw.voadaEmboloIntensity = 0;
        rw.voadaSpinDir = 1;
        this._rabCenterScratch.x = kp.x;
        this._rabCenterScratch.y = kp.y;
        this._rabCenterScratch.z = kp.z;
        this._rabTopScratch.x = _tmpV3.x;
        this._rabTopScratch.y = _tmpV3.y;
        this._rabTopScratch.z = _tmpV3.z;
        const cosPitch = Math.cos(kp.pitch);
        this._rabFaceScratch.x = Math.sin(kp.yaw) * cosPitch;
        this._rabFaceScratch.y = -Math.sin(kp.pitch);
        this._rabFaceScratch.z = Math.cos(kp.yaw) * cosPitch;
        rw.kiteCenterWorld = this._rabCenterScratch;
        rw.kiteTopWorld = this._rabTopScratch;
        rw.kiteFaceNormal = this._rabFaceScratch;
        rw.kiteClearanceRadius = 0.58 * (kite.scale / 2.2);
        rw.cameraPos = observerPos;
        const botObsIndex = this.getEffectiveObstacleIndex();
        const botObstacleRabPin: RabiolaSnagPin | null =
          !rabiolaPin && kp.obstacleSnagged && kp.snagBy === 'rabiola' && kp.snagAnchor
            ? {
                paramU: kp.snagRabiolaParamU ?? 0.45,
                contactPoint: kp.snagAnchor,
                hookNormal: kp.snagNormal ?? { x: 0, y: 1, z: 0 },
                lineTangent: kp.snagTangent ?? { x: 1, y: 0, z: 0 },
                hookOffset: 0.03,
                strength: 0.94,
                tangleTightness: 0.85,
              }
            : null;
        const primaryRabPin = Array.isArray(rabiolaPin) ? (rabiolaPin[0] ?? null) : (rabiolaPin as RabiolaSnagPin | null);
        const extraRabPin = Array.isArray(rabiolaPin) && rabiolaPin.length > 1 ? rabiolaPin[1] : null;
        const effectiveBotRabPin =
          primaryRabPin && extraRabPin
            ? [primaryRabPin, extraRabPin]
            : primaryRabPin ?? botObstacleRabPin;
        rw.isPulling = kp.isPulling || Boolean(effectiveBotRabPin);
        rw.solidObstacleResolver = null;
        rw.obstacleResolver = botObsIndex ? botObsIndex.rabiolaResolver : null;
        rabiola.update(
          _tmpV1,
          rw,
          elapsedTime,
          dt,
          surfaceHeightAt,
          effectiveBotRabPin,
          skipVisualUploads,
        );
      }
    }

    // 4. Bot cabresto & continuous line
    _tmpV1.copy(kite.anchors.bridleTop).applyMatrix4(kite.group.matrixWorld);
    _tmpV2.copy(kite.anchors.bridleBottom).applyMatrix4(kite.group.matrixWorld);
    computeLocalBridleKnot(
      kite.anchors.bridleTop,
      kite.anchors.bridleBottom,
      kite.scale,
      _tmpV3,
    ).applyMatrix4(kite.group.matrixWorld);

    if (!skipVisualUploads || resetAll) {
      entry.cabrestoPos[0] = _tmpV1.x;
      entry.cabrestoPos[1] = _tmpV1.y;
      entry.cabrestoPos[2] = _tmpV1.z;
      entry.cabrestoPos[3] = _tmpV3.x;
      entry.cabrestoPos[4] = _tmpV3.y;
      entry.cabrestoPos[5] = _tmpV3.z;
      entry.cabrestoPos[6] = _tmpV2.x;
      entry.cabrestoPos[7] = _tmpV2.y;
      entry.cabrestoPos[8] = _tmpV2.z;
      (entry.cabrestoGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    const exitOrigin = rig.handLineWorld ?? getPlayerReelExitPosition(sim.player);
    if (resetAll) {
      line.resetAt(exitOrigin, _tmpV3, botGuides);
    } else {
      line.setVisible(true);
      const primaryCruzoPin = Array.isArray(cruzoPin) ? (cruzoPin[0] ?? null) : (cruzoPin as LineCruzoPin | null);
      const cruzoPinsList = Array.isArray(cruzoPin)
        ? cruzoPin
        : cruzoPin
          ? [cruzoPin as LineCruzoPin]
          : undefined;
      const lp = this._botLineParamsScratch;
      lp.reelExit = exitOrigin;
      lp.guidePoints = botGuides;
      lp.kiteAttach = _tmpV3;
      lp.connectedToKite = true;
      lp.lineLength = kp.lineLength;
      lp.tension = kp.tension;
      lp.desbiqueActive = kp.desbiqueActive;
      lp.desbiqueSlack = kp.desbiqueSlack;
      lp.desbiquePulse = kp.desbiquePulse;
      lp.isPulling = kp.isPulling;
      lp.letOutSlack = kp.letOutSlack;
      lp.reelVelocity = kp.reelVelocity;
      lp.windX = kp.windX;
      lp.windY = kp.windY;
      lp.windZ = kp.windZ;
      lp.kiteVx = kp.vx;
      lp.kiteVy = kp.vy;
      lp.kiteVz = kp.vz;
      lp.elapsedTime = elapsedTime;
      lp.dt = dt;
      lp.groundHeightFn = surfaceHeightAt;
      lp.boxColliders = boxColliders;
      lp.cylinderColliders = cylinderColliders;
      lp.trees = this.worldTrees;
      lp.powerWireSpans = this.worldPowerWireSpans;
      lp.obstacleIndex = this.getEffectiveObstacleIndex();
      lp.colliderQuery = colliderQuery;
      lp.cruzoPin = primaryCruzoPin;
      lp.cruzoPins = cruzoPinsList;
      lp.slowRetract = false;
      lp.retractSpeedMax = undefined;
      lp.cameraPos = observerPos;
      lp.isBot = true;
      line.update(lp, skipVisualUploads);
    }
    if (line.sim.initialized) {
      const pos = line.sim.positions;
      const count = line.sim.nodeCount;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (let n = entry.lineStartNode; n < count; n++) {
        const idx = n * 3;
        const x = pos[idx];
        const y = pos[idx + 1];
        const z = pos[idx + 2];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      entry.lineMinX = minX;
      entry.lineMaxX = maxX;
      entry.lineMinY = minY;
      entry.lineMaxY = maxY;
      entry.lineMinZ = minZ;
      entry.lineMaxZ = maxZ;
    }
  }

  public dispose(): void {
    for (const b of this.bots) {
      this.scene.remove(b.rig.group);
      b.rig.dispose();
      this.scene.remove(b.kite.group);
      b.kite.dispose();
      if (b.rabiola) {
        this.scene.remove(b.rabiola.group);
        b.rabiola.dispose();
      }
      this.scene.remove(b.line.lineMesh);
      b.line.dispose();
      this.scene.remove(b.cabrestoMesh);
      b.cabrestoGeo.dispose();
      b.cabrestoMat.dispose();
    }
    this.bots = [];
    this.botById.clear();

    for (let i = this.cutKites.length - 1; i >= 0; i--) {
      this.removeCutKiteVisual(i);
    }

    for (let i = 0; i < this.detachedRabiolas.length; i++) {
      this.scene.remove(this.detachedRabiolas[i].rabiola.group);
      this.detachedRabiolas[i].dispose();
    }
    this.detachedRabiolas = [];
    for (let i = 0; i < this.detachedLinePieces.length; i++) {
      this.scene.remove(this.detachedLinePieces[i].lineMesh);
      this.detachedLinePieces[i].dispose();
    }
    this.detachedLinePieces = [];
    this.playerRabiolaPairs.clear();
    this.botRabiolaPairs.clear();
  }
}

export function buildBotConfrontationPlacements(opts: {
  centerX: number;
  centerZ: number;
  count: number;
  intensity: BotCombatIntensity;
  idPrefix?: string;
}): BotPlacementSpec[] {
  const count = Math.max(2, Math.min(4, Math.round(opts.count)));
  const intensity = normalizeBotCombatIntensity(opts.intensity);
  const idPrefix = opts.idPrefix ?? 'bot-test';
  const wind = evaluateWindFieldAt(opts.centerX, opts.centerZ, 0);
  const wLen = Math.hypot(wind.windX, wind.windZ) || 1;
  const wx = wind.windX / wLen;
  const wz = wind.windZ / wLen;
  const perpX = -wz;
  const perpZ = wx;
  const yaw = Math.atan2(-wx, -wz);

  const spacing = count === 2 ? 15 : count === 3 ? 13 : 11;
  const startOffset = -((count - 1) * spacing) / 2;

  const roster: Array<{
    name: string;
    shirtHex: string;
    shortsHex: string;
    capHex: string;
    skinHex: string;
    modelId: KiteModelId;
    presetKey: BotPlacementSpec['presetKey'];
    lineId: string;
    targetLineLength: number;
    silkColor: string;
    rabiolaPalette: string[];
  }> = [
    {
      name: 'Relâmpago (Teste)',
      shirtHex: '#ef4444',
      shortsHex: '#0f172a',
      capHex: '#facc15',
      skinHex: '#c68b5e',
      modelId: 'tradicional',
      presetKey: 'pipao_latao',
      lineId: 'linha-chilena',
      targetLineLength: 92,
      silkColor: '#ef4444',
      rabiolaPalette: ['#ef4444', '#facc15', '#ffffff'],
    },
    {
      name: 'Ciclone (Teste)',
      shirtHex: '#0ea5e9',
      shortsHex: '#1e293b',
      capHex: '#ffffff',
      skinHex: '#8d5a3b',
      modelId: 'tradicional',
      presetKey: 'pipao_latao',
      lineId: 'linha-encerada',
      targetLineLength: 96,
      silkColor: '#0ea5e9',
      rabiolaPalette: ['#0ea5e9', '#ffffff', '#38bdf8'],
    },
    {
      name: 'Corisco (Teste)',
      shirtHex: '#22c55e',
      shortsHex: '#0f172a',
      capHex: '#16a34a',
      skinHex: '#d9a47c',
      modelId: 'raia_veloster',
      presetKey: 'aleatorio',
      lineId: 'linha-chilena',
      targetLineLength: 90,
      silkColor: '#22c55e',
      rabiolaPalette: ['#22c55e', '#facc15', '#0f172a'],
    },
    {
      name: 'Trovão (Teste)',
      shirtHex: '#a855f7',
      shortsHex: '#1e293b',
      capHex: '#f97316',
      skinHex: '#b37a52',
      modelId: 'peixinho',
      presetKey: 'aleatorio',
      lineId: 'linha-pura-55',
      targetLineLength: 98,
      silkColor: '#a855f7',
      rabiolaPalette: ['#a855f7', '#f97316', '#ffffff'],
    },
  ];

  const out: BotPlacementSpec[] = [];
  for (let i = 0; i < count; i++) {
    const r = roster[i % roster.length];
    const lateral = startOffset + i * spacing;
    const x = Math.round((opts.centerX + perpX * lateral) * 100) / 100;
    const z = Math.round((opts.centerZ + perpZ * lateral) * 100) / 100;
    const baseY = surfaceHeightAt(x, z);
    const bundle = generateBotKiteBundle({
      forcedModelId: r.modelId,
      rng: () => ((i * 37 + 17) % 100) / 100,
    });
    bundle.customization.silkBaseColor = r.silkColor;
    out.push({
      id: `${idPrefix}-${i + 1}`,
      name: r.name,
      presetKey: r.presetKey,
      personality: UNIFIED_BOT_PERSONALITY,
      combatIntensity: intensity,
      x,
      baseY,
      z,
      rotationY: yaw,
      modelId: r.modelId,
      kiteName: `${r.modelId === 'tradicional' ? 'Pipão' : 'Pipa'} ${r.name}`,
      lineId: r.lineId,
      targetLineLength: r.targetLineLength,
      shirtHex: r.shirtHex,
      shortsHex: r.shortsHex,
      capHex: r.capHex,
      skinHex: r.skinHex,
      kiteScale: r.presetKey === 'pipao_latao' ? 2.68 : bundle.kiteScale,
      rabiolaPalette: r.rabiolaPalette,
      fixedRabiolaMeters: kiteHasRabiola(r.modelId) ? 56 : 0,
      randomModel: false,
      randomCustomization: false,
      randomRabiola: false,
      customization: bundle.customization,
    });
  }
  return out;
}

export { getPlayerHandPosition, KITE_CATALOG };
