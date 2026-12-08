import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAMBOO_SHOP_BOUNDS,
  isNearBambooShopCounter,
} from './bambooShopWorld.ts';
import { FESTIVAL_TENT_LAYOUTS } from './festivalWorld.ts';
import { generateForestKites } from './forestKites.ts';
import {
  attemptBambooFreeCutKite,
  canRecoverCutKite,
  stepCutKiteGlideFall,
  stepCutKiteLineDrag,
  type CutKiteEntityState,
} from './kiteCruzo.ts';
import { createDefaultCustomizationForModel } from './kiteCustomization.ts';
import {
  buyBambooFromShop,
  createInitialInventoryState,
  equipBamboo,
  getEquippedBambooSpec,
  toggleEquipBamboo,
} from './kiteInventory.ts';
import { BAMBOO_CATALOG } from './shopCatalog.ts';
import {
  advanceTrafficCarPose,
  createInitialPlayerCarState,
  PLAYER_CAR_CONSTANTS,
  stepPlayerCarPhysics,
} from './trafficCars.ts';
import {
  BAIRRO_TRAFFIC_ROUTES,
  BAIRRO_Z_END,
  BAIRRO_Z_START,
  bairroMainAvenueCenterX,
  CAMPINHO_BAIRRO_BOUNDS,
  FESTIVAL_PARKING_BOUNDS,
  FESTIVAL_Z_END,
  FESTIVAL_Z_START,
  MATA_Z_END,
  MATA_Z_START,
  PLANTATION_PLOTS,
  ROAD_Z_END,
  ROAD_Z_START,
  scenicRoadCenterX,
  scenicRoadHeightY,
} from './worldExpansionLayout.ts';
import {
  buildCollidersFromWorldMap,
  buildDefaultWorldMap,
  getZoneName,
  setActiveWorldMap,
  surfaceHeightAt,
  terrainHeightAt,
} from './worldLayout.ts';
import { validateWorldMapDocument } from './worldMapData.ts';

test('southern world expansion preserves Morro terrain and builds smooth Bairro, Estrada, Festival, and Mata heights', () => {
  setActiveWorldMap(null);

  // Existing Morro zones remain intact
  assert.equal(Math.abs(terrainHeightAt(2, 74) - 2.0) < 0.05, true);
  assert.equal(getZoneName(2, 74), 'Largo da Entrada · Comunidade');
  assert.ok(terrainHeightAt(0, -280) > 65, 'Pedra Grande monolith peak must stay preserved');

  // Bairro Brasileiro terrain stays gentle near y = 2.0m along Avenida Brasil & Campinho
  const aveY = terrainHeightAt(bairroMainAvenueCenterX(320), 320);
  assert.ok(Math.abs(aveY - 2.0) < 0.25, `Expected Avenida Brasil near 2.0m, got ${aveY}`);

  const campCenterX = (CAMPINHO_BAIRRO_BOUNDS.minX + CAMPINHO_BAIRRO_BOUNDS.maxX) * 0.5;
  const campCenterZ = (CAMPINHO_BAIRRO_BOUNDS.minZ + CAMPINHO_BAIRRO_BOUNDS.maxZ) * 0.5;
  assert.equal(Math.abs(terrainHeightAt(campCenterX, campCenterZ) - 2.0) < 0.05, true);
  assert.equal(getZoneName(campCenterX, campCenterZ), 'Campinho do Bairro');

  // Estrada do Festival transitions cleanly over 2,100m (z = 580..2680) with plantations & tall flanking peaks
  assert.equal(ROAD_Z_END, 2680);
  assert.equal(FESTIVAL_Z_START, 2680);
  assert.equal(FESTIVAL_Z_END, 3140);
  assert.equal(MATA_Z_START, 3140);
  assert.equal(MATA_Z_END, 3740);
  assert.ok(Math.abs(scenicRoadHeightY(ROAD_Z_START) - 2.0) < 0.05);
  assert.ok(Math.abs(scenicRoadHeightY(FESTIVAL_Z_START) - 18.0) < 0.05);
  const midRoadZ = 1290;
  const midRoadX = scenicRoadCenterX(midRoadZ);
  const midRoadY = terrainHeightAt(midRoadX, midRoadZ);
  assert.ok(
    Math.abs(midRoadY - scenicRoadHeightY(midRoadZ)) < 0.6,
    `Road terrain height (${midRoadY}) should follow scenicRoadHeightY (${scenicRoadHeightY(midRoadZ)})`,
  );
  assert.equal(getZoneName(midRoadX, midRoadZ), 'Estrada do Festival');

  // Agricultural plantations sit cleanly in Vale das Plantações & distant Serra peaks rise high
  assert.ok(PLANTATION_PLOTS.length >= 6, `Expected >= 6 plantation plots, got ${PLANTATION_PLOTS.length}`);
  const samplePlot = PLANTATION_PLOTS[0];
  assert.equal(getZoneName(samplePlot.centerX, samplePlot.centerZ), `${samplePlot.label} · Estrada`);
  assert.ok(terrainHeightAt(360, 2000) > 62, 'Tall distant mountain ridges should frame the countryside');

  // Festival Estacionamento, broad arena plateau & Barraca de Bambu pad sit cleanly near y = 18.0m
  const parkX = (FESTIVAL_PARKING_BOUNDS.minX + FESTIVAL_PARKING_BOUNDS.maxX) * 0.5;
  const parkZ = (FESTIVAL_PARKING_BOUNDS.minZ + FESTIVAL_PARKING_BOUNDS.maxZ) * 0.5;
  assert.equal(getZoneName(parkX, parkZ), 'Estacionamento · Festival de Pipas');
  assert.ok(Math.abs(terrainHeightAt(0, 2900) - 18.0) < 1.3);
  assert.ok(
    Math.abs(terrainHeightAt(BAMBOO_SHOP_BOUNDS.centerX, BAMBOO_SHOP_BOUNDS.centerZ) - 18.0) < 0.1,
  );
  assert.equal(getZoneName(0, 2900), 'Festival de Pipas');

  // Mata do Festival has natural elevation variation over 600m south of Festival
  const mataLow = terrainHeightAt(0, MATA_Z_START + 40);
  const mataDeep = terrainHeightAt(45, MATA_Z_END - 80);
  assert.ok(mataLow >= 16 && mataDeep >= 18);
  assert.equal(getZoneName(10, MATA_Z_START + 80), 'Mata do Festival');
});

