import * as THREE from 'three';
import {
  buildDefaultWorldMap,
  buildColliderSpatialGrid,
  buildCollidersFromWorldMap,
  createColliderQuery,
  setActiveWorldMap,
  surfaceHeightAt,
  terrainHeightAt,
} from '../src/game/worldLayout';
import { createInitialPlayerState } from '../src/game/physics';
import { createInitialKiteState, stepKitePhysics } from '../src/game/kitePhysics';
import { KitePhysicalLine } from '../src/game/kiteLine';
import { KiteBotWorldManager } from '../src/game/kiteBots';
import { getLineTypeSpec } from '../src/game/kiteLineTypes';
import { estradaCanavialCenterZ } from '../src/game/pipaoRabioludoLayout';
import { scenicRoadHeightY } from '../src/game/worldExpansionLayout';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx];
}

function measureMapAndTerrain() {
  const t0 = performance.now();
  const doc = buildDefaultWorldMap();
  setActiveWorldMap(doc);
  const { boxColliders, cylinderColliders } = buildCollidersFromWorldMap(doc);
  const grid = buildColliderSpatialGrid(boxColliders, cylinderColliders, 14);
  const colliderQuery = createColliderQuery(grid);
  const tMapMs = performance.now() - t0;

  // Benchmark 50,000 terrainHeightAt + surfaceHeightAt queries across Bairro, Morro, Pipão
  const t1 = performance.now();
  let sumT = 0;
  for (let i = 0; i < 50000; i++) {
    const x = -250 + ((i * 73) % 2600);
    const z = -250 + ((i * 137) % 3400);
    sumT += terrainHeightAt(x, z);
  }
  const tTerrain50kMs = performance.now() - t1;

  const t2 = performance.now();
  let sumS = 0;
  for (let i = 0; i < 50000; i++) {
    const x = -250 + ((i * 73) % 2600);
    const z = -250 + ((i * 137) % 3400);
    sumS += surfaceHeightAt(x, z);
  }
  const tSurface50kMs = performance.now() - t2;

  // Audit Morro/chunk seam T-junction height discrepancy along X=-280 (col 0 segs=35 vs stitched col 1 segs=70)
  const chunkSize = 280;
  let maxSeamGap = 0;
  let seamGapsOver5cm = 0;
  for (let row = 0; row < 2; row++) {
    const zStart = -380 + row * chunkSize - chunkSize * 0.5;
    for (let k = 0; k < 70; k++) {
      const z = zStart + (k / 70) * chunkSize;
      const i0 = Math.floor(k / 2);
      const frac = (k % 2) * 0.5;
      const z0 = zStart + (i0 / 35) * chunkSize;
      const z1 = zStart + (Math.min(35, i0 + 1) / 35) * chunkSize;
      const hCoarse = terrainHeightAt(-280, z0) * (1 - frac) + terrainHeightAt(-280, z1) * frac;
      // Stitched odd vertices on col 1 segs=70 use midpoint of adjacent even vertices
      const hFine =
        k % 2 === 1
          ? (terrainHeightAt(-280, z0) + terrainHeightAt(-280, z1)) * 0.5
          : terrainHeightAt(-280, z);
      const gap = Math.abs(hCoarse - hFine);
      if (gap > maxSeamGap) maxSeamGap = gap;
      if (gap > 0.05) seamGapsOver5cm++;
    }
  }

  // Audit z=580 Bairro->Estrada step jump
  const y580Minus = scenicRoadHeightY(580);
  const y580Plus = scenicRoadHeightY(580.01);

  // Audit Estrada do Canavial triangle chord protrusion vs roadbed
  let maxDirtClip = 0;
  let dirtClipCount = 0;
  for (let x = 150; x <= 900; x += 10) {
    const cz = estradaCanavialCenterZ(x);
    const roadY = terrainHeightAt(x, cz) + 0.10;
    // Check midpoint between 10m terrain grid corners slightly off-center (within +-5.75m road width)
    for (const side of [-5.2, 5.2]) {
      const rx = x;
      const rz = cz + side;
      const gx0 = Math.floor(rx / 10) * 10;
      const gz0 = Math.floor((rz - 20) / 10) * 10 + 20;
      const fx = (rx - gx0) / 10;
      const fz = (rz - gz0) / 10;
      const h00 = terrainHeightAt(gx0, gz0);
      const h10 = terrainHeightAt(gx0 + 10, gz0);
      const h01 = terrainHeightAt(gx0, gz0 + 10);
      const h11 = terrainHeightAt(gx0 + 10, gz0 + 10);
      const triY =
        fx + fz <= 1
          ? h00 + fx * (h10 - h00) + fz * (h01 - h00)
          : h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
      const edgeY = terrainHeightAt(rx, rz) + 0.10;
      const clip = triY - edgeY;
      if (clip > maxDirtClip) maxDirtClip = clip;
      if (clip > 0.01) dirtClipCount++;
    }
  }

  console.log('=== MAP & TERRAIN BASELINE ===');
  console.log({
    buildMapAndCollidersMs: +tMapMs.toFixed(2),
    terrainHeightAt50kMs: +tTerrain50kMs.toFixed(2),
    surfaceHeightAt50kMs: +tSurface50kMs.toFixed(2),
    sumGuard: Math.round(sumT + sumS),
    morroX280MaxTJunctionGapM: +maxSeamGap.toFixed(3),
    morroX280GapsOver5cm: seamGapsOver5cm,
    bairroToEstradaStepAtZ580M: +(y580Plus - y580Minus).toFixed(4),
    canavialMaxTerrainClipOverRoadM: +maxDirtClip.toFixed(3),
    canavialClipSamples: dirtClipCount,
    counts: {
      asphalt: doc.asphaltRoads.length,
      dirt: doc.dirtRoads.length,
      sidewalks: doc.sidewalks.length,
      houses: doc.houses.length,
      trees: doc.trees.length,
      bots: doc.bots?.length ?? 0,
    },
  });

  return { doc, boxColliders, cylinderColliders, colliderQuery };
}

