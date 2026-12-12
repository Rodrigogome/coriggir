import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BOT_COLOR_LINE_IDS,
  BOT_RABIOLA_PALETTES,
  isPipaoLataoBot,
} from './botKiteRandomizer';
import {
  createBotSimsFromPlacements,
  KiteBotWorldManager,
  pickNextBotKiteSpec,
  severBotKite,
  stepBotSim,
} from './kiteBots';
import { BOT_LINE_THREAD_VISUAL_OPTS, KitePhysicalLine } from './kiteLine';
import { createCutKiteFromPlayerState } from './kiteCruzo';
import { createDefaultCustomization } from './kiteCustomization';
import { getLineTypeSpec } from './kiteLineTypes';
import { createInitialKiteState, evaluateWindFieldAt, launchKite } from './kitePhysics';
import { createBotFromPreset } from './mapEditor';
import { createInitialPlayerState } from './physics';
import { ARENA_PIPAO_BOUNDS, CANAVIAL_BOUNDS } from './pipaoRabioludoLayout';
import { SEDA_CATALOG } from './shopCatalog';
import { resolveTailConfig } from './tailConfig';
import { TailPhysics } from './TailPhysics';
import { buildWireKiteDecorationsLayer } from './wireDecorations';
import { buildDefaultWorldMap, surfaceHeightAt } from './worldLayout';
import { validateWorldMapDocument } from './worldMapData';

function makeSeededRng(seed = 202612): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('default world map has zero auto-spawned bots (manual F10 placement only)', () => {
  const defaultMap = buildDefaultWorldMap();
  assert.equal((defaultMap.bots ?? []).length, 0);
});

test('pipao_latao F10 preset strictly builds personalized large Brazilian Pipão Latão with 50-80m rabiolão and colored line', () => {
  const rng = makeSeededRng(9091);
  const spec = createBotFromPreset('pipao_latao', 12, 2240, 0);
  assert.equal(isPipaoLataoBot(spec), true);
  assert.equal(spec.modelId, 'tradicional');
  assert.equal(spec.randomModel, false);

  const sims = createBotSimsFromPlacements([spec], rng);
  assert.equal(sims.length, 1);
  const bot = sims[0];

  assert.equal(bot.modelId, 'tradicional');
  assert.ok(bot.kiteScale >= 2.55, `Expected large Pipão scale >= 2.55, got ${bot.kiteScale}`);
  assert.ok(
    bot.rabiolaMeters >= 50 && bot.rabiolaMeters <= 80,
    `Expected 50-80m rabiolão, got ${bot.rabiolaMeters}`,
  );
  assert.ok(BOT_COLOR_LINE_IDS.includes(bot.lineId), `Unexpected bot lineId: ${bot.lineId}`);
  assert.ok(bot.rabiolaPalette.length >= 2, 'Expected non-empty rabiola color palette');
  assert.equal(bot.customization.useClassicSilk, false);
  const hasShop = Boolean(
    bot.customization.silkPatternId &&
      SEDA_CATALOG.some((s) => s.id === bot.customization.silkPatternId),
  );
  const hasGeoShapes = bot.customization.shapes.length >= 1;
  assert.ok(
    hasShop || hasGeoShapes,
    `Expected Pipão Latão bot to draw either a SEDA_CATALOG silk or geometric silk shapes`,
  );
  assert.ok(bot.customization.silkBaseColor.startsWith('#'), 'Expected valid silk color on Pipão Latão');
  assert.ok(bot.customization.frame.rodStyle?.finish, 'Expected realistic rod style finish');

  // Even across relaunches, pickNextBotKiteSpec must never downgrade to Raia, Peixinho or Flechinha
  for (let i = 0; i < 12; i++) {
    const nextSpec = pickNextBotKiteSpec(
      bot.name,
      bot.modelId,
      ['raia', 'peixinho', 'flechinha'],
      rng,
      spec,
    );
    assert.equal(nextSpec.modelId, 'tradicional');
    assert.ok(nextSpec.rabiolaMeters >= 50 && nextSpec.rabiolaMeters <= 80);
    assert.ok(nextSpec.kiteScale >= 2.55);
  }
});

