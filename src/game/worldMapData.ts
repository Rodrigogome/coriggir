import { cloneCustomization, type KiteModelId, type RodFinishId } from './kiteCustomization.ts';
import type {
  BotCombatIntensity,
  BotPlacementSpec,
  BotPersonality,
  CollectorBotPlacementSpec,
  CollectorVehicleKind,
  DecorativeKiteHost,
  DecorativeKiteSilkStyle,
  DecorativeSnaggedKiteSpec,
  HouseSpec,
  PoleSpec,
  RoadSegmentSpec,
  TerrainModSpec,
  TreeSpec,
  WallSpec,
  WireLinkSpec,
  WorldMapDocument,
  WorldPropSpec,
  XepeiroPlacementSpec,
} from './types';

export const WORLD_MAP_LOCAL_CACHE_KEY = 'rei_da_pipa_3d_world_map_v6';
export const PIPAO_LAYOUT_REVISION = 5;
export const MORROS_LAYOUT_REVISION = 2;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates cumulative terrain sculpt & mountain/hill stamps at (x, z).
 */
export function evaluateTerrainModsAt(
  x: number,
  z: number,
  baseHeight: number,
  mods: TerrainModSpec[],
): number {
  let h = baseHeight;
  for (let i = 0; i < mods.length; i++) {
    const m = mods[i];
    const r = Math.max(1.5, m.radius);
    const dx = x - m.x;
    const dz = z - m.z;
    const distSq = dx * dx + dz * dz;
    if (distSq >= r * r) continue;

    const dist = Math.sqrt(distSq);
    const t = 1 - smoothstep(0, r, dist);

    if (m.kind === 'flatten') {
      const target = m.targetY ?? baseHeight;
      const strength = Math.max(0.05, Math.min(1, Math.abs(m.heightDelta) || 0.85));
      h = h + (target - h) * t * strength;
      continue;
    }

    if (m.kind === 'mountain') {
      const seed = m.seed ?? 17;
      const ridge =
        0.78 +
        0.22 *
          Math.sin(x * 0.085 + seed) *
          Math.cos(z * 0.085 - seed * 0.7) +
        0.12 * Math.sin((x + z) * 0.14 + seed * 1.3);
      const peakShape = Math.pow(t, m.falloff === 'ridge' ? 0.72 : 1.08);
      h += m.heightDelta * peakShape * Math.max(0.45, ridge);
    } else if (m.kind === 'hill') {
      const dome = Math.pow(t, 1.15);
      h += m.heightDelta * dome;
    } else if (m.kind === 'raise') {
      h += Math.abs(m.heightDelta) * t;
    } else if (m.kind === 'lower') {
      h -= Math.abs(m.heightDelta) * t;
    }
  }
  return h;
}

export function isPointInsideRoadSegment(
  x: number,
  z: number,
  seg: RoadSegmentSpec,
  pad = 0,
): boolean {
  const dx = x - seg.x;
  const dz = z - seg.z;
  const hw = seg.width * 0.5 + pad;
  const hl = seg.length * 0.5 + pad;
  if (Math.abs(seg.rotationY) < 0.001) {
    return Math.abs(dx) <= hw && Math.abs(dz) <= hl;
  }
  const cos = Math.cos(-seg.rotationY);
  const sin = Math.sin(-seg.rotationY);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  return Math.abs(lx) <= hw && Math.abs(lz) <= hl;
}

