import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBrazilianKite,
  buildSilkGeometry,
  createKiteFramePoints,
  evaluateKiteSilkColor,
  KITE_PROPORTIONS,
  VARIANT_KITE_SPECS,
  variantHalfWidthAtY,
} from './kiteModel';
import {
  createDefaultCustomizationForModel,
  NOSE_ORNAMENT_CATALOG,
  normalizeNoseOrnament,
  supportsNoseOrnament,
} from './kiteCustomization';
import { buildKiteThumbnailSvg } from './kiteThumbnail';

test('kite proportions reproduce 60 : 40 : 38 Brazilian reference frame', () => {
  assert.equal(KITE_PROPORTIONS.spineLength, 0.60);
  assert.equal(KITE_PROPORTIONS.upperWidth, 0.40);
  assert.equal(KITE_PROPORTIONS.lowerWidth, 0.38);
  assert.ok(KITE_PROPORTIONS.upperWidth > KITE_PROPORTIONS.lowerWidth);
  assert.ok(KITE_PROPORTIONS.yTop > KITE_PROPORTIONS.yUpper);
  assert.ok(KITE_PROPORTIONS.yUpper > KITE_PROPORTIONS.yLower);
  assert.ok(KITE_PROPORTIONS.yLower > KITE_PROPORTIONS.yBot);
});

test('silk geometry starts at yUpper and leaves top triangle bico completely uncovered', () => {
  const scale = 2.0;
  const silkGeo = buildSilkGeometry(scale);
  const pos = silkGeo.attributes.position;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const expectedMaxY = KITE_PROPORTIONS.yUpper * scale;
  const expectedMinY = KITE_PROPORTIONS.yBot * scale;
  const topTipY = KITE_PROPORTIONS.yTop * scale;

  assert.ok(Math.abs(maxY - expectedMaxY) < 1e-5, `Expected silk maxY=${expectedMaxY}, got ${maxY}`);
  assert.ok(Math.abs(minY - expectedMinY) < 1e-5, `Expected silk minY=${expectedMinY}, got ${minY}`);
  assert.ok(maxY < topTipY - 0.25, 'Top bico triangle must stay completely uncovered');
  silkGeo.dispose();
});

test('silk color pattern matches geometric reference regions', () => {
  // Top band (tTop = 0.10): wings yellow, oval left red, oval right purple
  assert.equal(evaluateKiteSilkColor(-0.16, 0.10), 'yellow');
  assert.equal(evaluateKiteSilkColor(0.16, 0.10), 'yellow');
  assert.equal(evaluateKiteSilkColor(-0.02, 0.10), 'red');
  assert.equal(evaluateKiteSilkColor(0.02, 0.10), 'purple');

  // Middle band (tTop = 0.28): wings purple, oval left yellow, oval right red
  assert.equal(evaluateKiteSilkColor(-0.16, 0.28), 'purple');
  assert.equal(evaluateKiteSilkColor(0.16, 0.28), 'purple');
  assert.equal(evaluateKiteSilkColor(-0.02, 0.28), 'yellow');
  assert.equal(evaluateKiteSilkColor(0.02, 0.28), 'red');

  // Bottom triangle (tTop = 0.65): wings red, oval left purple, oval right yellow
  assert.equal(evaluateKiteSilkColor(-0.12, 0.65), 'red');
  assert.equal(evaluateKiteSilkColor(0.12, 0.65), 'red');
  assert.equal(evaluateKiteSilkColor(-0.02, 0.65), 'purple');
  assert.equal(evaluateKiteSilkColor(0.02, 0.65), 'yellow');
});

test('buildBrazilianKite creates 3 bamboo sticks, silk mesh, and future attachment anchors', () => {
  const kite = buildBrazilianKite({ scale: 2.0 });
  assert.equal(kite.stickMeshes.length, 3);
  assert.equal(kite.stickMeshes[0].name, 'stick_spine_vertical');
  assert.equal(kite.stickMeshes[1].name, 'stick_upper_horizontal');
  assert.equal(kite.stickMeshes[2].name, 'stick_lower_horizontal');
  assert.equal(kite.silkMesh.name, 'kite_silk_surface');

  const anchors = createKiteFramePoints(2.0);
  assert.ok(kite.anchors.topTip.equals(anchors.topTip));
  assert.ok(kite.anchors.bridleTop.y > kite.anchors.bridleBottom.y);
  assert.ok(kite.anchors.tailAnchor.equals(anchors.bottomTip));

  kite.dispose();
});

