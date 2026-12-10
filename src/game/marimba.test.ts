import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultCustomization } from './kiteCustomization.ts';
import type { CutKiteEntityState } from './kiteCruzo.ts';
import {
  buyMarimbaFromShop,
  createInitialInventoryState,
  equipGearItem,
  equipMarimba,
  getEquippedMarimba,
  loadSavedInventory,
  saveInventoryToStorage,
  unequipCarretilha,
  unequipMarimba,
} from './kiteInventory.ts';
import { createDefaultPlayerAppearance } from './characterAppearance.ts';
import { buildHumanCharacterRig } from './humanCharacterRig.ts';
import {
  getMarimbaColorById,
  getMarimbaSpecById,
  MARIMBA_CATALOG,
  MARIMBA_COLOR_CATALOG,
  type MarimbaColorId,
} from './marimbaCatalog.ts';
import {
  buildMarimbaModel,
  buildMarimbaProjectileVisual,
} from './marimbaModels.ts';
import {
  createMarimbaPhysicsState,
  MARIMBA_ROPE_NODE_COUNT,
  releaseMarimbaThrow,
  startMarimbaCharge,
  startMarimbaReel,
  stepMarimbaPhysics,
} from './marimbaPhysics.ts';
import type { ForestKiteState } from './forestKites.ts';
import type { BoxCollider } from './types.ts';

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
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function createCutKite(overrides: Partial<CutKiteEntityState> = {}): CutKiteEntityState {
  return {
    cutId: 'cut-marimba-1',
    botId: 'bot-marimba-1',
    botName: 'Pipeiro Teste',
    modelId: 'tradicional',
    kiteName: 'Pipa Dourada Voada',
    customization: createDefaultCustomization(),
    rabiolaMeters: 6,
    x: 0,
    y: 2.2,
    z: -9,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    cutElapsed: 1,
    hasLanded: false,
    collected: false,
    swayPhase: 0,
    ageAfterLanding: 0,
    trailingLineMeters: 8,
    kiteScale: 2.1,
    ...overrides,
  };
}

test('1 & 2. Compra de diferentes marimbas com preços variados e seleção das 10 cores de nylon', () => {
  assert.equal(MARIMBA_CATALOG.length, 4);
  const prices = MARIMBA_CATALOG.map((m) => m.price);
  assert.equal(new Set(prices).size, 4, 'Todas as marimbas devem ter preços distintos');
  for (let i = 1; i < MARIMBA_CATALOG.length; i++) {
    assert.ok(MARIMBA_CATALOG[i].price > MARIMBA_CATALOG[i - 1].price);
    assert.ok(MARIMBA_CATALOG[i].maxRangeMeters > MARIMBA_CATALOG[i - 1].maxRangeMeters);
  }

  const expectedColors: MarimbaColorId[] = [
    'preta',
    'branca',
    'vermelha',
    'azul',
    'verde',
    'amarela',
    'rosa',
    'laranja',
    'roxa',
    'colorida',
  ];
  assert.equal(MARIMBA_COLOR_CATALOG.length, expectedColors.length);
  for (const cid of expectedColors) {
    assert.equal(getMarimbaColorById(cid).id, cid);
  }

  let inv = createInitialInventoryState();
  inv.coins = 300;

  const buySimple = buyMarimbaFromShop(inv, 'marimba-lata-simples', 'vermelha');
  assert.equal(buySimple.error, null);
  assert.ok(buySimple.boughtItem);
  assert.equal(buySimple.boughtItem.specId, 'marimba-lata-simples');
  assert.equal(buySimple.boughtItem.colorId, 'vermelha');
  assert.equal(buySimple.state.coins, 300 - 22);

  inv = buySimple.state;
  const buyMestra = buyMarimbaFromShop(inv, 'marimba-mestra-cnc', 'colorida');
  assert.equal(buyMestra.error, null);
  assert.ok(buyMestra.boughtItem);
  assert.equal(buyMestra.boughtItem.specId, 'marimba-mestra-cnc');
  assert.equal(buyMestra.boughtItem.colorId, 'colorida');
  assert.equal(buyMestra.state.coins, 300 - 22 - 115);

  // Cada marimba comprada mantém sua própria cor original
  assert.equal(buyMestra.state.ownedMarimbas.length, 2);
  assert.equal(buyMestra.state.ownedMarimbas[0].colorId, 'vermelha');
  assert.equal(buyMestra.state.ownedMarimbas[1].colorId, 'colorida');

  // Bloqueia compra sem saldo suficiente
  const poorInv = { ...createInitialInventoryState(), coins: 10 };
  const failBuy = buyMarimbaFromShop(poorInv, 'marimba-carretel-reforcado', 'azul');
  assert.ok(failBuy.error);
  assert.equal(failBuy.state.ownedMarimbas.length, 0);
});

