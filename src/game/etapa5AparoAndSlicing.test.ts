import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  createInitialMultiCruzoState,
  createInitialMultiRabiolaSnagState,
  isSameLineContact,
  RABIOLA_SNAG_CONSTANTS,
  resetRabiolaSnagState,
  stepCutKiteGlideFall,
  stepDetachedPiecesCollisionAndAparo,
  stepMultiCruzoSystem,
  stepMultiRabiolaSnagSystem,
  type CruzoStepCandidate,
  type CutKiteEntityState,
  type LineContactExclusion,
  type RabiolaSnagCandidate,
} from './kiteCruzo';
import { createDefaultCustomizationForModel, type KiteModelId } from './kiteCustomization';
import {
  createInitialInventoryState,
  getLineRemainingStockMeters,
  setLineRemainingStockMeters,
} from './kiteInventory';
import {
  DetachedLinePieceEntity,
  KitePhysicalLine,
  KiteTrailingLine,
} from './kiteLine';
import { createInitialKiteState, launchKite } from './kitePhysics';
import { DetachedRabiolaEntity, KiteRabiola } from './kiteRabiola';
import { createInitialPlayerState } from './physics';
import {
  computeAirborneLineLayout,
  consumeChainFromCut,
  createCarretilhaLineChain,
} from './recoveredLine';

const flatGround = () => 0;