test('different Pipão Latão bots roll distinct rabiolão colors, frame variations, silk designs, and line colors', () => {
  const rng = makeSeededRng(7731);
  const placements = Array.from({ length: 12 }, (_, idx) =>
    createBotFromPreset('pipao_latao', -40 + idx * 8, 2240 + idx * 3, 0),
  );
  const sims = createBotSimsFromPlacements(placements, rng);
  const lineIds = new Set(sims.map((b) => b.lineId));
  const rabiolaLengths = new Set(sims.map((b) => b.rabiolaMeters));
  const rabiolaColors = new Set(sims.map((b) => b.rabiolaPalette.join('|')));
  const rodFinishes = new Set(sims.map((b) => b.customization.frame.rodStyle?.finish ?? 'default'));
  const silkColors = new Set(sims.map((b) => b.customization.silkBaseColor));
  const sedaIds = new Set(sims.map((b) => b.customization.silkPatternId).filter(Boolean));
  const geoShapeKeys = new Set(
    sims
      .filter((b) => b.customization.shapes.length >= 1)
      .map((b) => b.customization.shapes.map((s) => s.kind).join('+')),
  );
  const patternedSims = sims.filter(
    (b) => b.customization.shapes.length >= 1 || Boolean(b.customization.silkPatternId),
  );

  assert.ok(lineIds.size >= 3, `Expected varied bot line colors, got ${lineIds.size}`);
  assert.ok(rabiolaLengths.size >= 4, `Expected varied 50-80m lengths, got ${rabiolaLengths.size}`);
  assert.ok(rabiolaColors.size >= 4, `Expected varied rabiolão palettes, got ${rabiolaColors.size}`);
  assert.ok(rodFinishes.size >= 3, `Expected varied rod finishes, got ${rodFinishes.size}`);
  assert.ok(silkColors.size >= 4, `Expected varied silk base colors, got ${silkColors.size}`);
  assert.ok(sedaIds.size + geoShapeKeys.size >= 5, `Expected varied silks across Pipão Latão bots, got shop=${sedaIds.size}, geo=${geoShapeKeys.size}`);
  assert.ok(patternedSims.length >= 8, `Expected patterned Pipão Latão silks, got ${patternedSims.length}`);
  assert.ok(BOT_RABIOLA_PALETTES.length >= 5);
});

test('validateWorldMapDocument preserves 50-80m fixedRabiolaMeters, kiteScale, lineId, and rabiolaPalette', () => {
  const doc = buildDefaultWorldMap();
  const botSpec = createBotFromPreset('pipao_latao', 5, 2230, 0);
  botSpec.fixedRabiolaMeters = 74;
  botSpec.kiteScale = 2.74;
  botSpec.lineId = 'linha-chilena';
  botSpec.rabiolaPalette = ['#16a34a', '#f8fafc'];
  doc.bots = [botSpec];

  const validated = validateWorldMapDocument(doc);
  assert.ok(validated && validated.bots && validated.bots.length === 1);
  const saved = validated.bots[0];
  assert.equal(saved.fixedRabiolaMeters, 74);
  assert.equal(saved.kiteScale, 2.74);
  assert.equal(saved.lineId, 'linha-chilena');
  assert.deepEqual(saved.rabiolaPalette, ['#16a34a', '#f8fafc']);
});

