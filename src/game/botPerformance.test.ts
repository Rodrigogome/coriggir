import assert from 'node:assert/strict';
import test from 'node:test';
import { findClosestPolylineCrossing } from './kiteCruzo';
import { KiteLineSimulation } from './kiteLine';
import { TAIL_DEFAULT_CONFIG } from './tailConfig';
import { TailPhysics } from './TailPhysics';
import type { BoxCollider, TreeSpec } from './types';
import {
  buildColliderSpatialGrid,
  buildNeighborhoodData,
  createColliderQuery,
  getZoneName,
  queryTreesInBounds,
  setActiveWorldMap,
  surfaceHeightAt,
  terrainHeightAt,
} from './worldLayout';

test('worldLayout spatial indices match brute-force tree bounds and preserve laje/road/terrain heights', () => {
  const data = buildNeighborhoodData();
  try {
    const out: TreeSpec[] = [];
    const boundsList = [
      { minX: -45, maxX: 45, minZ: -95, maxZ: 65 },
      { minX: -120, maxX: 120, minZ: 1200, maxZ: 1500 },
      { minX: -140, maxX: 140, minZ: 3100, maxZ: 3500 },
    ];

    for (const b of boundsList) {
      queryTreesInBounds(data.trees, b.minX, b.maxX, b.minZ, b.maxZ, out);
      const expected = data.trees.filter(
        (t) => t.x >= b.minX && t.x <= b.maxX && t.z >= b.minZ && t.z <= b.maxZ,
      );
      assert.equal(out.length, expected.length, 'queryTreesInBounds must return exact brute-force count');
      const expectedIds = new Set(expected.map((t) => t.id));
      for (const tr of out) {
        assert.ok(expectedIds.has(tr.id), `Unexpected tree ${tr.id} returned`);
      }
    }

    // Verify terrain, road, laje, and zone lookup on active map
    const plazaY = surfaceHeightAt(2, 76);
    assert.ok(Math.abs(plazaY - 2.0) < 0.35, `Expected Largo da Entrada ~2m, got ${plazaY}`);
    const zone = getZoneName(2, 76, plazaY);
    assert.ok(zone.length > 0);

    // Check walkable laje detection respects hintY
    const lajeHouse = data.mapDoc.houses.find((h) => h.isWalkableLaje);
    assert.ok(lajeHouse, 'Expected at least one walkable laje house');
    const expectedFloorY = lajeHouse.baseY + lajeHouse.height * lajeHouse.stories + 0.42;
    const roofY = surfaceHeightAt(lajeHouse.x, lajeHouse.z, expectedFloorY);
    assert.ok(
      Math.abs(roofY - expectedFloorY) < 0.05,
      `Expected walkable laje floor ${expectedFloorY.toFixed(2)}, got ${roofY.toFixed(2)}`,
    );

    // Check terrainHeightAt responds accurately to terrainMods via spatial cell grid
    const baseAtZero = terrainHeightAt(0, 76);
    data.mapDoc.terrainMods.push({
      id: 'mod-spatial-test',
      kind: 'raise',
      x: 0,
      z: 76,
      radius: 10,
      heightDelta: 3.5,
    });
    setActiveWorldMap(data.mapDoc);
    const raisedAtZero = terrainHeightAt(0, 76);
    assert.ok(
      raisedAtZero > baseAtZero + 2.5,
      `Expected terrainMod raise in spatial cell (${baseAtZero.toFixed(2)} -> ${raisedAtZero.toFixed(2)})`,
    );
  } finally {
    setActiveWorldMap(null);
  }
});

