import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { SharedBuilderResources } from './builders';
import {
  buildFestivalOrShopPropGroup,
  type FestivalPropBuildContext,
} from './festivalPropsBuilder';
import { KITE_CATALOG, SHOP_CATALOG_ORDER } from './kiteInventory';
import { LINE_SHOP_ORDER, LINE_TYPE_CATALOG } from './kiteLineTypes';
import {
  buildKiteShopBuilding,
  findNearestKiteStall,
  getShopColliders,
  isNearKiteStall,
  isNearShopCounter,
  KITE_SHOP_BOUNDS,
  KITE_SHOP_COUNTER,
} from './kiteShopWorld';
import { CARRETILHA_SHOP_CATALOG, SEDA_CATALOG } from './shopCatalog';
import {
  buildShopExpositionPlan,
  buildStallExpositionPlan,
  resolveShopDisplayCatalog,
  type ShopDisplayCatalogSource,
} from './shopExposition';

function createMockSharedResources(): SharedBuilderResources {
  const dummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  dummyTex.anisotropy = 1;
  dummyTex.needsUpdate = true;

  const textures = new Proxy(
    {
      asphaltMap: dummyTex,
      concreteNormal: dummyTex,
      concreteRoughness: dummyTex,
      plasterMap: dummyTex,
      plasterNormal: dummyTex,
      plasterRoughness: dummyTex,
      woodMap: dummyTex,
      woodNormal: dummyTex,
      metalDoorNormal: dummyTex,
      metalDoorRoughness: dummyTex,
      shopSignMap: dummyTex,
    },
    {
      get(target, prop) {
        if (prop in target) {
          return target[prop as keyof typeof target];
        }
        return dummyTex;
      },
    },
  ) as unknown as SharedBuilderResources['textures'];

  const mat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const tankBodyGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);

  return {
    textures,
    concreteMat: mat,
    darkSteelMat: mat,
    whiteSteelMat: mat,
    ceramicMat: mat,
    lampBulbMat: mat,
    waterTankBlueMat: mat,
    clayTileMat: mat,
    brasilitMat: mat,
    brickWallMat: mat,
    glassWindowMat: mat,
    woodBenchMat: mat,
    ladderWoodMat: mat,
    barkMat: mat,
    palmTrunkMat: mat,
    foliageDetailMap: dummyTex as unknown as THREE.CanvasTexture,
    foliageBumpMap: dummyTex as unknown as THREE.CanvasTexture,
    contactShadowGeo: new THREE.PlaneGeometry(1, 1),
    contactShadowMat: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    wallMats: new Map(),
    accentMats: new Map(),
    unitBoxGeo,
    gableGeo: unitBoxGeo,
    poleGeo: new THREE.CylinderGeometry(0.1, 0.1, 1, 6),
    tankBodyGeo: tankBodyGeo as unknown as THREE.LatheGeometry,
    dispose: () => {
      dummyTex.dispose();
      mat.dispose();
      unitBoxGeo.dispose();
      tankBodyGeo.dispose();
    },
  };
}

