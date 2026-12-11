import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  CANAVIAL_BOUNDS,
  estradaCanavialCenterZ,
  getCaneVegetationAt,
} from './pipaoRabioludoLayout';
import {
  COLLECTOR_VEHICLE_CHOICES,
  createCollectorBotSimState,
  findSafeRoadParkingSpot,
  isCarPositionSafeAndClear,
  isFootPositionClearOfObstacles,
  stepCollectorBotSimulation,
} from './canavialCollectorBots';
import { computeReelWoundFillRatio } from './botCarretilha';
import {
  createCutKiteFromPlayerState,
  createInitialCruzoState,
  createInitialMultiCruzoState,
  createInitialMultiRabiolaSnagState,
  createInitialRabiolaSnagState,
  stepMultiCruzoSystem,
  stepMultiRabiolaSnagSystem,
  stepRabiolaSnagSystem,
  transferMultiSnagToCutKite,
  type CruzoStepCandidate,
  type CutKiteEntityState,
  type RabiolaSnagCandidate,
} from './kiteCruzo';
import {
  createDefaultCustomizationForModel,
  NOSE_ORNAMENT_LIMITS,
  normalizeNoseOrnament,
  supportsNoseOrnament,
} from './kiteCustomization';
import {
  buyLinhaFromShop,
  consumeLineStockMeters,
  createInitialInventoryState,
  getLineRemainingStockMeters,
  loadSavedInventory,
  refillLinhaFromShop,
  saveInventoryToStorage,
  setLineRemainingStockMeters,
  updateOwnedKiteCustomization,
} from './kiteInventory';
import { getLineTypeSpec } from './kiteLineTypes';
import { buildBrazilianKite } from './kiteModel';
import {
  createInitialKiteState,
  launchKite,
  stepKitePhysics,
} from './kitePhysics';
import {
  createCollectorBotFromPreset,
  deleteEntityFromMap,
  duplicateEntityInMap,
  EDITOR_CATALOG,
  pickEntityAtWorldPoint,
} from './mapEditor';
import { resolveTailConfig } from './tailConfig';
import { TailPhysics } from './TailPhysics';
import { RABIOLA_LOD_TUNING, TailRenderer } from './TailRenderer';
import type { BoxCollider, CylinderCollider, TreeSpec } from './types';
import { buildDefaultWorldMap } from './worldLayout';
import { cloneWorldMapDocument, validateWorldMapDocument } from './worldMapData';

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

function makeDummyPlayer(x = 0, z = 20) {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    isGrounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };
}

function makeLineSegmentArray(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  count = 24,
): Float32Array {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    arr[i * 3] = ax + (bx - ax) * t;
    arr[i * 3 + 1] = ay + (by - ay) * t;
    arr[i * 3 + 2] = az + (bz - az) * t;
  }
  return arr;
}

function makeTestCutKite(id: string, x: number, y: number, z: number): CutKiteEntityState {
  const cust = createDefaultCustomizationForModel('tradicional');
  return {
    cutId: id,
    botId: `bot-${id}`,
    botName: `Pipeiro ${id}`,
    modelId: 'tradicional',
    kiteName: `Pipão ${id}`,
    customization: cust,
    rabiolaMeters: 12,
    kiteScale: 2.2,
    lineId: 'linha-comum',
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.4,
    roll: 0,
    cutElapsed: 0.5,
    hasLanded: false,
    collected: false,
    swayPhase: 0.5,
    ageAfterLanding: 0,
    trailingLineMeters: 14,
  };
}

// =========================================================================
// 1. DECIDIR SE QUERO FATIAR UMA PIPA APARADA (SEM AUTO-SOLTURA E SEM CORTE FALSO)
// =========================================================================

