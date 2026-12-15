import React from 'react';
import {
  ArrowDownToLine,
  Backpack,
  Banknote,
  Hand,
  RotateCw,
  Settings,
  SlidersHorizontal,
  Wind,
} from 'lucide-react';
import type { KiteFlightMode } from '../game/kitePhysics';
import type { MobileHudWidgetId } from '../game/mobileHudLayout';

export interface MobileHudWidgetVisualState {
  kiteMode: KiteFlightMode;
  canCollect: boolean;
  isPulling: boolean;
  isSpinning: boolean;
  isSprintActive: boolean;
  coins: number;
  nearbyCutKiteName: string | null;
  interactLabel?: string | null;
  knobOffset?: { x: number; y: number };
  isEditing?: boolean;
  isSelected?: boolean;
}

const KiteGlyph: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      d="M12 2L20.5 9.2L12 21.5L3.5 9.2L12 2Z"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <line x1="12" y1="2" x2="12" y2="21.5" stroke="currentColor" strokeWidth="1.6" />
    <path d="M4 9.2Q12 6.8 20 9.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M12 21.5C13.6 22.4 15.2 21.8 16.5 23"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

const RunnerGlyph: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="14.5" cy="4.5" r="2" fill="currentColor" stroke="none" />
    <path d="M9.5 9.5L13 8l2.5 3 3 .5" />
    <path d="M13 8l-2 5 3.5 2.5L13 20.5" />
    <path d="M11 13l-3.5 3-2.5-.5" />
  </svg>
);

const JumpGlyph: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="12" cy="4.5" r="2" fill="currentColor" stroke="none" />
    <path d="M7 7l5 3 5-3" />
    <path d="M12 10v5" />
    <path d="M12 15l-3.5 5" />
    <path d="M12 15l3.5 5" />
  </svg>
);

const SpoolGlyph: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <line x1="6" y1="6" x2="18" y2="6" />
    <line x1="6" y1="18" x2="18" y2="18" />
    <rect x="7.5" y="6" width="9" height="12" rx="1" />
    <line x1="7.5" y1="9.5" x2="16.5" y2="9.5" />
    <line x1="7.5" y1="12" x2="16.5" y2="12" />
    <line x1="7.5" y1="14.5" x2="16.5" y2="14.5" />
  </svg>
);

const FROST_SURFACE =
  'bg-white/22 active:bg-white/38 border-[1.5px] border-white/75 text-white backdrop-blur-[3px] shadow-[0_2px_10px_rgba(0,0,0,0.24)]';
const TEXT_DROP_SHADOW = 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]';

