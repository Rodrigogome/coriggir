import {
  computeEffectiveAudioGains,
  createDefaultGameSettings,
  LOBBY_MUSIC_URL,
} from './gameSettings';
import type { GamePhase, GameSettings } from './types';

export { LOBBY_MUSIC_URL };

// Official lobby WAV (~-16.7 dBFS RMS, -2.9 dBFS peak); default 60% slider yields pleasant ~-21 dBFS RMS
const LOBBY_MUSIC_MAX_GAIN = 1.0;
const FADE_IN_MS = 260;
const FADE_OUT_MAP_MS = 650;
const FADE_OUT_TOGGLE_MS = 260;
const MAX_AUTO_RELOAD_ATTEMPTS = 2;

export function resolveLobbyMusicSrc(rawUrl: string = LOBBY_MUSIC_URL): string {
  const metaEnv = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env;
  const base = metaEnv?.BASE_URL;
  if (!base || base === '/' || !rawUrl.startsWith('/')) {
    return rawUrl;
  }
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${rawUrl.slice(1)}`;
}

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

export class LobbyMusicController {
  private audio: HTMLAudioElement | null = null;
  private disposed = false;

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
  private reloadAttempts = 0;
  private retryTimerId: number | null = null;

  private clearRetryTimer(): void {
    if (this.retryTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.retryTimerId);
      this.retryTimerId = null;
    }
  }

  private handleAudioElementError(el: HTMLAudioElement): void {
    if (this.disposed || this.audio !== el) return;
    this.playPromiseInFlight = false;
    this.primingInFlight = false;
    const code = el.error?.code;
    console.warn(
      `[LobbyMusic] Erro ao carregar ${this.getTrackUrl()}${code ? ` (código ${code})` : ''}.`,
    );

    if (!this.targetPlaying || this.reloadAttempts >= MAX_AUTO_RELOAD_ATTEMPTS) {
      this.awaitingGesture = true;
      return;
    }

    this.reloadAttempts += 1;
    const delayMs = 350 * this.reloadAttempts;
    this.clearRetryTimer();
    if (typeof window !== 'undefined') {
      this.retryTimerId = window.setTimeout(() => {
        this.retryTimerId = null;
        if (this.disposed || !this.targetPlaying) return;
        this.teardownAudioElement();
        const fresh = this.ensureAudioElement();
        if (fresh) {
          this.awaitingGesture = false;
          this.tryStartAudioElement(fresh);
        }
      }, delayMs);
    }
  }

  private teardownAudioElement(): void {
    const el = this.audio;
    if (!el) return;
    this.audio = null;
    this.playPromiseInFlight = false;
    this.primingInFlight = false;
    this.elPrimed = false;
    try {
      el.pause();
      el.removeAttribute('src');
      el.load();
    } catch {
      // ignore teardown errors
    }
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (this.disposed || typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (!this.audio) {
      const src = resolveLobbyMusicSrc(LOBBY_MUSIC_URL);
      const el = new Audio(src);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.addEventListener('canplaythrough', () => {
        if (this.audio === el) {
          this.reloadAttempts = 0;
        }
      });
      el.addEventListener('error', () => {
        this.handleAudioElementError(el);
      });
      el.addEventListener('ended', () => {
        if (this.audio === el && this.targetPlaying && !this.disposed) {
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

  private setOutputVolume(v: number): void {
    const clamped = Math.max(0, Math.min(1, v));
    if (this.audio) {
      this.audio.volume = clamped;
    }
  }

  public preload(): void {
    this.disposed = false;
    this.ensureAudioElement();
  }

  public getTrackUrl(): string {
    return this.audio?.src || resolveLobbyMusicSrc(LOBBY_MUSIC_URL);
  }

  public isPlaying(): boolean {
    return Boolean(this.audio && !this.audio.paused);
  }

  public isAwaitingGesture(): boolean {
    return this.awaitingGesture;
  }

  public isFallbackActive(): boolean {
    // Legacy synthesized fallback music has been completely removed
    return false;
  }

  public sync(phase: GamePhase, settings: GameSettings): void {
    this.disposed = false;
    const prevPhase = this.currentPhase;
    this.currentPhase = phase;
    this.currentSettings = settings;
    this.targetVolume = computeLobbyMusicVolume(settings);

    const nextShouldPlay = shouldPlayLobbyMusic(phase, settings);

    if (nextShouldPlay) {
      const enteredLobbyFromOutside =
        prevPhase !== 'lobby' && prevPhase !== 'title';
      if (enteredLobbyFromOutside) {
        // Returning from map/loading/exited: allow fresh play attempt and reset error counter
        this.awaitingGesture = false;
        this.reloadAttempts = 0;
      }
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
      this.clearRetryTimer();
      this.fadeOutAndStop(
        leavingLobbyForMatch ? FADE_OUT_MAP_MS : FADE_OUT_TOGGLE_MS,
        shouldResetPosition,
      );
    }
  }

  public unlockFromGesture(): void {
    if (this.disposed) return;
    let el = this.ensureAudioElement();
    if (!el) return;
    if (el.error) {
      this.teardownAudioElement();
      el = this.ensureAudioElement();
      if (!el) return;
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
              if (this.audio !== el) {
                el.muted = false;
                try {
                  el.pause();
                } catch {
                  // ignore pause errors on detached element
                }
                return;
              }
              this.primingInFlight = false;
              this.elPrimed = true;
              el.muted = false;
              if (this.targetPlaying && !this.disposed) {
                this.awaitingGesture = false;
                try {
                  if (el.currentTime > 0.25) {
                    el.currentTime = 0;
                  }
                } catch {
                  // ignore seek errors
                }
                if (el.paused) {
                  this.tryStartAudioElement(el);
                  return;
                }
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
              el.muted = false;
              if (this.audio !== el) {
                return;
              }
              this.primingInFlight = false;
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

    this.reloadAttempts = 0;
    if (el.paused && !this.playPromiseInFlight && !this.primingInFlight) {
      this.awaitingGesture = false;
      this.tryStartAudioElement(el);
    } else if (
      !el.paused &&
      this.fadeMode !== 'out' &&
      (this.fadeMode !== 'in' || Math.abs(this.fadeToVolume - this.targetVolume) > 0.005) &&
      Math.abs(el.volume - this.targetVolume) > 0.01
    ) {
      this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
    }
  }

  private startOrUpdatePlayback(): void {
    let el = this.ensureAudioElement();
    if (!el) return;

    if (el.error) {
      this.teardownAudioElement();
      el = this.ensureAudioElement();
      if (!el) return;
    }

    if (!el.paused) {
      // Already playing: never restart; smoothly adjust volume or reverse any active fade-out
      el.muted = false;
      const needsFadeUpdate =
        this.fadeMode === 'out' ||
        (this.fadeMode === 'in'
          ? Math.abs(this.fadeToVolume - this.targetVolume) > 0.005
          : Math.abs(el.volume - this.targetVolume) > 0.005);
      if (needsFadeUpdate) {
        this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
      }
      return;
    }

    if (this.playPromiseInFlight || this.primingInFlight) {
      return;
    }

    const userActivation =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation
        : undefined;
    if (this.awaitingGesture && userActivation && !userActivation.hasBeenActive) {
      return;
    }

    this.tryStartAudioElement(el);
  }

  private tryStartAudioElement(el: HTMLAudioElement): void {
    if (this.disposed || this.playPromiseInFlight || this.primingInFlight || !this.targetPlaying) {
      return;
    }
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
      if (this.targetPlaying && !this.disposed && this.audio === el) {
        this.awaitingGesture = false;
        this.beginFade('in', initialVol, this.targetVolume, FADE_IN_MS, false);
      } else {
        el.pause();
      }
      return;
    }

    playResult.then(
      () => {
        if (this.audio !== el) {
          try {
            el.pause();
          } catch {
            // ignore pause errors on detached element
          }
          return;
        }
        this.playPromiseInFlight = false;
        if (!this.targetPlaying || this.disposed) {
          this.cancelFade();
          this.setOutputVolume(0);
          el.pause();
          if (this.resetOnStop) {
            try {
              el.currentTime = 0;
            } catch {
              // Ignore seek errors before metadata loads
            }
          }
          this.resetOnStop = false;
          return;
        }
        this.awaitingGesture = false;
        this.reloadAttempts = 0;
        if (el.paused) {
          this.awaitingGesture = true;
          return;
        }
        this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
      },
      () => {
        if (this.audio !== el) {
          return;
        }
        this.playPromiseInFlight = false;
        this.setOutputVolume(0);
        if (el.error) {
          this.handleAudioElementError(el);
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

    const activeVolume = el?.volume ?? 0;
    const isStopped = !el || el.paused;

    if (isStopped) {
      this.cancelFade();
      this.setOutputVolume(0);
      if (el && this.resetOnStop && !this.playPromiseInFlight && !this.primingInFlight) {
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
      if (!this.playPromiseInFlight && !this.primingInFlight) {
        this.resetOnStop = false;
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
    if (typeof window === 'undefined' || !this.audio) return;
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
    this.disposed = true;
    this.targetPlaying = false;
    this.awaitingGesture = false;
    this.reloadAttempts = 0;
    this.clearRetryTimer();
    this.cancelFade();
    this.teardownAudioElement();
  }
}

export const lobbyMusic = new LobbyMusicController();
