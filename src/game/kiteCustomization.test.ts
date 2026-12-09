import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneCustomization,
  computeFrameLayout,
  createDefaultCustomization,
  createSilkShape,
  pushHistoryState,
  redoHistoryState,
  undoHistoryState,
  type UndoRedoHistory,
} from './kiteCustomization';
import { buildBrazilianKite, KITE_PROPORTIONS } from './kiteModel';
import {
  getShopColliders,
  isInsideKiteShop,
  isNearShopCounter,
  KITE_SHOP_BOUNDS,
} from './kiteShopWorld';
import { buildNeighborhoodData, getZoneName, surfaceHeightAt } from './worldLayout';
import { stepPlayer } from './physics';

test('computeFrameLayout reproduces 60:40:38 Brazilian proportions at defaults', () => {
  const cfg = createDefaultCustomization();
  const layout = computeFrameLayout(cfg.frame);

  assert.ok(Math.abs(layout.spineLength - KITE_PROPORTIONS.spineLength) < 1e-6);
  assert.ok(Math.abs(layout.upperWidth - KITE_PROPORTIONS.upperWidth) < 1e-6);
  assert.ok(Math.abs(layout.lowerWidth - KITE_PROPORTIONS.lowerWidth) < 1e-6);
  assert.ok(Math.abs(layout.yTop - KITE_PROPORTIONS.yTop) < 1e-6);
  assert.ok(Math.abs(layout.yUpper - KITE_PROPORTIONS.yUpper) < 1e-6);
  assert.ok(Math.abs(layout.yLower - KITE_PROPORTIONS.yLower) < 1e-6);
  assert.ok(Math.abs(layout.yBot - KITE_PROPORTIONS.yBot) < 1e-6);
});

test('stick length, curvature, thickness, offset, and bico changes alter real 3D geometry', () => {
  const cfg = createDefaultCustomization();
  cfg.frame.spine.lengthCm = 72;
  cfg.frame.upper.lengthCm = 52;
  cfg.frame.upper.curvature = 0.06;
  cfg.frame.lower.offsetY = -0.04;
  cfg.frame.lower.offsetX = 0.025;
  cfg.frame.bicoSizeCm = 22;

  const base = buildBrazilianKite({ scale: 1.5, frameOnly: true });
  const mod = buildBrazilianKite({ scale: 1.5, customization: cfg, frameOnly: true });

  assert.equal(base.silkMesh.visible, false);
  assert.equal(mod.silkMesh.visible, false);
  assert.equal(mod.stickMeshes.length, 3);
  assert.ok(mod.anchors.topTip.y > base.anchors.topTip.y);
  assert.ok(mod.anchors.upperRight.x > base.anchors.upperRight.x);
  assert.ok(mod.anchors.upperRight.z < base.anchors.upperRight.z);
  assert.ok(mod.anchors.lowerCenter.x > 0);
  assert.ok(mod.anchors.lowerCenter.y < base.anchors.lowerCenter.y);

  // White silk preview preserves modified stick anchors and shows silk
  const whitePreview = buildBrazilianKite({
    scale: 1.5,
    customization: cfg,
    frameOnly: false,
    whiteSilkPreview: true,
  });
  assert.equal(whitePreview.silkMesh.visible, true);
  assert.ok(Math.abs(whitePreview.anchors.upperRight.x - mod.anchors.upperRight.x) < 1e-6);

  base.dispose();
  mod.dispose();
  whitePreview.dispose();
});

