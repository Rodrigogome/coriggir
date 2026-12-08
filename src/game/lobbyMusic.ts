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

class LobbyMusicController {
  private audio: HTMLAudioElement | null = null;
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

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (!this.audio) {
      const el = new Audio(LOBBY_MUSIC_URL);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      this.audio = el;
    }
    return this.audio;
  }

  public preload(): void {
    this.ensureAudioElement();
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
    if (!this.targetPlaying) return;
    const el = this.ensureAudioElement();
    if (!el) return;
    if (el.paused && !this.playPromiseInFlight) {
      this.awaitingGesture = false;
      if (el.error) {
        el.src = LOBBY_MUSIC_URL;
        el.load();
      }
      this.tryStartAudioElement(el);
    } else if (!el.paused && this.fadeMode !== 'out' && el.volume < this.targetVolume * 0.5) {
      this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
    }
  }

  private startOrUpdatePlayback(): void {
    const el = this.ensureAudioElement();
    if (!el) return;

    if (!el.paused) {
      // Already playing: never restart; smoothly adjust volume or reverse any active fade-out
      if (this.fadeMode === 'out' || Math.abs(el.volume - this.targetVolume) > 0.005) {
        this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
      }
      return;
    }

    if (this.playPromiseInFlight) {
      return;
    }

    // If user activation already happened earlier, do not stay blocked on awaitingGesture
    const hasActivation =
      typeof navigator !== 'undefined' &&
      Boolean((navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation?.hasBeenActive);
    if (this.awaitingGesture && !hasActivation) {
      return;
    }

    if (el.error) {
      el.src = LOBBY_MUSIC_URL;
      el.load();
    }
    this.tryStartAudioElement(el);
  }

  private tryStartAudioElement(el: HTMLAudioElement): void {
    if (this.playPromiseInFlight || !this.targetPlaying) return;
    this.cancelFade();
    el.loop = true;
    const initialVol = Math.min(0.08, this.targetVolume);
    el.volume = initialVol;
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
        this.beginFade('in', el.volume, this.targetVolume, FADE_IN_MS, false);
      },
      () => {
        this.playPromiseInFlight = false;
        el.volume = 0;
        if (this.targetPlaying) {
          this.awaitingGesture = true;
        }
      },
    );
  }

  private fadeOutAndStop(durationMs: number, resetPosition: boolean): void {
    const el = this.audio;
    if (!el) return;
    this.resetOnStop = this.resetOnStop || resetPosition;

    if (el.paused) {
      this.cancelFade();
      el.volume = 0;
      if (this.resetOnStop) {
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
      return;
    }

    if (this.fadeMode === 'out') {
      return;
    }

    if (el.volume <= 0.002) {
      this.finishStop(el);
      return;
    }

    this.beginFade('out', el.volume, 0, durationMs, this.resetOnStop);
  }

  private beginFade(
    mode: 'in' | 'out',
    fromVol: number,
    toVol: number,
    durationMs: number,
    resetPosition: boolean,
  ): void {
    const el = this.audio;
    if (!el || typeof window === 'undefined') return;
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
      if (this.fadeMode !== mode || !this.audio) return;
      this.fadeRafId = null;
      this.fadeSafetyTimerId = null;
      this.fadeMode = 'none';
      if (mode === 'in' && this.targetPlaying) {
        this.audio.volume = Math.max(0, Math.min(1, this.targetVolume));
      } else if (mode === 'out' && !this.targetPlaying) {
        this.finishStop(this.audio);
      }
    };

    // Safety timer guarantees target volume / pause completes even if rAF is throttled
    this.fadeSafetyTimerId = window.setTimeout(finalize, dur + 60);

    const tick = (now: number) => {
      if (this.fadeMode !== mode || !this.audio) {
        this.fadeRafId = null;
        return;
      }
      const elapsed = Math.max(0, now - this.fadeStartMs);
      const t = Math.min(1, elapsed / this.fadeDurationMs);
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
      const targetEnd = mode === 'in' ? this.targetVolume : this.fadeToVolume;
      const nextVol = this.fadeFromVolume + (targetEnd - this.fadeFromVolume) * eased;
      this.audio.volume = Math.max(0, Math.min(1, nextVol));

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

  private finishStop(el: HTMLAudioElement): void {
    this.cancelFade();
    el.volume = 0;
    el.pause();
    if (this.resetOnStop) {
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek errors before metadata loads
      }
      this.resetOnStop = false;
    }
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
    this.cancelFade();
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
      this.audio = null;
    }
  }
}

export const lobbyMusic = new LobbyMusicController();
