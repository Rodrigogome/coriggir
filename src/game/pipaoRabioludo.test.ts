import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canRecoverCutKite,
  CRUZO_CONSTANTS,
  stepCutKiteGlideFall,
  stepCutKiteLineDrag,
  type CutKiteEntityState,
} from './kiteCruzo.ts';
import { createDefaultCustomizationForModel } from './kiteCustomization.ts';
import { CutTrailingLineSim, KiteLineSimulation } from './kiteLine.ts';
import {
  ARENA_PIPAO_BOUNDS,
  CANAVIAL_BOUNDS,
  CANAVIAL_CARREADORES,
  CANAVIAL_TRAILS,
  estradaCanavialCenterZ,
  estradaCanavialHeightY,
  getCaneVegetationAt,
  getPipaoRoadSurfaceAt,
  isInsidePipaoArena,
  isPointBlockedForVehicleByCane,
  PIPAO_JUNCTION_ROAD_X,
  PIPAO_JUNCTION_Z,
} from './pipaoRabioludoLayout.ts';
import { stepPlayerCarPhysics, type PlayerCarState } from './trafficCars.ts';
import { PLANTATION_PLOTS, scenicRoadCenterX, scenicRoadHeightY } from './worldExpansionLayout.ts';
import {
  buildCollidersFromWorldMap,
  buildDefaultWorldMap,
  getZoneName,
  setActiveWorldMap,
  surfaceHeightAt,
  terrainHeightAt,
  WORLD_BOUNDS,
} from './worldLayout.ts';
import {
  PIPAO_LAYOUT_REVISION,
  upgradeLegacyPipaoMapEntries,
  validateWorldMapDocument,
} from './worldMapData.ts';

test('Pipão Rabioludo connects cleanly through the mountain pass without buried road and stays far from Bairro/Festival', () => {
  setActiveWorldMap(null);

  // Branch junction sits south of plant-milho-3 (z = 1520..1580) with zero plantation overlap
  const lastMilho = PLANTATION_PLOTS.find((p) => p.id === 'plant-milho-3')!;
  assert.ok(PIPAO_JUNCTION_Z > lastMilho.centerZ + lastMilho.length * 0.5 + 20);
  assert.ok(Math.abs(PIPAO_JUNCTION_ROAD_X - scenicRoadCenterX(PIPAO_JUNCTION_Z)) < 1.5);

  const junctionRoadY = scenicRoadHeightY(PIPAO_JUNCTION_Z);
  const highwayStartY = estradaCanavialHeightY(PIPAO_JUNCTION_ROAD_X);
  assert.ok(
    Math.abs(junctionRoadY - highwayStartY) < 0.25,
    `Junction heights must match (${junctionRoadY} vs ${highwayStartY})`,
  );

  // Roadbed terrain height matches highway curve smoothly across the entire mountain pass (x = 20..1200) with zero buried road
  for (let x = 25; x <= 1200; x += 25) {
    const cz = estradaCanavialCenterZ(x);
    const ty = terrainHeightAt(x, cz);
    const hy = estradaCanavialHeightY(x);
    assert.ok(
      Math.abs(ty - hy) < 0.18,
      `Road at x=${x.toFixed(0)}, z=${cz.toFixed(1)} must never be buried under hills (terrain=${ty.toFixed(2)}, highway=${hy.toFixed(2)})`,
    );
  }

  // Relocated Arena Pipão Rabioludo is > 2km from Bairro
  const distFromBairro = Math.hypot(ARENA_PIPAO_BOUNDS.centerX - 0, ARENA_PIPAO_BOUNDS.centerZ - 340);
  assert.ok(distFromBairro > 1900, `Expected Pipão Rabioludo far from Bairro, got ${distFromBairro.toFixed(0)}m`);
  assert.ok(WORLD_BOUNDS.maxX >= 2800);

  assert.equal(getZoneName(900, estradaCanavialCenterZ(900)), 'Estrada do Canavial · Pipão Rabioludo');
  assert.equal(getZoneName(ARENA_PIPAO_BOUNDS.centerX, ARENA_PIPAO_BOUNDS.centerZ), 'Arena Pipão Rabioludo');
});

