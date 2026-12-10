import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  BOT_RESPAWN_COOLDOWN_SEC,
  buildBotConfrontationPlacements,
  getBotCombatIntensityProfile,
  KiteBotWorldManager,
} from './kiteBots';
import { CRUZO_CONSTANTS } from './kiteCruzo';
import {
  createInitialKiteState,
  createKiteActionsController,
  KITE_PHYSICS_CONSTANTS,
  launchKite,
  stepKitePhysics,
} from './kitePhysics';
import type { PlayerState } from './types';
import { buildDefaultWorldMap } from './worldLayout';
import { cloneWorldMapDocument, validateWorldMapDocument } from './worldMapData';

const flatGround = () => 0;

function makeObserverPlayer(x = 120, z = 95): PlayerState {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI,
    pitch: 0.24,
    isGrounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };
}

test('KiteActionsInterface controls stepKitePhysics directly without keyboard/mouse simulation', () => {
  const player = makeObserverPlayer(0, 0);
  const kite = createInitialKiteState(player);
  launchKite(kite, player);
  kite.lineLength = 42;
  kite.targetLineLength = 42;

  const actions = createKiteActionsController(kite, 'tradicional');

  // 1. Girar bico + soltar tenteio + soltar linha
  actions.resetStep();
  actions.soltarTenteio();
  actions.girarBico(1);
  actions.soltarLinha(1.2);
  let elapsed = 0;
  for (let i = 0; i < 12; i++) {
    elapsed += 1 / 30;
    stepKitePhysics(kite, player, actions.getControlInput(), elapsed, 1 / 30, flatGround);
  }
  assert.ok(kite.isSpinning, 'girarBico must spin bico via real desbique physics');
  assert.ok(Math.abs(kite.bicoAngle) > 0.35, `Expected bico to tilt via girarBico, got ${kite.bicoAngle}`);
  assert.ok(kite.targetLineLength > 42, 'soltarLinha must increase real targetLineLength');

  // 2. Puxar locks bico angle and builds real tension
  actions.resetStep();
  actions.puxar();
  for (let i = 0; i < 12; i++) {
    elapsed += 1 / 30;
    stepKitePhysics(kite, player, actions.getControlInput(), elapsed, 1 / 30, flatGround);
  }
  assert.equal(kite.isPulling, true, 'puxar must engage real kite.isPulling');
  assert.ok(kite.tension > 0.3, `puxar must build real line tension, got ${kite.tension}`);

  // 3. Recolher linha reduces targetLineLength
  const lenBeforeReel = kite.lineLength;
  actions.resetStep();
  actions.soltarTenteio();
  actions.pararGiro();
  actions.recolherLinha(1.5);
  stepKitePhysics(kite, player, actions.getControlInput(), elapsed + 1 / 30, 1 / 30, flatGround);
  assert.ok(kite.targetLineLength < lenBeforeReel, 'recolherLinha must reduce targetLineLength');

  // 4. Manter linha resets reel/letOut step deltas cleanly
  actions.manterLinha();
  assert.equal(actions.getControlInput().reelInSteps, 0);
  assert.equal(actions.getControlInput().letOutSteps, 0);
});

test('2-bot real confrontation executes repeated puxões, lateral tenteios, line releases, and real-physics cuts while player observes', () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    const scene = new THREE.Scene();
    const placements = buildBotConfrontationPlacements({
      centerX: 120,
      centerZ: 120,
      count: 2,
      intensity: 'extremo',
    });
    const mgr = new KiteBotWorldManager(scene, 1, false, { manualPlacements: placements });
    mgr.setCombatIntensity('extremo');

    const obsPlayer = makeObserverPlayer(120, 95);
    const playerKite = createInitialKiteState(obsPlayer);
    playerKite.mode = 'stowed';

    const dt = 1 / 30;
    let elapsed = 0;
    let firstCutTime: number | null = null;
    const seenCutIds = new Set<string>();

    for (let i = 0; i < 45 * 30; i++) {
      elapsed += dt;
      mgr.update(
        elapsed,
        dt,
        playerKite,
        null,
        'linha-comum',
        false,
        [],
        [],
        { x: obsPlayer.x, y: obsPlayer.y, z: obsPlayer.z },
        false,
        undefined,
        null,
        true,
      );
      for (const c of mgr.cutKites) {
        if (!seenCutIds.has(c.state.cutId)) {
          seenCutIds.add(c.state.cutId);
          if (firstCutTime === null) firstCutTime = elapsed;
        }
      }
    }

    assert.ok(seenCutIds.size >= 1, `Expected at least 1 real-physics line cut in 45s duel, got ${seenCutIds.size}`);
    assert.ok(firstCutTime !== null && firstCutTime < 35, `Expected fast combat cut < 35s, got ${firstCutTime}`);

    for (const b of mgr.bots) {
      const stats = b.sim.combatStats!;
      assert.ok(stats.puxoes >= 8, `${b.sim.name} should execute repeated puxões (>=8), got ${stats.puxoes}`);
      assert.ok(stats.tenteios >= 10, `${b.sim.name} should execute frequent tenteios (>=10), got ${stats.tenteios}`);
      assert.ok(stats.soltarLinhas >= 6, `${b.sim.name} should soltar linha tactically (>=6), got ${stats.soltarLinhas}`);
      assert.ok(stats.directionChanges >= 6, `${b.sim.name} should alternate directions (>=6), got ${stats.directionChanges}`);
    }

    const marimbaCandidates = mgr.getMarimbaCutKiteCandidates();
    assert.ok(marimbaCandidates.length >= 1, 'Cut kites must produce valid marimba recovery candidates');
  } finally {
    console.warn = prevWarn;
  }
});

