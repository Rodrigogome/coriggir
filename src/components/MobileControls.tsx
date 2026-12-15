import React, { useEffect, useRef, useState } from 'react';
import type { KiteFlightMode } from '../game/kitePhysics';
import {
  computeMobileHudWidgetRect,
  createDefaultMobileHudConfig,
  getWidgetIdsForHudState,
  type MobileHudConfig,
  type MobileHudStateKey,
  type MobileHudWidgetId,
} from '../game/mobileHudLayout';
import { MobileHudWidgetView } from './MobileHudWidgetView';

interface MobileControlsProps {
  kiteMode: KiteFlightMode;
  canCollect: boolean;
  canLaunchKite?: boolean;
  nearShopCounter: boolean;
  nearF10KiteStall?: boolean;
  nearBikeShopCounter?: boolean;
  nearBambooShopCounter?: boolean;
  nearCarSpawner?: boolean;
  nearPlayerCar?: boolean;
  isDrivingCar?: boolean;
  hasOwnedBike?: boolean;
  isRidingBike?: boolean;
  isPulling?: boolean;
  isSpinning?: boolean;
  mobileSprintActive?: boolean;
  coins?: number;
  mobileHud?: MobileHudConfig;
  equippedBambooName?: string | null;
  equippedMarimbaName?: string | null;
  marimbaPhase?: string;
  nearbyCutKiteName?: string | null;
  nearbyGrabbableLineKiteName?: string | null;
  canTieRecoveredLine?: boolean;
  onMove: (x: number, y: number) => void;
  onSprintToggle?: () => void;
  onLook: (dx: number, dy: number) => void;
  onPinchZoom?: (delta: number) => void;
  onJumpChange: (held: boolean) => void;
  onPullChange: (held: boolean) => void;
  onReelIn: () => void;
  onLetOut?: () => void;
  onDesbique?: () => void;
  onCollectOrLaunch: () => void;
  onGrabTrailingLine?: () => void;
  onGrabPullChange?: (held: boolean) => void;
  onTieRecoveredLine?: () => void;
  onBambooPoke?: () => void;
  onMarimbaPressStart?: () => void;
  onMarimbaPressEnd?: () => void;
  onOpenShop: () => void;
  onToggleCar?: () => void;
  onSwitchCarSeat?: () => void;
  onToggleBikeMount?: () => void;
  onOpenInventory?: () => void;
  onOpenSettings?: () => void;
  onToggleSpin?: () => void;
  onTenteioHoldChange?: (side: -1 | 0 | 1) => void;
}

type ContextualActionSpec =
  | { kind: 'tap'; label: string; testId: string; onTap: () => void }
  | { kind: 'hold_line'; label: string; testId: string }
  | { kind: 'hold_marimba'; label: string; testId: string };

