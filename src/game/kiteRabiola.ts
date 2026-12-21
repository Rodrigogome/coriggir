import * as THREE from 'three';
import {
  getGlobalBotTailQuality,
  resolveTailConfig,
  setGlobalBotTailQuality,
  TAIL_COLOR_PALETTES,
  TAIL_DEFAULT_CONFIG,
  type TailColorPalettePreset,
  type TailConfig,
  type TailConfigOptions,
  type TailGraphicsQualityPreset,
  type TailLodDistances,
  type TailQualityTier,
} from './tailConfig';
import {
  TailPhysics,
  type DetachedTailPieceData,
  type RibbonParticleChain,
  type TailKiteState,
  type TailMultiSplitResult,
  type TailObstacleResolver,
  type TailSnagPin,
  type TailSplitResult,
  type Vec3Like,
} from './TailPhysics';
import { TailRenderer } from './TailRenderer';

export {
  getGlobalBotTailQuality,
  resolveTailConfig,
  setGlobalBotTailQuality,
  TAIL_COLOR_PALETTES,
  TAIL_DEFAULT_CONFIG,
  TailPhysics,
  TailRenderer,
  type DetachedTailPieceData,
  type RibbonParticleChain,
  type TailColorPalettePreset,
  type TailConfig,
  type TailConfigOptions,
  type TailGraphicsQualityPreset,
  type TailKiteState,
  type TailLodDistances,
  type TailMultiSplitResult,
  type TailObstacleResolver,
  type TailQualityTier,
  type TailSnagPin,
  type TailSplitResult,
  type Vec3Like,
};

export interface TailWindInput {
  windX: number;
  windY: number;
  windZ: number;
}

export interface TailInstance {
  config: TailConfig;
  physics: TailPhysics;
  renderer: TailRenderer;
  group: THREE.Group;
}

/**
 * Cria uma instância modular completa da rabiola (configuração + física Verlet/PBD + renderizador 3D).
 */
export function createTail(options: TailConfigOptions = {}): TailInstance {
  const config = resolveTailConfig(options);
  const physics = new TailPhysics(config);
  const renderer = new TailRenderer(config);
  return {
    config,
    physics,
    renderer,
    group: renderer.group,
  };
}

/**
 * Atualiza a simulação física da rabiola (usando estado de voo e vento já calculados da pipa)
 * e sincroniza a geometria 3D com LOD por distância.
 */
const _sharedWindVecScratch: Vec3Like = { x: 0, y: 0, z: 0 };

export function updateTail(
  tail: TailInstance,
  dt: number,
  kiteState: TailKiteState,
  wind: Vec3Like | TailWindInput,
  groundHeightFn: (x: number, z: number) => number = () => 0,
  snagPin?: TailSnagPin | readonly TailSnagPin[] | null,
  cameraPos?: Vec3Like | null,
  skipVisualUpload = false,
  frustum?: THREE.Frustum | null,
): number {
  let windVec: Vec3Like;
  if ('x' in wind) {
    windVec = wind;
  } else {
    _sharedWindVecScratch.x = wind.windX;
    _sharedWindVecScratch.y = wind.windY;
    _sharedWindVecScratch.z = wind.windZ;
    windVec = _sharedWindVecScratch;
  }
  const clearance = tail.physics.step(
    dt,
    kiteState,
    windVec,
    groundHeightFn,
    snagPin,
    cameraPos,
  );
  if (!skipVisualUpload) {
    tail.renderer.sync(tail.physics, cameraPos, undefined, frustum);
  }
  return clearance;
}

/**
 * Libera todas as geometrias, materiais e texturas procedurais da rabiola.
 */
export function disposeTail(tail: TailInstance): void {
  tail.renderer.dispose();
}

