import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  cloneCustomization,
  createDefaultCustomizationForModel,
  createSilkShape,
  DOWNWARD_ARCH_PRESETS,
  FRAME_PRESETS,
  getDownwardArchLevelForCm,
  hasEditableRods,
  isFrameEditableModel,
  isTwoStickEditableModel,
  NOSE_ORNAMENT_CATALOG,
  normalizeNoseOrnament,
  supportsNoseOrnament,
  PERSONALIZAR_QUICK_COLORS,
  PERSONALIZAR_UI_SHAPE_KINDS,
  pushHistoryState,
  redoHistoryState,
  SHAPE_LABELS,
  undoHistoryState,
  type KiteCustomizationConfig,
  type KiteModelId,
  type RodFinishId,
  type SilkShape,
  type SilkShapeKind,
  type StickId,
  type UndoRedoHistory,
} from '../game/kiteCustomization';
import {
  getEffectiveRabiolaMeters,
  getOwnedKiteSellPrice,
  KITE_CATALOG,
  kiteHasRabiola,
  SHOP_CATALOG_ORDER,
  type ApplySedaResult,
  type BuyBambooResult,
  type BuyGearResult,
  type BuyKiteResult,
  type BuyRabiolaPackResult,
  type BuyRodFinishResult,
  type BuySedaResult,
  type InventoryState,
  type OwnedKiteItem,
  type SellKiteResult,
} from '../game/kiteInventory';
import {
  ALL_LINE_TIERS,
  getLineTextureLabel,
  LINE_SHOP_ORDER,
  LINE_TIER_LABELS,
  LINE_TYPE_CATALOG,
  type LineTierId,
} from '../game/kiteLineTypes';
import {
  DEFAULT_MARIMBA_COLOR_ID,
  getMarimbaColorById,
  getMarimbaSpecById,
  MARIMBA_CATALOG,
  MARIMBA_COLOR_CATALOG,
  type MarimbaColorId,
  type MarimbaId,
} from '../game/marimbaCatalog';
import {
  getManivelaShopSpecById,
  MANIVELA_SHOP_CATALOG,
} from '../game/manivelaCatalog';
import {
  DEFAULT_RABIOLA_STYLE_ID,
  getRabiolaStyleSpecById,
  INITIAL_RABIOLA_STOCK_METERS,
  RABIOLA_PACK_CATALOG,
  RABIOLA_STYLE_CATALOG,
} from '../game/rabiolaCatalog';
import type { BuyMarimbaResult } from '../game/kiteInventory';
import { getLineRemainingStockMeters, getLinhaRefillPrice } from '../game/kiteInventory';
import {
  BAMBOO_CATALOG,
  CARRETILHA_SHOP_CATALOG,
  getBambooSpecById,
  getSedaSpecById,
  SEDA_CATALOG,
  VARETA_SHOP_CATALOG,
  type BambooId,
} from '../game/shopCatalog';
import { isKiteModelAllowedInMap } from '../game/mapPartition';
import type { PlayableMapId } from '../game/types';
import { ColorPickerField } from './ColorPickerField';
import { KitePreview3D } from './KitePreview3D';
import { KiteThumbnail } from './KiteThumbnail';

export interface ShopModalProps {
  inventory: InventoryState;
  activeMapId?: PlayableMapId;
  onBuyKite: (modelId: KiteModelId) => BuyKiteResult;
  onBuySeda: (sedaId: string) => BuySedaResult;
  onApplySedaToKite: (instanceId: string, sedaId: string) => ApplySedaResult;
  onUnequipSedaFromKite: (instanceId: string) => ApplySedaResult;
  onBuyCarretilha: (carretilhaId: string) => BuyGearResult;
  onBuyManivela: (manivelaId: string) => BuyGearResult;
  onBuyLinha: (lineId: string) => BuyGearResult;
  onRefillLinha?: (lineId: string) => BuyGearResult;
  onBuyRabiola: (meters: number, styleId: string) => BuyRabiolaPackResult;
  onBuyRodFinish: (finishId: RodFinishId) => BuyRodFinishResult;
  onBuyBamboo: (bambooId: BambooId) => BuyBambooResult;
  onEquipBamboo: (bambooId: BambooId | null) => void;
  onBuyMarimba: (specId: MarimbaId, colorId: MarimbaColorId) => BuyMarimbaResult;
  onEquipMarimba?: (instanceId: string) => void;
  onUnequipMarimba?: () => void;
  onEquipGear: (gearId: string) => void;
  onUnequipCarretilha?: () => void;
  onUnequipManivela?: () => void;
  onEquipKite: (instanceId: string) => void;
  onUnequipKite: () => void;
  onSellKite: (instanceId: string) => SellKiteResult;
  onSaveAndApply: (config: KiteCustomizationConfig, instanceId: string) => void;
  onClose: () => void;
}

type ShopTab =
  | 'sedas'
  | 'carretilhas'
  | 'manivelas'
  | 'linhas'
  | 'rabiolas'
  | 'varetas'
  | 'bambus'
  | 'marimbas'
  | 'personalizar'
  | 'inventario';

type PreviewSubject =
  | { mode: 'kite'; modelId?: KiteModelId | null; sedaId?: string | null }
  | { mode: 'carretilha'; variantId: string; lineColorHex?: number }
  | { mode: 'manivela'; manivelaId: string }
  | { mode: 'linha'; lineTypeId: string }
  | { mode: 'bamboo'; bambooId: BambooId }
  | { mode: 'marimba'; specId: MarimbaId; colorId: MarimbaColorId }
  | { mode: 'rabiola'; styleId: string; meters?: number };

const STICK_META: Array<{ id: StickId; label: string; short: string }> = [
  { id: 'spine', label: '1. Vareta Central (Espinha)', short: 'Central' },
  { id: 'upper', label: '2. Vareta Superior', short: 'Superior' },
  { id: 'lower', label: '3. Vareta Inferior', short: 'Inferior' },
];

const QUICK_COLORS = [...PERSONALIZAR_QUICK_COLORS];

const CATEGORY_TABS: Array<{ id: ShopTab; label: string }> = [
  { id: 'sedas', label: 'Sedas' },
  { id: 'carretilhas', label: 'Carretilhas' },
  { id: 'manivelas', label: 'Manivelas' },
  { id: 'linhas', label: 'Linhas' },
  { id: 'rabiolas', label: 'Rabiolas' },
  { id: 'varetas', label: 'Varetas' },
  { id: 'bambus', label: 'Bambus' },
  { id: 'marimbas', label: 'Marimbas' },
  { id: 'personalizar', label: 'Personalizar' },
  { id: 'inventario', label: 'Inventário' },
];

type SedaFilterKind = 'todas' | 'ilustradas' | 'estampadas' | 'solidas' | 'luminosas';
type SedaPreviewShape =
  | 'auto'
  | 'tradicional'
  | 'pipao'
  | 'raia'
  | 'raia_veloster'
  | 'flechinha'
  | 'peixinho';

const SEDA_FILTER_TABS: Array<{ id: SedaFilterKind; label: string }> = [
  { id: 'todas', label: 'Todas' },
  { id: 'ilustradas', label: 'Ilustradas' },
  { id: 'estampadas', label: 'Estampadas' },
  { id: 'solidas', label: 'Cores Sólidas' },
  { id: 'luminosas', label: 'Luminosas' },
];

const SEDA_PREVIEW_SHAPES: Array<{ id: SedaPreviewShape; label: string }> = [
  { id: 'auto', label: 'Pipa Ativa' },
  { id: 'peixinho', label: 'Peixinho' },
  { id: 'flechinha', label: 'Flechinha' },
  { id: 'raia', label: 'Raia Verde' },
  { id: 'raia_veloster', label: 'Raia Veloster' },
  { id: 'tradicional', label: 'Pipa Tradicional' },
  { id: 'pipao', label: 'Pipão' },
];