test('1. Pipa aparada permanece presa indefinidamente sem puxão forte e só fatia com puxão forte real', () => {
  const player = makeDummyPlayer(0, 20);
  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.x = 0;
  playerKite.y = 26;
  playerKite.z = -10;
  playerKite.lineLength = 40;
  playerKite.tension = 0.25;
  playerKite.isPulling = false;
  playerKite.desbiqueActive = true;

  const playerLinePos = makeLineSegmentArray(0, 1.3, 20, 0, 26, -10, 28);
  const cut = makeTestCutKite('aparo-1', 0, 14, 5);
  const rabPos = makeLineSegmentArray(0, 14, 5, 0, 11, 6.5, 16);

  const snag = createInitialRabiolaSnagState();
  const cands: RabiolaSnagCandidate[] = [
    {
      mode: 'cut_voada',
      targetId: cut.cutId,
      targetName: cut.kiteName,
      cutKite: cut,
      rabiolaPositions: rabPos,
      rabiolaCount: 16,
    },
  ];

  // Initial snag contact
  const first = stepRabiolaSnagSystem(
    snag,
    createInitialCruzoState(),
    playerKite,
    playerLinePos,
    0,
    28,
    'linha-chilena-5x',
    cands,
    0.05,
    { playerReelingIn: false },
  );
  assert.equal(first.active, true);
  assert.equal(cut.hookedToPlayer, true);

  // Stay slack/idle for 14 seconds -> MUST NOT auto-release!
  for (let i = 0; i < 280; i++) {
    playerKite.tension = 0.22;
    playerKite.isPulling = false;
    playerKite.reelVelocity = 0;
    const step = stepRabiolaSnagSystem(
      snag,
      createInitialCruzoState(),
      playerKite,
      playerLinePos,
      0,
      28,
      'linha-chilena-5x',
      cands,
      0.05,
      { playerReelingIn: false },
    );
    assert.equal(step.active, true, 'Pipa aparada não pode se soltar automaticamente');
    assert.equal(step.slicedFreeCutId ?? null, null);
    assert.equal(step.justReleased, false);
  }

  // Brief tap / weak tension pull -> MUST NOT slice free!
  playerKite.isPulling = true;
  playerKite.tension = 0.35;
  const tapRes = stepRabiolaSnagSystem(
    snag,
    createInitialCruzoState(),
    playerKite,
    playerLinePos,
    0,
    28,
    'linha-chilena-5x',
    cands,
    0.05,
    { playerReelingIn: false },
  );
  assert.equal(tapRes.active, true);
  assert.equal(tapRes.slicedFreeCutId ?? null, null);
  assert.equal(snag.slicePullStress, 0);

  // Sustained genuine strong pull ("puxão muito forte"): high tension + active pulling + real motion
  let sliced = false;
  for (let i = 0; i < 80; i++) {
    playerKite.isPulling = true;
    playerKite.tension = 0.92;
    playerKite.reelVelocity = 2.4;
    const res = stepRabiolaSnagSystem(
      snag,
      createInitialCruzoState(),
      playerKite,
      playerLinePos,
      0,
      28,
      'linha-chilena-5x',
      cands,
      0.05,
      { playerReelingIn: false },
    );
    if (res.slicedFreeCutId === cut.cutId) {
      sliced = true;
      break;
    }
  }
  assert.equal(sliced, true, 'Puxão muito forte sustentado deve fatiar e liberar a pipa aparada');
  assert.equal(cut.hookedToPlayer, false);
});

test('1b. Recolher pipa aparada sem puxão forte captura a pipa em vez de fatiar', () => {
  const player = makeDummyPlayer(0, 20);
  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.x = 0;
  playerKite.y = 8;
  playerKite.z = 12;
  playerKite.lineLength = 10;
  playerKite.tension = 0.45;
  playerKite.isPulling = false;

  const cut = makeTestCutKite('aparo-cap', 0, 2.5, 19.2);
  const rabPos = makeLineSegmentArray(0, 2.5, 19.2, 0, 2.1, 19.5, 12);
  const playerLinePos = makeLineSegmentArray(0, 1.3, 20, 0, 8, 12, 24);
  const snag = createInitialRabiolaSnagState();
  const cands: RabiolaSnagCandidate[] = [
    {
      mode: 'cut_voada',
      targetId: cut.cutId,
      targetName: cut.kiteName,
      cutKite: cut,
      rabiolaPositions: rabPos,
      rabiolaCount: 12,
    },
  ];

  let capturedId: string | null = null;
  for (let i = 0; i < 60; i++) {
    playerKite.lineLength = Math.max(2.0, playerKite.lineLength - 0.14);
    playerKite.reelVelocity = 3.2;
    const res = stepRabiolaSnagSystem(
      snag,
      createInitialCruzoState(),
      playerKite,
      playerLinePos,
      0,
      24,
      'linha-comum',
      cands,
      0.05,
      { playerReelingIn: true, playerPos: player },
    );
    assert.equal(res.slicedFreeCutId ?? null, null);
    if (res.aparoCapturedCutId) {
      capturedId = res.aparoCapturedCutId;
      break;
    }
  }
  assert.equal(capturedId, cut.cutId);
});

// =========================================================================
// 2. APARAR MAIS DE UMA PIPA NA MESMA DISPUTA
// =========================================================================

