import type {
  BoxCollider,
  CylinderCollider,
  DecorativeSnaggedKiteSpec,
  HouseSpec,
  HouseStyleVariant,
  LadderSide,
  PlayableMapId,
  PoleSpec,
  RoadSegmentSpec,
  RoofStyle,
  TerrainModSpec,
  TreeSpec,
  WallSpec,
  WireLinkSpec,
  WoodenLadderSpec,
  WorldMapDocument,
  WorldPropSpec,
} from './types';
import {
  getShopColliders,
  isInsideBairroShop,
  isInsideKiteShop,
  KITE_SHOP_BOUNDS,
} from './kiteShopWorld';
import {
  BIKE_SHOP_BOUNDS,
  getBikeShopColliders,
  isInsideBikeShop,
} from './bikeShopWorld';
import { getBambooShopColliders } from './bambooShopWorld';
import {
  cloneWorldMapDocument,
  evaluateTerrainModsAt,
  isPointInsideRoadSegment,
  MORROS_LAYOUT_REVISION,
  PIPAO_LAYOUT_REVISION,
} from './worldMapData';
import {
  BAIRRO_Z_END,
  BAIRRO_Z_START,
  BAMBOO_SHOP_ANCHOR,
  bairroMainAvenueCenterX,
  CAMPINHO_BAIRRO_BOUNDS,
  expandedBaseTerrainHeightAt,
  FESTIVAL_PARKING_BOUNDS,
  FESTIVAL_Z_END,
  FESTIVAL_Z_START,
  getPlantationPlotAt,
  MATA_Z_END,
  MATA_Z_START,
  populateExpandedWorldGeometry,
  ROAD_Z_END,
  ROAD_Z_START,
  scenicRoadCenterX,
} from './worldExpansionLayout';
import {
  getCaneVegetationAt,
  getPipaoRoadSurfaceAt,
  isInsidePipaoArena,
  isPipaoRabioludoDomain,
  populatePipaoRabioludoGeometry,
} from './pipaoRabioludoLayout';
import {
  getMorrosRoadSurfaceAt,
  isMorrosEstradaDomain,
  MORROS_CLEARINGS,
  MORROS_VALE_VENTOS_BOUNDS,
  populateMorrosEstradaGeometry,
} from './morrosEstradaLayout';

export const WORLD_BOUNDS = {
  minX: -460,
  maxX: 4200,
  minZ: -1080,
  maxZ: 3740,
};

export const SPAWN_POINT = {
  x: 2.0,
  z: 82.0,
  yaw: 0.03, // Facing -Z straight across Largo da Entrada up the Favela hillside & Pedra Grande cliff
  pitch: 0.07,
};

export interface RoadRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SlopedStairSpec {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startY: number;
  endY: number;
}

export interface WalkableLajeDeck {
  houseId: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floorY: number;
  region?: 'bairro' | 'favela' | 'valley' | 'road' | 'festival' | 'mata' | 'pipao' | 'morros';
}

export interface ColliderSpatialGrid {
  cellSize: number;
  boxes: BoxCollider[];
  cylinders: CylinderCollider[];
  boxCells: Map<number, number[]>;
  cylCells: Map<number, number[]>;
}

export type ColliderQueryFn = (
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
) => { boxes: BoxCollider[]; cylinders: CylinderCollider[] };

const GRID_OFFSET = 512;
const GRID_STRIDE = 1024;

function gridKey(cx: number, cz: number): number {
  return (cx + GRID_OFFSET) * GRID_STRIDE + (cz + GRID_OFFSET);
}

export function buildColliderSpatialGrid(
  boxes: BoxCollider[],
  cylinders: CylinderCollider[],
  cellSize = 14,
): ColliderSpatialGrid {
  const boxCells = new Map<number, number[]>();
  const cylCells = new Map<number, number[]>();

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const cx0 = Math.floor(b.minX / cellSize);
    const cx1 = Math.floor(b.maxX / cellSize);
    const cz0 = Math.floor(b.minZ / cellSize);
    const cz1 = Math.floor(b.maxZ / cellSize);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = gridKey(cx, cz);
        let list = boxCells.get(key);
        if (!list) {
          list = [];
          boxCells.set(key, list);
        }
        list.push(i);
      }
    }
  }

  for (let i = 0; i < cylinders.length; i++) {
    const c = cylinders[i];
    const cx0 = Math.floor((c.x - c.radius) / cellSize);
    const cx1 = Math.floor((c.x + c.radius) / cellSize);
    const cz0 = Math.floor((c.z - c.radius) / cellSize);
    const cz1 = Math.floor((c.z + c.radius) / cellSize);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = gridKey(cx, cz);
        let list = cylCells.get(key);
        if (!list) {
          list = [];
          cylCells.set(key, list);
        }
        list.push(i);
      }
    }
  }

  return { cellSize, boxes, cylinders, boxCells, cylCells };
}

const EMPTY_COLLIDER_RESULT: { boxes: BoxCollider[]; cylinders: CylinderCollider[] } = {
  boxes: [],
  cylinders: [],
};

export function createColliderQuery(grid: ColliderSpatialGrid): ColliderQueryFn {
  const seenBox = new Uint32Array(grid.boxes.length);
  const seenCyl = new Uint32Array(grid.cylinders.length);
  let stamp = 1;

  return (minX: number, maxX: number, minZ: number, maxZ: number) => {
    stamp += 1;
    if (stamp >= 0xffffff00) {
      seenBox.fill(0);
      seenCyl.fill(0);
      stamp = 1;
    }

    let outBoxes: BoxCollider[] | null = null;
    let outCyls: CylinderCollider[] | null = null;
    const cs = grid.cellSize;
    const cx0 = Math.floor(minX / cs);
    const cx1 = Math.floor(maxX / cs);
    const cz0 = Math.floor(minZ / cs);
    const cz1 = Math.floor(maxZ / cs);

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = gridKey(cx, cz);
        const bList = grid.boxCells.get(key);
        if (bList) {
          for (let k = 0; k < bList.length; k++) {
            const idx = bList[k];
            if (seenBox[idx] !== stamp) {
              seenBox[idx] = stamp;
              if (!outBoxes) outBoxes = [];
              outBoxes.push(grid.boxes[idx]);
            }
          }
        }
        const cList = grid.cylCells.get(key);
        if (cList) {
          for (let k = 0; k < cList.length; k++) {
            const idx = cList[k];
            if (seenCyl[idx] !== stamp) {
              seenCyl[idx] = stamp;
              if (!outCyls) outCyls = [];
              outCyls.push(grid.cylinders[idx]);
            }
          }
        }
      }
    }

    if (!outBoxes && !outCyls) {
      return EMPTY_COLLIDER_RESULT;
    }
    return {
      boxes: outBoxes ?? EMPTY_COLLIDER_RESULT.boxes,
      cylinders: outCyls ?? EMPTY_COLLIDER_RESULT.cylinders,
    };
  };
}

interface TreeSpatialIndex {
  cellSize: number;
  count: number;
  firstRef: TreeSpec | undefined;
  cells: Map<number, TreeSpec[]>;
}

const treeSpatialCache = new WeakMap<readonly TreeSpec[], TreeSpatialIndex>();

function getOrBuildTreeIndex(trees: readonly TreeSpec[]): TreeSpatialIndex {
  const cached = treeSpatialCache.get(trees);
  if (cached && cached.count === trees.length && cached.firstRef === trees[0]) {
    return cached;
  }
  const cellSize = 16;
  const cells = new Map<number, TreeSpec[]>();
  for (let i = 0; i < trees.length; i++) {
    const tr = trees[i];
    const key = gridKey(Math.floor(tr.x / cellSize), Math.floor(tr.z / cellSize));
    let bucket = cells.get(key);
    if (!bucket) {
      bucket = [];
      cells.set(key, bucket);
    }
    bucket.push(tr);
  }
  const index: TreeSpatialIndex = {
    cellSize,
    count: trees.length,
    firstRef: trees[0],
    cells,
  };
  treeSpatialCache.set(trees, index);
  return index;
}

export function queryTreesInBounds(
  trees: readonly TreeSpec[],
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  out: TreeSpec[],
): TreeSpec[] {
  out.length = 0;
  if (trees.length === 0) return out;
  const idx = getOrBuildTreeIndex(trees);
  const cs = idx.cellSize;
  const cx0 = Math.floor(minX / cs);
  const cx1 = Math.floor(maxX / cs);
  const cz0 = Math.floor(minZ / cs);
  const cz1 = Math.floor(maxZ / cs);
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) {
      const bucket = idx.cells.get(gridKey(cx, cz));
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) {
        const tr = bucket[k];
        if (tr.x >= minX && tr.x <= maxX && tr.z >= minZ && tr.z <= maxZ) {
          out.push(tr);
        }
      }
    }
  }
  return out;
}

// Legacy grid arrays kept empty (new map uses winding favela terrain roads & plazas)
export const ROADS: RoadRect[] = [];
export const SIDEWALKS: RoadRect[] = [];
export const DRIVEWAYS: RoadRect[] = [];
export const FAVELA_STAIRS: SlopedStairSpec[] = [];

// Lower Entry Plaza ("Largo da Entrada" - kite-flying plaza at base of community)
export const OPEN_KITE_AREA: RoadRect = {
  minX: -14.0,
  maxX: 16.0,
  minZ: 54.0,
  maxZ: 92.0,
};

// Mid-Hill Terrace ("Praça do Mirante" - in front of Pipas da Laje shop)
export const FAVELA_PLAZA_BOUNDS: RoadRect = {
  minX: -14.0,
  maxX: 11.0,
  minZ: -84.0,
  maxZ: -64.0,
};

// Upper Dirt Soccer Field ("Campinho do Alto")
export const CAMPINHO_BOUNDS: RoadRect = {
  minX: 8.0,
  maxX: 36.0,
  minZ: -182.0,
  maxZ: -154.0,
};

export const PARK_FIELDS: Array<
  RoadRect & { name: string; surface: 'grass' | 'dirt' | 'plaza' }
> = [];

export const MORRO_STAIR_BOUNDS: RoadRect = {
  minX: 0,
  maxX: 0,
  minZ: 0,
  maxZ: 0,
};

// Walkable concrete rooftops + leaning wooden construction ladders
export const WALKABLE_LAJES: WalkableLajeDeck[] = [];
export const WOODEN_LADDERS: WoodenLadderSpec[] = [];

// === LIVE ACTIVE WORLD MAP STATE ===
let activeWorldMap: WorldMapDocument | null = null;
let activeTerrainMods: TerrainModSpec[] = [];
let activeAsphaltRoads: RoadSegmentSpec[] = [];
let activeDirtRoads: RoadSegmentSpec[] = [];
let activeSidewalks: RoadSegmentSpec[] = [];

const SURFACE_CELL_SIZE = 24;
const LAJE_CELL_SIZE = 16;

let terrainModCells = new Map<number, TerrainModSpec[]>();
let asphaltRoadCells = new Map<number, RoadSegmentSpec[]>();
let dirtRoadCells = new Map<number, RoadSegmentSpec[]>();
let sidewalkCells = new Map<number, RoadSegmentSpec[]>();
let lajeCells = new Map<number, WalkableLajeDeck[]>();
let lajeIndexLen = -1;
let lajeIndexFirst: WalkableLajeDeck | undefined = undefined;

function buildTerrainModCells(mods: TerrainModSpec[]): Map<number, TerrainModSpec[]> {
  const map = new Map<number, TerrainModSpec[]>();
  for (let i = 0; i < mods.length; i++) {
    const m = mods[i];
    const r = Math.max(1.5, m.radius);
    const cx0 = Math.floor((m.x - r) / SURFACE_CELL_SIZE);
    const cx1 = Math.floor((m.x + r) / SURFACE_CELL_SIZE);
    const cz0 = Math.floor((m.z - r) / SURFACE_CELL_SIZE);
    const cz1 = Math.floor((m.z + r) / SURFACE_CELL_SIZE);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = gridKey(cx, cz);
        let list = map.get(key);
        if (!list) {
          list = [];
          map.set(key, list);
        }
        list.push(m);
      }
    }
  }
  return map;
}

