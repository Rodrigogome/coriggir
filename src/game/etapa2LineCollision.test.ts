import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CutTrailingLineSim,
  DetachedLinePieceEntity,
  KiteLineSimulation,
  type PowerWireSpan,
} from './kiteLine';
import {
  createInitialKiteState,
  stepKitePhysics,
} from './kitePhysics';
import { createInitialPlayerState } from './physics';
import {
  createCutKiteFromPlayerState,
  stepCutKiteGlideFall,
} from './kiteCruzo';
import { KiteBotWorldManager } from './kiteBots';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import type { BotPlacementSpec, TreeSpec } from './types';

function segToSegDistSq(
  p1x: number, p1y: number, p1z: number,
  q1x: number, q1y: number, q1z: number,
  p2x: number, p2y: number, p2z: number,
  q2x: number, q2y: number, q2z: number,
): number {
  const d1x = q1x - p1x;
  const d1y = q1y - p1y;
  const d1z = q1z - p1z;
  const d2x = q2x - p2x;
  const d2y = q2y - p2y;
  const d2z = q2z - p2z;
  const rx = p1x - p2x;
  const ry = p1y - p2y;
  const rz = p1z - p2z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;
  let s = 0;
  let t = 0;
  if (a > 1e-8 || e > 1e-8) {
    if (a <= 1e-8) {
      t = Math.max(0, Math.min(1, f / e));
    } else {
      const c = d1x * rx + d1y * ry + d1z * rz;
      if (e <= 1e-8) {
        s = Math.max(0, Math.min(1, -c / a));
      } else {
        const b = d1x * d2x + d1y * d2y + d1z * d2z;
        const denom = a * e - b * b;
        s = Math.abs(denom) > 1e-10 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0;
        t = (b * s + f) / e;
        if (t < 0) {
          t = 0;
          s = Math.max(0, Math.min(1, -c / a));
        } else if (t > 1) {
          t = 1;
          s = Math.max(0, Math.min(1, (b - c) / a));
        }
      }
    }
  }
  const dx = p1x + d1x * s - (p2x + d2x * t);
  const dy = p1y + d1y * s - (p2y + d2y * t);
  const dz = p1z + d1z * s - (p2z + d2z * t);
  return dx * dx + dy * dy + dz * dz;
}

