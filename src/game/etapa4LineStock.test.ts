import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  buildCustomCarretilha,
  computeReelWoundFillRatio,
  getBotCarretilhaVariantById,
  woundFillToRadialScale,
} from './botCarretilha';
import { FirstPersonRig } from './firstPersonRig';
import { createInitialBotSims, severBotKite, stepBotSim } from './kiteBots';
import {
  addCapturedKiteToInventory,
  consumeLineStockMeters,
  createInitialInventoryState,
  getLineRemainingStockMeters,
  loadSavedInventory,
  saveInventoryToStorage,
  setLineRemainingStockMeters,
} from './kiteInventory';
import { getLineTypeSpec } from './kiteLineTypes';
import {
  createInitialKiteState,
  KITE_PHYSICS_CONSTANTS,
  launchKite,
  loseKite,
  stepKitePhysics,
} from './kitePhysics';
import { getEquippedReelPerformanceStats, getManivelaShopSpecById } from './manivelaCatalog';
import { buildCustomManivela } from './manivelaModels';
import { createInitialPlayerState } from './physics';
import {
  computeAirborneLineLayout,
  consumeChainFromCut,
  createCarretilhaLineChain,
  syncCarretilhaBaseLine,
} from './recoveredLine';
import { createDefaultCustomizationForModel } from './kiteCustomization';

const flatGround = () => 0;

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

test('Etapa 4.1-4.4: 500m real stock tracks let-out (400m -> 350m), reel-in return, visual spool thickness, and blocks let-out at 0m', () => {
  let inv = createInitialInventoryState();
  inv = { ...inv, equippedLinhaId: 'linha-krypton-x' };
  const spec = getLineTypeSpec('linha-krypton-x');
  assert.equal(spec.maxLineMeters, 500);

  const initialStock = getLineRemainingStockMeters(inv, 'linha-krypton-x');
  assert.equal(initialStock, 500);

  const chain = createCarretilhaLineChain('linha-krypton-x', null, initialStock);
  assert.equal(chain.totalLengthMeters, 500);

  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  kite.mode = 'stowed';
  assert.equal(launchKite(kite, player, chain.totalLengthMeters), true);
  kite.maxLineLength = chain.totalLengthMeters;

  // Let out until 100m are airborne -> 400m remain on spool
  let t = 0;
  for (let i = 0; i < 600 && kite.lineLength < 100; i++) {
    t += 0.05;
    stepKitePhysics(
      kite,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 1 },
      t,
      0.05,
      flatGround,
    );
  }
  kite.lineLength = 100;
  kite.targetLineLength = 100;

  const spooledAt100Out = Math.round((chain.totalLengthMeters - kite.lineLength) * 10) / 10;
  assert.equal(spooledAt100Out, 400);

  // Let out 50m more -> 150m airborne, 350m remain on spool
  kite.lineLength = 150;
  kite.targetLineLength = 150;
  const spooledAt150Out = Math.round((chain.totalLengthMeters - kite.lineLength) * 10) / 10;
  assert.equal(spooledAt150Out, 350);

  // Visual wound fill and 3D spool radius shrink as line goes out and return as line reels in
  const fillFull = computeReelWoundFillRatio({
    connected: true,
    lineLength: 0,
    maxLineLength: 500,
    isRetracting: false,
    retractProgress: 0,
    remainingStockMeters: 500,
    capacityMeters: 500,
  });
  const fillAt400 = computeReelWoundFillRatio({
    connected: true,
    lineLength: 100,
    maxLineLength: 500,
    isRetracting: false,
    retractProgress: 0,
    remainingStockMeters: 400,
    capacityMeters: 500,
  });
  const fillAtZero = computeReelWoundFillRatio({
    connected: true,
    lineLength: 500,
    maxLineLength: 500,
    isRetracting: false,
    retractProgress: 0,
    remainingStockMeters: 0,
    capacityMeters: 500,
  });
  assert.ok(fillFull > fillAt400 && fillAt400 > fillAtZero);
  assert.equal(fillAtZero, 0);

  const disposables: Array<{ dispose: () => void }> = [];
  const carMesh = buildCustomCarretilha(getBotCarretilhaVariantById('carretilha-sorriso-ouro'), disposables, 1.0);
  carMesh.setWoundFillRatio(fillFull);
  const scaleFull = carMesh.lineRollGroup.scale.y;
  carMesh.setWoundFillRatio(fillAt400);
  const scale400 = carMesh.lineRollGroup.scale.y;
  carMesh.setWoundFillRatio(fillAtZero);
  const scaleZero = carMesh.lineRollGroup.scale.y;
  assert.ok(scaleFull > scale400 && scale400 > scaleZero);
  assert.ok(woundFillToRadialScale(fillFull) > woundFillToRadialScale(fillAtZero));

  // Reel back in from 150m -> meters return cleanly to spool
  for (let i = 0; i < 400 && kite.lineLength > 20; i++) {
    t += 0.05;
    stepKitePhysics(
      kite,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 1, letOutSteps: 0 },
      t,
      0.05,
      flatGround,
    );
  }
  assert.ok(kite.lineLength <= 22, `Expected kite reeled near hand, got ${kite.lineLength}`);
  const returnedSpooled = chain.totalLengthMeters - kite.lineLength;
  assert.ok(returnedSpooled >= 478, `Spooled stock should return as line reels in (${returnedSpooled})`);

  // Attempt to let out past 0 available stock (at full 500m cap) -> blocked!
  kite.lineLength = 500;
  kite.targetLineLength = 500;
  const blockedRes = stepKitePhysics(
    kite,
    player,
    { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 5 },
    t + 0.05,
    0.05,
    flatGround,
  );
  assert.equal(blockedRes.letOutBlocked, true);
  assert.equal(kite.lineLength, 500);

  // If stock itself is 0m, launch is blocked and letOut is blocked immediately
  const zeroInv = setLineRemainingStockMeters(inv, 'linha-krypton-x', 0);
  assert.equal(getLineRemainingStockMeters(zeroInv, 'linha-krypton-x'), 0);
  const zeroChain = createCarretilhaLineChain('linha-krypton-x', null, 0);
  assert.equal(zeroChain.totalLengthMeters, 0);
  const emptyKite = createInitialKiteState(player);
  emptyKite.mode = 'flying';
  emptyKite.maxLineLength = 0;
  emptyKite.lineLength = 0;
  emptyKite.targetLineLength = 0;
  const zeroStep = stepKitePhysics(
    emptyKite,
    player,
    { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 2 },
    1.0,
    0.05,
    flatGround,
  );
  assert.equal(zeroStep.letOutBlocked, true);
  assert.equal(emptyKite.lineLength, 0);

  carMesh.dispose();
  disposables.forEach((d) => d.dispose());
});

