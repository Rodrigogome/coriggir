import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BOT_KITE_CATEGORIES,
  BOT_SILK_PALETTES,
  BOT_SILK_PATTERNS,
  BOT_SOLID_SILK_PATTERN_ID,
  generateBotKiteBundle,
  getAvailableBotSilkPatterns,
  type BotKiteCategory,
} from './botKiteRandomizer';
import {
  createBotSimsFromPlacements,
  pickNextBotKiteSpec,
  stepBotSim,
} from './kiteBots';
import { kiteHasRabiola } from './kiteInventory';
import {
  getPersonalizarSilkColors,
  PERSONALIZAR_EXTRA_SILK_COLORS,
  PERSONALIZAR_QUICK_COLORS,
  SHAPE_LABELS,
} from './kiteCustomization';
import { buildBrazilianKite, VARIANT_KITE_SPECS, variantHalfWidthAtY } from './kiteModel';
import { buildKiteThumbnailSvg } from './kiteThumbnail';
import { createBotFromPreset } from './mapEditor';
import { SEDA_CATALOG } from './shopCatalog';
import { surfaceHeightAt } from './worldLayout';

function makeSeededRng(seed = 8080): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('Multiple simultaneous bots receive diverse reference patterns, solid silks, colors, and all 7 kite categories', () => {
  const rng = makeSeededRng(20261208);
  const placements = Array.from({ length: 42 }, (_, idx) => {
    const bot = createBotFromPreset('aleatorio', -80 + idx * 6, 40 + (idx % 5) * 12, 0);
    bot.id = `bot-mix-${idx}`;
    bot.name = `PipeiroMix${idx + 1}`;
    return bot;
  });

  const sims = createBotSimsFromPlacements(placements, rng);
  assert.equal(sims.length, 42);

  const seenModels = new Set(sims.map((s) => s.modelId));
  assert.equal(seenModels.has('tradicional'), true, 'Expected Pipa tradicional / Pipão');
  assert.equal(seenModels.has('raia'), true, 'Expected Raia Verde');
  assert.equal(seenModels.has('raia_azul'), true, 'Expected Raia Azul');
  assert.equal(seenModels.has('raia_veloster'), true, 'Expected Raia Veloster');
  assert.equal(seenModels.has('flechinha'), true, 'Expected Flechinha');
  assert.equal(seenModels.has('peixinho'), true, 'Expected Peixinho');

  // Verify both Pipa Tradicional (normal scale) AND Pipão (large scale >= 2.55) appear
  const tradBots = sims.filter((s) => s.modelId === 'tradicional');
  assert.ok(tradBots.some((s) => s.kiteScale < 2.5), 'Expected Pipa Tradicional scale bots');
  assert.ok(tradBots.some((s) => s.kiteScale >= 2.55), 'Expected Pipão combat scale bots');

  // Verify both solid single-color sedas AND patterned sedas appear simultaneously
  const solidBots = sims.filter((s) => s.customization.shapes.length === 0);
  const patternedBots = sims.filter((s) => s.customization.shapes.length > 0);
  assert.ok(solidBots.length >= 2, `Expected solid single-color bot silks, got ${solidBots.length}`);
  assert.ok(patternedBots.length >= 15, `Expected many patterned bot silks, got ${patternedBots.length}`);

  const baseColors = new Set(sims.map((s) => s.customization.silkBaseColor.toLowerCase()));
  assert.ok(baseColors.size >= 8, `Expected wide base color diversity, got ${baseColors.size}`);

  const shapeKinds = new Set(patternedBots.flatMap((s) => s.customization.shapes.map((sh) => sh.kind)));
  assert.ok(shapeKinds.size >= 10, `Expected rich variety of reference geometric kinds, got ${shapeKinds.size}`);

  const shopSedaIds = new Set(SEDA_CATALOG.map((sc) => sc.id));
  const pipaoBots = sims.filter((s) => s.modelId === 'tradicional' && s.kiteScale >= 2.55);
  const nonPipaoBots = sims.filter((s) => !(s.modelId === 'tradicional' && s.kiteScale >= 2.55));
  assert.ok(pipaoBots.length >= 2, 'Expected pipao combat scale bots');
  for (const s of pipaoBots) {
    assert.equal(s.customization.useClassicSilk, false);
    const hasShop = Boolean(s.customization.silkPatternId && shopSedaIds.has(s.customization.silkPatternId));
    const hasGeometric = s.customization.shapes.length >= 1;
    assert.ok(hasShop || hasGeometric, `Expected pipao bot ${s.name} to use either a shop seda or a geometric pattern`);
    assert.ok(s.rabiolaMeters > 0, `${s.modelId} bot must carry a proportional rabiola`);
  }

  for (const s of nonPipaoBots) {
    assert.equal(s.customization.useClassicSilk, false);
    assert.equal(s.customization.silkPatternId ?? null, null);
    if (!kiteHasRabiola(s.modelId)) {
      assert.equal(s.rabiolaMeters, 0, `${s.modelId} bot must never carry a rabiola`);
    } else {
      assert.ok(s.rabiolaMeters > 0, `${s.modelId} bot must carry a proportional rabiola`);
    }
  }
});