test('3. Inventário de Marimbas: equipar/desequipar, bloquear não-compradas e preservar carretilha/tubinho', () => {
  let inv = createInitialInventoryState();
  inv.coins = 200;

  // Equipar carretilha e linha existentes antes de comprar marimba
  const beforeCarretilha = inv.equippedCarretilhaId;
  const beforeLinha = inv.equippedLinhaId;

  const r1 = buyMarimbaFromShop(inv, 'marimba-carretel-reforcado', 'azul');
  assert.equal(r1.error, null);
  const r2 = buyMarimbaFromShop(r1.state, 'marimba-carretel-pro', 'roxa');
  assert.equal(r2.error, null);
  inv = r2.state;

  // Marimba é equipamento independente: NÃO substitui carretilha nem linha/tubinho
  assert.equal(inv.equippedCarretilhaId, beforeCarretilha);
  assert.equal(inv.equippedLinhaId, beforeLinha);

  // Também funciona sem carretilha (modo tubinho)
  inv = unequipCarretilha(inv);
  assert.equal(inv.equippedCarretilhaId, null);
  assert.ok(inv.equippedMarimbaInstanceId);

  // Não permite equipar marimba que o jogador não comprou
  const forged = equipMarimba(inv, 'marimba-nao-comprada-999');
  assert.equal(forged.equippedMarimbaInstanceId, inv.equippedMarimbaInstanceId);

  // Alterna para a primeira marimba comprada (azul) e desequipa
  const firstId = inv.ownedMarimbas[0].instanceId;
  inv = equipMarimba(inv, firstId);
  assert.equal(getEquippedMarimba(inv)?.colorId, 'azul');

  inv = unequipMarimba(inv);
  assert.equal(getEquippedMarimba(inv), null);

  // Re-equipar carretilha não apaga marimbas do inventário
  inv = equipGearItem(inv, 'carretilha-simples');
  assert.equal(inv.ownedMarimbas.length, 2);
});

test('4. Modelo 3D procedural da Marimba (lata e carretel) e acoplamento na mão do personagem 3P', () => {
  const lataModel = buildMarimbaModel({ specId: 'marimba-lata-simples', colorId: 'verde' });
  const carretelModel = buildMarimbaModel({ specId: 'marimba-mestra-cnc', colorId: 'colorida' });

  assert.ok(lataModel.group.children.length >= 4);
  assert.ok(lataModel.woundCoilsGroup.children.length >= 6);
  assert.ok(carretelModel.group.children.length >= 4);
  assert.ok(carretelModel.woundCoilsGroup.children.length >= 8);

  const fullRadiusScale = lataModel.woundCoilsGroup.scale.x;
  lataModel.setWoundFillRatio(0.3);
  assert.ok(lataModel.woundCoilsGroup.scale.x < fullRadiusScale);
  lataModel.setShowHangingTip(false);
  assert.equal(lataModel.restingTipGroup.visible, false);

  const proj = buildMarimbaProjectileVisual('marimba-carretel-pro', 'laranja');
  assert.ok(proj.group.children.length >= 3);

  const charRig = buildHumanCharacterRig({
    appearance: createDefaultPlayerAppearance(),
  });
  charRig.setMarimbaAppearance('marimba-carretel-reforcado', 'rosa', true, 0.85);
  const marimbaMount = charRig.group.getObjectByName('left_hand_marimba_mount');
  assert.ok(marimbaMount);
  assert.equal(marimbaMount.visible, true);
  assert.ok(marimbaMount.children.length > 0);
  charRig.updateAnchorMatrices(false);
  assert.ok(Number.isFinite(charRig.marimbaExitWorld.y));

  lataModel.dispose();
  carretelModel.dispose();
  proj.dispose();
  charRig.dispose();
});

