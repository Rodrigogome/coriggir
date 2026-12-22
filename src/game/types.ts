import type { KiteCustomizationConfig, KiteModelId, RodFinishId } from './kiteCustomization';
import type { MobileHudConfig } from './mobileHudLayout';

export type GamePhase =
  | 'initial_loading'
  | 'lobby'
  | 'map_loading'
  | 'exited'
  | 'title'
  | 'playing'
  | 'paused'
  | 'shop'
  | 'bike_shop'
  | 'bamboo_shop'
  | 'car_spawner'
  | 'inventory'
  | 'editor';

export type PlayableMapId = 'bairro_livre' | 'pipao_rabioludo' | 'festival' | 'morros_estrada';

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface CylinderCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
}

export type RoofStyle = 'laje' | 'colonial' | 'brasilit' | 'platibanda';
export type HouseStyleVariant =
  | 'terrea'
  | 'sobrado'
  | 'sobrado_varanda'
  | 'geminada'
  | 'puxadinho'
  | 'vila'
  | 'casarao'
  | 'comercio'
  | 'mercadinho'
  | 'bar'
  | 'galpao'
  | 'favela'
  | 'favela_mista'
  | 'favela_sobrado';

export type LadderSide = 'front' | 'back' | 'left' | 'right';

export interface WoodenLadderSpec {
  id: string;
  houseId: string;
  footX: number;
  footZ: number;
  bottomY: number;
  topX: number;
  topZ: number;
  topY: number;
  dirX: number;
  dirZ: number;
  width: number;
}

export interface HouseSpec {
  id: string;
  x: number;
  z: number;
  baseY: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  wallColor: string;
  trimColor: string;
  accentColor: string;
  roofStyle: RoofStyle;
  stories: 1 | 2 | 3;
  hasWaterTank: boolean;
  hasAwning?: boolean;
  isShop?: boolean;
  hasBalcony?: boolean;
  isBrickExposed?: boolean;
  isWalkableLaje?: boolean;
  hasLadder?: boolean;
  ladderSide?: LadderSide;
  styleVariant?: HouseStyleVariant;
  hasGarage?: boolean;
  hasVeranda?: boolean;
  hasClothesline?: boolean;
  hasAntenna?: boolean;
  region?: 'bairro' | 'favela' | 'valley' | 'road' | 'festival' | 'mata' | 'pipao' | 'morros';
}

export interface TreeSpec {
  id: string;
  x: number;
  z: number;
  kind: 'mango' | 'palm' | 'ipe';
  scale: number;
  rotationY: number;
  baseY?: number;
}

export interface PoleSpec {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  hasTransformer?: boolean;
  baseY?: number;
}

export interface WireLinkSpec {
  id: string;
  fromPoleId: string;
  toPoleId: string;
}

export interface RoadSegmentSpec {
  id: string;
  name?: string;
  kind: 'asphalt' | 'dirt' | 'sidewalk' | 'alley';
  x: number;
  z: number;
  width: number;
  length: number;
  rotationY: number;
  baseY?: number;
  followTerrain?: boolean;
}

export type WallStyle = 'alvenaria' | 'tijolo' | 'grade' | 'madeira';

export interface WallSpec {
  id: string;
  x: number;
  z: number;
  baseY?: number;
  length: number;
  height: number;
  thickness: number;
  rotationY: number;
  style: WallStyle;
  color: string;
  hasGate?: boolean;
}

export type WorldPropKind =
  | 'bench'
  | 'soccer_goal'
  | 'soccer_field'
  | 'bus_stop'
  | 'trash_bin'
  | 'crate_stack'
  | 'rock'
  | 'water_tower'
  | 'kite_stall'
  | 'support_tent'
  | 'festival_flags'
  | 'festival_banner'
  | 'festival_balloons'
  | 'festival_sign'
  | 'decorative_drums'
  | 'speaker_stack'
  | 'festival_table_chairs'
  | 'festival_gazebo'
  | 'festival_barrier'
  | 'decorative_lights'
  | 'festival_spotlight';

export interface WorldPropSpec {
  id: string;
  kind: WorldPropKind;
  x: number;
  z: number;
  baseY?: number;
  rotationY: number;
  scale: number;
  color?: string;
  width?: number;
  length?: number;
}

export type TerrainModKind = 'mountain' | 'hill' | 'raise' | 'lower' | 'flatten';

export interface TerrainModSpec {
  id: string;
  kind: TerrainModKind;
  x: number;
  z: number;
  radius: number;
  heightDelta: number;
  targetY?: number;
  falloff?: 'smooth' | 'ridge';
  seed?: number;
}

export type BotPersonality =
  | 'agressivo'
  | 'defensivo'
  | 'habilidoso'
  | 'iniciante'
  | 'estrategico'
  | 'oportunista';

export type BotCombatIntensity = 'normal' | 'intenso' | 'extremo';