test('Arena sits BEFORE the Canavial, old central square hole is filled with tall cane (4.3m+), and trails remain open', () => {
  setActiveWorldMap(null);
  const doc = buildDefaultWorldMap();

  // 1. Arena sits strictly BEFORE the Canavial starts (west of CANAVIAL_BOUNDS.minX)
  assert.ok(
    ARENA_PIPAO_BOUNDS.maxX + ARENA_PIPAO_BOUNDS.bufferMeters < CANAVIAL_BOUNDS.minX - 20,
    `Arena maxX (${ARENA_PIPAO_BOUNDS.maxX}) must sit cleanly BEFORE Canavial minX (${CANAVIAL_BOUNDS.minX})`,
  );
  const arenaW = ARENA_PIPAO_BOUNDS.maxX - ARENA_PIPAO_BOUNDS.minX;
  const arenaL = ARENA_PIPAO_BOUNDS.maxZ - ARENA_PIPAO_BOUNDS.minZ;
  assert.ok(arenaW >= 300 && arenaL >= 280, `Arena must fit many bots cleanly (${arenaW}x${arenaL}m)`);

  for (let gx = ARENA_PIPAO_BOUNDS.minX; gx <= ARENA_PIPAO_BOUNDS.maxX; gx += 30) {
    for (let gz = ARENA_PIPAO_BOUNDS.minZ; gz <= ARENA_PIPAO_BOUNDS.maxZ; gz += 30) {
      const y = terrainHeightAt(gx, gz);
      assert.ok(Math.abs(y - ARENA_PIPAO_BOUNDS.floorY) < 0.05, `Arena floor not flat at (${gx},${gz}): ${y}`);
      assert.equal(getCaneVegetationAt(gx, gz).inCane, false, `Arena must be cane-free at (${gx},${gz})`);
    }
  }

  for (const t of doc.trees) {
    assert.equal(
      isInsidePipaoArena(t.x, t.z, ARENA_PIPAO_BOUNDS.bufferMeters),
      false,
      `Tree ${t.id} intrudes into Arena clearing`,
    );
  }
  for (const h of doc.houses) {
    assert.equal(isInsidePipaoArena(h.x, h.z, ARENA_PIPAO_BOUNDS.bufferMeters), false);
  }
  for (const w of doc.walls) {
    assert.equal(isInsidePipaoArena(w.x, w.z, ARENA_PIPAO_BOUNDS.bufferMeters), false);
  }

  // 2. Old central square hole (1770..2070, 2005..2285) is now completely covered with tall sugarcane
  const formerHoleSamples: Array<[number, number]> = [
    [1810, 2060],
    [1860, 2210],
    [2015, 2075],
    [2035, 2230],
  ];
  for (const [cx, cz] of formerHoleSamples) {
    const info = getCaneVegetationAt(cx, cz);
    assert.equal(info.inCane, true, `Former inner hole at (${cx},${cz}) must be closed with sugarcane`);
    assert.ok(info.heightM >= 4.3, `Sugarcane must be tall (>=4.3m), got ${info.heightM.toFixed(2)}m`);
  }

  // 3. Curved trails weave cleanly without cane protruding across paths
  assert.ok(CANAVIAL_TRAILS.length >= 6);
  for (const tr of CANAVIAL_TRAILS) {
    const midPt = tr.points[Math.floor(tr.points.length * 0.5)];
    assert.equal(getCaneVegetationAt(midPt.x, midPt.z).inCane, false, `Trail ${tr.id} midpoint must be walkable`);
    const surf = getPipaoRoadSurfaceAt(midPt.x, midPt.z).kind;
    assert.ok(
      surf === 'trail' || surf === 'carreador' || surf === 'main_road',
      `Trail ${tr.id} midpoint must lie on walkable dirt surface, got ${surf}`,
    );
  }
});

