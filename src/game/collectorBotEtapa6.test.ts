import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  buildCollectorVehicleMesh,
  CanavialCollectorBotManager,
  COLLECTOR_VEHICLE_CHOICES,
  createCollectorBotSimState,
  isCarPositionSafeAndClear,
  isFootPositionClearOfObstacles,
  stepCollectorBotSimulation,
} from './canavialCollectorBots';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import type { CutKiteEntityState } from './kiteCruzo';
import { createCollectorBotFromPreset } from './mapEditor';
import type { MarimbaCutKiteCandidate } from './marimbaPhysics';
import {
  CANAVIAL_BOUNDS,
  CANAVIAL_CARREADORES,
  estradaCanavialCenterZ,
  getCaneVegetationAt,
} from './pipaoRabioludoLayout';
import type { BoxCollider, CylinderCollider, TreeSpec } from './types';
import { buildDefaultWorldMap } from './worldLayout';

const flatGround = () => 0;

function makeCutKite(
  id: string,
  x: number,
  y: number,
  z: number,
  opts?: { landed?: boolean; trailingMeters?: number },
): CutKiteEntityState {
  const cust = createDefaultCustomizationForModel('tradicional');
  return {
    cutId: id,
    botId: `bot-${id}`,
    botName: `Pipeiro ${id}`,
    modelId: 'tradicional',
    kiteName: `Pipão ${id}`,
    customization: cust,
    rabiolaMeters: 12,
    kiteScale: 2.2,
    lineId: 'linha-comum',
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.35,
    roll: 0,
    cutElapsed: 1.0,
    hasLanded: opts?.landed ?? true,
    collected: false,
    swayPhase: 0.2,
    ageAfterLanding: 2.0,
    trailingLineMeters: opts?.trailingMeters ?? 14,
  };
}

function makeLineArray(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  count = 16,
): Float32Array {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    arr[i * 3] = ax + (bx - ax) * t;
    arr[i * 3 + 1] = ay + (by - ay) * t;
    arr[i * 3 + 2] = az + (bz - az) * t;
  }
  return arr;
}

function pointOnCarreador(idx: number, t: number): { x: number; z: number } {
  const c = CANAVIAL_CARREADORES[idx];
  return {
    x: c.x0 + (c.x1 - c.x0) * t,
    z: c.z0 + (c.z1 - c.z0) * t,
  };
}

test('1. Bot dirige para frente na estrada (nunca de ré pelo percurso) com alinhamento visual correto', () => {
  const scene = new THREE.Scene();
  const startX = 1350;
  const startZ = estradaCanavialCenterZ(startX);
  const nextX = 1365;
  const nextZ = estradaCanavialCenterZ(nextX);
  // Orient F10 preview (+Z local) toward road east direction
  const roadRotY = Math.atan2(nextX - startX, nextZ - startZ);
  const spec = createCollectorBotFromPreset('coletor_pipao_gol', startX, startZ, 0, roadRotY);
  const manager = new CanavialCollectorBotManager(scene, [spec], flatGround, false);

  try {
    assert.equal(manager.slots.length, 1);
    const slot = manager.slots[0];
    const sim = slot.sim;

    let forwardSamples = 0;
    let positiveVelocityDotForward = 0;
    let reverseSamples = 0;

    for (let step = 0; step < 180; step++) {
      const prevX = sim.car.x;
      const prevZ = sim.car.z;
      manager.update({
        dt: 0.05,
        elapsedTime: step * 0.05,
        playerX: sim.car.x,
        playerZ: sim.car.z,
        surfaceHeightAt: flatGround,
        boxColliders: [],
        cylinderColliders: [],
        trees: [],
        cutKites: [],
      });

      const dx = sim.car.x - prevX;
      const dz = sim.car.z - prevZ;
      const moveDist = Math.hypot(dx, dz);
      const fwdX = -Math.sin(sim.car.yaw);
      const fwdZ = -Math.cos(sim.car.yaw);

      if (sim.car.speed > 1.5 && moveDist > 0.04) {
        forwardSamples++;
        const dot = (dx * fwdX + dz * fwdZ) / moveDist;
        if (dot > 0.85) positiveVelocityDotForward++;
      }
      if (sim.car.speed < -0.2) reverseSamples++;

      // Mesh forward is +Z while physics yaw=0 faces -Z -> rotation.y === yaw + Math.PI
      const rotDiff = Math.abs(Math.sin((slot.carVis.group.rotation.y - (sim.car.yaw + Math.PI)) * 0.5));
      assert.ok(rotDiff < 1e-4, 'Carro 3D deve girar exatamente yaw + PI para andar de frente');
      const driverDiff = Math.abs(Math.sin((slot.rig.group.rotation.y - sim.car.yaw) * 0.5));
      assert.ok(driverDiff < 1e-4, 'Motorista sentado deve olhar exatamente para frente (car.yaw)');
    }

    assert.ok(forwardSamples > 80, `Deve dirigir para frente na estrada (amostras=${forwardSamples})`);
    assert.equal(positiveVelocityDotForward, forwardSamples, 'Movimento deve alinhar com a frente do veículo');
    assert.equal(reverseSamples, 0, 'Em estrada livre não deve dirigir de ré');
  } finally {
    manager.dispose();
  }
});

