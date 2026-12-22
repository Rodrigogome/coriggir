import {
  BIKE_CATALOG,
  getBikeSpec,
  isValidBikeId,
  type BikeId,
  type BikeModelSpec,
} from './bikeCatalog';
import {
  cloneCustomization,
  createDefaultCustomizationForModel,
  isFrameEditableModel,
  isTwoStickEditableModel,
  normalizeNoseOrnament,
  type KiteCustomizationConfig,
  type KiteModelId,
  RAIA_DEFAULT_ARCH_CM,
  RAIA_DEFAULT_SPINE_CM,
  RAIA_DEFAULT_UPPER_CM,
  RAIA_VELOSTER_DEFAULT_ARCH_CM,
  RAIA_VELOSTER_DEFAULT_SPINE_CM,
  RAIA_VELOSTER_DEFAULT_UPPER_CM,
  type RodFinishId,
} from './kiteCustomization';
import { getLineTypeSpec, LINE_TYPE_CATALOG } from './kiteLineTypes';
import {
  BAMBOO_CATALOG,
  calculateKiteSellPrice,
  CARRETILHA_SHOP_CATALOG,
  getBambooSpecById,
  getCarretilhaShopSpecById,
  getSedaSpecById,
  isValidBambooId,
  SEDA_CATALOG,
  VARETA_SHOP_CATALOG,
  type BambooId,
  type BambooPoleSpec,
} from './shopCatalog';
import {
  getManivelaShopSpecById,
  MANIVELA_SHOP_CATALOG,
} from './manivelaCatalog';
import {
  DEFAULT_RABIOLA_STYLE_ID,
  getRabiolaPackSpecByMeters,
  INITIAL_RABIOLA_STOCK_METERS,
  isValidRabiolaStyleId,
  MAX_EQUIPPABLE_RABIOLA_METERS,
  RABIOLA_STYLE_CATALOG,
} from './rabiolaCatalog';

import {
  DEFAULT_MARIMBA_COLOR_ID,
  getMarimbaColorById,
  getMarimbaSpecById,
  isValidMarimbaColorId,
  isValidMarimbaId,
  type MarimbaColorId,
  type MarimbaId,
  type MarimbaSpec,
} from './marimbaCatalog';

export type InventoryTabId =
  | 'pipas'
  | 'raias'
  | 'sedas'
  | 'carretilhas'
  | 'manivelas'
  | 'linhas'
  | 'rabiolas'
  | 'bambus'
  | 'marimbas';

export interface KiteCatalogSpec {
  modelId: KiteModelId;
  name: string;
  category: 'pipas' | 'raias';
  price: number;
  imageUrl: string;
  description: string;
  hasRabiola: boolean;
  baseRabiolaMeters: number;
  maxExtraRabiolaMeters: number;
  frameEditable: boolean;
}

export const KITE_CATALOG: Record<KiteModelId, KiteCatalogSpec> = {
  peixinho: {
    modelId: 'peixinho',
    name: 'Peixinho Azul',
    category: 'pipas',
    price: 15,
    imageUrl: '/assets/aistudio/PEIXINHO_d691152d.webp',
    description:
      'Peixinho clássico azul com corte ágil e rabiola. Varetas fixas na parte de trás e frente só no papel.',
    hasRabiola: true,
    baseRabiolaMeters: 5,
    maxExtraRabiolaMeters: MAX_EQUIPPABLE_RABIOLA_METERS - 5,
    frameEditable: false,
  },
  raia: {
    modelId: 'raia',
    name: 'Raia Verde',
    category: 'raias',
    price: 30,
    imageUrl: '/assets/aistudio/raia_verde_c219ed18.webp',
    description:
      'Raia verde de porte maior, rápida e sem rabiola. Varetas traseiras fixas e visual liso na frente.',
    hasRabiola: false,
    baseRabiolaMeters: 0,
    maxExtraRabiolaMeters: 0,
    frameEditable: false,
  },
  raia_veloster: {
    modelId: 'raia_veloster',
    name: 'Raia Veloster',
    category: 'raias',
    price: 40,
    imageUrl: '/assets/aistudio/raia_verde_c219ed18.webp',
    description:
      'Raia delta esportiva aerodinâmica com caimento afiado e resposta rápida em manobras, sem rabiola.',
    hasRabiola: false,
    baseRabiolaMeters: 0,
    maxExtraRabiolaMeters: 0,
    frameEditable: false,
  },
  flechinha: {
    modelId: 'flechinha',
    name: 'Flechinha',
    category: 'pipas',
    price: 25,
    imageUrl: '/assets/aistudio/FLEXINHA_9da1cc45.webp',
    description:
      'Modelo flechinha em formato afilado com rabiola. Varetas somente atrás e frente limpa para personalizar.',
    hasRabiola: true,
    baseRabiolaMeters: 6,
    maxExtraRabiolaMeters: MAX_EQUIPPABLE_RABIOLA_METERS - 6,
    frameEditable: false,
  },
  tradicional: {
    modelId: 'tradicional',
    name: 'Pipa Tradicional 60×40',
    category: 'pipas',
    price: 20,
    imageUrl: '/assets/aistudio/pipa_3b13964b.webp',
    description:
      'Pipa brasileira clássica de 3 varetas. Permite modificar varetas, bico e seda na oficina.',
    hasRabiola: true,
    baseRabiolaMeters: 10,
    maxExtraRabiolaMeters: MAX_EQUIPPABLE_RABIOLA_METERS - 10,
    frameEditable: true,
  },
};

export const SHOP_CATALOG_ORDER: KiteModelId[] = [
  'raia',
  'raia_veloster',
  'peixinho',
  'flechinha',
  'tradicional',
];

export interface OwnedKiteItem {
  instanceId: string;
  modelId: KiteModelId;
  name: string;
  extraRabiolaMeters: number;
  remainingRabiolaMeters?: number | null;
  customization: KiteCustomizationConfig;
  capturedCutId?: string;
}

export interface OwnedGearItem {
  id: string;
  category: 'carretilhas' | 'manivelas' | 'linhas';
  name: string;
  subtitle: string;
  imageUrl: string;
}

export interface OwnedMarimbaItem {
  instanceId: string;
  specId: MarimbaId;
  colorId: MarimbaColorId;
  name: string;
  subtitle: string;
}

export interface SerializedRecoveredLineSegment {
  id: string;
  lineId: string;
  label: string;
  colorHex: number;
  thickness: number;
  fiberScale: number;
  lengthMeters: number;
  source: 'captured';
  cutId?: string;
}

export interface InventoryState {
  coins: number;
  kites: OwnedKiteItem[];
  gear: OwnedGearItem[];
  ownedSedas: Record<string, number>;
  ownedRodFinishes: RodFinishId[];
  ownedBikes: BikeId[];
  equippedBikeId: BikeId | null;
  ownedBamboos: BambooId[];
  equippedBambooId: BambooId | null;
  ownedMarimbas: OwnedMarimbaItem[];
  equippedMarimbaInstanceId: string | null;
  rabiolaStockMeters: number;
  ownedRabiolaStyles: string[];
  equippedRabiolaStyleId: string;
  equippedKiteInstanceId: string | null;
  equippedCarretilhaId: string | null;
  equippedManivelaId: string | null;
  equippedLinhaId: string;
  lineStockMetersById?: Record<string, number>;
  recoveredLineSegments?: SerializedRecoveredLineSegment[];
  recoveredLineCutIds?: string[];
  maxSlots: number;
}

let itemSeq = 1;

export function createInitialInventoryState(): InventoryState {
  const starterCarretilha = getCarretilhaShopSpecById('carretilha-sorriso-ouro');
  const starterLinha = getLineTypeSpec('linha-krypton-x');
  return {
    coins: 150,
    kites: [
      {
        instanceId: 'starter-peixinho-1',
        modelId: 'peixinho',
        name: KITE_CATALOG.peixinho.name,
        extraRabiolaMeters: 0,
        customization: createDefaultCustomizationForModel('peixinho'),
      },
    ],
    gear: [
      {
        id: starterCarretilha.id,
        category: 'carretilhas',
        name: starterCarretilha.name,
        subtitle: `${starterCarretilha.stampStyle} · ${starterCarretilha.colorLabel}`,
        imageUrl: starterCarretilha.imageUrl,
      },
      {
        id: starterLinha.id,
        category: 'linhas',
        name: starterLinha.name,
        subtitle: `${starterLinha.typeName} · ${starterLinha.maxLineMeters}m`,
        imageUrl: starterLinha.imageUrl,
      },
    ],
    ownedSedas: {},
    ownedRodFinishes: ['bambu_natural'],
    ownedBikes: [],
    equippedBikeId: null,
    ownedBamboos: [],
    equippedBambooId: null,
    ownedMarimbas: [],
    equippedMarimbaInstanceId: null,
    rabiolaStockMeters: INITIAL_RABIOLA_STOCK_METERS,
    ownedRabiolaStyles: [DEFAULT_RABIOLA_STYLE_ID],
    equippedRabiolaStyleId: DEFAULT_RABIOLA_STYLE_ID,
    // Player always starts without an equipped kite and without flying automatically
    equippedKiteInstanceId: null,
    equippedCarretilhaId: starterCarretilha.id,
    equippedManivelaId: null,
    equippedLinhaId: starterLinha.id,
    lineStockMetersById: {
      [starterLinha.id]: starterLinha.maxLineMeters,
    },
    recoveredLineSegments: [],
    recoveredLineCutIds: [],
    maxSlots: 100,
  };
}