function measureBotSim(
  botCount: number,
  shared: ReturnType<typeof measureMapAndTerrain>,
) {
  const { doc, boxColliders, cylinderColliders, colliderQuery } = shared;
  const scene = new THREE.Scene();
  const player = createInitialPlayerState();
  player.x = 2;
  player.z = 75;
  player.y = surfaceHeightAt(2, 75);
  const kitePhysics = createInitialKiteState(player);
  kitePhysics.mode = 'flying';
  kitePhysics.x = player.x;
  kitePhysics.y = player.y + 42;
  kitePhysics.z = player.z + 95;
  kitePhysics.lineLength = 115;
  const physicalLine = new KitePhysicalLine(37);

  // Use built-in presets when doc.bots has fewer than botCount so 1, 4, 7, 10 bots all run consistently
  const botPlacements =
    doc.bots && doc.bots.length >= botCount ? doc.bots.slice(0, botCount) : undefined;
  const botMgr = new KiteBotWorldManager(scene, 1, false, {
    manualPlacements: botPlacements,
    trees: doc.trees,
  });

  // Force requested bot count flying immediately in player vicinity for consistent stress test
  const botsToTest = botMgr.bots.slice(0, botCount);
  for (let i = botCount; i < botMgr.bots.length; i++) {
    const extra = botMgr.bots[i];
    scene.remove(extra.rig.group);
    extra.rig.dispose();
    scene.remove(extra.kite.group);
    extra.kite.dispose();
    if (extra.rabiola) {
      scene.remove(extra.rabiola.group);
      extra.rabiola.dispose();
    }
    scene.remove(extra.line.lineMesh);
    extra.line.dispose();
    scene.remove(extra.cabrestoMesh);
    extra.cabrestoGeo.dispose();
    extra.cabrestoMat.dispose();
  }
  botMgr.bots.length = 0;
  botMgr.bots.push(...botsToTest);

  for (let i = 0; i < botMgr.bots.length; i++) {
    const b = botMgr.bots[i];
    const angle = (i / Math.max(1, botCount)) * Math.PI * 2;
    const radius = 18 + (i % 3) * 14;
    b.sim.homeX = player.x + Math.cos(angle) * radius;
    b.sim.homeZ = player.z - 25 + Math.sin(angle) * radius;
    b.sim.player.x = b.sim.homeX;
    b.sim.player.z = b.sim.homeZ;
    b.sim.player.y = surfaceHeightAt(b.sim.homeX, b.sim.homeZ);
    b.sim.homeY = b.sim.player.y;
    b.sim.launchDelay = 0;
    b.sim.launchPhaseActive = false;
    b.sim.kite.mode = 'flying';
    b.sim.kite.x = b.sim.homeX + Math.sin(angle) * 18;
    b.sim.kite.y = b.sim.homeY + 75 + (i % 4) * 14;
    b.sim.kite.z = b.sim.homeZ + 125;
    b.sim.kite.lineLength = 210 + (i % 5) * 40;
    b.sim.kite.targetLineLength = b.sim.kite.lineLength;
    b.sim.aiMode = 'hunting_cruzo';
  }

  const dt = 1 / 60;
  let elapsed = 0;

  // Warmup 30 frames
  for (let f = 0; f < 30; f++) {
    elapsed += dt;
    stepKitePhysics(
      kitePhysics,
      player,
      { isPulling: f % 10 < 5, isSpinning: f % 20 < 8, reelInSteps: 0, letOutSteps: 0 },
      elapsed,
      dt,
      surfaceHeightAt,
    );
    botMgr.update(
      elapsed,
      dt,
      kitePhysics,
      physicalLine,
      'linha-krypton-x',
      true,
      boxColliders,
      cylinderColliders,
      player,
      false,
      colliderQuery,
      null,
      false,
    );
  }

  if (global.gc) global.gc();
  const memBefore = process.memoryUsage().heapUsed;
  const times: number[] = [];

  for (let f = 0; f < 300; f++) {
    elapsed += dt;
    const t0 = performance.now();
    stepKitePhysics(
      kitePhysics,
      player,
      { isPulling: f % 12 < 6, isSpinning: f % 30 < 10, reelInSteps: 0, letOutSteps: 0 },
      elapsed,
      dt,
      surfaceHeightAt,
    );
    botMgr.update(
      elapsed,
      dt,
      kitePhysics,
      physicalLine,
      'linha-krypton-x',
      true,
      boxColliders,
      cylinderColliders,
      player,
      false,
      colliderQuery,
      null,
      false,
    );
    times.push(performance.now() - t0);
  }

  const memAfter = process.memoryUsage().heapUsed;
  botMgr.dispose();
  physicalLine.dispose();

  const sorted = [...times].sort((a, b) => a - b);
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  const p95 = percentile(sorted, 0.95);
  const max = sorted[sorted.length - 1];
  const spikesOver8ms = times.filter((t) => t > 8.0).length;
  const spikesOver16ms = times.filter((t) => t > 16.67).length;

  return {
    bots: botCount,
    avgMs: +avg.toFixed(3),
    p95Ms: +p95.toFixed(3),
    maxMs: +max.toFixed(3),
    simFpsCap: +(1000 / Math.max(0.01, avg)).toFixed(1),
    spikesOver8ms,
    spikesOver16ms,
    heapDeltaKB: +((memAfter - memBefore) / 1024).toFixed(1),
  };
}

const shared = measureMapAndTerrain();
console.log('=== BOT SIMULATION BASELINE (300 frames @ 60Hz, Node CPU) ===');
const rows = [1, 4, 7, 10].map((n) => measureBotSim(n, shared));
console.table(rows);