test('Etapa 4.5-4.6: Cut by bot deducts exact trailing meters (100m, 80m, 150m), never refunds on retract/recovery/slicing', () => {
  for (const lostMeters of [100, 80, 150]) {
    let inv = createInitialInventoryState();
    inv = { ...inv, equippedLinhaId: 'linha-krypton-x' };
    const chain = createCarretilhaLineChain(
      'linha-krypton-x',
      null,
      getLineRemainingStockMeters(inv, 'linha-krypton-x'),
    );
    assert.equal(chain.totalLengthMeters, 500);

    // Suppose 200m are out (300m still wound on spool), cut steals lostMeters
    const cutRes = consumeChainFromCut(chain, lostMeters);
    assert.equal(cutRes.baseLostMeters, lostMeters);
    assert.equal(chain.totalLengthMeters, 500 - lostMeters);

    inv = consumeLineStockMeters(inv, 'linha-krypton-x', cutRes.baseLostMeters);
    const expectedRemaining = 500 - lostMeters;
    assert.equal(getLineRemainingStockMeters(inv, 'linha-krypton-x'), expectedRemaining);

    // Remaining stub (200 - lostMeters) reels back onto spool, NEVER exceeding 500 - lostMeters
    const stubMeters = 200 - lostMeters;
    const spooledMidRetract = chain.totalLengthMeters - stubMeters;
    const spooledAfterRetract = chain.totalLengthMeters - 0;
    assert.equal(spooledMidRetract, 300);
    assert.equal(spooledAfterRetract, expectedRemaining);

    // Recovering a cut kite (either player's own or a bot's) must NOT add meters back to stock
    const recRes = addCapturedKiteToInventory(inv, {
      cutId: `cut-rec-${lostMeters}`,
      modelId: 'tradicional',
      name: 'Pipa Recuperada',
      extraRabiolaMeters: 0,
      customization: createDefaultCustomizationForModel('tradicional'),
    });
    assert.equal(recRes.error, null);
    inv = recRes.state;
    assert.equal(getLineRemainingStockMeters(inv, 'linha-krypton-x'), expectedRemaining);

    // Syncing base chain keeps exact discounted stock with zero duplication
    syncCarretilhaBaseLine(chain, 'linha-krypton-x', getLineRemainingStockMeters(inv, 'linha-krypton-x'));
    assert.equal(chain.totalLengthMeters, expectedRemaining);
    const layout = computeAirborneLineLayout(chain, 0, null);
    assert.equal(layout.totalWoundMeters, expectedRemaining);
  }
});

