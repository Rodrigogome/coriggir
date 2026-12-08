import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInitialBambooRigPhysicsState,
  extractTreeSolidCapsules,
  resolveBambooPoleWorldCollision,
  stepBambooCutKiteInteraction,
  stepBambooRigPhysics,
} from './bambooPhysics.ts';
import {
  canRecoverCutKite,
  stepCutKiteGlideFall,
  stepCutKiteLineDrag,
  type CutKiteEntityState,
} from './kiteCruzo.ts';
import { createDefaultCustomization } from './kiteCustomization.ts';
import { buyBambooFromShop, createInitialInventoryState } from './kiteInventory.ts';
import { BAMBOO_CATALOG, getBambooSpecById } from './shopCatalog.ts';
import type { BoxCollider, CylinderCollider, TreeSpec } from './types.ts';

const flatGround = () => 10;

function pointToSegDist(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq)) : 0;
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t), pz - (az + abz * t));
}

test('bamboo catalog defines 3 distinct sizes, weights, and shop purchase economy', () => {
  const small = getBambooSpecById('bambu-pequeno')!;
  const med = getBambooSpecById('bambu-medio')!;
  const large = getBambooSpecById('bambu-grande')!;

  assert.equal(BAMBOO_CATALOG.length, 3);
  assert.ok(small.price < med.price && med.price < large.price);
  assert.ok(small.reachMeters < med.reachMeters && med.reachMeters < large.reachMeters);
  assert.ok(small.weightKg < med.weightKg && med.weightKg < large.weightKg);
  assert.ok(small.flexDroopM < med.flexDroopM && med.flexDroopM < large.flexDroopM);

  const inv = createInitialInventoryState();
  inv.coins = 100;
  const bought = buyBambooFromShop(inv, 'bambu-medio');
  assert.equal(bought.error, null);
  assert.equal(bought.boughtBambooId, 'bambu-medio');
  assert.equal(bought.state.coins, 100 - med.price);
  assert.equal(bought.state.equippedBambooId, 'bambu-medio');
  assert.ok(bought.state.ownedBamboos.includes('bambu-medio'));
});

test('large bamboo exhibits stronger inertia lag and droop than small bamboo', () => {
  const small = getBambooSpecById('bambu-pequeno')!;
  const large = getBambooSpecById('bambu-grande')!;

  const stSmall = createInitialBambooRigPhysicsState();
  const stLarge = createInitialBambooRigPhysicsState();

  // Initialize at yaw = 0
  stepBambooRigPhysics(stSmall, {
    spec: small,
    playerX: 0,
    playerY: 10,
    playerZ: 0,
    playerYaw: 0,
    playerPitch: 0.4,
    eyeHeight: 1.65,
    walkDistance: 0,
    playerHorizSpeed: 0,
    isGrounded: true,
    trees: [],
    boxColliders: [],
    cylinderColliders: [],
    groundHeightFn: flatGround,
    dt: 0.016,
  });
  stepBambooRigPhysics(stLarge, {
    spec: large,
    playerX: 0,
    playerY: 10,
    playerZ: 0,
    playerYaw: 0,
    playerPitch: 0.4,
    eyeHeight: 1.65,
    walkDistance: 0,
    playerHorizSpeed: 0,
    isGrounded: true,
    trees: [],
    boxColliders: [],
    cylinderColliders: [],
    groundHeightFn: flatGround,
    dt: 0.016,
  });

  // Turn player sharply by 0.8 rad and compare how much each pole lags behind target yaw
  for (let i = 0; i < 4; i++) {
    stepBambooRigPhysics(stSmall, {
      spec: small,
      playerX: 0,
      playerY: 10,
      playerZ: 0,
      playerYaw: 0.8,
      playerPitch: 0.4,
      eyeHeight: 1.65,
      walkDistance: 0,
      playerHorizSpeed: 0,
      isGrounded: true,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      groundHeightFn: flatGround,
      dt: 0.016,
    });
    stepBambooRigPhysics(stLarge, {
      spec: large,
      playerX: 0,
      playerY: 10,
      playerZ: 0,
      playerYaw: 0.8,
      playerPitch: 0.4,
      eyeHeight: 1.65,
      walkDistance: 0,
      playerHorizSpeed: 0,
      isGrounded: true,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      groundHeightFn: flatGround,
      dt: 0.016,
    });
  }

  assert.ok(
    stSmall.currentYaw > stLarge.currentYaw,
    `Small light bamboo (${stSmall.currentYaw.toFixed(3)}) must track yaw faster than heavy large bamboo (${stLarge.currentYaw.toFixed(3)})`,
  );
  assert.ok(
    Math.abs(stLarge.bendY) > Math.abs(stSmall.bendY),
    'Large bamboo must droop more under gravity than small bamboo',
  );
});