function buildRoadCells(roads: RoadSegmentSpec[]): Map<number, RoadSegmentSpec[]> {
  const map = new Map<number, RoadSegmentSpec[]>();
  for (let i = 0; i < roads.length; i++) {
    const seg = roads[i];
    const hw = seg.width * 0.5;
    const hl = seg.length * 0.5;
    let extX = hw;
    let extZ = hl;
    if (Math.abs(seg.rotationY) >= 0.001) {
      const c = Math.abs(Math.cos(seg.rotationY));
      const s = Math.abs(Math.sin(seg.rotationY));
      extX = hw * c + hl * s;
      extZ = hw * s + hl * c;
    }
    const cx0 = Math.floor((seg.x - extX) / SURFACE_CELL_SIZE);
    const cx1 = Math.floor((seg.x + extX) / SURFACE_CELL_SIZE);
    const cz0 = Math.floor((seg.z - extZ) / SURFACE_CELL_SIZE);
    const cz1 = Math.floor((seg.z + extZ) / SURFACE_CELL_SIZE);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = gridKey(cx, cz);
        let list = map.get(key);
        if (!list) {
          list = [];
          map.set(key, list);
        }
        list.push(seg);
      }
    }
  }
  return map;
}

function rebuildLajeSpatialIndex(): void {
  lajeCells = new Map<number, WalkableLajeDeck[]>();
  for (let i = 0; i < WALKABLE_LAJES.length; i++) {
    const deck = WALKABLE_LAJES[i];
    const cx0 = Math.floor(deck.minX / LAJE_CELL_SIZE);
    const cx1 = Math.floor(deck.maxX / LAJE_CELL_SIZE);
    const cz0 = Math.floor(deck.minZ / LAJE_CELL_SIZE);
    const cz1 = Math.floor(deck.maxZ / LAJE_CELL_SIZE);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = gridKey(cx, cz);
        let list = lajeCells.get(key);
        if (!list) {
          list = [];
          lajeCells.set(key, list);
        }
        list.push(deck);
      }
    }
  }
  lajeIndexLen = WALKABLE_LAJES.length;
  lajeIndexFirst = WALKABLE_LAJES[0];
}

function getLajesAt(x: number, z: number): WalkableLajeDeck[] | undefined {
  if (lajeIndexLen !== WALKABLE_LAJES.length || lajeIndexFirst !== WALKABLE_LAJES[0]) {
    rebuildLajeSpatialIndex();
  }
  return lajeCells.get(
    gridKey(Math.floor(x / LAJE_CELL_SIZE), Math.floor(z / LAJE_CELL_SIZE)),
  );
}

function getLadderSideOutwardDir(
  rotationY: number,
  side: LadderSide = 'front',
): { nx: number; nz: number } {
  const sin = Math.sin(rotationY);
  const cos = Math.cos(rotationY);
  switch (side) {
    case 'right':
      return { nx: cos, nz: -sin };
    case 'left':
      return { nx: -cos, nz: sin };
    case 'back':
      return { nx: -sin, nz: -cos };
    case 'front':
    default:
      return { nx: sin, nz: cos };
  }
}

export function syncWalkableLajesAndLadders(houses: HouseSpec[]): void {
  WALKABLE_LAJES.length = 0;
  WOODEN_LADDERS.length = 0;

  for (const h of houses) {
    if (!h.isWalkableLaje) continue;
    const isRotated90 = Math.abs(Math.sin(h.rotationY)) > 0.7;
    const halfX = (isRotated90 ? h.depth : h.width) / 2;
    const halfZ = (isRotated90 ? h.width : h.depth) / 2;
    const floorY = h.baseY + h.height * h.stories + 0.42;

    WALKABLE_LAJES.push({
      houseId: h.id,
      minX: h.x - halfX - 0.15,
      maxX: h.x + halfX + 0.15,
      minZ: h.z - halfZ - 0.15,
      maxZ: h.z + halfZ + 0.15,
      floorY,
      region: h.region ?? 'favela',
    });

    if (h.hasLadder !== false) {
      const side: LadderSide = h.ladderSide ?? 'front';
      const { nx, nz } = getLadderSideOutwardDir(h.rotationY, side);
      const isZWall = Math.abs(nz) >= Math.abs(nx);
      const wallReach = isZWall ? halfZ : halfX;
      const topX = h.x + nx * wallReach;
      const topZ = h.z + nz * wallReach;

      const approxGround = terrainHeightAt(topX + nx * 1.85, topZ + nz * 1.85);
      const climbSpan = Math.max(2.4, floorY - approxGround);
      const leanOut = Math.max(1.35, Math.min(2.45, climbSpan * 0.32));
      const footX = topX + nx * leanOut;
      const footZ = topZ + nz * leanOut;
      const bottomY = Math.max(terrainHeightAt(footX, footZ), approxGround);

      WOODEN_LADDERS.push({
        id: `ladder-${h.id}`,
        houseId: h.id,
        footX,
        footZ,
        bottomY,
        topX,
        topZ,
        topY: floorY,
        dirX: -nx,
        dirZ: -nz,
        width: 0.72,
      });
    }
  }
  rebuildLajeSpatialIndex();
}

let defaultLajeCache: {
  lajes: WalkableLajeDeck[];
  ladders: WoodenLadderSpec[];
} | null = null;
let buildingDefaultMap = false;

function ensureDefaultLajesAndLadders(): void {
  if (buildingDefaultMap || activeWorldMap || WALKABLE_LAJES.length > 0) return;
  if (defaultLajeCache) {
    WALKABLE_LAJES.push(...defaultLajeCache.lajes);
    WOODEN_LADDERS.push(...defaultLajeCache.ladders);
    rebuildLajeSpatialIndex();
    return;
  }
  buildDefaultWorldMap();
}

export function setActiveWorldMap(doc: WorldMapDocument | null): void {
  activeWorldMap = doc;
  if (doc) {
    activeTerrainMods = doc.terrainMods;
    activeAsphaltRoads = doc.asphaltRoads;
    activeDirtRoads = doc.dirtRoads;
    activeSidewalks = doc.sidewalks;
    terrainModCells = buildTerrainModCells(activeTerrainMods);
    asphaltRoadCells = buildRoadCells(activeAsphaltRoads);
    dirtRoadCells = buildRoadCells(activeDirtRoads);
    sidewalkCells = buildRoadCells(activeSidewalks);
    syncWalkableLajesAndLadders(doc.houses);
  } else {
    activeTerrainMods = [];
    activeAsphaltRoads = [];
    activeDirtRoads = [];
    activeSidewalks = [];
    terrainModCells.clear();
    asphaltRoadCells.clear();
    dirtRoadCells.clear();
    sidewalkCells.clear();
    WALKABLE_LAJES.length = 0;
    WOODEN_LADDERS.length = 0;
    rebuildLajeSpatialIndex();
    ensureDefaultLajesAndLadders();
  }
}

