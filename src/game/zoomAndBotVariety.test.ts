import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_CAMERA_FOV_DEG,
  computeZoomSensitivityMultiplier,
  createInitialCameraZoomState,
  MAX_CAMERA_ZOOM,
  MIN_CAMERA_ZOOM,
  nudgeCameraZoom,
  stepCameraZoom,
  zoomMultiplierToFovDeg,
  zoomMultiplierToNormalizedLevel,
} from './cameraZoom';
import { createInitialRigState, stepFirstPersonRigState } from './firstPersonRig';
import {
  BOT_SILK_PALETTES,
  BOT_SILK_PATTERNS,
  generateBotKiteBundle,
} from './botKiteRandomizer';
import { buildBrazilianKite, VARIANT_KITE_SPECS, variantHalfWidthAtY } from './kiteModel';
import { createBotSimsFromPlacements, pickNextBotKiteSpec } from './kiteBots';
import { createBotFromPreset } from './mapEditor';
import { SEDA_CATALOG } from './shopCatalog';
import { cloneWorldMapDocument, validateWorldMapDocument } from './worldMapData';
import type { BotPlacementSpec, WorldMapDocument } from './types';

function makeSeededRng(seed = 12345): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('Q/X zoom smoothly increases up to 20x max, decreases back to 1x min, and computes optical FOV', () => {
  assert.equal(MAX_CAMERA_ZOOM, 20.0);
  const z = createInitialCameraZoomState();
  assert.equal(z.currentZoom, MIN_CAMERA_ZOOM);
  assert.equal(z.targetZoom, MIN_CAMERA_ZOOM);
  assert.ok(Math.abs(zoomMultiplierToFovDeg(1.0) - BASE_CAMERA_FOV_DEG) < 1e-5);

  // Hold Q for 0.4s -> smoothly climbs without an instant snap
  for (let i = 0; i < 12; i++) {
    stepCameraZoom(z, { zoomInHeld: true, zoomOutHeld: false }, 1 / 30);
  }
  assert.ok(z.currentZoom > 1.2 && z.currentZoom < 2.2, `Expected smooth intermediate zoom, got ${z.currentZoom}`);

  // Hold Q long enough -> saturates strictly at MAX_CAMERA_ZOOM (20x), never exceeds 20x
  for (let i = 0; i < 180; i++) {
    stepCameraZoom(z, { zoomInHeld: true, zoomOutHeld: false }, 1 / 30);
  }
  assert.equal(z.targetZoom, MAX_CAMERA_ZOOM);
  assert.equal(z.currentZoom, MAX_CAMERA_ZOOM);
  const fov20x = zoomMultiplierToFovDeg(z.currentZoom);
  assert.ok(fov20x > 3.8 && fov20x < 4.5, `Expected ~4.16 deg FOV at 20x zoom, got ${fov20x}`);
  assert.ok(Math.abs(computeZoomSensitivityMultiplier(20.0) - 1 / 20) < 1e-6);

  // Tap X -> starts returning smoothly, and holding X returns strictly to 1x min
  nudgeCameraZoom(z, -0.14);
  stepCameraZoom(z, { zoomInHeld: false, zoomOutHeld: true }, 0.35);
  assert.ok(z.currentZoom < 19.8 && z.currentZoom > 5.0, `Expected gradual zoom out, got ${z.currentZoom}`);

  for (let i = 0; i < 180; i++) {
    stepCameraZoom(z, { zoomInHeld: false, zoomOutHeld: true }, 1 / 30);
  }
  assert.equal(z.targetZoom, MIN_CAMERA_ZOOM);
  assert.equal(z.currentZoom, MIN_CAMERA_ZOOM);
  assert.equal(zoomMultiplierToNormalizedLevel(1.0), 0);
  assert.equal(zoomMultiplierToNormalizedLevel(4.5), 1);
  assert.equal(zoomMultiplierToNormalizedLevel(20.0), 1);
});

