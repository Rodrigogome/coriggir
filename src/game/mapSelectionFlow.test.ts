import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  MAP_DEFINITIONS,
  MAP_PREVIEW_IMAGES,
  getMapDefinition,
  getMapSpawnPoint,
} from './gameSettings.ts';
import {
  classifyEntityToMapZone,
  filterWorldMapForMap,
  getMapCarSpawnerAnchor,
  getMapEditorCameraBounds,
  getMapPlayableBounds,
  isPlayerCarEnabledOnMap,
  isTerrainChunkInMap,
} from './mapPartition.ts';
import { MULTIPLAYER_MAPS, getMultiplayerMapName } from './multiplayerTypes.ts';
import type { PlayableMapId } from './types.ts';
import {
  buildCollidersFromWorldMap,
  buildDefaultWorldMap,
  getZoneName,
  setActiveWorldMap,
  surfaceHeightAt,
  terrainHeightAt,
  WALKABLE_LAJES,
} from './worldLayout.ts';
import {
  ensureMorrosMapSeeded,
  upgradeLegacyPipaoMapEntries,
  validateWorldMapDocument,
} from './worldMapData.ts';

function loadSavedOrDefaultFullMap() {
  const savedPath = path.resolve(process.cwd(), '.data/world-map.json');
  const defaults = buildDefaultWorldMap();
  if (fs.existsSync(savedPath)) {
    const raw = JSON.parse(fs.readFileSync(savedPath, 'utf-8'));
    const validated = validateWorldMapDocument(raw);
    if (validated) {
      return ensureMorrosMapSeeded(upgradeLegacyPipaoMapEntries(validated, defaults), defaults);
    }
  }
  return defaults;
}

function isInsideBounds(
  x: number,
  z: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  return x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
}

function countChunkIndices(mapId: PlayableMapId): string[] {
  const keys: string[] = [];
  for (let row = -2; row < 16; row++) {
    for (let col = 0; col <= 16; col++) {
      if (isTerrainChunkInMap(row, col, mapId)) {
        keys.push(`${row}:${col}`);
      }
    }
  }
  return keys;
}

test('map definitions and multiplayer map IDs stay strictly aligned across all 4 maps', () => {
  const expectedIds: PlayableMapId[] = [
    'bairro_livre',
    'pipao_rabioludo',
    'festival',
    'morros_estrada',
  ];
  assert.deepEqual(
    MAP_DEFINITIONS.map((m) => m.id),
    expectedIds,
  );
  assert.deepEqual(
    MULTIPLAYER_MAPS.map((m) => m.id),
    expectedIds,
  );
  for (const id of expectedIds) {
    assert.equal(getMapDefinition(id).id, id);
    const previewPath = MAP_PREVIEW_IMAGES[id];
    assert.ok(previewPath.startsWith('/assets/maps/'), `Official preview path expected for ${id}`);
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', previewPath.replace(/^\//, ''))),
      `Official preview file missing on disk for ${id}: ${previewPath}`,
    );
    assert.ok(getMultiplayerMapName(id).length > 0, `Missing multiplayer name for ${id}`);
  }
  assert.equal(new Set(expectedIds.map((id) => MAP_PREVIEW_IMAGES[id])).size, 4);
  assert.equal(getMapDefinition('bairro_livre').name, 'Bairro + Favela');
  assert.equal(getMapDefinition('pipao_rabioludo').name, 'Canavial de Canas');
  assert.equal(getMapDefinition('festival').name, 'Festival');
  assert.equal(getMapDefinition('morros_estrada').name, 'Morros');
  assert.equal(getMultiplayerMapName('bairro_livre'), 'Bairro + Favela');
  assert.equal(getMultiplayerMapName('pipao_rabioludo'), 'Canavial de Canas');
  assert.equal(getMultiplayerMapName('festival'), 'Festival');
  assert.equal(getMultiplayerMapName('morros_estrada'), 'Morros');
});