test('Multi-bot (3 bots) confrontation in intenso/extremo produces multiple cuts and faster relaunch than normal cooldown', () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    const normalProfile = getBotCombatIntensityProfile('normal');
    const intensoProfile = getBotCombatIntensityProfile('intenso');
    const extremoProfile = getBotCombatIntensityProfile('extremo');

    assert.ok(intensoProfile.cadenceMult > normalProfile.cadenceMult);
    assert.ok(extremoProfile.cadenceMult > intensoProfile.cadenceMult);
    assert.ok(extremoProfile.respawnSpeedMult > normalProfile.respawnSpeedMult);
    assert.equal(BOT_RESPAWN_COOLDOWN_SEC, 60);

    const scene = new THREE.Scene();
    const placements = buildBotConfrontationPlacements({
      centerX: 140,
      centerZ: 140,
      count: 3,
      intensity: 'extremo',
    });
    const mgr = new KiteBotWorldManager(scene, 1, false, { manualPlacements: placements });
    mgr.setCombatIntensity('extremo');

    const obsPlayer = makeObserverPlayer(140, 115);
    const playerKite = createInitialKiteState(obsPlayer);
    playerKite.mode = 'stowed';

    const dt = 1 / 30;
    let elapsed = 0;
    const seenCutIds = new Set<string>();
    let sawRelaunchAfterCut = false;
    const everCutBots = new Set<string>();

    for (let i = 0; i < 45 * 30; i++) {
      elapsed += dt;
      mgr.update(
        elapsed,
        dt,
        playerKite,
        null,
        'linha-comum',
        false,
        [],
        [],
        { x: obsPlayer.x, y: obsPlayer.y, z: obsPlayer.z },
        false,
        undefined,
        null,
        true,
      );
      for (const c of mgr.cutKites) {
        seenCutIds.add(c.state.cutId);
      }
      for (const b of mgr.bots) {
        if (b.sim.kite.mode === 'lost') everCutBots.add(b.sim.id);
        if (everCutBots.has(b.sim.id) && b.sim.kite.mode === 'flying') {
          sawRelaunchAfterCut = true;
        }
      }
    }

    assert.ok(seenCutIds.size >= 2, `Expected >= 2 real cuts in 3-bot extremo duel, got ${seenCutIds.size}`);
    assert.equal(sawRelaunchAfterCut, true, 'Under extremo test intensity, cut bots should relaunch cleanly within 45s');
  } finally {
    console.warn = prevWarn;
  }
});

test('WorldMapDocument preserves botCombatIntensity while core physics/cruzo constants stay intact', () => {
  const base = buildDefaultWorldMap();
  const placements = buildBotConfrontationPlacements({
    centerX: 50,
    centerZ: 50,
    count: 2,
    intensity: 'intenso',
  });
  base.botCombatIntensity = 'extremo';
  base.bots = placements;

  const cloned = cloneWorldMapDocument(base);
  const validated = validateWorldMapDocument(JSON.parse(JSON.stringify(cloned)));
  assert.ok(validated);
  assert.equal(validated.botCombatIntensity, 'extremo');
  assert.equal(validated.bots?.length, 2);
  assert.equal(validated.bots?.[0].combatIntensity, 'intenso');

  // Verify core physics & cruzo constants were not altered artificially
  assert.equal(KITE_PHYSICS_CONSTANTS.desbiqueSpinSpeedRad, 5.75);
  assert.equal(CRUZO_CONSTANTS.engageDistanceM, 1.05);
  assert.equal(CRUZO_CONSTANTS.contactDistanceM, 1.2);
  assert.equal(CRUZO_CONSTANTS.breakDistanceM, 1.85);
});
