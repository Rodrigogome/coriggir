import { computeEffectiveAudioGains, createDefaultGameSettings } from './gameSettings';
import type { GameSettings } from './types';

export type SurfaceType = 'asphalt' | 'dirt' | 'grass' | 'concrete' | 'wood';

export interface ReelAudioParams {
  active: boolean;
  intensity: number;
  frictionFreqHz: number;
  clickRateHz: number;
  noiseGain: number;
  clickGain: number;
}

export function computeReelAudioParams(
  reelVelocity: number,
  isRetracting: boolean,
): ReelAudioParams {
  const effectiveSpeed = isRetracting ? Math.max(8.5, reelVelocity) : reelVelocity;
  if (!isRetracting && effectiveSpeed <= 0.18) {
    return {
      active: false,
      intensity: 0,
      frictionFreqHz: 2450,
      clickRateHz: 0,
      noiseGain: 0,
      clickGain: 0,
    };
  }
  const normSpeed = Math.max(0, Math.min(1, (effectiveSpeed - 0.18) / 28.0));
  return {
    active: true,
    intensity: 0.22 + normSpeed * 0.78,
    // Crisp high-frequency metallic tooth ping (no low motor drone)
    frictionFreqHz: 2450 + normSpeed * 1250,
    // Bicycle freewheel / catraca click cadence scaling proportionally with reel speed
    clickRateHz: 18.0 + normSpeed * 54.0,
    // Strictly zero continuous motor hum/buzz
    noiseGain: 0,
    clickGain: 0.022 + normSpeed * 0.020,
  };
}

export interface CarGearboxState {
  gear: number; // -1 = Reverse, 0 = Neutral, 1..5 = Forward gears
  rpm: number; // 780..6500
  shiftDipTimer: number; // Brief torque cut during upshift / blip on downshift
  lastShiftDirection: -1 | 0 | 1;
}

export function createInitialCarGearboxState(): CarGearboxState {
  return {
    gear: 0,
    rpm: 820,
    shiftDipTimer: 0,
    lastShiftDirection: 0,
  };
}

export const ENGINE_AUDIO_URL = '/assets/aistudio/engine_cruise_loop_e56ac463.wav';

export function createSeamlessLoopBuffer(
  ctx: BaseAudioContext,
  raw: AudioBuffer,
  crossfadeSec = 0.036,
): AudioBuffer {
  const channels = Math.max(1, raw.numberOfChannels);
  const xfade = Math.min(Math.floor(raw.sampleRate * crossfadeSec), Math.floor(raw.length / 4));
  if (xfade <= 4 || raw.length <= xfade * 2) {
    return raw;
  }
  const outLength = raw.length - xfade;
  const out = ctx.createBuffer(channels, outLength, raw.sampleRate);
  for (let ch = 0; ch < channels; ch++) {
    const src = raw.getChannelData(ch);
    const dst = out.getChannelData(ch);
    dst.set(src.subarray(0, outLength));
    for (let i = 0; i < xfade; i++) {
      const t = i / xfade;
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      const headSample = src[i];
      const tailSample = src[outLength + i];
      dst[i] = headSample * fadeIn + tailSample * fadeOut;
    }
  }
  return out;
}

// Forward gear max-speed anchors (m/s) tuned to VW Gol G2 AP 5-speed gearbox (maxForwardSpeedMps = 24.5)
const GEAR_RATIOS: readonly number[] = [0, 3.60, 2.10, 1.42, 1.04, 0.80];

export function stepCarGearbox(
  state: CarGearboxState,
  speedMps: number,
  throttle: number,
  dt: number,
  isDriving = true,
): CarGearboxState {
  if (!isDriving) {
    state.gear = 0;
    state.rpm = 820;
    state.shiftDipTimer = 0;
    state.lastShiftDirection = 0;
    return state;
  }

  const clampedDt = Math.max(0.001, Math.min(0.06, dt));
  const throttleMag = Math.max(0, Math.min(1, Math.abs(throttle)));
  const absSpeed = Math.abs(speedMps);

  if (state.shiftDipTimer > 0) {
    state.shiftDipTimer = Math.max(0, state.shiftDipTimer - clampedDt);
  }

  // Reverse vs Neutral vs Forward gear selection with realistic speed + throttle hysteresis
  let targetGear = state.gear;
  if (speedMps < -0.45 || (absSpeed < 0.8 && throttle < -0.1)) {
    targetGear = -1;
  } else if (absSpeed < 0.45 && throttleMag < 0.08) {
    targetGear = 0;
  } else {
    if (targetGear <= 0) targetGear = 1;
    // Upshift thresholds scale smoothly with throttle demand
    const upOffset = throttleMag * 1.15;
    const upshiftSpeeds = [0, 5.2 + upOffset, 10.0 + upOffset, 14.8 + upOffset, 19.6 + upOffset, 99];
    const downshiftSpeeds = [0, 0, 4.0, 8.2, 12.8, 17.4];

    if (targetGear < 5 && absSpeed > upshiftSpeeds[targetGear] && throttle > 0.05) {
      targetGear += 1;
    } else if (targetGear > 1 && absSpeed < downshiftSpeeds[targetGear]) {
      targetGear -= 1;
    }
  }

  if (targetGear !== state.gear) {
    const prevGear = state.gear;
    state.gear = targetGear;
    if (prevGear >= 1 && targetGear > prevGear) {
      // Upshift: pronounced clutch-cut & RPM drop into taller gear
      state.shiftDipTimer = 0.16;
      state.lastShiftDirection = 1;
      state.rpm = Math.max(1850, state.rpm * 0.56);
    } else if (prevGear >= 2 && targetGear >= 1 && targetGear < prevGear) {
      // Downshift: crisp rev-match blip
      state.shiftDipTimer = 0.12;
      state.lastShiftDirection = -1;
      state.rpm = Math.min(5500, state.rpm * 1.28 + 520);
    } else {
      state.shiftDipTimer = 0.09;
      state.lastShiftDirection = 0;
    }
  }

  // Compute wheel-driven target RPM from current gear ratio
  let targetRpm = 810;
  if (state.gear === 0) {
    targetRpm = 810 + throttleMag * 2250;
  } else if (state.gear === -1) {
    targetRpm = 940 + Math.min(4600, absSpeed * 425) + throttleMag * 560;
  } else {
    const ratio = GEAR_RATIOS[state.gear] ?? 1.0;
    const wheelRpmFactor = absSpeed * 165 * ratio;
    const isUpshiftCut = state.shiftDipTimer > 0.025 && state.lastShiftDirection === 1;
    const loadSlip = isUpshiftCut ? -180 : throttle > 0.08 ? throttle * 560 : -throttleMag * 220;
    targetRpm = Math.max(880, Math.min(6450, 820 + wheelRpmFactor + loadSlip));
  }

  // Rapid drop on upshift clutch engagement; responsive build under load; smooth engine braking off throttle
  const isUpshiftSettling = state.shiftDipTimer > 0.02 && state.lastShiftDirection === 1;
  const rate = isUpshiftSettling
    ? 16.0
    : targetRpm > state.rpm
    ? throttleMag > 0.15
      ? 10.5
      : 5.5
    : 4.5;
  state.rpm += (targetRpm - state.rpm) * (1 - Math.exp(-rate * clampedDt));
  return state;
}

export interface CarAudioInput {
  playerInCar: boolean;
  playerCarSpeedMps: number;
  playerCarThrottle: number;
  nearestTrafficDistM: number;
  nearestTrafficSpeedMps: number;
  gear?: number;
  rpm?: number;
  inFirstPerson?: boolean;
  shiftDipActive?: boolean;
  isBraking?: boolean;
}

export interface CarAudioParams {
  active: boolean;
  gain: number;
  rpmFreqHz: number;
  harmonicGain: number;
  filterFreqHz: number;
  filterQ: number;
  bodyResonanceHz: number;
  bodyResonanceGain: number;
  isIdling: boolean;
  transmissionFreqHz: number;
  transmissionGain: number;
  tireNoiseFreqHz: number;
  tireNoiseGain: number;
  brakeFreqHz: number;
  brakeGain: number;
  interiorMuffle: boolean;
  wavPlaybackRate: number;
  wavGain: number;
  wavFilterFreqHz: number;
  wavFilterQ: number;
}

