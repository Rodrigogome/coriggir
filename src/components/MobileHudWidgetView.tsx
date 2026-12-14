import React from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Backpack,
  Coins,
  Footprints,
  HandGrab,
  RotateCw,
  Settings,
  SlidersHorizontal,
  Wind,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { KiteFlightMode } from '../game/kitePhysics';
import type { MobileHudWidgetId } from '../game/mobileHudLayout';

export interface MobileHudWidgetVisualState {
  kiteMode: KiteFlightMode;
  canCollect: boolean;
  isPulling: boolean;
  isSpinning: boolean;
  isSprintActive: boolean;
  isWalkHeld: boolean;
  coins: number;
  nearbyCutKiteName: string | null;
  knobOffset?: { x: number; y: number };
  isEditing?: boolean;
  isSelected?: boolean;
}

const KiteGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      d="M12 2L21 9.5L12 22L3 9.5L12 2Z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <line x1="12" y1="2" x2="12" y2="22" stroke="currentColor" strokeWidth="1.7" />
    <path d="M3.5 9.5Q12 6.8 20.5 9.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

export const MobileHudWidgetView: React.FC<{
  widgetId: MobileHudWidgetId;
  widthPx: number;
  heightPx: number;
  state: MobileHudWidgetVisualState;
}> = ({ widgetId, widthPx, heightPx, state }) => {
  const editRing = state.isSelected
    ? 'ring-2 ring-[#FACC15] ring-offset-2 ring-offset-[#091019] shadow-[0_0_20px_rgba(250,204,21,0.45)]'
    : state.isEditing
      ? 'ring-1 ring-white/40'
      : '';

  if (widgetId === 'joystick') {
    const knobSize = Math.max(24, Math.round(widthPx * 0.36));
    const kx = state.knobOffset?.x ?? 0;
    const ky = state.knobOffset?.y ?? 0;
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`relative rounded-full bg-[#0F1B29]/80 border-2 border-[#EAB308]/85 shadow-[0_8px_22px_rgba(0,0,0,0.48)] flex items-center justify-center backdrop-blur-[2px] ${editRing}`}
      >
        <div className="absolute inset-2 rounded-full border border-white/12 pointer-events-none" />
        <div
          style={{
            width: knobSize,
            height: knobSize,
            transform: `translate(${kx}px, ${ky}px)`,
          }}
          className="rounded-full bg-gradient-to-b from-[#FDE047] to-[#CA8A04] border-2 border-[#0F172A] shadow-md pointer-events-none"
        />
      </div>
    );
  }

  if (widgetId === 'money') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#0D2119]/92 border-2 border-[#22C55E]/85 text-[#4ADE80] px-2 flex items-center justify-center gap-1.5 shadow-[0_4px_14px_rgba(0,0,0,0.4)] font-black tabular-nums ${editRing}`}
      >
        <Coins className="w-4 h-4 shrink-0 text-[#4ADE80]" />
        <span className="text-[12px] leading-none truncate">R$ {state.coins}</span>
      </div>
    );
  }

  if (widgetId === 'inventory') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#11243A]/92 active:bg-[#193454] border-2 border-[#38BDF8]/85 text-[#E0F2FE] flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_14px_rgba(0,0,0,0.42)] font-black ${editRing}`}
      >
        <Backpack className="w-4 h-4 text-[#38BDF8]" />
        <span className="text-[9px] leading-none tracking-wide uppercase">Inventário</span>
      </div>
    );
  }

  if (widgetId === 'settings') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#162230]/92 active:bg-[#233347] border-2 border-[#CBD5E1]/55 text-[#F8FAFC] flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_14px_rgba(0,0,0,0.42)] font-black ${editRing}`}
      >
        <Settings className="w-4 h-4 text-[#FACC15]" />
        <span className="text-[9px] leading-none tracking-wide uppercase">Config.</span>
      </div>
    );
  }

  if (widgetId === 'walk') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_14px_rgba(0,0,0,0.42)] font-black transition-colors ${
          state.isWalkHeld
            ? 'bg-[#FACC15] border-[#FEF08A] text-[#0F172A]'
            : 'bg-[#162230]/92 border-[#E2E8F0]/45 text-[#F8FAFC]'
        } ${editRing}`}
      >
        <Footprints className="w-4 h-4" />
        <span className="text-[9px] leading-none tracking-wide uppercase">Andar</span>
      </div>
    );
  }

  if (widgetId === 'sprint') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_14px_rgba(0,0,0,0.42)] font-black transition-colors ${
          state.isSprintActive
            ? 'bg-[#0EA5E9] border-[#BAE6FD] text-[#041E2F] shadow-[0_0_14px_rgba(14,165,233,0.45)]'
            : 'bg-[#162230]/92 border-[#38BDF8]/65 text-[#BAE6FD]'
        } ${editRing}`}
      >
        <Zap className="w-4 h-4" />
        <span className="text-[9px] leading-none tracking-wide uppercase">
          {state.isSprintActive ? 'Correndo' : 'Correr'}
        </span>
      </div>
    );
  }

  if (widgetId === 'jump') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#162230]/92 active:bg-[#24364B] border-2 border-[#EAB308]/85 text-[#FACC15] flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_14px_rgba(0,0,0,0.42)] font-black ${editRing}`}
      >
        <ArrowUp className="w-4 h-4 stroke-[2.8]" />
        <span className="text-[9px] leading-none tracking-wide uppercase">Pular</span>
      </div>
    );
  }

  if (widgetId === 'kiteAction') {
    const label = state.nearbyCutKiteName
      ? 'Pegar Pipa'
      : state.kiteMode === 'flying'
        ? 'Guardar Pipa'
        : state.kiteMode === 'lost'
          ? 'Pipa Perdida'
          : 'Empinar Pipa';
    const toneClass = state.nearbyCutKiteName
      ? 'bg-[#4ADE80] border-[#052E16] text-[#052E16]'
      : state.kiteMode === 'stowed'
        ? 'bg-[#22C55E] border-[#052E16] text-[#052E16]'
        : state.kiteMode === 'lost'
          ? 'bg-[#7F1D1D] border-[#450A0A] text-[#FECACA]'
          : state.canCollect
            ? 'bg-[#FACC15] border-[#131E29] text-[#131E29]'
            : 'bg-[#162230]/92 border-[#94A3B8]/80 text-[#E2E8F0]';
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl border-2 px-1.5 flex flex-col items-center justify-center gap-0.5 shadow-[0_6px_16px_rgba(0,0,0,0.42)] font-black text-center ${toneClass} ${editRing}`}
      >
        <KiteGlyph className="w-4 h-4 shrink-0" />
        <span className="text-[9.5px] leading-tight tracking-wide uppercase">{label}</span>
      </div>
    );
  }

  if (widgetId === 'pull') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-[0_8px_18px_rgba(0,0,0,0.45)] font-black transition-colors ${
          state.isPulling
            ? 'bg-[#4ADE80] border-[#052E16] text-[#052E16] scale-[0.97]'
            : 'bg-[#22C55E] border-[#0F172A] text-[#052E16]'
        } ${editRing}`}
      >
        <HandGrab className="w-5 h-5" />
        <span className="text-[11px] leading-none tracking-wide uppercase">Puxar</span>
      </div>
    );
  }

  if (widgetId === 'spin') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-[0_6px_14px_rgba(0,0,0,0.42)] font-black transition-colors ${
          state.isSpinning
            ? 'bg-[#38BDF8] border-[#082F49] text-[#082F49] shadow-[0_0_16px_rgba(56,189,248,0.45)]'
            : 'bg-[#162230]/92 border-[#EAB308]/85 text-[#FDE68A]'
        } ${editRing}`}
      >
        <RotateCw className={`w-4 h-4 ${state.isSpinning ? 'animate-spin' : ''}`} />
        <span className="text-[9.5px] leading-none tracking-wide uppercase">
          {state.isSpinning ? 'Girando' : 'Girar'}
        </span>
      </div>
    );
  }

  if (widgetId === 'desbicar') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#FACC15] active:bg-[#FDE047] border-2 border-[#131E29] text-[#131E29] flex flex-col items-center justify-center gap-0.5 shadow-[0_6px_16px_rgba(250,204,21,0.35)] font-black ${editRing}`}
      >
        <SlidersHorizontal className="w-4 h-4" />
        <span className="text-[9.5px] leading-none tracking-wide uppercase">Desbicar</span>
      </div>
    );
  }

  if (widgetId === 'reel') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#162230]/92 active:bg-[#1E354D] border-2 border-[#38BDF8]/85 text-[#BAE6FD] flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_14px_rgba(0,0,0,0.42)] font-black ${editRing}`}
      >
        <ArrowDownToLine className="w-4 h-4 text-[#38BDF8]" />
        <span className="text-[9.5px] leading-none tracking-wide uppercase">Enrolar</span>
      </div>
    );
  }

  if (widgetId === 'zoomIn') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#162230]/92 active:bg-[#23364B] border-2 border-[#38BDF8]/80 text-[#E0F2FE] flex items-center justify-center gap-1 shadow-[0_4px_12px_rgba(0,0,0,0.4)] font-black ${editRing}`}
      >
        <ZoomIn className="w-3.5 h-3.5 text-[#38BDF8]" />
        <span className="text-[10px] leading-none">+</span>
      </div>
    );
  }

  if (widgetId === 'zoomOut') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#162230]/92 active:bg-[#23364B] border-2 border-[#94A3B8]/70 text-[#E2E8F0] flex items-center justify-center gap-1 shadow-[0_4px_12px_rgba(0,0,0,0.4)] font-black ${editRing}`}
      >
        <ZoomOut className="w-3.5 h-3.5 text-[#CBD5E1]" />
        <span className="text-[10px] leading-none">-</span>
      </div>
    );
  }

  if (widgetId === 'tenteioLeft') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#162230]/92 active:bg-[#EAB308] active:text-[#0E1218] border-2 border-[#FACC15]/85 text-[#FEF08A] flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_12px_rgba(0,0,0,0.42)] font-black ${editRing}`}
      >
        <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
        <span className="text-[8px] leading-none tracking-wide uppercase">Tenteio</span>
      </div>
    );
  }

  if (widgetId === 'tenteioRight') {
    return (
      <div
        style={{ width: widthPx, height: heightPx }}
        className={`rounded-xl bg-[#162230]/92 active:bg-[#EAB308] active:text-[#0E1218] border-2 border-[#FACC15]/85 text-[#FEF08A] flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_12px_rgba(0,0,0,0.42)] font-black ${editRing}`}
      >
        <ArrowRight className="w-4 h-4 stroke-[2.8]" />
        <span className="text-[8px] leading-none tracking-wide uppercase">Tenteio</span>
      </div>
    );
  }

  // descarregar
  return (
    <div
      style={{ width: widthPx, height: heightPx }}
      className={`rounded-xl bg-[#162230]/92 active:bg-[#263547] border-2 border-[#FB923C]/85 text-[#FED7AA] flex flex-col items-center justify-center gap-0.5 shadow-[0_4px_14px_rgba(0,0,0,0.42)] font-black ${editRing}`}
    >
      <Wind className="w-4 h-4 text-[#FB923C]" />
      <span className="text-[9px] leading-none tracking-wide uppercase">Descarregar</span>
    </div>
  );
};
