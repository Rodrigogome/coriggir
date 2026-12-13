import assert from 'node:assert/strict';
import test from 'node:test';
import { generateBotKiteBundle } from './botKiteRandomizer.ts';
import { createBotSimsFromPlacements } from './kiteBots.ts';
import { createManualHunterSims } from './kiteHunters.ts';
import { loadSavedInventory } from './kiteInventory.ts';
import {
  createBotFromPreset,
  createPropFromPreset,
  deleteEntityFromMap,
  duplicateEntityInMap,
  EDITOR_CATALOG,
  EDITOR_CATEGORIES,
  getPropBoundingDimensions,
  getPropDisplayName,
  pickEntityAtWorldPoint,
  supportsPropColorCustomization,
} from './mapEditor.ts';
import {
  filterWorldMapForMap,
  isKiteModelAllowedInMap,
  isPlayerCarEnabledOnMap,
  mergeMapEditsIntoFullDocument,
  resolveMapAllowedKiteModel,
} from './mapPartition.ts';
import type { WorldPropKind } from './types.ts';
import { buildCollidersFromWorldMap, buildDefaultWorldMap } from './worldLayout.ts';
import { validateWorldMapDocument } from './worldMapData.ts';

const NEW_FESTIVAL_AND_SHOP_KINDS: WorldPropKind[] = [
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
];

test('F10 editor exposes organized shop, festival decoration, furniture, lighting, and miscellaneous categories', () => {
  const byId = new Map(EDITOR_CATEGORIES.map((c) => [c.id, c.label]));
  assert.equal(byId.get('lojas_barracas'), 'Lojas e barracas');
  assert.equal(byId.get('decoracao_festival'), 'Decoração do Festival');
  assert.equal(byId.get('moveis_estruturas'), 'Móveis e estruturas');
  assert.equal(byId.get('iluminacao'), 'Iluminação');
  assert.equal(byId.get('outros'), 'Objetos diversos');

  // Verify Barraca Loja de Pipas lives under Lojas e barracas
  const stallItem = EDITOR_CATALOG.find(
    (item) => item.category === 'lojas_barracas' && item.presetKey === 'kite_stall',
  );
  assert.ok(stallItem, 'Barraca Loja de Pipas must exist inside Lojas e barracas');
  assert.equal(stallItem.label, 'Barraca Loja de Pipas');

  // Verify every new prop kind exists in EDITOR_CATALOG and has Portuguese display name
  for (const kind of NEW_FESTIVAL_AND_SHOP_KINDS) {
    assert.ok(
      EDITOR_CATALOG.some((item) => item.entityKind === 'prop' && item.presetKey === kind),
      `Missing catalog entry for prop kind ${kind}`,
    );
    assert.ok(getPropDisplayName(kind).length > 3);
  }
});