test('each map has its own isolated spawn point inside its own bounds and zone', () => {
  const bairroSpawn = getMapSpawnPoint('bairro_livre');
  const canavialSpawn = getMapSpawnPoint('pipao_rabioludo');
  const festivalSpawn = getMapSpawnPoint('festival');
  const morrosSpawn = getMapSpawnPoint('morros_estrada');

  // Must never share spawn points
  assert.ok(Math.hypot(canavialSpawn.x - bairroSpawn.x, canavialSpawn.z - bairroSpawn.z) > 1000);
  assert.ok(Math.hypot(festivalSpawn.x - bairroSpawn.x, festivalSpawn.z - bairroSpawn.z) > 1000);
  assert.ok(Math.hypot(festivalSpawn.x - canavialSpawn.x, festivalSpawn.z - canavialSpawn.z) > 500);
  assert.ok(Math.hypot(morrosSpawn.x - bairroSpawn.x, morrosSpawn.z - bairroSpawn.z) > 1000);
  assert.ok(Math.hypot(morrosSpawn.x - canavialSpawn.x, morrosSpawn.z - canavialSpawn.z) > 1000);
  assert.ok(Math.hypot(morrosSpawn.x - festivalSpawn.x, morrosSpawn.z - festivalSpawn.z) > 1000);

  // Each spawn inside its own playable bounds with finite heights
  for (const mapId of ['pipao_rabioludo', 'bairro_livre', 'festival', 'morros_estrada'] as const) {
    const spawn = getMapSpawnPoint(mapId);
    const bounds = getMapPlayableBounds(mapId);
    assert.ok(
      isInsideBounds(spawn.x, spawn.z, bounds),
      `Spawn for ${mapId} (${spawn.x}, ${spawn.z}) must lie inside its playable bounds`,
    );
    const ty = terrainHeightAt(spawn.x, spawn.z);
    const sy = surfaceHeightAt(spawn.x, spawn.z);
    assert.ok(Number.isFinite(ty), `terrainHeightAt must be finite for ${mapId}`);
    assert.ok(Number.isFinite(sy), `surfaceHeightAt must be finite for ${mapId}`);
  }

  assert.equal(getZoneName(canavialSpawn.x, canavialSpawn.z), 'Arena Pipão Rabioludo');
  assert.equal(getZoneName(bairroSpawn.x, bairroSpawn.z), 'Largo da Entrada · Comunidade');
  assert.equal(getZoneName(festivalSpawn.x, festivalSpawn.z), 'Estacionamento · Festival de Pipas');
  assert.equal(getZoneName(morrosSpawn.x, morrosSpawn.z), 'Vale dos Ventos · Morros');
});

test('terrain chunk partitions isolate core map areas with zero cross-map center overlap', () => {
  const bairroChunks = new Set(countChunkIndices('bairro_livre'));
  const canavialChunks = new Set(countChunkIndices('pipao_rabioludo'));
  const festivalChunks = new Set(countChunkIndices('festival'));
  const morrosChunks = new Set(countChunkIndices('morros_estrada'));

  assert.ok(bairroChunks.size > 0 && bairroChunks.size < 224);
  assert.ok(canavialChunks.size > 0 && canavialChunks.size < 224);
  assert.ok(festivalChunks.size > 0 && festivalChunks.size < 224);
  assert.ok(morrosChunks.size > 0 && morrosChunks.size < 224);

  // Core spawn chunks must belong exclusively to their own map
  assert.ok(bairroChunks.has('1:1') && !canavialChunks.has('1:1') && !festivalChunks.has('1:1') && !morrosChunks.has('1:1'));
  assert.ok(canavialChunks.has('9:5') && !bairroChunks.has('9:5') && !festivalChunks.has('9:5') && !morrosChunks.has('9:5'));
  assert.ok(festivalChunks.has('13:1') && !bairroChunks.has('13:1') && !canavialChunks.has('13:1') && !morrosChunks.has('13:1'));
  assert.ok(morrosChunks.has('2:8') && !bairroChunks.has('2:8') && !canavialChunks.has('2:8') && !festivalChunks.has('2:8'));
});