export function cloneInventoryState(state: InventoryState): InventoryState {
  return {
    coins: state.coins,
    kites: state.kites.map((k) => ({
      ...k,
      customization: cloneCustomization(k.customization),
    })),
    gear: state.gear.map((g) => ({ ...g })),
    ownedSedas: { ...(state.ownedSedas || {}) },
    ownedRodFinishes: [...(state.ownedRodFinishes || ['bambu_natural'])],
    ownedBikes: [...state.ownedBikes],
    equippedBikeId: state.equippedBikeId,
    ownedBamboos: [...(state.ownedBamboos || [])],
    equippedBambooId: state.equippedBambooId ?? null,
    ownedMarimbas: (state.ownedMarimbas ?? []).map((m) => ({ ...m })),
    equippedMarimbaInstanceId: state.equippedMarimbaInstanceId ?? null,
    rabiolaStockMeters: state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS,
    ownedRabiolaStyles: [...(state.ownedRabiolaStyles || [DEFAULT_RABIOLA_STYLE_ID])],
    equippedRabiolaStyleId: state.equippedRabiolaStyleId ?? DEFAULT_RABIOLA_STYLE_ID,
    equippedKiteInstanceId: state.equippedKiteInstanceId,
    equippedCarretilhaId: state.equippedCarretilhaId,
    equippedManivelaId: state.equippedManivelaId ?? null,
    equippedLinhaId: state.equippedLinhaId,
    lineStockMetersById: { ...(state.lineStockMetersById || {}) },
    recoveredLineSegments: (state.recoveredLineSegments ?? []).map((s) => ({ ...s })),
    recoveredLineCutIds: [...(state.recoveredLineCutIds ?? [])],
    maxSlots: state.maxSlots,
  };
}

export function getInventoryTotalCount(state: InventoryState): number {
  return state.kites.length + state.gear.length;
}

export function getEquippedBikeSpec(state: InventoryState): BikeModelSpec | null {
  if (!state.equippedBikeId || !state.ownedBikes.includes(state.equippedBikeId)) {
    return null;
  }
  return getBikeSpec(state.equippedBikeId);
}

export interface BuyBikeResult {
  state: InventoryState;
  boughtBikeId: BikeId | null;
  error: string | null;
}

export function buyBikeFromShop(state: InventoryState, bikeId: BikeId): BuyBikeResult {
  const spec = BIKE_CATALOG[bikeId];
  if (!spec) {
    return { state, boughtBikeId: null, error: 'Bicicleta inválida.' };
  }
  if (state.ownedBikes.includes(bikeId)) {
    return {
      state: { ...state, equippedBikeId: bikeId },
      boughtBikeId: bikeId,
      error: null,
    };
  }
  if (state.coins < spec.priceCoins) {
    return { state, boughtBikeId: null, error: 'Moedas insuficientes.' };
  }
  return {
    state: {
      ...state,
      coins: state.coins - spec.priceCoins,
      ownedBikes: [...state.ownedBikes, bikeId],
      equippedBikeId: bikeId,
    },
    boughtBikeId: bikeId,
    error: null,
  };
}

export function equipBike(state: InventoryState, bikeId: BikeId): InventoryState {
  if (!state.ownedBikes.includes(bikeId)) return state;
  return {
    ...state,
    equippedBikeId: bikeId,
  };
}

export interface BuyBambooResult {
  state: InventoryState;
  boughtBambooId: BambooId | null;
  alreadyOwned: boolean;
  error: string | null;
}

export function getEquippedBambooSpec(state: InventoryState): BambooPoleSpec | null {
  if (!state.equippedBambooId || !state.ownedBamboos.includes(state.equippedBambooId)) {
    return null;
  }
  return getBambooSpecById(state.equippedBambooId);
}

export function buyBambooFromShop(state: InventoryState, bambooId: BambooId): BuyBambooResult {
  const spec = BAMBOO_CATALOG.find((b) => b.id === bambooId);
  if (!spec) {
    return { state, boughtBambooId: null, alreadyOwned: false, error: 'Bambu inválido.' };
  }
  const owned = state.ownedBamboos ?? [];
  if (owned.includes(bambooId)) {
    return {
      state: { ...state, equippedBambooId: bambooId },
      boughtBambooId: bambooId,
      alreadyOwned: true,
      error: null,
    };
  }
  if (state.coins < spec.price) {
    return {
      state,
      boughtBambooId: null,
      alreadyOwned: false,
      error: 'Moedas insuficientes para comprar este bambu.',
    };
  }
  return {
    state: {
      ...state,
      coins: state.coins - spec.price,
      ownedBamboos: [...owned, bambooId],
      equippedBambooId: bambooId,
    },
    boughtBambooId: bambooId,
    alreadyOwned: false,
    error: null,
  };
}

export function equipBamboo(state: InventoryState, bambooId: BambooId | null): InventoryState {
  if (!bambooId) {
    return state.equippedBambooId === null ? state : { ...state, equippedBambooId: null };
  }
  if (!(state.ownedBamboos ?? []).includes(bambooId)) return state;
  return {
    ...state,
    equippedBambooId: bambooId,
  };
}

export function toggleEquipBamboo(state: InventoryState, bambooId: BambooId): InventoryState {
  if (!(state.ownedBamboos ?? []).includes(bambooId)) return state;
  return {
    ...state,
    equippedBambooId: state.equippedBambooId === bambooId ? null : bambooId,
  };
}

export interface BuyMarimbaResult {
  state: InventoryState;
  boughtItem: OwnedMarimbaItem | null;
  error: string | null;
}

export function getEquippedMarimba(state: InventoryState): OwnedMarimbaItem | null {
  if (!state.equippedMarimbaInstanceId) return null;
  return (
    (state.ownedMarimbas ?? []).find((m) => m.instanceId === state.equippedMarimbaInstanceId) ??
    null
  );
}

export function getEquippedMarimbaSpec(state: InventoryState): MarimbaSpec | null {
  const item = getEquippedMarimba(state);
  return item ? getMarimbaSpecById(item.specId) : null;
}

export function buyMarimbaFromShop(
  state: InventoryState,
  specId: MarimbaId,
  colorId: MarimbaColorId = DEFAULT_MARIMBA_COLOR_ID,
  customInstanceId?: string,
): BuyMarimbaResult {
  if (!isValidMarimbaId(specId)) {
    return { state, boughtItem: null, error: 'Modelo de marimba inválido.' };
  }
  if (!isValidMarimbaColorId(colorId)) {
    return { state, boughtItem: null, error: 'Cor da linha de nylon inválida.' };
  }
  const spec = getMarimbaSpecById(specId);
  if (!spec) {
    return { state, boughtItem: null, error: 'Modelo de marimba inválido.' };
  }
  const colorSpec = getMarimbaColorById(colorId);
  if (state.coins < spec.price) {
    return {
      state,
      boughtItem: null,
      error: `Saldo insuficiente! ${spec.name} custa R$ ${spec.price}.`,
    };
  }
  const instanceId = customInstanceId ?? `${spec.id}-${colorSpec.id}-${Date.now()}-${itemSeq++}`;
  const boughtItem: OwnedMarimbaItem = {
    instanceId,
    specId: spec.id,
    colorId: colorSpec.id,
    name: spec.name,
    subtitle: `${spec.tierLabel} · Nylon ${colorSpec.name} (${spec.maxRangeMeters}m)`,
  };
  return {
    state: {
      ...state,
      coins: state.coins - spec.price,
      ownedMarimbas: [...(state.ownedMarimbas ?? []), boughtItem],
      equippedMarimbaInstanceId: boughtItem.instanceId,
    },
    boughtItem,
    error: null,
  };
}

export function equipMarimba(state: InventoryState, instanceId: string | null): InventoryState {
  if (!instanceId) {
    return unequipMarimba(state);
  }
  const owned = state.ownedMarimbas ?? [];
  const exists = owned.some((m) => m.instanceId === instanceId);
  if (!exists) return state;
  if (state.equippedMarimbaInstanceId === instanceId) return state;
  return {
    ...state,
    equippedMarimbaInstanceId: instanceId,
  };
}

