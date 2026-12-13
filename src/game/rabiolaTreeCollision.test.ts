import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { WorldObstacleSnagIndex } from './obstacleSnag';
import { KiteRabiola } from './kiteRabiola';
import { KITE_CATALOG, kiteHasRabiola } from './kiteInventory';
import type { KiteModelId } from './kiteCustomization';
import {
  applyObstacleSnagToFlyingKite,
  createInitialKiteState,
  stepKitePhysics,
} from './kitePhysics';
import { createInitialBotSims, stepBotSim } from './kiteBots';
import type { PowerWireSpan } from './kiteLine';
import type { PlayerState, PoleSpec, TreeSpec } from './types';

const flatGround = () => 0;

function makePlayer(x = 0, z = 0): PlayerState {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    isGrounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };
}

function closestDistSegmentPairSq(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  dx: number,
  dy: number,
  dz: number,
): number {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = dx - cx;
  const vy = dy - cy;
  const vz = dz - cz;
  const wx = ax - cx;
  const wy = ay - cy;
  const wz = az - cz;

  const a = ux * ux + uy * uy + uz * uz;
  const b = ux * vx + uy * vy + uz * vz;
  const c = vx * vx + vy * vy + vz * vz;
  const d = ux * wx + uy * wy + uz * wz;
  const e = vx * wx + vy * wy + vz * wz;
  const D = a * c - b * b;

  let sN: number;
  let sD = D;
  let tN: number;
  let tD = D;

  if (D < 1e-8) {
    sN = 0;
    sD = 1;
    tN = e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sN < 0) {
      sN = 0;
      tN = e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = e + b;
      tD = c;
    }
  }

  if (tN < 0) {
    tN = 0;
    if (-d < 0) sN = 0;
    else if (-d > a) sN = sD;
    else {
      sN = -d;
      sD = a;
    }
  } else if (tN > tD) {
    tN = tD;
    if (-d + b < 0) sN = 0;
    else if (-d + b > a) sN = sD;
    else {
      sN = -d + b;
      sD = a;
    }
  }

  const sc = Math.abs(sN) < 1e-8 ? 0 : sN / sD;
  const tc = Math.abs(tN) < 1e-8 ? 0 : tN / tD;
  const rx = wx + sc * ux - tc * vx;
  const ry = wy + sc * uy - tc * vy;
  const rz = wz + sc * uz - tc * vz;
  return rx * rx + ry * ry + rz * rz;
}