export interface BotPlacementSpec {
  id: string;
  name: string;
  presetKey: string;
  personality?: BotPersonality;
  combatIntensity?: BotCombatIntensity;
  x: number;
  z: number;
  baseY?: number;
  rotationY: number;
  shirtHex: string;
  shortsHex: string;
  capHex: string;
  skinHex: string;
  modelId: KiteModelId;
  kiteName: string;
  targetLineLength?: number;
  carretilhaVariantId?: string;
  randomModel?: boolean;
  randomCustomization?: boolean;
  randomRods?: boolean;
  randomPattern?: boolean;
  randomColors?: boolean;
  randomRabiola?: boolean;
  fixedPatternId?: string;
  fixedPaletteId?: string;
  fixedRodFinish?: RodFinishId;
  fixedRabiolaMeters?: number;
  kiteScale?: number;
  lineId?: string;
  rabiolaPalette?: string[];
  customization?: KiteCustomizationConfig;
}

export type XepeiroRole = 'xepeiro' | 'empinar' | 'hibrido';

export interface XepeiroPlacementSpec {
  id: string;
  name: string;
  presetKey: string;
  transport: 'foot' | 'bike';
  role?: XepeiroRole;
  x: number;
  z: number;
  baseY?: number;
  rotationY: number;
  shirtHex: string;
  shortsHex: string;
  capHex: string;
  skinHex: string;
  bikeColor?: string;
  bikeAccent?: string;
  modelId?: KiteModelId;
  targetLineLength?: number;
  carretilhaVariantId?: string;
}

export type CollectorVehicleKind = 'gol_g2' | 'hatch' | 'sedan' | 'van';

export interface CollectorBotPlacementSpec {
  id: string;
  name: string;
  presetKey: string;
  x: number;
  z: number;
  baseY?: number;
  rotationY: number;
  vehicleKind: CollectorVehicleKind;
  vehicleColorHex: string;
  shirtHex: string;
  shortsHex: string;
  capHex: string;
  skinHex: string;
  marimbaSpecId?: string;
  marimbaColorId?: string;
}

export type DecorativeKiteHost = 'wire' | 'pole' | 'tree';
export type DecorativeKiteSilkStyle = 'lisa' | 'listrada' | 'estampada';

export interface DecorativeSnaggedKiteSpec {
  id: string;
  host: DecorativeKiteHost;
  hostId?: string; // wireLinkId, poleId, or treeId for live re-anchoring after F10 edits
  wireOffset?: number; // -0.58 or +0.58 crossarm side for twin wire spans
  wireT?: number; // 0.08..0.92 fraction along wire span
  localOffsetX?: number;
  localOffsetY?: number;
  localOffsetZ?: number;
  x: number;
  y: number;
  z: number;
  tangentX?: number;
  tangentY?: number;
  tangentZ?: number;
  modelId: KiteModelId;
  silkStyle: DecorativeKiteSilkStyle;
  customization: KiteCustomizationConfig;
  rabiolaMeters: number; // 0 for models without rabiola (raia / raia_veloster)
  rabiolaPalette?: string[];
  secondaryWrapOffset?: number; // optional secondary catch distance along wire/branch
  scale: number;
  tiltAngle: number; // roll lean left/right (radians)
  yawAngle: number;
  pitchAngle: number;
  seed: number;
}

export interface WorldMapDocument {
  version: 1;
  savedAt: string;
  pipaoLayoutRevision?: number;
  morrosLayoutRevision?: number;
  botCombatIntensity?: BotCombatIntensity;
  houses: HouseSpec[];
  trees: TreeSpec[];
  poles: PoleSpec[];
  wireLinks: WireLinkSpec[];
  asphaltRoads: RoadSegmentSpec[];
  dirtRoads: RoadSegmentSpec[];
  sidewalks: RoadSegmentSpec[];
  walls: WallSpec[];
  props: WorldPropSpec[];
  terrainMods: TerrainModSpec[];
  bots?: BotPlacementSpec[];
  xepeiros?: XepeiroPlacementSpec[];
  collectorBots?: CollectorBotPlacementSpec[];
  decorativeKites?: DecorativeSnaggedKiteSpec[];
}


export interface PlayerState {
  x: number;
  y: number; // feet height
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;   // radians, 0 = looking -Z (North)
  pitch: number; // radians, clamped [-1.42, 1.42]
  isGrounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  walkDistance: number;
  isSprinting: boolean;
}

