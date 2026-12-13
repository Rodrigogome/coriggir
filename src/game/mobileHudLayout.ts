export type MobileHudStateKey = 'stowed' | 'flying';

export type MobileHudWidgetId =
  | 'joystick'
  | 'walk'
  | 'jump'
  | 'sprint'
  | 'inventory'
  | 'money'
  | 'settings'
  | 'kiteAction'
  | 'pull'
  | 'spin'
  | 'descarregar'
  | 'reel'
  | 'desbicar';

export interface MobileHudWidgetLayout {
  xPct: number;
  yPct: number;
  scale: number;
  opacity: number;
}

export type MobileHudStateLayout = Record<MobileHudWidgetId, MobileHudWidgetLayout>;

export interface MobileHudConfig {
  stowed: MobileHudStateLayout;
  flying: MobileHudStateLayout;
}

export interface MobileHudWidgetSpec {
  id: MobileHudWidgetId;
  label: string;
  shortLabel: string;
  baseWidth: number;
  baseHeight: number;
  states: readonly MobileHudStateKey[];
  note?: string;
}

export const MOBILE_HUD_SCALE_MIN = 0.7;
export const MOBILE_HUD_SCALE_MAX = 1.5;
export const MOBILE_HUD_OPACITY_MIN = 0.35;
export const MOBILE_HUD_OPACITY_MAX = 1.0;

export const MOBILE_HUD_WIDGET_SPECS: Record<MobileHudWidgetId, MobileHudWidgetSpec> = {
  joystick: {
    id: 'joystick',
    label: 'Joystick de Movimento',
    shortLabel: 'Joystick',
    baseWidth: 88,
    baseHeight: 88,
    states: ['stowed', 'flying'],
  },
  walk: {
    id: 'walk',
    label: 'Botão Andar',
    shortLabel: 'Andar',
    baseWidth: 64,
    baseHeight: 44,
    states: ['stowed', 'flying'],
  },
  sprint: {
    id: 'sprint',
    label: 'Correr Mais Rápido',
    shortLabel: 'Correr',
    baseWidth: 68,
    baseHeight: 44,
    states: ['stowed', 'flying'],
  },
  jump: {
    id: 'jump',
    label: 'Botão Pular',
    shortLabel: 'Pular',
    baseWidth: 64,
    baseHeight: 46,
    states: ['stowed', 'flying'],
  },
  money: {
    id: 'money',
    label: 'Dinheiro (R$)',
    shortLabel: 'Dinheiro',
    baseWidth: 88,
    baseHeight: 34,
    states: ['stowed', 'flying'],
  },
  inventory: {
    id: 'inventory',
    label: 'Botão Inventário',
    shortLabel: 'Inventário',
    baseWidth: 68,
    baseHeight: 44,
    states: ['stowed', 'flying'],
  },
  settings: {
    id: 'settings',
    label: 'Botão Configurações',
    shortLabel: 'Config.',
    baseWidth: 62,
    baseHeight: 44,
    states: ['stowed', 'flying'],
  },
  kiteAction: {
    id: 'kiteAction',
    label: 'Empinar / Guardar Pipa',
    shortLabel: 'Empinar Pipa',
    baseWidth: 86,
    baseHeight: 50,
    states: ['stowed', 'flying'],
    note: 'Empinar Pipa sem pipa / Guardar ao voar',
  },
  pull: {
    id: 'pull',
    label: 'Botão Puxar Linha',
    shortLabel: 'Puxar',
    baseWidth: 78,
    baseHeight: 64,
    states: ['flying'],
  },
  spin: {
    id: 'spin',
    label: 'Botão Girar Pipa',
    shortLabel: 'Girar',
    baseWidth: 66,
    baseHeight: 46,
    states: ['flying'],
  },
  desbicar: {
    id: 'desbicar',
    label: 'Botão Desbicar',
    shortLabel: 'Desbicar',
    baseWidth: 74,
    baseHeight: 46,
    states: ['flying'],
    note: 'Aparece apenas com Girar ativado',
  },
  reel: {
    id: 'reel',
    label: 'Botão Enrolar Linha',
    shortLabel: 'Enrolar',
    baseWidth: 68,
    baseHeight: 46,
    states: ['flying'],
  },
  descarregar: {
    id: 'descarregar',
    label: 'Botão Descarregar Linha',
    shortLabel: 'Descarregar',
    baseWidth: 78,
    baseHeight: 46,
    states: ['flying'],
  },
};