export interface RabiolaWindState {
  windX: number;
  windY: number;
  windZ: number;
  kiteVx: number;
  kiteVy: number;
  kiteVz: number;
  desbiquePulse: number;
  isPulling: boolean;
  desbiqueActive?: boolean;
  kiteBicoAngVel?: number;
  tension?: number;
  kiteCenterWorld?: { x: number; y: number; z: number };
  kiteTopWorld?: { x: number; y: number; z: number };
  kiteFaceNormal?: { x: number; y: number; z: number };
  kiteClearanceRadius?: number;
  voadaEmboloIntensity?: number;
  voadaSpinDir?: number;
  emboloteiraAnchorWorld?: { x: number; y: number; z: number } | null;
  emboloteiraFactor?: number;
  cameraPos?: { x: number; y: number; z: number };
  frustum?: THREE.Frustum | null;
  solidObstacleResolver?: ((x: number, y: number, z: number) => Vec3Like | null) | null;
  obstacleResolver?: TailObstacleResolver | null;
}

export interface RabiolaConfig extends TailConfigOptions {
  spineNodeCount?: number;
  segmentLength?: number;
}

export type RabiolaSnagPin = TailSnagPin;

/**
 * Adaptador de integração do jogo para a nova rabiola modular (`TailPhysics` + `TailRenderer`).
 * Mantém a interface usada por `ThreeEngine`, `kiteBots`, `kiteHunters` e pelos módulos de picotada/aparo,
 * eliminando integralmente a implementação antiga.
 */
export class KiteRabiola {
  public readonly tail: TailInstance;
  public readonly group: THREE.Group;
  private baseOptions: TailConfigOptions;
  private alternatingPalette = false;
  private lastPaletteKey = '';
  private readonly _kiteVelScratch: Vec3Like = { x: 0, y: 0, z: 0 };
  private readonly _windVecScratch: Vec3Like = { x: 0, y: 0, z: 0 };
  private readonly _freeFallAnchorScratch: Vec3Like = { x: 0, y: 0, z: 0 };
  private readonly _kiteStateScratch: TailKiteState = {
    tailAnchorWorld: { x: 0, y: 0, z: 0 },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    elapsedTime: 0,
  };
  private readonly _freeFallStateScratch: TailKiteState = {
    tailAnchorWorld: { x: 0, y: 0, z: 0 },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    elapsedTime: 0,
  };

  constructor(config: RabiolaConfig = {}) {
    const resolvedOpts: TailConfigOptions = { ...config };
    if (
      typeof config.totalLengthMeters !== 'number' &&
      typeof config.tailLength !== 'number' &&
      typeof config.spineNodeCount === 'number' &&
      typeof config.segmentLength === 'number'
    ) {
      resolvedOpts.tailLength = Math.max(0.8, (config.spineNodeCount - 1) * config.segmentLength);
      resolvedOpts.cordSegments = Math.max(6, config.spineNodeCount - 1);
    }
    this.baseOptions = resolvedOpts;
    this.tail = createTail(resolvedOpts);
    this.group = this.tail.group;
    if (Array.isArray(config.colorPalette) && config.colorPalette.length > 0) {
      this.setColorPalette(config.colorPalette);
    }
  }

  public get spineCount(): number {
    return this.tail.physics.spineNodeCount;
  }

  public get segLen(): number {
    return this.tail.physics.cordSegmentLength;
  }

  public get ribbonCount(): number {
    return this.tail.physics.ribbonCount;
  }

  public get ribbons(): RibbonParticleChain[] {
    return this.tail.physics.ribbons;
  }

  public get ribbonGeo(): THREE.BufferGeometry | null {
    return this.tail.renderer.ribbonGeo;
  }

  public getTotalLengthMeters(): number {
    return this.tail.physics.getTotalLengthMeters();
  }