test('Rabiola brushing broadleaf trunk, branches, and canopy slides naturally without snap, teleport, clipping, or permanent lock', () => {
  const tree: TreeSpec = {
    id: 'broadleaf-slide-1',
    x: 0,
    z: 0,
    kind: 'mango',
    scale: 1.4,
    rotationY: 0.35,
  };
  const index = new WorldObstacleSnagIndex({
    trees: [tree],
    groundHeightFn: flatGround,
  });

  // Verify canopy collider height matches real tree visual geometry (no ~7m phantom canopy)
  const canopySpheres = index.spheres.filter((s) => s.kind === 'tree_canopy');
  assert.ok(canopySpheres.length >= 3);
  for (const s of canopySpheres) {
    const ry = s.radiusY ?? s.radius;
    assert.ok(s.y + ry <= 5.2 * tree.scale, `Canopy top ${s.y + ry} should match tree visual scale`);
  }

  const rabiola = new KiteRabiola({
    totalLengthMeters: 7.5,
    performanceProfile: 'player',
    randomSeed: 701,
  });
  const anchor = new THREE.Vector3(-6.0, 5.15, 0.25);
  rabiola.resetAt(anchor, new THREE.Vector3(-1, -0.32, 0.05));

  const wind = {
    windX: 2.2,
    windY: 0.05,
    windZ: 0.15,
    kiteVx: 3.4,
    kiteVy: 0.0,
    kiteVz: 0.05,
    desbiquePulse: 0,
    isPulling: true,
    obstacleResolver: index.rabiolaResolver,
  };

  const trunkCaps = index.capsules.filter((c) => c.kind === 'tree_branch');
  let sawTreeContact = false;
  let maxSingleTickStep = 0;
  let maxSingleTickStepNearTree = 0;
  let maxPenetrationIntoTrunkOrBranch = 0;
  let prevAnchorDistToTip = 0;

  const prevPos = new Float32Array(rabiola.getSpinePositions().length);
  prevPos.set(rabiola.getSpinePositions());

  // Sweep kite horizontally over the broadleaf tree so rabiola brushes crown, branches, and trunk
  const dt = 1 / 60;
  for (let step = 0; step < 340; step++) {
    const t = step * dt;
    anchor.x = -6.0 + t * 3.8; // Moves from -6m past 0m to +15.5m
    anchor.y = 5.15 + Math.sin(t * 2.5) * 0.22;
    anchor.z = 0.25 + Math.cos(t * 1.4) * 0.12;

    rabiola.update(anchor, wind, t, dt, flatGround, null, true);

    const pos = rabiola.getSpinePositions();
    const count = rabiola.getSpineCount();
    const tipIdx = (count - 1) * 3;
    const tipRibbon = rabiola.ribbons[Math.floor(rabiola.ribbons.length / 2)];

    for (let i = 0; i < count; i++) {
      const k = i * 3;
      assert.ok(Number.isFinite(pos[k]) && Number.isFinite(pos[k + 1]) && Number.isFinite(pos[k + 2]));
      const jump = Math.hypot(pos[k] - prevPos[k], pos[k + 1] - prevPos[k + 1], pos[k + 2] - prevPos[k + 2]);
      if (step > 2 && jump > maxSingleTickStep) {
        maxSingleTickStep = jump;
      }

      // When passing near the tree, confirm no node snaps or teleports near branches/trunk/canopy
      if (Math.hypot(pos[k], pos[k + 2]) < 2.2) {
        sawTreeContact = true;
        if (step > 2 && jump > maxSingleTickStepNearTree) {
          maxSingleTickStepNearTree = jump;
        }
      }
    }

    // Check segment-to-capsule clearance against trunk & branches (must not clip visually through trunks/branches)
    for (let s = 0; s < count - 1; s++) {
      const a0 = s * 3;
      const b0 = (s + 1) * 3;
      for (const cap of trunkCaps) {
        const dSq = closestDistSegmentPairSq(
          pos[a0],
          pos[a0 + 1],
          pos[a0 + 2],
          pos[b0],
          pos[b0 + 1],
          pos[b0 + 2],
          cap.ax,
          cap.ay,
          cap.az,
          cap.bx,
          cap.by,
          cap.bz,
        );
        const dist = Math.sqrt(dSq);
        const pen = cap.radius - dist;
        if (pen > maxPenetrationIntoTrunkOrBranch) {
          maxPenetrationIntoTrunkOrBranch = pen;
        }
      }
    }

    // Individual ribbons must remain finite & reactive
    assert.ok(
      Number.isFinite(tipRibbon.pos[tipRibbon.pos.length - 3]) &&
        Number.isFinite(tipRibbon.pos[tipRibbon.pos.length - 2]) &&
        Number.isFinite(tipRibbon.pos[tipRibbon.pos.length - 1]),
    );

    prevPos.set(pos);
    prevAnchorDistToTip = Math.hypot(
      pos[tipIdx] - anchor.x,
      pos[tipIdx + 1] - anchor.y,
      pos[tipIdx + 2] - anchor.z,
    );
  }

  assert.ok(sawTreeContact, 'Rabiola should physically traverse the tree contact zone');
  assert.ok(
    maxSingleTickStepNearTree < 0.65,
    `Rabiola nodes near tree must slide smoothly without snapping (max near-tree step was ${maxSingleTickStepNearTree.toFixed(3)}m)`,
  );
  assert.ok(
    maxSingleTickStep < 1.35,
    `Rabiola nodes must never teleport or explode (max step was ${maxSingleTickStep.toFixed(3)}m)`,
  );
  assert.ok(
    maxPenetrationIntoTrunkOrBranch <= 0.04,
    `Rabiola segments must not clip into tree trunk/branches (max penetration ${maxPenetrationIntoTrunkOrBranch.toFixed(4)}m)`,
  );

  // After moving cleanly past the tree (anchor at x = +15m), the rabiola must NOT remain stuck behind at x = 0!
  const finalPos = rabiola.getSpinePositions();
  const finalCount = rabiola.getSpineCount();
  const finalTipX = finalPos[(finalCount - 1) * 3];
  assert.ok(
    finalTipX > anchor.x - 9.0,
    `Rabiola tip should exit tree cleanly and follow kite (anchorX=${anchor.x.toFixed(2)}, tipX=${finalTipX.toFixed(2)})`,
  );
  assert.ok(
    prevAnchorDistToTip <= 8.2,
    `Rabiola must stay physically intact without stretching/snagging (dist=${prevAnchorDistToTip.toFixed(2)}m)`,
  );

  // Confirm ribbons keep fluttering dynamically after exiting the tree
  const watchRibbon = rabiola.ribbons[2];
  const ribbonBefore = watchRibbon.pos[watchRibbon.pos.length - 3];
  for (let s = 0; s < 20; s++) {
    anchor.x += 0.06;
    rabiola.update(anchor, wind, 5.0 + s * dt, dt, flatGround, null, true);
  }
  const ribbonAfter = watchRibbon.pos[watchRibbon.pos.length - 3];
  assert.ok(Math.abs(ribbonAfter - ribbonBefore) > 0.25, 'Ribbons must keep moving normally after clearing tree');

  rabiola.dispose();
});

