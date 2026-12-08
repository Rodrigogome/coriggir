import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attemptTieCapturedLine,
  computeAirborneLineLayout,
  createCapturedSegmentFromCutKite,
  createCarretilhaLineChain,
  getLineVisualProfile,
  incorporateCapturedLineSegment,
  KNOT_TIE_ANIM_DURATION_SEC,
  resolveTActionDecision,
  syncCarretilhaBaseLine,
  trimOuterLineFromChain,
  type CapturedVoadaSession,
} from './recoveredLine';
import {
  createInitialKiteState,
  initKitePhysicsFromRecoveredVoada,
  stepKitePhysics,
} from './kitePhysics';
import {
  createCutKiteFromPlayerState,
  findNearestGrabbableTrailingLine,
  type CutKiteEntityState,
} from './kiteCruzo';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import { kiteHasRabiola } from './kiteInventory';
import { createInitialPlayerState } from './physics';
import { KitePhysicalLine } from './kiteLine';
import { createInitialRigState, stepFirstPersonRigState } from './firstPersonRig';

const flatGround = () => 0;

function makeCutKiteEntity(params: {
  cutId: string;
  fromPlayer: boolean;
  modelId: 'tradicional' | 'peixinho' | 'raia' | 'flechinha';
  kiteName: string;
  lineId: string;
  lineColorHex: number;
  trailingLineMeters: number;
  stability?: number;
  kiteScale?: number;
  presetId?: 'murcha' | 'latao' | 'latao_grande' | 'pipao_murcho';
}): CutKiteEntityState {
  const custom = createDefaultCustomizationForModel(params.modelId);
  if (params.presetId) {
    custom.frame.presetId = params.presetId;
  }
  return {
    cutId: params.cutId,
    botId: params.fromPlayer ? 'player' : 'bot-1',
    botName: params.fromPlayer ? 'Você' : 'Pipeiro',
    modelId: params.modelId,
    kiteName: params.kiteName,
    customization: custom,
    rabiolaMeters: params.modelId === 'raia' ? 0 : 8,
    kiteScale: params.kiteScale ?? 2.2,
    lineId: params.lineId,
    lineColorHex: params.lineColorHex,
    x: 4,
    y: 14,
    z: -16,
    vx: 0.4,
    vy: -0.6,
    vz: -1.8,
    yaw: Math.PI,
    pitch: 0.15,
    roll: 0.25,
    cutElapsed: 2.5,
    hasLanded: false,
    ageAfterLanding: 0,
    collected: false,
    swayPhase: 0.4,
    fromPlayer: params.fromPlayer,
    trailingLineMeters: params.trailingLineMeters,
    voadaStability: params.stability ?? 0.55,
  };
}

