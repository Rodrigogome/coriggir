import type { KiteModelId } from './kiteCustomization';
import type {
  PlayableMapId,
  TerrainModSpec,
  WorldMapDocument,
} from './types';
import { PLAYER_CAR_SPAWN } from './worldExpansionLayout';
import { WORLD_BOUNDS } from './worldLayout';
import { cloneWorldMapDocument } from './worldMapData';

export interface MapPlayableBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MapCarSpawnerAnchor {
  x: number;
  z: number;
  yaw: number;
}

export type MapRegionOwnership = PlayableMapId | 'estrada_corridor';

export const FESTIVAL_CAR_SPAWN: MapCarSpawnerAnchor = {
  x: -9.0,
  z: 2728.0,
  yaw: Math.PI,
};

export const PIPAO_CAR_SPAWN: MapCarSpawnerAnchor = {
  x: 816.0,
  z: 1948.0,
  yaw: -Math.PI / 2,
};

export const MAP_PLAYABLE_BOUNDS: Record<PlayableMapId, MapPlayableBounds> = {
  bairro_livre: {
    minX: -290,
    maxX: 290,
    minZ: -255,
    maxZ: 605,
  },
  festival: {
    minX: -320,
    maxX: 320,
    minZ: 2480,
    maxZ: 3740,
  },
  pipao_rabioludo: {
    minX: 20,
    maxX: 2780,
    minZ: 1380,
    maxZ: 2740,
  },
  morros_estrada: {
    minX: 1320,
    maxX: 3880,
    minZ: -860,
    maxZ: 660,
  },
};

export const MAP_EDITOR_CAMERA_BOUNDS: Record<PlayableMapId, MapPlayableBounds> = {
  bairro_livre: {
    minX: -540,
    maxX: 540,
    minZ: -500,
    maxZ: 960,
  },
  festival: {
    minX: -540,
    maxX: 580,
    minZ: 2150,
    maxZ: 3860,
  },
  pipao_rabioludo: {
    minX: -120,
    maxX: 2980,
    minZ: 1050,
    maxZ: 2980,
  },
  morros_estrada: {
    minX: 1160,
    maxX: 4120,
    minZ: -1020,
    maxZ: 820,
  },
};

export type EditorTeleportTarget =
  | 'bairro'
  | 'favela'
  | 'player'
  | 'serra'
  | 'estrada'
  | 'festival'
  | 'mata'
  | 'pipao'
  | 'morros';

export function getMapEditorTeleports(mapId: PlayableMapId): readonly EditorTeleportTarget[] {
  if (mapId === 'festival') {
    return ['festival', 'mata', 'player'];
  }
  if (mapId === 'pipao_rabioludo') {
    return ['pipao', 'player'];
  }
  if (mapId === 'morros_estrada') {
    return ['morros', 'player'];
  }
  return ['bairro', 'favela', 'serra', 'player'];
}

export function getMapPlayableBounds(mapId?: PlayableMapId): MapPlayableBounds {
  if (!mapId) return WORLD_BOUNDS;
  return MAP_PLAYABLE_BOUNDS[mapId] ?? WORLD_BOUNDS;
}

export function getMapEditorCameraBounds(mapId?: PlayableMapId): MapPlayableBounds {
  if (!mapId) return WORLD_BOUNDS;
  return MAP_EDITOR_CAMERA_BOUNDS[mapId] ?? WORLD_BOUNDS;
}

/**
 * Restricts the drivable player car and spawner exclusively to Canavial de Pipão.
 * Bairro + Favela and Festival must not spawn or allow the player car.
 */
export function isPlayerCarEnabledOnMap(mapId: PlayableMapId): boolean {
  return mapId === 'pipao_rabioludo';
}

export function isKiteModelAllowedInMap(
  modelId: KiteModelId | null | undefined,
  mapId?: PlayableMapId,
): boolean {
  if (!modelId) return false;
  if (mapId === 'pipao_rabioludo') {
    return modelId === 'tradicional';
  }
  return true;
}

export function resolveMapAllowedKiteModel(
  modelId: KiteModelId | undefined,
  mapId?: PlayableMapId,
): KiteModelId {
  if (mapId === 'pipao_rabioludo') {
    return 'tradicional';
  }
  return modelId ?? 'tradicional';
}

export function getMapCarSpawnerAnchor(mapId: PlayableMapId): MapCarSpawnerAnchor {
  if (mapId === 'pipao_rabioludo') return PIPAO_CAR_SPAWN;
  if (mapId === 'festival') return FESTIVAL_CAR_SPAWN;
  return {
    x: PLAYER_CAR_SPAWN.x,
    z: PLAYER_CAR_SPAWN.z,
    yaw: PLAYER_CAR_SPAWN.yaw,
  };
}

export function clampPointToMapBounds(
  x: number,
  z: number,
  mapId?: PlayableMapId,
  margin = 0,
): { x: number; z: number } {
  const b = getMapPlayableBounds(mapId);
  return {
    x: Math.max(b.minX + margin, Math.min(b.maxX - margin, x)),
    z: Math.max(b.minZ + margin, Math.min(b.maxZ - margin, z)),
  };
}

