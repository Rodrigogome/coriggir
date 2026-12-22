import {
  createDefaultMobileHudConfig,
  sanitizeMobileHudConfig,
} from './mobileHudLayout';
import type {
  GameSettings,
  GraphicsQuality,
  KeyBindingsConfig,
  PlayableMapId,
  ResolutionPreset,
  ShadowQuality,
  SkyTimeMode,
} from './types';

export const GAME_SETTINGS_STORAGE_KEY = 'rei_da_pipa_settings_v1';

export const QUALITY_OPTIONS: ReadonlyArray<{ id: GraphicsQuality; label: string }> = [
  { id: 'muito_baixo', label: 'Muito baixo' },
  { id: 'baixa', label: 'Baixo' },
  { id: 'media', label: 'Médio' },
  { id: 'alta', label: 'Alto' },
  { id: 'ultra', label: 'Ultra' },
];

export const QUALITY_ORDER: readonly GraphicsQuality[] = [
  'muito_baixo',
  'baixa',
  'media',
  'alta',
  'ultra',
];

export interface GraphicsQualityProfile {
  id: GraphicsQuality;
  label: string;
  renderDistanceM: number;
  fogDensityScale: number;
  bandRadiusM: number;
  caneMaxDistM: number;
  caneLod0DistM: number;
  caneLod1DistM: number;
  caneDensityScale: number;
  caneReceiveShadow: boolean;
  worldPropDistM: number;
  foliageShadowEnabled: boolean;
  hillTreesScale: number;
  houseMicroDetails: boolean;
  shadowMapSize: 0 | 512 | 1024 | 2048;
  shadowOrthoRadius: number;
  composerEnabled: boolean;
  gtaoEnabled: boolean;
  smaaEnabled: boolean;
  bloomEnabled: boolean;
  skyCloudDetail: 0 | 1 | 2;
  triplanarWeight: 0 | 0.6 | 1.0;
  foliageWindDetail: 0 | 1 | 2;
  anisotropyCap: number;
  desktopPixelRatioCap: number;
  mobilePixelRatioCap: number;
  botLodFarDistM: number;
  botVisualStrideFar: number;
  targetFpsHint: number;
}