test('FirstPersonRig smoothly lowers hands proportional to continuous zoomLevel (1x..20x)', () => {
  const rig = createInitialRigState();
  for (let i = 0; i < 20; i++) {
    stepFirstPersonRigState(rig, {
      playerYaw: 0,
      playerPitch: 0.35,
      walkDistance: 0,
      isGrounded: true,
      isSprinting: false,
      kiteMode: 'flying',
      isPulling: false,
      desbiqueActive: false,
      desbiquePulse: 0,
      tension: 0.3,
      reelVelocity: 0,
      letOutSlack: 0,
      windingPhase: 0,
      windingSpeed: 0,
      isZooming: true,
      zoomLevel: 0.5, // ~2.1x intermediate zoom
      elapsedTime: i * 0.03,
      dt: 0.03,
    });
  }
  assert.ok(rig.zoomFactor > 0.42 && rig.zoomFactor < 0.58, `Expected ~0.5 zoomFactor, got ${rig.zoomFactor}`);
  assert.ok(rig.zoomDropY < -0.15 && rig.zoomDropY > -0.40);
});

test('Bot kite generator creates genuinely varied patterns, solid silks, palettes, modified rods, and unique signatures', () => {
  const rng = makeSeededRng(2026);
  const specs: BotPlacementSpec[] = [];
  for (let i = 0; i < 12; i++) {
    const presetKey = i % 4 === 0 ? 'aleatorio' : i % 4 === 1 ? 'biel' : i % 4 === 2 ? 'zequinha' : 'juninho';
    const b = createBotFromPreset(presetKey, i * 10, -20 - i * 8, 2, 0);
    b.id = `bot-var-${i}`;
    b.name = `Pipeiro ${i + 1}`;
    specs.push(b);
  }

  const sims = createBotSimsFromPlacements(specs, rng);
  assert.equal(sims.length, 12);

  const uniqueVisualSigs = new Set(
    sims.map((s) => {
      const shapesSig = s.customization.shapes.map((sh) => `${sh.kind}:${sh.color}`).join(',');
      const rodSig = `${s.customization.frame.rodStyle?.finish ?? 'def'}:${s.customization.frame.spine.thicknessMm}`;
      return `${s.modelId}|${s.customization.silkPatternId ?? 'none'}|${s.customization.silkBaseColor}|${shapesSig}|${rodSig}`;
    }),
  );
  assert.equal(uniqueVisualSigs.size, 12, 'Every bot should receive a genuinely distinct customization & rod combo');

  const uniqueFinishes = new Set(sims.map((s) => s.customization.frame.rodStyle?.finish));
  assert.ok(uniqueFinishes.size >= 3, `Expected varied rod finishes across bots, got ${uniqueFinishes.size}`);

  const uniqueShapeKinds = new Set(sims.flatMap((s) => s.customization.shapes.map((sh) => sh.kind)));
  const uniqueShopSedas = new Set(sims.map((s) => s.customization.silkPatternId).filter(Boolean));
  assert.ok(
    uniqueShapeKinds.size >= 5 || uniqueShopSedas.size >= 6,
    `Expected rich silk pattern/seda variety, got shapes=${uniqueShapeKinds.size}, sedas=${uniqueShopSedas.size}`,
  );

  const shopIds = new Set(SEDA_CATALOG.map((sc) => sc.id));
  for (const s of sims) {
    assert.equal(s.customization.useClassicSilk, false);
    const isPipao = s.modelId === 'tradicional' && s.kiteScale >= 2.55;
    if (isPipao) {
      const hasShop = Boolean(s.customization.silkPatternId && shopIds.has(s.customization.silkPatternId));
      const hasGeo = s.customization.shapes.length >= 1;
      assert.ok(hasShop || hasGeo, 'Expected Pipão bot to have shop seda or geometric silk shapes');
    } else {
      assert.equal(s.customization.silkPatternId ?? null, null);
    }
    if (s.placementSpec?.presetKey !== 'aleatorio') {
      assert.equal(s.modelId, 'tradicional');
      assert.ok(s.kiteScale >= 2.55, `Expected large combat pipão scale >= 2.55, got ${s.kiteScale}`);
      assert.ok(s.rabiolaMeters >= 44, `Expected long rabiolão >= 44m, got ${s.rabiolaMeters}`);
      assert.ok(
        s.customization.frame.bicoSizeCm <= 14.0,
        `Expected small pointed bico <= 14cm, got ${s.customization.frame.bicoSizeCm}`,
      );
    }
  }
});

