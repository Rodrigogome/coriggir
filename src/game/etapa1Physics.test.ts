import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeRabiolaLossProfile,
  createInitialKiteState,
  launchKite,
  resolveKitePhysicalBalanceProfile,
  stepKitePhysics,
} from './kitePhysics';
import {
  createCutKiteFromPlayerState,
  rotateLocalToWorld,
  stepCutKiteGlideFall,
  stepDetachedPiecesCollisionAndAparo,
  type CutKiteEntityState,
  type DetachedPieceCarrier,
  type DetachedRabiolaPieceInteractable,
} from './kiteCruzo';
import { createDefaultCustomizationForModel, FRAME_PRESETS } from './kiteCustomization';
import { CutTrailingLineSim, DetachedLinePieceEntity } from './kiteLine';
import { DetachedRabiolaEntity, KiteRabiola } from './kiteRabiola';
import { createInitialPlayerState } from './physics';

const flatGround = () => 0;

function makeCutSample(overrides: Partial<CutKiteEntityState> = {}): CutKiteEntityState {
  const modelId = overrides.modelId ?? 'tradicional';
  return {
    cutId: `etapa1-${modelId}`,
    botId: 'bot-etapa1',
    botName: 'Teste',
    modelId,
    kiteName: 'Pipa Teste',
    customization: createDefaultCustomizationForModel(modelId),
    rabiolaMeters: 16,
    initialRabiolaMeters: 16,
    kiteScale: 2.2,
    x: 0,
    y: 42,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.45,
    roll: 0,
    cutElapsed: 0,
    hasLanded: false,
    collected: false,
    swayPhase: 0.5,
    ageAfterLanding: 0,
    trailingLineMeters: 20,
    cutInitSpeed: 0,
    ...overrides,
  };
}

function makeLineSegment(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  nodeCount = 24,
): Float32Array {
  const arr = new Float32Array(nodeCount * 3);
  for (let i = 0; i < nodeCount; i++) {
    const t = i / (nodeCount - 1);
    arr[i * 3] = ax + (bx - ax) * t;
    arr[i * 3 + 1] = ay + (by - ay) * t;
    arr[i * 3 + 2] = az + (bz - az) * t;
  }
  return arr;
}

test('1. Pipa cortada em movimento lateral segue embalo ~0.5s, da disparos com bico a frente sem girar logo e depois perde sustentacao', () => {
  const player = createInitialPlayerState();
  const flying = createInitialKiteState(player);
  launchKite(flying, player, 100);
  flying.x = 6;
  flying.y = 48;
  flying.z = 26;
  flying.vx = 6.2; // Lateral motion (+X)
  flying.vy = 0.6;
  flying.vz = 1.4;
  flying.isPulling = true;
  flying.bicoAngle = 0.9;
  flying.rabiolaMeters = 16;
  flying.initialRabiolaMeters = 16;

  const cut = createCutKiteFromPlayerState({
    playerKite: flying,
    modelId: 'tradicional',
    kiteName: 'Pipa Lateral',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 16,
    cutParamPlayer: 0.55,
    cutSeq: 1,
    lineId: 'linha-comum',
  });

  assert.equal(cut.cutWhileMoving, true);

  const wind = { x: 0.4, y: 0.05, z: 2.2 };
  const dt = 1 / 30;
  let xAtHalfSec = cut.x;
  let maxAbsSpinYawFirstSec = 0;
  const dartForwardDots: number[] = [];
  let yAt1_5s = cut.y;
  let yAt4_5s = cut.y;

  for (let step = 0; step < 150; step++) {
    stepCutKiteGlideFall(cut, wind, dt, flatGround);
    const t = cut.cutElapsed;
    if (Math.abs(t - 0.5) < dt * 0.6) {
      xAtHalfSec = cut.x;
    }
    if (t <= 1.0) {
      maxAbsSpinYawFirstSec = Math.max(maxAbsSpinYawFirstSec, Math.abs(cut.voadaSpinOmegaYaw ?? 0));
    }
    if (t >= 0.55 && t <= 1.35) {
      const spd = Math.hypot(cut.vx, cut.vy, cut.vz);
      if (spd > 0.35) {
        const bicoWorld = rotateLocalToWorld({ x: 0, y: 1, z: 0 }, cut.yaw, cut.pitch, cut.roll);
        const dot =
          (bicoWorld.x * cut.vx + bicoWorld.y * cut.vy + bicoWorld.z * cut.vz) / spd;
        dartForwardDots.push(dot);
      }
    }
    if (Math.abs(t - 1.5) < dt * 0.6) yAt1_5s = cut.y;
    if (Math.abs(t - 4.5) < dt * 0.6) yAt4_5s = cut.y;
  }

  assert.ok(
    xAtHalfSec - 6 > 1.8,
    `Must carry lateral embalo during first ~0.5s (dx=${(xAtHalfSec - 6).toFixed(2)}m)`,
  );
  assert.ok(
    maxAbsSpinYawFirstSec < 1.35,
    `Must NOT spin rapidly right after moving cut (maxOmegaYaw=${maxAbsSpinYawFirstSec.toFixed(2)})`,
  );
  const avgDartDot =
    dartForwardDots.reduce((acc, v) => acc + v, 0) / Math.max(1, dartForwardDots.length);
  assert.ok(
    avgDartDot > 0.25,
    `Bico must point forward during aerodynamic darts (avgDot=${avgDartDot.toFixed(3)})`,
  );
  assert.ok(
    yAt4_5s < yAt1_5s - 1.5,
    `Must lose lift and descend naturally after darts (y@1.5s=${yAt1_5s.toFixed(2)}, y@4.5s=${yAt4_5s.toFixed(2)})`,
  );
});