test('Bairro Brasileiro layout packs dense houses while keeping Avenida Brasil and Campinho clear', () => {
  setActiveWorldMap(null);
  const doc = buildDefaultWorldMap();

  const bairroHouses = doc.houses.filter((h) => h.region === 'bairro');
  assert.ok(
    bairroHouses.length >= 160,
    `Expected dense Bairro Brasileiro with >= 160 houses, got ${bairroHouses.length}`,
  );

  // Verify houses do not overlap Campinho do Bairro or Avenida Brasil curb corridor
  for (const h of bairroHouses) {
    assert.ok(
      h.z >= BAIRRO_Z_START && h.z <= BAIRRO_Z_END,
      `Bairro house ${h.id} z=${h.z} out of Bairro range`,
    );
    const isRot90 = Math.abs(Math.sin(h.rotationY)) > 0.7;
    const hw = (isRot90 ? h.depth : h.width) * 0.5;
    const hd = (isRot90 ? h.width : h.depth) * 0.5;

    const aveClear = Math.abs(h.x - bairroMainAvenueCenterX(h.z)) - hw;
    assert.ok(
      aveClear >= 6.8,
      `Bairro house ${h.id} encroaches on Avenida Brasil (clearance ${aveClear.toFixed(2)}m)`,
    );

    const overlapsCampo =
      h.x + hw > CAMPINHO_BAIRRO_BOUNDS.minX &&
      h.x - hw < CAMPINHO_BAIRRO_BOUNDS.maxX &&
      h.z + hd > CAMPINHO_BAIRRO_BOUNDS.minZ &&
      h.z - hd < CAMPINHO_BAIRRO_BOUNDS.maxZ;
    assert.equal(overlapsCampo, false, `Bairro house ${h.id} overlaps Campinho do Bairro`);
  }

  // Zero automatic bots or xepeiros should spawn by default; manual F10 placement in Festival persists cleanly
  assert.equal(doc.bots?.length ?? 0, 0, 'Default map must have 0 automatic bots');
  assert.equal(doc.xepeiros?.length ?? 0, 0, 'Default map must have 0 automatic xepeiros');

  const validatedManualFestivalBot = validateWorldMapDocument({
    ...doc,
    bots: [
      {
        id: 'manual-fest-bot-1',
        x: 12,
        z: 2900,
        rotationY: 0,
        modelId: 'tradicional',
      },
    ],
  });
  assert.ok(validatedManualFestivalBot);
  assert.equal(
    validatedManualFestivalBot.bots?.[0]?.z,
    2900,
    'Manually placed Festival bot Z coordinate must not be clamped below Festival range',
  );

  // Verify Mata trees & full 2,100m Estrada asphalt segments exist in built world map
  const mataTrees = doc.trees.filter((t) => t.z >= MATA_Z_START && t.z <= MATA_Z_END);
  assert.ok(mataTrees.length >= 650, `Expected dense Mata forest >= 650 trees, got ${mataTrees.length}`);

  const estradaSegs = doc.asphaltRoads.filter((r) => r.id.startsWith('estrada-seg-'));
  assert.ok(estradaSegs.length >= 120, `Expected full 2100m Estrada segments >= 120, got ${estradaSegs.length}`);
});