export function unequipMarimba(state: InventoryState): InventoryState {
  if (state.equippedMarimbaInstanceId === null) return state;
  return {
    ...state,
    equippedMarimbaInstanceId: null,
  };
}

export function toggleEquipMarimba(state: InventoryState, instanceId: string): InventoryState {
  const owned = state.ownedMarimbas ?? [];
  if (!owned.some((m) => m.instanceId === instanceId)) return state;
  return {
    ...state,
    equippedMarimbaInstanceId:
      state.equippedMarimbaInstanceId === instanceId ? null : instanceId,
  };
}

export function getEquippedKite(state: InventoryState): OwnedKiteItem | null {
  if (!state.equippedKiteInstanceId) return null;
  return state.kites.find((k) => k.instanceId === state.equippedKiteInstanceId) ?? null;
}

export function kiteHasRabiola(modelId: KiteModelId): boolean {
  return KITE_CATALOG[modelId].hasRabiola;
}

export function getBaseRabiolaMeters(modelId: KiteModelId): number {
  return KITE_CATALOG[modelId].baseRabiolaMeters;
}

export function getEffectiveRabiolaMeters(item: OwnedKiteItem): number {
  const spec = KITE_CATALOG[item.modelId];
  if (!spec.hasRabiola) return 0;
  if (
    item.remainingRabiolaMeters !== undefined &&
    item.remainingRabiolaMeters !== null &&
    Number.isFinite(item.remainingRabiolaMeters)
  ) {
    return Math.max(0, item.remainingRabiolaMeters);
  }
  return spec.baseRabiolaMeters + Math.max(0, item.extraRabiolaMeters);
}

/**
 * Persists a sliced/damaged rabiola length onto an owned kite so it NEVER auto-restores
 * on stow/relaunch/reload until the player equips a fresh rabiola from inventory stock.
 */
export function applyKiteRabiolaCut(
  state: InventoryState,
  instanceId: string,
  remainingMeters: number,
): InventoryState {
  const idx = state.kites.findIndex((k) => k.instanceId === instanceId);
  if (idx < 0) return state;
  const target = state.kites[idx];
  const spec = KITE_CATALOG[target.modelId];
  if (!spec.hasRabiola) return state;
  const prevEffective = getEffectiveRabiolaMeters(target);
  const maxCurrent = spec.baseRabiolaMeters + Math.max(0, target.extraRabiolaMeters);
  const clampedRem =
    !Number.isFinite(remainingMeters) || remainingMeters <= 0.05
      ? 0
      : Math.min(maxCurrent, Math.round(remainingMeters * 100) / 100);
  const lostMeters = Math.max(0, prevEffective - clampedRem);
  const prevStock = Math.max(0, state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS);
  const nextStock = Math.max(0, Math.round((prevStock - lostMeters) * 100) / 100);
  if (target.remainingRabiolaMeters === clampedRem && nextStock === prevStock) return state;
  const nextKites = [...state.kites];
  nextKites[idx] = {
    ...target,
    remainingRabiolaMeters: clampedRem,
  };
  return {
    ...state,
    kites: nextKites,
    rabiolaStockMeters: nextStock,
  };
}

export function getClampedRabiolaMetersForStock(
  state: InventoryState,
  item: OwnedKiteItem | null,
): number {
  if (!item) return 0;
  const spec = KITE_CATALOG[item.modelId];
  if (!spec.hasRabiola) return 0;
  const stock = Math.max(0, state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS);
  return Math.min(getEffectiveRabiolaMeters(item), stock);
}

export function getMaxAllowedRabiolaMeters(
  state: InventoryState,
  item: OwnedKiteItem,
): number {
  const spec = KITE_CATALOG[item.modelId];
  if (!spec.hasRabiola) return 0;
  const stock = Math.max(0, state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS);
  return Math.min(spec.baseRabiolaMeters + spec.maxExtraRabiolaMeters, stock);
}

export function getNextRabiolaMeters(
  item: OwnedKiteItem,
  maxStockMeters?: number,
): number | null {
  const spec = KITE_CATALOG[item.modelId];
  if (!spec.hasRabiola) return null;
  if (item.extraRabiolaMeters >= spec.maxExtraRabiolaMeters) return null;
  const next = getEffectiveRabiolaMeters(item) + 1;
  if (typeof maxStockMeters === 'number' && next > maxStockMeters) {
    return null;
  }
  return next;
}

export function equipKite(state: InventoryState, instanceId: string): InventoryState {
  const exists = state.kites.some((k) => k.instanceId === instanceId);
  if (!exists) return state;
  return {
    ...state,
    equippedKiteInstanceId: instanceId,
  };
}

export function unequipKite(state: InventoryState): InventoryState {
  if (state.equippedKiteInstanceId === null) return state;
  return {
    ...state,
    equippedKiteInstanceId: null,
  };
}

export function detachLostKiteFromInventory(
  state: InventoryState,
  instanceId: string,
): InventoryState {
  const exists = state.kites.some((k) => k.instanceId === instanceId);
  if (!exists) return state;
  return {
    ...state,
    kites: state.kites.filter((k) => k.instanceId !== instanceId),
    equippedKiteInstanceId:
      state.equippedKiteInstanceId === instanceId ? null : state.equippedKiteInstanceId,
  };
}

export function equipGearItem(state: InventoryState, gearId: string): InventoryState {
  const item = state.gear.find((g) => g.id === gearId);
  if (!item) return state;
  if (item.category === 'carretilhas') {
    return { ...state, equippedCarretilhaId: item.id, equippedManivelaId: null };
  }
  if (item.category === 'manivelas') {
    return { ...state, equippedManivelaId: item.id, equippedCarretilhaId: null };
  }
  return { ...state, equippedLinhaId: item.id };
}

export function unequipCarretilha(state: InventoryState): InventoryState {
  if (state.equippedCarretilhaId === null) return state;
  return {
    ...state,
    equippedCarretilhaId: null,
  };
}

export function unequipManivela(state: InventoryState): InventoryState {
  if (state.equippedManivelaId === null) return state;
  return {
    ...state,
    equippedManivelaId: null,
  };
}

export interface BuyKiteResult {
  state: InventoryState;
  boughtItem: OwnedKiteItem | null;
  error: string | null;
}

export function buyKiteFromShop(
  state: InventoryState,
  modelId: KiteModelId,
  customInstanceId?: string,
): BuyKiteResult {
  const spec = KITE_CATALOG[modelId];
  if (!spec) {
    return { state, boughtItem: null, error: 'Modelo inválido.' };
  }
  if (getInventoryTotalCount(state) >= state.maxSlots) {
    return { state, boughtItem: null, error: 'Inventário cheio.' };
  }
  if (state.coins < spec.price) {
    return { state, boughtItem: null, error: 'Moedas insuficientes.' };
  }

  const instanceId = customInstanceId ?? `${modelId}-${Date.now()}-${itemSeq++}`;
  const boughtItem: OwnedKiteItem = {
    instanceId,
    modelId,
    name: spec.name,
    extraRabiolaMeters: 0,
    customization: createDefaultCustomizationForModel(modelId),
  };

  return {
    state: {
      ...state,
      coins: state.coins - spec.price,
      kites: [...state.kites, boughtItem],
    },
    boughtItem,
    error: null,
  };
}

export interface AddCapturedKiteInput {
  cutId: string;
  modelId: KiteModelId;
  name?: string;
  extraRabiolaMeters?: number;
  customization: KiteCustomizationConfig;
}

export interface AddCapturedKiteResult {
  state: InventoryState;
  addedItem: OwnedKiteItem | null;
  alreadyCollected: boolean;
  error: string | null;
}

/**
 * Adds a cut bot kite recovered from the map directly into the player's inventory.
 * Guarantees the exact same cutId can never be collected more than once.
 */
export function addCapturedKiteToInventory(
  state: InventoryState,
  captured: AddCapturedKiteInput,
): AddCapturedKiteResult {
  if (!captured.cutId) {
    return {
      state,
      addedItem: null,
      alreadyCollected: false,
      error: 'ID de pipa inválido.',
    };
  }
  if (state.kites.some((k) => k.capturedCutId === captured.cutId)) {
    return {
      state,
      addedItem: null,
      alreadyCollected: true,
      error: 'Esta pipa já foi coletada.',
    };
  }
  if (getInventoryTotalCount(state) >= state.maxSlots) {
    return {
      state,
      addedItem: null,
      alreadyCollected: false,
      error: 'Inventário cheio.',
    };
  }

  const spec = KITE_CATALOG[captured.modelId];
  const cloned = cloneCustomization(captured.customization);
  cloned.modelId = captured.modelId;

  const addedItem: OwnedKiteItem = {
    instanceId: `captured-${captured.modelId}-${Date.now()}-${itemSeq++}`,
    modelId: captured.modelId,
    name: captured.name || spec.name,
    extraRabiolaMeters: spec.hasRabiola
      ? Math.max(0, Math.min(spec.maxExtraRabiolaMeters, Math.floor(captured.extraRabiolaMeters ?? 0)))
      : 0,
    customization: cloned,
    capturedCutId: captured.cutId,
  };

  return {
    state: {
      ...state,
      kites: [...state.kites, addedItem],
    },
    addedItem,
    alreadyCollected: false,
    error: null,
  };
}

