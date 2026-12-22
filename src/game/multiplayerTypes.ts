import type { BambooId } from './shopCatalog';
import type { PlayerAppearanceConfig } from './characterAppearance';
import type { KiteCustomizationConfig, KiteModelId, RodFinishId } from './kiteCustomization';
import type { InventoryState } from './kiteInventory';
import type { MarimbaColorId, MarimbaId } from './marimbaCatalog';
import type { MarimbaPhase } from './marimbaPhysics';
import type { PlayableMapId } from './types';

export const MAX_PLAYERS_PER_ROOM = 20;

export interface MultiplayerMapOption {
  id: PlayableMapId;
  name: string;
  subtitle: string;
  kiteRuleNote: string;
}

export const MULTIPLAYER_MAPS: MultiplayerMapOption[] = [
  {
    id: 'bairro_livre',
    name: 'Bairro + Favela',
    subtitle: 'Lajes, ruas, becos, campinho e morro da comunidade',
    kiteRuleNote: 'Todas as pipas liberadas',
  },
  {
    id: 'pipao_rabioludo',
    name: 'Canavial de Canas',
    subtitle: 'Estradas de terra, vento forte, carros e arena aberta',
    kiteRuleNote: 'Somente pipão / pipa comum',
  },
  {
    id: 'festival',
    name: 'Festival',
    subtitle: 'Campo de festival com céu aberto para grandes disputas',
    kiteRuleNote: 'Todas as pipas liberadas',
  },
  {
    id: 'morros_estrada',
    name: 'Morros',
    subtitle: 'Morros rurais, estrada de terra e pipas presas nos fios e árvores',
    kiteRuleNote: 'Todas as pipas liberadas',
  },
];

export function getMultiplayerMapName(mapId: PlayableMapId): string {
  return MULTIPLAYER_MAPS.find((m) => m.id === mapId)?.name ?? mapId;
}

export interface PlayerStats {
  cuts: number;
  aparas: number;
  losses: number;
  wins: number;
  matchesPlayed: number;
}

export interface MultiplayerAccountSummary {
  id: string;
  username: string;
  isGuest: boolean;
  stats: PlayerStats;
  coins: number;
  appearance: PlayerAppearanceConfig;
}

export interface RoomPlayerSummary {
  id: string;
  username: string;
  isHost: boolean;
  stats: PlayerStats;
  appearance: PlayerAppearanceConfig;
  equippedKiteModelId: KiteModelId | null;
  equippedKiteName: string | null;
  kiteMode: 'stowed' | 'flying' | 'lost';
}

export interface RoomSummary {
  id: string;
  name: string;
  mapId: PlayableMapId;
  mapName: string;
  isPrivate: boolean;
  maxPlayers: number;
  playerCount: number;
  availableSlots: number;
  isFull: boolean;
  hostId: string;
  hostName: string;
  createdAt: string;
}

export interface RoomDetails extends RoomSummary {
  code?: string;
  players: RoomPlayerSummary[];
}

export type RemoteHumanAnimMode =
  | 'idle'
  | 'walk'
  | 'run'
  | 'airborne'
  | 'bike'
  | 'car'
  | 'kite_launching'
  | 'kite_collecting'
  | 'kite_pickup_ground'
  | 'kite_flying'
  | 'kite_reeling_broken'
  | 'kite_shocked'
  | 'recovering'
  | 'bamboo'
  | 'marimba';

export interface PlayerPosePacket {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  sprinting: boolean;
  animMode: RemoteHumanAnimMode;
  walkDistance: number;
  speedMps: number;
  isPulling: boolean;
  isReelingIn: boolean;
  isLettingOut: boolean;
  windingPhase: number;
  launchProgress: number;
  collectProgress: number;
  pickupProgress: number;
  bambooSwingAlpha: number;
  marimbaPhase: MarimbaPhase;
  marimbaChargeAlpha: number;
  marimbaThrowAlpha: number;
  marimbaReelPhase: number;
  marimbaTipPos: [number, number, number] | null;
  isRidingBike: boolean;
  bikeSteerAngle: number;
  bikeLeanRoll: number;
  isDrivingCar: boolean;
  carX: number;
  carY: number;
  carZ: number;
  carYaw: number;
  carColorHex: number;
  equippedCarretilhaId: string | null;
  equippedManivelaId: string | null;
  equippedBambooId: BambooId | null;
  equippedMarimbaSpecId: MarimbaId | null;
  equippedMarimbaColorId: MarimbaColorId | null;
  equippedKiteModelId: KiteModelId | null;
  equippedKiteName: string | null;
  equippedKiteCustomization: KiteCustomizationConfig | null;
  equippedRabiolaStyleId: string;
  equippedRabiolaMeters: number;
  equippedLinhaId: string;
  lineFillRatio: number;
  hasHeldKite: boolean;
}

export interface KiteSyncPacket {
  mode: 'stowed' | 'flying' | 'lost';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  bicoAngle: number;
  windX: number;
  windY: number;
  windZ: number;
  windSpeedKmh: number;
  lineLength: number;
  tension: number;
  isPulling: boolean;
  isSpinning: boolean;
  desbiqueActive: boolean;
  desbiquePulse: number;
  rabiolaMeters: number;
  rabiolaStyleId: string;
  kiteScale: number;
  lineColorHex: number;
  // Sampled 3D points along KitePhysicalLine from reel exit (index 0) to bridle knot (last)
  linePoints: Array<[number, number, number]>;
}

export interface ClientGameplayStatePayload {
  pose: PlayerPosePacket;
  kite: KiteSyncPacket;
  seq: number;
}

