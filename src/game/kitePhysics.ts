import type { PlayerState } from './types';
import type { LineObstacleContact } from './kiteLine';
import type { KiteCustomizationConfig, KiteModelId } from './kiteCustomization';
import type { ObstacleSnagBy, ObstacleSnagHit, ObstacleSnagKind } from './obstacleSnag';
import { MORROS_WIND_CONFIG } from './morrosEstradaLayout.ts';

// =============================================================================
// VARIÁVEIS CONFIGURÁVEIS — EMBOLADA, EMBOLOTEIRA E VENTO (Jogador e Bots)
// =============================================================================
/** Embolada em voo controlado foi desativada (0); ocorre apenas em pipas VOADAS (ver VOADA_EMBOLADA_CHANCE em kiteCruzo.ts). */
export const EMBOLADA_CHANCE = 0;
/** Multiplicador da chance de embolada quando a pipa gira muito rápido. */
export const EMBOLADA_SPIN_MULT = 4.2;
/** Multiplicador em manobras bruscas / puxões repetidos. */
export const EMBOLADA_MANEUVER_MULT = 3.0;
/** Multiplicador quando a pipa perde vento (vento fraco). */
export const EMBOLADA_LOW_WIND_MULT = 2.6;
/** Multiplicador quando a linha cruza com a linha de outra pipa. */
export const EMBOLADA_CROSS_MULT = 4.8;
/** Velocidade de desembolar ao soltar linha e esperar (1.0 = 100%). */
export const EMBOLADA_UNTANGLE_LETOUT_RATE = 0.56;
/** Velocidade de desembolar ao puxar a linha de forma suave. */
export const EMBOLADA_UNTANGLE_GENTLE_PULL_RATE = 0.34;
/** Tempo mínimo (s) entre uma embolada e outra após desembolar. */
export const EMBOLADA_COOLDOWN_SEC = 10.0;
/** Taxa de voltas da rabiola na própria linha por radiano de giro contínuo. */
export const RABIOLA_WRAP_RATE = 0.22;
/** Limite máximo de voltas da rabiola enrolada na linha (emboloteira). */
export const RABIOLA_WRAP_MAX_TURNS = 6.0;
/** Velocidade de desenrolar a rabiola ao soltar linha (voltas/s). */
export const RABIOLA_WRAP_UNWIND_LETOUT = 1.65;
/** Multiplicador global da força do vento (1.0 = padrão). */
export const WIND_FORCE_MULTIPLIER = 1.0;

export type KiteFlightMode = 'flying' | 'stowed' | 'lost';

export interface KitePhysicsState {
  mode: KiteFlightMode;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  lineLength: number;
  targetLineLength: number;
  letOutSlack: number;
  reelVelocity: number; // + = reeling in (m/s), - = letting out (m/s)
  tension: number; // 0..1 normalized line tension
  wingFlex: number; // 0..1 bamboo & silk flex during puxão
  windX: number;
  windY: number;
  windZ: number;
  windSpeedKmh: number;

  // Bico orientation & angular physics (0 = upright, +/- = diagonal, +/-PI = nose down)
  bicoAngle: number;
  bicoAngVel: number;
  bicoDirX: number;
  bicoDirY: number;
  bicoDirZ: number;

  // Desbique state (LMB released: slack line) & Spin state (RMB click toggle)
  desbiqueActive: boolean;
  isSpinning: boolean;
  desbiqueSlack: number; // meters of line folga when released
  desbiqueSide: number; // -1 or +1 spin direction
  desbiquePulse: number; // 0..1 decaying wave feedback for rabiola

  // Puxão state (LMB pressed: bico locked + taut line + acceleration along bico)
  isPulling: boolean;
  lockedBicoAngle: number;
  lockedTrimYaw: number;
  diagonalTrimYaw: number;

  // Lost-kite drift timer
  lostTimer: number;

  // Optional per-kite line bounds (used when flying a cut kite by its remaining trailing piece)
  maxLineLength?: number | null;
  minLineLength?: number | null;

  // Recovered voada flight dynamics (natural recovery without auto-pull)
  isRecoveredVoada?: boolean;
  voadaInstability?: number; // 0 = steady, 1 = spinning/out-of-control voada needing manual recovery

  // Real rabiola tracking (initial meters vs remaining meters after picotadas)
  rabiolaMeters?: number;
  initialRabiolaMeters?: number;

  // Real physical obstacle snagging (wires, poles, trees, palms, buildings)
  obstacleSnagged?: boolean;
  snagKind?: ObstacleSnagKind | null;
  snagBy?: ObstacleSnagBy | null;
  snagObstacleId?: string | null;
  snagPartLabel?: string | null;
  snagAnchor?: { x: number; y: number; z: number } | null;
  snagNormal?: { x: number; y: number; z: number } | null;
  snagTangent?: { x: number; y: number; z: number } | null;
  snagResistance?: number;
  snagWindLoad?: number;
  snagReleaseCooldownSec?: number;
  snagRabiolaParamU?: number;
  snagPullHoldSec?: number;
  snagWireStrain?: number;
  snagQuickTugPulse?: number;
  snagTapCooldownSec?: number;
  puxaoHoldSec?: number;

  // Embolada (tangle in flight — shared identically by player & bots)
  emboladaActive?: boolean;
  emboladaAmount?: number; // 0..1 visual & physical severity
  emboladaUntangleProgress?: number; // 0..1 progress toward untangling
  emboladaSpinDir?: number; // -1 or +1 irregular crooked tumble direction
  emboladaStress?: number; // 0..1 accumulated stress from spin/maneuvers/low wind/crossing
  emboladaCooldownSec?: number; // prevents immediate re-tangle after untangling or launch

  // Emboloteira (rabiola wrapping onto own main line when spinning same direction)
  rabiolaWrapTurns?: number; // signed turns (-RABIOLA_WRAP_MAX_TURNS .. +RABIOLA_WRAP_MAX_TURNS)

  // Extra downward weight/drag when a falling bot kite is caught on this kite's rabiola
  extraHangingWeight?: number; // 0..1.5 normalized hanging load
}

export interface KiteControlInput {
  isPulling: boolean; // LMB held / mobile PUXAR held (false = Desbique when in playing)
  isSpinning?: boolean; // RMB 1-click toggle: true = spin bico, false = stop & smoothly return upright
  reelInSteps: number; // mouse wheel down / mobile -LINHA
  letOutSteps: number; // mouse wheel up
  titleTour?: boolean; // calm upright hover during title screen tour
  lineObstacleContact?: LineObstacleContact | null;
  reelSpeedMultiplier?: number; // e.g. 1.18..1.80 from equipped Manivela
  pullResponseMultiplier?: number; // e.g. 1.12..1.60 from equipped Manivela
  isManivelaEquipped?: boolean; // true when an equipped Manivela enables LMB-hold crank pulling
  isCarretilhaEquipped?: boolean; // true when an equipped Carretilha enables LMB-hold dedeira crank pulling
  modelId?: KiteModelId; // aerodynamic profile tuning per kite geometry
  customization?: KiteCustomizationConfig | null; // frame weights/dimensions affecting balance
  kiteScale?: number; // physical scale factor (e.g. 2.2 normal vs 2.95+ pipão/latão)
  isRecoveryPull?: boolean; // true while holding [T] PUXAR LINHA during physical line recovery
  playerAeroRealism?: boolean; // enables natural lateral pull bank/yaw, overhead stall & wind-based recovery (player only; preserves bot physics)
  windOverride?: { windX: number; windY: number; windZ: number } | null; // optional explicit local wind vector (e.g. calm/strong wind testing)
  lineCrossed?: boolean; // true while crossing another kite's line (raises embolada chance)
  emboladaEnabled?: boolean; // enables random embolada rolling (default true in flight, false in titleTour)
  emboladaRng?: () => number; // optional deterministic RNG for testing embolada
  extraHangingWeight?: number; // extra weight of an aparada kite hanging from this kite's rabiola
}

/**
 * Unified kite action interface bridging player controls and AI bots directly
 * onto real KiteControlInput actions executed by stepKitePhysics (zero fake physics or key simulation).
 */
export interface KiteActionsInterface {
  /** Executa puxão real (equivalente a segurar PUXAR / LMB). */
  puxar(): void;
  /** Solta o puxão entrando em desbique real e alternando o lado do tenteio. */
  soltarTenteio(): void;
  /** Ativa giro/direcionamento real do bico para um lado (-1/+1) quando em desbique. */
  girarBico(direcao?: -1 | 1): void;
  /** Interrompe o giro contínuo deixando o bico estabilizar naturalmente. */
  pararGiro(): void;
  /** Recolhe linha pela carretilha/manivela em passos reais. */
  recolherLinha(steps: number): void;
  /** Solta linha (largada/descarregar) em passos reais. */
  soltarLinha(steps: number): void;
  /** Zera comandos de variação de comprimento de linha para este frame. */
  manterLinha(): void;
  /** Configura estado de equipamento/contato real da linha para o frame. */
  definirContexto(opts: {
    modelId?: KiteModelId;
    customization?: KiteCustomizationConfig | null;
    kiteScale?: number;
    isCarretilhaEquipped?: boolean;
    isManivelaEquipped?: boolean;
    reelSpeedMultiplier?: number;
    pullResponseMultiplier?: number;
    lineObstacleContact?: LineObstacleContact | null;
  }): void;
  /** Retorna o KiteControlInput real consumido por stepKitePhysics. */
  getControlInput(): KiteControlInput;
  /** Reinicia o acumulador de ações para o próximo tick. */
  resetStep(): void;
}

export function createKiteActionsController(
  kite: KitePhysicsState,
  initialModelId: KiteModelId = 'tradicional',
): KiteActionsInterface {
  const input: KiteControlInput = {
    isPulling: false,
    isSpinning: false,
    reelInSteps: 0,
    letOutSteps: 0,
    lineObstacleContact: null,
    modelId: initialModelId,
  };

  return {
    puxar() {
      input.isPulling = true;
      input.isSpinning = false;
    },
    soltarTenteio() {
      input.isPulling = false;
    },
    girarBico(direcao?: -1 | 1) {
      if (direcao === -1 || direcao === 1) {
        if (!kite.isPulling) {
          kite.desbiqueSide = direcao;
        }
      }
      input.isSpinning = true;
    },
    pararGiro() {
      input.isSpinning = false;
    },
    recolherLinha(steps: number) {
      if (steps > 0) {
        input.reelInSteps += steps;
      }
    },
    soltarLinha(steps: number) {
      if (steps > 0) {
        input.letOutSteps += steps;
      }
    },
    manterLinha() {
      input.reelInSteps = 0;
      input.letOutSteps = 0;
    },
    definirContexto(opts) {
      if (opts.modelId !== undefined) input.modelId = opts.modelId;
      if (opts.customization !== undefined) input.customization = opts.customization;
      if (opts.kiteScale !== undefined) input.kiteScale = opts.kiteScale;
      if (opts.isCarretilhaEquipped !== undefined) {
        input.isCarretilhaEquipped = opts.isCarretilhaEquipped;
      }
      if (opts.isManivelaEquipped !== undefined) {
        input.isManivelaEquipped = opts.isManivelaEquipped;
      }
      if (opts.reelSpeedMultiplier !== undefined) {
        input.reelSpeedMultiplier = opts.reelSpeedMultiplier;
      }
      if (opts.pullResponseMultiplier !== undefined) {
        input.pullResponseMultiplier = opts.pullResponseMultiplier;
      }
      if (opts.lineObstacleContact !== undefined) {
        input.lineObstacleContact = opts.lineObstacleContact;
      }
    },
    getControlInput() {
      return input;
    },
    resetStep() {
      input.isPulling = false;
      input.isSpinning = false;
      input.reelInSteps = 0;
      input.letOutSteps = 0;
      input.lineObstacleContact = null;
    },
  };
}

interface ModelFlightTuning {
  liftMult: number;
  dragMult: number;
  lateralMult: number;
  thrustMult: number;
  maxSpeedMult: number;
}

const KITE_MODEL_FLIGHT_TUNING: Record<KiteModelId, ModelFlightTuning> = {
  tradicional: { liftMult: 1.0, dragMult: 1.0, lateralMult: 1.0, thrustMult: 1.0, maxSpeedMult: 1.0 },
  peixinho: { liftMult: 0.99, dragMult: 0.97, lateralMult: 1.08, thrustMult: 1.02, maxSpeedMult: 1.02 },
  flechinha: { liftMult: 0.97, dragMult: 0.96, lateralMult: 1.10, thrustMult: 1.05, maxSpeedMult: 1.04 },
  raia: { liftMult: 1.0, dragMult: 0.95, lateralMult: 1.14, thrustMult: 1.05, maxSpeedMult: 1.04 },
  raia_veloster: { liftMult: 0.97, dragMult: 0.90, lateralMult: 1.24, thrustMult: 1.12, maxSpeedMult: 1.09 },
};

