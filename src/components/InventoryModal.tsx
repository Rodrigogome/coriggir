import React, { useEffect, useMemo, useState } from 'react';
import {
  getClampedRabiolaMetersForStock,
  getEffectiveRabiolaMeters,
  getEquippedKite,
  getInventoryTotalCount,
  getLineRemainingStockMeters,
  getMaxAllowedRabiolaMeters,
  KITE_CATALOG,
  kiteHasRabiola,
  type AddRabiolaResult,
  type ApplySedaResult,
  type InventoryState,
  type InventoryTabId,
  type OwnedGearItem,
  type OwnedKiteItem,
} from '../game/kiteInventory';
import {
  DEFAULT_RABIOLA_STYLE_ID,
  getRabiolaStyleSpecById,
  INITIAL_RABIOLA_STOCK_METERS,
  RABIOLA_STYLE_CATALOG,
} from '../game/rabiolaCatalog';
import {
  createDefaultCustomizationForModel,
  type KiteCustomizationConfig,
} from '../game/kiteCustomization';
import {
  BAMBOO_CATALOG,
  getSedaSpecById,
  SEDA_CATALOG,
  type BambooId,
  type BambooPoleSpec,
  type SedaCatalogSpec,
} from '../game/shopCatalog';
import { getManivelaShopSpecById } from '../game/manivelaCatalog';
import { getLineTypeSpec } from '../game/kiteLineTypes';
import {
  getMarimbaColorById,
  getMarimbaSpecById,
} from '../game/marimbaCatalog';
import type { OwnedMarimbaItem } from '../game/kiteInventory';
import { isKiteModelAllowedInMap } from '../game/mapPartition';
import type { PlayableMapId } from '../game/types';
import { KiteThumbnail } from './KiteThumbnail';

interface InventoryModalProps {
  inventory: InventoryState;
  activeMapId?: PlayableMapId;
  onEquipKite: (instanceId: string) => void;
  onUnequipKite: () => void;
  onEquipGear: (gearId: string) => void;
  onUnequipCarretilha?: () => void;
  onUnequipManivela?: () => void;
  onAddRabiolaMeter: (instanceId: string) => AddRabiolaResult | void;
  onAdjustRabiolaMeters?: (instanceId: string, deltaMeters: number) => AddRabiolaResult | void;
  onEquipRabiolaStyle?: (styleId: string) => void;
  onApplySedaToKite?: (instanceId: string, sedaId: string) => ApplySedaResult;
  onUnequipSedaFromKite?: (instanceId: string) => ApplySedaResult;
  onEquipBamboo?: (bambooId: BambooId | null) => void;
  onEquipMarimba?: (instanceId: string) => void;
  onUnequipMarimba?: () => void;
  onClose: () => void;
}

const TABS: Array<{ id: InventoryTabId; label: string }> = [
  { id: 'pipas', label: 'Pipas' },
  { id: 'raias', label: 'Raias' },
  { id: 'sedas', label: 'Sedas' },
  { id: 'carretilhas', label: 'Carretilhas' },
  { id: 'manivelas', label: 'Manivelas' },
  { id: 'linhas', label: 'Linhas' },
  { id: 'rabiolas', label: 'Rabiolas' },
  { id: 'bambus', label: 'Bambus' },
  { id: 'marimbas', label: 'Marimbas' },
];

