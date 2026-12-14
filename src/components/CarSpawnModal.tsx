import React, { useEffect, useState } from 'react';
import {
  DEFAULT_PLAYER_CAR_COLOR,
  PLAYER_CAR_COLOR_OPTIONS,
} from '../game/trafficCars';
import { ColorPickerField, normalizeHex } from './ColorPickerField';

interface CarSpawnModalProps {
  initialColorHex: string;
  onConfirm: (colorHex: string) => void;
  onClose: () => void;
}

function GolG2CarColorPreview({ colorHex }: { colorHex: string }) {
  const safeHex = normalizeHex(colorHex);
  return (
    <div
      data-testid="car-spawn-preview"
      data-preview-color={safeHex}
      className="relative rounded-xl bg-[#0B131E] border border-[#334155] p-4 flex flex-col items-center justify-center overflow-hidden"
    >
      <svg
        width="320"
        height="142"
        viewBox="0 0 320 142"
        fill="none"
        className="w-full max-w-[340px] h-auto"
        aria-label={`Pré-visualização do Volkswagen Gol G2 na cor ${safeHex}`}
      >
        <defs>
          <linearGradient id="golBodyTint" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient id="golGlass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#1e293b" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.92" />
          </linearGradient>
        </defs>

        {/* Ground Shadow & Asphalt Bay */}
        <ellipse cx="160" cy="118" rx="132" ry="11" fill="#020617" opacity="0.72" />
        <line x1="22" y1="124" x2="298" y2="124" stroke="#eab308" strokeWidth="2" strokeDasharray="8 6" opacity="0.65" />

        {/* Main 4-Door VW Gol G2 ("Bolinha") Silhouette at Stock Factory Height */}
        <path
          d="M 42 92 L 38 74 L 46 60 L 72 30 Q 88 26 142 26 Q 178 26 206 54 L 270 61 Q 286 64 288 79 L 286 92 L 264 94 L 258 92 L 98 92 L 92 94 L 42 92 Z"
          fill={safeHex}
          stroke="#0f172a"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M 42 92 L 38 74 L 46 60 L 72 30 Q 88 26 142 26 Q 178 26 206 54 L 270 61 Q 286 64 288 79 L 286 92 L 264 94 L 258 92 L 98 92 L 92 94 L 42 92 Z"
          fill="url(#golBodyTint)"
        />

        {/* Unpainted Matte Charcoal Plastic Bumpers & Wide Side Rub Strip (never painted) */}
        <path d="M 37 82 L 59 82 L 58 96 L 39 95 Z" fill="#1f2227" stroke="#0f172a" strokeWidth="1.2" />
        <path d="M 267 82 L 288 81 L 287 95 L 266 96 Z" fill="#1f2227" stroke="#0f172a" strokeWidth="1.2" />
        <rect x="97" y="75" width="128" height="5.5" rx="1.2" fill="#1f2227" />
        <rect x="44" y="75" width="14" height="5" rx="1" fill="#1f2227" />
        <rect x="264" y="75" width="10" height="5" rx="1" fill="#1f2227" />

        {/* Greenhouse Side Glass (Front + Rear + Gol G2 Rear Quarter Glass) */}
        <path
          d="M 150 32 L 176 32 L 204 54 L 150 56 Z"
          fill="url(#golGlass)"
          stroke="#0f172a"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M 96 32 L 144 32 L 144 56 L 93 56 Z"
          fill="url(#golGlass)"
          stroke="#0f172a"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M 76 34 L 90 33 L 89 56 L 61 56 Z"
          fill="url(#golGlass)"
          stroke="#0f172a"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* B-pillar, Rear Door Bar & Door Shutlines */}
        <rect x="144" y="31" width="6.5" height="26" fill="#111827" />
        <line x1="147" y1="57" x2="147" y2="91" stroke="#0f172a" strokeWidth="1.3" opacity="0.55" />
        <line x1="92" y1="57" x2="95" y2="89" stroke="#0f172a" strokeWidth="1.3" opacity="0.55" />
        <line x1="205" y1="56" x2="213" y2="88" stroke="#0f172a" strokeWidth="1.3" opacity="0.55" />

        {/* Matte Black Door Handles & Matte Black Mirror */}
        <rect x="155" y="62" width="11" height="3.2" rx="1" fill="#1f2227" />
        <rect x="103" y="62" width="11" height="3.2" rx="1" fill="#1f2227" />
        <rect x="195" y="51" width="12" height="8" rx="2.5" fill="#1f2227" stroke="#0f172a" strokeWidth="1.4" />

        {/* Front Headlight + Orange Corner Indicator */}
        <path d="M 271 63 L 286 65 L 287 74 L 272 74 Z" fill="#fef9c3" stroke="#0f172a" strokeWidth="1.4" />
        <rect x="267" y="64" width="6" height="9" rx="1" fill="#f59e0b" />

        {/* Rear Rounded-Square Ruby + Amber Taillight */}
        <rect x="38" y="62" width="12" height="14" rx="2" fill="#c81e1e" stroke="#0f172a" strokeWidth="1.3" />
        <rect x="39" y="67" width="10" height="3.5" fill="#f59e0b" />

        {/* Stock Wheel Arch Clearances (Generous Factory Gap - NOT Lowered) */}
        <path d="M 55 95 A 22 22 0 0 1 99 95 Z" fill="#090d14" />
        <path d="M 222 95 A 22 22 0 0 1 266 95 Z" fill="#090d14" />

        {/* Front & Rear 13" Steel Wheels with Silver VW Hubcaps & Tall Sidewalls */}
        {[77, 244].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy="99" r="18" fill="#111827" stroke="#020617" strokeWidth="2" />
            <circle cx={cx} cy="99" r="11.2" fill="#cbd5e1" stroke="#475569" strokeWidth="1.3" />
            {[0, 51, 102, 154, 205, 257, 308].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <circle
                  key={deg}
                  cx={cx + Math.cos(rad) * 7.2}
                  cy={99 + Math.sin(rad) * 7.2}
                  r="1.4"
                  fill="#1e293b"
                />
              );
            })}
            <circle cx={cx} cy="99" r="3.4" fill="#94a3b8" stroke="#334155" strokeWidth="1" />
          </g>
        ))}
      </svg>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
        <span className="px-2.5 py-0.5 rounded-md bg-[#162230] border border-[#334155] text-[#FDE68A] font-mono uppercase">
          {safeHex}
        </span>
        <span className="px-2.5 py-0.5 rounded-md bg-[#11241E] border border-[#22C55E]/70 text-[#86EFAC]">
          VW Gol G2 · 4 Lugares · Altura Original
        </span>
      </div>
    </div>
  );
}