export function getActiveWorldMap(): WorldMapDocument | null {
  return activeWorldMap;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Main winding asphalt road ("Avenida da Comunidade") climbing smoothly
 * from Largo da Entrada (z = 54, x = 2.0) past Praça do Mirante (z = -74) up to Alto do Morro (z = -212).
 */
export function favelaRoadCenterX(z: number): number {
  if (z >= 52) return 2.0;
  const clampedZ = Math.max(-212, Math.min(52, z));
  const t = (52 - clampedZ) / 264;
  const startEase = smoothstep(0, 0.14, t);
  const swing = Math.sin(t * Math.PI * 2.05) * 18.0 * startEase;
  const miranteHug = Math.exp(-Math.pow((clampedZ + 74) / 26, 2)) * 12.5;
  const upperDrift = smoothstep(0.62, 1.0, t) * -12.0;
  return 2.0 + swing + miranteHug + upperDrift;
}

/**
 * Western community hillside street ("Rua da Encosta Oeste") winding through the West slope houses.
 */
export function favelaWestDirtTrailX(z: number): number {
  if (z >= 48) return -38.0;
  const clampedZ = Math.max(-208, Math.min(48, z));
  const t = (48 - clampedZ) / 256;
  return -38.0 - 28.0 * smoothstep(0, 0.55, t) + Math.sin(t * Math.PI * 1.8) * 9.5;
}

/**
 * Eastern community hillside street ("Rua da Caixa d'Água / Encosta Leste") winding up East flank.
 */
export function favelaEastDirtTrailX(z: number): number {
  if (z >= 48) return 42.0;
  const clampedZ = Math.max(-208, Math.min(48, z));
  const t = (48 - clampedZ) / 256;
  return 42.0 + 30.0 * smoothstep(0, 0.55, t) - Math.sin(t * Math.PI * 1.7) * 9.0;
}

/**
 * Outer Western forest-edge dirt loop ("Caminho da Pedra") climbing around West hillside flank.
 */
export function westDirtTrailCenterX(z: number): number {
  if (z >= 68) return -92.0;
  const clampedZ = Math.max(-214, Math.min(68, z));
  const t = (68 - clampedZ) / 282;
  return -92.0 - 24.0 * smoothstep(0, 0.7, t) + Math.sin(t * Math.PI * 1.5) * 10.0;
}

/**
 * Climbing road alias for shared helper references -> mirrors Avenida da Comunidade.
 */
export function climbingRoadCenterX(z: number): number {
  return favelaRoadCenterX(z);
}

/**
 * Transverse connector linking Western trail into Largo da Entrada.
 */
export function favelaWestLinkX(z: number): number {
  return favelaWestDirtTrailX(z);
}

/**
 * Base concave Brazilian hillside slope under the favela + towering Pedra Grande granite monolith.
 */
function communitySlopeY(z: number): number {
  if (z >= 48) return 2.0;
  const clampedZ = Math.max(-224, z);
  const u = (48 - clampedZ) / 272;
  return 2.0 + 66.0 * (0.28 * smoothstep(0, 1, u) + 0.72 * Math.pow(u, 1.85));
}

function rawHillsideHeight(x: number, z: number): number {
  let h = communitySlopeY(z);

  // Subtle natural hillside undulations where favela terraces nestle (feathered cleanly before Pedra Grande)
  if (z < 46 && z >= -228) {
    const tFade = smoothstep(46, 10, z) * smoothstep(-228, -196, z);
    const wave =
      Math.sin(x * 0.036 + 0.35) * 1.8 +
      Math.cos(x * 0.072 - z * 0.028) * 0.95;
    h += wave * tFade;
  }

  // Gentle amphitheater side slopes wrapping the community East & West
  if (Math.abs(x) > 88) {
    const flankT = smoothstep(88, 290, Math.abs(x));
    const northBoost = smoothstep(95, -220, z);
    const ripple = Math.sin(z * 0.042 + x * 0.025) * 3.8;
    h += flankT * (14.0 + northBoost * 42.0 + ripple);
  }

  // Southern overlook rim behind Largo da Entrada (keeps player inside sunlit bowl)
  if (z > 98) {
    const southT = smoothstep(98, 220, z);
    h += southT * (22.0 + Math.sin(x * 0.04) * 3.2);
  }

  // === COLOSSAL GRANITE MONOLITH ("PEDRA GRANDE") BEHIND FOREST SKIRT ===
  if (z < -220) {
    const tFace = smoothstep(-220, -305, z);
    const tSummit = smoothstep(-305, -455, z);

    // Broad flat-topped + rounded-shoulder granite dome (matches Reference Photo 5 massif)
    const domeSpan = Math.exp(-Math.pow((x - 18) / 215, 4));
    const flankShoulder = Math.exp(-Math.pow((x - 16) / 260, 2));
    // Secondary rocky granite pinnacle on far left behind ridge
    const leftPeak =
      Math.exp(-Math.pow((x + 195) / 52, 2)) * smoothstep(-234, -335, z) * 58.0;

    // Asymmetric rocky buttresses & weathered clefts (avoid uniform wavy cones)
    const buttressA = Math.sin(x * 0.021 + 0.85) * Math.cos(x * 0.053 - 0.4) * 7.2 * tFace;
    const buttressB = Math.cos(x * 0.087 + z * 0.032) * 3.1 * tFace;
    const cliffCrest = Math.sin(x * 0.014 + 0.3) * 4.5 * tSummit;

    const cliffRise =
      126.0 * Math.pow(tFace, 0.72) * (0.28 + 0.76 * Math.max(domeSpan * 0.92, flankShoulder));
    const backPlateau = 12.0 * Math.sin(tSummit * Math.PI * 0.5) * flankShoulder;

    h += cliffRise + leftPeak + buttressA + buttressB + cliffCrest + backPlateau;
  }

  return h;
}

function perpRoadDist(
  x: number,
  z: number,
  centerFn: (zVal: number) => number,
): number {
  const cx = centerFn(z);
  const slope = centerFn(z + 0.5) - centerFn(z - 0.5);
  return Math.abs(x - cx) / Math.sqrt(1 + slope * slope);
}

function morroBaseTerrainHeightAt(x: number, z: number): number {
  let h = rawHillsideHeight(x, z);

  // 1. Level Largo da Entrada Spawn & Shops Plaza at exact y = 2.0m
  if (z >= 44 && z <= 104 && x >= -38 && x <= 38) {
    const dxPad = x < -29 ? -29 - x : x > 30 ? x - 30 : 0;
    const dzPad = z < 52 ? 52 - z : z > 94 ? z - 94 : 0;
    const edgeDist = Math.hypot(dxPad, dzPad);
    if (edgeDist < 9.5) {
      const padBlend = 1 - smoothstep(0, 9.5, edgeDist);
      h = h + (2.0 - h) * padBlend;
    }
  }

  // 2. Level Campinho do Alto Soccer Field at exact y = 48.0m
  if (z >= -196 && z <= -140 && x >= -8 && x <= 52) {
    const dxPad = x < 6 ? 6 - x : x > 38 ? x - 38 : 0;
    const dzPad = z < -185 ? -185 - z : z > -153 ? z + 153 : 0;
    const edgeDist = Math.hypot(dxPad, dzPad);
    if (edgeDist < 11.0) {
      const padBlend = 1 - smoothstep(0, 11.0, edgeDist);
      h = h + (48.0 - h) * padBlend;
    }
  }

  // 3. Level main serpentine Avenida da Comunidade + West/East flanking community streets
  // Smoothly feathered in Z so road carving never introduces cliff tears at Pedra Grande base.
  if (z <= 56 && z >= -226) {
    const roadY = communitySlopeY(z);
    const mainZEase = smoothstep(-226, -210, z) * smoothstep(56, 48, z);

    const mainCx = favelaRoadCenterX(z);
    const dxMain = Math.abs(x - mainCx);
    if (dxMain < 14) {
      const slopeMain = favelaRoadCenterX(z + 0.5) - favelaRoadCenterX(z - 0.5);
      const dMain = dxMain / Math.sqrt(1 + slopeMain * slopeMain);
      if (dMain < 8.8) {
        const blend = (1 - smoothstep(4.2, 8.8, dMain)) * mainZEase;
        // Smoothly transition past Mirante pad around z = -74
        const miranteEase = Math.exp(-Math.pow((z + 74) / 14, 2));
        const targetY = roadY + (20.0 - roadY) * miranteEase;
        h = h + (targetY - h) * blend;
      }
    }

    if (z <= 52 && z >= -220) {
      const flankZEase = smoothstep(-220, -206, z) * smoothstep(52, 44, z);
      const dxWest = Math.abs(x - favelaWestDirtTrailX(z));
      if (dxWest < 12) {
        const slopeW = favelaWestDirtTrailX(z + 0.5) - favelaWestDirtTrailX(z - 0.5);
        const dWest = dxWest / Math.sqrt(1 + slopeW * slopeW);
        if (dWest < 7.6) {
          const wBlend = (1 - smoothstep(2.6, 7.6, dWest)) * flankZEase;
          h = h + (roadY - h) * wBlend;
        }
      }

      const dxEast = Math.abs(x - favelaEastDirtTrailX(z));
      if (dxEast < 12) {
        const slopeE = favelaEastDirtTrailX(z + 0.5) - favelaEastDirtTrailX(z - 0.5);
        const dEast = dxEast / Math.sqrt(1 + slopeE * slopeE);
        if (dEast < 7.6) {
          const eBlend = (1 - smoothstep(2.6, 7.6, dEast)) * flankZEase;
          h = h + (roadY - h) * eBlend;
        }
      }
    }

    // Transverse contour alley connectors (z = -24, z = -124, z = -194)
    if (x >= -64 && x <= 68) {
      for (const cZ of [-24, -124, -194]) {
        const dz = Math.abs(z - cZ);
        if (dz < 5.0) {
          const cBlend = 1 - smoothstep(2.0, 5.0, dz);
          const cy = communitySlopeY(cZ);
          h = h + (cy - h) * cBlend;
        }
      }
    }
  }

  // 4. Level Praça do Mirante Pad at exact y = 20.0m (applied after road carving so terrain never pokes the plaza)
  if (z >= -98 && z <= -50 && x >= -32 && x <= 28) {
    const dxPad = x < -15.5 ? -15.5 - x : x > 12 ? x - 12 : 0;
    const dzPad = z < -85 ? -85 - z : z > -63 ? z + 63 : 0;
    const edgeDist = Math.hypot(dxPad, dzPad);
    if (edgeDist < 12.0) {
      const padBlend = 1 - smoothstep(0, 12.0, edgeDist);
      h = h + (20.0 - h) * padBlend;
    }
  }

  // Outer West forest path (feathered smoothly at both Z ends & wider embankment shoulder)
  if (z <= 72 && z >= -228) {
    const dxOuterW = Math.abs(x - westDirtTrailCenterX(z));
    if (dxOuterW < 14) {
      const outerZEase = smoothstep(-228, -212, z) * smoothstep(72, 64, z);
      const slopeOW = westDirtTrailCenterX(z + 0.5) - westDirtTrailCenterX(z - 0.5);
      const dOuterW = dxOuterW / Math.sqrt(1 + slopeOW * slopeOW);
      if (dOuterW < 8.4) {
        const blend = (1 - smoothstep(2.5, 8.4, dOuterW)) * outerZEase;
        h = h + (communitySlopeY(z) - h) * blend;
      }
    }
  }

  return h;
}

export function baseTerrainHeightAt(x: number, z: number): number {
  return expandedBaseTerrainHeightAt(x, z, morroBaseTerrainHeightAt);
}

export function terrainHeightAt(x: number, z: number): number {
  const baseH = baseTerrainHeightAt(x, z);
  if (activeTerrainMods.length === 0) return baseH;
  const localMods = terrainModCells.get(
    gridKey(Math.floor(x / SURFACE_CELL_SIZE), Math.floor(z / SURFACE_CELL_SIZE)),
  );
  if (!localMods || localMods.length === 0) return baseH;
  return evaluateTerrainModsAt(x, z, baseH, localMods);
}

export function surfaceHeightAt(x: number, z: number, hintY?: number): number {
  ensureDefaultLajesAndLadders();
  const h = terrainHeightAt(x, z);

  // Walkable laje rooftops (respect hintY so player walking on street isn't snapped to roof)
  const localLajes = getLajesAt(x, z);
  if (localLajes) {
    for (let i = 0; i < localLajes.length; i++) {
      const deck = localLajes[i];
      if (x >= deck.minX && x <= deck.maxX && z >= deck.minZ && z <= deck.maxZ) {
        if (hintY === undefined || hintY >= deck.floorY - 1.1) {
          return deck.floorY;
        }
      }
    }
  }

  // Largo da Entrada Kite Shop ("Seu Zé") interior + threshold ramp
  if (isInsideBairroShop(x, z)) {
    return KITE_SHOP_BOUNDS.floorY;
  }
  if (
    x >= KITE_SHOP_BOUNDS.maxX &&
    x <= KITE_SHOP_BOUNDS.maxX + 1.6 &&
    z >= KITE_SHOP_BOUNDS.doorMinZ - 0.2 &&
    z <= KITE_SHOP_BOUNDS.doorMaxZ + 0.2
  ) {
    return KITE_SHOP_BOUNDS.baseY + 0.14;
  }

  // Bike Shop ("Bicicletaria") interior + threshold ramp
  if (isInsideBikeShop(x, z)) {
    return BIKE_SHOP_BOUNDS.floorY;
  }
  if (
    x >= BIKE_SHOP_BOUNDS.doorMinX - 0.3 &&
    x <= BIKE_SHOP_BOUNDS.doorMaxX + 0.3 &&
    z >= BIKE_SHOP_BOUNDS.minZ - 1.2 &&
    z <= BIKE_SHOP_BOUNDS.minZ + 0.2
  ) {
    return BIKE_SHOP_BOUNDS.baseY + 0.14;
  }

  // Editor-added & plaza asphalt / dirt / sidewalk patches
  if (activeWorldMap) {
    const roadKey = gridKey(
      Math.floor(x / SURFACE_CELL_SIZE),
      Math.floor(z / SURFACE_CELL_SIZE),
    );
    const localAsphalt = asphaltRoadCells.get(roadKey);
    if (localAsphalt) {
      for (let i = 0; i < localAsphalt.length; i++) {
        if (isPointInsideRoadSegment(x, z, localAsphalt[i])) {
          return Math.max(0, h);
        }
      }
    }
    const localDirt = dirtRoadCells.get(roadKey);
    if (localDirt) {
      for (let i = 0; i < localDirt.length; i++) {
        if (isPointInsideRoadSegment(x, z, localDirt[i])) {
          return Math.max(0.02, h + 0.02);
        }
      }
    }
    const localSidewalk = sidewalkCells.get(roadKey);
    if (localSidewalk) {
      for (let i = 0; i < localSidewalk.length; i++) {
        if (isPointInsideRoadSegment(x, z, localSidewalk[i])) {
          return Math.max(0.14, h + 0.14);
        }
      }
    }
  }

  return h;
}

export function getZoneName(x: number, z: number, y?: number): string {
  if (isMorrosEstradaDomain(x, z)) {
    const roadSurf = getMorrosRoadSurfaceAt(x, z);
    if (roadSurf.kind === 'main_road' || roadSurf.kind === 'branch_road') {
      return 'Estrada de Terra · Morros';
    }
    if (
      x >= MORROS_VALE_VENTOS_BOUNDS.minX &&
      x <= MORROS_VALE_VENTOS_BOUNDS.maxX &&
      z >= MORROS_VALE_VENTOS_BOUNDS.minZ &&
      z <= MORROS_VALE_VENTOS_BOUNDS.maxZ
    ) {
      return 'Vale dos Ventos · Morros';
    }
    const extraValleyNames = ['Vale do Horizonte', 'Campina Norte', 'Vale da Serra Leste'];
    for (let i = 3; i < MORROS_CLEARINGS.length; i++) {
      const c = MORROS_CLEARINGS[i];
      if (Math.hypot((x - c.x) / c.rx, (z - c.z) / c.rz) <= 1.0) {
        return `${extraValleyNames[i - 3] ?? 'Vale'} · Morros`;
      }
    }
    return 'Morros e Estrada de Terra';
  }
  if (isInsideBikeShop(x, z, y)) {
    return 'Bicicletaria do Morro';
  }
  if (isInsideBairroShop(x, z, y)) {
    return 'Loja de Pipas do Seu Zé';
  }
  if (isInsideKiteShop(x, z, y)) {
    return 'Loja de Pipas';
  }

  ensureDefaultLajesAndLadders();
  const localLajes = getLajesAt(x, z);
  if (localLajes) {
    for (let i = 0; i < localLajes.length; i++) {
      const d = localLajes[i];
      if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
        if (y === undefined || y >= d.floorY - 0.5) {
          return 'Laje da Comunidade';
        }
      }
    }
  }

  if (z < -218) {
    return 'Paredão da Pedra Grande';
  }
  if (
    x >= CAMPINHO_BOUNDS.minX &&
    x <= CAMPINHO_BOUNDS.maxX &&
    z >= CAMPINHO_BOUNDS.minZ &&
    z <= CAMPINHO_BOUNDS.maxZ
  ) {
    return 'Campinho do Alto · Favela';
  }
  if (
    x >= FAVELA_PLAZA_BOUNDS.minX &&
    x <= FAVELA_PLAZA_BOUNDS.maxX &&
    z >= FAVELA_PLAZA_BOUNDS.minZ &&
    z <= FAVELA_PLAZA_BOUNDS.maxZ
  ) {
    return 'Praça do Mirante · Favela';
  }
  if (
    x >= OPEN_KITE_AREA.minX &&
    x <= OPEN_KITE_AREA.maxX &&
    z >= OPEN_KITE_AREA.minZ &&
    z <= OPEN_KITE_AREA.maxZ
  ) {
    return 'Largo da Entrada · Comunidade';
  }
  if (z <= 54 && z >= -214 && Math.abs(x - favelaRoadCenterX(z)) <= 5.8) {
    return 'Avenida da Comunidade';
  }
  if (
    z <= 48 &&
    z >= -208 &&
    (Math.abs(x - favelaWestDirtTrailX(z)) <= 3.6 ||
      Math.abs(x - favelaEastDirtTrailX(z)) <= 3.6)
  ) {
    return 'Rua da Encosta · Favela';
  }
  if (z < -130) {
    return 'Alto do Morro · Favela';
  }
  if (Math.hypot(x - BAMBOO_SHOP_ANCHOR.x, z - BAMBOO_SHOP_ANCHOR.z) < 8.5) {
    return 'Barraca de Bambu · Festival';
  }
  if (z >= MATA_Z_START && z <= MATA_Z_END) {
    return 'Mata do Festival';
  }
  if (z >= FESTIVAL_Z_START && z < MATA_Z_START) {
    if (
      x >= FESTIVAL_PARKING_BOUNDS.minX &&
      x <= FESTIVAL_PARKING_BOUNDS.maxX &&
      z >= FESTIVAL_PARKING_BOUNDS.minZ &&
      z <= FESTIVAL_PARKING_BOUNDS.maxZ
    ) {
      return 'Estacionamento · Festival de Pipas';
    }
    return 'Festival de Pipas';
  }
  if (isPipaoRabioludoDomain(x, z)) {
    if (isInsidePipaoArena(x, z, 0)) {
      return 'Arena Pipão Rabioludo';
    }
    const surf = getPipaoRoadSurfaceAt(x, z);
    if (surf.kind === 'main_road') {
      return 'Estrada do Canavial · Pipão Rabioludo';
    }
    if (surf.kind === 'turnaround') {
      return 'Viradouro do Canavial · Pipão Rabioludo';
    }
    if (surf.kind === 'carreador') {
      return 'Carreador · Pipão Rabioludo';
    }
    if (surf.kind === 'trail') {
      return 'Trilha do Canavial · Pipão Rabioludo';
    }
    if (getCaneVegetationAt(x, z).inCane) {
      return 'Canavial · Pipão Rabioludo';
    }
    if (x < 1120) {
      return 'Estrada Rural · Rumo ao Pipão Rabioludo';
    }
    return 'Pipão Rabioludo';
  }
  if (z >= ROAD_Z_START && z < FESTIVAL_Z_START) {
    const plot = getPlantationPlotAt(x, z);
    if (plot) {
      return `${plot.label} · Estrada`;
    }
    if (Math.abs(x - scenicRoadCenterX(z)) < 12) {
      return 'Estrada do Festival';
    }
    if (z >= 1620 && z <= 2160) {
      return 'Serra da Mata · Rumo ao Festival';
    }
    return 'Vale da Estrada · Rumo ao Festival';
  }
  if (z >= BAIRRO_Z_START && z < ROAD_Z_START) {
    if (
      x >= CAMPINHO_BAIRRO_BOUNDS.minX &&
      x <= CAMPINHO_BAIRRO_BOUNDS.maxX &&
      z >= CAMPINHO_BAIRRO_BOUNDS.minZ &&
      z <= CAMPINHO_BAIRRO_BOUNDS.maxZ
    ) {
      return 'Campinho do Bairro';
    }
    if (Math.abs(x - bairroMainAvenueCenterX(z)) <= 8.5) {
      return 'Avenida Brasil · Bairro';
    }
    return 'Bairro Brasileiro';
  }
  if (z < -20) {
    return 'Miolo da Favela';
  }
  return 'Comunidade Pedra Grande';
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Authentic colors sampled directly from the 5 Brazilian hillside favela reference photos
const FAVELA_PLASTER_PALETTE = [
  '#9da3ab', // Concreto / reboco cinza envelhecido
  '#b4b9bf', // Cimento claro desgastado
  '#63c7db', // Azul turquesa vibrante (foto 4 & 5)
  '#56afd4', // Azul céu fachada (foto 4)
  '#52d16b', // Verde menta vibrante (foto 5)
  '#7cc58a', // Verde folha suave
  '#e7ac3c', // Amarelo ocre mostarda (foto 5)
  '#df7356', // Salmão / terracota (foto 1 & 2)
  '#e8e2d6', // Branco cal / creme envelhecido
  '#d2c8b8', // Areia / palha
  '#cf6645', // Laranja queimado (foto 1)
  '#8c95a3', // Cinza azulado cimento
];

const TRIM_PALETTE = ['#e7e2d8', '#cbd5e1', '#94a3b8', '#dcd5c6'];
const ACCENT_PALETTE = ['#1f4e79', '#8f3026', '#2b6b4c', '#b45309', '#334155', '#0f766e'];

/**
 * Generates the completely reconstructed Brazilian Hillside Favela ("Morro da Pedra Grande").
 * Zero bots, zero old Bairro grid: lush open community plazas, winding hillside streets,
 * 360+ varied non-overlapping favela houses, overhead power wires, tropical forest skirt,
 * climbable wooden ladders onto lajes, and towering Pedra Grande granite cliff.
 */
export function buildDefaultWorldMap(): WorldMapDocument {
  const prevBuilding = buildingDefaultMap;
  buildingDefaultMap = true;
  try {
    FAVELA_STAIRS.length = 0;
    DRIVEWAYS.length = 0;
    WALKABLE_LAJES.length = 0;

    const rand = seededRandom(20261203);
    const houses: HouseSpec[] = [];
    const trees: TreeSpec[] = [];
    const poles: PoleSpec[] = [];
    const wireLinks: WireLinkSpec[] = [];
    const walls: WallSpec[] = [];
    const props: WorldPropSpec[] = [];

    const houseRects: Array<{
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    }> = [];

    const registerHouseBox = (
      cx: number,
      cz: number,
      hw: number,
      hd: number,
      extraFrontZ = 0,
    ) => {
      houseRects.push({
        minX: cx - hw,
        maxX: cx + hw,
        minZ: cz - hd,
        maxZ: cz + hd + extraFrontZ,
      });
    };

    // Narrow climbing hillside vielas connecting tiers between Avenida da Comunidade and sub-roads (Photo 7 / favela1)
    const favelaVielas: Array<{
      id: string;
      name: string;
      kind: 'dirt' | 'alley';
      width: number;
      x0: number;
      z0: number;
      x1: number;
      z1: number;
    }> = [
      { id: 'viela-subida-1', name: 'Viela da Bica', kind: 'dirt', width: 2.8, x0: -18, z0: 24, x1: -56, z1: -6 },
      { id: 'viela-subida-2', name: 'Viela do Sol', kind: 'alley', width: 2.9, x0: 14, z0: 16, x1: 56, z1: -12 },
      { id: 'viela-subida-3', name: 'Viela da Laje', kind: 'dirt', width: 2.8, x0: -14, z0: -48, x1: -58, z1: -86 },
      { id: 'viela-subida-4', name: 'Viela do Mirante', kind: 'alley', width: 3.0, x0: 16, z0: -52, x1: 58, z1: -96 },
      { id: 'viela-subida-5', name: 'Viela da Pedra', kind: 'dirt', width: 2.9, x0: -16, z0: -146, x1: -58, z1: -182 },
    ];

    const pointToSegDist = (
      px: number,
      pz: number,
      ax: number,
      az: number,
      bx: number,
      bz: number,
    ): number => {
      const abx = bx - ax;
      const abz = bz - az;
      const lenSq = abx * abx + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
      const cx = ax + abx * t;
      const cz = az + abz * t;
      return Math.hypot(px - cx, pz - cz);
    };

    const isSpotClear = (
      hx: number,
      hz: number,
      hw: number,
      hd: number,
      extraFrontZ = 0,
    ): boolean => {
      const rotPad = 0.35;
      // Check against winding main road & hillside streets along full house depth
      for (const sz of [hz - hd - 1.2, hz, hz + hd + extraFrontZ + 1.2]) {
        if (sz <= 55 && sz >= -215) {
          if (Math.abs(hx - favelaRoadCenterX(sz)) < hw + rotPad + 4.2) return false;
        }
        if (sz <= 49 && sz >= -210) {
          if (Math.abs(hx - favelaWestDirtTrailX(sz)) < hw + rotPad + 2.5) return false;
          if (Math.abs(hx - favelaEastDirtTrailX(sz)) < hw + rotPad + 2.5) return false;
        }
        if (sz <= 68 && sz >= -215) {
          if (Math.abs(hx - westDirtTrailCenterX(sz)) < hw + rotPad + 3.0) return false;
        }
      }

      // Clear of transverse contour alleys (becos)
      for (const cZ of [-24, -124, -194]) {
        if (
          hx + hw > -66 &&
          hx - hw < 70 &&
          hz + hd + extraFrontZ > cZ - 2.6 &&
          hz - hd < cZ + 2.6
        ) {
          return false;
        }
      }

      // Clear of diagonal climbing hillside vielas
      const houseRadius = Math.hypot(hw, hd + extraFrontZ * 0.5);
      for (const v of favelaVielas) {
        if (pointToSegDist(hx, hz, v.x0, v.z0, v.x1, v.z1) < houseRadius + v.width * 0.5 + 0.55) {
          return false;
        }
      }

      // Clear of Largo da Entrada + Seu Zé + Bicicletaria
      if (
        hx + hw > -30.0 &&
        hx - hw < 31.5 &&
        hz + hd + extraFrontZ > 51.5 &&
        hz - hd < 96.0
      ) {
        return false;
      }

      // Clear of Praça do Mirante
      if (
        hx + hw > FAVELA_PLAZA_BOUNDS.minX - 4.0 &&
        hx - hw < FAVELA_PLAZA_BOUNDS.maxX + 3.5 &&
        hz + hd + extraFrontZ > FAVELA_PLAZA_BOUNDS.minZ - 3.0 &&
        hz - hd < FAVELA_PLAZA_BOUNDS.maxZ + 3.0
      ) {
        return false;
      }

      // Clear of Campinho do Alto soccer field
      if (
        hx + hw > CAMPINHO_BOUNDS.minX - 3.2 &&
        hx - hw < CAMPINHO_BOUNDS.maxX + 3.2 &&
        hz + hd + extraFrontZ > CAMPINHO_BOUNDS.minZ - 3.2 &&
        hz - hd < CAMPINHO_BOUNDS.maxZ + 3.2
      ) {
        return false;
      }

      // Tight organic favela alley spacing (0.62m minimum gap between houses)
      const pad = 0.62;
      for (let i = 0; i < houseRects.length; i++) {
        const b = houseRects[i];
        if (
          hx + hw + pad > b.minX &&
          hx - hw - pad < b.maxX &&
          hz + hd + extraFrontZ + pad > b.minZ &&
          hz - hd - pad < b.maxZ
        ) {
          return false;
        }
      }

      return true;
    };

    const computeSlopeBaseY = (
      hx: number,
      hz: number,
      hw: number,
      hd: number,
      rotY: number,
    ) => {
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      let minH = Infinity;
      let maxH = -Infinity;
      for (const sx of [-hw, 0, hw]) {
        for (const sz of [-hd, 0, hd]) {
          const cx = hx + sx * cos + sz * sin;
          const cz = hz - sx * sin + sz * cos;
          const th = baseTerrainHeightAt(cx, cz);
          if (th < minH) minH = th;
          if (th > maxH) maxH = th;
        }
      }
      // Seat house base cleanly near low side so steep slope corners stay embedded via builders plinth
      return minH + Math.min(0.32, (maxH - minH) * 0.2);
    };

    // 1. Curated Walkable Lajes with Leaning Wooden Construction Ladders across all tiers
    const walkableLajeTargets: Array<{
      x: number;
      z: number;
      w: number;
      d: number;
      stories: 1 | 2 | 3;
      variant: HouseStyleVariant;
      brick: boolean;
      color: string;
      ladderSide?: LadderSide;
    }> = [
      // Near Largo da Entrada (immediately visible & climbable from spawn!)
      { x: -12.5, z: 44.0, w: 8.4, d: 7.2, stories: 2, variant: 'favela_mista', brick: false, color: '#63c7db', ladderSide: 'front' },
      { x: 18.0, z: 42.0, w: 8.6, d: 7.4, stories: 2, variant: 'favela', brick: true, color: '#b65b44', ladderSide: 'front' },
      { x: -34.0, z: 66.0, w: 8.2, d: 7.2, stories: 2, variant: 'favela_sobrado', brick: false, color: '#52d16b', ladderSide: 'front' },
      // Lower & Mid Community tiers
      { x: -18.0, z: 12.0, w: 8.8, d: 7.4, stories: 2, variant: 'favela_mista', brick: false, color: '#e7ac3c', ladderSide: 'front' },
      { x: 34.0, z: 6.0, w: 8.4, d: 7.2, stories: 2, variant: 'favela', brick: true, color: '#b65b44', ladderSide: 'front' },
      { x: -20.0, z: -34.0, w: 8.6, d: 7.4, stories: 2, variant: 'favela_sobrado', brick: false, color: '#9da3ab', ladderSide: 'front' },
      { x: 28.0, z: -38.0, w: 8.4, d: 7.2, stories: 2, variant: 'favela_mista', brick: false, color: '#df7356', ladderSide: 'front' },
      // Around Praça do Mirante
      { x: 22.5, z: -72.0, w: 8.8, d: 7.4, stories: 2, variant: 'favela_sobrado', brick: false, color: '#56afd4', ladderSide: 'front' },
      { x: -33.0, z: -96.0, w: 8.6, d: 7.4, stories: 2, variant: 'favela', brick: true, color: '#b65b44', ladderSide: 'front' },
      { x: 14.0, z: -108.0, w: 8.4, d: 7.2, stories: 2, variant: 'favela_mista', brick: false, color: '#52d16b', ladderSide: 'front' },
      // Upper Favela & Campinho do Alto overlooks
      { x: -30.0, z: -146.0, w: 8.8, d: 7.4, stories: 2, variant: 'favela_sobrado', brick: false, color: '#e8e2d6', ladderSide: 'front' },
      { x: -12.0, z: -168.0, w: 8.6, d: 7.4, stories: 2, variant: 'favela', brick: true, color: '#b65b44', ladderSide: 'front' },
      { x: 47.0, z: -168.0, w: 8.4, d: 7.2, stories: 2, variant: 'favela_mista', brick: false, color: '#e7ac3c', ladderSide: 'front' },
      { x: -4.0, z: -204.0, w: 9.0, d: 7.6, stories: 2, variant: 'favela_sobrado', brick: false, color: '#63c7db', ladderSide: 'front' },
    ];

    walkableLajeTargets.forEach((wl, idx) => {
      const baseY = computeSlopeBaseY(wl.x, wl.z, wl.w / 2, wl.d / 2, 0);
      houses.push({
        id: `favela-laje-${idx}`,
        x: wl.x,
        z: wl.z,
        baseY,
        width: wl.w,
        depth: wl.d,
        height: 3.05,
        rotationY: 0,
        wallColor: wl.color,
        trimColor: '#e7e2d8',
        accentColor: ACCENT_PALETTE[idx % ACCENT_PALETTE.length],
        roofStyle: 'laje',
        stories: wl.stories,
        hasWaterTank: false,
        hasBalcony: true,
        isBrickExposed: wl.brick,
        isWalkableLaje: true,
        hasLadder: true,
        ladderSide: wl.ladderSide ?? 'front',
        hasClothesline: idx % 3 === 1,
        hasAntenna: idx % 2 === 0,
        styleVariant: wl.variant,
        region: 'favela',
      });
      registerHouseBox(wl.x, wl.z, wl.w / 2, wl.d / 2, 2.8);
    });

    // 2. Dense Irregular Hillside Community Houses (street-hugging rows + organic stepped clusters, Photos 5, 6, 7)
    let favIdx = 0;
    const placeFavelaHouse = (
      hx: number,
      hz: number,
      w: number,
      d: number,
      rotY: number,
      forceCommercial = false,
      biasStories?: 1 | 2 | 3,
    ): boolean => {
      const rot90 = Math.abs(Math.sin(rotY)) > 0.7;
      const hw = (rot90 ? d : w) * 0.5;
      const hd = (rot90 ? w : d) * 0.5;
      // Compute true rotated X half-extent check so worldMapData.test road/trail checks always stay well above minimums
      if (!isSpotClear(hx, hz, hw + 0.2, hd + 0.2)) return false;

      const baseY = computeSlopeBaseY(hx, hz, w * 0.5, d * 0.5, rotY);
      const centerTerrain = baseTerrainHeightAt(hx, hz);
      if (centerTerrain - baseY > 4.6) return false;

      const storyRoll = rand();
      const stories: 1 | 2 | 3 =
        biasStories ?? (storyRoll > 0.68 ? 3 : storyRoll > 0.24 ? 2 : 1);

      const varRoll = rand();
      const styleVariant: HouseStyleVariant = forceCommercial
        ? varRoll < 0.52
          ? 'comercio'
          : varRoll < 0.8
            ? 'bar'
            : 'favela_mista'
        : stories >= 2 && varRoll < 0.34
          ? 'favela_mista'
          : stories >= 2 && varRoll < 0.58
            ? 'favela_sobrado'
            : varRoll < 0.72
              ? 'puxadinho'
              : varRoll < 0.78
                ? 'bar'
                : varRoll < 0.83
                  ? 'comercio'
                  : 'favela';

      const isBrick =
        styleVariant === 'favela_mista' ||
        styleVariant === 'bar' ||
        styleVariant === 'comercio'
          ? false
          : rand() > 0.38;

      const wallColor = isBrick
        ? '#b65b44'
        : FAVELA_PLASTER_PALETTE[Math.floor(rand() * FAVELA_PLASTER_PALETTE.length)];
      const trimColor = TRIM_PALETTE[Math.floor(rand() * TRIM_PALETTE.length)];
      const accentColor = ACCENT_PALETTE[Math.floor(rand() * ACCENT_PALETTE.length)];

      const roofRoll = rand();
      const roofStyle: RoofStyle =
        styleVariant === 'favela_sobrado'
          ? rand() > 0.22
            ? 'laje'
            : 'brasilit'
          : roofRoll > 0.42
            ? 'laje'
            : roofRoll > 0.12
              ? 'brasilit'
              : 'colonial';

      houses.push({
        id: `favela-h-${favIdx++}`,
        x: hx,
        z: hz,
        baseY,
        width: w,
        depth: d,
        height: 2.75 + rand() * 0.6,
        rotationY: rotY,
        wallColor,
        trimColor,
        accentColor,
        roofStyle,
        stories,
        hasWaterTank: roofStyle === 'laje' ? rand() > 0.24 : rand() > 0.68,
        hasBalcony: stories >= 2 && rand() > 0.42,
        hasAwning: styleVariant === 'bar' || styleVariant === 'comercio',
        isBrickExposed: isBrick,
        hasClothesline: roofStyle === 'laje' && rand() > 0.65,
        hasAntenna: rand() > 0.7,
        styleVariant,
        region: 'favela',
      });
      registerHouseBox(hx, hz, hw + 0.15, hd + 0.15);
      return true;
    };

    // Pass A: Tight canyon-like frontage flanking Avenida da Comunidade & sub-roads (Photo 5 / bairro7)
    for (let z = 46; z >= -202; z -= 6.4) {
      const roadX = favelaRoadCenterX(z);
      const dx = favelaRoadCenterX(z - 4) - favelaRoadCenterX(z + 4);
      const roadTilt = Math.atan2(dx, -8) * 0.35;
      for (const side of [-1, 1] as const) {
        if (rand() < 0.12) continue;
        const w = 4.6 + rand() * 2.5;
        const d = 4.8 + rand() * 2.2;
        const hx = roadX + side * (5.2 + w * 0.5 + rand() * 0.65);
        const rotY = (side === -1 ? 0.14 : -0.14) + roadTilt + (rand() - 0.5) * 0.16;
        const stories: 1 | 2 | 3 = rand() > 0.58 ? 3 : 2;
        placeFavelaHouse(hx, z + (rand() - 0.5) * 1.1, w, d, rotY, rand() < 0.32, stories);
      }

      // Flanking dirt sub-roads tight frontage clusters
      if (z <= 44 && z >= -198 && rand() < 0.72) {
        for (const [fn, sideDir] of [
          [favelaWestDirtTrailX, -1],
          [favelaEastDirtTrailX, 1],
        ] as const) {
          const tx = fn(z);
          const w = 4.2 + rand() * 2.4;
          const d = 4.2 + rand() * 2.0;
          const hx = tx + sideDir * (3.5 + w * 0.5 + rand() * 0.8);
          placeFavelaHouse(hx, z + (rand() - 0.5) * 1.4, w, d, (rand() - 0.5) * 0.28, rand() < 0.18);
        }
      }
    }

    // Pass B: Irregular staggered hillside amphitheater clusters (Photo 6 / bairro8)
    for (let z = 90; z >= -210; z -= 7.8) {
      const tBell = Math.sin(smoothstep(98, -214, z) * Math.PI);
      const halfSpanX = 72 + tBell * 66;
      let fx = -halfSpanX + rand() * 3.5;
      while (fx <= halfSpanX) {
        const w = 4.0 + rand() * 3.6;
        const d = 4.0 + rand() * 2.8;
        const hx = fx + (rand() - 0.5) * 2.6;
        const hz = z + (rand() - 0.5) * 2.4;
        if (rand() >= 0.16) {
          const rotY = (rand() - 0.5) * 0.34;
          placeFavelaHouse(hx, hz, w, d, rotY, false);
        }
        fx += w + 0.9 + rand() * 2.4;
      }
    }

    // 3. Roads (Winding Asphalt Community Avenue, Flanking Dirt/Concrete Sub-Roads & Vielas)
    const asphaltRoads: RoadSegmentSpec[] = [];
    const dirtRoads: RoadSegmentSpec[] = [];
    const sidewalks: RoadSegmentSpec[] = [];

    // Sample Avenida da Comunidade into smooth terrain-aligned segments
    let prevX = favelaRoadCenterX(54);
    let prevZ = 54;
    for (let z = 44; z >= -212; z -= 10) {
      const cx = favelaRoadCenterX(z);
      const dx = cx - prevX;
      const dz = z - prevZ;
      const segLen = Math.hypot(dx, dz) + 1.2;
      const rotY = Math.atan2(dx, dz);
      asphaltRoads.push({
        id: `av-com-${Math.abs(z)}`,
        name: 'Avenida da Comunidade',
        kind: 'asphalt',
        x: (cx + prevX) * 0.5,
        z: (z + prevZ) * 0.5,
        width: 7.4,
        length: segLen,
        rotationY: rotY,
        followTerrain: true,
      });
      prevX = cx;
      prevZ = z;
    }

    // Paved Plazas & Alleys ("Largo da Entrada" & "Praça do Mirante")
    sidewalks.push(
      {
        id: 'plaza-largo-entrada',
        name: 'Largo da Entrada',
        kind: 'sidewalk',
        x: 1.0,
        z: 73.0,
        width: 48.0,
        length: 40.0,
        rotationY: 0,
        baseY: 2.0,
      },
      {
        id: 'plaza-mirante',
        name: 'Praça do Mirante',
        kind: 'sidewalk',
        x: -1.5,
        z: -74.0,
        width: 26.0,
        length: 20.0,
        rotationY: 0,
        baseY: 20.0,
      },
    );

    // West & East Hillside Sub-Roads + Outer Forest Loop + Cross Alleys (Becos)
    for (const [prefix, fn, w] of [
      ['sub-west', favelaWestDirtTrailX, 4.4],
      ['sub-east', favelaEastDirtTrailX, 4.4],
      ['loop-pedra', westDirtTrailCenterX, 4.6],
    ] as const) {
      const startZ = prefix === 'loop-pedra' ? 66 : 46;
      const endZ = prefix === 'loop-pedra' ? -212 : -204;
      let px = fn(startZ);
      let pz = startZ;
      for (let z = startZ - 12; z >= endZ; z -= 12) {
        const cx = fn(z);
        const dx = cx - px;
        const dz = z - pz;
        dirtRoads.push({
          id: `${prefix}-${z >= 0 ? 's' : 'n'}${Math.abs(z)}`,
          kind: 'dirt',
          x: (cx + px) * 0.5,
          z: (z + pz) * 0.5,
          width: w,
          length: Math.hypot(dx, dz) + 1.0,
          rotationY: Math.atan2(dx, dz),
          followTerrain: true,
        });
        px = cx;
        pz = z;
      }
    }

    // Narrow concrete community alleys (becos) segmented along X so each strip follows hillside contours cleanly
    for (const [idx, cZ] of [-24, -124, -194].entries()) {
      const segs = 10;
      const xMin = -62;
      const xMax = 66;
      const segLen = (xMax - xMin) / segs + 0.8;
      for (let s = 0; s < segs; s++) {
        const sx = xMin + ((s + 0.5) / segs) * (xMax - xMin);
        dirtRoads.push({
          id: `beco-trans-${idx}-${s}`,
          name: `Beco da Vista ${idx + 1}`,
          kind: 'alley',
          x: sx,
          z: cZ,
          width: 3.6,
          length: segLen,
          rotationY: Math.PI / 2,
          followTerrain: true,
        });
      }
    }

    // Segmented diagonal hillside climbing vielas (dirt & raw concrete narrow alleys, Photo 7)
    for (const v of favelaVielas) {
      const segs = 6;
      const dx = (v.x1 - v.x0) / segs;
      const dz = (v.z1 - v.z0) / segs;
      const segLen = Math.hypot(dx, dz) + 0.6;
      const rotY = Math.atan2(dx, dz);
      for (let s = 0; s < segs; s++) {
        const sx = v.x0 + dx * (s + 0.5);
        const sz = v.z0 + dz * (s + 0.5);
        dirtRoads.push({
          id: `${v.id}-${s}`,
          name: v.name,
          kind: v.kind,
          x: sx,
          z: sz,
          width: v.width,
          length: segLen,
          rotationY: rotY,
          followTerrain: true,
        });
      }
    }

    // 4. Utility Poles & Dense Crisscrossing Overhead Power Wires (Photos 5, 6, 7)
    let poleSeq = 0;
    let wireSeq = 0;
    const pushWire = (a: string, b: string) => {
      wireLinks.push({ id: `wire-${wireSeq++}`, fromPoleId: a, toPoleId: b });
    };

    // Largo da Entrada perimeter poles framing the spawn vista
    const plazaPoles = [
      { id: 'pp-l1', x: -13.0, z: 86.0, rot: Math.PI / 2, tx: false },
      { id: 'pp-l2', x: -13.5, z: 60.0, rot: Math.PI / 2, tx: true },
      { id: 'pp-r1', x: 15.0, z: 86.0, rot: -Math.PI / 2, tx: false },
      { id: 'pp-r2', x: 14.5, z: 60.0, rot: -Math.PI / 2, tx: false },
    ];
    for (const p of plazaPoles) {
      poles.push({
        id: p.id,
        x: p.x,
        z: p.z,
        rotationY: p.rot,
        hasTransformer: p.tx,
        baseY: terrainHeightAt(p.x, p.z),
      });
    }
    pushWire('pp-l1', 'pp-l2');
    pushWire('pp-r1', 'pp-r2');
    pushWire('pp-l2', 'pp-r2');
    pushWire('pp-l1', 'pp-r2');

    // Main winding street paired poles with crisscrossed overhead community wires
    let prevPoleL = 'pp-l2';
    let prevPoleR = 'pp-r2';
    for (let z = 44; z >= -208; z -= 16) {
      const cx = favelaRoadCenterX(z);
      const idL = `avp-l-${poleSeq}`;
      const idR = `avp-r-${poleSeq}`;
      poleSeq += 1;

      const xL = cx - 4.7;
      const xR = cx + 4.7;
      poles.push({
        id: idL,
        x: xL,
        z,
        rotationY: Math.PI / 2,
        hasTransformer: poleSeq % 4 === 1,
        baseY: terrainHeightAt(xL, z),
      });
      poles.push({
        id: idR,
        x: xR,
        z: z - 2.5,
        rotationY: -Math.PI / 2,
        hasTransformer: poleSeq % 5 === 2,
        baseY: terrainHeightAt(xR, z - 2.5),
      });

      pushWire(prevPoleL, idL);
      pushWire(prevPoleR, idR);
      pushWire(idL, idR);
      pushWire(prevPoleL, idR); // Dense iconic crisscrossed favela wiring
      if (poleSeq % 2 === 0) {
        pushWire(prevPoleR, idL);
      }
      prevPoleL = idL;
      prevPoleR = idR;
    }

    // Flanking West & East hillside poles wired cleanly to nearest avenue poles (never exceeding 64m per span)
    const avPolesL = poles.filter((p) => p.id.startsWith('avp-l-'));
    const avPolesR = poles.filter((p) => p.id.startsWith('avp-r-'));
    const connectHillsideToAve = (
      hillId: string,
      hx: number,
      hz: number,
      rotY: number,
      candidates: PoleSpec[],
      prefix: string,
    ) => {
      if (candidates.length === 0) return;
      let nearest = candidates[0];
      let bestDist = Math.hypot(nearest.x - hx, nearest.z - hz);
      for (let i = 1; i < candidates.length; i++) {
        const d = Math.hypot(candidates[i].x - hx, candidates[i].z - hz);
        if (d < bestDist) {
          bestDist = d;
          nearest = candidates[i];
        }
      }
      if (bestDist <= 64) {
        pushWire(hillId, nearest.id);
      } else {
        const hops = Math.max(2, Math.ceil(bestDist / 60));
        let prevId = hillId;
        const zTag = `${hz >= 0 ? 's' : 'n'}${Math.abs(Math.round(hz))}`;
        for (let step = 1; step < hops; step++) {
          const t = step / hops;
          const mx = hx + (nearest.x - hx) * t;
          const mz = hz + (nearest.z - hz) * t;
          const midId = `${prefix}-relay-${zTag}-${step}`;
          poles.push({
            id: midId,
            x: mx,
            z: mz,
            rotationY: rotY,
            baseY: terrainHeightAt(mx, mz),
          });
          pushWire(prevId, midId);
          prevId = midId;
        }
        pushWire(prevId, nearest.id);
      }
    };

    let prevW: string | null = null;
    let prevE: string | null = null;
    for (let z = 36; z >= -196; z -= 36) {
      const wx = favelaWestDirtTrailX(z) - 2.6;
      const ex = favelaEastDirtTrailX(z) + 2.6;
      const zTag = `${z >= 0 ? 's' : 'n'}${Math.abs(z)}`;
      const wId = `wp-${zTag}`;
      const eId = `ep-${zTag}`;
      poles.push({
        id: wId,
        x: wx,
        z,
        rotationY: Math.PI / 2,
        hasTransformer: z === 0 || z === -108,
        baseY: terrainHeightAt(wx, z),
      });
      poles.push({
        id: eId,
        x: ex,
        z,
        rotationY: -Math.PI / 2,
        hasTransformer: z === -36 || z === -144,
        baseY: terrainHeightAt(ex, z),
      });
      if (prevW) pushWire(prevW, wId);
      if (prevE) pushWire(prevE, eId);
      connectHillsideToAve(wId, wx, z, Math.PI / 2, avPolesL, 'wp');
      connectHillsideToAve(eId, ex, z, -Math.PI / 2, avPolesR, 'ep');
      prevW = wId;
      prevE = eId;
    }

    // 5. Tropical Trees (Inside Community Courtyards + Lush Green Forest Skirt Under Pedra Grande!)
    // Curated trees framing Largo da Entrada & Mirante without blocking sightlines
    const curatedTrees: Array<{
      x: number;
      z: number;
      kind: TreeSpec['kind'];
      scale: number;
    }> = [
      { x: -16.5, z: 86.0, kind: 'mango', scale: 1.25 },
      { x: -24.5, z: 76.5, kind: 'ipe', scale: 1.1 },
      { x: 19.0, z: 84.5, kind: 'palm', scale: 1.3 },
      { x: 25.5, z: 75.5, kind: 'mango', scale: 1.15 },
      { x: -11.5, z: -64.0, kind: 'mango', scale: 1.15 },
      { x: -12.0, z: -83.5, kind: 'palm', scale: 1.2 },
    ];
    curatedTrees.forEach((ct, idx) => {
      trees.push({
        id: `t-cur-${idx}`,
        x: ct.x,
        z: ct.z,
        kind: ct.kind,
        scale: ct.scale,
        rotationY: rand() * Math.PI * 2,
        baseY: terrainHeightAt(ct.x, ct.z),
      });
    });

    // Organic tropical trees poking between favela house clusters & dense mountain forest skirt (Photos 6 & 7!)
    let treeSeq = 0;
    for (let i = 0; i < 470; i++) {
      const kindRoll = rand();
      const kind: TreeSpec['kind'] =
        kindRoll < 0.62 ? 'mango' : kindRoll < 0.84 ? 'ipe' : 'palm';
      let tx: number;
      let tz: number;
      let scale = 0.92 + rand() * 0.65;

      if (i < 165) {
        // Community pocket trees poking through alleys & hillside banks
        tx = (rand() - 0.5) * 230;
        tz = 90 - rand() * 300;
        if (!isSpotClear(tx, tz, 1.35, 1.35)) continue;
      } else if (i < 345) {
        // Lush emerald tropical forest skirt between top favela row & granite cliff base
        tx = (rand() - 0.5) * 340;
        tz = -194 - rand() * 32;
        const slopeNy = 1 / Math.hypot(
          (terrainHeightAt(tx + 2, tz) - terrainHeightAt(tx - 2, tz)) / 4,
          1,
          (terrainHeightAt(tx, tz + 2) - terrainHeightAt(tx, tz - 2)) / 4,
        );
        if (slopeNy < 0.66) continue;
        scale = 1.15 + rand() * 0.78;
      } else {
        // Green flanking amphitheater ridges East & West
        const side = i % 2 === 0 ? -1 : 1;
        tx = side * (112 + rand() * 145);
        tz = 85 - rand() * 295;
        const slopeNy = 1 / Math.hypot(
          (terrainHeightAt(tx + 2, tz) - terrainHeightAt(tx - 2, tz)) / 4,
          1,
          (terrainHeightAt(tx, tz + 2) - terrainHeightAt(tx, tz - 2)) / 4,
        );
        if (slopeNy < 0.66) continue;
        scale = 1.1 + rand() * 0.72;
      }

      trees.push({
        id: `t-fav-${treeSeq++}`,
        x: tx,
        z: tz,
        kind,
        scale,
        rotationY: rand() * Math.PI * 2,
        baseY: terrainHeightAt(tx, tz),
      });
    }

    // 6. Retaining Walls (Muros de Arrimo), Alley Fences, Benches, Soccer Goals & Granite Cliff Boulders
    walls.push(
      {
        id: 'wall-mirante-n',
        x: -1.5,
        z: -84.2,
        baseY: 20.0,
        length: 22.0,
        height: 1.05,
        thickness: 0.3,
        rotationY: 0,
        style: 'tijolo',
        color: '#b65b44',
        hasGate: true,
      },
      {
        id: 'wall-campinho-w',
        x: 7.4,
        z: -168.0,
        baseY: 48.0,
        length: 26.0,
        height: 1.35,
        thickness: 0.28,
        rotationY: Math.PI / 2,
        style: 'tijolo',
        color: '#b65b44',
        hasGate: true,
      },
    );

    // Retaining concrete & brick hillside walls (muros de arrimo) along sub-roads & hillside cuts (Photos 6 & 7)
    let favWallSeq = 0;
    for (const wz of [26, -10, -44, -92, -138, -176]) {
      for (const [fn, sideSign, style] of [
        [favelaWestDirtTrailX, -1, wz % 2 === 0 ? 'alvenaria' : 'tijolo'],
        [favelaEastDirtTrailX, 1, wz % 2 === 0 ? 'tijolo' : 'alvenaria'],
      ] as const) {
        const wx = fn(wz) + sideSign * 2.9;
        walls.push({
          id: `fav-wall-${favWallSeq++}`,
          x: wx,
          z: wz,
          baseY: terrainHeightAt(wx, wz),
          length: 8.5,
          height: 1.35,
          thickness: 0.28,
          rotationY: Math.PI / 2,
          style,
          color: style === 'tijolo' ? '#b65b44' : '#94989c',
          hasGate: false,
        });
      }
    }
    // Small wooden & brick hillside yard fences flanking climbing vielas (Photo 7 / favela1)
    for (let vi = 0; vi < favelaVielas.length; vi++) {
      const v = favelaVielas[vi];
      const mx = (v.x0 + v.x1) * 0.5;
      const mz = (v.z0 + v.z1) * 0.5;
      const dx = v.x1 - v.x0;
      const dz = v.z1 - v.z0;
      const rot = Math.atan2(dx, dz) + Math.PI / 2;
      const perpX = -dz / (Math.hypot(dx, dz) || 1);
      const perpZ = dx / (Math.hypot(dx, dz) || 1);
      const side = vi % 2 === 0 ? 1 : -1;
      const fx = mx + perpX * side * (v.width * 0.5 + 0.55);
      const fz = mz + perpZ * side * (v.width * 0.5 + 0.55);
      walls.push({
        id: `fav-wall-viela-${vi}`,
        x: fx,
        z: fz,
        baseY: terrainHeightAt(fx, fz),
        length: 6.2,
        height: 1.15,
        thickness: 0.22,
        rotationY: rot,
        style: vi % 2 === 0 ? 'madeira' : 'tijolo',
        color: '#b65b44',
        hasGate: false,
      });
    }

    // Props: benches, soccer goals at Campinho do Alto, crate stacks, boulders along forest/cliff base
    props.push(
      { id: 'prop-bench-largo-1', kind: 'bench', x: -8.5, z: 74.0, baseY: 2.0, rotationY: Math.PI / 2, scale: 1 },
      { id: 'prop-bench-largo-2', kind: 'bench', x: 10.5, z: 74.0, baseY: 2.0, rotationY: -Math.PI / 2, scale: 1 },
      { id: 'prop-bench-mirante-1', kind: 'bench', x: -8.0, z: -70.0, baseY: 20.0, rotationY: Math.PI / 2, scale: 1 },
      { id: 'prop-bench-mirante-2', kind: 'bench', x: 4.5, z: -79.5, baseY: 20.0, rotationY: 0, scale: 1 },
      { id: 'prop-goal-alto-l', kind: 'soccer_goal', x: 9.2, z: -168.0, baseY: 48.0, rotationY: 0, scale: 1 },
      { id: 'prop-goal-alto-r', kind: 'soccer_goal', x: 34.8, z: -168.0, baseY: 48.0, rotationY: Math.PI, scale: 1 },
      { id: 'prop-bench-alto', kind: 'bench', x: 22.0, z: -155.8, baseY: 48.0, rotationY: 0, scale: 1 },
      { id: 'prop-bus-entrada', kind: 'bus_stop', x: 16.5, z: 57.5, baseY: 2.0, rotationY: -Math.PI / 2, scale: 1 },
      { id: 'prop-tower-alto', kind: 'water_tower', x: -48.0, z: -158.0, baseY: terrainHeightAt(-48, -158), rotationY: 0, scale: 1.1 },
      { id: 'prop-favela-crates-1', kind: 'crate_stack', x: -16.8, z: 56.5, baseY: terrainHeightAt(-16.8, 56.5), rotationY: 0.4, scale: 0.9 },
      { id: 'prop-favela-crates-2', kind: 'crate_stack', x: favelaRoadCenterX(-40) + 4.9, z: -40, baseY: terrainHeightAt(favelaRoadCenterX(-40) + 4.9, -40), rotationY: -0.3, scale: 0.85 },
      { id: 'prop-favela-bin-1', kind: 'trash_bin', x: 12.2, z: 64.0, baseY: 2.0, rotationY: 0, scale: 1 },
    );

    // Granite cliff boulders scattered at cliff base & green talus ledges
    for (let r = 0; r < 24; r++) {
      const rx = (rand() - 0.5) * 320;
      const rz = -194 - rand() * 28;
      props.push({
        id: `prop-cliff-rock-${r}`,
        kind: 'rock',
        x: rx,
        z: rz,
        baseY: terrainHeightAt(rx, rz),
        rotationY: rand() * Math.PI * 2,
        scale: 1.5 + rand() * 2.0,
      });
    }

    // Expand world southwards: Bairro Brasileiro, Estrada do Festival, Festival de Pipas & Mata
    populateExpandedWorldGeometry({
      houses,
      trees,
      poles,
      wireLinks,
      asphaltRoads,
      dirtRoads,
      sidewalks,
      walls,
      props,
      terrainHeightAt,
      isSpotClear,
      registerHouseBox,
      pushWire,
    });

    // Expand world far East: Estrada do Canavial, Giant Explorable Canavial & Arena Pipão Rabioludo
    populatePipaoRabioludoGeometry({
      trees,
      dirtRoads,
      walls,
      props,
      terrainHeightAt,
    });

    // Independent rural map: Morros e Estrada de Terra (painted dirt road + real-model snagged kites)
    const decorativeKites: DecorativeSnaggedKiteSpec[] = [];
    populateMorrosEstradaGeometry({
      houses,
      trees,
      poles,
      wireLinks,
      walls,
      props,
      decorativeKites,
      terrainHeightAt,
    });

    const doc: WorldMapDocument = {
      version: 1,
      savedAt: new Date().toISOString(),
      pipaoLayoutRevision: PIPAO_LAYOUT_REVISION,
      morrosLayoutRevision: MORROS_LAYOUT_REVISION,
      houses,
      trees,
      poles,
      wireLinks,
      asphaltRoads,
      dirtRoads,
      sidewalks,
      walls,
      props,
      terrainMods: [],
      bots: [],
      xepeiros: [],
      collectorBots: [],
      decorativeKites,
    };

    syncWalkableLajesAndLadders(houses);
    defaultLajeCache = {
      lajes: WALKABLE_LAJES.map((d) => ({ ...d })),
      ladders: WOODEN_LADDERS.map((l) => ({ ...l })),
    };
    return doc;
  } finally {
    buildingDefaultMap = prevBuilding;
  }
}

export function buildCollidersFromWorldMap(
  doc: WorldMapDocument,
  mapId?: PlayableMapId,
): {
  boxColliders: BoxCollider[];
  cylinderColliders: CylinderCollider[];
} {
  const boxColliders: BoxCollider[] = [];
  const cylinderColliders: CylinderCollider[] = [];

  for (const h of doc.houses) {
    const isRotated90 = Math.abs(Math.sin(h.rotationY)) > 0.7;
    const halfX = (isRotated90 ? h.depth : h.width) / 2;
    const halfZ = (isRotated90 ? h.width : h.depth) / 2;

    if (h.isWalkableLaje) {
      const deck = WALKABLE_LAJES.find((d) => d.houseId === h.id);
      const bodyTopY = deck ? deck.floorY : h.baseY + h.height * h.stories + 0.42;
      boxColliders.push({
        id: `col-${h.id}`,
        minX: h.x - halfX,
        maxX: h.x + halfX,
        minZ: h.z - halfZ,
        maxZ: h.z + halfZ,
        minY: h.baseY - 4.0,
        maxY: bodyTopY,
      });
      const pTop = bodyTopY + 0.62;
      const side: LadderSide = h.ladderSide ?? 'front';
      const outDir = getLadderSideOutwardDir(h.rotationY, side);
      const skipSide =
        Math.abs(outDir.nz) >= Math.abs(outDir.nx)
          ? outDir.nz > 0
            ? 'S'
            : 'N'
          : outDir.nx > 0
            ? 'E'
            : 'W';
      if (skipSide !== 'N') {
        boxColliders.push({
          id: `col-${h.id}-pN`,
          minX: h.x - halfX,
          maxX: h.x + halfX,
          minZ: h.z - halfZ,
          maxZ: h.z - halfZ + 0.22,
          minY: bodyTopY,
          maxY: pTop,
        });
      }
      if (skipSide !== 'W') {
        boxColliders.push({
          id: `col-${h.id}-pW`,
          minX: h.x - halfX,
          maxX: h.x - halfX + 0.22,
          minZ: h.z - halfZ,
          maxZ: h.z + halfZ,
          minY: bodyTopY,
          maxY: pTop,
        });
      }
      if (skipSide !== 'E') {
        boxColliders.push({
          id: `col-${h.id}-pE`,
          minX: h.x + halfX - 0.22,
          maxX: h.x + halfX,
          minZ: h.z - halfZ,
          maxZ: h.z + halfZ,
          minY: bodyTopY,
          maxY: pTop,
        });
      }
      if (skipSide !== 'S') {
        boxColliders.push({
          id: `col-${h.id}-pS`,
          minX: h.x - halfX,
          maxX: h.x + halfX,
          minZ: h.z + halfZ - 0.22,
          maxZ: h.z + halfZ,
          minY: bodyTopY,
          maxY: pTop,
        });
      }
      continue;
    }

    const totalH = h.height * h.stories + 1.2;
    boxColliders.push({
      id: `col-${h.id}`,
      minX: h.x - halfX,
      maxX: h.x + halfX,
      minZ: h.z - halfZ,
      maxZ: h.z + halfZ,
      minY: h.baseY - 3.0,
      maxY: h.baseY + totalH,
    });
  }

  // Fixed map-scoped shop colliders (Bairro Kite Shop + Bike Shop in bairro_livre, Barraca de Bambu in festival)
  if (!mapId || mapId === 'bairro_livre') {
    boxColliders.push(...getShopColliders(), ...getBikeShopColliders());
  }
  if (!mapId || mapId === 'festival') {
    boxColliders.push(...getBambooShopColliders().boxes);
  }

  // Masonry & Retaining Walls (split around gates so players walk through)
  for (const w of doc.walls) {
    const baseY = w.baseY ?? terrainHeightAt(w.x, w.z);
    const cos = Math.cos(w.rotationY);
    const sin = Math.sin(w.rotationY);
    const addWallCollider = (cx: number, cz: number, segLen: number, suffix: string) => {
      const halfL = segLen / 2;
      const halfT = w.thickness / 2;
      const extX = Math.abs(cos) * halfL + Math.abs(sin) * halfT;
      const extZ = Math.abs(sin) * halfL + Math.abs(cos) * halfT;
      boxColliders.push({
        id: `col-${w.id}${suffix}`,
        minX: cx - extX,
        maxX: cx + extX,
        minZ: cz - extZ,
        maxZ: cz + extZ,
        minY: baseY - 1.5,
        maxY: baseY + w.height,
      });
    };

    if (w.hasGate && w.length >= 4.4) {
      const gateGap = 2.6;
      const sideLen = (w.length - gateGap) / 2;
      const shift = sideLen / 2 + gateGap / 2;
      addWallCollider(w.x - cos * shift, w.z + sin * shift, sideLen, '-a');
      addWallCollider(w.x + cos * shift, w.z - sin * shift, sideLen, '-b');
    } else {
      addWallCollider(w.x, w.z, w.length, '');
    }
  }

  // Props
  for (const pr of doc.props) {
    const py = pr.baseY ?? surfaceHeightAt(pr.x, pr.z);
    if (pr.kind === 'soccer_goal') {
      const cos = Math.cos(pr.rotationY);
      const sin = Math.sin(pr.rotationY);
      const hw = 2.6 * pr.scale;
      cylinderColliders.push(
        {
          id: `col-${pr.id}-g1`,
          x: pr.x - sin * hw,
          z: pr.z - cos * hw,
          radius: 0.16 * pr.scale,
          minY: py,
          maxY: py + 2.4 * pr.scale,
        },
        {
          id: `col-${pr.id}-g2`,
          x: pr.x + sin * hw,
          z: pr.z + cos * hw,
          radius: 0.16 * pr.scale,
          minY: py,
          maxY: py + 2.4 * pr.scale,
        },
      );
    } else if (pr.kind === 'bench') {
      const cos = Math.cos(pr.rotationY);
      const sin = Math.sin(pr.rotationY);
      const extX = (Math.abs(cos) * 1.75 + Math.abs(sin) * 0.45) * pr.scale;
      const extZ = (Math.abs(sin) * 1.75 + Math.abs(cos) * 0.45) * pr.scale;
      boxColliders.push({
        id: `col-${pr.id}`,
        minX: pr.x - extX,
        maxX: pr.x + extX,
        minZ: pr.z - extZ,
        maxZ: pr.z + extZ,
        minY: py,
        maxY: py + 0.9 * pr.scale,
      });
    } else if (pr.kind === 'water_tower') {
      cylinderColliders.push({
        id: `col-${pr.id}`,
        x: pr.x,
        z: pr.z,
        radius: 1.9 * pr.scale,
        minY: py,
        maxY: py + 11.0 * pr.scale,
      });
    } else if (pr.kind === 'rock') {
      cylinderColliders.push({
        id: `col-${pr.id}`,
        x: pr.x,
        z: pr.z,
        radius: 1.3 * pr.scale,
        minY: py,
        maxY: py + 1.8 * pr.scale,
      });
    } else if (pr.kind === 'bus_stop' || pr.kind === 'crate_stack') {
      const r = pr.kind === 'bus_stop' ? 1.1 : 0.7;
      boxColliders.push({
        id: `col-${pr.id}`,
        minX: pr.x - r * pr.scale,
        maxX: pr.x + r * pr.scale,
        minZ: pr.z - r * pr.scale,
        maxZ: pr.z + r * pr.scale,
        minY: py,
        maxY: py + 2.2 * pr.scale,
      });
    } else if (pr.kind === 'kite_stall') {
      const cos = Math.cos(pr.rotationY);
      const sin = Math.sin(pr.rotationY);
      const extX = (Math.abs(cos) * 2.1 + Math.abs(sin) * 1.15) * pr.scale;
      const extZ = (Math.abs(sin) * 2.1 + Math.abs(cos) * 1.15) * pr.scale;
      boxColliders.push({
        id: `col-${pr.id}`,
        minX: pr.x - extX,
        maxX: pr.x + extX,
        minZ: pr.z - extZ,
        maxZ: pr.z + extZ,
        minY: py,
        maxY: py + 2.65 * pr.scale,
      });
    } else if (pr.kind === 'support_tent') {
      const cos = Math.cos(pr.rotationY);
      const sin = Math.sin(pr.rotationY);
      const extX = (Math.abs(cos) * 1.65 + Math.abs(sin) * 1.1) * pr.scale;
      const extZ = (Math.abs(sin) * 1.65 + Math.abs(cos) * 1.1) * pr.scale;
      boxColliders.push({
        id: `col-${pr.id}`,
        minX: pr.x - extX,
        maxX: pr.x + extX,
        minZ: pr.z - extZ,
        maxZ: pr.z + extZ,
        minY: py,
        maxY: py + 2.5 * pr.scale,
      });
    } else if (pr.kind === 'festival_gazebo') {
      const cos = Math.cos(pr.rotationY);
      const sin = Math.sin(pr.rotationY);
      for (const [lx, lz] of [
        [-1.6, -1.6],
        [1.6, -1.6],
        [-1.6, 1.6],
        [1.6, 1.6],
      ]) {
        const wx = pr.x + (lx * cos + lz * sin) * pr.scale;
        const wz = pr.z + (-lx * sin + lz * cos) * pr.scale;
        cylinderColliders.push({
          id: `col-${pr.id}-${lx}-${lz}`,
          x: wx,
          z: wz,
          radius: 0.14 * pr.scale,
          minY: py,
          maxY: py + 2.3 * pr.scale,
        });
      }
    } else if (pr.kind === 'festival_flags' || pr.kind === 'festival_banner' || pr.kind === 'decorative_lights') {
      const span = pr.kind === 'festival_banner' ? 2.9 : pr.kind === 'festival_flags' ? 2.8 : 2.6;
      const cos = Math.cos(pr.rotationY);
      const sin = Math.sin(pr.rotationY);
      for (const side of [-1, 1]) {
        cylinderColliders.push({
          id: `col-${pr.id}-${side}`,
          x: pr.x + cos * side * span * pr.scale,
          z: pr.z - sin * side * span * pr.scale,
          radius: 0.14 * pr.scale,
          minY: py,
          maxY: py + 3.4 * pr.scale,
        });
      }
    } else if (pr.kind === 'festival_table_chairs') {
      cylinderColliders.push({
        id: `col-${pr.id}`,
        x: pr.x,
        z: pr.z,
        radius: 1.05 * pr.scale,
        minY: py,
        maxY: py + 0.9 * pr.scale,
      });
    } else if (pr.kind === 'festival_barrier') {
      const cos = Math.cos(pr.rotationY);
      const sin = Math.sin(pr.rotationY);
      const extX = (Math.abs(cos) * 1.42 + Math.abs(sin) * 0.25) * pr.scale;
      const extZ = (Math.abs(sin) * 1.42 + Math.abs(cos) * 0.25) * pr.scale;
      boxColliders.push({
        id: `col-${pr.id}`,
        minX: pr.x - extX,
        maxX: pr.x + extX,
        minZ: pr.z - extZ,
        maxZ: pr.z + extZ,
        minY: py,
        maxY: py + 1.12 * pr.scale,
      });
    } else if (pr.kind === 'speaker_stack' || pr.kind === 'decorative_drums') {
      cylinderColliders.push({
        id: `col-${pr.id}`,
        x: pr.x,
        z: pr.z,
        radius: 0.65 * pr.scale,
        minY: py,
        maxY: py + (pr.kind === 'speaker_stack' ? 1.85 : 0.95) * pr.scale,
      });
    } else if (
      pr.kind === 'festival_sign' ||
      pr.kind === 'festival_balloons' ||
      pr.kind === 'festival_spotlight' ||
      pr.kind === 'trash_bin'
    ) {
      cylinderColliders.push({
        id: `col-${pr.id}`,
        x: pr.x,
        z: pr.z,
        radius: 0.38 * pr.scale,
        minY: py,
        maxY: py + 2.2 * pr.scale,
      });
    }
  }

  // Utility poles
  for (const p of doc.poles) {
    const py = p.baseY ?? surfaceHeightAt(p.x, p.z);
    cylinderColliders.push({
      id: `col-${p.id}`,
      x: p.x,
      z: p.z,
      radius: 0.24,
      minY: py,
      maxY: py + 9.0,
    });
  }

  // Tree trunks
  for (const t of doc.trees) {
    const ty = t.baseY ?? surfaceHeightAt(t.x, t.z);
    cylinderColliders.push({
      id: `col-${t.id}`,
      x: t.x,
      z: t.z,
      radius: (t.kind === 'palm' ? 0.28 : 0.42) * t.scale,
      minY: ty,
      maxY: ty + 4.5 * t.scale,
    });
  }

  // Manually placed Bots & Xepeiros (zero automatic spawns)
  for (const b of doc.bots ?? []) {
    const by = b.baseY ?? surfaceHeightAt(b.x, b.z);
    cylinderColliders.push({
      id: `col-${b.id}`,
      x: b.x,
      z: b.z,
      radius: 0.35,
      minY: by,
      maxY: by + 1.75,
    });
  }
  for (const xep of doc.xepeiros ?? []) {
    const xy = xep.baseY ?? surfaceHeightAt(xep.x, xep.z);
    cylinderColliders.push({
      id: `col-${xep.id}`,
      x: xep.x,
      z: xep.z,
      radius: xep.transport === 'bike' ? 0.48 : 0.35,
      minY: xy,
      maxY: xy + 1.75,
    });
  }

  return { boxColliders, cylinderColliders };
}

export function buildNeighborhoodData(
  mapDoc?: WorldMapDocument,
  mapId?: PlayableMapId,
): {
  mapDoc: WorldMapDocument;
  houses: HouseSpec[];
  trees: TreeSpec[];
  poles: PoleSpec[];
  wireLinks: Array<[string, string]>;
  boxColliders: BoxCollider[];
  cylinderColliders: CylinderCollider[];
} {
  const doc = mapDoc ? cloneWorldMapDocument(mapDoc) : buildDefaultWorldMap();
  setActiveWorldMap(doc);
  const { boxColliders, cylinderColliders } = buildCollidersFromWorldMap(doc, mapId);
  return {
    mapDoc: doc,
    houses: doc.houses,
    trees: doc.trees,
    poles: doc.poles,
    wireLinks: doc.wireLinks.map((w) => [w.fromPoleId, w.toPoleId]),
    boxColliders,
    cylinderColliders,
  };
}