test('autonomous Bairro traffic cars advance cleanly and respect spacing; player car physics drives and collides', () => {
  setActiveWorldMap(null);
  const doc = buildDefaultWorldMap();
  const { boxColliders, cylinderColliders } = buildCollidersFromWorldMap(doc);

  // 1. Traffic car pose progression along street waypoints
  const carA = {
    routeIndex: 0,
    waypointIndex: 0,
    segmentT: 0.1,
    speedMps: 10.0,
    x: BAIRRO_TRAFFIC_ROUTES[0].waypoints[0].x,
    z: BAIRRO_TRAFFIC_ROUTES[0].waypoints[0].z,
    yaw: 0,
  };
  const carB = {
    routeIndex: 0,
    waypointIndex: 0,
    segmentT: 0.1,
    speedMps: 10.0,
    x: carA.x,
    z: carA.z + 4.5, // ahead along route 0 (southbound)
  };

  const initialZ = carA.z;
  for (let i = 0; i < 20; i++) {
    advanceTrafficCarPose(BAIRRO_TRAFFIC_ROUTES, carA, [carA, carB], 0, 0.05);
  }
  assert.ok(carA.z > initialZ, 'Autonomous traffic car should move along Avenida Brasil');

  // Verify bumper slow-down when another car is directly ahead
  const wp0 = BAIRRO_TRAFFIC_ROUTES[0].waypoints[0];
  const wp1 = BAIRRO_TRAFFIC_ROUTES[0].waypoints[1];
  const dirZ = wp1.z - wp0.z;
  const dirX = wp1.x - wp0.x;
  const len = Math.hypot(dirX, dirZ) || 1;
  const blocker = {
    routeIndex: 0,
    x: wp0.x + (dirX / len) * 5.0,
    z: wp0.z + (dirZ / len) * 5.0,
  };
  const freeCar = {
    routeIndex: 0,
    waypointIndex: 0,
    segmentT: 0,
    speedMps: 10.0,
    x: wp0.x,
    z: wp0.z,
    yaw: 0,
  };
  const blockedCar = { ...freeCar };
  advanceTrafficCarPose(BAIRRO_TRAFFIC_ROUTES, freeCar, [freeCar], 0, 0.05);
  advanceTrafficCarPose(BAIRRO_TRAFFIC_ROUTES, blockedCar, [blockedCar, blocker], 0, 0.05);
  const freeAdvance = Math.hypot(freeCar.x - wp0.x, freeCar.z - wp0.z);
  const blockedAdvance = Math.hypot(blockedCar.x - wp0.x, blockedCar.z - wp0.z);
  assert.ok(
    blockedAdvance < freeAdvance * 0.25,
    `Expected slowed advance when blocked ahead (${blockedAdvance} vs free ${freeAdvance})`,
  );

  // 2. Player car acceleration, steering, braking, and building collision
  const playerCar = createInitialPlayerCarState(surfaceHeightAt);
  const startCarZ = playerCar.z;
  for (let i = 0; i < 30; i++) {
    stepPlayerCarPhysics(
      playerCar,
      { throttle: 1, steer: 0, brake: false },
      0.03,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
    );
  }
  assert.ok(playerCar.speed > 5.0, `Expected player car to accelerate, speed=${playerCar.speed}`);
  assert.ok(playerCar.z > startCarZ + 2.0, 'Expected player car facing South (+Z) to drive down Avenida Brasil');

  const preSteerYaw = playerCar.yaw;
  stepPlayerCarPhysics(
    playerCar,
    { throttle: 1, steer: 1, brake: false },
    0.05,
    surfaceHeightAt,
    boxColliders,
    cylinderColliders,
  );
  assert.notEqual(playerCar.yaw, preSteerYaw, 'Steering should turn car yaw');

  for (let i = 0; i < 30; i++) {
    stepPlayerCarPhysics(
      playerCar,
      { throttle: 0, steer: 0, brake: true },
      0.04,
      surfaceHeightAt,
      boxColliders,
      cylinderColliders,
    );
  }
  assert.equal(playerCar.speed, 0, 'Braking should bring car cleanly to 0 m/s');
  assert.ok(playerCar.speed <= PLAYER_CAR_CONSTANTS.maxForwardSpeedMps);
});

