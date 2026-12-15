import React, { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { INITIAL_LOADING_TIPS } from '../game/gameSettings';
import { ReiDaPipaLogo } from './ReiDaPipaLogo';

interface InitialLoadingScreenProps {
  progressPct: number;
  stageLabel: string;
  showTips: boolean;
  onUserGesture: () => void;
}

export const InitialLoadingScreen: React.FC<InitialLoadingScreenProps> = ({
  progressPct,
  stageLabel,
  showTips,
  onUserGesture,
}) => {
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % INITIAL_LOADING_TIPS.length);
    }, 2600);
    return () => window.clearInterval(id);
  }, []);

  const pct = Math.max(0, Math.min(100, Math.round(progressPct)));
  const currentTip = INITIAL_LOADING_TIPS[tipIndex];

  return (
    <div
      data-testid="initial-loading-screen"
      onPointerDown={(e) => {
        if (e.pointerType !== 'touch') {
          onUserGesture();
        }
      }}
      onTouchEnd={onUserGesture}
      onKeyDown={onUserGesture}
      className="fixed inset-0 z-30 flex flex-col justify-between overflow-hidden"
    >
      {/* Keep upper sunny/golden sky unobstructed; subtle bottom shadow only for progress contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#080C12]/80 via-[#080C12]/35 to-transparent pointer-events-none"
      />

      {/* Top spacer for vertical balance */}
      <div className="relative z-10 h-6 sm:h-10" />

      {/* Center Featured Logo */}
      <div className="relative z-10 flex flex-col items-center justify-center px-4">
        <ReiDaPipaLogo className="w-72 sm:w-[460px] md:w-[520px] h-auto drop-shadow-[0_18px_36px_rgba(0,0,0,0.65)]" />
      </div>

      {/* Bottom Real Progress Bar, True Percentage & Gameplay Tip */}
      <div className="relative z-10 w-full max-w-2xl mx-auto px-5 pb-7 sm:pb-10 flex flex-col items-center">
        <div className="w-full flex items-center justify-between text-xs sm:text-sm font-bold text-white mb-2 px-1 [text-shadow:0_2px_4px_rgba(0,0,0,0.9)]">
          <span className="text-[#F1F5F9] truncate pr-3">{stageLabel}</span>
          <span
            data-testid="initial-loading-pct"
            className="tabular-nums text-[#FACC15] font-black shrink-0"
          >
            Carregando o jogo... {pct}%
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso de carregamento inicial"
          className="w-full h-5 rounded-full bg-[#10141C] border-2 border-[#05070B] p-0.5 shadow-[0_8px_22px_rgba(0,0,0,0.65)] overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#EAB308] via-[#FACC15] to-[#FEF08A] transition-[width] duration-150 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>

        {showTips && (
          <div className="mt-3.5 flex items-center justify-center gap-2 text-center px-3 py-1.5 rounded-lg bg-[#0B0F17]/85 border border-white/10">
            <Trophy className="w-4 h-4 text-[#FACC15] shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm font-bold text-[#F8FAFC]">
              {currentTip}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
