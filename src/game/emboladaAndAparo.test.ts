import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMBOLADA_CHANCE,
  RABIOLA_WRAP_MAX_TURNS,
  createInitialKiteState,
  getPlayerHandPosition,
  stepKitePhysics,
} from './kitePhysics';
import {
  CABRESTO_APARO_DISTANCE_M,
  HOOKED_KITE_MODEL_PHYSICS,
  LINE_RESISTANCE_MULTIPLIER,
  REAL_CRUZO_CONTACT_DISTANCE_M,
  VOADA_EMBOLADA_CHANCE,
  VOADA_EMBOLADA_MAX_DELAY_SEC,
  VOADA_EMBOLADA_MIN_DELAY_SEC,
  VOADA_EMBOLADA_SHARP_SPIN_CHANCE,
  canAparoHitPartForModel,
  createCutKiteFromPlayerState,
  createInitialCruzoState,
  createInitialMultiRabiolaSnagState,
  createInitialRabiolaSnagState,
  getAparoRulesForModel,
  getHookedKiteModelPhysics,
  isIgnoredAparoHitPart,
  stepCutKiteGlideFall,
  stepHookedKiteAroundLinePivot,
  stepMultiRabiolaSnagSystem,
  stepRabiolaSnagSystem,
  transferSnagToCutKite,
  type CabrestoGeometry,
} from './kiteCruzo';
import { stepBotVsCutKiteAparo } from './kiteBots';
import { KiteRabiola } from './kiteRabiola';
import { buildBrazilianKite } from './kiteModel';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import { createInitialPlayerState } from './physics';

function makeStraightLine(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  nodes = 16,
): Float32Array {
  const arr = new Float32Array(nodes * 3);
  for (let i = 0; i < nodes; i++) {
    const t = i / (nodes - 1);
    arr[i * 3] = ax + (bx - ax) * t;
    arr[i * 3 + 1] = ay + (by - ay) * t;
    arr[i * 3 + 2] = az + (bz - az) * t;
  }
  return arr;
}

test('1. controlled flight (player & bots) NEVER triggers embolada even during spins, pulls, maneuvers, or crossed lines', () => {
  assert.equal(EMBOLADA_CHANCE, 0, 'Controlled flight EMBOLADA_CHANCE must be 0');
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const hand = getPlayerHandPosition(player);
  kite.mode = 'flying';
  kite.lineLength = 26;
  kite.targetLineLength = 26;
  kite.x = hand.x;
  kite.y = hand.y + 18;
  kite.z = hand.z - 20;
  kite.emboladaCooldownSec = 0;
  kite.rabiolaMeters = 10;

  for (let i = 0; i < 120; i++) {
    const res = stepKitePhysics(
      kite,
      player,
      {
        isPulling: i % 10 < 4,
        isSpinning: i % 20 >= 10,
        reelInSteps: i % 15 === 0 ? 1 : 0,
        letOutSteps: i % 18 === 0 ? 1 : 0,
        lineCrossed: true,
        emboladaRng: () => 0.0,
        windOverride: { windX: 0, windY: 0.25, windZ: -5.5 },
      },
      1.0 + i * 0.03,
      0.03,
      () => 0,
    );
    assert.equal(res.enteredEmbolada, false, 'Controlled flight must NEVER trigger embolada');
    assert.equal(kite.emboladaActive, false, 'emboladaActive must stay false while flying');
    assert.equal(kite.emboladaAmount, 0, 'emboladaAmount must stay 0 while flying');
  }
});

test('2. rabiola wraps around own line (emboloteira) when spinning same direction and unwinds opposite or letting out', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const hand = getPlayerHandPosition(player);
  kite.mode = 'flying';
  kite.lineLength = 25;
  kite.targetLineLength = 25;
  kite.x = hand.x;
  kite.y = hand.y + 14;
  kite.z = hand.z - 20;
  kite.rabiolaMeters = 12;
  kite.desbiqueSide = 1;
  kite.emboladaCooldownSec = 999;

  for (let i = 0; i < 90; i++) {
    stepKitePhysics(
      kite,
      player,
      {
        isPulling: false,
        isSpinning: true,
        reelInSteps: 0,
        letOutSteps: 0,
        windOverride: { windX: 0, windY: 0.3, windZ: -7.5 },
      },
      i * 0.03,
      0.03,
      () => 0,
    );
  }
  const peakTurns = kite.rabiolaWrapTurns ?? 0;
  assert.ok(peakTurns > 1.0, `Continuous clockwise spin should wrap rabiola around own line, got ${peakTurns.toFixed(2)}`);
  assert.ok(Math.abs(peakTurns) <= RABIOLA_WRAP_MAX_TURNS + 1e-6);

  // Spin opposite direction -> unwinds turns
  kite.desbiqueSide = -1;
  for (let i = 0; i < 45; i++) {
    stepKitePhysics(
      kite,
      player,
      {
        isPulling: false,
        isSpinning: true,
        reelInSteps: 0,
        letOutSteps: 0,
        windOverride: { windX: 0, windY: 0.3, windZ: -7.5 },
      },
      3.0 + i * 0.03,
      0.03,
      () => 0,
    );
  }
  const afterOpposite = kite.rabiolaWrapTurns ?? 0;
  assert.ok(afterOpposite < peakTurns - 0.5, `Opposite spin should unwind rabiola (${peakTurns.toFixed(2)} -> ${afterOpposite.toFixed(2)})`);

  // Letting out line also unwinds any remaining turns
  for (let i = 0; i < 60; i++) {
    stepKitePhysics(
      kite,
      player,
      {
        isPulling: false,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 1,
        windOverride: { windX: 0, windY: 0.3, windZ: -7.5 },
      },
      5.0 + i * 0.03,
      0.03,
      () => 0,
    );
  }
  assert.ok(Math.abs(kite.rabiolaWrapTurns ?? 0) < Math.abs(afterOpposite), 'Letting out line should unwind rabiola wraps');
});

