import React, { useEffect } from 'react';
import { Globe, LogOut, Maximize2, Minimize2, Play, Settings, Trophy, User } from 'lucide-react';
import { LOBBY_BACKGROUND_IMAGE } from '../game/gameSettings';
import { ReiDaPipaLogo } from './ReiDaPipaLogo';

interface LobbyScreenProps {
  onPlay: () => void;
  onOpenMultiplayer: () => void;
  onCustomizeCharacter: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onExit: () => void;
  onUserGesture: () => void;
  disableEnterShortcut?: boolean;
  isFullscreen?: boolean;
  showFullscreenToggle?: boolean;
  onToggleFullscreen?: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  onPlay,
  onOpenMultiplayer,
  onCustomizeCharacter,
  onOpenSettings,
  onOpenCredits,
  onExit,
  onUserGesture,
  disableEnterShortcut = false,
  isFullscreen = false,
  showFullscreenToggle = false,
  onToggleFullscreen,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      onUserGesture();
      if (disableEnterShortcut) return;
      if (e.code === 'Enter') {
        const active = document.activeElement;
        if (!active || active === document.body) {
          e.preventDefault();
          onPlay();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disableEnterShortcut, onPlay, onUserGesture]);

  return (
    <div
      data-testid="lobby-screen"
      onPointerDown={(e) => {
        if (e.pointerType !== 'touch') {
          onUserGesture();
        }
      }}
      onTouchEnd={onUserGesture}
      className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-10 [@media(max-height:500px)]:p-3 bg-[#0F1E33] overflow-hidden safe-area-pad"
    >
      {/* Exact User-Provided Lobby Background Image (undistorted cover framing across resolutions) */}
      <img
        src={LOBBY_BACKGROUND_IMAGE}
        alt=""
        aria-hidden="true"
        data-testid="lobby-background-image"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover object-[76%_50%] sm:object-[66%_50%] lg:object-center select-none pointer-events-none"
      />

      {/* Targeted left-side & footer contrast scrims (keeps character, kite, spool & wall bright) */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[85%] sm:w-[58%] lg:w-[48%] bg-gradient-to-r from-[#070B12]/72 via-[#070B12]/35 to-transparent pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-20 [@media(max-height:500px)]:h-12 bg-gradient-to-t from-[#070B12]/75 via-[#070B12]/30 to-transparent pointer-events-none"
      />

      {/* Top-Right Fullscreen Button for Mobile / Touch */}
      {showFullscreenToggle && onToggleFullscreen && (
        <button
          type="button"
          data-testid="lobby-fullscreen-btn"
          aria-label={isFullscreen ? 'Sair da tela cheia' : 'Ativar tela cheia'}
          onClick={(e) => {
            e.currentTarget.blur();
            onUserGesture();
            onToggleFullscreen();
          }}
          className="absolute top-3 right-3 sm:top-6 sm:right-6 z-20 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0E1218]/90 hover:bg-[#19202B] border-2 border-[#FACC15]/80 text-[#FACC15] text-xs font-black shadow-lg cursor-pointer"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          <span>{isFullscreen ? 'Sair Tela Cheia' : 'Tela Cheia'}</span>
        </button>
      )}

      {/* Top-Left Featured Logo + Main Menu without covering character or wall art */}
      <div className="relative z-10 flex flex-col items-start max-w-md [@media(max-height:500px)]:max-w-[440px] pt-1 sm:pt-2 [@media(max-height:500px)]:pt-0">
        <ReiDaPipaLogo className="w-52 sm:w-[350px] [@media(max-height:500px)]:w-44 h-auto drop-shadow-[0_12px_26px_rgba(0,0,0,0.55)]" />

        <nav
          aria-label="Menu Principal"
          className="mt-3 sm:mt-6 [@media(max-height:500px)]:mt-2.5 w-full max-w-[235px] sm:max-w-[300px] [@media(max-height:500px)]:max-w-[430px] flex flex-col [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-2 gap-2 sm:gap-2.5 [@media(max-height:500px)]:gap-2"
        >
          {/* JOGAR (Primary Yellow Button) */}
          <button
            type="button"
            data-testid="lobby-play-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onUserGesture();
              onPlay();
            }}
            className="group w-full flex items-center gap-3 sm:gap-3.5 px-4 sm:px-5 [@media(max-height:500px)]:px-3 py-2.5 sm:py-3.5 [@media(max-height:500px)]:py-2 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] active:translate-y-0.5 text-[#0E1218] font-black text-lg sm:text-xl [@media(max-height:500px)]:text-base tracking-wide border-2 border-[#0B0E14] shadow-[0_5px_0_#A16207,0_14px_24px_rgba(0,0,0,0.45)] transition-all duration-150 hover:translate-x-1 cursor-pointer"
          >
            <Play className="w-5 h-5 sm:w-6 sm:h-6 [@media(max-height:500px)]:w-4 [@media(max-height:500px)]:h-4 fill-[#0E1218] text-[#0E1218] transition-transform duration-150 group-hover:scale-110" />
            <span>Jogar</span>
          </button>

          {/* MULTIPLAYER (Online Mode) */}
          <button
            type="button"
            data-testid="lobby-multiplayer-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onUserGesture();
              onOpenMultiplayer();
            }}
            className="group w-full flex items-center justify-between gap-2 px-4 sm:px-5 [@media(max-height:500px)]:px-3 py-2.5 sm:py-3 [@media(max-height:500px)]:py-2 rounded-lg bg-[#0E1218]/95 hover:bg-[#19202B] active:translate-y-0.5 text-white font-black text-sm sm:text-lg [@media(max-height:500px)]:text-xs tracking-wide border-2 border-[#FACC15]/85 hover:border-[#FDE047] shadow-[0_8px_18px_rgba(0,0,0,0.5)] transition-all duration-150 hover:translate-x-1 cursor-pointer"
          >
            <span className="flex items-center gap-3 sm:gap-3.5 [@media(max-height:500px)]:gap-2 min-w-0">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5 text-[#FACC15] group-hover:text-[#FDE047] transition-colors shrink-0" />
              <span className="truncate">MULTIPLAYER</span>
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#FACC15] text-[#0B0E14] text-[9px] sm:text-[10px] font-black uppercase tracking-wider shrink-0">
              ONLINE
            </span>
          </button>

          {/* PERSONALIZAR PERSONAGEM */}
          <button
            type="button"
            data-testid="lobby-customize-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onUserGesture();
              onCustomizeCharacter();
            }}
            className="group w-full flex items-center gap-3 sm:gap-3.5 [@media(max-height:500px)]:gap-2 px-4 sm:px-5 [@media(max-height:500px)]:px-3 py-2.5 sm:py-3 [@media(max-height:500px)]:py-2 rounded-lg bg-[#161B24]/95 hover:bg-[#1F2633] active:translate-y-0.5 text-white font-extrabold text-sm sm:text-lg [@media(max-height:500px)]:text-xs border border-white/20 hover:border-[#38BDF8]/85 shadow-[0_8px_18px_rgba(0,0,0,0.45)] transition-all duration-150 hover:translate-x-1 cursor-pointer"
          >
            <User className="w-4 h-4 sm:w-5 sm:h-5 text-[#38BDF8] group-hover:text-[#7DD3FC] transition-colors shrink-0" />
            <span className="truncate">Personalizar Personagem</span>
          </button>

          {/* CONFIGURAÇÕES */}
          <button
            type="button"
            data-testid="lobby-settings-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onUserGesture();
              onOpenSettings();
            }}
            className="group w-full flex items-center gap-3 sm:gap-3.5 [@media(max-height:500px)]:gap-2 px-4 sm:px-5 [@media(max-height:500px)]:px-3 py-2.5 sm:py-3 [@media(max-height:500px)]:py-2 rounded-lg bg-[#161B24]/95 hover:bg-[#1F2633] active:translate-y-0.5 text-white font-extrabold text-sm sm:text-lg [@media(max-height:500px)]:text-xs border border-white/20 hover:border-[#FACC15]/80 shadow-[0_8px_18px_rgba(0,0,0,0.45)] transition-all duration-150 hover:translate-x-1 cursor-pointer"
          >
            <Settings className="w-4 h-4 sm:w-5 sm:h-5 text-[#F1F5F9] group-hover:text-[#FACC15] transition-colors shrink-0" />
            <span>Configurações</span>
          </button>

          {/* CRÉDITOS */}
          <button
            type="button"
            data-testid="lobby-credits-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onUserGesture();
              onOpenCredits();
            }}
            className="group w-full flex items-center gap-3 sm:gap-3.5 [@media(max-height:500px)]:gap-2 px-4 sm:px-5 [@media(max-height:500px)]:px-3 py-2.5 sm:py-3 [@media(max-height:500px)]:py-2 rounded-lg bg-[#161B24]/95 hover:bg-[#1F2633] active:translate-y-0.5 text-white font-extrabold text-sm sm:text-lg [@media(max-height:500px)]:text-xs border border-white/20 hover:border-[#FACC15]/80 shadow-[0_8px_18px_rgba(0,0,0,0.45)] transition-all duration-150 hover:translate-x-1 cursor-pointer"
          >
            <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-[#F1F5F9] group-hover:text-[#FACC15] transition-colors shrink-0" />
            <span>Créditos</span>
          </button>

          {/* SAIR */}
          <button
            type="button"
            data-testid="lobby-exit-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onUserGesture();
              onExit();
            }}
            className="group w-full flex items-center gap-3 sm:gap-3.5 [@media(max-height:500px)]:gap-2 px-4 sm:px-5 [@media(max-height:500px)]:px-3 py-2.5 sm:py-3 [@media(max-height:500px)]:py-2 rounded-lg bg-[#161B24]/95 hover:bg-[#271B20] active:translate-y-0.5 text-[#F1F5F9] hover:text-white font-extrabold text-sm sm:text-lg [@media(max-height:500px)]:text-xs border border-white/20 hover:border-[#EF4444]/70 shadow-[0_8px_18px_rgba(0,0,0,0.45)] transition-all duration-150 hover:translate-x-1 cursor-pointer"
          >
            <LogOut className="w-4 h-4 sm:w-5 sm:h-5 text-[#E2E8F0] group-hover:text-[#F87171] transition-colors shrink-0" />
            <span>Sair</span>
          </button>
        </nav>
      </div>

      {/* Subtle footer caption */}
      <div className="relative z-10 flex items-center justify-between text-[11px] sm:text-xs font-bold text-white [text-shadow:0_2px_6px_rgba(0,0,0,0.9)]">
        <span>Bairro Aberto &amp; Pipão Rabioludo · Simulador Brasileiro 3D</span>
      </div>
    </div>
  );
};