test('Solid single-color sedas (Seda Lisa) work cleanly across all 5 kite categories with varied Personalizar colors', () => {
  const rng = makeSeededRng(5512);
  const solidPaletteColors = new Set<string>();

  for (const category of ALL_BOT_KITE_CATEGORIES) {
    const pickedForCat = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const bundle = generateBotKiteBundle({
        forcedCategory: category,
        spec: {
          randomModel: false,
          randomPattern: false,
          fixedPatternId: BOT_SOLID_SILK_PATTERN_ID,
          randomColors: true,
        },
        rng,
      });

      assert.equal(bundle.isSolidSilk, true);
      assert.equal(bundle.patternId, BOT_SOLID_SILK_PATTERN_ID);
      assert.equal(bundle.customization.useClassicSilk, false);
      assert.equal(bundle.customization.silkPatternId ?? null, null);
      assert.equal(
        bundle.customization.shapes.length,
        0,
        `Solid silk on ${category} must have zero shapes/stripes/drawings`,
      );
      pickedForCat.add(bundle.customization.silkBaseColor.toLowerCase());
      solidPaletteColors.add(bundle.customization.silkBaseColor.toLowerCase());

      // Verify 3D build & SVG thumbnail build cleanly
      const kite3d = buildBrazilianKite({
        scale: bundle.kiteScale,
        customization: bundle.customization,
      });
      assert.equal(kite3d.silkMesh.visible, true);
      const uvAttr = kite3d.silkMesh.geometry.attributes.uv;
      assert.ok(uvAttr.count > 50);
      for (let u = 0; u < uvAttr.count; u++) {
        const uvx = uvAttr.getX(u);
        const uvy = uvAttr.getY(u);
        assert.ok(uvx >= -1e-4 && uvx <= 1 + 1e-4 && uvy >= -1e-4 && uvy <= 1 + 1e-4);
      }
      kite3d.dispose();

      const svg = buildKiteThumbnailSvg(bundle.modelId, bundle.customization, `solid_${category}_${i}`);
      assert.ok(svg.includes(bundle.customization.silkBaseColor), 'SVG thumbnail must use solid silk color');
    }
    assert.ok(
      pickedForCat.size >= 3,
      `Expected multiple random solid colors on ${category}, got ${pickedForCat.size}`,
    );
  }

  assert.ok(solidPaletteColors.size >= 8, `Expected broad Personalizar solid colors, got ${solidPaletteColors.size}`);
});

