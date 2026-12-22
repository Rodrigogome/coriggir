/**
 * Configuração completa e documentada do sistema físico e visual da rabiola 3D.
 * Todos os parâmetros são ajustáveis por instância (com presets e detecção opcional de hardware).
 */

export type TailQualityTier = 'high' | 'medium' | 'low';
export type TailGraphicsQualityPreset = 'muito_baixo' | 'baixa' | 'media' | 'alta' | 'ultra';

export interface BotTailSimBudget {
  botSubSteps: number;
  botFixedStep: number;
  botCordIters: number;
  botRibbonIters: number;
  farDistM: number;
  lodNear: number;
  lodMid: number;
  lodFar: number;
}

const BOT_TAIL_BUDGETS: Record<TailGraphicsQualityPreset, BotTailSimBudget> = {
  muito_baixo: {
    botSubSteps: 1,
    botFixedStep: 1 / 34,
    botCordIters: 2,
    botRibbonIters: 1,
    farDistM: 34,
    lodNear: 12,
    lodMid: 26,
    lodFar: 52,
  },
  baixa: {
    botSubSteps: 2,
    botFixedStep: 1 / 42,
    botCordIters: 2,
    botRibbonIters: 1,
    farDistM: 44,
    lodNear: 16,
    lodMid: 34,
    lodFar: 68,
  },
  media: {
    botSubSteps: 3,
    botFixedStep: 1 / 58,
    botCordIters: 3,
    botRibbonIters: 2,
    farDistM: 60,
    lodNear: 20,
    lodMid: 44,
    lodFar: 88,
  },
  alta: {
    botSubSteps: 4,
    botFixedStep: 1 / 60,
    botCordIters: 4,
    botRibbonIters: 2,
    farDistM: 74,
    lodNear: 24,
    lodMid: 55,
    lodFar: 105,
  },
  ultra: {
    botSubSteps: 4,
    botFixedStep: 1 / 60,
    botCordIters: 4,
    botRibbonIters: 2,
    farDistM: 90,
    lodNear: 26,
    lodMid: 60,
    lodFar: 115,
  },
};

let globalBotTailQuality: TailGraphicsQualityPreset = 'alta';

export function setGlobalBotTailQuality(tier: TailGraphicsQualityPreset): void {
  globalBotTailQuality = tier;
}

export function getGlobalBotTailQuality(): TailGraphicsQualityPreset {
  return globalBotTailQuality;
}

export function getBotTailIterationBudget(): BotTailSimBudget {
  return BOT_TAIL_BUDGETS[globalBotTailQuality];
}

export interface TailLodDistances {
  /** Distância (m) até onde todas as fitinhas e subdivisões são renderizadas em detalhe total. */
  near: number;
  /** Distância (m) onde metade das fitinhas e seções intermediárias são simplificadas. */
  mid: number;
  /** Distância (m) a partir da qual o LOD distante mantém apenas a silhueta serrilhada essencial. */
  far: number;
}

let sharedTailCameraZoom = 1.0;

export function setSharedTailCameraZoom(zoomMultiplier: number): void {
  sharedTailCameraZoom =
    Number.isFinite(zoomMultiplier) && zoomMultiplier >= 1.0 ? zoomMultiplier : 1.0;
}

export function getSharedTailCameraZoom(): number {
  return sharedTailCameraZoom;
}

export const RABIOLA_LOD_MIN_WORLD_GAP_SLOPE = 0.0033;

export interface TailLodProfileOut {
  effDist: number;
  lodNear: number;
  lodMid: number;
  lodFar: number;
  ribbonStride: number;
  segStride: number;
}

export function computeTailLodProfile(
  camDist: number,
  activeZoom: number,
  config: TailConfig,
  actualRibbonCount: number,
  out: TailLodProfileOut,
): void {
  const effDist = camDist / (activeZoom >= 1.0 ? activeZoom : 1.0);
  const budget = config.performanceProfile === 'bot' ? getBotTailIterationBudget() : null;
  const lodNear = budget ? Math.min(config.lodDistances.near, budget.lodNear) : config.lodDistances.near;
  const lodMid = budget ? Math.min(config.lodDistances.mid, budget.lodMid) : config.lodDistances.mid;
  const lodFar = budget ? Math.min(config.lodDistances.far, budget.lodFar) : config.lodDistances.far;

  const spanFrac = Math.max(0.1, config.ribbonAttachmentEnd - config.ribbonAttachmentStart);
  const ribbonStepMeters = (config.tailLength * spanFrac) / Math.max(1, actualRibbonCount);
  const minWorldGap = effDist > lodNear ? effDist * RABIOLA_LOD_MIN_WORLD_GAP_SLOPE : 0;
  const gapStride =
    minWorldGap > 0
      ? Math.max(1, Math.floor(minWorldGap / Math.max(0.06, ribbonStepMeters)))
      : 1;

  let ribbonStride = 1;
  let segStride = 1;
  if (effDist > 240) {
    ribbonStride = Math.max(gapStride, 4);
    segStride = 3;
  } else if (effDist > lodFar) {
    ribbonStride = Math.max(gapStride, 3);
    segStride = 2;
  } else if (effDist > lodMid) {
    ribbonStride = Math.max(gapStride, 2);
    segStride = 2;
  }
  const maxReadableStride = Math.max(1, Math.floor(actualRibbonCount / 7));
  ribbonStride = Math.min(ribbonStride, maxReadableStride);

  out.effDist = effDist;
  out.lodNear = lodNear;
  out.lodMid = lodMid;
  out.lodFar = lodFar;
  out.ribbonStride = ribbonStride;
  out.segStride = segStride;
}