test('Rabiola slides smoothly along palm trunk, fronds, and crown without freezing or snapping', () => {
  const palm: TreeSpec = {
    id: 'palm-slide-1',
    x: 0,
    z: 0,
    kind: 'palm',
    scale: 1.25,
    rotationY: 0.8,
  };
  const index = new WorldObstacleSnagIndex({
    trees: [palm],
    groundHeightFn: flatGround,
  });

  const rabiola = new KiteRabiola({
    totalLengthMeters: 6.5,
    performanceProfile: 'player',
    randomSeed: 913,
  });
  const anchor = new THREE.Vector3(-2.5, 6.4, 0.1);
  rabiola.resetAt(anchor, new THREE.Vector3(0.4, -0.8, 0.05));

  const dt = 1 / 60;
  let maxJump = 0;
  const prev = new Float32Array(rabiola.getSpinePositions().length);
  prev.set(rabiola.getSpinePositions());

  for (let step = 0; step < 220; step++) {
    const t = step * dt;
    anchor.x = -2.5 + t * 3.1;
    anchor.y = 6.3;
    rabiola.update(
      anchor,
      {
        windX: 2.0,
        windY: 0.0,
        windZ: 0.1,
        kiteVx: 3.1,
        kiteVy: 0,
        kiteVz: 0,
        desbiquePulse: 0,
        isPulling: true,
        obstacleResolver: index.rabiolaResolver,
      },
      t,
      dt,
      flatGround,
      null,
      true,
    );
    const pos = rabiola.getSpinePositions();
    for (let i = 0; i < rabiola.getSpineCount(); i++) {
      const k = i * 3;
      const d = Math.hypot(pos[k] - prev[k], pos[k + 1] - prev[k + 1], pos[k + 2] - prev[k + 2]);
      if (step > 2 && d > maxJump) maxJump = d;
    }
    prev.set(pos);
  }

  assert.ok(maxJump < 0.7, `Palm contact must slide smoothly without jumps (maxJump=${maxJump.toFixed(3)}m)`);
  const tipX = rabiola.getSpinePositions()[(rabiola.getSpineCount() - 1) * 3];
  assert.ok(tipX > anchor.x - 7.5, `Rabiola cleared palm cleanly (anchorX=${anchor.x.toFixed(2)}, tipX=${tipX.toFixed(2)})`);
  rabiola.dispose();
});