/**
 * Determines whether a 280m terrain chunk grid cell (row 0..15, col 0..13)
 * should be built and kept in memory for the given playable map.
 * Each map strictly loads only its own terrain plateau and surrounding scenic hills.
 */
export function isTerrainChunkInMap(
  row: number,
  col: number,
  mapId: PlayableMapId,
): boolean {
  if (mapId === 'bairro_livre') {
    // X: -560..560 (cols 0..3), Z: -520..1160 (rows 0..5) -> 24 chunks
    return col >= 0 && col <= 3 && row >= 0 && row <= 5;
  }
  if (mapId === 'festival') {
    // X: -560..840 (cols 0..4), Z: 2000..3960 (rows 9..15) -> 35 chunks
    return col >= 0 && col <= 4 && row >= 9 && row <= 15;
  }
  if (mapId === 'morros_estrada') {
    // X: 1120..4200 (cols 6..16), Z: -1080..880 (rows -2..4) -> 77 chunks (3,080m × 1,960m = ~6.04 km²)
    return col >= 6 && col <= 16 && row >= -2 && row <= 4;
  }
  // pipao_rabioludo: Serra pass junction (col 0, rows 6..9) + Arena & Canavial (cols 1..12, rows 5..12)
  if (col === 0) {
    return row >= 6 && row <= 9;
  }
  return col >= 1 && col <= 12 && row >= 5 && row <= 12;
}

/**
 * Classifies a world entity coordinate / ID into which independent map owns it.
 * Legacy rural Estrada items between Bairro (z >= 605) and Festival (z < 2450)
 * remain safely archived in 'estrada_corridor' inside fullWorldDoc so F10 saves
 * on any map never delete them.
 */
export function classifyEntityToMapZone(
  x: number,
  z: number,
  id?: string,
): MapRegionOwnership {
  const lowerId = (id ?? '').toLowerCase();
  if (lowerId.includes('morros')) {
    return 'morros_estrada';
  }
  if (x >= 1060 && z < 880) {
    return 'morros_estrada';
  }
  if (lowerId.includes('pipao') || lowerId.includes('canavial')) {
    return 'pipao_rabioludo';
  }
  if (x > 520) {
    return 'pipao_rabioludo';
  }
  if (z >= 2450) {
    return 'festival';
  }
  if (z < 605) {
    return 'bairro_livre';
  }
  return 'estrada_corridor';
}

function belongsTerrainModToMap(mod: TerrainModSpec, mapId: PlayableMapId): boolean {
  return classifyEntityToMapZone(mod.x, mod.z, mod.id) === mapId;
}

/**
 * Returns a WorldMapDocument containing ONLY entities, terrain mods, wires, and NPCs
 * belonging to the specified mapId. Shared systems receive zero objects from other maps.
 */
export function filterWorldMapForMap(
  fullDoc: WorldMapDocument,
  mapId: PlayableMapId,
): WorldMapDocument {
  const poles = fullDoc.poles.filter(
    (p) => classifyEntityToMapZone(p.x, p.z, p.id) === mapId,
  );
  const poleIds = new Set(poles.map((p) => p.id));

  const houses = fullDoc.houses.filter(
    (h) => classifyEntityToMapZone(h.x, h.z, h.id) === mapId,
  );
  const trees = fullDoc.trees.filter(
    (t) => classifyEntityToMapZone(t.x, t.z, t.id) === mapId,
  );
  const asphaltRoads = fullDoc.asphaltRoads.filter(
    (r) => classifyEntityToMapZone(r.x, r.z, r.id) === mapId,
  );
  const dirtRoads = fullDoc.dirtRoads.filter(
    (r) => classifyEntityToMapZone(r.x, r.z, r.id) === mapId,
  );
  const sidewalks = fullDoc.sidewalks.filter(
    (s) => classifyEntityToMapZone(s.x, s.z, s.id) === mapId,
  );
  const walls = fullDoc.walls.filter(
    (w) => classifyEntityToMapZone(w.x, w.z, w.id) === mapId,
  );
  const props = fullDoc.props.filter(
    (pr) => classifyEntityToMapZone(pr.x, pr.z, pr.id) === mapId,
  );
  const wireLinks = fullDoc.wireLinks.filter(
    (wl) => poleIds.has(wl.fromPoleId) && poleIds.has(wl.toPoleId),
  );
  const terrainMods = (fullDoc.terrainMods ?? []).filter((m) =>
    belongsTerrainModToMap(m, mapId),
  );
  const decorativeKites = (fullDoc.decorativeKites ?? []).filter(
    (dk) => classifyEntityToMapZone(dk.x, dk.z, dk.id) === mapId,
  );
  const rawBots = (fullDoc.bots ?? []).filter(
    (b) => classifyEntityToMapZone(b.x, b.z, b.id) === mapId,
  );
  const bots =
    mapId === 'pipao_rabioludo'
      ? rawBots.map((b) => ({
          ...b,
          modelId: 'tradicional' as const,
          randomModel: false,
          ...(b.customization
            ? {
                customization: {
                  ...b.customization,
                  modelId: 'tradicional' as const,
                },
              }
            : {}),
        }))
      : rawBots;
  const rawXepeiros = (fullDoc.xepeiros ?? []).filter(
    (xp) => classifyEntityToMapZone(xp.x, xp.z, xp.id) === mapId,
  );
  const xepeiros =
    mapId === 'pipao_rabioludo'
      ? rawXepeiros.map((xp) => {
          const role = xp.role ?? (xp.transport === 'foot' ? 'hibrido' : 'xepeiro');
          const needsModel = xp.modelId !== undefined || role !== 'xepeiro';
          return needsModel
            ? {
                ...xp,
                modelId: 'tradicional' as const,
              }
            : xp;
        })
      : rawXepeiros;
  const collectorBots =
    mapId === 'pipao_rabioludo'
      ? (fullDoc.collectorBots ?? []).filter(
          (cb) => classifyEntityToMapZone(cb.x, cb.z, cb.id) === 'pipao_rabioludo',
        )
      : [];

  return cloneWorldMapDocument({
    version: fullDoc.version,
    savedAt: fullDoc.savedAt,
    pipaoLayoutRevision: fullDoc.pipaoLayoutRevision,
    morrosLayoutRevision: fullDoc.morrosLayoutRevision,
    botCombatIntensity: fullDoc.botCombatIntensity,
    houses,
    trees,
    poles,
    wireLinks,
    asphaltRoads,
    dirtRoads,
    sidewalks,
    walls,
    props,
    terrainMods,
    bots,
    xepeiros,
    collectorBots,
    decorativeKites,
  });
}

