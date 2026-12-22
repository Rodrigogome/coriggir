import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  MAP_DEFINITIONS,
  MAP_PREVIEW_IMAGES,
  getMapSpawnPoint,
} from './gameSettings';
import {
  FESTIVAL_CAR_SPAWN,
  PIPAO_CAR_SPAWN,
  classifyEntityToMapZone,
  filterWorldMapForMap,
  getMapCarSpawnerAnchor,
  getMapEditorCameraBounds,
  getMapEditorTeleports,
  getMapPlayableBounds,
  isTerrainChunkInMap,
  mergeMapEditsIntoFullDocument,
} from './mapPartition';
import { createInitialPlayerState, stepPlayer } from './physics';
import {
  createInitialPlayerCarState,
  stepPlayerCarPhysics,
} from './trafficCars';
import type { PlayableMapId } from './types';
import {
  buildCollidersFromWorldMap,
  buildDefaultWorldMap,
  surfaceHeightAt,
} from './worldLayout';
import { validateWorldMapDocument } from './worldMapData';

const ALL_MAP_IDS: readonly PlayableMapId[] = [
  'bairro_livre',
  'pipao_rabioludo',
  'festival',
  'morros_estrada',
];

function loadLiveWorldMapOrDefault() {
  const worldMapPath = path.join(process.cwd(), '.data', 'world-map.json');
  if (fs.existsSync(worldMapPath)) {
    const parsed = JSON.parse(fs.readFileSync(worldMapPath, 'utf8'));
    const validated = validateWorldMapDocument(parsed);
    if (validated) return validated;
  }
  return buildDefaultWorldMap();
}

test('Selector exposes all 4 maps with distinct assets and valid spawn anchors', () => {
  assert.deepEqual(
    MAP_DEFINITIONS.map((m) => m.id),
    ['bairro_livre', 'pipao_rabioludo', 'festival', 'morros_estrada'],
  );
  assert.equal(MAP_DEFINITIONS[0].name, 'Bairro + Favela');
  assert.equal(MAP_DEFINITIONS[1].name, 'Canavial de Canas');
  assert.equal(MAP_DEFINITIONS[2].name, 'Festival');
  assert.equal(MAP_DEFINITIONS[3].name, 'Morros');

  assert.equal(MAP_PREVIEW_IMAGES.bairro_livre, '/assets/maps/mapa-bairro-favela.jpg');
  assert.equal(MAP_PREVIEW_IMAGES.pipao_rabioludo, '/assets/maps/mapa-canavial.jpg');
  assert.equal(MAP_PREVIEW_IMAGES.festival, '/assets/maps/mapa-festival.jpg');
  assert.equal(MAP_PREVIEW_IMAGES.morros_estrada, '/assets/maps/mapa-morros.jpg');
  assert.notEqual(MAP_PREVIEW_IMAGES.festival, MAP_PREVIEW_IMAGES.bairro_livre);
  assert.notEqual(MAP_PREVIEW_IMAGES.festival, MAP_PREVIEW_IMAGES.pipao_rabioludo);

  for (const mapId of ALL_MAP_IDS) {
    const spawn = getMapSpawnPoint(mapId);
    const bounds = getMapPlayableBounds(mapId);
    assert.ok(
      spawn.x >= bounds.minX && spawn.x <= bounds.maxX,
      `Spawn X for ${mapId} must lie within its playable bounds`,
    );
    assert.ok(
      spawn.z >= bounds.minZ && spawn.z <= bounds.maxZ,
      `Spawn Z for ${mapId} must lie within its playable bounds`,
    );
  }

  assert.equal(getMapCarSpawnerAnchor('festival').z, FESTIVAL_CAR_SPAWN.z);
  assert.equal(getMapCarSpawnerAnchor('pipao_rabioludo').x, PIPAO_CAR_SPAWN.x);
});

