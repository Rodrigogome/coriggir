import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBotCarretilhaProfile,
  createInitialBotCarretilhaState,
  evaluateBotCarretilhaDecision,
} from './botCarretilhaAI';
import {
  createBotSimsFromPlacements,
  createInitialBotSims,
  severBotKite,
  stepBotSim,
} from './kiteBots';
import { createBotFromPreset } from './mapEditor';
import { WorldObstacleSnagIndex } from './obstacleSnag';
import { surfaceHeightAt } from './worldLayout';

const flatGround = () => 0;

function makeSeededRng(seed = 20261220): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('Bot carretilha profiles vary individually per bot and strictly respect available spool stock', () => {
  const p1 = buildBotCarretilhaProfile(1.73, true, false, 450);
  const p2 = buildBotCarretilhaProfile(4.21, true, false, 450);
  const p3 = buildBotCarretilhaProfile(7.89, true, false, 450);

  const cruiseSet = new Set([p1.preferredCruiseDist, p2.preferredCruiseDist, p3.preferredCruiseDist]);
  const payoutSet = new Set([p1.payoutRateScale.toFixed(3), p2.payoutRateScale.toFixed(3), p3.payoutRateScale.toFixed(3)]);
  assert.ok(cruiseSet.size >= 2, 'Bots must have individualized cruising distance preferences');
  assert.ok(payoutSet.size >= 2, 'Bots must have individualized payout rate variations');

  const tightProfile = buildBotCarretilhaProfile(2.5, true, false, 80);
  assert.ok(tightProfile.preferredMaxDist <= 80, 'Profile max distance must never exceed stock');
  assert.ok(tightProfile.preferredMinDist < tightProfile.preferredMaxDist);
});

test('evaluateBotCarretilhaDecision releases on high tension/gust, reels in on distant/weak wind/slack, and never exceeds stock', () => {
  const baseInput = {
    aiSeed: 2.31,
    elapsedTime: 10,
    dt: 1 / 30,
    isPipao: true,
    isLatão: false,
    inCanavialZone: false,
    inCruzo: false,
    inActiveDuel: false,
    lineLength: 110,
    availableStockMeters: 350,
    distToHand: 104,
    horizDistFromBot: 84,
    altAboveBot: 60,
    clearanceAboveGround: 60,
    elevDeg: 35,
    tension: 0.42,
    isPulling: false,
    bicoAngle: 0.3,
    kiteVx: 0.8,
    kiteVy: 0.2,
    kiteVz: 1.5,
    windSpeed: 7.2,
    windDirX: 0,
    windDirZ: 1,
    kiteDirFromHandX: 0,
    kiteDirFromHandZ: 1,
    myRightX: -1,
    myRightZ: 0,
    playerDistToKite: 85,
    playerAltDelta: 58,
    obstacleRisk: null,
    lineSnagged: false,
  };

  // 1. High wind gust + high tension -> progressive soltar
  const sGust = createInitialBotCarretilhaState(110);
  const dGust = evaluateBotCarretilhaDecision(sGust, {
    ...baseInput,
    windSpeed: 11.2,
    tension: 0.86,
  });
  assert.equal(dGust.mode, 'soltar');
  assert.equal(dGust.reason, 'vento_forte');
  assert.ok(dGust.stepMultiplier > 1.0);

  // 2. Weak wind + low tension -> progressive recolher
  const sWeak = createInitialBotCarretilhaState(110);
  const dWeak = evaluateBotCarretilhaDecision(sWeak, {
    ...baseInput,
    windSpeed: 4.1,
    tension: 0.08,
  });
  assert.equal(dWeak.mode, 'recolher');
  assert.equal(dWeak.reason, 'vento_fraco');
  assert.ok(dWeak.stepMultiplier > 0.9);

  // 3. Kite far past comfortable range -> recolher back in
  const sFar = createInitialBotCarretilhaState(160);
  const dFar = evaluateBotCarretilhaDecision(sFar, {
    ...baseInput,
    lineLength: 345,
    distToHand: 332,
    horizDistFromBot: 290,
    altAboveBot: 160,
    clearanceAboveGround: 160,
    elevDeg: 29,
  });
  assert.equal(dFar.mode, 'recolher');
  assert.equal(dFar.reason, 'distancia_longe');

  // 4. Exhausted spool stock (0m remaining) -> NEVER command soltar
  const sEmpty = createInitialBotCarretilhaState(350);
  const dEmpty = evaluateBotCarretilhaDecision(sEmpty, {
    ...baseInput,
    lineLength: 350,
    availableStockMeters: 350,
    windSpeed: 12.0,
    tension: 0.94,
    elevDeg: 70,
  });
  assert.notEqual(dEmpty.mode, 'soltar', 'Must never pay out line when spool stock is empty');
  assert.equal(dEmpty.reason, 'estoque_limite');

  // 5. High altitude overhead -> soltar progressively to bring kite down into sweet window
  const sHigh = createInitialBotCarretilhaState(90);
  const dHigh = evaluateBotCarretilhaDecision(sHigh, {
    ...baseInput,
    lineLength: 90,
    distToHand: 85,
    horizDistFromBot: 22,
    altAboveBot: 82,
    elevDeg: 75,
  });
  assert.equal(dHigh.mode, 'soltar');
  assert.equal(dHigh.reason, 'altura_alta');

  // 6. Player standing right below a low-flying bot kite -> climb / adjust away
  const sPlayerNear = createInitialBotCarretilhaState(100);
  const dPlayerNear = evaluateBotCarretilhaDecision(sPlayerNear, {
    ...baseInput,
    playerDistToKite: 9,
    playerAltDelta: 7,
    elevDeg: 32,
  });
  assert.equal(dPlayerNear.suggestClimb, true);
  assert.equal(dPlayerNear.mode, 'soltar');
  assert.equal(dPlayerNear.reason, 'jogador_perto');
});

