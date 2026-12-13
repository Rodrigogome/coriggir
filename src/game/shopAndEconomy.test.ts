import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyOwnedSedaToKite,
  buyCarretilhaFromShop,
  buyKiteFromShop,
  buyLinhaFromShop,
  buyRodFinishFromShop,
  buySedaFromShop,
  createInitialInventoryState,
  creditCoins,
  equipGearItem,
  equipKite,
  getOwnedKiteSellPrice,
  loadSavedInventory,
  saveInventoryToStorage,
  sellKiteFromInventory,
  SHOP_CATALOG_ORDER,
  unequipSedaFromKite,
} from './kiteInventory';
import {
  createDefaultCustomizationForModel,
  FRAME_PRESETS,
  type KiteModelId,
} from './kiteCustomization';
import { buildBrazilianKite } from './kiteModel';
import {
  ALL_LINE_TIERS,
  computeLineDuelRates,
  getLineTextureLabel,
  LINE_SHOP_ORDER,
  LINE_TYPE_CATALOG,
} from './kiteLineTypes';
import { buildTubinhoSpool3D } from './tubinhoModel';
import { buildKiteThumbnailSvg } from './kiteThumbnail';
import {
  calculateKiteSellPrice,
  CARRETILHA_SHOP_CATALOG,
  createCutRewardLedger,
  generateCutKiteReward,
  processValidCutReward,
  SEDA_CATALOG,
  VARETA_SHOP_CATALOG,
} from './shopCatalog';

test('Cut reward generator always yields integer R$ 1..100 and never double-pays the same cutId', () => {
  assert.equal(generateCutKiteReward(() => 0), 1);
  assert.equal(generateCutKiteReward(() => 0.5), 51);
  assert.equal(generateCutKiteReward(() => 0.999999), 100);

  for (let i = 0; i < 200; i++) {
    const val = generateCutKiteReward();
    assert.ok(Number.isInteger(val) && val >= 1 && val <= 100, `Expected 1..100, got ${val}`);
  }

  const ledger = createCutRewardLedger();
  const invalid = processValidCutReward(ledger, 150, null, 'Beto', 'Raia Verde', () => 0.4);
  assert.equal(invalid.rewarded, false);
  assert.equal(invalid.amount, 0);
  assert.equal(invalid.nextCoins, 150);

  const first = processValidCutReward(ledger, 150, 'cut-bot-1', 'Beto', 'Raia Verde', () => 0.4);
  assert.equal(first.rewarded, true);
  assert.equal(first.amount, 41);
  assert.equal(first.nextCoins, 191);
  assert.match(first.message ?? '', /\+ R\$ 41/);

  // Duplicate cutId payout must be rejected cleanly
  const dup = processValidCutReward(ledger, first.nextCoins, 'cut-bot-1', 'Beto', 'Raia Verde', () => 0.9);
  assert.equal(dup.rewarded, false);
  assert.equal(dup.amount, 0);
  assert.equal(dup.nextCoins, 191);
});