export interface TailConfig {
  /** Comprimento total da linha central da rabiola em metros. */
  tailLength: number;
  /** Quantidade de segmentos da linha central (40–60 recomendado para rabiola completa). */
  cordSegments: number;
  /** Quantidade total de fitinhas presas ao longo da linha central. */
  ribbonCount: number;
  /** Comprimento mínimo de cada fitinha individual (m). */
  ribbonLengthMin: number;
  /** Comprimento máximo de cada fitinha individual (m). */
  ribbonLengthMax: number;
  /** Largura base de cada fitinha (m) — fina e delicada como papel seda/plástico real. */
  ribbonWidth: number;
  /** Variação percentual (±) na largura individual das fitinhas (0..0.4). */
  ribbonWidthJitter: number;
  /** Número de segmentos Verlet por fitinha (4–8 recomendado). */
  ribbonSegments: number;
  /** Irregularidade controlada (0..0.45) no espaçamento entre fitinhas ao longo da linha. */
  ribbonSpacingJitter: number;
  /** Posição normalizada inicial na linha (0..1) onde começam as fitinhas (evita nó no bico). */
  ribbonAttachmentStart: number;
  /** Posição normalizada final na linha (0..1) onde terminam as fitinhas. */
  ribbonAttachmentEnd: number;

  /** Aceleração da gravidade em m/s² (valor negativo puxa para baixo). */
  gravity: number;
  /** Coeficiente de arrasto aerodinâmico quadrático na linha central. */
  airDragCord: number;
  /** Coeficiente de arrasto aerodinâmico quadrático nas fitinhas (maior relação área/massa). */
  airDragRibbon: number;
  /** Fator multiplicador de resposta ao vento global da cena (0..1.5). */
  windInfluence: number;
  /** Intensidade das rajadas coerentes que viajam ao longo da rabiola. */
  gustStrength: number;
  /** Escala de turbulência espacial e vórtices locais ao redor da pipa/fitinhas. */
  turbulenceScale: number;

  /** Rigidez de estiramento da linha central (0.5..1.0). */
  stiffnessCord: number;
  /** Rigidez leve de curvatura da linha central para curvas S suaves sem dobrar como sanfona. */
  bendStiffnessCord: number;
  /** Rigidez de estiramento de cada fitinha (0.5..1.0). */
  stiffnessRibbon: number;
  /** Rigidez leve de dobra ao longo da fitinha (mantém leve firmeza do papel). */
  bendStiffnessRibbon: number;
  /** Amortecimento de velocidade por substep fixo (0.94..0.999). */
  damping: number;
  /** Limite máximo absoluto de velocidade de partícula (m/s) para estabilidade. */
  maxParticleSpeed: number;

  /** Número de iterações PBD das restrições por substep fixo. */
  constraintIterations: number;
  /** Passo de tempo fixo da simulação física em segundos (ex.: 1/120). */
  fixedTimeStep: number;
  /** Limite máximo de substeps por quadro em quedas de FPS. */
  maxSubStepsPerFrame: number;
  /** Limite máximo aceito para o dt bruto de entrada (s). */
  maxFrameDt: number;

  /** Distância mínima suave de separação entre nós externos de fitinhas vizinhas (m). */
  neighborSeparationDist: number;
  /** Força da repulsão suave entre fitinhas vizinhas (0..1). */
  neighborSeparationStrength: number;
  /** Raio da cápsula/esfera de proteção contra penetração no corpo da pipa (m). */
  kiteBodyClearanceRadius: number;