export const GRAPHICS_QUALITY_PROFILES: Record<GraphicsQuality, GraphicsQualityProfile> = {
  muito_baixo: {
    id: 'muito_baixo',
    label: 'Muito baixo',
    renderDistanceM: 680,
    fogDensityScale: 1.48,
    bandRadiusM: 400,
    caneMaxDistM: 195,
    caneLod0DistM: 48,
    caneLod1DistM: 115,
    caneDensityScale: 0.48,
    caneReceiveShadow: false,
    worldPropDistM: 340,
    foliageShadowEnabled: false,
    hillTreesScale: 0.35,
    houseMicroDetails: false,
    shadowMapSize: 0,
    shadowOrthoRadius: 0,
    composerEnabled: false,
    gtaoEnabled: false,
    smaaEnabled: false,
    bloomEnabled: false,
    skyCloudDetail: 0,
    triplanarWeight: 0,
    foliageWindDetail: 0,
    anisotropyCap: 2,
    desktopPixelRatioCap: 0.78,
    mobilePixelRatioCap: 0.90,
    botLodFarDistM: 48,
    botVisualStrideFar: 4,
    targetFpsHint: 30,
  },
  baixa: {
    id: 'baixa',
    label: 'Baixo',
    renderDistanceM: 980,
    fogDensityScale: 1.24,
    bandRadiusM: 540,
    caneMaxDistM: 255,
    caneLod0DistM: 68,
    caneLod1DistM: 155,
    caneDensityScale: 0.65,
    caneReceiveShadow: false,
    worldPropDistM: 500,
    foliageShadowEnabled: false,
    hillTreesScale: 0.55,
    houseMicroDetails: false,
    shadowMapSize: 512,
    shadowOrthoRadius: 56,
    composerEnabled: false,
    gtaoEnabled: false,
    smaaEnabled: false,
    bloomEnabled: false,
    skyCloudDetail: 1,
    triplanarWeight: 0,
    foliageWindDetail: 1,
    anisotropyCap: 4,
    desktopPixelRatioCap: 0.88,
    mobilePixelRatioCap: 1.05,
    botLodFarDistM: 65,
    botVisualStrideFar: 3,
    targetFpsHint: 30,
  },
  media: {
    id: 'media',
    label: 'Médio',
    renderDistanceM: 1480,
    fogDensityScale: 1.08,
    bandRadiusM: 760,
    caneMaxDistM: 330,
    caneLod0DistM: 92,
    caneLod1DistM: 205,
    caneDensityScale: 0.82,
    caneReceiveShadow: false,
    worldPropDistM: 720,
    foliageShadowEnabled: false,
    hillTreesScale: 0.8,
    houseMicroDetails: true,
    shadowMapSize: 1024,
    shadowOrthoRadius: 78,
    composerEnabled: true,
    gtaoEnabled: false,
    smaaEnabled: true,
    bloomEnabled: false,
    skyCloudDetail: 2,
    triplanarWeight: 0.6,
    foliageWindDetail: 1,
    anisotropyCap: 4,
    desktopPixelRatioCap: 1.15,
    mobilePixelRatioCap: 1.25,
    botLodFarDistM: 85,
    botVisualStrideFar: 3,
    targetFpsHint: 45,
  },
  alta: {
    id: 'alta',
    label: 'Alto',
    renderDistanceM: 2250,
    fogDensityScale: 1.0,
    bandRadiusM: 960,
    caneMaxDistM: 420,
    caneLod0DistM: 118,
    caneLod1DistM: 255,
    caneDensityScale: 1.0,
    caneReceiveShadow: true,
    worldPropDistM: 950,
    foliageShadowEnabled: true,
    hillTreesScale: 1.0,
    houseMicroDetails: true,
    shadowMapSize: 2048,
    shadowOrthoRadius: 96,
    composerEnabled: true,
    gtaoEnabled: true,
    smaaEnabled: true,
    bloomEnabled: true,
    skyCloudDetail: 2,
    triplanarWeight: 1.0,
    foliageWindDetail: 2,
    anisotropyCap: 8,
    desktopPixelRatioCap: 2.0,
    mobilePixelRatioCap: 1.45,
    botLodFarDistM: 105,
    botVisualStrideFar: 2,
    targetFpsHint: 60,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    renderDistanceM: 2900,
    fogDensityScale: 0.94,
    bandRadiusM: 1220,
    caneMaxDistM: 500,
    caneLod0DistM: 150,
    caneLod1DistM: 315,
    caneDensityScale: 1.0,
    caneReceiveShadow: true,
    worldPropDistM: 1250,
    foliageShadowEnabled: true,
    hillTreesScale: 1.0,
    houseMicroDetails: true,
    shadowMapSize: 2048,
    shadowOrthoRadius: 115,
    composerEnabled: true,
    gtaoEnabled: true,
    smaaEnabled: true,
    bloomEnabled: true,
    skyCloudDetail: 2,
    triplanarWeight: 1.0,
    foliageWindDetail: 2,
    anisotropyCap: 16,
    desktopPixelRatioCap: 2.0,
    mobilePixelRatioCap: 1.7,
    botLodFarDistM: 135,
    botVisualStrideFar: 2,
    targetFpsHint: 60,
  },
};

export function getGraphicsQualityProfile(
  quality: GraphicsQuality,
  isMobile = false,
): GraphicsQualityProfile {
  const base = GRAPHICS_QUALITY_PROFILES[quality] ?? GRAPHICS_QUALITY_PROFILES.alta;
  if (!isMobile) return base;
  // On mobile GPUs, render directly to the default framebuffer so hardware tile-memory MSAA stays crisp and zero-copy
  return {
    ...base,
    composerEnabled: false,
    gtaoEnabled: false,
    smaaEnabled: false,
    bloomEnabled: false,
    caneReceiveShadow: quality === 'ultra',
    foliageShadowEnabled: quality === 'ultra',
  };
}

export function stepGraphicsQuality(
  current: GraphicsQuality,
  dir: -1 | 1,
): GraphicsQuality | null {
  const idx = QUALITY_ORDER.indexOf(current);
  const safeIdx = idx >= 0 ? idx : 3;
  const next = safeIdx + dir;
  if (next < 0 || next >= QUALITY_ORDER.length) return null;
  return QUALITY_ORDER[next];
}

export interface AdaptiveQualityState {
  smoothedFps: number;
  lowFpsAccumSec: number;
  highFpsAccumSec: number;
  cooldownSec: number;
  userCeiling: GraphicsQuality;
}

export function createAdaptiveQualityState(
  initialQuality: GraphicsQuality,
  warmupSec = 4.0,
): AdaptiveQualityState {
  return {
    smoothedFps: 60,
    lowFpsAccumSec: 0,
    highFpsAccumSec: 0,
    cooldownSec: warmupSec,
    userCeiling: initialQuality,
  };
}

