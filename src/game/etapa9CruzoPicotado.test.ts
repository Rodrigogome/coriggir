import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  createBotVsBotPairState,
  KiteBotWorldManager,
  stepBotVsBotCruzoPair,
  type BotVsBotCruzoParticipant,
} from './kiteBots';
import {
  CRUZO_CONSTANTS,
  createInitialCruzoState,
  createInitialMultiRabiolaSnagState,
  createInitialRabiolaSnagState,
  createRabiolaPicotadaPairState,
  findSweptPolylineCrossing,
  stepCruzoSystem,
  stepDetachedPiecesCollisionAndAparo,
  stepMultiRabiolaSnagSystem,
  stepRabiolaPicotadaPair,
  stepRabiolaSnagSystem,
} from './kiteCruzo';
import { type KiteModelId } from './kiteCustomization';
import { kiteHasRabiola } from './kiteInventory';
import { DetachedLinePieceEntity, KitePhysicalLine } from './kiteLine';
import { getKiteModelCombatProfile } from './kiteLineTypes';
import { createInitialKiteState, launchKite } from './kitePhysics';
import { DetachedRabiolaEntity, KiteRabiola } from './kiteRabiola';
import { createInitialPlayerState } from './physics';
import { computeAirborneLineLayout, consumeChainFromCut, createCarretilhaLineChain } from './recoveredLine';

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

function makeBowPolyline(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  count: number,
  bowFn: (t: number) => { dx: number; dy: number; dz: number },
): Float32Array {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const off = bowFn(t);
    arr[i * 3] = ax + (bx - ax) * t + off.dx;
    arr[i * 3 + 1] = ay + (by - ay) * t + off.dy;
    arr[i * 3 + 2] = az + (bz - az) * t + off.dz;
  }
  return arr;
}

test('Etapa 9 Test 1 & 2: Cortar linha de bot em movimento em diferentes ângulos e pipas distantes (corte no ponto real de interseção)', () => {
  const player = createInitialPlayerState();
  const pk = createInitialKiteState(player);
  launchKite(pk, player, 48);
  pk.x = 0;
  pk.y = 40;
  pk.z = 44;
  pk.isPulling = true;
  pk.tension = 0.92;

  const botKite = createInitialKiteState(player);
  launchKite(botKite, player, 48);
  // Bot kite is > 55m away from player kite, yet lines cross near s ~ 0.48
  botKite.x = 58;
  botKite.y = 42;
  botKite.z = 22;
  botKite.isPulling = false;
  botKite.tension = 0.42;

  const anglesDeg = [25, 60, 90];
  for (const deg of anglesDeg) {
    const rad = (deg * Math.PI) / 180;
    const cruzo = createInitialCruzoState();
    const playerLine = makeSegmentArray(-22, 1.4, 22, 22, 40, 44, 20);
    // Moving bot line passing obliquely at exact mid crossing (0, 20.7, 33) while kites sit >55m apart
    const midX = 0;
    const midY = 20.7;
    const midZ = 33;
    const halfLen = 28;
    const dx = Math.cos(rad) * halfLen;
    const dz = Math.sin(rad) * halfLen;

    let cutRes = null;
    for (let step = 0; step < 90; step++) {
      const sway = Math.sin(step * 0.25) * 0.85;
      const prevBot = makeSegmentArray(
        midX - dx,
        midY - 2.0,
        midZ - dz + sway * 0.7,
        midX + dx,
        midY + 2.0,
        midZ + dz + sway * 0.7,
        20,
      );
      const curBot = makeSegmentArray(
        midX - dx,
        midY - 2.0,
        midZ - dz + sway,
        midX + dx,
        midY + 2.0,
        midZ + dz + sway,
        20,
      );
      cutRes = stepCruzoSystem(
        cruzo,
        pk,
        playerLine,
        0,
        20,
        'linha-hyperion',
        [
          {
            botId: 'bot-moving',
            botLineId: 'linha-krypton-x',
            botKite,
            linePositions: curBot,
            prevLinePositions: prevBot,
            startNode: 0,
            nodeCount: 20,
            modelId: 'tradicional',
            kiteScale: 2.2,
          },
        ],
        0.04,
        undefined,
        undefined,
        {
          playerPrevPositions: playerLine,
          playerModelId: 'raia_veloster',
          playerKiteScale: 2.2,
        },
      );
      if (cutRes.botCut) break;
    }

    assert.ok(cutRes?.botCut, `Bot line must cut cleanly at ${deg}° crossing even when kites are >55m apart`);
    assert.ok(
      cutRes.cutPoint && Math.hypot(cutRes.cutPoint.x - midX, cutRes.cutPoint.z - midZ) < 3.0,
      `Cut must happen at real line intersection (~0,33), got (${cutRes.cutPoint?.x.toFixed(2)}, ${cutRes.cutPoint?.z.toFixed(2)})`,
    );
    assert.ok(
      cutRes.cutParamBot !== null &&
        cutRes.cutParamBot !== undefined &&
        cutRes.cutParamBot > 0.25 &&
        cutRes.cutParamBot < 0.75,
    );
  }
});

