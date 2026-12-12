import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createInitialKiteState,
  getPlayerHandPosition,
  stepKitePhysics,
} from './kitePhysics';
import { createInitialPlayerState } from './physics';
import { DetachedRabiolaEntity, KiteRabiola } from './kiteRabiola';
import { CutTrailingLineSim, KiteLineSimulation, type PowerWireSpan } from './kiteLine';
import {
  stepDetachedPiecesCollisionAndAparo,
  stepRabiolaPicotadaPair,
  createRabiolaPicotadaPairState,
  type DetachedPieceCarrier,
  type DetachedRabiolaPieceInteractable,
} from './kiteCruzo';
import { KiteBotWorldManager } from './kiteBots';
import { WorldObstacleSnagIndex } from './obstacleSnag';
import { createDefaultCustomizationForModel, type KiteModelId } from './kiteCustomization';
import type { BotPlacementSpec, HouseSpec, PoleSpec } from './types';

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
    const t = i / Math.max(1, count - 1);
    arr[i * 3] = ax + (bx - ax) * t;
    arr[i * 3 + 1] = ay + (by - ay) * t;
    arr[i * 3 + 2] = az + (bz - az) * t;
  }
  return arr;
}

// ---------------------------------------------------------------------------
// 1. RABIOLA SLIDING SMOOTHLY ON CONSTRUCTIONS WITHOUT SNAGGING OR CLIPPING
// ---------------------------------------------------------------------------
test('1. Rabiola and ribbons slide smoothly across building walls/roofs without snagging kite body or penetrating', () => {
  const house: HouseSpec = {
    id: 'test-house-slide',
    x: 0,
    z: 8,
    baseY: 0,
    width: 8,
    depth: 8,
    height: 5,
    rotationY: 0,
    wallColor: '#e2e8f0',
    trimColor: '#ffffff',
    accentColor: '#b45309',
    roofStyle: 'brasilit',
    stories: 1,
    hasWaterTank: false,
  };
  const index = new WorldObstacleSnagIndex({
    houses: [house],
    groundHeightFn: flatGround,
  });

  const rab = new KiteRabiola({ totalLengthMeters: 8.5, colorPalette: ['#ef4444', '#ffffff'] });
  const anchor = new THREE.Vector3(0, 7.6, 2.2);
  rab.resetAt(anchor, new THREE.Vector3(0, -0.35, 1));

  // Solid box + sloped pitched roof resolver matching house bounds
  const solidResolver = (x: number, y: number, z: number) => {
    const res = index.resolvePointSolidClearance(x, y, z, 0.06);
    return res.collided ? { x: res.x, y: res.y, z: res.z } : null;
  };

  const spineHeights: number[] = [];
  for (let i = 0; i < 90; i++) {
    const movedAnchor = new THREE.Vector3(
      Math.sin(i * 0.05) * 1.4,
      7.6 - i * 0.004,
      2.2 + i * 0.03,
    );
    rab.update(
      movedAnchor,
      {
        windX: 0.6,
        windY: -0.2,
        windZ: 7.5,
        kiteVx: 0.2,
        kiteVy: -0.2,
        kiteVz: 1.0,
        desbiquePulse: 0.2,
        isPulling: false,
        desbiqueActive: true,
        solidObstacleResolver: solidResolver,
      },
      i * 0.025,
      0.025,
      flatGround,
    );
    const spine = rab.getSpinePositions();
    const n = rab.getSpineCount();
    // Verify no spine node sits deep inside the solid wall core (|x| < 3.65, 4.35 < z < 11.65, y < 4.7)
    for (let k = 1; k < n; k++) {
      const sx = spine[k * 3];
      const sy = spine[k * 3 + 1];
      const sz = spine[k * 3 + 2];
      assert.ok(Number.isFinite(sx) && Number.isFinite(sy) && Number.isFinite(sz));
      if (Math.abs(sx) < 3.65 && sz > 4.35 && sz < 11.65) {
        assert.ok(
          sy >= 4.75,
          `Rabiola node ${k} clipped inside house wall core at (${sx.toFixed(2)}, ${sy.toFixed(2)}, ${sz.toFixed(2)})`,
        );
      }
    }
    spineHeights.push(spine[(n - 1) * 3 + 1]);

    // While kite body itself is clear above the house (y ~ 8.5), detectKiteSnag must NOT trap on rabiola-wall/roof contact
    const hit = index.detectKiteSnag({
      x: movedAnchor.x,
      y: movedAnchor.y + 1.0,
      z: movedAnchor.z,
      vx: 0.2,
      vy: -0.2,
      vz: 1.0,
      yaw: 0,
      pitch: 0.24,
      roll: 0,
      kiteScale: 2.2,
      modelId: 'tradicional',
      rabiolaPositions: spine,
      rabiolaNodeCount: n,
      rabiolaMeters: 8.5,
      groundHeightFn: flatGround,
    });
    assert.equal(hit, null, 'Rabiola sliding over building wall/roof must NEVER snag the kite body');
  }

  const tailMotionSpread = Math.max(...spineHeights) - Math.min(...spineHeights);
  assert.ok(tailMotionSpread > 0.12, 'Rabiola must slide smoothly with wind/gravity across roof/wall');
  rab.dispose();
});

