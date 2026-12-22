import type { Express, NextFunction, Request, Response } from 'express';
import type { Server as HttpServer } from 'node:http';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import { WebSocket, WebSocketServer } from 'ws';
import { hashPasscode, verifyPasscode } from '../game/adminAuth.ts';
import { isValidBikeId, type BikeId } from '../game/bikeCatalog.ts';
import {
  createDefaultPlayerAppearance,
  sanitizePlayerAppearance,
  type PlayerAppearanceConfig,
} from '../game/characterAppearance.ts';
import {
  createDefaultCustomizationForModel,
  type KiteCustomizationConfig,
  type KiteModelId,
  type RodFinishId,
} from '../game/kiteCustomization.ts';
import { findClosestPolylineCrossing, CRUZO_CONSTANTS } from '../game/kiteCruzo.ts';
import {
  addCapturedKiteToInventory,
  adjustKiteRabiolaMeters,
  applyOwnedSedaToKite,
  buyBambooFromShop,
  buyBikeFromShop,
  buyCarretilhaFromShop,
  buyKiteFromShop,
  buyLinhaFromShop,
  buyManivelaFromShop,
  buyMarimbaFromShop,
  buyRabiolaPack,
  buyRodFinishFromShop,
  buySedaFromShop,
  cloneInventoryState,
  consumeLineStockMeters,
  createInitialInventoryState,
  creditCoins,
  detachLostKiteFromInventory,
  equipBamboo,
  equipBike,
  equipGearItem,
  equipKite,
  equipMarimba,
  equipRabiolaStyle,
  getEquippedKite,
  KITE_CATALOG,
  refillLinhaFromShop,
  sellKiteFromInventory,
  unequipCarretilha,
  unequipKite,
  unequipManivela,
  unequipMarimba,
  unequipSedaFromKite,
  updateOwnedKiteCustomization,
  type InventoryState,
} from '../game/kiteInventory.ts';
import { getMapSpawnPoint } from '../game/gameSettings.ts';
import { computeLineDuelRates, getLineTypeSpec } from '../game/kiteLineTypes.ts';
import { evaluateWindFieldAt } from '../game/kitePhysics.ts';
import { isKiteModelAllowedInMap, MAP_PLAYABLE_BOUNDS } from '../game/mapPartition.ts';
import { terrainHeightAt } from '../game/worldLayout.ts';
import {
  isValidMarimbaColorId,
  isValidMarimbaId,
} from '../game/marimbaCatalog.ts';
import {
  getMultiplayerMapName,
  MAX_PLAYERS_PER_ROOM,
  type ChatMessage,
  type ClientGameplayStatePayload,
  type CruzoSyncPair,
  type EconomyActionPayload,
  type KiteSyncPacket,
  type MultiplayerAccountSummary,
  type PlayerPosePacket,
  type PlayerStats,
  type RemotePlayerStateSnapshot,
  type RoomDetails,
  type RoomPlayerSummary,
  type RoomSummary,
  type ServerCutKiteSnapshot,
  type ServerKiteCutEvent,
  type WsClientMessage,
  type WsServerMessage,
} from '../game/multiplayerTypes.ts';
import { isValidBambooId, type BambooId } from '../game/shopCatalog.ts';
import type { PlayableMapId } from '../game/types.ts';

const PLAYER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ROOM_TICK_HZ = 20;
const ROOM_TICK_MS = 1000 / ROOM_TICK_HZ;
const CUT_REWARD_COINS = 15;
const CUT_KITE_MAX_AGE_MS = 90_000;
const CHAT_HISTORY_LIMIT = 60;
const CHAT_RATE_WINDOW_MS = 6_000;
const CHAT_RATE_MAX_MSGS = 4;
const REPORT_RATE_WINDOW_MS = 60_000;
const REPORT_RATE_MAX = 5;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface StoredPlayerAccount {
  id: string;
  username: string;
  usernameKey: string;
  isGuest: boolean;
  passwordHash: string | null;
  stats: PlayerStats;
  inventory: InventoryState;
  appearance: PlayerAppearanceConfig;
  createdAt: string;
  updatedAt: string;
}

interface StoredReportRecord {
  id: string;
  reporterId: string;
  reporterName: string;
  targetPlayerId: string;
  targetName: string;
  roomId: string | null;
  reason: string;
  createdAt: string;
}

interface PlayerTokenPayload {
  sub: string;
  username: string;
  isGuest: boolean;
  iat: number;
  exp: number;
  jti: string;
  purpose: 'mp_player';
}

interface RoomPlayerRuntime {
  accountId: string;
  username: string;
  pose: PlayerPosePacket;
  kite: KiteSyncPacket;
  lastStateAtMs: number;
  joinedAtMs: number;
  recentChatTimestamps: number[];
  lastChatText: string;
  lastChatAtMs: number;
}

interface ServerCruzoRuntime {
  id: string;
  playerAId: string;
  playerBId: string;
  sA: number;
  sB: number;
  damageA: number;
  damageB: number;
  contactX: number;
  contactY: number;
  contactZ: number;
  hasPrevContact: boolean;
  prevContactX: number;
  prevContactY: number;
  prevContactZ: number;
  lastSeenMs: number;
  elapsedSec: number;
  contactPhase: 'sliding' | 'locked_one' | 'locked_two';
}

interface ServerCutKiteRuntime extends ServerCutKiteSnapshot {
  groundFloorY: number;
}

interface RoomRuntime {
  id: string;
  name: string;
  mapId: PlayableMapId;
  isPrivate: boolean;
  code: string | null;
  maxPlayers: number;
  hostId: string;
  hostName: string;
  createdAt: string;
  players: Map<string, RoomPlayerRuntime>;
  cruzos: Map<string, ServerCruzoRuntime>;
  cutKites: Map<string, ServerCutKiteRuntime>;
  chatHistory: ChatMessage[];
}

interface WsClientSession {
  ws: WebSocket;
  playerId: string | null;
  subscribedRooms: boolean;
  lastAliveMs: number;
}

export interface MultiplayerServerOptions {
  sessionSecret: string;
  accountsFilePath: string;
  reportsFilePath: string;
  writeFileAtomic: (targetPath: string, content: string) => void;
  disableTickInterval?: boolean;
}

export interface MultiplayerController {
  stepAllRooms: (dtSec: number, nowMs?: number) => void;
  close: () => void;
  getRoomsSnapshot: () => RoomSummary[];
}

function isPlayableMapId(v: unknown): v is PlayableMapId {
  return (
    v === 'bairro_livre' ||
    v === 'pipao_rabioludo' ||
    v === 'festival' ||
    v === 'morros_estrada'
  );
}

function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 20);
}

function normalizeUsernameKey(username: string): string {
  return username.toLowerCase();
}

function sanitizeRoomName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 32);
}