  /** Paleta de cores das fitinhas (variação sutil por fitinha via vertex color). */
  colorPalette: readonly string[];
  /** Cor da linha central de algodão. */
  cordColor: string;
  /** Distâncias de LOD visual para simplificação à distância. */
  lodDistances: TailLodDistances;
  /** Semente determinística para variação orgânica por pipa/bot. */
  randomSeed: number;
  /** Escala da textura/borda serrilhada e granulação do papel (0..1). */
  paperGrainStrength: number;
  /** Perfil de simulação ('player' mantém detalhe máximo; 'bot' otimiza CPU mantendo aparência). */
  performanceProfile?: 'player' | 'bot';
}

export type TailColorPalettePreset = 'black' | 'white' | 'carnival' | 'sunset';

export const TAIL_COLOR_PALETTES: Record<TailColorPalettePreset, readonly string[]> = {
  black: ['#0b0d11', '#12151b', '#090b0f', '#171b22'],
  white: ['#f3f5f8', '#e6ebf2', '#fafbfc', '#dde4ee'],
  carnival: ['#12151c', '#dc2626', '#facc15', '#2563eb', '#16a34a'],
  sunset: ['#12151c', '#ea580c', '#f59e0b', '#e11d48'],
};

export const TAIL_DEFAULT_CONFIG: TailConfig = {
  tailLength: 9.8,
  cordSegments: 48,
  ribbonCount: 64,
  ribbonLengthMin: 0.50,
  ribbonLengthMax: 0.78,
  ribbonWidth: 0.026,
  ribbonWidthJitter: 0.16,
  ribbonSegments: 8,
  ribbonSpacingJitter: 0.24,
  ribbonAttachmentStart: 0.025,
  ribbonAttachmentEnd: 0.988,

  gravity: -4.4,
  airDragCord: 0.38,
  airDragRibbon: 0.88,
  windInfluence: 1.32,
  gustStrength: 0.36,
  turbulenceScale: 0.86,

  stiffnessCord: 0.98,
  bendStiffnessCord: 0.072,
  stiffnessRibbon: 0.97,
  bendStiffnessRibbon: 0.022,
  damping: 0.984,
  maxParticleSpeed: 26.0,

  constraintIterations: 6,
  fixedTimeStep: 1 / 120,
  maxSubStepsPerFrame: 8,
  maxFrameDt: 0.05,

  neighborSeparationDist: 0.068,
  neighborSeparationStrength: 0.36,
  kiteBodyClearanceRadius: 0.58,

  colorPalette: TAIL_COLOR_PALETTES.black,
  cordColor: '#cfd6df',
  lodDistances: {
    near: 24,
    mid: 55,
    far: 105,
  },
  randomSeed: 1337,
  paperGrainStrength: 0.28,
};

export interface TailConfigOptions extends Partial<TailConfig> {
  /** Atalho compatível com o inventário do jogo (ajusta comprimento e quantidade de fitinhas). */
  totalLengthMeters?: number;
  /** Preset rápido de paleta de fitinhas. */
  palettePreset?: TailColorPalettePreset;
  /** Perfil automático ou explícito de qualidade para desktop/mobile. */
  qualityTier?: TailQualityTier;
  /** Perfil de simulação ('player' mantém detalhe máximo; 'bot' otimiza CPU mantendo aparência). */
  performanceProfile?: 'player' | 'bot';
}

/**
 * Detecta automaticamente o perfil de desempenho (mobile / poucos núcleos / GPU limitada)
 * para manter 60 FPS mesmo com vários bots voando simultaneamente.
 */
export function detectTailQualityTier(): TailQualityTier {
  if (typeof navigator === 'undefined') return 'high';
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
  const mem =
    typeof (navigator as unknown as { deviceMemory?: number }).deviceMemory === 'number'
      ? (navigator as unknown as { deviceMemory: number }).deviceMemory
      : 8;
  const ua = typeof navigator.userAgent === 'string' ? navigator.userAgent : '';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

  if (isMobile && (cores <= 4 || mem <= 3)) return 'low';
  if (isMobile || cores <= 4 || mem <= 4) return 'medium';
  return 'high';
}

/**
 * Constrói uma configuração completa validada para a rabiola,
 * escalando automaticamente a densidade de segmentos e fitinhas quando `totalLengthMeters` é fornecido.
 */
