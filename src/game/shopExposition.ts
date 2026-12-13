import * as THREE from 'three';
import {
  buildCustomCarretilha,
  getBotCarretilhaVariantById,
  type BotCarretilhaVariant,
  type CustomCarretilhaInstance,
} from './botCarretilha';
import {
  createDefaultCustomizationForModel,
  type KiteCustomizationConfig,
  type KiteModelId,
} from './kiteCustomization';
import {
  KITE_CATALOG,
  SHOP_CATALOG_ORDER,
  type KiteCatalogSpec,
} from './kiteInventory';
import {
  LINE_SHOP_ORDER,
  LINE_TYPE_CATALOG,
  type LineTypeSpec,
} from './kiteLineTypes';
import { buildBrazilianKite, type BrazilianKiteInstance } from './kiteModel';
import {
  CARRETILHA_SHOP_CATALOG,
  SEDA_CATALOG,
  type CarretilhaShopSpec,
  type SedaCatalogSpec,
} from './shopCatalog';
import { buildTubinhoSpool3D, type TubinhoSpoolInstance } from './tubinhoModel';

export type CatalogAvailabilityEntry<T> = T & {
  available?: boolean;
  inStock?: boolean;
};

export interface ShopDisplayCatalogSource {
  kiteOrder?: readonly KiteModelId[];
  kiteCatalog?: Partial<Record<KiteModelId, CatalogAvailabilityEntry<KiteCatalogSpec>>>;
  sedas?: readonly CatalogAvailabilityEntry<SedaCatalogSpec>[];
  carretilhas?: readonly CatalogAvailabilityEntry<CarretilhaShopSpec>[];
  lineOrder?: readonly string[];
  lineCatalog?: Record<string, CatalogAvailabilityEntry<LineTypeSpec>>;
}

export interface ResolvedShopKiteEntry {
  modelId: KiteModelId;
  spec: KiteCatalogSpec;
}

export interface ResolvedShopCarretilhaEntry {
  spec: CarretilhaShopSpec;
  variant: BotCarretilhaVariant;
}

export interface ResolvedShopDisplayCatalog {
  kites: ResolvedShopKiteEntry[];
  sedas: SedaCatalogSpec[];
  carretilhas: ResolvedShopCarretilhaEntry[];
  lines: LineTypeSpec[];
}

export interface KiteDisplaySpec {
  modelId: KiteModelId;
  sedaSpec?: SedaCatalogSpec | null;
  frameOnly?: boolean;
}

export interface CarretilhaDisplaySpec {
  spec: CarretilhaShopSpec;
  variant: BotCarretilhaVariant;
  lineColorHex?: number;
}

export interface ShopExpositionPlan {
  counterKites: KiteDisplaySpec[];
  counterCarretilhas: CarretilhaDisplaySpec[];
  counterLines: LineTypeSpec[];
  northCarretilhasBottom: CarretilhaDisplaySpec[];
  northCarretilhasTop: CarretilhaDisplaySpec[];
  northLinesMiddle: LineTypeSpec[];
  northWallKites: KiteDisplaySpec[];
  southCarretilhasBottom: CarretilhaDisplaySpec[];
  southKitesMiddle: KiteDisplaySpec[];
  southKitesTop: KiteDisplaySpec[];
  southWallKites: KiteDisplaySpec[];
  backCarretilhasMiddle: CarretilhaDisplaySpec[];
  backLinesMiddle: LineTypeSpec[];
  backWallKites: KiteDisplaySpec[];
  ceilingKites: KiteDisplaySpec[];
}

export interface StallExpositionPlan {
  frontHangingKites: KiteDisplaySpec[];
  backWallKites: KiteDisplaySpec[];
  sideHangingKites: KiteDisplaySpec[];
  counterCarretilhas: CarretilhaDisplaySpec[];
  counterLines: LineTypeSpec[];
}