test('resolveShopDisplayCatalog and buildShopExpositionPlan strictly expose real catalog items', () => {
  const resolved = resolveShopDisplayCatalog();
  assert.equal(resolved.kites.length, SHOP_CATALOG_ORDER.length);
  assert.equal(resolved.sedas.length, SEDA_CATALOG.length);
  assert.equal(resolved.carretilhas.length, CARRETILHA_SHOP_CATALOG.length);
  assert.equal(resolved.lines.length, LINE_SHOP_ORDER.length);

  const plan = buildShopExpositionPlan(resolved);

  // All official catalog kite models appear on the South Middle display rack
  const displayedBaseModels = plan.southKitesMiddle.map((k) => k.modelId);
  for (const modelId of SHOP_CATALOG_ORDER) {
    assert.ok(
      displayedBaseModels.includes(modelId),
      `Expected base kite model ${modelId} to be displayed in the shop`,
    );
  }

  // Real sedas from SEDA_CATALOG are applied across kites
  const validSedaIds = new Set(SEDA_CATALOG.map((s) => s.id));
  const allSedaIdsUsed = [
    ...plan.northWallKites,
    ...plan.southKitesTop,
    ...plan.southWallKites,
    ...plan.backWallKites,
    ...plan.ceilingKites,
  ]
    .map((k) => k.sedaSpec?.id)
    .filter((id): id is string => Boolean(id));
  assert.ok(allSedaIdsUsed.length >= 12, 'Expected diverse real sedas applied to displayed kites');
  for (const sedaId of allSedaIdsUsed) {
    assert.ok(validSedaIds.has(sedaId), `Unexpected seda ID ${sedaId} not in SEDA_CATALOG`);
  }

  // Real carretilhas span classic, tournament, and giant 12-hole tiers from CARRETILHA_SHOP_CATALOG
  const validCarretilhaIds = new Set(CARRETILHA_SHOP_CATALOG.map((c) => c.id));
  const displayedCarretilhas = [
    ...plan.counterCarretilhas,
    ...plan.northCarretilhasBottom,
    ...plan.northCarretilhasTop,
    ...plan.southCarretilhasBottom,
    ...plan.backCarretilhasMiddle,
  ];
  assert.ok(displayedCarretilhas.length >= 20);
  for (const car of displayedCarretilhas) {
    assert.ok(validCarretilhaIds.has(car.spec.id));
    assert.equal(car.spec.variantId, car.variant.id);
  }
  const hasOversized = displayedCarretilhas.some(
    (c) => (c.variant.wheelRadiusScale ?? 1.0) > 1.4,
  );
  const hasClassic = displayedCarretilhas.some(
    (c) => (c.variant.wheelRadiusScale ?? 1.0) <= 1.05,
  );
  assert.ok(hasOversized && hasClassic, 'Expected both classic and giant catalog carretilhas');

  // All 15 real lines appear on the North Middle shelf
  assert.deepEqual(
    plan.northLinesMiddle.map((l) => l.id),
    LINE_SHOP_ORDER,
  );
});

test('Shop and stall expositions dynamically drop items removed or marked unavailable in the catalog', () => {
  const filteredSource: ShopDisplayCatalogSource = {
    kiteOrder: ['peixinho', 'raia_veloster'],
    kiteCatalog: {
      peixinho: KITE_CATALOG.peixinho,
      raia_veloster: { ...KITE_CATALOG.raia_veloster, available: false },
    },
    sedas: SEDA_CATALOG.slice(0, 2).map((s, idx) =>
      idx === 1 ? { ...s, inStock: false } : s,
    ),
    carretilhas: CARRETILHA_SHOP_CATALOG.slice(0, 3).map((c, idx) =>
      idx === 1 ? { ...c, available: false } : c,
    ),
    lineOrder: ['linha-krypton-x', 'linha-chilena-premium'],
    lineCatalog: {
      'linha-krypton-x': LINE_TYPE_CATALOG['linha-krypton-x'],
      'linha-chilena-premium': {
        ...LINE_TYPE_CATALOG['linha-chilena-premium'],
        inStock: false,
      },
    },
  };

  const resolved = resolveShopDisplayCatalog(filteredSource);
  assert.deepEqual(
    resolved.kites.map((k) => k.modelId),
    ['peixinho'],
  );
  assert.deepEqual(
    resolved.sedas.map((s) => s.id),
    [SEDA_CATALOG[0].id],
  );
  assert.deepEqual(
    resolved.carretilhas.map((c) => c.spec.id),
    [CARRETILHA_SHOP_CATALOG[0].id, CARRETILHA_SHOP_CATALOG[2].id],
  );
  assert.deepEqual(
    resolved.lines.map((l) => l.id),
    ['linha-krypton-x'],
  );

  const plan = buildShopExpositionPlan(resolved);
  const allDisplayedKites = [
    ...plan.counterKites,
    ...plan.southKitesMiddle,
    ...plan.southKitesTop,
    ...plan.northWallKites,
    ...plan.southWallKites,
    ...plan.backWallKites,
    ...plan.ceilingKites,
  ];
  for (const k of allDisplayedKites) {
    assert.equal(k.modelId, 'peixinho');
    if (k.sedaSpec) {
      assert.equal(k.sedaSpec.id, SEDA_CATALOG[0].id);
    }
  }

  const allDisplayedCars = [
    ...plan.counterCarretilhas,
    ...plan.northCarretilhasBottom,
    ...plan.northCarretilhasTop,
    ...plan.southCarretilhasBottom,
    ...plan.backCarretilhasMiddle,
  ];
  for (const c of allDisplayedCars) {
    assert.notEqual(c.spec.id, CARRETILHA_SHOP_CATALOG[1].id);
  }

  const stallPlan = buildStallExpositionPlan(resolved);
  assert.ok(stallPlan.frontHangingKites.every((k) => k.modelId === 'peixinho'));
  assert.deepEqual(
    stallPlan.counterLines.map((l) => l.id),
    ['linha-krypton-x'],
  );
});

