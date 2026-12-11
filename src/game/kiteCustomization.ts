export type StickId = 'spine' | 'upper' | 'lower';

export interface StickModification {
  lengthCm: number;
  thicknessMm: number;
  curvature: number; // -0.06..0.12 (meters normalized to 1m kite frame scale)
  archDownCm?: number; // 0..8.5 downward bow arch in kite plane (-Y), ONLY on upper & lower
  offsetY: number;   // -0.08..0.08 vertical shift
  offsetX: number;   // -0.06..0.06 horizontal shift
}

export type DownwardArchLevelId = 'reta' | 'leve' | 'curvada' | 'forte';

export const DOWNWARD_ARCH_PRESETS: ReadonlyArray<{
  id: DownwardArchLevelId;
  label: string;
  archDownCm: number;
}> = [
  { id: 'reta', label: 'Reta', archDownCm: 0 },
  { id: 'leve', label: 'Levemente curvada', archDownCm: 2.2 },
  { id: 'curvada', label: 'Curvada', archDownCm: 4.6 },
  { id: 'forte', label: 'Bastante curvada', archDownCm: 7.2 },
];

export function getDownwardArchLevelForCm(archDownCm?: number): DownwardArchLevelId {
  const val = Number.isFinite(archDownCm) ? Math.max(0, archDownCm!) : 0;
  let best = DOWNWARD_ARCH_PRESETS[0];
  let bestDiff = Infinity;
  for (const preset of DOWNWARD_ARCH_PRESETS) {
    const diff = Math.abs(val - preset.archDownCm);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = preset;
    }
  }
  return best.id;
}

export type RodFinishId =
  | 'bambu_natural'
  | 'bambu_tostado'
  | 'fibra_preta'
  | 'fibra_branca'
  | 'fibra_colorida'
  | 'envernizada';

export interface RodStyleConfig {
  finish: RodFinishId;
  spineColor?: string;
  upperColor?: string;
  lowerColor?: string;
}

export const ROD_FINISH_LABELS: Record<RodFinishId, string> = {
  bambu_natural: 'Bambu Natural',
  bambu_tostado: 'Bambu Tostado',
  fibra_preta: 'Fibra Preta',
  fibra_branca: 'Fibra Branca',
  fibra_colorida: 'Fibra Colorida',
  envernizada: 'Vareta Envernizada',
};

export interface KiteFrameConfig {
  presetId: string;
  bicoSizeCm: number; // 8..28 cm uncovered top bico height above upper horizontal stick
  spine: StickModification;
  upper: StickModification;
  lower: StickModification;
  rodStyle?: RodStyleConfig;
}

export type SilkShapeKind =
  | 'band'
  | 'circle'
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'stripe_v'
  | 'half'
  | 'chevron'
  | 'cross'
  | 'checker'
  | 'sunburst'
  | 'frame_border'
  | 'saltire'
  | 'bolt'
  | 'maltese'
  | 'hex_star'
  | 't_block'
  | 'h_block'
  | 'quadrants'
  | 'concentric_squares'
  | 'concentric_diamonds'
  | 'pinstripes'
  | 'tri_lattice'
  | 'pinwheel'
  | 'corner_tri'
  | 'radial_flame'
  | 'concentric_circles'
  | 'zigzag_bars'
  | 'compass_star'
  | 'harlequin'
  | 'lightning_split'
  | 'bracket_wings'
  | 'top_fan';

export const PERSONALIZAR_QUICK_COLORS: readonly string[] = [
  '#f8fafc',
  '#ef4444',
  '#facc15',
  '#22c55e',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f97316',
  '#0f172a',
];

export const PERSONALIZAR_EXTRA_SILK_COLORS: readonly string[] = [
  '#16a34a', // Verde Bandeira
  '#c084fc', // Lilás
  '#06b6d4', // Ciano
  '#84cc16', // Verde Limão
  '#1d4ed8', // Azul Royal
  '#dc2626', // Vermelho Vivo
  '#7c3aed', // Roxo Intenso
  '#881337', // Vinho
  '#db2777', // Rosa Choque
  '#0d9488', // Turquesa / Verde Água
  '#111827', // Preto Seda
  '#eab308', // Amarelo Ouro
  '#fb7185', // Coral / Salmão
  '#38bdf8', // Azul Celeste
];

export function getPersonalizarSilkColors(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...PERSONALIZAR_QUICK_COLORS, ...PERSONALIZAR_EXTRA_SILK_COLORS]) {
    const norm = raw.trim().toLowerCase();
    if (!seen.has(norm)) {
      seen.add(norm);
      out.push(norm);
    }
  }
  return out;
}

export interface SilkShape {
  id: string;
  kind: SilkShapeKind;
  color: string;
  x: number; // -1..1 across silk width
  y: number; // -1..1 across silk height
  scale: number; // uniform multiplier 0.25..2.5
  width: number; // 0.1..2.0
  height: number; // 0.1..2.0
  rotationDeg: number; // -180..180
}

