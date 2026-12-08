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
import { createDefaultCustomizationForModel } from './kiteCustomization';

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