test('Raia, Peixinho, and Flechinha have distinct 3D silhouettes and Raia is slightly larger than Peixinho', () => {
  const raia = VARIANT_KITE_SPECS.raia;
  const peixinho = VARIANT_KITE_SPECS.peixinho;
  const flechinha = VARIANT_KITE_SPECS.flechinha;

  assert.ok(raia.halfW > peixinho.halfW, 'Raia must be wider than Peixinho');
  assert.ok(raia.yTop > peixinho.yTop, 'Raia must be taller than Peixinho');
  assert.equal(raia.hasRabiola, false);
  assert.equal(peixinho.hasRabiola, true);
  assert.equal(flechinha.hasRabiola, true);

  // Flechinha is narrower and has a sharper arrow lower taper than Raia
  assert.ok(flechinha.halfW < raia.halfW);
  assert.ok(flechinha.lowerTaperPow > raia.lowerTaperPow);
  assert.ok(variantHalfWidthAtY('flechinha', -0.14) < variantHalfWidthAtY('raia', -0.14));
});

test('Raia, Peixinho, and Flechinha place sticks strictly on the back (-Z) behind opaque paper', () => {
  const scale = 2.2;
  for (const modelId of ['raia', 'peixinho', 'flechinha'] as const) {
    const cfg = createDefaultCustomizationForModel(modelId);
    const kite = buildBrazilianKite({ scale, customization: cfg });

    assert.equal(kite.stickMeshes.length, 2, `${modelId} must have spine + arch bow sticks`);
    assert.equal(kite.stickMeshes[0].name, 'stick_spine_vertical');
    assert.equal(kite.stickMeshes[1].name, 'stick_arch_bow');

    const silkMat = kite.silkMesh.material as { transparent: boolean; opacity: number };
    assert.equal(silkMat.transparent, false, `${modelId} silk paper must be opaque`);
    assert.equal(silkMat.opacity, 1.0);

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
          `${modelId} stick ${stick.name} vertex z=${vz} must stay strictly behind paper z=${zPaperAtVertex}`,
        );
      }
    }

    kite.dispose();
  }
});