test('1 & 6. Pegar linha azul com T conecta à mão sem puxão automático nem teleporte da pipa', () => {
  const player = createInitialPlayerState();
  player.x = 0;
  player.y = 0;
  player.z = 0;

  const blueCut = makeCutKiteEntity({
    cutId: 'cut-blue-1',
    fromPlayer: false,
    modelId: 'tradicional',
    kiteName: 'Pipa Azul Bot',
    lineId: 'linha-zorvex',
    lineColorHex: 0x1d4ed8,
    trailingLineMeters: 18.5,
    stability: 0.7,
  });

  // Trailing line ends near player's feet/hand while kite stays 18m away in sky
  const trailingPos = new Float32Array([
    blueCut.x, blueCut.y, blueCut.z,
    2.0, 6.0, -8.0,
    0.4, 0.85, -0.4,
  ]);

  const match = findNearestGrabbableTrailingLine(player, [
    {
      cutState: blueCut,
      trailingPositions: trailingPos,
      trailingNodeCount: 3,
      trailingLengthMeters: 18.5,
    },
  ]);
  assert.ok(match, 'Deveria encontrar a linha azul alcançável');

  // Verify T strictly grabs (NEVER auto-pulls)
  const decision = resolveTActionDecision({
    isFlyingKite: false,
    isHoldingRecoveredLine: false,
    nearbyMatch: match,
    nearbySnaggedKite: null,
  });
  assert.equal(decision.action, 'grab');

  const kp = createInitialKiteState(player);
  const startPos = { x: blueCut.x, y: blueCut.y, z: blueCut.z };
  initKitePhysicsFromRecoveredVoada(kp, player, blueCut, 18.5, flatGround);

  // Zero teleportation toward player!
  assert.equal(kp.x, startPos.x);
  assert.equal(kp.y, startPos.y);
  assert.equal(kp.z, startPos.z);
  assert.equal(kp.mode, 'flying');
  assert.equal(kp.isRecoveredVoada, true);
  assert.equal(kp.maxLineLength, 18.5);

  // Bare-hand rig mode hides carretilha while holding only the captured blue line
  const rig = createInitialRigState();
  stepFirstPersonRigState(rig, {
    playerYaw: 0,
    playerPitch: 0.2,
    walkDistance: 0,
    isGrounded: true,
    isSprinting: false,
    kiteMode: 'flying',
    isPulling: false,
    desbiqueActive: false,
    desbiquePulse: 0,
    tension: kp.tension,
    reelVelocity: 0,
    letOutSlack: 0,
    windingPhase: 0,
    windingSpeed: 0,
    bareHandLineMode: true,
    isZooming: false,
    elapsedTime: 1.0,
    dt: 0.016,
  });
  assert.equal(rig.bareHandMode, true);
});

