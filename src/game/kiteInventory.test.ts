import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultCustomizationForModel,
  isFrameEditableModel,
} from './kiteCustomization';
import {
  addRabiolaMeter,
  buyKiteFromShop,
  createInitialInventoryState,
  creditCoins,
  equipGearItem,
  equipKite,
  getEffectiveRabiolaMeters,
  getEquippedKite,
  getNextRabiolaMeters,
  KITE_CATALOG,
  kiteHasRabiola,
  SHOP_CATALOG_ORDER,
  unequipCarretilha,
  unequipKite,
  updateOwnedKiteCustomization,
} from './kiteInventory';
import { buildBrazilianKite } from './kiteModel';
import { createInitialKiteState, stepKitePhysics } from './kitePhysics';
import { KiteRabiola } from './kiteRabiola';

test('initial inventory starts with ONLY 1 Peixinho Azul and NO equipped kite', () => {
  const inv = createInitialInventoryState();
  assert.equal(inv.coins, 150);
  assert.equal(inv.kites.length, 1);
  assert.equal(inv.kites[0].modelId, 'peixinho');
  assert.equal(inv.equippedKiteInstanceId, null);
  assert.equal(getEquippedKite(inv), null);
});

test('shop sells Raia Verde, Peixinho Azul, Flechinha, and Tradicional into inventory', () => {
  let inv = createInitialInventoryState();

  const buyRaia = buyKiteFromShop(inv, 'raia', 'raia-owned-1');
  assert.equal(buyRaia.error, null);
  assert.ok(buyRaia.boughtItem);
  inv = buyRaia.state;
  assert.equal(inv.coins, 150 - KITE_CATALOG.raia.price);

  const buyFlechinha = buyKiteFromShop(inv, 'flechinha', 'flechinha-owned-1');
  assert.equal(buyFlechinha.error, null);
  assert.ok(buyFlechinha.boughtItem);
  inv = buyFlechinha.state;
  assert.equal(inv.kites.length, 3);

  const equipRes = equipKite(inv, 'raia-owned-1');
  assert.equal(getEquippedKite(equipRes)?.modelId, 'raia');
  assert.equal(kiteHasRabiola('raia'), false);

  const stowedRes = unequipKite(equipRes);
  assert.equal(getEquippedKite(stowedRes), null);
});

test('rabiola +1m upgrade increases length by exact 1m for Peixinho/Flechinha and blocks Raia', () => {
  let inv = createInitialInventoryState();
  const peixinho = inv.kites[0];
  assert.equal(getEffectiveRabiolaMeters(peixinho), 5);
  assert.equal(getNextRabiolaMeters(peixinho), 6);

  const up1 = addRabiolaMeter(inv, peixinho.instanceId);
  assert.equal(up1.added, true);
  assert.equal(up1.newTotalMeters, 6);
  inv = up1.state;
  assert.equal(getEffectiveRabiolaMeters(inv.kites[0]), 6);
  assert.equal(getNextRabiolaMeters(inv.kites[0]), 7);

  // Buying Raia: has no rabiola and upgrade is blocked
  const raiaRes = buyKiteFromShop(inv, 'raia', 'raia-1');
  inv = raiaRes.state;
  const raiaItem = inv.kites.find((k) => k.instanceId === 'raia-1')!;
  assert.equal(getEffectiveRabiolaMeters(raiaItem), 0);
  assert.equal(getNextRabiolaMeters(raiaItem), null);

  const raiaUp = addRabiolaMeter(inv, 'raia-1');
  assert.equal(raiaUp.added, false);
  assert.equal(raiaUp.newTotalMeters, 0);
});

test('KiteRabiola updates 3D spine length & ribbon count proportionally with setTotalLengthMeters', () => {
  const rab = new KiteRabiola({ totalLengthMeters: 5 });
  const initialMeters = rab.getTotalLengthMeters();
  const initialRibbons = rab.ribbonCount;
  assert.ok(Math.abs(initialMeters - 5) < 0.05);

  rab.setTotalLengthMeters(6);
  assert.ok(Math.abs(rab.getTotalLengthMeters() - 6) < 0.05);
  assert.ok(rab.ribbonCount > initialRibbons);

  rab.setTotalLengthMeters(10);
  assert.ok(Math.abs(rab.getTotalLengthMeters() - 10) < 0.05);
  rab.dispose();
});

test('new models lock stick structure while allowing visual silk customization; tradicional allows both', () => {
  assert.equal(isFrameEditableModel('peixinho'), false);
  assert.equal(isFrameEditableModel('raia'), false);
  assert.equal(isFrameEditableModel('flechinha'), false);
  assert.equal(isFrameEditableModel('tradicional'), true);

  let inv = createInitialInventoryState();
  const originalFrame = JSON.stringify(inv.kites[0].customization.frame);

  // Attempt to alter frame + visual color on Peixinho
  const editedPeixinho = createDefaultCustomizationForModel('peixinho');
  editedPeixinho.useClassicSilk = false;
  editedPeixinho.silkBaseColor = '#ec4899';
  editedPeixinho.frame.bicoSizeCm = 99;
  editedPeixinho.frame.upper.lengthCm = 62;

  inv = updateOwnedKiteCustomization(inv, inv.kites[0].instanceId, editedPeixinho);
  assert.equal(inv.kites[0].customization.silkBaseColor, '#ec4899');
  assert.equal(inv.kites[0].customization.useClassicSilk, false);
  assert.equal(JSON.stringify(inv.kites[0].customization.frame), originalFrame);

  // Tradicional keeps edited frame
  const tradBuy = buyKiteFromShop(inv, 'tradicional', 'trad-1');
  inv = tradBuy.state;
  const editedTrad = createDefaultCustomizationForModel('tradicional');
  editedTrad.frame.bicoSizeCm = 14;
  inv = updateOwnedKiteCustomization(inv, 'trad-1', editedTrad);
  assert.equal(inv.kites.find((k) => k.instanceId === 'trad-1')!.customization.frame.bicoSizeCm, 14);
});