test('Predictive obstacle lookahead detects power wires, trees, poles, and buildings and steers bot carretilha to avoid them', () => {
  const obsIndex = new WorldObstacleSnagIndex({
    groundHeightFn: flatGround,
    powerWireSpans: [
      { ax: -20, ay: 18, az: 34, mx: 0, my: 16.5, mz: 34, bx: 20, by: 18, bz: 34 },
    ],
    trees: [
      { id: 'tree-test-1', x: 18, z: 58, kind: 'ipe', scale: 1.8, rotationY: 0, baseY: 0 },
    ],
    houses: [
      {
        id: 'house-test-1',
        x: -22,
        z: 52,
        baseY: 0,
        width: 10,
        depth: 10,
        height: 16,
        rotationY: 0,
        wallColor: '#e2e8f0',
        trimColor: '#94a3b8',
        accentColor: '#b45309',
        roofStyle: 'laje',
        stories: 3,
        hasWaterTank: false,
      },
    ],
    poles: [
      { id: 'pole-test-1', x: -16, z: 34, rotationY: 0 },
    ],
  });

  // Kite heading toward power wire at (0, 17, 34)
  const wireRisk = obsIndex.queryBotFlightObstacleRisk(0, 1.4, 0, 0, 18.2, 29, 0, -0.5, 4.5, 2.5);
  assert.equal(wireRisk.hasRisk, true);
  assert.equal(wireRisk.kind, 'power_wire');
  assert.ok(wireRisk.avoidY > 0.3, 'Must push upward away from power wire');

  // Kite heading toward tree canopy
  const treeRisk = obsIndex.queryBotFlightObstacleRisk(0, 1.4, 0, 18, 12, 50, 0, 0, 5.0, 2.5);
  assert.equal(treeRisk.hasRisk, true);
  assert.ok(treeRisk.riskLevel > 0.25);

  // Kite heading toward house roof
  const houseRisk = obsIndex.queryBotFlightObstacleRisk(0, 1.4, 0, -22, 16.5, 43, 0, -0.3, 5.0, 2.5);
  assert.equal(houseRisk.hasRisk, true);
  assert.ok(houseRisk.avoidY > 0.25);

  // Bot carretilha decision must NOT blindly feed out line into obstacle; prefers recolher + climb
  const state = createInitialBotCarretilhaState(100);
  const dec = evaluateBotCarretilhaDecision(state, {
    aiSeed: 3.1,
    elapsedTime: 5,
    dt: 1 / 30,
    isPipao: true,
    isLatão: false,
    inCanavialZone: false,
    inCruzo: false,
    inActiveDuel: false,
    lineLength: 55,
    availableStockMeters: 300,
    distToHand: 52,
    horizDistFromBot: 45,
    altAboveBot: 17,
    clearanceAboveGround: 17,
    elevDeg: 21,
    tension: 0.45,
    isPulling: false,
    bicoAngle: 0.2,
    kiteVx: 0,
    kiteVy: -0.5,
    kiteVz: 4.5,
    windSpeed: 7.5,
    windDirX: 0,
    windDirZ: 1,
    kiteDirFromHandX: 0,
    kiteDirFromHandZ: 1,
    myRightX: -1,
    myRightZ: 0,
    playerDistToKite: 45,
    playerAltDelta: 15,
    obstacleRisk: wireRisk,
    lineSnagged: false,
  });
  assert.equal(dec.mode, 'recolher');
  assert.equal(dec.reason, 'obstaculo_evitar');
  assert.equal(dec.suggestClimb, true);

  // Clear sky high above obstacles returns hasRisk = false
  const clearRisk = obsIndex.queryBotFlightObstacleRisk(0, 1.4, 0, 0, 75, 110, 0, 0.2, 2.0, 2.5);
  assert.equal(clearRisk.hasRisk, false);
  assert.equal(clearRisk.riskLevel, 0);
});