test('2. Multi-cruzo e multi-aparo operam simultaneamente sem interferência ou cortes duplicados', () => {
  const player = makeDummyPlayer(0, 20);
  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.x = 0;
  playerKite.y = 26;
  playerKite.z = -10;
  playerKite.tension = 0.85;
  playerKite.isPulling = true;
  playerKite.vx = 3.2;

  const playerLinePos = makeLineSegmentArray(0, 1.3, 20, 0, 26, -10, 28);

  const botAKite = createInitialKiteState(makeDummyPlayer(-20, 10));
  botAKite.mode = 'flying';
  botAKite.x = 20;
  botAKite.y = 14;
  botAKite.z = 5;
  botAKite.tension = 0.45;
  const botALine = makeLineSegmentArray(-20, 1.3, 5, 20, 26, 5, 28);

  const botBKite = createInitialKiteState(makeDummyPlayer(-25, 0));
  botBKite.mode = 'flying';
  botBKite.x = 25;
  botBKite.y = 22;
  botBKite.z = -5;
  botBKite.tension = 0.45;
  const botBLine = makeLineSegmentArray(-25, 1.3, -5, 25, 42.46, -5, 28);

  const multiCruzo = createInitialMultiCruzoState();
  const candidates: CruzoStepCandidate[] = [
    {
      botId: 'bot-A',
      botLineId: 'linha-comum',
      botKite: botAKite,
      linePositions: botALine,
      startNode: 0,
      nodeCount: 28,
    },
    {
      botId: 'bot-B',
      botLineId: 'linha-comum',
      botKite: botBKite,
      linePositions: botBLine,
      startNode: 0,
      nodeCount: 28,
    },
  ];

  const cruzoStep1 = stepMultiCruzoSystem(
    multiCruzo,
    playerKite,
    playerLinePos,
    0,
    28,
    'linha-chilena-5x',
    candidates,
    0.05,
  );
  assert.equal(cruzoStep1.activeCount, 2, 'Deve detectar 2 cruzos simultâneos');
  assert.equal(cruzoStep1.playerPins.length, 2);
  assert.equal(cruzoStep1.botPinsById.size, 2);

  const cutBotIds: string[] = [];
  for (let i = 0; i < 80; i++) {
    playerKite.tension = 0.92;
    playerKite.isPulling = true;
    const step = stepMultiCruzoSystem(
      multiCruzo,
      playerKite,
      playerLinePos,
      0,
      28,
      'linha-chilena-5x',
      candidates,
      0.05,
    );
    for (const ev of step.botCutEvents) {
      assert.equal(cutBotIds.includes(ev.botId), false, 'Sem corte duplicado para o mesmo bot');
      cutBotIds.push(ev.botId);
      const target = candidates.find((c) => c.botId === ev.botId);
      if (target) target.botKite.mode = 'lost';
    }
    if (cutBotIds.length === 2) break;
  }
  assert.deepEqual(cutBotIds.sort(), ['bot-A', 'bot-B']);

  // Now hook TWO aparada kites concurrently into MultiRabiolaSnagState
  const cutA = makeTestCutKite('multi-a', 0, 12, 8);
  const cutB = makeTestCutKite('multi-b', 0, 19, -1);
  const rabA = makeLineSegmentArray(0, 12, 8, 0, 9.5, 9, 14);
  const rabB = makeLineSegmentArray(0, 19, -1, 0, 16.5, 0, 14);

  const multiSnag = createInitialMultiRabiolaSnagState();
  const snagCands: RabiolaSnagCandidate[] = [
    {
      mode: 'cut_voada',
      targetId: cutA.cutId,
      targetName: cutA.kiteName,
      cutKite: cutA,
      rabiolaPositions: rabA,
      rabiolaCount: 14,
    },
    {
      mode: 'cut_voada',
      targetId: cutB.cutId,
      targetName: cutB.kiteName,
      cutKite: cutB,
      rabiolaPositions: rabB,
      rabiolaCount: 14,
    },
  ];

  playerKite.isPulling = false;
  playerKite.tension = 0.4;
  const snagRes = stepMultiRabiolaSnagSystem(
    multiSnag,
    playerKite,
    playerLinePos,
    0,
    28,
    'linha-chilena-5x',
    snagCands,
    0.05,
    { playerReelingIn: false },
  );
  assert.equal(snagRes.activeCount, 2, 'Deve manter 2 pipas aparadas presas simultaneamente');
  assert.equal(snagRes.hookedCutIds.has(cutA.cutId), true);
  assert.equal(snagRes.hookedCutIds.has(cutB.cutId), true);
  assert.equal(snagRes.playerPins.length, 2);
});

// =========================================================================
// 3. APARAR PELA LINHA DO ADVERSÁRIO COM PIPA DISTANTE (180m+)
// =========================================================================