export interface AddRabiolaResult {
  state: InventoryState;
  added: boolean;
  newTotalMeters: number;
  error?: string | null;
}

export function setKiteRabiolaMeters(
  state: InventoryState,
  instanceId: string,
  targetTotalMeters: number,
): AddRabiolaResult {
  const idx = state.kites.findIndex((k) => k.instanceId === instanceId);
  if (idx < 0) {
    return { state, added: false, newTotalMeters: 0, error: 'Pipa não encontrada.' };
  }
  const target = state.kites[idx];
  const spec = KITE_CATALOG[target.modelId];

  // Raia has NO rabiola and must never receive rabiola length
  if (!spec.hasRabiola) {
    return { state, added: false, newTotalMeters: 0, error: 'Raia não possui rabiola.' };
  }

  const currentMeters = getEffectiveRabiolaMeters(target);
  const stock = Math.max(0, state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS);
  const maxAllowed = Math.min(spec.baseRabiolaMeters + spec.maxExtraRabiolaMeters, stock);
  const minAllowed = Math.min(spec.baseRabiolaMeters, maxAllowed);

  if (targetTotalMeters > stock) {
    return {
      state,
      added: false,
      newTotalMeters: Math.min(currentMeters, stock),
      error: `Estoque insuficiente! Você possui ${stock}m de rabiola.`,
    };
  }

  const clampedTarget = Math.max(minAllowed, Math.min(maxAllowed, Math.round(targetTotalMeters)));
  const nextExtra = Math.max(0, clampedTarget - spec.baseRabiolaMeters);
  const hadCut =
    target.remainingRabiolaMeters !== undefined &&
    target.remainingRabiolaMeters !== null &&
    Number.isFinite(target.remainingRabiolaMeters);
  if (nextExtra === target.extraRabiolaMeters && !hadCut) {
    return { state, added: false, newTotalMeters: getEffectiveRabiolaMeters(target), error: null };
  }

  const updated: OwnedKiteItem = {
    ...target,
    extraRabiolaMeters: nextExtra,
    remainingRabiolaMeters: null,
  };
  const nextKites = [...state.kites];
  nextKites[idx] = updated;

  return {
    state: {
      ...state,
      kites: nextKites,
    },
    added: true,
    newTotalMeters: getEffectiveRabiolaMeters(updated),
    error: null,
  };
}

export function adjustKiteRabiolaMeters(
  state: InventoryState,
  instanceId: string,
  deltaMeters: number,
): AddRabiolaResult {
  const target = state.kites.find((k) => k.instanceId === instanceId);
  if (!target) {
    return { state, added: false, newTotalMeters: 0, error: 'Pipa não encontrada.' };
  }
  const spec = KITE_CATALOG[target.modelId];
  if (!spec.hasRabiola) {
    return { state, added: false, newTotalMeters: 0, error: 'Raia não possui rabiola.' };
  }
  const current = getEffectiveRabiolaMeters(target);
  const stock = Math.max(0, state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS);
  const maxAllowed = Math.min(spec.baseRabiolaMeters + spec.maxExtraRabiolaMeters, stock);
  if (deltaMeters > 0 && current >= stock) {
    return {
      state,
      added: false,
      newTotalMeters: current,
      error: `Você atingiu seu estoque máximo de ${stock}m! Compre mais na Loja.`,
    };
  }
  const desired =
    deltaMeters > 0
      ? Math.min(maxAllowed, current + deltaMeters)
      : Math.max(spec.baseRabiolaMeters, current + deltaMeters);
  return setKiteRabiolaMeters(state, instanceId, desired);
}

export function addRabiolaMeter(
  state: InventoryState,
  instanceId: string,
): AddRabiolaResult {
  return adjustKiteRabiolaMeters(state, instanceId, 1);
}

export interface BuyRabiolaPackResult {
  state: InventoryState;
  boughtMeters: number;
  styleId: string | null;
  newStockMeters: number;
  error: string | null;
}

export function buyRabiolaPack(
  state: InventoryState,
  meters: number,
  styleId: string,
): BuyRabiolaPackResult {
  const pack = getRabiolaPackSpecByMeters(meters);
  if (!pack) {
    return {
      state,
      boughtMeters: 0,
      styleId: null,
      newStockMeters: state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS,
      error: 'Pacote de rabiola inválido.',
    };
  }
  if (!isValidRabiolaStyleId(styleId)) {
    return {
      state,
      boughtMeters: 0,
      styleId: null,
      newStockMeters: state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS,
      error: 'Cor ou combinação de rabiola inválida.',
    };
  }
  const currentStock = Math.max(0, state.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS);
  if (state.coins < pack.price) {
    return {
      state,
      boughtMeters: 0,
      styleId: null,
      newStockMeters: currentStock,
      error: 'Saldo insuficiente para comprar esta rabiola.',
    };
  }
  const prevStyles = state.ownedRabiolaStyles ?? [DEFAULT_RABIOLA_STYLE_ID];
  const nextStyles = prevStyles.includes(styleId) ? [...prevStyles] : [...prevStyles, styleId];
  const newStockMeters = currentStock + pack.meters;

  return {
    state: {
      ...state,
      coins: state.coins - pack.price,
      rabiolaStockMeters: newStockMeters,
      ownedRabiolaStyles: nextStyles,
      equippedRabiolaStyleId: styleId,
    },
    boughtMeters: pack.meters,
    styleId,
    newStockMeters,
    error: null,
  };
}

export function equipRabiolaStyle(state: InventoryState, styleId: string): InventoryState {
  if (!isValidRabiolaStyleId(styleId)) return state;
  const owned = state.ownedRabiolaStyles ?? [DEFAULT_RABIOLA_STYLE_ID];
  if (!owned.includes(styleId)) return state;
  if (state.equippedRabiolaStyleId === styleId) return state;
  return {
    ...state,
    equippedRabiolaStyleId: styleId,
  };
}

export function updateOwnedKiteCustomization(
  state: InventoryState,
  instanceId: string,
  nextConfig: KiteCustomizationConfig,
): InventoryState {
  const idx = state.kites.findIndex((k) => k.instanceId === instanceId);
  if (idx < 0) return state;

  const target = state.kites[idx];
  const cloned = cloneCustomization(nextConfig);
  cloned.modelId = target.modelId;
  cloned.noseOrnament = normalizeNoseOrnament(cloned.noseOrnament, target.modelId);

  // Enforce model rod rules:
  // - Tradicional: 3 editable sticks (no downward arch on spine)
  // - Raia: 2 editable rods only (spine + upper finish/color/thickness/arch), NEVER a 3rd rod
  // - Peixinho / Flechinha: fixed frame dimensions, preserve rodStyle when changed
  if (isTwoStickEditableModel(target.modelId)) {
    const baseRaia = createDefaultCustomizationForModel(target.modelId).frame;
    const defSpine =
      target.modelId === 'raia_veloster' ? RAIA_VELOSTER_DEFAULT_SPINE_CM : RAIA_DEFAULT_SPINE_CM;
    const defUpper =
      target.modelId === 'raia_veloster' ? RAIA_VELOSTER_DEFAULT_UPPER_CM : RAIA_DEFAULT_UPPER_CM;
    const defArch =
      target.modelId === 'raia_veloster'
        ? RAIA_VELOSTER_DEFAULT_ARCH_CM
        : RAIA_DEFAULT_ARCH_CM;
    const rawSpineLen = Number(cloned.frame.spine?.lengthCm ?? defSpine);
    const rawUpperLen = Number(cloned.frame.upper?.lengthCm ?? defUpper);
    const rawArch = cloned.frame.upper?.archDownCm;
    const rawOffsetY = Number(cloned.frame.upper?.offsetY ?? baseRaia.upper.offsetY ?? 0);
    cloned.frame = {
      ...baseRaia,
      spine: {
        ...baseRaia.spine,
        lengthCm: Math.max(44, Math.min(80, Number.isFinite(rawSpineLen) ? rawSpineLen : defSpine)),
        thicknessMm: Math.max(1.0, Math.min(4.5, Number(cloned.frame.spine?.thicknessMm ?? baseRaia.spine.thicknessMm))),
        curvature: 0,
      },
      upper: {
        ...baseRaia.upper,
        lengthCm: Math.max(42, Math.min(78, rawUpperLen === 40 || !Number.isFinite(rawUpperLen) ? defUpper : rawUpperLen)),
        thicknessMm: Math.max(1.0, Math.min(4.5, Number(cloned.frame.upper?.thicknessMm ?? baseRaia.upper.thicknessMm))),
        curvature: 0,
        offsetY: Math.max(-0.08, Math.min(0.08, Number.isFinite(rawOffsetY) ? rawOffsetY : 0)),
        archDownCm: Math.max(
          0,
          Math.min(9.5, typeof rawArch === 'number' && Number.isFinite(rawArch) ? rawArch : defArch),
        ),
      },
      lower: { ...baseRaia.lower, archDownCm: 0 },
      rodStyle: cloned.frame.rodStyle
        ? {
            finish: cloned.frame.rodStyle.finish,
            spineColor: cloned.frame.rodStyle.spineColor,
            upperColor: cloned.frame.rodStyle.upperColor,
          }
        : undefined,
    };
  } else if (!isFrameEditableModel(target.modelId)) {
    const preserved = cloneCustomization(target.customization).frame;
    if (cloned.frame.rodStyle) {
      preserved.rodStyle = { ...cloned.frame.rodStyle };
    }
    cloned.frame = preserved;
  } else {
    cloned.frame.spine = { ...cloned.frame.spine, archDownCm: 0 };
    cloned.frame.upper = {
      ...cloned.frame.upper,
      archDownCm: Math.max(0, Math.min(8.5, Number(cloned.frame.upper?.archDownCm ?? 0))),
    };
    cloned.frame.lower = {
      ...cloned.frame.lower,
      archDownCm: Math.max(0, Math.min(8.5, Number(cloned.frame.lower?.archDownCm ?? 0))),
    };
  }

  const nextKites = [...state.kites];
  nextKites[idx] = {
    ...target,
    customization: cloned,
  };

  return {
    ...state,
    kites: nextKites,
  };
}