export type KiteModelId =
  | 'tradicional'
  | 'peixinho'
  | 'raia'
  | 'flechinha'
  | 'raia_azul'
  | 'raia_veloster';

export type NoseOrnamentModelId = 'none' | 'pipinha_diamante';

export interface NoseOrnamentConfig {
  modelId: NoseOrnamentModelId;
  colorHex: string;
  verticalOffsetCm?: number; // -5..3.5 cm along central spine Y axis ONLY
  sizeScale?: number; // 0.6..1.6 proportional size multiplier
}

export interface NoseOrnamentSpec {
  id: NoseOrnamentModelId;
  name: string;
  subtitle: string;
}

export const NOSE_ORNAMENT_LIMITS = {
  minVerticalOffsetCm: -5.0,
  maxVerticalOffsetCm: 3.5,
  defaultVerticalOffsetCm: 0,
  minSizeScale: 0.6,
  maxSizeScale: 1.6,
  defaultSizeScale: 1.0,
} as const;

export const DEFAULT_NOSE_ORNAMENT: NoseOrnamentConfig = {
  modelId: 'none',
  colorHex: '#1d4ed8',
  verticalOffsetCm: NOSE_ORNAMENT_LIMITS.defaultVerticalOffsetCm,
  sizeScale: NOSE_ORNAMENT_LIMITS.defaultSizeScale,
};

export function supportsNoseOrnament(modelId: KiteModelId | null | undefined): boolean {
  return modelId === 'tradicional';
}

export const NOSE_ORNAMENT_CATALOG: readonly NoseOrnamentSpec[] = [
  {
    id: 'none',
    name: 'Sem Enfeite',
    subtitle: 'Bico limpo tradicional sem acessório superior.',
  },
  {
    id: 'pipinha_diamante',
    name: 'Mini Pipa Azul',
    subtitle: 'Mini pipa decorativa azul presa diretamente na ponta do bico da pipa comum.',
  },
];

export function isValidNoseOrnamentId(id: unknown): id is NoseOrnamentModelId {
  return id === 'none' || id === 'pipinha_diamante';
}

export function normalizeNoseOrnament(
  raw?: Partial<NoseOrnamentConfig> | null,
  modelId?: KiteModelId | null,
): NoseOrnamentConfig {
  if (modelId !== undefined && modelId !== null && !supportsNoseOrnament(modelId)) {
    return {
      modelId: 'none',
      colorHex: DEFAULT_NOSE_ORNAMENT.colorHex,
      verticalOffsetCm: NOSE_ORNAMENT_LIMITS.defaultVerticalOffsetCm,
      sizeScale: NOSE_ORNAMENT_LIMITS.defaultSizeScale,
    };
  }
  const rawVert = Number(raw?.verticalOffsetCm);
  const verticalOffsetCm = Number.isFinite(rawVert)
    ? Math.max(
        NOSE_ORNAMENT_LIMITS.minVerticalOffsetCm,
        Math.min(NOSE_ORNAMENT_LIMITS.maxVerticalOffsetCm, Math.round(rawVert * 10) / 10),
      )
    : NOSE_ORNAMENT_LIMITS.defaultVerticalOffsetCm;
  const rawSize = Number(raw?.sizeScale);
  const sizeScale = Number.isFinite(rawSize)
    ? Math.max(
        NOSE_ORNAMENT_LIMITS.minSizeScale,
        Math.min(NOSE_ORNAMENT_LIMITS.maxSizeScale, Math.round(rawSize * 100) / 100),
      )
    : NOSE_ORNAMENT_LIMITS.defaultSizeScale;
  return {
    modelId: isValidNoseOrnamentId(raw?.modelId) ? raw.modelId : 'none',
    colorHex:
      typeof raw?.colorHex === 'string' && raw.colorHex.trim().length > 0
        ? raw.colorHex
        : DEFAULT_NOSE_ORNAMENT.colorHex,
    verticalOffsetCm,
    sizeScale,
  };
}

export interface KiteCustomizationConfig {
  modelId?: KiteModelId;
  useClassicSilk: boolean;
  silkPatternId?: string | null;
  frame: KiteFrameConfig;
  silkBaseColor: string;
  shapes: SilkShape[];
  noseOrnament?: NoseOrnamentConfig;
}

