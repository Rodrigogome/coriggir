import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { WorldObstacleSnagIndex } from './obstacleSnag';
import {
  applyObstacleSnagToFlyingKite,
  createInitialKiteState,
  getPlayerHandPosition,
  releaseFlyingKiteObstacleSnag,
  stepKitePhysics,
} from './kitePhysics';
import {
  applyObstacleSnagToCutKite,
  createCutKiteFromPlayerState,
  isCutKiteSnagged,
  releaseCutKiteObstacleSnag,
  stepCutKiteGlideFall,
  type CutKiteEntityState,
} from './kiteCruzo';
import { KiteRabiola } from './kiteRabiola';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import { getMarimbaSpecById } from './marimbaCatalog';
import {
  createMarimbaPhysicsState,
  releaseMarimbaThrow,
  startMarimbaCharge,
  stepMarimbaPhysics,
} from './marimbaPhysics';
import {
  createCollectorBotSimState,
  stepCollectorBotSimulation,
} from './canavialCollectorBots';
import {
  createInitialBotSims,
  severBotKite,
  stepBotSim,
} from './kiteBots';
import type { PowerWireSpan } from './kiteLine';
import type {
  CollectorBotPlacementSpec,
  HouseSpec,
  PlayerState,
  PoleSpec,
  TreeSpec,
} from './types';

const flatGround = () => 0;

function makePlayer(x = 0, z = 0, yaw = 0): PlayerState {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    isGrounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };
}

function makeCutKite(opts?: Partial<CutKiteEntityState>): CutKiteEntityState {
  const base: CutKiteEntityState = {
    cutId: opts?.cutId ?? 'cut-test-1',
    botId: opts?.botId ?? 'bot-test',
    botName: opts?.botName ?? 'Pipao Teste',
    modelId: opts?.modelId ?? 'tradicional',
    kiteName: opts?.kiteName ?? 'Pipa Laranja',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: opts?.rabiolaMeters ?? 8,
    initialRabiolaMeters: 8,
    rabiolaPalette: ['#ef4444', '#facc15', '#ffffff'],
    kiteScale: 2.2,
    lineId: 'linha-comum',
    lineColorHex: 0xffffff,
    trailingLineMeters: 12,
    x: 0,
    y: 12,
    z: 0,
    vx: 0,
    vy: -2.2,
    vz: 0,
    yaw: 0,
    pitch: 0.15,
    roll: 0,
    cutElapsed: 1.0,
    hasLanded: false,
    collected: false,
    swayPhase: 0.5,
    ageAfterLanding: 0,
    hookedToPlayer: false,
    hookedToBotId: null,
    fromPlayer: false,
  };
  return { ...base, ...opts };
}

function makePolePairAndWire(): { poles: PoleSpec[]; wire: PowerWireSpan } {
  const poles: PoleSpec[] = [
    { id: 'pole-a', x: -12, z: 0, rotationY: Math.PI * 0.5, baseY: 0, hasTransformer: true },
    { id: 'pole-b', x: 12, z: 0, rotationY: Math.PI * 0.5, baseY: 0, hasTransformer: false },
  ];
  const wire: PowerWireSpan = {
    ax: -12,
    ay: 8.22,
    az: 0.58,
    mx: 0,
    my: 7.64,
    mz: 0.58,
    bx: 12,
    by: 8.22,
    bz: 0.58,
  };
  return { poles, wire };
}

// ---------------------------------------------------------------------------
// TEST 1: Pipa presa em fio de poste
// ---------------------------------------------------------------------------
test('1. Pipa cai ou toca em fio de poste e fica presa no ponto real de contato', () => {
  const { poles, wire } = makePolePairAndWire();
  const index = new WorldObstacleSnagIndex({
    poles,
    powerWireSpans: [wire],
    groundHeightFn: flatGround,
  });

  // Falling cut kite approaching wire midpoint (0, 7.64, 0.58)
  const cut = makeCutKite({
    x: 0,
    y: 7.72,
    z: 0.58,
    vy: -2.4,
    rabiolaMeters: 0,
  });

  for (let i = 0; i < 6; i++) {
    stepCutKiteGlideFall(
      cut,
      { x: 3.5, y: 0, z: 1.2 },
      0.02,
      flatGround,
      [],
      { obstacleIndex: index },
    );
  }

  assert.equal(cut.obstacleSnagged, true, 'Pipa deve ficar presa ao encostar no fio');
  assert.equal(cut.snagKind, 'power_wire');
  assert.equal(cut.snagBy, 'body');
  assert.equal(cut.hasLanded, false);
  assert.ok(cut.snagAnchor, 'Deve registrar o ponto real de contato no fio');

  const distFromWire = Math.hypot(
    cut.x - cut.snagAnchor!.x,
    cut.y - cut.snagAnchor!.y,
    cut.z - cut.snagAnchor!.z,
  );
  assert.ok(distFromWire < 0.75, `Pipa deve permanecer junto ao fio real (dist=${distFromWire})`);
  assert.ok(Math.abs(cut.snagAnchor!.y - 7.64) < 0.45, 'Altura do engate deve bater com a catenária do fio');
});