function isCatalogEntryAvailable<T extends object>(
  entry: T | null | undefined,
): entry is T {
  if (!entry) return false;
  const flags = entry as { available?: boolean; inStock?: boolean };
  if (flags.available === false) return false;
  if (flags.inStock === false) return false;
  return true;
}

/**
 * Resolves only currently available products directly from the game's live
 * catalogs (or an optional overridden catalog source for testing).
 */
export function resolveShopDisplayCatalog(
  source: ShopDisplayCatalogSource = {},
): ResolvedShopDisplayCatalog {
  const kiteOrder = source.kiteOrder ?? SHOP_CATALOG_ORDER;
  const kiteCatalog = source.kiteCatalog ?? KITE_CATALOG;
  const rawSedas = source.sedas ?? SEDA_CATALOG;
  const rawCarretilhas = source.carretilhas ?? CARRETILHA_SHOP_CATALOG;
  const lineOrder = source.lineOrder ?? LINE_SHOP_ORDER;
  const lineCatalog = source.lineCatalog ?? LINE_TYPE_CATALOG;

  const seenKiteModels = new Set<KiteModelId>();
  const kites: ResolvedShopKiteEntry[] = [];
  for (const modelId of kiteOrder) {
    if (seenKiteModels.has(modelId)) continue;
    const spec = kiteCatalog[modelId];
    if (!isCatalogEntryAvailable(spec)) continue;
    seenKiteModels.add(modelId);
    kites.push({ modelId, spec: spec! });
  }

  const sedas: SedaCatalogSpec[] = [];
  const seenSedaIds = new Set<string>();
  for (const seda of rawSedas) {
    if (!isCatalogEntryAvailable(seda) || seenSedaIds.has(seda.id)) continue;
    seenSedaIds.add(seda.id);
    sedas.push(seda);
  }

  const carretilhas: ResolvedShopCarretilhaEntry[] = [];
  const seenCarIds = new Set<string>();
  for (const spec of rawCarretilhas) {
    if (!isCatalogEntryAvailable(spec) || seenCarIds.has(spec.id)) continue;
    const variant = getBotCarretilhaVariantById(spec.variantId);
    if (!variant || variant.id !== spec.variantId) continue;
    seenCarIds.add(spec.id);
    carretilhas.push({ spec, variant });
  }

  const lines: LineTypeSpec[] = [];
  const seenLineIds = new Set<string>();
  for (const lineId of lineOrder) {
    if (seenLineIds.has(lineId)) continue;
    const spec = lineCatalog[lineId];
    if (!isCatalogEntryAvailable(spec)) continue;
    seenLineIds.add(lineId);
    lines.push(spec);
  }

  return { kites, sedas, carretilhas, lines };
}

/**
 * Picks up to `count` distinct items evenly distributed across `items`,
 * never repeating items when `items.length <= count` and never failing on empty arrays.
 */
export function pickEvenlyFromCatalog<T>(
  items: readonly T[],
  count: number,
  offset = 0,
): T[] {
  if (count <= 0 || items.length === 0) return [];
  if (items.length <= count) {
    const out: T[] = [];
    const len = items.length;
    const start = ((offset % len) + len) % len;
    for (let i = 0; i < len; i++) {
      out.push(items[(start + i) % len]);
    }
    return out;
  }
  const out: T[] = [];
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    let idx = Math.floor(((i + 0.5) * items.length) / count + offset) % items.length;
    if (idx < 0) idx += items.length;
    while (used.has(idx)) {
      idx = (idx + 1) % items.length;
    }
    used.add(idx);
    out.push(items[idx]);
  }
  return out;
}

