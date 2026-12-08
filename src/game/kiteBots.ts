import * as THREE from 'three';
import {
  cloneCustomization,
  createDefaultCustomizationForModel,
  type KiteCustomizationConfig,
  type KiteModelId,
} from './kiteCustomization';
import {
  buildCustomCarretilha,
  computeReelWoundFillRatio,
  getBotCarretilhaVariantById,
  pickBotCarretilhaVariant,
  type CustomCarretilhaInstance,
} from './botCarretilha';
import { getLineVisualProfile } from './recoveredLine';
import {
  attemptBambooFreeCutKite,
  canRecoverCutKite,
  computeCutLineSegments,
  createCutKiteFromPlayerState,
  createInitialCruzoState,
  createInitialRabiolaSnagState,
  createRabiolaPicotadaPairState,
  CRUZO_CONSTANTS,
  enforceHookedRabiolaConstraints,
  findClosestLineCrossing,
  findLineToKiteBodyCrossing,
  findLineToRabiolaCrossing,
  findNearestGrabbableTrailingLine,
  getCutKiteFaceNormal,
  getHookedKiteAttachWorld,
  getVoadaModelPhysicsProfile,
  measurePolylineSliceLengths,
  RABIOLA_SNAG_CONSTANTS,
  resetCruzoState,
  resetRabiolaSnagState,
  samplePolylineAtParam,
  stepCruzoSystem,
  stepCutKiteGlideFall,
  stepCutKiteLineDrag,
  stepRabiolaPicotadaPair,
  stepRabiolaSnagSystem,
  transferSnagToCutKite,
  type ClosestLineMatch,
  type CruzoContactState,
  type CruzoStepCandidate,
  type CruzoStepResult,
  type CutKiteBambooPokeResult,
  type CutKiteEntityState,
  type CutKiteLineDragResult,
  type GrabbableTrailingLineCandidate,
  type GrabbableTrailingLineMatch,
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
import type { BambooPoleSpec } from './shopCatalog';
import {
  BOT_LINE_THREAD_VISUAL_OPTS,
  computeLocalBridleKnot,
  createDelicateThreadMaterial,
  getPlayerReelExitPosition,
  KitePhysicalLine,
  KiteTrailingLine,
  type LineCruzoPin,
  type LineObstacleContact,
} from './kiteLine';
import { computeLineDuelRates, getLineTypeSpec } from './kiteLineTypes';
import { buildBrazilianKite, type BrazilianKiteInstance } from './kiteModel';
import {
  createInitialKiteState,
  evaluateWindFieldAt,
  getPlayerHandPosition,
  launchKite,
  loseKite,
  stepKitePhysics,
  type KiteControlInput,
  type KitePhysicsState,
} from './kitePhysics';
import {
  DetachedRabiolaEntity,
  KiteRabiola,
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
}

export interface BotAiEnvironment {
  opponents: readonly BotAiOpponentInfo[];
  cruzoOpponentIds?: ReadonlySet<string>;
  rabiolaSnagged?: boolean;
  lineObstacleContact?: LineObstacleContact | null;
}

export const BOT_PERSONALITIES: readonly BotPersonality[] = [
  'agressivo',
  'defensivo',
  'habilidoso',
  'iniciante',
  'estrategico',
];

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
  rabiolaPalette: string[];
  customization: KiteCustomizationConfig;
  personality: BotPersonality;
  aiMode: BotAiMode;
  aiTargetId: string | null;
  aiPhase: BotAiPhase;
  aiTimer: number;
  aiDuration: number;
  aiSeed: number;
  desiredLineLength: number;
  maxLineLength: number;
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
  lastGroundBelowKite?: number;
  lastGroundKiteX?: number;
  lastGroundKiteZ?: number;
  lastPlayerGroundX?: number;
  lastPlayerGroundZ?: number;
  lastPlayerGroundY?: number;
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

const ALL_BOT_MODELS: readonly KiteModelId[] = ['raia', 'peixinho', 'flechinha', 'tradicional'];

const BOT_MODEL_DISPLAY_NAMES: Record<KiteModelId, string> = {
  raia: 'Raia',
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
  const allowRandomModel = !pipaoLatao && placementSpec?.randomModel === true;
  const forcedModelId: KiteModelId | undefined = pipaoLatao
    ? 'tradicional'
    : !placementSpec
    ? prevModelId
    : !allowRandomModel && placementSpec.modelId
    ? placementSpec.modelId
    : undefined;

  const bundle = generateBotKiteBundle({
    spec: placementSpec,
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

    const bundle = generateBotKiteBundle({
      spec,
      usedSignatures,
      rng,
    });
    const resolvedModelId = bundle.modelId;
    const pipaoLatao = isPipaoLataoBot(spec);

    const kite = createInitialKiteState(player);
    kite.mode = 'stowed';
    kite.lineLength = 10.5;
    kite.targetLineLength = 10.5;
    kite.desbiqueSide = idx % 2 === 0 ? 1 : -1;

    const maxLineLength = rollBotMaxLineLength(rng);
    const desiredLineLength = Math.min(
      maxLineLength,
      Math.max(45, spec.targetLineLength ?? (pipaoLatao ? 145 : 95)),
    );
    const lineId = spec.lineId ?? bundle.lineId ?? pickBotLineId(rng);
    const rabiolaMeters = bundle.rabiolaMeters;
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
      placementSpec: spec,
      player,
      kite,
      modelId: resolvedModelId,
      kiteName: resolvePlacementKiteName(spec, resolvedModelId),
      kiteScale: bundle.kiteScale,
      lineId,
      rabiolaMeters,
      rabiolaPalette: [...bundle.rabiolaPalette],
      customization: bundle.customization,
      aiPhase: idx % 2 === 0 ? 'puxao_sweep' : 'desbique_calm',
      personality: spec.personality ?? BOT_PERSONALITIES[(hash + idx) % BOT_PERSONALITIES.length],
      aiMode: 'patrol',
      aiTargetId: null,
      aiTimer: (idx * 0.41) % 1.2,
      aiDuration: 1.3 + ((hash % 7) * 0.25),
      aiSeed: (idx + 1) * 1.73 + (hash % 17) * 0.19,
      desiredLineLength,
      maxLineLength,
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
      rabiolaPalette: [...bundle.rabiolaPalette],
      customization: bundle.customization,
      aiPhase: idx % 2 === 0 ? 'desbique_calm' : 'desbique_aim',
      personality: BOT_PERSONALITIES[idx % BOT_PERSONALITIES.length],
      aiMode: 'patrol',
      aiTargetId: null,
      aiTimer: 0,
      aiDuration: 1.4 + (idx % 5) * 0.45,
      aiSeed: (idx + 1) * 1.73,
      desiredLineLength: Math.min(maxLineLength, preset.targetLineLength),
      maxLineLength,
      spinSign: idx % 2 === 0 ? 1 : -1,
      walkPhase: idx * 1.4,
      cutCooldown: 0,
      cutReactionTimer: 0,
      picotadaReactionTimer: 0,
      kiteSerial: 1,
      region: preset.region ?? 'bairro',
      carretilhaVariantId: pickBotCarretilhaVariant(rng).id,
    };

    // Pre-step 60 ticks so bot kites start aloft naturally at varied heights & positions
    for (let i = 0; i < 60; i++) {
      stepBotSim(sim, i * 0.03, 0.03, false, surfaceHeightAt, [], rng);
    }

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
      sim.cutCooldown = Math.max(0, sim.cutCooldown - dt);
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
      sim.rabiolaPalette = [...nextSpec.rabiolaPalette];
      sim.customization = cloneCustomization(nextSpec.customization);
      sim.kiteSerial += 1;
      sim.maxLineLength = rollBotMaxLineLength(rng);
      sim.desiredLineLength = Math.min(
        sim.maxLineLength,
        110 + rng() * Math.min(260, Math.max(40, sim.maxLineLength - 110)),
      );
      sim.cutReactionTimer = 0;
      sim.picotadaReactionTimer = 0;
      sim.aiMode = 'patrol';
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
  const targetX = sim.homeX + Math.sin(sim.walkPhase) * swayAmpX;
  const targetZ = sim.homeZ + Math.cos(sim.walkPhase * 0.7) * swayAmpZ;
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
  const clearanceAboveGround = sim.kite.y - groundBelowKite;
  const horizDistFromBot = Math.max(4, Math.hypot(sim.kite.x - sim.player.x, sim.kite.z - sim.player.z));
  const altAboveBot = sim.kite.y - sim.player.y;
  const tooLowAngle = altAboveBot < horizDistFromBot * 0.23;
  const tooLowGround =
    clearanceAboveGround < 6.5 || (clearanceAboveGround < 11.5 && sim.kite.bicoDirY < -0.04);
  const lowSafety = tooLowGround || tooLowAngle;
  const tooOverhead = altAboveBot > horizDistFromBot * 1.48 && horizDistFromBot > 6.5;

  // True physical instability & branch snag detection
  const absBicoAngle = Math.abs(sim.kite.bicoAngle);
  const bicoUpright = absBicoAngle < 0.72;
  const isInvertedOrDiving =
    sim.kite.bicoDirY < -0.22 || absBicoAngle > 1.72 || Math.abs(sim.kite.bicoAngVel) > 6.4;
  const isStalling =
    sim.kite.tension < 0.06 &&
    sim.kite.vy < -1.4 &&
    clearanceAboveGround < 14.0 &&
    altAboveBot > 5.0;
  const lineBranchSnagged = Boolean(env?.lineObstacleContact?.snagged);

  const windSpd = Math.hypot(sim.kite.windX, sim.kite.windZ);
  const strongGust = windSpd > 9.4;
  const weakWind = windSpd < 5.4;

  const myLineSpec = getLineTypeSpec(sim.lineId);
  const engageRadius =
    sim.personality === 'agressivo'
      ? 145
      : sim.personality === 'estrategico'
      ? 135
      : sim.personality === 'habilidoso'
      ? 125
      : sim.personality === 'oportunista'
      ? 105
      : sim.personality === 'defensivo'
      ? 85
      : 65; // iniciante

  let chosenOpponent: BotAiOpponentInfo | null = null;
  let chosenScore = -Infinity;
  let chosenDist = engageRadius;
  let cruzoOpponent: BotAiOpponentInfo | null = null;

  if (env && env.opponents.length > 0) {
    for (let i = 0; i < env.opponents.length; i++) {
      const opp = env.opponents[i];
      if (opp.id === sim.id) continue;
      if (opp.inCruzoWithMe || (env.cruzoOpponentIds !== undefined && env.cruzoOpponentIds.has(opp.id))) {
        cruzoOpponent = opp;
      }
      const d = Math.hypot(
        opp.kiteX - sim.kite.x,
        opp.kiteY - sim.kite.y,
        opp.kiteZ - sim.kite.z,
      );
      if (d > engageRadius) continue;

      if (sim.personality === 'estrategico') {
        const oppSpec = getLineTypeSpec(opp.lineId);
        const powerAdvantage = (myLineSpec.cutPower - oppSpec.cutPower) * 18;
        const slackBonus = !opp.isPulling && opp.tension < 0.35 ? 16 : -6;
        const altAdvantage = sim.kite.y > opp.kiteY ? 8 : -4;
        const score = (engageRadius - d) + powerAdvantage + slackBonus + altAdvantage;
        if (score > chosenScore) {
          chosenScore = score;
          chosenDist = d;
          chosenOpponent = opp;
        }
      } else if (d < chosenDist) {
        chosenDist = d;
        chosenOpponent = opp;
      }
    }
  }

  const activeTarget = cruzoOpponent ?? chosenOpponent;
  const oppLineSpec = activeTarget ? getLineTypeSpec(activeTarget.lineId) : null;
  const outmatched = Boolean(
    oppLineSpec && oppLineSpec.cutPower > myLineSpec.cutPower * 1.28,
  );
  const strategicOpeningReady =
    sim.personality !== 'estrategico' ||
    cruzoOpponent !== null ||
    chosenScore >= 26 ||
    Boolean(activeTarget && !activeTarget.isPulling && activeTarget.tension < 0.36);

  const isThreatened = Boolean(
    env?.rabiolaSnagged ||
      sim.picotadaReactionTimer > 0.25 ||
      (cruzoOpponent &&
        (sim.personality === 'defensivo' ||
          sim.personality === 'iniciante' ||
          (sim.personality === 'estrategico' && outmatched))) ||
      (activeTarget &&
        chosenDist < 22 &&
        (sim.personality === 'defensivo' ||
          (outmatched && activeTarget.isPulling && sim.kite.tension < 0.28))),
  );

  let isPulling = false;
  let isSpinning = false;
  let reelInSteps = 0;
  let letOutSteps = 0;

  sim.kite.maxLineLength = sim.maxLineLength;
  sim.desiredLineLength = Math.min(sim.maxLineLength, Math.max(45, sim.desiredLineLength));

  if (lowSafety || isInvertedOrDiving || isStalling || lineBranchSnagged) {
    // True physics recovery: steer bico upright, restore line tension & climb/clear branches
    sim.aiMode = 'reeling_recover';
    sim.aiTargetId = null;
    const isBeginner = sim.personality === 'iniciante';
    const uprightThreshold = isBeginner ? 0.38 : 0.62;
    const isClimbingFresh = sim.kite.lineLength < Math.min(28, sim.desiredLineLength * 0.5);
    const climbPulse = Math.sin(elapsedTime * (isBeginner ? 1.9 : 2.6) + sim.aiSeed) > -0.15;

    if (absBicoAngle > uprightThreshold || sim.kite.bicoDirY < -0.15) {
      // Turn bico cleanly back upward toward vertical/gentle diagonal
      sim.kite.desbiqueSide = sim.kite.bicoAngle >= 0 ? -1 : 1;
      isSpinning = true;
      isPulling = false;
    } else {
      isSpinning = false;
      isPulling = bicoUpright && !tooOverhead && (!isClimbingFresh || climbPulse);
    }

    if (lineBranchSnagged) {
      if (bicoUpright && sim.kite.tension > 0.45) {
        letOutSteps = dt * 1.6;
      } else {
        reelInSteps = dt * 0.9;
      }
    } else if (
      (isStalling && sim.kite.lineLength > 18) ||
      (altAboveBot < 4.5 && sim.kite.lineLength > 26)
    ) {
      reelInSteps = dt * (isStalling ? 1.55 : 1.15);
    } else if (
      bicoUpright &&
      sim.kite.lineLength < Math.min(sim.maxLineLength, sim.desiredLineLength) - 1.5
    ) {
      letOutSteps = dt * (strongGust ? 2.8 : 2.1);
    }
  } else if (isThreatened && activeTarget) {
    // Defense: escape unfavorable cruzo / aggressive opponent by dropping slack or banking cleanly away
    sim.aiMode = 'defending_evade';
    sim.aiTargetId = activeTarget.id;

    let evX = sim.kite.x - activeTarget.kiteX;
    let evY = 1.9 + Math.max(0, sim.kite.y - activeTarget.kiteY) * 0.25;
    let evZ = sim.kite.z - activeTarget.kiteZ;
    const evLen = Math.hypot(evX, evY, evZ) || 1;
    evX /= evLen;
    evY /= evLen;
    evZ /= evLen;

    const align =
      sim.kite.bicoDirX * evX + sim.kite.bicoDirY * evY + sim.kite.bicoDirZ * evZ;
    const oppCuttingHard = Boolean(cruzoOpponent && activeTarget.isPulling && activeTarget.tension > 0.55);
    const evadePulse = Math.sin(elapsedTime * 3.8 + sim.aiSeed);

    if (oppCuttingHard && evadePulse < 0.25) {
      // Tactical largada: dump tension & feed line rapidly to slip out of opponent's saw
      isPulling = false;
      isSpinning = absBicoAngle < 0.55;
      sim.kite.desbiqueSide = evX >= 0 ? 1 : -1;
      letOutSteps = dt * 3.8;
    } else if ((align > 0.48 || evadePulse > 0.35) && !tooOverhead && absBicoAngle < 1.15) {
      isPulling = true;
      isSpinning = false;
    } else {
      isPulling = false;
      isSpinning = absBicoAngle < 1.05;
      sim.kite.desbiqueSide = evX >= 0 ? 1 : -1;
    }

    if (sim.personality === 'defensivo' && sim.kite.lineLength > 42 && !oppCuttingHard) {
      reelInSteps = dt * 2.1;
    } else if (sim.kite.lineLength < sim.maxLineLength - 2) {
      letOutSteps = Math.max(letOutSteps, dt * (strongGust ? 3.2 : 2.5));
    }
  } else if (
    activeTarget &&
    strategicOpeningReady &&
    (sim.personality === 'agressivo' ||
      sim.personality === 'habilidoso' ||
      sim.personality === 'estrategico' ||
      (sim.personality === 'oportunista' && (chosenDist < 95 || cruzoOpponent !== null)) ||
      (sim.personality === 'iniciante' && cruzoOpponent !== null))
  ) {
    // Active Opponent Seeking & Cruzo Cutting: lateral tenteios, line depth matching & saw puxões
    sim.aiTargetId = activeTarget.id;
    const inActiveDuel = Boolean(cruzoOpponent) || chosenDist < 12.5;
    sim.aiMode = inActiveDuel ? 'attacking_cruzo' : 'hunting_cruzo';

    const leadT =
      sim.personality === 'habilidoso' || sim.personality === 'estrategico'
        ? inActiveDuel
          ? 0.22
          : 0.62
        : inActiveDuel
          ? 0.28
          : 0.48;
    const sweepAmp = inActiveDuel ? 2.4 : 8.5;
    const sweepFreq = inActiveDuel ? 3.4 : 1.55;
    const crossSweep = Math.sin(elapsedTime * sweepFreq + sim.aiSeed) * sweepAmp;
    const oppRightX = -(activeTarget.kiteZ - sim.player.z);
    const oppRightZ = activeTarget.kiteX - sim.player.x;
    const oppRLen = Math.hypot(oppRightX, oppRightZ) || 1;

    const aimX = activeTarget.kiteX + activeTarget.kiteVx * leadT + (oppRightX / oppRLen) * crossSweep;
    const aimY =
      activeTarget.kiteY +
      activeTarget.kiteVy * leadT -
      (inActiveDuel ? 0.9 : 0.25);
    const aimZ = activeTarget.kiteZ + activeTarget.kiteVz * leadT + (oppRightZ / oppRLen) * crossSweep;

    let toAimX = aimX - sim.kite.x;
    let toAimY = aimY - sim.kite.y;
    let toAimZ = aimZ - sim.kite.z;
    const toAimLen = Math.hypot(toAimX, toAimY, toAimZ) || 1;
    toAimX /= toAimLen;
    toAimY /= toAimLen;
    toAimZ /= toAimLen;

    const align =
      sim.kite.bicoDirX * toAimX +
      sim.kite.bicoDirY * toAimY +
      sim.kite.bicoDirZ * toAimZ;

    if (inActiveDuel) {
      // True cruzo cutting cadence: mix hard diagonal saw pulls with brief largadas (never overhead lock)
      const cadence =
        sim.personality === 'habilidoso'
          ? 3.8
          : sim.personality === 'agressivo'
            ? 3.4
            : sim.personality === 'estrategico'
              ? 3.1
              : 2.6;
      const duelWave = Math.sin(elapsedTime * cadence + sim.aiSeed);
      const pullBias = sim.personality === 'agressivo' ? -0.22 : -0.05;
      if (tooOverhead) {
        isPulling = false;
        isSpinning = absBicoAngle < 0.85;
        sim.kite.desbiqueSide = duelWave >= 0 ? 1 : -1;
        letOutSteps = dt * 3.4;
      } else if ((align > 0.34 || duelWave > pullBias) && absBicoAngle < 1.15) {
        // Hold diagonal pull only if kite has real tilt or genuine crossing alignment
        isPulling = absBicoAngle > 0.24 || align > 0.58;
        isSpinning = !isPulling;
        if (isSpinning) {
          sim.kite.desbiqueSide = duelWave >= 0 ? 1 : -1;
        }
      } else {
        // Brief largada / bico re-angle between pulls
        isPulling = false;
        isSpinning = absBicoAngle < 1.05;
        sim.kite.desbiqueSide = duelWave >= -0.3 ? 1 : -1;
        if (duelWave < -0.45 && sim.kite.lineLength < sim.maxLineLength - 3) {
          letOutSteps = dt * 2.6;
        }
      }
    } else {
      // Hunting crossing approach: tilt diagonally across opponent's line & execute sweeping puxões
      const crossSide =
        sim.kite.bicoDirZ * toAimX - sim.kite.bicoDirX * toAimZ >= 0 ? 1 : -1;
      const huntCycle = Math.sin(elapsedTime * 2.1 + sim.aiSeed);
      if (tooOverhead) {
        isPulling = false;
        isSpinning = absBicoAngle < 0.85;
        sim.kite.desbiqueSide = crossSide;
        letOutSteps = dt * 3.6;
      } else if (align > 0.48 && absBicoAngle > 0.3 && absBicoAngle < 1.18 && huntCycle > -0.2) {
        isPulling = true;
        isSpinning = false;
      } else {
        isPulling = false;
        isSpinning = absBicoAngle < 1.02 || align < 0.35;
        sim.kite.desbiqueSide = crossSide;
      }
    }

    // Match opponent line depth dynamically so lines physically reach & cross in 3D space
    const targetDepth = Math.min(
      sim.maxLineLength,
      Math.max(42, activeTarget.lineLength * (1.02 + Math.sin(elapsedTime * 0.65 + sim.aiSeed) * 0.06)),
    );
    const depthSpeed = sim.personality === 'agressivo' || sim.personality === 'habilidoso' ? 3.4 : 2.6;
    if (sim.kite.lineLength < targetDepth - 3.5) {
      letOutSteps = Math.max(letOutSteps, dt * depthSpeed);
    } else if (sim.kite.lineLength > targetDepth + 4.0) {
      reelInSteps = dt * (depthSpeed * 0.82);
    }
  } else {
    // Autonomous Experienced Pipeiro Patrol: Descarregar linha, Tenteios laterais e Puxões estratégicos
    sim.aiMode = 'patrol';
    sim.aiTargetId = null;

    if (sim.personality === 'iniciante') {
      // Beginner preserves reactionDelayTimer lag while flying at natural elevation
      sim.reactionDelayTimer = (sim.reactionDelayTimer ?? 0) - dt;
      if ((sim.reactionDelayTimer ?? 0) <= 0 || sim.cachedDecisionPull === undefined) {
        sim.reactionDelayTimer = 0.38 + Math.abs(Math.sin(elapsedTime * 1.1 + sim.aiSeed)) * 0.24;
        const wobble = Math.sin(elapsedTime * 1.9 + sim.aiSeed);
        sim.cachedDecisionPull = !tooOverhead && wobble > 0.26 && absBicoAngle > 0.28 && absBicoAngle < 0.92;
        sim.cachedDecisionSpin = !sim.cachedDecisionPull && Math.abs(wobble) < 0.72 && absBicoAngle < 0.85;
        sim.cachedDecisionSide = wobble >= 0 ? 1 : -1;
      }
      isPulling = Boolean(sim.cachedDecisionPull) && !tooOverhead && absBicoAngle < 0.96;
      isSpinning = Boolean(sim.cachedDecisionSpin) && absBicoAngle < 0.88;
      if (isSpinning && sim.cachedDecisionSide) {
        sim.kite.desbiqueSide = sim.cachedDecisionSide;
      }
      if (sim.kite.lineLength < sim.desiredLineLength - 3) {
        letOutSteps = dt * (weakWind ? 1.4 : 2.4);
      } else if (sim.kite.lineLength > sim.desiredLineLength + 4) {
        reelInSteps = dt * 1.4;
      }
    } else {
      // Experienced human pipeiro maneuvers: descarregar, tenteio_carve, puxao_diagonal, largada
      const maneuver = sim.aiManeuver ?? 'descarregar';
      const manT = sim.aiManeuverTimer ?? 0;
      const manDur = Math.max(0.4, sim.aiManeuverDuration ?? 1.8);
      const frac = Math.min(1, manT / manDur);
      const dirSign: -1 | 1 = sim.tenteioDir ?? 1;

      // Zenith anti-overhead correction: whenever kite drifts too steeply overhead, release tension,
      // tilt diagonally and let out line so wind lays it comfortably into the sky window
      if (tooOverhead) {
        sim.aiPhase = 'desbique_aim';
        isPulling = false;
        const targetSlope = dirSign * 0.78;
        const err = targetSlope - sim.kite.bicoAngle;
        isSpinning = Math.abs(err) > 0.14 && absBicoAngle < 1.05;
        if (isSpinning) sim.kite.desbiqueSide = err >= 0 ? 1 : -1;
        if (sim.kite.lineLength < sim.maxLineLength - 2) {
          letOutSteps = dt * 3.8;
        }
      } else if (maneuver === 'descarregar') {
        // Descarregar linha: release tension cleanly, steer slight banking curves, let wind carry kite far out
        sim.aiPhase = 'desbique_calm';
        const targetAngle = dirSign * (0.42 + 0.18 * Math.sin(frac * Math.PI * 2));
        const err = targetAngle - sim.kite.bicoAngle;
        isPulling = false;
        isSpinning = Math.abs(err) > 0.16 && absBicoAngle < 0.86;
        if (isSpinning) sim.kite.desbiqueSide = err >= 0 ? 1 : -1;

        const targetDescarrega = Math.min(
          sim.maxLineLength,
          Math.max(sim.desiredLineLength, sim.kite.lineLength + 14),
        );
        if (sim.kite.lineLength < targetDescarrega - 1) {
          letOutSteps = dt * (strongGust ? 3.9 : 3.0);
        }
      } else if (maneuver === 'tenteio_carve') {
        // Tenteio lateral: alternate left/right bico tilt and crisp socadinhas (never vertical overhead spam)
        const targetTilt = sim.aiTargetBicoAngle ?? dirSign * 0.72;
        const err = targetTilt - sim.kite.bicoAngle;
        const subPhase = (manT * 1.45) % 1; // 0..0.45 spin/carve into tilt, 0.45..0.78 crisp diagonal pull, 0.78..1.0 release glide
        if (subPhase >= 0.44 && subPhase <= 0.78 && absBicoAngle >= 0.38 && absBicoAngle <= 1.18) {
          sim.aiPhase = 'puxao_sweep';
          isPulling = true;
          isSpinning = false;
        } else {
          sim.aiPhase = 'desbique_aim';
          isPulling = false;
          isSpinning = Math.abs(err) > 0.14 && absBicoAngle < 1.08;
          if (isSpinning) {
            sim.kite.desbiqueSide = err >= 0 ? 1 : -1;
          }
          if (sim.kite.lineLength < sim.desiredLineLength - 2) {
            letOutSteps = dt * 2.2;
          }
        }
      } else if (maneuver === 'puxao_diagonal') {
        // Strong strategic diagonal pull: establish clear diagonal bico angle first, then sustain puxão
        const targetTilt = sim.aiTargetBicoAngle ?? dirSign * 0.68;
        const err = targetTilt - sim.kite.bicoAngle;
        if (absBicoAngle < 0.42) {
          sim.aiPhase = 'desbique_aim';
          isPulling = false;
          isSpinning = true;
          sim.kite.desbiqueSide = err >= 0 ? 1 : -1;
        } else if (frac < 0.76 && absBicoAngle < 1.18) {
          sim.aiPhase = 'puxao_sweep';
          isPulling = true;
          isSpinning = false;
        } else {
          sim.aiPhase = 'desbique_calm';
          isPulling = false;
          isSpinning = false;
        }
        if (sim.kite.lineLength > sim.desiredLineLength + 12) {
          reelInSteps = dt * 1.5;
        } else if (sim.kite.lineLength < sim.desiredLineLength - 6 && !isPulling) {
          letOutSteps = dt * 2.1;
        }
      } else {
        // Largada: release tension smoothly and feed slack downwind / reel gently if way beyond target
        sim.aiPhase = sim.kite.lineLength > sim.desiredLineLength + 8 ? 'reeling' : 'desbique_calm';
        isPulling = false;
        const driftTilt = dirSign * 0.46;
        const err = driftTilt - sim.kite.bicoAngle;
        isSpinning = Math.abs(err) > 0.18 && absBicoAngle < 0.82;
        if (isSpinning) sim.kite.desbiqueSide = err >= 0 ? 1 : -1;

        if (sim.kite.lineLength > sim.desiredLineLength + 10) {
          reelInSteps = dt * 1.85;
        } else if (sim.kite.lineLength < Math.min(sim.maxLineLength, sim.desiredLineLength + 18)) {
          letOutSteps = dt * (strongGust ? 3.8 : 2.9);
        }
      }
    }
  }

  // Wind-gust line relief: if kite pulls near maximum tension under gusty wind while not dueling, feed brief slack
  if (
    strongGust &&
    sim.aiMode === 'patrol' &&
    sim.kite.tension > 0.84 &&
    sim.kite.lineLength < sim.maxLineLength - 2
  ) {
    letOutSteps = Math.max(letOutSteps, dt * 2.1);
  }

  const ctrl: KiteControlInput = {
    isPulling,
    isSpinning,
    reelInSteps,
    letOutSteps,
    lineObstacleContact: env?.lineObstacleContact ?? null,
  };

  stepKitePhysics(sim.kite, sim.player, ctrl, elapsedTime, dt, groundHeightFn);
}

/**
 * Transitions a bot into cut state and creates an independent CutKiteEntityState
 * for natural slow gliding fall and recovery/aparo.
 */
export function severBotKite(sim: BotSimState, cutSeq: number): CutKiteEntityState {
  const cutId = `cut-${sim.id}-${sim.kiteSerial}-${cutSeq}`;
  const initSpeed = Math.hypot(sim.kite.vx, sim.kite.vy, sim.kite.vz);
  const invSpd = initSpeed > 1e-4 ? 1 / initSpeed : 1;
  const lineColorHex = getLineTypeSpec(sim.lineId).colorHex;
  const cutKite: CutKiteEntityState = {
    cutId,
    botId: sim.id,
    botName: sim.name,
    modelId: sim.modelId,
    kiteName: sim.kiteName,
    customization: cloneCustomization(sim.customization),
    rabiolaMeters: kiteHasRabiola(sim.modelId) ? sim.rabiolaMeters : 0,
    rabiolaPalette: [...sim.rabiolaPalette],
    kiteScale: sim.kiteScale,
    lineId: sim.lineId,
    lineColorHex,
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
  };

  loseKite(sim.kite);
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
}

export interface BotVsBotCruzoParticipant {
  botId: string;
  lineId: string;
  kite: KitePhysicsState;
  linePositions: Float32Array;
  startNode: number;
  nodeCount: number;
}

export interface BotVsBotCruzoStepResult {
  active: boolean;
  pinA: LineCruzoPin | null;
  pinB: LineCruzoPin | null;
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
    pair.hasPrevContact = false;
    return inactive;
  }

  const m = findClosestLineCrossing(
    botA.linePositions,
    botA.startNode,
    botA.nodeCount,
    botB.linePositions,
    botB.startNode,
    botB.nodeCount,
    CRUZO_CONSTANTS.breakDistanceM,
  );
  if (!m || m.dist > CRUZO_CONSTANTS.breakDistanceM) {
    pair.damageToA = 0;
    pair.damageToB = 0;
    pair.hasPrevContact = false;
    return inactive;
  }

  // Need initial tight engage distance before pair activates
  if (!pair.hasPrevContact && m.dist > CRUZO_CONSTANTS.engageDistanceM) {
    return inactive;
  }

  const paramBlend = 1 - Math.exp(-14 * dt);
  pair.sA += (m.paramA - pair.sA) * paramBlend;
  pair.sB += (m.paramB - pair.sB) * paramBlend;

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
    hookOffset: Math.max(0.03, Math.min(0.22, (1 - weightA) * 0.22 + 0.04)),
    strength: 0.9,
  };
  const pinB: LineCruzoPin = {
    paramU: pair.sB,
    contactPoint: { ...pair.contactPoint },
    hookNormal: { ...pair.hookNormalB },
    hookOffset: Math.max(0.03, Math.min(0.22, weightA * 0.22 + 0.04)),
    strength: 0.9,
  };

  // Physical snag coupling between both bots
  const snagFactor = Math.max(0.2, Math.min(1.0, 1 - m.dist / CRUZO_CONSTANTS.breakDistanceM));
  botA.kite.vx *= Math.exp(-(1.5 + tB * 1.3) * snagFactor * dt);
  botA.kite.vz *= Math.exp(-(1.5 + tB * 1.3) * snagFactor * dt);
  botB.kite.vx *= Math.exp(-(1.5 + tA * 1.3) * snagFactor * dt);
  botB.kite.vz *= Math.exp(-(1.5 + tA * 1.3) * snagFactor * dt);

  const hasValidContact = m.dist <= CRUZO_CONSTANTS.contactDistanceM;
  const hasValidContest =
    botA.kite.isPulling ||
    botB.kite.isPulling ||
    (pair.relativeSlideSpeed >= 0.42 &&
      botA.kite.tension >= 0.2 &&
      botB.kite.tension >= 0.2);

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
    });
    pair.damageToB = Math.min(1, pair.damageToB + rates.botDamagePerSec * dt);
    pair.damageToA = Math.min(1, pair.damageToA + rates.playerDamagePerSec * dt);
  } else {
    pair.damageToA = Math.max(0, pair.damageToA - dt * 0.25);
    pair.damageToB = Math.max(0, pair.damageToB - dt * 0.25);
  }

  if (hasValidContact && hasValidContest && pair.damageToB >= 1.0) {
    const cutParam = pair.sB;
    pair.damageToA = 0;
    pair.damageToB = 0;
    pair.hasPrevContact = false;
    return {
      active: false,
      pinA: null,
      pinB: null,
      loserBotId: botB.botId,
      winnerBotId: botA.botId,
      cutParamLoser: cutParam,
    };
  }
  if (hasValidContact && hasValidContest && pair.damageToA >= 1.0) {
    const cutParam = pair.sA;
    pair.damageToA = 0;
    pair.damageToB = 0;
    pair.hasPrevContact = false;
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
  attachMode: 'rabiola' | 'kite_body';
  localAttachOffset: Vec3;
  contactPoint: Vec3;
  elapsedSec: number;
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
}