test('5 & 6. Animação de preparo/arremesso, física da linha de nylon, limite de alcance e colisão sólida', () => {
  const spec = getMarimbaSpecById('marimba-lata-simples')!; // maxRange = 15m
  assert.ok(spec);
  const phys = createMarimbaPhysicsState({ x: 0, y: 1.4, z: 0 });

  assert.equal(startMarimbaCharge(phys), true);
  assert.equal(phys.phase, 'charging');

  for (let i = 0; i < 20; i++) {
    stepMarimbaPhysics(phys, {
      spec,
      handOrigin: { x: 0, y: 1.4, z: 0 },
      aimDir: { x: 0, y: 0.25, z: -1 },
      isChargingHeld: true,
      isReelingHeld: false,
      reelPulseTriggered: false,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      groundHeightFn: () => 0,
      dt: 0.03,
    });
  }
  assert.ok(phys.chargeAlpha > 0.7);

  const thrown = releaseMarimbaThrow(
    phys,
    spec,
    { x: 0, y: 1.4, z: 0 },
    { x: 0, y: 0.25, z: -1 },
  );
  assert.equal(thrown, true);
  assert.equal(phys.phase, 'flying');

  // Simular voo até o alcance máximo: a linha não pode exceder maxRangeMeters
  for (let i = 0; i < 120; i++) {
    stepMarimbaPhysics(phys, {
      spec,
      handOrigin: { x: 0, y: 1.4, z: 0 },
      aimDir: { x: 0, y: 0.25, z: -1 },
      isChargingHeld: false,
      isReelingHeld: false,
      reelPulseTriggered: false,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      groundHeightFn: () => 0,
      dt: 0.025,
    });
  }
  assert.equal(phys.nodePositions.length, MARIMBA_ROPE_NODE_COUNT);
  assert.ok(phys.deployedLengthMeters <= spec.maxRangeMeters + 0.05);
  assert.ok(phys.tipPos.y >= 0.02, 'Peso da marimba não deve atravessar o chão');

  // Colisão com personagem (NPC) e parede (BoxCollider) sem atravessar
  const npcPhys = createMarimbaPhysicsState({ x: 0, y: 1.4, z: 0 });
  startMarimbaCharge(npcPhys);
  releaseMarimbaThrow(npcPhys, spec, { x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: -1 });
  let hitNpc = false;
  for (let i = 0; i < 40; i++) {
    const res = stepMarimbaPhysics(npcPhys, {
      spec,
      handOrigin: { x: 0, y: 1.4, z: 0 },
      aimDir: { x: 0, y: 0, z: -1 },
      isChargingHeld: false,
      isReelingHeld: false,
      reelPulseTriggered: false,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      characters: [{ id: 'bot-1', x: 0, y: 0, z: -3.2, radius: 0.45, height: 1.8 }],
      groundHeightFn: () => 0,
      dt: 0.02,
    });
    if (res.justHitObstacle && res.hitKind === 'character') hitNpc = true;
    // Tip never penetrates character center at z=-3.2 while moving forward
    assert.ok(npcPhys.tipPos.z > -3.55, 'Peso não deve atravessar personagem');
  }
  assert.equal(hitNpc, true);

  const wallPhys = createMarimbaPhysicsState({ x: 0, y: 1.4, z: 0 });
  const wall: BoxCollider = { id: 'wall-1', minX: -2, maxX: 2, minY: 0, maxY: 6, minZ: -4.2, maxZ: -3.5 };
  startMarimbaCharge(wallPhys);
  releaseMarimbaThrow(wallPhys, spec, { x: 0, y: 1.4, z: 0 }, { x: 0, y: 0.05, z: -1 });
  let hitWall = false;
  for (let i = 0; i < 40; i++) {
    const res = stepMarimbaPhysics(wallPhys, {
      spec,
      handOrigin: { x: 0, y: 1.4, z: 0 },
      aimDir: { x: 0, y: 0.05, z: -1 },
      isChargingHeld: false,
      isReelingHeld: false,
      reelPulseTriggered: false,
      trees: [],
      boxColliders: [wall],
      cylinderColliders: [],
      groundHeightFn: () => 0,
      dt: 0.02,
    });
    if (res.justHitObstacle && res.hitKind === 'structure') hitWall = true;
    assert.ok(wallPhys.tipPos.z >= -3.52, 'Peso não deve atravessar parede sólida');
  }
  assert.equal(hitWall, true);
});