test('2. Pipa cortada enquanto desce continua descendo no embalo inicial, faz disparos sem girar logo e depois cai naturalmente', () => {
  const cut = makeCutSample({
    y: 52,
    vx: 1.5,
    vy: -4.8,
    vz: 1.2,
    cutInitSpeed: Math.hypot(1.5, -4.8, 1.2),
    cutInitDirX: 1.5 / Math.hypot(1.5, -4.8, 1.2),
    cutInitDirY: -4.8 / Math.hypot(1.5, -4.8, 1.2),
    cutInitDirZ: 1.2 / Math.hypot(1.5, -4.8, 1.2),
    cutWhileMoving: true,
    cutWasPulling: true,
    rabiolaMeters: 16,
    initialRabiolaMeters: 16,
  });

  const wind = { x: 0.6, y: 0.05, z: 2.1 };
  const dt = 1 / 30;
  let yAtHalfSec = cut.y;
  let maxSpinFirstSec = 0;

  for (let step = 0; step < 90; step++) {
    stepCutKiteGlideFall(cut, wind, dt, flatGround);
    if (Math.abs(cut.cutElapsed - 0.5) < dt * 0.6) {
      yAtHalfSec = cut.y;
    }
    if (cut.cutElapsed <= 0.9) {
      maxSpinFirstSec = Math.max(maxSpinFirstSec, Math.abs(cut.voadaSpinOmegaYaw ?? 0));
    }
  }

  assert.ok(
    yAtHalfSec < 52 - 1.2,
    `Downward cut must carry downward embalo over ~0.5s (y@0.5s=${yAtHalfSec.toFixed(2)})`,
  );
  assert.ok(
    maxSpinFirstSec < 1.35,
    `Downward cut must NOT spin immediately (maxOmegaYaw=${maxSpinFirstSec.toFixed(2)})`,
  );
  assert.ok(cut.y < yAtHalfSec - 1.5, 'Must continue descending naturally after darts');
});

test('3. Pipa cortada parada nao recebe impulso adicional de embalo e mantem queda base', () => {
  const stationaryA = makeCutSample({
    cutId: 'stat-a',
    y: 38,
    vx: 0,
    vy: 0,
    vz: 0,
    cutInitSpeed: 0,
    cutWhileMoving: false,
    cutWasPulling: false,
    rabiolaMeters: 16,
    initialRabiolaMeters: 16,
    trailingLineMeters: 16,
  });
  const stationaryB = makeCutSample({
    cutId: 'stat-b',
    y: 38,
    vx: 0,
    vy: 0,
    vz: 0,
    cutInitSpeed: 0,
    cutWhileMoving: false,
    cutWasPulling: false,
    rabiolaMeters: 16,
    initialRabiolaMeters: 16,
    trailingLineMeters: 16,
  });

  const wind = { x: 0.5, y: 0.05, z: 2.0 };
  const dt = 1 / 30;
  for (let step = 0; step < 18; step++) {
    stepCutKiteGlideFall(stationaryA, wind, dt, flatGround);
    stepCutKiteGlideFall(stationaryB, wind, dt, flatGround);
  }

  // Stationary cut must not shoot forward/sideways like a pulled/moving cut
  const horizDisp = Math.hypot(stationaryA.x, stationaryA.z);
  assert.ok(
    horizDisp < 1.2,
    `Stationary cut must NOT get artificial 0.5s launch pop (horizDisp=${horizDisp.toFixed(2)}m)`,
  );
  assert.ok(Math.abs(stationaryA.y - stationaryB.y) < 1e-6);
});