test('Barraca de Bambu counter proximity & Bamboo inventory economy (buy, equip, toggle)', () => {
  assert.equal(
    isNearBambooShopCounter(BAMBOO_SHOP_BOUNDS.counterX, BAMBOO_SHOP_BOUNDS.counterZ - 1.5, 18.0),
    true,
  );
  assert.equal(isNearBambooShopCounter(0, 0, 2.0), false);
  assert.equal(
    isNearBambooShopCounter(BAMBOO_SHOP_BOUNDS.counterX, BAMBOO_SHOP_BOUNDS.counterZ - 1.5, 5.0),
    false,
    'Wrong elevation should reject counter proximity',
  );

  let inv = createInitialInventoryState();
  assert.equal(inv.ownedBamboos.length, 0);
  assert.equal(getEquippedBambooSpec(inv), null);

  // Buying Bambu Grande (R$ 72 from starter R$ 150)
  const grandeSpec = BAMBOO_CATALOG.find((b) => b.id === 'bambu-grande')!;
  const res1 = buyBambooFromShop(inv, 'bambu-grande');
  assert.equal(res1.error, null);
  assert.equal(res1.boughtBambooId, 'bambu-grande');
  assert.equal(res1.alreadyOwned, false);
  inv = res1.state;
  assert.equal(inv.coins, 150 - grandeSpec.price);
  assert.equal(inv.equippedBambooId, 'bambu-grande');
  assert.equal(getEquippedBambooSpec(inv)?.reachMeters, grandeSpec.reachMeters);

  // Insufficient coins check for Bambu Médio when broke
  const brokeInv = { ...inv, coins: 10 };
  const brokeRes = buyBambooFromShop(brokeInv, 'bambu-medio');
  assert.ok(brokeRes.error);
  assert.equal(brokeRes.boughtBambooId, null);

  // Toggle unequip & re-equip
  inv = toggleEquipBamboo(inv, 'bambu-grande');
  assert.equal(inv.equippedBambooId, null);
  assert.equal(getEquippedBambooSpec(inv), null);

  inv = equipBamboo(inv, 'bambu-grande');
  assert.equal(inv.equippedBambooId, 'bambu-grande');
});