test('Raia, Flechinha, and Peixinho have distinct back-frame stick geometry, edge anchors, and rod materials matching references', () => {
  const scale = 2.2;
  const stats: Record<'raia' | 'flechinha' | 'peixinho', {
    spineMinY: number;
    spineMaxY: number;
    archMinY: number;
    archMaxY: number;
    archMaxAbsX: number;
    spineHex: number;
    archHex: number;
  }> = {} as never;

  for (const modelId of ['raia', 'flechinha', 'peixinho'] as const) {
    const cfg = createDefaultCustomizationForModel(modelId);
    const kite = buildBrazilianKite({ scale, customization: cfg });
    const spec = VARIANT_KITE_SPECS[modelId];

    const spine = kite.stickMeshes[0];
    const arch = kite.stickMeshes[1];
    const spinePos = spine.geometry.attributes.position;
    const archPos = arch.geometry.attributes.position;

    let spineMinY = Infinity;
    let spineMaxY = -Infinity;
    for (let i = 0; i < spinePos.count; i++) {
      const y = spinePos.getY(i) / scale;
      if (y < spineMinY) spineMinY = y;
      if (y > spineMaxY) spineMaxY = y;
    }

    let archMinY = Infinity;
    let archMaxY = -Infinity;
    let archMaxAbsX = 0;
    for (let i = 0; i < archPos.count; i++) {
      const x = Math.abs(archPos.getX(i) / scale);
      const y = archPos.getY(i) / scale;
      if (y < archMinY) archMinY = y;
      if (y > archMaxY) archMaxY = y;
      if (x > archMaxAbsX) archMaxAbsX = x;
    }

    // Full tip-to-tip central spine
    assert.ok(spineMaxY > spec.yTop - 0.01, `${modelId} spine top must reach near top tip`);
    assert.ok(spineMinY < spec.yBot + 0.01, `${modelId} spine bottom must reach near bottom tip`);

    // Transverse bow ends cleanly along upper lateral edges well above yWaist
    assert.ok(
      archMinY > spec.yWaist + 0.04,
      `${modelId} arch ends (minY=${archMinY.toFixed(3)}) must anchor on upper edges above yWaist=${spec.yWaist}`,
    );
    assert.ok(
      archMaxAbsX < spec.halfW - 0.03,
      `${modelId} arch ends must stay along upper angled edges, not down at side tips`,
    );

    const spineMat = spine.material as unknown as { color: { getHex: () => number } };
    const archMat = arch.material as unknown as { color: { getHex: () => number } };
    stats[modelId] = {
      spineMinY,
      spineMaxY,
      archMinY,
      archMaxY,
      archMaxAbsX,
      spineHex: spineMat.color.getHex(),
      archHex: archMat.color.getHex(),
    };

    kite.dispose();
  }

  // Distinct per-model material appearances matching reference photos
  assert.equal(stats.raia.spineHex, 0x1b222a, 'Raia uses thin dark fiberglass spine');
  assert.equal(stats.raia.archHex, 0x1b222a, 'Raia uses thin dark fiberglass bow');
  assert.equal(stats.flechinha.archHex, 0xf1f5f9, 'Flechinha uses white fiberglass bow');
  assert.equal(stats.peixinho.archHex, 0xedf4fb, 'Peixinho uses light white fiberglass bow');
  assert.notEqual(stats.flechinha.spineHex, stats.flechinha.archHex, 'Flechinha mixes bamboo spine + white bow');
  assert.notEqual(stats.peixinho.spineHex, stats.peixinho.archHex, 'Peixinho mixes bamboo spine + white bow');

  // Distinct frame ratios per model (not copied identically across models)
  assert.notEqual(VARIANT_KITE_SPECS.raia.archEdgeEndFrac, VARIANT_KITE_SPECS.flechinha.archEdgeEndFrac);
  assert.notEqual(VARIANT_KITE_SPECS.flechinha.archCrossTopFrac, VARIANT_KITE_SPECS.peixinho.archCrossTopFrac);
});

test('Raia starts strongly curved in X-Y with zero -Z pullback and scales spine height & upper bow separately', () => {
  const scale = 2.0;
  const defRaia = createDefaultCustomizationForModel('raia');
  assert.ok((defRaia.frame.upper.archDownCm ?? 0) >= 7.0, 'Default Raia must start strongly curved');
  assert.equal(defRaia.frame.upper.curvature, 0, 'Raia must have zero -Z curvature pullback');
  assert.equal(VARIANT_KITE_SPECS.raia.bowDepth, 0, 'Raia bowDepth must be 0 so silk/sticks are not pulled to -Z');

  const kiteDef = buildBrazilianKite({ scale, customization: defRaia });
  assert.equal(kiteDef.stickMeshes.length, 2);

  // Check default Raia silk stays flat at Z=0 (no -Z backward bow)
  const silkPos = kiteDef.silkMesh.geometry.attributes.position;
  for (let i = 0; i < silkPos.count; i++) {
    assert.ok(Math.abs(silkPos.getZ(i)) < 1e-5, `Raia silk Z must stay flat (0), got ${silkPos.getZ(i)}`);
  }

  // Check default Raia arch stick drops substantially in Y from apex to tips while remaining flat in Z
  const archPosDef = kiteDef.stickMeshes[1].geometry.attributes.position;
  let minYDef = Infinity;
  let maxYDef = -Infinity;
  for (let i = 0; i < archPosDef.count; i++) {
    const y = archPosDef.getY(i) / scale;
    if (y < minYDef) minYDef = y;
    if (y > maxYDef) maxYDef = y;
  }
  assert.ok(maxYDef - minYDef > 0.11, `Default Raia bow should curve deeply in Y, got ${(maxYDef - minYDef).toFixed(3)}m`);

  // Check taller spine increases height independently without widening upper bow
  const tallRaia = createDefaultCustomizationForModel('raia');
  tallRaia.frame.spine.lengthCm = 76;
  const kiteTall = buildBrazilianKite({ scale, customization: tallRaia });
  const tallHeight = (kiteTall.anchors.topTip.y - kiteTall.anchors.bottomTip.y) / scale;
  const tallSpan = (kiteTall.anchors.upperRight.x - kiteTall.anchors.upperLeft.x) / scale;
  assert.ok(Math.abs(tallHeight - 0.76) < 0.005);
  assert.ok(Math.abs(tallSpan - 0.58) < 0.005);

  // Check wider upper stick increases wingspan independently without changing spine height
  const wideRaia = createDefaultCustomizationForModel('raia');
  wideRaia.frame.upper.lengthCm = 72;
  const kiteWide = buildBrazilianKite({ scale, customization: wideRaia });
  const wideHeight = (kiteWide.anchors.topTip.y - kiteWide.anchors.bottomTip.y) / scale;
  const wideSpan = (kiteWide.anchors.upperRight.x - kiteWide.anchors.upperLeft.x) / scale;
  assert.ok(Math.abs(wideHeight - 0.60) < 0.005);
  assert.ok(Math.abs(wideSpan - 0.72) < 0.005);

  kiteDef.dispose();
  kiteTall.dispose();
  kiteWide.dispose();
});