test('50-80m rabiolão physics steps cleanly within vertex/segment budgets with zero NaNs', () => {
  for (const meters of [50, 65, 80]) {
    const cfg = resolveTailConfig({
      totalLengthMeters: meters,
      tailLength: meters,
      colorPalette: ['#16a34a', '#f8fafc'],
    });
    assert.ok(Math.abs(cfg.tailLength - meters) < 0.01);
    assert.ok(cfg.cordSegments <= 120, `cordSegments ${cfg.cordSegments} exceeds performance cap`);
    assert.ok(cfg.ribbonCount <= 140, `ribbonCount ${cfg.ribbonCount} exceeds performance cap`);

    const physics = new TailPhysics(cfg);
    physics.resetAt({ x: 0, y: 40, z: 2240 }, { x: 0, y: -0.25, z: 5.5 });
    for (let i = 0; i < 90; i++) {
      physics.step(
        1 / 60,
        {
          tailAnchorWorld: { x: Math.sin(i * 0.05) * 0.6, y: 40, z: 2240 },
          kiteVelocity: { x: 0.4, y: 0.1, z: 0.8 },
          isPulling: i % 30 < 10,
          desbiqueActive: i % 30 >= 10,
          desbiquePulse: 0.25,
          elapsedTime: i * (1 / 60),
        },
        { x: 1.5, y: 0.2, z: 5.8 },
        surfaceHeightAt,
      );
    }
    for (let j = 0; j < physics.spinePos.length; j++) {
      assert.ok(Number.isFinite(physics.spinePos[j]), `Non-finite spine coordinate at ${j}`);
    }
  }

  const playerLine = new KitePhysicalLine();
  const botLine = new KitePhysicalLine(26, { color: 0x22c55e, ...BOT_LINE_THREAD_VISUAL_OPTS });
  assert.ok(
    botLine.material.uniforms.uFarAlpha.value <= playerLine.material.uniforms.uFarAlpha.value &&
      botLine.material.uniforms.uFarAlpha.value >= 0.30,
    'Expected distant bot line alpha to stay coherent with player line and clearly visible at distance',
  );
  playerLine.dispose();
  botLine.dispose();
});

test('Pipão Latão bot launches cleanly and behaves like a skilled pipeiro: discharges line, tilts & carves tenteios, pulls diagonally without locking straight overhead', () => {
  const rng = makeSeededRng(4242);
  const spec = createBotFromPreset('pipao_latao', ARENA_PIPAO_BOUNDS.centerX - 15, ARENA_PIPAO_BOUNDS.centerZ, 0);
  const [bot] = createBotSimsFromPlacements([spec], rng);

  let elapsed = 0;
  let sawFlying = false;
  let minBicoAngle = Infinity;
  let maxBicoAngle = -Infinity;
  let maxAbsBicoAngle = 0;
  let maxAbsAngVel = 0;
  let minLineLen = Infinity;
  let maxLineLen = 0;
  let sawTiltedPull = false;
  let sawDescarregaRelease = false;
  let elevSumDeg = 0;
  let flySamples = 0;

  for (let i = 0; i < 900; i++) {
    const dt = 1 / 30;
    elapsed += dt;
    stepBotSim(bot, elapsed, dt, false, surfaceHeightAt, [], rng);
    if (bot.kite.mode === 'flying') {
      sawFlying = true;
      minBicoAngle = Math.min(minBicoAngle, bot.kite.bicoAngle);
      maxBicoAngle = Math.max(maxBicoAngle, bot.kite.bicoAngle);
      maxAbsBicoAngle = Math.max(maxAbsBicoAngle, Math.abs(bot.kite.bicoAngle));
      maxAbsAngVel = Math.max(maxAbsAngVel, Math.abs(bot.kite.bicoAngVel));
      minLineLen = Math.min(minLineLen, bot.kite.lineLength);
      maxLineLen = Math.max(maxLineLen, bot.kite.lineLength);
      if (bot.kite.isPulling && Math.abs(bot.kite.bicoAngle) > 0.35) {
        sawTiltedPull = true;
      }
      if (!bot.kite.isPulling && bot.kite.desbiqueActive && bot.kite.reelVelocity < -0.5) {
        sawDescarregaRelease = true;
      }
      const horizDist = Math.hypot(bot.kite.x - bot.player.x, bot.kite.z - bot.player.z);
      const elevDeg = (Math.atan2(bot.kite.y - bot.player.y, Math.max(0.1, horizDist)) * 180) / Math.PI;
      elevSumDeg += elevDeg;
      flySamples += 1;
    }
  }

  const avgElevDeg = elevSumDeg / Math.max(1, flySamples);

  assert.equal(sawFlying, true, 'Expected manual Pipão Latão bot to launch and fly');
  assert.ok(
    maxLineLen >= 60 && maxLineLen > minLineLen + 45,
    `Expected bot to discharge line substantially, got min=${minLineLen.toFixed(1)}, max=${maxLineLen.toFixed(1)}`,
  );
  assert.ok(
    minBicoAngle < -0.35 && maxBicoAngle > 0.35,
    `Expected alternating left & right tenteios, got bico range [${minBicoAngle.toFixed(2)}, ${maxBicoAngle.toFixed(2)}]`,
  );
  assert.equal(sawTiltedPull, true, 'Expected strategic diagonal pulls (not straight-up only)');
  assert.equal(sawDescarregaRelease, true, 'Expected genuine slack line discharge (descarregar)');
  assert.ok(
    avgElevDeg >= 20 && avgElevDeg <= 64,
    `Expected natural sky window elevation (20..64 deg, not locked overhead), got ${avgElevDeg.toFixed(1)} deg`,
  );
  assert.ok(
    bot.kite.x > bot.player.x + 20,
    `Expected Pipão Rabioludo wind to carry bot kite East toward Canavial (+X), got kite.x=${bot.kite.x.toFixed(1)} vs bot.x=${bot.player.x.toFixed(1)}`,
  );
  assert.ok(
    maxAbsBicoAngle < Math.PI * 0.72,
    `Expected smooth natural flight without continuous 360° flips, got max bicoAngle=${maxAbsBicoAngle}`,
  );
  assert.ok(
    maxAbsAngVel < 8.5,
    `Expected smooth angular velocity, got maxAbsAngVel=${maxAbsAngVel}`,
  );
});