test('3. Cruzo detecta e apara pela linha do adversário mesmo quando a pipa dele está muito distante', () => {
  const player = makeDummyPlayer(0, 20);
  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.x = 0;
  playerKite.y = 26;
  playerKite.z = -10;
  playerKite.tension = 0.88;
  playerKite.isPulling = true;
  playerKite.vx = 2.8;

  const playerLinePos = makeLineSegmentArray(0, 1.3, 20, 0, 26, -10, 28);

  const farBotKite = createInitialKiteState(makeDummyPlayer(-60, 5));
  farBotKite.mode = 'flying';
  farBotKite.x = 120;
  farBotKite.y = 38;
  farBotKite.z = 5;
  farBotKite.lineLength = 215;
  farBotKite.tension = 0.42;
  const farBotLine = makeLineSegmentArray(-60, 1.3, 5, 120, 38, 5, 48);

  const multiCruzo = createInitialMultiCruzoState();
  const candidates: CruzoStepCandidate[] = [
    {
      botId: 'far-bot',
      botLineId: 'linha-comum',
      botKite: farBotKite,
      linePositions: farBotLine,
      startNode: 0,
      nodeCount: 48,
    },
  ];

  let cutEvent: { cutParamBot: number; cutParamPlayer: number; cutPoint: { x: number; y: number; z: number } } | null = null;
  for (let i = 0; i < 80; i++) {
    const res = stepMultiCruzoSystem(
      multiCruzo,
      playerKite,
      playerLinePos,
      0,
      28,
      'linha-chilena-5x',
      candidates,
      0.05,
    );
    if (res.botCutEvents.length > 0) {
      cutEvent = res.botCutEvents[0];
      break;
    }
  }
  assert.ok(cutEvent, 'Deve cruzar e cortar a linha distante do bot mesmo com pipa > 120m de distância');
  assert.ok(cutEvent.cutParamBot < 0.55, `Corte ocorreu na região baixa/média da linha (${cutEvent.cutParamBot})`);

  const cutState = createCutKiteFromPlayerState({
    playerKite: farBotKite,
    modelId: 'tradicional',
    kiteName: 'Pipão Distante',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 15,
    cutParamPlayer: cutEvent.cutParamBot,
    cutSeq: 99,
    lineId: 'linha-comum',
  });
  const multiSnag = createInitialMultiRabiolaSnagState();
  const slot = transferMultiSnagToCutKite(multiSnag, cutState, player, {
    attachModeOverride: 'trailing_line',
    sLineOverride: cutEvent.cutParamPlayer,
    sRabiolaOverride: 0.96,
    contactPoint: cutEvent.cutPoint,
  });
  assert.ok(slot);
  assert.equal(slot.attachMode, 'trailing_line');

  const snagCands: RabiolaSnagCandidate[] = [
    {
      mode: 'cut_voada',
      targetId: cutState.cutId,
      targetName: cutState.kiteName,
      cutKite: cutState,
      rabiolaPositions: new Float32Array(0),
      rabiolaCount: 0,
    },
  ];

  playerKite.isPulling = true;
  playerKite.tension = 0.35; // weak pull
  for (let i = 0; i < 10; i++) {
    const weakRes = stepMultiRabiolaSnagSystem(
      multiSnag,
      playerKite,
      playerLinePos,
      0,
      28,
      'linha-chilena-5x',
      snagCands,
      0.05,
      { playerReelingIn: false },
    );
    assert.equal(weakRes.slicedFreeCutIds.length, 0);
  }

  let slicedTrailing = false;
  for (let i = 0; i < 80; i++) {
    playerKite.isPulling = true;
    playerKite.tension = 0.94;
    playerKite.reelVelocity = 2.0;
    const strongRes = stepMultiRabiolaSnagSystem(
      multiSnag,
      playerKite,
      playerLinePos,
      0,
      28,
      'linha-chilena-5x',
      snagCands,
      0.05,
      { playerReelingIn: false },
    );
    if (strongRes.slicedFreeCutIds.includes(cutState.cutId)) {
      slicedTrailing = true;
      break;
    }
  }
  assert.equal(slicedTrailing, true, 'Puxão muito forte deve fatiar a linha aparada');
});

// =========================================================================
// 4. ESTOQUE REAL DE LINHA NA CARRETILHA
// =========================================================================

