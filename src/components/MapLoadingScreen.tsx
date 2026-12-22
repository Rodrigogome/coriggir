import React, { useEffect, useState } from 'react';
import { Lightbulb, Loader2 } from 'lucide-react';
import { getMapDefinition, MAP_PREVIEW_IMAGES } from '../game/gameSettings';
import type { PlayableMapId } from '../game/types';
import { TraditionalPipaSvg } from './TraditionalPipaSvg';

interface MapLoadingScreenProps {
  mapId: PlayableMapId;
  progressPct: number;
  detailLabel: string;
  showTips: boolean;
  fadingOut?: boolean;
  onUserGesture: () => void;
}

export const MapLoadingScreen: React.FC<MapLoadingScreenProps> = ({
  mapId,
  progressPct,
  detailLabel,
  showTips,
  fadingOut = false,
  onUserGesture,
}) => {
  const def = getMapDefinition(mapId);
  const previewUrl = MAP_PREVIEW_IMAGES[mapId];
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    setTipIndex(0);
    const id = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % def.tips.length);
    }, 2500);
    return () => window.clearInterval(id);
  }, [def.tips.length, mapId]);

  const pct = Math.max(0, Math.min(100, Math.round(progressPct)));
  const currentTip = def.tips[tipIndex % def.tips.length];

  return (
    <div
      data-testid="map-loading-screen"
      data-loading-map={mapId}
      onPointerDown={onUserGesture}
      onKeyDown={onUserGesture}
      aria-hidden={fadingOut || undefined}
      className={`fixed inset-0 z-40 flex flex-col justify-between overflow-hidden bg-[#0A0F18] transition-opacity duration-300 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Official map-specific full-bleed backdrop image (zero distortion or legacy crop) */}
      <img
        src={previewUrl}
        alt={def.name}
        loading="eager"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#070B12]/55 via-[#070B12]/10 to-[#070B12]/88"
      />

      {/* Decorative traditional pipa flying in sky */}
      <div
        aria-hidden="true"
        className="absolute right-[10%] sm:right-[15%] top-[8%] sm:top-[10%] pointer-events-none"
      >
        <TraditionalPipaSvg
          variant={
            mapId === 'pipao_rabioludo'
              ? 'laranja_preto'
              : mapId === 'festival'
                ? 'verde_roxo'
                : mapId === 'morros_estrada'
                  ? 'laranja_preto'
                  : 'azul_preto'
          }
          className="w-16 sm:w-24 md:w-28 h-auto drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)]"
          tiltDeg={-12}
        />
      </div>

      {/* Top-left Tilted Map Title + Yellow Italic Subtitle */}
      <div className="relative z-10 max-w-2xl px-5 sm:px-12 pt-8 sm:pt-14">
        <div className="inline-block -rotate-2">
          <div
            className={`text-[11px] sm:text-xs font-black uppercase tracking-[0.22em] mb-1 [text-shadow:0_2px_6px_rgba(0,0,0,0.95)] ${
              mapId === 'festival'
                ? 'text-[#A7F3D0]'
                : mapId === 'pipao_rabioludo'
                  ? 'text-[#BEF264]'
                  : mapId === 'morros_estrada'
                    ? 'text-[#FED7AA]'
                    : 'text-[#FDE68A]'
            }`}
          >
            {def.regionLabel}
          </div>
          <h1
            data-testid="map-loading-title"
            className="text-4xl sm:text-6xl font-black italic tracking-tight text-white [text-shadow:0_4px_0_#0A0D12,0_8px_24px_rgba(0,0,0,0.92)]"
          >
            {def.name}
          </h1>
          <p className="mt-2 text-sm sm:text-xl font-extrabold italic text-[#FACC15] [text-shadow:0_3px_10px_rgba(0,0,0,0.95)]">
            {def.subtitle}
          </p>
        </div>
      </div>

      {/* Bottom Centered Real Progress Bar, Percentage & Map Tip */}
      <div className="relative z-10 w-full max-w-2xl mx-auto px-5 pb-7 sm:pb-10 flex flex-col items-center">
        <div className="w-full flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-white mb-2 px-1 [text-shadow:0_2px_4px_rgba(0,0,0,0.95)]">
          <span className="inline-flex items-center gap-2 text-[#E2E8F0] min-w-0">
            <Loader2
              className={`w-4 h-4 text-[#FACC15] shrink-0 ${pct < 100 ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="truncate">{detailLabel}</span>
          </span>
          <span
            data-testid="map-loading-pct"
            className="tabular-nums text-[#FACC15] font-black shrink-0"
          >
            {pct >= 100 ? 'Pronto! 100%' : `${pct}%`}
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Carregando ${def.name}`}
          className="w-full h-5 rounded-full bg-[#0E131B]/95 border-2 border-[#05070B] p-0.5 shadow-[0_10px_28px_rgba(0,0,0,0.8)] overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#EAB308] via-[#FACC15] to-[#FEF08A] shadow-[0_0_12px_rgba(250,204,21,0.45)] transition-[width] duration-200 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>

        {showTips && (
          <div className="mt-3.5 flex items-center justify-center gap-2 text-center px-3.5 py-1.5 rounded-lg bg-[#0B0F17]/88 border border-white/12 backdrop-blur-[2px]">
            <Lightbulb className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm font-bold text-[#F8FAFC]">
              {currentTip}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

