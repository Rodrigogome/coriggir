import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Search,
  Scissors,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type { PlayerAppearanceConfig } from '../game/characterAppearance';
import { MAP_PREVIEW_IMAGES } from '../game/gameSettings';
import { multiplayerClient, type MultiplayerClientState } from '../game/multiplayerClient';
import {
  getMultiplayerMapName,
  MAX_PLAYERS_PER_ROOM,
  MULTIPLAYER_MAPS,
  type RoomSummary,
} from '../game/multiplayerTypes';
import type { PlayableMapId } from '../game/types';

interface MultiplayerModalProps {
  mpState: MultiplayerClientState;
  playerAppearance: PlayerAppearanceConfig;
  initialJoinCode?: string | null;
  onEnterOnlineMap: (mapId: PlayableMapId) => void;
  onClose: () => void;
}

type AuthMode = 'guest' | 'login' | 'register';
type RoomTab = 'browse' | 'private' | 'create';

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  mpState,
  playerAppearance,
  initialJoinCode = null,
  onEnterOnlineMap,
  onClose,
}) => {
  const [authMode, setAuthMode] = useState<AuthMode>('guest');
  const [username, setUsername] = useState('Pipeiro');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<RoomTab>(initialJoinCode ? 'private' : 'browse');
  const [searchQuery, setSearchQuery] = useState('');
  const [mapFilter, setMapFilter] = useState<PlayableMapId | 'all'>('all');

  const [privateCode, setPrivateCode] = useState((initialJoinCode ?? '').toUpperCase());
  const [privatePreview, setPrivatePreview] = useState<RoomSummary | null>(null);

  const [createName, setCreateName] = useState('Laje dos Pipeiros');
  const [createMapId, setCreateMapId] = useState<PlayableMapId>('bairro_livre');
  const [createPrivate, setCreatePrivate] = useState(false);
  const [createCustomCode, setCreateCustomCode] = useState('');

  const [busyAction, setBusyAction] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [copiedFeedback, setCopiedFeedback] = useState<'code' | 'link' | null>(null);

  useEffect(() => {
    multiplayerClient.connectLobbySocket();
    void multiplayerClient.fetchRooms();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mpState.publicRooms.filter((r) => {
      if (mapFilter !== 'all' && r.mapId !== mapFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.hostName} ${r.mapName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mpState.publicRooms, searchQuery, mapFilter]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      let res: { ok: boolean; error?: string };
      if (authMode === 'guest') {
        res = await multiplayerClient.enterAsGuest(username.trim(), playerAppearance);
      } else if (authMode === 'login') {
        res = await multiplayerClient.loginAccount(username.trim(), password);
      } else {
        res = await multiplayerClient.registerAccount(username.trim(), password, playerAppearance);
      }
      if (!res.ok) {
        setAuthError(res.error ?? 'Falha na autenticação.');
      } else {
        await multiplayerClient.syncAppearance(playerAppearance);
      }
    } catch {
      setAuthError('Não foi possível conectar ao servidor.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleJoinPublicRoom = async (room: RoomSummary) => {
    if (room.isFull) return;
    setRoomError(null);
    setBusyAction(true);
    try {
      const res = await multiplayerClient.joinRoom({ roomId: room.id });
      if (!res.ok) {
        setRoomError(res.error ?? 'Erro ao entrar na sala.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleLookupPrivateCode = async (code: string) => {
    const norm = code.trim().toUpperCase();
    if (norm.length < 4) {
      setPrivatePreview(null);
      return;
    }
    const res = await multiplayerClient.fetchRooms(undefined, norm);
    setPrivatePreview(res.privatePreview);
  };

  const handleJoinPrivateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomError(null);
    setBusyAction(true);
    try {
      const res = await multiplayerClient.joinRoom({ code: privateCode.trim().toUpperCase() });
      if (!res.ok) {
        setRoomError(res.error ?? 'Código inválido ou sala cheia.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setRoomError(null);
    setBusyAction(true);
    try {
      const res = await multiplayerClient.createRoom({
        name: createName.trim() || 'Sala de Pipa',
        mapId: createMapId,
        isPrivate: createPrivate,
        code: createPrivate && createCustomCode.trim() ? createCustomCode.trim().toUpperCase() : undefined,
      });
      if (!res.ok) {
        setRoomError(res.error ?? 'Erro ao criar sala.');
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleCopyInvite = async (kind: 'code' | 'link', code?: string) => {
    if (!code) return;
    const text =
      kind === 'code'
        ? code
        : `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFeedback(kind);
      window.setTimeout(() => setCopiedFeedback(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const activeRoom = mpState.currentRoom;
  const account = mpState.account;

  return (
    <div
      data-testid="multiplayer-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-1.5 sm:p-5 bg-[#05070B]/85 safe-area-pad"
      role="dialog"
      aria-modal="true"
      aria-label="Menu Multiplayer"
    >
      <div className="w-full max-w-5xl rounded-xl bg-[#11141B] border-2 border-[#FACC15] shadow-[0_24px_70px_rgba(0,0,0,0.85)] text-white overflow-hidden flex flex-col max-h-[94dvh]">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-5 py-2.5 sm:py-3.5 bg-[#0B0E14] border-b border-white/15">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#FACC15] text-[#0B0E14] flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.4]" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-[#FACC15]">
                Rei da Pipa 3D · Online
              </div>
              <h2 className="text-base sm:text-xl font-black tracking-tight text-white truncate">
                MULTIPLAYER EM TEMPO REAL
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`px-2 sm:px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-black border ${
                mpState.connected
                  ? 'bg-[#0D2116] border-[#22C55E]/60 text-[#4ADE80]'
                  : 'bg-[#261B12] border-[#FACC15]/50 text-[#FDE047]'
              }`}
            >
              {mpState.connected
                ? `Servidor Online${mpState.pingMs != null ? ` · ${mpState.pingMs} ms` : ''}`
                : 'Conectando...'}
            </div>
            <button
              type="button"
              data-testid="mp-close-btn"
              onClick={onClose}
              aria-label="Fechar Multiplayer"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#1A202C] hover:bg-[#262E3E] border border-white/15 flex items-center justify-center text-white cursor-pointer touch-manipulation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto shop-catalog-scroll p-3 sm:p-6 space-y-3 sm:space-y-4">
          {/* Account Identification Bar */}
          {!account ? (
            <div className="rounded-xl bg-[#0B0E14] border border-white/15 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-base font-black text-[#FACC15]">
                    1. Identifique-se para Jogar Online
                  </h3>
                  <p className="text-xs text-[#CBD5E1]">
                    Entre rapidamente com seu apelido ou use uma conta para salvar moedas, pipas e estatísticas.
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('guest');
                      setAuthError(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      authMode === 'guest'
                        ? 'bg-[#FACC15] text-[#0B0E14] border-[#FACC15]'
                        : 'bg-[#161B24] text-white border-white/15 hover:border-white/40'
                    }`}
                  >
                    Apelido Rápido
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      authMode === 'login'
                        ? 'bg-[#FACC15] text-[#0B0E14] border-[#FACC15]'
                        : 'bg-[#161B24] text-white border-white/15 hover:border-white/40'
                    }`}
                  >
                    Entrar com Conta
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setAuthError(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      authMode === 'register'
                        ? 'bg-[#FACC15] text-[#0B0E14] border-[#FACC15]'
                        : 'bg-[#161B24] text-white border-white/15 hover:border-white/40'
                    }`}
                  >
                    Criar Conta
                  </button>
                </div>
              </div>

              <form onSubmit={handleAuthSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className={authMode === 'guest' ? 'sm:col-span-8' : 'sm:col-span-4'}>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1">
                    {authMode === 'guest' ? 'Seu Apelido na Sala' : 'Nome de Usuário'}
                  </label>
                  <input
                    type="text"
                    data-testid="mp-username-input"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    maxLength={22}
                    placeholder="Ex: Zé da Laje"
                    required
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#161B24] border border-white/20 focus:border-[#FACC15] focus:outline-none text-sm font-bold text-white"
                  />
                </div>

                {authMode !== 'guest' && (
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1">
                      Senha (mín. 4 caracteres)
                    </label>
                    <input
                      type="password"
                      data-testid="mp-password-input"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={4}
                      maxLength={64}
                      placeholder="••••••"
                      required
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#161B24] border border-white/20 focus:border-[#FACC15] focus:outline-none text-sm font-bold text-white"
                    />
                  </div>
                )}

                <div className="sm:col-span-4">
                  <button
                    type="submit"
                    data-testid="mp-auth-submit-btn"
                    disabled={authLoading}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-60 text-[#0B0E14] font-black text-sm border-2 border-[#0B0E14] cursor-pointer"
                  >
                    {authLoading
                      ? 'Entrando...'
                      : authMode === 'guest'
                      ? 'Confirmar Apelido'
                      : authMode === 'login'
                      ? 'Entrar na Conta'
                      : 'Cadastrar e Entrar'}
                  </button>
                </div>
              </form>

              {authError && (
                <div className="mt-2.5 px-3 py-2 rounded-lg bg-[#3A161A] border border-[#EF4444]/60 text-xs font-bold text-[#FCA5A5]">
                  {authError}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0B0E14] border border-white/15">
              <div className="flex flex-wrap items-center gap-3">
                <div className="px-2.5 py-1 rounded bg-[#FACC15] text-[#0B0E14] font-black text-xs">
                  {account.username}
                </div>
                <span className="text-[11px] font-bold text-[#94A3B8]">
                  {account.isGuest ? 'Sessão Convidado' : 'Conta Online Salva'}
                </span>
                <span className="text-xs font-black text-[#4ADE80] tabular-nums">
                  R$ {account.coins}
                </span>
                <span className="text-xs font-bold text-[#CBD5E1] tabular-nums">
                  {account.stats.cuts} cortes · {account.stats.aparas} aparadas · {account.stats.wins} vitórias
                </span>
              </div>
              <button
                type="button"
                data-testid="mp-logout-btn"
                onClick={() => multiplayerClient.logoutAccount()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A202C] hover:bg-[#271B20] border border-white/15 text-xs font-bold text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Trocar Jogador</span>
              </button>
            </div>
          )}

          {roomError && (
            <div
              data-testid="mp-room-error"
              className="px-3.5 py-2.5 rounded-lg bg-[#3A161A] border border-[#EF4444]/70 text-xs font-bold text-[#FCA5A5]"
            >
              {roomError}
            </div>
          )}

          {/* Active Room Panel OR Room Browser */}
          {activeRoom ? (
            <div
              data-testid="mp-active-room"
              className="rounded-xl bg-[#0B0E14] border-2 border-[#FACC15]/80 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#FACC15] text-[#0B0E14] text-[11px] font-black uppercase">
                      {activeRoom.isPrivate ? 'Sala Privada' : 'Sala Pública'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#1C2331] border border-white/15 text-white text-[11px] font-bold flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#FACC15]" />
                      {activeRoom.mapName}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-black tabular-nums ${
                        activeRoom.isFull
                          ? 'bg-[#3A161A] text-[#FCA5A5] border border-[#EF4444]/60'
                          : 'bg-[#0D2116] text-[#4ADE80] border border-[#22C55E]/50'
                      }`}
                    >
                      {activeRoom.playerCount}/{activeRoom.maxPlayers} jogadores ·{' '}
                      {activeRoom.availableSlots > 0
                        ? `${activeRoom.availableSlots} vagas disponíveis`
                        : 'SALA CHEIA'}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black text-white mt-2">
                    {activeRoom.name}
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Anfitrião: <strong className="text-white">{activeRoom.hostName}</strong>
                  </p>
                </div>

                {/* Invite Code & Share Link */}
                {activeRoom.code && (
                  <div className="rounded-lg bg-[#161B24] border border-white/15 px-3.5 py-2.5 flex flex-wrap items-center gap-2.5">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                        Código da Sala
                      </div>
                      <div
                        data-testid="mp-active-room-code"
                        className="text-lg font-black tracking-[0.2em] text-[#FACC15]"
                      >
                        {activeRoom.code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite('code', activeRoom.code)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#232A38] hover:bg-[#2E3749] border border-white/15 text-xs font-bold text-white cursor-pointer"
                    >
                      {copiedFeedback === 'code' ? (
                        <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#FACC15]" />
                      )}
                      <span>{copiedFeedback === 'code' ? 'Copiado!' : 'Código'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite('link', activeRoom.code)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#232A38] hover:bg-[#2E3749] border border-white/15 text-xs font-bold text-white cursor-pointer"
                    >
                      {copiedFeedback === 'link' ? (
                        <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#FACC15]" />
                      )}
                      <span>{copiedFeedback === 'link' ? 'Link Copiado!' : 'Convidar Amigo'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Player List inside Active Room */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[#FACC15] flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    Jogadores na Sala ({activeRoom.players.length}/{activeRoom.maxPlayers})
                  </span>
                </div>
                <div className="grid grid-cols-1 min-[540px]:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto shop-catalog-scroll pr-1">
                  {activeRoom.players.map((p) => (
                    <div
                      key={p.id}
                      data-testid={`mp-room-player-${p.id}`}
                      className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                        p.id === account?.id
                          ? 'bg-[#1D2330] border-[#FACC15]/70'
                          : 'bg-[#141821] border-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {p.isHost && <Crown className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />}
                          <span className="text-xs font-black text-white truncate">
                            {p.username}
                          </span>
                          {p.id === account?.id && (
                            <span className="text-[10px] font-black text-[#FACC15]">(Você)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] truncate">
                          {p.kiteMode === 'flying'
                            ? `Empinando ${p.equippedKiteName ?? 'pipa'}`
                            : p.equippedKiteName
                            ? `Pronto · ${p.equippedKiteName}`
                            : 'No mapa'}
                        </div>
                      </div>
                      <div className="text-right shrink-0 text-[10px] font-bold text-[#CBD5E1] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Scissors className="w-3 h-3 text-[#FACC15]" />
                          {p.stats.cuts}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Enter Map / Leave Room */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  data-testid="mp-leave-room-btn"
                  onClick={() => void multiplayerClient.leaveRoom()}
                  className="px-4 py-2.5 rounded-lg bg-[#1C212C] hover:bg-[#2B1D22] border border-white/15 hover:border-[#EF4444]/60 text-xs sm:text-sm font-bold text-white cursor-pointer"
                >
                  Sair da Sala
                </button>

                <button
                  type="button"
                  data-testid="mp-enter-map-btn"
                  disabled={busyAction}
                  onClick={() => {
                    if (busyAction) return;
                    onEnterOnlineMap(activeRoom.mapId);
                  }}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-50 text-[#0B0E14] font-black text-sm sm:text-base border-2 border-[#0B0E14] shadow-[0_4px_0_#A16207] cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-[#0B0E14]" />
                  <span>ENTRAR NO MAPA ONLINE ({getMultiplayerMapName(activeRoom.mapId)})</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Navigation Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar max-w-full">
                  <button
                    type="button"
                    data-testid="mp-tab-browse"
                    onClick={() => {
                      setTab('browse');
                      setRoomError(null);
                    }}
                    className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-black border cursor-pointer touch-manipulation ${
                      tab === 'browse'
                        ? 'bg-[#FACC15] text-[#0B0E14] border-[#FACC15]'
                        : 'bg-[#181D27] text-white border-white/15 hover:border-white/40'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                    <span>Procurar Salas ({mpState.publicRooms.length})</span>
                  </button>

                  <button
                    type="button"
                    data-testid="mp-tab-private"
                    onClick={() => {
                      setTab('private');
                      setRoomError(null);
                    }}
                    className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-black border cursor-pointer touch-manipulation ${
                      tab === 'private'
                        ? 'bg-[#FACC15] text-[#0B0E14] border-[#FACC15]'
                        : 'bg-[#181D27] text-white border-white/15 hover:border-white/40'
                    }`}
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>Sala Privada</span>
                  </button>

                  <button
                    type="button"
                    data-testid="mp-tab-create"
                    onClick={() => {
                      setTab('create');
                      setRoomError(null);
                    }}
                    className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-black border cursor-pointer touch-manipulation ${
                      tab === 'create'
                        ? 'bg-[#FACC15] text-[#0B0E14] border-[#FACC15]'
                        : 'bg-[#181D27] text-white border-white/15 hover:border-white/40'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Criar Sala</span>
                  </button>
                </div>

                {tab === 'browse' && (
                  <button
                    type="button"
                    onClick={() => void multiplayerClient.fetchRooms()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#181D27] hover:bg-[#222938] border border-white/15 text-xs font-bold text-[#CBD5E1] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#FACC15]" />
                    <span>Atualizar</span>
                  </button>
                )}
              </div>

              {/* TAB 1: Browse Public Rooms */}
              {tab === 'browse' && (
                <div className="rounded-xl bg-[#0B0E14] border border-white/15 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        data-testid="mp-search-input"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar sala por nome ou anfitrião..."
                        className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#161B24] border border-white/15 focus:border-[#FACC15] focus:outline-none text-xs sm:text-sm font-semibold text-white"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMapFilter('all')}
                        className={`px-3 py-2 rounded-lg text-xs font-black border cursor-pointer ${
                          mapFilter === 'all'
                            ? 'bg-white text-[#0B0E14] border-white'
                            : 'bg-[#161B24] text-[#CBD5E1] border-white/15'
                        }`}
                      >
                        Todos os Mapas
                      </button>
                      {MULTIPLAYER_MAPS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMapFilter(m.id)}
                          className={`px-3 py-2 rounded-lg text-xs font-black border cursor-pointer ${
                            mapFilter === m.id
                              ? 'bg-white text-[#0B0E14] border-white'
                              : 'bg-[#161B24] text-[#CBD5E1] border-white/15'
                          }`}
                        >
                          {m.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredRooms.length === 0 ? (
                    <div className="py-10 text-center space-y-3">
                      <div className="text-sm font-bold text-[#CBD5E1]">
                        Nenhuma sala pública aberta para este filtro no momento.
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('create')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-[#0B0E14] text-xs font-black cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Criar Primeira Sala</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto shop-catalog-scroll pr-1">
                      {filteredRooms.map((room) => (
                        <div
                          key={room.id}
                          data-testid={`mp-room-row-${room.id}`}
                          className="p-3 rounded-lg bg-[#141821] border border-white/12 hover:border-[#FACC15]/50 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm sm:text-base font-black text-white truncate">
                                {room.name}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-[#1E2533] border border-white/15 text-[11px] font-bold text-[#FACC15]">
                                {room.mapName}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                              <span>Anfitrião: <strong className="text-white">{room.hostName}</strong></span>
                              <span className="tabular-nums font-bold text-white">
                                {room.playerCount}/{room.maxPlayers} jogadores
                              </span>
                              <span
                                className={`font-black ${
                                  room.isFull ? 'text-[#F87171]' : 'text-[#4ADE80]'
                                }`}
                              >
                                {room.isFull
                                  ? 'SALA CHEIA'
                                  : `${room.availableSlots} ${
                                      room.availableSlots === 1 ? 'vaga' : 'vagas'
                                    } disponíveis`}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            data-testid={`mp-join-room-${room.id}`}
                            disabled={room.isFull || !account || busyAction}
                            onClick={() => void handleJoinPublicRoom(room)}
                            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-black border cursor-pointer ${
                              room.isFull
                                ? 'bg-[#2C181C] text-[#FCA5A5] border-[#EF4444]/40 cursor-not-allowed'
                                : !account
                                ? 'bg-[#1D2330] text-[#94A3B8] border-white/15 cursor-not-allowed'
                                : 'bg-[#FACC15] hover:bg-[#FDE047] text-[#0B0E14] border-[#0B0E14]'
                            }`}
                          >
                            {room.isFull
                              ? 'Sala Cheia'
                              : !account
                              ? 'Entre Acima'
                              : 'Entrar na Sala'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Join Private Room by Code */}
              {tab === 'private' && (
                <form
                  onSubmit={handleJoinPrivateRoom}
                  className="rounded-xl bg-[#0B0E14] border border-white/15 p-4 sm:p-5 space-y-4"
                >
                  <div>
                    <h3 className="text-base font-black text-white flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[#FACC15]" />
                      Entrar em Sala Privada por Código
                    </h3>
                    <p className="text-xs text-[#94A3B8] mt-1">
                      Digite o código compartilhado pelo seu amigo para entrar direto na sala fechada.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      data-testid="mp-private-code-input"
                      value={privateCode}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                        setPrivateCode(val);
                        void handleLookupPrivateCode(val);
                      }}
                      maxLength={10}
                      placeholder="Ex: PIPA24"
                      required
                      className="flex-1 px-4 py-2.5 rounded-lg bg-[#161B24] border border-white/20 focus:border-[#FACC15] focus:outline-none text-base font-black tracking-[0.2em] text-[#FACC15] uppercase"
                    />
                    <button
                      type="submit"
                      data-testid="mp-private-join-btn"
                      disabled={!account || busyAction || privateCode.trim().length < 4}
                      className="px-6 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-50 text-[#0B0E14] font-black text-sm border-2 border-[#0B0E14] cursor-pointer"
                    >
                      {!account ? 'Identifique-se Acima' : 'Entrar com Código'}
                    </button>
                  </div>

                  {privatePreview && (
                    <div className="p-3 rounded-lg bg-[#141821] border border-[#FACC15]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <strong className="text-white">{privatePreview.name}</strong> ·{' '}
                        <span className="text-[#FACC15]">{privatePreview.mapName}</span> · Anfitrião{' '}
                        {privatePreview.hostName}
                      </div>
                      <span className={privatePreview.isFull ? 'text-[#F87171] font-black' : 'text-[#4ADE80] font-black'}>
                        {privatePreview.playerCount}/{privatePreview.maxPlayers} ({privatePreview.isFull ? 'SALA CHEIA' : `${privatePreview.availableSlots} vagas`})
                      </span>
                    </div>
                  )}
                </form>
              )}

              {/* TAB 3: Create Room */}
              {tab === 'create' && (
                <form
                  onSubmit={handleCreateRoom}
                  className="rounded-xl bg-[#0B0E14] border border-white/15 p-4 sm:p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1">
                        Nome da Sala
                      </label>
                      <input
                        type="text"
                        data-testid="mp-create-name-input"
                        value={createName}
                        onChange={(e) => setCreateName(e.target.value)}
                        maxLength={40}
                        placeholder="Ex: Laje dos Pipeiros"
                        required
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#161B24] border border-white/20 focus:border-[#FACC15] focus:outline-none text-sm font-bold text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1">
                        Privacidade e Capacidade ({MAX_PLAYERS_PER_ROOM} vagas máx.)
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCreatePrivate(false)}
                          className={`py-2.5 px-3 rounded-lg text-xs font-black border cursor-pointer ${
                            !createPrivate
                              ? 'bg-[#FACC15] text-[#0B0E14] border-[#FACC15]'
                              : 'bg-[#161B24] text-white border-white/15'
                          }`}
                        >
                          Sala Pública
                        </button>
                        <button
                          type="button"
                          data-testid="mp-create-private-toggle"
                          onClick={() => setCreatePrivate(true)}
                          className={`py-2.5 px-3 rounded-lg text-xs font-black border cursor-pointer flex items-center justify-center gap-1.5 ${
                            createPrivate
                              ? 'bg-[#FACC15] text-[#0B0E14] border-[#FACC15]'
                              : 'bg-[#161B24] text-white border-white/15'
                          }`}
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Privada (Código)</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {createPrivate && (
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1">
                        Código Personalizado (opcional — deixe em branco para gerar automático)
                      </label>
                      <input
                        type="text"
                        data-testid="mp-create-code-input"
                        value={createCustomCode}
                        onChange={(e) =>
                          setCreateCustomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                        }
                        maxLength={10}
                        placeholder="Ex: LAJE01"
                        className="w-full sm:w-64 px-3.5 py-2 rounded-lg bg-[#161B24] border border-white/20 focus:border-[#FACC15] focus:outline-none text-sm font-black tracking-[0.18em] text-[#FACC15] uppercase"
                      />
                    </div>
                  )}

                  {/* Independent Map Selection */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mb-2">
                      Selecione o Mapa da Sala
                    </label>
                    <div className="grid grid-cols-1 min-[540px]:grid-cols-2 gap-2.5 sm:gap-3">
                      {MULTIPLAYER_MAPS.map((m) => {
                        const selected = createMapId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            data-testid={`mp-create-map-${m.id}`}
                            aria-pressed={selected}
                            onClick={() => setCreateMapId(m.id)}
                            className={`text-left rounded-lg overflow-hidden border transition-all cursor-pointer ${
                              selected
                                ? 'border-[#FACC15] ring-2 ring-[#FACC15] bg-[#191E29]'
                                : 'border-white/15 bg-[#141821] hover:border-white/35'
                            }`}
                          >
                            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#1D2432]">
                              <img
                                src={MAP_PREVIEW_IMAGES[m.id]}
                                alt={m.name}
                                className="w-full h-full object-cover object-center"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14]/90 via-transparent to-transparent" />
                              <div className="absolute bottom-1.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                                <span className="text-sm font-black text-white [text-shadow:0_2px_6px_rgba(0,0,0,0.9)]">
                                  {m.name}
                                </span>
                                {selected && (
                                  <span className="w-5 h-5 rounded-full bg-[#FACC15] text-[#0B0E14] flex items-center justify-center shrink-0">
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="p-2.5">
                              <div className="text-[11px] text-[#CBD5E1] leading-snug">
                                {m.subtitle}
                              </div>
                              <div className="mt-1 text-[10px] font-bold text-[#FACC15]">
                                {m.kiteRuleNote}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/10">
                    <span className="text-xs text-[#94A3B8] flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-[#FACC15]" />
                      Combate, cortes e economia validados pelo servidor
                    </span>
                    <button
                      type="submit"
                      data-testid="mp-create-submit-btn"
                      disabled={!account || busyAction}
                      className="px-6 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] disabled:opacity-50 text-[#0B0E14] font-black text-sm border-2 border-[#0B0E14] shadow-[0_4px_0_#A16207] cursor-pointer"
                    >
                      {!account
                        ? 'Identifique-se Acima'
                        : busyAction
                        ? 'Criando...'
                        : 'Criar Sala'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
