import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, MapPin } from 'lucide-react';
import { MAP_DEFINITIONS, MAP_PREVIEW_IMAGES } from '../game/gameSettings';
import type { PlayableMapId } from '../game/types';

interface MapSelectModalProps {
  initialMapId: PlayableMapId;
  onConfirm: (mapId: PlayableMapId) => void;
  onBack: () => void;
}

const REGION_BADGE_STYLES: Record<PlayableMapId, string> = {
  bairro_livre: 'text-[#FDE68A] border-[#FACC15]/35',
  pipao_rabioludo: 'text-[#FED7AA] border-[#F97316]/40',
  festival: 'text-[#A7F3D0] border-[#10B981]/40',
};

export const MapSelectModal: React.FC<MapSelectModalProps> = ({
  initialMapId,
  onConfirm,
  onBack,
}) => {
  const [selectedId, setSelectedId] = useState<PlayableMapId>(initialMapId);
  const confirmLockRef = useRef(false);

  useEffect(() => {
    setSelectedId(initialMapId);
    confirmLockRef.current = false;
  }, [initialMapId]);

  const handleConfirmSelection = useCallback(
    (mapId: PlayableMapId) => {
      if (confirmLockRef.current) return;
      confirmLockRef.current = true;
      onConfirm(mapId);
    },
    [onConfirm],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onBack();
      } else if (e.code === 'ArrowLeft') {
        if (confirmLockRef.current) return;
        setSelectedId((prev) => {
          const idx = MAP_DEFINITIONS.findIndex((m) => m.id === prev);
          const nextIdx = (idx - 1 + MAP_DEFINITIONS.length) % MAP_DEFINITIONS.length;
          return MAP_DEFINITIONS[nextIdx]?.id ?? prev;
        });
      } else if (e.code === 'ArrowRight') {
        if (confirmLockRef.current) return;
        setSelectedId((prev) => {
          const idx = MAP_DEFINITIONS.findIndex((m) => m.id === prev);
          const nextIdx = (idx + 1) % MAP_DEFINITIONS.length;
          return MAP_DEFINITIONS[nextIdx]?.id ?? prev;
        });
      } else if (e.code === 'Enter') {
        const active = document.activeElement;
        if (
          active instanceof HTMLButtonElement &&
          active.dataset.testid !== 'map-select-confirm-btn' &&
          !active.dataset.testid?.startsWith('map-card-')
        ) {
          return;
        }
        e.preventDefault();
        handleConfirmSelection(selectedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleConfirmSelection, onBack, selectedId]);

  return (
    <div
      data-testid="map-select-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-1.5 sm:p-6 bg-[#06090F]/80 safe-area-pad"
      role="dialog"
      aria-modal="true"
      aria-label="Selecionar Mapa"
    >
      <div className="w-full max-w-6xl max-h-[94dvh] flex flex-col rounded-xl bg-[#14171D] border-2 border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.8)] text-white overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-7 py-2.5 sm:py-4 bg-[#191D25] border-b border-white/10">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <MapPin className="w-5 h-5 sm:w-6 sm:h-6 text-[#FACC15]" aria-hidden="true" />
            <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white">
              Selecionar Mapa
            </h2>
          </div>
          <span className="hidden sm:inline text-xs font-bold uppercase tracking-wider text-[#94A3B8]">
            Escolha entre os 3 mapas para empinar
          </span>
        </div>

        {/* 3 Independent Maps: Bairro + Favela, Canavial de Pipão, Festival */}
        <div className="flex-1 min-h-0 overflow-y-auto shop-catalog-scroll p-3 sm:p-6 grid grid-cols-1 min-[540px]:grid-cols-3 gap-3 sm:gap-5 content-start">
          {MAP_DEFINITIONS.map((map) => {
            const isSelected = selectedId === map.id;
            const previewUrl = MAP_PREVIEW_IMAGES[map.id];
            const badgeTone = REGION_BADGE_STYLES[map.id] ?? REGION_BADGE_STYLES.bairro_livre;
            return (
              <button
                key={map.id}
                type="button"
                data-testid={`map-card-${map.id}`}
                aria-pressed={isSelected}
                onClick={() => {
                  if (confirmLockRef.current) return;
                  setSelectedId(map.id);
                }}
                className={`group text-left rounded-xl overflow-hidden bg-[#0E1117] transition-all duration-150 cursor-pointer flex flex-col touch-manipulation ${
                  isSelected
                    ? 'ring-3 ring-[#FACC15] border border-[#FACC15] shadow-[0_10px_30px_rgba(250,204,21,0.22)]'
                    : 'border border-white/15 hover:border-white/40'
                }`}
              >
                <div className="relative w-full aspect-[16/9] sm:aspect-[16/10] overflow-hidden bg-[#1B2230]">
                  <img
                    src={previewUrl}
                    alt={map.name}
                    className={
                      map.id === 'pipao_rabioludo'
                        ? 'w-full h-full object-cover object-[50%_72%] scale-[1.07] transition-transform duration-300 group-hover:scale-110'
                        : 'w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105'
                    }
                  />
                  <div className="absolute inset-x-0 bottom-0 h-16 sm:h-20 bg-gradient-to-t from-[#090C12]/90 via-[#090C12]/35 to-transparent" />
                  <div
                    className={`absolute top-2 left-2 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded bg-[#0B0F17]/85 border text-[10px] sm:text-[11px] font-bold ${badgeTone}`}
                  >
                    {map.regionLabel}
                  </div>
                  {isSelected && (
                    <div className="absolute top-2 right-2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#FACC15] text-[#0E1218] flex items-center justify-center shadow">
                      <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" />
                    </div>
                  )}
                  <div className="absolute bottom-1.5 sm:bottom-2.5 inset-x-3 text-center">
                    <div className="text-base sm:text-2xl font-black tracking-tight text-white [text-shadow:0_2px_8px_rgba(0,0,0,0.95)]">
                      {map.name}
                    </div>
                  </div>
                </div>

                <div className="px-3 py-2 sm:px-4 sm:py-3 text-[11px] sm:text-xs font-medium text-[#CBD5E1] leading-snug sm:leading-relaxed">
                  {map.description}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Actions: Voltar & Selecionar */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-7 py-2.5 sm:py-4 bg-[#101319] border-t border-white/10">
          <button
            type="button"
            data-testid="map-select-back-btn"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-lg bg-[#202632] hover:bg-[#2C3444] text-white font-bold text-xs sm:text-sm border border-white/15 transition-colors cursor-pointer touch-manipulation"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>

          <button
            type="button"
            data-testid="map-select-confirm-btn"
            onClick={() => handleConfirmSelection(selectedId)}
            className="inline-flex items-center gap-2 px-5 sm:px-7 py-2 sm:py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] active:translate-y-0.5 text-[#0E1218] font-black text-sm sm:text-base tracking-wide border-2 border-[#0B0E14] shadow-[0_4px_0_#A16207] transition-all cursor-pointer touch-manipulation"
          >
            <Check className="w-4 h-4 sm:w-5 sm:h-5 stroke-[3]" />
            <span>Selecionar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
