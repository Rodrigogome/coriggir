import {
  computeEffectiveAudioGains,
  createDefaultGameSettings,
  LOBBY_MUSIC_URL,
} from './gameSettings';
import type { GamePhase, GameSettings } from './types';

export { LOBBY_MUSIC_URL };

// WAV file is mastered gently (~-23 dBFS RMS); allow full 0..1 slider range
const LOBBY_MUSIC_MAX_GAIN = 1.0;
const FADE_IN_MS = 260;
const FADE_OUT_MAP_MS = 650;
const FADE_OUT_TOGGLE_MS = 260;

export function computeLobbyMusicVolume(settings: GameSettings): number {
  const gains = computeEffectiveAudioGains(settings);
  return Math.max(0, Math.min(1, gains.music * LOBBY_MUSIC_MAX_GAIN));
}

export function shouldPlayLobbyMusic(
  phase: GamePhase,
  settings: GameSettings,
): boolean {
  const inLobby = phase === 'lobby' || phase === 'title';
  if (!inLobby) return false;
  if (settings.muted || !settings.musicEnabled) return false;
  return computeLobbyMusicVolume(settings) > 0.001;
}

// Soft warm Brazilian cavaquinho / choro loop progression for fallback when WAV is unavailable
const FALLBACK_PROGRESSION: ReadonlyArray<{ bass: number; chord: readonly number[]; lead: number }> = [
  { bass: 130.81, chord: [261.63, 329.63, 392.0, 493.88], lead: 523.25 },
  { bass: 146.83, chord: [293.66, 349.23, 440.0, 523.25], lead: 587.33 },
  { bass: 164.81, chord: [329.63, 392.0, 493.88, 587.33], lead: 659.25 },
  { bass: 196.0, chord: [293.66, 349.23, 440.0, 493.88], lead: 587.33 },
  { bass: 130.81, chord: [261.63, 329.63, 392.0, 440.0], lead: 659.25 },
  { bass: 110.0, chord: [220.0, 261.63, 329.63, 392.0], lead: 523.25 },
  { bass: 146.83, chord: [293.66, 349.23, 440.0, 523.25], lead: 440.0 },
  { bass: 196.0, chord: [246.94, 293.66, 349.23, 493.88], lead: 392.0 },
];

export class LobbyMusicController {
  private audio: HTMLAudioElement | null = null;
  private wavProbeStarted = false;
  private wavUnavailable = false;
  private fallbackCtx: AudioContext | null = null;
  private fallbackMasterGain: GainNode | null = null;
  private fallbackTimerId: number | null = null;
  private fallbackStep = 0;
  private fallbackPlaying = false;
  private currentGain = 0;

  private currentPhase: GamePhase = 'initial_loading';
  private currentSettings: GameSettings = createDefaultGameSettings();
  private targetPlaying = false;
  private targetVolume = computeLobbyMusicVolume(this.currentSettings);
  private awaitingGesture = false;
  private playPromiseInFlight = false;
  private fadeRafId: number | null = null;
  private fadeSafetyTimerId: number | null = null;
  private fadeMode: 'none' | 'in' | 'out' = 'none';
  private fadeStartMs = 0;
  private fadeDurationMs = FADE_IN_MS;
  private fadeFromVolume = 0;
  private fadeToVolume = 0;
  private resetOnStop = false;

  private primingInFlight = false;
  private elPrimed = false;

  private probeWavAsset(): void {
    if (this.wavProbeStarted || typeof window === 'undefined' || typeof fetch !== 'function') {
      return;
    }
    this.wavProbeStarted = true;
    void fetch(LOBBY_MUSIC_URL, { method: 'HEAD' })
      .then((res) => {
        if (!res.ok && res.status !== 405) {
          this.handleWavError();
        }
      })
      .catch(() => {
        this.handleWavError();
      });
  }

