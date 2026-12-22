import assert from 'node:assert/strict';
import test from 'node:test';
import { kiteHasRabiola } from './kiteInventory.ts';
import { evaluateWindFieldAt } from './kitePhysics.ts';
import {
  classifyEntityToMapZone,
  filterWorldMapForMap,
  mergeMapEditsIntoFullDocument,
} from './mapPartition.ts';
import {
  getMorrosRoadSurfaceAt,
  isMorrosEstradaDomain,
  MORROS_BRANCH_END_Z,
  MORROS_BRANCH_START_Z,
  MORROS_CLEARINGS,
  MORROS_HILLS,
  MORROS_NORTH_BRANCH_END_Z,
  MORROS_NORTH_BRANCH_START_Z,
  MORROS_PLAYABLE_BOUNDS,
  MORROS_SPAWN_POINT,
  MORROS_VALE_VENTOS_BOUNDS,
  MORROS_WIND_CONFIG,
  MORROS_WORLD_BOUNDS,
  morrosBranchRoadCenterX,
  morrosEstradaHeightAt,
  morrosNorthBranchCenterX,
  morrosRoadCenterZ,
} from './morrosEstradaLayout.ts';
import { buildDefaultWorldMap, getZoneName, terrainHeightAt } from './worldLayout.ts';
import {
  ensureMorrosMapSeeded,
  MORROS_LAYOUT_REVISION,
  validateWorldMapDocument,
} from './worldMapData.ts';

test('Morros terrain features real varied hills and flattened kite-flying valley', () => {
  const realAreaKm2 =
    ((MORROS_WORLD_BOUNDS.maxX - MORROS_WORLD_BOUNDS.minX) *
      (MORROS_WORLD_BOUNDS.maxZ - MORROS_WORLD_BOUNDS.minZ)) /
    1_000_000;
  assert.ok(realAreaKm2 > 5.0, `Expected expanded Morros area > 5 km², got ${realAreaKm2.toFixed(2)}`);
  assert.ok(MORROS_HILLS.length >= 25, 'Expected expanded rolling hills across all regions');
  assert.ok(MORROS_CLEARINGS.length >= 6, 'Expected original + expanded open kite-flying valleys');

  let minHillH = Infinity;
  let maxHillH = -Infinity;
  for (const h of MORROS_HILLS) {
    const peakY = morrosEstradaHeightAt(h.x, h.z);
    assert.ok(Number.isFinite(peakY));
    minHillH = Math.min(minHillH, peakY);
    maxHillH = Math.max(maxHillH, peakY);
  }
  assert.ok(maxHillH - minHillH >= 15, 'Hills must vary strongly in height');

  // Vale dos Ventos must remain gentle and comfortable for launching kites
  const centerY = morrosEstradaHeightAt(MORROS_SPAWN_POINT.x, MORROS_SPAWN_POINT.z);
  const samplePts = [
    [MORROS_VALE_VENTOS_BOUNDS.minX + 12, MORROS_SPAWN_POINT.z],
    [MORROS_VALE_VENTOS_BOUNDS.maxX - 12, MORROS_SPAWN_POINT.z],
    [MORROS_SPAWN_POINT.x, MORROS_SPAWN_POINT.z + 20],
  ];
  for (const [px, pz] of samplePts) {
    assert.ok(
      Math.abs(morrosEstradaHeightAt(px, pz) - centerY) < 9,
      `Vale dos Ventos should be relatively flat near (${px}, ${pz})`,
    );
  }

  // worldLayout terrainHeightAt must delegate to morrosEstradaHeightAt inside domain
  assert.equal(isMorrosEstradaDomain(MORROS_SPAWN_POINT.x, MORROS_SPAWN_POINT.z), true);
  assert.equal(isMorrosEstradaDomain(3850, -780), true);
  assert.equal(
    terrainHeightAt(MORROS_SPAWN_POINT.x, MORROS_SPAWN_POINT.z),
    morrosEstradaHeightAt(MORROS_SPAWN_POINT.x, MORROS_SPAWN_POINT.z),
  );
});