function buildVariedSedaPool(sedas: readonly SedaCatalogSpec[]): SedaCatalogSpec[] {
  if (sedas.length === 0) return [];
  const ilustradas = sedas.filter((s) => s.kind === 'ilustrada');
  const estampadas = sedas.filter((s) => s.kind === 'estampada_padrao');
  const luminosas = sedas.filter((s) => s.kind === 'luminosa' || Boolean(s.isLuminous));
  const solidas = sedas.filter(
    (s) => s.kind === 'solida' || (!s.kind && !s.isLuminous),
  );
  const buckets = [ilustradas, estampadas, luminosas, solidas].filter((b) => b.length > 0);
  if (buckets.length <= 1) return [...sedas];

  const interleaved: SedaCatalogSpec[] = [];
  const maxLen = Math.max(...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const bucket of buckets) {
      if (i < bucket.length) {
        interleaved.push(bucket[i]);
      }
    }
  }
  return interleaved;
}

function pickDistinctCarretilhas(
  pool: readonly ResolvedShopCarretilhaEntry[],
  count: number,
  alreadyUsedIds: Set<string>,
  preferLarger = false,
): ResolvedShopCarretilhaEntry[] {
  if (pool.length === 0 || count <= 0) return [];
  const ordered = preferLarger
    ? [...pool].sort(
        (a, b) =>
          (b.variant.wheelRadiusScale ?? 1.0) - (a.variant.wheelRadiusScale ?? 1.0),
      )
    : [...pool];
  const unused = ordered.filter((entry) => !alreadyUsedIds.has(entry.spec.id));
  const source = unused.length >= count ? unused : [...unused, ...ordered.filter((e) => !unused.includes(e))];
  const picked = pickEvenlyFromCatalog(source, count);
  for (const item of picked) {
    alreadyUsedIds.add(item.spec.id);
  }
  return picked;
}

function makeKiteDisplaysWithSedas(
  kites: readonly ResolvedShopKiteEntry[],
  sedas: readonly SedaCatalogSpec[],
  count: number,
  sedaCursor: { index: number },
  modelOffset = 0,
): KiteDisplaySpec[] {
  if (kites.length === 0 || count <= 0) return [];
  const out: KiteDisplaySpec[] = [];
  const orderedKites = pickEvenlyFromCatalog(kites, kites.length, modelOffset);
  for (let i = 0; i < count; i++) {
    const kite = orderedKites[i % orderedKites.length];
    const sedaSpec =
      sedas.length > 0 ? sedas[sedaCursor.index++ % sedas.length] : null;
    out.push({
      modelId: kite.modelId,
      sedaSpec,
      frameOnly: false,
    });
  }
  return out;
}

function attachLineColors(
  entries: readonly ResolvedShopCarretilhaEntry[],
  lines: readonly LineTypeSpec[],
  lineOffset = 0,
): CarretilhaDisplaySpec[] {
  return entries.map((entry, i) => ({
    spec: entry.spec,
    variant: entry.variant,
    lineColorHex:
      lines.length > 0
        ? lines[(i + lineOffset) % lines.length].colorHex
        : entry.variant.lineHex,
  }));
}

/**
 * Generates the full organized product exposition plan for "Loja de Pipas do Seu Zé"
 * directly from the active catalog without duplicating or inventing fake items.
 */