test('Kite stall and festival decorations support creation, movement, rotation, proportional scaling, duplication, picking, deletion, and persistence', () => {
  const doc = buildDefaultWorldMap();
  const festivalPropsStart = doc.props.length;

  // Create multiple kite stalls and all festival decorations inside Festival domain (z >= 2450)
  const stall1 = createPropFromPreset('kite_stall', -18, 2860, 18.0, 0.35);
  stall1.scale = 1.35;
  stall1.color = '#16a34a';
  const stall2 = createPropFromPreset('kite_stall', 22, 2860, 18.0, -0.35);
  doc.props.push(stall1, stall2);

  for (let i = 0; i < NEW_FESTIVAL_AND_SHOP_KINDS.length; i++) {
    const kind = NEW_FESTIVAL_AND_SHOP_KINDS[i];
    if (kind === 'kite_stall') continue;
    const pr = createPropFromPreset(kind, -40 + i * 7, 2940, 18.0, i * 0.25);
    pr.scale = 0.75 + (i % 4) * 0.25;
    doc.props.push(pr);
  }

  assert.equal(doc.props.length, festivalPropsStart + NEW_FESTIVAL_AND_SHOP_KINDS.length + 1);
  assert.equal(supportsPropColorCustomization('kite_stall'), true);

  // Pick along edge of rotated wide banner / kite_stall
  const dims = getPropBoundingDimensions(stall1);
  assert.ok(dims.width > 4.5 && dims.height > 2.5);
  const pickedStall = pickEntityAtWorldPoint(doc, -16.5, 2860.5);
  assert.deepEqual(pickedStall, { kind: 'prop', id: stall1.id });

  // Duplicate kite_stall and verify offset & preserved scale/color
  const dupSel = duplicateEntityInMap(doc, { kind: 'prop', id: stall1.id }, 6, 4);
  assert.ok(dupSel);
  const dupStall = doc.props.find((p) => p.id === dupSel!.id)!;
  assert.equal(dupStall.kind, 'kite_stall');
  assert.equal(dupStall.scale, 1.35);
  assert.equal(dupStall.color, '#16a34a');
  assert.equal(dupStall.x, stall1.x + 6);
  assert.equal(dupStall.z, stall1.z + 4);

  // Round-trip validation (persistence schema) preserves position, rotationY, scale, color, and kind
  const validated = validateWorldMapDocument(JSON.parse(JSON.stringify(doc)));
  assert.ok(validated);
  const loadedStall = validated!.props.find((p) => p.id === stall1.id);
  assert.ok(loadedStall);
  assert.equal(loadedStall!.kind, 'kite_stall');
  assert.equal(loadedStall!.x, stall1.x);
  assert.equal(loadedStall!.baseY, 18.0);
  assert.equal(loadedStall!.z, stall1.z);
  assert.equal(loadedStall!.scale, 1.35);
  assert.equal(loadedStall!.color, '#16a34a');
  assert.ok(Math.abs(loadedStall!.rotationY - 0.35) < 1e-4);

  for (const kind of NEW_FESTIVAL_AND_SHOP_KINDS) {
    assert.ok(
      validated!.props.some((p) => p.kind === kind),
      `Validated document dropped prop kind ${kind}`,
    );
  }

  // Delete duplicated stall cleanly
  assert.equal(deleteEntityFromMap(validated!, dupSel!), true);
  assert.equal(validated!.props.some((p) => p.id === dupSel!.id), false);

  // Colliders build cleanly for all new props
  const { boxColliders, cylinderColliders } = buildCollidersFromWorldMap(validated!, 'festival');
  assert.ok(boxColliders.some((c) => c.id === `col-${stall1.id}`));
  assert.ok(cylinderColliders.length > 0);
});

test('Zero new festival decorations are auto-scattered in default world map and map edits stay isolated per map', () => {
  const defaultDoc = buildDefaultWorldMap();
  const forbiddenAutoSet = new Set<WorldPropKind>(NEW_FESTIVAL_AND_SHOP_KINDS);
  assert.equal(
    defaultDoc.props.some((p) => forbiddenAutoSet.has(p.kind)),
    false,
    'Default world map must NOT auto-scatter new F10 festival decorations',
  );

  // Place Festival stall + decorations in Festival only
  const festivalOnly = filterWorldMapForMap(defaultDoc, 'festival');
  const festStall = createPropFromPreset('kite_stall', 0, 2900, 18, 0);
  const festFlags = createPropFromPreset('festival_flags', 0, 2880, 18, 0);
  festivalOnly.props.push(festStall, festFlags);

  const mergedAfterFest = mergeMapEditsIntoFullDocument(defaultDoc, festivalOnly, 'festival');

  // Bairro + Favela and Canavial must NOT receive Festival objects
  const bairroView = filterWorldMapForMap(mergedAfterFest, 'bairro_livre');
  const pipaoView = filterWorldMapForMap(mergedAfterFest, 'pipao_rabioludo');
  const festivalView = filterWorldMapForMap(mergedAfterFest, 'festival');

  assert.equal(bairroView.props.some((p) => p.id === festStall.id), false);
  assert.equal(pipaoView.props.some((p) => p.id === festStall.id), false);
  assert.equal(festivalView.props.some((p) => p.id === festStall.id), true);
  assert.equal(festivalView.props.some((p) => p.id === festFlags.id), true);

  // Place a Canavial prop even near x = 250 (within Canavial bounds) with pipao- prefix
  const pipaoEdit = filterWorldMapForMap(mergedAfterFest, 'pipao_rabioludo');
  const pipaoStall = createPropFromPreset('kite_stall', 250, 2000, 18, 0);
  pipaoStall.id = `pipao-${pipaoStall.id}`;
  pipaoEdit.props.push(pipaoStall);

  const mergedAfterPipao = mergeMapEditsIntoFullDocument(mergedAfterFest, pipaoEdit, 'pipao_rabioludo');
  assert.equal(
    filterWorldMapForMap(mergedAfterPipao, 'pipao_rabioludo').props.some((p) => p.id === pipaoStall.id),
    true,
  );
  assert.equal(
    filterWorldMapForMap(mergedAfterPipao, 'festival').props.some((p) => p.id === pipaoStall.id),
    false,
  );
  assert.equal(
    filterWorldMapForMap(mergedAfterPipao, 'bairro_livre').props.some((p) => p.id === pipaoStall.id),
    false,
  );
});

