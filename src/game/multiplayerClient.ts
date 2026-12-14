import type { PlayerAppearanceConfig } from './characterAppearance';
import type { InventoryState } from './kiteInventory';
import type {
  ChatMessage,
  ClientGameplayStatePayload,
  CruzoSyncPair,
  EconomyActionPayload,
  EconomyActionResponse,
  MultiplayerAccountSummary,
  PlayerStats,
  RemotePlayerStateSnapshot,
  RoomDetails,
  RoomSummary,
  ServerCutKiteSnapshot,
  ServerKiteCutEvent,
  WsClientMessage,
  WsServerMessage,
} from './multiplayerTypes';
import type { PlayableMapId } from './types';

export interface MultiplayerSnapshotData {
  roomId: string;
  serverTimeMs: number;
  players: RemotePlayerStateSnapshot[];
  cruzos: CruzoSyncPair[];
  cutKites: ServerCutKiteSnapshot[];
}

export interface MultiplayerClientState {
  connected: boolean;
  account: MultiplayerAccountSummary | null;
  inventory: InventoryState | null;
  publicRooms: RoomSummary[];
  currentRoom: RoomDetails | null;
  inGameOnline: boolean;
  chatMessages: ChatMessage[];
  chatError: string | null;
  mutedPlayerIds: string[];
  pingMs: number | null;
}

type Listener = (state: MultiplayerClientState) => void;
type SnapshotListener = (snapshot: MultiplayerSnapshotData) => void;
type CutListener = (event: ServerKiteCutEvent) => void;
type VoadaClaimedListener = (ev: {
  cutId: string;
  claimedByPlayerId: string;
  claimedByPlayerName: string;
  method: 'aparo' | 'ground' | 'marimba' | 'hand_line';
}) => void;
type EconomySyncListener = (inventory: InventoryState, stats: PlayerStats, reason?: string) => void;

function nextActionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

class MultiplayerClientManager {
  // Token kept strictly in JS memory (never localStorage/sessionStorage)
  private token: string | null = null;
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private shouldKeepWsOpen = false;
  private actionSeq = 0;

  private state: MultiplayerClientState = {
    connected: false,
    account: null,
    inventory: null,
    publicRooms: [],
    currentRoom: null,
    inGameOnline: false,
    chatMessages: [],
    chatError: null,
    mutedPlayerIds: [],
    pingMs: null,
  };

  private listeners = new Set<Listener>();
  private snapshotListeners = new Set<SnapshotListener>();
  private cutListeners = new Set<CutListener>();
  private voadaClaimedListeners = new Set<VoadaClaimedListener>();
  private economySyncListeners = new Set<EconomySyncListener>();

  public getState(): MultiplayerClientState {
    return this.state;
  }

