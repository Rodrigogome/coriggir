export type MobileHudStateKey = 'stowed' | 'flying';

export type MobileHudWidgetId =
  | 'joystick'
  | 'sprint'
  | 'jump'
  | 'inventory'
  | 'money'
  | 'settings'
  | 'kiteAction'
  | 'interact'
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
    baseWidth: 84,
    baseHeight: 84,
    states: ['stowed', 'flying'],
  },
  sprint: {
    id: 'sprint',
    label: 'Botão Correr',
    shortLabel: 'Correr',
    baseWidth: 44,
    baseHeight: 44,
    states: ['stowed', 'flying'],
  },
  jump: {
    id: 'jump',
    label: 'Botão Pular',
    shortLabel: 'Pular',
    baseWidth: 44,
    baseHeight: 44,
    states: ['stowed', 'flying'],
  },
  money: {
    id: 'money',
    label: 'Dinheiro (R$)',
    shortLabel: 'Dinheiro',
    baseWidth: 84,
    baseHeight: 34,
    states: ['stowed', 'flying'],
  },
  inventory: {
    id: 'inventory',
    label: 'Botão Inventário',
    shortLabel: 'Inventário',
    baseWidth: 42,
    baseHeight: 42,
    states: ['stowed', 'flying'],
  },
  settings: {
    id: 'settings',
    label: 'Botão Configurações',
    shortLabel: 'Config.',
    baseWidth: 42,
    baseHeight: 42,
    states: ['stowed', 'flying'],
  },
  kiteAction: {
    id: 'kiteAction',
    label: 'Empinar / Guardar Pipa',
    shortLabel: 'Empinar Pipa',
    baseWidth: 66,
    baseHeight: 66,
    states: ['stowed', 'flying'],
    note: 'Empinar Pipa sem pipa / Guardar Pipa no alto',
  },
  interact: {
    id: 'interact',
    label: 'Interação Contextual',
    shortLabel: 'Interagir',
    baseWidth: 82,
    baseHeight: 42,
    states: ['stowed', 'flying'],
    note: 'Aparece apenas perto de lojas, veículos ou objetos',
  },
  pull: {
    id: 'pull',
    label: 'Botão Puxar (deslizar = tenteio)',
    shortLabel: 'Puxar',
    baseWidth: 78,
    baseHeight: 78,
    states: ['flying'],
    note: 'Toque para puxar · deslize para os lados para dar tenteio',
  },
  spin: {
    id: 'spin',
    label: 'Botão Girar / Girando',
    shortLabel: 'Girando',
    baseWidth: 74,
    baseHeight: 38,
    states: ['flying'],
  },
  desbicar: {
    id: 'desbicar',
    label: 'Botão Desbicar',
    shortLabel: 'Desbicar',
    baseWidth: 74,
    baseHeight: 38,
    states: ['flying'],
  },
  reel: {
    id: 'reel',
    label: 'Botão Enrolar Linha',
    shortLabel: 'Enrolar',
    baseWidth: 74,
    baseHeight: 38,
    states: ['flying'],
  },
  descarregar: {
    id: 'descarregar',
    label: 'Botão Descarregar Linha',
    shortLabel: 'Descarregar',
    baseWidth: 82,
    baseHeight: 38,
    states: ['flying'],
  },
};

export const STOWED_WIDGET_IDS: readonly MobileHudWidgetId[] = [
  'joystick',
  'sprint',
  'jump',
  'kiteAction',
  'interact',
  'money',
  'inventory',
  'settings',
];

export const FLYING_WIDGET_IDS: readonly MobileHudWidgetId[] = [
  'joystick',
  'sprint',
  'jump',
  'kiteAction',
  'interact',
  'pull',
  'spin',
  'desbicar',
  'reel',
  'descarregar',
  'money',
  'inventory',
  'settings',
];

export function getWidgetIdsForHudState(state: MobileHudStateKey): readonly MobileHudWidgetId[] {
  return state === 'flying' ? FLYING_WIDGET_IDS : STOWED_WIDGET_IDS;
}

export function createDefaultStowedLayout(): MobileHudStateLayout {
  return {
    joystick: { xPct: 12, yPct: 83, scale: 1, opacity: 0.92 },
    sprint: { xPct: 33, yPct: 86, scale: 1, opacity: 0.92 },
    jump: { xPct: 47, yPct: 86, scale: 1, opacity: 0.94 },
    interact: { xPct: 66, yPct: 85, scale: 1, opacity: 0.95 },
    kiteAction: { xPct: 88, yPct: 83, scale: 1, opacity: 0.96 },
    money: { xPct: 58, yPct: 10, scale: 1, opacity: 0.95 },
    inventory: { xPct: 78, yPct: 10, scale: 1, opacity: 0.94 },
    settings: { xPct: 92, yPct: 10, scale: 1, opacity: 0.94 },
    // Unused in stowed state, kept for structural completeness
    pull: { xPct: 88, yPct: 83, scale: 1, opacity: 0.96 },
    spin: { xPct: 88, yPct: 59, scale: 1, opacity: 0.95 },
    desbicar: { xPct: 64, yPct: 62, scale: 1, opacity: 0.96 },
    reel: { xPct: 88, yPct: 45, scale: 1, opacity: 0.94 },
    descarregar: { xPct: 88, yPct: 31, scale: 1, opacity: 0.94 },
  };
}

