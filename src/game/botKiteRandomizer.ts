import {
  cloneCustomization,
  createDefaultCustomizationForModel,
  FRAME_PRESETS,
  getPersonalizarSilkColors,
  ROD_FINISH_LABELS,
  SHAPE_LABELS,
  type KiteCustomizationConfig,
  type KiteFrameConfig,
  type KiteModelId,
  type RodFinishId,
  type SilkShape,
  type SilkShapeKind,
} from './kiteCustomization';
import { KITE_CATALOG, kiteHasRabiola } from './kiteInventory';
import { LINE_SHOP_ORDER } from './kiteLineTypes';
import { classifyEntityToMapZone } from './mapPartition';
import type { BotPlacementSpec, PlayableMapId } from './types';

import {
  BOT_SILK_PALETTES,
  BOT_SILK_PATTERNS,
  BOT_SOLID_SILK_PATTERN_ID,
  mkSilkShape as mkShape,
  type BotSilkPalette,
  type BotSilkPatternDef,
} from './silkPatternCatalog';
import { SEDA_CATALOG } from './shopCatalog';

export {
  BOT_SILK_PALETTES,
  BOT_SILK_PATTERNS,
  BOT_SOLID_SILK_PATTERN_ID,
  type BotSilkPalette,
  type BotSilkPatternDef,
};

export const PIPAO_LATAO_PRESET_KEY = 'pipao_latao';

export type BotKiteCategory =
  | 'tradicional'
  | 'pipao'
  | 'raia'
  | 'raia_veloster'
  | 'flechinha'
  | 'peixinho';

export const ALL_BOT_KITE_CATEGORIES: readonly BotKiteCategory[] = [
  'tradicional',
  'pipao',
  'raia',
  'raia_veloster',
  'flechinha',
  'peixinho',
];

export function isPipaoLataoBot(spec?: Partial<BotPlacementSpec> | null): boolean {
  return spec?.presetKey === PIPAO_LATAO_PRESET_KEY;
}

export const BOT_RABIOLA_PALETTES: readonly (readonly string[])[] = [
  ['#16a34a', '#15803d', '#22c55e'], // Verde
  ['#f8fafc', '#e2e8f0', '#ffffff'], // Branca
  ['#111827', '#1f2937', '#090b0f'], // Preta
  ['#dc2626', '#ef4444', '#b91c1c'], // Vermelha
  ['#2563eb', '#1d4ed8', '#3b82f6'], // Azul
  ['#16a34a', '#f8fafc'],            // Verde & Branca
  ['#dc2626', '#111827'],            // Vermelha & Preta
  ['#2563eb', '#f8fafc'],            // Azul & Branca
  ['#16a34a', '#facc15', '#2563eb'], // Brasil
  ['#f8fafc', '#111827'],            // Preta & Branca
  ['#7c3aed', '#84cc16'],            // Roxo & Limão
  ['#06b6d4', '#ec4899'],            // Ciano & Rosa
];

export const BOT_COLOR_LINE_IDS: readonly string[] = LINE_SHOP_ORDER;

export function pickBotRabiolaPalette(rng: () => number = Math.random): string[] {
  const pal = pickFrom(BOT_RABIOLA_PALETTES, rng);
  return [...pal];
}