test('Modified rods keep all vertices strictly behind silk (-Z) and flex cleanly across all kite models', () => {
  const rng = makeSeededRng(991);
  const scale = 2.2;
  for (const modelId of ['tradicional', 'peixinho', 'raia', 'flechinha'] as const) {
    for (const finish of ['bambu_tostado', 'fibra_preta', 'fibra_colorida', 'envernizada'] as const) {
      const bundle = generateBotKiteBundle({
        forcedModelId: modelId,
        spec: { randomRods: false, fixedRodFinish: finish, randomPattern: true, randomColors: true },
        rng,
      });
      bundle.customization.frame.spine.thicknessMm = 3.4;
      bundle.customization.frame.upper.thicknessMm = 2.8;
      bundle.customization.frame.upper.curvature = 0.045;

      const kite = buildBrazilianKite({ scale, customization: bundle.customization });
      assert.ok(kite.stickMeshes.length >= 2);

      if (modelId !== 'tradicional') {
        const spec = VARIANT_KITE_SPECS[modelId];
        for (const stick of kite.stickMeshes) {
          const pos = stick.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const vx = pos.getX(i);
            const vy = pos.getY(i);
            const vz = pos.getZ(i);
            const yNorm = vy / scale;
            const hw = Math.max(0.005, variantHalfWidthAtY(modelId, yNorm));
            const s = Math.min(1, Math.abs(vx / scale) / hw);
            const vFrac = Math.max(0, Math.min(1, (yNorm - spec.yBot) / (spec.yTop - spec.yBot)));
            const zPaperAtVertex = -spec.bowDepth * Math.sin(vFrac * Math.PI) * s * s * scale;
            assert.ok(
              vz < zPaperAtVertex - 0.0005,
              `${modelId} (${finish}) stick ${stick.name} poked forward: z=${vz} vs paper=${zPaperAtVertex}`,
            );
          }
        }
      }

      // Wing flex updates smoothly without errors
      kite.setWingFlex(0.75);
      kite.dispose();
    }
  }
});

test('F10 BotPlacementSpec randomizer flags and fixed overrides survive validateWorldMapDocument & cloneWorldMapDocument', () => {
  const bot = createBotFromPreset('aleatorio', 25, -40, 2, 0.5);
  bot.randomModel = true;
  bot.randomCustomization = false;
  bot.randomPattern = false;
  bot.randomColors = false;
  bot.randomRods = false;
  bot.randomRabiola = false;
  bot.fixedPatternId = BOT_SILK_PATTERNS[3].id;
  bot.fixedPaletteId = BOT_SILK_PALETTES[4].id;
  bot.fixedRodFinish = 'fibra_preta';
  bot.fixedRabiolaMeters = 14;

  const doc: WorldMapDocument = {
    version: 1,
    savedAt: new Date().toISOString(),
    houses: [],
    trees: [],
    poles: [],
    wireLinks: [],
    asphaltRoads: [],
    dirtRoads: [],
    sidewalks: [],
    walls: [],
    props: [],
    terrainMods: [],
    bots: [bot],
    xepeiros: [],
  };

  const validated = validateWorldMapDocument(JSON.parse(JSON.stringify(doc)));
  assert.ok(validated);
  const vBot = validated.bots?.[0];
  assert.ok(vBot);
  assert.equal(vBot.randomModel, true);
  assert.equal(vBot.randomCustomization, false);
  assert.equal(vBot.randomPattern, false);
  assert.equal(vBot.randomColors, false);
  assert.equal(vBot.randomRods, false);
  assert.equal(vBot.randomRabiola, false);
  assert.equal(vBot.fixedPatternId, BOT_SILK_PATTERNS[3].id);
  assert.equal(vBot.fixedPaletteId, BOT_SILK_PALETTES[4].id);
  assert.equal(vBot.fixedRodFinish, 'fibra_preta');
  assert.equal(vBot.fixedRabiolaMeters, 14);

  const cloned = cloneWorldMapDocument(validated);
  assert.equal(cloned.bots?.[0].fixedRodFinish, 'fibra_preta');

  // Relaunch respects randomModel=false vs randomModel=true
  const fixedModelBot = { ...vBot, randomModel: false, modelId: 'peixinho' as const };
  const relaunchedFixed = pickNextBotKiteSpec('Tester', 'peixinho', [], makeSeededRng(77), fixedModelBot);
  assert.equal(relaunchedFixed.modelId, 'peixinho');

  const randomModelBot = { ...vBot, randomModel: true };
  const relaunchedRandom = pickNextBotKiteSpec('Tester', 'peixinho', [], makeSeededRng(77), randomModelBot);
  assert.notEqual(relaunchedRandom.modelId, 'peixinho');
});
