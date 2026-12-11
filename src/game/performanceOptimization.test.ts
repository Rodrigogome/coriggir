import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { FestivalWorldManager } from './festivalWorld.ts';
import {
  createAdaptiveQualityState,
  detectDeviceProfile,
  evaluateAdaptiveQualityStep,
  getGraphicsQualityProfile,
  GRAPHICS_QUALITY_PROFILES,
  QUALITY_ORDER,
} from './gameSettings.ts';
import { KiteBotWorldManager, buildBotConfrontationPlacements } from './kiteBots.ts';
import { createInitialKiteState } from './kitePhysics.ts';
import { createInitialPlayerState } from './physics.ts';
import {
  ARENA_PIPAO_BOUNDS,
  CANAVIAL_BOUNDS,
  CANAVIAL_CARREADORES,
  CANAVIAL_TRAILS,
  estradaCanavialCenterZ,
  getCaneVegetationAt,
  getPipaoRoadSurfaceAt,
  isPointBlockedForVehicleByCane,
} from './pipaoRabioludoLayout.ts';
import { PipaoRabioludoWorldManager } from './pipaoRabioludoWorld.ts';
import { BairroTrafficManager } from './trafficCars.ts';
import { setActiveWorldMap, terrainHeightAt } from './worldLayout.ts';

function makePerspectiveFrustum(
  posX: number,
  posY: number,
  posZ: number,
  lookX: number,
  lookY: number,
  lookZ: number,
  farM: number,
  fovDeg = 72,
): THREE.Frustum {
  const cam = new THREE.PerspectiveCamera(fovDeg, 16 / 9, 0.25, farM);
  cam.position.set(posX, posY, posZ);
  cam.lookAt(lookX, lookY, lookZ);
  cam.updateMatrixWorld();
  const mat = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const frustum = new THREE.Frustum();
  frustum.setFromProjectionMatrix(mat);
  return frustum;
}