/**
 * Steps Bot Aparo against an uncollected airborne CutKiteEntityState:
 * When a flying bot's line intercepts the voada kite's rabiola (or frame),
 * the bot hooks and slowly reels/tows the cut kite in until capturing it.
 */
export function stepBotVsCutKiteAparo(
  link: BotCutAparoLinkState | null,
  cut: CutKiteEntityState,
  cutRabiolaPositions: Float32Array,
  cutRabiolaCount: number,
  bots: readonly BotCutAparoCandidate[],
  dt: number,
  groundHeightFn: (x: number, z: number) => number,
): { link: BotCutAparoLinkState | null; result: BotCutAparoStepResult } {
  const empty: BotCutAparoStepResult = {
    hooked: false,
    capturedByBotId: null,
    botPin: null,
    rabiolaPin: null,
  };
  if (cut.collected || cut.hasLanded || cut.hookedToPlayer || dt <= 0) {
    cut.hookedToBotId = null;
    return { link: null, result: empty };
  }

  let activeLink = link;
  let holder: BotCutAparoCandidate | undefined;

  if (activeLink && activeLink.cutId === cut.cutId) {
    holder = bots.find((b) => b.botId === activeLink!.botId && b.botKite.mode === 'flying');
    if (!holder) {
      cut.hookedToBotId = null;
      activeLink = null;
    }
  } else {
    activeLink = null;
  }

  if (!activeLink) {
    let bestMatch: ClosestLineMatch | null = null;
    let bestHolder: BotCutAparoCandidate | null = null;
    let bestAttachMode: 'rabiola' | 'kite_body' = 'rabiola';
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
      if (Math.hypot(cut.x - nearX, cut.z - nearZ) > 32) continue;

      if (cutRabiolaCount >= 4) {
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

      const bodyM = findLineToKiteBodyCrossing(
        b.linePositions,
        b.startNode,
        b.nodeCount,
        cut,
        cut.yaw,
        cut.pitch,
        cut.roll,
        1.05,
      );
      if (bodyM && bodyM.dist <= 1.05 && (!bestMatch || bodyM.dist < bestMatch.dist)) {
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
    };
    holder = bestHolder;
  }

  if (!holder || !activeLink) {
    cut.hookedToBotId = null;
    return { link: null, result: empty };
  }

  cut.hookedToBotId = holder.botId;
  activeLink.elapsedSec += dt;

  // Move contact knot smoothly along bot's line as the bot reels in the hooked kite
  activeLink.sLine = Math.max(0.08, activeLink.sLine - dt * 0.14);
  const sample = samplePolylineAtParam(
    holder.linePositions,
    holder.startNode,
    holder.nodeCount,
    activeLink.sLine,
  );
  activeLink.contactPoint = sample.point;

  // Gently tow the cut kite toward the moving knot on the bot's line
  const attachWorld = getHookedKiteAttachWorld(
    cut,
    cut.yaw,
    cut.pitch,
    cut.roll,
    activeLink.attachMode,
    activeLink.localAttachOffset,
  );
  const dx = sample.point.x - attachWorld.x;
  const dy = sample.point.y - attachWorld.y;
  const dz = sample.point.z - attachWorld.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 0.25) {
    const pullFactor = Math.min(1, dt * 4.5);
    cut.x += dx * pullFactor;
    cut.y = Math.max(groundHeightFn(cut.x, cut.z) + 0.5, cut.y + dy * pullFactor);
    cut.z += dz * pullFactor;
  }
  cut.vx *= Math.exp(-3.2 * dt);
  cut.vz *= Math.exp(-3.2 * dt);
  cut.roll += dt * 1.4;

  const botDist = Math.hypot(cut.x - holder.botPos.x, cut.z - holder.botPos.z);
  if (activeLink.elapsedSec >= 3.2 || (botDist < 4.5 && activeLink.elapsedSec >= 1.1)) {
    cut.collected = true;
    cut.hookedToBotId = null;
    return {
      link: null,
      result: {
        hooked: false,
        capturedByBotId: holder.botId,
        botPin: null,
        rabiolaPin: null,
      },
    };
  }

  const botPin: LineCruzoPin = {
    paramU: activeLink.sLine,
    contactPoint: { ...activeLink.contactPoint },
    hookNormal: { x: 0, y: -1, z: 0 },
    hookOffset: 0.08,
    strength: 0.68,
    softBend: true,
  };
  const rabiolaPin: RabiolaSnagPin | null =
    activeLink.attachMode === 'rabiola'
      ? {
          paramU: activeLink.sRabiola,
          contactPoint: { ...activeLink.contactPoint },
          hookNormal: { x: 0, y: 1, z: 0 },
          hookOffset: 0.1,
          strength: 0.92,
          lineTangent: sample.tangent,
          tangleTightness: 0.65,
        }
      : null;

  return {
    link: activeLink,
    result: {
      hooked: true,
      capturedByBotId: null,
      botPin,
      rabiolaPin,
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
  handLineLocal: THREE.Vector3;
  handLineWorld: THREE.Vector3;
  spoolWorld: THREE.Vector3;
  cupLipWorld: THREE.Vector3;
  dispose: () => void;
}

function buildBotCharacterRig(sim: BotSimState): BotCharacterRig {
  const group = new THREE.Group();
  group.name = `bot_char_${sim.id}`;
  const disposables: Array<{ dispose: () => void }> = [];

  const skinMat = new THREE.MeshStandardMaterial({ color: sim.skinHex, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: sim.shirtHex, roughness: 0.65 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: sim.shortsHex, roughness: 0.78 });
  const capMat = new THREE.MeshStandardMaterial({ color: sim.capHex, roughness: 0.58 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  disposables.push(skinMat, shirtMat, shortsMat, capMat, shoeMat);

  const legGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.44, 8);
  const shortLegGeo = new THREE.CylinderGeometry(0.088, 0.082, 0.28, 8);
  const shoeGeo = new THREE.BoxGeometry(0.11, 0.07, 0.2);
  disposables.push(legGeo, shortLegGeo, shoeGeo);

  for (const side of [-1, 1]) {
    const lx = side * 0.11;
    const shin = new THREE.Mesh(legGeo, skinMat);
    shin.position.set(lx, 0.28, 0);
    group.add(shin);

    const thigh = new THREE.Mesh(shortLegGeo, shortsMat);
    thigh.position.set(lx, 0.62, 0);
    group.add(thigh);

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(lx, 0.04, -0.03);
    group.add(shoe);
  }

  const pelvisGeo = new THREE.BoxGeometry(0.32, 0.16, 0.2);
  const torsoGeo = new THREE.BoxGeometry(0.38, 0.48, 0.22);
  disposables.push(pelvisGeo, torsoGeo);
  const pelvis = new THREE.Mesh(pelvisGeo, shortsMat);
  pelvis.position.set(0, 0.8, 0);
  group.add(pelvis);

  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.position.set(0, 1.12, 0);
  group.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.44, 0);
  const headGeo = new THREE.SphereGeometry(0.14, 12, 10);
  const capCrownGeo = new THREE.SphereGeometry(0.148, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const capBrimGeo = new THREE.BoxGeometry(0.22, 0.025, 0.16);
  disposables.push(headGeo, capCrownGeo, capBrimGeo);

  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.08;
  headGroup.add(head);

  const crown = new THREE.Mesh(capCrownGeo, capMat);
  crown.position.y = 0.095;
  headGroup.add(crown);

  const brim = new THREE.Mesh(capBrimGeo, capMat);
  brim.position.set(0, 0.12, -0.13);
  brim.rotation.x = -0.15;
  headGroup.add(brim);
  group.add(headGroup);

  const armGeo = new THREE.CylinderGeometry(0.048, 0.042, 0.46, 8);
  const handGeo = new THREE.SphereGeometry(0.048, 10, 8);
  disposables.push(armGeo, handGeo);

  const leftArm = new THREE.Group();
  leftArm.rotation.order = 'YXZ';
  leftArm.position.set(-0.25, 1.32, 0);
  const leftLimb = new THREE.Mesh(armGeo, skinMat);
  leftLimb.position.set(0, -0.18, -0.14);
  leftLimb.rotation.x = 0.72;
  leftArm.add(leftLimb);

  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.position.set(0.0, -0.34, -0.30);
  leftArm.add(leftHand);

  const carretilha = buildCustomCarretilha(
    getBotCarretilhaVariantById(sim.carretilhaVariantId),
    disposables,
    1.22,
  );
  carretilha.group.position.set(0.055, -0.32, -0.34);
  carretilha.group.rotation.set(-0.22, 0.34, 0.06, 'YXZ');
  leftArm.add(carretilha.group);
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.rotation.order = 'YXZ';
  rightArm.position.set(0.25, 1.32, 0);
  const rightLimb = new THREE.Mesh(armGeo, skinMat);
  rightLimb.position.set(0, 0.08, -0.2);
  rightLimb.rotation.x = -1.1;
  rightArm.add(rightLimb);

  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.position.set(0.0, 0.18, -0.38);
  rightArm.add(rightHand);
  group.add(rightArm);

  return {
    group,
    rightArm,
    leftArm,
    headGroup,
    carretilha,
    handLineLocal: new THREE.Vector3(0.0, 0.18, -0.38),
    handLineWorld: new THREE.Vector3(),
    spoolWorld: new THREE.Vector3(),
    cupLipWorld: new THREE.Vector3(),
    dispose: () => {
      carretilha.dispose();
      disposables.forEach((d) => d.dispose());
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

function updateBotRigAnchorMatrices(rig: BotCharacterRig, includeCrank: boolean): void {
  rig.group.updateMatrix();
  rig.group.matrixWorld.copy(rig.group.matrix);
  let torsoParentWorld = rig.group.matrixWorld;
  if (rig.bodyGroup) {
    rig.bodyGroup.updateMatrix();
    rig.bodyGroup.matrixWorld.multiplyMatrices(rig.group.matrixWorld, rig.bodyGroup.matrix);
    torsoParentWorld = rig.bodyGroup.matrixWorld;
  }
  rig.rightArm.updateMatrix();
  rig.rightArm.matrixWorld.multiplyMatrices(torsoParentWorld, rig.rightArm.matrix);
  rig.leftArm.updateMatrix();
  rig.leftArm.matrixWorld.multiplyMatrices(torsoParentWorld, rig.leftArm.matrix);
  rig.carretilha.group.updateMatrix();
  rig.carretilha.group.matrixWorld.multiplyMatrices(
    rig.leftArm.matrixWorld,
    rig.carretilha.group.matrix,
  );
  rig.carretilha.spoolExitAnchor.updateMatrix();
  rig.carretilha.spoolExitAnchor.matrixWorld.multiplyMatrices(
    rig.carretilha.group.matrixWorld,
    rig.carretilha.spoolExitAnchor.matrix,
  );
  rig.carretilha.cupLipAnchor.updateMatrix();
  rig.carretilha.cupLipAnchor.matrixWorld.multiplyMatrices(
    rig.carretilha.group.matrixWorld,
    rig.carretilha.cupLipAnchor.matrix,
  );
  if (includeCrank) {
    rig.carretilha.spoolGroup.updateMatrix();
    rig.carretilha.spoolGroup.matrixWorld.multiplyMatrices(
      rig.carretilha.group.matrixWorld,
      rig.carretilha.spoolGroup.matrix,
    );
    rig.carretilha.crankHoleAnchor.updateMatrix();
    rig.carretilha.crankHoleAnchor.matrixWorld.multiplyMatrices(
      rig.carretilha.spoolGroup.matrixWorld,
      rig.carretilha.crankHoleAnchor.matrix,
    );
  }
}

export class KiteBotWorldManager {
  private scene: THREE.Scene;
  private maxAnisotropy: number;
  private castShadows: boolean;

  public bots: BotVisualEntry[] = [];
  public cutKites: CutKiteVisualEntry[] = [];
  public detachedRabiolas: DetachedRabiolaEntity[] = [];
  public cruzo: CruzoContactState = createInitialCruzoState();
  public rabiolaSnag: RabiolaSnagState = createInitialRabiolaSnagState();
  private botCruzoPairs = new Map<string, BotVsBotCruzoPairState>();
  private botPairCooldowns = new Map<string, number>();
  private playerRabiolaPairs = new Map<string, RabiolaPicotadaPairState>();
  private botRabiolaPairs = new Map<string, RabiolaPicotadaPairState>();
  private botAparoLinks = new Map<string, BotCutAparoLinkState>();
  private _cruzoBotIdsScratch = new Set<string>();
  private readonly _flyingOpponentsScratch: BotAiOpponentInfo[] = [];
  private readonly _otherModelsScratch: KiteModelId[] = [];
  private readonly _rabiolaCandidatesScratch: RabiolaSnagCandidate[] = [];
  private readonly _cruzoCandidatesScratch: CruzoStepCandidate[] = [];
  private readonly _botAparoCandidatesScratch: BotCutAparoCandidate[] = [];
  private readonly _botPinsByIdScratch = new Map<string, LineCruzoPin>();
  private readonly _botPicotadaPinsByIdScratch = new Map<string, RabiolaSnagPin>();
  private readonly _botRabiolaAparoPinsScratch = new Map<string, LineCruzoPin>();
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
  private _visualTick = 0;
  private worldTrees: readonly TreeSpec[] = [];
  private cutCounter = 0;

  constructor(
    scene: THREE.Scene,
    maxAnisotropy: number,
    castShadows: boolean,
    opts?: {
      manualPlacements?: readonly BotPlacementSpec[];
      trees?: readonly TreeSpec[];
    },
  ) {
    this.scene = scene;
    this.maxAnisotropy = maxAnisotropy;
    this.castShadows = castShadows;
    this.worldTrees = opts?.trees ?? [];

    const sims = opts?.manualPlacements
      ? createBotSimsFromPlacements(opts.manualPlacements)
      : createInitialBotSims();
    for (const sim of sims) {
      const rig: BotCharacterRig = sim.placementSpec
        ? buildManualBotActor(sim.placementSpec, { castShadow: this.castShadows })
        : buildBotCharacterRig(sim);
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
      const line = new KitePhysicalLine(26, {
        color: lineColorHex,
        ...BOT_LINE_THREAD_VISUAL_OPTS,
      });
      this.scene.add(line.lineMesh);

      const cabrestoPos = new Float32Array(9);
      const cabrestoGeo = new THREE.BufferGeometry();
      cabrestoGeo.setAttribute('position', new THREE.BufferAttribute(cabrestoPos, 3));
      const cabrestoMat = createDelicateThreadMaterial({
        color: 0xe8eff7,
        nearAlpha: 0.14,
        farAlpha: 0.055,
        attenRate: 0.105,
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
      };
      this.bots.push(entry);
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
  ): {
    cruzoResult: CruzoStepResult;
    rabiolaSnagResult: RabiolaSnagResult;
    playerPin: LineCruzoPin | null;
    playerRabiolaPin: RabiolaSnagPin | null;
    justCutId: string | null;
    justCutBotName: string | null;
    justCutKiteName: string | null;
    justPicotadaBotName: string | null;
    playerRabiolaPicotadaByBotName: string | null;
    aparoCapturedCut: CutKiteEntityState | null;
  } {
    // Tick down Bot-vs-Bot pair cooldowns
    if (dt > 0) {
      for (const [k, cd] of this.botPairCooldowns) {
        if (cd <= dt) this.botPairCooldowns.delete(k);
        else this.botPairCooldowns.set(k, cd - dt);
      }
    }

    // Build shared opponent snapshot for tactical Bot AI perception
    const flyingOpponents = this._flyingOpponentsScratch;
    flyingOpponents.length = 0;
    if (isPlaying && playerKite.mode === 'flying') {
      flyingOpponents.push({
        id: 'player',
        kiteX: playerKite.x,
        kiteY: playerKite.y,
        kiteZ: playerKite.z,
        kiteVx: playerKite.vx,
        kiteVy: playerKite.vy,
        kiteVz: playerKite.vz,
        lineLength: playerKite.lineLength,
        lineId: playerLineId,
        isPulling: playerKite.isPulling,
        tension: playerKite.tension,
      });
    }
    for (let j = 0; j < this.bots.length; j++) {
      const bj = this.bots[j].sim;
      if (bj.kite.mode === 'flying') {
        flyingOpponents.push({
          id: bj.id,
          kiteX: bj.kite.x,
          kiteY: bj.kite.y,
          kiteZ: bj.kite.z,
          kiteVx: bj.kite.vx,
          kiteVy: bj.kite.vy,
          kiteVz: bj.kite.vz,
          lineLength: bj.kite.lineLength,
          lineId: bj.lineId,
          isPulling: bj.kite.isPulling,
          tension: bj.kite.tension,
        });
      }
    }

    // 1. Step all bot AIs and kite physics
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      const wasFlying = b.sim.kite.mode === 'flying';
      const inPlayerCruzo = this.cruzo.active && this.cruzo.botId === b.sim.id;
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

      const rabiolaSnagged =
        this.rabiolaSnag.active &&
        this.rabiolaSnag.mode === 'bot_flying' &&
        this.rabiolaSnag.targetId === b.sim.id;

      stepBotSim(b.sim, elapsedTime, dt, inCruzo, surfaceHeightAt, otherModels, Math.random, {
        opponents: flyingOpponents,
        cruzoOpponentIds: this._cruzoBotIdsScratch,
        rabiolaSnagged,
        lineObstacleContact: b.line.sim.obstacleContact,
      });
      const isFlyingNow = b.sim.kite.mode === 'flying';
      if (!wasFlying && isFlyingNow) {
        if (b.builtKiteSerial !== b.sim.kiteSerial) {
          this.rebuildBotKiteAndRabiola(b);
          b.builtKiteSerial = b.sim.kiteSerial;
        }
        b.line.setVisible(true);
        b.pendingLaunchReset = true;
      }
    }

    // 2. Evaluate Player Rabiola Snag / Aparo AND Player Line Cruzo interaction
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
      remainingSec: 0,
      aparoCapturedCutId: null,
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

    if (isPlaying && playerLine && playerKite.mode === 'flying') {
      const pStart = Math.min(2, playerLine.sim.nodeCount - 4);

      const rabiolaCandidates = this._rabiolaCandidatesScratch;
      rabiolaCandidates.length = 0;
      for (let i = 0; i < this.cutKites.length; i++) {
        const c = this.cutKites[i];
        if (!c.state.collected && !c.state.hasLanded) {
          const hasRab = Boolean(c.rabiola && c.rabiola.isInitialized());
          rabiolaCandidates.push({
            mode: 'cut_voada',
            targetId: c.state.cutId,
            targetName: c.state.kiteName,
            cutKite: c.state,
            rabiolaPositions: hasRab ? c.rabiola!.getSpinePositions() : EMPTY_FLOAT32,
            rabiolaCount: hasRab ? c.rabiola!.getSpineCount() : 0,
          });
        }
      }
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.sim.kite.mode === 'flying') {
          const hasRab = Boolean(
            b.rabiola && b.rabiola.isInitialized() && kiteHasRabiola(b.sim.modelId),
          );
          rabiolaCandidates.push({
            mode: 'bot_flying',
            targetId: b.sim.id,
            targetName: b.sim.name,
            botLineId: b.sim.lineId,
            botKite: b.sim.kite,
            rabiolaPositions: hasRab ? b.rabiola!.getSpinePositions() : EMPTY_FLOAT32,
            rabiolaCount: hasRab ? b.rabiola!.getSpineCount() : 0,
          });
        }
      }

      const refWind = this.bots[0]?.sim.kite ?? playerKite;
      rabiolaSnagResult = stepRabiolaSnagSystem(
        this.rabiolaSnag,
        this.cruzo,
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
        },
      );

      if (rabiolaSnagResult.aparoCapturedCutId) {
        const foundCut = this.cutKites.find(
          (c) => c.state.cutId === rabiolaSnagResult.aparoCapturedCutId,
        );
        if (foundCut) {
          aparoCapturedCut = foundCut.state;
        }
      }

      // Handle bot kite severed during direct kite_body aparo/hook
      if (rabiolaSnagResult.snagBotCutId) {
        const targetEntry = this.bots.find((b) => b.sim.id === rabiolaSnagResult.snagBotCutId);
        if (targetEntry && targetEntry.sim.kite.mode === 'flying') {
          justCutBotName = targetEntry.sim.name;
          justCutKiteName = targetEntry.sim.kiteName;
          const cutState = this.spawnCutKiteFromBot(
            targetEntry,
            rabiolaSnagResult.snagBotCutParam ?? 0.96,
          );
          justCutId = cutState.cutId;
          transferSnagToCutKite(this.rabiolaSnag, cutState, playerPos);

          const lineSample = samplePolylineAtParam(
            playerLine.sim.positions,
            pStart,
            playerLine.sim.nodeCount,
            this.rabiolaSnag.sLine,
          );
          const preservedPlayerPin: LineCruzoPin = rabiolaSnagResult.playerPin ?? {
            paramU: this.rabiolaSnag.sLine,
            contactPoint: { ...lineSample.point },
            hookNormal: { ...this.rabiolaSnag.hookNormalLine },
            hookOffset: 0.08,
            strength: 0.88,
          };
          const preservedRabPin: RabiolaSnagPin = rabiolaSnagResult.rabiolaPin ?? {
            paramU: this.rabiolaSnag.sRabiola,
            contactPoint: { ...lineSample.point },
            hookNormal: { ...this.rabiolaSnag.hookNormalRabiola },
            hookOffset: 0.12,
            strength: 0.96,
            lineTangent: { ...lineSample.tangent },
            tangleTightness: 0.72,
          };
          rabiolaSnagResult = {
            active: true,
            mode: 'cut_voada',
            targetId: cutState.cutId,
            targetName: cutState.kiteName,
            playerPin: preservedPlayerPin,
            rabiolaPin: preservedRabPin,
            aparoProgress: this.rabiolaSnag.aparoProgress,
            remainingSec: RABIOLA_SNAG_CONSTANTS.voadaAparoReleaseSec,
            aparoCapturedCutId: null,
            snagBotCutId: null,
            justReleased: false,
            durabilityOverrideBotId: null,
            durabilityOverrideMult: 1.0,
          };
        }
      }

      // Handle real rabiola picotada on a flying bot
      if (rabiolaSnagResult.rabiolaPicotadaTargetId) {
        const targetEntry = this.bots.find(
          (b) => b.sim.id === rabiolaSnagResult.rabiolaPicotadaTargetId,
        );
        if (targetEntry && targetEntry.rabiola) {
          const splitRes = targetEntry.rabiola.splitAtParam(
            rabiolaSnagResult.rabiolaPicotadaParamU ?? 0.5,
          );
          if (splitRes) {
            targetEntry.sim.rabiolaMeters = splitRes.keptMeters;
            targetEntry.sim.picotadaReactionTimer = 1.4;
            justPicotadaBotName = targetEntry.sim.name;
            this.spawnDetachedRabiola(
              splitRes.severedMeters,
              splitRes.severedSpineSlice,
              splitRes.severedNodeCount,
              targetEntry.sim.rabiolaPalette,
            );
          }
        }
      }

      const candidates = this._cruzoCandidatesScratch;
      candidates.length = 0;
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.sim.kite.mode === 'flying' && b.line.sim.initialized) {
          candidates.push({
            botId: b.sim.id,
            botLineId: b.sim.lineId,
            botKite: b.sim.kite,
            linePositions: b.line.sim.positions,
            startNode: b.lineStartNode,
            nodeCount: b.line.sim.nodeCount,
          });
        }
      }

      cruzoResult = stepCruzoSystem(
        this.cruzo,
        playerKite,
        playerLine.sim.positions,
        pStart,
        playerLine.sim.nodeCount,
        playerLineId,
        candidates,
        dt,
        rabiolaSnagResult.durabilityOverrideBotId
          ? {
              [rabiolaSnagResult.durabilityOverrideBotId]:
                rabiolaSnagResult.durabilityOverrideMult,
            }
          : undefined,
      );

      if (cruzoResult.botCut && cruzoResult.engagedBotId) {
        const targetEntry = this.bots.find((b) => b.sim.id === cruzoResult.engagedBotId);
        if (targetEntry && targetEntry.sim.kite.mode === 'flying') {
          justCutBotName = targetEntry.sim.name;
          justCutKiteName = targetEntry.sim.kiteName;
          const cutParamBot = cruzoResult.cutParamBot ?? 0.5;
          if (
            this.rabiolaSnag.active &&
            this.rabiolaSnag.mode === 'bot_flying' &&
            this.rabiolaSnag.targetId === targetEntry.sim.id
          ) {
            const cutState = this.spawnCutKiteFromBot(targetEntry, cutParamBot);
            justCutId = cutState.cutId;
            transferSnagToCutKite(this.rabiolaSnag, cutState, playerPos);
            const lineSample = samplePolylineAtParam(
              playerLine.sim.positions,
              pStart,
              playerLine.sim.nodeCount,
              this.rabiolaSnag.sLine,
            );
            const preservedPlayerPin: LineCruzoPin = rabiolaSnagResult.playerPin ?? {
              paramU: this.rabiolaSnag.sLine,
              contactPoint: { ...lineSample.point },
              hookNormal: { ...this.rabiolaSnag.hookNormalLine },
              hookOffset: 0.08,
              strength: 0.88,
            };
            const preservedRabPin: RabiolaSnagPin = rabiolaSnagResult.rabiolaPin ?? {
              paramU: this.rabiolaSnag.sRabiola,
              contactPoint: { ...lineSample.point },
              hookNormal: { ...this.rabiolaSnag.hookNormalRabiola },
              hookOffset: 0.12,
              strength: 0.96,
              lineTangent: { ...lineSample.tangent },
              tangleTightness: 0.72,
            };
            rabiolaSnagResult = {
              active: true,
              mode: 'cut_voada',
              targetId: cutState.cutId,
              targetName: cutState.kiteName,
              playerPin: preservedPlayerPin,
              rabiolaPin: preservedRabPin,
              aparoProgress: this.rabiolaSnag.aparoProgress,
              remainingSec: RABIOLA_SNAG_CONSTANTS.voadaAparoReleaseSec,
              aparoCapturedCutId: null,
              snagBotCutId: null,
              justReleased: false,
              durabilityOverrideBotId: null,
              durabilityOverrideMult: 1.0,
            };
          } else {
            const cutState = this.spawnCutKiteFromBot(targetEntry, cutParamBot);
            justCutId = cutState.cutId;
          }
        }
      }

      // Check Bot main-line or Bot-rabiola picotada against Player's rabiola (and Player-rabiola vs Bot-rabiola)
      if (playerRabiola && playerRabiola.isInitialized() && dt > 0) {
        const pRabPos = playerRabiola.getSpinePositions();
        const pRabCount = playerRabiola.getSpineCount();
        for (let i = 0; i < this.bots.length; i++) {
          const b = this.bots[i];
          if (b.sim.kite.mode !== 'flying' || !b.line.sim.initialized) continue;
          const kd = Math.hypot(b.sim.kite.x - playerKite.x, b.sim.kite.z - playerKite.z);
          if (kd > 36) continue;

          // A. Bot main line vs player rabiola
          const keyLine = `botline:${b.sim.id}->player`;
          let pairLine = this.playerRabiolaPairs.get(keyLine);
          if (!pairLine) {
            pairLine = createRabiolaPicotadaPairState();
            this.playerRabiolaPairs.set(keyLine, pairLine);
          }
          const resLine = stepRabiolaPicotadaPair(
            pairLine,
            b.line.sim.positions,
            b.lineStartNode,
            b.line.sim.nodeCount,
            b.sim.lineId,
            b.sim.kite,
            pRabPos,
            pRabCount,
            playerKite,
            dt,
          );
          if (resLine.rabiolaPin && !playerRabiolaPin) {
            playerRabiolaPin = resLine.rabiolaPin;
          }
          if (resLine.picotada) {
            const splitRes = playerRabiola.splitAtParam(resLine.paramU);
            if (splitRes) {
              playerRabiolaPicotadaByBotName = b.sim.name;
              this.spawnDetachedRabiola(
                splitRes.severedMeters,
                splitRes.severedSpineSlice,
                splitRes.severedNodeCount,
              );
              break;
            }
          }

          // B. Player rabiola vs Bot rabiola entanglement & mutual picotada
          if (b.rabiola && b.rabiola.isInitialized() && kiteHasRabiola(b.sim.modelId)) {
            const keyRab = `playerrab->botrab:${b.sim.id}`;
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
              b.rabiola.getSpinePositions(),
              b.rabiola.getSpineCount(),
              b.sim.kite,
              dt,
            );
            if (resRab.picotada) {
              const splitRes = b.rabiola.splitAtParam(resRab.paramU);
              if (splitRes) {
                b.sim.rabiolaMeters = splitRes.keptMeters;
                b.sim.picotadaReactionTimer = 1.4;
                justPicotadaBotName = b.sim.name;
                this.spawnDetachedRabiola(
                  splitRes.severedMeters,
                  splitRes.severedSpineSlice,
                  splitRes.severedNodeCount,
                );
              }
            }
          }
        }
      }
    } else if (!isPlaying || playerKite.mode !== 'flying') {
      resetCruzoState(this.cruzo);
      resetRabiolaSnagState(this.rabiolaSnag);
      this.playerRabiolaPairs.clear();
      for (let i = 0; i < this.cutKites.length; i++) {
        this.cutKites[i].state.hookedToPlayer = false;
      }
    }

    // 2c. Bot-vs-Bot Real Line Cruzo & Rabiola Picotada across Bairro & Favela
    const botPinsById = this._botPinsByIdScratch;
    const botPicotadaPinsById = this._botPicotadaPinsByIdScratch;
    botPinsById.clear();
    botPicotadaPinsById.clear();
    if (cruzoResult.active && cruzoResult.engagedBotId && cruzoResult.botPin) {
      botPinsById.set(cruzoResult.engagedBotId, cruzoResult.botPin);
    }

    if (dt > 0) {
      // Precompute 3D line AABBs once per flying bot to reject disjoint Bot-vs-Bot pairs in O(1)
      for (let i = 0; i < this.bots.length; i++) {
        const b = this.bots[i];
        if (b.sim.kite.mode !== 'flying' || !b.line.sim.initialized) continue;
        const pos = b.line.sim.positions;
        const startN = b.lineStartNode;
        const count = b.line.sim.nodeCount;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (let n = startN; n < count; n++) {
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
        b.lineMinX = minX;
        b.lineMaxX = maxX;
        b.lineMinY = minY;
        b.lineMaxY = maxY;
        b.lineMinZ = minZ;
        b.lineMaxZ = maxZ;
      }

      const aabbPad = CRUZO_CONSTANTS.breakDistanceM + 0.35;
      const partA = this._cruzoBotAScratch;
      const partB = this._cruzoBotBScratch;

      for (let i = 0; i < this.bots.length; i++) {
        const bA = this.bots[i];
        if (bA.sim.kite.mode !== 'flying' || !bA.line.sim.initialized) continue;

        for (let j = i + 1; j < this.bots.length; j++) {
          const bB = this.bots[j];
          if (bB.sim.kite.mode !== 'flying' || !bB.line.sim.initialized) continue;

          // Exact 3D line AABB rejection (cannot cross within breakDistance if boxes do not overlap)
          const disjoint =
            bA.lineMaxX + aabbPad < bB.lineMinX ||
            bB.lineMaxX + aabbPad < bA.lineMinX ||
            bA.lineMaxZ + aabbPad < bB.lineMinZ ||
            bB.lineMaxZ + aabbPad < bA.lineMinZ ||
            bA.lineMaxY + aabbPad < bB.lineMinY ||
            bB.lineMaxY + aabbPad < bA.lineMinY;

          const kdx = bA.sim.kite.x - bB.sim.kite.x;
          const kdz = bA.sim.kite.z - bB.sim.kite.z;
          const kiteDistSq = kdx * kdx + kdz * kdz;

          if (!disjoint) {
            const key = makeBotPairKey(bA.sim.id, bB.sim.id);
            if ((this.botPairCooldowns.get(key) ?? 0) <= 0) {
              let pair = this.botCruzoPairs.get(key);
              if (!pair) {
                pair = createBotVsBotPairState(bA.sim.id, bB.sim.id);
                this.botCruzoPairs.set(key, pair);
              }

              partA.botId = bA.sim.id;
              partA.lineId = bA.sim.lineId;
              partA.kite = bA.sim.kite;
              partA.linePositions = bA.line.sim.positions;
              partA.startNode = bA.lineStartNode;
              partA.nodeCount = bA.line.sim.nodeCount;

              partB.botId = bB.sim.id;
              partB.lineId = bB.sim.lineId;
              partB.kite = bB.sim.kite;
              partB.linePositions = bB.line.sim.positions;
              partB.startNode = bB.lineStartNode;
              partB.nodeCount = bB.line.sim.nodeCount;

              const res = stepBotVsBotCruzoPair(pair, partA, partB, dt);

              if (res.loserBotId) {
                const loserEntry = res.loserBotId === bA.sim.id ? bA : bB;
                if (this.cruzo.active && this.cruzo.botId === loserEntry.sim.id) {
                  resetCruzoState(this.cruzo);
                }
                if (loserEntry.sim.kite.mode === 'flying') {
                  this.spawnCutKiteFromBot(loserEntry, res.cutParamLoser);
                }
                this.botCruzoPairs.delete(key);
                this.botPairCooldowns.set(key, 3.0);
              } else if (res.active) {
                if (res.pinA && !botPinsById.has(bA.sim.id)) {
                  botPinsById.set(bA.sim.id, res.pinA);
                }
                if (res.pinB && !botPinsById.has(bB.sim.id)) {
                  botPinsById.set(bB.sim.id, res.pinB);
                }
              } else {
                this.botCruzoPairs.delete(key);
              }
            }
          } else if (this.botCruzoPairs.size > 0) {
            const key = makeBotPairKey(bA.sim.id, bB.sim.id);
            this.botCruzoPairs.delete(key);
          }

          // Bot-vs-Bot Rabiola Picotada when kites pass close (< 28m)
          if (kiteDistSq < 28 * 28) {
            const checkBotRab = (cutter: BotVisualEntry, victim: BotVisualEntry) => {
              if (
                !victim.rabiola ||
                !victim.rabiola.isInitialized() ||
                !kiteHasRabiola(victim.sim.modelId)
              ) {
                return;
              }
              const rKey = `${cutter.sim.id}->${victim.sim.id}`;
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
              );
              if (rRes.rabiolaPin && !botPicotadaPinsById.has(victim.sim.id)) {
                botPicotadaPinsById.set(victim.sim.id, rRes.rabiolaPin);
              }
              if (rRes.picotada) {
                const splitRes = victim.rabiola.splitAtParam(rRes.paramU);
                if (splitRes) {
                  victim.sim.rabiolaMeters = splitRes.keptMeters;
                  victim.sim.picotadaReactionTimer = 1.4;
                  this.spawnDetachedRabiola(
                    splitRes.severedMeters,
                    splitRes.severedSpineSlice,
                    splitRes.severedNodeCount,
                    victim.sim.rabiolaPalette,
                  );
                }
              }
            };
            checkBotRab(bA, bB);
            checkBotRab(bB, bA);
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
        botAparoCandidates.push({
          botId: b.sim.id,
          botPos: b.sim.player,
          botKite: b.sim.kite,
          linePositions: b.line.sim.positions,
          startNode: b.lineStartNode,
          nodeCount: b.line.sim.nodeCount,
        });
      }
    }

    const botRabiolaAparoPins = this._botRabiolaAparoPinsScratch;
    botRabiolaAparoPins.clear();

    for (let i = this.cutKites.length - 1; i >= 0; i--) {
      const c = this.cutKites[i];
      if (c.state.collected || (!c.state.fromPlayer && c.state.ageAfterLanding > 65)) {
        this.botAparoLinks.delete(c.state.cutId);
        this.removeCutKiteVisual(i);
        continue;
      }

      const isHookedCutKite = Boolean(
        rabiolaSnagResult.active &&
          rabiolaSnagResult.mode === 'cut_voada' &&
          rabiolaSnagResult.targetId === c.state.cutId,
      );
      c.state.hookedToPlayer = isHookedCutKite;

      const cutWind = evaluateWindFieldAt(c.state.x, c.state.z, elapsedTime);
      stepCutKiteGlideFall(
        c.state,
        { x: cutWind.windX, y: cutWind.windY, z: cutWind.windZ },
        dt,
        surfaceHeightAt,
        this.worldTrees,
      );

      let botAparoRabPin: RabiolaSnagPin | null = null;
      if (isHookedCutKite) {
        c.state.hookedToBotId = null;
        this.botAparoLinks.delete(c.state.cutId);
        c.state.hasLanded = false;
        const minAirY = surfaceHeightAt(c.state.x, c.state.z) + 0.55;
        const knot = this.rabiolaSnag.contactPoint;

        if (this.rabiolaSnag.attachMode === 'rabiola' && playerLine) {
          const pStart = Math.min(2, playerLine.sim.nodeCount - 4);
          enforceHookedRabiolaConstraints(
            c.state,
            knot,
            playerLine.sim.positions,
            pStart,
            playerLine.sim.nodeCount,
            surfaceHeightAt,
            dt,
          );
        } else {
          const attachWorld = getHookedKiteAttachWorld(
            c.state,
            c.state.yaw,
            c.state.pitch,
            c.state.roll,
            this.rabiolaSnag.attachMode,
            this.rabiolaSnag.localAttachOffset,
          );
          const dx = attachWorld.x - knot.x;
          const dy = attachWorld.y - knot.y;
          const dz = attachWorld.z - knot.z;
          const dist = Math.hypot(dx, dy, dz);
          const maxTether = 0.45;
          if (dist > maxTether && dist > 1e-4) {
            const targetDist = dist + (maxTether - dist) * (1 - Math.exp(-6.2 * dt));
            const ratio = targetDist / dist;
            const desiredAttachX = knot.x + dx * ratio;
            const desiredAttachY = knot.y + dy * ratio;
            const desiredAttachZ = knot.z + dz * ratio;
            c.state.x += desiredAttachX - attachWorld.x;
            c.state.y = Math.max(minAirY, c.state.y + (desiredAttachY - attachWorld.y));
            c.state.z += desiredAttachZ - attachWorld.z;
            const radialVel = (c.state.vx * dx + c.state.vy * dy + c.state.vz * dz) / dist;
            if (radialVel > 0) {
              c.state.vx -= (dx / dist) * radialVel * 0.72;
              c.state.vy -= (dy / dist) * radialVel * 0.72;
              c.state.vz -= (dz / dist) * radialVel * 0.72;
            }
          }
        }
      } else if (!c.state.hasLanded && !c.state.treeSnagged && !c.state.fromPlayer && botAparoCandidates.length > 0 && dt > 0) {
        // Bot-vs-Bot Aparo: nearby flying bots can catch drifting cut kites via rabiola/frame!
        const hasRab = Boolean(c.rabiola && c.rabiola.isInitialized());
        const rabPos = hasRab ? c.rabiola!.getSpinePositions() : EMPTY_FLOAT32;
        const rabCount = hasRab ? c.rabiola!.getSpineCount() : 0;
        const prevLink = this.botAparoLinks.get(c.state.cutId) ?? null;
        const aparoStep = stepBotVsCutKiteAparo(
          prevLink,
          c.state,
          rabPos,
          rabCount,
          botAparoCandidates,
          dt,
          surfaceHeightAt,
        );
        if (aparoStep.link) {
          this.botAparoLinks.set(c.state.cutId, aparoStep.link);
          if (aparoStep.result.botPin && !botPinsById.has(aparoStep.link.botId)) {
            botRabiolaAparoPins.set(aparoStep.link.botId, aparoStep.result.botPin);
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

      const shoveX = c.state.treeSnagged && c.state.snagShoveOffset ? c.state.snagShoveOffset.x : 0;
      const shoveY = c.state.treeSnagged && c.state.snagShoveOffset ? c.state.snagShoveOffset.y : 0;
      const shoveZ = c.state.treeSnagged && c.state.snagShoveOffset ? c.state.snagShoveOffset.z : 0;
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

      c.trailingLine.update(
        { x: _tmpV3.x, y: _tmpV3.y, z: _tmpV3.z },
        { x: cutWind.windX, y: cutWind.windY, z: cutWind.windZ },
        elapsedTime,
        dt,
        surfaceHeightAt,
        c.state.hasLanded,
        branchPin,
        skipVisualUploads,
      );

      if (c.rabiola) {
        const cutRabPin = isHookedCutKite ? rabiolaSnagResult.rabiolaPin : botAparoRabPin;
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
        c.rabiola.update(
          _tmpV1,
          {
            windX: cutWind.windX,
            windY: cutWind.windY,
            windZ: cutWind.windZ,
            kiteVx: c.state.vx,
            kiteVy: c.state.vy,
            kiteVz: c.state.vz,
            kiteBicoAngVel: bicoAngVel,
            desbiquePulse: dynPulse,
            isPulling: Boolean(cutRabPin),
            desbiqueActive: !c.state.hasLanded,
            kiteCenterWorld: { x: c.state.x, y: c.state.y, z: c.state.z },
            kiteTopWorld: { x: _tmpV3.x, y: _tmpV3.y, z: _tmpV3.z },
            kiteFaceNormal: faceNorm,
            kiteClearanceRadius: cutProfile.baseClearanceRadius * scaleRatio,
            voadaEmboloIntensity: embolo,
            voadaSpinDir: c.state.voadaSpinDir ?? 1,
            cameraPos: playerPos
              ? { x: playerPos.x, y: playerPos.y + 1.6, z: playerPos.z }
              : undefined,
          },
          elapsedTime,
          dt,
          surfaceHeightAt,
          cutRabPin,
          skipVisualUploads,
        );
      }
    }

    // 3b. Step independent falling severed rabiola pieces
    let obsPos: { x: number; y: number; z: number } | undefined;
    if (playerPos) {
      this._obsPosScratch.x = playerPos.x;
      this._obsPosScratch.y = playerPos.y + 1.6;
      this._obsPosScratch.z = playerPos.z;
      obsPos = this._obsPosScratch;
    }
    for (let i = this.detachedRabiolas.length - 1; i >= 0; i--) {
      const dr = this.detachedRabiolas[i];
      const drHead = dr.rabiola.getSpinePositions();
      const drWind = evaluateWindFieldAt(
        drHead.length >= 3 ? drHead[0] : playerKite.x,
        drHead.length >= 3 ? drHead[2] : playerKite.z,
        elapsedTime,
      );
      dr.update(
        { x: drWind.windX, y: drWind.windY, z: drWind.windZ },
        elapsedTime,
        dt,
        surfaceHeightAt,
        obsPos,
        skipVisualUploads,
      );
      if (dr.ageAfterLanding > 45) {
        this.scene.remove(dr.rabiola.group);
        dr.dispose();
        this.detachedRabiolas.splice(i, 1);
      }
    }

    // 4. Sync bot characters, bot kites, bot rabiolas, and bot physical lines
    // Distant bots (>115m from observer and not zoomed or in active cruzo) update heavy secondary
    // line/rabiola meshes at half-rate with accumulated dt so distant vistas stay fluid without lag.
    this._visualTick = (this._visualTick + 1) & 1023;
    const allowDistThrottle = !skipVisualUploads && playerPos != null && getSharedTailCameraZoom() < 2.2;
    const obsX = playerPos ? playerPos.x : 0;
    const obsY = playerPos ? playerPos.y : 0;
    const obsZ = playerPos ? playerPos.z : 0;

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      const botPin = botPinsById.get(b.sim.id) ?? botRabiolaAparoPins.get(b.sim.id) ?? null;
      const botRabiolaPin =
        rabiolaSnagResult.active &&
        rabiolaSnagResult.mode === 'bot_flying' &&
        rabiolaSnagResult.targetId === b.sim.id
          ? rabiolaSnagResult.rabiolaPin
          : botPicotadaPinsById.get(b.sim.id) ?? null;
      const needsLaunchReset = Boolean(b.pendingLaunchReset);
      b.pendingLaunchReset = false;

      let stepDt = dt;
      if (
        allowDistThrottle &&
        !needsLaunchReset &&
        !botPin &&
        !botRabiolaPin &&
        b.sim.kite.mode === 'flying'
      ) {
        const kdx = b.sim.kite.x - obsX;
        const kdy = b.sim.kite.y - obsY;
        const kdz = b.sim.kite.z - obsZ;
        if (kdx * kdx + kdy * kdy + kdz * kdz > 90 * 90) {
          b.accumVisualDt += dt;
          if (((i + this._visualTick) & 1) !== 0) {
            // Update kite transform every frame so position stays sharp, skip heavy rope/rabiola pass
            b.kite.group.position.set(b.sim.kite.x, b.sim.kite.y, b.sim.kite.z);
            b.kite.group.rotation.order = 'YXZ';
            b.kite.group.rotation.set(b.sim.kite.pitch, b.sim.kite.yaw, b.sim.kite.roll, 'YXZ');
            continue;
          }
          stepDt = Math.min(0.05, b.accumVisualDt);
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
        botPin,
        botRabiolaPin,
        boxColliders,
        cylinderColliders,
        colliderQuery,
        obsPos,
        skipVisualUploads && !needsLaunchReset,
      );
    }

    return {
      cruzoResult,
      rabiolaSnagResult,
      playerPin: cruzoResult.playerPin ?? rabiolaSnagResult.playerPin,
      playerRabiolaPin,
      justCutId,
      justCutBotName,
      justCutKiteName,
      justPicotadaBotName,
      playerRabiolaPicotadaByBotName,
      aparoCapturedCut,
    };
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
      nearAlpha: 0.14,
      farAlpha: 0.055,
      attenRate: 0.105,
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
        ? { opacity: 1.0, nearAlpha: 0.21, farAlpha: 0.08, attenRate: 0.095 }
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
    const prevRabiola = entry.rabiola;
    const totalLineLen = entry.sim.kite.lineLength;
    const lineSnap = entry.line.sim.initialized
      ? new Float32Array(entry.line.sim.positions)
      : null;
    const lineNodeCount = entry.line.sim.nodeCount;
    const startNode = Math.min(entry.lineStartNode, Math.max(0, lineNodeCount - 4));
    const { normalizedCutParam, reelStubMeters, trailingKiteMeters } = lineSnap
      ? measurePolylineSliceLengths(lineSnap, startNode, lineNodeCount, cutParamBot)
      : computeCutLineSegments(totalLineLen, cutParamBot);
    const wind = {
      x: entry.sim.kite.windX,
      y: entry.sim.kite.windY,
      z: entry.sim.kite.windZ,
    };

    entry.cutBaseFill = computeReelWoundFillRatio({
      connected: true,
      lineLength: entry.sim.kite.lineLength,
      maxLineLength: entry.sim.maxLineLength,
      isRetracting: false,
      retractProgress: 0,
    });

    this.cutCounter += 1;
    const cutState = severBotKite(entry.sim, this.cutCounter);
    cutState.cutParamU = normalizedCutParam;
    cutState.trailingLineMeters = trailingKiteMeters;

    entry.line.beginRetract(reelStubMeters, normalizedCutParam, startNode);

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
      cutState.cutParamU = measured.normalizedCutParam;
      cutState.trailingLineMeters = measured.trailingKiteMeters;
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

  public findNearestGrabbableTrailingLine(
    player: PlayerState,
  ): GrabbableTrailingLineMatch | null {
    if (this.cutKites.length === 0) return null;
    const candidates: GrabbableTrailingLineCandidate[] = [];
    for (let i = 0; i < this.cutKites.length; i++) {
      const c = this.cutKites[i];
      if (!c.trailingLine.sim.initialized) continue;
      candidates.push({
        cutState: c.state,
        trailingPositions: c.trailingLine.sim.positions,
        trailingNodeCount: c.trailingLine.sim.nodeCount,
        trailingLengthMeters: c.state.trailingLineMeters ?? c.trailingLine.sim.totalLengthMeters,
      });
    }
    if (candidates.length === 0) return null;
    return findNearestGrabbableTrailingLine(player, candidates);
  }

  public setWorldTrees(trees: readonly TreeSpec[]): void {
    this.worldTrees = trees;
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
      this.bambooCandScratch.push({
        cutState: c.state,
        trailingPositions: c.trailingLine.sim.initialized ? c.trailingLine.sim.positions : undefined,
        trailingNodeCount: c.trailingLine.sim.initialized ? c.trailingLine.sim.nodeCount : 0,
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
    const match = this.findNearestGrabbableTrailingLine(player);
    if (match) {
      return stepCutKiteLineDrag(
        match.cutState,
        player.x,
        player.z,
        surfaceHeightAt,
        dt,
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
      if (st.collected || !st.treeSnagged) continue;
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

  private syncBotVisuals(
    entry: BotVisualEntry,
    elapsedTime: number,
    dt: number,
    resetAll: boolean,
    cruzoPin: LineCruzoPin | null,
    rabiolaPin: RabiolaSnagPin | null,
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
      const woundFill = computeReelWoundFillRatio({
        connected: kp.mode === 'flying',
        lineLength: kp.lineLength,
        maxLineLength: sim.maxLineLength,
        isRetracting: isReelingBroken,
        retractProgress: line.sim.retractProgress,
        baseFillAtCut: entry.cutBaseFill,
      });
      rig.carretilha.setWoundFillRatio(woundFill);

      // Subtle leg stance / footwork synced with bot walk velocity
      const speedMag = Math.hypot(sim.player.vx, sim.player.vz);
      if (rig.leftLeg && rig.rightLeg) {
        const strideAmp = kp.mode === 'flying' ? Math.min(0.32, speedMag * 0.28) : 0;
        const stride = Math.sin(sim.player.walkDistance * 5.2 + sim.aiSeed) * strideAmp;
        rig.leftLeg.rotation.x = stride;
        rig.rightLeg.rotation.x = -stride;
      }
      const isShockedFromCut = kp.mode !== 'flying' && sim.cutReactionTimer > 0.65;
      if (rig.bodyGroup) {
        if (isLaunching) {
          const p = sim.launchProgress ?? 0;
          rig.bodyGroup.rotation.x = p < 0.45 ? -0.14 * (p / 0.45) : 0.1 * ((p - 0.45) / 0.55);
        } else if (isShockedFromCut) {
          rig.bodyGroup.rotation.x = 0.08 + Math.sin(elapsedTime * 7.0 + sim.aiSeed) * 0.025;
        } else if (kp.mode === 'flying' && kp.isPulling) {
          rig.bodyGroup.rotation.x = -0.07 - Math.sin(elapsedTime * 9.5 + sim.aiSeed) * 0.03;
        } else {
          rig.bodyGroup.rotation.x = 0;
        }
      }

      if (isShockedFromCut) {
        // Surprised reaction right when cut: look up at drifting kite & recoil hand before reeling stub
        const dxK = kp.x - sim.player.x;
        const dzK = kp.z - sim.player.z;
        let lookLocalYaw = Math.atan2(-dxK, -dzK) - sim.player.yaw;
        while (lookLocalYaw > Math.PI) lookLocalYaw -= Math.PI * 2;
        while (lookLocalYaw < -Math.PI) lookLocalYaw += Math.PI * 2;
        lookLocalYaw = Math.max(-0.55, Math.min(0.55, lookLocalYaw));
        const shockWave = Math.sin(elapsedTime * 9.5 + sim.aiSeed);
        rig.headGroup.rotation.set(0.46, lookLocalYaw, shockWave * 0.04, 'YXZ');
        rig.leftArm.rotation.set(-0.22, 0.2, 0, 'YXZ');
        rig.rightArm.rotation.set(-0.52 + shockWave * 0.14, 0.15, 0.16, 'YXZ');
      } else if (isReelingBroken) {
        // Hold carretilha steady in front of torso, tilt head down toward spool, crank handle
        rig.leftArm.rotation.set(-0.28, 0.24, 0, 'YXZ');
        rig.headGroup.rotation.set(-0.22, 0, 0, 'YXZ');
        updateBotRigAnchorMatrices(rig, true);

        rig.carretilha.crankHoleAnchor.getWorldPosition(_tmpV1);
        rig.group.worldToLocal(_tmpV1);
        const dx = _tmpV1.x - rig.rightArm.position.x;
        const dy = _tmpV1.y - rig.rightArm.position.y;
        const dz = _tmpV1.z - rig.rightArm.position.z;
        const horiz = Math.hypot(dx, -dz) || 0.01;
        const targetYaw = Math.atan2(-dx, -dz);
        const targetPitch = Math.atan2(dy, horiz) - 0.443;
        rig.rightArm.rotation.set(targetPitch, targetYaw, 0, 'YXZ');
      } else if (isLaunching) {
        // Realistic launch wind-up and upward-forward release toss
        const p = sim.launchProgress ?? 0;
        rig.leftArm.rotation.set(-0.26, 0.28, 0, 'YXZ');
        if (p < 0.48) {
          const t = p / 0.48;
          rig.rightArm.rotation.set(-0.25 - t * 0.72, 0.14 * t, -0.18 * t, 'YXZ');
          rig.headGroup.rotation.set(0.22 + t * 0.16, 0, 0, 'YXZ');
        } else {
          const t = (p - 0.48) / 0.52;
          rig.rightArm.rotation.set(-0.97 + t * 1.48, 0.14 * (1 - t), -0.18 * (1 - t), 'YXZ');
          rig.headGroup.rotation.set(0.38 - t * 0.06, 0, 0, 'YXZ');
        }
      } else if (kp.mode === 'flying') {
        // Head looks upward toward actual flying kite coordinates
        const dxK = kp.x - sim.player.x;
        const dyK = kp.y - (sim.player.y + 1.48);
        const dzK = kp.z - sim.player.z;
        const horizK = Math.max(0.5, Math.hypot(dxK, dzK));
        const worldYawK = Math.atan2(-dxK, -dzK);
        let headLocalYaw = worldYawK - sim.player.yaw;
        while (headLocalYaw > Math.PI) headLocalYaw -= Math.PI * 2;
        while (headLocalYaw < -Math.PI) headLocalYaw += Math.PI * 2;
        headLocalYaw = Math.max(-0.55, Math.min(0.55, headLocalYaw));
        const headPitchK = Math.max(0.08, Math.min(0.75, Math.atan2(dyK, horizK) * 0.65));
        const picotadaJolt =
          sim.picotadaReactionTimer > 0
            ? Math.sin(sim.picotadaReactionTimer * 18) * 0.08
            : 0;
        rig.headGroup.rotation.set(headPitchK + picotadaJolt, headLocalYaw, 0, 'YXZ');

        const isReelingIn = kp.reelVelocity > 0.35;
        const isLettingOut = kp.reelVelocity < -0.35;

        if (isReelingIn && !kp.isPulling) {
          // Reeling in: hold carretilha centered and crank right hand near spool
          rig.leftArm.rotation.set(-0.22, 0.22, 0, 'YXZ');
          const crankAng = line.sim.windingPhase;
          rig.rightArm.rotation.set(
            -0.28 + Math.sin(crankAng) * 0.14,
            0.32 + Math.cos(crankAng) * 0.08,
            0,
            'YXZ',
          );
        } else if (kp.isPulling) {
          // Puxão: energetic rhythmic pulls back and down
          const pullStroke = Math.sin(elapsedTime * 10.5 + sim.aiSeed);
          rig.rightArm.rotation.set(
            0.26 + pullStroke * 0.24,
            Math.cos(elapsedTime * 5.2 + sim.aiSeed) * 0.1,
            pullStroke * 0.08,
            'YXZ',
          );
          rig.leftArm.rotation.set(
            isLettingOut ? -0.18 : -0.06,
            0.1,
            0,
            'YXZ',
          );
        } else {
          // Desbique / Tenteio / Letting out line: natural wrist/arm flicks controlling line
          const flickSide = Math.sin(elapsedTime * 4.8 + sim.aiSeed);
          const flickPitch = Math.sin(elapsedTime * 2.9 + sim.aiSeed * 0.7);
          rig.rightArm.rotation.set(
            flickPitch * 0.14 + (isLettingOut ? -0.12 : 0.04),
            flickSide * 0.16,
            flickSide * 0.12,
            'YXZ',
          );
          rig.leftArm.rotation.set(
            isLettingOut ? -0.22 : -0.04,
            isLettingOut ? 0.18 : 0.06,
            0,
            'YXZ',
          );
        }
      } else {
        // Idle ready stance (waiting launchDelay)
        rig.rightArm.rotation.set(Math.sin(elapsedTime * 1.9 + sim.aiSeed) * 0.05, 0, 0, 'YXZ');
        rig.leftArm.rotation.set(-0.1, 0.12, 0, 'YXZ');
        rig.headGroup.rotation.set(0.14, Math.sin(elapsedTime * 0.8 + sim.aiSeed) * 0.18, 0, 'YXZ');
      }
    }
    updateBotRigAnchorMatrices(rig, false);

    rig.handLineWorld.copy(rig.handLineLocal).applyMatrix4(rig.rightArm.matrixWorld);
    rig.carretilha.spoolExitAnchor.getWorldPosition(rig.spoolWorld);
    rig.carretilha.cupLipAnchor.getWorldPosition(rig.cupLipWorld);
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
    rabiola?.setVisible(showKite);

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
      if (isLaunching) {
        line.setVisible(true);
        // Keep short taut segment from spool -> hand -> held kite during launch toss
        _tmpV3.copy(kite.anchors.bridleBottom).applyMatrix4(kite.group.matrixWorld);
        line.update(
          {
            reelExit: rig.handLineWorld,
            guidePoints: botGuides,
            kiteAttach: _tmpV3,
            connectedToKite: true,
            lineLength: 2.8,
            tension: 0.25,
            desbiqueActive: false,
            desbiqueSlack: 0,
            desbiquePulse: 0,
            isPulling: false,
            letOutSlack: 0,
            reelVelocity: 0,
            windX: kp.windX,
            windY: kp.windY,
            windZ: kp.windZ,
            kiteVx: 0,
            kiteVy: 0,
            kiteVz: 0,
            elapsedTime,
            dt,
            groundHeightFn: surfaceHeightAt,
            boxColliders,
            cylinderColliders,
            trees: this.worldTrees,
            colliderQuery,
          },
          skipVisualUploads,
        );
        return;
      }

      if (kp.mode === 'stowed') {
        line.setVisible(false);
        return;
      }

      // Drop broken line onto ground and slowly wind it visibly onto the bot's carretilha
      line.update(
        {
          reelExit: rig.handLineWorld,
          guidePoints: botGuides,
          kiteAttach: rig.handLineWorld,
          connectedToKite: false,
          lineLength: kp.lineLength,
          tension: 0,
          desbiqueActive: false,
          desbiqueSlack: 0,
          desbiquePulse: 0,
          isPulling: false,
          letOutSlack: 0,
          reelVelocity: 0,
          windX: kp.windX,
          windY: kp.windY,
          windZ: kp.windZ,
          kiteVx: 0,
          kiteVy: 0,
          kiteVz: 0,
          elapsedTime,
          dt,
          groundHeightFn: surfaceHeightAt,
          boxColliders,
          cylinderColliders,
          trees: this.worldTrees,
          colliderQuery,
          slowRetract: true,
          retractSpeedMax: 3.4,
        },
        skipVisualUploads,
      );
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
        rabiola.update(
          _tmpV1,
          rw,
          elapsedTime,
          dt,
          surfaceHeightAt,
          rabiolaPin,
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
      line.update(
        {
          reelExit: exitOrigin,
          guidePoints: botGuides,
          kiteAttach: _tmpV3,
          connectedToKite: true,
          lineLength: kp.lineLength,
          tension: kp.tension,
          desbiqueActive: kp.desbiqueActive,
          desbiqueSlack: kp.desbiqueSlack,
          desbiquePulse: kp.desbiquePulse,
          isPulling: kp.isPulling,
          letOutSlack: kp.letOutSlack,
          reelVelocity: kp.reelVelocity,
          windX: kp.windX,
          windY: kp.windY,
          windZ: kp.windZ,
          kiteVx: kp.vx,
          kiteVy: kp.vy,
          kiteVz: kp.vz,
          elapsedTime,
          dt,
          groundHeightFn: surfaceHeightAt,
          boxColliders,
          cylinderColliders,
          trees: this.worldTrees,
          colliderQuery,
          cruzoPin,
        },
        skipVisualUploads,
      );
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

    for (let i = this.cutKites.length - 1; i >= 0; i--) {
      this.removeCutKiteVisual(i);
    }

    for (let i = 0; i < this.detachedRabiolas.length; i++) {
      this.scene.remove(this.detachedRabiolas[i].rabiola.group);
      this.detachedRabiolas[i].dispose();
    }
    this.detachedRabiolas = [];
    this.playerRabiolaPairs.clear();
    this.botRabiolaPairs.clear();
  }
}

export { getPlayerHandPosition, KITE_CATALOG };