test('Pipão Rabioludo wind blows East toward Canavial (+X) while Favela/Bairro/Festival preserve N->S (+Z) wind', () => {
  const arenaWind = evaluateWindFieldAt(ARENA_PIPAO_BOUNDS.centerX, ARENA_PIPAO_BOUNDS.centerZ, 1.5);
  const caneWind = evaluateWindFieldAt(CANAVIAL_BOUNDS.minX + 150, CANAVIAL_BOUNDS.minZ + 400, 1.5);
  const bairroWind = evaluateWindFieldAt(0, 60, 1.5);
  const festivalWind = evaluateWindFieldAt(0, 2240, 1.5);

  assert.ok(arenaWind.windX > 5.0, `Expected Arena windX > 5.0 (+X toward Canavial), got ${arenaWind.windX}`);
  assert.ok(caneWind.windX > 5.0, `Expected Canavial windX > 5.0 (+X), got ${caneWind.windX}`);
  assert.ok(bairroWind.windZ > 5.0, `Expected Bairro windZ > 5.0 (+Z), got ${bairroWind.windZ}`);
  assert.ok(festivalWind.windZ > 5.0, `Expected Festival windZ > 5.0 (+Z), got ${festivalWind.windZ}`);
});

test('bots placed across Pipão Rabioludo Arena complete Phase 1 line payout then seek opponents and adjust depth to cross', () => {
  const rng = makeSeededRng(8812);
  const specA = createBotFromPreset('pipao_latao', ARENA_PIPAO_BOUNDS.centerX - 30, ARENA_PIPAO_BOUNDS.centerZ - 45, 0);
  specA.personality = 'agressivo';
  const specB = createBotFromPreset('pipao_latao', ARENA_PIPAO_BOUNDS.centerX - 30, ARENA_PIPAO_BOUNDS.centerZ + 45, 0);
  specB.personality = 'habilidoso';

  const [botA, botB] = createBotSimsFromPlacements([specA, specB], rng);
  let elapsed = 0;
  let sawPhase1 = false;
  let sawPhase2 = false;
  let sawHunterEngage = false;
  for (let i = 0; i < 2400; i++) {
    const dt = 1 / 30;
    elapsed += dt;
    const opps =
      botA.kite.mode === 'flying' && botB.kite.mode === 'flying'
        ? [
            {
              id: botA.id,
              kiteX: botA.kite.x,
              kiteY: botA.kite.y,
              kiteZ: botA.kite.z,
              kiteVx: botA.kite.vx,
              kiteVy: botA.kite.vy,
              kiteVz: botA.kite.vz,
              lineLength: botA.kite.lineLength,
              lineId: botA.lineId,
              isPulling: botA.kite.isPulling,
              tension: botA.kite.tension,
              playerX: botA.player.x,
              playerY: botA.player.y,
              playerZ: botA.player.z,
            },
            {
              id: botB.id,
              kiteX: botB.kite.x,
              kiteY: botB.kite.y,
              kiteZ: botB.kite.z,
              kiteVx: botB.kite.vx,
              kiteVy: botB.kite.vy,
              kiteVz: botB.kite.vz,
              lineLength: botB.kite.lineLength,
              lineId: botB.lineId,
              isPulling: botB.kite.isPulling,
              tension: botB.kite.tension,
              playerX: botB.player.x,
              playerY: botB.player.y,
              playerZ: botB.player.z,
            },
          ]
        : [];
    stepBotSim(botA, elapsed, dt, false, surfaceHeightAt, [], rng, { opponents: opps });
    stepBotSim(botB, elapsed, dt, false, surfaceHeightAt, [], rng, { opponents: opps });
    if (botA.lataoPhase === 'soltar_linha') sawPhase1 = true;
    if (botA.lataoPhase === 'relogio_combate') sawPhase2 = true;
    if (
      botA.lataoPhase === 'relogio_combate' &&
      (botA.aiMode === 'hunting_cruzo' || botA.aiMode === 'attacking_cruzo') &&
      botA.aiTargetId === botB.id
    ) {
      sawHunterEngage = true;
    }
  }
  assert.equal(sawPhase1, true, 'Expected Pipão Latão bot to begin in Phase 1 (soltar_linha)');
  assert.equal(sawPhase2, true, 'Expected Pipão Latão bot to transition into Phase 2 (relogio_combate)');
  assert.equal(sawHunterEngage, true, 'Expected Pipão Latão bot to seek opponent across Arena after starting relógio');
});