// ---------------------------------------------------------------------------
// TEST 2: Pipa com rabiola atravessada em fio
// ---------------------------------------------------------------------------
test('2. Pipa com rabiola atravessada em fio fica pendurada abaixo do fio com rabiola presa', () => {
  const { poles, wire } = makePolePairAndWire();
  const index = new WorldObstacleSnagIndex({
    poles,
    powerWireSpans: [wire],
    groundHeightFn: flatGround,
  });

  // Kite body is BELOW the wire (not touching wire), while rabiola segments cross wire at (0, 7.64, 0.58)
  const rab = new KiteRabiola({ totalLengthMeters: 7.5, colorPalette: ['#ef4444', '#ffffff'] });
  const tailAttach = new THREE.Vector3(0, 6.2, 0.58);
  rab.resetAt(tailAttach, new THREE.Vector3(0, 1.5, 0));

  // Build explicit spine crossing the wire cleanly near paramU ~ 0.50 (syncing Verlet prev via resetFromWorldSlice)
  const count = rab.getSpineCount();
  const arcSpine = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = i / Math.max(1, count - 1);
    const idx = i * 3;
    arcSpine[idx] = 0;
    arcSpine[idx + 1] = 6.2 + Math.sin(u * Math.PI) * 1.50; // crosses y=7.64 right over wire at u=0.5
    arcSpine[idx + 2] = 0.58 + (u - 0.5) * 2.2; // crosses z=0.58 cleanly
  }
  rab.tail.physics.resetFromWorldSlice(arcSpine, count);
  const spine = rab.getSpinePositions();

  const cut = makeCutKite({
    x: 0,
    y: 6.25,
    z: -0.6,
    vy: -1.8,
    rabiolaMeters: 7.5,
  });

  const hit = index.detectKiteSnag({
    x: cut.x,
    y: cut.y,
    z: cut.z,
    vx: cut.vx,
    vy: cut.vy,
    vz: cut.vz,
    yaw: cut.yaw,
    pitch: cut.pitch,
    roll: cut.roll,
    kiteScale: cut.kiteScale ?? 2.2,
    modelId: cut.modelId,
    rabiolaPositions: spine,
    rabiolaNodeCount: count,
    rabiolaMeters: cut.rabiolaMeters,
    groundHeightFn: flatGround,
  });

  assert.ok(hit, 'Deve detectar travessia da rabiola no fio');
  assert.equal(hit!.snagKind, 'power_wire');
  assert.equal(hit!.snagBy, 'rabiola');
  assert.ok(hit!.rabiolaParamU > 0.05 && hit!.rabiolaParamU < 0.95);

  applyObstacleSnagToCutKite(cut, hit!, flatGround);
  assert.equal(cut.snagBy, 'rabiola');
  assert.ok(cut.y < cut.snagAnchor!.y, 'Pipa deve ficar pendurada abaixo do fio onde a rabiola prendeu');

  // Update real rabiola with wire pin and verify pinned node remains anchored while tail tip drapes below
  const pin = {
    paramU: cut.snagRabiolaParamU ?? 0.45,
    contactPoint: cut.snagAnchor!,
    hookNormal: cut.snagNormal!,
    lineTangent: cut.snagTangent!,
    hookOffset: 0.03,
    strength: 0.94,
    tangleTightness: 0.85,
  };
  for (let s = 0; s < 45; s++) {
    rab.update(
      new THREE.Vector3(cut.x, cut.y - 0.65, cut.z),
      {
        windX: 4.0,
        windY: 0,
        windZ: 1.5,
        kiteVx: 0,
        kiteVy: 0,
        kiteVz: 0,
        desbiquePulse: 0.2,
        isPulling: false,
        desbiqueActive: false,
      },
      s * 0.02,
      0.02,
      flatGround,
      pin,
    );
  }
  const updatedSpine = rab.getSpinePositions();
  const pinIdx = Math.round(pin.paramU * (count - 1)) * 3;
  const pinDist = Math.hypot(
    updatedSpine[pinIdx] - cut.snagAnchor!.x,
    updatedSpine[pinIdx + 1] - cut.snagAnchor!.y,
    updatedSpine[pinIdx + 2] - cut.snagAnchor!.z,
  );
  const tipIdx = (count - 1) * 3;
  assert.ok(pinDist < 0.55, `Nó da rabiola deve permanecer preso ao fio (dist=${pinDist})`);
  assert.ok(updatedSpine[tipIdx + 1] < cut.snagAnchor!.y, 'Ponta da rabiola deve balançar abaixo do fio');
  rab.dispose();
});