export const FRAME_PRESETS: Array<{
  id: string;
  label: string;
  frame: KiteFrameConfig;
}> = [
  {
    id: 'tradicional',
    label: 'Tradicional 60×40',
    frame: {
      presetId: 'tradicional',
      bicoSizeCm: 16.8,
      spine: { lengthCm: 60, thicknessMm: 2.4, curvature: 0.0, offsetY: 0.0, offsetX: 0.0 },
      upper: { lengthCm: 40, thicknessMm: 1.8, curvature: 0.022, offsetY: 0.0, offsetX: 0.0 },
      lower: { lengthCm: 38, thicknessMm: 1.6, curvature: 0.02, offsetY: 0.0, offsetX: 0.0 },
    },
  },
  {
    id: 'carrapeta',
    label: 'Carrapeta',
    frame: {
      presetId: 'carrapeta',
      bicoSizeCm: 14.0,
      spine: { lengthCm: 57, thicknessMm: 2.3, curvature: 0.0, offsetY: 0.0, offsetX: 0.0 },
      upper: { lengthCm: 46, thicknessMm: 1.9, curvature: 0.032, offsetY: 0.012, offsetX: 0.0 },
      lower: { lengthCm: 43, thicknessMm: 1.7, curvature: 0.026, offsetY: -0.008, offsetX: 0.0 },
    },
  },
  {
    id: 'bico_ouro',
    label: 'Bico de Ouro',
    frame: {
      presetId: 'bico_ouro',
      bicoSizeCm: 22.0,
      spine: { lengthCm: 64, thicknessMm: 2.5, curvature: 0.0, offsetY: 0.0, offsetX: 0.0 },
      upper: { lengthCm: 42, thicknessMm: 1.9, curvature: 0.028, offsetY: -0.025, offsetX: 0.0 },
      lower: { lengthCm: 36, thicknessMm: 1.6, curvature: 0.022, offsetY: -0.018, offsetX: 0.0 },
    },
  },
  {
    id: 'murcha',
    label: 'Murcha / Reta',
    frame: {
      presetId: 'murcha',
      bicoSizeCm: 16.0,
      spine: { lengthCm: 58, thicknessMm: 2.2, curvature: 0.0, offsetY: 0.0, offsetX: 0.0 },
      upper: { lengthCm: 40, thicknessMm: 2.0, curvature: 0.004, offsetY: 0.0, offsetX: 0.0 },
      lower: { lengthCm: 34, thicknessMm: 1.7, curvature: 0.004, offsetY: -0.01, offsetX: 0.0 },
    },
  },
  {
    id: 'latao',
    label: 'Latão Envergado',
    frame: {
      presetId: 'latao',
      bicoSizeCm: 18.0,
      spine: { lengthCm: 70, thicknessMm: 2.6, curvature: 0.0, offsetY: 0.0, offsetX: 0.0 },
      upper: { lengthCm: 48, thicknessMm: 1.9, curvature: 0.055, offsetY: 0.006, offsetX: 0.0 },
      lower: { lengthCm: 44, thicknessMm: 1.7, curvature: 0.048, offsetY: -0.012, offsetX: 0.0 },
    },
  },
  {
    id: 'latao_grande',
    label: 'Pipão Latão 78×54',
    frame: {
      presetId: 'latao_grande',
      bicoSizeCm: 20.5,
      spine: { lengthCm: 78, thicknessMm: 2.8, curvature: 0.0, offsetY: 0.0, offsetX: 0.0 },
      upper: { lengthCm: 54, thicknessMm: 2.0, curvature: 0.062, offsetY: 0.008, offsetX: 0.0 },
      lower: { lengthCm: 48, thicknessMm: 1.8, curvature: 0.052, offsetY: -0.014, offsetX: 0.0 },
    },
  },
  {
    id: 'pipao_murcho',
    label: 'Pipão Latão Murcho 74×50',
    frame: {
      presetId: 'pipao_murcho',
      bicoSizeCm: 19.0,
      spine: { lengthCm: 74, thicknessMm: 2.5, curvature: 0.0, offsetY: 0.0, offsetX: 0.0 },
      upper: { lengthCm: 50, thicknessMm: 1.8, curvature: 0.024, offsetY: 0.0, offsetX: 0.0 },
      lower: { lengthCm: 45, thicknessMm: 1.6, curvature: 0.02, offsetY: -0.008, offsetX: 0.0 },
    },
  },
];

export function getModelId(cfg?: Partial<KiteCustomizationConfig> | null): KiteModelId {
  const id = cfg?.modelId;
  if (
    id === 'peixinho' ||
    id === 'raia' ||
    id === 'flechinha' ||
    id === 'raia_azul' ||
    id === 'raia_veloster' ||
    id === 'tradicional'
  ) {
    return id;
  }
  return 'tradicional';
}

export function isTwoStickEditableModel(modelId: KiteModelId): boolean {
  return modelId === 'raia' || modelId === 'raia_azul' || modelId === 'raia_veloster';
}

export function isFrameEditableModel(modelId: KiteModelId): boolean {
  return modelId === 'tradicional';
}

export function hasEditableRods(modelId: KiteModelId): boolean {
  return modelId === 'tradicional' || isTwoStickEditableModel(modelId);
}

export function getEditableSticksForModel(modelId: KiteModelId): readonly StickId[] {
  if (modelId === 'tradicional') return ['spine', 'upper', 'lower'];
  if (isTwoStickEditableModel(modelId)) return ['spine', 'upper'];
  return [];
}