test('Spatial cane & road lookup stays accurate and fast across Arena, Carreadores, Trails, and Canavial', () => {
  setActiveWorldMap(null);

  // Arena must remain clear; central former hole & deep cane must be dense & tall
  assert.equal(getCaneVegetationAt(ARENA_PIPAO_BOUNDS.centerX, ARENA_PIPAO_BOUNDS.centerZ).inCane, false);
  assert.equal(getCaneVegetationAt(1920, 2140).inCane, true);
  assert.ok(getCaneVegetationAt(1920, 2140).heightM >= 4.3);

  // Highway & Carreador surfaces stay open for vehicles while adjacent cane blocks vehicles
  const roadX = 1420;
  const roadZ = estradaCanavialCenterZ(roadX);
  assert.equal(getPipaoRoadSurfaceAt(roadX, roadZ).kind, 'main_road');
  assert.equal(getCaneVegetationAt(roadX, roadZ).inCane, false);
  assert.equal(isPointBlockedForVehicleByCane(roadX, roadZ, 1.5), false);
  assert.equal(isPointBlockedForVehicleByCane(roadX, roadZ + 18, 1.5), true);

  for (const carr of CANAVIAL_CARREADORES) {
    const mx = (carr.x0 + carr.x1) * 0.5;
    const mz = (carr.z0 + carr.z1) * 0.5;
    assert.equal(getCaneVegetationAt(mx, mz).inCane, false, `Carreador ${carr.id} must be open`);
  }
  for (const tr of CANAVIAL_TRAILS) {
    const pt = tr.points[Math.floor(tr.points.length * 0.5)];
    assert.equal(getCaneVegetationAt(pt.x, pt.z).inCane, false, `Trail ${tr.id} must be walkable`);
  }

  // Performance budget: 25,000 samples across Canavial bounds should finish comfortably quickly
  const t0 = performance.now();
  let caneHits = 0;
  for (let i = 0; i < 25000; i++) {
    const x = CANAVIAL_BOUNDS.minX + ((i * 73) % (CANAVIAL_BOUNDS.maxX - CANAVIAL_BOUNDS.minX));
    const z = CANAVIAL_BOUNDS.minZ + ((i * 137) % (CANAVIAL_BOUNDS.maxZ - CANAVIAL_BOUNDS.minZ));
    if (getCaneVegetationAt(x, z).inCane) caneHits++;
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(caneHits > 15000);
  assert.ok(elapsedMs < 300, `25k cane lookups took ${elapsedMs.toFixed(1)} ms`);
});

test('PipaoRabioludoWorldManager applies 3-tier LOD, frustum culling, and quality-tier triangle reduction', () => {
  setActiveWorldMap(null);
  const world = new PipaoRabioludoWorldManager(terrainHeightAt, false);
  try {
    // 1. Far away in Bairro: entire Pipão Canavial chunks must be hidden (0 triangles)
    world.update(1.0, 0, 80, false, {
      maxDistM: GRAPHICS_QUALITY_PROFILES.alta.caneMaxDistM,
      lod0DistM: GRAPHICS_QUALITY_PROFILES.alta.caneLod0DistM,
      lod1DistM: GRAPHICS_QUALITY_PROFILES.alta.caneLod1DistM,
      densityScale: GRAPHICS_QUALITY_PROFILES.alta.caneDensityScale,
      frustum: makePerspectiveFrustum(0, 3, 80, 0, 3, 20, 2250),
    });
    assert.equal(world.root.visible, false);
    assert.equal(world.getStats().visibleTriangles, 0);

    // 2. Standing inside Canavial looking East across the cane field
    const posX = 1480;
    const posZ = 2140;
    const posY = terrainHeightAt(posX, posZ) + 2.2;
    const trisByTier: Record<string, number> = {};

    for (const q of QUALITY_ORDER) {
      const p = GRAPHICS_QUALITY_PROFILES[q];
      const frustum = makePerspectiveFrustum(posX, posY, posZ, posX + 120, posY - 1, posZ, p.renderDistanceM);
      world.update(2.5, posX, posZ, false, {
        maxDistM: p.caneMaxDistM,
        lod0DistM: p.caneLod0DistM,
        lod1DistM: p.caneLod1DistM,
        densityScale: p.caneDensityScale,
        receiveShadow: p.caneReceiveShadow,
        frustum,
      });
      const stats = world.getStats();
      trisByTier[q] = stats.visibleTriangles;
      assert.ok(stats.visibleChunks > 0, `${q}: expected visible chunks inside Canavial`);
      assert.ok(
        stats.lod1Chunks + stats.lod2Chunks > 0,
        `${q}: expected far/mid LOD chunks active to reduce triangle count`,
      );
      // Compare against pre-optimization dense Canavial view (~4.54M tris)
      assert.ok(
        stats.visibleTriangles < 650_000,
        `${q}: expected steep triangle reduction below 650k, got ${stats.visibleTriangles}`,
      );
    }

    assert.ok(trisByTier.muito_baixo < trisByTier.baixa);
    assert.ok(trisByTier.baixa < trisByTier.media);
    assert.ok(trisByTier.media < trisByTier.alta);
    assert.ok(trisByTier.alta <= trisByTier.ultra);

    // 3. Turning around at Arena Edge looking West away from the Canavial must cull cane chunks to ~0
    const westFrustum = makePerspectiveFrustum(
      ARENA_PIPAO_BOUNDS.maxX - 10,
      terrainHeightAt(ARENA_PIPAO_BOUNDS.maxX - 10, ARENA_PIPAO_BOUNDS.centerZ) + 2.0,
      ARENA_PIPAO_BOUNDS.centerZ,
      ARENA_PIPAO_BOUNDS.minX - 120,
      20,
      ARENA_PIPAO_BOUNDS.centerZ,
      GRAPHICS_QUALITY_PROFILES.alta.renderDistanceM,
    );
    world.update(3.0, ARENA_PIPAO_BOUNDS.maxX - 10, ARENA_PIPAO_BOUNDS.centerZ, false, {
      maxDistM: GRAPHICS_QUALITY_PROFILES.alta.caneMaxDistM,
      lod0DistM: GRAPHICS_QUALITY_PROFILES.alta.caneLod0DistM,
      lod1DistM: GRAPHICS_QUALITY_PROFILES.alta.caneLod1DistM,
      densityScale: 1,
      frustum: westFrustum,
    });
    assert.ok(
      world.getStats().visibleTriangles < 40_000,
      `Looking West away from Canavial should cull eastern cane chunks, got ${world.getStats().visibleTriangles} tris`,
    );
  } finally {
    world.dispose();
  }
});

test('FestivalWorldManager and BairroTrafficManager skip distant regions and isolate Pipão Rabioludo', () => {
  setActiveWorldMap(null);
  const festival = new FestivalWorldManager(terrainHeightAt);
  const traffic = new BairroTrafficManager(terrainHeightAt);

  try {
    const plantations = festival.root.getObjectByName('estrada-plantations-props')!;
    const festivalProps = festival.root.getObjectByName('festival-grounds-props')!;
    const mataProps = festival.root.getObjectByName('mata-undergrowth-and-lines')!;

    // At Pipão Rabioludo (east corridor x = 1500, z = 2140), Western Festival/Mata/Plantations & Bairro Traffic stay hidden
    festival.update(1.0, 2140, { playerX: 1500, maxDistM: 680, detailScale: 0.48 });
    assert.equal(plantations.visible, false);
    assert.equal(festivalProps.visible, false);
    assert.equal(mataProps.visible, false);

    traffic.update(0.016, 1500, 2140);
    assert.equal(traffic.root.visible, false);

    // At Festival (western corridor x = 0, z = 2140), Festival becomes visible & Bairro Traffic still skips
    festival.update(1.2, 2140, { playerX: 0, maxDistM: 680, detailScale: 1.0 });
    assert.equal(festivalProps.visible, true);

    // At Bairro plaza (x = 0, z = 80), Traffic is active and getCarPositions reuses backing scratch array cleanly
    traffic.update(0.016, 0, 80);
    assert.equal(traffic.root.visible, true);
    const posA = traffic.getCarPositions();
    const firstSnap = { ...posA[0] };
    traffic.update(0.05, 0, 80);
    const posB = traffic.getCarPositions();
    assert.equal(posA, posB, 'getCarPositions should reuse pooled scratch array');
    assert.notDeepEqual(posB[0], firstSnap, 'Active traffic cars should advance in Bairro');
  } finally {
    festival.dispose();
    traffic.dispose();
  }
});

test('KiteBotWorldManager preserves simulation and handles visualLodOpts stride cleanly', () => {
  setActiveWorldMap(null);
  const scene = new THREE.Scene();
  const placements = buildBotConfrontationPlacements({
    centerX: ARENA_PIPAO_BOUNDS.centerX,
    centerZ: ARENA_PIPAO_BOUNDS.centerZ,
    count: 4,
    intensity: 'normal',
    idPrefix: 'perf-bot',
  });
  const manager = new KiteBotWorldManager(scene, 2, false, { manualPlacements: placements });
  const playerPos = createInitialPlayerState();
  playerPos.x = ARENA_PIPAO_BOUNDS.centerX;
  playerPos.y = terrainHeightAt(ARENA_PIPAO_BOUNDS.centerX, ARENA_PIPAO_BOUNDS.centerZ);
  playerPos.z = ARENA_PIPAO_BOUNDS.centerZ;
  const playerKite = createInitialKiteState(playerPos);

  try {
    assert.equal(manager.bots.length, 4);
    for (let frame = 0; frame < 45; frame++) {
      const res = manager.update(
        frame * (1 / 60),
        1 / 60,
        playerKite,
        null,
        'linha-comum',
        true,
        [],
        [],
        playerPos,
        false,
        undefined,
        null,
        false,
        { farDistM: 48, farStride: 4 },
      );
      assert.equal(typeof res.cruzoResult.active, 'boolean');
    }
    for (const b of manager.bots) {
      assert.ok(Number.isFinite(b.sim.kite.x));
      assert.ok(Number.isFinite(b.sim.kite.y));
      assert.ok(Number.isFinite(b.sim.kite.z));
    }
  } finally {
    manager.dispose();
  }
});

test('Platform detection, mobile overrides, and adaptive FPS hysteresis cover PC, Android, and iOS safely', () => {
  const highPc = detectDeviceProfile({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    gpuRenderer: 'ANGLE (NVIDIA GeForce RTX 4070)',
  });
  assert.equal(highPc.tier, 'pc_high');
  assert.equal(highPc.recommendedQuality, 'alta');

  const midAndroid = detectDeviceProfile({
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Moto G73) Mobile Safari/537.36',
    maxTouchPoints: 5,
    viewportWidth: 390,
    viewportHeight: 844,
    hardwareConcurrency: 8,
    deviceMemoryGb: 4,
    gpuRenderer: 'Mali-G610',
  });
  assert.equal(midAndroid.isMobile, true);
  assert.equal(midAndroid.isAndroid, true);
  assert.equal(midAndroid.recommendedQuality, 'baixa');

  const flagshipIos = detectDeviceProfile({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Mobile/15E148',
    maxTouchPoints: 5,
    viewportWidth: 393,
    viewportHeight: 852,
    hardwareConcurrency: 6,
    gpuRenderer: 'Apple GPU',
  });
  assert.equal(flagshipIos.isMobile, true);
  assert.equal(flagshipIos.isIos, true);
  assert.equal(flagshipIos.recommendedQuality, 'media');

  const mobileHighOverride = getGraphicsQualityProfile('alta', true);
  assert.equal(mobileHighOverride.gtaoEnabled, false);
  assert.equal(mobileHighOverride.foliageShadowEnabled, false);

  // Sustained low FPS steps down one tier without oscillating up prematurely
  const adapt = createAdaptiveQualityState('alta', 0);
  let q: (typeof QUALITY_ORDER)[number] = 'alta';
  for (let i = 0; i < 36; i++) {
    const next = evaluateAdaptiveQualityStep({
      state: adapt,
      currentQuality: q,
      instantFps: 18,
      dtSec: 0.2,
      isMobile: true,
    });
    if (next) q = next;
  }
  assert.equal(q, 'media');
});