export function buildShopExpositionPlan(
  catalog: ResolvedShopDisplayCatalog,
): ShopExpositionPlan {
  const { kites, sedas, carretilhas, lines } = catalog;
  const variedSedas = buildVariedSedaPool(sedas);
  const sedaCursor = { index: 0 };

  // Preferred model helpers (always falling back to available catalog models only)
  const findModel = (preferred: KiteModelId): KiteModelId | null => {
    const found = kites.find((k) => k.modelId === preferred);
    return found ? found.modelId : (kites[0]?.modelId ?? null);
  };

  // Counter: 1 classic hero kite + 1 bare frame sample (if any kite exists in catalog)
  const counterKites: KiteDisplaySpec[] = [];
  const primaryHeroModel = findModel('tradicional');
  if (primaryHeroModel) {
    counterKites.push({
      modelId: primaryHeroModel,
      sedaSpec: variedSedas.length > 0 ? variedSedas[sedaCursor.index++ % variedSedas.length] : null,
      frameOnly: false,
    });
    counterKites.push({
      modelId: primaryHeroModel,
      sedaSpec: null,
      frameOnly: true,
    });
  }

  // Counter Lines: 1 representative per available tier (up to 4)
  const counterLines: LineTypeSpec[] = [];
  for (const tier of ['simples', 'intermediaria', 'profissional', 'premium'] as const) {
    const match = lines.find((l) => l.tier === tier);
    if (match) counterLines.push(match);
  }
  if (counterLines.length === 0 && lines.length > 0) {
    counterLines.push(...pickEvenlyFromCatalog(lines, Math.min(4, lines.length)));
  }

  // Carretilhas distributed cleanly across Counter + North Shelf + South Shelf + Back Shelf
  const usedCarIds = new Set<string>();
  const counterCarEntries: ResolvedShopCarretilhaEntry[] = [];
  if (carretilhas.length > 0) {
    const largeFirst = [...carretilhas].sort(
      (a, b) => (b.variant.wheelRadiusScale ?? 1) - (a.variant.wheelRadiusScale ?? 1),
    );
    const heroClassic = carretilhas[0];
    usedCarIds.add(heroClassic.spec.id);
    counterCarEntries.push(heroClassic);

    const heroGiant = largeFirst.find((e) => !usedCarIds.has(e.spec.id));
    if (heroGiant) {
      usedCarIds.add(heroGiant.spec.id);
      counterCarEntries.push(heroGiant);
    }
  }

  // North Bottom: Classic / regular-radius carretilhas
  const regularCarPool = carretilhas.filter(
    (e) => (e.variant.wheelRadiusScale ?? 1.0) <= 1.2,
  );
  const northBottomEntries = pickDistinctCarretilhas(
    regularCarPool.length > 0 ? regularCarPool : carretilhas,
    Math.min(8, carretilhas.length),
    usedCarIds,
    false,
  );

  // North Top: Large tournament & giant 12-hole carretilhas
  const oversizedCarPool = carretilhas.filter(
    (e) => (e.variant.wheelRadiusScale ?? 1.0) > 1.2,
  );
  const northTopEntries = pickDistinctCarretilhas(
    oversizedCarPool.length > 0 ? oversizedCarPool : carretilhas,
    Math.min(7, carretilhas.length),
    usedCarIds,
    true,
  );

  // South Bottom: Additional distinct carretilhas across the catalog
  const southBottomEntries = pickDistinctCarretilhas(
    carretilhas,
    Math.min(7, carretilhas.length),
    usedCarIds,
    false,
  );

  // Back Shelf Middle: 4 distinct showcase carretilhas behind Seu Zé
  const backMiddleEntries = pickDistinctCarretilhas(
    carretilhas,
    Math.min(4, carretilhas.length),
    usedCarIds,
    true,
  );

  // North Middle: All available line spools from LINE_SHOP_ORDER (up to 15)
  const northLinesMiddle = lines.slice(0, 15);

  // Back Middle flanking lines: top/pro lines
  const backLinesMiddle =
    lines.length <= 4
      ? [...lines]
      : pickEvenlyFromCatalog(lines.slice(-Math.min(8, lines.length)), 4);

  // South Middle: ALL official kite models in SHOP_CATALOG_ORDER with their real default classic finish
  const southKitesMiddle: KiteDisplaySpec[] = kites.map((k) => ({
    modelId: k.modelId,
    sedaSpec: null,
    frameOnly: false,
  }));

  // South Top & Wall & North Wall & Ceiling: Real kite models dressed with real SEDA_CATALOG prints
  const southKitesTop = makeKiteDisplaysWithSedas(
    kites,
    variedSedas,
    kites.length > 0 ? 6 : 0,
    sedaCursor,
    1,
  );
  const northWallKites = makeKiteDisplaysWithSedas(
    kites,
    variedSedas,
    kites.length > 0 ? 6 : 0,
    sedaCursor,
    0,
  );
  const southWallKites = makeKiteDisplaysWithSedas(
    kites,
    variedSedas,
    kites.length > 0 ? 6 : 0,
    sedaCursor,
    2,
  );

  // Back Wall behind Counter: 5 hero kites (including 1 bare armação + 4 classic/seda kites)
  const backWallKites: KiteDisplaySpec[] = [];
  if (kites.length > 0) {
    const slots = 5;
    for (let i = 0; i < slots; i++) {
      const kite = kites[i % kites.length];
      if (i === 2 && primaryHeroModel) {
        backWallKites.push({ modelId: primaryHeroModel, sedaSpec: null, frameOnly: true });
      } else if (i === 1) {
        backWallKites.push({ modelId: kite.modelId, sedaSpec: null, frameOnly: false });
      } else {
        const sedaSpec =
          variedSedas.length > 0 ? variedSedas[sedaCursor.index++ % variedSedas.length] : null;
        backWallKites.push({ modelId: kite.modelId, sedaSpec, frameOnly: false });
      }
    }
  }

  // Ceiling Hanging Kites: 6 real catalog kites covering available models & sedas
  const ceilingKites: KiteDisplaySpec[] = [];
  if (kites.length > 0) {
    const count = 6;
    for (let i = 0; i < count; i++) {
      const kite = kites[i % kites.length];
      const useClassic = i === 0 || variedSedas.length === 0;
      const sedaSpec = useClassic
        ? null
        : variedSedas[sedaCursor.index++ % variedSedas.length];
      ceilingKites.push({
        modelId: kite.modelId,
        sedaSpec,
        frameOnly: false,
      });
    }
  }

  return {
    counterKites,
    counterCarretilhas: attachLineColors(counterCarEntries, lines, 0),
    counterLines,
    northCarretilhasBottom: attachLineColors(northBottomEntries, lines, 2),
    northCarretilhasTop: attachLineColors(northTopEntries, lines, 5),
    northLinesMiddle,
    northWallKites,
    southCarretilhasBottom: attachLineColors(southBottomEntries, lines, 1),
    southKitesMiddle,
    southKitesTop,
    southWallKites,
    backCarretilhasMiddle: attachLineColors(backMiddleEntries, lines, 3),
    backLinesMiddle,
    backWallKites,
    ceilingKites,
  };
}