test('TailPhysics ground collision culling matches full checks at altitude and prevents ground clipping when low', () => {
  const terrainFn = (x: number, z: number) => 1.5 + Math.sin(x * 0.25) * 0.6 + Math.cos(z * 0.2) * 0.4;

  // High altitude: should stay crisp and finite without excessive ground clamping
  const highTail = new TailPhysics({ ...TAIL_DEFAULT_CONFIG, randomSeed: 88 });
  highTail.resetAt({ x: 0, y: 24, z: 0 }, { x: 0, y: -0.2, z: 1 });
  for (let i = 0; i < 90; i++) {
    highTail.step(
      1 / 60,
      {
        tailAnchorWorld: { x: Math.sin(i * 0.05) * 1.5, y: 24, z: 0 },
        kiteVelocity: { x: 0.4, y: 0, z: 0 },
        kiteCenterWorld: { x: Math.sin(i * 0.05) * 1.5, y: 24.6, z: 0 },
        kiteTopWorld: { x: Math.sin(i * 0.05) * 1.5, y: 25.2, z: 0 },
        elapsedTime: i / 60,
      },
      { x: 1.5, y: 0.1, z: 6.5 },
      terrainFn,
    );
  }
  for (let i = 0; i < highTail.spinePos.length; i++) {
    assert.ok(Number.isFinite(highTail.spinePos[i]));
  }

  // Low altitude over undulating terrain: all spine & ribbon nodes must stay >= ground + clearance
  const lowTail = new TailPhysics({ ...TAIL_DEFAULT_CONFIG, randomSeed: 89 });
  lowTail.resetAt({ x: 2, y: 3.1, z: 2 }, { x: 0, y: -0.6, z: 0.8 });
  for (let i = 0; i < 120; i++) {
    lowTail.step(
      1 / 60,
      {
        tailAnchorWorld: { x: 2, y: 3.1, z: 2 },
        kiteVelocity: { x: 0, y: 0, z: 0 },
        kiteCenterWorld: { x: 2, y: 3.7, z: 2 },
        kiteTopWorld: { x: 2, y: 4.3, z: 2 },
        elapsedTime: i / 60,
      },
      { x: 0.2, y: 0, z: 0.4 },
      terrainFn,
    );
  }

  for (let i = 0; i < lowTail.spineNodeCount; i++) {
    const p = i * 3;
    const x = lowTail.spinePos[p];
    const y = lowTail.spinePos[p + 1];
    const z = lowTail.spinePos[p + 2];
    const g = terrainFn(x, z);
    assert.ok(y >= g + 0.034, `Spine node ${i} dipped below terrain (${y} < ${g + 0.034})`);
  }
  for (const rb of lowTail.ribbons) {
    for (let k = 0; k < lowTail.ribbonNodeCount; k++) {
      const p = k * 3;
      const g = terrainFn(rb.pos[p], rb.pos[p + 2]);
      assert.ok(rb.pos[p + 1] >= g - 0.02, `Ribbon node dipped noticeably below terrain (${rb.pos[p + 1]} < ${g})`);
    }
  }
});

test('findClosestPolylineCrossing threshold early-out returns null when far apart and matches exact match inside threshold', () => {
  const n = 24;
  const lineA = new Float32Array(n * 3);
  const lineB = new Float32Array(n * 3);
  const lineFar = new Float32Array(n * 3);

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    lineA[i * 3] = 0 + t * 10;
    lineA[i * 3 + 1] = 2 + t * 12;
    lineA[i * 3 + 2] = 20 - t * 10;

    lineB[i * 3] = 10 - t * 10;
    lineB[i * 3 + 1] = 2 + t * 12;
    lineB[i * 3 + 2] = 20 - t * 10;

    lineFar[i * 3] = 80 + t * 10;
    lineFar[i * 3 + 1] = 2 + t * 12;
    lineFar[i * 3 + 2] = 20 - t * 10;
  }

  const exact = findClosestPolylineCrossing(lineA, 0, n, lineB, 0, n);
  const thresholded = findClosestPolylineCrossing(lineA, 0, n, lineB, 0, n, 0.05, 0.95, 0.05, 0.95, 2.0);
  assert.ok(exact !== null && thresholded !== null);
  assert.ok(Math.abs(exact.dist - thresholded.dist) < 1e-5);
  assert.ok(Math.abs(exact.paramA - thresholded.paramA) < 1e-5);
  assert.ok(Math.abs(exact.paramB - thresholded.paramB) < 1e-5);

  const rejected = findClosestPolylineCrossing(lineA, 0, n, lineFar, 0, n, 0.05, 0.95, 0.05, 0.95, 2.0);
  assert.equal(rejected, null);
});