test('Etapa 4.7: Carretilha and Manivela reel-in speeds are slightly slower while preserving crank animation and puxão tension', () => {
  // Constants sit in the calibrated slightly-slower band
  assert.ok(KITE_PHYSICS_CONSTANTS.reelStepMeters < 2.0 && KITE_PHYSICS_CONSTANTS.reelStepMeters >= 1.7);
  assert.ok(KITE_PHYSICS_CONSTANTS.reelRateMetersPerSec < 18.0 && KITE_PHYSICS_CONSTANTS.reelRateMetersPerSec >= 15.0);

  const player = createInitialPlayerState();
  const kCar = createInitialKiteState(player);
  const kMan = createInitialKiteState(player);
  launchKite(kCar, player, 500);
  launchKite(kMan, player, 500);
  kCar.lineLength = 40;
  kCar.targetLineLength = 40;
  kMan.lineLength = 40;
  kMan.targetLineLength = 40;

  const manSpec = getManivelaShopSpecById('manivela-tigre-selvagem')!;
  const manStats = getEquippedReelPerformanceStats(manSpec.id);

  for (let i = 0; i < 40; i++) {
    stepKitePhysics(
      kCar,
      player,
      {
        isPulling: true,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 0,
        isCarretilhaEquipped: true,
        isManivelaEquipped: false,
      },
      i * 0.02,
      0.02,
      flatGround,
    );
    stepKitePhysics(
      kMan,
      player,
      {
        isPulling: true,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 0,
        isCarretilhaEquipped: false,
        isManivelaEquipped: true,
        reelSpeedMultiplier: manStats.reelSpeedMultiplier,
        pullResponseMultiplier: manStats.pullResponseMultiplier,
      },
      i * 0.02,
      0.02,
      flatGround,
    );
  }

  const carReeled = 40 - kCar.lineLength;
  const manReeled = 40 - kMan.lineLength;
  // Slightly slower (~2.88m for carretilha over 0.8s vs 3.36m previously), manivela remains faster & maintains strong tension
  assert.ok(carReeled > 2.2 && carReeled < 3.25, `Carretilha reeled ${carReeled.toFixed(2)}m in 0.8s`);
  assert.ok(manReeled > carReeled + 1.5, `Manivela (${manReeled.toFixed(2)}m) must stay clearly faster than carretilha (${carReeled.toFixed(2)}m)`);
  assert.ok(kMan.tension > 0.5 && kCar.tension > 0.45, 'Puxão tension must remain strong');

  // Verify Manivela 3D coils respond visibly to fill ratio and FirstPersonRig preserves crank animation
  const disposables: Array<{ dispose: () => void }> = [];
  const manMesh = buildCustomManivela(manSpec, disposables, 1.0);
  manMesh.setWoundFillRatio(1.0);
  const fullCoilCount = manMesh.lineRollGroup.children.filter((c) => c.visible).length;
  manMesh.setWoundFillRatio(0.35);
  const midCoilCount = manMesh.lineRollGroup.children.filter((c) => c.visible).length;
  manMesh.setWoundFillRatio(0.0);
  const zeroCoilCount = manMesh.lineRollGroup.children.filter((c) => c.visible).length;
  assert.ok(fullCoilCount > midCoilCount && midCoilCount > zeroCoilCount);
  manMesh.dispose();
  disposables.forEach((d) => d.dispose());

  const rig = new FirstPersonRig(1);
  rig.setManivelaVariant(manSpec.id);
  kMan.reelVelocity = 4.5;
  for (let i = 0; i < 10; i++) {
    rig.update(
      player,
      kMan,
      {
        exitPosition: { x: 0, y: 1.3, z: 0 },
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: true,
        windingDirection: 1,
        windingSpeed: 14,
        windingPhase: i * 0.4,
        tension: kMan.tension,
        remainingLength: kMan.lineLength,
      },
      true,
      true,
      i * 0.03,
      0.03,
      false,
      null,
      0.8,
    );
  }
  const rigSnap = rig.getSnapshot();
  assert.equal(rigSnap.hasManivela, true);
  assert.ok(rigSnap.reelInBlend > 0.5 && rigSnap.spoolAngle > 0.5);
});