test('wire decorative rabiolas use delicate ShaderMaterial cords and preserve placements', () => {
  const span = { ax: 0, ay: 8, az: 0, mx: 10, my: 7.5, mz: 0, bx: 20, by: 8, bz: 0 };
  const built = buildWireKiteDecorationsLayer([span], []);
  assert.ok(built.placements.length >= 1);
  let lineCount = 0;
  let shaderThreadCount = 0;
  built.group.traverse((obj) => {
    if ((obj as THREE.Line).isLine) {
      lineCount += 1;
      const mat = (obj as THREE.Line).material as THREE.Material;
      if ((mat as THREE.ShaderMaterial).isShaderMaterial) {
        shaderThreadCount += 1;
      }
    }
  });
  assert.ok(lineCount >= 1);
  assert.equal(shaderThreadCount, lineCount, 'Expected all wire decorative cords to use delicate ShaderMaterial');
  built.dispose();
});

test('severed player and bot kites preserve exact original line color and rabiola palette', () => {
  const rng = makeSeededRng(1357);
  const player = createInitialPlayerState();
  const playerKite = createInitialKiteState(player);
  launchKite(playerKite, player);
  playerKite.lineLength = 42;
  const lineSpec = getLineTypeSpec('linha-chilena'); // green/vivid line color

  const cutPlayer = createCutKiteFromPlayerState({
    playerKite,
    modelId: 'tradicional',
    kiteName: 'Pipão Teste',
    customization: createDefaultCustomization(),
    rabiolaMeters: 25,
    cutParamPlayer: 0.6,
    cutSeq: 1,
    lineId: lineSpec.id,
    lineColorHex: lineSpec.colorHex,
    kiteScale: 2.2,
  });

  assert.equal(cutPlayer.lineId, lineSpec.id);
  assert.equal(cutPlayer.lineColorHex, lineSpec.colorHex);
  assert.equal(cutPlayer.fromPlayer, true);

  const spec = createBotFromPreset('pipao_latao', 0, 2240, 0);
  spec.lineId = 'linha-comum';
  spec.rabiolaPalette = ['#dc2626', '#111827'];
  const [bot] = createBotSimsFromPlacements([spec], rng);
  launchKite(bot.kite, bot.player);

  const cutBot = severBotKite(bot, 2);
  assert.equal(cutBot.lineId, 'linha-comum');
  assert.equal(cutBot.lineColorHex, getLineTypeSpec('linha-comum').colorHex);
  assert.deepEqual(cutBot.rabiolaPalette, ['#dc2626', '#111827']);
  assert.equal(cutBot.kiteScale, bot.kiteScale);
});