test('4. Carretilha respeita estoque real, bloqueia soltar/lançar sem linha, desconta perdas e recarrega na loja', () => {
  const storage = createMemoryStorage();
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: Storage }).localStorage = storage;

  try {
    let inv = createInitialInventoryState();
    const initialLineId = inv.equippedLinhaId;
    const spec = getLineTypeSpec(initialLineId);
    assert.equal(getLineRemainingStockMeters(inv, initialLineId), spec.maxLineMeters);

    const player = makeDummyPlayer(0, 0);
    const kite = createInitialKiteState(player);
    kite.mode = 'stowed';
    assert.equal(launchKite(kite, player, 1.5), false, 'Sem linha >= 2m não pode empinar');
    assert.equal(kite.mode, 'stowed');

    assert.equal(launchKite(kite, player, 22), true);
    assert.equal(kite.maxLineLength, 22);
    let blocked = false;
    for (let i = 0; i < 250; i++) {
      const res = stepKitePhysics(
        kite,
        player,
        { isPulling: false, reelInSteps: 0, letOutSteps: 1 },
        i * 0.05,
        0.05,
        flatGround,
      );
      if (res.letOutBlocked) blocked = true;
    }
    assert.ok(kite.lineLength <= 22.001);
    assert.equal(blocked, true);

    for (let i = 0; i < 80; i++) {
      stepKitePhysics(
        kite,
        player,
        { isPulling: false, reelInSteps: 1, letOutSteps: 0 },
        15 + i * 0.05,
        0.05,
        flatGround,
      );
    }
    assert.ok(kite.lineLength < 22);

    inv = consumeLineStockMeters(inv, initialLineId, 45);
    const afterCutStock = getLineRemainingStockMeters(inv, initialLineId);
    assert.equal(afterCutStock, spec.maxLineMeters - 45);

    const fullRatio = computeReelWoundFillRatio({
      connected: true,
      lineLength: 0,
      maxLineLength: spec.maxLineMeters,
      isRetracting: false,
      retractProgress: 0,
      remainingStockMeters: spec.maxLineMeters,
      capacityMeters: spec.maxLineMeters,
    });
    const partialRatio = computeReelWoundFillRatio({
      connected: true,
      lineLength: 0,
      maxLineLength: afterCutStock,
      isRetracting: false,
      retractProgress: 0,
      remainingStockMeters: afterCutStock,
      capacityMeters: spec.maxLineMeters,
    });
    assert.ok(partialRatio < fullRatio);

    saveInventoryToStorage(inv);
    const reloaded = loadSavedInventory();
    assert.equal(getLineRemainingStockMeters(reloaded, initialLineId), afterCutStock);

    const refillRes = refillLinhaFromShop({ ...reloaded, coins: 500 }, initialLineId);
    assert.equal(refillRes.error, null);
    assert.equal(getLineRemainingStockMeters(refillRes.state, initialLineId), spec.maxLineMeters);

    const buyOther = buyLinhaFromShop({ ...reloaded, coins: 500 }, 'linha-chilena-5x');
    assert.equal(buyOther.error, null);
    const chilenaSpec = getLineTypeSpec('linha-chilena-5x');
    assert.equal(
      getLineRemainingStockMeters(buyOther.state, 'linha-chilena-5x'),
      chilenaSpec.maxLineMeters,
    );
    const zeroed = setLineRemainingStockMeters(buyOther.state, 'linha-chilena-5x', 0);
    assert.equal(getLineRemainingStockMeters(zeroed, 'linha-chilena-5x'), 0);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});

// =========================================================================
// 5. GROSSURA E DISTÂNCIA DAS FITINHAS DA RABIOLA
// =========================================================================

test('5. Rabiola mantém espessura fina à distância com agrupamento suave e renderização intacta para voadas', () => {
  assert.equal(RABIOLA_LOD_TUNING.cacheKey, 'rabiola_paper_lod_std_v10');
  assert.ok(RABIOLA_LOD_TUNING.maxFarHalfWidthM <= 0.095, 'Fitinhas distantes não devem engrossar demais');
  assert.ok(RABIOLA_LOD_TUNING.distHalfWidthSlope <= 0.00045);
  assert.ok(RABIOLA_LOD_TUNING.farGroupPull >= 0.25);
  assert.ok(RABIOLA_LOD_TUNING.minWorldGapSlope >= 0.0025);

  const cfg = resolveTailConfig({
    totalLengthMeters: 16,
    colorPalette: ['#2563eb', '#facc15', '#ef4444'],
  });
  const phys = new TailPhysics(cfg);
  phys.resetAt({ x: 0, y: 20, z: 0 }, { x: 0, y: 0, z: 1 });
  phys.step(
    0.016,
    {
      tailAnchorWorld: { x: 0, y: 20, z: 0 },
      kiteCenterWorld: { x: 0, y: 20.5, z: 0 },
      kiteTopWorld: { x: 0, y: 21.1, z: 0 },
      kiteFaceNormal: { x: 0, y: 0, z: 1 },
      kiteClearanceRadius: 0.45,
      kiteVelocity: { x: 0, y: 0, z: 0 },
      kiteBicoAngVel: 0,
      desbiquePulse: 0.2,
      isPulling: false,
      elapsedTime: 0.5,
    },
    { x: 0, y: 0, z: 4.5 },
    flatGround,
  );
  const renderer = new TailRenderer(cfg);
  renderer.sync(phys, { x: 0, y: 2, z: 14 }, 1.0);
  assert.ok(renderer.ribbonMesh && renderer.ribbonMesh.geometry.drawRange.count > 0);
  renderer.sync(phys, { x: 0, y: 2, z: 140 }, 1.0);
  assert.ok(renderer.ribbonMesh && renderer.ribbonMesh.geometry.drawRange.count > 0);
  renderer.dispose();
});

// =========================================================================
// 6. MINI PIPA AZUL NO BICO (TAMANHO E POSIÇÃO VERTICAL Y)
// =========================================================================