test('Cars drive smoothly on roads & carreadores, are physically blocked from entering sugarcane, while players on foot can walk inside cane', () => {
  setActiveWorldMap(null);
  const doc = buildDefaultWorldMap();
  const { boxColliders, cylinderColliders } = buildCollidersFromWorldMap(doc);

  const pipaoDirt = doc.dirtRoads.filter((r) => r.id.startsWith('pipao-estrada-'));
  assert.ok(pipaoDirt.length >= 120);
  for (const seg of pipaoDirt) {
    assert.ok(seg.width >= 10.5);
  }

  // 1. Driving East along Estrada do Canavial through the Canavial works smoothly
  const startX = 1240;
  const startZ = estradaCanavialCenterZ(startX);
  const nextZ = estradaCanavialCenterZ(startX + 4);
  const roadCar: PlayerCarState = {
    x: startX,
    y: surfaceHeightAt(startX, startZ),
    z: startZ,
    yaw: Math.atan2(-4, -(nextZ - startZ)),
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
  };
  for (let i = 0; i < 50; i++) {
    stepPlayerCarPhysics(
      roadCar,
      { throttle: 1, steer: 0, brake: false },
      0.03,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
    );
  }
  assert.ok(roadCar.x > startX + 10, `Car must advance freely along Estrada do Canavial (x=${roadCar.x})`);
  assert.ok(roadCar.speed > 6.5, `Expected smooth highway speed, got ${roadCar.speed}`);

  // 2. Driving along Carreador Central works smoothly
  const central = CANAVIAL_CARREADORES.find((c) => c.id === 'carreador-central')!;
  const dxC = central.x1 - central.x0;
  const dzC = central.z1 - central.z0;
  const carreadorCar: PlayerCarState = {
    x: central.x0 + dxC * 0.5,
    y: surfaceHeightAt(central.x0 + dxC * 0.5, central.z0 + dzC * 0.5),
    z: central.z0 + dzC * 0.5,
    yaw: Math.atan2(-dxC, -dzC),
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
  };
  for (let i = 0; i < 40; i++) {
    stepPlayerCarPhysics(
      carreadorCar,
      { throttle: 1, steer: 0, brake: false },
      0.03,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
    );
  }
  assert.ok(carreadorCar.z > central.z0 + dzC * 0.5 + 8, 'Car must be able to drive along wide Carreadores');

  // 3. Driving straight off-road into the sugarcane wall is physically blocked!
  const ramX = 1380;
  const ramRoadZ = estradaCanavialCenterZ(ramX);
  const ramCar: PlayerCarState = {
    x: ramX,
    y: surfaceHeightAt(ramX, ramRoadZ),
    z: ramRoadZ,
    yaw: Math.PI, // faces +Z straight into dense sugarcane
    speed: 14,
    steerAngle: 0,
    wheelSpin: 0,
  };
  for (let i = 0; i < 60; i++) {
    stepPlayerCarPhysics(
      ramCar,
      { throttle: 1, steer: 0, brake: false },
      0.03,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
    );
  }
  assert.equal(getCaneVegetationAt(ramCar.x, ramCar.z).inCane, false, 'Car must NEVER enter sugarcane stalks');
  assert.ok(ramCar.z < ramRoadZ + 9.0, `Car should stop at cane shoulder (z=${ramCar.z.toFixed(1)} vs road=${ramRoadZ.toFixed(1)})`);

  // 4. Narrow pedestrian cane trails block cars too, while deep cane blocks vehicles via query
  const trailMid = CANAVIAL_TRAILS[0].points[Math.floor(CANAVIAL_TRAILS[0].points.length * 0.5)];
  assert.equal(isPointBlockedForVehicleByCane(trailMid.x, trailMid.z, 1.55), true);
  assert.equal(isPointBlockedForVehicleByCane(ARENA_PIPAO_BOUNDS.centerX, ARENA_PIPAO_BOUNDS.centerZ, 1.55), false);
});