test('Seda catalog keeps all 71 PNG sedas, excludes Seda Luminosa Raios Laser & removed sedas, deducts coins, applies/unequips cleanly & renders thumbnail', () => {
  assert.equal(SEDA_CATALOG.length, 71);
  assert.equal(new Set(SEDA_CATALOG.map((s) => s.id)).size, 71);
  const pngUrls = SEDA_CATALOG.map((s) => s.imageUrl).filter((u) => u.length > 0);
  assert.equal(pngUrls.length, 71);
  assert.equal(new Set(pngUrls).size, 71);

  const solidSedas = SEDA_CATALOG.filter((s) => s.kind === 'solida');
  const luminousSedas = SEDA_CATALOG.filter((s) => s.kind === 'luminosa' || s.isLuminous);
  const illustratedSedas = SEDA_CATALOG.filter((s) => s.kind === 'ilustrada');
  const patternedSedas = SEDA_CATALOG.filter((s) => s.kind === 'estampada_padrao');
  assert.equal(illustratedSedas.length, 55);
  assert.equal(luminousSedas.length, 12);
  assert.equal(solidSedas.length, 0);
  assert.equal(patternedSedas.length, 4);

  // Confirm none of the removed sedas (including seda-lum-raios-neon) remain in SEDA_CATALOG
  for (const removedId of [
    'seda-lum-raios-neon',
    'seda-lum-ciano-magenta',
    'seda-lum-xadrez-neon',
    'seda-lum-estrela-ouro',
    'seda-bot-cruz_x_diamante',
    'seda-solida-ef4444',
  ]) {
    assert.equal(
      SEDA_CATALOG.some((s) => s.id === removedId),
      false,
      `Removed seda ${removedId} must not be present in SEDA_CATALOG`,
    );
  }
  assert.equal(
    SEDA_CATALOG.some((s) => s.id.startsWith('seda-bot-') || s.id.startsWith('seda-solida-')),
    false,
  );
  // Buying retired 'seda-lum-raios-neon' must be rejected from the shop
  const invStart = createInitialInventoryState();
  const retiredBuy = buySedaFromShop(invStart, 'seda-lum-raios-neon');
  assert.ok(retiredBuy.error);
  assert.equal(retiredBuy.boughtSedaId, null);
  assert.equal(retiredBuy.state.coins, invStart.coins);

  const categories = new Set(SEDA_CATALOG.map((s) => s.category));
  for (const expected of [
    'Ilustradas',
    'Geométricas',
    'Neon',
    'Tribais',
    'Luminosas',
    'Palhaços',
    'Demônios',
    'Monstros',
    'Caveiras',
    'Raposa',
    'Dragão',
    'Lobo',
    'Faraó',
  ] as const) {
    assert.ok(categories.has(expected), `Missing seda category ${expected}`);
  }

  let inv = createInitialInventoryState();
  const startCoins = inv.coins;
  const targetSeda = SEDA_CATALOG.find((s) => s.id === 'seda-dragao-esmeralda')!;
  assert.ok(targetSeda);

  const buyRes = buySedaFromShop(inv, targetSeda.id);
  assert.equal(buyRes.error, null);
  assert.equal(buyRes.newQty, 1);
  assert.equal(buyRes.state.coins, startCoins - targetSeda.price);
  inv = buyRes.state;

  const targetKite = inv.kites[0];
  const applyRes = applyOwnedSedaToKite(inv, targetKite.instanceId, targetSeda.id);
  assert.equal(applyRes.error, null);
  assert.equal(applyRes.applied, true);
  inv = applyRes.state;

  // Applying consumes 1 sheet and sets silkPatternId
  assert.equal(inv.ownedSedas[targetSeda.id] ?? 0, 0);
  const updatedKite = inv.kites.find((k) => k.instanceId === targetKite.instanceId)!;
  assert.equal(updatedKite.customization.silkPatternId, targetSeda.id);
  assert.equal(updatedKite.customization.useClassicSilk, false);

  const svg = buildKiteThumbnailSvg(updatedKite.modelId, updatedKite.customization);
  assert.match(svg, /kclip_peixinho/);
  assert.ok(svg.includes(targetSeda.baseColor));
  assert.ok(svg.includes(targetSeda.imageUrl));

  // Swapping to a luminous seda returns +1 of the previous seda into ownedSedas
  const lumSeda = luminousSedas[0];
  inv = buySedaFromShop(inv, lumSeda.id).state;
  inv = applyOwnedSedaToKite(inv, targetKite.instanceId, lumSeda.id).state;
  assert.equal(inv.ownedSedas[targetSeda.id], 1);
  assert.equal(inv.ownedSedas[lumSeda.id] ?? 0, 0);

  // Unequipping restores classic silk and returns +1 sheet of the luminous seda
  const unequipRes = unequipSedaFromKite(inv, targetKite.instanceId);
  assert.equal(unequipRes.applied, true);
  inv = unequipRes.state;
  assert.equal(inv.ownedSedas[lumSeda.id], 1);
  const afterUnequip = inv.kites.find((k) => k.instanceId === targetKite.instanceId)!;
  assert.equal(afterUnequip.customization.silkPatternId ?? null, null);
  assert.equal(afterUnequip.customization.useClassicSilk, true);

  // Legacy inventory item 'seda-lum-raios-neon' remains functional if player already owned it
  inv = { ...inv, ownedSedas: { ...inv.ownedSedas, 'seda-lum-raios-neon': 1 } };
  const legacyApply = applyOwnedSedaToKite(inv, targetKite.instanceId, 'seda-lum-raios-neon');
  assert.equal(legacyApply.applied, true);
  assert.equal(legacyApply.error, null);
});