test('Mata do Festival has zero fake static kites and real cut kites snag on tree canopies & require bamboo reach', () => {
  setActiveWorldMap(null);
  const doc = buildDefaultWorldMap();
  const staticKites = generateForestKites(doc.trees, terrainHeightAt);
  assert.equal(staticKites.length, 0, 'Mata must not pre-plant fake decorative kites');

  const mataTrees = doc.trees.filter(
    (t) => t.z >= MATA_Z_START + 25 && t.z <= MATA_Z_END - 45 && t.kind !== 'palm',
  );
  assert.ok(mataTrees.length >= 600, `Mata must stay richly forested (got ${mataTrees.length})`);

  const targetTree = mataTrees[Math.floor(mataTrees.length * 0.5)];
  const baseY = targetTree.baseY ?? terrainHeightAt(targetTree.x, targetTree.z);
  const tallTree = { ...targetTree, scale: 2.3, baseY };
  const expectedCanopyY = baseY + 3.45 * tallTree.scale;

  const cutKite: CutKiteEntityState = {
    cutId: 'real-cut-mata-1',
    botId: 'bot-juninho',
    botName: 'Juninho',
    modelId: 'raia',
    kiteName: 'Raia do Juninho',
    customization: createDefaultCustomizationForModel('raia'),
    rabiolaMeters: 0,
    x: tallTree.x,
    y: expectedCanopyY + 1.2,
    z: tallTree.z,
    vx: 0,
    vy: -2.0,
    vz: 0,
    yaw: 0.4,
    pitch: 0.7,
    roll: 0,
    cutElapsed: 2.5,
    hasLanded: false,
    collected: false,
    swayPhase: 0.5,
    ageAfterLanding: 0,
    trailingLineMeters: 8.0,
  };

  for (let i = 0; i < 40 && !cutKite.treeSnagged; i++) {
    stepCutKiteGlideFall(cutKite, { x: 0.2, y: 0, z: 0.2 }, 0.04, terrainHeightAt, [tallTree]);
  }
  assert.equal(cutKite.treeSnagged, true, 'Real cut kite falling onto tree canopy must snag');
  assert.equal(cutKite.snaggedTreeId, tallTree.id);
  assert.equal(cutKite.hasLanded, false);

  const playerPos = { x: tallTree.x, y: baseY, z: tallTree.z };
  assert.equal(canRecoverCutKite(cutKite, playerPos), false, 'High tree-snagged kite cannot be picked up directly');

  // Pulling trailing line while snagged in branches locks and prompts for Bamboo
  const snagPull = stepCutKiteLineDrag(cutKite, tallTree.x, tallTree.z, terrainHeightAt, 0.25);
  assert.equal(snagPull.pulled, false);
  assert.equal(snagPull.blockedBySnag, true);
  assert.ok(snagPull.message?.includes('Bambu'));

  // Aiming up: 4.8m small bamboo cannot reach ~8m high canopy; 12m large bamboo knocks it loose!
  const playerEyeY = baseY + 1.65;
  const shortPoke = attemptBambooFreeCutKite(
    [cutKite],
    tallTree.x,
    playerEyeY,
    tallTree.z,
    0,
    1,
    0,
    4.8,
  );
  assert.equal(shortPoke.hit, false);
  assert.ok(shortPoke.tooHighNeededMeters && shortPoke.tooHighNeededMeters > 4.8);
  assert.equal(cutKite.treeSnagged, true);

  const longPoke = attemptBambooFreeCutKite(
    [cutKite],
    tallTree.x,
    playerEyeY,
    tallTree.z,
    0,
    1,
    0,
    12.0,
  );
  assert.equal(longPoke.hit, true);
  assert.equal(longPoke.freedKite?.cutId, cutKite.cutId);
  assert.equal(cutKite.treeSnagged, false);

  // Freed cut kite glides cleanly down to the forest floor and becomes recoverable + draggable by line
  for (let i = 0; i < 120 && !cutKite.hasLanded; i++) {
    stepCutKiteGlideFall(cutKite, { x: 0.2, y: 0, z: 0.2 }, 0.04, terrainHeightAt, [tallTree]);
  }
  assert.equal(cutKite.hasLanded, true);
  assert.equal(
    canRecoverCutKite(cutKite, { x: cutKite.x, y: terrainHeightAt(cutKite.x, cutKite.z), z: cutKite.z }),
    true,
  );
});

