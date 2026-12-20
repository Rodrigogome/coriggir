import type { BotObstacleRiskResult } from './obstacleSnag';

export type BotCarretilhaMode = 'soltar' | 'recolher' | 'manter';

export type BotCarretilhaReason =
  | 'estoque_limite'
  | 'obstaculo_evitar'
  | 'distancia_longe'
  | 'distancia_curta'
  | 'tensao_alta'
  | 'tensao_baixa'
  | 'vento_forte'
  | 'vento_fraco'
  | 'altura_baixa'
  | 'altura_alta'
  | 'jogador_perto'
  | 'combate_alinhar'
  | 'ritmo_cruzeiro';

export interface BotCarretilhaProfile {
  readonly preferredMinDist: number;
  readonly preferredCruiseDist: number;
  readonly preferredMaxDist: number;
  readonly preferredElevMinDeg: number;
  readonly preferredElevMaxDeg: number;
  readonly tensionReleaseThresh: number;
  readonly tensionReelThresh: number;
  readonly payoutRateScale: number;
  readonly reelRateScale: number;
  readonly minHoldSec: number;
  readonly playerClearanceDist: number;
  readonly cruiseCycleSec: number;
}

export interface BotCarretilhaState {
  mode: BotCarretilhaMode;
  reason: BotCarretilhaReason;
  modeTimer: number;
  targetLineLength: number;
  lastDecisionSpeed: number;
  cyclePhase: number;
  lastObstacleRisk: number;
  lastPlayerDistToKite: number;
  soltarTransitions: number;
  recolherTransitions: number;
}

export interface BotCarretilhaInputs {
  aiSeed: number;
  elapsedTime: number;
  dt: number;
  isPipao: boolean;
  isLatão: boolean;
  inCanavialZone: boolean;
  inCruzo: boolean;
  inActiveDuel: boolean;
  lineLength: number;
  availableStockMeters: number;
  distToHand: number;
  horizDistFromBot: number;
  altAboveBot: number;
  clearanceAboveGround: number;
  elevDeg: number;
  tension: number;
  isPulling: boolean;
  bicoAngle: number;
  kiteVx: number;
  kiteVy: number;
  kiteVz: number;
  windSpeed: number;
  windDirX: number;
  windDirZ: number;
  kiteDirFromHandX: number;
  kiteDirFromHandZ: number;
  myRightX: number;
  myRightZ: number;
  playerDistToKite: number | null;
  playerAltDelta: number | null;
  obstacleRisk: BotObstacleRiskResult | null;
  lineSnagged: boolean;
  plannedLineLength?: number;
  tacticalTargetLength?: number | null;
  intensityRateMult?: number;
}