export interface HudSnapshot {
  zone: string;
  compassDeg: number;
  compassLabel: string;
  altitude: number;
  isGrounded: boolean;
  isSprinting: boolean;
  pointerLocked: boolean;
  kiteMode: 'flying' | 'stowed' | 'lost';
  lineLength: number;
  tensionPct: number;
  windSpeedKmh: number;
  kiteAltitude: number;
  canCollect: boolean;
  kiteHint: string | null;
  isPulling: boolean;
  isSpinning: boolean;
  desbiqueActive: boolean;
  bicoAngleDeg: number;
  lineSlackM: number;
  nearShopCounter: boolean;
  nearF10KiteStall?: boolean;
  isZooming: boolean;
  zoomMultiplier?: number;
  rigPalmRollDeg: number;
  rigCupped: number;
  rigZoomDropY: number;
  rigReelBlend: number;
  equippedKiteName: string | null;
  equippedKiteModelId: KiteModelId | null;
  equippedHasRabiola: boolean;
  equippedRabiolaMeters: number;
  coins: number;
  cruzoActive: boolean;
  cruzoProgressPct: number;
  cruzoBotName: string | null;
  cruzoEngagedCount?: number;
  rabiolaSnagActive: boolean;
  rabiolaSnagMode: 'bot_flying' | 'cut_voada' | null;
  rabiolaSnagTargetName: string | null;
  rabiolaSnagProgressPct: number;
  rabiolaSnagRemainingSec: number;
  aparoHookedCount?: number;
  aparoSlicePct?: number;
  nearbyCutKiteName: string | null;
  nearbyGrabbableLineKiteName: string | null;
  isHoldingRecoveredLine: boolean;
  recoveredKiteName?: string | null;
  recoveredKiteModelId?: KiteModelId | null;
  recoveredLineColorHex?: string | null;
  recoveredLineTied?: boolean;
  isTyingKnot?: boolean;
  lineSegments?: Array<{ label: string; colorHex: string; lengthMeters: number; source: 'carretilha' | 'captured' }>;
  maxLineLength: number;
  spooledLineRemainingMeters?: number;
  lineCapacityMeters?: number;
  lineStockDepleted?: boolean;
  botsFlyingCount: number;
  cutKitesCount: number;
  nearBikeShopCounter: boolean;
  ownedBikesCount: number;
  equippedBikeName: string | null;
  isRidingBike: boolean;
  bikeSpeedKmh: number;
  activeBairroHunters: number;
  activeFavelaHunters: number;
  botMaxLineMin: number;
  botMaxLineMax: number;
  cutRewardCoins?: number | null;
  cutRewardMessage?: string | null;
  equippedCarretilhaName?: string | null;
  equippedManivelaName?: string | null;
  equippedLinhaName?: string | null;
  nearBambooShopCounter?: boolean;
  nearPlayerCar?: boolean;
  isDrivingCar?: boolean;
  carSpeedKmh?: number;
  carSeatIndex?: number;
  carSeatName?: string;
  carIsDriver?: boolean;
  carGear?: number;
  carRpm?: number;
  carColorHex?: string;
  nearCarSpawner?: boolean;
  equippedBambooId?: string | null;
  equippedBambooName?: string | null;
  equippedBambooReachM?: number;
  bambooSwingActive?: boolean;
  bambooTouchingKiteName?: string | null;
  bambooUntanglePct?: number;
  bambooLineTautInBranches?: boolean;
  bambooBlockedKind?: string | null;
  bambooInFoliage?: boolean;
  forestKiteHint?: string | null;
  recoveredForestKitesCount?: number;
  equippedMarimbaName?: string | null;
  equippedMarimbaColorName?: string | null;
  equippedMarimbaColorCss?: string | null;
  equippedMarimbaMaxRangeM?: number;
  marimbaPhase?: string;
  marimbaChargePct?: number;
  marimbaDeployedM?: number;
  marimbaHookedKiteName?: string | null;
  marimbaUntanglePct?: number;
  cameraMode?: 'first_person' | 'third_person' | 'kite_cam';
  mobileSprintActive?: boolean;
  fps?: number;
}

export type GraphicsQuality = 'muito_baixo' | 'baixa' | 'media' | 'alta' | 'ultra';
export type ResolutionPreset = '1280x720' | '1600x900' | '1920x1080' | 'nativa';
export type ShadowQuality = 'desligadas' | 'medias' | 'altas';
export type SkyTimeMode = 'dia' | 'noite';

export interface KeyBindingsConfig {
  launchOrCatch: string;
  reelCollect: string;
  inventory: string;
  carToggle: string;
  bikeToggle: string;
  bambooPoke: string;
  marimbaUse: string;
  pullLine: string;
  zoomIn: string;
  zoomOut: string;
}

export interface GameSettings {
  quality: GraphicsQuality;
  autoQuality: boolean;
  resolution: ResolutionPreset;
  shadows: ShadowQuality;
  skyTimeMode: SkyTimeMode;
  masterVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  sensitivity: number;
  zoomSensitivity: number;
  invertY: boolean;
  pullMode: 'hold' | 'toggle';
  muted: boolean;
  showHelp: boolean;
  showTips: boolean;
  reducedParticles: boolean;
  showFps: boolean;
  keybinds: KeyBindingsConfig;
  mobileHud: MobileHudConfig;
}
