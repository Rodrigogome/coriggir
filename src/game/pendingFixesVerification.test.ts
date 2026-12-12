import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createInitialCruzoState,
  createCutKiteFromPlayerState,
  CRUZO_CONSTANTS,
  isCutKiteSnagged,
  releaseCutKiteObstacleSnag,
  stepCruzoSystem,
  stepCutKiteGlideFall,
} from './kiteCruzo';
import {
  BOT_LINE_THREAD_VISUAL_OPTS,
  KiteLineSimulation,
  KitePhysicalLine,
} from './kiteLine';
import {
  applyObstacleSnagToFlyingKite,
  createInitialKiteState,
  stepKitePhysics,
} from './kitePhysics';
import { createInitialPlayerState } from './physics';
import { createInitialBotSims, KiteBotWorldManager } from './kiteBots';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import type { ObstacleSnagHit } from './obstacleSnag';

function setLineSpan(
  sim: KiteLineSimulation,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  startNode = 0,
): void {
  sim.initialized = true;
  sim.visible = true;
  const activeCount = sim.nodeCount - startNode;
  for (let i = 0; i < sim.nodeCount; i++) {
    const u = i <= startNode ? 0 : (i - startNode) / Math.max(1, activeCount - 1);
    const px = ax + (bx - ax) * u;
    const py = ay + (by - ay) * u;
    const pz = az + (bz - az) * u;
    sim.positions[i * 3] = px;
    sim.positions[i * 3 + 1] = py;
    sim.positions[i * 3 + 2] = pz;
  }
}

test('Cruzo cuts far-range crossing lines regardless of kite-to-kite distance and applies crisp deflection', () => {
  const player = createInitialPlayerState();
  player.x = -130;
  player.y = 0;
  player.z = 85;
  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.x = 130;
  playerKite.y = 138.6;
  playerKite.z = -175;
  playerKite.lineLength = 395;
  playerKite.targetLineLength = 395;
  playerKite.isPulling = true;
  playerKite.tension = 0.88;

  const botKite = createInitialKiteState(player);
  botKite.mode = 'flying';
  botKite.x = -145;
  botKite.y = 138.6;
  botKite.z = -175;
  botKite.lineLength = 415;
  botKite.targetLineLength = 415;
  botKite.isPulling = false;
  botKite.tension = 0.35;

  // Notice kites are 275m apart, while their lines intersect cleanly near (0, 70, -45)
  const kiteSep = Math.hypot(
    playerKite.x - botKite.x,
    playerKite.y - botKite.y,
    playerKite.z - botKite.z,
  );
  assert.ok(kiteSep > 250, `Kites should be very far apart (${kiteSep.toFixed(1)}m)`);

  const playerLine = new KitePhysicalLine(40);
  const botLine = new KitePhysicalLine(40);
  setLineSpan(playerLine.sim, -130, 1.4, 85, playerKite.x, playerKite.y, playerKite.z);
  setLineSpan(botLine.sim, 145, 1.4, 85, botKite.x, botKite.y, botKite.z, 4);

  const cruzo = createInitialCruzoState();
  let cutResult: 'none' | 'bot_cut' | 'player_cut' = 'none';
  let sawCrispPin = false;

  for (let i = 0; i < 60; i++) {
    setLineSpan(playerLine.sim, -130, 1.4, 85, playerKite.x, playerKite.y, playerKite.z);
    setLineSpan(botLine.sim, 145, 1.4, 85, botKite.x, botKite.y, botKite.z, 4);

    const out = stepCruzoSystem(
      cruzo,
      playerKite,
      playerLine.sim.positions,
      0,
      playerLine.sim.nodeCount,
      'linha-chilena-5',
      [
        {
          botId: 'bot-far-1',
          botKite,
          linePositions: botLine.sim.positions,
          startNode: 4, // also validate non-zero startNode works
          nodeCount: botLine.sim.nodeCount,
          botLineId: 'linha-comum',
        },
      ],
      0.03,
    );

    if (out.playerPin && out.playerPin.softBend === false && out.playerPin.strength >= 0.78) {
      sawCrispPin = true;
    }

    // Apply physical pins directly to line sim and verify nodes actually deflect toward contact
    playerLine.applyCruzoPinsAndSyncGeometry(out.playerPin ? [out.playerPin] : null);
    botLine.applyCruzoPinsAndSyncGeometry(out.botPin ? [out.botPin] : null);

    if (out.botCut) {
      cutResult = 'bot_cut';
      break;
    }
    if (out.playerCut) {
      cutResult = 'player_cut';
      break;
    }
  }
  playerLine.dispose();
  botLine.dispose();

  assert.equal(sawCrispPin, true, 'Lines crossing at far range must trigger firm physical pin deflection');
  assert.equal(cutResult, 'bot_cut', 'Pulling stronger chilena across far-away pipao_latao line must cut it cleanly');
});