test('6. Enfeite Mini Pipa Azul é exclusivo da Pipa Comum, move só no eixo Y e escala proporcionalmente', () => {
  const storage = createMemoryStorage();
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: Storage }).localStorage = storage;

  try {
    assert.equal(supportsNoseOrnament('tradicional'), true);
    assert.equal(supportsNoseOrnament('peixinho'), false);
    assert.equal(supportsNoseOrnament('raia'), false);
    assert.equal(supportsNoseOrnament('flechinha'), false);

    const clamped = normalizeNoseOrnament(
      { modelId: 'pipinha_diamante', verticalOffsetCm: -20, sizeScale: 10 },
      'tradicional',
    );
    assert.equal(clamped.modelId, 'pipinha_diamante');
    assert.equal(clamped.verticalOffsetCm, NOSE_ORNAMENT_LIMITS.minVerticalOffsetCm);
    assert.equal(clamped.sizeScale, NOSE_ORNAMENT_LIMITS.maxSizeScale);

    const blocked = normalizeNoseOrnament(
      { modelId: 'pipinha_diamante', verticalOffsetCm: 2, sizeScale: 1.4 },
      'raia',
    );
    assert.equal(blocked.modelId, 'none');

    const baseCfg = createDefaultCustomizationForModel('tradicional');
    baseCfg.noseOrnament = {
      modelId: 'pipinha_diamante',
      colorHex: '#1d4ed8',
      verticalOffsetCm: 0,
      sizeScale: 1.0,
    };
    const kiteA = buildBrazilianKite({ customization: baseCfg });
    const ornA = kiteA.group.getObjectByName('kite_nose_ornament_pipinha_diamante');
    assert.ok(ornA);

    const movedCfg = createDefaultCustomizationForModel('tradicional');
    movedCfg.noseOrnament = {
      modelId: 'pipinha_diamante',
      colorHex: '#1d4ed8',
      verticalOffsetCm: -3.5,
      sizeScale: 1.45,
    };
    const kiteB = buildBrazilianKite({ customization: movedCfg });
    const ornB = kiteB.group.getObjectByName('kite_nose_ornament_pipinha_diamante');
    assert.ok(ornB);

    const boxA = new THREE.Box3().setFromObject(ornA);
    const boxB = new THREE.Box3().setFromObject(ornB);
    const centerA = new THREE.Vector3();
    const centerB = new THREE.Vector3();
    const sizeA = new THREE.Vector3();
    const sizeB = new THREE.Vector3();
    boxA.getCenter(centerA);
    boxB.getCenter(centerB);
    boxA.getSize(sizeA);
    boxB.getSize(sizeB);

    assert.ok(Math.abs(centerA.x - centerB.x) < 1e-5, 'Deslocamento deve ser somente no eixo vertical');
    assert.ok(Math.abs(centerA.z - centerB.z) < 1e-5, 'Deslocamento Y não deve alterar eixo Z');
    assert.ok(centerB.y < centerA.y, 'Offset negativo move Mini Pipa para baixo no bico');
    assert.ok(sizeB.x > sizeA.x * 1.3 && sizeB.y > sizeA.y * 1.3, 'Escala deve crescer proporcionalmente em X e Y');
    assert.ok(
      Math.abs(sizeB.y / sizeB.x - sizeA.y / sizeA.x) < 1e-3,
      'Proporção altura/largura da Mini Pipa Azul deve se manter igual',
    );
    assert.ok(
      boxB.min.y >= kiteB.anchors.bottomTip.y && boxB.max.y <= kiteB.anchors.topTip.y + 0.12,
      'Mini Pipa Azul permanece montada no eixo central do bico',
    );

    kiteA.dispose();
    kiteB.dispose();

    let inv = createInitialInventoryState();
    const tradCust = createDefaultCustomizationForModel('tradicional');
    tradCust.noseOrnament = movedCfg.noseOrnament;
    inv = {
      ...inv,
      kites: [
        {
          instanceId: 'trad-test-1',
          modelId: 'tradicional',
          name: 'Pipa Comum Teste',
          extraRabiolaMeters: 0,
          customization: createDefaultCustomizationForModel('tradicional'),
        },
      ],
      equippedKiteInstanceId: 'trad-test-1',
    };
    const updated = updateOwnedKiteCustomization(inv, 'trad-test-1', tradCust);
    saveInventoryToStorage(updated);
    const loaded = loadSavedInventory();
    assert.equal(loaded.kites[0].customization.noseOrnament?.modelId, 'pipinha_diamante');
    assert.equal(loaded.kites[0].customization.noseOrnament?.verticalOffsetCm, -3.5);
    assert.equal(loaded.kites[0].customization.noseOrnament?.sizeScale, 1.45);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});

// =========================================================================
// 7. BOT COLETOR DE PIPÃO — CARRO NO CANAVIAL + EDITOR F10
// =========================================================================

