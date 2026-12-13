import assert from 'node:assert/strict';
import test from 'node:test';
import {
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
  isPlayerCarEnabledOnMap,
  mergeMapEditsIntoFullDocument,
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