export function cloneCustomization(cfg: KiteCustomizationConfig): KiteCustomizationConfig {
  const modelId = getModelId(cfg);
  return {
    modelId,
    useClassicSilk: cfg.useClassicSilk,
    silkPatternId: cfg.silkPatternId ?? null,
    silkBaseColor: cfg.silkBaseColor,
    frame: {
      presetId: cfg.frame.presetId,
      bicoSizeCm: cfg.frame.bicoSizeCm,
      spine: { ...cfg.frame.spine },
      upper: { ...cfg.frame.upper },
      lower: { ...cfg.frame.lower },
      rodStyle: cfg.frame.rodStyle ? { ...cfg.frame.rodStyle } : undefined,
    },
    shapes: cfg.shapes.map((s) => ({ ...s })),
    noseOrnament: normalizeNoseOrnament(cfg.noseOrnament, modelId),
  };
}

export function createDefaultCustomization(): KiteCustomizationConfig {
  return {
    modelId: 'tradicional',
    useClassicSilk: true,
    silkPatternId: null,
    frame: {
      ...FRAME_PRESETS[0].frame,
      spine: { ...FRAME_PRESETS[0].frame.spine },
      upper: { ...FRAME_PRESETS[0].frame.upper },
      lower: { ...FRAME_PRESETS[0].frame.lower },
    },
    silkBaseColor: '#f8fafc',
    shapes: [],
    noseOrnament: { ...DEFAULT_NOSE_ORNAMENT },
  };
}

export const RAIA_DEFAULT_SPINE_CM = 60;
export const RAIA_DEFAULT_UPPER_CM = 58;
export const RAIA_DEFAULT_ARCH_CM = 7.2;
export const RAIA_AZUL_DEFAULT_ARCH_CM = 6.2;
export const RAIA_VELOSTER_DEFAULT_SPINE_CM = 58;
export const RAIA_VELOSTER_DEFAULT_UPPER_CM = 64;
export const RAIA_VELOSTER_DEFAULT_ARCH_CM = 4.6;

export function createDefaultCustomizationForModel(modelId: KiteModelId): KiteCustomizationConfig {
  const base = createDefaultCustomization();
  base.modelId = modelId;
  if (modelId === 'peixinho') {
    base.silkBaseColor = '#669ec2';
    base.frame.presetId = 'peixinho';
  } else if (modelId === 'raia') {
    base.silkBaseColor = '#59c800';
    base.frame.presetId = 'raia';
    base.frame.spine = {
      ...base.frame.spine,
      lengthCm: RAIA_DEFAULT_SPINE_CM,
      thicknessMm: 2.2,
      curvature: 0,
      archDownCm: 0,
      offsetY: 0,
    };
    base.frame.upper = {
      ...base.frame.upper,
      lengthCm: RAIA_DEFAULT_UPPER_CM,
      thicknessMm: 1.8,
      curvature: 0,
      archDownCm: RAIA_DEFAULT_ARCH_CM,
      offsetY: 0,
    };
  } else if (modelId === 'raia_azul') {
    base.silkBaseColor = '#1d4ed8';
    base.frame.presetId = 'raia_azul';
    base.frame.spine = {
      ...base.frame.spine,
      lengthCm: RAIA_DEFAULT_SPINE_CM,
      thicknessMm: 2.2,
      curvature: 0,
      archDownCm: 0,
      offsetY: 0,
    };
    base.frame.upper = {
      ...base.frame.upper,
      lengthCm: RAIA_DEFAULT_UPPER_CM,
      thicknessMm: 1.8,
      curvature: 0,
      archDownCm: RAIA_AZUL_DEFAULT_ARCH_CM,
      offsetY: 0,
    };
    base.frame.rodStyle = {
      finish: 'fibra_colorida',
      spineColor: '#38bdf8',
      upperColor: '#38bdf8',
    };
  } else if (modelId === 'raia_veloster') {
    base.silkBaseColor = '#dc2626';
    base.frame.presetId = 'raia_veloster';
    base.frame.spine = {
      ...base.frame.spine,
      lengthCm: RAIA_VELOSTER_DEFAULT_SPINE_CM,
      thicknessMm: 2.1,
      curvature: 0,
      archDownCm: 0,
      offsetY: 0,
    };
    base.frame.upper = {
      ...base.frame.upper,
      lengthCm: RAIA_VELOSTER_DEFAULT_UPPER_CM,
      thicknessMm: 1.7,
      curvature: 0,
      archDownCm: RAIA_VELOSTER_DEFAULT_ARCH_CM,
      offsetY: 0.012,
    };
    base.frame.rodStyle = {
      finish: 'fibra_preta',
    };
  } else if (modelId === 'flechinha') {
    base.silkBaseColor = '#e64005';
    base.frame.presetId = 'flechinha';
  }
  return base;
}

const STORAGE_KEY = 'rei_da_pipa_custom_v1';