export interface BotCarretilhaDecision {
  mode: BotCarretilhaMode;
  reason: BotCarretilhaReason;
  desiredLineLength: number;
  /** Step multiplier for actions.soltarLinha(dt * stepMultiplier) or actions.recolherLinha(dt * stepMultiplier). */
  stepMultiplier: number;
  /** True when the bot should favor lifting/climbing attitude (low altitude, obstacle, or weak wind). */
  suggestClimb: boolean;
  /** Lateral steering bias (-1 left, +1 right) to steer away from obstacles or realign downwind. */
  suggestTiltBias: number;
  /** Active lateral sign so the kite stays dynamically alive while the carretilha works. */
  activeMotionSide: -1 | 1;
  /** Smooth desired distance band computed for this bot right now. */
  cruiseMaxDist: number;
  cruiseMinDist: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function seededFrac(seed: number, salt: number): number {
  const s = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

export function createInitialBotCarretilhaState(initialTargetLen: number): BotCarretilhaState {
  return {
    mode: 'manter',
    reason: 'ritmo_cruzeiro',
    modeTimer: 0,
    targetLineLength: Math.max(24, initialTargetLen),
    lastDecisionSpeed: 0,
    cyclePhase: 0,
    lastObstacleRisk: 0,
    lastPlayerDistToKite: Infinity,
    soltarTransitions: 0,
    recolherTransitions: 0,
  };
}

/**
 * Computes an individualized carretilha & flight preference profile per bot.
 * Scales naturally with kite type (Pipões fly larger arcs and manage tension more patiently)
 * and respects the bot's exact available spool stock.
 */
export function buildBotCarretilhaProfile(
  aiSeed: number,
  isPipao: boolean,
  inCanavialZone: boolean,
  availableStockMeters: number,
  plannedLineLength?: number,
): BotCarretilhaProfile {
  const f1 = seededFrac(aiSeed, 1.1);
  const f2 = seededFrac(aiSeed, 2.3);
  const f3 = seededFrac(aiSeed, 3.7);
  const f4 = seededFrac(aiSeed, 5.1);
  const f5 = seededFrac(aiSeed, 7.9);

  const safeStock = Math.max(24, availableStockMeters);

  if (inCanavialZone) {
    const basePlan = clamp(plannedLineLength ?? safeStock * 0.72, Math.min(safeStock, 360), safeStock - 6);
    const minDist = clamp(basePlan * (0.64 + f1 * 0.08), Math.min(safeStock, 280), basePlan - 20);
    const maxDist = clamp(basePlan * (0.96 + f2 * 0.08), minDist + 35, Math.max(minDist + 35, safeStock - 8));
    return {
      preferredMinDist: Math.round(minDist),
      preferredCruiseDist: Math.round((minDist + maxDist) * 0.52),
      preferredMaxDist: Math.round(maxDist),
      preferredElevMinDeg: 13 + f3 * 4,
      preferredElevMaxDeg: 24 + f4 * 5,
      tensionReleaseThresh: 0.68 + f1 * 0.10,
      tensionReelThresh: 0.14 + f2 * 0.08,
      payoutRateScale: 0.90 + f3 * 0.24,
      reelRateScale: 0.88 + f4 * 0.26,
      minHoldSec: 0.85 + f5 * 0.55,
      playerClearanceDist: 18 + f2 * 10,
      cruiseCycleSec: 18 + f3 * 12,
    };
  }

  // Regular Bairro / Favela / Festival bots (Pipões fly higher/farther arcs than small agile kites)
  const stockCeiling = Math.max(32, safeStock - 4);
  const nominalSpan = isPipao
    ? Math.min(stockCeiling, 145 + f1 * 145 + Math.min(180, Math.max(0, safeStock - 350) * 0.16))
    : Math.min(stockCeiling, 85 + f1 * 95);
  const baseAnchor = plannedLineLength
    ? clamp(plannedLineLength, Math.min(stockCeiling, 48), stockCeiling)
    : nominalSpan;

  const minDist = clamp(
    isPipao ? Math.max(44, baseAnchor * (0.48 + f2 * 0.10)) : Math.max(34, baseAnchor * (0.50 + f2 * 0.10)),
    24,
    Math.max(28, stockCeiling * 0.72),
  );
  const maxDist = clamp(
    baseAnchor * (1.02 + f3 * 0.18),
    minDist + (isPipao ? 32 : 22),
    stockCeiling,
  );
  const cruiseDist = clamp(minDist + (maxDist - minDist) * (0.48 + f4 * 0.16), minDist, maxDist);

  return {
    preferredMinDist: Math.round(minDist),
    preferredCruiseDist: Math.round(cruiseDist),
    preferredMaxDist: Math.round(maxDist),
    preferredElevMinDeg: isPipao ? 22 + f3 * 5 : 26 + f3 * 6,
    preferredElevMaxDeg: isPipao ? 46 + f4 * 8 : 52 + f4 * 8,
    tensionReleaseThresh: isPipao ? 0.64 + f1 * 0.11 : 0.68 + f1 * 0.10,
    tensionReelThresh: isPipao ? 0.15 + f2 * 0.08 : 0.13 + f2 * 0.08,
    payoutRateScale: 0.84 + f3 * 0.30,
    reelRateScale: 0.85 + f4 * 0.30,
    minHoldSec: 0.75 + f5 * 0.65,
    playerClearanceDist: isPipao ? 20 + f2 * 10 : 14 + f2 * 8,
    cruiseCycleSec: isPipao ? 16 + f3 * 12 : 12 + f3 * 10,
  };
}

/**
 * Evaluates all flight variables (height, distance, player-to-kite distance, wind, tension,
 * velocity/direction, obstacle collision risks, and strict spool stock) to pick a coherent,
 * progressive, jitter-free carretilha action.
 */
export function evaluateBotCarretilhaDecision(
  state: BotCarretilhaState,
  input: BotCarretilhaInputs,
): BotCarretilhaDecision {
  const safeStock = Math.max(0, input.availableStockMeters);
  const remainingSpool = Math.max(0, safeStock - input.lineLength);
  const profile = buildBotCarretilhaProfile(
    input.aiSeed,
    input.isPipao,
    input.inCanavialZone,
    safeStock,
    input.plannedLineLength,
  );
  const rateMult = input.intensityRateMult ?? 1.0;

  state.modeTimer += input.dt;
  state.cyclePhase += input.dt;
  state.lastObstacleRisk = input.obstacleRisk?.riskLevel ?? 0;
  state.lastPlayerDistToKite = input.playerDistToKite ?? Infinity;

  // Dynamic wind factor: stronger wind supports longer line and demands gentler tension relief;
  // weaker wind calls for pulling in line to maintain lift and prevent stalling.
  const windNorm = clamp((input.windSpeed - 4.2) / 6.5, 0, 1.35);
  const windSpanFactor = 0.72 + Math.min(1.18, windNorm) * 0.38;
  const cruiseMinDist = Math.round(
    clamp(profile.preferredMinDist * (0.88 + Math.min(0.2, windNorm * 0.14)), 24, Math.max(24, safeStock - 4)),
  );
  const cruiseMaxDist = Math.round(
    clamp(
      profile.preferredMaxDist * windSpanFactor,
      Math.min(safeStock, cruiseMinDist + 16),
      Math.max(24, safeStock - 2.5),
    ),
  );

  // Smooth personal exploration wave inside [cruiseMinDist, cruiseMaxDist] (never abrupt/random)
  const wave = 0.5 + 0.5 * Math.sin((state.cyclePhase / profile.cruiseCycleSec) * Math.PI * 2 + input.aiSeed * 1.37);
  const naturalCruiseTarget = clamp(
    cruiseMinDist + (cruiseMaxDist - cruiseMinDist) * (0.2 + 0.65 * wave),
    cruiseMinDist,
    cruiseMaxDist,
  );

  // Kite motion relative to hand and wind
  const slackMeters = input.lineLength - input.distToHand;
  const horizSpeed = Math.hypot(input.kiteVx, input.kiteVz);
  const radialSpeedOut =
    input.kiteVx * input.kiteDirFromHandX + input.kiteVz * input.kiteDirFromHandZ;
  const downwindAlign =
    input.kiteDirFromHandX * input.windDirX + input.kiteDirFromHandZ * input.windDirZ;
  const speedAlongWind =
    input.kiteVx * input.windDirX + input.kiteVz * input.windDirZ;

  // Obstacle lookahead evaluation (trees, wires, poles, buildings)
  const obs = input.obstacleRisk;
  const hasObsRisk = Boolean(obs && obs.hasRisk && obs.riskLevel > 0.16);
  const linePathBlocked = Boolean(obs && obs.linePathRisk > 0.30);
  const highObsRisk = Boolean(obs && obs.hasRisk && obs.riskLevel > 0.42);
  let suggestTiltBias = 0;
  let suggestClimb = false;
  if (hasObsRisk && obs) {
    const latAvoid = obs.avoidX * input.myRightX + obs.avoidZ * input.myRightZ;
    suggestTiltBias = clamp(latAvoid * (0.65 + obs.riskLevel * 0.75), -1, 1);
    if (obs.avoidY > 0.25 || obs.kind === 'power_wire' || obs.kind === 'roof' || obs.kind === 'wall' || obs.kind === 'balcony_eave') {
      suggestClimb = true;
    }
  } else if (downwindAlign < 0.72) {
    // Gently nudge kite back toward center downwind window
    const crossWindDot = input.windDirX * input.myRightX + input.windDirZ * input.myRightZ;
    suggestTiltBias = clamp(crossWindDot * 0.55, -0.6, 0.6);
  }

  // Player proximity awareness: avoid parking low directly on top of the player
  const playerTooClose = Boolean(
    input.playerDistToKite !== null &&
      input.playerDistToKite < profile.playerClearanceDist &&
      !input.inActiveDuel &&
      !input.inCruzo,
  );
  if (playerTooClose && (input.playerAltDelta ?? 20) < 18) {
    suggestClimb = true;
  }

  // Active tilt sign keeps the pipão gliding naturally while the carretilha pays out or reels in
  const naturalWeaveSide: -1 | 1 =
    Math.sin(input.elapsedTime * (input.isPipao ? 0.62 : 0.92) + input.aiSeed * 2.1) >= 0 ? 1 : -1;
  const activeMotionSide: -1 | 1 =
    Math.abs(suggestTiltBias) > 0.24 ? (suggestTiltBias >= 0 ? 1 : -1) : naturalWeaveSide;

  // Target distance selection (respecting combat override when dueling)
  const rawGoalDist =
    input.tacticalTargetLength != null && Number.isFinite(input.tacticalTargetLength)
      ? clamp(input.tacticalTargetLength, Math.min(safeStock, 28), Math.max(28, safeStock - 2))
      : naturalCruiseTarget;
  const goalDist = clamp(rawGoalDist, Math.min(safeStock, 26), Math.max(26, safeStock - 2));

  // Taper payout as remaining spool approaches 0m (smooth deceleration, never hits wall abruptly)
  const spoolTaper =
    remainingSpool < 6
      ? 0.25
      : remainingSpool < 24
        ? 0.45 + 0.55 * ((remainingSpool - 6) / 18)
        : 1.0;

  let nextMode: BotCarretilhaMode = state.mode;
  let nextReason: BotCarretilhaReason = state.reason;
  let stepMultiplier = 0;

  // --- PRIORITY 1: Hard stock & obstacle safety ---
  if (input.lineSnagged) {
    if (input.tension > 0.52 && remainingSpool > 2) {
      nextMode = 'soltar';
      nextReason = 'obstaculo_evitar';
      stepMultiplier = 1.45 * profile.payoutRateScale * spoolTaper;
    } else if (input.lineLength > 18) {
      nextMode = 'recolher';
      nextReason = 'obstaculo_evitar';
      stepMultiplier = 1.05 * profile.reelRateScale;
    } else {
      nextMode = 'manter';
      nextReason = 'obstaculo_evitar';
    }
  } else if (highObsRisk || linePathBlocked) {
    suggestClimb = true;
    const obstacleIsBelowOrDownwind = Boolean(
      obs && (obs.kind === 'power_wire' || obs.kind === 'roof' || obs.kind === 'tree_canopy' || obs.kind === 'tree_branch' || obs.kind === 'pole'),
    );
    if (input.tension > 0.86 && remainingSpool > 3 && !obstacleIsBelowOrDownwind) {
      // Excessive tension pushing sideways toward hazard: small controlled release while steering out
      nextMode = 'soltar';
      nextReason = 'tensao_alta';
      stepMultiplier = 1.25 * profile.payoutRateScale * spoolTaper;
    } else if (input.lineLength > 26 && (obstacleIsBelowOrDownwind || input.kiteVy < 0.2 || linePathBlocked)) {
      // Reel in progressively so the pipão climbs above trees/wires/buildings
      nextMode = 'recolher';
      nextReason = 'obstaculo_evitar';
      const urgency = 1.15 + (obs?.riskLevel ?? 0.5) * 1.15;
      stepMultiplier = urgency * profile.reelRateScale * rateMult;
    } else {
      nextMode = 'manter';
      nextReason = 'obstaculo_evitar';
    }
  } else if (input.clearanceAboveGround < (input.isPipao ? 12.5 : 8.5) || input.elevDeg < profile.preferredElevMinDeg - 10) {
    suggestClimb = true;
    if (input.lineLength > 26 && (input.tension < 0.34 || input.kiteVy < -0.5)) {
      nextMode = 'recolher';
      nextReason = 'altura_baixa';
      stepMultiplier = 1.45 * profile.reelRateScale * rateMult;
    } else if (input.tension > 0.72 && remainingSpool > 4 && !hasObsRisk) {
      nextMode = 'soltar';
      nextReason = 'tensao_alta';
      stepMultiplier = 1.0 * profile.payoutRateScale * spoolTaper;
    } else {
      nextMode = 'manter';
      nextReason = 'altura_baixa';
    }
  } else if (input.elevDeg > profile.preferredElevMaxDeg + 14 && remainingSpool > 3 && !hasObsRisk) {
    // Kite climbed too high overhead -> let out progressively so it descends into the sweet sky window
    nextMode = 'soltar';
    nextReason = 'altura_alta';
    stepMultiplier = 2.0 * profile.payoutRateScale * spoolTaper * rateMult;
  } else if (input.windSpeed > 9.4 && input.tension > profile.tensionReleaseThresh + 0.08 && remainingSpool > 2.5) {
    // Strong wind gust spiking tension -> bleed tension progressively off the carretilha
    nextMode = 'soltar';
    nextReason = 'vento_forte';
    const gustUrgency = 1.2 + clamp((input.tension - 0.65) * 2.5, 0, 1.4);
    stepMultiplier = gustUrgency * profile.payoutRateScale * spoolTaper * rateMult;
  } else if (input.windSpeed < 5.2 && input.tension < profile.tensionReelThresh + 0.05 && input.lineLength > 28 && !input.isPulling) {
    // Weak wind / drooping tension -> progressively reel in to build airflow across the sail
    suggestClimb = true;
    nextMode = 'recolher';
    nextReason = 'vento_fraco';
    stepMultiplier = 1.15 * profile.reelRateScale * rateMult;
  } else if (
    remainingSpool <= 0.5 &&
    (input.elevDeg > profile.preferredElevMaxDeg + 14 ||
      (input.windSpeed > 9.4 && input.tension > profile.tensionReleaseThresh + 0.08))
  ) {
    // Spool completely exhausted while wind/height wants to bleed line -> hold cleanly instead of reeling into a gust
    nextMode = 'manter';
    nextReason = 'estoque_limite';
    stepMultiplier = 0;
  } else {
    // --- PRIORITY 2: Distance, player clearance, tension & tactical rhythm with hysteresis ---
    const isPastMaxDist = input.lineLength > cruiseMaxDist || input.distToHand > cruiseMaxDist + 8;
    const isBelowMinDist = input.lineLength < cruiseMinDist - 4;
    const wantsMoreLineByWind =
      remainingSpool > 2.5 &&
      input.lineLength < goalDist - 5 &&
      (input.tension > profile.tensionReelThresh + 0.08 || radialSpeedOut > 0.35 || speedAlongWind > 0.6);
    const wantsLessLineByDist =
      input.lineLength > goalDist + (input.isPipao ? 12 : 8) &&
      input.lineLength > 28;
    const excessSlack = slackMeters > (input.isPipao ? 14 : 9) && input.tension < profile.tensionReelThresh + 0.06;

    const holdExpired = state.modeTimer >= profile.minHoldSec;
    const distUrgent =
      (state.mode === 'soltar' && (remainingSpool <= 0.8 || input.lineLength >= cruiseMaxDist + 2)) ||
      (state.mode === 'recolher' && input.lineLength <= Math.max(26, cruiseMinDist - 2));

    if (holdExpired || distUrgent || state.mode === 'manter') {
      if (playerTooClose && remainingSpool > 6 && !hasObsRisk && input.elevDeg > 18) {
        nextMode = 'soltar';
        nextReason = 'jogador_perto';
        stepMultiplier = 1.35 * profile.payoutRateScale * spoolTaper * rateMult;
      } else if (isPastMaxDist && !input.inCruzo) {
        nextMode = 'recolher';
        nextReason = 'distancia_longe';
        const overM = Math.max(input.lineLength, input.distToHand) - cruiseMaxDist;
        stepMultiplier = clamp(1.15 + overM * 0.025, 1.15, 2.35) * profile.reelRateScale * rateMult;
      } else if (excessSlack && !input.isPulling) {
        nextMode = 'recolher';
        nextReason = 'tensao_baixa';
        stepMultiplier = clamp(1.0 + slackMeters * 0.022, 1.0, 2.0) * profile.reelRateScale * rateMult;
      } else if (input.tension > profile.tensionReleaseThresh && remainingSpool > 2.5 && !hasObsRisk && !input.inCruzo) {
        nextMode = 'soltar';
        nextReason = 'tensao_alta';
        stepMultiplier = clamp(1.1 + (input.tension - profile.tensionReleaseThresh) * 2.4, 1.1, 2.4) * profile.payoutRateScale * spoolTaper * rateMult;
      } else if (isBelowMinDist && remainingSpool > 2 && !hasObsRisk && input.tension > 0.14) {
        nextMode = 'soltar';
        nextReason = 'distancia_curta';
        stepMultiplier = clamp(1.2 + (cruiseMinDist - input.lineLength) * 0.028, 1.2, 2.4) * profile.payoutRateScale * spoolTaper * rateMult;
      } else if (input.tacticalTargetLength != null) {
        const diff = goalDist - input.lineLength;
        if (diff > 4.5 && remainingSpool > 1.5 && !hasObsRisk) {
          nextMode = 'soltar';
          nextReason = 'combate_alinhar';
          stepMultiplier = clamp(1.05 + diff * 0.032, 1.05, 2.6) * profile.payoutRateScale * spoolTaper * rateMult;
        } else if (diff < -4.5 && input.lineLength > 28) {
          nextMode = 'recolher';
          nextReason = 'combate_alinhar';
          stepMultiplier = clamp(1.05 + -diff * 0.032, 1.05, 2.5) * profile.reelRateScale * rateMult;
        } else {
          nextMode = 'manter';
          nextReason = 'combate_alinhar';
        }
      } else if (wantsMoreLineByWind && !hasObsRisk) {
        nextMode = 'soltar';
        nextReason = 'ritmo_cruzeiro';
        const gap = goalDist - input.lineLength;
        stepMultiplier = clamp(1.0 + gap * 0.018 + (horizSpeed * 0.05), 1.0, 2.2) * profile.payoutRateScale * spoolTaper * rateMult;
      } else if (wantsLessLineByDist) {
        nextMode = 'recolher';
        nextReason = 'distancia_longe';
        const gap = input.lineLength - goalDist;
        stepMultiplier = clamp(0.95 + gap * 0.02, 0.95, 2.1) * profile.reelRateScale * rateMult;
      } else {
        // Keep a smooth gentle cycle instead of freezing statically when inside the sweet band
        if (state.mode === 'soltar' && input.lineLength < goalDist && remainingSpool > 2.5 && !hasObsRisk && input.tension > 0.16) {
          nextMode = 'soltar';
          nextReason = 'ritmo_cruzeiro';
          stepMultiplier = 0.9 * profile.payoutRateScale * spoolTaper * rateMult;
        } else if (state.mode === 'recolher' && input.lineLength > goalDist - 8 && input.lineLength > cruiseMinDist) {
          nextMode = 'recolher';
          nextReason = 'distancia_longe';
          stepMultiplier = 0.9 * profile.reelRateScale * rateMult;
        } else {
          nextMode = 'manter';
          nextReason = 'ritmo_cruzeiro';
        }
      }
    } else {
      // Keep committing to the active smooth carretilha motion during minHoldSec
      if (state.mode === 'soltar' && remainingSpool > 0.6 && !hasObsRisk) {
        nextMode = 'soltar';
        stepMultiplier = Math.max(0.75, state.lastDecisionSpeed * 0.95);
      } else if (state.mode === 'recolher' && input.lineLength > 26) {
        nextMode = 'recolher';
        stepMultiplier = Math.max(0.75, state.lastDecisionSpeed * 0.95);
      } else {
        nextMode = 'manter';
        stepMultiplier = 0;
      }
    }
  }

  // Final hard stock safety invariant: NEVER command soltar when spool stock is exhausted
  if (nextMode === 'soltar' && remainingSpool <= 0.5) {
    nextMode = 'manter';
    nextReason = 'estoque_limite';
    stepMultiplier = 0;
  }
  // Never command recolher below minimum flying length
  if (nextMode === 'recolher' && input.lineLength <= 18) {
    nextMode = 'manter';
    nextReason = 'distancia_curta';
    stepMultiplier = 0;
  }

  // Track coherent mode transitions
  if (nextMode !== state.mode) {
    if (nextMode === 'soltar') state.soltarTransitions += 1;
    if (nextMode === 'recolher') state.recolherTransitions += 1;
    state.mode = nextMode;
    state.modeTimer = 0;
  }
  state.reason = nextReason;
  state.targetLineLength = goalDist;
  state.lastDecisionSpeed = stepMultiplier;

  return {
    mode: nextMode,
    reason: nextReason,
    desiredLineLength: goalDist,
    stepMultiplier,
    suggestClimb,
    suggestTiltBias,
    activeMotionSide,
    cruiseMaxDist,
    cruiseMinDist,
  };
}