export interface AdaptiveQualityStepInput {
  state: AdaptiveQualityState;
  currentQuality: GraphicsQuality;
  instantFps: number;
  dtSec: number;
  isMobile: boolean;
}

export function evaluateAdaptiveQualityStep(
  input: AdaptiveQualityStepInput,
): GraphicsQuality | null {
  const { state, currentQuality, instantFps, dtSec, isMobile } = input;
  if (!Number.isFinite(instantFps) || instantFps <= 0 || dtSec <= 0) return null;
  const clampedDt = Math.min(dtSec, 0.25);
  const clampedFps = Math.max(4, Math.min(240, instantFps));
  const alpha = 1 - Math.exp(-clampedDt / 1.2);
  state.smoothedFps = state.smoothedFps + (clampedFps - state.smoothedFps) * alpha;

  if (state.cooldownSec > 0) {
    state.cooldownSec = Math.max(0, state.cooldownSec - clampedDt);
    state.lowFpsAccumSec = 0;
    state.highFpsAccumSec = 0;
    return null;
  }

  const downThreshold = isMobile ? 28 : 42;
  const upThreshold = isMobile ? 52 : 58;

  if (state.smoothedFps < downThreshold) {
    state.lowFpsAccumSec += clampedDt;
    state.highFpsAccumSec = 0;
    if (state.lowFpsAccumSec >= 4.5) {
      const next = stepGraphicsQuality(currentQuality, -1);
      state.lowFpsAccumSec = 0;
      state.cooldownSec = 10;
      return next;
    }
    return null;
  }

  if (state.smoothedFps >= upThreshold) {
    state.highFpsAccumSec += clampedDt;
    state.lowFpsAccumSec = Math.max(0, state.lowFpsAccumSec - clampedDt * 0.5);
    if (state.highFpsAccumSec >= 14.0) {
      const curIdx = QUALITY_ORDER.indexOf(currentQuality);
      const ceilIdx = QUALITY_ORDER.indexOf(state.userCeiling);
      if (curIdx >= 0 && ceilIdx >= 0 && curIdx < ceilIdx) {
        const next = stepGraphicsQuality(currentQuality, 1);
        state.highFpsAccumSec = 0;
        state.cooldownSec = 12;
        return next;
      }
      state.highFpsAccumSec = 0;
    }
    return null;
  }

  state.lowFpsAccumSec = Math.max(0, state.lowFpsAccumSec - clampedDt * 0.5);
  state.highFpsAccumSec = Math.max(0, state.highFpsAccumSec - clampedDt * 0.5);
  return null;
}

export type DevicePlatformKind = 'pc' | 'mobile';
export type DevicePerformanceTier =
  | 'mobile_low'
  | 'mobile_mid'
  | 'mobile_high'
  | 'pc_low'
  | 'pc_high';

export interface DeviceDetectionHints {
  userAgent?: string;
  maxTouchPoints?: number;
  coarsePointer?: boolean;
  viewportWidth?: number;
  viewportHeight?: number;
  devicePixelRatio?: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number | null;
  gpuRenderer?: string;
  isSoftwareGl?: boolean;
}

export interface DetectedDeviceProfile {
  platform: DevicePlatformKind;
  tier: DevicePerformanceTier;
  isMobile: boolean;
  isAndroid: boolean;
  isIos: boolean;
  isSoftwareGl: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  recommendedQuality: GraphicsQuality;
  recommendedResolution: ResolutionPreset;
  recommendedShadows: ShadowQuality;
  label: string;
}