test('4. Rabiola cortada gradualmente: <=50% estavel, 70% instavel sem girar solta, >=85% gira solta naturalmente', () => {
  // Pure threshold checks based on real remaining meters vs initial meters
  const p0 = computeRabiolaLossProfile(16, 16);
  const p50 = computeRabiolaLossProfile(8, 16); // 50% lost
  const p70 = computeRabiolaLossProfile(4.8, 16); // 70% lost
  const p85 = computeRabiolaLossProfile(2.4, 16); // 85% lost

  assert.equal(p0.instability, 0);
  assert.equal(p50.instability, 0);
  assert.equal(p50.allowLooseSpin, false);

  assert.ok(p70.instability > 0.3 && p70.instability < 0.78);
  assert.equal(p70.allowLooseSpin, false, '70% loss must NOT activate loose spin yet');

  assert.ok(p85.instability >= 0.84);
  assert.equal(p85.allowLooseSpin, true, '85% loss must activate loose spin');

  // Verify real flying physics stability vs wobble vs loose spin
  const simulateFlying = (remainingMeters: number) => {
    const player = createInitialPlayerState();
    const kite = createInitialKiteState(player);
    launchKite(kite, player, 80);
    kite.initialRabiolaMeters = 16;
    kite.rabiolaMeters = remainingMeters;

    let maxAbsRoll = 0;
    let maxAbsBico = 0;
    let totalBicoTravel = 0;
    let prevBico = kite.bicoAngle;

    for (let i = 0; i < 240; i++) {
      stepKitePhysics(
        kite,
        player,
        {
          isPulling: false,
          isSpinning: false,
          reelInSteps: 0,
          letOutSteps: 0,
          modelId: 'tradicional',
        },
        i * 0.03,
        0.03,
        flatGround,
      );
      maxAbsRoll = Math.max(maxAbsRoll, Math.abs(kite.roll));
      maxAbsBico = Math.max(maxAbsBico, Math.abs(kite.bicoAngle));
      totalBicoTravel += Math.abs(kite.bicoAngle - prevBico);
      prevBico = kite.bicoAngle;
    }
    return { maxAbsRoll, maxAbsBico, totalBicoTravel };
  };

  const f50 = simulateFlying(8.0);
  const f70 = simulateFlying(4.8);
  const f85 = simulateFlying(2.4);

  assert.ok(f50.maxAbsRoll < 0.25, `50% loss flying kite stays stable (roll=${f50.maxAbsRoll.toFixed(3)})`);
  assert.ok(
    f70.maxAbsRoll > f50.maxAbsRoll + 0.04,
    `70% loss must be noticeably more unstable than 50% (roll70=${f70.maxAbsRoll.toFixed(3)}, roll50=${f50.maxAbsRoll.toFixed(3)})`,
  );
  assert.ok(
    f70.maxAbsBico < Math.PI * 0.9,
    `70% loss must NOT spin 360 loose (maxBico=${f70.maxAbsBico.toFixed(2)})`,
  );
  assert.ok(
    f85.totalBicoTravel > f70.totalBicoTravel * 1.6,
    `85% loss must enter natural loose spin (travel85=${f85.totalBicoTravel.toFixed(2)}, travel70=${f70.totalBicoTravel.toFixed(2)})`,
  );

  // Also verify cut voada spin gate at 70% vs 85%
  const cut70 = makeCutSample({
    cutId: 'cut-70',
    rabiolaMeters: 4.8,
    initialRabiolaMeters: 16,
    trailingLineMeters: 4,
    yaw: 0.4,
    roll: 0.35,
  });
  const cut85 = makeCutSample({
    cutId: 'cut-85',
    rabiolaMeters: 2.4,
    initialRabiolaMeters: 16,
    trailingLineMeters: 4,
    yaw: 0.4,
    roll: 0.35,
  });
  let maxSpin70 = 0;
  let maxSpin85 = 0;
  for (let i = 0; i < 120; i++) {
    stepCutKiteGlideFall(cut70, { x: 2.0, y: 0.05, z: 3.5 }, 1 / 30, flatGround);
    stepCutKiteGlideFall(cut85, { x: 2.0, y: 0.05, z: 3.5 }, 1 / 30, flatGround);
    maxSpin70 = Math.max(maxSpin70, Math.abs(cut70.voadaSpinOmegaYaw ?? 0));
    maxSpin85 = Math.max(maxSpin85, Math.abs(cut85.voadaSpinOmegaYaw ?? 0));
  }
  assert.ok(
    maxSpin85 > maxSpin70 * 1.35,
    `Cut kite at 85% loss must spin much more freely than at 70% (spin85=${maxSpin85.toFixed(2)}, spin70=${maxSpin70.toFixed(2)})`,
  );
});

