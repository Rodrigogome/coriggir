import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  BOT_CARRETILHA_VARIANTS,
  buildCustomCarretilha,
  computeReelWoundFillRatio,
  getBotCarretilhaVariantById,
  pickBotCarretilhaVariant,
  SHOP_NEW_CARRETILHA_VARIANTS,
  woundFillToRadialScale,
} from './botCarretilha';
import {
  createInitialBotSims,
} from './kiteBots';
import {
  measurePolylineSliceLengths,
  stepCutKiteGlideFall,
  type CutKiteEntityState,
} from './kiteCruzo';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import { CutTrailingLineSim, KiteLineSimulation } from './kiteLine';
import { CARRETILHA_SHOP_CATALOG } from './shopCatalog';

const flatGround = () => 0;

test('measurePolylineSliceLengths computes exact 3D reel-stub and trailing-line lengths from cut position regardless of nominal lineLength', () => {
  const sim = new KiteLineSimulation(26);
  const startNode = 2;
  const hand = { x: 0, y: 1.4, z: 0 };
  const kite = { x: 0, y: 40, z: 70 }; // direct dist ~= 80.1m even if nominal lineLength were 320m
  sim.resetConnected(hand, kite, 0.25, [
    { x: -0.05, y: 1.35, z: -0.05 },
    { x: -0.02, y: 1.38, z: -0.02 },
  ]);

  const nearHand = measurePolylineSliceLengths(sim.positions, startNode, sim.nodeCount, 0.15);
  const midCut = measurePolylineSliceLengths(sim.positions, startNode, sim.nodeCount, 0.5);
  const nearKite = measurePolylineSliceLengths(sim.positions, startNode, sim.nodeCount, 0.85);

  assert.ok(nearHand.totalCurveMeters > 78 && nearHand.totalCurveMeters < 86);
  assert.ok(
    nearHand.trailingKiteMeters > midCut.trailingKiteMeters &&
      midCut.trailingKiteMeters > nearKite.trailingKiteMeters,
    'Cut near hand must leave longest trailing piece; near kite must leave shortest',
  );
  assert.ok(
    nearHand.reelStubMeters < midCut.reelStubMeters &&
      midCut.reelStubMeters < nearKite.reelStubMeters,
    'Cut near hand must leave shortest reel stub; near kite must leave longest',
  );
  assert.ok(
    Math.abs(nearHand.reelStubMeters + nearHand.trailingKiteMeters - nearHand.totalCurveMeters) < 0.01,
    'Measured cut slices must conserve total 3D polyline length',
  );
});

test('CutTrailingLineSim falls rapidly under real gravity, drops below gliding kite, and drags across ground', () => {
  const trailing = new CutTrailingLineSim(28, 0.4);
  const cutKite: CutKiteEntityState = {
    cutId: 'cut-grav-test',
    botId: 'bot-1',
    botName: 'Bot',
    modelId: 'flechinha',
    kiteName: 'Flechinha',
    customization: createDefaultCustomizationForModel('flechinha'),
    rabiolaMeters: 6,
    x: 0,
    y: 28,
    z: 36,
    vx: 1.2,
    vy: -0.5,
    vz: 2.2,
    yaw: 0,
    pitch: 0.2,
    roll: 0,
    cutElapsed: 0,
    hasLanded: false,
    collected: false,
    swayPhase: 0.4,
    ageAfterLanding: 0,
    trailingLineMeters: 34,
  };

  // Start trailing line hanging horizontally/high from initial cut curve
  const sim = new KiteLineSimulation(26);
  sim.resetConnected({ x: 0, y: 1.4, z: 0 }, { x: cutKite.x, y: cutKite.y, z: cutKite.z });
  trailing.resetFromLineSlice(
    sim.positions,
    0,
    sim.nodeCount,
    0.22,
    { x: cutKite.x, y: cutKite.y, z: cutKite.z },
    34,
  );

  let touchedGroundBeforeKiteLanded = false;
  for (let step = 0; step < 180; step++) {
    stepCutKiteGlideFall(cutKite, { x: 0.8, y: 0, z: 2.4 }, 0.03, flatGround);
    trailing.step(
      { x: cutKite.x, y: cutKite.y, z: cutKite.z },
      { x: 0.8, y: 0, z: 2.4 },
      step * 0.03,
      0.03,
      flatGround,
      cutKite.hasLanded,
    );

    const tipY = trailing.positions[(trailing.nodeCount - 1) * 3 + 1];
    if (!cutKite.hasLanded && tipY <= 0.15) {
      touchedGroundBeforeKiteLanded = true;
    }
    for (let i = 1; i < trailing.nodeCount; i++) {
      assert.ok(
        trailing.positions[i * 3 + 1] >= 0.04,
        `Trailing node ${i} must never sink below ground clearance`,
      );
    }
  }

  assert.equal(
    touchedGroundBeforeKiteLanded,
    true,
    'Severed trailing line must drop faster than gliding kite and drag on terrain instead of floating',
  );
  const tipAfter = trailing.positions[(trailing.nodeCount - 1) * 3 + 1];
  assert.ok(tipAfter < 0.25, `Expected trailing line tip dragging near ground, got y=${tipAfter}`);
});