test('7a. Mapa padrão tem zero coletores automáticos e Editor F10 cria/duplica/seleciona/valida Bot Coletor', () => {
  const defaultMap = buildDefaultWorldMap();
  assert.equal((defaultMap.collectorBots ?? []).length, 0, 'Não deve spawnar coletores automaticamente');

  const catalogItem = EDITOR_CATALOG.find((item) => item.id === 'bot-coletor-pipao-carro');
  assert.ok(catalogItem);
  assert.equal(catalogItem.label, 'Bot Coletor de Pipão — Carro');
  assert.equal(catalogItem.entityKind, 'collector_bot');
  assert.equal(COLLECTOR_VEHICLE_CHOICES.length, 4);

  const doc = cloneWorldMapDocument(defaultMap);
  const spec = createCollectorBotFromPreset('coletor_pipao_gol', 1420, 2100, 0, 0.5);
  spec.vehicleKind = 'sedan';
  spec.vehicleColorHex = '#1d4ed8';
  spec.marimbaSpecId = 'marimba-carretel-pro';
  doc.collectorBots = [spec];

  const picked = pickEntityAtWorldPoint(doc, 1421.2, 2100.8);
  assert.deepEqual(picked, { kind: 'collector_bot', id: spec.id });

  const dup = duplicateEntityInMap(doc, { kind: 'collector_bot', id: spec.id });
  assert.ok(dup && dup.kind === 'collector_bot');
  assert.equal(doc.collectorBots.length, 2);

  const validated = validateWorldMapDocument(JSON.parse(JSON.stringify(doc)));
  assert.ok(validated);
  assert.equal(validated.collectorBots?.length, 2);
  assert.equal(validated.collectorBots?.[0].vehicleKind, 'sedan');
  assert.equal(validated.collectorBots?.[0].marimbaSpecId, 'marimba-carretel-pro');

  assert.equal(deleteEntityFromMap(validated, dup), true);
  assert.equal(validated.collectorBots?.length, 1);
});