export function detectDeviceProfile(hints?: DeviceDetectionHints): DetectedDeviceProfile {
  const hasNav = typeof navigator !== 'undefined';
  const hasWin = typeof window !== 'undefined';

  const ua = hints?.userAgent ?? (hasNav ? navigator.userAgent : '');
  const maxTouchPoints = hints?.maxTouchPoints ?? (hasNav ? navigator.maxTouchPoints ?? 0 : 0);
  const coarsePointer =
    hints?.coarsePointer ??
    (hasWin && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false);
  const viewportWidth = hints?.viewportWidth ?? (hasWin ? window.innerWidth || 1280 : 1280);
  const viewportHeight = hints?.viewportHeight ?? (hasWin ? window.innerHeight || 720 : 720);
  const hardwareConcurrency =
    hints?.hardwareConcurrency ?? (hasNav ? navigator.hardwareConcurrency || 4 : 8);
  const navMem = hasNav ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory : undefined;
  const deviceMemoryGb =
    hints?.deviceMemoryGb !== undefined ? hints.deviceMemoryGb : typeof navMem === 'number' ? navMem : null;
  const gpuRenderer = (hints?.gpuRenderer ?? '').toLowerCase();
  const isSoftwareGl =
    hints?.isSoftwareGl ??
    /swiftshader|llvmpipe|software rasterizer|softpipe/.test(gpuRenderer);

  const isAndroid = /android/i.test(ua);
  const isIos =
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && maxTouchPoints > 1);
  const minViewport = Math.min(viewportWidth, viewportHeight);
  const isMobile =
    isAndroid ||
    isIos ||
    /mobile|tablet|silk|kindle/i.test(ua) ||
    (coarsePointer && maxTouchPoints > 0 && minViewport <= 950);

  const platform: DevicePlatformKind = isMobile ? 'mobile' : 'pc';

  if (isSoftwareGl) {
    return {
      platform,
      tier: isMobile ? 'mobile_low' : 'pc_low',
      isMobile,
      isAndroid,
      isIos,
      isSoftwareGl: true,
      hardwareConcurrency,
      deviceMemoryGb,
      recommendedQuality: 'muito_baixo',
      recommendedResolution: '1280x720',
      recommendedShadows: 'desligadas',
      label: isMobile ? 'Celular · GPU Básica' : 'PC · Modo Compatibilidade',
    };
  }

  if (isMobile) {
    const isWeakMobileGpu =
      /mali-g5[0-7]|mali-g3|mali-4|mali-t|adreno.*(3\d\d|4\d\d|5\d\d|61\d)|powervr|vivante/.test(
        gpuRenderer,
      );
    const isStrongMobileGpu =
      /adreno.*(7[2-9]\d|8\d\d)|mali-g7[1-9]\d|immortalis|apple gpu/.test(gpuRenderer);

    const lowRam = deviceMemoryGb !== null && deviceMemoryGb <= 3;
    const midRam = deviceMemoryGb !== null && deviceMemoryGb <= 6;

    if (lowRam || hardwareConcurrency <= 4 || (isWeakMobileGpu && !isIos)) {
      return {
        platform: 'mobile',
        tier: 'mobile_low',
        isMobile: true,
        isAndroid,
        isIos,
        isSoftwareGl: false,
        hardwareConcurrency,
        deviceMemoryGb,
        recommendedQuality: 'muito_baixo',
        recommendedResolution: '1280x720',
        recommendedShadows: 'desligadas',
        label: isIos ? 'iPhone/iPad · Economia' : 'Android · Básico',
      };
    }

    if (
      (isStrongMobileGpu && (deviceMemoryGb === null || deviceMemoryGb >= 6)) ||
      (isIos && hardwareConcurrency >= 6) ||
      (!isWeakMobileGpu && (deviceMemoryGb ?? 0) >= 8 && hardwareConcurrency >= 8)
    ) {
      return {
        platform: 'mobile',
        tier: 'mobile_high',
        isMobile: true,
        isAndroid,
        isIos,
        isSoftwareGl: false,
        hardwareConcurrency,
        deviceMemoryGb,
        recommendedQuality: 'media',
        recommendedResolution: '1600x900',
        recommendedShadows: 'medias',
        label: isIos ? 'iOS · Desempenho Alto' : 'Android · Potente',
      };
    }

    void midRam;
    return {
      platform: 'mobile',
      tier: 'mobile_mid',
      isMobile: true,
      isAndroid,
      isIos,
      isSoftwareGl: false,
      hardwareConcurrency,
      deviceMemoryGb,
      recommendedQuality: 'baixa',
      recommendedResolution: '1280x720',
      recommendedShadows: 'desligadas',
      label: isIos ? 'iOS · Equilibrado' : 'Android · Intermediário',
    };
  }

  // Desktop / Laptop PC
  const isIntegratedPcGpu =
    /intel.*(uhd|hd graphics|iris)|vega\s?[368]|radeon.*graphics/.test(gpuRenderer);
  const lowPcSpec =
    (hardwareConcurrency <= 4 && (deviceMemoryGb ?? 8) <= 4) ||
    (isIntegratedPcGpu && (deviceMemoryGb ?? 8) <= 8);

  if (lowPcSpec) {
    return {
      platform: 'pc',
      tier: 'pc_low',
      isMobile: false,
      isAndroid: false,
      isIos: false,
      isSoftwareGl: false,
      hardwareConcurrency,
      deviceMemoryGb,
      recommendedQuality: 'media',
      recommendedResolution: '1600x900',
      recommendedShadows: 'medias',
      label: 'PC · Equilibrado',
    };
  }

  return {
    platform: 'pc',
    tier: 'pc_high',
    isMobile: false,
    isAndroid: false,
    isIos: false,
    isSoftwareGl: false,
    hardwareConcurrency,
    deviceMemoryGb,
    recommendedQuality: 'alta',
    recommendedResolution: '1920x1080',
    recommendedShadows: 'altas',
    label: 'PC · Alto Desempenho',
  };
}