test('Etapa 9 Test 3: Detecção contínua (swept) impede que linhas rápidas atravessem umas às outras sem contato', () => {
  // Line A starts at z = 10 and jumps straight to z = 14 in a single step,
  // passing right through stationary Line B at z = 12 (never closer than 2m at endpoints!).
  const prevA = makeSegmentArray(-8, 12, 10, 8, 12, 10, 14);
  const curA = makeSegmentArray(-8, 12, 14, 8, 12, 14, 14);
  const prevB = makeSegmentArray(0, 6, 12, 0, 18, 12, 14);
  const curB = makeSegmentArray(0, 6, 12, 0, 18, 12, 14);

  const swept = findSweptPolylineCrossing(
    curA,
    prevA,
    0,
    14,
    curB,
    prevB,
    0,
    14,
    0.05,
    0.95,
    0.05,
    0.95,
    CRUZO_CONSTANTS.engageDistanceM,
  );
  assert.ok(swept, 'Swept crossing detector must catch fast crossing through z=12');
  assert.ok(swept.dist < CRUZO_CONSTANTS.engageDistanceM, `Swept contact dist (${swept.dist.toFixed(3)}) must be within engage radius`);
  assert.ok(Math.abs(swept.ptA.z - 12) < 0.6 && Math.abs(swept.ptA.x) < 0.6, 'Contact point must locate real swept mid-step crossing');

  // Verify stepCruzoSystem engages on a single swept pass-through frame (no tunneling!)
  const player = createInitialPlayerState();
  const pk = createInitialKiteState(player);
  launchKite(pk, player, 28);
  const botKite = createInitialKiteState(player);
  launchKite(botKite, player, 28);
  const cruzo = createInitialCruzoState();
  const res = stepCruzoSystem(
    cruzo,
    pk,
    curA,
    0,
    14,
    'linha-zorvex',
    [
      {
        botId: 'bot-fast',
        botLineId: 'linha-krypton-x',
        botKite,
        linePositions: curB,
        prevLinePositions: prevB,
        startNode: 0,
        nodeCount: 14,
      },
    ],
    0.016,
    undefined,
    undefined,
    { playerPrevPositions: prevA },
  );
  assert.equal(res.active, true, 'stepCruzoSystem must engage immediately on fast swept crossing without tunneling');
});

