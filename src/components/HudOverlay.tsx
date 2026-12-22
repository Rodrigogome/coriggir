import React from 'react';
import { formatKeyCodeLabel } from '../game/gameSettings';
import { formatHintForTouch } from '../game/mobileHudLayout';
import type { GameSettings, HudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  settings: GameSettings;
  isTouchLayout: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onToggleMute: () => void;
  onToggleHelp: () => void;
  onPause: () => void;
  onOpenInventory: () => void;
  onToggleCameraMode?: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  settings,
  isTouchLayout,
  onToggleMute,
  onToggleHelp,
  onPause,
  onOpenInventory,
  onToggleCameraMode,
}) => {
  const kLaunch = formatKeyCodeLabel(settings.keybinds.launchOrCatch);
  const kReel = formatKeyCodeLabel(settings.keybinds.reelCollect);
  const kInv = formatKeyCodeLabel(settings.keybinds.inventory);
  const kCar = formatKeyCodeLabel(settings.keybinds.carToggle);
  const kBike = formatKeyCodeLabel(settings.keybinds.bikeToggle);
  const kBamboo = formatKeyCodeLabel(settings.keybinds.bambooPoke);
  const kMarimba = formatKeyCodeLabel(settings.keybinds.marimbaUse);
  const kPull = formatKeyCodeLabel(settings.keybinds.pullLine);
  const kZoomIn = formatKeyCodeLabel(settings.keybinds.zoomIn);
  const kZoomOut = formatKeyCodeLabel(settings.keybinds.zoomOut);

  const rawTouchHint = hud.kiteHint ?? hud.forestKiteHint ?? null;
  const formattedTouchHint = rawTouchHint ? formatHintForTouch(rawTouchHint) : null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Center Minimal Reticle */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      >
        <svg width={isTouchLayout ? '10' : '14'} height={isTouchLayout ? '10' : '14'} viewBox="0 0 14 14">
          <circle
            cx="7"
            cy="7"
            r="2.8"
            fill="#FFFBEB"
            fillOpacity={isTouchLayout ? 0.8 : 1}
            stroke="#131E29"
            strokeOpacity={isTouchLayout ? 0.55 : 1}
            strokeWidth="1.4"
          />
        </svg>
      </div>

      {/* Mobile Minimalist Top-Left Telemetry & Active Alerts */}
      {isTouchLayout ? (
        <div
          className="fixed top-2 left-2 z-10 flex flex-col gap-1.5 max-w-[min(56vw,250px)] safe-area-pad pointer-events-none"
          data-testid="hud-location"
          data-near-shop={String(hud.nearShopCounter)}
          data-near-bike-shop={String(hud.nearBikeShopCounter)}
          data-near-bamboo-shop={String(Boolean(hud.nearBambooShopCounter))}
          data-near-car={String(Boolean(hud.nearPlayerCar))}
          data-near-car-spawner={String(Boolean(hud.nearCarSpawner))}
          data-driving-car={String(Boolean(hud.isDrivingCar))}
          data-car-speed={hud.carSpeedKmh ?? 0}
          data-car-seat={hud.carSeatIndex ?? 0}
          data-car-gear={hud.carGear ?? 0}
          data-riding-bike={String(hud.isRidingBike)}
          data-bike-speed={hud.bikeSpeedKmh}
          data-owned-bikes={hud.ownedBikesCount}
          data-bairro-hunters={hud.activeBairroHunters}
          data-favela-hunters={hud.activeFavelaHunters}
          data-bot-line-min={hud.botMaxLineMin}
          data-bot-line-max={hud.botMaxLineMax}
        >
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/18 border border-white/60 backdrop-blur-[3px] text-white shadow-[0_2px_8px_rgba(0,0,0,0.22)]">
            <span className="text-[11px] font-extrabold tracking-wide drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] truncate">
              {hud.zone}
            </span>
            <span className="text-[10px] font-bold text-white/90 tabular-nums shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
              {hud.windSpeedKmh} km/h
            </span>
            {settings.showFps && hud.fps != null && (
              <span
                data-testid="hud-fps"
                className="text-[10px] font-black text-[#FDE047] tabular-nums shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]"
              >
                {hud.fps} FPS
              </span>
            )}
          </div>

          {hud.kiteMode === 'flying' && (
            <div className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-xl bg-white/18 border border-white/55 backdrop-blur-[3px] text-white text-[10px] font-extrabold tabular-nums shadow-[0_2px_8px_rgba(0,0,0,0.2)] drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
              <span>{hud.lineLength.toFixed(0)}m / {hud.maxLineLength.toFixed(0)}m</span>
              <span>·</span>
              <span
                className={
                  hud.tensionPct >= 75
                    ? 'text-[#FCA5A5]'
                    : hud.tensionPct >= 45
                      ? 'text-[#FDE047]'
                      : 'text-[#86EFAC]'
                }
              >
                Tensão {hud.tensionPct}%
              </span>
            </div>
          )}

          {hud.isDrivingCar && (
            <div
              data-testid="hud-car-status"
              className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-xl bg-white/20 border border-white/60 backdrop-blur-[3px] text-white text-[10px] font-extrabold tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
            >
              <span>{hud.carGear === -1 ? 'R' : hud.carGear === 0 ? 'N' : `${hud.carGear}ª`}</span>
              <span>{Math.round(hud.carSpeedKmh ?? 0)} km/h</span>
              <span>· {hud.carSeatName ?? 'Motorista'}</span>
            </div>
          )}

          {hud.isRidingBike && (
            <div
              data-testid="hud-bike-status"
              className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded-xl bg-white/20 border border-white/60 backdrop-blur-[3px] text-white text-[10px] font-extrabold tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
            >
              <span>{hud.equippedBikeName ?? 'Bike'} · {hud.bikeSpeedKmh.toFixed(0)} km/h</span>
            </div>
          )}

          {hud.cruzoActive && (
            <div
              data-testid="hud-cruzo"
              className="px-2.5 py-1 rounded-xl bg-[#0F172A]/65 border border-[#FB923C]/80 backdrop-blur-[3px]"
            >
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#FDBA74]">
                <span className="truncate">CRUZO · {hud.cruzoBotName ?? 'Pipeiro'}</span>
                <span className="tabular-nums ml-1.5">{hud.cruzoProgressPct}%</span>
              </div>
              <div className="mt-1 h-1 w-full rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-[#FB923C] transition-[width] duration-75"
                  style={{ width: `${hud.cruzoProgressPct}%` }}
                />
              </div>
            </div>
          )}

          {hud.rabiolaSnagActive && (
            <div
              data-testid="hud-rabiola-snag"
              data-aparo-count={hud.aparoHookedCount ?? 1}
              data-slice-pct={hud.aparoSlicePct ?? 0}
              className="px-2.5 py-1 rounded-xl bg-[#0F172A]/65 border border-[#38BDF8]/80 backdrop-blur-[3px]"
            >
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#BAE6FD]">
                <span className="truncate">
                  {hud.rabiolaSnagMode === 'cut_voada'
                    ? `APARADA · ${hud.rabiolaSnagTargetName ?? 'PIPA'}`
                    : `RABIOLA PRESA · ${hud.rabiolaSnagTargetName ?? 'BOT'}`}
                </span>
                <span className="tabular-nums ml-1.5">
                  {hud.rabiolaSnagMode === 'cut_voada' ? `${hud.rabiolaSnagProgressPct}%` : 'PRESA'}
                </span>
              </div>
              {hud.rabiolaSnagMode === 'cut_voada' && (
                <div className="mt-1 h-1 w-full rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full bg-[#38BDF8] transition-[width] duration-75"
                    style={{ width: `${hud.rabiolaSnagProgressPct}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {hud.bambooTouchingKiteName && (
            <div
              data-testid="hud-bamboo-untangle"
              className="px-2.5 py-1 rounded-xl bg-[#0F172A]/65 border border-[#A3E635]/80 backdrop-blur-[3px]"
            >
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#BEF264]">
                <span className="truncate">Desenroscando · {hud.bambooTouchingKiteName}</span>
                <span className="tabular-nums ml-1.5">{hud.bambooUntanglePct ?? 0}%</span>
              </div>
              <div className="mt-1 h-1 w-full rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-[#A3E635] transition-[width] duration-75"
                  style={{ width: `${hud.bambooUntanglePct ?? 0}%` }}
                />
              </div>
            </div>
          )}

          {formattedTouchHint && (
            <div className="px-2.5 py-1 rounded-xl bg-[#0F172A]/55 border border-white/40 backdrop-blur-[2px] text-[10px] font-bold text-[#FEF08A] leading-snug">
              {formattedTouchHint}
            </div>
          )}
        </div>
      ) : (
        /* Desktop Top Perimeter Clusters (Untouched PC HUD) */
        <div className="flex items-start justify-between gap-2 p-3 sm:p-5">
          {/* Top-Left World-Matched Location & Compass Badge */}
          <div
            className="max-w-[calc(100vw-196px)] sm:max-w-xs px-2.5 sm:px-3.5 py-2 rounded-lg bg-[#162230]/90 border-2 border-[#EAB308]/80 shadow-[0_4px_14px_rgba(0,0,0,0.35)] text-[#FFFBEB]"
            data-testid="hud-location"
            data-near-shop={String(hud.nearShopCounter)}
            data-near-bike-shop={String(hud.nearBikeShopCounter)}
            data-near-bamboo-shop={String(Boolean(hud.nearBambooShopCounter))}
            data-near-car={String(Boolean(hud.nearPlayerCar))}
            data-near-car-spawner={String(Boolean(hud.nearCarSpawner))}
            data-driving-car={String(Boolean(hud.isDrivingCar))}
            data-car-speed={hud.carSpeedKmh ?? 0}
            data-car-seat={hud.carSeatIndex ?? 0}
            data-car-gear={hud.carGear ?? 0}
            data-riding-bike={String(hud.isRidingBike)}
            data-bike-speed={hud.bikeSpeedKmh}
            data-owned-bikes={hud.ownedBikesCount}
            data-bairro-hunters={hud.activeBairroHunters}
            data-favela-hunters={hud.activeFavelaHunters}
            data-bot-line-min={hud.botMaxLineMin}
            data-bot-line-max={hud.botMaxLineMax}
          >
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <span className="shrink-0 inline-flex items-center justify-center w-7 h-7 text-xs rounded bg-[#EAB308] text-[#131E29] font-black tabular-nums border border-[#131E29]">
                {hud.compassLabel}
              </span>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-sm font-extrabold tracking-wide leading-tight truncate">
                  {hud.zone}
                </div>
                <div className="text-[10px] sm:text-[11px] font-semibold text-[#FDE68A] tabular-nums leading-tight mt-0.5 truncate">
                  Rumo {hud.compassDeg}° · Alt {hud.altitude}m
                  {hud.isSprinting ? ' · Correndo' : ''}
                </div>
              </div>
            </div>
          </div>

          {/* Top-Right Balance + FPS (if enabled) + Compact Utility Icon Buttons */}
          <div className="flex items-center gap-2 pointer-events-auto">
            {settings.showFps && hud.fps != null && (
              <div
                data-testid="hud-fps"
                className="h-10 px-2.5 text-xs rounded-lg bg-[#162230]/90 border-2 border-[#FACC15]/70 text-[#FACC15] flex items-center shadow-[0_4px_10px_rgba(0,0,0,0.3)] font-black tabular-nums"
              >
                {hud.fps} FPS
              </div>
            )}

            <div
              data-testid="hud-coins"
              className="h-10 px-3 rounded-lg bg-[#11241E]/95 border-2 border-[#22C55E]/80 text-[#4ADE80] flex items-center gap-1.5 shadow-[0_4px_10px_rgba(0,0,0,0.3)] text-xs sm:text-sm font-black tabular-nums"
            >
              <span>R$ {hud.coins}</span>
            </div>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-inventory-btn"
              aria-label={`Abrir inventário (${kInv})`}
              title={`Inventário (${kInv})`}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenInventory();
              }}
              className="h-10 px-2.5 rounded-lg bg-[#162230]/90 hover:bg-[#1E2F42] border-2 border-[#38BDF8]/80 text-[#BAE6FD] flex items-center gap-1.5 shadow-[0_4px_10px_rgba(0,0,0,0.3)] cursor-pointer text-xs font-black"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                <path d="M9 6V5a3 3 0 0 1 6 0v1" />
                <rect x="5" y="6" width="14" height="15" rx="4" />
                <rect x="8" y="12" width="8" height="6" rx="1.5" />
              </svg>
              <span className="hidden sm:inline">[{kInv}]</span>
            </button>

            {onToggleCameraMode && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-camera-btn"
                data-camera-mode={hud.cameraMode ?? 'first_person'}
                aria-label="Alternar câmera (C)"
                title="Alternar câmera 1ª / 3ª / Pipa (C)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCameraMode();
                }}
                className={`h-10 px-2.5 text-xs rounded-lg border-2 flex items-center gap-1.5 shadow-[0_4px_10px_rgba(0,0,0,0.3)] cursor-pointer font-black ${
                  hud.cameraMode === 'kite_cam'
                    ? 'bg-[#2C1842]/95 hover:bg-[#3B2158] border-[#C084FC] text-[#E9D5FF]'
                    : hud.cameraMode === 'third_person'
                      ? 'bg-[#0F2A3A]/95 hover:bg-[#173A4F] border-[#38BDF8] text-[#7DD3FC]'
                      : 'bg-[#162230]/90 hover:bg-[#1E2F42] border-[#E2E8F0]/40 text-[#FFFBEB]'
                }`}
              >
                <span>
                  {hud.cameraMode === 'kite_cam'
                    ? 'Pipa'
                    : hud.cameraMode === 'third_person'
                      ? '3ª'
                      : '1ª'}
                </span>
                <span className="hidden sm:inline text-[10px] opacity-80">[C]</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar som'}
              title={settings.muted ? 'Ativar som (M)' : 'Silenciar (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-10 h-10 rounded-lg bg-[#162230]/90 hover:bg-[#1E2F42] border-2 border-[#E2E8F0]/40 text-[#FFFBEB] flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.3)] cursor-pointer"
            >
              {settings.muted ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Mostrar controles"
              title="Controles"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleHelp();
              }}
              className="w-10 h-10 text-sm rounded-lg bg-[#162230]/90 hover:bg-[#1E2F42] border-2 border-[#E2E8F0]/40 text-[#FFFBEB] font-black flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.3)] cursor-pointer"
            >
              ?
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pausar jogo"
              title="Pausar (Esc / P)"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-10 h-10 rounded-lg bg-[#162230]/90 hover:bg-[#1E2F42] border-2 border-[#EAB308]/80 text-[#FACC15] flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.3)] cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Cut Reward Banner (+ R$ 1 .. R$ 100) */}
      {hud.cutRewardMessage && hud.cutRewardCoins != null && (
        <div
          data-testid="hud-cut-reward"
          className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#0F2A1F]/95 border-2 border-[#4ADE80] shadow-[0_8px_24px_rgba(34,197,94,0.35)] text-center"
        >
          <div className="text-xs sm:text-sm font-black uppercase tracking-wider text-[#4ADE80]">
            Pipa Cortada! + R$ {hud.cutRewardCoins}
          </div>
          <div className="text-[11px] font-bold text-[#DCFCE7]">
            {hud.cutRewardMessage}
          </div>
        </div>
      )}

      {!isTouchLayout && (
        <>
          {/* Collapsible Controls Card (only when user toggles '?') */}
          {settings.showHelp && (
            <div className="fixed top-16 sm:top-18 right-3 sm:right-5 w-72 p-3.5 rounded-lg bg-[#162230]/95 border-2 border-[#EAB308]/80 text-[#FFFBEB] text-xs shadow-[0_8px_20px_rgba(0,0,0,0.45)] pointer-events-auto">
              <div className="font-black text-[#FACC15] uppercase tracking-wider mb-2">
                Controles
              </div>
              <ul className="space-y-1 text-[#E2E8F0]">
                <li><strong className="text-white">WASD / Setas:</strong> Andar · <strong className="text-white">Shift:</strong> Correr</li>
                <li><strong className="text-white">Espaço:</strong> Pular · <strong className="text-white">Mouse:</strong> Olhar 360°</li>
                <li><strong className="text-white">Botão Esq. (Solto):</strong> Desbique</li>
                <li><strong className="text-white">Botão Esq. (Segurar):</strong> Puxão (trava mira)</li>
                <li><strong className="text-white">Botão Dir. (1 Clique):</strong> Girar / Parar Pipa</li>
                <li><strong className="text-white">Tecla {kZoomIn} / {kZoomOut}:</strong> Aumentar / Diminuir Zoom (até 20x)</li>
                <li><strong className="text-white">Segurar {kReel}:</strong> Recolher Linha · <strong className="text-white">Scroll ↑:</strong> Dar Linha</li>
                <li><strong className="text-white">Tecla {kInv}:</strong> Abrir / Fechar Inventário</li>
                <li><strong className="text-white">{kLaunch}:</strong> Lançar Pipa Equipada · <strong className="text-white">{kReel} (Perto):</strong> Pegar Pipa</li>
                <li><strong className="text-white">K:</strong> Soltar Pipa (recolher linha)</li>
                <li><strong className="text-white">G (Loja / Bike / Barraca / Garagem):</strong> Comprar ou Spawnar Carro</li>
                <li><strong className="text-white">Tecla {kCar}:</strong> Entrar / Sair do Carro · <strong className="text-white">G / 1-4:</strong> Trocar Banco</li>
                <li><strong className="text-white">Teclas 1 / 2 / 3 (a pé):</strong> Equipar Bambu · <strong className="text-white">{kBamboo} / Clique:</strong> Cutucar galhos</li>
                <li><strong className="text-white">Tecla {kMarimba} / Clique (a pé):</strong> Arremessar e recolher Marimba</li>
                <li><strong className="text-white">{kPull} (Pipa Voada):</strong> Pegar linha caída</li>
                <li><strong className="text-white">B (com linha pega):</strong> Amarrar na carretilha</li>
                <li><strong className="text-white">Tecla {kBike}:</strong> Subir / Descer da Bicicleta</li>
                <li><strong className="text-white">Tecla C:</strong> Alternar 1ª / 3ª / Câmera da Pipa</li>
                <li><strong className="text-white">Esc / P:</strong> Pausar · <strong className="text-white">M:</strong> Som</li>
              </ul>
            </div>
          )}

          {/* World-Matched Kite Telemetry Readout (Desktop) */}
          <div
            data-testid="hud-kite"
            data-kite-mode={hud.kiteMode}
            data-equipped-kite={(hud.isHoldingRecoveredLine ? hud.recoveredKiteModelId : hud.equippedKiteModelId) ?? 'none'}
            data-rabiola-meters={hud.equippedRabiolaMeters}
            data-kite-pulling={String(hud.isPulling)}
            data-kite-spinning={String(hud.isSpinning)}
            data-kite-desbique={String(hud.desbiqueActive)}
            data-kite-bico-deg={hud.bicoAngleDeg}
            data-kite-slack={hud.lineSlackM}
            data-kite-tension={hud.tensionPct}
            data-zooming={String(hud.isZooming)}
            data-zoom-mult={hud.zoomMultiplier ?? 1}
            data-rig-palm-deg={hud.rigPalmRollDeg}
            data-rig-cupped={hud.rigCupped}
            data-rig-zoom-drop={hud.rigZoomDropY}
            data-rig-reel-blend={hud.rigReelBlend}
            data-cruzo-active={String(hud.cruzoActive)}
            data-cruzo-progress={hud.cruzoProgressPct}
            data-rabiola-snag-active={String(hud.rabiolaSnagActive)}
            data-rabiola-snag-mode={hud.rabiolaSnagMode ?? ''}
            data-rabiola-snag-progress={hud.rabiolaSnagProgressPct}
            data-bots-flying={hud.botsFlyingCount}
            data-cut-kites={hud.cutKitesCount}
            data-nearby-cut-kite={hud.nearbyCutKiteName ?? ''}
            data-nearby-grabbable-line={hud.nearbyGrabbableLineKiteName ?? ''}
            data-holding-recovered-line={String(hud.isHoldingRecoveredLine)}
            data-recovered-tied={String(Boolean(hud.recoveredLineTied))}
            data-tying-knot={String(Boolean(hud.isTyingKnot))}
            data-line-segments={hud.lineSegments?.length ?? 0}
            data-max-line-length={hud.maxLineLength}
            data-spooled-remaining={hud.spooledLineRemainingMeters ?? hud.maxLineLength}
            data-equipped-bamboo={hud.equippedBambooId ?? ''}
            data-bamboo-untangle={hud.bambooUntanglePct ?? 0}
            data-bamboo-blocked={hud.bambooBlockedKind ?? ''}
            data-recovered-forest-kites={hud.recoveredForestKitesCount ?? 0}
            data-equipped-marimba={hud.equippedMarimbaName ?? ''}
            data-marimba-phase={hud.marimbaPhase ?? 'idle'}
            data-marimba-deployed={hud.marimbaDeployedM ?? 0}
            className="fixed top-[74px] left-3 px-3 py-2 rounded-lg bg-[#162230]/90 border-2 border-[#EAB308]/80 shadow-[0_6px_16px_rgba(0,0,0,0.38)] text-[#FFFBEB] w-[272px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <svg width="15" height="15" viewBox="0 0 24 24" className="shrink-0" aria-hidden="true">
                  <path
                    d="M 3 6 Q 12 4 21 6 L 19 11.5 L 12 23 L 5 11.5 Z"
                    fill={
                      !(hud.isHoldingRecoveredLine ? hud.recoveredKiteName : hud.equippedKiteName)
                        ? '#475569'
                        : hud.kiteMode === 'flying'
                        ? '#FACC15'
                        : hud.kiteMode === 'lost'
                        ? '#EF4444'
                        : '#38BDF8'
                    }
                    stroke="#0F172A"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <line x1="12" y1="1.5" x2="12" y2="23" stroke="#0F172A" strokeWidth="1.5" />
                  <path d="M 3 6 Q 12 4 21 6" fill="none" stroke="#0F172A" strokeWidth="1.4" />
                  <path d="M 5 11.5 Q 12 9.5 19 11.5" fill="none" stroke="#0F172A" strokeWidth="1.3" />
                </svg>
                <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wide text-[#FACC15] truncate">
                  {hud.isHoldingRecoveredLine
                    ? (hud.recoveredKiteName ?? 'Pipa Voada')
                    : !hud.equippedKiteName
                    ? 'Sem Pipa Equipada'
                    : hud.kiteMode === 'lost'
                    ? 'Pipa Perdida'
                    : hud.equippedKiteName}
                </span>
              </div>
              <span className="text-[10px] sm:text-[11px] font-bold text-[#BAE6FD] tabular-nums whitespace-nowrap">
                Vento {hud.windSpeedKmh} km/h
              </span>
            </div>

            <div className="mt-1.5 flex items-baseline justify-between text-xs tabular-nums">
              <span className="font-bold text-[#FFFBEB]">
                Linha{' '}
                <strong className="text-sm text-[#FDE68A]">
                  {hud.lineLength.toFixed(1)}m
                </strong>
                <span className="text-[11px] font-semibold text-[#94A3B8]">
                  {' '}
                  / {hud.maxLineLength.toFixed(1)}m
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#CBD5E1]">
                {hud.isHoldingRecoveredLine || hud.equippedKiteName
                  ? hud.equippedHasRabiola
                    ? `Rabiola ${hud.equippedRabiolaMeters}m`
                    : 'Sem rabiola'
                  : `Alt ${hud.kiteMode === 'flying' ? `${hud.kiteAltitude}m` : '—'}`}
              </span>
            </div>

            <div className="mt-0.5 flex items-center justify-between text-[10px] font-bold tabular-nums">
              <span className="text-[#94A3B8]">No carretel</span>
              <span
                data-testid="hud-spool-stock"
                className={
                  hud.lineStockDepleted
                    ? 'text-[#FCA5A5]'
                    : (hud.spooledLineRemainingMeters ?? hud.maxLineLength) <= 25
                    ? 'text-[#FDE047]'
                    : 'text-[#86EFAC]'
                }
              >
                {(hud.spooledLineRemainingMeters ?? hud.maxLineLength).toFixed(1)}m restantes
                {hud.lineStockDepleted ? ' (Vazia)' : ''}
              </span>
            </div>

            {/* Multi-color Spool / Tied Line Segments Indicator */}
            {((hud.lineSegments && hud.lineSegments.length > 1) || hud.isHoldingRecoveredLine) && (
              <div
                data-testid="hud-line-segments"
                className="mt-1.5 border-t border-white/10 pt-1.5 space-y-1"
              >
                {hud.lineSegments && hud.lineSegments.length > 0 && (
                  <div className="flex h-1.5 w-full rounded-full overflow-hidden border border-[#334155]">
                    {hud.lineSegments.map((seg, idx) => (
                      <div
                        key={`${seg.label}-${idx}`}
                        title={`${seg.label}: ${seg.lengthMeters.toFixed(1)}m`}
                        style={{
                          backgroundColor: seg.colorHex,
                          flexGrow: Math.max(8, seg.lengthMeters),
                        }}
                      />
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between text-[10px] font-bold text-[#CBD5E1] gap-1">
                  <span className="truncate">
                    {hud.isHoldingRecoveredLine && !hud.recoveredLineTied
                      ? 'Na mão (voada) · [B] Amarrar'
                      : (hud.lineSegments ?? [])
                          .map((s) => `${s.label} ${Math.round(s.lengthMeters)}m`)
                          .join(' + ')}
                  </span>
                  {hud.recoveredLineColorHex && !hud.recoveredLineTied && (
                    <span
                      className="shrink-0 w-2.5 h-2.5 rounded-full border border-white/60"
                      style={{ backgroundColor: hud.recoveredLineColorHex }}
                    />
                  )}
                </div>
              </div>
            )}

            {/* Line Tension Bar */}
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                Tensão
              </span>
              <div className="flex-1 h-2 rounded-full bg-[#0B131E] border border-[#334155] overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${hud.tensionPct}%`,
                    backgroundColor:
                      hud.tensionPct >= 75
                        ? '#EF4444'
                        : hud.tensionPct >= 45
                        ? '#FACC15'
                        : '#22C55E',
                  }}
                />
              </div>
              <span className="w-8 text-right text-[11px] font-bold tabular-nums text-[#FDE68A]">
                {hud.tensionPct}%
              </span>
            </div>

            {/* Live Kite State + Context Action Cue */}
            {hud.kiteMode === 'flying' && (hud.isHoldingRecoveredLine || hud.equippedKiteName) && (
              <div className="mt-1.5 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
                <span
                  className={
                    hud.isPulling
                      ? 'text-[#4ADE80]'
                      : hud.isSpinning
                      ? 'text-[#38BDF8]'
                      : 'text-[#FDE68A]'
                  }
                >
                  {hud.isPulling
                    ? 'PUXÃO · MIRA TRAVADA'
                    : hud.isSpinning
                    ? 'DESBIQUE · GIRANDO BICO'
                    : 'DESBIQUE · PARADA (DIR. GIRA)'}
                </span>
              </div>
            )}

            {/* Cruzo Duel Progress */}
            {hud.cruzoActive && (
              <div
                data-testid="hud-cruzo"
                className="mt-1.5 rounded bg-[#0B131E]/90 border border-[#FB923C]/80 px-2 py-1"
              >
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#FDBA74]">
                  <span>
                    CRUZO vs {hud.cruzoBotName ?? 'Pipeiro'}
                    {(hud.cruzoEngagedCount ?? 1) > 1 ? ` (+${(hud.cruzoEngagedCount ?? 1) - 1})` : ''}
                  </span>
                  <span className="tabular-nums">{hud.cruzoProgressPct}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full rounded-full bg-[#1E293B] overflow-hidden">
                  <div
                    className="h-full bg-[#FB923C] transition-[width] duration-75"
                    style={{ width: `${hud.cruzoProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Rabiola Snag / Aparo Progress */}
            {hud.rabiolaSnagActive && (
              <div
                data-testid="hud-rabiola-snag"
                data-aparo-count={hud.aparoHookedCount ?? 1}
                data-slice-pct={hud.aparoSlicePct ?? 0}
                className="mt-1.5 rounded bg-[#0B131E]/90 border border-[#38BDF8]/80 px-2 py-1"
              >
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#BAE6FD]">
                  <span className="truncate">
                    {hud.rabiolaSnagMode === 'cut_voada'
                      ? (hud.aparoHookedCount ?? 1) > 1
                        ? `${hud.aparoHookedCount} PIPAS APARADAS · RECOLHA OU FATIAR`
                        : `APARADA · RECOLHA OU PUXE P/ FATIAR · ${hud.rabiolaSnagTargetName ?? 'PIPA'}`
                      : `RABIOLA PRESA · ${hud.rabiolaSnagTargetName ?? 'BOT'}`}
                  </span>
                  <span className="tabular-nums shrink-0 ml-1">
                    {hud.rabiolaSnagMode === 'cut_voada'
                      ? `${hud.rabiolaSnagProgressPct}%`
                      : 'ENROSCADA'}
                  </span>
                </div>
                {hud.rabiolaSnagMode === 'cut_voada' && (
                  <>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-[#1E293B] overflow-hidden">
                      <div
                        className="h-full bg-[#38BDF8] transition-[width] duration-75"
                        style={{ width: `${hud.rabiolaSnagProgressPct}%` }}
                      />
                    </div>
                    {(hud.aparoSlicePct ?? 0) > 0 && (
                      <div className="mt-1">
                        <div className="flex items-center justify-between text-[9px] font-black uppercase text-[#FCA5A5]">
                          <span>Fatiando no puxão forte</span>
                          <span className="tabular-nums">{hud.aparoSlicePct}%</span>
                        </div>
                        <div className="mt-0.5 h-1 w-full rounded-full bg-[#1E293B] overflow-hidden">
                          <div
                            className="h-full bg-[#EF4444] transition-[width] duration-75"
                            style={{ width: `${hud.aparoSlicePct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {hud.ownedBikesCount > 0 && (
              <div
                data-testid="hud-bike-status"
                className="mt-1.5 flex items-center justify-between text-[11px] font-bold text-[#7DD3FC] tabular-nums border-t border-white/10 pt-1.5"
              >
                <span className="truncate">
                  {hud.isRidingBike
                    ? `${hud.equippedBikeName ?? 'Bike'} · ${hud.bikeSpeedKmh.toFixed(0)} km/h`
                    : `${hud.equippedBikeName ?? 'Bike'} pronta`}
                </span>
                <span className="shrink-0 ml-2 text-[#FDE68A]">
                  {hud.isRidingBike ? `[${kBike}] Descer` : `[${kBike}] Pedalar`}
                </span>
              </div>
            )}

            {hud.isDrivingCar && (
              <div
                data-testid="hud-car-status"
                className="mt-1.5 border-t border-white/10 pt-1.5 space-y-0.5 text-[11px] font-bold text-[#FACC15] tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    Banco {(hud.carSeatIndex ?? 0) + 1}/4 ({hud.carSeatName ?? 'Motorista'})
                  </span>
                  <span className="shrink-0 text-[#4ADE80]">
                    {hud.carGear === -1 ? 'R' : hud.carGear === 0 ? 'N' : `${hud.carGear}ª`} · {Math.round(hud.carSpeedKmh ?? 0)} km/h
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#FEF08A]">
                  <span>[G] / [1-4] Banco · [C] Câmera</span>
                  <span>[{kCar}] Sair</span>
                </div>
              </div>
            )}

            {hud.equippedBambooName && !hud.isDrivingCar && !hud.isRidingBike && (
              <div
                data-testid="hud-bamboo-status"
                className="mt-1.5 border-t border-white/10 pt-1.5 space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-[#A3E635] tabular-nums">
                  <span className="truncate">
                    {hud.equippedBambooName}
                    {hud.equippedBambooReachM ? ` · ${hud.equippedBambooReachM.toFixed(1)}m` : ''}
                  </span>
                  <span className="shrink-0 ml-2 text-[#FEF08A]">
                    {hud.bambooBlockedKind === 'tree_wood'
                      ? 'Tronco!'
                      : hud.bambooInFoliage
                      ? 'Na copa'
                      : `[${kBamboo}] Cutucar`}
                  </span>
                </div>
                {hud.bambooTouchingKiteName && (
                  <div
                    data-testid="hud-bamboo-untangle"
                    className="rounded bg-[#0B131E]/90 border border-[#A3E635]/80 px-2 py-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#BEF264]">
                      <span className="truncate">
                        Desenroscando · {hud.bambooTouchingKiteName}
                      </span>
                      <span className="tabular-nums shrink-0 ml-1">
                        {hud.bambooUntanglePct ?? 0}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-[#1E293B] overflow-hidden">
                      <div
                        className="h-full bg-[#A3E635] transition-[width] duration-75"
                        style={{ width: `${hud.bambooUntanglePct ?? 0}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {hud.equippedMarimbaName && !hud.isDrivingCar && !hud.isRidingBike && hud.kiteMode !== 'flying' && (
              <div
                data-testid="hud-marimba-status"
                className="mt-1.5 border-t border-white/10 pt-1.5 space-y-1"
              >
                <div className="flex items-center justify-between text-[11px] font-bold text-[#FDE68A] tabular-nums gap-1.5">
                  <span className="flex items-center gap-1.5 min-w-0 truncate">
                    {hud.equippedMarimbaColorCss && (
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/70 shrink-0"
                        style={{ background: hud.equippedMarimbaColorCss }}
                      />
                    )}
                    <span className="truncate">
                      {hud.equippedMarimbaName}
                      {hud.equippedMarimbaColorName ? ` · ${hud.equippedMarimbaColorName}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-[#BAE6FD]">
                    {hud.marimbaPhase === 'charging'
                      ? `Força ${hud.marimbaChargePct ?? 0}%`
                      : hud.marimbaPhase === 'flying'
                      ? `${(hud.marimbaDeployedM ?? 0).toFixed(1)}m · [${kMarimba}] Recolher`
                      : hud.marimbaPhase === 'snagged_target'
                      ? `Galho ${hud.marimbaUntanglePct ?? 0}%`
                      : hud.marimbaPhase === 'reeling'
                      ? `Puxando ${(hud.marimbaDeployedM ?? 0).toFixed(1)}m`
                      : `${hud.equippedMarimbaMaxRangeM ?? 0}m · [${kMarimba}] Jogar`}
                  </span>
                </div>
                {(hud.marimbaPhase === 'charging' || hud.marimbaHookedKiteName) && (
                  <div className="rounded bg-[#0B131E]/90 border border-[#F59E0B]/70 px-2 py-1">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#FCD34D]">
                      <span className="truncate">
                        {hud.marimbaHookedKiteName
                          ? `Laçada: ${hud.marimbaHookedKiteName}`
                          : 'Preparando arremesso...'}
                      </span>
                      <span className="tabular-nums shrink-0 ml-1">
                        {hud.marimbaPhase === 'charging'
                          ? `${hud.marimbaChargePct ?? 0}%`
                          : hud.marimbaPhase === 'snagged_target'
                          ? `${hud.marimbaUntanglePct ?? 0}%`
                          : `${(hud.marimbaDeployedM ?? 0).toFixed(1)}m`}
                      </span>
                    </div>
                    {hud.marimbaPhase === 'charging' && (
                      <div className="mt-1 h-1.5 w-full rounded-full bg-[#1E293B] overflow-hidden">
                        <div
                          className="h-full bg-[#F59E0B] transition-[width] duration-75"
                          style={{ width: `${hud.marimbaChargePct ?? 0}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {(hud.kiteHint || hud.forestKiteHint || hud.canCollect || hud.kiteMode !== 'flying' || !hud.equippedKiteName) && (
              <div className="mt-1 text-[11px] font-bold text-[#FDE68A] leading-tight">
                {hud.kiteHint
                  ? hud.kiteHint
                  : hud.forestKiteHint
                  ? hud.forestKiteHint
                  : hud.isDrivingCar
                  ? hud.carIsDriver === false
                    ? `Passageiro · Mouse: Olhar 360° / Janela · [G/1]: Dirigir · [${kCar}] Sair`
                    : `W/S: Acelerar/Ré · A/D: Virar · [G/1-4]: Banco · [C]: Câmera · [${kCar}] Sair`
                  : hud.isRidingBike
                  ? `W/S: Acelerar/Frear · A/D: Virar · [${kBike}] Descer`
                  : !hud.equippedKiteName
                  ? `Aperte [${kInv}] para equipar uma pipa no inventário`
                  : hud.kiteMode === 'lost'
                  ? 'Recolhendo linha restante...'
                  : hud.kiteMode === 'stowed'
                  ? `Pressione [${kLaunch}] para lançar a pipa`
                  : `Perto · Pressione [${kReel}] para guardar`}
              </div>
            )}
          </div>

          {/* Cut Kite Recovery Prompt */}
          {hud.nearbyCutKiteName && (
            <div
              data-testid="cut-kite-pickup-prompt"
              className={`fixed ${hud.nearShopCounter ? 'bottom-28' : 'bottom-16'} left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#162230]/95 border-2 border-[#4ADE80] text-[#FFFBEB] text-sm font-black tracking-wide shadow-[0_8px_20px_rgba(0,0,0,0.5)] whitespace-nowrap`}
            >
              Pressione <span className="px-1.5 py-0.5 mx-0.5 rounded bg-[#4ADE80] text-[#052E16]">{kLaunch}</span> para pegar {hud.nearbyCutKiteName}
            </div>
          )}

          {/* Trailing Cut-Line Interaction Prompt */}
          {hud.nearbyGrabbableLineKiteName && (
            <div
              data-testid="line-grab-prompt"
              className={`fixed ${
                hud.nearShopCounter || hud.nearbyCutKiteName ? 'bottom-28' : 'bottom-16'
              } left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#162230]/95 border-2 border-[#38BDF8] text-[#FFFBEB] text-sm font-black tracking-wide shadow-[0_8px_20px_rgba(0,0,0,0.5)] whitespace-nowrap`}
            >
              <span className="px-1.5 py-0.5 mx-0.5 rounded bg-[#38BDF8] text-[#082F49]">[{kPull}] PUXAR LINHA</span>{' '}
              · {hud.nearbyGrabbableLineKiteName}
            </div>
          )}

          {/* Knot-Tie Prompt when holding an untied voada line */}
          {hud.isHoldingRecoveredLine && !hud.recoveredLineTied && !hud.nearbyCutKiteName && !hud.nearbyGrabbableLineKiteName && (
            <div
              data-testid="line-tie-prompt"
              className={`fixed ${
                hud.nearShopCounter ? 'bottom-28' : 'bottom-16'
              } left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#162230]/95 border-2 border-[#FACC15] text-[#FFFBEB] text-sm font-black tracking-wide shadow-[0_8px_20px_rgba(0,0,0,0.5)] whitespace-nowrap`}
            >
              Pressione <span className="px-1.5 py-0.5 mx-0.5 rounded bg-[#FACC15] text-[#131E29]">B</span>{' '}
              para amarrar na sua carretilha
            </div>
          )}

          {/* Car Entry Prompt */}
          {hud.nearPlayerCar && !hud.isDrivingCar && (
            <div
              data-testid="car-enter-prompt"
              className={`fixed ${
                hud.nearShopCounter || hud.nearF10KiteStall || hud.nearBikeShopCounter || hud.nearBambooShopCounter || hud.nearCarSpawner
                  ? 'bottom-28'
                  : 'bottom-16'
              } left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#162230]/95 border-2 border-[#EAB308] text-[#FFFBEB] text-sm font-black tracking-wide shadow-[0_8px_20px_rgba(0,0,0,0.5)] whitespace-nowrap`}
            >
              Pressione <span className="px-1.5 py-0.5 mx-0.5 rounded bg-[#EAB308] text-[#131E29]">{kCar}</span>{' '}
              para entrar no Carro
            </div>
          )}

          {/* Neighborhood Free Car Spawner Prompt */}
          {hud.nearCarSpawner && !hud.isDrivingCar && !hud.nearShopCounter && !hud.nearF10KiteStall && !hud.nearBikeShopCounter && !hud.nearBambooShopCounter && (
            <div
              data-testid="car-spawner-prompt"
              className="fixed bottom-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#162230]/95 border-2 border-[#4ADE80] text-[#FFFBEB] text-sm font-black tracking-wide shadow-[0_8px_20px_rgba(0,0,0,0.5)] whitespace-nowrap"
            >
              Pressione <span className="px-1.5 py-0.5 mx-0.5 rounded bg-[#4ADE80] text-[#052E16]">G</span>{' '}
              para escolher cor e spawnar carro grátis
            </div>
          )}

          {/* Counter Interaction Prompt inside Loja de Pipas, Bicicletaria or Barraca de Bambu */}
          {(hud.nearShopCounter || hud.nearBikeShopCounter || hud.nearBambooShopCounter) && (
            <div
              data-testid={
                hud.nearBambooShopCounter
                  ? 'bamboo-shop-interact-prompt'
                  : hud.nearBikeShopCounter
                  ? 'bike-shop-interact-prompt'
                  : 'shop-interact-prompt'
              }
              className="fixed bottom-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#162230]/95 border-2 border-[#FACC15] text-[#FFFBEB] text-sm font-black tracking-wide shadow-[0_8px_20px_rgba(0,0,0,0.5)] whitespace-nowrap"
            >
              Pressione <span className="px-1.5 py-0.5 mx-0.5 rounded bg-[#FACC15] text-[#131E29]">G</span>{' '}
              {hud.nearBambooShopCounter
                ? 'para abrir a Barraca de Bambu'
                : hud.nearBikeShopCounter
                ? 'para abrir a Bicicletaria'
                : 'para interagir'}
            </div>
          )}

          {/* F10 Editor Stall Shop Prompt */}
          {hud.nearF10KiteStall && !hud.nearShopCounter && !hud.nearBikeShopCounter && !hud.nearBambooShopCounter && (
            <div
              data-testid="f10-stall-shop-prompt"
              className="fixed bottom-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#162230]/95 border-2 border-[#FACC15] text-[#FFFBEB] text-sm font-black tracking-wide shadow-[0_8px_20px_rgba(0,0,0,0.5)] whitespace-nowrap"
            >
              <span className="px-1.5 py-0.5 mr-1.5 rounded bg-[#FACC15] text-[#131E29]">[G]</span>
              ABRIR LOJA
            </div>
          )}
        </>
      )}

      {/* Subtle Desktop Control Prompt at Bottom */}
      {!isTouchLayout && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-md bg-[#162230]/80 text-[#FFFBEB] text-xs font-semibold tracking-wide shadow whitespace-nowrap">
          {hud.isDrivingCar
            ? `W/S: Acelerar/Ré · A/D: Virar · G/1-4: Trocar Banco · C: Câmera · Mouse: Olhar 360° · ${kCar}: Sair · Esc: Pausar`
            : hud.isRidingBike
            ? `W/S: Pedalar/Frear · A/D: Virar · Shift: Sprint · ${kBike}: Descer da Bike · Esc: Pausar`
            : hud.isHoldingRecoveredLine && !hud.recoveredLineTied
            ? `B: Amarrar na carretilha · Esq: Puxão/Desbique · Dir: Girar · Scroll ↑: Dar linha · Segurar ${kReel}: Recolher`
            : hud.equippedMarimbaName && !hud.equippedBambooName
            ? `${kMarimba} / Clique (Segurar e soltar): Arremessar Marimba · ${kMarimba} / Clique: Recolher · ${kInv}: Inventário`
            : hud.equippedBambooName
            ? `${kBamboo} ou Clique: Cutucar galho · 1/2/3: Trocar Bambu · ${kMarimba}: Marimba · ${kPull}: Pegar linha · ${kInv}: Inventário`
            : hud.pointerLocked
            ? `${kInv}: Inventário · C: Câmera · ${kCar}: Carro · ${kBike}: Bike · Esq: Puxão/Desbique · Dir: Girar · Segurar ${kReel}: Recolher · ${kZoomIn}/${kZoomOut}: Zoom`
            : `${kInv}: Inventário · C: Câmera · ${kCar}: Carro · ${kBike}: Bike · Esq: Puxão/Desbique · Dir: Girar · ${kLaunch}: Lançar · Segurar ${kReel}: Recolher`}
        </div>
      )}
    </div>
  );
};
