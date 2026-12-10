import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addRabiolaMeter,
  adjustKiteRabiolaMeters,
  buyKiteFromShop,
  buyRabiolaPack,
  createInitialInventoryState,
  equipRabiolaStyle,
  getClampedRabiolaMetersForStock,
  getEffectiveRabiolaMeters,
  getMaxAllowedRabiolaMeters,
  getNextRabiolaMeters,
  loadSavedInventory,
  saveInventoryToStorage,
  setKiteRabiolaMeters,
} from './kiteInventory';
import { KiteRabiola } from './kiteRabiola';
import {
  DEFAULT_RABIOLA_STYLE_ID,
  INITIAL_RABIOLA_STOCK_METERS,
  RABIOLA_PACK_CATALOG,
  RABIOLA_STYLE_CATALOG,
} from './rabiolaCatalog';

test('rabiola catalog exposes all 5 meter packs and required 20 colors/combinations', () => {
  assert.deepEqual(
    RABIOLA_PACK_CATALOG.map((p) => p.meters),
    [20, 40, 50, 80, 100],
  );
  assert.equal(RABIOLA_STYLE_CATALOG.length, 20);

  const requiredNames = [
    'Branca',
    'Preta',
    'Vermelha',
    'Azul',
    'Verde',
    'Amarela',
    'Roxa',
    'Rosa',
    'Laranja',
    'Colorida',
    'Vermelho e branco',
    'Azul e branco',
    'Preto e vermelho',
    'Verde e amarelo',
    'Rosa e branco',
    'Arco-íris',
  ];
  for (const name of requiredNames) {
    assert.ok(
      RABIOLA_STYLE_CATALOG.some((s) => s.name === name),
      `Missing required rabiola style: ${name}`,
    );
  }
});

test('buying rabiola packs sums meters cumulatively (20 + 100 = 120, 120 + 50 = 170) and equips chosen color', () => {
  let inv = createInitialInventoryState();
  assert.equal(inv.rabiolaStockMeters, INITIAL_RABIOLA_STOCK_METERS);
  assert.deepEqual(inv.ownedRabiolaStyles, [DEFAULT_RABIOLA_STYLE_ID]);
  assert.equal(inv.equippedRabiolaStyleId, DEFAULT_RABIOLA_STYLE_ID);

  // Give player enough coins to buy 100m + 50m packs cleanly
  inv = { ...inv, coins: 300 };

  const buy100 = buyRabiolaPack(inv, 100, 'vermelho-branco');
  assert.equal(buy100.error, null);
  assert.equal(buy100.boughtMeters, 100);
  assert.equal(buy100.newStockMeters, 120);
  inv = buy100.state;
  assert.equal(inv.rabiolaStockMeters, 120);
  assert.equal(inv.equippedRabiolaStyleId, 'vermelho-branco');
  assert.ok(inv.ownedRabiolaStyles.includes('vermelho-branco'));
  assert.ok(inv.ownedRabiolaStyles.includes('preta'));

  const buy50 = buyRabiolaPack(inv, 50, 'arco-iris');
  assert.equal(buy50.error, null);
  assert.equal(buy50.boughtMeters, 50);
  assert.equal(buy50.newStockMeters, 170);
  inv = buy50.state;
  assert.equal(inv.rabiolaStockMeters, 170);
  assert.equal(inv.equippedRabiolaStyleId, 'arco-iris');
  assert.ok(inv.ownedRabiolaStyles.includes('arco-iris'));
  assert.ok(inv.ownedRabiolaStyles.includes('vermelho-branco'));
});

test('buying rabiola with insufficient coins or invalid inputs leaves state unchanged', () => {
  const poorInv = { ...createInitialInventoryState(), coins: 10 };
  const resPoor = buyRabiolaPack(poorInv, 20, 'azul');
  assert.ok(resPoor.error);
  assert.equal(resPoor.boughtMeters, 0);
  assert.equal(resPoor.state.coins, 10);
  assert.equal(resPoor.state.rabiolaStockMeters, 20);
  assert.equal(resPoor.state.equippedRabiolaStyleId, 'preta');

  const resBadPack = buyRabiolaPack(createInitialInventoryState(), 33, 'azul');
  assert.ok(resBadPack.error);
  assert.equal(resBadPack.boughtMeters, 0);

  const resBadStyle = buyRabiolaPack(createInitialInventoryState(), 20, 'inexistente');
  assert.ok(resBadStyle.error);
  assert.equal(resBadStyle.boughtMeters, 0);
});

