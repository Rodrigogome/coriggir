import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Smartphone } from 'lucide-react';
import { AdminAuthModal } from './components/AdminAuthModal';
import { BambooShopModal } from './components/BambooShopModal';
import { BikeShopModal } from './components/BikeShopModal';
import { CarSpawnModal } from './components/CarSpawnModal';
import { CharacterCustomizeModal } from './components/CharacterCustomizeModal';
import { CreditsModal } from './components/CreditsModal';
import { HudOverlay } from './components/HudOverlay';
import { InitialLoadingScreen } from './components/InitialLoadingScreen';
import { InventoryModal } from './components/InventoryModal';
import { LobbyScreen } from './components/LobbyScreen';
import { MapEditorModal, type EditorToolState } from './components/MapEditorModal';
import { MapLoadingScreen } from './components/MapLoadingScreen';
import { MapSelectModal } from './components/MapSelectModal';
import { MobileControls } from './components/MobileControls';
import { MultiplayerChatHud } from './components/MultiplayerChatHud';
import { MultiplayerModal } from './components/MultiplayerModal';
import { PauseModal } from './components/PauseModal';
import { ReiDaPipaLogo } from './components/ReiDaPipaLogo';
import { SettingsModal } from './components/SettingsModal';
import { ShopModal } from './components/ShopModal';
import {
  multiplayerClient,
  type MultiplayerClientState,
} from './game/multiplayerClient';
import {
  loadSavedPlayerAppearance,
  savePlayerAppearance,
  type PlayerAppearanceConfig,
} from './game/characterAppearance';
import {
  loadSavedOrRecommendedGameSettings,
  saveGameSettings,
} from './game/gameSettings';
import {
  createInitialInventoryState,
  type InventoryState,
} from './game/kiteInventory';
import { lobbyMusic } from './game/lobbyMusic';
import { useMobileDisplayState } from './game/mobileFullscreen';
import {
  connectPolesWithWire,
  createBotFromPreset,
  createCollectorBotFromPreset,
  createHouseFromPreset,
  createPoleFromPreset,
  createPropFromPreset,
  createRoadFromPreset,
  createTerrainModFromPreset,
  createTreeFromPreset,
  createWallFromPreset,
  createXepeiroFromPreset,
  deleteEntityFromMap,
  disconnectPolesWires,
  duplicateEntityInMap,
  EDITOR_CATALOG,
  pickEntityAtWorldPoint,
  UndoStack,
  type EditorSelection,
} from './game/mapEditor';
import { isPlayerCarEnabledOnMap } from './game/mapPartition';
import { ThreeEngine } from './game/ThreeEngine';
import { DEFAULT_PLAYER_CAR_COLOR } from './game/trafficCars';
import { buildBotConfrontationPlacements } from './game/kiteBots';
import type {
  BotCombatIntensity,
  GamePhase,
  GameSettings,
  HudSnapshot,
  PlayableMapId,
  WorldMapDocument,
} from './game/types';
import {
  buildDefaultWorldMap,
  surfaceHeightAt,
  terrainHeightAt,
} from './game/worldLayout';
import {
  clearWorldMapLocalCache,
  cloneWorldMapDocument,
  saveWorldMapLocalCache,
  validateWorldMapDocument,
} from './game/worldMapData';

const INITIAL_HUD: HudSnapshot = {
  zone: 'Largo da Entrada · Comunidade',
  compassDeg: 355,
  compassLabel: 'N',
  altitude: 0,
  isGrounded: true,
  isSprinting: false,
  pointerLocked: false,
  kiteMode: 'stowed',
  lineLength: 15.5,
  tensionPct: 38,
  windSpeedKmh: 26,
  kiteAltitude: 0,
  canCollect: false,
  kiteHint: null,
  isPulling: false,
  isSpinning: false,
  desbiqueActive: false,
  bicoAngleDeg: 5,
  lineSlackM: 0,
  nearShopCounter: false,
  nearF10KiteStall: false,
  isZooming: false,
  zoomMultiplier: 1,
  rigPalmRollDeg: -6,
  rigCupped: 0,
  rigZoomDropY: 0,
  rigReelBlend: 0,
  equippedKiteName: null,
  equippedKiteModelId: null,
  equippedHasRabiola: false,
  equippedRabiolaMeters: 0,
  coins: 150,
  cruzoActive: false,
  cruzoProgressPct: 0,
  cruzoBotName: null,
  rabiolaSnagActive: false,
  rabiolaSnagMode: null,
  rabiolaSnagTargetName: null,
  rabiolaSnagProgressPct: 0,
  rabiolaSnagRemainingSec: 0,
  nearbyCutKiteName: null,
  nearbyGrabbableLineKiteName: null,
  isHoldingRecoveredLine: false,
  maxLineLength: 55,
  botsFlyingCount: 0,
  cutKitesCount: 0,
  nearBikeShopCounter: false,
  ownedBikesCount: 0,
  equippedBikeName: null,
  isRidingBike: false,
  bikeSpeedKmh: 0,
  activeBairroHunters: 0,
  activeFavelaHunters: 0,
  botMaxLineMin: 300,
  botMaxLineMax: 500,
  cutRewardCoins: null,
  cutRewardMessage: null,
  equippedCarretilhaName: 'Carretilha Simples Vermelha',
  equippedManivelaName: null,
  equippedLinhaName: 'Linha Pura Branca 55m',
  nearBambooShopCounter: false,
  nearPlayerCar: false,
  isDrivingCar: false,
  carSpeedKmh: 0,
  carSeatIndex: 0,
  carSeatName: 'Motorista',
  carIsDriver: true,
  carGear: 0,
  carRpm: 820,
  carColorHex: DEFAULT_PLAYER_CAR_COLOR,
  nearCarSpawner: false,
  equippedBambooId: null,
  equippedBambooName: null,
  equippedBambooReachM: 0,
  bambooSwingActive: false,
  forestKiteHint: null,
  recoveredForestKitesCount: 0,
  cameraMode: 'first_person',
};

function checkAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function getInitialMapIdFromUrl(): PlayableMapId {
  if (typeof window === 'undefined') return 'bairro_livre';
  const params = new URLSearchParams(window.location.search);
  const mapParam = params.get('map');
  if (
    mapParam === 'festival' ||
    mapParam === 'pipao_rabioludo' ||
    mapParam === 'bairro_livre' ||
    mapParam === 'morros_estrada'
  ) {
    return mapParam;
  }
  const atParam = params.get('at') ?? '';
  if (atParam.startsWith('pipao_')) return 'pipao_rabioludo';
  if (atParam.startsWith('morros')) return 'morros_estrada';
  if (atParam === 'festival' || atParam === 'bambushop' || atParam === 'mata') return 'festival';
  return 'bairro_livre';
}

function getInviteRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('room');
  return code && code.trim().length >= 3 ? code.trim().toUpperCase() : null;
}

function detectTouchLayout(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return (
    coarse ||
    window.innerWidth < 900 ||
    (window.innerHeight <= 480 && window.innerWidth < 1024)
  );
}

const INITIAL_EDITOR_TOOL: EditorToolState = {
  mode: 'build',
  category: 'casas',
  catalogId: EDITOR_CATALOG[0].id,
  entityKind: EDITOR_CATALOG[0].entityKind,
  presetKey: EDITOR_CATALOG[0].presetKey,
  rotationY: 0,
  brushRadius: 42,
  brushHeight: 22,
  brushFalloff: 'smooth',
  wireFromPoleId: null,
};