test('Etapa 9 Test 4, 5, 6, 7 & 8: Rabiola escorrega, trava em fitinha ou em dois pontos; puxão fraco não corta; puxão forte corta em duas metades inteiras', () => {
  const palette = ['#e63946', '#f1faee', '#1d3557'];
  const rab = new KiteRabiola({
    totalLengthMeters: 16,
    randomSeed: 31,
    colorPalette: palette,
  });
  rab.resetAt(new THREE.Vector3(0, 22, 16), new THREE.Vector3(0.4, -0.35, -1.0));
  for (let i = 0; i < 25; i++) {
    rab.update(
      new THREE.Vector3(0, 22, 16),
      {
        windX: 0.5,
        windY: 0,
        windZ: -1.4,
        kiteVx: 0,
        kiteVy: 0,
        kiteVz: 0,
        desbiquePulse: 0.15,
        isPulling: false,
        desbiqueActive: true,
      },
      i * 0.016,
      0.016,
      flatGround,
    );
  }
  const anchorUs = rab.getRibbonAnchorUs();
  assert.ok(anchorUs.length >= 6, 'Rabiola must expose physical fitinha anchor positions');

  const player = createInitialPlayerState();
  const pk = createInitialKiteState(player);
  launchKite(pk, player, 26);
  const botKite = createInitialKiteState(player);
  launchKite(botKite, player, 26);

  // Test 4 & 5 & 7: Sliding initially, locking onto a fitinha, weak pull NEVER cuts
  const rabSpine = rab.getSpinePositions();
  const rabCount = rab.getSpineCount();
  const targetFitinhaU = anchorUs[Math.floor(anchorUs.length * 0.5)];
  const fitIdx = Math.max(1, Math.min(rabCount - 2, Math.round(targetFitinhaU * (rabCount - 1))));
  const fx = rabSpine[fitIdx * 3];
  const fy = rabSpine[fitIdx * 3 + 1];
  const fz = rabSpine[fitIdx * 3 + 2];

  const dummyCruzo = createInitialCruzoState();
  const snagFitinha = createInitialRabiolaSnagState();
  const playerLineFitinha = makeSegmentArray(fx - 6, fy - 1.2, fz - 1.5, fx + 6, fy + 1.2, fz + 1.5, 16);

  pk.isPulling = false;
  pk.tension = 0.28;
  botKite.isPulling = false;
  botKite.tension = 0.25;

  const phasesSeen = new Set<string>();
  for (let i = 0; i < 45; i++) {
    const res = stepRabiolaSnagSystem(
      snagFitinha,
      dummyCruzo,
      pk,
      playerLineFitinha,
      0,
      16,
      'linha-zorvex',
      [
        {
          mode: 'bot_flying',
          targetId: 'bot-fitinha',
          targetName: 'Bot Fita',
          botLineId: 'linha-krypton-x',
          botKite,
          rabiolaPositions: rabSpine,
          rabiolaCount: rabCount,
          rabiolaAnchorUs: anchorUs,
        },
      ],
      0.04,
      { wind: { x: 1.4, y: 0, z: -1.2 } },
    );
    if (res.contactPhase) phasesSeen.add(res.contactPhase);
    assert.equal(res.rabiolaPicotadaTargetId ?? null, null, 'Weak pull must NEVER cut rabiola');
  }
  assert.ok(phasesSeen.has('sliding'), 'Rabiola must slide cleanly on initial contact before locking');
  assert.ok(
    phasesSeen.has('caught_fitinha') || snagFitinha.caughtLoopParam !== null,
    'Rabiola must lock onto a nearby fitinha',
  );

  // Test 8: Strong pull cuts at caught fitinha point into two whole halves (1 kept stump + 1 whole falling piece)
  let picotadaParam: number | null = null;
  for (let i = 0; i < 65; i++) {
    pk.isPulling = true;
    pk.tension = 0.95;
    pk.reelVelocity = 3.2;
    const res = stepRabiolaSnagSystem(
      snagFitinha,
      dummyCruzo,
      pk,
      playerLineFitinha,
      0,
      16,
      'linha-aetheron',
      [
        {
          mode: 'bot_flying',
          targetId: 'bot-fitinha',
          targetName: 'Bot Fita',
          botLineId: 'linha-krypton-x',
          botKite,
          rabiolaPositions: rabSpine,
          rabiolaCount: rabCount,
          rabiolaAnchorUs: anchorUs,
        },
      ],
      0.04,
      { wind: { x: 1.4, y: 0, z: -1.2 }, playerReelingIn: true },
    );
    if (res.rabiolaPicotadaTargetId === 'bot-fitinha') {
      picotadaParam = res.rabiolaPicotadaParamU ?? 0.5;
      break;
    }
  }
  assert.ok(picotadaParam !== null, 'Strong pull must trigger rabiola picotada at caught point');
  const splitOut = rab.splitAtParamIntoPieces(picotadaParam, { x: 1, y: 0.1, z: 0 }, 1);
  assert.ok(splitOut);
  assert.equal(splitOut.pieces.length, 1, 'Picotada must drop 1 whole outer half + 1 attached inner half (never random fragments)');
  assert.ok(splitOut.keptMeters > 1 && splitOut.severedMeters > 1);
  const detachedHalf = DetachedRabiolaEntity.fromExtractedPiece(splitOut.pieces[0], 101, palette);
  const startY = detachedHalf.rabiola.getSpinePositions()[1];
  for (let i = 0; i < 20; i++) {
    detachedHalf.update({ x: 1.5, y: 0, z: -1.2 }, i * 0.03, 0.03, flatGround);
  }
  assert.ok(detachedHalf.rabiola.getSpinePositions()[1] < startY, 'Severed rabiola half falls as a whole structure');
  detachedHalf.dispose();
  rab.dispose();

  // Test 6: Locking onto TWO contact points on a bent rabiola
  const bentRab = makeBowPolyline(0, 24, 10, 0, 10, 10, 18, (t) => ({
    dx: 0,
    dy: 0,
    dz: Math.sin(t * Math.PI) * 5.0,
  }));
  // Line along Y at x=0, z=13.2 piercing both legs of the U-shaped rabiola (at t ~ 0.22 and t ~ 0.78)
  const piercingLine = makeSegmentArray(0, 25, 13.2, 0, 9, 13.2, 16);
  const snagTwo = createInitialMultiRabiolaSnagState();
  let lockedTwo = false;
  let pinCount = 0;
  for (let i = 0; i < 30; i++) {
    pk.isPulling = false;
    pk.tension = 0.35;
    const res = stepMultiRabiolaSnagSystem(
      snagTwo,
      pk,
      piercingLine,
      0,
      16,
      'linha-zorvex',
      [
        {
          mode: 'bot_flying',
          targetId: 'bot-two',
          targetName: 'Bot 2Pts',
          botLineId: 'linha-krypton-x',
          botKite,
          rabiolaPositions: bentRab,
          rabiolaCount: 18,
        },
      ],
      0.04,
    );
    if (res.primary.contactPhase === 'caught_two_points') {
      lockedTwo = true;
      pinCount = Math.max(pinCount, res.playerPins.length);
      break;
    }
  }
  assert.equal(lockedTwo, true, 'Bent rabiola crossing at two distinct spots must lock in caught_two_points');
  assert.ok(pinCount >= 2, `Two-point lock must apply pins at both crossings (got ${pinCount})`);
});