test('2. Bot vira o volante, gira rodas dianteiras em todos os 4 modelos, inclina carroceria e faz curvas suaves', () => {
  // Verify all 4 vehicle models expose strictly 2 front steer pivots + chassisPivot
  for (const choice of COLLECTOR_VEHICLE_CHOICES) {
    const vis = buildCollectorVehicleMesh(choice.kind, '#2563eb');
    assert.equal(
      vis.wheelSteerPivots.length,
      2,
      `Modelo ${choice.kind} deve esterçar exatamente as 2 rodas dianteiras`,
    );
    assert.ok(vis.chassisPivot, `Modelo ${choice.kind} deve possuir chassisPivot para inclinação da carroceria`);
    assert.ok(vis.wheelSpinPivots.length >= 4);
    vis.dispose();
  }

  const scene = new THREE.Scene();
  // Start on Estrada do Canavial before Virada junction so route curves onto a carreador
  const startX = 1485;
  const startZ = estradaCanavialCenterZ(startX);
  const spec = createCollectorBotFromPreset('coletor_pipao_gol', startX, startZ, 0, Math.PI * 0.5);
  spec.vehicleKind = 'gol_g2';
  const manager = new CanavialCollectorBotManager(scene, [spec], flatGround, false);

  try {
    const slot = manager.slots[0];
    // Target kite near Carreador da Virada North to force a curved turn from Estrada onto Carreador
    const targetPt = pointOnCarreador(1, 0.25); // carreador-virada north
    const cut = makeCutKite('curve-kite', targetPt.x + 8, 1.2, targetPt.z);
    const cand: MarimbaCutKiteCandidate = {
      cutState: cut,
      trailingPositions: makeLineArray(cut.x, 1.2, cut.z, targetPt.x + 2, 0.4, targetPt.z, 12),
      trailingNodeCount: 12,
    };

    let maxAbsSteer = 0;
    let maxAbsRoll = 0;
    let maxAbsPitch = 0;
    let maxSteeringWheelZ = 0;
    let maxFrontWheelSteerY = 0;

    for (let step = 0; step < 320; step++) {
      manager.update({
        dt: 0.05,
        elapsedTime: step * 0.05,
        playerX: slot.sim.car.x,
        playerZ: slot.sim.car.z,
        surfaceHeightAt: flatGround,
        boxColliders: [],
        cylinderColliders: [],
        trees: [],
        cutKites: cut.collected ? [] : [cand],
      });

      maxAbsSteer = Math.max(maxAbsSteer, Math.abs(slot.sim.car.steerAngle));
      maxAbsRoll = Math.max(maxAbsRoll, Math.abs(slot.carVis.chassisPivot.rotation.z));
      maxAbsPitch = Math.max(maxAbsPitch, Math.abs(slot.carVis.chassisPivot.rotation.x));
      if (slot.carVis.steeringWheelPivot) {
        maxSteeringWheelZ = Math.max(maxSteeringWheelZ, Math.abs(slot.carVis.steeringWheelPivot.rotation.z));
      }
      for (const wp of slot.carVis.wheelSteerPivots) {
        maxFrontWheelSteerY = Math.max(maxFrontWheelSteerY, Math.abs(wp.rotation.y));
      }
    }

    assert.ok(maxAbsSteer > 0.14, `Deve esterçar nas curvas (steer=${maxAbsSteer.toFixed(3)})`);
    assert.ok(maxFrontWheelSteerY > 0.14, 'Rodas dianteiras devem girar acompanhando a curva');
    assert.ok(maxSteeringWheelZ > 0.25, 'Volante deve girar acompanhando a curva');
    assert.ok(maxAbsRoll > 0.008, 'Carroceria deve inclinar lateralmente (roll) na curva');
    assert.ok(maxAbsPitch > 0.008, 'Carroceria deve responder à aceleração/frenagem (pitch)');
  } finally {
    manager.dispose();
  }
});

