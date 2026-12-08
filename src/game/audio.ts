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

export interface CarAudioInput {
  playerInCar: boolean;
  playerCarSpeedMps: number;
  playerCarThrottle: number;
  nearestTrafficDistM: number;
  nearestTrafficSpeedMps: number;
}

export interface CarAudioParams {
  active: boolean;
  gain: number;
  rpmFreqHz: number;
  filterFreqHz: number;
  isIdling: boolean;
}

export function computeCarAudioParams(input: CarAudioInput): CarAudioParams {
  if (input.playerInCar) {
    const absSpeed = Math.abs(input.playerCarSpeedMps);
    const speedNorm = Math.max(0, Math.min(1, absSpeed / 24.5));
    const throttleMag = Math.max(0, Math.min(1, Math.abs(input.playerCarThrottle)));
    const isIdling = absSpeed < 0.35 && throttleMag < 0.08;
    const revBoost = throttleMag * 0.24;
    const rpmNorm = Math.min(1.15, speedNorm * 0.92 + revBoost);
    return {
      active: true,
      gain: isIdling ? 0.026 : 0.036 + speedNorm * 0.044 + throttleMag * 0.02,
      rpmFreqHz: 40 + rpmNorm * 88,
      filterFreqHz: 190 + rpmNorm * 680 + throttleMag * 160,
      isIdling,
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
      filterFreqHz: 200,
      isIdling: false,
    };
  }

  const prox = Math.max(0, Math.min(1, 1 - input.nearestTrafficDistM / maxHearingDist));
  const atten = prox * prox;
  const tNorm = Math.max(0, Math.min(1, input.nearestTrafficSpeedMps / 16.0));
  return {
    active: atten > 0.015,
    gain: atten * (0.02 + tNorm * 0.036),
    rpmFreqHz: 44 + tNorm * 58,
    filterFreqHz: 180 + tNorm * 380 * prox,
    isIdling: false,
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
}

export interface KitePullAudioParams {
  active: boolean;
  gain: number;
  centerFreqHz: number;
}

export function computeKitePullAudioParams(input: KitePullAudioInput): KitePullAudioParams {
  if (!input.active || !input.pulling || input.kiteSpeedMps <= 1.2) {
    return {
      active: false,
      gain: 0,
      centerFreqHz: 750,
    };
  }
  const tensionNorm = Math.max(0, Math.min(1, input.tension));
  const speedNorm = Math.max(0, Math.min(1, (input.kiteSpeedMps - 1.2) / 14.0));
  const intensity = Math.min(1, tensionNorm * 0.65 + speedNorm * 0.45);
  return {
    active: intensity > 0.05,
    gain: 0.008 + intensity * 0.032,
    centerFreqHz: 820 + intensity * 1180,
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

  // Continuous car engine synth nodes
  private carOscMain: OscillatorNode | null = null;
  private carOscSub: OscillatorNode | null = null;
  private carFilter: BiquadFilterNode | null = null;
  private carGain: GainNode | null = null;

  // Continuous bicycle tire/road synth nodes
  private bikeNoiseSrc: AudioBufferSourceNode | null = null;
  private bikeFilter: BiquadFilterNode | null = null;
  private bikeGain: GainNode | null = null;

  // Continuous taut kite-pull air shear synth nodes
  private kitePullSrc: AudioBufferSourceNode | null = null;
  private kitePullFilter: BiquadFilterNode | null = null;
  private kitePullGain: GainNode | null = null;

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

  public setMusicPlaying(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (enabled && !this.ctx && typeof window !== 'undefined') {
      // Attempt non-blocking context creation if user already interacted or browser allows autoplay
      this.tryInitContext(true);
    }
    this.syncGainNodes();
    if (enabled) {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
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
    if (this.carGain) {
      this.carGain.gain.setTargetAtTime(0, now, 0.04);
    }
    if (this.bikeGain) {
      this.bikeGain.gain.setTargetAtTime(0, now, 0.04);
    }
    if (this.kitePullGain) {
      this.kitePullGain.gain.setTargetAtTime(0, now, 0.04);
    }
  }

  private ensureCarAudioNodes(): boolean {
    if (!this.ctx || !this.sfxMasterGain) return false;
    if (this.carOscMain && this.carOscSub && this.carFilter && this.carGain) return true;
    const now = this.ctx.currentTime;

    const oscMain = this.ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.setValueAtTime(42, now);

    const oscSub = this.ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.setValueAtTime(21, now);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.65, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, now);
    filter.Q.setValueAtTime(1.1, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    oscMain.connect(filter);
    oscSub.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMasterGain);

    oscMain.start(now);
    oscSub.start(now);
    this.carOscMain = oscMain;
    this.carOscSub = oscSub;
    this.carFilter = filter;
    this.carGain = gain;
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

  private ensureKitePullAudioNodes(): boolean {
    if (!this.ctx || !this.sfxMasterGain || !this.crispNoiseBuffer) return false;
    if (this.kitePullSrc && this.kitePullFilter && this.kitePullGain) return true;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.crispNoiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.Q.setValueAtTime(1.8, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxMasterGain);
    src.start(now);

    this.kitePullSrc = src;
    this.kitePullFilter = filter;
    this.kitePullGain = gain;
    return true;
  }

  public updateCarAudio(input: CarAudioInput): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const params = computeCarAudioParams(input);
    if (this.muted || !this.ambienceActive || !params.active) {
      if (this.carGain) {
        this.carGain.gain.setTargetAtTime(0, now, 0.06);
      }
      return;
    }
    if (!this.ensureCarAudioNodes() || !this.carOscMain || !this.carOscSub || !this.carFilter || !this.carGain) {
      return;
    }
    this.carOscMain.frequency.setTargetAtTime(params.rpmFreqHz, now, 0.07);
    this.carOscSub.frequency.setTargetAtTime(params.rpmFreqHz * 0.5, now, 0.07);
    this.carFilter.frequency.setTargetAtTime(params.filterFreqHz, now, 0.07);
    this.carGain.gain.setTargetAtTime(params.gain, now, 0.07);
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

  public playKitePuxao(tension = 0.6): void {
    if (this.muted || !this.ambienceActive || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    const tNorm = Math.max(0.2, Math.min(1, tension));

    // Sharp taut-line air whip (puxão de pipa de combate)
    if (this.crispNoiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.crispNoiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980 + tNorm * 450, now);
      bp.frequency.exponentialRampToValueAtTime(2250 + tNorm * 650, now + 0.095);
      bp.Q.value = 1.9;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.058 + tNorm * 0.036, now + 0.012);
      nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
      nSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(target);
      nSrc.start(now, Math.random() * 0.4, 0.15);
    }

    // Tight string tension twang
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(250 + tNorm * 80, now);
    osc.frequency.exponentialRampToValueAtTime(490 + tNorm * 140, now + 0.075);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.036 + tNorm * 0.018, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);
    osc.connect(g);
    g.connect(target);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public updateKitePullAudio(input: KitePullAudioInput): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const params = computeKitePullAudioParams(input);
    if (this.muted || !this.ambienceActive || !params.active) {
      if (this.kitePullGain) {
        this.kitePullGain.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }
    if (!this.ensureKitePullAudioNodes() || !this.kitePullFilter || !this.kitePullGain) {
      return;
    }
    this.kitePullFilter.frequency.setTargetAtTime(params.centerFreqHz, now, 0.06);
    this.kitePullGain.gain.setTargetAtTime(params.gain, now, 0.06);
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
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.5;
      if (i < sampleRate) {
        crispData[i] = white;
      }
    }
    this.noiseBuffer = buf;
    this.crispNoiseBuffer = crispBuf;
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
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const target = this.getSfxTarget();
    if (!target) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.11);
      filter.Q.value = 1.6;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      nSrc.connect(filter);
      filter.connect(nGain);
      nGain.connect(target);
      nSrc.start(now, Math.random(), 0.15);
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.085);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.1);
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
      this.carOscMain?.stop();
      this.carOscSub?.stop();
      this.bikeNoiseSrc?.stop();
      this.kitePullSrc?.stop();
    } catch {
      // Ignore already-stopped source nodes during teardown
    }
    this.carOscMain = null;
    this.carOscSub = null;
    this.carFilter = null;
    this.carGain = null;
    this.bikeNoiseSrc = null;
    this.bikeFilter = null;
    this.bikeGain = null;
    this.kitePullSrc = null;
    this.kitePullFilter = null;
    this.kitePullGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.sfxMasterGain = null;
      this.musicMasterGain = null;
      this.windGain = null;
      this.crispNoiseBuffer = null;
      this.reelClickAccum = 0;
      this.bikePedalAccum = 0;
      this.bikeFreewheelAccum = 0;
    }
  }
}