test('Morros dirt road is painted directly on terrain (zero F10 dirtRoads) with prolonged corridor & both forks', () => {
  const fullDoc = buildDefaultWorldMap();
  const morrosDoc = filterWorldMapForMap(fullDoc, 'morros_estrada');

  assert.equal(
    morrosDoc.dirtRoads.length,
    0,
    'Morros dirt road must be painted on terrain shader, NOT created as F10 dirtRoads objects',
  );

  // Core section
  const mainX = 1850;
  const mainZ = morrosRoadCenterZ(mainX);
  const centerSurf = getMorrosRoadSurfaceAt(mainX, mainZ);
  assert.equal(centerSurf.kind, 'main_road');
  assert.ok(centerSurf.roadMask > 0.85, 'Road center must have strong painted dirt mask');
  assert.equal(getZoneName(mainX, mainZ), 'Estrada de Terra · Morros');

  // Prolonged East section
  const farX = 3720;
  const farZ = morrosRoadCenterZ(farX);
  const farSurf = getMorrosRoadSurfaceAt(farX, farZ);
  assert.equal(farSurf.kind, 'main_road');
  assert.ok(farSurf.roadMask > 0.85, 'Prolonged East road must have painted dirt mask');

  // Subtle dual tire ruts offset from centerline
  const rutSurf = getMorrosRoadSurfaceAt(mainX, mainZ + 1.05);
  assert.ok(rutSurf.tireTrackFactor > 0.15, 'Expected visible tire track factor off centerline');

  // Southern branch fork
  const branchZ = (MORROS_BRANCH_START_Z + MORROS_BRANCH_END_Z) * 0.5;
  const branchX = morrosBranchRoadCenterX(branchZ);
  const branchSurf = getMorrosRoadSurfaceAt(branchX, branchZ);
  assert.equal(branchSurf.kind, 'branch_road');
  assert.ok(branchSurf.roadMask > 0.7);

  // Northern branch fork
  const nBranchZ = (MORROS_NORTH_BRANCH_START_Z + MORROS_NORTH_BRANCH_END_Z) * 0.5;
  const nBranchX = morrosNorthBranchCenterX(nBranchZ);
  const nBranchSurf = getMorrosRoadSurfaceAt(nBranchX, nBranchZ);
  assert.equal(nBranchSurf.kind, 'branch_road');
  assert.ok(nBranchSurf.roadMask > 0.7);
});

test('Morros wind field uses one coherent direction matching MORROS_WIND_CONFIG (L · Rumo 73°) across all regions', () => {
  assert.equal(MORROS_WIND_CONFIG.directionDeg, 73);
  const dirRad = (MORROS_WIND_CONFIG.directionDeg * Math.PI) / 180;
  const refX = Math.sin(dirRad);
  const refZ = -Math.cos(dirRad);

  const spots = [
    [MORROS_SPAWN_POINT.x, MORROS_SPAWN_POINT.z],
    [1420, -640],
    [3560, 480],
    [3820, -720],
  ];
  for (const [sx, sz] of spots) {
    const w = evaluateWindFieldAt(sx, sz, 12.5);
    const mag = Math.hypot(w.windX, w.windZ);
    const dot = (w.windX / mag) * refX + (w.windZ / mag) * refZ;
    assert.ok(dot > 0.98, `Expected coherent Rumo 73° (L) wind at (${sx},${sz}), dot=${dot.toFixed(4)}`);
  }
});

test('Morros decorative snagged kites reuse all 5 real models, 3 silk styles, and authentic rabiola rules', () => {
  const fullDoc = buildDefaultWorldMap();
  const morrosDoc = filterWorldMapForMap(fullDoc, 'morros_estrada');
  const kites = morrosDoc.decorativeKites ?? [];

  assert.ok(kites.length >= 60, `Expected expanded distribution of snagged kites, got ${kites.length}`);
  assert.ok(morrosDoc.trees.length >= 280, `Expected expanded lush tree count, got ${morrosDoc.trees.length}`);

  const models = new Set(kites.map((k) => k.modelId));
  for (const required of ['tradicional', 'peixinho', 'raia', 'flechinha', 'raia_veloster'] as const) {
    assert.ok(models.has(required), `Missing required kite model: ${required}`);
  }

  const silkStyles = new Set(kites.map((k) => k.silkStyle));
  for (const requiredStyle of ['lisa', 'listrada', 'estampada'] as const) {
    assert.ok(silkStyles.has(requiredStyle), `Missing required silk style: ${requiredStyle}`);
  }

  const hosts = new Set(kites.map((k) => k.host));
  assert.ok(hosts.has('wire'), 'Expected kites snagged on wires');
  assert.ok(hosts.has('pole'), 'Expected kites snagged near poles');
  assert.ok(hosts.has('tree'), 'Expected kites snagged in trees');

  // Strictly respect models without rabiola
  for (const k of kites) {
    if (kiteHasRabiola(k.modelId)) {
      assert.ok(k.rabiolaMeters > 0.5, `${k.id} (${k.modelId}) should keep its original rabiola`);
      assert.ok((k.rabiolaPalette?.length ?? 0) >= 1, `${k.id} should define ribbon palette colors`);
    } else {
      assert.equal(
        k.rabiolaMeters,
        0,
        `${k.id} (${k.modelId}) does not have rabiola and must have rabiolaMeters === 0`,
      );
    }

    if (k.host === 'wire') {
      assert.ok(
        morrosDoc.wireLinks.some((w) => w.id === k.hostId),
        `Wire kite ${k.id} references missing hostId ${k.hostId}`,
      );
    } else if (k.host === 'pole') {
      assert.ok(
        morrosDoc.poles.some((p) => p.id === k.hostId),
        `Pole kite ${k.id} references missing hostId ${k.hostId}`,
      );
    } else if (k.host === 'tree') {
      assert.ok(
        morrosDoc.trees.some((t) => t.id === k.hostId),
        `Tree kite ${k.id} references missing hostId ${k.hostId}`,
      );
    }
  }
});