test('3. Bot só dá ré quando necessário (bloqueado / manobra apertada) e depois volta a andar para frente', () => {
  const startPt = pointOnCarreador(1, 0.52); // Carreador da Virada (wide clear track)
  const spec = createCollectorBotFromPreset('coletor_pipao_gol', startPt.x, startPt.z, 0, 0);
  const sim = createCollectorBotSimState(spec, flatGround);
  // Point car nose South (+Z) while route wants North (-Z), and place a barrier 1.8m in front so forward turn is blocked
  sim.car.yaw = Math.PI;
  sim.routeWaypoints = [
    { x: startPt.x, z: startPt.z - 28 },
    { x: startPt.x, z: startPt.z - 65 },
  ];
  sim.routeCursor = 0;

  const frontBarrier: BoxCollider[] = [
    {
      id: 'tight-front-wall',
      minX: startPt.x - 2.6,
      maxX: startPt.x + 2.6,
      minY: 0,
      maxY: 3.5,
      minZ: startPt.z + 1.4,
      maxZ: startPt.z + 2.6,
    },
  ];

  let reverseEntered = false;
  let negativeSpeedObserved = false;
  let resumedForwardAfterReverse = false;
  let minSpeed = 0;
  let maxSpeedAfterReverse = 0;

  for (let step = 0; step < 360; step++) {
    stepCollectorBotSimulation(sim, {
      dt: 0.05,
      elapsedTime: step * 0.05,
      surfaceHeightAt: flatGround,
      boxColliders: frontBarrier,
      cylinderColliders: [],
      trees: [],
      cutKites: [],
    });

    if (sim.car.maneuverMode === 'reverse') reverseEntered = true;
    if (sim.car.speed < -0.5) negativeSpeedObserved = true;
    minSpeed = Math.min(minSpeed, sim.car.speed);

    if (reverseEntered && sim.car.maneuverMode === 'forward' && sim.car.speed > 2.5) {
      resumedForwardAfterReverse = true;
      maxSpeedAfterReverse = Math.max(maxSpeedAfterReverse, sim.car.speed);
    }
  }

  assert.equal(reverseEntered, true, 'Deve engatar ré quando frente está bloqueada e rota exige manobra');
  assert.equal(negativeSpeedObserved, true, `Velocidade negativa durante ré (min=${minSpeed.toFixed(2)})`);
  assert.equal(
    resumedForwardAfterReverse,
    true,
    `Após manobra de ré deve voltar a dirigir para frente (vel=${maxSpeedAfterReverse.toFixed(2)})`,
  );
});

test('4. Bot entra no canavial pelos carreadores sem atravessar cana ou obstáculos', () => {
  // Spawn outside Canavial on Estrada do Canavial (west of CANAVIAL_BOUNDS.minX = 1120)
  const startX = 1040;
  const startZ = estradaCanavialCenterZ(startX);
  const spec = createCollectorBotFromPreset('coletor_pipao_gol', startX, startZ, 0, Math.PI * 0.5);
  const sim = createCollectorBotSimState(spec, flatGround);

  // Place a lost kite deep inside Canavial along Carreador Oeste / Norte
  const caneNode = pointOnCarreador(0, 0.35);
  const cut = makeCutKite('deep-cane-kite', caneNode.x + 8, 1.3, caneNode.z);
  const cand: MarimbaCutKiteCandidate = {
    cutState: cut,
    trailingPositions: makeLineArray(cut.x, 1.3, cut.z, caneNode.x + 2.5, 0.5, caneNode.z, 14),
    trailingNodeCount: 14,
  };

  let enteredCanavial = false;
  let reachedCarreador = false;

  for (let step = 0; step < 1200; step++) {
    stepCollectorBotSimulation(sim, {
      dt: 0.05,
      elapsedTime: step * 0.05,
      surfaceHeightAt: flatGround,
      boxColliders: [],
      cylinderColliders: [],
      trees: [],
      cutKites: cut.collected ? [] : [cand],
      onCutKiteCollected: () => {
        cut.collected = true;
      },
    });

    assert.equal(
      isCarPositionSafeAndClear(sim.car.x, sim.car.z, 0, [], []),
      true,
      `Carro não pode invadir cana fechada em (${sim.car.x.toFixed(1)}, ${sim.car.z.toFixed(1)})`,
    );

    if (
      sim.car.x >= CANAVIAL_BOUNDS.minX + 40 &&
      sim.car.x <= CANAVIAL_BOUNDS.maxX &&
      sim.car.z >= CANAVIAL_BOUNDS.minZ &&
      sim.car.z <= CANAVIAL_BOUNDS.maxZ
    ) {
      enteredCanavial = true;
    }
    if (sim.car.x >= 1230 && Math.abs(sim.car.z - caneNode.z) < 95) {
      reachedCarreador = true;
      break;
    }
  }

  assert.equal(enteredCanavial, true, 'Bot deve entrar no Canavial saindo da estrada');
  assert.equal(reachedCarreador, true, 'Bot deve navegar pelos carreadores até a área do pipão');
});