// ---------------------------------------------------------------------------
// 2. VOADA & PLAYER LINES SLIDE OVER POWER WIRES; ONLY KITE BODY SNAGS WIRE
// ---------------------------------------------------------------------------
test('2. Long active lines, voada trailing lines, and rabiolas glide past power wires; only direct kite body snags', () => {
  const poles: PoleSpec[] = [
    { id: 'p1', x: -15, z: 100, rotationY: 0, baseY: 0, hasTransformer: false },
    { id: 'p2', x: 15, z: 100, rotationY: 0, baseY: 0, hasTransformer: false },
  ];
  const wire: PowerWireSpan = {
    ax: -15, ay: 8.3, az: 100,
    mx: 0, my: 7.7, mz: 100,
    bx: 15, by: 8.3, bz: 100,
  };
  const index = new WorldObstacleSnagIndex({
    poles,
    powerWireSpans: [wire],
    groundHeightFn: flatGround,
  });

  // (a) Very high kite with 310m line sweeping directly across the low overhead wire at z=100
  const lineSim = new KiteLineSimulation(32);
  lineSim.resetConnected({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 95, z: 285 }, 0.12);
  for (let i = 0; i < 45; i++) {
    lineSim.step({
      reelExit: { x: 0, y: 1.4, z: 0 },
      kiteAttach: { x: Math.sin(i * 0.1) * 4, y: 20 - i * 0.25, z: 285 },
      connectedToKite: true,
      lineLength: 310,
      tension: 0.38,
      desbiqueActive: true,
      desbiqueSlack: 0.5,
      desbiquePulse: 0.1,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: 0.5,
      windY: 0.1,
      windZ: 7.5,
      kiteVx: 0,
      kiteVy: -0.2,
      kiteVz: 2.0,
      elapsedTime: i * 0.03,
      dt: 0.03,
      groundHeightFn: flatGround,
      powerWireSpans: [wire],
    });
    assert.equal(lineSim.obstacleContact.snagged, false, 'Long line crossing power wire must slide freely');
    assert.equal(lineSim.obstacleContact.contactKind, null);
  }

  // (b) Cut voada trailing line (120m) dragging across the power wire slides cleanly
  const cutTrail = new CutTrailingLineSim(20, 120);
  const trailInit = makeSegmentArray(0, 18, 130, 0, 2.0, 70, 20);
  cutTrail.resetFromLineSlice(trailInit, 0, 20, 0, { x: 0, y: 18, z: 130 }, 120);
  for (let i = 0; i < 40; i++) {
    const kiteY = 18 - i * 0.08;
    const kiteZ = 130 + i * 0.4;
    cutTrail.step(
      { x: 0, y: kiteY, z: kiteZ },
      { x: 0.6, y: 0, z: 6.5 },
      i * 0.03,
      0.03,
      flatGround,
      false,
    );
    const voadaHit = index.detectKiteSnag({
      x: 0,
      y: kiteY,
      z: kiteZ,
      vx: 0.6,
      vy: -0.4,
      vz: 4.0,
      yaw: 0,
      pitch: 0.15,
      roll: 0,
      kiteScale: 2.2,
      modelId: 'tradicional',
      trailingPositions: cutTrail.positions,
      trailingNodeCount: cutTrail.nodeCount,
      groundHeightFn: flatGround,
    });
    assert.equal(voadaHit, null, 'Voada trailing line crossing power wire must NEVER snag the kite');
  }

  // (c) Direct kite body contact on the wire STILL snags cleanly at the real contact point
  const directBodyHit = index.detectKiteSnag({
    x: 0,
    y: 7.72,
    z: 100,
    vx: 0,
    vy: -2.0,
    vz: 0.5,
    yaw: 0,
    pitch: 0.1,
    roll: 0,
    kiteScale: 2.2,
    modelId: 'tradicional',
    groundHeightFn: flatGround,
  });
  assert.ok(directBodyHit, 'Direct kite body impact on wire must still snag');
  assert.equal(directBodyHit!.snagKind, 'power_wire');
  assert.equal(directBodyHit!.snagBy, 'body');
});