test('External flying bots (e.g. manual hunter NPCs) participate in KiteBotWorldManager cruzo & cuts', () => {
  const scene = new THREE.Scene();
  const manager = new KiteBotWorldManager(scene, 1, false, { manualPlacements: [] });

  const player = createInitialPlayerState();
  player.x = -35;
  player.y = 0;
  player.z = 25;
  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.x = 45;
  playerKite.y = 32;
  playerKite.z = -35;
  playerKite.lineLength = 105;
  playerKite.targetLineLength = 105;
  playerKite.isPulling = true;
  playerKite.tension = 0.92;

  const playerLine = new KitePhysicalLine(37);
  setLineSpan(playerLine.sim, player.x, 1.4, player.z, playerKite.x, playerKite.y, playerKite.z);

  const extSim = createInitialBotSims(() => 0.5)[0];
  extSim.id = 'hunter-manual-1';
  extSim.name = 'Caçador Teste';
  extSim.kiteName = 'Pipão Teste';
  extSim.lineId = 'linha-comum';
  extSim.player.x = 40;
  extSim.player.y = 0;
  extSim.player.z = 25;
  const extSimKite = extSim.kite;
  extSimKite.mode = 'flying';
  extSimKite.x = -45;
  extSimKite.y = 31.8;
  extSimKite.z = -35;
  extSimKite.lineLength = 105;
  extSimKite.targetLineLength = 105;
  extSimKite.isPulling = false;
  extSimKite.tension = 0.30;
  const extLine = new KitePhysicalLine(30);
  const startNode = 4;
  setLineSpan(extLine.sim, 40, 1.4, 25, extSimKite.x, extSimKite.y, extSimKite.z, startNode);

  let extCutCalled = false;
  let extPinsReceived = false;

  const externalFlyer = {
    botId: 'hunter-manual-1',
    name: 'Caçador Teste',
    sim: extSim,
    line: extLine,
    rabiola: null,
    kite: {
      group: new THREE.Group(),
    } as never,
    lineStartNode: startNode,
    onCut: () => {
      extCutCalled = true;
      extSimKite.mode = 'lost';
    },
    onApplyPins: (cruzoPin: unknown) => {
      if (cruzoPin) extPinsReceived = true;
    },
  };

  for (let i = 0; i < 65; i++) {
    setLineSpan(playerLine.sim, player.x, 1.4, player.z, playerKite.x, playerKite.y, playerKite.z);
    if (extSimKite.mode === 'flying') {
      setLineSpan(extLine.sim, 40, 1.4, 25, extSimKite.x, extSimKite.y, extSimKite.z, startNode);
    }
    const res = manager.update(
      i * 0.03,
      0.03,
      playerKite,
      playerLine,
      'linha-chilena-5',
      true,
      [],
      [],
      player,
      true,
      undefined,
      null,
      true,
      undefined,
      'tradicional',
      2.2,
      [externalFlyer],
    );
    if (res.justCutId === 'hunter-manual-1') break;
  }

  assert.equal(extPinsReceived, true, 'External flying bots must receive cruzo pin deflection');
  assert.equal(extCutCalled, true, 'External flying bots must be physically cuttable via cruzo');
  playerLine.dispose();
  extLine.dispose();
  manager.dispose();
});

test('Visual line thinning preserves physical collision radius and trims bloated ribbon/thread opacity', () => {
  assert.ok(CRUZO_CONSTANTS.engageDistanceM >= 1.0, 'Engage distance must stay intact when thinning visuals');
  assert.ok(CRUZO_CONSTANTS.contactDistanceM >= 1.15, 'Collision radius must stay intact when thinning visuals');
  assert.ok(BOT_LINE_THREAD_VISUAL_OPTS.nearAlpha !== undefined && BOT_LINE_THREAD_VISUAL_OPTS.nearAlpha <= 0.45);
  assert.ok(BOT_LINE_THREAD_VISUAL_OPTS.farAlpha !== undefined && BOT_LINE_THREAD_VISUAL_OPTS.farAlpha <= 0.26);
  assert.ok(BOT_LINE_THREAD_VISUAL_OPTS.attenRate !== undefined && BOT_LINE_THREAD_VISUAL_OPTS.attenRate >= 0.032);
});