test('Luminous, geometric PNG, and illustrated shop sedas build cleanly across all 5 kite models without visual errors', () => {
  const sampleSedas = [
    SEDA_CATALOG.find((s) => s.id === 'seda-lum-ciano')!,
    SEDA_CATALOG.find((s) => s.id === 'seda-lum-roxo')!,
    SEDA_CATALOG.find((s) => s.id === 'seda-geo-azul')!,
    SEDA_CATALOG.find((s) => s.kind === 'ilustrada')!,
  ];
  for (const seda of sampleSedas) {
    assert.ok(seda, 'Expected sample seda');
  }

  const shapesToTest: Array<{ label: string; modelId: KiteModelId; isPipao?: boolean }> = [
    { label: 'peixinho', modelId: 'peixinho' },
    { label: 'flechinha', modelId: 'flechinha' },
    { label: 'raia', modelId: 'raia' },
    { label: 'tradicional', modelId: 'tradicional' },
    { label: 'pipao', modelId: 'tradicional', isPipao: true },
  ];

  for (const seda of sampleSedas) {
    for (const shape of shapesToTest) {
      const cfg = createDefaultCustomizationForModel(shape.modelId);
      if (shape.isPipao) {
        const pipaoPreset = FRAME_PRESETS.find((p) => p.id === 'latao_grande')!;
        cfg.frame = {
          ...pipaoPreset.frame,
          spine: { ...pipaoPreset.frame.spine },
          upper: { ...pipaoPreset.frame.upper },
          lower: { ...pipaoPreset.frame.lower },
          rodStyle: {
            ...cfg.frame.rodStyle,
            finish: cfg.frame.rodStyle?.finish ?? 'bambu_natural',
          },
        };
      }
      cfg.useClassicSilk = false;
      cfg.silkPatternId = seda.id;
      cfg.silkBaseColor = seda.baseColor;

      const built = buildBrazilianKite({
        scale: shape.isPipao ? 2.66 : 2.1,
        customization: cfg,
      });
      assert.equal(built.silkMesh.visible, true);
      built.updateFlightVisuals?.({
        elapsedTime: 1.5,
        windSpeed: 8,
        airSpeed: 8,
        tension: 0.4,
        nightMix: 1,
      });
      built.dispose();

      const svg = buildKiteThumbnailSvg(shape.modelId, cfg, `${seda.id}_${shape.label}`);
      assert.ok(svg.includes('<svg') && svg.includes('</svg>'));
    }
  }
});

test('Carretilhas (53) and Linhas (15) purchase, equip, unequip, reject insufficient coins, and exclude legacy generic lines', () => {
  assert.equal(CARRETILHA_SHOP_CATALOG.length, 53);
  assert.equal(new Set(CARRETILHA_SHOP_CATALOG.map((c) => c.imageUrl)).size, 53);
  const newCarretilhas = CARRETILHA_SHOP_CATALOG.slice(21);
  assert.equal(newCarretilhas.length, 32);
  for (const nc of newCarretilhas) {
    assert.ok(nc.price >= 100 && nc.price <= 250, `Expected ${nc.id} price between R$100 and R$250, got ${nc.price}`);
  }
  assert.equal(LINE_SHOP_ORDER.length, 15);
  for (const legacyId of [
    'linha-comum',
    'linha-pura-55',
    'linha-encerada',
    'linha-chilena',
    'linha-indiana',
  ]) {
    assert.equal(LINE_SHOP_ORDER.includes(legacyId), false, `Legacy line ${legacyId} must not be in shop`);
    assert.equal(legacyId in LINE_TYPE_CATALOG, false, `Legacy line ${legacyId} must not be in LINE_TYPE_CATALOG`);
  }

  let inv = createInitialInventoryState();

  // Buy Carretilha Dourada X-Cut
  const gold = CARRETILHA_SHOP_CATALOG.find((c) => c.id === 'carretilha-ouro-x')!;
  const carRes = buyCarretilhaFromShop(inv, gold.id);
  assert.equal(carRes.error, null);
  assert.equal(carRes.alreadyOwned, false);
  assert.equal(carRes.state.equippedCarretilhaId, gold.id);
  assert.equal(carRes.state.coins, inv.coins - gold.price);
  inv = carRes.state;

  // Buy & equip new oversized R$250 carretilha (credit coins first)
  inv = creditCoins(inv, 300);
  const shark = CARRETILHA_SHOP_CATALOG.find((c) => c.id === 'carretilha-tubarao-oceano-g')!;
  assert.equal(shark.price, 250);
  const sharkBuy = buyCarretilhaFromShop(inv, shark.id);
  assert.equal(sharkBuy.error, null);
  assert.equal(sharkBuy.state.equippedCarretilhaId, shark.id);
  inv = sharkBuy.state;

  // Re-buying owned carretilha equips without charging twice
  const carAgain = buyCarretilhaFromShop(inv, gold.id);
  assert.equal(carAgain.alreadyOwned, true);
  assert.equal(carAgain.state.coins, inv.coins);

  // Switch back to starter carretilha via equipGearItem
  inv = equipGearItem(inv, 'carretilha-sorriso-ouro');
  assert.equal(inv.equippedCarretilhaId, 'carretilha-sorriso-ouro');

  // Verify real line shop specs & buy linha-drako-z
  const drako = LINE_TYPE_CATALOG['linha-drako-z'];
  assert.ok(drako.maxLineMeters > LINE_TYPE_CATALOG['linha-krypton-x'].maxLineMeters);
  const lineRes = buyLinhaFromShop(inv, 'linha-drako-z');
  assert.equal(lineRes.error, null);
  assert.equal(lineRes.state.equippedLinhaId, 'linha-drako-z');
  inv = lineRes.state;

  // Insufficient balance check
  const broke = { ...inv, coins: 2 };
  const failLine = buyLinhaFromShop(broke, 'linha-aetheron');
  assert.ok(failLine.error);
  assert.equal(failLine.boughtGearId, null);
});