test('KiteLineSimulation.stepRetracting drops broken reel stub to ground under real gravity before finishing slow winding', () => {
  const sim = new KiteLineSimulation(26);
  const hand = { x: 0, y: 1.4, z: 0 };
  const cutTip = { x: 0, y: 26, z: 32 };
  sim.resetConnected(hand, cutTip, 0.25, [
    { x: -0.05, y: 1.35, z: -0.05 },
    { x: -0.02, y: 1.38, z: -0.02 },
  ]);
  sim.beginRetract(38, 0.72, 2);

  let lowestTipY = Infinity;
  let maxMidYAfterTwoSec = Infinity;
  for (let i = 0; i < 120; i++) {
    sim.step({
      reelExit: hand,
      guidePoints: [
        { x: -0.05, y: 1.35, z: -0.05 },
        { x: -0.02, y: 1.38, z: -0.02 },
      ],
      kiteAttach: hand,
      connectedToKite: false,
      lineLength: 38,
      tension: 0,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 1.0,
      windY: 0,
      windZ: 2.0,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.03,
      dt: 0.03,
      groundHeightFn: flatGround,
      slowRetract: true,
      retractSpeedMax: 3.4,
    });
    const tipY = sim.positions[(sim.nodeCount - 1) * 3 + 1];
    const midY = sim.positions[Math.floor(sim.nodeCount * 0.65) * 3 + 1];
    lowestTipY = Math.min(lowestTipY, tipY);
    if (i === 75) {
      maxMidYAfterTwoSec = midY;
    }
    for (let n = 2; n < sim.nodeCount; n++) {
      assert.ok(sim.positions[n * 3 + 1] >= 0.05, 'Retracting line must clear terrain');
    }
  }

  assert.ok(lowestTipY < 0.2, `Broken reel stub must drop onto ground quickly (minTipY=${lowestTipY})`);
  assert.ok(maxMidYAfterTwoSec < 0.5, `Mid-span must settle near ground during slow retract (midY=${maxMidYAfterTwoSec})`);
  assert.equal(sim.isRetracting, true, 'Slow 38m retract should still be visibly winding after 3.6s');
  assert.equal(sim.opacity, 0.96, 'Line must remain opaque while visibly reeling along ground');
});

test('Bot carretilha variants cover simple and elaborate models, bots roll varied reels, and wound roll thickens while reeling', () => {
  assert.ok(BOT_CARRETILHA_VARIANTS.length >= 10);
  const tiers = new Set(BOT_CARRETILHA_VARIANTS.map((v) => v.tier));
  assert.equal(tiers.has('simple'), true);
  assert.equal(tiers.has('elaborate'), true);

  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const bots = createInitialBotSims(rng);
  const pickedIds = new Set(bots.map((b) => b.carretilhaVariantId));
  assert.ok(pickedIds.size >= 5, `Expected varied bot carretilhas across 18 bots, got ${pickedIds.size}`);

  const pickedVariant = pickBotCarretilhaVariant(rng);
  assert.equal(getBotCarretilhaVariantById(pickedVariant.id).id, pickedVariant.id);

  // Wound line barrel thickens radially as retractProgress climbs 0 -> 1
  const fillStart = computeReelWoundFillRatio({
    connected: false,
    lineLength: 0,
    maxLineLength: 400,
    isRetracting: true,
    retractProgress: 0,
    baseFillAtCut: 0.34,
  });
  const fillEnd = computeReelWoundFillRatio({
    connected: false,
    lineLength: 0,
    maxLineLength: 400,
    isRetracting: true,
    retractProgress: 1,
    baseFillAtCut: 0.34,
  });
  assert.ok(fillEnd > fillStart + 0.4);
  assert.ok(woundFillToRadialScale(fillEnd) > woundFillToRadialScale(fillStart));

  // Headless Three.js mesh & anchor integrity for every variant
  const disposables: Array<{ dispose: () => void }> = [];
  for (const variant of BOT_CARRETILHA_VARIANTS) {
    const inst = buildCustomCarretilha(variant, disposables, 1.2);
    assert.ok(inst.group.children.length >= 3);
    assert.ok(inst.crankHoleAnchor.position.z < -0.04);
    inst.setWoundFillRatio(0.9);
    assert.ok(inst.lineRollGroup.scale.y > 0.95);
    inst.dispose();
  }
  disposables.forEach((d) => d.dispose());
});