/**
 * Generates a compact catalog-driven exposition plan for outdoor `kite_stall` props.
 */
export function buildStallExpositionPlan(
  catalog: ResolvedShopDisplayCatalog,
): StallExpositionPlan {
  const { kites, sedas, carretilhas, lines } = catalog;
  const variedSedas = buildVariedSedaPool(sedas);
  const sedaCursor = { index: 0 };

  const frontHangingKites = makeKiteDisplaysWithSedas(
    kites,
    variedSedas,
    kites.length > 0 ? 4 : 0,
    sedaCursor,
    0,
  );
  // First 2 back wall kites show classic default models, remaining 2 show printed sedas
  const backWallKites: KiteDisplaySpec[] = [];
  if (kites.length > 0) {
    for (let i = 0; i < 4; i++) {
      const kite = kites[(i + 1) % kites.length];
      const sedaSpec =
        i < 2 || variedSedas.length === 0
          ? null
          : variedSedas[sedaCursor.index++ % variedSedas.length];
      backWallKites.push({ modelId: kite.modelId, sedaSpec, frameOnly: false });
    }
  }
  const sideHangingKites = makeKiteDisplaysWithSedas(
    kites,
    variedSedas,
    kites.length > 0 ? 2 : 0,
    sedaCursor,
    3,
  );

  const counterCarretilhas = attachLineColors(
    pickEvenlyFromCatalog(carretilhas, Math.min(2, carretilhas.length)),
    lines,
    0,
  );
  const counterLines = pickEvenlyFromCatalog(lines, Math.min(5, lines.length));

  return {
    frontHangingKites,
    backWallKites,
    sideHangingKites,
    counterCarretilhas,
    counterLines,
  };
}