test('bamboo pole collides solidly with tree trunks, buildings, utility poles, and terrain floor without clipping', () => {
  const tree: TreeSpec = {
    id: 'test-tree',
    x: 0,
    z: -5,
    kind: 'mango',
    scale: 1.8,
    rotationY: 0.3,
    baseY: 10,
  };
  const caps = extractTreeSolidCapsules(tree, flatGround);

  // Aim straight through tree trunk center at y=11.8
  const base = { x: 0, y: 11.8, z: 0 };
  const desiredTip = { x: 0, y: 11.8, z: -11.5 };
  const treeHit = resolveBambooPoleWorldCollision(
    base,
    desiredTip,
    0.025,
    [tree],
    [],
    [],
    flatGround,
  );
  assert.equal(treeHit.collided, true);
  assert.equal(treeHit.collidedKind, 'tree_wood');
  assert.ok(treeHit.blockedFraction < 0.55, 'Pole must stop before passing through trunk');
  assert.ok(treeHit.resolvedTip.z > tree.z, 'Resolved tip must stop in front of trunk center');

  // Verify zero sample points along [base -> resolvedTip] penetrate any solid trunk/bough capsule
  for (let s = 1; s <= 25; s++) {
    const t = s / 25;
    const px = base.x + (treeHit.resolvedTip.x - base.x) * t;
    const py = base.y + (treeHit.resolvedTip.y - base.y) * t;
    const pz = base.z + (treeHit.resolvedTip.z - base.z) * t;
    for (const c of caps) {
      const d = pointToSegDist(px, py, pz, c.ax, c.ay, c.az, c.bx, c.by, c.bz);
      assert.ok(d >= c.radius - 0.01, `Bamboo sample penetrated trunk capsule (${d.toFixed(3)} < ${c.radius.toFixed(3)})`);
    }
  }

  // Building BoxCollider check
  const box: BoxCollider = { id: 'wall', minX: -2, maxX: 2, minY: 10, maxY: 15, minZ: -6, maxZ: -4 };
  const wallHit = resolveBambooPoleWorldCollision(base, desiredTip, 0.025, [], [box], [], flatGround);
  assert.equal(wallHit.collided, true);
  assert.equal(wallHit.collidedKind, 'structure');
  assert.ok(wallHit.resolvedTip.z >= box.maxZ, 'Pole must not penetrate solid wall collider');

  // Utility pole CylinderCollider check
  const poleCol: CylinderCollider = { id: 'pole', x: 0, z: -4, radius: 0.25, minY: 10, maxY: 20 };
  const cylHit = resolveBambooPoleWorldCollision(base, desiredTip, 0.025, [], [], [poleCol], flatGround);
  assert.equal(cylHit.collided, true);
  assert.equal(cylHit.collidedKind, 'structure');
  assert.ok(cylHit.resolvedTip.z >= poleCol.z + poleCol.radius);

  // Terrain floor check (aim downward into ground)
  const floorHit = resolveBambooPoleWorldCollision(
    { x: 0, y: 11.5, z: 0 },
    { x: 0, y: 5.0, z: -4.0 },
    0.025,
    [],
    [],
    [],
    flatGround,
  );
  assert.equal(floorHit.collided, true);
  assert.equal(floorHit.collidedKind, 'ground');
  assert.ok(floorHit.resolvedTip.y >= 10.02, 'Bamboo tip must not go below terrain ground');
});