export const MobileControls: React.FC<MobileControlsProps> = ({
  kiteMode,
  canCollect,
  canLaunchKite = false,
  nearShopCounter,
  nearF10KiteStall = false,
  nearBikeShopCounter = false,
  nearBambooShopCounter = false,
  nearCarSpawner = false,
  nearPlayerCar = false,
  isDrivingCar = false,
  hasOwnedBike = false,
  isRidingBike = false,
  isPulling = false,
  isSpinning = false,
  mobileSprintActive = false,
  coins = 0,
  mobileHud,
  equippedBambooName = null,
  equippedMarimbaName = null,
  marimbaPhase = 'idle',
  nearbyCutKiteName = null,
  nearbyGrabbableLineKiteName = null,
  canTieRecoveredLine = false,
  onMove,
  onSprintToggle,
  onLook,
  onPinchZoom,
  onJumpChange,
  onPullChange,
  onReelIn,
  onLetOut,
  onDesbique,
  onCollectOrLaunch,
  onGrabTrailingLine,
  onGrabPullChange,
  onTieRecoveredLine,
  onBambooPoke,
  onMarimbaPressStart,
  onMarimbaPressEnd,
  onOpenShop,
  onToggleCar,
  onSwitchCarSeat,
  onToggleBikeMount,
  onOpenInventory,
  onOpenSettings,
  onToggleSpin,
  onTenteioHoldChange,
}) => {
  const stickRef = useRef<HTMLDivElement>(null);
  const stickTouchId = useRef<number | null>(null);
  const activeLookTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);
  const pullGestureRef = useRef<{
    touchId: number;
    startX: number;
    side: -1 | 0 | 1;
  } | null>(null);
  const reelHoldIntervalRef = useRef<number | null>(null);
  const letOutHoldIntervalRef = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() =>
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 390, height: 844 },
  );

  const stopReelHold = () => {
    if (reelHoldIntervalRef.current !== null) {
      window.clearInterval(reelHoldIntervalRef.current);
      reelHoldIntervalRef.current = null;
    }
  };

  const stopLetOutHold = () => {
    if (letOutHoldIntervalRef.current !== null) {
      window.clearInterval(letOutHoldIntervalRef.current);
      letOutHoldIntervalRef.current = null;
    }
  };

  useEffect(() => {
    const syncViewport = () => {
      setViewport({
        width: window.innerWidth || 390,
        height: window.innerHeight || 844,
      });
    };
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      stopReelHold();
      stopLetOutHold();
    };
  }, []);

  // Automatically clear flight-only holds/intervals if kite lands / is stowed
  useEffect(() => {
    if (kiteMode !== 'flying') {
      stopReelHold();
      stopLetOutHold();
      if (pullGestureRef.current) {
        pullGestureRef.current = null;
        onPullChange(false);
        onTenteioHoldChange?.(0);
      }
    }
  }, [kiteMode, onPullChange, onTenteioHoldChange]);

  const resolvedHud = mobileHud ?? createDefaultMobileHudConfig();
  const hudState: MobileHudStateKey = kiteMode === 'flying' ? 'flying' : 'stowed';
  const activeLayoutMap = resolvedHud[hudState];
  const widgetIds = getWidgetIdsForHudState(hudState);

  const joystickRect = computeMobileHudWidgetRect(
    'joystick',
    activeLayoutMap.joystick,
    viewport.width,
    viewport.height,
    8,
  );
  const maxMoveRadius = Math.max(18, Math.round(joystickRect.width * 0.3));

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxMoveRadius) {
      dx = (dx / dist) * maxMoveRadius;
      dy = (dy / dist) * maxMoveRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onMove(dx / maxMoveRadius, -dy / maxMoveRadius);
  };

  // Resolve a single clean contextual touch interaction ONLY when near an object, location, or active vehicle/tool
  let contextualAction: ContextualActionSpec | null = null;
  if (nearbyCutKiteName) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA PEGAR PIPA',
      testId: 'mobile-interact-cut-kite',
      onTap: onCollectOrLaunch,
    };
  } else if (canTieRecoveredLine && onTieRecoveredLine) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA AMARRAR LINHA',
      testId: 'mobile-tie-line-btn',
      onTap: onTieRecoveredLine,
    };
  } else if (nearbyGrabbableLineKiteName && (onGrabPullChange || onGrabTrailingLine)) {
    contextualAction = {
      kind: 'hold_line',
      label: 'TOQUE PARA PUXAR LINHA',
      testId: 'mobile-grab-line-btn',
    };
  } else if (nearBikeShopCounter) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA BICICLETARIA',
      testId: 'mobile-shop-interact',
      onTap: onOpenShop,
    };
  } else if (nearBambooShopCounter) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA BARRACA DE BAMBU',
      testId: 'mobile-shop-interact',
      onTap: onOpenShop,
    };
  } else if (nearShopCounter || nearF10KiteStall) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA ABRIR LOJA',
      testId: 'mobile-shop-interact',
      onTap: onOpenShop,
    };
  } else if (nearCarSpawner && !isDrivingCar) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA GARAGEM',
      testId: 'mobile-shop-interact',
      onTap: onOpenShop,
    };
  } else if (isDrivingCar && onToggleCar) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA SAIR',
      testId: 'mobile-car-toggle-btn',
      onTap: onToggleCar,
    };
  } else if (nearPlayerCar && onToggleCar) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA ENTRAR',
      testId: 'mobile-car-toggle-btn',
      onTap: onToggleCar,
    };
  } else if (isRidingBike && onToggleBikeMount) {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA DESCER',
      testId: 'mobile-bike-toggle-btn',
      onTap: onToggleBikeMount,
    };
  } else if (equippedBambooName && onBambooPoke && kiteMode !== 'flying') {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA CUTUCAR',
      testId: 'mobile-bamboo-poke-btn',
      onTap: onBambooPoke,
    };
  } else if (
    equippedMarimbaName &&
    onMarimbaPressStart &&
    onMarimbaPressEnd &&
    kiteMode !== 'flying'
  ) {
    const marimbaLabel =
      marimbaPhase === 'charging'
        ? 'SOLTE PARA ARREMESSAR'
        : marimbaPhase === 'flying' ||
            marimbaPhase === 'snagged_target' ||
            marimbaPhase === 'reeling'
          ? 'TOQUE PARA RECOLHER'
          : 'SEGURE PARA ARREMESSAR';
    contextualAction = {
      kind: 'hold_marimba',
      label: marimbaLabel,
      testId: 'mobile-marimba-btn',
    };
  } else if (hasOwnedBike && onToggleBikeMount && !isDrivingCar && kiteMode !== 'flying') {
    contextualAction = {
      kind: 'tap',
      label: 'TOQUE PARA SUBIR NA BIKE',
      testId: 'mobile-bike-toggle-btn',
      onTap: onToggleBikeMount,
    };
  }

  const visualState = {
    kiteMode,
    canCollect,
    isPulling,
    isSpinning,
    isSprintActive: mobileSprintActive,
    coins,
    nearbyCutKiteName,
    interactLabel: contextualAction?.label ?? null,
    knobOffset,
  };

  const renderWidget = (widgetId: MobileHudWidgetId) => {
    // Situational visibility checks
    if (widgetId === 'jump' && (isDrivingCar || isRidingBike)) {
      return null;
    }
    if (
      widgetId === 'kiteAction' &&
      hudState === 'stowed' &&
      !canLaunchKite &&
      !nearbyCutKiteName
    ) {
      return null;
    }
    if (widgetId === 'desbicar' && hudState !== 'flying') {
      return null;
    }
    if (widgetId === 'interact' && !contextualAction) {
      return null;
    }

    const layout = activeLayoutMap[widgetId];
    const rect = computeMobileHudWidgetRect(
      widgetId,
      layout,
      viewport.width,
      viewport.height,
      8,
    );

    const commonPosStyle: React.CSSProperties = {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      opacity: layout.opacity,
    };

    if (widgetId === 'joystick') {
      return (
        <div
          key={widgetId}
          ref={stickRef}
          data-testid="mobile-joystick"
          style={commonPosStyle}
          className="fixed z-10 pointer-events-auto touch-none"
          onTouchStart={(e) => {
            e.stopPropagation();
            if (stickTouchId.current !== null) return;
            const t = e.changedTouches[0];
            stickTouchId.current = t.identifier;
            updateStick(t.clientX, t.clientY);
          }}
          onTouchMove={(e) => {
            e.stopPropagation();
            for (let i = 0; i < e.changedTouches.length; i++) {
              const t = e.changedTouches[i];
              if (t.identifier === stickTouchId.current) {
                updateStick(t.clientX, t.clientY);
                break;
              }
            }
          }}
          onTouchEnd={(e) => {
            e.stopPropagation();
            for (let i = 0; i < e.changedTouches.length; i++) {
              if (e.changedTouches[i].identifier === stickTouchId.current) {
                stickTouchId.current = null;
                setKnobOffset({ x: 0, y: 0 });
                onMove(0, 0);
              }
            }
          }}
          onTouchCancel={() => {
            stickTouchId.current = null;
            setKnobOffset({ x: 0, y: 0 });
            onMove(0, 0);
          }}
        >
          <MobileHudWidgetView
            widgetId="joystick"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </div>
      );
    }

    if (widgetId === 'money') {
      return (
        <div
          key={widgetId}
          data-testid="mobile-money"
          style={commonPosStyle}
          className="fixed z-10 pointer-events-none select-none"
        >
          <MobileHudWidgetView
            widgetId="money"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </div>
      );
    }

    if (widgetId === 'sprint') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-sprint"
          aria-label="Correr"
          aria-pressed={mobileSprintActive}
          style={commonPosStyle}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onSprintToggle?.();
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="sprint"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'jump') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-jump"
          aria-label="Pular"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onJumpChange(true);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onJumpChange(false);
          }}
          onTouchCancel={() => onJumpChange(false)}
          onClick={(e) => {
            e.stopPropagation();
            onJumpChange(true);
            window.setTimeout(() => onJumpChange(false), 100);
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="jump"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'inventory') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-inventory-btn"
          aria-label="Abrir Inventário"
          style={commonPosStyle}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onOpenInventory?.();
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="inventory"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'settings') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-settings-btn"
          aria-label="Abrir Menu e Configurações"
          style={commonPosStyle}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onOpenSettings?.();
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="settings"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'kiteAction') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-collect-launch"
          aria-label={kiteMode === 'flying' ? 'Guardar Pipa' : 'Empinar Pipa'}
          style={commonPosStyle}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onCollectOrLaunch();
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="kiteAction"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'interact' && contextualAction) {
      const action = contextualAction;
      return (
        <React.Fragment key={widgetId}>
          <button
            type="button"
            data-testid={action.testId}
            aria-label={action.label}
            style={commonPosStyle}
            onTouchStart={(e) => {
              e.stopPropagation();
              if (action.kind === 'hold_marimba') {
                e.preventDefault();
                onMarimbaPressStart?.();
              } else if (action.kind === 'hold_line') {
                e.preventDefault();
                onGrabPullChange?.(true);
              }
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              if (action.kind === 'hold_marimba') {
                e.preventDefault();
                onMarimbaPressEnd?.();
              } else if (action.kind === 'hold_line') {
                e.preventDefault();
                onGrabPullChange?.(false);
                if (!onGrabPullChange) onGrabTrailingLine?.();
              }
            }}
            onTouchCancel={() => {
              if (action.kind === 'hold_marimba') onMarimbaPressEnd?.();
              if (action.kind === 'hold_line') onGrabPullChange?.(false);
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
              if (action.kind === 'hold_marimba') onMarimbaPressStart?.();
              if (action.kind === 'hold_line') onGrabPullChange?.(true);
            }}
            onMouseUp={() => {
              if (action.kind === 'hold_marimba') onMarimbaPressEnd?.();
              if (action.kind === 'hold_line') onGrabPullChange?.(false);
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (action.kind === 'tap') {
                action.onTap();
              } else if (action.kind === 'hold_line' && !onGrabPullChange) {
                onGrabTrailingLine?.();
              }
            }}
            className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
          >
            <MobileHudWidgetView
              widgetId="interact"
              widthPx={rect.width}
              heightPx={rect.height}
              state={visualState}
            />
          </button>

          {/* Secondary compact seat-switch button only while actively inside a car */}
          {isDrivingCar && onSwitchCarSeat && (
            <button
              type="button"
              data-testid="mobile-car-seat-btn"
              onTouchStart={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onSwitchCarSeat();
              }}
              style={{
                left: `${rect.left}px`,
                top: `${Math.max(8, rect.top - 38)}px`,
                width: `${rect.width}px`,
              }}
              className="fixed z-10 h-8 rounded-xl bg-white/22 active:bg-white/38 border-[1.5px] border-white/75 backdrop-blur-[3px] text-white font-extrabold text-[10px] tracking-wide uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] pointer-events-auto touch-none cursor-pointer"
            >
              TOQUE PARA TROCAR BANCO
            </button>
          )}
        </React.Fragment>
      );
    }

    if (widgetId === 'pull') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-pull"
          aria-label="Puxar linha (deslize lateralmente para tenteio)"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const t = e.changedTouches[0];
            pullGestureRef.current = {
              touchId: t.identifier,
              startX: t.clientX,
              side: 0,
            };
            onTenteioHoldChange?.(0);
            onPullChange(true);
          }}
          onTouchMove={(e) => {
            const g = pullGestureRef.current;
            if (!g) return;
            e.stopPropagation();
            for (let i = 0; i < e.changedTouches.length; i++) {
              const t = e.changedTouches[i];
              if (t.identifier !== g.touchId) continue;
              const dx = t.clientX - g.startX;
              const nextSide: -1 | 0 | 1 =
                dx < -14 ? -1 : dx > 14 ? 1 : Math.abs(dx) < 8 ? 0 : g.side;
              if (nextSide !== g.side) {
                g.side = nextSide;
                if (nextSide !== 0) {
                  onPullChange(false);
                  onTenteioHoldChange?.(nextSide);
                } else {
                  onTenteioHoldChange?.(0);
                  onPullChange(true);
                }
              }
              break;
            }
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            for (let i = 0; i < e.changedTouches.length; i++) {
              if (
                pullGestureRef.current &&
                e.changedTouches[i].identifier === pullGestureRef.current.touchId
              ) {
                pullGestureRef.current = null;
                onPullChange(false);
                onTenteioHoldChange?.(0);
              }
            }
          }}
          onTouchCancel={() => {
            pullGestureRef.current = null;
            onPullChange(false);
            onTenteioHoldChange?.(0);
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
            onPullChange(true);
          }}
          onMouseUp={() => {
            onPullChange(false);
            onTenteioHoldChange?.(0);
          }}
          onMouseLeave={() => {
            onPullChange(false);
            onTenteioHoldChange?.(0);
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="pull"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'spin') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-spin-toggle"
          aria-label="Girar pipa"
          aria-pressed={isSpinning}
          style={commonPosStyle}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSpin?.();
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="spin"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'desbicar') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-desbicar"
          aria-label="Desbicar pipa"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDesbique?.();
          }}
          onClick={(e) => {
            e.stopPropagation();
            onDesbique?.();
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="desbicar"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'reel') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-reel-in"
          aria-label="Enrolar linha"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onReelIn();
            stopReelHold();
            reelHoldIntervalRef.current = window.setInterval(onReelIn, 90);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            stopReelHold();
          }}
          onTouchCancel={stopReelHold}
          onMouseDown={(e) => {
            e.stopPropagation();
            onReelIn();
            stopReelHold();
            reelHoldIntervalRef.current = window.setInterval(onReelIn, 90);
          }}
          onMouseUp={stopReelHold}
          onMouseLeave={stopReelHold}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="reel"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    // descarregar
    return (
      <button
        key={widgetId}
        type="button"
        data-testid="mobile-descarregar"
        aria-label="Descarregar linha"
        style={commonPosStyle}
        onTouchStart={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onLetOut?.();
          stopLetOutHold();
          letOutHoldIntervalRef.current = window.setInterval(() => onLetOut?.(), 90);
        }}
        onTouchEnd={(e) => {
          e.preventDefault();
          e.stopPropagation();
          stopLetOutHold();
        }}
        onTouchCancel={stopLetOutHold}
        onMouseDown={(e) => {
          e.stopPropagation();
          onLetOut?.();
          stopLetOutHold();
          letOutHoldIntervalRef.current = window.setInterval(() => onLetOut?.(), 90);
        }}
        onMouseUp={stopLetOutHold}
        onMouseLeave={stopLetOutHold}
        className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
      >
        <MobileHudWidgetView
          widgetId="descarregar"
          widthPx={rect.width}
          heightPx={rect.height}
          state={visualState}
        />
      </button>
    );
  };

  return (
    <div
      data-testid="mobile-controls"
      data-hud-state={hudState}
      className="fixed inset-0 z-15 pointer-events-none select-none"
    >
      {/* Full-viewport Touch-Drag Camera Look + 2-Finger Pinch Zoom behind customizable controls */}
      <div
        className="fixed inset-0 z-0 pointer-events-auto touch-none"
        onTouchStart={(e) => {
          const map = activeLookTouchesRef.current;
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            map.set(t.identifier, { x: t.clientX, y: t.clientY });
          }
          if (map.size >= 2) {
            const pts = Array.from(map.values());
            lastPinchDistRef.current = Math.hypot(
              pts[1].x - pts[0].x,
              pts[1].y - pts[0].y,
            );
          } else {
            lastPinchDistRef.current = null;
          }
        }}
        onTouchMove={(e) => {
          const map = activeLookTouchesRef.current;
          if (map.size === 1) {
            for (let i = 0; i < e.changedTouches.length; i++) {
              const t = e.changedTouches[i];
              const prev = map.get(t.identifier);
              if (prev) {
                const dx = t.clientX - prev.x;
                const dy = t.clientY - prev.y;
                map.set(t.identifier, { x: t.clientX, y: t.clientY });
                onLook(dx, dy);
              }
            }
            return;
          }
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (map.has(t.identifier)) {
              map.set(t.identifier, { x: t.clientX, y: t.clientY });
            }
          }
          if (map.size >= 2) {
            const pts = Array.from(map.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            if (lastPinchDistRef.current !== null && onPinchZoom) {
              const delta = dist - lastPinchDistRef.current;
              if (Math.abs(delta) > 0.5) {
                onPinchZoom(delta * 0.05);
              }
            }
            lastPinchDistRef.current = dist;
          }
        }}
        onTouchEnd={(e) => {
          const map = activeLookTouchesRef.current;
          for (let i = 0; i < e.changedTouches.length; i++) {
            map.delete(e.changedTouches[i].identifier);
          }
          if (map.size < 2) {
            lastPinchDistRef.current = null;
          }
        }}
        onTouchCancel={() => {
          activeLookTouchesRef.current.clear();
          lastPinchDistRef.current = null;
        }}
      />

      {/* Customizable HUD Controls for Active State */}
      {widgetIds.map((widgetId) => renderWidget(widgetId))}
    </div>
  );
};