test('Wire snag differentiates quick LMB taps (shakes & frees without snapping) vs sustained LMB hold (ramps tension, snaps, drops to voada)', () => {
  const flatGround = () => 0;
  const player = createInitialPlayerState();
  player.x = 0;
  player.y = 0;
  player.z = 10;

  const wireHit: ObstacleSnagHit = {
    obstacleId: 'wire-test-1',
    snagKind: 'power_wire',
    snagBy: 'body',
    partLabel: 'fio elétrico',
    contactPoint: { x: 0, y: 9.5, z: 0 },
    normal: { x: 0, y: 1, z: 0 },
    tangent: { x: 1, y: 0, z: 0 },
    resistance: 1.0,
    lineParamU: 0,
    rabiolaParamU: 0,
    solidPushOut: null,
  };

  // Scenario A: Quick repeated LMB taps (80ms hold + 120ms release) must shake & free the kite WITHOUT snapping
  const tapKite = createInitialKiteState(player);
  applyObstacleSnagToFlyingKite(tapKite, wireHit, flatGround);

  let tappedReleased = false;
  let tappedSnapped = false;
  let maxTapTension = 0;
  for (let tap = 0; tap < 8; tap++) {
    // Hold 0.09s (3 frames of 0.03s)
    for (let f = 0; f < 3; f++) {
      const step = stepKitePhysics(
        tapKite,
        player,
        { isPulling: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
        (tap * 7 + f) * 0.03,
        0.03,
        flatGround,
      );
      maxTapTension = Math.max(maxTapTension, tapKite.tension);
      if (step.snagWireSnap) tappedSnapped = true;
      if (step.snagReleased) tappedReleased = true;
      if (tappedReleased || tappedSnapped) break;
    }
    if (tappedReleased || tappedSnapped) break;
    // Release 0.12s (4 frames of 0.03s)
    for (let f = 0; f < 4; f++) {
      const step = stepKitePhysics(
        tapKite,
        player,
        { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
        (tap * 7 + 3 + f) * 0.03,
        0.03,
        flatGround,
      );
      if (step.snagWireSnap) tappedSnapped = true;
      if (step.snagReleased) tappedReleased = true;
      if (tappedReleased || tappedSnapped) break;
    }
    if (tappedReleased || tappedSnapped) break;
  }

  assert.equal(tappedSnapped, false, 'Quick light LMB taps must NEVER snap the main line on a power wire');
  assert.equal(tappedReleased, true, 'Several quick LMB taps must shake the kite free from the wire');
  assert.equal(tapKite.obstacleSnagged, false, 'Freed kite must clear snag state and resume normal flight');
  assert.ok(maxTapTension < 0.72, `Quick taps must stay controlled below breaking tension (got ${maxTapTension.toFixed(2)})`);

  // Scenario B: Sustained strong LMB hold progressively increases tension and snaps after grace window
  const holdKite = createInitialKiteState(player);
  applyObstacleSnagToFlyingKite(holdKite, wireHit, flatGround);

  let holdSnapped = false;
  let snapFrame = -1;
  const tensionTrace: number[] = [];
  for (let i = 0; i < 120; i++) {
    const step = stepKitePhysics(
      holdKite,
      player,
      { isPulling: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * 0.03,
      0.03,
      flatGround,
    );
    tensionTrace.push(holdKite.tension);
    if (step.snagWireSnap) {
      holdSnapped = true;
      snapFrame = i;
      break;
    }
  }

  assert.equal(holdSnapped, true, 'Sustained LMB hold on wire snag must snap the main line');
  assert.ok(snapFrame > 12, `Must NOT snap immediately on first touch/frame (snapped at frame ${snapFrame})`);
  assert.ok(
    tensionTrace[snapFrame] > tensionTrace[0] + 0.35,
    `Tension must ramp progressively from ${tensionTrace[0].toFixed(2)} to ${tensionTrace[snapFrame].toFixed(2)}`,
  );

  // Verify wire-snapped kite converts cleanly to free voada flight when snag is released on snap
  const cutState = createCutKiteFromPlayerState({
    playerKite: holdKite,
    modelId: 'tradicional',
    kiteName: 'Pipa Teste',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 5,
    cutParamPlayer: 0.65,
    cutSeq: 1,
  });
  releaseCutKiteObstacleSnag(cutState, { x: 1.0, y: -1.15, z: 0.8 }, 2.6);
  assert.equal(isCutKiteSnagged(cutState), false);
  const yBefore = cutState.y;
  for (let i = 0; i < 40; i++) {
    stepCutKiteGlideFall(cutState, { x: 1.5, y: 0, z: 0.4 }, 0.03, flatGround, []);
  }
  assert.ok(cutState.y < yBefore - 0.5, 'Wire-snapped kite released into voada must glide/descend normally');
});