function makeSegmentArray(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  count: number,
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

function makeTestCutKite(
  cutId: string,
  opts: Partial<CutKiteEntityState> = {},
): CutKiteEntityState {
  const modelId: KiteModelId = opts.modelId ?? 'tradicional';
  return {
    cutId,
    botId: 'bot-1',
    botName: 'Bot Teste',
    modelId,
    kiteName: `Pipa ${cutId}`,
    customization: createDefaultCustomizationForModel(modelId),
    rabiolaMeters: 16,
    initialRabiolaMeters: 16,
    rabiolaPalette: ['#111111', '#ff2d2d', '#ffd400'],
    kiteScale: 2.2,
    lineId: 'linha-zorvex',
    lineColorHex: 0x00ffff,
    x: 0,
    y: 20,
    z: 24,
    vx: 1.8,
    vy: 0.1,
    vz: 1.5,
    yaw: 0.1,
    pitch: 0.45,
    roll: 0.04,
    cutElapsed: 0,
    hasLanded: false,
    collected: false,
    swayPhase: 0.9,
    ageAfterLanding: 0,
    fromPlayer: false,
    cutParamU: 0.5,
    trailingLineMeters: 10,
    ...opts,
  };
}

test('Etapa 5.1 & 5.3: Fatiar linha do bot gera peça física inteira sem ganho de linha e fatiar pedaço em queda divide em 2 metades inteiras', () => {
  const trail = new KiteTrailingLine(28, 0.7, { color: 0x00ffff });
  trail.resetHanging({ x: 4, y: 26, z: 18 }, { x: 1.2, y: 0.1, z: 2.5 }, 12);
  const oldTotal = trail.sim.totalLengthMeters;
  assert.ok(Math.abs(oldTotal - 12) < 0.01);

  const splitRes = trail.splitIntoPieces(0.5, { x: 1, y: 0.1, z: -0.4 }, 3);
  assert.ok(splitRes, 'splitIntoPieces must succeed on 12m trailing line');
  assert.equal(
    splitRes.pieces.length,
    1,
    `Etapa 9: attached trailing line cut drops 1 whole outer piece (got ${splitRes.pieces.length})`,
  );

  const pieceSum = splitRes.pieces.reduce((s, p) => s + p.meters, 0);
  assert.ok(
    Math.abs(splitRes.keptMeters + pieceSum - oldTotal) < 0.02,
    `kept (${splitRes.keptMeters}) + pieces (${pieceSum}) must equal oldTotal (${oldTotal}) without inflation`,
  );

  const detached = splitRes.pieces.map(
    (p) => new DetachedLinePieceEntity(p, { color: 0x00ffff }, { lineId: 'linha-zorvex' }),
  );
  // Step detached piece in wind & gravity and confirm natural fall + slicing into 2 whole halves
  for (let step = 0; step < 30; step++) {
    for (const dl of detached) {
      dl.update({ x: 2.4, y: 0.15, z: 1.8 }, step * 0.03, 0.03, flatGround);
    }
  }
  assert.ok(detached.every((d) => !d.collected && d.positions[1] < 26), 'pieces fall naturally in gravity');

  // Further slice a falling detached piece into 2 whole halves preserving exact total length
  const longPiece = detached[0];
  const parentMeters = longPiece.totalLengthMeters;
  const subPieces = longPiece.splitAtParamIntoPieces(0.5, { x: 0.8, y: 0.1, z: -0.6 }, 9);
  assert.ok(subPieces);
  assert.equal(subPieces.length, 2, `falling piece >= 0.85m splits cleanly into 2 whole halves, got ${subPieces.length}`);
  for (let step = 0; step < 25; step++) {
    for (const sp of subPieces) {
      sp.update({ x: 2.4, y: 0.15, z: 1.8 }, step * 0.03, 0.03, flatGround);
    }
  }
  const uniqueSubX = new Set(subPieces.map((d) => d.positions[0].toFixed(2)));
  assert.equal(uniqueSubX.size, 2, 'the 2 severed halves must separate and react independently in wind/gravity');
  const subSum = subPieces.reduce((s, sp) => s + sp.totalLengthMeters, 0);
  assert.ok(
    Math.abs(subSum - parentMeters) < 0.01,
    `sub-pieces sum (${subSum}) must match parent (${parentMeters})`,
  );

  // Verify stepDetachedPiecesCollisionAndAparo triggers splitLinePieces under strong pull
  const player = createInitialPlayerState();
  const pk = createInitialKiteState(player);
  launchKite(pk, player, 20);
  pk.isPulling = true;
  pk.tension = 0.9;
  const playerLine = makeSegmentArray(0, 1.3, 0, 0, 18, 22, 16);
  const bigPiece = new DetachedLinePieceEntity(
    {
      meters: 4.5,
      positions: makeSegmentArray(-2, 10, 12, 2, 10, 12, 8),
      prevPositions: makeSegmentArray(-2, 10, 12, 2, 10, 12, 8),
      nodeCount: 8,
      phaseOffset: 1.1,
    },
    { color: 0x00ffff },
    { lineId: 'linha-zorvex' },
  );
  let sawSplitEvent = false;
  for (let i = 0; i < 45; i++) {
    const res = stepDetachedPiecesCollisionAndAparo(
      [
        {
          id: 'player',
          kind: 'player',
          lineId: 'linha-comum-150',
          kite: pk,
          linePositions: playerLine,
          startNode: 0,
          nodeCount: 16,
          anchorPos: { x: 0, y: 0, z: 0 },
        },
      ],
      [bigPiece],
      [],
      0.04,
    );
    if (res.splitLinePieces.length > 0) {
      sawSplitEvent = true;
      break;
    }
  }
  assert.ok(sawSplitEvent, 'strong pull on detached line piece must emit splitLinePieces');
});

test('Etapa 5.2: Picotar rabiola de pipa de bot divide em duas metades inteiras com fitas intactas, queda independente e toco preso', () => {
  const palette = ['#ff2222', '#ffee00', '#111111'];
  const rab = new KiteRabiola({
    totalLengthMeters: 16,
    randomSeed: 42,
    colorPalette: palette,
  });
  rab.resetAt(new THREE.Vector3(0, 22, 18), new THREE.Vector3(2.0, -0.3, 1.8));
  const dt = 1 / 60;
  for (let i = 0; i < 25; i++) {
    rab.update(
      new THREE.Vector3(0, 22, 18),
      {
        windX: 2.0,
        windY: 0,
        windZ: 1.8,
        kiteVx: 0.2,
        kiteVy: 0,
        kiteVz: 0.2,
        desbiquePulse: 0.2,
        isPulling: false,
        desbiqueActive: true,
      },
      i * dt,
      dt,
      flatGround,
    );
  }
  const totalBefore = rab.getTotalLengthMeters();

  const splitRes = rab.splitAtParamIntoPieces(0.38, { x: 1, y: 0, z: -0.5 }, 2);
  assert.ok(splitRes, 'splitAtParamIntoPieces must return pieces');
  assert.equal(
    splitRes.pieces.length,
    1,
    `Etapa 9: attached rabiola cut yields 1 whole outer falling piece + kept stump (2 halves total), got ${splitRes.pieces.length}`,
  );
  assert.ok(rab.isInitialized() && splitRes.keptMeters > 2, 'kept rabiola stump remains attached to kite');

  const pieceSum = splitRes.pieces.reduce((s, p) => s + p.meters, 0);
  assert.ok(
    Math.abs(splitRes.keptMeters + pieceSum - totalBefore) < 0.05,
    `kept (${splitRes.keptMeters}) + pieces (${pieceSum}) must match original (${totalBefore})`,
  );

  // Detached rabiola half retains ribbon segments, drifts independently in wind & gravity, and splits into 2 halves if cut again
  const detached = splitRes.pieces.map((p, idx) => {
    assert.ok(p.ribbons.length >= 1, 'severed rabiola half must keep physical ribbon segments');
    return DetachedRabiolaEntity.fromExtractedPiece(p, 700 + idx * 53, palette);
  });
  for (let step = 0; step < 35; step++) {
    for (const dr of detached) {
      dr.update({ x: 2.2, y: 0.1, z: 1.6 }, step * 0.03, 0.03, flatGround);
    }
  }
  const detachedStartY = detached[0].rabiola.getSpinePositions()[1];
  assert.ok(detachedStartY < 22, 'severed rabiola half must fall naturally');
  assert.ok(detached.every((d) => !d.collected), 'pieces never vanish prematurely');

  // Cutting the free-falling rabiola half again produces 2 whole falling halves (freeFallMode)
  const subSplit = detached[0].rabiola.splitAtParamIntoPieces(0.5, { x: -0.7, y: 0.1, z: 0.7 }, 4);
  assert.ok(subSplit && subSplit.pieces.length === 2 && subSplit.keptMeters === 0 && subSplit.severedMeters > 4);
});

test('Etapa 5.4: Estoque da carretilha (metros disponíveis e retração) NUNCA aumenta ao fatiar ou recuperar segmentos', () => {
  let inv = createInitialInventoryState();
  inv = { ...inv, equippedLinhaId: 'linha-krypton-x' }; // 500m
  inv = setLineRemainingStockMeters(inv, 'linha-krypton-x', 420);
  const stockBefore = getLineRemainingStockMeters(inv, 'linha-krypton-x');
  assert.equal(stockBefore, 420);

  const chain = createCarretilhaLineChain('linha-krypton-x', null, stockBefore);
  const activeFlyingLen = 40;
  // Cut at 0.50 -> 20m lost with kite, 20m stub remains on reel
  const lostMeters = activeFlyingLen * 0.5;
  const cutOutcome = consumeChainFromCut(chain, lostMeters);
  assert.equal(cutOutcome.baseLostMeters, 20);
  assert.equal(cutOutcome.baseRemainingMeters, 400);
  assert.ok(
    chain.totalLengthMeters <= stockBefore - cutOutcome.baseLostMeters + 0.01,
    `chain (${chain.totalLengthMeters}) must never exceed remaining real stock (${stockBefore - cutOutcome.baseLostMeters})`,
  );

  // beginRetract with remaining stub meters must never inflate retractRemainingLength above real stub
  const remainingStub = activeFlyingLen - lostMeters;
  const physLine = new KitePhysicalLine(24);
  physLine.sim.resetConnected({ x: 0, y: 1.3, z: 0 }, { x: 0, y: 20, z: 32 });
  physLine.beginRetract(remainingStub, 0.5, 0);
  assert.ok(
    physLine.sim.retractRemainingLength <= remainingStub + 0.01,
    `retractRemainingLength (${physLine.sim.retractRemainingLength}) must not exceed real stub`,
  );

  // Flying layout wound remaining meters never exceeds real stockBefore
  const layout = computeAirborneLineLayout(chain, 30);
  assert.ok(
    layout.totalWoundMeters <= stockBefore,
    `totalWoundMeters (${layout.totalWoundMeters}) must never increase above stock`,
  );
});

test('Etapa 5.5: Pipa aparada diretamente pelo corpo (kite_body) mantém voo aerodinâmico, reage ao vento, perde sustentação gradualmente e não gira bruscamente', () => {
  const snag = createInitialMultiRabiolaSnagState();
  const player = createInitialPlayerState();
  const pk = createInitialKiteState(player);
  launchKite(pk, player, 28);
  pk.tension = 0.25;
  pk.isPulling = false;

  const cut = makeTestCutKite('aparada-body', {
    x: 0,
    y: 16,
    z: 18,
    vx: 1.4,
    vy: 0.2,
    vz: 1.1,
    rabiolaMeters: 0,
    initialRabiolaMeters: 0,
    trailingLineMeters: 0,
    modelId: 'raia',
    customization: createDefaultCustomizationForModel('raia'),
  });

  const playerLine = makeSegmentArray(0, 1.3, 0, 0, 26, 28, 16);
  const candidates: RabiolaSnagCandidate[] = [
    {
      mode: 'cut_voada',
      targetId: cut.cutId,
      targetName: cut.kiteName,
      cutKite: cut,
      rabiolaPositions: new Float32Array(0),
      rabiolaCount: 0,
    },
  ];

  // First 0.2s: kite_body hooks cleanly without sudden violent roll snap
  const initialRoll = cut.roll;
  const startY = cut.y;
  for (let i = 0; i < 5; i++) {
    stepMultiRabiolaSnagSystem(snag, pk, playerLine, 0, 16, 'linha-comum-150', candidates, 0.04, {
      playerPos: { x: 0, y: 0, z: 0 },
      wind: { x: 2.2, y: 0.15, z: 2.8 },
    });
    stepCutKiteGlideFall(cut, { x: 2.2, y: 0.15, z: 2.8 }, 0.04, flatGround);
  }
  assert.equal(cut.attachMode, 'kite_body');
  assert.ok(
    Math.abs(cut.roll - initialRoll) < 0.35,
    `kite_body aparo must not spin violently on impact (rollDelta=${Math.abs(cut.roll - initialRoll).toFixed(3)})`,
  );

  // Over ~1.4s in wind (slack): kite stays alive in the wind (not frozen motionless), gradually loses lift
  const positions: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < 35; i++) {
    stepMultiRabiolaSnagSystem(snag, pk, playerLine, 0, 16, 'linha-comum-150', candidates, 0.04, {
      playerPos: { x: 0, y: 0, z: 0 },
      wind: { x: 2.8, y: 0.1, z: 2.4 },
    });
    stepCutKiteGlideFall(cut, { x: 2.8, y: 0.1, z: 2.4 }, 0.04, flatGround);
    positions.push({ x: cut.x, y: cut.y, z: cut.z });
  }
  const travel = Math.hypot(
    positions[positions.length - 1].x - positions[0].x,
    positions[positions.length - 1].y - positions[0].y,
    positions[positions.length - 1].z - positions[0].z,
  );
  assert.ok(travel > 0.25, `kite_body aparada must continue moving with wind/inertia (travel=${travel.toFixed(3)}m)`);
  assert.ok(cut.y < startY, 'aparada kite loses lift gradually over time');
  assert.ok(Math.abs(cut.voadaSpinOmegaRoll ?? 0) < 4.7, 'spin remains aerodynamically bounded');
});

