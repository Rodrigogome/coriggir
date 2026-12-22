import {
  computeTailLodProfile,
  getBotTailIterationBudget,
  getSharedTailCameraZoom,
  type TailConfig,
  type TailLodProfileOut,
} from './tailConfig';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface TailSnagPin {
  /** Posição normalizada ao longo da linha central (0 = bico da pipa, 1 = ponta da rabiola). */
  paramU: number;
  contactPoint: Vec3Like;
  hookNormal: Vec3Like;
  lineTangent?: Vec3Like;
  hookOffset: number;
  strength: number;
  tangleTightness?: number;
}

export interface TailKiteState {
  /** Posição em mundo do ponto de fixação no bico inferior da pipa (`tailAnchor`). */
  tailAnchorWorld: Vec3Like;
  /** Velocidade linear da pipa em mundo (m/s). */
  kiteVelocity: Vec3Like;
  /** Centro da pipa em mundo para anticolisão com o corpo da pipa. */
  kiteCenterWorld?: Vec3Like;
  /** Ponta superior da pipa em mundo para cápsula de anticolisão. */
  kiteTopWorld?: Vec3Like;
  /** Normal da face da seda (frente +Z local rotacionada). */
  kiteFaceNormal?: Vec3Like;
  /** Raio de afastamento do corpo da pipa (m). */
  kiteClearanceRadius?: number;
  /** Velocidade angular do bico para injetar chicote realista em curvas rápidas. */
  kiteBicoAngVel?: number;
  /** Tensão normalizada da linha principal (0..1). */
  tension?: number;
  /** Indica puxão ativo (aumenta velocidade relativa e tensão de arrasto). */
  isPulling?: boolean;
  /** Indica pipa em desbique / queda lateral. */
  desbiqueActive?: boolean;
  /** Pulso instantâneo de entrada em desbique (0..1). */
  desbiquePulse?: number;
  /** Intensidade de embolamento da pipa voada em queda giratória (0..1). */
  voadaEmboloIntensity?: number;
  /** Direção do giro da pipa voada (-1 ou +1). */
  voadaSpinDir?: number;
  /** Ponto em mundo onde a rabiola da pipa aparada está enrolando na linha do dono (emboloteira). */
  emboloteiraAnchorWorld?: Vec3Like | null;
  /** Intensidade de enrolamento da emboloteira (0..1) acumulada pelo giro da pipa do dono. */
  emboloteiraFactor?: number;
  /** Tempo acumulado de simulação da cena em segundos. */
  elapsedTime: number;
  /** Resolvedor opcional de colisão contra estruturas sólidas (telhados, postes, muros, troncos). */
  solidObstacleResolver?: ((x: number, y: number, z: number) => Vec3Like | null) | null;
  /** Resolvedor contínuo (ponto + segmento com anti-teleporte e deslizamento em árvores/estruturas). */
  obstacleResolver?: TailObstacleResolver | null;
}

export interface TailObstacleContactOut {
  collided: boolean;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  softContact?: boolean;
}

export interface TailObstacleSegmentOut {
  collided: boolean;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  nx: number;
  ny: number;
  nz: number;
  softContact?: boolean;
}

export interface TailObstacleResolver {
  beginRegion?(
    minX: number,
    minY: number,
    minZ: number,
    maxX: number,
    maxY: number,
    maxZ: number,
  ): boolean;
  endRegion?(): void;
  hasNearbyObstacle?(x: number, y: number, z: number, radius: number): boolean;
  resolvePoint(
    x: number,
    y: number,
    z: number,
    prevX: number,
    prevY: number,
    prevZ: number,
    radius: number,
    out: TailObstacleContactOut,
    skipSoftCanopy?: boolean,
  ): boolean;
  resolveSegment?(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    pax: number,
    pay: number,
    paz: number,
    pbx: number,
    pby: number,
    pbz: number,
    radius: number,
    lockA: boolean,
    out: TailObstacleSegmentOut,
    skipSoftCanopy?: boolean,
  ): boolean;
}

export interface RibbonParticleChain {
  /** Índice do nó inferior na linha central onde a fitinha está amarrada. */
  anchorNode0: number;
  /** Índice do nó seguinte na linha central para interpolação contínua. */
  anchorNode1: number;
  /** Fator de interpolação [0..1] entre anchorNode0 e anchorNode1. */
  anchorAlpha: number;
  /** Parâmetro normalizado ao longo da linha central (0..1). */
  cordU: number;
  /** Comprimento individual desta fitinha (m). */
  length: number;
  /** Largura individual desta fitinha (m). */
  width: number;
  /** Ângulo radial ao redor da linha central (alternando lados + torção helicoidal). */
  radialAngle: number;
  /** Fator de massa relativa (afeta gravidade e inércia). */
  massScale: number;
  /** Fator de arrasto individual. */
  dragScale: number;
  /** Rigidez leve individual de dobra do papel. */
  bendStiffness: number;
  /** Torção natural estrutural da tira de papel (radianos). */
  naturalTwist: number;
  /** Semente individual de turbulência espacial. */
  turbulenceOffset: number;
  /** Escala individual de frequência da ondulação no vento (evita movimento sincronizado). */
  flutterFreqScale: number;
  /** Índice na paleta de cores da configuração. */
  colorIndex: number;
  /** Posições Verlet das partículas (stride 3, count = ribbonNodeCount). */
  pos: Float32Array;
  /** Posições anteriores Verlet (stride 3, count = ribbonNodeCount). */
  prev: Float32Array;
}

export interface TailSplitResult {
  keptMeters: number;
  severedMeters: number;
  severedSpineSlice: Float32Array;
  severedNodeCount: number;
}

export interface DetachedTailPieceData {
  meters: number;
  spinePos: Float32Array;
  spinePrev: Float32Array;
  spineNodeCount: number;
  ribbonNodeCount: number;
  ribbons: RibbonParticleChain[];
}

export interface TailMultiSplitResult {
  keptMeters: number;
  severedMeters: number;
  pieces: DetachedTailPieceData[];
}

/** Gerador pseudoaleatório determinístico Mulberry32 para variação orgânica sem instabilidade. */
function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampFinite(v: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(v)) return fallback;
  return v < min ? min : v > max ? max : v;
}

/**
 * Núcleo físico 3D da rabiola usando integração Verlet + PBD (Position-Based Dynamics)
 * com acumulador de passo fixo (`fixedTimeStep`), arrasto aerodinâmico quadrático,
 * vento espacialmente variável com rajadas/turbulência e cadeias Verlet independentes por fitinha.
 */
export class TailPhysics {
  public config: TailConfig;
  public spineNodeCount = 0;
  public cordSegmentLength = 0;
  public ribbonNodeCount = 0;
  public ribbonCount = 0;

  public spinePos!: Float32Array;
  public spinePreStepPos!: Float32Array;
  public spinePrev!: Float32Array;
  public ribbons: RibbonParticleChain[] = [];
  public lastSubStepCount = 0;
  public renderDirty = true;
  public lastCutParamU: number | null = null;
  public lastCutMeters: number | null = null;
  public cutCount = 0;

  private accumulator = 0;
  private initialized = false;
  private freeFallMode = false;
  private hasPrevAnchor = false;
  private prevAnchor = { x: 0, y: 0, z: 0 };
  private frameEmboloFactor = 0;
  private frameEmbTieFactor = 0;
  private lastSimStride = 1;
  private ribbonActiveMask = new Uint8Array(0);
  private readonly tmpLodProfile: TailLodProfileOut = {
    effDist: 0,
    lodNear: 24,
    lodMid: 55,
    lodFar: 105,
    ribbonStride: 1,
    segStride: 1,
  };

  // Estado suavizado para enrosco/picotada na linha adversária (1 ou 2 pontos de contato)
  private hasSmoothPin = false;
  private smoothContact = { x: 0, y: 0, z: 0 };
  private smoothTangent = { x: 0, y: 0.707, z: -0.707 };
  private smoothNormal = { x: 0, y: 1, z: 0 };
  private smoothParamU = 0.5;

  private hasSmoothPin2 = false;
  private smoothContact2 = { x: 0, y: 0, z: 0 };
  private smoothTangent2 = { x: 0, y: 0.707, z: -0.707 };
  private smoothNormal2 = { x: 0, y: 1, z: 0 };
  private smoothParamU2 = 0.5;

  // Scratch pré-alocado para zero-GC no loop
  private readonly tmpWind = { x: 0, y: 0, z: 0 };
  private readonly tmpCenter = { x: 0, y: 0, z: 0 };
  private readonly tmpTop = { x: 0, y: 0, z: 0 };
  private readonly tmpRadial = { nx: 0, ny: 0, nz: 0 };
  private readonly tmpObsPt: TailObstacleContactOut = {
    collided: false,
    x: 0,
    y: 0,
    z: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    softContact: false,
  };
  private readonly tmpObsSeg: TailObstacleSegmentOut = {
    collided: false,
    ax: 0,
    ay: 0,
    az: 0,
    bx: 0,
    by: 0,
    bz: 0,
    nx: 0,
    ny: 1,
    nz: 0,
    softContact: false,
  };
  private spineGroundCache = new Float32Array(0);
  private spineGroundX = new Float32Array(0);
  private spineGroundZ = new Float32Array(0);
  private spineGroundValid = new Uint8Array(0);
  private spineContactMask = new Uint8Array(0);
  private spineContactNorm = new Float32Array(0);
  private spineSoftMask = new Uint8Array(0);
  private ribbonContactMask = new Uint8Array(0);
  private ribbonContactNorm = new Float32Array(0);
  private ribbonSoftMask = new Uint8Array(0);

  // Constantes de vento pré-computadas uma vez por passo fixo
  private frameWindWx = 0;
  private frameWindWy = 0;
  private frameWindWz = 0;
  private frameWindDirX = 0;
  private frameWindDirZ = 1;
  private frameWindAdvSpeedA = 0;
  private frameWindAdvSpeedB = 0;
  private frameWindGustAmp = 0;
  private frameWindTurbScale = 0;
  private frameWindTurbAmp = 0;
  private frameWindT47 = 0;
  private frameWindT31 = 0;
  private frameWindT41 = 0;
  private frameWindT44 = 0;
  private frameSpineHadContact = false;

  constructor(config: TailConfig) {
    this.config = config;
    this.allocateFromConfig(config);
  }

  private recordSpineContact(
    nodeIdx: number,
    nx: number,
    ny: number,
    nz: number,
    soft: boolean,
  ): void {
    this.frameSpineHadContact = true;
    this.spineContactMask[nodeIdx] = 1;
    if (soft) this.spineSoftMask[nodeIdx] = 1;
    const b = nodeIdx * 3;
    this.spineContactNorm[b] += nx;
    this.spineContactNorm[b + 1] += ny;
    this.spineContactNorm[b + 2] += nz;
  }

  private resolveSpineSegments(
    obsResolver: TailObstacleResolver,
    skipSoftCanopy: boolean,
    usePrev = true,
  ): void {
    if (!obsResolver.resolveSegment) return;
    for (let i = 0; i < this.spineNodeCount - 1; i++) {
      const i0 = i * 3;
      const i1 = (i + 1) * 3;
      const lockA = !this.freeFallMode && i === 0;
      const pax = usePrev ? this.spinePrev[i0] : this.spinePos[i0];
      const pay = usePrev ? this.spinePrev[i0 + 1] : this.spinePos[i0 + 1];
      const paz = usePrev ? this.spinePrev[i0 + 2] : this.spinePos[i0 + 2];
      const pbx = usePrev ? this.spinePrev[i1] : this.spinePos[i1];
      const pby = usePrev ? this.spinePrev[i1 + 1] : this.spinePos[i1 + 1];
      const pbz = usePrev ? this.spinePrev[i1 + 2] : this.spinePos[i1 + 2];
      const hit = obsResolver.resolveSegment(
        this.spinePos[i0],
        this.spinePos[i0 + 1],
        this.spinePos[i0 + 2],
        this.spinePos[i1],
        this.spinePos[i1 + 1],
        this.spinePos[i1 + 2],
        pax,
        pay,
        paz,
        pbx,
        pby,
        pbz,
        0.055,
        lockA,
        this.tmpObsSeg,
        skipSoftCanopy,
      );
      if (hit && this.tmpObsSeg.collided) {
        if (!lockA) {
          this.spinePos[i0] = this.tmpObsSeg.ax;
          this.spinePos[i0 + 1] = this.tmpObsSeg.ay;
          this.spinePos[i0 + 2] = this.tmpObsSeg.az;
          this.recordSpineContact(
            i,
            this.tmpObsSeg.nx,
            this.tmpObsSeg.ny,
            this.tmpObsSeg.nz,
            Boolean(this.tmpObsSeg.softContact),
          );
        }
        this.spinePos[i1] = this.tmpObsSeg.bx;
        this.spinePos[i1 + 1] = this.tmpObsSeg.by;
        this.spinePos[i1 + 2] = this.tmpObsSeg.bz;
        this.recordSpineContact(
          i + 1,
          this.tmpObsSeg.nx,
          this.tmpObsSeg.ny,
          this.tmpObsSeg.nz,
          Boolean(this.tmpObsSeg.softContact),
        );
      }
    }
  }

  public isInitialized(): boolean {
    return this.initialized;
  }

  public getTotalLengthMeters(): number {
    return (this.spineNodeCount - 1) * this.cordSegmentLength;
  }

  public setFreeFallMode(enabled: boolean): void {
    this.freeFallMode = enabled;
  }

  public setColorPalette(palette: readonly string[]): void {
    const safe = palette.length > 0 ? [...palette] : [...this.config.colorPalette];
    this.config = {
      ...this.config,
      colorPalette: safe,
    };
    const count = safe.length;
    for (let i = 0; i < this.ribbons.length; i++) {
      this.ribbons[i].colorIndex = count <= 1 ? 0 : i % count;
    }
    this.renderDirty = true;
  }

  public allocateFromConfig(config: TailConfig): void {
    this.config = config;
    this.spineNodeCount = Math.max(4, config.cordSegments + 1);
    this.cordSegmentLength = config.tailLength / (this.spineNodeCount - 1);
    this.ribbonNodeCount = Math.max(4, config.ribbonSegments + 1);
    this.ribbonCount = Math.max(2, config.ribbonCount);

    this.spinePos = new Float32Array(this.spineNodeCount * 3);
    this.spinePreStepPos = new Float32Array(this.spineNodeCount * 3);
    this.spinePrev = new Float32Array(this.spineNodeCount * 3);
    this.spineGroundCache = new Float32Array(this.spineNodeCount);
    this.spineGroundX = new Float32Array(this.spineNodeCount);
    this.spineGroundZ = new Float32Array(this.spineNodeCount);
    this.spineGroundValid = new Uint8Array(this.spineNodeCount);
    this.spineContactMask = new Uint8Array(this.spineNodeCount);
    this.spineContactNorm = new Float32Array(this.spineNodeCount * 3);
    this.spineSoftMask = new Uint8Array(this.spineNodeCount);
    this.ribbonContactMask = new Uint8Array(this.ribbonNodeCount);
    this.ribbonContactNorm = new Float32Array(this.ribbonNodeCount * 3);
    this.ribbonSoftMask = new Uint8Array(this.ribbonNodeCount);
    this.ribbons = [];

    const rng = createSeededRng(config.randomSeed);
    const uStart = Math.max(0.01, Math.min(0.25, config.ribbonAttachmentStart));
    const uEnd = Math.max(uStart + 0.1, Math.min(0.995, config.ribbonAttachmentEnd));
    const uSpan = uEnd - uStart;
    const baseStepU = uSpan / Math.max(1, this.ribbonCount - 1);

    for (let r = 0; r < this.ribbonCount; r++) {
      const baseU = this.ribbonCount === 1 ? (uStart + uEnd) * 0.5 : uStart + r * baseStepU;
      const jitterU =
        r === 0 || r === this.ribbonCount - 1
          ? 0
          : (rng() - 0.5) * 2 * baseStepU * config.ribbonSpacingJitter * 0.45;
      const cordU = Math.max(uStart, Math.min(uEnd, baseU + jitterU));
      const fNode = cordU * (this.spineNodeCount - 1);
      const anchorNode0 = Math.min(this.spineNodeCount - 2, Math.max(0, Math.floor(fNode)));
      const anchorNode1 = anchorNode0 + 1;
      const anchorAlpha = Math.max(0, Math.min(1, fNode - anchorNode0));

      const length =
        config.ribbonLengthMin + rng() * Math.max(0.01, config.ribbonLengthMax - config.ribbonLengthMin);
      const width =
        config.ribbonWidth * (1 + (rng() - 0.5) * 2 * config.ribbonWidthJitter);

      // Alterna lados (esquerda/direita) e adiciona progressão helicoidal suave ao redor da linha
      const sideSign = r % 2 === 0 ? 0 : Math.PI;
      const radialAngle = sideSign + r * 0.37 + (rng() - 0.5) * 0.55;

      this.ribbons.push({
        anchorNode0,
        anchorNode1,
        anchorAlpha,
        cordU,
        length,
        width: Math.max(0.005, width),
        radialAngle,
        massScale: 0.86 + rng() * 0.28,
        dragScale: 0.88 + rng() * 0.26,
        bendStiffness: config.bendStiffnessRibbon * (0.75 + rng() * 0.5),
        naturalTwist: (rng() - 0.5) * Math.PI * 1.4,
        turbulenceOffset: rng() * 100.0,
        flutterFreqScale: 0.80 + rng() * 0.40,
        colorIndex: Math.floor(rng() * config.colorPalette.length),
        pos: new Float32Array(this.ribbonNodeCount * 3),
        prev: new Float32Array(this.ribbonNodeCount * 3),
      });
    }

    this.ribbonActiveMask = new Uint8Array(this.ribbonCount);
    this.ribbonActiveMask.fill(1);
    this.lastSimStride = 1;
    this.initialized = false;
    this.hasPrevAnchor = false;
    this.hasSmoothPin = false;
    this.hasSmoothPin2 = false;
    this.accumulator = 0;
    this.renderDirty = true;
  }

