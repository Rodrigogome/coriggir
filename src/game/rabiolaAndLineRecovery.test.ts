import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { WorldObstacleSnagIndex } from './obstacleSnag';
import { KiteRabiola } from './kiteRabiola';
import {
  applyObstacleSnagToFlyingKite,
  createInitialKiteState,
  initKitePhysicsFromRecoveredVoada,
  stepKitePhysics,
} from './kitePhysics';
import {
  applyObstacleSnagToCutKite,
  findNearestGrabbableTrailingLine,
  isCutKiteSnagged,
  type CutKiteEntityState,
} from './kiteCruzo';
import { CutTrailingLineSim, type PowerWireSpan } from './kiteLine';
import { resolveTActionDecision } from './recoveredLine';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import type { PlayerState, TreeSpec } from './types';

const flatGround = () => 0;

function makePlayer(x = 0, y = 0, z = 0): PlayerState {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    isGrounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };
}

function makeSnaggedCutKite(opts: {
  cutId: string;
  x: number;
  y: number;
  z: number;
  snagKind: CutKiteEntityState['snagKind'];
  snagPartLabel: string;
  snagNormal?: { x: number; y: number; z: number };
  snagTangent?: { x: number; y: number; z: number } | null;
  snagResistance?: number;
  trailingLineMeters?: number;
}): CutKiteEntityState {
  return {
    cutId: opts.cutId,
    botId: 'bot-1',
    botName: 'Pipeiro',
    modelId: 'tradicional',
    kiteName: `Pipa ${opts.cutId}`,
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 6,
    kiteScale: 2.2,
    lineId: 'linha-zorvex',
    lineColorHex: 0x1d4ed8,
    x: opts.x,
    y: opts.y,
    z: opts.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.1,
    roll: 0,
    cutElapsed: 1.5,
    hasLanded: false,
    ageAfterLanding: 0,
    collected: false,
    swayPhase: 0,
    fromPlayer: false,
    trailingLineMeters: opts.trailingLineMeters ?? 14,
    voadaStability: 0.72,
    obstacleSnagged: true,
    snagKind: opts.snagKind,
    snagBy: 'body',
    snagObstacleId: `obs-${opts.cutId}`,
    snagPartLabel: opts.snagPartLabel,
    snagAnchor: { x: opts.x, y: opts.y, z: opts.z },
    snagNormal: opts.snagNormal ?? { x: 0, y: 1, z: 0 },
    snagTangent: opts.snagTangent ?? null,
    snagResistance: opts.snagResistance ?? 0.9,
    snagWindLoad: 0,
    snagHeightAboveGround: opts.y,
  };
}

function buildPolylineArray(points: Array<[number, number, number]>): Float32Array {
  const arr = new Float32Array(points.length * 3);
  for (let i = 0; i < points.length; i++) {
    arr[i * 3] = points[i][0];
    arr[i * 3 + 1] = points[i][1];
    arr[i * 3 + 2] = points[i][2];
  }
  return arr;
}

test('1. Rabiola passando por galhos e copa desliza suavemente sem teleporte nem enganchar', () => {
  const tree: TreeSpec = { id: 'tree-canopy-1', x: 0, z: 0, kind: 'mango', scale: 1.35, rotationY: 0.2 };
  const index = new WorldObstacleSnagIndex({ trees: [tree], groundHeightFn: flatGround });
  const rabiola = new KiteRabiola({ totalLengthMeters: 7.0, performanceProfile: 'player', randomSeed: 101 });
  const anchor = new THREE.Vector3(-5.0, 5.1, 0.2);
  rabiola.resetAt(anchor, new THREE.Vector3(-1, -0.3, 0));

  const prev = new Float32Array(rabiola.getSpinePositions());
  let maxStepNearCanopy = 0;
  const dt = 1 / 60;
  for (let i = 0; i < 300; i++) {
    const t = i * dt;
    anchor.x = -5.0 + t * 3.5;
    rabiola.update(
      anchor,
      { windX: 2.1, windY: 0.04, windZ: 0.1, kiteVx: 3.5, kiteVy: 0, kiteVz: 0, desbiquePulse: 0, isPulling: true, obstacleResolver: index.rabiolaResolver },
      t,
      dt,
      flatGround,
      null,
      true,
    );
    const pos = rabiola.getSpinePositions();
    for (let n = 0; n < rabiola.getSpineCount(); n++) {
      const k = n * 3;
      const d = Math.hypot(pos[k] - prev[k], pos[k + 1] - prev[k + 1], pos[k + 2] - prev[k + 2]);
      if (i > 2 && Math.hypot(pos[k], pos[k + 2]) < 2.6 && d > maxStepNearCanopy) maxStepNearCanopy = d;
    }
    prev.set(pos);
  }
  const pos = rabiola.getSpinePositions();
  const tipX = pos[(rabiola.getSpineCount() - 1) * 3];
  assert.ok(maxStepNearCanopy < 0.65, `Deslizamento suave sem teleporte (max=${maxStepNearCanopy.toFixed(3)}m)`);
  assert.ok(tipX > anchor.x - 8.5, `Rabiola deve sair livre dos galhos/copa (tipX=${tipX.toFixed(2)}, anchorX=${anchor.x.toFixed(2)})`);
  rabiola.dispose();
});

