import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createCutKiteFromPlayerState,
  getCutKiteFaceNormal,
  getVoadaModelPhysicsProfile,
  rotateLocalToWorld,
  stepCutKiteGlideFall,
  type CutKiteEntityState,
} from './kiteCruzo';
import {
  createDefaultCustomizationForModel,
  FRAME_PRESETS,
  type KiteModelId,
} from './kiteCustomization';
import { createInitialKiteState } from './kitePhysics';
import { createInitialPlayerState } from './physics';
import { KiteRabiola } from './kiteRabiola';
import { createInitialBotSims, severBotKite } from './kiteBots';

const flatGround = () => 0;

function makeCutKiteSample(overrides: Partial<CutKiteEntityState> = {}): CutKiteEntityState {
  const modelId: KiteModelId = overrides.modelId ?? 'tradicional';
  return {
    cutId: `test-voada-${modelId}`,
    botId: 'bot-test',
    botName: 'Teste',
    modelId,
    kiteName: 'Pipa Teste',
    customization: createDefaultCustomizationForModel(modelId),
    rabiolaMeters: 16,
    kiteScale: 2.2,
    x: 0,
    y: 28,
    z: 0,
    vx: 1.4,
    vy: 0.1,
    vz: -1.8,
    yaw: 0.2,
    pitch: 0.55,
    roll: 0.08,
    cutElapsed: 0,
    hasLanded: false,
    collected: false,
    swayPhase: 0.65,
    ageAfterLanding: 0,
    trailingLineMeters: 26,
    cutInitSpeed: 2.3,
    ...overrides,
  };
}

test('Stage 1 - Single cut kite: long trailing line glides gently with up/down heave and smooth side-to-side sway', () => {
  const longLineKite = makeCutKiteSample({
    trailingLineMeters: 30,
    rabiolaMeters: 18,
    roll: 0.04,
    pitch: 0.54,
  });

  const wind = { x: 2.2, y: 0.05, z: -2.8 };
  const wMag = Math.hypot(wind.x, wind.z);
  const perpX = -wind.z / wMag;
  const perpZ = wind.x / wMag;

  let minCrossVel = Infinity;
  let maxCrossVel = -Infinity;
  let minVy = Infinity;
  let maxVy = -Infinity;
  let maxAbsRoll = 0;

  for (let i = 0; i < 240; i++) {
    stepCutKiteGlideFall(longLineKite, wind, 0.04, flatGround, undefined, { emboladaRng: () => 0.99 });
    const crossVel = longLineKite.vx * perpX + longLineKite.vz * perpZ;
    if (longLineKite.cutElapsed > 0.8) {
      minCrossVel = Math.min(minCrossVel, crossVel);
      maxCrossVel = Math.max(maxCrossVel, crossVel);
      minVy = Math.min(minVy, longLineKite.vy);
      maxVy = Math.max(maxVy, longLineKite.vy);
      maxAbsRoll = Math.max(maxAbsRoll, Math.abs(longLineKite.roll));
    }
    assert.ok(Number.isFinite(longLineKite.x) && Number.isFinite(longLineKite.y) && Number.isFinite(longLineKite.z));
  }

  assert.ok(maxCrossVel - minCrossVel > 0.6, `Long-line kite must weave gently side-to-side (span=${(maxCrossVel - minCrossVel).toFixed(2)})`);
  assert.ok(maxVy - minVy > 0.25, `Long-line kite must show natural vertical heave (minVy=${minVy.toFixed(2)}, maxVy=${maxVy.toFixed(2)})`);
  assert.ok((longLineKite.voadaStability ?? 0) > 0.72, `Well-trimmed long-line kite should remain mostly stable (${longLineKite.voadaStability?.toFixed(2)})`);
  assert.ok(maxAbsRoll < 0.75, `Long-line roll should stay graceful (${maxAbsRoll.toFixed(2)} rad)`);
});