test('buildKiteShopBuilding renders real 3D catalog models, respects updates, and preserves colliders', () => {
  const res = createMockSharedResources();
  const built = buildKiteShopBuilding(res, false);

  const exposedKiteModels = new Set<string>();
  const exposedSedaIds = new Set<string>();
  const exposedCarretilhaIds = new Set<string>();
  const exposedLineIds = new Set<string>();
  let hasHollowDrum = false;
  let hasSilkSurface = false;

  built.group.traverse((obj) => {
    if (obj.name === 'carretilha_hollow_drum') hasHollowDrum = true;
    if (obj.name === 'kite_silk_surface') hasSilkSurface = true;
    if (obj.userData?.catalogKind === 'kite') {
      exposedKiteModels.add(obj.userData.modelId);
      if (obj.userData.sedaId) exposedSedaIds.add(obj.userData.sedaId);
    } else if (obj.userData?.catalogKind === 'carretilha') {
      exposedCarretilhaIds.add(obj.userData.carretilhaId);
    } else if (obj.userData?.catalogKind === 'linha') {
      exposedLineIds.add(obj.userData.lineId);
    }
  });

  assert.ok(hasHollowDrum, 'Expected real buildCustomCarretilha hollow drums inside shop');
  assert.ok(hasSilkSurface, 'Expected real buildBrazilianKite silk surfaces inside shop');
  for (const m of SHOP_CATALOG_ORDER) {
    assert.ok(exposedKiteModels.has(m), `Missing 3D kite model ${m} in shop building`);
  }
  assert.ok(exposedSedaIds.size >= 10, 'Expected multiple real sedas in 3D shop building');
  assert.ok(
    exposedCarretilhaIds.size >= 15,
    'Expected multiple real carretilhas in 3D shop building',
  );
  for (const lineId of LINE_SHOP_ORDER) {
    assert.ok(exposedLineIds.has(lineId), `Missing 3D line spool ${lineId} in shop building`);
  }

  // Verify reduced catalog updates 3D shop meshes dynamically
  const minimalCatalog: ShopDisplayCatalogSource = {
    kiteOrder: ['flechinha'],
    kiteCatalog: { flechinha: KITE_CATALOG.flechinha },
    sedas: [],
    carretilhas: [CARRETILHA_SHOP_CATALOG[0]],
    lineOrder: ['linha-krypton-x'],
    lineCatalog: { 'linha-krypton-x': LINE_TYPE_CATALOG['linha-krypton-x'] },
  };
  const minimalBuilt = buildKiteShopBuilding(res, false, minimalCatalog);
  const minimalModels = new Set<string>();
  const minimalCars = new Set<string>();
  minimalBuilt.group.traverse((obj) => {
    if (obj.userData?.catalogKind === 'kite') minimalModels.add(obj.userData.modelId);
    if (obj.userData?.catalogKind === 'carretilha') minimalCars.add(obj.userData.carretilhaId);
  });
  assert.deepEqual([...minimalModels], ['flechinha']);
  assert.deepEqual([...minimalCars], [CARRETILHA_SHOP_CATALOG[0].id]);

  // Verify Festival kite_stall prop uses real 3D catalog models as well
  const ctx: FestivalPropBuildContext = {
    unitBoxGeo: res.unitBoxGeo,
    darkSteelMat: res.darkSteelMat,
    woodBenchMat: res.woodBenchMat,
    concreteMat: res.concreteMat,
    disposables: [],
    castShadows: false,
    cache: new Map(),
  };
  const stallGrp = buildFestivalOrShopPropGroup(
    {
      id: 'test-stall',
      kind: 'kite_stall',
      x: 0,
      z: 0,
      rotationY: 0,
      scale: 1,
    },
    ctx,
  );
  assert.ok(stallGrp);
  let stallKites = 0;
  let stallCars = 0;
  let stallLines = 0;
  stallGrp.traverse((obj) => {
    if (obj.userData?.catalogKind === 'kite') stallKites++;
    if (obj.userData?.catalogKind === 'carretilha') stallCars++;
    if (obj.userData?.catalogKind === 'linha') stallLines++;
  });
  assert.equal(stallKites, 10);
  assert.equal(stallCars, 2);
  assert.equal(stallLines, 4);

  // Verify shop bounds/colliders/counter interaction untouched
  assert.ok(getShopColliders().length >= 9);
  assert.equal(
    isNearShopCounter({
      x: KITE_SHOP_COUNTER.maxX + 1.0,
      z: (KITE_SHOP_COUNTER.minZ + KITE_SHOP_COUNTER.maxZ) * 0.5,
      y: KITE_SHOP_BOUNDS.floorY,
    }),
    true,
  );

  built.dispose();
  minimalBuilt.dispose();
  ctx.disposables.forEach((d) => d.dispose());
  res.dispose();
});