export interface RemotePlayerStateSnapshot {
  playerId: string;
  username: string;
  stats: PlayerStats;
  appearance: PlayerAppearanceConfig;
  pose: PlayerPosePacket;
  kite: KiteSyncPacket;
  serverTimeMs: number;
}

export interface CruzoSyncPair {
  id: string;
  playerAId: string;
  playerBId: string;
  playerAName: string;
  playerBName: string;
  contactX: number;
  contactY: number;
  contactZ: number;
  sA: number;
  sB: number;
  damageA: number;
  damageB: number;
  progressPct: number;
  contactPhase: 'sliding' | 'locked_one' | 'locked_two';
}

export interface ServerCutKiteSnapshot {
  cutId: string;
  kiteName: string;
  modelId: KiteModelId;
  customization: KiteCustomizationConfig;
  kiteScale: number;
  rabiolaMeters: number;
  rabiolaStyleId: string;
  lineId: string;
  lineColorHex: number;
  trailingLineMeters: number;
  fromPlayerId: string;
  fromPlayerName: string;
  cutByPlayerId: string | null;
  cutByPlayerName: string | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  phase: 'falling' | 'landed' | 'claimed';
  claimedByPlayerId: string | null;
  createdAt: number;
}

export interface ServerKiteCutEvent {
  cutId: string;
  winnerId: string | null;
  winnerName: string | null;
  loserId: string;
  loserName: string;
  kiteName: string;
  cutParamLoser: number;
  rewardCoins: number;
  cutKite: ServerCutKiteSnapshot;
  reason: 'cruzo' | 'wire' | 'manual';
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  system?: boolean;
}

export type EconomyActionPayload =
  | { type: 'buy_kite'; modelId: KiteModelId }
  | { type: 'sell_kite'; instanceId: string }
  | { type: 'equip_kite'; instanceId: string }
  | { type: 'unequip_kite' }
  | { type: 'buy_seda'; sedaId: string }
  | { type: 'apply_seda'; instanceId: string; sedaId: string }
  | { type: 'unequip_seda'; instanceId: string }
  | { type: 'buy_carretilha'; carretilhaId: string }
  | { type: 'buy_manivela'; manivelaId: string }
  | { type: 'buy_linha'; lineId: string }
  | { type: 'refill_linha'; lineId: string }
  | { type: 'equip_gear'; gearId: string }
  | { type: 'unequip_carretilha' }
  | { type: 'unequip_manivela' }
  | { type: 'buy_rod_finish'; finishId: RodFinishId }
  | { type: 'buy_rabiola'; meters: number; styleId: string }
  | { type: 'equip_rabiola_style'; styleId: string }
  | { type: 'adjust_rabiola_meters'; instanceId: string; deltaMeters: number }
  | { type: 'update_kite_customization'; instanceId: string; config: KiteCustomizationConfig }
  | { type: 'buy_bike'; bikeId: string }
  | { type: 'equip_bike'; bikeId: string }
  | { type: 'buy_bamboo'; bambooId: string }
  | { type: 'equip_bamboo'; bambooId: string | null }
  | { type: 'buy_marimba'; specId: MarimbaId; colorId: MarimbaColorId }
  | { type: 'equip_marimba'; instanceId: string | null }
  | { type: 'unequip_marimba' };

export interface EconomyActionResponse {
  ok: boolean;
  error?: string;
  inventory: InventoryState;
  stats: PlayerStats;
  result?: unknown;
}

export type WsClientMessage =
  | { type: 'auth'; token?: string }
  | { type: 'ping'; clientTimeMs: number }
  | { type: 'subscribe_rooms' }
  | { type: 'state:update'; payload: ClientGameplayStatePayload }
  | {
      type: 'kite:self_lose';
      reason: 'wire' | 'manual';
      cutParamPlayer: number;
      kitePos: [number, number, number];
      kiteVel: [number, number, number];
      kiteYaw: number;
      kitePitch: number;
      kiteRoll: number;
      trailingLineMeters: number;
      rabiolaMeters: number;
    }
  | {
      type: 'voada:claim';
      cutId: string;
      method: 'aparo' | 'ground' | 'marimba' | 'hand_line';
      addToInventory: boolean;
    }
  | { type: 'chat:send'; text: string };

export type WsServerMessage =
  | { type: 'auth:ok'; playerId: string | null; serverTimeMs: number }
  | { type: 'pong'; clientTimeMs: number; serverTimeMs: number }
  | { type: 'rooms:list'; rooms: RoomSummary[] }
  | { type: 'room:state'; room: RoomDetails | null }
  | {
      type: 'room:snapshot';
      roomId: string;
      serverTimeMs: number;
      players: RemotePlayerStateSnapshot[];
      cruzos: CruzoSyncPair[];
      cutKites: ServerCutKiteSnapshot[];
    }
  | { type: 'kite:cut'; event: ServerKiteCutEvent }
  | {
      type: 'voada:claimed';
      cutId: string;
      claimedByPlayerId: string;
      claimedByPlayerName: string;
      method: 'aparo' | 'ground' | 'marimba' | 'hand_line';
    }
  | {
      type: 'economy:sync';
      inventory: InventoryState;
      stats: PlayerStats;
      reason?: string;
    }
  | { type: 'chat:history'; roomId: string; messages: ChatMessage[] }
  | { type: 'chat:msg'; message: ChatMessage }
  | { type: 'chat:error'; error: string }
  | { type: 'notice'; message: string; level?: 'info' | 'warn' | 'error' };
