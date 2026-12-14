import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  computeMobileHudWidgetRect,
  createDefaultFlyingLayout,
  createDefaultStowedLayout,
  getWidgetIdsForHudState,
  MOBILE_HUD_OPACITY_MAX,
  MOBILE_HUD_OPACITY_MIN,
  MOBILE_HUD_SCALE_MAX,
  MOBILE_HUD_SCALE_MIN,
  MOBILE_HUD_WIDGET_SPECS,
  type MobileHudConfig,
  type MobileHudStateKey,
  type MobileHudWidgetId,
  type MobileHudWidgetLayout,
} from '../game/mobileHudLayout';
import { MobileHudWidgetView } from './MobileHudWidgetView';

interface MobileHudCustomizerProps {
  value: MobileHudConfig;
  onChange: (next: MobileHudConfig) => void;
  onSaveNow?: (next: MobileHudConfig) => void;
}

const DEFAULT_STAGE_SIZE = { width: 520, height: 300 };

export const MobileHudCustomizer: React.FC<MobileHudCustomizerProps> = ({
  value,
  onChange,
  onSaveNow,
}) => {
  const [editState, setEditState] = useState<MobileHudStateKey>('stowed');
  const [selectedId, setSelectedId] = useState<MobileHudWidgetId>('joystick');
  const [fullScreenEdit, setFullScreenEdit] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const fullStageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState(DEFAULT_STAGE_SIZE);
  const [fullViewport, setFullViewport] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 844, height: 390 },
  );

  const dragRef = useRef<{
    widgetId: MobileHudWidgetId;
    pointerId: number;
    offsetX: number;
    offsetY: number;
    isFull: boolean;
  } | null>(null);

  const widgetIds = getWidgetIdsForHudState(editState);

  useEffect(() => {
    if (!widgetIds.includes(selectedId)) {
      setSelectedId(widgetIds[0]);
    }
  }, [editState, selectedId, widgetIds]);

  useEffect(() => {
    const updateSizes = () => {
      if (stageRef.current) {
        const r = stageRef.current.getBoundingClientRect();
        if (r.width > 120 && r.height > 120) {
          setStageSize({ width: r.width, height: r.height });
        }
      }
      if (typeof window !== 'undefined') {
        setFullViewport({ width: window.innerWidth, height: window.innerHeight });
      }
    };
    updateSizes();
    window.addEventListener('resize', updateSizes);
    const ro =
      typeof ResizeObserver !== 'undefined' && stageRef.current
        ? new ResizeObserver(updateSizes)
        : null;
    if (ro && stageRef.current) ro.observe(stageRef.current);
    return () => {
      window.removeEventListener('resize', updateSizes);
      ro?.disconnect();
    };
  }, [fullScreenEdit]);

  const activeLayoutMap = value[editState];
  const selectedLayout = activeLayoutMap[selectedId] ?? activeLayoutMap.joystick;
  const selectedSpec = MOBILE_HUD_WIDGET_SPECS[selectedId];

  const updateWidgetLayout = (
    widgetId: MobileHudWidgetId,
    patch: Partial<MobileHudWidgetLayout>,
  ) => {
    const current = value[editState][widgetId];
    const nextScale =
      patch.scale !== undefined
        ? Number(
            Math.max(
              MOBILE_HUD_SCALE_MIN,
              Math.min(MOBILE_HUD_SCALE_MAX, patch.scale),
            ).toFixed(2),
          )
        : current.scale;
    const nextOpacity =
      patch.opacity !== undefined
        ? Number(
            Math.max(
              MOBILE_HUD_OPACITY_MIN,
              Math.min(MOBILE_HUD_OPACITY_MAX, patch.opacity),
            ).toFixed(2),
          )
        : current.opacity;
    const nextXPct =
      patch.xPct !== undefined
        ? Number(Math.max(4, Math.min(96, patch.xPct)).toFixed(2))
        : current.xPct;
    const nextYPct =
      patch.yPct !== undefined
        ? Number(Math.max(5, Math.min(95, patch.yPct)).toFixed(2))
        : current.yPct;

    onChange({
      ...value,
      [editState]: {
        ...value[editState],
        [widgetId]: {
          xPct: nextXPct,
          yPct: nextYPct,
          scale: nextScale,
          opacity: nextOpacity,
        },
      },
    });
  };

  const handleRestoreCurrentState = () => {
    const freshLayout =
      editState === 'flying' ? createDefaultFlyingLayout() : createDefaultStowedLayout();
    onChange({
      ...value,
      [editState]: freshLayout,
    });
  };

  const handleSaveImmediate = () => {
    onSaveNow?.(value);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleWidgetPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    widgetId: MobileHudWidgetId,
    isFull: boolean,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(widgetId);
    const container = isFull ? fullStageRef.current : stageRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const layout = activeLayoutMap[widgetId];
    const currentCenterX = (layout.xPct / 100) * rect.width;
    const currentCenterY = (layout.yPct / 100) * rect.height;
    dragRef.current = {
      widgetId,
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left - currentCenterX,
      offsetY: e.clientY - rect.top - currentCenterY,
      isFull,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
  };

  const handleWidgetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const container = drag.isFull ? fullStageRef.current : stageRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nextCx = e.clientX - rect.left - drag.offsetX;
    const nextCy = e.clientY - rect.top - drag.offsetY;
    updateWidgetLayout(drag.widgetId, {
      xPct: (nextCx / rect.width) * 100,
      yPct: (nextCy / rect.height) * 100,
    });
  };

  const handleWidgetPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
      dragRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
  };

  const renderStageWidgets = (stageW: number, stageH: number, isFull: boolean) => {
    // Scale widgets proportionally inside the in-modal preview canvas so relative placement is crisp
    const previewZoom = isFull ? 1 : Math.max(0.54, Math.min(0.86, stageW / 540, stageH / 340));
    return widgetIds.map((widgetId) => {
      const layout = activeLayoutMap[widgetId];
      const computed = computeMobileHudWidgetRect(
        widgetId,
        layout,
        isFull ? stageW : stageW / previewZoom,
        isFull ? stageH : stageH / previewZoom,
      );
      const leftPx = computed.left * (isFull ? 1 : previewZoom);
      const topPx = computed.top * (isFull ? 1 : previewZoom);
      const widthPx = computed.width * (isFull ? 1 : previewZoom);
      const heightPx = computed.height * (isFull ? 1 : previewZoom);

      return (
        <div
          key={widgetId}
          role="button"
          tabIndex={0}
          aria-label={`Editar ${MOBILE_HUD_WIDGET_SPECS[widgetId].label}`}
          data-testid={`hud-editor-widget-${widgetId}`}
          onPointerDown={(e) => handleWidgetPointerDown(e, widgetId, isFull)}
          onPointerMove={handleWidgetPointerMove}
          onPointerUp={handleWidgetPointerUp}
          onPointerCancel={handleWidgetPointerUp}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setSelectedId(widgetId);
          }}
          style={{
            left: `${leftPx}px`,
            top: `${topPx}px`,
            opacity: layout.opacity,
          }}
          className="absolute cursor-grab active:cursor-grabbing touch-none select-none z-10"
        >
          <MobileHudWidgetView
            widgetId={widgetId}
            widthPx={widthPx}
            heightPx={heightPx}
            state={{
              kiteMode: editState === 'flying' ? 'flying' : 'stowed',
              canCollect: false,
              isPulling: false,
              isSpinning: editState === 'flying',
              isSprintActive: false,
              isWalkHeld: false,
              coins: 150,
              nearbyCutKiteName: null,
              isEditing: true,
              isSelected: selectedId === widgetId,
            }}
          />
          {widgetId === 'desbicar' && (
            <span className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#0F172A]/90 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-[#FACC15] border border-[#FACC15]/50">
              Ao Girar
            </span>
          )}
        </div>
      );
    });
  };

  const renderInspectorBar = (compact = false) => (
    <div
      className={`rounded-xl bg-[#0E131B] border border-white/15 ${
        compact ? 'p-2.5' : 'p-3'
      } space-y-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Move className="w-4 h-4 text-[#FACC15] shrink-0" />
            <span className="text-xs sm:text-sm font-black text-white truncate">
              {selectedSpec.label}
            </span>
          </div>
          {selectedSpec.note && (
            <p className="text-[11px] text-[#94A3B8] mt-0.5">{selectedSpec.note}</p>
          )}
        </div>
        <span className="text-[11px] font-bold tabular-nums text-[#94A3B8]">
          X {Math.round(selectedLayout.xPct)}% · Y {Math.round(selectedLayout.yPct)}%
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Size Control */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[#CBD5E1] w-20 shrink-0">Tamanho</span>
          <button
            type="button"
            data-testid="hud-editor-scale-minus"
            aria-label="Diminuir tamanho do botão"
            onClick={() =>
              updateWidgetLayout(selectedId, { scale: selectedLayout.scale - 0.1 })
            }
            className="w-8 h-8 rounded-lg bg-[#1C2331] hover:bg-[#273144] border border-white/15 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <Minus className="w-4 h-4" />
          </button>
          <input
            type="range"
            data-testid="hud-editor-scale-slider"
            aria-label="Tamanho do botão"
            min={MOBILE_HUD_SCALE_MIN}
            max={MOBILE_HUD_SCALE_MAX}
            step={0.05}
            value={selectedLayout.scale}
            onChange={(e) =>
              updateWidgetLayout(selectedId, { scale: Number(e.target.value) })
            }
            className="flex-1 accent-[#FACC15] cursor-pointer"
          />
          <button
            type="button"
            data-testid="hud-editor-scale-plus"
            aria-label="Aumentar tamanho do botão"
            onClick={() =>
              updateWidgetLayout(selectedId, { scale: selectedLayout.scale + 0.1 })
            }
            className="w-8 h-8 rounded-lg bg-[#1C2331] hover:bg-[#273144] border border-white/15 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>
          <span
            data-testid="hud-editor-scale-value"
            className="w-11 text-right text-xs font-black tabular-nums text-[#FACC15]"
          >
            {Math.round(selectedLayout.scale * 100)}%
          </span>
        </div>

        {/* Opacity Control */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[#CBD5E1] w-24 shrink-0">Transparência</span>
          <input
            type="range"
            data-testid="hud-editor-opacity-slider"
            aria-label="Transparência do botão"
            min={MOBILE_HUD_OPACITY_MIN}
            max={MOBILE_HUD_OPACITY_MAX}
            step={0.05}
            value={selectedLayout.opacity}
            onChange={(e) =>
              updateWidgetLayout(selectedId, { opacity: Number(e.target.value) })
            }
            className="flex-1 accent-[#38BDF8] cursor-pointer"
          />
          <span
            data-testid="hud-editor-opacity-value"
            className="w-11 text-right text-xs font-black tabular-nums text-[#38BDF8]"
          >
            {Math.round(selectedLayout.opacity * 100)}%
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3.5" data-testid="mobile-hud-customizer">
      {/* Header Explanation + State Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-black uppercase tracking-wide text-[#FACC15]">
            Personalizar HUD Mobile
          </div>
          <p className="text-xs text-[#94A3B8]">
            Arraste os botões pela tela, ajuste tamanho e transparência. Durante a edição, as ações do jogo ficam bloqueadas.
          </p>
        </div>

        <button
          type="button"
          data-testid="hud-editor-fullscreen-btn"
          onClick={() => setFullScreenEdit(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D2736] hover:bg-[#283549] border border-[#38BDF8]/60 text-[#BAE6FD] text-xs font-black cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Editar em Tela Cheia</span>
        </button>
      </div>

      {/* State Mode Selector (Sem Pipa vs Pipa no Alto) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-[#0D1118] p-1 border border-white/10">
          <button
            type="button"
            data-testid="hud-editor-state-stowed"
            onClick={() => setEditState('stowed')}
            className={`px-3 py-1.5 rounded-md text-xs font-black cursor-pointer transition-colors ${
              editState === 'stowed'
                ? 'bg-[#FACC15] text-[#0E1218]'
                : 'text-[#CBD5E1] hover:text-white'
            }`}
          >
            Sem Pipa no Alto
          </button>
          <button
            type="button"
            data-testid="hud-editor-state-flying"
            onClick={() => setEditState('flying')}
            className={`px-3 py-1.5 rounded-md text-xs font-black cursor-pointer transition-colors ${
              editState === 'flying'
                ? 'bg-[#38BDF8] text-[#051B29]'
                : 'text-[#CBD5E1] hover:text-white'
            }`}
          >
            Com Pipa no Alto
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="hud-editor-restore-btn"
            onClick={handleRestoreCurrentState}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#202632] hover:bg-[#2B3342] border border-white/15 text-xs font-bold text-[#E2E8F0] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar Layout Original</span>
          </button>

          {onSaveNow && (
            <button
              type="button"
              data-testid="hud-editor-save-btn"
              onClick={handleSaveImmediate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] border border-[#14532D] text-xs font-black text-[#052E16] cursor-pointer"
            >
              {savedNotice ? (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Salvo!</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar HUD</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Interactive Preview Canvas */}
      <div
        ref={stageRef}
        data-testid="hud-editor-stage"
        className="relative w-full h-48 sm:h-64 lg:h-72 rounded-xl overflow-hidden border-2 border-white/15 bg-gradient-to-b from-[#2A6DB8] via-[#6AAEE0] to-[#3B5F39] shadow-inner select-none touch-none"
      >
        {/* Horizon & Center Safe Grid Guides */}
        <div
          className="absolute inset-x-0 top-1/2 border-t border-dashed border-white/25 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute inset-y-0 left-1/2 border-l border-dashed border-white/25 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute top-2.5 left-2.5 px-2 py-1 rounded bg-[#162230]/85 border border-[#EAB308]/60 text-[10px] font-bold text-[#FDE68A] pointer-events-none"
          aria-hidden="true"
        >
          {editState === 'flying'
            ? 'Prévia: Pipa no Alto (toque ou arraste)'
            : 'Prévia: Sem Pipa no Alto (toque ou arraste)'}
        </div>

        {renderStageWidgets(stageSize.width, stageSize.height, false)}
      </div>

      {/* Selected Widget Controls */}
      {renderInspectorBar(false)}

      {/* Optional Full-Screen Interactive HUD Editor Overlay */}
      {fullScreenEdit && (
        <div
          data-testid="hud-editor-fullscreen-overlay"
          className="fixed inset-0 z-50 bg-gradient-to-b from-[#164173]/95 via-[#285E8F]/92 to-[#203824]/95 backdrop-blur-sm select-none touch-none safe-area-pad"
        >
          <div ref={fullStageRef} className="relative w-full h-full">
            {/* Center Floating Inspector Toolbar */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,640px)] rounded-xl bg-[#0D131D]/95 border-2 border-[#FACC15]/70 p-2.5 shadow-2xl space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-[#161E2B] p-0.5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setEditState('stowed')}
                    className={`px-2.5 py-1 rounded text-[11px] font-black cursor-pointer ${
                      editState === 'stowed'
                        ? 'bg-[#FACC15] text-[#0E1218]'
                        : 'text-[#CBD5E1]'
                    }`}
                  >
                    Sem Pipa
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditState('flying')}
                    className={`px-2.5 py-1 rounded text-[11px] font-black cursor-pointer ${
                      editState === 'flying'
                        ? 'bg-[#38BDF8] text-[#051B29]'
                        : 'text-[#CBD5E1]'
                    }`}
                  >
                    Pipa no Alto
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRestoreCurrentState}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#202632] hover:bg-[#2C3545] border border-white/15 text-[11px] font-bold text-[#E2E8F0] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restaurar</span>
                  </button>
                  <button
                    type="button"
                    data-testid="hud-editor-fullscreen-done"
                    onClick={() => {
                      handleSaveImmediate();
                      setFullScreenEdit(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded bg-[#22C55E] hover:bg-[#16A34A] text-[11px] font-black text-[#052E16] cursor-pointer"
                  >
                    <Minimize2 className="w-3 h-3" />
                    <span>Salvar e Sair</span>
                  </button>
                </div>
              </div>

              {renderInspectorBar(true)}
            </div>

            {renderStageWidgets(fullViewport.width, fullViewport.height, true)}
          </div>
        </div>
      )}
    </div>
  );
};