// ---------------------------------------------------------------------------
// TEST 3: Pipa presa na estrutura de um poste
// ---------------------------------------------------------------------------
test('3. Pipa prende na estrutura real de um poste sem atravessar nem flutuar longe', () => {
  const pole: PoleSpec = {
    id: 'pole-struct-1',
    x: 20,
    z: 10,
    rotationY: 0,
    baseY: 0,
    hasTransformer: true,
  };
  const index = new WorldObstacleSnagIndex({
    poles: [pole],
    groundHeightFn: flatGround,
  });

  // Crossarm sits at y=8.15 spanning x in [19.05, 20.95]
  const cutCrossarm = makeCutKite({
    x: 20.55,
    y: 8.15,
    z: 10.05,
    vy: -1.8,
    rabiolaMeters: 6,
  });
  stepCutKiteGlideFall(
    cutCrossarm,
    { x: 2.5, y: 0, z: 0.8 },
    0.02,
    flatGround,
    [],
    { obstacleIndex: index },
  );

  assert.equal(cutCrossarm.obstacleSnagged, true);
  assert.equal(cutCrossarm.snagKind, 'pole');
  assert.ok(cutCrossarm.snagAnchor);
  const distToPoleAnchor = Math.hypot(
    cutCrossarm.x - cutCrossarm.snagAnchor!.x,
    cutCrossarm.y - cutCrossarm.snagAnchor!.y,
    cutCrossarm.z - cutCrossarm.snagAnchor!.z,
  );
  assert.ok(distToPoleAnchor < 0.9, `Pipa deve ficar apoiada perto do poste (dist=${distToPoleAnchor})`);

  // Solid pole shaft push-out check (pole center x=20, z=10, radius=0.25)
  const sc = index.resolvePointSolidClearance(20, 4.5, 10, 0.12);
  assert.equal(sc.collided, true);
  const radialFromPoleCenter = Math.hypot(sc.x - 20, sc.z - 10);
  assert.ok(radialFromPoleCenter >= 0.34, 'Não pode atravessar o núcleo sólido do poste');
});

// ---------------------------------------------------------------------------
// TEST 4: Pipa presa em galho de árvore
// ---------------------------------------------------------------------------
test('4. Pipa presa em galho de árvore no ponto real de contato', () => {
  const tree: TreeSpec = {
    id: 'mango-1',
    x: 35,
    z: 18,
    kind: 'mango',
    scale: 1.15,
    rotationY: 0.3,
    baseY: 0,
  };
  const index = new WorldObstacleSnagIndex({
    trees: [tree],
    groundHeightFn: flatGround,
  });

  // Find a real registered branch/canopy height above the trunk (~3.8 * scale)
  const cut = makeCutKite({
    x: 35.3,
    y: 4.1 * tree.scale,
    z: 18.2,
    vy: -2.0,
    rabiolaMeters: 7,
  });

  for (let i = 0; i < 6; i++) {
    stepCutKiteGlideFall(
      cut,
      { x: 3.0, y: 0, z: 1.0 },
      0.02,
      flatGround,
      [tree],
      { obstacleIndex: index },
    );
  }

  assert.equal(cut.obstacleSnagged, true);
  assert.equal(cut.treeSnagged, true);
  assert.ok(
    cut.snagKind === 'tree_branch' || cut.snagKind === 'tree_canopy',
    `Esperado galho/copa, obtido ${cut.snagKind}`,
  );
  assert.equal(cut.snagObstacleId, 'mango-1');
  assert.ok(cut.snagAnchor);
});

