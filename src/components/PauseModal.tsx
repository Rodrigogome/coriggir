import React from 'react';
import { Settings } from 'lucide-react';
import type { GameSettings } from '../game/types';

interface PauseModalProps {
  settings: GameSettings;
  isMultiplayer?: boolean;
  roomName?: string | null;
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
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#0D1620]/75"
      role="dialog"
      aria-modal="true"
      aria-label="Jogo Pausado"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#14171D] border-2 border-[#FACC15] p-6 shadow-[0_20px_50px_rgba(0,0,0,0.75)] text-[#FFFBEB]">
        <div className="text-center mb-5">
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#FACC15]">
            Rei da Pipa 3D{isMultiplayer ? ' · Online' : ''}
          </div>
          <h2 className="text-2xl font-black tracking-tight mt-0.5">JOGO PAUSADO</h2>
          {isMultiplayer && roomName && (
            <div className="mt-1 text-xs font-bold text-[#94A3B8]">
              Sala: <span className="text-white">{roomName}</span>
            </div>
          )}
        </div>

        {/* Quick Settings Controls */}
        <div className="space-y-4 mb-5 p-3.5 rounded-lg bg-[#0E1117] border border-white/10">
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
        </div>

        {/* Primary Actions */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="pause-resume-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="w-full py-3 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-[#111419] font-black text-sm tracking-wide border-2 border-[#0A0D12] cursor-pointer"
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