export function createDefaultFlyingLayout(): MobileHudStateLayout {
  return {
    joystick: { xPct: 12, yPct: 83, scale: 1, opacity: 0.92 },
    sprint: { xPct: 33, yPct: 86, scale: 1, opacity: 0.92 },
    jump: { xPct: 47, yPct: 86, scale: 1, opacity: 0.92 },
    interact: { xPct: 63, yPct: 45, scale: 1, opacity: 0.94 },
    kiteAction: { xPct: 65, yPct: 84, scale: 1, opacity: 0.94 },
    money: { xPct: 58, yPct: 10, scale: 1, opacity: 0.95 },
    inventory: { xPct: 78, yPct: 10, scale: 1, opacity: 0.94 },
    settings: { xPct: 92, yPct: 10, scale: 1, opacity: 0.94 },
    pull: { xPct: 88, yPct: 83, scale: 1, opacity: 0.96 },
    spin: { xPct: 88, yPct: 59, scale: 1, opacity: 0.95 },
    desbicar: { xPct: 64, yPct: 62, scale: 1, opacity: 0.96 },
    reel: { xPct: 88, yPct: 45, scale: 1, opacity: 0.94 },
    descarregar: { xPct: 88, yPct: 31, scale: 1, opacity: 0.94 },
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

/**
 * Converte mensagens e instruções de teclado do motor para linguagem natural de toque
 * quando o jogador está no modo touch/mobile, preservando os textos originais no PC.
 */
export function formatHintForTouch(msg: string): string {
  if (!msg) return msg;
  let out = msg;
  out = out.replace(/Pressione\s+\[?E\]?\s+para\s+empinar\.?/gi, 'Toque em EMPINAR PIPA para lançar.');
  out = out.replace(/Pressione\s+\[?E\]?\s+para\s+lançar/gi, 'Toque em EMPINAR PIPA para lançar');
  out = out.replace(/·\s*\[?E\]?\s*Lançar/gi, '· Toque em EMPINAR PIPA');
  out = out.replace(/Aperte\s+\[?I\]?\s+para\s+equipar\s+no\s+inventário\.?/gi, 'Toque na mochila para equipar no inventário.');
  out = out.replace(/Aperte\s+\[?I\]?/gi, 'Toque na mochila');
  out = out.replace(/Aperte\s+\[?B\]?\s+para\s+pedalar\.?/gi, 'Toque no botão de interação para pedalar.');
  out = out.replace(/Segure\s+\[?T\]?\/PUXAR\s+ou\s+\[?B\]?\s+para\s+amarrar\.?/gi, 'Segure o botão de interação para puxar ou toque para amarrar.');
  out = out.replace(/Segure\s+\[?(?:G|E|B|V|R|K|T|F|H)\]?\s+para\s+/gi, 'Segure o botão de interação para ');
  out = out.replace(/Pressione\s+\[?(?:G|E|B|V|R|K|T|F|H)\]?\s+para\s+/gi, 'Toque no botão de interação para ');
  out = out.replace(/Saia do carro\s+\[?V\]?/gi, 'Saia do carro');
  out = out.replace(/Recolha sua pipa\s+\[?R\]?\s+ou solte\s+\[?K\]?/gi, 'Guarde sua pipa');
  out = out.replace(/Recolha sua pipa\s+\[?R\]?/gi, 'Guarde sua pipa');
  out = out.replace(/Aproxime-se do carro para entrar\s+\[?V\]?\s+ou vá ao ponto\s+\[?G\]?\s+para spawnar\.?/gi, 'Aproxime-se do carro para entrar ou do ponto para spawnar.');
  out = out.replace(/\[?V\]?\s*Entrar/gi, 'Toque para entrar');
  out = out.replace(/primeiro\s*\(\[?G\]?\)/gi, '');
  out = out.replace(/\[?T\]?\s*PUXAR LINHA\s*·\s*/gi, 'Toque para puxar linha · ');
  out = out.replace(/Aproxime-se da linha\s+\[?T\]?\s+ou use Bambu\s+\[?F\]?\s*\/\s*Marimba\s+\[?H\]?/gi, 'Aproxime-se para puxar ou use Bambu / Marimba');
  out = out.replace(/use Bambu\s+\[?F\]?\s+ou Marimba\s+\[?H\]?\s+para soltar!?/gi, 'toque no botão para usar Bambu ou Marimba!');
  out = out.replace(/Pegue no chão\s+\[?E\]?\s+ou puxe a linha\s+\[?T\]?/gi, 'Toque para pegar no chão ou puxar a linha');
  out = out.replace(/Equipe um Bambu\s+\[?1\/2\/3\]?/gi, 'Equipe um Bambu no inventário');
  out = out.replace(/\s*\[(?:[A-Z0-9]|1\/2\/3|Espaço)\]/g, '');
  out = out.replace(/\s{2,}/g, ' ').replace(/\s+([.!?,])/g, '$1').trim();
  return out;
}