test('contact-based untangling respects pole reach, leaves kite falling physically (no teleport), and preserves [T]/[E] recovery', () => {
  const small = getBambooSpecById('bambu-pequeno')!;
  const large = getBambooSpecById('bambu-grande')!;

  const highTree: TreeSpec = {
    id: 'tall-ipe',
    x: 0,
    z: -6,
    kind: 'ipe',
    scale: 2.5,
    rotationY: 0,
    baseY: 10,
  };

  const cutKite: CutKiteEntityState = {
    cutId: 'snag-test-1',
    botId: 'bot-1',
    botName: 'Juninho',
    modelId: 'tradicional',
    kiteName: 'Pipão Amarela',
    customization: createDefaultCustomization(),
    rabiolaMeters: 4,
    x: 0.8,
    y: 19.2, // 9.2m above ground — beyond small 4.8m bamboo, within large 12.0m bamboo
    z: -6.0,
    vx: 0,
    vy: -1.5,
    vz: 0,
    yaw: 0.2,
    pitch: 0.5,
    roll: 0,
    cutElapsed: 2,
    hasLanded: false,
    collected: false,
    swayPhase: 0.3,
    ageAfterLanding: 0,
    trailingLineMeters: 7.5,
  };

  // Let cut kite snag into highTree canopy
  for (let i = 0; i < 30 && !cutKite.treeSnagged; i++) {
    stepCutKiteGlideFall(cutKite, { x: 0.1, y: 0, z: 0.1 }, 0.04, flatGround, [highTree]);
  }
  assert.equal(cutKite.treeSnagged, true);
  assert.equal(cutKite.snagLineCaughtOnBranch, true);
  assert.ok(cutKite.snagBranchPoint);

  const playerBase = { x: 0.8, y: 11.4, z: -2.0 };
  const dirX = cutKite.x - playerBase.x;
  const dirY = cutKite.y - playerBase.y;
  const dirZ = cutKite.z - playerBase.z;
  const dist = Math.hypot(dirX, dirY, dirZ);

  // 1) Small bamboo (4.8m) cannot reach ~8.8m away kite
  const shortTip = {
    x: playerBase.x + (dirX / dist) * small.lengthMeters,
    y: playerBase.y + (dirY / dist) * small.lengthMeters,
    z: playerBase.z + (dirZ / dist) * small.lengthMeters,
  };
  const shortRes = stepBambooCutKiteInteraction(
    [{ cutState: cutKite }],
    small,
    playerBase,
    shortTip,
    { x: 0, y: 0, z: 0 },
    0,
    true,
    0.016,
    1.0,
  );
  assert.equal(shortRes.touching, false);
  assert.equal(shortRes.freedKite, null);
  assert.ok(shortRes.tooHighNeededMeters && shortRes.tooHighNeededMeters > small.reachMeters);
  assert.equal(cutKite.treeSnagged, true);

  // 2) Large bamboo (11.5m) reaches kite; touching + sweeping/poking builds untangle progress and shoves kite!
  const longTip = {
    x: playerBase.x + (dirX / dist) * Math.min(large.lengthMeters, dist),
    y: playerBase.y + (dirY / dist) * Math.min(large.lengthMeters, dist),
    z: playerBase.z + (dirZ / dist) * Math.min(large.lengthMeters, dist),
  };

  let freed = false;
  let sawPartialProgress = false;
  for (let step = 0; step < 30; step++) {
    const poke = step % 8 === 0;
    const sweptTip = {
      x: longTip.x + Math.sin(step * 0.5) * 0.25,
      y: longTip.y + Math.cos(step * 0.5) * 0.18,
      z: longTip.z,
    };
    const res = stepBambooCutKiteInteraction(
      [{ cutState: cutKite }],
      large,
      playerBase,
      sweptTip,
      { x: 2.2, y: 1.1, z: 0 },
      2.5,
      poke,
      0.04,
      1.0 + step * 0.04,
    );
    if (res.touching && !res.freedKite && res.untangleProgressPct > 0 && res.untangleProgressPct < 100) {
      sawPartialProgress = true;
    }
    if (res.freedKite) {
      freed = true;
      break;
    }
    stepCutKiteGlideFall(cutKite, { x: 0.1, y: 0, z: 0.1 }, 0.04, flatGround, [highTree]);
  }

  assert.equal(sawPartialProgress, true, 'Untangling must progress via contact & motion rather than instant pop');
  assert.equal(freed, true, 'Sustained pole contact & motion must untangle the kite');
  assert.equal(cutKite.treeSnagged, false);
  assert.equal(cutKite.collected, false, 'Freed kite must NOT teleport directly into inventory');
  assert.ok(cutKite.y > 11.0, 'Freed kite must start high and fall physically under gravity');

  // Step fall — if trailing line caught on high branch, either [T] slides line off or kite descends on tether
  for (let i = 0; i < 60; i++) {
    stepCutKiteGlideFall(cutKite, { x: 0.1, y: 0, z: 0.1 }, 0.04, flatGround, [highTree]);
  }
  if (!cutKite.hasLanded && cutKite.snagLineCaughtOnBranch) {
    // Player pulls [T] to slide caught line off branch so kite finishes falling to ground
    const dragRes = stepCutKiteLineDrag(cutKite, cutKite.x, cutKite.z, flatGround, 0.04);
    assert.equal(dragRes.blockedBySnag, false);
    for (let i = 0; i < 80 && !cutKite.hasLanded; i++) {
      stepCutKiteGlideFall(cutKite, { x: 0.1, y: 0, z: 0.1 }, 0.04, flatGround, [highTree]);
    }
  }
  assert.equal(cutKite.hasLanded, true, 'Freed kite must land physically on the ground');
  assert.equal(
    canRecoverCutKite(cutKite, { x: cutKite.x, y: flatGround(), z: cutKite.z }),
    true,
    'Once landed, kite is collected via existing [E] recovery system',
  );
});