function renderTabIcon(tab: InventoryTabId): React.ReactNode {
  switch (tab) {
    case 'pipas':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <polygon points="12,2 21,9 12,21 3,9" fill="#FFFFFF" />
          <line x1="12" y1="2" x2="12" y2="21" stroke="#0F172A" strokeWidth="1.2" />
          <line x1="3" y1="9" x2="21" y2="9" stroke="#0F172A" strokeWidth="1.2" />
          <path d="M12 21 C10 22.5, 8 22.8, 5 23.2" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'raias':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <polygon points="12,2 22,12 12,22 2,12" fill="#FFFFFF" />
          <polygon points="12,2 17,7 12,12 7,7" fill="#1F2937" />
          <polygon points="17,7 22,12 17,17 12,12" fill="#1F2937" opacity="0.25" />
          <polygon points="7,7 12,12 7,17 2,12" fill="#1F2937" opacity="0.25" />
          <polygon points="12,12 17,17 12,22 7,17" fill="#1F2937" />
          <line x1="12" y1="2" x2="12" y2="22" stroke="#111827" strokeWidth="1.1" />
          <path d="M4 11 Q12 5 20 11" stroke="#111827" strokeWidth="1.2" fill="none" />
        </svg>
      );
    case 'carretilhas':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <ellipse cx="12" cy="7" rx="7" ry="3.2" fill="#FFFFFF" />
          <path d="M5 7 V17 C5 18.8 8.1 20.2 12 20.2 C15.9 20.2 19 18.8 19 17 V7" fill="#CBD5E1" />
          <ellipse cx="12" cy="7" rx="3" ry="1.4" fill="#1E293B" />
          <circle cx="19" cy="14" r="2.1" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.2" />
        </svg>
      );
    case 'manivelas':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <line x1="12" y1="2" x2="12" y2="22" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="2" y1="12" x2="22" y2="12" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="4.9" y1="4.9" x2="19.1" y2="19.1" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="19.1" y1="4.9" x2="4.9" y2="19.1" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="3" y1="21" x2="12" y2="12" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="12" cy="12" r="4.2" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.4" />
        </svg>
      );
    case 'linhas':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <ellipse cx="12" cy="8" rx="8" ry="3.2" stroke="#FFFFFF" strokeWidth="2" />
          <ellipse cx="12" cy="12" rx="8" ry="3.2" stroke="#FFFFFF" strokeWidth="2" />
          <ellipse cx="12" cy="16" rx="8" ry="3.2" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );
    case 'sedas':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M8 10 L12 7 L16 10 L12 17 Z" fill="#FACC15" />
        </svg>
      );
    case 'rabiolas':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 19 C8 15, 14 10, 21 5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
          <polygon points="7,16 10,13 11,17 6,18" fill="#FFFFFF" />
          <polygon points="12,12 15,9 16,13 11,14" fill="#FFFFFF" />
          <polygon points="17,8 20,5 21,9 16,10" fill="#FFFFFF" />
        </svg>
      );
    case 'bambus':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <line x1="6" y1="21" x2="18" y2="3" stroke="#A3E635" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="9" y1="15" x2="11" y2="16.5" stroke="#365314" strokeWidth="1.6" />
          <line x1="13" y1="9" x2="15" y2="10.5" stroke="#365314" strokeWidth="1.6" />
        </svg>
      );
    case 'marimbas':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="6" width="9" height="12" rx="2" fill="#CBD5E1" stroke="#38BDF8" strokeWidth="1.4" />
          <line x1="4" y1="9" x2="13" y2="9" stroke="#38BDF8" strokeWidth="1.8" />
          <line x1="4" y1="12" x2="13" y2="12" stroke="#FACC15" strokeWidth="1.8" />
          <line x1="4" y1="15" x2="13" y2="15" stroke="#38BDF8" strokeWidth="1.8" />
          <path d="M13 11 C17 11, 18 14, 19 16" stroke="#38BDF8" strokeWidth="1.6" fill="none" />
          <circle cx="19.5" cy="17.5" r="2.5" fill="#1F2937" stroke="#F8FAFC" strokeWidth="1.2" />
        </svg>
      );
  }
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  inventory,
  activeMapId,
  onEquipKite,
  onUnequipKite,
  onEquipGear,
  onUnequipCarretilha,
  onUnequipManivela,
  onAddRabiolaMeter,
  onAdjustRabiolaMeters,
  onEquipRabiolaStyle,
  onApplySedaToKite,
  onUnequipSedaFromKite,
  onEquipBamboo,
  onEquipMarimba,
  onUnequipMarimba,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<InventoryTabId>('pipas');
  const [selectedKiteId, setSelectedKiteId] = useState<string | null>(
    () => inventory.equippedKiteInstanceId ?? inventory.kites[0]?.instanceId ?? null,
  );
  const [selectedGearId, setSelectedGearId] = useState<string | null>(
    () => inventory.equippedManivelaId ?? inventory.equippedCarretilhaId,
  );
  const [selectedSedaId, setSelectedSedaId] = useState<string | null>(null);
  const [selectedBambooId, setSelectedBambooId] = useState<BambooId | null>(
    () => inventory.equippedBambooId ?? inventory.ownedBamboos?.[0] ?? null,
  );
  const [selectedMarimbaId, setSelectedMarimbaId] = useState<string | null>(
    () => inventory.equippedMarimbaInstanceId ?? inventory.ownedMarimbas?.[0]?.instanceId ?? null,
  );
  const [invFeedback, setInvFeedback] = useState<string | null>(null);

  // Close on I or Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyI' || e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const pipasList = useMemo(
    () => inventory.kites.filter((k) => KITE_CATALOG[k.modelId].category === 'pipas'),
    [inventory.kites],
  );
  const raiasList = useMemo(
    () => inventory.kites.filter((k) => KITE_CATALOG[k.modelId].category === 'raias'),
    [inventory.kites],
  );
  const carretilhasList = useMemo(
    () => inventory.gear.filter((g) => g.category === 'carretilhas'),
    [inventory.gear],
  );
  const manivelasList = useMemo(
    () => inventory.gear.filter((g) => g.category === 'manivelas'),
    [inventory.gear],
  );
  const linhasList = useMemo(
    () => inventory.gear.filter((g) => g.category === 'linhas'),
    [inventory.gear],
  );

  const equippedKite = getEquippedKite(inventory);
  const equippedSedaId =
    equippedKite && !equippedKite.customization.useClassicSilk
      ? equippedKite.customization.silkPatternId ?? null
      : null;

  const sedasList = useMemo(() => {
    const seen = new Set<string>();
    const entries: Array<{ spec: SedaCatalogSpec; qty: number }> = [];
    for (const spec of SEDA_CATALOG) {
      seen.add(spec.id);
      const qty = inventory.ownedSedas?.[spec.id] ?? 0;
      if (qty > 0 || spec.id === equippedSedaId) {
        entries.push({ spec, qty });
      }
    }
    const extraIds = new Set<string>(Object.keys(inventory.ownedSedas ?? {}));
    if (equippedSedaId) extraIds.add(equippedSedaId);
    for (const sid of extraIds) {
      if (seen.has(sid)) continue;
      const spec = getSedaSpecById(sid);
      if (!spec) continue;
      const qty = inventory.ownedSedas?.[sid] ?? 0;
      if (qty > 0 || sid === equippedSedaId) {
        entries.push({ spec, qty });
      }
    }
    return entries;
  }, [inventory.ownedSedas, equippedSedaId]);
  const bamboosList = useMemo(
    () =>
      BAMBOO_CATALOG.filter((spec) => (inventory.ownedBamboos ?? []).includes(spec.id)),
    [inventory.ownedBamboos],
  );
  const marimbasList: OwnedMarimbaItem[] = useMemo(
    () => inventory.ownedMarimbas ?? [],
    [inventory.ownedMarimbas],
  );

  // Keep selected item synced cleanly when changing tabs
  const handleSelectTab = (tab: InventoryTabId) => {
    setActiveTab(tab);
    setInvFeedback(null);
    if (tab === 'pipas') {
      const currentInTab = pipasList.some((k) => k.instanceId === selectedKiteId);
      if (!currentInTab) {
        setSelectedKiteId(pipasList[0]?.instanceId ?? null);
      }
    } else if (tab === 'raias') {
      const currentInTab = raiasList.some((k) => k.instanceId === selectedKiteId);
      if (!currentInTab) {
        setSelectedKiteId(raiasList[0]?.instanceId ?? null);
      }
    } else if (tab === 'sedas') {
      setSelectedSedaId(equippedSedaId ?? sedasList[0]?.spec.id ?? null);
    } else if (tab === 'carretilhas') {
      setSelectedGearId(inventory.equippedCarretilhaId || carretilhasList[0]?.id || null);
    } else if (tab === 'manivelas') {
      setSelectedGearId(inventory.equippedManivelaId || manivelasList[0]?.id || null);
    } else if (tab === 'linhas') {
      setSelectedGearId(inventory.equippedLinhaId || linhasList[0]?.id || null);
    } else if (tab === 'bambus') {
      setSelectedBambooId(inventory.equippedBambooId ?? bamboosList[0]?.id ?? null);
    } else if (tab === 'marimbas') {
      setSelectedMarimbaId(
        inventory.equippedMarimbaInstanceId ?? marimbasList[0]?.instanceId ?? null,
      );
    }
  };

  const totalUsed = getInventoryTotalCount(inventory);

  const activeKiteList: OwnedKiteItem[] =
    activeTab === 'pipas' ? pipasList : activeTab === 'raias' ? raiasList : [];
  const activeGearList: OwnedGearItem[] =
    activeTab === 'carretilhas'
      ? carretilhasList
      : activeTab === 'manivelas'
      ? manivelasList
      : activeTab === 'linhas'
      ? linhasList
      : [];

  const selectedKite =
    activeKiteList.find((k) => k.instanceId === selectedKiteId) ?? activeKiteList[0] ?? null;
  const selectedGear =
    activeGearList.find((g) => g.id === selectedGearId) ?? activeGearList[0] ?? null;
  const selectedSedaEntry: { spec: SedaCatalogSpec; qty: number } | null =
    sedasList.find((s) => s.spec.id === selectedSedaId) ?? sedasList[0] ?? null;
  const selectedBambooSpec: BambooPoleSpec | null =
    bamboosList.find((b) => b.id === selectedBambooId) ?? bamboosList[0] ?? null;
  const selectedMarimba: OwnedMarimbaItem | null =
    marimbasList.find((m) => m.instanceId === selectedMarimbaId) ?? marimbasList[0] ?? null;

  const slotCount = Math.max(
    18,
    Math.ceil(
      Math.max(
        activeKiteList.length,
        activeGearList.length,
        sedasList.length,
        bamboosList.length,
        marimbasList.length,
        1,
      ) / 6,
    ) * 6,
  );

  // Rabiola stock, owned styles & visualization state for currently equipped kite
  const rabiolaStockMeters = Math.max(
    0,
    inventory.rabiolaStockMeters ?? INITIAL_RABIOLA_STOCK_METERS,
  );
  const ownedRabiolaStylesList = useMemo(() => {
    const ownedSet = new Set<string>(
      inventory.ownedRabiolaStyles && inventory.ownedRabiolaStyles.length > 0
        ? inventory.ownedRabiolaStyles
        : [DEFAULT_RABIOLA_STYLE_ID],
    );
    ownedSet.add(DEFAULT_RABIOLA_STYLE_ID);
    return RABIOLA_STYLE_CATALOG.filter((style) => ownedSet.has(style.id));
  }, [inventory.ownedRabiolaStyles]);
  const activeRabiolaStyle = getRabiolaStyleSpecById(inventory.equippedRabiolaStyleId);

  const rabiolaSupported = equippedKite ? kiteHasRabiola(equippedKite.modelId) : false;
  const currentRabiolaMeters = equippedKite
    ? getClampedRabiolaMetersForStock(inventory, equippedKite)
    : 0;
  const maxAllowedRabiolaMeters = equippedKite
    ? getMaxAllowedRabiolaMeters(inventory, equippedKite)
    : 0;
  const minAllowedRabiolaMeters = equippedKite
    ? Math.min(KITE_CATALOG[equippedKite.modelId].baseRabiolaMeters, maxAllowedRabiolaMeters)
    : 0;
  const nextRabiolaMeters =
    equippedKite && rabiolaSupported && currentRabiolaMeters < maxAllowedRabiolaMeters
      ? currentRabiolaMeters + 1
      : null;
  const rabiolaSegmentCount = Math.min(20, Math.max(1, currentRabiolaMeters));
  const remainingFreeRabiolaMeters = Math.max(
    0,
    rabiolaStockMeters - (rabiolaSupported ? currentRabiolaMeters : 0),
  );

  const handleRabiolaMeterStep = (deltaMeters: number) => {
    if (!equippedKite) return;
    if (onAdjustRabiolaMeters) {
      const res = onAdjustRabiolaMeters(equippedKite.instanceId, deltaMeters);
      if (res && res.error) {
        setInvFeedback(res.error);
      } else {
        setInvFeedback(null);
      }
      return;
    }
    if (deltaMeters > 0) {
      const res = onAddRabiolaMeter(equippedKite.instanceId);
      if (res && typeof res === 'object' && 'error' in res && res.error) {
        setInvFeedback(res.error);
      } else {
        setInvFeedback(null);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Inventário"
      data-testid="inventory-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#090D14]/75 p-1.5 sm:p-5 safe-area-pad"
    >
      <div className="w-full max-w-[900px] max-h-[94dvh] rounded-2xl bg-[#161A22] border border-[#2C3340] shadow-[0_24px_64px_rgba(0,0,0,0.72)] text-white flex flex-col overflow-hidden">
        {/* Top Bar matching Reference Image 4 */}
        <header className="shrink-0 flex items-center justify-between px-3.5 sm:px-5 py-2.5 sm:py-3.5 bg-[#1A1F29] border-b border-[#262C38]">
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* White Backpack Icon */}
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M9 6V5a3 3 0 0 1 6 0v1"
                stroke="#FFFFFF"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <rect
                x="5"
                y="6"
                width="14"
                height="15"
                rx="4"
                stroke="#FFFFFF"
                strokeWidth="2.1"
                fill="none"
              />
              <rect
                x="8"
                y="12"
                width="8"
                height="6"
                rx="1.5"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                fill="none"
              />
              <line x1="12" y1="12" x2="12" y2="14.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white">
              Inventário
            </h2>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="px-2.5 sm:px-3 py-1 rounded-lg bg-[#0E1E24] border border-[#22C55E]/60 text-xs font-black text-[#4ADE80] tabular-nums">
              R$ {inventory.coins}
            </div>
            <button
              type="button"
              aria-label="Fechar inventário"
              data-testid="inventory-close-btn"
              onClick={onClose}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#DC2626] hover:bg-[#EF4444] border border-[#F87171]/50 text-white flex items-center justify-center shadow cursor-pointer touch-manipulation"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            </button>
          </div>
        </header>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Categorias do inventário"
          className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar px-3.5 sm:px-5 pt-2 sm:pt-3.5 pb-2 bg-[#161A22]"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`inv-tab-${tab.id}`}
                onClick={() => handleSelectTab(tab.id)}
                className={`relative shrink-0 lg:flex-1 flex items-center justify-center gap-1.5 h-9 sm:h-11 px-2.5 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap touch-manipulation ${
                  active
                    ? 'bg-gradient-to-b from-[#0A84FF] to-[#0066E6] border-[#38BDF8]/60 text-white shadow-[0_4px_14px_rgba(10,132,255,0.35)]'
                    : 'bg-[#1D222D] hover:bg-[#252B38] border-[#2C3340] text-[#E2E8F0]'
                }`}
              >
                <span className="shrink-0">{renderTabIcon(tab.id)}</span>
                <span>{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-3 right-3 h-[3px] rounded-full bg-[#38BDF8]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Main Content Panel */}
        <div className="flex-1 min-h-0 overflow-y-auto shop-catalog-scroll px-3.5 sm:px-5 py-2 sm:py-3 space-y-2.5 sm:space-y-3">
          {activeTab !== 'rabiolas' ? (
            <>
              {/* 6-Column Slot Grid matching Reference Image 4 */}
              <div className="rounded-xl bg-[#11141B] border border-[#232833] p-2.5 sm:p-3">
                <div className="grid grid-cols-3 min-[540px]:grid-cols-6 gap-2 sm:gap-2.5 max-h-[175px] sm:max-h-[280px] overflow-y-auto shop-catalog-scroll pr-1">
                  {Array.from({ length: slotCount }).map((_, idx) => {
                    if (activeTab === 'pipas' || activeTab === 'raias') {
                      const item = activeKiteList[idx];
                      if (!item) {
                        return (
                          <div
                            key={`empty-${idx}`}
                            aria-hidden="true"
                            className="aspect-square rounded-xl bg-[#181C24] border border-[#252B37]"
                          />
                        );
                      }
                      const isEquipped = inventory.equippedKiteInstanceId === item.instanceId;
                      const isSelected = selectedKite?.instanceId === item.instanceId;
                      return (
                        <button
                          key={item.instanceId}
                          type="button"
                          data-testid={`inv-item-${item.instanceId}`}
                          aria-label={`${item.name}${isEquipped ? ' (Equipada)' : ''}`}
                          onClick={() => setSelectedKiteId(item.instanceId)}
                          className={`relative aspect-square rounded-xl p-1.5 flex flex-col items-center justify-between border transition cursor-pointer overflow-hidden ${
                            isSelected
                              ? 'bg-[#1C2638] border-[#0A84FF] ring-2 ring-[#38BDF8]/60'
                              : 'bg-[#1A1F29] hover:bg-[#222835] border-[#2E3544]'
                          }`}
                        >
                          {isEquipped && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#22C55E] text-[#052E16] text-[9px] font-black uppercase leading-none z-10">
                              Equipada
                            </span>
                          )}
                          <KiteThumbnail
                            modelId={item.modelId}
                            customization={item.customization}
                            alt={item.name}
                            className="w-14 h-14 object-contain mt-1 pointer-events-none"
                          />
                          <span className="w-full text-[10px] font-bold text-[#E2E8F0] truncate text-center leading-tight">
                            {item.name}
                          </span>
                        </button>
                      );
                    }

                    if (activeTab === 'sedas') {
                      const entry = sedasList[idx];
                      if (!entry) {
                        return (
                          <div
                            key={`empty-seda-${idx}`}
                            aria-hidden="true"
                            className="aspect-square rounded-xl bg-[#181C24] border border-[#252B37]"
                          />
                        );
                      }
                      const isSelected = selectedSedaEntry?.spec.id === entry.spec.id;
                      const isEquippedOnActive = equippedSedaId === entry.spec.id;
                      const previewCfg: KiteCustomizationConfig = {
                        ...createDefaultCustomizationForModel(equippedKite?.modelId ?? 'peixinho'),
                        useClassicSilk: false,
                        silkPatternId: entry.spec.id,
                        silkBaseColor: entry.spec.baseColor,
                        shapes: entry.spec.shapes ? [...entry.spec.shapes] : [],
                      };
                      return (
                        <button
                          key={entry.spec.id}
                          type="button"
                          data-testid={`inv-seda-${entry.spec.id}`}
                          onClick={() => setSelectedSedaId(entry.spec.id)}
                          className={`relative aspect-square rounded-xl p-1.5 flex flex-col items-center justify-between border transition cursor-pointer overflow-hidden ${
                            isSelected
                              ? 'bg-[#1C2638] border-[#0A84FF] ring-2 ring-[#38BDF8]/60'
                              : 'bg-[#1A1F29] hover:bg-[#222835] border-[#2E3544]'
                          }`}
                        >
                          {isEquippedOnActive && (
                            <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-[#22C55E] text-[#052E16] text-[8px] font-black uppercase leading-none">
                              Em uso
                            </span>
                          )}
                          <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#0F172A] border border-[#38BDF8]/60 text-[#38BDF8] text-[9px] font-black tabular-nums leading-none">
                            x{entry.qty}
                          </span>
                          {entry.spec.imageUrl ? (
                            <img
                              src={entry.spec.imageUrl}
                              alt={entry.spec.name}
                              className="w-12 h-12 object-cover mt-1 rounded pointer-events-none"
                            />
                          ) : (
                            <KiteThumbnail
                              modelId={equippedKite?.modelId ?? 'peixinho'}
                              customization={previewCfg}
                              alt={entry.spec.name}
                              className="w-12 h-12 object-contain mt-1 pointer-events-none"
                            />
                          )}
                          <span className="w-full text-[10px] font-bold text-[#E2E8F0] truncate text-center leading-tight">
                            {entry.spec.name}
                          </span>
                        </button>
                      );
                    }

                    if (activeTab === 'bambus') {
                      const spec = bamboosList[idx];
                      if (!spec) {
                        return (
                          <div
                            key={`empty-bamboo-${idx}`}
                            aria-hidden="true"
                            className="aspect-square rounded-xl bg-[#181C24] border border-[#252B37]"
                          />
                        );
                      }
                      const isEquipped = inventory.equippedBambooId === spec.id;
                      const isSelected = selectedBambooSpec?.id === spec.id;
                      return (
                        <button
                          key={spec.id}
                          type="button"
                          data-testid={`inv-bamboo-${spec.id}`}
                          onClick={() => setSelectedBambooId(spec.id)}
                          className={`relative aspect-square rounded-xl p-1.5 flex flex-col items-center justify-between border transition cursor-pointer overflow-hidden ${
                            isSelected
                              ? 'bg-[#1C2638] border-[#84CC16] ring-2 ring-[#A3E635]/60'
                              : 'bg-[#1A1F29] hover:bg-[#222835] border-[#2E3544]'
                          }`}
                        >
                          {isEquipped && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#22C55E] text-[#052E16] text-[9px] font-black uppercase leading-none">
                              Na Mão
                            </span>
                          )}
                          <div className="mt-3 w-12 h-2 rounded-full border border-white/20" style={{ backgroundColor: spec.colorHex }} />
                          <div className="text-[11px] font-black text-[#D9F99D] tabular-nums">
                            {spec.lengthMeters.toFixed(1)}m
                          </div>
                          <span className="w-full text-[10px] font-bold text-[#E2E8F0] truncate text-center leading-tight">
                            {spec.shortLabel}
                          </span>
                        </button>
                      );
                    }

                    if (activeTab === 'marimbas') {
                      const item = marimbasList[idx];
                      if (!item) {
                        return (
                          <div
                            key={`empty-marimba-${idx}`}
                            aria-hidden="true"
                            className="aspect-square rounded-xl bg-[#181C24] border border-[#252B37]"
                          />
                        );
                      }
                      const mSpec = getMarimbaSpecById(item.specId);
                      const cSpec = getMarimbaColorById(item.colorId);
                      const isEquipped = inventory.equippedMarimbaInstanceId === item.instanceId;
                      const isSelected = selectedMarimba?.instanceId === item.instanceId;
                      return (
                        <button
                          key={item.instanceId}
                          type="button"
                          data-testid={`inv-marimba-${item.instanceId}`}
                          aria-label={`${item.name} ${cSpec.name}${isEquipped ? ' (Equipada)' : ''}`}
                          onClick={() => setSelectedMarimbaId(item.instanceId)}
                          className={`relative aspect-square rounded-xl p-1.5 flex flex-col items-center justify-between border transition cursor-pointer overflow-hidden ${
                            isSelected
                              ? 'bg-[#1C2638] border-[#38BDF8] ring-2 ring-[#38BDF8]/60'
                              : 'bg-[#1A1F29] hover:bg-[#222835] border-[#2E3544]'
                          }`}
                        >
                          {isEquipped && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#22C55E] text-[#052E16] text-[9px] font-black uppercase leading-none">
                              Na Mão
                            </span>
                          )}
                          <span
                            className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full border border-white/60"
                            style={{ background: cSpec.swatchCss }}
                            title={`Nylon ${cSpec.name}`}
                          />
                          <svg
                            viewBox="0 0 64 64"
                            className="w-11 h-11 mt-2 pointer-events-none"
                            aria-hidden="true"
                          >
                            <rect x="14" y="12" width="24" height="40" rx="5" fill="#94A3B8" stroke="#E2E8F0" strokeWidth="2" />
                            <rect
                              x="14"
                              y="18"
                              width="24"
                              height="28"
                              fill={cSpec.cssHex}
                            />
                            <path
                              d="M38 30 C48 30, 50 40, 52 46"
                              stroke={cSpec.cssHex}
                              strokeWidth="2.2"
                              fill="none"
                            />
                            <circle cx="52" cy="48" r="5" fill="#1F2937" stroke="#F8FAFC" strokeWidth="1.5" />
                          </svg>
                          <span className="w-full text-[10px] font-bold text-[#E2E8F0] truncate text-center leading-tight">
                            {mSpec?.name ?? item.name} · {cSpec.name}
                          </span>
                        </button>
                      );
                    }

                    // Carretilhas / Linhas
                    const gear = activeGearList[idx];
                    if (!gear) {
                      return (
                        <div
                          key={`empty-gear-${idx}`}
                          aria-hidden="true"
                          className="aspect-square rounded-xl bg-[#181C24] border border-[#252B37]"
                        />
                      );
                    }
                    const isEquipped =
                      gear.category === 'carretilhas'
                        ? inventory.equippedCarretilhaId === gear.id
                        : gear.category === 'manivelas'
                        ? inventory.equippedManivelaId === gear.id
                        : inventory.equippedLinhaId === gear.id;
                    const isSelected = selectedGear?.id === gear.id;
                    return (
                      <button
                        key={gear.id}
                        type="button"
                        data-testid={`inv-gear-${gear.id}`}
                        aria-label={`${gear.name}${isEquipped ? ' (Equipada)' : ''}`}
                        onClick={() => setSelectedGearId(gear.id)}
                        className={`relative aspect-square rounded-xl p-1.5 flex flex-col items-center justify-between border transition cursor-pointer overflow-hidden ${
                          isSelected
                            ? 'bg-[#1C2638] border-[#0A84FF] ring-2 ring-[#38BDF8]/60'
                            : 'bg-[#1A1F29] hover:bg-[#222835] border-[#2E3544]'
                        }`}
                      >
                        {isEquipped && (
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#22C55E] text-[#052E16] text-[9px] font-black uppercase leading-none">
                            Em uso
                          </span>
                        )}
                        {gear.category === 'linhas' ? (
                          (() => {
                            const lSpec = getLineTypeSpec(gear.id);
                            const remM = getLineRemainingStockMeters(inventory, lSpec.id);
                            return (
                              <>
                                <span
                                  className={`absolute top-1 right-1 px-1 py-0.5 rounded text-[8px] font-black tabular-nums leading-none ${
                                    remM <= 2
                                      ? 'bg-[#EF4444]/90 text-white'
                                      : 'bg-[#0F172A]/85 text-[#BAE6FD]'
                                  }`}
                                >
                                  {remM.toFixed(0)}m
                                </span>
                                <svg
                                  viewBox="0 0 64 64"
                                  className="w-12 h-12 mt-2 rounded pointer-events-none"
                                  aria-label={gear.name}
                                >
                                  <rect x="4" y="8" width="56" height="48" rx="10" fill="#0B1320" />
                                  <rect x="14" y="12" width="36" height="6" rx="2.5" fill="#cbd5e1" />
                                  <rect
                                    x="16"
                                    y="18"
                                    width="32"
                                    height="28"
                                    rx="4"
                                    fill={`#${lSpec.colorHex.toString(16).padStart(6, '0')}`}
                                  />
                                  <path
                                    d="M16 23 H48 M16 29 H48 M16 35 H48 M16 41 H48"
                                    stroke="rgba(255,255,255,0.32)"
                                    strokeWidth="1.4"
                                  />
                                  <rect x="14" y="46" width="36" height="6" rx="2.5" fill="#94a3b8" />
                                  <circle cx="32" cy="15" r="2.2" fill="#0f172a" />
                                </svg>
                              </>
                            );
                          })()
                        ) : (
                          <img
                            src={gear.imageUrl}
                            alt={gear.name}
                            className="w-12 h-12 object-contain mt-2 rounded pointer-events-none"
                          />
                        )}
                        <span className="w-full text-[10px] font-bold text-[#E2E8F0] truncate text-center leading-tight">
                          {gear.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Item Action Bar */}
              {(activeTab === 'pipas' || activeTab === 'raias') && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1B202B] border border-[#2C3340]">
                  {selectedKite ? (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <KiteThumbnail
                          modelId={selectedKite.modelId}
                          customization={selectedKite.customization}
                          alt={selectedKite.name}
                          className="w-12 h-12 rounded-lg bg-[#11141B] p-1 object-contain border border-[#2C3340]"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-white truncate">
                            {selectedKite.name}
                          </div>
                          <div className="text-xs text-[#94A3B8]">
                            {kiteHasRabiola(selectedKite.modelId)
                              ? `Com rabiola · ${getEffectiveRabiolaMeters(selectedKite)}m`
                              : 'Sem rabiola · Modelo liso de combate'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {inventory.equippedKiteInstanceId === selectedKite.instanceId ? (
                          <button
                            type="button"
                            data-testid="inv-unequip-btn"
                            onClick={onUnequipKite}
                            className="px-4 py-2 rounded-lg bg-[#334155] hover:bg-[#475569] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                          >
                            Desequipar
                          </button>
                        ) : !isKiteModelAllowedInMap(selectedKite.modelId, activeMapId) ? (
                          <button
                            type="button"
                            data-testid="inv-equip-btn"
                            disabled
                            title="No Canavial de Canas só são permitidas pipas comuns (Pipão)"
                            className="px-4 py-2 rounded-lg bg-[#1E293B] text-[#94A3B8] text-xs font-black uppercase tracking-wider cursor-not-allowed"
                          >
                            Bloqueada no Canavial
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid="inv-equip-btn"
                            onClick={() => onEquipKite(selectedKite.instanceId)}
                            className="px-5 py-2 rounded-lg bg-[#0A84FF] hover:bg-[#38BDF8] hover:text-[#082F49] text-white text-xs font-black uppercase tracking-wider shadow cursor-pointer"
                          >
                            Equipar
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[#94A3B8]">
                      {activeTab === 'raias'
                        ? 'Você ainda não possui nenhuma Raia. Visite a Loja do Seu Zé para comprar Raia Verde ou Raia Veloster!'
                        : 'Nenhuma pipa encontrada nesta aba.'}
                    </div>
                  )}
                </div>
              )}

              {(activeTab === 'carretilhas' || activeTab === 'manivelas' || activeTab === 'linhas') && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1B202B] border border-[#2C3340]">
                  {selectedGear ? (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        {selectedGear.category === 'linhas' ? (
                          (() => {
                            const lSpec = getLineTypeSpec(selectedGear.id);
                            return (
                              <svg
                                viewBox="0 0 64 64"
                                className="w-12 h-12 rounded-lg bg-[#11141B] p-1 border border-[#2C3340] shrink-0"
                                aria-label={selectedGear.name}
                              >
                                <rect x="14" y="10" width="36" height="6" rx="2.5" fill="#cbd5e1" />
                                <rect
                                  x="16"
                                  y="16"
                                  width="32"
                                  height="32"
                                  rx="4"
                                  fill={`#${lSpec.colorHex.toString(16).padStart(6, '0')}`}
                                />
                                <path
                                  d="M16 22 H48 M16 29 H48 M16 36 H48 M16 43 H48"
                                  stroke="rgba(255,255,255,0.32)"
                                  strokeWidth="1.4"
                                />
                                <rect x="14" y="48" width="36" height="6" rx="2.5" fill="#94a3b8" />
                                <circle cx="32" cy="13" r="2.2" fill="#0f172a" />
                              </svg>
                            );
                          })()
                        ) : (
                          <img
                            src={selectedGear.imageUrl}
                            alt={selectedGear.name}
                            className="w-12 h-12 rounded-lg bg-[#11141B] p-1 object-contain border border-[#2C3340]"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-white truncate">
                            {selectedGear.name}
                          </div>
                          <div className="text-xs text-[#94A3B8]">
                            {selectedGear.category === 'manivelas'
                              ? (() => {
                                  const spec = getManivelaShopSpecById(selectedGear.id);
                                  return spec
                                    ? `Recolhimento +${Math.round((spec.reelSpeedMultiplier - 1) * 100)}% · Puxão +${Math.round((spec.pullResponseMultiplier - 1) * 100)}%`
                                    : selectedGear.subtitle;
                                })()
                              : selectedGear.category === 'linhas'
                              ? (() => {
                                  const lSpec = getLineTypeSpec(selectedGear.id);
                                  const remM = getLineRemainingStockMeters(inventory, lSpec.id);
                                  return `${lSpec.tierLabel} · ${lSpec.thicknessMm.toFixed(2)}mm · ${'★'.repeat(lSpec.resistanceStars)} · Corte ${lSpec.cutPower.toFixed(2)}x · Restam ${remM.toFixed(1)}m / ${lSpec.maxLineMeters}m`;
                                })()
                              : selectedGear.subtitle}
                          </div>
                        </div>
                      </div>
                      {(selectedGear.category === 'carretilhas' &&
                        inventory.equippedCarretilhaId === selectedGear.id) ||
                      (selectedGear.category === 'manivelas' &&
                        inventory.equippedManivelaId === selectedGear.id) ? (
                        <button
                          type="button"
                          data-testid="inv-unequip-gear-btn"
                          onClick={() => {
                            if (selectedGear.category === 'manivelas') {
                              onUnequipManivela?.();
                            } else {
                              onUnequipCarretilha?.();
                            }
                          }}
                          className="px-4 py-2 rounded-lg bg-[#334155] hover:bg-[#475569] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                          Desequipar
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="inv-equip-gear-btn"
                          onClick={() => onEquipGear(selectedGear.id)}
                          className="px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-[#4ADE80] text-[#052E16] text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                          {selectedGear.category === 'linhas' &&
                          inventory.equippedLinhaId === selectedGear.id
                            ? 'Em Uso'
                            : 'Equipar'}
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="text-xs text-[#94A3B8]">
                      Você ainda não possui nenhuma Manivela. Visite a Loja do Seu Zé (aba Manivelas)!
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'sedas' && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1B202B] border border-[#2C3340]">
                  {selectedSedaEntry ? (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        {selectedSedaEntry.spec.imageUrl ? (
                          <img
                            src={selectedSedaEntry.spec.imageUrl}
                            alt={selectedSedaEntry.spec.name}
                            className="w-12 h-12 rounded-lg bg-[#11141B] p-1 object-cover border border-[#2C3340]"
                          />
                        ) : (
                          <KiteThumbnail
                            modelId={equippedKite?.modelId ?? 'peixinho'}
                            customization={{
                              ...createDefaultCustomizationForModel(equippedKite?.modelId ?? 'peixinho'),
                              useClassicSilk: false,
                              silkPatternId: selectedSedaEntry.spec.id,
                              silkBaseColor: selectedSedaEntry.spec.baseColor,
                              shapes: selectedSedaEntry.spec.shapes
                                ? [...selectedSedaEntry.spec.shapes]
                                : [],
                            }}
                            alt={selectedSedaEntry.spec.name}
                            className="w-12 h-12 rounded-lg bg-[#11141B] p-1 object-contain border border-[#2C3340]"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-white truncate">
                            {selectedSedaEntry.spec.name} ({selectedSedaEntry.qty}x)
                            {selectedSedaEntry.spec.isLuminous ? ' · Luminosa' : ''}
                          </div>
                          <div className="text-xs text-[#94A3B8]">
                            {invFeedback ??
                              (equippedKite
                                ? equippedSedaId === selectedSedaEntry.spec.id
                                  ? `Equipada atualmente em ${equippedKite.name}`
                                  : `Pronta para aplicar em ${equippedKite.name}`
                                : 'Equipe uma pipa para aplicar esta seda')}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {equippedKite && equippedSedaId === selectedSedaEntry.spec.id && onUnequipSedaFromKite && (
                          <button
                            type="button"
                            data-testid="inv-unequip-seda-btn"
                            onClick={() => {
                              const res = onUnequipSedaFromKite(equippedKite.instanceId);
                              if (res.applied) {
                                setInvFeedback(
                                  `${selectedSedaEntry.spec.name} desequipada e devolvida ao inventário!`,
                                );
                              }
                            }}
                            className="px-4 py-2 rounded-lg bg-[#334155] hover:bg-[#475569] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                          >
                            Desequipar Seda
                          </button>
                        )}
                        {equippedKite &&
                          onApplySedaToKite &&
                          equippedSedaId !== selectedSedaEntry.spec.id &&
                          selectedSedaEntry.qty > 0 && (
                            <button
                              type="button"
                              data-testid="inv-apply-seda-btn"
                              onClick={() => {
                                const res = onApplySedaToKite(
                                  equippedKite.instanceId,
                                  selectedSedaEntry.spec.id,
                                );
                                if (res.applied) {
                                  setInvFeedback(
                                    `${getSedaSpecById(selectedSedaEntry.spec.id)?.name ?? 'Seda'} aplicada em ${equippedKite.name}!`,
                                  );
                                }
                              }}
                              className="px-4 py-2 rounded-lg bg-[#0A84FF] hover:bg-[#38BDF8] hover:text-[#082F49] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                            >
                              Aplicar na Pipa Equipada
                            </button>
                          )}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[#94A3B8]">
                      Você ainda não possui sedas compradas. Visite a Loja do Seu Zé (aba Sedas)!
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'bambus' && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1B202B] border border-[#2C3340]">
                  {selectedBambooSpec ? (
                    <>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white truncate">
                          {selectedBambooSpec.name} · {selectedBambooSpec.tierLabel}
                        </div>
                        <div className="text-xs text-[#A3E635]">
                          Alcance máximo {selectedBambooSpec.reachMeters.toFixed(1)}m · Use [F] ou Clique na Mata para derrubar pipas nas árvores
                        </div>
                      </div>
                      {onEquipBamboo && (
                        <button
                          type="button"
                          onClick={() =>
                            onEquipBamboo(
                              inventory.equippedBambooId === selectedBambooSpec.id
                                ? null
                                : selectedBambooSpec.id,
                            )
                          }
                          className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider cursor-pointer ${
                            inventory.equippedBambooId === selectedBambooSpec.id
                              ? 'bg-[#334155] hover:bg-[#475569] text-white'
                              : 'bg-[#84CC16] hover:bg-[#A3E635] text-[#0F172A]'
                          }`}
                        >
                          {inventory.equippedBambooId === selectedBambooSpec.id
                            ? 'Guardar Bambu'
                            : 'Equipar na Mão'}
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="text-xs text-[#94A3B8]">
                      Nenhum bambu comprado ainda. Visite a Barraca de Bambu no Festival de Pipas ([G])!
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'marimbas' && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1B202B] border border-[#2C3340]">
                  {selectedMarimba ? (
                    (() => {
                      const mSpec = getMarimbaSpecById(selectedMarimba.specId);
                      const cSpec = getMarimbaColorById(selectedMarimba.colorId);
                      const isEquipped =
                        inventory.equippedMarimbaInstanceId === selectedMarimba.instanceId;
                      return (
                        <>
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-9 h-9 rounded-lg border border-white/30 shrink-0"
                              style={{ background: cSpec.swatchCss }}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-extrabold text-white truncate">
                                {mSpec?.name ?? selectedMarimba.name} · Nylon {cSpec.name}
                              </div>
                              <div className="text-xs text-[#7DD3FC]">
                                {mSpec
                                  ? `${mSpec.tierLabel} · Alcance ${mSpec.maxRangeMeters}m · ${mSpec.nylonThicknessMm.toFixed(2)}mm · ${mSpec.weightMaterialLabel} · Segure [H] ou Clique para lançar`
                                  : selectedMarimba.subtitle}
                              </div>
                            </div>
                          </div>
                          {(onEquipMarimba || onUnequipMarimba) && (
                            <button
                              type="button"
                              data-testid="inv-marimba-equip-btn"
                              onClick={() => {
                                if (isEquipped) {
                                  onUnequipMarimba?.();
                                } else {
                                  onEquipMarimba?.(selectedMarimba.instanceId);
                                }
                              }}
                              className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider cursor-pointer ${
                                isEquipped
                                  ? 'bg-[#334155] hover:bg-[#475569] text-white'
                                  : 'bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#082F49]'
                              }`}
                            >
                              {isEquipped ? 'Guardar Marimba' : 'Equipar na Mão'}
                            </button>
                          )}
                        </>
                      );
                    })()
                  ) : (
                    <div className="text-xs text-[#94A3B8]">
                      Nenhuma marimba comprada ainda. Visite a Loja do Seu Zé na aba Marimbas!
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* 5. RABIOLAS TAB — Cumulative Stock, Owned Colors/Combinations & Kite Rabiola Length */
            <div
              data-testid="panel-rabiolas"
              className="rounded-xl bg-[#11141B] border border-[#232833] p-3 space-y-2.5"
            >
              {/* Always-visible Stock + Owned Colors/Combinations Panel */}
              <div
                data-testid="inv-rabiola-stock-section"
                className="rounded-xl bg-[#161B26] border border-[#2C3340] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <div className="text-sm font-extrabold text-white">
                      Estoque de Rabiola &amp; Cores Disponíveis
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      As compras feitas na Loja do Seu Zé somam ao estoque existente e liberam novas cores para equipar.
                    </div>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <div className="px-3 py-1.5 rounded-lg bg-[#0F172A] border border-[#38BDF8]/50 text-center">
                      <div className="text-[10px] uppercase tracking-wider text-[#7DD3FC]">
                        Estoque total
                      </div>
                      <div
                        data-testid="inv-rabiola-stock"
                        className="text-sm font-black text-white"
                      >
                        {rabiolaStockMeters}m
                      </div>
                    </div>
                    <div className="px-3 py-1.5 rounded-lg bg-[#0F172A] border border-[#2C3340] text-center">
                      <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                        Em uso
                      </div>
                      <div className="text-sm font-black text-[#4ADE80]">
                        {rabiolaSupported ? currentRabiolaMeters : 0}m
                      </div>
                    </div>
                    <div className="px-3 py-1.5 rounded-lg bg-[#0F172A] border border-[#2C3340] text-center">
                      <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                        Disponível
                      </div>
                      <div className="text-sm font-black text-[#FACC15]">
                        {remainingFreeRabiolaMeters}m
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#CBD5E1]">
                    <span>
                      Cores e combinações adquiridas ({ownedRabiolaStylesList.length})
                    </span>
                    <span className="text-[#38BDF8]">
                      Equipada: {activeRabiolaStyle.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ownedRabiolaStylesList.map((style) => {
                      const isActive = activeRabiolaStyle.id === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          data-testid={`inv-rabiola-style-${style.id}`}
                          aria-pressed={isActive}
                          onClick={() => {
                            onEquipRabiolaStyle?.(style.id);
                            setInvFeedback(`Rabiola "${style.name}" equipada!`);
                          }}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                            isActive
                              ? 'bg-[#0A84FF]/25 border-[#38BDF8] text-white ring-1 ring-[#38BDF8]/50'
                              : 'bg-[#1D222D] hover:bg-[#252C3A] border-[#2E3646] text-[#CBD5E1]'
                          }`}
                        >
                          <span className="flex items-center rounded overflow-hidden border border-white/25 w-6 h-3 shrink-0">
                            {style.palette.slice(0, 4).map((hex, cIdx) => (
                              <span
                                key={`${style.id}-sw-${cIdx}`}
                                className="flex-1 h-full"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                          <span>{style.name}</span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-[#22C55E] text-[#052E16] text-[9px] font-black uppercase leading-none">
                              Em uso
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {!equippedKite ? (
                <div className="flex flex-col items-center justify-center text-center py-6 space-y-3 rounded-xl bg-[#161A22] border border-[#242A36]">
                  <div className="text-sm font-bold text-[#E2E8F0]">
                    Nenhuma pipa equipada no momento.
                  </div>
                  <p className="text-xs text-[#94A3B8] max-w-md">
                    Equipe uma pipa na aba Pipas primeiro para visualizar e ajustar o tamanho da rabiola usando seu estoque de {rabiolaStockMeters}m.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('pipas')}
                    className="px-4 py-2 rounded-lg bg-[#0A84FF] hover:bg-[#38BDF8] hover:text-[#082F49] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                  >
                    Ir para Pipas
                  </button>
                </div>
              ) : !rabiolaSupported ? (
                /* Rule: Raia has NO rabiola and NO rabiola options appear for it */
                <div
                  data-testid="raia-no-rabiola-notice"
                  className="flex flex-col items-center justify-center text-center py-6 space-y-2 rounded-xl bg-[#161A22] border border-[#242A36]"
                >
                  <KiteThumbnail
                    modelId={equippedKite.modelId}
                    customization={equippedKite.customization}
                    alt={equippedKite.name}
                    className="w-16 h-16 object-contain mb-1"
                  />
                  <div className="text-base font-extrabold text-white">
                    {equippedKite.name} não possui rabiola
                  </div>
                  <p className="text-xs text-[#94A3B8] max-w-md">
                    A Raia voa limpa sem rabiola e não aceita opções de rabiola.
                  </p>
                </div>
              ) : (
                /* Supported kites (Peixinho, Flechinha, Tradicional): Interactive Rabiola Length + Palette Preview */
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <KiteThumbnail
                        modelId={equippedKite.modelId}
                        customization={equippedKite.customization}
                        alt={equippedKite.name}
                        className="w-12 h-12 rounded-lg bg-[#1A1F29] p-1 object-contain border border-[#2C3340]"
                      />
                      <div>
                        <div className="text-sm font-extrabold text-white">
                          Rabiola de {equippedKite.name} · {activeRabiolaStyle.name}
                        </div>
                        <div className="text-xs text-[#94A3B8]">
                          Ajuste a metragem respeitando o seu estoque ({rabiolaStockMeters}m disponíveis)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 tabular-nums">
                      <div className="px-3 py-1.5 rounded-lg bg-[#1A1F29] border border-[#2C3340] text-center">
                        <div className="text-[10px] uppercase tracking-wider text-[#94A3B8]">
                          Tamanho atual
                        </div>
                        <div
                          data-testid="rabiola-current-length"
                          className="text-base font-black text-white"
                        >
                          {currentRabiolaMeters}m
                        </div>
                      </div>
                      <div className="px-3 py-1.5 rounded-lg bg-[#1A1F29] border border-[#0A84FF]/60 text-center">
                        <div className="text-[10px] uppercase tracking-wider text-[#7DD3FC]">
                          Após aumentar
                        </div>
                        <div
                          data-testid="rabiola-next-length"
                          className="text-base font-black text-[#38BDF8]"
                        >
                          {nextRabiolaMeters !== null ? `${nextRabiolaMeters}m` : 'Máx'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {equippedKite.remainingRabiolaMeters !== undefined &&
                    equippedKite.remainingRabiolaMeters !== null && (
                      <div
                        data-testid="rabiola-cut-warning"
                        className="px-3 py-2 rounded-lg bg-[#451A03]/80 border border-[#F59E0B]/70 text-xs text-[#FDE68A] font-semibold"
                      >
                        {rabiolaStockMeters <= 0
                          ? `Rabiola cortada (restam ${currentRabiolaMeters}m) e estoque vazio. Compre uma nova rabiola na Loja!`
                          : `Rabiola cortada! Restam ${currentRabiolaMeters}m. Use os controles abaixo para equipar uma nova rabiola do estoque (${rabiolaStockMeters}m disponíveis).`}
                      </div>
                    )}

                  {/* Quick Meter Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#161B26] border border-[#2C3340]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="rabiola-sub-5-btn"
                        disabled={currentRabiolaMeters <= minAllowedRabiolaMeters}
                        onClick={() => handleRabiolaMeterStep(-5)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1E2534] hover:bg-[#2A3347] disabled:opacity-40 disabled:cursor-not-allowed border border-[#334155] text-xs font-black text-white cursor-pointer"
                      >
                        -5m
                      </button>
                      <button
                        type="button"
                        data-testid="rabiola-sub-1-btn"
                        disabled={currentRabiolaMeters <= minAllowedRabiolaMeters}
                        onClick={() => handleRabiolaMeterStep(-1)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1E2534] hover:bg-[#2A3347] disabled:opacity-40 disabled:cursor-not-allowed border border-[#334155] text-xs font-black text-white cursor-pointer"
                      >
                        -1m
                      </button>
                      <button
                        type="button"
                        data-testid="rabiola-add-1-btn"
                        disabled={nextRabiolaMeters === null}
                        onClick={() => handleRabiolaMeterStep(1)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#38BDF8] hover:text-[#082F49] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-black text-white cursor-pointer"
                      >
                        +1m
                      </button>
                      <button
                        type="button"
                        data-testid="rabiola-add-5-btn"
                        disabled={nextRabiolaMeters === null}
                        onClick={() => handleRabiolaMeterStep(5)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#38BDF8] hover:text-[#082F49] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-black text-white cursor-pointer"
                      >
                        +5m
                      </button>
                    </div>
                    <div className="text-[11px] font-semibold text-[#94A3B8]">
                      {invFeedback ? (
                        <span className="text-[#FACC15]">{invFeedback}</span>
                      ) : nextRabiolaMeters === null && currentRabiolaMeters >= rabiolaStockMeters ? (
                        <span className="text-[#FBBF24]">
                          Limite do estoque ({rabiolaStockMeters}m) atingido · Compre mais na Loja!
                        </span>
                      ) : (
                        <span>
                          Mín {minAllowedRabiolaMeters}m · Máx permitido {maxAllowedRabiolaMeters}m
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Visual Two-Part Representation of the Entire Rabiola */}
                  <div className="p-3 rounded-xl bg-[#181C24] border border-[#2C3340] space-y-1.5 overflow-x-auto">
                    <div className="flex items-center justify-between text-[11px] text-[#CBD5E1] font-semibold">
                      <span>
                        Parte clara: rabiola equipada ({currentRabiolaMeters}m · {activeRabiolaStyle.name})
                      </span>
                      {nextRabiolaMeters !== null ? (
                        <span className="text-[#7DD3FC]">
                          Parte transparente: clique para +1m
                        </span>
                      ) : (
                        <span className="text-[#FBBF24]">
                          {currentRabiolaMeters >= rabiolaStockMeters
                            ? 'Sem estoque extra disponível'
                            : 'Limite máximo da pipa (100m)'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 min-h-[52px] py-1">
                      {/* Kite tail anchor dot */}
                      <div
                        className="shrink-0 w-3.5 h-3.5 rounded-full bg-[#38BDF8] border-2 border-white"
                        title="Ponto da pipa"
                      />

                      {/* Part 1 (Bright/Clear): Current equipped length */}
                      <div
                        data-testid="rabiola-bright-part"
                        className="flex items-center rounded-lg bg-[#1E293B] border border-[#E2E8F0]/60 px-2 py-2.5 gap-1.5 shadow-inner"
                      >
                        {Array.from({ length: rabiolaSegmentCount }).map((_, idx) => {
                          const fillColor =
                            activeRabiolaStyle.palette[idx % activeRabiolaStyle.palette.length];
                          const strokeColor =
                            fillColor.toLowerCase() === '#0b0d11' ||
                            fillColor.toLowerCase() === '#0f172a' ||
                            fillColor.toLowerCase() === '#171b22'
                              ? '#E2E8F0'
                              : '#0F172A';
                          return (
                            <div
                              key={`seg-bright-${idx}`}
                              className="flex items-center gap-1 shrink-0"
                            >
                              <div className="w-3.5 h-[2px] bg-white rounded-full" />
                              <svg
                                width="16"
                                height="22"
                                viewBox="0 0 16 22"
                                aria-hidden="true"
                                className="shrink-0"
                              >
                                <polygon
                                  points="1,3 15,8 1,19 15,14"
                                  fill={fillColor}
                                  stroke={strokeColor}
                                  strokeWidth="1.2"
                                />
                              </svg>
                            </div>
                          );
                        })}
                        <span className="ml-1.5 text-xs font-black text-white tabular-nums whitespace-nowrap">
                          {currentRabiolaMeters}m
                        </span>
                      </div>

                      {/* Part 2 (Faded/Transparent Clickable): Next +1m upgrade */}
                      {nextRabiolaMeters !== null && (
                        <button
                          type="button"
                          data-testid="rabiola-add-meter-btn"
                          aria-label={`Aumentar rabiola em +1m (para ${nextRabiolaMeters}m)`}
                          onClick={() => handleRabiolaMeterStep(1)}
                          className="flex items-center gap-1.5 px-3 py-2.5 rounded-lg border-2 border-dashed border-[#38BDF8]/65 bg-[#0A84FF]/15 opacity-45 hover:opacity-85 hover:bg-[#0A84FF]/30 transition cursor-pointer shrink-0"
                        >
                          <div className="w-4 h-[2px] bg-white/75 rounded-full" />
                          <svg
                            width="16"
                            height="22"
                            viewBox="0 0 16 22"
                            aria-hidden="true"
                            className="shrink-0"
                          >
                            <polygon
                              points="1,3 15,8 1,19 15,14"
                              fill={
                                activeRabiolaStyle.palette[
                                  rabiolaSegmentCount % activeRabiolaStyle.palette.length
                                ]
                              }
                              stroke="#93C5FD"
                              strokeWidth="1.2"
                            />
                          </svg>
                          <span className="text-xs font-black text-[#BAE6FD] whitespace-nowrap">
                            +1m
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Capacity Counter matching Reference Image 4 */}
        <footer className="shrink-0 flex items-center justify-between px-3.5 sm:px-5 py-2 sm:py-3 bg-[#13171F] border-t border-[#242A36] text-xs sm:text-sm font-bold text-[#E2E8F0]">
          <div className="flex items-center gap-2.5 tabular-nums" data-testid="inventory-capacity">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 2L20 6.5V17.5L12 22L4 17.5V6.5L12 2Z"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path d="M12 22V12M12 12L20 6.5M12 12L4 6.5" stroke="#FFFFFF" strokeWidth="1.8" />
            </svg>
            <span>
              {totalUsed} / {inventory.maxSlots}
            </span>
          </div>
          <span className="text-[11px] sm:text-xs font-semibold text-[#94A3B8]">
            Pressione [I] ou [ESC] para fechar
          </span>
        </footer>
      </div>
    </div>
  );
};