// ---------------------------------------------------------------------------
// 3 & 4. SLICING FLYING BOT RABIOLA (REAL SEPARATION) + RECOVERY WITHOUT DUPLICATION
// ---------------------------------------------------------------------------
test('3 & 4a. Slicing flying bot rabiola cuts only severed portion with shear impulse, blocks instant sticking, and bot keeps flying', () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    const scene = new THREE.Scene();
    const botPlacement: BotPlacementSpec = {
      id: 'bot-picotada-test',
      name: 'Bot Picotada',
      presetKey: 'padrao',
      x: 0,
      z: 0,
      rotationY: Math.PI,
      shirtHex: '#ef4444',
      shortsHex: '#0f172a',
      capHex: '#facc15',
      skinHex: '#c68b5e',
      modelId: 'tradicional',
      kiteName: 'Pipinha Bot',
      targetLineLength: 26,
      lineId: 'linha-comum',
      combatIntensity: 'normal',
    };
    const mgr = new KiteBotWorldManager(scene, 1, false, { manualPlacements: [botPlacement] });
    const bot = mgr.bots[0];
    assert.ok(bot && bot.rabiola);
    bot.sim.kite.mode = 'flying';
    bot.sim.kite.rabiolaMeters = 12;
    bot.sim.kite.initialRabiolaMeters = 12;

    // Position bot kite & rabiola spine clearly at y=16..13 around z=22..30
    bot.sim.kite.x = 0;
    bot.sim.kite.y = 18;
    bot.sim.kite.z = 22;
    const tailAnchor = new THREE.Vector3(0, 17.2, 22.3);
    bot.rabiola!.resetAt(tailAnchor, new THREE.Vector3(0, -0.5, 1));
    const rc = bot.rabiola!.getSpineCount();
    const spine = new Float32Array(rc * 3);
    for (let i = 0; i < rc; i++) {
      const u = i / Math.max(1, rc - 1);
      spine[i * 3] = 0;
      spine[i * 3 + 1] = 17.2 - u * 4.0;
      spine[i * 3 + 2] = 22.3 + u * 8.0;
    }
    bot.rabiola!.tail.physics.resetFromWorldSlice(spine, rc);

    // Player kite & taut high-power line sawing right across u ~ 0.45 of bot's rabiola
    const player = createInitialPlayerState();
    const playerKite = createInitialKiteState(player);
    playerKite.mode = 'flying';
    playerKite.isPulling = true;
    playerKite.tension = 0.94;
    playerKite.x = 12;
    playerKite.y = 26;
    playerKite.z = 32;

    const pLineMidZ = 22.3 + 0.45 * 8.0;
    const pLineMidY = 17.2 - 0.45 * 4.0;
    const pLine = makeSegmentArray(-10, pLineMidY - 1.5, pLineMidZ, 12, pLineMidY + 1.5, pLineMidZ, 24);

    // Step picotada pair directly to trigger a real slice
    const pair = createRabiolaPicotadaPairState();
    let sliceParam = -1;
    let shearDir: { x: number; y: number; z: number } | undefined;
    for (let step = 0; step < 60; step++) {
      const movingLine = makeSegmentArray(
        -10 + Math.sin(step * 0.4) * 0.8,
        pLineMidY - 1.5,
        pLineMidZ,
        12 + Math.sin(step * 0.4) * 0.8,
        pLineMidY + 1.5,
        pLineMidZ,
        24,
      );
      const res = stepRabiolaPicotadaPair(
        pair,
        movingLine,
        0,
        24,
        'linha-hyperion',
        playerKite,
        bot.rabiola!.getSpinePositions(),
        rc,
        bot.sim.kite,
        0.04,
      );
      if (res.picotada) {
        sliceParam = res.paramU;
        shearDir = res.shearDir;
        break;
      }
    }
    assert.ok(sliceParam > 0.15 && sliceParam < 0.85, `Expected slice param in middle of tail, got ${sliceParam}`);
    assert.ok(shearDir && Math.hypot(shearDir.x, shearDir.y, shearDir.z) > 0.5, 'Expected real perpendicular shear impulse direction');

    // Split using splitAtParamIntoPieces + DetachedRabiolaEntity.fromExtractedPiece with cutter unhookable grace
    const keptLenBefore = bot.rabiola!.getTotalLengthMeters();
    const split = bot.rabiola!.splitAtParamIntoPieces(sliceParam, shearDir, 0);
    assert.ok(split && split.pieces.length >= 1, 'Split must return kept spine and detached outer tail piece');
    assert.ok(
      bot.rabiola!.getTotalLengthMeters() < keptLenBefore - 1.0,
      'Bot kept rabiola must be shorter while remaining attached to bot kite',
    );
    assert.ok(bot.rabiola!.isInitialized(), 'Bot rabiola inner segment must stay active on flying bot kite');

    const detached = DetachedRabiolaEntity.fromExtractedPiece(
      split!.pieces[0],
      4101,
      ['#ef4444', '#ffffff'],
    );
    detached.unhookableById = 'player';
    detached.unhookableRemainingSec = 0.8;
    assert.equal(detached.unhookableById, 'player');
    assert.ok(detached.unhookableRemainingSec > 0.7);

    // Step detached piece collision right after slice: player line MUST NOT immediately grab it during grace window!
    const playerCarrier: DetachedPieceCarrier = {
      id: 'player',
      kind: 'player',
      lineId: 'linha-comum',
      anchorPos: { x: 0, y: 1.4, z: 0 },
      kite: playerKite,
      linePositions: pLine,
      startNode: 0,
      nodeCount: 24,
      isReelingIn: false,
    };
    const rabInteractable: DetachedRabiolaPieceInteractable = {
      id: detached.id,
      positions: detached.rabiola.getSpinePositions(),
      nodeCount: detached.rabiola.getSpineCount(),
      totalLengthMeters: detached.rabiola.getTotalLengthMeters(),
      hookedById: detached.hookedById,
      hookParamPiece: detached.hookParamPiece,
      hookParamLine: detached.hookParamLine,
      hookElapsed: detached.hookElapsed,
      hasLanded: detached.hasLanded,
      collected: detached.collected,
      unhookableById: detached.unhookableById,
      unhookableRemainingSec: detached.unhookableRemainingSec,
    };

    const immediateCheck = stepDetachedPiecesCollisionAndAparo(
      [playerCarrier],
      [],
      [rabInteractable],
      0.03,
    );
    assert.equal(
      rabInteractable.hookedById,
      null,
      'Freshly sliced rabiola must NOT stick immediately to the cutter player line',
    );
    assert.equal(immediateCheck.capturedRabiolas.length, 0);

    // After stepping naturally in the wind past grace period, detached piece has flown outward/downward with real inertia
    const startSpine = detached.rabiola.getSpinePositions();
    const startCenterZ = startSpine[Math.floor(detached.rabiola.getSpineCount() / 2) * 3 + 2];
    for (let i = 0; i < 45; i++) {
      detached.update({ x: 1.0, y: 0.1, z: 7.5 }, i * 0.03, 0.03, flatGround);
    }
    const endSpine = detached.rabiola.getSpinePositions();
    const endCenterZ = endSpine[Math.floor(detached.rabiola.getSpineCount() / 2) * 3 + 2];
    assert.ok(detached.unhookableRemainingSec <= 0.001, 'Grace timer expires naturally');
    assert.ok(endCenterZ > startCenterZ + 0.5, 'Detached severed rabiola flies naturally with wind');
    assert.equal(detached.collected, false, 'Severed rabiola must never vanish or auto-collect midair');

    // Bot itself keeps flying normally with remaining rabiola
    const dummyPlayerKite = createInitialKiteState(player);
    dummyPlayerKite.mode = 'stowed';
    for (let i = 0; i < 30; i++) {
      mgr.update(i * 0.03, 0.03, dummyPlayerKite, null, 'linha-comum', false, [], [], { x: 0, y: 0, z: 50 });
    }
    assert.equal(bot.sim.kite.mode, 'flying', 'Bot kite must continue flying normally after rabiola picotada');
    assert.ok(bot.rabiola!.getTotalLengthMeters() > 0.5, 'Remaining rabiola stays attached to flying bot');

    detached.dispose();
    mgr.dispose();
  } finally {
    console.warn = prevWarn;
  }
});