test('Multiple pipão bots flying simultaneously release & reel in progressively, stay moving naturally, vary behavior, and never exceed 2000m stock (even after cut)', () => {
  const rng = makeSeededRng(42026);
  const placements = [
    createBotFromPreset('pipao_latao', -45, 40, 0),
    createBotFromPreset('pipao_latao', -10, 40, 0),
    createBotFromPreset('pipao_latao', 25, 40, 0),
    createBotFromPreset('aleatorio', 60, 40, 0),
  ];
  // Force all 4 to large pipões with exact 2000m spool stock
  const bots = createBotSimsFromPlacements(placements, rng);
  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    b.modelId = 'tradicional';
    b.kiteScale = 2.4 + (i % 3) * 0.2;
    b.lineStockMeters = 2000;
    b.initialLineStockMeters = 2000;
    b.maxLineLength = 2000;
    b.kite.maxLineLength = 2000;
    b.launchDelay = 0;
  }

  // Test bots starting in varied situations: short, mid, distant, and near-player
  const obsIndex = new WorldObstacleSnagIndex({
    groundHeightFn: flatGround,
    powerWireSpans: [
      { ax: -60, ay: 16, az: 72, mx: 0, my: 14.5, mz: 72, bx: 60, by: 16, bz: 72 },
    ],
    trees: [
      { id: 'tree-sim-1', x: -30, z: 95, kind: 'ipe', scale: 1.6, rotationY: 0, baseY: 0 },
      { id: 'tree-sim-2', x: 35, z: 105, kind: 'mango', scale: 1.8, rotationY: 0.7, baseY: 0 },
    ],
  });

  const stats = bots.map(() => ({
    minLen: Infinity,
    maxLen: 0,
    sawSoltar: false,
    sawRecolher: false,
    maxStepDist: 0,
    movedTicks: 0,
    minTension: 1,
    maxTension: 0,
    sawPlayerAwareness: false,
  }));

  const dt = 1 / 30;
  let elapsed = 0;
  const playerPos = { x: 0, y: 0, z: 85 };

  // Pre-launch all 4 into flying state cleanly at distinct initial distances
  for (let tick = 0; tick < 80; tick++) {
    elapsed += dt;
    for (const b of bots) {
      stepBotSim(b, elapsed, dt, false, surfaceHeightAt, [], rng, {
        opponents: [],
        playerPos,
        obstacleIndex: obsIndex,
      });
    }
  }
  const initLens = [48, 92, 340, 140];
  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    if (b.kite.mode === 'flying') {
      b.kite.lineLength = initLens[i];
      b.kite.targetLineLength = initLens[i];
      b.desiredLineLength = initLens[i];
      // Position bot 2 far out so it has to evaluate & reel back in
      if (i === 2) {
        b.kite.x = b.player.x;
        b.kite.y = b.player.y + 140;
        b.kite.z = b.player.z + 295;
        if (b.lataoPhase) {
          b.lataoPhase = 'relogio_combate';
          b.lataoPlannedLineLength = 150;
          b.lataoRelogioTargetLen = 120;
        }
      }
    }
  }

  for (let tick = 0; tick < 1200; tick++) {
    elapsed += dt;
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      const prevX = b.kite.x;
      const prevY = b.kite.y;
      const prevZ = b.kite.z;
      const wasFlying = b.kite.mode === 'flying';

      stepBotSim(b, elapsed, dt, false, surfaceHeightAt, [], rng, {
        opponents: [],
        playerPos,
        obstacleIndex: obsIndex,
      });

      const st = stats[i];
      if (b.kite.mode === 'flying') {
        assert.ok(
          b.kite.lineLength <= 2000 + 1e-6,
          `${b.name} exceeded 2000m spool stock (${b.kite.lineLength})`,
        );
        assert.equal(b.lineStockMeters, 2000);
        st.minLen = Math.min(st.minLen, b.kite.lineLength);
        st.maxLen = Math.max(st.maxLen, b.kite.lineLength);
        st.minTension = Math.min(st.minTension, b.kite.tension);
        st.maxTension = Math.max(st.maxTension, b.kite.tension);
        if (b.kite.reelVelocity < -0.35) st.sawSoltar = true;
        if (b.kite.reelVelocity > 0.35) st.sawRecolher = true;
        if (Number.isFinite(b.carretilhaAI?.lastPlayerDistToKite)) {
          st.sawPlayerAwareness = true;
        }
        if (wasFlying) {
          const stepDist = Math.hypot(b.kite.x - prevX, b.kite.y - prevY, b.kite.z - prevZ);
          st.maxStepDist = Math.max(st.maxStepDist, stepDist);
          assert.ok(
            stepDist < 2.5,
            `${b.name} teleported ${stepDist.toFixed(2)}m in one 30Hz tick`,
          );
          if (stepDist > 0.015) st.movedTicks += 1;
        }
      }
    }
  }

  let botsBothModes = 0;
  for (let i = 0; i < bots.length; i++) {
    const st = stats[i];
    assert.equal(st.sawPlayerAwareness, true, `${bots[i].name} must track distance to player`);
    assert.ok(st.maxLen > st.minLen + 12, `${bots[i].name} must vary line length smoothly (min=${st.minLen.toFixed(1)}, max=${st.maxLen.toFixed(1)})`);
    assert.ok(st.movedTicks > 800, `${bots[i].name} kite must stay actively moving while carretilha works`);
    assert.ok(st.maxTension > st.minTension + 0.15, `${bots[i].name} must show physical line tension response`);
    if (st.sawSoltar && st.sawRecolher) botsBothModes += 1;
  }
  assert.ok(
    botsBothModes >= 3,
    `Expected at least 3 of 4 simultaneous pipão bots visibly alternating soltar & recolher, got ${botsBothModes}`,
  );
  // Bot 2 (started far out at 340m with 150m target) must have reeled in substantially
  assert.ok(
    stats[2].minLen < 290,
    `Expected distant bot to reel in substantially from 340m, got minLen=${stats[2].minLen.toFixed(1)}m`,
  );

  // Preserve 2000m stock rule after cut & relaunch
  const cutTarget = bots[0];
  cutTarget.kite.lineLength = 420;
  const cut = severBotKite(cutTarget, 99, 320);
  assert.equal(cut.trailingLineMeters, 320);
  assert.equal(cutTarget.lineStockMeters, 2000);
  assert.equal(cutTarget.maxLineLength, 2000);
  assert.equal(cutTarget.kite.maxLineLength, 2000);

  cutTarget.cutCooldown = 0.01;
  stepBotSim(cutTarget, elapsed + 0.05, dt, false, surfaceHeightAt, [], rng, {
    opponents: [],
    playerPos,
    obstacleIndex: obsIndex,
  });
  assert.equal(cutTarget.lineStockMeters, 2000);
  assert.equal(cutTarget.maxLineLength, 2000);

  // Verify initial default bots also initialize carretilhaAI cleanly
  const defaultBots = createInitialBotSims(makeSeededRng(77));
  assert.ok(defaultBots.every((b) => b.carretilhaAI !== undefined));
});