test('3. cabresto aparo is DISABLED for ALL 5 kite models (player & bots) and near-misses are rejected', () => {
  assert.ok(LINE_RESISTANCE_MULTIPLIER > 0);
  assert.equal(isIgnoredAparoHitPart('cabresto'), true, 'cabresto must be ignored for aparo on all kites');
  assert.equal(isIgnoredAparoHitPart('bridle'), true, 'bridle must be ignored for aparo on all kites');
  assert.ok(CABRESTO_APARO_DISTANCE_M <= 0.7, 'cabresto contact threshold remains tight');
  assert.ok(REAL_CRUZO_CONTACT_DISTANCE_M <= 0.7, 'cruzo cutting contact threshold must be tight');

  const allModels = ['tradicional', 'flechinha', 'peixinho', 'raia', 'raia_veloster'] as const;
  for (const modelId of allModels) {
    const rules = getAparoRulesForModel(modelId);
    assert.equal(rules.line, true, `${modelId} must allow aparo by line`);
    assert.equal(rules.cabresto, false, `${modelId} must NEVER allow aparo by cabresto`);
    assert.equal(canAparoHitPartForModel(modelId, 'cabresto'), false);
    assert.equal(canAparoHitPartForModel(modelId, 'trailing_line'), true);
    const expectRab = modelId === 'tradicional' || modelId === 'flechinha' || modelId === 'peixinho';
    assert.equal(rules.rabiola, expectRab, `${modelId} rabiola aparo rule must match physical tail`);
    assert.equal(canAparoHitPartForModel(modelId, 'rabiola'), expectRab);
  }

  const botPos = { x: 0, y: 15, z: -15 };
  // Bridle knot clearly forward of the kite sail (z=+0.95m) so ONLY the cabresto bridle is crossed
  const cabAnchors: CabrestoGeometry = {
    top: { x: 0, y: 0.72, z: 0.01 },
    bottom: { x: 0, y: -0.58, z: 0.01 },
    knot: { x: 0, y: 0.17, z: 0.95 },
  };
  const lineAcrossBridle = makeStraightLine(
    -5, botPos.y + cabAnchors.knot.y, botPos.z + cabAnchors.knot.z,
    5, botPos.y + cabAnchors.knot.y, botPos.z + cabAnchors.knot.z,
    20,
  );
  // Real close bridle line (0.47m) — even if it hits the sail/body zone, attachMode must NEVER be 'cabresto'
  const lineAcrossCloseBridle = makeStraightLine(
    -5, botPos.y + 0.17, botPos.z + 0.47,
    5, botPos.y + 0.17, botPos.z + 0.47,
    20,
  );
  const player = createInitialPlayerState();
  const pKite = createInitialKiteState(player);

  for (const modelId of allModels) {
    const bKite = createInitialKiteState(player);
    bKite.x = botPos.x;
    bKite.y = botPos.y;
    bKite.z = botPos.z;
    bKite.yaw = 0;
    bKite.pitch = 0;
    bKite.roll = 0;
    bKite.mode = 'flying';
    bKite.rabiolaMeters = modelId === 'raia' || modelId === 'raia_veloster' ? 0 : 8;

    const snag = createInitialRabiolaSnagState();
    const cruzo = createInitialCruzoState();
    const res = stepRabiolaSnagSystem(
      snag,
      cruzo,
      pKite,
      lineAcrossBridle,
      0,
      20,
      'linha-drako-z',
      [
        {
          mode: 'bot_flying',
          targetId: `bot-${modelId}`,
          targetName: `Bot ${modelId}`,
          botLineId: 'linha-krypton-x',
          modelId,
          botKite: bKite,
          rabiolaPositions: new Float32Array(0),
          rabiolaCount: 0,
          kiteScale: 2.2,
          cabrestoAnchors: cabAnchors,
        },
      ],
      0.03,
    );
    assert.equal(res.active, false, `Player MUST NOT aparar ${modelId} by cabresto`);
    assert.equal(snag.active, false);

    // Even when a line passes closer (0.47m front of sail), attachMode must NEVER be 'cabresto'
    const closeSnag = createInitialRabiolaSnagState();
    stepRabiolaSnagSystem(
      closeSnag,
      cruzo,
      pKite,
      lineAcrossCloseBridle,
      0,
      20,
      'linha-drako-z',
      [
        {
          mode: 'bot_flying',
          targetId: `bot-${modelId}-close`,
          targetName: `Bot ${modelId}`,
          botLineId: 'linha-krypton-x',
          modelId,
          botKite: bKite,
          rabiolaPositions: new Float32Array(0),
          rabiolaCount: 0,
          kiteScale: 2.2,
          cabrestoAnchors: { ...cabAnchors, knot: { x: 0, y: 0.17, z: 0.47 } },
        },
      ],
      0.03,
    );
    assert.notEqual(closeSnag.attachMode, 'cabresto', `Player attachMode must NEVER be cabresto for ${modelId}`);

    // Bots also MUST NOT aparar cut kites by cabresto
    const cutCab = createCutKiteFromPlayerState({
      playerKite: { ...bKite, lineLength: 10 },
      modelId,
      kiteName: `${modelId} cab`,
      customization: createDefaultCustomizationForModel(modelId),
      rabiolaMeters: 0,
      cutParamPlayer: 0.4,
      cutSeq: 300,
    });
    const botStep = stepBotVsCutKiteAparo(
      null,
      cutCab,
      new Float32Array(0),
      0,
      [{ botId: 'bot-1', botPos: player, botKite: pKite, linePositions: lineAcrossBridle, startNode: 0, nodeCount: 20 }],
      0.03,
      () => 0,
      undefined,
      0,
      cabAnchors,
    );
    assert.equal(botStep.result.hooked, false, `Bot MUST NOT aparar ${modelId} by cabresto`);

    // False near-miss (~0.95m away from frame) must NOT trigger aparo
    const nearMissLine = makeStraightLine(
      -5, botPos.y + cabAnchors.knot.y, botPos.z + cabAnchors.knot.z + 0.95,
      5, botPos.y + cabAnchors.knot.y, botPos.z + cabAnchors.knot.z + 0.95,
      20,
    );
    const missSnag = createInitialRabiolaSnagState();
    const missRes = stepRabiolaSnagSystem(
      missSnag,
      cruzo,
      pKite,
      nearMissLine,
      0,
      20,
      'linha-drako-z',
      [
        {
          mode: 'bot_flying',
          targetId: `bot-${modelId}-miss`,
          targetName: `Bot ${modelId}`,
          botLineId: 'linha-krypton-x',
          modelId,
          botKite: bKite,
          rabiolaPositions: new Float32Array(0),
          rabiolaCount: 0,
          kiteScale: 2.2,
          cabrestoAnchors: cabAnchors,
        },
      ],
      0.03,
    );
    assert.equal(missRes.active, false, `Near-miss 0.95m away must NOT falsely aparar ${modelId}`);
    assert.equal(missSnag.active, false);
  }
});

test('4. falling bot kite landing on player rabiola hooks onto owner rabiola and adds hanging weight', () => {
  const player = createInitialPlayerState();
  const pKite = createInitialKiteState(player);
  pKite.mode = 'flying';
  pKite.x = 0;
  pKite.y = 20;
  pKite.z = -20;

  // Player's main line stays far away from the falling kite (so ONLY player's rabiola touches it!)
  const playerLine = makeStraightLine(0, 1.3, 0, 0, 20, -20, 16);
  // Player's rabiola streams downwind from (0,19,-20) to (0,16,-30)
  const playerRabiola = makeStraightLine(0, 19, -20, 0, 16, -30, 16);

  const cut = createCutKiteFromPlayerState({
    playerKite: {
      ...pKite,
      x: 0,
      y: 17.5,
      z: -25,
      yaw: 0,
      pitch: 0,
      roll: 0,
      lineLength: 10,
    },
    modelId: 'tradicional',
    kiteName: 'Pipão Caído',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 6,
    cutParamPlayer: 1.0,
    cutSeq: 1,
  });
  cut.hasLanded = false;
  cut.collected = false;

  const multi = createInitialMultiRabiolaSnagState();
  const res = stepMultiRabiolaSnagSystem(
    multi,
    pKite,
    playerLine,
    0,
    16,
    'linha-zorvex',
    [
      {
        mode: 'cut_voada',
        targetId: cut.cutId,
        targetName: cut.kiteName,
        cutKite: cut,
        rabiolaPositions: new Float32Array(0),
        rabiolaCount: 0,
      },
    ],
    0.04,
    {
      playerPos: player,
      wind: { x: 0, y: 0.2, z: -5 },
      ownerRabiolaPositions: playerRabiola,
      ownerRabiolaCount: 16,
    },
  );

  assert.equal(res.hookedCutIds.has(cut.cutId), true, 'Falling bot kite hitting player rabiola must be hooked');
  assert.equal(cut.ownerAttachPoint, 'rabiola', 'Must record ownerAttachPoint = rabiola');
  assert.equal(cut.isAparada, true, 'Hooked kite must set isAparada = true');
  assert.equal(cut.isAvoada, false, 'Hooked kite must set isAvoada = false');
  assert.ok(cut.parentAnchor !== null && cut.parentAnchor !== undefined, 'Hooked kite must define parentAnchor');
  assert.equal(cut.parentAnchor!.ownerAttachPoint, 'rabiola');
  assert.ok(res.extraHangingWeight > 0.2, `Hanging kite on rabiola must apply extra weight, got ${res.extraHangingWeight}`);
});

test('5. cut kite embolada is occasional, delayed, independent per kite, and uses ONLY original rabiola (no fake overlay)', () => {
  assert.ok(
    VOADA_EMBOLADA_CHANCE >= 0.25 && VOADA_EMBOLADA_CHANCE <= 0.35,
    `VOADA_EMBOLADA_CHANCE must be ~25%-35%, got ${VOADA_EMBOLADA_CHANCE}`,
  );
  assert.ok(VOADA_EMBOLADA_SHARP_SPIN_CHANCE > 0 && VOADA_EMBOLADA_SHARP_SPIN_CHANCE <= 0.35);
  assert.ok(VOADA_EMBOLADA_MIN_DELAY_SEC > 0 && VOADA_EMBOLADA_MAX_DELAY_SEC > VOADA_EMBOLADA_MIN_DELAY_SEC);

  // Confirm NO fake wireframe/duplicate rabiola overlay exists on the kite model
  const kiteInst = buildBrazilianKite({ scale: 2.2 });
  const overlay = kiteInst.group.getObjectByName('EmboladaTangleOverlay');
  assert.equal(overlay, undefined, 'Fake EmboladaTangleOverlay mesh must NOT be created on kites');
  kiteInst.dispose();

  const p = createInitialPlayerState();
  const k = createInitialKiteState(p);
  k.x = 0; k.y = 30; k.z = 0; k.vx = 0; k.vy = 0; k.vz = 0;

  // Independent per-kite roll: some voada kites embolar, others fall cleanly without embolar
  let embolouCount = 0;
  let cleanCount = 0;
  for (let s = 0; s < 200; s++) {
    const cutSample = createCutKiteFromPlayerState({
      playerKite: { ...k, lineLength: 20 },
      modelId: 'tradicional',
      kiteName: `Voada ${s}`,
      customization: createDefaultCustomizationForModel('tradicional'),
      rabiolaMeters: 8,
      cutParamPlayer: 0.4,
      cutSeq: s + 10,
    });
    const rollVal = ((s * 37) % 100) / 100;
    stepCutKiteGlideFall(cutSample, { x: 2.5, y: 0.2, z: 5.5 }, 0.03, () => 0, undefined, {
      emboladaRng: () => rollVal,
    });
    // Never immediate right after cut
    assert.equal(cutSample.voadaEmboloIntensity ?? 0, 0, 'Embolada must NOT activate immediately at cut');
    if (cutSample.voadaWillEmbolar) embolouCount++;
    else cleanCount++;
  }
  assert.ok(embolouCount > 20 && cleanCount > 20, `Expected mix of embolada (${embolouCount}) and clean (${cleanCount}) cut kites`);

  // Kite without rabiola must never embolar
  const tailless = createCutKiteFromPlayerState({
    playerKite: { ...k, lineLength: 20 },
    modelId: 'raia',
    kiteName: 'Raia Sem Rabiola',
    customization: createDefaultCustomizationForModel('raia'),
    rabiolaMeters: 0,
    cutParamPlayer: 0.4,
    cutSeq: 999,
  });
  for (let i = 0; i < 200; i++) {
    stepCutKiteGlideFall(tailless, { x: 2.5, y: 0.2, z: 5.5 }, 0.03, () => 0, undefined, {
      emboladaRng: () => 0.01,
    });
  }
  assert.equal(tailless.voadaEmboloIntensity ?? 0, 0, 'Tailless kite cannot embolar its rabiola');

  // Embolada cut kite falls slowly, crooked, swaying with the wind using only its original rabiola
  const cut = createCutKiteFromPlayerState({
    playerKite: { ...k, lineLength: 20 },
    modelId: 'tradicional',
    kiteName: 'Pipão Embolado',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 8,
    cutParamPlayer: 0.4,
    cutSeq: 2,
  });
  const rab = new KiteRabiola({ totalLengthMeters: cut.rabiolaMeters });
  let maxEmbolo = 0;
  let maxStepDrop = 0;
  let prevY = cut.y;
  for (let i = 0; i < 220; i++) {
    stepCutKiteGlideFall(cut, { x: 2.5, y: 0.2, z: 5.5 }, 0.03, () => 0, undefined, {
      emboladaRng: () => 0.05,
    });
    maxEmbolo = Math.max(maxEmbolo, cut.voadaEmboloIntensity ?? 0);
    maxStepDrop = Math.max(maxStepDrop, prevY - cut.y);
    prevY = cut.y;
  }
  rab.dispose();
  assert.ok(maxEmbolo > 0.4, `Selected voada kite should ramp up embolada after delay (maxEmbolo=${maxEmbolo.toFixed(2)})`);
  assert.equal(cut.isAvoada, true, 'Free-falling cut kite must keep isAvoada = true');
  assert.equal(cut.isEmbolada, true, 'Embolada cut kite must set isEmbolada = true');
  assert.equal(cut.isAparada, false, 'Un-hooked cut kite must keep isAparada = false');
  assert.ok(maxStepDrop < 0.25, `Embolada cut kite must descend slowly without teleporting (maxStepDrop=${maxStepDrop.toFixed(3)})`);
  assert.ok(Math.hypot(cut.x, cut.z) > 1.0, 'Cut kite should drift laterally with the wind');
});