test('changing bicoSizeCm alters strictly only the uncovered top spine tip without moving horizontal rods or silk', () => {
  const cfgMin = createDefaultCustomization();
  cfgMin.frame.bicoSizeCm = 10;
  const cfgMax = createDefaultCustomization();
  cfgMax.frame.bicoSizeCm = 26;

  const lMin = computeFrameLayout(cfgMin.frame);
  const lMax = computeFrameLayout(cfgMax.frame);

  // Horizontal sticks, bottom tip, widths, curvatures stay 100% invariant
  assert.equal(lMin.yUpper, lMax.yUpper);
  assert.equal(lMin.yLower, lMax.yLower);
  assert.equal(lMin.yBot, lMax.yBot);
  assert.equal(lMin.upperWidth, lMax.upperWidth);
  assert.equal(lMin.lowerWidth, lMax.lowerWidth);
  assert.equal(lMin.upperBow, lMax.upperBow);
  assert.equal(lMin.lowerBow, lMax.lowerBow);
  // Only top tip moves strictly upward by delta bicoSizeCm
  assert.ok(Math.abs(lMax.yTop - lMin.yTop - 0.16) < 1e-6);

  const kMin = buildBrazilianKite({ scale: 1.5, customization: cfgMin });
  const kMax = buildBrazilianKite({ scale: 1.5, customization: cfgMax });
  assert.equal(kMin.anchors.upperLeft.y, kMax.anchors.upperLeft.y);
  assert.equal(kMin.anchors.upperRight.y, kMax.anchors.upperRight.y);
  assert.equal(kMin.anchors.lowerLeft.y, kMax.anchors.lowerLeft.y);
  assert.equal(kMin.anchors.bottomTip.y, kMax.anchors.bottomTip.y);
  assert.ok(kMax.anchors.topTip.y > kMin.anchors.topTip.y);

  // Silk vertex positions stay identical across bicoSizeCm changes!
  const posMin = kMin.silkMesh.geometry.attributes.position.array as Float32Array;
  const posMax = kMax.silkMesh.geometry.attributes.position.array as Float32Array;
  assert.equal(posMin.length, posMax.length);
  for (let i = 0; i < posMin.length; i++) {
    assert.ok(Math.abs(posMin[i] - posMax[i]) < 1e-6);
  }

  // Horizontal sticks stay 100% vertex-identical when only bicoSizeCm changes!
  for (const stickName of ['stick_upper_horizontal', 'stick_lower_horizontal'] as const) {
    const sMin = kMin.stickMeshes.find((m) => m.name === stickName)!;
    const sMax = kMax.stickMeshes.find((m) => m.name === stickName)!;
    const arrMin = sMin.geometry.attributes.position.array as Float32Array;
    const arrMax = sMax.geometry.attributes.position.array as Float32Array;
    assert.equal(arrMin.length, arrMax.length);
    for (let i = 0; i < arrMin.length; i++) {
      assert.ok(Math.abs(arrMin[i] - arrMax[i]) < 1e-6, `${stickName} must not move on bico change`);
    }
  }

  // Central spine stays strictly vertical & straight (|): constant Z axis (no bow/curve) while only maxY rises
  const spineMin = kMin.stickMeshes.find((m) => m.name === 'stick_spine_vertical')!;
  const spineMax = kMax.stickMeshes.find((m) => m.name === 'stick_spine_vertical')!;
  const spMinPos = spineMin.geometry.attributes.position.array as Float32Array;
  const spMaxPos = spineMax.geometry.attributes.position.array as Float32Array;
  const getBounds = (arr: Float32Array) => {
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < arr.length; i += 3) {
      minY = Math.min(minY, arr[i + 1]);
      maxY = Math.max(maxY, arr[i + 1]);
      minZ = Math.min(minZ, arr[i + 2]);
      maxZ = Math.max(maxZ, arr[i + 2]);
    }
    return { minY, maxY, minZ, maxZ };
  };
  const bMin = getBounds(spMinPos);
  const bMax = getBounds(spMaxPos);
  assert.ok(Math.abs(bMin.minY - bMax.minY) < 1e-5, 'spine bottom must remain anchored');
  assert.ok(Math.abs(bMax.maxY - bMin.maxY - 0.16 * 1.5) < 1e-3, 'spine top must grow strictly by delta bico');
  assert.ok(
    Math.abs(bMax.minZ - bMin.minZ) < 1e-5 && Math.abs(bMax.maxZ - bMin.maxZ) < 1e-5,
    'straight spine Z profile must not bow when bico height changes',
  );

  kMin.dispose();
  kMax.dispose();
});

test('undo/redo history stack reverts and restores customization steps accurately', () => {
  const base = createDefaultCustomization();
  let hist: UndoRedoHistory<typeof base> = { past: [], present: base, future: [] };

  const step1 = cloneCustomization(hist.present);
  step1.useClassicSilk = false;
  step1.silkBaseColor = '#22c55e';
  hist = pushHistoryState(hist, step1);

  const step2 = cloneCustomization(hist.present);
  const star = createSilkShape('star', '#facc15');
  step2.shapes.push(star);
  hist = pushHistoryState(hist, step2);

  assert.equal(hist.present.shapes.length, 1);
  hist = undoHistoryState(hist);
  assert.equal(hist.present.shapes.length, 0);
  assert.equal(hist.present.silkBaseColor, '#22c55e');

  hist = redoHistoryState(hist);
  assert.equal(hist.present.shapes.length, 1);
  assert.equal(hist.present.shapes[0].kind, 'star');
});

