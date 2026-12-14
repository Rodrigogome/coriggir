import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createDefaultCustomizationForModel } from '../game/kiteCustomization';
import type { BuyBambooResult, InventoryState } from '../game/kiteInventory';
import {
  BAMBOO_CATALOG,
  getBambooSpecById,
  type BambooId,
  type BambooPoleSpec,
} from '../game/shopCatalog';
import { KitePreview3D } from './KitePreview3D';

interface BambooShopModalProps {
  inventory: InventoryState;
  onBuyBamboo: (bambooId: BambooId) => BuyBambooResult;
  onEquipBamboo: (bambooId: BambooId | null) => void;
  onClose: () => void;
}

const DUMMY_PREVIEW_CONFIG = createDefaultCustomizationForModel('peixinho');

export const BambooShopModal: React.FC<BambooShopModalProps> = ({
  inventory,
  onBuyBamboo,
  onEquipBamboo,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedBambooId, setSelectedBambooId] = useState<BambooId>(
    () => inventory.equippedBambooId ?? 'bambu-pequeno',
  );

  const selectedSpec = useMemo(
    () => getBambooSpecById(selectedBambooId) ?? BAMBOO_CATALOG[0],
    [selectedBambooId],
  );

  const handleAction = useCallback(
    (spec: BambooPoleSpec) => {
      setSelectedBambooId(spec.id);
      const owned = (inventory.ownedBamboos ?? []).includes(spec.id);
      if (owned) {
        if (inventory.equippedBambooId === spec.id) {
          onEquipBamboo(null);
          setFeedback(`${spec.name} guardado.`);
        } else {
          onEquipBamboo(spec.id);
          setFeedback(
            `${spec.name} equipado! Use [F] ou Clique Esquerdo na mata para desenroscar pipas presas.`,
          );
        }
        return;
      }

      const res = onBuyBamboo(spec.id);
      if (res.error) {
        setFeedback(res.error);
      } else {
        setFeedback(
          `${spec.name} comprado e equipado! Entre na mata atrás do festival e mova/cutuque com [F] ou Clique para desenroscar pipas nas árvores.`,
        );
      }
    },
    [inventory.equippedBambooId, inventory.ownedBamboos, onBuyBamboo, onEquipBamboo],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const spec = BAMBOO_CATALOG[Number(e.key) - 1];
        if (spec) {
          e.preventDefault();
          e.stopPropagation();
          handleAction(spec);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleAction, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Barraca de Bambu do Festival"
      data-testid="bamboo-shop-modal"
      className="fixed inset-0 z-35 flex items-center justify-center bg-[#0F120C]/85 p-1.5 sm:p-5 safe-area-pad"
    >
      <div className="w-full max-w-6xl h-[95dvh] max-h-[820px] flex flex-col overflow-hidden rounded-xl bg-[#1A2016] border-2 border-[#84CC16] shadow-[0_24px_64px_rgba(0,0,0,0.72)] text-[#FEFCE8] p-3 sm:p-6 gap-2.5 sm:gap-4">
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2 sm:pb-3.5">
          <div className="min-w-0">
            <p className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-[#A3E635]">
              Festival de Pipas · Beira da Mata
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white">
                Barraca de Bambu
              </h2>
              <span
                role="tab"
                aria-selected="true"
                data-testid="bamboo-category-tab"
                className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md bg-[#84CC16] text-[#052E16] text-[10px] sm:text-xs font-black uppercase tracking-wider"
              >
                BAMBUS
              </span>
            </div>
            <p className="hidden sm:block text-xs sm:text-sm text-[#D9E2CE] mt-1">
              Escolha entre pequeno, médio ou grande — cada vara tem modelo 3D, alcance e peso próprios para desenroscar pipas presas nas árvores.
            </p>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              data-testid="bamboo-shop-coins"
              className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded bg-[#11160F] border border-[#EAB308]/60 text-right tabular-nums"
            >
              <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-[#A3B197]">
                Seu Saldo
              </div>
              <div className="text-sm sm:text-base font-black text-[#FACC15]">R$ {inventory.coins}</div>
            </div>
            <button
              type="button"
              data-testid="bamboo-shop-close-btn"
              onClick={onClose}
              className="px-3 py-2 sm:px-4 rounded bg-[#273322] hover:bg-[#35462E] text-[#FEF08A] font-bold text-xs sm:text-sm cursor-pointer touch-manipulation"
            >
              Voltar [ESC]
            </button>
          </div>
        </header>

        {feedback && (
          <div
            data-testid="bamboo-shop-feedback"
            className="shrink-0 px-3 py-2 rounded bg-[#11160F] border border-[#84CC16]/60 text-xs sm:text-sm font-bold text-[#D9F99D]"
          >
            {feedback}
          </div>
        )}

        <div className="flex-1 min-h-0 grid grid-cols-1 min-[540px]:grid-cols-12 gap-3 sm:gap-4 overflow-hidden">
          {/* Interactive 3D Preview of selected bamboo */}
          <div className="min-[540px]:col-span-4 h-[180px] min-[540px]:h-full min-h-0 flex flex-col gap-2 overflow-hidden touch-none">
            <div className="flex-1 min-h-0">
              <KitePreview3D
                config={DUMMY_PREVIEW_CONFIG}
                frameOnly={false}
                whiteSilkPreview={false}
                highlightStick={null}
                previewMode="bamboo"
                bambooId={selectedSpec.id}
              />
            </div>
            <div className="shrink-0 rounded-lg bg-[#11160F] border border-[#32402A] p-2 sm:p-3 text-xs space-y-1">
              <div className="flex items-center justify-between font-black text-white">
                <span className="truncate">{selectedSpec.name}</span>
                <span className="text-[#FACC15] tabular-nums shrink-0">R$ {selectedSpec.price}</span>
              </div>
              <div className="text-[#B7C4AA] flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums text-[11px]">
                <span>Alcance: <strong className="text-[#A3E635]">{selectedSpec.reachMeters.toFixed(1)}m</strong></span>
                <span>Peso: <strong className="text-white">{selectedSpec.weightKg.toFixed(1)}kg</strong></span>
                <span>Nós: <strong className="text-white">{selectedSpec.nodeCount}</strong></span>
              </div>
            </div>
          </div>

          {/* 3 Bamboo Sizes Grid */}
          <div className="min-[540px]:col-span-8 min-h-0 h-full overflow-y-auto shop-catalog-scroll pr-2 grid grid-cols-1 min-[540px]:grid-cols-3 gap-3 content-start">
            {BAMBOO_CATALOG.map((spec, idx) => {
              const owned = (inventory.ownedBamboos ?? []).includes(spec.id);
              const equipped = inventory.equippedBambooId === spec.id;
              const isSelected = selectedBambooId === spec.id;
              const canAfford = inventory.coins >= spec.price;
              const barWidthPct = Math.round((spec.lengthMeters / 12) * 100);

              return (
                <div
                  key={spec.id}
                  data-testid={`bamboo-card-${spec.id}`}
                  onClick={() => setSelectedBambooId(spec.id)}
                  className={`rounded-lg p-4 border-2 flex flex-col justify-between gap-3 cursor-pointer transition ${
                    equipped
                      ? 'bg-[#172613] border-[#4ADE80]'
                      : isSelected
                        ? 'bg-[#162112] border-[#A3E635]'
                        : 'bg-[#121810] border-[#32402A] hover:border-[#65A30D]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-[#A3E635]">
                        {spec.tierLabel}
                      </span>
                      {equipped ? (
                        <span className="px-2 py-0.5 rounded bg-[#22C55E] text-[#052E16] text-[10px] font-black uppercase">
                          Em Mãos
                        </span>
                      ) : owned ? (
                        <span className="px-2 py-0.5 rounded bg-[#273322] text-[#D9F99D] text-[10px] font-bold uppercase">
                          Comprado
                        </span>
                      ) : (
                        <span className="text-sm font-black text-[#FACC15] tabular-nums">
                          R$ {spec.price}
                        </span>
                      )}
                    </div>

                    <div className="rounded bg-[#0C100A] border border-white/10 p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-[#B7C4AA] font-semibold">
                        <span>Comprimento</span>
                        <span className="text-white font-black">{spec.lengthMeters.toFixed(1)} m</span>
                      </div>
                      <div className="h-3 w-full rounded bg-[#1E261A] overflow-hidden flex items-center px-0.5">
                        <div
                          className="h-2 rounded-sm transition-all"
                          style={{
                            width: `${barWidthPct}%`,
                            backgroundColor: spec.colorHex,
                          }}
                        />
                      </div>
                      <div className="text-[11px] text-[#94A387] space-y-0.5">
                        <div>
                          Alcance: <strong className="text-[#E2F5C8]">{spec.reachMeters.toFixed(1)} m</strong> · Peso: <strong className="text-white">{spec.weightKg.toFixed(1)} kg</strong>
                        </div>
                        <div>Tecla rápida [{idx + 1}]</div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-base font-black text-white">{spec.name}</h3>
                      <p className="text-xs text-[#C6D1BC] leading-relaxed mt-1">
                        {spec.description}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid={`bamboo-action-${spec.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAction(spec);
                    }}
                    disabled={!owned && !canAfford}
                    className={`w-full py-2.5 px-3 rounded font-black text-xs uppercase tracking-wider transition cursor-pointer ${
                      equipped
                        ? 'bg-[#334155] hover:bg-[#475569] text-white'
                        : owned
                          ? 'bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16]'
                          : canAfford
                            ? 'bg-[#EAB308] hover:bg-[#CA8A04] text-[#1E293B]'
                            : 'bg-[#252E22] text-[#64748B] cursor-not-allowed'
                    }`}
                  >
                    {equipped
                      ? 'Guardar Bambu'
                      : owned
                        ? 'Equipar na Mão'
                        : canAfford
                          ? `Comprar por R$ ${spec.price}`
                          : `Faltam R$ ${spec.price - inventory.coins}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