export function loadSavedCustomization(): KiteCustomizationConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultCustomization();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultCustomization();
    const parsed = JSON.parse(raw) as Partial<KiteCustomizationConfig>;
    const def = createDefaultCustomization();
    if (!parsed || !parsed.frame) return def;
    return {
      modelId: getModelId(parsed),
      useClassicSilk: parsed.useClassicSilk ?? true,
      silkPatternId:
        typeof parsed.silkPatternId === 'string' && parsed.silkPatternId.length > 0
          ? parsed.silkPatternId
          : null,
      silkBaseColor: typeof parsed.silkBaseColor === 'string' ? parsed.silkBaseColor : '#f8fafc',
      frame: {
        presetId: parsed.frame.presetId || def.frame.presetId,
        bicoSizeCm: Number(parsed.frame.bicoSizeCm ?? def.frame.bicoSizeCm),
        spine: { ...def.frame.spine, ...(parsed.frame.spine || {}) },
        upper: { ...def.frame.upper, ...(parsed.frame.upper || {}) },
        lower: { ...def.frame.lower, ...(parsed.frame.lower || {}) },
        rodStyle:
          parsed.frame.rodStyle && typeof parsed.frame.rodStyle.finish === 'string'
            ? { ...parsed.frame.rodStyle }
            : undefined,
      },
      shapes: Array.isArray(parsed.shapes)
        ? parsed.shapes.map((s, idx) => ({
            id: typeof s.id === 'string' ? s.id : `shape-${idx}`,
            kind: s.kind || 'band',
            color: typeof s.color === 'string' ? s.color : '#e11d48',
            x: Number(s.x ?? 0),
            y: Number(s.y ?? 0),
            scale: Number(s.scale ?? 1),
            width: Number(s.width ?? 0.6),
            height: Number(s.height ?? 0.3),
            rotationDeg: Number(s.rotationDeg ?? 0),
          }))
        : [],
      noseOrnament: normalizeNoseOrnament(parsed.noseOrnament, getModelId(parsed)),
    };
  } catch {
    return createDefaultCustomization();
  }
}