export function resolveTailConfig(options: TailConfigOptions = {}): TailConfig {
  const tier = options.qualityTier ?? detectTailQualityTier();
  const base = TAIL_DEFAULT_CONFIG;

  const lengthMeters =
    typeof options.totalLengthMeters === 'number' && Number.isFinite(options.totalLengthMeters)
      ? Math.max(0.8, Math.min(100, options.totalLengthMeters))
      : options.tailLength !== undefined
      ? Math.max(0.8, Math.min(100, options.tailLength))
      : base.tailLength;

  // Escala segmentos da linha central preservando 40-60 para rabiolas padrão (>= 4m)
  // e escalando suavemente até ~108 nós para rabiolões longos (50-80m) sem perder fluidez
  const isBotProfile = options.performanceProfile === 'bot';
  const tierCordMult =
    (tier === 'low' ? 0.72 : tier === 'medium' ? 0.86 : 1.0) * (isBotProfile ? 0.72 : 1.0);
  const tierRibbonMult =
    (tier === 'low' ? 0.62 : tier === 'medium' ? 0.8 : 1.0) * (isBotProfile ? 0.65 : 1.0);
  const isLongRabiolao = lengthMeters > 26;
  const tierRibSegs = isBotProfile
    ? 3
    : isLongRabiolao
    ? tier === 'low'
      ? 4
      : tier === 'medium'
      ? 4
      : 5
    : tier === 'low'
    ? 5
    : tier === 'medium'
    ? 6
    : base.ribbonSegments;

  const defaultCordSegs = isLongRabiolao
    ? Math.max(
        isBotProfile ? 38 : 64,
        Math.min(isBotProfile ? 68 : 108, Math.round((54 + (lengthMeters - 25) * 0.82) * tierCordMult)),
      )
    : lengthMeters >= 4.0
    ? Math.max(
        isBotProfile ? 26 : 40,
        Math.min(isBotProfile ? 42 : 60, Math.round((32 + lengthMeters * 1.65) * tierCordMult)),
      )
    : Math.max(10, Math.round(lengthMeters * (isBotProfile ? 5.5 : 7.5)));

  const defaultRibbonCount = isLongRabiolao
    ? Math.max(
        isBotProfile ? 36 : 58,
        Math.min(isBotProfile ? 62 : 130, Math.round((78 + (lengthMeters - 25) * 0.88) * tierRibbonMult)),
      )
    : Math.max(
        10,
        Math.min(isBotProfile ? 48 : 84, Math.round(lengthMeters * 8.4 * tierRibbonMult)),
      );

  const palette =
    options.colorPalette ??
    (options.palettePreset ? TAIL_COLOR_PALETTES[options.palettePreset] : base.colorPalette);

  const cordSegments = Math.max(6, Math.min(120, Math.round(options.cordSegments ?? defaultCordSegs)));
  const ribbonCount = Math.max(4, Math.min(140, Math.round(options.ribbonCount ?? defaultRibbonCount)));
  const ribbonSegments = Math.max(3, Math.min(10, Math.round(options.ribbonSegments ?? tierRibSegs)));
  const defaultFixedStep = isBotProfile ? 1 / 60 : base.fixedTimeStep;
  const defaultConstraintIters = isBotProfile ? 4 : base.constraintIterations;
  const defaultMaxSubSteps = isBotProfile ? 4 : base.maxSubStepsPerFrame;

  // Smooth length-based inertia/damping scaling so 20m–50m+ tails move organically without whipping
  const longNorm = Math.max(0, Math.min(1, (lengthMeters - 10) / 40));
  const autoDamping = base.damping - longNorm * 0.012; // 0.984 -> 0.972 at 50m+
  const autoAirDragCord = base.airDragCord + longNorm * 0.24; // 0.38 -> 0.62 at 50m+
  const autoBendCord = base.bendStiffnessCord + longNorm * 0.056; // 0.072 -> 0.128 at 50m+
  const autoMaxSpeed = base.maxParticleSpeed - longNorm * 9.0; // 26 -> 17 m/s at 50m+
  const autoGust = base.gustStrength * (1 - longNorm * 0.28);
  const autoTurb = base.turbulenceScale * (1 - longNorm * 0.26);

  return {
    ...base,
    ...options,
    tailLength: lengthMeters,
    cordSegments,
    ribbonCount,
    ribbonSegments,
    damping: options.damping ?? autoDamping,
    airDragCord: options.airDragCord ?? autoAirDragCord,
    bendStiffnessCord: options.bendStiffnessCord ?? autoBendCord,
    maxParticleSpeed: options.maxParticleSpeed ?? autoMaxSpeed,
    gustStrength: options.gustStrength ?? autoGust,
    turbulenceScale: options.turbulenceScale ?? autoTurb,
    colorPalette: palette.length > 0 ? palette : base.colorPalette,
    lodDistances: {
      ...base.lodDistances,
      ...(options.lodDistances ?? {}),
    },
    fixedTimeStep: Math.max(1 / 240, Math.min(1 / 30, options.fixedTimeStep ?? defaultFixedStep)),
    maxSubStepsPerFrame: Math.max(1, Math.min(12, Math.round(options.maxSubStepsPerFrame ?? defaultMaxSubSteps))),
    constraintIterations: Math.max(
      2,
      Math.min(14, Math.round(options.constraintIterations ?? defaultConstraintIters)),
    ),
  };
}