export interface BuySedaResult {
  state: InventoryState;
  boughtSedaId: string | null;
  newQty: number;
  error: string | null;
}

export function buySedaFromShop(state: InventoryState, sedaId: string): BuySedaResult {
  const spec = SEDA_CATALOG.find((s) => s.id === sedaId) ?? null;
  if (!spec) {
    return { state, boughtSedaId: null, newQty: 0, error: 'Estampa de seda inválida.' };
  }
  if (state.coins < spec.price) {
    return {
      state,
      boughtSedaId: null,
      newQty: state.ownedSedas?.[sedaId] ?? 0,
      error: 'Saldo insuficiente para comprar esta seda.',
    };
  }
  const prevQty = state.ownedSedas?.[sedaId] ?? 0;
  const newQty = prevQty + 1;
  return {
    state: {
      ...state,
      coins: state.coins - spec.price,
      ownedSedas: {
        ...(state.ownedSedas || {}),
        [sedaId]: newQty,
      },
    },
    boughtSedaId: sedaId,
    newQty,
    error: null,
  };
}

export interface ApplySedaResult {
  state: InventoryState;
  applied: boolean;
  error: string | null;
}

/**
 * Consumes 1 sheet of an owned Seda from inventory and applies its print
 * onto the chosen kite's silk customization (while preserving kite geometry).
 */
export function applyOwnedSedaToKite(
  state: InventoryState,
  instanceId: string,
  sedaId: string,
): ApplySedaResult {
  const spec = getSedaSpecById(sedaId);
  if (!spec) {
    return { state, applied: false, error: 'Seda inválida.' };
  }
  const kIdx = state.kites.findIndex((k) => k.instanceId === instanceId);
  if (kIdx < 0) {
    return { state, applied: false, error: 'Pipa não encontrada no inventário.' };
  }
  const target = state.kites[kIdx];
  if (!target.customization.useClassicSilk && target.customization.silkPatternId === sedaId) {
    return { state, applied: true, error: null };
  }
  const qty = state.ownedSedas?.[sedaId] ?? 0;
  if (qty <= 0) {
    return { state, applied: false, error: 'Você precisa comprar esta seda antes de aplicar.' };
  }

  const nextSedas = { ...(state.ownedSedas || {}) };
  if (qty <= 1) {
    delete nextSedas[sedaId];
  } else {
    nextSedas[sedaId] = qty - 1;
  }

  // Return any previously equipped catalog seda back to the player's stash
  const prevSedaId = !target.customization.useClassicSilk
    ? target.customization.silkPatternId
    : null;
  if (prevSedaId && prevSedaId !== sedaId && getSedaSpecById(prevSedaId)) {
    nextSedas[prevSedaId] = (nextSedas[prevSedaId] ?? 0) + 1;
  }

  const nextCustomization = cloneCustomization(target.customization);
  nextCustomization.useClassicSilk = false;
  nextCustomization.silkPatternId = sedaId;
  nextCustomization.silkBaseColor = spec.baseColor;

  const nextKites = [...state.kites];
  nextKites[kIdx] = {
    ...target,
    customization: nextCustomization,
  };

  return {
    state: {
      ...state,
      ownedSedas: nextSedas,
      kites: nextKites,
    },
    applied: true,
    error: null,
  };
}

/**
 * Unequips the catalog Seda applied to a kite, restoring classic silk while
 * returning 1 sheet of the removed Seda back into ownedSedas.
 */
export function unequipSedaFromKite(
  state: InventoryState,
  instanceId: string,
): ApplySedaResult {
  const kIdx = state.kites.findIndex((k) => k.instanceId === instanceId);
  if (kIdx < 0) {
    return { state, applied: false, error: 'Pipa não encontrada no inventário.' };
  }
  const target = state.kites[kIdx];
  const prevSedaId = !target.customization.useClassicSilk
    ? target.customization.silkPatternId
    : null;

  if (!prevSedaId) {
    return { state, applied: true, error: null };
  }

  const nextSedas = { ...(state.ownedSedas || {}) };
  if (getSedaSpecById(prevSedaId)) {
    nextSedas[prevSedaId] = (nextSedas[prevSedaId] ?? 0) + 1;
  }

  const defCustom = createDefaultCustomizationForModel(target.modelId);
  const nextCustomization = cloneCustomization(target.customization);
  nextCustomization.useClassicSilk = true;
  nextCustomization.silkPatternId = null;
  nextCustomization.silkBaseColor = defCustom.silkBaseColor;

  const nextKites = [...state.kites];
  nextKites[kIdx] = {
    ...target,
    customization: nextCustomization,
  };

  return {
    state: {
      ...state,
      ownedSedas: nextSedas,
      kites: nextKites,
    },
    applied: true,
    error: null,
  };
}

export interface BuyGearResult {
  state: InventoryState;
  boughtGearId: string | null;
  alreadyOwned: boolean;
  error: string | null;
}

export function buyCarretilhaFromShop(
  state: InventoryState,
  carretilhaId: string,
): BuyGearResult {
  const spec = getCarretilhaShopSpecById(carretilhaId);
  if (!spec || spec.id !== carretilhaId) {
    return { state, boughtGearId: null, alreadyOwned: false, error: 'Carretilha inválida.' };
  }
  if (state.gear.some((g) => g.id === carretilhaId)) {
    return {
      state: { ...state, equippedCarretilhaId: carretilhaId, equippedManivelaId: null },
      boughtGearId: carretilhaId,
      alreadyOwned: true,
      error: null,
    };
  }
  if (state.coins < spec.price) {
    return {
      state,
      boughtGearId: null,
      alreadyOwned: false,
      error: 'Saldo insuficiente para comprar esta carretilha.',
    };
  }

  const gearItem: OwnedGearItem = {
    id: spec.id,
    category: 'carretilhas',
    name: spec.name,
    subtitle: `${spec.stampStyle} · ${spec.colorLabel}`,
    imageUrl: spec.imageUrl,
  };

  return {
    state: {
      ...state,
      coins: state.coins - spec.price,
      gear: [...state.gear, gearItem],
      equippedCarretilhaId: spec.id,
      equippedManivelaId: null,
    },
    boughtGearId: spec.id,
    alreadyOwned: false,
    error: null,
  };
}

export function buyManivelaFromShop(
  state: InventoryState,
  manivelaId: string,
): BuyGearResult {
  const spec = getManivelaShopSpecById(manivelaId);
  if (!spec || spec.id !== manivelaId) {
    return { state, boughtGearId: null, alreadyOwned: false, error: 'Manivela inválida.' };
  }
  if (state.gear.some((g) => g.id === manivelaId)) {
    return {
      state: { ...state, equippedManivelaId: manivelaId, equippedCarretilhaId: null },
      boughtGearId: manivelaId,
      alreadyOwned: true,
      error: null,
    };
  }
  if (state.coins < spec.price) {
    return {
      state,
      boughtGearId: null,
      alreadyOwned: false,
      error: 'Saldo insuficiente para comprar esta manivela.',
    };
  }

  const reelPct = Math.round((spec.reelSpeedMultiplier - 1) * 100);
  const pullPct = Math.round((spec.pullResponseMultiplier - 1) * 100);
  const gearItem: OwnedGearItem = {
    id: spec.id,
    category: 'manivelas',
    name: spec.name,
    subtitle: `Recolh. +${reelPct}% · Puxão +${pullPct}%`,
    imageUrl: spec.thumbnailUrl,
  };

  return {
    state: {
      ...state,
      coins: state.coins - spec.price,
      gear: [...state.gear, gearItem],
      equippedManivelaId: spec.id,
      equippedCarretilhaId: null,
    },
    boughtGearId: spec.id,
    alreadyOwned: false,
    error: null,
  };
}