test('5, 6, 7 & 8. Bot localiza pipão avoado, estaciona fora da passagem, sai pela porta, caminha desviando e recupera SOMENTE com marimba real', () => {
  const roadX = 1495;
  const roadZ = estradaCanavialCenterZ(roadX);
  const spec = createCollectorBotFromPreset('coletor_pipao_gol', roadX, roadZ, 0, Math.PI * 0.5);
  spec.vehicleKind = 'sedan';
  const sim = createCollectorBotSimState(spec, flatGround);

  // Locate a clear pocket just off road inside Canavial
  let kiteX = 1522;
  let kiteZ = estradaCanavialCenterZ(kiteX) + 22;
  for (let pz = estradaCanavialCenterZ(kiteX) + 14; pz <= estradaCanavialCenterZ(kiteX) + 65; pz += 2) {
    if (!getCaneVegetationAt(kiteX, pz).inCane) {
      kiteZ = pz;
      break;
    }
  }
  const boxes: BoxCollider[] = [
    { id: 'block-path', minX: 1510, maxX: 1514, minY: 0, maxY: 3, minZ: roadZ + 7, maxZ: roadZ + 11 },
  ];
  const cyls: CylinderCollider[] = [
    { id: 'pole-1', x: 1518, z: roadZ + 12, radius: 0.9, minY: 0, maxY: 6 },
  ];
  const trees: TreeSpec[] = [];

  // Place cut kite 35m away initially, verify NO collect before marimba throw/hook!
  const cut = makeCutKite('etapa6-kite-real', kiteX, 1.4, kiteZ);
  const cand: MarimbaCutKiteCandidate = {
    cutState: cut,
    trailingPositions: makeLineArray(cut.x, 1.4, cut.z, cut.x - 4.5, 0.45, cut.z - 2.0, 14),
    trailingNodeCount: 14,
  };

  let locatedTarget = false;
  let parkedSafely = false;
  let exitedSmoothly = false;
  let walkedToKite = false;
  let threwMarimba = false;
  let snaggedPhysicalSegment = false;
  let collectedViaMarimba = false;
  let prevPersonX = sim.personX;
  let prevPersonZ = sim.personZ;
  let wasOutside = false;

  for (let step = 0; step < 2000; step++) {
    const hook = stepCollectorBotSimulation(sim, {
      dt: 0.05,
      elapsedTime: step * 0.05,
      surfaceHeightAt: flatGround,
      boxColliders: boxes,
      cylinderColliders: cyls,
      trees,
      cutKites: cut.collected ? [] : [cand],
      onCutKiteCollected: () => {
        // Must ONLY collect when marimba physically reeled the hooked kite in!
        assert.equal(threwMarimba, true, 'Proibido recuperar sem lançar marimba');
        assert.equal(snaggedPhysicalSegment, true, 'Proibido recuperar sem contato físico na linha/rabiola');
        collectedViaMarimba = true;
        cut.collected = true;
      },
    });

    if (sim.phase === 'driving_to_park' && sim.targetCutId === cut.cutId) {
      locatedTarget = true;
    }
    if (sim.phase === 'exiting_car') {
      parkedSafely = isCarPositionSafeAndClear(sim.car.x, sim.car.z, 0, boxes, cyls, undefined, undefined, trees);
      assert.equal(parkedSafely, true, 'Carro estacionado deve estar livre de obstáculos');
      assert.equal(sim.car.speed, 0, 'Carro deve parar antes de abrir porta e sair');
      exitedSmoothly = true;
    }
    if (!sim.isInsideCar && wasOutside) {
      const footDelta = Math.hypot(sim.personX - prevPersonX, sim.personZ - prevPersonZ);
      assert.ok(footDelta < 0.7, `Saída/caminhada sem teleporte (delta=${footDelta.toFixed(2)}m)`);
      assert.equal(
        isFootPositionClearOfObstacles(sim.personX, sim.personZ, 0, boxes, cyls, 0.25, trees),
        true,
        'Pedestre deve desviar de caixas, postes e cana fechada',
      );
    }
    if (sim.phase === 'walking_to_target') walkedToKite = true;
    if (sim.phase === 'throwing_marimba') threwMarimba = true;
    if (sim.marimba.phase === 'snagged_target' || hook) snaggedPhysicalSegment = true;

    wasOutside = !sim.isInsideCar;
    prevPersonX = sim.personX;
    prevPersonZ = sim.personZ;

    if (collectedViaMarimba && sim.isInsideCar && sim.phase === 'driving_patrol') break;
  }

  assert.equal(locatedTarget, true, '5. Bot deve localizar pipão perdido');
  assert.equal(parkedSafely, true, '6. Bot deve estacionar em local seguro');
  assert.equal(exitedSmoothly, true, '6. Bot deve sair do carro com animação suave');
  assert.equal(walkedToKite, true, '7. Bot deve caminhar até a pipa');
  assert.equal(threwMarimba, true, '8. Bot deve arremessar a marimba');
  assert.equal(snaggedPhysicalSegment, true, '8. Bot deve detectar contato físico real da marimba');
  assert.equal(collectedViaMarimba, true, '8. Bot deve concluir recuperação física da pipa');
});