export const STOWED_WIDGET_IDS: readonly MobileHudWidgetId[] = [
  'joystick',
  'walk',
  'sprint',
  'jump',
  'kiteAction',
  'money',
  'inventory',
  'settings',
];

export const FLYING_WIDGET_IDS: readonly MobileHudWidgetId[] = [
  'joystick',
  'walk',
  'sprint',
  'jump',
  'kiteAction',
  'money',
  'inventory',
  'settings',
  'pull',
  'spin',
  'desbicar',
  'reel',
  'descarregar',
];

export function getWidgetIdsForHudState(state: MobileHudStateKey): readonly MobileHudWidgetId[] {
  return state === 'flying' ? FLYING_WIDGET_IDS : STOWED_WIDGET_IDS;
}

export function createDefaultStowedLayout(): MobileHudStateLayout {
  return {
    joystick: { xPct: 16, yPct: 80, scale: 1, opacity: 0.92 },
    walk: { xPct: 12, yPct: 58, scale: 1, opacity: 0.92 },
    sprint: { xPct: 33, yPct: 58, scale: 1, opacity: 0.92 },
    jump: { xPct: 87, yPct: 84, scale: 1, opacity: 0.94 },
    kiteAction: { xPct: 62, yPct: 84, scale: 1, opacity: 0.96 },
    money: { xPct: 86, yPct: 16, scale: 1, opacity: 0.95 },
    inventory: { xPct: 68, yPct: 29, scale: 1, opacity: 0.94 },
    settings: { xPct: 89, yPct: 29, scale: 1, opacity: 0.94 },
    // Unused in stowed state, kept for structural completeness
    pull: { xPct: 87, yPct: 83, scale: 1, opacity: 0.96 },
    spin: { xPct: 88, yPct: 64, scale: 1, opacity: 0.94 },
    desbicar: { xPct: 65, yPct: 64, scale: 1, opacity: 0.96 },
    reel: { xPct: 63, yPct: 86, scale: 1, opacity: 0.94 },
    descarregar: { xPct: 42, yPct: 75, scale: 1, opacity: 0.94 },
  };
}

export function createDefaultFlyingLayout(): MobileHudStateLayout {
  return {
    joystick: { xPct: 16, yPct: 80, scale: 1, opacity: 0.9 },
    walk: { xPct: 12, yPct: 58, scale: 1, opacity: 0.9 },
    sprint: { xPct: 33, yPct: 58, scale: 1, opacity: 0.9 },
    jump: { xPct: 41, yPct: 91, scale: 0.92, opacity: 0.9 },
    kiteAction: { xPct: 87, yPct: 49, scale: 0.9, opacity: 0.92 },
    money: { xPct: 86, yPct: 16, scale: 1, opacity: 0.94 },
    inventory: { xPct: 68, yPct: 29, scale: 1, opacity: 0.92 },
    settings: { xPct: 89, yPct: 29, scale: 1, opacity: 0.92 },
    pull: { xPct: 87, yPct: 83, scale: 1, opacity: 0.96 },
    spin: { xPct: 88, yPct: 64, scale: 1, opacity: 0.95 },
    desbicar: { xPct: 65, yPct: 64, scale: 1, opacity: 0.96 },
    reel: { xPct: 63, yPct: 86, scale: 1, opacity: 0.94 },
    descarregar: { xPct: 42, yPct: 75, scale: 1, opacity: 0.94 },
  };
}