export function buildCustomizationForDisplayKite(
  spec: KiteDisplaySpec,
): KiteCustomizationConfig {
  const customization = createDefaultCustomizationForModel(spec.modelId);
  if (!spec.frameOnly && spec.sedaSpec) {
    customization.useClassicSilk = false;
    customization.silkPatternId = spec.sedaSpec.id;
    customization.silkBaseColor = spec.sedaSpec.baseColor;
  }
  return customization;
}

/**
 * Instantiates a real 3D kite from the game's catalog using `buildBrazilianKite`.
 */
export function buildCatalogKiteDisplayItem(opts: {
  spec: KiteDisplaySpec;
  scale: number;
  maxAnisotropy: number;
  castShadow?: boolean;
}): BrazilianKiteInstance {
  const customization = buildCustomizationForDisplayKite(opts.spec);
  const instance = buildBrazilianKite({
    scale: opts.scale,
    maxAnisotropy: opts.maxAnisotropy,
    castShadow: opts.castShadow ?? false,
    customization,
    frameOnly: opts.spec.frameOnly ?? false,
  });
  instance.group.userData = {
    ...instance.group.userData,
    catalogKind: 'kite',
    modelId: opts.spec.modelId,
    sedaId: opts.spec.frameOnly ? null : (opts.spec.sedaSpec?.id ?? null),
    frameOnly: Boolean(opts.spec.frameOnly),
  };
  return instance;
}

export interface CatalogCarretilhaDisplayResult {
  instance: CustomCarretilhaInstance;
  outerRadius: number;
  barrelDepth: number;
}

/**
 * Instantiates a real 3D carretilha from `CARRETILHA_SHOP_CATALOG` using `buildCustomCarretilha`.
 */
export function buildCatalogCarretilhaDisplayItem(opts: {
  item: CarretilhaDisplaySpec;
  scale: number;
  disposables: Array<{ dispose: () => void }>;
  woundFillRatio?: number;
}): CatalogCarretilhaDisplayResult {
  const instance = buildCustomCarretilha(
    opts.item.variant,
    opts.disposables,
    opts.scale,
  );
  if (opts.item.lineColorHex !== undefined) {
    instance.setLineColor?.(opts.item.lineColorHex);
  }
  instance.setWoundFillRatio?.(opts.woundFillRatio ?? 0.85);
  const wScale = opts.item.variant.wheelRadiusScale ?? 1.0;
  const bScale = opts.item.variant.barrelWidthScale ?? 1.0;
  const outerRadius = 0.086 * wScale * opts.scale;
  const barrelDepth = (0.078 * bScale + 0.016) * opts.scale;
  instance.group.userData = {
    ...instance.group.userData,
    catalogKind: 'carretilha',
    carretilhaId: opts.item.spec.id,
    variantId: opts.item.variant.id,
  };
  return {
    instance,
    outerRadius,
    barrelDepth,
  };
}

export interface CatalogLineDisplayResult {
  instance: TubinhoSpoolInstance;
  halfHeight: number;
}

/**
 * Instantiates a real 3D line spool (`Tubinho de Linha`) from `LINE_TYPE_CATALOG`
 * using `buildTubinhoSpool3D`.
 */
export function buildCatalogLineDisplayItem(opts: {
  spec: LineTypeSpec;
  scale: number;
  disposables: Array<{ dispose: () => void }>;
  woundFillRatio?: number;
  radialSegments?: number;
}): CatalogLineDisplayResult {
  const instance = buildTubinhoSpool3D({
    colorHex: opts.spec.colorHex,
    thicknessMm: opts.spec.thicknessMm,
    tier: opts.spec.tier,
    scale: opts.scale,
    woundFillRatio: opts.woundFillRatio ?? 0.9,
    radialSegments: opts.radialSegments ?? 16,
    disposables: opts.disposables,
  });
  const halfHeight = 0.066 * opts.scale;
  instance.group.userData = {
    ...instance.group.userData,
    catalogKind: 'linha',
    lineId: opts.spec.id,
    tier: opts.spec.tier,
  };
  return {
    instance,
    halfHeight,
  };
}