test('kite shop doorway is walkable, grounded, and counter proximity triggers interaction', () => {
  const world = buildNeighborhoodData();
  assert.equal(
    world.boxColliders.some((b) => b.id === 'col-house-w3-shop'),
    false,
    'Solid exterior shop box must be replaced by walkable interior colliders',
  );
  assert.ok(getShopColliders().length >= 8);

  // Player starts right outside the doorway facing West (+PI/2) and walks straight inside
  const doorMidZ = (KITE_SHOP_BOUNDS.doorMinZ + KITE_SHOP_BOUNDS.doorMaxZ) * 0.5;
  const startX = KITE_SHOP_BOUNDS.maxX + 2.5;
  const player = {
    x: startX,
    y: surfaceHeightAt(startX, doorMidZ),
    z: doorMidZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI / 2, // Facing -X (West into the open shop)
    pitch: 0,
    isGrounded: true,
    coyoteTimer: 0.1,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };

  assert.equal(isNearShopCounter(player), false);

  for (let i = 0; i < 45; i++) {
    stepPlayer(
      player,
      { forward: 1, strafe: 0, sprint: false, jumpPressed: false, jumpHeld: false },
      0.025,
      world.boxColliders,
      world.cylinderColliders,
    );
  }

  assert.equal(isInsideKiteShop(player.x, player.z), true, `Expected inside shop, got x=${player.x}`);
  assert.equal(getZoneName(player.x, player.z), 'Loja de Pipas do Seu Zé');
  assert.ok(Math.abs(player.y - KITE_SHOP_BOUNDS.floorY) < 0.01);
  assert.equal(isNearShopCounter(player), true, 'Expected near counter inside shop');
});

test('downward arch presets curve upper and lower tips downward (-Y) in kite plane without bending backward or altering spine', () => {
  const straightCfg = createDefaultCustomization();
  const archedCfg = createDefaultCustomization();
  archedCfg.frame.upper.archDownCm = 4.6;
  archedCfg.frame.lower.archDownCm = 7.2;

  const straight = buildBrazilianKite({ scale: 2.0, customization: straightCfg });
  const arched = buildBrazilianKite({ scale: 2.0, customization: archedCfg });

  // Center crossing stays pinned to spine at original Y; left/right tips curve downward (-Y), Z unchanged!
  assert.ok(Math.abs(arched.anchors.upperCenter.y - straight.anchors.upperCenter.y) < 1e-6);
  assert.ok(Math.abs(arched.anchors.lowerCenter.y - straight.anchors.lowerCenter.y) < 1e-6);
  assert.ok(arched.anchors.upperLeft.y < straight.anchors.upperLeft.y - 0.08);
  assert.ok(arched.anchors.upperRight.y < straight.anchors.upperRight.y - 0.08);
  assert.ok(arched.anchors.lowerLeft.y < straight.anchors.lowerLeft.y - 0.12);
  assert.ok(arched.anchors.lowerRight.y < straight.anchors.lowerRight.y - 0.12);
  assert.ok(Math.abs(arched.anchors.upperLeft.z - straight.anchors.upperLeft.z) < 1e-6);
  assert.ok(Math.abs(arched.anchors.lowerRight.z - straight.anchors.lowerRight.z) < 1e-6);

  // Spine remains straight and untouched
  assert.ok(Math.abs(arched.anchors.topTip.y - straight.anchors.topTip.y) < 1e-6);
  assert.ok(Math.abs(arched.anchors.bottomTip.y - straight.anchors.bottomTip.y) < 1e-6);
  assert.equal(arched.stickMeshes.length, 3);

  // Silk top boundary follows the downward-arched wing tips smoothly
  const silkPos = arched.silkMesh.geometry.attributes.position;
  let maxEdgeYAtRightTip = -Infinity;
  for (let i = 0; i < silkPos.count; i++) {
    if (silkPos.getX(i) > arched.anchors.upperRight.x - 0.02) {
      maxEdgeYAtRightTip = Math.max(maxEdgeYAtRightTip, silkPos.getY(i));
    }
  }
  assert.ok(
    Math.abs(maxEdgeYAtRightTip - arched.anchors.upperRight.y) < 0.015,
    `Expected silk top right tip to follow arch (${arched.anchors.upperRight.y}), got ${maxEdgeYAtRightTip}`,
  );

  straight.dispose();
  arched.dispose();
});