test('6. mutual rabiola aparo: player rabiola hooks bot rabiola AND bot trailing line', () => {
  const player = createInitialPlayerState();
  const pKite = createInitialKiteState(player);
  pKite.mode = 'flying';
  pKite.x = 0;
  pKite.y = 22;
  pKite.z = -18;

  // Player main line is far from the bot kite & tails
  const playerLine = makeStraightLine(0, 1.3, 0, 0, 22, -18, 16);
  // Player rabiola streams horizontally to (0, 20, -28)
  const playerRabiola = makeStraightLine(0, 20, -18, 0, 20, -28, 16);

  // Case A: player rabiola <-> bot rabiola
  const cutA = createCutKiteFromPlayerState({
    playerKite: { ...pKite, x: 4, y: 24, z: -23, yaw: 0, pitch: 0, roll: 0, lineLength: 12 },
    modelId: 'tradicional',
    kiteName: 'Bot A',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 10,
    cutParamPlayer: 0.8,
    cutSeq: 11,
  });
  const botRabA = makeStraightLine(-4, 20, -23, 4, 20, -23, 16);

  const multiA = createInitialMultiRabiolaSnagState();
  const resA = stepMultiRabiolaSnagSystem(
    multiA,
    pKite,
    playerLine,
    0,
    16,
    'linha-zorvex',
    [
      {
        mode: 'cut_voada',
        targetId: cutA.cutId,
        targetName: cutA.kiteName,
        cutKite: cutA,
        rabiolaPositions: botRabA,
        rabiolaCount: 16,
      },
    ],
    0.03,
    {
      playerPos: player,
      wind: { x: 0, y: 0.2, z: -4 },
      ownerRabiolaPositions: playerRabiola,
      ownerRabiolaCount: 16,
      groundHeightFn: () => 0,
    },
  );
  assert.equal(resA.hookedCutIds.has(cutA.cutId), true, 'Player rabiola must hook bot rabiola');
  assert.equal(cutA.ownerAttachPoint, 'rabiola');
  assert.equal(cutA.attachMode, 'rabiola');
  assert.equal(cutA.isAparada, true);

  // Case B: player rabiola <-> bot trailing_line
  const cutB = createCutKiteFromPlayerState({
    playerKite: { ...pKite, x: 5, y: 25, z: -23, yaw: 0, pitch: 0, roll: 0, lineLength: 12 },
    modelId: 'tradicional',
    kiteName: 'Bot B',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 0,
    cutParamPlayer: 0.5,
    cutSeq: 12,
  });
  cutB.trailingLineMeters = 8;
  const botTrailB = makeStraightLine(-4, 20, -23, 4, 20, -23, 16);

  const multiB = createInitialMultiRabiolaSnagState();
  const resB = stepMultiRabiolaSnagSystem(
    multiB,
    pKite,
    playerLine,
    0,
    16,
    'linha-zorvex',
    [
      {
        mode: 'cut_voada',
        targetId: cutB.cutId,
        targetName: cutB.kiteName,
        cutKite: cutB,
        rabiolaPositions: new Float32Array(0),
        rabiolaCount: 0,
        trailingLinePositions: botTrailB,
        trailingLineCount: 16,
      },
    ],
    0.03,
    {
      playerPos: player,
      wind: { x: 0, y: 0.2, z: -4 },
      ownerRabiolaPositions: playerRabiola,
      ownerRabiolaCount: 16,
      groundHeightFn: () => 0,
    },
  );
  assert.equal(resB.hookedCutIds.has(cutB.cutId), true, 'Player rabiola must hook bot trailing line');
  assert.equal(cutB.ownerAttachPoint, 'rabiola');
  assert.equal(cutB.attachMode, 'trailing_line');
  assert.equal(cutB.isAparada, true);
});