test('Varetas shop catalog purchase unlocks rod finishes', () => {
  let inv = createInitialInventoryState();
  const rodSpec = VARETA_SHOP_CATALOG.find((v) => v.id === 'fibra_preta')!;
  const res = buyRodFinishFromShop(inv, rodSpec.id);
  assert.equal(res.error, null);
  assert.ok(res.state.ownedRodFinishes.includes('fibra_preta'));
  assert.equal(res.state.coins, inv.coins - rodSpec.price);
  inv = res.state;

  const already = buyRodFinishFromShop(inv, rodSpec.id);
  assert.equal(already.alreadyOwned, true);
  assert.equal(already.state.coins, inv.coins);
});

test('Selling kites at Loja do Seu Zé values customization coherently and blocks selling equipped or unowned kites', () => {
  let inv = createInitialInventoryState();

  // Buy a Raia Verde
  const bought = buyKiteFromShop(inv, 'raia');
  assert.equal(bought.error, null);
  assert.ok(bought.boughtItem);
  inv = bought.state;
  const raia = bought.boughtItem!;

  // Base valuation vs enhanced valuation with seda
  const baseVal = calculateKiteSellPrice({ modelId: 'raia', extraRabiolaMeters: 0 });
  const sedaVal = calculateKiteSellPrice({
    modelId: 'raia',
    extraRabiolaMeters: 4,
    silkPatternId: 'seda-farao-ouro',
    shapesCount: 2,
    rodFinish: 'fibra_preta',
  });
  assert.ok(sedaVal > baseVal);

  // Equip the raia -> selling must be blocked!
  inv = equipKite(inv, raia.instanceId);
  const blockedSell = sellKiteFromInventory(inv, raia.instanceId);
  assert.equal(blockedSell.sold, false);
  assert.ok(blockedSell.error);
  assert.equal(blockedSell.state.kites.length, inv.kites.length);

  // Sell an unequipped kite (starter-peixinho-1 is unequipped now)
  const peixinho = inv.kites.find((k) => k.instanceId !== inv.equippedKiteInstanceId)!;
  const expectedPrice = getOwnedKiteSellPrice(peixinho);
  const coinsBefore = inv.coins;
  const sellOk = sellKiteFromInventory(inv, peixinho.instanceId);
  assert.equal(sellOk.sold, true);
  assert.equal(sellOk.earnedCoins, expectedPrice);
  assert.equal(sellOk.state.coins, coinsBefore + expectedPrice);
  assert.equal(sellOk.state.kites.some((k) => k.instanceId === peixinho.instanceId), false);

  // Unknown kite ID is rejected
  const missingSell = sellKiteFromInventory(sellOk.state, 'non-existent-kite-999');
  assert.equal(missingSell.sold, false);
  assert.ok(missingSell.error);
});