test('7. Recuperação progressiva de pipas avoadas e presas em árvores (sem teleporte)', () => {
  const spec = getMarimbaSpecById('marimba-mestra-cnc')!; // 35m range
  assert.ok(spec);
  const handOrigin = { x: 0, y: 1.4, z: 0 };

  // Caso A: Pipa cortada voando baixo com linha pendente ao alcance
  const cutKite = createCutKite({ x: 0, y: 3.4, z: -8.5, hasLanded: false });
  const trailing = new Float32Array([
    0, 3.4, -8.5,
    0, 2.7, -8.1,
    0, 2.0, -7.8,
  ]);

  const phys = createMarimbaPhysicsState(handOrigin);
  startMarimbaCharge(phys);
  phys.chargeAlpha = 0.72;
  releaseMarimbaThrow(phys, spec, handOrigin, { x: 0, y: 0.25, z: -1 });

  let hooked = false;
  for (let i = 0; i < 60; i++) {
    const res = stepMarimbaPhysics(phys, {
      spec,
      handOrigin,
      aimDir: { x: 0, y: 0.25, z: -1 },
      isChargingHeld: false,
      isReelingHeld: false,
      reelPulseTriggered: false,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      cutKites: [{ cutState: cutKite, trailingPositions: trailing, trailingNodeCount: 3 }],
      groundHeightFn: () => 0,
      dt: 0.025,
    });
    if (res.justHookedKiteName) {
      hooked = true;
      break;
    }
  }
  assert.equal(hooked, true, 'Marimba deve laçar a pipa avoada/linha');
  assert.equal(phys.hookedCutId, cutKite.cutId);

  // Garantir que NÃO teleporta instantaneamente ao jogador
  const distAfterHook = Math.hypot(cutKite.x - handOrigin.x, cutKite.z - handOrigin.z);
  assert.ok(distAfterHook > 4.0, 'Pipa laçada não deve teleportar imediatamente');

  // Recolher fisicamente passo a passo até chegar às mãos do jogador
  startMarimbaReel(phys);
  let arrived = false;
  let prevDist = distAfterHook;
  for (let i = 0; i < 160; i++) {
    const res = stepMarimbaPhysics(phys, {
      spec,
      handOrigin,
      aimDir: { x: 0, y: 0.25, z: -1 },
      isChargingHeld: false,
      isReelingHeld: true,
      reelPulseTriggered: i % 12 === 0,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      cutKites: [{ cutState: cutKite, trailingPositions: trailing, trailingNodeCount: 3 }],
      groundHeightFn: () => 0,
      dt: 0.03,
    });
    const curDist = Math.hypot(cutKite.x - handOrigin.x, cutKite.z - handOrigin.z);
    assert.ok(curDist <= prevDist + 0.2, 'Pipa deve aproximar gradualmente durante o recolhimento');
    prevDist = curDist;
    if (res.arrivedCutKite) {
      arrived = true;
      break;
    }
  }
  assert.equal(arrived, true, 'Pipa deve chegar ao jogador apenas após ser recolhida');

  // Caso B: Pipa presa em galho de árvore desenrosca com puxões da Marimba
  const snaggedFk: ForestKiteState = {
    id: 'fk-tree-1',
    name: 'Raia da Mata',
    modelId: 'raia_azul',
    colorHex: '#2563eb',
    accentHex: '#facc15',
    x: 0,
    y: 4.6,
    z: -7.5,
    vx: 0,
    vy: 0,
    vz: 0,
    status: 'snagged',
    snagTier: 'low',
    snagHeightAboveGround: 4.6,
    lineTrailX: 0,
    lineTrailY: 2.5,
    lineTrailZ: -6.8,
    rotationY: 0,
    damaged: false,
  };

  const fkPhys = createMarimbaPhysicsState(handOrigin);
  startMarimbaCharge(fkPhys);
  fkPhys.chargeAlpha = 0.78;
  releaseMarimbaThrow(fkPhys, spec, handOrigin, { x: 0, y: 0.42, z: -1 });

  let fkHooked = false;
  for (let i = 0; i < 60; i++) {
    const res = stepMarimbaPhysics(fkPhys, {
      spec,
      handOrigin,
      aimDir: { x: 0, y: 0.42, z: -1 },
      isChargingHeld: false,
      isReelingHeld: false,
      reelPulseTriggered: false,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      forestKites: [snaggedFk],
      groundHeightFn: () => 0,
      dt: 0.025,
    });
    if (res.justHookedKiteName) {
      fkHooked = true;
      break;
    }
  }
  assert.equal(fkHooked, true);
  assert.equal(fkPhys.phase, 'snagged_target');

  let freed = false;
  for (let i = 0; i < 60; i++) {
    const res = stepMarimbaPhysics(fkPhys, {
      spec,
      handOrigin,
      aimDir: { x: 0, y: 0.42, z: -1 },
      isChargingHeld: false,
      isReelingHeld: true,
      reelPulseTriggered: true,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      forestKites: [snaggedFk],
      groundHeightFn: () => 0,
      dt: 0.03,
    });
    if (res.freedSnaggedForestKite) {
      freed = true;
      break;
    }
  }
  assert.equal(freed, true);
  assert.notEqual(snaggedFk.status, 'snagged');
});