test('4b. Hooked sliced rabiola stays on line without vanishing midair, collects only when reeled to reach, and missed piece falls to ground', () => {
  // Part A: Missed severed rabiola falls naturally to the ground and does not disappear
  const missedSpine = makeSegmentArray(0, 12, 10, 0, 10, 16, 12);
  const missed = new DetachedRabiolaEntity(
    6.2,
    missedSpine,
    12,
    4102,
    ['#ef4444', '#ffffff'],
  );
  for (let i = 0; i < 360; i++) {
    missed.update({ x: 0.4, y: 0, z: 2.2 }, i * 0.04, 0.04, flatGround);
    if (missed.hasLanded) break;
  }
  assert.equal(missed.hasLanded, true, 'Uncaught severed rabiola must fall naturally to ground');
  assert.equal(missed.collected, false, 'Uncaught severed rabiola must stay on ground, never auto-collected/deleted');
  missed.dispose();

  // Part B: Hooked severed rabiola stays attached when NOT reeled in (even > 5 seconds!)
  const anchor = { x: 0, y: 1.4, z: 0 };
  const player = createInitialPlayerState();
  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.x = 0;
  playerKite.y = 26;
  playerKite.z = 30;

  // Player line crosses (0, 14.52, 16) at t ~ 0.533; hookedSpine crosses squarely perpendicular in X!
  const hookedSpine = makeSegmentArray(-3.0, 14.52, 16, 3.0, 14.52, 16, 12);
  const hooked = new DetachedRabiolaEntity(
    6.0,
    hookedSpine,
    12,
    4103,
    ['#22c55e', '#ffffff'],
  );

  const playerLine = makeSegmentArray(anchor.x, anchor.y, anchor.z, playerKite.x, playerKite.y, playerKite.z, 24);
  const carrier: DetachedPieceCarrier = {
    id: 'player',
    kind: 'player',
    lineId: 'linha-comum',
    anchorPos: anchor,
    kite: playerKite,
    linePositions: playerLine,
    startNode: 0,
    nodeCount: 24,
    isReelingIn: false,
  };
  const rabItem: DetachedRabiolaPieceInteractable = {
    id: hooked.id,
    positions: hooked.rabiola.getSpinePositions(),
    nodeCount: hooked.rabiola.getSpineCount(),
    totalLengthMeters: hooked.rabiola.getTotalLengthMeters(),
    hookedById: null,
    hookParamPiece: 0.5,
    hookParamLine: 0.5,
    hookElapsed: 0,
    hasLanded: false,
    collected: false,
    unhookableById: null,
    unhookableRemainingSec: 0,
  };

  // First tick: player line aparou the detached rabiola cleanly at mid-line (~21m away)
  const resHook = stepDetachedPiecesCollisionAndAparo([carrier], [], [rabItem], 0.04);
  assert.equal(rabItem.hookedById, 'player', 'Player line should aparar detached rabiola at intersection');
  assert.equal(resHook.capturedRabiolas.length, 0, 'Must NOT collect immediately midair far from player');

  // Step for 5.0 seconds WITHOUT reeling in: must NEVER auto-collect on a timer!
  for (let i = 0; i < 125; i++) {
    const resIdle = stepDetachedPiecesCollisionAndAparo([carrier], [], [rabItem], 0.04);
    assert.equal(resIdle.capturedRabiolas.length, 0, 'Hooked rabiola must NOT vanish/auto-collect midair before reeling');
    assert.equal(rabItem.collected, false);
  }

  // Now reel in until the hooked rabiola actually slides down within reach of player anchor
  carrier.isReelingIn = true;
  let collectedCount = 0;
  for (let i = 0; i < 120; i++) {
    const resReel = stepDetachedPiecesCollisionAndAparo([carrier], [], [rabItem], 0.05);
    if (resReel.capturedRabiolas.length > 0) {
      collectedCount += resReel.capturedRabiolas.length;
      rabItem.collected = true;
      break;
    }
    const pin = resReel.rabiolaPiecePins.get(rabItem.id);
    if (pin) {
      hooked.update({ x: 0.5, y: 0, z: 3.0 }, i * 0.05, 0.05, flatGround, null, false, pin);
      rabItem.positions = hooked.rabiola.getSpinePositions();
    }
  }
  assert.equal(collectedCount, 1, 'Reeling hooked rabiola into reach collects it exactly once');
  assert.equal(rabItem.collected, true);

  // Subsequent ticks must NEVER duplicate collection
  const resAfter = stepDetachedPiecesCollisionAndAparo([carrier], [], [rabItem], 0.05);
  assert.equal(resAfter.capturedRabiolas.length, 0);

  hooked.dispose();
});

