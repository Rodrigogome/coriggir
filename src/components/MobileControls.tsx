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
  nearShopCounter: boolean;
  nearF10KiteStall?: boolean;
  nearBikeShopCounter?: boolean;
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
  onWalkChange?: (held: boolean) => void;
  onSprintToggle?: () => void;
  onLook: (dx: number, dy: number) => void;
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
  onZoomInChange?: (held: boolean) => void;
  onZoomOutChange?: (held: boolean) => void;
  onTenteioHoldChange?: (side: -1 | 0 | 1) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  kiteMode,
  canCollect,
  nearShopCounter,
  nearF10KiteStall = false,
  nearBikeShopCounter = false,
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
  onWalkChange,
  onSprintToggle,
  onLook,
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
  onZoomInChange,
  onZoomOutChange,
  onTenteioHoldChange,
}) => {
  const stickRef = useRef<HTMLDivElement>(null);
  const stickTouchId = useRef<number | null>(null);
  const lookTouchId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const reelHoldIntervalRef = useRef<number | null>(null);
  const letOutHoldIntervalRef = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [walkHeld, setWalkHeld] = useState(false);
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

  // Automatically clear flight-only intervals if kite lands / is stowed
  useEffect(() => {
    if (kiteMode !== 'flying') {
      stopReelHold();
      stopLetOutHold();
    }
  }, [kiteMode]);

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

  const visualState = {
    kiteMode,
    canCollect,
    isPulling,
    isSpinning,
    isSprintActive: mobileSprintActive,
    isWalkHeld: walkHeld,
    coins,
    nearbyCutKiteName,
    knobOffset,
  };

  const renderWidget = (widgetId: MobileHudWidgetId) => {
    // Desbicar starts hidden and appears ONLY when Girar is active while flying
    if (widgetId === 'desbicar' && (hudState !== 'flying' || !isSpinning)) {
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

    if (widgetId === 'walk') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-walk"
          aria-label="Andar"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setWalkHeld(true);
            onWalkChange?.(true);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setWalkHeld(false);
            onWalkChange?.(false);
          }}
          onTouchCancel={() => {
            setWalkHeld(false);
            onWalkChange?.(false);
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
            setWalkHeld(true);
            onWalkChange?.(true);
          }}
          onMouseUp={() => {
            setWalkHeld(false);
            onWalkChange?.(false);
          }}
          onMouseLeave={() => {
            if (walkHeld) {
              setWalkHeld(false);
              onWalkChange?.(false);
            }
          }}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="walk"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'sprint') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-sprint"
          aria-label="Correr mais rápido"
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
          aria-label="Abrir Configurações"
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

    if (widgetId === 'pull') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-pull"
          aria-label="Puxar linha"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPullChange(true);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPullChange(false);
          }}
          onTouchCancel={() => onPullChange(false)}
          onMouseDown={(e) => {
            e.stopPropagation();
            onPullChange(true);
          }}
          onMouseUp={() => onPullChange(false)}
          onMouseLeave={() => onPullChange(false)}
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

    if (widgetId === 'zoomIn') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-zoom-in"
          aria-label="Aproximar Zoom"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onZoomInChange?.(true);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onZoomInChange?.(false);
          }}
          onTouchCancel={() => onZoomInChange?.(false)}
          onMouseDown={(e) => {
            e.stopPropagation();
            onZoomInChange?.(true);
          }}
          onMouseUp={() => onZoomInChange?.(false)}
          onMouseLeave={() => onZoomInChange?.(false)}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="zoomIn"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'zoomOut') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-zoom-out"
          aria-label="Afastar Zoom"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onZoomOutChange?.(true);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onZoomOutChange?.(false);
          }}
          onTouchCancel={() => onZoomOutChange?.(false)}
          onMouseDown={(e) => {
            e.stopPropagation();
            onZoomOutChange?.(true);
          }}
          onMouseUp={() => onZoomOutChange?.(false)}
          onMouseLeave={() => onZoomOutChange?.(false)}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="zoomOut"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'tenteioLeft') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-tenteio-left"
          aria-label="Tenteio para esquerda"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onTenteioHoldChange?.(-1);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onTenteioHoldChange?.(0);
          }}
          onTouchCancel={() => onTenteioHoldChange?.(0)}
          onMouseDown={(e) => {
            e.stopPropagation();
            onTenteioHoldChange?.(-1);
          }}
          onMouseUp={() => onTenteioHoldChange?.(0)}
          onMouseLeave={() => onTenteioHoldChange?.(0)}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="tenteioLeft"
            widthPx={rect.width}
            heightPx={rect.height}
            state={visualState}
          />
        </button>
      );
    }

    if (widgetId === 'tenteioRight') {
      return (
        <button
          key={widgetId}
          type="button"
          data-testid="mobile-tenteio-right"
          aria-label="Tenteio para direita"
          style={commonPosStyle}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onTenteioHoldChange?.(1);
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onTenteioHoldChange?.(0);
          }}
          onTouchCancel={() => onTenteioHoldChange?.(0)}
          onMouseDown={(e) => {
            e.stopPropagation();
            onTenteioHoldChange?.(1);
          }}
          onMouseUp={() => onTenteioHoldChange?.(0)}
          onMouseLeave={() => onTenteioHoldChange?.(0)}
          className="fixed z-10 pointer-events-auto touch-none cursor-pointer"
        >
          <MobileHudWidgetView
            widgetId="tenteioRight"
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
      {/* Full-viewport Touch-Drag Camera Look Zone behind customizable controls */}
      <div
        className="fixed inset-0 z-0 pointer-events-auto touch-none"
        onTouchStart={(e) => {
          if (lookTouchId.current !== null) return;
          const t = e.changedTouches[0];
          lookTouchId.current = t.identifier;
          lastLookPos.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchMove={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === lookTouchId.current) {
              const dx = t.clientX - lastLookPos.current.x;
              const dy = t.clientY - lastLookPos.current.y;
              lastLookPos.current = { x: t.clientX, y: t.clientY };
              onLook(dx, dy);
              break;
            }
          }
        }}
        onTouchEnd={(e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === lookTouchId.current) {
              lookTouchId.current = null;
            }
          }
        }}
        onTouchCancel={() => {
          lookTouchId.current = null;
        }}
      />

      {/* Contextual Action Dock (shops, vehicles, marimba, bamboo, loose lines) */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 z-10 flex flex-wrap items-center justify-center gap-1.5 pointer-events-auto ${
          viewport.width >= viewport.height
            ? kiteMode === 'flying'
              ? 'bottom-[68px] max-w-[180px]'
              : 'bottom-3 max-w-[230px]'
            : 'top-[224px] max-w-[300px]'
        }`}
      >
        {equippedMarimbaName &&
          onMarimbaPressStart &&
          onMarimbaPressEnd &&
          kiteMode !== 'flying' &&
          !isRidingBike &&
          !isDrivingCar && (
            <button
              type="button"
              data-testid="mobile-marimba-btn"
              onTouchStart={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onMarimbaPressStart();
              }}
              onTouchEnd={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onMarimbaPressEnd();
              }}
              onTouchCancel={onMarimbaPressEnd}
              onMouseDown={onMarimbaPressStart}
              onMouseUp={onMarimbaPressEnd}
              className="px-3 h-9 rounded-lg bg-[#F59E0B] active:bg-[#FBBF24] border-2 border-[#131E29] text-[#131E29] font-black text-[11px] tracking-wide shadow-md touch-none cursor-pointer"
            >
              {marimbaPhase === 'charging'
                ? 'SOLTAR MARIMBA!'
                : marimbaPhase === 'flying' ||
                    marimbaPhase === 'snagged_target' ||
                    marimbaPhase === 'reeling'
                  ? 'RECOLHER MARIMBA'
                  : 'ARREMESSAR MARIMBA'}
            </button>
          )}
        {equippedBambooName && onBambooPoke && kiteMode !== 'flying' && !isRidingBike && (
          <button
            type="button"
            data-testid="mobile-bamboo-poke-btn"
            onClick={onBambooPoke}
            className="px-3 h-9 rounded-lg bg-[#65A30D] active:bg-[#84CC16] border-2 border-[#131E29] text-[#052E16] font-black text-[11px] tracking-wide shadow-md touch-none cursor-pointer"
          >
            CUTUCAR BAMBU
          </button>
        )}
        {(nearbyGrabbableLineKiteName || canTieRecoveredLine) && (onGrabPullChange || onGrabTrailingLine) && (
          <button
            type="button"
            data-testid="mobile-grab-line-btn"
            onClick={() => {
              if (!onGrabPullChange) onGrabTrailingLine?.();
            }}
            onPointerDown={() => onGrabPullChange?.(true)}
            onPointerUp={() => onGrabPullChange?.(false)}
            onPointerCancel={() => onGrabPullChange?.(false)}
            onPointerLeave={() => onGrabPullChange?.(false)}
            className="px-3 h-9 rounded-lg bg-[#38BDF8] active:bg-[#7DD3FC] border-2 border-[#131E29] text-[#082F49] font-black text-[11px] tracking-wide shadow-md touch-none cursor-pointer"
          >
            PUXAR LINHA
          </button>
        )}
        {canTieRecoveredLine && onTieRecoveredLine && (
          <button
            type="button"
            data-testid="mobile-tie-line-btn"
            onClick={onTieRecoveredLine}
            className="px-3 h-9 rounded-lg bg-[#FACC15] active:bg-[#FDE047] border-2 border-[#131E29] text-[#131E29] font-black text-[11px] tracking-wide shadow-md touch-none cursor-pointer"
          >
            AMARRAR LINHA
          </button>
        )}
        {(nearShopCounter || nearF10KiteStall || nearBikeShopCounter || nearCarSpawner) && (
          <button
            type="button"
            data-testid="mobile-shop-interact"
            onClick={onOpenShop}
            className="px-3 h-9 rounded-lg bg-[#EAB308] active:bg-[#FACC15] border-2 border-[#131E29] text-[#131E29] font-black text-[11px] tracking-wide shadow-md touch-none cursor-pointer"
          >
            {nearBikeShopCounter
              ? 'BICICLETARIA'
              : nearF10KiteStall && !nearShopCounter
                ? 'ABRIR LOJA'
                : nearShopCounter
                  ? 'LOJA'
                  : 'GARAGEM CARRO'}
          </button>
        )}
        {(nearPlayerCar || isDrivingCar) && onToggleCar && (
          <button
            type="button"
            data-testid="mobile-car-toggle-btn"
            onClick={onToggleCar}
            className={`px-3 h-8 rounded-lg border-2 border-[#131E29] font-black text-[10px] tracking-wide shadow-md touch-none cursor-pointer ${
              isDrivingCar ? 'bg-[#EF4444] text-white' : 'bg-[#FACC15] text-[#131E29]'
            }`}
          >
            {isDrivingCar ? 'SAIR DO CARRO' : 'ENTRAR NO CARRO'}
          </button>
        )}
        {isDrivingCar && onSwitchCarSeat && (
          <button
            type="button"
            data-testid="mobile-car-seat-btn"
            onClick={onSwitchCarSeat}
            className="px-3 h-8 rounded-lg bg-[#38BDF8] active:bg-[#7DD3FC] border-2 border-[#131E29] text-[#082F49] font-black text-[10px] tracking-wide shadow-md touch-none cursor-pointer"
          >
            TROCAR BANCO
          </button>
        )}
        {hasOwnedBike && onToggleBikeMount && (
          <button
            type="button"
            data-testid="mobile-bike-toggle-btn"
            onClick={onToggleBikeMount}
            className={`px-3 h-8 rounded-lg border-2 border-[#131E29] font-black text-[10px] tracking-wide shadow-md touch-none cursor-pointer ${
              isRidingBike ? 'bg-[#EF4444] text-white' : 'bg-[#38BDF8] text-[#082F49]'
            }`}
          >
            {isRidingBike ? 'DESCER BIKE' : 'SUBIR NA BIKE'}
          </button>
        )}
      </div>

      {/* Customizable HUD Controls for Active State */}
      {widgetIds.map((widgetId) => renderWidget(widgetId))}
    </div>
  );
};