// ---------------------------------------------------------------------------
// TEST 5: Pipa presa na copa de um coqueiro
// ---------------------------------------------------------------------------
test('5. Pipa presa na copa e folhas de um coqueiro', () => {
  const palm: TreeSpec = {
    id: 'palm-1',
    x: 50,
    z: 22,
    kind: 'palm',
    scale: 1.25,
    rotationY: 0,
    baseY: 0,
  };
  const index = new WorldObstacleSnagIndex({
    trees: [palm],
    groundHeightFn: flatGround,
  });

  // Palm crown sits around baseY + 5.75 * scale (~7.19m)
  const crownY = 5.75 * palm.scale;
  const cut = makeCutKite({
    x: 50.6,
    y: crownY,
    z: 22.4,
    vy: -1.9,
    rabiolaMeters: 6,
  });

  for (let i = 0; i < 6; i++) {
    stepCutKiteGlideFall(
      cut,
      { x: 3.4, y: 0, z: 0.6 },
      0.02,
      flatGround,
      [palm],
      { obstacleIndex: index },
    );
  }

  assert.equal(cut.obstacleSnagged, true);
  assert.equal(cut.treeSnagged, true);
  assert.equal(cut.snagKind, 'palm');
  assert.equal(cut.snagObstacleId, 'palm-1');
  assert.ok(Math.abs(cut.y - crownY) < 2.2, 'Deve prender na altura real da copa do coqueiro');
});

// ---------------------------------------------------------------------------
// TEST 6: Pipa presa em telhado e antena (sem colisão fantasma no ar livre ao lado)
// ---------------------------------------------------------------------------
test('6. Pipa prende em telhado e antena reais da casa sem caixa invisível exagerada', () => {
  const house: HouseSpec = {
    id: 'house-test-1',
    x: 80,
    z: 30,
    baseY: 0,
    width: 8,
    depth: 6,
    height: 3.2,
    rotationY: 0,
    wallColor: '#e2e8f0',
    trimColor: '#475569',
    accentColor: '#dc2626',
    roofStyle: 'colonial',
    stories: 1,
    hasWaterTank: false,
    hasAntenna: true,
    hasBalcony: true,
  };
  const index = new WorldObstacleSnagIndex({
    houses: [house],
    groundHeightFn: flatGround,
  });

  // Negative test: empty air 2.2m clear beside house side & well above eaves must NOT snag
  const emptyAirHit = index.detectKiteSnag({
    x: house.x + house.width * 0.5 + 2.4,
    y: 4.0,
    z: house.z,
    vx: 0,
    vy: -1.5,
    vz: 0,
    yaw: 0,
    pitch: 0.2,
    roll: 0,
    kiteScale: 2.2,
    modelId: 'tradicional',
    groundHeightFn: flatGround,
  });
  assert.equal(emptyAirHit, null, 'Ar livre ao lado da casa não deve ter colisão genérica exagerada');

  // Roof test: colonial roof top starts above height*stories + 0.2 = 3.4m
  const roofKite = makeCutKite({
    cutId: 'cut-roof',
    x: house.x - 1.2,
    y: 3.72,
    z: house.z + 0.4,
    vy: -2.0,
    rabiolaMeters: 0,
  });
  stepCutKiteGlideFall(
    roofKite,
    { x: 2.5, y: 0, z: 0.5 },
    0.02,
    flatGround,
    [],
    { obstacleIndex: index },
  );
  assert.equal(roofKite.obstacleSnagged, true, 'Pipa deve prender no telhado');
  assert.equal(roofKite.snagKind, 'roof');

  // Antenna test: local antenna at (width*0.28, roofY+0.42..+1.70, -depth*0.22)
  const antX = house.x + house.width * 0.28;
  const antZ = house.z - house.depth * 0.22;
  const antY = 3.4 + 0.42 + 0.9;
  const antKite = makeCutKite({
    cutId: 'cut-ant',
    x: antX,
    y: antY,
    z: antZ,
    vy: -1.5,
    rabiolaMeters: 0,
  });
  stepCutKiteGlideFall(
    antKite,
    { x: 3.0, y: 0, z: 0.5 },
    0.02,
    flatGround,
    [],
    { obstacleIndex: index },
  );
  assert.equal(antKite.obstacleSnagged, true, 'Pipa deve prender na antena do telhado');
  assert.equal(antKite.snagKind, 'antenna');
});