test('Terrain chunk partitioning isolates each map strictly below full-world 224 chunk grid', () => {
  const counts: Record<PlayableMapId, number> = {
    bairro_livre: 0,
    pipao_rabioludo: 0,
    festival: 0,
    morros_estrada: 0,
  };

  for (let row = -2; row < 16; row++) {
    for (let col = 0; col <= 16; col++) {
      for (const mapId of ALL_MAP_IDS) {
        if (isTerrainChunkInMap(row, col, mapId)) {
          counts[mapId] += 1;
        }
      }
    }
  }

  assert.equal(counts.bairro_livre, 24);
  assert.equal(counts.festival, 35);
  assert.equal(counts.pipao_rabioludo, 100);
  assert.equal(counts.morros_estrada, 77);
  for (const mapId of ALL_MAP_IDS) {
    assert.ok(counts[mapId] > 0 && counts[mapId] < 224);
  }
  // Bairro, Festival, and Morros share zero terrain chunks
  for (let row = -2; row < 16; row++) {
    for (let col = 0; col <= 16; col++) {
      assert.ok(
        !(isTerrainChunkInMap(row, col, 'bairro_livre') && isTerrainChunkInMap(row, col, 'festival')),
        `Bairro and Festival must not overlap on chunk (${row},${col})`,
      );
      assert.ok(
        !(isTerrainChunkInMap(row, col, 'morros_estrada') && isTerrainChunkInMap(row, col, 'bairro_livre')),
        `Morros and Bairro must not overlap on chunk (${row},${col})`,
      );
      assert.ok(
        !(isTerrainChunkInMap(row, col, 'morros_estrada') && isTerrainChunkInMap(row, col, 'festival')),
        `Morros and Festival must not overlap on chunk (${row},${col})`,
      );
      assert.ok(
        !(isTerrainChunkInMap(row, col, 'morros_estrada') && isTerrainChunkInMap(row, col, 'pipao_rabioludo')),
        `Morros and Pipão must not overlap on chunk (${row},${col})`,
      );
    }
  }
});

test('filterWorldMapForMap strictly isolates houses, roads, wires, colliders, and bots per map', () => {
  const fullDoc = loadLiveWorldMapOrDefault();

  const bairroDoc = filterWorldMapForMap(fullDoc, 'bairro_livre');
  const pipaoDoc = filterWorldMapForMap(fullDoc, 'pipao_rabioludo');
  const festivalDoc = filterWorldMapForMap(fullDoc, 'festival');

  // Zero Bairro houses in Canavial or Festival
  assert.ok(bairroDoc.houses.length >= 100, 'Bairro + Favela must preserve all community houses');
  assert.equal(pipaoDoc.houses.length, 0, 'Canavial must not load Bairro houses');
  assert.ok(
    festivalDoc.houses.every((h) => h.z >= 2450),
    'Festival houses must only exist inside Festival domain',
  );

  // Collector bots exist ONLY in Canavial de Pipão
  assert.equal(bairroDoc.collectorBots?.length ?? 0, 0);
  assert.equal(festivalDoc.collectorBots?.length ?? 0, 0);

  // Every wire link in a scoped doc has both endpoint poles inside the same scoped doc
  for (const [mapId, doc] of [
    ['bairro_livre', bairroDoc],
    ['pipao_rabioludo', pipaoDoc],
    ['festival', festivalDoc],
  ] as const) {
    const poleIds = new Set(doc.poles.map((p) => p.id));
    for (const wire of doc.wireLinks) {
      assert.ok(
        poleIds.has(wire.fromPoleId) && poleIds.has(wire.toPoleId),
        `Scoped doc for ${mapId} must never dangle wire links across map boundaries`,
      );
    }
    for (const tree of doc.trees) {
      assert.equal(
        classifyEntityToMapZone(tree.x, tree.z, tree.id),
        mapId,
        `Tree ${tree.id} leaked into ${mapId}`,
      );
    }
  }

  // Colliders strictly exclude shops/landmarks from other maps
  const bairroColliders = buildCollidersFromWorldMap(bairroDoc, 'bairro_livre').boxColliders;
  const pipaoColliders = buildCollidersFromWorldMap(pipaoDoc, 'pipao_rabioludo').boxColliders;
  const festivalColliders = buildCollidersFromWorldMap(festivalDoc, 'festival').boxColliders;

  assert.ok(
    bairroColliders.some((c) => c.minZ < 200 && c.maxZ < 220),
    'Bairro colliders must include Seu Zé KiteShop',
  );
  assert.ok(
    !bairroColliders.some((c) => c.minZ > 2400),
    'Bairro colliders must contain zero Festival obstacles',
  );
  assert.ok(
    !pipaoColliders.some((c) => c.maxX < 25 && c.minZ < 600),
    'Canavial colliders must contain zero Bairro shops/obstacles',
  );
  assert.ok(
    festivalColliders.some((c) => c.minZ > 3080 && c.maxZ < 3140),
    'Festival colliders must include Barraca de Bambu',
  );
  assert.ok(
    !festivalColliders.some((c) => c.minZ < 600),
    'Festival colliders must contain zero Bairro obstacles',
  );
});