test('Etapa 5.6 & 5.7 & 5.8: Detecção exclusiva — rabiola vs linha principal nunca disparam duplo aparo no mesmo contato, e dois contatos independentes funcionam', () => {
  assert.ok(RABIOLA_SNAG_CONSTANTS.minRabiolaParamU <= 0.02, 'rabiola detection must cover near tail junction');

  const player = createInitialPlayerState();
  const pk = createInitialKiteState(player);
  launchKite(pk, player, 28);
  const botKite = createInitialKiteState(player);
  launchKite(botKite, player, 28);
  botKite.x = 0.2;
  botKite.y = 20;
  botKite.z = 22;

  const playerLine = makeSegmentArray(0, 1.3, 0, 0, 26, 26, 16);
  const botMainLine = makeSegmentArray(2, 1.3, 2, 0.2, 20, 22, 16);
  // Bot rabiola passes right across the player line at the exact same crossing region
  const botRab = makeSegmentArray(0.2, 19.6, 21.8, -0.2, 18.0, 17.0, 12);

  const multiSnag = createInitialMultiRabiolaSnagState();
  const multiCruzo = createInitialMultiCruzoState();

  // Case A: Rabiola is strictly closer at this single contact -> ONLY rabiola snag activates; cruzo yields!
  const rabCands: RabiolaSnagCandidate[] = [
    {
      mode: 'bot_flying',
      targetId: 'bot-1',
      targetName: 'Zé',
      botLineId: 'linha-comum-150',
      botKite,
      rabiolaPositions: botRab,
      rabiolaCount: 12,
    },
  ];
  const cruzoCands: CruzoStepCandidate[] = [
    {
      botId: 'bot-1',
      botLineId: 'linha-comum-150',
      botKite,
      linePositions: botMainLine,
      startNode: 0,
      nodeCount: 16,
    },
  ];

  const snagResA = stepMultiRabiolaSnagSystem(multiSnag, pk, playerLine, 0, 16, 'linha-comum-150', rabCands, 0.016);
  const snagExclA = new Map<string, LineContactExclusion>();
  for (const ss of multiSnag.slots) {
    if (ss.active && ss.targetId) {
      snagExclA.set(ss.targetId, {
        sLine: ss.sLine,
        contactPoint: ss.contactPoint,
        dist: ss.lastMatchDist ?? 0.3,
        attachMode: ss.attachMode,
      });
    }
  }
  const cruzoResA = stepMultiCruzoSystem(
    multiCruzo,
    pk,
    playerLine,
    0,
    16,
    'linha-comum-150',
    cruzoCands,
    0.016,
    undefined,
    snagExclA,
  );
  assert.equal(snagResA.hookedBotIds.has('bot-1'), true, 'rabiola snag must register on rabiola contact');
  assert.equal(multiSnag.slots[0].attachMode, 'rabiola');
  assert.equal(
    cruzoResA.engagedBotIds.includes('bot-1'),
    false,
    'single contact on rabiola must NEVER simultaneously trigger main-line cruzo',
  );

  // Case B: Two spatially independent contacts on the same bot (>= 0.14 param delta & >= 2.6m 3D apart)
  // Player line crosses bot's main line low (sLine ~0.20) AND bot's long rabiola high (sLine ~0.87, >20m away)
  for (const s of multiSnag.slots) resetRabiolaSnagState(s);
  const farPlayerLine = makeSegmentArray(0, 1.3, 0, 0, 28, 30, 16);
  const farBotMain = makeSegmentArray(-5, 6.5, 6.5, 5, 6.5, 6.5, 16);
  const farBotRab = makeSegmentArray(-3, 24.5, 26.2, 3, 24.5, 26.2, 12);
  assert.equal(
    isSameLineContact(0.2, { x: 0, y: 6.5, z: 6.5 }, 0.87, { x: 0, y: 24.5, z: 26.2 }),
    false,
  );
  const rabCandsB: RabiolaSnagCandidate[] = [
    {
      mode: 'bot_flying',
      targetId: 'bot-2',
      targetName: 'Lucas',
      botLineId: 'linha-comum-150',
      botKite,
      rabiolaPositions: farBotRab,
      rabiolaCount: 12,
    },
  ];
  const cruzoCandsB: CruzoStepCandidate[] = [
    {
      botId: 'bot-2',
      botLineId: 'linha-comum-150',
      botKite,
      linePositions: farBotMain,
      startNode: 0,
      nodeCount: 16,
    },
  ];
  const snagResB = stepMultiRabiolaSnagSystem(multiSnag, pk, farPlayerLine, 0, 16, 'linha-comum-150', rabCandsB, 0.016);
  const snagExclB = new Map<string, LineContactExclusion>();
  for (const ss of multiSnag.slots) {
    if (ss.active && ss.targetId) {
      snagExclB.set(ss.targetId, {
        sLine: ss.sLine,
        contactPoint: ss.contactPoint,
        dist: ss.lastMatchDist ?? 0.3,
        attachMode: ss.attachMode,
      });
    }
  }
  const cruzoResB = stepMultiCruzoSystem(
    multiCruzo,
    pk,
    farPlayerLine,
    0,
    16,
    'linha-comum-150',
    cruzoCandsB,
    0.016,
    undefined,
    snagExclB,
  );
  assert.equal(snagResB.hookedBotIds.has('bot-2'), true, 'independent rabiola contact processes normally');
  assert.equal(cruzoResB.engagedBotIds.includes('bot-2'), true, 'independent main-line contact processes separately');
});