export function getLineRemainingStockMeters(
  state: InventoryState,
  lineId?: string | null,
): number {
  const id = lineId ?? state.equippedLinhaId;
  const spec = getLineTypeSpec(id);
  const map = state.lineStockMetersById;
  if (map && typeof map[spec.id] === 'number' && Number.isFinite(map[spec.id])) {
    return Math.max(0, Math.min(spec.maxLineMeters, Math.round(map[spec.id] * 100) / 100));
  }
  return spec.maxLineMeters;
}

export function setLineRemainingStockMeters(
  state: InventoryState,
  lineId: string,
  meters: number,
): InventoryState {
  const spec = getLineTypeSpec(lineId);
  const clamped = Math.max(
    0,
    Math.min(spec.maxLineMeters, Math.round((Number.isFinite(meters) ? meters : 0) * 100) / 100),
  );
  return {
    ...state,
    lineStockMetersById: {
      ...(state.lineStockMetersById || {}),
      [spec.id]: clamped,
    },
  };
}

export function consumeLineStockMeters(
  state: InventoryState,
  lineId: string,
  lostMeters: number,
): InventoryState {
  if (!Number.isFinite(lostMeters) || lostMeters <= 0) return state;
  const current = getLineRemainingStockMeters(state, lineId);
  return setLineRemainingStockMeters(state, lineId, current - lostMeters);
}

export function getLinhaRefillPrice(state: InventoryState, lineId: string): number {
  const spec = LINE_TYPE_CATALOG[lineId];
  if (!spec) return 0;
  const remaining = getLineRemainingStockMeters(state, spec.id);
  if (remaining >= spec.maxLineMeters - 0.1) return 0;
  const missingFraction = Math.max(0, Math.min(1, (spec.maxLineMeters - remaining) / Math.max(1, spec.maxLineMeters)));
  return Math.max(3, Math.ceil(spec.price * Math.max(0.25, missingFraction)));
}

export function refillLinhaFromShop(state: InventoryState, lineId: string): BuyGearResult {
  const spec = LINE_TYPE_CATALOG[lineId];
  if (!spec) {
    return { state, boughtGearId: null, alreadyOwned: false, error: 'Linha inválida.' };
  }
  if (!state.gear.some((g) => g.id === spec.id && g.category === 'linhas')) {
    return buyLinhaFromShop(state, lineId);
  }
  const remaining = getLineRemainingStockMeters(state, spec.id);
  if (remaining >= spec.maxLineMeters - 0.1) {
    return {
      state: { ...state, equippedLinhaId: spec.id },
      boughtGearId: spec.id,
      alreadyOwned: true,
      error: null,
    };
  }
  const refillPrice = getLinhaRefillPrice(state, spec.id);
  if (state.coins < refillPrice) {
    return {
      state,
      boughtGearId: null,
      alreadyOwned: true,
      error: 'Saldo insuficiente para recarregar este carretel de linha.',
    };
  }
  return {
    state: {
      ...state,
      coins: state.coins - refillPrice,
      equippedLinhaId: spec.id,
      lineStockMetersById: {
        ...(state.lineStockMetersById || {}),
        [spec.id]: spec.maxLineMeters,
      },
    },
    boughtGearId: spec.id,
    alreadyOwned: false,
    error: null,
  };
}

export function buyLinhaFromShop(state: InventoryState, lineId: string): BuyGearResult {
  const spec = LINE_TYPE_CATALOG[lineId];
  if (!spec) {
    return { state, boughtGearId: null, alreadyOwned: false, error: 'Linha inválida.' };
  }
  if (state.gear.some((g) => g.id === lineId)) {
    return {
      state: { ...state, equippedLinhaId: lineId },
      boughtGearId: lineId,
      alreadyOwned: true,
      error: null,
    };
  }
  if (state.coins < spec.price) {
    return {
      state,
      boughtGearId: null,
      alreadyOwned: false,
      error: 'Saldo insuficiente para comprar esta linha.',
    };
  }

  const gearItem: OwnedGearItem = {
    id: spec.id,
    category: 'linhas',
    name: spec.name,
    subtitle: `${spec.tierLabel} · ${spec.thicknessMm.toFixed(2)}mm · ${spec.maxLineMeters}m`,
    imageUrl: spec.imageUrl,
  };

  return {
    state: {
      ...state,
      coins: state.coins - spec.price,
      gear: [...state.gear, gearItem],
      equippedLinhaId: spec.id,
      lineStockMetersById: {
        ...(state.lineStockMetersById || {}),
        [spec.id]: spec.maxLineMeters,
      },
    },
    boughtGearId: spec.id,
    alreadyOwned: false,
    error: null,
  };
}

export interface BuyRodFinishResult {
  state: InventoryState;
  boughtFinishId: RodFinishId | null;
  alreadyOwned: boolean;
  error: string | null;
}

export function buyRodFinishFromShop(
  state: InventoryState,
  finishId: RodFinishId,
): BuyRodFinishResult {
  const spec = VARETA_SHOP_CATALOG.find((v) => v.id === finishId);
  if (!spec) {
    return { state, boughtFinishId: null, alreadyOwned: false, error: 'Tipo de vareta inválido.' };
  }
  const owned = state.ownedRodFinishes || ['bambu_natural'];
  if (owned.includes(finishId)) {
    return {
      state,
      boughtFinishId: finishId,
      alreadyOwned: true,
      error: null,
    };
  }
  if (state.coins < spec.price) {
    return {
      state,
      boughtFinishId: null,
      alreadyOwned: false,
      error: 'Saldo insuficiente para comprar este tipo de vareta.',
    };
  }
  return {
    state: {
      ...state,
      coins: state.coins - spec.price,
      ownedRodFinishes: [...owned, finishId],
    },
    boughtFinishId: finishId,
    alreadyOwned: false,
    error: null,
  };
}

export function getOwnedKiteSellPrice(item: OwnedKiteItem): number {
  return calculateKiteSellPrice({
    modelId: item.modelId,
    extraRabiolaMeters: item.extraRabiolaMeters,
    silkPatternId: item.customization.silkPatternId,
    shapesCount: item.customization.shapes.length,
    rodFinish: item.customization.frame.rodStyle?.finish,
    capturedCutId: item.capturedCutId,
  });
}

export interface SellKiteResult {
  state: InventoryState;
  sold: boolean;
  soldItem: OwnedKiteItem | null;
  earnedCoins: number;
  error: string | null;
}

/**
 * Sells an owned kite at Loja do Seu Zé.
 * Guards: prevents selling unowned kites and prevents selling the currently equipped kite.
 */
export function sellKiteFromInventory(
  state: InventoryState,
  instanceId: string,
): SellKiteResult {
  const target = state.kites.find((k) => k.instanceId === instanceId);
  if (!target) {
    return {
      state,
      sold: false,
      soldItem: null,
      earnedCoins: 0,
      error: 'Pipa não encontrada no inventário.',
    };
  }
  if (state.equippedKiteInstanceId === instanceId) {
    return {
      state,
      sold: false,
      soldItem: null,
      earnedCoins: 0,
      error: 'Desequipe esta pipa no inventário antes de vendê-la.',
    };
  }
  const earnedCoins = getOwnedKiteSellPrice(target);
  return {
    state: {
      ...state,
      coins: state.coins + earnedCoins,
      kites: state.kites.filter((k) => k.instanceId !== instanceId),
    },
    sold: true,
    soldItem: target,
    earnedCoins,
    error: null,
  };
}

export function creditCoins(state: InventoryState, amount: number): InventoryState {
  if (!Number.isFinite(amount) || amount <= 0) return state;
  return {
    ...state,
    coins: Math.max(0, state.coins + Math.floor(amount)),
  };
}

const INVENTORY_STORAGE_KEY = 'rei_da_pipa_inventory_v2';

function getSafeStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  const gt = globalThis as { localStorage?: Storage };
  return gt.localStorage ?? null;
}