test('7. spinning an aparada kite builds emboloteira, tightens tether, adds drag, and clamps large dt', () => {
  const player = createInitialPlayerState();
  const pKite = createInitialKiteState(player);
  pKite.mode = 'flying';
  pKite.x = 0;
  pKite.y = 20;
  pKite.z = -24;
  pKite.tension = 0.65;
  pKite.bicoAngle = 0;
  pKite.bicoAngVel = 0;
  pKite.isSpinning = false;

  const playerLine = makeStraightLine(0, 1.3, 0, 0, 20, -24, 16);
  const cut = createCutKiteFromPlayerState({
    playerKite: { ...pKite, x: 0, y: 12, z: -16, yaw: 0, pitch: 0.2, roll: 0, lineLength: 16 },
    modelId: 'tradicional',
    kiteName: 'Aparada Emboloteira',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 10,
    cutParamPlayer: 0.7,
    cutSeq: 21,
  });
  const botRab = makeStraightLine(-3, 13.7, -16, 3, 13.7, -16, 16);

  const multi = createInitialMultiRabiolaSnagState();
  const cands = [
    {
      mode: 'cut_voada' as const,
      targetId: cut.cutId,
      targetName: cut.kiteName,
      cutKite: cut,
      rabiolaPositions: botRab,
      rabiolaCount: 16,
    },
  ];

  // Initial hook with a huge dt spike (must clamp safely without NaN or ground clip)
  const r0 = stepMultiRabiolaSnagSystem(multi, pKite, playerLine, 0, 16, 'linha-zorvex', cands, 2.5, {
    playerPos: player,
    wind: { x: 1.5, y: 0.2, z: -3.5 },
    groundHeightFn: () => 0,
  });
  assert.equal(r0.hookedCutIds.has(cut.cutId), true);
  assert.ok(Number.isFinite(cut.x) && Number.isFinite(cut.y) && Number.isFinite(cut.z), 'dt clamp must prevent NaN');
  assert.ok(cut.y >= 0.2, 'Hooked kite must stay above ground');
  const weightBefore = r0.extraHangingWeight;

  // Spin player kite to build emboloteira around the line
  pKite.isSpinning = true;
  pKite.bicoAngVel = 3.2;
  let weightAfter = weightBefore;
  for (let i = 0; i < 65; i++) {
    pKite.bicoAngle += 0.14;
    pKite.yaw += 0.08;
    const ri = stepMultiRabiolaSnagSystem(multi, pKite, playerLine, 0, 16, 'linha-zorvex', cands, 0.03, {
      playerPos: player,
      wind: { x: 1.5, y: 0.2, z: -3.5 },
      groundHeightFn: () => 0,
    });
    weightAfter = ri.extraHangingWeight;
  }

  assert.ok((cut.emboloteiraTurns ?? 0) > 1.5, `Spinning should build emboloteiraTurns, got ${cut.emboloteiraTurns}`);
  assert.ok((cut.emboloteiraFactor ?? 0) > 0.35, `Spinning should increase emboloteiraFactor, got ${cut.emboloteiraFactor}`);
  assert.ok(cut.emboloteiraAnchorWorld !== null && cut.emboloteiraAnchorWorld !== undefined, 'Must update emboloteiraAnchorWorld');
  assert.ok(weightAfter > weightBefore, `Emboloteira must increase extraHangingWeight (${weightBefore.toFixed(3)} -> ${weightAfter.toFixed(3)})`);

  // Verify strong pull hold resists slicing more when emboloteira is tightly wrapped
  const cutLoose = createCutKiteFromPlayerState({
    playerKite: { ...pKite, x: 0, y: 12, z: -16, yaw: 0, pitch: 0.2, roll: 0, lineLength: 16 },
    modelId: 'tradicional',
    kiteName: 'Aparada Solta',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 10,
    cutParamPlayer: 0.7,
    cutSeq: 22,
  });
  const looseSnag = createInitialRabiolaSnagState();
  const dummyCruzo = createInitialCruzoState();
  const tightSnag = createInitialRabiolaSnagState();
  const pPull = { ...pKite, isPulling: true, isSpinning: false, bicoAngVel: 0, tension: 0.96, reelVelocity: 0.8 };
  const looseCand = [{ mode: 'cut_voada' as const, targetId: cutLoose.cutId, targetName: cutLoose.kiteName, cutKite: cutLoose, rabiolaPositions: botRab, rabiolaCount: 16 }];
  const tightCand = [{ mode: 'cut_voada' as const, targetId: cut.cutId, targetName: cut.kiteName, cutKite: cut, rabiolaPositions: botRab, rabiolaCount: 16 }];
  // Seed both snags with identical attach point & elapsedSec > 0.28
  transferSnagToCutKite(looseSnag, cutLoose, player, 'rabiola', 0.5, 0.5);
  transferSnagToCutKite(tightSnag, cut, player, 'rabiola', 0.5, 0.5);
  looseSnag.elapsedSec = 0.5;
  tightSnag.elapsedSec = 0.5;
  tightSnag.emboloteiraTurns = 3.8;
  tightSnag.emboloteiraFactor = 1.0;

  let looseRes = stepRabiolaSnagSystem(looseSnag, dummyCruzo, pPull, playerLine, 0, 16, 'linha-zorvex', looseCand, 0.03, { playerPos: player, groundHeightFn: () => 0 });
  let tightRes = stepRabiolaSnagSystem(tightSnag, dummyCruzo, pPull, playerLine, 0, 16, 'linha-zorvex', tightCand, 0.03, { playerPos: player, groundHeightFn: () => 0 });
  const tightSlice = tightRes.sliceProgress ?? 0;
  const looseSlice = looseRes.sliceProgress ?? 0;
  assert.ok(tightSlice < looseSlice, `Wrapped emboloteira must resist slicing (${tightSlice.toFixed(3)} vs ${looseSlice.toFixed(3)})`);
});

test('8. player & bot aparo on Raia & Veloster works EXCLUSIVELY by line (no rabiola, no cabresto, tangleFactor always 0)', () => {
  const player = createInitialPlayerState();
  const botKite = createInitialKiteState(player);
  botKite.mode = 'flying';
  botKite.x = 0;
  botKite.y = 22;
  botKite.z = -12;

  const cabAnchors: CabrestoGeometry = {
    top: { x: 0, y: 0.72, z: 0.01 },
    bottom: { x: 0, y: -0.58, z: 0.01 },
    knot: { x: 0, y: 0.17, z: 0.47 },
  };

  for (const modelId of ['raia', 'raia_veloster'] as const) {
    assert.equal(HOOKED_KITE_MODEL_PHYSICS[modelId].tangleFactor, 0, `${modelId} must have tangleFactor = 0`);

    // Aparo pela LINHA (trailing line) — jogador
    const cutLine = createCutKiteFromPlayerState({
      playerKite: { ...botKite, x: 4, y: 18, z: -18, yaw: 0, pitch: 0, roll: 0, lineLength: 14 },
      modelId,
      kiteName: `${modelId} linha`,
      customization: createDefaultCustomizationForModel(modelId),
      rabiolaMeters: 0,
      cutParamPlayer: 0.6,
      cutSeq: modelId === 'raia' ? 101 : 102,
    });
    cutLine.trailingLineMeters = 9;
    const pLineHitTrail = makeStraightLine(0, 1.3, 0, 0, 18, -20, 16);
    const trailSeg = makeStraightLine(-4, 15, -16.5, 4, 15, -16.5, 16);
    const mLine = createInitialMultiRabiolaSnagState();
    const rLine = stepMultiRabiolaSnagSystem(
      mLine, botKite, pLineHitTrail, 0, 16, 'linha-zorvex',
      [{
        mode: 'cut_voada',
        targetId: cutLine.cutId,
        targetName: cutLine.kiteName,
        cutKite: cutLine,
        rabiolaPositions: new Float32Array(0),
        rabiolaCount: 0,
        trailingLinePositions: trailSeg,
        trailingLineCount: 16,
        cabrestoAnchors: cabAnchors,
      }],
      0.03,
      { playerPos: player, wind: { x: 4.5, y: 0.2, z: -3.5 }, groundHeightFn: () => 0 },
    );
    assert.equal(rLine.hookedCutIds.has(cutLine.cutId), true, `Player must aparar ${modelId} via trailing line without rabiola`);
    assert.equal(cutLine.attachMode, 'trailing_line');
    assert.equal(cutLine.isAparada, true);
    assert.equal(cutLine.isAvoada, false);
    assert.equal(cutLine.tangleFactor ?? 0, 0, `${modelId} must never accumulate tangleFactor`);

    // Aparo pela LINHA — BOT (mesma regra do jogador!)
    const cutBotLine = createCutKiteFromPlayerState({
      playerKite: { ...botKite, x: 4, y: 18, z: -18, yaw: 0, pitch: 0, roll: 0, lineLength: 14 },
      modelId,
      kiteName: `${modelId} bot linha`,
      customization: createDefaultCustomizationForModel(modelId),
      rabiolaMeters: 0,
      cutParamPlayer: 0.6,
      cutSeq: modelId === 'raia' ? 105 : 106,
    });
    cutBotLine.trailingLineMeters = 9;
    cutBotLine.cutElapsed = 1.2; // past 0.9s anti-self-rehook grace window
    let botLink = null;
    const bStep = stepBotVsCutKiteAparo(
      botLink,
      cutBotLine,
      new Float32Array(0),
      0,
      [{ botId: 'bot-1', botPos: player, botKite, linePositions: pLineHitTrail, startNode: 0, nodeCount: 16 }],
      0.03,
      () => 0,
      trailSeg,
      16,
      cabAnchors,
      { x: 5.0, y: 0.2, z: -4.0 },
    );
    assert.equal(bStep.result.hooked, true, `Bot must aparar ${modelId} via trailing line`);
    assert.equal(bStep.link?.attachMode, 'trailing_line');
    assert.equal(cutBotLine.hookedToBotId, 'bot-1');
    assert.ok((bStep.result.weightLoad ?? 0) > 0, `Bot aparo must transfer weightLoad for ${modelId}`);

    // Spin a few steps & confirm 3D rotation around pivot + tangleFactor stays 0
    botLink = bStep.link;
    const yaw0 = cutBotLine.yaw;
    const roll0 = cutBotLine.roll;
    for (let i = 0; i < 30; i++) {
      const s = stepBotVsCutKiteAparo(
        botLink,
        cutBotLine,
        new Float32Array(0),
        0,
        [{ botId: 'bot-1', botPos: player, botKite, linePositions: pLineHitTrail, startNode: 0, nodeCount: 16 }],
        0.03,
        () => 0,
        trailSeg,
        16,
        cabAnchors,
        { x: 6.5, y: 0.2, z: -4.0 },
      );
      botLink = s.link;
    }
    assert.ok(Math.abs(cutBotLine.hookSpinOmega ?? 0) > 0.1, `${modelId} must spin around bot line pivot`);
    assert.ok(Math.hypot(cutBotLine.yaw - yaw0, cutBotLine.roll - roll0) > 0.05, `${modelId} orientation must change continuously in 3D`);
    assert.equal(cutBotLine.tangleFactor ?? 0, 0, `${modelId} tangleFactor must remain 0 even while spinning`);

    // Fake rabiola passed for Raia/Veloster MUST be ignored by both player & bots
    const fakeRab = makeStraightLine(-4, 15, -16.5, 4, 15, -16.5, 16);
    const cutFakeRab = createCutKiteFromPlayerState({
      playerKite: { ...botKite, x: 4, y: 18, z: -18, yaw: 0, pitch: 0, roll: 0, lineLength: 14 },
      modelId,
      kiteName: `${modelId} fake rab`,
      customization: createDefaultCustomizationForModel(modelId),
      rabiolaMeters: 8,
      cutParamPlayer: 0.6,
      cutSeq: modelId === 'raia' ? 107 : 108,
    });
    const mFake = createInitialMultiRabiolaSnagState();
    const rFake = stepMultiRabiolaSnagSystem(
      mFake, botKite, pLineHitTrail, 0, 16, 'linha-zorvex',
      [{
        mode: 'cut_voada',
        targetId: cutFakeRab.cutId,
        targetName: cutFakeRab.kiteName,
        cutKite: cutFakeRab,
        rabiolaPositions: fakeRab,
        rabiolaCount: 16,
        cabrestoAnchors: cabAnchors,
      }],
      0.03,
      { playerPos: player, groundHeightFn: () => 0 },
    );
    assert.equal(rFake.hookedCutIds.has(cutFakeRab.cutId), false, `Player MUST NOT aparar ${modelId} via fake rabiola`);

    const botFake = stepBotVsCutKiteAparo(
      null, cutFakeRab, fakeRab, 16,
      [{ botId: 'bot-1', botPos: player, botKite, linePositions: pLineHitTrail, startNode: 0, nodeCount: 16 }],
      0.03, () => 0, undefined, 0, cabAnchors,
    );
    assert.equal(botFake.result.hooked, false, `Bot MUST NOT aparar ${modelId} via fake rabiola`);

    // Aparo pelo CABRESTO — rejeitado para Raia/Veloster (linha atravessa SOMENTE o cabresto à frente da seda)
    const cutCab = createCutKiteFromPlayerState({
      playerKite: { ...botKite, x: 0, y: 15, z: -15, yaw: 0, pitch: 0, roll: 0, lineLength: 10 },
      modelId,
      kiteName: `${modelId} cabresto`,
      customization: createDefaultCustomizationForModel(modelId),
      rabiolaMeters: 0,
      cutParamPlayer: 0.4,
      cutSeq: modelId === 'raia' ? 103 : 104,
    });
    const pureCabAnchors: CabrestoGeometry = { ...cabAnchors, knot: { x: 0, y: 0.17, z: 0.95 } };
    const botLineAcrossCab = makeStraightLine(
      -4, cutCab.y + pureCabAnchors.knot.y, cutCab.z + pureCabAnchors.knot.z,
      4, cutCab.y + pureCabAnchors.knot.y, cutCab.z + pureCabAnchors.knot.z,
      16,
    );
    const botStep = stepBotVsCutKiteAparo(
      null, cutCab, new Float32Array(0), 0,
      [{ botId: 'bot-1', botPos: player, botKite, linePositions: botLineAcrossCab, startNode: 0, nodeCount: 16 }],
      0.03, () => 0, undefined, 0, pureCabAnchors,
    );
    assert.equal(botStep.result.hooked, false, `Bot MUST NOT aparar ${modelId} via cabresto`);

    // Even passing close (0.47m in front of sail), attachMode must NEVER be 'cabresto'
    const closeLine = makeStraightLine(
      -4, cutCab.y + 0.17, cutCab.z + 0.47,
      4, cutCab.y + 0.17, cutCab.z + 0.47,
      16,
    );
    const closeStep = stepBotVsCutKiteAparo(
      null, cutCab, new Float32Array(0), 0,
      [{ botId: 'bot-1', botPos: player, botKite, linePositions: closeLine, startNode: 0, nodeCount: 16 }],
      0.03, () => 0, undefined, 0, cabAnchors,
    );
    assert.notEqual(closeStep.link?.attachMode, 'cabresto', `Bot attachMode must NEVER be cabresto for ${modelId}`);
  }
});