export function createDefaultMobileHudConfig(): MobileHudConfig {
  return {
    stowed: createDefaultStowedLayout(),
    flying: createDefaultFlyingLayout(),
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function sanitizeWidgetLayout(
  raw: unknown,
  fallback: MobileHudWidgetLayout,
): MobileHudWidgetLayout {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const xPct = Number.isFinite(Number(obj.xPct))
    ? clamp(Number(obj.xPct), 4, 96)
    : fallback.xPct;
  const yPct = Number.isFinite(Number(obj.yPct))
    ? clamp(Number(obj.yPct), 5, 95)
    : fallback.yPct;
  const scale = Number.isFinite(Number(obj.scale))
    ? Number(clamp(Number(obj.scale), MOBILE_HUD_SCALE_MIN, MOBILE_HUD_SCALE_MAX).toFixed(2))
    : fallback.scale;
  const opacity = Number.isFinite(Number(obj.opacity))
    ? Number(clamp(Number(obj.opacity), MOBILE_HUD_OPACITY_MIN, MOBILE_HUD_OPACITY_MAX).toFixed(2))
    : fallback.opacity;

  return {
    xPct: Number(xPct.toFixed(2)),
    yPct: Number(yPct.toFixed(2)),
    scale,
    opacity,
  };
}

export function sanitizeMobileHudConfig(raw: unknown): MobileHudConfig {
  const def = createDefaultMobileHudConfig();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Record<string, unknown>;
  const rawStowed = (obj.stowed && typeof obj.stowed === 'object'
    ? obj.stowed
    : {}) as Record<string, unknown>;
  const rawFlying = (obj.flying && typeof obj.flying === 'object'
    ? obj.flying
    : {}) as Record<string, unknown>;

  const stowed = { ...def.stowed };
  const flying = { ...def.flying };

  for (const id of Object.keys(MOBILE_HUD_WIDGET_SPECS) as MobileHudWidgetId[]) {
    stowed[id] = sanitizeWidgetLayout(rawStowed[id], def.stowed[id]);
    flying[id] = sanitizeWidgetLayout(rawFlying[id], def.flying[id]);
  }

  return { stowed, flying };
}

export function cloneMobileHudConfig(cfg: MobileHudConfig): MobileHudConfig {
  return sanitizeMobileHudConfig(cfg);
}

export interface ComputedWidgetRect {
  centerX: number;
  centerY: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export function computeMobileHudWidgetRect(
  widgetId: MobileHudWidgetId,
  layout: MobileHudWidgetLayout,
  viewportWidth: number,
  viewportHeight: number,
  edgeMarginPx = 6,
): ComputedWidgetRect {
  const spec = MOBILE_HUD_WIDGET_SPECS[widgetId];
  const vw = Math.max(240, viewportWidth);
  const vh = Math.max(240, viewportHeight);
  const compactViewportScale = Math.min(1, vw / 360, vh / 360);
  const effectiveScale = layout.scale * compactViewportScale;
  const width = spec.baseWidth * effectiveScale;
  const height = spec.baseHeight * effectiveScale;

  const rawCx = (layout.xPct / 100) * vw;
  const rawCy = (layout.yPct / 100) * vh;

  const minCx = width / 2 + edgeMarginPx;
  const maxCx = Math.max(minCx, vw - width / 2 - edgeMarginPx);
  const minCy = height / 2 + edgeMarginPx;
  const maxCy = Math.max(minCy, vh - height / 2 - edgeMarginPx);

  const centerX = clamp(rawCx, minCx, maxCx);
  const centerY = clamp(rawCy, minCy, maxCy);

  return {
    centerX,
    centerY,
    left: centerX - width / 2,
    top: centerY - height / 2,
    right: centerX + width / 2,
    bottom: centerY + height / 2,
    width,
    height,
  };
}