export const KITE_PHYSICS_CONSTANTS = {
  minLineLength: 3.5,
  maxLineLength: 1000.0,
  initialLineLength: 15.5,
  collectMaxDistance: 10.5,
  gravity: 5.8,
  mass: 0.35,
  airDrag: 1.24,
  reelStepMeters: 1.52,
  reelRateMetersPerSec: 13.0,
  letOutRateMetersPerSec: 15.0,
  reelDistanceBoostSlope: 1.55,
  reelDistanceBoostThreshold: 3.2,
  reelMaxDistanceBoost: 62.0,
  reelPullGain: 2.35,
  reelPullMaxAccel: 30.0,
  desbiqueSlackMeters: 0.68,
  desbiqueSpinSpeedRad: 5.75, // ~330 deg/s crisp agile bico rotation for duel maneuvers
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface RabiolaLossProfile {
  hasInitialTail: boolean;
  lostFraction: number;
  instability: number; // 0 up to 50% loss, gradual 50%..85%, full 85%..100%
  tipWobble: number; // subtle progressive wobble for 1%..50% tip loss (0 when intact)
  allowLooseSpin: boolean; // strictly false before ~85% loss
}

/**
 * Computes progressive flight instability from actual remaining vs initial rabiola length:
 * - Intact (0% lost): steady (tipWobble = 0, instability = 0).
 * - Up to 50% lost: subtle progressive tip wobble ("bamba/instável no ar"), instability = 0, allowLooseSpin = false.
 * - 50%..85% lost: gradual progressive wobble/instability, NEVER full loose spin.
 * - >= 85% lost: full instability and natural loose spinning unlocked.
 */
export function computeRabiolaLossProfile(
  remainingMeters?: number,
  initialMeters?: number,
): RabiolaLossProfile {
  if (
    initialMeters === undefined ||
    initialMeters === null ||
    !Number.isFinite(initialMeters) ||
    initialMeters <= 0.5
  ) {
    return {
      hasInitialTail: false,
      lostFraction: 0,
      instability: 0,
      tipWobble: 0,
      allowLooseSpin: false,
    };
  }
  const rem =
    remainingMeters !== undefined && Number.isFinite(remainingMeters)
      ? Math.max(0, remainingMeters)
      : initialMeters;
  const lostFraction = clamp(1 - rem / initialMeters, 0, 1);
  if (lostFraction <= 0.5) {
    const tipWobble = lostFraction > 0.02 ? clamp((lostFraction / 0.5) * 0.28, 0, 0.28) : 0;
    return {
      hasInitialTail: true,
      lostFraction,
      instability: 0,
      tipWobble,
      allowLooseSpin: false,
    };
  }
  if (lostFraction < 0.85) {
    const t = (lostFraction - 0.5) / 0.35;
    const instability = clamp(t * (0.62 + 0.16 * t), 0, 0.78);
    return {
      hasInitialTail: true,
      lostFraction,
      instability,
      tipWobble: 0.28,
      allowLooseSpin: false,
    };
  }
  const spinT = (lostFraction - 0.85) / 0.15;
  return {
    hasInitialTail: true,
    lostFraction,
    instability: clamp(0.84 + spinT * 0.16, 0.84, 1.0),
    tipWobble: 0.28,
    allowLooseSpin: true,
  };
}

export interface KitePhysicalBalanceProfile {
  massInertia: number;
  snakeSwayAmpRad: number; // natural aerodynamic bico weave amplitude when calm aloft
  snakeFreqRad: number; // primary vortex-shedding frequency scaling
  snakeYawCoupling: number; // side-to-side yaw snake weave coupling
  snakeLateralForce: number; // aerodynamic lateral weave drive
  restoringStiffness: number;
  rotationalDamping: number;
}

/**
 * Derives physical rotational inertia and natural calm-hover snake-like bico motion
 * from kite model geometry, bamboo/frame dimensions, weight/scale, and preset.
 * - Peixinho: light & lively, sways markedly side-to-side like a snake.
 * - Carioca grande / Latão / Pipão: heavy frame inertia & damping, sways very little.
 * - Other models scale smoothly between light/agile and heavy/damped.
 */
export function resolveKitePhysicalBalanceProfile(
  modelId: KiteModelId = 'tradicional',
  customization?: KiteCustomizationConfig | null,
  kiteScale?: number,
): KitePhysicalBalanceProfile {
  const frame = customization?.frame;
  const presetId = frame?.presetId ?? '';
  const spineLenCm = frame?.spine?.lengthCm ?? 58;
  const upperLenCm = frame?.upper?.lengthCm ?? 44;
  const avgThickMm =
    ((frame?.spine?.thicknessMm ?? 4.0) +
      (frame?.upper?.thicknessMm ?? 3.4) +
      (frame?.lower?.thicknessMm ?? 3.0)) /
    3;
  const scaleFactor = clamp((kiteScale ?? 2.2) / 2.2, 0.8, 1.6);

  const isLargeCarioca =
    modelId === 'tradicional' &&
    (presetId === 'latao' ||
      presetId === 'latao_grande' ||
      presetId === 'pipao_murcho' ||
      spineLenCm >= 70 ||
      (kiteScale ?? 2.2) >= 2.6);

  // Dimensionless weight/size multiplier around 1.0 for standard 58cm kite
  const frameMass = clamp(
    ((spineLenCm * upperLenCm) / (58 * 44)) * (0.78 + avgThickMm * 0.065) * scaleFactor * scaleFactor,
    0.52,
    2.4,
  );

  if (modelId === 'peixinho') {
    const inertia = clamp(0.58 * (0.85 + frameMass * 0.18), 0.52, 0.78);
    return {
      massInertia: inertia,
      snakeSwayAmpRad: 0.34,
      snakeFreqRad: 2.38,
      snakeYawCoupling: 0.28,
      snakeLateralForce: 2.15,
      restoringStiffness: 8.6,
      rotationalDamping: 2.8,
    };
  }

  if (isLargeCarioca) {
    const sizeExtra = presetId === 'latao_grande' ? 1.15 : 1.0;
    const inertia = clamp(1.52 * Math.max(1.0, frameMass * 0.72) * sizeExtra, 1.42, 2.35);
    return {
      massInertia: inertia,
      snakeSwayAmpRad: 0.022 / Math.sqrt(sizeExtra),
      snakeFreqRad: 1.08,
      snakeYawCoupling: 0.026,
      snakeLateralForce: 0.18,
      restoringStiffness: 12.2,
      rotationalDamping: 8.0,
    };
  }

  if (modelId === 'flechinha') {
    const inertia = clamp(0.76 * (0.85 + frameMass * 0.2), 0.65, 0.96);
    return {
      massInertia: inertia,
      snakeSwayAmpRad: 0.185,
      snakeFreqRad: 2.08,
      snakeYawCoupling: 0.17,
      snakeLateralForce: 1.35,
      restoringStiffness: 7.3,
      rotationalDamping: 4.8,
    };
  }

  if (modelId === 'raia' || modelId === 'raia_veloster') {
    const agility = modelId === 'raia_veloster' ? 1.16 : 1.0;
    const inertia = clamp(0.78 / Math.sqrt(agility) * (0.88 + frameMass * 0.16), 0.64, 0.98);
    return {
      massInertia: inertia,
      snakeSwayAmpRad: clamp(0.165 * agility, 0.14, 0.22),
      snakeFreqRad: 2.15 * Math.sqrt(agility),
      snakeYawCoupling: 0.16 * agility,
      snakeLateralForce: 1.35 * agility,
      restoringStiffness: 7.5,
      rotationalDamping: 4.7,
    };
  }

  // Standard Carioca / Tradicional (scales smoothly with carrapeta vs heavier frames)
  const inertia = clamp(frameMass, 0.75, 1.38);
  const ampScale = clamp(1 / inertia, 0.62, 1.38);
  return {
    massInertia: inertia,
    snakeSwayAmpRad: clamp(0.080 * ampScale, 0.042, 0.115),
    snakeFreqRad: clamp(1.75 / Math.sqrt(inertia), 1.35, 2.05),
    snakeYawCoupling: clamp(0.095 * ampScale, 0.05, 0.14),
    snakeLateralForce: clamp(0.72 * ampScale, 0.35, 1.05),
    restoringStiffness: clamp(8.2 * Math.sqrt(inertia), 7.2, 10.2),
    rotationalDamping: clamp(5.6 * Math.sqrt(inertia), 4.9, 7.0),
  };
}

/**
 * Evaluates wind velocity at world (x, z) and elapsedTime:
 * - Favela, Bairro, Estrada, Festival & Mata keep the classic prevailing N->S (+Z) wind.
 * - Inside Pipão Rabioludo (Arena Livre & Canavial), wind blows from the open Arena (+X East)
 *   straight toward and across the giant Canavial.
 */
export function evaluateWindFieldAt(
  x: number,
  z: number,
  elapsedTime: number,
): { windX: number; windY: number; windZ: number; windSpeedKmh: number } {
  const gustA =
    Math.sin(elapsedTime * 0.45) * 1.45 +
    Math.cos(elapsedTime * 1.15) * 0.65 +
    Math.sin(elapsedTime * 2.15 + 0.8) * 0.34;
  const gustCross =
    Math.sin(elapsedTime * 0.32 + 1.2) * 1.35 +
    Math.cos(elapsedTime * 0.88 - 0.5) * 0.48;
  const thermalUp =
    0.72 + Math.sin(elapsedTime * 0.6) * 0.38 + Math.cos(elapsedTime * 1.42) * 0.18;

  const baseWindX = 1.15 + gustCross;
  const baseWindZ = 7.45 + gustA;

  // Smooth regional blend into Pipão Rabioludo (Arena x:740..1060, Canavial x:1120..2560, z:1510..2720)
  let pipaoWeight = 0;
  if (x > 340 && z > 1220 && z < 3080) {
    const wx = smoothstep(340, 500, x);
    const wzNorth = smoothstep(1220, 1380, z);
    const wzSouth = 1 - smoothstep(2900, 3080, z);
    pipaoWeight = wx * wzNorth * wzSouth;
  }

  let windX = baseWindX;
  let windZ = baseWindZ;
  if (pipaoWeight > 0) {
    // Wind blows across the open Arena directly into/over the tall Canavial (+X East)
    const pipaoWindX = 7.55 + gustA;
    const pipaoWindZ = 0.65 + gustCross;
    windX = baseWindX + (pipaoWindX - baseWindX) * pipaoWeight;
    windZ = baseWindZ + (pipaoWindZ - baseWindZ) * pipaoWeight;
  }

  // Smooth regional blend into Morros e Estrada de Terra (x >= 1060, z < 880)
  // Drives trees, palms, bushes, wild grass, snagged kites, rabiolas, player kites & bots coherently.
  if (x > 920 && z < 900) {
    const wx = smoothstep(920, 1080, x);
    const wz = 1 - smoothstep(760, 900, z);
    const morrosWeight = wx * wz;
    if (morrosWeight > 0) {
      const dirRad = (MORROS_WIND_CONFIG.directionDeg * Math.PI) / 180;
      // Match getCompassInfo convention: 0° = North (-Z), 90° = East (+X), 73° = L (Rumo 73°)
      const dirX = Math.sin(dirRad);
      const dirZ = -Math.cos(dirRad);
      const rightX = -dirZ;
      const rightZ = dirX;
      const gAmp = MORROS_WIND_CONFIG.gustAmpMs;
      const cAmp = MORROS_WIND_CONFIG.crossGustAmpMs;
      const alongSpeed =
        MORROS_WIND_CONFIG.baseSpeedMs +
        Math.sin(elapsedTime * 0.42) * gAmp * 0.64 +
        Math.cos(elapsedTime * 1.08) * gAmp * 0.25 +
        Math.sin(elapsedTime * 2.05 + 0.6) * gAmp * 0.11;
      const crossGust =
        Math.sin(elapsedTime * 0.31 + 0.9) * cAmp * 0.72 +
        Math.cos(elapsedTime * 0.84 - 0.4) * cAmp * 0.28;
      const morrosWindX = dirX * alongSpeed + rightX * crossGust;
      const morrosWindZ = dirZ * alongSpeed + rightZ * crossGust;
      windX = windX + (morrosWindX - windX) * morrosWeight;
      windZ = windZ + (morrosWindZ - windZ) * morrosWeight;
    }
  }

  const windMag = Math.hypot(windX, thermalUp, windZ);
  return {
    windX,
    windY: thermalUp,
    windZ,
    windSpeedKmh: Math.round(windMag * 3.6),
  };
}

export function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Computes the world-space unit vector of the kite's bico (local +Y axis)
 * under Three.js Euler(pitch, yaw, roll, 'YXZ').
 */
export function computeBicoWorldDir(
  yaw: number,
  pitch: number,
  roll: number,
): { x: number; y: number; z: number } {
  const sinR = Math.sin(roll);
  const cosR = Math.cos(roll);
  const sinP = Math.sin(pitch);
  const cosP = Math.cos(pitch);
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  const lx = -sinR;
  const ly = cosR * cosP;
  const lz = cosR * sinP;

  const x = lx * cosY + lz * sinY;
  const y = ly;
  const z = -lx * sinY + lz * cosY;
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

export function getPlayerHandPosition(player: PlayerState): { x: number; y: number; z: number } {
  const sinY = Math.sin(player.yaw);
  const cosY = Math.cos(player.yaw);
  return {
    x: player.x - sinY * 0.45 + cosY * 0.28,
    y: player.y + 1.32,
    z: player.z - cosY * 0.45 - sinY * 0.28,
  };
}

export function createInitialKiteState(player: PlayerState): KitePhysicsState {
  const hand = getPlayerHandPosition(player);
  const sinY = Math.sin(player.yaw);
  const cosY = Math.cos(player.yaw);
  const dist = KITE_PHYSICS_CONSTANTS.initialLineLength;
  const horizDist = dist * 0.82;
  const heightOffset = dist * 0.52;

  const initYaw = player.yaw + 0.14;
  const initPitch = 0.28;
  const initBicoAngle = 0.05;
  const initRoll = -initBicoAngle;
  const bicoDir = computeBicoWorldDir(initYaw, initPitch, initRoll);

  const initWind = evaluateWindFieldAt(player.x, player.z, 0);

  return {
    mode: 'flying',
    x: hand.x - sinY * horizDist,
    y: hand.y + heightOffset,
    z: hand.z - cosY * horizDist,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: initYaw,
    pitch: initPitch,
    roll: initRoll,
    lineLength: dist,
    targetLineLength: dist,
    letOutSlack: 0,
    reelVelocity: 0,
    tension: 0.22,
    wingFlex: 0,
    windX: initWind.windX,
    windY: initWind.windY,
    windZ: initWind.windZ,
    windSpeedKmh: initWind.windSpeedKmh,
    bicoAngle: initBicoAngle,
    bicoAngVel: 0,
    bicoDirX: bicoDir.x,
    bicoDirY: bicoDir.y,
    bicoDirZ: bicoDir.z,
    desbiqueActive: false,
    isSpinning: false,
    desbiqueSlack: 0,
    desbiqueSide: 1,
    desbiquePulse: 0,
    isPulling: false,
    lockedBicoAngle: initBicoAngle,
    lockedTrimYaw: 0.14,
    diagonalTrimYaw: 0.14,
    lostTimer: 0,
    maxLineLength: null,
    minLineLength: null,
    isRecoveredVoada: false,
    voadaInstability: 0,
    rabiolaMeters: undefined,
    initialRabiolaMeters: undefined,
    obstacleSnagged: false,
    snagKind: null,
    snagBy: null,
    snagObstacleId: null,
    snagPartLabel: null,
    snagAnchor: null,
    snagNormal: null,
    snagTangent: null,
    snagResistance: 0,
    snagWindLoad: 0,
    snagReleaseCooldownSec: 0,
    snagRabiolaParamU: 0,
    snagPullHoldSec: 0,
    snagWireStrain: 0,
    snagQuickTugPulse: 0,
    snagTapCooldownSec: 0,
    emboladaActive: false,
    emboladaAmount: 0,
    emboladaUntangleProgress: 0,
    emboladaSpinDir: 1,
    emboladaStress: 0,
    emboladaCooldownSec: 6.0,
    rabiolaWrapTurns: 0,
    extraHangingWeight: 0,
  };
}

export function canCollectKite(kite: KitePhysicsState, player: PlayerState): boolean {
  if (kite.mode !== 'flying') return false;
  const hand = getPlayerHandPosition(player);
  const dist = Math.hypot(kite.x - hand.x, kite.y - hand.y, kite.z - hand.z);
  if (kite.maxLineLength != null && kite.maxLineLength > 0) {
    const closeThresh = Math.min(KITE_PHYSICS_CONSTANTS.collectMaxDistance, Math.max(4.5, kite.maxLineLength * 0.55));
    return dist <= closeThresh || kite.lineLength <= Math.min(4.0, kite.maxLineLength * 0.55);
  }
  return dist <= KITE_PHYSICS_CONSTANTS.collectMaxDistance || kite.lineLength <= 9.0;
}

export function clearFlyingKiteObstacleSnagFields(kite: KitePhysicsState): void {
  kite.obstacleSnagged = false;
  kite.snagKind = null;
  kite.snagBy = null;
  kite.snagObstacleId = null;
  kite.snagPartLabel = null;
  kite.snagAnchor = null;
  kite.snagNormal = null;
  kite.snagTangent = null;
  kite.snagResistance = 0;
  kite.snagWindLoad = 0;
  kite.snagRabiolaParamU = 0;
  kite.snagPullHoldSec = 0;
  kite.snagWireStrain = 0;
  kite.snagQuickTugPulse = 0;
  kite.snagTapCooldownSec = 0;
}

export function applyObstacleSnagToFlyingKite(
  kite: KitePhysicsState,
  hit: ObstacleSnagHit,
  groundHeightFn: (x: number, z: number) => number = () => 0,
): void {
  kite.obstacleSnagged = true;
  kite.snagKind = hit.snagKind;
  kite.snagBy = hit.snagBy;
  kite.snagObstacleId = hit.obstacleId;
  kite.snagPartLabel = hit.partLabel;
  kite.snagAnchor = { x: hit.contactPoint.x, y: hit.contactPoint.y, z: hit.contactPoint.z };
  kite.snagNormal = { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z };
  kite.snagTangent = { x: hit.tangent.x, y: hit.tangent.y, z: hit.tangent.z };
  kite.snagResistance = hit.resistance;
  kite.snagWindLoad = 0;
  kite.snagRabiolaParamU = hit.rabiolaParamU;
  kite.snagPullHoldSec = 0;
  kite.snagWireStrain = 0;
  kite.snagQuickTugPulse = 0;
  kite.snagTapCooldownSec = 0;

  const minFloorY = groundHeightFn(hit.contactPoint.x, hit.contactPoint.z) + 0.45;
  if (hit.snagBy === 'body') {
    if (hit.solidPushOut) {
      kite.x = hit.solidPushOut.x;
      kite.y = Math.max(minFloorY, hit.solidPushOut.y);
      kite.z = hit.solidPushOut.z;
    } else {
      kite.x = hit.contactPoint.x + hit.normal.x * 0.08;
      kite.y = Math.max(minFloorY, hit.contactPoint.y + hit.normal.y * 0.08);
      kite.z = hit.contactPoint.z + hit.normal.z * 0.08;
    }
  } else if (hit.snagBy === 'rabiola') {
    const rabMeters = Math.max(0.8, kite.rabiolaMeters ?? 4.0);
    const hangDrop = clamp(0.65 + (1 - hit.rabiolaParamU * 0.45) * rabMeters * 0.16, 0.65, 2.2);
    kite.y = Math.max(minFloorY, Math.min(kite.y, hit.contactPoint.y - hangDrop * 0.35));
  }
  kite.vx *= 0.12;
  kite.vy *= 0.12;
  kite.vz *= 0.12;
}

export function releaseFlyingKiteObstacleSnag(
  kite: KitePhysicsState,
  cooldownSec = 2.4,
): void {
  clearFlyingKiteObstacleSnagFields(kite);
  kite.snagReleaseCooldownSec = cooldownSec;
}

export function collectKite(kite: KitePhysicsState, playerState: PlayerState): boolean {
  if (!canCollectKite(kite, playerState)) return false;
  kite.mode = 'stowed';
  kite.vx = 0;
  kite.vy = 0;
  kite.vz = 0;
  kite.tension = 0;
  kite.wingFlex = 0;
  kite.letOutSlack = 0;
  kite.reelVelocity = 0;
  kite.desbiqueActive = false;
  kite.isSpinning = false;
  kite.desbiqueSlack = 0;
  kite.desbiquePulse = 0;
  kite.isPulling = false;
  kite.bicoAngVel = 0;
  kite.lostTimer = 0;
  kite.maxLineLength = null;
  kite.minLineLength = null;
  kite.isRecoveredVoada = false;
  kite.voadaInstability = 0;
  kite.emboladaActive = false;
  kite.emboladaAmount = 0;
  kite.emboladaUntangleProgress = 0;
  kite.emboladaStress = 0;
  kite.emboladaCooldownSec = 6.0;
  kite.rabiolaWrapTurns = 0;
  kite.extraHangingWeight = 0;
  clearFlyingKiteObstacleSnagFields(kite);
  kite.snagReleaseCooldownSec = 0;
  return true;
}

export function loseKite(kite: KitePhysicsState): boolean {
  if (kite.mode !== 'flying') return false;
  kite.mode = 'lost';
  kite.isPulling = false;
  kite.desbiqueActive = false;
  kite.isSpinning = false;
  kite.tension = 0;
  kite.wingFlex = 0;
  kite.letOutSlack = 0;
  kite.reelVelocity = 0;
  kite.desbiqueSlack = 0;
  kite.desbiquePulse = 0.85;
  kite.lostTimer = 0;
  kite.maxLineLength = null;
  kite.minLineLength = null;
  kite.isRecoveredVoada = false;
  kite.voadaInstability = 0;
  kite.emboladaActive = false;
  kite.emboladaAmount = 0;
  kite.emboladaUntangleProgress = 0;
  kite.emboladaStress = 0;
  kite.rabiolaWrapTurns = 0;
  kite.extraHangingWeight = 0;
  clearFlyingKiteObstacleSnagFields(kite);
  kite.snagReleaseCooldownSec = 0;
  kite.bicoAngVel = (kite.desbiqueSide >= 0 ? 1 : -1) * 2.8;
  // Detached kite loses tether restraint and begins drifting downwind
  kite.vx += kite.windX * 0.25;
  kite.vz += kite.windZ * 0.25;
  return true;
}

export function launchKite(
  kite: KitePhysicsState,
  player: PlayerState,
  availableMaxLineMeters?: number,
): boolean {
  if (kite.mode === 'flying') return false;
  if (availableMaxLineMeters !== undefined && availableMaxLineMeters < 2.0) {
    return false;
  }
  const hand = getPlayerHandPosition(player);
  const sinY = Math.sin(player.yaw);
  const cosY = Math.cos(player.yaw);

  kite.mode = 'flying';
  kite.maxLineLength =
    availableMaxLineMeters !== undefined && Number.isFinite(availableMaxLineMeters)
      ? Math.max(2.0, availableMaxLineMeters)
      : null;
  kite.minLineLength = null;
  kite.isRecoveredVoada = false;
  kite.voadaInstability = 0;
  kite.emboladaActive = false;
  kite.emboladaAmount = 0;
  kite.emboladaUntangleProgress = 0;
  kite.emboladaStress = 0;
  kite.emboladaCooldownSec = 6.0;
  kite.rabiolaWrapTurns = 0;
  kite.extraHangingWeight = 0;
  clearFlyingKiteObstacleSnagFields(kite);
  kite.snagReleaseCooldownSec = 0;
  const cap = kite.maxLineLength ?? KITE_PHYSICS_CONSTANTS.maxLineLength;
  const minInitial = Math.min(8.5, cap);
  const nextLen = Math.max(minInitial, Math.min(cap, Math.min(13.0, kite.lineLength || 10.5)));
  kite.lineLength = nextLen;
  kite.targetLineLength = nextLen;
  kite.letOutSlack = 0;
  kite.reelVelocity = 0;
  kite.lostTimer = 0;
  kite.x = hand.x - sinY * 3.8;
  kite.y = hand.y + 2.4;
  kite.z = hand.z - cosY * 3.8;
  kite.vx = -sinY * 3.2;
  kite.vy = 5.4;
  kite.vz = -cosY * 3.2;
  kite.yaw = player.yaw + 0.14;
  kite.pitch = 0.28;
  kite.bicoAngle = 0.05;
  kite.bicoAngVel = 0;
  kite.roll = -kite.bicoAngle;
  const dir = computeBicoWorldDir(kite.yaw, kite.pitch, kite.roll);
  kite.bicoDirX = dir.x;
  kite.bicoDirY = dir.y;
  kite.bicoDirZ = dir.z;
  kite.tension = 0.22;
  kite.wingFlex = 0;
  kite.desbiqueActive = true;
  kite.isSpinning = false;
  kite.desbiqueSlack = 0.25;
  kite.desbiquePulse = 0.5;
  kite.isPulling = false;
  kite.diagonalTrimYaw = 0.14;
  kite.lockedBicoAngle = kite.bicoAngle;
  kite.lockedTrimYaw = 0.14;
  const wLaunch = evaluateWindFieldAt(player.x, player.z, 0);
  kite.windX = wLaunch.windX;
  kite.windY = wLaunch.windY;
  kite.windZ = wLaunch.windZ;
  kite.windSpeedKmh = wLaunch.windSpeedKmh;
  return true;
}

/**
 * Transfers an airborne or fallen voada kite directly into manual hand-held flight
 * preserving its exact 3D coordinates, momentum, orientation, and trailing line bounds.
 * Never teleports or auto-pulls the kite toward the player.
 */
export function initKitePhysicsFromRecoveredVoada(
  kite: KitePhysicsState,
  player: PlayerState,
  cutState: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    pitch: number;
    roll: number;
    voadaStability?: number;
    voadaSpinDir?: number;
    voadaBicoAngVel?: number;
    rabiolaMeters?: number;
    initialRabiolaMeters?: number;
    obstacleSnagged?: boolean;
    treeSnagged?: boolean;
    snagKind?: KitePhysicsState['snagKind'];
    snagBy?: KitePhysicsState['snagBy'];
    snagObstacleId?: string | null;
    snagPartLabel?: string | null;
    snagAnchor?: { x: number; y: number; z: number } | null;
    snagNormal?: { x: number; y: number; z: number } | null;
    snagTangent?: { x: number; y: number; z: number } | null;
    snagResistance?: number;
    snagRabiolaParamU?: number | null;
    snagWindLoad?: number;
  },
  trailingLengthMeters: number,
  groundHeightFn: (x: number, z: number) => number = () => 0,
): void {
  const hand = getPlayerHandPosition(player);
  const distToHand = Math.hypot(cutState.x - hand.x, cutState.y - hand.y, cutState.z - hand.z);
  const maxLen = Math.max(1.2, trailingLengthMeters);
  const minLen = Math.min(1.4, maxLen * 0.4);
  const hasObstacleSnag = Boolean(
    (cutState.obstacleSnagged || cutState.treeSnagged) && cutState.snagAnchor,
  );
  const initLen = hasObstacleSnag
    ? clamp(Math.max(distToHand + 0.15, Math.min(maxLen, trailingLengthMeters)), minLen, maxLen)
    : clamp(Math.max(distToHand + 0.15, Math.min(maxLen, distToHand + 0.45)), minLen, maxLen);

  const stability = clamp(cutState.voadaStability ?? 0.65, 0.08, 1.0);
  const instability = clamp(1.0 - stability, 0, 1);

  kite.mode = 'flying';
  kite.x = cutState.x;
  kite.y = Math.max(groundHeightFn(cutState.x, cutState.z) + 0.45, cutState.y);
  kite.z = cutState.z;
  kite.vx = cutState.vx;
  kite.vy = cutState.vy;
  kite.vz = cutState.vz;
  kite.yaw = cutState.yaw;
  kite.pitch = cutState.pitch;
  kite.roll = cutState.roll;
  kite.bicoAngle = wrapAngle(-cutState.roll);
  kite.bicoAngVel = cutState.voadaBicoAngVel ?? 0;
  const dir = computeBicoWorldDir(kite.yaw, kite.pitch, kite.roll);
  kite.bicoDirX = dir.x;
  kite.bicoDirY = dir.y;
  kite.bicoDirZ = dir.z;

  kite.lineLength = initLen;
  kite.targetLineLength = initLen;
  kite.maxLineLength = maxLen;
  kite.minLineLength = minLen;
  kite.letOutSlack = 0.12;
  kite.reelVelocity = 0;
  kite.tension = clamp(0.14 + (distToHand / maxLen) * 0.22, 0.08, 0.55);
  kite.wingFlex = 0.06;
  kite.desbiqueActive = true;
  kite.isSpinning = false;
  kite.desbiqueSlack = Math.min(0.45, maxLen * 0.12);
  kite.desbiqueSide = (cutState.voadaSpinDir ?? 1) >= 0 ? 1 : -1;
  kite.desbiquePulse = 0.35;
  kite.isPulling = false;
  kite.lockedBicoAngle = kite.bicoAngle;
  const lineYaw = Math.atan2(hand.x - kite.x, hand.z - kite.z);
  kite.diagonalTrimYaw = wrapAngle(kite.yaw - lineYaw);
  kite.lockedTrimYaw = kite.diagonalTrimYaw;
  kite.lostTimer = 0;
  kite.isRecoveredVoada = true;
  kite.voadaInstability = instability;
  if (hasObstacleSnag && cutState.snagAnchor) {
    kite.obstacleSnagged = true;
    kite.snagKind = cutState.snagKind ?? (cutState.treeSnagged ? 'tree_canopy' : 'roof');
    kite.snagBy = cutState.snagBy ?? 'body';
    kite.snagObstacleId = cutState.snagObstacleId ?? null;
    kite.snagPartLabel = cutState.snagPartLabel ?? 'obstáculo';
    kite.snagAnchor = {
      x: cutState.snagAnchor.x,
      y: cutState.snagAnchor.y,
      z: cutState.snagAnchor.z,
    };
    kite.snagNormal = cutState.snagNormal
      ? { x: cutState.snagNormal.x, y: cutState.snagNormal.y, z: cutState.snagNormal.z }
      : { x: 0, y: 1, z: 0 };
    kite.snagTangent = cutState.snagTangent
      ? { x: cutState.snagTangent.x, y: cutState.snagTangent.y, z: cutState.snagTangent.z }
      : null;
    kite.snagResistance = Math.max(0.45, cutState.snagResistance ?? 0.9);
    kite.snagWindLoad = Math.max(0, cutState.snagWindLoad ?? 0);
    kite.snagRabiolaParamU = cutState.snagRabiolaParamU ?? 0.45;
    kite.snagPullHoldSec = 0;
    kite.snagWireStrain = 0;
    kite.snagQuickTugPulse = 0;
    kite.snagTapCooldownSec = 0;
  } else {
    clearFlyingKiteObstacleSnagFields(kite);
  }
  kite.snagReleaseCooldownSec = 0;
  if (cutState.rabiolaMeters !== undefined) {
    kite.rabiolaMeters = cutState.rabiolaMeters;
  }
  if (cutState.initialRabiolaMeters !== undefined) {
    kite.initialRabiolaMeters = cutState.initialRabiolaMeters;
  }

  const w = evaluateWindFieldAt(kite.x, kite.z, 0);
  kite.windX = w.windX;
  kite.windY = w.windY;
  kite.windZ = w.windZ;
  kite.windSpeedKmh = w.windSpeedKmh;
}

export interface KiteStepResult {
  enteredDesbique: boolean;
  enteredPuxao: boolean;
  retractedToGround: boolean;
  tenteioIntensity: number;
  tensionRate: number;
  letOutBlocked?: boolean;
  snagReleased?: boolean;
  snagWireSnap?: boolean;
  enteredEmbolada?: boolean;
  untangledEmbolada?: boolean;
}

export function stepKitePhysics(
  kite: KitePhysicsState,
  player: PlayerState,
  input: KiteControlInput,
  elapsedTime: number,
  rawDt: number,
  groundHeightFn: (x: number, z: number) => number,
): KiteStepResult {
  const dt = Math.min(rawDt, 0.05);
  const prevTension = kite.tension;
  let enteredDesbique = false;
  let enteredPuxao = false;
  let enteredEmbolada = false;
  let untangledEmbolada = false;

  if (kite.snagReleaseCooldownSec && kite.snagReleaseCooldownSec > 0) {
    kite.snagReleaseCooldownSec = Math.max(0, kite.snagReleaseCooldownSec - dt);
  }
  if (kite.emboladaCooldownSec && kite.emboladaCooldownSec > 0) {
    kite.emboladaCooldownSec = Math.max(0, kite.emboladaCooldownSec - dt);
  }

  // Dynamic wind field (N->S +Z across urban/Festival/Mata, and East +X across Pipão Rabioludo Arena -> Canavial)
  if (input.windOverride) {
    kite.windX = input.windOverride.windX * WIND_FORCE_MULTIPLIER;
    kite.windY = input.windOverride.windY * WIND_FORCE_MULTIPLIER;
    kite.windZ = input.windOverride.windZ * WIND_FORCE_MULTIPLIER;
    kite.windSpeedKmh = Math.round(
      Math.hypot(kite.windX, kite.windY, kite.windZ) * 3.6,
    );
  } else {
    const localWind = evaluateWindFieldAt(kite.x, kite.z, elapsedTime);
    kite.windX = localWind.windX * WIND_FORCE_MULTIPLIER;
    kite.windY = localWind.windY * WIND_FORCE_MULTIPLIER;
    kite.windZ = localWind.windZ * WIND_FORCE_MULTIPLIER;
    kite.windSpeedKmh = Math.round(
      Math.hypot(kite.windX, kite.windY, kite.windZ) * 3.6,
    );
  }

  if (kite.mode === 'stowed') {
    const hand = getPlayerHandPosition(player);
    kite.x = hand.x;
    kite.y = hand.y;
    kite.z = hand.z;
    kite.reelVelocity = 0;
    kite.letOutSlack = 0;
    return {
      enteredDesbique: false,
      enteredPuxao: false,
      retractedToGround: false,
      tenteioIntensity: 0,
      tensionRate: 0,
    };
  }

  if (kite.mode === 'lost') {
    kite.lostTimer += dt;
    kite.tension = 0;
    kite.wingFlex = 0;
    kite.reelVelocity = 0;
    kite.letOutSlack = 0;
    kite.isPulling = false;
    kite.desbiqueActive = false;

    // Detached kite sways, banks, and drifts away downwind under gravity & air drag
    const wHoriz = Math.hypot(kite.windX, kite.windZ);
    const wDirX = wHoriz > 0.08 ? kite.windX / wHoriz : 0;
    const wDirZ = wHoriz > 0.08 ? kite.windZ / wHoriz : 1;
    const swayWave = Math.sin(kite.lostTimer * 1.9 + kite.yaw);
    const relVx = kite.windX - kite.vx;
    const relVy = kite.windY - kite.vy;
    const relVz = kite.windZ - kite.vz;
    const ax = relVx * 0.92 + (-wDirZ) * swayWave * (0.95 + Math.min(1.2, wHoriz * 0.2));
    const ay =
      -KITE_PHYSICS_CONSTANTS.gravity * 0.42 +
      Math.cos(kite.lostTimer * 1.35) * 0.48 +
      relVy * 0.58 -
      kite.vy * 0.65;
    const az = relVz * 0.92 + wDirX * swayWave * (0.95 + Math.min(1.2, wHoriz * 0.2));
    kite.vx += ax * dt;
    kite.vy = Math.max(-1.85, kite.vy + ay * dt);
    kite.vz += az * dt;
    kite.x += kite.vx * dt;
    kite.y += kite.vy * dt;
    kite.z += kite.vz * dt;

    kite.bicoAngle = wrapAngle(kite.bicoAngle + kite.bicoAngVel * (0.65 + 0.35 * Math.sin(kite.lostTimer * 1.4)) * dt);
    kite.roll = -kite.bicoAngle + swayWave * 0.34;
    kite.pitch += (0.72 + Math.cos(kite.lostTimer * 1.5) * 0.18 - kite.pitch) * (1 - Math.exp(-2.6 * dt));
    kite.yaw = wrapAngle(kite.yaw + Math.sin(kite.lostTimer * 1.1) * 0.45 * dt);
    const bicoDir = computeBicoWorldDir(kite.yaw, kite.pitch, kite.roll);
    kite.bicoDirX = bicoDir.x;
    kite.bicoDirY = bicoDir.y;
    kite.bicoDirZ = bicoDir.z;

    const minFloor = groundHeightFn(kite.x, kite.z) + 0.35;
    if (kite.y < minFloor) {
      kite.y = minFloor;
      kite.vy = 0;
      kite.vx *= 0.85;
      kite.vz *= 0.85;
      kite.bicoAngVel *= 0.85;
    }

    return {
      enteredDesbique: false,
      enteredPuxao: false,
      retractedToGround: false,
      tenteioIntensity: 0,
      tensionRate: 0,
    };
  }

  const hand = getPlayerHandPosition(player);

  // If the flying kite is currently snagged in a real obstacle (wire, pole, tree, roof, antenna),
  // simulate live wind oscillation, pull tension, controlled tug release, or wire-saw line snap.
  if (kite.obstacleSnagged && kite.snagAnchor && !input.titleTour) {
    const anchor = kite.snagAnchor;
    const norm = kite.snagNormal ?? { x: 0, y: 1, z: 0 };
    const resistance = Math.max(0.45, kite.snagResistance ?? 0.9);
    const minLine = kite.minLineLength ?? 3.0;
    const maxLine = kite.maxLineLength ?? KITE_PHYSICS_CONSTANTS.maxLineLength;
    const isRecoveryPull = Boolean(input.isRecoveryPull);
    const effectivePull = Boolean(input.isPulling || isRecoveryPull);

    const TAP_HOLD_THRESHOLD_SEC = 0.26;
    if ((kite.snagTapCooldownSec ?? 0) > 0) {
      kite.snagTapCooldownSec = Math.max(0, (kite.snagTapCooldownSec ?? 0) - dt);
    }
    kite.snagQuickTugPulse = (kite.snagQuickTugPulse ?? 0) * Math.exp(-8.5 * dt);

    if (effectivePull && !kite.isPulling) enteredPuxao = true;
    else if (!effectivePull && kite.isPulling) enteredDesbique = true;
    kite.isPulling = effectivePull;
    kite.desbiqueActive = !kite.isPulling;
    kite.isSpinning = Boolean(input.isSpinning);

    if (enteredPuxao) {
      kite.snagPullHoldSec = 0;
      if ((kite.snagTapCooldownSec ?? 0) <= 0) {
        kite.snagTapCooldownSec = 0.06;
        kite.snagQuickTugPulse = 1.0;
        kite.snagWindLoad = (kite.snagWindLoad ?? 0) + 0.36 * resistance;
      }
    }
    if (kite.isPulling) {
      kite.snagPullHoldSec = (kite.snagPullHoldSec ?? 0) + dt;
    } else {
      kite.snagPullHoldSec = 0;
      kite.snagWireStrain = Math.max(0, (kite.snagWireStrain ?? 0) - dt * 0.72);
    }
    const isSustainedWirePull =
      kite.snagKind === 'power_wire' &&
      !isRecoveryPull &&
      kite.isPulling &&
      (kite.snagPullHoldSec ?? 0) >= TAP_HOLD_THRESHOLD_SEC;

    // Wind + pull tug directions around the real contact point
    const dxHand = hand.x - kite.x;
    const dyHand = hand.y - kite.y;
    const dzHand = hand.z - kite.z;
    const distHand = Math.hypot(dxHand, dyHand, dzHand) || 1;
    const dirHandX = dxHand / distHand;
    const dirHandY = dyHand / distHand;
    const dirHandZ = dzHand / distHand;
    const dirDotNorm = dirHandX * norm.x + dirHandY * norm.y + dirHandZ * norm.z;

    if (isRecoveryPull) {
      // Holding [T] progressively takes in slack & slides the snagged kite tangentially along the obstacle/wire
      const minRecoverLen = Math.max(minLine, distHand - 0.15);
      kite.targetLineLength = clamp(
        Math.min(kite.targetLineLength, Math.max(minRecoverLen, kite.lineLength - 2.6 * dt)),
        minLine,
        maxLine,
      );

      let slideX: number;
      let slideY: number;
      let slideZ: number;
      if (kite.snagKind === 'power_wire' && kite.snagTangent) {
        const tang = kite.snagTangent;
        const tDot = dirHandX * tang.x + dirHandY * tang.y + dirHandZ * tang.z;
        const sign = tDot >= 0 ? 1 : -1;
        slideX = tang.x * sign;
        slideY = tang.y * sign + dirHandY * 0.14;
        slideZ = tang.z * sign;
      } else {
        const blockInward = Math.min(0, dirDotNorm);
        slideX = dirHandX - norm.x * blockInward + norm.x * 0.16;
        slideY = dirHandY - norm.y * blockInward + norm.y * 0.16;
        slideZ = dirHandZ - norm.z * blockInward + norm.z * 0.16;
      }
      const slideLen = Math.hypot(slideX, slideY, slideZ);
      if (slideLen > 1e-4) {
        const slideSpeed =
          clamp((0.55 + Math.max(0, dirDotNorm) * 0.45) / Math.max(0.65, resistance), 0.35, 1.05) *
          dt;
        anchor.x += (slideX / slideLen) * slideSpeed;
        anchor.y = Math.max(groundHeightFn(anchor.x, anchor.z) + 0.45, anchor.y + (slideY / slideLen) * slideSpeed);
        anchor.z += (slideZ / slideLen) * slideSpeed;
      }
    }

    // Line length adjustments still operate naturally while anchored
    if (input.reelInSteps > 0) {
      kite.targetLineLength = clamp(kite.targetLineLength - input.reelInSteps * 0.9, minLine, maxLine);
    }
    if (input.letOutSteps > 0) {
      kite.targetLineLength = clamp(kite.targetLineLength + input.letOutSteps * 1.4, minLine, maxLine);
    }
    const prevLenSnag = kite.lineLength;
    const lenDelta = kite.targetLineLength - kite.lineLength;
    kite.lineLength = clamp(
      kite.lineLength + clamp(lenDelta, -9.0 * dt, 14.0 * dt),
      minLine,
      maxLine,
    );
    kite.reelVelocity = dt > 1e-5 ? (prevLenSnag - kite.lineLength) / dt : 0;

    const windHoriz = Math.hypot(kite.windX, kite.windZ);
    const wDirX = windHoriz > 0.1 ? kite.windX / windHoriz : 0;
    const wDirZ = windHoriz > 0.1 ? kite.windZ / windHoriz : 1;
    const swayA = Math.sin(elapsedTime * (2.6 + windHoriz * 0.14) + kite.yaw);
    const swayB = Math.cos(elapsedTime * 3.9 + kite.pitch);

    const isRabHang = kite.snagBy === 'rabiola';
    const hangDrop = isRabHang
      ? clamp(0.65 + (1 - (kite.snagRabiolaParamU ?? 0.45) * 0.45) * Math.max(0.8, kite.rabiolaMeters ?? 4.0) * 0.16, 0.65, 2.2)
      : 0;
    const tugPulse = kite.snagQuickTugPulse ?? 0;
    const holdExtra = isSustainedWirePull
      ? Math.min(0.24, ((kite.snagPullHoldSec ?? 0) - TAP_HOLD_THRESHOLD_SEC) * 0.22)
      : isRecoveryPull
        ? Math.min(0.28, (kite.snagPullHoldSec ?? 0) * 0.22)
        : 0;
    const tugOffset =
      (kite.isPulling ? 0.24 : kite.reelVelocity > 0.1 ? 0.14 : 0) +
      tugPulse * 0.24 +
      holdExtra;
    const restX =
      anchor.x +
      norm.x * (isRabHang ? 0.04 : 0.12) +
      wDirX * clamp(windHoriz * 0.045, 0.08, 0.52) +
      (-wDirZ) * swayA * clamp(0.06 + windHoriz * 0.018, 0.06, 0.28) +
      dirHandX * tugOffset;
    const restY =
      anchor.y -
      hangDrop +
      norm.y * (isRabHang ? 0.02 : 0.12) +
      swayB * (0.06 + windHoriz * 0.008) +
      dirHandY * tugOffset * 0.65;
    const restZ =
      anchor.z +
      norm.z * (isRabHang ? 0.04 : 0.12) +
      wDirZ * clamp(windHoriz * 0.045, 0.08, 0.52) +
      wDirX * swayA * clamp(0.06 + windHoriz * 0.018, 0.06, 0.28) +
      dirHandZ * tugOffset;

    const minFloorY = groundHeightFn(restX, restZ) + 0.4;
    const targetY = Math.max(minFloorY, restY);
    const blend = 1 - Math.exp(-10.5 * dt);
    const nextX = kite.x + (restX - kite.x) * blend;
    const nextY = kite.y + (targetY - kite.y) * blend;
    const nextZ = kite.z + (restZ - kite.z) * blend;
    kite.vx = dt > 1e-5 ? (nextX - kite.x) / dt : 0;
    kite.vy = dt > 1e-5 ? (nextY - kite.y) / dt : 0;
    kite.vz = dt > 1e-5 ? (nextZ - kite.z) / dt : 0;
    kite.x = nextX;
    kite.y = nextY;
    kite.z = nextZ;

    // Live structural flutter & rock while pinned
    const spinOsc = kite.isSpinning ? Math.sin(elapsedTime * 7.2) * 0.26 : 0;
    const tapShake = tugPulse * Math.sin(elapsedTime * 28.0) * 0.38;
    kite.roll = wrapAngle(swayA * (0.24 + windHoriz * 0.016) + spinOsc + tapShake);
    kite.pitch = clamp(
      (isRabHang ? -0.45 : -0.22) +
        swayB * 0.14 +
        (kite.isPulling ? 0.16 : 0) +
        tugPulse * 0.18,
      -0.85,
      0.55,
    );
    kite.yaw = wrapAngle(Math.atan2(-wDirX, -wDirZ) + swayA * 0.22);
    kite.bicoAngle = wrapAngle(-kite.roll);
    const bicoDir = computeBicoWorldDir(kite.yaw, kite.pitch, kite.roll);
    kite.bicoDirX = bicoDir.x;
    kite.bicoDirY = bicoDir.y;
    kite.bicoDirZ = bicoDir.z;

    const pullStretch = clamp((distHand - kite.lineLength) * 0.35, 0, 0.45);
    const sustainedRamp = isSustainedWirePull
      ? Math.min(0.32, ((kite.snagPullHoldSec ?? 0) - TAP_HOLD_THRESHOLD_SEC) * 0.36)
      : 0;
    const rawTargetTension =
      0.24 +
      windHoriz * 0.025 +
      (kite.isPulling ? (isSustainedWirePull ? 0.42 + sustainedRamp : isRecoveryPull ? 0.48 : 0.32) : 0) +
      (kite.reelVelocity > 0.2 ? 0.24 : 0) +
      pullStretch;
    const tensionCap =
      kite.snagKind === 'power_wire' && !isRecoveryPull && kite.isPulling && !isSustainedWirePull
        ? 0.66
        : 1.0;
    const targetTension = clamp(rawTargetTension, 0.12, tensionCap);
    kite.tension += (targetTension - kite.tension) * (1 - Math.exp(-(isSustainedWirePull ? 7.5 : 12.0) * dt));
    kite.wingFlex = clamp(0.18 + kite.tension * 0.62, 0, 0.92);

    if (isSustainedWirePull) {
      // Sustained LMB hold against power_wire progressively builds line strain until snapping
      const strainRate =
        (0.56 + Math.max(0, kite.tension - 0.72) * 1.75) / Math.max(0.55, resistance);
      kite.snagWireStrain = (kite.snagWireStrain ?? 0) + strainRate * dt;
      if (kite.snagWireStrain >= 1.0) {
        return {
          enteredDesbique,
          enteredPuxao,
          retractedToGround: false,
          tenteioIntensity: 0.85,
          tensionRate: dt > 1e-5 ? (kite.tension - prevTension) / dt : 0,
          snagWireSnap: true,
        };
      }
    } else {
      // Quick light LMB taps, wind gusts, tenteio work, or [T] physical recovery pull shake the kite loose without snapping the main line
      const gustStress = Math.max(0, windHoriz - 8.2) * 0.32;
      const recoveryWork = isRecoveryPull ? 0.85 + Math.max(0, dirDotNorm) * 0.45 : 0;
      const gentleWork =
        recoveryWork +
        (kite.isSpinning ? 0.42 : 0) +
        (kite.reelVelocity > 0.2 ? 0.38 : 0) +
        (!isRecoveryPull && kite.isPulling && kite.snagKind !== 'power_wire' ? 0.55 : 0);
      kite.snagWindLoad = (kite.snagWindLoad ?? 0) + (gustStress + gentleWork) * dt;
    }

    const releaseThresh = 1.65 * resistance;
    if ((kite.snagWindLoad ?? 0) >= releaseThresh) {
      releaseFlyingKiteObstacleSnag(kite, 2.5);
      if (isRecoveryPull) {
        kite.vx = dirHandX * 1.65 + norm.x * 0.85 + kite.windX * 0.25;
        kite.vy = Math.max(-0.45, dirHandY * 0.85 + norm.y * 0.65);
        kite.vz = dirHandZ * 1.65 + norm.z * 0.85 + kite.windZ * 0.25;
      } else {
        kite.vx = dirHandX * 1.4 + kite.windX * 0.25;
        kite.vy = -1.2;
        kite.vz = dirHandZ * 1.4 + kite.windZ * 0.25;
      }
      return {
        enteredDesbique,
        enteredPuxao,
        retractedToGround: false,
        tenteioIntensity: 0.45,
        tensionRate: dt > 1e-5 ? (kite.tension - prevTension) / dt : 0,
        snagReleased: true,
      };
    }

    return {
      enteredDesbique,
      enteredPuxao,
      retractedToGround: false,
      tenteioIntensity: kite.isSpinning ? 0.4 : 0.12,
      tensionRate: dt > 1e-5 ? (kite.tension - prevTension) / dt : 0,
    };
  }

  // 1. Progressive line length adjustments (Scroll Down = reel in, Scroll Up = let out)
  const effectiveMaxLine =
    kite.maxLineLength != null && Number.isFinite(kite.maxLineLength)
      ? Math.max(0, kite.maxLineLength)
      : KITE_PHYSICS_CONSTANTS.maxLineLength;
  const effectiveMinLine =
    kite.minLineLength != null && kite.minLineLength > 0
      ? Math.min(kite.minLineLength, effectiveMaxLine)
      : Math.min(KITE_PHYSICS_CONSTANTS.minLineLength, effectiveMaxLine);

  const reelSpeedMult = clamp(input.reelSpeedMultiplier ?? 1.0, 0.5, 2.5);
  const pullResponseMult = clamp(input.pullResponseMultiplier ?? 1.0, 0.5, 2.2);

  // Scale wheel step smoothly as line reaches longer distances so 1000m-2000m+ feels responsive without losing short-range precision
  const longLineScale =
    kite.lineLength > 950
      ? 10.5
      : kite.lineLength > 380
      ? 6.5
      : kite.lineLength > 140
      ? 3.2
      : kite.lineLength > 45
      ? 2.0
      : 1.0;
  const wheelStep = KITE_PHYSICS_CONSTANTS.reelStepMeters * longLineScale * (0.6 + 0.4 * reelSpeedMult);

  const isManivelaCrankPull =
    Boolean(input.isManivelaEquipped) &&
    Boolean(input.isPulling) &&
    !input.titleTour &&
    input.letOutSteps <= 0;
  const isCarretilhaCrankPull =
    !isManivelaCrankPull &&
    Boolean(input.isCarretilhaEquipped) &&
    Boolean(input.isPulling) &&
    !input.titleTour &&
    input.letOutSteps <= 0;

  const snagContactEarly = input.lineObstacleContact;
  const hasActiveSnag =
    Boolean(snagContactEarly?.snagged && snagContactEarly.snagPoint) && !input.titleTour;
  let snagPathMinLine = effectiveMinLine;
  if (hasActiveSnag && snagContactEarly?.snagPoint) {
    const handNow = getPlayerHandPosition(player);
    const sp = snagContactEarly.snagPoint;
    const hToS = Math.hypot(sp.x - handNow.x, sp.y - handNow.y, sp.z - handNow.z);
    const sToK = Math.hypot(kite.x - sp.x, kite.y - sp.y, kite.z - sp.z);
    const dragNorm = clamp(snagContactEarly.dragStrength, 0.2, 1.0);
    // When snagged, player can reel out existing slack, but snag friction prevents collapsing line past the bent snag path
    snagPathMinLine = clamp(
      (hToS + sToK) * (0.94 + dragNorm * 0.045) - 0.15,
      effectiveMinLine,
      effectiveMaxLine,
    );
  }
  const activeReelMinLine = hasActiveSnag
    ? Math.min(kite.lineLength, Math.max(effectiveMinLine, snagPathMinLine))
    : effectiveMinLine;

  let reelResistanceForce = 0;
  if (isManivelaCrankPull || isCarretilhaCrankPull) {
    // Holding LMB with a Manivela or Carretilha cranks line in continuously through the single reeling solver
    const longLineCrankScale = Math.min(2.8, Math.sqrt(longLineScale));
    const snagSpeedScale = hasActiveSnag
      ? Math.max(0.18, 1 - clamp(snagContactEarly?.dragStrength ?? 0.6, 0.15, 1) * 0.72)
      : 1.0;
    const crankMetersPerSec =
      (isManivelaCrankPull ? 4.35 : 2.95) * reelSpeedMult * longLineCrankScale * snagSpeedScale;
    const baseTarget = Math.min(kite.targetLineLength, kite.lineLength);
    const nextTarget = Math.max(activeReelMinLine, baseTarget - crankMetersPerSec * dt);
    if (hasActiveSnag && nextTarget <= activeReelMinLine + 0.05) {
      reelResistanceForce = Math.max(reelResistanceForce, 0.42);
    }
    kite.targetLineLength = nextTarget;
  } else if (input.isRecoveryPull && !input.titleTour && input.letOutSteps <= 0) {
    // Holding [T] PUXAR LINHA smoothly reels in slack/line toward the player while respecting obstacle drape
    const snagSpeedScale = hasActiveSnag
      ? Math.max(0.24, 1 - clamp(snagContactEarly?.dragStrength ?? 0.6, 0.15, 1) * 0.65)
      : 1.0;
    const recoverMetersPerSec = 2.85 * reelSpeedMult * snagSpeedScale;
    const baseTarget = Math.min(kite.targetLineLength, kite.lineLength);
    const nextTarget = Math.max(activeReelMinLine, baseTarget - recoverMetersPerSec * dt);
    if (hasActiveSnag && nextTarget <= activeReelMinLine + 0.05) {
      reelResistanceForce = Math.max(reelResistanceForce, 0.34);
    }
    kite.targetLineLength = nextTarget;
  }

  if (input.reelInSteps > 0) {
    const baseTarget = Math.min(kite.targetLineLength, kite.lineLength);
    const snagReelFactor = hasActiveSnag
      ? Math.max(0.22, 1 - clamp(snagContactEarly?.dragStrength ?? 0.6, 0.15, 1) * 0.68)
      : 1.0;
    const nextTarget = Math.max(
      activeReelMinLine,
      baseTarget - input.reelInSteps * wheelStep * snagReelFactor,
    );
    if (hasActiveSnag && nextTarget <= activeReelMinLine + 0.05) {
      reelResistanceForce = Math.max(reelResistanceForce, 0.36);
    }
    kite.targetLineLength = nextTarget;
  }
  let letOutBlocked = false;
  if (input.letOutSteps > 0) {
    if (effectiveMaxLine <= 0.05 || kite.lineLength >= effectiveMaxLine - 0.05) {
      letOutBlocked = true;
    }
    const baseTarget = Math.max(kite.targetLineLength, kite.lineLength);
    kite.targetLineLength = Math.min(
      effectiveMaxLine,
      baseTarget + input.letOutSteps * wheelStep,
    );
  }
  kite.targetLineLength = clamp(kite.targetLineLength, activeReelMinLine, effectiveMaxLine);

  const prevLen = kite.lineLength;
  const lenDiff = kite.targetLineLength - kite.lineLength;
  if (Math.abs(lenDiff) > 0.002) {
    const baseRate =
      (lenDiff < 0
        ? KITE_PHYSICS_CONSTANTS.reelRateMetersPerSec
        : KITE_PHYSICS_CONSTANTS.letOutRateMetersPerSec) * reelSpeedMult;
    const boostThresh = KITE_PHYSICS_CONSTANTS.reelDistanceBoostThreshold;
    const maxBoostCap =
      lenDiff > 250
        ? KITE_PHYSICS_CONSTANTS.reelMaxDistanceBoost * 1.65
        : KITE_PHYSICS_CONSTANTS.reelMaxDistanceBoost;
    const distanceBoost =
      Math.abs(lenDiff) > boostThresh
        ? Math.min(
            maxBoostCap * reelSpeedMult,
            (Math.abs(lenDiff) - boostThresh) * KITE_PHYSICS_CONSTANTS.reelDistanceBoostSlope * reelSpeedMult,
          )
        : 0;
    const rate = baseRate + distanceBoost;
    const stepLen = Math.min(Math.abs(lenDiff), rate * dt);
    kite.lineLength += Math.sign(lenDiff) * stepLen;
  } else {
    kite.lineLength = kite.targetLineLength;
  }
  kite.lineLength = clamp(kite.lineLength, activeReelMinLine, effectiveMaxLine);

  const reeledDelta = Math.max(0, prevLen - kite.lineLength);
  const letOutDelta = Math.max(0, kite.lineLength - prevLen);
  kite.reelVelocity = dt > 1e-5 ? (prevLen - kite.lineLength) / dt : 0;

  if (letOutDelta > 0) {
    kite.letOutSlack = Math.min(0.85, kite.letOutSlack + letOutDelta * 1.12);
  } else {
    const slackRecoveryRate = input.isPulling ? 3.8 : 1.35;
    kite.letOutSlack = Math.max(0, kite.letOutSlack - dt * slackRecoveryRate);
  }

  kite.desbiquePulse = Math.max(0, kite.desbiquePulse - dt * 2.0);

  // 2. Local Orthonormal Basis Around Player's Line (with smooth zenith singularity protection)
  let toKiteX = kite.x - hand.x;
  let toKiteY = kite.y - hand.y;
  let toKiteZ = kite.z - hand.z;
  let dist = Math.hypot(toKiteX, toKiteY, toKiteZ) || 0.001;
  const dirX = toKiteX / dist;
  const dirY = toKiteY / dist;
  const dirZ = toKiteZ / dist;

  const horizDist = Math.hypot(toKiteX, toKiteZ);
  const horizRatio = clamp(horizDist / dist, 0, 1);
  let rightX = -dirZ;
  let rightZ = dirX;
  const rightLen = Math.hypot(rightX, rightZ);
  if (rightLen > 0.02) {
    rightX /= rightLen;
    rightZ /= rightLen;
  } else {
    // Directly overhead: derive a stable horizontal axis perpendicular to local wind
    const wHLen = Math.hypot(kite.windX, kite.windZ);
    if (wHLen > 0.05) {
      rightX = -kite.windZ / wHLen;
      rightZ = kite.windX / wHLen;
    } else {
      rightX = Math.cos(player.yaw);
      rightZ = -Math.sin(player.yaw);
    }
  }
  if (horizRatio < 0.22) {
    const wHLen = Math.hypot(kite.windX, kite.windZ);
    const fbX = wHLen > 0.05 ? -kite.windZ / wHLen : Math.cos(player.yaw);
    const fbZ = wHLen > 0.05 ? kite.windX / wHLen : -Math.sin(player.yaw);
    const zenBlend = 1 - smoothstep(0.03, 0.22, horizRatio);
    rightX = rightX * (1 - zenBlend) + fbX * zenBlend;
    rightZ = rightZ * (1 - zenBlend) + fbZ * zenBlend;
    const normZen = Math.hypot(rightX, rightZ) || 1;
    rightX /= normZen;
    rightZ /= normZen;
  }

  const usePlayerAero = Boolean(input.playerAeroRealism) && !input.titleTour;
  // Overhead stall factor: 0 below ~50° elevation, ramps smoothly to 1 near vertical (>~73°)
  const overheadFactor = usePlayerAero ? smoothstep(0.76, 0.955, dirY) : 0;
  // Player hand velocity component perpendicular to line (+ = pulling RIGHT, - = pulling LEFT)
  const handLatVel = usePlayerAero ? (player.vx ?? 0) * rightX + (player.vz ?? 0) * rightZ : 0;
  // Player hand velocity component along line (+ = walking away / pulling taut toward player)
  const handPullBackVel = usePlayerAero
    ? -((player.vx ?? 0) * dirX + (player.vy ?? 0) * dirY + (player.vz ?? 0) * dirZ)
    : 0;

  // 3. Relative Wind & Crosswind
  const relVx = kite.windX - kite.vx;
  const relVy = kite.windY - kite.vy;
  const relVz = kite.windZ - kite.vz;
  const relSpeed = Math.hypot(relVx, relVy, relVz);
  const crossWind = relVx * rightX + relVz * rightZ;

  const balanceProfile = resolveKitePhysicalBalanceProfile(
    input.modelId ?? 'tradicional',
    input.customization,
    input.kiteScale,
  );
  const rabLoss = computeRabiolaLossProfile(kite.rabiolaMeters, kite.initialRabiolaMeters);
  const windNormAloft = clamp(relSpeed / 7.5, 0.35, 1.35);

  // Aerodynamic vortex weave driven by local airspeed, spatial wind eddies, and frame inertia
  const spatialPhase = kite.x * 0.045 - kite.z * 0.038;
  const f1 = elapsedTime * balanceProfile.snakeFreqRad + spatialPhase * 0.4;
  const f2 = elapsedTime * (balanceProfile.snakeFreqRad * 1.61) + 0.95 + spatialPhase;
  const f3 = elapsedTime * (balanceProfile.snakeFreqRad * 0.58) - 0.55;
  const airWeaveScale = clamp(windNormAloft * 0.72 + clamp(relSpeed / 12, 0, 0.35), 0.25, 1.25);
  const snakeWave =
    (Math.sin(f1) * 0.62 + Math.sin(f2) * 0.24 + Math.cos(f3) * 0.14) *
    airWeaveScale;

  // 3b. EMBOLOTEIRA (rabiola enrolando na própria linha) & EMBOLADA (pipa embolada no ar)
  //     Mesma física e mesmas regras para jogador e bots.
  const hasActiveRabiola =
    input.modelId !== 'raia' &&
    input.modelId !== 'raia_veloster' &&
    (kite.rabiolaMeters === undefined || kite.rabiolaMeters > 0.35);

  let wrapTurns = kite.rabiolaWrapTurns ?? 0;
  if (!input.titleTour && hasActiveRabiola) {
    const angSpeed = kite.bicoAngVel;
    // Giro contínuo acumula voltas na mesma direção; girar ao contrário desenrola naturalmente.
    if (Math.abs(angSpeed) > 1.35) {
      wrapTurns += angSpeed * dt * RABIOLA_WRAP_RATE;
    } else if (Math.abs(wrapTurns) > 0.01 && Math.abs(angSpeed) < 0.8) {
      // Relaxamento natural muito leve quando estabilizada em vento firme
      const relaxSign = wrapTurns > 0 ? -1 : 1;
      const relaxRate = (letOutDelta > 0 ? 0.35 : 0.05) * (windNormAloft > 0.5 ? 1.0 : 0.5);
      wrapTurns += relaxSign * Math.min(Math.abs(wrapTurns), relaxRate * dt);
    }
    // Soltar linha desenrola a rabiola mais rapidamente
    if (letOutDelta > 0.005 || input.letOutSteps > 0) {
      const unwind = Math.min(Math.abs(wrapTurns), RABIOLA_WRAP_UNWIND_LETOUT * dt * (1 + letOutDelta * 0.6));
      wrapTurns -= Math.sign(wrapTurns) * unwind;
    }
    wrapTurns = clamp(wrapTurns, -RABIOLA_WRAP_MAX_TURNS, RABIOLA_WRAP_MAX_TURNS);
  } else if (!hasActiveRabiola) {
    wrapTurns = 0;
  }
  kite.rabiolaWrapTurns = wrapTurns;
  const wrapNorm = clamp(Math.abs(wrapTurns) / RABIOLA_WRAP_MAX_TURNS, 0, 1);

  // Embolada NUNCA acontece enquanto a pipa estiver sendo empinada (jogador ou bot).
  // Só pode acontecer ocasionalmente depois que a pipa é aparada/cortada (VOADA em kiteCruzo.ts).
  kite.emboladaStress = 0;
  kite.emboladaActive = false;
  kite.emboladaAmount = 0;
  kite.emboladaUntangleProgress = 0;
  const activeEmbolada = 0;
  const activeHangingWeight = clamp(input.extraHangingWeight ?? kite.extraHangingWeight ?? 0, 0, 1.5);
  kite.extraHangingWeight = activeHangingWeight;

  // Pre-compute action flags shared by sliced-tail rotation & lateral looping (player and bots)
  const isReelingInNow = input.reelInSteps > 0 || kite.reelVelocity > 0.18;
  const isLettingOutNow = letOutDelta > 0.005 || input.letOutSteps > 0 || kite.reelVelocity < -0.18;
  const isFastDumpNow =
    kite.reelVelocity < -2.2 ||
    input.letOutSteps >= 3 ||
    (kite.letOutSlack > 0.25 && isLettingOutNow);
  const slicedTailMassInv = 1 / Math.sqrt(balanceProfile.massInertia);
  const slicedTailLostFactor = rabLoss.allowLooseSpin
    ? 1.0 + clamp((rabLoss.lostFraction - 0.85) / 0.15, 0, 1) * 0.42
    : 1.0;
  const slicedWindFactor = 0.72 + 0.58 * windNormAloft;
  const slicedSpeedFactor = 0.82 + Math.min(0.48, relSpeed * 0.045);
  const slicedTensionFactor = 0.78 + 0.52 * clamp(prevTension, 0, 1);
  const slicedActionScale = input.isPulling
    ? 1.24
    : isReelingInNow
      ? 1.18 + Math.min(0.28, Math.max(0, kite.reelVelocity) * 0.045)
      : isFastDumpNow
        ? 1.06 + Math.min(0.24, Math.abs(Math.min(0, kite.reelVelocity)) * 0.03)
        : isLettingOutNow
          ? 0.96
          : 1.0;

  // 4. Direct State Machine:
  //    LMB PRESSED  => PUXÃO (lock bico cleanly, ramp line tension, accelerate smoothly along bico)
  //    LMB RELEASED => DESBIQUE (slack line; bico spins ONLY when RMB spin toggle is ON,
  //                    otherwise returns naturally to upright balance via aerodynamic damping)
  if (input.titleTour) {
    kite.isPulling = false;
    kite.puxaoHoldSec = 0;
    kite.desbiqueActive = false;
    kite.isSpinning = false;
    kite.desbiqueSlack = 0;
    const naturalWindTrim = clamp(crossWind * 0.045, -0.22, 0.22);
    const angleErr = wrapAngle(naturalWindTrim - kite.bicoAngle);
    kite.bicoAngVel += (angleErr * 7.2 - kite.bicoAngVel * 4.1) * dt;
    kite.bicoAngle = wrapAngle(kite.bicoAngle + kite.bicoAngVel * dt);
  } else if (input.isPulling) {
    if (!kite.isPulling) {
      // Transition into PUXÃO: lock bico direction cleanly & begin progressive tension ramp
      kite.lockedBicoAngle = kite.bicoAngle;
      kite.lockedTrimYaw = clamp(kite.diagonalTrimYaw, -0.14, 0.14);
      // Preserve real rotational momentum when tail is sliced/unstable so pulling never freezes the spin
      if (!rabLoss.allowLooseSpin && rabLoss.instability <= 0.01) {
        kite.bicoAngVel = 0;
      }
      kite.desbiqueActive = false;
      kite.desbiqueSlack = 0;
      kite.puxaoHoldSec = 0;
      enteredPuxao = true;
    }
    kite.puxaoHoldSec = (kite.puxaoHoldSec ?? 0) + dt;
    kite.isPulling = true;
    kite.isSpinning = Boolean(input.isSpinning);
    kite.desbiqueActive = false;
    if (rabLoss.allowLooseSpin) {
      // >=85% rabiola lost: pulling feeds tension & airspeed into fast unruly rotation (never stops spinning)
      const spinDir =
        kite.desbiquePulse > 0.3
          ? kite.desbiqueSide >= 0
            ? 1
            : -1
          : Math.abs(kite.bicoAngVel) > 0.85
            ? Math.sign(kite.bicoAngVel)
            : kite.desbiqueSide >= 0
              ? 1
              : -1;
      const pullVortex =
        0.84 +
        0.16 * Math.sin(elapsedTime * 3.1 + kite.bicoAngle * 0.5) +
        0.10 * Math.cos(elapsedTime * 1.85 + kite.yaw * 0.35);
      const baseSpin = clamp(
        5.35 *
          slicedTailLostFactor *
          slicedWindFactor *
          slicedSpeedFactor *
          slicedTensionFactor *
          slicedActionScale *
          slicedTailMassInv,
        4.2,
        8.2,
      );
      const aeroBias =
        Math.sin(kite.bicoAngle) * 0.82 + crossWind * 0.18 + handLatVel * 0.16;
      const pullTargetOmega = clamp(spinDir * baseSpin * pullVortex + aeroBias, -8.35, 8.35);
      const spinAccel = (pullTargetOmega - kite.bicoAngVel) * (4.4 + slicedTensionFactor * 1.4);
      kite.bicoAngVel = clamp(kite.bicoAngVel + spinAccel * dt, -8.35, 8.35);
      kite.bicoAngle = wrapAngle(kite.bicoAngle + kite.bicoAngVel * dt);
      kite.lockedBicoAngle = kite.bicoAngle;
    } else if (rabLoss.instability > 0.01) {
      // 50%..85% rabiola lost: even while pulling, the kite resists control and oscillates briskly
      const pullWobble =
        (Math.sin(elapsedTime * (3.2 + rabLoss.instability * 2.1) + kite.yaw * 0.4) * 0.44 +
          Math.cos(elapsedTime * 4.8) * 0.20) *
        rabLoss.instability *
        (0.75 + 0.45 * windNormAloft);
      const targetPullAngle = clamp(kite.lockedBicoAngle + pullWobble, -1.12, 1.12);
      const pullErr = wrapAngle(targetPullAngle - kite.bicoAngle);
      kite.bicoAngVel = clamp(
        kite.bicoAngVel + (pullErr * 9.0 - kite.bicoAngVel * 3.8) * dt,
        -3.6,
        3.6,
      );
      kite.bicoAngle = wrapAngle(kite.bicoAngle + kite.bicoAngVel * dt);
    } else {
      kite.bicoAngle = kite.lockedBicoAngle;
      kite.bicoAngVel = 0;
    }
  } else {
    // Left Button is RELEASED => DESBIQUE active (preserves slack line & low tension)
    if (kite.isPulling) {
      // Released after Puxão: alternate tenteio bias based on actual tension & airspeed (never fight loose-spin inertia)
      if (!rabLoss.allowLooseSpin) {
        kite.desbiqueSide = kite.desbiqueSide >= 0 ? -1 : 1;
      }
      const pullEnergy = clamp(prevTension * 0.8 + Math.min(0.45, Math.hypot(kite.vx, kite.vy, kite.vz) * 0.025), 0.35, 1.0);
      kite.desbiquePulse = pullEnergy;
      enteredDesbique = true;
    } else if (!kite.desbiqueActive) {
      kite.desbiquePulse = 0.45;
      enteredDesbique = true;
    }
    kite.puxaoHoldSec = 0;
    kite.isPulling = false;
    kite.desbiqueActive = true;
    const wantsSpin = Boolean(input.isSpinning);
    kite.isSpinning = wantsSpin;

    if (wantsSpin) {
      // Snappy bico rotation physics for rapid curve changes and duel feints
      // When tail is sliced (allowLooseSpin), player input influences direction without suppressing instability
      const targetSpin = kite.desbiqueSide * KITE_PHYSICS_CONSTANTS.desbiqueSpinSpeedRad;
      const gravityAssist = Math.sin(kite.bicoAngle) * 0.85;
      const windInfluence = crossWind * 0.16;
      const instabCarry = rabLoss.allowLooseSpin
        ? kite.desbiqueSide * 1.1 * slicedTailLostFactor * slicedWindFactor
        : 0;
      const desiredVel = clamp(targetSpin + gravityAssist + windInfluence + instabCarry, -8.35, 8.35);
      const spinAccel = (desiredVel - kite.bicoAngVel) * (rabLoss.allowLooseSpin ? 8.2 : 11.5);
      kite.bicoAngVel = clamp(kite.bicoAngVel + spinAccel * dt, -8.35, 8.35);
      kite.bicoAngle = wrapAngle(kite.bicoAngle + kite.bicoAngVel * dt);
    } else if (rabLoss.allowLooseSpin) {
      // >= ~85% rabiola lost: brisk physical rotation driven by missing tail, mass, wind, speed, tension,
      // reel-in, let-out, and fast discharge — stays active across every player & bot action
      const spinDir =
        kite.desbiquePulse > 0.3
          ? kite.desbiqueSide >= 0
            ? 1
            : -1
          : Math.abs(kite.bicoAngVel) > 0.85
            ? Math.sign(kite.bicoAngVel)
            : kite.desbiqueSide >= 0
              ? 1
              : -1;
      const vortexMod =
        0.82 +
        0.18 * Math.sin(elapsedTime * 2.7 + kite.bicoAngle * 0.45) +
        0.12 * Math.cos(elapsedTime * 1.55 + kite.yaw * 0.35);
      const baseSpin = clamp(
        5.1 *
          slicedTailLostFactor *
          slicedWindFactor *
          slicedSpeedFactor *
          slicedTensionFactor *
          slicedActionScale *
          slicedTailMassInv,
        4.0,
        8.15,
      );
      const aeroBias =
        Math.sin(kite.bicoAngle) * 0.78 + crossWind * 0.18 + handLatVel * 0.14;
      const looseTarget = clamp(spinDir * baseSpin * vortexMod + aeroBias, -8.35, 8.35);
      const spinResponse = 4.2 + windNormAloft * 0.9 + (isReelingInNow ? 0.8 : 0);
      kite.bicoAngVel = clamp(
        kite.bicoAngVel + ((looseTarget - kite.bicoAngVel) * spinResponse) * dt,
        -8.35,
        8.35,
      );
      kite.bicoAngle = wrapAngle(kite.bicoAngle + kite.bicoAngVel * dt);
    } else {
      // Idle / stopped spinning:
      // - If <= 50% rabiola lost: natural model-dependent snake motion aloft ("movimento de cobra no alto")
      // - If 50%..85% rabiola lost: progressive instability wobble (NO continuous loose spin yet!)
      const voadaInstability = kite.isRecoveredVoada ? clamp(kite.voadaInstability ?? 0, 0, 1) : 0;
      const rabInstab = rabLoss.instability;
      const snakeRestAngle = snakeWave * balanceProfile.snakeSwayAmpRad;
      const tailWindMod = 0.72 + 0.48 * windNormAloft;
      const tailWobbleAngle =
        rabInstab > 0
          ? (Math.sin(elapsedTime * (2.9 + rabInstab * 1.9) + kite.yaw * 0.4) *
              (0.24 + rabInstab * 0.72) +
              Math.cos(elapsedTime * 4.7) * (rabInstab * 0.30)) *
              tailWindMod
          : rabLoss.tipWobble > 0
          ? Math.sin(elapsedTime * 2.8 + kite.yaw * 0.45) * rabLoss.tipWobble * 0.78 * tailWindMod
          : 0;
      const voadaWobbleAngle = voadaInstability > 0 ? Math.sin(elapsedTime * 1.95) * voadaInstability * 0.32 : 0;

      // Crosswind trim scales inversely with rotational inertia so large heavy kites stay steady aloft
      const windTrimScale = clamp(0.030 / Math.pow(balanceProfile.massInertia, 1.35), 0.010, 0.048);
      const windTrimMax = clamp(0.068 / Math.pow(balanceProfile.massInertia, 1.25), 0.022, 0.11);
      const windTrim = clamp(crossWind * windTrimScale, -windTrimMax, windTrimMax);
      // Lateral pull banking when player drags/pulls the line sideways (0 when standing still)
      const pullLatVelNow = usePlayerAero ? kite.vx * rightX + kite.vz * rightZ : 0;
      const pullBankBias = usePlayerAero
        ? clamp(
            (handLatVel * 0.175 + pullLatVelNow * 0.036) *
              (0.45 + 0.55 * clamp(kite.tension * 1.6 + Math.max(0, kite.reelVelocity) * 0.05, 0, 1)) /
              Math.pow(balanceProfile.massInertia, 0.32),
            -0.84,
            0.84,
          )
        : 0;
      // Gentle wing rock as airflow collapses overhead
      const overheadRock =
        usePlayerAero && overheadFactor > 0.05
          ? Math.sin(elapsedTime * 2.6 + kite.yaw * 0.7) * overheadFactor * 0.28
          : 0;
      const baseRestClamp = rabInstab > 0 ? clamp(0.28 + rabInstab * 0.88, 0.28, 1.12) : Math.max(0.235, balanceProfile.snakeSwayAmpRad + 0.11);
      const restClamp = Math.max(
        baseRestClamp,
        Math.abs(pullBankBias) + (usePlayerAero ? overheadFactor * 0.28 : 0),
      );
      const naturalRestAngle = clamp(
        windTrim + snakeRestAngle + tailWobbleAngle + voadaWobbleAngle + pullBankBias + overheadRock,
        -restClamp,
        restClamp,
      );
      const angleErr = wrapAngle(naturalRestAngle - kite.bicoAngle);
      const controlLoss = clamp(activeEmbolada * 0.72 + wrapNorm * 0.34, 0, 0.85);
      const restoreGain =
        balanceProfile.restoringStiffness *
        (1 - Math.max(voadaInstability * 0.62, rabInstab * 0.54)) *
        (1 - overheadFactor * 0.38) *
        (1 - controlLoss);
      const emboloWobbleTorque =
        activeEmbolada > 0.04
          ? (kite.emboladaSpinDir ?? 1) *
              activeEmbolada *
              (2.35 + Math.sin(elapsedTime * 3.8 + kite.yaw * 0.6) * 1.45) +
            Math.cos(elapsedTime * 6.1) * activeEmbolada * 0.95
          : 0;
      const wrapWobbleTorque =
        wrapNorm > 0.12
          ? Math.sign(wrapTurns) * wrapNorm * (0.95 + Math.sin(elapsedTime * 3.1) * 0.55)
          : 0;
      const tensionDriftMod = 0.75 + 0.55 * clamp(kite.tension, 0, 1);
      const wobbleTorque =
        (voadaInstability > 0.05
          ? kite.desbiqueSide * voadaInstability * (1.25 + Math.sin(elapsedTime * 4.4) * 0.95)
          : rabInstab > 0.04
          ? ((Math.sin(elapsedTime * (3.6 + rabInstab * 2.2)) * rabInstab * 3.1 +
              kite.desbiqueSide * rabInstab * 0.85) *
              tailWindMod *
              tensionDriftMod) /
            Math.sqrt(balanceProfile.massInertia)
          : 0) +
        emboloWobbleTorque +
        wrapWobbleTorque;
      const dampGain = balanceProfile.rotationalDamping * (1 - rabInstab * 0.22 - activeEmbolada * 0.28);
      kite.bicoAngVel = clamp(
        kite.bicoAngVel + (angleErr * restoreGain + wobbleTorque - kite.bicoAngVel * dampGain) * dt,
        -8.2,
        8.2,
      );
      kite.bicoAngle = wrapAngle(kite.bicoAngle + kite.bicoAngVel * dt);

      // Before ~85% rabiola loss (and when RMB spin is off & not embolada), keep kite from spinning uncontrollably 360°
      if (
        rabLoss.hasInitialTail &&
        !rabLoss.allowLooseSpin &&
        activeEmbolada < 0.25 &&
        Math.abs(kite.bicoAngle) > 1.15 &&
        Math.abs(angleErr) > 0.4
      ) {
        kite.bicoAngle = clamp(kite.bicoAngle, -1.15, 1.15);
        kite.bicoAngVel *= 0.65;
      }
    }
  }

  // Recovered voada kites gradually recover stability when the player trims & tensions them into the wind,
  // while wild spinning or upside-down stalls keep instability elevated.
  let activeVoadaInstability = 0;
  if (kite.isRecoveredVoada) {
    let inst = clamp(kite.voadaInstability ?? 0, 0, 1);
    const windHoriz = Math.hypot(kite.windX, kite.windZ);
    const uprightControl =
      kite.bicoDirY > 0.25 &&
      (kite.isPulling || kite.tension > 0.24 || kite.reelVelocity > 0.2) &&
      windHoriz > 1.5;
    if (uprightControl && !kite.isSpinning && !rabLoss.allowLooseSpin) {
      inst = Math.max(0, inst - dt * (kite.isPulling ? 0.42 : 0.24));
    } else if (kite.bicoDirY < -0.15 && kite.tension < 0.22) {
      inst = Math.min(1, inst + dt * 0.16);
    }
    kite.voadaInstability = inst;
    activeVoadaInstability = inst;
  }

  // 5. Update Kite 3D Orientation & Compute World Bico Vector
  // Anchor belly/front (+Z, cabresto side) toward the active line tension point
  // (snagPoint when snagged on an obstacle, otherwise the player's/bot's hand).
  const tensionAnchor =
    hasActiveSnag && snagContactEarly?.snagPoint ? snagContactEarly.snagPoint : hand;
  const tensDx = tensionAnchor.x - kite.x;
  const tensDy = tensionAnchor.y - kite.y;
  const tensDz = tensionAnchor.z - kite.z;
  const tensHoriz = Math.hypot(tensDx, tensDz);
  const lineYaw =
    tensHoriz > 0.08
      ? Math.atan2(tensDx, tensDz)
      : Math.atan2(hand.x - kite.x, hand.z - kite.z);
  const tensionElev = Math.atan2(-tensDy, Math.max(0.06, tensHoriz));
  const speedHoriz = Math.hypot(kite.vx, kite.vz);
  const prevSpeed = Math.hypot(kite.vx, kite.vy, kite.vz);
  const lateralVel = kite.vx * rightX + kite.vz * rightZ;

  if (kite.isPulling) {
    // PUXÃO (mesmas regras vetoriais para jogador e bots):
    // - Frente/barriga (+Z / cabresto) sempre alinhada diretamente ao vetor de tensão da linha (hand - kite)
    //   usando elevação real e trim mínimo (<= ~6°), impedindo a pipa de ficar de lado ou de quina.
    // - Bico (+Y) acompanha a direção do puxão/movimento através do roll em torno do eixo +Z da linha.
    const safeLockedTrim = clamp(kite.lockedTrimYaw, -0.08, 0.08);
    kite.diagonalTrimYaw = safeLockedTrim;
    const bicoPre = computeBicoWorldDir(kite.yaw, kite.pitch, kite.roll);
    const bicoLatDir = bicoPre.x * rightX + bicoPre.z * rightZ;
    const tensionGain = 0.55 + clamp(kite.tension, 0, 1) * 0.45;
    const pullLatBank = clamp(
      (bicoLatDir * 0.20 +
        lateralVel * 0.018 +
        handLatVel * 0.036 +
        crossWind * 0.010) *
        tensionGain,
      -0.18,
      0.18,
    );
    const targetPullYaw = lineYaw + clamp(safeLockedTrim * 0.32 + pullLatBank * 0.22, -0.10, 0.10);
    const pullYawDiff = wrapAngle(targetPullYaw - kite.yaw);
    kite.yaw = wrapAngle(kite.yaw + pullYawDiff * (1 - Math.exp(-28.0 * dt)));

    // Keep roll aligned cleanly around the line tension axis (+Z)
    const targetPullRoll = rabLoss.allowLooseSpin
      ? wrapAngle(-kite.lockedBicoAngle)
      : wrapAngle(-kite.lockedBicoAngle - clamp(handLatVel * 0.035, -0.12, 0.12));
    const pullRollErr = wrapAngle(targetPullRoll - kite.roll);
    kite.roll = wrapAngle(kite.roll + pullRollErr * (1 - Math.exp(-24.0 * dt)));

    // Direct vector elevation alignment keeps belly squared toward reel/player while preserving snappy click impulse
    const clampedElev = clamp(tensionElev, 0, 1.38);
    const pullAttackBias = clamp(
      clamp(kite.tension, 0, 1) * 0.06 +
        Math.max(0, kite.reelVelocity) * 0.012 -
        overheadFactor * 0.08,
      -0.10,
      0.12,
    );
    const targetPitch = clamp(
      clampedElev * 0.71 + 0.08 + pullAttackBias,
      0.10,
      1.10,
    );
    kite.pitch += (targetPitch - kite.pitch) * (1 - Math.exp(-15.0 * dt));
  } else {
    // TENTEIO / DESBIQUE (sem puxar):
    // Estabiliza suavemente com a frente/cabresto voltada ao vetor de tensão da linha e o bico para cima.
    const turnBankYaw = usePlayerAero
      ? clamp(lateralVel * 0.014 + handLatVel * 0.020, -0.09, 0.09)
      : clamp(lateralVel * 0.012, -0.08, 0.08);
    const calmSnakeYaw =
      !kite.isSpinning && !input.titleTour
        ? snakeWave * Math.min(balanceProfile.snakeYawCoupling, 0.05)
        : 0;
    const maxTrimYaw = 0.12;
    const desiredTrimYaw = kite.desbiqueActive
      ? clamp(
          Math.sin(kite.bicoAngle) * 0.055 +
            crossWind * 0.012 +
            turnBankYaw +
            calmSnakeYaw,
          -maxTrimYaw,
          maxTrimYaw,
        )
      : clamp(crossWind * 0.012 + turnBankYaw + calmSnakeYaw, -0.09, 0.09);
    kite.diagonalTrimYaw +=
      (desiredTrimYaw - kite.diagonalTrimYaw) * (1 - Math.exp(-11.0 * dt));

    const targetYaw = lineYaw + kite.diagonalTrimYaw;
    const yawDiff = wrapAngle(targetYaw - kite.yaw);
    const rotBlend = 1 - Math.exp(-13.0 * dt);
    kite.yaw = wrapAngle(kite.yaw + yawDiff * rotBlend);

    // Check discharged line availability so the kite trims up and rides the wind outward naturally
    const preAvailableSlack = Math.max(0, kite.lineLength - dist);
    const preWindHoriz = Math.hypot(kite.windX, kite.windZ);
    const preSailAlpha =
      !input.titleTour && preWindHoriz > 0.8 && (letOutDelta > 0 || kite.letOutSlack > 0.04 || preAvailableSlack > 1.5)
        ? clamp(Math.max(0, preAvailableSlack - 0.5) / 8.0 + (letOutDelta > 0 ? 0.45 : 0), 0, 1)
        : 0;

    // Align belly toward line elevation (keeping dot(faceNormal, toHand) high while upright bicoDirY stays crisp)
    const divePitchDrop = clamp(kite.vy * 0.010, -0.07, 0.06);
    const pullFacePitch = usePlayerAero
      ? clamp(
          Math.max(0, kite.reelVelocity) * 0.018 + Math.max(0, handPullBackVel) * 0.024,
          0,
          0.14,
        )
      : 0;
    const overheadPitchDrop = usePlayerAero ? overheadFactor * 0.14 : 0;
    const elevFacePitch = clamp(tensionElev, 0, 1.25) * 0.42;
    const baseDesbiquePitch = clamp(
      0.14 +
        elevFacePitch +
        divePitchDrop +
        pullFacePitch -
        overheadPitchDrop +
        Math.sin(elapsedTime * 2.4 + kite.yaw) * 0.02,
      usePlayerAero ? 0.04 : 0.10,
      0.54,
    );
    const sailPitch = clamp(
      0.18 + elevFacePitch * 0.88 + divePitchDrop * 0.45 - overheadPitchDrop * 0.25 + Math.sin(elapsedTime * 1.9) * 0.02,
      0.14,
      0.54,
    );
    const targetPitch = kite.desbiqueActive
      ? baseDesbiquePitch + (sailPitch - baseDesbiquePitch) * preSailAlpha
      : clamp(0.14 + elevFacePitch + Math.min(0.08, speedHoriz * 0.008) + pullFacePitch - overheadPitchDrop, 0.08, 0.54);
    kite.pitch += (targetPitch - kite.pitch) * rotBlend;

    // Smoothly damped aerodynamic roll tracking bicoAngle (returns upright toward 0 when calm)
    const rollErr = wrapAngle(-kite.bicoAngle - kite.roll);
    const rollTrackSpeed = kite.isSpinning || rabLoss.allowLooseSpin ? 28.0 : 18.0;
    kite.roll = wrapAngle(kite.roll + rollErr * (1 - Math.exp(-rollTrackSpeed * dt)));
  }

  const bicoWorld = computeBicoWorldDir(kite.yaw, kite.pitch, kite.roll);
  kite.bicoDirX = bicoWorld.x;
  kite.bicoDirY = bicoWorld.y;
  kite.bicoDirZ = bicoWorld.z;

  // Aerodynamic sail-face normal & angle-of-attack wind pressure
  const faceNx = Math.sin(kite.yaw) * Math.cos(kite.pitch);
  const faceNy = -Math.sin(kite.pitch);
  const faceNz = Math.cos(kite.yaw) * Math.cos(kite.pitch);
  const sailAlignment =
    relSpeed > 0.05
      ? Math.abs((relVx * faceNx + relVy * faceNy + relVz * faceNz) / relSpeed)
      : 0.72;
  const sailPressure = usePlayerAero
    ? clamp(0.28 + sailAlignment * 0.96, 0.22, 1.24)
    : clamp(0.58 + sailAlignment * 0.66, 0.5, 1.24);

  // 6. Linear Forces (Gravity, Lift, Air Drag, Wind, Tension Coupling, Tenteio Carve, Puxão Thrust)
  // Tension on the bridle/line actively stabilizes & lifts the kite against the wind;
  // slack line during Desbique lowers bridle lift slightly while enabling fast banked carving.
  // Recovered voada kites must earn climb via tension/wind & cannot hover effortlessly at low altitude when wild.
  const lowAltBase = kite.isRecoveredVoada
    ? kite.y < hand.y + 4.5
      ? clamp(kite.tension * 2.8, 0.35, 2.2) * (1 - activeVoadaInstability * 0.55)
      : 0
    : kite.y < hand.y + 4.5
      ? 3.2
      : 0;
  const lowAltBuoyancy = usePlayerAero ? lowAltBase * (1 - overheadFactor * 0.78) : lowAltBase;
  const tensionInfluence = clamp(kite.tension, 0, 1);
  const totalInstability = Math.max(
    activeVoadaInstability,
    rabLoss.instability * 0.85,
    activeEmbolada * 0.95,
    wrapNorm * 0.55,
  );
  const voadaLiftPenalty =
    totalInstability > 0.02
      ? 1.0 - totalInstability * (kite.isPulling ? 0.14 : 0.28)
      : 1.0;
  // Embolada corta sustentação para queda lenta e balançando; emboloteira deixa a pipa mais pesada
  const emboladaLiftPenalty = 1.0 - activeEmbolada * 0.58 - wrapNorm * 0.18;
  const hangingPullDown = activeHangingWeight * 2.35;
  const modelTuning = KITE_MODEL_FLIGHT_TUNING[input.modelId ?? 'tradicional'];

  // Free-line discharge ("descarregar linha"): kite catches wind across its arched sail and climbs/travels outward
  // without stalling near ground level or requiring manual tenteios.
  const windHoriz = Math.hypot(kite.windX, kite.windZ);
  const availableSlack = Math.max(0, kite.lineLength - dist);
  const isDischargingLine =
    !kite.isPulling &&
    !input.titleTour &&
    windHoriz > 0.8 &&
    (letOutDelta > 0 || kite.letOutSlack > 0.04 || availableSlack > 1.5);
  const sailAlpha = isDischargingLine
    ? clamp(Math.max(0, availableSlack - 0.5) / 8.0 + (letOutDelta > 0 ? 0.45 : 0), 0, 1) *
      (1 - totalInstability * 0.38)
    : 0;

  // Natural overhead stall reduces sail lift progressively when kite arrives nearly straight above the player
  const overheadLiftMult = usePlayerAero
    ? 1 - overheadFactor * (kite.isPulling ? 0.58 : 0.80)
    : 1.0;
  const sailLiftScale = usePlayerAero
    ? 0.52 + sailPressure * 0.62
    : 0.9 + sailPressure * 0.18;
  const liftFactor =
    ((kite.desbiqueActive ? 0.92 : kite.isPulling ? 1.24 : 1.12) +
      (tensionInfluence - 0.25) * 0.16) *
    sailLiftScale *
    overheadLiftMult *
    voadaLiftPenalty *
    emboladaLiftPenalty *
    modelTuning.liftMult;
  const rawLiftAccel = usePlayerAero
    ? (1.15 + relSpeed * 1.48) * liftFactor + lowAltBuoyancy
    : (3.65 + relSpeed * 1.28) * liftFactor + lowAltBuoyancy;
  const targetSkyY =
    hand.y + clamp(Math.max(dist, Math.min(kite.lineLength, dist + 35)) * 0.32, 8.5, 420);
  const skyYDiff = targetSkyY - kite.y;
  const windClimbStrength = usePlayerAero
    ? clamp(windHoriz / 7.5, 0.18, 1.35)
    : clamp(windHoriz / 7.5, 0.7, 1.35);
  const steadyClimbLift =
    (KITE_PHYSICS_CONSTANTS.gravity + clamp(skyYDiff * 0.32, -1.8, 3.6)) *
    windClimbStrength *
    (usePlayerAero ? 1 - overheadFactor * 0.52 : 1.0) *
    emboladaLiftPenalty *
    modelTuning.liftMult;
  const liftAccel =
    sailAlpha > 0.01
      ? rawLiftAccel * (1 - sailAlpha * 0.72) + steadyClimbLift * (sailAlpha * 0.72)
      : rawLiftAccel;
  const windPushScale =
    (kite.desbiqueActive ? 1.16 : 1.38) *
    (0.92 + sailPressure * 0.16) *
    (usePlayerAero ? 1 - overheadFactor * 0.32 : 1.0);

  let ax = relVx * windPushScale;
  let ay = -KITE_PHYSICS_CONSTANTS.gravity - hangingPullDown + liftAccel + relVy * 0.96;
  let az = relVz * windPushScale;
  if (activeEmbolada > 0.04) {
    // Queda oscilante lenta (balançando de um lado para o outro, nunca despencando como pedra)
    const sway = Math.sin(elapsedTime * 3.1 + kite.yaw) * activeEmbolada * 3.8;
    ax += rightX * sway;
    az += rightZ * sway;
    // Resistência suave impede a pipa embolada de cair como objeto pesado
    if (kite.vy < -1.8) {
      ay += (-1.8 - kite.vy) * 1.45 * activeEmbolada;
    }
  }

  if (sailAlpha > 0.01) {
    const wDirX = kite.windX / windHoriz;
    const wDirZ = kite.windZ / windHoriz;
    const steerRatio = clamp(Math.sin(kite.bicoAngle) * 0.32, -0.32, 0.32);
    let sailDirX = wDirX + rightX * steerRatio;
    let sailDirZ = wDirZ + rightZ * steerRatio;
    const sailDirLen = Math.hypot(sailDirX, sailDirZ) || 1;
    sailDirX /= sailDirLen;
    sailDirZ /= sailDirLen;

    const sailAeroFactor =
      (0.84 + sailPressure * 0.22) *
      (1 - totalInstability * 0.35) *
      modelTuning.maxSpeedMult;
    const sailForwardAccel = usePlayerAero
      ? sailAlpha * (windHoriz * 4.2 + clamp(windHoriz / 6.5, 0.1, 1.35) * 14.5) * sailAeroFactor
      : sailAlpha * (windHoriz * 3.5 + 21.5) * sailAeroFactor;
    ax += sailDirX * sailForwardAccel;
    az += sailDirZ * sailForwardAccel;
  }

  // Real lateral line-pull force when the player moves/drags sideways while tethered
  if (usePlayerAero && Math.abs(handLatVel) > 0.15) {
    const latPullGrip = clamp(0.28 + tensionInfluence * 0.72 + (kite.isPulling ? 0.45 : 0), 0.2, 1.45);
    const latPullAccel = clamp(handLatVel * 2.15 * latPullGrip, -18, 18);
    ax += rightX * latPullAccel;
    az += rightZ * latPullAccel;
  }

  // Sliced or missing rabiola: smooth, inertial irregular circular looping in the plane perpendicular to the line.
  // Active for both player and bots; persists (attenuated) even while pulling, stronger with shorter tail, wind, tension, and speed.
  if (rabLoss.instability > 0.01) {
    let rabUpX = -dirX * dirY;
    let rabUpY = 1 - dirY * dirY;
    let rabUpZ = -dirZ * dirY;
    const rabUpLen = Math.hypot(rabUpX, rabUpY, rabUpZ);
    if (rabUpLen > 1e-4) {
      rabUpX /= rabUpLen;
      rabUpY /= rabUpLen;
      rabUpZ /= rabUpLen;
    } else {
      rabUpX = 0;
      rabUpY = 1;
      rabUpZ = 0;
    }

    const completeTailLoss = rabLoss.lostFraction >= 0.98 ? 1.38 : rabLoss.allowLooseSpin ? 1.18 : 1.0;
    const loopFreq = rabLoss.allowLooseSpin
      ? 2.25 + rabLoss.instability * 1.35 + 0.30 * windNormAloft
      : 1.75 + rabLoss.instability * 1.05 + 0.24 * windNormAloft;
    const loopPhase = elapsedTime * loopFreq + kite.yaw * 0.45 + (kite.desbiqueSide >= 0 ? 0 : Math.PI);
    const orbitRight =
      Math.cos(loopPhase) + 0.36 * Math.sin(loopPhase * 1.73 + 0.65);
    const orbitUp =
      Math.sin(loopPhase) + 0.30 * Math.cos(loopPhase * 1.41 - 0.8);
    const aeroDrive =
      (0.55 + 0.52 * windNormAloft) *
      (0.68 + 0.42 * tensionInfluence) *
      (0.72 + Math.min(0.52, relSpeed * 0.042));
    const pullKeepFactor = rabLoss.allowLooseSpin
      ? kite.isPulling
        ? 1.36
        : isReelingInNow
          ? 1.24
          : isFastDumpNow
            ? 1.12
            : isLettingOutNow
              ? 0.96
              : 1.06
      : kite.isPulling
        ? 0.92
        : 1.0;
    const loopAccel =
      rabLoss.instability * completeTailLoss * aeroDrive * pullKeepFactor * 4.8 /
      Math.sqrt(balanceProfile.massInertia);

    ax += rightX * orbitRight * loopAccel + rabUpX * orbitUp * loopAccel * 0.78;
    ay += rabUpY * orbitUp * loopAccel * 0.78;
    az += rightZ * orbitRight * loopAccel + rabUpZ * orbitUp * loopAccel * 0.78;
  }

  // Unstable recovered voadas or heavily cut rabiolas experience lateral shear & erratic wander
  const nonRabInstability = Math.max(activeVoadaInstability, activeEmbolada * 0.95, wrapNorm * 0.55);
  if (nonRabInstability > 0.05) {
    const shear =
      (Math.sin(elapsedTime * 3.7 + kite.bicoAngle) +
        0.45 * Math.cos(elapsedTime * 5.1 - kite.yaw)) *
      nonRabInstability *
      3.4;
    ax += rightX * shear;
    az += rightZ * shear;
  }

  // Calm hover lateral snake weave coupled with aerodynamic angle-of-attack balance
  if (kite.desbiqueActive && !kite.isSpinning && !input.titleTour && !kite.isPulling) {
    const snakeLat = snakeWave * balanceProfile.snakeLateralForce;
    ax += rightX * snakeLat;
    az += rightZ * snakeLat;
  }

  // Lateral aerodynamic carve & crisp tenteio response when tilted or flicking during Desbique
  if (kite.desbiqueActive && !input.titleTour) {
    const bankSin = Math.sin(kite.bicoAngle);
    const carveDrive =
      Math.abs(bankSin) > 0.08
        ? bankSin * (5.2 + Math.min(8.5, relSpeed * 0.95))
        : 0;
    const tenteioPulseDrive =
      kite.desbiquePulse > 0.04
        ? kite.desbiqueSide * kite.desbiquePulse * 7.2
        : 0;
    const lateralDrive = (carveDrive + tenteioPulseDrive) * modelTuning.lateralMult;
    ax += rightX * lateralDrive;
    az += rightZ * lateralDrive;

    // Speed recovery boost when snapping out of a sharp maneuver
    if (prevSpeed < 7.5 && Math.abs(bankSin) > 0.18) {
      const recoveryPush = (7.5 - prevSpeed) * 0.85 * modelTuning.lateralMult;
      ax += kite.bicoDirX * recoveryPush;
      ay += kite.bicoDirY * recoveryPush * 0.5;
      az += kite.bicoDirZ * recoveryPush;
    }
  }

  // Anisotropic aerodynamic air resistance: strong alignment damping perpendicular to nose/sail glide
  const effectiveDrag =
    (KITE_PHYSICS_CONSTANTS.airDrag * (kite.isPulling ? 0.88 : 1.02) * modelTuning.dragMult) /
    Math.pow(balanceProfile.massInertia, 0.18);
  const vAlongBico = kite.vx * kite.bicoDirX + kite.vy * kite.bicoDirY + kite.vz * kite.bicoDirZ;
  const sideVx = kite.vx - kite.bicoDirX * vAlongBico;
  const sideVy = kite.vy - kite.bicoDirY * vAlongBico;
  const sideVz = kite.vz - kite.bicoDirZ * vAlongBico;
  const crossDampExtra = effectiveDrag * (kite.isPulling ? 0.28 : 0.46);
  ax -= kite.vx * effectiveDrag + sideVx * crossDampExtra;
  ay -= kite.vy * effectiveDrag + sideVy * crossDampExtra;
  az -= kite.vz * effectiveDrag + sideVz * crossDampExtra;

  // Organic spatially-varying 3D wind eddy turbulence & gentle buoyant thermal sway
  const eddyX = kite.x * 0.06 + kite.z * 0.04;
  ax += Math.sin(elapsedTime * 1.15 + eddyX) * 0.58 + Math.cos(elapsedTime * 2.4 + eddyX * 0.7) * 0.24;
  ay += Math.cos(elapsedTime * 1.45 + eddyX * 0.5) * 0.30 + Math.sin(elapsedTime * 2.35) * 0.14;
  az += Math.sin(elapsedTime * 0.96 - eddyX * 0.85) * 0.42 + Math.cos(elapsedTime * 2.05 + eddyX * 0.5) * 0.18;

  // Progressive reeling pulls the kite smoothly along the line toward the player (or contact bend when draped)
  if (kite.reelVelocity > 0.05) {
    const reelPull = Math.min(
      KITE_PHYSICS_CONSTANTS.reelPullMaxAccel * reelSpeedMult,
      kite.reelVelocity * KITE_PHYSICS_CONSTANTS.reelPullGain * (0.75 + 0.25 * pullResponseMult),
    );
    if (!hasActiveSnag) {
      ax -= dirX * reelPull;
      ay -= dirY * reelPull * 0.55;
      az -= dirZ * reelPull;
    } else if (input.isRecoveryPull && snagContactEarly?.snagPoint) {
      const sp = snagContactEarly.snagPoint;
      const sx = sp.x - kite.x;
      const sy = sp.y - kite.y;
      const sz = sp.z - kite.z;
      const sLen = Math.hypot(sx, sy, sz) || 1;
      const pullFrac = 0.55;
      ax += (sx / sLen) * reelPull * pullFrac;
      ay += (sy / sLen) * reelPull * pullFrac * 0.65;
      az += (sz / sLen) * reelPull * pullFrac;
    }
  }

  // Line tension gently resists lateral drift when taut (skip while discharging excess line)
  if (tensionInfluence > 0.2 && dist > kite.lineLength * 0.92 && sailAlpha <= 0.15 && letOutDelta <= 0) {
    const radialStiffness = tensionInfluence * 4.2;
    ax -= dirX * radialStiffness;
    ay -= dirY * (radialStiffness * 0.35);
    az -= dirZ * radialStiffness;
  }

  let activePullScale = 0;
  let targetSlack = 0;

  const activeManivelaCrankPull = Boolean(input.isManivelaEquipped) && kite.isPulling && !input.titleTour;
  const activeCarretilhaCrankPull =
    !activeManivelaCrankPull && Boolean(input.isCarretilhaEquipped) && kite.isPulling && !input.titleTour;

  if (kite.isPulling) {
    // PUXÃO: Stretch line taut & accelerate smoothly with progressive thrust build along the locked bico direction
    const inertiaAccelScale = 1 / Math.pow(balanceProfile.massInertia, 0.22);
    if (enteredPuxao) {
      // Initial tactile tug impulse (cleanly kicks into bico flight without jarring robotic snap)
      const clickImpulse =
        7.1 *
        pullResponseMult *
        inertiaAccelScale *
        (activeManivelaCrankPull ? 1.12 : activeCarretilhaCrankPull ? 1.05 : 1.0);
      kite.vx += kite.bicoDirX * clickImpulse;
      kite.vy += kite.bicoDirY * clickImpulse;
      kite.vz += kite.bicoDirZ * clickImpulse;
    }

    const holdBuild = smoothstep(0.0, 0.14, kite.puxaoHoldSec ?? 0);
    const progressiveRamp = 0.66 + 0.34 * holdBuild;
    const crankPower = activeManivelaCrankPull ? 1.20 : activeCarretilhaCrankPull ? 1.08 : 1.0;
    const puxaoThrust = 64.0 * pullResponseMult * crankPower * modelTuning.thrustMult * progressiveRamp;
    const tautLinePull =
      (kite.bicoDirY < -0.2 ? 5.2 : 9.8) * (0.75 + 0.25 * pullResponseMult) * crankPower * progressiveRamp;

    ax += kite.bicoDirX * puxaoThrust - dirX * tautLinePull;
    ay += kite.bicoDirY * puxaoThrust - dirY * (tautLinePull * 0.45);
    az += kite.bicoDirZ * puxaoThrust - dirZ * tautLinePull;

    activePullScale = (activeManivelaCrankPull ? 0.96 : activeCarretilhaCrankPull ? 0.92 : 0.88) * (0.72 + 0.28 * holdBuild);
    targetSlack = 0;
  } else if (kite.desbiqueActive) {
    // DESBIQUE: Line loses tension (folga), no forward pull impulse
    activePullScale = 0;
    targetSlack = Math.min(
      KITE_PHYSICS_CONSTANTS.desbiqueSlackMeters,
      effectiveMaxLine * 0.14,
    );
  }

  // Smoothly blend slack (locks taut on Puxão while visual cotton line eases in kiteLine.ts, relaxes organically on release)
  if (kite.isPulling) {
    kite.desbiqueSlack = 0;
  } else {
    const slackBlend = targetSlack > kite.desbiqueSlack ? 15.0 : 12.0;
    kite.desbiqueSlack += (targetSlack - kite.desbiqueSlack) * (1 - Math.exp(-slackBlend * dt));
  }

  // Integrate velocity & position
  kite.vx += ax * dt;
  kite.vy += ay * dt;
  kite.vz += az * dt;

  const speed = Math.hypot(kite.vx, kite.vy, kite.vz);
  const maxSpeed = kite.isPulling
    ? 39.0 *
      (0.75 + 0.25 * pullResponseMult) *
      (activeManivelaCrankPull ? 1.14 : activeCarretilhaCrankPull ? 1.05 : 1.0) *
      modelTuning.maxSpeedMult
    : (19.0 + sailAlpha * 11.0) * modelTuning.maxSpeedMult;
  if (speed > maxSpeed) {
    const hardCap = Math.max(maxSpeed, 44.0 * modelTuning.maxSpeedMult);
    const excess = speed - maxSpeed;
    const targetSpeed = kite.isPulling
      ? maxSpeed
      : Math.min(hardCap, maxSpeed + excess * Math.exp(-8.5 * dt));
    const inv = targetSpeed / speed;
    kite.vx *= inv;
    kite.vy *= inv;
    kite.vz *= inv;
  }

  kite.x += kite.vx * dt;
  kite.y += kite.vy * dt;
  kite.z += kite.vz * dt;

  // 7. Tether Constraint & Line Tension
  toKiteX = kite.x - hand.x;
  toKiteY = kite.y - hand.y;
  toKiteZ = kite.z - hand.z;
  dist = Math.hypot(toKiteX, toKiteY, toKiteZ) || 0.001;

  const effectiveLimit = kite.lineLength + kite.desbiqueSlack + kite.letOutSlack;
  let geometricTension = 0;

  if (dist > effectiveLimit) {
    const nx = toKiteX / dist;
    const ny = toKiteY / dist;
    const nz = toKiteZ / dist;
    const stretch = dist - effectiveLimit;

    const corr = Math.min(stretch, stretch * (1 - Math.exp(-24 * dt)));
    kite.x -= nx * corr;
    kite.y -= ny * corr;
    kite.z -= nz * corr;

    const vRad = kite.vx * nx + kite.vy * ny + kite.vz * nz;
    if (vRad > 0) {
      kite.vx -= nx * vRad * 0.92;
      kite.vy -= ny * vRad * 0.92;
      kite.vz -= nz * vRad * 0.92;
    }
    geometricTension = Math.min(1, 0.28 + stretch * 0.65 + Math.max(0, vRad) * 0.08);
  } else {
    geometricTension = Math.max(0.03, (dist / effectiveLimit) * 0.16);
  }

  // Physical branch/obstacle/power-wire line-snag tether drag, bent-path constraint & tension feedback
  let obstacleTensionFloor = 0;
  const snagContact = input.lineObstacleContact;
  if (snagContact?.snagged && snagContact.snagPoint && !input.titleTour) {
    const drag = clamp(snagContact.dragStrength, 0.15, 1.0);
    const sp = snagContact.snagPoint;
    const sdx = kite.x - sp.x;
    const sdy = kite.y - sp.y;
    const sdz = kite.z - sp.z;
    const sDist = Math.hypot(sdx, sdy, sdz) || 0.001;
    // Letting out slack (desbique) eases branch/wire friction so climbing/maneuvering frees the line
    const snagDamp = Math.exp(-(kite.desbiqueActive ? 1.6 : 4.2) * drag * dt);
    kite.vx *= snagDamp;
    kite.vz *= snagDamp;
    if (sdy < -0.15 && kite.vy < 0) {
      kite.vy *= snagDamp;
    }
    const radialVel = (kite.vx * sdx + kite.vy * sdy + kite.vz * sdz) / sDist;
    if (radialVel > 1.5 && !kite.desbiqueActive) {
      const resistFrac = 1 - Math.exp(-26.0 * drag * dt);
      const resist = Math.min(radialVel, radialVel * resistFrac);
      kite.vx -= (sdx / sDist) * resist;
      kite.vz -= (sdz / sDist) * resist;
    }

    // Bent two-segment tether: total path (hand -> snagPoint -> kite) cannot exceed effectiveLimit
    const handToSnag = Math.hypot(sp.x - hand.x, sp.y - hand.y, sp.z - hand.z);
    const pathDist = handToSnag + sDist;
    let pathTension = 0;
    if (pathDist > effectiveLimit && sDist > 0.25 && handToSnag > 0.25) {
      const pathStretch = pathDist - effectiveLimit;
      const snx = sdx / sDist;
      const sny = sdy / sDist;
      const snz = sdz / sDist;
      const snagCorr = Math.min(pathStretch, pathStretch * (1 - Math.exp(-20 * dt)));
      kite.x -= snx * snagCorr;
      kite.y -= sny * snagCorr;
      kite.z -= snz * snagCorr;

      const sVRad = kite.vx * snx + kite.vy * sny + kite.vz * snz;
      if (sVRad > 0) {
        const pullCancel = kite.desbiqueActive ? 0.45 : 0.85;
        kite.vx -= snx * sVRad * pullCancel;
        kite.vy -= sny * sVRad * pullCancel;
        kite.vz -= snz * sVRad * pullCancel;
      }
      pathTension = clamp(0.38 + pathStretch * 0.48 + Math.max(0, sVRad) * 0.06, 0, 0.96);
    }

    obstacleTensionFloor = Math.max(
      pathTension,
      clamp(0.32 * drag + (kite.isPulling ? 0.24 : 0), 0, 0.88),
    );
  }

  // During Desbique (button released), line loses tension noticeably ("zero tensão / folga")
  const slackTensionRelief = kite.desbiqueActive ? 0.22 : 1.0;
  const reelTensionBoost =
    reeledDelta > 0 || kite.reelVelocity > 0.2
      ? Math.min(0.45, Math.max(0, kite.reelVelocity) * 0.045 + 0.16)
      : 0;
  const snagReelStrain = hasActiveSnag ? reelResistanceForce : 0;

  const targetTension = clamp(
    Math.max(
      obstacleTensionFloor + snagReelStrain * 0.35,
      geometricTension * slackTensionRelief + activePullScale * 0.62 + reelTensionBoost + snagReelStrain,
    ),
    0.03,
    1.0,
  );
  const tensionLerp = kite.isPulling ? 14.5 : 11.5;
  kite.tension += (targetTension - kite.tension) * (1 - Math.exp(-tensionLerp * dt));

  // 8. Wing Flex / Armação Deformation (strong during Puxão, subtle wind-gust breathing when idle)
  const windGustFlex = clamp((relSpeed * sailPressure - 5.2) * 0.015 + kite.tension * 0.14, 0, 0.18);
  const targetFlex = kite.isPulling ? clamp(0.65 + kite.tension * 0.35, 0, 1) : windGustFlex;
  const flexSpeed = kite.isPulling ? 14.0 : 7.0;
  kite.wingFlex += (targetFlex - kite.wingFlex) * (1 - Math.exp(-flexSpeed * dt));

  // 9. Ground clearance safeguard
  const groundY = groundHeightFn(kite.x, kite.z) + 0.75;
  if (kite.y < groundY) {
    kite.y = groundY;
    if (kite.vy < 0) kite.vy = 0;
  }

  const tensionRate = dt > 1e-5 ? (kite.tension - prevTension) / dt : 0;
  const spinMag = Math.min(1, Math.abs(kite.bicoAngVel) / 6.2);
  const pulseMag = clamp(kite.desbiquePulse, 0, 1);
  const speedCarveFactor = clamp((speed - 2.4) / 11.0, 0, 1);
  const tenteioIntensity = kite.isPulling
    ? clamp(Math.max(0, tensionRate) * 0.14, 0, 0.45)
    : clamp((pulseMag * 0.72 + spinMag * 0.56) * (0.35 + 0.65 * speedCarveFactor), 0, 1);

  return {
    enteredDesbique,
    enteredPuxao,
    retractedToGround: false,
    tenteioIntensity,
    tensionRate,
    letOutBlocked,
    enteredEmbolada,
    untangledEmbolada,
  };
}

/**
 * Executa um tenteio lateral real no bico da pipa (esquerda = -1, direita = +1)
 * enquanto a pipa está no ar e fora do puxão travado.
 */
export function applyKiteSideTenteio(
  kite: KitePhysicsState,
  side: -1 | 1,
  impulseScale = 1,
): boolean {
  if (kite.mode !== 'flying' || kite.isPulling) {
    return false;
  }
  const scale = clamp(impulseScale, 0.2, 1.4);
  kite.desbiqueActive = true;
  kite.desbiqueSide = side;
  kite.desbiquePulse = Math.max(kite.desbiquePulse, clamp(0.72 * scale, 0.25, 1.0));
  kite.bicoAngVel = clamp(kite.bicoAngVel + side * 4.6 * scale, -8.35, 8.35);
  kite.bicoAngle = wrapAngle(kite.bicoAngle + side * 0.16 * scale);
  return true;
}