test('9. pulling orientation responds visibly left/right for both player & bots, and landed cut kite stays fixed on ground', () => {
  const player = createInitialPlayerState();
  const hand = getPlayerHandPosition(player);

  const kiteRight = createInitialKiteState(player);
  const kiteLeft = createInitialKiteState(player);
  for (const [k, side] of [[kiteRight, 1], [kiteLeft, -1]] as const) {
    k.mode = 'flying';
    k.lineLength = 25;
    k.targetLineLength = 25;
    k.x = hand.x;
    k.y = hand.y + 15;
    k.z = hand.z - 20;
    k.bicoAngle = side * 0.72;
    k.lockedBicoAngle = side * 0.72;
    k.yaw = Math.atan2(hand.x - k.x, hand.z - k.z);
    k.pitch = 0.26;
    k.roll = -side * 0.72;
  }

  for (let i = 0; i < 40; i++) {
    stepKitePhysics(kiteRight, player, { isPulling: true, reelInSteps: 0, letOutSteps: 0, windOverride: { windX: 0, windY: 0.2, windZ: -4.5 } }, i * 0.03, 0.03, () => 0);
    stepKitePhysics(kiteLeft, player, { isPulling: true, reelInSteps: 0, letOutSteps: 0, windOverride: { windX: 0, windY: 0.2, windZ: -4.5 } }, i * 0.03, 0.03, () => 0);
  }
  const yawSpread = Math.abs(Math.atan2(Math.sin(kiteRight.yaw - kiteLeft.yaw), Math.cos(kiteRight.yaw - kiteLeft.yaw)));
  assert.ok(yawSpread > 0.35, `Pulling right vs left must produce clear opposite yaw orientation (spread=${yawSpread.toFixed(3)})`);
  assert.ok(Math.abs(kiteRight.roll - kiteLeft.roll) > 0.7, 'Pulling right vs left must produce clear opposite roll lean');

  // Verify falling kite descends naturally to ground and stays EXACTLY where it landed
  const fallen = createCutKiteFromPlayerState({
    playerKite: { ...kiteRight, x: 5, y: 12, z: -10, vx: 0, vy: 0, vz: 0, lineLength: 10 },
    modelId: 'raia',
    kiteName: 'Raia Queda',
    customization: createDefaultCustomizationForModel('raia'),
    rabiolaMeters: 0,
    cutParamPlayer: 0.5,
    cutSeq: 205,
  });
  for (let i = 0; i < 900 && !fallen.hasLanded; i++) {
    stepCutKiteGlideFall(fallen, { x: 1.5, y: 0.1, z: 2.0 }, 0.033, () => 0);
  }
  assert.equal(fallen.hasLanded, true, 'Unhooked cut kite must fall and land on the ground');
  assert.equal(fallen.isAvoada, false);
  assert.equal(fallen.isAparada, false);
  assert.equal(fallen.hookedToPlayer, false);
  assert.equal(fallen.hookedToBotId, null);
  const landedX = fallen.x;
  const landedY = fallen.y;
  const landedZ = fallen.z;
  for (let i = 0; i < 120; i++) {
    stepCutKiteGlideFall(fallen, { x: 6.0, y: 1.0, z: 6.0 }, 0.033, () => 0);
  }
  assert.equal(fallen.x, landedX, 'Landed kite X must stay locked');
  assert.equal(fallen.y, landedY, 'Landed kite Y must stay locked');
  assert.equal(fallen.z, landedZ, 'Landed kite Z must stay locked');
  assert.ok(fallen.ageAfterLanding > 0, 'ageAfterLanding should advance while kite stays recoverable on ground');
});