// ---------------------------------------------------------------------------
// 5. LINE DISCHARGE (2,000m) ACROSS ALL 6 KITE MODELS WITHOUT TENTEIOS
// ---------------------------------------------------------------------------
test('5. Discharging 2,000m of line lets ALL 6 kite types climb and advance naturally without requiring tenteios', () => {
  const configs: Array<{
    label: string;
    modelId: KiteModelId;
    kiteScale?: number;
    presetId?: 'latao';
  }> = [
    { label: 'Pipa (tradicional)', modelId: 'tradicional', kiteScale: 2.2 },
    { label: 'Pipão (tradicional latão)', modelId: 'tradicional', kiteScale: 3.05, presetId: 'latao' },
    { label: 'Raia', modelId: 'raia', kiteScale: 2.2 },
    { label: 'Peixinho', modelId: 'peixinho', kiteScale: 2.2 },
    { label: 'Raia Veloster', modelId: 'raia_veloster', kiteScale: 2.2 },
    { label: 'Flechinha', modelId: 'flechinha', kiteScale: 2.2 },
  ];

  for (const cfg of configs) {
    const player = createInitialPlayerState();
    const kite = createInitialKiteState(player);
    kite.maxLineLength = 2000;
    const custom = createDefaultCustomizationForModel(cfg.modelId);
    if (cfg.presetId) {
      custom.frame.presetId = cfg.presetId;
      custom.frame.spine.lengthCm = 76;
    }

    const hand = getPlayerHandPosition(player);
    const initialDist = Math.hypot(kite.x - hand.x, kite.y - hand.y, kite.z - hand.z);

    // Pure line discharge: player holds NO puxão and makes ZERO tenteios (`isPulling: false`, `isSpinning: false`)
    // Discharge 2,000m over the first ~20s, then let the kite keep sailing downwind with the released line.
    const dt = 0.05;
    for (let i = 0; i < 2000; i++) {
      stepKitePhysics(
        kite,
        player,
        {
          isPulling: false,
          isSpinning: false,
          reelInSteps: 0,
          letOutSteps: i < 500 ? 3.5 : 0,
          modelId: cfg.modelId,
          customization: custom,
          kiteScale: cfg.kiteScale,
        },
        i * dt,
        dt,
        flatGround,
      );
    }

    const finalDist = Math.hypot(kite.x - hand.x, kite.y - hand.y, kite.z - hand.z);
    assert.ok(
      kite.lineLength >= 1995 && kite.lineLength <= 2000 + 1e-6,
      `${cfg.label}: expected lineLength to discharge to ~2000m, got ${kite.lineLength.toFixed(1)}`,
    );
    assert.ok(
      finalDist >= 1750,
      `${cfg.label}: expected kite to sail far downwind toward 2000m without tenteios, reached only ${finalDist.toFixed(1)}m (from ${initialDist.toFixed(1)}m)`,
    );
    assert.ok(
      kite.y > hand.y + 40,
      `${cfg.label}: expected kite to climb cleanly into the sky while discharging 2000m, got y=${kite.y.toFixed(1)}`,
    );
  }
});