test('F10 kite_stall triggers [G] shop proximity across rotation/scale while Bairro shop counter stays unchanged', () => {
  const stall = {
    id: 'f10-stall-rot',
    kind: 'kite_stall' as const,
    x: 120,
    z: 2880,
    baseY: 18,
    rotationY: Math.PI / 2,
    scale: 1.5,
  };

  // Front of stall rotated +90deg around Y: local +Z (1.2) maps to world +X (+1.8 scaled)
  assert.equal(
    isNearKiteStall({ x: 122.2, y: 18, z: 2880 }, [stall]),
    true,
  );
  assert.equal(findNearestKiteStall({ x: 122.2, y: 18, z: 2880 }, [stall])?.id, 'f10-stall-rot');

  // Far away or wrong floor does not trigger stall prompt
  assert.equal(isNearKiteStall({ x: 135, y: 18, z: 2880 }, [stall]), false);
  assert.equal(isNearKiteStall({ x: 122.2, y: 30, z: 2880 }, [stall]), false);

  // Original Bairro + Favela shop counter remains completely untouched
  assert.equal(
    isNearShopCounter({
      x: KITE_SHOP_COUNTER.maxX + 1.0,
      z: (KITE_SHOP_COUNTER.minZ + KITE_SHOP_COUNTER.maxZ) * 0.5,
      y: KITE_SHOP_BOUNDS.floorY,
    }),
    true,
  );
});

test('Canavial kite_stall exposes only pipa comum (tradicional) while Festival/Bairro stalls expose all catalog models', () => {
  const res = createMockSharedResources();
  const baseCtx: Omit<FestivalPropBuildContext, 'mapId'> = {
    unitBoxGeo: res.unitBoxGeo,
    darkSteelMat: res.darkSteelMat,
    woodBenchMat: res.woodBenchMat,
    concreteMat: res.concreteMat,
    disposables: [],
    castShadows: false,
    cache: new Map(),
  };

  // Canavial stall: only tradicional kites + real carretilhas + real lines
  const canavialStall = buildFestivalOrShopPropGroup(
    {
      id: 'pipao-stall-1',
      kind: 'kite_stall',
      x: 900,
      z: 1950,
      rotationY: 0,
      scale: 1,
    },
    { ...baseCtx, mapId: 'pipao_rabioludo' },
  );
  assert.ok(canavialStall);
  const canavialKiteModels = new Set<string>();
  let canavialCars = 0;
  let canavialLines = 0;
  canavialStall.traverse((obj) => {
    if (obj.userData?.catalogKind === 'kite') canavialKiteModels.add(obj.userData.modelId);
    if (obj.userData?.catalogKind === 'carretilha') canavialCars++;
    if (obj.userData?.catalogKind === 'linha') canavialLines++;
  });
  assert.deepEqual([...canavialKiteModels], ['tradicional']);
  assert.ok(canavialCars >= 2);
  assert.ok(canavialLines >= 4);

  // Festival stall: keeps all non-common models alongside tradicional
  const festivalStall = buildFestivalOrShopPropGroup(
    {
      id: 'fest-stall-1',
      kind: 'kite_stall',
      x: 0,
      z: 2900,
      rotationY: 0,
      scale: 1,
    },
    { ...baseCtx, mapId: 'festival' },
  );
  assert.ok(festivalStall);
  const festivalKiteModels = new Set<string>();
  festivalStall.traverse((obj) => {
    if (obj.userData?.catalogKind === 'kite') festivalKiteModels.add(obj.userData.modelId);
  });
  for (const modelId of SHOP_CATALOG_ORDER) {
    assert.ok(
      festivalKiteModels.has(modelId),
      `Festival kite_stall should still display ${modelId}`,
    );
  }

  baseCtx.disposables.forEach((d) => d.dispose());
  res.dispose();
});