  public setTotalLengthMeters(meters: number): void {
    const clamped = Math.max(0.8, Math.min(100, meters));
    if (Math.abs(this.getTotalLengthMeters() - clamped) < 0.01) return;
    const nextConfig = resolveTailConfig({
      ...this.baseOptions,
      totalLengthMeters: clamped,
      tailLength: clamped,
      cordSegments: undefined,
      ribbonCount: undefined,
    });
    this.baseOptions = {
      ...this.baseOptions,
      totalLengthMeters: clamped,
    };
    this.tail.config = nextConfig;
    this.tail.physics.allocateFromConfig(nextConfig);
    if (this.alternatingPalette) {
      this.tail.physics.setColorPalette(nextConfig.colorPalette);
    }
    this.tail.renderer.rebuildBuffers(nextConfig);
  }

  public setColorPalette(palette: readonly string[]): void {
    const safe =
      palette.length > 0 ? [...palette] : [...TAIL_DEFAULT_CONFIG.colorPalette];
    const key = safe.join('|');
    if (this.alternatingPalette && key === this.lastPaletteKey) return;
    this.lastPaletteKey = key;
    this.alternatingPalette = true;
    this.baseOptions = {
      ...this.baseOptions,
      colorPalette: safe,
    };
    this.tail.config = {
      ...this.tail.config,
      colorPalette: safe,
    };
    this.tail.physics.setColorPalette(safe);
    this.tail.renderer.updatePalette(safe);
    if (this.isInitialized()) {
      this.tail.renderer.sync(this.tail.physics);
    }
  }

  public isInitialized(): boolean {
    return this.tail.physics.isInitialized();
  }

  public getSpineCount(): number {
    return this.tail.physics.spineNodeCount;
  }

  public getSpinePositions(): Float32Array {
    return this.tail.physics.spinePos;
  }

  public getSpinePreStepPositions(): Float32Array {
    return this.tail.physics.spinePreStepPos;
  }

  public getRibbonAnchorUs(): number[] {
    return this.tail.physics.getRibbonAnchorUs();
  }

  public copyStateFrom(source: KiteRabiola): void {
    if (!source.isInitialized()) return;
    this.tail.physics.copyStateFrom(source.tail.physics);
    this.tail.renderer.sync(this.tail.physics);
  }

  public resetAt(anchorWorld: THREE.Vector3, initialDir: THREE.Vector3): void {
    this.tail.physics.setFreeFallMode(false);
    this.tail.physics.resetAt(anchorWorld, initialDir);
    this.tail.renderer.sync(this.tail.physics);
  }

  public resetFromWorldSlice(slicePositions: Float32Array, nodeCount: number): void {
    this.tail.physics.setFreeFallMode(true);
    this.tail.physics.resetFromWorldSlice(slicePositions, nodeCount);
    this.tail.renderer.sync(this.tail.physics);
  }

  public initFromExtractedPiece(piece: DetachedTailPieceData): void {
    this.tail.physics.initFromExtractedPiece(piece);
    this.baseOptions = {
      ...this.baseOptions,
      totalLengthMeters: piece.meters,
    };
    this.tail.config = this.tail.physics.config;
    this.tail.renderer.rebuildBuffers(this.tail.config);
    this.tail.renderer.sync(this.tail.physics);
  }

  public splitAtParam(paramU: number): TailSplitResult | null {
    const result = this.tail.physics.splitAtParam(paramU, (keptMeters) =>
      resolveTailConfig({
        ...this.baseOptions,
        totalLengthMeters: keptMeters,
        tailLength: keptMeters,
        cordSegments: undefined,
        ribbonCount: undefined,
      }),
    );
    if (!result) return null;
    this.baseOptions = {
      ...this.baseOptions,
      totalLengthMeters: result.keptMeters,
    };
    this.tail.config = this.tail.physics.config;
    this.tail.renderer.rebuildBuffers(this.tail.config);
    this.tail.renderer.sync(this.tail.physics);
    return result;
  }