test('rabiola length adjustments strictly respect rabiolaStockMeters and kite limits', () => {
  let inv = createInitialInventoryState(); // stock = 20m, Peixinho starts at 5m
  const peixinhoId = inv.kites[0].instanceId;

  // Cannot exceed stock (20m)
  const overStock = setKiteRabiolaMeters(inv, peixinhoId, 25);
  assert.equal(overStock.added, false);
  assert.ok(overStock.error);
  assert.equal(getEffectiveRabiolaMeters(inv.kites[0]), 5);

  // Can set up to stock (20m)
  const atStock = setKiteRabiolaMeters(inv, peixinhoId, 20);
  assert.equal(atStock.added, true);
  assert.equal(atStock.newTotalMeters, 20);
  inv = atStock.state;
  assert.equal(getNextRabiolaMeters(inv.kites[0], inv.rabiolaStockMeters), null);

  // Adding +1m at stock ceiling fails gracefully
  const plusOneAtCap = addRabiolaMeter(inv, peixinhoId);
  assert.equal(plusOneAtCap.added, false);
  assert.ok(plusOneAtCap.error);

  // Buying 100m unlocks up to 100m on Peixinho (capped by 100m kite maximum even when stock = 120m)
  inv = buyRabiolaPack({ ...inv, coins: 200 }, 100, 'verde-amarelo').state;
  assert.equal(inv.rabiolaStockMeters, 120);
  assert.equal(getMaxAllowedRabiolaMeters(inv, inv.kites[0]), 100);

  const setTo100 = adjustKiteRabiolaMeters(inv, peixinhoId, 80);
  assert.equal(setTo100.added, true);
  assert.equal(setTo100.newTotalMeters, 100);
  inv = setTo100.state;
  assert.equal(getClampedRabiolaMetersForStock(inv, inv.kites[0]), 100);

  // Subtracts cleanly down to base (5m)
  const sub5 = adjustKiteRabiolaMeters(inv, peixinhoId, -5);
  assert.equal(sub5.added, true);
  assert.equal(sub5.newTotalMeters, 95);

  // Raia remains blocked
  const raiaInv = buyKiteFromShop(inv, 'raia', 'raia-test').state;
  const raiaAdj = adjustKiteRabiolaMeters(raiaInv, 'raia-test', 5);
  assert.equal(raiaAdj.added, false);
});

test('equipRabiolaStyle only equips owned styles and persistence preserves stock, styles, and legacy migration', () => {
  let inv = createInitialInventoryState();
  // Unowned style ignored
  assert.equal(equipRabiolaStyle(inv, 'roxa'), inv);

  inv = buyRabiolaPack({ ...inv, coins: 200 }, 40, 'roxa').state;
  inv = equipRabiolaStyle(inv, 'preta');
  assert.equal(inv.equippedRabiolaStyleId, 'preta');
  inv = equipRabiolaStyle(inv, 'roxa');
  assert.equal(inv.equippedRabiolaStyleId, 'roxa');

  const storageMap = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => storageMap.set(k, v),
    },
  };
  try {
    saveInventoryToStorage(inv);
    const loaded = loadSavedInventory();
    assert.equal(loaded.rabiolaStockMeters, 60);
    assert.equal(loaded.equippedRabiolaStyleId, 'roxa');
    assert.ok(loaded.ownedRabiolaStyles.includes('roxa'));
    assert.ok(loaded.ownedRabiolaStyles.includes('preta'));

    // Legacy save migration without rabiolaStockMeters: derives >= max kite rabiola used
    const legacyState = createInitialInventoryState();
    legacyState.kites[0].extraRabiolaMeters = 25; // effective = 30m
    const {
      rabiolaStockMeters: _omitStock,
      ownedRabiolaStyles: _omitOwned,
      equippedRabiolaStyleId: _omitEquipped,
      ...legacyPayload
    } = legacyState;
    storageMap.set('rei_da_pipa_inventory_v2', JSON.stringify(legacyPayload));
    const migrated = loadSavedInventory();
    assert.equal(migrated.rabiolaStockMeters, 30);
    assert.equal(migrated.equippedRabiolaStyleId, DEFAULT_RABIOLA_STYLE_ID);
    assert.deepEqual(migrated.ownedRabiolaStyles, [DEFAULT_RABIOLA_STYLE_ID]);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('KiteRabiola applies color palettes and scales up to 100m cleanly', () => {
  const rab = new KiteRabiola({
    totalLengthMeters: 20,
    colorPalette: ['#dc2626', '#f8fafc'],
  });
  assert.equal(rab.ribbons[0].colorIndex, 0);
  assert.equal(rab.ribbons[1].colorIndex, 1);
  assert.equal(rab.ribbons[2].colorIndex, 0);

  rab.setColorPalette(['#ef4444', '#facc15', '#22c55e']);
  assert.equal(rab.ribbons[0].colorIndex, 0);
  assert.equal(rab.ribbons[1].colorIndex, 1);
  assert.equal(rab.ribbons[2].colorIndex, 2);

  rab.setTotalLengthMeters(100);
  assert.ok(Math.abs(rab.getTotalLengthMeters() - 100) < 0.05);
  assert.equal(rab.ribbons[2].colorIndex, 2);
  rab.dispose();
});