// ---------------------------------------------------------------------------
// TEST 7: Pipa balançando com o vento enquanto está presa (simulação física viva)
// ---------------------------------------------------------------------------
test('7. Pipa presa balança continuamente com o vento sem congelar (voada e pipa em voo)', () => {
  const { poles, wire } = makePolePairAndWire();
  const index = new WorldObstacleSnagIndex({
    poles,
    powerWireSpans: [wire],
    groundHeightFn: flatGround,
  });

  // Cut kite snagged on wire under steady breeze
  const cut = makeCutKite({ x: 0, y: 7.64, z: 0.58, vy: -1.5, rabiolaMeters: 7 });
  const hit = index.detectKiteSnag({
    x: cut.x,
    y: cut.y,
    z: cut.z,
    vx: 0,
    vy: -1.5,
    vz: 0,
    yaw: 0,
    pitch: 0.2,
    roll: 0,
    kiteScale: 2.2,
    modelId: 'tradicional',
    groundHeightFn: flatGround,
  })!;
  assert.ok(hit);
  applyObstacleSnagToCutKite(cut, hit, flatGround);

  const yawSamples: number[] = [];
  const rollSamples: number[] = [];
  const xSamples: number[] = [];
  for (let i = 0; i < 60; i++) {
    stepCutKiteGlideFall(
      cut,
      { x: 6.2, y: 0.2, z: 2.0 },
      0.03,
      flatGround,
      [],
      { obstacleIndex: index },
    );
    yawSamples.push(cut.yaw);
    rollSamples.push(cut.roll);
    xSamples.push(cut.x + (cut.snagShoveOffset?.x ?? 0));
  }
  const yawRange = Math.max(...yawSamples) - Math.min(...yawSamples);
  const rollRange = Math.max(...rollSamples) - Math.min(...rollSamples);
  const xRange = Math.max(...xSamples) - Math.min(...xSamples);
  assert.equal(cut.obstacleSnagged, true);
  assert.ok(yawRange > 0.04, `Yaw deve oscilar com o vento (range=${yawRange})`);
  assert.ok(rollRange > 0.04, `Roll deve oscilar com o vento (range=${rollRange})`);
  assert.ok(xRange > 0.02, `Posição deve oscilar suavemente com o vento (range=${xRange})`);

  // Also verify flying player kite oscillates live while snagged
  const player = makePlayer(0, -18, 0);
  const kite = createInitialKiteState(player);
  kite.x = hit.contactPoint.x;
  kite.y = hit.contactPoint.y;
  kite.z = hit.contactPoint.z;
  applyObstacleSnagToFlyingKite(kite, hit, flatGround);

  const flyYaws: number[] = [];
  const flyPosY: number[] = [];
  for (let i = 0; i < 50; i++) {
    stepKitePhysics(
      kite,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.03,
      0.03,
      flatGround,
    );
    flyYaws.push(kite.yaw);
    flyPosY.push(kite.y);
  }
  assert.equal(kite.obstacleSnagged, true);
  assert.ok(Math.max(...flyYaws) - Math.min(...flyYaws) > 0.03, 'Pipa em voo presa deve oscilar no vento');
  assert.ok(Math.max(...flyPosY) - Math.min(...flyPosY) > 0.01, 'Altura deve balançar com rajadas');
});