test('connected roads, power wire spans (<=75m), and Estrada plantations obey geometric invariants', () => {
  setActiveWorldMap(null);
  const doc = buildDefaultWorldMap();
  const poleById = new Map(doc.poles.map((p) => [p.id, p]));

  // 1) All wire links must reference valid poles and stay within 75m renderer span threshold
  let maxSpan = 0;
  for (const w of doc.wireLinks) {
    const a = poleById.get(w.fromPoleId);
    const b = poleById.get(w.toPoleId);
    assert.ok(a && b, `Missing pole for wire link ${w.fromPoleId} -> ${w.toPoleId}`);
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    if (dist > maxSpan) maxSpan = dist;
    assert.ok(
      dist <= 75,
      `Wire span ${w.fromPoleId} -> ${w.toPoleId} exceeds 75m (${dist.toFixed(1)}m)`,
    );
  }
  assert.ok(maxSpan > 15 && maxSpan <= 75);

  // 2) Plantation plots must never overlap scenic road asphalt across their entire Z range
  for (const plot of PLANTATION_PLOTS) {
    const zMin = plot.centerZ - plot.length * 0.5;
    const zMax = plot.centerZ + plot.length * 0.5;
    for (let z = zMin; z <= zMax; z += 4) {
      const roadX = scenicRoadCenterX(z);
      const nearestEdgeX = Math.max(
        Math.abs(plot.centerX - plot.width * 0.5 - roadX),
        Math.abs(plot.centerX + plot.width * 0.5 - roadX),
      );
      const minClearance = Math.min(
        Math.abs(plot.centerX - plot.width * 0.5 - roadX),
        Math.abs(plot.centerX + plot.width * 0.5 - roadX),
      );
      assert.ok(nearestEdgeX > 10);
      assert.ok(
        minClearance >= 12.5,
        `Plot ${plot.id} at z=${z} too close to road (${minClearance.toFixed(1)}m)`,
      );
    }
  }

  // 3) No Estrada rural house inside any plantation plot
  const roadHouses = doc.houses.filter((h) => h.id.startsWith('road-house-'));
  for (const h of roadHouses) {
    for (const plot of PLANTATION_PLOTS) {
      const inside =
        Math.abs(h.x - plot.centerX) <= plot.width * 0.5 + 3.0 &&
        Math.abs(h.z - plot.centerZ) <= plot.length * 0.5 + 3.0;
      assert.equal(inside, false, `House ${h.id} overlaps plantation plot ${plot.id}`);
    }
    const roadDist = Math.abs(h.x - scenicRoadCenterX(h.z));
    assert.ok(roadDist >= 7.0, `House ${h.id} overlaps scenic road (${roadDist.toFixed(1)}m)`);
  }

  // 4) Key Bairro Avenue -> Estrada -> Festival -> Mata dirt road join continuity
  const aveSeg0 = doc.asphaltRoads.find((r) => r.id === 'bairro-ave-0');
  assert.ok(aveSeg0 && aveSeg0.z - aveSeg0.length * 0.5 <= 94, 'Avenida must connect cleanly to Largo da Entrada');
  const toMata = doc.dirtRoads.find((r) => r.id === 'festival-dirt-to-mata');
  assert.ok(toMata, 'Festival must connect continuously via dirt road into Trilha da Mata');

  // 5) Barraca de Bambu and all Festival stalls must sit cleanly off dirt & asphalt roads
  const festivalRoads = [...doc.asphaltRoads, ...doc.dirtRoads].filter((r) =>
    r.id.startsWith('festival-'),
  );
  const roadRect = (r: (typeof festivalRoads)[number]) => {
    const rot90 = Math.abs(Math.sin(r.rotationY)) > 0.7;
    const hw = (rot90 ? r.length : r.width) * 0.5;
    const hd = (rot90 ? r.width : r.length) * 0.5;
    return {
      minX: r.x - hw,
      maxX: r.x + hw,
      minZ: r.z - hd,
      maxZ: r.z + hd,
    };
  };
  const rectsOverlap = (
    a: { minX: number; maxX: number; minZ: number; maxZ: number },
    b: { minX: number; maxX: number; minZ: number; maxZ: number },
  ) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

  // Include full Barraca de Bambu deck pad (width 8.4 shifted +0.5 in X, depth 5.2)
  const bambooDeck = {
    minX: BAMBOO_SHOP_BOUNDS.centerX + 0.5 - 4.2,
    maxX: BAMBOO_SHOP_BOUNDS.centerX + 0.5 + 4.2,
    minZ: BAMBOO_SHOP_BOUNDS.centerZ - 2.6,
    maxZ: BAMBOO_SHOP_BOUNDS.centerZ + 2.6,
  };
  for (const r of festivalRoads) {
    assert.equal(
      rectsOverlap(bambooDeck, roadRect(r)),
      false,
      `Barraca de Bambu overlaps Festival road ${r.id}`,
    );
  }
  assert.equal(FESTIVAL_TENT_LAYOUTS.length, 12, 'All 12 Festival stalls must be preserved');
  for (const t of FESTIVAL_TENT_LAYOUTS) {
    const tentBox = {
      minX: t.x - 2.05,
      maxX: t.x + 2.05,
      minZ: t.z - 2.05,
      maxZ: t.z + 2.05,
    };
    for (const r of festivalRoads) {
      assert.equal(
        rectsOverlap(tentBox, roadRect(r)),
        false,
        `Festival stall ${t.id} overlaps road ${r.id}`,
      );
    }
    assert.equal(
      rectsOverlap(tentBox, bambooDeck),
      false,
      `Festival stall ${t.id} overlaps Barraca de Bambu`,
    );
  }
});