export const ShopModal: React.FC<ShopModalProps> = ({
  inventory,
  activeMapId,
  onBuyKite,
  onBuySeda,
  onApplySedaToKite,
  onUnequipSedaFromKite,
  onBuyCarretilha,
  onBuyManivela,
  onBuyLinha,
  onRefillLinha,
  onBuyRabiola,
  onBuyRodFinish,
  onBuyBamboo,
  onEquipBamboo,
  onBuyMarimba,
  onEquipMarimba,
  onUnequipMarimba,
  onEquipGear,
  onUnequipCarretilha,
  onUnequipManivela,
  onEquipKite,
  onUnequipKite,
  onSellKite,
  onSaveAndApply,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ShopTab>('sedas');
  const [sedaFilter, setSedaFilter] = useState<SedaFilterKind>('todas');
  const [lineTierFilter, setLineTierFilter] = useState<'todas' | LineTierId>('todas');
  const [sedaPreviewShape, setSedaPreviewShape] = useState<SedaPreviewShape>('auto');
  const [selectedRabiolaStyleId, setSelectedRabiolaStyleId] = useState<string>(
    () => inventory.equippedRabiolaStyleId || DEFAULT_RABIOLA_STYLE_ID,
  );
  const [selectedMarimbaSpecId, setSelectedMarimbaSpecId] = useState<MarimbaId>(
    () => MARIMBA_CATALOG[0].id,
  );
  const [selectedMarimbaColorId, setSelectedMarimbaColorId] = useState<MarimbaColorId>(
    DEFAULT_MARIMBA_COLOR_ID,
  );
  const [previewSubject, setPreviewSubject] = useState<PreviewSubject>({
    mode: 'kite',
    modelId: null,
    sedaId: null,
  });
  const [shopNotice, setShopNotice] = useState<{
    text: string;
    tone: 'ok' | 'error';
  } | null>(null);
  const [sellConfirmTarget, setSellConfirmTarget] = useState<OwnedKiteItem | null>(null);
  const catalogScrollRef = useRef<HTMLDivElement>(null);

  const isCanavialCommonOnly = activeMapId === 'pipao_rabioludo';

  const allowedOwnedKites = useMemo(
    () =>
      isCanavialCommonOnly
        ? inventory.kites.filter((k) => isKiteModelAllowedInMap(k.modelId, activeMapId))
        : inventory.kites,
    [inventory.kites, isCanavialCommonOnly, activeMapId],
  );

  const visibleSedaPreviewShapes = useMemo(
    () =>
      isCanavialCommonOnly
        ? SEDA_PREVIEW_SHAPES.filter(
            (s) => s.id === 'auto' || s.id === 'tradicional' || s.id === 'pipao',
          )
        : SEDA_PREVIEW_SHAPES,
    [isCanavialCommonOnly],
  );

  const buyableCatalogOrder = useMemo(
    () =>
      SHOP_CATALOG_ORDER.filter((m) => isKiteModelAllowedInMap(m, activeMapId)),
    [activeMapId],
  );

  const [editingInstanceId, setEditingInstanceId] = useState<string>(() => {
    const firstAllowed = isCanavialCommonOnly
      ? inventory.kites.find((k) => isKiteModelAllowedInMap(k.modelId, activeMapId))
      : null;
    return (
      (isCanavialCommonOnly &&
      inventory.equippedKiteInstanceId &&
      inventory.kites.some(
        (k) =>
          k.instanceId === inventory.equippedKiteInstanceId &&
          isKiteModelAllowedInMap(k.modelId, activeMapId),
      )
        ? inventory.equippedKiteInstanceId
        : !isCanavialCommonOnly
        ? inventory.equippedKiteInstanceId
        : firstAllowed?.instanceId) ??
      inventory.kites[0]?.instanceId ??
      'starter-peixinho-1'
    );
  });

  const editingItem = useMemo(
    () =>
      allowedOwnedKites.find((k) => k.instanceId === editingInstanceId) ??
      allowedOwnedKites[0] ??
      inventory.kites.find((k) => k.instanceId === editingInstanceId) ??
      inventory.kites[0] ??
      null,
    [allowedOwnedKites, inventory.kites, editingInstanceId],
  );

  const [selectedStick, setSelectedStick] = useState<StickId>('spine');
  const [showWhiteSilkInModify, setShowWhiteSilkInModify] = useState(false);

  const [history, setHistory] = useState<UndoRedoHistory<KiteCustomizationConfig>>(() => {
    const startCfg =
      editingItem?.customization ??
      createDefaultCustomizationForModel(isCanavialCommonOnly ? 'tradicional' : 'peixinho');
    return {
      past: [],
      present: cloneCustomization(startCfg),
      future: [],
    };
  });
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(
    () => history.present.shapes[history.present.shapes.length - 1]?.id ?? null,
  );
  const [savedFeedback, setSavedFeedback] = useState(false);

  const showNotice = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    setShopNotice({ text, tone });
  }, []);

  const selectOwnedKiteToEdit = useCallback(
    (instanceId: string, jumpTab?: ShopTab) => {
      const found = inventory.kites.find((k) => k.instanceId === instanceId);
      if (!found) return;
      setEditingInstanceId(found.instanceId);
      setHistory({
        past: [],
        present: cloneCustomization(found.customization),
        future: [],
      });
      setSelectedShapeId(
        found.customization.shapes[found.customization.shapes.length - 1]?.id ?? null,
      );
      setSavedFeedback(false);
      setSedaPreviewShape('auto');
      setPreviewSubject({ mode: 'kite', modelId: null, sedaId: null });
      if (jumpTab) {
        setActiveTab(jumpTab);
        if (catalogScrollRef.current) {
          catalogScrollRef.current.scrollTop = 0;
        }
      }
    },
    [inventory.kites],
  );

  const config = history.present;
  const editingModelId: KiteModelId = editingItem?.modelId ?? 'peixinho';
  const canEditFrame = isFrameEditableModel(editingModelId);
  const isRaiaRodEditor = isTwoStickEditableModel(editingModelId);
  const canEditRods = hasEditableRods(editingModelId);
  const effectiveSelectedStick: StickId =
    isRaiaRodEditor && selectedStick === 'lower' ? 'upper' : selectedStick;

  const commitChange = useCallback(
    (updater: (prev: KiteCustomizationConfig) => KiteCustomizationConfig) => {
      setSavedFeedback(false);
      setHistory((prev) => pushHistoryState(prev, updater(cloneCustomization(prev.present))));
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setSavedFeedback(false);
    setHistory((prev) => undoHistoryState(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setSavedFeedback(false);
    setHistory((prev) => redoHistoryState(prev));
  }, []);

  const handleSelectTab = (tab: ShopTab) => {
    setActiveTab(tab);
    setSellConfirmTarget(null);
    if (catalogScrollRef.current) {
      catalogScrollRef.current.scrollTop = 0;
    }
    if (tab === 'carretilhas') {
      const eqSpec =
        CARRETILHA_SHOP_CATALOG.find((c) => c.id === inventory.equippedCarretilhaId) ??
        CARRETILHA_SHOP_CATALOG[0];
      setPreviewSubject({
        mode: 'carretilha',
        variantId: eqSpec.variantId,
        lineColorHex:
          LINE_TYPE_CATALOG[inventory.equippedLinhaId || 'linha-krypton-x']?.colorHex,
      });
    } else if (tab === 'manivelas') {
      const eqSpec =
        getManivelaShopSpecById(inventory.equippedManivelaId) ?? MANIVELA_SHOP_CATALOG[0];
      setPreviewSubject({
        mode: 'manivela',
        manivelaId: eqSpec.id,
      });
    } else if (tab === 'linhas') {
      setPreviewSubject({
        mode: 'linha',
        lineTypeId: inventory.equippedLinhaId || 'linha-krypton-x',
      });
    } else if (tab === 'rabiolas') {
      setPreviewSubject({
        mode: 'rabiola',
        styleId: selectedRabiolaStyleId,
      });
    } else if (tab === 'bambus') {
      setPreviewSubject({
        mode: 'bamboo',
        bambooId: inventory.equippedBambooId ?? 'bambu-pequeno',
      });
    } else if (tab === 'marimbas') {
      setPreviewSubject({
        mode: 'marimba',
        specId: selectedMarimbaSpecId,
        colorId: selectedMarimbaColorId,
      });
    } else {
      setPreviewSubject((prev) =>
        prev.mode === 'kite' ? prev : { mode: 'kite', modelId: null, sedaId: null },
      );
    }
  };

  // Keyboard shortcuts inside shop modal: ESC to close, Ctrl+Z / Ctrl+Y for undo/redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleRedo, handleUndo, onClose]);

  const selectedShape = useMemo(
    () => config.shapes.find((s) => s.id === selectedShapeId) ?? null,
    [config.shapes, selectedShapeId],
  );

  const activeStickData = config.frame[effectiveSelectedStick];

  const updateStickField = (
    field: 'lengthCm' | 'thicknessMm' | 'curvature' | 'archDownCm' | 'offsetY',
    value: number,
    stickOverride?: StickId,
  ) => {
    const targetStick = stickOverride ?? effectiveSelectedStick;
    commitChange((next) => {
      next.frame[targetStick] = {
        ...next.frame[targetStick],
        [field]: value,
      };
      return next;
    });
  };

  const updateStickColor = (stickId: StickId, colorHex: string) => {
    commitChange((next) => {
      const prevStyle = next.frame.rodStyle ?? { finish: 'fibra_colorida' as RodFinishId };
      const nextStyle = {
        ...prevStyle,
        finish: 'fibra_colorida' as RodFinishId,
      };
      if (stickId === 'spine') nextStyle.spineColor = colorHex;
      else if (stickId === 'upper') nextStyle.upperColor = colorHex;
      else if (!isRaiaRodEditor) nextStyle.lowerColor = colorHex;
      next.frame.rodStyle = nextStyle;
      return next;
    });
  };

  const applyPreset = (presetId: string) => {
    const found = FRAME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    commitChange((next) => {
      next.frame = {
        presetId: found.frame.presetId,
        bicoSizeCm: found.frame.bicoSizeCm,
        spine: { ...found.frame.spine },
        upper: { ...found.frame.upper },
        lower: { ...found.frame.lower },
        rodStyle: next.frame.rodStyle,
      };
      return next;
    });
  };

  const handleBuyCatalogKite = (modelId: KiteModelId) => {
    setPreviewSubject({ mode: 'kite', modelId, sedaId: null });
    const res = onBuyKite(modelId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    if (res.boughtItem) {
      showNotice(
        `${res.boughtItem.name} comprada e adicionada ao seu inventário!`,
        'ok',
      );
      setEditingInstanceId(res.boughtItem.instanceId);
      setHistory({
        past: [],
        present: cloneCustomization(res.boughtItem.customization),
        future: [],
      });
    }
  };

  const handleBuySeda = (sedaId: string) => {
    const spec = getSedaSpecById(sedaId);
    setPreviewSubject({ mode: 'kite', modelId: null, sedaId });
    const res = onBuySeda(sedaId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    showNotice(
      `Seda "${spec?.name ?? sedaId}" comprada! Você tem ${res.newQty} folha(s) no inventário.`,
      'ok',
    );
  };

  const handleApplySeda = (sedaId: string) => {
    if (!editingItem) {
      showNotice('Selecione ou compre uma pipa no inventário para aplicar esta seda.', 'error');
      return;
    }
    const res = onApplySedaToKite(editingItem.instanceId, sedaId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    const spec = getSedaSpecById(sedaId);
    setHistory((prev) => {
      const next = cloneCustomization(prev.present);
      next.useClassicSilk = false;
      next.silkPatternId = sedaId;
      if (spec) next.silkBaseColor = spec.baseColor;
      return pushHistoryState(prev, next);
    });
    setPreviewSubject({ mode: 'kite', modelId: null, sedaId: null });
    showNotice(`Estampa "${spec?.name ?? sedaId}" aplicada em ${editingItem.name}!`, 'ok');
  };

  const handleUnequipSeda = () => {
    if (!editingItem) return;
    const prevSpec = config.silkPatternId ? getSedaSpecById(config.silkPatternId) : null;
    const res = onUnequipSedaFromKite(editingItem.instanceId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    const defaultCfg = createDefaultCustomizationForModel(editingItem.modelId);
    setHistory((prev) => {
      const next = cloneCustomization(prev.present);
      next.useClassicSilk = defaultCfg.useClassicSilk;
      next.silkPatternId = null;
      next.silkBaseColor = defaultCfg.silkBaseColor;
      return pushHistoryState(prev, next);
    });
    setPreviewSubject({ mode: 'kite', modelId: null, sedaId: null });
    showNotice(
      `Seda "${prevSpec?.name ?? 'estampada'}" desequipada de ${editingItem.name} e devolvida ao inventário!`,
      'ok',
    );
  };

  const handleBuyCarretilha = (carretilhaId: string) => {
    const spec = CARRETILHA_SHOP_CATALOG.find((c) => c.id === carretilhaId);
    if (spec) {
      setPreviewSubject({
        mode: 'carretilha',
        variantId: spec.variantId,
        lineColorHex:
          LINE_TYPE_CATALOG[inventory.equippedLinhaId || 'linha-krypton-x']?.colorHex,
      });
    }
    const res = onBuyCarretilha(carretilhaId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    showNotice(
      res.alreadyOwned
        ? `${spec?.name ?? 'Carretilha'} equipada na mão!`
        : `${spec?.name ?? 'Carretilha'} comprada e equipada!`,
      'ok',
    );
  };

  const handleBuyManivela = (manivelaId: string) => {
    const spec = getManivelaShopSpecById(manivelaId);
    if (spec) {
      setPreviewSubject({
        mode: 'manivela',
        manivelaId: spec.id,
      });
    }
    const res = onBuyManivela(manivelaId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    showNotice(
      res.alreadyOwned
        ? `${spec?.name ?? 'Manivela'} equipada na mão esquerda!`
        : `${spec?.name ?? 'Manivela'} comprada e equipada!`,
      'ok',
    );
  };

  const handleBuyLinha = (lineId: string) => {
    setPreviewSubject({ mode: 'linha', lineTypeId: lineId });
    const spec = LINE_TYPE_CATALOG[lineId];
    const res = onBuyLinha(lineId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    showNotice(
      res.alreadyOwned
        ? `${spec?.name ?? 'Linha'} equipada no jogo!`
        : `${spec?.name ?? 'Linha'} comprada e equipada (${spec?.maxLineMeters ?? 200}m máx)!`,
      'ok',
    );
  };

  const handleSelectRabiolaStyle = (styleId: string) => {
    setSelectedRabiolaStyleId(styleId);
    setPreviewSubject({ mode: 'rabiola', styleId });
  };

  const handleBuyRabiolaPack = (meters: number) => {
    setPreviewSubject({
      mode: 'rabiola',
      styleId: selectedRabiolaStyleId,
      meters,
    });
    const res = onBuyRabiola(meters, selectedRabiolaStyleId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    const styleSpec = getRabiolaStyleSpecById(selectedRabiolaStyleId);
    showNotice(
      `+${res.boughtMeters} metros de rabiola (${styleSpec.name}) adicionados! Novo estoque: ${res.newStockMeters}m.`,
      'ok',
    );
  };

  const handleBuyRodFinish = (finishId: RodFinishId) => {
    const spec = VARETA_SHOP_CATALOG.find((v) => v.id === finishId);
    const res = onBuyRodFinish(finishId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    showNotice(
      res.alreadyOwned
        ? `Vareta "${spec?.name ?? finishId}" já está no seu inventário!`
        : `Vareta "${spec?.name ?? finishId}" comprada!`,
      'ok',
    );
  };

  const handleBuyOrEquipBamboo = (bambooId: BambooId) => {
    setPreviewSubject({ mode: 'bamboo', bambooId });
    const spec = getBambooSpecById(bambooId);
    const owned = (inventory.ownedBamboos ?? []).includes(bambooId);
    if (owned) {
      if (inventory.equippedBambooId === bambooId) {
        onEquipBamboo(null);
        showNotice(`${spec?.name ?? bambooId} guardado no inventário.`, 'ok');
      } else {
        onEquipBamboo(bambooId);
        showNotice(
          `${spec?.name ?? bambooId} equipado na mão! Use [F] ou Clique na mata para desenroscar pipas presas.`,
          'ok',
        );
      }
      return;
    }
    const res = onBuyBamboo(bambooId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    showNotice(
      `${spec?.name ?? bambooId} comprado por R$ ${spec?.price ?? 0} e equipado!`,
      'ok',
    );
  };

  const handleSelectMarimbaPreview = (specId: MarimbaId, colorId: MarimbaColorId) => {
    setSelectedMarimbaSpecId(specId);
    setSelectedMarimbaColorId(colorId);
    setPreviewSubject({ mode: 'marimba', specId, colorId });
  };

  const handleBuyMarimba = (specId: MarimbaId) => {
    const colorId = selectedMarimbaColorId;
    setSelectedMarimbaSpecId(specId);
    setPreviewSubject({ mode: 'marimba', specId, colorId });
    const spec = getMarimbaSpecById(specId);
    const colorSpec = getMarimbaColorById(colorId);
    const res = onBuyMarimba(specId, colorId);
    if (res.error) {
      showNotice(res.error, 'error');
      return;
    }
    showNotice(
      `${spec?.name ?? 'Marimba'} (nylon ${colorSpec.name}) comprada${spec ? ` por R$ ${spec.price}` : ''} e equipada na mão! Use [H] ou Clique para lançar o peso e pescar pipas avoadas.`,
      'ok',
    );
  };

  const handleApplyRodFinish = (finishId: RodFinishId) => {
    if (!editingItem) return;
    const spec = VARETA_SHOP_CATALOG.find((v) => v.id === finishId);
    const prevStyle = config.frame.rodStyle;
    const nextRodStyle = {
      finish: finishId,
      spineColor: prevStyle?.spineColor,
      upperColor: prevStyle?.upperColor,
      lowerColor: isTwoStickEditableModel(editingItem.modelId) ? undefined : prevStyle?.lowerColor,
    };
    commitChange((next) => {
      next.frame.rodStyle = nextRodStyle;
      return next;
    });
    const nextCfg = cloneCustomization(config);
    nextCfg.frame.rodStyle = nextRodStyle;
    onSaveAndApply(nextCfg, editingItem.instanceId);
    setSavedFeedback(true);
    showNotice(
      `Vareta "${spec?.name ?? finishId}" aplicada em ${editingItem.name}!`,
      'ok',
    );
  };

  const handleConfirmSellKite = () => {
    if (!sellConfirmTarget) return;
    const res = onSellKite(sellConfirmTarget.instanceId);
    if (res.error) {
      showNotice(res.error, 'error');
      setSellConfirmTarget(null);
      return;
    }
    showNotice(
      `Você vendeu "${sellConfirmTarget.name}" na Loja do Seu Zé por R$ ${res.earnedCoins}!`,
      'ok',
    );
    setSellConfirmTarget(null);
  };

  const handleAddShape = (kind: SilkShapeKind) => {
    const defaultColors: Record<SilkShapeKind, string> = {
      band: '#ef4444',
      stripe_v: '#3b82f6',
      circle: '#facc15',
      triangle: '#22c55e',
      diamond: '#8b5cf6',
      star: '#f97316',
      half: '#1d4ed8',
      chevron: '#eab308',
      cross: '#ec4899',
      checker: '#111827',
      sunburst: '#fb923c',
      frame_border: '#f8fafc',
      saltire: '#facc15',
      bolt: '#84cc16',
      maltese: '#f8fafc',
      hex_star: '#eab308',
      t_block: '#dc2626',
      h_block: '#facc15',
      quadrants: '#1d4ed8',
      concentric_squares: '#111827',
      concentric_diamonds: '#06b6d4',
      pinstripes: '#dc2626',
      tri_lattice: '#f97316',
      pinwheel: '#f97316',
      corner_tri: '#1d4ed8',
      radial_flame: '#111827',
      concentric_circles: '#111827',
      zigzag_bars: '#111827',
      compass_star: '#facc15',
      harlequin: '#111827',
      lightning_split: '#dc2626',
      bracket_wings: '#111827',
      top_fan: '#facc15',
    };
    const shape = createSilkShape(kind, defaultColors[kind]);
    commitChange((next) => {
      next.useClassicSilk = false;
      next.shapes.push(shape);
      return next;
    });
    setSelectedShapeId(shape.id);
  };

  const updateSelectedShape = (patch: Partial<SilkShape>) => {
    if (!selectedShapeId) return;
    commitChange((next) => {
      next.useClassicSilk = false;
      next.shapes = next.shapes.map((s) => (s.id === selectedShapeId ? { ...s, ...patch } : s));
      return next;
    });
  };

  const handleDuplicateShape = () => {
    if (!selectedShape) return;
    const copy: SilkShape = {
      ...selectedShape,
      id: `shape-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      x: Math.max(-0.9, Math.min(0.9, selectedShape.x + 0.14)),
      y: Math.max(-0.9, Math.min(0.9, selectedShape.y - 0.14)),
    };
    commitChange((next) => {
      next.useClassicSilk = false;
      next.shapes.push(copy);
      return next;
    });
    setSelectedShapeId(copy.id);
  };

  const handleDeleteShape = () => {
    if (!selectedShapeId) return;
    commitChange((next) => {
      next.useClassicSilk = false;
      next.shapes = next.shapes.filter((s) => s.id !== selectedShapeId);
      return next;
    });
    setSelectedShapeId(null);
  };

  const handleMoveLayer = (dir: -1 | 1) => {
    if (!selectedShapeId) return;
    commitChange((next) => {
      const idx = next.shapes.findIndex((s) => s.id === selectedShapeId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= next.shapes.length) return next;
      const arr = [...next.shapes];
      const [item] = arr.splice(idx, 1);
      arr.splice(target, 0, item);
      next.shapes = arr;
      return next;
    });
  };

  const handleSave = () => {
    if (editingItem) {
      onSaveAndApply(config, editingItem.instanceId);
      setSavedFeedback(true);
    }
  };

  // Determine left 3D viewport configuration
  const previewKiteConfig = useMemo(() => {
    let base: KiteCustomizationConfig;
    if (previewSubject.mode === 'kite' && previewSubject.modelId) {
      base = createDefaultCustomizationForModel(previewSubject.modelId);
    } else if (
      activeTab === 'sedas' &&
      previewSubject.mode === 'kite' &&
      sedaPreviewShape !== 'auto'
    ) {
      const targetModel: KiteModelId =
        sedaPreviewShape === 'pipao' ? 'tradicional' : sedaPreviewShape;
      base = createDefaultCustomizationForModel(targetModel);
      if (sedaPreviewShape === 'pipao') {
        const pipaoPreset = FRAME_PRESETS.find((p) => p.id === 'latao_grande');
        if (pipaoPreset) {
          base.frame = {
            ...pipaoPreset.frame,
            spine: { ...pipaoPreset.frame.spine },
            upper: { ...pipaoPreset.frame.upper },
            lower: { ...pipaoPreset.frame.lower },
            rodStyle: {
              ...base.frame.rodStyle,
              finish: base.frame.rodStyle?.finish ?? 'bambu_natural',
            },
          };
        }
      }
    } else {
      base = cloneCustomization(config);
    }
    if (previewSubject.mode === 'kite' && previewSubject.sedaId) {
      const sedaSpec = getSedaSpecById(previewSubject.sedaId);
      base.useClassicSilk = false;
      base.silkPatternId = previewSubject.sedaId;
      if (sedaSpec) base.silkBaseColor = sedaSpec.baseColor;
    }
    return base;
  }, [config, previewSubject, activeTab, sedaPreviewShape]);

  const makeWhiteInventoryKiteConfig = (
    cfg: KiteCustomizationConfig,
  ): KiteCustomizationConfig => ({
    ...cfg,
    useClassicSilk: false,
    silkPatternId: null,
    silkBaseColor: '#f8fafc',
    shapes: [],
  });
  const isInventoryKiteWhitePreview =
    activeTab === 'inventario' && previewSubject.mode === 'kite';
  const effectivePreviewKiteConfig = useMemo(
    () =>
      isInventoryKiteWhitePreview
        ? {
            ...previewKiteConfig,
            useClassicSilk: false,
            silkPatternId: null,
            silkBaseColor: '#f8fafc',
            shapes: [],
          }
        : previewKiteConfig,
    [isInventoryKiteWhitePreview, previewKiteConfig],
  );
  const previewFrameOnly =
    activeTab === 'varetas' &&
    previewSubject.mode === 'kite' &&
    !previewSubject.sedaId &&
    !previewSubject.modelId &&
    canEditRods &&
    !showWhiteSilkInModify;
  const previewWhiteSilk =
    isInventoryKiteWhitePreview ||
    (activeTab === 'varetas' &&
      previewSubject.mode === 'kite' &&
      !previewSubject.sedaId &&
      !previewSubject.modelId &&
      canEditRods &&
      showWhiteSilkInModify);

  const ownedSedasList = useMemo(
    () =>
      SEDA_CATALOG.filter((s) => (inventory.ownedSedas?.[s.id] ?? 0) > 0),
    [inventory.ownedSedas],
  );

  const sedaCountsByFilter = useMemo(
    () => ({
      todas: SEDA_CATALOG.length,
      ilustradas: SEDA_CATALOG.filter((s) => s.kind === 'ilustrada').length,
      estampadas: SEDA_CATALOG.filter((s) => s.kind === 'estampada_padrao').length,
      solidas: SEDA_CATALOG.filter((s) => s.kind === 'solida').length,
      luminosas: SEDA_CATALOG.filter((s) => s.kind === 'luminosa' || s.isLuminous).length,
    }),
    [],
  );

  const filteredSedas = useMemo(() => {
    if (sedaFilter === 'todas') return SEDA_CATALOG;
    if (sedaFilter === 'ilustradas') return SEDA_CATALOG.filter((s) => s.kind === 'ilustrada');
    if (sedaFilter === 'estampadas') return SEDA_CATALOG.filter((s) => s.kind === 'estampada_padrao');
    if (sedaFilter === 'solidas') return SEDA_CATALOG.filter((s) => s.kind === 'solida');
    return SEDA_CATALOG.filter((s) => s.kind === 'luminosa' || Boolean(s.isLuminous));
  }, [sedaFilter]);

  const activeRabiolaStyle = useMemo(
    () => getRabiolaStyleSpecById(selectedRabiolaStyleId),
    [selectedRabiolaStyleId],
  );
  const rabiolaColorStyles = useMemo(
    () => RABIOLA_STYLE_CATALOG.filter((s) => s.group === 'cor'),
    [],
  );
  const rabiolaComboStyles = useMemo(
    () => RABIOLA_STYLE_CATALOG.filter((s) => s.group === 'combinacao'),
    [],
  );
  const currentRabiolaStock = Math.max(
    0,
    inventory.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS,
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Loja do Seu Zé · Rei da Pipa 3D"
      data-testid="shop-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060B12]/90 p-1.5 sm:p-4 safe-area-pad"
    >
      <div className="w-full max-w-7xl h-[95dvh] max-h-[860px] rounded-2xl bg-[#0C1420] border-2 border-[#38BDF8]/70 shadow-[0_0_40px_rgba(56,189,248,0.22)] text-[#F8FAFC] flex flex-col overflow-hidden">
        {/* Top Bar (Neon Header inspired by Reference Layout) */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-[#08101A] border-b border-[#1E3A5F]">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 px-2 py-1 rounded-xl bg-[#162233] border border-[#EAB308]/80 shadow-[0_0_14px_rgba(234,179,8,0.25)]">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#EAB308] text-[#0B131E] font-black text-xs">
                ♛
              </span>
              <div className="leading-none">
                <div className="text-[11px] sm:text-xs font-black tracking-wide text-[#FACC15] uppercase whitespace-nowrap">
                  Rei da Pipa 3D
                </div>
                <div className="text-[9px] font-bold text-[#94A3B8] uppercase whitespace-nowrap">
                  Loja do Seu Zé
                </div>
              </div>
            </div>

            {/* Always-Visible Balance */}
            <div
              data-testid="shop-balance"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#0D1E22] border border-[#22C55E]/70 shadow-[0_0_12px_rgba(34,197,94,0.2)] whitespace-nowrap"
            >
              <span className="text-[11px] font-bold text-[#CBD5E1]">Seu Saldo:</span>
              <strong className="text-sm font-black text-[#4ADE80] tabular-nums">
                R$ {inventory.coins}
              </strong>
            </div>
          </div>

          {/* Category Tabs */}
          <nav
            role="tablist"
            aria-label="Categorias da loja"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full order-3 lg:order-none w-full lg:w-auto lg:flex-wrap lg:overflow-visible pb-0.5 lg:pb-0"
          >
            {CATEGORY_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`tab-${tab.id}`}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wide border transition cursor-pointer whitespace-nowrap touch-manipulation ${
                    isActive
                      ? 'bg-[#EAB308] text-[#0B131E] border-[#FDE047] shadow-[0_0_14px_rgba(250,204,21,0.45)]'
                      : 'bg-[#131F30] text-[#E2E8F0] border-[#2A3F5F] hover:border-[#38BDF8] hover:bg-[#1A2B42]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Actions: Save & Close */}
          <div className="flex items-center gap-1.5 shrink-0">
            {(activeTab === 'personalizar' || activeTab === 'varetas') && (
              <button
                type="button"
                data-testid="shop-save-btn"
                onClick={handleSave}
                className="px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] font-black text-[11px] uppercase tracking-wider shadow-[0_0_14px_rgba(34,197,94,0.4)] cursor-pointer touch-manipulation"
              >
                Salvar
              </button>
            )}
            <button
              type="button"
              data-testid="shop-close-btn"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-[#991B1B] hover:bg-[#DC2626] border border-[#F87171]/60 text-[11px] font-black uppercase tracking-wider text-white cursor-pointer touch-manipulation"
            >
              Fechar
            </button>
          </div>
        </header>

        {/* Feedback Banners */}
        {savedFeedback && (
          <div
            data-testid="shop-saved-banner"
            className="shrink-0 px-4 py-1.5 bg-[#14532D] border-b border-[#22C55E]/70 text-xs font-bold text-[#DCFCE7] flex items-center justify-between"
          >
            <span>Modificações salvas no inventário e aplicadas na pipa!</span>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-0.5 rounded bg-[#22C55E] text-[#052E16] font-black text-[11px] cursor-pointer"
            >
              Voltar ao Bairro
            </button>
          </div>
        )}

        {shopNotice && (
          <div
            data-testid="shop-buy-notice"
            className={`shrink-0 px-4 py-1.5 border-b text-xs font-bold flex items-center justify-between ${
              shopNotice.tone === 'error'
                ? 'bg-[#450A0A] border-[#EF4444]/60 text-[#FECACA]'
                : 'bg-[#0F2F24] border-[#22C55E]/60 text-[#BBF7D0]'
            }`}
          >
            <span>{shopNotice.text}</span>
            <button
              type="button"
              onClick={() => setShopNotice(null)}
              className="text-[11px] underline opacity-85 hover:opacity-100 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* Split Body: Left 3D Preview Panel (ALWAYS FIXED) + Right Category Panel (INDEPENDENT SCROLL) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 min-[540px]:grid-cols-12 gap-2.5 sm:gap-3 p-2.5 sm:p-4 overflow-hidden">
          {/* LEFT PANEL: 3D VIEWPORT */}
          <div className="min-[540px]:col-span-5 h-[180px] min-[540px]:h-full min-h-0 flex flex-col shrink-0 gap-1.5 sm:gap-2 overflow-hidden touch-none">
            <div className="flex-1 min-h-0 rounded-xl border border-[#38BDF8]/50 shadow-[0_0_20px_rgba(56,189,248,0.12)] overflow-hidden bg-[#0A111B] touch-none">
              <KitePreview3D
                config={effectivePreviewKiteConfig}
                frameOnly={previewFrameOnly}
                whiteSilkPreview={previewWhiteSilk}
                highlightStick={
                  activeTab === 'varetas' && canEditRods ? effectiveSelectedStick : null
                }
                previewMode={previewSubject.mode}
                carretilhaVariantId={
                  previewSubject.mode === 'carretilha' ? previewSubject.variantId : undefined
                }
                manivelaId={
                  previewSubject.mode === 'manivela' ? previewSubject.manivelaId : undefined
                }
                lineTypeId={
                  previewSubject.mode === 'linha' ? previewSubject.lineTypeId : undefined
                }
                bambooId={
                  previewSubject.mode === 'bamboo' ? previewSubject.bambooId : undefined
                }
                rabiolaPalette={
                  previewSubject.mode === 'rabiola'
                    ? getRabiolaStyleSpecById(previewSubject.styleId).palette
                    : undefined
                }
                marimbaSpecId={
                  previewSubject.mode === 'marimba' ? previewSubject.specId : undefined
                }
                marimbaColorId={
                  previewSubject.mode === 'marimba' ? previewSubject.colorId : undefined
                }
              />
            </div>
            <div className="shrink-0 px-2.5 py-1 rounded-lg bg-[#0F1826] border border-[#1E3A5F] text-[10px] sm:text-[11px] text-[#94A3B8] text-center truncate">
              {previewSubject.mode === 'carretilha'
                ? 'Visualizando Carretilha 3D · Arraste para girar 360°, aproxime e veja frente, verso e lado'
                : previewSubject.mode === 'manivela'
                ? 'Visualizando Manivela Radial 3D · Arraste para girar 360° e veja roda, cabo fixo e guia inferior'
                : previewSubject.mode === 'linha'
                ? 'Visualizando Tubinho de Linha 3D · Arraste para girar 360° e conferir cor, espessura e tubo'
                : previewSubject.mode === 'bamboo'
                ? 'Visualizando Vara de Bambu 3D · Arraste para girar 360° e comparar tamanho e ponteira'
                : previewSubject.mode === 'marimba'
                ? `Visualizando ${getMarimbaSpecById(previewSubject.specId)?.name ?? 'Marimba'} 3D · Nylon ${getMarimbaColorById(previewSubject.colorId).name} e peso de borracha`
                : previewSubject.mode === 'rabiola'
                ? `Visualizando Rabiola 3D (${activeRabiolaStyle.name}) · Arraste para girar 360° e veja as fitinhas no vento`
                : previewSubject.sedaId
                ? `Estampa aplicada na pipa 3D (${KITE_CATALOG[previewKiteConfig.modelId || 'peixinho'].name}) · Gire frente e verso`
                : 'Arraste para girar 360° · Use +, - ou scroll para aproximar · Frente, Verso e Lado'}
            </div>
          </div>

          {/* RIGHT PANEL: CATEGORY CONTENT */}
          <div
            ref={catalogScrollRef}
            data-testid="shop-catalog-scroll"
            className="min-[540px]:col-span-7 min-h-0 h-full overflow-y-auto shop-catalog-scroll pr-2 space-y-3"
          >
            {/* Shared Owned Kite Selector when editing/applying sedas, varetas or personalizar */}
            {(activeTab === 'sedas' ||
              activeTab === 'varetas' ||
              activeTab === 'personalizar') && (
              <div className="p-2.5 rounded-xl bg-[#101B2B] border border-[#2A3F5F] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#CBD5E1]">
                  Pipa ativa para visualizar/aplicar:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {allowedOwnedKites.map((k) => (
                    <button
                      key={k.instanceId}
                      type="button"
                      data-testid={`shop-select-owned-${k.modelId}`}
                      onClick={() => selectOwnedKiteToEdit(k.instanceId)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer transition ${
                        editingItem?.instanceId === k.instanceId
                          ? 'bg-[#EAB308] text-[#0B131E] border-[#FDE047]'
                          : 'bg-[#162336] text-[#E2E8F0] border-[#334155] hover:border-[#38BDF8]'
                      }`}
                    >
                      {k.name}
                    </button>
                  ))}
                  {isCanavialCommonOnly && allowedOwnedKites.length === 0 && (
                    <span className="text-xs font-bold text-[#FACC15]">
                      Compre um Pipão (Pipa Clássica) na aba Inventário para usar no Canavial.
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* =======================================================
                TAB 1: SEDAS (Tissue paper prints ONLY)
               ======================================================= */}
            {activeTab === 'sedas' && (
              <section data-testid="panel-sedas" className="space-y-3">
                <div className="rounded-xl p-3 bg-[#101C2E] border border-[#38BDF8]/60 shadow-[0_0_16px_rgba(56,189,248,0.12)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-[#38BDF8]">
                        {sedaCountsByFilter.solidas > 0
                          ? 'Papéis de Seda · Estampas, Lisas e Luminosas'
                          : 'Papéis de Seda · Estampas e Luminosas'}
                      </h3>
                      <p className="text-xs text-[#CBD5E1]">
                        Visualize na prévia 3D (Dia/Noite e nos 5 modelos), compre e equipe na sua pipa ou desequipe quando quiser.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#0B131E] border border-[#38BDF8]/40 text-xs font-bold text-[#BAE6FD]">
                      {filteredSedas.length} de {SEDA_CATALOG.length} sedas
                    </span>
                  </div>

                  {/* Category Filter Bar */}
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar tipos de seda">
                    {SEDA_FILTER_TABS.filter(
                      (f) => f.id === 'todas' || sedaCountsByFilter[f.id] > 0,
                    ).map((f) => {
                      const active = sedaFilter === f.id;
                      const count = sedaCountsByFilter[f.id];
                      return (
                        <button
                          key={f.id}
                          type="button"
                          data-testid={`seda-filter-${f.id}`}
                          onClick={() => setSedaFilter(f.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black border cursor-pointer transition ${
                            active
                              ? f.id === 'luminosas'
                                ? 'bg-[#0284C7] text-white border-[#38BDF8] shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                                : 'bg-[#EAB308] text-[#0B131E] border-[#FDE047]'
                              : 'bg-[#0B131E] text-[#CBD5E1] border-[#2B405E] hover:border-[#38BDF8]'
                          }`}
                        >
                          {f.label} ({count})
                        </button>
                      );
                    })}
                  </div>

                  {/* Model 3D Preview Silhouette Selector */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1E3048]">
                    <span className="text-[11px] font-bold text-[#94A3B8] mr-1">
                      Testar forma na prévia 3D:
                    </span>
                    {visibleSedaPreviewShapes.map((m) => {
                      const active = sedaPreviewShape === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          data-testid={`seda-preview-model-${m.id}`}
                          onClick={() => setSedaPreviewShape(m.id)}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold border cursor-pointer transition ${
                            active
                              ? 'bg-[#38BDF8]/25 text-[#BAE6FD] border-[#38BDF8]'
                              : 'bg-[#0D1624] text-[#94A3B8] border-[#24364E] hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredSedas.map((seda) => {
                    const ownedQty = inventory.ownedSedas?.[seda.id] ?? 0;
                    const canAfford = inventory.coins >= seda.price;
                    const isAppliedOnCurrent =
                      !config.useClassicSilk && config.silkPatternId === seda.id;
                    const isPreviewing =
                      previewSubject.mode === 'kite' && previewSubject.sedaId === seda.id;
                    const thumbModelId: KiteModelId =
                      sedaPreviewShape !== 'auto'
                        ? sedaPreviewShape === 'pipao'
                          ? 'tradicional'
                          : sedaPreviewShape
                        : isCanavialCommonOnly
                        ? 'tradicional'
                        : editingItem?.modelId ?? 'peixinho';

                    return (
                      <div
                        key={seda.id}
                        data-testid={`seda-card-${seda.id}`}
                        className={`rounded-xl p-3 bg-[#121D2E] border transition flex flex-col justify-between gap-2.5 ${
                          isPreviewing
                            ? 'border-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.22)]'
                            : isAppliedOnCurrent
                            ? 'border-[#22C55E]'
                            : seda.isLuminous
                            ? 'border-[#0284C7]/70 hover:border-[#38BDF8]'
                            : 'border-[#2B405E] hover:border-[#38BDF8]/70'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSubject({
                                mode: 'kite',
                                modelId: null,
                                sedaId: seda.id,
                              })
                            }
                            aria-label={`Visualizar estampa ${seda.name} na pipa 3D`}
                            className={`shrink-0 w-20 h-20 rounded-lg border p-1 overflow-hidden cursor-pointer hover:border-[#FACC15] ${
                              seda.isLuminous
                                ? 'bg-[#050B16] border-[#38BDF8]/50'
                                : 'bg-[#0A111B] border-[#334155]'
                            }`}
                          >
                            {seda.imageUrl ? (
                              <img
                                src={seda.imageUrl}
                                alt={`Estampa ${seda.name}`}
                                className="w-full h-full object-cover rounded"
                              />
                            ) : (
                              <KiteThumbnail
                                modelId={thumbModelId}
                                customization={{
                                  ...createDefaultCustomizationForModel(thumbModelId),
                                  useClassicSilk: false,
                                  silkPatternId: seda.id,
                                  silkBaseColor: seda.baseColor,
                                  shapes: seda.shapes ? [...seda.shapes] : [],
                                }}
                                alt={`Seda ${seda.name}`}
                                className="w-full h-full object-contain"
                              />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1.5">
                              <h4 className="text-[13px] font-black text-white leading-tight">
                                {seda.name}
                              </h4>
                              <span className="shrink-0 px-2 py-0.5 rounded bg-[#0A131E] border border-[#22C55E]/40 text-[#4ADE80] text-xs font-black tabular-nums">
                                R$ {seda.price}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="px-1.5 py-0.5 rounded bg-[#1E293B] text-[#FDE68A] text-[10px] font-bold">
                                {seda.category}
                              </span>
                              {seda.isLuminous ? (
                                <span className="px-1.5 py-0.5 rounded bg-[#082F49] border border-[#38BDF8]/50 text-[#7DD3FC] text-[10px] font-bold">
                                  Brilha à noite
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-[#94A3B8] text-[10px] font-bold">
                                  {seda.kind === 'solida' ? 'Cor Única' : 'Folha de Seda'}
                                </span>
                              )}
                            </div>
                            <p className="mt-1.5 text-[11px] text-[#94A3B8] leading-snug">
                              {seda.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1E3048]">
                          <span className="text-[11px] font-bold text-[#CBD5E1] tabular-nums">
                            No inventário:{' '}
                            <strong className="text-[#38BDF8]">{ownedQty}</strong>
                          </span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`preview-seda-${seda.id}`}
                              onClick={() =>
                                setPreviewSubject({
                                  mode: 'kite',
                                  modelId: null,
                                  sedaId: seda.id,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#0F1926] hover:bg-[#1E293B] border border-[#EAB308]/70 text-[11px] font-bold text-[#FDE047] cursor-pointer"
                            >
                              Ver 3D
                            </button>

                            {isAppliedOnCurrent && editingItem ? (
                              <button
                                type="button"
                                data-testid={`unequip-seda-${seda.id}`}
                                onClick={handleUnequipSeda}
                                className="px-2.5 py-1.5 rounded-lg bg-[#334155] hover:bg-[#475569] text-white text-[11px] font-black cursor-pointer"
                              >
                                Desequipar
                              </button>
                            ) : (
                              ownedQty > 0 &&
                              editingItem && (
                                <button
                                  type="button"
                                  data-testid={`apply-seda-${seda.id}`}
                                  onClick={() => handleApplySeda(seda.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0EA5E9] text-white text-[11px] font-black cursor-pointer"
                                >
                                  Equipar
                                </button>
                              )
                            )}

                            <button
                              type="button"
                              data-testid={`buy-seda-${seda.id}`}
                              disabled={!canAfford}
                              onClick={() => handleBuySeda(seda.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-[#334155] disabled:text-[#94A3B8] text-[#052E16] text-xs font-black uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
                            >
                              Comprar
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* =======================================================
                TAB 2: CARRETILHAS
               ======================================================= */}
            {activeTab === 'carretilhas' && (
              <section data-testid="panel-carretilhas" className="space-y-3">
                <div className="rounded-xl p-3 bg-[#171226] border border-[#A855F7]/70 shadow-[0_0_16px_rgba(168,85,247,0.16)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-[#D8B4FE]">
                      Carretilhas Esportivas 3D
                    </h3>
                    <p className="text-xs text-[#CBD5E1]">
                      Compre e equipe carretilhas exclusivas. A carretilha equipada aparece na sua mão em 1ª pessoa!
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#0B131E] border border-[#A855F7]/50 text-xs font-bold text-[#E9D5FF]">
                    {inventory.gear.filter((g) => g.category === 'carretilhas').length} /{' '}
                    {CARRETILHA_SHOP_CATALOG.length} suas
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CARRETILHA_SHOP_CATALOG.map((carretilha) => {
                    const isOwned = inventory.gear.some((g) => g.id === carretilha.id);
                    const isEquipped = inventory.equippedCarretilhaId === carretilha.id;
                    const canAfford = inventory.coins >= carretilha.price;
                    const isPreviewing =
                      previewSubject.mode === 'carretilha' &&
                      previewSubject.variantId === carretilha.variantId;

                    return (
                      <div
                        key={carretilha.id}
                        data-testid={`carretilha-card-${carretilha.id}`}
                        className={`rounded-xl p-3 bg-[#121D2E] border transition flex flex-col justify-between gap-2.5 ${
                          isPreviewing
                            ? 'border-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.22)]'
                            : isEquipped
                            ? 'border-[#22C55E]'
                            : 'border-[#3E2B66] hover:border-[#A855F7]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSubject({
                                mode: 'carretilha',
                                variantId: carretilha.variantId,
                                lineColorHex:
                                  LINE_TYPE_CATALOG[
                                    inventory.equippedLinhaId || 'linha-krypton-x'
                                  ]?.colorHex,
                              })
                            }
                            aria-label={`Visualizar ${carretilha.name} em 3D`}
                            className="shrink-0 w-20 h-20 rounded-lg bg-[#0A111B] border border-[#334155] p-1.5 flex items-center justify-center cursor-pointer hover:border-[#FACC15]"
                          >
                            <img
                              src={carretilha.imageUrl}
                              alt={carretilha.name}
                              className="w-full h-full object-contain"
                            />
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1.5">
                              <h4 className="text-[13px] font-black text-white leading-tight">
                                {carretilha.name}
                              </h4>
                              <span className="shrink-0 px-2 py-0.5 rounded bg-[#0A131E] border border-[#22C55E]/40 text-[#4ADE80] text-xs font-black tabular-nums">
                                R$ {carretilha.price}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <span className="px-1.5 py-0.5 rounded bg-[#271842] text-[#E9D5FF] text-[10px] font-bold">
                                {carretilha.stampStyle}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-[#CBD5E1] text-[10px] font-bold">
                                {carretilha.colorLabel}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] text-[#94A3B8] leading-snug">
                              {carretilha.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E3048]">
                          <span className="text-[11px] font-bold text-[#CBD5E1]">
                            {isEquipped ? (
                              <strong className="text-[#4ADE80]">Equipada (1ª pessoa)</strong>
                            ) : isOwned ? (
                              <span className="text-[#38BDF8]">No inventário: 1</span>
                            ) : (
                              <span className="text-[#94A3B8]">No inventário: 0</span>
                            )}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`preview-carretilha-${carretilha.id}`}
                              onClick={() =>
                                setPreviewSubject({
                                  mode: 'carretilha',
                                  variantId: carretilha.variantId,
                                  lineColorHex:
                                    LINE_TYPE_CATALOG[
                                      inventory.equippedLinhaId || 'linha-krypton-x'
                                    ]?.colorHex,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#0F1926] hover:bg-[#1E293B] border border-[#EAB308]/70 text-[11px] font-bold text-[#FDE047] cursor-pointer"
                            >
                              Ver 3D
                            </button>

                            {isOwned ? (
                              isEquipped ? (
                                <button
                                  type="button"
                                  data-testid={`unequip-carretilha-${carretilha.id}`}
                                  onClick={() => {
                                    onUnequipCarretilha?.();
                                    showNotice(`${carretilha.name} desequipada.`, 'ok');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#334155] hover:bg-[#475569] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                                >
                                  Desequipar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  data-testid={`equip-carretilha-${carretilha.id}`}
                                  onClick={() => {
                                    onEquipGear(carretilha.id);
                                    showNotice(`${carretilha.name} equipada!`, 'ok');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0EA5E9] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                                >
                                  Equipar
                                </button>
                              )
                            ) : (
                              <button
                                type="button"
                                data-testid={`buy-carretilha-${carretilha.id}`}
                                disabled={!canAfford}
                                onClick={() => handleBuyCarretilha(carretilha.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-[#334155] disabled:text-[#94A3B8] text-[#052E16] text-xs font-black uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
                              >
                                Comprar
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* =======================================================
                TAB 2B: MANIVELAS (OVERSIZED RADIAL WHEELS)
               ======================================================= */}
            {activeTab === 'manivelas' && (
              <section data-testid="panel-manivelas" className="space-y-3">
                <div className="rounded-xl p-3 bg-[#1E160B] border border-[#F59E0B]/70 shadow-[0_0_16px_rgba(245,158,11,0.16)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-[#FCD34D]">
                      Manivelas Grandes de Roda Radial
                    </h3>
                    <p className="text-xs text-[#CBD5E1]">
                      Roda giratória com guia inferior para linha e cabo fixo. Quanto maior o nível, mais rápido o recolhimento e os puxões!
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#0B131E] border border-[#F59E0B]/50 text-xs font-bold text-[#FDE68A]">
                    {inventory.gear.filter((g) => g.category === 'manivelas').length} /{' '}
                    {MANIVELA_SHOP_CATALOG.length} suas
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {MANIVELA_SHOP_CATALOG.map((manivela) => {
                    const isOwned = inventory.gear.some((g) => g.id === manivela.id);
                    const isEquipped = inventory.equippedManivelaId === manivela.id;
                    const canAfford = inventory.coins >= manivela.price;
                    const isPreviewing =
                      previewSubject.mode === 'manivela' &&
                      previewSubject.manivelaId === manivela.id;
                    const speedBonusPct = Math.round((manivela.reelSpeedMultiplier - 1) * 100);
                    const pullBonusPct = Math.round((manivela.pullResponseMultiplier - 1) * 100);

                    return (
                      <div
                        key={manivela.id}
                        data-testid={`manivela-card-${manivela.id}`}
                        className={`rounded-xl p-3 bg-[#121D2E] border transition flex flex-col justify-between gap-2.5 ${
                          isPreviewing
                            ? 'border-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.22)]'
                            : isEquipped
                            ? 'border-[#22C55E]'
                            : 'border-[#543E19] hover:border-[#F59E0B]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSubject({
                                mode: 'manivela',
                                manivelaId: manivela.id,
                              })
                            }
                            aria-label={`Visualizar ${manivela.name} em 3D`}
                            className="shrink-0 w-20 h-20 rounded-lg bg-[#0A111B] border border-[#334155] p-1 flex items-center justify-center cursor-pointer hover:border-[#FACC15]"
                          >
                            <img
                              src={manivela.thumbnailUrl}
                              alt={manivela.name}
                              className="w-full h-full object-contain"
                            />
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1.5">
                              <h4 className="text-[13px] font-black text-white leading-tight">
                                {manivela.name}
                              </h4>
                              <span className="shrink-0 px-2 py-0.5 rounded bg-[#0A131E] border border-[#22C55E]/40 text-[#4ADE80] text-xs font-black tabular-nums">
                                R$ {manivela.price}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <span className="px-1.5 py-0.5 rounded bg-[#2F210A] text-[#FDE68A] text-[10px] font-bold">
                                Recolher +{speedBonusPct}%
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#082F49] text-[#7DD3FC] text-[10px] font-bold">
                                Puxão +{pullBonusPct}%
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-[#CBD5E1] text-[10px] font-bold">
                                {manivela.colorTag}
                              </span>
                            </div>
                            <p className="mt-1.5 text-[11px] text-[#94A3B8] leading-snug">
                              {manivela.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E3048]">
                          <span className="text-[11px] font-bold text-[#CBD5E1]">
                            {isEquipped ? (
                              <strong className="text-[#4ADE80]">Equipada (1ª pessoa)</strong>
                            ) : isOwned ? (
                              <span className="text-[#38BDF8]">No inventário: 1</span>
                            ) : (
                              <span className="text-[#94A3B8]">No inventário: 0</span>
                            )}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`preview-manivela-${manivela.id}`}
                              onClick={() =>
                                setPreviewSubject({
                                  mode: 'manivela',
                                  manivelaId: manivela.id,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#0F1926] hover:bg-[#1E293B] border border-[#EAB308]/70 text-[11px] font-bold text-[#FDE047] cursor-pointer"
                            >
                              Ver 3D
                            </button>

                            {isOwned ? (
                              isEquipped ? (
                                <button
                                  type="button"
                                  data-testid={`unequip-manivela-${manivela.id}`}
                                  onClick={() => {
                                    onUnequipManivela?.();
                                    showNotice(`${manivela.name} desequipada.`, 'ok');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#334155] hover:bg-[#475569] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                                >
                                  Desequipar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  data-testid={`equip-manivela-${manivela.id}`}
                                  onClick={() => {
                                    onEquipGear(manivela.id);
                                    showNotice(`${manivela.name} equipada!`, 'ok');
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0EA5E9] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                                >
                                  Equipar
                                </button>
                              )
                            ) : (
                              <button
                                type="button"
                                data-testid={`buy-manivela-${manivela.id}`}
                                disabled={!canAfford}
                                onClick={() => handleBuyManivela(manivela.id)}
                                className="px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-[#334155] disabled:text-[#94A3B8] text-[#052E16] text-xs font-black uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
                              >
                                Comprar
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* =======================================================
                TAB 3: LINHAS
               ======================================================= */}
            {activeTab === 'linhas' && (
              <section data-testid="panel-linhas" className="space-y-3">
                <div className="rounded-xl p-3 bg-[#0D211B] border border-[#22C55E]/70 shadow-[0_0_16px_rgba(34,197,94,0.14)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-[#4ADE80]">
                        Linhas por Categoria (Tubinhos 3D)
                      </h3>
                      <p className="text-xs text-[#CBD5E1]">
                        Compare categoria, preço, espessura (mm), resistência e poder de corte no cruzo! Sem carretilha, o tubinho vai direto na mão.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#0B131E] border border-[#22C55E]/50 text-xs font-bold text-[#BBF7D0]">
                      {inventory.gear.filter((g) => g.category === 'linhas').length} /{' '}
                      {LINE_SHOP_ORDER.length} suas
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      data-testid="linha-filter-todas"
                      onClick={() => setLineTierFilter('todas')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wide border transition cursor-pointer ${
                        lineTierFilter === 'todas'
                          ? 'bg-[#22C55E] text-[#052E16] border-[#86EFAC]'
                          : 'bg-[#0B131E] text-[#CBD5E1] border-[#264236] hover:border-[#4ADE80]'
                      }`}
                    >
                      Todas ({LINE_SHOP_ORDER.length})
                    </button>
                    {ALL_LINE_TIERS.map((tierId) => {
                      const tierCount = LINE_SHOP_ORDER.filter(
                        (id) => LINE_TYPE_CATALOG[id]?.tier === tierId,
                      ).length;
                      const active = lineTierFilter === tierId;
                      return (
                        <button
                          key={tierId}
                          type="button"
                          data-testid={`linha-filter-${tierId}`}
                          onClick={() => setLineTierFilter(tierId)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wide border transition cursor-pointer ${
                            active
                              ? 'bg-[#EAB308] text-[#0B131E] border-[#FDE047]'
                              : 'bg-[#0B131E] text-[#CBD5E1] border-[#264236] hover:border-[#FACC15]'
                          }`}
                        >
                          {LINE_TIER_LABELS[tierId]} ({tierCount})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {LINE_SHOP_ORDER.filter((lineId) =>
                    lineTierFilter === 'todas'
                      ? true
                      : LINE_TYPE_CATALOG[lineId]?.tier === lineTierFilter,
                  ).map((lineId) => {
                    const line = LINE_TYPE_CATALOG[lineId];
                    if (!line) return null;
                    const isOwned = inventory.gear.some((g) => g.id === line.id);
                    const isEquipped = inventory.equippedLinhaId === line.id;
                    const canAfford = inventory.coins >= line.price;
                    const isPreviewing =
                      previewSubject.mode === 'linha' &&
                      previewSubject.lineTypeId === line.id;
                    const colorCss = `#${line.colorHex.toString(16).padStart(6, '0')}`;
                    const tierBadgeCls =
                      line.tier === 'premium'
                        ? 'bg-[#422006] text-[#FDE047] border border-[#EAB308]/60'
                        : line.tier === 'profissional'
                        ? 'bg-[#0C2D48] text-[#7DD3FC] border border-[#38BDF8]/50'
                        : line.tier === 'intermediaria'
                        ? 'bg-[#143328] text-[#86EFAC] border border-[#22C55E]/40'
                        : 'bg-[#1E293B] text-[#CBD5E1] border border-[#475569]/50';

                    return (
                      <div
                        key={line.id}
                        data-testid={`linha-card-${line.id}`}
                        className={`rounded-xl p-3 bg-[#121D2E] border transition flex flex-col justify-between gap-2.5 ${
                          isPreviewing
                            ? 'border-[#FACC15] shadow-[0_0_16px_rgba(250,204,21,0.22)]'
                            : isEquipped
                            ? 'border-[#22C55E]'
                            : 'border-[#1E4E3D] hover:border-[#4ADE80]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewSubject({ mode: 'linha', lineTypeId: line.id })
                            }
                            aria-label={`Visualizar tubinho ${line.name} em 3D`}
                            className="shrink-0 w-20 h-20 rounded-lg bg-[#0A111B] border border-[#334155] p-1.5 flex items-center justify-center cursor-pointer hover:border-[#FACC15]"
                          >
                            <svg
                              viewBox="0 0 64 64"
                              className="w-full h-full"
                              aria-label={`Prévia visual ${line.name}`}
                            >
                              <defs>
                                <linearGradient id={`grad-${line.id}`} x1="0" y1="0" x2="1" y2="0">
                                  <stop offset="0%" stopColor={colorCss} stopOpacity="0.72" />
                                  <stop offset="38%" stopColor={colorCss} stopOpacity="1" />
                                  <stop offset="72%" stopColor="#ffffff" stopOpacity="0.22" />
                                  <stop offset="100%" stopColor={colorCss} stopOpacity="0.65" />
                                </linearGradient>
                              </defs>
                              {/* Molded hollow cylinder ends */}
                              <rect x="27" y="4" width="10" height="56" rx="2" fill="#1E293B" />
                              <ellipse cx="32" cy="5.5" rx="4" ry="1.4" fill="#020617" />
                              {/* Top & bottom plastic flanges */}
                              <rect x="14" y="8" width="36" height="4.5" rx="2" fill={line.tier === 'premium' ? '#D97706' : '#0F172A'} stroke="#475569" strokeWidth="0.7" />
                              <rect x="14" y="51.5" width="36" height="4.5" rx="2" fill={line.tier === 'premium' ? '#D97706' : '#0F172A'} stroke="#475569" strokeWidth="0.7" />
                              {/* Tier collar */}
                              <rect x="24" y="48.5" width="16" height="2.6" rx="1" fill={line.tier === 'premium' ? '#FACC15' : line.tier === 'profissional' ? '#38BDF8' : line.tier === 'intermediaria' ? '#22C55E' : '#CBD5E1'} />
                              {/* Wound line thread strictly between flanges */}
                              <rect x="17" y="14" width="30" height="33.5" rx="4" fill={colorCss} />
                              <rect x="17" y="14" width="30" height="33.5" rx="4" fill={`url(#grad-${line.id})`} />
                              <g stroke="rgba(255,255,255,0.22)" strokeWidth={line.thicknessMm >= 0.44 ? '1.3' : '0.8'}>
                                <line x1="17.5" y1="18" x2="46.5" y2="21" />
                                <line x1="17.5" y1="24" x2="46.5" y2="27" />
                                <line x1="17.5" y1="30" x2="46.5" y2="33" />
                                <line x1="17.5" y1="36" x2="46.5" y2="39" />
                                <line x1="17.5" y1="42" x2="46.5" y2="45" />
                              </g>
                            </svg>
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1.5">
                              <h4 className="text-[13px] font-black text-white leading-tight">
                                {line.name}
                              </h4>
                              <span className="shrink-0 px-2 py-0.5 rounded bg-[#0A131E] border border-[#22C55E]/40 text-[#4ADE80] text-xs font-black tabular-nums">
                                R$ {line.price}
                              </span>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase ${tierBadgeCls}`}>
                                {line.tierLabel}
                              </span>
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0F172A] text-[#E2E8F0] text-[10px] font-bold">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/60"
                                  style={{ backgroundColor: colorCss }}
                                />
                                {line.colorName}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-[#38BDF8] text-[10px] font-bold tabular-nums">
                                Espessura {line.thicknessMm.toFixed(2)}mm
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-[#FACC15] text-[10px] font-bold">
                                Resist. {'★'.repeat(line.resistanceStars)} ({line.durability.toFixed(2)}x) · {line.maxLineMeters}m
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#2B1722] text-[#FDA4AF] text-[10px] font-bold tabular-nums">
                                Corte {line.cutPower.toFixed(2)}x
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#162032] text-[#CBD5E1] text-[10px] font-semibold">
                                {getLineTextureLabel(line)}
                              </span>
                            </div>

                            <p className="mt-1.5 text-[11px] text-[#94A3B8] leading-snug">
                              {line.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E3048]">
                          {(() => {
                            const remMeters = isOwned
                              ? getLineRemainingStockMeters(inventory, line.id)
                              : line.maxLineMeters;
                            const needsRefill = isOwned && remMeters < line.maxLineMeters - 0.1;
                            const refillPrice = needsRefill
                              ? getLinhaRefillPrice(inventory, line.id)
                              : 0;
                            const canRefill = needsRefill && inventory.coins >= refillPrice;
                            return (
                              <>
                                <span className="text-[11px] font-bold text-[#CBD5E1] tabular-nums">
                                  {isEquipped ? (
                                    <strong className="text-[#4ADE80]">
                                      Equipada ({remMeters.toFixed(0)}m / {line.maxLineMeters}m)
                                    </strong>
                                  ) : isOwned ? (
                                    <span className={remMeters <= 2 ? 'text-[#FCA5A5]' : 'text-[#38BDF8]'}>
                                      Restante: {remMeters.toFixed(0)}m / {line.maxLineMeters}m
                                    </span>
                                  ) : (
                                    <span className="text-[#94A3B8]">No inventário: 0</span>
                                  )}
                                </span>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    data-testid={`preview-linha-${line.id}`}
                                    onClick={() =>
                                      setPreviewSubject({ mode: 'linha', lineTypeId: line.id })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-[#0F1926] hover:bg-[#1E293B] border border-[#EAB308]/70 text-[11px] font-bold text-[#FDE047] cursor-pointer"
                                  >
                                    Ver 3D
                                  </button>

                                  {needsRefill && onRefillLinha && (
                                    <button
                                      type="button"
                                      data-testid={`refill-linha-${line.id}`}
                                      disabled={!canRefill}
                                      onClick={() => {
                                        const res = onRefillLinha(line.id);
                                        if (res.error) {
                                          showNotice(res.error, 'error');
                                        } else {
                                          showNotice(
                                            `Carretel de ${line.name} recarregado (${line.maxLineMeters}m)!`,
                                            'ok',
                                          );
                                        }
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#EAB308] hover:bg-[#FACC15] disabled:bg-[#334155] disabled:text-[#94A3B8] text-[#111827] text-[11px] font-black uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      Recarregar R$ {refillPrice}
                                    </button>
                                  )}

                                  {isOwned ? (
                                    <button
                                      type="button"
                                      data-testid={`equip-linha-${line.id}`}
                                      disabled={isEquipped}
                                      onClick={() => onEquipGear(line.id)}
                                      className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0EA5E9] disabled:bg-[#14532D] disabled:text-[#86EFAC] text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:cursor-default"
                                    >
                                      {isEquipped ? 'Em Uso' : 'Equipar'}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      data-testid={`buy-linha-${line.id}`}
                                      disabled={!canAfford}
                                      onClick={() => handleBuyLinha(line.id)}
                                      className="px-3 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-[#334155] disabled:text-[#94A3B8] text-[#052E16] text-xs font-black uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
                                    >
                                      Comprar
                                    </button>
                                  )}
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* =======================================================
                TAB 3B: RABIOLAS (Metragem Cumulativa + Cores & Combinações)
               ======================================================= */}
            {activeTab === 'rabiolas' && (
              <section data-testid="panel-rabiolas" className="space-y-3">
                {/* Header & Current Stock */}
                <div className="rounded-xl p-3 bg-[#101C2E] border border-[#38BDF8]/65 shadow-[0_0_16px_rgba(56,189,248,0.12)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-[#38BDF8]">
                      Loja de Rabiolas · Metragem & Cores
                    </h3>
                    <p className="text-xs text-[#CBD5E1]">
                      Escolha a cor ou combinação antes da compra. Os metros comprados somam ao seu estoque!
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      data-testid="shop-rabiola-stock"
                      className="px-2.5 py-1 rounded-lg bg-[#0B131E] border border-[#38BDF8]/50 text-xs font-black text-[#BAE6FD] tabular-nums"
                    >
                      Estoque: {currentRabiolaStock}m
                    </span>
                  </div>
                </div>

                {/* Live Visual Rabiola Preview Strip */}
                <div
                  data-testid="shop-rabiola-visual-preview"
                  className="rounded-xl p-3 bg-[#0D1624] border border-[#2B405E] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-5 w-8 rounded border border-white/40 overflow-hidden shrink-0"
                        aria-hidden="true"
                      >
                        {activeRabiolaStyle.palette.map((hex, i) => (
                          <span
                            key={`${activeRabiolaStyle.id}-dot-${i}`}
                            className="flex-1 h-full"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <div>
                        <div className="text-xs font-black text-white">
                          Prévia Visual · {activeRabiolaStyle.name}
                        </div>
                        <div className="text-[11px] text-[#94A3B8]">
                          {activeRabiolaStyle.description}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#162336] border border-[#334155] text-[10px] font-bold text-[#FDE68A] uppercase">
                      {activeRabiolaStyle.group === 'cor' ? 'Cor' : 'Combinação'}
                    </span>
                  </div>

                  <div className="rounded-lg bg-[#070C14] border border-[#1E293B] px-3 py-2.5 overflow-x-auto">
                    <svg
                      viewBox="0 0 460 54"
                      className="w-full min-w-[340px] h-12"
                      role="img"
                      aria-label={`Prévia visual da rabiola ${activeRabiolaStyle.name}`}
                    >
                      <path
                        d="M 8 27 Q 115 16, 230 27 T 452 27"
                        fill="none"
                        stroke="#CBD5E1"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      {Array.from({ length: 14 }).map((_, idx) => {
                        const x = 24 + idx * 31;
                        const t = x / 460;
                        const yCenter = 27 - Math.sin(t * Math.PI * 2) * 5;
                        const ribbonColor =
                          activeRabiolaStyle.palette[idx % activeRabiolaStyle.palette.length];
                        const tilt = idx % 2 === 0 ? -10 : 10;
                        return (
                          <g key={`prev-rib-${idx}`} transform={`translate(${x}, ${yCenter}) rotate(${tilt})`}>
                            <polygon
                              points="-5,-15 5,-11 2,0 5,11 -5,15 -2,0"
                              fill={ribbonColor}
                              stroke="#0F172A"
                              strokeWidth="0.9"
                            />
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                {/* Colors & Combinations Picker */}
                <div className="rounded-xl p-3 bg-[#101B2B] border border-[#2A3F5F] space-y-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[#FDE68A]">
                      Cores Disponíveis
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cores de rabiola">
                      {rabiolaColorStyles.map((style) => {
                        const isSelected = selectedRabiolaStyleId === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            data-testid={`shop-rabiola-style-${style.id}`}
                            aria-pressed={isSelected}
                            onClick={() => handleSelectRabiolaStyle(style.id)}
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                              isSelected
                                ? 'bg-[#EAB308] text-[#0B131E] border-[#FDE047] shadow-[0_0_10px_rgba(250,204,21,0.35)]'
                                : 'bg-[#0D1624] text-[#E2E8F0] border-[#334155] hover:border-[#38BDF8]'
                            }`}
                          >
                            <span
                              className="inline-flex w-3.5 h-3.5 rounded-sm border border-white/50 overflow-hidden shrink-0"
                              aria-hidden="true"
                            >
                              {style.palette.slice(0, 4).map((hex, i) => (
                                <span
                                  key={`${style.id}-c-${i}`}
                                  className="flex-1 h-full"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span>{style.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-[#1E3048]">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[#7DD3FC]">
                      Combinações
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Combinações de rabiola">
                      {rabiolaComboStyles.map((style) => {
                        const isSelected = selectedRabiolaStyleId === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            data-testid={`shop-rabiola-style-${style.id}`}
                            aria-pressed={isSelected}
                            onClick={() => handleSelectRabiolaStyle(style.id)}
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                              isSelected
                                ? 'bg-[#EAB308] text-[#0B131E] border-[#FDE047] shadow-[0_0_10px_rgba(250,204,21,0.35)]'
                                : 'bg-[#0D1624] text-[#E2E8F0] border-[#334155] hover:border-[#38BDF8]'
                            }`}
                          >
                            <span
                              className="inline-flex w-4 h-3.5 rounded-sm border border-white/50 overflow-hidden shrink-0"
                              aria-hidden="true"
                            >
                              {style.palette.slice(0, 5).map((hex, i) => (
                                <span
                                  key={`${style.id}-m-${i}`}
                                  className="flex-1 h-full"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span>{style.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Meter Packages (20m, 40m, 50m, 80m, 100m) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {RABIOLA_PACK_CATALOG.map((pack) => {
                    const canAfford = inventory.coins >= pack.price;
                    const projectedStock = currentRabiolaStock + pack.meters;
                    const isPackPreviewed =
                      previewSubject.mode === 'rabiola' && previewSubject.meters === pack.meters;

                    return (
                      <div
                        key={pack.id}
                        data-testid={`rabiola-pack-${pack.meters}`}
                        className={`rounded-xl p-3 bg-[#121D2E] border transition flex flex-col justify-between gap-2.5 ${
                          isPackPreviewed
                            ? 'border-[#FACC15] shadow-[0_0_14px_rgba(250,204,21,0.18)]'
                            : 'border-[#2B405E] hover:border-[#38BDF8]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-black text-white tabular-nums">
                                {pack.meters} metros
                              </h4>
                              <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-[#CBD5E1]">
                                <span
                                  className="inline-flex w-4 h-3 rounded-sm border border-white/50 overflow-hidden shrink-0"
                                  aria-hidden="true"
                                >
                                  {activeRabiolaStyle.palette.slice(0, 4).map((hex, i) => (
                                    <span
                                      key={`${pack.id}-sw-${i}`}
                                      className="flex-1 h-full"
                                      style={{ backgroundColor: hex }}
                                    />
                                  ))}
                                </span>
                                <span>{activeRabiolaStyle.name}</span>
                              </div>
                            </div>
                            <span className="shrink-0 px-2.5 py-0.5 rounded bg-[#0A131E] border border-[#22C55E]/40 text-[#4ADE80] text-xs font-black tabular-nums">
                              R$ {pack.price}
                            </span>
                          </div>

                          <p className="text-[11px] text-[#94A3B8] leading-snug">
                            {pack.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E3048]">
                          <span className="text-[11px] font-bold text-[#94A3B8] tabular-nums">
                            Novo estoque:{' '}
                            <strong className="text-[#38BDF8]">{projectedStock}m</strong>
                          </span>
                          <button
                            type="button"
                            data-testid={`buy-rabiola-${pack.meters}`}
                            aria-label={`Comprar ${pack.meters} metros de rabiola ${activeRabiolaStyle.name} por R$ ${pack.price}`}
                            disabled={!canAfford}
                            onClick={() => handleBuyRabiolaPack(pack.meters)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-[#334155] disabled:text-[#94A3B8] text-[#052E16] text-xs font-black uppercase tracking-wider cursor-pointer disabled:cursor-not-allowed"
                          >
                            Comprar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* =======================================================
                TAB 4: VARETAS (Rod Catalog + Preserved 3-Stick Editor)
               ======================================================= */}
            {activeTab === 'varetas' && (
              <section data-testid="panel-varetas" className="space-y-3">
                {/* Rod Finish Shop Cards */}
                <div className="p-3 rounded-xl bg-[#101C2E] border border-[#F59E0B]/60 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-[#FACC15]">
                        Tipos de Varetas
                      </h3>
                      <p className="text-xs text-[#CBD5E1]">
                        Compre acabamentos de bambu ou fibra e aplique respeitando o formato da pipa selecionada.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {VARETA_SHOP_CATALOG.map((rod) => {
                      const isOwned =
                        rod.price === 0 ||
                        (inventory.ownedRodFinishes ?? ['bambu_natural']).includes(rod.id);
                      const isApplied =
                        (config.frame.rodStyle?.finish ?? 'bambu_natural') === rod.id;
                      const canAfford = inventory.coins >= rod.price;

                      return (
                        <div
                          key={rod.id}
                          data-testid={`vareta-card-${rod.id}`}
                          className={`rounded-xl p-2.5 bg-[#0F1926] border flex flex-col justify-between gap-2 ${
                            isApplied ? 'border-[#FACC15]' : 'border-[#334155]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-6 h-6 rounded-md border border-white/40 shrink-0"
                                style={{ backgroundColor: rod.swatchHex }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-black text-white truncate">
                                  {rod.name}
                                </div>
                                <div className="text-[10px] text-[#94A3B8] truncate">
                                  {rod.materialLabel}
                                </div>
                              </div>
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded bg-[#0A111B] text-[#4ADE80] text-[11px] font-black tabular-nums">
                              {rod.price === 0 ? 'Grátis' : `R$ ${rod.price}`}
                            </span>
                          </div>

                          <p className="text-[11px] text-[#94A3B8] leading-snug">
                            {rod.description}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1E293B]">
                            <span className="text-[10px] text-[#BAE6FD] truncate">
                              {rod.compatibilityNote}
                            </span>
                            {isOwned ? (
                              <button
                                type="button"
                                data-testid={`apply-vareta-${rod.id}`}
                                disabled={isApplied}
                                onClick={() => handleApplyRodFinish(rod.id)}
                                className="shrink-0 px-2.5 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0EA5E9] disabled:bg-[#14532D] disabled:text-[#86EFAC] text-white text-[11px] font-black cursor-pointer disabled:cursor-default"
                              >
                                {isApplied ? 'Aplicada' : 'Aplicar'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid={`buy-vareta-${rod.id}`}
                                disabled={!canAfford}
                                onClick={() => handleBuyRodFinish(rod.id)}
                                className="shrink-0 px-3 py-1 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-[#334155] disabled:text-[#94A3B8] text-[#052E16] text-[11px] font-black uppercase cursor-pointer disabled:cursor-not-allowed"
                              >
                                Comprar
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Raia 2-Rod Customization Panel (EXACTLY 2 rods, never 3) */}
                {!canEditFrame && isRaiaRodEditor ? (
                  <div className="space-y-3" data-testid="panel-raia-varetas">
                    <div className="p-3 rounded-xl bg-[#131F30] border border-[#38BDF8]/60 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black uppercase tracking-wider text-[#38BDF8]">
                            Armação da Raia · 2 Varetas
                          </div>
                          <p className="text-[11px] text-[#CBD5E1]">
                            Ajuste altura da vareta reta, comprimento da envergada, curvatura no plano, espessura e cor das duas varetas.
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="toggle-white-silk-preview"
                          onClick={() => setShowWhiteSilkInModify((v) => !v)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                            showWhiteSilkInModify
                              ? 'bg-[#F8FAFC] text-[#0F172A] border-white'
                              : 'bg-[#0F172A] text-[#E2E8F0] border-[#475569] hover:border-[#FACC15]'
                          }`}
                        >
                          {showWhiteSilkInModify
                            ? 'Mostrando Seda Branca · Ver Só Armação'
                            : 'Visualizar com Seda Branca'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'spine', label: '1ª Vareta · Central (Reta)' },
                            { id: 'upper', label: '2ª Vareta · Envergada (Arco)' },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            data-testid={`select-raia-stick-${st.id}`}
                            onClick={() => setSelectedStick(st.id)}
                            className={`px-3 py-2 rounded-lg text-xs font-extrabold border text-left transition cursor-pointer ${
                              effectiveSelectedStick === st.id
                                ? 'bg-[#EAB308]/20 text-[#FDE047] border-[#EAB308]'
                                : 'bg-[#0F172A] text-[#CBD5E1] border-[#334155] hover:border-[#64748B]'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <label className="block p-2.5 rounded-lg bg-[#0F1926] border border-[#334155]">
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span>Altura · Vareta Reta (Central)</span>
                            <span className="text-[#FACC15] tabular-nums">
                              {Math.max(44, Math.min(80, config.frame.spine.lengthCm)).toFixed(1)} cm
                            </span>
                          </div>
                          <input
                            type="range"
                            data-testid="slider-raia-spine-length"
                            min={44}
                            max={80}
                            step={0.5}
                            value={Math.max(44, Math.min(80, config.frame.spine.lengthCm))}
                            onChange={(e) => updateStickField('lengthCm', Number(e.target.value), 'spine')}
                            className="w-full accent-[#EAB308]"
                          />
                        </label>

                        <label className="block p-2.5 rounded-lg bg-[#0F1926] border border-[#334155]">
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span>Comprimento · Vareta Envergada</span>
                            <span className="text-[#FACC15] tabular-nums">
                              {Math.max(
                                42,
                                Math.min(
                                  78,
                                  config.frame.upper.lengthCm === 40
                                    ? editingModelId === 'raia_veloster'
                                      ? 64
                                      : 58
                                    : config.frame.upper.lengthCm,
                                ),
                              ).toFixed(1)} cm
                            </span>
                          </div>
                          <input
                            type="range"
                            data-testid="slider-raia-upper-length"
                            min={42}
                            max={78}
                            step={0.5}
                            value={Math.max(
                              42,
                              Math.min(
                                78,
                                config.frame.upper.lengthCm === 40
                                  ? editingModelId === 'raia_veloster'
                                    ? 64
                                    : 58
                                  : config.frame.upper.lengthCm,
                              ),
                            )}
                            onChange={(e) => updateStickField('lengthCm', Number(e.target.value), 'upper')}
                            className="w-full accent-[#EAB308]"
                          />
                        </label>

                        <label className="block p-2.5 rounded-lg bg-[#0F1926] border border-[#334155]">
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span>Altura na Espinha · Vareta Envergada</span>
                            <span className="text-[#FACC15] tabular-nums">
                              {Math.round((config.frame.upper.offsetY ?? 0) * 1000) / 10} cm
                            </span>
                          </div>
                          <input
                            type="range"
                            data-testid="slider-raia-upper-offsetY"
                            min={-0.08}
                            max={0.08}
                            step={0.005}
                            value={Math.max(-0.08, Math.min(0.08, config.frame.upper.offsetY ?? 0))}
                            onChange={(e) => updateStickField('offsetY', Number(e.target.value), 'upper')}
                            className="w-full accent-[#EAB308]"
                          />
                        </label>

                        <label className="block p-2.5 rounded-lg bg-[#0F1926] border border-[#334155]">
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span>Espessura ({effectiveSelectedStick === 'spine' ? 'Vareta Reta' : 'Envergada'})</span>
                            <span className="text-[#FACC15] tabular-nums">
                              {activeStickData.thicknessMm.toFixed(1)} mm
                            </span>
                          </div>
                          <input
                            type="range"
                            data-testid="slider-raia-stick-thickness"
                            min={1.0}
                            max={4.5}
                            step={0.1}
                            value={activeStickData.thicknessMm}
                            onChange={(e) => updateStickField('thicknessMm', Number(e.target.value))}
                            className="w-full accent-[#EAB308]"
                          />
                        </label>

                        {(inventory.ownedRodFinishes ?? ['bambu_natural']).includes('fibra_colorida') ? (
                          <div className="p-2.5 rounded-lg bg-[#0F1926] border border-[#334155] space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>Cor da Vareta ({effectiveSelectedStick === 'spine' ? 'Central' : 'Envergada'})</span>
                              <span className="text-[10px] text-[#38BDF8] font-black">Fibra Colorida</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {['#1b222a', '#f8fafc', '#ef4444', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#ec4899'].map((hex) => {
                                const curCol =
                                  effectiveSelectedStick === 'spine'
                                    ? config.frame.rodStyle?.spineColor ?? '#38bdf8'
                                    : config.frame.rodStyle?.upperColor ?? '#38bdf8';
                                const isSel =
                                  config.frame.rodStyle?.finish === 'fibra_colorida' &&
                                  curCol.toLowerCase() === hex.toLowerCase();
                                return (
                                  <button
                                    key={hex}
                                    type="button"
                                    aria-label={`Cor da vareta ${hex}`}
                                    onClick={() => updateStickColor(effectiveSelectedStick, hex)}
                                    className={`w-6 h-6 rounded-md border cursor-pointer ${
                                      isSel ? 'border-white ring-2 ring-[#FACC15]' : 'border-white/30'
                                    }`}
                                    style={{ backgroundColor: hex }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-lg bg-[#0F1926] border border-[#334155] flex items-center text-[11px] text-[#94A3B8]">
                            Compre <strong className="text-[#CBD5E1] mx-1">Fibra Colorida</strong> acima para aplicar cores individuais nas duas varetas.
                          </div>
                        )}
                      </div>

                      <div className="p-2.5 rounded-lg bg-[#0F1926] border border-[#334155] space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>Curvatura da Vareta Envergada (Arco no Plano)</span>
                          <span className="text-[#FACC15] tabular-nums">
                            {(config.frame.upper.archDownCm ?? 7.2).toFixed(1)} cm
                          </span>
                        </div>
                        <input
                          type="range"
                          data-testid="slider-raia-upper-arch"
                          min={0}
                          max={9.5}
                          step={0.1}
                          value={Math.max(0, Math.min(9.5, config.frame.upper.archDownCm ?? 7.2))}
                          onChange={(e) => updateStickField('archDownCm', Number(e.target.value), 'upper')}
                          className="w-full accent-[#EAB308]"
                        />
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {DOWNWARD_ARCH_PRESETS.map((preset) => {
                            const activeLevel = getDownwardArchLevelForCm(config.frame.upper.archDownCm ?? 7.2);
                            const isSel = activeLevel === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                data-testid={`raia-arch-${preset.id}`}
                                onClick={() => updateStickField('archDownCm', preset.archDownCm, 'upper')}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                                  isSel
                                    ? 'bg-[#EAB308] text-[#0B131E] border-[#FDE047]'
                                    : 'bg-[#0B131E] text-[#CBD5E1] border-[#334155] hover:border-[#38BDF8]'
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : !canEditFrame ? (
                  <div
                    data-testid="panel-modificar-locked"
                    className="p-5 rounded-xl bg-[#131F30] border border-[#334155] text-center space-y-2.5"
                  >
                    <div className="text-sm font-black text-[#FACC15]">
                      Estrutura Geométrica Fixa ({editingItem?.name})
                    </div>
                    <p className="text-xs text-[#CBD5E1] max-w-md mx-auto leading-relaxed">
                      Os modelos Peixinho e Flechinha mantêm o formato estrutural fixo. Você pode trocar o material da vareta acima ou personalizar a seda livremente!
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('personalizar')}
                      className="px-4 py-2 rounded-lg bg-[#EAB308] text-[#0B131E] text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                      Ir para Personalizar Seda
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3" data-testid="panel-modificar">
                    <div className="p-3 rounded-xl bg-[#131F30] border border-[#334155] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-[#FDE68A]">
                          Modelo Base da Armação
                        </span>
                        <button
                          type="button"
                          data-testid="toggle-white-silk-preview"
                          onClick={() => setShowWhiteSilkInModify((v) => !v)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                            showWhiteSilkInModify
                              ? 'bg-[#F8FAFC] text-[#0F172A] border-white'
                              : 'bg-[#0F172A] text-[#E2E8F0] border-[#475569] hover:border-[#FACC15]'
                          }`}
                        >
                          {showWhiteSilkInModify
                            ? 'Mostrando Seda Branca · Ver Só Armação'
                            : 'Visualizar com Seda Branca'}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {FRAME_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => applyPreset(preset.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                              config.frame.presetId === preset.id
                                ? 'bg-[#EAB308] text-[#131E29] border-[#FDE047]'
                                : 'bg-[#0F172A] text-[#E2E8F0] border-[#334155] hover:border-[#64748B]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-[#131F30] border border-[#334155] space-y-3">
                      <div className="text-xs font-black uppercase tracking-wider text-[#FDE68A]">
                        Ajustar Medidas das 3 Varetas
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {STICK_META.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            data-testid={`select-stick-${st.id}`}
                            onClick={() => setSelectedStick(st.id)}
                            className={`px-3 py-2 rounded-lg text-xs font-extrabold border text-left transition cursor-pointer ${
                              effectiveSelectedStick === st.id
                                ? 'bg-[#EAB308]/20 text-[#FDE047] border-[#EAB308]'
                                : 'bg-[#0F172A] text-[#CBD5E1] border-[#334155] hover:border-[#64748B]'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <label className="block p-2.5 rounded-lg bg-[#0F1926] border border-[#334155]">
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span>Comprimento</span>
                            <span className="text-[#FACC15] tabular-nums">
                              {activeStickData.lengthCm.toFixed(1)} cm
                            </span>
                          </div>
                          <input
                            type="range"
                            data-testid="slider-stick-length"
                            min={effectiveSelectedStick === 'spine' ? 42 : 22}
                            max={effectiveSelectedStick === 'spine' ? 84 : 60}
                            step={0.5}
                            value={activeStickData.lengthCm}
                            onChange={(e) => updateStickField('lengthCm', Number(e.target.value))}
                            className="w-full accent-[#EAB308]"
                          />
                        </label>

                        <label className="block p-2.5 rounded-lg bg-[#0F1926] border border-[#334155]">
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span>Espessura da Vareta</span>
                            <span className="text-[#FACC15] tabular-nums">
                              {activeStickData.thicknessMm.toFixed(1)} mm
                            </span>
                          </div>
                          <input
                            type="range"
                            data-testid="slider-stick-thickness"
                            min={1.0}
                            max={4.5}
                            step={0.1}
                            value={activeStickData.thicknessMm}
                            onChange={(e) => updateStickField('thicknessMm', Number(e.target.value))}
                            className="w-full accent-[#EAB308]"
                          />
                        </label>

                        {effectiveSelectedStick !== 'spine' && (
                          <div className="sm:col-span-2 p-2.5 rounded-lg bg-[#0F1926] border border-[#38BDF8]/40 space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>
                                Curvatura da Vareta (Arco para Baixo ·{' '}
                                {effectiveSelectedStick === 'upper' ? 'Superior' : 'Inferior'})
                              </span>
                              <span className="text-[#FACC15] tabular-nums">
                                {(activeStickData.archDownCm ?? 0).toFixed(1)} cm
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {DOWNWARD_ARCH_PRESETS.map((preset) => {
                                const activeLevel = getDownwardArchLevelForCm(activeStickData.archDownCm);
                                const isSel = activeLevel === preset.id;
                                return (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    data-testid={`stick-arch-${effectiveSelectedStick}-${preset.id}`}
                                    onClick={() => updateStickField('archDownCm', preset.archDownCm)}
                                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                                      isSel
                                        ? 'bg-[#EAB308] text-[#0B131E] border-[#FDE047]'
                                        : 'bg-[#0B131E] text-[#CBD5E1] border-[#334155] hover:border-[#38BDF8]'
                                    }`}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {effectiveSelectedStick !== 'spine' && (
                          <label className="block p-2.5 rounded-lg bg-[#0F1926] border border-[#334155]">
                            <div className="flex justify-between text-xs font-bold mb-1">
                              <span>Envergadura Traseira (-Z)</span>
                              <span className="text-[#FACC15] tabular-nums">
                                {(activeStickData.curvature * 100).toFixed(1)} cm
                              </span>
                            </div>
                            <input
                              type="range"
                              data-testid="slider-stick-curvature"
                              min={-0.04}
                              max={0.09}
                              step={0.002}
                              value={activeStickData.curvature}
                              onChange={(e) => updateStickField('curvature', Number(e.target.value))}
                              className="w-full accent-[#EAB308]"
                            />
                          </label>
                        )}

                        {effectiveSelectedStick === 'spine' && (
                          <label className="block p-2.5 rounded-lg bg-[#0F1926] border border-[#EAB308]/40">
                            <div className="flex justify-between text-xs font-bold mb-1">
                              <span>Tamanho do Bico (Descoberto)</span>
                              <span className="text-[#FACC15] tabular-nums">
                                {config.frame.bicoSizeCm.toFixed(1)} cm
                              </span>
                            </div>
                            <input
                              type="range"
                              data-testid="slider-bico-size"
                              min={8.0}
                              max={28.0}
                              step={0.4}
                              value={config.frame.bicoSizeCm}
                              onChange={(e) =>
                                commitChange((next) => {
                                  next.frame.bicoSizeCm = Number(e.target.value);
                                  next.frame.spine = {
                                    ...next.frame.spine,
                                    curvature: 0,
                                  };
                                  return next;
                                })
                              }
                              className="w-full accent-[#EAB308]"
                            />
                          </label>
                        )}

                        {(inventory.ownedRodFinishes ?? ['bambu_natural']).includes('fibra_colorida') && (
                          <div className="p-2.5 rounded-lg bg-[#0F1926] border border-[#334155] space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span>Cor da Vareta</span>
                              <span className="text-[10px] text-[#38BDF8] font-black">Fibra Colorida</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {['#38bdf8', '#f8fafc', '#1b222a', '#ef4444', '#facc15', '#22c55e', '#a855f7', '#ec4899'].map((hex) => {
                                const curCol =
                                  effectiveSelectedStick === 'spine'
                                    ? config.frame.rodStyle?.spineColor ?? '#38bdf8'
                                    : effectiveSelectedStick === 'upper'
                                      ? config.frame.rodStyle?.upperColor ?? '#38bdf8'
                                      : config.frame.rodStyle?.lowerColor ?? '#38bdf8';
                                const isSel =
                                  config.frame.rodStyle?.finish === 'fibra_colorida' &&
                                  curCol.toLowerCase() === hex.toLowerCase();
                                return (
                                  <button
                                    key={hex}
                                    type="button"
                                    aria-label={`Cor da vareta ${hex}`}
                                    onClick={() => updateStickColor(effectiveSelectedStick, hex)}
                                    className={`w-6 h-6 rounded-md border cursor-pointer ${
                                      isSel ? 'border-white ring-2 ring-[#FACC15]' : 'border-white/30'
                                    }`}
                                    style={{ backgroundColor: hex }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* =======================================================
                TAB 5: BAMBUS (Varas de Resgate de Pipas nas Árvores)
               ======================================================= */}
            {activeTab === 'bambus' && (
              <section data-testid="panel-bambus" className="space-y-3">
                <div className="p-3 rounded-xl bg-[#101C16] border border-[#84CC16]/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-[#A3E635]">
                        BAMBUS · Resgate de Pipas em Árvores
                      </h3>
                      <p className="text-xs text-[#CBD5E1] mt-0.5">
                        Três tamanhos reais com modelo 3D, alcance e peso próprios para alcançar e desenroscar pipas presas nos galhos.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-[#0A111B] border border-[#84CC16]/50 text-[11px] font-bold text-[#BEF264]">
                      {(inventory.ownedBamboos ?? []).length} / {BAMBOO_CATALOG.length} comprados
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {BAMBOO_CATALOG.map((spec) => {
                    const owned = (inventory.ownedBamboos ?? []).includes(spec.id);
                    const equipped = inventory.equippedBambooId === spec.id;
                    const canAfford = inventory.coins >= spec.price;
                    const isPreviewed =
                      previewSubject.mode === 'bamboo' && previewSubject.bambooId === spec.id;
                    const barWidthPct = Math.round((spec.lengthMeters / 12) * 100);

                    return (
                      <div
                        key={spec.id}
                        data-testid={`shop-bamboo-card-${spec.id}`}
                        onClick={() => setPreviewSubject({ mode: 'bamboo', bambooId: spec.id })}
                        className={`rounded-xl p-3 border flex flex-col justify-between gap-2.5 cursor-pointer transition ${
                          equipped
                            ? 'bg-[#122618] border-[#22C55E]'
                            : isPreviewed
                              ? 'bg-[#14201A] border-[#A3E635]'
                              : 'bg-[#0F1926] border-[#2B405E] hover:border-[#84CC16]/70'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#A3E635]">
                              {spec.tierLabel}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#0A111B] text-[#FACC15] text-[11px] font-black tabular-nums">
                              R$ {spec.price}
                            </span>
                          </div>

                          <div className="text-xs font-black text-white">{spec.name}</div>

                          <div className="rounded bg-[#08101A] border border-[#1E293B] p-2 space-y-1.5">
                            <div className="flex justify-between text-[10px] text-[#94A3B8]">
                              <span>Alcance: <strong className="text-[#A3E635]">{spec.reachMeters.toFixed(1)}m</strong></span>
                              <span>Peso: <strong className="text-white">{spec.weightKg.toFixed(1)}kg</strong></span>
                            </div>
                            <div className="h-2 w-full rounded bg-[#1E293B] overflow-hidden">
                              <div
                                className="h-full rounded"
                                style={{ width: `${barWidthPct}%`, backgroundColor: spec.colorHex }}
                              />
                            </div>
                          </div>

                          <p className="text-[11px] text-[#94A3B8] leading-snug">
                            {spec.description}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 pt-1 border-t border-[#1E293B]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewSubject({ mode: 'bamboo', bambooId: spec.id });
                            }}
                            className="px-2 py-1.5 rounded-lg bg-[#162336] border border-[#38BDF8]/50 text-[10px] font-bold text-[#BAE6FD] cursor-pointer"
                          >
                            Ver 3D
                          </button>
                          <button
                            type="button"
                            data-testid={`shop-bamboo-action-${spec.id}`}
                            disabled={!owned && !canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBuyOrEquipBamboo(spec.id);
                            }}
                            className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-black uppercase cursor-pointer ${
                              equipped
                                ? 'bg-[#334155] hover:bg-[#475569] text-white'
                                : owned
                                  ? 'bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16]'
                                  : canAfford
                                    ? 'bg-[#EAB308] hover:bg-[#CA8A04] text-[#0B131E]'
                                    : 'bg-[#1E293B] text-[#64748B] cursor-not-allowed'
                            }`}
                          >
                            {equipped
                              ? 'Guardar'
                              : owned
                                ? 'Equipar'
                                : canAfford
                                  ? `Comprar`
                                  : 'Sem Saldo'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* =======================================================
                TAB 5B: MARIMBAS (Rél / Réu / Laça-Gato para Resgate)
               ======================================================= */}
            {activeTab === 'marimbas' && (
              <section data-testid="panel-marimbas" className="space-y-3">
                <div className="p-3 rounded-xl bg-[#0F1D28] border border-[#38BDF8]/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-[#38BDF8]">
                        MARIMBAS · Rél / Laça-Gato com Peso de Borracha
                      </h3>
                      <p className="text-xs text-[#CBD5E1] mt-0.5">
                        Arremesse o peso de borracha para pescar a linha de pipas avoadas voando baixo ou desenroscar pipas presas. Não substitui sua carretilha nem o tubinho.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-[#0A111B] border border-[#38BDF8]/50 text-[11px] font-bold text-[#7DD3FC]">
                      {(inventory.ownedMarimbas ?? []).length} comprada(s)
                    </span>
                  </div>
                </div>

                {/* Nylon Color Picker + Live Swatch Preview */}
                <div className="p-3 rounded-xl bg-[#0D1624] border border-[#233754] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black uppercase tracking-wider text-[#FDE047]">
                        Cor da Linha de Nylon
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">
                        Escolha a cor antes de comprar. Cada marimba comprada preserva sua própria cor de nylon.
                      </div>
                    </div>
                    {(() => {
                      const activeColor = getMarimbaColorById(selectedMarimbaColorId);
                      return (
                        <div
                          data-testid="marimba-selected-color-preview"
                          className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#08101A] border border-[#334155]"
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-white/50 shrink-0"
                            style={{ background: activeColor.swatchCss }}
                          />
                          <div className="leading-tight">
                            <div className="text-[11px] font-black text-white">
                              {activeColor.name}
                            </div>
                            <div className="text-[9px] text-[#94A3B8]">Prévia ativa</div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {MARIMBA_COLOR_CATALOG.map((colorSpec) => {
                      const active = selectedMarimbaColorId === colorSpec.id;
                      return (
                        <button
                          key={colorSpec.id}
                          type="button"
                          data-testid={`shop-marimba-color-${colorSpec.id}`}
                          aria-pressed={active}
                          onClick={() =>
                            handleSelectMarimbaPreview(selectedMarimbaSpecId, colorSpec.id)
                          }
                          className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-left transition cursor-pointer ${
                            active
                              ? 'bg-[#162B45] border-[#FACC15] text-white ring-1 ring-[#FACC15]/60'
                              : 'bg-[#0F1926] border-[#263852] text-[#CBD5E1] hover:border-[#38BDF8]'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/40 shrink-0"
                            style={{ background: colorSpec.swatchCss }}
                          />
                          <span className="text-[11px] font-bold truncate">{colorSpec.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4 Tiered Marimba Models */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {MARIMBA_CATALOG.map((spec) => {
                    const canAfford = inventory.coins >= spec.price;
                    const isPreviewed =
                      previewSubject.mode === 'marimba' && previewSubject.specId === spec.id;
                    const ownedCountWithColor = (inventory.ownedMarimbas ?? []).filter(
                      (m) => m.specId === spec.id && m.colorId === selectedMarimbaColorId,
                    ).length;
                    const ownedTotalForModel = (inventory.ownedMarimbas ?? []).filter(
                      (m) => m.specId === spec.id,
                    ).length;
                    const activeColor = getMarimbaColorById(selectedMarimbaColorId);

                    return (
                      <div
                        key={spec.id}
                        data-testid={`shop-marimba-card-${spec.id}`}
                        onClick={() => handleSelectMarimbaPreview(spec.id, selectedMarimbaColorId)}
                        className={`rounded-xl p-3 border flex flex-col justify-between gap-2.5 cursor-pointer transition ${
                          isPreviewed
                            ? 'bg-[#102033] border-[#38BDF8] shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                            : 'bg-[#0F1926] border-[#2B405E] hover:border-[#38BDF8]/70'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#38BDF8]">
                              {spec.tierLabel} · {spec.spoolKind === 'lata' ? 'Lata' : 'Carretel'}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#0A111B] text-[#FACC15] text-xs font-black tabular-nums">
                              R$ {spec.price}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-black text-white">{spec.name}</div>
                            {ownedTotalForModel > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-[#14532D] text-[#BBF7D0] text-[9px] font-black">
                                {ownedTotalForModel} no inv.
                              </span>
                            )}
                          </div>

                          <div className="rounded bg-[#08101A] border border-[#1E293B] p-2 space-y-1 text-[10px] text-[#94A3B8]">
                            <div className="flex justify-between">
                              <span>Alcance nylon:</span>
                              <strong className="text-[#4ADE80]">{spec.maxRangeMeters}m</strong>
                            </div>
                            <div className="flex justify-between">
                              <span>Espessura:</span>
                              <strong className="text-white">{spec.nylonThicknessMm.toFixed(2)}mm</strong>
                            </div>
                            <div className="flex justify-between">
                              <span>Ponta:</span>
                              <strong className="text-[#E2E8F0]">{spec.weightMaterialLabel}</strong>
                            </div>
                            <div className="flex items-center justify-between pt-0.5">
                              <span>Cor selecionada:</span>
                              <span className="inline-flex items-center gap-1.5 font-bold text-white">
                                <span
                                  className="w-3 h-3 rounded-full border border-white/40 inline-block"
                                  style={{ background: activeColor.swatchCss }}
                                />
                                {activeColor.name}
                              </span>
                            </div>
                          </div>

                          <p className="text-[11px] text-[#94A3B8] leading-snug">
                            {spec.description}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 pt-1 border-t border-[#1E293B]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectMarimbaPreview(spec.id, selectedMarimbaColorId);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#162336] border border-[#38BDF8]/50 text-[10px] font-bold text-[#BAE6FD] cursor-pointer"
                          >
                            Ver 3D
                          </button>
                          <button
                            type="button"
                            data-testid={`shop-marimba-buy-${spec.id}`}
                            disabled={!canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBuyMarimba(spec.id);
                            }}
                            className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-black uppercase cursor-pointer ${
                              canAfford
                                ? 'bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16]'
                                : 'bg-[#1E293B] text-[#64748B] cursor-not-allowed'
                            }`}
                          >
                            {canAfford
                              ? ownedCountWithColor > 0
                                ? `Comprar +1 (${activeColor.name})`
                                : `Comprar · R$ ${spec.price}`
                              : 'Sem Saldo'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Owned Marimbas Quick Strip */}
                {(inventory.ownedMarimbas ?? []).length > 0 && (
                  <div className="p-3 rounded-xl bg-[#0D1624] border border-[#233754] space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[#CBD5E1]">
                      Suas Marimbas Compradas ({inventory.ownedMarimbas.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {inventory.ownedMarimbas.map((item) => {
                        const isEq = inventory.equippedMarimbaInstanceId === item.instanceId;
                        const cSpec = getMarimbaColorById(item.colorId);
                        return (
                          <button
                            key={item.instanceId}
                            type="button"
                            onClick={() => {
                              setPreviewSubject({
                                mode: 'marimba',
                                specId: item.specId,
                                colorId: item.colorId,
                              });
                              if (isEq) onUnequipMarimba?.();
                              else onEquipMarimba?.(item.instanceId);
                            }}
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                              isEq
                                ? 'bg-[#22C55E] text-[#052E16] border-[#4ADE80]'
                                : 'bg-[#101C2E] text-white border-[#334155] hover:border-[#38BDF8]'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-white/50 shrink-0"
                              style={{ background: cSpec.swatchCss }}
                            />
                            <span>
                              {item.name} ({cSpec.name})
                            </span>
                            <span className="text-[10px] opacity-80">
                              · {isEq ? 'Equipada' : 'Equipar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* =======================================================
                TAB 6: PERSONALIZAR (Purchased Sedas + Color & Shapes)
               ======================================================= */}
            {activeTab === 'personalizar' && (
              <section className="space-y-3" data-testid="panel-personalizar">
                {/* Owned Sedas Quick Apply */}
                <div className="p-3 rounded-xl bg-[#101C2E] border border-[#38BDF8]/50 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-[#38BDF8]">
                      Suas Sedas Compradas ({ownedSedasList.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('sedas')}
                      className="text-[11px] font-bold text-[#FDE047] hover:underline cursor-pointer"
                    >
                      Comprar mais na aba Sedas →
                    </button>
                  </div>
                  {ownedSedasList.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">
                      Você ainda não tem folhas estampadas compradas. Visite a aba Sedas ou personalize abaixo com cores e recortes!
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {ownedSedasList.map((seda) => {
                        const qty = inventory.ownedSedas?.[seda.id] ?? 0;
                        const active = !config.useClassicSilk && config.silkPatternId === seda.id;
                        return (
                          <button
                            key={seda.id}
                            type="button"
                            onClick={() => handleApplySeda(seda.id)}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                              active
                                ? 'bg-[#0284C7]/30 border-[#38BDF8] text-white'
                                : 'bg-[#0F1926] border-[#334155] text-[#E2E8F0] hover:border-[#38BDF8]'
                            }`}
                          >
                            {seda.imageUrl ? (
                              <img
                                src={seda.imageUrl}
                                alt={seda.name}
                                className="w-6 h-6 rounded object-cover"
                              />
                            ) : (
                              <KiteThumbnail
                                modelId={editingModelId}
                                customization={{
                                  ...createDefaultCustomizationForModel(editingModelId),
                                  useClassicSilk: false,
                                  silkPatternId: seda.id,
                                  silkBaseColor: seda.baseColor,
                                  shapes: seda.shapes ? [...seda.shapes] : [],
                                }}
                                alt={seda.name}
                                className="w-6 h-6 object-contain shrink-0"
                              />
                            )}
                            <span>{seda.name}</span>
                            <span className="text-[10px] text-[#38BDF8]">({qty}x)</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Global Tools: Undo / Redo + Silk Color */}
                <div className="p-3 rounded-xl bg-[#131F30] border border-[#334155] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-[#FDE68A]">
                      Seda & Ferramentas Gerais
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="btn-undo"
                        disabled={history.past.length === 0}
                        onClick={handleUndo}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] border border-[#475569] text-xs font-bold text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        ↶ Desfazer
                      </button>
                      <button
                        type="button"
                        data-testid="btn-redo"
                        disabled={history.future.length === 0}
                        onClick={handleRedo}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] border border-[#475569] text-xs font-bold text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        ↷ Refazer
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <ColorPickerField
                      label="Cor Base da Seda"
                      testId="silk-base-color-picker"
                      value={config.silkBaseColor}
                      quickColors={QUICK_COLORS}
                      onChange={(col) =>
                        commitChange((next) => {
                          next.useClassicSilk = false;
                          next.silkBaseColor = col;
                          return next;
                        })
                      }
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          commitChange((next) => {
                            next.useClassicSilk = false;
                            next.silkPatternId = null;
                            next.silkBaseColor = '#f8fafc';
                            next.shapes = [];
                            return next;
                          })
                        }
                        className="px-2.5 py-1 rounded bg-[#0F172A] border border-[#475569] text-[11px] font-bold text-[#E2E8F0] hover:border-white cursor-pointer"
                      >
                        Seda Branca Limpa
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          commitChange((next) => {
                            next.useClassicSilk = true;
                            next.silkPatternId = null;
                            return next;
                          })
                        }
                        className="px-2.5 py-1 rounded bg-[#0F172A] border border-[#475569] text-[11px] font-bold text-[#FDE68A] hover:border-[#EAB308] cursor-pointer"
                      >
                        Padrão Clássico
                      </button>
                      {config.silkPatternId && (
                        <button
                          type="button"
                          onClick={() =>
                            commitChange((next) => {
                              next.silkPatternId = null;
                              return next;
                            })
                          }
                          className="px-2.5 py-1 rounded bg-[#3B1726] border border-[#F43F5E]/60 text-[11px] font-bold text-[#FDA4AF] cursor-pointer"
                        >
                          Remover Estampa
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Enfeite no Bico (Exclusivo da Pipa Comum — Mini Pipa Azul) */}
                {supportsNoseOrnament(editingModelId) && (() => {
                  const activeOrnament = normalizeNoseOrnament(config.noseOrnament, editingModelId);
                  return (
                    <div
                      className="p-3 rounded-xl bg-[#131F30] border border-[#38BDF8]/50 space-y-2.5"
                      data-testid="panel-nose-ornament"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black uppercase tracking-wider text-[#38BDF8]">
                            Enfeite no Bico
                          </div>
                          <p className="text-[11px] text-[#94A3B8]">
                            Adicione a mini pipa azul diretamente na ponta do bico da pipa comum.
                          </p>
                        </div>
                        {activeOrnament.modelId !== 'none' && (
                          <button
                            type="button"
                            onClick={() =>
                              commitChange((next) => {
                                next.noseOrnament = {
                                  modelId: 'none',
                                  colorHex: '#1d4ed8',
                                };
                                return next;
                              })
                            }
                            className="px-2.5 py-1 rounded bg-[#3B1726] border border-[#F43F5E]/60 text-[11px] font-bold text-[#FDA4AF] cursor-pointer"
                          >
                            Remover Enfeite
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {NOSE_ORNAMENT_CATALOG.map((orn) => {
                          const isSel = activeOrnament.modelId === orn.id;
                          return (
                            <button
                              key={orn.id}
                              type="button"
                              data-testid={`nose-ornament-${orn.id}`}
                              onClick={() =>
                                commitChange((next) => {
                                  const prev = normalizeNoseOrnament(next.noseOrnament, editingModelId);
                                  next.noseOrnament = {
                                    modelId: orn.id,
                                    colorHex: '#1d4ed8',
                                    verticalOffsetCm: prev.verticalOffsetCm ?? 0,
                                    sizeScale: prev.sizeScale ?? 1.0,
                                  };
                                  return next;
                                })
                              }
                              className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                                isSel
                                  ? 'bg-[#0284C7]/25 border-[#38BDF8] ring-1 ring-[#38BDF8]/60'
                                  : 'bg-[#0F1926] border-[#334155] hover:border-[#38BDF8]/70'
                              }`}
                            >
                              <div className="text-xs font-black text-white">{orn.name}</div>
                              <div className="text-[10px] text-[#94A3B8] leading-snug mt-0.5">
                                {orn.subtitle}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {activeOrnament.modelId === 'pipinha_diamante' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#38BDF8]/25">
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-bold text-[#E2E8F0] mb-1">
                              <span>Posição Vertical (Bico)</span>
                              <span className="text-[#38BDF8] font-black">
                                {(activeOrnament.verticalOffsetCm ?? 0) >= 0 ? '+' : ''}
                                {(activeOrnament.verticalOffsetCm ?? 0).toFixed(1)} cm
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-5}
                              max={3.5}
                              step={0.5}
                              value={activeOrnament.verticalOffsetCm ?? 0}
                              data-testid="nose-ornament-vertical-slider"
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                commitChange((next) => {
                                  const prev = normalizeNoseOrnament(next.noseOrnament, editingModelId);
                                  next.noseOrnament = {
                                    ...prev,
                                    modelId: 'pipinha_diamante',
                                    verticalOffsetCm: val,
                                  };
                                  return next;
                                });
                              }}
                              className="w-full accent-[#38BDF8] cursor-pointer"
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between text-[11px] font-bold text-[#E2E8F0] mb-1">
                              <span>Tamanho / Largura</span>
                              <span className="text-[#38BDF8] font-black">
                                {Math.round((activeOrnament.sizeScale ?? 1.0) * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.6}
                              max={1.6}
                              step={0.05}
                              value={activeOrnament.sizeScale ?? 1.0}
                              data-testid="nose-ornament-size-slider"
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                commitChange((next) => {
                                  const prev = normalizeNoseOrnament(next.noseOrnament, editingModelId);
                                  next.noseOrnament = {
                                    ...prev,
                                    modelId: 'pipinha_diamante',
                                    sizeScale: val,
                                  };
                                  return next;
                                });
                              }}
                              className="w-full accent-[#38BDF8] cursor-pointer"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Add Geometric Shapes */}
                <div className="p-3 rounded-xl bg-[#131F30] border border-[#334155] space-y-2">
                  <div className="text-xs font-black uppercase tracking-wider text-[#FDE68A]">
                    Adicionar Formas & Recortes
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PERSONALIZAR_UI_SHAPE_KINDS.map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        data-testid={`add-shape-${kind}`}
                        onClick={() => handleAddShape(kind)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-[#475569] hover:border-[#EAB308] text-xs font-bold text-white cursor-pointer"
                      >
                        + {SHAPE_LABELS[kind]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Layers + Selected Shape Inspector */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-5 p-3 rounded-xl bg-[#131F30] border border-[#334155] space-y-2">
                    <div className="text-xs font-black uppercase tracking-wider text-[#FDE68A]">
                      Camadas na Pipa ({config.shapes.length})
                    </div>
                    {config.shapes.length === 0 ? (
                      <p className="text-xs text-[#94A3B8]">
                        Nenhuma forma adicionada ainda. Clique em um botão acima para adicionar faixas, círculos ou estrelas.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto shop-catalog-scroll pr-2">
                        {config.shapes.map((sh, idx) => (
                          <button
                            key={sh.id}
                            type="button"
                            onClick={() => setSelectedShapeId(sh.id)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                              sh.id === selectedShapeId
                                ? 'bg-[#EAB308]/20 border-[#EAB308] text-[#FDE047]'
                                : 'bg-[#0F172A] border-[#334155] text-[#E2E8F0]'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <span
                                className="w-3.5 h-3.5 rounded-sm border border-white/40 shrink-0"
                                style={{ backgroundColor: sh.color }}
                              />
                              <span className="truncate">
                                #{idx + 1} {SHAPE_LABELS[sh.kind]}
                              </span>
                            </span>
                            <span className="text-[10px] text-[#94A3B8]">
                              {Math.round(sh.rotationDeg)}°
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-7 p-3 rounded-xl bg-[#131F30] border border-[#334155] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-[#FDE68A]">
                        Editar Forma Selecionada
                      </span>
                      {selectedShape && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveLayer(-1)}
                            className="px-2 py-1 rounded bg-[#0F172A] border border-[#475569] text-[11px] font-bold cursor-pointer"
                          >
                            ↓ Trás
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveLayer(1)}
                            className="px-2 py-1 rounded bg-[#0F172A] border border-[#475569] text-[11px] font-bold cursor-pointer"
                          >
                            ↑ Frente
                          </button>
                          <button
                            type="button"
                            data-testid="btn-duplicate-shape"
                            onClick={handleDuplicateShape}
                            className="px-2 py-1 rounded bg-[#1E3A5F] border border-[#38BDF8]/50 text-[11px] font-bold text-[#BAE6FD] cursor-pointer"
                          >
                            Duplicar
                          </button>
                          <button
                            type="button"
                            data-testid="btn-delete-shape"
                            onClick={handleDeleteShape}
                            className="px-2 py-1 rounded bg-[#7F1D1D] border border-[#EF4444]/60 text-[11px] font-bold text-[#FECACA] cursor-pointer"
                          >
                            Excluir
                          </button>
                        </div>
                      )}
                    </div>

                    {!selectedShape ? (
                      <p className="text-xs text-[#94A3B8]">
                        Adicione ou selecione uma forma na lista para mover, girar, redimensionar, duplicar ou mudar a cor.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        <ColorPickerField
                          key={selectedShape.id}
                          label="Cor da Forma"
                          testId="shape-color-picker"
                          value={selectedShape.color}
                          quickColors={QUICK_COLORS}
                          onChange={(col) => updateSelectedShape({ color: col })}
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <label className="block p-2 rounded-lg bg-[#0F1926] border border-[#334155]">
                            <div className="flex justify-between text-[11px] font-bold mb-1">
                              <span>Mover Horizontal (X)</span>
                              <span className="text-[#FACC15] tabular-nums">
                                {selectedShape.x.toFixed(2)}
                              </span>
                            </div>
                            <input
                              type="range"
                              data-testid="slider-shape-x"
                              min={-1.0}
                              max={1.0}
                              step={0.02}
                              value={selectedShape.x}
                              onChange={(e) => updateSelectedShape({ x: Number(e.target.value) })}
                              className="w-full accent-[#EAB308]"
                            />
                          </label>

                          <label className="block p-2 rounded-lg bg-[#0F1926] border border-[#334155]">
                            <div className="flex justify-between text-[11px] font-bold mb-1">
                              <span>Mover Vertical (Y)</span>
                              <span className="text-[#FACC15] tabular-nums">
                                {selectedShape.y.toFixed(2)}
                              </span>
                            </div>
                            <input
                              type="range"
                              data-testid="slider-shape-y"
                              min={-1.0}
                              max={1.0}
                              step={0.02}
                              value={selectedShape.y}
                              onChange={(e) => updateSelectedShape({ y: Number(e.target.value) })}
                              className="w-full accent-[#EAB308]"
                            />
                          </label>

                          <label className="block p-2 rounded-lg bg-[#0F1926] border border-[#334155]">
                            <div className="flex justify-between text-[11px] font-bold mb-1">
                              <span>Girar</span>
                              <span className="text-[#FACC15] tabular-nums">
                                {Math.round(selectedShape.rotationDeg)}°
                              </span>
                            </div>
                            <input
                              type="range"
                              data-testid="slider-shape-rotation"
                              min={-180}
                              max={180}
                              step={1}
                              value={selectedShape.rotationDeg}
                              onChange={(e) =>
                                updateSelectedShape({ rotationDeg: Number(e.target.value) })
                              }
                              className="w-full accent-[#EAB308]"
                            />
                          </label>

                          <label className="block p-2 rounded-lg bg-[#0F1926] border border-[#334155]">
                            <div className="flex justify-between text-[11px] font-bold mb-1">
                              <span>Tamanho (Escala)</span>
                              <span className="text-[#FACC15] tabular-nums">
                                {selectedShape.scale.toFixed(2)}x
                              </span>
                            </div>
                            <input
                              type="range"
                              data-testid="slider-shape-scale"
                              min={0.2}
                              max={2.4}
                              step={0.05}
                              value={selectedShape.scale}
                              onChange={(e) =>
                                updateSelectedShape({ scale: Number(e.target.value) })
                              }
                              className="w-full accent-[#EAB308]"
                            />
                          </label>

                          <label className="block p-2 rounded-lg bg-[#0F1926] border border-[#334155]">
                            <div className="flex justify-between text-[11px] font-bold mb-1">
                              <span>Largura</span>
                              <span className="text-[#FACC15] tabular-nums">
                                {selectedShape.width.toFixed(2)}
                              </span>
                            </div>
                            <input
                              type="range"
                              data-testid="slider-shape-width"
                              min={0.08}
                              max={2.2}
                              step={0.02}
                              value={selectedShape.width}
                              onChange={(e) =>
                                updateSelectedShape({ width: Number(e.target.value) })
                              }
                              className="w-full accent-[#EAB308]"
                            />
                          </label>

                          <label className="block p-2 rounded-lg bg-[#0F1926] border border-[#334155]">
                            <div className="flex justify-between text-[11px] font-bold mb-1">
                              <span>Altura</span>
                              <span className="text-[#FACC15] tabular-nums">
                                {selectedShape.height.toFixed(2)}
                              </span>
                            </div>
                            <input
                              type="range"
                              data-testid="slider-shape-height"
                              min={0.08}
                              max={2.2}
                              step={0.02}
                              value={selectedShape.height}
                              onChange={(e) =>
                                updateSelectedShape({ height: Number(e.target.value) })
                              }
                              className="w-full accent-[#EAB308]"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* =======================================================
                TAB 6: INVENTÁRIO + VENDER PIPAS + PIPAS PRONTAS
               ======================================================= */}
            {activeTab === 'inventario' && (
              <section data-testid="panel-inventario" className="space-y-4">
                {/* Explicit Confirmation Modal/Card for Selling a Kite */}
                {sellConfirmTarget && (
                  <div
                    data-testid="sell-kite-confirm-box"
                    className="p-3.5 rounded-xl bg-[#2A1419] border-2 border-[#FACC15] shadow-[0_0_20px_rgba(250,204,21,0.28)] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <KiteThumbnail
                        modelId={sellConfirmTarget.modelId}
                        customization={makeWhiteInventoryKiteConfig(sellConfirmTarget.customization)}
                        alt={sellConfirmTarget.name}
                        className="w-14 h-14 rounded-lg bg-[#0B131E] p-1 object-contain border border-[#475569] shrink-0"
                      />
                      <div>
                        <div className="text-xs font-black uppercase tracking-wider text-[#FACC15]">
                          Confirmar Venda na Loja do Seu Zé
                        </div>
                        <p className="text-xs text-[#F8FAFC] mt-0.5">
                          Deseja vender <strong>{sellConfirmTarget.name}</strong> por{' '}
                          <strong className="text-[#4ADE80]">
                            R$ {getOwnedKiteSellPrice(sellConfirmTarget)}
                          </strong>
                          ?
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="sell-kite-cancel-btn"
                        onClick={() => setSellConfirmTarget(null)}
                        className="px-3 py-1.5 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-xs font-bold text-[#E2E8F0] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        data-testid="sell-kite-confirm-btn"
                        onClick={handleConfirmSellKite}
                        className="px-3.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] text-xs font-black uppercase tracking-wider cursor-pointer"
                      >
                        Confirmar Venda
                      </button>
                    </div>
                  </div>
                )}

                {/* SECTION A: Vender Pipas do Seu Inventário na Loja do Seu Zé */}
                <div
                  data-testid="sell-kites-section"
                  className="rounded-xl p-3 bg-[#101C2E] border border-[#EAB308]/60 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black uppercase tracking-wider text-[#FACC15]">
                        Suas Pipas · Vender na Loja do Seu Zé
                      </h3>
                      <p className="text-xs text-[#CBD5E1]">
                        Venda pipas paradas ou capturadas para ganhar dinheiro. Pipas equipadas precisam ser desequipadas antes da venda.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#0B131E] border border-[#EAB308]/50 text-xs font-bold text-[#FDE68A]">
                      {inventory.kites.length} pipas no inventário
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {inventory.kites.map((kite) => {
                      const isEquipped = inventory.equippedKiteInstanceId === kite.instanceId;
                      const sellPrice = getOwnedKiteSellPrice(kite);
                      const sedaUsed = kite.customization.silkPatternId
                        ? getSedaSpecById(kite.customization.silkPatternId)
                        : null;

                      return (
                        <div
                          key={kite.instanceId}
                          data-testid={`inv-sell-card-${kite.instanceId}`}
                          className={`rounded-xl p-2.5 bg-[#0F1926] border flex flex-col justify-between gap-2 ${
                            isEquipped ? 'border-[#22C55E]' : 'border-[#2B405E]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <KiteThumbnail
                              modelId={kite.modelId}
                              customization={makeWhiteInventoryKiteConfig(kite.customization)}
                              alt={kite.name}
                              className="w-16 h-16 rounded-lg bg-[#08101A] p-1 object-contain border border-[#334155] shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-1">
                                <h4 className="text-xs font-black text-white truncate">
                                  {kite.name}
                                </h4>
                                <span className="shrink-0 px-2 py-0.5 rounded bg-[#143328] text-[#4ADE80] text-[11px] font-black tabular-nums">
                                  Vale R$ {sellPrice}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {isEquipped && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#22C55E] text-[#052E16] text-[10px] font-black uppercase">
                                    Equipada
                                  </span>
                                )}
                                {sedaUsed && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#1E3A5F] text-[#BAE6FD] text-[10px] font-bold">
                                    Seda: {sedaUsed.name}
                                  </span>
                                )}
                                {kiteHasRabiola(kite.modelId) && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#1E293B] text-[#CBD5E1] text-[10px] font-bold">
                                    {getEffectiveRabiolaMeters(kite)}m rabiola
                                  </span>
                                )}
                                {kite.capturedCutId && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#3B1726] text-[#FBCFE8] text-[10px] font-bold">
                                    Aparo / Xerife
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1.5 border-t border-[#1E293B]">
                            <button
                              type="button"
                              onClick={() => selectOwnedKiteToEdit(kite.instanceId, 'personalizar')}
                              className="px-2 py-1 rounded-lg bg-[#162336] border border-[#38BDF8]/50 text-[11px] font-bold text-[#BAE6FD] cursor-pointer"
                            >
                              Personalizar
                            </button>
                            {isEquipped ? (
                              <button
                                type="button"
                                onClick={onUnequipKite}
                                className="px-2.5 py-1 rounded-lg bg-[#334155] hover:bg-[#475569] text-[11px] font-bold text-white cursor-pointer"
                              >
                                Desequipar
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!isKiteModelAllowedInMap(kite.modelId, activeMapId)}
                                title={
                                  !isKiteModelAllowedInMap(kite.modelId, activeMapId)
                                    ? 'No Canavial de Canas só são permitidas pipas comuns (Pipão)'
                                    : undefined
                                }
                                onClick={() => onEquipKite(kite.instanceId)}
                                className="px-2.5 py-1 rounded-lg bg-[#0284C7] hover:bg-[#0EA5E9] disabled:bg-[#1E293B] disabled:text-[#64748B] text-[11px] font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                              >
                                {!isKiteModelAllowedInMap(kite.modelId, activeMapId)
                                  ? 'Só Pipão'
                                  : 'Equipar'}
                              </button>
                            )}
                            <button
                              type="button"
                              data-testid={`sell-kite-btn-${kite.instanceId}`}
                              disabled={isEquipped}
                              title={
                                isEquipped
                                  ? 'Desequipe esta pipa antes de vender'
                                  : `Vender por R$ ${sellPrice}`
                              }
                              onClick={() => setSellConfirmTarget(kite)}
                              className="px-2.5 py-1 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] disabled:bg-[#1E293B] disabled:text-[#64748B] text-white text-[11px] font-black uppercase cursor-pointer disabled:cursor-not-allowed"
                            >
                              Vender
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* SECTION B: Comprar Novas Pipas & Raias */}
                <div className="rounded-xl p-3 bg-[#101C2E] border border-[#38BDF8]/50 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#38BDF8]">
                      {isCanavialCommonOnly
                        ? 'Comprar Pipão (Pipa Comum · Canavial)'
                        : 'Comprar Pipas & Raias Prontas'}
                    </h3>
                    <span className="text-[11px] text-[#94A3B8]">
                      {inventory.kites.length} / {inventory.maxSlots} espaços
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {buyableCatalogOrder.map((modelId) => {
                      const spec = KITE_CATALOG[modelId];
                      const ownedCount = inventory.kites.filter(
                        (k) => k.modelId === modelId,
                      ).length;
                      const canAfford = inventory.coins >= spec.price;

                      return (
                        <div
                          key={modelId}
                          data-testid={`shop-card-${modelId}`}
                          className="rounded-xl p-2.5 bg-[#0F1926] border border-[#2B405E] flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <KiteThumbnail
                              modelId={modelId}
                              customization={makeWhiteInventoryKiteConfig(createDefaultCustomizationForModel(modelId))}
                              alt={spec.name}
                              className="w-12 h-12 rounded-lg bg-[#08101A] p-1 object-contain border border-[#334155] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white truncate">
                                {spec.name}
                              </div>
                              <div className="text-[11px] font-bold text-[#4ADE80] tabular-nums">
                                R$ {spec.price}{' '}
                                <span className="text-[#94A3B8]">· Possui {ownedCount}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewSubject({
                                  mode: 'kite',
                                  modelId,
                                  sedaId: null,
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-[#162336] border border-[#EAB308]/60 text-[10px] font-bold text-[#FDE047] cursor-pointer"
                            >
                              Ver 3D
                            </button>
                            <button
                              type="button"
                              data-testid={`shop-buy-${modelId}`}
                              disabled={!canAfford}
                              onClick={() => handleBuyCatalogKite(modelId)}
                              className="px-2.5 py-1 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] disabled:bg-[#334155] disabled:text-[#94A3B8] text-[#052E16] text-[11px] font-black uppercase cursor-pointer disabled:cursor-not-allowed"
                            >
                              Comprar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* SECTION C: Varas de Bambu no Inventário */}
                <div className="rounded-xl p-3 bg-[#101C16] border border-[#84CC16]/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#A3E635]">
                      Suas Varas de Bambu ({(inventory.ownedBamboos ?? []).length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('bambus')}
                      className="text-[11px] font-bold text-[#FDE047] hover:underline cursor-pointer"
                    >
                      Ver loja de Bambus →
                    </button>
                  </div>
                  {(inventory.ownedBamboos ?? []).length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">
                      Nenhum bambu comprado ainda. Adquira na categoria Bambus ou na Barraca de Bambu do Festival.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {(inventory.ownedBamboos ?? []).map((bId) => {
                        const bSpec = getBambooSpecById(bId);
                        if (!bSpec) return null;
                        const eq = inventory.equippedBambooId === bId;
                        return (
                          <button
                            key={bId}
                            type="button"
                            onClick={() => handleBuyOrEquipBamboo(bId)}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                              eq
                                ? 'bg-[#22C55E] text-[#052E16] border-[#4ADE80]'
                                : 'bg-[#0F1926] text-white border-[#334155] hover:border-[#A3E635]'
                            }`}
                          >
                            {bSpec.name} · {eq ? 'Em Mãos (Guardar)' : 'Equipar'}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* SECTION D: Marimbas no Inventário */}
                <div className="rounded-xl p-3 bg-[#0F1D28] border border-[#38BDF8]/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#38BDF8]">
                      Suas Marimbas ({(inventory.ownedMarimbas ?? []).length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('marimbas')}
                      className="text-[11px] font-bold text-[#FDE047] hover:underline cursor-pointer"
                    >
                      Ver loja de Marimbas →
                    </button>
                  </div>
                  {(inventory.ownedMarimbas ?? []).length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">
                      Nenhuma marimba comprada ainda. Adquira uma na aba Marimbas para recuperar pipas avoadas!
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {(inventory.ownedMarimbas ?? []).map((item) => {
                        const eq = inventory.equippedMarimbaInstanceId === item.instanceId;
                        const cSpec = getMarimbaColorById(item.colorId);
                        return (
                          <button
                            key={item.instanceId}
                            type="button"
                            onClick={() => (eq ? onUnequipMarimba?.() : onEquipMarimba?.(item.instanceId))}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                              eq
                                ? 'bg-[#22C55E] text-[#052E16] border-[#4ADE80]'
                                : 'bg-[#0F1926] text-white border-[#334155] hover:border-[#38BDF8]'
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-white/50 shrink-0"
                              style={{ background: cSpec.swatchCss }}
                            />
                            <span>
                              {item.name} ({cSpec.name}) · {eq ? 'Em Mãos (Guardar)' : 'Equipar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