test('Inventory persistence saves and restores coins, sedas, gear, rod finishes, and kite seda patterns', () => {
  const storageMap = new Map<string, string>();
  const prevWindow = (globalThis as unknown as { window?: unknown }).window;
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageMap.set(k, v);
      },
    },
  };

  try {
    let inv = createInitialInventoryState();
    inv = buySedaFromShop(inv, 'seda-lobo-sombrio').state;
    inv = buySedaFromShop(inv, 'seda-lobo-sombrio').state;
    inv = applyOwnedSedaToKite(inv, inv.kites[0].instanceId, 'seda-lobo-sombrio').state;
    inv = buyCarretilhaFromShop(inv, 'carretilha-tinta-splash').state;
    inv = buyLinhaFromShop(inv, 'linha-omega-z').state;
    inv = buyRodFinishFromShop(inv, 'envernizada').state;

    inv = creditCoins(inv, 100);
    inv = buyKiteFromShop(inv, 'tradicional', 'trad-orn-1').state;
    const tradKite = inv.kites.find((k) => k.instanceId === 'trad-orn-1')!;
    tradKite.customization.noseOrnament = {
      modelId: 'pipinha_diamante',
      colorHex: '#2563eb',
    };
    inv.kites[0].customization.noseOrnament = {
      modelId: 'pipinha_diamante',
      colorHex: '#2563eb',
    };

    saveInventoryToStorage(inv);
    const loaded = loadSavedInventory();

    assert.equal(loaded.coins, inv.coins);
    assert.equal(loaded.ownedSedas['seda-lobo-sombrio'], 1);
    assert.equal(loaded.equippedCarretilhaId, 'carretilha-tinta-splash');
    assert.equal(loaded.equippedLinhaId, 'linha-omega-z');
    assert.ok(loaded.ownedRodFinishes.includes('envernizada'));
    assert.equal(loaded.kites[0].customization.silkPatternId, 'seda-lobo-sombrio');
    assert.equal(loaded.kites[0].customization.noseOrnament?.modelId, 'none');
    const loadedTrad = loaded.kites.find((k) => k.instanceId === 'trad-orn-1')!;
    assert.equal(loadedTrad.customization.noseOrnament?.modelId, 'pipinha_diamante');
    assert.equal(loadedTrad.customization.noseOrnament?.colorHex, '#2563eb');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window: unknown }).window = prevWindow;
    }
  }
});

test('Lines cover 4 quality tiers with real balanced duel differences and 3D tubinho responds to stock fill', () => {
  for (const tier of ALL_LINE_TIERS) {
    const inTier = LINE_SHOP_ORDER.filter((id) => LINE_TYPE_CATALOG[id].tier === tier);
    assert.ok(inTier.length >= 3, `Expected >= 3 lines in tier ${tier}`);
  }
  const simple = LINE_TYPE_CATALOG['linha-krypton-x'];
  const premium = LINE_TYPE_CATALOG['linha-aetheron'];
  assert.ok(premium.price > simple.price);
  assert.ok(premium.resistanceStars > simple.resistanceStars);
  assert.ok(getLineTextureLabel(simple).length > 3);
  assert.ok(getLineTextureLabel(premium).length > 3);

  // Equal pull & tension favors higher tier, while an active premium pull doesn't one-shot instantly
  const rates = computeLineDuelRates({
    playerLineId: premium.id,
    botLineId: simple.id,
    playerTension: 0.7,
    botTension: 0.7,
    playerPulling: true,
    botPulling: true,
    relativeSlideSpeed: 3.0,
  });
  assert.ok(rates.botDamagePerSec > rates.playerDamagePerSec);
  assert.ok(rates.botDamagePerSec < 3.0, 'Duel must remain fair without instant 1-frame cuts');

  // 3D tubinho scales wound spool visibly with remaining line stock
  const spool = buildTubinhoSpool3D({
    colorHex: premium.colorHex,
    thicknessMm: premium.thicknessMm,
    tier: premium.tier,
    woundFillRatio: 1.0,
  });
  const fullScale = spool.woundGroup.scale.x;
  spool.setWoundFillRatio(0.15);
  const lowScale = spool.woundGroup.scale.x;
  assert.ok(fullScale > lowScale);
  spool.dispose();

  assert.equal(SHOP_CATALOG_ORDER.includes('raia_azul' as never), false);
  assert.ok(SHOP_CATALOG_ORDER.includes('raia'));
  assert.ok(SHOP_CATALOG_ORDER.includes('raia_veloster'));
});