test('Flying player and bot kites across all 6 models are NOT jerked or snagged when only rabiola brushes a tree', () => {
  const tree: TreeSpec = {
    id: 'broadleaf-flight-guard',
    x: 0,
    z: 0,
    kind: 'ipe',
    scale: 1.3,
    rotationY: 0,
  };
  const index = new WorldObstacleSnagIndex({
    trees: [tree],
    groundHeightFn: flatGround,
  });

  const allModels: Array<{ modelId: KiteModelId; rabiolaMeters: number; kiteScale: number }> = [
    { modelId: 'tradicional', rabiolaMeters: 6, kiteScale: 2.2 }, // Pipa
    { modelId: 'tradicional', rabiolaMeters: 18, kiteScale: 3.1 }, // Pipão
    { modelId: 'peixinho', rabiolaMeters: 4, kiteScale: 2.0 },
    { modelId: 'flechinha', rabiolaMeters: 4, kiteScale: 1.9 },
    { modelId: 'raia', rabiolaMeters: 0, kiteScale: 2.2 },
    { modelId: 'raia_veloster', rabiolaMeters: 0, kiteScale: 2.3 },
  ];

  for (const cfg of allModels) {
    assert.equal(
      kiteHasRabiola(cfg.modelId),
      cfg.rabiolaMeters > 0,
      `${cfg.modelId} rabiola capability should match catalog`,
    );

    const player = makePlayer(0, 26);
    const kite = createInitialKiteState(player);
    kite.mode = 'flying';
    kite.x = 0.2;
    kite.y = 8.4; // Body clearly above tree crown top
    kite.z = 0.0;
    kite.vx = 1.6;
    kite.vy = 0.1;
    kite.vz = 0.0;

    let rabPos: Float32Array | null = null;
    let rabCount = 0;
    let rabiola: KiteRabiola | null = null;

    if (cfg.rabiolaMeters > 0) {
      rabiola = new KiteRabiola({
        totalLengthMeters: cfg.rabiolaMeters,
        performanceProfile: 'player',
        randomSeed: 303,
      });
      // Build spine passing right through the tree branches & canopy while kite body stays high and clear
      const anchor = new THREE.Vector3(kite.x, kite.y - 0.5, kite.z);
      rabiola.resetAt(anchor, new THREE.Vector3(0, -1, 0));
      const pos = rabiola.getSpinePositions();
      const cnt = rabiola.getSpineCount();
      for (let i = 0; i < cnt; i++) {
        const u = i / Math.max(1, cnt - 1);
        pos[i * 3] = 0.15;
        pos[i * 3 + 1] = anchor.y - u * Math.min(cfg.rabiolaMeters, 6.2);
        pos[i * 3 + 2] = 0.05;
      }
      rabiola.update(
        anchor,
        {
          windX: 1.4,
          windY: 0,
          windZ: 0,
          kiteVx: kite.vx,
          kiteVy: kite.vy,
          kiteVz: kite.vz,
          desbiquePulse: 0,
          isPulling: false,
          obstacleResolver: index.rabiolaResolver,
        },
        0.1,
        1 / 60,
        flatGround,
        null,
        true,
      );
      rabPos = rabiola.getSpinePositions();
      rabCount = rabiola.getSpineCount();
    }

    // Both player & bot flying checks use ignoreRabiolaTreeSnag: true
    const hit = index.detectKiteSnag({
      x: kite.x,
      y: kite.y,
      z: kite.z,
      vx: kite.vx,
      vy: kite.vy,
      vz: kite.vz,
      yaw: kite.yaw,
      pitch: kite.pitch,
      roll: kite.roll,
      kiteScale: cfg.kiteScale,
      modelId: cfg.modelId,
      rabiolaPositions: rabPos,
      rabiolaNodeCount: rabCount,
      rabiolaMeters: cfg.rabiolaMeters,
      groundHeightFn: flatGround,
      ignoreRabiolaTreeSnag: true,
    });
    assert.equal(hit, null, `${cfg.modelId} flying kite must NOT snag when only rabiola brushes tree`);

    // Step kite physics & verify body is NOT jerked toward tree
    const startY = kite.y;
    stepKitePhysics(
      kite,
      player,
      {
        isPulling: false,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 0,
        modelId: cfg.modelId,
      },
      0.5,
      1 / 60,
      flatGround,
    );
    assert.equal(kite.obstacleSnagged, false);
    assert.ok(kite.y > startY - 1.0, `${cfg.modelId} body must stay flying freely without tree yank`);
    rabiola?.dispose();
  }

  // Also verify BotSim flying near tree does not get body-snagged by rabiola contact
  const bots = createInitialBotSims();
  assert.ok(bots.length >= 1);
  const b = bots.find((item) => item.rabiolaMeters > 0) ?? bots[0];
  b.kite.mode = 'flying';
  b.kite.x = 0.2;
  b.kite.y = 8.4;
  b.kite.z = 0;
  b.kite.obstacleSnagged = false;
  stepBotSim(b, 0.2, 1 / 60, false, flatGround);
  const botHit = index.detectKiteSnag({
    x: b.kite.x,
    y: b.kite.y,
    z: b.kite.z,
    vx: b.kite.vx,
    vy: b.kite.vy,
    vz: b.kite.vz,
    yaw: b.kite.yaw,
    pitch: b.kite.pitch,
    roll: b.kite.roll,
    kiteScale: b.kiteScale,
    modelId: b.modelId,
    rabiolaPositions: new Float32Array([0.2, 7.8, 0, 0.2, 5.8, 0, 0.2, 4.0, 0, 0.2, 2.5, 0]),
    rabiolaNodeCount: 4,
    rabiolaMeters: b.rabiolaMeters,
    groundHeightFn: flatGround,
    ignoreRabiolaTreeSnag: true,
  });
  assert.equal(botHit, null, 'Flying bot must also not snag on tree via rabiola');
  assert.equal(KITE_CATALOG.raia.hasRabiola, false);
});