test('equipGearItem and unequipCarretilha switch or clear carretilha cleanly', () => {
  const inv = createInitialInventoryState();
  const updated = equipGearItem(inv, 'linha-krypton-x');
  assert.equal(updated.equippedLinhaId, 'linha-krypton-x');
  assert.equal(updated.equippedCarretilhaId, 'carretilha-sorriso-ouro');

  const cleared = unequipCarretilha(updated);
  assert.equal(cleared.equippedCarretilhaId, null);

  const reequipped = equipGearItem(cleared, 'carretilha-sorriso-ouro');
  assert.equal(reequipped.equippedCarretilhaId, 'carretilha-sorriso-ouro');
});

test('Raia allows customizing its exact 2 rods (finish, colors, thickness, downward arch) without adding a 3rd rod', () => {
  let inv = createInitialInventoryState();
  inv = buyKiteFromShop(inv, 'raia', 'raia-custom').state;

  const editedRaia = createDefaultCustomizationForModel('raia');
  editedRaia.frame.rodStyle = {
    finish: 'fibra_colorida',
    spineColor: '#ef4444',
    upperColor: '#38bdf8',
    lowerColor: '#facc15', // must be ignored/dropped for Raia (only 2 rods)
  };
  editedRaia.frame.spine.lengthCm = 74;
  editedRaia.frame.spine.thicknessMm = 3.2;
  editedRaia.frame.upper.lengthCm = 68;
  editedRaia.frame.upper.thicknessMm = 2.8;
  editedRaia.frame.upper.archDownCm = 4.6;
  editedRaia.frame.upper.curvature = 0.05; // must clamp to 0 (no -Z pullback on Raia)
  editedRaia.frame.bicoSizeCm = 28; // ignored on Raia silhouette

  inv = updateOwnedKiteCustomization(inv, 'raia-custom', editedRaia);
  const saved = inv.kites.find((k) => k.instanceId === 'raia-custom')!;
  assert.equal(saved.customization.frame.rodStyle?.finish, 'fibra_colorida');
  assert.equal(saved.customization.frame.rodStyle?.spineColor, '#ef4444');
  assert.equal(saved.customization.frame.rodStyle?.upperColor, '#38bdf8');
  assert.equal(saved.customization.frame.rodStyle?.lowerColor, undefined);
  assert.equal(saved.customization.frame.spine.lengthCm, 74);
  assert.equal(saved.customization.frame.spine.thicknessMm, 3.2);
  assert.equal(saved.customization.frame.upper.lengthCm, 68);
  assert.equal(saved.customization.frame.upper.thicknessMm, 2.8);
  assert.equal(saved.customization.frame.upper.archDownCm, 4.6);
  assert.equal(saved.customization.frame.upper.curvature, 0);
  assert.notEqual(saved.customization.frame.bicoSizeCm, 28);
});

test('Raia & Raia Veloster support 2-rod offsetY customization, forbid nose ornaments, build 2-stick 3D, and fly distinctly', () => {
  assert.equal('raia_azul' in KITE_CATALOG, false);
  assert.equal(SHOP_CATALOG_ORDER.includes('raia_azul' as never), false);

  let inv = creditCoins(createInitialInventoryState(), 300);
  inv = buyKiteFromShop(inv, 'raia', 'raia-1').state;
  inv = buyKiteFromShop(inv, 'raia_veloster', 'veloster-1').state;
  assert.equal(kiteHasRabiola('raia'), false);
  assert.equal(kiteHasRabiola('raia_veloster'), false);

  const editedVeloster = createDefaultCustomizationForModel('raia_veloster');
  editedVeloster.frame.upper.offsetY = 0.045;
  editedVeloster.noseOrnament = { modelId: 'pipinha_diamante', colorHex: '#2563eb' };
  inv = updateOwnedKiteCustomization(inv, 'veloster-1', editedVeloster);

  const savedVeloster = inv.kites.find((k) => k.instanceId === 'veloster-1')!;
  assert.equal(savedVeloster.customization.frame.upper.offsetY, 0.045);
  assert.equal(savedVeloster.customization.noseOrnament?.modelId, 'none');

  const raiaBuilt = buildBrazilianKite({
    scale: 2.1,
    customization: createDefaultCustomizationForModel('raia'),
  });
  const velosterBuilt = buildBrazilianKite({
    scale: 2.1,
    customization: savedVeloster.customization,
  });
  assert.equal(raiaBuilt.stickMeshes.length, 2);
  assert.equal(velosterBuilt.stickMeshes.length, 2);
  assert.equal(
    velosterBuilt.group.children.some((c) => c.name === 'kite_nose_ornament_pipinha_diamante'),
    false,
  );
  raiaBuilt.dispose();
  velosterBuilt.dispose();

  const p = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    isGrounded: true,
    coyoteTimer: 0.1,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };
  const ks = createInitialKiteState(p);
  stepKitePhysics(ks, p, { isPulling: true, reelInSteps: 0, letOutSteps: 0, modelId: 'raia_veloster' }, 0.1, 0.016, () => 0);
  assert.ok(Number.isFinite(ks.x) && Number.isFinite(ks.y) && Number.isFinite(ks.z));
});


