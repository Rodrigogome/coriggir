import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, MapPin, Play } from 'lucide-react';
import { MAP_DEFINITIONS, MAP_PREVIEW_IMAGES } from '../game/gameSettings';
import type { PlayableMapId } from '../game/types';

interface MapSelectModalProps {
  initialMapId: PlayableMapId;
  onConfirm: (mapId: PlayableMapId) => void;
  onBack: () => void;
}

const REGION_BADGE_STYLES: Record<PlayableMapId, string> = {
  bairro_livre: 'text-[#FDE68A] border-[#FACC15]/40',
  pipao_rabioludo: 'text-[#BEF264] border-[#84CC16]/45',
  festival: 'text-[#A7F3D0] border-[#10B981]/45',
  morros_estrada: 'text-[#FDE68A] border-[#F59E0B]/45',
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
      } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        if (confirmLockRef.current) return;
        setSelectedId((prev) => {
          const idx = MAP_DEFINITIONS.findIndex((m) => m.id === prev);
          const step = e.code === 'ArrowDown' ? 2 : -2;
          const nextIdx = (idx + step + MAP_DEFINITIONS.length) % MAP_DEFINITIONS.length;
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

  const selectedMap = MAP_DEFINITIONS.find((m) => m.id === selectedId) ?? MAP_DEFINITIONS[0];

  return (
    <div
      data-testid="map-select-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-5 bg-[#06090F]/82 backdrop-blur-xs safe-area-pad"
      role="dialog"
      aria-modal="true"
      aria-label="Selecionar Mapa"
    >
      <div className="w-full max-w-5xl max-h-[94dvh] flex flex-col rounded-2xl bg-[#13171F] border-2 border-white/15 shadow-[0_28px_72px_rgba(0,0,0,0.85)] text-white overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-3.5 bg-[#181D27] border-b border-white/10">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <MapPin className="w-5 h-5 sm:w-6 sm:h-6 text-[#FACC15] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white leading-none">
                Selecionar Mapa
              </h2>
              <p className="mt-1 text-[11px] sm:text-xs font-medium text-[#94A3B8] truncate">
                Escolha o cenário para empinar • clique duas vezes ou use o botão para entrar
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FACC15] shrink-0">
            {MAP_DEFINITIONS.length} Mapas
          </span>
        </div>

        {/* Official 2x2 Map Grid: Bairro + Favela, Canavial de Canas, Festival, Morros */}
        <div className="flex-1 min-h-0 overflow-y-auto shop-catalog-scroll p-3 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 content-start">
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
                onDoubleClick={() => handleConfirmSelection(map.id)}
                className={`group text-left rounded-xl overflow-hidden bg-[#0D1118] transition-all duration-200 cursor-pointer flex flex-col touch-manipulation focus:outline-none focus-visible:ring-3 focus-visible:ring-[#FACC15] ${
                  isSelected
                    ? 'ring-2 ring-[#FACC15] border-2 border-[#FACC15] shadow-[0_14px_34px_rgba(250,204,21,0.22)] -translate-y-0.5'
                    : 'border-2 border-white/12 hover:border-white/40 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(0,0,0,0.45)]'
                }`}
              >
                <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#1B2230]">
                  <img
                    src={previewUrl}
                    alt={map.name}
                    loading="eager"
                    decoding="async"
                    className={`w-full h-full object-cover object-center transition-transform duration-300 ${
                      isSelected ? 'scale-[1.03]' : 'group-hover:scale-[1.04]'
                    }`}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#080B11]/65 to-transparent"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-20 sm:h-24 bg-gradient-to-t from-[#090C12]/92 via-[#090C12]/40 to-transparent"
                  />

                  <span
                    className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded bg-[#0A0E16]/85 border text-[10px] sm:text-[11px] font-bold backdrop-blur-[2px] ${badgeTone}`}
                  >
                    {map.regionLabel}
                  </span>

                  <div
                    className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200 ${
                      isSelected
                        ? 'bg-[#FACC15] text-[#0E1218] scale-100 shadow-[0_2px_10px_rgba(250,204,21,0.55)]'
                        : 'bg-[#0A0E16]/60 border border-white/25 text-transparent scale-90 group-hover:border-white/55'
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                  </div>

                  <div className="absolute bottom-2 sm:bottom-2.5 inset-x-3 sm:inset-x-4 flex items-end justify-between gap-2">
                    <h3 className="text-lg sm:text-2xl font-black tracking-tight text-white leading-tight [text-shadow:0_2px_10px_rgba(0,0,0,0.95)]">
                      {map.name}
                    </h3>
                    <span
                      className={`shrink-0 text-[10px] sm:text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded transition-colors ${
                        isSelected
                          ? 'bg-[#FACC15] text-[#0E1218]'
                          : 'bg-[#0A0E16]/75 text-[#CBD5E1] group-hover:text-white'
                      }`}
                    >
                      {isSelected ? 'Selecionado' : 'Escolher'}
                    </span>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 text-[11px] sm:text-xs font-medium text-[#CBD5E1] leading-snug bg-[#10151E] border-t border-white/5">
                  {map.description}
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Actions: Voltar & Entrar no Mapa */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-3.5 bg-[#0E1219] border-t border-white/10">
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
            <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
            <span className="hidden min-[420px]:inline">Entrar em {selectedMap.name}</span>
            <span className="min-[420px]:hidden">Entrar</span>
          </button>
        </div>
      </div>
    </div>
  );
};