test('Zero automatic bots/xepeiros in Pipão Rabioludo and manual F10 Editor coordinates persist cleanly', () => {
  setActiveWorldMap(null);
  const doc = buildDefaultWorldMap();
  assert.equal(doc.bots?.length ?? 0, 0);
  assert.equal(doc.xepeiros?.length ?? 0, 0);

  const validated = validateWorldMapDocument({
    ...doc,
    bots: [
      {
        id: 'manual-pipao-bot-1',
        name: 'Pipeiro do Canavial',
        presetKey: 'juninho',
        x: ARENA_PIPAO_BOUNDS.centerX + 35,
        z: ARENA_PIPAO_BOUNDS.centerZ - 20,
        rotationY: 0.4,
        modelId: 'tradicional',
        kiteName: 'Pipão Rabioludo',
      },
    ],
    xepeiros: [
      {
        id: 'manual-pipao-xep-1',
        name: 'Xepeiro da Cana',
        presetKey: 'xepeiro_pe_1',
        transport: 'foot',
        x: ARENA_PIPAO_BOUNDS.centerX - 45,
        z: ARENA_PIPAO_BOUNDS.centerZ + 30,
        rotationY: 1.1,
      },
    ],
  });
  assert.ok(validated);
  assert.equal(validated.bots?.[0]?.x, ARENA_PIPAO_BOUNDS.centerX + 35);
  assert.equal(validated.bots?.[0]?.z, ARENA_PIPAO_BOUNDS.centerZ - 20);
  assert.equal(validated.xepeiros?.[0]?.x, ARENA_PIPAO_BOUNDS.centerX - 45);
});

test('Real cut kites drift with wind into the Canavial, settle inside tall cane, and kite lines physically interact with cane stalks', () => {
  setActiveWorldMap(null);
  assert.ok(CRUZO_CONSTANTS.playableMaxX >= CANAVIAL_BOUNDS.maxX);

  const caneX = 1380;
  const caneZ = 1820;
  const caneInfo = getCaneVegetationAt(caneX, caneZ);
  assert.equal(caneInfo.inCane, true);
  assert.ok(caneInfo.heightM >= 4.3);
  const groundY = terrainHeightAt(caneX, caneZ);

  const cutKite: CutKiteEntityState = {
    cutId: 'cut-canavial-1',
    botId: 'bot-1',
    botName: 'Pipeiro',
    modelId: 'tradicional',
    kiteName: 'Pipão Caído',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 12,
    x: caneX - 6,
    y: groundY + 4.5,
    z: caneZ - 4,
    vx: 4.5,
    vy: -0.9,
    vz: 3.0,
    yaw: 0.4,
    pitch: 0.7,
    roll: 0,
    cutElapsed: 2.0,
    hasLanded: false,
    collected: false,
    swayPhase: 0.2,
    ageAfterLanding: 0,
    trailingLineMeters: 9.0,
  };

  for (let i = 0; i < 160 && !cutKite.hasLanded; i++) {
    stepCutKiteGlideFall(cutKite, { x: 2.8, y: 0, z: 1.9 }, 0.04, terrainHeightAt);
  }

  assert.equal(cutKite.hasLanded, true, 'Cut kite drifting over Canavial should settle to cane floor');
  assert.ok(cutKite.x > caneX - 6, 'Wind should carry cut kite across Canavial');
  assert.equal(
    canRecoverCutKite(cutKite, { x: cutKite.x, y: terrainHeightAt(cutKite.x, cutKite.z), z: cutKite.z }),
    true,
    'Settled cut kite inside cane must remain recoverable on foot',
  );

  // Pulling fallen kite line inside tall cane reports cane resistance
  const pullRes = stepCutKiteLineDrag(
    cutKite,
    cutKite.x - 18,
    cutKite.z - 12,
    terrainHeightAt,
    0.2,
  );
  assert.equal(pullRes.pulled, true);
  assert.ok(pullRes.message?.includes('entre a cana'));

  // Main KiteLineSimulation detects cane_stalk contact when line drapes through dense sugarcane
  const sim = new KiteLineSimulation(24);
  const knotY = terrainHeightAt(caneX, caneZ) + 1.1;
  for (let tick = 0; tick < 4; tick++) {
    sim.step({
      reelExit: { x: caneX - 8, y: knotY, z: caneZ },
      kiteAttach: { x: caneX + 10, y: knotY + 0.3, z: caneZ },
      connectedToKite: true,
      lineLength: 20,
      tension: 0.3,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 1.5,
      windY: 0,
      windZ: 0.5,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: 1.0 + tick * 0.03,
      dt: 0.03,
      groundHeightFn: terrainHeightAt,
    });
  }
  assert.equal(sim.obstacleContact.collided, true);
  assert.equal(sim.obstacleContact.contactKind, 'cane_stalk');
  assert.ok(sim.obstacleContact.dragStrength > 0.25);

  const trailSim = new CutTrailingLineSim(14);
  trailSim.resetHanging({ x: caneX, y: groundY + 1.2, z: caneZ }, { x: 1, y: -0.3, z: 0.4 }, 8.0);
  trailSim.step({ x: caneX, y: groundY + 0.25, z: caneZ }, { x: 2, y: 0, z: 1 }, 1.2, 0.03, terrainHeightAt, false);
  assert.ok(Number.isFinite(trailSim.positions[3 * 5 + 1]));
});