export const RESOLUTION_OPTIONS: ReadonlyArray<{
  id: ResolutionPreset;
  label: string;
  width: number;
  height: number;
}> = [
  { id: '1280x720', label: '1280 x 720', width: 1280, height: 720 },
  { id: '1600x900', label: '1600 x 900', width: 1600, height: 900 },
  { id: '1920x1080', label: '1920 x 1080', width: 1920, height: 1080 },
  { id: 'nativa', label: 'Nativa', width: 0, height: 0 },
];

export const SHADOW_OPTIONS: ReadonlyArray<{ id: ShadowQuality; label: string }> = [
  { id: 'desligadas', label: 'Desligadas' },
  { id: 'medias', label: 'Médias' },
  { id: 'altas', label: 'Altas' },
];

export const SKY_TIME_OPTIONS: ReadonlyArray<{ id: SkyTimeMode; label: string }> = [
  { id: 'dia', label: 'Dia (Ensolarado)' },
  { id: 'noite', label: 'Noite (Estrelada)' },
];

export const DEFAULT_KEYBINDS: KeyBindingsConfig = {
  launchOrCatch: 'KeyE',
  reelCollect: 'KeyR',
  inventory: 'KeyI',
  carToggle: 'KeyV',
  bikeToggle: 'KeyB',
  bambooPoke: 'KeyF',
  marimbaUse: 'KeyH',
  pullLine: 'KeyT',
  zoomIn: 'KeyQ',
  zoomOut: 'KeyX',
};

export const KEYBIND_LABELS: ReadonlyArray<{
  key: keyof KeyBindingsConfig;
  label: string;
}> = [
  { key: 'launchOrCatch', label: 'Lançar Pipa / Pegar Xepa' },
  { key: 'reelCollect', label: 'Recolher / Guardar Pipa' },
  { key: 'inventory', label: 'Abrir Inventário' },
  { key: 'carToggle', label: 'Entrar / Sair do Carro' },
  { key: 'bikeToggle', label: 'Subir / Descer da Bike' },
  { key: 'bambooPoke', label: 'Cutucar com Bambu' },
  { key: 'marimbaUse', label: 'Usar / Arremessar Marimba' },
  { key: 'pullLine', label: 'Puxar Linha Perdida' },
  { key: 'zoomIn', label: 'Aproximar Zoom' },
  { key: 'zoomOut', label: 'Afastar Zoom' },
];

export function createDefaultGameSettings(): GameSettings {
  return {
    quality: 'alta',
    autoQuality: true,
    resolution: '1920x1080',
    shadows: 'altas',
    skyTimeMode: 'dia',
    masterVolume: 100,
    musicEnabled: true,
    musicVolume: 60,
    sfxVolume: 100,
    sensitivity: 1.0,
    zoomSensitivity: 1.0,
    invertY: false,
    pullMode: 'hold',
    muted: false,
    showHelp: false,
    showTips: true,
    reducedParticles: false,
    showFps: false,
    keybinds: { ...DEFAULT_KEYBINDS },
    mobileHud: createDefaultMobileHudConfig(),
  };
}