test('All reference silk patterns fit 3D geometry & SVG thumbnails cleanly across all kite categories without stick poke-through', () => {
  const categories: BotKiteCategory[] = [
    'tradicional',
    'pipao',
    'raia',
    'raia_azul',
    'raia_veloster',
    'flechinha',
    'peixinho',
  ];
  const patterns = getAvailableBotSilkPatterns();

  // Confirm reference pattern styles are present
  const expectedIds = [
    'cruz_x_diamante',
    'cruz_x',
    'cruz_malta',
    'raios_duplos',
    'raios_triplos',
    'raios_zigzag',
    'xadrez_total',
    'xadrez_cruz',
    'bloco_t',
    'bloco_h',
    'quatro_quadrantes',
    'quadrados_concentricos',
    'losangos_concentricos',
    'grade_triangulos',
    'listras_horizontais',
    'listras_verticais',
    'listras_finas',
    'faixas_diagonais',
    'corte_v_duplo',
    'corte_y',
    'estrela_seis',
    'estrela_cruz',
    'sol_nascente',
    'catavento_leque',
    'leque_vertical',
    'cantos_superiores',
    'corte_diamante_x',
    'chamas_tribais',
    'meio_a_meio_vertical',
    'circulos_concentricos',
    'zig_zag_duplo',
    'rosa_dos_ventos',
    'arlequim_losangos',
    'corte_raio_z',
    'asas_diamante_central',
    'leque_topo',
  ];
  const catalogIds = new Set(BOT_SILK_PATTERNS.map((p) => p.id));
  for (const id of expectedIds) {
    assert.equal(catalogIds.has(id), true, `Missing reference pattern ${id}`);
  }

  // Verify every pattern across every category builds clean 3D mesh, UVs, back-only sticks, and SVG
  const rng = makeSeededRng(777);
  for (let pIdx = 0; pIdx < patterns.length; pIdx++) {
    const pt = patterns[pIdx];
    const cat = categories[pIdx % categories.length];
    const pal = BOT_SILK_PALETTES[pIdx % BOT_SILK_PALETTES.length];
    const bundle = generateBotKiteBundle({
      forcedCategory: cat,
      spec: {
        randomModel: false,
        randomPattern: false,
        fixedPatternId: pt.id,
        randomColors: false,
        fixedPaletteId: pal.id,
      },
      rng,
    });

    assert.equal(bundle.patternId, pt.id);
    assert.ok(bundle.customization.shapes.length >= 1);

    // Every pattern shape stays centered inside valid normalized silk space without extreme clipping
    for (const sh of bundle.customization.shapes) {
      assert.ok(Number.isFinite(sh.x) && sh.x >= -1.2 && sh.x <= 1.2);
      assert.ok(Number.isFinite(sh.y) && sh.y >= -1.2 && sh.y <= 1.2);
      assert.ok(SHAPE_LABELS[sh.kind], `Missing SHAPE_LABELS entry for ${sh.kind}`);
    }

    const kite = buildBrazilianKite({
      scale: bundle.kiteScale,
      customization: bundle.customization,
    });
    assert.equal(kite.silkMesh.visible, true);

    const silkMat = kite.silkMesh.material as { transparent: boolean; opacity: number };
    if (bundle.modelId === 'tradicional') {
      assert.ok(silkMat.opacity >= 0.95);
    } else {
      assert.equal(silkMat.transparent, false);
      assert.equal(silkMat.opacity, 1);
    }

    const uv = kite.silkMesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)));
    }

    if (bundle.modelId !== 'tradicional') {
      const spec = VARIANT_KITE_SPECS[bundle.modelId];
      for (const stick of kite.stickMeshes) {
        const pos = stick.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          const vz = pos.getZ(i);
          const yNorm = vy / bundle.kiteScale;
          const hw = Math.max(0.005, variantHalfWidthAtY(bundle.modelId, yNorm));
          const s = Math.min(1, Math.abs(vx / bundle.kiteScale) / hw);
          const vFrac = Math.max(0, Math.min(1, (yNorm - spec.yBot) / (spec.yTop - spec.yBot)));
          const zPaper = -spec.bowDepth * Math.sin(vFrac * Math.PI) * s * s * bundle.kiteScale;
          assert.ok(vz < zPaper - 0.0004);
        }
      }
    }
    kite.dispose();

    const svg = buildKiteThumbnailSvg(bundle.modelId, bundle.customization, `pat_${pt.id}`);
    assert.ok(svg.includes('<svg') && svg.includes('</svg>'));
  }
});

test('Bot kite model, seda, shapes, and colors remain 100% stable throughout flight and change only on relaunch', () => {
  const rng = makeSeededRng(424242);
  const placements = ALL_BOT_KITE_CATEGORIES.map((cat, idx) => {
    const b = createBotFromPreset('aleatorio', idx * 14, 15, 0);
    b.id = `stable-${cat}`;
    b.name = `Bot-${cat}`;
    b.randomModel = false;
    b.modelId = cat === 'pipao' ? 'tradicional' : cat;
    b.kiteScale = cat === 'pipao' ? 2.66 : 2.22;
    if (idx === 0) {
      b.randomPattern = false;
      b.fixedPatternId = BOT_SOLID_SILK_PATTERN_ID;
    }
    return b;
  });

  const bots = createBotSimsFromPlacements(placements, rng);
  const snapshots = bots.map((b) => ({
    modelId: b.modelId,
    kiteScale: b.kiteScale,
    rabiolaMeters: b.rabiolaMeters,
    silkPatternId: b.customization.silkPatternId ?? null,
    silkBaseColor: b.customization.silkBaseColor,
    shapesJson: JSON.stringify(b.customization.shapes),
    presetId: b.customization.frame.presetId,
  }));

  let elapsed = 0;
  for (let tick = 0; tick < 300; tick++) {
    const dt = 1 / 30;
    elapsed += dt;
    for (let i = 0; i < bots.length; i++) {
      stepBotSim(bots[i], elapsed, dt, false, surfaceHeightAt, [], rng);
      assert.equal(bots[i].modelId, snapshots[i].modelId);
      assert.equal(bots[i].kiteScale, snapshots[i].kiteScale);
      assert.equal(bots[i].rabiolaMeters, snapshots[i].rabiolaMeters);
      assert.equal(bots[i].customization.silkPatternId ?? null, snapshots[i].silkPatternId);
      assert.equal(bots[i].customization.silkBaseColor, snapshots[i].silkBaseColor);
      assert.equal(JSON.stringify(bots[i].customization.shapes), snapshots[i].shapesJson);
      assert.equal(bots[i].customization.frame.presetId, snapshots[i].presetId);
    }
  }

  // Relaunch with randomModel enabled yields a valid next kite
  const randomSpec = createBotFromPreset('aleatorio', 0, 0, 0);
  const nextKite = pickNextBotKiteSpec('Tester', 'raia', [], rng, randomSpec);
  assert.notEqual(nextKite.modelId, 'raia');
  assert.equal(nextKite.customization.useClassicSilk, false);
  const isNextPipao = nextKite.modelId === 'tradicional' && nextKite.kiteScale >= 2.55;
  if (isNextPipao) {
    const validShop = Boolean(
      nextKite.customization.silkPatternId &&
        SEDA_CATALOG.some((sc) => sc.id === nextKite.customization.silkPatternId),
    );
    const validGeo = nextKite.customization.shapes.length >= 1;
    assert.ok(validShop || validGeo, 'Expected next Pipão kite to use shop seda or geometric silk pattern');
  } else {
    assert.equal(nextKite.customization.silkPatternId ?? null, null);
  }
});