  public splitAtParamIntoPieces(
    paramU: number,
    shearDir?: Vec3Like | null,
    seedOffset = 0,
  ): TailMultiSplitResult | null {
    const result = this.tail.physics.splitAtParamIntoPieces(
      paramU,
      (keptMeters) =>
        resolveTailConfig({
          ...this.baseOptions,
          totalLengthMeters: Math.max(0.55, keptMeters),
          tailLength: Math.max(0.55, keptMeters),
          cordSegments: undefined,
          ribbonCount: undefined,
        }),
      shearDir,
      seedOffset,
    );
    if (!result) return null;
    this.baseOptions = {
      ...this.baseOptions,
      totalLengthMeters: result.keptMeters,
    };
    this.tail.config = this.tail.physics.config;
    if (result.keptMeters <= 0.05 || !this.tail.physics.isInitialized()) {
      this.setVisible(false);
    } else {
      this.tail.renderer.rebuildBuffers(this.tail.config);
      this.tail.renderer.sync(this.tail.physics);
    }
    return result;
  }

  public update(
    anchorWorld: THREE.Vector3,
    wind: RabiolaWindState,
    elapsedTime: number,
    rawDt: number,
    groundHeightFn: (x: number, z: number) => number,
    snagPin?: RabiolaSnagPin | readonly RabiolaSnagPin[] | null,
    skipVisualUpload = false,
  ): void {
    this.tail.physics.setFreeFallMode(false);
    this._kiteVelScratch.x = wind.kiteVx;
    this._kiteVelScratch.y = wind.kiteVy;
    this._kiteVelScratch.z = wind.kiteVz;
    const ks = this._kiteStateScratch;
    ks.tailAnchorWorld = anchorWorld;
    ks.kiteVelocity = this._kiteVelScratch;
    ks.kiteCenterWorld = wind.kiteCenterWorld;
    ks.kiteTopWorld = wind.kiteTopWorld;
    ks.kiteFaceNormal = wind.kiteFaceNormal;
    ks.kiteClearanceRadius = wind.kiteClearanceRadius;
    ks.kiteBicoAngVel = wind.kiteBicoAngVel;
    ks.tension = wind.tension;
    ks.isPulling = wind.isPulling;
    ks.desbiqueActive = wind.desbiqueActive;
    ks.desbiquePulse = wind.desbiquePulse;
    ks.voadaEmboloIntensity = wind.voadaEmboloIntensity;
    ks.voadaSpinDir = wind.voadaSpinDir;
    ks.emboloteiraAnchorWorld = wind.emboloteiraAnchorWorld ?? null;
    ks.emboloteiraFactor = wind.emboloteiraFactor ?? 0;
    ks.solidObstacleResolver = wind.solidObstacleResolver ?? null;
    ks.obstacleResolver = wind.obstacleResolver ?? null;
    ks.elapsedTime = elapsedTime;

    this._windVecScratch.x = wind.windX;
    this._windVecScratch.y = wind.windY;
    this._windVecScratch.z = wind.windZ;

    updateTail(
      this.tail,
      rawDt,
      ks,
      this._windVecScratch,
      groundHeightFn,
      snagPin,
      wind.cameraPos,
      skipVisualUpload,
      wind.frustum,
    );
  }

  public updateFreeFall(
    wind: { x: number; y: number; z: number },
    elapsedTime: number,
    rawDt: number,
    groundHeightFn: (x: number, z: number) => number,
    cameraPos?: Vec3Like | null,
    skipVisualUpload = false,
    snagPin: RabiolaSnagPin | readonly RabiolaSnagPin[] | null = null,
    solidObstacleResolver?: ((x: number, y: number, z: number) => Vec3Like | null) | null,
    obstacleResolver?: TailObstacleResolver | null,
  ): boolean {
    this.tail.physics.setFreeFallMode(true);
    const anchor = this._freeFallAnchorScratch;
    anchor.x = this.tail.physics.spinePos[0] ?? 0;
    anchor.y = this.tail.physics.spinePos[1] ?? 0;
    anchor.z = this.tail.physics.spinePos[2] ?? 0;
    const ks = this._freeFallStateScratch;
    ks.tailAnchorWorld = anchor;
    ks.solidObstacleResolver = solidObstacleResolver ?? null;
    ks.obstacleResolver = obstacleResolver ?? null;
    ks.elapsedTime = elapsedTime;
    const maxHeightAboveGround = updateTail(
      this.tail,
      rawDt,
      ks,
      wind,
      groundHeightFn,
      snagPin,
      cameraPos,
      skipVisualUpload,
    );
    return maxHeightAboveGround < 0.35;
  }