test('Drivable player car is disabled in Bairro + Favela and Festival, and kept active exclusively in Canavial de Pipão', () => {
  assert.equal(isPlayerCarEnabledOnMap('bairro_livre'), false);
  assert.equal(isPlayerCarEnabledOnMap('festival'), false);
  assert.equal(isPlayerCarEnabledOnMap('pipao_rabioludo'), true);
});

test('Canavial de Canas allows only pipa comum (tradicional) across bots, xepeiros, map filtering, and player checks while preserving Bairro & Festival', () => {
  const blockedInCanavial = ['raia', 'peixinho', 'raia_veloster', 'flechinha'] as const;
  assert.equal(isKiteModelAllowedInMap('tradicional', 'pipao_rabioludo'), true);
  assert.equal(resolveMapAllowedKiteModel('raia', 'pipao_rabioludo'), 'tradicional');
  for (const blocked of blockedInCanavial) {
    assert.equal(isKiteModelAllowedInMap(blocked, 'pipao_rabioludo'), false);
    assert.equal(isKiteModelAllowedInMap(blocked, 'bairro_livre'), true);
    assert.equal(isKiteModelAllowedInMap(blocked, 'festival'), true);
  }

  // Bot randomization & placement in Canavial always resolve to tradicional even when non-common or randomModel=true
  for (const blocked of blockedInCanavial) {
    const bundle = generateBotKiteBundle({
      mapId: 'pipao_rabioludo',
      spec: {
        modelId: blocked,
        randomModel: true,
        x: 900,
        z: 1950,
      },
    });
    assert.equal(bundle.modelId, 'tradicional');
    assert.equal(bundle.customization.modelId, 'tradicional');

    const botPlacement = createBotFromPreset('aleatorio', 920, 1960, 0);
    botPlacement.id = `pipao-test-bot-${blocked}`;
    botPlacement.modelId = blocked;
    botPlacement.randomModel = true;
    const [sim] = createBotSimsFromPlacements([botPlacement]);
    assert.equal(sim.modelId, 'tradicional');
    assert.equal(sim.customization.modelId, 'tradicional');
  }

  // Manual xepeiro in Canavial also forces tradicional
  const [canavialHunter] = createManualHunterSims([
    {
      id: 'pipao-xep-1',
      name: 'XepCanavial',
      presetKey: 'manual_hibrido',
      transport: 'foot',
      role: 'empinar',
      x: 940,
      z: 1940,
      rotationY: 0,
      shirtHex: '#ef4444',
      shortsHex: '#0f172a',
      capHex: '#ffffff',
      skinHex: '#c68b59',
      modelId: 'raia_veloster',
    },
  ]);
  assert.equal(canavialHunter.kiteSim?.modelId, 'tradicional');

  // Bairro + Favela hunter keeps requested non-common model
  const [bairroHunter] = createManualHunterSims([
    {
      id: 'bairro-xep-1',
      name: 'XepBairro',
      presetKey: 'manual_hibrido',
      transport: 'foot',
      role: 'empinar',
      x: 10,
      z: 60,
      rotationY: 0,
      shirtHex: '#ef4444',
      shortsHex: '#0f172a',
      capHex: '#ffffff',
      skinHex: '#c68b59',
      modelId: 'raia_veloster',
    },
  ]);
  assert.equal(bairroHunter.kiteSim?.modelId, 'raia_veloster');

  // filterWorldMapForMap normalizes Canavial bots/xepeiros without altering Bairro or Festival
  const doc = buildDefaultWorldMap();
  const cBot = createBotFromPreset('pipao_latao', 960, 1980, 0);
  cBot.id = 'pipao-dirty-bot';
  cBot.modelId = 'peixinho';
  cBot.randomModel = true;
  const fBot = createBotFromPreset('aleatorio', 0, 2900, 0);
  fBot.id = 'fest-peixinho-bot';
  fBot.modelId = 'peixinho';
  fBot.randomModel = false;
  doc.bots = [...(doc.bots ?? []), cBot, fBot];

  const canavialFiltered = filterWorldMapForMap(doc, 'pipao_rabioludo');
  const filteredCBot = canavialFiltered.bots?.find((b) => b.id === 'pipao-dirty-bot');
  assert.ok(filteredCBot);
  assert.equal(filteredCBot.modelId, 'tradicional');
  assert.equal(filteredCBot.randomModel, false);

  const festivalFiltered = filterWorldMapForMap(doc, 'festival');
  const filteredFBot = festivalFiltered.bots?.find((b) => b.id === 'fest-peixinho-bot');
  assert.ok(filteredFBot);
  assert.equal(filteredFBot.modelId, 'peixinho');
});

