import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Flag,
  LogOut,
  MessageSquare,
  Send,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { multiplayerClient, type MultiplayerClientState } from '../game/multiplayerClient';

interface MultiplayerChatHudProps {
  mpState: MultiplayerClientState;
  isTouchLayout: boolean;
  onLeaveRoomToLobby: () => void;
}

export const MultiplayerChatHud: React.FC<MultiplayerChatHudProps> = ({
  mpState,
  isTouchLayout,
  onLeaveRoomToLobby,
}) => {
  const [chatText, setChatText] = useState('');
  const [chatFocused, setChatFocused] = useState(false);
  const [chatCollapsed, setChatCollapsed] = useState(isTouchLayout);
  const [playersOpen, setPlayersOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ id: string; username: string } | null>(null);
  const [reportReason, setReportReason] = useState('Comportamento impróprio ou trapaça');
  const [reportStatus, setReportStatus] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const room = mpState.currentRoom;
  const localId = mpState.account?.id ?? null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mpState.chatMessages.length]);

  // Global [Enter] or [Y] hotkey to focus in-game room chat safely
  useEffect(() => {
    if (!room) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      if (isTyping) {
        if (e.code === 'Escape' && document.activeElement === inputRef.current) {
          e.preventDefault();
          e.stopPropagation();
          inputRef.current?.blur();
          setChatFocused(false);
        }
        return;
      }

      if (e.code === 'KeyY' || e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        setChatCollapsed(false);
        setChatFocused(true);
        window.setTimeout(() => {
          inputRef.current?.focus();
        }, 15);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [room]);

  if (!room) return null;

  const visibleMessages = mpState.chatMessages.filter(
    (m) => m.system || !mpState.mutedPlayerIds.includes(m.senderId),
  );

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (trimmed) {
      multiplayerClient.sendChatMessage(trimmed);
      setChatText('');
    }
    inputRef.current?.blur();
    setChatFocused(false);
  };

  const handleCopyInvite = async () => {
    if (!room.code) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(room.code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    const res = await multiplayerClient.reportPlayer(
      reportTarget.id,
      reportTarget.username,
      reportReason.trim() || 'Conduta imprópria',
    );
    if (res.ok) {
      setReportStatus(`Denúncia enviada contra ${reportTarget.username}.`);
      setReportTarget(null);
      window.setTimeout(() => setReportStatus(null), 3000);
    } else {
      setReportStatus(res.error ?? 'Erro ao denunciar.');
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* Top-Right Compact Room Bar (below utility buttons) */}
      <div
        data-testid="mp-room-hud-bar"
        className={`fixed ${
          isTouchLayout ? 'top-[48px] right-2' : 'top-[68px] right-3 sm:right-5'
        } flex items-center gap-1.5 pointer-events-auto`}
      >
        <div className="px-2.5 py-1.5 rounded-lg bg-[#0B0E14]/92 border border-[#FACC15]/70 text-white text-[11px] font-bold flex items-center gap-2 shadow-[0_6px_16px_rgba(0,0,0,0.45)]">
          <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
          <span className="max-w-[115px] truncate font-black text-[#FACC15]">{room.name}</span>
          <span className="tabular-nums text-white">
            {room.playerCount}/{room.maxPlayers}
          </span>
          {mpState.pingMs != null && (
            <span className="hidden sm:inline tabular-nums text-[#94A3B8]">
              {mpState.pingMs}ms
            </span>
          )}
        </div>

        <button
          type="button"
          tabIndex={-1}
          data-testid="mp-hud-players-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            if (document.pointerLockElement) document.exitPointerLock?.();
            setPlayersOpen((v) => !v);
          }}
          className="h-8 px-2.5 rounded-lg bg-[#0B0E14]/92 hover:bg-[#19202D] border border-white/25 text-white text-[11px] font-black flex items-center gap-1.5 shadow cursor-pointer touch-manipulation"
        >
          <Users className="w-3.5 h-3.5 text-[#FACC15]" />
          <span className="hidden sm:inline">Jogadores</span>
        </button>

        {isTouchLayout && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setChatCollapsed((v) => !v);
            }}
            className="h-8 px-2.5 rounded-lg bg-[#0B0E14]/92 border border-white/25 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer touch-manipulation"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#FACC15]" />
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          data-testid="mp-hud-leave-btn"
          title="Sair da sala multiplayer"
          onClick={(e) => {
            e.currentTarget.blur();
            onLeaveRoomToLobby();
          }}
          className="h-8 px-2.5 rounded-lg bg-[#271418]/92 hover:bg-[#3A1C22] border border-[#EF4444]/60 text-[#FCA5A5] text-[11px] font-black flex items-center gap-1 shadow cursor-pointer touch-manipulation"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Sair</span>
        </button>
      </div>

      {/* Collapsible Players / Mute / Report / Invite Drawer */}
      {playersOpen && (
        <div
          data-testid="mp-players-drawer"
          className={`fixed ${
            isTouchLayout ? 'top-[86px] right-2 max-h-[68dvh] flex flex-col overflow-hidden' : 'top-[108px] right-3 sm:right-5'
          } w-80 max-w-[calc(100vw-24px)] rounded-xl bg-[#0E1218]/95 border-2 border-[#FACC15] p-3.5 text-white shadow-[0_18px_48px_rgba(0,0,0,0.75)] pointer-events-auto`}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-[#FACC15]">
                Jogadores na Sala ({room.players.length}/{room.maxPlayers})
              </div>
              <div className="text-[11px] text-[#94A3B8]">
                {room.mapName} · {room.isPrivate ? 'Privada' : 'Pública'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPlayersOpen(false)}
              className="w-7 h-7 rounded bg-[#1B2230] hover:bg-[#273042] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {room.code && (
            <div className="mt-2.5 flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#161B24] border border-white/10 text-xs">
              <span>
                Código: <strong className="text-[#FACC15] tracking-wider">{room.code}</strong>
              </span>
              <button
                type="button"
                onClick={() => void handleCopyInvite()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#252D3D] hover:bg-[#323C50] text-[11px] font-bold cursor-pointer"
              >
                {copiedInvite ? (
                  <Check className="w-3 h-3 text-[#4ADE80]" />
                ) : (
                  <Copy className="w-3 h-3 text-[#FACC15]" />
                )}
                <span>{copiedInvite ? 'Copiado!' : 'Convidar'}</span>
              </button>
            </div>
          )}

          {reportStatus && (
            <div className="mt-2 px-2.5 py-1.5 rounded bg-[#18291E] border border-[#4ADE80]/50 text-[11px] font-bold text-[#86EFAC]">
              {reportStatus}
            </div>
          )}

          {reportTarget && (
            <form
              onSubmit={handleSubmitReport}
              className="mt-2.5 p-2.5 rounded-lg bg-[#231518] border border-[#EF4444]/60 space-y-2"
            >
              <div className="text-[11px] font-black text-[#FCA5A5]">
                Denunciar {reportTarget.username}
              </div>
              <input
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                maxLength={160}
                required
                className="w-full px-2.5 py-1.5 rounded bg-[#11141B] border border-white/20 text-xs text-white focus:outline-none focus:border-[#FACC15]"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="px-2.5 py-1 rounded bg-[#1D2330] text-[11px] font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-[#EF4444] text-white text-[11px] font-black cursor-pointer"
                >
                  Enviar Denúncia
                </button>
              </div>
            </form>
          )}

          <div className="mt-2.5 space-y-1.5 max-h-60 min-h-0 overflow-y-auto shop-catalog-scroll pr-1">
            {room.players.map((p) => {
              const isSelf = p.id === localId;
              const isMuted = mpState.mutedPlayerIds.includes(p.id);
              return (
                <div
                  key={p.id}
                  className="px-2.5 py-2 rounded-lg bg-[#151922] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {p.isHost && <Crown className="w-3 h-3 text-[#FACC15] shrink-0" />}
                      <span className="text-xs font-black truncate">{p.username}</span>
                      {isSelf && <span className="text-[10px] text-[#FACC15]">(Você)</span>}
                    </div>
                    <div className="text-[10px] text-[#94A3B8]">
                      {p.stats.cuts} cortes · {p.stats.aparas} aparadas
                    </div>
                  </div>

                  {!isSelf && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid={`mp-mute-btn-${p.id}`}
                        title={isMuted ? 'Dessilenciar jogador' : 'Silenciar jogador'}
                        onClick={() => multiplayerClient.toggleMutePlayer(p.id)}
                        className={`p-1.5 rounded border text-[11px] cursor-pointer ${
                          isMuted
                            ? 'bg-[#3A161A] border-[#EF4444]/60 text-[#FCA5A5]'
                            : 'bg-[#1D2432] border-white/15 text-white hover:border-[#FACC15]'
                        }`}
                      >
                        {isMuted ? (
                          <VolumeX className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        data-testid={`mp-report-btn-${p.id}`}
                        title="Denunciar jogador"
                        onClick={() => setReportTarget({ id: p.id, username: p.username })}
                        className="p-1.5 rounded bg-[#1D2432] border border-white/15 hover:border-[#EF4444] text-[#CBD5E1] hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-Left Room Chat (Top-Right Drawer on Touch Layout to avoid Joystick/HUD overlap) */}
      {!chatCollapsed && (
        <div
          data-testid="mp-chat-panel"
          className={`fixed ${
            isTouchLayout ? 'top-[86px] right-2 w-72 max-w-[calc(100vw-16px)]' : 'bottom-12 left-3 w-80'
          } rounded-xl border transition-colors pointer-events-auto ${
            chatFocused
              ? 'bg-[#0B0E14]/94 border-[#FACC15] shadow-[0_12px_32px_rgba(0,0,0,0.65)]'
              : 'bg-[#0B0E14]/65 border-white/15'
          }`}
        >
          <div className="px-3 pt-2 pb-1 max-h-32 sm:max-h-36 overflow-y-auto shop-catalog-scroll space-y-1 text-xs">
            {visibleMessages.length === 0 ? (
              <div className="text-[11px] text-[#94A3B8]">
                Chat da sala · Pressione [Y] ou [Enter] para conversar.
              </div>
            ) : (
              visibleMessages.slice(-24).map((m) => (
                <div key={m.id} className="leading-snug break-words">
                  {m.system ? (
                    <span className="text-[#FACC15] font-bold">{m.text}</span>
                  ) : (
                    <>
                      <strong
                        className={
                          m.senderId === localId ? 'text-[#FACC15]' : 'text-[#38BDF8]'
                        }
                      >
                        {m.senderName}:
                      </strong>{' '}
                      <span className="text-white">{m.text}</span>
                    </>
                  )}
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {mpState.chatError && (
            <div className="mx-2.5 mb-1 px-2 py-1 rounded bg-[#3A161A] text-[10px] font-bold text-[#FCA5A5]">
              {mpState.chatError}
            </div>
          )}

          <form
            onSubmit={handleSendChat}
            className="flex items-center gap-1.5 p-2 border-t border-white/10"
          >
            <input
              ref={inputRef}
              type="text"
              data-testid="mp-chat-input"
              value={chatText}
              onFocus={() => {
                setChatFocused(true);
                if (document.pointerLockElement) document.exitPointerLock?.();
              }}
              onBlur={() => setChatFocused(false)}
              onChange={(e) => setChatText(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.code === 'Escape') {
                  e.preventDefault();
                  inputRef.current?.blur();
                  setChatFocused(false);
                }
              }}
              maxLength={220}
              placeholder="Chat [Y / Enter]..."
              className="flex-1 px-2.5 py-1.5 rounded bg-[#161B24]/90 border border-white/15 focus:border-[#FACC15] focus:outline-none text-xs text-white placeholder-[#94A3B8]"
            />
            <button
              type="submit"
              data-testid="mp-chat-send-btn"
              aria-label="Enviar mensagem"
              className="p-1.5 rounded bg-[#FACC15] hover:bg-[#FDE047] text-[#0B0E14] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