type LobbyModalKind =
  | 'none'
  | 'settings'
  | 'credits'
  | 'map_select'
  | 'character_customize'
  | 'multiplayer';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ThreeEngine | null>(null);
  const [inviteJoinCode] = useState<string | null>(getInviteRoomCodeFromUrl);

  const [phase, setPhase] = useState<GamePhase>(() =>
    checkAutostart() ? 'playing' : 'initial_loading',
  );
  const [lobbyModal, setLobbyModal] = useState<LobbyModalKind>(() =>
    getInviteRoomCodeFromUrl() ? 'multiplayer' : 'none',
  );
  const [mpState, setMpState] = useState<MultiplayerClientState>(() =>
    multiplayerClient.getState(),
  );
  const [pauseSettingsOpen, setPauseSettingsOpen] = useState(false);
  const [selectedMapId, setSelectedMapId] = useState<PlayableMapId>(
    getInitialMapIdFromUrl,
  );
  const [initProgress, setInitProgress] = useState<{
    enginePct: number;
    visualPct: number;
    stageLabel: string;
  }>({
    enginePct: 8,
    visualPct: 8,
    stageLabel: 'Inicializando motor 3D e áudio...',
  });
  const [mapLoadProgress, setMapLoadProgress] = useState<{
    pct: number;
    detail: string;
  }>({
    pct: 0,
    detail: 'Preparando mapa...',
  });
  const [mapLoadFadeOut, setMapLoadFadeOut] = useState(false);
  const mapLoadFadeTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (mapLoadFadeTimerRef.current !== null) {
        window.clearTimeout(mapLoadFadeTimerRef.current);
        mapLoadFadeTimerRef.current = null;
      }
    };
  }, []);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [inventory, setInventory] = useState<InventoryState>(() =>
    createInitialInventoryState(),
  );
  const [settings, setSettings] = useState<GameSettings>(() =>
    loadSavedOrRecommendedGameSettings(),
  );
  const [playerAppearance, setPlayerAppearance] =
    useState<PlayerAppearanceConfig>(() => loadSavedPlayerAppearance());
  const [isTouchLayout, setIsTouchLayout] = useState<boolean>(detectTouchLayout);
  const {
    isFullscreen,
    isPortrait,
    fullscreenSupported,
    toggleFullscreen,
    enterLandscapeFullscreen,
  } = useMobileDisplayState(isTouchLayout);

  // Admin & F10 Map Editor State (auth token held strictly in memory, never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);
  const [editorDoc, setEditorDoc] = useState<WorldMapDocument | null>(null);
  const [editorTool, setEditorTool] = useState<EditorToolState>(INITIAL_EDITOR_TOOL);
  const [editorSelection, setEditorSelection] = useState<EditorSelection | null>(null);
  const [editorStatusMsg, setEditorStatusMsg] = useState<string | null>(null);
  const [editorSaving, setEditorSaving] = useState(false);
  const [undoCount, setUndoCount] = useState(0);

  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;
  const settingsRef = useRef<GameSettings>(settings);
  settingsRef.current = settings;
  const adminTokenRef = useRef<string | null>(adminToken);
  adminTokenRef.current = adminToken;
  const editorToolRef = useRef<EditorToolState>(editorTool);
  editorToolRef.current = editorTool;
  const editorSelectionRef = useRef<EditorSelection | null>(editorSelection);
  editorSelectionRef.current = editorSelection;
  const undoStackRef = useRef<UndoStack>(new UndoStack(45));
  const preEditorPhaseRef = useRef<GamePhase>('playing');
  const pendingSaveAfterAuthRef = useRef(false);
  const mapLoadRequestSeqRef = useRef(0);

  // Keep body data-state synchronized with GamePhase
  useEffect(() => {
    document.body.dataset.state = phase;
    engineRef.current?.setPhase(phase);
  }, [phase]);

  // Keep engine settings & persistent storage synchronized
  useEffect(() => {
    saveGameSettings(settings);
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  // Keep player appearance synchronized with ThreeEngine
  useEffect(() => {
    engineRef.current?.setPlayerAppearance(playerAppearance);
  }, [playerAppearance]);

  // Synchronize lobby background music track across screens & settings without restarting inside lobby menus
  useEffect(() => {
    if (phase === 'initial_loading') {
      lobbyMusic.preload();
    }
    lobbyMusic.sync(phase, settings);
  }, [phase, settings]);

  useEffect(() => {
    const unsub = multiplayerClient.subscribe(setMpState);
    return () => {
      unsub();
      lobbyMusic.dispose();
    };
  }, []);

  // Smooth real-milestone progress ramp during Initial Loading -> auto-enter Lobby at 100%
  useEffect(() => {
    if (phase !== 'initial_loading') return;
    const timer = window.setInterval(() => {
      setInitProgress((prev) => {
        if (prev.visualPct >= 100 && prev.enginePct >= 100) {
          return prev;
        }
        const ceiling = Math.max(prev.visualPct, prev.enginePct);
        const step = prev.enginePct >= 100 ? 14 : 6;
        const nextVisual = Math.min(ceiling, prev.visualPct + step);
        if (nextVisual === prev.visualPct) return prev;
        return { ...prev, visualPct: nextVisual };
      });
    }, 65);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (
      phase === 'initial_loading' &&
      initProgress.enginePct >= 100 &&
      initProgress.visualPct >= 100
    ) {
      const doneTimer = window.setTimeout(() => {
        setPhase((cur) => (cur === 'initial_loading' ? 'lobby' : cur));
      }, 220);
      return () => window.clearTimeout(doneTimer);
    }
  }, [phase, initProgress.enginePct, initProgress.visualPct]);

  // Unlock WebAudio & lobby music on genuine user activation gestures during menu/loading screens
  const handleUnlockMenuAudio = useCallback(() => {
    engineRef.current?.unlockAudio();
    if (phaseRef.current === 'initial_loading' || phaseRef.current === 'lobby') {
      lobbyMusic.unlockFromGesture();
    }
  }, []);

  const handleLobbyAudioPreview = useCallback((preview: GameSettings) => {
    lobbyMusic.sync(phaseRef.current, preview);
  }, []);

  useEffect(() => {
    if (
      phase !== 'initial_loading' &&
      phase !== 'lobby' &&
      phase !== 'map_loading'
    ) {
      return;
    }
    const onGesture = (ev: Event) => {
      engineRef.current?.unlockAudio();
      if (phase !== 'initial_loading' && phase !== 'lobby') {
        return;
      }
      if (
        typeof PointerEvent !== 'undefined' &&
        ev instanceof PointerEvent &&
        ev.type === 'pointerdown' &&
        ev.pointerType === 'touch'
      ) {
        return;
      }
      lobbyMusic.unlockFromGesture();
    };
    const events: ReadonlyArray<keyof WindowEventMap> = [
      'pointerdown',
      'mousedown',
      'pointerup',
      'click',
      'touchend',
      'keydown',
    ];
    for (const ev of events) {
      window.addEventListener(ev, onGesture, { capture: true, passive: true });
    }
    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, onGesture, { capture: true });
      }
    };
  }, [phase]);

  // Keep ThreeEngine 3D editor preview/gizmos synchronized
  useEffect(() => {
    engineRef.current?.setEditorCursorConfig({
      active: phase === 'editor',
      kind: editorTool.mode === 'select' ? 'select' : editorTool.entityKind,
      presetKey: editorTool.presetKey,
      rotationY: editorTool.rotationY,
      brushRadius: editorTool.brushRadius,
      brushHeight: editorTool.brushHeight,
      selected: editorSelection,
      wireFromPoleId: editorTool.wireFromPoleId,
    });
  }, [phase, editorTool, editorSelection]);

  // Track responsive touch layout on resize & orientationchange and keep engine touch mode synced
  useEffect(() => {
    engineRef.current?.setTouchInputMode(isTouchLayout);
  }, [isTouchLayout]);

  useEffect(() => {
    const onResize = () => setIsTouchLayout(detectTouchLayout());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  const flashEditorStatus = useCallback((msg: string) => {
    setEditorStatusMsg(msg);
  }, []);

  const commitEditorDoc = useCallback(
    (
      nextDoc: WorldMapDocument,
      options?: { pushUndoFrom?: WorldMapDocument; rebuildTerrain?: boolean },
    ) => {
      if (options?.pushUndoFrom) {
        undoStackRef.current.push(options.pushUndoFrom);
        setUndoCount(undoStackRef.current.length);
      }
      const cloned = cloneWorldMapDocument(nextDoc);
      setEditorDoc(cloned);
      engineRef.current?.applyWorldMapDocument(
        cloned,
        options?.rebuildTerrain ?? true,
      );
    },
    [],
  );

  const handleUpdateDocument = useCallback(
    (
      updater: (draft: WorldMapDocument) => void,
      recordUndo = true,
      rebuildTerrain = false,
    ) => {
      const current = engineRef.current?.getWorldMapDocument();
      if (!current) return;
      const before = recordUndo ? cloneWorldMapDocument(current) : undefined;
      updater(current);
      commitEditorDoc(current, {
        pushUndoFrom: before,
        rebuildTerrain,
      });
    },
    [commitEditorDoc],
  );

  const handleUndo = useCallback(() => {
    const prevDoc = undoStackRef.current.pop();
    if (!prevDoc) return;
    setUndoCount(undoStackRef.current.length);
    setEditorSelection(null);
    setEditorDoc(prevDoc);
    engineRef.current?.applyWorldMapDocument(prevDoc, true);
    flashEditorStatus('Alteração desfeita.');
  }, [flashEditorStatus]);

  const handleDeleteSelected = useCallback(() => {
    const sel = editorSelectionRef.current;
    if (!sel) return;
    const current = engineRef.current?.getWorldMapDocument();
    if (!current) return;
    const before = cloneWorldMapDocument(current);
    const removed = deleteEntityFromMap(current, sel);
    if (!removed) return;
    setEditorSelection(null);
    commitEditorDoc(current, {
      pushUndoFrom: before,
      rebuildTerrain: sel.kind === 'terrain',
    });
    flashEditorStatus('Objeto removido do mapa.');
  }, [commitEditorDoc, flashEditorStatus]);

  const handleDuplicateSelected = useCallback(() => {
    const sel = editorSelectionRef.current;
    if (!sel) return;
    const current = engineRef.current?.getWorldMapDocument();
    if (!current) return;
    const before = cloneWorldMapDocument(current);
    const nextSel = duplicateEntityInMap(current, sel);
    if (!nextSel) return;
    setEditorSelection(nextSel);
    commitEditorDoc(current, {
      pushUndoFrom: before,
      rebuildTerrain: sel.kind === 'terrain',
    });
    flashEditorStatus('Objeto duplicado.');
  }, [commitEditorDoc, flashEditorStatus]);

  const handleDisconnectPoleWires = useCallback(
    (poleId: string) => {
      const current = engineRef.current?.getWorldMapDocument();
      if (!current) return;
      const before = cloneWorldMapDocument(current);
      const count = disconnectPolesWires(current, poleId, null);
      if (count === 0) {
        flashEditorStatus('Nenhum fio conectado a este poste.');
        return;
      }
      commitEditorDoc(current, { pushUndoFrom: before, rebuildTerrain: false });
      flashEditorStatus(`${count} fio(s) removido(s) do poste.`);
    },
    [commitEditorDoc, flashEditorStatus],
  );

  const handleStartBotConfrontation = useCallback(
    (count: number, intensity: BotCombatIntensity) => {
      const engine = engineRef.current;
      if (!engine) return;
      const current = engine.getWorldMapDocument();
      const before = cloneWorldMapDocument(current);
      const focus = engine.getEditorFocusGroundPoint();
      const keptBots = (current.bots ?? []).filter(
        (b) => !b.id.startsWith('bot-test-'),
      );
      const testBots = buildBotConfrontationPlacements({
        centerX: focus.x,
        centerZ: focus.z,
        count,
        intensity,
      });
      current.botCombatIntensity = intensity;
      current.bots = [...keptBots, ...testBots];
      setEditorSelection(null);
      commitEditorDoc(current, { pushUndoFrom: before, rebuildTerrain: false });
      engine.preparePlayerToObserveConfrontation(focus.x, focus.z);
      setPhase('playing');
    },
    [commitEditorDoc],
  );

  const handleClearBotConfrontation = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = engine.getWorldMapDocument();
    const prevCount = (current.bots ?? []).length;
    const keptBots = (current.bots ?? []).filter(
      (b) => !b.id.startsWith('bot-test-'),
    );
    if (keptBots.length === prevCount) {
      flashEditorStatus('Nenhum bot de teste no mapa.');
      return;
    }
    const before = cloneWorldMapDocument(current);
    current.bots = keptBots;
    setEditorSelection(null);
    commitEditorDoc(current, { pushUndoFrom: before, rebuildTerrain: false });
    flashEditorStatus('Bots de teste removidos.');
  }, [commitEditorDoc, flashEditorStatus]);

  const executeSaveMapWithToken = useCallback(
    async (token: string, fullMapSnapshot: WorldMapDocument) => {
      setEditorSaving(true);
      try {
        const resp = await fetch('/api/map', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ map: fullMapSnapshot }),
        });
        if (resp.status === 401) {
          setAdminToken(null);
          engineRef.current?.setAdminAuthorized(false);
          pendingSaveAfterAuthRef.current = true;
          setAdminAuthOpen(true);
          flashEditorStatus('Sessão expirada. Autentique-se novamente para concluir o salvamento.');
          return;
        }
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          savedAt?: string;
          error?: string;
        };
        if (!resp.ok || !data.ok) {
          flashEditorStatus(data.error ?? 'Erro ao salvar o mapa no servidor.');
          return;
        }
        const savedAt = data.savedAt ?? new Date().toISOString();
        const persistedFullDoc = cloneWorldMapDocument({
          ...fullMapSnapshot,
          savedAt,
        });
        saveWorldMapLocalCache(persistedFullDoc);
        engineRef.current?.updateWorldMapSavedAt(savedAt);
        setEditorDoc(engineRef.current?.getWorldMapDocument() ?? persistedFullDoc);
        flashEditorStatus('Mapa salvo permanentemente no servidor!');
      } catch {
        saveWorldMapLocalCache(fullMapSnapshot);
        flashEditorStatus('Servidor offline; salvo no cache local.');
      } finally {
        setEditorSaving(false);
      }
    },
    [flashEditorStatus],
  );

  const openEditorWithToken = useCallback(
    (token: string) => {
      setAdminToken(token);
      setAdminAuthOpen(false);
      engineRef.current?.setAdminAuthorized(true);
      const doc = engineRef.current?.getWorldMapDocument() ?? buildDefaultWorldMap();
      setEditorDoc(doc);
      setEditorSelection(null);
      setEditorStatusMsg('Editor F10 desbloqueado (Admin).');
      if (phaseRef.current !== 'editor') {
        preEditorPhaseRef.current =
          phaseRef.current === 'lobby' || phaseRef.current === 'title'
            ? 'lobby'
            : 'playing';
      }
      setLobbyModal('none');
      setPauseSettingsOpen(false);
      setPhase('editor');
      if (pendingSaveAfterAuthRef.current) {
        pendingSaveAfterAuthRef.current = false;
        const fullDoc = engineRef.current?.getFullWorldMapDocument() ?? cloneWorldMapDocument(doc);
        void executeSaveMapWithToken(token, fullDoc);
      }
    },
    [executeSaveMapWithToken],
  );

  const handleToggleEditorRequested = useCallback(async () => {
    if (multiplayerClient.isOnlineSessionActive()) {
      return;
    }
    if (phaseRef.current === 'editor') {
      const resumePhase =
        preEditorPhaseRef.current === 'lobby' || preEditorPhaseRef.current === 'title'
          ? 'lobby'
          : 'playing';
      setPhase(resumePhase);
      return;
    }

    engineRef.current?.exitPointerLock();
    const existingToken = adminTokenRef.current;
    if (existingToken) {
      try {
        const resp = await fetch('/api/admin/status', {
          headers: { Authorization: `Bearer ${existingToken}` },
        });
        if (resp.ok) {
          const data = (await resp.json()) as { authenticated?: boolean };
          if (data.authenticated) {
            openEditorWithToken(existingToken);
            return;
          }
        }
      } catch {
        // Fall through to modal prompt
      }
      setAdminToken(null);
      engineRef.current?.setAdminAuthorized(false);
    }

    preEditorPhaseRef.current =
      phaseRef.current === 'lobby' || phaseRef.current === 'title'
        ? 'lobby'
        : 'playing';
    if (phaseRef.current === 'playing') {
      setPhase('paused');
    }
    setAdminAuthOpen(true);
  }, [openEditorWithToken]);

  const handleEditorWorldClick = useCallback(
    (hit: { x: number; y: number; z: number; shiftKey: boolean }) => {
      if (phaseRef.current !== 'editor' || !adminTokenRef.current) return;
      const engine = engineRef.current;
      if (!engine) return;
      const current = engine.getWorldMapDocument();
      const tool = editorToolRef.current;
      const curSel = editorSelectionRef.current;
      const x = Math.round(hit.x * 100) / 100;
      const z = Math.round(hit.z * 100) / 100;
      const groundY = terrainHeightAt(x, z);
      const walkableY = Math.max(groundY, surfaceHeightAt(x, z));

      // Select / Move mode
      if (tool.mode === 'select') {
        if (hit.shiftKey && curSel) {
          const before = cloneWorldMapDocument(current);
          let moved = false;
          if (curSel.kind === 'house') {
            const h = current.houses.find((item) => item.id === curSel.id);
            if (h) {
              h.x = x;
              h.z = z;
              h.baseY = groundY;
              moved = true;
            }
          } else if (curSel.kind === 'tree') {
            const t = current.trees.find((item) => item.id === curSel.id);
            if (t) {
              t.x = x;
              t.z = z;
              t.baseY = groundY;
              moved = true;
            }
          } else if (curSel.kind === 'pole') {
            const p = current.poles.find((item) => item.id === curSel.id);
            if (p) {
              p.x = x;
              p.z = z;
              p.baseY = groundY;
              moved = true;
            }
          } else if (
            curSel.kind === 'asphalt' ||
            curSel.kind === 'dirt' ||
            curSel.kind === 'sidewalk'
          ) {
            const list =
              curSel.kind === 'asphalt'
                ? current.asphaltRoads
                : curSel.kind === 'dirt'
                  ? current.dirtRoads
                  : current.sidewalks;
            const r = list.find((item) => item.id === curSel.id);
            if (r) {
              r.x = x;
              r.z = z;
              r.baseY = groundY;
              moved = true;
            }
          } else if (curSel.kind === 'wall') {
            const w = current.walls.find((item) => item.id === curSel.id);
            if (w) {
              w.x = x;
              w.z = z;
              w.baseY = groundY;
              moved = true;
            }
          } else if (curSel.kind === 'prop') {
            const pr = current.props.find((item) => item.id === curSel.id);
            if (pr) {
              pr.x = x;
              pr.z = z;
              pr.baseY = walkableY;
              moved = true;
            }
          } else if (curSel.kind === 'bot') {
            const b = (current.bots ?? []).find((item) => item.id === curSel.id);
            if (b) {
              b.x = x;
              b.z = z;
              b.baseY = walkableY;
              moved = true;
            }
          } else if (curSel.kind === 'xepeiro') {
            const xp = (current.xepeiros ?? []).find((item) => item.id === curSel.id);
            if (xp) {
              xp.x = x;
              xp.z = z;
              xp.baseY = walkableY;
              moved = true;
            }
          } else if (curSel.kind === 'collector_bot') {
            const col = (current.collectorBots ?? []).find((item) => item.id === curSel.id);
            if (col) {
              col.x = x;
              col.z = z;
              col.baseY = groundY;
              moved = true;
            }
          } else if (curSel.kind === 'terrain') {
            const tm = current.terrainMods.find((item) => item.id === curSel.id);
            if (tm) {
              tm.x = x;
              tm.z = z;
              moved = true;
            }
          }
          if (moved) {
            commitEditorDoc(current, {
              pushUndoFrom: before,
              rebuildTerrain: curSel.kind === 'terrain',
            });
            flashEditorStatus(`Movido para (${x.toFixed(1)}, ${z.toFixed(1)}).`);
          }
          return;
        }

        const picked = pickEntityAtWorldPoint(current, x, z);
        setEditorSelection(picked);
        flashEditorStatus(
          picked
            ? `Selecionado: ${picked.kind} (${picked.id})`
            : 'Nenhum objeto encontrado neste ponto.',
        );
        return;
      }

      // Wire connect/disconnect mode
      if (tool.entityKind === 'wire') {
        let nearestPole: { id: string; dist: number } | null = null;
        for (const p of current.poles) {
          const d = Math.hypot(x - p.x, z - p.z);
          if (d <= 6.5 && (!nearestPole || d < nearestPole.dist)) {
            nearestPole = { id: p.id, dist: d };
          }
        }
        if (!nearestPole) {
          flashEditorStatus('Clique mais perto de um poste para ligar/remover fios.');
          return;
        }
        if (!tool.wireFromPoleId) {
          setEditorTool((prev) => ({ ...prev, wireFromPoleId: nearestPole!.id }));
          flashEditorStatus(
            `1º poste marcado (${nearestPole.id}). Agora clique no 2º poste.`,
          );
          return;
        }
        if (tool.wireFromPoleId === nearestPole.id) {
          setEditorTool((prev) => ({ ...prev, wireFromPoleId: null }));
          flashEditorStatus('Seleção de poste cancelada.');
          return;
        }

        const before = cloneWorldMapDocument(current);
        if (tool.presetKey === 'wire_disconnect') {
          const removed = disconnectPolesWires(
            current,
            tool.wireFromPoleId,
            nearestPole.id,
          );
          setEditorTool((prev) => ({ ...prev, wireFromPoleId: null }));
          if (removed > 0) {
            commitEditorDoc(current, { pushUndoFrom: before, rebuildTerrain: false });
            flashEditorStatus(`Removido(s) ${removed} fio(s) entre os postes.`);
          } else {
            flashEditorStatus('Não havia fio ligando esses dois postes.');
          }
        } else {
          const res = connectPolesWithWire(
            current,
            tool.wireFromPoleId,
            nearestPole.id,
          );
          setEditorTool((prev) => ({ ...prev, wireFromPoleId: null }));
          if (res.added) {
            commitEditorDoc(current, { pushUndoFrom: before, rebuildTerrain: false });
            flashEditorStatus('Fio elétrico conectado entre os postes!');
          } else {
            flashEditorStatus('Esses postes já estão conectados.');
          }
        }
        return;
      }

      // Place object / sculpt terrain
      const before = cloneWorldMapDocument(current);
      let newSel: EditorSelection | null = null;
      let rebuildTerrain = false;

      const tagForActiveMap = <T extends { id: string }>(spec: T): T => {
        if (
          engineRef.current?.getActiveMapId() === 'pipao_rabioludo' &&
          !spec.id.toLowerCase().includes('pipao')
        ) {
          spec.id = `pipao-${spec.id}`;
        }
        return spec;
      };

      if (tool.entityKind === 'house') {
        const spec = tagForActiveMap(
          createHouseFromPreset(
            tool.presetKey,
            x,
            z,
            groundY,
            tool.rotationY,
          ),
        );
        current.houses.push(spec);
        newSel = { kind: 'house', id: spec.id };
      } else if (tool.entityKind === 'tree') {
        const spec = tagForActiveMap(
          createTreeFromPreset(
            tool.presetKey,
            x,
            z,
            groundY,
            tool.rotationY,
          ),
        );
        current.trees.push(spec);
        newSel = { kind: 'tree', id: spec.id };
      } else if (tool.entityKind === 'pole') {
        const spec = tagForActiveMap(
          createPoleFromPreset(
            tool.presetKey,
            x,
            z,
            groundY,
            tool.rotationY,
          ),
        );
        current.poles.push(spec);
        newSel = { kind: 'pole', id: spec.id };
      } else if (
        tool.entityKind === 'asphalt' ||
        tool.entityKind === 'dirt' ||
        tool.entityKind === 'sidewalk'
      ) {
        const { bucket, spec } = createRoadFromPreset(
          tool.presetKey,
          x,
          z,
          groundY,
          tool.rotationY,
        );
        tagForActiveMap(spec);
        current[bucket].push(spec);
        newSel = { kind: tool.entityKind, id: spec.id };
      } else if (tool.entityKind === 'wall') {
        const spec = tagForActiveMap(
          createWallFromPreset(
            tool.presetKey,
            x,
            z,
            groundY,
            tool.rotationY,
          ),
        );
        current.walls.push(spec);
        newSel = { kind: 'wall', id: spec.id };
      } else if (tool.entityKind === 'prop') {
        const spec = tagForActiveMap(
          createPropFromPreset(
            tool.presetKey,
            x,
            z,
            walkableY,
            tool.rotationY,
          ),
        );
        current.props.push(spec);
        newSel = { kind: 'prop', id: spec.id };
      } else if (tool.entityKind === 'bot') {
        const spec = tagForActiveMap(
          createBotFromPreset(
            tool.presetKey,
            x,
            z,
            walkableY,
            tool.rotationY,
          ),
        );
        if (engineRef.current?.getActiveMapId() === 'pipao_rabioludo') {
          spec.modelId = 'tradicional';
          spec.randomModel = false;
        }
        current.bots = [...(current.bots ?? []), spec];
        newSel = { kind: 'bot', id: spec.id };
      } else if (tool.entityKind === 'xepeiro') {
        const spec = tagForActiveMap(
          createXepeiroFromPreset(
            tool.presetKey,
            x,
            z,
            walkableY,
            tool.rotationY,
          ),
        );
        if (engineRef.current?.getActiveMapId() === 'pipao_rabioludo') {
          const role = spec.role ?? (spec.transport === 'foot' ? 'hibrido' : 'xepeiro');
          if (spec.modelId !== undefined || role !== 'xepeiro') {
            spec.modelId = 'tradicional';
          }
        }
        current.xepeiros = [...(current.xepeiros ?? []), spec];
        newSel = { kind: 'xepeiro', id: spec.id };
      } else if (tool.entityKind === 'collector_bot') {
        const spec = tagForActiveMap(
          createCollectorBotFromPreset(
            tool.presetKey,
            x,
            z,
            groundY,
            tool.rotationY,
          ),
        );
        current.collectorBots = [...(current.collectorBots ?? []), spec];
        newSel = { kind: 'collector_bot', id: spec.id };
      } else if (tool.entityKind === 'terrain') {
        const mod = tagForActiveMap(
          createTerrainModFromPreset(
            tool.presetKey,
            x,
            z,
            groundY,
            tool.brushRadius,
            tool.brushHeight,
          ),
        );
        current.terrainMods.push(mod);
        newSel = { kind: 'terrain', id: mod.id };
        rebuildTerrain = true;
      }

      if (newSel) {
        setEditorSelection(newSel);
        commitEditorDoc(current, { pushUndoFrom: before, rebuildTerrain });
        flashEditorStatus('Adicionado ao mapa! Lembre de salvar.');
      }
    },
    [commitEditorDoc, flashEditorStatus],
  );

  const handleEditorRotateDelta = useCallback(
    (deltaRad: number) => {
      if (phaseRef.current !== 'editor') return;
      const tool = editorToolRef.current;
      const sel = editorSelectionRef.current;
      if (tool.mode === 'select' && sel) {
        handleUpdateDocument((d) => {
          if (sel.kind === 'house') {
            const h = d.houses.find((item) => item.id === sel.id);
            if (h) h.rotationY += deltaRad;
          } else if (sel.kind === 'tree') {
            const t = d.trees.find((item) => item.id === sel.id);
            if (t) t.rotationY += deltaRad;
          } else if (sel.kind === 'pole') {
            const p = d.poles.find((item) => item.id === sel.id);
            if (p) p.rotationY += deltaRad;
          } else if (
            sel.kind === 'asphalt' ||
            sel.kind === 'dirt' ||
            sel.kind === 'sidewalk'
          ) {
            const list =
              sel.kind === 'asphalt'
                ? d.asphaltRoads
                : sel.kind === 'dirt'
                  ? d.dirtRoads
                  : d.sidewalks;
            const r = list.find((item) => item.id === sel.id);
            if (r) r.rotationY += deltaRad;
          } else if (sel.kind === 'wall') {
            const w = d.walls.find((item) => item.id === sel.id);
            if (w) w.rotationY += deltaRad;
          } else if (sel.kind === 'prop') {
            const pr = d.props.find((item) => item.id === sel.id);
            if (pr) pr.rotationY += deltaRad;
          } else if (sel.kind === 'bot') {
            const b = (d.bots ?? []).find((item) => item.id === sel.id);
            if (b) b.rotationY += deltaRad;
          } else if (sel.kind === 'xepeiro') {
            const xp = (d.xepeiros ?? []).find((item) => item.id === sel.id);
            if (xp) xp.rotationY += deltaRad;
          } else if (sel.kind === 'collector_bot') {
            const col = (d.collectorBots ?? []).find((item) => item.id === sel.id);
            if (col) col.rotationY += deltaRad;
          }
        }, false);
      } else {
        setEditorTool((prev) => ({
          ...prev,
          rotationY: prev.rotationY + deltaRad,
        }));
      }
    },
    [handleUpdateDocument],
  );

  // Global keyboard shortcuts while inside Editor F10 (Ctrl+Z Undo, Delete)
  useEffect(() => {
    if (phase !== 'editor') return;
    const onEditorKeys = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (e.code === 'Delete' || e.code === 'Backspace') {
        if (editorSelectionRef.current) {
          e.preventDefault();
          handleDeleteSelected();
        }
      }
    };
    window.addEventListener('keydown', onEditorKeys);
    return () => window.removeEventListener('keydown', onEditorKeys);
  }, [phase, handleUndo, handleDeleteSelected]);

  const handleSaveMap = useCallback(async () => {
    const fullDoc = engineRef.current?.getFullWorldMapDocument();
    if (!fullDoc) {
      flashEditorStatus('Mapa ainda está carregando.');
      return;
    }
    const token = adminTokenRef.current;
    if (!token) {
      pendingSaveAfterAuthRef.current = true;
      setAdminAuthOpen(true);
      flashEditorStatus('Autentique-se como administrador para salvar o mapa.');
      return;
    }
    await executeSaveMapWithToken(token, fullDoc);
  }, [executeSaveMapWithToken, flashEditorStatus]);

  const handleResetMap = useCallback(async () => {
    const token = adminTokenRef.current;
    if (!token) return;
    setEditorSaving(true);
    try {
      const resp = await fetch('/api/map/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 401) {
        setAdminToken(null);
        engineRef.current?.setAdminAuthorized(false);
        setAdminAuthOpen(true);
        setEditorSaving(false);
        return;
      }
      clearWorldMapLocalCache();
      undoStackRef.current.clear();
      setUndoCount(0);
      setEditorSelection(null);
      const fresh = buildDefaultWorldMap();
      engineRef.current?.loadFullWorldMapDocument(fresh);
      const scoped = engineRef.current?.getWorldMapDocument() ?? fresh;
      setEditorDoc(scoped);
      flashEditorStatus('Mapa restaurado para o padrão completo!');
    } catch {
      flashEditorStatus('Falha ao restaurar o mapa no servidor.');
    } finally {
      setEditorSaving(false);
    }
  }, [flashEditorStatus]);

  const handleImportJson = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText);
        const validated = validateWorldMapDocument(parsed);
        if (!validated) {
          flashEditorStatus('Arquivo JSON de mapa inválido.');
          return;
        }
        const current = engineRef.current?.getWorldMapDocument();
        setEditorSelection(null);
        const hasMultipleRegions =
          validated.houses.some((h) => h.z >= 2450) ||
          validated.trees.some((t) => t.x > 520) && validated.houses.some((h) => h.z < 605);
        if (hasMultipleRegions) {
          engineRef.current?.loadFullWorldMapDocument(validated);
          setEditorDoc(engineRef.current?.getWorldMapDocument() ?? validated);
        } else {
          commitEditorDoc(validated, {
            pushUndoFrom: current,
            rebuildTerrain: true,
          });
        }
        flashEditorStatus('Mapa importado! Clique em Salvar Mapa para gravar.');
      } catch {
        flashEditorStatus('Erro ao ler o arquivo JSON.');
      }
    },
    [commitEditorDoc, flashEditorStatus],
  );

  const handleLogoutAdmin = useCallback(async () => {
    const token = adminTokenRef.current;
    if (token) {
      fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {
        // Ignore network errors on logout
      });
    }
    setAdminToken(null);
    engineRef.current?.setAdminAuthorized(false);
    const resumePhase =
      preEditorPhaseRef.current === 'lobby' || preEditorPhaseRef.current === 'title'
        ? 'lobby'
        : 'playing';
    setPhase(resumePhase);
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const handlePauseRequested = useCallback(() => {
    setPhase((prev) => (prev === 'playing' ? 'paused' : prev));
  }, []);

  const handleOpenShop = useCallback(() => {
    if (engineRef.current) {
      setInventory(engineRef.current.getInventoryState());
    }
    setPhase((prev) => (prev === 'playing' ? 'shop' : prev));
  }, []);

  const handleOpenBikeShop = useCallback(() => {
    if (engineRef.current) {
      setInventory(engineRef.current.getInventoryState());
    }
    setPhase((prev) => (prev === 'playing' ? 'bike_shop' : prev));
  }, []);

  const handleOpenBambooShop = useCallback(() => {
    if (engineRef.current) {
      setInventory(engineRef.current.getInventoryState());
    }
    setPhase((prev) => (prev === 'playing' ? 'bamboo_shop' : prev));
  }, []);

  const handleOpenCarSpawner = useCallback(() => {
    const activeMap = engineRef.current?.getActiveMapId() ?? selectedMapId;
    if (!isPlayerCarEnabledOnMap(activeMap)) return;
    setPhase((prev) => (prev === 'playing' ? 'car_spawner' : prev));
  }, [selectedMapId]);

  const handleOpenInventory = useCallback(() => {
    if (engineRef.current) {
      setInventory(engineRef.current.getInventoryState());
    }
    setPhase((prev) => (prev === 'playing' ? 'inventory' : prev));
  }, []);

  // Mount Three.js engine once in isolated sibling ref container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new ThreeEngine(mountEl, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPauseRequested: () => handlePauseRequested(),
      onToggleMute: () => handleToggleMute(),
      onOpenShop: () => handleOpenShop(),
      onOpenBikeShop: () => handleOpenBikeShop(),
      onOpenBambooShop: () => handleOpenBambooShop(),
      onOpenCarSpawner: () => handleOpenCarSpawner(),
      onOpenInventory: () => handleOpenInventory(),
      onInventoryChanged: (nextInv) => setInventory(nextInv),
      onToggleEditorRequested: () => {
        void handleToggleEditorRequested();
      },
      onEditorWorldClick: (hit) => handleEditorWorldClick(hit),
      onEditorRotateDelta: (delta) => handleEditorRotateDelta(delta),
      onAutoQualityAdjusted: (nextQuality) => {
        setSettings((prev) =>
          prev.autoQuality && prev.quality !== nextQuality
            ? { ...prev, quality: nextQuality }
            : prev,
        );
      },
      onInitProgress: (pct, stageLabel) => {
        setInitProgress((prev) => ({
          enginePct: Math.max(prev.enginePct, pct),
          visualPct: Math.max(prev.visualPct, Math.min(pct, prev.visualPct + 18)),
          stageLabel,
        }));
      },
    });
    engineRef.current = engine;
    setInventory(engine.getInventoryState());
    engine.setPlayerAppearance(loadSavedPlayerAppearance());
    engine.setTouchInputMode(detectTouchLayout());
    engine.setPhase(phaseRef.current);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [
    handleEditorRotateDelta,
    handleEditorWorldClick,
    handleOpenBambooShop,
    handleOpenBikeShop,
    handleOpenCarSpawner,
    handleOpenInventory,
    handleOpenShop,
    handlePauseRequested,
    handleToggleEditorRequested,
    handleToggleMute,
  ]);

  const handleConfirmMap = useCallback(async (mapId: PlayableMapId) => {
    if (
      mapId !== 'bairro_livre' &&
      mapId !== 'pipao_rabioludo' &&
      mapId !== 'festival' &&
      mapId !== 'morros_estrada'
    ) {
      return;
    }
    const reqId = ++mapLoadRequestSeqRef.current;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    // Synchronously lock selected map & phase before any async work
    if (mapLoadFadeTimerRef.current !== null) {
      window.clearTimeout(mapLoadFadeTimerRef.current);
      mapLoadFadeTimerRef.current = null;
    }
    setMapLoadFadeOut(false);
    setSelectedMapId(mapId);
    setLobbyModal('none');
    setMapLoadProgress({ pct: 6, detail: 'Preparando entrada no mapa...' });
    phaseRef.current = 'map_loading';
    document.body.dataset.state = 'map_loading';
    setPhase('map_loading');
    // Begin lobby music fade-out immediately upon entering a map
    lobbyMusic.sync('map_loading', settingsRef.current);

    try {
      // Preserve offline single-player isolation
      if (multiplayerClient.getState().currentRoom) {
        await multiplayerClient.leaveRoom();
      }
      if (mapLoadRequestSeqRef.current !== reqId || phaseRef.current !== 'map_loading') return;
      multiplayerClient.setInGameOnline(false);
      engineRef.current?.setMultiplayerMode(false, null);

      engineRef.current?.unlockAudio();
      let loaded = true;
      if (engineRef.current) {
        loaded = await engineRef.current.prepareMapLoad(mapId, (pct, detail) => {
          if (mapLoadRequestSeqRef.current !== reqId) return;
          setMapLoadProgress({ pct, detail });
        });
        if (loaded && engineRef.current.getActiveMapId() !== mapId) {
          loaded = false;
        }
      } else {
        setMapLoadProgress({ pct: 100, detail: 'Tudo pronto!' });
      }

      if (mapLoadRequestSeqRef.current !== reqId || phaseRef.current !== 'map_loading') return;
      if (!loaded) {
        phaseRef.current = 'lobby';
        document.body.dataset.state = 'lobby';
        setLobbyModal('map_select');
        lobbyMusic.sync('lobby', settingsRef.current);
        setPhase('lobby');
        return;
      }
      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      setMapLoadFadeOut(true);
      setPhase('playing');
      mapLoadFadeTimerRef.current = window.setTimeout(() => {
        setMapLoadFadeOut(false);
        mapLoadFadeTimerRef.current = null;
      }, 320);
    } catch (err) {
      console.error('[MapLoad] Falha ao carregar mapa selecionado:', mapId, err);
      if (mapLoadRequestSeqRef.current !== reqId) return;
      engineRef.current?.unloadActiveMap();
      phaseRef.current = 'lobby';
      document.body.dataset.state = 'lobby';
      setLobbyModal('map_select');
      lobbyMusic.sync('lobby', settingsRef.current);
      setPhase('lobby');
    }
  }, []);

  const handleEnterOnlineMap = useCallback(async (mapId: PlayableMapId) => {
    if (
      mapId !== 'bairro_livre' &&
      mapId !== 'pipao_rabioludo' &&
      mapId !== 'festival' &&
      mapId !== 'morros_estrada'
    ) {
      return;
    }
    const reqId = ++mapLoadRequestSeqRef.current;
    const curMp = multiplayerClient.getState();
    if (!curMp.account || !curMp.currentRoom) return;

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    lobbyMusic.sync('map_loading', settingsRef.current);
    engineRef.current?.unlockAudio();
    multiplayerClient.setInGameOnline(true);
    if (mapLoadFadeTimerRef.current !== null) {
      window.clearTimeout(mapLoadFadeTimerRef.current);
      mapLoadFadeTimerRef.current = null;
    }
    setMapLoadFadeOut(false);
    setSelectedMapId(mapId);
    setLobbyModal('none');
    setMapLoadProgress({ pct: 6, detail: 'Conectando à sala online...' });
    phaseRef.current = 'map_loading';
    document.body.dataset.state = 'map_loading';
    setPhase('map_loading');

    try {
      let loaded = true;
      if (engineRef.current) {
        loaded = await engineRef.current.prepareMapLoad(mapId, (pct, detail) => {
          if (mapLoadRequestSeqRef.current !== reqId) return;
          setMapLoadProgress({ pct, detail });
        });
        if (mapLoadRequestSeqRef.current !== reqId || phaseRef.current !== 'map_loading') return;
        if (!loaded || engineRef.current.getActiveMapId() !== mapId) {
          multiplayerClient.setInGameOnline(false);
          phaseRef.current = 'lobby';
          document.body.dataset.state = 'lobby';
          setLobbyModal('multiplayer');
          lobbyMusic.sync('lobby', settingsRef.current);
          setPhase('lobby');
          return;
        }
        const latestMp = multiplayerClient.getState();
        engineRef.current.setMultiplayerMode(
          true,
          latestMp.account?.id ?? curMp.account.id,
          latestMp.inventory ?? curMp.inventory,
        );
      } else {
        setMapLoadProgress({ pct: 100, detail: 'Tudo pronto!' });
      }

      if (mapLoadRequestSeqRef.current !== reqId || phaseRef.current !== 'map_loading') return;
      phaseRef.current = 'playing';
      document.body.dataset.state = 'playing';
      setMapLoadFadeOut(true);
      setPhase('playing');
      mapLoadFadeTimerRef.current = window.setTimeout(() => {
        setMapLoadFadeOut(false);
        mapLoadFadeTimerRef.current = null;
      }, 320);
    } catch (err) {
      console.error('[MapLoad] Falha ao carregar mapa online:', mapId, err);
      if (mapLoadRequestSeqRef.current !== reqId) return;
      multiplayerClient.setInGameOnline(false);
      engineRef.current?.setMultiplayerMode(false, null);
      engineRef.current?.unloadActiveMap();
      phaseRef.current = 'lobby';
      document.body.dataset.state = 'lobby';
      setLobbyModal('multiplayer');
      lobbyMusic.sync('lobby', settingsRef.current);
      setPhase('lobby');
    }
  }, []);

  const handleResume = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setPauseSettingsOpen(false);
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  const handleResetPosition = useCallback(() => {
    const activeMap = engineRef.current?.getActiveMapId() ?? selectedMapId;
    engineRef.current?.resetPlayerPosition(activeMap);
    setPauseSettingsOpen(false);
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, [selectedMapId]);

  const handleReturnLobby = useCallback(() => {
    mapLoadRequestSeqRef.current += 1;
    phaseRef.current = 'lobby';
    if (multiplayerClient.isOnlineSessionActive() || multiplayerClient.getState().currentRoom) {
      multiplayerClient.setInGameOnline(false);
      engineRef.current?.setMultiplayerMode(false, null);
      void multiplayerClient.leaveRoom();
    }
    engineRef.current?.unloadActiveMap();
    if (mapLoadFadeTimerRef.current !== null) {
      window.clearTimeout(mapLoadFadeTimerRef.current);
      mapLoadFadeTimerRef.current = null;
    }
    setMapLoadFadeOut(false);
    setPauseSettingsOpen(false);
    setLobbyModal('none');
    document.body.dataset.state = 'lobby';
    lobbyMusic.sync('lobby', settingsRef.current);
    setPhase('lobby');
  }, []);

  const handleExitGame = useCallback(() => {
    setLobbyModal('none');
    document.body.dataset.state = 'exited';
    lobbyMusic.sync('exited', settingsRef.current);
    setPhase('exited');
  }, []);

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#162436]">
      {/* Isolated WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* 1. Initial Loading Screen */}
      {phase === 'initial_loading' && (
        <InitialLoadingScreen
          progressPct={initProgress.visualPct}
          stageLabel={initProgress.stageLabel}
          showTips={settings.showTips}
          onUserGesture={handleUnlockMenuAudio}
        />
      )}

      {/* 2. Main Lobby Screen + Sub-modals */}
      {phase === 'lobby' && (
        <>
          <LobbyScreen
            onPlay={() => setLobbyModal('map_select')}
            onOpenMultiplayer={() => setLobbyModal('multiplayer')}
            onCustomizeCharacter={() => setLobbyModal('character_customize')}
            onOpenSettings={() => setLobbyModal('settings')}
            onOpenCredits={() => setLobbyModal('credits')}
            onExit={handleExitGame}
            onUserGesture={handleUnlockMenuAudio}
            disableEnterShortcut={lobbyModal !== 'none'}
            isFullscreen={isFullscreen}
            showFullscreenToggle={isTouchLayout || fullscreenSupported}
            onToggleFullscreen={() => {
              void toggleFullscreen();
            }}
          />

          {lobbyModal === 'character_customize' && (
            <CharacterCustomizeModal
              initialAppearance={playerAppearance}
              equippedKiteCustomization={
                inventory.kites.find(
                  (k) => k.instanceId === inventory.equippedKiteInstanceId,
                )?.customization ?? null
              }
              onSave={(next) => {
                const saved = savePlayerAppearance(next);
                setPlayerAppearance(saved);
                engineRef.current?.setPlayerAppearance(saved);
                void multiplayerClient.syncAppearance(saved);
                setLobbyModal('none');
              }}
              onClose={() => setLobbyModal('none')}
            />
          )}

          {lobbyModal === 'multiplayer' && (
            <MultiplayerModal
              mpState={mpState}
              playerAppearance={playerAppearance}
              initialJoinCode={inviteJoinCode}
              onEnterOnlineMap={(mapId) => {
                void handleEnterOnlineMap(mapId);
              }}
              onClose={() => setLobbyModal('none')}
            />
          )}

          {lobbyModal === 'settings' && (
            <SettingsModal
              settings={settings}
              isFullscreen={isFullscreen}
              showFullscreenToggle={isTouchLayout || fullscreenSupported}
              onToggleFullscreen={() => {
                void toggleFullscreen();
              }}
              onApply={(next) => {
                settingsRef.current = next;
                setSettings(next);
              }}
              onSaveImmediate={(next) => {
                settingsRef.current = next;
                setSettings(next);
              }}
              onAudioPreview={handleLobbyAudioPreview}
              onClose={() => {
                lobbyMusic.sync(phaseRef.current, settingsRef.current);
                setLobbyModal('none');
              }}
            />
          )}

          {lobbyModal === 'credits' && (
            <CreditsModal onClose={() => setLobbyModal('none')} />
          )}

          {lobbyModal === 'map_select' && (
            <MapSelectModal
              initialMapId={selectedMapId}
              onConfirm={(mapId) => {
                void handleConfirmMap(mapId);
              }}
              onBack={() => setLobbyModal('none')}
            />
          )}
        </>
      )}

      {/* 3. Map Loading Screen (fades out smoothly once real load enters playing) */}
      {(phase === 'map_loading' || mapLoadFadeOut) && (
        <MapLoadingScreen
          mapId={selectedMapId}
          progressPct={mapLoadProgress.pct}
          detailLabel={mapLoadProgress.detail}
          showTips={settings.showTips}
          fadingOut={phase !== 'map_loading' && mapLoadFadeOut}
          onUserGesture={handleUnlockMenuAudio}
        />
      )}

      {/* 4. Exited Session Screen */}
      {phase === 'exited' && (
        <div
          data-testid="exited-screen"
          className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070B11]/88"
        >
          <div className="w-full max-w-md rounded-xl bg-[#14171D] border-2 border-[#FACC15]/70 p-6 sm:p-8 text-center text-white shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
            <div className="flex justify-center mb-3">
              <ReiDaPipaLogo className="w-52 h-auto" />
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white">
              Sessão Encerrada
            </h2>
            <p className="mt-2 text-sm text-[#CBD5E1]">
              Obrigado por empinar no Rei da Pipa 3D. Suas configurações foram
              salvas automaticamente.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                data-testid="reopen-lobby-btn"
                onClick={() => {
                  engineRef.current?.unlockAudio();
                  document.body.dataset.state = 'lobby';
                  lobbyMusic.sync('lobby', settingsRef.current);
                  setPhase('lobby');
                }}
                className="px-6 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-[#0E1218] font-black text-sm border-2 border-[#0A0D12] cursor-pointer"
              >
                Voltar ao Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === 'playing' && (
        <>
          <HudOverlay
            hud={hud}
            settings={settings}
            isTouchLayout={isTouchLayout}
            isFullscreen={isFullscreen}
            onToggleFullscreen={
              isTouchLayout || fullscreenSupported
                ? () => {
                    void toggleFullscreen();
                  }
                : undefined
            }
            onToggleMute={handleToggleMute}
            onToggleHelp={() =>
              setSettings((prev) => ({ ...prev, showHelp: !prev.showHelp }))
            }
            onPause={handlePauseRequested}
            onOpenInventory={() => engineRef.current?.triggerTouchInventory()}
            onToggleCameraMode={() => engineRef.current?.toggleCameraMode()}
          />
          {isTouchLayout && (
            <MobileControls
              kiteMode={hud.kiteMode}
              canCollect={hud.canCollect}
              canLaunchKite={Boolean(hud.equippedKiteName) && !hud.isDrivingCar && !hud.isRidingBike}
              nearShopCounter={hud.nearShopCounter}
              nearF10KiteStall={Boolean(hud.nearF10KiteStall)}
              nearBikeShopCounter={hud.nearBikeShopCounter}
              nearBambooShopCounter={Boolean(hud.nearBambooShopCounter)}
              nearCarSpawner={hud.nearCarSpawner}
              nearPlayerCar={hud.nearPlayerCar}
              isDrivingCar={hud.isDrivingCar}
              hasOwnedBike={hud.ownedBikesCount > 0}
              isRidingBike={hud.isRidingBike}
              isPulling={hud.isPulling}
              isSpinning={hud.isSpinning}
              mobileSprintActive={Boolean(hud.mobileSprintActive)}
              coins={hud.coins}
              mobileHud={settings.mobileHud}
              equippedBambooName={hud.equippedBambooName}
              equippedMarimbaName={hud.equippedMarimbaName}
              marimbaPhase={hud.marimbaPhase}
              nearbyCutKiteName={hud.nearbyCutKiteName}
              nearbyGrabbableLineKiteName={hud.nearbyGrabbableLineKiteName}
              canTieRecoveredLine={Boolean(hud.isHoldingRecoveredLine && !hud.recoveredLineTied)}
              onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
              onSprintToggle={() => engineRef.current?.toggleTouchSprint()}
              onLook={(dx, dy) => engineRef.current?.applyTouchLook(dx, dy)}
              onPinchZoom={(delta) => engineRef.current?.nudgeTouchZoom(delta)}
              onJumpChange={(held) => engineRef.current?.triggerTouchJump(held)}
              onPullChange={(held) => engineRef.current?.setTouchPull(held)}
              onReelIn={() => engineRef.current?.triggerTouchReelIn()}
              onLetOut={() => engineRef.current?.triggerTouchLetOut()}
              onDesbique={() => engineRef.current?.triggerTouchDesbique()}
              onCollectOrLaunch={() => engineRef.current?.triggerTouchCollectOrLaunch()}
              onGrabTrailingLine={() => engineRef.current?.triggerTouchGrabLine()}
              onGrabPullChange={(held) => engineRef.current?.setTouchGrabPull(held)}
              onTieRecoveredLine={() => engineRef.current?.triggerTouchTieLine()}
              onBambooPoke={() => engineRef.current?.triggerTouchBambooPoke()}
              onMarimbaPressStart={() => engineRef.current?.triggerTouchMarimbaStart()}
              onMarimbaPressEnd={() => engineRef.current?.triggerTouchMarimbaEnd()}
              onOpenShop={() => engineRef.current?.triggerTouchShopInteract()}
              onToggleCar={() => engineRef.current?.togglePlayerCar()}
              onSwitchCarSeat={() => engineRef.current?.switchCarSeat()}
              onToggleBikeMount={() => engineRef.current?.toggleBikeMount()}
              onOpenInventory={() => engineRef.current?.triggerTouchInventory()}
              onOpenSettings={handlePauseRequested}
              onToggleSpin={() => engineRef.current?.triggerTouchSpinToggle()}
              onTenteioHoldChange={(side) => engineRef.current?.setTouchTenteioHold(side)}
            />
          )}
          {mpState.inGameOnline && mpState.currentRoom && (
            <MultiplayerChatHud
              mpState={mpState}
              isTouchLayout={isTouchLayout}
              onLeaveRoomToLobby={handleReturnLobby}
            />
          )}
        </>
      )}

      {phase === 'paused' && !pauseSettingsOpen && (
        <PauseModal
          settings={settings}
          isMultiplayer={mpState.inGameOnline}
          roomName={mpState.currentRoom?.name ?? null}
          cameraMode={hud.cameraMode}
          onToggleCameraMode={() => engineRef.current?.toggleCameraMode()}
          isFullscreen={isFullscreen}
          showFullscreenToggle={isTouchLayout || fullscreenSupported}
          onToggleFullscreen={() => {
            void toggleFullscreen();
          }}
          onResume={handleResume}
          onResetPosition={handleResetPosition}
          onOpenSettings={() => {
            setPauseSettingsOpen(true);
          }}
          onReturnLobby={handleReturnLobby}
          onChangeSensitivity={(sensitivity) =>
            setSettings((prev) => ({ ...prev, sensitivity }))
          }
          onToggleMute={handleToggleMute}
        />
      )}

      {phase === 'paused' && pauseSettingsOpen && (
        <SettingsModal
          settings={settings}
          isFullscreen={isFullscreen}
          showFullscreenToggle={isTouchLayout || fullscreenSupported}
          onToggleFullscreen={() => {
            void toggleFullscreen();
          }}
          onApply={(next) => setSettings(next)}
          onSaveImmediate={(next) => setSettings(next)}
          onClose={() => {
            setPauseSettingsOpen(false);
          }}
        />
      )}

      {phase === 'inventory' && (
        <InventoryModal
          inventory={inventory}
          activeMapId={engineRef.current?.getActiveMapId() ?? selectedMapId}
          onEquipKite={(instanceId) => engineRef.current?.equipKiteById(instanceId)}
          onUnequipKite={() => engineRef.current?.unequipCurrentKite()}
          onEquipGear={(gearId) => engineRef.current?.equipGearById(gearId)}
          onUnequipCarretilha={() => engineRef.current?.unequipCarretilha()}
          onUnequipManivela={() => engineRef.current?.unequipManivela()}
          onAddRabiolaMeter={(instanceId) =>
            engineRef.current?.addRabiolaMeterToItem(instanceId)
          }
          onAdjustRabiolaMeters={(instanceId, deltaMeters) =>
            engineRef.current?.adjustRabiolaMetersToItem(instanceId, deltaMeters)
          }
          onEquipRabiolaStyle={(styleId) =>
            engineRef.current?.equipRabiolaStyleById(styleId)
          }
          onApplySedaToKite={(instanceId, sedaId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                applied: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.applySedaToKite(instanceId, sedaId);
          }}
          onUnequipSedaFromKite={(instanceId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                applied: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.unequipSedaFromKite(instanceId);
          }}
          onEquipBamboo={(bambooId) => engineRef.current?.equipBambooById(bambooId)}
          onEquipMarimba={(instanceId) => engineRef.current?.equipMarimbaById(instanceId)}
          onUnequipMarimba={() => engineRef.current?.unequipMarimba()}
          onClose={handleResume}
        />
      )}

      {phase === 'shop' && (
        <ShopModal
          inventory={inventory}
          activeMapId={engineRef.current?.getActiveMapId() ?? selectedMapId}
          onBuyKite={(modelId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtItem: null,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyKite(modelId);
          }}
          onBuySeda={(sedaId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtSedaId: null,
                newQty: 0,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buySeda(sedaId);
          }}
          onApplySedaToKite={(instanceId, sedaId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                applied: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.applySedaToKite(instanceId, sedaId);
          }}
          onUnequipSedaFromKite={(instanceId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                applied: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.unequipSedaFromKite(instanceId);
          }}
          onBuyCarretilha={(carretilhaId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtGearId: null,
                alreadyOwned: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyCarretilha(carretilhaId);
          }}
          onBuyManivela={(manivelaId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtGearId: null,
                alreadyOwned: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyManivela(manivelaId);
          }}
          onBuyLinha={(lineId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtGearId: null,
                alreadyOwned: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyLinha(lineId);
          }}
          onRefillLinha={(lineId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtGearId: null,
                alreadyOwned: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.refillLinha(lineId);
          }}
          onBuyRabiola={(meters, styleId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtMeters: 0,
                styleId: null,
                newStockMeters: inventory.rabiolaStockMeters ?? 20,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyRabiola(meters, styleId);
          }}
          onBuyRodFinish={(finishId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtFinishId: null,
                alreadyOwned: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyRodFinish(finishId);
          }}
          onBuyBamboo={(bambooId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtBambooId: null,
                alreadyOwned: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyBamboo(bambooId);
          }}
          onBuyMarimba={(specId, colorId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtItem: null,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyMarimba(specId, colorId);
          }}
          onEquipBamboo={(bambooId) => engineRef.current?.equipBambooById(bambooId)}
          onEquipMarimba={(instanceId) => engineRef.current?.equipMarimbaById(instanceId)}
          onUnequipMarimba={() => engineRef.current?.unequipMarimba()}
          onEquipGear={(gearId) => engineRef.current?.equipGearById(gearId)}
          onUnequipCarretilha={() => engineRef.current?.unequipCarretilha()}
          onUnequipManivela={() => engineRef.current?.unequipManivela()}
          onEquipKite={(instanceId) => engineRef.current?.equipKiteById(instanceId)}
          onUnequipKite={() => engineRef.current?.unequipCurrentKite()}
          onSellKite={(instanceId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                sold: false,
                soldItem: null,
                earnedCoins: 0,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.sellKite(instanceId);
          }}
          onSaveAndApply={(nextCfg, instanceId) =>
            engineRef.current?.applyKiteCustomization(nextCfg, instanceId)
          }
          onClose={handleResume}
        />
      )}

      {phase === 'bike_shop' && (
        <BikeShopModal
          inventory={inventory}
          onBuyBike={(bikeId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtBikeId: null,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyBike(bikeId);
          }}
          onEquipBike={(bikeId) => engineRef.current?.equipBikeById(bikeId)}
          onClose={handleResume}
        />
      )}

      {phase === 'bamboo_shop' && (
        <BambooShopModal
          inventory={inventory}
          onBuyBamboo={(bambooId) => {
            if (!engineRef.current) {
              return {
                state: inventory,
                boughtBambooId: null,
                alreadyOwned: false,
                error: 'Jogo ainda inicializando.',
              };
            }
            return engineRef.current.buyBamboo(bambooId);
          }}
          onEquipBamboo={(bambooId) => engineRef.current?.equipBambooById(bambooId)}
          onClose={handleResume}
        />
      )}

      {phase === 'car_spawner' && (
        <CarSpawnModal
          initialColorHex={
            engineRef.current?.getCarColorHex() ??
            hud.carColorHex ??
            DEFAULT_PLAYER_CAR_COLOR
          }
          onConfirm={(colorHex) => {
            engineRef.current?.spawnPlayerCarWithColor(colorHex);
            handleResume();
          }}
          onClose={handleResume}
        />
      )}

      {phase === 'editor' && adminToken && editorDoc && (
        <MapEditorModal
          doc={editorDoc}
          activeMapId={selectedMapId}
          tool={editorTool}
          selected={editorSelection}
          undoCount={undoCount}
          statusMessage={editorStatusMsg}
          saving={editorSaving}
          onToolChange={(updater) => setEditorTool(updater)}
          onUpdateDocument={handleUpdateDocument}
          onSelectEntity={(sel) => setEditorSelection(sel)}
          onDuplicateSelected={handleDuplicateSelected}
          onDeleteSelected={handleDeleteSelected}
          onDisconnectPoleWires={handleDisconnectPoleWires}
          onUndo={handleUndo}
          onSaveMap={() => {
            void handleSaveMap();
          }}
          onResetMap={() => {
            void handleResetMap();
          }}
          onImportJson={handleImportJson}
          onTeleport={(target) => engineRef.current?.teleportEditorTo(target)}
          onLogoutAdmin={() => {
            void handleLogoutAdmin();
          }}
          onCloseEditor={() => {
            const resumePhase =
              preEditorPhaseRef.current === 'lobby' || preEditorPhaseRef.current === 'title'
                ? 'lobby'
                : 'playing';
            setPhase(resumePhase);
          }}
          onStartBotConfrontation={handleStartBotConfrontation}
          onClearBotConfrontation={handleClearBotConfrontation}
        />
      )}

      {adminAuthOpen && (
        <AdminAuthModal
          onAuthenticated={(token) => openEditorWithToken(token)}
          onCancel={() => {
            pendingSaveAfterAuthRef.current = false;
            setAdminAuthOpen(false);
            if (phaseRef.current === 'paused') {
              setPhase(
                preEditorPhaseRef.current === 'lobby' || preEditorPhaseRef.current === 'title'
                  ? 'lobby'
                  : 'playing',
              );
            }
          }}
        />
      )}
      {/* Mobile Mandatory Landscape Orientation Prompt */}
      {isTouchLayout && isPortrait && phase !== 'initial_loading' && (
        <div
          data-testid="mobile-landscape-guard"
          role="dialog"
          aria-modal="true"
          aria-label="Orientação horizontal obrigatória"
          className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#060B12]/96 backdrop-blur-md safe-area-pad"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#131922] border-2 border-[#FACC15] p-6 text-center text-white shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-4">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-[#FACC15]/15 border border-[#FACC15]/60 flex items-center justify-center">
              <Smartphone className="w-9 h-9 text-[#FACC15] -rotate-90" />
            </div>
            <div>
              <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#FACC15]">
                Modo Horizontal Obrigatório
              </div>
              <h2 className="mt-1 text-xl font-black tracking-tight">
                Gire o celular para jogar
              </h2>
              <p className="mt-1.5 text-xs text-[#CBD5E1] leading-relaxed">
                O Rei da Pipa 3D funciona com o aparelho deitado (paisagem) para você controlar a pipa, o carretel e as lojas sem cortes na tela.
              </p>
            </div>
            {fullscreenSupported && (
              <button
                type="button"
                data-testid="mobile-enter-landscape-fullscreen"
                onClick={() => {
                  handleUnlockMenuAudio();
                  void enterLandscapeFullscreen();
                }}
                className="w-full py-3 px-4 rounded-xl bg-[#FACC15] hover:bg-[#FDE047] active:scale-[0.99] text-[#0E1218] font-black text-sm border-2 border-[#0A0D12] inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Ativar Tela Cheia na Horizontal</span>
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
