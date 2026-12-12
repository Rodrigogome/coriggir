import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  createInitialBotSims,
  KiteBotWorldManager,
  severBotKite,
} from './kiteBots';
import {
  canRecoverCutKite,
  createInitialMultiRabiolaSnagState,
  getCutKiteFaceNormal,
  stepCutKiteGlideFall,
  stepMultiRabiolaSnagSystem,
  type CutKiteEntityState,
  type RabiolaSnagCandidate,
} from './kiteCruzo';
import {
  createDefaultCustomizationForModel,
  type KiteModelId,
} from './kiteCustomization';
import {
  DetachedLinePieceEntity,
  KiteTrailingLine,
} from './kiteLine';
import { createInitialKiteState, launchKite } from './kitePhysics';
import {
  DetachedRabiolaEntity,
  KiteRabiola,
} from './kiteRabiola';
import { createInitialPlayerState } from './physics';
import { RABIOLA_LOD_TUNING } from './TailRenderer';

const flatGround = () => 0;

function makeSegmentArray(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  count: number,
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

function makeTestCutKite(
  cutId: string,
  opts: Partial<CutKiteEntityState> = {},
): CutKiteEntityState {
  const modelId: KiteModelId = opts.modelId ?? 'tradicional';
  return {
    cutId,
    botId: 'bot-1',
    botName: 'Zé Teste',
    modelId,
    kiteName: `Pipa ${cutId}`,
    customization: createDefaultCustomizationForModel(modelId),
    rabiolaMeters: 16,
    kiteScale: 2.2,
    x: 0,
    y: 34,
    z: 0,
    vx: 1.8,
    vy: 0.25,
    vz: -2.2,
    yaw: 0.25,
    pitch: 0.5,
    roll: 0.1,
    cutElapsed: 0,
    hasLanded: false,
    collected: false,
    swayPhase: 0.72,
    ageAfterLanding: 0,
    trailingLineMeters: 20,
    cutInitSpeed: 2.4,
    fromPlayer: false,
    rabiolaPalette: ['#e63946', '#2a9d8f', '#f4a261', '#457b9d'],
    ...opts,
  };
}

test('Scenario 1 & 5: Post-cut kite physics produce variable wind-driven rotation, gradual lift decay, gust response, and rabiola coupling', () => {
  const withRabiola = makeTestCutKite('voada-rab', { rabiolaMeters: 20, y: 42 });
  const withoutRabiola = makeTestCutKite('voada-norab', { rabiolaMeters: 0, y: 42 });

  const rollOmegas: number[] = [];
  const pitches: number[] = [];
  const heights: number[] = [];
  const dt = 1 / 60;

  for (let i = 0; i < 360; i++) {
    const t = i * dt;
    // Varying gust wind field matching natural outdoor gusts
    const wind = {
      x: 2.2 + Math.sin(t * 1.4) * 1.35 + Math.cos(t * 2.9) * 0.55,
      y: 0.12 + Math.sin(t * 2.1) * 0.16,
      z: -3.2 + Math.cos(t * 1.15) * 1.25,
    };
    stepCutKiteGlideFall(withRabiola, wind, dt, flatGround);
    stepCutKiteGlideFall(withoutRabiola, wind, dt, flatGround);

    if (i % 10 === 0) {
      rollOmegas.push(withRabiola.voadaSpinOmegaRoll ?? 0);
      pitches.push(withRabiola.pitch);
      heights.push(withRabiola.y);
    }
  }

  // Must stay airborne for multiple seconds rather than dropping straight down
  assert.ok(withRabiola.y > 10, `Cut kite should glide slowly downward (y=${withRabiola.y.toFixed(2)})`);
  assert.equal(withRabiola.hasLanded, false);
  assert.ok(heights[heights.length - 1] < heights[0], 'Post-cut kite gradually loses altitude');

  // Variable (non-constant!) angular velocity driven by wind + orientation torques
  const omegaMin = Math.min(...rollOmegas);
  const omegaMax = Math.max(...rollOmegas);
  const omegaRange = omegaMax - omegaMin;
  assert.ok(
    omegaRange > 0.25,
    `Angular velocity must vary naturally with wind & orientation (range=${omegaRange.toFixed(3)})`,
  );

  // Pitch/tilt oscillates organically rather than locking to a fixed pose
  const pitchRange = Math.max(...pitches) - Math.min(...pitches);
  assert.ok(pitchRange > 0.12, `Pitch oscillation expected (range=${pitchRange.toFixed(3)})`);

  // Removing rabiola measurably changes damping/spin/stability dynamics
  const spinDiff = Math.abs(
    Math.abs(withoutRabiola.voadaSpinOmegaRoll ?? 0) -
      Math.abs(withRabiola.voadaSpinOmegaRoll ?? 0),
  );
  const stabDiff = Math.abs(
    (withRabiola.voadaStability ?? 0) - (withoutRabiola.voadaStability ?? 0),
  );
  assert.ok(
    spinDiff > 0.02 || stabDiff > 0.05,
    `Rabiola presence must influence stability and spin (spinDiff=${spinDiff.toFixed(3)}, stabDiff=${stabDiff.toFixed(3)})`,
  );

  // Broadside wind exposure produces distinct vertical force vs edge-on posture
  const broadside = makeTestCutKite('broadside', { yaw: 0, pitch: 1.45, roll: 0, y: 30, vx: 0, vy: 0, vz: 0 });
  const edgeOn = makeTestCutKite('edgeon', { yaw: Math.PI / 2, pitch: 0.05, roll: 0, y: 30, vx: 0, vy: 0, vz: 0 });
  const faceBroad = getCutKiteFaceNormal(broadside.yaw, broadside.pitch, broadside.roll);
  const faceEdge = getCutKiteFaceNormal(edgeOn.yaw, edgeOn.pitch, edgeOn.roll);
  assert.ok(Math.abs(faceBroad.y) > Math.abs(faceEdge.y));
  for (let i = 0; i < 45; i++) {
    stepCutKiteGlideFall(broadside, { x: 0, y: 0.3, z: -4.2 }, dt, flatGround);
    stepCutKiteGlideFall(edgeOn, { x: 0, y: 0.3, z: -4.2 }, dt, flatGround);
  }
  assert.notEqual(Math.round(broadside.y * 1000), Math.round(edgeOn.y * 1000));
});

test('Scenario 2: Slicing a cut kite rabiola splits at real contact point into multiple independent colored falling pieces', () => {
  const palette = ['#ff0055', '#00cc88', '#ffcc00', '#3366ff'];
  const rab = new KiteRabiola({
    totalLengthMeters: 14,
    randomSeed: 77,
    colorPalette: palette,
  });
  rab.resetAt(new THREE.Vector3(0, 22, 0), new THREE.Vector3(1.5, -0.35, -1.8));
  const dt = 1 / 60;
  for (let i = 0; i < 35; i++) {
    rab.update(
      new THREE.Vector3(0, 22, 0),
      {
        windX: 1.8,
        windY: 0.05,
        windZ: -2.2,
        kiteVx: 0.4,
        kiteVy: 0,
        kiteVz: -0.3,
        desbiquePulse: 0.2,
        isPulling: false,
        desbiqueActive: true,
      },
      i * dt,
      dt,
      flatGround,
    );
  }

  // Chop outer half at u = 0.42
  const shearDir = { x: 0.85, y: 0.25, z: 0.45 };
  const split = rab.splitAtParamIntoPieces(0.42, shearDir, 1);
  assert.ok(split, 'Split must succeed');
  assert.ok(
    split.keptMeters >= 4.5 && split.keptMeters <= 7.2,
    `Kept inner rabiola must remain attached (~5.9m, got ${split.keptMeters.toFixed(2)})`,
  );
  assert.equal(
    split.pieces.length,
    1,
    `Etapa 9: attached rabiola cut yields 1 whole severed piece + kept inner half (got ${split.pieces.length})`,
  );
  assert.equal(rab.isInitialized(), true);

  // Spawn DetachedRabiolaEntity instance and verify color preservation & wind/gravity fall
  const detached = split.pieces.map((p, idx) =>
    DetachedRabiolaEntity.fromExtractedPiece(p, 500 + idx * 71, palette),
  );
  const totalPieceMeters = detached.reduce((sum, d) => sum + d.rabiola.getTotalLengthMeters(), 0);
  assert.ok(
    Math.abs(totalPieceMeters - split.severedMeters) < 0.8,
    `Piece length (${totalPieceMeters.toFixed(2)}m) should match severed span (${split.severedMeters.toFixed(2)}m)`,
  );

  // Palette preservation on severed piece meshes
  for (const d of detached) {
    assert.deepEqual(d.rabiola.tail.config.colorPalette, palette);
    assert.ok(d.rabiola.getSpineCount() >= 4);
  }

  const startHeads = detached.map((d) => ({
    x: d.rabiola.getSpinePositions()[0],
    y: d.rabiola.getSpinePositions()[1],
    z: d.rabiola.getSpinePositions()[2],
  }));
  const keptStartHead = {
    x: rab.getSpinePositions()[0],
    y: rab.getSpinePositions()[1],
    z: rab.getSpinePositions()[2],
  };

  for (let i = 0; i < 60; i++) {
    for (const d of detached) {
      d.update({ x: 2.1, y: 0.04, z: -2.4 }, i * dt, dt, flatGround);
    }
  }

  // Piece must fall/drift with wind independently from the attached inner rabiola
  for (let i = 0; i < detached.length; i++) {
    const pos = detached[i].rabiola.getSpinePositions();
    assert.ok(pos[1] < startHeads[i].y, `Piece ${i} must descend under gravity`);
    assert.ok(Number.isFinite(pos[0]) && Number.isFinite(pos[1]) && Number.isFinite(pos[2]));
  }
  const p0 = detached[0].rabiola.getSpinePositions();
  const sepFromKite = Math.hypot(p0[0] - keptStartHead.x, p0[1] - keptStartHead.y, p0[2] - keptStartHead.z);
  assert.ok(sepFromKite > 0.4, `Severed rabiola half must fall & drift away from kite (sep=${sepFromKite.toFixed(2)}m)`);

  // Second slice near base completely detaches remaining inner rabiola cleanly
  const finalSplit = rab.splitAtParamIntoPieces(0.04, shearDir, 2);
  assert.ok(finalSplit);
  assert.equal(finalSplit.keptMeters, 0);
  assert.equal(rab.isInitialized(), false);
  assert.equal(rab.group.visible, false);

  for (const d of detached) d.dispose();
  rab.dispose();
});

test('Scenario 3: Slicing a cut kite trailing line divides it at real cut point into independent falling line segments', () => {
  const trailing = new KiteTrailingLine(28, 0.4, { color: 0x22d3ee });
  const knot = { x: 2, y: 26, z: -4 };
  trailing.resetHanging(knot, { x: 1.5, y: 0, z: -2.0 }, 16);

  const dt = 1 / 60;
  for (let i = 0; i < 30; i++) {
    trailing.update(knot, { x: 1.5, y: 0, z: -2.0 }, i * dt, dt, flatGround, false);
  }

  const split = trailing.splitIntoPieces(0.4, { x: -0.9, y: 0.2, z: 0.4 }, 3);
  assert.ok(split);
  assert.ok(
    Math.abs(split.keptMeters - 16 * 0.4) < 0.5,
    `Kept inner line length must match real cut param (got ${split.keptMeters.toFixed(2)}m)`,
  );
  assert.equal(
    split.pieces.length,
    1,
    `Etapa 9: severed line splits cleanly into 1 whole outer piece + kept inner span (got ${split.pieces.length})`,
  );
  assert.equal(trailing.lineMesh.visible, true);

  const pieces: DetachedLinePieceEntity[] = split.pieces.map((p) =>
    trailing.createDetachedPiece(p),
  );
  const startY = pieces.map((p) => p.getHeadPosition().y);

  for (let i = 0; i < 70; i++) {
    trailing.update(knot, { x: 1.6, y: 0, z: -2.1 }, i * dt, dt, flatGround, false);
    for (const p of pieces) {
      p.update({ x: 1.8, y: 0.05, z: -2.3 }, i * dt, dt, flatGround);
    }
  }

  for (let i = 0; i < pieces.length; i++) {
    const cur = pieces[i].getHeadPosition();
    assert.ok(cur.y < startY[i], `Line piece ${i} must drop under gravity`);
    assert.ok(Number.isFinite(cur.x) && Number.isFinite(cur.y) && Number.isFinite(cur.z));
  }
  const h0 = pieces[0].getHeadPosition();
  assert.ok(
    Math.hypot(h0.x - knot.x, h0.y - knot.y, h0.z - knot.z) > 0.35,
    'Severed line piece must drift and fall independently from knot',
  );

  // Full slice near bridle hides lineMesh and sets totalLengthMeters to 0 cleanly
  const finalSplit = trailing.splitIntoPieces(0.03, { x: 1, y: 0, z: 0 }, 9);
  assert.ok(finalSplit);
  assert.equal(finalSplit.keptMeters, 0);
  assert.equal(trailing.sim.initialized, false);
  assert.equal(trailing.lineMesh.visible, false);

  // Stepping emptied line leaves it hidden and safe (no stuck/invisible active nodes)
  trailing.update(knot, { x: 1.5, y: 0, z: -2 }, 1.5, dt, flatGround, false);
  assert.equal(trailing.lineMesh.visible, false);

  for (const p of pieces) p.dispose();
  trailing.dispose();
});

test('Scenario 4: Distant rabiola visual preserves slender proportions, visible ribbon separation, and original ribbon colors', () => {
  assert.ok(RABIOLA_LOD_TUNING.maxFarHalfWidthM <= 0.055, 'Distant ribbons must stay slim, never thick bars');
  assert.ok(RABIOLA_LOD_TUNING.distHalfWidthSlope <= 0.0003, 'Distant expansion slope must stay crisp');
  assert.ok(RABIOLA_LOD_TUNING.minWorldGapSlope >= 0.0028, 'Distant dashed ribbon gap must stay readable');

  const rab = new KiteRabiola({
    totalLengthMeters: 16,
    colorPalette: ['#e63946', '#2a9d8f', '#457b9d'],
  });
  rab.resetAt(new THREE.Vector3(0, 20, 0), new THREE.Vector3(1.4, -0.3, -2.0));

  // Verify material shader compiles with original albedo preservation (vTailAlbedo, no whitewash)
  const mockShader = {
    uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: `#include <common>\n#include <color_vertex>\n#include <begin_vertex>`,
    fragmentShader: `#include <common>\n#include <opaque_fragment>`,
  };
  const rendererMat = rab.tail.renderer.ribbonMat;
  rendererMat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  assert.match(mockShader.vertexShader, /vTailAlbedo\s*=\s*color/);
  assert.match(mockShader.fragmentShader, /shadedAlbedo\s*=\s*vTailAlbedo\s*\*\s*clamp\(/);
  assert.ok(rendererMat.customProgramCacheKey!() === 'rabiola_paper_lod_std_v10');

  rab.dispose();
});

test('Scenario 6: Multi-kite isolation — slicing one cut kite rabiola or line leaves other cut kites completely untouched', () => {
  const scene = new THREE.Scene();
  const mgr = new KiteBotWorldManager(scene, 1, false);
  const player = createInitialPlayerState();
  player.x = 0;
  player.y = 0;
  player.z = 24;

  // Pause bots except two test cut kites we spawn cleanly
  for (const b of mgr.bots) {
    b.sim.kite.mode = 'stowed';
  }

  const playerKiteA = createInitialKiteState(player);
  playerKiteA.mode = 'flying';
  playerKiteA.x = -10;
  playerKiteA.y = 18;
  playerKiteA.z = 12;

  const cutA = mgr.spawnCutKiteFromPlayer({
    playerKite: playerKiteA,
    playerLine: null,
    playerRabiola: null,
    modelId: 'tradicional',
    kiteName: 'Pipa Cut A',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 15,
    cutParamPlayer: 0.4,
    rabiolaPalette: ['#e63946', '#f1faee'],
  });

  const playerKiteB = createInitialKiteState(player);
  playerKiteB.mode = 'flying';
  playerKiteB.x = 18;
  playerKiteB.y = 22;
  playerKiteB.z = 6;

  const cutB = mgr.spawnCutKiteFromPlayer({
    playerKite: playerKiteB,
    playerLine: null,
    playerRabiola: null,
    modelId: 'peixinho',
    kiteName: 'Pipa Cut B',
    customization: createDefaultCustomizationForModel('peixinho'),
    rabiolaMeters: 12,
    cutParamPlayer: 0.45,
    rabiolaPalette: ['#2a9d8f', '#e9c46a'],
  });

  const entryA = mgr.cutKites.find((c) => c.state.cutId === cutA.cutId)!;
  const entryB = mgr.cutKites.find((c) => c.state.cutId === cutB.cutId)!;
  assert.ok(entryA && entryB);

  const origRabB = cutB.rabiolaMeters;
  const origLineB = cutB.trailingLineMeters!;
  const origRabA = cutA.rabiolaMeters;
  const origLineA = cutA.trailingLineMeters!;

  // Slice A's rabiola at u = 0.45 -> spawn whole detached rabiola half without affecting B at all
  const splitRabA = entryA.rabiola!.splitAtParamIntoPieces(0.45, { x: 0.9, y: 0.1, z: -0.3 }, 0)!;
  assert.equal(splitRabA.pieces.length, 1);
  cutA.rabiolaMeters = splitRabA.keptMeters;
  for (const p of splitRabA.pieces) {
    const dr = DetachedRabiolaEntity.fromExtractedPiece(p, 910, cutA.rabiolaPalette);
    scene.add(dr.rabiola.group);
    mgr.detachedRabiolas.push(dr);
  }

  assert.equal(cutB.rabiolaMeters, origRabB, 'Slicing A rabiola must not alter B rabiola length');
  assert.equal(cutB.trailingLineMeters, origLineB, 'Slicing A rabiola must not alter B line length');
  assert.equal(cutA.trailingLineMeters, origLineA, 'Slicing A rabiola must not alter A trailing line');

  // Slice B's trailing line -> B's rabiola & A's line/rabiola remain isolated
  const splitLineB = entryB.trailingLine.splitIntoPieces(0.4, { x: -0.8, y: 0.2, z: 0.4 }, 1)!;
  assert.equal(splitLineB.pieces.length, 1);
  cutB.trailingLineMeters = splitLineB.keptMeters;
  for (const p of splitLineB.pieces) {
    const dl = entryB.trailingLine.createDetachedPiece(p);
    scene.add(dl.lineMesh);
    mgr.detachedLinePieces.push(dl);
  }

  assert.ok(cutA.rabiolaMeters < origRabA);
  assert.equal(cutB.rabiolaMeters, origRabB, 'Slicing B trailing line must not alter B rabiola');
  assert.equal(cutA.trailingLineMeters, origLineA, 'Slicing B trailing line must not alter A trailing line');

  // Step world manager multiple ticks and verify stability & clean disposal
  const dummyKite = createInitialKiteState(player);
  launchKite(dummyKite, player, 18);
  for (let i = 0; i < 15; i++) {
    const res = mgr.update(
      i * 0.03,
      0.03,
      dummyKite,
      null,
      'linha-comum',
      true,
      [],
      [],
      player,
      false,
      undefined,
      null,
      true,
    );
    assert.ok(Array.isArray(res.cutVoadaSliceEvents));
  }
  assert.ok(mgr.detachedRabiolas.length >= 1);
  assert.ok(mgr.detachedLinePieces.length >= 1);

  mgr.dispose();
  assert.equal(mgr.cutKites.length, 0);
  assert.equal(mgr.detachedRabiolas.length, 0);
  assert.equal(mgr.detachedLinePieces.length, 0);
});

test('Scenario 7: Hooked cut_voada slice event emits cutVoadaSliceEvent AND existing recovery / picotada remain compatible', () => {
  const player = createInitialPlayerState();
  player.x = 0;
  player.y = 0;
  player.z = 22;

  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.x = 0;
  playerKite.y = 18;
  playerKite.z = 2;

  const cut = makeTestCutKite('cut-hook-slice', {
    x: 0.25,
    y: 12,
    z: 10,
    rabiolaMeters: 16,
    trailingLineMeters: 18,
  });
  const cutRab = new KiteRabiola({ totalLengthMeters: 16 });
  cutRab.resetAt(new THREE.Vector3(0.25, 11.4, 10), new THREE.Vector3(0.5, -0.8, 0.2));

  const playerLinePos = makeSegmentArray(0, 1.35, 22, 0, 18, 2, 28);
  const multiSnag = createInitialMultiRabiolaSnagState();
  const cands: RabiolaSnagCandidate[] = [
    {
      mode: 'cut_voada',
      targetId: cut.cutId,
      targetName: cut.kiteName,
      cutKite: cut,
      rabiolaPositions: cutRab.getSpinePositions(),
      rabiolaCount: cutRab.getSpineCount(),
    },
  ];

  // Engage snag first with normal line contact
  let hooked = false;
  for (let i = 0; i < 6; i++) {
    const res = stepMultiRabiolaSnagSystem(
      multiSnag,
      playerKite,
      playerLinePos,
      0,
      28,
      'linha-chilena',
      cands,
      0.04,
      { playerPos: player, playerReelingIn: false },
    );
    if (res.hookedCutIds.has(cut.cutId)) {
      hooked = true;
      break;
    }
  }
  assert.equal(hooked, true, 'Snag must hook onto cut kite rabiola');

  // Strong sustained Puxão triggers cutVoadaSliceEvent with exact attachMode & cutParamU
  let sliceEvtCount = 0;
  let capturedEvt = null as (ReturnType<typeof stepMultiRabiolaSnagSystem>['cutVoadaSliceEvents'][number]) | null;
  for (let i = 0; i < 80; i++) {
    playerKite.isPulling = true;
    playerKite.tension = 0.94;
    playerKite.reelVelocity = 2.6;
    const res = stepMultiRabiolaSnagSystem(
      multiSnag,
      playerKite,
      playerLinePos,
      0,
      28,
      'linha-chilena',
      cands,
      0.04,
      { playerPos: player, playerReelingIn: false },
    );
    if (res.cutVoadaSliceEvents.length > 0) {
      sliceEvtCount += res.cutVoadaSliceEvents.length;
      capturedEvt = res.cutVoadaSliceEvents[0];
      break;
    }
  }
  assert.equal(sliceEvtCount, 1);
  assert.ok(capturedEvt);
  assert.equal(capturedEvt.cutId, cut.cutId);
  assert.equal(capturedEvt.attachMode, 'rabiola');
  assert.ok(capturedEvt.cutParamU >= 0 && capturedEvt.cutParamU <= 1);
  assert.ok(Math.hypot(capturedEvt.shearDir.x, capturedEvt.shearDir.y, capturedEvt.shearDir.z) > 0.5);

  // [E] recovery compatibility check
  const groundedCut = makeTestCutKite('cut-ground-rec', { x: 0.5, y: 0.2, z: 22.4, hasLanded: true });
  assert.equal(canRecoverCutKite(groundedCut, player), true);

  // Bot sever helper initializes clean voada physics fields on first step
  const bots = createInitialBotSims();
  const severed = severBotKite(bots[0], 303);
  stepCutKiteGlideFall(severed, { x: 1.5, y: 0.1, z: -2.4 }, 1 / 60, flatGround);
  assert.ok(Number.isFinite(severed.voadaSpinOmegaPitch));
  assert.ok(Number.isFinite(severed.voadaSpinOmegaRoll));

  cutRab.dispose();
});