function minLineDistToSegment(
  sim: KiteLineSimulation,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
): number {
  let minSq = Infinity;
  for (let i = 0; i < sim.nodeCount - 1; i++) {
    const i0 = i * 3;
    const i1 = (i + 1) * 3;
    const dSq = segToSegDistSq(
      sim.positions[i0], sim.positions[i0 + 1], sim.positions[i0 + 2],
      sim.positions[i1], sim.positions[i1 + 1], sim.positions[i1 + 2],
      ax, ay, az, bx, by, bz,
    );
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

function lineYAtZ(sim: KiteLineSimulation, targetZ: number): number | null {
  for (let i = 0; i < sim.nodeCount - 1; i++) {
    const z0 = sim.positions[i * 3 + 2];
    const z1 = sim.positions[(i + 1) * 3 + 2];
    if ((z0 >= targetZ && z1 <= targetZ) || (z0 <= targetZ && z1 >= targetZ)) {
      const denom = z1 - z0;
      const t = Math.abs(denom) > 1e-6 ? (targetZ - z0) / denom : 0.5;
      const y0 = sim.positions[i * 3 + 1];
      const y1 = sim.positions[(i + 1) * 3 + 1];
      return y0 + (y1 - y0) * Math.max(0, Math.min(1, t));
    }
  }
  return null;
}

test('1. Player line colliding with a tree trunk bends around wood without passing through and transmits snag tension', () => {
  const sim = new KiteLineSimulation(29);
  const reelExit = { x: 0.15, y: 1.4, z: 12 };
  const kiteAttach = { x: -0.15, y: 2.2, z: -6 };
  sim.resetConnected(reelExit, kiteAttach, 0.18);

  const trees: TreeSpec[] = [
    { id: 'mango-trunk', kind: 'mango', x: 0, z: 3, scale: 1.4, rotationY: 0, baseY: 0 },
  ];

  for (let i = 0; i < 36; i++) {
    sim.step({
      reelExit,
      kiteAttach,
      connectedToKite: true,
      lineLength: 24,
      tension: 0.55,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: true,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0.3,
      windY: 0,
      windZ: -2.0,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.025,
      dt: 0.025,
      groundHeightFn: () => 0,
      trees,
    });
  }

  // Trunk lower-to-upper core axis around (0, 0..3.0, 3) has radius ~0.31..0.50m
  const minDistToTrunk = minLineDistToSegment(sim, 0, 0.2, 3, 0.08, 2.8, 3);
  assert.ok(minDistToTrunk >= 0.25, `Line must clear tree trunk wood cleanly (minDist=${minDistToTrunk.toFixed(3)})`);

  let maxAbsX = 0;
  for (let i = 1; i < sim.nodeCount - 1; i++) {
    maxAbsX = Math.max(maxAbsX, Math.abs(sim.positions[i * 3]));
  }
  assert.ok(maxAbsX > 0.32, `Line must bend physically around the trunk (maxAbsX=${maxAbsX.toFixed(3)})`);
  assert.equal(sim.obstacleContact.collided, true);
  assert.equal(sim.obstacleContact.snagged, true);
  assert.equal(sim.obstacleContact.contactKind, 'tree_branch');
  assert.ok(sim.obstacleContact.snagPoint !== null);

  // Verify bent-path tension transmission to kite physics
  const player = createInitialPlayerState();
  player.x = reelExit.x;
  player.y = 0;
  player.z = reelExit.z;
  const kite = createInitialKiteState(player);
  kite.x = kiteAttach.x;
  kite.y = kiteAttach.y;
  kite.z = kiteAttach.z;
  kite.lineLength = Math.hypot(
    sim.obstacleContact.snagPoint!.x - reelExit.x,
    sim.obstacleContact.snagPoint!.y - reelExit.y,
    sim.obstacleContact.snagPoint!.z - reelExit.z,
  ) + Math.hypot(
    kite.x - sim.obstacleContact.snagPoint!.x,
    kite.y - sim.obstacleContact.snagPoint!.y,
    kite.z - sim.obstacleContact.snagPoint!.z,
  ) - 0.6;
  kite.vx = -2.0;
  kite.vz = -4.0;
  stepKitePhysics(
    kite,
    player,
    { isPulling: true, reelInSteps: 0, letOutSteps: 0, lineObstacleContact: sim.obstacleContact },
    1.0,
    0.03,
    () => 0,
  );
  assert.ok(kite.tension > 0.35, `Snagged bent line must transmit high tension to kite (${kite.tension.toFixed(3)})`);
});

test('2. Player line passing through a tree canopy wraps smoothly around the outside without exiting the opposite side', () => {
  const sim = new KiteLineSimulation(29);
  const reelExit = { x: 0, y: 1.4, z: 16 };
  const kiteAttach = { x: 0, y: 8.6, z: -12 };
  sim.resetConnected(reelExit, kiteAttach, 0.2);

  // Mango canopy center at (0, 3.48*1.4=4.872, 2), rx=rz=3.276, ry=2.128
  const trees: TreeSpec[] = [
    { id: 'mango-canopy', kind: 'mango', x: 0, z: 2, scale: 1.4, rotationY: 0, baseY: 0 },
  ];

  for (let i = 0; i < 36; i++) {
    sim.step({
      reelExit,
      kiteAttach,
      connectedToKite: true,
      lineLength: 34,
      tension: 0.45,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0.4,
      windY: 0,
      windZ: -2.0,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.025,
      dt: 0.025,
      groundHeightFn: () => 0,
      trees,
    });
  }

  const cx = 0;
  const cy = 3.48 * 1.4;
  const cz = 2;
  const rx = 2.34 * 1.4;
  const ry = 1.52 * 1.4;
  const rz = 2.34 * 1.4;

  let minEllipNorm = Infinity;
  for (let i = 0; i < sim.nodeCount - 1; i++) {
    const i0 = i * 3;
    const i1 = (i + 1) * 3;
    for (const alpha of [0, 0.5, 1]) {
      const px = sim.positions[i0] + (sim.positions[i1] - sim.positions[i0]) * alpha;
      const py = sim.positions[i0 + 1] + (sim.positions[i1 + 1] - sim.positions[i0 + 1]) * alpha;
      const pz = sim.positions[i0 + 2] + (sim.positions[i1 + 2] - sim.positions[i0 + 2]) * alpha;
      const norm = Math.hypot((px - cx) / rx, (py - cy) / ry, (pz - cz) / rz);
      if (norm < minEllipNorm) minEllipNorm = norm;
    }
  }

  assert.ok(minEllipNorm >= 0.96, `No segment/midpoint may pass through canopy interior (minEllipNorm=${minEllipNorm.toFixed(3)})`);
  assert.equal(sim.obstacleContact.collided, true);
  assert.equal(sim.obstacleContact.snagged, true);
  assert.equal(sim.obstacleContact.contactKind, 'tree_branch');
});

test('3. Player line collides physically with tilted coconut palm trunk and palm frond crown', () => {
  const palmTree: TreeSpec = {
    id: 'palm-test',
    kind: 'palm',
    x: 0,
    z: 2,
    scale: 1.35,
    rotationY: Math.PI * 0.25,
    baseY: 0,
  };

  // (a) Mid-upper tilted palm trunk hit
  const trunkSim = new KiteLineSimulation(29);
  const sinR = Math.sin(palmTree.rotationY);
  const cosR = Math.cos(palmTree.rotationY);
  const stemMidX = sinR * 0.42 * 1.35;
  const stemMidZ = 2 + cosR * 0.42 * 1.35;
  const reelA = { x: stemMidX + 0.08, y: 1.4, z: 10 };
  const kiteA = { x: stemMidX - 0.08, y: 7.4, z: -6 };
  trunkSim.resetConnected(reelA, kiteA, 0.15);

  for (let i = 0; i < 32; i++) {
    trunkSim.step({
      reelExit: reelA,
      kiteAttach: kiteA,
      connectedToKite: true,
      lineLength: 22,
      tension: 0.5,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: true,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0.2,
      windY: 0,
      windZ: -1.8,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.025,
      dt: 0.025,
      groundHeightFn: () => 0,
      trees: [palmTree],
    });
  }

  const distPalmUpperTrunk = minLineDistToSegment(
    trunkSim,
    sinR * 0.14 * 1.35, 3.15 * 1.35, 2 + cosR * 0.14 * 1.35,
    sinR * 0.70 * 1.35, 6.18 * 1.35, 2 + cosR * 0.70 * 1.35,
  );
  assert.ok(distPalmUpperTrunk >= 0.22, `Line must not penetrate curved palm trunk (${distPalmUpperTrunk.toFixed(3)})`);
  assert.equal(trunkSim.obstacleContact.collided, true);
  assert.equal(trunkSim.obstacleContact.snagged, true);
  assert.equal(trunkSim.obstacleContact.contactKind, 'tree_branch');

  // (b) Palm crown hit
  const crownSim = new KiteLineSimulation(29);
  const crownX = sinR * 0.70 * 1.35;
  const crownY = 6.08 * 1.35;
  const crownZ = 2 + cosR * 0.70 * 1.35;
  const reelB = { x: crownX, y: 1.4, z: 14 };
  const kiteB = { x: crownX, y: 13.5, z: -10 };
  crownSim.resetConnected(reelB, kiteB, 0.2);

  for (let i = 0; i < 30; i++) {
    crownSim.step({
      reelExit: reelB,
      kiteAttach: kiteB,
      connectedToKite: true,
      lineLength: 32,
      tension: 0.4,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0.3,
      windY: 0,
      windZ: -2.0,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.025,
      dt: 0.025,
      groundHeightFn: () => 0,
      trees: [palmTree],
    });
  }
  assert.equal(crownSim.obstacleContact.collided, true);
  assert.equal(crownSim.obstacleContact.snagged, true);
  assert.equal(crownSim.obstacleContact.contactKind, 'tree_branch');
});

test('4. Player line collides continuously with utility pole power wires (supports swept fast motion and bends without crossing)', () => {
  const wires: PowerWireSpan[] = [
    {
      ax: -14, ay: 8.22, az: 0,
      mx: 0, my: 7.7, mz: 0,
      bx: 14, by: 8.22, bz: 0,
    },
  ];

  // (a) Slow lowering across the wire -> rests & bends on wire
  const sim = new KiteLineSimulation(29);
  const reelExit = { x: 0, y: 1.4, z: 10 };
  let kiteAttach = { x: 0, y: 14.5, z: -10 };
  sim.resetConnected(reelExit, kiteAttach, 0.15);

  for (let i = 0; i < 60; i++) {
    // Lower kite from y=14.5 down to y=9.2 so chord drops onto wire at y=7.7
    const t = Math.min(1, i / 25);
    kiteAttach = { x: 0, y: 14.5 - t * 5.3, z: -10 };
    sim.step({
      reelExit,
      kiteAttach,
      connectedToKite: true,
      lineLength: 26,
      tension: 0.52,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: true,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0,
      windY: 0,
      windZ: -1.5,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.025,
      dt: 0.025,
      groundHeightFn: () => 0,
      powerWireSpans: wires,
    });
  }

  const yAtWireZ = lineYAtZ(sim, 0);
  assert.ok(yAtWireZ !== null && yAtWireZ >= 7.68, `Line must bend OVER the power wire, not cross beneath it (yAtWireZ=${yAtWireZ?.toFixed(3)})`);
  assert.equal(sim.obstacleContact.collided, true);
  assert.equal(sim.obstacleContact.snagged, true);
  assert.equal(sim.obstacleContact.contactKind, 'power_wire');

  // (b) High-speed swept crossing attempt: drop kite aggressively in 2 steps so straight chord plunges far below wire
  const fastSim = new KiteLineSimulation(29);
  fastSim.resetConnected(reelExit, { x: 0, y: 15.2, z: -10 }, 0.1);
  const baseParams = {
    reelExit,
    connectedToKite: true,
    lineLength: 26,
    tension: 0.65,
    desbiqueActive: false,
    desbiqueSlack: 0,
    desbiquePulse: 0,
    isPulling: true,
    letOutSlack: 0,
    reelVelocity: 0,
    windX: 0,
    windY: 0,
    windZ: -1.0,
    kiteVx: 0,
    kiteVy: -15,
    kiteVz: 0,
    groundHeightFn: () => 0,
    powerWireSpans: wires,
  };
  fastSim.step({ ...baseParams, kiteAttach: { x: 0, y: 15.0, z: -10 }, elapsedTime: 0.03, dt: 0.03 });
  // Plunge kite sharply so chord at z=0 would fall well below y=7.7 if not caught by swept CCD
  fastSim.step({ ...baseParams, kiteAttach: { x: 0, y: 11.0, z: -10 }, elapsedTime: 0.06, dt: 0.03 });
  fastSim.step({ ...baseParams, kiteAttach: { x: 0, y: 9.5, z: -10 }, elapsedTime: 0.09, dt: 0.03 });

  const fastY = lineYAtZ(fastSim, 0);
  assert.ok(fastY !== null && fastY >= 7.65, `Continuous swept collision must stop fast line from tunneling wire (fastY=${fastY?.toFixed(3)})`);
});

test('5. Moving player clear of blocking tree or wire frees snagged line naturally and restores catenary', () => {
  const trees: TreeSpec[] = [
    { id: 'mango-release', kind: 'mango', x: 0, z: 2, scale: 1.3, rotationY: 0, baseY: 0 },
  ];
  const wires: PowerWireSpan[] = [
    { ax: -10, ay: 8.2, az: 0, mx: 0, my: 7.7, mz: 0, bx: 10, by: 8.2, bz: 0 },
  ];

  // Part A: Tree release by player walking sideways around obstacle
  const treeSim = new KiteLineSimulation(29);
  const kitePos = { x: 0, y: 8.0, z: -10 };
  treeSim.resetConnected({ x: 0, y: 1.4, z: 14 }, kitePos, 0.2);

  for (let i = 0; i < 28; i++) {
    treeSim.step({
      reelExit: { x: 0, y: 1.4, z: 14 },
      kiteAttach: kitePos,
      connectedToKite: true,
      lineLength: 30,
      tension: 0.45,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0,
      windY: 0,
      windZ: -1.8,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.03,
      dt: 0.03,
      groundHeightFn: () => 0,
      trees,
    });
  }
  assert.equal(treeSim.obstacleContact.snagged, true, 'Tree line starts snagged');

  // Player walks sideways toward the clear side of the snag so the wrapped path frees naturally
  const clearDir = (treeSim.obstacleContact.snagPoint?.x ?? 0) >= 0 ? 1 : -1;
  for (let i = 0; i < 45; i++) {
    const px = clearDir * Math.min(8.5, ((i + 1) / 30) * 8.5);
    treeSim.step({
      reelExit: { x: px, y: 1.4, z: 14 },
      kiteAttach: { x: px, y: 8.0, z: -10 },
      connectedToKite: true,
      lineLength: 30,
      tension: 0.45,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0,
      windY: 0,
      windZ: -1.8,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: 1 + i * 0.03,
      dt: 0.03,
      groundHeightFn: () => 0,
      trees,
    });
  }
  assert.equal(treeSim.obstacleContact.snagged, false, 'Moving clear of tree must automatically free the snagged line');
  assert.equal(treeSim.obstacleContact.collided, false);

  // Part B: Power wire release by player moving past finite wire end / lifting path
  const wireSim = new KiteLineSimulation(29);
  wireSim.resetConnected({ x: 0, y: 1.4, z: 10 }, { x: 0, y: 14.5, z: -10 }, 0.15);
  for (let i = 0; i < 45; i++) {
    const t = Math.min(1, i / 20);
    wireSim.step({
      reelExit: { x: 0, y: 1.4, z: 10 },
      kiteAttach: { x: 0, y: 14.5 - t * 5.0, z: -10 },
      connectedToKite: true,
      lineLength: 26,
      tension: 0.5,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: true,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0,
      windY: 0,
      windZ: -1.2,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.025,
      dt: 0.025,
      groundHeightFn: () => 0,
      powerWireSpans: wires,
    });
  }
  assert.equal(wireSim.obstacleContact.snagged, true);
  assert.equal(wireSim.obstacleContact.contactKind, 'power_wire');

  // Player moves past the pole end at x = 11.5m so line slides off wire and lifts cleanly
  for (let i = 0; i < 45; i++) {
    const px = Math.min(11.5, ((i + 1) / 30) * 11.5);
    wireSim.step({
      reelExit: { x: px, y: 1.4, z: 10 },
      kiteAttach: { x: px, y: 13.5, z: -10 },
      connectedToKite: true,
      lineLength: 26,
      tension: 0.5,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0,
      windY: 0,
      windZ: -1.2,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: 1.5 + i * 0.025,
      dt: 0.025,
      groundHeightFn: () => 0,
      powerWireSpans: wires,
    });
  }
  assert.equal(wireSim.obstacleContact.snagged, false, 'Moving clear of power wire must automatically release the line');
  assert.equal(wireSim.obstacleContact.contactKind, null);
});

test('6. Bots detect snagged lines on trees and power wires and free them naturally when path clears', () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    const scene = new THREE.Scene();
    const botPlacement: BotPlacementSpec = {
      id: 'bot-snag-test',
      name: 'Bot Teste Galho',
      presetKey: 'pipao_latao',
      x: 0,
      z: 16,
      rotationY: Math.PI,
      shirtHex: '#ef4444',
      shortsHex: '#0f172a',
      capHex: '#facc15',
      skinHex: '#c68b5e',
      modelId: 'tradicional',
      kiteName: 'Tradicional Teste',
      targetLineLength: 28,
      lineId: 'linha-comum',
      combatIntensity: 'normal',
    };
    const blockingTree: TreeSpec = {
      id: 'bot-blocking-tree',
      kind: 'mango',
      x: 0,
      z: 2,
      scale: 1.45,
      rotationY: 0,
      baseY: 0,
    };
    const blockingWire: PowerWireSpan = {
      ax: -15, ay: 8.22, az: 5,
      mx: 0, my: 7.72, mz: 5,
      bx: 15, by: 8.22, bz: 5,
    };

    const mgr = new KiteBotWorldManager(scene, 1, false, {
      manualPlacements: [botPlacement],
      trees: [blockingTree],
      powerWireSpans: [blockingWire],
    });
    const bot = mgr.bots[0];
    assert.ok(bot);

    // Position bot kite so initial line sweeps squarely across the blocking tree canopy / wire
    bot.sim.kite.mode = 'flying';
    bot.sim.kite.x = 0;
    bot.sim.kite.y = 7.4;
    bot.sim.kite.z = -10;
    bot.sim.kite.lineLength = 30;
    bot.sim.kite.targetLineLength = 30;
    bot.line.resetAt(
      { x: bot.sim.player.x, y: 1.4, z: bot.sim.player.z },
      { x: bot.sim.kite.x, y: bot.sim.kite.y, z: bot.sim.kite.z },
    );

    const dummyPlayerKite = createInitialKiteState(createInitialPlayerState());
    dummyPlayerKite.mode = 'stowed';

    let sawSnagged = false;
    let sawRecoveryMode = false;
    for (let i = 0; i < 45; i++) {
      mgr.update(
        i * 0.03,
        0.03,
        dummyPlayerKite,
        null,
        'linha-comum',
        false,
        [],
        [],
        { x: 0, y: 0, z: 30 },
        false,
        undefined,
        null,
        false,
      );
      if (bot.line.sim.obstacleContact.snagged) {
        sawSnagged = true;
      }
      if (bot.sim.aiMode === 'reeling_recover') {
        sawRecoveryMode = true;
      }
    }

    assert.equal(sawSnagged, true, 'Bot active line must collide and report snag on tree/wire obstacle');
    assert.equal(sawRecoveryMode, true, 'Snagged bot must enter recovery behavior to free line');

    // Now move bot home/kite path clear of obstacles (simulating cleared path) and step until freed
    mgr.setWorldTrees([]);
    mgr.setWorldPowerWires([]);
    for (let i = 0; i < 20; i++) {
      mgr.update(
        2 + i * 0.03,
        0.03,
        dummyPlayerKite,
        null,
        'linha-comum',
        false,
        [],
        [],
        { x: 0, y: 0, z: 30 },
        false,
        undefined,
        null,
        false,
      );
    }
    assert.equal(bot.line.sim.obstacleContact.snagged, false, 'Bot line must release cleanly once obstacle path clears');
    assert.equal(bot.line.sim.obstacleContact.collided, false);

    mgr.dispose();
  } finally {
    console.warn = prevWarn;
  }
});