test('mergeMapEditsIntoFullDocument persists F10 edits to one map without touching others or Estrada archive', () => {
  const fullDoc = buildDefaultWorldMap();
  const initialHouseCount = fullDoc.houses.length;
  const scopedFestival = filterWorldMapForMap(fullDoc, 'festival');

  scopedFestival.houses.push({
    id: 'house-festival-test-edit',
    x: -45,
    z: 2920,
    baseY: 2.0,
    width: 6,
    depth: 6,
    height: 4,
    rotationY: 0,
    wallColor: '#8B5A2B',
    trimColor: '#E2E8F0',
    accentColor: '#7C2D12',
    roofStyle: 'colonial',
    stories: 1,
    hasWaterTank: false,
  });

  const merged = mergeMapEditsIntoFullDocument(fullDoc, scopedFestival, 'festival');
  assert.equal(merged.houses.length, initialHouseCount + 1);
  assert.ok(merged.houses.some((h) => h.id === 'house-festival-test-edit'));

  // Bairro houses remain identical
  const originalBairro = filterWorldMapForMap(fullDoc, 'bairro_livre');
  const mergedBairro = filterWorldMapForMap(merged, 'bairro_livre');
  assert.equal(mergedBairro.houses.length, originalBairro.houses.length);
  assert.equal(mergedBairro.trees.length, originalBairro.trees.length);
  assert.equal(mergedBairro.bots?.length ?? 0, originalBairro.bots?.length ?? 0);
});

test('Editor teleport presets and camera bounds match active map only', () => {
  assert.deepEqual(getMapEditorTeleports('festival'), ['festival', 'mata', 'player']);
  assert.deepEqual(getMapEditorTeleports('pipao_rabioludo'), ['pipao', 'player']);
  assert.deepEqual(getMapEditorTeleports('morros_estrada'), ['morros', 'player']);
  assert.deepEqual(getMapEditorTeleports('bairro_livre'), [
    'bairro',
    'favela',
    'serra',
    'player',
  ]);
  for (const mapId of ALL_MAP_IDS) {
    const cam = getMapEditorCameraBounds(mapId);
    const play = getMapPlayableBounds(mapId);
    assert.ok(cam.minX <= play.minX && cam.maxX >= play.maxX);
    assert.ok(cam.minZ <= play.minZ && cam.maxZ >= play.maxZ);
  }
});

test('Player movement and car physics remain strictly clamped inside each active map bounds', () => {
  for (const mapId of ALL_MAP_IDS) {
    const bounds = getMapPlayableBounds(mapId);
    const spawn = getMapSpawnPoint(mapId);
    const player = createInitialPlayerState();
    player.x = bounds.maxX + 40;
    player.z = bounds.minZ - 40;
    player.y = surfaceHeightAt(spawn.x, spawn.z) + 1.75;

    stepPlayer(
      player,
      {
        forward: 0,
        strafe: 0,
        sprint: false,
        jumpPressed: false,
        jumpHeld: false,
      },
      0.016,
      [],
      [],
      bounds,
    );
    assert.ok(player.x >= bounds.minX && player.x <= bounds.maxX);
    assert.ok(player.z >= bounds.minZ && player.z <= bounds.maxZ);

    const car = createInitialPlayerCarState(surfaceHeightAt);
    car.x = bounds.minX - 50;
    car.z = bounds.maxZ + 50;
    car.yaw = spawn.yaw;
    stepPlayerCarPhysics(
      car,
      { throttle: 0, steer: 0, brake: false },
      0.016,
      surfaceHeightAt,
      [],
      [],
      undefined,
      bounds,
    );
    assert.ok(car.x >= bounds.minX && car.x <= bounds.maxX);
    assert.ok(car.z >= bounds.minZ && car.z <= bounds.maxZ);
  }
});
