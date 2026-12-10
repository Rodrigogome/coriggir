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
  { id: 'baixa', label: 'Baixa' },
  { id: 'media', label: 'Média' },
  { id: 'alta', label: 'Alta' },
];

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
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isQuality(v: unknown): v is GraphicsQuality {
  return v === 'baixa' || v === 'media' || v === 'alta';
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
): number {
  if (isSoftwareGl) {
    return quality === 'baixa' ? 0.78 : 1.0;
  }
  const dpr = Math.max(1, Math.min(2, devicePixelRatio || 1));
  const qualityCap = quality === 'baixa' ? 0.82 : quality === 'media' ? 1.15 : dpr;
  if (resolution === 'nativa') {
    return clamp(qualityCap, 0.7, 2.0);
  }
  const target = RESOLUTION_OPTIONS.find((r) => r.id === resolution);
  if (!target || target.width <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return clamp(qualityCap, 0.7, 2.0);
  }
  const scaleX = target.width / viewportWidth;
  const scaleY = target.height / viewportHeight;
  const desired = Math.min(scaleX, scaleY);
  return clamp(Math.min(desired, qualityCap), 0.65, 2.0);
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
    name: 'Bairro Aberto',
    subtitle: 'Empine nas lajes, ruas e campinho do bairro!',
    regionLabel: 'Comunidade · Morro · Festival',
    description:
      'Mundo aberto completo do Bairro Aberto com campinho, lojas, favela, festival de pipas e estradas.',
    tips: [
      'Dica: Use a tecla E para lançar sua pipa no céu!',
      'Dica: Suba nas lajes do morro para pegar vento mais forte e visão livre!',
      'Dica: Visite a loja do Seu Zé no largo para personalizar seda e varetas!',
      'Dica: Segure o botão esquerdo do mouse para dar puxão e desbique!',
      'Dica: Pegue o carro amarelo com V para explorar o bairro até o Festival!',
    ],
  },
  {
    id: 'pipao_rabioludo',
    name: 'Pipão Rabioludo',
    subtitle: 'Entre no canavial e encontre os pipões perdidos!',
    regionLabel: 'Área Aberta · Estradas de Terra · Canavial Gigante',
    description:
      'Região rural ampla com área aberta para empinar, estradas de terra, trilhas e canavial denso.',
    tips: [
      'Dica: Fique atento aos caminhos para não se perder!',
      'Dica: Acompanhe a direção do vento ao cortar um pipão para achar onde ele caiu na cana!',
      'Dica: Os carros circulam pelas estradas de terra e carreadores; explore o canavial a pé!',
      'Dica: Use o zoom [Q/X] para observar os pipões cruzando acima da plantação!',
      'Dica: Equipe um bambu na Barraca do Bambu se quiser alcançar pipas presas no alto!',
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
  bairro_livre: '/assets/aistudio/Captura_de_tela_2026-12-07_180206_cb794eb5.png',
  pipao_rabioludo: '/assets/aistudio/Captura_de_tela_2026-12-07_180249_b66de914.png',
};

export const LOBBY_BACKGROUND_IMAGE =
  '/assets/aistudio/Remover_menus_e_nomes_da_2e55555d_2K_bb59329a.jpg';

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