// ---------------------------------------------------------------------------
// TEST 8: Jogador tentando recuperar com marimba (desimpedido vs bloqueado)
// ---------------------------------------------------------------------------
test('8. Marimba solta e recolhe pipa presa acessível sem teleporte, e bloqueia através de parede sólida', () => {
  const house: HouseSpec = {
    id: 'house-marimba',
    x: 0,
    z: 20,
    baseY: 0,
    width: 8,
    depth: 6,
    height: 3.2,
    rotationY: 0,
    wallColor: '#cbd5e1',
    trimColor: '#334155',
    accentColor: '#ef4444',
    roofStyle: 'colonial',
    stories: 1,
    hasWaterTank: false,
  };
  const pole: PoleSpec = {
    id: 'pole-marimba',
    x: 0,
    z: 6,
    rotationY: 0,
    baseY: 0,
  };
  const index = new WorldObstacleSnagIndex({
    houses: [house],
    poles: [pole],
    groundHeightFn: flatGround,
  });

  // 8A: Accessible snagged kite on low pole lamp arm (y=6.6m)
  const cut = makeCutKite({
    cutId: 'cut-marimba-pole',
    x: 0,
    y: 6.65,
    z: 7.2,
    rabiolaMeters: 6,
  });
  const hit = index.detectKiteSnag({
    x: cut.x,
    y: cut.y,
    z: cut.z,
    vx: 0,
    vy: -1,
    vz: 0,
    yaw: 0,
    pitch: 0.1,
    roll: 0,
    kiteScale: 2.2,
    modelId: 'tradicional',
    groundHeightFn: flatGround,
  })!;
  assert.ok(hit);
  applyObstacleSnagToCutKite(cut, hit, flatGround);

  // Stand on clear side of the pole lamp arm (avoiding pole shaft at (0,6) and house at z=20)
  const hand = { x: 2.6, y: 1.35, z: 13.5 };
  const mSpec = getMarimbaSpecById('marimba-carretel-reforcado')!;
  const mState = createMarimbaPhysicsState(hand);
  const dx = cut.x - hand.x;
  const dy = cut.y - hand.y + 1.5;
  const dz = cut.z - hand.z;
  const len = Math.hypot(dx, dy, dz);
  const aim = { x: dx / len, y: dy / len, z: dz / len };

  startMarimbaCharge(mState);
  mState.chargeAlpha = 0.72;
  releaseMarimbaThrow(mState, mSpec, hand, aim);

  let hooked = false;
  let freed = false;
  let arrived = false;
  let prevDist = Infinity;
  let maxSingleStepJump = 0;

  for (let i = 0; i < 320; i++) {
    const beforeX = cut.x;
    const beforeY = cut.y;
    const beforeZ = cut.z;
    const res = stepMarimbaPhysics(mState, {
      spec: mSpec,
      handOrigin: hand,
      aimDir: aim,
      isChargingHeld: false,
      isReelingHeld: mState.phase === 'snagged_target',
      reelPulseTriggered: mState.phase === 'snagged_target' && i % 6 === 0,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      cutKites: [{ cutState: cut }],
      obstacleIndex: index,
      groundHeightFn: flatGround,
      dt: 0.03,
    });
    if (res.justHookedKiteName) hooked = true;
    if (res.freedSnaggedCutKite) freed = true;
    if (freed && !arrived) {
      const jump = Math.hypot(cut.x - beforeX, cut.y - beforeY, cut.z - beforeZ);
      maxSingleStepJump = Math.max(maxSingleStepJump, jump);
    }
    const d = Math.hypot(cut.x - hand.x, cut.z - hand.z);
    if (freed) prevDist = d;
    if (res.arrivedCutKite) {
      arrived = true;
      break;
    }
  }

  assert.equal(hooked, true, 'Marimba deve engatar na pipa presa acessível');
  assert.equal(freed, true, 'Puxão com marimba deve soltar a pipa do obstáculo');
  assert.equal(arrived, true, 'Marimba deve recolher a pipa até o jogador');
  assert.ok(maxSingleStepJump < 1.2, `Sem teleporte ao recolher (maxStep=${maxSingleStepJump})`);
  assert.ok(prevDist < 3.5);

  // 8B: Blocked through solid house wall: player on south side (z=14), kite on north side of house (z=25)
  const blockedCut = makeCutKite({
    cutId: 'cut-behind-wall',
    x: 0,
    y: 2.2,
    z: 25.0,
    obstacleSnagged: true,
    snagKind: 'wall',
    snagBy: 'body',
    snagAnchor: { x: 0, y: 2.2, z: 23.1 },
    snagNormal: { x: 0, y: 0, z: 1 },
    snagPartLabel: 'parede',
    snagResistance: 1.0,
  });
  const blockedHand = { x: 0, y: 1.4, z: 14.5 };
  const blockedMarimba = createMarimbaPhysicsState(blockedHand);
  startMarimbaCharge(blockedMarimba);
  blockedMarimba.chargeAlpha = 0.85;
  releaseMarimbaThrow(blockedMarimba, mSpec, blockedHand, { x: 0, y: 0.08, z: 1 });

  let blockedHooked = false;
  let hitWall = false;
  for (let i = 0; i < 80; i++) {
    const res = stepMarimbaPhysics(blockedMarimba, {
      spec: mSpec,
      handOrigin: blockedHand,
      aimDir: { x: 0, y: 0.08, z: 1 },
      isChargingHeld: false,
      isReelingHeld: false,
      reelPulseTriggered: false,
      trees: [],
      boxColliders: [],
      cylinderColliders: [],
      cutKites: [{ cutState: blockedCut }],
      obstacleIndex: index,
      groundHeightFn: flatGround,
      dt: 0.025,
    });
    if (res.justHitObstacle && res.hitKind === 'structure') hitWall = true;
    if (res.justHookedKiteName) blockedHooked = true;
  }
  assert.equal(hitWall, true, 'Marimba deve colidir com a parede sólida da construção');
  assert.equal(blockedHooked, false, 'Não deve laçar nem teleportar pipa atrás de parede sólida');
});