test('5. Movimento de cobra no alto: Peixinho balanca bastante e Carioca grande balanca muito pouco sem comandos do jogador', () => {
  const peixinhoCustom = createDefaultCustomizationForModel('peixinho');
  const lataoFrame = FRAME_PRESETS.find((p) => p.id === 'latao_grande')!.frame;
  const cariocaCustom = {
    ...createDefaultCustomizationForModel('tradicional'),
    frame: { ...lataoFrame, spine: { ...lataoFrame.spine }, upper: { ...lataoFrame.upper }, lower: { ...lataoFrame.lower } },
  };

  const pPeix = resolveKitePhysicalBalanceProfile('peixinho', peixinhoCustom, 2.2);
  const pCarioca = resolveKitePhysicalBalanceProfile('tradicional', cariocaCustom, 2.75);
  assert.ok(pPeix.snakeSwayAmpRad > pCarioca.snakeSwayAmpRad * 3.5);

  const measureIdleSnake = (
    modelId: 'peixinho' | 'tradicional',
    customization: ReturnType<typeof createDefaultCustomizationForModel>,
    kiteScale: number,
  ) => {
    const player = createInitialPlayerState();
    const kite = createInitialKiteState(player);
    launchKite(kite, player, 90);
    kite.lineLength = 42;
    kite.targetLineLength = 42;
    kite.initialRabiolaMeters = modelId === 'peixinho' ? 10 : 22;
    kite.rabiolaMeters = kite.initialRabiolaMeters;

    let maxAbsBico = 0;
    let signChanges = 0;
    let prevSign = 0;
    let totalAngularSwing = 0;
    let prevBico = kite.bicoAngle;

    for (let i = 0; i < 360; i++) {
      stepKitePhysics(
        kite,
        player,
        {
          isPulling: false,
          isSpinning: false,
          reelInSteps: 0,
          letOutSteps: 0,
          modelId,
          customization,
          kiteScale,
        },
        i * (1 / 30),
        1 / 30,
        flatGround,
      );
      if (i >= 30) {
        maxAbsBico = Math.max(maxAbsBico, Math.abs(kite.bicoAngle));
        totalAngularSwing += Math.abs(kite.bicoAngle - prevBico);
        const s = kite.bicoAngle > 0.01 ? 1 : kite.bicoAngle < -0.01 ? -1 : 0;
        if (s !== 0 && prevSign !== 0 && s !== prevSign) {
          signChanges += 1;
        }
        if (s !== 0) prevSign = s;
      }
      prevBico = kite.bicoAngle;
    }
    return { maxAbsBico, signChanges, totalAngularSwing };
  };

  const peixRes = measureIdleSnake('peixinho', peixinhoCustom, 2.2);
  const cariocaRes = measureIdleSnake('tradicional', cariocaCustom, 2.75);

  assert.ok(
    peixRes.signChanges >= 2,
    `Peixinho must weave side-to-side like a snake autonomously (reversals=${peixRes.signChanges})`,
  );
  assert.ok(
    peixRes.maxAbsBico > cariocaRes.maxAbsBico * 3.0,
    `Peixinho must sway much more than large Carioca (peix=${peixRes.maxAbsBico.toFixed(3)}, carioca=${cariocaRes.maxAbsBico.toFixed(3)})`,
  );
  assert.ok(
    cariocaRes.maxAbsBico < 0.08,
    `Large Carioca must sway very little aloft (carioca=${cariocaRes.maxAbsBico.toFixed(3)})`,
  );
});