export const CarSpawnModal: React.FC<CarSpawnModalProps> = ({
  initialColorHex,
  onConfirm,
  onClose,
}) => {
  const [selectedHex, setSelectedHex] = useState<string>(() =>
    normalizeHex(initialColorHex || DEFAULT_PLAYER_CAR_COLOR),
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const activePreset = PLAYER_CAR_COLOR_OPTIONS.find(
    (opt) => normalizeHex(opt.hex) === normalizeHex(selectedHex),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Spawnar Carro no Bairro"
      data-testid="car-spawn-modal"
      className="fixed inset-0 z-35 flex items-center justify-center bg-[#0F172A]/85 p-1.5 sm:p-5 safe-area-pad"
    >
      <div className="w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden rounded-2xl bg-[#131F2E] border-2 border-[#EAB308] shadow-[0_24px_64px_rgba(0,0,0,0.7)] text-[#FFFBEB] p-3.5 sm:p-6 gap-3 sm:gap-4">
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5 sm:pb-3.5">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-[#FACC15]">
              Bairro · Garagem Gratuita da Favela
            </p>
            <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white">
              Escolher Cor e Spawnar VW Gol G2
            </h2>
            <p className="hidden sm:block text-xs sm:text-sm text-[#CBD5E1] mt-1">
              Escolha a pintura do seu Volkswagen Gol G2 (4 lugares, altura original) e confirme para criar na vaga livre do bairro sem custo.
            </p>
          </div>

          <button
            type="button"
            data-testid="car-spawn-close-btn"
            onClick={onClose}
            className="px-3 sm:px-4 py-2 rounded-lg bg-[#1E2F42] hover:bg-[#293F57] text-[#FDE68A] font-bold text-xs sm:text-sm cursor-pointer shrink-0 touch-manipulation"
          >
            Voltar [ESC]
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto shop-catalog-scroll pr-1.5 space-y-3 sm:space-y-4">
          <GolG2CarColorPreview colorHex={selectedHex} />

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold uppercase tracking-wider text-[#FDE68A]">
                Cores Originais Gol G2
              </span>
              <span className="font-semibold text-[#94A3B8]">
                {activePreset ? activePreset.name : 'Cor Personalizada'}
              </span>
            </div>

            <div className="grid grid-cols-2 min-[540px]:grid-cols-4 gap-2">
              {PLAYER_CAR_COLOR_OPTIONS.map((opt) => {
                const isSelected =
                  normalizeHex(opt.hex) === normalizeHex(selectedHex);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`car-color-option-${opt.id}`}
                    onClick={() => setSelectedHex(normalizeHex(opt.hex))}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left text-xs font-bold cursor-pointer transition-colors touch-manipulation ${
                      isSelected
                        ? 'bg-[#1E293B] border-[#FACC15] text-white ring-1 ring-[#FACC15]'
                        : 'bg-[#0F1926] hover:bg-[#172536] border-[#334155] text-[#CBD5E1]'
                    }`}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 18 18"
                      className="shrink-0"
                      aria-hidden="true"
                    >
                      <rect
                        x="1"
                        y="1"
                        width="16"
                        height="16"
                        rx="4"
                        fill={opt.hex}
                        stroke="#ffffff"
                        strokeOpacity="0.45"
                        strokeWidth="1.2"
                      />
                    </svg>
                    <span className="truncate">{opt.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[#0F1926] border border-[#334155] p-3">
            <ColorPickerField
              label="Cor Personalizada"
              value={selectedHex}
              onChange={(hex) => setSelectedHex(normalizeHex(hex))}
              quickColors={PLAYER_CAR_COLOR_OPTIONS.slice(0, 6).map((c) => c.hex)}
              testId="car-custom-color"
            />
          </div>
        </div>

        <footer className="shrink-0 flex flex-row items-center justify-end gap-2 sm:gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 sm:py-2.5 rounded-xl bg-[#1E293B] hover:bg-[#334155] text-[#E2E8F0] font-bold text-xs sm:text-sm cursor-pointer touch-manipulation"
          >
            Cancelar
          </button>
          <button
            type="button"
            data-testid="car-spawn-confirm-btn"
            onClick={() => onConfirm(normalizeHex(selectedHex))}
            className="px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] font-black text-xs sm:text-sm tracking-wide shadow-[0_6px_18px_rgba(34,197,94,0.35)] cursor-pointer touch-manipulation"
          >
            Confirmar e Spawnar Gol G2 (Grátis)
          </button>
        </footer>
      </div>
    </div>
  );
};