  public setVisible(visible: boolean): void {
    this.tail.renderer.setVisible(visible);
  }

  public dispose(): void {
    disposeTail(this.tail);
  }
}

let detachedRabiolaSeq = 0;

export class DetachedRabiolaEntity {
  public readonly id: string;
  public readonly rabiola: KiteRabiola;
  public ageAfterLanding = 0;
  public hasLanded = false;
  public collected = false;
  public hookedById: string | null = null;
  public hookParamPiece = 0.5;
  public hookParamLine = 0.5;
  public hookElapsed = 0;
  public sliceStress = 0;
  public unhookableById: string | null = null;
  public unhookableRemainingSec = 0;

  constructor(
    severedMeters: number,
    severedSpineSlice: Float32Array,
    severedNodeCount: number,
    randomSeed = 4099,
    colorPalette?: string[],
    extractedPiece?: DetachedTailPieceData,
  ) {
    detachedRabiolaSeq += 1;
    this.id = `detached-rab-${detachedRabiolaSeq}`;
    this.rabiola = new KiteRabiola({
      totalLengthMeters: extractedPiece ? extractedPiece.meters : severedMeters,
      randomSeed,
      colorPalette,
      performanceProfile: 'bot',
    });
    if (extractedPiece) {
      this.rabiola.initFromExtractedPiece(extractedPiece);
    } else {
      this.rabiola.resetFromWorldSlice(severedSpineSlice, severedNodeCount);
    }
  }

  public static fromExtractedPiece(
    piece: DetachedTailPieceData,
    randomSeed = 4099,
    colorPalette?: string[],
  ): DetachedRabiolaEntity {
    return new DetachedRabiolaEntity(
      piece.meters,
      piece.spinePos,
      piece.spineNodeCount,
      randomSeed,
      colorPalette,
      piece,
    );
  }

  public update(
    wind: { x: number; y: number; z: number },
    elapsedTime: number,
    dt: number,
    groundHeightFn: (x: number, z: number) => number,
    cameraPos?: Vec3Like | null,
    skipVisualUpload = false,
    snagPin: RabiolaSnagPin | readonly RabiolaSnagPin[] | null = null,
    solidObstacleResolver?: ((x: number, y: number, z: number) => Vec3Like | null) | null,
    obstacleResolver?: TailObstacleResolver | null,
  ): void {
    if (this.unhookableRemainingSec > 0) {
      this.unhookableRemainingSec = Math.max(0, this.unhookableRemainingSec - dt);
      if (this.unhookableRemainingSec <= 0) {
        this.unhookableById = null;
      }
    }
    if (snagPin) {
      this.hasLanded = false;
      this.ageAfterLanding = 0;
    } else if (this.hasLanded && this.ageAfterLanding > 0.85) {
      this.ageAfterLanding += dt;
      return;
    }
    const landed = this.rabiola.updateFreeFall(
      wind,
      elapsedTime,
      dt,
      groundHeightFn,
      cameraPos,
      skipVisualUpload,
      snagPin,
      solidObstacleResolver,
      obstacleResolver,
    );
    if (!snagPin && landed) {
      this.hasLanded = true;
      this.ageAfterLanding += dt;
    }
  }

  public dispose(): void {
    this.rabiola.dispose();
  }
}