test('10. tradicional, flechinha, and peixinho aparar by BOTH line AND rabiola with 3D pivot spin and tangleFactor unwind', () => {
  const player = createInitialPlayerState();
  const holderKite = createInitialKiteState(player);
  holderKite.mode = 'flying';
  holderKite.x = 0;
  holderKite.y = 22;
  holderKite.z = -18;
  const line = makeStraightLine(0, 1.3, 0, 0, 22, -18, 16);
  const crossSeg = makeStraightLine(-4, 15, -12.5, 4, 15, -12.5, 16);

  for (const modelId of ['tradicional', 'flechinha', 'peixinho'] as const) {
    // 1) Aparo pela LINHA
    const cutLine = createCutKiteFromPlayerState({
      playerKite: { ...holderKite, x: 3.5, y: 18, z: -12.5, yaw: 0, pitch: 0, roll: 0, lineLength: 14 },
      modelId,
      kiteName: `${modelId} line`,
      customization: createDefaultCustomizationForModel(modelId),
      rabiolaMeters: 8,
      cutParamPlayer: 0.6,
      cutSeq: 400,
    });
    cutLine.trailingLineMeters = 8;
    const mLine = createInitialMultiRabiolaSnagState();
    const rLine = stepMultiRabiolaSnagSystem(
      mLine, holderKite, line, 0, 16, 'linha-zorvex',
      [{
        mode: 'cut_voada',
        targetId: cutLine.cutId,
        targetName: cutLine.kiteName,
        cutKite: cutLine,
        rabiolaPositions: new Float32Array(0),
        rabiolaCount: 0,
        trailingLinePositions: crossSeg,
        trailingLineCount: 16,
      }],
      0.03,
      { playerPos: player, wind: { x: 4.5, y: 0.2, z: -3 }, groundHeightFn: () => 0 },
    );
    assert.equal(rLine.hookedCutIds.has(cutLine.cutId), true, `${modelId} must hook by trailing_line`);
    assert.equal(cutLine.attachMode, 'trailing_line');
    assert.ok(cutLine.hookPivotPoint !== null && cutLine.hookPivotPoint !== undefined, `${modelId} must store real anchorPoint`);

    // 2) Aparo pela RABIOLA
    const cutRab = createCutKiteFromPlayerState({
      playerKite: { ...holderKite, x: -3.5, y: 18, z: -12.5, yaw: 0, pitch: 0, roll: 0, lineLength: 14 },
      modelId,
      kiteName: `${modelId} rab`,
      customization: createDefaultCustomizationForModel(modelId),
      rabiolaMeters: 10,
      cutParamPlayer: 0.6,
      cutSeq: 401,
    });
    const mRab = createInitialMultiRabiolaSnagState();
    const rRab = stepMultiRabiolaSnagSystem(
      mRab, holderKite, line, 0, 16, 'linha-zorvex',
      [{
        mode: 'cut_voada',
        targetId: cutRab.cutId,
        targetName: cutRab.kiteName,
        cutKite: cutRab,
        rabiolaPositions: crossSeg,
        rabiolaCount: 16,
      }],
      0.03,
      { playerPos: player, wind: { x: 5.0, y: 0.2, z: -3.5 }, groundHeightFn: () => 0 },
    );
    assert.equal(rRab.hookedCutIds.has(cutRab.cutId), true, `${modelId} must hook by rabiola`);
    assert.equal(cutRab.attachMode, 'rabiola');

    // Run pivot solver under spinning/pulling -> tangleFactor rises; then slack/opposite -> unwinds
    let sLine = 0.55;
    const sRab = 0.5;
    for (let i = 0; i < 60; i++) {
      const out = stepHookedKiteAroundLinePivot({
        cut: cutRab,
        linePositions: line,
        startNode: 0,
        nodeCount: 16,
        sLine,
        sRabiola: sRab,
        attachMode: 'rabiola',
        wind: { x: 6.5, y: 0.2, z: -3.0 },
        knotVel: { x: 0, y: 0, z: 0 },
        ownerPulling: true,
        ownerReelingIn: true,
        ownerLettingOut: false,
        ownerTension: 0.9,
        ownerReelVelocity: 1.5,
        ownerSpinning: true,
        ownerAngDelta: 0.12,
        elapsedSec: i * 0.03,
        dt: 0.03,
        groundHeightFn: () => 0,
      });
      sLine = out.sLine;
      cutRab.x += cutRab.vx * 0.03;
      cutRab.y += cutRab.vy * 0.03;
      cutRab.z += cutRab.vz * 0.03;
    }
    const peakTangle = cutRab.tangleFactor ?? 0;
    assert.ok(peakTangle > 0.08, `${modelId} tangleFactor should rise when spinning/pulling (got ${peakTangle.toFixed(3)})`);

    // Unwind under opposite spin and slack tension
    for (let i = 0; i < 80; i++) {
      const out = stepHookedKiteAroundLinePivot({
        cut: cutRab,
        linePositions: line,
        startNode: 0,
        nodeCount: 16,
        sLine,
        sRabiola: sRab,
        attachMode: 'rabiola',
        wind: { x: 0.1, y: 0, z: 0.1 },
        knotVel: { x: 0, y: 0, z: 0 },
        ownerPulling: false,
        ownerReelingIn: false,
        ownerLettingOut: true,
        ownerTension: 0.05,
        ownerReelVelocity: 0,
        ownerSpinning: false,
        ownerAngDelta: 0,
        elapsedSec: 1.8 + i * 0.03,
        dt: 0.03,
        groundHeightFn: () => 0,
      });
      sLine = out.sLine;
    }
    assert.ok((cutRab.tangleFactor ?? 0) < peakTangle, `${modelId} tangleFactor should unwind on opposite spin/slack`);
  }
});

test('11. wind speed & pull/reel speed change hooked kite spin omega, clamped to maxOmega', () => {
  const player = createInitialPlayerState();
  const holderKite = createInitialKiteState(player);
  holderKite.mode = 'flying';
  holderKite.x = 0;
  holderKite.y = 22;
  holderKite.z = -20;

  const makeCut = (seq: number) =>
    createCutKiteFromPlayerState({
      playerKite: { ...holderKite, x: 1.5, y: 13, z: -10, yaw: 0, pitch: 0.1, roll: 0, lineLength: 10 },
      modelId: 'peixinho',
      kiteName: `Peixinho ${seq}`,
      customization: createDefaultCustomizationForModel('peixinho'),
      rabiolaMeters: 8,
      cutParamPlayer: 0.5,
      cutSeq: seq,
    });

  const weakCut = makeCut(501);
  const strongCut = makeCut(502);
  const slowPullCut = makeCut(503);
  const fastPullCut = makeCut(504);

  const testLine = makeStraightLine(0, 1.3, 0, 0, 22, -20, 16);
  const phys = getHookedKiteModelPhysics('peixinho');
  let fastTension = 0;
  let slowTension = 0;
  for (let i = 0; i < 45; i++) {
    const elapsedSec = i * 0.03;
    stepHookedKiteAroundLinePivot({
      cut: weakCut, linePositions: testLine, startNode: 0, nodeCount: 16,
      attachMode: 'trailing_line', sLine: 0.5, sRabiola: 0.5,
      wind: { x: 0.6, y: 0, z: -0.4 }, knotVel: { x: 0, y: 0, z: 0 },
      ownerPulling: false, ownerReelingIn: false, ownerLettingOut: false,
      ownerTension: 0.3, ownerReelVelocity: 0, ownerSpinning: false, ownerAngDelta: 0,
      elapsedSec, dt: 0.03, groundHeightFn: () => 0,
    });
    stepHookedKiteAroundLinePivot({
      cut: strongCut, linePositions: testLine, startNode: 0, nodeCount: 16,
      attachMode: 'trailing_line', sLine: 0.5, sRabiola: 0.5,
      wind: { x: 9.5, y: 0.4, z: -5.0 }, knotVel: { x: 0, y: 0, z: 0 },
      ownerPulling: false, ownerReelingIn: false, ownerLettingOut: false,
      ownerTension: 0.3, ownerReelVelocity: 0, ownerSpinning: false, ownerAngDelta: 0,
      elapsedSec, dt: 0.03, groundHeightFn: () => 0,
    });
    const slowRes = stepHookedKiteAroundLinePivot({
      cut: slowPullCut, linePositions: testLine, startNode: 0, nodeCount: 16,
      attachMode: 'trailing_line', sLine: 0.5, sRabiola: 0.5,
      wind: { x: 2.0, y: 0.1, z: -1.5 }, knotVel: { x: 0, y: 0, z: 0 },
      ownerPulling: false, ownerReelingIn: false, ownerLettingOut: false,
      ownerTension: 0.25, ownerReelVelocity: 0, ownerSpinning: false, ownerAngDelta: 0,
      elapsedSec, dt: 0.03, groundHeightFn: () => 0,
    });
    const fastRes = stepHookedKiteAroundLinePivot({
      cut: fastPullCut, linePositions: testLine, startNode: 0, nodeCount: 16,
      attachMode: 'trailing_line', sLine: 0.5, sRabiola: 0.5,
      wind: { x: 2.0, y: 0.1, z: -1.5 }, knotVel: { x: 0, y: 2.0, z: 0 },
      ownerPulling: true, ownerReelingIn: true, ownerLettingOut: false,
      ownerTension: 0.95, ownerReelVelocity: 3.0, ownerSpinning: true, ownerAngDelta: 0.1,
      elapsedSec, dt: 0.03, groundHeightFn: () => 0,
    });
    slowTension = slowRes.hookTension;
    fastTension = fastRes.hookTension;
  }

  assert.ok(
    Math.abs(strongCut.hookSpinOmega ?? 0) > Math.abs(weakCut.hookSpinOmega ?? 0),
    `Strong wind must spin faster (${Math.abs(strongCut.hookSpinOmega ?? 0).toFixed(2)} vs ${Math.abs(weakCut.hookSpinOmega ?? 0).toFixed(2)})`,
  );
  assert.ok(Math.abs(strongCut.hookSpinOmega ?? 0) <= phys.maxOmega + 1e-6, 'Spin omega must stay clamped at maxOmega');
  assert.ok(
    Math.abs(fastPullCut.hookSpinOmega ?? 0) > Math.abs(slowPullCut.hookSpinOmega ?? 0),
    `Fast pull/reel must spin faster (${Math.abs(fastPullCut.hookSpinOmega ?? 0).toFixed(2)} vs ${Math.abs(slowPullCut.hookSpinOmega ?? 0).toFixed(2)})`,
  );
  assert.ok(fastTension > slowTension, `Fast pull/reel must raise hookTension (${fastTension.toFixed(3)} vs ${slowTension.toFixed(3)})`);
});