export const MobileHudWidgetView: React.FC<{
  widgetId: MobileHudWidgetId;
  widthPx: number;
  heightPx: number;
  state: MobileHudWidgetVisualState;
}> = ({ widgetId, widthPx, heightPx, state }) => {
  const editRing = state.isSelected
    ? 'ring-2 ring-[#FACC15] ring-offset-2 ring-offset-[#091019] shadow-[0_0_20px_rgba(250,204,21,0.5)]'
    : state.isEditing
      ? 'ring-1 ring-white/55'
      : '';

  if (widgetId === 'joystick') {
    const knobSize = Math.max(26, Math.round(widthPx * 0.36));
    const kx = state.knobOffset?.x ?? 0;
    const ky = state.knobOffset?.y ?? 0;
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`relative rounded-full bg-white/16 border-[1.5px] border-white/75 shadow-[0_4px_16px_rgba(0,0,0,0.25)] flex items-center justify-center backdrop-blur-[3px] ${editRing}`}
      >
        <div className="absolute inset-2 rounded-full border border-white/25 pointer-events-none" />
        <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[9px] leading-none text-white/75 pointer-events-none">
          ▲
        </span>
        <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] leading-none text-white/75 pointer-events-none">
          ▼
        </span>
        <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[9px] leading-none text-white/75 pointer-events-none">
          ◀
        </span>
        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] leading-none text-white/75 pointer-events-none">
          ▶
        </span>
        <div
          style={{
            width: knobSize,
            height: knobSize,
            transform: `translate(${kx}px, ${ky}px)`,
          }}
          className="rounded-full bg-white/72 border-[1.5px] border-white shadow-[0_2px_8px_rgba(0,0,0,0.25)] pointer-events-none"
        />
      </div>
    );
  }

  if (widgetId === 'money') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-white/22 border-[1.5px] border-white/70 backdrop-blur-[3px] text-white px-2.5 flex items-center justify-center gap-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.22)] font-extrabold tabular-nums ${editRing}`}
      >
        <Banknote className={`w-4 h-4 shrink-0 text-[#4ADE80] ${TEXT_DROP_SHADOW}`} />
        <span className={`text-[12px] leading-none truncate ${TEXT_DROP_SHADOW}`}>
          R$ {state.coins}
        </span>
      </div>
    );
  }

  if (widgetId === 'inventory') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl ${FROST_SURFACE} flex items-center justify-center ${editRing}`}
      >
        <Backpack className={`w-5 h-5 ${TEXT_DROP_SHADOW}`} strokeWidth={2.1} />
      </div>
    );
  }

  if (widgetId === 'settings') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl ${FROST_SURFACE} flex items-center justify-center ${editRing}`}
      >
        <Settings className={`w-5 h-5 ${TEXT_DROP_SHADOW}`} strokeWidth={2.1} />
      </div>
    );
  }

  if (widgetId === 'sprint') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-full border-[1.5px] backdrop-blur-[3px] flex items-center justify-center transition-colors shadow-[0_2px_10px_rgba(0,0,0,0.24)] ${
          state.isSprintActive
            ? 'bg-white/42 border-white text-white shadow-[0_0_14px_rgba(255,255,255,0.45)]'
            : 'bg-white/22 border-white/75 text-white'
        } ${editRing}`}
      >
        <RunnerGlyph className={`w-6 h-6 ${TEXT_DROP_SHADOW}`} />
      </div>
    );
  }

  if (widgetId === 'jump') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-full ${FROST_SURFACE} flex items-center justify-center ${editRing}`}
      >
        <JumpGlyph className={`w-6 h-6 ${TEXT_DROP_SHADOW}`} />
      </div>
    );
  }

  if (widgetId === 'kiteAction') {
    const label = state.nearbyCutKiteName
      ? 'PEGAR PIPA'
      : state.kiteMode === 'flying'
        ? 'GUARDAR PIPA'
        : state.kiteMode === 'lost'
          ? 'PERDIDA'
          : 'EMPINAR PIPA';
    const activeTone =
      state.nearbyCutKiteName || (state.kiteMode === 'flying' && state.canCollect)
        ? 'bg-white/36 border-white shadow-[0_0_14px_rgba(255,255,255,0.35)]'
        : state.kiteMode === 'lost'
          ? 'bg-red-500/35 border-red-200/80'
          : 'bg-white/22 border-white/75';
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-full border-[1.5px] backdrop-blur-[3px] text-white px-1.5 flex flex-col items-center justify-center gap-0.5 shadow-[0_2px_10px_rgba(0,0,0,0.25)] font-extrabold text-center ${activeTone} ${editRing}`}
      >
        <KiteGlyph className={`w-5 h-5 shrink-0 ${TEXT_DROP_SHADOW}`} />
        <span className={`text-[8.5px] leading-[1.05] tracking-wide uppercase ${TEXT_DROP_SHADOW}`}>
          {label}
        </span>
      </div>
    );
  }

  if (widgetId === 'interact') {
    const label = state.interactLabel ?? 'TOQUE PARA INTERAGIR';
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-2xl bg-white/26 active:bg-white/42 border-[1.5px] border-white/85 backdrop-blur-[3px] text-white px-3 flex items-center justify-center gap-1.5 shadow-[0_3px_12px_rgba(0,0,0,0.28)] font-extrabold text-center ${editRing}`}
      >
        <Hand className={`w-4 h-4 shrink-0 ${TEXT_DROP_SHADOW}`} />
        <span className={`text-[10px] leading-tight tracking-wide uppercase truncate ${TEXT_DROP_SHADOW}`}>
          {label}
        </span>
      </div>
    );
  }

  if (widgetId === 'pull') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-full border-[1.5px] backdrop-blur-[3px] flex flex-col items-center justify-center gap-0.5 shadow-[0_3px_12px_rgba(0,0,0,0.28)] font-extrabold transition-transform ${
          state.isPulling
            ? 'bg-white/42 border-white text-white scale-[0.96] shadow-[0_0_16px_rgba(255,255,255,0.45)]'
            : 'bg-white/24 border-white/80 text-white'
        } ${editRing}`}
      >
        <SpoolGlyph className={`w-6 h-6 ${TEXT_DROP_SHADOW}`} />
        <span className={`text-[10px] leading-none tracking-wide uppercase ${TEXT_DROP_SHADOW}`}>
          PUXAR
        </span>
      </div>
    );
  }

  if (widgetId === 'spin') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-2xl border-[1.5px] backdrop-blur-[3px] flex flex-col items-center justify-center gap-0.5 shadow-[0_2px_10px_rgba(0,0,0,0.24)] font-extrabold transition-colors ${
          state.isSpinning
            ? 'bg-white/38 border-white text-white shadow-[0_0_12px_rgba(255,255,255,0.35)]'
            : 'bg-white/22 border-white/75 text-white'
        } ${editRing}`}
      >
        <RotateCw
          className={`w-4 h-4 ${TEXT_DROP_SHADOW} ${state.isSpinning ? 'animate-spin' : ''}`}
        />
        <span className={`text-[9px] leading-none tracking-wide uppercase ${TEXT_DROP_SHADOW}`}>
          {state.isSpinning ? 'GIRANDO' : 'GIRAR'}
        </span>
      </div>
    );
  }

  if (widgetId === 'desbicar') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-2xl ${FROST_SURFACE} flex flex-col items-center justify-center gap-0.5 font-extrabold ${editRing}`}
      >
        <SlidersHorizontal className={`w-4 h-4 ${TEXT_DROP_SHADOW}`} />
        <span className={`text-[9px] leading-none tracking-wide uppercase ${TEXT_DROP_SHADOW}`}>
          DESBICAR
        </span>
      </div>
    );
  }

  if (widgetId === 'reel') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-2xl ${FROST_SURFACE} flex flex-col items-center justify-center gap-0.5 font-extrabold ${editRing}`}
      >
        <ArrowDownToLine className={`w-4 h-4 ${TEXT_DROP_SHADOW}`} />
        <span className={`text-[9px] leading-none tracking-wide uppercase ${TEXT_DROP_SHADOW}`}>
          ENROLAR
        </span>
      </div>
    );
  }

  // descarregar
  return (
    <div
      style={{ width: widthPx, height: heightPx }}
      className={`rounded-2xl ${FROST_SURFACE} flex flex-col items-center justify-center gap-0.5 font-extrabold ${editRing}`}
    >
      <Wind className={`w-4 h-4 ${TEXT_DROP_SHADOW}`} />
      <span className={`text-[8.5px] leading-none tracking-wide uppercase ${TEXT_DROP_SHADOW}`}>
        DESCARREGAR
      </span>
    </div>
  );
};