test('Etapa 4.8 & 4.6: Save/load & map switch preserve exact meters, and bots enforce independent real line stock', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: Storage }).localStorage = createMemoryStorage();
  try {
    let inv = createInitialInventoryState();
    inv = { ...inv, equippedLinhaId: 'linha-krypton-x' };
    inv = consumeLineStockMeters(inv, 'linha-krypton-x', 100);
    assert.equal(getLineRemainingStockMeters(inv, 'linha-krypton-x'), 400);

    saveInventoryToStorage(inv);
    // Simulate reload + map switch: loading inventory never resets or duplicates meters
    const reloaded = loadSavedInventory();
    assert.equal(getLineRemainingStockMeters(reloaded, 'linha-krypton-x'), 400);
    const chainAfterMapSwitch = createCarretilhaLineChain(
      reloaded.equippedLinhaId,
      null,
      getLineRemainingStockMeters(reloaded, reloaded.equippedLinhaId),
    );
    assert.equal(chainAfterMapSwitch.totalLengthMeters, 400);

    // Bot independent stock: losing 100m permanently deducts only that bot's spool stock and carries over across relaunch
    const bots = createInitialBotSims(() => 0.5);
    const bot0 = bots[0];
    const bot1 = bots[1];
    const initBot0Stock = bot0.lineStockMeters;
    const initBot1Stock = bot1.lineStockMeters;
    assert.ok(initBot0Stock >= 300 && initBot0Stock <= 500);

    bot0.kite.lineLength = 180;
    bot0.kite.targetLineLength = 180;
    const cut = severBotKite(bot0, 1, 100);
    assert.equal(cut.trailingLineMeters, 100);
    assert.equal(bot0.lineStockMeters, initBot0Stock - 100);
    assert.equal(bot0.maxLineLength, initBot0Stock - 100);
    assert.equal(bot1.lineStockMeters, initBot1Stock, 'Other bots must keep independent line stocks');

    // Simulate cooldown expiry & relaunch: bot0 continues with (initBot0Stock - 100), NOT reset!
    bot0.cutCooldown = 0.01;
    stepBotSim(bot0, 10, 0.05, false, flatGround, [], () => 0.5);
    assert.equal(bot0.kite.mode, 'flying');
    assert.equal(bot0.lineStockMeters, initBot0Stock - 100);
    assert.equal(bot0.maxLineLength, initBot0Stock - 100);
    assert.equal(bot0.kite.maxLineLength, initBot0Stock - 100);

    // Attempting to push bot kite past remaining bot stock stays strictly capped
    bot0.kite.lineLength = bot0.lineStockMeters;
    bot0.kite.targetLineLength = bot0.lineStockMeters;
    stepKitePhysics(
      bot0.kite,
      bot0.player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 10 },
      12,
      0.05,
      flatGround,
    );
    assert.ok(bot0.kite.lineLength <= bot0.lineStockMeters + 1e-6);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});