test('Bot Pipa Latão-Festival and Bot Pipa Aleatória confront with real physics puxões, tenteios, soltar linha, and aparo', () => {
  const rng = makeSeededRng(4242);
  const specLatao = createBotFromPreset('pipao_latao', 0, 2220, 0);
  const specAleatorio = createBotFromPreset('aleatorio', 24, 2225, 0);
  assert.equal(specLatao.personality, 'agressivo');
  assert.equal(specAleatorio.personality, 'agressivo');

  const [botLatao, botRand] = createBotSimsFromPlacements([specLatao, specAleatorio], rng);
  let sawEngage = false;
  let sawPull = false;
  let sawSpin = false;
  let sawLetOut = false;

  let prevLenL = botLatao.kite.targetLineLength;
  let prevLenR = botRand.kite.targetLineLength;
  let elapsed = 0;

  for (let i = 0; i < 360; i++) {
    const dt = 1 / 30;
    elapsed += dt;
    const prevLX = botLatao.kite.x;
    const prevLY = botLatao.kite.y;
    const prevLZ = botLatao.kite.z;

    const opps =
      botLatao.kite.mode === 'flying' && botRand.kite.mode === 'flying'
        ? [
            {
              id: botLatao.id,
              kiteX: botLatao.kite.x,
              kiteY: botLatao.kite.y,
              kiteZ: botLatao.kite.z,
              kiteVx: botLatao.kite.vx,
              kiteVy: botLatao.kite.vy,
              kiteVz: botLatao.kite.vz,
              lineLength: botLatao.kite.lineLength,
              lineId: botLatao.lineId,
              isPulling: botLatao.kite.isPulling,
              tension: botLatao.kite.tension,
              playerX: botLatao.player.x,
              playerY: botLatao.player.y,
              playerZ: botLatao.player.z,
            },
            {
              id: botRand.id,
              kiteX: botRand.kite.x,
              kiteY: botRand.kite.y,
              kiteZ: botRand.kite.z,
              kiteVx: botRand.kite.vx,
              kiteVy: botRand.kite.vy,
              kiteVz: botRand.kite.vz,
              lineLength: botRand.kite.lineLength,
              lineId: botRand.lineId,
              isPulling: botRand.kite.isPulling,
              tension: botRand.kite.tension,
              playerX: botRand.player.x,
              playerY: botRand.player.y,
              playerZ: botRand.player.z,
            },
          ]
        : [];

    stepBotSim(botLatao, elapsed, dt, false, surfaceHeightAt, [], rng, { opponents: opps });
    stepBotSim(botRand, elapsed, dt, false, surfaceHeightAt, [], rng, { opponents: opps });

    if (botLatao.kite.mode === 'flying' && i > 120) {
      const stepDist = Math.hypot(
        botLatao.kite.x - prevLX,
        botLatao.kite.y - prevLY,
        botLatao.kite.z - prevLZ,
      );
      assert.ok(stepDist < 2.2, `Expected real physics motion without teleportation, got ${stepDist.toFixed(2)}m`);
    }

    if (botLatao.aiMode === 'hunting_cruzo' || botLatao.aiMode === 'attacking_cruzo') sawEngage = true;
    if (botLatao.kite.isPulling || botRand.kite.isPulling) sawPull = true;
    if (botLatao.kite.isSpinning || botRand.kite.isSpinning) sawSpin = true;
    if (
      botLatao.kite.targetLineLength > prevLenL + 0.01 ||
      botRand.kite.targetLineLength > prevLenR + 0.01
    ) {
      sawLetOut = true;
    }
    prevLenL = botLatao.kite.targetLineLength;
    prevLenR = botRand.kite.targetLineLength;
  }

  assert.equal(sawEngage, true, 'Bots must detect each other and engage in combat');
  assert.equal(sawPull, true, 'Bots must execute repeated puxões during confrontation');
  assert.equal(sawSpin, true, 'Bots must execute lateral tenteios during confrontation');
  assert.equal(sawLetOut, true, 'Bots must let out line (soltar linha) during confrontation');

  // Verify Aparo pursuit & reel-in once a severed kite is hooked onto the bot's line
  const lenBeforeHook = botLatao.kite.targetLineLength;
  stepBotSim(botLatao, elapsed + 0.04, 1 / 30, false, surfaceHeightAt, [], rng, {
    opponents: [],
    aparoTargets: [
      {
        cutId: 'voada-hooked',
        botId: botRand.id,
        kiteX: botLatao.kite.x - 4,
        kiteY: botLatao.kite.y - 3,
        kiteZ: botLatao.kite.z - 2,
        vx: 0.5,
        vy: -0.3,
        vz: 0.4,
        hasLanded: false,
        collected: false,
        hookedToPlayer: false,
        hookedToBotId: botLatao.id,
      },
    ],
  });
  assert.equal(botLatao.aiMode, 'hunting_aparo');
  assert.ok(
    botLatao.kite.targetLineLength < lenBeforeHook,
    'Bot must reel in line via real controls when completing an aparo catch',
  );
});