export function computeCarAudioParams(input: CarAudioInput): CarAudioParams {
  if (input.playerInCar) {
    const absSpeed = Math.abs(input.playerCarSpeedMps);
    const speedNorm = Math.max(0, Math.min(1, absSpeed / 24.5));
    const throttleMag = Math.max(0, Math.min(1, Math.abs(input.playerCarThrottle)));
    const rpmVal =
      typeof input.rpm === 'number' && Number.isFinite(input.rpm)
        ? Math.max(750, Math.min(6800, input.rpm))
        : 820 + speedNorm * 4100 + throttleMag * 1050;
    const rpmNorm = Math.max(0, Math.min(1.15, (rpmVal - 780) / 5600));
    const isIdling = absSpeed < 0.35 && throttleMag < 0.08;
    const inInterior = Boolean(input.inFirstPerson);
    const shiftDipScale = input.shiftDipActive ? 0.60 : 1.0;

    // 4-cylinder AP/AT engine firing fundamental (~26.5 Hz idle -> ~134 Hz high rev)
    const baseHz = 26.5 + rpmNorm * 107.5;
    const gearNum = Math.abs(input.gear ?? 1);
    const revFactor = input.gear === -1 ? 1.22 : 1.0;

    // Distinct tonal evolution across idle, mid-range torque, and high-RPM roar
    const highBandBoost = Math.max(0, (rpmNorm - 0.45) * 1.4);
    const cutoffHz = (inInterior
      ? 145 + rpmNorm * 390 + throttleMag * 145 + highBandBoost * 120
      : 215 + rpmNorm * 680 + throttleMag * 240 + highBandBoost * 220) * shiftDipScale;

    const engineGain =
      (isIdling ? 0.030 : 0.036 + rpmNorm * 0.040 + throttleMag * 0.022) *
      (inInterior ? 0.82 : 1.0) *
      shiftDipScale;

    // Intake & exhaust body resonance shifts dramatically with RPM band
    const bodyResonanceHz = inInterior ? 115 + rpmNorm * 195 : 140 + rpmNorm * 260;
    const bodyResonanceGain = (0.20 + rpmNorm * 0.38 + throttleMag * 0.16) * shiftDipScale;

    // Mechanical transmission & gearbox hum (stronger in lower gears & reverse, subtle at cruise)
    const gearWhineLoad = input.gear === -1 ? 0.0085 : 0.002 + speedNorm * 0.0085;
    const transFreqHz = 230 + absSpeed * 25 * revFactor + rpmNorm * 115 + gearNum * 22;
    const transGain =
      absSpeed > 0.6 ? gearWhineLoad * (inInterior ? 1.18 : 0.68) : 0;

    // Tire/asphalt contact noise scaling smoothly with road speed
    const roadNorm = Math.max(0, Math.min(1, (absSpeed - 1.0) / 23.5));
    const tireNoiseFreqHz = inInterior ? 250 + roadNorm * 310 : 430 + roadNorm * 660;
    const tireNoiseGain =
      absSpeed > 1.0 ? roadNorm * (inInterior ? 0.021 : 0.034) : 0;

    // Brake pad / disc friction sound when braking at speed
    const brakeActive = Boolean(input.isBraking) && absSpeed > 0.8;
    const brakeNorm = brakeActive ? Math.max(0, Math.min(1, absSpeed / 18.0)) : 0;
    const brakeFreqHz = (inInterior ? 620 : 940) + brakeNorm * 580;
    const brakeGain = brakeActive
      ? (0.011 + brakeNorm * 0.025) * (inInterior ? 0.72 : 1.0)
      : 0;

    // WAV playback rate mapped around the ~2580 RPM cruise reference recording
    const wavPlaybackRate = Math.max(0.36, Math.min(2.35, 0.36 + (rpmVal - 780) / 2850));
    const wavGain =
      (isIdling ? 0.14 : 0.17 + rpmNorm * 0.16 + throttleMag * 0.09) *
      (inInterior ? 0.78 : 1.0) *
      shiftDipScale;
    const wavFilterFreqHz = (inInterior
      ? 340 + rpmNorm * 820 + throttleMag * 320
      : 660 + rpmNorm * 2100 + throttleMag * 640) * shiftDipScale;
    const wavFilterQ = 0.75 + throttleMag * 0.65;

    return {
      active: true,
      gain: engineGain,
      rpmFreqHz: baseHz,
      harmonicGain: 0.22 + throttleMag * 0.32 + rpmNorm * 0.30,
      filterFreqHz: cutoffHz,
      filterQ: 1.05 + throttleMag * 1.25 + highBandBoost * 0.5,
      bodyResonanceHz,
      bodyResonanceGain,
      isIdling,
      transmissionFreqHz: transFreqHz,
      transmissionGain: transGain,
      tireNoiseFreqHz,
      tireNoiseGain,
      brakeFreqHz,
      brakeGain,
      interiorMuffle: inInterior,
      wavPlaybackRate,
      wavGain,
      wavFilterFreqHz,
      wavFilterQ,
    };
  }

  const maxHearingDist = 55.0;
  if (
    !Number.isFinite(input.nearestTrafficDistM) ||
    input.nearestTrafficDistM >= maxHearingDist ||
    input.nearestTrafficSpeedMps <= 0.4
  ) {
    return {
      active: false,
      gain: 0,
      rpmFreqHz: 42,
      harmonicGain: 0.2,
      filterFreqHz: 200,
      filterQ: 1.0,
      bodyResonanceHz: 140,
      bodyResonanceGain: 0.2,
      isIdling: false,
      transmissionFreqHz: 260,
      transmissionGain: 0,
      tireNoiseFreqHz: 420,
      tireNoiseGain: 0,
      brakeFreqHz: 850,
      brakeGain: 0,
      interiorMuffle: false,
      wavPlaybackRate: 0.37,
      wavGain: 0,
      wavFilterFreqHz: 420,
      wavFilterQ: 0.75,
    };
  }

  const prox = Math.max(0, Math.min(1, 1 - input.nearestTrafficDistM / maxHearingDist));
  const atten = prox * prox;
  const tNorm = Math.max(0, Math.min(1, input.nearestTrafficSpeedMps / 16.0));
  return {
    active: atten > 0.015,
    gain: atten * (0.022 + tNorm * 0.036),
    rpmFreqHz: 42 + tNorm * 56,
    harmonicGain: 0.22,
    filterFreqHz: 190 + tNorm * 380 * prox,
    filterQ: 1.0,
    bodyResonanceHz: 145 + tNorm * 140,
    bodyResonanceGain: 0.2,
    isIdling: false,
    transmissionFreqHz: 260 + tNorm * 140,
    transmissionGain: 0,
    tireNoiseFreqHz: 420 + tNorm * 380,
    tireNoiseGain: atten * tNorm * 0.014,
    brakeFreqHz: 850,
    brakeGain: 0,
    interiorMuffle: false,
    wavPlaybackRate: 0.56 + tNorm * 0.78,
    wavGain: atten * (0.09 + tNorm * 0.14),
    wavFilterFreqHz: 420 + tNorm * 950 * prox,
    wavFilterQ: 0.75,
  };
}

export interface BikeAudioInput {
  riding: boolean;
  speedMps: number;
  pedaling: boolean;
}

export interface BikeAudioParams {
  active: boolean;
  rollGain: number;
  rollFreqHz: number;
  pedalRateHz: number;
  pedalGain: number;
  freewheelClickRateHz: number;
  freewheelClickGain: number;
}

export function computeBikeAudioParams(input: BikeAudioInput): BikeAudioParams {
  const absSpeed = Math.abs(input.speedMps);
  if (!input.riding || absSpeed <= 0.25) {
    return {
      active: false,
      rollGain: 0,
      rollFreqHz: 360,
      pedalRateHz: 0,
      pedalGain: 0,
      freewheelClickRateHz: 0,
      freewheelClickGain: 0,
    };
  }

  const norm = Math.max(0, Math.min(1, (absSpeed - 0.25) / 13.5));
  const isCoasting = !input.pedaling && absSpeed > 1.15;
  return {
    active: true,
    rollGain: 0.008 + norm * 0.03,
    rollFreqHz: 380 + norm * 720,
    pedalRateHz: input.pedaling ? 1.3 + norm * 2.6 : 0,
    pedalGain: input.pedaling ? 0.016 + norm * 0.022 : 0,
    freewheelClickRateHz: isCoasting ? 10 + norm * 26 : 0,
    freewheelClickGain: isCoasting ? 0.008 + norm * 0.011 : 0,
  };
}

export interface KitePullAudioInput {
  active: boolean;
  pulling: boolean;
  tension: number;
  kiteSpeedMps: number;
  tenteioIntensity?: number;
  desbiqueActive?: boolean;
  tensionRate?: number;
}

export interface KitePullAudioParams {
  active: boolean;
  mode: 'idle' | 'puxao' | 'tenteio';
  gain: number;
  centerFreqHz: number;
  membraneBodyHz: number;
  crackleHz: number;
  flutterRateHz: number;
  flutterDepth: number;
  tenteioGain: number;
}

export interface CustomKiteAudioBuffers {
  puxao?: AudioBuffer | null;
  tenteio?: AudioBuffer | null;
  flutterLoop?: AudioBuffer | null;
}

export const PIPA_DESBIQUE_AUDIO_URL = '/assets/aistudio/pipa_tenteio_8678e9f3.wav';
export const PIPA_PUXAO_AUDIO_URL = '/assets/aistudio/pipa_pux_o_d8670fc7.wav';
export const RAIA_AUDIO_URL = '/assets/aistudio/raia_puxao_10465321.wav';

export type KiteAudioCategory = 'pipa' | 'raia';
export type KiteAudioAction = 'none' | 'desbique' | 'puxao';
export type KiteAudioTrackKey = 'pipa_desbique' | 'pipa_puxao' | 'raia';

export const PUXAO_HOLD_THRESHOLD_SEC = 0.135;
export const DESBIQUE_COOLDOWN_SEC = 0.06;

export interface KiteAudioAttenuationConfig {
  minRefDistM: number; // Distance <= this plays at full clarity (1.0)
  maxDistM: number; // Distance >= this becomes completely silent (0.0)
  rolloffPower: number; // Higher = steeper initial drop before smooth tail
  tailBlendStartFrac: number; // Normalized distance where smooth cosine tail eases gain to 0
}

export const DEFAULT_KITE_AUDIO_ATTENUATION: Readonly<KiteAudioAttenuationConfig> = {
  minRefDistM: 4.0,
  maxDistM: 115.0,
  rolloffPower: 1.45,
  tailBlendStartFrac: 0.62,
};

export interface KiteSpatialAudioInput {
  id: string;
  modelId: string;
  distanceM: number;
  pan: number; // -1..1
  speedMps: number;
  windSpeedMps: number;
  tension: number; // 0..1
  isPulling: boolean;
  action?: KiteAudioAction;
  triggerDesbique?: boolean;
  tenteioImpulse?: number; // 0..1
  angularSpeedRad?: number;
  isPlayer?: boolean;
}

export interface KiteSpatialVoiceParams {
  id: string;
  category: KiteAudioCategory;
  trackKey: KiteAudioTrackKey;
  action: KiteAudioAction;
  distanceM: number;
  distGain: number;
  gain: number;
  filterFreqHz: number;
  playbackRate: number;
  pan: number;
}

export function resolveKiteAudioCategory(modelId: string): KiteAudioCategory {
  if (
    modelId === 'raia' ||
    modelId === 'raia_azul' ||
    modelId === 'raia_veloster' ||
    modelId === 'peixinho' ||
    modelId === 'flechinha'
  ) {
    return 'raia';
  }
  return 'pipa';
}

export function resolveKiteActionAudioUrl(
  modelId: string,
  action: Exclude<KiteAudioAction, 'none'>,
): { category: KiteAudioCategory; trackKey: KiteAudioTrackKey; url: string } {
  const category = resolveKiteAudioCategory(modelId);
  if (category === 'raia') {
    return { category, trackKey: 'raia', url: RAIA_AUDIO_URL };
  }
  if (action === 'desbique') {
    return { category, trackKey: 'pipa_desbique', url: PIPA_DESBIQUE_AUDIO_URL };
  }
  return { category, trackKey: 'pipa_puxao', url: PIPA_PUXAO_AUDIO_URL };
}

export interface KiteInputAudioStepResult {
  triggerDesbique: boolean;
  puxaoActive: boolean;
}

/**
 * Classifies left-mouse / touch pull gestures cleanly into:
 * - Quick click/tap (< PUXAO_HOLD_THRESHOLD_SEC) => crisp Desbique trigger
 * - Sustained hold (>= PUXAO_HOLD_THRESHOLD_SEC) => Puxão active until released
 * - Passive flight (no press) => completely silent
 */
export class KiteInputAudioTracker {
  private pressActive = false;
  private holdElapsedSec = 0;
  private puxaoActive = false;
  private queuedDesbique = false;
  private desbiqueCooldownSec = 0;

  public reset(): void {
    this.pressActive = false;
    this.holdElapsedSec = 0;
    this.puxaoActive = false;
    this.queuedDesbique = false;
  }

  public onPressStart(kiteFlying: boolean): void {
    if (!kiteFlying) return;
    if (!this.pressActive) {
      this.pressActive = true;
      this.holdElapsedSec = 0;
      this.puxaoActive = false;
    }
  }

  public onPressEnd(kiteFlying: boolean): void {
    if (!this.pressActive) return;
    if (kiteFlying && !this.puxaoActive && this.holdElapsedSec < PUXAO_HOLD_THRESHOLD_SEC) {
      this.queuedDesbique = true;
    }
    this.pressActive = false;
    this.holdElapsedSec = 0;
    this.puxaoActive = false;
  }