test('Etapa 9 Test 9, 10 & 11: Atrito entre linhas de pipas mandadas, trava em 1 ou 2 pontos, desgaste gradual, puxão fraco não rompe e puxão forte rompe inteiro sem duplicar estoque', () => {
  const player = createInitialPlayerState();
  const pk = createInitialKiteState(player);
  launchKite(pk, player, 40);
  const botKite = createInitialKiteState(player);
  launchKite(botKite, player, 40);

  // Curved lines forming two distinct contact crossings -> Test 9 (1/2-point lock + sliding)
  const lineA = makeBowPolyline(0, 1.5, 0, 0, 32, 30, 22, (t) => ({
    dx: Math.sin(t * Math.PI) * 3.5,
    dy: 0,
    dz: 0,
  }));
  const lineB = makeSegmentArray(-6, 16, 15, 6, 16, 15, 22);
  // Bow B forward in X/Y to pierce A twice
  const lineBTwoCross = makeBowPolyline(2.0, 6, 6, 2.0, 28, 25, 22, (t) => ({
    dx: -Math.sin(t * Math.PI) * 1.4,
    dy: 0,
    dz: 0,
  }));
  const lineAStraight = makeSegmentArray(1.8, 4, 4, 1.8, 30, 27, 22);

  const cruzoTwo = createInitialCruzoState();
  pk.isPulling = false;
  pk.tension = 0.3;
  botKite.isPulling = false;
  botKite.tension = 0.3;
  let sawLockTwo = false;
  for (let i = 0; i < 40; i++) {
    const r = stepCruzoSystem(
      cruzoTwo,
      pk,
      lineAStraight,
      0,
      22,
      'linha-zorvex',
      [
        {
          botId: 'bot-two-lock',
          botLineId: 'linha-krypton-x',
          botKite,
          linePositions: lineBTwoCross,
          startNode: 0,
          nodeCount: 22,
        },
      ],
      0.04,
    );
    if (r.contactPhase === 'locked_two') sawLockTwo = true;
    assert.equal(r.botCut, false, 'Passive/weak contact must wear gradually without rupturing');
    assert.equal(r.playerCut, false, 'Passive/weak contact must wear gradually without rupturing');
  }
  assert.equal(sawLockTwo, true, 'Two-point line lock must engage when crossed at two distinct spots');
  assert.ok(cruzoTwo.botCutDamage > 0 && cruzoTwo.botCutDamage <= 0.85, 'Gradual passive wear stays below rupture cap');

  // Now Test 10 & 11: gradual wear builds cleanly across frames and strong pull ruptures at greatest wear without stock inflation
  const cruzoWear = createInitialCruzoState();
  const wearSamples: number[] = [];
  let cutOutcome = null;
  for (let i = 0; i < 80; i++) {
    pk.isPulling = true;
    pk.tension = 0.94;
    pk.reelVelocity = 2.8;
    const prevA = lineA;
    const prevB = makeSegmentArray(-6, 16, 15 + Math.sin(i * 0.2) * 0.25, 6, 16, 15 + Math.sin(i * 0.2) * 0.25, 22);
    const curB = makeSegmentArray(-6, 16, 15 + Math.sin((i + 1) * 0.2) * 0.25, 6, 16, 15 + Math.sin((i + 1) * 0.2) * 0.25, 22);
    const r = stepCruzoSystem(
      cruzoWear,
      pk,
      lineA,
      0,
      22,
      'linha-aetheron',
      [
        {
          botId: 'bot-wear',
          botLineId: 'linha-krypton-x',
          botKite,
          linePositions: curB,
          prevLinePositions: prevB,
          startNode: 0,
          nodeCount: 22,
        },
      ],
      0.04,
      undefined,
      undefined,
      { playerPrevPositions: prevA },
    );
    wearSamples.push(r.botCutProgress);
    if (r.botCut) {
      cutOutcome = r;
      break;
    }
  }
  assert.ok(wearSamples.length >= 3, 'Line rupture must take gradual multi-frame abrasion, not instant 1-frame snap');
  assert.ok(cutOutcome?.botCut, 'Strong pull must rupture opponent line after gradual wear');

  // Verify carretilha stock never increases when cutting or retrieving
  const chain = createCarretilhaLineChain('linha-aetheron', null, 450);
  const before = chain.totalLengthMeters;
  const consumed = consumeChainFromCut(chain, 18);
  assert.equal(consumed.baseLostMeters, 18);
  assert.equal(chain.totalLengthMeters, before - 18);
  const layout = computeAirborneLineLayout(chain, 25);
  assert.ok(layout.totalWoundMeters <= before);
  assert.ok(lineB.length > 0);
});