test('Legacy saved world maps upgrade stale Pipão procedural entries while preserving user F10 bots and custom items', () => {
  setActiveWorldMap(null);
  const freshDoc = buildDefaultWorldMap();
  assert.equal(freshDoc.pipaoLayoutRevision, PIPAO_LAYOUT_REVISION);

  const legacySaved = validateWorldMapDocument({
    ...freshDoc,
    pipaoLayoutRevision: undefined,
    trees: [
      ...freshDoc.trees.map((t) =>
        t.id.startsWith('t-pipao-') ? { ...t, baseY: 99.0 } : t,
      ),
      {
        id: 'editor-tree-custom-1',
        x: 860,
        z: 1850,
        kind: 'ipe',
        scale: 1.2,
        rotationY: 0,
        baseY: 22.0,
      },
    ],
    dirtRoads: [
      ...freshDoc.dirtRoads,
      {
        id: 'carreador-arena-acesso-0',
        name: 'Legacy Road',
        kind: 'dirt',
        x: 1920,
        z: 2140,
        width: 8,
        length: 50,
        rotationY: 0,
      },
    ],
    bots: [
      {
        id: 'user-f10-bot-1',
        name: 'Bot Manual',
        presetKey: 'juninho',
        x: ARENA_PIPAO_BOUNDS.centerX,
        z: ARENA_PIPAO_BOUNDS.centerZ,
        rotationY: 0.5,
        modelId: 'tradicional',
        kiteName: 'Pipão',
      },
    ],
  });
  assert.ok(legacySaved);

  const upgraded = upgradeLegacyPipaoMapEntries(legacySaved, freshDoc);
  assert.equal(upgraded.pipaoLayoutRevision, PIPAO_LAYOUT_REVISION);
  assert.equal(upgraded.bots?.[0]?.id, 'user-f10-bot-1');
  assert.ok(upgraded.trees.some((t) => t.id === 'editor-tree-custom-1'));
  assert.equal(
    upgraded.dirtRoads.some((r) => r.id.startsWith('carreador-arena-acesso')),
    false,
  );
  for (const t of upgraded.trees) {
    if (t.id.startsWith('t-pipao-')) {
      assert.ok(
        Math.abs((t.baseY ?? 0) - terrainHeightAt(t.x, t.z)) < 0.05,
        `Upgraded tree ${t.id} must sit flush on current terrainHeightAt`,
      );
    }
  }
});