  public onToggleChanged(kiteFlying: boolean, nextPullActive: boolean): void {
    if (!kiteFlying) {
      this.reset();
      return;
    }
    if (nextPullActive) {
      this.pressActive = true;
      this.holdElapsedSec = PUXAO_HOLD_THRESHOLD_SEC;
      this.puxaoActive = true;
    } else {
      if (!this.puxaoActive) {
        this.queuedDesbique = true;
      }
      this.pressActive = false;
      this.holdElapsedSec = 0;
      this.puxaoActive = false;
    }
  }

  public step(
    dt: number,
    kiteFlying: boolean,
    isPullInputDown: boolean,
    pullMode: 'hold' | 'toggle',
  ): KiteInputAudioStepResult {
    const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : 0));
    this.desbiqueCooldownSec = Math.max(0, this.desbiqueCooldownSec - safeDt);

    if (!kiteFlying) {
      this.reset();
      return { triggerDesbique: false, puxaoActive: false };
    }

    if (pullMode === 'toggle') {
      if (isPullInputDown) {
        this.pressActive = true;
        this.puxaoActive = true;
      } else {
        this.pressActive = false;
        this.puxaoActive = false;
      }
    } else {
      if (isPullInputDown) {
        if (!this.pressActive) {
          this.pressActive = true;
          this.holdElapsedSec = 0;
          this.puxaoActive = false;
        }
        this.holdElapsedSec += safeDt;
        if (this.holdElapsedSec >= PUXAO_HOLD_THRESHOLD_SEC) {
          this.puxaoActive = true;
        }
      } else if (this.pressActive) {
        if (!this.puxaoActive && this.holdElapsedSec < PUXAO_HOLD_THRESHOLD_SEC) {
          this.queuedDesbique = true;
        }
        this.pressActive = false;
        this.holdElapsedSec = 0;
        this.puxaoActive = false;
      }
    }

    let triggerDesbique = false;
    if (this.queuedDesbique) {
      this.queuedDesbique = false;
      if (this.desbiqueCooldownSec <= 0) {
        triggerDesbique = true;
        this.desbiqueCooldownSec = DESBIQUE_COOLDOWN_SEC;
      }
    }

    return {
      triggerDesbique,
      puxaoActive: this.puxaoActive,
    };
  }
}

export function computeKiteAudioDistanceGain(
  distanceM: number,
  minRefDistOrConfig: number | Partial<KiteAudioAttenuationConfig> = DEFAULT_KITE_AUDIO_ATTENUATION.minRefDistM,
  maxDistArg = DEFAULT_KITE_AUDIO_ATTENUATION.maxDistM,
): number {
  const cfg: KiteAudioAttenuationConfig =
    typeof minRefDistOrConfig === 'object' && minRefDistOrConfig !== null
      ? {
          minRefDistM: minRefDistOrConfig.minRefDistM ?? DEFAULT_KITE_AUDIO_ATTENUATION.minRefDistM,
          maxDistM: minRefDistOrConfig.maxDistM ?? DEFAULT_KITE_AUDIO_ATTENUATION.maxDistM,
          rolloffPower: minRefDistOrConfig.rolloffPower ?? DEFAULT_KITE_AUDIO_ATTENUATION.rolloffPower,
          tailBlendStartFrac:
            minRefDistOrConfig.tailBlendStartFrac ?? DEFAULT_KITE_AUDIO_ATTENUATION.tailBlendStartFrac,
        }
      : {
          ...DEFAULT_KITE_AUDIO_ATTENUATION,
          minRefDistM: minRefDistOrConfig,
          maxDistM: maxDistArg,
        };

  if (!Number.isFinite(distanceM) || distanceM < 0) return 0;
  if (distanceM >= cfg.maxDistM) return 0;
  if (distanceM <= cfg.minRefDistM) return 1;

  const span = Math.max(1, cfg.maxDistM - cfg.minRefDistM);
  const norm = Math.max(0, Math.min(1, (distanceM - cfg.minRefDistM) / span));

  // Inverse-power atmospheric dropoff combined with a smooth cosine fade-out tail to zero (never snaps abruptly)
  const curve = 1 / (1 + Math.pow(norm * 3.1, cfg.rolloffPower));
  const tailStart = Math.max(0.25, Math.min(0.95, cfg.tailBlendStartFrac));
  let tailMult = 1;
  if (norm > tailStart) {
    const tailT = Math.min(1, (norm - tailStart) / Math.max(0.01, 1 - tailStart));
    tailMult = 0.5 + 0.5 * Math.cos(Math.PI * tailT);
  }
  const gain = curve * tailMult;
  return gain <= 0.0005 ? 0 : Math.min(1, gain);
}

function hashVoiceDetune(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (((h >>> 0) % 1000) / 1000 - 0.5) * 0.04; // -0.02 .. +0.02
}

export function computeKiteSpatialVoiceParams(
  input: KiteSpatialAudioInput,
  attenuationConfig?: Partial<KiteAudioAttenuationConfig>,
): KiteSpatialVoiceParams {
  const action: KiteAudioAction = input.action ?? (input.isPulling ? 'puxao' : 'none');
  const category = resolveKiteAudioCategory(input.modelId);
  const resolved =
    action === 'none'
      ? { trackKey: (category === 'raia' ? 'raia' : 'pipa_puxao') as KiteAudioTrackKey }
      : resolveKiteActionAudioUrl(input.modelId, action);
  const maxDistM = attenuationConfig?.maxDistM ?? DEFAULT_KITE_AUDIO_ATTENUATION.maxDistM;
  const distGain = computeKiteAudioDistanceGain(input.distanceM, attenuationConfig ?? DEFAULT_KITE_AUDIO_ATTENUATION);

  // Passive flight (action === 'none') or out-of-range kites produce zero sound
  if (action !== 'puxao' || distGain <= 0) {
    return {
      id: input.id,
      category,
      trackKey: resolved.trackKey,
      action,
      distanceM: input.distanceM,
      distGain,
      gain: 0,
      filterFreqHz: 1100,
      playbackRate: 1.0,
      pan: Math.max(-0.85, Math.min(0.85, Number.isFinite(input.pan) ? input.pan : 0)),
    };
  }

  const speedNorm = Math.max(0, Math.min(1, input.speedMps / 15.5));
  const windNorm = Math.max(0, Math.min(1, input.windSpeedMps / 12.0));
  const tensionNorm = Math.max(0, Math.min(1, input.tension));
  const activity = Math.max(
    0.22,
    Math.min(1.1, 0.25 + tensionNorm * 0.42 + speedNorm * 0.30 + windNorm * 0.13),
  );

  const distNorm = Math.max(0, Math.min(1, input.distanceM / Math.max(1, maxDistM)));
  const baseLevel = category === 'raia' ? 0.38 : 0.40;
  const gain = Math.min(0.46, distGain * (0.14 + activity * baseLevel));
  const filterFreqHz = (1850 + activity * 2650) * (1 - distNorm * 0.54);
  const playbackRate = Math.max(
    0.9,
    Math.min(1.18, 0.94 + activity * 0.16 + hashVoiceDetune(input.id)),
  );

  return {
    id: input.id,
    category,
    trackKey: resolved.trackKey,
    action,
    distanceM: input.distanceM,
    distGain,
    gain,
    filterFreqHz: Math.max(760, Math.min(5800, filterFreqHz)),
    playbackRate,
    pan: Math.max(-0.85, Math.min(0.85, Number.isFinite(input.pan) ? input.pan : 0)),
  };
}

export function selectAudibleKiteAudioVoices(
  sources: readonly KiteSpatialAudioInput[],
  maxVoices = 4,
  attenuationConfig?: Partial<KiteAudioAttenuationConfig>,
): KiteSpatialVoiceParams[] {
  const bestById = new Map<string, KiteSpatialVoiceParams>();
  for (let i = 0; i < sources.length; i++) {
    const src = sources[i];
    const v = computeKiteSpatialVoiceParams(src, attenuationConfig);
    if (v.action === 'puxao' && v.gain > 0.001) {
      const existing = bestById.get(v.id);
      if (!existing || v.gain > existing.gain) {
        bestById.set(v.id, v);
      }
    }
  }
  const candidates = Array.from(bestById.values());
  candidates.sort((a, b) => b.gain - a.gain || a.distanceM - b.distanceM);
  const picked = candidates.slice(0, Math.max(1, maxVoices));
  if (picked.length > 1) {
    let sum = 0;
    for (let i = 0; i < picked.length; i++) sum += picked[i].gain;
    const headroom = sum > 0.58 ? 0.58 / sum : 1.0;
    if (headroom < 1.0) {
      for (let i = 0; i < picked.length; i++) {
        picked[i] = { ...picked[i], gain: picked[i].gain * headroom };
      }
    }
  }
  return picked;
}

export function computeKitePullAudioParams(_input: KitePullAudioInput): KitePullAudioParams {
  // Legacy procedural flutter disabled; real action-driven WAV audio handles both pipa & raia models
  return {
    active: false,
    mode: 'idle',
    gain: 0,
    centerFreqHz: 750,
    membraneBodyHz: 320,
    crackleHz: 2100,
    flutterRateHz: 18,
    flutterDepth: 0,
    tenteioGain: 0,
  };
}

// Pleasant warm Brazilian major-7 / choro-inspired chord & melody pattern (Hz)
const MUSIC_PROGRESSION: ReadonlyArray<{ bass: number; chord: readonly number[]; lead: number }> = [
  { bass: 130.81, chord: [261.63, 329.63, 392.0, 493.88], lead: 523.25 }, // Cmaj7
  { bass: 146.83, chord: [293.66, 349.23, 440.0, 523.25], lead: 587.33 }, // Dm7
  { bass: 164.81, chord: [329.63, 392.0, 493.88, 587.33], lead: 659.25 }, // Em7
  { bass: 196.0, chord: [293.66, 349.23, 440.0, 493.88], lead: 587.33 }, // G13
  { bass: 130.81, chord: [261.63, 329.63, 392.0, 440.0], lead: 659.25 }, // C6
  { bass: 110.0, chord: [220.0, 261.63, 329.63, 392.0], lead: 523.25 }, // Am7
  { bass: 146.83, chord: [293.66, 349.23, 440.0, 523.25], lead: 440.0 }, // Dm7
  { bass: 196.0, chord: [246.94, 293.66, 349.23, 493.88], lead: 392.0 }, // G7
];