export function loadSavedInventory(): InventoryState {
  const def = createInitialInventoryState();
  const store = getSafeStorage();
  if (!store) {
    return def;
  }
  try {
    const raw = store.getItem(INVENTORY_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<InventoryState>;
    if (!parsed || !Array.isArray(parsed.kites)) {
      return def;
    }

    const kites: OwnedKiteItem[] = parsed.kites
      .filter((k) => k && typeof k.instanceId === 'string' && k.modelId in KITE_CATALOG)
      .map((k) => {
        const spec = KITE_CATALOG[k.modelId];
        const baseCustom = createDefaultCustomizationForModel(k.modelId);
        const rawCustom = k.customization;
        const customization: KiteCustomizationConfig = rawCustom
          ? {
              modelId: k.modelId,
              useClassicSilk: rawCustom.useClassicSilk ?? true,
              silkPatternId:
                typeof rawCustom.silkPatternId === 'string' && rawCustom.silkPatternId.length > 0
                  ? rawCustom.silkPatternId
                  : null,
              silkBaseColor:
                typeof rawCustom.silkBaseColor === 'string'
                  ? rawCustom.silkBaseColor
                  : baseCustom.silkBaseColor,
              frame: isFrameEditableModel(k.modelId) && rawCustom.frame
                ? {
                    presetId: rawCustom.frame.presetId || baseCustom.frame.presetId,
                    bicoSizeCm: Number(rawCustom.frame.bicoSizeCm ?? baseCustom.frame.bicoSizeCm),
                    spine: { ...baseCustom.frame.spine, ...(rawCustom.frame.spine || {}), archDownCm: 0 },
                    upper: { ...baseCustom.frame.upper, ...(rawCustom.frame.upper || {}) },
                    lower: { ...baseCustom.frame.lower, ...(rawCustom.frame.lower || {}) },
                    rodStyle:
                      rawCustom.frame.rodStyle && typeof rawCustom.frame.rodStyle.finish === 'string'
                        ? { ...rawCustom.frame.rodStyle }
                        : undefined,
                  }
                : isTwoStickEditableModel(k.modelId) && rawCustom.frame
                  ? (() => {
                      const defSpine =
                        k.modelId === 'raia_veloster' ? RAIA_VELOSTER_DEFAULT_SPINE_CM : RAIA_DEFAULT_SPINE_CM;
                      const defUpper =
                        k.modelId === 'raia_veloster' ? RAIA_VELOSTER_DEFAULT_UPPER_CM : RAIA_DEFAULT_UPPER_CM;
                      const defArch =
                        k.modelId === 'raia_veloster'
                          ? RAIA_VELOSTER_DEFAULT_ARCH_CM
                          : RAIA_DEFAULT_ARCH_CM;
                      const rawOffsetY = Number(
                        rawCustom.frame.upper?.offsetY ?? baseCustom.frame.upper.offsetY ?? 0,
                      );
                      return {
                        ...baseCustom.frame,
                        spine: {
                          ...baseCustom.frame.spine,
                          lengthCm: Math.max(
                            44,
                            Math.min(80, Number(rawCustom.frame.spine?.lengthCm ?? defSpine) || defSpine),
                          ),
                          thicknessMm: Math.max(
                            1.0,
                            Math.min(4.5, Number(rawCustom.frame.spine?.thicknessMm ?? baseCustom.frame.spine.thicknessMm)),
                          ),
                          curvature: 0,
                        },
                        upper: {
                          ...baseCustom.frame.upper,
                          lengthCm: Math.max(
                            42,
                            Math.min(
                              78,
                              rawCustom.frame.upper?.lengthCm === 40 || !Number.isFinite(rawCustom.frame.upper?.lengthCm)
                                ? defUpper
                                : Number(rawCustom.frame.upper?.lengthCm),
                            ),
                          ),
                          thicknessMm: Math.max(
                            1.0,
                            Math.min(4.5, Number(rawCustom.frame.upper?.thicknessMm ?? baseCustom.frame.upper.thicknessMm)),
                          ),
                          curvature: 0,
                          offsetY: Math.max(-0.08, Math.min(0.08, Number.isFinite(rawOffsetY) ? rawOffsetY : 0)),
                          archDownCm: Math.max(
                            0,
                            Math.min(
                              9.5,
                              typeof rawCustom.frame.upper?.archDownCm === 'number' && Number.isFinite(rawCustom.frame.upper.archDownCm)
                                ? rawCustom.frame.upper.archDownCm
                                : defArch,
                            ),
                          ),
                        },
                        rodStyle:
                          rawCustom.frame.rodStyle && typeof rawCustom.frame.rodStyle.finish === 'string'
                            ? {
                                finish: rawCustom.frame.rodStyle.finish,
                                spineColor: rawCustom.frame.rodStyle.spineColor,
                                upperColor: rawCustom.frame.rodStyle.upperColor,
                              }
                            : baseCustom.frame.rodStyle
                            ? { ...baseCustom.frame.rodStyle }
                            : undefined,
                      };
                    })()
                  : {
                      ...baseCustom.frame,
                      rodStyle:
                        rawCustom.frame?.rodStyle && typeof rawCustom.frame.rodStyle.finish === 'string'
                          ? { ...rawCustom.frame.rodStyle }
                          : undefined,
                    },
              shapes: Array.isArray(rawCustom.shapes)
                ? rawCustom.shapes.map((s, i) => ({
                    id: typeof s.id === 'string' ? s.id : `shape-${i}`,
                    kind: s.kind || 'band',
                    color: typeof s.color === 'string' ? s.color : '#ef4444',
                    x: Number(s.x ?? 0),
                    y: Number(s.y ?? 0),
                    scale: Number(s.scale ?? 1),
                    width: Number(s.width ?? 0.6),
                    height: Number(s.height ?? 0.3),
                    rotationDeg: Number(s.rotationDeg ?? 0),
                  }))
                : [],
              noseOrnament: normalizeNoseOrnament(rawCustom.noseOrnament, k.modelId),
            }
          : baseCustom;

        return {
          instanceId: k.instanceId,
          modelId: k.modelId,
          name: typeof k.name === 'string' ? k.name : spec.name,
          extraRabiolaMeters: spec.hasRabiola
            ? Math.max(0, Math.min(spec.maxExtraRabiolaMeters, Math.floor(Number(k.extraRabiolaMeters ?? 0))))
            : 0,
          customization,
          ...(typeof k.capturedCutId === 'string' ? { capturedCutId: k.capturedCutId } : {}),
        };
      });

    // Restore gear while filtering out old removed generic models and preserving real shop specs
    const gearMap = new Map<string, OwnedGearItem>();
    for (const g of def.gear) {
      gearMap.set(g.id, { ...g });
    }
    if (Array.isArray(parsed.gear)) {
      for (const rawG of parsed.gear) {
        if (
          rawG &&
          typeof rawG.id === 'string' &&
          (rawG.category === 'carretilhas' || rawG.category === 'manivelas' || rawG.category === 'linhas')
        ) {
          if (rawG.category === 'linhas') {
            const lineSpec = LINE_TYPE_CATALOG[rawG.id];
            if (!lineSpec) continue; // drop removed generic lines
            gearMap.set(lineSpec.id, {
              id: lineSpec.id,
              category: 'linhas',
              name: lineSpec.name,
              subtitle: `${lineSpec.typeName} · ${lineSpec.maxLineMeters}m`,
              imageUrl: lineSpec.imageUrl,
            });
          } else if (rawG.category === 'manivelas') {
            const manSpec = MANIVELA_SHOP_CATALOG.find((m) => m.id === rawG.id);
            if (!manSpec) continue;
            const reelPct = Math.round((manSpec.reelSpeedMultiplier - 1) * 100);
            const pullPct = Math.round((manSpec.pullResponseMultiplier - 1) * 100);
            gearMap.set(manSpec.id, {
              id: manSpec.id,
              category: 'manivelas',
              name: manSpec.name,
              subtitle: `Recolh. +${reelPct}% · Puxão +${pullPct}%`,
              imageUrl: manSpec.thumbnailUrl,
            });
          } else {
            const carSpec = CARRETILHA_SHOP_CATALOG.find((c) => c.id === rawG.id);
            if (!carSpec) continue; // drop removed generic carretilhas
            gearMap.set(carSpec.id, {
              id: carSpec.id,
              category: 'carretilhas',
              name: carSpec.name,
              subtitle: `${carSpec.stampStyle} · ${carSpec.colorLabel}`,
              imageUrl: carSpec.imageUrl,
            });
          }
        }
      }
    }
    const gear = Array.from(gearMap.values());

    const ownedSedas: Record<string, number> = {};
    if (parsed.ownedSedas && typeof parsed.ownedSedas === 'object') {
      for (const [sid, qty] of Object.entries(parsed.ownedSedas)) {
        if (getSedaSpecById(sid) && typeof qty === 'number' && Number.isFinite(qty) && qty > 0) {
          ownedSedas[sid] = Math.floor(qty);
        }
      }
    }

    const rodSet = new Set<RodFinishId>(['bambu_natural']);
    if (Array.isArray(parsed.ownedRodFinishes)) {
      for (const rf of parsed.ownedRodFinishes) {
        if (VARETA_SHOP_CATALOG.some((v) => v.id === rf)) {
          rodSet.add(rf as RodFinishId);
        }
      }
    }

    const ownedBikes: BikeId[] = Array.isArray(parsed.ownedBikes)
      ? Array.from(new Set(parsed.ownedBikes.filter((id): id is BikeId => isValidBikeId(id))))
      : [];
    const equippedBikeId: BikeId | null =
      isValidBikeId(parsed.equippedBikeId) && ownedBikes.includes(parsed.equippedBikeId)
        ? parsed.equippedBikeId
        : ownedBikes[0] ?? null;

    const ownedBamboos: BambooId[] = Array.isArray(parsed.ownedBamboos)
      ? Array.from(new Set(parsed.ownedBamboos.filter((id): id is BambooId => isValidBambooId(id))))
      : [];
    const equippedBambooId: BambooId | null =
      isValidBambooId(parsed.equippedBambooId) && ownedBamboos.includes(parsed.equippedBambooId)
        ? parsed.equippedBambooId
        : null;

    const ownedMarimbas: OwnedMarimbaItem[] = [];
    const seenMarimbaInstanceIds = new Set<string>();
    if (Array.isArray(parsed.ownedMarimbas)) {
      for (const rawM of parsed.ownedMarimbas) {
        if (
          rawM &&
          typeof rawM.instanceId === 'string' &&
          rawM.instanceId.length > 0 &&
          !seenMarimbaInstanceIds.has(rawM.instanceId) &&
          isValidMarimbaId(rawM.specId) &&
          isValidMarimbaColorId(rawM.colorId)
        ) {
          seenMarimbaInstanceIds.add(rawM.instanceId);
          const mSpec = getMarimbaSpecById(rawM.specId);
          const cSpec = getMarimbaColorById(rawM.colorId);
          if (mSpec) {
            ownedMarimbas.push({
              instanceId: rawM.instanceId,
              specId: mSpec.id,
              colorId: cSpec.id,
              name: mSpec.name,
              subtitle: `${mSpec.tierLabel} · Nylon ${cSpec.name} (${mSpec.maxRangeMeters}m)`,
            });
          }
        }
      }
    }
    const equippedMarimbaInstanceId: string | null =
      typeof parsed.equippedMarimbaInstanceId === 'string' &&
      ownedMarimbas.some((m) => m.instanceId === parsed.equippedMarimbaInstanceId)
        ? parsed.equippedMarimbaInstanceId
        : null;

    const equippedManivelaId =
      typeof parsed.equippedManivelaId === 'string' &&
      gear.some((g) => g.id === parsed.equippedManivelaId && g.category === 'manivelas')
        ? parsed.equippedManivelaId
        : null;

    const equippedCarretilhaId =
      equippedManivelaId !== null
        ? null
        : parsed.equippedCarretilhaId === null
        ? null
        : typeof parsed.equippedCarretilhaId === 'string' &&
          gear.some((g) => g.id === parsed.equippedCarretilhaId && g.category === 'carretilhas')
          ? parsed.equippedCarretilhaId
          : def.equippedCarretilhaId;

    const equippedLinhaId =
      typeof parsed.equippedLinhaId === 'string' &&
      gear.some((g) => g.id === parsed.equippedLinhaId && g.category === 'linhas')
        ? parsed.equippedLinhaId
        : def.equippedLinhaId;

    const maxKiteRabiolaUsed = kites.reduce((maxM, k) => {
      const m = kiteHasRabiola(k.modelId) ? getEffectiveRabiolaMeters(k) : 0;
      return m > maxM ? m : maxM;
    }, 0);
    const rabiolaStockMeters =
      typeof parsed.rabiolaStockMeters === 'number' && Number.isFinite(parsed.rabiolaStockMeters)
        ? Math.max(0, Math.floor(parsed.rabiolaStockMeters))
        : Math.max(INITIAL_RABIOLA_STOCK_METERS, maxKiteRabiolaUsed);

    const styleSet = new Set<string>([DEFAULT_RABIOLA_STYLE_ID]);
    if (Array.isArray(parsed.ownedRabiolaStyles)) {
      for (const sid of parsed.ownedRabiolaStyles) {
        if (isValidRabiolaStyleId(sid) || RABIOLA_STYLE_CATALOG.some((s) => s.id === sid)) {
          styleSet.add(sid);
        }
      }
    }
    const ownedRabiolaStyles = Array.from(styleSet);
    const equippedRabiolaStyleId =
      typeof parsed.equippedRabiolaStyleId === 'string' &&
      ownedRabiolaStyles.includes(parsed.equippedRabiolaStyleId)
        ? parsed.equippedRabiolaStyleId
        : DEFAULT_RABIOLA_STYLE_ID;

    const lineStockMetersById: Record<string, number> = {};
    const rawLineStocks =
      parsed.lineStockMetersById && typeof parsed.lineStockMetersById === 'object'
        ? (parsed.lineStockMetersById as Record<string, unknown>)
        : {};
    for (const g of gear) {
      if (g.category !== 'linhas') continue;
      const lSpec = LINE_TYPE_CATALOG[g.id];
      if (!lSpec) continue;
      const rawVal = rawLineStocks[g.id];
      lineStockMetersById[g.id] =
        typeof rawVal === 'number' && Number.isFinite(rawVal)
          ? Math.max(0, Math.min(lSpec.maxLineMeters, Math.round(rawVal * 100) / 100))
          : lSpec.maxLineMeters;
    }

    const recoveredLineSegments: SerializedRecoveredLineSegment[] = [];
    const seenRecIds = new Set<string>();
    if (Array.isArray(parsed.recoveredLineSegments)) {
      for (const rawSeg of parsed.recoveredLineSegments) {
        if (!rawSeg || typeof rawSeg !== 'object') continue;
        const r = rawSeg as Partial<SerializedRecoveredLineSegment>;
        if (
          typeof r.id !== 'string' ||
          !r.id ||
          seenRecIds.has(r.id) ||
          typeof r.lengthMeters !== 'number' ||
          !Number.isFinite(r.lengthMeters) ||
          r.lengthMeters < 0.1
        ) {
          continue;
        }
        seenRecIds.add(r.id);
        const lSpec = getLineTypeSpec(typeof r.lineId === 'string' ? r.lineId : 'linha-zorvex');
        const clampedLen = Math.min(400, Math.round(r.lengthMeters * 100) / 100);
        recoveredLineSegments.push({
          id: r.id,
          lineId: lSpec.id,
          label: typeof r.label === 'string' && r.label ? r.label : lSpec.name,
          colorHex:
            typeof r.colorHex === 'number' && Number.isFinite(r.colorHex)
              ? Math.max(0, Math.min(0xffffff, Math.round(r.colorHex)))
              : lSpec.colorHex,
          thickness:
            typeof r.thickness === 'number' && Number.isFinite(r.thickness)
              ? Math.max(0.5, Math.min(2.5, r.thickness))
              : 1.15,
          fiberScale:
            typeof r.fiberScale === 'number' && Number.isFinite(r.fiberScale)
              ? Math.max(0.5, Math.min(2.5, r.fiberScale))
              : 1.15,
          lengthMeters: clampedLen,
          source: 'captured',
          ...(typeof r.cutId === 'string' && r.cutId ? { cutId: r.cutId } : {}),
        });
        if (recoveredLineSegments.length >= 40) break;
      }
    }
    const recoveredLineCutIds: string[] = [];
    const seenRecCutIds = new Set<string>();
    if (Array.isArray(parsed.recoveredLineCutIds)) {
      for (const rawCid of parsed.recoveredLineCutIds) {
        if (typeof rawCid === 'string' && rawCid && !seenRecCutIds.has(rawCid)) {
          seenRecCutIds.add(rawCid);
          recoveredLineCutIds.push(rawCid);
        }
      }
    }
    for (const seg of recoveredLineSegments) {
      if (seg.cutId && !seenRecCutIds.has(seg.cutId)) {
        seenRecCutIds.add(seg.cutId);
        recoveredLineCutIds.push(seg.cutId);
      }
    }

    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : def.coins,
      kites,
      gear,
      ownedSedas,
      ownedRodFinishes: Array.from(rodSet),
      ownedBikes,
      equippedBikeId,
      ownedBamboos,
      equippedBambooId,
      ownedMarimbas,
      equippedMarimbaInstanceId,
      rabiolaStockMeters,
      ownedRabiolaStyles,
      equippedRabiolaStyleId,
      // Requirement: Player spawns on the map without any equipped/flying kite
      equippedKiteInstanceId: null,
      equippedCarretilhaId,
      equippedManivelaId,
      equippedLinhaId,
      lineStockMetersById,
      recoveredLineSegments,
      recoveredLineCutIds: recoveredLineCutIds.slice(-250),
      maxSlots: def.maxSlots,
    };
  } catch {
    return def;
  }
}

export function saveInventoryToStorage(state: InventoryState): void {
  const store = getSafeStorage();
  if (!store) return;
  try {
    store.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