  public getRibbonAnchorUs(): number[] {
    const out: number[] = new Array(this.ribbons.length);
    for (let i = 0; i < this.ribbons.length; i++) {
      out[i] = this.ribbons[i].cordU;
    }
    return out;
  }

  public resetAt(anchorWorld: Vec3Like, initialDir: Vec3Like): void {
    const dirLen =
      Math.sqrt(
        initialDir.x * initialDir.x + initialDir.y * initialDir.y + initialDir.z * initialDir.z,
      ) || 1;
    const dx = initialDir.x / dirLen;
    const dy = Math.min(-0.18, (initialDir.y / dirLen) * 0.4 - 0.18);
    const dz = initialDir.z / dirLen;
    const nLen = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const ux = dx / nLen;
    const uy = dy / nLen;
    const uz = dz / nLen;

    for (let i = 0; i < this.spineNodeCount; i++) {
      const dist = i * this.cordSegmentLength;
      const sag = Math.min(1.6, i * 0.015) * (i / this.spineNodeCount);
      const x = anchorWorld.x + ux * dist;
      const y = Math.max(0.08, anchorWorld.y + uy * dist - sag);
      const z = anchorWorld.z + uz * dist;
      const p = i * 3;
      this.spinePos[p] = x;
      this.spinePos[p + 1] = y;
      this.spinePos[p + 2] = z;
      this.spinePrev[p] = x;
      this.spinePrev[p + 1] = y;
      this.spinePrev[p + 2] = z;
    }

    this.resetRibbonsAroundSpine(ux, uy, uz);
    this.prevAnchor.x = anchorWorld.x;
    this.prevAnchor.y = anchorWorld.y;
    this.prevAnchor.z = anchorWorld.z;
    this.hasPrevAnchor = true;
    this.hasSmoothPin = false;
    this.hasSmoothPin2 = false;
    this.spinePreStepPos.set(this.spinePos);
    this.spineGroundValid.fill(0);
    if (this.ribbonActiveMask.length !== this.ribbons.length) {
      this.ribbonActiveMask = new Uint8Array(this.ribbons.length);
    }
    this.ribbonActiveMask.fill(1);
    this.lastSimStride = 1;
    this.accumulator = 0;
    this.initialized = true;
    this.renderDirty = true;
  }

  public resetFromWorldSlice(slicePositions: Float32Array, nodeCount: number): void {
    const srcCount = Math.max(2, Math.min(Math.floor(slicePositions.length / 3), nodeCount));
    const maxSrc = srcCount - 1;
    const dstSpan = Math.max(1, this.spineNodeCount - 1);

    for (let i = 0; i < this.spineNodeCount; i++) {
      const u = (i / dstSpan) * maxSrc;
      const i0 = Math.min(maxSrc, Math.floor(u));
      const i1 = Math.min(maxSrc, i0 + 1);
      const a = u - i0;
      const p0 = i0 * 3;
      const p1 = i1 * 3;
      const x = slicePositions[p0] + (slicePositions[p1] - slicePositions[p0]) * a;
      const y = slicePositions[p0 + 1] + (slicePositions[p1 + 1] - slicePositions[p0 + 1]) * a;
      const z = slicePositions[p0 + 2] + (slicePositions[p1 + 2] - slicePositions[p0 + 2]) * a;
      const dst = i * 3;
      this.spinePos[dst] = x;
      this.spinePos[dst + 1] = y;
      this.spinePos[dst + 2] = z;
      this.spinePrev[dst] = x;
      this.spinePrev[dst + 1] = y;
      this.spinePrev[dst + 2] = z;
    }

    this.resetRibbonsAroundSpine(0, -1, 0);
    this.hasPrevAnchor = false;
    this.hasSmoothPin = false;
    this.hasSmoothPin2 = false;
    this.spinePreStepPos.set(this.spinePos);
    if (this.ribbonActiveMask.length !== this.ribbons.length) {
      this.ribbonActiveMask = new Uint8Array(this.ribbons.length);
    }
    this.ribbonActiveMask.fill(1);
    this.lastSimStride = 1;
    this.accumulator = 0;
    this.initialized = true;
    this.renderDirty = true;
  }

  public copyStateFrom(source: TailPhysics): void {
    if (!source.isInitialized()) return;
    const srcCount = source.spineNodeCount;
    if (srcCount < 2) return;

    const maxSrc = srcCount - 1;
    const dstSpan = Math.max(1, this.spineNodeCount - 1);
    for (let i = 0; i < this.spineNodeCount; i++) {
      const u = (i / dstSpan) * maxSrc;
      const i0 = Math.min(maxSrc, Math.floor(u));
      const i1 = Math.min(maxSrc, i0 + 1);
      const a = u - i0;
      const p0 = i0 * 3;
      const p1 = i1 * 3;
      const dst = i * 3;
      this.spinePos[dst] = source.spinePos[p0] + (source.spinePos[p1] - source.spinePos[p0]) * a;
      this.spinePos[dst + 1] =
        source.spinePos[p0 + 1] + (source.spinePos[p1 + 1] - source.spinePos[p0 + 1]) * a;
      this.spinePos[dst + 2] =
        source.spinePos[p0 + 2] + (source.spinePos[p1 + 2] - source.spinePos[p0 + 2]) * a;
      this.spinePrev[dst] =
        source.spinePrev[p0] + (source.spinePrev[p1] - source.spinePrev[p0]) * a;
      this.spinePrev[dst + 1] =
        source.spinePrev[p0 + 1] + (source.spinePrev[p1 + 1] - source.spinePrev[p0 + 1]) * a;
      this.spinePrev[dst + 2] =
        source.spinePrev[p0 + 2] + (source.spinePrev[p1 + 2] - source.spinePrev[p0 + 2]) * a;
    }

    if (this.ribbons.length === source.ribbons.length && this.ribbonNodeCount === source.ribbonNodeCount) {
      for (let r = 0; r < this.ribbons.length; r++) {
        this.ribbons[r].pos.set(source.ribbons[r].pos);
        this.ribbons[r].prev.set(source.ribbons[r].prev);
      }
    } else {
      this.resetRibbonsAroundSpine(0, -0.7, 0.7);
    }

    this.prevAnchor.x = this.spinePos[0];
    this.prevAnchor.y = this.spinePos[1];
    this.prevAnchor.z = this.spinePos[2];
    this.hasPrevAnchor = true;
    this.spinePreStepPos.set(this.spinePos);
    this.spineGroundValid.fill(0);
    if (this.ribbonActiveMask.length !== this.ribbons.length) {
      this.ribbonActiveMask = new Uint8Array(this.ribbons.length);
    }
    this.ribbonActiveMask.fill(1);
    this.lastSimStride = 1;
    this.initialized = true;
    this.renderDirty = true;
  }

  /**
   * Initializes this TailPhysics directly from an extracted slice piece,
   * preserving real ribbon geometry, palette indices, and Verlet velocities.
   */
  public initFromExtractedPiece(piece: DetachedTailPieceData): void {
    this.spineNodeCount = Math.max(4, piece.spineNodeCount);
    this.cordSegmentLength = Math.max(0.05, piece.meters / (this.spineNodeCount - 1));
    this.ribbonNodeCount = Math.max(4, piece.ribbonNodeCount);
    this.ribbonCount = Math.max(2, piece.ribbons.length);

    this.spinePos = new Float32Array(piece.spinePos);
    this.spinePreStepPos = new Float32Array(piece.spinePos);
    this.spinePrev = new Float32Array(piece.spinePrev);
    this.spineGroundCache = new Float32Array(this.spineNodeCount);
    this.spineGroundX = new Float32Array(this.spineNodeCount);
    this.spineGroundZ = new Float32Array(this.spineNodeCount);
    this.spineGroundValid = new Uint8Array(this.spineNodeCount);
    this.spineContactMask = new Uint8Array(this.spineNodeCount);
    this.spineContactNorm = new Float32Array(this.spineNodeCount * 3);
    this.spineSoftMask = new Uint8Array(this.spineNodeCount);
    this.ribbonContactMask = new Uint8Array(this.ribbonNodeCount);
    this.ribbonContactNorm = new Float32Array(this.ribbonNodeCount * 3);
    this.ribbonSoftMask = new Uint8Array(this.ribbonNodeCount);

    this.ribbons = piece.ribbons.map((rb) => ({
      ...rb,
      pos: new Float32Array(rb.pos),
      prev: new Float32Array(rb.prev),
    }));

    this.config = {
      ...this.config,
      tailLength: piece.meters,
      cordSegments: this.spineNodeCount - 1,
      ribbonCount: this.ribbons.length,
      ribbonSegments: this.ribbonNodeCount - 1,
    };

    this.ribbonActiveMask = new Uint8Array(this.ribbonCount);
    this.ribbonActiveMask.fill(1);
    this.lastSimStride = 1;
    this.freeFallMode = true;
    this.hasPrevAnchor = false;
    this.hasSmoothPin = false;
    this.hasSmoothPin2 = false;
    this.accumulator = 0;
    this.initialized = true;
    this.renderDirty = true;
  }

  private sampleVec3Array(
    arr: Float32Array,
    nodeCount: number,
    u: number,
  ): { x: number; y: number; z: number } {
    const maxSpan = Math.max(1, nodeCount - 1);
    const f = Math.max(0, Math.min(1, u)) * maxSpan;
    const i0 = Math.min(maxSpan, Math.floor(f));
    const i1 = Math.min(maxSpan, i0 + 1);
    const t = f - i0;
    const p0 = i0 * 3;
    const p1 = i1 * 3;
    return {
      x: arr[p0] + (arr[p1] - arr[p0]) * t,
      y: arr[p0 + 1] + (arr[p1 + 1] - arr[p0 + 1]) * t,
      z: arr[p0 + 2] + (arr[p1 + 2] - arr[p0 + 2]) * t,
    };
  }

  private extractSlicePiece(
    oldPos: Float32Array,
    oldPrev: Float32Array,
    oldCount: number,
    oldRibbons: readonly RibbonParticleChain[],
    oldRibbonNodeCount: number,
    oldTotalMeters: number,
    uStart: number,
    uEnd: number,
    sepVel: Vec3Like,
    explicitMeters?: number,
  ): DetachedTailPieceData {
    const spanU = Math.max(1e-4, uEnd - uStart);
    const pieceMeters =
      explicitMeters !== undefined && Number.isFinite(explicitMeters)
        ? Math.max(0.25, explicitMeters)
        : Math.max(0.25, oldTotalMeters * spanU);
    const dstCount = Math.max(4, Math.min(22, Math.round(pieceMeters / 0.28) + 1));
    const dstPos = new Float32Array(dstCount * 3);
    const dstPrev = new Float32Array(dstCount * 3);
    const fixedDt = this.config.fixedTimeStep;

    for (let i = 0; i < dstCount; i++) {
      const localU = i / (dstCount - 1);
      const srcU = uStart + localU * spanU;
      const p = this.sampleVec3Array(oldPos, oldCount, srcU);
      const pv = this.sampleVec3Array(oldPrev, oldCount, srcU);
      const dst = i * 3;
      dstPos[dst] = p.x;
      dstPos[dst + 1] = p.y;
      dstPos[dst + 2] = p.z;
      dstPrev[dst] = pv.x - sepVel.x * fixedDt;
      dstPrev[dst + 1] = pv.y - sepVel.y * fixedDt;
      dstPrev[dst + 2] = pv.z - sepVel.z * fixedDt;
    }

    const extractedRibbons: RibbonParticleChain[] = [];
    for (let r = 0; r < oldRibbons.length; r++) {
      const rb = oldRibbons[r];
      if (rb.cordU < uStart - 1e-4 || rb.cordU > uEnd + 1e-4) continue;
      const localCordU = Math.max(0.02, Math.min(0.985, (rb.cordU - uStart) / spanU));
      const fNode = localCordU * (dstCount - 1);
      const anchorNode0 = Math.min(dstCount - 2, Math.max(0, Math.floor(fNode)));
      const anchorNode1 = Math.min(dstCount - 1, anchorNode0 + 1);
      const anchorAlpha = Math.max(0, Math.min(1, fNode - anchorNode0));
      const posCopy = new Float32Array(rb.pos);
      const prevCopy = new Float32Array(rb.prev);
      for (let k = 0; k < oldRibbonNodeCount; k++) {
        const kIdx = k * 3;
        prevCopy[kIdx] -= sepVel.x * fixedDt;
        prevCopy[kIdx + 1] -= sepVel.y * fixedDt;
        prevCopy[kIdx + 2] -= sepVel.z * fixedDt;
      }
      extractedRibbons.push({
        ...rb,
        anchorNode0,
        anchorNode1,
        anchorAlpha,
        cordU: localCordU,
        pos: posCopy,
        prev: prevCopy,
      });
    }

    // Ensure renderer always has at least 2 ribbons even on a tiny end piece
    if (extractedRibbons.length < 2 && oldRibbons.length > 0) {
      const need = 2 - extractedRibbons.length;
      for (let m = 0; m < need; m++) {
        const srcRb = oldRibbons[Math.min(oldRibbons.length - 1, m)];
        const localCordU = m === 0 ? 0.25 : 0.75;
        const fNode = localCordU * (dstCount - 1);
        const anchorNode0 = Math.min(dstCount - 2, Math.max(0, Math.floor(fNode)));
        const anchorNode1 = Math.min(dstCount - 1, anchorNode0 + 1);
        const anchorAlpha = Math.max(0, Math.min(1, fNode - anchorNode0));
        const anchorPt = this.sampleVec3Array(dstPos, dstCount, localCordU);
        const posArr = new Float32Array(oldRibbonNodeCount * 3);
        const prevArr = new Float32Array(oldRibbonNodeCount * 3);
        const subLen = srcRb.length / Math.max(1, oldRibbonNodeCount - 1);
        for (let k = 0; k < oldRibbonNodeCount; k++) {
          const kIdx = k * 3;
          const px = anchorPt.x + (m === 0 ? 0.08 : -0.08) * k * subLen;
          const py = anchorPt.y - k * subLen * 0.9;
          const pz = anchorPt.z;
          posArr[kIdx] = px;
          posArr[kIdx + 1] = py;
          posArr[kIdx + 2] = pz;
          prevArr[kIdx] = px - sepVel.x * fixedDt;
          prevArr[kIdx + 1] = py - sepVel.y * fixedDt;
          prevArr[kIdx + 2] = pz - sepVel.z * fixedDt;
        }
        extractedRibbons.push({
          ...srcRb,
          anchorNode0,
          anchorNode1,
          anchorAlpha,
          cordU: localCordU,
          pos: posArr,
          prev: prevArr,
        });
      }
    }

    return {
      meters: pieceMeters,
      spinePos: dstPos,
      spinePrev: dstPrev,
      spineNodeCount: dstCount,
      ribbonNodeCount: oldRibbonNodeCount,
      ribbons: extractedRibbons,
    };
  }