export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private audioSettings: GameSettings = createDefaultGameSettings();
  private sfxMasterGain: GainNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private ambienceActive = false;
  private musicEnabled = false;
  private musicTimerId: number | null = null;
  private musicStep = 0;
  private reelClickAccum = 0;
  private bikePedalAccum = 0;
  private bikeFreewheelAccum = 0;
  private noiseBuffer: AudioBuffer | null = null;
  private crispNoiseBuffer: AudioBuffer | null = null;
  private plasticFlutterBuffer: AudioBuffer | null = null;
  private plasticEnvModBuffer: AudioBuffer | null = null;
  private plasticShaperCurve: Float32Array<ArrayBuffer> | null = null;
  private customKiteBuffers: CustomKiteAudioBuffers = {};

  // Real recorded engine WAV buffer + continuous seamless loop nodes
  private carEngineBuffer: AudioBuffer | null = null;
  private engineAudioLoadStarted = false;
  private carWavSource: AudioBufferSourceNode | null = null;
  private carWavFilter: BiquadFilterNode | null = null;
  private carWavGain: GainNode | null = null;

  // Fallback procedural automotive engine (automatically muted once WAV is active), plus transmission, tire & brake nodes
  private carOscMain: OscillatorNode | null = null;
  private carOscSub: OscillatorNode | null = null;
  private carOscHarmonic: OscillatorNode | null = null;
  private carHarmonicGain: GainNode | null = null;
  private carBodyFilter: BiquadFilterNode | null = null;
  private carBodyGain: GainNode | null = null;
  private carFilter: BiquadFilterNode | null = null;
  private carGain: GainNode | null = null;
  private carTransOsc: OscillatorNode | null = null;
  private carTransFilter: BiquadFilterNode | null = null;
  private carTransGain: GainNode | null = null;
  private carRoadNoiseSrc: AudioBufferSourceNode | null = null;
  private carRoadFilter: BiquadFilterNode | null = null;
  private carRoadGain: GainNode | null = null;
  private carBrakeNoiseSrc: AudioBufferSourceNode | null = null;
  private carBrakeFilter: BiquadFilterNode | null = null;
  private carBrakeGain: GainNode | null = null;

  // Continuous bicycle tire/road synth nodes
  private bikeNoiseSrc: AudioBufferSourceNode | null = null;
  private bikeFilter: BiquadFilterNode | null = null;
  private bikeGain: GainNode | null = null;

  // Continuous vibrating plastic kite-silk synth nodes (legacy cleanup) & spatial real WAV voices
  private kitePullSrc: AudioBufferSourceNode | null = null;
  private kitePullBodyFilter: BiquadFilterNode | null = null;
  private kitePullFilter: BiquadFilterNode | null = null;
  private kitePullEnvModSrc: AudioBufferSourceNode | null = null;
  private kitePullEnvModLp: BiquadFilterNode | null = null;
  private kitePullFlutterDepthGain: GainNode | null = null;
  private kitePullGain: GainNode | null = null;
  private kiteLastTenteioPopTime = 0;

  private kiteWavBuffers: Record<KiteAudioTrackKey, AudioBuffer | null> = {
    pipa_desbique: null,
    pipa_puxao: null,
    raia: null,
  };
  private kiteRaiaRawBuffer: AudioBuffer | null = null;
  private kiteAudioLoadStarted = false;
  private kiteAttenuationConfig: KiteAudioAttenuationConfig = { ...DEFAULT_KITE_AUDIO_ATTENUATION };
  private kiteLastDesbiqueSec = new Map<string, number>();
  private kiteDesbiqueVoices = new Map<
    string,
    {
      src: AudioBufferSourceNode;
      filter: BiquadFilterNode;
      panner: StereoPannerNode;
      gain: GainNode;
      baseGain: number;
      endTimeSec: number;
    }
  >();
  private kiteVoices: Array<{
    src: AudioBufferSourceNode | null;
    trackKey: KiteAudioTrackKey | null;
    filter: BiquadFilterNode | null;
    panner: StereoPannerNode | null;
    gain: GainNode | null;
    activeId: string | null;
    offsetSec: number;
    idleSinceSec: number;
  }> = Array.from({ length: 4 }, (_, idx) => ({
    src: null,
    trackKey: null,
    filter: null,
    panner: null,
    gain: null,
    activeId: null,
    offsetSec: idx * 0.43,
    idleSinceSec: 0,
  }));

  public setKiteAudioAttenuationConfig(partial: Partial<KiteAudioAttenuationConfig>): void {
    this.kiteAttenuationConfig = {
      ...this.kiteAttenuationConfig,
      ...partial,
    };
  }

  public getKiteAudioAttenuationConfig(): KiteAudioAttenuationConfig {
    return { ...this.kiteAttenuationConfig };
  }

  public applySettings(settings: GameSettings): void {
    this.audioSettings = settings;
    this.muted = settings.muted;
    this.syncGainNodes();
    if (this.muted) {
      this.reelClickAccum = 0;
      this.silenceContinuousMotionAudio();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.audioSettings = { ...this.audioSettings, muted };
    this.syncGainNodes();
    if (muted) {
      this.reelClickAccum = 0;
      this.silenceContinuousMotionAudio();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private syncGainNodes(): void {
    if (!this.ctx) return;
    const gains = computeEffectiveAudioGains(this.audioSettings);
    const now = this.ctx.currentTime;
    if (this.sfxMasterGain) {
      this.sfxMasterGain.gain.setTargetAtTime(gains.sfx, now, 0.05);
    }
    if (this.musicMasterGain) {
      this.musicMasterGain.gain.setTargetAtTime(
        this.musicEnabled ? gains.music * 0.42 : 0,
        now,
        0.08,
      );
    }
    if (this.windGain) {
      const targetWind = this.ambienceActive && !this.muted ? 0.018 : 0;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.08);
    }
  }

  public setMusicPlaying(_enabled: boolean): void {
    this.musicEnabled = false;
    this.stopMusicLoop();
    this.syncGainNodes();
  }

  private tryInitContext(autoResume: boolean): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.sfxMasterGain = this.ctx.createGain();
      this.musicMasterGain = this.ctx.createGain();
      this.sfxMasterGain.connect(this.ctx.destination);
      this.musicMasterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
      this.startAmbientBreeze();
      this.syncGainNodes();
      if (!this.engineAudioLoadStarted && typeof fetch === 'function') {
        this.engineAudioLoadStarted = true;
        void this.loadEngineAudioUrl(ENGINE_AUDIO_URL);
      }
      if (!this.kiteAudioLoadStarted && typeof fetch === 'function') {
        this.kiteAudioLoadStarted = true;
        void this.loadKiteAudioUrl('pipa_desbique', PIPA_DESBIQUE_AUDIO_URL);
        void this.loadKiteAudioUrl('pipa_puxao', PIPA_PUXAO_AUDIO_URL);
        void this.loadKiteAudioUrl('raia', RAIA_AUDIO_URL);
      }
    }
    if (autoResume && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Browser autoplay policy blocked before gesture; will unlock on first pointer/key event
      });
    }
  }

  public unlock(): void {
    this.tryInitContext(true);
    this.ambienceActive = true;
    this.syncGainNodes();
  }

  public pauseAmbience(): void {
    this.ambienceActive = false;
    this.reelClickAccum = 0;
    this.silenceContinuousMotionAudio();
    this.syncGainNodes();
  }

  public silenceContinuousMotionAudio(): void {
    this.bikePedalAccum = 0;
    this.bikeFreewheelAccum = 0;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.carWavGain) {
      this.carWavGain.gain.setTargetAtTime(0, now, 0.04);
    }
    if (this.carGain) {
      this.carGain.gain.setTargetAtTime(0, now, 0.04);
    }
    if (this.carTransGain) {
      this.carTransGain.gain.setTargetAtTime(0, now, 0.04);
    }
    if (this.carRoadGain) {
      this.carRoadGain.gain.setTargetAtTime(0, now, 0.04);
    }
    if (this.carBrakeGain) {
      this.carBrakeGain.gain.setTargetAtTime(0, now, 0.04);
    }
    if (this.bikeGain) {
      this.bikeGain.gain.setTargetAtTime(0, now, 0.04);
    }
    if (this.kitePullGain) {
      this.kitePullGain.gain.setTargetAtTime(0, now, 0.04);
    }
    for (let i = 0; i < this.kiteVoices.length; i++) {
      const v = this.kiteVoices[i];
      if (v.gain) {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0, now, 0.025);
      }
      if (v.src) {
        const oldSrc = v.src;
        v.src = null;
        try {
          oldSrc.stop(now + 0.09);
        } catch {
          // ignore
        }
      }
      v.activeId = null;
      v.trackKey = null;
      v.idleSinceSec = now;
    }
    this.stopAllDesbiqueVoices(now);
  }

  private stopAllDesbiqueVoices(now: number): void {
    for (const [id, dv] of this.kiteDesbiqueVoices.entries()) {
      try {
        dv.gain.gain.cancelScheduledValues(now);
        dv.gain.gain.setTargetAtTime(0, now, 0.015);
        dv.src.stop(now + 0.06);
      } catch {
        // ignore
      }
      this.kiteDesbiqueVoices.delete(id);
    }
  }

  public setCarEngineBuffer(rawBuffer: AudioBuffer | null): void {
    if (!rawBuffer || !this.ctx) {
      this.carEngineBuffer = rawBuffer;
      return;
    }
    this.carEngineBuffer = createSeamlessLoopBuffer(this.ctx, rawBuffer);
    if (this.carWavSource) {
      try {
        this.carWavSource.stop();
      } catch {
        // Ignore already-stopped loop source
      }
      this.carWavSource = null;
      this.carWavFilter = null;
      this.carWavGain = null;
    }
  }

  public async loadEngineAudioUrl(url = ENGINE_AUDIO_URL): Promise<boolean> {
    this.tryInitContext(false);
    if (!this.ctx || typeof fetch !== 'function') return false;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return false;
      const arr = await resp.arrayBuffer();
      if (!this.ctx) return false;
      const decoded = await this.ctx.decodeAudioData(arr);
      this.setCarEngineBuffer(decoded);
      return true;
    } catch {
      return false;
    }
  }

  private ensureCarWavNodes(): boolean {
    if (!this.ctx || !this.sfxMasterGain || !this.carEngineBuffer) return false;
    if (this.carWavSource && this.carWavFilter && this.carWavGain) {
      return true;
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.carEngineBuffer;
    src.loop = true;
    src.playbackRate.setValueAtTime(0.37, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(0.8, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMasterGain);
    src.start(now);

    this.carWavSource = src;
    this.carWavFilter = filter;
    this.carWavGain = gain;
    return true;
  }

  private ensureCarAudioNodes(): boolean {
    if (!this.ctx || !this.sfxMasterGain) return false;
    if (
      this.carOscMain &&
      this.carOscSub &&
      this.carOscHarmonic &&
      this.carHarmonicGain &&
      this.carBodyFilter &&
      this.carBodyGain &&
      this.carFilter &&
      this.carGain &&
      this.carTransOsc &&
      this.carTransFilter &&
      this.carTransGain &&
      this.carRoadGain &&
      this.carBrakeGain
    ) {
      return true;
    }
    const now = this.ctx.currentTime;

    // 1. Multi-harmonic 4-cylinder engine synthesizer (combustion pulse + fundamental + intake/exhaust resonance)
    const oscMain = this.ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(34, now);

    const oscSub = this.ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(17, now);

    const oscHarmonic = this.ctx.createOscillator();
    oscHarmonic.type = 'sawtooth';
    oscHarmonic.frequency.setValueAtTime(51, now);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.76, now);

    const harmGain = this.ctx.createGain();
    harmGain.gain.setValueAtTime(0.26, now);

    const bodyFilter = this.ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.setValueAtTime(160, now);
    bodyFilter.Q.setValueAtTime(1.65, now);

    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(0.24, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, now);
    filter.Q.setValueAtTime(1.15, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    oscMain.connect(filter);
    oscMain.connect(bodyFilter);
    oscSub.connect(subGain);
    subGain.connect(filter);
    oscHarmonic.connect(harmGain);
    harmGain.connect(filter);
    harmGain.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(gain);
    filter.connect(gain);
    gain.connect(this.sfxMasterGain);

    // 2. Mechanical gearbox / drivetrain resonance
    const transOsc = this.ctx.createOscillator();
    transOsc.type = 'triangle';
    transOsc.frequency.setValueAtTime(280, now);

    const transFilter = this.ctx.createBiquadFilter();
    transFilter.type = 'bandpass';
    transFilter.frequency.setValueAtTime(360, now);
    transFilter.Q.setValueAtTime(2.4, now);

    const transGain = this.ctx.createGain();
    transGain.gain.setValueAtTime(0, now);

    transOsc.connect(transFilter);
    transFilter.connect(transGain);
    transGain.connect(this.sfxMasterGain);

    // 3. Filtered tire / asphalt road contact noise
    const roadGain = this.ctx.createGain();
    roadGain.gain.setValueAtTime(0, now);
    if (this.noiseBuffer) {
      const rSrc = this.ctx.createBufferSource();
      rSrc.buffer = this.noiseBuffer;
      rSrc.loop = true;

      const rFilt = this.ctx.createBiquadFilter();
      rFilt.type = 'bandpass';
      rFilt.frequency.setValueAtTime(420, now);
      rFilt.Q.setValueAtTime(0.75, now);

      rSrc.connect(rFilt);
      rFilt.connect(roadGain);
      roadGain.connect(this.sfxMasterGain);
      rSrc.start(now);
      this.carRoadNoiseSrc = rSrc;
      this.carRoadFilter = rFilt;
    }

    // 4. Filtered brake disc / pad friction noise
    const brakeGain = this.ctx.createGain();
    brakeGain.gain.setValueAtTime(0, now);
    if (this.crispNoiseBuffer) {
      const bSrc = this.ctx.createBufferSource();
      bSrc.buffer = this.crispNoiseBuffer;
      bSrc.loop = true;

      const bFilt = this.ctx.createBiquadFilter();
      bFilt.type = 'bandpass';
      bFilt.frequency.setValueAtTime(880, now);
      bFilt.Q.setValueAtTime(1.8, now);

      bSrc.connect(bFilt);
      bFilt.connect(brakeGain);
      brakeGain.connect(this.sfxMasterGain);
      bSrc.start(now);
      this.carBrakeNoiseSrc = bSrc;
      this.carBrakeFilter = bFilt;
    }

    oscMain.start(now);
    oscSub.start(now);
    oscHarmonic.start(now);
    transOsc.start(now);
    this.carOscMain = oscMain;
    this.carOscSub = oscSub;
    this.carOscHarmonic = oscHarmonic;
    this.carHarmonicGain = harmGain;
    this.carBodyFilter = bodyFilter;
    this.carBodyGain = bodyGain;
    this.carFilter = filter;
    this.carGain = gain;
    this.carTransOsc = transOsc;
    this.carTransFilter = transFilter;
    this.carTransGain = transGain;
    this.carRoadGain = roadGain;
    this.carBrakeGain = brakeGain;
    return true;
  }

  private ensureBikeAudioNodes(): boolean {
    if (!this.ctx || !this.sfxMasterGain || !this.noiseBuffer) return false;
    if (this.bikeNoiseSrc && this.bikeFilter && this.bikeGain) return true;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMasterGain);
    src.start(now);

    this.bikeNoiseSrc = src;
    this.bikeFilter = filter;
    this.bikeGain = gain;
    return true;
  }

  public setCustomKiteAudioBuffers(buffers: CustomKiteAudioBuffers): void {
    this.customKiteBuffers = { ...this.customKiteBuffers, ...buffers };
    // Restart continuous kite flutter source if a custom loop buffer is installed
    if (buffers.flutterLoop !== undefined && this.kitePullSrc) {
      try {
        this.kitePullSrc.stop();
        this.kitePullEnvModSrc?.stop();
      } catch {
        // Ignore stop errors
      }
      this.kitePullSrc = null;
      this.kitePullBodyFilter = null;
      this.kitePullFilter = null;
      this.kitePullEnvModSrc = null;
      this.kitePullEnvModLp = null;
      this.kitePullFlutterDepthGain = null;
      this.kitePullGain = null;
    }
  }

  public async loadCustomKiteAudioUrls(urls: {
    puxaoUrl?: string;
    tenteioUrl?: string;
    flutterLoopUrl?: string;
  }): Promise<void> {
    this.tryInitContext(false);
    if (!this.ctx) return;
    const decodeUrl = async (url?: string): Promise<AudioBuffer | null> => {
      if (!url || !this.ctx) return null;
      try {
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const arr = await resp.arrayBuffer();
        return await this.ctx.decodeAudioData(arr);
      } catch {
        return null;
      }
    };
    const [puxao, tenteio, flutterLoop] = await Promise.all([
      decodeUrl(urls.puxaoUrl),
      decodeUrl(urls.tenteioUrl),
      decodeUrl(urls.flutterLoopUrl),
    ]);
    this.setCustomKiteAudioBuffers({
      ...(puxao ? { puxao } : {}),
      ...(tenteio ? { tenteio } : {}),
      ...(flutterLoop ? { flutterLoop } : {}),
    });
  }

  private ensureKitePullAudioNodes(): boolean {
    const srcBuffer = this.customKiteBuffers.flutterLoop ?? this.plasticFlutterBuffer ?? this.crispNoiseBuffer;
    const modBuffer = this.plasticEnvModBuffer ?? this.noiseBuffer;
    if (!this.ctx || !this.sfxMasterGain || !srcBuffer || !modBuffer) return false;
    if (
      this.kitePullSrc &&
      this.kitePullBodyFilter &&
      this.kitePullFilter &&
      this.kitePullEnvModSrc &&
      this.kitePullEnvModLp &&
      this.kitePullFlutterDepthGain &&
      this.kitePullGain
    ) {
      return true;
    }
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = srcBuffer;
    src.loop = true;

    // Taut thin plastic sheet body resonance (300-520 Hz soft paper/cellophane drum)
    const bodyFilter = this.ctx.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.setValueAtTime(340, now);
    bodyFilter.Q.setValueAtTime(1.1, now);

    // Crisp crinkle & fluttering edge (1.8-3.8 kHz cellophane rustle)
    const crackleFilter = this.ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.setValueAtTime(2200, now);
    crackleFilter.Q.setValueAtTime(0.85, now);

    const bodyMix = this.ctx.createGain();
    bodyMix.gain.setValueAtTime(0.58, now);
    const crackleMix = this.ctx.createGain();
    crackleMix.gain.setValueAtTime(0.92, now);

    const shaper = this.ctx.createWaveShaper();
    if (this.plasticShaperCurve) {
      shaper.curve = this.plasticShaperCurve;
    }

    // Stochastic aperiodic flutter modulator (replaces robotic triangle LFO!)
    const flutterModGain = this.ctx.createGain();
    flutterModGain.gain.setValueAtTime(0.72, now);

    const envModSrc = this.ctx.createBufferSource();
    envModSrc.buffer = modBuffer;
    envModSrc.loop = true;

    const envModLp = this.ctx.createBiquadFilter();
    envModLp.type = 'lowpass';
    envModLp.frequency.setValueAtTime(26, now);
    envModLp.Q.setValueAtTime(0.7, now);

    const envDepth = this.ctx.createGain();
    envDepth.gain.setValueAtTime(0.38, now);

    envModSrc.connect(envModLp);
    envModLp.connect(envDepth);
    envDepth.connect(flutterModGain.gain);

    const outGain = this.ctx.createGain();
    outGain.gain.setValueAtTime(0, now);

    src.connect(bodyFilter);
    bodyFilter.connect(bodyMix);
    bodyMix.connect(shaper);

    src.connect(crackleFilter);
    crackleFilter.connect(crackleMix);
    crackleMix.connect(shaper);

    shaper.connect(flutterModGain);
    flutterModGain.connect(outGain);
    outGain.connect(this.sfxMasterGain);

    src.start(now, Math.random() * 0.9);
    envModSrc.start(now, Math.random() * 0.7);

    this.kitePullSrc = src;
    this.kitePullBodyFilter = bodyFilter;
    this.kitePullFilter = crackleFilter;
    this.kitePullEnvModSrc = envModSrc;
    this.kitePullEnvModLp = envModLp;
    this.kitePullFlutterDepthGain = envDepth;
    this.kitePullGain = outGain;
    return true;
  }

  public playCarGearShift(fromGear: number, toGear: number): void {
    if (this.muted || !this.ambienceActive || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const isUpshift = toGear > fromGear && fromGear >= 1;

    // 1) Crisp mechanical gear-lever & synchro engagement click
    if (this.crispNoiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.crispNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isUpshift ? 1150 : 880, now);
      bp.Q.value = 2.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.036, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0004, now + 0.048);
      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(target);
      nSrc.start(now, Math.random() * 0.4, 0.055);
    }

    // 2) Subtle muffled drivetrain engagement thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isUpshift ? 132 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.06);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0004, now + 0.068);
    osc.connect(g);
    g.connect(target);
    osc.start(now);
    osc.stop(now + 0.072);
  }

  public updateCarAudio(input: CarAudioInput): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const params = computeCarAudioParams(input);
    if (this.muted || !this.ambienceActive || !params.active) {
      if (this.carWavGain) this.carWavGain.gain.setTargetAtTime(0, now, 0.06);
      if (this.carGain) this.carGain.gain.setTargetAtTime(0, now, 0.06);
      if (this.carTransGain) this.carTransGain.gain.setTargetAtTime(0, now, 0.06);
      if (this.carRoadGain) this.carRoadGain.gain.setTargetAtTime(0, now, 0.06);
      if (this.carBrakeGain) this.carBrakeGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    if (
      !this.ensureCarAudioNodes() ||
      !this.carOscMain ||
      !this.carOscSub ||
      !this.carOscHarmonic ||
      !this.carHarmonicGain ||
      !this.carBodyFilter ||
      !this.carBodyGain ||
      !this.carFilter ||
      !this.carGain ||
      !this.carTransOsc ||
      !this.carTransFilter ||
      !this.carTransGain ||
      !this.carRoadGain ||
      !this.carBrakeGain
    ) {
      return;
    }

    const hasWavEngine =
      this.ensureCarWavNodes() &&
      Boolean(this.carWavSource) &&
      Boolean(this.carWavFilter) &&
      Boolean(this.carWavGain);

    if (hasWavEngine && this.carWavSource && this.carWavFilter && this.carWavGain) {
      // Real recorded engine loop active: silence procedural engine oscillators so they never play simultaneously
      this.carWavSource.playbackRate.setTargetAtTime(params.wavPlaybackRate, now, 0.045);
      this.carWavFilter.frequency.setTargetAtTime(params.wavFilterFreqHz, now, 0.05);
      this.carWavFilter.Q.setTargetAtTime(params.wavFilterQ, now, 0.05);
      this.carWavGain.gain.setTargetAtTime(params.wavGain, now, 0.048);
      this.carGain.gain.setTargetAtTime(0, now, 0.03);
    } else {
      // Fallback only before WAV buffer finishes decoding
      this.carOscMain.frequency.setTargetAtTime(params.rpmFreqHz, now, 0.045);
      this.carOscSub.frequency.setTargetAtTime(params.rpmFreqHz * 0.5, now, 0.045);
      this.carOscHarmonic.frequency.setTargetAtTime(params.rpmFreqHz * 1.5, now, 0.045);
      this.carHarmonicGain.gain.setTargetAtTime(params.harmonicGain, now, 0.05);
      this.carBodyFilter.frequency.setTargetAtTime(params.bodyResonanceHz, now, 0.055);
      this.carBodyGain.gain.setTargetAtTime(params.bodyResonanceGain, now, 0.055);
      this.carFilter.frequency.setTargetAtTime(params.filterFreqHz, now, 0.05);
      this.carFilter.Q.setTargetAtTime(params.filterQ, now, 0.05);
      this.carGain.gain.setTargetAtTime(params.gain, now, 0.048);
    }

    this.carTransOsc.frequency.setTargetAtTime(params.transmissionFreqHz, now, 0.065);
    this.carTransFilter.frequency.setTargetAtTime(params.transmissionFreqHz * 1.15, now, 0.065);
    this.carTransGain.gain.setTargetAtTime(params.transmissionGain, now, 0.055);

    if (this.carRoadFilter) {
      this.carRoadFilter.frequency.setTargetAtTime(params.tireNoiseFreqHz, now, 0.075);
    }
    this.carRoadGain.gain.setTargetAtTime(params.tireNoiseGain, now, 0.075);

    if (this.carBrakeFilter) {
      this.carBrakeFilter.frequency.setTargetAtTime(params.brakeFreqHz, now, 0.05);
    }
    this.carBrakeGain.gain.setTargetAtTime(params.brakeGain, now, 0.045);
  }

  private triggerBikePedalStroke(atTime: number, gainAmp: number): void {
    if (!this.ctx) return;
    const target = this.getSfxTarget();
    if (!target) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 175 + Math.random() * 22;
    osc.frequency.setValueAtTime(base, atTime);
    osc.frequency.exponentialRampToValueAtTime(92, atTime + 0.045);
    g.gain.setValueAtTime(0.0001, atTime);
    g.gain.linearRampToValueAtTime(gainAmp, atTime + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0004, atTime + 0.055);
    osc.connect(g);
    g.connect(target);
    osc.start(atTime);
    osc.stop(atTime + 0.06);
  }

  public updateBikeAudio(input: BikeAudioInput, dt: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const params = computeBikeAudioParams(input);
    if (this.muted || !this.ambienceActive || !params.active || dt <= 0) {
      this.bikePedalAccum = 0;
      this.bikeFreewheelAccum = 0;
      if (this.bikeGain) {
        this.bikeGain.gain.setTargetAtTime(0, now, 0.04);
      }
      return;
    }

    if (this.ensureBikeAudioNodes() && this.bikeFilter && this.bikeGain) {
      this.bikeFilter.frequency.setTargetAtTime(params.rollFreqHz, now, 0.06);
      this.bikeGain.gain.setTargetAtTime(params.rollGain, now, 0.06);
    }

    const stepDt = Math.min(dt, 0.05);
    if (params.pedalRateHz > 0) {
      this.bikeFreewheelAccum = 0;
      this.bikePedalAccum += params.pedalRateHz * stepDt;
      if (this.bikePedalAccum >= 1) {
        this.bikePedalAccum = this.bikePedalAccum % 1;
        this.triggerBikePedalStroke(now, params.pedalGain);
      }
    } else if (params.freewheelClickRateHz > 0) {
      this.bikePedalAccum = 0;
      this.bikeFreewheelAccum += params.freewheelClickRateHz * stepDt;
      let spawned = 0;
      while (this.bikeFreewheelAccum >= 1 && spawned < 4) {
        this.bikeFreewheelAccum -= 1;
        const fracBehind = this.bikeFreewheelAccum / params.freewheelClickRateHz;
        const offsetSec = Math.max(0, Math.min(stepDt, stepDt - fracBehind));
        this.triggerRatchetClick(
          now + offsetSec,
          0.3,
          1950,
          params.freewheelClickGain,
        );
        spawned++;
      }
    }
  }

  private triggerPlasticMembraneBurst(
    atTime: number,
    durationSec: number,
    bodyHz: number,
    crackleHz: number,
    peakGain: number,
    crinkleFlutterHz: number,
  ): void {
    if (!this.ctx) return;
    const target = this.getSfxTarget();
    const buf = this.plasticFlutterBuffer ?? this.crispNoiseBuffer;
    const modBuf = this.plasticEnvModBuffer ?? this.noiseBuffer;
    if (!target || !buf) return;

    const startOffset = Math.random() * Math.max(0.1, buf.duration - durationSec - 0.05);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    // Slight natural speed variation so every pull / tenteio has distinct organic texture
    src.playbackRate.setValueAtTime(0.88 + Math.random() * 0.26, atTime);

    const bodyBp = this.ctx.createBiquadFilter();
    bodyBp.type = 'bandpass';
    bodyBp.frequency.setValueAtTime(bodyHz * (0.91 + Math.random() * 0.18), atTime);
    bodyBp.Q.setValueAtTime(1.15, atTime);

    const crackleBp = this.ctx.createBiquadFilter();
    crackleBp.type = 'bandpass';
    crackleBp.frequency.setValueAtTime(crackleHz * (0.88 + Math.random() * 0.24), atTime);
    crackleBp.frequency.exponentialRampToValueAtTime(crackleHz * 1.24, atTime + durationSec * 0.55);
    crackleBp.Q.setValueAtTime(0.9, atTime);

    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(0.58, atTime);
    const crackleGain = this.ctx.createGain();
    crackleGain.gain.setValueAtTime(0.95, atTime);

    const shaper = this.ctx.createWaveShaper();
    if (this.plasticShaperCurve) shaper.curve = this.plasticShaperCurve;

    const flutterMod = this.ctx.createGain();
    flutterMod.gain.setValueAtTime(0.72, atTime);

    let modSrc: AudioBufferSourceNode | null = null;
    if (modBuf) {
      modSrc = this.ctx.createBufferSource();
      modSrc.buffer = modBuf;
      modSrc.loop = true;
      const modLp = this.ctx.createBiquadFilter();
      modLp.type = 'lowpass';
      modLp.frequency.setValueAtTime(crinkleFlutterHz * (0.9 + Math.random() * 0.22), atTime);
      const modDepth = this.ctx.createGain();
      modDepth.gain.setValueAtTime(0.42, atTime);
      modSrc.connect(modLp);
      modLp.connect(modDepth);
      modDepth.connect(flutterMod.gain);
    }

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, atTime);
    env.gain.linearRampToValueAtTime(peakGain, atTime + Math.min(0.011, durationSec * 0.14));
    env.gain.exponentialRampToValueAtTime(0.0005, atTime + durationSec);

    src.connect(bodyBp);
    bodyBp.connect(bodyGain);
    bodyGain.connect(shaper);

    src.connect(crackleBp);
    crackleBp.connect(crackleGain);
    crackleGain.connect(shaper);

    shaper.connect(flutterMod);
    flutterMod.connect(env);
    env.connect(target);

    src.start(atTime, startOffset, durationSec + 0.02);
    if (modSrc) {
      modSrc.start(atTime, Math.random() * 0.8, durationSec + 0.02);
    }
  }

  public async loadKiteAudioUrl(trackKey: KiteAudioTrackKey, url: string): Promise<boolean> {
    this.tryInitContext(false);
    if (!this.ctx || typeof fetch !== 'function') return false;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return false;
      const arr = await resp.arrayBuffer();
      if (!this.ctx) return false;
      const decoded = await this.ctx.decodeAudioData(arr);
      if (trackKey === 'pipa_desbique') {
        // Crisp 0.44s one-shot tenteio/desbique clip (do not crossfade-loop)
        this.kiteWavBuffers.pipa_desbique = decoded;
      } else if (trackKey === 'pipa_puxao') {
        // Trim trailing ~0.12s decay before building seamless loop so sustained pulls never dip
        const trimSamples = Math.max(Math.floor(decoded.sampleRate * 0.5), decoded.length - Math.floor(decoded.sampleRate * 0.12));
        if (trimSamples < decoded.length && trimSamples > decoded.sampleRate * 0.5) {
          const trimmed = this.ctx.createBuffer(decoded.numberOfChannels, trimSamples, decoded.sampleRate);
          for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
            trimmed.getChannelData(ch).set(decoded.getChannelData(ch).subarray(0, trimSamples));
          }
          this.kiteWavBuffers.pipa_puxao = createSeamlessLoopBuffer(this.ctx, trimmed, 0.055);
        } else {
          this.kiteWavBuffers.pipa_puxao = createSeamlessLoopBuffer(this.ctx, decoded, 0.055);
        }
      } else {
        this.kiteRaiaRawBuffer = decoded;
        this.kiteWavBuffers.raia = createSeamlessLoopBuffer(this.ctx, decoded, 0.045);
      }
      return true;
    } catch {
      return false;
    }
  }

  public playKiteDesbique(
    id: string,
    modelId: string,
    distanceM: number,
    pan = 0,
  ): boolean {
    if (this.muted || !this.ambienceActive || !this.ctx || this.ctx.state !== 'running') {
      return false;
    }
    if (!this.sfxMasterGain) return false;

    const distGain = computeKiteAudioDistanceGain(distanceM, this.kiteAttenuationConfig);
    if (distGain <= 0.001) return false;

    const now = this.ctx.currentTime;
    const prevTime = this.kiteLastDesbiqueSec.get(id) ?? -Infinity;
    if (now - prevTime < DESBIQUE_COOLDOWN_SEC * 0.9) {
      return false;
    }

    const { category, trackKey } = resolveKiteActionAudioUrl(modelId, 'desbique');
    const buf =
      category === 'raia'
        ? this.kiteRaiaRawBuffer ?? this.kiteWavBuffers.raia
        : this.kiteWavBuffers.pipa_desbique;
    if (!buf) return false;

    this.kiteLastDesbiqueSec.set(id, now);

    // Stop any previous desbique playback on this same kite to guarantee zero duplicate overlap
    const prevVoice = this.kiteDesbiqueVoices.get(id);
    if (prevVoice) {
      try {
        prevVoice.gain.gain.cancelScheduledValues(now);
        prevVoice.gain.gain.setTargetAtTime(0, now, 0.008);
        prevVoice.src.stop(now + 0.032);
      } catch {
        // ignore stopped source
      }
      this.kiteDesbiqueVoices.delete(id);
    }

    const maxDistM = Math.max(1, this.kiteAttenuationConfig.maxDistM);
    const distNorm = Math.max(0, Math.min(1, distanceM / maxDistM));

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = false;
    // Slight natural pitch variation per flick without changing real character
    src.playbackRate.setValueAtTime(0.96 + Math.random() * 0.08, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(850, 5600 * (1 - distNorm * 0.52)), now);
    filter.Q.setValueAtTime(0.7, now);

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, Number.isFinite(pan) ? pan : 0)), now);

    const gain = this.ctx.createGain();
    const isRaiaBurst = category === 'raia';
    // Balance pipa_tenteio (~-19dB) vs raia_puxao (~-12.6dB)
    const baseGain = isRaiaBurst ? 0.36 : 0.56;
    const targetGain = Math.min(0.62, distGain * baseGain);
    const playDur = isRaiaBurst ? Math.min(0.42, Math.max(0.24, buf.duration - 0.05)) : buf.duration;
    const startOffset =
      isRaiaBurst && buf.duration > playDur + 0.1
        ? (Math.random() * Math.max(0.05, buf.duration - playDur - 0.05))
        : 0;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetGain, now + 0.006);
    if (isRaiaBurst) {
      gain.gain.setValueAtTime(targetGain, now + Math.max(0.02, playDur - 0.09));
      gain.gain.exponentialRampToValueAtTime(0.0005, now + playDur);
    } else {
      gain.gain.setValueAtTime(targetGain, now + Math.max(0.02, playDur - 0.035));
      gain.gain.linearRampToValueAtTime(0.0001, now + playDur);
    }

    src.connect(filter);
    filter.connect(panner);
    panner.connect(gain);
    gain.connect(this.sfxMasterGain);

    const entry = {
      src,
      filter,
      panner,
      gain,
      baseGain,
      endTimeSec: now + playDur,
    };
    this.kiteDesbiqueVoices.set(id, entry);
    src.onended = () => {
      const current = this.kiteDesbiqueVoices.get(id);
      if (current && current.src === src) {
        this.kiteDesbiqueVoices.delete(id);
      }
      try {
        src.disconnect();
        filter.disconnect();
        panner.disconnect();
        gain.disconnect();
      } catch {
        // ignore disconnect errors
      }
    };

    if (isRaiaBurst) {
      src.start(now, startOffset, playDur + 0.015);
    } else {
      src.start(now, 0);
    }
    return true;
  }

  private ensureKiteVoiceSlot(slotIdx: number, trackKey: KiteAudioTrackKey): boolean {
    if (!this.ctx || !this.sfxMasterGain) return false;
    const buf = this.kiteWavBuffers[trackKey];
    if (!buf) return false;
    const slot = this.kiteVoices[slotIdx];
    const now = this.ctx.currentTime;

    if (!slot.filter || !slot.panner || !slot.gain) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.Q.setValueAtTime(0.7, now);

      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(0, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0, now);

      filter.connect(panner);
      panner.connect(gain);
      gain.connect(this.sfxMasterGain);

      slot.filter = filter;
      slot.panner = panner;
      slot.gain = gain;
    }

    if (slot.src && slot.trackKey === trackKey) {
      slot.idleSinceSec = Infinity;
      return true;
    }

    if (slot.src) {
      try {
        slot.src.stop();
        slot.src.disconnect();
      } catch {
        // ignore stopped buffer
      }
      slot.src = null;
    }

    if (slot.gain) {
      slot.gain.gain.cancelScheduledValues(now);
      slot.gain.gain.setValueAtTime(0, now);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(slot.filter);
    const startOffset = (slot.offsetSec + slotIdx * 0.37) % Math.max(0.2, buf.duration - 0.08);
    src.start(now, startOffset);

    slot.src = src;
    slot.trackKey = trackKey;
    slot.idleSinceSec = Infinity;
    return true;
  }

  public updateSpatialKitesAudio(sources: readonly KiteSpatialAudioInput[]): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (this.muted || !this.ambienceActive || sources.length === 0) {
      this.stopAllDesbiqueVoices(now);
      for (let i = 0; i < this.kiteVoices.length; i++) {
        const slot = this.kiteVoices[i];
        if (slot.activeId !== null) {
          slot.idleSinceSec = now;
        }
        if (slot.gain) {
          slot.gain.gain.setTargetAtTime(0, now, 0.032);
        }
        slot.activeId = null;
        if (slot.src && now - slot.idleSinceSec >= 0.14) {
          try {
            slot.src.stop();
            slot.src.disconnect();
          } catch {
            // ignore
          }
          slot.src = null;
          slot.trackKey = null;
        }
      }
      return;
    }

    // Trigger any queued bot/kite desbique events and update spatial distance/pan on active desbique voices
    const sourceMap = new Map<string, KiteSpatialAudioInput>();
    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      sourceMap.set(s.id, s);
      if (s.triggerDesbique) {
        this.playKiteDesbique(s.id, s.modelId, s.distanceM, s.pan);
      }
    }

    const maxDistM = Math.max(1, this.kiteAttenuationConfig.maxDistM);
    for (const [id, dv] of this.kiteDesbiqueVoices.entries()) {
      const s = sourceMap.get(id);
      if (s) {
        const dg = computeKiteAudioDistanceGain(s.distanceM, this.kiteAttenuationConfig);
        const distNorm = Math.max(0, Math.min(1, s.distanceM / maxDistM));
        const activeTarget = Math.min(0.62, dg * dv.baseGain);
        if (now < dv.endTimeSec - 0.095) {
          dv.gain.gain.setTargetAtTime(activeTarget, now, 0.035);
        }
        dv.filter.frequency.setTargetAtTime(Math.max(850, 5600 * (1 - distNorm * 0.52)), now, 0.045);
        dv.panner.pan.setTargetAtTime(
          Math.max(-0.85, Math.min(0.85, Number.isFinite(s.pan) ? s.pan : 0)),
          now,
          0.045,
        );
      }
    }

    const selected = selectAudibleKiteAudioVoices(
      sources,
      this.kiteVoices.length,
      this.kiteAttenuationConfig,
    );
    const usedSlots = new Set<number>();

    // First pass: keep voices whose kite ID & track already occupy a slot to avoid phase jumps
    const pending: KiteSpatialVoiceParams[] = [];
    for (let i = 0; i < selected.length; i++) {
      const target = selected[i];
      const existingIdx = this.kiteVoices.findIndex(
        (s, idx) => !usedSlots.has(idx) && s.activeId === target.id && s.trackKey === target.trackKey,
      );
      if (existingIdx >= 0) {
        usedSlots.add(existingIdx);
        this.applyVoiceSlotParams(existingIdx, target, now, false);
      } else {
        pending.push(target);
      }
    }

    // Second pass: assign newly pulling / track-changed kites into free slots
    let nextFree = 0;
    for (let i = 0; i < pending.length; i++) {
      while (nextFree < this.kiteVoices.length && usedSlots.has(nextFree)) {
        nextFree++;
      }
      if (nextFree >= this.kiteVoices.length) break;
      usedSlots.add(nextFree);
      this.applyVoiceSlotParams(nextFree, pending[i], now, true);
      nextFree++;
    }

    // Fade out and cleanly stop any unused voice slots once pulling stops
    for (let i = 0; i < this.kiteVoices.length; i++) {
      if (!usedSlots.has(i)) {
        const slot = this.kiteVoices[i];
        if (slot.activeId !== null) {
          slot.idleSinceSec = now;
        }
        if (slot.gain) {
          slot.gain.gain.setTargetAtTime(0, now, 0.032);
        }
        slot.activeId = null;
        if (slot.src && now - slot.idleSinceSec >= 0.14) {
          try {
            slot.src.stop();
            slot.src.disconnect();
          } catch {
            // ignore
          }
          slot.src = null;
          slot.trackKey = null;
        }
      }
    }
  }

  private applyVoiceSlotParams(
    slotIdx: number,
    params: KiteSpatialVoiceParams,
    now: number,
    isFreshAssignment: boolean,
  ): void {
    if (!this.ensureKiteVoiceSlot(slotIdx, params.trackKey)) return;
    const slot = this.kiteVoices[slotIdx];
    slot.activeId = params.id;
    slot.idleSinceSec = Infinity;
    const smoothTc = isFreshAssignment ? 0.035 : 0.065;
    if (slot.src) {
      slot.src.playbackRate.setTargetAtTime(params.playbackRate, now, 0.07);
    }
    if (slot.filter) {
      slot.filter.frequency.setTargetAtTime(params.filterFreqHz, now, 0.07);
    }
    if (slot.panner) {
      slot.panner.pan.setTargetAtTime(params.pan, now, 0.07);
    }
    if (slot.gain) {
      slot.gain.gain.setTargetAtTime(params.gain, now, smoothTc);
    }
  }

  public playKitePuxao(_tension = 0.6, _kiteSpeedMps = 6.0): void {
    // Handled via action-driven spatial WAV voices in updateSpatialKitesAudio
  }

  public playKiteTenteio(_intensity = 0.55): void {
    // Handled via playKiteDesbique
  }

  public updateKitePullAudio(_input: KitePullAudioInput): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.kitePullGain) {
      this.kitePullGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined' || this.musicTimerId !== null) return;
    this.musicTimerId = window.setInterval(() => {
      if (!this.musicEnabled || this.muted || !this.ctx || !this.musicMasterGain) return;
      if (this.ctx.state !== 'running') return;
      const gains = computeEffectiveAudioGains(this.audioSettings);
      if (gains.music <= 0.005) return;
      this.scheduleMusicStep(this.musicStep);
      this.musicStep = (this.musicStep + 1) % 32;
    }, 240);
  }

  private stopMusicLoop(): void {
    if (this.musicTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private scheduleMusicStep(step: number): void {
    if (!this.ctx || !this.musicMasterGain) return;
    const now = this.ctx.currentTime;
    const barIdx = Math.floor(step / 4) % MUSIC_PROGRESSION.length;
    const beat = step % 4;
    const prog = MUSIC_PROGRESSION[barIdx];

    // Warm nylon bass thumb note on beat 0 & syncopated beat 2
    if (beat === 0 || beat === 2) {
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(beat === 0 ? prog.bass : prog.bass * 1.5, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.musicMasterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }

    // Light Brazilian cavaquinho / acoustic chord pluck on off-beats
    if (beat === 1 || beat === 3) {
      const notes = beat === 1 ? prog.chord.slice(0, 3) : prog.chord.slice(1, 4);
      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.musicMasterGain) return;
        const startT = now + idx * 0.014;
        const osc = this.ctx.createOscillator();
        const filt = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startT);
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(1650, startT);
        filt.frequency.exponentialRampToValueAtTime(620, startT + 0.19);
        gain.gain.setValueAtTime(0.0001, startT);
        gain.gain.linearRampToValueAtTime(0.068, startT + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, startT + 0.21);
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(this.musicMasterGain);
        osc.start(startT);
        osc.stop(startT + 0.23);
      });
    }

    // Gentle breeze melody note every 2 bars
    if (beat === 0 && barIdx % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(prog.lead, now + 0.03);
      gain.gain.setValueAtTime(0.0001, now + 0.03);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain);
      gain.connect(this.musicMasterGain);
      osc.start(now + 0.03);
      osc.stop(now + 0.58);
    }

    // Soft chocalho shaker pulse
    if (this.crispNoiseBuffer && (beat === 1 || beat === 2 || beat === 3)) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.crispNoiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4800, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(beat === 2 ? 0.022 : 0.012, now + 0.004);
      nGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
      nSrc.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.musicMasterGain);
      nSrc.start(now, Math.random() * 0.5, 0.06);
    }
  }

  private getSfxTarget(): AudioNode | null {
    return this.sfxMasterGain ?? this.ctx?.destination ?? null;
  }

  public playUiClick(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.045);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(target);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    const crispBuf = this.ctx.createBuffer(1, sampleRate, sampleRate);
    const crispData = crispBuf.getChannelData(0);
    const plasticBuf = this.ctx.createBuffer(1, sampleRate * 4, sampleRate);
    const plasticData = plasticBuf.getChannelData(0);
    const plasticEnvBuf = this.ctx.createBuffer(1, sampleRate * 3, sampleRate);
    const plasticEnvData = plasticEnvBuf.getChannelData(0);

    let lastOut = 0;
    let pHp = 0;
    let pPrev = 0;
    let burstEnv = 0.25;
    let holdSamples = 0;
    let envWalk = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.5;
      if (i < sampleRate) {
        crispData[i] = white;
      }
    }

    // Stochastic Brazilian combat-kite cellophane/plastic sheet noise (irregular ripple packets + crisp snaps)
    for (let i = 0; i < plasticData.length; i++) {
      const white = Math.random() * 2 - 1;
      pHp = 0.76 * (pHp + white - pPrev);
      pPrev = white;
      if (holdSamples <= 0 && Math.random() < 0.0045) {
        burstEnv = 0.72 + Math.random() * 0.52;
        holdSamples = Math.floor(sampleRate * (0.008 + Math.random() * 0.022));
      } else if (holdSamples > 0) {
        holdSamples--;
      } else {
        burstEnv = Math.max(0.18, burstEnv * 0.9935);
      }
      const impulse = Math.random() < 0.0055 ? (Math.random() * 2 - 1) * 0.95 : 0;
      const sample = (pHp * 0.70 + white * 0.30) * burstEnv + impulse;
      plasticData[i] = Math.max(-1, Math.min(1, sample));
    }

    // Aperiodic signed modulation signal so flutter never exhibits a constant tonal pitch
    for (let i = 0; i < plasticEnvData.length; i++) {
      const rnd = Math.random() * 2 - 1;
      envWalk = envWalk * 0.92 + rnd * 0.35;
      plasticEnvData[i] = Math.max(-1, Math.min(1, envWalk));
    }

    // Asymmetric membrane waveshaper curve (natural taut cellophane snap response)
    const curveLen = 256;
    const curve = new Float32Array(curveLen);
    for (let i = 0; i < curveLen; i++) {
      const x = (i * 2) / (curveLen - 1) - 1;
      curve[i] = Math.tanh(x * 2.3 + 0.25 * x * x);
    }

    this.noiseBuffer = buf;
    this.crispNoiseBuffer = crispBuf;
    this.plasticFlutterBuffer = plasticBuf;
    this.plasticEnvModBuffer = plasticEnvBuf;
    this.plasticShaperCurve = curve;
  }

  private startAmbientBreeze(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const target = this.getSfxTarget();
    if (!target) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.value = this.ambienceActive && !this.muted ? 0.018 : 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(target);
    src.start();
    this.windGain = gain;
  }

  private triggerRatchetClick(
    atTime: number,
    intensity: number,
    centerHz: number,
    clickGain: number,
  ): void {
    if (!this.ctx) return;
    const target = this.getSfxTarget();
    if (!target) return;
    const jitter = 0.94 + Math.random() * 0.12;

    if (this.crispNoiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.crispNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((3350 + intensity * 1250) * jitter, atTime);
      bp.Q.value = 3.4;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, atTime);
      nGain.gain.linearRampToValueAtTime(clickGain * 0.92, atTime + 0.0005);
      nGain.gain.exponentialRampToValueAtTime(0.0004, atTime + 0.0048);

      nSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(target);
      nSrc.start(atTime, Math.random() * 0.8, 0.006);
    }

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const f0 = centerHz * jitter;
    osc.frequency.setValueAtTime(f0, atTime);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.74, atTime + 0.0045);

    g.gain.setValueAtTime(0.0001, atTime);
    g.gain.linearRampToValueAtTime(clickGain * 0.44, atTime + 0.0004);
    g.gain.exponentialRampToValueAtTime(0.0003, atTime + 0.0055);

    osc.connect(g);
    g.connect(target);
    osc.start(atTime);
    osc.stop(atTime + 0.0065);
  }

  public updateReelAudio(reelVelocity: number, isRetracting: boolean, dt: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const params = computeReelAudioParams(reelVelocity, isRetracting);

    if (this.muted || !params.active || dt <= 0) {
      this.reelClickAccum = 0;
      return;
    }

    const stepDt = Math.min(dt, 0.05);
    this.reelClickAccum += params.clickRateHz * stepDt;
    let spawned = 0;
    while (this.reelClickAccum >= 1 && spawned < 6) {
      this.reelClickAccum -= 1;
      const fracBehind = this.reelClickAccum / params.clickRateHz;
      const offsetSec = Math.max(0, Math.min(stepDt, stepDt - fracBehind));
      this.triggerRatchetClick(
        now + offsetSec,
        params.intensity,
        params.frictionFreqHz,
        params.clickGain,
      );
      spawned++;
    }
    if (this.reelClickAccum > 1.5) {
      this.reelClickAccum = 1.5;
    }
  }

  public playFootstep(surface: SurfaceType, sprinting: boolean): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq =
      surface === 'wood' ? 185 : surface === 'dirt' || surface === 'grass' ? 95 : 135;
    osc.frequency.setValueAtTime(baseFreq * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(surface === 'wood' ? 68 : 38, now + 0.065);

    const vol = sprinting ? 0.08 : 0.05;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (surface === 'wood' ? 0.058 : 0.075));

    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.08);

    if (this.noiseBuffer && (surface === 'dirt' || surface === 'grass' || surface === 'wood')) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = surface === 'wood' ? 'bandpass' : 'highpass';
      filter.frequency.value = surface === 'wood' ? 520 : surface === 'dirt' ? 900 : 1400;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(vol * (surface === 'wood' ? 0.35 : 0.45), now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      nSrc.connect(filter);
      filter.connect(nGain);
      nGain.connect(target);
      nSrc.start(now, Math.random(), 0.06);
    }
  }

  public playJump(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.11);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playLand(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.1);
    gain.gain.setValueAtTime(0.095, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playDesbique(): void {
    // Kite desbique sound removed per user request
  }

  public playKiteLaunch(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.18);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playKiteCollect(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.12);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playBambooWoodHit(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(295 + Math.random() * 45, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.065);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playBambooRustle(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650 + Math.random() * 400, now);
    bp.Q.value = 1.4;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.045, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    nSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(target);
    nSrc.start(now, Math.random() * 0.6, 0.13);
  }

  public playLineCut(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1450, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.11, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      nSrc.connect(filter);
      filter.connect(nGain);
      nGain.connect(target);
      nSrc.start(now, Math.random(), 0.15);
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playKnotTie(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;

    // Two crisp nylon cinch snaps
    [0, 0.085].forEach((offset, idx) => {
      if (!this.ctx) return;
      const t = now + offset;
      if (this.crispNoiseBuffer) {
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = this.crispNoiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === 0 ? 1900 : 2550, t);
        bp.Q.value = 2.4;
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.0001, t);
        nGain.gain.linearRampToValueAtTime(idx === 0 ? 0.055 : 0.075, t + 0.006);
        nGain.gain.exponentialRampToValueAtTime(0.0004, t + 0.07);
        nSrc.connect(bp);
        bp.connect(nGain);
        nGain.connect(target);
        nSrc.start(t, Math.random() * 0.5, 0.08);
      }
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 440 : 620, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 290 : 410, t + 0.055);
      g.gain.setValueAtTime(0.045, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(g);
      g.connect(target);
      osc.start(t);
      osc.stop(t + 0.065);
    });
  }

  public dispose(): void {
    this.stopMusicLoop();
    try {
      this.carWavSource?.stop();
      this.carOscMain?.stop();
      this.carOscSub?.stop();
      this.carOscHarmonic?.stop();
      this.carTransOsc?.stop();
      this.carRoadNoiseSrc?.stop();
      this.carBrakeNoiseSrc?.stop();
      this.bikeNoiseSrc?.stop();
      this.kitePullSrc?.stop();
      this.kitePullEnvModSrc?.stop();
      for (let i = 0; i < this.kiteVoices.length; i++) {
        this.kiteVoices[i].src?.stop();
      }
      for (const dv of this.kiteDesbiqueVoices.values()) {
        dv.src.stop();
      }
    } catch {
      // Ignore already-stopped source nodes during teardown
    }
    this.kiteDesbiqueVoices.clear();
    this.kiteLastDesbiqueSec.clear();
    for (let i = 0; i < this.kiteVoices.length; i++) {
      this.kiteVoices[i].src = null;
      this.kiteVoices[i].trackKey = null;
      this.kiteVoices[i].filter = null;
      this.kiteVoices[i].panner = null;
      this.kiteVoices[i].gain = null;
      this.kiteVoices[i].activeId = null;
      this.kiteVoices[i].idleSinceSec = 0;
    }
    this.kiteWavBuffers.pipa_desbique = null;
    this.kiteWavBuffers.pipa_puxao = null;
    this.kiteWavBuffers.raia = null;
    this.kiteRaiaRawBuffer = null;
    this.kiteAudioLoadStarted = false;
    this.carWavSource = null;
    this.carWavFilter = null;
    this.carWavGain = null;
    this.carEngineBuffer = null;
    this.engineAudioLoadStarted = false;
    this.carOscMain = null;
    this.carOscSub = null;
    this.carOscHarmonic = null;
    this.carHarmonicGain = null;
    this.carBodyFilter = null;
    this.carBodyGain = null;
    this.carFilter = null;
    this.carGain = null;
    this.carTransOsc = null;
    this.carTransFilter = null;
    this.carTransGain = null;
    this.carRoadNoiseSrc = null;
    this.carRoadFilter = null;
    this.carRoadGain = null;
    this.carBrakeNoiseSrc = null;
    this.carBrakeFilter = null;
    this.carBrakeGain = null;
    this.bikeNoiseSrc = null;
    this.bikeFilter = null;
    this.bikeGain = null;
    this.kitePullSrc = null;
    this.kitePullBodyFilter = null;
    this.kitePullFilter = null;
    this.kitePullEnvModSrc = null;
    this.kitePullEnvModLp = null;
    this.kitePullFlutterDepthGain = null;
    this.kitePullGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.sfxMasterGain = null;
      this.musicMasterGain = null;
      this.windGain = null;
      this.crispNoiseBuffer = null;
      this.plasticFlutterBuffer = null;
      this.plasticEnvModBuffer = null;
      this.reelClickAccum = 0;
      this.bikePedalAccum = 0;
      this.bikeFreewheelAccum = 0;
    }
  }
}