test('Etapa 9 Test 12: Segmentos em queda reagem ao vento/gravidade, não somem, e são aparados/cortados em 2 metades inteiras por jogador e bots', () => {
  const player = createInitialPlayerState();
  const playerKite = createInitialKiteState(player);
  launchKite(playerKite, player, 32);
  const botKite = createInitialKiteState(player);
  launchKite(botKite, player, 32);

  // Detached falling line piece (6m) crossed by a bot line with strong pull -> splits into 2 whole halves
  const detachedLine = new DetachedLinePieceEntity(
    {
      meters: 6.0,
      positions: makeSegmentArray(-3, 14, 14, 3, 14, 14, 12),
      prevPositions: makeSegmentArray(-3, 14, 14, 3, 14, 14, 12),
      nodeCount: 12,
      phaseOffset: 0.4,
    },
    { color: 0x00ffff },
    { lineId: 'linha-zorvex' },
  );

  // Step in wind & gravity first to verify natural non-frozen descent
  const yBefore = detachedLine.positions[1];
  for (let i = 0; i < 12; i++) {
    detachedLine.update({ x: 1.8, y: 0.05, z: 1.2 }, i * 0.03, 0.03, flatGround);
  }
  assert.ok(detachedLine.positions[1] < yBefore && !detachedLine.collected);

  // Bot cuts the falling detached line piece
  const midY = detachedLine.positions[1];
  const botLine = makeSegmentArray(0, 1.4, 0, 0, 28, 28, 16);
  let botSplit = null;
  for (let i = 0; i < 40; i++) {
    botKite.isPulling = true;
    botKite.tension = 0.94;
    const res = stepDetachedPiecesCollisionAndAparo(
      [
        {
          id: 'bot-1',
          kind: 'bot',
          lineId: 'linha-drako-z',
          kite: botKite,
          linePositions: botLine,
          prevLinePositions: botLine,
          startNode: 0,
          nodeCount: 16,
          anchorPos: { x: 0, y: 0, z: 0 },
          isReelingIn: true,
        },
      ],
      [detachedLine],
      [],
      0.04,
    );
    if (res.splitLinePieces.length > 0) {
      botSplit = detachedLine.splitAtParamIntoPieces(
        res.splitLinePieces[0].paramU,
        res.splitLinePieces[0].shearDir,
        2,
      );
      break;
    }
  }
  assert.ok(botSplit && botSplit.length === 2, 'Bot cutting a falling line segment produces 2 whole halves');
  const sumMeters = botSplit[0].totalLengthMeters + botSplit[1].totalLengthMeters;
  assert.ok(Math.abs(sumMeters - 6.0) < 0.02 && midY < yBefore);
  botSplit.forEach((p) => p.dispose());
  detachedLine.dispose();

  // Detached falling rabiola piece hooked & aparada smoothly without instant vanish
  const rab = new KiteRabiola({ totalLengthMeters: 12, colorPalette: ['#ef4444', '#facc15'] });
  rab.resetAt(new THREE.Vector3(-4, 15.5, 13), new THREE.Vector3(1.0, 0, 0));
  const rabSplit = rab.splitAtParamIntoPieces(0.15, { x: 1, y: 0, z: 0 }, 0)!;
  const dr = DetachedRabiolaEntity.fromExtractedPiece(rabSplit.pieces[0], 11, ['#ef4444', '#facc15']);
  const playerLine = makeSegmentArray(0, 1.4, 0, 0, 26, 24, 16);
  const head = dr.rabiola.getSpinePositions();
  const rInt = [
    {
      id: dr.id,
      nodeCount: dr.rabiola.getSpineCount(),
      totalLengthMeters: dr.rabiola.getTotalLengthMeters(),
      positions: head,
      prevPositions: dr.rabiola.getSpinePreStepPositions(),
      hasLanded: false,
      collected: false,
      hookedById: null,
      hookParamPiece: 0,
      hookParamLine: 0,
      hookElapsed: 0,
      sliceStress: 0,
    },
  ];
  playerKite.isPulling = false;
  playerKite.tension = 0.25;
  const resSnap = stepDetachedPiecesCollisionAndAparo(
    [
      {
        id: 'player',
        kind: 'player',
        lineId: 'linha-krypton-x',
        kite: playerKite,
        linePositions: playerLine,
        prevLinePositions: playerLine,
        startNode: 0,
        nodeCount: 16,
        anchorPos: { x: 0, y: 0, z: 0 },
      },
    ],
    [],
    rInt,
    0.04,
  );
  assert.ok(
    resSnap.rabiolaPiecePins.has(dr.id) || rInt[0].hookedById === 'player',
    'Falling rabiola half hooks cleanly onto player line for aparo',
  );
  dr.dispose();
  rab.dispose();
});