test('2. Rabiola encostando no tronco contorna a superfície sem atravessar nem ficar travada', () => {
  const tree: TreeSpec = { id: 'tree-trunk-1', x: 0, z: 0, kind: 'ipe', scale: 1.5, rotationY: 0 };
  const index = new WorldObstacleSnagIndex({ trees: [tree], groundHeightFn: flatGround });
  const rabiola = new KiteRabiola({ totalLengthMeters: 5.5, performanceProfile: 'player', randomSeed: 202 });
  const anchor = new THREE.Vector3(-2.5, 2.2, 0.05);
  rabiola.resetAt(anchor, new THREE.Vector3(-1, -0.2, 0));

  const trunkCaps = index.capsules.filter((c) => c.kind === 'tree_branch' && c.solid);
  assert.ok(trunkCaps.length >= 1);
  let maxTrunkPen = 0;
  const dt = 1 / 60;
  for (let i = 0; i < 220; i++) {
    const t = i * dt;
    anchor.x = -2.5 + t * 2.8;
    rabiola.update(
      anchor,
      { windX: 1.8, windY: 0, windZ: 0.08, kiteVx: 2.8, kiteVy: 0, kiteVz: 0, desbiquePulse: 0, isPulling: false, obstacleResolver: index.rabiolaResolver },
      t,
      dt,
      flatGround,
      null,
      true,
    );
    const pos = rabiola.getSpinePositions();
    for (let n = 0; n < rabiola.getSpineCount(); n++) {
      const x = pos[n * 3];
      const y = pos[n * 3 + 1];
      const z = pos[n * 3 + 2];
      for (const cap of trunkCaps) {
        const vx = cap.bx - cap.ax;
        const vy = cap.by - cap.ay;
        const vz = cap.bz - cap.az;
        const lenSq = vx * vx + vy * vy + vz * vz || 1;
        const tProj = Math.max(0, Math.min(1, ((x - cap.ax) * vx + (y - cap.ay) * vy + (z - cap.az) * vz) / lenSq));
        const cx = cap.ax + vx * tProj;
        const cy = cap.ay + vy * tProj;
        const cz = cap.az + vz * tProj;
        const pen = cap.radius - Math.hypot(x - cx, y - cy, z - cz);
        if (pen > maxTrunkPen) maxTrunkPen = pen;
      }
    }
  }
  const finalTipX = rabiola.getSpinePositions()[(rabiola.getSpineCount() - 1) * 3];
  assert.ok(maxTrunkPen <= 0.04, `Rabiola não deve penetrar no tronco (maxPen=${maxTrunkPen.toFixed(4)}m)`);
  assert.ok(finalTipX > anchor.x - 6.5, 'Rabiola deve contornar o tronco e seguir a pipa');
  rabiola.dispose();
});