  private handleWavError(): void {
    if (this.wavUnavailable) return;
    this.wavUnavailable = true;
    this.playPromiseInFlight = false;
    if (this.audio) {
      try {
        this.audio.pause();
      } catch {
        // ignore
      }
    }
    if (this.targetPlaying) {
      this.startOrUpdateFallbackPlayback();
    }
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.wavUnavailable) {
      return null;
    }
    this.probeWavAsset();
    if (!this.audio) {
      const el = new Audio(LOBBY_MUSIC_URL);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.addEventListener('error', () => {
        this.handleWavError();
      });
      el.addEventListener('ended', () => {
        if (this.targetPlaying && !this.wavUnavailable) {
          try {
            el.currentTime = 0;
          } catch {
            // ignore seek errors
          }
          void el.play().catch(() => {
            this.awaitingGesture = true;
          });
        }
      });
      this.audio = el;
    }
    return this.audio;
  }

  private ensureFallbackAudio(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.fallbackCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.fallbackCtx = new AudioCtx();
      this.fallbackMasterGain = this.fallbackCtx.createGain();
      this.fallbackMasterGain.gain.value = 0;
      this.fallbackMasterGain.connect(this.fallbackCtx.destination);
    }
    return Boolean(this.fallbackCtx && this.fallbackMasterGain);
  }

  private setOutputVolume(v: number): void {
    const clamped = Math.max(0, Math.min(1, v));
    this.currentGain = clamped;
    if (this.audio && !this.wavUnavailable) {
      this.audio.volume = clamped;
    }
    if (this.fallbackCtx && this.fallbackMasterGain) {
      this.fallbackMasterGain.gain.setTargetAtTime(
        clamped * 0.42,
        this.fallbackCtx.currentTime,
        0.03,
      );
    }
  }

  private scheduleFallbackStep(step: number): void {
    if (!this.fallbackCtx || !this.fallbackMasterGain) return;
    if (this.fallbackCtx.state !== 'running') return;
    const now = this.fallbackCtx.currentTime;
    const barIdx = Math.floor(step / 4) % FALLBACK_PROGRESSION.length;
    const beat = step % 4;
    const prog = FALLBACK_PROGRESSION[barIdx];

    if (beat === 0 || beat === 2) {
      const osc = this.fallbackCtx.createOscillator();
      const filt = this.fallbackCtx.createBiquadFilter();
      const gain = this.fallbackCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(beat === 0 ? prog.bass : prog.bass * 1.5, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.fallbackMasterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }

    if (beat === 1 || beat === 3) {
      const notes = beat === 1 ? prog.chord.slice(0, 3) : prog.chord.slice(1, 4);
      notes.forEach((freq, idx) => {
        if (!this.fallbackCtx || !this.fallbackMasterGain) return;
        const startT = now + idx * 0.014;
        const osc = this.fallbackCtx.createOscillator();
        const filt = this.fallbackCtx.createBiquadFilter();
        const gain = this.fallbackCtx.createGain();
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
        gain.connect(this.fallbackMasterGain);
        osc.start(startT);
        osc.stop(startT + 0.23);
      });
    }

    if (beat === 0 && barIdx % 2 === 0) {
      const osc = this.fallbackCtx.createOscillator();
      const gain = this.fallbackCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(prog.lead, now + 0.03);
      gain.gain.setValueAtTime(0.0001, now + 0.03);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain);
      gain.connect(this.fallbackMasterGain);
      osc.start(now + 0.03);
      osc.stop(now + 0.58);
    }
  }

  private startFallbackLoop(): void {
    if (typeof window === 'undefined' || this.fallbackTimerId !== null) return;
    this.fallbackPlaying = true;
    this.fallbackTimerId = window.setInterval(() => {
      if (!this.fallbackPlaying || !this.targetPlaying || !this.fallbackCtx) return;
      if (this.fallbackCtx.state !== 'running') return;
      this.scheduleFallbackStep(this.fallbackStep);
      this.fallbackStep = (this.fallbackStep + 1) % 32;
    }, 240);
  }

  private stopFallbackLoop(resetStep: boolean): void {
    this.fallbackPlaying = false;
    if (this.fallbackTimerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fallbackTimerId);
      this.fallbackTimerId = null;
    }
    if (resetStep) {
      this.fallbackStep = 0;
    }
  }

  private startOrUpdateFallbackPlayback(): void {
    if (!this.ensureFallbackAudio() || !this.fallbackCtx) return;

    if (this.fallbackCtx.state === 'suspended') {
      this.awaitingGesture = true;
      void this.fallbackCtx
        .resume()
        .then(() => {
          if (!this.fallbackCtx || this.fallbackCtx.state !== 'running') return;
          if (this.targetPlaying && this.wavUnavailable) {
            this.awaitingGesture = false;
            this.startFallbackLoop();
            this.beginFade('in', Math.max(0.01, this.currentGain), this.targetVolume, FADE_IN_MS, false);
          }
        })
        .catch(() => {
          this.awaitingGesture = true;
        });
      return;
    }

    this.awaitingGesture = false;
    if (this.fallbackPlaying) {
      if (this.fadeMode === 'out' || Math.abs(this.currentGain - this.targetVolume) > 0.005) {
        this.beginFade('in', this.currentGain, this.targetVolume, FADE_IN_MS, false);
      }
      return;
    }
    this.startFallbackLoop();
    this.beginFade('in', 0.02, this.targetVolume, FADE_IN_MS, false);
  }

  public preload(): void {
    if (!this.wavUnavailable) {
      this.ensureAudioElement();
    }
  }

  public isAwaitingGesture(): boolean {
    return this.awaitingGesture;
  }

  public isFallbackActive(): boolean {
    return this.wavUnavailable;
  }

  public sync(phase: GamePhase, settings: GameSettings): void {
    const prevPhase = this.currentPhase;
    this.currentPhase = phase;
    this.currentSettings = settings;
    this.targetVolume = computeLobbyMusicVolume(settings);

    const nextShouldPlay = shouldPlayLobbyMusic(phase, settings);

    if (nextShouldPlay) {
      this.targetPlaying = true;
      this.resetOnStop = false;
      this.startOrUpdatePlayback();
    } else {
      const leavingLobbyForMatch =
        (prevPhase === 'lobby' || prevPhase === 'title') &&
        phase !== 'lobby' &&
        phase !== 'title';
      const shouldResetPosition = phase !== 'lobby' && phase !== 'title';
      this.targetPlaying = false;
      this.awaitingGesture = false;
      this.fadeOutAndStop(
        leavingLobbyForMatch ? FADE_OUT_MAP_MS : FADE_OUT_TOGGLE_MS,
        shouldResetPosition,
      );
    }
  }

  public unlockFromGesture(): void {
    if (this.wavUnavailable) {
      if (this.targetPlaying) {
        this.startOrUpdateFallbackPlayback();
      }
      return;
    }
    const el = this.ensureAudioElement();
    if (!el) return;
    if (el.error) {
      this.handleWavError();
      return;
    }

    if (!this.targetPlaying) {
      // Prime HTMLAudioElement on early gesture (e.g. initial_loading) so lobby entry starts immediately
      if (!this.elPrimed && !this.primingInFlight && !this.playPromiseInFlight && el.paused) {
        this.primingInFlight = true;
        el.muted = true;
        let primeResult: Promise<void> | undefined;
        try {
          primeResult = el.play();
        } catch {
          this.primingInFlight = false;
          el.muted = false;
          return;
        }
        if (primeResult && typeof primeResult.then === 'function') {
          primeResult.then(
            () => {
              this.primingInFlight = false;
              this.elPrimed = true;
              el.muted = false;
              if (this.targetPlaying && !this.wavUnavailable) {
                this.awaitingGesture = false;
                this.beginFade('in', Math.max(0.02, el.volume), this.targetVolume, FADE_IN_MS, false);
              } else {
                el.pause();
                try {
                  el.currentTime = 0;
                } catch {
                  // ignore seek errors
                }
              }
            },
            () => {
              this.primingInFlight = false;
              el.muted = false;
            },
          );
        } else {
          this.primingInFlight = false;
          this.elPrimed = true;
          el.muted = false;
          el.pause();
        }
      }
      return;
    }

    if (el.paused && !this.playPromiseInFlight && !this.primingInFlight) {
      this.awaitingGesture = false;
      this.tryStartAudioElement(el);
    } else if (!el.paused && this.fadeMode !== 'out' && Math.abs(el.volume - this.targetVolume) > 0.01) {
      this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
    }
  }

  private startOrUpdatePlayback(): void {
    if (this.wavUnavailable) {
      this.startOrUpdateFallbackPlayback();
      return;
    }
    const el = this.ensureAudioElement();
    if (!el) {
      if (this.wavUnavailable) {
        this.startOrUpdateFallbackPlayback();
      }
      return;
    }

    if (!el.paused) {
      // Already playing: never restart; smoothly adjust volume or reverse any active fade-out
      if (this.fadeMode === 'out' || Math.abs(el.volume - this.targetVolume) > 0.005) {
        this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
      }
      return;
    }

    if (this.playPromiseInFlight || this.primingInFlight) {
      return;
    }

    const hasActivation =
      typeof navigator !== 'undefined' &&
      Boolean((navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation?.hasBeenActive);
    if (this.awaitingGesture && !hasActivation) {
      return;
    }

    if (el.error) {
      this.handleWavError();
      return;
    }
    this.tryStartAudioElement(el);
  }

  private tryStartAudioElement(el: HTMLAudioElement): void {
    if (this.playPromiseInFlight || this.primingInFlight || !this.targetPlaying || this.wavUnavailable) return;
    this.cancelFade();
    el.muted = false;
    el.loop = true;
    const initialVol = Math.min(0.08, this.targetVolume);
    this.setOutputVolume(initialVol);
    this.playPromiseInFlight = true;

    let playResult: Promise<void> | undefined;
    try {
      playResult = el.play();
    } catch {
      this.playPromiseInFlight = false;
      this.awaitingGesture = true;
      return;
    }

    if (!playResult || typeof playResult.then !== 'function') {
      this.playPromiseInFlight = false;
      if (this.targetPlaying) {
        this.beginFade('in', initialVol, this.targetVolume, FADE_IN_MS, false);
      } else {
        el.pause();
      }
      return;
    }

    playResult.then(
      () => {
        this.playPromiseInFlight = false;
        if (!this.targetPlaying) {
          el.pause();
          if (this.resetOnStop) {
            try {
              el.currentTime = 0;
            } catch {
              // Ignore seek errors before metadata loads
            }
          }
          return;
        }
        this.awaitingGesture = false;
        if (el.paused) {
          this.tryStartAudioElement(el);
          return;
        }
        this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
      },
      () => {
        this.playPromiseInFlight = false;
        this.setOutputVolume(0);
        if (el.error) {
          this.handleWavError();
          return;
        }
        if (this.targetPlaying) {
          this.awaitingGesture = true;
        }
      },
    );
  }

  private fadeOutAndStop(durationMs: number, resetPosition: boolean): void {
    const el = this.audio;
    this.resetOnStop = this.resetOnStop || resetPosition;

    const activeVolume = this.wavUnavailable ? this.currentGain : (el?.volume ?? 0);
    const isStopped = this.wavUnavailable ? !this.fallbackPlaying : (!el || el.paused);

    if (isStopped) {
      this.cancelFade();
      this.setOutputVolume(0);
      if (el && this.resetOnStop) {
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
      if (this.resetOnStop) {
        this.stopFallbackLoop(true);
      }
      return;
    }

    if (this.fadeMode === 'out') {
      return;
    }

    if (activeVolume <= 0.002) {
      this.finishStop(el);
      return;
    }

    this.beginFade('out', activeVolume, 0, durationMs, this.resetOnStop);
  }

  private beginFade(
    mode: 'in' | 'out',
    fromVol: number,
    toVol: number,
    durationMs: number,
    resetPosition: boolean,
  ): void {
    if (typeof window === 'undefined') return;
    if (!this.wavUnavailable && !this.audio) return;
    this.cancelFade();

    const clampedFrom = Math.max(0, Math.min(1, fromVol));
    const clampedTo = Math.max(0, Math.min(1, toVol));
    const dur = Math.max(16, durationMs);
    this.fadeMode = mode;
    this.fadeFromVolume = clampedFrom;
    this.fadeToVolume = clampedTo;
    this.fadeDurationMs = dur;
    this.fadeStartMs = performance.now();
    this.resetOnStop = resetPosition;

    const finalize = () => {
      if (this.fadeMode !== mode) return;
      this.fadeRafId = null;
      this.fadeSafetyTimerId = null;
      this.fadeMode = 'none';
      if (mode === 'in' && this.targetPlaying) {
        this.setOutputVolume(this.targetVolume);
      } else if (mode === 'out' && !this.targetPlaying) {
        this.finishStop(this.audio);
      }
    };

    this.fadeSafetyTimerId = window.setTimeout(finalize, dur + 60);

    const tick = (now: number) => {
      if (this.fadeMode !== mode) {
        this.fadeRafId = null;
        return;
      }
      const elapsed = Math.max(0, now - this.fadeStartMs);
      const t = Math.min(1, elapsed / this.fadeDurationMs);
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
      const targetEnd = mode === 'in' ? this.targetVolume : this.fadeToVolume;
      const nextVol = this.fadeFromVolume + (targetEnd - this.fadeFromVolume) * eased;
      this.setOutputVolume(nextVol);

      if (t >= 1) {
        if (this.fadeSafetyTimerId !== null) {
          window.clearTimeout(this.fadeSafetyTimerId);
          this.fadeSafetyTimerId = null;
        }
        finalize();
        return;
      }

      this.fadeRafId = window.requestAnimationFrame(tick);
    };

    this.fadeRafId = window.requestAnimationFrame(tick);
  }

  private finishStop(el: HTMLAudioElement | null): void {
    this.cancelFade();
    this.setOutputVolume(0);
    if (el) {
      el.pause();
      if (this.resetOnStop) {
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
    }
    this.stopFallbackLoop(this.resetOnStop);
    this.resetOnStop = false;
  }

  private cancelFade(): void {
    if (this.fadeRafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
    if (this.fadeSafetyTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.fadeSafetyTimerId);
      this.fadeSafetyTimerId = null;
    }
    this.fadeMode = 'none';
  }

  public dispose(): void {
    this.targetPlaying = false;
    this.awaitingGesture = false;
    this.playPromiseInFlight = false;
    this.primingInFlight = false;
    this.elPrimed = false;
    this.cancelFade();
    this.stopFallbackLoop(true);
    if (this.fallbackCtx) {
      void this.fallbackCtx.close().catch(() => {
        // ignore
      });
      this.fallbackCtx = null;
      this.fallbackMasterGain = null;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
      this.audio = null;
    }
  }
}

export const lobbyMusic = new LobbyMusicController();