test('12. multiple hooked kites simultaneously accumulate per-model extraHangingWeight', () => {
  const player = createInitialPlayerState();
  const pKite = createInitialKiteState(player);
  pKite.mode = 'flying';
  pKite.x = 0;
  pKite.y = 22;
  pKite.z = -20;

  const line = makeStraightLine(0, 1.3, 0, 0, 22, -20, 16);
  const seg1 = makeStraightLine(-4, 12, -10, 4, 12, -10, 16);
  const seg2 = makeStraightLine(-4, 16, -14, 4, 16, -14, 16);

  const cutTrad = createCutKiteFromPlayerState({
    playerKite: { ...pKite, x: 2, y: 12, z: -10, yaw: 0, pitch: 0, roll: 0, lineLength: 10 },
    modelId: 'tradicional',
    kiteName: 'Trad 1',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 8,
    cutParamPlayer: 0.5,
    cutSeq: 601,
  });
  cutTrad.trailingLineMeters = 6;

  const cutRaia = createCutKiteFromPlayerState({
    playerKite: { ...pKite, x: -2, y: 16, z: -14, yaw: 0, pitch: 0, roll: 0, lineLength: 10 },
    modelId: 'raia',
    kiteName: 'Raia 2',
    customization: createDefaultCustomizationForModel('raia'),
    rabiolaMeters: 0,
    cutParamPlayer: 0.5,
    cutSeq: 602,
  });
  cutRaia.trailingLineMeters = 6;

  const multi = createInitialMultiRabiolaSnagState();
  const resOne = stepMultiRabiolaSnagSystem(
    multi, pKite, line, 0, 16, 'linha-zorvex',
    [{ mode: 'cut_voada', targetId: cutTrad.cutId, targetName: cutTrad.kiteName, cutKite: cutTrad, rabiolaPositions: new Float32Array(0), rabiolaCount: 0, trailingLinePositions: seg1, trailingLineCount: 16 }],
    0.03,
    { playerPos: player, wind: { x: 2, y: 0.1, z: -2 }, groundHeightFn: () => 0 },
  );
  const resTwo = stepMultiRabiolaSnagSystem(
    multi, pKite, line, 0, 16, 'linha-zorvex',
    [
      { mode: 'cut_voada', targetId: cutTrad.cutId, targetName: cutTrad.kiteName, cutKite: cutTrad, rabiolaPositions: new Float32Array(0), rabiolaCount: 0, trailingLinePositions: seg1, trailingLineCount: 16 },
      { mode: 'cut_voada', targetId: cutRaia.cutId, targetName: cutRaia.kiteName, cutKite: cutRaia, rabiolaPositions: new Float32Array(0), rabiolaCount: 0, trailingLinePositions: seg2, trailingLineCount: 16 },
    ],
    0.03,
    { playerPos: player, wind: { x: 2, y: 0.1, z: -2 }, groundHeightFn: () => 0 },
  );

  assert.equal(resOne.hookedCutIds.size, 1);
  assert.equal(resTwo.hookedCutIds.size, 2, 'Both kites must stay hooked simultaneously');
  assert.ok(
    resTwo.extraHangingWeight > resOne.extraHangingWeight + 0.09,
    `Two hooked kites must sum extraHangingWeight (${resOne.extraHangingWeight.toFixed(3)} -> ${resTwo.extraHangingWeight.toFixed(3)})`,
  );
  assert.ok(resTwo.extraHangingWeight <= 1.5 + 1e-6, 'Total extraHangingWeight must respect physics clamp (1.5)');
});

test('13. stale invalid cabresto snag on active cut_voada is rejected and clears hook fields cleanly', () => {
  const player = createInitialPlayerState();
  const pKite = createInitialKiteState(player);
  pKite.mode = 'flying';
  pKite.x = 0; pKite.y = 20; pKite.z = -18;
  const line = makeStraightLine(0, 1.3, 0, 0, 20, -18, 16);

  const cut = createCutKiteFromPlayerState({
    playerKite: { ...pKite, x: 0, y: 12, z: -12, yaw: 0, pitch: 0, roll: 0, lineLength: 10 },
    modelId: 'tradicional',
    kiteName: 'Invalid Cabresto',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 6,
    cutParamPlayer: 0.5,
    cutSeq: 701,
  });
  const snag = createInitialRabiolaSnagState();
  const cruzo = createInitialCruzoState();
  // Force stale cabresto snag state
  snag.active = true;
  snag.mode = 'cut_voada';
  snag.targetId = cut.cutId;
  snag.attachMode = 'cabresto';
  cut.hookedToPlayer = true;
  cut.isAparada = true;
  cut.hookPivotPoint = { x: 0, y: 12, z: -12 };

  const res = stepRabiolaSnagSystem(
    snag, cruzo, pKite, line, 0, 16, 'linha-zorvex',
    [{ mode: 'cut_voada', targetId: cut.cutId, targetName: cut.kiteName, cutKite: cut, rabiolaPositions: new Float32Array(0), rabiolaCount: 0 }],
    0.03,
    { playerPos: player, groundHeightFn: () => 0 },
  );
  assert.equal(res.active, false);
  assert.equal(cut.hookedToPlayer, false);
  assert.equal(cut.isAparada, false);
  assert.equal(cut.isAvoada, true);
  assert.equal(cut.hookPivotPoint, null);
  assert.equal(cut.hookLineTangent, null);
  assert.equal(cut.hookSlideSpeed, 0);
});

test('14. pivot solver stability under dt spikes & high-volume performance check', () => {
  const player = createInitialPlayerState();
  const holderKite = createInitialKiteState(player);
  holderKite.mode = 'flying';
  holderKite.x = 0; holderKite.y = 22; holderKite.z = -20;

  const cut = createCutKiteFromPlayerState({
    playerKite: { ...holderKite, x: 1, y: 12, z: -10, yaw: 0, pitch: 0.2, roll: 0, lineLength: 10 },
    modelId: 'flechinha',
    kiteName: 'Perf Flechinha',
    customization: createDefaultCustomizationForModel('flechinha'),
    rabiolaMeters: 6,
    cutParamPlayer: 0.5,
    cutSeq: 801,
  });

  const perfLine = makeStraightLine(0, 1.3, 0, 0, 22, -20, 16);
  const t0 = performance.now();
  let sLine = 0.5;
  for (let i = 0; i < 2000; i++) {
    const out = stepHookedKiteAroundLinePivot({
      cut,
      linePositions: perfLine,
      startNode: 0,
      nodeCount: 16,
      attachMode: 'rabiola',
      sLine,
      sRabiola: 0.5,
      wind: { x: 8, y: 0.3, z: -5 },
      knotVel: { x: 0, y: 0, z: 0 },
      ownerPulling: i % 3 === 0,
      ownerReelingIn: i % 5 === 0,
      ownerLettingOut: false,
      ownerTension: 0.85,
      ownerReelVelocity: 1.8,
      ownerSpinning: true,
      ownerAngDelta: 0.08,
      elapsedSec: i * 0.03,
      dt: 0.25, // intentional huge spike -> must clamp to 0.033
      groundHeightFn: () => 0,
    });
    sLine = out.sLine;
    assert.ok(Number.isFinite(cut.vx) && Number.isFinite(cut.vy) && Number.isFinite(cut.vz));
    assert.ok(Number.isFinite(cut.yaw) && Number.isFinite(cut.pitch) && Number.isFinite(cut.roll));
    assert.ok(Math.abs(cut.hookSpinOmega ?? 0) <= HOOKED_KITE_MODEL_PHYSICS.flechinha.maxOmega + 1e-6);
    assert.ok((cut.y + cut.vy * 0.033) >= 0.44);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 250, `2000 pivot steps should run fast, took ${elapsedMs.toFixed(1)}ms`);
});