test('Morros trees maintain clearance from power wires & roads and expanded F10 entities round-trip cleanly', () => {
  const fullDoc = buildDefaultWorldMap();
  const morrosDoc = filterWorldMapForMap(fullDoc, 'morros_estrada');
  const poleById = new Map(morrosDoc.poles.map((p) => [p.id, p]));

  for (const t of morrosDoc.trees) {
    const roadSurf = getMorrosRoadSurfaceAt(t.x, t.z);
    assert.ok(roadSurf.roadMask < 0.05, `Tree ${t.id} should stay off painted dirt road`);
  }

  for (const wire of morrosDoc.wireLinks) {
    const a = poleById.get(wire.fromPoleId);
    const b = poleById.get(wire.toPoleId);
    assert.ok(a && b);
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    for (const t of morrosDoc.trees) {
      const u = Math.max(0, Math.min(1, ((t.x - a.x) * vx + (t.z - a.z) * vz) / lenSq));
      const cx = a.x + u * vx;
      const cz = a.z + u * vz;
      const dist = Math.hypot(t.x - cx, t.z - cz);
      assert.ok(dist >= 8.5, `Tree ${t.id} too close (${dist.toFixed(1)}m) to wire ${wire.id}`);
    }
  }

  // Simulate F10 house placement far in the expanded East region + save validation + reload merge
  const farHouseX = MORROS_PLAYABLE_BOUNDS.maxX - 40;
  const farHouseZ = -700;
  const scopedEdit = filterWorldMapForMap(fullDoc, 'morros_estrada');
  scopedEdit.houses.push({
    id: 'house-morros-f10-test',
    x: farHouseX,
    z: farHouseZ,
    baseY: morrosEstradaHeightAt(farHouseX, farHouseZ),
    width: 6,
    depth: 5,
    height: 3.6,
    rotationY: 0.2,
    wallColor: '#e2d8c5',
    trimColor: '#7c2d12',
    accentColor: '#4d7c0f',
    roofStyle: 'colonial',
    stories: 1,
    hasWaterTank: false,
    region: 'morros',
  });

  const merged = mergeMapEditsIntoFullDocument(fullDoc, scopedEdit, 'morros_estrada');
  const validated = validateWorldMapDocument(JSON.parse(JSON.stringify(merged)));
  assert.ok(validated, 'Merged Morros F10 map must pass validateWorldMapDocument');
  assert.equal(validated.morrosLayoutRevision, MORROS_LAYOUT_REVISION);

  const reloadedMorros = filterWorldMapForMap(validated, 'morros_estrada');
  const savedHouse = reloadedMorros.houses.find((h) => h.id === 'house-morros-f10-test');
  assert.ok(savedHouse, 'Expanded East F10 house must survive validation');
  assert.equal(savedHouse.x, farHouseX, 'Expanded East X must not be clamped');
  assert.equal(savedHouse.z, farHouseZ, 'Expanded North Z must not be clamped');
  assert.equal(
    reloadedMorros.decorativeKites?.length,
    morrosDoc.decorativeKites?.length,
    'Decorative kites must persist intact across F10 save/reload',
  );
  assert.equal(classifyEntityToMapZone(farHouseX, farHouseZ, 'house-morros-f10-test'), 'morros_estrada');

  // Ensure legacy v1 saved docs upgrade idempotently without losing user edits or Bairro
  const legacyV1Doc = {
    ...fullDoc,
    morrosLayoutRevision: 1,
    trees: fullDoc.trees.filter((t) => !(t.id.startsWith('morros-tree-') && Number(t.id.split('-').pop()) >= 104)),
    houses: [
      ...fullDoc.houses.filter((h) => classifyEntityToMapZone(h.x, h.z, h.id) !== 'morros_estrada'),
      ...fullDoc.houses.filter((h) => h.id === 'morros-house-0' || h.id === 'morros-house-1'),
      {
        id: 'user-custom-morros-house',
        x: 1742,
        z: 192,
        baseY: 9,
        width: 5,
        depth: 5,
        height: 3.2,
        rotationY: 0,
        wallColor: '#ffffff',
        trimColor: '#333333',
        accentColor: '#111111',
        roofStyle: 'colonial' as const,
        stories: 1 as const,
        hasWaterTank: false,
        region: 'morros' as const,
      },
    ],
  };
  const upgraded = ensureMorrosMapSeeded(legacyV1Doc, fullDoc);
  assert.equal(upgraded.morrosLayoutRevision, MORROS_LAYOUT_REVISION);
  const upgradedMorros = filterWorldMapForMap(upgraded, 'morros_estrada');
  assert.ok(upgradedMorros.houses.some((h) => h.id === 'user-custom-morros-house'), 'User edit must be preserved on v1->v2 upgrade');
  assert.ok(upgradedMorros.houses.some((h) => h.id === 'morros-house-3'), 'New expanded farmhouse must be appended on v1->v2 upgrade');
  assert.equal(upgradedMorros.trees.length, morrosDoc.trees.length, 'Expanded trees must be appended on v1->v2 upgrade');
  assert.equal(
    filterWorldMapForMap(upgraded, 'bairro_livre').houses.length,
    filterWorldMapForMap(fullDoc, 'bairro_livre').houses.length,
  );
});