export function cloneWorldMapDocument(doc: WorldMapDocument): WorldMapDocument {
  return {
    version: 1,
    savedAt: doc.savedAt,
    ...(typeof doc.pipaoLayoutRevision === 'number'
      ? { pipaoLayoutRevision: doc.pipaoLayoutRevision }
      : {}),
    ...(typeof doc.morrosLayoutRevision === 'number'
      ? { morrosLayoutRevision: doc.morrosLayoutRevision }
      : {}),
    ...(doc.botCombatIntensity ? { botCombatIntensity: doc.botCombatIntensity } : {}),
    houses: doc.houses.map((h) => ({ ...h })),
    trees: doc.trees.map((t) => ({ ...t })),
    poles: doc.poles.map((p) => ({ ...p })),
    wireLinks: doc.wireLinks.map((w) => ({ ...w })),
    asphaltRoads: doc.asphaltRoads.map((r) => ({ ...r })),
    dirtRoads: doc.dirtRoads.map((r) => ({ ...r })),
    sidewalks: doc.sidewalks.map((s) => ({ ...s })),
    walls: doc.walls.map((w) => ({ ...w })),
    props: doc.props.map((p) => ({ ...p })),
    terrainMods: doc.terrainMods.map((m) => ({ ...m })),
    bots: (doc.bots ?? []).map((b) => ({
      ...b,
      rabiolaPalette: Array.isArray(b.rabiolaPalette) ? [...b.rabiolaPalette] : undefined,
      customization: b.customization ? cloneCustomization(b.customization) : undefined,
    })),
    xepeiros: (doc.xepeiros ?? []).map((x) => ({ ...x })),
    collectorBots: (doc.collectorBots ?? []).map((cb) => ({ ...cb })),
    decorativeKites: (doc.decorativeKites ?? []).map((dk) => ({
      ...dk,
      rabiolaPalette: Array.isArray(dk.rabiolaPalette) ? [...dk.rabiolaPalette] : undefined,
      customization: cloneCustomization(dk.customization),
    })),
  };
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (!isFiniteNum(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function normalizeRotY(v: unknown, fallback = 0): number {
  if (!isFiniteNum(v)) return fallback;
  const tau = Math.PI * 2;
  const wrapped = ((v % tau) + tau) % tau;
  return wrapped > Math.PI ? wrapped - tau : wrapped;
}

function sanitizeStr(v: unknown, fallback: string, maxLen = 64): string {
  if (typeof v !== 'string') return fallback;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

export function validateWorldMapDocument(raw: unknown): WorldMapDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return null;
  if (
    !Array.isArray(obj.houses) ||
    !Array.isArray(obj.trees) ||
    !Array.isArray(obj.poles) ||
    !Array.isArray(obj.wireLinks) ||
    !Array.isArray(obj.asphaltRoads) ||
    !Array.isArray(obj.dirtRoads) ||
    !Array.isArray(obj.sidewalks) ||
    !Array.isArray(obj.walls) ||
    !Array.isArray(obj.props) ||
    !Array.isArray(obj.terrainMods)
  ) {
    return null;
  }

  // Generous sanity caps to prevent payload abuse across expanded Bairro/Festival/Mata world
  if (
    obj.houses.length > 8000 ||
    obj.trees.length > 8000 ||
    obj.poles.length > 4000 ||
    obj.wireLinks.length > 8000 ||
    obj.asphaltRoads.length > 3000 ||
    obj.dirtRoads.length > 3000 ||
    obj.sidewalks.length > 4000 ||
    obj.walls.length > 8000 ||
    obj.props.length > 6000 ||
    obj.terrainMods.length > 3000
  ) {
    return null;
  }

  const houses: HouseSpec[] = obj.houses.map((item, idx) => {
    const h = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const roof =
      h.roofStyle === 'laje' ||
      h.roofStyle === 'brasilit' ||
      h.roofStyle === 'platibanda'
        ? h.roofStyle
        : 'colonial';
    const stories: 1 | 2 | 3 = h.stories === 3 ? 3 : h.stories === 2 ? 2 : 1;
    const styleVariant =
      h.styleVariant === 'terrea' ||
      h.styleVariant === 'sobrado' ||
      h.styleVariant === 'sobrado_varanda' ||
      h.styleVariant === 'geminada' ||
      h.styleVariant === 'puxadinho' ||
      h.styleVariant === 'vila' ||
      h.styleVariant === 'casarao' ||
      h.styleVariant === 'comercio' ||
      h.styleVariant === 'mercadinho' ||
      h.styleVariant === 'bar' ||
      h.styleVariant === 'galpao' ||
      h.styleVariant === 'favela' ||
      h.styleVariant === 'favela_mista' ||
      h.styleVariant === 'favela_sobrado'
        ? h.styleVariant
        : undefined;
    const ladderSide =
      h.ladderSide === 'front' ||
      h.ladderSide === 'back' ||
      h.ladderSide === 'left' ||
      h.ladderSide === 'right'
        ? h.ladderSide
        : undefined;
    return {
      id: sanitizeStr(h.id, `house-${idx}`),
      x: clampNum(h.x, -1200, 4800, 0),
      z: clampNum(h.z, -1400, 4200, 0),
      baseY: clampNum(h.baseY, -50, 300, 0),
      width: clampNum(h.width, 2.5, 40, 8),
      depth: clampNum(h.depth, 2.5, 40, 8),
      height: clampNum(h.height, 2.2, 10, 3.5),
      rotationY: normalizeRotY(h.rotationY, 0),
      wallColor: sanitizeStr(h.wallColor, '#f2ece1', 16),
      trimColor: sanitizeStr(h.trimColor, '#f7f4ec', 16),
      accentColor: sanitizeStr(h.accentColor, '#1f4e79', 16),
      roofStyle: roof,
      stories,
      hasWaterTank: Boolean(h.hasWaterTank),
      hasAwning: Boolean(h.hasAwning),
      isShop: Boolean(h.isShop),
      hasBalcony: Boolean(h.hasBalcony),
      isBrickExposed: Boolean(h.isBrickExposed),
      isWalkableLaje: Boolean(h.isWalkableLaje),
      hasLadder: Boolean(h.hasLadder),
      ladderSide,
      styleVariant,
      hasGarage: Boolean(h.hasGarage),
      hasVeranda: Boolean(h.hasVeranda),
      hasClothesline: Boolean(h.hasClothesline),
      hasAntenna: Boolean(h.hasAntenna),
      region:
        h.region === 'favela' ||
        h.region === 'valley' ||
        h.region === 'bairro' ||
        h.region === 'road' ||
        h.region === 'festival' ||
        h.region === 'mata' ||
        h.region === 'pipao' ||
        h.region === 'morros'
          ? h.region
          : undefined,
    };
  });

  const trees: TreeSpec[] = obj.trees.map((item, idx) => {
    const t = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const kind = t.kind === 'palm' || t.kind === 'ipe' ? t.kind : 'mango';
    return {
      id: sanitizeStr(t.id, `tree-${idx}`),
      x: clampNum(t.x, -1200, 4800, 0),
      z: clampNum(t.z, -1400, 4200, 0),
      kind,
      scale: clampNum(t.scale, 0.4, 3.0, 1.0),
      rotationY: normalizeRotY(t.rotationY, 0),
      baseY: isFiniteNum(t.baseY) ? clampNum(t.baseY, -50, 300, 0) : undefined,
    };
  });

  const poles: PoleSpec[] = obj.poles.map((item, idx) => {
    const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      id: sanitizeStr(p.id, `pole-${idx}`),
      x: clampNum(p.x, -1200, 4800, 0),
      z: clampNum(p.z, -1400, 4200, 0),
      rotationY: normalizeRotY(p.rotationY, 0),
      hasTransformer: Boolean(p.hasTransformer),
      baseY: isFiniteNum(p.baseY) ? clampNum(p.baseY, -50, 300, 0) : undefined,
    };
  });

  const wireLinks: WireLinkSpec[] = obj.wireLinks.map((item, idx) => {
    const w = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      id: sanitizeStr(w.id, `wire-${idx}`),
      fromPoleId: sanitizeStr(w.fromPoleId, ''),
      toPoleId: sanitizeStr(w.toPoleId, ''),
    };
  });

  const sanitizeRoad = (
    item: unknown,
    idx: number,
    defaultKind: RoadSegmentSpec['kind'],
  ): RoadSegmentSpec => {
    const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const kind =
      r.kind === 'asphalt' ||
      r.kind === 'dirt' ||
      r.kind === 'sidewalk' ||
      r.kind === 'alley'
        ? r.kind
        : defaultKind;
    return {
      id: sanitizeStr(r.id, `${defaultKind}-${idx}`),
      name: typeof r.name === 'string' ? sanitizeStr(r.name, '', 48) : undefined,
      kind,
      x: clampNum(r.x, -1200, 4800, 0),
      z: clampNum(r.z, -1400, 4200, 0),
      width: clampNum(r.width, 1.0, 200, 7),
      length: clampNum(r.length, 1.0, 1200, 20),
      rotationY: normalizeRotY(r.rotationY, 0),
      baseY: isFiniteNum(r.baseY) ? clampNum(r.baseY, -50, 300, 0) : undefined,
      followTerrain: Boolean(r.followTerrain),
    };
  };

  const asphaltRoads = obj.asphaltRoads.map((r, i) => sanitizeRoad(r, i, 'asphalt'));
  const dirtRoads = obj.dirtRoads.map((r, i) => sanitizeRoad(r, i, 'dirt'));
  const sidewalks = obj.sidewalks.map((r, i) => sanitizeRoad(r, i, 'sidewalk'));

  const walls: WallSpec[] = obj.walls.map((item, idx) => {
    const w = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const style =
      w.style === 'tijolo' || w.style === 'grade' || w.style === 'madeira'
        ? w.style
        : 'alvenaria';
    return {
      id: sanitizeStr(w.id, `wall-${idx}`),
      x: clampNum(w.x, -1200, 4800, 0),
      z: clampNum(w.z, -1400, 4200, 0),
      baseY: isFiniteNum(w.baseY) ? clampNum(w.baseY, -50, 300, 0) : undefined,
      length: clampNum(w.length, 1.0, 120, 8),
      height: clampNum(w.height, 0.5, 6, 1.9),
      thickness: clampNum(w.thickness, 0.12, 1.5, 0.28),
      rotationY: normalizeRotY(w.rotationY, 0),
      style,
      color: sanitizeStr(w.color, '#dfd6c5', 16),
      hasGate: Boolean(w.hasGate),
    };
  });

  const VALID_PROP_KINDS = new Set<WorldPropSpec['kind']>([
    'bench',
    'soccer_goal',
    'soccer_field',
    'bus_stop',
    'trash_bin',
    'crate_stack',
    'rock',
    'water_tower',
    'kite_stall',
    'support_tent',
    'festival_flags',
    'festival_banner',
    'festival_balloons',
    'festival_sign',
    'decorative_drums',
    'speaker_stack',
    'festival_table_chairs',
    'festival_gazebo',
    'festival_barrier',
    'decorative_lights',
    'festival_spotlight',
  ]);

  const props: WorldPropSpec[] = obj.props.map((item, idx) => {
    const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawKind = typeof p.kind === 'string' ? (p.kind as WorldPropSpec['kind']) : 'bench';
    const kind: WorldPropSpec['kind'] = VALID_PROP_KINDS.has(rawKind) ? rawKind : 'bench';
    return {
      id: sanitizeStr(p.id, `prop-${idx}`),
      kind,
      x: clampNum(p.x, -1200, 4800, 0),
      z: clampNum(p.z, -1400, 4200, 0),
      baseY: isFiniteNum(p.baseY) ? clampNum(p.baseY, -50, 300, 0) : undefined,
      rotationY: normalizeRotY(p.rotationY, 0),
      scale: clampNum(p.scale, 0.3, 4.0, 1.0),
      color: typeof p.color === 'string' ? sanitizeStr(p.color, '#8b5a34', 16) : undefined,
      width: isFiniteNum(p.width) ? clampNum(p.width, 1, 100, 20) : undefined,
      length: isFiniteNum(p.length) ? clampNum(p.length, 1, 120, 30) : undefined,
    };
  });

  const terrainMods: TerrainModSpec[] = obj.terrainMods.map((item, idx) => {
    const m = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const kind =
      m.kind === 'mountain' ||
      m.kind === 'hill' ||
      m.kind === 'raise' ||
      m.kind === 'lower' ||
      m.kind === 'flatten'
        ? m.kind
        : 'hill';
    return {
      id: sanitizeStr(m.id, `tmod-${idx}`),
      kind,
      x: clampNum(m.x, -1200, 4800, 0),
      z: clampNum(m.z, -1400, 4200, 0),
      radius: clampNum(m.radius, 2, 240, 24),
      heightDelta: clampNum(m.heightDelta, -120, 220, 8),
      targetY: isFiniteNum(m.targetY) ? clampNum(m.targetY, -50, 300, 0) : undefined,
      falloff: m.falloff === 'ridge' ? 'ridge' : 'smooth',
      seed: isFiniteNum(m.seed) ? m.seed : 17,
    };
  });

  const rawBots = Array.isArray(obj.bots) ? obj.bots : [];
  const rawXepeiros = Array.isArray(obj.xepeiros) ? obj.xepeiros : [];
  const rawCollectorBots = Array.isArray(obj.collectorBots) ? obj.collectorBots : [];
  if (rawBots.length > 500 || rawXepeiros.length > 500 || rawCollectorBots.length > 64) {
    return null;
  }

  const bots: BotPlacementSpec[] = rawBots.map((item, idx) => {
    const b = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const modelId =
      b.modelId === 'raia' ||
      b.modelId === 'raia_veloster' ||
      b.modelId === 'peixinho' ||
      b.modelId === 'flechinha' ||
      b.modelId === 'tradicional'
        ? b.modelId
        : 'tradicional';
    const validRodFinish: RodFinishId | undefined =
      b.fixedRodFinish === 'bambu_natural' ||
      b.fixedRodFinish === 'bambu_tostado' ||
      b.fixedRodFinish === 'fibra_preta' ||
      b.fixedRodFinish === 'fibra_branca' ||
      b.fixedRodFinish === 'fibra_colorida' ||
      b.fixedRodFinish === 'envernizada'
        ? b.fixedRodFinish
        : undefined;
    const rawCustom =
      b.customization && typeof b.customization === 'object'
        ? cloneCustomization(b.customization as Parameters<typeof cloneCustomization>[0])
        : undefined;
    const personality: BotPersonality | undefined =
      b.personality === 'agressivo' ||
      b.personality === 'defensivo' ||
      b.personality === 'habilidoso' ||
      b.personality === 'iniciante' ||
      b.personality === 'estrategico' ||
      b.personality === 'oportunista'
        ? b.personality
        : undefined;
    const combatIntensity: BotCombatIntensity | undefined =
      b.combatIntensity === 'normal' ||
      b.combatIntensity === 'intenso' ||
      b.combatIntensity === 'extremo'
        ? b.combatIntensity
        : undefined;
    return {
      id: sanitizeStr(b.id, `bot-${idx}`),
      name: sanitizeStr(b.name, `Pipeiro ${idx + 1}`, 32),
      presetKey: sanitizeStr(b.presetKey, 'juninho', 32),
      personality,
      ...(combatIntensity ? { combatIntensity } : {}),
      x: clampNum(b.x, -1200, 4800, 0),
      z: clampNum(b.z, -1400, 4200, 0),
      baseY: isFiniteNum(b.baseY) ? clampNum(b.baseY, -50, 300, 0) : undefined,
      rotationY: normalizeRotY(b.rotationY, 0),
      shirtHex: sanitizeStr(b.shirtHex, '#f59e0b', 16),
      shortsHex: sanitizeStr(b.shortsHex, '#1e293b', 16),
      capHex: sanitizeStr(b.capHex, '#dc2626', 16),
      skinHex: sanitizeStr(b.skinHex, '#c68b5e', 16),
      modelId,
      kiteName: sanitizeStr(b.kiteName, 'Pipa Clássica', 40),
      targetLineLength: isFiniteNum(b.targetLineLength)
        ? clampNum(b.targetLineLength, 20, 500, 110)
        : undefined,
      carretilhaVariantId:
        typeof b.carretilhaVariantId === 'string'
          ? sanitizeStr(b.carretilhaVariantId, 'madeira-ouro', 32)
          : undefined,
      randomModel: typeof b.randomModel === 'boolean' ? b.randomModel : undefined,
      randomCustomization:
        typeof b.randomCustomization === 'boolean' ? b.randomCustomization : undefined,
      randomRods: typeof b.randomRods === 'boolean' ? b.randomRods : undefined,
      randomPattern: typeof b.randomPattern === 'boolean' ? b.randomPattern : undefined,
      randomColors: typeof b.randomColors === 'boolean' ? b.randomColors : undefined,
      randomRabiola: typeof b.randomRabiola === 'boolean' ? b.randomRabiola : undefined,
      fixedPatternId:
        typeof b.fixedPatternId === 'string'
          ? sanitizeStr(b.fixedPatternId, 'corte_diamante', 40)
          : undefined,
      fixedPaletteId:
        typeof b.fixedPaletteId === 'string'
          ? sanitizeStr(b.fixedPaletteId, 'ouro_roxo', 40)
          : undefined,
      fixedRodFinish: validRodFinish,
      fixedRabiolaMeters: isFiniteNum(b.fixedRabiolaMeters)
        ? clampNum(b.fixedRabiolaMeters, 0, 90, 8)
        : undefined,
      kiteScale: isFiniteNum(b.kiteScale) ? clampNum(b.kiteScale, 1.8, 3.2, 2.2) : undefined,
      lineId: typeof b.lineId === 'string' ? sanitizeStr(b.lineId, 'linha-krypton-x', 40) : undefined,
      rabiolaPalette: Array.isArray(b.rabiolaPalette)
        ? b.rabiolaPalette
            .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
            .slice(0, 6)
            .map((c) => sanitizeStr(c, '#16a34a', 16))
        : undefined,
      customization: rawCustom,
    };
  });

  const xepeiros: XepeiroPlacementSpec[] = rawXepeiros.map((item, idx) => {
    const xep = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const role =
      xep.role === 'xepeiro' || xep.role === 'empinar' || xep.role === 'hibrido'
        ? xep.role
        : undefined;
    const modelId =
      xep.modelId === 'raia' ||
      xep.modelId === 'raia_veloster' ||
      xep.modelId === 'peixinho' ||
      xep.modelId === 'flechinha' ||
      xep.modelId === 'tradicional'
        ? xep.modelId
        : undefined;
    return {
      id: sanitizeStr(xep.id, `xepeiro-${idx}`),
      name: sanitizeStr(xep.name, `Xepeiro ${idx + 1}`, 32),
      presetKey: sanitizeStr(xep.presetKey, 'xepeiro_pe_1', 32),
      transport: xep.transport === 'bike' ? 'bike' : 'foot',
      role,
      x: clampNum(xep.x, -1200, 4800, 0),
      z: clampNum(xep.z, -1400, 4200, 0),
      baseY: isFiniteNum(xep.baseY) ? clampNum(xep.baseY, -50, 300, 0) : undefined,
      rotationY: normalizeRotY(xep.rotationY, 0),
      shirtHex: sanitizeStr(xep.shirtHex, '#ef4444', 16),
      shortsHex: sanitizeStr(xep.shortsHex, '#0f172a', 16),
      capHex: sanitizeStr(xep.capHex, '#f8fafc', 16),
      skinHex: sanitizeStr(xep.skinHex, '#c68b59', 16),
      bikeColor:
        typeof xep.bikeColor === 'string' ? sanitizeStr(xep.bikeColor, '#2563eb', 16) : undefined,
      bikeAccent:
        typeof xep.bikeAccent === 'string' ? sanitizeStr(xep.bikeAccent, '#facc15', 16) : undefined,
      modelId,
      targetLineLength: isFiniteNum(xep.targetLineLength)
        ? clampNum(xep.targetLineLength, 20, 500, 85)
        : undefined,
      carretilhaVariantId:
        typeof xep.carretilhaVariantId === 'string'
          ? sanitizeStr(xep.carretilhaVariantId, 'metal-azul', 32)
          : undefined,
    };
  });

  const collectorBots: CollectorBotPlacementSpec[] = rawCollectorBots.map((item, idx) => {
    const cb = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const vehicleKind: CollectorVehicleKind =
      cb.vehicleKind === 'hatch' ||
      cb.vehicleKind === 'sedan' ||
      cb.vehicleKind === 'van' ||
      cb.vehicleKind === 'gol_g2'
        ? cb.vehicleKind
        : 'gol_g2';
    return {
      id: sanitizeStr(cb.id, `collector-bot-${idx}`),
      name: sanitizeStr(cb.name, `Coletor ${idx + 1}`, 36),
      presetKey: sanitizeStr(cb.presetKey, 'coletor_pipao_gol', 32),
      x: clampNum(cb.x, -1200, 4800, 1300),
      z: clampNum(cb.z, -1400, 4200, 1950),
      baseY: isFiniteNum(cb.baseY) ? clampNum(cb.baseY, -50, 300, 0) : undefined,
      rotationY: normalizeRotY(cb.rotationY, 0),
      vehicleKind,
      vehicleColorHex: sanitizeStr(cb.vehicleColorHex, '#c4c9ce', 16),
      shirtHex: sanitizeStr(cb.shirtHex, '#f59e0b', 16),
      shortsHex: sanitizeStr(cb.shortsHex, '#1e293b', 16),
      capHex: sanitizeStr(cb.capHex, '#0284c7', 16),
      skinHex: sanitizeStr(cb.skinHex, '#b87d52', 16),
      marimbaSpecId:
        typeof cb.marimbaSpecId === 'string'
          ? sanitizeStr(cb.marimbaSpecId, 'marimba-carretel-reforcado', 40)
          : undefined,
      marimbaColorId:
        typeof cb.marimbaColorId === 'string'
          ? sanitizeStr(cb.marimbaColorId, 'verde', 24)
          : undefined,
    };
  });

  const botCombatIntensity: BotCombatIntensity | undefined =
    obj.botCombatIntensity === 'normal' ||
    obj.botCombatIntensity === 'intenso' ||
    obj.botCombatIntensity === 'extremo'
      ? obj.botCombatIntensity
      : undefined;

  const rawDecorativeKites = Array.isArray(obj.decorativeKites) ? obj.decorativeKites : [];
  const decorativeKites: DecorativeSnaggedKiteSpec[] = rawDecorativeKites
    .map((item, idx): DecorativeSnaggedKiteSpec | null => {
      if (!item || typeof item !== 'object') return null;
      const dk = item as Record<string, unknown>;
      if (!dk.customization || typeof dk.customization !== 'object') return null;
      const host: DecorativeKiteHost =
        dk.host === 'pole' || dk.host === 'tree' || dk.host === 'wire' ? dk.host : 'wire';
      const silkStyle: DecorativeKiteSilkStyle =
        dk.silkStyle === 'lisa' || dk.silkStyle === 'listrada' || dk.silkStyle === 'estampada'
          ? dk.silkStyle
          : 'lisa';
      const modelId: KiteModelId =
        dk.modelId === 'raia' ||
        dk.modelId === 'raia_veloster' ||
        dk.modelId === 'peixinho' ||
        dk.modelId === 'flechinha' ||
        dk.modelId === 'tradicional'
          ? dk.modelId
          : 'tradicional';
      const customization = cloneCustomization(dk.customization as Parameters<typeof cloneCustomization>[0]);
      customization.modelId = modelId;
      return {
        id: sanitizeStr(dk.id, `dkite-${idx}`, 64),
        host,
        hostId: typeof dk.hostId === 'string' ? sanitizeStr(dk.hostId, '', 64) || undefined : undefined,
        wireOffset: isFiniteNum(dk.wireOffset) ? clampNum(dk.wireOffset, -2, 2, 0.58) : undefined,
        wireT: isFiniteNum(dk.wireT) ? clampNum(dk.wireT, 0.05, 0.95, 0.5) : undefined,
        localOffsetX: isFiniteNum(dk.localOffsetX) ? clampNum(dk.localOffsetX, -12, 12, 0) : undefined,
        localOffsetY: isFiniteNum(dk.localOffsetY) ? clampNum(dk.localOffsetY, -12, 16, 0) : undefined,
        localOffsetZ: isFiniteNum(dk.localOffsetZ) ? clampNum(dk.localOffsetZ, -12, 12, 0) : undefined,
        x: clampNum(dk.x, -1200, 4800, 0),
        y: clampNum(dk.y, -50, 350, 10),
        z: clampNum(dk.z, -1400, 4200, 0),
        tangentX: isFiniteNum(dk.tangentX) ? clampNum(dk.tangentX, -2, 2, 1) : undefined,
        tangentY: isFiniteNum(dk.tangentY) ? clampNum(dk.tangentY, -2, 2, 0) : undefined,
        tangentZ: isFiniteNum(dk.tangentZ) ? clampNum(dk.tangentZ, -2, 2, 0) : undefined,
        modelId,
        silkStyle,
        customization,
        rabiolaMeters:
          modelId === 'raia' || modelId === 'raia_veloster'
            ? 0
            : clampNum(dk.rabiolaMeters, 0, 18, 0),
        rabiolaPalette: Array.isArray(dk.rabiolaPalette)
          ? dk.rabiolaPalette
              .filter((c): c is string => typeof c === 'string')
              .map((c) => sanitizeStr(c, '#ffffff', 16))
              .slice(0, 6)
          : undefined,
        secondaryWrapOffset: isFiniteNum(dk.secondaryWrapOffset)
          ? clampNum(dk.secondaryWrapOffset, -12, 12, 0)
          : undefined,
        scale: clampNum(dk.scale, 0.5, 4.0, 1.8),
        tiltAngle: clampNum(dk.tiltAngle, -Math.PI, Math.PI, 0),
        yawAngle: normalizeRotY(dk.yawAngle, 0),
        pitchAngle: clampNum(dk.pitchAngle, -Math.PI, Math.PI, 0),
        seed: isFiniteNum(dk.seed) ? Math.floor(Math.abs(dk.seed)) : idx * 31 + 7,
      };
    })
    .filter((dk): dk is DecorativeSnaggedKiteSpec => dk !== null);

  return {
    version: 1,
    savedAt: sanitizeStr(obj.savedAt, new Date().toISOString(), 40),
    ...(isFiniteNum(obj.pipaoLayoutRevision)
      ? { pipaoLayoutRevision: Math.floor(obj.pipaoLayoutRevision) }
      : {}),
    ...(isFiniteNum(obj.morrosLayoutRevision)
      ? { morrosLayoutRevision: Math.floor(obj.morrosLayoutRevision) }
      : {}),
    ...(botCombatIntensity ? { botCombatIntensity } : {}),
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
  };
}

function isLegacyPipaoProceduralTree(t: TreeSpec): boolean {
  if (
    t.id.startsWith('t-pipao-') ||
    t.id.startsWith('t-bairro-') ||
    t.id.startsWith('t-fav-') ||
    t.id.startsWith('t-cur-')
  ) {
    return true;
  }
  if (t.id.startsWith('t-road-') && t.x > 14 && t.z >= 1520 && t.z <= 1720) return true;
  return false;
}

function isLegacyPipaoProceduralDirtRoad(r: RoadSegmentSpec): boolean {
  return (
    r.id.startsWith('pipao-') ||
    r.id.startsWith('carreador-') ||
    r.id.startsWith('trilha-') ||
    r.id.startsWith('beco-trans-') ||
    r.id.startsWith('viela-subida-')
  );
}

function isLegacyPipaoProceduralWall(w: WallSpec): boolean {
  return (
    w.id.startsWith('pipao-fence-') ||
    w.id.startsWith('bw-') ||
    w.id.startsWith('fav-wall-') ||
    w.id.startsWith('wall-mirante') ||
    w.id.startsWith('wall-campinho') ||
    w.id.startsWith('wall-cb-')
  );
}

function isLegacyPipaoProceduralProp(p: WorldPropSpec): boolean {
  return (
    p.id.startsWith('prop-pipao-rock-') ||
    p.id.startsWith('prop-bairro-') ||
    p.id.startsWith('prop-favela-')
  );
}

function isLegacyUrbanProceduralHouse(h: HouseSpec): boolean {
  return (
    h.id.startsWith('bh-') ||
    h.id.startsWith('favela-h-') ||
    h.id.startsWith('favela-laje-')
  );
}

function isLegacyUrbanProceduralPole(p: PoleSpec): boolean {
  return (
    p.id.startsWith('pp-') ||
    p.id.startsWith('avp-') ||
    p.id.startsWith('bp-') ||
    p.id.startsWith('wp-') ||
    p.id.startsWith('ep-s') ||
    p.id.startsWith('ep-n') ||
    p.id.startsWith('ep-relay')
  );
}

function isLegacyUrbanProceduralWire(w: WireLinkSpec): boolean {
  return w.id.startsWith('wire-');
}

function isLegacyBairroEstradaAsphalt(r: RoadSegmentSpec): boolean {
  return (
    r.id.startsWith('bairro-ave-') ||
    r.id.startsWith('bairro-ns-') ||
    r.id.startsWith('bairro-ew-') ||
    r.id.startsWith('bairro-beco-') ||
    r.id.startsWith('estrada-seg-')
  );
}

function isLegacyBairroSidewalk(s: RoadSegmentSpec): boolean {
  return (
    s.id.startsWith('bairro-ave-sw') ||
    s.id.startsWith('bairro-ns-sw') ||
    s.id.startsWith('bairro-ew-sw')
  );
}

/**
 * Upgrades pre-fix saved maps (e.g. .data/world-map.json or older local caches)
 * so Bairro, Favela, Morro becos, Pipão Rabioludo, and Bairro->Estrada roads,
 * sidewalks, walls, poles/wires, and trees match the updated layout while preserving
 * 100% of user-placed bots, xepeiros, terrainMods, and custom editor items.
 */
export function upgradeLegacyPipaoMapEntries(
  savedDoc: WorldMapDocument,
  freshDefaultDoc: WorldMapDocument,
): WorldMapDocument {
  if (savedDoc.pipaoLayoutRevision === PIPAO_LAYOUT_REVISION) {
    return savedDoc;
  }

  const nextPoles: PoleSpec[] = [
    ...savedDoc.poles
      .filter((p) => !isLegacyUrbanProceduralPole(p))
      .map((p) => ({ ...p })),
    ...freshDefaultDoc.poles
      .filter(isLegacyUrbanProceduralPole)
      .map((p) => ({ ...p })),
  ];
  const validPoleIds = new Set(nextPoles.map((p) => p.id));

  const nextWireLinks: WireLinkSpec[] = [
    ...savedDoc.wireLinks
      .filter((w) => !isLegacyUrbanProceduralWire(w))
      .map((w) => ({ ...w })),
    ...freshDefaultDoc.wireLinks
      .filter(isLegacyUrbanProceduralWire)
      .map((w) => ({ ...w })),
  ].filter((w) => validPoleIds.has(w.fromPoleId) && validPoleIds.has(w.toPoleId));

  return {
    ...cloneWorldMapDocument(savedDoc),
    pipaoLayoutRevision: PIPAO_LAYOUT_REVISION,
    houses: [
      ...savedDoc.houses
        .filter((h) => !isLegacyUrbanProceduralHouse(h))
        .map((h) => ({ ...h })),
      ...freshDefaultDoc.houses
        .filter(isLegacyUrbanProceduralHouse)
        .map((h) => ({ ...h })),
    ],
    poles: nextPoles,
    wireLinks: nextWireLinks,
    trees: [
      ...savedDoc.trees.filter((t) => !isLegacyPipaoProceduralTree(t)).map((t) => ({ ...t })),
      ...freshDefaultDoc.trees.filter(isLegacyPipaoProceduralTree).map((t) => ({ ...t })),
    ],
    asphaltRoads: [
      ...savedDoc.asphaltRoads
        .filter((r) => !isLegacyBairroEstradaAsphalt(r))
        .map((r) => ({ ...r })),
      ...freshDefaultDoc.asphaltRoads
        .filter(isLegacyBairroEstradaAsphalt)
        .map((r) => ({ ...r })),
    ],
    sidewalks: [
      ...savedDoc.sidewalks
        .filter((s) => !isLegacyBairroSidewalk(s))
        .map((s) => ({ ...s })),
      ...freshDefaultDoc.sidewalks
        .filter(isLegacyBairroSidewalk)
        .map((s) => ({ ...s })),
    ],
    dirtRoads: [
      ...savedDoc.dirtRoads
        .filter((r) => !isLegacyPipaoProceduralDirtRoad(r))
        .map((r) => ({ ...r })),
      ...freshDefaultDoc.dirtRoads
        .filter(isLegacyPipaoProceduralDirtRoad)
        .map((r) => ({ ...r })),
    ],
    walls: [
      ...savedDoc.walls
        .filter((w) => !isLegacyPipaoProceduralWall(w))
        .map((w) => ({ ...w })),
      ...freshDefaultDoc.walls
        .filter(isLegacyPipaoProceduralWall)
        .map((w) => ({ ...w })),
    ],
    props: [
      ...savedDoc.props
        .filter((p) => !isLegacyPipaoProceduralProp(p))
        .map((p) => ({ ...p })),
      ...freshDefaultDoc.props
        .filter(isLegacyPipaoProceduralProp)
        .map((p) => ({ ...p })),
    ],
  };
}

/**
 * Seeds the Morros e Estrada de Terra map entities (trees, poles, wires, props, walls,
 * houses, decorative snagged kites) into older saved maps that predate it, without
 * overwriting any existing map or user edits once morrosLayoutRevision is set.
 */
export function ensureMorrosMapSeeded(
  savedDoc: WorldMapDocument,
  freshDefaultDoc: WorldMapDocument,
): WorldMapDocument {
  if (savedDoc.morrosLayoutRevision === MORROS_LAYOUT_REVISION) {
    return savedDoc;
  }
  const isMorrosId = (id?: string) => (id ?? '').toLowerCase().includes('morros');

  // Idempotently append any newly introduced Morros entities while preserving 100% of existing user edits
  const appendMissing = <T extends { id: string }>(
    existing: readonly T[],
    fresh: readonly T[],
    cloneFn: (item: T) => T,
  ): T[] => {
    const ids = new Set(existing.map((e) => e.id));
    const added = fresh.filter((e) => isMorrosId(e.id) && !ids.has(e.id)).map(cloneFn);
    return [...existing.map(cloneFn), ...added];
  };

  return {
    ...cloneWorldMapDocument(savedDoc),
    morrosLayoutRevision: MORROS_LAYOUT_REVISION,
    houses: appendMissing(savedDoc.houses, freshDefaultDoc.houses, (h) => ({ ...h })),
    trees: appendMissing(savedDoc.trees, freshDefaultDoc.trees, (t) => ({ ...t })),
    poles: appendMissing(savedDoc.poles, freshDefaultDoc.poles, (p) => ({ ...p })),
    wireLinks: appendMissing(savedDoc.wireLinks, freshDefaultDoc.wireLinks, (w) => ({ ...w })),
    walls: appendMissing(savedDoc.walls, freshDefaultDoc.walls, (w) => ({ ...w })),
    props: appendMissing(savedDoc.props, freshDefaultDoc.props, (p) => ({ ...p })),
    decorativeKites: appendMissing(
      savedDoc.decorativeKites ?? [],
      freshDefaultDoc.decorativeKites ?? [],
      (dk) => ({
        ...dk,
        rabiolaPalette: Array.isArray(dk.rabiolaPalette) ? [...dk.rabiolaPalette] : undefined,
        customization: cloneCustomization(dk.customization),
      }),
    ),
  };
}

export function saveWorldMapLocalCache(doc: WorldMapDocument): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(WORLD_MAP_LOCAL_CACHE_KEY, JSON.stringify(doc));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadWorldMapLocalCache(): WorldMapDocument | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(WORLD_MAP_LOCAL_CACHE_KEY);
    if (!raw) return null;
    return validateWorldMapDocument(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearWorldMapLocalCache(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(WORLD_MAP_LOCAL_CACHE_KEY);
  } catch {
    // Ignore
  }
}