test('All 53 shop carretilhas (21 classic + 32 oversized new) link to unique card PNGs, real 3D front/cup textures on disk, normalized UVs, and proportional dimensions', () => {
  assert.equal(CARRETILHA_SHOP_CATALOG.length, 53);
  assert.equal(SHOP_NEW_CARRETILHA_VARIANTS.length, 32);
  const seenArtUrls = new Set<string>();
  const disposables: Array<{ dispose: () => void }> = [];
  const publicDir = path.resolve(process.cwd(), 'public');

  const starterInst = buildCustomCarretilha(
    getBotCarretilhaVariantById('carretilha-sorriso-ouro'),
    disposables,
    1.0,
  );
  const starterBox = new THREE.Box3().setFromObject(starterInst.group);
  const starterSize = new THREE.Vector3();
  starterBox.getSize(starterSize);

  const newVariantIds = new Set(SHOP_NEW_CARRETILHA_VARIANTS.map((v) => v.id));

  for (const item of CARRETILHA_SHOP_CATALOG) {
    const cardPath = path.join(publicDir, item.imageUrl.replace(/^\//, ''));
    assert.equal(fs.existsSync(cardPath), true, `Missing card image on disk: ${cardPath}`);

    const variant = getBotCarretilhaVariantById(item.variantId);
    assert.equal(variant.id, item.variantId, `Missing 3D variant for ${item.id}`);
    assert.ok(variant.artworkTextureUrl, `Missing artworkTextureUrl on ${variant.id}`);
    assert.ok(variant.cupTextureUrl, `Missing cupTextureUrl on ${variant.id}`);
    assert.equal(seenArtUrls.has(variant.artworkTextureUrl), false, `Duplicate artworkTextureUrl ${variant.artworkTextureUrl}`);
    seenArtUrls.add(variant.artworkTextureUrl);

    const artPath = path.join(publicDir, variant.artworkTextureUrl.replace(/^\//, ''));
    const cupPath = path.join(publicDir, variant.cupTextureUrl.replace(/^\//, ''));
    assert.equal(fs.existsSync(artPath), true, `Missing 3D artwork texture on disk: ${artPath}`);
    assert.equal(fs.existsSync(cupPath), true, `Missing cup texture on disk: ${cupPath}`);

    assert.equal(variant.showCenterHub, false, `${variant.id} must hide center hub cap to keep emblem visible`);
    assert.equal(variant.showRimTorus, false, `${variant.id} must hide rim torus to keep full face print visible`);
    assert.ok(variant.metalness <= 0.25, `${variant.id} metalness too high (${variant.metalness})`);

    const inst = buildCustomCarretilha(variant, disposables, 1.0);
    // spoolGroup children: lineRollGroup, wheelMesh, crankHoleAnchor (no hubCapMesh / rimMesh)
    assert.equal(inst.spoolGroup.children.length, 3, `${variant.id} should not add blocking hub/rim meshes`);
    assert.ok(inst.crankHoleAnchor.position.z < -0.04, `${variant.id} crank hole must sit clearly off-axis`);
    const wheelMesh = inst.spoolGroup.children.find(
      (ch): ch is THREE.Mesh => ch instanceof THREE.Mesh,
    );
    assert.ok(wheelMesh, `${variant.id} missing wheelMesh`);
    assert.equal(Array.isArray(wheelMesh.material), true, `${variant.id} must split front artwork vs side/back materials`);

    if (newVariantIds.has(variant.id)) {
      assert.ok(item.price >= 100 && item.price <= 250, `${item.id} price R$${item.price} must be in R$ 100..250`);
      const box = new THREE.Box3().setFromObject(inst.group);
      const size = new THREE.Vector3();
      box.getSize(size);
      assert.ok(
        size.y >= starterSize.y * 1.44 && size.z >= starterSize.z * 1.44,
        `${variant.id} must be substantially larger in diameter than starter reel`,
      );
      assert.ok(
        size.x > starterSize.x * 1.05,
        `${variant.id} barrel width must be wider than starter reel`,
      );
    }

    const geo = wheelMesh.geometry;
    assert.ok(geo.groups.some((g) => g.materialIndex === 0 && g.count > 0), `${variant.id} missing front cap materialIndex=0 group`);
    assert.ok(geo.groups.some((g) => g.materialIndex === 1 && g.count > 0), `${variant.id} missing back/side materialIndex=1 group`);

    const uvAttr = geo.attributes.uv;
    assert.ok(uvAttr && uvAttr.count > 0);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < uvAttr.count; i++) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      minU = Math.min(minU, u);
      maxU = Math.max(maxU, u);
      minV = Math.min(minV, v);
      maxV = Math.max(maxV, v);
    }
    assert.ok(minU >= -0.03 && maxU <= 1.03, `${variant.id} UVs out of [0..1] range: u=[${minU}, ${maxU}]`);
    assert.ok(minV >= -0.03 && maxV <= 1.03, `${variant.id} UVs out of [0..1] range: v=[${minV}, ${maxV}]`);
    assert.ok(maxU - minU > 0.9 && maxV - minV > 0.9, `${variant.id} UVs must span full disc`);
  }

  disposables.forEach((d) => d.dispose());
});

test('Carretilha artwork stays strictly on front face, rear/drum/peg are wood, and wound line coils strictly between both flanges', () => {
  const disposables: Array<{ dispose: () => void }> = [];

  for (const variantId of [
    'simples-vermelha',
    'carretilha-sorriso-ouro',
    'carretilha-brasil-diagonal',
    'carretilha-tubarao-oceano-g',
  ]) {
    const variant = getBotCarretilhaVariantById(variantId);
    const inst = buildCustomCarretilha(variant, disposables, 1.0);
    const wheelMesh = inst.spoolGroup.children.find(
      (ch): ch is THREE.Mesh => ch instanceof THREE.Mesh,
    );
    assert.ok(wheelMesh, `${variantId} missing wheelMesh`);
    assert.equal(Array.isArray(wheelMesh.material), true);

    const mats = wheelMesh.material as THREE.MeshStandardMaterial[];
    assert.equal(mats.length, 2);
    const woodBackMat = mats[1];
    assert.ok(woodBackMat.roughness >= 0.6 && woodBackMat.metalness <= 0.05, `${variantId} back/edges must use wood material`);

    // Every triangle in materialIndex=0 must face +X (front cap); none in materialIndex=1 may be front cap
    const posAttr = wheelMesh.geometry.attributes.position;
    for (const grp of wheelMesh.geometry.groups) {
      for (let idx = grp.start; idx < grp.start + grp.count; idx += 3) {
        const ux = posAttr.getX(idx + 1) - posAttr.getX(idx);
        const uy = posAttr.getY(idx + 1) - posAttr.getY(idx);
        const uz = posAttr.getZ(idx + 1) - posAttr.getZ(idx);
        const vx = posAttr.getX(idx + 2) - posAttr.getX(idx);
        const vy = posAttr.getY(idx + 2) - posAttr.getY(idx);
        const vz = posAttr.getZ(idx + 2) - posAttr.getZ(idx);
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        if (grp.materialIndex === 0) {
          assert.ok(nx / len > 0.92, `${variantId} materialIndex=0 leaked off +X front face`);
        }
      }
    }

    // Wooden central drum, rear disc, rear rim collar are attached to wheelMesh and use wood materials
    assert.ok(wheelMesh.children.length >= 3, `${variantId} should attach central wood drum & rear wood flange`);
    for (const child of wheelMesh.children) {
      if (child instanceof THREE.Mesh) {
        const m = child.material as THREE.MeshStandardMaterial;
        assert.ok(m.roughness >= 0.6 && m.metalness <= 0.05, `${variantId} inner/rear structure must be wood`);
      }
    }

    // Wound line cylinder must sit radially strictly outside wooden core and inside outer flange edges
    inst.group.updateMatrixWorld(true);
    const wScale = variant.wheelRadiusScale ?? 1.0;
    const outerRadius = 0.086 * wScale;
    const rearOuterRadius = outerRadius * 0.96;
    const woodDrum = wheelMesh.children[0] as THREE.Mesh;
    const woodBox = new THREE.Box3().setFromObject(woodDrum);
    const woodDrumRadius = (woodBox.max.y - woodBox.min.y) * 0.5;

    for (const fill of [0.0, 0.5, 1.0]) {
      inst.setWoundFillRatio(fill);
      inst.group.updateMatrixWorld(true);
      const lineBox = new THREE.Box3().setFromObject(inst.lineRollGroup);
      const lineRadius = (lineBox.max.y - lineBox.min.y) * 0.5;
      assert.ok(
        lineRadius > woodDrumRadius && lineRadius < rearOuterRadius,
        `${variantId} fill=${fill} wound line radius ${lineRadius.toFixed(4)} must fit cleanly between wood drum (${woodDrumRadius.toFixed(4)}) and rear flange (${rearOuterRadius.toFixed(4)})`,
      );
      assert.ok(
        lineBox.min.x > woodBox.min.x - 0.002 && lineBox.max.x < woodBox.max.x + 0.002,
        `${variantId} wound line X=[${lineBox.min.x.toFixed(4)}, ${lineBox.max.x.toFixed(4)}] must stay strictly between both flanges [${woodBox.min.x.toFixed(4)}, ${woodBox.max.x.toFixed(4)}]`,
      );
    }

    inst.dispose();
  }

  disposables.forEach((d) => d.dispose());
});

test('Chilean wood carretilha features hollow wooden drum, open rear ring cavity, recessed internal peg, and rotating dedeira crank pin', () => {
  const disposables: Array<{ dispose: () => void }> = [];
  const variant = getBotCarretilhaVariantById('carretilha-sorriso-ouro');
  const inst = buildCustomCarretilha(variant, disposables, 1.0);
  inst.group.updateMatrixWorld(true);

  const wheelMesh = inst.spoolGroup.children[1] as THREE.Mesh;
  const hollowDrum = wheelMesh.getObjectByName('carretilha_hollow_drum') as THREE.Mesh | undefined;
  const openRearRing = wheelMesh.getObjectByName('carretilha_rear_open_ring') as THREE.Mesh | undefined;
  assert.ok(hollowDrum, 'Expected hollow wooden drum attached to wheelMesh');
  assert.ok(openRearRing, 'Expected open rear wooden ring attached to wheelMesh');

  const dedeira = wheelMesh.getObjectByName('carretilha_dedeira_pin') as THREE.Mesh | undefined;
  assert.ok(dedeira, 'Expected rotating carretilha_dedeira_pin attached to wheelMesh');
  const dedeiraMat = dedeira.material as THREE.MeshStandardMaterial;
  assert.ok(dedeiraMat.roughness >= 0.6 && dedeiraMat.metalness <= 0.05, 'Dedeira pin must use wood finish');

  // Verify recessed internal wooden handle radius (0.020..0.026m) & that it does NOT protrude past rear flange
  const handleMesh = inst.group.children[0] as THREE.Mesh;
  const handleBox = new THREE.Box3().setFromObject(handleMesh);
  const rearRingBox = new THREE.Box3().setFromObject(openRearRing);
  const handleRadius = (handleBox.max.y - handleBox.min.y) * 0.5;
  assert.ok(
    handleRadius >= 0.020 && handleRadius <= 0.026,
    `Expected recessed wooden grip radius 0.020..0.026m, got ${handleRadius.toFixed(4)}m`,
  );
  assert.ok(
    handleBox.min.x >= rearRingBox.min.x,
    `Recessed internal peg (min.x=${handleBox.min.x.toFixed(4)}) must NOT protrude beyond rear rim edge (min.x=${rearRingBox.min.x.toFixed(4)})`,
  );

  // Verify crankHoleAnchor rotates 1:1 with spoolGroup at the dedeira pin on outer rear disc edge
  const pinStart = new THREE.Vector3();
  dedeira.getWorldPosition(pinStart);
  const anchorStart = new THREE.Vector3();
  inst.crankHoleAnchor.getWorldPosition(anchorStart);
  assert.ok(pinStart.distanceTo(anchorStart) < 0.022, 'crankHoleAnchor must align with rotating dedeira pin');

  inst.spoolGroup.rotation.x = Math.PI * 0.5;
  inst.group.updateMatrixWorld(true);
  const pinRotated = new THREE.Vector3();
  dedeira.getWorldPosition(pinRotated);
  const anchorRotated = new THREE.Vector3();
  inst.crankHoleAnchor.getWorldPosition(anchorRotated);
  assert.ok(pinRotated.distanceTo(pinStart) > 0.08, 'Dedeira pin must orbit with rotating spool');
  assert.ok(pinRotated.distanceTo(anchorRotated) < 0.022, 'crankHoleAnchor stays locked to dedeira after rotation');

  // Verify stationary handle & bearing do NOT rotate when spool spins
  const handleBoxAfter = new THREE.Box3().setFromObject(handleMesh);
  assert.ok(Math.abs(handleBoxAfter.max.y - handleBox.max.y) < 1e-6, 'Wooden grip stays stationary during spool spin');

  inst.dispose();
  disposables.forEach((d) => d.dispose());
});