  private applyKeptSlicePreserveRibbons(
    oldPos: Float32Array,
    oldPrev: Float32Array,
    oldCount: number,
    oldRibbons: readonly RibbonParticleChain[],
    cutU: number,
    keptMeters: number,
    rebuildForConfig: (keptMeters: number) => TailConfig,
  ): void {
    const nextCfg = rebuildForConfig(keptMeters);
    this.config = nextCfg;
    this.spineNodeCount = Math.max(4, nextCfg.cordSegments + 1);
    this.cordSegmentLength = keptMeters / (this.spineNodeCount - 1);
    this.ribbonNodeCount = Math.max(4, nextCfg.ribbonSegments + 1);

    this.spinePos = new Float32Array(this.spineNodeCount * 3);
    this.spinePreStepPos = new Float32Array(this.spineNodeCount * 3);
    this.spinePrev = new Float32Array(this.spineNodeCount * 3);
    this.spineGroundCache = new Float32Array(this.spineNodeCount);
    this.spineGroundX = new Float32Array(this.spineNodeCount);
    this.spineGroundZ = new Float32Array(this.spineNodeCount);
    this.spineGroundValid = new Uint8Array(this.spineNodeCount);
    this.spineContactMask = new Uint8Array(this.spineNodeCount);
    this.spineContactNorm = new Float32Array(this.spineNodeCount * 3);
    this.spineSoftMask = new Uint8Array(this.spineNodeCount);
    this.ribbonContactMask = new Uint8Array(this.ribbonNodeCount);
    this.ribbonContactNorm = new Float32Array(this.ribbonNodeCount * 3);
    this.ribbonSoftMask = new Uint8Array(this.ribbonNodeCount);

    for (let i = 0; i < this.spineNodeCount; i++) {
      const localU = i / Math.max(1, this.spineNodeCount - 1);
      const srcU = localU * cutU;
      const p = this.sampleVec3Array(oldPos, oldCount, srcU);
      const pv = this.sampleVec3Array(oldPrev, oldCount, srcU);
      const dst = i * 3;
      this.spinePos[dst] = p.x;
      this.spinePos[dst + 1] = p.y;
      this.spinePos[dst + 2] = p.z;
      this.spinePrev[dst] = pv.x;
      this.spinePrev[dst + 1] = pv.y;
      this.spinePrev[dst + 2] = pv.z;
    }

    const keptRibbons: RibbonParticleChain[] = [];
    for (let r = 0; r < oldRibbons.length; r++) {
      const rb = oldRibbons[r];
      if (rb.cordU > cutU + 1e-4) continue;
      const localU = Math.max(0.015, Math.min(0.985, rb.cordU / Math.max(1e-4, cutU)));
      const fNode = localU * (this.spineNodeCount - 1);
      const anchorNode0 = Math.min(this.spineNodeCount - 2, Math.max(0, Math.floor(fNode)));
      const anchorNode1 = Math.min(this.spineNodeCount - 1, anchorNode0 + 1);
      const anchorAlpha = Math.max(0, Math.min(1, fNode - anchorNode0));
      keptRibbons.push({
        ...rb,
        anchorNode0,
        anchorNode1,
        anchorAlpha,
        cordU: localU,
        pos: new Float32Array(rb.pos),
        prev: new Float32Array(rb.prev),
      });
    }

    if (keptRibbons.length >= 2) {
      this.ribbons = keptRibbons;
      this.ribbonCount = keptRibbons.length;
      this.config = {
        ...this.config,
        tailLength: keptMeters,
        ribbonCount: keptRibbons.length,
      };
    } else {
      // Fallback for tiny remaining nub: preserve spine positions & build minimal ribbons
      const savedPos = new Float32Array(this.spinePos);
      const savedPrev = new Float32Array(this.spinePrev);
      this.allocateFromConfig(nextCfg);
      this.spinePos.set(savedPos);
      this.spinePrev.set(savedPrev);
      this.resetRibbonsAroundSpine(0, -0.75, 0.65);
    }

    this.prevAnchor.x = this.spinePos[0];
    this.prevAnchor.y = this.spinePos[1];
    this.prevAnchor.z = this.spinePos[2];
    this.hasPrevAnchor = true;
    this.hasSmoothPin = false;
    this.hasSmoothPin2 = false;
    this.spinePreStepPos.set(this.spinePos);
    this.spineGroundValid.fill(0);
    this.ribbonActiveMask = new Uint8Array(this.ribbons.length);
    this.ribbonActiveMask.fill(1);
    this.lastSimStride = 1;
    this.initialized = true;
    this.renderDirty = true;
  }

  public splitAtParam(paramU: number, rebuildForConfig: (keptMeters: number) => TailConfig): TailSplitResult | null {
    if (!this.initialized || this.spineNodeCount < 4) return null;
    const totalMeters = this.getTotalLengthMeters();
    if (totalMeters < 1.1) return null;

    const clampedU = Math.max(0.04, Math.min(0.985, paramU));
    const splitIdx = Math.max(
      2,
      Math.min(this.spineNodeCount - 2, Math.round(clampedU * (this.spineNodeCount - 1))),
    );
    const actualCutU = splitIdx / (this.spineNodeCount - 1);
    this.lastCutParamU = actualCutU;
    this.lastCutMeters = Math.max(0.55, splitIdx * this.cordSegmentLength);
    this.cutCount += 1;

    const oldPos = new Float32Array(this.spinePos);
    const oldPrev = new Float32Array(this.spinePrev);
    const oldCount = this.spineNodeCount;
    const oldSegLen = this.cordSegmentLength;
    const oldRibbons = this.ribbons;

    const severedCount = oldCount - splitIdx;
    const severedSpineSlice = new Float32Array(severedCount * 3);
    for (let i = 0; i < severedCount; i++) {
      const s = (splitIdx + i) * 3;
      severedSpineSlice[i * 3] = oldPos[s];
      severedSpineSlice[i * 3 + 1] = oldPos[s + 1];
      severedSpineSlice[i * 3 + 2] = oldPos[s + 2];
    }

    const keptMeters = Math.max(0.55, splitIdx * oldSegLen);
    const severedMeters = Math.max(0.55, (severedCount - 1) * oldSegLen);

    this.applyKeptSlicePreserveRibbons(
      oldPos,
      oldPrev,
      oldCount,
      oldRibbons,
      actualCutU,
      keptMeters,
      rebuildForConfig,
    );

    return {
      keptMeters,
      severedMeters,
      severedSpineSlice,
      severedNodeCount: severedCount,
    };
  }

  /**
   * Slices the rabiola at the real contact parameter `paramU` and subdivides the severed
   * outer portion into multiple natural individual pieces that preserve colors, ribbons,
   * and Verlet velocities, receiving distinct separation impulses.
   */
  public splitAtParamIntoPieces(
    paramU: number,
    rebuildForConfig: (keptMeters: number) => TailConfig,
    shearDir?: Vec3Like | null,
    seedOffset = 0,
  ): TailMultiSplitResult | null {
    if (!this.initialized || this.spineNodeCount < 4) return null;
    const totalMeters = this.getTotalLengthMeters();
    if (totalMeters < 0.45) return null;

    const oldPos = new Float32Array(this.spinePos);
    const oldPrev = new Float32Array(this.spinePrev);
    const oldCount = this.spineNodeCount;
    const oldRibbons = this.ribbons;
    const oldRibbonNodeCount = this.ribbonNodeCount;

    const rng = createSeededRng((this.config.randomSeed ^ (seedOffset * 7919)) + 1337);
    const sxRaw = shearDir?.x ?? 0.7;
    const szRaw = shearDir?.z ?? 0.7;
    const sLen = Math.sqrt(sxRaw * sxRaw + szRaw * szRaw) || 1;
    const dirX = sxRaw / sLen;
    const dirZ = szRaw / sLen;
    const perpX = -dirZ;
    const perpZ = dirX;

    if (this.freeFallMode) {
      if (totalMeters < 0.85) return null;
      const cutU = clampFinite(paramU, 0.16, 0.84, 0.5);
      const fracs = [cutU, 1.0 - cutU];
      const pieces: DetachedTailPieceData[] = [];
      let uCursor = 0;

      for (let p = 0; p < 2; p++) {
        const frac = fracs[p];
        const uNext = p === 0 ? cutU : 1.0;
        const exactPieceMeters = totalMeters * frac;
        const dirSign = p === 0 ? -1 : 1;
        const sideSign = p % 2 === 0 ? 1 : -1;
        const scatterScale = 0.85 + p * 0.35 + rng() * 0.35;
        const sepVel: Vec3Like = {
          x: dirX * (0.45 * dirSign) + perpX * sideSign * scatterScale,
          y: -0.35 - p * 0.22 + (rng() - 0.5) * 0.35,
          z: dirZ * (0.45 * dirSign) + perpZ * sideSign * scatterScale,
        };
        pieces.push(
          this.extractSlicePiece(
            oldPos,
            oldPrev,
            oldCount,
            oldRibbons,
            oldRibbonNodeCount,
            totalMeters,
            uCursor,
            uNext,
            sepVel,
            exactPieceMeters,
          ),
        );
        uCursor = uNext;
      }

      this.initialized = false;
      this.ribbons = [];
      this.ribbonCount = 0;

      return {
        keptMeters: 0,
        severedMeters: totalMeters,
        pieces,
      };
    }

    const rawCutU = clampFinite(paramU, 0.03, 0.985, 0.5);
    const candidateKeptMeters = totalMeters * rawCutU;
    const fullDetach = candidateKeptMeters < 0.45 || rawCutU <= 0.05 || totalMeters < 0.85;
    const cutU = fullDetach ? 0.0 : Math.min(0.985, candidateKeptMeters / totalMeters);

    const keptMeters = fullDetach
      ? 0
      : Math.min(totalMeters - 0.12, Math.max(0.45, totalMeters * cutU));
    const severedMeters = Math.max(0, totalMeters - keptMeters);
    this.lastCutParamU = cutU;
    this.lastCutMeters = keptMeters;
    this.cutCount += 1;

    // Real picotado drops 1 whole outer segment while the remaining half stays attached to the kite
    const sepVel: Vec3Like = {
      x: dirX * 0.55 + perpX * (0.95 + rng() * 0.35),
      y: -0.45 + (rng() - 0.5) * 0.25,
      z: dirZ * 0.55 + perpZ * (0.95 + rng() * 0.35),
    };
    const pieces: DetachedTailPieceData[] = [
      this.extractSlicePiece(
        oldPos,
        oldPrev,
        oldCount,
        oldRibbons,
        oldRibbonNodeCount,
        totalMeters,
        cutU,
        1.0,
        sepVel,
        severedMeters,
      ),
    ];

    if (fullDetach) {
      this.initialized = false;
      this.ribbons = [];
      this.ribbonCount = 0;
    } else {
      this.applyKeptSlicePreserveRibbons(
        oldPos,
        oldPrev,
        oldCount,
        oldRibbons,
        cutU,
        keptMeters,
        rebuildForConfig,
      );
    }

    return {
      keptMeters,
      severedMeters,
      pieces,
    };
  }