test('Etapa 9 Test 13: Simetria Bot↔Bot no cruzo e picotado de rabiola (e manager atualiza linhas antes da colisão)', () => {
  const player = createInitialPlayerState();
  const kiteA = createInitialKiteState(player);
  launchKite(kiteA, player, 36);
  kiteA.isPulling = true;
  kiteA.tension = 0.94;
  const kiteB = createInitialKiteState(player);
  launchKite(kiteB, player, 36);
  kiteB.isPulling = false;
  kiteB.tension = 0.35;

  // Bot A crosses Bot B symmetrically at mid-air crossing
  const lineA = makeSegmentArray(-10, 1.4, 14, 10, 28, 14, 18);
  const lineB = makeSegmentArray(0, 1.4, 4, 0, 28, 24, 18);
  const a: BotVsBotCruzoParticipant = {
    botId: 'bot-a',
    botName: 'Bot A',
    lineId: 'linha-aetheron',
    kite: kiteA,
    linePositions: lineA,
    prevLinePositions: lineA,
    startNode: 0,
    nodeCount: 18,
    modelId: 'raia',
    kiteScale: 2.2,
  };
  const b: BotVsBotCruzoParticipant = {
    botId: 'bot-b',
    botName: 'Bot B',
    lineId: 'linha-krypton-x',
    kite: kiteB,
    linePositions: lineB,
    prevLinePositions: lineB,
    startNode: 0,
    nodeCount: 18,
    modelId: 'tradicional',
    kiteScale: 2.2,
  };

  const botState = createBotVsBotPairState('bot-a', 'bot-b');
  let botCutWinner: string | null = null;
  for (let i = 0; i < 80; i++) {
    const res = stepBotVsBotCruzoPair(botState, a, b, 0.04);
    if (res.winnerBotId) {
      botCutWinner = res.winnerBotId;
      break;
    }
  }
  assert.equal(botCutWinner, 'bot-a', 'Stronger pulling bot A cuts bot B symmetrically via BotVsBot cruzo');

  // Bot-vs-Bot rabiola picotada
  const botRab = makeSegmentArray(-4, 18, 14, 4, 18, 14, 14);
  const cutterLine = makeSegmentArray(0, 1.4, 14, 0, 26, 14, 16);
  const picotadaState = createRabiolaPicotadaPairState();
  let botPicotada = false;
  for (let i = 0; i < 65; i++) {
    const res = stepRabiolaPicotadaPair(
      picotadaState,
      cutterLine,
      0,
      16,
      'linha-hyperion',
      kiteA,
      botRab,
      14,
      kiteB,
      0.04,
      { cutterPrevPositions: cutterLine, targetRabPrevPositions: botRab },
    );
    if (res.picotada) {
      botPicotada = true;
      break;
    }
  }
  assert.equal(botPicotada, true, 'Bot line must be able to picotar another bot rabiola symmetrically');

  // Manager single-frame alignment sanity check
  const scene = new THREE.Scene();
  const mgr = new KiteBotWorldManager(scene, 2, false);
  const dummyPlayer = createInitialPlayerState();
  const dummyPlayerKite = createInitialKiteState(dummyPlayer);
  launchKite(dummyPlayerKite, dummyPlayer, 22);
  const phys = new KitePhysicalLine(24);
  phys.resetAt({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 18, z: 16 });
  mgr.bots[0].sim.kite.mode = 'flying';
  mgr.update(0.1, 0.016, dummyPlayerKite, phys, 'linha-zorvex', true, [], [], dummyPlayer);
  const kiteTipDist = Math.hypot(
    mgr.bots[0].line.sim.positions[(mgr.bots[0].line.sim.nodeCount - 1) * 3] - mgr.bots[0].kite.group.position.x,
    mgr.bots[0].line.sim.positions[(mgr.bots[0].line.sim.nodeCount - 1) * 3 + 2] - mgr.bots[0].kite.group.position.z,
  );
  assert.ok(kiteTipDist < 1.5, `Bot line endpoint must align with current-frame kite position (dist=${kiteTipDist.toFixed(2)}m)`);
  mgr.dispose();
  phys.dispose();
});