test('Stage 1 - Single cut kite: short trailing line exhibits livelier lateral darting, body roll banking, and heading turns', () => {
  const longKite = makeCutKiteSample({ trailingLineMeters: 28, rabiolaMeters: 16 });
  const shortKite = makeCutKiteSample({ trailingLineMeters: 3.5, rabiolaMeters: 16 });
  const wind = { x: 2.6, y: 0.0, z: -2.6 };
  const perpX = -wind.z / Math.hypot(wind.x, wind.z);
  const perpZ = wind.x / Math.hypot(wind.x, wind.z);

  let longCrossSpan = 0;
  let shortCrossSpan = 0;
  let longMinC = Infinity, longMaxC = -Infinity;
  let shortMinC = Infinity, shortMaxC = -Infinity;
  let longMaxRoll = 0;
  let shortMaxRoll = 0;
  let shortYawTravel = 0;
  let prevShortYaw = shortKite.yaw;

  for (let i = 0; i < 180; i++) {
    stepCutKiteGlideFall(longKite, wind, 0.04, flatGround);
    stepCutKiteGlideFall(shortKite, wind, 0.04, flatGround);
    if (i > 20) {
      const lc = longKite.vx * perpX + longKite.vz * perpZ;
      const sc = shortKite.vx * perpX + shortKite.vz * perpZ;
      longMinC = Math.min(longMinC, lc);
      longMaxC = Math.max(longMaxC, lc);
      shortMinC = Math.min(shortMinC, sc);
      shortMaxC = Math.max(shortMaxC, sc);
      longMaxRoll = Math.max(longMaxRoll, Math.abs(longKite.roll));
      shortMaxRoll = Math.max(shortMaxRoll, Math.abs(shortKite.roll));
      shortYawTravel += Math.abs(Math.atan2(Math.sin(shortKite.yaw - prevShortYaw), Math.cos(shortKite.yaw - prevShortYaw)));
    }
    prevShortYaw = shortKite.yaw;
  }
  longCrossSpan = longMaxC - longMinC;
  shortCrossSpan = shortMaxC - shortMinC;

  assert.ok(shortCrossSpan > longCrossSpan * 1.15, `Short-line kite must oscillate laterally stronger than long-line (short=${shortCrossSpan.toFixed(2)}, long=${longCrossSpan.toFixed(2)})`);
  assert.ok(shortMaxRoll > longMaxRoll, `Short-line kite must bank harder than long-line (short=${shortMaxRoll.toFixed(2)}, long=${longMaxRoll.toFixed(2)})`);
  assert.ok(shortYawTravel > 0.6, `Short-line kite must shift heading noticeably during turns (yawTravel=${shortYawTravel.toFixed(2)})`);
});

test('Stage 1 - Single cut kite: destabilized cut loses stability, spins slowly downward, and curls rabiola without clipping', () => {
  const unstableKite = makeCutKiteSample({
    modelId: 'tradicional',
    trailingLineMeters: 2.2,
    rabiolaMeters: 6.5,
    roll: 0.72,
    pitch: 1.08,
    vx: 5.5,
    vy: -0.6,
    vz: 1.8,
    cutInitSpeed: 5.8,
    y: 26,
  });

  const wind = { x: 4.5, y: 0.0, z: -2.0 };
  const rab = new KiteRabiola({ totalLengthMeters: unstableKite.rabiolaMeters });
  rab.resetAt(
    new THREE.Vector3(unstableKite.x, unstableKite.y - 0.66, unstableKite.z),
    new THREE.Vector3(wind.x, -0.25, wind.z),
  );

  let maxEmbolo = 0;
  let yawTravel = 0;
  let prevYaw = unstableKite.yaw;
  let minCoreClearance = Infinity;
  let maxCoreDist = 0;

  for (let i = 0; i < 280 && !unstableKite.hasLanded; i++) {
    const dt = 0.04;
    stepCutKiteGlideFall(unstableKite, wind, dt, flatGround, undefined, { emboladaRng: () => 0.05 });
    yawTravel += Math.abs(Math.atan2(Math.sin(unstableKite.yaw - prevYaw), Math.cos(unstableKite.yaw - prevYaw)));
    prevYaw = unstableKite.yaw;
    maxEmbolo = Math.max(maxEmbolo, unstableKite.voadaEmboloIntensity ?? 0);

    const tailOff = rotateLocalToWorld({ x: 0, y: -0.66, z: 0 }, unstableKite.yaw, unstableKite.pitch, unstableKite.roll);
    const topOff = rotateLocalToWorld({ x: 0, y: 0.66, z: 0 }, unstableKite.yaw, unstableKite.pitch, unstableKite.roll);
    const faceNorm = getCutKiteFaceNormal(unstableKite.yaw, unstableKite.pitch, unstableKite.roll);

    rab.update(
      new THREE.Vector3(unstableKite.x + tailOff.x, unstableKite.y + tailOff.y, unstableKite.z + tailOff.z),
      {
        windX: wind.x,
        windY: wind.y,
        windZ: wind.z,
        kiteVx: unstableKite.vx,
        kiteVy: unstableKite.vy,
        kiteVz: unstableKite.vz,
        kiteBicoAngVel: unstableKite.voadaBicoAngVel ?? 0,
        desbiquePulse: 0.45,
        isPulling: false,
        desbiqueActive: !unstableKite.hasLanded,
        kiteCenterWorld: { x: unstableKite.x, y: unstableKite.y, z: unstableKite.z },
        kiteTopWorld: { x: unstableKite.x + topOff.x, y: unstableKite.y + topOff.y, z: unstableKite.z + topOff.z },
        kiteFaceNormal: faceNorm,
        kiteClearanceRadius: 0.40,
        voadaEmboloIntensity: unstableKite.voadaEmboloIntensity ?? 0,
        voadaSpinDir: unstableKite.voadaSpinDir ?? 1,
      },
      i * dt,
      dt,
      flatGround,
    );

    const spine = rab.getSpinePositions();
    const count = rab.getSpineCount();
    for (let n = 2; n < Math.min(count, 10); n++) {
      const idx = n * 3;
      assert.ok(Number.isFinite(spine[idx]) && Number.isFinite(spine[idx + 1]) && Number.isFinite(spine[idx + 2]));
      const d = Math.hypot(spine[idx] - unstableKite.x, spine[idx + 1] - unstableKite.y, spine[idx + 2] - unstableKite.z);
      minCoreClearance = Math.min(minCoreClearance, d);
      maxCoreDist = Math.max(maxCoreDist, d);
    }
  }

  assert.ok((unstableKite.voadaStability ?? 1) < 0.4, `Destabilized kite must drop stability (got ${unstableKite.voadaStability?.toFixed(2)})`);
  assert.ok(yawTravel > 3.2, `Unstable falling kite must spin noticeably (yawTravel=${yawTravel.toFixed(2)} rad)`);
  assert.ok(maxEmbolo > 0.35, `Unstable tailed kite must engage embolo wrap cue (maxEmbolo=${maxEmbolo.toFixed(2)})`);
  assert.ok(minCoreClearance > 0.24, `Rabiola must not pierce deep inside kite center (minClearance=${minCoreClearance.toFixed(2)}m)`);
  assert.ok(maxCoreDist > 0.6, 'Rabiola must stay physically extended rather than collapsing to a point');
  rab.dispose();
});

