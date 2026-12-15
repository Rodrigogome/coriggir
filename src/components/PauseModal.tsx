import React from 'react';
import { Camera, Maximize2, Minimize2, Settings } from 'lucide-react';
import type { GameSettings } from '../game/types';

interface PauseModalProps {
  settings: GameSettings;
  isMultiplayer?: boolean;
  roomName?: string | null;
  cameraMode?: 'first_person' | 'third_person' | 'kite_cam';
  onToggleCameraMode?: () => void;
  isFullscreen?: boolean;
  showFullscreenToggle?: boolean;
  onToggleFullscreen?: () => void;
  onResume: () => void;
  onResetPosition: () => void;
  onOpenSettings: () => void;
  onReturnLobby: () => void;
  onChangeSensitivity: (val: number) => void;
  onToggleMute: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  settings,
  isMultiplayer = false,
  roomName = null,
  cameraMode = 'first_person',
  onToggleCameraMode,
  isFullscreen = false,
  showFullscreenToggle = false,
  onToggleFullscreen,
  onResume,
  onResetPosition,
  onOpenSettings,
  onReturnLobby,
  onChangeSensitivity,
  onToggleMute,
}) => {
  return (
    <div
      data-testid="pause-modal"
      className="fixed inset-0 z-30 flex items-center justify-center p-2.5 sm:p-4 bg-[#0D1620]/75 safe-area-pad"
      role="dialog"
      aria-modal="true"
      aria-label="Jogo Pausado"
    >
      <div className="w-full max-w-sm max-h-[94dvh] overflow-y-auto shop-catalog-scroll rounded-xl bg-[#14171D] border-2 border-[#FACC15] p-4 sm:p-6 shadow-[0_20px_50px_rgba(0,0,0,0.75)] text-[#FFFBEB]">
        <div className="text-center mb-3 sm:mb-5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#FACC15]">
            Rei da Pipa 3D{isMultiplayer ? ' · Online' : ''}
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-0.5">JOGO PAUSADO</h2>
          {isMultiplayer && roomName && (
            <div className="mt-1 text-xs font-bold text-[#94A3B8]">
              Sala: <span className="text-white">{roomName}</span>
            </div>
          )}
        </div>

        {/* Quick Settings Controls */}
        <div className="space-y-3 sm:space-y-4 mb-4 sm:mb-5 p-3 sm:p-3.5 rounded-lg bg-[#0E1117] border border-white/10">
          <div>
            <div className="flex justify-between text-xs font-bold mb-1.5">
              <span>Sensibilidade da Câmera</span>
              <span className="tabular-nums text-[#FACC15]">
                {settings.sensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min="0.2"
              max="2.5"
              step="0.1"
              value={settings.sensitivity}
              onChange={(e) => onChangeSensitivity(parseFloat(e.target.value))}
              aria-label="Sensibilidade da câmera"
              className="w-full accent-[#FACC15] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">Áudio Geral</span>
            <button
              type="button"
              onClick={onToggleMute}
              className="px-3 py-1 rounded text-xs font-extrabold bg-[#1E2430] hover:bg-[#2A3242] border border-white/15 text-[#FFFBEB] cursor-pointer"
            >
              {settings.muted ? 'Desligado' : 'Ligado'}
            </button>
          </div>

          {onToggleCameraMode && (
            <div className="flex items-center justify-between pt-1 border-t border-white/10">
              <span className="text-xs font-bold">Modo de Câmera</span>
              <button
                type="button"
                data-testid="pause-camera-btn"
                onClick={onToggleCameraMode}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-extrabold bg-[#1E2430] hover:bg-[#2A3242] border border-[#38BDF8]/50 text-[#7DD3FC] cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {cameraMode === 'kite_cam'
                    ? 'Câmera da Pipa'
                    : cameraMode === 'third_person'
                      ? '3ª Pessoa'
                      : '1ª Pessoa'}
                </span>
              </button>
            </div>
          )}

          {showFullscreenToggle && onToggleFullscreen && (
            <div className="flex items-center justify-between pt-1 border-t border-white/10">
              <span className="text-xs font-bold">Tela Cheia</span>
              <button
                type="button"
                data-testid="pause-fullscreen-btn"
                onClick={onToggleFullscreen}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-extrabold bg-[#1E2430] hover:bg-[#2A3242] border border-[#FACC15]/50 text-[#FACC15] cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>{isFullscreen ? 'Sair' : 'Ativar'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Primary Actions */}
        <div className="flex flex-col gap-2 sm:gap-2.5">
          <button
            type="button"
            data-testid="pause-resume-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="w-full py-2.5 sm:py-3 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-[#111419] font-black text-sm tracking-wide border-2 border-[#0A0D12] cursor-pointer"
          >
            CONTINUAR
          </button>

          <button
            type="button"
            data-testid="pause-settings-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            className="w-full py-2.5 rounded-lg bg-[#1C212C] hover:bg-[#262D3B] text-[#FFFBEB] font-bold text-sm border border-white/15 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[#FACC15]" />
            <span>Configurações</span>
          </button>

          <button
            type="button"
            data-testid="pause-reset-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onResetPosition();
            }}
            className="w-full py-2.5 rounded-lg bg-[#1C212C] hover:bg-[#262D3B] text-[#FFFBEB] font-bold text-sm border border-white/15 cursor-pointer"
          >
            Reiniciar Posição no Mapa
          </button>

          <button
            type="button"
            data-testid="pause-lobby-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnLobby();
            }}
            className="w-full py-2.5 rounded-lg bg-transparent hover:bg-[#1C212C] text-[#CBD5E1] font-bold text-sm border border-white/15 cursor-pointer"
          >
            {isMultiplayer ? 'Sair da Sala e Voltar ao Lobby' : 'Voltar ao Lobby'}
          </button>
        </div>
      </div>
    </div>
  );
};