test('3 & 4. Pipa presa no fio elétrico permite aproximação e recuperação física com [T] sem teleporte nem remover o fio', () => {
  const wire: PowerWireSpan = { ax: -10, ay: 7.5, az: -6, mx: 0, my: 7.0, mz: -6, bx: 10, by: 7.5, bz: -6 };
  const index = new WorldObstacleSnagIndex({ powerWireSpans: [wire], groundHeightFn: flatGround });
  const player = makePlayer(0, 0, 0);

  const wireCut = makeSnaggedCutKite({
    cutId: 'wire-cut-1',
    x: 0,
    y: 7.05,
    z: -6,
    snagKind: 'power_wire',
    snagPartLabel: 'fio elétrico',
    snagNormal: { x: 0, y: 1, z: 0 },
    snagTangent: { x: 1, y: 0, z: 0 },
    trailingLineMeters: 12,
  });

  // Trailing line descends from wire down to player's reachable height
  const trail = buildPolylineArray([
    [0, 7.05, -6],
    [0, 4.2, -3.2],
    [0, 1.35, -0.4],
  ]);
  const match = findNearestGrabbableTrailingLine(
    player,
    [{ cutState: wireCut, trailingPositions: trail, trailingNodeCount: 3, trailingLengthMeters: 12 }],
    { obstacleIndex: index },
  );
  assert.ok(match, 'Linha caída do fio elétrico deve estar alcançável com [T]');

  const decision = resolveTActionDecision({
    isFlyingKite: false,
    isHoldingRecoveredLine: false,
    nearbyMatch: match,
    nearbySnaggedKite: wireCut,
  });
  assert.equal(decision.action, 'grab', 'Ação [T] deve permitir pegar linha presa no fio');

  const kp = createInitialKiteState(player);
  initKitePhysicsFromRecoveredVoada(kp, player, wireCut, 12, flatGround);
  assert.equal(kp.x, wireCut.x, 'Não deve teleportar pipa no eixo X ao pegar a linha');
  assert.equal(kp.y, wireCut.y, 'Não deve teleportar pipa no eixo Y ao pegar a linha');
  assert.equal(kp.obstacleSnagged, true, 'Pipa continua presa no fio até ser puxada fisicamente');

  const startX = kp.x;
  let released = false;
  for (let i = 0; i < 160; i++) {
    const res = stepKitePhysics(
      kp,
      player,
      { isPulling: false, isRecoveryPull: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.02,
      0.02,
      flatGround,
    );
    if (res.snagReleased) {
      released = true;
      break;
    }
  }
  assert.equal(released, true, 'Segurar [T] deve deslizar e soltar a pipa do fio sem arrebentar a linha');
  assert.equal(kp.obstacleSnagged, false);
  assert.ok(Math.abs(kp.x - startX) > 0.1 || kp.z > -6, 'Pipa deve reagir deslizando ao longo do fio/puxada');
  assert.ok(index.wires.length > 0, 'Fio elétrico do cenário permanece intacto');
});

test('5. Pipa presa no telhado com linha caída sobre a construção permite recuperação com [T]', () => {
  const index = new WorldObstacleSnagIndex({
    walls: [
      {
        id: 'house-roof-1',
        x: 0,
        z: -5,
        baseY: 0,
        length: 8,
        height: 4.2,
        thickness: 6,
        rotationY: 0,
        style: 'alvenaria',
        color: '#cccccc',
      },
    ],
    groundHeightFn: flatGround,
  });

  // Simulate trailing line draping over roof edge (-2) down to street (z = +0.5)
  const sim = new CutTrailingLineSim(10);
  const kitePos = { x: 0, y: 4.5, z: -5.5 };
  sim.resetHanging(kitePos, { x: 0, y: 0, z: 2.5 }, 10);
  for (let i = 0; i < 60; i++) {
    sim.step(kitePos, { x: 0, y: 0, z: 2.5 }, i * 0.02, 0.02, flatGround, false, null, null, index);
  }
  // Verify trailing line stays on/above roof instead of cutting straight underground through box
  let insideBox = false;
  for (let n = 0; n < sim.nodeCount; n++) {
    const x = sim.positions[n * 3];
    const y = sim.positions[n * 3 + 1];
    const z = sim.positions[n * 3 + 2];
    if (x > -3.9 && x < 3.9 && z > -7.9 && z < -2.1 && y < 4.1) insideBox = true;
  }
  assert.equal(insideBox, false, 'Linha pendente não deve atravessar o telhado/casa por dentro');

  const roofCut = makeSnaggedCutKite({
    cutId: 'roof-cut-1',
    x: 0,
    y: 4.5,
    z: -5.5,
    snagKind: 'roof',
    snagPartLabel: 'telhado',
    snagNormal: { x: 0, y: 1, z: 0 },
    trailingLineMeters: 10,
  });
  const drapedTrail = buildPolylineArray([
    [0, 4.5, -5.5],
    [0, 4.28, -2.0],
    [0, 1.4, -0.4],
  ]);
  const playerAtStreet = makePlayer(0, 0, 0.2);
  const match = findNearestGrabbableTrailingLine(
    playerAtStreet,
    [{ cutState: roofCut, trailingPositions: drapedTrail, trailingNodeCount: 3, trailingLengthMeters: 10 }],
    { obstacleIndex: index },
  );
  assert.ok(match, 'Jogador na rua deve alcançar a ponta da linha caída do telhado com [T]');

  const kp = createInitialKiteState(playerAtStreet);
  initKitePhysicsFromRecoveredVoada(kp, playerAtStreet, roofCut, 10, flatGround);
  const initialZ = kp.z;
  let freed = false;
  for (let i = 0; i < 160; i++) {
    const r = stepKitePhysics(
      kp,
      playerAtStreet,
      { isPulling: false, isRecoveryPull: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.02,
      0.02,
      flatGround,
    );
    if (r.snagReleased) {
      freed = true;
      break;
    }
  }
  assert.equal(freed, true, 'Segurar [T] deve puxar e soltar a pipa presa no telhado');
  assert.ok(kp.z > initialZ, 'Pipa deve deslizar na direção da borda/jogador durante a puxada');
});

test('6. Pipa presa em prédio/muro bloqueia pega através da parede sólida e aceita trecho acessível pelo lado aberto', () => {
  const index = new WorldObstacleSnagIndex({
    walls: [
      {
        id: 'building-wall-1',
        x: 0,
        z: -2.25,
        baseY: 0,
        length: 10,
        height: 6.0,
        thickness: 1.5,
        rotationY: 0,
        style: 'alvenaria',
        color: '#cccccc',
      },
    ],
    groundHeightFn: flatGround,
  });

  const buildingCut = makeSnaggedCutKite({
    cutId: 'wall-cut-1',
    x: 0,
    y: 6.2,
    z: -2.2,
    snagKind: 'wall',
    snagPartLabel: 'prédio',
    snagNormal: { x: 0, y: 0, z: 1 },
    trailingLineMeters: 11,
  });

  // Trailing line hangs down on the -Z side (z = -3.8), while player stands on opposite +Z side (z = -0.3) separated by solid wall
  const northSideTrail = buildPolylineArray([
    [0, 6.2, -2.2],
    [0, 3.0, -3.5],
    [0, 1.3, -3.2],
  ]);
  const blockedPlayer = makePlayer(0, 0, -0.9);
  const blockedMatch = findNearestGrabbableTrailingLine(
    blockedPlayer,
    [{ cutState: buildingCut, trailingPositions: northSideTrail, trailingNodeCount: 3, trailingLengthMeters: 11 }],
    { obstacleIndex: index },
  );
  assert.equal(blockedMatch, null, 'Parede sólida do prédio entre jogador e linha deve bloquear alcance');

  // Player moves to open north side of the wall where the line actually hangs
  const openPlayer = makePlayer(0, 0, -4.1);
  const openMatch = findNearestGrabbableTrailingLine(
    openPlayer,
    [{ cutState: buildingCut, trailingPositions: northSideTrail, trailingNodeCount: 3, trailingLengthMeters: 11 }],
    { obstacleIndex: index },
  );
  assert.ok(openMatch, 'Jogador no lado acessível do prédio deve conseguir pegar a linha com [T]');
});

test('7 & 8. Sistema de alcance e altura aceita trecho baixo/acessível, escolhe o mais acessível e rejeita linha alta/distante', () => {
  const player = makePlayer(0, 0, 0);
  const highSnagCut = makeSnaggedCutKite({
    cutId: 'height-cut-1',
    x: 0,
    y: 9.0,
    z: -5,
    snagKind: 'balcony_eave',
    snagPartLabel: 'sacada',
  });

  // Test 8: Line stays too high (y >= 3.2m everywhere near player) -> rejected
  const unreachableTrail = buildPolylineArray([
    [0, 9.0, -5],
    [0, 5.2, -2.5],
    [0, 3.1, 0.0],
  ]);
  const highRes = findNearestGrabbableTrailingLine(player, [
    { cutState: highSnagCut, trailingPositions: unreachableTrail, trailingNodeCount: 3, trailingLengthMeters: 12 },
  ]);
  assert.equal(highRes, null, 'Trecho alto acima do alcance do jogador (3.1m) não deve exibir [T]');

  const highDecision = resolveTActionDecision({
    isFlyingKite: false,
    isHoldingRecoveredLine: false,
    nearbyMatch: highRes,
    nearbySnaggedKite: null,
  });
  assert.equal(highDecision.action, 'none_nearby');

  // Test 7: Two reachable lines — lower chest-height segment should beat awkward near-top stretch
  const lowerCut = makeSnaggedCutKite({ cutId: 'low-accessible', x: 0, y: 8.0, z: -4, snagKind: 'roof', snagPartLabel: 'telhado' });
  const upperCut = makeSnaggedCutKite({ cutId: 'high-marginal', x: 1, y: 8.0, z: -4, snagKind: 'roof', snagPartLabel: 'telhado' });
  const lowerTrail = buildPolylineArray([
    [0, 8.0, -4],
    [0, 1.3, -1.2],
  ]);
  const upperMarginTrail = buildPolylineArray([
    [1, 8.0, -4],
    [0.1, 2.28, -0.5],
  ]);
  const bestMatch = findNearestGrabbableTrailingLine(player, [
    { cutState: upperCut, trailingPositions: upperMarginTrail, trailingNodeCount: 2, trailingLengthMeters: 10 },
    { cutState: lowerCut, trailingPositions: lowerTrail, trailingNodeCount: 2, trailingLengthMeters: 10 },
  ]);
  assert.ok(bestMatch, 'Trecho acessível em altura natural deve ser detectado');
  assert.equal(bestMatch.cutState.cutId, 'low-accessible', 'Deve priorizar o trecho mais acessível entre múltiplos candidatos');
});

test('9 & 10. Segurar e soltar [T] pausa/retoma a recuperação progressivamente sem teleporte e pipa reage com física natural', () => {
  const player = makePlayer(0, 0, 8);
  const roofCut = makeSnaggedCutKite({
    cutId: 'hold-release-1',
    x: 0,
    y: 6.5,
    z: 0,
    snagKind: 'roof',
    snagPartLabel: 'telhado',
    snagNormal: { x: 0, y: 1, z: 0 },
    snagResistance: 1.0,
    trailingLineMeters: 16,
  });

  const kp = createInitialKiteState(player);
  initKitePhysicsFromRecoveredVoada(kp, player, roofCut, 16, flatGround);

  // Hold T briefly (partial pull — not enough to free yet)
  for (let i = 0; i < 20; i++) {
    stepKitePhysics(
      kp,
      player,
      { isPulling: false, isRecoveryPull: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.02,
      0.02,
      flatGround,
    );
  }
  const progressAfterHold1 = kp.snagWindLoad ?? 0;
  const anchorAfterHold1 = { ...kp.snagAnchor! };
  assert.ok(progressAfterHold1 > 0.3, 'Segurar T acumula tensão/deslizamento progressivo');
  assert.equal(kp.obstacleSnagged, true);

  // Release T: must stop pulling without breaking/teleporting and preserve partial progress
  const posOnRelease = { x: kp.x, y: kp.y, z: kp.z };
  for (let i = 20; i < 45; i++) {
    stepKitePhysics(
      kp,
      player,
      { isPulling: false, isRecoveryPull: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.02,
      0.02,
      flatGround,
    );
  }
  assert.equal(kp.mode, 'flying');
  assert.ok((kp.snagWindLoad ?? 0) >= progressAfterHold1, 'Soltar T preserva progresso sem resetar ou quebrar');
  assert.ok(Math.hypot(kp.x - posOnRelease.x, kp.y - posOnRelease.y, kp.z - posOnRelease.z) < 0.8, 'Soltar T não teleporta a pipa');
  assert.ok(Math.hypot(kp.snagAnchor!.x - anchorAfterHold1.x, kp.snagAnchor!.z - anchorAfterHold1.z) < 0.05, 'Soltar T interrompe o deslizamento no obstáculo');

  // Hold T again until freed, then verify natural pull + release into free glide
  let released = false;
  for (let i = 45; i < 180; i++) {
    const step = stepKitePhysics(
      kp,
      player,
      { isPulling: false, isRecoveryPull: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.02,
      0.02,
      flatGround,
    );
    if (step.snagReleased) {
      released = true;
      break;
    }
  }
  assert.equal(released, true, 'Retomar [T] completa a liberação física da pipa');
  assert.equal(kp.obstacleSnagged, false);

  // Continue holding T briefly after freeing: line reels smoothly toward player
  const distAtFree = Math.hypot(kp.x - player.x, kp.y - player.y, kp.z - player.z);
  const lenAtFree = kp.lineLength;
  for (let i = 180; i < 230; i++) {
    stepKitePhysics(
      kp,
      player,
      { isPulling: false, isRecoveryPull: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.02,
      0.02,
      flatGround,
    );
  }
  assert.ok(kp.lineLength < lenAtFree - 0.5, 'Segurar T continua recolhendo a linha em direção ao jogador');
  const distAfterPull = Math.hypot(kp.x - player.x, kp.y - player.y, kp.z - player.z);
  assert.ok(distAfterPull <= distAtFree + 0.5, 'Pipa acompanha naturalmente o movimento da linha');

  // Release T in free air: enters calm Desbique without snapping/teleporting
  const prevX = kp.x;
  const prevZ = kp.z;
  stepKitePhysics(
    kp,
    player,
    { isPulling: false, isRecoveryPull: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
    4.7,
    0.02,
    flatGround,
  );
  assert.equal(kp.desbiqueActive, true);
  assert.equal(kp.mode, 'flying');
  assert.ok(Math.hypot(kp.x - prevX, kp.z - prevZ) < 1.0);
});