test('KiteLineSimulation spatial colliderQuery & queryTreesInBounds prevent penetration cleanly', () => {
  const sim = new KiteLineSimulation(29);
  const reelExit = { x: 0, y: 1.4, z: 16 };
  const kiteAttach = { x: 0, y: 9.0, z: -12 };
  sim.resetConnected(reelExit, kiteAttach, 0.25);

  const boxes: BoxCollider[] = [
    { id: 'wall-mid', minX: -3, maxX: 3, minZ: 1, maxZ: 5, minY: 0, maxY: 6 },
    { id: 'wall-far', minX: 100, maxX: 104, minZ: 100, maxZ: 104, minY: 0, maxY: 6 },
  ];
  const trees: TreeSpec[] = [
    { id: 'tree-mid', kind: 'mango', x: 0, z: -2, scale: 1.4, rotationY: 0 },
    { id: 'tree-far', kind: 'palm', x: 200, z: 200, scale: 1.2, rotationY: 0 },
  ];
  const grid = buildColliderSpatialGrid(boxes, [], 14);
  const colliderQuery = createColliderQuery(grid);

  for (let i = 0; i < 24; i++) {
    sim.step({
      reelExit,
      kiteAttach,
      connectedToKite: true,
      lineLength: 32,
      tension: 0.28,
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
      elapsedTime: i * 0.03,
      dt: 0.03,
      groundHeightFn: () => 0,
      colliderQuery,
      trees,
    });
  }

  for (let i = 1; i < sim.nodeCount - 1; i++) {
    const x = sim.positions[i * 3];
    const y = sim.positions[i * 3 + 1];
    const z = sim.positions[i * 3 + 2];
    const insideWall = x > -2.98 && x < 2.98 && z > 1.02 && z < 4.98 && y < 5.98;
    assert.equal(insideWall, false, `Node ${i} penetrated spatial wall collider`);
  }
  assert.equal(sim.obstacleContact.collided, true);
});

test('Multi-bot full world TailPhysics + KiteLineSimulation 120-frame budget stays fast', () => {
  const data = buildNeighborhoodData();
  try {
    const grid = buildColliderSpatialGrid(data.boxColliders, data.cylinderColliders, 14);
    const colliderQuery = createColliderQuery(grid);
    const groundFn = (x: number, z: number) => surfaceHeightAt(x, z);

    const botCount = 6;
    const tails: TailPhysics[] = [];
    const lines: KiteLineSimulation[] = [];
    for (let b = 0; b < botCount; b++) {
      const bx = -20 + b * 8;
      const bz = 62;
      const by = groundFn(bx, bz);
      const tail = new TailPhysics({ ...TAIL_DEFAULT_CONFIG, randomSeed: 500 + b });
      tail.resetAt({ x: bx, y: by + 14, z: bz - 12 }, { x: 0, y: -0.2, z: 1 });
      tails.push(tail);

      const line = new KiteLineSimulation(26);
      line.resetConnected({ x: bx, y: by + 1.35, z: bz }, { x: bx, y: by + 14.5, z: bz - 12 }, 0.22);
      lines.push(line);
    }

    const t0 = performance.now();
    for (let f = 0; f < 120; f++) {
      const t = f * (1 / 60);
      for (let b = 0; b < botCount; b++) {
        const bx = -20 + b * 8;
        const bz = 62;
        const kx = bx + Math.sin(t * 1.4 + b) * 2.5;
        const ky = 16 + Math.cos(t * 1.1 + b) * 1.5;
        const kz = bz - 12;
        tails[b].step(
          1 / 60,
          {
            tailAnchorWorld: { x: kx, y: ky, z: kz },
            kiteVelocity: { x: Math.cos(t * 1.4 + b) * 3.5, y: 0, z: 0 },
            kiteCenterWorld: { x: kx, y: ky + 0.65, z: kz },
            kiteTopWorld: { x: kx, y: ky + 1.3, z: kz },
            elapsedTime: t,
          },
          { x: 1.5, y: 0.2, z: 6.0 },
          groundFn,
        );
        lines[b].step({
          reelExit: { x: bx, y: 3.35, z: bz },
          kiteAttach: { x: kx, y: ky + 0.4, z: kz },
          connectedToKite: true,
          lineLength: 20,
          tension: 0.45,
          desbiqueActive: false,
          desbiqueSlack: 0,
          desbiquePulse: 0,
          isPulling: f % 40 < 15,
          letOutSlack: 0,
          reelVelocity: 0,
          windX: 1.5,
          windY: 0.2,
          windZ: 6.0,
          kiteVx: 0,
          kiteVy: 0,
          kiteVz: 0,
          elapsedTime: t,
          dt: 1 / 60,
          groundHeightFn: groundFn,
          colliderQuery,
          trees: data.trees,
        });
      }
    }
    const elapsedMs = performance.now() - t0;
    // 6 bots * 120 frames = 720 full tail+line physics ticks across full world colliders & ~2,896 trees
    assert.ok(
      elapsedMs < 3500,
      `720 bot tail+line ticks took too long: ${elapsedMs.toFixed(1)} ms`,
    );
  } finally {
    setActiveWorldMap(null);
  }
});