test('repeated round-trip switching Canavial -> Lobby -> Bairro -> Lobby -> Festival preserves complete isolation', () => {
  const fullDoc = loadSavedOrDefaultFullMap();
  const sequences: PlayableMapId[][] = [
    ['pipao_rabioludo', 'bairro_livre', 'festival', 'morros_estrada'],
    ['morros_estrada', 'pipao_rabioludo', 'festival', 'bairro_livre'],
    ['festival', 'morros_estrada', 'pipao_rabioludo', 'bairro_livre'],
  ];

  // Collect baseline snapshots of each map
  const baselineCounts = new Map<PlayableMapId, Record<string, number>>();
  for (const mapId of ['pipao_rabioludo', 'bairro_livre', 'festival', 'morros_estrada'] as const) {
    const scoped = filterWorldMapForMap(fullDoc, mapId);
    setActiveWorldMap(scoped);
    const cols = buildCollidersFromWorldMap(scoped, mapId);
    baselineCounts.set(mapId, {
      houses: scoped.houses.length,
      trees: scoped.trees.length,
      poles: scoped.poles.length,
      wireLinks: scoped.wireLinks.length,
      dirtRoads: scoped.dirtRoads.length,
      asphaltRoads: scoped.asphaltRoads.length,
      walls: scoped.walls.length,
      props: scoped.props.length,
      bots: scoped.bots?.length ?? 0,
      sidewalks: scoped.sidewalks.length,
      boxColliders: cols.boxColliders.length,
      cylinderColliders: cols.cylinderColliders.length,
      lajes: WALKABLE_LAJES.length,
    });
  }

  for (let round = 0; round < sequences.length; round++) {
    for (const targetMap of sequences[round]) {
      // Simulate unloadActiveMap clearing active map state
      setActiveWorldMap(null);

      // Load ONLY targetMap
      const scoped = filterWorldMapForMap(fullDoc, targetMap);
      setActiveWorldMap(scoped);
      const { boxColliders, cylinderColliders } = buildCollidersFromWorldMap(scoped, targetMap);
      const spawn = getMapSpawnPoint(targetMap);
      const bounds = getMapPlayableBounds(targetMap);

      assert.ok(isInsideBounds(spawn.x, spawn.z, bounds), `Round ${round} ${targetMap}: spawn out of bounds`);
      assert.equal(
        isPlayerCarEnabledOnMap(targetMap),
        targetMap === 'pipao_rabioludo',
        `Round ${round} ${targetMap}: car flag mismatch`,
      );
      const carAnchor = getMapCarSpawnerAnchor(targetMap);
      assert.ok(Number.isFinite(carAnchor.x) && Number.isFinite(carAnchor.z));

      // Verify zero cross-map entity leakage & zero drift from baseline
      const expected = baselineCounts.get(targetMap)!;
      assert.equal(scoped.houses.length, expected.houses, `Round ${round} ${targetMap}: houses drifted`);
      assert.equal(scoped.trees.length, expected.trees, `Round ${round} ${targetMap}: trees drifted`);
      assert.equal(scoped.poles.length, expected.poles, `Round ${round} ${targetMap}: poles drifted`);
      assert.equal(scoped.wireLinks.length, expected.wireLinks, `Round ${round} ${targetMap}: wireLinks drifted`);
      assert.equal(scoped.dirtRoads.length, expected.dirtRoads, `Round ${round} ${targetMap}: dirtRoads drifted`);
      assert.equal(scoped.asphaltRoads.length, expected.asphaltRoads, `Round ${round} ${targetMap}: asphaltRoads drifted`);
      assert.equal(scoped.walls.length, expected.walls, `Round ${round} ${targetMap}: walls drifted`);
      assert.equal(scoped.props.length, expected.props, `Round ${round} ${targetMap}: props drifted`);
      assert.equal(scoped.bots?.length ?? 0, expected.bots, `Round ${round} ${targetMap}: bots drifted`);
      assert.equal(scoped.sidewalks.length, expected.sidewalks, `Round ${round} ${targetMap}: sidewalks drifted`);
      assert.equal(boxColliders.length, expected.boxColliders, `Round ${round} ${targetMap}: boxColliders drifted`);
      assert.equal(
        cylinderColliders.length,
        expected.cylinderColliders,
        `Round ${round} ${targetMap}: cylinderColliders drifted`,
      );
      assert.equal(WALKABLE_LAJES.length, expected.lajes, `Round ${round} ${targetMap}: lajes leaked`);

      // Strict map-specific invariants
      if (targetMap === 'pipao_rabioludo') {
        assert.equal(scoped.houses.length, 0, 'Canavial must not contain Bairro houses');
        assert.equal(scoped.poles.length, 0, 'Canavial must not contain Bairro poles');
        assert.equal(scoped.wireLinks.length, 0, 'Canavial must not contain Bairro wires');
        assert.equal(scoped.asphaltRoads.length, 0, 'Canavial must not contain Bairro asphalt');
        assert.equal(scoped.sidewalks.length, 0, 'Canavial must not contain Bairro sidewalks');
        assert.equal(WALKABLE_LAJES.length, 0, 'Canavial must not contain Bairro walkable lajes');
        assert.ok(scoped.trees.length > 0, 'Canavial must contain its own trees');
        assert.ok(scoped.dirtRoads.length > 0, 'Canavial must contain its own dirt roads');
        assert.ok((scoped.bots?.length ?? 0) > 0, 'Canavial must contain its own bots');
        assert.ok(
          !boxColliders.some((c) => c.id.includes('shop') || c.id.includes('bike') || c.id.includes('bamboo')),
          'Canavial must not contain Bairro/Festival shop colliders',
        );
      } else if (targetMap === 'festival') {
        assert.equal(WALKABLE_LAJES.length, 0, 'Festival must not contain Bairro walkable lajes');
        assert.ok(
          boxColliders.some((c) => c.id.includes('bamboo')),
          'Festival must contain Barraca de Bambu colliders',
        );
        assert.ok(
          !boxColliders.some((c) => c.id.includes('bike')),
          'Festival must not contain Bairro Bike Shop colliders',
        );
      } else if (targetMap === 'morros_estrada') {
        assert.equal(WALKABLE_LAJES.length, 0, 'Morros must not contain Bairro walkable lajes');
        assert.equal(scoped.dirtRoads.length, 0, 'Morros dirt road must be painted on terrain, not F10 dirtRoads');
        assert.ok(scoped.poles.length >= 15, 'Morros must contain its own poles');
        assert.ok(scoped.wireLinks.length >= 14, 'Morros must contain its own wireLinks');
        assert.ok(scoped.trees.length >= 50, 'Morros must contain its own trees');
        assert.ok((scoped.decorativeKites?.length ?? 0) >= 30, 'Morros must contain decorative snagged kites');
        assert.ok(
          !boxColliders.some((c) => c.id.includes('bamboo') || c.id.includes('bike')),
          'Morros must not contain Bairro/Festival shop colliders',
        );
      } else {
        assert.ok(scoped.houses.length > 100, 'Bairro must contain its houses');
        assert.ok(scoped.poles.length > 50, 'Bairro must contain its poles');
        assert.ok(WALKABLE_LAJES.length > 0, 'Bairro must contain its walkable lajes');
        assert.ok(
          !boxColliders.some((c) => c.id.includes('bamboo')),
          'Bairro must not contain Festival Barraca de Bambu colliders',
        );
      }

      // Every scoped entity coordinate must be finite, belong to targetMap, and stay inside map camera bounds
      const camBounds = getMapEditorCameraBounds(targetMap);
      for (const t of scoped.trees) {
        assert.ok(
          Number.isFinite(t.x) && Number.isFinite(t.z) && isInsideBounds(t.x, t.z, camBounds),
          `Round ${round} ${targetMap}: tree ${t.id} out of bounds (${t.x}, ${t.z})`,
        );
        assert.equal(
          classifyEntityToMapZone(t.x, t.z, t.id),
          targetMap,
          `Round ${round} ${targetMap}: tree ${t.id} misclassified as ${classifyEntityToMapZone(t.x, t.z, t.id)}`,
        );
      }
      for (const h of scoped.houses) {
        assert.ok(
          Number.isFinite(h.x) && Number.isFinite(h.z) && isInsideBounds(h.x, h.z, camBounds),
          `Round ${round} ${targetMap}: house ${h.id} out of bounds (${h.x}, ${h.z})`,
        );
        assert.equal(
          classifyEntityToMapZone(h.x, h.z, h.id),
          targetMap,
          `Round ${round} ${targetMap}: house ${h.id} misclassified as ${classifyEntityToMapZone(h.x, h.z, h.id)}`,
        );
      }
    }
  }
});