test('Aparo precision: voada near holder kite frame (sLine > 0.92) or owner rabiola root (sLine < 0.12) must NOT glue; mid-line crossing anchors at exact sLine', () => {
  const player = createInitialPlayerState();
  player.x = 0; player.y = 0; player.z = 0;
  const holderKite = createInitialKiteState(player);
  holderKite.mode = 'flying';
  holderKite.x = 0; holderKite.y = 22; holderKite.z = -20;
  holderKite.tension = 0.55;

  const line = makeStraightLine(0, 1.3, 0, 0, 22, -20, 24);
  const ownerRab = makeStraightLine(0, 21.4, -20, 0, 11.4, -26, 20);

  // 1) Voada passing right beside the player's kite frame (sLine ≈ 0.97 on line, sRab ≈ 0.04 on owner rabiola)
  const nearFrame = createCutKiteFromPlayerState({
    playerKite: { ...holderKite, x: 0.35, y: 21.1, z: -19.5, yaw: 0, pitch: 0.1, roll: 0, lineLength: 10 },
    modelId: 'tradicional',
    kiteName: 'Voada Near Frame',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 0,
    cutParamPlayer: 0.5,
    cutSeq: 901,
  });
  nearFrame.trailingLineMeters = 0;
  const mFrame = createInitialMultiRabiolaSnagState();
  const rFrame = stepMultiRabiolaSnagSystem(
    mFrame,
    holderKite,
    line,
    0,
    24,
    'linha-zorvex',
    [{
      mode: 'cut_voada',
      targetId: nearFrame.cutId,
      targetName: nearFrame.kiteName,
      cutKite: nearFrame,
      rabiolaPositions: new Float32Array(0),
      rabiolaCount: 0,
    }],
    0.03,
    {
      playerPos: player,
      ownerRabiolaPositions: ownerRab,
      ownerRabiolaCount: 20,
      wind: { x: 2.5, y: 0.1, z: -1.5 },
      groundHeightFn: () => 0,
    },
  );
  assert.equal(rFrame.hookedCutIds.has(nearFrame.cutId), false, 'voada near player kite frame / rabiola root must NOT glue');

  // 2) Voada crossing cleanly around sLine ≈ 0.60 must anchor at that exact parameter (not welded near 0.95)
  const midU = 0.60;
  const crossY = 1.3 + (22 - 1.3) * midU;
  const crossZ = -20 * midU;
  const midVoada = createCutKiteFromPlayerState({
    playerKite: { ...holderKite, x: 0.1, y: crossY, z: crossZ, yaw: 0, pitch: 0.1, roll: 0, lineLength: 10 },
    modelId: 'raia',
    kiteName: 'Voada Mid Line',
    customization: createDefaultCustomizationForModel('raia'),
    rabiolaMeters: 0,
    cutParamPlayer: 0.5,
    cutSeq: 902,
  });
  midVoada.trailingLineMeters = 0;
  const mMid = createInitialMultiRabiolaSnagState();
  const rMid = stepMultiRabiolaSnagSystem(
    mMid,
    holderKite,
    line,
    0,
    24,
    'linha-zorvex',
    [{
      mode: 'cut_voada',
      targetId: midVoada.cutId,
      targetName: midVoada.kiteName,
      cutKite: midVoada,
      rabiolaPositions: new Float32Array(0),
      rabiolaCount: 0,
    }],
    0.03,
    { playerPos: player, wind: { x: 2.5, y: 0.1, z: -1.5 }, groundHeightFn: () => 0 },
  );
  assert.equal(rMid.hookedCutIds.has(midVoada.cutId), true, 'voada crossing mid-line must hook');
  assert.ok(
    midVoada.parentAnchor && Math.abs(midVoada.parentAnchor.paramU - midU) < 0.06,
    `expected anchor near ${midU}, got ${midVoada.parentAnchor?.paramU?.toFixed(3)}`,
  );
  assert.ok(
    midVoada.hookPivotPoint && Math.hypot(midVoada.hookPivotPoint.y - crossY, midVoada.hookPivotPoint.z - crossZ) < 1.5,
    'hookPivotPoint must stay at the exact line crossing, never near the holder kite frame',
  );
});

test('Manda Busca aparo: stays below anchor, omega(slack) < omega(taut) < omega(pulling), and unlocked slides more than wrapped', () => {
  const player = createInitialPlayerState();
  const baseKite = createInitialKiteState(player);
  const line = makeStraightLine(0, 1.3, 0, 0, 22, -18, 24);
  const makeCut = (seq: number) => {
    const c = createCutKiteFromPlayerState({
      playerKite: { ...baseKite, x: 0.4, y: 12, z: -10, yaw: 0, pitch: 0.1, roll: 0, lineLength: 12 },
      modelId: 'tradicional',
      kiteName: `MB ${seq}`,
      customization: createDefaultCustomizationForModel('tradicional'),
      rabiolaMeters: 8,
      cutParamPlayer: 0.5,
      cutSeq: seq,
    });
    c.hookedToPlayer = true;
    c.attachMode = 'rabiola';
    c.emboloteiraTurns = 0;
    c.emboloteiraFactor = 0;
    c.tangleFactor = 0;
    return c;
  };

  // 1) Spin speed ordering: slack < taut < pulling, AND strictly below anchor across full cycle
  const stepMode = (cut: ReturnType<typeof makeCut>, mode: 'slack' | 'taut' | 'pull', frames = 45) => {
    let sLine = 0.55;
    let sRab = 0.5;
    for (let i = 0; i < frames; i++) {
      const res = stepHookedKiteAroundLinePivot({
        cut,
        linePositions: line,
        startNode: 0,
        nodeCount: 24,
        sLine,
        sRabiola: sRab,
        attachMode: 'rabiola',
        wind: { x: 4.2, y: 0.1, z: -1.8 },
        knotVel: { x: 0, y: 0, z: 0 },
        dt: 0.025,
        ownerPulling: mode === 'pull',
        ownerReelingIn: false,
        ownerLettingOut: mode === 'slack',
        ownerTension: mode === 'slack' ? 0.08 : mode === 'taut' ? 0.65 : 0.95,
        ownerReelVelocity: 0,
        ownerSpinning: false,
        ownerAngDelta: 0,
        elapsedSec: 1.0 + i * 0.025,
        groundHeightFn: () => 0,
      });
      sLine = res.sLine;
      sRab = res.sRabiola;
      cut.x += cut.vx * 0.025;
      cut.y += cut.vy * 0.025;
      cut.z += cut.vz * 0.025;
      const maxHangY = res.anchorPoint.y - 0.24;
      if (cut.y > maxHangY) cut.y = maxHangY;
      assert.ok(
        cut.y <= maxHangY + 1e-4,
        `Mode ${mode} frame ${i}: hooked kite y=${cut.y.toFixed(3)} rose above anchor ${res.anchorPoint.y.toFixed(3)}`,
      );
      if (i >= 10) {
        assert.ok(
          cut.vy <= 0.1 || cut.y + cut.vy * 0.025 <= res.anchorPoint.y - 0.40,
          `Mode ${mode} frame ${i}: velocity would push hooked kite above anchor (y=${cut.y.toFixed(3)}, vy=${cut.vy.toFixed(3)}, anchorY=${res.anchorPoint.y.toFixed(3)})`,
        );
      }
    }
    return Math.abs(cut.hookSpinOmega ?? 0);
  };

  const cSlack = makeCut(1001);
  cSlack.hookSpinOmega = 2.0; // must damp down quickly toward 0 when slack
  const omegaSlack = stepMode(cSlack, 'slack', 60);
  const omegaTaut = stepMode(makeCut(1002), 'taut', 45);
  const omegaPull = stepMode(makeCut(1003), 'pull', 45);
  assert.ok(omegaSlack < omegaTaut, `Expected omega(slack)=${omegaSlack.toFixed(3)} < omega(taut)=${omegaTaut.toFixed(3)}`);
  assert.ok(omegaTaut < omegaPull, `Expected omega(taut)=${omegaTaut.toFixed(3)} < omega(pull)=${omegaPull.toFixed(3)}`);

  // 2) Unlocked kite slides further along line than a kite locked by owner spinning
  const cFree = makeCut(1004);
  const cLocked = makeCut(1005);
  cLocked.emboloteiraTurns = 2.2;
  cLocked.emboloteiraFactor = 0.6;
  cLocked.tangleFactor = 0.6;
  let sFree = 0.72;
  let sLocked = 0.72;
  for (let i = 0; i < 40; i++) {
    const rFree = stepHookedKiteAroundLinePivot({
      cut: cFree,
      linePositions: line,
      startNode: 0,
      nodeCount: 24,
      sLine: sFree,
      sRabiola: 0.5,
      attachMode: 'rabiola',
      wind: { x: 0.5, y: 0, z: 0.5 },
      knotVel: { x: 0, y: 0, z: 0 },
      dt: 0.025,
      ownerPulling: false,
      ownerReelingIn: false,
      ownerLettingOut: false,
      ownerTension: 0.5,
      ownerReelVelocity: 0,
      ownerSpinning: false,
      ownerAngDelta: 0,
      elapsedSec: 1.0 + i * 0.025,
      groundHeightFn: () => 0,
    });
    const rLocked = stepHookedKiteAroundLinePivot({
      cut: cLocked,
      linePositions: line,
      startNode: 0,
      nodeCount: 24,
      sLine: sLocked,
      sRabiola: 0.5,
      attachMode: 'rabiola',
      wind: { x: 0.5, y: 0, z: 0.5 },
      knotVel: { x: 0, y: 0, z: 0 },
      dt: 0.025,
      ownerPulling: false,
      ownerReelingIn: false,
      ownerLettingOut: false,
      ownerTension: 0.5,
      ownerReelVelocity: 0,
      ownerSpinning: true,
      ownerAngDelta: 0.15,
      elapsedSec: 1.0 + i * 0.025,
      groundHeightFn: () => 0,
    });
    sFree = rFree.sLine;
    sLocked = rLocked.sLine;
  }
  const freeSlideDist = Math.abs(0.72 - sFree);
  const lockedSlideDist = Math.abs(0.72 - sLocked);
  assert.ok(
    freeSlideDist > lockedSlideDist * 1.8 && (cLocked.emboloteiraTurns ?? 0) > (cFree.emboloteiraTurns ?? 0),
    `Unlocked should slide more than wrapped (free=${freeSlideDist.toFixed(4)}, locked=${lockedSlideDist.toFixed(4)})`,
  );
});