export function getRecommendedDefaultSettings(
  profile: DetectedDeviceProfile = detectDeviceProfile(),
): GameSettings {
  const base = createDefaultGameSettings();
  return {
    ...base,
    quality: profile.recommendedQuality,
    autoQuality: true,
    resolution: profile.recommendedResolution,
    shadows: profile.recommendedShadows,
    reducedParticles: profile.tier === 'mobile_low' || profile.isSoftwareGl,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isQuality(v: unknown): v is GraphicsQuality {
  return (
    v === 'muito_baixo' ||
    v === 'baixa' ||
    v === 'media' ||
    v === 'alta' ||
    v === 'ultra'
  );
}

function isResolution(v: unknown): v is ResolutionPreset {
  return v === '1280x720' || v === '1600x900' || v === '1920x1080' || v === 'nativa';
}

function isShadowQuality(v: unknown): v is ShadowQuality {
  return v === 'desligadas' || v === 'medias' || v === 'altas';
}

function isSkyTimeMode(v: unknown): v is SkyTimeMode {
  return v === 'dia' || v === 'noite';
}

export function sanitizeGameSettings(raw: unknown): GameSettings {
  const def = createDefaultGameSettings();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const rawKb = (obj.keybinds && typeof obj.keybinds === 'object'
    ? obj.keybinds
    : {}) as Record<string, unknown>;

  const validCode = (val: unknown, fallback: string): string => {
    if (typeof val === 'string' && /^[A-Za-z0-9]{2,20}$/.test(val)) {
      return val;
    }
    return fallback;
  };

  return {
    quality: isQuality(obj.quality) ? obj.quality : def.quality,
    autoQuality: typeof obj.autoQuality === 'boolean' ? obj.autoQuality : def.autoQuality,
    resolution: isResolution(obj.resolution) ? obj.resolution : def.resolution,
    shadows: isShadowQuality(obj.shadows) ? obj.shadows : def.shadows,
    skyTimeMode: isSkyTimeMode(obj.skyTimeMode) ? obj.skyTimeMode : def.skyTimeMode,
    masterVolume: clamp(
      Number.isFinite(Number(obj.masterVolume)) ? Math.round(Number(obj.masterVolume)) : def.masterVolume,
      0,
      100,
    ),
    musicEnabled: typeof obj.musicEnabled === 'boolean' ? obj.musicEnabled : def.musicEnabled,
    musicVolume: clamp(
      Number.isFinite(Number(obj.musicVolume)) ? Math.round(Number(obj.musicVolume)) : def.musicVolume,
      0,
      100,
    ),
    sfxVolume: clamp(
      Number.isFinite(Number(obj.sfxVolume)) ? Math.round(Number(obj.sfxVolume)) : def.sfxVolume,
      0,
      100,
    ),
    sensitivity: Number(
      clamp(
        Number.isFinite(Number(obj.sensitivity)) ? Number(obj.sensitivity) : def.sensitivity,
        0.2,
        2.5,
      ).toFixed(2),
    ),
    zoomSensitivity: Number(
      clamp(
        Number.isFinite(Number(obj.zoomSensitivity))
          ? Number(obj.zoomSensitivity)
          : def.zoomSensitivity,
        0.4,
        2.0,
      ).toFixed(2),
    ),
    invertY: typeof obj.invertY === 'boolean' ? obj.invertY : def.invertY,
    pullMode: obj.pullMode === 'toggle' ? 'toggle' : 'hold',
    muted: typeof obj.muted === 'boolean' ? obj.muted : def.muted,
    showHelp: typeof obj.showHelp === 'boolean' ? obj.showHelp : def.showHelp,
    showTips: typeof obj.showTips === 'boolean' ? obj.showTips : def.showTips,
    reducedParticles:
      typeof obj.reducedParticles === 'boolean' ? obj.reducedParticles : def.reducedParticles,
    showFps: typeof obj.showFps === 'boolean' ? obj.showFps : def.showFps,
    keybinds: {
      launchOrCatch: validCode(rawKb.launchOrCatch, def.keybinds.launchOrCatch),
      reelCollect: validCode(rawKb.reelCollect, def.keybinds.reelCollect),
      inventory: validCode(rawKb.inventory, def.keybinds.inventory),
      carToggle: validCode(rawKb.carToggle, def.keybinds.carToggle),
      bikeToggle: validCode(rawKb.bikeToggle, def.keybinds.bikeToggle),
      bambooPoke: validCode(rawKb.bambooPoke, def.keybinds.bambooPoke),
      marimbaUse: validCode(rawKb.marimbaUse, def.keybinds.marimbaUse),
      pullLine: validCode(rawKb.pullLine, def.keybinds.pullLine),
      zoomIn: validCode(rawKb.zoomIn, def.keybinds.zoomIn),
      zoomOut: validCode(rawKb.zoomOut, def.keybinds.zoomOut),
    },
    mobileHud: sanitizeMobileHudConfig(obj.mobileHud),
  };
}

export function loadSavedGameSettings(storage?: Pick<Storage, 'getItem'> | null): GameSettings {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return createDefaultGameSettings();
  try {
    const raw = store.getItem(GAME_SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultGameSettings();
    return sanitizeGameSettings(JSON.parse(raw));
  } catch {
    return createDefaultGameSettings();
  }
}

export function loadSavedOrRecommendedGameSettings(
  storage?: Pick<Storage, 'getItem'> | null,
  hints?: DeviceDetectionHints,
): GameSettings {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (store) {
    try {
      const raw = store.getItem(GAME_SETTINGS_STORAGE_KEY);
      if (raw) return sanitizeGameSettings(JSON.parse(raw));
    } catch {
      // Fallback to recommended settings
    }
  }
  return getRecommendedDefaultSettings(detectDeviceProfile(hints));
}

export function saveGameSettings(
  settings: GameSettings,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return;
  try {
    store.setItem(GAME_SETTINGS_STORAGE_KEY, JSON.stringify(sanitizeGameSettings(settings)));
  } catch {
    // Ignore storage quota issues
  }
}

export function computeEffectiveAudioGains(settings: GameSettings): {
  master: number;
  music: number;
  sfx: number;
} {
  if (settings.muted) {
    return { master: 0, music: 0, sfx: 0 };
  }
  const master = clamp(settings.masterVolume, 0, 100) / 100;
  const music = settings.musicEnabled
    ? master * (clamp(settings.musicVolume, 0, 100) / 100)
    : 0;
  const sfx = master * (clamp(settings.sfxVolume, 0, 100) / 100);
  return { master, music, sfx };
}

export function computeTargetPixelRatio(
  resolution: ResolutionPreset,
  quality: GraphicsQuality,
  viewportWidth: number,
  viewportHeight: number,
  devicePixelRatio: number,
  isSoftwareGl: boolean,
  isMobile = false,
): number {
  if (isSoftwareGl) {
    if (quality === 'muito_baixo') return 0.72;
    if (quality === 'baixa') return 0.78;
    if (quality === 'media') return 0.9;
    return 1.0;
  }
  const dpr = Math.max(1, Math.min(2, devicePixelRatio || 1));
  const profile = GRAPHICS_QUALITY_PROFILES[quality] ?? GRAPHICS_QUALITY_PROFILES.alta;
  const profileCap = isMobile ? profile.mobilePixelRatioCap : profile.desktopPixelRatioCap;
  const qualityCap = Math.min(dpr, profileCap);
  const minFloor = isMobile ? 0.85 : 0.65;
  if (resolution === 'nativa') {
    return clamp(qualityCap, minFloor, 2.0);
  }
  const target = RESOLUTION_OPTIONS.find((r) => r.id === resolution);
  if (!target || target.width <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return clamp(qualityCap, minFloor, 2.0);
  }
  const scaleX = target.width / viewportWidth;
  const scaleY = target.height / viewportHeight;
  const desired = Math.min(scaleX, scaleY);
  return clamp(Math.min(desired, qualityCap), minFloor, 2.0);
}

export function formatKeyCodeLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'Espaço';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  return code;
}

export interface PlayableMapDefinition {
  id: PlayableMapId;
  name: string;
  subtitle: string;
  regionLabel: string;
  description: string;
  tips: readonly string[];
}

export const MAP_DEFINITIONS: readonly PlayableMapDefinition[] = [
  {
    id: 'bairro_livre',
    name: 'Bairro + Favela',
    subtitle: 'Empine nas lajes do morro, ruas e campinho do bairro!',
    regionLabel: 'Comunidade · Morro · Campinho',
    description:
      'Bairro e favela completos com lajes do morro, campinho do alto, lojas de pipa e bicicleta e ruas movimentadas.',
    tips: [
      'Dica: Use a tecla E para lançar sua pipa no céu!',
      'Dica: Suba nas lajes do morro para pegar vento mais forte e visão livre!',
      'Dica: Visite a loja do Seu Zé no largo para personalizar seda e varetas!',
      'Dica: Segure o botão esquerdo do mouse para dar puxão e desbique!',
      'Dica: Pegue o carro com V na garagem grátis do bairro para passear pelas ruas!',
    ],
  },
  {
    id: 'pipao_rabioludo',
    name: 'Canavial de Canas',
    subtitle: 'Entre no canavial e encontre os pipões perdidos!',
    regionLabel: 'Área Aberta · Estradas de Terra · Canavial Gigante',
    description:
      'Região rural ampla com área aberta para empinar, estradas de terra, trilhas e canavial denso.',
    tips: [
      'Dica: Fique atento aos caminhos para não se perder!',
      'Dica: Acompanhe a direção do vento ao cortar um pipão para achar onde ele caiu na cana!',
      'Dica: Os carros circulam pelas estradas de terra e carreadores; explore o canavial a pé!',
      'Dica: Use o zoom [Q/X] para observar os pipões cruzando acima da plantação!',
      'Dica: Equipe um bambu na Barraca do Bambu no Festival para alcançar pipas presas no alto!',
    ],
  },
  {
    id: 'festival',
    name: 'Festival',
    subtitle: 'Solte pipa no festival aberto entre barracas e mata!',
    regionLabel: 'Estacionamento · Barracas · Mata Fechada',
    description:
      'Arena de festival em campo aberto com estacionamento, barracas, público, Barraca de Bambu e trilha na mata.',
    tips: [
      'Dica: Visite a Barraca de Bambu na alameda sul para comprar bambus e marimbas!',
      'Dica: Entre na trilha da mata para recuperar pipas presas nos galhos com o bambu [F] ou marimba [H]!',
      'Dica: Use o Editor F10 para posicionar bots no Festival e criar grandes combates no céu!',
      'Dica: Pegue o carro grátis na entrada do estacionamento com [V] para percorrer toda a arena!',
      'Dica: Segure o botão esquerdo do mouse para dar puxão e use o direito para girar no desbique!',
    ],
  },
  {
    id: 'morros_estrada',
    name: 'Morros',
    subtitle: 'Voe pelos morros rurais e explore a estrada de chão cheia de pipas presas!',
    regionLabel: 'Morros · Estrada de Terra · Vale Rural',
    description:
      'Ambiente rural brasileiro com morros variados, vale aberto para empinar, estrada de terra batida pintada no relevo, postes, árvores e pipas decorativas presas ao vento.',
    tips: [
      'Dica: Suba nas encostas dos morros para enxergar o vale e pegar ventos mais altos!',
      'Dica: Repare nas pipas presas nos fios e árvores — cada uma tem rabiola e movimento de vento reais!',
      'Dica: O Vale dos Ventos entre os morros é amplo e livre de fios para empinar com segurança!',
      'Dica: Use o Editor F10 para adicionar casas, árvores, postes ou bots no cenário rural!',
      'Dica: Explore a estrada de terra e a bifurcação sul entre as propriedades rurais!',
    ],
  },
];

export const INITIAL_LOADING_TIPS: readonly string[] = [
  'Dica: Use a tecla E para lançar sua pipa!',
  'Dica: Clique com o botão direito para girar e desbicar no combate de cruzo!',
  'Dica: Use a roda do mouse para soltar ou recolher linha na carretilha!',
  'Dica: Pipões cortados caem conforme a direção do vento — fique de olho no céu!',
  'Dica: Pressione I para abrir seu inventário e equipar pipas, linhas e carretilhas!',
];

export const MAP_PREVIEW_IMAGES: Record<PlayableMapId, string> = {
  bairro_livre: '/assets/maps/mapa-bairro-favela.jpg',
  pipao_rabioludo: '/assets/maps/mapa-canavial.jpg',
  festival: '/assets/maps/mapa-festival.jpg',
  morros_estrada: '/assets/maps/mapa-morros.jpg',
};

export const LOBBY_BACKGROUND_IMAGE =
  '/assets/aistudio/image_d7c2b767_d1cb8f2a.jpg';

export const LOBBY_MUSIC_URL = '/assets/aistudio/Rei_da_Pipa_3D_8acbd7b8.wav';

export interface MapSpawnPoint {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
}

export function getMapSpawnPoint(mapId: PlayableMapId): MapSpawnPoint {
  if (mapId === 'pipao_rabioludo') {
    return {
      x: 835,
      z: 2088,
      yaw: -Math.PI / 2,
      pitch: 0.04,
    };
  }
  if (mapId === 'festival') {
    return {
      x: 0,
      z: 2718,
      yaw: Math.PI,
      pitch: 0.08,
    };
  }
  if (mapId === 'morros_estrada') {
    return {
      x: 1760,
      z: 118,
      yaw: 0.24,
      pitch: 0.08,
    };
  }
  return {
    x: 2.0,
    z: 82.0,
    yaw: 0.03,
    pitch: 0.07,
  };
}

export function getMapDefinition(mapId: PlayableMapId): PlayableMapDefinition {
  return MAP_DEFINITIONS.find((m) => m.id === mapId) ?? MAP_DEFINITIONS[0];
}