test('Stage 2 - All 5 kite models (tradicional, pipão/latão, raia, peixinho, flechinha) have distinct voada aerodynamics and both player and bot cuts work', () => {
  const lataoPreset = FRAME_PRESETS.find((p) => p.id === 'latao_grande')!.frame;
  const lataoCustom = createDefaultCustomizationForModel('tradicional');
  lataoCustom.frame = { ...lataoPreset, spine: { ...lataoPreset.spine }, upper: { ...lataoPreset.upper }, lower: { ...lataoPreset.lower } };

  const pTrad = getVoadaModelPhysicsProfile('tradicional', createDefaultCustomizationForModel('tradicional'), 2.2);
  const pLatao = getVoadaModelPhysicsProfile('tradicional', lataoCustom, 2.95);
  const pRaia = getVoadaModelPhysicsProfile('raia', createDefaultCustomizationForModel('raia'), 2.2);
  const pPeix = getVoadaModelPhysicsProfile('peixinho', createDefaultCustomizationForModel('peixinho'), 2.2);
  const pFlech = getVoadaModelPhysicsProfile('flechinha', createDefaultCustomizationForModel('flechinha'), 2.2);

  assert.equal(pTrad.archetype, 'tradicional');
  assert.equal(pLatao.archetype, 'pipao_latao');
  assert.equal(pRaia.archetype, 'raia');
  assert.equal(pPeix.archetype, 'peixinho');
  assert.equal(pFlech.archetype, 'flechinha');

  assert.ok(pLatao.massInertia > pTrad.massInertia && pTrad.massInertia > pPeix.massInertia);
  assert.ok(pRaia.lateralAgility > pTrad.lateralAgility && pRaia.idealRabiolaMeters === 0);
  assert.ok(pFlech.spinRateScale > pLatao.spinRateScale);

  // Run identical short-line gust simulation across all 5 models and verify each has distinct trajectory & roll/yaw behavior
  const wind = { x: 3.1, y: 0.0, z: -2.1 };
  const models: Array<{ name: string; cut: CutKiteEntityState }> = [
    { name: 'tradicional', cut: makeCutKiteSample({ modelId: 'tradicional', trailingLineMeters: 5.5, rabiolaMeters: 14, y: 24 }) },
    { name: 'pipao_latao', cut: makeCutKiteSample({ modelId: 'tradicional', customization: lataoCustom, kiteScale: 2.95, trailingLineMeters: 5.5, rabiolaMeters: 55, y: 24 }) },
    { name: 'raia', cut: makeCutKiteSample({ modelId: 'raia', trailingLineMeters: 5.5, rabiolaMeters: 0, y: 24 }) },
    { name: 'peixinho', cut: makeCutKiteSample({ modelId: 'peixinho', trailingLineMeters: 5.5, rabiolaMeters: 9, y: 24 }) },
    { name: 'flechinha', cut: makeCutKiteSample({ modelId: 'flechinha', trailingLineMeters: 5.5, rabiolaMeters: 11, y: 24 }) },
  ];

  const metrics: Record<string, { finalX: number; maxRoll: number; yawTravel: number }> = {};
  for (const m of models) {
    let maxRoll = 0;
    let yawTravel = 0;
    let prevYaw = m.cut.yaw;
    for (let i = 0; i < 195 && !m.cut.hasLanded; i++) {
      stepCutKiteGlideFall(m.cut, wind, 0.033, flatGround, undefined, { emboladaRng: () => 0.99 });
      maxRoll = Math.max(maxRoll, Math.abs(m.cut.roll));
      yawTravel += Math.abs(Math.atan2(Math.sin(m.cut.yaw - prevYaw), Math.cos(m.cut.yaw - prevYaw)));
      prevYaw = m.cut.yaw;
    }
    metrics[m.name] = { finalX: m.cut.x, maxRoll, yawTravel };
  }

  assert.ok(metrics.raia.maxRoll > metrics.pipao_latao.maxRoll * 1.25, 'Raia must bank more aggressively than heavy Pipão/Latão');
  assert.ok(metrics.raia.yawTravel > metrics.pipao_latao.yawTravel, 'Raia (no rabiola) must turn/spin more than long-tailed Pipão');
  assert.notEqual(Math.round(metrics.peixinho.finalX * 100), Math.round(metrics.flechinha.finalX * 100));

  // Verify both player-cut and bot-cut helpers integrate smoothly with voada physics
  const player = createInitialPlayerState();
  const pKite = createInitialKiteState(player);
  pKite.mode = 'flying';
  pKite.lineLength = 24;
  pKite.x = 2;
  pKite.y = 18;
  pKite.z = -12;
  pKite.vx = 2.0;
  pKite.vz = -1.5;
  const playerCut = createCutKiteFromPlayerState({
    playerKite: pKite,
    modelId: 'peixinho',
    kiteName: 'Peixinho Azul',
    customization: createDefaultCustomizationForModel('peixinho'),
    rabiolaMeters: 10,
    cutParamPlayer: 0.45,
    cutSeq: 1,
  });
  stepCutKiteGlideFall(playerCut, wind, 0.04, flatGround);
  assert.equal(playerCut.voadaInitialized, true);

  const bot = createInitialBotSims()[0];
  bot.kite.y = 18;
  const botCut = severBotKite(bot, 7);
  stepCutKiteGlideFall(botCut, wind, 0.04, flatGround);
  assert.equal(botCut.voadaInitialized, true);
});