test('9. Bot erra arremesso inicial da marimba (obstáculo/desvio) e tenta novamente até recuperar', () => {
  const carreador = CANAVIAL_CARREADORES[1]; // Carreador da Virada (width 7.2m, clear north-south track)
  const tKite = 0.35;
  const kiteX = carreador.x0 + (carreador.x1 - carreador.x0) * tKite;
  const kiteZ = carreador.z0 + (carreador.z1 - carreador.z0) * tKite;
  const botZ = kiteZ - 11.0;
  const botX = kiteX - 0.8;
  assert.equal(getCaneVegetationAt(botX, botZ).inCane, false, 'Bot deve iniciar em solo livre no carreador');
  assert.equal(getCaneVegetationAt(kiteX, kiteZ).inCane, false, 'Pipão de teste acessível no carreador');

  const spec = createCollectorBotFromPreset('coletor_pipao_gol', botX, botZ, 0, 0);
  spec.marimbaSpecId = 'marimba-carretel-pro';
  const sim = createCollectorBotSimState(spec, flatGround);

  const cut = makeCutKite('retry-kite', kiteX, 1.35, kiteZ);
  const cand: MarimbaCutKiteCandidate = {
    cutState: cut,
    trailingPositions: makeLineArray(kiteX, 1.35, kiteZ, kiteX + 1.2, 0.45, kiteZ + 4.5, 14),
    trailingNodeCount: 14,
  };

  // Blocking pillar directly between bot and kite so initial throw hits obstacle, forcing reel + flank + retry
  const deflectBox: BoxCollider[] = [
    {
      id: 'deflect-post',
      minX: kiteX - 1.1,
      maxX: kiteX + 0.5,
      minY: 0,
      maxY: 3.4,
      minZ: kiteZ - 6.0,
      maxZ: kiteZ - 5.2,
    },
  ];

  sim.isInsideCar = false;
  sim.phase = 'aiming_marimba';
  sim.targetCutId = cut.cutId;
  sim.targetAimPoint = { x: kiteX, y: 1.35, z: kiteZ };
  sim.personX = botX;
  sim.personZ = botZ;
  sim.personY = 0;

  let maxThrowAttempts = 0;
  let sawReelRetry = false;
  let collected = false;

  for (let step = 0; step < 1200; step++) {
    stepCollectorBotSimulation(sim, {
      dt: 0.05,
      elapsedTime: step * 0.05,
      surfaceHeightAt: flatGround,
      boxColliders: deflectBox,
      cylinderColliders: [],
      trees: [],
      cutKites: cut.collected ? [] : [cand],
      onCutKiteCollected: () => {
        collected = true;
        cut.collected = true;
      },
    });
    maxThrowAttempts = Math.max(maxThrowAttempts, sim.throwAttempts);
    if (sim.marimba.phase === 'reeling' && !collected) sawReelRetry = true;
    if (collected) break;
  }

  assert.ok(maxThrowAttempts >= 2, `Bot deve tentar novamente após erro (tentativas=${maxThrowAttempts})`);
  assert.equal(sawReelRetry, true, 'Após errar ou bater em obstáculo, deve recolher a marimba antes de tentar novamente');
  assert.equal(collected, true, 'Bot deve conseguir recuperar após ajustar posição/arremesso');
});