// ---------------------------------------------------------------------------
// TEST 9: Bot coletor tentando recuperar uma pipa presa
// ---------------------------------------------------------------------------
test('9. Bot coletor aproxima, lança marimba, solta e coleta pipa presa em árvore', () => {
  const tree: TreeSpec = {
    id: 'tree-collector-1',
    x: 1522,
    z: 2005,
    kind: 'mango',
    scale: 1.0,
    rotationY: 0,
    baseY: 0,
  };
  const index = new WorldObstacleSnagIndex({
    trees: [tree],
    groundHeightFn: flatGround,
  });

  const cut = makeCutKite({
    cutId: 'cut-collector-snag',
    kiteName: 'Pipão da Árvore',
    x: 1522.4,
    y: 4.4,
    z: 2005.2,
    rabiolaMeters: 6,
  });
  const hit = index.detectKiteSnag({
    x: cut.x,
    y: cut.y,
    z: cut.z,
    vx: 0,
    vy: -1.5,
    vz: 0,
    yaw: 0,
    pitch: 0.1,
    roll: 0,
    kiteScale: 2.2,
    modelId: 'tradicional',
    groundHeightFn: flatGround,
  })!;
  assert.ok(hit);
  applyObstacleSnagToCutKite(cut, hit, flatGround);

  const spec: CollectorBotPlacementSpec = {
    id: 'collector-test-1',
    name: 'Coletor Teste',
    presetKey: 'padrao',
    x: 1510,
    z: 2005,
    baseY: 0,
    rotationY: 0,
    vehicleKind: 'gol_g2',
    vehicleColorHex: '#ef4444',
    shirtHex: '#0ea5e9',
    shortsHex: '#0f172a',
    capHex: '#ffffff',
    skinHex: '#c68b5e',
    marimbaSpecId: 'marimba-carretel-reforcado',
  };
  const sim = createCollectorBotSimState(spec, flatGround);
  // Start bot already outside parked car on clear road shoulder within walking/marimba reach
  sim.isInsideCar = false;
  sim.personX = 1513;
  sim.personY = 0;
  sim.personZ = 2005;
  sim.phase = 'walking_to_target';
  sim.targetCutId = cut.cutId;
  sim.targetAimPoint = { x: cut.x, y: cut.y, z: cut.z };

  let sawMarimbaSnagged = false;
  let collected = false;
  for (let i = 0; i < 650; i++) {
    stepCollectorBotSimulation(sim, {
      dt: 0.03,
      elapsedTime: i * 0.03,
      surfaceHeightAt: flatGround,
      boxColliders: [],
      cylinderColliders: [],
      trees: [tree],
      cutKites: [{ cutState: cut }],
      obstacleIndex: index,
      onCutKiteCollected: (id) => {
        if (id === cut.cutId) {
          cut.collected = true;
          collected = true;
        }
      },
    });
    if (sim.marimba.phase === 'snagged_target') {
      sawMarimbaSnagged = true;
    }
    if (collected) break;
  }

  assert.equal(sawMarimbaSnagged, true, 'Bot coletor deve laçar a pipa presa com a marimba');
  assert.equal(collected, true, 'Bot coletor deve soltar e coletar a pipa presa');
  assert.equal(sim.collectedCount, 1);
  assert.equal(isCutKiteSnagged(cut), false);
});