test('Shop SEDA_CATALOG remains cleanly separated from bot sedas while Personalizar color registry feeds bots', () => {
  const shopIds = new Set(SEDA_CATALOG.map((s) => s.id));
  const botPatternIds = new Set(BOT_SILK_PATTERNS.map((p) => p.id));

  assert.equal(SEDA_CATALOG.length, 71, 'Shop SEDA_CATALOG should include the 71 valid shop sedas');
  for (const sid of shopIds) {
    assert.equal(botPatternIds.has(sid), false, `Shop silk ${sid} must NOT leak into bot pattern catalog`);
  }

  // Confirm Personalizar colors automatically flow into getPersonalizarSilkColors()
  const mergedColors = getPersonalizarSilkColors();
  for (const qc of PERSONALIZAR_QUICK_COLORS) {
    assert.equal(mergedColors.includes(qc.toLowerCase()), true);
  }
  for (const ec of PERSONALIZAR_EXTRA_SILK_COLORS) {
    assert.equal(mergedColors.includes(ec.toLowerCase()), true);
  }
});

test('Pipão bots mix BOTH SEDA_CATALOG shop sedas and geometric corte-e-recorte patterns with varied colors in 3D', () => {
  const rng = makeSeededRng(9911);
  const used = new Set<string>();
  const pickedShopIds = new Set<string>();
  const pickedGeoIds = new Set<string>();
  const pickedBaseColors = new Set<string>();
  const shopMap = new Map(SEDA_CATALOG.map((s) => [s.id, s]));

  for (let i = 0; i < 36; i++) {
    const bundle = generateBotKiteBundle({
      forcedCategory: 'pipao',
      usedSignatures: used,
      rng,
    });
    assert.equal(bundle.category, 'pipao');
    assert.equal(bundle.modelId, 'tradicional');
    assert.ok(bundle.kiteScale >= 2.55);
    assert.equal(bundle.isSolidSilk, false);
    pickedBaseColors.add(bundle.customization.silkBaseColor.toLowerCase());

    if (bundle.customization.silkPatternId && shopMap.has(bundle.customization.silkPatternId)) {
      pickedShopIds.add(bundle.customization.silkPatternId);
    } else {
      assert.ok(bundle.customization.shapes.length >= 1, 'Non-shop pipão silk must carry geometric shapes');
      pickedGeoIds.add(bundle.patternId);
    }

    const kite3d = buildBrazilianKite({
      scale: bundle.kiteScale,
      customization: bundle.customization,
    });
    assert.equal(kite3d.silkMesh.visible, true);
    const uv = kite3d.silkMesh.geometry.attributes.uv;
    for (let u = 0; u < uv.count; u++) {
      assert.ok(uv.getX(u) >= -1e-4 && uv.getX(u) <= 1 + 1e-4);
      assert.ok(uv.getY(u) >= -1e-4 && uv.getY(u) <= 1 + 1e-4);
    }
    kite3d.dispose();
  }

  assert.ok(pickedShopIds.size >= 6, `Expected diverse shop sedas on pipão bots, got ${pickedShopIds.size}`);
  assert.ok(pickedGeoIds.size >= 8, `Expected diverse geometric patterns on pipão bots, got ${pickedGeoIds.size}`);
  assert.ok(pickedBaseColors.size >= 8, `Expected varied silk base colors across pipão bots, got ${pickedBaseColors.size}`);
});