function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function generateRoomCode(): string {
  const bytes = randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function createDefaultStats(): PlayerStats {
  return { cuts: 0, aparas: 0, losses: 0, wins: 0, matchesPlayed: 0 };
}

function cloneStats(s: PlayerStats): PlayerStats {
  return {
    cuts: Math.max(0, Math.floor(s.cuts || 0)),
    aparas: Math.max(0, Math.floor(s.aparas || 0)),
    losses: Math.max(0, Math.floor(s.losses || 0)),
    wins: Math.max(0, Math.floor(s.wins || 0)),
    matchesPlayed: Math.max(0, Math.floor(s.matchesPlayed || 0)),
  };
}

function signPlayerToken(
  account: StoredPlayerAccount,
  secret: string,
): { token: string; expiresAt: number } {
  const now = Date.now();
  const exp = now + PLAYER_TOKEN_TTL_MS;
  const payload: PlayerTokenPayload = {
    sub: account.id,
    username: account.username,
    isGuest: account.isGuest,
    iat: now,
    exp,
    jti: randomBytes(12).toString('hex'),
    purpose: 'mp_player',
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payloadB64).digest('base64url');
  return { token: `${payloadB64}.${sig}`, expiresAt: exp };
}

function verifyPlayerToken(
  token: string | null | undefined,
  secret: string,
): PlayerTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const payloadB64 = token.slice(0, dot);
  const sigB64 = token.slice(dot + 1);
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = createHmac('sha256', secret).update(payloadB64).digest('base64url');
  const a = Buffer.from(sigB64, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as Partial<PlayerTokenPayload>;
    if (
      parsed.purpose !== 'mp_player' ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return parsed as PlayerTokenPayload;
  } catch {
    return null;
  }
}

function getDefaultSpawnForMap(mapId: PlayableMapId): {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
} {
  const spawn = getMapSpawnPoint(mapId);
  return {
    x: spawn.x,
    y: terrainHeightAt(spawn.x, spawn.z),
    z: spawn.z,
    yaw: spawn.yaw,
    pitch: spawn.pitch,
  };
}

function buildDefaultPose(mapId: PlayableMapId, inv: InventoryState): PlayerPosePacket {
  const spawn = getDefaultSpawnForMap(mapId);
  const eq = getEquippedKite(inv);
  return {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: spawn.yaw,
    pitch: spawn.pitch,
    grounded: true,
    sprinting: false,
    animMode: 'idle',
    walkDistance: 0,
    speedMps: 0,
    isPulling: false,
    isReelingIn: false,
    isLettingOut: false,
    windingPhase: 0,
    launchProgress: 0,
    collectProgress: 0,
    pickupProgress: 0,
    bambooSwingAlpha: 0,
    marimbaPhase: 'idle',
    marimbaChargeAlpha: 0,
    marimbaThrowAlpha: 0,
    marimbaReelPhase: 0,
    marimbaTipPos: null,
    isRidingBike: false,
    bikeSteerAngle: 0,
    bikeLeanRoll: 0,
    isDrivingCar: false,
    carX: spawn.x,
    carY: spawn.y,
    carZ: spawn.z,
    carYaw: 0,
    carColorHex: 0xef4444,
    equippedCarretilhaId: inv.equippedCarretilhaId ?? null,
    equippedManivelaId: inv.equippedManivelaId ?? null,
    equippedBambooId: inv.equippedBambooId ?? null,
    equippedMarimbaSpecId: null,
    equippedMarimbaColorId: null,
    equippedKiteModelId: eq?.modelId ?? null,
    equippedKiteName: eq?.name ?? null,
    equippedKiteCustomization: eq?.customization ?? null,
    equippedRabiolaStyleId: inv.equippedRabiolaStyleId ?? 'classica',
    equippedRabiolaMeters: eq?.extraRabiolaMeters ?? 0,
    equippedLinhaId: inv.equippedLinhaId,
    lineFillRatio: 1,
    hasHeldKite: Boolean(eq),
  };
}

function buildDefaultKitePacket(mapId: PlayableMapId, inv: InventoryState): KiteSyncPacket {
  const spawn = getDefaultSpawnForMap(mapId);
  const lineSpec = getLineTypeSpec(inv.equippedLinhaId);
  return {
    mode: 'stowed',
    x: spawn.x,
    y: spawn.y + 1,
    z: spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    bicoAngle: 0,
    windX: 0,
    windY: 0,
    windZ: -5,
    windSpeedKmh: 22,
    lineLength: 0,
    tension: 0,
    isPulling: false,
    isSpinning: false,
    desbiqueActive: false,
    desbiquePulse: 0,
    rabiolaMeters: 0,
    rabiolaStyleId: inv.equippedRabiolaStyleId ?? 'classica',
    kiteScale: 2.2,
    lineColorHex: lineSpec.colorHex,
    linePoints: [],
  };
}

function sanitizeLinePoints(raw: unknown): Array<[number, number, number]> {
  if (!Array.isArray(raw)) return [];
  const out: Array<[number, number, number]> = [];
  const maxPts = Math.min(raw.length, 16);
  for (let i = 0; i < maxPts; i++) {
    const pt = raw[i];
    if (!Array.isArray(pt) || pt.length < 3) continue;
    const x = clampNum(pt[0], 0, -4000, 6000);
    const y = clampNum(pt[1], 0, -20, 2000);
    const z = clampNum(pt[2], 0, -4000, 6000);
    out.push([x, y, z]);
  }
  return out;
}

function sanitizeAppearance(
  raw: unknown,
  fallback: PlayerAppearanceConfig,
): PlayerAppearanceConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  return sanitizePlayerAppearance(raw);
}

function sanitizePoseAndKite(
  payload: ClientGameplayStatePayload,
  account: StoredPlayerAccount,
  mapId: PlayableMapId,
  prevPose: PlayerPosePacket,
  prevKite: KiteSyncPacket,
): { pose: PlayerPosePacket; kite: KiteSyncPacket } {
  const bounds = MAP_PLAYABLE_BOUNDS[mapId];
  const p = payload?.pose;
  const k = payload?.kite;
  const inv = account.inventory;
  const eq = getEquippedKite(inv);
  const lineSpec = getLineTypeSpec(inv.equippedLinhaId);

  const pose: PlayerPosePacket = p && typeof p === 'object'
    ? {
        x: clampNum(p.x, prevPose.x, bounds.minX - 60, bounds.maxX + 60),
        y: clampNum(p.y, prevPose.y, -20, 600),
        z: clampNum(p.z, prevPose.z, bounds.minZ - 60, bounds.maxZ + 60),
        vx: clampNum(p.vx, 0, -120, 120),
        vy: clampNum(p.vy, 0, -120, 120),
        vz: clampNum(p.vz, 0, -120, 120),
        yaw: clampNum(p.yaw, prevPose.yaw, -100, 100),
        pitch: clampNum(p.pitch, prevPose.pitch, -2, 2),
        grounded: Boolean(p.grounded),
        sprinting: Boolean(p.sprinting),
        animMode: typeof p.animMode === 'string' ? p.animMode : prevPose.animMode,
        walkDistance: clampNum(p.walkDistance, prevPose.walkDistance, 0, 1e9),
        speedMps: clampNum(p.speedMps, 0, 0, 150),
        isPulling: Boolean(p.isPulling),
        isReelingIn: Boolean(p.isReelingIn),
        isLettingOut: Boolean(p.isLettingOut),
        windingPhase: clampNum(p.windingPhase, 0, -1e6, 1e6),
        launchProgress: clampNum(p.launchProgress, 0, 0, 1),
        collectProgress: clampNum(p.collectProgress, 0, 0, 1),
        pickupProgress: clampNum(p.pickupProgress, 0, 0, 1),
        bambooSwingAlpha: clampNum(p.bambooSwingAlpha, 0, 0, 1),
        marimbaPhase:
          p.marimbaPhase === 'charging' ||
          p.marimbaPhase === 'flying' ||
          p.marimbaPhase === 'snagged_target' ||
          p.marimbaPhase === 'reeling'
            ? p.marimbaPhase
            : 'idle',
        marimbaChargeAlpha: clampNum(p.marimbaChargeAlpha, 0, 0, 1),
        marimbaThrowAlpha: clampNum(p.marimbaThrowAlpha, 0, 0, 1),
        marimbaReelPhase: clampNum(p.marimbaReelPhase, 0, -1e5, 1e5),
        marimbaTipPos:
          Array.isArray(p.marimbaTipPos) && p.marimbaTipPos.length >= 3
            ? [
                clampNum(p.marimbaTipPos[0], prevPose.x, -4000, 6000),
                clampNum(p.marimbaTipPos[1], prevPose.y, -20, 1000),
                clampNum(p.marimbaTipPos[2], prevPose.z, -4000, 6000),
              ]
            : null,
        isRidingBike: Boolean(p.isRidingBike) && inv.ownedBikes.length > 0,
        bikeSteerAngle: clampNum(p.bikeSteerAngle, 0, -1.5, 1.5),
        bikeLeanRoll: clampNum(p.bikeLeanRoll, 0, -1.2, 1.2),
        isDrivingCar: mapId === 'pipao_rabioludo' && Boolean(p.isDrivingCar),
        carX: clampNum(p.carX, prevPose.x, bounds.minX - 60, bounds.maxX + 60),
        carY: clampNum(p.carY, prevPose.y, -20, 400),
        carZ: clampNum(p.carZ, prevPose.z, bounds.minZ - 60, bounds.maxZ + 60),
        carYaw: clampNum(p.carYaw, 0, -100, 100),
        carColorHex: typeof p.carColorHex === 'number' && Number.isFinite(p.carColorHex) ? p.carColorHex >>> 0 : 0xef4444,
        // Server authoritative equipped items (fall back gently for recovered voada hand flight)
        equippedCarretilhaId: inv.equippedCarretilhaId ?? null,
        equippedManivelaId: inv.equippedManivelaId ?? null,
        equippedBambooId: inv.equippedBambooId ?? null,
        equippedMarimbaSpecId:
          inv.equippedMarimbaInstanceId
            ? (inv.ownedMarimbas ?? []).find((m) => m.instanceId === inv.equippedMarimbaInstanceId)
                ?.specId ?? null
            : null,
        equippedMarimbaColorId:
          inv.equippedMarimbaInstanceId
            ? (inv.ownedMarimbas ?? []).find((m) => m.instanceId === inv.equippedMarimbaInstanceId)
                ?.colorId ?? null
            : null,
        equippedKiteModelId:
          eq?.modelId ??
          (typeof p.equippedKiteModelId === 'string' && isKiteModelAllowedInMap(p.equippedKiteModelId as KiteModelId, mapId)
            ? (p.equippedKiteModelId as KiteModelId)
            : null),
        equippedKiteName: eq?.name ?? (typeof p.equippedKiteName === 'string' ? p.equippedKiteName.slice(0, 48) : null),
        equippedKiteCustomization: eq?.customization ?? p.equippedKiteCustomization ?? null,
        equippedRabiolaStyleId: inv.equippedRabiolaStyleId ?? 'classica',
        equippedRabiolaMeters: clampNum(p.equippedRabiolaMeters, eq?.extraRabiolaMeters ?? 0, 0, 120),
        equippedLinhaId: inv.equippedLinhaId,
        lineFillRatio: clampNum(p.lineFillRatio, 1, 0, 1),
        hasHeldKite: Boolean(p.hasHeldKite) && Boolean(eq || p.equippedKiteModelId),
      }
    : prevPose;

  const mode: KiteSyncPacket['mode'] =
    k && (k.mode === 'flying' || k.mode === 'stowed' || k.mode === 'lost')
      ? k.mode
      : prevKite.mode;

  const kite: KiteSyncPacket = k && typeof k === 'object'
    ? {
        mode,
        x: clampNum(k.x, pose.x, -4000, 6000),
        y: clampNum(k.y, pose.y + 1, -20, 2200),
        z: clampNum(k.z, pose.z, -4000, 6000),
        vx: clampNum(k.vx, 0, -180, 180),
        vy: clampNum(k.vy, 0, -180, 180),
        vz: clampNum(k.vz, 0, -180, 180),
        yaw: clampNum(k.yaw, 0, -100, 100),
        pitch: clampNum(k.pitch, 0, -20, 20),
        roll: clampNum(k.roll, 0, -20, 20),
        bicoAngle: clampNum(k.bicoAngle, 0, -20, 20),
        windX: clampNum(k.windX, 0, -60, 60),
        windY: clampNum(k.windY, 0, -30, 30),
        windZ: clampNum(k.windZ, -5, -60, 60),
        windSpeedKmh: clampNum(k.windSpeedKmh, 22, 0, 140),
        lineLength: clampNum(k.lineLength, 0, 0, 3500),
        tension: clampNum(k.tension, 0, 0, 1),
        isPulling: Boolean(k.isPulling),
        isSpinning: Boolean(k.isSpinning),
        desbiqueActive: Boolean(k.desbiqueActive),
        desbiquePulse: clampNum(k.desbiquePulse, 0, 0, 1),
        rabiolaMeters: clampNum(k.rabiolaMeters, 0, 0, 120),
        rabiolaStyleId: inv.equippedRabiolaStyleId ?? 'classica',
        kiteScale: clampNum(k.kiteScale, 2.2, 1.4, 3.8),
        lineColorHex: lineSpec.colorHex,
        linePoints: mode === 'flying' ? sanitizeLinePoints(k.linePoints) : [],
      }
    : prevKite;

  return { pose, kite };
}

function getPairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}::${idB}` : `${idB}::${idA}`;
}

export function attachMultiplayerServer(
  httpServer: HttpServer,
  app: Express,
  options: MultiplayerServerOptions,
): MultiplayerController {
  const { sessionSecret, accountsFilePath, reportsFilePath, writeFileAtomic } = options;

  const accounts = new Map<string, StoredPlayerAccount>();
  const usernameToId = new Map<string, string>();
  const processedActionIds = new Map<string, string[]>(); // accountId -> bounded recent actionIds
  const rooms = new Map<string, RoomRuntime>();
  const playerRoomId = new Map<string, string>();
  const wsSessions = new Set<WsClientSession>();
  const reportBuckets = new Map<string, number[]>();

  // Load persisted accounts
  try {
    if (fs.existsSync(accountsFilePath)) {
      const raw = JSON.parse(fs.readFileSync(accountsFilePath, 'utf8')) as {
        accounts?: StoredPlayerAccount[];
      };
      if (Array.isArray(raw.accounts)) {
        for (const acc of raw.accounts) {
          if (!acc || typeof acc.id !== 'string' || typeof acc.username !== 'string') continue;
          const normalized: StoredPlayerAccount = {
            ...acc,
            usernameKey: normalizeUsernameKey(acc.username),
            stats: cloneStats(acc.stats ?? createDefaultStats()),
            inventory: cloneInventoryState(acc.inventory),
            appearance: sanitizeAppearance(acc.appearance, createDefaultPlayerAppearance()),
          };
          accounts.set(normalized.id, normalized);
          if (!normalized.isGuest) {
            usernameToId.set(normalized.usernameKey, normalized.id);
          }
        }
      }
    }
  } catch {
    // Start fresh if storage missing/corrupt
  }

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  const persistAccountsNow = () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      const list = Array.from(accounts.values()).filter((a) => !a.isGuest || a.stats.cuts > 0 || a.stats.aparas > 0);
      writeFileAtomic(accountsFilePath, JSON.stringify({ version: 1, accounts: list }));
    } catch {
      // ignore disk errors
    }
  };
  const schedulePersistAccounts = () => {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      persistAccountsNow();
    }, 800);
  };

  const persistReport = (record: StoredReportRecord) => {
    try {
      let existing: StoredReportRecord[] = [];
      if (fs.existsSync(reportsFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(reportsFilePath, 'utf8')) as {
          reports?: StoredReportRecord[];
        };
        if (Array.isArray(parsed.reports)) existing = parsed.reports;
      }
      existing.push(record);
      if (existing.length > 500) {
        existing = existing.slice(existing.length - 500);
      }
      writeFileAtomic(reportsFilePath, JSON.stringify({ version: 1, reports: existing }, null, 2));
    } catch {
      // ignore
    }
  };

  const toAccountSummary = (acc: StoredPlayerAccount): MultiplayerAccountSummary => ({
    id: acc.id,
    username: acc.username,
    isGuest: acc.isGuest,
    stats: cloneStats(acc.stats),
    coins: acc.inventory.coins,
    appearance: acc.appearance,
  });

  const toRoomSummary = (room: RoomRuntime): RoomSummary => ({
    id: room.id,
    name: room.name,
    mapId: room.mapId,
    mapName: getMultiplayerMapName(room.mapId),
    isPrivate: room.isPrivate,
    maxPlayers: room.maxPlayers,
    playerCount: room.players.size,
    availableSlots: Math.max(0, room.maxPlayers - room.players.size),
    isFull: room.players.size >= room.maxPlayers,
    hostId: room.hostId,
    hostName: room.hostName,
    createdAt: room.createdAt,
  });

  const toRoomDetails = (room: RoomRuntime, includeCode: boolean): RoomDetails => {
    const players: RoomPlayerSummary[] = [];
    for (const rp of room.players.values()) {
      const acc = accounts.get(rp.accountId);
      if (!acc) continue;
      players.push({
        id: acc.id,
        username: acc.username,
        isHost: acc.id === room.hostId,
        stats: cloneStats(acc.stats),
        appearance: acc.appearance,
        equippedKiteModelId: rp.pose.equippedKiteModelId,
        equippedKiteName: rp.pose.equippedKiteName,
        kiteMode: rp.kite.mode,
      });
    }
    return {
      ...toRoomSummary(room),
      code: includeCode && room.isPrivate && room.code ? room.code : undefined,
      players,
    };
  };

  const sendWs = (ws: WebSocket, msg: WsServerMessage) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  };

  const sendToPlayer = (playerId: string, msg: WsServerMessage) => {
    for (const s of wsSessions) {
      if (s.playerId === playerId) {
        sendWs(s.ws, msg);
      }
    }
  };

  const broadcastToRoom = (roomId: string, msg: WsServerMessage) => {
    const room = rooms.get(roomId);
    if (!room) return;
    const payload = JSON.stringify(msg);
    for (const s of wsSessions) {
      if (s.playerId && room.players.has(s.playerId) && s.ws.readyState === WebSocket.OPEN) {
        s.ws.send(payload);
      }
    }
  };

  const getPublicRoomsList = (mapIdFilter?: PlayableMapId): RoomSummary[] => {
    const list: RoomSummary[] = [];
    for (const room of rooms.values()) {
      if (room.isPrivate) continue;
      if (mapIdFilter && room.mapId !== mapIdFilter) continue;
      list.push(toRoomSummary(room));
    }
    list.sort((a, b) => b.playerCount - a.playerCount || a.createdAt.localeCompare(b.createdAt));
    return list;
  };

  const broadcastRoomsList = () => {
    const list = getPublicRoomsList();
    const payload = JSON.stringify({ type: 'rooms:list', rooms: list } satisfies WsServerMessage);
    for (const s of wsSessions) {
      if (s.subscribedRooms && s.ws.readyState === WebSocket.OPEN) {
        s.ws.send(payload);
      }
    }
  };

  const broadcastRoomState = (room: RoomRuntime) => {
    const msg: WsServerMessage = {
      type: 'room:state',
      room: toRoomDetails(room, true),
    };
    broadcastToRoom(room.id, msg);
  };

  const appendSystemChat = (room: RoomRuntime, text: string) => {
    const msg: ChatMessage = {
      id: `sys_${randomBytes(6).toString('hex')}`,
      roomId: room.id,
      senderId: 'system',
      senderName: 'Sistema',
      text,
      timestamp: Date.now(),
      system: true,
    };
    room.chatHistory.push(msg);
    if (room.chatHistory.length > CHAT_HISTORY_LIMIT) {
      room.chatHistory.splice(0, room.chatHistory.length - CHAT_HISTORY_LIMIT);
    }
    broadcastToRoom(room.id, { type: 'chat:msg', message: msg });
  };

  const removePlayerFromRoom = (accountId: string, reason?: string) => {
    const rId = playerRoomId.get(accountId);
    if (!rId) return;
    playerRoomId.delete(accountId);
    const room = rooms.get(rId);
    if (!room) return;
    const removed = room.players.get(accountId);
    room.players.delete(accountId);

    // Clean any cruzo pairs involving this player
    for (const [pKey, pair] of room.cruzos.entries()) {
      if (pair.playerAId === accountId || pair.playerBId === accountId) {
        room.cruzos.delete(pKey);
      }
    }

    sendToPlayer(accountId, { type: 'room:state', room: null });

    if (room.players.size === 0) {
      rooms.delete(rId);
    } else {
      if (room.hostId === accountId) {
        const nextHost = room.players.values().next().value as RoomPlayerRuntime | undefined;
        if (nextHost) {
          room.hostId = nextHost.accountId;
          room.hostName = nextHost.username;
        }
      }
      if (removed) {
        appendSystemChat(
          room,
          reason === 'disconnect'
            ? `${removed.username} desconectou da sala.`
            : `${removed.username} saiu da sala.`,
        );
      }
      broadcastRoomState(room);
    }
    broadcastRoomsList();
  };

  const addPlayerToRoom = (
    room: RoomRuntime,
    acc: StoredPlayerAccount,
  ): { ok: true; details: RoomDetails } | { ok: false; status: number; error: string } => {
    if (room.players.has(acc.id)) {
      return { ok: true, details: toRoomDetails(room, true) };
    }
    if (room.players.size >= room.maxPlayers) {
      return {
        ok: false,
        status: 409,
        error: `Sala cheia (${room.maxPlayers}/${room.maxPlayers} jogadores).`,
      };
    }
    const prevRoomId = playerRoomId.get(acc.id);
    if (prevRoomId && prevRoomId !== room.id) {
      removePlayerFromRoom(acc.id);
    }

    // Ensure equipped kite complies with map restriction (e.g. pipao_rabioludo allows only tradicional)
    const eq = getEquippedKite(acc.inventory);
    if (eq && !isKiteModelAllowedInMap(eq.modelId, room.mapId)) {
      const compatible = acc.inventory.kites.find((k) =>
        isKiteModelAllowedInMap(k.modelId, room.mapId),
      );
      acc.inventory = compatible
        ? equipKite(acc.inventory, compatible.instanceId)
        : unequipKite(acc.inventory);
      schedulePersistAccounts();
    }

    const nowMs = Date.now();
    const runtime: RoomPlayerRuntime = {
      accountId: acc.id,
      username: acc.username,
      pose: buildDefaultPose(room.mapId, acc.inventory),
      kite: buildDefaultKitePacket(room.mapId, acc.inventory),
      lastStateAtMs: nowMs,
      joinedAtMs: nowMs,
      recentChatTimestamps: [],
      lastChatText: '',
      lastChatAtMs: 0,
    };
    room.players.set(acc.id, runtime);
    playerRoomId.set(acc.id, room.id);
    acc.stats.matchesPlayed += 1;
    schedulePersistAccounts();

    appendSystemChat(room, `${acc.username} entrou na sala.`);
    broadcastRoomState(room);
    broadcastRoomsList();
    sendToPlayer(acc.id, {
      type: 'chat:history',
      roomId: room.id,
      messages: room.chatHistory,
    });
    sendToPlayer(acc.id, {
      type: 'economy:sync',
      inventory: cloneInventoryState(acc.inventory),
      stats: cloneStats(acc.stats),
      reason: 'room_joined',
    });

    return { ok: true, details: toRoomDetails(room, true) };
  };

  // --- Express Auth Middleware ---
  const extractBearer = (req: Request): string | null => {
    const h = req.headers.authorization;
    if (!h || typeof h !== 'string' || !h.startsWith('Bearer ')) return null;
    const tok = h.slice(7).trim();
    return tok.length > 0 ? tok : null;
  };

  const requirePlayer = (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    const tok = extractBearer(req);
    const payload = verifyPlayerToken(tok, sessionSecret);
    if (!payload) {
      res.status(401).json({ error: 'Sessão multiplayer expirada ou inválida.' });
      return;
    }
    const acc = accounts.get(payload.sub);
    if (!acc) {
      res.status(401).json({ error: 'Conta não encontrada.' });
      return;
    }
    (req as Request & { mpAccount?: StoredPlayerAccount }).mpAccount = acc;
    next();
  };

  // --- REST API Routes ---
  app.post('/api/multiplayer/guest', (req: Request, res: Response) => {
    const rawName = sanitizeUsername(req.body?.username) || `Pipeiro${Math.floor(100 + Math.random() * 899)}`;
    if (rawName.length < 2) {
      res.status(400).json({ error: 'Apelido deve ter ao menos 2 caracteres.' });
      return;
    }
    const id = `guest_${randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const account: StoredPlayerAccount = {
      id,
      username: rawName,
      usernameKey: normalizeUsernameKey(rawName),
      isGuest: true,
      passwordHash: null,
      stats: createDefaultStats(),
      inventory: createInitialInventoryState(),
      appearance: sanitizeAppearance(req.body?.appearance, createDefaultPlayerAppearance()),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    accounts.set(id, account);
    const { token, expiresAt } = signPlayerToken(account, sessionSecret);
    res.status(201).json({
      token,
      expiresAt,
      account: toAccountSummary(account),
      inventory: cloneInventoryState(account.inventory),
    });
  });

  app.post('/api/multiplayer/register', (req: Request, res: Response) => {
    const username = sanitizeUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (username.length < 3 || username.length > 20) {
      res.status(400).json({ error: 'Nome de jogador deve ter entre 3 e 20 caracteres.' });
      return;
    }
    if (password.length < 4 || password.length > 100) {
      res.status(400).json({ error: 'A senha deve ter entre 4 e 100 caracteres.' });
      return;
    }
    const key = normalizeUsernameKey(username);
    if (usernameToId.has(key)) {
      res.status(409).json({ error: 'Este nome de jogador já está em uso.' });
      return;
    }
    const id = `acc_${randomBytes(8).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const account: StoredPlayerAccount = {
      id,
      username,
      usernameKey: key,
      isGuest: false,
      passwordHash: hashPasscode(password),
      stats: createDefaultStats(),
      inventory: createInitialInventoryState(),
      appearance: sanitizeAppearance(req.body?.appearance, createDefaultPlayerAppearance()),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    accounts.set(id, account);
    usernameToId.set(key, id);
    persistAccountsNow();
    const { token, expiresAt } = signPlayerToken(account, sessionSecret);
    res.status(201).json({
      token,
      expiresAt,
      account: toAccountSummary(account),
      inventory: cloneInventoryState(account.inventory),
    });
  });

  app.post('/api/multiplayer/login', (req: Request, res: Response) => {
    const username = sanitizeUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const key = normalizeUsernameKey(username);
    const accId = usernameToId.get(key);
    const acc = accId ? accounts.get(accId) : undefined;
    if (!acc || !acc.passwordHash || !verifyPasscode(password, acc.passwordHash)) {
      res.status(401).json({ error: 'Usuário ou senha inválidos.' });
      return;
    }
    const { token, expiresAt } = signPlayerToken(acc, sessionSecret);
    res.json({
      token,
      expiresAt,
      account: toAccountSummary(acc),
      inventory: cloneInventoryState(acc.inventory),
    });
  });

  app.get('/api/multiplayer/session', requirePlayer, (req: Request, res: Response) => {
    const acc = (req as Request & { mpAccount: StoredPlayerAccount }).mpAccount;
    const rId = playerRoomId.get(acc.id);
    const room = rId ? rooms.get(rId) : undefined;
    res.json({
      account: toAccountSummary(acc),
      inventory: cloneInventoryState(acc.inventory),
      room: room ? toRoomDetails(room, true) : null,
    });
  });

  app.put('/api/multiplayer/appearance', requirePlayer, (req: Request, res: Response) => {
    const acc = (req as Request & { mpAccount: StoredPlayerAccount }).mpAccount;
    acc.appearance = sanitizeAppearance(req.body?.appearance, acc.appearance);
    acc.updatedAt = new Date().toISOString();
    schedulePersistAccounts();
    const rId = playerRoomId.get(acc.id);
    if (rId) {
      const room = rooms.get(rId);
      if (room) broadcastRoomState(room);
    }
    res.json({ ok: true, account: toAccountSummary(acc) });
  });

  app.get('/api/multiplayer/rooms', (req: Request, res: Response) => {
    const mapParam = req.query.mapId;
    const mapFilter = isPlayableMapId(mapParam) ? mapParam : undefined;
    const codeParam = sanitizeRoomCode(req.query.code);
    const publicRooms = getPublicRoomsList(mapFilter);
    let privatePreview: RoomSummary | null = null;
    if (codeParam) {
      for (const room of rooms.values()) {
        if (room.isPrivate && room.code === codeParam) {
          privatePreview = toRoomSummary(room);
          break;
        }
      }
    }
    res.json({ rooms: publicRooms, privatePreview });
  });

  app.post('/api/multiplayer/rooms', requirePlayer, (req: Request, res: Response) => {
    const acc = (req as Request & { mpAccount: StoredPlayerAccount }).mpAccount;
    const name = sanitizeRoomName(req.body?.name);
    const mapId = req.body?.mapId;
    const isPrivate = Boolean(req.body?.isPrivate);

    if (name.length < 3) {
      res.status(400).json({ error: 'Nome da sala deve ter entre 3 e 32 caracteres.' });
      return;
    }
    if (!isPlayableMapId(mapId)) {
      res.status(400).json({ error: 'Mapa inválido.' });
      return;
    }

    let code: string | null = null;
    if (isPrivate) {
      const customCode = sanitizeRoomCode(req.body?.code);
      if (customCode.length > 0 && customCode.length < 4) {
        res.status(400).json({ error: 'Código privado deve ter 4 a 8 caracteres.' });
        return;
      }
      code = customCode.length >= 4 ? customCode : generateRoomCode();
      for (const existing of rooms.values()) {
        if (existing.isPrivate && existing.code === code) {
          if (customCode.length >= 4) {
            res.status(409).json({ error: 'Já existe uma sala privada com esse código.' });
            return;
          }
          code = generateRoomCode();
        }
      }
    }

    const roomId = `room_${randomBytes(6).toString('hex')}`;
    const room: RoomRuntime = {
      id: roomId,
      name,
      mapId,
      isPrivate,
      code,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      hostId: acc.id,
      hostName: acc.username,
      createdAt: new Date().toISOString(),
      players: new Map(),
      cruzos: new Map(),
      cutKites: new Map(),
      chatHistory: [],
    };
    rooms.set(roomId, room);

    const joinRes = addPlayerToRoom(room, acc);
    if (!joinRes.ok) {
      rooms.delete(roomId);
      res.status(joinRes.status).json({ error: joinRes.error });
      return;
    }
    res.status(201).json({ room: joinRes.details });
  });

  app.post('/api/multiplayer/rooms/join', requirePlayer, (req: Request, res: Response) => {
    const acc = (req as Request & { mpAccount: StoredPlayerAccount }).mpAccount;
    const roomId = typeof req.body?.roomId === 'string' ? req.body.roomId.trim() : '';
    const code = sanitizeRoomCode(req.body?.code);

    let targetRoom: RoomRuntime | undefined;
    if (roomId) {
      targetRoom = rooms.get(roomId);
    } else if (code) {
      for (const r of rooms.values()) {
        if (r.isPrivate && r.code === code) {
          targetRoom = r;
          break;
        }
      }
    }

    if (!targetRoom) {
      res.status(404).json({ error: 'Sala não encontrada ou código inválido.' });
      return;
    }
    if (targetRoom.isPrivate && targetRoom.code !== code && !targetRoom.players.has(acc.id)) {
      res.status(403).json({ error: 'Código da sala privada incorreto.' });
      return;
    }

    const joinRes = addPlayerToRoom(targetRoom, acc);
    if (!joinRes.ok) {
      res.status(joinRes.status).json({ error: joinRes.error });
      return;
    }
    res.json({ room: joinRes.details });
  });

  app.post('/api/multiplayer/rooms/leave', requirePlayer, (req: Request, res: Response) => {
    const acc = (req as Request & { mpAccount: StoredPlayerAccount }).mpAccount;
    removePlayerFromRoom(acc.id);
    res.json({ ok: true });
  });

  app.post('/api/multiplayer/report', requirePlayer, (req: Request, res: Response) => {
    const acc = (req as Request & { mpAccount: StoredPlayerAccount }).mpAccount;
    const now = Date.now();
    const bucket = (reportBuckets.get(acc.id) ?? []).filter(
      (ts) => now - ts < REPORT_RATE_WINDOW_MS,
    );
    if (bucket.length >= REPORT_RATE_MAX) {
      res.status(429).json({ error: 'Muitas denúncias enviadas. Aguarde um minuto.' });
      return;
    }
    const targetPlayerId =
      typeof req.body?.targetPlayerId === 'string' ? req.body.targetPlayerId.trim().slice(0, 64) : '';
    const targetName = sanitizeUsername(req.body?.targetName) || 'Jogador';
    const reason =
      typeof req.body?.reason === 'string'
        ? req.body.reason.replace(/[\r\n\t<>]/g, ' ').trim().slice(0, 200)
        : '';
    if (!targetPlayerId || reason.length < 3) {
      res.status(400).json({ error: 'Informe o motivo da denúncia (mín. 3 caracteres).' });
      return;
    }
    if (targetPlayerId === acc.id) {
      res.status(400).json({ error: 'Não é possível denunciar a si mesmo.' });
      return;
    }
    bucket.push(now);
    reportBuckets.set(acc.id, bucket);
    persistReport({
      id: `rep_${randomBytes(6).toString('hex')}`,
      reporterId: acc.id,
      reporterName: acc.username,
      targetPlayerId,
      targetName,
      roomId: playerRoomId.get(acc.id) ?? null,
      reason,
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  });

  // --- Authoritative Economy Endpoint ---
  app.post('/api/multiplayer/economy', requirePlayer, (req: Request, res: Response) => {
    const acc = (req as Request & { mpAccount: StoredPlayerAccount }).mpAccount;
    const actionId = typeof req.body?.actionId === 'string' ? req.body.actionId.trim() : '';
    const mapId: PlayableMapId = isPlayableMapId(req.body?.mapId) ? req.body.mapId : 'bairro_livre';
    const action = req.body?.action as EconomyActionPayload | undefined;

    if (!action || typeof action.type !== 'string') {
      res.status(400).json({
        ok: false,
        error: 'Ação econômica inválida.',
        inventory: cloneInventoryState(acc.inventory),
        stats: cloneStats(acc.stats),
      });
      return;
    }

    if (actionId) {
      const seen = processedActionIds.get(acc.id) ?? [];
      if (seen.includes(actionId)) {
        res.json({
          ok: true,
          inventory: cloneInventoryState(acc.inventory),
          stats: cloneStats(acc.stats),
          deduplicated: true,
        });
        return;
      }
      seen.push(actionId);
      if (seen.length > 64) seen.shift();
      processedActionIds.set(acc.id, seen);
    }

    let ok = true;
    let errorMsg: string | undefined;
    let result: unknown;

    switch (action.type) {
      case 'buy_kite': {
        if (!isKiteModelAllowedInMap(action.modelId, mapId)) {
          ok = false;
          errorMsg = 'No Canavial de Canas só estão disponíveis modelos de Pipão.';
          break;
        }
        const r = buyKiteFromShop(acc.inventory, action.modelId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'sell_kite': {
        const r = sellKiteFromInventory(acc.inventory, action.instanceId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'equip_kite': {
        const item = acc.inventory.kites.find((k) => k.instanceId === action.instanceId);
        if (item && !isKiteModelAllowedInMap(item.modelId, mapId)) {
          ok = false;
          errorMsg = 'Pipa não permitida neste mapa.';
          break;
        }
        acc.inventory = equipKite(acc.inventory, action.instanceId);
        break;
      }
      case 'unequip_kite': {
        acc.inventory = unequipKite(acc.inventory);
        break;
      }
      case 'buy_seda': {
        const r = buySedaFromShop(acc.inventory, action.sedaId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'apply_seda': {
        const r = applyOwnedSedaToKite(acc.inventory, action.instanceId, action.sedaId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'unequip_seda': {
        const r = unequipSedaFromKite(acc.inventory, action.instanceId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'buy_carretilha': {
        const r = buyCarretilhaFromShop(acc.inventory, action.carretilhaId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'buy_manivela': {
        const r = buyManivelaFromShop(acc.inventory, action.manivelaId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'buy_linha': {
        const r = buyLinhaFromShop(acc.inventory, action.lineId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'refill_linha': {
        const r = refillLinhaFromShop(acc.inventory, action.lineId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'equip_gear': {
        acc.inventory = equipGearItem(acc.inventory, action.gearId);
        break;
      }
      case 'unequip_carretilha': {
        acc.inventory = unequipCarretilha(acc.inventory);
        break;
      }
      case 'unequip_manivela': {
        acc.inventory = unequipManivela(acc.inventory);
        break;
      }
      case 'buy_rod_finish': {
        const r = buyRodFinishFromShop(acc.inventory, action.finishId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'buy_rabiola': {
        const r = buyRabiolaPack(acc.inventory, action.meters, action.styleId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'equip_rabiola_style': {
        acc.inventory = equipRabiolaStyle(acc.inventory, action.styleId);
        break;
      }
      case 'adjust_rabiola_meters': {
        const r = adjustKiteRabiolaMeters(acc.inventory, action.instanceId, action.deltaMeters);
        result = r;
        if (!r.added && r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'update_kite_customization': {
        acc.inventory = updateOwnedKiteCustomization(
          acc.inventory,
          action.instanceId,
          action.config,
        );
        break;
      }
      case 'buy_bike': {
        if (!isValidBikeId(action.bikeId)) {
          ok = false;
          errorMsg = 'Bicicleta inválida.';
          break;
        }
        const r = buyBikeFromShop(acc.inventory, action.bikeId as BikeId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'equip_bike': {
        if (!isValidBikeId(action.bikeId)) {
          ok = false;
          errorMsg = 'Bicicleta inválida.';
          break;
        }
        acc.inventory = equipBike(acc.inventory, action.bikeId as BikeId);
        break;
      }
      case 'buy_bamboo': {
        if (!isValidBambooId(action.bambooId)) {
          ok = false;
          errorMsg = 'Bambu inválido.';
          break;
        }
        const r = buyBambooFromShop(acc.inventory, action.bambooId as BambooId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'equip_bamboo': {
        acc.inventory = equipBamboo(
          acc.inventory,
          action.bambooId && isValidBambooId(action.bambooId) ? (action.bambooId as BambooId) : null,
        );
        break;
      }
      case 'buy_marimba': {
        if (!isValidMarimbaId(action.specId) || !isValidMarimbaColorId(action.colorId)) {
          ok = false;
          errorMsg = 'Marimba inválida.';
          break;
        }
        const r = buyMarimbaFromShop(acc.inventory, action.specId, action.colorId);
        result = r;
        if (r.error) {
          ok = false;
          errorMsg = r.error;
        } else {
          acc.inventory = r.state;
        }
        break;
      }
      case 'equip_marimba': {
        acc.inventory = equipMarimba(acc.inventory, action.instanceId);
        break;
      }
      case 'unequip_marimba': {
        acc.inventory = unequipMarimba(acc.inventory);
        break;
      }
      default: {
        ok = false;
        errorMsg = 'Tipo de ação desconhecida.';
      }
    }

    if (ok) {
      acc.updatedAt = new Date().toISOString();
      schedulePersistAccounts();
      const rId = playerRoomId.get(acc.id);
      if (rId) {
        const room = rooms.get(rId);
        const rp = room?.players.get(acc.id);
        if (room && rp) {
          const eq = getEquippedKite(acc.inventory);
          rp.pose.equippedCarretilhaId = acc.inventory.equippedCarretilhaId ?? null;
          rp.pose.equippedManivelaId = acc.inventory.equippedManivelaId ?? null;
          rp.pose.equippedBambooId = acc.inventory.equippedBambooId ?? null;
          rp.pose.equippedLinhaId = acc.inventory.equippedLinhaId;
          rp.pose.equippedKiteModelId = eq?.modelId ?? null;
          rp.pose.equippedKiteName = eq?.name ?? null;
          rp.pose.equippedKiteCustomization = eq?.customization ?? null;
          rp.pose.equippedRabiolaStyleId = acc.inventory.equippedRabiolaStyleId ?? 'classica';
          rp.kite.lineColorHex = getLineTypeSpec(acc.inventory.equippedLinhaId).colorHex;
          broadcastRoomState(room);
        }
      }
    }

    res.json({
      ok,
      error: errorMsg,
      inventory: cloneInventoryState(acc.inventory),
      stats: cloneStats(acc.stats),
      result,
    });
  });

  // --- Authoritative Cut & Voada Helpers ---
  const triggerServerCut = (
    room: RoomRuntime,
    loser: RoomPlayerRuntime,
    winner: RoomPlayerRuntime | null,
    cutParamLoser: number,
    reason: 'cruzo' | 'wire' | 'manual',
    overridePos?: [number, number, number],
    overrideVel?: [number, number, number],
    overrideRot?: { yaw: number; pitch: number; roll: number },
    overrideTrailingM?: number,
    overrideRabM?: number,
  ) => {
    const loserAcc = accounts.get(loser.accountId);
    const winnerAcc = winner ? accounts.get(winner.accountId) : undefined;
    if (!loserAcc) return;

    const eqLoser = getEquippedKite(loserAcc.inventory);
    const kiteModelId: KiteModelId =
      loser.pose.equippedKiteModelId ?? eqLoser?.modelId ?? 'tradicional';
    const kiteName = loser.pose.equippedKiteName ?? eqLoser?.name ?? 'Pipa';
    const customization: KiteCustomizationConfig =
      loser.pose.equippedKiteCustomization ??
      eqLoser?.customization ??
      createDefaultCustomizationForModel(kiteModelId);
    const lineId = loserAcc.inventory.equippedLinhaId;
    const lineColorHex = getLineTypeSpec(lineId).colorHex;
    const clampedParam = Math.max(0.05, Math.min(0.95, cutParamLoser));
    const trailingLineMeters =
      overrideTrailingM ?? Math.max(2, loser.kite.lineLength * (1 - clampedParam));
    const rabiolaMeters = overrideRabM ?? loser.kite.rabiolaMeters;

    // Deduct line & detach equipped kite from loser atomically on server
    if (trailingLineMeters > 0) {
      loserAcc.inventory = consumeLineStockMeters(loserAcc.inventory, lineId, trailingLineMeters);
    }
    if (eqLoser) {
      loserAcc.inventory = detachLostKiteFromInventory(loserAcc.inventory, eqLoser.instanceId);
    }
    loserAcc.stats.losses += 1;

    let rewardCoins = 0;
    if (winnerAcc && winner && winner.accountId !== loser.accountId) {
      rewardCoins = CUT_REWARD_COINS;
      winnerAcc.inventory = creditCoins(winnerAcc.inventory, rewardCoins);
      winnerAcc.stats.cuts += 1;
      winnerAcc.stats.wins += 1;
      sendToPlayer(winnerAcc.id, {
        type: 'economy:sync',
        inventory: cloneInventoryState(winnerAcc.inventory),
        stats: cloneStats(winnerAcc.stats),
        reason: 'cut_win',
      });
    }
    sendToPlayer(loserAcc.id, {
      type: 'economy:sync',
      inventory: cloneInventoryState(loserAcc.inventory),
      stats: cloneStats(loserAcc.stats),
      reason: 'cut_lost',
    });
    schedulePersistAccounts();

    loser.kite.mode = 'lost';
    loser.kite.linePoints = [];

    const cutId = `cut_${randomBytes(6).toString('hex')}`;
    const cutPos = overridePos ?? [loser.kite.x, loser.kite.y, loser.kite.z];
    const cutVel = overrideVel ?? [
      loser.kite.vx * 0.45 + loser.kite.windX * 0.35,
      Math.min(-0.6, loser.kite.vy * 0.35 - 1.1),
      loser.kite.vz * 0.45 + loser.kite.windZ * 0.35,
    ];
    const cutKite: ServerCutKiteRuntime = {
      cutId,
      kiteName,
      modelId: kiteModelId,
      customization,
      kiteScale: loser.kite.kiteScale || 2.2,
      rabiolaMeters,
      rabiolaStyleId: loser.kite.rabiolaStyleId || 'classica',
      lineId,
      lineColorHex,
      trailingLineMeters,
      fromPlayerId: loser.accountId,
      fromPlayerName: loser.username,
      cutByPlayerId: winner?.accountId ?? null,
      cutByPlayerName: winner?.username ?? null,
      x: cutPos[0],
      y: cutPos[1],
      z: cutPos[2],
      vx: cutVel[0],
      vy: cutVel[1],
      vz: cutVel[2],
      yaw: overrideRot?.yaw ?? loser.kite.yaw,
      pitch: overrideRot?.pitch ?? loser.kite.pitch,
      roll: overrideRot?.roll ?? loser.kite.roll,
      phase: 'falling',
      claimedByPlayerId: null,
      createdAt: Date.now(),
      groundFloorY: Math.max(0.25, Math.min(loser.pose.y, 6)),
    };
    room.cutKites.set(cutId, cutKite);

    const cutEvent: ServerKiteCutEvent = {
      cutId,
      winnerId: winner?.accountId ?? null,
      winnerName: winner?.username ?? null,
      loserId: loser.accountId,
      loserName: loser.username,
      kiteName,
      cutParamLoser: clampedParam,
      rewardCoins,
      cutKite: { ...cutKite },
      reason,
    };
    broadcastToRoom(room.id, { type: 'kite:cut', event: cutEvent });

    if (winner) {
      appendSystemChat(room, `${winner.username} cortou ${loser.username}!`);
    }
    broadcastRoomState(room);
  };

  // --- 20Hz Simulation Loop ---
  const lineBufA = new Float32Array(32 * 3);
  const lineBufB = new Float32Array(32 * 3);
  const fillLineBuffer = (pts: Array<[number, number, number]>, target: Float32Array): number => {
    const count = Math.min(32, pts.length);
    for (let i = 0; i < count; i++) {
      target[i * 3] = pts[i][0];
      target[i * 3 + 1] = pts[i][1];
      target[i * 3 + 2] = pts[i][2];
    }
    return count;
  };

  const stepRoom = (room: RoomRuntime, dtSec: number, nowMs: number) => {
    if (room.players.size === 0) return;

    // 1. Step falling cut kites deterministically on server
    const windElapsed = nowMs * 0.001;
    for (const [cutId, ck] of room.cutKites.entries()) {
      if (nowMs - ck.createdAt > CUT_KITE_MAX_AGE_MS || ck.phase === 'claimed') {
        room.cutKites.delete(cutId);
        continue;
      }
      if (ck.phase === 'falling') {
        const w = evaluateWindFieldAt(ck.x, ck.z, windElapsed);
        const targetVx = w.windX * 0.72 + Math.sin(windElapsed * 1.9 + ck.x * 0.05) * 1.2;
        const targetVz = w.windZ * 0.72 + Math.cos(windElapsed * 1.7 + ck.z * 0.05) * 1.2;
        const drag = Math.min(1, dtSec * 1.9);
        ck.vx += (targetVx - ck.vx) * drag;
        ck.vz += (targetVz - ck.vz) * drag;
        const sinkTarget = -1.75 + Math.sin(windElapsed * 2.4) * 0.32;
        ck.vy += (sinkTarget - ck.vy) * Math.min(1, dtSec * 2.2);
        ck.x += ck.vx * dtSec;
        ck.y += ck.vy * dtSec;
        ck.z += ck.vz * dtSec;
        ck.yaw += Math.sin(windElapsed * 3.1 + ck.x * 0.03) * 1.4 * dtSec;
        ck.roll = Math.sin(windElapsed * 4.2 + ck.z * 0.04) * 0.45;
        ck.pitch = -0.35 + Math.cos(windElapsed * 2.5) * 0.18;
        if (ck.y <= ck.groundFloorY) {
          ck.y = ck.groundFloorY;
          ck.vx = 0;
          ck.vy = 0;
          ck.vz = 0;
          ck.phase = 'landed';
        }
      }
    }

    // 2. Authoritative PvP Line Crossing & Cut Evaluation
    const flyers: RoomPlayerRuntime[] = [];
    for (const rp of room.players.values()) {
      if (
        rp.kite.mode === 'flying' &&
        rp.kite.linePoints.length >= 2 &&
        nowMs - rp.lastStateAtMs < 4000
      ) {
        flyers.push(rp);
      }
    }

    const activePairKeys = new Set<string>();

    for (let i = 0; i < flyers.length; i++) {
      const a = flyers[i];
      for (let j = i + 1; j < flyers.length; j++) {
        const b = flyers[j];
        const countA = fillLineBuffer(a.kite.linePoints, lineBufA);
        const countB = fillLineBuffer(b.kite.linePoints, lineBufB);
        if (countA < 3 || countB < 3) continue;
        const match = findClosestPolylineCrossing(
          lineBufA,
          0,
          countA,
          lineBufB,
          0,
          countB,
        );
        if (!match) continue;

        const pairKey = getPairKey(a.accountId, b.accountId);
        let pair = room.cruzos.get(pairKey);
        const engageDist = CRUZO_CONSTANTS.engageDistanceM * 1.15;
        const breakDist = CRUZO_CONSTANTS.breakDistanceM * 1.15;

        if (!pair) {
          if (match.dist > engageDist) continue;
          pair = {
            id: pairKey,
            playerAId: a.accountId,
            playerBId: b.accountId,
            sA: match.paramA,
            sB: match.paramB,
            damageA: 0,
            damageB: 0,
            contactX: (match.ptA.x + match.ptB.x) * 0.5,
            contactY: (match.ptA.y + match.ptB.y) * 0.5,
            contactZ: (match.ptA.z + match.ptB.z) * 0.5,
            hasPrevContact: false,
            prevContactX: 0,
            prevContactY: 0,
            prevContactZ: 0,
            lastSeenMs: nowMs,
            elapsedSec: 0,
            contactPhase: 'sliding',
          };
          room.cruzos.set(pairKey, pair);
        }

        // Canonical orientation: ensure pair.playerAId corresponds to A or swap match params
        const aIsFirst = pair.playerAId === a.accountId;
        const playerFirst = aIsFirst ? a : b;
        const playerSecond = aIsFirst ? b : a;
        const sFirst = aIsFirst ? match.paramA : match.paramB;
        const sSecond = aIsFirst ? match.paramB : match.paramA;
        const dirFirst = aIsFirst ? match.dirA : match.dirB;
        const dirSecond = aIsFirst ? match.dirB : match.dirA;
        const ptFirst = aIsFirst ? match.ptA : match.ptB;
        const ptSecond = aIsFirst ? match.ptB : match.ptA;

        if (match.dist > breakDist) {
          room.cruzos.delete(pairKey);
          continue;
        }

        activePairKeys.add(pairKey);
        pair.lastSeenMs = nowMs;
        pair.elapsedSec += dtSec;
        pair.sA = sFirst;
        pair.sB = sSecond;
        const cx = (ptFirst.x + ptSecond.x) * 0.5;
        const cy = (ptFirst.y + ptSecond.y) * 0.5;
        const cz = (ptFirst.z + ptSecond.z) * 0.5;

        let slideSpeed = Math.hypot(
          playerFirst.kite.vx - playerSecond.kite.vx,
          playerFirst.kite.vy - playerSecond.kite.vy,
          playerFirst.kite.vz - playerSecond.kite.vz,
        ) * 0.45;
        if (pair.hasPrevContact && dtSec > 0.001) {
          const moveDist = Math.hypot(
            cx - pair.prevContactX,
            cy - pair.prevContactY,
            cz - pair.prevContactZ,
          );
          slideSpeed = Math.max(slideSpeed, moveDist / dtSec);
        }
        pair.prevContactX = cx;
        pair.prevContactY = cy;
        pair.prevContactZ = cz;
        pair.hasPrevContact = true;
        pair.contactX = cx;
        pair.contactY = cy;
        pair.contactZ = cz;

        if (match.dist <= CRUZO_CONSTANTS.contactDistanceM * 1.15) {
          const crossX = dirFirst.y * dirSecond.z - dirFirst.z * dirSecond.y;
          const crossY = dirFirst.z * dirSecond.x - dirFirst.x * dirSecond.z;
          const crossZ = dirFirst.x * dirSecond.y - dirFirst.y * dirSecond.x;
          const crossingAngleSin = Math.min(1, Math.hypot(crossX, crossY, crossZ));

          const accFirst = accounts.get(playerFirst.accountId);
          const accSecond = accounts.get(playerSecond.accountId);
          const lineFirst = accFirst?.inventory.equippedLinhaId ?? 'linha-krypton-x';
          const lineSecond = accSecond?.inventory.equippedLinhaId ?? 'linha-krypton-x';

          // Symmetric duel evaluation
          const rateAB = computeLineDuelRates({
            playerLineId: lineFirst,
            botLineId: lineSecond,
            playerTension: playerFirst.kite.tension,
            botTension: playerSecond.kite.tension,
            playerPulling: playerFirst.kite.isPulling,
            botPulling: playerSecond.kite.isPulling,
            relativeSlideSpeed: slideSpeed,
            crossingAngleSin,
            playerModelId: playerFirst.pose.equippedKiteModelId ?? 'tradicional',
            playerKiteScale: playerFirst.kite.kiteScale,
            botModelId: playerSecond.pose.equippedKiteModelId ?? 'tradicional',
            botKiteScale: playerSecond.kite.kiteScale,
          });
          const rateBA = computeLineDuelRates({
            playerLineId: lineSecond,
            botLineId: lineFirst,
            playerTension: playerSecond.kite.tension,
            botTension: playerFirst.kite.tension,
            playerPulling: playerSecond.kite.isPulling,
            botPulling: playerFirst.kite.isPulling,
            relativeSlideSpeed: slideSpeed,
            crossingAngleSin,
            playerModelId: playerSecond.pose.equippedKiteModelId ?? 'tradicional',
            playerKiteScale: playerSecond.kite.kiteScale,
            botModelId: playerFirst.pose.equippedKiteModelId ?? 'tradicional',
            botKiteScale: playerFirst.kite.kiteScale,
          });

          pair.damageB += rateAB.botDamagePerSec * dtSec;
          pair.damageA += rateBA.botDamagePerSec * dtSec;
          pair.contactPhase = pair.elapsedSec > 0.35 ? 'locked_one' : 'sliding';

          if (pair.damageB >= 1.0 && pair.damageB >= pair.damageA) {
            room.cruzos.delete(pairKey);
            activePairKeys.delete(pairKey);
            triggerServerCut(room, playerSecond, playerFirst, pair.sB, 'cruzo');
          } else if (pair.damageA >= 1.0) {
            room.cruzos.delete(pairKey);
            activePairKeys.delete(pairKey);
            triggerServerCut(room, playerFirst, playerSecond, pair.sA, 'cruzo');
          }
        }
      }
    }

    // Decay stale cruzo pairs
    for (const [key, pair] of room.cruzos.entries()) {
      if (!activePairKeys.has(key)) {
        if (nowMs - pair.lastSeenMs > 450) {
          room.cruzos.delete(key);
        } else {
          pair.damageA = Math.max(0, pair.damageA - dtSec * 0.35);
          pair.damageB = Math.max(0, pair.damageB - dtSec * 0.35);
        }
      }
    }

    // 3. Broadcast room snapshot (players + active cruzos + cut kites)
    const playerSnapshots: RemotePlayerStateSnapshot[] = [];
    for (const rp of room.players.values()) {
      const acc = accounts.get(rp.accountId);
      if (!acc) continue;
      playerSnapshots.push({
        playerId: acc.id,
        username: acc.username,
        stats: cloneStats(acc.stats),
        appearance: acc.appearance,
        pose: rp.pose,
        kite: rp.kite,
        serverTimeMs: nowMs,
      });
    }

    const cruzoList: CruzoSyncPair[] = [];
    for (const pair of room.cruzos.values()) {
      const a = room.players.get(pair.playerAId);
      const b = room.players.get(pair.playerBId);
      if (!a || !b) continue;
      cruzoList.push({
        id: pair.id,
        playerAId: pair.playerAId,
        playerBId: pair.playerBId,
        playerAName: a.username,
        playerBName: b.username,
        contactX: pair.contactX,
        contactY: pair.contactY,
        contactZ: pair.contactZ,
        sA: pair.sA,
        sB: pair.sB,
        damageA: pair.damageA,
        damageB: pair.damageB,
        progressPct: Math.min(100, Math.round(Math.max(pair.damageA, pair.damageB) * 100)),
        contactPhase: pair.contactPhase,
      });
    }

    const cutKiteList: ServerCutKiteSnapshot[] = [];
    for (const ck of room.cutKites.values()) {
      cutKiteList.push({ ...ck });
    }

    broadcastToRoom(room.id, {
      type: 'room:snapshot',
      roomId: room.id,
      serverTimeMs: nowMs,
      players: playerSnapshots,
      cruzos: cruzoList,
      cutKites: cutKiteList,
    });
  };

  const stepAllRooms = (dtSec: number, nowMs = Date.now()) => {
    for (const room of rooms.values()) {
      stepRoom(room, dtSec, nowMs);
    }
  };

  const tickInterval = options.disableTickInterval
    ? null
    : setInterval(() => {
        stepAllRooms(ROOM_TICK_MS / 1000, Date.now());
      }, ROOM_TICK_MS);

  // --- WebSocket Server on /ws/multiplayer ---
  const wss = new WebSocketServer({ noServer: true });

  const upgradeHandler = (req: Request | import('node:http').IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) => {
    try {
      const reqUrl = new URL(req.url ?? '/', 'http://localhost');
      if (reqUrl.pathname !== '/ws/multiplayer') {
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  };
  httpServer.on('upgrade', upgradeHandler);

  wss.on('connection', (ws) => {
    const session: WsClientSession = {
      ws,
      playerId: null,
      subscribedRooms: true,
      lastAliveMs: Date.now(),
    };
    wsSessions.add(session);
    sendWs(ws, { type: 'rooms:list', rooms: getPublicRoomsList() });

    ws.on('message', (raw) => {
      session.lastAliveMs = Date.now();
      let msg: WsClientMessage;
      try {
        msg = JSON.parse(raw.toString('utf8')) as WsClientMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        sendWs(ws, {
          type: 'pong',
          clientTimeMs: msg.clientTimeMs,
          serverTimeMs: Date.now(),
        });
        return;
      }

      if (msg.type === 'subscribe_rooms') {
        session.subscribedRooms = true;
        sendWs(ws, { type: 'rooms:list', rooms: getPublicRoomsList() });
        return;
      }

      if (msg.type === 'auth') {
        const payload = verifyPlayerToken(msg.token, sessionSecret);
        if (payload && accounts.has(payload.sub)) {
          session.playerId = payload.sub;
          sendWs(ws, {
            type: 'auth:ok',
            playerId: payload.sub,
            serverTimeMs: Date.now(),
          });
          const rId = playerRoomId.get(payload.sub);
          const room = rId ? rooms.get(rId) : undefined;
          if (room) {
            sendWs(ws, { type: 'room:state', room: toRoomDetails(room, true) });
            sendWs(ws, { type: 'chat:history', roomId: room.id, messages: room.chatHistory });
          }
        } else {
          session.playerId = null;
          sendWs(ws, { type: 'auth:ok', playerId: null, serverTimeMs: Date.now() });
        }
        return;
      }

      if (!session.playerId) return;
      const acc = accounts.get(session.playerId);
      const rId = playerRoomId.get(session.playerId);
      const room = rId ? rooms.get(rId) : undefined;
      if (!acc || !room) return;
      const rp = room.players.get(acc.id);
      if (!rp) return;

      if (msg.type === 'state:update') {
        const sanitized = sanitizePoseAndKite(msg.payload, acc, room.mapId, rp.pose, rp.kite);
        rp.pose = sanitized.pose;
        rp.kite = sanitized.kite;
        rp.lastStateAtMs = Date.now();
        return;
      }

      if (msg.type === 'kite:self_lose') {
        if (rp.kite.mode === 'flying') {
          triggerServerCut(
            room,
            rp,
            null,
            msg.cutParamPlayer,
            msg.reason === 'wire' ? 'wire' : 'manual',
            msg.kitePos,
            msg.kiteVel,
            { yaw: msg.kiteYaw, pitch: msg.kitePitch, roll: msg.kiteRoll },
            msg.trailingLineMeters,
            msg.rabiolaMeters,
          );
        }
        return;
      }

      if (msg.type === 'voada:claim') {
        const ck = room.cutKites.get(msg.cutId);
        if (!ck || ck.phase === 'claimed') return;
        ck.phase = 'claimed';
        ck.claimedByPlayerId = acc.id;
        room.cutKites.delete(msg.cutId);

        if (msg.method === 'aparo') {
          acc.stats.aparas += 1;
        }
        if (msg.addToInventory) {
          const baseRab = KITE_CATALOG[ck.modelId]?.baseRabiolaMeters ?? 0;
          const extraRab = Math.max(0, Math.round(ck.rabiolaMeters - baseRab));
          const addRes = addCapturedKiteToInventory(acc.inventory, {
            cutId: ck.cutId,
            modelId: ck.modelId,
            name: ck.kiteName,
            extraRabiolaMeters: extraRab,
            customization: ck.customization,
          });
          if (!addRes.error) {
            acc.inventory = addRes.state;
          }
        }
        schedulePersistAccounts();

        sendToPlayer(acc.id, {
          type: 'economy:sync',
          inventory: cloneInventoryState(acc.inventory),
          stats: cloneStats(acc.stats),
          reason: 'voada_claimed',
        });

        broadcastToRoom(room.id, {
          type: 'voada:claimed',
          cutId: ck.cutId,
          claimedByPlayerId: acc.id,
          claimedByPlayerName: acc.username,
          method: msg.method,
        });
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'chat:send') {
        const now = Date.now();
        const text =
          typeof msg.text === 'string'
            ? msg.text.replace(/[\r\n\t]/g, ' ').trim().slice(0, 200)
            : '';
        if (!text) return;

        rp.recentChatTimestamps = rp.recentChatTimestamps.filter(
          (ts) => now - ts < CHAT_RATE_WINDOW_MS,
        );
        if (rp.recentChatTimestamps.length >= CHAT_RATE_MAX_MSGS) {
          sendWs(ws, {
            type: 'chat:error',
            error: 'Calma! Aguarde alguns segundos antes de enviar mais mensagens.',
          });
          return;
        }
        if (text === rp.lastChatText && now - rp.lastChatAtMs < 4_000) {
          sendWs(ws, {
            type: 'chat:error',
            error: 'Evite repetir a mesma mensagem seguidamente.',
          });
          return;
        }

        rp.recentChatTimestamps.push(now);
        rp.lastChatText = text;
        rp.lastChatAtMs = now;

        const chatMsg: ChatMessage = {
          id: `msg_${randomBytes(6).toString('hex')}`,
          roomId: room.id,
          senderId: acc.id,
          senderName: acc.username,
          text,
          timestamp: now,
        };
        room.chatHistory.push(chatMsg);
        if (room.chatHistory.length > CHAT_HISTORY_LIMIT) {
          room.chatHistory.splice(0, room.chatHistory.length - CHAT_HISTORY_LIMIT);
        }
        broadcastToRoom(room.id, { type: 'chat:msg', message: chatMsg });
      }
    });

    ws.on('close', () => {
      wsSessions.delete(session);
      if (session.playerId) {
        // Only remove from room if player has no other active WS connection
        let hasOtherWs = false;
        for (const s of wsSessions) {
          if (s.playerId === session.playerId && s.ws.readyState === WebSocket.OPEN) {
            hasOtherWs = true;
            break;
          }
        }
        if (!hasOtherWs) {
          removePlayerFromRoom(session.playerId, 'disconnect');
        }
      }
    });
  });

  return {
    stepAllRooms,
    getRoomsSnapshot: () => getPublicRoomsList(),
    close: () => {
      if (tickInterval) clearInterval(tickInterval);
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      persistAccountsNow();
      httpServer.off('upgrade', upgradeHandler);
      for (const s of wsSessions) {
        s.ws.close();
      }
      wss.close();
    },
  };
}