export function pickBotLineId(rng: () => number = Math.random): string {
  return pickFrom(BOT_COLOR_LINE_IDS, rng);
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return [128, 128, 128];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = parseHexRgb(a);
  const [r2, g2, b2] = parseHexRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

/**
 * Picks a high-contrast color from Personalizar colors without destroying pattern readability.
 */
function pickContrastingColor(
  bgHex: string,
  pool: readonly string[],
  rng: () => number,
  exclude: readonly string[] = [],
): string {
  const lumBg = relativeLuminance(bgHex);
  const normEx = new Set(exclude.map((c) => c.toLowerCase()));
  const strong = pool.filter((c) => {
    const lc = c.toLowerCase();
    if (lc === bgHex.toLowerCase() || normEx.has(lc)) return false;
    return Math.abs(relativeLuminance(c) - lumBg) >= 0.20 || colorDistance(c, bgHex) >= 145;
  });
  if (strong.length > 0) return pickFrom(strong, rng);
  const fallback = pool.filter((c) => c.toLowerCase() !== bgHex.toLowerCase() && !normEx.has(c.toLowerCase()));
  return fallback.length > 0 ? pickFrom(fallback, rng) : lumBg > 0.45 ? '#111827' : '#f8fafc';
}

/**
 * Builds a dynamic palette anchored in BOT_SILK_PALETTES or freshly composed from
 * `getPersonalizarSilkColors()` so any colors added to Personalizar automatically appear on bots.
 */
export function buildBotPaletteFromPersonalizar(rng: () => number): BotSilkPalette {
  const colors = getPersonalizarSilkColors();
  const base = pickFrom(colors, rng);
  const primary = pickContrastingColor(base, colors, rng);
  const secondary = pickContrastingColor(primary, colors, rng, [base]);
  const highlight = pickContrastingColor(base, ['#ffffff', '#facc15', '#111827', ...colors], rng, [
    base,
    primary,
  ]);
  return {
    id: `pers_${base.slice(1)}_${primary.slice(1)}`,
    label: 'Personalizar Combinada',
    base,
    primary,
    secondary,
    highlight,
    rodAccent: primary,
  };
}



const PATTERNED_BOT_SILKS: readonly BotSilkPatternDef[] = BOT_SILK_PATTERNS.filter(
  (pt) => !pt.isSolid,
);

const CORE_PATTERN_SHAPE_KINDS = new Set<SilkShapeKind>([
  'band',
  'circle',
  'triangle',
  'diamond',
  'star',
  'stripe_v',
  'half',
  'chevron',
  'cross',
  'checker',
  'sunburst',
  'saltire',
  'bolt',
  'maltese',
  'hex_star',
  't_block',
  'h_block',
  'quadrants',
  'concentric_squares',
  'concentric_diamonds',
  'pinstripes',
  'tri_lattice',
  'pinwheel',
  'corner_tri',
  'radial_flame',
  'concentric_circles',
  'zigzag_bars',
  'compass_star',
  'harlequin',
  'lightning_split',
  'bracket_wings',
  'top_fan',
]);

/**
 * Automatically picks up any future `SilkShapeKind` added to Personalizar (`SHAPE_LABELS`)
 * so bots leverage future shapes automatically without needing duplicate catalog registration.
 */
export function getAvailableBotSilkPatterns(): readonly BotSilkPatternDef[] {
  const dynamicExtras: BotSilkPatternDef[] = [];
  for (const kind of Object.keys(SHAPE_LABELS) as SilkShapeKind[]) {
    if (!CORE_PATTERN_SHAPE_KINDS.has(kind) && kind !== 'frame_border') {
      dynamicExtras.push({
        id: `auto_${kind}`,
        label: `Personalizar: ${SHAPE_LABELS[kind]}`,
        buildShapes: (p) => [
          mkShape(`auto-${kind}-main`, kind, p.primary, 0, 0.04, 1.15, 1.15, 0),
          mkShape(`auto-${kind}-acc`, 'diamond', p.secondary, 0, 0.04, 0.36, 0.36, 0),
        ],
      });
    }
  }
  return dynamicExtras.length > 0
    ? [...PATTERNED_BOT_SILKS, ...dynamicExtras]
    : PATTERNED_BOT_SILKS;
}

export const ALL_ROD_FINISHES: readonly RodFinishId[] = Object.keys(
  ROD_FINISH_LABELS,
) as RodFinishId[];

function pickFrom<T>(arr: readonly T[], rng: () => number): T {
  const r = Math.max(0, Math.min(0.999999, rng()));
  return arr[Math.floor(r * arr.length)];
}

export interface GeneratedBotKiteBundle {
  modelId: KiteModelId;
  category: BotKiteCategory;
  patternId: string;
  isSolidSilk: boolean;
  paletteId: string;
  rodFinish: RodFinishId;
  rabiolaMeters: number;
  rabiolaPalette: string[];
  kiteScale: number;
  lineId: string;
  customization: KiteCustomizationConfig;
  signature: string;
}

const STANDARD_TRADICIONAL_PRESETS = FRAME_PRESETS.filter(
  (p) => p.id === 'tradicional' || p.id === 'carrapeta' || p.id === 'bico_ouro' || p.id === 'murcha',
);

const LATAO_FRAME_PRESETS = FRAME_PRESETS.filter(
  (p) => p.id === 'latao' || p.id === 'latao_grande' || p.id === 'pipao_murcho',
);

export function buildBotFrameWithRodStyle(
  modelId: KiteModelId,
  palette: BotSilkPalette,
  rodFinish: RodFinishId,
  rng: () => number,
  isPipaoLatao = false,
  isPipaoCategory = isPipaoLatao || modelId === 'tradicional',
): KiteFrameConfig {
  const baseDef = createDefaultCustomizationForModel(modelId);
  const tradPool = isPipaoLatao
    ? LATAO_FRAME_PRESETS.length > 0
      ? LATAO_FRAME_PRESETS
      : FRAME_PRESETS
    : isPipaoCategory
    ? FRAME_PRESETS
    : STANDARD_TRADICIONAL_PRESETS.length > 0
    ? STANDARD_TRADICIONAL_PRESETS
    : FRAME_PRESETS;

  const preset =
    modelId === 'tradicional'
      ? cloneCustomization({ ...baseDef, frame: pickFrom(tradPool, rng).frame }).frame
      : {
          ...baseDef.frame,
          spine: { ...baseDef.frame.spine },
          upper: { ...baseDef.frame.upper },
          lower: { ...baseDef.frame.lower },
        };

  if (modelId === 'tradicional' && (isPipaoLatao || isPipaoCategory)) {
    // Pipão brasileiro de combate: grande, corpo largo/quadrado, bico pequeno pontudo e varetas coerentes
    const upperLen = Number((50 + rng() * 8).toFixed(1)); // 50..58 cm
    const lowerLen = Number(
      Math.max(45, Math.min(54, upperLen * (0.89 + rng() * 0.06))).toFixed(1),
    );
    const spineLen = Number((67 + rng() * 9).toFixed(1)); // 67..76 cm
    preset.presetId = 'pipao_combate';
    preset.spine.lengthCm = spineLen;
    preset.spine.curvature = 0;
    preset.spine.offsetX = 0;
    preset.spine.offsetY = 0;
    preset.upper.lengthCm = upperLen;
    preset.upper.offsetX = 0;
    preset.upper.offsetY = Number((0.036 + rng() * 0.024).toFixed(3));
    preset.upper.curvature = Number((0.022 + rng() * 0.028).toFixed(3));
    preset.lower.lengthCm = lowerLen;
    preset.lower.offsetX = 0;
    preset.lower.offsetY = Number((-0.052 + rng() * 0.024).toFixed(3));
    preset.lower.curvature = Number((0.018 + rng() * 0.024).toFixed(3));
    preset.bicoSizeCm = Number((9.5 + rng() * 4.0).toFixed(1)); // 9.5..13.5 cm
  }

  // Safe realistic stick thickness & arch bow tweaks
  const spineThickDelta = (rng() - 0.5) * 0.8;
  const upperThickDelta = (rng() - 0.5) * 0.6;
  const lowerThickDelta = (rng() - 0.5) * 0.5;
  preset.spine.thicknessMm = Number(
    Math.max(1.8, Math.min(3.3, preset.spine.thicknessMm + spineThickDelta)).toFixed(2),
  );
  preset.upper.thicknessMm = Number(
    Math.max(1.5, Math.min(2.6, preset.upper.thicknessMm + upperThickDelta)).toFixed(2),
  );
  preset.lower.thicknessMm = Number(
    Math.max(1.4, Math.min(2.4, preset.lower.thicknessMm + lowerThickDelta)).toFixed(2),
  );

  if (modelId !== 'tradicional') {
    preset.upper.curvature = Number((0.012 + rng() * 0.028).toFixed(3));
  }

  preset.rodStyle = {
    finish: rodFinish,
    spineColor:
      rodFinish === 'fibra_colorida'
        ? palette.rodAccent
        : rodFinish === 'fibra_preta'
        ? '#181c22'
        : rodFinish === 'fibra_branca'
        ? '#f1f5f9'
        : undefined,
    upperColor:
      rodFinish === 'fibra_colorida'
        ? palette.primary
        : rodFinish === 'fibra_preta'
        ? '#1e242c'
        : rodFinish === 'fibra_branca'
        ? '#f8fafc'
        : undefined,
    lowerColor:
      rodFinish === 'fibra_colorida'
        ? palette.secondary
        : rodFinish === 'fibra_preta'
        ? '#1e242c'
        : rodFinish === 'fibra_branca'
        ? '#f8fafc'
        : undefined,
  };

  return preset;
}

function modelIdToBotCategory(modelId: KiteModelId, kiteScale?: number): BotKiteCategory {
  if (modelId === 'tradicional') {
    return (kiteScale ?? 2.6) >= 2.5 ? 'pipao' : 'tradicional';
  }
  return modelId;
}

export function resolveBotRabiolaMeters(
  modelId: KiteModelId,
  randomRabiola: boolean,
  fixedRabiolaMeters: number | undefined,
  rng: () => number,
  isPipaoLatao = false,
  category: BotKiteCategory = modelIdToBotCategory(modelId),
): number {
  if (!kiteHasRabiola(modelId)) {
    return 0;
  }
  if (!randomRabiola && typeof fixedRabiolaMeters === 'number' && Number.isFinite(fixedRabiolaMeters)) {
    const minM = isPipaoLatao ? 50 : 1;
    return Math.max(minM, Math.min(90, Math.round(fixedRabiolaMeters)));
  }
  if (isPipaoLatao) {
    // Pipão Latão sempre carrega um rabiolão imponente entre 50 e 80 metros
    return 50 + Math.floor(rng() * 31);
  }
  if (!randomRabiola) {
    if (category === 'pipao') return 52;
    if (category === 'tradicional') return 16;
    return KITE_CATALOG[modelId].baseRabiolaMeters;
  }
  if (modelId === 'peixinho') {
    return 4 + Math.floor(rng() * 6); // 4..9m
  }
  if (modelId === 'flechinha') {
    return 5 + Math.floor(rng() * 6); // 5..10m
  }
  if (category === 'tradicional') {
    // Pipa tradicional usa rabiola proporcional clássica (12..24m)
    return 12 + Math.floor(rng() * 13);
  }
  // Pipões de combate usam rabiolões compridos (45..78m)
  return 45 + Math.floor(rng() * 34);
}

const SOLID_SILK_ROLL_CHANCE = 0.22;

/**
 * Generates a genuinely distinct, randomized kite setup (category/model, solid vs patterned silk,
 * reference pattern, contrasting Personalizar colors, rods, rabiola) respecting F10 overrides.
 */
export function generateBotKiteBundle(options: {
  spec?: Partial<BotPlacementSpec>;
  mapId?: PlayableMapId;
  forcedModelId?: KiteModelId;
  forcedCategory?: BotKiteCategory;
  avoidModelId?: KiteModelId;
  usedSignatures?: Set<string>;
  rng?: () => number;
}): GeneratedBotKiteBundle {
  const rng = options.rng ?? Math.random;
  const spec = options.spec;
  const used = options.usedSignatures;
  const pipaoLatao = isPipaoLataoBot(spec);
  const isCanavial =
    options.mapId === 'pipao_rabioludo' ||
    (spec !== undefined &&
      classifyEntityToMapZone(spec.x ?? 0, spec.z ?? 0, spec.id) === 'pipao_rabioludo');

  const allowRandomModel = !pipaoLatao && !isCanavial && spec?.randomModel === true;
  const allowRandomCustom = spec?.randomCustomization !== false;
  const allowRandomRods = spec?.randomRods !== false && allowRandomCustom;
  const allowRandomPattern = spec?.randomPattern !== false && allowRandomCustom;
  const allowRandomColors = spec?.randomColors !== false && allowRandomCustom;
  const allowRandomRabiola = spec?.randomRabiola !== false;

  const chooseCategory = (): BotKiteCategory => {
    if (pipaoLatao) return 'pipao';
    if (isCanavial) {
      if (options.forcedCategory === 'tradicional') return 'tradicional';
      if (typeof spec?.kiteScale === 'number' && spec.kiteScale < 2.5) {
        return 'tradicional';
      }
      return 'pipao';
    }
    if (options.forcedCategory) return options.forcedCategory;
    if (options.forcedModelId) {
      if (options.forcedModelId === 'tradicional') {
        if (typeof spec?.kiteScale === 'number' && spec.kiteScale < 2.5) {
          return 'tradicional';
        }
        return 'pipao';
      }
      return modelIdToBotCategory(options.forcedModelId, spec?.kiteScale);
    }
    if (!allowRandomModel && spec?.modelId) {
      return modelIdToBotCategory(spec.modelId, spec.kiteScale);
    }
    // Livre aleatório: sorteia entre todas as categorias permitidas
    const pool = options.avoidModelId
      ? ALL_BOT_KITE_CATEGORIES.filter((c) => {
          const m: KiteModelId = c === 'pipao' ? 'tradicional' : c;
          return m !== options.avoidModelId;
        })
      : ALL_BOT_KITE_CATEGORIES;
    return pickFrom(pool.length > 0 ? pool : ALL_BOT_KITE_CATEGORIES, rng);
  };

  const chosenCategory = chooseCategory();
  const chosenModel: KiteModelId = isCanavial
    ? 'tradicional'
    : options.forcedModelId && !pipaoLatao
    ? options.forcedModelId
    : !allowRandomModel && spec?.modelId && !pipaoLatao && !options.forcedCategory
    ? spec.modelId
    : chosenCategory === 'pipao'
    ? 'tradicional'
    : chosenCategory;
  const isPipaoCat = chosenCategory === 'pipao';

  const resolvedScale =
    !allowRandomModel && typeof spec?.kiteScale === 'number' && Number.isFinite(spec.kiteScale)
      ? isPipaoCat
        ? Math.max(2.55, spec.kiteScale)
        : spec.kiteScale
      : pipaoLatao || isPipaoCat
      ? Number((2.58 + rng() * 0.24).toFixed(2))
      : chosenCategory === 'tradicional'
      ? Number((2.16 + rng() * 0.18).toFixed(2))
      : Number((2.08 + rng() * 0.18).toFixed(2));

  const resolvedLineId = spec?.lineId ?? pickBotLineId(rng);
  const resolvedRabPalette =
    Array.isArray(spec?.rabiolaPalette) && spec.rabiolaPalette.length > 0
      ? [...spec.rabiolaPalette]
      : pickBotRabiolaPalette(rng);

  // If user locked full custom object and disabled customization randomization, preserve it cleanly
  if (
    !allowRandomCustom &&
    !allowRandomRods &&
    !allowRandomPattern &&
    !allowRandomColors &&
    spec?.customization
  ) {
    const cloned = cloneCustomization(spec.customization);
    cloned.modelId = chosenModel;
    const rodFinish = cloned.frame.rodStyle?.finish ?? 'bambu_natural';
    const rab = resolveBotRabiolaMeters(
      chosenModel,
      allowRandomRabiola,
      spec.fixedRabiolaMeters,
      rng,
      pipaoLatao,
      chosenCategory,
    );
    const sig = `${chosenCategory}|custom|${cloned.silkBaseColor}|${rodFinish}`;
    used?.add(sig);
    return {
      modelId: chosenModel,
      category: chosenCategory,
      patternId: cloned.shapes.length === 0 ? BOT_SOLID_SILK_PATTERN_ID : 'custom',
      isSolidSilk: cloned.shapes.length === 0 && !cloned.useClassicSilk,
      paletteId: cloned.silkBaseColor,
      rodFinish,
      rabiolaMeters: rab,
      rabiolaPalette: resolvedRabPalette,
      kiteScale: resolvedScale,
      lineId: resolvedLineId,
      customization: cloned,
      signature: sig,
    };
  }

  let bestBundle: GeneratedBotKiteBundle | null = null;
  const maxAttempts = used ? 28 : 1;
  const patternPool = getAvailableBotSilkPatterns();
  const solidColorsPool = getPersonalizarSilkColors();

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Pipão bots mix BOTH shop SEDA_CATALOG (~42%) AND geometric/stripe corte-e-recorte sedas (~58%)
    const useShopPipaoSeda =
      isPipaoCat &&
      !spec?.fixedPatternId &&
      (allowRandomPattern || allowRandomCustom) &&
      rng() < 0.42;

    const rodFinish =
      !allowRandomRods && spec?.fixedRodFinish
        ? spec.fixedRodFinish
        : allowRandomRods
        ? pickFrom(ALL_ROD_FINISHES, rng)
        : 'bambu_natural';

    const rabiolaMeters = resolveBotRabiolaMeters(
      chosenModel,
      allowRandomRabiola,
      spec?.fixedRabiolaMeters,
      rng,
      pipaoLatao,
      chosenCategory,
    );

    if (useShopPipaoSeda && SEDA_CATALOG.length > 0) {
      const shopSeda = pickFrom(SEDA_CATALOG, rng);
      const shopPalette: BotSilkPalette = {
        id: shopSeda.id,
        label: shopSeda.name,
        base: shopSeda.baseColor,
        primary: shopSeda.accentColor,
        secondary: shopSeda.secondaryColor,
        highlight: shopSeda.glowColor || shopSeda.accentColor,
        rodAccent: shopSeda.accentColor,
      };
      const frame = allowRandomRods
        ? buildBotFrameWithRodStyle(chosenModel, shopPalette, rodFinish, rng, pipaoLatao, isPipaoCat)
        : (() => {
            const def = createDefaultCustomizationForModel(chosenModel).frame;
            if (spec?.fixedRodFinish) {
              def.rodStyle = { finish: spec.fixedRodFinish };
            }
            return def;
          })();
      const customization: KiteCustomizationConfig = {
        modelId: chosenModel,
        useClassicSilk: false,
        silkPatternId: shopSeda.id,
        silkBaseColor: shopSeda.baseColor,
        frame,
        shapes: shopSeda.shapes ? shopSeda.shapes.map((s) => ({ ...s })) : [],
      };
      const sedaKey = `${chosenCategory}|shop:${shopSeda.id}`;
      const signature = `${sedaKey}|${rodFinish}`;
      const bundle: GeneratedBotKiteBundle = {
        modelId: chosenModel,
        category: chosenCategory,
        patternId: shopSeda.id,
        isSolidSilk: shopSeda.kind === 'solida',
        paletteId: shopSeda.id,
        rodFinish,
        rabiolaMeters,
        rabiolaPalette: resolvedRabPalette,
        kiteScale: resolvedScale,
        lineId: resolvedLineId,
        customization,
        signature,
      };
      bestBundle = bundle;

      const allowReuseSeda = attempt >= 18;
      if (!used || ((!used.has(sedaKey) || allowReuseSeda) && !used.has(signature))) {
        used?.add(sedaKey);
        used?.add(signature);
        return bundle;
      }
      continue;
    }

    let pattern: BotSilkPatternDef;
    if (!allowRandomPattern && spec?.fixedPatternId) {
      pattern =
        BOT_SILK_PATTERNS.find((pt) => pt.id === spec.fixedPatternId) ??
        patternPool.find((pt) => pt.id === spec.fixedPatternId) ??
        patternPool[0];
    } else if (allowRandomPattern) {
      // Allow solid single-color sedas across regular categories; Pipão bots always rock patterned/shop sedas
      const wantSolid = !isPipaoCat && rng() < SOLID_SILK_ROLL_CHANCE;
      pattern = wantSolid ? BOT_SILK_PATTERNS[0] : pickFrom(patternPool, rng);
    } else {
      pattern = patternPool[0];
    }

    const isSolidSilk = Boolean(pattern.isSolid || pattern.id === BOT_SOLID_SILK_PATTERN_ID);

    let palette: BotSilkPalette;
    if (!allowRandomColors && spec?.fixedPaletteId) {
      palette =
        BOT_SILK_PALETTES.find((p) => p.id === spec.fixedPaletteId) ?? BOT_SILK_PALETTES[0];
    } else if (isSolidSilk) {
      // Seda de uma única cor: sorteia direto das cores disponíveis no sistema Personalizar
      const solidHex = pickFrom(solidColorsPool, rng);
      const contrastAccent = pickContrastingColor(solidHex, solidColorsPool, rng);
      palette = {
        id: `lisa_${solidHex.slice(1)}`,
        label: `Seda Lisa ${solidHex}`,
        base: solidHex,
        primary: contrastAccent,
        secondary: solidHex,
        highlight: contrastAccent,
        rodAccent: contrastAccent,
      };
    } else if (rng() < 0.72) {
      palette = pickFrom(BOT_SILK_PALETTES, rng);
    } else {
      palette = buildBotPaletteFromPersonalizar(rng);
    }

    const frame = allowRandomRods
      ? buildBotFrameWithRodStyle(chosenModel, palette, rodFinish, rng, pipaoLatao, isPipaoCat)
      : (() => {
          const def = createDefaultCustomizationForModel(chosenModel).frame;
          if (spec?.fixedRodFinish) {
            def.rodStyle = { finish: spec.fixedRodFinish };
          }
          return def;
        })();

    const shapesSeed = Math.floor(rng() * 1000);
    const shapes = isSolidSilk
      ? []
      : allowRandomPattern || allowRandomCustom || spec?.fixedPatternId
      ? pattern.buildShapes(palette, shapesSeed)
      : [
          mkShape('fb-band', 'band', palette.primary, 0, 0.24, 1.9, 0.36, 0),
          mkShape('fb-dia', 'diamond', palette.secondary, 0, 0.04, 0.56, 0.68, 0),
        ];

    const customization: KiteCustomizationConfig = {
      modelId: chosenModel,
      useClassicSilk: false,
      silkPatternId: null,
      silkBaseColor: palette.base,
      frame,
      shapes,
    };

    const signature = `${chosenCategory}|${pattern.id}|${palette.id}|${rodFinish}|${rabiolaMeters}|${resolvedRabPalette.join(',')}`;
    const bundle: GeneratedBotKiteBundle = {
      modelId: chosenModel,
      category: chosenCategory,
      patternId: pattern.id,
      isSolidSilk,
      paletteId: palette.id,
      rodFinish,
      rabiolaMeters,
      rabiolaPalette: resolvedRabPalette,
      kiteScale: resolvedScale,
      lineId: resolvedLineId,
      customization,
      signature,
    };
    bestBundle = bundle;

    if (!used || !used.has(signature)) {
      used?.add(signature);
      return bundle;
    }
  }

  if (bestBundle && used) {
    used.add(bestBundle.signature);
  }
  return bestBundle!;
}