export function saveCustomizationToStorage(cfg: KiteCustomizationConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export interface ComputedFrameLayout {
  spineLength: number;
  upperWidth: number;
  lowerWidth: number;
  yTop: number;
  yUpper: number;
  yLower: number;
  yBot: number;
  spineOffsetX: number;
  upperOffsetX: number;
  lowerOffsetX: number;
  spineCurvature: number;
  upperBow: number;
  lowerBow: number;
  upperArchDown: number;
  lowerArchDown: number;
  spineRadius: number;
  upperRadius: number;
  lowerRadius: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Converts user-editable cm/mm frame parameters into exact normalized 3D kite coordinates
 * matching the default 60:40:38 Brazilian Pipa when default values are used.
 */
export function computeFrameLayout(frame: KiteFrameConfig): ComputedFrameLayout {
  const BASE_BICO_M = 0.168;
  const spineLen = clamp(frame.spine.lengthCm, 40, 88) / 100;
  const upperWidth = clamp(frame.upper.lengthCm, 22, 64) / 100;
  const lowerWidth = clamp(frame.lower.lengthCm, 20, 62) / 100;
  const bicoLen = clamp(frame.bicoSizeCm, 7, 30) / 100;

  const spineCenterY = clamp(frame.spine.offsetY, -0.08, 0.08);
  const baseTopY = spineLen * 0.5 + spineCenterY;
  const yBot = -spineLen * 0.5 + spineCenterY;

  // Anchor upper horizontal stick Y strictly from spineLen & upper.offsetY (INDEPENDENT of bicoSizeCm)
  const rawUpperY = baseTopY - BASE_BICO_M + clamp(frame.upper.offsetY, -0.07, 0.07);
  const yUpper = clamp(rawUpperY, yBot + 0.16, baseTopY - 0.055);

  // Lower horizontal stick defaults to -0.024 relative to spine center, shifted by lower.offsetY
  const rawLowerY = spineCenterY - 0.024 + clamp(frame.lower.offsetY, -0.10, 0.10);
  const yLower = clamp(rawLowerY, yBot + 0.075, yUpper - 0.065);

  // Only the vertical uncovered spine tip (yTop) changes when bicoSizeCm changes!
  const yTop = yUpper + bicoLen;

  const rawUpperArchDown = clamp(frame.upper.archDownCm ?? 0, 0, 8.5) / 100;
  const rawLowerArchDown = clamp(frame.lower.archDownCm ?? 0, 0, 8.5) / 100;
  const upperArchDown = Math.min(rawUpperArchDown, Math.max(0, (yUpper - yLower) * 0.65));
  const lowerArchDown = Math.min(rawLowerArchDown, Math.max(0, (yLower - yBot) * 0.65));

  return {
    spineLength: spineLen,
    upperWidth,
    lowerWidth,
    yTop,
    yUpper,
    yLower,
    yBot,
    spineOffsetX: clamp(frame.spine.offsetX, -0.06, 0.06),
    upperOffsetX: clamp(frame.upper.offsetX, -0.07, 0.07),
    lowerOffsetX: clamp(frame.lower.offsetX, -0.07, 0.07),
    spineCurvature: clamp(frame.spine.curvature, -0.06, 0.08),
    upperBow: clamp(frame.upper.curvature, -0.05, 0.11),
    lowerBow: clamp(frame.lower.curvature, -0.05, 0.11),
    upperArchDown,
    lowerArchDown,
    spineRadius: (clamp(frame.spine.thicknessMm, 1.0, 4.5) / 2.4) * 0.0038,
    upperRadius: (clamp(frame.upper.thicknessMm, 1.0, 4.5) / 1.8) * 0.0027,
    lowerRadius: (clamp(frame.lower.thicknessMm, 1.0, 4.5) / 1.6) * 0.0024,
  };
}

export interface RaiaLayout {
  modelId: 'raia' | 'raia_azul' | 'raia_veloster';
  spineLength: number;
  upperSpan: number;
  yTop: number;
  yBot: number;
  yWaist: number;
  halfW: number;
  archDownCm: number;
  upperOffsetY: number;
  archCrossY: number;
  archEndY: number;
  archApproachFrac: number;
  archCrossHandleFrac: number;
  upperConvex: number;
  lowerTaperPow: number;
  spineRadius: number;
  archRadius: number;
  exposedTipExt: number;
}

/**
 * Computes exact normalized 3D coordinates for Raia Verde, Raia Azul, and Raia Veloster
 * (strictly 2 sticks only: central straight spine + curved upper bow).
 * Supports height offset (`upper.offsetY`) along the spine without adding a 3rd rod.
 */
export function computeRaiaLayout(
  frame?: Partial<KiteFrameConfig> | null,
  modelIdInput?: KiteModelId,
): RaiaLayout {
  const raiaModel: 'raia' | 'raia_azul' | 'raia_veloster' =
    modelIdInput === 'raia_azul' || modelIdInput === 'raia_veloster'
      ? modelIdInput
      : frame?.presetId === 'raia_azul'
      ? 'raia_azul'
      : frame?.presetId === 'raia_veloster'
      ? 'raia_veloster'
      : 'raia';

  const defSpine = raiaModel === 'raia_veloster' ? RAIA_VELOSTER_DEFAULT_SPINE_CM : RAIA_DEFAULT_SPINE_CM;
  const defUpper = raiaModel === 'raia_veloster' ? RAIA_VELOSTER_DEFAULT_UPPER_CM : RAIA_DEFAULT_UPPER_CM;
  const defArch =
    raiaModel === 'raia_veloster'
      ? RAIA_VELOSTER_DEFAULT_ARCH_CM
      : raiaModel === 'raia_azul'
      ? RAIA_AZUL_DEFAULT_ARCH_CM
      : RAIA_DEFAULT_ARCH_CM;

  const rawSpine = Number(frame?.spine?.lengthCm ?? defSpine);
  const spineLenCm = clamp(
    Number.isFinite(rawSpine) && rawSpine > 0 ? rawSpine : defSpine,
    44,
    80,
  );
  const rawUpper = Number(frame?.upper?.lengthCm ?? defUpper);
  const upperSpanCm = clamp(
    Number.isFinite(rawUpper) && rawUpper > 0 ? rawUpper : defUpper,
    42,
    78,
  );
  const rawArch = frame?.upper?.archDownCm;
  const archDownCm = clamp(
    typeof rawArch === 'number' && Number.isFinite(rawArch) ? rawArch : defArch,
    0,
    9.5,
  );
  const upperOffsetY = clamp(
    Number.isFinite(Number(frame?.upper?.offsetY)) ? Number(frame?.upper?.offsetY) : 0,
    -0.08,
    0.08,
  );

  const spineLength = spineLenCm / 100;
  const upperSpan = upperSpanCm / 100;
  const yTop = spineLength * 0.5;
  const yBot = -spineLength * 0.5;
  const halfW = upperSpan * 0.5;
  const spineScale = spineLength / 0.60;

  const yWaist =
    raiaModel === 'raia_veloster'
      ? 0.068 * spineScale
      : raiaModel === 'raia_azul'
      ? 0.0
      : 0.02 * spineScale;
  const upperRange = Math.max(0.06, yTop - yWaist);
  const archNorm = archDownCm / 9.5; // 0..1

  const baseCrossY =
    raiaModel === 'raia_veloster'
      ? yTop - (0.14 - 0.035 * archNorm) * spineLength
      : yTop - (0.165 - 0.042 * archNorm) * spineLength;

  const archCrossY = clamp(
    baseCrossY + upperOffsetY,
    yWaist + 0.062 * spineScale,
    yTop - 0.026,
  );

  const baseEndFrac = raiaModel === 'raia_veloster' ? 0.34 - 0.20 * archNorm : 0.42 - 0.25 * archNorm;
  const baseEndY = yWaist + Math.max(0.042 * spineScale, baseEndFrac * upperRange);
  const archEndY = clamp(
    baseEndY + upperOffsetY * 0.72,
    yWaist + 0.018 * spineScale,
    archCrossY - 0.028,
  );

  const archApproachFrac = Math.max(0.18, 0.44 - archNorm * 0.22);
  const archCrossHandleFrac =
    raiaModel === 'raia_veloster' ? 0.40 + archNorm * 0.07 : 0.44 + archNorm * 0.08;
  const upperConvex =
    raiaModel === 'raia_veloster'
      ? 0.010 + archNorm * 0.020
      : raiaModel === 'raia_azul'
      ? 0.008 + archNorm * 0.016
      : 0.008 + archNorm * 0.026;

  const lowerTaperPow =
    raiaModel === 'raia_veloster' ? 1.48 : raiaModel === 'raia_azul' ? 1.0 : 1.03;

  const spineThick = clamp(Number(frame?.spine?.thicknessMm ?? 2.2) || 2.2, 1.0, 4.5);
  const archThick = clamp(Number(frame?.upper?.thicknessMm ?? 1.8) || 1.8, 1.0, 4.5);

  return {
    modelId: raiaModel,
    spineLength,
    upperSpan,
    yTop,
    yBot,
    yWaist,
    halfW,
    archDownCm,
    upperOffsetY,
    archCrossY,
    archEndY,
    archApproachFrac,
    archCrossHandleFrac,
    upperConvex,
    lowerTaperPow,
    spineRadius: 0.0022 * (0.78 + ((spineThick - 1.0) / 3.5) * 0.46),
    archRadius: 0.0018 * (0.78 + ((archThick - 1.0) / 3.5) * 0.46),
    exposedTipExt: raiaModel === 'raia_azul' ? 0.011 : 0,
  };
}

export function raiaHalfWidthAtY(layout: RaiaLayout, yNorm: number): number {
  if (yNorm >= layout.yWaist) {
    const t = clamp((layout.yTop - yNorm) / Math.max(0.001, layout.yTop - layout.yWaist), 0, 1);
    const swept = layout.modelId === 'raia_veloster' ? Math.pow(t, 0.88) : t;
    const curve = Math.sin(t * Math.PI) * layout.upperConvex;
    return Math.max(0.002, layout.halfW * swept + curve);
  }
  const t = clamp((yNorm - layout.yBot) / Math.max(0.001, layout.yWaist - layout.yBot), 0, 1);
  return Math.max(0.002, layout.halfW * Math.pow(t, layout.lowerTaperPow));
}

let shapeIdSeq = 1;

export function createSilkShape(kind: SilkShapeKind, color = '#ef4444'): SilkShape {
  const id = `shape-${Date.now()}-${shapeIdSeq++}`;
  const defaults: Record<SilkShapeKind, Partial<SilkShape>> = {
    band: { x: 0, y: 0.25, width: 1.9, height: 0.34, rotationDeg: 0 },
    stripe_v: { x: 0, y: 0, width: 0.34, height: 1.9, rotationDeg: 0 },
    circle: { x: 0, y: 0.05, width: 0.6, height: 0.6, rotationDeg: 0 },
    triangle: { x: 0, y: 0.1, width: 0.72, height: 0.72, rotationDeg: 0 },
    diamond: { x: 0, y: 0.0, width: 0.68, height: 0.85, rotationDeg: 0 },
    star: { x: 0, y: 0.15, width: 0.66, height: 0.66, rotationDeg: 0 },
    half: { x: -0.5, y: 0, width: 1.0, height: 2.0, rotationDeg: 0 },
    chevron: { x: 0, y: 0.1, width: 1.75, height: 0.56, rotationDeg: 0 },
    cross: { x: 0, y: 0.02, width: 1.85, height: 1.85, rotationDeg: 0 },
    checker: { x: 0, y: 0.05, width: 1.15, height: 1.15, rotationDeg: 0 },
    sunburst: { x: 0, y: 0.1, width: 1.5, height: 1.5, rotationDeg: 0 },
    frame_border: { x: 0, y: 0, width: 1.94, height: 1.94, rotationDeg: 0 },
    saltire: { x: 0, y: 0.02, width: 2.0, height: 2.0, rotationDeg: 0 },
    bolt: { x: 0, y: 0.04, width: 0.65, height: 1.35, rotationDeg: 0 },
    maltese: { x: 0, y: 0.06, width: 0.88, height: 0.88, rotationDeg: 0 },
    hex_star: { x: 0, y: 0.08, width: 0.96, height: 0.96, rotationDeg: 0 },
    t_block: { x: 0, y: 0.0, width: 1.92, height: 1.92, rotationDeg: 0 },
    h_block: { x: 0, y: 0.0, width: 1.92, height: 1.92, rotationDeg: 0 },
    quadrants: { x: 0, y: 0.0, width: 2.0, height: 2.0, rotationDeg: 0 },
    concentric_squares: { x: 0, y: 0.06, width: 1.48, height: 1.48, rotationDeg: 0 },
    concentric_diamonds: { x: 0, y: 0.04, width: 1.65, height: 1.65, rotationDeg: 0 },
    pinstripes: { x: 0, y: 0.0, width: 2.0, height: 2.0, rotationDeg: 0 },
    tri_lattice: { x: 0, y: 0.04, width: 1.96, height: 1.96, rotationDeg: 0 },
    pinwheel: { x: 0, y: 0.06, width: 1.96, height: 1.96, rotationDeg: 0 },
    corner_tri: { x: -0.5, y: 0.5, width: 1.0, height: 1.0, rotationDeg: 0 },
    radial_flame: { x: 0, y: 0.04, width: 1.85, height: 1.85, rotationDeg: 0 },
    concentric_circles: { x: 0, y: 0.04, width: 1.56, height: 1.56, rotationDeg: 0 },
    zigzag_bars: { x: 0, y: 0.04, width: 2.0, height: 0.44, rotationDeg: 0 },
    compass_star: { x: 0, y: 0.04, width: 1.24, height: 1.24, rotationDeg: 0 },
    harlequin: { x: 0, y: 0.0, width: 2.0, height: 2.0, rotationDeg: 0 },
    lightning_split: { x: 0, y: 0.0, width: 2.0, height: 2.0, rotationDeg: 0 },
    bracket_wings: { x: 0, y: 0.02, width: 1.92, height: 1.88, rotationDeg: 0 },
    top_fan: { x: 0, y: 0.0, width: 2.0, height: 2.0, rotationDeg: 0 },
  };
  const d = defaults[kind];
  return {
    id,
    kind,
    color,
    x: d.x ?? 0,
    y: d.y ?? 0,
    scale: 1.0,
    width: d.width ?? 0.6,
    height: d.height ?? 0.6,
    rotationDeg: d.rotationDeg ?? 0,
  };
}

export const PERSONALIZAR_UI_SHAPE_KINDS: readonly SilkShapeKind[] = [
  'band',
  'stripe_v',
  'circle',
  'triangle',
  'diamond',
  'star',
  'half',
  'chevron',
  'cross',
  'checker',
  'sunburst',
  'frame_border',
];

export const SHAPE_LABELS: Record<SilkShapeKind, string> = {
  band: 'Faixa Horizontal',
  stripe_v: 'Faixa Vertical',
  circle: 'Círculo',
  triangle: 'Triângulo',
  diamond: 'Losango',
  star: 'Estrela',
  half: 'Metade / Bloco',
  chevron: 'Corte em V',
  cross: 'Cruz / Cruzeiro',
  checker: 'Xadrez',
  sunburst: 'Raios Solares',
  frame_border: 'Borda / Moldura',
  saltire: 'Cruz em X',
  bolt: 'Raio',
  maltese: 'Cruz de Malta',
  hex_star: 'Estrela 6 Pontas',
  t_block: 'Bloco em T',
  h_block: 'Bloco em H',
  quadrants: 'Quatro Quadrantes',
  concentric_squares: 'Quadrados Concêntricos',
  concentric_diamonds: 'Losangos Concêntricos',
  pinstripes: 'Listras Finas',
  tri_lattice: 'Mosaico Triangular',
  pinwheel: 'Catavento / Leque',
  corner_tri: 'Triângulo de Canto',
  radial_flame: 'Chamas Tribais',
  concentric_circles: 'Círculos Concêntricos',
  zigzag_bars: 'Zigue-Zague Serrilhado',
  compass_star: 'Rosa dos Ventos',
  harlequin: 'Losangos Arlequim',
  lightning_split: 'Divisão em Raio Z',
  bracket_wings: 'Asas Laterais',
  top_fan: 'Leque Superior',
};

export interface UndoRedoHistory<T> {
  past: T[];
  present: T;
  future: T[];
}

export function pushHistoryState<T>(
  hist: UndoRedoHistory<T>,
  nextPresent: T,
  maxDepth = 40,
): UndoRedoHistory<T> {
  const nextPast = [...hist.past, hist.present];
  if (nextPast.length > maxDepth) {
    nextPast.shift();
  }
  return {
    past: nextPast,
    present: nextPresent,
    future: [],
  };
}

export function undoHistoryState<T>(hist: UndoRedoHistory<T>): UndoRedoHistory<T> {
  if (hist.past.length === 0) return hist;
  const previous = hist.past[hist.past.length - 1];
  return {
    past: hist.past.slice(0, -1),
    present: previous,
    future: [hist.present, ...hist.future],
  };
}

export function redoHistoryState<T>(hist: UndoRedoHistory<T>): UndoRedoHistory<T> {
  if (hist.future.length === 0) return hist;
  const next = hist.future[0];
  return {
    past: [...hist.past, hist.present],
    present: next,
    future: hist.future.slice(1),
  };
}