test('Power wire snagging and cut-kite tree snagging remain completely preserved', () => {
  const poles: PoleSpec[] = [
    { id: 'wire-pole-a', x: -10, z: 0, rotationY: Math.PI * 0.5, baseY: 0, hasTransformer: false },
    { id: 'wire-pole-b', x: 10, z: 0, rotationY: Math.PI * 0.5, baseY: 0, hasTransformer: false },
  ];
  const wire: PowerWireSpan = {
    ax: -10,
    ay: 8.2,
    az: 0.5,
    mx: 0,
    my: 7.7,
    mz: 0.5,
    bx: 10,
    by: 8.2,
    bz: 0.5,
  };
  const tree: TreeSpec = {
    id: 'cut-tree-1',
    x: 20,
    z: 0,
    kind: 'mango',
    scale: 1.2,
    rotationY: 0,
  };
  const index = new WorldObstacleSnagIndex({
    poles,
    powerWireSpans: [wire],
    trees: [tree],
    groundHeightFn: flatGround,
  });

  // 1. Flying kite body hitting power wire STILL snags even with ignoreRabiolaTreeSnag: true
  const wireHit = index.detectKiteSnag({
    x: 0,
    y: 7.72,
    z: 0.5,
    vx: 2,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.1,
    roll: 0,
    kiteScale: 2.2,
    modelId: 'tradicional',
    ignoreRabiolaTreeSnag: true,
  });
  assert.ok(wireHit && wireHit.snagKind === 'power_wire', 'Power wire collision rule must remain intact');
  const k = createInitialKiteState(makePlayer(0, 25));
  k.mode = 'flying';
  applyObstacleSnagToFlyingKite(k, wireHit, flatGround);
  assert.equal(k.obstacleSnagged, true);
  assert.equal(k.snagKind, 'power_wire');

  // 2. Cut kite falling with rabiola into a tree STILL snags when ignoreRabiolaTreeSnag is omitted (false)
  const cutRabHit = index.detectKiteSnag({
    x: 20,
    y: 8.0,
    z: 0,
    yaw: 0,
    pitch: 0.2,
    roll: 0,
    kiteScale: 2.2,
    rabiolaPositions: new Float32Array([20, 7.2, 0, 20, 5.2, 0, 20, 3.8, 0.2, 20, 2.5, 0.4]),
    rabiolaNodeCount: 4,
  });
  assert.ok(
    cutRabHit && (cutRabHit.snagKind === 'tree_branch' || cutRabHit.snagKind === 'tree_canopy'),
    'Cut-kite tree snagging for marimba recovery must remain intact',
  );
});