test('Legacy raia_azul entries in saved maps and inventory are safely sanitized without errors', () => {
  const doc = buildDefaultWorldMap();
  const legacyRaw = JSON.parse(JSON.stringify(doc)) as Record<string, unknown> & {
    bots: Array<Record<string, unknown>>;
    xepeiros: Array<Record<string, unknown>>;
  };
  legacyRaw.bots.push({
    id: 'legacy-azul-bot',
    name: 'LegacyAzul',
    presetKey: 'aleatorio',
    x: 0,
    z: 2900,
    rotationY: 0,
    shirtHex: '#2563eb',
    shortsHex: '#111827',
    capHex: '#ffffff',
    skinHex: '#c68b59',
    modelId: 'raia_azul',
    kiteName: 'Raia Azul',
  });
  legacyRaw.xepeiros.push({
    id: 'legacy-azul-xep',
    name: 'LegacyXep',
    presetKey: 'manual_hibrido',
    transport: 'foot',
    role: 'empinar',
    x: 12,
    z: 2910,
    rotationY: 0,
    shirtHex: '#2563eb',
    shortsHex: '#111827',
    capHex: '#ffffff',
    skinHex: '#c68b59',
    modelId: 'raia_azul',
  });

  const validated = validateWorldMapDocument(legacyRaw);
  assert.ok(validated);
  const migratedBot = validated.bots?.find((b) => b.id === 'legacy-azul-bot');
  const migratedXep = validated.xepeiros?.find((x) => x.id === 'legacy-azul-xep');
  assert.ok(migratedBot && migratedBot.modelId !== ('raia_azul' as string));
  assert.ok(migratedXep && migratedXep.modelId !== ('raia_azul' as string));

  // Legacy localStorage inventory containing raia_azul drops it cleanly without throwing
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const mockStore = new Map<string, string>([
    [
      'rei_da_pipa_inventory_v2',
      JSON.stringify({
        coins: 200,
        kites: [
          { instanceId: 'old-azul', modelId: 'raia_azul', name: 'Raia Azul', extraRabiolaMeters: 0 },
          { instanceId: 'ok-peixinho', modelId: 'peixinho', name: 'Peixinho', extraRabiolaMeters: 0 },
        ],
        equippedKiteInstanceId: 'old-azul',
      }),
    ],
  ]);
  (globalThis as { localStorage?: Storage }).localStorage = {
    getItem: (k: string) => mockStore.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mockStore.set(k, v);
    },
    removeItem: (k: string) => {
      mockStore.delete(k);
    },
    clear: () => mockStore.clear(),
    key: () => null,
    length: mockStore.size,
  };
  try {
    const inv = loadSavedInventory();
    assert.equal(inv.kites.some((k) => (k.modelId as string) === 'raia_azul'), false);
    assert.equal(inv.kites.some((k) => k.instanceId === 'ok-peixinho'), true);
    assert.equal(inv.equippedKiteInstanceId, null);
  } finally {
    if (prevStorage) {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
});