test('7b. Bot Coletor patrulha o canavial de carro, estaciona seguro, desvia de obstáculos/canas, usa marimba com retries e recolhe sem teleporte', () => {
  const spawnX = 1480;
  const spawnZ = estradaCanavialCenterZ(spawnX);
  const spec = createCollectorBotFromPreset('coletor_pipao_gol', spawnX, spawnZ, 0, 0);
  spec.marimbaSpecId = 'marimba-carretel-pro';
  const sim = createCollectorBotSimState(spec, flatGround);

  assert.equal(sim.isInsideCar, true);
  assert.equal(sim.phase, 'driving_patrol');

  const boxObstacles: BoxCollider[] = [
    { id: 'box-obs-1', minX: 1495, maxX: 1503, minY: 0, maxY: 4, minZ: spawnZ + 9, maxZ: spawnZ + 17 },
  ];
  const cylObstacles: CylinderCollider[] = [
    { id: 'cyl-obs-1', x: 1506, z: spawnZ + 22, radius: 1.2, minY: 0, maxY: 8 },
  ];
  const trees: TreeSpec[] = [
    { id: 't-can-1', x: 1506, z: spawnZ + 22, baseY: 0, kind: 'mango', scale: 1.1, rotationY: 0 },
  ];

  const voadaX = 1500;
  let voadaZ = spawnZ + 28;
  for (let probeZ = spawnZ + 18; probeZ <= spawnZ + 80; probeZ += 2) {
    if (!getCaneVegetationAt(1500, probeZ).inCane) {
      voadaZ = probeZ;
      break;
    }
  }
  assert.ok(voadaX >= CANAVIAL_BOUNDS.minX && voadaX <= CANAVIAL_BOUNDS.maxX);

  const cut = makeTestCutKite('pipao-canavial-1', voadaX, 1.4, voadaZ);
  cut.hasLanded = true;
  const trailingArr = makeLineSegmentArray(voadaX, 1.4, voadaZ, voadaX, 0.5, voadaZ - 5.0, 16);

  let parkedObserved = false;
  let walkedOnFootObserved = false;
  let threwMarimbaObserved = false;
  let snaggedObserved = false;
  let collectedId: string | null = null;
  let returnedToCarObserved = false;
  let maxStepJumpM = 0;

  let prevCarX = sim.car.x;
  let prevCarZ = sim.car.z;
  let prevPersonX = sim.personX;
  let prevPersonZ = sim.personZ;

  const dt = 0.05;
  for (let step = 0; step < 2200; step++) {
    const t = step * dt;
    const candidates = cut.collected
      ? []
      : [
          {
            cutState: cut,
            trailingPositions: trailingArr,
            trailingNodeCount: 16,
          },
        ];

    stepCollectorBotSimulation(sim, {
      dt,
      elapsedTime: t,
      surfaceHeightAt: flatGround,
      boxColliders: boxObstacles,
      cylinderColliders: cylObstacles,
      trees,
      cutKites: candidates,
      onCutKiteCollected: (id) => {
        collectedId = id;
        cut.collected = true;
      },
    });

    const carStepDist = Math.hypot(sim.car.x - prevCarX, sim.car.z - prevCarZ);
    assert.ok(carStepDist < 1.2, `Carro não pode teleportar (salto=${carStepDist.toFixed(2)}m)`);
    if (!sim.isInsideCar && walkedOnFootObserved) {
      const footStepDist = Math.hypot(sim.personX - prevPersonX, sim.personZ - prevPersonZ);
      if (footStepDist > maxStepJumpM) maxStepJumpM = footStepDist;
      assert.ok(footStepDist < 0.75, `Personagem não pode teleportar (salto=${footStepDist.toFixed(2)}m)`);
      assert.equal(
        isFootPositionClearOfObstacles(sim.personX, sim.personZ, 0, boxObstacles, cylObstacles, 0.25),
        true,
        `Personagem atravessou obstáculo ou cana em (${sim.personX.toFixed(1)}, ${sim.personZ.toFixed(1)})`,
      );
    }
    prevCarX = sim.car.x;
    prevCarZ = sim.car.z;
    prevPersonX = sim.personX;
    prevPersonZ = sim.personZ;

    const currentPhase: string = sim.phase;
    if (currentPhase === 'exiting_car') {
      parkedObserved = true;
      assert.equal(
        isCarPositionSafeAndClear(sim.car.x, sim.car.z, 0, boxObstacles, cylObstacles),
        true,
        'Carro estacionou em local seguro livre de obstáculos',
      );
    }
    if (!sim.isInsideCar) walkedOnFootObserved = true;
    if (currentPhase === 'throwing_marimba') threwMarimbaObserved = true;
    if (sim.marimba.phase === 'snagged_target') snaggedObserved = true;
    if (collectedId && sim.isInsideCar && currentPhase === 'driving_patrol') {
      returnedToCarObserved = true;
      break;
    }
  }

  assert.equal(parkedObserved, true, 'Bot deve estacionar o carro em local seguro');
  assert.equal(walkedOnFootObserved, true, 'Bot deve sair do carro a pé');
  assert.equal(threwMarimbaObserved, true, 'Bot deve retirar e arremessar a marimba');
  assert.equal(snaggedObserved, true, 'Bot deve enganchar na linha do pipão com a marimba');
  assert.equal(collectedId, cut.cutId, 'Bot deve recuperar o pipão pela física real da marimba');
  assert.equal(sim.collectedCount, 1);
  assert.equal(returnedToCarObserved, true, 'Bot deve retornar ao carro após recuperar o pipão');
  assert.ok(maxStepJumpM < 0.75);

  const safePark = findSafeRoadParkingSpot(voadaX, voadaZ, flatGround, boxObstacles, cylObstacles, []);
  assert.equal(
    isCarPositionSafeAndClear(safePark.x, safePark.z, 0, boxObstacles, cylObstacles),
    true,
  );
});

test('7c. Múltiplos Bots Coletores (4 veículos) executam juntos sem conflito e com baixo custo de CPU', () => {
  const specs = COLLECTOR_VEHICLE_CHOICES.map((vc, idx) => {
    const x = 1420 + idx * 140;
    const z = estradaCanavialCenterZ(x);
    const s = createCollectorBotFromPreset(`coletor_${vc.kind}`, x, z, 0, 0);
    s.id = `multi-col-${idx}`;
    s.vehicleKind = vc.kind;
    return s;
  });
  const sims = specs.map((s) => createCollectorBotSimState(s, flatGround));
  const claimed = new Set<string>();
  const cutA = makeTestCutKite('multi-voada-a', 1430, 1.3, estradaCanavialCenterZ(1430) + 12);
  cutA.hasLanded = true;
  const trailingArr = makeLineSegmentArray(cutA.x, 1.3, cutA.z, cutA.x, 0.5, cutA.z - 4.5, 12);

  const t0 = performance.now();
  for (let frame = 0; frame < 300; frame++) {
    claimed.clear();
    for (let i = 0; i < sims.length; i++) {
      stepCollectorBotSimulation(sims[i], {
        dt: 0.05,
        elapsedTime: frame * 0.05,
        surfaceHeightAt: flatGround,
        boxColliders: [],
        cylinderColliders: [],
        trees: [],
        cutKites: cutA.collected
          ? []
          : [{ cutState: cutA, trailingPositions: trailingArr, trailingNodeCount: 12 }],
        claimedCutIds: claimed,
        onCutKiteCollected: () => {
          cutA.collected = true;
        },
      });
    }
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 1500, `4 coletores em 300 frames levaram ${elapsedMs.toFixed(1)}ms`);
});