// ---------------------------------------------------------------------------
// TEST 10: Pipa se soltando e voltando a cair naturalmente + independência entre pipas
// ---------------------------------------------------------------------------
test('10. Pipa se solta, cai naturalmente até o chão e cada pipa mantém estado independente', () => {
  const { poles, wire } = makePolePairAndWire();
  const index = new WorldObstacleSnagIndex({
    poles,
    powerWireSpans: [wire],
    groundHeightFn: flatGround,
  });

  // Cut kite A snagged on high wire; Cut kite B gliding freely nearby
  const cutA = makeCutKite({
    cutId: 'cut-a-wire',
    x: 0,
    y: 7.64,
    z: 0.58,
    rabiolaMeters: 6,
  });
  const hitWire = index.detectKiteSnag({
    x: cutA.x,
    y: cutA.y,
    z: cutA.z,
    vx: 0,
    vy: -2.0,
    vz: 0,
    yaw: 0,
    pitch: 0.1,
    roll: 0,
    kiteScale: 2.2,
    modelId: 'tradicional',
    groundHeightFn: flatGround,
  })!;
  assert.ok(hitWire);
  applyObstacleSnagToCutKite(cutA, hitWire, flatGround);

  const cutB = makeCutKite({
    cutId: 'cut-b-free',
    x: 18,
    y: 12,
    z: 18,
    vy: -1.4,
    rabiolaMeters: 4,
  });

  // Player flying kite vs Bot flying kite independence
  const player = makePlayer(0, -24, 0);
  const playerKite = createInitialKiteState(player);
  applyObstacleSnagToFlyingKite(playerKite, hitWire, flatGround);

  const botSim = createInitialBotSims(() => 0.5)[0];
  botSim.kite.mode = 'flying';
  botSim.kite.x = 35;
  botSim.kite.y = 26;
  botSim.kite.z = -50;
  const botStartY = botSim.kite.y;

  // Step while cutA and playerKite are snagged: cutB must glide & fall, botSim must fly normally!
  for (let i = 0; i < 40; i++) {
    stepCutKiteGlideFall(cutA, { x: 2.0, y: 0, z: 0.4 }, 0.03, flatGround, [], {
      obstacleIndex: index,
    });
    stepCutKiteGlideFall(cutB, { x: 2.0, y: 0, z: 0.4 }, 0.03, flatGround, [], {
      obstacleIndex: index,
    });
    stepKitePhysics(
      playerKite,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.03,
      0.03,
      flatGround,
    );
    stepBotSim(botSim, i * 0.03, 0.03, false, flatGround);
  }

  assert.equal(cutA.obstacleSnagged, true, 'Pipa A deve continuar presa');
  assert.equal(cutB.obstacleSnagged ?? false, false, 'Pipa B livre não pode ser afetada pela pipa A');
  assert.ok(cutB.y < 12, 'Pipa B livre deve continuar planando/caindo normalmente');
  assert.equal(playerKite.obstacleSnagged, true);
  assert.equal(botSim.kite.obstacleSnagged ?? false, false, 'Pipa do bot não pode ser afetada pela do jogador');
  assert.ok(botSim.kite.y !== botStartY, 'Pipa do bot deve continuar voando normalmente');

  // Now release cutA (strong gust / release) and verify it falls naturally to the ground
  releaseCutKiteObstacleSnag(cutA, { x: 0.8, y: -1.4, z: 0.4 }, 3.0);
  assert.equal(isCutKiteSnagged(cutA), false);
  assert.equal(cutA.hasLanded, false);

  const heightOnRelease = cutA.y;
  for (let i = 0; i < 240; i++) {
    stepCutKiteGlideFall(
      cutA,
      { x: 1.5, y: 0, z: 0.5 },
      0.03,
      flatGround,
      [],
      { obstacleIndex: index },
    );
    if (cutA.hasLanded) break;
  }

  assert.equal(cutA.hasLanded, true, 'Após soltar, a pipa deve cair naturalmente até tocar o chão');
  assert.ok(cutA.y < heightOnRelease - 5.0, 'Altura final no chão deve ser bem menor que a altura do fio');

  // Also test flying kite release & wire snap
  releaseFlyingKiteObstacleSnag(playerKite, 2.0);
  assert.equal(playerKite.obstacleSnagged, false);
  applyObstacleSnagToFlyingKite(playerKite, hitWire, flatGround);
  let wireSnapped = false;
  for (let i = 0; i < 120; i++) {
    playerKite.tension = 0.96;
    const step = stepKitePhysics(
      playerKite,
      player,
      { isPulling: true, isSpinning: false, reelInSteps: 2, letOutSteps: 0 },
      i * 0.03,
      0.03,
      flatGround,
    );
    if (step.snagWireSnap) {
      wireSnapped = true;
      const severed = createCutKiteFromPlayerState({
        playerKite,
        modelId: 'tradicional',
        kiteName: 'Pipa Jogador',
        customization: createDefaultCustomizationForModel('tradicional'),
        rabiolaMeters: 6,
        cutParamPlayer: 0.65,
        cutSeq: 99,
      });
      assert.equal(severed.obstacleSnagged, true, 'Voada cortada no fio preserva o engate no fio');
      break;
    }
  }
  assert.equal(wireSnapped, true, 'Puxão forte com a pipa presa no fio deve arrebentar a linha');

  // Also test bot sever preserves snag state on cutState
  applyObstacleSnagToFlyingKite(botSim.kite, hitWire, flatGround);
  const severedBot = severBotKite(botSim, 100, 12);
  assert.equal(severedBot.obstacleSnagged, true);
  assert.equal(severedBot.snagKind, 'power_wire');
});
