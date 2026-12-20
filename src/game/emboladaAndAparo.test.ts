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
  KITE_CABRESTO_KNOT_LOCAL,
  LINE_RESISTANCE_MULTIPLIER,
  createCutKiteFromPlayerState,
  createInitialCruzoState,
  createInitialMultiRabiolaSnagState,
  findLineToCabrestoCrossing,
  stepCutKiteGlideFall,
  stepMultiRabiolaSnagSystem,
  stepRabiolaSnagSystem,
  createInitialRabiolaSnagState,
} from './kiteCruzo';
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

test('1. embolada triggers for player and bots, causes crooked slow wobbling descent, and untangles on letting out line', () => {
  assert.ok(EMBOLADA_CHANCE > 0, 'EMBOLADA_CHANCE must be configurable and positive');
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

  // Deterministic low RNG roll triggers embolada identically for both player & bot paths
  const triggerRes = stepKitePhysics(
    kite,
    player,
    {
      isPulling: false,
      isSpinning: true,
      reelInSteps: 0,
      letOutSteps: 0,
      lineCrossed: true,
      emboladaRng: () => 0.0001,
      windOverride: { windX: 0, windY: 0.25, windZ: -5.5 },
    },
    1.0,
    0.03,
    () => 0,
  );
  assert.equal(triggerRes.enteredEmbolada, true, 'Kite should enter embolada on low roll with stress');
  assert.equal(kite.emboladaActive, true);

  const startY = kite.y;
  let maxStepDrop = 0;
  let prevY = kite.y;
  for (let i = 0; i < 40; i++) {
    stepKitePhysics(
      kite,
      player,
      {
        isPulling: false,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 0,
        windOverride: { windX: 0, windY: 0.2, windZ: -5.0 },
      },
      1.0 + i * 0.03,
      0.03,
      () => 0,
    );
    maxStepDrop = Math.max(maxStepDrop, prevY - kite.y);
    prevY = kite.y;
  }
  assert.ok(kite.y < startY, `Embolada kite should lose lift and descend (${startY.toFixed(2)} -> ${kite.y.toFixed(2)})`);
  assert.ok(maxStepDrop < 0.25, `Embolada kite should fall slowly and oscillate, not like a rock (maxStepDrop=${maxStepDrop.toFixed(3)})`);

  // Letting out line untangles the kite back to normal flight
  let untangled = false;
  for (let i = 0; i < 120; i++) {
    const r = stepKitePhysics(
      kite,
      player,
      {
        isPulling: false,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 1,
        windOverride: { windX: 0, windY: 0.3, windZ: -6.5 },
      },
      2.5 + i * 0.03,
      0.03,
      () => 0,
    );
    if (r.untangledEmbolada) {
      untangled = true;
      break;
    }
  }
  assert.equal(untangled, true, 'Letting out line must untangle an embolada kite');
  assert.equal(kite.emboladaActive, false);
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

test('3. cabresto aparo detects opponent line crossing the bridle triangle and hooks/cuts cleanly', () => {
  assert.ok(LINE_RESISTANCE_MULTIPLIER > 0);
  const botPos = { x: 0, y: 15, z: -15 };
  // Line sweeping straight across the front bridle knot of the bot kite
  const lineAcrossBridle = makeStraightLine(
    -5, botPos.y + KITE_CABRESTO_KNOT_LOCAL.y, botPos.z + KITE_CABRESTO_KNOT_LOCAL.z,
    5, botPos.y + KITE_CABRESTO_KNOT_LOCAL.y, botPos.z + KITE_CABRESTO_KNOT_LOCAL.z,
    20,
  );
  const hit = findLineToCabrestoCrossing(lineAcrossBridle, 0, 20, botPos, 0, 0, 0, CABRESTO_APARO_DISTANCE_M);
  assert.ok(hit !== null, 'Opponent line passing through front cabresto must register hit');
  assert.ok(hit.dist < 0.2, `Expected tight cabresto hit distance, got ${hit.dist.toFixed(3)}`);

  const player = createInitialPlayerState();
  const pKite = createInitialKiteState(player);
  const bKite = createInitialKiteState(player);
  bKite.x = botPos.x;
  bKite.y = botPos.y;
  bKite.z = botPos.z;
  bKite.yaw = 0;
  bKite.pitch = 0;
  bKite.roll = 0;
  bKite.mode = 'flying';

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
        targetId: 'bot-cab',
        targetName: 'Bot Cabresto',
        botLineId: 'linha-krypton-x',
        botKite: bKite,
        rabiolaPositions: new Float32Array(0),
        rabiolaCount: 0,
      },
    ],
    0.05,
  );
  assert.equal(res.active, true, 'Cabresto crossing must activate aparo snag');
  assert.equal(snag.attachMode, 'cabresto', 'Expected attachMode to be cabresto');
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
  assert.ok(res.extraHangingWeight > 0.2, `Hanging kite on rabiola must apply extra weight, got ${res.extraHangingWeight}`);
});

test('5. cut kite falls realistically downwind slower than heavy rock, and embolada overlay toggles cleanly', () => {
  const kiteInst = buildBrazilianKite({ scale: 2.2 });
  assert.ok(typeof kiteInst.setEmboladaVisual === 'function', 'Kite must expose setEmboladaVisual');
  const overlay = kiteInst.group.getObjectByName('EmboladaTangleOverlay');
  assert.ok(overlay, 'EmboladaTangleOverlay group must exist on kite');
  assert.equal(overlay.visible, false, 'Embolada overlay must be hidden by default (zero FPS cost)');
  kiteInst.setEmboladaVisual!(0.8, 1.0, 0);
  assert.equal(overlay.visible, true, 'Embolada overlay must appear when emboladaAmount > 0');
  kiteInst.setEmboladaVisual!(0, 1.0, 0);
  assert.equal(overlay.visible, false, 'Embolada overlay must hide again after untangling');
  kiteInst.dispose();

  const p = createInitialPlayerState();
  const k = createInitialKiteState(p);
  k.x = 0; k.y = 30; k.z = 0; k.vx = 0; k.vy = 0; k.vz = 0;
  const cut = createCutKiteFromPlayerState({
    playerKite: { ...k, lineLength: 20 },
    modelId: 'tradicional',
    kiteName: 'Raia Aparada',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 8,
    cutParamPlayer: 0.4,
    cutSeq: 2,
  });
  for (let i = 0; i < 60; i++) {
    stepCutKiteGlideFall(cut, { x: 2.5, y: 0.2, z: 5.5 }, 0.03, () => 0);
  }
  const drop = 30 - cut.y;
  assert.ok(drop > 0.8 && drop < 14.0, `Cut kite should glide slowly downward (not float forever, not fall like a rock 16m+), got drop=${drop.toFixed(2)}m`);
  assert.ok(Math.hypot(cut.x, cut.z) > 1.0, 'Cut kite should drift laterally with the wind');
});