test('6. Pedacos de linha e rabiola caem com vento/gravidade, permitem aparo por jogador/bot e xepa de rabiola', () => {
  // A. Detached falling line piece preserves color/lineId, drifts with wind & falls under gravity, and is aparado by bot/player
  const trailSim = new CutTrailingLineSim(16, 0.4);
  trailSim.resetHanging({ x: 0, y: 18, z: 0 }, { x: 1.5, y: 0, z: 2.0 }, 10);
  const splitLine = trailSim.splitIntoPieces(0.4, { x: 1, y: 0, z: 0 }, 1);
  assert.ok(splitLine && splitLine.pieces.length >= 1);

  const linePiece = new DetachedLinePieceEntity(
    splitLine.pieces[0],
    { color: 0x38bdf8 },
    { id: 'lp-test-1', lineId: 'linha-chilena', colorHex: 0x38bdf8 },
  );
  assert.equal(linePiece.colorHex, 0x38bdf8);
  assert.equal(linePiece.lineId, 'linha-chilena');

  const initHead = linePiece.getHeadPosition();
  for (let i = 0; i < 20; i++) {
    linePiece.update({ x: 3.5, y: 0, z: 2.0 }, i * 0.04, 0.04, flatGround, true);
  }
  const driftedHead = linePiece.getHeadPosition();
  assert.ok(driftedHead.y < initHead.y, 'Severed line piece must fall under gravity');
  assert.ok(driftedHead.x > initHead.x, 'Severed line piece must react to wind');
  assert.equal(linePiece.hasLanded, false);

  // Bot flies its line across the falling line piece -> real 3D collision & aparo capture
  const botPlayer = createInitialPlayerState();
  botPlayer.x = driftedHead.x - 10;
  botPlayer.y = 0;
  botPlayer.z = driftedHead.z - 8;
  const botKite = createInitialKiteState(botPlayer);
  botKite.mode = 'flying';
  botKite.isPulling = true;
  botKite.tension = 0.65;
  botKite.reelVelocity = 2.0;

  const botLinePos = makeLineSegment(
    botPlayer.x,
    1.4,
    botPlayer.z,
    driftedHead.x + 6,
    driftedHead.y + 8,
    driftedHead.z + 5,
    24,
  );
  const botCarrier: DetachedPieceCarrier = {
    id: 'bot-catcher',
    kind: 'bot',
    lineId: 'linha-comum',
    kite: botKite,
    linePositions: botLinePos,
    startNode: 0,
    nodeCount: 24,
    anchorPos: botPlayer,
    isReelingIn: true,
  };

  let capturedLineEvent = null;
  for (let i = 0; i < 80; i++) {
    const res = stepDetachedPiecesCollisionAndAparo([botCarrier], [linePiece], [], 0.04);
    const pin = res.linePiecePins.get(linePiece.id) ?? null;
    linePiece.update({ x: 1.5, y: 0, z: 1.0 }, (20 + i) * 0.04, 0.04, flatGround, true, pin);
    if (res.capturedLinePieces.length > 0) {
      capturedLineEvent = res.capturedLinePieces[0];
      break;
    }
  }
  assert.ok(capturedLineEvent, 'Bot must aparar falling line piece on real 3D line collision');
  assert.equal(capturedLineEvent.carrierKind, 'bot');
  assert.equal(capturedLineEvent.colorHex, 0x38bdf8);

  // B. Detached rabiola piece falls independently, reacts to wind/gravity, and can be xepada (sliced/captured) by player
  const rabParent = new KiteRabiola({
    totalLengthMeters: 12,
    colorPalette: ['#ef4444', '#facc15'],
    performanceProfile: 'bot',
  });
  rabParent.resetAt(new THREE.Vector3(0, 22, 0), new THREE.Vector3(1.2, -0.2, 1.8));
  for (let i = 0; i < 10; i++) {
    rabParent.update(
      new THREE.Vector3(0, 22, 0),
      {
        windX: 1.8,
        windY: 0,
        windZ: 2.2,
        kiteVx: 0,
        kiteVy: 0,
        kiteVz: 0,
        desbiquePulse: 0.2,
        isPulling: false,
        desbiqueActive: false,
      },
      i * 0.03,
      0.03,
      flatGround,
      null,
      true,
    );
  }
  const rabSplit = rabParent.splitAtParamIntoPieces(0.4, { x: 1, y: 0, z: 0 }, 2);
  assert.ok(rabSplit && rabSplit.pieces.length >= 1);
  const detachedRab = DetachedRabiolaEntity.fromExtractedPiece(
    rabSplit.pieces[0],
    4221,
    ['#ef4444', '#facc15'],
  );

  const rabInitY = detachedRab.rabiola.getSpinePositions()[1];
  for (let i = 0; i < 15; i++) {
    detachedRab.update({ x: 2.4, y: 0, z: 1.8 }, i * 0.04, 0.04, flatGround, null, true);
  }
  const rabFallY = detachedRab.rabiola.getSpinePositions()[1];
  assert.ok(rabFallY < rabInitY, 'Detached rabiola piece must fall under gravity');

  // Player line crosses falling rabiola piece -> strong pull triggers xepa/slice or capture
  const pPlayer = createInitialPlayerState();
  pPlayer.x = detachedRab.rabiola.getSpinePositions()[0] - 8;
  pPlayer.y = 0;
  pPlayer.z = detachedRab.rabiola.getSpinePositions()[2] - 8;
  const pKite = createInitialKiteState(pPlayer);
  pKite.mode = 'flying';
  pKite.isPulling = true;
  pKite.tension = 0.92;
  pKite.reelVelocity = 1.6;

  const pMidX = detachedRab.rabiola.getSpinePositions()[0];
  const pMidY = detachedRab.rabiola.getSpinePositions()[1];
  const pMidZ = detachedRab.rabiola.getSpinePositions()[2];
  const pLinePos = makeLineSegment(
    pPlayer.x,
    1.4,
    pPlayer.z,
    pMidX + 7,
    pMidY + 7,
    pMidZ + 7,
    24,
  );
  const playerCarrier: DetachedPieceCarrier = {
    id: 'player',
    kind: 'player',
    lineId: 'linha-chilena',
    kite: pKite,
    linePositions: pLinePos,
    startNode: 0,
    nodeCount: 24,
    anchorPos: pPlayer,
    isReelingIn: true,
  };

  let sawXepaInteraction = false;
  for (let i = 0; i < 90; i++) {
    const rabInteractable: DetachedRabiolaPieceInteractable = {
      id: detachedRab.id,
      nodeCount: detachedRab.rabiola.getSpineCount(),
      totalLengthMeters: detachedRab.rabiola.getTotalLengthMeters(),
      positions: detachedRab.rabiola.getSpinePositions(),
      hasLanded: detachedRab.hasLanded,
      collected: detachedRab.collected,
      hookedById: detachedRab.hookedById,
      hookParamPiece: detachedRab.hookParamPiece,
      hookParamLine: detachedRab.hookParamLine,
      hookElapsed: detachedRab.hookElapsed,
      sliceStress: detachedRab.sliceStress,
    };
    const res = stepDetachedPiecesCollisionAndAparo(
      [playerCarrier],
      [],
      [rabInteractable],
      0.04,
    );
    detachedRab.hasLanded = rabInteractable.hasLanded;
    detachedRab.collected = rabInteractable.collected;
    detachedRab.hookedById = rabInteractable.hookedById ?? null;
    detachedRab.hookParamPiece = rabInteractable.hookParamPiece ?? 0;
    detachedRab.hookParamLine = rabInteractable.hookParamLine ?? 0;
    detachedRab.hookElapsed = rabInteractable.hookElapsed ?? 0;
    detachedRab.sliceStress = rabInteractable.sliceStress ?? 0;

    const pin = res.rabiolaPiecePins.get(detachedRab.id) ?? null;
    detachedRab.update({ x: 1.5, y: 0, z: 1.5 }, (15 + i) * 0.04, 0.04, flatGround, null, true, pin);

    if (res.splitRabiolas.length > 0 || res.capturedRabiolas.length > 0) {
      sawXepaInteraction = true;
      break;
    }
  }
  assert.equal(
    sawXepaInteraction,
    true,
    'Falling rabiola piece must be sliceable (xepa) or capturable via existing collision/cut logic',
  );

  rabParent.dispose();
  detachedRab.dispose();
  linePiece.dispose();
});