test('10. Múltiplos bots coletores colocados manualmente pelo editor F10 trabalham juntos evitando colisões e dividindo pipões', () => {
  // Verify zero automatic collectors in default map
  const defaultMap = buildDefaultWorldMap();
  assert.equal((defaultMap.collectorBots ?? []).length, 0, 'Mapa padrão não deve criar coletores automáticos');

  const scene = new THREE.Scene();
  const zA = estradaCanavialCenterZ(1440);
  const zB = estradaCanavialCenterZ(1470);
  const specA = createCollectorBotFromPreset('coletor_pipao_gol', 1440, zA, 0, Math.PI * 0.5);
  specA.id = 'f10-col-a';
  specA.vehicleKind = 'gol_g2';
  const specB = createCollectorBotFromPreset('coletor_pipao_gol', 1470, zB, 0, -Math.PI * 0.5);
  specB.id = 'f10-col-b';
  specB.vehicleKind = 'van';

  const manager = new CanavialCollectorBotManager(scene, [specA, specB], flatGround, false);
  try {
    const cut1 = makeCutKite('multi-k1', 1435, 1.3, zA + 10);
    const cut2 = makeCutKite('multi-k2', 1495, 1.3, estradaCanavialCenterZ(1495) + 10);
    const cands: MarimbaCutKiteCandidate[] = [
      {
        cutState: cut1,
        trailingPositions: makeLineArray(cut1.x, 1.3, cut1.z, cut1.x - 4, 0.4, cut1.z - 2, 12),
        trailingNodeCount: 12,
      },
      {
        cutState: cut2,
        trailingPositions: makeLineArray(cut2.x, 1.3, cut2.z, cut2.x - 4, 0.4, cut2.z - 2, 12),
        trailingNodeCount: 12,
      },
    ];

    let minCarSeparation = Infinity;
    let distinctTargetsObserved = false;
    const collectedIds = new Set<string>();

    for (let step = 0; step < 1800; step++) {
      const active = cands.filter((c) => !c.cutState.collected);
      manager.update({
        dt: 0.05,
        elapsedTime: step * 0.05,
        playerX: 1460,
        playerZ: zA,
        surfaceHeightAt: flatGround,
        boxColliders: [],
        cylinderColliders: [],
        trees: [],
        cutKites: active,
        onCutKiteCollected: (id) => {
          collectedIds.add(id);
          const found = cands.find((c) => c.cutState.cutId === id);
          if (found) found.cutState.collected = true;
        },
      });

      const simA = manager.slots[0].sim;
      const simB = manager.slots[1].sim;
      const sep = Math.hypot(simA.car.x - simB.car.x, simA.car.z - simB.car.z);
      minCarSeparation = Math.min(minCarSeparation, sep);

      if (
        simA.targetCutId &&
        simB.targetCutId &&
        !cut1.collected &&
        !cut2.collected &&
        simA.targetCutId !== simB.targetCutId
      ) {
        distinctTargetsObserved = true;
      }

      if (collectedIds.size === 2) break;
    }

    assert.equal(distinctTargetsObserved, true, 'Dois bots não devem disputar a mesma pipa quando há outras disponíveis');
    assert.ok(minCarSeparation >= 2.6, `Carros não devem colidir/atravessar um ao outro (distMin=${minCarSeparation.toFixed(2)}m)`);
    assert.equal(collectedIds.size, 2, 'Ambos os pipões devem ser recuperados simultaneamente pelos coletores');
  } finally {
    manager.dispose();
  }
});