test('7. Avoada (cut) kites, trailing lines, detached line pieces, and retracting lines pass through power wires with ZERO collision', () => {
  const denseWires: PowerWireSpan[] = [
    { ax: -20, ay: 8.2, az: -1, mx: 0, my: 8.0, mz: -1, bx: 20, by: 8.2, bz: -1 },
    { ax: -20, ay: 8.2, az: 0, mx: 0, my: 8.0, mz: 0, bx: 20, by: 8.2, bz: 0 },
    { ax: -20, ay: 8.2, az: 1, mx: 0, my: 8.0, mz: 1, bx: 20, by: 8.2, bz: 1 },
  ];

  // (a) Cut kite (avoada) + CutTrailingLineSim passing directly through y = 8.0 wires
  const p = createInitialPlayerState();
  const k = createInitialKiteState(p);
  k.x = 0;
  k.y = 10.2;
  k.z = 0;
  k.vx = 0;
  k.vy = -1.2;
  k.vz = 0;
  const cutKite = createCutKiteFromPlayerState({
    playerKite: k,
    modelId: 'tradicional',
    kiteName: 'Tradicional Teste',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 10,
    cutParamPlayer: 0.25,
    cutSeq: 1,
    lineId: 'linha-comum',
    lineColorHex: 0x3b82f6,
  });
  const trail = new CutTrailingLineSim(18);
  trail.resetHanging({ x: cutKite.x, y: cutKite.y, z: cutKite.z }, { x: 0, y: -0.2, z: 0.4 }, 8.0);

  for (let i = 0; i < 160; i++) {
    stepCutKiteGlideFall(
      cutKite,
      { x: 0, y: 0, z: 0.3 },
      0.03,
      () => 0,
    );
    trail.step(
      { x: cutKite.x, y: cutKite.y, z: cutKite.z },
      { x: 0, y: -0.2, z: 0.3 },
      i * 0.03,
      0.03,
      () => 0,
    );
  }
  assert.ok(cutKite.y < 6.5, `Avoada kite must pass freely below y=8.0 power wires (y=${cutKite.y.toFixed(2)})`);
  const trailTipY = trail.positions[(trail.nodeCount - 1) * 3 + 1];
  assert.ok(trailTipY < 6.5, `Avoada trailing line must pass freely below y=8.0 power wires (tipY=${trailTipY.toFixed(2)})`);

  // (b) Detached falling line piece (picotada) falls through y = 8.0 wire height unobstructed
  const piecePos = new Float32Array(8 * 3);
  for (let i = 0; i < 8; i++) {
    piecePos[i * 3] = 0;
    piecePos[i * 3 + 1] = 9.5 - i * 0.15;
    piecePos[i * 3 + 2] = 0;
  }
  const piece = new DetachedLinePieceEntity(
    {
      meters: 2.2,
      positions: piecePos,
      prevPositions: new Float32Array(piecePos),
      nodeCount: 8,
      phaseOffset: 0,
    },
    { color: 0xffffff },
    { id: 'piece-wire-test', colorHex: 0xffffff },
  );
  for (let i = 0; i < 120; i++) {
    piece.update({ x: 0, y: 0, z: 0.2 }, i * 0.03, 0.03, () => 0, true);
  }
  assert.ok(piece.getHeadPosition().y < 5.0, `Detached falling line piece must pass freely through wire height (y=${piece.getHeadPosition().y.toFixed(2)})`);
  piece.dispose();

  // (c) Retracting severed line (connectedToKite = false) ignores powerWireSpans even when passed
  const retractSim = new KiteLineSimulation(29);
  retractSim.resetConnected({ x: 0, y: 1.4, z: 10 }, { x: 0, y: 13.5, z: -10 }, 0.2);
  retractSim.beginRetract(22, 0.8);
  for (let i = 0; i < 90; i++) {
    retractSim.step({
      reelExit: { x: 0, y: 1.4, z: 10 },
      kiteAttach: { x: 0, y: 1.4, z: 10 },
      connectedToKite: false,
      lineLength: 22,
      tension: 0,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0,
      windY: 0,
      windZ: 0.4,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.03,
      dt: 0.03,
      groundHeightFn: () => 0,
      powerWireSpans: denseWires,
      slowRetract: true,
    });
  }
  assert.equal(retractSim.obstacleContact.snagged, false, 'Retracting cut line must never snag on power wires');
  assert.equal(retractSim.obstacleContact.contactKind, null);
  const retractTipY = retractSim.positions[(retractSim.nodeCount - 1) * 3 + 1];
  assert.ok(retractTipY < 6.0, `Retracting cut line must fall cleanly through y=8.0 wire plane (tipY=${retractTipY.toFixed(2)})`);
});