test('repeated upgradeLegacyPipaoMapEntries and ensureMorrosMapSeeded are idempotent and keep all 4 maps intact', () => {
  const fullDoc = loadSavedOrDefaultFullMap();
  const defaults = buildDefaultWorldMap();
  const pass1 = ensureMorrosMapSeeded(upgradeLegacyPipaoMapEntries(fullDoc, defaults), defaults);
  const pass2 = ensureMorrosMapSeeded(upgradeLegacyPipaoMapEntries(pass1, defaults), defaults);

  for (const mapId of ['bairro_livre', 'pipao_rabioludo', 'festival', 'morros_estrada'] as const) {
    const m1 = filterWorldMapForMap(pass1, mapId);
    const m2 = filterWorldMapForMap(pass2, mapId);
    assert.equal(m1.houses.length, m2.houses.length, `${mapId} houses changed across upgrade`);
    assert.equal(m1.trees.length, m2.trees.length, `${mapId} trees changed across upgrade`);
    assert.equal(m1.poles.length, m2.poles.length, `${mapId} poles changed across upgrade`);
    assert.equal(m1.dirtRoads.length, m2.dirtRoads.length, `${mapId} dirtRoads changed across upgrade`);
    assert.equal(m1.bots?.length ?? 0, m2.bots?.length ?? 0, `${mapId} bots changed across upgrade`);
    assert.equal(
      m1.decorativeKites?.length ?? 0,
      m2.decorativeKites?.length ?? 0,
      `${mapId} decorativeKites changed across upgrade`,
    );
  }
});