test('8. Salvamento e carregamento persistente das compras e marimba equipada no localStorage', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: createMemoryStorage(),
  };

  try {
    let inv = createInitialInventoryState();
    inv.coins = 250;
    const b1 = buyMarimbaFromShop(inv, 'marimba-carretel-pro', 'rosa');
    assert.equal(b1.error, null);
    inv = b1.state;

    const b2 = buyMarimbaFromShop(inv, 'marimba-lata-simples', 'preta');
    assert.equal(b2.error, null);
    inv = equipMarimba(b2.state, b1.boughtItem!.instanceId);

    saveInventoryToStorage(inv);
    const loaded = loadSavedInventory();

    assert.equal(loaded.coins, inv.coins);
    assert.equal(loaded.ownedMarimbas.length, 2);
    assert.equal(loaded.ownedMarimbas[0].specId, 'marimba-carretel-pro');
    assert.equal(loaded.ownedMarimbas[0].colorId, 'rosa');
    assert.equal(loaded.ownedMarimbas[1].specId, 'marimba-lata-simples');
    assert.equal(loaded.ownedMarimbas[1].colorId, 'preta');
    assert.equal(loaded.equippedMarimbaInstanceId, b1.boughtItem!.instanceId);
    assert.equal(getEquippedMarimba(loaded)?.colorId, 'rosa');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