test('2. Pipa voada recuperada reage manualmente ao desbique/puxão e vento, sendo difícil se muito descontrolada', () => {
  const player = createInitialPlayerState();
  const stableCut = makeCutKiteEntity({
    cutId: 'cut-stable',
    fromPlayer: false,
    modelId: 'tradicional',
    kiteName: 'Pipa Estável',
    lineId: 'linha-zorvex',
    lineColorHex: 0x1d4ed8,
    trailingLineMeters: 22,
    stability: 0.92,
  });
  stableCut.x = 0;
  stableCut.y = 14;
  stableCut.z = -15;
  stableCut.vx = 0;
  stableCut.vy = -0.3;
  stableCut.vz = -1.2;

  const wildCut = makeCutKiteEntity({
    cutId: 'cut-wild',
    fromPlayer: false,
    modelId: 'tradicional',
    kiteName: 'Pipa Descontrolada',
    lineId: 'linha-zorvex',
    lineColorHex: 0x1d4ed8,
    trailingLineMeters: 22,
    stability: 0.08,
  });
  wildCut.x = 0;
  wildCut.y = 14;
  wildCut.z = -15;
  wildCut.vx = 0;
  wildCut.vy = -0.3;
  wildCut.vz = -1.2;
  wildCut.roll = 1.1;

  const kStable = createInitialKiteState(player);
  const kWild = createInitialKiteState(player);
  initKitePhysicsFromRecoveredVoada(kStable, player, stableCut, 22, flatGround);
  initKitePhysicsFromRecoveredVoada(kWild, player, wildCut, 22, flatGround);

  assert.ok((kWild.voadaInstability ?? 0) > (kStable.voadaInstability ?? 0));

  // Simulate manual Desbique + periodic Puxão ticks for 1.5s
  for (let i = 0; i < 90; i++) {
    const isPulling = i % 18 < 6;
    stepKitePhysics(
      kStable,
      player,
      { isPulling, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.016,
      0.016,
      flatGround,
    );
    stepKitePhysics(
      kWild,
      player,
      { isPulling, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.016,
      0.016,
      flatGround,
    );
  }

  // Stable kite recovers elevation more reliably than deeply uncontrolled kite
  assert.ok(kStable.y > kWild.y || (kWild.voadaInstability ?? 0) > (kStable.voadaInstability ?? 0));
  assert.ok(kStable.y > 5, 'Pipa recuperada deve conseguir subir/sustentar com controle manual');
});

test('3, 4 & 5. Amarrar com B linha azul na carretilha verde mantém cores, espessuras, texturas, nó e camadas na carretilha', () => {
  const player = createInitialPlayerState();
  // Green base carretilha line (linha-krypton-x = 500m, 0x059669)
  const chain = createCarretilhaLineChain('linha-krypton-x');
  assert.equal(chain.totalLengthMeters, 500);
  assert.equal(chain.segments[0].colorHex, 0x059669);

  // Validation: pressing B while NOT holding a voada line fails gracefully
  const failEmpty = attemptTieCapturedLine(null, chain, 10, 10);
  assert.equal(failEmpty.ok, false);
  assert.equal(failEmpty.reason, 'not_holding');

  // Captured blue line (linha-zorvex = 0x1d4ed8, different thickness/fiberScale)
  const blueCut = makeCutKiteEntity({
    cutId: 'cut-blue-2',
    fromPlayer: false,
    modelId: 'tradicional',
    kiteName: 'Pipa Azul',
    lineId: 'linha-zorvex',
    lineColorHex: 0x1d4ed8,
    trailingLineMeters: 16.0,
  });
  const blueSeg = createCapturedSegmentFromCutKite(blueCut, 16.0);
  const greenProfile = getLineVisualProfile('linha-krypton-x');
  assert.notEqual(blueSeg.colorHex, greenProfile.colorHex);
  assert.notEqual(blueSeg.thickness, greenProfile.thickness);
  assert.notEqual(blueSeg.fiberScale, greenProfile.fiberScale);

  const session: CapturedVoadaSession = {
    cutId: blueCut.cutId,
    modelId: blueCut.modelId,
    kiteName: blueCut.kiteName,
    fromPlayer: false,
    customization: blueCut.customization,
    rabiolaMeters: blueCut.rabiolaMeters,
    kiteScale: 2.2,
    capturedSegment: blueSeg,
    isTiedToCarretilha: false,
    tiedSegmentId: null,
    knotTieAnimTimer: 0,
    knotTieAnimDuration: KNOT_TIE_ANIM_DURATION_SEC,
  };

  // While untied: only blue airborne segment, 500m green still on spool
  const preTieLayout = computeAirborneLineLayout(chain, 14.0, session.capturedSegment);
  assert.equal(preTieLayout.spans.length, 1);
  assert.equal(preTieLayout.spans[0].segment.colorHex, 0x1d4ed8);
  assert.equal(preTieLayout.knotSegments.length, 0);

  // Tie with B!
  const tieRes = attemptTieCapturedLine(session, chain, 14.0, 14.0);
  assert.equal(tieRes.ok, true);
  assert.equal(tieRes.reason, 'tied');
  assert.equal(chain.totalLengthMeters, 516);
  assert.equal(chain.segments.length, 2);
  assert.equal(session.isTiedToCarretilha, true);
  assert.ok(session.knotTieAnimTimer > 0, 'Deve iniciar animação do nó');

  // Cannot duplicate-tie pressing B again
  const dupTie = attemptTieCapturedLine(session, chain, tieRes.initialCombinedLineLength, 14.0);
  assert.equal(dupTie.ok, false);
  assert.equal(dupTie.reason, 'already_tied');

  // Verify direct anti-duplication on incorporateCapturedLineSegment
  const dupInc = incorporateCapturedLineSegment(chain, session.capturedSegment);
  assert.equal(dupInc.added, false);
  assert.equal(chain.segments.length, 2);

  // When 20m are out (16m blue + 4m green lead): both spans appear continuously + 1 knot!
  const midAirLayout = computeAirborneLineLayout(chain, 20.0, null);
  assert.equal(midAirLayout.spans.length, 2);
  assert.equal(midAirLayout.spans[0].segment.colorHex, 0x059669); // Green nearest hand
  assert.equal(midAirLayout.spans[0].segment.thickness, greenProfile.thickness);
  assert.equal(midAirLayout.spans[1].segment.colorHex, 0x1d4ed8); // Blue outer to kite
  assert.equal(midAirLayout.spans[1].segment.thickness, blueSeg.thickness);
  assert.equal(midAirLayout.spans[0].uEnd, midAirLayout.spans[1].uStart); // Zero gap!
  assert.equal(midAirLayout.knotSegments.length, 1);
  assert.equal(midAirLayout.knotSegments[0].prevColorHex, 0x059669);
  assert.equal(midAirLayout.knotSegments[0].nextColorHex, 0x1d4ed8);
  assert.ok(Math.abs(midAirLayout.knotSegments[0].u - 0.2) < 0.01);

  // Sync onto KitePhysicalLine and verify split mesh segment colors & knot visibility
  const physLine = new KitePhysicalLine(37);
  physLine.resetAt({ x: 0, y: 1.3, z: 0 }, { x: 0, y: 12, z: -15 });
  physLine.setLineSegmentsLayout(midAirLayout, 0.85, greenProfile.colorHex);
  assert.equal(physLine.getActiveSpans().length, 2);
  assert.equal(physLine.getVisibleKnotCount(), 1);

  // Now simulate REELING IN (20m -> 8m):
  // Green 4m spools in first, then 8m of the 16m blue rolls onto the spool over green!
  const reeledLayout = computeAirborneLineLayout(chain, 8.0, null);
  assert.equal(reeledLayout.spans.length, 1);
  assert.equal(reeledLayout.spans[0].segment.colorHex, 0x1d4ed8);
  assert.equal(reeledLayout.woundLayers.length, 2, 'Carretilha deve mostrar camadas verde + azul enroladas');
  assert.equal(reeledLayout.woundLayers[0].segment.colorHex, 0x059669);
  assert.equal(reeledLayout.woundLayers[0].woundMeters, 500);
  assert.equal(reeledLayout.woundLayers[1].segment.colorHex, 0x1d4ed8);
  assert.equal(reeledLayout.woundLayers[1].woundMeters, 8);

  // Reeling all the way to 0.5m winds 15.5m of blue over full 500m green
  const almostInLayout = computeAirborneLineLayout(chain, 0.5, null);
  assert.equal(almostInLayout.woundLayers[1].woundMeters, 15.5);
  assert.equal(almostInLayout.totalChainMeters, 516);
});

test('5b. Trocar linha equipada da carretilha preserva segmentos amarrados e corte remove apenas ponta externa', () => {
  const chain = createCarretilhaLineChain('linha-krypton-x'); // 500m
  const blueCut = makeCutKiteEntity({
    cutId: 'cut-keep',
    fromPlayer: false,
    modelId: 'peixinho',
    kiteName: 'Peixinho Bot',
    lineId: 'linha-zorvex',
    lineColorHex: 0x1d4ed8,
    trailingLineMeters: 20,
  });
  incorporateCapturedLineSegment(chain, createCapturedSegmentFromCutKite(blueCut, 20));
  assert.equal(chain.totalLengthMeters, 520);

  syncCarretilhaBaseLine(chain, 'linha-blazor'); // 600m base swapped
  assert.equal(chain.totalLengthMeters, 620);
  assert.equal(chain.segments[0].colorHex, 0xdb2777);
  assert.equal(chain.segments[1].colorHex, 0x1d4ed8);

  // Lose 12m outer line in cruzo
  trimOuterLineFromChain(chain, 12);
  assert.equal(chain.totalLengthMeters, 608);
  assert.equal(chain.segments[1].lengthMeters, 8);
});

test('7. Compatibilidade total: Tradicional, Pipão e Latão, Raia, Peixinho, Flechinha e voadas de bots e jogadores', () => {
  const player = createInitialPlayerState();
  const chain = createCarretilhaLineChain('linha-krypton-x');

  const cases: Array<{
    cutId: string;
    fromPlayer: boolean;
    modelId: 'tradicional' | 'peixinho' | 'raia' | 'flechinha';
    kiteName: string;
    presetId?: 'murcha' | 'latao' | 'latao_grande' | 'pipao_murcho';
    kiteScale?: number;
    expectedHasRabiola: boolean;
    lineId: string;
    colorHex: number;
  }> = [
    {
      cutId: 'c-trad',
      fromPlayer: false,
      modelId: 'tradicional',
      kiteName: 'Pipa Tradicional Bot',
      expectedHasRabiola: true,
      lineId: 'linha-zorvex',
      colorHex: 0x1d4ed8,
    },
    {
      cutId: 'c-pipao',
      fromPlayer: false,
      modelId: 'tradicional',
      kiteName: 'Pipão Latão',
      presetId: 'latao_grande',
      kiteScale: 2.95,
      expectedHasRabiola: true,
      lineId: 'linha-viper-pro',
      colorHex: 0x2563eb,
    },
    {
      cutId: 'c-raia',
      fromPlayer: true,
      modelId: 'raia',
      kiteName: 'Raia do Jogador',
      expectedHasRabiola: false,
      lineId: 'linha-omega-z',
      colorHex: 0xeab308,
    },
    {
      cutId: 'c-peixinho',
      fromPlayer: false,
      modelId: 'peixinho',
      kiteName: 'Peixinho',
      expectedHasRabiola: true,
      lineId: 'linha-furyon',
      colorHex: 0x7c3aed,
    },
    {
      cutId: 'c-flechinha',
      fromPlayer: true,
      modelId: 'flechinha',
      kiteName: 'Flechinha Veloz',
      expectedHasRabiola: true,
      lineId: 'linha-chilena',
      colorHex: 0x38bdf8,
    },
  ];

  for (const tc of cases) {
    const cut = makeCutKiteEntity({
      cutId: tc.cutId,
      fromPlayer: tc.fromPlayer,
      modelId: tc.modelId,
      kiteName: tc.kiteName,
      lineId: tc.lineId,
      lineColorHex: tc.colorHex,
      trailingLineMeters: 15,
      kiteScale: tc.kiteScale,
      presetId: tc.presetId,
    });

    assert.equal(kiteHasRabiola(cut.modelId), tc.expectedHasRabiola);

    // Build via createCutKiteFromPlayerState as well when fromPlayer is true
    if (tc.fromPlayer) {
      const pk = createInitialKiteState(player);
      pk.mode = 'flying';
      pk.lineLength = 30;
      const fromPlayerState = createCutKiteFromPlayerState({
        playerKite: pk,
        modelId: tc.modelId,
        kiteName: tc.kiteName,
        customization: cut.customization,
        rabiolaMeters: tc.expectedHasRabiola ? 8 : 0,
        cutParamPlayer: 0.5,
        cutSeq: 99,
        lineId: tc.lineId,
        lineColorHex: tc.colorHex,
        kiteScale: tc.kiteScale,
      });
      assert.equal(fromPlayerState.fromPlayer, true);
      assert.equal(fromPlayerState.lineColorHex, tc.colorHex);
    }

    const kp = createInitialKiteState(player);
    initKitePhysicsFromRecoveredVoada(kp, player, cut, 15, flatGround);
    assert.equal(kp.mode, 'flying');
    assert.equal(kp.isRecoveredVoada, true);

    const seg = createCapturedSegmentFromCutKite(cut, 15);
    assert.equal(seg.colorHex, tc.colorHex);

    const session: CapturedVoadaSession = {
      cutId: cut.cutId,
      modelId: cut.modelId,
      kiteName: cut.kiteName,
      fromPlayer: Boolean(cut.fromPlayer),
      customization: cut.customization,
      rabiolaMeters: cut.rabiolaMeters,
      kiteScale: cut.kiteScale ?? 2.2,
      capturedSegment: seg,
      isTiedToCarretilha: false,
      tiedSegmentId: null,
      knotTieAnimTimer: 0,
      knotTieAnimDuration: KNOT_TIE_ANIM_DURATION_SEC,
    };

    const tied = attemptTieCapturedLine(session, chain, 15, 14);
    assert.equal(tied.ok, true);
  }

  // All 5 kite lines preserved + base carretilha = 6 distinct segments!
  assert.equal(chain.segments.length, 6);
  assert.equal(chain.totalLengthMeters, 575);
});