  public isOnlineSessionActive(): boolean {
    return Boolean(this.token && this.state.currentRoom && this.state.inGameOnline);
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public onSnapshot(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  public onKiteCut(listener: CutListener): () => void {
    this.cutListeners.add(listener);
    return () => {
      this.cutListeners.delete(listener);
    };
  }

  public onVoadaClaimed(listener: VoadaClaimedListener): () => void {
    this.voadaClaimedListeners.add(listener);
    return () => {
      this.voadaClaimedListeners.delete(listener);
    };
  }

  public onEconomySync(listener: EconomySyncListener): () => void {
    this.economySyncListeners.add(listener);
    return () => {
      this.economySyncListeners.delete(listener);
    };
  }

  private emit(): void {
    for (const l of this.listeners) {
      l(this.state);
    }
  }

  private patchState(partial: Partial<MultiplayerClientState>): void {
    this.state = { ...this.state, ...partial };
    this.emit();
  }

  public connectLobbySocket(): void {
    this.shouldKeepWsOpen = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.openWebSocket();
  }

  public disconnectSocket(): void {
    this.shouldKeepWsOpen = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.patchState({ connected: false, pingMs: null });
  }

  private openWebSocket(): void {
    if (typeof window === 'undefined') return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/multiplayer`;
    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.patchState({ connected: true });
        this.sendWs({ type: 'subscribe_rooms' });
        if (this.token) {
          this.sendWs({ type: 'auth', token: this.token });
        }
        if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.sendWs({ type: 'ping', clientTimeMs: Date.now() });
        }, 5000);
      });

      ws.addEventListener('message', (ev) => {
        let msg: WsServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as WsServerMessage;
        } catch {
          return;
        }
        this.handleServerMessage(msg);
      });

      ws.addEventListener('close', () => {
        if (this.ws === ws) this.ws = null;
        if (this.pingTimer !== null) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.patchState({ connected: false });
        if (this.shouldKeepWsOpen && this.reconnectTimer === null) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            if (this.shouldKeepWsOpen) this.openWebSocket();
          }, 1500);
        }
      });
    } catch {
      this.patchState({ connected: false });
    }
  }

  private sendWs(msg: WsClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private handleServerMessage(msg: WsServerMessage): void {
    switch (msg.type) {
      case 'pong': {
        const rtt = Math.max(1, Date.now() - msg.clientTimeMs);
        this.patchState({ pingMs: rtt });
        break;
      }
      case 'rooms:list': {
        this.patchState({ publicRooms: msg.rooms });
        break;
      }
      case 'room:state': {
        this.patchState({
          currentRoom: msg.room,
          chatMessages: msg.room ? this.state.chatMessages : [],
          inGameOnline: msg.room ? this.state.inGameOnline : false,
        });
        break;
      }
      case 'room:snapshot': {
        const snap: MultiplayerSnapshotData = {
          roomId: msg.roomId,
          serverTimeMs: msg.serverTimeMs,
          players: msg.players,
          cruzos: msg.cruzos,
          cutKites: msg.cutKites,
        };
        for (const l of this.snapshotListeners) {
          l(snap);
        }
        break;
      }
      case 'kite:cut': {
        for (const l of this.cutListeners) {
          l(msg.event);
        }
        break;
      }
      case 'voada:claimed': {
        for (const l of this.voadaClaimedListeners) {
          l({
            cutId: msg.cutId,
            claimedByPlayerId: msg.claimedByPlayerId,
            claimedByPlayerName: msg.claimedByPlayerName,
            method: msg.method,
          });
        }
        break;
      }
      case 'economy:sync': {
        const prevAcc = this.state.account;
        this.patchState({
          inventory: msg.inventory,
          account: prevAcc
            ? { ...prevAcc, coins: msg.inventory.coins, stats: msg.stats }
            : prevAcc,
        });
        for (const l of this.economySyncListeners) {
          l(msg.inventory, msg.stats, msg.reason);
        }
        break;
      }
      case 'chat:history': {
        this.patchState({ chatMessages: msg.messages, chatError: null });
        break;
      }
      case 'chat:msg': {
        const next = [...this.state.chatMessages, msg.message];
        if (next.length > 80) next.splice(0, next.length - 80);
        this.patchState({ chatMessages: next, chatError: null });
        break;
      }
      case 'chat:error': {
        this.patchState({ chatError: msg.error });
        break;
      }
      default:
        break;
    }
  }

  private authHeaders(): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.token) h.Authorization = `Bearer ${this.token}`;
    return h;
  }

  public async enterAsGuest(
    username: string,
    appearance?: PlayerAppearanceConfig,
  ): Promise<{ ok: boolean; error?: string }> {
    const resp = await fetch('/api/multiplayer/guest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, appearance }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      token?: string;
      account?: MultiplayerAccountSummary;
      inventory?: InventoryState;
      error?: string;
    };
    if (!resp.ok || !data.token || !data.account || !data.inventory) {
      return { ok: false, error: data.error ?? 'Falha ao entrar como convidado.' };
    }
    this.token = data.token;
    this.patchState({
      account: data.account,
      inventory: data.inventory,
    });
    this.connectLobbySocket();
    this.sendWs({ type: 'auth', token: this.token });
    return { ok: true };
  }

  public async registerAccount(
    username: string,
    password: string,
    appearance?: PlayerAppearanceConfig,
  ): Promise<{ ok: boolean; error?: string }> {
    const resp = await fetch('/api/multiplayer/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, appearance }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      token?: string;
      account?: MultiplayerAccountSummary;
      inventory?: InventoryState;
      error?: string;
    };
    if (!resp.ok || !data.token || !data.account || !data.inventory) {
      return { ok: false, error: data.error ?? 'Falha ao cadastrar conta.' };
    }
    this.token = data.token;
    this.patchState({
      account: data.account,
      inventory: data.inventory,
    });
    this.connectLobbySocket();
    this.sendWs({ type: 'auth', token: this.token });
    return { ok: true };
  }

  public async loginAccount(
    username: string,
    password: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const resp = await fetch('/api/multiplayer/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      token?: string;
      account?: MultiplayerAccountSummary;
      inventory?: InventoryState;
      error?: string;
    };
    if (!resp.ok || !data.token || !data.account || !data.inventory) {
      return { ok: false, error: data.error ?? 'Usuário ou senha incorretos.' };
    }
    this.token = data.token;
    this.patchState({
      account: data.account,
      inventory: data.inventory,
    });
    this.connectLobbySocket();
    this.sendWs({ type: 'auth', token: this.token });
    return { ok: true };
  }

  public logoutAccount(): void {
    if (this.state.currentRoom) {
      void this.leaveRoom();
    }
    this.token = null;
    this.sendWs({ type: 'auth', token: undefined });
    this.patchState({
      account: null,
      inventory: null,
      currentRoom: null,
      inGameOnline: false,
      chatMessages: [],
    });
  }

  public async syncAppearance(appearance: PlayerAppearanceConfig): Promise<void> {
    if (!this.token) return;
    try {
      const resp = await fetch('/api/multiplayer/appearance', {
        method: 'PUT',
        headers: this.authHeaders(),
        body: JSON.stringify({ appearance }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { account?: MultiplayerAccountSummary };
        if (data.account) {
          this.patchState({ account: data.account });
        }
      }
    } catch {
      // ignore offline
    }
  }

  public async fetchRooms(mapId?: PlayableMapId, code?: string): Promise<{
    rooms: RoomSummary[];
    privatePreview: RoomSummary | null;
  }> {
    const params = new URLSearchParams();
    if (mapId) params.set('mapId', mapId);
    if (code) params.set('code', code);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const resp = await fetch(`/api/multiplayer/rooms${qs}`);
    if (!resp.ok) {
      return { rooms: this.state.publicRooms, privatePreview: null };
    }
    const data = (await resp.json()) as {
      rooms: RoomSummary[];
      privatePreview: RoomSummary | null;
    };
    if (!mapId) {
      this.patchState({ publicRooms: data.rooms });
    }
    return data;
  }

  public async createRoom(input: {
    name: string;
    mapId: PlayableMapId;
    isPrivate: boolean;
    code?: string;
  }): Promise<{ ok: boolean; room?: RoomDetails; error?: string }> {
    if (!this.token) {
      return { ok: false, error: 'Entre com seu apelido ou conta primeiro.' };
    }
    const resp = await fetch('/api/multiplayer/rooms', {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      room?: RoomDetails;
      error?: string;
    };
    if (!resp.ok || !data.room) {
      return { ok: false, error: data.error ?? 'Não foi possível criar a sala.' };
    }
    this.patchState({ currentRoom: data.room, chatMessages: [] });
    return { ok: true, room: data.room };
  }

  public async joinRoom(input: {
    roomId?: string;
    code?: string;
  }): Promise<{ ok: boolean; room?: RoomDetails; error?: string }> {
    if (!this.token) {
      return { ok: false, error: 'Entre com seu apelido ou conta primeiro.' };
    }
    const resp = await fetch('/api/multiplayer/rooms/join', {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify(input),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      room?: RoomDetails;
      error?: string;
    };
    if (!resp.ok || !data.room) {
      return { ok: false, error: data.error ?? 'Não foi possível entrar na sala.' };
    }
    this.patchState({ currentRoom: data.room, chatMessages: [] });
    return { ok: true, room: data.room };
  }

  public async leaveRoom(): Promise<void> {
    this.patchState({
      currentRoom: null,
      inGameOnline: false,
      chatMessages: [],
      chatError: null,
    });
    if (!this.token) return;
    try {
      await fetch('/api/multiplayer/rooms/leave', {
        method: 'POST',
        headers: this.authHeaders(),
      });
    } catch {
      // ignore
    }
  }

  public setInGameOnline(active: boolean): void {
    if (this.state.inGameOnline !== active) {
      this.patchState({ inGameOnline: active });
    }
  }

  public sendGameplayState(payload: Omit<ClientGameplayStatePayload, 'seq'>): void {
    if (!this.token || !this.state.currentRoom) return;
    this.actionSeq += 1;
    this.sendWs({
      type: 'state:update',
      payload: {
        ...payload,
        seq: this.actionSeq,
      },
    });
  }

  public sendSelfLoseKite(input: {
    reason: 'wire' | 'manual';
    cutParamPlayer: number;
    kitePos: [number, number, number];
    kiteVel: [number, number, number];
    kiteYaw: number;
    kitePitch: number;
    kiteRoll: number;
    trailingLineMeters: number;
    rabiolaMeters: number;
  }): void {
    if (!this.token || !this.state.currentRoom) return;
    this.sendWs({
      type: 'kite:self_lose',
      ...input,
    });
  }

  public claimVoada(
    cutId: string,
    method: 'aparo' | 'ground' | 'marimba' | 'hand_line',
    addToInventory: boolean,
  ): void {
    if (!this.token || !this.state.currentRoom) return;
    this.sendWs({
      type: 'voada:claim',
      cutId,
      method,
      addToInventory,
    });
  }

  public sendChatMessage(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (!this.token || !this.state.currentRoom) {
      this.patchState({ chatError: 'Entre em uma sala para usar o chat.' });
      return;
    }
    this.patchState({ chatError: null });
    this.sendWs({ type: 'chat:send', text: trimmed });
  }

  public toggleMutePlayer(playerId: string): void {
    const set = new Set(this.state.mutedPlayerIds);
    if (set.has(playerId)) set.delete(playerId);
    else set.add(playerId);
    this.patchState({ mutedPlayerIds: Array.from(set) });
  }

  public isPlayerMuted(playerId: string): boolean {
    return this.state.mutedPlayerIds.includes(playerId);
  }

  public async reportPlayer(
    targetPlayerId: string,
    targetName: string,
    reason: string,
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.token) return { ok: false, error: 'Sessão inválida.' };
    const resp = await fetch('/api/multiplayer/report', {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify({ targetPlayerId, targetName, reason }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error ?? 'Falha ao enviar denúncia.' };
    }
    return { ok: true };
  }

  public async performEconomyAction(
    mapId: PlayableMapId,
    action: EconomyActionPayload,
  ): Promise<EconomyActionResponse> {
    if (!this.token) {
      return {
        ok: false,
        error: 'Não conectado ao servidor multiplayer.',
        inventory: this.state.inventory!,
        stats: this.state.account?.stats ?? { cuts: 0, aparas: 0, losses: 0, wins: 0, matchesPlayed: 0 },
      };
    }
    const resp = await fetch('/api/multiplayer/economy', {
      method: 'POST',
      headers: this.authHeaders(),
      body: JSON.stringify({
        actionId: nextActionId(),
        mapId,
        action,
      }),
    });
    const data = (await resp.json()) as EconomyActionResponse;
    if (data.inventory) {
      const prevAcc = this.state.account;
      this.patchState({
        inventory: data.inventory,
        account: prevAcc
          ? { ...prevAcc, coins: data.inventory.coins, stats: data.stats }
          : prevAcc,
      });
      for (const l of this.economySyncListeners) {
        l(data.inventory, data.stats, 'economy_action');
      }
    }
    return data;
  }
}

export const multiplayerClient = new MultiplayerClientManager();