test('Etapa 9 Test 14: Todos os 6 modelos (Pipa comum, Pipão, Raia, Raia Veloster, Peixinho, Flechinha) respeitam perfil, rabiola e resistência', () => {
  const models: Array<{ label: string; modelId: KiteModelId; scale: number; expectRabiola: boolean }> = [
    { label: 'Pipa comum', modelId: 'tradicional', scale: 2.2, expectRabiola: true },
    { label: 'Pipão', modelId: 'tradicional', scale: 2.85, expectRabiola: true },
    { label: 'Raia', modelId: 'raia', scale: 2.2, expectRabiola: false },
    { label: 'Raia Veloster', modelId: 'raia_veloster', scale: 2.2, expectRabiola: false },
    { label: 'Peixinho', modelId: 'peixinho', scale: 2.2, expectRabiola: true },
    { label: 'Flechinha', modelId: 'flechinha', scale: 2.2, expectRabiola: true },
  ];

  const pipaoProf = getKiteModelCombatProfile('tradicional', 2.85);
  const comumProf = getKiteModelCombatProfile('tradicional', 2.2);
  const velosterProf = getKiteModelCombatProfile('raia_veloster', 2.2);
  assert.ok(pipaoProf.resistanceMult > comumProf.resistanceMult, 'Pipão must have higher line resistance than Pipa comum');
  assert.ok(velosterProf.maneuverCutMult > comumProf.maneuverCutMult, 'Raia Veloster must have faster sawing agility');

  const player = createInitialPlayerState();
  for (const m of models) {
    assert.equal(
      kiteHasRabiola(m.modelId),
      m.expectRabiola,
      `${m.label} rabiola presence must match model spec`,
    );
    const prof = getKiteModelCombatProfile(m.modelId, m.scale);
    assert.equal(prof.hasRabiola, m.expectRabiola);

    const kPlayer = createInitialKiteState(player);
    launchKite(kPlayer, player, 32);
    kPlayer.isPulling = true;
    kPlayer.tension = 0.9;
    const kBot = createInitialKiteState(player);
    launchKite(kBot, player, 32);
    kBot.isPulling = false;
    kBot.tension = 0.35;

    const lineP = makeSegmentArray(-8, 1.4, 14, 8, 26, 14, 16);
    const lineB = makeSegmentArray(0, 1.4, 6, 0, 26, 22, 16);
    const cruzo = createInitialCruzoState();
    let severed = false;
    for (let i = 0; i < 90; i++) {
      const r = stepCruzoSystem(
        cruzo,
        kPlayer,
        lineP,
        0,
        16,
        'linha-hyperion',
        [
          {
            botId: `bot-${m.modelId}`,
            botLineId: 'linha-krypton-x',
            botKite: kBot,
            linePositions: lineB,
            startNode: 0,
            nodeCount: 16,
            modelId: m.modelId,
            kiteScale: m.scale,
          },
        ],
        0.04,
        undefined,
        undefined,
        {
          playerModelId: m.modelId,
          playerKiteScale: m.scale,
        },
      );
      if (r.botCut) {
        severed = true;
        break;
      }
    }
    assert.equal(severed, true, `${m.label} must participate cleanly in cruzo cutting`);
  }
});