test('Blue mini-kite ornament is exclusive to classic Pipa, mounts directly on bico topTip without extra rod or threads, and rejects other models', () => {
  assert.deepEqual(
    NOSE_ORNAMENT_CATALOG.map((o) => o.id),
    ['none', 'pipinha_diamante'],
  );
  assert.equal(normalizeNoseOrnament({ modelId: 'bandeirola_bico' as never }, 'tradicional').modelId, 'none');
  assert.equal(normalizeNoseOrnament({ modelId: 'estrela_bico' as never }, 'tradicional').modelId, 'none');
  assert.equal(normalizeNoseOrnament({ modelId: 'coroa_pontas' as never }, 'tradicional').modelId, 'none');

  // Exclusivity: non-tradicional models never normalize or render nose ornaments
  for (const blockedModel of ['raia', 'peixinho', 'raia_veloster', 'flechinha', 'raia_azul'] as const) {
    assert.equal(
      normalizeNoseOrnament({ modelId: 'pipinha_diamante', colorHex: '#1d4ed8' }, blockedModel).modelId,
      'none',
      `${blockedModel} must not allow nose ornament`,
    );
    const blockedCfg = createDefaultCustomizationForModel(blockedModel);
    blockedCfg.noseOrnament = { modelId: 'pipinha_diamante', colorHex: '#1d4ed8' };
    const blockedKite = buildBrazilianKite({ scale: 2.0, customization: blockedCfg });
    assert.equal(
      blockedKite.group.children.some((c) => c.name.startsWith('kite_nose_ornament_')),
      false,
      `${blockedModel} must not render nose ornament in 3D`,
    );
    blockedKite.dispose();
  }

  const scale = 2.0;
  const plainCfg = createDefaultCustomizationForModel('tradicional');
  const ornCfg = createDefaultCustomizationForModel('tradicional');
  ornCfg.noseOrnament = { modelId: 'pipinha_diamante', colorHex: '#ef4444' };

  const plainKite = buildBrazilianKite({ scale, customization: plainCfg });
  const ornKite = buildBrazilianKite({ scale, customization: ornCfg });

  // No extra stick or mast extension; anchors, silk, and spine bounds remain identical
  assert.equal(ornKite.stickMeshes.length, 3);
  assert.ok(ornKite.anchors.topTip.equals(plainKite.anchors.topTip));
  assert.ok(ornKite.anchors.bottomTip.equals(plainKite.anchors.bottomTip));
  assert.ok(ornKite.anchors.upperLeft.equals(plainKite.anchors.upperLeft));
  assert.ok(ornKite.anchors.upperRight.equals(plainKite.anchors.upperRight));
  assert.ok(ornKite.anchors.bridleTop.equals(plainKite.anchors.bridleTop));
  assert.ok(ornKite.anchors.tailAnchor.equals(plainKite.anchors.tailAnchor));

  const getSpineRange = (kite: ReturnType<typeof buildBrazilianKite>) => {
    const pos = kite.stickMeshes[0].geometry.attributes.position;
    let maxY = -Infinity;
    let minY = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > maxY) maxY = y;
      if (y < minY) minY = y;
    }
    return { minY, maxY };
  };
  const plainSpine = getSpineRange(plainKite);
  const ornSpine = getSpineRange(ornKite);
  assert.ok(
    Math.abs(ornSpine.maxY - plainSpine.maxY) < 1e-4,
    'Central spine must NOT extend upward with a separate mast',
  );
  assert.ok(Math.abs(ornSpine.minY - plainSpine.minY) < 1e-4);

  const ornGroup = ornKite.group.children.find(
    (c) => c.name === 'kite_nose_ornament_pipinha_diamante',
  );
  assert.ok(ornGroup, 'Expected blue mini-kite ornament group on classic Pipa');
  assert.equal(
    ornGroup!.children.length,
    1,
    'Ornament group must contain ONLY the blue mini-kite mesh (no extra rods, mast, or antenna threads)',
  );

  const miniSilk = ornGroup!.children[0] as unknown as {
    name: string;
    position: { x: number; y: number; z: number };
    material: { color: { getHex: () => number } };
    geometry: {
      boundingBox: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } | null;
      computeBoundingBox: () => void;
    };
  };
  assert.equal(miniSilk.name, 'nose_ornament_mini_kite_silk');
  assert.equal(miniSilk.material.color.getHex(), 0x1d4ed8, 'Mini-kite must render in royal blue');
  miniSilk.geometry.computeBoundingBox();
  const bb = miniSilk.geometry.boundingBox!;
  // Seated directly over topTip (bottom portion overlaps central stick tip, crest sits compactly at topTip)
  assert.ok(
    bb.min.y < ornKite.anchors.topTip.y && bb.max.y > ornKite.anchors.topTip.y,
    'Blue mini-kite must be mounted directly on topTip without floating away',
  );
  assert.ok(
    bb.max.y - ornKite.anchors.topTip.y < 0.08 * scale,
    'Mini-kite must sit directly on bico tip rather than high on a mast',
  );
  assert.ok(Math.abs(miniSilk.position.x - ornKite.anchors.topTip.x) < 1e-4);
  assert.ok(
    miniSilk.position.z > ornKite.anchors.topTip.z &&
      miniSilk.position.z < ornKite.anchors.topTip.z + 0.015 * scale,
    'Mini-kite must sit flush against the central stick tip without floating',
  );

  // Thumbnail SVG follows exact same exclusivity & has zero guy-threads
  assert.equal(supportsNoseOrnament('tradicional'), true);
  assert.equal(supportsNoseOrnament('raia'), false);
  assert.equal(supportsNoseOrnament('peixinho'), false);
  assert.equal(supportsNoseOrnament('raia_veloster'), false);
  assert.equal(supportsNoseOrnament('flechinha'), false);
  const tradThumb = buildKiteThumbnailSvg('tradicional', ornCfg, 'trad_orn');
  assert.ok(tradThumb.includes('#1d4ed8'), 'Classic Pipa thumbnail must render blue mini-kite');
  assert.equal(tradThumb.includes('stroke="#F8FAFC"'), false, 'Thumbnail must not draw guy/antenna threads');
  const raiaThumb = buildKiteThumbnailSvg('raia', {
    ...createDefaultCustomizationForModel('raia'),
    noseOrnament: { modelId: 'pipinha_diamante', colorHex: '#1d4ed8' },
  }, 'raia_orn');
  assert.equal(raiaThumb.includes('#1d4ed8'), false, 'Raia thumbnail must never render blue mini-kite');

  ornKite.setWingFlex(0.8);

  plainKite.dispose();
  ornKite.dispose();
});