/**
 * Merges edits performed in F10 Editor while playing `mapId` back into `fullDoc`,
 * leaving entities, terrain mods, wires, and NPCs from all other maps intact.
 */
export function mergeMapEditsIntoFullDocument(
  fullDoc: WorldMapDocument,
  scopedDoc: WorldMapDocument,
  mapId: PlayableMapId,
): WorldMapDocument {
  const mergeArray = <T extends { x: number; z: number; id?: string }>(
    prevItems: readonly T[] | undefined,
    nextScopedItems: readonly T[] | undefined,
  ): T[] => {
    const keptOtherMaps = (prevItems ?? []).filter(
      (item) => classifyEntityToMapZone(item.x, item.z, item.id) !== mapId,
    );
    return [...keptOtherMaps, ...(nextScopedItems ?? [])];
  };

  const mergedPoles = mergeArray(fullDoc.poles, scopedDoc.poles);
  const mapPoleIds = new Set(
    mergedPoles
      .filter((p) => classifyEntityToMapZone(p.x, p.z, p.id) === mapId)
      .map((p) => p.id),
  );
  const prevPoleById = new Map(fullDoc.poles.map((p) => [p.id, p]));
  const keptOtherWires = fullDoc.wireLinks.filter((wl) => {
    const pA = prevPoleById.get(wl.fromPoleId);
    const pB = prevPoleById.get(wl.toPoleId);
    const aInMap = pA ? classifyEntityToMapZone(pA.x, pA.z, pA.id) === mapId : false;
    const bInMap = pB ? classifyEntityToMapZone(pB.x, pB.z, pB.id) === mapId : false;
    return !(aInMap && bInMap);
  });
  const nextMapWires = scopedDoc.wireLinks.filter(
    (wl) => mapPoleIds.has(wl.fromPoleId) && mapPoleIds.has(wl.toPoleId),
  );

  return cloneWorldMapDocument({
    version: fullDoc.version,
    savedAt: scopedDoc.savedAt ?? fullDoc.savedAt,
    pipaoLayoutRevision: fullDoc.pipaoLayoutRevision ?? scopedDoc.pipaoLayoutRevision,
    morrosLayoutRevision: fullDoc.morrosLayoutRevision ?? scopedDoc.morrosLayoutRevision,
    botCombatIntensity: scopedDoc.botCombatIntensity ?? fullDoc.botCombatIntensity,
    houses: mergeArray(fullDoc.houses, scopedDoc.houses),
    trees: mergeArray(fullDoc.trees, scopedDoc.trees),
    poles: mergedPoles,
    wireLinks: [...keptOtherWires, ...nextMapWires],
    asphaltRoads: mergeArray(fullDoc.asphaltRoads, scopedDoc.asphaltRoads),
    dirtRoads: mergeArray(fullDoc.dirtRoads, scopedDoc.dirtRoads),
    sidewalks: mergeArray(fullDoc.sidewalks, scopedDoc.sidewalks),
    walls: mergeArray(fullDoc.walls, scopedDoc.walls),
    props: mergeArray(fullDoc.props, scopedDoc.props),
    terrainMods: mergeArray(fullDoc.terrainMods, scopedDoc.terrainMods),
    bots: mergeArray(fullDoc.bots, scopedDoc.bots),
    xepeiros: mergeArray(fullDoc.xepeiros, scopedDoc.xepeiros),
    collectorBots: mergeArray(fullDoc.collectorBots, scopedDoc.collectorBots),
    decorativeKites: mergeArray(fullDoc.decorativeKites, scopedDoc.decorativeKites),
  });
}
