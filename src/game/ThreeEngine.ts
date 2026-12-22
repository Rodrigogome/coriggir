import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  createInitialCarGearboxState,
  KiteInputAudioTracker,
  ProceduralAudio,
  stepCarGearbox,
  type CarGearboxState,
  type KiteSpatialAudioInput,
  type SurfaceType,
} from './audio';
import {
  createInitialBambooRigPhysicsState,
  resetBambooRigPhysicsState,
  stepBambooRigPhysics,
  type BambooRigPhysicsState,
} from './bambooPhysics';
import {
  buildInstancedNeighborhoodHouses,
  buildInstancedTrees,
  buildInstancedUtilityPoles,
  buildInstancedWalls,
  buildRoadSegmentsLayer,
  buildWoodenLadders,
  buildWorldProps,
  createSharedResources,
  type SharedBuilderResources,
} from './builders';
import {
  buildBrazilianKite,
  type BrazilianKiteInstance,
} from './kiteModel';
import {
  cloneCustomization,
  createDefaultCustomization,
  createDefaultCustomizationForModel,
  type KiteCustomizationConfig,
  type KiteModelId,
  type RodFinishId,
} from './kiteCustomization';
import { getBikeSpec, type BikeId } from './bikeCatalog';
import {
  createInitialBikeRideState,
  stepFirstPersonBike,
  type BikeRideState,
} from './bikePhysics';
import {
  BIKE_SHOP_BOUNDS,
  buildBikeShopBuilding,
  buildCompositeBicycleMesh,
  getBikeShopColliders,
  isNearBikeShopCounter,
} from './bikeShopWorld';
import {
  addCapturedKiteToInventory,
  adjustKiteRabiolaMeters,
  applyKiteRabiolaCut,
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
  creditCoins,
  detachLostKiteFromInventory,
  equipBamboo,
  equipBike,
  equipGearItem,
  equipKite,
  equipMarimba,
  equipRabiolaStyle,
  getBaseRabiolaMeters,
  getClampedRabiolaMetersForStock,
  getEffectiveRabiolaMeters,
  getEquippedBambooSpec,
  getEquippedBikeSpec,
  getEquippedKite,
  getEquippedMarimba,
  getEquippedMarimbaSpec,
  getInventoryTotalCount,
  getLineRemainingStockMeters,
  KITE_CATALOG,
  kiteHasRabiola,
  loadSavedInventory,
  refillLinhaFromShop,
  saveInventoryToStorage,
  sellKiteFromInventory,
  toggleEquipBamboo,
  unequipCarretilha,
  unequipKite,
  unequipManivela,
  unequipMarimba,
  unequipSedaFromKite,
  updateOwnedKiteCustomization,
  type AddRabiolaResult,
  type ApplySedaResult,
  type BuyBambooResult,
  type BuyBikeResult,
  type BuyGearResult,
  type BuyKiteResult,
  type BuyMarimbaResult,
  type BuyRabiolaPackResult,
  type BuyRodFinishResult,
  type BuySedaResult,
  type InventoryState,
  type OwnedMarimbaItem,
  type SellKiteResult,
} from './kiteInventory';
import {
  getMarimbaColorById,
  getMarimbaSpecById,
  isValidMarimbaColorId,
  isValidMarimbaId,
  type MarimbaColorId,
  type MarimbaId,
} from './marimbaCatalog';
import {
  buildMarimbaProjectileVisual,
  type MarimbaProjectileVisual,
} from './marimbaModels';
import {
  createMarimbaPhysicsState,
  MARIMBA_ROPE_NODE_COUNT,
  releaseMarimbaThrow,
  resetMarimbaPhysicsState,
  startMarimbaCharge,
  startMarimbaReel,
  stepMarimbaPhysics,
  type MarimbaCharacterObstacle,
  type MarimbaPhysicsState,
} from './marimbaPhysics';
import { getRabiolaStyleSpecById } from './rabiolaCatalog';
import { computeReelWoundFillRatio, type SpoolWoundLayerVisual } from './botCarretilha';
import { getLineTypeSpec } from './kiteLineTypes';
import {
  attemptTieCapturedLine,
  computeAirborneLineLayout,
  consumeChainFromCut,
  createCapturedSegmentFromCutKite,
  createCarretilhaLineChain,
  extractSavedRecoveredSegments,
  formatLineColorBadgeHex,
  getLineVisualProfile,
  hasRecoveredCutId,
  hydrateCarretilhaLineChain,
  KNOT_TIE_ANIM_DURATION_SEC,
  measureGrabbedTrailingStretch,
  resolveChainSegmentAtAirborneParam,
  resolveTActionDecision,
  type CapturedVoadaSession,
  type CarretilhaLineChain,
} from './recoveredLine';
import {
  BAMBOO_CATALOG,
  createCutRewardLedger,
  getCarretilhaShopSpecById,
  isValidBambooId,
  processValidCutReward,
  type BambooId,
} from './shopCatalog';
import {
  getEquippedReelPerformanceStats,
  getManivelaShopSpecById,
} from './manivelaCatalog';
import {
  KiteBotWorldManager,
  normalizeBotCombatIntensity,
} from './kiteBots';
import { KiteHunterWorldManager } from './kiteHunters';
import {
  buildManualCollectorBotPreview,
  CanavialCollectorBotManager,
  type ManualCollectorBotPreviewActor,
} from './canavialCollectorBots';
import {
  isCutKiteSnagged,
  releaseCutKiteObstacleSnag,
  type CruzoStepResult,
  type CutKiteEntityState,
  type RabiolaSnagResult,
} from './kiteCruzo';
import {
  WorldObstacleSnagIndex,
  type ObstacleExtraBoxInput,
} from './obstacleSnag';
import {
  buildKiteShopBuilding,
  getShopColliders,
  isNearKiteStall,
  isNearShopCounter,
  KITE_SHOP_BOUNDS,
} from './kiteShopWorld';
import {
  BAMBOO_SHOP_BOUNDS,
  buildBambooShopBuilding,
  getBambooShopColliders,
  isNearBambooShopCounter,
} from './bambooShopWorld';
import {
  BairroTrafficManager,
  buildCarSpawnerMarker,
  CAR_SEAT_COUNT,
  CAR_SEATS,
  carLocalToWorld,
  clampThirdPersonCameraOutsideCar,
  computeGtaCarWindowHeadOffset,
  createInitialPlayerCarState,
  DEFAULT_PLAYER_CAR_COLOR,
  findSafeCarSpawnPose,
  getCarSeatSpec,
  PLAYER_CAR_CONSTANTS,
  PlayerCarVisual,
  stepPlayerCarPhysics,
  type PlayerCarState,
} from './trafficCars';
import {
  FESTIVAL_TENT_LAYOUTS,
  FestivalWorldManager,
} from './festivalWorld';
import {
  attemptBambooFreeKite,
  findNearestCollectibleForestKite,
  findNearestForestKiteLine,
  ForestKiteManager,
  type ForestKiteState,
} from './forestKites';
import {
  BAIRRO_Z_END,
  BAMBOO_SHOP_ANCHOR,
  bairroMainAvenueCenterX,
  CAMPINHO_BAIRRO_BOUNDS,
  FESTIVAL_PARKING_BOUNDS,
  FESTIVAL_Z_END,
  FESTIVAL_Z_START,
  getPlantationPlotAt,
  MATA_Z_START,
  PLAYER_CAR_SPAWN,
  ROAD_Z_END,
  scenicRoadCenterX,
  scenicRoadHeightY,
} from './worldExpansionLayout';
import {
  ARENA_PIPAO_BOUNDS,
  estradaCanavialCenterZ,
  getCaneVegetationAt,
  getPipaoRoadSurfaceAt,
  isInsidePipaoArena,
  isPipaoRabioludoDomain,
} from './pipaoRabioludoLayout';
import { PipaoRabioludoWorldManager } from './pipaoRabioludoWorld';
import {
  filterWorldMapForMap,
  getMapCarSpawnerAnchor,
  getMapEditorCameraBounds,
  getMapPlayableBounds,
  isKiteModelAllowedInMap,
  isPlayerCarEnabledOnMap,
  isTerrainChunkInMap,
  mergeMapEditsIntoFullDocument,
} from './mapPartition';
import { LOBBY_SHOWCASE_ORIGIN, LobbyShowcaseDiorama } from './lobbyShowcase';
import {
  applyKiteSideTenteio,
  applyObstacleSnagToFlyingKite,
  canCollectKite,
  collectKite,
  createInitialKiteState,
  evaluateWindFieldAt,
  initKitePhysicsFromRecoveredVoada,
  KITE_PHYSICS_CONSTANTS,
  launchKite,
  loseKite,
  stepKitePhysics,
  type KitePhysicsState,
} from './kitePhysics';
import {
  checkKitePowerWireContact,
  computeLocalBridleKnot,
  createDelicateThreadMaterial,
  getPlayerReelExitPosition,
  KitePhysicalLine,
  setGlobalLineSimQuality,
  type LineCruzoPin,
  type PowerWireSpan,
  type ReelAnchorInfo,
} from './kiteLine';
import { multiplayerClient } from './multiplayerClient';
import { RemotePlayerWorldManager } from './remotePlayerManager';
import type {
  EconomyActionPayload,
  RemoteHumanAnimMode,
  ServerKiteCutEvent,
} from './multiplayerTypes';
import type { Vec3 } from './kiteCruzo';
import {
  FirstPersonRig,
} from './firstPersonRig';
import {
  loadSavedPlayerAppearance,
  sanitizePlayerAppearance,
  type PlayerAppearanceConfig,
} from './characterAppearance';
import {
  applyHumanCharacterAnimation,
  buildHumanCharacterRig,
  type HumanCharacterRig,
} from './humanCharacterRig';
import {
  computeKiteChaseCameraPlacement,
  computeThirdPersonCameraPlacement,
  type CameraViewMode,
} from './thirdPersonCamera';
import {
  BASE_CAMERA_FOV_DEG,
  computeZoomSensitivityMultiplier,
  createInitialCameraZoomState,
  nudgeCameraZoom,
  stepCameraZoom,
  ZOOM_TAP_STEP,
  zoomMultiplierToFovDeg,
  zoomMultiplierToNormalizedLevel,
  type CameraZoomState,
} from './cameraZoom';
import { KiteRabiola, setGlobalBotTailQuality, type RabiolaSnagPin, type RabiolaWindState } from './kiteRabiola';
import { setSharedTailCameraZoom } from './TailRenderer';
import { formatHintForTouch } from './mobileHudLayout';
import { buildWireKiteDecorationsLayer } from './wireDecorations';
import {
  applyMorrosTerrainRoadShader,
  applyTerrainTriplanarRockDetail,
  computeFavelaGroundRgb,
  createOutdoorEnvironmentTexture,
  sharedFoliageWindUniforms,
  sharedTerrainShaderUniforms,
} from './materialShaders';
import { DecorativeSnaggedKitesManager } from './morrosDecorativeKites';
import {
  isMorrosEstradaDomain,
  MORROS_BRANCH_END_Z,
  MORROS_BRANCH_START_Z,
  MORROS_MAIN_ROAD_CORE_END_X,
  MORROS_NORTH_BRANCH_END_Z,
  MORROS_NORTH_BRANCH_START_Z,
  morrosRoadCenterZ,
} from './morrosEstradaLayout';
import { MorrosVegetationManager } from './morrosVegetation';
import { createSculptedRockGeo } from './organicMeshes';
import {
  applyLookDelta,
  createInitialPlayerState,
  getCompassInfo,
  PLAYER_EYE_HEIGHT,
  resolveHorizontalCollisions,
  stepPlayer,
} from './physics';
import { createSunnyBlueSkyDome, NIGHT_SKY_CONSTANTS, SUN_SKY_CONSTANTS } from './skyAndEnvironment';
import { createProceduralTextures } from './textures';
import {
  computeTargetPixelRatio,
  createAdaptiveQualityState,
  createDefaultGameSettings,
  detectDeviceProfile,
  evaluateAdaptiveQualityStep,
  getGraphicsQualityProfile,
  getMapDefinition,
  getMapSpawnPoint,
  loadSavedOrRecommendedGameSettings,
  type AdaptiveQualityState,
  type DetectedDeviceProfile,
  type GraphicsQualityProfile,
} from './gameSettings';
import type {
  GamePhase,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  PlayableMapId,
  PlayerState,
  WorldMapDocument,
} from './types';
import {
  createBotFromPreset,
  createCollectorBotFromPreset,
  createHouseFromPreset,
  createPoleFromPreset,
  createPropFromPreset,
  createRoadFromPreset,
  createTreeFromPreset,
  createWallFromPreset,
  createXepeiroFromPreset,
  getPropBoundingDimensions,
  type EditorEntityKind,
  type EditorSelection,
} from './mapEditor';
import {
  buildManualBotActor,
  buildManualXepeiroActor,
  type ManualBotActor,
  type ManualXepeiroActor,
} from './manualNpcVisuals';
import {
  cloneWorldMapDocument,
  ensureMorrosMapSeeded,
  isPointInsideRoadSegment,
  loadWorldMapLocalCache,
  saveWorldMapLocalCache,
  upgradeLegacyPipaoMapEntries,
  validateWorldMapDocument,
} from './worldMapData';
import {
  buildColliderSpatialGrid,
  buildCollidersFromWorldMap,
  buildDefaultWorldMap,
  buildNeighborhoodData,
  CAMPINHO_BOUNDS,
  type ColliderQueryFn,
  createColliderQuery,
  FAVELA_PLAZA_BOUNDS,
  favelaEastDirtTrailX,
  favelaRoadCenterX,
  favelaWestDirtTrailX,
  getActiveWorldMap,
  getZoneName,
  setActiveWorldMap,
  surfaceHeightAt,
  terrainHeightAt,
  WALKABLE_LAJES,
  westDirtTrailCenterX,
  WOODEN_LADDERS,
  WORLD_BOUNDS,
} from './worldLayout';

// Scratch objects pre-allocated outside the render loop (zero GC in tick)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _vecD = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function detectWebglCapabilities(): { isSoftwareGl: boolean; gpuRenderer: string } {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return { isSoftwareGl: true, gpuRenderer: '' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { isSoftwareGl, gpuRenderer: gpu };
  } catch {
    return { isSoftwareGl: false, gpuRenderer: '' };
  }
}

export interface EditorCursorConfig {
  active: boolean;
  kind: EditorEntityKind | 'select';
  presetKey: string;
  rotationY: number;
  brushRadius: number;
  brushHeight: number;
  selected: EditorSelection | null;
  wireFromPoleId: string | null;
}

export interface ThreeEngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onPauseRequested: () => void;
  onToggleMute: () => void;
  onOpenShop: () => void;
  onOpenBikeShop: () => void;
  onOpenBambooShop: () => void;
  onOpenCarSpawner?: () => void;
  onOpenInventory: () => void;
  onInventoryChanged?: (inv: InventoryState) => void;
  onAutoQualityAdjusted?: (quality: GraphicsQuality) => void;
  onToggleEditorRequested?: () => void;
  onEditorWorldClick?: (hit: { x: number; y: number; z: number; shiftKey: boolean }) => void;
  onEditorRotateDelta?: (deltaRad: number) => void;
  onInitProgress?: (pct: number, stageLabel: string) => void;
}

export class ThreeEngine {
  private container: HTMLElement;
  private callbacks: ThreeEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private composerActive = false;
  private gtaoPass: GTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private lastAppliedAnisotropy = 0;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private audio: ProceduralAudio;

  private phase: GamePhase = 'initial_loading';
  private activeMapId: PlayableMapId = 'bairro_livre';
  private activeMapLoaded: PlayableMapId | null = null;
  private mapLoadSeq = 0;
  private mapLoadInProgress = false;
  private hasExplicitUrlPose = false;
  private initialServerMapPromise: Promise<void> | null = null;
  private settings: GameSettings = createDefaultGameSettings();
  private player: PlayerState;
  private bikeRideState: BikeRideState = createInitialBikeRideState();
  private fullWorldDoc: WorldMapDocument = buildDefaultWorldMap();
  private worldData = buildNeighborhoodData(
    filterWorldMapForMap(this.fullWorldDoc, 'bairro_livre'),
    'bairro_livre',
  );
  private colliderGrid = buildColliderSpatialGrid(
    this.worldData.boxColliders,
    this.worldData.cylinderColliders,
    14,
  );
  private colliderQuery: ColliderQueryFn = createColliderQuery(this.colliderGrid);
  private maxAnisotropy = 4;
  private castShadows = false;
  private deviceProfile: DetectedDeviceProfile;
  private activeProfile: GraphicsQualityProfile;
  private adaptiveQualityState: AdaptiveQualityState;
  private isApplyingAutoQuality = false;
  private inventoryState: InventoryState = loadSavedInventory();
  private kiteCustomization: KiteCustomizationConfig = createDefaultCustomization();
  private textures: ReturnType<typeof createProceduralTextures> | null = null;
  private sharedRes: SharedBuilderResources | null = null;
  private terrainMat: THREE.Material | null = null;
  private morrosTerrainMat: THREE.Material | null = null;
  private terrainChunks: Array<{
    mesh: THREE.Mesh;
    geo: THREE.PlaneGeometry;
    cx: number;
    cz: number;
    row: number;
    col: number;
    segs: number;
  }> = [];
  private terrainChunkMeshes: THREE.Mesh[] = [];
  private readonly _chunkFrustum = new THREE.Frustum();
  private readonly _chunkFrustumMatrix = new THREE.Matrix4();
  private mapExclusiveGroup: THREE.Group | null = null;
  private mapExclusiveDisposables: Array<{ dispose: () => void }> = [];
  private editableWorldGroup: THREE.Group | null = null;
  private editableBandGroups: Array<{
    group: THREE.Group;
    xMin: number;
    xMax: number;
    zMin: number;
    zMax: number;
    boundsBox: THREE.Box3;
    hasBounds: boolean;
  }> = [];
  private editableFoliageMeshes: THREE.Mesh[] = [];
  private editableMicroDetailMeshes: THREE.Mesh[] = [];
  private baseFogDensity: number = SUN_SKY_CONSTANTS.fogDensity;
  private bikeShopGroup: THREE.Group | null = null;
  private bambooShopGroup: THREE.Group | null = null;
  private lobbyShowcase: LobbyShowcaseDiorama | null = null;
  private editableDisposables: Array<{ dispose: () => void }> = [];
  private editableStaticSig = '';
  private editorNpcsGroup: THREE.Group | null = null;
  private editorNpcDisposables: Array<{ dispose: () => void }> = [];
  private editorNpcSig = '';
  private lineBranchSnagHintCooldown = 0;
  private raycaster = new THREE.Raycaster();
  private adminAuthorized = false;

  // F10 Editor camera & 3D preview gizmos
  private editorCam = { x: 2, y: 24, z: 42, yaw: 0.08, pitch: -0.45 };
  private editorRotating = false;
  private editorLastX = 0;
  private editorLastY = 0;
  private editorMouseDownPos = { x: 0, y: 0 };
  private editorCursor: EditorCursorConfig = {
    active: false,
    kind: 'select',
    presetKey: '',
    rotationY: 0,
    brushRadius: 36,
    brushHeight: 16,
    selected: null,
    wireFromPoleId: null,
  };
  private editorLastHit: { x: number; y: number; z: number } | null = null;
  private editorPreviewGroup: THREE.Group | null = null;
  private editorPreviewDisposables: Array<{ dispose: () => void }> = [];
  private editorSelectMesh: THREE.Mesh | null = null;
  private editorBrushRing: THREE.Mesh | null = null;
  private editorWireRing: THREE.Mesh | null = null;

  private palmCrowns: Array<{ obj: THREE.Object3D; phaseOffset: number }> = [];
  private vendorHeadRefs: THREE.Object3D[] = [];
  private manualBotActors: ManualBotActor[] = [];
  private manualXepeiroActors: ManualXepeiroActor[] = [];
  private manualCollectorActors: ManualCollectorBotPreviewActor[] = [];
  private trafficManager: BairroTrafficManager | null = null;
  private playerCarState: PlayerCarState = createInitialPlayerCarState(surfaceHeightAt);
  private playerCarVisual: PlayerCarVisual | null = null;
  private carSpawnerMarker: { group: THREE.Group; dispose: () => void } | null = null;
  private isDrivingCar = false;
  private activeCarSeatIndex = 0;
  private carCamLookYaw = 0;
  private carCamLookPitch = -0.04;
  private carOrbitYaw = 0;
  private carOrbitPitch = -0.20;
  private carHeadLeanX = 0;
  private carHeadLeanY = 0;
  private carHeadLeanZ = 0;
  private carGearboxState: CarGearboxState = createInitialCarGearboxState();
  private playerCarColorHex = DEFAULT_PLAYER_CAR_COLOR;
  private festivalWorld: FestivalWorldManager | null = null;
  private forestKiteManager: ForestKiteManager | null = null;
  private decorativeKitesManager: DecorativeSnaggedKitesManager | null = null;
  private morrosVegetation: MorrosVegetationManager | null = null;
  private pipaoWorld: PipaoRabioludoWorldManager | null = null;
  private bambooSwingTimer = 0;
  private bambooRigPhysics: BambooRigPhysicsState = createInitialBambooRigPhysicsState();
  private bambooPokeQueued = false;
  private bambooTouchingKiteName: string | null = null;
  private bambooUntanglePct = 0;
  private bambooLineTautInBranches = false;
  private bambooBlockedKind: string | null = null;
  private bambooInFoliage = false;
  private forestKiteHintText: string | null = null;

  private marimbaPhysics: MarimbaPhysicsState = createMarimbaPhysicsState();
  private marimbaLineGeo: THREE.BufferGeometry | null = null;
  private marimbaLineMat: THREE.LineBasicMaterial | null = null;
  private marimbaLinePositions: Float32Array | null = null;
  private marimbaLineColors: Float32Array | null = null;
  private marimbaLineMesh: THREE.Line | null = null;
  private marimbaTipVisual: MarimbaProjectileVisual | null = null;
  private marimbaTipSig = '';
  private marimbaHeldFromKey = false;
  private marimbaHeldFromMouse = false;
  private marimbaHeldFromTouch = false;
  private marimbaReelPulseQueued = false;
  private preferredFootTool: 'bamboo' | 'marimba' | null = null;
  private marimbaCharObstaclesScratch: MarimbaCharacterObstacle[] = [];

  private botManager: KiteBotWorldManager | null = null;
  private hunterManager: KiteHunterWorldManager | null = null;
  private collectorManager: CanavialCollectorBotManager | null = null;
  private remotePlayerManager: RemotePlayerWorldManager | null = null;
  private isMultiplayerSession = false;
  private localMultiplayerId: string | null = null;
  private mpSendAccumulator = 0;
  private mpLastCruzoTargetName: string | null = null;
  private mpLastCruzoPct = 0;
  private mpCruzoSoundTimer = 0;
  private mpAparoCooldown = 0;
  private mpUnsubscribes: Array<() => void> = [];
  private obstacleIndex: WorldObstacleSnagIndex | null = null;
  private _kiteAudioSourcesScratch: KiteSpatialAudioInput[] = [];
  private npcPlacementSig = '';
  private latestPlayerLinePin: LineCruzoPin | null = null;
  private latestPlayerLinePins: LineCruzoPin[] = [];
  private latestPlayerRabiolaPin: RabiolaSnagPin | null = null;
  private latestCruzoResult: CruzoStepResult | null = null;
  private latestRabiolaSnagResult: RabiolaSnagResult | null = null;
  private latestMultiCruzoCount = 0;
  private latestMultiAparoCount = 0;
  private latestAparoSlicePct = 0;
  private nearbyCutKiteName: string | null = null;
  private nearbyGrabbableLineKiteName: string | null = null;
  private dustPoints: THREE.Points | null = null;
  private dustPositions: Float32Array | null = null;
  private kite: BrazilianKiteInstance | null = null;
  private kitePhysics: KitePhysicsState;
  private rabiola: KiteRabiola | null = null;
  private readonly _playerRabCenterScratch = { x: 0, y: 0, z: 0 };
  private readonly _playerRabTopScratch = { x: 0, y: 0, z: 0 };
  private readonly _playerRabFaceScratch = { x: 0, y: 0, z: 1 };
  private readonly _playerRabCamScratch = { x: 0, y: 0, z: 0 };
  private readonly _playerRabPinNormalScratch = { x: 0, y: 1, z: 0 };
  private readonly _playerRabPinTangentScratch = { x: 1, y: 0, z: 0 };
  private readonly _playerRabObsPinScratch: RabiolaSnagPin = {
    paramU: 0.45,
    contactPoint: { x: 0, y: 0, z: 0 },
    hookNormal: { x: 0, y: 1, z: 0 },
    lineTangent: { x: 1, y: 0, z: 0 },
    hookOffset: 0.03,
    strength: 0.94,
    tangleTightness: 0.85,
  };
  private readonly _playerRabWindScratch: RabiolaWindState = {
    windX: 0,
    windY: 0,
    windZ: 0,
    kiteVx: 0,
    kiteVy: 0,
    kiteVz: 0,
    desbiquePulse: 0,
    isPulling: false,
    desbiqueActive: false,
    kiteBicoAngVel: 0,
    tension: 0,
    kiteCenterWorld: { x: 0, y: 0, z: 0 },
    kiteTopWorld: { x: 0, y: 0, z: 0 },
    kiteFaceNormal: { x: 0, y: 0, z: 1 },
    kiteClearanceRadius: 0.58,
    cameraPos: { x: 0, y: 0, z: 0 },
    solidObstacleResolver: null,
    obstacleResolver: null,
  };
  private physicalLine: KitePhysicalLine | null = null;
  private firstPersonRig: FirstPersonRig | null = null;
  private cameraMode: CameraViewMode = 'first_person';
  private playerAppearance: PlayerAppearanceConfig = loadSavedPlayerAppearance();
  private playerCharacterRig: HumanCharacterRig | null = null;
  private playerBikeVisual: {
    group: THREE.Group;
    frontWheel: THREE.Group;
    rearWheel: THREE.Group;
    forkGroup: THREE.Group;
    crankGroup: THREE.Group;
    frameColor: string;
    accentColor: string;
  } | null = null;
  private thirdPersonDistSmooth = 2.75;
  private thirdPersonOrbitYaw = 0;
  private thirdPersonOrbitPitch = -0.18;
  private kiteCamYawOffset = 0;
  private kiteCamPitchOffset = 0.04;
  private kiteCamLastViewYaw = 0;
  private _kiteCamPosSmooth = new THREE.Vector3();
  private _kiteCamLookSmooth = new THREE.Vector3();
  private hasKiteCamSmooth = false;
  private thirdPersonBikeWheelRot = 0;
  private powerWireSpans: PowerWireSpan[] = [];
  private customReelExitOverride: { x: number; y: number; z: number } | null = null;
  private cabrestoGeo: THREE.BufferGeometry | null = null;
  private cabrestoPositions: Float32Array | null = null;
  private cabrestoMesh: THREE.Line | null = null;
  private playerCutDetached = false;
  private playerCutBaseFill = 0.45;
  private lineChain: CarretilhaLineChain = createCarretilhaLineChain('linha-krypton-x');
  private capturedVoada: CapturedVoadaSession | null = null;
  private carretilhaLineChain: CarretilhaLineChain = createCarretilhaLineChain('linha-krypton-x');
  private recoveredVoada: CapturedVoadaSession | null = null;
  private kiteVisualScale = 2.2;
  private kiteLaunchAnim: {
    timer: number;
    duration: number;
    released: boolean;
    modelId: KiteModelId;
    kiteName: string;
    customization: KiteCustomizationConfig;
  } | null = null;
  private kiteCollectAnim: {
    timer: number;
    duration: number;
    committed: boolean;
    modelId: KiteModelId;
    customization: KiteCustomizationConfig;
  } | null = null;
  private autoCollectingKite = false;
  private groundPickupAnim: {
    cutId: string;
    kiteName: string;
    modelId: KiteModelId;
    rabiolaMeters: number;
    customization: KiteCustomizationConfig;
    targetX: number;
    targetY: number;
    targetZ: number;
    approachX: number;
    approachZ: number;
    targetYaw: number;
    startX: number;
    startZ: number;
    startYaw: number;
    startPitch: number;
    timer: number;
    duration: number;
    grabbed: boolean;
    committed: boolean;
  } | null = null;
  private collectedCutIdsGuard = new Set<string>();
  private collectedDetachedRabiolaIds = new Set<string>();
  private cameraCrouchOffsetY = 0;

  // Input state (separate held vs edge-triggered)
  private heldKeys = new Set<string>();
  private jumpQueued = false;
  private pointerLocked = false;
  private skipNextLockedMove = false;
  private isMiddleDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Kite desktop controls (LMB pressed = Puxão, LMB released = Desbique, RMB click = Girar/Parar, Q/X = Zoom 1x..3x, Wheel = line)
  private lmbDown = false;
  private rmbDown = false;
  private spinToggled = false;
  private kiteInputAudio = new KiteInputAudioTracker();
  private cameraZoom: CameraZoomState = createInitialCameraZoomState();
  private reelInAccum = 0;
  private reelInHoldTimer = 0;
  private letOutAccum = 0;
  private kiteHintText: string | null = null;
  private kiteHintTimer = 0;
  private cutRewardLedger = createCutRewardLedger();
  private cutRewardBannerText: string | null = null;
  private cutRewardBannerCoins: number | null = null;
  private cutRewardBannerTimer = 0;

  // Mobile / virtual touch input
  private touchMoveX = 0; // -1..1
  private touchMoveY = 0; // -1..1 (positive = forward)
  private touchWalkHeld = false;
  private touchSprintActive = false;
  private touchJumpQueued = false;
  private touchJumpHeld = false;
  private touchPullHeld = false;
  private touchPullLineHeld = false;
  private touchDesbiqueStage: 'idle' | 'arm' | 'release' = 'idle';
  private touchZoomInHeld = false;
  private touchZoomOutHeld = false;
  private touchTenteioSide: -1 | 0 | 1 = 0;
  private touchInputMode = false;

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTickMs = 0;
  private tourTime = 0;
  private hudTimer = 0;
  private lastHudKey = '';
  private fpsSampleFrames = 0;
  private fpsSampleElapsed = 0;
  private currentFps = 60;
  private skyDomeMesh: THREE.Mesh | null = null;
  private skyDomeMat: THREE.ShaderMaterial | null = null;
  private skyDomeDispose: (() => void) | null = null;
  private outdoorEnvTex: THREE.Texture | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private skyFillLight: THREE.DirectionalLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private sunDir = new THREE.Vector3();
  private shadowOrthoRadius = 95;
  private lastShadowFocusX = NaN;
  private lastShadowFocusY = NaN;
  private lastShadowFocusZ = NaN;
  private disposeSceneAssets: (() => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private resizeRafId = 0;

  constructor(container: HTMLElement, callbacks: ThreeEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    const webglCaps = detectWebglCapabilities();
    this.isSoftwareGl = webglCaps.isSoftwareGl;
    this.deviceProfile = detectDeviceProfile({
      isSoftwareGl: webglCaps.isSoftwareGl,
      gpuRenderer: webglCaps.gpuRenderer,
    });
    this.settings = loadSavedOrRecommendedGameSettings(undefined, {
      isSoftwareGl: webglCaps.isSoftwareGl,
      gpuRenderer: webglCaps.gpuRenderer,
    });
    this.activeProfile = getGraphicsQualityProfile(
      this.settings.quality,
      this.deviceProfile.isMobile,
    );
    this.adaptiveQualityState = createAdaptiveQualityState(this.settings.quality, 4.0);
    if (this.activeProfile.shadowOrthoRadius > 0) {
      this.shadowOrthoRadius = this.activeProfile.shadowOrthoRadius;
    }
    this.audio = new ProceduralAudio();
    this.audio.applySettings(this.settings);
    this.player = createInitialPlayerState();
    this.callbacks.onInitProgress?.(12, 'Inicializando motor 3D e áudio...');
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const mapParam = searchParams.get('map');
      const atParam = searchParams.get('at');
      if (
        !atParam &&
        (mapParam === 'festival' ||
          mapParam === 'pipao_rabioludo' ||
          mapParam === 'bairro_livre' ||
          mapParam === 'morros_estrada')
      ) {
        this.activeMapId = mapParam;
        this.applyScopedMapToWorldData(mapParam);
        const spawn = getMapSpawnPoint(mapParam);
        this.player.x = spawn.x;
        this.player.z = spawn.z;
        this.player.yaw = spawn.yaw;
        this.player.pitch = spawn.pitch;
        this.player.y = surfaceHeightAt(spawn.x, spawn.z);
      }
      if (atParam) {
        this.hasExplicitUrlPose = true;
      }
      if (atParam === 'shopdoor') {
        this.player.x = -13.5;
        this.player.z = 68.0;
        this.player.yaw = Math.PI / 2;
        this.player.y = surfaceHeightAt(-13.5, 68.0);
      } else if (atParam === 'shopcounter') {
        this.player.x = -20.9;
        this.player.z = 68.0;
        this.player.yaw = Math.PI / 2;
        this.player.y = surfaceHeightAt(-20.9, 68.0);
      } else if (atParam === 'bikeshop') {
        this.player.x = 23.0;
        this.player.z = 59.5;
        this.player.yaw = Math.PI;
        this.player.y = surfaceHeightAt(23.0, 59.5);
      } else if (atParam === 'favela') {
        const fx = favelaRoadCenterX(-56.0);
        this.player.x = fx;
        this.player.z = -56.0;
        this.player.yaw = 0.04;
        this.player.pitch = 0.08;
        this.player.y = surfaceHeightAt(fx, -56.0);
      } else if (atParam === 'favelashop') {
        this.player.x = -1.5;
        this.player.z = -74.0;
        this.player.yaw = Math.PI / 2;
        this.player.y = surfaceHeightAt(-1.5, -74.0);
      } else if (atParam === 'laje') {
        this.player.x = -12.5;
        this.player.z = 51.0;
        this.player.yaw = 0;
        this.player.pitch = 0.14;
        this.player.y = surfaceHeightAt(-12.5, 51.0);
      } else if (atParam === 'mirante') {
        this.player.x = 2.0;
        this.player.z = -72.0;
        this.player.yaw = 0.02;
        this.player.pitch = 0.1;
        this.player.y = surfaceHeightAt(2.0, -72.0);
      } else if (atParam === 'alto') {
        this.player.x = 20.0;
        this.player.z = -158.0;
        this.player.yaw = 0.02;
        this.player.pitch = 0.1;
        this.player.y = surfaceHeightAt(20.0, -158.0);
      } else if (atParam === 'bairro') {
        const bx = bairroMainAvenueCenterX(240) - 5.5;
        this.player.x = bx;
        this.player.z = 240;
        this.player.yaw = Math.PI;
        this.player.pitch = 0.02;
        this.player.y = surfaceHeightAt(bx, 240);
      } else if (atParam === 'campo') {
        const cx = CAMPINHO_BAIRRO_BOUNDS.maxX + 5.5;
        const cz = (CAMPINHO_BAIRRO_BOUNDS.minZ + CAMPINHO_BAIRRO_BOUNDS.maxZ) * 0.5;
        this.player.x = cx;
        this.player.z = cz;
        this.player.yaw = Math.PI / 2; // Facing West (-X) straight through Campinho East gate!
        this.player.pitch = 0.02;
        this.player.y = surfaceHeightAt(cx, cz);
      } else if (atParam === 'carro') {
        this.player.x = 6.2;
        this.player.z = 95.5;
        this.player.yaw = -Math.PI / 2; // Facing East (+X) straight at the yellow car
        this.player.pitch = 0.04;
        this.player.y = surfaceHeightAt(6.2, 95.5);
      } else if (atParam === 'estrada') {
        const rx = scenicRoadCenterX(1290);
        this.player.x = rx;
        this.player.z = 1290;
        this.player.yaw = Math.PI;
        this.player.pitch = 0.04;
        this.player.y = surfaceHeightAt(rx, 1290);
      } else if (atParam === 'festival') {
        this.activeMapId = 'festival';
        this.applyScopedMapToWorldData('festival');
        this.player.x = 0;
        this.player.z = 2718;
        this.player.yaw = Math.PI;
        this.player.pitch = 0.08;
        this.player.y = surfaceHeightAt(0, 2718);
      } else if (atParam === 'bambushop') {
        this.activeMapId = 'festival';
        this.applyScopedMapToWorldData('festival');
        this.player.x = BAMBOO_SHOP_ANCHOR.x;
        this.player.z = BAMBOO_SHOP_ANCHOR.z - 5.2;
        this.player.yaw = Math.PI; // Facing South (+Z) directly at Barraca de Bambu!
        this.player.pitch = 0.04;
        this.player.y = surfaceHeightAt(BAMBOO_SHOP_ANCHOR.x, BAMBOO_SHOP_ANCHOR.z - 5.2);
      } else if (atParam === 'mata') {
        this.activeMapId = 'festival';
        this.applyScopedMapToWorldData('festival');
        this.player.x = 0;
        this.player.z = 3270;
        this.player.yaw = Math.PI;
        this.player.pitch = 0.06;
        this.player.y = surfaceHeightAt(0, 3270);
      } else if (atParam === 'pipao_arena') {
        this.activeMapId = 'pipao_rabioludo';
        this.applyScopedMapToWorldData('pipao_rabioludo');
        this.player.x = ARENA_PIPAO_BOUNDS.centerX - 65;
        this.player.z = ARENA_PIPAO_BOUNDS.centerZ;
        this.player.yaw = -Math.PI / 2; // Facing East (+X) across Arena toward the tall Canavial wall
        this.player.pitch = 0.04;
        this.player.y = surfaceHeightAt(this.player.x, this.player.z);
      } else if (atParam === 'pipao_canavial') {
        this.activeMapId = 'pipao_rabioludo';
        this.applyScopedMapToWorldData('pipao_rabioludo');
        this.player.x = 1890;
        this.player.z = 2125;
        this.player.yaw = -Math.PI / 2; // Deep inside former inner square hole now filled with 4.5m+ tall cane
        this.player.pitch = 0.05;
        this.player.y = surfaceHeightAt(this.player.x, this.player.z);
      } else if (atParam === 'pipao_pass') {
        this.activeMapId = 'pipao_rabioludo';
        this.applyScopedMapToWorldData('pipao_rabioludo');
        const px = 175;
        const pz = estradaCanavialCenterZ(px);
        this.player.x = px;
        this.player.z = pz;
        this.player.yaw = -Math.PI / 2; // Facing East along Estrada do Canavial through the Serra pass
        this.player.pitch = 0.02;
        this.player.y = surfaceHeightAt(px, pz);
      }
    }
    const initialLineStock = getLineRemainingStockMeters(
      this.inventoryState,
      this.inventoryState.equippedLinhaId,
    );
    this.carretilhaLineChain = hydrateCarretilhaLineChain(
      this.inventoryState.equippedLinhaId,
      initialLineStock,
      this.inventoryState.recoveredLineSegments,
    );
    this.kitePhysics = createInitialKiteState(this.player);
    // Start stowed unless an equipped kite is present (player spawns on map without flying)
    if (!getEquippedKite(this.inventoryState)) {
      this.kitePhysics.mode = 'stowed';
    }

    // 1. Renderer (keep hardware MSAA enabled on mobile GPUs since mobile renders directly to the default framebuffer)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(
            window.devicePixelRatio || 1,
            this.deviceProfile.isMobile
              ? this.activeProfile.mobilePixelRatioCap
              : this.activeProfile.desktopPixelRatioCap,
          ),
    );
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl &&
      this.settings.shadows !== 'desligadas' &&
      this.activeProfile.shadowMapSize > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // 2. Scene & Camera (vivid sunny blue sky + matching horizon fog so distant vistas stay crisp)
    this.scene = new THREE.Scene();
    const horizonColor = SUN_SKY_CONSTANTS.horizonHex;
    this.scene.background = new THREE.Color(horizonColor);
    this.scene.fog = new THREE.FogExp2(horizonColor, SUN_SKY_CONSTANTS.fogDensity);
    this.scene.environmentIntensity = 0.62;

    this.camera = new THREE.PerspectiveCamera(
      72,
      width / height,
      0.1,
      Math.max(1250, this.activeProfile.renderDistanceM + 650),
    );
    this.camera.rotation.order = 'YXZ';

    // 3. Outdoor Sky + Sun + Earth Bounce PBR Environment Map
    const sunPhi = THREE.MathUtils.degToRad(90 - 44);
    const sunTheta = THREE.MathUtils.degToRad(138);
    this.sunDir.setFromSphericalCoords(1, sunPhi, sunTheta).normalize();
    this.outdoorEnvTex = createOutdoorEnvironmentTexture(this.renderer, this.sunDir);
    this.scene.environment = this.outdoorEnvTex;

    // 4. Sky & Lighting Rig
    const useComposer = !this.isSoftwareGl;
    this.setupSkyAndLights(!useComposer);
    this.callbacks.onInitProgress?.(34, 'Preparando céu e iluminação...');

    // 5. Build Brazilian Neighborhood Scene
    this.buildWorldGeometry();
    this.callbacks.onInitProgress?.(64, 'Montando bairro, canavial e pipas...');

    // 6. GPU Post-Processing Pipeline (GTAO ambient occlusion + SMAA antialiasing + OutputPass tone mapping)
    if (useComposer) {
      const pr = computeTargetPixelRatio(
        this.settings.resolution,
        this.settings.quality,
        width,
        height,
        window.devicePixelRatio || 1,
        false,
        this.deviceProfile.isMobile,
      );
      const renderTarget =
        !this.deviceProfile.isMobile && this.renderer.capabilities.isWebGL2
          ? new THREE.WebGLRenderTarget(
              Math.max(1, Math.round(width * pr)),
              Math.max(1, Math.round(height * pr)),
              {
                type: THREE.HalfFloatType,
                samples: 4,
              },
            )
          : undefined;
      const composer = new EffectComposer(this.renderer, renderTarget);
      composer.setPixelRatio(pr);
      composer.setSize(width, height);

      const renderPass = new RenderPass(this.scene, this.camera);
      composer.addPass(renderPass);

      const gtaoPass = new GTAOPass(this.scene, this.camera, width, height);
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.blendIntensity = 0.44;
      gtaoPass.updateGtaoMaterial({
        radius: 0.9,
        distanceExponent: 1.5,
        thickness: 1.25,
        scale: 1.0,
        samples: 8,
        distanceFallOff: 1.0,
      });
      gtaoPass.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 4,
        radiusExponent: 1,
        rings: 2,
        samples: 4,
      });
      composer.addPass(gtaoPass);
      this.gtaoPass = gtaoPass;

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.08,
        0.3,
        0.95,
      );
      composer.addPass(bloomPass);
      this.bloomPass = bloomPass;

      const smaaPass = new SMAAPass();
      composer.addPass(smaaPass);
      this.smaaPass = smaaPass;

      const outputPass = new OutputPass();
      composer.addPass(outputPass);

      this.composer = composer;
    }

    // 7. Apply saved graphics/audio/control preferences & pre-warm shaders on real GPUs
    this.updateSettings(this.settings);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.callbacks.onInitProgress?.(78, 'Sincronizando mapa e cenários...');

    // 8. Listeners
    this.bindEvents();
    this.bindMultiplayerListeners();

    // 9. Immediate initial frame on GPU + async start loop + load persistent map from server
    this.lastTickMs = performance.now();
    this.syncShowcaseVisibilityAndSky();
    this.syncCameraForPhase();
    if (!this.isSoftwareGl) {
      this.renderFrame();
    }
    this.scheduleNextTick();
    this.initialServerMapPromise = this.loadSavedWorldFromServer();
  }

  private updateCameraFrustum(): void {
    this.camera.updateMatrixWorld();
    this._chunkFrustumMatrix.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );
    this._chunkFrustum.setFromProjectionMatrix(this._chunkFrustumMatrix);
  }

  private updateTerrainChunkCulling(skipFrustumUpdate = false): void {
    if (this.terrainChunks.length === 0) return;
    if (this.isLobbyShowcasePhase(this.phase)) {
      for (let i = 0; i < this.terrainChunks.length; i++) {
        this.terrainChunks[i].mesh.visible = false;
      }
      return;
    }
    if (this.phase === 'editor') {
      for (let i = 0; i < this.terrainChunks.length; i++) {
        this.terrainChunks[i].mesh.visible = true;
      }
      return;
    }
    if (!skipFrustumUpdate) {
      this.updateCameraFrustum();
    }
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;
    const maxDist = Math.min(2450, this.activeProfile.renderDistanceM + 220);
    const maxDistSq = maxDist * maxDist;
    for (let i = 0; i < this.terrainChunks.length; i++) {
      const chunk = this.terrainChunks[i];
      const dx = chunk.cx - camX;
      const dz = chunk.cz - camZ;
      if (dx * dx + dz * dz >= maxDistSq) {
        chunk.mesh.visible = false;
      } else {
        const bs = chunk.geo.boundingSphere;
        chunk.mesh.visible = bs ? this._chunkFrustum.intersectsSphere(bs) : true;
      }
    }
  }

  private renderFrame(skipFrustumUpdate = false): void {
    this.updateTerrainChunkCulling(skipFrustumUpdate);
    if (this.skyDomeMesh) {
      this.skyDomeMesh.position.copy(this.camera.position);
    }
    if (this.composer && this.composerActive) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private syncSkyDomeScale(): void {
    if (!this.skyDomeMesh) return;
    const safeRadius = Math.max(850, this.camera.far * 0.84);
    this.skyDomeMesh.scale.setScalar(safeRadius / 2800);
  }

  private setupSkyAndLights(applyInlineOutput: boolean): void {
    // Sunny blue sky dome with dual-layer volumetric cumulus & cirrus clouds
    const skyDome = createSunnyBlueSkyDome(this.sunDir, applyInlineOutput);
    this.scene.add(skyDome.mesh);
    this.skyDomeMesh = skyDome.mesh;
    this.skyDomeMat = skyDome.material;
    this.skyDomeDispose = skyDome.dispose;
    this.syncSkyDomeScale();

    // Warm Crisp Sun Key Light with player-following shadow frustum
    const sunLight = new THREE.DirectionalLight(0xfff2dc, 2.52);
    sunLight.position.copy(this.sunDir).multiplyScalar(155);
    sunLight.castShadow = !this.isSoftwareGl;
    sunLight.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    sunLight.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 380;
    const d = this.shadowOrthoRadius;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.00038;
    sunLight.shadow.normalBias = 0.022;
    sunLight.shadow.radius = 2.0;
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);
    this.sunLight = sunLight;

    // Opposite sky-fill rim light so shadowed facades retain crisp architectural volume
    const skyFillLight = new THREE.DirectionalLight(0x9bcaff, 0.46);
    skyFillLight.position.set(-this.sunDir.x * 80, 58, -this.sunDir.z * 80);
    this.scene.add(skyFillLight);
    this.skyFillLight = skyFillLight;

    // Rich Sky Blue / Earth Bounce Hemisphere Fill
    const hemi = new THREE.HemisphereLight(0x82bdf2, 0x7a624a, 0.92);
    this.scene.add(hemi);
    this.hemiLight = hemi;
  }

  private syncShadowFocus(fx: number, fy: number, fz: number): void {
    if (!this.sunLight || !this.sunLight.castShadow) return;
    const mapSize = this.sunLight.shadow.mapSize.width || 2048;
    const texelWorld = (this.shadowOrthoRadius * 2) / mapSize;
    const sx = Math.round(fx / texelWorld) * texelWorld;
    const sy = Math.round(fy / texelWorld) * texelWorld;
    const sz = Math.round(fz / texelWorld) * texelWorld;
    if (
      sx === this.lastShadowFocusX &&
      sy === this.lastShadowFocusY &&
      sz === this.lastShadowFocusZ
    ) {
      return;
    }
    this.lastShadowFocusX = sx;
    this.lastShadowFocusY = sy;
    this.lastShadowFocusZ = sz;
    this.sunLight.target.position.set(sx, sy, sz);
    this.sunLight.position.set(
      sx + this.sunDir.x * 155,
      sy + this.sunDir.y * 155,
      sz + this.sunDir.z * 155,
    );
    this.sunLight.target.updateMatrixWorld();
  }

  private buildWorldGeometry(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.maxAnisotropy = maxAniso;
    const textures = createProceduralTextures(maxAniso);
    const res = createSharedResources(textures);
    this.textures = textures;
    this.sharedRes = res;
    const castShadows = !this.isSoftwareGl;
    this.castShadows = castShadows;
    const disposables: Array<{ dispose: () => void }> = [];

    // Shared Terrain Material (individual map chunks are allocated/disposed per selected map)
    textures.terrainDetailMap.repeat.set(24, 24);
    textures.terrainBumpMap.repeat.set(24, 24);

    const terrainMat = applyTerrainTriplanarRockDetail(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.terrainDetailMap,
        bumpMap: textures.terrainBumpMap,
        bumpScale: 0.08,
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.24,
      }),
      textures.rockMap,
      textures.rockNormal,
      textures.rockRoughness,
      {
        grassMap: textures.grassHillMap,
        grassNormal: textures.grassHillNormal,
        caneFloorMap: textures.caneGroundMap,
        caneFloorNormal: textures.caneGroundNormal,
        dirtMap: textures.dirtRoadMap,
        dirtNormal: textures.dirtRoadNormal,
      },
    );
    this.terrainMat = terrainMat;
    disposables.push(terrainMat);

    // Dedicated per-pixel painted dirt road & hillside relief shader for Morros e Estrada de Terra
    const morrosCoreEndSlope =
      morrosRoadCenterZ(MORROS_MAIN_ROAD_CORE_END_X) -
      morrosRoadCenterZ(MORROS_MAIN_ROAD_CORE_END_X - 1.0);
    const morrosTerrainMat = applyMorrosTerrainRoadShader(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.24,
      }),
      {
        grassMap: textures.grassHillMap,
        grassNormal: textures.grassHillNormal,
        dirtMap: textures.dirtRoadMap,
        dirtNormal: textures.dirtRoadNormal,
        rockMap: textures.rockMap,
        rockNormal: textures.rockNormal,
      },
      MORROS_BRANCH_START_Z,
      MORROS_BRANCH_END_Z,
      MORROS_NORTH_BRANCH_START_Z,
      MORROS_NORTH_BRANCH_END_Z,
      morrosCoreEndSlope,
    );
    this.morrosTerrainMat = morrosTerrainMat;
    disposables.push(morrosTerrainMat);

    // Persistent Shared Player Car Visual (preserved across engine; visible & active ONLY in Canavial de Pipão)
    this.playerCarState = createInitialPlayerCarState(surfaceHeightAt);
    this.playerCarVisual = new PlayerCarVisual(this.playerCarColorHex);
    this.playerCarVisual.sync(this.playerCarState, this.isDrivingCar);
    this.playerCarVisual.group.visible = isPlayerCarEnabledOnMap(this.activeMapId);
    this.scene.add(this.playerCarVisual.group);

    // Persistent Empty Containers for Map-Exclusive Landmarks, Editable World & Editor NPCs
    this.mapExclusiveGroup = new THREE.Group();
    this.mapExclusiveGroup.name = 'map-exclusive-landmarks';
    this.scene.add(this.mapExclusiveGroup);

    this.editableWorldGroup = new THREE.Group();
    this.scene.add(this.editableWorldGroup);
    this.editorNpcsGroup = new THREE.Group();
    this.scene.add(this.editorNpcsGroup);

    // Shared Editor 3D Preview & Selection Gizmos (only visible when phase === 'editor')
    const selectGeo = new THREE.BoxGeometry(1, 1, 1);
    const selectMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    this.editorSelectMesh = new THREE.Mesh(selectGeo, selectMat);
    this.editorSelectMesh.visible = false;
    this.scene.add(this.editorSelectMesh);
    disposables.push(selectGeo, selectMat);

    const ringGeo = new THREE.RingGeometry(0.92, 1.0, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    this.editorBrushRing = new THREE.Mesh(ringGeo, ringMat);
    this.editorBrushRing.visible = false;
    this.scene.add(this.editorBrushRing);
    disposables.push(ringGeo, ringMat);

    const poleRingGeo = new THREE.RingGeometry(0.9, 1.35, 24);
    poleRingGeo.rotateX(-Math.PI / 2);
    const poleRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    this.editorWireRing = new THREE.Mesh(poleRingGeo, poleRingMat);
    this.editorWireRing.visible = false;
    this.scene.add(this.editorWireRing);
    disposables.push(poleRingGeo, poleRingMat);

    this.editorPreviewGroup = new THREE.Group();
    this.editorPreviewGroup.visible = false;
    this.scene.add(this.editorPreviewGroup);

    // Shared Floating Afternoon Dust / Breeze Particles
    const moteCount = this.deviceProfile.isMobile ? 42 : 128;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 116;
      positions[i * 3 + 1] = 1.5 + Math.random() * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 116;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustCanvas = document.createElement('canvas');
    dustCanvas.width = 32;
    dustCanvas.height = 32;
    const dCtx = dustCanvas.getContext('2d');
    if (dCtx) {
      const grad = dCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, 'rgba(255, 248, 224, 1.0)');
      grad.addColorStop(0.45, 'rgba(255, 244, 210, 0.55)');
      grad.addColorStop(1, 'rgba(255, 244, 210, 0.0)');
      dCtx.fillStyle = grad;
      dCtx.fillRect(0, 0, 32, 32);
    }
    const dustTex = new THREE.CanvasTexture(dustCanvas);
    dustTex.colorSpace = THREE.SRGBColorSpace;
    const dustMat = new THREE.PointsMaterial({
      color: 0xfff5d8,
      map: dustTex,
      size: 0.24,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      alphaTest: 0.02,
    });
    this.dustPositions = positions;
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
    disposables.push(dustGeo, dustMat, dustTex);

    const equippedAtInit = getEquippedKite(this.inventoryState);
    this.kiteCustomization = equippedAtInit
      ? cloneCustomization(equippedAtInit.customization)
      : createDefaultCustomization();

    // Shared Player 3D Pipa + Rabiola + 37-node Line + Cabresto + Rigs + Marimba
    this.kite = buildBrazilianKite({
      scale: 2.2,
      maxAnisotropy: maxAniso,
      castShadow: castShadows,
      customization: this.kiteCustomization,
    });
    this.scene.add(this.kite.group);

    const initRabiolaPalette = getRabiolaStyleSpecById(
      this.inventoryState.equippedRabiolaStyleId,
    ).palette;
    this.rabiola = new KiteRabiola(
      equippedAtInit && kiteHasRabiola(equippedAtInit.modelId)
        ? {
            totalLengthMeters: getClampedRabiolaMetersForStock(this.inventoryState, equippedAtInit),
            colorPalette: [...initRabiolaPalette],
          }
        : {
            colorPalette: [...initRabiolaPalette],
          },
    );
    this.rabiola.setColorPalette(initRabiolaPalette);
    this.scene.add(this.rabiola.group);

    this.firstPersonRig = new FirstPersonRig(maxAniso);
    this.firstPersonRig.setAppearance(this.playerAppearance);
    this.firstPersonRig.rootGroup.visible =
      this.phase === 'playing' && this.cameraMode === 'first_person';
    this.scene.add(this.firstPersonRig.rootGroup);

    this.playerCharacterRig = buildHumanCharacterRig({
      appearance: this.playerAppearance,
      castShadow: castShadows,
      withCarretilha: true,
    });
    this.playerCharacterRig.group.visible = false;
    this.scene.add(this.playerCharacterRig.group);
    this.syncPlayerBackKiteVisual();

    this.physicalLine = new KitePhysicalLine(37);
    this.scene.add(this.physicalLine.lineMesh);
    this.syncEquippedGearVisuals();

    this.cabrestoPositions = new Float32Array(3 * 3);
    this.cabrestoGeo = new THREE.BufferGeometry();
    this.cabrestoGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.cabrestoPositions, 3),
    );
    const cabrestoMat = createDelicateThreadMaterial({
      color: 0xe8eff7,
      nearAlpha: 0.36,
      farAlpha: 0.25,
      attenRate: 0.032,
    });
    this.cabrestoMesh = new THREE.Line(this.cabrestoGeo, cabrestoMat);
    this.cabrestoMesh.frustumCulled = false;
    this.scene.add(this.cabrestoMesh);

    this.marimbaLinePositions = new Float32Array(MARIMBA_ROPE_NODE_COUNT * 3);
    this.marimbaLineColors = new Float32Array(MARIMBA_ROPE_NODE_COUNT * 3);
    this.marimbaLineGeo = new THREE.BufferGeometry();
    this.marimbaLineGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.marimbaLinePositions, 3),
    );
    this.marimbaLineGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(this.marimbaLineColors, 3),
    );
    this.marimbaLineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
    });
    this.marimbaLineMesh = new THREE.Line(this.marimbaLineGeo, this.marimbaLineMat);
    this.marimbaLineMesh.frustumCulled = false;
    this.marimbaLineMesh.visible = false;
    this.scene.add(this.marimbaLineMesh);

    this.syncKiteVisuals(0.016, true);

    this.lobbyShowcase = new LobbyShowcaseDiorama(res, maxAniso, castShadows);
    this.scene.add(this.lobbyShowcase.root);

    this.disposeSceneAssets = () => {
      this.unloadActiveMap();
      disposables.forEach((d) => d.dispose());
      this.editorPreviewDisposables.forEach((d) => d.dispose());
      this.editorPreviewDisposables = [];
      this.playerCarVisual?.dispose();
      this.playerCarVisual = null;
      this.lobbyShowcase?.dispose();
      this.lobbyShowcase = null;
      this.terrainMat = null;
      this.morrosTerrainMat = null;
      this.skyDomeDispose?.();
      this.skyDomeMesh = null;
      this.skyDomeMat = null;
      this.outdoorEnvTex?.dispose();
      this.kite?.dispose();
      this.rabiola?.dispose();
      this.firstPersonRig?.dispose();
      this.playerCharacterRig?.dispose();
      this.playerCharacterRig = null;
      this.disposePlayerBikeVisual();
      this.physicalLine?.dispose();
      this.cabrestoGeo?.dispose();
      cabrestoMat.dispose();
      this.marimbaLineGeo?.dispose();
      this.marimbaLineMat?.dispose();
      this.marimbaLineGeo = null;
      this.marimbaLineMat = null;
      this.marimbaLineMesh = null;
      this.marimbaLinePositions = null;
      this.marimbaLineColors = null;
      this.marimbaTipVisual?.dispose();
      this.marimbaTipVisual = null;
      this.marimbaTipSig = '';
      res.dispose();
      textures.dispose();
      this.sharedRes = null;
      this.textures = null;
    };
  }

  public unloadActiveMap(): void {
    // 1. Dispose & remove terrain chunks belonging to the previous map
    for (let i = 0; i < this.terrainChunks.length; i++) {
      const chunk = this.terrainChunks[i];
      this.scene.remove(chunk.mesh);
      chunk.geo.dispose();
    }
    this.terrainChunks = [];
    this.terrainChunkMeshes = [];

    // 2. Dispose & remove map-exclusive fixed buildings/landmarks (crosswalk, campinho, shops, cliff rocks, car spawner)
    if (this.mapExclusiveGroup) {
      while (this.mapExclusiveGroup.children.length > 0) {
        this.mapExclusiveGroup.remove(this.mapExclusiveGroup.children[0]);
      }
    }
    this.mapExclusiveDisposables.forEach((d) => d.dispose());
    this.mapExclusiveDisposables = [];
    this.carSpawnerMarker?.dispose();
    this.carSpawnerMarker = null;
    this.bikeShopGroup = null;
    this.bambooShopGroup = null;
    this.vendorHeadRefs = [];

    // 3. Dispose & clear editable open-world bands/meshes/wires/palms
    if (this.editableWorldGroup) {
      while (this.editableWorldGroup.children.length > 0) {
        this.editableWorldGroup.remove(this.editableWorldGroup.children[0]);
      }
    }
    this.editableDisposables.forEach((d) => d.dispose());
    this.editableDisposables = [];
    this.editableBandGroups = [];
    this.editableFoliageMeshes = [];
    this.editableMicroDetailMeshes = [];
    this.editableStaticSig = '';
    this.powerWireSpans = [];
    this.palmCrowns = [];

    // 4. Dispose editor NPC preview actors
    if (this.editorNpcsGroup) {
      while (this.editorNpcsGroup.children.length > 0) {
        this.editorNpcsGroup.remove(this.editorNpcsGroup.children[0]);
      }
    }
    this.editorNpcDisposables.forEach((d) => d.dispose());
    this.editorNpcDisposables = [];
    this.manualBotActors = [];
    this.manualXepeiroActors = [];
    this.manualCollectorActors = [];
    this.editorNpcSig = '';

    // 5. Dispose map-specific world managers & live NPCs
    if (this.trafficManager) {
      this.scene.remove(this.trafficManager.root);
      this.trafficManager.dispose();
      this.trafficManager = null;
    }
    if (this.festivalWorld) {
      this.scene.remove(this.festivalWorld.root);
      this.festivalWorld.dispose();
      this.festivalWorld = null;
    }
    if (this.forestKiteManager) {
      this.scene.remove(this.forestKiteManager.root);
      this.forestKiteManager.dispose();
      this.forestKiteManager = null;
    }
    if (this.decorativeKitesManager) {
      this.scene.remove(this.decorativeKitesManager.root);
      this.decorativeKitesManager.dispose();
      this.decorativeKitesManager = null;
    }
    if (this.morrosVegetation) {
      this.scene.remove(this.morrosVegetation.group);
      this.morrosVegetation.dispose();
      this.morrosVegetation = null;
    }
    if (this.pipaoWorld) {
      this.scene.remove(this.pipaoWorld.root);
      this.pipaoWorld.dispose();
      this.pipaoWorld = null;
    }
    this.disposeLiveNpcManagers();

    // 6. Reset runtime gameplay/collision state for clean isolation
    this.obstacleIndex = null;
    this.collectedCutIdsGuard.clear();
    this.isDrivingCar = false;
    this.bikeRideState = createInitialBikeRideState();
    this.kitePhysics.mode = 'stowed';
    this.recoveredVoada = null;
    if (this.playerCarVisual) {
      this.playerCarVisual.group.visible = false;
    }
    this.activeMapLoaded = null;
    this.hasExplicitUrlPose = false;
    this.lastShadowFocusX = NaN;
    this.lastShadowFocusY = NaN;
    this.lastShadowFocusZ = NaN;
    this.renderer.renderLists.dispose();
  }

  private buildTerrainChunksForMap(mapId: PlayableMapId): void {
    if (!this.terrainMat) return;
    for (let i = 0; i < this.terrainChunks.length; i++) {
      this.scene.remove(this.terrainChunks[i].mesh);
      this.terrainChunks[i].geo.dispose();
    }
    this.terrainChunks = [];
    this.terrainChunkMeshes = [];

    const chunkSize = 280;
    const isMorrosMap = mapId === 'morros_estrada';
    const uniformSegs = isMorrosMap
      ? this.isSoftwareGl
        ? 24
        : 42 // ~6.67m uniform grid across 77 expanded chunks for smooth green hills with zero T-junctions
      : this.isSoftwareGl
        ? 20
        : 35; // Exact divisors of 280m (14m / 8m)
    const morroSegs = uniformSegs * 2; // High-res grid for Morro & Pedra Grande cliffs
    const activeMat = isMorrosMap
      ? (this.morrosTerrainMat ?? this.terrainMat)
      : this.terrainMat;
    for (let row = -2; row < 16; row++) {
      const cz = -380 + row * chunkSize;
      for (let col = 0; col <= 16; col++) {
        if (!isTerrainChunkInMap(row, col, mapId)) continue;
        const cx = -420 + col * chunkSize;
        const isMorroCenter =
          mapId === 'bairro_livre' && (row === 0 || row === 1) && (col === 1 || col === 2);
        const segs = isMorroCenter ? morroSegs : uniformSegs;
        const chunkGeo = new THREE.PlaneGeometry(chunkSize, chunkSize, segs, segs);
        chunkGeo.rotateX(-Math.PI / 2);
        chunkGeo.translate(cx, 0, cz);
        const chunkMesh = new THREE.Mesh(chunkGeo, activeMat);
        chunkMesh.receiveShadow = true;
        this.scene.add(chunkMesh);
        this.terrainChunks.push({ mesh: chunkMesh, geo: chunkGeo, cx, cz, row, col, segs });
        this.terrainChunkMeshes.push(chunkMesh);
      }
    }
    this.updateTerrainGeometryVerticesAndColors();
  }

  private buildMapExclusiveLandmarksAndManagers(mapId: PlayableMapId): void {
    const res = this.sharedRes;
    const textures = this.textures;
    const exclGroup = this.mapExclusiveGroup;
    if (!res || !textures || !exclGroup) return;

    // 1. Active Map Free Car Spawner Marker (exclusively in Canavial de Pipão)
    if (isPlayerCarEnabledOnMap(mapId)) {
      const spawnerAnchor = getMapCarSpawnerAnchor(mapId);
      this.carSpawnerMarker = buildCarSpawnerMarker(surfaceHeightAt, spawnerAnchor);
      exclGroup.add(this.carSpawnerMarker.group);
    }

    if (mapId === 'bairro_livre') {
      // Zebra Crosswalk at Largo da Entrada exit onto Avenida da Comunidade
      const stripeMat = new THREE.MeshStandardMaterial({
        color: 0xe6e4dc,
        roughness: 0.84,
        envMapIntensity: 0.30,
      });
      const stripeGeo = new THREE.PlaneGeometry(0.62, 2.6);
      stripeGeo.rotateX(-Math.PI / 2);
      for (let s = 0; s < 5; s++) {
        const sx = -0.3 + s * 1.15;
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.set(sx, terrainHeightAt(sx, 51.2) + 0.165, 51.2);
        exclGroup.add(stripe);
      }
      this.mapExclusiveDisposables.push(stripeGeo, stripeMat);

      // Campinho do Alto Dirt Soccer Field (y = 48.0m)
      const campW = CAMPINHO_BOUNDS.maxX - CAMPINHO_BOUNDS.minX;
      const campD = CAMPINHO_BOUNDS.maxZ - CAMPINHO_BOUNDS.minZ;
      const campGeo = new THREE.PlaneGeometry(campW, campD);
      campGeo.rotateX(-Math.PI / 2);
      const campMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.dirtPitchMap,
        normalMap: textures.dirtPitchNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.26,
      });
      const campMesh = new THREE.Mesh(campGeo, campMat);
      campMesh.position.set(
        (CAMPINHO_BOUNDS.minX + CAMPINHO_BOUNDS.maxX) / 2,
        48.03,
        (CAMPINHO_BOUNDS.minZ + CAMPINHO_BOUNDS.maxZ) / 2,
      );
      campMesh.receiveShadow = true;
      exclGroup.add(campMesh);
      this.mapExclusiveDisposables.push(campGeo, campMat);

      // Fixed Bairro Kite Shop + Bike Shop
      const bairroShop = buildKiteShopBuilding(res, this.castShadows);
      exclGroup.add(bairroShop.group);
      this.vendorHeadRefs.push(...bairroShop.vendorHeads);
      this.mapExclusiveDisposables.push(bairroShop);

      const bikeShopGroup = buildBikeShopBuilding(this.castShadows, res);
      this.bikeShopGroup = bikeShopGroup;
      exclGroup.add(bikeShopGroup);
      this.mapExclusiveDisposables.push({
        dispose: () => {
          const geos = new Set<THREE.BufferGeometry>();
          const mats = new Set<THREE.Material>();
          bikeShopGroup.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              if (m.geometry) geos.add(m.geometry);
              if (Array.isArray(m.material)) {
                m.material.forEach((mat) => mats.add(mat));
              } else if (m.material) {
                mats.add(m.material);
              }
            }
          });
          geos.forEach((g) => g.dispose());
          mats.forEach((mat) => {
            if (mat instanceof THREE.MeshBasicMaterial && mat.map) {
              mat.map.dispose();
            }
            mat.dispose();
          });
        },
      });

      // Pedra Grande Granite Cliff Boulders (Favela hillside)
      const terrainNormalY = (tx: number, tz: number): number => {
        const dx = (terrainHeightAt(tx + 2, tz) - terrainHeightAt(tx - 2, tz)) / 4;
        const dz = (terrainHeightAt(tx, tz + 2) - terrainHeightAt(tx, tz - 2)) / 4;
        return 1 / Math.hypot(dx, 1, dz);
      };
      const cliffRockGeo = createSculptedRockGeo(1.85, 37);
      const cliffRockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.rockMap,
        normalMap: textures.rockNormal,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughness: 0.93,
        roughnessMap: textures.rockRoughness,
        metalness: 0.01,
        envMapIntensity: 0.34,
      });
      const cliffRockPlacements: Array<{ x: number; y: number; z: number; s: number; idx: number }> = [];
      const cliffRockTarget = this.isSoftwareGl ? 48 : 96;
      for (let i = 0; i < cliffRockTarget * 3 && cliffRockPlacements.length < cliffRockTarget; i++) {
        const rx = ((i * 89) % 360) - 180 + Math.sin(i * 2.1) * 9;
        const rz = -194 - ((i * 37) % 32);
        const ny = terrainNormalY(rx, rz);
        const ry = terrainHeightAt(rx, rz);
        if (ny < 0.56 || ry > 74) continue;
        const rs = 0.85 + ((i * 17) % 7) * 0.2;
        cliffRockPlacements.push({ x: rx, y: ry - rs * 0.56, z: rz, s: rs, idx: i });
      }
      if (cliffRockPlacements.length > 0) {
        const cliffRocks = new THREE.InstancedMesh(cliffRockGeo, cliffRockMat, cliffRockPlacements.length);
        const rockDummy = new THREE.Object3D();
        const rockTint = new THREE.Color();
        for (let i = 0; i < cliffRockPlacements.length; i++) {
          const rp = cliffRockPlacements[i];
          rockDummy.position.set(rp.x, rp.y, rp.z);
          rockDummy.rotation.set((rp.idx * 0.7) % 0.8, (rp.idx * 1.9) % 6.28, (rp.idx * 0.5) % 0.7);
          rockDummy.scale.set(rp.s * 1.45, rp.s * 0.78, rp.s * 1.25);
          rockDummy.updateMatrix();
          cliffRocks.setMatrixAt(i, rockDummy.matrix);
          rockTint.setHSL(0.08 + (i % 4) * 0.01, 0.08 + (i % 3) * 0.025, 0.38 + (i % 6) * 0.045);
          cliffRocks.setColorAt(i, rockTint);
        }
        cliffRocks.computeBoundingSphere();
        exclGroup.add(cliffRocks);
        this.mapExclusiveDisposables.push(cliffRockGeo, cliffRockMat);
      } else {
        cliffRockGeo.dispose();
        cliffRockMat.dispose();
      }

      // Autonomous Bairro Traffic
      this.trafficManager = new BairroTrafficManager(surfaceHeightAt);
      this.scene.add(this.trafficManager.root);
    } else if (mapId === 'festival') {
      // Barraca de Bambu + Festival Grounds + Mata Undergrowth + Snagged Forest Kites
      const bambooShopGroup = buildBambooShopBuilding(BAMBOO_SHOP_BOUNDS.baseY);
      this.bambooShopGroup = bambooShopGroup;
      exclGroup.add(bambooShopGroup);
      this.mapExclusiveDisposables.push({
        dispose: () => {
          bambooShopGroup.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              m.geometry.dispose();
              if (Array.isArray(m.material)) {
                m.material.forEach((mat) => mat.dispose());
              } else {
                m.material.dispose();
              }
            }
          });
        },
      });

      this.festivalWorld = new FestivalWorldManager(terrainHeightAt, {
        includePlantations: false,
      });
      this.scene.add(this.festivalWorld.root);

      this.forestKiteManager = new ForestKiteManager(this.worldData.trees, terrainHeightAt);
      this.scene.add(this.forestKiteManager.root);
    } else if (mapId === 'pipao_rabioludo') {
      // Canavial de Pipão Sugarcane & Arena
      this.pipaoWorld = new PipaoRabioludoWorldManager(terrainHeightAt, this.isSoftwareGl);
      this.scene.add(this.pipaoWorld.root);
    } else if (mapId === 'morros_estrada') {
      // Rich instanced wind-animated bushes, wild grass clumps & ferns across hills
      this.morrosVegetation = new MorrosVegetationManager({
        trees: this.worldData.trees,
        res,
        terrainHeightAt,
        isLowEnd: this.isSoftwareGl,
        castShadows: this.castShadows,
      });
      this.morrosVegetation.group.visible = !this.isLobbyShowcasePhase(this.phase);
      this.scene.add(this.morrosVegetation.group);
    }
  }

  private applyScopedMapToWorldData(mapId: PlayableMapId): void {
    const scopedDoc = filterWorldMapForMap(this.fullWorldDoc, mapId);
    setActiveWorldMap(scopedDoc);
    const { boxColliders, cylinderColliders } = buildCollidersFromWorldMap(scopedDoc, mapId);
    this.worldData = {
      mapDoc: scopedDoc,
      houses: scopedDoc.houses,
      trees: scopedDoc.trees,
      poles: scopedDoc.poles,
      wireLinks: scopedDoc.wireLinks.map((w) => [w.fromPoleId, w.toPoleId]),
      boxColliders,
      cylinderColliders,
    };
    this.colliderGrid = buildColliderSpatialGrid(boxColliders, cylinderColliders, 14);
    this.colliderQuery = createColliderQuery(this.colliderGrid);
  }

  private loadMapWorldResources(mapId: PlayableMapId): void {
    this.unloadActiveMap();
    this.activeMapId = mapId;
    this.activeMapLoaded = mapId;
    const equipped = getEquippedKite(this.inventoryState);
    if (equipped && !isKiteModelAllowedInMap(equipped.modelId, mapId)) {
      this.unequipCurrentKite();
    }
    this.applyScopedMapToWorldData(mapId);
    this.buildTerrainChunksForMap(mapId);
    this.buildMapExclusiveLandmarksAndManagers(mapId);
    this.rebuildEditableWorldLayers(true);
  }

  private updateTerrainGeometryVerticesAndColors(): void {
    if (this.terrainChunks.length === 0) return;

    const cPlazaEarth = new THREE.Color('#6a655c');
    const cBairroGrass = new THREE.Color('#4a6134');
    const cRoadPasture = new THREE.Color('#3d622b');
    const cRoadPastureAlt = new THREE.Color('#4e7434');
    const cRoadDirt = new THREE.Color('#8f5938');
    const cCropSoil = new THREE.Color('#4b3423');
    const cCropGreen = new THREE.Color('#3a6526');
    const cSerraPeak = new THREE.Color('#35483a');
    const cParkingGravel = new THREE.Color('#8a7863');
    const cFestivalSand = new THREE.Color('#b67c48');
    const cFestivalOchre = new THREE.Color('#925e37');
    const cFestivalGrass = new THREE.Color('#666d35');
    const cMataLoam = new THREE.Color('#3d3527');
    const cForestLush = new THREE.Color('#24431e');
    const cForestBright = new THREE.Color('#325424');
    const cFavEarth = new THREE.Color('#6f533a');
    const cRockLight = new THREE.Color('#8a7f71');
    const cRockDark = new THREE.Color('#2e2c2a');
    const cRockWarm = new THREE.Color('#746150');
    const cPipaoTerraRoxa = new THREE.Color('#8c4424');
    const cPipaoTerraTrack = new THREE.Color('#6b2e16');
    const cPipaoArenaTurf = new THREE.Color('#5c8536');
    const cPipaoArenaTrim = new THREE.Color('#4c702c');
    const cPipaoCaneFloor = new THREE.Color('#394c1f');
    const cPipaoCaneCanopyTint = new THREE.Color('#4d7426');
    const cWork = new THREE.Color();
    const favRgb: [number, number, number] = [0, 0, 0];

    const halfChunk = 140;
    const normalEps = 1.0;
    for (const chunk of this.terrainChunks) {
      const terrainGeo = chunk.geo;
      const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
      const minEdgeX = chunk.cx - halfChunk;
      const maxEdgeX = chunk.cx + halfChunk;
      const minEdgeZ = chunk.cz - halfChunk;
      const maxEdgeZ = chunk.cz + halfChunk;

      for (let i = 0; i < posAttr.count; i++) {
        const rx = posAttr.getX(i);
        const rz = posAttr.getZ(i);
        const x =
          Math.abs(rx - minEdgeX) < 0.02
            ? minEdgeX
            : Math.abs(rx - maxEdgeX) < 0.02
              ? maxEdgeX
              : Math.round(rx * 16) / 16;
        const z =
          Math.abs(rz - minEdgeZ) < 0.02
            ? minEdgeZ
            : Math.abs(rz - maxEdgeZ) < 0.02
              ? maxEdgeZ
              : Math.round(rz * 16) / 16;
        posAttr.setXYZ(i, x, terrainHeightAt(x, z), z);
      }

      // Stitch high-res Morro chunk outer seams to neighboring coarse chunks so T-junction gaps are strictly 0.000m
      const isMorroCenter =
        this.activeMapId === 'bairro_livre' &&
        (chunk.row === 0 || chunk.row === 1) &&
        (chunk.col === 1 || chunk.col === 2);
      if (isMorroCenter && chunk.segs > 0 && chunk.segs % 2 === 0) {
        const segs = chunk.segs;
        const stride = segs + 1;
        if (chunk.col === 1) {
          for (let iy = 1; iy < segs; iy += 2) {
            const prevY = posAttr.getY((iy - 1) * stride);
            const nextY = posAttr.getY((iy + 1) * stride);
            posAttr.setY(iy * stride, (prevY + nextY) * 0.5);
          }
        } else if (chunk.col === 2) {
          for (let iy = 1; iy < segs; iy += 2) {
            const prevY = posAttr.getY((iy - 1) * stride + segs);
            const nextY = posAttr.getY((iy + 1) * stride + segs);
            posAttr.setY(iy * stride + segs, (prevY + nextY) * 0.5);
          }
        }
        if (chunk.row === 1) {
          const zAtRow0 = posAttr.getZ(0);
          const southIy = Math.abs(zAtRow0 - maxEdgeZ) < 0.02 ? 0 : segs;
          const rowBase = southIy * stride;
          for (let ix = 1; ix < segs; ix += 2) {
            const prevY = posAttr.getY(rowBase + ix - 1);
            const nextY = posAttr.getY(rowBase + ix + 1);
            posAttr.setY(rowBase + ix, (prevY + nextY) * 0.5);
          }
        }
      }

      posAttr.needsUpdate = true;
      terrainGeo.computeVertexNormals();

      const normAttr = terrainGeo.attributes.normal as THREE.BufferAttribute;
      // Match chunk border normals continuously via central-difference heightfield gradient
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        if (
          Math.abs(x - minEdgeX) < 0.01 ||
          Math.abs(x - maxEdgeX) < 0.01 ||
          Math.abs(z - minEdgeZ) < 0.01 ||
          Math.abs(z - maxEdgeZ) < 0.01
        ) {
          const dHx =
            (terrainHeightAt(x + normalEps, z) - terrainHeightAt(x - normalEps, z)) /
            (2 * normalEps);
          const dHz =
            (terrainHeightAt(x, z + normalEps) - terrainHeightAt(x, z - normalEps)) /
            (2 * normalEps);
          const invLen = 1 / Math.hypot(-dHx, 1, -dHz);
          normAttr.setXYZ(i, -dHx * invLen, invLen, -dHz * invLen);
        }
      }
      normAttr.needsUpdate = true;
      terrainGeo.computeBoundingBox();
      terrainGeo.computeBoundingSphere();
      let colorAttr = terrainGeo.getAttribute('color') as THREE.BufferAttribute | undefined;
      const colorArr = colorAttr
        ? (colorAttr.array as Float32Array)
        : new Float32Array(posAttr.count * 3);

      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const z = posAttr.getZ(i);
        const ny = normAttr.getY(i);
        const patch = 0.5 + 0.5 * Math.sin(x * 0.045 + z * 0.038);

        if (isMorrosEstradaDomain(x, z)) {
          // Road, hills, tracks and grass are painted per-pixel by morrosTerrainMat
          cWork.setRGB(1, 1, 1);
        } else if (isPipaoRabioludoDomain(x, z)) {
          const roadSurf = getPipaoRoadSurfaceAt(x, z);
          if (
            roadSurf.kind === 'main_road' ||
            roadSurf.kind === 'carreador' ||
            roadSurf.kind === 'turnaround' ||
            roadSurf.kind === 'trail'
          ) {
            cWork
              .copy(cPipaoTerraRoxa)
              .lerp(cPipaoTerraTrack, roadSurf.tireTrackFactor * 0.72)
              .lerp(cPipaoCaneFloor, roadSurf.edgeFactor * 0.16);
          } else if (roadSurf.kind === 'arena' || isInsidePipaoArena(x, z, 18)) {
            const mowStripe = 0.5 + 0.5 * Math.sin(x * 0.22);
            cWork
              .copy(cPipaoArenaTurf)
              .lerp(cPipaoArenaTrim, patch * 0.42 + mowStripe * 0.18);
          } else if (getCaneVegetationAt(x, z).inCane) {
            const rowStripe = 0.5 + 0.5 * Math.sin(z * 1.9);
            cWork.copy(cPipaoCaneFloor).lerp(cPipaoCaneCanopyTint, 0.42 + rowStripe * 0.42);
          } else if (y > 26) {
            cWork.copy(cSerraPeak).lerp(cForestLush, 0.5 + patch * 0.35);
          } else {
            cWork.copy(cRoadPasture).lerp(cRoadPastureAlt, patch * 0.62);
            if (ny < 0.78) {
              cWork.lerp(cRockWarm, (0.78 - ny) * 1.2);
            }
          }
        } else if (z <= 96) {
          if (z < -226 || y > 72 || (z < -180 && ny < 0.72) || (y > 22 && ny < 0.72)) {
            // Pedra Grande towering granite monolith with bold dark vertical rain streaks & mossy ledges
            const streakWave = Math.sin(x * 0.14 + Math.sin(z * 0.04) * 1.5);
            const fineStreak = Math.cos(x * 0.37 + Math.sin(z * 0.07) * 0.9);
            const streakMask = THREE.MathUtils.clamp(0.42 + streakWave * 0.38 + fineStreak * 0.22, 0, 1);
            const strata = THREE.MathUtils.clamp(0.5 + Math.sin(y * 0.08 + x * 0.03) * 0.35, 0, 1);
            cWork.copy(cRockLight).lerp(cRockWarm, strata * 0.52).lerp(cRockDark, streakMask * 0.78);
            if (ny > 0.78) {
              const mossT = THREE.MathUtils.clamp((ny - 0.78) * 4.2, 0, 1);
              cWork.lerp(cForestLush, mossT * 0.78);
            }
          } else if (z < -194 || Math.abs(x) > 84) {
            cWork.copy(cForestLush).lerp(cForestBright, patch * 0.52);
          } else if (z < 52) {
            computeFavelaGroundRgb(x, z, ny, favRgb);
            cWork.setRGB(favRgb[0], favRgb[1], favRgb[2], THREE.SRGBColorSpace);
          } else {
            computeFavelaGroundRgb(x, z, ny, favRgb);
            cWork.setRGB(favRgb[0], favRgb[1], favRgb[2], THREE.SRGBColorSpace).lerp(cFavEarth, 0.25 + patch * 0.18);
          }
        } else if (z <= BAIRRO_Z_END) {
          // Bairro Brasileiro: earth & urban grass yards framed by concrete sidewalks
          const nearMain = Math.abs(x - bairroMainAvenueCenterX(z)) < 18;
          cWork.copy(cBairroGrass).lerp(cPlazaEarth, nearMain ? 0.68 : 0.35 + patch * 0.22);
        } else if (z <= ROAD_Z_END) {
          // Scenic Estrada do Festival: rolling pastures, agricultural crop rows, dirt highway shoulders & distant Serra peaks
          const distRoad = Math.abs(x - scenicRoadCenterX(z));
          const plot = getPlantationPlotAt(x, z);
          if (plot) {
            const stripe = 0.5 + 0.5 * Math.sin((x - plot.centerX) * (Math.PI * 2 / plot.rowSpacing));
            cWork.copy(cCropSoil).lerp(cCropGreen, stripe * 0.68);
          } else if (Math.abs(x) > 165 || y > 44) {
            cWork.copy(cSerraPeak).lerp(cForestLush, 0.45 + patch * 0.35);
            if (ny < 0.72) {
              cWork.lerp(cRockDark, THREE.MathUtils.clamp((0.72 - ny) * 1.6, 0, 0.7));
            }
          } else {
            cWork.copy(cRoadPasture).lerp(cRoadPastureAlt, patch * 0.65);
            if (distRoad < 12) {
              const shoulderT = THREE.MathUtils.clamp((12 - distRoad) / 8, 0, 1);
              cWork.lerp(cRoadDirt, shoulderT * 0.85);
            } else if (ny < 0.76) {
              cWork.lerp(cRockWarm, (0.76 - ny) * 1.4);
            }
          }
        } else if (z <= FESTIVAL_Z_END) {
          // Festival de Pipas plateau: packed warm sandy ground, gravel parking apron & flanking hills
          const inParking =
            x >= FESTIVAL_PARKING_BOUNDS.minX - 4 &&
            x <= FESTIVAL_PARKING_BOUNDS.maxX + 4 &&
            z >= FESTIVAL_PARKING_BOUNDS.minZ - 4 &&
            z <= FESTIVAL_PARKING_BOUNDS.maxZ + 4;
          if (inParking) {
            cWork.copy(cParkingGravel).lerp(cFestivalSand, 0.32 + patch * 0.2);
          } else if (Math.abs(x) > 165 || y > 46) {
            cWork.copy(cSerraPeak).lerp(cForestLush, 0.48 + patch * 0.32);
          } else {
            cWork.copy(cFestivalSand).lerp(cFestivalOchre, patch * 0.55);
            if (Math.abs(x) > 85) {
              const edgeT = THREE.MathUtils.clamp((Math.abs(x) - 85) / 55, 0, 1);
              cWork.lerp(cFestivalGrass, edgeT * 0.72);
            }
          }
        } else {
          // Mata do Festival: rich damp woodland loam & mossy green undergrowth
          cWork.copy(cMataLoam).lerp(cForestLush, 0.45 + patch * 0.4).lerp(cForestBright, patch * 0.22);
        }

        colorArr[i * 3] = cWork.r;
        colorArr[i * 3 + 1] = cWork.g;
        colorArr[i * 3 + 2] = cWork.b;
      }

      if (!colorAttr) {
        colorAttr = new THREE.BufferAttribute(colorArr, 3);
        terrainGeo.setAttribute('color', colorAttr);
      } else {
        colorAttr.needsUpdate = true;
      }
      terrainGeo.computeBoundingBox();
      terrainGeo.computeBoundingSphere();
    }
  }

  private updateWorldZoneProximityVisibility(focusX: number, focusZ: number): void {
    const isEditor = this.phase === 'editor';
    const bandRadius = isEditor ? 1450 : this.activeProfile.bandRadiusM;
    for (let i = 0; i < this.editableBandGroups.length; i++) {
      const band = this.editableBandGroups[i];
      const inRange =
        focusX >= band.xMin - bandRadius &&
        focusX <= band.xMax + bandRadius &&
        focusZ >= band.zMin - bandRadius &&
        focusZ <= band.zMax + bandRadius;
      if (!inRange) {
        band.group.visible = false;
      } else if (!isEditor && band.hasBounds) {
        band.group.visible = this._chunkFrustum.intersectsBox(band.boundsBox);
      } else {
        band.group.visible = true;
      }
    }
    if (this.bikeShopGroup) {
      this.bikeShopGroup.visible =
        this.activeMapId === 'bairro_livre' &&
        focusX < 620 &&
        (isEditor ? focusZ < 1100 : focusZ < 760);
    }
    if (this.bambooShopGroup) {
      this.bambooShopGroup.visible =
        this.activeMapId === 'festival' &&
        focusX < 620 &&
        (isEditor ? focusZ >= FESTIVAL_Z_START - 1250 : focusZ >= FESTIVAL_Z_START - 680);
    }
  }

  private updateWorldCullingForCurrentCamera(focusX: number, focusZ: number): void {
    if (this.isLobbyShowcasePhase(this.phase)) return;
    this.updateCameraFrustum();
    const isEditor = this.phase === 'editor';
    const p = this.activeProfile;
    const pipaoMaxDist = isEditor
      ? 980
      : this.isSoftwareGl
        ? Math.min(280, p.caneMaxDistM)
        : p.caneMaxDistM;
    const pipaoDensity = isEditor
      ? 1.0
      : this.isSoftwareGl
        ? Math.min(0.65, p.caneDensityScale)
        : p.caneDensityScale;

    this.festivalWorld?.update(this.tourTime, focusZ, {
      playerX: focusX,
      maxDistM: isEditor ? 850 : p.worldPropDistM,
      detailScale: isEditor ? 1.0 : p.caneDensityScale,
    });
    this.pipaoWorld?.update(this.tourTime, focusX, focusZ, isEditor, {
      maxDistM: pipaoMaxDist,
      lod0DistM: isEditor ? 190 : p.caneLod0DistM,
      lod1DistM: isEditor ? 420 : p.caneLod1DistM,
      densityScale: pipaoDensity,
      receiveShadow: this.castShadows && p.caneReceiveShadow,
      frustum: isEditor ? null : this._chunkFrustum,
    });
    this.updateWorldZoneProximityVisibility(focusX, focusZ);
  }

  private computeStaticWorldSignature(doc: WorldMapDocument): string {
    const hSig = doc.houses
      .map(
        (h) =>
          `${h.id}:${h.x.toFixed(2)},${h.baseY.toFixed(2)},${h.z.toFixed(2)},${h.width.toFixed(2)},${h.depth.toFixed(2)},${h.height.toFixed(2)},${h.rotationY.toFixed(2)},${h.roofStyle},${h.stories},${h.styleVariant ?? ''},${h.wallColor},${h.trimColor},${h.accentColor},${h.hasWaterTank ? 1 : 0}${h.hasAwning ? 1 : 0}${h.hasBalcony ? 1 : 0}${h.hasGarage ? 1 : 0}${h.hasVeranda ? 1 : 0}`,
      )
      .join(';');
    const tSig = doc.trees
      .map((t) => `${t.id}:${t.x.toFixed(2)},${(t.baseY ?? 0).toFixed(2)},${t.z.toFixed(2)},${t.kind},${t.scale.toFixed(2)},${t.rotationY.toFixed(2)}`)
      .join(';');
    const pSig = doc.poles
      .map((p) => `${p.id}:${p.x.toFixed(2)},${(p.baseY ?? 0).toFixed(2)},${p.z.toFixed(2)},${p.rotationY.toFixed(2)},${p.hasTransformer ? 1 : 0}`)
      .join(';');
    const wSig = doc.wireLinks.map((w) => `${w.id}:${w.fromPoleId}->${w.toPoleId}`).join(';');
    const rSig = [doc.asphaltRoads, doc.dirtRoads, doc.sidewalks]
      .map((list) =>
        list
          .map((r) => `${r.id}:${r.kind},${r.x.toFixed(2)},${(r.baseY ?? 0).toFixed(2)},${r.z.toFixed(2)},${r.width.toFixed(2)},${r.length.toFixed(2)},${r.rotationY.toFixed(2)},${r.followTerrain ? 1 : 0}`)
          .join(';'),
      )
      .join('|');
    const wallSig = doc.walls
      .map((w) => `${w.id}:${w.x.toFixed(2)},${(w.baseY ?? 0).toFixed(2)},${w.z.toFixed(2)},${w.length.toFixed(2)},${w.height.toFixed(2)},${w.rotationY.toFixed(2)},${w.style},${w.color},${w.hasGate ? 1 : 0}`)
      .join(';');
    const propSig = doc.props
      .map((p) => `${p.id}:${p.kind},${p.x.toFixed(2)},${(p.baseY ?? 0).toFixed(2)},${p.z.toFixed(2)},${p.rotationY.toFixed(2)},${p.scale.toFixed(2)},${p.color ?? ''}`)
      .join(';');
    const tmSig = doc.terrainMods
      .map((m) => `${m.id}:${m.kind},${m.x.toFixed(1)},${m.z.toFixed(1)},${m.radius.toFixed(1)},${m.heightDelta.toFixed(1)},${(m.targetY ?? 0).toFixed(1)}`)
      .join(';');
    return `${hSig}#${tSig}#${pSig}#${wSig}#${rSig}#${wallSig}#${propSig}#${tmSig}`;
  }

  private syncEditorNpcsLayer(): void {
    const npcGroup = this.editorNpcsGroup;
    if (!npcGroup) return;
    if (this.phase !== 'editor') {
      npcGroup.visible = false;
      return;
    }
    const doc = this.worldData.mapDoc;
    const nextSig = this.computeNpcPlacementSignature(doc);
    const expectedBots = doc.bots?.length ?? 0;
    const expectedXep = doc.xepeiros?.length ?? 0;
    const expectedCols = doc.collectorBots?.length ?? 0;
    if (
      nextSig === this.editorNpcSig &&
      this.manualBotActors.length === expectedBots &&
      this.manualXepeiroActors.length === expectedXep &&
      this.manualCollectorActors.length === expectedCols
    ) {
      npcGroup.visible = true;
      return;
    }

    while (npcGroup.children.length > 0) {
      npcGroup.remove(npcGroup.children[0]);
    }
    this.editorNpcDisposables.forEach((d) => d.dispose());
    this.editorNpcDisposables = [];
    this.manualBotActors = [];
    this.manualXepeiroActors = [];
    this.manualCollectorActors = [];

    for (const botSpec of doc.bots ?? []) {
      const actor = buildManualBotActor(botSpec, { castShadow: this.castShadows });
      actor.group.position.set(
        botSpec.x,
        botSpec.baseY ?? surfaceHeightAt(botSpec.x, botSpec.z),
        botSpec.z,
      );
      actor.group.rotation.y = botSpec.rotationY;
      npcGroup.add(actor.group);
      this.manualBotActors.push(actor);
      this.editorNpcDisposables.push(actor);
    }

    for (const xpSpec of doc.xepeiros ?? []) {
      const actor = buildManualXepeiroActor(xpSpec, { castShadow: this.castShadows });
      actor.group.position.set(
        xpSpec.x,
        xpSpec.baseY ?? surfaceHeightAt(xpSpec.x, xpSpec.z),
        xpSpec.z,
      );
      actor.group.rotation.y = xpSpec.rotationY;
      npcGroup.add(actor.group);
      this.manualXepeiroActors.push(actor);
      this.editorNpcDisposables.push(actor);
    }

    for (const colSpec of doc.collectorBots ?? []) {
      const actor = buildManualCollectorBotPreview(colSpec, { isPreview: false });
      actor.group.position.set(
        colSpec.x,
        colSpec.baseY ?? surfaceHeightAt(colSpec.x, colSpec.z),
        colSpec.z,
      );
      actor.group.rotation.y = colSpec.rotationY;
      npcGroup.add(actor.group);
      this.manualCollectorActors.push(actor);
      this.editorNpcDisposables.push(actor);
    }

    this.editorNpcSig = nextSig;
    npcGroup.visible = true;
  }

  private rebuildEditableWorldLayers(forceStatic = false): void {
    const group = this.editableWorldGroup;
    const res = this.sharedRes;
    if (!group || !res) return;

    const doc = this.worldData.mapDoc;
    const nextStaticSig = this.computeStaticWorldSignature(doc);

    if (forceStatic || nextStaticSig !== this.editableStaticSig) {
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
      this.editableDisposables.forEach((d) => d.dispose());
      this.editableDisposables = [];
      this.editableBandGroups = [];
      this.editableFoliageMeshes = [];
      this.editableMicroDetailMeshes = [];
      this.editableStaticSig = nextStaticSig;

    // 2D spatial band chunking keeps distant open-world regions (Morro..Mata & Estrada do Canavial..Pipão Rabioludo) hidden until nearby
    const bandDefs: Array<{ xMin: number; xMax: number; zMin: number; zMax: number }> = [
      { xMin: -600, xMax: 520, zMin: -600, zMax: 110 },
      { xMin: -600, xMax: 520, zMin: 110, zMax: 610 },
      { xMin: -600, xMax: 520, zMin: 610, zMax: 1640 },
      { xMin: -600, xMax: 520, zMin: 1640, zMax: 2660 },
      { xMin: -600, xMax: 520, zMin: 2660, zMax: 3160 },
      { xMin: -600, xMax: 520, zMin: 3160, zMax: 4100 },
      { xMin: 520, xMax: 1120, zMin: 1200, zMax: 2450 },
      { xMin: 1120, xMax: 1620, zMin: 1350, zMax: 2950 },
      { xMin: 1620, xMax: 2150, zMin: 1350, zMax: 2950 },
      { xMin: 2150, xMax: 3000, zMin: 1350, zMax: 2950 },
      // Morros e Estrada de Terra bands (X: 1060..4300, Z: -1150..880) — 5 spatial X-bands for smooth culling
      { xMin: 1060, xMax: 1680, zMin: -1150, zMax: 880 },
      { xMin: 1680, xMax: 2300, zMin: -1150, zMax: 880 },
      { xMin: 2300, xMax: 2940, zMin: -1150, zMax: 880 },
      { xMin: 2940, xMax: 3580, zMin: -1150, zMax: 880 },
      { xMin: 3580, xMax: 4300, zMin: -1150, zMax: 880 },
    ];
    const bandCount = bandDefs.length;
    const bandIndexForPos = (x: number, z: number): number => {
      if (x >= 1060 && z < 880) {
        if (x > 3580) return 14;
        if (x > 2940) return 13;
        if (x > 2300) return 12;
        if (x > 1680) return 11;
        return 10;
      }
      if (x > 2150) return 9;
      if (x > 1620) return 8;
      if (x > 1120) return 7;
      if (x > 520) return 6;
      for (let i = 0; i < 6; i++) {
        if (z < bandDefs[i].zMax || i === 5) return i;
      }
      return 5;
    };

    const asphaltByBand = bandDefs.map(() => [] as typeof doc.asphaltRoads);
    const dirtByBand = bandDefs.map(() => [] as typeof doc.dirtRoads);
    const sidewalksByBand = bandDefs.map(() => [] as typeof doc.sidewalks);
    const housesByBand = bandDefs.map(() => [] as typeof doc.houses);
    const wallsByBand = bandDefs.map(() => [] as typeof doc.walls);
    const treesByBand = bandDefs.map(() => [] as typeof doc.trees);
    const polesByBand = bandDefs.map(() => [] as typeof doc.poles);
    const propsByBand = bandDefs.map(() => [] as typeof doc.props);
    const wireVertsByBand = bandDefs.map(() => [] as number[]);
    const wireSpansByBand = bandDefs.map(() => [] as PowerWireSpan[]);

    for (const r of doc.asphaltRoads) asphaltByBand[bandIndexForPos(r.x, r.z)].push(r);
    for (const r of doc.dirtRoads) dirtByBand[bandIndexForPos(r.x, r.z)].push(r);
    for (const r of doc.sidewalks) sidewalksByBand[bandIndexForPos(r.x, r.z)].push(r);
    for (const h of doc.houses) housesByBand[bandIndexForPos(h.x, h.z)].push(h);
    for (const w of doc.walls) wallsByBand[bandIndexForPos(w.x, w.z)].push(w);
    for (const t of doc.trees) treesByBand[bandIndexForPos(t.x, t.z)].push(t);
    for (const p of doc.poles) polesByBand[bandIndexForPos(p.x, p.z)].push(p);
    for (const pr of doc.props) propsByBand[bandIndexForPos(pr.x, pr.z)].push(pr);

    // Build global powerWireSpans (for kite line collision across full world) and partition visuals per band
    const poleMap = new Map<string, { x: number; y: number; z: number; rotY: number }>();
    for (const p of doc.poles) {
      poleMap.set(p.id, {
        x: p.x,
        y: surfaceHeightAt(p.x, p.z),
        z: p.z,
        rotY: p.rotationY,
      });
    }

    const wireMat = new THREE.LineBasicMaterial({ color: 0x262b33 });
    this.editableDisposables.push(wireMat);
    this.powerWireSpans = [];

    for (const link of doc.wireLinks) {
      const posA = poleMap.get(link.fromPoleId);
      const posB = poleMap.get(link.toPoleId);
      if (!posA || !posB) continue;
      if (Math.hypot(posB.x - posA.x, posB.y - posA.y, posB.z - posA.z) > 75) continue;

      const bandIdx = bandIndexForPos((posA.x + posB.x) * 0.5, (posA.z + posB.z) * 0.5);
      const axDir = Math.cos(posA.rotY);
      const azDir = -Math.sin(posA.rotY);
      const bxDir = Math.cos(posB.rotY);
      const bzDir = -Math.sin(posB.rotY);
      const signB = axDir * bxDir + azDir * bzDir >= 0 ? 1 : -1;

      [-0.58, 0.58].forEach((offset) => {
        const start = new THREE.Vector3(
          posA.x + axDir * offset,
          posA.y + 8.22,
          posA.z + azDir * offset,
        );
        const end = new THREE.Vector3(
          posB.x + bxDir * offset * signB,
          posB.y + 8.22,
          posB.z + bzDir * offset * signB,
        );
        const mid = start.clone().lerp(end, 0.5);
        mid.y -= 0.52 + Math.abs(offset) * 0.1;
        const span: PowerWireSpan = {
          ax: start.x,
          ay: start.y,
          az: start.z,
          mx: mid.x,
          my: mid.y,
          mz: mid.z,
          bx: end.x,
          by: end.y,
          bz: end.z,
        };
        this.powerWireSpans.push(span);
        wireSpansByBand[bandIdx].push(span);

        const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
        const pts = curve.getPoints(10);
        const bVerts = wireVertsByBand[bandIdx];
        for (let k = 0; k < pts.length - 1; k++) {
          bVerts.push(
            pts[k].x,
            pts[k].y,
            pts[k].z,
            pts[k + 1].x,
            pts[k + 1].y,
            pts[k + 1].z,
          );
        }
      });
    }

    for (let b = 0; b < bandCount; b++) {
      const def = bandDefs[b];
      const bandGroup = new THREE.Group();
      bandGroup.name = `editable-band-${b}`;
      group.add(bandGroup);

      if (
        asphaltByBand[b].length > 0 ||
        dirtByBand[b].length > 0 ||
        sidewalksByBand[b].length > 0
      ) {
        const roadLayer = buildRoadSegmentsLayer(
          asphaltByBand[b],
          dirtByBand[b],
          sidewalksByBand[b],
          res,
          this.activeMapId,
        );
        bandGroup.add(roadLayer.group);
        this.editableDisposables.push(roadLayer);
      }

      if (housesByBand[b].length > 0) {
        const housesLayer = buildInstancedNeighborhoodHouses(
          housesByBand[b],
          res,
          this.castShadows,
        );
        bandGroup.add(housesLayer.group);
        this.editableDisposables.push(housesLayer);
      }

      if (wallsByBand[b].length > 0) {
        const wallsLayer = buildInstancedWalls(wallsByBand[b], res, this.castShadows);
        bandGroup.add(wallsLayer.group);
        this.editableDisposables.push(wallsLayer);
      }

      if (treesByBand[b].length > 0) {
        const treesLayer = buildInstancedTrees(treesByBand[b], res, this.castShadows);
        bandGroup.add(treesLayer.group);
        this.editableDisposables.push(treesLayer);
      }

      if (polesByBand[b].length > 0) {
        const polesLayer = buildInstancedUtilityPoles(polesByBand[b], res, this.castShadows);
        bandGroup.add(polesLayer.group);
        this.editableDisposables.push(polesLayer);
      }

      if (wireVertsByBand[b].length > 0) {
        const wireGeo = new THREE.BufferGeometry();
        wireGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(wireVertsByBand[b], 3),
        );
        const wireLines = new THREE.LineSegments(wireGeo, wireMat);
        bandGroup.add(wireLines);
        this.editableDisposables.push(wireGeo);
      }

      if (
        this.activeMapId !== 'morros_estrada' &&
        (wireSpansByBand[b].length > 0 || polesByBand[b].length > 0)
      ) {
        const wireDecorLayer = buildWireKiteDecorationsLayer(
          wireSpansByBand[b],
          polesByBand[b],
          { maxAnisotropy: this.maxAnisotropy, castShadows: this.castShadows },
        );
        bandGroup.add(wireDecorLayer.group);
        this.editableDisposables.push(wireDecorLayer);
      }

      if (propsByBand[b].length > 0) {
        const propsLayer = buildWorldProps(
          propsByBand[b],
          res,
          this.castShadows,
          this.activeMapId,
        );
        bandGroup.add(propsLayer.group);
        this.editableDisposables.push(propsLayer);
      }

      if (b === 0 && this.activeMapId === 'bairro_livre') {
        const laddersLayer = buildWoodenLadders(WOODEN_LADDERS, res, this.castShadows);
        bandGroup.add(laddersLayer.group);
        this.editableDisposables.push(laddersLayer);
      }

      bandGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.userData?.isFoliageShadowCaster) {
            const allowFoliageShadow =
              this.castShadows && this.activeProfile.foliageShadowEnabled;
            mesh.castShadow = allowFoliageShadow;
            mesh.receiveShadow = allowFoliageShadow;
            this.editableFoliageMeshes.push(mesh);
          } else if (mesh.userData?.isHouseMicroDetail) {
            mesh.visible = this.activeProfile.houseMicroDetails;
            this.editableMicroDetailMeshes.push(mesh);
          }
        }
      });

      const boundsBox = new THREE.Box3().setFromObject(bandGroup);
      const hasBounds = !boundsBox.isEmpty();
      this.editableBandGroups.push({
        group: bandGroup,
        xMin: def.xMin,
        xMax: def.xMax,
        zMin: def.zMin,
        zMax: def.zMax,
        boundsBox,
        hasBounds,
      });
    }
    }

    // Rebuild real-model decorative snagged kites anchored live to poles, wires, and trees
    if (this.decorativeKitesManager) {
      this.scene.remove(this.decorativeKitesManager.root);
      this.decorativeKitesManager.dispose();
      this.decorativeKitesManager = null;
    }
    if (this.activeMapId === 'morros_estrada') {
      const specs = doc.decorativeKites ?? [];
      if (specs.length > 0) {
        this.decorativeKitesManager = new DecorativeSnaggedKitesManager(
          specs,
          doc.poles,
          doc.wireLinks,
          doc.trees,
          surfaceHeightAt,
          {
            maxAnisotropy: this.maxAnisotropy,
            castShadows: this.castShadows,
            isSoftwareGl: this.isSoftwareGl,
          },
        );
        this.decorativeKitesManager.root.visible = !this.isLobbyShowcasePhase(this.phase);
        this.scene.add(this.decorativeKitesManager.root);
      }
    }

    this.rebuildObstacleSnagIndex();

    // Static editor actors when in F10 Editor; live autonomous kite-flying & chasing NPCs during gameplay/title
    if (this.phase === 'editor') {
      this.syncEditorNpcsLayer();
      this.disposeLiveNpcManagers();
    } else if (this.phase !== 'map_loading' && !this.isLobbyShowcasePhase(this.phase)) {
      if (this.editorNpcsGroup) {
        this.editorNpcsGroup.visible = false;
      }
      this.syncLiveNpcManagers(false);
    }

    const focusX = this.phase === 'editor' ? this.editorCam.x : this.player.x;
    const focusZ = this.phase === 'editor' ? this.editorCam.z : this.player.z;
    this.updateWorldZoneProximityVisibility(focusX, focusZ);
    if (this.isLobbyShowcasePhase(this.phase)) {
      this.syncShowcaseVisibilityAndSky();
    }
  }

  private rebuildObstacleSnagIndex(): void {
    const doc = this.worldData.mapDoc;
    const extraSolidBoxes: ObstacleExtraBoxInput[] = [];

    if (this.activeMapId === 'bairro_livre') {
      // Mercearia & Pipas do Seu Zé (walls, shelves, counter + upper floor, roof slab, roof water tank, awning)
      for (const b of getShopColliders()) {
        extraSolidBoxes.push({
          id: b.id,
          minX: b.minX,
          maxX: b.maxX,
          minZ: b.minZ,
          maxZ: b.maxZ,
          minY: b.minY,
          maxY: b.maxY,
          partLabel: 'Loja de Pipas',
        });
      }
      const ks = KITE_SHOP_BOUNDS;
      const ksCx = (ks.minX + ks.maxX) * 0.5;
      const ksCz = (ks.minZ + ks.maxZ) * 0.5;
      const ksWx = ks.maxX - ks.minX;
      const ksDz = ks.maxZ - ks.minZ;
      const ksRoofY = ks.ceilingY + 0.26 + 3.6;
      extraSolidBoxes.push(
        {
          id: 'kiteshop-upper-body',
          minX: ks.minX - 0.1,
          maxX: ks.maxX + 0.1,
          minZ: ks.minZ - 0.1,
          maxZ: ks.maxZ + 0.1,
          minY: ks.ceilingY,
          maxY: ksRoofY,
          partLabel: 'Loja de Pipas (2º Piso)',
        },
        {
          id: 'kiteshop-top-slab',
          minX: ksCx - (ksWx + 0.36) * 0.5,
          maxX: ksCx + (ksWx + 0.36) * 0.5,
          minZ: ksCz - (ksDz + 0.36) * 0.5,
          maxZ: ksCz + (ksDz + 0.36) * 0.5,
          minY: ksRoofY,
          maxY: ksRoofY + 0.22,
          partLabel: 'Laje da Loja de Pipas',
        },
        {
          id: 'kiteshop-roof-tank',
          minX: ksCx - 1.4 - 0.65,
          maxX: ksCx - 1.4 + 0.65,
          minZ: ksCz - 1.6 - 0.65,
          maxZ: ksCz - 1.6 + 0.65,
          minY: ksRoofY + 0.22,
          maxY: ksRoofY + 1.45,
          partLabel: "Caixa d'Água (Loja de Pipas)",
        },
        {
          id: 'kiteshop-awning',
          minX: ks.maxX - 0.08,
          maxX: ks.maxX + 1.38,
          minZ: ksCz - ksDz * 0.39,
          maxZ: ksCz + ksDz * 0.39,
          minY: ks.baseY + 2.95,
          maxY: ks.baseY + 3.38,
          partLabel: 'Toldo da Loja',
        },
      );

      // Bicicletaria (walls, stands, counter + roof slab + front awning)
      for (const b of getBikeShopColliders()) {
        extraSolidBoxes.push({
          id: b.id,
          minX: b.minX,
          maxX: b.maxX,
          minZ: b.minZ,
          maxZ: b.maxZ,
          minY: b.minY,
          maxY: b.maxY,
          partLabel: 'Bicicletaria',
        });
      }
      const bs = BIKE_SHOP_BOUNDS;
      const bsCx = (bs.minX + bs.maxX) * 0.5;
      const bsCz = (bs.minZ + bs.maxZ) * 0.5;
      const bsW = bs.maxX - bs.minX;
      const bsD = bs.maxZ - bs.minZ;
      extraSolidBoxes.push(
        {
          id: 'bikeshop-roof-slab',
          minX: bsCx - (bsW + 0.5) * 0.5,
          maxX: bsCx + (bsW + 0.5) * 0.5,
          minZ: bsCz - 0.1 - (bsD + 0.7) * 0.5,
          maxZ: bsCz - 0.1 + (bsD + 0.7) * 0.5,
          minY: bs.ceilingY,
          maxY: bs.ceilingY + 0.35,
          partLabel: 'Telhado da Bicicletaria',
        },
        {
          id: 'bikeshop-awning',
          minX: bs.minX - 0.1,
          maxX: bs.maxX + 0.1,
          minZ: bs.minZ - 1.38,
          maxZ: bs.minZ + 0.08,
          minY: bs.baseY + 2.92,
          maxY: bs.baseY + 3.24,
          partLabel: 'Toldo da Bicicletaria',
        },
      );
    } else if (this.activeMapId === 'festival') {
      // Barraca de Bambu (counter, pole rack + slanted thatch roof + signboard)
      for (const b of getBambooShopColliders().boxes) {
        extraSolidBoxes.push({
          id: b.id,
          minX: b.minX,
          maxX: b.maxX,
          minZ: b.minZ,
          maxZ: b.maxZ,
          minY: b.minY,
          maxY: b.maxY,
          partLabel: 'Barraca de Bambu',
        });
      }
      const bb = BAMBOO_SHOP_BOUNDS;
      extraSolidBoxes.push(
        {
          id: 'bambooshop-roof',
          minX: bb.centerX - 3.3,
          maxX: bb.centerX + 3.3,
          minZ: bb.centerZ - 2.0,
          maxZ: bb.centerZ + 1.9,
          minY: bb.baseY + 2.25,
          maxY: bb.baseY + 2.95,
          partLabel: 'Telhado da Barraca de Bambu',
        },
        {
          id: 'bambooshop-sign',
          minX: bb.centerX - 1.94,
          maxX: bb.centerX + 1.94,
          minZ: bb.centerZ - 1.72,
          maxZ: bb.centerZ - 1.56,
          minY: bb.baseY + 2.98,
          maxY: bb.baseY + 3.98,
          partLabel: 'Placa Barraca de Bambu',
        },
      );

      // 12 Festival vendor tents (canopies, tables, corner poles)
      for (const t of FESTIVAL_TENT_LAYOUTS) {
        const gy = terrainHeightAt(t.x, t.z);
        const cosR = Math.cos(t.rot);
        const sinR = Math.sin(t.rot);
        extraSolidBoxes.push(
          {
            id: `${t.id}-canopy`,
            minX: t.x - 2.02,
            maxX: t.x + 2.02,
            minZ: t.z - 2.02,
            maxZ: t.z + 2.02,
            minY: gy + 2.36,
            maxY: gy + 3.28,
            rotationY: t.rot,
            partLabel: 'Tenda do Festival',
          },
          {
            id: `${t.id}-table`,
            minX: t.x - 1.15,
            maxX: t.x + 1.15,
            minZ: t.z - 0.46,
            maxZ: t.z + 0.46,
            minY: gy,
            maxY: gy + 0.8,
            rotationY: t.rot,
            partLabel: 'Mesa de Barraca',
          },
        );
        for (const [lx, lz] of [
          [-1.8, -1.8],
          [1.8, -1.8],
          [-1.8, 1.8],
          [1.8, 1.8],
        ] as const) {
          const wx = t.x + lx * cosR + lz * sinR;
          const wz = t.z - lx * sinR + lz * cosR;
          extraSolidBoxes.push({
            id: `${t.id}-leg-${lx}-${lz}`,
            minX: wx - 0.08,
            maxX: wx + 0.08,
            minZ: wz - 0.08,
            maxZ: wz + 0.08,
            minY: gy,
            maxY: gy + 2.5,
            partLabel: 'Poste de Tenda',
          });
        }
      }

      // 4 Festival banner support posts
      const bannerPosts: Array<[number, number]> = [
        [-38, FESTIVAL_Z_START + 102],
        [38, FESTIVAL_Z_START + 102],
        [-38, BAMBOO_SHOP_ANCHOR.z - 28],
        [24, BAMBOO_SHOP_ANCHOR.z - 22],
      ];
      for (let i = 0; i < bannerPosts.length; i++) {
        const [px, pz] = bannerPosts[i];
        const py = terrainHeightAt(px, pz);
        extraSolidBoxes.push({
          id: `festival-banner-post-${i}`,
          minX: px - 0.1,
          maxX: px + 0.1,
          minZ: pz - 0.1,
          maxZ: pz + 0.1,
          minY: py,
          maxY: py + 4.4,
          partLabel: 'Poste de Bandeirolas',
        });
      }
    }

    this.obstacleIndex = new WorldObstacleSnagIndex({
      houses: doc.houses,
      poles: doc.poles,
      walls: doc.walls,
      trees: doc.trees,
      props: doc.props,
      powerWireSpans: this.powerWireSpans,
      extraSolidBoxes,
      groundHeightFn: surfaceHeightAt,
    });
    this.botManager?.setWorldObstacleIndex(this.obstacleIndex);
  }

  private computeNpcPlacementSignature(doc: WorldMapDocument): string {
    const bots = (doc.bots ?? []).map(
      (b) =>
        `${b.id}:${b.x.toFixed(2)},${(b.baseY ?? 0).toFixed(2)},${b.z.toFixed(2)},${b.rotationY.toFixed(2)},${b.personality ?? ''},${b.combatIntensity ?? ''},${b.modelId},${b.targetLineLength ?? ''},${b.carretilhaVariantId ?? ''},${b.randomModel ?? ''},${b.randomCustomization ?? ''},${b.randomRods ?? ''},${b.randomPattern ?? ''},${b.randomColors ?? ''},${b.randomRabiola ?? ''},${b.fixedPatternId ?? ''},${b.fixedPaletteId ?? ''},${b.fixedRodFinish ?? ''},${b.fixedRabiolaMeters ?? ''},${b.kiteScale ?? ''},${b.lineId ?? ''},${(b.rabiolaPalette ?? []).join('/')},${b.customization?.silkBaseColor ?? ''}`,
    );
    const xps = (doc.xepeiros ?? []).map(
      (x) =>
        `${x.id}:${x.x.toFixed(2)},${(x.baseY ?? 0).toFixed(2)},${x.z.toFixed(2)},${x.rotationY.toFixed(2)},${x.transport},${x.role ?? ''},${x.modelId ?? ''},${x.targetLineLength ?? ''}`,
    );
    const cols = (doc.collectorBots ?? []).map(
      (c) =>
        `${c.id}:${c.x.toFixed(2)},${(c.baseY ?? 0).toFixed(2)},${c.z.toFixed(2)},${c.rotationY.toFixed(2)},${c.vehicleKind},${c.vehicleColorHex},${c.marimbaSpecId ?? ''},${c.marimbaColorId ?? ''},${c.shirtHex},${c.capHex}`,
    );
    return `${bots.join(';')}||${xps.join(';')}||${cols.join(';')}`;
  }

  private disposeLiveNpcManagers(): void {
    this.botManager?.dispose();
    this.botManager = null;
    this.hunterManager?.dispose();
    this.hunterManager = null;
    this.collectorManager?.dispose();
    this.collectorManager = null;
    this.npcPlacementSig = '';
    this.latestPlayerLinePin = null;
    this.latestPlayerLinePins = [];
    this.latestPlayerRabiolaPin = null;
    this.latestCruzoResult = null;
    this.latestRabiolaSnagResult = null;
    this.latestMultiCruzoCount = 0;
    this.latestMultiAparoCount = 0;
    this.latestAparoSlicePct = 0;
    this.nearbyCutKiteName = null;
    this.nearbyGrabbableLineKiteName = null;
  }

  private bindMultiplayerListeners(): void {
    this.mpUnsubscribes.push(
      multiplayerClient.onSnapshot((snap) => {
        if (!this.isMultiplayerSession || !this.remotePlayerManager) return;
        this.remotePlayerManager.applyServerSnapshot(
          this.localMultiplayerId,
          snap.players,
          snap.cruzos,
          snap.cutKites,
        );
      }),
      multiplayerClient.onKiteCut((ev) => {
        this.handleServerKiteCut(ev);
      }),
      multiplayerClient.onVoadaClaimed((ev) => {
        this.handleServerVoadaClaimed(ev);
      }),
      multiplayerClient.onEconomySync((inv) => {
        if (this.isMultiplayerSession) {
          this.applyAuthoritativeInventory(inv);
        }
      }),
    );
  }

  public setMultiplayerMode(
    enabled: boolean,
    localPlayerId: string | null,
    serverInventory?: InventoryState | null,
  ): void {
    this.isMultiplayerSession = enabled;
    this.localMultiplayerId = enabled ? localPlayerId : null;
    this.mpSendAccumulator = 0;
    this.mpLastCruzoTargetName = null;
    this.mpLastCruzoPct = 0;
    this.mpAparoCooldown = 0;

    if (enabled) {
      this.disposeLiveNpcManagers();
      if (!this.remotePlayerManager) {
        this.remotePlayerManager = new RemotePlayerWorldManager(
          this.scene,
          this.maxAnisotropy,
          this.castShadows,
        );
      } else {
        this.remotePlayerManager.clearAll();
      }
      if (serverInventory) {
        this.applyAuthoritativeInventory(serverInventory);
      }
    } else {
      this.remotePlayerManager?.dispose();
      this.remotePlayerManager = null;
      this.applyAuthoritativeInventory(loadSavedInventory());
      if (this.activeMapLoaded === this.activeMapId && this.phase === 'playing') {
        this.syncLiveNpcManagers(false);
      }
    }
    this.pushHudSnapshot(true);
  }

  private persistActiveInventory(): void {
    if (!this.isMultiplayerSession) {
      saveInventoryToStorage(this.inventoryState);
    }
  }

  private dispatchOnlineEconomy(action: EconomyActionPayload): void {
    if (!this.isMultiplayerSession) return;
    void multiplayerClient.performEconomyAction(this.activeMapId, action).then((res) => {
      if (!res.ok && res.error) {
        this.setKiteHint(res.error, 2.8);
      }
      if (res.inventory) {
        this.applyAuthoritativeInventory(res.inventory);
      }
    });
  }

  public applyAuthoritativeInventory(nextInv: InventoryState): void {
    this.inventoryState = cloneInventoryState(nextInv);
    this.syncEquippedGearVisuals();
    const eq = getEquippedKite(this.inventoryState);
    if (eq && !this.recoveredVoada) {
      this.rebuildKiteMeshFromConfig(eq.customization, 2.2);
      this.syncPlayerRabiolaFromInventory();
    } else if (!eq && this.kitePhysics.mode === 'flying' && !this.recoveredVoada) {
      this.kitePhysics.mode = 'stowed';
    }
    this.syncPlayerBackKiteVisual();
    this.syncKiteVisuals(0.016, false);
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  private handleServerKiteCut(event: ServerKiteCutEvent): void {
    if (!this.isMultiplayerSession) return;
    if (event.loserId === this.localMultiplayerId && event.reason === 'cruzo') {
      this.audio.playLineCut();
      this.detachPlayerKiteToVoada(
        event.cutParamLoser,
        event.winnerName
          ? `Sua pipa foi cortada por ${event.winnerName}!`
          : 'Linha cortada no cruzo! Recolhendo linha...',
        { skipServerSelfLose: true },
      );
      return;
    }
    if (event.winnerId && event.winnerId === this.localMultiplayerId) {
      this.audio.playLineCut();
      this.cutRewardBannerCoins = event.rewardCoins;
      this.cutRewardBannerText = `Você cortou ${event.loserName}! (${event.kiteName})`;
      this.cutRewardBannerTimer = 4.0;
      this.setKiteHint(
        `Você cortou ${event.loserName}! + R$ ${event.rewardCoins}`,
        3.4,
      );
      this.pushHudSnapshot(true);
    }
  }

  private handleServerVoadaClaimed(ev: {
    cutId: string;
    claimedByPlayerId: string;
    claimedByPlayerName: string;
    method: 'aparo' | 'ground' | 'marimba' | 'hand_line';
  }): void {
    this.remotePlayerManager?.handleVoadaClaimed(ev.cutId);
    if (!this.isMultiplayerSession) return;
    if (ev.claimedByPlayerId === this.localMultiplayerId) {
      this.collectedCutIdsGuard.add(ev.cutId);
      this.audio.playKiteCollect();
      this.setKiteHint(
        ev.method === 'aparo'
          ? 'Aparo perfeito! Pipa capturada para seu inventário!'
          : 'Pipa voada recuperada e salva no inventário!',
        3.0,
      );
      this.pushHudSnapshot(true);
    }
  }

  private syncLiveNpcManagers(forceRebuild = false): void {
    if (this.phase === 'editor' || this.isMultiplayerSession) {
      this.disposeLiveNpcManagers();
      return;
    }
    const doc = this.worldData.mapDoc;
    const nextSig = this.computeNpcPlacementSignature(doc);
    const globalIntensity = doc.botCombatIntensity
      ? normalizeBotCombatIntensity(doc.botCombatIntensity)
      : null;
    if (
      !forceRebuild &&
      this.botManager &&
      this.hunterManager &&
      nextSig === this.npcPlacementSig
    ) {
      this.botManager.setWorldTrees(doc.trees);
      this.botManager.setWorldPowerWires(this.powerWireSpans);
      this.botManager.setWorldObstacleIndex(this.obstacleIndex);
      this.botManager.setCombatIntensity(globalIntensity);
      return;
    }
    this.disposeLiveNpcManagers();
    this.npcPlacementSig = nextSig;
    this.botManager = new KiteBotWorldManager(
      this.scene,
      this.maxAnisotropy,
      this.castShadows,
      {
        manualPlacements: doc.bots ?? [],
        trees: doc.trees,
        powerWireSpans: this.powerWireSpans,
        obstacleIndex: this.obstacleIndex,
      },
    );
    this.botManager.setCombatIntensity(globalIntensity);
    this.botManager.prewarmShaders((obj) => {
      this.renderer.compile(obj, this.camera, this.scene);
    });
    this.hunterManager = new KiteHunterWorldManager(
      this.scene,
      this.castShadows,
      {
        manualPlacements: doc.xepeiros ?? [],
        maxAnisotropy: this.maxAnisotropy,
      },
    );
    const manualCollectors = doc.collectorBots ?? [];
    if (manualCollectors.length > 0) {
      this.collectorManager = new CanavialCollectorBotManager(
        this.scene,
        manualCollectors,
        surfaceHeightAt,
        this.castShadows,
      );
    }
  }

  private async loadSavedWorldFromServer(): Promise<void> {
    try {
      this.callbacks.onInitProgress?.(86, 'Carregando dados dos mapas...');
      const resp = await fetch('/api/map');
      if (this.disposed) return;
      if (resp.ok) {
        const data = (await resp.json()) as {
          map?: unknown;
          source?: string;
        };
        const validated = data.map ? validateWorldMapDocument(data.map) : null;
        if (validated) {
          const freshDefaults = buildDefaultWorldMap();
          const upgraded = ensureMorrosMapSeeded(
            upgradeLegacyPipaoMapEntries(validated, freshDefaults),
            freshDefaults,
          );
          saveWorldMapLocalCache(upgraded);
          this.loadFullWorldMapDocument(upgraded);
          this.callbacks.onInitProgress?.(100, 'Tudo pronto para entrar no lobby!');
          return;
        }
      }
    } catch {
      // Offline / network fallback to local cache below
    }
    if (this.disposed) return;
    const cached = loadWorldMapLocalCache();
    if (cached) {
      const freshDefaults = buildDefaultWorldMap();
      const upgraded = ensureMorrosMapSeeded(
        upgradeLegacyPipaoMapEntries(cached, freshDefaults),
        freshDefaults,
      );
      this.loadFullWorldMapDocument(upgraded);
    }
    this.callbacks.onInitProgress?.(100, 'Tudo pronto para entrar no lobby!');
  }

  public setAdminAuthorized(authorized: boolean): void {
    this.adminAuthorized = authorized;
  }

  public getWorldMapDocument(): WorldMapDocument {
    return cloneWorldMapDocument(this.worldData.mapDoc);
  }

  public getFullWorldMapDocument(): WorldMapDocument {
    return mergeMapEditsIntoFullDocument(
      this.fullWorldDoc,
      this.worldData.mapDoc,
      this.activeMapId,
    );
  }

  public updateWorldMapSavedAt(savedAt: string): void {
    this.fullWorldDoc.savedAt = savedAt;
    this.worldData.mapDoc.savedAt = savedAt;
  }

  public loadFullWorldMapDocument(fullDoc: WorldMapDocument): void {
    this.fullWorldDoc = cloneWorldMapDocument(fullDoc);
    if (this.mapLoadInProgress) {
      return;
    }
    if (this.activeMapLoaded !== null) {
      this.applyScopedDocToLoadedScene(
        filterWorldMapForMap(this.fullWorldDoc, this.activeMapLoaded),
        true,
      );
    } else {
      const scoped = filterWorldMapForMap(this.fullWorldDoc, this.activeMapId);
      setActiveWorldMap(scoped);
      this.worldData = {
        ...this.worldData,
        mapDoc: scoped,
      };
    }
  }

  public applyWorldMapDocument(
    nextDoc: WorldMapDocument,
    rebuildTerrain = true,
  ): void {
    const cloned = cloneWorldMapDocument(nextDoc);
    this.fullWorldDoc = mergeMapEditsIntoFullDocument(
      this.fullWorldDoc,
      cloned,
      this.activeMapId,
    );
    const scoped = filterWorldMapForMap(this.fullWorldDoc, this.activeMapId);
    this.applyScopedDocToLoadedScene(scoped, rebuildTerrain);
  }

  private applyScopedDocToLoadedScene(
    cloned: WorldMapDocument,
    rebuildTerrain = true,
  ): void {
    setActiveWorldMap(cloned);
    const nextStaticSig = this.computeStaticWorldSignature(cloned);
    const staticChanged = rebuildTerrain || nextStaticSig !== this.editableStaticSig;

    if (staticChanged) {
      const { boxColliders, cylinderColliders } = buildCollidersFromWorldMap(
        cloned,
        this.activeMapId,
      );
      this.worldData = {
        mapDoc: cloned,
        houses: cloned.houses,
        trees: cloned.trees,
        poles: cloned.poles,
        wireLinks: cloned.wireLinks.map((w) => [w.fromPoleId, w.toPoleId]),
        boxColliders,
        cylinderColliders,
      };
      this.colliderGrid = buildColliderSpatialGrid(boxColliders, cylinderColliders, 14);
      this.colliderQuery = createColliderQuery(this.colliderGrid);
    } else {
      this.worldData = {
        ...this.worldData,
        mapDoc: cloned,
      };
    }

    if (rebuildTerrain) {
      this.updateTerrainGeometryVerticesAndColors();
    }
    this.rebuildEditableWorldLayers(rebuildTerrain);
    this.botManager?.setWorldTrees(cloned.trees);
    this.botManager?.setWorldPowerWires(this.powerWireSpans);
    this.botManager?.setWorldObstacleIndex(this.obstacleIndex);
    this.botManager?.setCombatIntensity(
      cloned.botCombatIntensity
        ? normalizeBotCombatIntensity(cloned.botCombatIntensity)
        : null,
    );
    this.updateEditorGizmos();
    this.pushHudSnapshot(true);
  }

  public setEditorCursorConfig(cfg: EditorCursorConfig): void {
    this.editorCursor = { ...cfg };
    if (this.phase === 'editor' && this.editorLastHit === null) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.editorLastHit = this.raycastEditorGround(
          rect.left + rect.width * 0.5,
          rect.top + rect.height * 0.56,
        );
      }
    }
    this.refreshEditorPreviewVisual();
    this.updateEditorGizmos();
    if (this.phase === 'editor') {
      this.renderFrame();
    }
  }

  public teleportEditorTo(
    target:
      | 'bairro'
      | 'favela'
      | 'player'
      | 'serra'
      | 'estrada'
      | 'festival'
      | 'mata'
      | 'pipao'
      | 'morros',
  ): void {
    if (target === 'bairro') {
      this.editorCam = { x: 2, y: 26, z: 98, yaw: 0.03, pitch: -0.32 };
    } else if (target === 'favela') {
      this.editorCam = { x: 2, y: 54, z: -30, yaw: 0.04, pitch: -0.36 };
    } else if (target === 'serra') {
      this.editorCam = { x: 0, y: 120, z: -135, yaw: 0.02, pitch: -0.45 };
    } else if (target === 'estrada') {
      this.editorCam = {
        x: scenicRoadCenterX(1290) + 14,
        y: scenicRoadHeightY(1290) + 26,
        z: 1255,
        yaw: Math.PI - 0.14,
        pitch: -0.34,
      };
    } else if (target === 'festival') {
      this.editorCam = {
        x: 0,
        y: 52,
        z: FESTIVAL_Z_START + 25,
        yaw: Math.PI,
        pitch: -0.36,
      };
    } else if (target === 'mata') {
      this.editorCam = {
        x: 0,
        y: 58,
        z: MATA_Z_START + 55,
        yaw: Math.PI,
        pitch: -0.4,
      };
    } else if (target === 'pipao') {
      this.editorCam = {
        x: 715,
        y: 74,
        z: 1850,
        yaw: -2.38,
        pitch: -0.34,
      };
    } else if (target === 'morros') {
      this.editorCam = {
        x: 1735,
        y: terrainHeightAt(1735, 162) + 32,
        z: 162,
        yaw: -0.45,
        pitch: -0.32,
      };
    } else {
      this.editorCam = {
        x: this.player.x,
        y: this.player.y + 18,
        z: this.player.z + 22,
        yaw: this.player.yaw,
        pitch: -0.46,
      };
    }
    this.updateWorldZoneProximityVisibility(this.editorCam.x, this.editorCam.z);
    this.pipaoWorld?.update(this.tourTime, this.editorCam.x, this.editorCam.z, true);
    this.syncCameraForPhase();
    this.camera.updateMatrixWorld(true);
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.editorLastHit = this.raycastEditorGround(
        rect.left + rect.width * 0.5,
        rect.top + rect.height * 0.56,
      );
      this.updateEditorGizmos();
    }
    if (this.isSoftwareGl) {
      this.renderFrame();
    }
  }

  public getEditorFocusGroundPoint(): { x: number; y: number; z: number } {
    if (this.editorLastHit) {
      return { ...this.editorLastHit };
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const hit = this.raycastEditorGround(
        rect.left + rect.width * 0.5,
        rect.top + rect.height * 0.56,
      );
      if (hit) {
        return hit;
      }
    }
    const fx = -Math.sin(this.editorCam.yaw);
    const fz = -Math.cos(this.editorCam.yaw);
    const edBounds = getMapEditorCameraBounds(this.activeMapId);
    const x = Math.max(edBounds.minX, Math.min(edBounds.maxX, this.editorCam.x + fx * 24));
    const z = Math.max(edBounds.minZ, Math.min(edBounds.maxZ, this.editorCam.z + fz * 24));
    return { x, y: surfaceHeightAt(x, z), z };
  }

  public preparePlayerToObserveConfrontation(centerX: number, centerZ: number): void {
    if (this.isDrivingCar) {
      this.isDrivingCar = false;
      this.playerCarState.speed = 0;
    }
    if (this.bikeRideState.isRiding) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
    }
    const wind = evaluateWindFieldAt(centerX, centerZ, 0);
    const wLen = Math.hypot(wind.windX, wind.windZ) || 1;
    const wx = wind.windX / wLen;
    const wz = wind.windZ / wLen;
    const pBounds = getMapPlayableBounds(this.activeMapId);
    const obsX = Math.max(pBounds.minX + 4, Math.min(pBounds.maxX - 4, centerX - wx * 22));
    const obsZ = Math.max(pBounds.minZ + 4, Math.min(pBounds.maxZ - 4, centerZ - wz * 22));
    const obsY = surfaceHeightAt(obsX, obsZ);

    this.player.x = obsX;
    this.player.z = obsZ;
    this.player.y = obsY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    this.player.isGrounded = true;

    const skyTargetX = centerX + wx * 45;
    const skyTargetZ = centerZ + wz * 45;
    this.player.yaw = Math.atan2(-(skyTargetX - obsX), -(skyTargetZ - obsZ));
    this.player.pitch = 0.24;
    this.syncCameraForPhase();
  }

  private raycastEditorGround(clientX: number, clientY: number): { x: number; y: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.camera.updateMatrixWorld(true);
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    if (this.terrainChunkMeshes.length > 0) {
      for (let i = 0; i < this.terrainChunkMeshes.length; i++) {
        this.terrainChunkMeshes[i].updateMatrixWorld(true);
      }
      const hits = this.raycaster.intersectObjects(this.terrainChunkMeshes, false);
      if (hits.length > 0) {
        const pt = hits[0].point;
        const edBounds = getMapEditorCameraBounds(this.activeMapId);
        const cx = Math.max(edBounds.minX, Math.min(edBounds.maxX, pt.x));
        const cz = Math.max(edBounds.minZ, Math.min(edBounds.maxZ, pt.z));
        return {
          x: cx,
          y: Math.max(pt.y, surfaceHeightAt(cx, cz)),
          z: cz,
        };
      }
    }
    return null;
  }

  private refreshEditorPreviewVisual(): void {
    const grp = this.editorPreviewGroup;
    const res = this.sharedRes;
    if (!grp || !res) return;

    while (grp.children.length > 0) {
      const ch = grp.children.pop()!;
      grp.remove(ch);
    }
    this.editorPreviewDisposables.forEach((d) => d.dispose());
    this.editorPreviewDisposables = [];

    if (
      this.phase !== 'editor' ||
      !this.editorCursor.active ||
      this.editorCursor.kind === 'select' ||
      this.editorCursor.kind === 'wire' ||
      this.editorCursor.kind === 'terrain'
    ) {
      grp.visible = false;
      return;
    }

    const kind = this.editorCursor.kind;
    const preset = this.editorCursor.presetKey;

    if (kind === 'bot') {
      const spec = createBotFromPreset(preset, 0, 0, 0, 0);
      if (this.activeMapId === 'pipao_rabioludo') {
        spec.modelId = 'tradicional';
        spec.randomModel = false;
      }
      const actor = buildManualBotActor(spec, { isPreview: true });
      grp.add(actor.group);
      this.editorPreviewDisposables.push(actor);
      return;
    }

    if (kind === 'xepeiro') {
      const spec = createXepeiroFromPreset(preset, 0, 0, 0, 0);
      if (this.activeMapId === 'pipao_rabioludo') {
        const role = spec.role ?? (spec.transport === 'foot' ? 'hibrido' : 'xepeiro');
        if (spec.modelId !== undefined || role !== 'xepeiro') {
          spec.modelId = 'tradicional';
        }
      }
      const actor = buildManualXepeiroActor(spec, { isPreview: true });
      grp.add(actor.group);
      this.editorPreviewDisposables.push(actor);
      return;
    }

    if (kind === 'collector_bot') {
      const spec = createCollectorBotFromPreset(preset, 0, 0, 0, 0);
      const actor = buildManualCollectorBotPreview(spec, { isPreview: true });
      grp.add(actor.group);
      this.editorPreviewDisposables.push(actor);
      return;
    }

    const previewMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      wireframe: false,
      depthWrite: false,
    });
    const wireOverlayMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      wireframe: true,
    });
    this.editorPreviewDisposables.push(previewMat, wireOverlayMat);

    let w = 4;
    let h = 3;
    let d = 4;
    let yOffset = 1.5;

    if (kind === 'house') {
      const spec = createHouseFromPreset(preset, 0, 0, 0, 0);
      w = spec.width;
      d = spec.depth;
      h = spec.height * spec.stories;
      yOffset = h * 0.5;
    } else if (kind === 'tree') {
      const spec = createTreeFromPreset(preset, 0, 0, 0, 0);
      w = spec.kind === 'palm' ? 2.4 : 3.2;
      d = w;
      h = spec.kind === 'palm' ? 6.5 : 4.8;
      yOffset = h * 0.5;
    } else if (kind === 'pole') {
      createPoleFromPreset(preset, 0, 0, 0, 0);
      w = 1.4;
      d = 1.4;
      h = 8.4;
      yOffset = 4.2;
    } else if (kind === 'asphalt' || kind === 'dirt' || kind === 'sidewalk') {
      const { spec } = createRoadFromPreset(preset, 0, 0, 0, 0);
      w = spec.width;
      d = spec.length;
      h = 0.25;
      yOffset = 0.14;
    } else if (kind === 'wall') {
      const spec = createWallFromPreset(preset, 0, 0, 0, 0);
      w = spec.length;
      d = spec.thickness + 0.2;
      h = spec.height;
      yOffset = h * 0.5;
    } else if (kind === 'prop') {
      const spec = createPropFromPreset(preset, 0, 0, 0, 0);
      const dims = getPropBoundingDimensions(spec);
      w = dims.width;
      d = dims.depth;
      h = dims.height;
      yOffset = h * 0.5;
    }

    const box = new THREE.Mesh(res.unitBoxGeo, previewMat);
    box.scale.set(w, h, d);
    box.position.y = yOffset;
    grp.add(box);

    const frame = new THREE.Mesh(res.unitBoxGeo, wireOverlayMat);
    frame.scale.set(w + 0.08, h + 0.08, d + 0.08);
    frame.position.y = yOffset;
    grp.add(frame);
  }

  private updateEditorGizmos(): void {
    const inEd = this.phase === 'editor';
    if (this.editorPreviewGroup) {
      const showPreview =
        inEd &&
        this.editorCursor.active &&
        this.editorLastHit !== null &&
        this.editorCursor.kind !== 'select' &&
        this.editorCursor.kind !== 'wire' &&
        this.editorCursor.kind !== 'terrain';
      this.editorPreviewGroup.visible = showPreview;
      if (showPreview && this.editorLastHit) {
        const previewY = Math.max(
          this.editorLastHit.y,
          surfaceHeightAt(this.editorLastHit.x, this.editorLastHit.z),
        );
        this.editorPreviewGroup.position.set(
          this.editorLastHit.x,
          previewY,
          this.editorLastHit.z,
        );
        this.editorPreviewGroup.rotation.y = this.editorCursor.rotationY;
      }
    }

    if (this.editorBrushRing) {
      const showBrush =
        inEd &&
        this.editorCursor.active &&
        this.editorLastHit !== null &&
        this.editorCursor.kind === 'terrain';
      this.editorBrushRing.visible = showBrush;
      if (showBrush && this.editorLastHit) {
        const r = Math.max(2, this.editorCursor.brushRadius);
        this.editorBrushRing.position.set(
          this.editorLastHit.x,
          this.editorLastHit.y + 0.35,
          this.editorLastHit.z,
        );
        this.editorBrushRing.scale.set(r, 1, r);
      }
    }

    if (this.editorWireRing) {
      const fromPole =
        inEd && this.editorCursor.wireFromPoleId
          ? this.worldData.mapDoc.poles.find(
              (p) => p.id === this.editorCursor.wireFromPoleId,
            )
          : undefined;
      this.editorWireRing.visible = Boolean(fromPole);
      if (fromPole) {
        this.editorWireRing.position.set(
          fromPole.x,
          (fromPole.baseY ?? surfaceHeightAt(fromPole.x, fromPole.z)) + 0.45,
          fromPole.z,
        );
      }
    }

    if (this.editorSelectMesh) {
      const sel = inEd ? this.editorCursor.selected : null;
      if (!sel) {
        this.editorSelectMesh.visible = false;
        return;
      }
      const doc = this.worldData.mapDoc;
      let sx = 0;
      let sy = 0;
      let sz = 0;
      let sw = 2;
      let sh = 2;
      let sd = 2;
      let srot = 0;
      let found = false;

      if (sel.kind === 'house') {
        const h = doc.houses.find((item) => item.id === sel.id);
        if (h) {
          found = true;
          sx = h.x;
          sz = h.z;
          sw = h.width + 0.8;
          sh = h.height * h.stories + 1.0;
          sd = h.depth + 0.8;
          sy = h.baseY + sh * 0.5;
          srot = h.rotationY;
        }
      } else if (sel.kind === 'tree') {
        const t = doc.trees.find((item) => item.id === sel.id);
        if (t) {
          found = true;
          sx = t.x;
          sz = t.z;
          sw = 3.2 * t.scale;
          sh = 5.4 * t.scale;
          sd = 3.2 * t.scale;
          sy = (t.baseY ?? surfaceHeightAt(t.x, t.z)) + sh * 0.5;
          srot = t.rotationY;
        }
      } else if (sel.kind === 'pole') {
        const p = doc.poles.find((item) => item.id === sel.id);
        if (p) {
          found = true;
          sx = p.x;
          sz = p.z;
          sw = 2.0;
          sh = 8.8;
          sd = 2.0;
          sy = (p.baseY ?? surfaceHeightAt(p.x, p.z)) + sh * 0.5;
          srot = p.rotationY;
        }
      } else if (sel.kind === 'asphalt' || sel.kind === 'dirt' || sel.kind === 'sidewalk') {
        const list =
          sel.kind === 'asphalt'
            ? doc.asphaltRoads
            : sel.kind === 'dirt'
              ? doc.dirtRoads
              : doc.sidewalks;
        const r = list.find((item) => item.id === sel.id);
        if (r) {
          found = true;
          sx = r.x;
          sz = r.z;
          sw = r.width;
          sh = 0.7;
          sd = r.length;
          sy = (r.baseY ?? terrainHeightAt(r.x, r.z)) + 0.35;
          srot = r.rotationY;
        }
      } else if (sel.kind === 'wall') {
        const w = doc.walls.find((item) => item.id === sel.id);
        if (w) {
          found = true;
          sx = w.x;
          sz = w.z;
          sw = w.length + 0.4;
          sh = w.height + 0.4;
          sd = w.thickness + 0.6;
          sy = (w.baseY ?? terrainHeightAt(w.x, w.z)) + sh * 0.5;
          srot = w.rotationY;
        }
      } else if (sel.kind === 'prop') {
        const pr = doc.props.find((item) => item.id === sel.id);
        if (pr) {
          found = true;
          const dims = getPropBoundingDimensions(pr);
          sx = pr.x;
          sz = pr.z;
          sw = dims.width;
          sd = dims.depth;
          sh = dims.height;
          sy = (pr.baseY ?? surfaceHeightAt(pr.x, pr.z)) + sh * 0.5;
          srot = pr.rotationY;
        }
      } else if (sel.kind === 'bot') {
        const b = (doc.bots ?? []).find((item) => item.id === sel.id);
        if (b) {
          found = true;
          sx = b.x;
          sz = b.z;
          sw = 0.9;
          sh = 1.9;
          sd = 0.9;
          sy = (b.baseY ?? surfaceHeightAt(b.x, b.z)) + sh * 0.5;
          srot = b.rotationY;
        }
      } else if (sel.kind === 'xepeiro') {
        const xp = (doc.xepeiros ?? []).find((item) => item.id === sel.id);
        if (xp) {
          found = true;
          const isBike = xp.transport === 'bike';
          sx = xp.x;
          sz = xp.z;
          sw = isBike ? 1.15 : 0.9;
          sh = 1.95;
          sd = isBike ? 1.85 : 0.9;
          sy = (xp.baseY ?? surfaceHeightAt(xp.x, xp.z)) + sh * 0.5;
          srot = xp.rotationY;
        }
      } else if (sel.kind === 'collector_bot') {
        const col = (doc.collectorBots ?? []).find((item) => item.id === sel.id);
        if (col) {
          found = true;
          sx = col.x;
          sz = col.z;
          sw = 2.1;
          sh = 1.65;
          sd = 4.2;
          sy = (col.baseY ?? surfaceHeightAt(col.x, col.z)) + sh * 0.5;
          srot = col.rotationY;
        }
      } else if (sel.kind === 'terrain') {
        const m = doc.terrainMods.find((item) => item.id === sel.id);
        if (m) {
          found = true;
          sx = m.x;
          sz = m.z;
          sw = m.radius * 0.45;
          sd = m.radius * 0.45;
          sh = 6;
          sy = terrainHeightAt(m.x, m.z) + 2.5;
        }
      }

      this.editorSelectMesh.visible = found;
      if (found) {
        this.editorSelectMesh.position.set(sx, sy, sz);
        this.editorSelectMesh.scale.set(sw, sh, sd);
        this.editorSelectMesh.rotation.y = srot;
      }
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('contextmenu', this.onWindowContextMenu);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      if (this.resizeRafId) cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = requestAnimationFrame(() => {
        this.resizeRafId = 0;
        this.handleResize();
      });
    });
    this.resizeObserver.observe(this.container);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.composer?.setSize(width, height);
    this.bloomPass?.setSize(width, height);
    this.syncCameraForPhase();
    this.renderFrame();
  }

  private setKiteHint(msg: string, durationSec = 2.4): void {
    this.kiteHintText = this.touchInputMode ? formatHintForTouch(msg) : msg;
    this.kiteHintTimer = durationSec;
  }

  private handleCollectNearbyCutKite(): boolean {
    if (this.groundPickupAnim || this.kiteLaunchAnim || this.kiteCollectAnim) {
      return true;
    }
    const nearbyCut = this.isMultiplayerSession
      ? (this.remotePlayerManager?.findNearestCollectibleCutKite(this.player) ?? null)
      : (this.botManager?.findNearestCollectibleCutKite(this.player) ?? null);
    if (!nearbyCut) return false;
    if (
      this.collectedCutIdsGuard.has(nearbyCut.cutId) ||
      this.inventoryState.kites.some((k) => k.capturedCutId === nearbyCut.cutId)
    ) {
      return false;
    }
    if (getInventoryTotalCount(this.inventoryState) >= this.inventoryState.maxSlots) {
      this.setKiteHint('Inventário cheio.', 2.4);
      this.pushHudSnapshot(true);
      return true;
    }
    if (this.isDrivingCar) {
      this.setKiteHint('Saia do carro [V] para pegar a pipa no chão.', 2.4);
      this.pushHudSnapshot(true);
      return true;
    }
    if (this.bikeRideState.isRiding) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
    }

    const dx = nearbyCut.x - this.player.x;
    const dz = nearbyCut.z - this.player.z;
    const dist = Math.hypot(dx, dz);
    let approachX = this.player.x;
    let approachZ = this.player.z;
    if (dist > 0.72) {
      const standDist = 0.62;
      const rawX = nearbyCut.x - (dx / dist) * standDist;
      const rawZ = nearbyCut.z - (dz / dist) * standDist;
      const resolved = resolveHorizontalCollisions(
        rawX,
        rawZ,
        this.player.y,
        this.worldData.boxColliders,
        this.worldData.cylinderColliders,
        0.35,
        1.75,
      );
      approachX = resolved.x;
      approachZ = resolved.z;
    }
    const targetYaw = dist > 0.05 ? Math.atan2(-dx, -dz) : this.player.yaw;

    this.lmbDown = false;
    this.touchPullHeld = false;
    this.touchPullLineHeld = false;
    this.spinToggled = false;
    this.autoCollectingKite = false;
    this.groundPickupAnim = {
      cutId: nearbyCut.cutId,
      kiteName: nearbyCut.kiteName,
      modelId: nearbyCut.modelId,
      rabiolaMeters: nearbyCut.rabiolaMeters,
      customization: cloneCustomization(nearbyCut.customization),
      targetX: nearbyCut.x,
      targetY: nearbyCut.y,
      targetZ: nearbyCut.z,
      approachX,
      approachZ,
      targetYaw,
      startX: this.player.x,
      startZ: this.player.z,
      startYaw: this.player.yaw,
      startPitch: this.player.pitch,
      timer: 0,
      duration: 1.25,
      grabbed: false,
      committed: false,
    };
    this.setKiteHint(`Pegando "${nearbyCut.kiteName}" do chão...`, 1.3);
    this.pushHudSnapshot(true);
    return true;
  }

  private commitCollectAirborneKite(): void {
    this.kitePhysics.lineLength = Math.min(this.kitePhysics.lineLength, 2.5);
    if (!collectKite(this.kitePhysics, this.player)) return;
    this.lmbDown = false;
    this.touchPullHeld = false;
    this.touchPullLineHeld = false;
    this.spinToggled = false;
    this.autoCollectingKite = false;
    this.audio.playKiteCollect();

    if (this.recoveredVoada) {
      const rec = this.recoveredVoada;
      const baseRab = KITE_CATALOG[rec.modelId]?.baseRabiolaMeters ?? 0;
      const extraRab = Math.max(0, Math.round(rec.rabiolaMeters - baseRab));
      const addRes = addCapturedKiteToInventory(this.inventoryState, {
        cutId: rec.cutId,
        modelId: rec.modelId,
        name: rec.kiteName,
        extraRabiolaMeters: extraRab,
        customization: rec.customization,
      });
      if (!addRes.error) {
        this.inventoryState = addRes.state;
        saveInventoryToStorage(this.inventoryState);
        this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      }
      this.recoveredVoada = null;
      this.kiteVisualScale = 2.2;
      const lineSpec = getLineTypeSpec(this.inventoryState.equippedLinhaId);
      const baseRemainingStock = getLineRemainingStockMeters(this.inventoryState, lineSpec.id);
      this.carretilhaLineChain = hydrateCarretilhaLineChain(
        lineSpec.id,
        baseRemainingStock,
        this.inventoryState.recoveredLineSegments,
      );
      this.kitePhysics.maxLineLength = this.carretilhaLineChain.totalLengthMeters;
      const eq = getEquippedKite(this.inventoryState);
      if (eq) {
        this.rebuildKiteMeshFromConfig(eq.customization, 2.2);
        this.syncPlayerRabiolaFromInventory();
      }
      this.syncPlayerLineAndSpoolVisuals();
      this.setKiteHint(
        `Pipa "${rec.kiteName}" recolhida e guardada no inventário! (${Math.round(this.carretilhaLineChain.totalLengthMeters)}m na carretilha)`,
        3.2,
      );
    } else {
      this.syncPlayerLineAndSpoolVisuals();
      this.setKiteHint('Pipa guardada · Pressione [E] para lançar', 2.8);
    }
    this.syncPlayerBackKiteVisual();
    this.pushHudSnapshot(true);
  }

  private startKiteCollectAnimation(): void {
    if (this.kiteCollectAnim || this.kiteLaunchAnim || this.groundPickupAnim) return;
    if (this.kitePhysics.mode !== 'flying') return;
    const eq = getEquippedKite(this.inventoryState);
    const collectModelId = this.recoveredVoada?.modelId ?? eq?.modelId ?? 'tradicional';
    const collectCustom = cloneCustomization(
      this.recoveredVoada?.customization ?? eq?.customization ?? this.kiteCustomization,
    );
    this.autoCollectingKite = false;
    this.lmbDown = false;
    this.touchPullHeld = false;
    this.touchPullLineHeld = false;
    this.spinToggled = false;
    this.kiteCollectAnim = {
      timer: 0,
      duration: 0.64,
      committed: false,
      modelId: collectModelId,
      customization: collectCustom,
    };
  }

  private handleCollectKite(): void {
    if (this.groundPickupAnim || this.kiteLaunchAnim || this.kiteCollectAnim) {
      return;
    }
    if (this.kitePhysics.mode !== 'flying' && this.handleCollectNearbyCutKite()) {
      return;
    }
    if (this.kitePhysics.mode !== 'flying' && this.handleCollectNearbyDetachedRabiola()) {
      return;
    }
    if (this.kitePhysics.mode === 'stowed') {
      this.setKiteHint('Pipa já guardada · [E] Lançar', 2.0);
      this.pushHudSnapshot(true);
      return;
    }
    if (this.kitePhysics.mode === 'lost') {
      this.setKiteHint('Linha rompida — recolhendo linha restante...', 2.2);
      this.pushHudSnapshot(true);
      return;
    }
    if (canCollectKite(this.kitePhysics, this.player)) {
      this.startKiteCollectAnimation();
    } else {
      this.autoCollectingKite = !this.autoCollectingKite;
      this.setKiteHint(
        this.autoCollectingKite
          ? 'Recolhendo pipa... (solte [R] ou Puxão para pausar)'
          : 'Segure [R] para recolher linha · Scroll ↑ para dar linha',
        2.4,
      );
      this.pushHudSnapshot(true);
    }
  }

  private handleCollectNearbyForestKite(): boolean {
    if (!this.forestKiteManager) return false;
    const fk = findNearestCollectibleForestKite(
      this.player.x,
      this.player.y,
      this.player.z,
      this.forestKiteManager.kites,
    );
    if (!fk) return false;

    const custom = createDefaultCustomizationForModel(fk.modelId);
    custom.silkBaseColor = fk.colorHex;

    const addRes = addCapturedKiteToInventory(this.inventoryState, {
      cutId: fk.id,
      modelId: fk.modelId,
      name: fk.name,
      extraRabiolaMeters: 2,
      customization: custom,
    });
    if (addRes.error) {
      this.setKiteHint(addRes.error, 2.6);
      this.pushHudSnapshot(true);
      return true;
    }

    this.inventoryState = creditCoins(addRes.state, 8);
    saveInventoryToStorage(this.inventoryState);
    this.forestKiteManager.markCollected(fk.id);
    this.audio.playKiteCollect();
    this.forestKiteHintText = `${fk.name} recuperada da mata! + R$ 8`;
    this.setKiteHint(this.forestKiteHintText, 3.2);
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
    return true;
  }

  private handleCollectNearbyDetachedRabiola(): boolean {
    if (!this.botManager || this.isDrivingCar) return false;
    const rab = this.botManager.findNearestCollectibleDetachedRabiola(this.player);
    if (!rab || this.collectedDetachedRabiolaIds.has(rab.id)) return false;
    if (!this.botManager.markDetachedRabiolaCollected(rab.id)) return false;
    this.collectedDetachedRabiolaIds.add(rab.id);
    const addMeters = Math.max(1, Math.round(rab.meters));
    this.inventoryState = {
      ...this.inventoryState,
      rabiolaStockMeters: Math.max(0, (this.inventoryState.rabiolaStockMeters ?? 0) + addMeters),
    };
    saveInventoryToStorage(this.inventoryState);
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.audio.playKiteCollect();
    this.setKiteHint(
      `Fita de rabiola recolhida (+${addMeters}m no estoque)!`,
      2.6,
    );
    this.pushHudSnapshot(true);
    return true;
  }

  private getActiveOuterLineSpec(): { lineId: string; colorHex: number } {
    if (this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha) {
      return {
        lineId: this.recoveredVoada.capturedSegment.lineId,
        colorHex: this.recoveredVoada.capturedSegment.colorHex,
      };
    }
    const segs = this.carretilhaLineChain.segments;
    if (segs.length > 0) {
      const outer = segs[segs.length - 1];
      return { lineId: outer.lineId, colorHex: outer.colorHex };
    }
    const fallback = getLineTypeSpec(this.inventoryState.equippedLinhaId);
    return { lineId: fallback.id, colorHex: fallback.colorHex };
  }

  private syncPlayerLineAndSpoolVisuals(): void {
    const heldUntied =
      this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha
        ? this.recoveredVoada.capturedSegment
        : null;
    const layout = computeAirborneLineLayout(
      this.carretilhaLineChain,
      this.kitePhysics.lineLength,
      heldUntied,
    );
    const baseSpec = getLineTypeSpec(this.inventoryState.equippedLinhaId);
    const knotAnimAlpha =
      this.recoveredVoada && this.recoveredVoada.knotTieAnimTimer > 0
        ? Math.sin(
            (1 -
              this.recoveredVoada.knotTieAnimTimer /
                Math.max(0.01, this.recoveredVoada.knotTieAnimDuration)) *
              Math.PI,
          )
        : 0;

    this.firstPersonRig?.setLineColor(baseSpec.colorHex, baseSpec.thicknessMm, baseSpec.tier);
    this.playerCharacterRig?.tubinho.setLineStyle(
      baseSpec.colorHex,
      baseSpec.thicknessMm,
      baseSpec.tier,
    );
    const woundVisuals: SpoolWoundLayerVisual[] = layout.woundLayers.map((l) => ({
      colorHex: l.segment.colorHex,
      fillFraction: l.fillFraction,
    }));
    this.firstPersonRig?.setWoundSegments(woundVisuals);
    this.physicalLine?.setLineSegmentsLayout(layout, knotAnimAlpha, baseSpec.colorHex);
  }

  private handleAttemptGrabVoadaLine(): boolean {
    if (this.isDrivingCar) {
      this.setKiteHint('Saia do carro [V] antes de pegar a linha da pipa voada.', 2.4);
      this.pushHudSnapshot(true);
      return false;
    }
    const nearbyMatch = this.botManager?.findNearestGrabbableTrailingLine(this.player) ?? null;
    const nearbySnagged = this.botManager?.findNearestSnaggedCutKite(this.player, 6.5) ?? null;
    const decision = resolveTActionDecision({
      isFlyingKite: this.kitePhysics.mode === 'flying',
      isHoldingRecoveredLine: Boolean(this.recoveredVoada),
      nearbyMatch,
      nearbySnaggedKite: nearbySnagged,
    });

    if (decision.action === 'already_holding') {
      this.setKiteHint(
        this.recoveredVoada?.isTiedToCarretilha
          ? 'Você já está segurando e controlando a pipa recuperada!'
          : 'Você já está segurando a linha voada! Controle ou aperte [B] para amarrar.',
        2.4,
      );
      this.pushHudSnapshot(true);
      return false;
    }
    if (decision.action === 'already_flying_own_kite') {
      this.setKiteHint('Recolha sua pipa [R] ou solte [K] antes de pegar outra linha!', 2.5);
      this.pushHudSnapshot(true);
      return false;
    }
    if (decision.action === 'blocked_snagged') {
      const locLabel = nearbySnagged?.snagPartLabel ?? nearbyMatch?.cutState.snagPartLabel ?? 'nos galhos';
      this.forestKiteHintText = `${decision.kiteName} presa (${locLabel}, ~${decision.snagHeight.toFixed(1)}m) — use Bambu [F] ou Marimba [H] para soltar!`;
      this.setKiteHint(this.forestKiteHintText, 2.8);
      this.pushHudSnapshot(true);
      return false;
    }
    if (decision.action === 'none_nearby') {
      if (this.forestKiteManager) {
        const fk = findNearestForestKiteLine(
          this.player.x,
          this.player.y,
          this.player.z,
          this.forestKiteManager.kites,
        );
        if (fk) {
          this.setKiteHint(
            `${fk.name} presa na mata — use o Bambu [F] para derrubar dos galhos.`,
            2.4,
          );
          this.pushHudSnapshot(true);
          return false;
        }
      }
      this.setKiteHint('Nenhuma linha de pipa voada ao alcance. Aproxime-se de uma linha caída.', 2.2);
      this.pushHudSnapshot(true);
      return false;
    }

    if (!this.botManager) return false;
    const extracted = this.botManager.extractCutKiteForHandFlight(decision.cutId, this.rabiola);
    if (!extracted) return false;

    if (this.bikeRideState.isRiding) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
    }

    const st = extracted.state;
    const grabbed = measureGrabbedTrailingStretch(
      extracted.trailingPositions,
      extracted.trailingNodeCount,
      extracted.trailingLengthMeters,
      nearbyMatch?.paramU ?? 1,
    );
    const kiteScale = st.kiteScale ?? 2.2;
    this.kiteVisualScale = kiteScale;
    this.rebuildKiteMeshFromConfig(st.customization, kiteScale);
    if (this.rabiola) {
      if (kiteHasRabiola(st.modelId)) {
        this.rabiola.setTotalLengthMeters(st.rabiolaMeters);
        this.rabiola.setVisible(true);
      } else {
        this.rabiola.setVisible(false);
      }
    }

    const capturedSegment = createCapturedSegmentFromCutKite(st, grabbed.recoveredMeters);
    this.recoveredVoada = {
      cutId: st.cutId,
      modelId: st.modelId,
      kiteName: st.kiteName,
      fromPlayer: Boolean(st.fromPlayer),
      customization: cloneCustomization(st.customization),
      rabiolaMeters: st.rabiolaMeters,
      kiteScale,
      capturedSegment,
      isTiedToCarretilha: false,
      tiedSegmentId: null,
      knotTieAnimTimer: 0,
      knotTieAnimDuration: KNOT_TIE_ANIM_DURATION_SEC,
    };

    this.playerCutDetached = false;
    this.spinToggled = false;
    this.lmbDown = false;
    this.reelInHoldTimer = 0;
    this.nearbyGrabbableLineKiteName = null;
    this.forestKiteHintText = null;

    initKitePhysicsFromRecoveredVoada(
      this.kitePhysics,
      this.player,
      st,
      grabbed.recoveredMeters,
      surfaceHeightAt,
    );

    if (this.physicalLine) {
      const reelExit = getPlayerReelExitPosition(this.player, this.customReelExitOverride);
      this.physicalLine.resetFromTrailingLine(
        reelExit,
        { x: st.x, y: st.y, z: st.z },
        grabbed.positions,
        grabbed.nodeCount,
      );
    }

    this.audio.playKiteCollect();
    this.syncPlayerLineAndSpoolVisuals();
    this.syncKiteVisuals(0.016, false);
    this.setKiteHint(
      st.obstacleSnagged
        ? `Pegou a linha (${capturedSegment.label}, ${capturedSegment.lengthMeters.toFixed(1)}m) de ${st.kiteName} presa em ${st.snagPartLabel ?? 'obstáculo'}! Segure [T] para puxar ou [B] para amarrar.`
        : `Pegou a linha (${capturedSegment.label}, ${capturedSegment.lengthMeters.toFixed(1)}m) de ${st.kiteName}! Segure [T]/PUXAR ou [B] para amarrar.`,
      3.4,
    );
    this.pushHudSnapshot(true);
    return true;
  }

  private handleTieRecoveredLineToCarretilha(): void {
    if (this.recoveredVoada?.fromPlayer) {
      this.setKiteHint(
        'Linha avoada da sua própria pipa não retorna ao estoque da carretilha.',
        2.8,
      );
      this.pushHudSnapshot(true);
      return;
    }
    if (
      this.recoveredVoada &&
      !this.recoveredVoada.isTiedToCarretilha &&
      hasRecoveredCutId(
        this.carretilhaLineChain,
        this.recoveredVoada.cutId,
        this.inventoryState.recoveredLineCutIds,
      )
    ) {
      this.setKiteHint(
        'Este trecho de linha já foi recuperado anteriormente — não é possível duplicar metros.',
        2.8,
      );
      this.pushHudSnapshot(true);
      return;
    }
    const distToKite = Math.hypot(
      this.kitePhysics.x - this.player.x,
      this.kitePhysics.y - (this.player.y + 1.3),
      this.kitePhysics.z - this.player.z,
    );
    const res = attemptTieCapturedLine(
      this.recoveredVoada,
      this.carretilhaLineChain,
      this.kitePhysics.lineLength,
      distToKite,
    );

    if (!res.ok) {
      this.setKiteHint(res.message, 2.6);
      this.pushHudSnapshot(true);
      return;
    }

    const tiedCutId = this.recoveredVoada?.cutId;
    const prevCutIds = this.inventoryState.recoveredLineCutIds ?? [];
    const nextCutIds =
      tiedCutId && !prevCutIds.includes(tiedCutId)
        ? [...prevCutIds, tiedCutId].slice(-250)
        : prevCutIds;
    this.inventoryState = {
      ...this.inventoryState,
      recoveredLineSegments: extractSavedRecoveredSegments(this.carretilhaLineChain),
      recoveredLineCutIds: nextCutIds,
    };
    this.persistActiveInventory();
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));

    this.kitePhysics.maxLineLength = res.newTotalMeters;
    this.kitePhysics.lineLength = res.initialCombinedLineLength;
    this.kitePhysics.targetLineLength = res.initialCombinedLineLength;

    this.audio.playKiteCollect();
    this.syncPlayerLineAndSpoolVisuals();
    this.syncKiteVisuals(0.016, false);
    this.setKiteHint(res.message, 3.4);
    this.pushHudSnapshot(true);
  }

  private handleLaunchKite(): void {
    if (this.groundPickupAnim || this.kiteLaunchAnim || this.kiteCollectAnim) {
      return;
    }
    if (this.recoveredVoada) {
      this.setKiteHint(
        'Você já está controlando uma pipa recuperada! Recolha [R] ou solte [K] antes de lançar outra.',
        2.6,
      );
      this.pushHudSnapshot(true);
      return;
    }
    if (this.kitePhysics.mode !== 'flying' && this.handleCollectNearbyCutKite()) {
      return;
    }
    if (this.kitePhysics.mode !== 'flying' && this.handleCollectNearbyForestKite()) {
      return;
    }
    if (this.kitePhysics.mode !== 'flying' && this.handleCollectNearbyDetachedRabiola()) {
      return;
    }
    if (this.kitePhysics.mode === 'flying') {
      return;
    }
    if (this.isDrivingCar) {
      this.setKiteHint('Saia do carro [V] antes de empinar a pipa.', 2.4);
      this.pushHudSnapshot(true);
      return;
    }
    const equipped = getEquippedKite(this.inventoryState);
    if (!equipped) {
      this.setKiteHint('Nenhuma pipa equipada! Aperte [I] para equipar no inventário.', 3.2);
      this.pushHudSnapshot(true);
      return;
    }
    if (!isKiteModelAllowedInMap(equipped.modelId, this.activeMapId)) {
      this.setKiteHint(
        'No Canavial de Canas só é permitido usar Pipão (pipa comum)! Troque no Inventário [I].',
        3.4,
      );
      this.pushHudSnapshot(true);
      return;
    }
    if (this.kitePhysics.mode === 'lost' && this.physicalLine?.sim.isRetracting) {
      this.setKiteHint('Aguarde recolher a linha restante...', 1.8);
      this.pushHudSnapshot(true);
      return;
    }
    if (this.bikeRideState.isRiding) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
    }

    const baseRemainingStock = getLineRemainingStockMeters(
      this.inventoryState,
      this.inventoryState.equippedLinhaId,
    );
    this.carretilhaLineChain = hydrateCarretilhaLineChain(
      this.inventoryState.equippedLinhaId,
      baseRemainingStock,
      this.inventoryState.recoveredLineSegments,
    );
    if (this.carretilhaLineChain.totalLengthMeters < 2.0) {
      this.setKiteHint(
        'Linha esgotada na carretilha! Recarregue na Loja ou troque de linha [I].',
        3.2,
      );
      this.pushHudSnapshot(true);
      return;
    }
    this.autoCollectingKite = false;
    this.lmbDown = false;
    this.touchPullHeld = false;
    this.touchPullLineHeld = false;
    this.spinToggled = false;
    this.kiteLaunchAnim = {
      timer: 0,
      duration: 0.74,
      released: false,
      modelId: equipped.modelId,
      kiteName: equipped.name,
      customization: cloneCustomization(equipped.customization),
    };
    this.syncPlayerBackKiteVisual();
    this.pushHudSnapshot(true);
  }

  private commitLaunchAirborneKite(anim: NonNullable<ThreeEngine['kiteLaunchAnim']>): void {
    const equipped = getEquippedKite(this.inventoryState);
    const customToLaunch = equipped ? equipped.customization : anim.customization;
    const modelToLaunch = equipped ? equipped.modelId : anim.modelId;
    const kiteName = equipped ? equipped.name : anim.kiteName;

    const baseRemainingStock = getLineRemainingStockMeters(
      this.inventoryState,
      this.inventoryState.equippedLinhaId,
    );
    this.carretilhaLineChain = hydrateCarretilhaLineChain(
      this.inventoryState.equippedLinhaId,
      baseRemainingStock,
      this.inventoryState.recoveredLineSegments,
    );

    this.kiteVisualScale = 2.2;
    this.rebuildKiteMeshFromConfig(customToLaunch, 2.2);
    let launchedRabM = 0;
    if (kiteHasRabiola(modelToLaunch)) {
      launchedRabM = equipped
        ? getClampedRabiolaMetersForStock(this.inventoryState, equipped)
        : Math.min(this.inventoryState.rabiolaStockMeters ?? 20, getBaseRabiolaMeters(modelToLaunch));
      if (this.rabiola) {
        const stylePalette = getRabiolaStyleSpecById(
          this.inventoryState.equippedRabiolaStyleId,
        ).palette;
        this.rabiola.setColorPalette(stylePalette);
        this.rabiola.setTotalLengthMeters(launchedRabM);
      }
    }
    if (launchKite(this.kitePhysics, this.player, this.carretilhaLineChain.totalLengthMeters)) {
      this.playerCutDetached = false;
      this.kitePhysics.maxLineLength = this.carretilhaLineChain.totalLengthMeters;
      this.kitePhysics.initialRabiolaMeters = launchedRabM;
      this.kitePhysics.rabiolaMeters = launchedRabM;
      this.spinToggled = false;
      this.reelInHoldTimer = 0;
      this.audio.playKiteLaunch();
      this.syncPlayerLineAndSpoolVisuals();
      this.syncKiteVisuals(0.016, true);
      this.setKiteHint(`${kiteName} no alto!`, 1.8);
      this.pushHudSnapshot(true);
    }
  }

  private detachPlayerKiteToVoada(
    cutParamPlayer: number,
    hintMessage: string,
    options?: { releaseSnagIntoVoada?: boolean; skipServerSelfLose?: boolean; reason?: 'wire' | 'manual' },
  ): void {
    if (this.kitePhysics.mode !== 'flying') return;

    const equipped = getEquippedKite(this.inventoryState);
    const activeKiteModelId = this.recoveredVoada?.modelId ?? equipped?.modelId ?? null;
    const activeKiteName = this.recoveredVoada?.kiteName ?? equipped?.name ?? 'Pipa';
    const activeCustom = this.recoveredVoada?.customization ?? equipped?.customization;
    const activeRabM =
      this.recoveredVoada?.rabiolaMeters ?? (equipped ? getEffectiveRabiolaMeters(equipped) : 0);
    const outerLine = this.getActiveOuterLineSpec();

    const cutState =
      !this.isMultiplayerSession && activeKiteModelId && activeCustom && this.botManager
        ? this.botManager.spawnCutKiteFromPlayer({
            playerKite: this.kitePhysics,
            playerLine: this.physicalLine,
            playerRabiola: this.rabiola,
            modelId: activeKiteModelId,
            kiteName: activeKiteName,
            customization: activeCustom,
            rabiolaMeters: activeRabM,
            cutParamPlayer,
            lineId: outerLine.lineId,
            lineColorHex: outerLine.colorHex,
            kiteScale: this.kiteVisualScale,
          })
        : null;

    if (options?.releaseSnagIntoVoada && cutState && isCutKiteSnagged(cutState)) {
      releaseCutKiteObstacleSnag(
        cutState,
        {
          x: this.kitePhysics.windX * 0.55 + (Math.random() - 0.5) * 0.8,
          y: -1.15,
          z: this.kitePhysics.windZ * 0.55 + (Math.random() - 0.5) * 0.8,
        },
        2.6,
      );
    }

    const lineLenBeforeCut = Math.max(0, this.kitePhysics.lineLength);
    const lineSpecBeforeCut = getLineTypeSpec(this.inventoryState.equippedLinhaId);
    const outBeforeCut = Math.min(this.carretilhaLineChain.totalLengthMeters, lineLenBeforeCut);
    const capBeforeCut = Math.max(
      1,
      lineSpecBeforeCut.maxLineMeters,
      this.carretilhaLineChain.totalLengthMeters,
    );
    this.playerCutBaseFill = Math.max(
      0,
      Math.min(1, (this.carretilhaLineChain.totalLengthMeters - outBeforeCut) / capBeforeCut),
    );

    if (this.isMultiplayerSession && !options?.skipServerSelfLose) {
      const trailingLen = Math.max(
        1,
        lineLenBeforeCut * (1 - Math.max(0, Math.min(1, cutParamPlayer))),
      );
      multiplayerClient.sendSelfLoseKite({
        reason: options?.reason === 'wire' ? 'wire' : 'manual',
        cutParamPlayer,
        kitePos: [this.kitePhysics.x, this.kitePhysics.y, this.kitePhysics.z],
        kiteVel: [this.kitePhysics.vx, this.kitePhysics.vy, this.kitePhysics.vz],
        kiteYaw: this.kitePhysics.yaw,
        kitePitch: this.kitePhysics.pitch,
        kiteRoll: this.kitePhysics.roll,
        trailingLineMeters: trailingLen,
        rabiolaMeters: activeRabM,
      });
    }

    if (loseKite(this.kitePhysics)) {
      this.playerCutDetached = Boolean(cutState) || this.isMultiplayerSession;
      const fallbackLost = Math.max(
        0,
        Math.min(
          lineLenBeforeCut,
          lineLenBeforeCut * (1 - Math.max(0, Math.min(1, cutParamPlayer))),
        ),
      );
      const rawLostOuterMeters = cutState
        ? (cutState.trailingLineMeters ?? fallbackLost)
        : fallbackLost;
      const lostOuterMeters = Math.max(0, Math.min(lineLenBeforeCut, rawLostOuterMeters));
      let inventoryDirty = false;
      if (this.recoveredVoada) {
        if (this.recoveredVoada.isTiedToCarretilha && lostOuterMeters > 0) {
          const cutRes = consumeChainFromCut(this.carretilhaLineChain, lostOuterMeters);
          this.inventoryState = {
            ...this.inventoryState,
            recoveredLineSegments: extractSavedRecoveredSegments(this.carretilhaLineChain),
          };
          inventoryDirty = true;
          if (cutRes.baseLostMeters > 0) {
            this.inventoryState = consumeLineStockMeters(
              this.inventoryState,
              this.inventoryState.equippedLinhaId,
              cutRes.baseLostMeters,
            );
          }
        }
        this.recoveredVoada = null;
        this.kiteVisualScale = 2.2;
      } else {
        if (lostOuterMeters > 0) {
          const cutRes = consumeChainFromCut(this.carretilhaLineChain, lostOuterMeters);
          this.inventoryState = {
            ...this.inventoryState,
            recoveredLineSegments: extractSavedRecoveredSegments(this.carretilhaLineChain),
          };
          inventoryDirty = true;
          if (cutRes.baseLostMeters > 0) {
            this.inventoryState = consumeLineStockMeters(
              this.inventoryState,
              this.inventoryState.equippedLinhaId,
              cutRes.baseLostMeters,
            );
          }
        }
        if (equipped) {
          this.inventoryState = detachLostKiteFromInventory(
            this.inventoryState,
            equipped.instanceId,
          );
          inventoryDirty = true;
        }
      }
      this.kitePhysics.maxLineLength = this.carretilhaLineChain.totalLengthMeters;
      if (inventoryDirty) {
        this.persistActiveInventory();
        this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      }

      this.lmbDown = false;
      this.spinToggled = false;
      this.reelInHoldTimer = 0;
      this.autoCollectingKite = false;
      this.touchPullHeld = false;
      this.touchPullLineHeld = false;
      this.latestPlayerRabiolaPin = null;
      this.latestPlayerLinePin = null;
      this.latestPlayerLinePins = [];
      this.latestRabiolaSnagResult = null;
      this.latestMultiAparoCount = 0;
      this.latestAparoSlicePct = 0;
      this.kitePhysics.extraHangingWeight = 0;
      this.botManager?.releaseAllPlayerHookedCutKites();
      const pStart = this.physicalLine
        ? Math.min(2, this.physicalLine.sim.nodeCount - 4)
        : 0;
      const reelStubMeters = Math.max(0, lineLenBeforeCut - lostOuterMeters);
      if (reelStubMeters >= 0.25) {
        this.physicalLine?.beginRetract(reelStubMeters, cutState?.cutParamU ?? cutParamPlayer, pStart);
      } else if (this.physicalLine) {
        this.physicalLine.sim.isRetracting = false;
        this.physicalLine.sim.retractRemainingLength = 0;
        this.physicalLine.sim.visible = false;
      }
      this.syncPlayerLineAndSpoolVisuals();
      if (cutState || this.isMultiplayerSession) {
        if (this.kite) this.kite.group.visible = false;
        this.rabiola?.setVisible(false);
        if (this.cabrestoMesh) this.cabrestoMesh.visible = false;
      }
      this.setKiteHint(hintMessage, 3.2);
      this.pushHudSnapshot(true);
    }
  }

  private handleLoseKite(reason: 'wire' | 'manual'): void {
    if (reason === 'wire') {
      this.audio.playLineCut();
    }
    this.detachPlayerKiteToVoada(
      reason === 'wire' ? 0.65 : 0.08,
      reason === 'wire'
        ? 'Linha arrebentou no fio! Aproxime-se da linha caída e use [T] PUXAR LINHA.'
        : 'Pipa solta! Recolhendo linha restante...',
      { reason },
    );
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const targetEl = e.target as HTMLElement | null;
    const isTypingInInput =
      targetEl instanceof HTMLInputElement ||
      targetEl instanceof HTMLTextAreaElement ||
      targetEl instanceof HTMLSelectElement;

    if (e.code === 'F10' && !e.repeat) {
      e.preventDefault();
      this.callbacks.onToggleEditorRequested?.();
      return;
    }

    if (isTypingInInput) {
      return;
    }

    if (e.code === 'KeyM' && !e.repeat) {
      this.callbacks.onToggleMute();
      return;
    }

    if (this.phase === 'editor') {
      this.heldKeys.add(e.code);
      return;
    }

    if (this.phase === 'playing') {
      const kb = this.settings.keybinds;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) {
          this.exitPointerLock();
          this.callbacks.onPauseRequested();
        }
        return;
      }
      if (e.code === kb.inventory && !e.repeat) {
        this.exitPointerLock();
        this.callbacks.onOpenInventory();
        return;
      }
      if (e.code === 'KeyG' && !e.repeat) {
        if (this.isDrivingCar) {
          this.switchCarSeat();
        } else if (isNearBikeShopCounter(this.player)) {
          this.bikeRideState.isRiding = false;
          this.bikeRideState.speedMps = 0;
          this.exitPointerLock();
          this.callbacks.onOpenBikeShop();
        } else if (isNearBambooShopCounter(this.player.x, this.player.z, this.player.y)) {
          this.bikeRideState.isRiding = false;
          this.bikeRideState.speedMps = 0;
          this.isDrivingCar = false;
          this.playerCarState.speed = 0;
          this.exitPointerLock();
          this.callbacks.onOpenBambooShop();
        } else if (isNearShopCounter(this.player) || this.isNearF10KiteStall()) {
          this.bikeRideState.isRiding = false;
          this.bikeRideState.speedMps = 0;
          this.exitPointerLock();
          this.callbacks.onOpenShop();
        } else if (this.isNearCarSpawner()) {
          this.bikeRideState.isRiding = false;
          this.bikeRideState.speedMps = 0;
          this.exitPointerLock();
          this.callbacks.onOpenCarSpawner?.();
        }
        return;
      }
      if (e.code === kb.carToggle && !e.repeat) {
        this.togglePlayerCar();
        return;
      }
      if (e.code === 'KeyB' && !e.repeat) {
        if (this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha) {
          this.handleTieRecoveredLineToCarretilha();
          return;
        }
        if (this.recoveredVoada && this.recoveredVoada.isTiedToCarretilha) {
          this.setKiteHint(
            'Esta linha já está amarrada à sua carretilha! Recolha [R] ou controle no ar.',
            2.4,
          );
          this.pushHudSnapshot(true);
          return;
        }
        if (
          this.kitePhysics.mode === 'flying' ||
          (!this.bikeRideState.isRiding && this.inventoryState.ownedBikes.length === 0)
        ) {
          this.handleTieRecoveredLineToCarretilha();
          return;
        }
      }
      if (e.code === kb.bikeToggle && !e.repeat) {
        this.toggleBikeMount();
        return;
      }
      if (e.code === 'KeyC' && !e.repeat) {
        this.toggleCameraMode();
        return;
      }
      if (
        (e.code === 'Digit1' ||
          e.code === 'Digit2' ||
          e.code === 'Digit3' ||
          e.code === 'Digit4') &&
        !e.repeat
      ) {
        if (this.isDrivingCar) {
          const seatIdx =
            e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : e.code === 'Digit3' ? 2 : 3;
          this.switchCarSeat(seatIdx);
          return;
        }
        if (e.code === 'Digit4') return;
        const idx = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : 2;
        const spec = BAMBOO_CATALOG[idx];
        if (spec) {
          if ((this.inventoryState.ownedBamboos ?? []).includes(spec.id)) {
            this.inventoryState = toggleEquipBamboo(this.inventoryState, spec.id);
            saveInventoryToStorage(this.inventoryState);
            const nowEq = getEquippedBambooSpec(this.inventoryState);
            this.preferredFootTool = nowEq
              ? 'bamboo'
              : getEquippedMarimba(this.inventoryState)
                ? 'marimba'
                : null;
            this.setKiteHint(
              nowEq
                ? `${nowEq.name} na mão! [F] ou Clique para cutucar galhos.`
                : 'Bambu guardado.',
              2.4,
            );
            this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
            this.pushHudSnapshot(true);
          } else {
            this.setKiteHint(
              `Você ainda não tem ${spec.name}. Compre na Barraca de Bambu do Festival!`,
              2.6,
            );
            this.pushHudSnapshot(true);
          }
        }
        return;
      }
      if (e.code === kb.bambooPoke && !e.repeat) {
        if (getEquippedBambooSpec(this.inventoryState)) {
          this.preferredFootTool = 'bamboo';
        }
        this.triggerBambooPoke();
        return;
      }
      if (e.code === kb.marimbaUse) {
        if (
          !this.isDrivingCar &&
          !this.bikeRideState.isRiding &&
          this.kitePhysics.mode !== 'flying' &&
          !this.groundPickupAnim &&
          !this.kiteLaunchAnim &&
          !this.kiteCollectAnim
        ) {
          const equippedMarimba = getEquippedMarimba(this.inventoryState);
          if (!equippedMarimba) {
            if (!e.repeat) {
              this.setKiteHint(
                'Compre ou equipe uma Marimba na Loja do Seu Zé / Inventário [I]!',
                2.6,
              );
              this.pushHudSnapshot(true);
            }
          } else {
            this.preferredFootTool = 'marimba';
            this.marimbaHeldFromKey = true;
            if (this.marimbaPhysics.phase === 'idle') {
              if (!e.repeat) {
                startMarimbaCharge(this.marimbaPhysics);
                this.pushHudSnapshot(true);
              }
            } else if (
              this.marimbaPhysics.phase === 'flying' ||
              this.marimbaPhysics.phase === 'snagged_target' ||
              this.marimbaPhysics.phase === 'reeling'
            ) {
              if (!e.repeat) {
                this.marimbaReelPulseQueued = true;
              }
              startMarimbaReel(this.marimbaPhysics);
              this.pushHudSnapshot(true);
            }
          }
        }
        return;
      }
      if (e.code === kb.pullLine) {
        this.heldKeys.add(e.code);
        if (!e.repeat && !this.recoveredVoada) {
          this.handleAttemptGrabVoadaLine();
        }
        return;
      }
      if (e.code === kb.reelCollect) {
        this.heldKeys.add(e.code);
        this.autoCollectingKite = false;
        if (!e.repeat && this.kitePhysics.mode === 'flying' && canCollectKite(this.kitePhysics, this.player)) {
          this.startKiteCollectAnimation();
        }
        return;
      }
      if (e.code === kb.launchOrCatch && !e.repeat) {
        this.handleLaunchKite();
        return;
      }
      if (e.code === 'KeyK' && !e.repeat) {
        this.handleLoseKite('manual');
        return;
      }
      if (e.code === kb.zoomIn && !e.repeat) {
        nudgeCameraZoom(this.cameraZoom, ZOOM_TAP_STEP * this.settings.zoomSensitivity);
      }
      if (e.code === kb.zoomOut && !e.repeat) {
        nudgeCameraZoom(this.cameraZoom, -ZOOM_TAP_STEP * this.settings.zoomSensitivity);
      }
      if (e.code === 'Space' && !e.repeat) {
        this.jumpQueued = true;
      }
      this.heldKeys.add(e.code);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
    if (e.code === this.settings.keybinds.marimbaUse && this.marimbaHeldFromKey) {
      this.marimbaHeldFromKey = false;
      if (this.phase === 'playing' && this.marimbaPhysics.phase === 'charging') {
        this.releasePlayerMarimbaThrow();
      }
    }
  };

  private onWindowBlur = (): void => {
    this.clearInputs();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearInputs();
    }
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (locked && !this.pointerLocked) {
      this.skipNextLockedMove = true;
    }
    this.pointerLocked = locked;
    this.pushHudSnapshot(true);
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing' || this.phase === 'editor') {
      e.preventDefault();
    }
  };

  private onWindowContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing' || this.phase === 'editor') {
      e.preventDefault();
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase === 'editor') {
      if (e.target === this.renderer.domElement) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? Math.PI / 12 : -Math.PI / 12;
        this.callbacks.onEditorRotateDelta?.(delta);
      }
      return;
    }
    if (this.phase !== 'playing') return;
    e.preventDefault();
    if (this.kitePhysics.mode !== 'flying') return;
    const steps = Math.max(0.65, Math.min(4.5, Math.abs(e.deltaY) / 88));
    if (e.deltaY < 0) {
      this.autoCollectingKite = false;
      this.letOutAccum += steps;
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase === 'editor') {
      if (e.button === 0) {
        this.editorMouseDownPos = { x: e.clientX, y: e.clientY };
        this.editorLastHit = this.raycastEditorGround(e.clientX, e.clientY);
        this.updateEditorGizmos();
      } else if (e.button === 1 || e.button === 2) {
        e.preventDefault();
        this.editorRotating = true;
        this.editorLastX = e.clientX;
        this.editorLastY = e.clientY;
      }
      return;
    }

    if (this.phase !== 'playing') return;
    this.audio.unlock();

    if (e.button === 0) {
      if (this.groundPickupAnim || this.kiteLaunchAnim || this.kiteCollectAnim) {
        return;
      }
      this.autoCollectingKite = false;
      const equippedBamboo = getEquippedBambooSpec(this.inventoryState);
      const equippedMarimba = getEquippedMarimba(this.inventoryState);
      const onFootReady =
        this.kitePhysics.mode !== 'flying' &&
        !this.isDrivingCar &&
        !this.bikeRideState.isRiding;
      const useMarimbaMouse =
        onFootReady &&
        Boolean(equippedMarimba) &&
        (this.marimbaPhysics.phase !== 'idle' ||
          !equippedBamboo ||
          this.preferredFootTool === 'marimba');

      if (useMarimbaMouse) {
        this.preferredFootTool = 'marimba';
        this.marimbaHeldFromMouse = true;
        if (this.marimbaPhysics.phase === 'idle') {
          startMarimbaCharge(this.marimbaPhysics);
          this.pushHudSnapshot(true);
        } else if (
          this.marimbaPhysics.phase === 'flying' ||
          this.marimbaPhysics.phase === 'snagged_target' ||
          this.marimbaPhysics.phase === 'reeling'
        ) {
          this.marimbaReelPulseQueued = true;
          startMarimbaReel(this.marimbaPhysics);
          this.pushHudSnapshot(true);
        }
      } else if (onFootReady && equippedBamboo) {
        this.preferredFootTool = 'bamboo';
        this.triggerBambooPoke();
      } else {
        // Left mouse button pressed -> Puxão on hold / Desbique on click
        if (this.settings.pullMode === 'toggle') {
          this.lmbDown = !this.lmbDown;
          this.kiteInputAudio.onToggleChanged(this.kitePhysics.mode === 'flying', this.lmbDown);
        } else {
          this.lmbDown = true;
          this.kiteInputAudio.onPressStart(this.kitePhysics.mode === 'flying');
        }
      }

      // Request Pointer Lock on desktop clicks when not yet locked
      if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
        try {
          const res = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
          if (res && typeof res.catch === 'function') {
            res.catch(() => {
              // Ignore if blocked by iframe/browser policy
            });
          }
        } catch {
          // Ignore
        }
      }
    } else if (e.button === 1) {
      e.preventDefault();
      this.isMiddleDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else if (e.button === 2) {
      // Right mouse button (1 click): toggle kite spin ON / OFF (returns smoothly upright when stopped)
      e.preventDefault();
      this.rmbDown = true;
      if (this.kitePhysics.mode === 'flying') {
        this.spinToggled = !this.spinToggled;
        this.pushHudSnapshot(true);
      }
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase === 'editor') {
      if (this.editorRotating) {
        const dx = Math.max(-60, Math.min(60, e.clientX - this.editorLastX));
        const dy = Math.max(-60, Math.min(60, e.clientY - this.editorLastY));
        this.editorLastX = e.clientX;
        this.editorLastY = e.clientY;
        const twoPi = Math.PI * 2;
        this.editorCam.yaw = (((this.editorCam.yaw - dx * 0.0042) % twoPi) + twoPi) % twoPi;
        this.editorCam.pitch = Math.max(-1.42, Math.min(1.15, this.editorCam.pitch - dy * 0.0042));
        this.syncCameraForPhase();
      }
      if (e.target === this.renderer.domElement) {
        this.editorLastHit = this.raycastEditorGround(e.clientX, e.clientY);
        this.updateEditorGizmos();
        if (this.isSoftwareGl) {
          this.renderFrame();
        }
      }
      return;
    }

    if (this.phase !== 'playing') return;
    const zoomSens =
      computeZoomSensitivityMultiplier(this.cameraZoom.currentZoom) *
      (0.75 + 0.25 * this.settings.zoomSensitivity);
    const ySign = this.settings.invertY ? -1 : 1;

    if (this.pointerLocked) {
      if (this.skipNextLockedMove) {
        this.skipNextLockedMove = false;
        return;
      }
      const mx = Math.max(-55, Math.min(55, e.movementX));
      const my = Math.max(-55, Math.min(55, e.movementY)) * ySign;
      this.applyPlayingLookDelta(mx, my, this.settings.sensitivity * zoomSens);
    } else if (this.isMiddleDragging) {
      const dx = Math.max(-55, Math.min(55, e.clientX - this.lastMouseX));
      const dy = Math.max(-55, Math.min(55, e.clientY - this.lastMouseY)) * ySign;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.applyPlayingLookDelta(dx * 1.4, dy * 1.4, this.settings.sensitivity * zoomSens);
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (this.phase === 'editor') {
      if (e.button === 1 || e.button === 2) {
        this.editorRotating = false;
      } else if (e.button === 0 && e.target === this.renderer.domElement) {
        const dragDist = Math.hypot(
          e.clientX - this.editorMouseDownPos.x,
          e.clientY - this.editorMouseDownPos.y,
        );
        if (dragDist < 6 && this.adminAuthorized) {
          const hit = this.raycastEditorGround(e.clientX, e.clientY);
          if (hit) {
            this.editorLastHit = hit;
            this.updateEditorGizmos();
            this.callbacks.onEditorWorldClick?.({
              ...hit,
              shiftKey: e.shiftKey,
            });
          }
        }
      }
      return;
    }

    if (e.button === 0) {
      if (this.marimbaHeldFromMouse) {
        this.marimbaHeldFromMouse = false;
        if (this.marimbaPhysics.phase === 'charging') {
          this.releasePlayerMarimbaThrow();
        }
      }
      if (this.settings.pullMode !== 'toggle') {
        this.lmbDown = false;
        this.kiteInputAudio.onPressEnd(this.kitePhysics.mode === 'flying');
      }
    } else if (e.button === 1) {
      this.isMiddleDragging = false;
    } else if (e.button === 2) {
      this.rmbDown = false;
    }
  };

  public clearInputs(): void {
    this.heldKeys.clear();
    this.jumpQueued = false;
    this.isMiddleDragging = false;
    this.editorRotating = false;
    this.lmbDown = false;
    this.rmbDown = false;
    this.marimbaHeldFromKey = false;
    this.marimbaHeldFromMouse = false;
    this.marimbaHeldFromTouch = false;
    this.marimbaReelPulseQueued = false;
    this.kiteInputAudio.reset();
    this.cameraZoom = createInitialCameraZoomState();
    this.reelInAccum = 0;
    this.reelInHoldTimer = 0;
    this.letOutAccum = 0;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchWalkHeld = false;
    this.touchSprintActive = false;
    this.touchJumpQueued = false;
    this.touchJumpHeld = false;
    this.touchPullHeld = false;
    this.touchPullLineHeld = false;
    this.touchDesbiqueStage = 'idle';
    this.touchZoomInHeld = false;
    this.touchZoomOutHeld = false;
    this.touchTenteioSide = 0;
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.pointerLocked = false;
  }

  private isMenuTourPhase(phase: GamePhase): boolean {
    return (
      phase === 'initial_loading' ||
      phase === 'lobby' ||
      phase === 'map_loading' ||
      phase === 'exited' ||
      phase === 'title'
    );
  }

  private isLobbyShowcasePhase(phase: GamePhase): boolean {
    return (
      phase === 'initial_loading' ||
      phase === 'lobby' ||
      phase === 'exited' ||
      phase === 'title'
    );
  }

  private syncShowcaseVisibilityAndSky(): void {
    const inShowcase = this.isLobbyShowcasePhase(this.phase);
    if (this.lobbyShowcase) {
      this.lobbyShowcase.root.visible = inShowcase;
      if (inShowcase) {
        this.lobbyShowcase.update(this.tourTime, 0.016);
      }
    }

    this.updateTerrainChunkCulling();
    if (this.editableWorldGroup) this.editableWorldGroup.visible = !inShowcase;
    if (this.bikeShopGroup && inShowcase) this.bikeShopGroup.visible = false;
    if (this.bambooShopGroup && inShowcase) this.bambooShopGroup.visible = false;
    if (this.trafficManager) this.trafficManager.root.visible = !inShowcase;
    const carEnabled = isPlayerCarEnabledOnMap(this.activeMapId);
    if (this.playerCarVisual) this.playerCarVisual.group.visible = !inShowcase && carEnabled;
    if (this.carSpawnerMarker) this.carSpawnerMarker.group.visible = !inShowcase && carEnabled;
    if (this.festivalWorld) this.festivalWorld.root.visible = !inShowcase;
    if (this.forestKiteManager) this.forestKiteManager.root.visible = !inShowcase;
    if (this.decorativeKitesManager) this.decorativeKitesManager.root.visible = !inShowcase;
    if (this.morrosVegetation) this.morrosVegetation.group.visible = !inShowcase;
    if (this.pipaoWorld) this.pipaoWorld.root.visible = !inShowcase;
    if (this.dustPoints) this.dustPoints.visible = !inShowcase && !this.settings.reducedParticles;

    if (inShowcase) {
      if (this.kite) this.kite.group.visible = false;
      if (this.rabiola) this.rabiola.setVisible(false);
      if (this.physicalLine) this.physicalLine.lineMesh.visible = false;
      if (this.cabrestoMesh) this.cabrestoMesh.visible = false;
      if (this.firstPersonRig) this.firstPersonRig.rootGroup.visible = false;
      if (this.marimbaLineMesh) this.marimbaLineMesh.visible = false;
      if (this.marimbaTipVisual) this.marimbaTipVisual.group.visible = false;
    }

    if (this.skyDomeMat) {
      if (this.phase === 'initial_loading') {
        // Golden warm sunrise glow matching Reference Panel 1
        this.skyDomeMat.uniforms.uNightMix.value = 0;
        this.skyDomeMat.uniforms.uHorizonColor.value.setHex(0xf7be84);
        this.skyDomeMat.uniforms.uMidColor.value.setHex(0x63a1e2);
        this.skyDomeMat.uniforms.uZenithColor.value.setHex(0x1f5dc2);
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.setHex(0xeec79c);
          this.baseFogDensity = 0.00075;
          this.scene.fog.density = this.baseFogDensity;
        }
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.setHex(0xeec79c);
        }
        const sunPhi = THREE.MathUtils.degToRad(90 - 24);
        const sunTheta = THREE.MathUtils.degToRad(-145);
        this.sunDir.setFromSphericalCoords(1, sunPhi, sunTheta).normalize();
        this.skyDomeMat.uniforms.uSunDir.value.copy(this.sunDir);
        this.applyDaylightRig();
      } else if (inShowcase) {
        // Bright sunny Brazilian daytime blue sky matching Reference Panel 2
        this.skyDomeMat.uniforms.uNightMix.value = 0;
        this.skyDomeMat.uniforms.uHorizonColor.value.setHex(0xb8e1ff);
        this.skyDomeMat.uniforms.uMidColor.value.setHex(0x3a86e8);
        this.skyDomeMat.uniforms.uZenithColor.value.setHex(0x1453bc);
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.setHex(0xc6e5ff);
          this.baseFogDensity = 0.00055;
          this.scene.fog.density = this.baseFogDensity;
        }
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.setHex(0xc6e5ff);
        }
        const sunPhi = THREE.MathUtils.degToRad(90 - 46);
        const sunTheta = THREE.MathUtils.degToRad(132);
        this.sunDir.setFromSphericalCoords(1, sunPhi, sunTheta).normalize();
        this.skyDomeMat.uniforms.uSunDir.value.copy(this.sunDir);
        this.applyDaylightRig();
      } else if (this.settings.skyTimeMode === 'noite') {
        // Starry night gameplay sky (highlights luminous silks naturally without blinding surroundings)
        this.skyDomeMat.uniforms.uNightMix.value = 1;
        this.skyDomeMat.uniforms.uHorizonColor.value.setHex(NIGHT_SKY_CONSTANTS.horizonHex);
        this.skyDomeMat.uniforms.uMidColor.value.setHex(NIGHT_SKY_CONSTANTS.midHex);
        this.skyDomeMat.uniforms.uZenithColor.value.setHex(NIGHT_SKY_CONSTANTS.zenithHex);
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.setHex(NIGHT_SKY_CONSTANTS.horizonHex);
          this.baseFogDensity = NIGHT_SKY_CONSTANTS.fogDensity;
          this.scene.fog.density =
            this.baseFogDensity *
            (this.phase === 'editor' ? 1.0 : this.activeProfile.fogDensityScale);
        }
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.setHex(NIGHT_SKY_CONSTANTS.horizonHex);
        }
        const moonPhi = THREE.MathUtils.degToRad(90 - 38);
        const moonTheta = THREE.MathUtils.degToRad(146);
        this.sunDir.setFromSphericalCoords(1, moonPhi, moonTheta).normalize();
        this.skyDomeMat.uniforms.uSunDir.value.copy(this.sunDir);
        if (this.sunLight) {
          this.sunLight.color.setHex(0x9bc5ff);
          this.sunLight.intensity = 0.62;
        }
        if (this.skyFillLight) {
          this.skyFillLight.color.setHex(0x3b82f6);
          this.skyFillLight.intensity = 0.28;
        }
        if (this.hemiLight) {
          this.hemiLight.color.setHex(0x284b8c);
          this.hemiLight.groundColor.setHex(0x0b1220);
          this.hemiLight.intensity = 0.42;
        }
        this.scene.environmentIntensity = 0.25;
        this.renderer.toneMappingExposure = 1.07;
      } else {
        // Restore gameplay sky & sun constants untouched
        this.skyDomeMat.uniforms.uNightMix.value = 0;
        this.skyDomeMat.uniforms.uHorizonColor.value.setHex(SUN_SKY_CONSTANTS.horizonHex);
        this.skyDomeMat.uniforms.uMidColor.value.setHex(SUN_SKY_CONSTANTS.midHex);
        this.skyDomeMat.uniforms.uZenithColor.value.setHex(SUN_SKY_CONSTANTS.zenithHex);
        if (this.scene.fog instanceof THREE.FogExp2) {
          this.scene.fog.color.setHex(SUN_SKY_CONSTANTS.horizonHex);
          this.baseFogDensity = SUN_SKY_CONSTANTS.fogDensity;
          this.scene.fog.density =
            this.baseFogDensity *
            (this.phase === 'editor' ? 1.0 : this.activeProfile.fogDensityScale);
        }
        if (this.scene.background instanceof THREE.Color) {
          this.scene.background.setHex(SUN_SKY_CONSTANTS.horizonHex);
        }
        const sunPhi = THREE.MathUtils.degToRad(90 - 44);
        const sunTheta = THREE.MathUtils.degToRad(138);
        this.sunDir.setFromSphericalCoords(1, sunPhi, sunTheta).normalize();
        this.skyDomeMat.uniforms.uSunDir.value.copy(this.sunDir);
        this.applyDaylightRig();
      }
    }
  }

  private applyDaylightRig(): void {
    this.renderer.toneMappingExposure = 1.03;
    if (this.sunLight) {
      this.sunLight.color.setHex(0xfff2dc);
      this.sunLight.intensity = 2.52;
    }
    if (this.skyFillLight) {
      this.skyFillLight.color.setHex(0x9bcaff);
      this.skyFillLight.intensity = 0.46;
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(0x82bdf2);
      this.hemiLight.groundColor.setHex(0x7a624a);
      this.hemiLight.intensity = 0.92;
    }
    this.scene.environmentIntensity = 0.72;
  }

  public unlockAudio(): void {
    this.audio.unlock(this.phase === 'playing');
    this.audio.applySettings(this.settings);
  }

  public getActiveMapId(): PlayableMapId {
    return this.activeMapId;
  }

  public async prepareMapLoad(
    mapId: PlayableMapId,
    onProgress: (pct: number, detail: string) => void,
  ): Promise<boolean> {
    const mySeq = ++this.mapLoadSeq;
    const def = getMapDefinition(mapId);
    const waitYield = (ms = 55) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    if (this.disposed) return false;
    this.mapLoadInProgress = true;
    try {
      // 1-2. Register selected mapId and ensure initial server map sync finished before filtering
      this.activeMapId = mapId;
      this.hasExplicitUrlPose = false;
      if (this.initialServerMapPromise) {
        await this.initialServerMapPromise;
      }
      if (this.disposed || this.mapLoadSeq !== mySeq) return false;

      // 3. Unload previous map completely before loading the selected map
      onProgress(10, `Liberando mapa anterior e preparando ${def.name}...`);
      this.unloadActiveMap();
      this.activeMapId = mapId;
      const equipped = getEquippedKite(this.inventoryState);
      if (equipped && !isKiteModelAllowedInMap(equipped.modelId, mapId)) {
        this.unequipCurrentKite();
      }
      await waitYield(45);
      if (this.disposed || this.mapLoadSeq !== mySeq) return false;

      // 4-5. Load selected map data, terrain, landmarks, and editable world layers
      onProgress(32, `Gerando terreno e relevo exclusivo de ${def.name}...`);
      this.applyScopedMapToWorldData(mapId);
      this.buildTerrainChunksForMap(mapId);
      await waitYield(50);
      if (this.disposed || this.mapLoadSeq !== mySeq) return false;

      onProgress(
        62,
        mapId === 'pipao_rabioludo'
          ? 'Carregando canavial, estradas de terra e arena aberta...'
          : mapId === 'festival'
            ? 'Montando estacionamento, barracas, Barraca de Bambu e mata...'
            : mapId === 'morros_estrada'
              ? 'Carregando morros, estrada de terra pintada e pipas presas ao vento...'
              : 'Carregando bairro, campinho do alto, favela e morro...',
      );
      this.buildMapExclusiveLandmarksAndManagers(mapId);
      this.rebuildEditableWorldLayers(true);
      this.activeMapId = mapId;
      this.activeMapLoaded = mapId;
      await waitYield(50);
      if (this.disposed || this.mapLoadSeq !== mySeq) return false;

      // 6-7. Locate map's own SpawnPoint AFTER full map load and position player there
      this.resetPlayerPosition(mapId);

      // 8. Initialize remaining map systems, sync new map camera & frustum BEFORE proximity culling, NPCs, and first rendered frame
      this.syncCameraForPhase();
      this.updateCameraFrustum();
      this.updateWorldZoneProximityVisibility(this.player.x, this.player.z);
      for (const chunk of this.terrainChunks) {
        chunk.mesh.visible =
          Math.hypot(chunk.cx - this.player.x, chunk.cz - this.player.z) < 2450;
      }
      this.pipaoWorld?.update(this.tourTime, this.player.x, this.player.z, true);
      this.festivalWorld?.update(this.tourTime, this.player.z, { playerX: this.player.x });
      this.trafficManager?.update(0.016, this.player.x, this.player.z);

      onProgress(86, 'Sincronizando pipeiros, vento e shaders...');
      this.syncLiveNpcManagers(true);
      this.syncCameraForPhase();
      this.updateCameraFrustum();
      if (!this.isSoftwareGl) {
        try {
          this.renderer.compile(this.scene, this.camera);
        } catch (compileErr) {
          console.warn('[MapLoad] Shader precompile warning:', compileErr);
        }
      }
      this.renderFrame();
      await waitYield(50);
      if (this.disposed || this.mapLoadSeq !== mySeq) return false;

      onProgress(100, 'Tudo pronto!');
      return this.activeMapId === mapId && this.activeMapLoaded === mapId;
    } finally {
      if (this.mapLoadSeq === mySeq) {
        this.mapLoadInProgress = false;
      }
    }
  }

  public setPhase(nextPhase: GamePhase): void {
    const prevPhase = this.phase;
    this.phase = nextPhase;
    if (nextPhase !== 'playing') {
      this.kiteLaunchAnim = null;
      this.kiteCollectAnim = null;
      this.autoCollectingKite = false;
      this.groundPickupAnim = null;
      this.cameraCrouchOffsetY = 0;
    }
    if (nextPhase === 'playing') {
      if (this.activeMapLoaded !== this.activeMapId) {
        this.loadMapWorldResources(this.activeMapId);
        if (!this.hasExplicitUrlPose) {
          this.resetPlayerPosition(this.activeMapId);
        } else {
          this.playerCarState = {
            ...this.playerCarState,
            ...getMapCarSpawnerAnchor(this.activeMapId),
            y: surfaceHeightAt(
              getMapCarSpawnerAnchor(this.activeMapId).x,
              getMapCarSpawnerAnchor(this.activeMapId).z,
            ),
          };
          this.playerCarVisual?.sync(this.playerCarState, false);
        }
      }
      this.clearInputs();
      this.audio.unlock();
      if (this.editorNpcsGroup) {
        this.editorNpcsGroup.visible = false;
      }
      const neededBotRebuild =
        prevPhase === 'editor' || !this.botManager || !this.hunterManager;
      this.syncLiveNpcManagers(false);
      if (prevPhase === 'editor') {
        this.updateWorldZoneProximityVisibility(this.player.x, this.player.z);
        if (neededBotRebuild) {
          this.botManager?.prewarmShaders((obj) => {
            this.renderer.compile(obj, this.camera, this.scene);
          });
          if (!this.isSoftwareGl) {
            this.renderer.compile(this.scene, this.camera);
          }
        }
      }
      // Entering play from menu/loading must not auto-fly a kite when none is equipped
      if (this.isMenuTourPhase(prevPhase) && !getEquippedKite(this.inventoryState)) {
        this.kitePhysics.mode = 'stowed';
      }
      this.updateEditorGizmos();
      this.syncShowcaseVisibilityAndSky();
      this.syncCameraForPhase();
      this.syncKiteVisuals(0.016, false);
      this.renderFrame();
      this.pushHudSnapshot(true);
    } else if (nextPhase === 'editor') {
      if (this.activeMapLoaded !== this.activeMapId) {
        this.loadMapWorldResources(this.activeMapId);
      }
      this.exitPointerLock();
      this.clearInputs();
      this.audio.pauseAmbience();
      if (prevPhase !== 'editor') {
        this.disposeLiveNpcManagers();
        this.syncEditorNpcsLayer();
        const groundAtPlayer = terrainHeightAt(this.player.x, this.player.z);
        this.editorCam = {
          x: this.player.x,
          y: Math.max(this.player.y + 18, groundAtPlayer + 18),
          z: this.player.z + 20,
          yaw: this.player.yaw,
          pitch: -0.45,
        };
        this.updateWorldZoneProximityVisibility(this.editorCam.x, this.editorCam.z);
      }
      if (Math.abs(this.camera.fov - 72) > 0.05) {
        this.camera.fov = 72;
        this.camera.updateProjectionMatrix();
      }
      if (this.firstPersonRig) {
        this.firstPersonRig.rootGroup.visible = false;
      }
      if (this.playerCharacterRig) {
        this.playerCharacterRig.group.visible = false;
      }
      if (this.playerBikeVisual) {
        this.playerBikeVisual.group.visible = false;
      }
      if (this.marimbaLineMesh) {
        this.marimbaLineMesh.visible = false;
      }
      if (this.marimbaTipVisual) {
        this.marimbaTipVisual.group.visible = false;
      }
      this.syncShowcaseVisibilityAndSky();
      this.syncCameraForPhase();
      this.camera.updateMatrixWorld(true);
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.editorLastHit = this.raycastEditorGround(
          rect.left + rect.width * 0.5,
          rect.top + rect.height * 0.56,
        );
      }
      this.refreshEditorPreviewVisual();
      this.updateEditorGizmos();
      this.renderFrame();
    } else {
      if (this.editorNpcsGroup) {
        this.editorNpcsGroup.visible = false;
      }
      if (!this.isLobbyShowcasePhase(nextPhase) && nextPhase !== 'map_loading') {
        if (this.activeMapLoaded === this.activeMapId) {
          this.syncLiveNpcManagers(false);
        }
        if (prevPhase === 'editor') {
          this.updateWorldZoneProximityVisibility(this.player.x, this.player.z);
        }
      }
      if (this.isMenuTourPhase(nextPhase) && !getEquippedKite(this.inventoryState)) {
        // Keep demo kite prepared for map loading or spawn without touching gameplay inventory
        this.spinToggled = false;
        this.kitePhysics = createInitialKiteState(this.player);
        this.rebuildKiteMeshFromConfig(createDefaultCustomization());
        this.rabiola?.setTotalLengthMeters(10);
      }
      this.exitPointerLock();
      this.clearInputs();
      this.audio.pauseAmbience();
      this.updateEditorGizmos();
      this.syncShowcaseVisibilityAndSky();
      this.syncCameraForPhase();
      this.renderFrame();
    }
  }

  private syncCameraForPhase(): void {
    if (this.phase === 'map_loading' && this.activeMapId === 'pipao_rabioludo') {
      const t = this.tourTime * 0.12;
      _vecA.set(780 + Math.sin(t) * 24, 34 + Math.sin(t * 0.9) * 3, 2065 + Math.cos(t * 0.7) * 20);
      _vecB.set(1120, 18, 2088);
      this.camera.position.copy(_vecA);
      this.camera.lookAt(_vecB);
    } else if (this.phase === 'map_loading' && this.activeMapId === 'festival') {
      const t = this.tourTime * 0.12;
      _vecA.set(Math.sin(t) * 22, 44 + Math.sin(t * 0.8) * 3, 2675 + Math.cos(t * 0.6) * 14);
      _vecB.set(0, 12, 2940);
      this.camera.position.copy(_vecA);
      this.camera.lookAt(_vecB);
    } else if (this.isLobbyShowcasePhase(this.phase)) {
      const swayX = Math.sin(this.tourTime * 0.18) * 0.65;
      const swayY = Math.sin(this.tourTime * 0.24) * 0.1;
      _vecA.set(
        LOBBY_SHOWCASE_ORIGIN.x - 0.8 + swayX,
        2.7 + swayY,
        LOBBY_SHOWCASE_ORIGIN.z + 39.5,
      );
      _vecB.set(
        LOBBY_SHOWCASE_ORIGIN.x + 2.2,
        6.1,
        LOBBY_SHOWCASE_ORIGIN.z - 22.0,
      );
      this.camera.position.copy(_vecA);
      this.camera.lookAt(_vecB);
    } else if (this.isMenuTourPhase(this.phase)) {
      const t = this.tourTime * 0.14;
      const camX = Math.sin(t) * 10 + 1;
      const camZ = 66 + Math.cos(t * 0.75) * 10;
      const camY = 18.5 + Math.sin(t * 1.1) * 2.5;
      _vecA.set(camX, camY, camZ);
      _vecB.set(0, 22.0, -115);
      this.camera.position.copy(_vecA);
      this.camera.lookAt(_vecB);
    } else if (this.phase === 'editor') {
      this.camera.position.set(this.editorCam.x, this.editorCam.y, this.editorCam.z);
      this.camera.rotation.set(this.editorCam.pitch, this.editorCam.yaw, 0, 'YXZ');
    } else {
      this.updatePlayingCamera(0.016, 0, 0);
    }
    if (this.skyDomeMesh) {
      this.skyDomeMesh.position.copy(this.camera.position);
    }
  }

  private disposePlayerBikeVisual(): void {
    if (!this.playerBikeVisual) return;
    this.scene.remove(this.playerBikeVisual.group);
    this.playerBikeVisual.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material.dispose();
        }
      }
    });
    this.playerBikeVisual = null;
  }

  private syncPlayerBackKiteVisual(): void {
    if (!this.playerCharacterRig) return;
    const equipped = getEquippedKite(this.inventoryState);
    if (!equipped) {
      this.playerCharacterRig.setBackKite(null);
      this.playerCharacterRig.setBackKiteVisible(false);
      return;
    }
    this.playerCharacterRig.setBackKite(
      equipped.customization,
      kiteHasRabiola(equipped.modelId),
      [equipped.customization.shapes[0]?.color ?? equipped.customization.silkBaseColor],
    );
    const collectRatio = this.kiteCollectAnim
      ? this.kiteCollectAnim.timer / Math.max(0.01, this.kiteCollectAnim.duration)
      : 1;
    const shouldShow =
      this.kitePhysics.mode === 'stowed' &&
      !this.recoveredVoada &&
      !this.isDrivingCar &&
      !this.kiteLaunchAnim &&
      (!this.kiteCollectAnim || collectRatio >= 0.88);
    this.playerCharacterRig.setBackKiteVisible(shouldShow);
  }

  private applyPlayingLookDelta(deltaX: number, deltaY: number, sensitivity: number): void {
    const sens = 0.0022 * sensitivity;
    const twoPi = Math.PI * 2;
    if (
      this.cameraMode === 'kite_cam' &&
      (this.kitePhysics.mode === 'flying' || this.kitePhysics.mode === 'lost')
    ) {
      let nextOffset = this.kiteCamYawOffset - deltaX * sens;
      nextOffset = ((nextOffset + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
      this.kiteCamYawOffset = nextOffset;
      this.kiteCamPitchOffset = Math.max(
        -0.42,
        Math.min(0.68, this.kiteCamPitchOffset - deltaY * sens),
      );
      return;
    }

    if (this.isDrivingCar) {
      if (this.cameraMode === 'first_person') {
        // Free 360-degree interior inspection (look forward, sides, rear window, dash, roof)
        let nextYaw = this.carCamLookYaw - deltaX * sens;
        nextYaw = ((nextYaw + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
        this.carCamLookYaw = nextYaw;
        this.carCamLookPitch = Math.max(
          -1.22,
          Math.min(1.28, this.carCamLookPitch - deltaY * sens),
        );
      } else {
        // Free GTA 5 360-degree orbit around the car
        let nextOrbitYaw = this.carOrbitYaw - deltaX * sens;
        nextOrbitYaw = ((nextOrbitYaw % twoPi) + twoPi) % twoPi;
        this.carOrbitYaw = nextOrbitYaw;
        this.carOrbitPitch = Math.max(
          -1.08,
          Math.min(0.42, this.carOrbitPitch - deltaY * sens),
        );
      }
      return;
    }

    if (this.cameraMode === 'third_person' || this.cameraMode === 'kite_cam') {
      let nextOrbitYaw = this.thirdPersonOrbitYaw - deltaX * sens;
      nextOrbitYaw = ((nextOrbitYaw % twoPi) + twoPi) % twoPi;
      this.thirdPersonOrbitYaw = nextOrbitYaw;
      this.thirdPersonOrbitPitch = Math.max(
        -1.18,
        Math.min(1.28, this.thirdPersonOrbitPitch - deltaY * sens),
      );
      return;
    }

    applyLookDelta(this.player, deltaX, deltaY, sensitivity);
  }

  private updatePlayingCamera(dt: number, bobX: number, bobY: number): void {
    const safeDt = Math.max(0.001, dt);
    const blend = 1 - Math.exp(-10.5 * safeDt);
    if (this.cameraMode === 'first_person') {
      if (this.isDrivingCar) {
        const seat = getCarSeatSpec(this.activeCarSeatIndex);
        const targetHead = computeGtaCarWindowHeadOffset(
          seat,
          this.carCamLookYaw,
          this.carCamLookPitch,
        );
        this.carHeadLeanX += (targetHead.localX - this.carHeadLeanX) * blend;
        this.carHeadLeanY += (targetHead.localY - this.carHeadLeanY) * blend;
        this.carHeadLeanZ += (targetHead.localZ - this.carHeadLeanZ) * blend;

        carLocalToWorld(
          this.playerCarState,
          seat.localX + this.carHeadLeanX,
          seat.eyeY + this.carHeadLeanY,
          seat.localZ + this.carHeadLeanZ,
          _vecA,
        );
        this.camera.position.copy(_vecA);
        this.camera.rotation.set(
          this.carCamLookPitch,
          this.playerCarState.yaw + this.carCamLookYaw,
          0,
          'YXZ',
        );
      } else if (this.bikeRideState.isRiding) {
        this.camera.position.set(
          this.player.x,
          this.player.y + PLAYER_EYE_HEIGHT + this.bikeRideState.cameraBobY,
          this.player.z,
        );
        this.camera.rotation.set(
          this.player.pitch,
          this.player.yaw,
          this.bikeRideState.cameraTiltRoll,
          'YXZ',
        );
      } else {
        this.camera.position.set(
          this.player.x + Math.cos(this.player.yaw) * bobX,
          this.player.y + PLAYER_EYE_HEIGHT + bobY + this.cameraCrouchOffsetY,
          this.player.z - Math.sin(this.player.yaw) * bobX,
        );
        this.camera.rotation.set(this.player.pitch, this.player.yaw, 0, 'YXZ');
      }
      return;
    }

    if (
      this.cameraMode === 'kite_cam' &&
      (this.kitePhysics.mode === 'flying' || this.kitePhysics.mode === 'lost')
    ) {
      const placement = computeKiteChaseCameraPlacement({
        kiteX: this.kitePhysics.x,
        kiteY: this.kitePhysics.y,
        kiteZ: this.kitePhysics.z,
        kiteScale: this.kiteVisualScale,
        playerX: this.player.x,
        playerY: this.player.y,
        playerZ: this.player.z,
        windX: this.kitePhysics.windX,
        windZ: this.kitePhysics.windZ,
        yawOffset: this.kiteCamYawOffset,
        pitchOffset: this.kiteCamPitchOffset,
        boxColliders: this.worldData.boxColliders,
        cylinderColliders: this.worldData.cylinderColliders,
        colliderQuery: this.colliderQuery,
        groundHeightFn: surfaceHeightAt,
      });

      if (!this.hasKiteCamSmooth) {
        this._kiteCamPosSmooth.set(placement.x, placement.y, placement.z);
        this._kiteCamLookSmooth.set(
          placement.lookAtX,
          placement.lookAtY,
          placement.lookAtZ,
        );
        this.hasKiteCamSmooth = true;
      } else {
        const posBlend = 1 - Math.exp(-7.5 * safeDt);
        const lookBlend = 1 - Math.exp(-9.5 * safeDt);
        this._kiteCamPosSmooth.x +=
          (placement.x - this._kiteCamPosSmooth.x) * posBlend;
        this._kiteCamPosSmooth.y +=
          (placement.y - this._kiteCamPosSmooth.y) * posBlend;
        this._kiteCamPosSmooth.z +=
          (placement.z - this._kiteCamPosSmooth.z) * posBlend;
        this._kiteCamLookSmooth.x +=
          (placement.lookAtX - this._kiteCamLookSmooth.x) * lookBlend;
        this._kiteCamLookSmooth.y +=
          (placement.lookAtY - this._kiteCamLookSmooth.y) * lookBlend;
        this._kiteCamLookSmooth.z +=
          (placement.lookAtZ - this._kiteCamLookSmooth.z) * lookBlend;
      }

      const minSmoothY =
        surfaceHeightAt(
          this._kiteCamPosSmooth.x,
          this._kiteCamPosSmooth.z,
          this._kiteCamPosSmooth.y,
        ) + 1.05;
      if (this._kiteCamPosSmooth.y < minSmoothY) {
        this._kiteCamPosSmooth.y = minSmoothY;
      }

      this.kiteCamLastViewYaw = placement.viewYaw;
      this.camera.position.copy(this._kiteCamPosSmooth);
      this.camera.lookAt(this._kiteCamLookSmooth);
      return;
    }

    if (this.isDrivingCar) {
      const seat = getCarSeatSpec(this.activeCarSeatIndex);
      let relOrbitYaw = (this.carOrbitYaw - this.playerCarState.yaw) % (Math.PI * 2);
      if (relOrbitYaw > Math.PI) relOrbitYaw -= Math.PI * 2;
      if (relOrbitYaw < -Math.PI) relOrbitYaw += Math.PI * 2;
      const targetHead = computeGtaCarWindowHeadOffset(seat, relOrbitYaw, 0);
      this.carHeadLeanX += (targetHead.localX * 0.65 - this.carHeadLeanX) * blend;
      this.carHeadLeanY += (targetHead.localY * 0.65 - this.carHeadLeanY) * blend;
      this.carHeadLeanZ += (targetHead.localZ * 0.65 - this.carHeadLeanZ) * blend;
    }

    const desiredDist = this.isDrivingCar
      ? 4.65
      : this.bikeRideState.isRiding
        ? 3.15
        : this.cameraMode === 'kite_cam'
          ? 3.2
          : 2.75;
    const pivotX = this.isDrivingCar ? this.playerCarState.x : this.player.x;
    const pivotY = this.isDrivingCar
      ? this.playerCarState.y + 1.18
      : this.player.y + 1.44 + this.cameraCrouchOffsetY * 0.65;
    const pivotZ = this.isDrivingCar ? this.playerCarState.z : this.player.z;
    const viewYaw = this.isDrivingCar ? this.carOrbitYaw : this.thirdPersonOrbitYaw;
    const viewPitch = this.isDrivingCar
      ? this.carOrbitPitch
      : this.cameraMode === 'kite_cam'
        ? Math.min(-0.22, this.thirdPersonOrbitPitch)
        : this.thirdPersonOrbitPitch;

    const placement = computeThirdPersonCameraPlacement({
      pivotX,
      pivotY,
      pivotZ,
      yaw: viewYaw,
      pitch: viewPitch,
      desiredDistance: desiredDist,
      minDistance: this.isDrivingCar ? 2.55 : 0.62,
      shoulderOffsetX: this.isDrivingCar ? 0 : 0.24,
      playerCapsuleRadius: this.isDrivingCar ? 0 : 0.44,
      boxColliders: this.worldData.boxColliders,
      cylinderColliders: this.worldData.cylinderColliders,
      colliderQuery: this.colliderQuery,
      groundHeightFn: surfaceHeightAt,
    });

    if (placement.effectiveDistance <= this.thirdPersonDistSmooth) {
      this.thirdPersonDistSmooth = placement.effectiveDistance;
    } else {
      this.thirdPersonDistSmooth +=
        (placement.effectiveDistance - this.thirdPersonDistSmooth) *
        (1 - Math.exp(-8.5 * safeDt));
    }

    let camX = placement.x;
    let camY = placement.y;
    let camZ = placement.z;
    if (
      placement.effectiveDistance > 0.05 &&
      this.thirdPersonDistSmooth < placement.effectiveDistance - 0.01
    ) {
      const ratio = this.thirdPersonDistSmooth / placement.effectiveDistance;
      const rightX = Math.cos(viewYaw);
      const rightZ = -Math.sin(viewYaw);
      const originX = pivotX + rightX * (this.isDrivingCar ? 0 : 0.24);
      const originZ = pivotZ + rightZ * (this.isDrivingCar ? 0 : 0.24);
      camX = originX + (placement.x - originX) * ratio;
      camY = pivotY + (placement.y - pivotY) * ratio;
      camZ = originZ + (placement.z - originZ) * ratio;
      const minY = surfaceHeightAt(camX, camZ, pivotY) + 0.36;
      if (camY < minY) camY = minY;
    }

    if (this.isDrivingCar) {
      const guarded = clampThirdPersonCameraOutsideCar(
        this.playerCarState,
        camX,
        camY,
        camZ,
      );
      camX = guarded.x;
      camY = guarded.y;
      camZ = guarded.z;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(pivotX, pivotY + 0.05, pivotZ);
      return;
    }

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(placement.lookAtX, placement.lookAtY, placement.lookAtZ);
  }

  public getCameraMode(): CameraViewMode {
    return this.cameraMode;
  }

  public toggleCameraMode(): CameraViewMode {
    const prev = this.cameraMode;
    this.cameraMode =
      prev === 'first_person'
        ? 'third_person'
        : prev === 'third_person'
          ? 'kite_cam'
          : 'first_person';
    if (this.cameraMode === 'third_person') {
      this.thirdPersonDistSmooth = this.isDrivingCar
        ? 4.65
        : this.bikeRideState.isRiding
          ? 3.15
          : 2.75;
      if (prev === 'first_person') {
        this.thirdPersonOrbitYaw = this.player.yaw;
        this.thirdPersonOrbitPitch = Math.max(
          -0.85,
          Math.min(0.65, this.player.pitch * 0.65 - 0.16),
        );
      }
      if (this.isDrivingCar) {
        this.carOrbitYaw = this.playerCarState.yaw + this.carCamLookYaw;
      }
    } else if (this.cameraMode === 'kite_cam') {
      this.hasKiteCamSmooth = false;
      this.kiteCamYawOffset = 0;
      this.kiteCamPitchOffset = 0.04;
    }
    this.playerCarVisual?.sync(this.playerCarState, false);
    this.updatePlayingCamera(0.016, 0, 0);
    this.syncKiteVisuals(0.016, false);
    this.renderFrame();
    this.pushHudSnapshot(true);
    return this.cameraMode;
  }

  public setPlayerAppearance(next: PlayerAppearanceConfig): void {
    const clean = sanitizePlayerAppearance(next);
    this.playerAppearance = clean;
    this.firstPersonRig?.setAppearance(clean);
    this.playerCharacterRig?.setAppearance(clean);
    if (this.phase === 'playing') {
      this.renderFrame();
    }
  }

  public resetPlayerPosition(mapId?: PlayableMapId): void {
    const targetMap = mapId ?? this.activeMapId;
    this.activeMapId = targetMap;
    this.isDrivingCar = false;
    this.activeCarSeatIndex = 0;
    this.carHeadLeanX = 0;
    this.carHeadLeanY = 0;
    this.carHeadLeanZ = 0;
    this.carGearboxState = createInitialCarGearboxState();
    this.bikeRideState = createInitialBikeRideState();
    const carAnchor = getMapCarSpawnerAnchor(targetMap);
    this.playerCarState = {
      x: carAnchor.x,
      y: surfaceHeightAt(carAnchor.x, carAnchor.z),
      z: carAnchor.z,
      yaw: carAnchor.yaw,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
    };
    this.playerCarVisual?.sync(this.playerCarState, false);
    if (this.playerCarVisual) {
      this.playerCarVisual.group.visible =
        !this.isLobbyShowcasePhase(this.phase) && isPlayerCarEnabledOnMap(targetMap);
    }

    const spawn = getMapSpawnPoint(targetMap);
    this.player = createInitialPlayerState();
    this.player.x = spawn.x;
    this.player.z = spawn.z;
    this.player.yaw = spawn.yaw;
    this.player.pitch = spawn.pitch;
    this.thirdPersonOrbitYaw = spawn.yaw;
    this.thirdPersonOrbitPitch = -0.18;
    this.hasKiteCamSmooth = false;
    this.player.y = surfaceHeightAt(spawn.x, spawn.z);

    this.recoveredVoada = null;
    this.kiteVisualScale = 2.2;
    const baseRemainingStock = getLineRemainingStockMeters(
      this.inventoryState,
      this.inventoryState.equippedLinhaId,
    );
    this.carretilhaLineChain = hydrateCarretilhaLineChain(
      this.inventoryState.equippedLinhaId,
      baseRemainingStock,
      this.inventoryState.recoveredLineSegments,
    );
    this.kitePhysics = createInitialKiteState(this.player);
    this.kitePhysics.maxLineLength = this.carretilhaLineChain.totalLengthMeters;
    // Player spawns on map with kite stowed (never flying automatically)
    this.kitePhysics.mode = 'stowed';
    this.playerCutDetached = false;
    this.spinToggled = false;
    this.kiteLaunchAnim = null;
    this.kiteCollectAnim = null;
    this.autoCollectingKite = false;
    this.groundPickupAnim = null;
    this.cameraCrouchOffsetY = 0;
    this.kiteHintText = null;
    this.kiteHintTimer = 0;
    this.clearInputs();
    this.syncCameraForPhase();
    this.syncKiteVisuals(0.016, true);
    this.pushHudSnapshot(true);
  }

  public updateSettings(next: GameSettings): void {
    const prevPullMode = this.settings.pullMode;
    const prevQuality = this.settings.quality;
    this.settings = next;
    const profile = getGraphicsQualityProfile(
      next.quality,
      this.deviceProfile.isMobile,
    );
    this.activeProfile = profile;
    if (!this.isApplyingAutoQuality && (next.quality !== prevQuality || !next.autoQuality)) {
      this.adaptiveQualityState = createAdaptiveQualityState(next.quality, 5.0);
    }

    this.audio.applySettings(next);
    if (prevPullMode === 'toggle' && next.pullMode === 'hold') {
      this.lmbDown = false;
    }

    const targetFar = Math.max(
      1250,
      profile.renderDistanceM + 650,
      this.kitePhysics.lineLength + 750,
    );
    if (Math.abs(this.camera.far - targetFar) > 10) {
      this.camera.far = targetFar;
      this.camera.updateProjectionMatrix();
    }
    this.syncSkyDomeScale();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width > 0 && height > 0) {
      const targetPr = computeTargetPixelRatio(
        next.resolution,
        next.quality,
        width,
        height,
        window.devicePixelRatio || 1,
        this.isSoftwareGl,
        this.deviceProfile.isMobile,
      );
      if (Math.abs(this.renderer.getPixelRatio() - targetPr) > 0.01) {
        this.renderer.setPixelRatio(targetPr);
        this.renderer.setSize(width, height);
        if (this.composer) {
          this.composer.setPixelRatio(targetPr);
          this.composer.setSize(width, height);
          this.bloomPass?.setSize(width, height);
        }
      }
    }

    const wantAniso = Math.max(1, Math.min(this.maxAnisotropy, profile.anisotropyCap));
    if (this.sharedRes && wantAniso !== this.lastAppliedAnisotropy) {
      this.lastAppliedAnisotropy = wantAniso;
      const texVals = Object.values(this.sharedRes.textures) as unknown[];
      for (let i = 0; i < texVals.length; i++) {
        const tex = texVals[i] as THREE.Texture | undefined;
        if (tex && 'isTexture' in tex && tex.anisotropy !== wantAniso) {
          tex.anisotropy = wantAniso;
          tex.needsUpdate = true;
        }
      }
    }

    const wantShadows =
      !this.isSoftwareGl &&
      next.shadows !== 'desligadas' &&
      profile.shadowMapSize > 0;
    this.castShadows = wantShadows;
    this.renderer.shadowMap.enabled = wantShadows;
    if (this.sunLight) {
      this.sunLight.castShadow = wantShadows;
      if (wantShadows) {
        const userShadowCap = next.shadows === 'altas' ? 2048 : 1024;
        const targetMapSize = Math.min(profile.shadowMapSize, userShadowCap);
        if (this.sunLight.shadow.mapSize.width !== targetMapSize) {
          this.sunLight.shadow.mapSize.set(targetMapSize, targetMapSize);
          this.sunLight.shadow.map?.dispose();
          this.sunLight.shadow.map = null;
          this.renderer.shadowMap.needsUpdate = true;
        }
        const targetOrtho = Math.max(44, profile.shadowOrthoRadius || 78);
        if (Math.abs(this.shadowOrthoRadius - targetOrtho) > 1) {
          this.shadowOrthoRadius = targetOrtho;
          this.sunLight.shadow.camera.left = -targetOrtho;
          this.sunLight.shadow.camera.right = targetOrtho;
          this.sunLight.shadow.camera.top = targetOrtho;
          this.sunLight.shadow.camera.bottom = -targetOrtho;
          this.sunLight.shadow.camera.updateProjectionMatrix();
        }
      }
    }

    const allowFoliageShadow = wantShadows && profile.foliageShadowEnabled;
    for (let i = 0; i < this.editableFoliageMeshes.length; i++) {
      const m = this.editableFoliageMeshes[i];
      m.castShadow = allowFoliageShadow;
      m.receiveShadow = allowFoliageShadow;
    }
    for (let i = 0; i < this.editableMicroDetailMeshes.length; i++) {
      this.editableMicroDetailMeshes[i].visible = profile.houseMicroDetails;
    }

    const wantComposer = Boolean(
      this.composer &&
        !this.isSoftwareGl &&
        profile.composerEnabled &&
        (profile.gtaoEnabled || profile.bloomEnabled || profile.smaaEnabled),
    );
    const composerJustEnabled = wantComposer && !this.composerActive;
    this.composerActive = wantComposer;
    if (composerJustEnabled && this.composer && width > 0 && height > 0) {
      const pr = this.renderer.getPixelRatio();
      this.composer.setPixelRatio(pr);
      this.composer.setSize(width, height);
      this.bloomPass?.setSize(width, height);
    }

    if (this.gtaoPass) {
      this.gtaoPass.enabled = profile.gtaoEnabled;
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = !this.isSoftwareGl && profile.bloomEnabled;
    }
    if (this.smaaPass) {
      this.smaaPass.enabled = profile.smaaEnabled;
    }
    if (this.skyDomeMat) {
      this.skyDomeMat.uniforms.uInlineOutput.value = wantComposer ? 0.0 : 1.0;
      this.skyDomeMat.uniforms.uCloudDetail.value =
        profile.skyCloudDetail === 2 ? 1.0 : profile.skyCloudDetail === 1 ? 0.5 : 0.0;
    }
    sharedTerrainShaderUniforms.uTriplanarWeight.value = profile.triplanarWeight;
    sharedFoliageWindUniforms.uWindDetail.value =
      profile.foliageWindDetail === 2 ? 1.0 : profile.foliageWindDetail === 1 ? 0.45 : 0.0;
    setGlobalLineSimQuality(profile.id);
    setGlobalBotTailQuality(profile.id);
    if (this.dustPoints) {
      this.dustPoints.visible = !next.reducedParticles && profile.id !== 'muito_baixo';
    }

    this.syncShowcaseVisibilityAndSky();
    const focusX = this.phase === 'editor' ? this.editorCam.x : this.player.x;
    const focusZ = this.phase === 'editor' ? this.editorCam.z : this.player.z;
    this.updateWorldCullingForCurrentCamera(focusX, focusZ);
    this.syncKiteVisuals(0.016, false);
    this.renderFrame(true);

    if (this.phase === 'playing') {
      this.pushHudSnapshot(true);
    }
  }

  // Mobile touch control hooks
  public setTouchInputMode(isTouch: boolean): void {
    if (this.touchInputMode === isTouch) return;
    this.touchInputMode = isTouch;
    if (isTouch && this.kiteHintText) {
      this.kiteHintText = formatHintForTouch(this.kiteHintText);
    }
    if (this.phase === 'playing') {
      this.pushHudSnapshot(true);
    }
  }

  public nudgeTouchZoom(delta: number): void {
    if (this.phase !== 'playing' || !Number.isFinite(delta) || Math.abs(delta) < 1e-4) return;
    nudgeCameraZoom(this.cameraZoom, delta * this.settings.zoomSensitivity);
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = x;
    this.touchMoveY = y;
  }

  public setTouchWalk(held: boolean): void {
    this.touchWalkHeld = held;
    if (held) {
      this.touchSprintActive = false;
      this.pushHudSnapshot(true);
    }
  }

  public setTouchSprint(active: boolean): void {
    this.touchSprintActive = active;
    if (active) {
      this.touchWalkHeld = false;
    }
    this.pushHudSnapshot(true);
  }

  public toggleTouchSprint(): void {
    this.setTouchSprint(!this.touchSprintActive);
  }

  public triggerTouchJump(held: boolean): void {
    if (held && !this.touchJumpHeld) {
      this.touchJumpQueued = true;
      this.audio.unlock();
    }
    this.touchJumpHeld = held;
  }

  public applyTouchLook(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    this.applyPlayingLookDelta(dx * 1.5, dy * 1.5, this.settings.sensitivity);
  }

  public setTouchPull(held: boolean): void {
    if (held) {
      this.audio.unlock();
      this.touchDesbiqueStage = 'idle';
      this.kiteInputAudio.onPressStart(this.kitePhysics.mode === 'flying');
    } else {
      this.kiteInputAudio.onPressEnd(this.kitePhysics.mode === 'flying');
    }
    this.touchPullHeld = held;
  }

  public triggerTouchSpinToggle(): void {
    if (this.phase !== 'playing' || this.kitePhysics.mode !== 'flying') return;
    this.audio.unlock();
    this.spinToggled = !this.spinToggled;
    this.pushHudSnapshot(true);
  }

  public triggerTouchDesbique(): void {
    if (this.phase !== 'playing' || this.kitePhysics.mode !== 'flying') return;
    this.audio.unlock();
    this.touchDesbiqueStage = 'arm';
  }

  public triggerTouchReelIn(): void {
    if (this.phase !== 'playing' || this.kitePhysics.mode !== 'flying') return;
    this.audio.unlock();
    this.reelInAccum += 1.0;
    this.reelInHoldTimer = 0.28;
  }

  public triggerTouchLetOut(steps = 1.0): void {
    if (this.phase !== 'playing' || this.kitePhysics.mode !== 'flying') return;
    this.audio.unlock();
    this.autoCollectingKite = false;
    this.letOutAccum += Math.max(0.4, steps);
  }

  public triggerTouchCollectOrLaunch(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (this.kitePhysics.mode === 'flying') {
      this.handleCollectKite();
    } else {
      this.handleLaunchKite();
    }
  }

  public triggerTouchGrabLine(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.handleAttemptGrabVoadaLine();
  }

  public setTouchGrabPull(held: boolean): void {
    if (this.phase !== 'playing') {
      this.touchPullLineHeld = false;
      return;
    }
    this.touchPullLineHeld = held;
    if (held) {
      this.audio.unlock();
      if (!this.recoveredVoada) {
        this.handleAttemptGrabVoadaLine();
      }
    }
  }

  public triggerTouchTieLine(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.handleTieRecoveredLineToCarretilha();
  }

  public setTouchZoomIn(held: boolean): void {
    if (held && !this.touchZoomInHeld && this.phase === 'playing') {
      this.audio.unlock();
      nudgeCameraZoom(this.cameraZoom, ZOOM_TAP_STEP * this.settings.zoomSensitivity);
    }
    this.touchZoomInHeld = held;
  }

  public setTouchZoomOut(held: boolean): void {
    if (held && !this.touchZoomOutHeld && this.phase === 'playing') {
      this.audio.unlock();
      nudgeCameraZoom(this.cameraZoom, -ZOOM_TAP_STEP * this.settings.zoomSensitivity);
    }
    this.touchZoomOutHeld = held;
  }

  public triggerTouchTenteio(side: -1 | 1): void {
    if (this.phase !== 'playing' || this.kitePhysics.mode !== 'flying') return;
    this.audio.unlock();
    applyKiteSideTenteio(this.kitePhysics, side, 1.0);
  }

  public setTouchTenteioHold(side: -1 | 0 | 1): void {
    if (side !== 0 && this.touchTenteioSide !== side) {
      this.triggerTouchTenteio(side);
    }
    this.touchTenteioSide = side;
  }

  private getSurfaceAtPlayer(): SurfaceType {
    const { x, y, z } = this.player;
    for (const lad of WOODEN_LADDERS) {
      const horizLen = Math.max(0.4, Math.hypot(lad.topX - lad.footX, lad.topZ - lad.footZ));
      const dx = x - lad.footX;
      const dz = z - lad.footZ;
      const s = dx * lad.dirX + dz * lad.dirZ;
      const lat = Math.abs(-dx * lad.dirZ + dz * lad.dirX);
      if (lat <= lad.width && s >= -0.4 && s <= horizLen + 0.4 && y >= lad.bottomY + 0.1 && y <= lad.topY + 0.1) {
        return 'wood';
      }
    }
    for (const wl of WALKABLE_LAJES) {
      if (
        y >= wl.floorY - 0.6 &&
        x >= wl.minX &&
        x <= wl.maxX &&
        z >= wl.minZ &&
        z <= wl.maxZ
      ) {
        return 'concrete';
      }
    }
    if (
      x >= CAMPINHO_BOUNDS.minX &&
      x <= CAMPINHO_BOUNDS.maxX &&
      z >= CAMPINHO_BOUNDS.minZ &&
      z <= CAMPINHO_BOUNDS.maxZ
    ) {
      return 'dirt';
    }
    const activeMap = getActiveWorldMap();
    if (activeMap) {
      for (const d of activeMap.dirtRoads) {
        if (isPointInsideRoadSegment(x, z, d, 0.25)) {
          return 'dirt';
        }
      }
    }
    if (
      (z <= 68 && z >= -214 && Math.abs(x - westDirtTrailCenterX(z)) <= 2.8) ||
      (z <= 48 && z >= -208 && Math.abs(x - favelaWestDirtTrailX(z)) <= 2.7) ||
      (z <= 48 && z >= -208 && Math.abs(x - favelaEastDirtTrailX(z)) <= 2.7) ||
      (x >= -64 && x <= 66 && (Math.abs(z + 24) <= 2.0 || Math.abs(z + 124) <= 2.0 || Math.abs(z + 194) <= 2.0))
    ) {
      return 'dirt';
    }
    if (z <= 54 && z >= -212 && Math.abs(x - favelaRoadCenterX(z)) <= 4.3) {
      return 'asphalt';
    }
    if (activeMap) {
      for (const a of activeMap.asphaltRoads) {
        if (isPointInsideRoadSegment(x, z, a, 0.2)) {
          return 'asphalt';
        }
      }
      for (const sw of activeMap.sidewalks) {
        if (isPointInsideRoadSegment(x, z, sw, 0.15)) {
          return 'concrete';
        }
      }
    }
    if (
      (x >= -29 && x <= 31 && z >= 50 && z <= 96) ||
      (x >= FAVELA_PLAZA_BOUNDS.minX &&
        x <= FAVELA_PLAZA_BOUNDS.maxX &&
        z >= FAVELA_PLAZA_BOUNDS.minZ &&
        z <= FAVELA_PLAZA_BOUNDS.maxZ)
    ) {
      return 'concrete';
    }
    if (z >= 104 && z <= BAIRRO_Z_END && Math.abs(x - bairroMainAvenueCenterX(z)) <= 6.2) {
      return 'asphalt';
    }
    if (isPipaoRabioludoDomain(x, z)) {
      const pipaoSurf = getPipaoRoadSurfaceAt(x, z);
      if (
        pipaoSurf.kind === 'main_road' ||
        pipaoSurf.kind === 'carreador' ||
        pipaoSurf.kind === 'turnaround' ||
        pipaoSurf.kind === 'trail'
      ) {
        return 'dirt';
      }
      return 'grass';
    }
    if (z >= BAIRRO_Z_END && z <= ROAD_Z_END && Math.abs(x - scenicRoadCenterX(z)) <= 5.6) {
      return 'asphalt';
    }
    if (z >= ROAD_Z_END && z <= FESTIVAL_Z_END) {
      return 'dirt';
    }
    return 'grass';
  }

  private rebuildKiteMeshFromConfig(
    nextConfig: KiteCustomizationConfig,
    scale = 2.2,
  ): void {
    this.kiteCustomization = cloneCustomization(nextConfig);
    this.kiteVisualScale = scale;
    if (this.kite) {
      this.scene.remove(this.kite.group);
      this.kite.dispose();
    }
    this.kite = buildBrazilianKite({
      scale,
      maxAnisotropy: this.maxAnisotropy,
      castShadow: this.castShadows,
      customization: this.kiteCustomization,
    });
    this.scene.add(this.kite.group);
    this.syncPlayerBackKiteVisual();
  }

  public getKiteCustomization(): KiteCustomizationConfig {
    const equipped = getEquippedKite(this.inventoryState);
    if (equipped) return cloneCustomization(equipped.customization);
    return cloneCustomization(this.kiteCustomization);
  }

  public getInventoryState(): InventoryState {
    return cloneInventoryState(this.inventoryState);
  }

  public buyKite(modelId: KiteModelId): BuyKiteResult {
    if (!isKiteModelAllowedInMap(modelId, this.activeMapId)) {
      return {
        state: cloneInventoryState(this.inventoryState),
        boughtItem: null,
        error: 'No Canavial de Canas só estão disponíveis modelos de Pipão (pipa comum).',
      };
    }
    const res = buyKiteFromShop(this.inventoryState, modelId);
    if (!res.error && res.boughtItem) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_kite', modelId });
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public equipKiteById(instanceId: string): void {
    const targetItem = this.inventoryState.kites.find((k) => k.instanceId === instanceId);
    if (targetItem && !isKiteModelAllowedInMap(targetItem.modelId, this.activeMapId)) {
      this.setKiteHint(
        'No Canavial de Canas só são permitidas pipas comuns (Pipão).',
        3.0,
      );
      this.pushHudSnapshot(true);
      return;
    }
    this.recoveredVoada = null;
    const eqLineSpec = getLineTypeSpec(this.inventoryState.equippedLinhaId);
    const eqBaseStock = getLineRemainingStockMeters(this.inventoryState, eqLineSpec.id);
    this.carretilhaLineChain = hydrateCarretilhaLineChain(
      eqLineSpec.id,
      eqBaseStock,
      this.inventoryState.recoveredLineSegments,
    );
    this.kiteLaunchAnim = null;
    this.kiteCollectAnim = null;
    this.autoCollectingKite = false;
    this.kiteVisualScale = 2.2;
    this.inventoryState = equipKite(this.inventoryState, instanceId);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'equip_kite', instanceId });
    const equipped = getEquippedKite(this.inventoryState);
    if (equipped) {
      this.rebuildKiteMeshFromConfig(equipped.customization, 2.2);
      this.syncPlayerRabiolaFromInventory();
      // Keep stowed until player presses [E] to launch
      this.kitePhysics.mode = 'stowed';
      this.playerCutDetached = false;
      this.spinToggled = false;
      this.setKiteHint(`${equipped.name} equipada! Pressione [E] para empinar.`, 3.0);
    }
    this.syncPlayerLineAndSpoolVisuals();
    this.syncKiteVisuals(0.016, false);
    this.renderFrame();
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  public unequipCurrentKite(): void {
    this.recoveredVoada = null;
    const uqLineSpec = getLineTypeSpec(this.inventoryState.equippedLinhaId);
    const uqBaseStock = getLineRemainingStockMeters(this.inventoryState, uqLineSpec.id);
    this.carretilhaLineChain = hydrateCarretilhaLineChain(
      uqLineSpec.id,
      uqBaseStock,
      this.inventoryState.recoveredLineSegments,
    );
    this.kiteLaunchAnim = null;
    this.kiteCollectAnim = null;
    this.autoCollectingKite = false;
    this.kiteVisualScale = 2.2;
    this.inventoryState = unequipKite(this.inventoryState);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'unequip_kite' });
    this.kitePhysics.mode = 'stowed';
    this.playerCutDetached = false;
    this.spinToggled = false;
    this.syncPlayerLineAndSpoolVisuals();
    this.syncPlayerBackKiteVisual();
    this.setKiteHint('Pipa guardada no inventário.', 2.2);
    this.syncKiteVisuals(0.016, false);
    this.renderFrame();
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  private syncEquippedGearVisuals(): void {
    const carretilhaId = this.inventoryState.equippedCarretilhaId ?? null;
    const manivelaId = this.inventoryState.equippedManivelaId ?? null;
    const lineSpec = getLineTypeSpec(this.inventoryState.equippedLinhaId);
    const baseRemainingStock = getLineRemainingStockMeters(this.inventoryState, lineSpec.id);
    this.carretilhaLineChain = hydrateCarretilhaLineChain(
      lineSpec.id,
      baseRemainingStock,
      this.inventoryState.recoveredLineSegments,
    );
    this.firstPersonRig?.setCarretilhaVariant(manivelaId ? null : carretilhaId);
    this.firstPersonRig?.setManivelaVariant(manivelaId);
    this.firstPersonRig?.setLineColor(lineSpec.colorHex, lineSpec.thicknessMm, lineSpec.tier);
    this.playerCharacterRig?.setCarretilhaVariant(manivelaId ? null : carretilhaId);
    this.playerCharacterRig?.setManivelaVariant(manivelaId);
    this.playerCharacterRig?.carretilha.setLineColor?.(lineSpec.colorHex);
    this.playerCharacterRig?.manivela?.setLineColor(lineSpec.colorHex);
    this.playerCharacterRig?.tubinho.setLineStyle(
      lineSpec.colorHex,
      lineSpec.thicknessMm,
      lineSpec.tier,
    );
    this.physicalLine?.material.color.setHex(lineSpec.colorHex);
    if (this.kitePhysics.mode === 'flying') {
      const cap =
        this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha
          ? this.recoveredVoada.capturedSegment.lengthMeters
          : this.carretilhaLineChain.totalLengthMeters;
      this.kitePhysics.maxLineLength = cap;
      if (this.kitePhysics.lineLength > cap) {
        this.kitePhysics.lineLength = cap;
      }
    }
    this.syncPlayerLineAndSpoolVisuals();
  }

  public equipGearById(gearId: string): void {
    this.inventoryState = equipGearItem(this.inventoryState, gearId);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'equip_gear', gearId });
    this.syncEquippedGearVisuals();
    this.renderFrame();
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  public unequipCarretilha(): void {
    this.inventoryState = unequipCarretilha(this.inventoryState);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'unequip_carretilha' });
    this.syncEquippedGearVisuals();
    this.renderFrame();
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  public unequipManivela(): void {
    this.inventoryState = unequipManivela(this.inventoryState);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'unequip_manivela' });
    this.syncEquippedGearVisuals();
    this.renderFrame();
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  public buySeda(sedaId: string): BuySedaResult {
    const res = buySedaFromShop(this.inventoryState, sedaId);
    if (!res.error && res.boughtSedaId) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_seda', sedaId });
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public applySedaToKite(instanceId: string, sedaId: string): ApplySedaResult {
    const res = applyOwnedSedaToKite(this.inventoryState, instanceId, sedaId);
    if (!res.error && res.applied) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'apply_seda', instanceId, sedaId });
      const updatedEquipped = getEquippedKite(this.inventoryState);
      if (updatedEquipped && updatedEquipped.instanceId === instanceId) {
        this.rebuildKiteMeshFromConfig(updatedEquipped.customization);
        this.syncKiteVisuals(0.016, false);
        this.renderFrame();
      }
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public unequipSedaFromKite(instanceId: string): ApplySedaResult {
    const res = unequipSedaFromKite(this.inventoryState, instanceId);
    if (!res.error && res.applied) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'unequip_seda', instanceId });
      const updatedEquipped = getEquippedKite(this.inventoryState);
      if (updatedEquipped && updatedEquipped.instanceId === instanceId) {
        this.rebuildKiteMeshFromConfig(updatedEquipped.customization);
        this.syncKiteVisuals(0.016, false);
        this.renderFrame();
      }
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public buyCarretilha(carretilhaId: string): BuyGearResult {
    const res = buyCarretilhaFromShop(this.inventoryState, carretilhaId);
    if (!res.error && res.boughtGearId) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_carretilha', carretilhaId });
      this.syncEquippedGearVisuals();
      this.renderFrame();
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public buyManivela(manivelaId: string): BuyGearResult {
    const res = buyManivelaFromShop(this.inventoryState, manivelaId);
    if (!res.error && res.boughtGearId) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_manivela', manivelaId });
      this.syncEquippedGearVisuals();
      this.renderFrame();
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public buyLinha(lineId: string): BuyGearResult {
    const res = buyLinhaFromShop(this.inventoryState, lineId);
    if (!res.error && res.boughtGearId) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_linha', lineId });
      this.syncEquippedGearVisuals();
      this.renderFrame();
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public refillLinha(lineId: string): BuyGearResult {
    const res = refillLinhaFromShop(this.inventoryState, lineId);
    if (!res.error && res.boughtGearId) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'refill_linha', lineId });
      this.syncEquippedGearVisuals();
      this.renderFrame();
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public buyRodFinish(finishId: RodFinishId): BuyRodFinishResult {
    const res = buyRodFinishFromShop(this.inventoryState, finishId);
    if (!res.error && res.boughtFinishId) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_rod_finish', finishId });
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public sellKite(instanceId: string): SellKiteResult {
    const res = sellKiteFromInventory(this.inventoryState, instanceId);
    if (!res.error && res.sold) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'sell_kite', instanceId });
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  private syncPlayerRabiolaFromInventory(): void {
    if (!this.rabiola || this.recoveredVoada) return;
    const styleSpec = getRabiolaStyleSpecById(this.inventoryState.equippedRabiolaStyleId);
    this.rabiola.setColorPalette(styleSpec.palette);
    const equipped = getEquippedKite(this.inventoryState);
    if (equipped && kiteHasRabiola(equipped.modelId)) {
      const clampedMeters = getClampedRabiolaMetersForStock(this.inventoryState, equipped);
      this.rabiola.setTotalLengthMeters(clampedMeters);
    }
  }

  public buyRabiola(meters: number, styleId: string): BuyRabiolaPackResult {
    const res = buyRabiolaPack(this.inventoryState, meters, styleId);
    if (!res.error && res.boughtMeters > 0) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_rabiola', meters, styleId });
      this.syncPlayerRabiolaFromInventory();
      this.syncKiteVisuals(0.016, false);
      this.renderFrame();
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public equipRabiolaStyleById(styleId: string): void {
    const next = equipRabiolaStyle(this.inventoryState, styleId);
    if (next === this.inventoryState) return;
    this.inventoryState = next;
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'equip_rabiola_style', styleId });
    this.syncPlayerRabiolaFromInventory();
    this.syncKiteVisuals(0.016, false);
    this.renderFrame();
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  public adjustRabiolaMetersToItem(instanceId: string, deltaMeters: number): AddRabiolaResult {
    const res = adjustKiteRabiolaMeters(this.inventoryState, instanceId, deltaMeters);
    if (res.added) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'adjust_rabiola_meters', instanceId, deltaMeters });
      const equipped = getEquippedKite(this.inventoryState);
      if (
        equipped &&
        equipped.instanceId === instanceId &&
        !this.recoveredVoada &&
        this.rabiola &&
        kiteHasRabiola(equipped.modelId)
      ) {
        this.syncPlayerRabiolaFromInventory();
        this.syncKiteVisuals(0.016, true);
        this.renderFrame();
      }
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public addRabiolaMeterToItem(instanceId: string): AddRabiolaResult {
    return this.adjustRabiolaMetersToItem(instanceId, 1);
  }

  public applyKiteCustomization(
    nextConfig: KiteCustomizationConfig,
    targetInstanceId?: string | null,
  ): void {
    const equipped = getEquippedKite(this.inventoryState);
    const idToUpdate = targetInstanceId ?? equipped?.instanceId ?? this.inventoryState.kites[0]?.instanceId;
    if (idToUpdate) {
      this.inventoryState = updateOwnedKiteCustomization(
        this.inventoryState,
        idToUpdate,
        nextConfig,
      );
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({
        type: 'update_kite_customization',
        instanceId: idToUpdate,
        config: nextConfig,
      });
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    }

    const updatedEquipped = getEquippedKite(this.inventoryState);
    if (!idToUpdate || (updatedEquipped && updatedEquipped.instanceId === idToUpdate)) {
      this.rebuildKiteMeshFromConfig(updatedEquipped ? updatedEquipped.customization : nextConfig);
      this.syncKiteVisuals(0.016, false);
      this.renderFrame();
    }
    this.pushHudSnapshot(true);
  }

  public setReelExitOverride(pos: { x: number; y: number; z: number } | null): void {
    this.customReelExitOverride = pos ? { ...pos } : null;
  }

  public getReelAnchorInfo(): ReelAnchorInfo | null {
    return this.physicalLine?.getReelAnchorInfo() ?? null;
  }

  public buyBike(bikeId: BikeId): BuyBikeResult {
    const res = buyBikeFromShop(this.inventoryState, bikeId);
    if (!res.error && res.boughtBikeId) {
      this.inventoryState = res.state;
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_bike', bikeId });
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.setKiteHint(
        `${getBikeSpec(res.boughtBikeId).name} comprada! Aperte [B] para pedalar.`,
        3.4,
      );
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public equipBikeById(bikeId: BikeId): void {
    this.inventoryState = equipBike(this.inventoryState, bikeId);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'equip_bike', bikeId });
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  public toggleBikeMount(): void {
    if (this.phase !== 'playing') return;
    if (this.bikeRideState.isRiding) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
      this.bikeRideState.steerAngle = 0;
      this.bikeRideState.leanRoll = 0;
      this.setKiteHint('Desceu da bicicleta.', 1.8);
      this.syncKiteVisuals(0.016, false);
      this.renderFrame();
      this.pushHudSnapshot(true);
      return;
    }

    const bikeSpec = getEquippedBikeSpec(this.inventoryState);
    if (!bikeSpec) {
      this.setKiteHint('Compre uma bicicleta na Bicicletaria do Bairro primeiro ([G])!', 3.0);
      this.pushHudSnapshot(true);
      return;
    }
    if (this.kitePhysics.mode === 'flying') {
      this.setKiteHint('Recolha sua pipa [R] antes de subir na bicicleta.', 2.6);
      this.pushHudSnapshot(true);
      return;
    }
    this.bikeRideState.isRiding = true;
    this.bikeRideState.speedMps = 0;
    this.bikeRideState.steerAngle = 0;
    this.bikeRideState.leanRoll = 0;
    this.setKiteHint(
      `${bikeSpec.name}: [W] acelerar · [S] frear · [A/D] virar · [B] descer`,
      3.5,
    );
    this.syncKiteVisuals(0.016, false);
    this.renderFrame();
    this.pushHudSnapshot(true);
  }

  public buyBamboo(bambooId: BambooId): BuyBambooResult {
    const res = buyBambooFromShop(this.inventoryState, bambooId);
    if (!res.error && res.boughtBambooId) {
      this.inventoryState = res.state;
      this.preferredFootTool = 'bamboo';
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_bamboo', bambooId });
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.setKiteHint(
        `${BAMBOO_CATALOG.find((b) => b.id === res.boughtBambooId)?.name ?? 'Bambu'} equipado! Use [F] ou Clique na Mata.`,
        3.2,
      );
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public equipBambooById(bambooId: BambooId | null): void {
    this.inventoryState = equipBamboo(
      this.inventoryState,
      bambooId && isValidBambooId(bambooId) ? bambooId : null,
    );
    resetBambooRigPhysicsState(this.bambooRigPhysics);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'equip_bamboo', bambooId });
    const equipped = getEquippedBambooSpec(this.inventoryState);
    this.preferredFootTool = equipped
      ? 'bamboo'
      : getEquippedMarimba(this.inventoryState)
        ? 'marimba'
        : null;
    this.setKiteHint(
      equipped
        ? `${equipped.name} na mão! [F] ou Clique para cutucar galhos.`
        : 'Bambu guardado.',
      2.4,
    );
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  public buyMarimba(specId: MarimbaId, colorId: MarimbaColorId): BuyMarimbaResult {
    if (!isValidMarimbaId(specId) || !isValidMarimbaColorId(colorId)) {
      return { state: this.inventoryState, error: 'Marimba ou cor inválida.', boughtItem: null };
    }
    const res = buyMarimbaFromShop(this.inventoryState, specId, colorId);
    if (!res.error && res.boughtItem) {
      this.inventoryState = res.state;
      this.preferredFootTool = 'marimba';
      resetMarimbaPhysicsState(this.marimbaPhysics);
      this.persistActiveInventory();
      this.dispatchOnlineEconomy({ type: 'buy_marimba', specId, colorId });
      const spec = getMarimbaSpecById(res.boughtItem.specId);
      const color = getMarimbaColorById(res.boughtItem.colorId);
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      const useKeyLabel = this.settings.keybinds.marimbaUse.replace(/^Key/, '');
      this.setKiteHint(
        `${spec?.name ?? res.boughtItem.name} (Nylon ${color.name}) equipada! Segure [${useKeyLabel}] ou Clique para arremessar.`,
        3.4,
      );
      this.syncKiteVisuals(0.016, false);
      this.pushHudSnapshot(true);
    }
    return res;
  }

  public equipMarimbaById(instanceId: string | null): void {
    this.inventoryState = equipMarimba(this.inventoryState, instanceId);
    resetMarimbaPhysicsState(this.marimbaPhysics);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'equip_marimba', instanceId });
    const equipped = getEquippedMarimba(this.inventoryState);
    this.preferredFootTool = equipped
      ? 'marimba'
      : getEquippedBambooSpec(this.inventoryState)
        ? 'bamboo'
        : null;
    const useKeyLabel = this.settings.keybinds.marimbaUse.replace(/^Key/, '');
    if (equipped) {
      const spec = getMarimbaSpecById(equipped.specId);
      const color = getMarimbaColorById(equipped.colorId);
      this.setKiteHint(
        `${spec?.name ?? equipped.name} (${color.name}) equipada! Segure [${useKeyLabel}] ou Clique para arremessar.`,
        2.8,
      );
    } else {
      this.setKiteHint('Marimba guardada no inventário.', 2.2);
    }
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.syncKiteVisuals(0.016, false);
    this.pushHudSnapshot(true);
  }

  public unequipMarimba(): void {
    this.inventoryState = unequipMarimba(this.inventoryState);
    resetMarimbaPhysicsState(this.marimbaPhysics);
    this.persistActiveInventory();
    this.dispatchOnlineEconomy({ type: 'unequip_marimba' });
    this.preferredFootTool = getEquippedBambooSpec(this.inventoryState) ? 'bamboo' : null;
    this.setKiteHint('Marimba guardada no inventário.', 2.2);
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.syncKiteVisuals(0.016, false);
    this.pushHudSnapshot(true);
  }

  private getCarSpawnerAnchor(): { x: number; z: number; yaw: number } {
    return getMapCarSpawnerAnchor(this.activeMapId);
  }

  private isNearCarSpawner(): boolean {
    if (!isPlayerCarEnabledOnMap(this.activeMapId)) return false;
    if (this.isDrivingCar) return false;
    const anchor = this.getCarSpawnerAnchor();
    return Math.hypot(this.player.x - anchor.x, this.player.z - anchor.z) <= 8.0;
  }

  public getCarColorHex(): string {
    return this.playerCarColorHex;
  }

  public spawnPlayerCarWithColor(colorHex: string): void {
    if (!isPlayerCarEnabledOnMap(this.activeMapId)) return;
    if (this.isDrivingCar) {
      this.isDrivingCar = false;
      this.playerCarState.speed = 0;
    }
    this.carGearboxState = createInitialCarGearboxState();
    const anchor = this.getCarSpawnerAnchor();
    const trafficPositions = this.trafficManager?.getCarPositions() ?? [];
    const safePose = findSafeCarSpawnPose(
      anchor,
      surfaceHeightAt,
      this.worldData.boxColliders,
      this.worldData.cylinderColliders,
      trafficPositions,
      this.player.x,
      this.player.z,
    );

    this.playerCarColorHex = colorHex;
    this.playerCarState = {
      x: safePose.x,
      y: safePose.y,
      z: safePose.z,
      yaw: safePose.yaw,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
    };
    this.playerCarVisual?.setBodyColor(colorHex);
    this.playerCarVisual?.sync(this.playerCarState, false);
    if (this.playerCarVisual) {
      this.playerCarVisual.group.visible = true;
    }
    this.setKiteHint('Novo VW Gol G2 spawnado grátis na área! [V] Entrar · 4 lugares.', 3.2);
    this.renderFrame();
    this.pushHudSnapshot(true);
  }

  public switchCarSeat(targetIndex?: number): void {
    if (!isPlayerCarEnabledOnMap(this.activeMapId)) return;
    if (!this.isDrivingCar || this.phase !== 'playing') return;
    if (typeof targetIndex === 'number' && Number.isFinite(targetIndex)) {
      this.activeCarSeatIndex = ((Math.trunc(targetIndex) % CAR_SEAT_COUNT) + CAR_SEAT_COUNT) % CAR_SEAT_COUNT;
    } else {
      this.activeCarSeatIndex = (this.activeCarSeatIndex + 1) % CAR_SEAT_COUNT;
    }
    const seat = getCarSeatSpec(this.activeCarSeatIndex);
    this.carHeadLeanX = 0;
    this.carHeadLeanY = 0;
    this.carHeadLeanZ = 0;
    this.setKiteHint(
      `Banco ${seat.id + 1}/4: ${seat.name}${seat.isDriver ? ' (Controle ativo)' : ' (Passageiro · [G] ou [1-4] troca)'}`,
      2.8,
    );
    this.updatePlayingCamera(0.016, 0, 0);
    this.syncKiteVisuals(0.016, false);
    this.renderFrame();
    this.pushHudSnapshot(true);
  }

  public togglePlayerCar(): void {
    if (this.phase !== 'playing') return;
    if (!isPlayerCarEnabledOnMap(this.activeMapId)) return;
    if (this.isDrivingCar) {
      const seat = getCarSeatSpec(this.activeCarSeatIndex);
      this.isDrivingCar = false;
      this.playerCarState.speed = 0;
      this.carGearboxState = createInitialCarGearboxState();
      this.carHeadLeanX = 0;
      this.carHeadLeanY = 0;
      this.carHeadLeanZ = 0;
      // Exit directly outside the current seat's side door (+localX = left/+1, -localX = right/-1)
      const exitLocalX = seat.outwardSignX * 1.48;
      carLocalToWorld(this.playerCarState, exitLocalX, 0, seat.localZ, _vecA);
      const resolved = resolveHorizontalCollisions(
        _vecA.x,
        _vecA.z,
        this.playerCarState.y,
        this.worldData.boxColliders,
        this.worldData.cylinderColliders,
        0.42,
        1.75,
      );
      this.player.x = resolved.x;
      this.player.z = resolved.z;
      this.player.y = surfaceHeightAt(resolved.x, resolved.z, this.playerCarState.y);
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.vz = 0;
      this.player.isGrounded = true;
      if (this.playerCharacterRig) {
        this.playerCharacterRig.headGroup.visible = true;
      }
      this.playerCarVisual?.sync(this.playerCarState, false);
      this.setKiteHint('Saiu do carro.', 2.0);
      this.syncKiteVisuals(0.016, false);
      this.renderFrame();
      this.pushHudSnapshot(true);
      return;
    }

    const dist = Math.hypot(
      this.player.x - this.playerCarState.x,
      this.player.z - this.playerCarState.z,
    );
    if (dist > PLAYER_CAR_CONSTANTS.mountDistanceM) {
      this.setKiteHint('Aproxime-se do carro para entrar [V] ou vá ao ponto [G] para spawnar.', 2.6);
      this.pushHudSnapshot(true);
      return;
    }
    if (this.kitePhysics.mode === 'flying') {
      this.setKiteHint('Recolha sua pipa [R] antes de entrar no carro.', 2.5);
      this.pushHudSnapshot(true);
      return;
    }

    // Choose nearest of the 4 seats naturally based on which side/door the player approached from
    let bestSeat = 0;
    let bestSeatDist = Infinity;
    for (let i = 0; i < CAR_SEATS.length; i++) {
      carLocalToWorld(
        this.playerCarState,
        CAR_SEATS[i].localX + CAR_SEATS[i].outwardSignX * 0.75,
        0,
        CAR_SEATS[i].localZ,
        _vecA,
      );
      const d = Math.hypot(this.player.x - _vecA.x, this.player.z - _vecA.z);
      if (d < bestSeatDist) {
        bestSeatDist = d;
        bestSeat = i;
      }
    }

    this.bikeRideState.isRiding = false;
    this.bikeRideState.speedMps = 0;
    this.activeCarSeatIndex = bestSeat;
    this.isDrivingCar = true;
    this.carCamLookYaw = 0;
    this.carCamLookPitch = -0.04;
    this.carOrbitYaw = this.playerCarState.yaw;
    this.carOrbitPitch = -0.20;
    this.carHeadLeanX = 0;
    this.carHeadLeanY = 0;
    this.carHeadLeanZ = 0;
    this.carGearboxState = createInitialCarGearboxState();
    this.thirdPersonDistSmooth = 4.65;
    this.player.x = this.playerCarState.x;
    this.player.y = this.playerCarState.y;
    this.player.z = this.playerCarState.z;
    this.player.yaw = this.playerCarState.yaw;
    this.player.pitch = 0;
    this.playerCarVisual?.sync(this.playerCarState, false);
    const enteredSeat = getCarSeatSpec(this.activeCarSeatIndex);
    this.setKiteHint(
      `Banco ${enteredSeat.id + 1}/4 (${enteredSeat.shortName}) · [G] ou [1-4] Trocar Banco · [C] Câmera · [V] Sair`,
      3.8,
    );
    this.updatePlayingCamera(0.016, 0, 0);
    this.syncKiteVisuals(0.016, false);
    this.renderFrame();
    this.pushHudSnapshot(true);
  }

  public triggerBambooPoke(): void {
    if (
      this.phase !== 'playing' ||
      this.isDrivingCar ||
      this.bikeRideState.isRiding ||
      this.kitePhysics.mode === 'flying'
    ) {
      return;
    }
    const bamboo = getEquippedBambooSpec(this.inventoryState);
    if (!bamboo) {
      this.setKiteHint('Equipe um Bambu [1/2/3] ou compre na Barraca de Bambu do Festival!', 2.6);
      this.pushHudSnapshot(true);
      return;
    }

    this.bambooSwingTimer = 0.38;
    this.bambooPokeQueued = true;
    this.pushHudSnapshot(true);
  }

  public triggerTouchBambooPoke(): void {
    if (getEquippedBambooSpec(this.inventoryState)) {
      this.preferredFootTool = 'bamboo';
    }
    this.triggerBambooPoke();
  }

  public triggerTouchMarimbaStart(): void {
    if (
      this.phase !== 'playing' ||
      this.isDrivingCar ||
      this.bikeRideState.isRiding ||
      this.kitePhysics.mode === 'flying' ||
      this.groundPickupAnim ||
      this.kiteLaunchAnim ||
      this.kiteCollectAnim
    ) {
      return;
    }
    const equipped = getEquippedMarimba(this.inventoryState);
    if (!equipped) {
      this.setKiteHint('Compre ou equipe uma Marimba na Loja / Inventário!', 2.4);
      this.pushHudSnapshot(true);
      return;
    }
    this.preferredFootTool = 'marimba';
    this.marimbaHeldFromTouch = true;
    if (this.marimbaPhysics.phase === 'idle') {
      startMarimbaCharge(this.marimbaPhysics);
      this.pushHudSnapshot(true);
    } else if (
      this.marimbaPhysics.phase === 'flying' ||
      this.marimbaPhysics.phase === 'snagged_target' ||
      this.marimbaPhysics.phase === 'reeling'
    ) {
      this.marimbaReelPulseQueued = true;
      startMarimbaReel(this.marimbaPhysics);
      this.pushHudSnapshot(true);
    }
  }

  public triggerTouchMarimbaEnd(): void {
    if (!this.marimbaHeldFromTouch) return;
    this.marimbaHeldFromTouch = false;
    if (this.phase === 'playing' && this.marimbaPhysics.phase === 'charging') {
      this.releasePlayerMarimbaThrow();
    }
  }

  private getPlayerMarimbaOriginAndAim(): {
    handOrigin: { x: number; y: number; z: number };
    aimDir: { x: number; y: number; z: number };
  } {
    const rigSnap = this.firstPersonRig?.getSnapshot();
    const use1p =
      this.cameraMode === 'first_person' &&
      !this.isDrivingCar &&
      Boolean(rigSnap?.holdingMarimba && rigSnap.marimbaExitWorld);
    const use3p =
      this.cameraMode !== 'first_person' &&
      !this.isDrivingCar &&
      Boolean(this.playerCharacterRig);

    const handOrigin =
      use1p && rigSnap?.marimbaExitWorld
        ? {
            x: rigSnap.marimbaExitWorld.x,
            y: rigSnap.marimbaExitWorld.y,
            z: rigSnap.marimbaExitWorld.z,
          }
        : use3p
          ? {
              x: this.playerCharacterRig!.marimbaExitWorld.x,
              y: this.playerCharacterRig!.marimbaExitWorld.y,
              z: this.playerCharacterRig!.marimbaExitWorld.z,
            }
          : {
              x: this.player.x - Math.sin(this.player.yaw) * 0.34 - Math.cos(this.player.yaw) * 0.22,
              y: this.player.y + 1.38,
              z: this.player.z - Math.cos(this.player.yaw) * 0.34 + Math.sin(this.player.yaw) * 0.22,
            };

    const aimYaw =
      this.cameraMode === 'third_person' ? this.thirdPersonOrbitYaw : this.player.yaw;
    const aimPitch =
      this.cameraMode === 'third_person' ? this.thirdPersonOrbitPitch : this.player.pitch;
    const cosP = Math.cos(aimPitch);
    const aimDir = {
      x: -Math.sin(aimYaw) * cosP,
      y: Math.sin(aimPitch),
      z: -Math.cos(aimYaw) * cosP,
    };
    return { handOrigin, aimDir };
  }

  private releasePlayerMarimbaThrow(): void {
    const equipped = getEquippedMarimba(this.inventoryState);
    if (!equipped) return;
    const spec = getMarimbaSpecById(equipped.specId);
    if (!spec) return;
    const { handOrigin, aimDir } = this.getPlayerMarimbaOriginAndAim();
    const thrown = releaseMarimbaThrow(
      this.marimbaPhysics,
      spec,
      handOrigin,
      aimDir,
      { x: this.player.vx, y: this.player.vy, z: this.player.vz },
    );
    if (thrown) {
      this.audio.playKiteLaunch();
      this.syncKiteVisuals(0.016, false);
      this.pushHudSnapshot(true);
    }
  }

  private handleMarimbaArrivedCutKite(cutState: CutKiteEntityState): void {
    if (
      this.collectedCutIdsGuard.has(cutState.cutId) ||
      this.inventoryState.kites.some((k) => k.capturedCutId === cutState.cutId)
    ) {
      return;
    }

    const canHandFly = !this.recoveredVoada && cutState.y > this.player.y + 0.9;
    if (canHandFly && this.botManager) {
      const extracted = this.botManager.extractCutKiteForHandFlight(
        cutState.cutId,
        this.rabiola,
      );
      if (extracted) {
        const st = extracted.state;
        const kiteScale = st.kiteScale ?? 2.2;
        this.kiteVisualScale = kiteScale;
        this.rebuildKiteMeshFromConfig(st.customization, kiteScale);
        if (this.rabiola) {
          if (kiteHasRabiola(st.modelId)) {
            this.rabiola.setTotalLengthMeters(st.rabiolaMeters);
            this.rabiola.setVisible(true);
          } else {
            this.rabiola.setVisible(false);
          }
        }
        const capturedSegment = createCapturedSegmentFromCutKite(
          st,
          extracted.trailingLengthMeters,
        );
        this.recoveredVoada = {
          cutId: st.cutId,
          modelId: st.modelId,
          kiteName: st.kiteName,
          fromPlayer: Boolean(st.fromPlayer),
          customization: cloneCustomization(st.customization),
          rabiolaMeters: st.rabiolaMeters,
          kiteScale,
          capturedSegment,
          isTiedToCarretilha: false,
          tiedSegmentId: null,
          knotTieAnimTimer: 0,
          knotTieAnimDuration: KNOT_TIE_ANIM_DURATION_SEC,
        };
        this.playerCutDetached = false;
        this.spinToggled = false;
        this.lmbDown = false;
        this.reelInHoldTimer = 0;
        initKitePhysicsFromRecoveredVoada(
          this.kitePhysics,
          this.player,
          st,
          extracted.trailingLengthMeters,
          surfaceHeightAt,
        );
        if (this.physicalLine) {
          const reelExit = getPlayerReelExitPosition(this.player, this.customReelExitOverride);
          this.physicalLine.resetFromTrailingLine(
            reelExit,
            { x: st.x, y: st.y, z: st.z },
            extracted.trailingPositions,
            extracted.trailingNodeCount,
          );
        }
        this.audio.playKiteCollect();
        this.syncPlayerLineAndSpoolVisuals();
        this.syncKiteVisuals(0.016, false);
        this.setKiteHint(
          `Puxou "${st.kiteName}" com a Marimba (${capturedSegment.lengthMeters.toFixed(1)}m)! Desbique/Puxão ou [B] para amarrar.`,
          3.4,
        );
        this.pushHudSnapshot(true);
        return;
      }
    }

    if (getInventoryTotalCount(this.inventoryState) >= this.inventoryState.maxSlots) {
      this.setKiteHint('Inventário cheio! Não foi possível guardar a pipa puxada.', 2.6);
      this.pushHudSnapshot(true);
      return;
    }

    const addRes = addCapturedKiteToInventory(this.inventoryState, {
      cutId: cutState.cutId,
      modelId: cutState.modelId,
      name: cutState.kiteName,
      extraRabiolaMeters: cutState.rabiolaMeters,
      customization: cloneCustomization(cutState.customization),
    });
    if (addRes.error) {
      this.setKiteHint(addRes.error, 2.5);
      this.pushHudSnapshot(true);
      return;
    }

    this.collectedCutIdsGuard.add(cutState.cutId);
    this.botManager?.markCutKiteCollected(cutState.cutId);
    this.inventoryState = addRes.state;
    saveInventoryToStorage(this.inventoryState);
    this.audio.playKiteCollect();
    this.setKiteHint(
      `Recuperou "${cutState.kiteName}" com a Marimba! Guardada no inventário.`,
      3.2,
    );
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  private handleMarimbaArrivedForestKite(fk: ForestKiteState): void {
    if (fk.status === 'collected') return;
    if (getInventoryTotalCount(this.inventoryState) >= this.inventoryState.maxSlots) {
      this.setKiteHint('Inventário cheio! Não foi possível guardar a pipa da mata.', 2.6);
      this.pushHudSnapshot(true);
      return;
    }
    const custom = createDefaultCustomizationForModel(fk.modelId);
    custom.silkBaseColor = fk.colorHex;
    const addRes = addCapturedKiteToInventory(this.inventoryState, {
      cutId: fk.id,
      modelId: fk.modelId,
      name: fk.name,
      extraRabiolaMeters: 2,
      customization: custom,
    });
    if (addRes.error) {
      this.setKiteHint(addRes.error, 2.5);
      this.pushHudSnapshot(true);
      return;
    }
    this.inventoryState = creditCoins(addRes.state, 8);
    saveInventoryToStorage(this.inventoryState);
    this.forestKiteManager?.markCollected(fk.id);
    this.audio.playKiteCollect();
    this.forestKiteHintText = `${fk.name} recuperada da mata com a Marimba! + R$ 8`;
    this.setKiteHint(this.forestKiteHintText, 3.2);
    this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
    this.pushHudSnapshot(true);
  }

  private syncMarimbaWorldVisuals(
    activeItem: OwnedMarimbaItem | null,
    hand1pExitWorld: { x: number; y: number; z: number } | null,
  ): void {
    const ph = this.marimbaPhysics.phase;
    const activeInAir =
      Boolean(activeItem) &&
      (ph === 'flying' || ph === 'snagged_target' || ph === 'reeling');

    if (!activeItem || !activeInAir) {
      if (this.marimbaLineMesh) this.marimbaLineMesh.visible = false;
      if (this.marimbaTipVisual) this.marimbaTipVisual.group.visible = false;
      return;
    }

    const sig = `${activeItem.specId}:${activeItem.colorId}`;
    if (!this.marimbaTipVisual || this.marimbaTipSig !== sig) {
      if (this.marimbaTipVisual) {
        this.scene.remove(this.marimbaTipVisual.group);
        this.marimbaTipVisual.dispose();
        this.marimbaTipVisual = null;
      }
      this.marimbaTipVisual = buildMarimbaProjectileVisual(
        activeItem.specId,
        activeItem.colorId,
      );
      this.marimbaTipVisual.group.frustumCulled = false;
      this.scene.add(this.marimbaTipVisual.group);
      this.marimbaTipSig = sig;
    }

    this.marimbaTipVisual.group.visible = true;
    this.marimbaTipVisual.group.position.set(
      this.marimbaPhysics.tipPos.x,
      this.marimbaPhysics.tipPos.y,
      this.marimbaPhysics.tipPos.z,
    );
    this.marimbaTipVisual.group.rotation.set(
      this.marimbaPhysics.tipSpinAngle,
      0.35 * this.marimbaPhysics.tipSpinAngle,
      this.marimbaPhysics.tipSpinAngle * 0.7,
    );

    if (
      this.marimbaLineMesh &&
      this.marimbaLineGeo &&
      this.marimbaLinePositions &&
      this.marimbaLineColors
    ) {
      const origin =
        hand1pExitWorld ??
        (this.cameraMode !== 'first_person' && this.playerCharacterRig
          ? this.playerCharacterRig.marimbaExitWorld
          : this.marimbaPhysics.nodePositions[0]);
      const nodes = this.marimbaPhysics.nodePositions;
      const colorSpec = getMarimbaColorById(activeItem.colorId);
      const count = Math.min(MARIMBA_ROPE_NODE_COUNT, nodes.length);
      const solidColor = new THREE.Color(colorSpec.cssHex);
      const stopColorA = new THREE.Color();
      const stopColorB = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const px = i === 0 ? origin.x : nodes[i].x;
        const py = i === 0 ? origin.y : nodes[i].y;
        const pz = i === 0 ? origin.z : nodes[i].z;
        this.marimbaLinePositions[i * 3] = px;
        this.marimbaLinePositions[i * 3 + 1] = py;
        this.marimbaLinePositions[i * 3 + 2] = pz;

        if (colorSpec.isMulticolor && colorSpec.bandCssHexes && colorSpec.bandCssHexes.length >= 2) {
          const pal = colorSpec.bandCssHexes;
          const u = (i / Math.max(1, count - 1)) * (pal.length - 1);
          const idx0 = Math.min(pal.length - 1, Math.floor(u));
          const idx1 = Math.min(pal.length - 1, idx0 + 1);
          const frac = u - idx0;
          stopColorA.set(pal[idx0]).lerp(stopColorB.set(pal[idx1]), frac);
          this.marimbaLineColors[i * 3] = stopColorA.r;
          this.marimbaLineColors[i * 3 + 1] = stopColorA.g;
          this.marimbaLineColors[i * 3 + 2] = stopColorA.b;
        } else {
          this.marimbaLineColors[i * 3] = solidColor.r;
          this.marimbaLineColors[i * 3 + 1] = solidColor.g;
          this.marimbaLineColors[i * 3 + 2] = solidColor.b;
        }
      }

      (this.marimbaLineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.marimbaLineGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      this.marimbaLineMesh.visible = true;
    }
  }

  private isNearF10KiteStall(): boolean {
    if (this.isDrivingCar) return false;
    return isNearKiteStall(this.player, this.worldData.mapDoc.props, surfaceHeightAt);
  }

  public triggerTouchShopInteract(): void {
    if (this.phase !== 'playing') return;
    if (isNearBikeShopCounter(this.player)) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
      this.exitPointerLock();
      this.callbacks.onOpenBikeShop();
      return;
    }
    if (isNearBambooShopCounter(this.player.x, this.player.z, this.player.y)) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
      this.isDrivingCar = false;
      this.playerCarState.speed = 0;
      this.exitPointerLock();
      this.callbacks.onOpenBambooShop();
      return;
    }
    if (isNearShopCounter(this.player) || this.isNearF10KiteStall()) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
      this.exitPointerLock();
      this.callbacks.onOpenShop();
      return;
    }
    if (this.isNearCarSpawner()) {
      this.bikeRideState.isRiding = false;
      this.bikeRideState.speedMps = 0;
      this.exitPointerLock();
      this.callbacks.onOpenCarSpawner?.();
    }
  }

  public triggerTouchInventory(): void {
    if (this.phase === 'playing') {
      this.exitPointerLock();
      this.callbacks.onOpenInventory();
    }
  }

  private pushHudSnapshot(force = false): void {
    const zone = getZoneName(this.player.x, this.player.z, this.player.y);
    const compass = getCompassInfo(this.player.yaw);
    const alt = Math.round(this.player.y);
    const rawLineLen =
      this.kitePhysics.mode === 'lost' && this.physicalLine?.sim.isRetracting
        ? this.physicalLine.sim.retractRemainingLength
        : this.kitePhysics.lineLength;
    const lineLen = Math.round(rawLineLen * 10) / 10;
    const tensionPct = Math.round(this.kitePhysics.tension * 100);
    const kiteAlt = Math.max(0, Math.round(this.kitePhysics.y));
    const canCollect = canCollectKite(this.kitePhysics, this.player);
    const hint = this.kiteHintText ?? '';
    const bicoAngleDeg = Math.round((this.kitePhysics.bicoAngle * 180) / Math.PI);
    const lineSlackM = Math.round(this.kitePhysics.desbiqueSlack * 100) / 100;
    const nearShopCounter = isNearShopCounter(this.player);
    const nearF10KiteStall = this.isNearF10KiteStall();
    const zoomMultiplier = Math.round(this.cameraZoom.currentZoom * 100) / 100;
    const isZooming = zoomMultiplier > 1.02;
    const rigSnap = this.firstPersonRig?.getSnapshot();
    const rigPalmRollDeg = rigSnap?.rightPalmRollDeg ?? -6;
    const rigCupped = rigSnap?.cuppedAmount ?? 0;
    const rigZoomDropY = rigSnap?.zoomDropY ?? 0;
    const rigReelBlend = rigSnap?.reelInBlend ?? 0;

    const equipped = getEquippedKite(this.inventoryState);
    const equippedKiteName = equipped?.name ?? null;
    const equippedKiteModelId = equipped?.modelId ?? null;
    const activeRecovered = this.recoveredVoada;
    const isHoldingRecoveredLine = Boolean(activeRecovered);
    const recoveredKiteName = activeRecovered?.kiteName ?? null;
    const recoveredKiteModelId = activeRecovered?.modelId ?? null;
    const recoveredLineColorHex = activeRecovered
      ? formatLineColorBadgeHex(activeRecovered.capturedSegment.colorHex)
      : null;
    const recoveredLineTied = Boolean(activeRecovered?.isTiedToCarretilha);
    const isTyingKnot = Boolean(activeRecovered && activeRecovered.knotTieAnimTimer > 0);
    const equippedHasRabiola = activeRecovered
      ? kiteHasRabiola(activeRecovered.modelId)
      : equipped
        ? kiteHasRabiola(equipped.modelId)
        : false;
    const equippedRabiolaMeters = activeRecovered
      ? activeRecovered.rabiolaMeters
      : equipped
        ? getClampedRabiolaMetersForStock(this.inventoryState, equipped)
        : 0;
    const lineSpec = getLineTypeSpec(this.inventoryState.equippedLinhaId);
    const carretilhaSpec = this.inventoryState.equippedCarretilhaId
      ? getCarretilhaShopSpecById(this.inventoryState.equippedCarretilhaId)
      : null;
    const manivelaSpec = getManivelaShopSpecById(this.inventoryState.equippedManivelaId);
    const maxLineLength =
      Math.round(
        (this.kitePhysics.maxLineLength ??
          this.carretilhaLineChain.totalLengthMeters ??
          lineSpec.maxLineMeters ??
          KITE_PHYSICS_CONSTANTS.maxLineLength) * 10,
      ) / 10;
    const airborneChainMeters =
      this.kitePhysics.mode === 'flying' &&
      !(this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha)
        ? Math.min(this.carretilhaLineChain.totalLengthMeters, Math.max(0, this.kitePhysics.lineLength))
        : this.kitePhysics.mode === 'lost' && this.physicalLine?.sim.isRetracting
          ? Math.min(
              this.carretilhaLineChain.totalLengthMeters,
              Math.max(0, this.physicalLine.sim.retractRemainingLength),
            )
          : 0;
    const spooledLineRemainingMeters =
      Math.round(
        Math.max(0, this.carretilhaLineChain.totalLengthMeters - airborneChainMeters) * 10,
      ) / 10;
    const lineCapacityMeters = lineSpec.maxLineMeters;
    const lineStockDepleted = spooledLineRemainingMeters <= 0.05;
    const lineSegments = this.carretilhaLineChain.segments.map((seg) => ({
      label: seg.label,
      colorHex: formatLineColorBadgeHex(seg.colorHex),
      lengthMeters: Math.round(seg.lengthMeters * 10) / 10,
      source: seg.source,
    }));

    const coins = this.inventoryState.coins;
    const cruzoRes = this.latestCruzoResult;
    const cruzoActive = this.isMultiplayerSession
      ? Boolean(this.mpLastCruzoTargetName)
      : Boolean(cruzoRes?.active);
    const cruzoProgressPct = this.isMultiplayerSession
      ? this.mpLastCruzoPct
      : cruzoActive
        ? Math.round(
            Math.max(cruzoRes?.botCutProgress ?? 0, cruzoRes?.playerCutProgress ?? 0) *
              100,
          )
        : 0;
    const engagedBotEntry =
      !this.isMultiplayerSession && cruzoActive && cruzoRes?.engagedBotId
        ? this.botManager?.bots.find((b) => b.sim.id === cruzoRes.engagedBotId)
        : undefined;
    const cruzoBotName = this.isMultiplayerSession
      ? this.mpLastCruzoTargetName
      : (engagedBotEntry?.sim.name ?? null);

    const cruzoEngagedCount = cruzoActive ? Math.max(1, this.latestMultiCruzoCount) : 0;

    const snagRes = this.latestRabiolaSnagResult;
    const rabiolaSnagActive = Boolean(snagRes?.active);
    const rabiolaSnagMode = snagRes?.mode ?? null;
    const rabiolaSnagTargetName = snagRes?.targetName ?? null;
    const rabiolaSnagProgressPct = rabiolaSnagActive
      ? Math.round((snagRes?.aparoProgress ?? 0) * 100)
      : 0;
    const rabiolaSnagRemainingSec = rabiolaSnagActive
      ? Math.round((snagRes?.remainingSec ?? 0) * 10) / 10
      : 0;
    const aparoHookedCount =
      rabiolaSnagActive && rabiolaSnagMode === 'cut_voada'
        ? Math.max(1, this.latestMultiAparoCount)
        : 0;
    const aparoSlicePct =
      rabiolaSnagActive && rabiolaSnagMode === 'cut_voada'
        ? this.latestAparoSlicePct
        : 0;

    const nearbyCutKiteName = this.nearbyCutKiteName;
    const nearbyGrabbableLineKiteName = this.nearbyGrabbableLineKiteName;
    const botsFlyingCount = this.isMultiplayerSession
      ? (this.remotePlayerManager?.getRemoteFlyingCount() ?? 0)
      : (this.botManager?.getFlyingBotsCount() ?? 0) +
        (this.hunterManager?.getFlyingCount() ?? 0);
    const cutKitesCount = this.isMultiplayerSession
      ? (this.remotePlayerManager?.getActiveCutKitesCount() ?? 0)
      : (this.botManager?.cutKites.length ?? 0);
    const nearBikeShopCounter = isNearBikeShopCounter(this.player);
    const ownedBikesCount = this.inventoryState.ownedBikes.length;
    const equippedBike = getEquippedBikeSpec(this.inventoryState);
    const equippedBikeName = equippedBike?.name ?? null;
    const isRidingBike = this.bikeRideState.isRiding;
    const bikeSpeedKmh = isRidingBike
      ? Math.round(Math.abs(this.bikeRideState.speedMps) * 3.6 * 10) / 10
      : 0;
    const hunterCounts = this.hunterManager?.getCountsSnapshot() ?? {
      bairroTarget: 0,
      bairroActive: 0,
      favelaTarget: 0,
      favelaActive: 0,
    };
    const activeBairroHunters = hunterCounts.bairroActive;
    const activeFavelaHunters = hunterCounts.favelaActive;
    const botRange = this.botManager?.getBotMaxLineRange() ?? { min: 300, max: 500 };

    const cutRewardCoins = this.cutRewardBannerTimer > 0 ? this.cutRewardBannerCoins : null;
    const cutRewardMessage = this.cutRewardBannerTimer > 0 ? this.cutRewardBannerText : null;
    const nearBambooShopCounter = isNearBambooShopCounter(this.player.x, this.player.z, this.player.y);
    const carEnabled = isPlayerCarEnabledOnMap(this.activeMapId);
    const carDist = carEnabled
      ? Math.hypot(
          this.player.x - this.playerCarState.x,
          this.player.z - this.playerCarState.z,
        )
      : Infinity;
    const nearPlayerCar =
      carEnabled && !this.isDrivingCar && carDist <= PLAYER_CAR_CONSTANTS.mountDistanceM;
    const isDrivingCar = carEnabled && this.isDrivingCar;
    const carSpeedKmh = isDrivingCar
      ? Math.round(Math.abs(this.playerCarState.speed) * 3.6 * 10) / 10
      : 0;
    const activeSeat = getCarSeatSpec(this.activeCarSeatIndex);
    const carSeatIndex = activeSeat.id;
    const carSeatName = activeSeat.shortName;
    const carIsDriver = activeSeat.isDriver;
    const carGear = isDrivingCar ? this.carGearboxState.gear : 0;
    const carRpm = isDrivingCar ? Math.round(this.carGearboxState.rpm) : 820;
    const carColorHex = this.playerCarColorHex;
    const nearCarSpawner = carEnabled && this.isNearCarSpawner();
    const equippedBamboo = getEquippedBambooSpec(this.inventoryState);
    const equippedBambooId = equippedBamboo?.id ?? null;
    const equippedBambooName = equippedBamboo?.name ?? null;
    const equippedBambooReachM = equippedBamboo?.reachMeters ?? 0;
    const bambooSwingActive = this.bambooSwingTimer > 0;
    const bambooTouchingKiteName = this.bambooTouchingKiteName;
    const bambooUntanglePct = this.bambooUntanglePct;
    const bambooLineTautInBranches = this.bambooLineTautInBranches;
    const bambooBlockedKind = this.bambooBlockedKind;
    const bambooInFoliage = this.bambooInFoliage;
    const forestKiteHint = this.forestKiteHintText
      ? this.touchInputMode
        ? formatHintForTouch(this.forestKiteHintText)
        : this.forestKiteHintText
      : null;
    const recoveredForestKitesCount = this.forestKiteManager?.recoveredCount ?? 0;

    const equippedMarimba = getEquippedMarimba(this.inventoryState);
    const equippedMarimbaSpec = equippedMarimba
      ? getMarimbaSpecById(equippedMarimba.specId)
      : null;
    const equippedMarimbaColor = equippedMarimba
      ? getMarimbaColorById(equippedMarimba.colorId)
      : null;
    const equippedMarimbaName = equippedMarimbaSpec?.name ?? null;
    const equippedMarimbaColorName = equippedMarimbaColor?.name ?? null;
    const equippedMarimbaColorCss = equippedMarimbaColor?.swatchCss ?? null;
    const equippedMarimbaMaxRangeM = equippedMarimbaSpec?.maxRangeMeters ?? 0;
    const marimbaPhase = equippedMarimba ? this.marimbaPhysics.phase : 'idle';
    const marimbaChargePct = equippedMarimba
      ? Math.round(this.marimbaPhysics.chargeAlpha * 100)
      : 0;
    const marimbaDeployedM =
      equippedMarimba && this.marimbaPhysics.phase !== 'idle'
        ? Math.round(this.marimbaPhysics.deployedLengthMeters * 10) / 10
        : 0;
    const marimbaHookedKiteName = equippedMarimba
      ? this.marimbaPhysics.hookedKiteName
      : null;
    const marimbaUntanglePct =
      equippedMarimba && this.marimbaPhysics.phase === 'snagged_target'
        ? this.bambooUntanglePct
        : 0;

    const lineSegSig = lineSegments.map((s) => `${s.label}:${s.colorHex}:${s.lengthMeters}`).join(',');
    const fpsVal = this.settings.showFps ? this.currentFps : undefined;
    const key = `${zone}|${compass.deg}|${alt}|${this.player.isGrounded}|${this.player.isSprinting}|${this.touchSprintActive}|${this.pointerLocked}|${this.cameraMode}|${this.kitePhysics.mode}|${lineLen}|${maxLineLength}|${spooledLineRemainingMeters}|${tensionPct}|${this.kitePhysics.windSpeedKmh}|${kiteAlt}|${canCollect}|${hint}|${this.kitePhysics.isPulling}|${this.spinToggled}|${this.kitePhysics.desbiqueActive}|${bicoAngleDeg}|${lineSlackM}|${nearShopCounter}|${nearF10KiteStall}|${nearBikeShopCounter}|${nearBambooShopCounter}|${nearCarSpawner}|${nearPlayerCar}|${isDrivingCar}|${carSpeedKmh}|${carSeatIndex}|${carGear}|${Math.round(carRpm / 100)}|${carColorHex}|${equippedBambooId}|${bambooSwingActive}|${bambooTouchingKiteName}|${bambooUntanglePct}|${bambooLineTautInBranches}|${bambooBlockedKind}|${bambooInFoliage}|${forestKiteHint}|${recoveredForestKitesCount}|${equippedMarimba?.instanceId ?? 'none'}|${marimbaPhase}|${marimbaChargePct}|${marimbaDeployedM}|${marimbaHookedKiteName ?? ''}|${marimbaUntanglePct}|${isZooming}|${zoomMultiplier}|${rigPalmRollDeg}|${rigCupped}|${rigZoomDropY}|${rigReelBlend}|${equippedKiteName}|${equippedKiteModelId}|${isHoldingRecoveredLine}|${recoveredKiteName}|${recoveredLineTied}|${isTyingKnot}|${lineSegSig}|${equippedHasRabiola}|${equippedRabiolaMeters}|${coins}|${ownedBikesCount}|${equippedBikeName}|${isRidingBike}|${bikeSpeedKmh}|${activeBairroHunters}|${activeFavelaHunters}|${cutRewardCoins}|${cutRewardMessage}|${carretilhaSpec?.id ?? 'none'}|${manivelaSpec?.id ?? 'none'}|${lineSpec.id}|${fpsVal ?? ''}`;
    if (!force && key === this.lastHudKey) return;
    this.lastHudKey = key;

    this.callbacks.onHudUpdate({
      zone,
      compassDeg: compass.deg,
      compassLabel: compass.label,
      altitude: alt,
      isGrounded: this.player.isGrounded,
      isSprinting: this.player.isSprinting,
      pointerLocked: this.pointerLocked,
      kiteMode: this.kitePhysics.mode,
      lineLength: lineLen,
      tensionPct,
      windSpeedKmh: this.kitePhysics.windSpeedKmh,
      kiteAltitude: kiteAlt,
      canCollect,
      kiteHint: this.kiteHintText,
      isPulling: this.kitePhysics.isPulling,
      isSpinning: this.spinToggled,
      desbiqueActive: this.kitePhysics.desbiqueActive,
      bicoAngleDeg,
      lineSlackM,
      nearShopCounter,
      nearF10KiteStall,
      isZooming,
      zoomMultiplier,
      rigPalmRollDeg,
      rigCupped,
      rigZoomDropY,
      rigReelBlend,
      equippedKiteName,
      equippedKiteModelId,
      equippedHasRabiola,
      equippedRabiolaMeters,
      coins,
      cruzoActive,
      cruzoProgressPct,
      cruzoBotName,
      cruzoEngagedCount,
      rabiolaSnagActive,
      rabiolaSnagMode,
      rabiolaSnagTargetName,
      rabiolaSnagProgressPct,
      rabiolaSnagRemainingSec,
      aparoHookedCount,
      aparoSlicePct,
      nearbyCutKiteName,
      nearbyGrabbableLineKiteName,
      isHoldingRecoveredLine,
      recoveredKiteName,
      recoveredKiteModelId,
      recoveredLineColorHex,
      recoveredLineTied,
      isTyingKnot,
      lineSegments,
      maxLineLength,
      spooledLineRemainingMeters,
      lineCapacityMeters,
      lineStockDepleted,
      botsFlyingCount,
      cutKitesCount,
      nearBikeShopCounter,
      ownedBikesCount,
      equippedBikeName,
      isRidingBike,
      bikeSpeedKmh,
      activeBairroHunters,
      activeFavelaHunters,
      botMaxLineMin: botRange.min,
      botMaxLineMax: botRange.max,
      cutRewardCoins,
      cutRewardMessage,
      equippedCarretilhaName: carretilhaSpec?.name ?? null,
      equippedManivelaName: manivelaSpec?.name ?? null,
      equippedLinhaName: lineSpec.name,
      nearBambooShopCounter,
      nearPlayerCar,
      isDrivingCar,
      carSpeedKmh,
      carSeatIndex,
      carSeatName,
      carIsDriver,
      carGear,
      carRpm,
      carColorHex,
      nearCarSpawner,
      equippedBambooId,
      equippedBambooName,
      equippedBambooReachM,
      bambooSwingActive,
      bambooTouchingKiteName,
      bambooUntanglePct,
      bambooLineTautInBranches,
      bambooBlockedKind,
      bambooInFoliage,
      forestKiteHint,
      recoveredForestKitesCount,
      equippedMarimbaName,
      equippedMarimbaColorName,
      equippedMarimbaColorCss,
      equippedMarimbaMaxRangeM,
      marimbaPhase,
      marimbaChargePct,
      marimbaDeployedM,
      marimbaHookedKiteName,
      marimbaUntanglePct,
      cameraMode: this.cameraMode,
      mobileSprintActive: this.touchSprintActive,
      fps: fpsVal,
    });
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const pauseMs = this.isMenuTourPhase(this.phase) ? 750 : 650;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, pauseMs);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let polls = 0;
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      gl.flush();
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED && ++polls < 15) {
        this.frameId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, pauseMs);
      }
    };
    this.frameId = window.setTimeout(poll, 8);
  }

  private syncKiteVisuals(dt: number, resetRabiola = false): void {
    if (!this.kite || !this.rabiola) return;
    const kp = this.kitePhysics;
    const equipped = getEquippedKite(this.inventoryState);
    const inMenuTour = this.isMenuTourPhase(this.phase);
    const hasEquippedOrTitle = inMenuTour || Boolean(equipped) || Boolean(this.recoveredVoada);
    const showLine =
      (hasEquippedOrTitle && (kp.mode === 'flying' || kp.mode === 'lost')) ||
      (kp.mode === 'lost' && this.playerCutDetached);
    const showKite =
      hasEquippedOrTitle &&
      (kp.mode === 'flying' || (kp.mode === 'lost' && !this.playerCutDetached));
    const activeModelId = this.recoveredVoada?.modelId ?? equipped?.modelId ?? null;
    const showRabiola =
      showKite &&
      (inMenuTour || (activeModelId !== null && kiteHasRabiola(activeModelId))) &&
      (resetRabiola || this.rabiola.getTotalLengthMeters() > 0.05);

    this.kite.group.visible = showKite;
    this.rabiola.setVisible(showRabiola);
    if (this.cabrestoMesh) this.cabrestoMesh.visible = showKite;

    // Update multi-segment line & spool layer visuals continuously as lineLength reels/lets out
    this.syncPlayerLineAndSpoolVisuals();

    // Update first-person hands/arms/carretilha rig whenever playing (even if kite is stowed)
    const isPlaying = this.phase === 'playing';
    const zoomLevel = isPlaying
      ? zoomMultiplierToNormalizedLevel(this.cameraZoom.currentZoom)
      : 0;
    const isZooming = isPlaying && this.cameraZoom.currentZoom > 1.02;
    const prevAnchor = this.physicalLine?.getReelAnchorInfo() ?? null;
    const activeBikeSpec = this.bikeRideState.isRiding
      ? getEquippedBikeSpec(this.inventoryState)
      : null;
    const effectiveMaxForFill =
      kp.maxLineLength && kp.maxLineLength > 0
        ? kp.maxLineLength
        : this.carretilhaLineChain.totalLengthMeters;
    const activeLineSpecForFill = getLineTypeSpec(this.inventoryState.equippedLinhaId);
    const isRetractingStub = kp.mode === 'lost' && Boolean(prevAnchor?.isRetracting);
    const airborneChainForFill =
      kp.mode === 'flying' && !(this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha)
        ? Math.min(this.carretilhaLineChain.totalLengthMeters, Math.max(0, kp.lineLength))
        : isRetractingStub && this.physicalLine
          ? Math.min(
              this.carretilhaLineChain.totalLengthMeters,
              Math.max(0, this.physicalLine.sim.retractRemainingLength),
            )
          : 0;
    const spooledRemainingForFill = Math.max(
      0,
      this.carretilhaLineChain.totalLengthMeters - airborneChainForFill,
    );
    const playerWoundFill = computeReelWoundFillRatio({
      connected: kp.mode === 'flying',
      lineLength: kp.lineLength,
      maxLineLength: effectiveMaxForFill,
      isRetracting: false,
      retractProgress: this.physicalLine?.sim.retractProgress ?? 0,
      baseFillAtCut: this.playerCutBaseFill,
      remainingStockMeters: spooledRemainingForFill,
      capacityMeters: Math.max(
        activeLineSpecForFill.maxLineMeters,
        this.carretilhaLineChain.totalLengthMeters,
      ),
    });
    const bareHandLineMode = Boolean(
      (!this.inventoryState.equippedCarretilhaId && !this.inventoryState.equippedManivelaId) ||
        (this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha && kp.mode === 'flying'),
    );
    const holdTubinhoMode = Boolean(
      !this.inventoryState.equippedCarretilhaId &&
        !this.inventoryState.equippedManivelaId &&
        !(this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha && kp.mode === 'flying'),
    );
    const knotTieAlpha =
      this.recoveredVoada && this.recoveredVoada.knotTieAnimTimer > 0
        ? Math.sin(
            (1 -
              this.recoveredVoada.knotTieAnimTimer /
                Math.max(0.01, this.recoveredVoada.knotTieAnimDuration)) *
              Math.PI,
          )
        : 0;
    const launchProg =
      isPlaying && this.kiteLaunchAnim
        ? Math.max(0.001, Math.min(1, this.kiteLaunchAnim.timer / Math.max(0.01, this.kiteLaunchAnim.duration)))
        : 0;
    const collectProg =
      isPlaying && this.kiteCollectAnim
        ? Math.max(0.001, Math.min(1, this.kiteCollectAnim.timer / Math.max(0.01, this.kiteCollectAnim.duration)))
        : 0;
    const pickupProg =
      isPlaying && this.groundPickupAnim
        ? Math.max(0.001, Math.min(1, this.groundPickupAnim.timer / Math.max(0.01, this.groundPickupAnim.duration)))
        : 0;
    const activeAnimHeldConfig =
      this.kiteLaunchAnim?.customization ??
      this.kiteCollectAnim?.customization ??
      this.groundPickupAnim?.customization ??
      null;
    const suppressFootToolsForAnim = Boolean(
      this.kiteLaunchAnim || this.kiteCollectAnim || this.groundPickupAnim,
    );
    const rawEquippedBamboo = suppressFootToolsForAnim
      ? null
      : getEquippedBambooSpec(this.inventoryState);
    const rawEquippedMarimba =
      suppressFootToolsForAnim ||
      !isPlaying ||
      this.isDrivingCar ||
      Boolean(activeBikeSpec) ||
      kp.mode === 'flying'
        ? null
        : getEquippedMarimba(this.inventoryState);
    const useMarimbaActiveTool = Boolean(
      rawEquippedMarimba &&
        (this.marimbaPhysics.phase !== 'idle' ||
          (!rawEquippedBamboo && this.bambooSwingTimer <= 0) ||
          (this.preferredFootTool === 'marimba' && this.bambooSwingTimer <= 0)),
    );
    const activeRigBambooSpec = useMarimbaActiveTool ? null : rawEquippedBamboo;
    const activeRigMarimba = useMarimbaActiveTool ? rawEquippedMarimba : null;

    const rigSnap = this.firstPersonRig?.update(
      this.player,
      this.kitePhysics,
      prevAnchor,
      isZooming,
      isPlaying && this.cameraMode === 'first_person' && !this.isDrivingCar,
      this.tourTime,
      dt,
      bareHandLineMode,
      activeBikeSpec ? { ride: this.bikeRideState, spec: activeBikeSpec } : null,
      playerWoundFill,
      zoomLevel,
      {
        bambooSpec: activeRigBambooSpec,
        bambooSwingAlpha:
          this.bambooSwingTimer > 0 ? 1 - this.bambooSwingTimer / 0.38 : 0,
        bambooPhysics: this.bambooRigPhysics,
        knotTieAlpha,
        launchProgress: launchProg,
        collectProgress: collectProg,
        groundPickupProgress: pickupProg,
        heldKiteConfig: activeAnimHeldConfig,
        holdTubinho: holdTubinhoMode,
        carDrive: null,
        marimba: activeRigMarimba
          ? { item: activeRigMarimba, state: this.marimbaPhysics }
          : null,
      },
    );

    const showSeatedCarOccupant = isPlaying && this.isDrivingCar;
    const showThirdPersonPlayer =
      (isPlaying &&
        (this.cameraMode === 'third_person' || this.cameraMode === 'kite_cam')) ||
      showSeatedCarOccupant;
    const equippedBambooSpec = activeRigBambooSpec;
    if (this.playerCharacterRig) {
      this.playerCharacterRig.group.visible = showThirdPersonPlayer;
      if (showThirdPersonPlayer) {
        if (showSeatedCarOccupant) {
          const seat = getCarSeatSpec(this.activeCarSeatIndex);
          carLocalToWorld(
            this.playerCarState,
            seat.localX,
            0.05 + (seat.seatY - 0.42),
            seat.localZ,
            _vecB,
          );
          this.playerCharacterRig.group.position.copy(_vecB);
          this.playerCharacterRig.group.rotation.set(
            0,
            this.playerCarState.yaw,
            0,
            'YXZ',
          );
          // Hide own head ONLY in 1st-person inside car so arms/torso/dash/wheel remain visible without skull clipping
          this.playerCharacterRig.headGroup.visible = this.cameraMode !== 'first_person';
          const clampedBodyHeadYaw =
            this.cameraMode !== 'first_person'
              ? Math.max(
                  -1.25,
                  Math.min(
                    1.25,
                    (() => {
                      let d = (this.carOrbitYaw - this.playerCarState.yaw) % (Math.PI * 2);
                      if (d > Math.PI) d -= Math.PI * 2;
                      if (d < -Math.PI) d += Math.PI * 2;
                      return d * 0.48;
                    })(),
                  ),
                )
              : 0;
          applyHumanCharacterAnimation(this.playerCharacterRig, {
            mode: 'car',
            elapsedTime: this.tourTime,
            speedMps: Math.abs(this.playerCarState.speed),
            walkDistance: 0,
            headPitch: this.cameraMode !== 'first_person' ? this.carOrbitPitch * 0.35 : 0,
            headYaw: clampedBodyHeadYaw,
            steerAngle: this.playerCarState.steerAngle,
            isCarDriver: seat.isDriver,
            headOffsetX: -this.carHeadLeanX,
            headOffsetY: this.carHeadLeanY,
            headOffsetZ: -this.carHeadLeanZ,
          });
          this.playerCharacterRig.setHeldHandKite(null, false);
          this.playerCharacterRig.carretilha.group.visible = false;
          if (this.playerCharacterRig.manivela) {
            this.playerCharacterRig.manivela.group.visible = false;
          }
          this.playerCharacterRig.tubinho.group.visible = false;
          this.playerCharacterRig.setMarimbaAppearance(null, 'preta', false, 1);
          this.playerCharacterRig.setBambooAppearance(null);
          this.playerCharacterRig.setBackKiteVisible(false);
        } else {
          this.playerCharacterRig.headGroup.visible = true;
          this.playerCharacterRig.group.position.set(
            this.player.x,
            this.player.y,
            this.player.z,
          );
          this.playerCharacterRig.group.rotation.set(
            0,
            this.player.yaw,
            activeBikeSpec ? this.bikeRideState.leanRoll * 0.45 : 0,
            'YXZ',
          );

          const speedMag = Math.hypot(this.player.vx, this.player.vz);
          const animMode = activeBikeSpec
            ? 'bike'
            : pickupProg > 0
              ? 'kite_pickup_ground'
              : launchProg > 0
                ? 'kite_launching'
                : collectProg > 0
                  ? 'kite_collecting'
                  : !this.player.isGrounded
                    ? 'airborne'
                    : activeRigMarimba && kp.mode !== 'flying'
                      ? 'marimba'
                      : equippedBambooSpec && kp.mode !== 'flying'
                        ? 'bamboo'
                        : kp.mode === 'lost'
                          ? 'kite_reeling_broken'
                          : kp.mode === 'flying'
                            ? 'kite_flying'
                            : speedMag > 0.25
                              ? this.player.isSprinting
                                ? 'run'
                                : 'walk'
                              : 'idle';

          const marimbaThrowAlpha =
            this.marimbaPhysics.throwAnimTimer > 0
              ? 1 - this.marimbaPhysics.throwAnimTimer / 0.34
              : 0;

          const hasReelGearInHand = Boolean(
            (this.inventoryState.equippedCarretilhaId || this.inventoryState.equippedManivelaId) &&
              !bareHandLineMode &&
              !activeBikeSpec &&
              !activeRigMarimba &&
              !(equippedBambooSpec && kp.mode !== 'flying') &&
              pickupProg === 0,
          );
          const hasManivelaEquipped = Boolean(
            this.inventoryState.equippedManivelaId &&
              !(this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha),
          );

          let headYaw3p = 0;
          let headPitch3p = Math.max(-0.55, Math.min(0.68, this.player.pitch * 0.55));
          if (kp.mode === 'flying') {
            const dxK = kp.x - this.player.x;
            const dzK = kp.z - this.player.z;
            const dyK = kp.y - (this.player.y + 1.5);
            const distK = Math.max(1, Math.hypot(dxK, dzK));
            const targetKiteYaw = Math.atan2(-dxK, -dzK);
            let relKYaw = (targetKiteYaw - this.player.yaw) % (Math.PI * 2);
            if (relKYaw > Math.PI) relKYaw -= Math.PI * 2;
            if (relKYaw < -Math.PI) relKYaw += Math.PI * 2;
            headYaw3p = Math.max(-0.78, Math.min(0.78, relKYaw * 0.65));
            headPitch3p = Math.max(-0.25, Math.min(0.72, Math.atan2(dyK, distK)));
          } else if (this.cameraMode === 'third_person') {
            let relOrbit = (this.thirdPersonOrbitYaw - this.player.yaw) % (Math.PI * 2);
            if (relOrbit > Math.PI) relOrbit -= Math.PI * 2;
            if (relOrbit < -Math.PI) relOrbit += Math.PI * 2;
            headYaw3p = Math.max(-0.72, Math.min(0.72, relOrbit * 0.45));
            headPitch3p = Math.max(-0.55, Math.min(0.68, this.thirdPersonOrbitPitch * 0.5));
          }

          applyHumanCharacterAnimation(this.playerCharacterRig, {
            mode: animMode,
            elapsedTime: this.tourTime,
            speedMps: speedMag,
            walkDistance: this.player.walkDistance,
            isPulling: kp.isPulling,
            isReelingIn: this.reelInHoldTimer > 0 || kp.reelVelocity > 0.12 || this.autoCollectingKite,
            isLettingOut: kp.reelVelocity < -0.12,
            windingPhase: rigSnap?.spoolAngle ?? this.tourTime * 6,
            launchProgress: launchProg,
            collectProgress: collectProg,
            pickupProgress: pickupProg,
            headPitch: headPitch3p,
            headYaw: headYaw3p,
            pedalPhase: this.bikeRideState.pedalPhase,
            steerAngle: this.bikeRideState.steerAngle,
            bambooSwingAlpha:
              this.bambooSwingTimer > 0 ? 1 - this.bambooSwingTimer / 0.38 : 0,
            bambooBlockedFraction: this.bambooRigPhysics.blockedFraction,
            bambooBendX: this.bambooRigPhysics.bendX,
            marimbaPhase: this.marimbaPhysics.phase,
            marimbaChargeAlpha: this.marimbaPhysics.chargeAlpha,
            marimbaThrowAlpha,
            marimbaReelPhase: this.marimbaPhysics.reelPhase,
            holdingLeftGear: hasReelGearInHand,
            hasManivelaEquipped,
          });

          const show3pHeldLaunch = launchProg > 0 && launchProg < 0.44;
          const show3pHeldCollect = collectProg >= 0.5 && collectProg < 0.94;
          const show3pHeldPickup = pickupProg >= 0.54 && pickupProg < 0.94;
          if (show3pHeldLaunch && this.kiteLaunchAnim) {
            this.playerCharacterRig.setHeldHandKite(this.kiteLaunchAnim.customization, true, 'launch');
          } else if (show3pHeldCollect && this.kiteCollectAnim) {
            this.playerCharacterRig.setHeldHandKite(this.kiteCollectAnim.customization, true, 'collect');
          } else if (show3pHeldPickup && this.groundPickupAnim) {
            this.playerCharacterRig.setHeldHandKite(this.groundPickupAnim.customization, true, 'pickup');
          } else {
            this.playerCharacterRig.setHeldHandKite(null, false);
          }

          if (activeRigMarimba && kp.mode !== 'flying' && !activeBikeSpec && pickupProg === 0) {
            const showTipResting =
              this.marimbaPhysics.phase === 'idle' ||
              this.marimbaPhysics.phase === 'charging';
            this.playerCharacterRig.setMarimbaAppearance(
              activeRigMarimba.specId,
              activeRigMarimba.colorId,
              showTipResting,
              this.marimbaPhysics.woundFillRatio,
            );
          } else {
            this.playerCharacterRig.setMarimbaAppearance(null, 'preta', false, 1);
          }

          if (equippedBambooSpec && kp.mode !== 'flying' && !activeBikeSpec && !activeRigMarimba && pickupProg === 0) {
            this.playerCharacterRig.setBambooAppearance(
              equippedBambooSpec.id,
              this.bambooRigPhysics.blockedFraction,
              this.bambooRigPhysics.bendX,
            );
          } else {
            this.playerCharacterRig.setBambooAppearance(null);
          }

          this.playerCharacterRig.carretilha.group.visible =
            hasReelGearInHand && !this.playerCharacterRig.manivela;
          if (this.playerCharacterRig.manivela) {
            this.playerCharacterRig.manivela.group.visible = hasReelGearInHand;
          }
          this.playerCharacterRig.tubinho.group.visible =
            (kp.mode === 'flying' || kp.mode === 'lost' || launchProg > 0) &&
            holdTubinhoMode &&
            !activeBikeSpec &&
            !activeRigMarimba &&
            !(equippedBambooSpec && kp.mode !== 'flying') &&
            pickupProg === 0;
          if (this.playerCharacterRig.carretilha.group.visible) {
            this.playerCharacterRig.carretilha.setWoundFillRatio(playerWoundFill);
            this.playerCharacterRig.carretilha.spoolGroup.rotation.x =
              rigSnap?.spoolAngle ?? 0;
          }
          if (this.playerCharacterRig.manivela?.group.visible) {
            this.playerCharacterRig.manivela.setWoundFillRatio(playerWoundFill);
            this.playerCharacterRig.manivela.wheelGroup.rotation.x =
              rigSnap?.spoolAngle ?? 0;
          }
          if (this.playerCharacterRig.tubinho.group.visible) {
            this.playerCharacterRig.tubinho.setWoundFillRatio(playerWoundFill);
          }
          this.syncPlayerBackKiteVisual();
          if (
            hasReelGearInHand ||
            activeRigMarimba ||
            kp.mode === 'flying' ||
            kp.mode === 'lost'
          ) {
            this.playerCharacterRig.updateAnchorMatrices(false);
          }
        }
      }
    }

    this.syncMarimbaWorldVisuals(
      isPlaying ? activeRigMarimba : null,
      rigSnap?.holdingMarimba && rigSnap.marimbaExitWorld ? rigSnap.marimbaExitWorld : null,
    );

    if (showThirdPersonPlayer && activeBikeSpec) {
      if (
        !this.playerBikeVisual ||
        this.playerBikeVisual.frameColor !== activeBikeSpec.frameColor ||
        this.playerBikeVisual.accentColor !== activeBikeSpec.accentColor
      ) {
        this.disposePlayerBikeVisual();
        const builtBike = buildCompositeBicycleMesh(
          activeBikeSpec.frameColor,
          activeBikeSpec.accentColor,
          true,
        );
        this.playerBikeVisual = {
          ...builtBike,
          frameColor: activeBikeSpec.frameColor,
          accentColor: activeBikeSpec.accentColor,
        };
        this.scene.add(this.playerBikeVisual.group);
      }
      this.playerBikeVisual.group.visible = true;
      this.playerBikeVisual.group.position.set(
        this.player.x,
        this.player.y,
        this.player.z,
      );
      this.playerBikeVisual.group.rotation.set(
        0,
        this.player.yaw,
        this.bikeRideState.leanRoll * 0.55,
        'YXZ',
      );
      this.thirdPersonBikeWheelRot += this.bikeRideState.speedMps * dt * 2.8;
      this.playerBikeVisual.frontWheel.rotation.x = this.thirdPersonBikeWheelRot;
      this.playerBikeVisual.rearWheel.rotation.x = this.thirdPersonBikeWheelRot;
      this.playerBikeVisual.forkGroup.rotation.y = this.bikeRideState.steerAngle;
      this.playerBikeVisual.crankGroup.rotation.x = this.bikeRideState.pedalPhase;
    } else if (this.playerBikeVisual) {
      this.playerBikeVisual.group.visible = false;
    }

    if (!showLine) {
      this.physicalLine?.setVisible(false);
      return;
    }

    if (showKite) {
      this.kite.group.position.set(kp.x, kp.y, kp.z);
      this.kite.group.rotation.order = 'YXZ';
      this.kite.group.rotation.set(kp.pitch, kp.yaw, kp.roll, 'YXZ');
      this.kite.setWingFlex(kp.wingFlex);
      this.kite.updateFlightVisuals?.({
        elapsedTime: this.tourTime,
        windSpeed: Math.hypot(kp.windX, kp.windY, kp.windZ),
        airSpeed: Math.hypot(kp.windX - kp.vx, kp.windY - kp.vy, kp.windZ - kp.vz),
        tension: kp.tension,
        sunDir: this.sunDir,
        nightMix:
          this.settings.skyTimeMode === 'noite' && !this.isLobbyShowcasePhase(this.phase)
            ? 1
            : 0,
      });
      this.kite.group.updateMatrixWorld(true);

      // Tail anchor -> Rabiola simulation (completely skipped when model has no rabiola, e.g. Raia)
      if (showRabiola) {
        _vecC.copy(this.kite.anchors.tailAnchor).applyMatrix4(this.kite.group.matrixWorld);
        if (resetRabiola) {
          _vecD.set(kp.windX, Math.min(-0.18, kp.windY * 0.35 - 0.18), kp.windZ);
          this.rabiola.resetAt(_vecC, _vecD);
        } else {
          _vecA.copy(this.kite.anchors.topTip).applyMatrix4(this.kite.group.matrixWorld);
          const cosPitch = Math.cos(kp.pitch);
          const faceNx = Math.sin(kp.yaw) * cosPitch;
          const faceNy = -Math.sin(kp.pitch);
          const faceNz = Math.cos(kp.yaw) * cosPitch;
          let obstacleRabPin: RabiolaSnagPin | null = null;
          if (
            !this.latestPlayerRabiolaPin &&
            kp.obstacleSnagged &&
            kp.snagBy === 'rabiola' &&
            kp.snagAnchor
          ) {
            const pin = this._playerRabObsPinScratch;
            pin.paramU = kp.snagRabiolaParamU ?? 0.45;
            pin.contactPoint = kp.snagAnchor;
            if (kp.snagNormal) {
              pin.hookNormal = kp.snagNormal;
            } else {
              this._playerRabPinNormalScratch.x = 0;
              this._playerRabPinNormalScratch.y = 1;
              this._playerRabPinNormalScratch.z = 0;
              pin.hookNormal = this._playerRabPinNormalScratch;
            }
            if (kp.snagTangent) {
              pin.lineTangent = kp.snagTangent;
            } else {
              this._playerRabPinTangentScratch.x = 1;
              this._playerRabPinTangentScratch.y = 0;
              this._playerRabPinTangentScratch.z = 0;
              pin.lineTangent = this._playerRabPinTangentScratch;
            }
            obstacleRabPin = pin;
          }
          const activePlayerRabPin = this.latestPlayerRabiolaPin ?? obstacleRabPin;
          const obsIdx = this.obstacleIndex;
          this._playerRabCenterScratch.x = kp.x;
          this._playerRabCenterScratch.y = kp.y;
          this._playerRabCenterScratch.z = kp.z;
          this._playerRabTopScratch.x = _vecA.x;
          this._playerRabTopScratch.y = _vecA.y;
          this._playerRabTopScratch.z = _vecA.z;
          this._playerRabFaceScratch.x = faceNx;
          this._playerRabFaceScratch.y = faceNy;
          this._playerRabFaceScratch.z = faceNz;
          this._playerRabCamScratch.x = this.camera.position.x;
          this._playerRabCamScratch.y = this.camera.position.y;
          this._playerRabCamScratch.z = this.camera.position.z;

          const rw = this._playerRabWindScratch;
          rw.windX = kp.windX;
          rw.windY = kp.windY;
          rw.windZ = kp.windZ;
          rw.kiteVx = kp.vx;
          rw.kiteVy = kp.vy;
          rw.kiteVz = kp.vz;
          rw.desbiquePulse = kp.desbiquePulse;
          rw.isPulling = kp.isPulling || Boolean(activePlayerRabPin);
          rw.desbiqueActive = kp.desbiqueActive;
          rw.kiteBicoAngVel = kp.bicoAngVel;
          rw.tension = kp.tension;
          // Embolada só ocorre em pipas voadas (cortadas), nunca enquanto o jogador empina.
          rw.voadaEmboloIntensity = 0;
          rw.voadaSpinDir = 1;
          rw.kiteCenterWorld = this._playerRabCenterScratch;
          rw.kiteTopWorld = this._playerRabTopScratch;
          rw.kiteFaceNormal = this._playerRabFaceScratch;
          rw.kiteClearanceRadius = 0.58;
          rw.cameraPos = this._playerRabCamScratch;
          rw.solidObstacleResolver = null;
          rw.obstacleResolver = obsIdx ? obsIdx.rabiolaResolver : null;

          this.rabiola.update(
            _vecC,
            rw,
            this.tourTime,
            dt,
            terrainHeightAt,
            activePlayerRabPin,
          );
        }
      } else {
        this.latestPlayerRabiolaPin = null;
      }

      // Cabresto (2-leg bridle) + single continuous Physical Line from reel exit to bridle knot
      _vecA.copy(this.kite.anchors.bridleTop).applyMatrix4(this.kite.group.matrixWorld);
      _vecB.copy(this.kite.anchors.bridleBottom).applyMatrix4(this.kite.group.matrixWorld);
      computeLocalBridleKnot(
        this.kite.anchors.bridleTop,
        this.kite.anchors.bridleBottom,
        this.kite.scale,
        _vecD,
      ).applyMatrix4(this.kite.group.matrixWorld);

      if (this.cabrestoPositions && this.cabrestoGeo) {
        this.cabrestoPositions[0] = _vecA.x;
        this.cabrestoPositions[1] = _vecA.y;
        this.cabrestoPositions[2] = _vecA.z;
        this.cabrestoPositions[3] = _vecD.x;
        this.cabrestoPositions[4] = _vecD.y;
        this.cabrestoPositions[5] = _vecD.z;
        this.cabrestoPositions[6] = _vecB.x;
        this.cabrestoPositions[7] = _vecB.y;
        this.cabrestoPositions[8] = _vecB.z;
        (this.cabrestoGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    } else {
      this.latestPlayerRabiolaPin = null;
      _vecD.set(kp.x, kp.y, kp.z);
    }

    if (this.physicalLine) {
      const using3pRig =
        this.cameraMode !== 'first_person' &&
        isPlaying &&
        !this.isDrivingCar &&
        !this.customReelExitOverride &&
        Boolean(this.playerCharacterRig);
      const usingRigAnchors =
        !using3pRig && Boolean(rigSnap && isPlaying && !this.customReelExitOverride);
      const isBareRig = Boolean(rigSnap?.bareHandMode);
      const isHoldingTubinho3p = using3pRig && Boolean(this.playerCharacterRig?.tubinho.group.visible);
      const isHoldingTubinho1p = usingRigAnchors && Boolean(rigSnap?.holdTubinho);
      const releasedBlend = isBareRig ? 0 : (rigSnap?.lineReleasedToSpool ?? 0);
      const reelExit = using3pRig
        ? isBareRig
          ? {
              x: this.playerCharacterRig!.handLineWorld.x,
              y: this.playerCharacterRig!.handLineWorld.y,
              z: this.playerCharacterRig!.handLineWorld.z,
            }
          : {
              x:
                this.playerCharacterRig!.handLineWorld.x +
                (this.playerCharacterRig!.cupLipWorld.x -
                  this.playerCharacterRig!.handLineWorld.x) *
                  releasedBlend,
              y:
                this.playerCharacterRig!.handLineWorld.y +
                (this.playerCharacterRig!.cupLipWorld.y -
                  this.playerCharacterRig!.handLineWorld.y) *
                  releasedBlend,
              z:
                this.playerCharacterRig!.handLineWorld.z +
                (this.playerCharacterRig!.cupLipWorld.z -
                  this.playerCharacterRig!.handLineWorld.z) *
                  releasedBlend,
            }
        : usingRigAnchors
          ? isBareRig
            ? rigSnap!.rightHandLineWorld
            : {
                x:
                  rigSnap!.rightHandLineWorld.x +
                  (rigSnap!.cupLipWorld.x - rigSnap!.rightHandLineWorld.x) *
                    releasedBlend,
                y:
                  rigSnap!.rightHandLineWorld.y +
                  (rigSnap!.cupLipWorld.y - rigSnap!.rightHandLineWorld.y) *
                    releasedBlend,
                z:
                  rigSnap!.rightHandLineWorld.z +
                  (rigSnap!.cupLipWorld.z - rigSnap!.rightHandLineWorld.z) *
                    releasedBlend,
              }
          : getPlayerReelExitPosition(this.player, this.customReelExitOverride);
      const guidePoints = using3pRig
        ? isBareRig
          ? isHoldingTubinho3p
            ? [
                {
                  x: this.playerCharacterRig!.spoolWorld.x,
                  y: this.playerCharacterRig!.spoolWorld.y,
                  z: this.playerCharacterRig!.spoolWorld.z,
                },
              ]
            : []
          : releasedBlend > 0.75
            ? [
                {
                  x: this.playerCharacterRig!.spoolWorld.x,
                  y: this.playerCharacterRig!.spoolWorld.y,
                  z: this.playerCharacterRig!.spoolWorld.z,
                },
              ]
            : [
                {
                  x: this.playerCharacterRig!.spoolWorld.x,
                  y: this.playerCharacterRig!.spoolWorld.y,
                  z: this.playerCharacterRig!.spoolWorld.z,
                },
                {
                  x: this.playerCharacterRig!.cupLipWorld.x,
                  y: this.playerCharacterRig!.cupLipWorld.y,
                  z: this.playerCharacterRig!.cupLipWorld.z,
                },
              ]
        : usingRigAnchors
          ? isBareRig
            ? [isHoldingTubinho1p ? rigSnap!.spoolWorld : rigSnap!.leftHandLineWorld]
            : releasedBlend > 0.75
              ? [rigSnap!.spoolWorld]
              : [rigSnap!.spoolWorld, rigSnap!.cupLipWorld]
          : [];
      const lineAttachTarget = _vecD;

      if (resetRabiola) {
        this.physicalLine.resetAt(reelExit, lineAttachTarget, guidePoints);
      } else {
        this.physicalLine.update({
          reelExit,
          guidePoints,
          kiteAttach: lineAttachTarget,
          connectedToKite: kp.mode === 'flying',
          lineLength: kp.lineLength,
          tension: kp.tension,
          desbiqueActive: kp.desbiqueActive,
          desbiqueSlack: kp.desbiqueSlack,
          desbiquePulse: kp.desbiquePulse,
          isPulling: kp.isPulling,
          letOutSlack: kp.letOutSlack,
          reelVelocity: kp.reelVelocity,
          windX: kp.windX,
          windY: kp.windY,
          windZ: kp.windZ,
          kiteVx: kp.vx,
          kiteVy: kp.vy,
          kiteVz: kp.vz,
          elapsedTime: this.tourTime,
          dt,
          groundHeightFn: surfaceHeightAt,
          boxColliders: this.worldData.boxColliders,
          cylinderColliders: this.worldData.cylinderColliders,
          trees: this.worldData.trees,
          powerWireSpans: this.powerWireSpans,
          cruzoPin: this.latestPlayerLinePin,
          cruzoPins: this.latestPlayerLinePins,
          colliderQuery: this.colliderQuery,
          obstacleIndex: this.obstacleIndex,
          slowRetract: false,
          cameraPos: {
            x: this.camera.position.x,
            y: this.camera.position.y,
            z: this.camera.position.z,
          },
          isManivelaEquipped: Boolean(
            this.inventoryState.equippedManivelaId &&
              !(this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha),
          ),
          isCarretilhaEquipped: Boolean(
            !this.inventoryState.equippedManivelaId &&
              this.inventoryState.equippedCarretilhaId &&
              !(this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha),
          ),
        });

        // Once progressive retraction completes on a lost kite, ready next kite launch
        if (kp.mode === 'lost' && !this.physicalLine.sim.isRetracting) {
          kp.mode = 'stowed';
          kp.lineLength = 10.5;
          kp.targetLineLength = 10.5;
          this.playerCutDetached = false;
          this.setKiteHint(
            getEquippedKite(this.inventoryState)
              ? 'Linha recolhida · Pressione [E] para lançar nova pipa'
              : 'Linha recolhida · Equipe uma pipa no inventário [I]',
            3.0,
          );
          this.pushHudSnapshot(true);
        }
      }
    }
  }

  private processBotManagerStepResult(
    botRes: ReturnType<KiteBotWorldManager['update']>,
  ): void {
    if (!this.botManager) return;
    this.latestCruzoResult = botRes.cruzoResult;
    this.latestRabiolaSnagResult = botRes.rabiolaSnagResult;
    this.latestPlayerLinePin = botRes.playerPin;
    this.latestPlayerLinePins = botRes.playerPins;
    this.latestPlayerRabiolaPin = botRes.playerRabiolaPin;
    this.latestMultiCruzoCount = botRes.multiCruzoCount;
    this.latestMultiAparoCount = botRes.multiAparoCount;
    this.latestAparoSlicePct = botRes.sliceProgressPct;

    if (botRes.cruzoResult.playerCut && this.kitePhysics.mode === 'flying') {
      this.audio.playLineCut();
      this.detachPlayerKiteToVoada(
        botRes.cruzoResult.cutParamPlayer ?? 0.5,
        'Linha cortada no cruzo! Recolhendo linha...',
      );
    } else {
      if (
        this.physicalLine &&
        this.kitePhysics.mode === 'flying' &&
        this.latestPlayerLinePins.length > 0
      ) {
        this.physicalLine.applyCruzoPinsAndSyncGeometry(
          this.latestPlayerLinePins,
          this.camera.position,
        );
      }
    }

    if (botRes.justCutBotName) {
      this.audio.playLineCut();
      const reward = processValidCutReward(
        this.cutRewardLedger,
        this.inventoryState.coins,
        botRes.justCutId,
        botRes.justCutBotName,
        botRes.justCutKiteName,
      );
      if (reward.rewarded) {
        this.inventoryState = creditCoins(this.inventoryState, reward.amount);
        saveInventoryToStorage(this.inventoryState);
        this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
        this.cutRewardBannerCoins = reward.amount;
        this.cutRewardBannerText = reward.message;
        this.cutRewardBannerTimer = 4.0;
        this.setKiteHint(
          `Você cortou ${botRes.justCutBotName}! + R$ ${reward.amount}`,
          3.4,
        );
      } else {
        this.setKiteHint(
          `Você cortou ${botRes.justCutBotName}! (${botRes.justCutKiteName ?? 'Pipa'})`,
          3.2,
        );
      }
      this.pushHudSnapshot(true);
    }

    if (botRes.justPicotadaBotName) {
      this.setKiteHint(`Picotou a rabiola de ${botRes.justPicotadaBotName}!`, 2.6);
      this.pushHudSnapshot(true);
    } else if (botRes.playerRabiolaPicotadaByBotName) {
      const remRab = Math.max(0, this.kitePhysics.rabiolaMeters ?? 0);
      if (this.recoveredVoada) {
        this.recoveredVoada.rabiolaMeters = remRab;
      } else {
        const eqForCut = getEquippedKite(this.inventoryState);
        if (eqForCut) {
          this.inventoryState = applyKiteRabiolaCut(
            this.inventoryState,
            eqForCut.instanceId,
            remRab,
          );
          this.persistActiveInventory();
          this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
        }
      }
      this.setKiteHint(
        remRab <= 0.05
          ? `Rabiola cortada por ${botRes.playerRabiolaPicotadaByBotName}! Equipe uma nova no inventário.`
          : `Rabiola picotada por ${botRes.playerRabiolaPicotadaByBotName}! Restam ${remRab.toFixed(1)}m.`,
        3.0,
      );
      this.pushHudSnapshot(true);
    }

    if (botRes.slicedFreeCutIds.length > 0) {
      this.audio.playLineCut();
      const firstSlice = botRes.cutVoadaSliceEvents[0];
      const hintMsg =
        firstSlice?.attachMode === 'rabiola'
          ? 'Rabiola da pipa aparada fatiada em pedaços!'
          : firstSlice?.attachMode === 'trailing_line'
            ? 'Linha da pipa aparada fatiada em pedaços!'
            : 'Pipa aparada fatiada no puxão forte e liberada!';
      this.setKiteHint(hintMsg, 2.8);
      this.pushHudSnapshot(true);
    }

    const capturedList =
      botRes.aparoCapturedCuts.length > 0
        ? botRes.aparoCapturedCuts
        : botRes.aparoCapturedCut
          ? [botRes.aparoCapturedCut]
          : [];
    if (capturedList.length > 0) {
      for (let i = 0; i < capturedList.length; i++) {
        const captured = capturedList[i];
        const baseRab = KITE_CATALOG[captured.modelId]?.baseRabiolaMeters ?? 0;
        const extraRab = Math.max(0, Math.round(captured.rabiolaMeters - baseRab));
        const addRes = addCapturedKiteToInventory(this.inventoryState, {
          cutId: captured.cutId,
          modelId: captured.modelId,
          name: captured.kiteName,
          extraRabiolaMeters: extraRab,
          customization: captured.customization,
        });
        if (!addRes.error) {
          this.inventoryState = addRes.state;
        }
        this.botManager.markCutKiteCollected(captured.cutId);
      }
      saveInventoryToStorage(this.inventoryState);
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.audio.playKiteCollect();
      this.setKiteHint(
        capturedList.length > 1
          ? `Aparo múltiplo! ${capturedList.length} pipas capturadas!`
          : `Aparo perfeito! "${capturedList[0].kiteName}" capturada!`,
        3.0,
      );
      this.pushHudSnapshot(true);
    }

    const playerCapturedLines = botRes.capturedLinePieces.filter(
      (ev) => ev.carrierKind === 'player',
    );
    if (playerCapturedLines.length > 0) {
      this.audio.playKiteCollect();
      this.setKiteHint(
        'Pedaço de linha avoada interceptado (estoque da carretilha inalterado).',
        2.2,
      );
      this.pushHudSnapshot(true);
    }

    const playerCapturedRabs = botRes.capturedRabiolaEvents.filter(
      (ev) => ev.carrierKind === 'player' && !this.collectedDetachedRabiolaIds.has(ev.pieceId),
    );
    if (playerCapturedRabs.length > 0) {
      let totalRabM = 0;
      for (let i = 0; i < playerCapturedRabs.length; i++) {
        this.collectedDetachedRabiolaIds.add(playerCapturedRabs[i].pieceId);
        totalRabM += playerCapturedRabs[i].meters;
      }
      const addMeters = Math.max(1, Math.round(totalRabM));
      this.inventoryState = {
        ...this.inventoryState,
        rabiolaStockMeters: Math.max(0, (this.inventoryState.rabiolaStockMeters ?? 0) + addMeters),
      };
      saveInventoryToStorage(this.inventoryState);
      this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
      this.audio.playKiteCollect();
      this.setKiteHint(
        `Xepou pedaço de rabiola (+${addMeters}m no estoque)!`,
        2.6,
      );
      this.pushHudSnapshot(true);
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const nowMs = performance.now();
    const rawDt = Math.max(0, (nowMs - this.lastTickMs) / 1000);
    this.lastTickMs = nowMs;
    const dt = Math.min(rawDt, 0.05);

    this.fpsSampleFrames += 1;
    this.fpsSampleElapsed += rawDt;
    if (this.fpsSampleElapsed >= 0.5) {
      this.currentFps = Math.max(
        1,
        Math.round(this.fpsSampleFrames / Math.max(0.001, this.fpsSampleElapsed)),
      );
      this.fpsSampleFrames = 0;
      this.fpsSampleElapsed = 0;
    }

    if (
      this.phase === 'playing' &&
      this.settings.autoQuality &&
      !this.isSoftwareGl &&
      rawDt > 0.001 &&
      rawDt < 0.25
    ) {
      const nextQuality = evaluateAdaptiveQualityStep({
        state: this.adaptiveQualityState,
        currentQuality: this.settings.quality,
        instantFps: 1 / rawDt,
        dtSec: rawDt,
        isMobile: this.deviceProfile.isMobile,
      });
      if (nextQuality && nextQuality !== this.settings.quality) {
        this.isApplyingAutoQuality = true;
        try {
          const updatedSettings: GameSettings = {
            ...this.settings,
            quality: nextQuality,
          };
          this.updateSettings(updatedSettings);
          this.callbacks.onAutoQualityAdjusted?.(nextQuality);
        } finally {
          this.isApplyingAutoQuality = false;
        }
      }
    }

    // Ambient world motion (runs gently in menu/loading tour, playing & editor, pauses in paused/shops)
    if (
      this.isMenuTourPhase(this.phase) ||
      this.phase === 'playing' ||
      this.phase === 'editor'
    ) {
      this.tourTime += dt;
      if (this.skyDomeMat) {
        this.skyDomeMat.uniforms.uTime.value = this.tourTime;
      }
      for (let i = 0; i < this.palmCrowns.length; i++) {
        const pc = this.palmCrowns[i];
        pc.obj.rotation.z = Math.sin(this.tourTime * 1.3 + pc.phaseOffset) * 0.045;
        pc.obj.rotation.x = Math.cos(this.tourTime * 1.0 + pc.phaseOffset) * 0.03;
      }
      for (let i = 0; i < this.vendorHeadRefs.length; i++) {
        const head = this.vendorHeadRefs[i];
        head.rotation.y = Math.sin(this.tourTime * 0.85 + i * 2.1) * 0.24;
        head.rotation.x = Math.sin(this.tourTime * 1.3 + i * 1.4) * 0.05;
      }
      for (let i = 0; i < this.manualBotActors.length; i++) {
        const bot = this.manualBotActors[i];
        bot.animPhase = this.tourTime + i * 1.35;
        bot.headGroup.rotation.y = Math.sin(bot.animPhase * 0.72) * 0.22;
        bot.headGroup.rotation.x = 0.22 + Math.sin(bot.animPhase * 1.15) * 0.06;
        bot.rightArm.rotation.x = Math.sin(bot.animPhase * 1.9) * 0.08;
      }
      for (let i = 0; i < this.manualXepeiroActors.length; i++) {
        const xp = this.manualXepeiroActors[i];
        xp.animPhase = this.tourTime + i * 1.75;
        xp.headGroup.rotation.y = Math.sin(xp.animPhase * 0.95) * 0.34;
        xp.headGroup.rotation.x = Math.sin(xp.animPhase * 1.2) * 0.08;
      }
      const activeFocusX =
        this.phase === 'editor'
          ? this.editorCam.x
          : this.phase === 'map_loading' && this.activeMapId === 'pipao_rabioludo'
            ? ARENA_PIPAO_BOUNDS.centerX
            : this.phase === 'map_loading' && this.activeMapId === 'festival'
              ? 0
              : this.player.x;
      const activeFocusY =
        this.phase === 'editor' ? this.editorCam.y : this.player.y;
      const activeFocusZ =
        this.phase === 'editor'
          ? this.editorCam.z
          : this.phase === 'map_loading' && this.activeMapId === 'pipao_rabioludo'
            ? ARENA_PIPAO_BOUNDS.centerZ
            : this.phase === 'map_loading' && this.activeMapId === 'festival'
              ? 2860
              : this.player.z;

      const worldWind = evaluateWindFieldAt(activeFocusX, activeFocusZ, this.tourTime);
      const windMag = Math.hypot(worldWind.windX, worldWind.windZ) || 1;
      sharedFoliageWindUniforms.uWindTime.value = this.tourTime;
      sharedFoliageWindUniforms.uWindDirXZ.value.set(
        worldWind.windX / windMag,
        worldWind.windZ / windMag,
      );
      sharedFoliageWindUniforms.uWindStrength.value = Math.max(
        0.25,
        Math.min(1.55, windMag / 8.0),
      );

      if (this.dustPoints && this.dustPositions && this.dustPoints.visible) {
        const spanXZ = 116;
        const halfXZ = 58;
        const spanY = 24;
        const baseY = activeFocusY - 2;
        const dvx = worldWind.windX * 0.42;
        const dvz = worldWind.windZ * 0.42;
        for (let i = 0; i < this.dustPositions.length; i += 3) {
          let px = this.dustPositions[i] + dvx * dt;
          let py = this.dustPositions[i + 1] + Math.sin(this.tourTime * 1.4 + i * 0.37) * 0.14 * dt;
          let pz = this.dustPositions[i + 2] + dvz * dt;
          px = activeFocusX + ((((px - activeFocusX + halfXZ) % spanXZ) + spanXZ) % spanXZ) - halfXZ;
          pz = activeFocusZ + ((((pz - activeFocusZ + halfXZ) % spanXZ) + spanXZ) % spanXZ) - halfXZ;
          py = baseY + ((((py - baseY) % spanY) + spanY) % spanY);
          this.dustPositions[i] = px;
          this.dustPositions[i + 1] = py;
          this.dustPositions[i + 2] = pz;
        }
        this.dustPoints.geometry.attributes.position.needsUpdate = true;
      }

      if (this.isLobbyShowcasePhase(this.phase)) {
        this.lobbyShowcase?.update(this.tourTime, dt);
      } else {
        this.trafficManager?.update(dt, activeFocusX, activeFocusZ);
        this.forestKiteManager?.update(dt, this.tourTime, activeFocusZ);
        this.decorativeKitesManager?.update(dt, this.tourTime, activeFocusX, activeFocusZ);
      }
    }

    if (this.phase !== 'playing') {
      setSharedTailCameraZoom(1.0);
    }

    if (this.isLobbyShowcasePhase(this.phase)) {
      if (this.firstPersonRig) {
        this.firstPersonRig.rootGroup.visible = false;
      }
      if (this.playerCharacterRig) {
        this.playerCharacterRig.group.visible = false;
      }
      if (this.playerBikeVisual) {
        this.playerBikeVisual.group.visible = false;
      }
      if (Math.abs(this.camera.fov - 66) > 0.05) {
        this.camera.fov = 66;
        this.camera.updateProjectionMatrix();
      }
      this.syncCameraForPhase();
    } else if (this.isMenuTourPhase(this.phase)) {
      // Gentle airborne kite simulation during Map Loading Tour
      stepKitePhysics(
        this.kitePhysics,
        this.player,
        {
          isPulling: false,
          reelInSteps: 0,
          letOutSteps: 0,
          titleTour: true,
        },
        this.tourTime,
        dt,
        surfaceHeightAt,
      );
      const npcSubsteps = 1;
      for (let sub = 0; sub < npcSubsteps; sub++) {
        const skipVisualUploads = sub < npcSubsteps - 1;
        if (this.botManager) {
          this.botManager.update(
            this.tourTime,
            dt,
            this.kitePhysics,
            this.physicalLine,
            'linha-krypton-x',
            false,
            this.worldData.boxColliders,
            this.worldData.cylinderColliders,
            this.player,
            false,
            this.colliderQuery,
            null,
            skipVisualUploads,
            {
              farDistM: this.activeProfile.botLodFarDistM,
              farStride: this.activeProfile.botVisualStrideFar,
            },
            undefined,
            undefined,
            this.hunterManager?.getExternalFlyingBots(),
          );
        }
        this.hunterManager?.update(
          this.botManager?.getCutKiteStates() ?? [],
          dt,
          {
            elapsedTime: this.tourTime,
            boxColliders: this.worldData.boxColliders,
            cylinderColliders: this.worldData.cylinderColliders,
            colliderQuery: this.colliderQuery,
            obstacleIndex: this.obstacleIndex,
            onCutKiteCollected: (cutId) => {
              this.botManager?.markCutKiteCollected(cutId);
            },
          },
        );
        if (this.collectorManager) {
          this.marimbaCharObstaclesScratch.length = 0;
          this.botManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
          this.hunterManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
          this.collectorManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
          const collectorHooks = this.collectorManager.update({
            dt,
            elapsedTime: this.tourTime,
            playerX: this.player.x,
            playerZ: this.player.z,
            playerCar: { x: this.playerCarState.x, z: this.playerCarState.z },
            surfaceHeightAt,
            boxColliders: this.worldData.boxColliders,
            cylinderColliders: this.worldData.cylinderColliders,
            trees: this.worldData.trees,
            cutKites: this.botManager?.getMarimbaCutKiteCandidates() ?? [],
            otherCharacters: this.marimbaCharObstaclesScratch,
            obstacleIndex: this.obstacleIndex,
            onCutKiteCollected: (cutId) => {
              this.botManager?.markCutKiteCollected(cutId);
            },
          });
          this.botManager?.setExtraMarimbaHookStates(collectorHooks);
        }
      }
      this.syncKiteVisuals(dt, false);

      if (this.firstPersonRig) {
        this.firstPersonRig.rootGroup.visible = false;
      }
      if (this.playerCharacterRig) {
        this.playerCharacterRig.group.visible = false;
      }
      if (this.playerBikeVisual) {
        this.playerBikeVisual.group.visible = false;
      }
      if (Math.abs(this.camera.fov - 72) > 0.05) {
        this.camera.fov = 72;
        this.camera.updateProjectionMatrix();
      }
      this.syncCameraForPhase();
    } else if (this.phase === 'playing') {
      this.bambooSwingTimer = Math.max(0, this.bambooSwingTimer - dt);

      // Keyboard + touch movement input
      const kFwd =
        (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0) -
        (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0);
      const kStr =
        (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') ? 1 : 0) -
        (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') ? 1 : 0);

      const fwd = Math.max(
        -1,
        Math.min(1, kFwd + this.touchMoveY + (this.touchWalkHeld ? 1 : 0)),
      );
      const str = Math.max(-1, Math.min(1, kStr + this.touchMoveX));
      const sprint =
        this.heldKeys.has('ShiftLeft') ||
        this.heldKeys.has('ShiftRight') ||
        (!this.touchWalkHeld && this.touchSprintActive);
      const jumpPressed = this.jumpQueued || this.touchJumpQueued;
      const jumpHeld = this.heldKeys.has('Space') || this.touchJumpHeld;

      this.jumpQueued = false;
      this.touchJumpQueued = false;

      if (this.recoveredVoada && this.recoveredVoada.knotTieAnimTimer > 0) {
        this.recoveredVoada.knotTieAnimTimer = Math.max(
          0,
          this.recoveredVoada.knotTieAnimTimer - dt,
        );
      }

      if (this.botManager) {
        const nearSnagged = this.botManager.findNearestSnaggedCutKite(this.player, 6.5);
        const nearLine = this.botManager.findNearestGrabbableTrailingLine(this.player);
        if (this.recoveredVoada && this.kitePhysics.obstacleSnagged) {
          if (this.kiteHintTimer <= 0) {
            this.forestKiteHintText = `Segure [T] para puxar ${this.recoveredVoada.kiteName} (${this.kitePhysics.snagPartLabel ?? 'presa'})!`;
          }
        } else if (this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha) {
          this.forestKiteHintText = null;
        } else if (nearLine && !this.recoveredVoada && isCutKiteSnagged(nearLine.cutState)) {
          const h = nearLine.cutState.snagHeightAboveGround ?? 4.0;
          const locLabel = nearLine.cutState.snagPartLabel ?? 'obstáculo';
          this.forestKiteHintText = `[T] PUXAR LINHA · ${nearLine.cutState.kiteName} presa (${locLabel}, ~${h.toFixed(1)}m)`;
        } else if (nearSnagged) {
          const h = nearSnagged.snagHeightAboveGround ?? 4.0;
          const locLabel = nearSnagged.snagPartLabel ?? 'nos galhos';
          this.forestKiteHintText = `${nearSnagged.kiteName} presa (${locLabel}, ~${h.toFixed(1)}m) · Aproxime-se da linha [T] ou use Bambu [F] / Marimba [H]`;
        } else if (nearLine && !this.recoveredVoada) {
          this.forestKiteHintText = `[T] PUXAR LINHA · ${nearLine.cutState.kiteName}`;
        } else if (this.kiteHintTimer <= 0) {
          this.forestKiteHintText = null;
        }
      } else if (this.kiteHintTimer <= 0) {
        this.forestKiteHintText = null;
      }

      const equippedBikeSpec = this.bikeRideState.isRiding
        ? getEquippedBikeSpec(this.inventoryState)
        : null;

      // Step launch / retract-collect / ground pickup sequences smoothly with real physics
      if (this.kiteLaunchAnim) {
        this.kiteLaunchAnim.timer += dt;
        const lp = this.kiteLaunchAnim.timer / Math.max(0.01, this.kiteLaunchAnim.duration);
        if (!this.kiteLaunchAnim.released && lp >= 0.44) {
          this.kiteLaunchAnim.released = true;
          this.commitLaunchAirborneKite(this.kiteLaunchAnim);
        }
        if (lp >= 1.0) {
          this.kiteLaunchAnim = null;
          this.syncPlayerBackKiteVisual();
        }
      }

      // Hold [R] (kb.reelCollect) to progressively reel in the flying kite with real tension/crank animation
      const holdingReelKey =
        this.phase === 'playing' &&
        this.heldKeys.has(this.settings.keybinds.reelCollect);
      if (
        holdingReelKey &&
        this.kitePhysics.mode === 'flying' &&
        !this.kiteLaunchAnim &&
        !this.kiteCollectAnim &&
        !this.lmbDown &&
        !this.touchPullHeld
      ) {
        if (canCollectKite(this.kitePhysics, this.player)) {
          this.startKiteCollectAnimation();
        } else {
          this.reelInAccum += dt * 10.5;
          this.reelInHoldTimer = Math.max(this.reelInHoldTimer, 0.18);
        }
      }

      if (this.autoCollectingKite) {
        if (this.kitePhysics.mode !== 'flying' || this.lmbDown || this.touchPullHeld) {
          this.autoCollectingKite = false;
        } else if (canCollectKite(this.kitePhysics, this.player)) {
          this.startKiteCollectAnimation();
        } else {
          this.reelInAccum += dt * 13.8;
          this.reelInHoldTimer = Math.max(this.reelInHoldTimer, 0.16);
        }
      }

      if (this.kiteCollectAnim) {
        this.kiteCollectAnim.timer += dt;
        const cp = this.kiteCollectAnim.timer / Math.max(0.01, this.kiteCollectAnim.duration);
        if (!this.kiteCollectAnim.committed) {
          if (cp < 0.52) {
            this.reelInAccum += Math.max(0.8, dt * 36.0);
            this.reelInHoldTimer = Math.max(this.reelInHoldTimer, 0.2);
          } else {
            this.kiteCollectAnim.committed = true;
            this.commitCollectAirborneKite();
          }
        }
        if (cp >= 1.0) {
          this.kiteCollectAnim = null;
          this.syncPlayerBackKiteVisual();
        }
      }

      if (this.groundPickupAnim) {
        const anim = this.groundPickupAnim;
        anim.timer += dt;
        const gp = Math.min(1, anim.timer / Math.max(0.01, anim.duration));
        const smooth = (a: number, b: number, x: number) => {
          const u = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
          return u * u * (3 - 2 * u);
        };
        const appAlpha = smooth(0.0, 0.28, gp);
        this.player.x = anim.startX + (anim.approachX - anim.startX) * appAlpha;
        this.player.z = anim.startZ + (anim.approachZ - anim.startZ) * appAlpha;
        this.player.y = surfaceHeightAt(this.player.x, this.player.z, this.player.y);
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.vz = 0;
        this.player.isGrounded = true;

        let dyaw = anim.targetYaw - anim.startYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        this.player.yaw = anim.startYaw + dyaw * appAlpha;

        const crouchCurve = smooth(0.18, 0.44, gp) * (1 - smooth(0.56, 0.84, gp));
        this.cameraCrouchOffsetY = -0.48 * crouchCurve;
        if (this.cameraMode === 'first_person') {
          const baseRestore = Math.max(-0.22, anim.startPitch);
          this.player.pitch = baseRestore + (-0.58 - baseRestore) * crouchCurve;
        }

        if (!anim.grabbed && gp >= 0.54) {
          anim.grabbed = true;
          if (this.isMultiplayerSession) {
            if (this.collectedCutIdsGuard.has(anim.cutId)) {
              this.groundPickupAnim = null;
              this.cameraCrouchOffsetY = 0;
              this.setKiteHint('Esta pipa já foi recolhida.', 2.0);
              this.pushHudSnapshot(true);
            } else {
              this.collectedCutIdsGuard.add(anim.cutId);
              multiplayerClient.claimVoada(anim.cutId, 'ground', true);
              anim.committed = true;
              this.nearbyCutKiteName = null;
              this.audio.playKiteCollect();
            }
          } else {
            const stillThere = this.botManager
              ?.getCutKiteStates()
              .find((c) => c.cutId === anim.cutId && !c.collected);
            if (!stillThere || this.collectedCutIdsGuard.has(anim.cutId)) {
              this.groundPickupAnim = null;
              this.cameraCrouchOffsetY = 0;
              this.setKiteHint('Esta pipa já foi recolhida.', 2.0);
              this.pushHudSnapshot(true);
            } else {
              const baseRab = KITE_CATALOG[anim.modelId]?.baseRabiolaMeters ?? 0;
              const extraRab = Math.max(0, Math.round(anim.rabiolaMeters - baseRab));
              const addRes = addCapturedKiteToInventory(this.inventoryState, {
                cutId: anim.cutId,
                modelId: anim.modelId,
                name: anim.kiteName,
                extraRabiolaMeters: extraRab,
                customization: anim.customization,
              });
              if (addRes.error) {
                this.groundPickupAnim = null;
                this.cameraCrouchOffsetY = 0;
                this.setKiteHint(addRes.error, 2.4);
                this.pushHudSnapshot(true);
              } else {
                this.collectedCutIdsGuard.add(anim.cutId);
                this.inventoryState = addRes.state;
                this.persistActiveInventory();
                this.botManager?.markCutKiteCollected(anim.cutId);
                anim.committed = true;
                this.nearbyCutKiteName = null;
                this.audio.playKiteCollect();
                this.callbacks.onInventoryChanged?.(cloneInventoryState(this.inventoryState));
              }
            }
          }
        }

        if (gp >= 1.0 && this.groundPickupAnim === anim) {
          if (anim.committed) {
            this.setKiteHint(`Pipa "${anim.kiteName}" xepada e guardada!`, 2.6);
          }
          this.groundPickupAnim = null;
          this.cameraCrouchOffsetY = 0;
          this.pushHudSnapshot(true);
        }
      } else {
        this.cameraCrouchOffsetY = 0;
      }

      const activeBounds = getMapPlayableBounds(this.activeMapId);
      if (this.groundPickupAnim) {
        this.playerCarVisual?.sync(this.playerCarState, false);
        this.updatePlayingCamera(dt, 0, 0);
      } else if (this.isDrivingCar) {
        const seat = getCarSeatSpec(this.activeCarSeatIndex);
        const carThrottle = seat.isDriver ? fwd : 0;
        const prevGear = this.carGearboxState.gear;
        stepPlayerCarPhysics(
          this.playerCarState,
          seat.isDriver
            ? { throttle: fwd, steer: -str, brake: jumpHeld }
            : { throttle: 0, steer: 0, brake: false },
          dt,
          surfaceHeightAt,
          this.worldData.boxColliders,
          this.worldData.cylinderColliders,
          this.carGearboxState,
          activeBounds,
        );
        stepCarGearbox(
          this.carGearboxState,
          this.playerCarState.speed,
          carThrottle,
          dt,
          true,
        );
        if (this.carGearboxState.gear !== prevGear && this.carGearboxState.gear !== 0) {
          this.audio.playCarGearShift(prevGear, this.carGearboxState.gear);
        }
        this.player.x = this.playerCarState.x;
        this.player.y = this.playerCarState.y;
        this.player.z = this.playerCarState.z;
        this.player.yaw = this.playerCarState.yaw;
        this.player.vx = -Math.sin(this.playerCarState.yaw) * this.playerCarState.speed;
        this.player.vz = -Math.cos(this.playerCarState.yaw) * this.playerCarState.speed;
        this.player.vy = 0;
        this.player.isGrounded = true;
        this.player.isSprinting = false;
        this.playerCarVisual?.sync(this.playerCarState, false);
        this.updatePlayingCamera(dt, 0, 0);
      } else if (this.bikeRideState.isRiding && equippedBikeSpec) {
        this.playerCarVisual?.sync(this.playerCarState, false);
        const bikeRes = stepFirstPersonBike(this.bikeRideState, {
          x: this.player.x,
          y: this.player.y,
          z: this.player.z,
          yaw: this.player.yaw,
          dt,
          input: {
            throttle: fwd,
            steerInput: -str,
            sprint,
          },
          spec: equippedBikeSpec,
          surfaceHeightAt,
          boxColliders: this.worldData.boxColliders,
          cylinderColliders: this.worldData.cylinderColliders,
          worldBounds: activeBounds,
        });
        this.player.x = bikeRes.x;
        this.player.y = bikeRes.y;
        this.player.z = bikeRes.z;
        this.player.yaw = bikeRes.yaw;
        this.player.vx = -Math.sin(bikeRes.yaw) * this.bikeRideState.speedMps;
        this.player.vz = -Math.cos(bikeRes.yaw) * this.bikeRideState.speedMps;
        this.player.vy = 0;
        this.player.isGrounded = true;
        this.player.isSprinting = sprint;

        this.updatePlayingCamera(dt, 0, 0);
      } else {
        this.playerCarVisual?.sync(this.playerCarState, false);
        if (this.bikeRideState.isRiding) {
          this.bikeRideState.isRiding = false;
        }
        const moveRefYaw =
          this.cameraMode === 'third_person'
            ? this.thirdPersonOrbitYaw
            : this.cameraMode === 'kite_cam'
              ? this.kitePhysics.mode === 'flying' || this.kitePhysics.mode === 'lost'
                ? this.kiteCamLastViewYaw
                : this.thirdPersonOrbitYaw
              : this.player.yaw;

        const stepRes = stepPlayer(
          this.player,
          {
            forward: fwd,
            strafe: str,
            sprint,
            jumpPressed,
            jumpHeld,
          },
          dt,
          this.worldData.boxColliders,
          this.worldData.cylinderColliders,
          activeBounds,
          moveRefYaw,
        );

        if (this.cameraMode !== 'first_person' && !this.groundPickupAnim) {
          const wishMag = Math.hypot(fwd, str);
          const directionalAction = Boolean(
            this.kiteLaunchAnim ||
              this.bambooSwingTimer > 0 ||
              this.marimbaPhysics.phase === 'charging',
          );
          const twoPi = Math.PI * 2;
          if (wishMag > 0.05) {
            const sinB = Math.sin(moveRefYaw);
            const cosB = Math.cos(moveRefYaw);
            const wishDirX = -sinB * fwd + cosB * str;
            const wishDirZ = -cosB * fwd - sinB * str;
            const targetBodyYaw = Math.atan2(-wishDirX, -wishDirZ);
            let dyaw = targetBodyYaw - this.player.yaw;
            while (dyaw > Math.PI) dyaw -= twoPi;
            while (dyaw < -Math.PI) dyaw += twoPi;
            const turnAlpha = 1 - Math.exp(-12 * dt);
            this.player.yaw =
              (((this.player.yaw + dyaw * turnAlpha) % twoPi) + twoPi) % twoPi;
          } else if (directionalAction) {
            let dyaw = this.thirdPersonOrbitYaw - this.player.yaw;
            while (dyaw > Math.PI) dyaw -= twoPi;
            while (dyaw < -Math.PI) dyaw += twoPi;
            const turnAlpha = 1 - Math.exp(-14 * dt);
            this.player.yaw =
              (((this.player.yaw + dyaw * turnAlpha) % twoPi) + twoPi) % twoPi;
          }
          if (
            this.cameraMode === 'third_person' &&
            (this.bambooSwingTimer > 0 || this.marimbaPhysics.phase === 'charging')
          ) {
            this.player.pitch = this.thirdPersonOrbitPitch;
          }
        }

        if (stepRes.justJumped) this.audio.playJump();
        if (stepRes.justLanded) this.audio.playLand();
        if (stepRes.stepTrigger) {
          this.audio.playFootstep(this.getSurfaceAtPlayer(), this.player.isSprinting);
        }

        // First-person camera with subtle distance-synced walk bob
        const speedMag = Math.hypot(this.player.vx, this.player.vz);
        const bobAmp = this.player.isGrounded ? Math.min(1, speedMag / 5) * 0.042 : 0;
        const bobY = Math.sin(this.player.walkDistance * 3.6) * bobAmp;
        const bobX = Math.cos(this.player.walkDistance * 1.8) * bobAmp * 0.45;

        this.updatePlayingCamera(dt, bobX, bobY);
      }

      // Direct control: LMB/PUXAR pressed = Puxão, released = Desbique; [T] held on recovered line = physical recovery pull
      const recoveryKb = this.settings.keybinds;
      const isRecoveryKeyPull = Boolean(
        this.recoveredVoada &&
          this.kitePhysics.mode === 'flying' &&
          (this.heldKeys.has(recoveryKb.pullLine) || this.touchPullLineHeld),
      );
      let isPulling = this.lmbDown || this.touchPullHeld;
      if (this.kitePhysics.mode !== 'flying') {
        this.touchDesbiqueStage = 'idle';
        this.touchTenteioSide = 0;
      } else {
        if (this.touchDesbiqueStage === 'arm') {
          isPulling = true;
          this.kiteInputAudio.onPressStart(true);
          this.touchDesbiqueStage = 'release';
        } else if (this.touchDesbiqueStage === 'release') {
          isPulling = false;
          this.kiteInputAudio.onPressEnd(true);
          this.touchDesbiqueStage = 'idle';
        }
        if (this.touchTenteioSide !== 0 && !isPulling) {
          applyKiteSideTenteio(this.kitePhysics, this.touchTenteioSide, Math.min(0.65, dt * 11));
        }
      }

      const wasPulling = this.kitePhysics.isPulling;
      const wasSpinning = this.kitePhysics.isSpinning;
      const wasDesbique = this.kitePhysics.desbiqueActive;

      this.reelInHoldTimer = Math.max(0, this.reelInHoldTimer - dt);
      if (this.lineBranchSnagHintCooldown > 0) {
        this.lineBranchSnagHintCooldown = Math.max(0, this.lineBranchSnagHintCooldown - dt);
      }
      const prevLineBranchSnag = Boolean(
        this.physicalLine?.sim.obstacleContact.snagged &&
          (this.physicalLine.sim.obstacleContact.contactKind === 'tree_branch' ||
            this.physicalLine.sim.obstacleContact.contactKind === 'power_wire'),
      );

      const reelStats = getEquippedReelPerformanceStats(this.inventoryState.equippedManivelaId);
      const isManivelaActive = Boolean(
        this.inventoryState.equippedManivelaId &&
          !(this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha),
      );
      const isCarretilhaActive = Boolean(
        !isManivelaActive &&
          this.inventoryState.equippedCarretilhaId &&
          !(this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha),
      );
      const equippedKite = getEquippedKite(this.inventoryState);
      const kiteRes = stepKitePhysics(
        this.kitePhysics,
        this.player,
        {
          isPulling,
          isRecoveryPull: isRecoveryKeyPull,
          isSpinning: this.spinToggled,
          reelInSteps: this.reelInAccum,
          letOutSteps: this.letOutAccum,
          lineObstacleContact: this.physicalLine?.sim.obstacleContact ?? null,
          reelSpeedMultiplier: reelStats.reelSpeedMultiplier,
          pullResponseMultiplier: reelStats.pullResponseMultiplier,
          isManivelaEquipped: isManivelaActive,
          isCarretilhaEquipped: isCarretilhaActive,
          modelId:
            this.recoveredVoada?.modelId ??
            equippedKite?.modelId ??
            'tradicional',
          customization:
            this.recoveredVoada?.customization ??
            equippedKite?.customization ??
            null,
          kiteScale: this.kiteVisualScale,
          playerAeroRealism: true,
          lineCrossed: Boolean(
            this.botManager?.multiCruzo.slots.some((s) => s.active) ||
              this.latestPlayerRabiolaPin,
          ),
          extraHangingWeight: this.kitePhysics.extraHangingWeight ?? 0,
        },
        this.tourTime,
        dt,
        surfaceHeightAt,
      );

      if (kiteRes.enteredEmbolada) {
        this.setKiteHint('Pipa embolou! Solte linha e espere ou puxe suave para desembolar.', 3.2);
      } else if (kiteRes.untangledEmbolada) {
        this.setKiteHint('Pipa desembolou! Voltou a responder firme no vento.', 2.4);
      }
      if (kiteRes.snagWireSnap) {
        this.handleLoseKite('wire');
      } else if (kiteRes.snagReleased) {
        this.setKiteHint('Pipa soltou do obstáculo e voltou a responder no vento!', 2.4);
      }
      if (kiteRes.letOutBlocked) {
        this.setKiteHint('Linha da carretilha acabou! Recolha ou recarregue na Loja.', 1.8);
      }
      if ((isManivelaActive || isCarretilhaActive) && isPulling && this.kitePhysics.reelVelocity > 0.25) {
        this.reelInHoldTimer = Math.max(this.reelInHoldTimer, 0.14);
      }

      this.reelInAccum = 0;
      this.letOutAccum = 0;

      const neededFar = Math.max(
        1250,
        this.activeProfile.renderDistanceM + 650,
        this.kitePhysics.lineLength + 750,
      );
      if (Math.abs(this.camera.far - neededFar) > 25) {
        this.camera.far = neededFar;
        this.camera.updateProjectionMatrix();
        this.syncSkyDomeScale();
      }

      // Kite pull/tenteio audio removed per user request

      if (!this.isDrivingCar) {
        stepCarGearbox(this.carGearboxState, 0, 0, dt, false);
      }
      const nearestCar = this.trafficManager?.getNearestCarTo(this.player.x, this.player.z) ?? null;
      const activeSeatAudio = getCarSeatSpec(this.activeCarSeatIndex);
      const isBrakingNow =
        this.isDrivingCar &&
        activeSeatAudio.isDriver &&
        (jumpHeld || fwd * this.playerCarState.speed < -0.5) &&
        Math.abs(this.playerCarState.speed) > 0.8;
      this.audio.updateCarAudio({
        playerInCar: this.isDrivingCar,
        playerCarSpeedMps: this.isDrivingCar ? this.playerCarState.speed : 0,
        playerCarThrottle: this.isDrivingCar && activeSeatAudio.isDriver ? fwd : 0,
        nearestTrafficDistM: nearestCar ? nearestCar.dist : Infinity,
        nearestTrafficSpeedMps: nearestCar ? nearestCar.speedMps : 0,
        gear: this.carGearboxState.gear,
        rpm: this.carGearboxState.rpm,
        inFirstPerson: this.isDrivingCar && this.cameraMode === 'first_person',
        shiftDipActive: this.carGearboxState.shiftDipTimer > 0,
        isBraking: isBrakingNow,
      });
      this.audio.updateBikeAudio(
        {
          riding: this.bikeRideState.isRiding && Boolean(equippedBikeSpec),
          speedMps: this.bikeRideState.speedMps,
          pedaling: Math.abs(fwd) > 0.05,
        },
        dt,
      );

      // Check real obstacle snagging (power wires, poles, trees, palms, roofs, antennas, eaves, walls)
      if (this.kitePhysics.mode === 'flying') {
        if (this.obstacleIndex) {
          if (
            !this.kitePhysics.obstacleSnagged &&
            !(this.kitePhysics.snagReleaseCooldownSec && this.kitePhysics.snagReleaseCooldownSec > 0)
          ) {
            const rabReady = Boolean(
              this.rabiola && this.rabiola.isInitialized() && this.rabiola.group.visible,
            );
            const activeKiteEntry = equippedKite;
            const playerModelId =
              this.recoveredVoada?.modelId ?? activeKiteEntry?.modelId ?? 'tradicional';
            const rabLenMeters =
              this.recoveredVoada?.rabiolaMeters ??
              (activeKiteEntry ? getEffectiveRabiolaMeters(activeKiteEntry) : 0);
            const snagHit = this.obstacleIndex.detectKiteSnag({
              x: this.kitePhysics.x,
              y: this.kitePhysics.y,
              z: this.kitePhysics.z,
              vx: this.kitePhysics.vx,
              vy: this.kitePhysics.vy,
              vz: this.kitePhysics.vz,
              yaw: this.kitePhysics.yaw,
              pitch: this.kitePhysics.pitch,
              roll: this.kitePhysics.roll,
              kiteScale: this.kiteVisualScale,
              modelId: playerModelId,
              rabiolaPositions: rabReady ? this.rabiola!.getSpinePositions() : null,
              rabiolaNodeCount: rabReady ? this.rabiola!.getSpineCount() : 0,
              rabiolaMeters: rabLenMeters,
              groundHeightFn: surfaceHeightAt,
              ignoreRabiolaTreeSnag: true,
            });
            if (snagHit) {
              applyObstacleSnagToFlyingKite(this.kitePhysics, snagHit, surfaceHeightAt);
              const snagMsg =
                snagHit.snagKind === 'power_wire'
                  ? `Pipa presa em ${snagHit.partLabel}! Dê toques rápidos para tentar soltar (segurar puxão forte arrebenta a linha!).`
                  : `Pipa presa em ${snagHit.partLabel}! Manobre ou solte linha para tentar desprender.`;
              this.setKiteHint(snagMsg, 3.4);
            }
          }
        } else {
          const kSpeed = Math.hypot(
            this.kitePhysics.vx,
            this.kitePhysics.vy,
            this.kitePhysics.vz,
          );
          if (
            (kSpeed > 4.5 || this.kitePhysics.isPulling) &&
            checkKitePowerWireContact(
              this.kitePhysics.x,
              this.kitePhysics.y,
              this.kitePhysics.z,
              this.powerWireSpans,
              0.5,
            )
          ) {
            this.handleLoseKite('wire');
          }
        }
      }

      const prevZoom = this.cameraZoom.currentZoom;
      stepCameraZoom(
        this.cameraZoom,
        {
          zoomInHeld: this.heldKeys.has(this.settings.keybinds.zoomIn) || this.touchZoomInHeld,
          zoomOutHeld: this.heldKeys.has(this.settings.keybinds.zoomOut) || this.touchZoomOutHeld,
        },
        Math.min(rawDt, 0.35) * this.settings.zoomSensitivity,
      );
      setSharedTailCameraZoom(this.cameraZoom.currentZoom);

      const playerModelForBotCombat: KiteModelId =
        this.recoveredVoada?.modelId ?? equippedKite?.modelId ?? 'tradicional';
      const playerScaleForBotCombat = this.kiteVisualScale;
      const playerVisualsSyncedForFlight = this.kitePhysics.mode === 'flying';
      if (playerVisualsSyncedForFlight) {
        this.syncKiteVisuals(dt, false);
      }

      const npcExtraSubsteps = 0;

      if (this.isMultiplayerSession && this.remotePlayerManager) {
        this.remotePlayerManager.update(dt, this.tourTime, this.localMultiplayerId);
        this.mpAparoCooldown = Math.max(0, this.mpAparoCooldown - dt);
        this.mpCruzoSoundTimer = Math.max(0, this.mpCruzoSoundTimer - dt);

        const activeMpCruzo = this.remotePlayerManager.getCruzoForLocalPlayer(
          this.localMultiplayerId,
        );
        if (activeMpCruzo) {
          this.mpLastCruzoTargetName =
            activeMpCruzo.playerAId === this.localMultiplayerId
              ? activeMpCruzo.playerBName
              : activeMpCruzo.playerAName;
          this.mpLastCruzoPct = activeMpCruzo.progressPct;
          if (this.mpCruzoSoundTimer <= 0) {
            this.mpCruzoSoundTimer = 0.35;
          }
        } else {
          this.mpLastCruzoTargetName = null;
          this.mpLastCruzoPct = 0;
        }

        if (
          this.kitePhysics.mode === 'flying' &&
          this.physicalLine &&
          this.mpAparoCooldown <= 0
        ) {
          const linePts = this.sampleLocalLinePoints(11).map((pt) => ({
            x: pt[0],
            y: pt[1],
            z: pt[2],
          }));
          const aparoHit = this.remotePlayerManager.findAparoInterceptByPlayerLine(
            linePts,
            this.localMultiplayerId,
          );
          if (aparoHit && !this.collectedCutIdsGuard.has(aparoHit.cutId)) {
            this.mpAparoCooldown = 1.0;
            this.collectedCutIdsGuard.add(aparoHit.cutId);
            multiplayerClient.claimVoada(aparoHit.cutId, 'aparo', true);
          }
        }

        this.nearbyCutKiteName =
          this.remotePlayerManager.findNearestCollectibleCutKite(this.player)?.kiteName ?? null;
        this.nearbyGrabbableLineKiteName = null;

        this.mpSendAccumulator += dt;
        if (this.mpSendAccumulator >= 0.05) {
          this.mpSendAccumulator = 0;
          this.emitLocalMultiplayerState();
        }
      } else if (this.botManager) {
        const playerLineId = this.getActiveOuterLineSpec().lineId;
        const heldUntiedSegment =
          this.recoveredVoada && !this.recoveredVoada.isTiedToCarretilha
            ? this.recoveredVoada.capturedSegment
            : null;
        const botRes = this.botManager.update(
          this.tourTime,
          dt,
          this.kitePhysics,
          this.physicalLine,
          playerLineId,
          true,
          this.worldData.boxColliders,
          this.worldData.cylinderColliders,
          this.player,
          this.reelInHoldTimer > 0,
          this.colliderQuery,
          this.rabiola,
          npcExtraSubsteps > 0,
          {
            farDistM: this.activeProfile.botLodFarDistM,
            farStride: this.activeProfile.botVisualStrideFar,
          },
          playerModelForBotCombat,
          playerScaleForBotCombat,
          this.hunterManager?.getExternalFlyingBots(),
          (paramU) =>
            resolveChainSegmentAtAirborneParam(
              this.carretilhaLineChain,
              this.kitePhysics.lineLength,
              paramU,
              heldUntiedSegment,
            ),
        );
        this.processBotManagerStepResult(botRes);

        if (npcExtraSubsteps === 0) {
          this.nearbyCutKiteName =
            this.botManager.findNearestCollectibleCutKite(this.player)?.kiteName ?? null;
          this.nearbyGrabbableLineKiteName = this.recoveredVoada
            ? null
            : (this.botManager.findNearestGrabbableTrailingLine(this.player)?.cutState.kiteName ??
              null);
        }
      }

      if (!this.isMultiplayerSession) {
        this.hunterManager?.update(
          this.botManager?.getCutKiteStates() ?? [],
          dt,
          {
          elapsedTime: this.tourTime,
          boxColliders: this.worldData.boxColliders,
          cylinderColliders: this.worldData.cylinderColliders,
          colliderQuery: this.colliderQuery,
          cameraPos: this.camera.position,
          obstacleIndex: this.obstacleIndex,
          onCutKiteCollected: (cutId) => {
            this.botManager?.markCutKiteCollected(cutId);
          },
        },
      );
      if (this.collectorManager) {
        this.marimbaCharObstaclesScratch.length = 0;
        this.botManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
        this.hunterManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
        this.collectorManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
        const collectorHooks = this.collectorManager.update({
          dt,
          elapsedTime: this.tourTime,
          playerX: this.player.x,
          playerZ: this.player.z,
          playerCar: { x: this.playerCarState.x, z: this.playerCarState.z },
          surfaceHeightAt,
          boxColliders: this.worldData.boxColliders,
          cylinderColliders: this.worldData.cylinderColliders,
          trees: this.worldData.trees,
          cutKites: this.botManager?.getMarimbaCutKiteCandidates() ?? [],
          otherCharacters: this.marimbaCharObstaclesScratch,
          obstacleIndex: this.obstacleIndex,
          onCutKiteCollected: (cutId) => {
            this.botManager?.markCutKiteCollected(cutId);
          },
        });
        this.botManager?.setExtraMarimbaHookStates(collectorHooks);
        }
      }

      for (let sub = 0; sub < npcExtraSubsteps; sub++) {
        this.tourTime += dt;
        const isLastSub = sub === npcExtraSubsteps - 1;
        if (this.botManager) {
          const playerLineId = this.getActiveOuterLineSpec().lineId;
          const subRes = this.botManager.update(
            this.tourTime,
            dt,
            this.kitePhysics,
            this.physicalLine,
            playerLineId,
            true,
            this.worldData.boxColliders,
            this.worldData.cylinderColliders,
            this.player,
            this.reelInHoldTimer > 0,
            this.colliderQuery,
            this.rabiola,
            !isLastSub,
            {
              farDistM: this.activeProfile.botLodFarDistM,
              farStride: this.activeProfile.botVisualStrideFar,
            },
            playerModelForBotCombat,
            playerScaleForBotCombat,
            this.hunterManager?.getExternalFlyingBots(),
          );
          this.processBotManagerStepResult(subRes);
          if (isLastSub) {
            this.nearbyCutKiteName =
              this.botManager.findNearestCollectibleCutKite(this.player)?.kiteName ?? null;
            this.nearbyGrabbableLineKiteName = this.recoveredVoada
              ? null
              : (this.botManager.findNearestGrabbableTrailingLine(this.player)?.cutState.kiteName ??
                null);
          }
        }
        this.hunterManager?.update(
          this.botManager?.getCutKiteStates() ?? [],
          dt,
          {
            elapsedTime: this.tourTime,
            boxColliders: this.worldData.boxColliders,
            cylinderColliders: this.worldData.cylinderColliders,
            colliderQuery: this.colliderQuery,
            obstacleIndex: this.obstacleIndex,
            onCutKiteCollected: (cutId) => {
              this.botManager?.markCutKiteCollected(cutId);
            },
          },
        );
        if (this.collectorManager) {
          this.marimbaCharObstaclesScratch.length = 0;
          this.botManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
          this.hunterManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
          this.collectorManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
          const collectorHooks = this.collectorManager.update({
            dt,
            elapsedTime: this.tourTime,
            playerX: this.player.x,
            playerZ: this.player.z,
            playerCar: { x: this.playerCarState.x, z: this.playerCarState.z },
            surfaceHeightAt,
            boxColliders: this.worldData.boxColliders,
            cylinderColliders: this.worldData.cylinderColliders,
            trees: this.worldData.trees,
            cutKites: this.botManager?.getMarimbaCutKiteCandidates() ?? [],
            otherCharacters: this.marimbaCharObstaclesScratch,
            obstacleIndex: this.obstacleIndex,
            onCutKiteCollected: (cutId) => {
              this.botManager?.markCutKiteCollected(cutId);
            },
          });
          this.botManager?.setExtraMarimbaHookStates(collectorHooks);
        }
      }

      const activeBamboo =
        !this.isDrivingCar &&
        !this.bikeRideState.isRiding &&
        this.kitePhysics.mode !== 'flying' &&
        !this.kiteLaunchAnim &&
        !this.kiteCollectAnim &&
        !this.groundPickupAnim
          ? getEquippedBambooSpec(this.inventoryState)
          : null;

      if (activeBamboo) {
        const pokeTriggered = this.bambooPokeQueued;
        this.bambooPokeQueued = false;
        const bOut = stepBambooRigPhysics(this.bambooRigPhysics, {
          spec: activeBamboo,
          playerX: this.player.x,
          playerY: this.player.y,
          playerZ: this.player.z,
          playerYaw: this.player.yaw,
          playerPitch: this.player.pitch,
          eyeHeight: PLAYER_EYE_HEIGHT,
          walkDistance: this.player.walkDistance,
          playerHorizSpeed: Math.hypot(this.player.vx, this.player.vz),
          isGrounded: this.player.isGrounded,
          pokeTriggered,
          trees: this.worldData.trees,
          boxColliders: this.worldData.boxColliders,
          cylinderColliders: this.worldData.cylinderColliders,
          groundHeightFn: surfaceHeightAt,
          dt,
        });

        if (bOut.justHitWood) {
          this.audio.playBambooWoodHit();
        } else if (bOut.justEnteredFoliage) {
          this.audio.playBambooRustle();
        }

        this.bambooBlockedKind =
          bOut.collision.collided && bOut.collision.blockedFraction < 0.96
            ? bOut.collision.collidedKind
            : null;
        this.bambooInFoliage = bOut.collision.inFoliage;

        const cutInter = this.botManager
          ? this.botManager.stepPlayerBambooInteraction(
              activeBamboo,
              bOut.baseWorld,
              bOut.tipWorld,
              this.bambooRigPhysics.tipVelocity,
              this.bambooRigPhysics.tipSpeed,
              pokeTriggered,
              dt,
              this.tourTime,
            )
          : null;

        if (cutInter?.freedKite) {
          this.audio.playKiteLaunch();
          this.bambooTouchingKiteName = null;
          this.bambooUntanglePct = 0;
          this.bambooLineTautInBranches = cutInter.lineStillCaughtInBranches;
          this.forestKiteHintText = cutInter.lineStillCaughtInBranches
            ? `Você soltou ${cutInter.freedKite.kiteName} dos galhos! A linha ainda ficou presa — cutuque a linha ou puxe [T] após cair.`
            : `Você soltou ${cutInter.freedKite.kiteName}! Ela está caindo no chão — pegue [E] ou puxe a linha [T].`;
          this.setKiteHint(this.forestKiteHintText, 3.6);
        } else if (cutInter?.freedLineFromBranch) {
          this.audio.playKiteLaunch();
          this.bambooTouchingKiteName = null;
          this.bambooUntanglePct = 0;
          this.bambooLineTautInBranches = false;
          this.forestKiteHintText = 'Você soltou a linha dos galhos! A pipa está caindo no chão.';
          this.setKiteHint(this.forestKiteHintText, 3.0);
        } else if (cutInter?.touching && cutInter.targetKite) {
          this.bambooTouchingKiteName = cutInter.targetKite.kiteName;
          this.bambooUntanglePct = cutInter.untangleProgressPct;
          this.bambooLineTautInBranches = cutInter.lineStillCaughtInBranches;
          this.forestKiteHintText =
            cutInter.touchTarget === 'line'
              ? `Encostou na linha de ${cutInter.targetKite.kiteName} (${cutInter.untangleProgressPct}%) — mova o bambu ou aperte [F]!`
              : `Desenroscando ${cutInter.targetKite.kiteName} (${cutInter.untangleProgressPct}%) — mova a vara ou clique [F]!`;
        } else {
          this.bambooTouchingKiteName = null;
          this.bambooUntanglePct = 0;
          this.bambooLineTautInBranches = false;
          if (pokeTriggered) {
            if (cutInter && cutInter.tooHighNeededMeters !== null) {
              this.forestKiteHintText = `Galho muito alto (${cutInter.tooHighNeededMeters.toFixed(1)}m)! Use um Bambu maior (até 12m).`;
              this.setKiteHint(this.forestKiteHintText, 3.2);
            } else if (this.bambooBlockedKind === 'tree_wood') {
              this.forestKiteHintText = 'Vara esbarrou no tronco/galho sólido — contorne a árvore!';
              this.setKiteHint(this.forestKiteHintText, 2.4);
            } else if (this.forestKiteManager && this.forestKiteManager.kites.length > 0) {
              const cosP = Math.cos(this.player.pitch);
              const dirX = -Math.sin(this.player.yaw) * cosP;
              const dirY = Math.sin(this.player.pitch);
              const dirZ = -Math.cos(this.player.yaw) * cosP;
              const reachUsed = Math.min(activeBamboo.reachMeters, activeBamboo.lengthMeters * bOut.collision.blockedFraction + 0.35);
              const pokeRes = attemptBambooFreeKite(
                this.forestKiteManager.kites,
                bOut.baseWorld.x,
                bOut.baseWorld.y,
                bOut.baseWorld.z,
                dirX,
                dirY,
                dirZ,
                reachUsed,
              );
              if (pokeRes.hit && pokeRes.freedKite) {
                this.audio.playKiteLaunch();
                this.forestKiteHintText = `Você derrubou ${pokeRes.freedKite.name}! Pegue no chão [E] ou puxe a linha [T].`;
                this.setKiteHint(this.forestKiteHintText, 3.4);
              } else if (pokeRes.tooHighNeededMeters !== null) {
                this.forestKiteHintText = `Galho muito alto (${pokeRes.tooHighNeededMeters.toFixed(1)}m)! Use um Bambu maior (até 12m).`;
                this.setKiteHint(this.forestKiteHintText, 3.2);
              } else {
                this.setKiteHint(`Cutucou com ${activeBamboo.shortLabel} — aproxime a ponteira da pipa nos galhos.`, 1.8);
              }
            } else {
              this.setKiteHint(`Cutucou com ${activeBamboo.shortLabel} — aproxime a ponteira da pipa nos galhos.`, 1.8);
            }
          }
        }
      } else {
        this.bambooPokeQueued = false;
        this.bambooTouchingKiteName = null;
        this.bambooUntanglePct = 0;
        this.bambooLineTautInBranches = false;
        this.bambooBlockedKind = null;
        this.bambooInFoliage = false;
      }

      const activeMarimba =
        !this.isDrivingCar &&
        !this.bikeRideState.isRiding &&
        this.kitePhysics.mode !== 'flying' &&
        !this.kiteLaunchAnim &&
        !this.kiteCollectAnim &&
        !this.groundPickupAnim
          ? getEquippedMarimba(this.inventoryState)
          : null;

      const mSpec = activeMarimba ? getMarimbaSpecById(activeMarimba.specId) : null;
      if (activeMarimba && mSpec) {
        const { handOrigin, aimDir } = this.getPlayerMarimbaOriginAndAim();
        const isChargeHeld =
          this.marimbaHeldFromKey ||
          this.marimbaHeldFromMouse ||
          this.marimbaHeldFromTouch;
        const isReelHeld =
          isChargeHeld &&
          (this.marimbaPhysics.phase === 'flying' ||
            this.marimbaPhysics.phase === 'snagged_target' ||
            this.marimbaPhysics.phase === 'reeling');
        const pulseTrig = this.marimbaReelPulseQueued;
        this.marimbaReelPulseQueued = false;

        this.marimbaCharObstaclesScratch.length = 0;
        this.botManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);
        this.hunterManager?.getCharacterObstacles(this.marimbaCharObstaclesScratch);

        const mRes = stepMarimbaPhysics(this.marimbaPhysics, {
          spec: mSpec,
          handOrigin,
          aimDir,
          isChargingHeld: isChargeHeld && this.marimbaPhysics.phase === 'charging',
          isReelingHeld: isReelHeld,
          reelPulseTriggered: pulseTrig,
          trees: this.worldData.trees,
          boxColliders: this.worldData.boxColliders,
          cylinderColliders: this.worldData.cylinderColliders,
          characters: this.marimbaCharObstaclesScratch,
          cutKites: this.botManager?.getMarimbaCutKiteCandidates(),
          forestKites: this.forestKiteManager?.kites,
          obstacleIndex: this.obstacleIndex,
          groundHeightFn: surfaceHeightAt,
          dt,
        });

        this.botManager?.setMarimbaHookState(
          this.marimbaPhysics.phase === 'snagged_target' &&
            this.marimbaPhysics.hookedCutId &&
            this.marimbaPhysics.hookedSegmentKind &&
            this.marimbaPhysics.hookedParamU !== null
            ? {
                cutId: this.marimbaPhysics.hookedCutId,
                segmentKind: this.marimbaPhysics.hookedSegmentKind,
                paramU: this.marimbaPhysics.hookedParamU,
                point: this.marimbaPhysics.tipPos,
                activePull:
                  isReelHeld ||
                  pulseTrig ||
                  this.marimbaPhysics.deployedLengthMeters >= mSpec.maxRangeMeters * 0.94,
              }
            : null,
        );

        if (mRes.justHitObstacle) {
          if (mRes.hitKind === 'tree_wood' || mRes.hitKind === 'structure') {
            this.audio.playBambooWoodHit();
          } else {
            this.audio.playBambooRustle();
          }
        }
        if (mRes.justHookedKiteName) {
          this.audio.playKiteLaunch();
          this.setKiteHint(
            mRes.statusMessage ??
              `Laçou ${mRes.justHookedKiteName} com a Marimba! Segure para recolher.`,
            3.0,
          );
        } else if (mRes.freedSnaggedCutKite || mRes.freedSnaggedForestKite) {
          this.audio.playKiteLaunch();
          const freedName =
            mRes.freedSnaggedCutKite?.kiteName ??
            mRes.freedSnaggedForestKite?.name ??
            'a pipa';
          this.setKiteHint(
            `Desenroscou ${freedName} dos galhos com a Marimba! Recolha trazendo até você.`,
            3.2,
          );
        } else if (mRes.slippedOff && mRes.statusMessage) {
          this.setKiteHint(mRes.statusMessage, 2.4);
        } else if (mRes.statusMessage && this.marimbaPhysics.phase === 'snagged_target') {
          this.bambooUntanglePct = mRes.untangleProgressPct;
        }

        if (mRes.arrivedCutKite) {
          this.handleMarimbaArrivedCutKite(mRes.arrivedCutKite);
        } else if (mRes.arrivedForestKite) {
          this.handleMarimbaArrivedForestKite(mRes.arrivedForestKite);
        }
      } else {
        this.marimbaHeldFromKey = false;
        this.marimbaHeldFromMouse = false;
        this.marimbaHeldFromTouch = false;
        this.marimbaReelPulseQueued = false;
        this.botManager?.setMarimbaHookState(null);
        if (this.marimbaPhysics.phase !== 'idle') {
          resetMarimbaPhysicsState(this.marimbaPhysics);
        }
      }

      if (!playerVisualsSyncedForFlight || this.kitePhysics.mode !== 'flying') {
        this.syncKiteVisuals(playerVisualsSyncedForFlight ? 0 : dt, false);
      }

      const curLineObstacle = this.physicalLine?.sim.obstacleContact;
      if (
        this.kitePhysics.mode === 'flying' &&
        !prevLineBranchSnag &&
        curLineObstacle?.snagged &&
        this.lineBranchSnagHintCooldown <= 0
      ) {
        if (curLineObstacle.contactKind === 'tree_branch') {
          this.lineBranchSnagHintCooldown = 5.5;
          this.setKiteHint('Linha encostou nos galhos! Suba a pipa ou dê linha para soltar.', 2.6);
        } else if (curLineObstacle.contactKind === 'power_wire') {
          this.lineBranchSnagHintCooldown = 5.5;
          this.setKiteHint('Linha encostou no fio do poste! Mude de posição ou dê linha para soltar.', 2.6);
        } else if (curLineObstacle.contactKind === 'cane_stalk') {
          this.lineBranchSnagHintCooldown = 5.5;
          this.setKiteHint('Linha roçando no canavial! Suba a pipa para livrar da cana.', 2.4);
        }
      }

      this.audio.updateReelAudio(
        this.kitePhysics.mode === 'flying' ? this.kitePhysics.reelVelocity : 0,
        Boolean(this.physicalLine?.sim.isRetracting),
        dt,
      );

      const audioSources = this._kiteAudioSourcesScratch;
      audioSources.length = 0;
      const camPos = this.camera.position;
      // Right vector of camera in XZ plane from camera matrixWorld
      const camM = this.camera.matrixWorld.elements;
      const camRightX = camM[0];
      const camRightZ = camM[2];
      const activeModelId =
        this.recoveredVoada?.modelId ?? getEquippedKite(this.inventoryState)?.modelId ?? null;
      const isPlayerKiteFlying = this.kitePhysics.mode === 'flying' && Boolean(activeModelId);
      const kiteAudioAction = this.kiteInputAudio.step(
        dt,
        isPlayerKiteFlying,
        isPulling,
        this.settings.pullMode,
      );
      if (isPlayerKiteFlying && activeModelId) {
        const dx = this.kitePhysics.x - camPos.x;
        const dy = this.kitePhysics.y - camPos.y;
        const dz = this.kitePhysics.z - camPos.z;
        const distM = Math.hypot(dx, dy, dz);
        const horiz = Math.max(0.5, Math.hypot(dx, dz));
        const pan = Math.max(-0.85, Math.min(0.85, (dx * camRightX + dz * camRightZ) / horiz));
        audioSources.push({
          id: 'player_kite',
          modelId: activeModelId,
          distanceM: distM,
          pan,
          speedMps: Math.hypot(this.kitePhysics.vx, this.kitePhysics.vy, this.kitePhysics.vz),
          windSpeedMps: Math.hypot(this.kitePhysics.windX, this.kitePhysics.windY, this.kitePhysics.windZ),
          tension: this.kitePhysics.tension,
          isPulling: this.kitePhysics.isPulling,
          action: kiteAudioAction.puxaoActive ? 'puxao' : 'none',
          triggerDesbique: kiteAudioAction.triggerDesbique,
          tenteioImpulse: this.kitePhysics.desbiquePulse,
          angularSpeedRad: Math.abs(this.kitePhysics.bicoAngVel),
          isPlayer: true,
        });
      }
      if (this.botManager) {
        this.botManager.collectAudioSources(
          camPos.x,
          camPos.y,
          camPos.z,
          camRightX,
          camRightZ,
          audioSources,
        );
      }
      this.audio.updateSpatialKitesAudio(audioSources);

      setSharedTailCameraZoom(this.cameraZoom.currentZoom);

      // Smooth Zoom camera FOV transition (1x = 72° up to 20x = ~4.16°)
      const targetFov = zoomMultiplierToFovDeg(
        this.cameraZoom.currentZoom,
        BASE_CAMERA_FOV_DEG,
      );
      if (Math.abs(targetFov - this.camera.fov) > 0.02) {
        this.camera.fov = targetFov;
        this.camera.updateProjectionMatrix();
      }
      if (Math.abs(this.cameraZoom.currentZoom - prevZoom) > 0.01) {
        this.pushHudSnapshot();
      }

      if (
        kiteRes.enteredDesbique ||
        kiteRes.enteredPuxao ||
        wasPulling !== this.kitePhysics.isPulling ||
        wasSpinning !== this.kitePhysics.isSpinning ||
        wasDesbique !== this.kitePhysics.desbiqueActive
      ) {
        this.pushHudSnapshot(true);
      }

      if (this.kiteHintTimer > 0) {
        this.kiteHintTimer -= dt;
        if (this.kiteHintTimer <= 0) {
          this.kiteHintText = null;
          this.kiteHintTimer = 0;
        }
      }

      if (this.cutRewardBannerTimer > 0) {
        this.cutRewardBannerTimer = Math.max(0, this.cutRewardBannerTimer - dt);
        if (this.cutRewardBannerTimer <= 0) {
          this.cutRewardBannerText = null;
          this.cutRewardBannerCoins = null;
          this.pushHudSnapshot(true);
        }
      }

      // Throttle HUD updates to <= 8Hz and only on value changes
      this.hudTimer += dt * (1 + npcExtraSubsteps);
      if (this.hudTimer >= 0.12) {
        this.hudTimer = 0;
        this.pushHudSnapshot();
      }
    } else if (this.phase === 'editor') {
      // Free-fly camera movement for F10 Map Editor
      const kFwd =
        (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0) -
        (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0);
      const kStr =
        (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') ? 1 : 0) -
        (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') ? 1 : 0);
      const kVert =
        (this.heldKeys.has('Space') || this.heldKeys.has('KeyE') ? 1 : 0) -
        (this.heldKeys.has('KeyC') || this.heldKeys.has('KeyQ') ? 1 : 0);
      const sprint =
        this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
      const speed = sprint ? 52 : 20;

      if (kFwd !== 0 || kStr !== 0 || kVert !== 0) {
        const sinY = Math.sin(this.editorCam.yaw);
        const cosY = Math.cos(this.editorCam.yaw);
        const cosP = Math.cos(this.editorCam.pitch);
        const sinP = Math.sin(this.editorCam.pitch);
        // Include pitch in forward flight so looking down/up flies smoothly toward target
        const fx = -sinY * cosP;
        const fy = sinP;
        const fz = -cosY * cosP;
        const rx = cosY;
        const rz = -sinY;

        const edBounds = getMapEditorCameraBounds(this.activeMapId);
        this.editorCam.x = Math.max(
          edBounds.minX,
          Math.min(edBounds.maxX, this.editorCam.x + (fx * kFwd + rx * kStr) * speed * dt),
        );
        this.editorCam.z = Math.max(
          edBounds.minZ,
          Math.min(edBounds.maxZ, this.editorCam.z + (fz * kFwd + rz * kStr) * speed * dt),
        );
        const minY = terrainHeightAt(this.editorCam.x, this.editorCam.z) + 1.4;
        this.editorCam.y = Math.max(
          minY,
          Math.min(260, this.editorCam.y + (fy * kFwd + kVert) * speed * dt),
        );
      }

      if (this.firstPersonRig) {
        this.firstPersonRig.rootGroup.visible = false;
      }
      if (this.playerCharacterRig) {
        this.playerCharacterRig.group.visible = false;
      }
      if (this.playerBikeVisual) {
        this.playerBikeVisual.group.visible = false;
      }
      this.syncCameraForPhase();
    }

    if (!this.isLobbyShowcasePhase(this.phase)) {
      const usingKiteCamFocus =
        this.phase === 'playing' &&
        this.cameraMode === 'kite_cam' &&
        (this.kitePhysics.mode === 'flying' || this.kitePhysics.mode === 'lost');
      const cullFocusX =
        this.phase === 'editor'
          ? this.editorCam.x
          : this.phase === 'map_loading' && this.activeMapId === 'pipao_rabioludo'
            ? ARENA_PIPAO_BOUNDS.centerX
            : this.phase === 'map_loading' && this.activeMapId === 'festival'
              ? 0
              : usingKiteCamFocus
                ? this.kitePhysics.x * 0.6 + this.player.x * 0.4
                : this.player.x;
      const cullFocusZ =
        this.phase === 'editor'
          ? this.editorCam.z
          : this.phase === 'map_loading' && this.activeMapId === 'pipao_rabioludo'
            ? ARENA_PIPAO_BOUNDS.centerZ
            : this.phase === 'map_loading' && this.activeMapId === 'festival'
              ? 2860
              : usingKiteCamFocus
                ? this.kitePhysics.z * 0.6 + this.player.z * 0.4
                : this.player.z;
      this.updateWorldCullingForCurrentCamera(cullFocusX, cullFocusZ);
    }

    if (this.phase === 'playing') {
      if (
        this.cameraMode === 'kite_cam' &&
        (this.kitePhysics.mode === 'flying' || this.kitePhysics.mode === 'lost')
      ) {
        this.syncShadowFocus(
          this.kitePhysics.x * 0.5 + this.player.x * 0.5,
          Math.max(4, this.kitePhysics.y * 0.25),
          this.kitePhysics.z * 0.5 + this.player.z * 0.5,
        );
      } else {
        this.syncShadowFocus(this.player.x, this.player.y + 4, this.player.z - 8);
      }
    } else if (this.phase === 'editor') {
      this.syncShadowFocus(this.editorCam.x, Math.max(0, this.editorCam.y - 18), this.editorCam.z - 16);
    } else if (this.isLobbyShowcasePhase(this.phase)) {
      this.syncShadowFocus(LOBBY_SHOWCASE_ORIGIN.x, 3, LOBBY_SHOWCASE_ORIGIN.z - 8);
    } else if (this.phase === 'map_loading' && this.activeMapId === 'pipao_rabioludo') {
      this.syncShadowFocus(ARENA_PIPAO_BOUNDS.centerX, 18, ARENA_PIPAO_BOUNDS.centerZ);
    } else if (this.phase === 'map_loading' && this.activeMapId === 'festival') {
      this.syncShadowFocus(0, 12, 2860);
    } else {
      this.syncShadowFocus(0, 18, -32);
    }

    this.renderFrame(!this.isLobbyShowcasePhase(this.phase));
    this.scheduleNextTick();
  }

  private sampleLocalLinePoints(targetSamples = 11): Array<[number, number, number]> {
    if (!this.physicalLine || this.kitePhysics.mode !== 'flying') return [];
    const sim = this.physicalLine.sim;
    const startIdx = Math.max(0, sim.lastHandNode);
    const endIdx = Math.max(startIdx, sim.nodeCount - 1);
    const span = endIdx - startIdx;
    if (span <= 0) return [];
    const pts: Array<[number, number, number]> = [];
    const count = Math.max(2, targetSamples);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const nodeIdx = Math.min(endIdx, Math.round(startIdx + span * t));
      const base = nodeIdx * 3;
      pts.push([
        sim.positions[base] ?? this.player.x,
        sim.positions[base + 1] ?? this.player.y + 1,
        sim.positions[base + 2] ?? this.player.z,
      ]);
    }
    return pts;
  }

  private emitLocalMultiplayerState(): void {
    if (!this.isMultiplayerSession) return;
    const kp = this.kitePhysics;
    const eq = getEquippedKite(this.inventoryState);
    const equippedBike = this.bikeRideState.isRiding
      ? getEquippedBikeSpec(this.inventoryState)
      : null;
    const equippedBamboo =
      !this.isDrivingCar && !equippedBike && kp.mode !== 'flying'
        ? getEquippedBambooSpec(this.inventoryState)
        : null;
    const equippedMarimba =
      !this.isDrivingCar && !equippedBike && kp.mode !== 'flying'
        ? getEquippedMarimba(this.inventoryState)
        : null;
    const speedMag = Math.hypot(this.player.vx, this.player.vz);
    const launchProg = this.kiteLaunchAnim
      ? Math.max(0.001, Math.min(1, this.kiteLaunchAnim.timer / Math.max(0.01, this.kiteLaunchAnim.duration)))
      : 0;
    const collectProg = this.kiteCollectAnim
      ? Math.max(0.001, Math.min(1, this.kiteCollectAnim.timer / Math.max(0.01, this.kiteCollectAnim.duration)))
      : 0;
    const pickupProg = this.groundPickupAnim
      ? Math.max(0.001, Math.min(1, this.groundPickupAnim.timer / Math.max(0.01, this.groundPickupAnim.duration)))
      : 0;
    const animMode: RemoteHumanAnimMode = this.isDrivingCar
      ? 'car'
      : equippedBike
        ? 'bike'
        : pickupProg > 0
          ? 'kite_pickup_ground'
          : launchProg > 0
            ? 'kite_launching'
            : collectProg > 0
              ? 'kite_collecting'
              : !this.player.isGrounded
                ? 'airborne'
                : equippedMarimba && this.preferredFootTool === 'marimba'
                  ? 'marimba'
                  : equippedBamboo
                    ? 'bamboo'
                    : kp.mode === 'lost'
                      ? 'kite_reeling_broken'
                      : kp.mode === 'flying'
                        ? 'kite_flying'
                        : speedMag > 0.25
                          ? this.player.isSprinting
                            ? 'run'
                            : 'walk'
                          : 'idle';

    const outerLine = this.getActiveOuterLineSpec();
    const activeRabMeters = this.recoveredVoada
      ? this.recoveredVoada.rabiolaMeters
      : eq && kiteHasRabiola(eq.modelId)
        ? getClampedRabiolaMetersForStock(this.inventoryState, eq)
        : 0;

    const marimbaTip: [number, number, number] | null =
      equippedMarimba && this.marimbaPhysics.phase !== 'idle'
        ? [this.marimbaPhysics.tipPos.x, this.marimbaPhysics.tipPos.y, this.marimbaPhysics.tipPos.z]
        : null;

    multiplayerClient.sendGameplayState({
      pose: {
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        vx: this.player.vx,
        vy: this.player.vy,
        vz: this.player.vz,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        grounded: this.player.isGrounded,
        sprinting: this.player.isSprinting,
        animMode,
        walkDistance: this.player.walkDistance,
        speedMps: this.isDrivingCar
          ? Math.abs(this.playerCarState.speed)
          : equippedBike
            ? Math.abs(this.bikeRideState.speedMps)
            : speedMag,
        isPulling: kp.isPulling,
        isReelingIn: this.reelInHoldTimer > 0 || kp.reelVelocity > 0.12 || this.autoCollectingKite,
        isLettingOut: kp.reelVelocity < -0.12,
        windingPhase: this.firstPersonRig?.getSnapshot().spoolAngle ?? this.tourTime * 6,
        launchProgress: launchProg,
        collectProgress: collectProg,
        pickupProgress: pickupProg,
        bambooSwingAlpha: this.bambooSwingTimer > 0 ? 1 - this.bambooSwingTimer / 0.38 : 0,
        marimbaPhase: this.marimbaPhysics.phase,
        marimbaChargeAlpha: this.marimbaPhysics.chargeAlpha,
        marimbaThrowAlpha:
          this.marimbaPhysics.throwAnimTimer > 0
            ? 1 - this.marimbaPhysics.throwAnimTimer / 0.34
            : 0,
        marimbaReelPhase: this.marimbaPhysics.reelPhase,
        marimbaTipPos: marimbaTip,
        isRidingBike: Boolean(equippedBike),
        bikeSteerAngle: this.bikeRideState.steerAngle,
        bikeLeanRoll: this.bikeRideState.leanRoll,
        isDrivingCar: this.isDrivingCar,
        carX: this.playerCarState.x,
        carY: this.playerCarState.y,
        carZ: this.playerCarState.z,
        carYaw: this.playerCarState.yaw,
        carColorHex: parseInt(this.playerCarColorHex.replace('#', ''), 16) || 0xef4444,
        equippedCarretilhaId: this.inventoryState.equippedCarretilhaId ?? null,
        equippedManivelaId: this.inventoryState.equippedManivelaId ?? null,
        equippedBambooId: this.inventoryState.equippedBambooId ?? null,
        equippedMarimbaSpecId: equippedMarimba?.specId ?? null,
        equippedMarimbaColorId: equippedMarimba?.colorId ?? null,
        equippedKiteModelId: this.recoveredVoada?.modelId ?? eq?.modelId ?? null,
        equippedKiteName: this.recoveredVoada?.kiteName ?? eq?.name ?? null,
        equippedKiteCustomization: this.recoveredVoada?.customization ?? eq?.customization ?? null,
        equippedRabiolaStyleId: this.inventoryState.equippedRabiolaStyleId ?? 'classica',
        equippedRabiolaMeters: activeRabMeters,
        equippedLinhaId: this.inventoryState.equippedLinhaId,
        lineFillRatio: 1,
        hasHeldKite: Boolean(
          (launchProg > 0 && launchProg < 0.44) ||
            (collectProg >= 0.5 && collectProg < 0.94) ||
            (pickupProg >= 0.54 && pickupProg < 0.94),
        ),
      },
      kite: {
        mode: kp.mode,
        x: kp.x,
        y: kp.y,
        z: kp.z,
        vx: kp.vx,
        vy: kp.vy,
        vz: kp.vz,
        yaw: kp.yaw,
        pitch: kp.pitch,
        roll: kp.roll,
        bicoAngle: kp.bicoAngle,
        windX: kp.windX,
        windY: kp.windY,
        windZ: kp.windZ,
        windSpeedKmh: kp.windSpeedKmh,
        lineLength: kp.lineLength,
        tension: kp.tension,
        isPulling: kp.isPulling,
        isSpinning: this.spinToggled,
        desbiqueActive: kp.desbiqueActive,
        desbiquePulse: kp.desbiquePulse,
        rabiolaMeters: activeRabMeters,
        rabiolaStyleId: this.inventoryState.equippedRabiolaStyleId ?? 'classica',
        kiteScale: this.kiteVisualScale,
        lineColorHex: outerLine.colorHex,
        linePoints: this.sampleLocalLinePoints(11),
      },
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    for (const unsub of this.mpUnsubscribes) {
      unsub();
    }
    this.mpUnsubscribes = [];
    this.remotePlayerManager?.dispose();
    this.remotePlayerManager = null;

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('contextmenu', this.onWindowContextMenu);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);

    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    if (this.resizeRafId) {
      cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = 0;
    }
    this.resizeObserver?.disconnect();

    this.exitPointerLock();
    this.audio.dispose();
    this.disposeSceneAssets?.();
    this.gtaoPass?.dispose();
    this.bloomPass?.dispose();
    this.smaaPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