test('Natural physical variation: wind, cut speed, trailing line, tilt, and rabiola produce distinct realistic trajectories', () => {
  const calmWellTrimmed = makeCutKiteSample({
    trailingLineMeters: 30,
    rabiolaMeters: 20,
    roll: 0.05,
    pitch: 0.52,
    cutInitSpeed: 1.5,
    y: 22,
  });
  const gustyTiltedShort = makeCutKiteSample({
    trailingLineMeters: 2.5,
    rabiolaMeters: 5,
    roll: 0.68,
    pitch: 1.05,
    vx: 6.2,
    vz: 2.4,
    cutInitSpeed: 6.7,
    y: 22,
  });

  const mildWind = { x: 2.0, y: 0.05, z: -1.8 };
  const strongWind = { x: 5.2, y: -0.05, z: 3.1 };

  for (let i = 0; i < 245; i++) {
    stepCutKiteGlideFall(calmWellTrimmed, mildWind, 0.033, flatGround, undefined, { emboladaRng: () => 0.99 });
    stepCutKiteGlideFall(gustyTiltedShort, strongWind, 0.033, flatGround, undefined, { emboladaRng: () => 0.05 });
  }

  // Calm well-trimmed kite stays higher longer and drifts in mildWind (-Z)
  assert.ok(calmWellTrimmed.y > gustyTiltedShort.y + 1.5, `Well-trimmed long-line kite should stay aloft longer (${calmWellTrimmed.y.toFixed(2)} vs ${gustyTiltedShort.y.toFixed(2)})`);
  assert.ok(calmWellTrimmed.z < 0 && gustyTiltedShort.z > 0, 'Wind direction must physically govern drift direction');
  assert.ok((calmWellTrimmed.voadaStability ?? 0) > (gustyTiltedShort.voadaStability ?? 1) + 0.35);
});