test('Multiple Bot Pipa Latão-Festival execute all 4 phases together in Canavial (soltar linha -> descer -> relógio -> combate contínuo) without altering Bot Pipa Aleatória', () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    const placements = [
      createBotFromPreset('pipao_latao', 792, 2150, 0),
      createBotFromPreset('pipao_latao', 754, 2102, 0),
      createBotFromPreset('pipao_latao', 732, 2138, 0),
      createBotFromPreset('pipao_latao', 760, 2065, 0),
      createBotFromPreset('pipao_latao', 783, 2082, 0),
      createBotFromPreset('pipao_latao', 803, 2034, 0),
    ];
    const mgr = new KiteBotWorldManager(new THREE.Scene(), 1, false, { manualPlacements: placements });
    const obsPlayer = createInitialPlayerState();
    obsPlayer.x = 760;
    obsPlayer.z = 2080;
    const playerKite = createInitialKiteState(obsPlayer);
    playerKite.mode = 'stowed';

    const perBot = new Map<
      string,
      {
        maxLineLen: number;
        minLineLenAfterPhase2: number;
        maxX: number;
        earlyElevMax: number;
        laterElevMin: number;
        sawPhase1: boolean;
        sawPhase2: boolean;
        sawReelIn: boolean;
        sawCombatMode: boolean;
        minBico: number;
        maxBico: number;
        minTension: number;
        maxTension: number;
      }
    >();
    for (const b of mgr.bots) {
      perBot.set(b.sim.id, {
        maxLineLen: 0,
        minLineLenAfterPhase2: Infinity,
        maxX: -Infinity,
        earlyElevMax: 0,
        laterElevMin: Infinity,
        sawPhase1: false,
        sawPhase2: false,
        sawReelIn: false,
        sawCombatMode: false,
        minBico: 0,
        maxBico: 0,
        minTension: 1,
        maxTension: 0,
      });
    }

    const dt = 1 / 30;
    let elapsed = 0;
    const prevPos = new Map<string, { x: number; y: number; z: number; len: number; wasFlying: boolean }>();

    for (let i = 0; i < 135 * 30; i++) {
      elapsed += dt;
      mgr.update(
        elapsed,
        dt,
        playerKite,
        null,
        'linha-comum',
        false,
        [],
        [],
        { x: obsPlayer.x, y: obsPlayer.y, z: obsPlayer.z },
        false,
        undefined,
        null,
        true,
      );

      for (const b of mgr.bots) {
        const sim = b.sim;
        const k = sim.kite;
        const st = perBot.get(sim.id)!;

        const prev = prevPos.get(sim.id);
        if (k.mode === 'flying' && prev?.wasFlying && k.lineLength > 15 && prev.len > 15) {
          const stepDist = Math.hypot(k.x - prev.x, k.y - prev.y, k.z - prev.z);
          assert.ok(stepDist < 2.2, `Expected real physics without teleportation, got ${stepDist.toFixed(2)}m`);
        }
        prevPos.set(sim.id, { x: k.x, y: k.y, z: k.z, len: k.lineLength, wasFlying: k.mode === 'flying' });

        if (k.mode === 'flying') {
          st.maxLineLen = Math.max(st.maxLineLen, k.lineLength);
          st.maxX = Math.max(st.maxX, k.x);
          st.minBico = Math.min(st.minBico, k.bicoAngle);
          st.maxBico = Math.max(st.maxBico, k.bicoAngle);
          st.minTension = Math.min(st.minTension, k.tension);
          st.maxTension = Math.max(st.maxTension, k.tension);
          const hDist = Math.max(1, Math.hypot(k.x - sim.player.x, k.z - sim.player.z));
          const elevDeg = (Math.atan2(k.y - sim.player.y, hDist) * 180) / Math.PI;
          if (k.lineLength >= 30 && k.lineLength <= 90) {
            st.earlyElevMax = Math.max(st.earlyElevMax, elevDeg);
          }
          if (k.lineLength >= 250) {
            st.laterElevMin = Math.min(st.laterElevMin, elevDeg);
          }
        }
        if (sim.lataoPhase === 'soltar_linha') st.sawPhase1 = true;
        if (sim.lataoPhase === 'relogio_combate') {
          st.sawPhase2 = true;
          st.minLineLenAfterPhase2 = Math.min(st.minLineLenAfterPhase2, k.lineLength);
          if (k.reelVelocity > 0.35) st.sawReelIn = true;
        }
        if (sim.aiMode === 'hunting_cruzo' || sim.aiMode === 'attacking_cruzo') {
          st.sawCombatMode = true;
        }
      }
    }

    let botsReachedCanavialAndPhase2 = 0;
    let botsReeledIn = 0;
    let botsModulatedTension = 0;
    for (const b of mgr.bots) {
      const st = perBot.get(b.sim.id)!;
      const stats = b.sim.combatStats!;
      assert.equal(st.sawPhase1, true, `${b.sim.name} must start in Phase 1`);
      assert.ok(st.maxLineLen >= 450, `${b.sim.name} must let out lots of line progressively, got ${st.maxLineLen}`);
      assert.ok(st.earlyElevMax > st.laterElevMin + 8, `${b.sim.name} must descend gradually while paying out line`);
      assert.ok(stats.puxoes >= 20, `${b.sim.name} must give strong varied pulls, got ${stats.puxoes}`);
      assert.ok(stats.tenteios >= 20, `${b.sim.name} must perform real lateral tenteios, got ${stats.tenteios}`);
      assert.ok(st.minBico < -0.5 && st.maxBico > 0.5, `${b.sim.name} must tilt left & right`);
      if (st.maxX >= CANAVIAL_BOUNDS.minX && st.sawPhase2 && st.sawCombatMode) {
        botsReachedCanavialAndPhase2 += 1;
      }
      if (st.sawReelIn && st.minLineLenAfterPhase2 < st.maxLineLen - 35) {
        botsReeledIn += 1;
      }
      if (st.minTension < 0.2 && st.maxTension > 0.65) {
        botsModulatedTension += 1;
      }
    }

    assert.ok(
      botsReachedCanavialAndPhase2 >= 4,
      `Expected >= 4 Pipão Latão bots flying into Canavial & engaging Phase 2/3 combat, got ${botsReachedCanavialAndPhase2}`,
    );
    assert.ok(botsReeledIn >= 4, `Expected >= 4 bots reeling in via relógio, got ${botsReeledIn}`);
    assert.ok(botsModulatedTension >= 4, `Expected >= 4 bots modulating line tension, got ${botsModulatedTension}`);
    assert.ok(mgr.cutKites.length >= 2, `Expected real cruzo line cuts among Latão bots, got ${mgr.cutKites.length}`);

    // Verify Bot Pipa Aleatória does NOT receive Latão-exclusive strategy state
    const randSpec = createBotFromPreset('aleatorio', 0, 2220, 0);
    const [randBot] = createBotSimsFromPlacements([randSpec], makeSeededRng(101));
    assert.equal(randBot.lataoPhase, undefined);
    stepBotSim(randBot, 1.0, 1 / 30, false, surfaceHeightAt, [], makeSeededRng(101));
    assert.equal(randBot.lataoPhase, undefined);
  } finally {
    console.warn = prevWarn;
  }
});