  private resetRibbonsAroundSpine(flowX: number, flowY: number, flowZ: number): void {
    const fLen = Math.sqrt(flowX * flowX + flowY * flowY + flowZ * flowZ) || 1;
    const ux = flowX / fLen;
    const uy = flowY / fLen;
    const uz = flowZ / fLen;

    for (let r = 0; r < this.ribbons.length; r++) {
      const rb = this.ribbons[r];
      const p0 = rb.anchorNode0 * 3;
      const p1 = rb.anchorNode1 * 3;
      const a = rb.anchorAlpha;
      const ax = this.spinePos[p0] + (this.spinePos[p1] - this.spinePos[p0]) * a;
      const ay = this.spinePos[p0 + 1] + (this.spinePos[p1 + 1] - this.spinePos[p0 + 1]) * a;
      const az = this.spinePos[p0 + 2] + (this.spinePos[p1 + 2] - this.spinePos[p0 + 2]) * a;

      const tanX = this.spinePos[p1] - this.spinePos[p0];
      const tanY = this.spinePos[p1 + 1] - this.spinePos[p0 + 1];
      const tanZ = this.spinePos[p1 + 2] - this.spinePos[p0 + 2];
      this.computeRadialOutDir(tanX, tanY, tanZ, rb.radialAngle);
      const nx = this.tmpRadial.nx;
      const ny = this.tmpRadial.ny;
      const nz = this.tmpRadial.nz;

      const subLen = rb.length / (this.ribbonNodeCount - 1);
      for (let k = 0; k < this.ribbonNodeCount; k++) {
        const d = k * subLen;
        const spread = k === 0 ? 0 : 0.16;
        const dirX = ux + nx * spread;
        const dirY = uy - 0.32 + ny * spread;
        const dirZ = uz + nz * spread;
        const dLen = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ) || 1;
        const px = ax + (dirX / dLen) * d;
        const py = ay + (dirY / dLen) * d;
        const pz = az + (dirZ / dLen) * d;
        const idx = k * 3;
        rb.pos[idx] = px;
        rb.pos[idx + 1] = py;
        rb.pos[idx + 2] = pz;
        rb.prev[idx] = px;
        rb.prev[idx + 1] = py;
        rb.prev[idx + 2] = pz;
      }
    }
  }

  private computeRadialOutDir(
    tx: number,
    ty: number,
    tz: number,
    radialAngle: number,
  ): void {
    const tLen = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;
    const uz = tz / tLen;

    let px = 1 - Math.abs(ux) * 0.4;
    let py = 0.15;
    let pz = 0.2;
    if (Math.abs(ux * px + uy * py + uz * pz) > 0.85) {
      px = 0.2;
      py = 0.15;
      pz = 1;
    }
    const dot = px * ux + py * uy + pz * uz;
    px -= ux * dot;
    py -= uy * dot;
    pz -= uz * dot;
    const pLen = Math.sqrt(px * px + py * py + pz * pz) || 1;
    px /= pLen;
    py /= pLen;
    pz /= pLen;

    const bx = uy * pz - uz * py;
    const by = uz * px - ux * pz;
    const bz = ux * py - uy * px;

    const c = Math.cos(radialAngle);
    const s = Math.sin(radialAngle);
    this.tmpRadial.nx = px * c + bx * s;
    this.tmpRadial.ny = py * c + by * s;
    this.tmpRadial.nz = pz * c + bz * s;
  }

  private prepareWindFrame(t: number, baseWind: Vec3Like): void {
    const inf = this.config.windInfluence;
    const wx = baseWind.x * inf;
    const wy = baseWind.y * inf * 0.38;
    const wz = baseWind.z * inf;
    const wMag = Math.sqrt(wx * wx + wy * wy + wz * wz);
    const wDirX = wMag > 0.05 ? wx / wMag : 0;
    const wDirZ = wMag > 0.05 ? wz / wMag : 1;

    this.frameWindWx = wx;
    this.frameWindWy = wy;
    this.frameWindWz = wz;
    this.frameWindDirX = wDirX;
    this.frameWindDirZ = wDirZ;
    this.frameWindAdvSpeedA = t * (3.1 + wMag * 0.42);
    this.frameWindAdvSpeedB = t * 2.45;
    const calmNorm = Math.min(1, wMag / 2.2);
    const calmFade = calmNorm * calmNorm * (3 - 2 * calmNorm);
    this.frameWindGustAmp = this.config.gustStrength * (0.45 * calmFade + wMag * 0.18);
    this.frameWindTurbScale = this.config.turbulenceScale;
    this.frameWindTurbAmp = this.frameWindTurbScale * (0.38 * calmFade + wMag * 0.16);
    this.frameWindT47 = t * 4.7;
    this.frameWindT31 = t * 3.1;
    this.frameWindT41 = t * 4.1;
    this.frameWindT44 = t * 4.4;
  }

  /**
   * Avalia vento local em (x, y, z, t) somando ao vento global da pipa
   * rajadas coerentes que viajam ao longo do escoamento e turbulência espacial 3D.
   */
  private evaluateLocalWind(
    x: number,
    y: number,
    z: number,
    distFromAnchor: number,
    kiteWakeStrength: number,
    ribbonPhaseOffset: number,
    out: Vec3Like,
  ): void {
    const wDirX = this.frameWindDirX;
    const wDirZ = this.frameWindDirZ;

    // Coordenadas advectadas pelo vento para rajadas coerentes que correm pela rabiola
    const flowCoord = x * wDirX + z * wDirZ;
    const advectedA = flowCoord * 0.55 - this.frameWindAdvSpeedA;
    const advectedB = (x * -wDirZ + z * wDirX) * 0.85 + y * 0.48 - this.frameWindAdvSpeedB;

    const gustAmp = this.frameWindGustAmp;
    const gustWave1 = Math.sin(advectedA + y * 0.25);
    const gustWave2 = Math.cos(advectedB * 1.17 + advectedA * 0.43);

    // Turbulência fina espacial (sem loop repetitivo por nó: depende de posição 3D real)
    const turbScale = this.frameWindTurbScale;
    const turbAmp = this.frameWindTurbAmp;
    const tx =
      Math.sin(x * 1.7 + y * 2.3 - this.frameWindT47 + ribbonPhaseOffset) *
      Math.cos(z * 1.4 + this.frameWindT31 + ribbonPhaseOffset * 0.5);
    const ty =
      Math.sin(z * 2.1 - x * 1.3 + this.frameWindT41 + ribbonPhaseOffset * 0.7) * 0.75;
    const tz =
      Math.cos(x * 1.9 + z * 1.6 - this.frameWindT44 - ribbonPhaseOffset * 0.35);

    // Esteira turbulenta logo atrás da pipa (vórtices gerados pela seda/puxão)
    const wakeFalloff = Math.exp(-distFromAnchor * 0.55);
    const wakeAmp = kiteWakeStrength * wakeFalloff * turbScale;

    out.x = this.frameWindWx + (-wDirZ * gustWave1 * gustAmp) + tx * (turbAmp + wakeAmp);
    out.y = this.frameWindWy + gustWave2 * gustAmp * 0.55 + ty * (turbAmp * 0.8 + wakeAmp * 0.75);
    out.z = this.frameWindWz + (wDirX * gustWave1 * gustAmp * 0.85) + tz * (turbAmp + wakeAmp);
  }

  private seedSkippedRibbons(simStride: number): void {
    const count = this.ribbons.length;
    if (count === 0) return;
    if (this.ribbonActiveMask.length !== count) {
      this.ribbonActiveMask = new Uint8Array(count);
      this.ribbonActiveMask.fill(1);
      return;
    }

    const rNodes = this.ribbonNodeCount;
    for (let r = 0; r < count; r += simStride) {
      if (this.ribbonActiveMask[r] === 1) continue;
      // Find nearest active neighbor ribbon to copy current realistic wind pose & velocity
      let srcIdx = -1;
      for (let off = 1; off < count; off++) {
        if (r - off >= 0 && this.ribbonActiveMask[r - off] === 1) {
          srcIdx = r - off;
          break;
        }
        if (r + off < count && this.ribbonActiveMask[r + off] === 1) {
          srcIdx = r + off;
          break;
        }
      }
      const rb = this.ribbons[r];
      const p0 = rb.anchorNode0 * 3;
      const p1 = rb.anchorNode1 * 3;
      const a = rb.anchorAlpha;
      const ax = this.spinePos[p0] + (this.spinePos[p1] - this.spinePos[p0]) * a;
      const ay = this.spinePos[p0 + 1] + (this.spinePos[p1 + 1] - this.spinePos[p0 + 1]) * a;
      const az = this.spinePos[p0 + 2] + (this.spinePos[p1 + 2] - this.spinePos[p0 + 2]) * a;

      if (srcIdx >= 0) {
        const src = this.ribbons[srcIdx];
        const sx = src.pos[0];
        const sy = src.pos[1];
        const sz = src.pos[2];
        const lenScale = rb.length / Math.max(0.05, src.length);
        rb.pos[0] = ax;
        rb.pos[1] = ay;
        rb.pos[2] = az;
        rb.prev[0] = ax;
        rb.prev[1] = ay;
        rb.prev[2] = az;
        for (let k = 1; k < rNodes; k++) {
          const kIdx = k * 3;
          const dx = (src.pos[kIdx] - sx) * lenScale;
          const dy = (src.pos[kIdx + 1] - sy) * lenScale;
          const dz = (src.pos[kIdx + 2] - sz) * lenScale;
          const pdx = (src.prev[kIdx] - src.prev[0]) * lenScale;
          const pdy = (src.prev[kIdx + 1] - src.prev[1]) * lenScale;
          const pdz = (src.prev[kIdx + 2] - src.prev[2]) * lenScale;
          rb.pos[kIdx] = ax + dx;
          rb.pos[kIdx + 1] = ay + dy;
          rb.pos[kIdx + 2] = az + dz;
          rb.prev[kIdx] = ax + pdx;
          rb.prev[kIdx + 1] = ay + pdy;
          rb.prev[kIdx + 2] = az + pdz;
        }
      }
      this.ribbonActiveMask[r] = 1;
      this.renderDirty = true;
    }
  }

  /**
   * Avança toda a física da rabiola (linha central + fitinhas individuais)
   * usando acumulador de passo fixo (`fixedTimeStep`) e LOD adaptativo por distância e zoom.
   */
  public step(
    rawDt: number,
    kiteState: TailKiteState,
    wind: Vec3Like,
    groundHeightFn: (x: number, z: number) => number,
    snagPin?: TailSnagPin | readonly TailSnagPin[] | null,
    cameraPos?: Vec3Like | null,
  ): number {
    this.lastSubStepCount = 0;
    const dt = Math.max(0, Math.min(rawDt, this.config.maxFrameDt));
    if (dt <= 0) return 0;

    if (!this.initialized) {
      this.resetAt(kiteState.tailAnchorWorld, {
        x: wind.x,
        y: wind.y - 0.25,
        z: wind.z,
      });
    }

    if (!this.hasPrevAnchor) {
      this.prevAnchor.x = kiteState.tailAnchorWorld.x;
      this.prevAnchor.y = kiteState.tailAnchorWorld.y;
      this.prevAnchor.z = kiteState.tailAnchorWorld.z;
      this.hasPrevAnchor = true;
    }

    if (!this.spinePreStepPos || this.spinePreStepPos.length !== this.spinePos.length) {
      this.spinePreStepPos = new Float32Array(this.spinePos.length);
    }
    this.spinePreStepPos.set(this.spinePos);

    const cfg = this.config;
    const isBotProfile = cfg.performanceProfile === 'bot';
    const botBudget = isBotProfile ? getBotTailIterationBudget() : null;
    const hasActiveSnag = Boolean(
      Array.isArray(snagPin) ? snagPin[0] : snagPin,
    );

    let fixedDt = botBudget
      ? Math.max(cfg.fixedTimeStep, botBudget.botFixedStep)
      : cfg.fixedTimeStep;
    let maxSubSteps = botBudget
      ? Math.min(cfg.maxSubStepsPerFrame, botBudget.botSubSteps)
      : cfg.maxSubStepsPerFrame;
    let cordIters = botBudget
      ? Math.min(cfg.constraintIterations, botBudget.botCordIters)
      : cfg.constraintIterations;
    let rbIterations = isBotProfile
      ? Math.max(1, Math.min(botBudget!.botRibbonIters, Math.ceil(cordIters * 0.5)))
      : Math.max(2, Math.min(4, Math.ceil(cordIters * 0.5)));
    let simStride = 1;
    let farSimplify = false;

    if (cameraPos && !this.freeFallMode && !hasActiveSnag && this.spineNodeCount >= 2) {
      const midIdx = Math.floor(this.spineNodeCount * 0.35) * 3;
      const cdx = this.spinePos[midIdx] - cameraPos.x;
      const cdy = this.spinePos[midIdx + 1] - cameraPos.y;
      const cdz = this.spinePos[midIdx + 2] - cameraPos.z;
      const camDist = Math.sqrt(cdx * cdx + cdy * cdy + cdz * cdz);
      computeTailLodProfile(
        camDist,
        getSharedTailCameraZoom(),
        cfg,
        this.ribbons.length,
        this.tmpLodProfile,
      );
      const effDist = this.tmpLodProfile.effDist;
      const lodNear = this.tmpLodProfile.lodNear;
      const lodMid = this.tmpLodProfile.lodMid;
      const lodFar = this.tmpLodProfile.lodFar;

      if (effDist > lodFar) {
        // Tier 3: Pipa distante ou muito alta (preserva silhueta, vento e movimento natural)
        farSimplify = true;
        simStride = this.frameSpineHadContact ? 1 : this.tmpLodProfile.ribbonStride;
        fixedDt = isBotProfile
          ? effDist > lodFar * 1.35
            ? 1 / 35
            : Math.max(cfg.fixedTimeStep, botBudget!.botFixedStep)
          : effDist > lodFar * 1.4
          ? 1 / 48
          : 1 / 60;
        maxSubSteps = isBotProfile ? 2 : 3;
        cordIters = isBotProfile
          ? Math.min(cfg.constraintIterations, 2)
          : Math.min(cfg.constraintIterations, effDist > 160 ? 2 : 3);
        rbIterations = 1;
      } else if (effDist > lodNear) {
        // Tier 2: Média distância
        const inUpperMid = effDist > lodMid;
        farSimplify = isBotProfile && botBudget ? effDist > botBudget.farDistM : inUpperMid;
        if (inUpperMid && !this.frameSpineHadContact) {
          simStride = this.tmpLodProfile.ribbonStride;
        }
        if (!isBotProfile) {
          const intense = Boolean(kiteState.isPulling || kiteState.desbiqueActive);
          fixedDt = Math.max(cfg.fixedTimeStep, intense ? 1 / 90 : 1 / 60);
          maxSubSteps = 4;
          cordIters = Math.min(cfg.constraintIterations, inUpperMid ? 3 : 4);
          rbIterations = inUpperMid ? 1 : 2;
        } else {
          cordIters = Math.min(cfg.constraintIterations, inUpperMid ? 3 : botBudget!.botCordIters);
          rbIterations = inUpperMid ? 1 : Math.min(botBudget!.botRibbonIters, 2);
        }
      }
    }

    if (simStride < this.lastSimStride) {
      this.seedSkippedRibbons(simStride);
    }
    this.lastSimStride = simStride;

    this.accumulator += dt;

    let steps = Math.floor(this.accumulator / fixedDt);
    if (steps > maxSubSteps) {
      steps = maxSubSteps;
      this.accumulator = 0;
    } else {
      this.accumulator -= steps * fixedDt;
    }

    if (steps === 0) {
      return this.freeFallMode ? this.computeMaxHeightAboveGround(groundHeightFn) : 0;
    }

    const startAnchorX = this.prevAnchor.x;
    const startAnchorY = this.prevAnchor.y;
    const startAnchorZ = this.prevAnchor.z;
    const endAnchorX = kiteState.tailAnchorWorld.x;
    const endAnchorY = kiteState.tailAnchorWorld.y;
    const endAnchorZ = kiteState.tailAnchorWorld.z;

    let maxGroundClearance = 0;
    for (let s = 1; s <= steps; s++) {
      const frac = s / steps;
      const anchorX = startAnchorX + (endAnchorX - startAnchorX) * frac;
      const anchorY = startAnchorY + (endAnchorY - startAnchorY) * frac;
      const anchorZ = startAnchorZ + (endAnchorZ - startAnchorZ) * frac;
      const stepTime = kiteState.elapsedTime - (steps - s) * fixedDt;

      maxGroundClearance = this.stepFixed(
        fixedDt,
        anchorX,
        anchorY,
        anchorZ,
        stepTime,
        kiteState,
        wind,
        groundHeightFn,
        snagPin,
        farSimplify,
        cordIters,
        rbIterations,
        simStride,
      );
    }

    this.prevAnchor.x = endAnchorX;
    this.prevAnchor.y = endAnchorY;
    this.prevAnchor.z = endAnchorZ;
    this.lastSubStepCount = steps;
    this.renderDirty = true;

    return maxGroundClearance;
  }

  private sampleSpineGround(
    i: number,
    x: number,
    z: number,
    y: number,
    groundHeightFn: (x: number, z: number) => number,
  ): number {
    if (this.spineGroundValid[i] === 1) {
      const clearance = y - this.spineGroundCache[i];
      const thresh = clearance > 10.0 ? 2.5 : clearance > 2.0 ? 0.55 : 0.025;
      if (
        Math.abs(x - this.spineGroundX[i]) <= thresh &&
        Math.abs(z - this.spineGroundZ[i]) <= thresh
      ) {
        return this.spineGroundCache[i];
      }
    }
    const gy = groundHeightFn(x, z);
    this.spineGroundCache[i] = gy;
    this.spineGroundX[i] = x;
    this.spineGroundZ[i] = z;
    this.spineGroundValid[i] = 1;
    return gy;
  }

  private computeMaxHeightAboveGround(groundHeightFn: (x: number, z: number) => number): number {
    let maxH = 0;
    for (let i = 0; i < this.spineNodeCount; i++) {
      const idx = i * 3;
      const sy = this.spinePos[idx + 1];
      const gy = this.sampleSpineGround(i, this.spinePos[idx], this.spinePos[idx + 2], sy, groundHeightFn);
      const h = sy - gy;
      if (h > maxH) maxH = h;
    }
    return maxH;
  }

  private stepFixed(
    dt: number,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    elapsedTime: number,
    kiteState: TailKiteState,
    wind: Vec3Like,
    groundHeightFn: (x: number, z: number) => number,
    snagPin?: TailSnagPin | readonly TailSnagPin[] | null,
    farSimplify = false,
    cordIters = this.config.constraintIterations,
    rbIterations = 2,
    simStride = 1,
  ): number {
    const cfg = this.config;
    const isBotProfile = cfg.performanceProfile === 'bot';
    this.frameSpineHadContact = false;
    const invDt = 1 / dt;
    const damping = cfg.damping;
    const longTailFactor = Math.max(0, Math.min(1, (cfg.tailLength - 10) / 40));
    const maxSpeed = cfg.maxParticleSpeed;
    const maxSpeedSq = maxSpeed * maxSpeed;
    const maxStep = maxSpeed * dt;
    const desbiqueBoost = kiteState.desbiqueActive ? 1 + (kiteState.desbiquePulse ?? 0) * 0.42 : 1;
    const pullWake =
      (kiteState.isPulling ? 0.92 : 0.34) +
      Math.min(1.05, Math.abs(kiteState.kiteBicoAngVel ?? 0) * 0.22) +
      (kiteState.desbiqueActive ? 0.32 : 0);
    const invSpineSpan = 1 / Math.max(1, this.spineNodeCount - 1);

    this.prepareWindFrame(elapsedTime, wind);

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    // 1. Integração Verlet da linha central
    if (!this.freeFallMode) {
      this.spinePos[0] = anchorX;
      this.spinePos[1] = anchorY;
      this.spinePos[2] = anchorZ;
      this.spinePrev[0] = anchorX;
      this.spinePrev[1] = anchorY;
      this.spinePrev[2] = anchorZ;
      this.sampleSpineGround(0, anchorX, anchorZ, anchorY, groundHeightFn);
      minX = maxX = anchorX;
      minY = maxY = anchorY;
      minZ = maxZ = anchorZ;
    }

    const startSpineIdx = this.freeFallMode ? 0 : 1;
    for (let i = startSpineIdx; i < this.spineNodeCount; i++) {
      const idx = i * 3;
      const x = this.spinePos[idx];
      const y = this.spinePos[idx + 1];
      const z = this.spinePos[idx + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;

      // Progressive damping toward trailing tip prevents whip-crack amplification on 20m-50m tails
      const uSpine = i * invSpineSpan;
      const nodeDamping = damping - longTailFactor * 0.008 * uSpine * uSpine;
      let vx = (x - this.spinePrev[idx]) * invDt * nodeDamping;
      let vy = (y - this.spinePrev[idx + 1]) * invDt * nodeDamping;
      let vz = (z - this.spinePrev[idx + 2]) * invDt * nodeDamping;

      const baseGroundY = this.sampleSpineGround(i, x, z, y, groundHeightFn);
      const floorY = baseGroundY + 0.04;
      const onGround = y <= floorY + 0.03;

      if (onGround) {
        vx *= 0.72;
        vz *= 0.72;
        vy = Math.max(0, vy * 0.2);
      }

      // Gravidade real (atenuada levemente no contato com o chão)
      vy += (onGround ? 0 : cfg.gravity) * dt;

      // Escoamento relativo local (vento - velocidade da partícula) com propagação suave ao longo da cauda
      const distApprox = i * this.cordSegmentLength;
      this.evaluateLocalWind(
        x,
        y,
        z,
        distApprox,
        pullWake * desbiqueBoost * (1 - longTailFactor * 0.25),
        i * 0.31,
        this.tmpWind,
      );

      const relX = this.tmpWind.x - vx;
      const relY = this.tmpWind.y - vy;
      const relZ = this.tmpWind.z - vz;
      const relMag = Math.sqrt(relX * relX + relY * relY + relZ * relZ);
      const dragFactor = Math.min(0.78, cfg.airDragCord * relMag * dt * (onGround ? 0.2 : 1.0));
      vx += relX * dragFactor;
      vy += relY * dragFactor;
      vz += relZ * dragFactor;

      const emboloAmt = !this.freeFallMode && !onGround ? Math.max(0, Math.min(1, kiteState.voadaEmboloIntensity ?? 0)) : 0;
      const embTie = !this.freeFallMode && !onGround ? Math.max(0, Math.min(1, kiteState.emboloteiraFactor ?? 0)) : 0;
      if (i === 1) {
        this.frameEmboloFactor = emboloAmt;
        this.frameEmbTieFactor = embTie;
      }
      const embAnchor = kiteState.emboloteiraAnchorWorld;

      if (embTie > 0.02 && embAnchor && i >= 1 && i <= Math.min(this.spineNodeCount - 2, Math.round(10 + embTie * 18))) {
        // Efeito "Emboloteira": ao girar a pipa com uma pipa aparada na linha,
        // os segmentos da rabiola original se enrolam e compactam em volta do ponto de ancoragem.
        const wrapLimit = Math.min(this.spineNodeCount - 2, Math.round(10 + embTie * 18));
        const normWrap = (i - 1) / Math.max(1, wrapLimit - 1);
        const knotWeight = embTie * (1 - normWrap * normWrap * 0.72);
        const sDir = kiteState.voadaSpinDir ?? 1;
        // Raio livre diminui conforme emboloteiraFactor cresce (nó compacto na linha)
        const coilR = (0.52 - embTie * 0.34) * (0.72 + normWrap * 0.58) + 0.08;
        const theta = (i - 1) * 1.18 * sDir + kiteState.elapsedTime * 0.55 * sDir;
        const axialSpread = Math.sin(theta * 0.65 + i * 0.9) * (0.28 - embTie * 0.14);
        const tx = embAnchor.x + Math.cos(theta) * coilR;
        const ty = embAnchor.y + axialSpread;
        const tz = embAnchor.z + Math.sin(theta) * coilR;
        const pullGain = (4.8 + embTie * 7.2) * knotWeight * dt;
        const maxPull = 3.8 * knotWeight * dt;
        vx += Math.max(-maxPull, Math.min(maxPull, (tx - x) * pullGain));
        vy += Math.max(-maxPull, Math.min(maxPull, (ty - y) * pullGain));
        vz += Math.max(-maxPull, Math.min(maxPull, (tz - z) * pullGain));
        const dmp = Math.exp(-3.2 * knotWeight * dt);
        vx *= dmp;
        vy *= dmp;
        vz *= dmp;
      } else if (emboloAmt > 0.02 && kiteState.kiteCenterWorld) {
        const wrapNodeMax = Math.min(this.spineNodeCount - 2, Math.max(14, Math.round(16 + emboloAmt * 14)));
        if (i >= 2 && i <= wrapNodeMax) {
          const cx = kiteState.kiteCenterWorld.x;
          const cy = kiteState.kiteCenterWorld.y;
          const cz = kiteState.kiteCenterWorld.z;
          const top = kiteState.kiteTopWorld;
          let axX = 0;
          let axY = 1;
          let axZ = 0;
          if (top) {
            axX = top.x - cx;
            axY = top.y - cy;
            axZ = top.z - cz;
            const axLen = Math.sqrt(axX * axX + axY * axY + axZ * axZ) || 1;
            axX /= axLen;
            axY /= axLen;
            axZ /= axLen;
          }
          // Right & face orthonormal frame so the rabiola nest hugs the lower-right side & sail surface (like reference photo)
          const fn = kiteState.kiteFaceNormal;
          let fX = fn ? fn.x : 0;
          let fY = fn ? fn.y : 0;
          let fZ = fn ? fn.z : 1;
          const fDotA = fX * axX + fY * axY + fZ * axZ;
          fX -= axX * fDotA;
          fY -= axY * fDotA;
          fZ -= axZ * fDotA;
          const fLen = Math.sqrt(fX * fX + fY * fY + fZ * fZ) || 1;
          fX /= fLen;
          fY /= fLen;
          fZ /= fLen;
          // Right = top x face (pointing toward lateral edge)
          const rX = axY * fZ - axZ * fY;
          const rY = axZ * fX - axX * fZ;
          const rZ = axX * fY - axY * fX;

          const baseClear = Math.max(0.32, kiteState.kiteClearanceRadius ?? cfg.kiteBodyClearanceRadius);
          const sDir = kiteState.voadaSpinDir ?? 1;
          const normIdx = (i - 2) / Math.max(1, wrapNodeMax - 2);
          const wrapWeight = emboloAmt * (1 - normIdx * normIdx * 0.78);

          // Asymmetric folded nest ("ninho de rabiola") biased to lower-right side & across silk face
          const nestCenterR = baseClear * 0.92 * sDir;
          const nestCenterA = -0.34 * baseClear;
          const theta =
            (i - 2) * 0.95 * sDir +
            kiteState.elapsedTime * 0.42 * sDir +
            Math.sin(i * 1.47 + kiteState.elapsedTime * 0.8) * 0.48;
          const isSailSweep = i % 3 === 0;
          const lateralOff = isSailSweep
            ? nestCenterR * (0.25 + 0.65 * Math.cos(theta))
            : nestCenterR + Math.cos(theta) * baseClear * (0.42 + normIdx * 0.34);
          const axialOff = isSailSweep
            ? (Math.sin(theta * 0.9) * 0.56 + 0.08) * baseClear
            : nestCenterA + Math.sin(theta * 1.15) * baseClear * (0.46 + normIdx * 0.36);
          const depthSide = isSailSweep ? 0.42 * baseClear : Math.sin(theta) * baseClear * 0.55;

          const targetX = cx + axX * axialOff + rX * lateralOff + fX * depthSide;
          const targetY = cy + axY * axialOff + rY * lateralOff + fY * depthSide;
          const targetZ = cz + axZ * axialOff + rZ * lateralOff + fZ * depthSide;

          const pullGain = 7.2 * wrapWeight * dt;
          const maxPull = 3.5 * wrapWeight * dt;
          vx += Math.max(-maxPull, Math.min(maxPull, (targetX - x) * pullGain));
          vy += Math.max(-maxPull, Math.min(maxPull, (targetY - y) * pullGain));
          vz += Math.max(-maxPull, Math.min(maxPull, (targetZ - z) * pullGain));

          const coilDamp = Math.exp(-2.6 * wrapWeight * dt);
          vx *= coilDamp;
          vy *= coilDamp;
          vz *= coilDamp;
        }
      }

      // Limita velocidade máxima para estabilidade numérica em puxões fortes
      const spSq = vx * vx + vy * vy + vz * vz;
      if (spSq > maxSpeedSq) {
        const s = maxSpeed / Math.sqrt(spSq);
        vx *= s;
        vy *= s;
        vz *= s;
      }

      this.spinePrev[idx] = x;
      this.spinePrev[idx + 1] = y;
      this.spinePrev[idx + 2] = z;

      let nx = x + clampFinite(vx * dt, -maxStep, maxStep, 0);
      let ny = y + clampFinite(vy * dt, -maxStep, maxStep, 0);
      let nz = z + clampFinite(vz * dt, -maxStep, maxStep, 0);
      if (ny < baseGroundY + 1.5) {
        const nextFloor = groundHeightFn(nx, nz) + 0.035;
        if (ny < nextFloor) ny = nextFloor;
      }

      this.spinePos[idx] = nx;
      this.spinePos[idx + 1] = ny;
      this.spinePos[idx + 2] = nz;
      if (nx < minX) minX = nx;
      if (nx > maxX) maxX = nx;
      if (ny < minY) minY = ny;
      if (ny > maxY) maxY = ny;
      if (nz < minZ) minZ = nz;
      if (nz > maxZ) maxZ = nz;
    }

    // Suavização de enrosco (aparo/picotada em linha adversária — suporta 1 ou 2 pontos de trava)
    const primaryPin = Array.isArray(snagPin) ? (snagPin[0] ?? null) : (snagPin as TailSnagPin | null);
    const secondaryPin = Array.isArray(snagPin) && snagPin.length > 1 ? (snagPin[1] ?? null) : null;
    const minPinIdx = this.freeFallMode ? 0 : 2;
    const maxPinIdx = this.freeFallMode ? this.spineNodeCount - 1 : this.spineNodeCount - 2;

    let centerSnagIdx = -1;
    let wrapSpread = 3;
    let knotStrength = 0;
    let tx = 0;
    let ty = 0.707;
    let tz = -0.707;
    let nxPin = 0;
    let nyPin = 1;
    let nzPin = 0;

    if (primaryPin && primaryPin.strength > 0.01) {
      const targetTan = primaryPin.lineTangent ?? { x: 0, y: 0.707, z: -0.707 };
      const smoothAlpha = Math.min(1, 1 - Math.exp(-15 * dt));
      if (!this.hasSmoothPin) {
        this.smoothContact.x = primaryPin.contactPoint.x;
        this.smoothContact.y = primaryPin.contactPoint.y;
        this.smoothContact.z = primaryPin.contactPoint.z;
        this.smoothTangent.x = targetTan.x;
        this.smoothTangent.y = targetTan.y;
        this.smoothTangent.z = targetTan.z;
        this.smoothNormal.x = primaryPin.hookNormal.x;
        this.smoothNormal.y = primaryPin.hookNormal.y;
        this.smoothNormal.z = primaryPin.hookNormal.z;
        this.smoothParamU = primaryPin.paramU;
        this.hasSmoothPin = true;
      } else {
        this.smoothContact.x += (primaryPin.contactPoint.x - this.smoothContact.x) * smoothAlpha;
        this.smoothContact.y += (primaryPin.contactPoint.y - this.smoothContact.y) * smoothAlpha;
        this.smoothContact.z += (primaryPin.contactPoint.z - this.smoothContact.z) * smoothAlpha;
        this.smoothTangent.x += (targetTan.x - this.smoothTangent.x) * smoothAlpha;
        this.smoothTangent.y += (targetTan.y - this.smoothTangent.y) * smoothAlpha;
        this.smoothTangent.z += (targetTan.z - this.smoothTangent.z) * smoothAlpha;
        this.smoothNormal.x += (primaryPin.hookNormal.x - this.smoothNormal.x) * smoothAlpha;
        this.smoothNormal.y += (primaryPin.hookNormal.y - this.smoothNormal.y) * smoothAlpha;
        this.smoothNormal.z += (primaryPin.hookNormal.z - this.smoothNormal.z) * smoothAlpha;
        this.smoothParamU += (primaryPin.paramU - this.smoothParamU) * smoothAlpha;
      }

      const tLen =
        Math.sqrt(
          this.smoothTangent.x * this.smoothTangent.x +
            this.smoothTangent.y * this.smoothTangent.y +
            this.smoothTangent.z * this.smoothTangent.z,
        ) || 1;
      tx = this.smoothTangent.x / tLen;
      ty = this.smoothTangent.y / tLen;
      tz = this.smoothTangent.z / tLen;

      const nDotT =
        this.smoothNormal.x * tx + this.smoothNormal.y * ty + this.smoothNormal.z * tz;
      nxPin = this.smoothNormal.x - tx * nDotT;
      nyPin = this.smoothNormal.y - ty * nDotT;
      nzPin = this.smoothNormal.z - tz * nDotT;
      const nLen = Math.sqrt(nxPin * nxPin + nyPin * nyPin + nzPin * nzPin) || 1;
      nxPin /= nLen;
      nyPin /= nLen;
      nzPin /= nLen;

      centerSnagIdx = Math.max(
        minPinIdx,
        Math.min(
          maxPinIdx,
          Math.round(this.smoothParamU * (this.spineNodeCount - 1)),
        ),
      );
      const tightness = Math.max(0, Math.min(1, primaryPin.tangleTightness ?? 0.65));
      wrapSpread = Math.max(1, Math.min(3, Math.round(1.5 + tightness * 1.5)));
      knotStrength = Math.min(0.68, primaryPin.strength * (0.55 + tightness * 0.35));
    } else {
      this.hasSmoothPin = false;
    }

    let centerSnagIdx2 = -1;
    let wrapSpread2 = 2;
    let knotStrength2 = 0;
    let tx2 = 0;
    let ty2 = 0.707;
    let tz2 = -0.707;
    let nxPin2 = 0;
    let nyPin2 = 1;
    let nzPin2 = 0;

    if (secondaryPin && secondaryPin.strength > 0.01) {
      const targetTan2 = secondaryPin.lineTangent ?? { x: 0, y: 0.707, z: -0.707 };
      const smoothAlpha = Math.min(1, 1 - Math.exp(-15 * dt));
      if (!this.hasSmoothPin2) {
        this.smoothContact2.x = secondaryPin.contactPoint.x;
        this.smoothContact2.y = secondaryPin.contactPoint.y;
        this.smoothContact2.z = secondaryPin.contactPoint.z;
        this.smoothTangent2.x = targetTan2.x;
        this.smoothTangent2.y = targetTan2.y;
        this.smoothTangent2.z = targetTan2.z;
        this.smoothNormal2.x = secondaryPin.hookNormal.x;
        this.smoothNormal2.y = secondaryPin.hookNormal.y;
        this.smoothNormal2.z = secondaryPin.hookNormal.z;
        this.smoothParamU2 = secondaryPin.paramU;
        this.hasSmoothPin2 = true;
      } else {
        this.smoothContact2.x += (secondaryPin.contactPoint.x - this.smoothContact2.x) * smoothAlpha;
        this.smoothContact2.y += (secondaryPin.contactPoint.y - this.smoothContact2.y) * smoothAlpha;
        this.smoothContact2.z += (secondaryPin.contactPoint.z - this.smoothContact2.z) * smoothAlpha;
        this.smoothTangent2.x += (targetTan2.x - this.smoothTangent2.x) * smoothAlpha;
        this.smoothTangent2.y += (targetTan2.y - this.smoothTangent2.y) * smoothAlpha;
        this.smoothTangent2.z += (targetTan2.z - this.smoothTangent2.z) * smoothAlpha;
        this.smoothNormal2.x += (secondaryPin.hookNormal.x - this.smoothNormal2.x) * smoothAlpha;
        this.smoothNormal2.y += (secondaryPin.hookNormal.y - this.smoothNormal2.y) * smoothAlpha;
        this.smoothNormal2.z += (secondaryPin.hookNormal.z - this.smoothNormal2.z) * smoothAlpha;
        this.smoothParamU2 += (secondaryPin.paramU - this.smoothParamU2) * smoothAlpha;
      }

      const tLen2 =
        Math.sqrt(
          this.smoothTangent2.x * this.smoothTangent2.x +
            this.smoothTangent2.y * this.smoothTangent2.y +
            this.smoothTangent2.z * this.smoothTangent2.z,
        ) || 1;
      tx2 = this.smoothTangent2.x / tLen2;
      ty2 = this.smoothTangent2.y / tLen2;
      tz2 = this.smoothTangent2.z / tLen2;

      const nDotT2 =
        this.smoothNormal2.x * tx2 + this.smoothNormal2.y * ty2 + this.smoothNormal2.z * tz2;
      nxPin2 = this.smoothNormal2.x - tx2 * nDotT2;
      nyPin2 = this.smoothNormal2.y - ty2 * nDotT2;
      nzPin2 = this.smoothNormal2.z - tz2 * nDotT2;
      const nLen2 = Math.sqrt(nxPin2 * nxPin2 + nyPin2 * nyPin2 + nzPin2 * nzPin2) || 1;
      nxPin2 /= nLen2;
      nyPin2 /= nLen2;
      nzPin2 /= nLen2;

      centerSnagIdx2 = Math.max(
        minPinIdx,
        Math.min(
          maxPinIdx,
          Math.round(this.smoothParamU2 * (this.spineNodeCount - 1)),
        ),
      );
      const tightness2 = Math.max(0, Math.min(1, secondaryPin.tangleTightness ?? 0.6));
      wrapSpread2 = Math.max(1, Math.min(3, Math.round(1.4 + tightness2 * 1.4)));
      knotStrength2 = Math.min(0.64, secondaryPin.strength * (0.5 + tightness2 * 0.35));
    } else {
      this.hasSmoothPin2 = false;
    }

    const bxPin = ty * nzPin - tz * nyPin;
    const byPin = tz * nxPin - tx * nzPin;
    const bzPin = tx * nyPin - ty * nxPin;
    const bxPin2 = ty2 * nzPin2 - tz2 * nyPin2;
    const byPin2 = tz2 * nxPin2 - tx2 * nzPin2;
    const bzPin2 = tx2 * nyPin2 - ty2 * nxPin2;

    const hasKiteClearance = Boolean(kiteState.kiteCenterWorld && !this.freeFallMode);
    if (hasKiteClearance && kiteState.kiteCenterWorld) {
      this.tmpCenter.x = kiteState.kiteCenterWorld.x;
      this.tmpCenter.y = kiteState.kiteCenterWorld.y;
      this.tmpCenter.z = kiteState.kiteCenterWorld.z;
      if (kiteState.kiteTopWorld) {
        this.tmpTop.x = kiteState.kiteTopWorld.x;
        this.tmpTop.y = kiteState.kiteTopWorld.y;
        this.tmpTop.z = kiteState.kiteTopWorld.z;
      } else {
        this.tmpTop.x = this.tmpCenter.x;
        this.tmpTop.y = this.tmpCenter.y + 0.55;
        this.tmpTop.z = this.tmpCenter.z;
      }
    }
    const clearanceRadius = kiteState.kiteClearanceRadius ?? cfg.kiteBodyClearanceRadius;

    const obsResolver = kiteState.obstacleResolver ?? null;
    const solidResolver = kiteState.solidObstacleResolver ?? null;
    if (this.spineContactMask.length !== this.spineNodeCount) {
      this.spineContactMask = new Uint8Array(this.spineNodeCount);
      this.spineContactNorm = new Float32Array(this.spineNodeCount * 3);
      this.spineSoftMask = new Uint8Array(this.spineNodeCount);
    } else {
      this.spineContactMask.fill(0);
      this.spineContactNorm.fill(0);
      this.spineSoftMask.fill(0);
    }

    const regionPad = cfg.ribbonLengthMax + 1.5;
    const hasRegionObstacles = obsResolver
      ? obsResolver.beginRegion
        ? obsResolver.beginRegion(
            minX - regionPad,
            minY - regionPad,
            minZ - regionPad,
            maxX + regionPad,
            maxY + regionPad,
            maxZ + regionPad,
          )
        : true
      : false;
    const hasNearbyFn = obsResolver?.hasNearbyObstacle;
    const spineGuardRadius = Math.max(0.45, 0.055 + maxStep);

    try {
      // Deflexão suave inicial de copas/folhagens (1x por substep, antes das restrições de comprimento)
      if (obsResolver && hasRegionObstacles) {
        this.resolveSpineSegments(obsResolver, false);
        for (let i = startSpineIdx; i < this.spineNodeCount; i++) {
          const idx = i * 3;
          const sx = this.spinePos[idx];
          const sy = this.spinePos[idx + 1];
          const sz = this.spinePos[idx + 2];
          if (hasNearbyFn && !hasNearbyFn(sx, sy, sz, spineGuardRadius)) continue;
          const hit = obsResolver.resolvePoint(
            sx,
            sy,
            sz,
            this.spinePrev[idx],
            this.spinePrev[idx + 1],
            this.spinePrev[idx + 2],
            0.055,
            this.tmpObsPt,
            false,
          );
          if (hit && this.tmpObsPt.collided) {
            this.spinePos[idx] = this.tmpObsPt.x;
            this.spinePos[idx + 1] = this.tmpObsPt.y;
            this.spinePos[idx + 2] = this.tmpObsPt.z;
            this.recordSpineContact(
              i,
              this.tmpObsPt.nx,
              this.tmpObsPt.ny,
              this.tmpObsPt.nz,
              Boolean(this.tmpObsPt.softContact),
            );
          }
        }
      }

      // 2. Iterações PBD da linha central (estiramento + curvatura suave + colisão pipa/árvores/solo)
      const bendRest2 = this.cordSegmentLength * 1.985;
      for (let iter = 0; iter < cordIters; iter++) {
        if (!this.freeFallMode) {
          this.spinePos[0] = anchorX;
          this.spinePos[1] = anchorY;
          this.spinePos[2] = anchorZ;
        }

        if (centerSnagIdx >= minPinIdx) {
          const minW = Math.max(minPinIdx, centerSnagIdx - wrapSpread);
          const maxW = Math.min(this.spineNodeCount - 1, centerSnagIdx + wrapSpread);
          for (let wi = minW; wi <= maxW; wi++) {
            const offsetNodes = wi - centerSnagIdx;
            const distNorm = Math.abs(offsetNodes) / Math.max(1, wrapSpread);
            const localHold = knotStrength * Math.max(0.25, 1.0 - distNorm * 0.65);
            const wrapAngle = offsetNodes * 2.15 + elapsedTime * 0.9;
            const wrapRadius = 0.024 + distNorm * 0.028;
            const axial = offsetNodes * 0.04;
            const targetX =
              this.smoothContact.x +
              tx * axial +
              (nxPin * Math.cos(wrapAngle) + bxPin * Math.sin(wrapAngle)) * wrapRadius;
            const targetY =
              this.smoothContact.y +
              ty * axial +
              (nyPin * Math.cos(wrapAngle) + byPin * Math.sin(wrapAngle)) * wrapRadius;
            const targetZ =
              this.smoothContact.z +
              tz * axial +
              (nzPin * Math.cos(wrapAngle) + bzPin * Math.sin(wrapAngle)) * wrapRadius;

            const pIdx = wi * 3;
            this.spinePos[pIdx] += (targetX - this.spinePos[pIdx]) * localHold;
            this.spinePos[pIdx + 1] += (targetY - this.spinePos[pIdx + 1]) * localHold;
            this.spinePos[pIdx + 2] += (targetZ - this.spinePos[pIdx + 2]) * localHold;
          }
        }

        if (centerSnagIdx2 >= minPinIdx) {
          const minW2 = Math.max(minPinIdx, centerSnagIdx2 - wrapSpread2);
          const maxW2 = Math.min(this.spineNodeCount - 1, centerSnagIdx2 + wrapSpread2);
          for (let wi = minW2; wi <= maxW2; wi++) {
            const offsetNodes = wi - centerSnagIdx2;
            const distNorm = Math.abs(offsetNodes) / Math.max(1, wrapSpread2);
            const localHold = knotStrength2 * Math.max(0.25, 1.0 - distNorm * 0.65);
            const wrapAngle = offsetNodes * 2.15 + elapsedTime * 0.9;
            const wrapRadius = 0.024 + distNorm * 0.028;
            const axial = offsetNodes * 0.04;
            const targetX =
              this.smoothContact2.x +
              tx2 * axial +
              (nxPin2 * Math.cos(wrapAngle) + bxPin2 * Math.sin(wrapAngle)) * wrapRadius;
            const targetY =
              this.smoothContact2.y +
              ty2 * axial +
              (nyPin2 * Math.cos(wrapAngle) + byPin2 * Math.sin(wrapAngle)) * wrapRadius;
            const targetZ =
              this.smoothContact2.z +
              tz2 * axial +
              (nzPin2 * Math.cos(wrapAngle) + bzPin2 * Math.sin(wrapAngle)) * wrapRadius;

            const pIdx = wi * 3;
            this.spinePos[pIdx] += (targetX - this.spinePos[pIdx]) * localHold;
            this.spinePos[pIdx + 1] += (targetY - this.spinePos[pIdx + 1]) * localHold;
            this.spinePos[pIdx + 2] += (targetZ - this.spinePos[pIdx + 2]) * localHold;
          }
        }

        // Restrição de distância entre nós adjacentes (varredura alternada frente/trás para baixa elasticidade)
        const forward = (iter & 1) === 0;
        const lastSeg = this.spineNodeCount - 2;
        for (let s = 0; s <= lastSeg; s++) {
          const i = forward ? s : lastSeg - s;
          const i0 = i * 3;
          const i1 = (i + 1) * 3;
          const dx = this.spinePos[i1] - this.spinePos[i0];
          const dy = this.spinePos[i1 + 1] - this.spinePos[i0 + 1];
          const dz = this.spinePos[i1 + 2] - this.spinePos[i0 + 2];
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
          const err = ((dist - this.cordSegmentLength) / dist) * cfg.stiffnessCord;
          if (i === 0 && !this.freeFallMode) {
            this.spinePos[i1] -= dx * err;
            this.spinePos[i1 + 1] -= dy * err;
            this.spinePos[i1 + 2] -= dz * err;
          } else {
            const half = err * 0.5;
            this.spinePos[i0] += dx * half;
            this.spinePos[i0 + 1] += dy * half;
            this.spinePos[i0 + 2] += dz * half;
            this.spinePos[i1] -= dx * half;
            this.spinePos[i1 + 1] -= dy * half;
            this.spinePos[i1 + 2] -= dz * half;
          }
        }

        // Restrição suave de curvatura (i-1 .. i+1) para curvas S orgânicas sem colapso sanfonado
        if (cfg.bendStiffnessCord > 0.001) {
          const bendRest2Sq = bendRest2 * bendRest2;
          for (let i = 1; i < this.spineNodeCount - 1; i++) {
            const ia = (i - 1) * 3;
            const ib = (i + 1) * 3;
            const dx = this.spinePos[ib] - this.spinePos[ia];
            const dy = this.spinePos[ib + 1] - this.spinePos[ia + 1];
            const dz = this.spinePos[ib + 2] - this.spinePos[ia + 2];
            const distSq = dx * dx + dy * dy + dz * dz;
            if (distSq < bendRest2Sq) {
              const dist = Math.sqrt(distSq) || 1e-5;
              const push = ((dist - bendRest2) / dist) * cfg.bendStiffnessCord;
              if (i === 1 && !this.freeFallMode) {
                this.spinePos[ib] -= dx * push;
                this.spinePos[ib + 1] -= dy * push;
                this.spinePos[ib + 2] -= dz * push;
              } else {
                const half = push * 0.5;
                this.spinePos[ia] += dx * half;
                this.spinePos[ia + 1] += dy * half;
                this.spinePos[ia + 2] += dz * half;
                this.spinePos[ib] -= dx * half;
                this.spinePos[ib + 1] -= dy * half;
                this.spinePos[ib + 2] -= dz * half;
              }
            }
          }
        }

        // Colisão suave com cápsula/plano da pipa nos primeiros nós para evitar atravessar a seda
        const emboloClearAmt = Math.max(0, Math.min(1, kiteState.voadaEmboloIntensity ?? 0));
        if (hasKiteClearance && iter >= cordIters - 2) {
          const checkLimit = Math.min(this.spineNodeCount, emboloClearAmt > 0.05 ? 28 : 12);
          for (let i = 2; i < checkLimit; i++) {
            const idx = i * 3;
            this.pushPointOutOfKiteCapsule(
              this.spinePos,
              idx,
              this.tmpCenter,
              this.tmpTop,
              kiteState.kiteFaceNormal,
              clearanceRadius,
            );
          }
        }

        const resolveObsIter = iter >= cordIters - 2;
        // Colisão contínua por segmento contra troncos, galhos e estruturas sólidas (sem folhagem elástica)
        if (obsResolver && hasRegionObstacles && resolveObsIter) {
          this.resolveSpineSegments(obsResolver, true);
        }

        // Colisão com terreno e projeção tangencial em troncos/galhos/estruturas
        const checkGroundThisIter = iter === cordIters - 1;
        if ((obsResolver && hasRegionObstacles && resolveObsIter) || solidResolver || checkGroundThisIter) {
          for (let i = startSpineIdx; i < this.spineNodeCount; i++) {
            const idx = i * 3;
            let sx = this.spinePos[idx];
            let sy = this.spinePos[idx + 1];
            let sz = this.spinePos[idx + 2];
            if (obsResolver && hasRegionObstacles && resolveObsIter) {
              if (!hasNearbyFn || hasNearbyFn(sx, sy, sz, spineGuardRadius)) {
                const hit = obsResolver.resolvePoint(
                  sx,
                  sy,
                  sz,
                  this.spinePrev[idx],
                  this.spinePrev[idx + 1],
                  this.spinePrev[idx + 2],
                  0.055,
                  this.tmpObsPt,
                  true,
                );
                if (hit && this.tmpObsPt.collided) {
                  sx = this.tmpObsPt.x;
                  sy = this.tmpObsPt.y;
                  sz = this.tmpObsPt.z;
                  this.spinePos[idx] = sx;
                  this.spinePos[idx + 1] = sy;
                  this.spinePos[idx + 2] = sz;
                  this.recordSpineContact(
                    i,
                    this.tmpObsPt.nx,
                    this.tmpObsPt.ny,
                    this.tmpObsPt.nz,
                    Boolean(this.tmpObsPt.softContact),
                  );
                }
              }
            } else if (!obsResolver && solidResolver && resolveObsIter) {
              const pushed = solidResolver(sx, sy, sz);
              if (pushed) {
                const pDx = pushed.x - sx;
                const pDy = pushed.y - sy;
                const pDz = pushed.z - sz;
                const pLen = Math.sqrt(pDx * pDx + pDy * pDy + pDz * pDz);
                sx = pushed.x;
                sy = pushed.y;
                sz = pushed.z;
                this.spinePos[idx] = sx;
                this.spinePos[idx + 1] = sy;
                this.spinePos[idx + 2] = sz;
                if (pLen > 1e-5) {
                  this.recordSpineContact(i, pDx / pLen, pDy / pLen, pDz / pLen, false);
                } else {
                  this.recordSpineContact(i, 0, 1, 0, false);
                }
              }
            }
            if (checkGroundThisIter && sy <= this.spineGroundCache[i] + 3.0) {
              const gy = this.sampleSpineGround(i, sx, sz, sy, groundHeightFn) + 0.035;
              if (sy < gy) {
                this.spinePos[idx + 1] = gy;
              }
            }
          }
        }
      }

      // Passe final raiz->ponta evitando estiramento elástico excessivo em puxões bruscos
      if (!this.freeFallMode && centerSnagIdx < 0) {
        const maxSegLen = this.cordSegmentLength * 1.06;
        const maxSegLenSq = maxSegLen * maxSegLen;
        for (let i = 0; i < this.spineNodeCount - 1; i++) {
          const i0 = i * 3;
          const i1 = (i + 1) * 3;
          const dx = this.spinePos[i1] - this.spinePos[i0];
          const dy = this.spinePos[i1 + 1] - this.spinePos[i0 + 1];
          const dz = this.spinePos[i1 + 2] - this.spinePos[i0 + 2];
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq > maxSegLenSq) {
            const dist = Math.sqrt(distSq) || 1e-5;
            const scale = maxSegLen / dist;
            this.spinePos[i1] = this.spinePos[i0] + dx * scale;
            this.spinePos[i1 + 1] = this.spinePos[i0 + 1] + dy * scale;
            this.spinePos[i1 + 2] = this.spinePos[i0 + 2] + dz * scale;
            if (this.spinePos[i1 + 1] < this.spineGroundCache[i + 1] + 2.5) {
              const gy =
                this.sampleSpineGround(
                  i + 1,
                  this.spinePos[i1],
                  this.spinePos[i1 + 2],
                  this.spinePos[i1 + 1],
                  groundHeightFn,
                ) + 0.035;
              if (this.spinePos[i1 + 1] < gy) this.spinePos[i1 + 1] = gy;
            }
          }
          if (obsResolver && hasRegionObstacles && i + 1 >= startSpineIdx) {
            const sx = this.spinePos[i1];
            const sy = this.spinePos[i1 + 1];
            const sz = this.spinePos[i1 + 2];
            if (!hasNearbyFn || hasNearbyFn(sx, sy, sz, spineGuardRadius)) {
              const hit = obsResolver.resolvePoint(
                sx,
                sy,
                sz,
                sx,
                sy,
                sz,
                0.055,
                this.tmpObsPt,
                true,
              );
              if (hit && this.tmpObsPt.collided) {
                this.spinePos[i1] = this.tmpObsPt.x;
                this.spinePos[i1 + 1] = this.tmpObsPt.y;
                this.spinePos[i1 + 2] = this.tmpObsPt.z;
                this.recordSpineContact(
                  i + 1,
                  this.tmpObsPt.nx,
                  this.tmpObsPt.ny,
                  this.tmpObsPt.nz,
                  Boolean(this.tmpObsPt.softContact),
                );
              }
            }
          } else if (!obsResolver && solidResolver && i + 1 >= startSpineIdx) {
            const pushed = solidResolver(
              this.spinePos[i1],
              this.spinePos[i1 + 1],
              this.spinePos[i1 + 2],
            );
            if (pushed) {
              const sx = this.spinePos[i1];
              const sy = this.spinePos[i1 + 1];
              const sz = this.spinePos[i1 + 2];
              const pDx = pushed.x - sx;
              const pDy = pushed.y - sy;
              const pDz = pushed.z - sz;
              const pLen = Math.sqrt(pDx * pDx + pDy * pDy + pDz * pDz);
              this.spinePos[i1] = pushed.x;
              this.spinePos[i1 + 1] = pushed.y;
              this.spinePos[i1 + 2] = pushed.z;
              if (pLen > 1e-5) {
                this.recordSpineContact(i + 1, pDx / pLen, pDy / pLen, pDz / pLen, false);
              } else {
                this.recordSpineContact(i + 1, 0, 1, 0, false);
              }
            }
          }
        }
        if (obsResolver && hasRegionObstacles) {
          this.resolveSpineSegments(obsResolver, true, true);
          // Re-enforce segment length bound after segment collision pushout so root/branch contact cannot over-stretch
          for (let i = 0; i < this.spineNodeCount - 1; i++) {
            const i0 = i * 3;
            const i1 = (i + 1) * 3;
            const dx = this.spinePos[i1] - this.spinePos[i0];
            const dy = this.spinePos[i1 + 1] - this.spinePos[i0 + 1];
            const dz = this.spinePos[i1 + 2] - this.spinePos[i0 + 2];
            const distSq = dx * dx + dy * dy + dz * dz;
            if (distSq > maxSegLenSq) {
              const dist = Math.sqrt(distSq) || 1e-5;
              const scale = maxSegLen / dist;
              this.spinePos[i1] = this.spinePos[i0] + dx * scale;
              this.spinePos[i1 + 1] = this.spinePos[i0 + 1] + dy * scale;
              this.spinePos[i1 + 2] = this.spinePos[i0 + 2] + dz * scale;
            }
          }
          this.resolveSpineSegments(obsResolver, true, false);
          for (let i = Math.max(1, startSpineIdx); i < this.spineNodeCount; i++) {
            const idx = i * 3;
            const sx = this.spinePos[idx];
            const sy = this.spinePos[idx + 1];
            const sz = this.spinePos[idx + 2];
            if (!hasNearbyFn || hasNearbyFn(sx, sy, sz, spineGuardRadius)) {
              const hit = obsResolver.resolvePoint(
                sx,
                sy,
                sz,
                sx,
                sy,
                sz,
                0.055,
                this.tmpObsPt,
                true,
              );
              if (hit && this.tmpObsPt.collided) {
                this.spinePos[idx] = this.tmpObsPt.x;
                this.spinePos[idx + 1] = this.tmpObsPt.y;
                this.spinePos[idx + 2] = this.tmpObsPt.z;
                this.recordSpineContact(
                  i,
                  this.tmpObsPt.nx,
                  this.tmpObsPt.ny,
                  this.tmpObsPt.nz,
                  Boolean(this.tmpObsPt.softContact),
                );
              }
            }
          }
        }
      }

      // Projeção tangencial única após todas as restrições PBD (zero rebote, zero travamento, deslizamento suave)
      this.projectContactVelocities(
        this.spinePos,
        this.spinePrev,
        startSpineIdx,
        this.spineNodeCount,
        this.spineContactMask,
        this.spineContactNorm,
        this.spineSoftMask,
        maxStep,
      );

      // Dissipa picos artificiais de velocidade Verlet gerados por puxões/tenteios no passe de restrição PBD
      // (impede a "chicoteada" excessiva na ponta de rabiolas de 20m-50m mantendo movimento orgânico e flexível)
      const postMaxSpeed = maxSpeed * (0.86 - longTailFactor * 0.14);
      const postMaxStep = postMaxSpeed * dt;
      const postMaxStepSq = postMaxStep * postMaxStep;
      const bleedStrength = 0.24 + longTailFactor * 0.26;
      for (let i = startSpineIdx; i < this.spineNodeCount; i++) {
        const idx = i * 3;
        const dx = this.spinePos[idx] - this.spinePrev[idx];
        const dy = this.spinePos[idx + 1] - this.spinePrev[idx + 1];
        const dz = this.spinePos[idx + 2] - this.spinePrev[idx + 2];
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq > postMaxStepSq) {
          const d = Math.sqrt(dSq);
          const scale = postMaxStep / d;
          this.spinePrev[idx] = this.spinePos[idx] - dx * scale;
          this.spinePrev[idx + 1] = this.spinePos[idx + 1] - dy * scale;
          this.spinePrev[idx + 2] = this.spinePos[idx + 2] - dz * scale;
        } else if (longTailFactor > 0.05 && dSq > postMaxStepSq * 0.18) {
          // Suavização progressiva sutil da ponta em rabiolões longos para curvas contínuas
          const uBleed = i * invSpineSpan;
          const b = bleedStrength * (0.25 + 0.75 * uBleed) * dt * 8.0;
          const clampedB = b > 0.18 ? 0.18 : b;
          this.spinePrev[idx] += dx * clampedB;
          this.spinePrev[idx + 1] += dy * clampedB;
          this.spinePrev[idx + 2] += dz * clampedB;
        }
      }

      if (this.ribbonContactMask.length !== this.ribbonNodeCount) {
        this.ribbonContactMask = new Uint8Array(this.ribbonNodeCount);
        this.ribbonContactNorm = new Float32Array(this.ribbonNodeCount * 3);
        this.ribbonSoftMask = new Uint8Array(this.ribbonNodeCount);
      }

      if (simStride > 1 && this.ribbonActiveMask.length === this.ribbons.length) {
        this.ribbonActiveMask.fill(0);
      }

      // 3. Simulação física Verlet independente para cada fitinha (4..8 nós)
      for (let r = 0; r < this.ribbons.length; r += simStride) {
        if (this.ribbonActiveMask.length === this.ribbons.length) {
          this.ribbonActiveMask[r] = 1;
        }
        const rb = this.ribbons[r];
      const p0 = rb.anchorNode0 * 3;
      const p1 = rb.anchorNode1 * 3;
      const a = rb.anchorAlpha;

      const ax = this.spinePos[p0] + (this.spinePos[p1] - this.spinePos[p0]) * a;
      const ay = this.spinePos[p0 + 1] + (this.spinePos[p1 + 1] - this.spinePos[p0 + 1]) * a;
      const az = this.spinePos[p0 + 2] + (this.spinePos[p1 + 2] - this.spinePos[p0 + 2]) * a;

      rb.pos[0] = ax;
      rb.pos[1] = ay;
      rb.pos[2] = az;
      rb.prev[0] = ax;
      rb.prev[1] = ay;
      rb.prev[2] = az;

      // Direção radial de saída na corda (alternância lateral + torção ao redor da linha)
      const cordTx = this.spinePos[p1] - this.spinePos[p0];
      const cordTy = this.spinePos[p1 + 1] - this.spinePos[p0 + 1];
      const cordTz = this.spinePos[p1 + 2] - this.spinePos[p0 + 2];
      this.computeRadialOutDir(cordTx, cordTy, cordTz, rb.radialAngle);
      const outX = this.tmpRadial.nx;
      const outY = this.tmpRadial.ny;
      const outZ = this.tmpRadial.nz;

      const subLen = rb.length / (this.ribbonNodeCount - 1);
      const distAlongCord = rb.cordU * cfg.tailLength;
      const anchorGroundY =
        this.spineGroundCache[rb.anchorNode0] * (1 - a) +
        this.spineGroundCache[rb.anchorNode1] * a;
      const nearGround = ay <= anchorGroundY + rb.length + 2.5;
      const ribbonGravityDt = cfg.gravity * rb.massScale * 1.02 * dt;
      const baseDrag = cfg.airDragRibbon * rb.dragScale;
      const sideSign = (r & 1) === 0 ? 1 : -1;
      const invRbSpan = 1 / Math.max(1, this.ribbonNodeCount - 1);

      // Pré-computa rajada coerente e decaimento de esteira 1x por fitinha (constantes ao longo dos ~0.3m da fita)
      const wDirX = this.frameWindDirX;
      const wDirZ = this.frameWindDirZ;
      const flowCoordR = ax * wDirX + az * wDirZ;
      const advA = flowCoordR * 0.55 - this.frameWindAdvSpeedA;
      const advB = (ax * -wDirZ + az * wDirX) * 0.85 + ay * 0.48 - this.frameWindAdvSpeedB;
      const gustWave1 = Math.sin(advA + ay * 0.25);
      const gustWave2 = Math.cos(advB * 1.17 + advA * 0.43);
      const gustAmp = this.frameWindGustAmp;
      const ribbonWindX = this.frameWindWx + (-wDirZ * gustWave1 * gustAmp);
      const ribbonWindY = this.frameWindWy + gustWave2 * gustAmp * 0.55;
      const ribbonWindZ = this.frameWindWz + (wDirX * gustWave1 * gustAmp * 0.85);
      const wakeFalloff = Math.exp(-distAlongCord * 0.55);
      const wakeAmp = pullWake * 0.9 * wakeFalloff * this.frameWindTurbScale;
      const totalTurbXY = this.frameWindTurbAmp + wakeAmp;
      const totalTurbY = this.frameWindTurbAmp * 0.8 + wakeAmp * 0.75;
      const t47 = this.frameWindT47;
      const t31 = this.frameWindT31;
      const t41 = this.frameWindT41;
      const t44 = this.frameWindT44;

      for (let k = 1; k < this.ribbonNodeCount; k++) {
        const kIdx = k * 3;
        const x = rb.pos[kIdx];
        const y = rb.pos[kIdx + 1];
        const z = rb.pos[kIdx + 2];

        let vx = (x - rb.prev[kIdx]) * invDt * damping;
        let vy = (y - rb.prev[kIdx + 1]) * invDt * damping;
        let vz = (z - rb.prev[kIdx + 2]) * invDt * damping;

        let onFloor = false;
        let localGroundY = anchorGroundY;
        if (nearGround || y <= anchorGroundY + 1.2) {
          localGroundY = groundHeightFn(x, z);
          onFloor = y <= localGroundY + 0.04;
        }
        if (onFloor) {
          vx *= 0.65;
          vz *= 0.65;
          vy = Math.max(0, vy * 0.2);
        }

        // Gravidade leve de papel de seda (pende natural em ar calmo e curva com elegância no vento)
        vy += onFloor ? 0 : ribbonGravityDt;

        // Turbulência espacial 3D fina avaliada na posição real desta partícula da fitinha
        const phase = rb.turbulenceOffset + k * 0.38;
        const tx =
          Math.sin(x * 1.7 + y * 2.3 - t47 + phase) *
          Math.cos(z * 1.4 + t31 + phase * 0.5);
        const ty = Math.sin(z * 2.1 - x * 1.3 + t41 + phase * 0.7) * 0.75;
        const tz = Math.cos(x * 1.9 + z * 1.6 - t44 - phase * 0.35);

        const relX = ribbonWindX + tx * totalTurbXY - vx;
        const relY = ribbonWindY + ty * totalTurbY - vy;
        const relZ = ribbonWindZ + tz * totalTurbXY - vz;
        const relMag = Math.sqrt(relX * relX + relY * relY + relZ * relZ);

        // Arrasto aerodinâmico anisotrópico: maior resistência perpendicular ao segmento da fita
        const prevK = (k - 1) * 3;
        const segX = x - rb.pos[prevK];
        const segY = y - rb.pos[prevK + 1];
        const segZ = z - rb.pos[prevK + 2];
        const segD = Math.sqrt(segX * segX + segY * segY + segZ * segZ) || 1e-5;
        const dirX = segX / segD;
        const dirY = segY / segD;
        const dirZ = segZ / segD;

        const parallelDot = relX * dirX + relY * dirY + relZ * dirZ;
        const perpX = relX - dirX * parallelDot;
        const perpY = relY - dirY * parallelDot;
        const perpZ = relZ - dirZ * parallelDot;

        const dragDtScale = baseDrag * relMag * dt * (onFloor ? 0.2 : 1.0);
        const axialFactor = Math.min(0.68, dragDtScale * 0.62);
        const normalFactor = Math.min(0.84, dragDtScale * 1.18);

        vx += dirX * parallelDot * axialFactor + perpX * normalFactor;
        vy += dirY * parallelDot * axialFactor + perpY * normalFactor;
        vz += dirZ * parallelDot * axialFactor + perpZ * normalFactor;

        // Ondulação viajante suave da base até a ponta (zero em ar calmo, reduzida quando a rabiola está embolada)
        const ribbonTangleAmt = Math.max(this.frameEmboloFactor, this.frameEmbTieFactor);
        const isTangledZone = ribbonTangleAmt > 0.12 && rb.cordU <= 0.45 + ribbonTangleAmt * 0.45;
        const tangleFlutterScale = isTangledZone ? Math.max(0.12, 1 - ribbonTangleAmt * 0.88) : 1.0;
        const uNode = k * invRbSpan;
        if (!onFloor && relMag > 0.85) {
          const gateNorm = Math.min(1.0, (relMag - 0.85) / 2.8);
          const longFlutterScale = 1 - longTailFactor * 0.24;
          const flutterGate =
            gateNorm * gateNorm * Math.min(5.8, relMag * 0.52) * tangleFlutterScale * longFlutterScale;
          const waveSpeed = (2.1 + Math.min(10.5, relMag) * 0.26) * rb.flutterFreqScale;
          const vortexPhase =
            uNode * 4.4 + x * 0.85 + y * 0.95 + z * 0.85 - elapsedTime * waveSpeed + rb.turbulenceOffset;
          const tipEnvelope = 0.25 + 0.75 * uNode;
          const lateralFlutter = Math.sin(vortexPhase) * 0.92 + sideSign * 0.34;
          const liftScale = flutterGate * tipEnvelope * dt * 1.12;
          vx += outX * lateralFlutter * liftScale;
          vy += (outY * lateralFlutter * 0.52 + Math.cos(vortexPhase * 1.13) * 0.38) * liftScale;
          vz += outZ * lateralFlutter * liftScale;
        }

        // Abertura lateral suave no nó 1 apenas quando há fluxo de ar real e não está embolada
        if (k === 1 && !onFloor && relMag > 0.6 && !isTangledZone) {
          const flowGate = Math.min(1.0, (relMag - 0.6) / 3.0);
          const splay = 1.65 * flowGate * dt;
          vx += outX * splay;
          vy += outY * splay;
          vz += outZ * splay;
        }
        if (isTangledZone) {
          const tangleDamp = Math.exp(-3.4 * ribbonTangleAmt * dt);
          vx *= tangleDamp;
          vy *= tangleDamp;
          vz *= tangleDamp;
        }

        const spSq = vx * vx + vy * vy + vz * vz;
        if (spSq > maxSpeedSq) {
          const sc = maxSpeed / Math.sqrt(spSq);
          vx *= sc;
          vy *= sc;
          vz *= sc;
        }

        rb.prev[kIdx] = x;
        rb.prev[kIdx + 1] = y;
        rb.prev[kIdx + 2] = z;

        let nx = x + clampFinite(vx * dt, -maxStep, maxStep, 0);
        let ny = y + clampFinite(vy * dt, -maxStep, maxStep, 0);
        let nz = z + clampFinite(vz * dt, -maxStep, maxStep, 0);
        if (nearGround || ny < localGroundY + 1.2) {
          const nf = groundHeightFn(nx, nz) + 0.02;
          if (ny < nf) ny = nf;
        } else if (ny < anchorGroundY + 0.02) {
          ny = anchorGroundY + 0.02;
        }

        rb.pos[kIdx] = nx;
        rb.pos[kIdx + 1] = ny;
        rb.pos[kIdx + 2] = nz;
      }

      this.ribbonContactMask.fill(0);
      this.ribbonContactNorm.fill(0);
      this.ribbonSoftMask.fill(0);

        const ribbonNearObstacle =
          obsResolver !== null &&
          hasRegionObstacles &&
          (!farSimplify || this.frameSpineHadContact) &&
          (!hasNearbyFn || hasNearbyFn(ax, ay, az, rb.length + 0.55));

        // Restrições PBD da fitinha (estiramento + leve firmeza de dobra do papel + colisão obstáculos/árvores)
        const rbBendRest2 = subLen * 1.92;
        const rbBendRest2Sq = rbBendRest2 * rbBendRest2;
        for (let it = 0; it < rbIterations; it++) {
          for (let k = 0; k < this.ribbonNodeCount - 1; k++) {
            const k0 = k * 3;
            const k1 = (k + 1) * 3;
            const dx = rb.pos[k1] - rb.pos[k0];
            const dy = rb.pos[k1 + 1] - rb.pos[k0 + 1];
            const dz = rb.pos[k1 + 2] - rb.pos[k0 + 2];
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
            const err = ((d - subLen) / d) * cfg.stiffnessRibbon;
            if (k === 0) {
              rb.pos[k1] -= dx * err;
              rb.pos[k1 + 1] -= dy * err;
              rb.pos[k1 + 2] -= dz * err;
            } else {
              const half = err * 0.5;
              rb.pos[k0] += dx * half;
              rb.pos[k0 + 1] += dy * half;
              rb.pos[k0 + 2] += dz * half;
              rb.pos[k1] -= dx * half;
              rb.pos[k1 + 1] -= dy * half;
              rb.pos[k1 + 2] -= dz * half;
            }
          }

          if (rb.bendStiffness > 0.001) {
            for (let k = 1; k < this.ribbonNodeCount - 1; k++) {
              const ka = (k - 1) * 3;
              const kb = (k + 1) * 3;
              const dx = rb.pos[kb] - rb.pos[ka];
              const dy = rb.pos[kb + 1] - rb.pos[ka + 1];
              const dz = rb.pos[kb + 2] - rb.pos[ka + 2];
              const dSq = dx * dx + dy * dy + dz * dz;
              if (dSq < rbBendRest2Sq) {
                const d = Math.sqrt(dSq) || 1e-5;
                const push = ((d - rbBendRest2) / d) * rb.bendStiffness;
                if (k === 1) {
                  rb.pos[kb] -= dx * push;
                  rb.pos[kb + 1] -= dy * push;
                  rb.pos[kb + 2] -= dz * push;
                } else {
                  const half = push * 0.5;
                  rb.pos[ka] += dx * half;
                  rb.pos[ka + 1] += dy * half;
                  rb.pos[ka + 2] += dz * half;
                  rb.pos[kb] -= dx * half;
                  rb.pos[kb + 1] -= dy * half;
                  rb.pos[kb + 2] -= dz * half;
                }
              }
            }
          }

          if (ribbonNearObstacle && obsResolver) {
            if (
              obsResolver.resolveSegment &&
              it === rbIterations - 1 &&
              (!isBotProfile || this.frameSpineHadContact || ay <= anchorGroundY + 14)
            ) {
              for (let k = 0; k < this.ribbonNodeCount - 1; k++) {
                const k0 = k * 3;
                const k1 = (k + 1) * 3;
                const hit = obsResolver.resolveSegment(
                  rb.pos[k0],
                  rb.pos[k0 + 1],
                  rb.pos[k0 + 2],
                  rb.pos[k1],
                  rb.pos[k1 + 1],
                  rb.pos[k1 + 2],
                  rb.prev[k0],
                  rb.prev[k0 + 1],
                  rb.prev[k0 + 2],
                  rb.prev[k1],
                  rb.prev[k1 + 1],
                  rb.prev[k1 + 2],
                  0.025,
                  k === 0,
                  this.tmpObsSeg,
                  true,
                );
                if (hit && this.tmpObsSeg.collided) {
                  if (k !== 0) {
                    rb.pos[k0] = this.tmpObsSeg.ax;
                    rb.pos[k0 + 1] = this.tmpObsSeg.ay;
                    rb.pos[k0 + 2] = this.tmpObsSeg.az;
                    this.ribbonContactMask[k] = 1;
                    if (this.tmpObsSeg.softContact) this.ribbonSoftMask[k] = 1;
                    this.ribbonContactNorm[k0] += this.tmpObsSeg.nx;
                    this.ribbonContactNorm[k0 + 1] += this.tmpObsSeg.ny;
                    this.ribbonContactNorm[k0 + 2] += this.tmpObsSeg.nz;
                  }
                  rb.pos[k1] = this.tmpObsSeg.bx;
                  rb.pos[k1 + 1] = this.tmpObsSeg.by;
                  rb.pos[k1 + 2] = this.tmpObsSeg.bz;
                  this.ribbonContactMask[k + 1] = 1;
                  if (this.tmpObsSeg.softContact) this.ribbonSoftMask[k + 1] = 1;
                  this.ribbonContactNorm[k1] += this.tmpObsSeg.nx;
                  this.ribbonContactNorm[k1 + 1] += this.tmpObsSeg.ny;
                  this.ribbonContactNorm[k1 + 2] += this.tmpObsSeg.nz;
                }
              }
            }
            if (it >= rbIterations - 2) {
              const skipSoftRb = it < rbIterations - 1;
              for (let k = 1; k < this.ribbonNodeCount; k++) {
                const kIdx = k * 3;
                const hit = obsResolver.resolvePoint(
                  rb.pos[kIdx],
                  rb.pos[kIdx + 1],
                  rb.pos[kIdx + 2],
                  rb.prev[kIdx],
                  rb.prev[kIdx + 1],
                  rb.prev[kIdx + 2],
                  0.025,
                  this.tmpObsPt,
                  skipSoftRb,
                );
                if (hit && this.tmpObsPt.collided) {
                  rb.pos[kIdx] = this.tmpObsPt.x;
                  rb.pos[kIdx + 1] = this.tmpObsPt.y;
                  rb.pos[kIdx + 2] = this.tmpObsPt.z;
                  this.ribbonContactMask[k] = 1;
                  if (this.tmpObsPt.softContact) this.ribbonSoftMask[k] = 1;
                  this.ribbonContactNorm[kIdx] += this.tmpObsPt.nx;
                  this.ribbonContactNorm[kIdx + 1] += this.tmpObsPt.ny;
                  this.ribbonContactNorm[kIdx + 2] += this.tmpObsPt.nz;
                }
              }
            }
          } else if (!obsResolver && solidResolver && it >= rbIterations - 2) {
            for (let k = 1; k < this.ribbonNodeCount; k++) {
              const kIdx = k * 3;
              const sx = rb.pos[kIdx];
              const sy = rb.pos[kIdx + 1];
              const sz = rb.pos[kIdx + 2];
              const pushed = solidResolver(sx, sy, sz);
              if (pushed) {
                const pDx = pushed.x - sx;
                const pDy = pushed.y - sy;
                const pDz = pushed.z - sz;
                const pLen = Math.sqrt(pDx * pDx + pDy * pDy + pDz * pDz);
                rb.pos[kIdx] = pushed.x;
                rb.pos[kIdx + 1] = pushed.y;
                rb.pos[kIdx + 2] = pushed.z;
                this.ribbonContactMask[k] = 1;
                if (pLen > 1e-5) {
                  this.ribbonContactNorm[kIdx] += pDx / pLen;
                  this.ribbonContactNorm[kIdx + 1] += pDy / pLen;
                  this.ribbonContactNorm[kIdx + 2] += pDz / pLen;
                } else {
                  this.ribbonContactNorm[kIdx + 1] += 1;
                }
              }
            }
          }
        }

        // Anticolisão com a pipa apenas para fitinhas próximas do bico (expandida quando embolando)
        const ribbonClearLimitU = (kiteState.voadaEmboloIntensity ?? 0) > 0.05 ? 0.52 : 0.25;
        if (hasKiteClearance && rb.cordU < ribbonClearLimitU) {
          for (let k = 1; k < this.ribbonNodeCount; k++) {
            this.pushPointOutOfKiteCapsule(
              rb.pos,
              k * 3,
              this.tmpCenter,
              this.tmpTop,
              kiteState.kiteFaceNormal,
              clearanceRadius,
            );
          }
        }

        // Garante que nenhuma fitinha estique além de 1.06x em puxões bruscos ou deflexão de cápsula
        const maxRbSeg = subLen * 1.06;
        const maxRbSegSq = maxRbSeg * maxRbSeg;
        for (let k = 0; k < this.ribbonNodeCount - 1; k++) {
          const k0 = k * 3;
          const k1 = (k + 1) * 3;
          const dx = rb.pos[k1] - rb.pos[k0];
          const dy = rb.pos[k1 + 1] - rb.pos[k0 + 1];
          const dz = rb.pos[k1 + 2] - rb.pos[k0 + 2];
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq > maxRbSegSq) {
            const d = Math.sqrt(dSq) || 1e-5;
            const sc = maxRbSeg / d;
            rb.pos[k1] = rb.pos[k0] + dx * sc;
            rb.pos[k1 + 1] = rb.pos[k0 + 1] + dy * sc;
            rb.pos[k1 + 2] = rb.pos[k0 + 2] + dz * sc;
          }
          if (ribbonNearObstacle && obsResolver) {
            const hit = obsResolver.resolvePoint(
              rb.pos[k1],
              rb.pos[k1 + 1],
              rb.pos[k1 + 2],
              rb.pos[k1],
              rb.pos[k1 + 1],
              rb.pos[k1 + 2],
              0.025,
              this.tmpObsPt,
              true,
            );
            if (hit && this.tmpObsPt.collided) {
              rb.pos[k1] = this.tmpObsPt.x;
              rb.pos[k1 + 1] = this.tmpObsPt.y;
              rb.pos[k1 + 2] = this.tmpObsPt.z;
              this.ribbonContactMask[k + 1] = 1;
              if (this.tmpObsPt.softContact) this.ribbonSoftMask[k + 1] = 1;
              this.ribbonContactNorm[k1] += this.tmpObsPt.nx;
              this.ribbonContactNorm[k1 + 1] += this.tmpObsPt.ny;
              this.ribbonContactNorm[k1 + 2] += this.tmpObsPt.nz;
            }
          } else if (!obsResolver && solidResolver) {
            const sx = rb.pos[k1];
            const sy = rb.pos[k1 + 1];
            const sz = rb.pos[k1 + 2];
            const pushed = solidResolver(sx, sy, sz);
            if (pushed) {
              const pDx = pushed.x - sx;
              const pDy = pushed.y - sy;
              const pDz = pushed.z - sz;
              const pLen = Math.sqrt(pDx * pDx + pDy * pDy + pDz * pDz);
              rb.pos[k1] = pushed.x;
              rb.pos[k1 + 1] = pushed.y;
              rb.pos[k1 + 2] = pushed.z;
              this.ribbonContactMask[k + 1] = 1;
              if (pLen > 1e-5) {
                this.ribbonContactNorm[k1] += pDx / pLen;
                this.ribbonContactNorm[k1 + 1] += pDy / pLen;
                this.ribbonContactNorm[k1 + 2] += pDz / pLen;
              } else {
                this.ribbonContactNorm[k1 + 1] += 1;
              }
            }
          }
        }

        this.projectContactVelocities(
          rb.pos,
          rb.prev,
          1,
          this.ribbonNodeCount,
          this.ribbonContactMask,
          this.ribbonContactNorm,
          this.ribbonSoftMask,
          maxStep,
        );
      }
    } finally {
      if (obsResolver?.endRegion) {
        obsResolver.endRegion();
      }
    }

    // 4. Separação suave entre fitinhas vizinhas (O(N) local sem N^2 caro) para não atravessarem nem empilharem
    const sepDist = cfg.neighborSeparationDist;
    const sepStrength = cfg.neighborSeparationStrength;
    if (simStride === 1 && !farSimplify && sepDist > 0.002 && sepStrength > 0.002 && this.ribbons.length > 1) {
      const thirdIdx = Math.max(1, Math.floor(this.ribbonNodeCount * 0.34)) * 3;
      const twoThirdIdx = Math.max(2, Math.floor(this.ribbonNodeCount * 0.68)) * 3;
      const tipIdx = (this.ribbonNodeCount - 1) * 3;
      for (let r = 0; r < this.ribbons.length - 1; r++) {
        const a = this.ribbons[r];
        const b = this.ribbons[r + 1];
        this.applyNeighborSoftSeparation(a.pos, b.pos, thirdIdx, sepDist * 0.72, sepStrength * 0.55);
        this.applyNeighborSoftSeparation(a.pos, b.pos, twoThirdIdx, sepDist * 0.95, sepStrength * 0.78);
        this.applyNeighborSoftSeparation(a.pos, b.pos, tipIdx, sepDist * 1.2, sepStrength);
        if (r + 2 < this.ribbons.length) {
          const c = this.ribbons[r + 2];
          this.applyNeighborSoftSeparation(a.pos, c.pos, twoThirdIdx, sepDist * 0.75, sepStrength * 0.5);
          this.applyNeighborSoftSeparation(a.pos, c.pos, tipIdx, sepDist * 0.95, sepStrength * 0.75);
        }
      }
    }

    return this.freeFallMode ? this.computeMaxHeightAboveGround(groundHeightFn) : 0;
  }

  private applyNeighborSoftSeparation(
    posA: Float32Array,
    posB: Float32Array,
    idx: number,
    minDist: number,
    strength: number,
  ): void {
    const dx = posB[idx] - posA[idx];
    const dy = posB[idx + 1] - posA[idx + 1];
    const dz = posB[idx + 2] - posA[idx + 2];
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= minDist * minDist || distSq < 1e-10) return;
    const dist = Math.sqrt(distSq);
    const push = ((minDist - dist) / dist) * 0.5 * strength;
    const vertPush = push * 0.18;
    posA[idx] -= dx * push;
    posA[idx + 1] -= dy * vertPush;
    posA[idx + 2] -= dz * push;
    posB[idx] += dx * push;
    posB[idx + 1] += dy * vertPush;
    posB[idx + 2] += dz * push;
  }

  private pushPointOutOfKiteCapsule(
    arr: Float32Array,
    idx: number,
    center: Vec3Like,
    top: Vec3Like,
    faceNormal: Vec3Like | undefined,
    radius: number,
  ): void {
    const px = arr[idx];
    const py = arr[idx + 1];
    const pz = arr[idx + 2];

    // Segmento central da armação da pipa (center -> top)
    const abX = top.x - center.x;
    const abY = top.y - center.y;
    const abZ = top.z - center.z;
    const abLenSq = abX * abX + abY * abY + abZ * abZ;
    let t = 0;
    if (abLenSq > 1e-5) {
      t = ((px - center.x) * abX + (py - center.y) * abY + (pz - center.z) * abZ) / abLenSq;
      t = t < 0.15 ? 0.15 : t > 1 ? 1 : t;
    }
    const cx = center.x + abX * t;
    const cy = center.y + abY * t;
    const cz = center.z + abZ * t;

    const dx = px - cx;
    const dy = py - cy;
    const dz = pz - cz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq >= radius * radius) return;

    const dist = Math.sqrt(distSq) || 1e-4;
    if (faceNormal) {
      const fnLen =
        Math.sqrt(
          faceNormal.x * faceNormal.x +
            faceNormal.y * faceNormal.y +
            faceNormal.z * faceNormal.z,
        ) || 1;
      const fnx = faceNormal.x / fnLen;
      const fny = faceNormal.y / fnLen;
      const fnz = faceNormal.z / fnLen;
      const side = dx * fnx + dy * fny + dz * fnz;
      // Empurra para trás da face (-faceNormal) para não atravessar a seda pela frente
      if (side > -0.18) {
        const pushBack = side + 0.22;
        arr[idx] -= fnx * pushBack * 0.65;
        arr[idx + 1] -= fny * pushBack * 0.65;
        arr[idx + 2] -= fnz * pushBack * 0.65;
      }
    }

    const radialPush = (radius - dist) / dist;
    arr[idx] += dx * radialPush * 0.55;
    arr[idx + 1] += dy * radialPush * 0.55;
    arr[idx + 2] += dz * radialPush * 0.55;
  }

  /**
   * Projects velocity onto the surface tangent plane once after all PBD position constraints complete,
   * preventing inward pinning, bounce explosions, and surface sticking.
   */
  private projectContactVelocities(
    pos: Float32Array,
    prev: Float32Array,
    startIdx: number,
    endIdx: number,
    contactMask: Uint8Array,
    contactNorm: Float32Array,
    softMask: Uint8Array,
    maxStep: number,
  ): void {
    const maxStepSq = maxStep * maxStep;
    for (let i = startIdx; i < endIdx; i++) {
      if (contactMask[i] === 0) continue;
      const idx = i * 3;
      let nx = contactNorm[idx];
      let ny = contactNorm[idx + 1];
      let nz = contactNorm[idx + 2];
      const px = pos[idx];
      const py = pos[idx + 1];
      const pz = pos[idx + 2];
      const vx = px - prev[idx];
      const vy = py - prev[idx + 1];
      const vz = pz - prev[idx + 2];

      const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nLen <= 1e-5) {
        const cornerDamp = softMask[i] ? 0.6 : 0.38;
        prev[idx] = px - vx * cornerDamp;
        prev[idx + 1] = py - vy * cornerDamp;
        prev[idx + 2] = pz - vz * cornerDamp;
        continue;
      }
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;

      const vn = vx * nx + vy * ny + vz * nz;
      const slideDamp = softMask[i] ? 0.91 : 0.95;
      let tvx = (vx - nx * vn) * slideDamp;
      let tvy = (vy - ny * vn) * slideDamp;
      let tvz = (vz - nz * vn) * slideDamp;
      const tSq = tvx * tvx + tvy * tvy + tvz * tvz;
      if (tSq > maxStepSq) {
        const s = maxStep / Math.sqrt(tSq);
        tvx *= s;
        tvy *= s;
        tvz *= s;
      }
      prev[idx] = px - tvx;
      prev[idx + 1] = py - tvy;
      prev[idx + 2] = pz - tvz;
    }
  }
}
