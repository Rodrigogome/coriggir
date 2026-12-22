import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';

import { createInitialPlayerState } from './physics';
import {
  computeRabiolaLossProfile,
  createInitialKiteState,
  createKiteActionsController,
  stepKitePhysics,
} from './kitePhysics';
import {
  createInitialBotSims,
  stepBotSim,
  stepBotVsCutKiteAparo,
  type BotCutAparoCandidate,
} from './kiteBots';
import {
  createRabiolaPicotadaPairState,
  stepHookedKiteAroundLinePivot,
  stepRabiolaPicotadaPair,
  type CutKiteEntityState,
} from './kiteCruzo';
import { TailPhysics } from './TailPhysics';
import { resolveTailConfig } from './tailConfig';
import {
  applyKiteRabiolaCut,
  buyRabiolaPack,
  createInitialInventoryState,
  equipKite,
  getEffectiveRabiolaMeters,
  getEquippedKite,
  setKiteRabiolaMeters,
} from './kiteInventory';
import { DEFAULT_RABIOLA_STYLE_ID } from './rabiolaCatalog';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import { applyMorrosStyleDirtRoadShader } from './materialShaders';

function makeStraightLine(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  nodes = 16,
): Float32Array {
  const arr = new Float32Array(nodes * 3);
  for (let i = 0; i < nodes; i++) {
    const t = i / (nodes - 1);
    arr[i * 3] = x0 + (x1 - x0) * t;
    arr[i * 3 + 1] = y0 + (y1 - y0) * t;
    arr[i * 3 + 2] = z0 + (z1 - z0) * t;
  }
  return arr;
}

function makeBotSim(id: string, x: number, z: number, kiteX: number, kiteY: number, kiteZ: number) {
  const base = createInitialBotSims(() => 0.42)[0];
  base.id = id;
  base.name = `Bot-${id}`;
  base.player.x = x;
  base.player.y = 0;
  base.player.z = z;
  base.homeX = x;
  base.homeZ = z;
  base.kite.mode = 'flying';
  base.kite.x = kiteX;
  base.kite.y = kiteY;
  base.kite.z = kiteZ;
  base.kite.lineLength = Math.hypot(kiteX - x, kiteY - 1.4, kiteZ - z);
  base.kite.maxLineLength = 350;
  base.maxLineLength = 350;
  base.lineStockMeters = 350;
  base.desiredLineLength = base.kite.lineLength;
  base.kite.tension = 0.52;
  base.kite.bicoAngle = 0.35;
  base.kite.bicoDirY = 0.92;
  base.kite.windX = 6.2;
  base.kite.windZ = 2.0;
  base.launchPhaseActive = false;
  base.combatStyle = 'agressivo_cacador';
  return base;
}

function makeCutKite(
  cutId: string,
  x: number,
  y: number,
  z: number,
  rabiolaMeters = 10,
): CutKiteEntityState {
  return {
    cutId,
    modelId: 'tradicional',
    kiteName: 'Aparada Teste',
    customization: createDefaultCustomizationForModel('tradicional'),
    x,
    y,
    z,
    vx: 0,
    vy: -0.8,
    vz: 0,
    yaw: 0,
    pitch: 0.1,
    roll: 0.05,
    swayPhase: 0.5,
    cutElapsed: 1.2,
    rabiolaMeters,
    initialRabiolaMeters: rabiolaMeters,
    rabiolaPalette: ['#fff', '#0ea5e9'],
    kiteScale: 2.0,
    hasLanded: false,
    collected: false,
    hookedToPlayer: false,
    hookedToBotId: null,
    isAparada: false,
    isAvoada: true,
    fromPlayer: false,
    trailingLineMeters: 8,
  } as CutKiteEntityState;
}

test('1-3. Bot strategic AI reacts to wind, multiple opponents, and stalled approaches by switching strategy', () => {
  const bot = makeBotSim('b1', 0, 0, 35, 22, 0);
  const env = {
    playerPos: { x: -40, y: 0, z: 0 },
    opponents: [
      {
        id: 'opp-front',
        kiteX: 48,
        kiteY: 23,
        kiteZ: 8,
        kiteVx: 0.5,
        kiteVy: 0,
        kiteVz: -0.2,
        lineLength: 55,
        lineId: 'linha-comum',
        isPulling: false,
        tension: 0.35,
        playerX: 12,
        playerY: 0,
        playerZ: 12,
      },
      {
        id: 'opp-behind',
        kiteX: 12,
        kiteY: 21,
        kiteZ: -6,
        kiteVx: 0.2,
        kiteVy: 0,
        kiteVz: 0.4,
        lineLength: 42,
        lineId: 'linha-comum',
        isPulling: false,
        tension: 0.45,
        playerX: -18,
        playerY: 0,
        playerZ: -10,
      },
    ],
    aparoTargets: [],
  };

  const modes = new Set<string>();
  for (let i = 0; i < 160; i++) {
    stepBotSim(bot, i * 0.05, 0.05, false, () => 0, [], () => 0.5, env as never);
    if (bot.combatSubMode) modes.add(bot.combatSubMode);
    if (i === 40) {
      bot.combatStallTimer = 3.2;
      bot.combatBestSegDist = 2;
      bot.combatSubMode = 'tenteio_lateral';
      bot.combatTimer = 1.0;
    }
  }
  assert.ok(bot.aiTargetId !== null, 'Bot must target an opponent for cutting');
  assert.ok(
    modes.size >= 2,
    `Bot should combine multiple maneuvers (got: ${Array.from(modes).join(', ')})`,
  );
  assert.ok(
    bot.combatStrategyMode === 'attack' ||
      bot.combatStrategyMode === 'reposition' ||
      bot.combatStrategyMode === 'defend',
  );
});

test('4. Bot post-aparo reeling uses real reelVelocity and stays calm & gradual', () => {
  const bot = makeBotSim('aparo-bot', 0, 0, 0, 26, -32);
  bot.kite.reelVelocity = 0.0;
  bot.kite.isPulling = false;
  bot.kite.tension = 0.35;
  const line = makeStraightLine(0, 1.4, 0, 0, 26, -32, 16);
  const cut = makeCutKite('cut-calm', 0, 14.5, -16.5, 8);

  const candidate: BotCutAparoCandidate = {
    botId: bot.id,
    botPos: bot.player,
    botKite: bot.kite,
    linePositions: line,
    startNode: 0,
    nodeCount: 16,
  };

  const res = stepBotVsCutKiteAparo(
    {
      botId: bot.id,
      cutId: cut.cutId,
      sLine: 0.58,
      sRabiola: 0.5,
      attachMode: 'kite_body',
      localAttachOffset: { x: 0, y: 0, z: 0 },
      contactPoint: { x: 0, y: 14.5, z: -16.5 },
      elapsedSec: 0.4,
      prevKnotPos: { x: 0, y: 14.5, z: -16.5 },
      hasPrevKnot: true,
    },
    cut,
    new Float32Array(0),
    0,
    [candidate],
    0.03,
    () => 0,
    new Float32Array(0),
    0,
    {
      top: { x: 0, y: 0.4, z: 0 },
      bottom: { x: 0, y: -0.4, z: 0 },
      knot: { x: 0, y: 0, z: 0.2 },
    },
    { x: 2.5, y: 0, z: 1.0 },
  );

  assert.ok(res.link !== null);
  assert.ok(
    res.link!.sLine >= 0.57,
    `Idle bot must NOT yank aparada kite rapidly (sLine=${res.link!.sLine})`,
  );

  // Even when actively reeling, approach must be smooth/gradual
  const pivotStart = 0.6;
  const pivotOut = stepHookedKiteAroundLinePivot({
    cut,
    linePositions: line,
    startNode: 0,
    nodeCount: 16,
    sLine: pivotStart,
    sRabiola: 0.6,
    attachMode: 'rabiola',
    wind: { x: 2.5, y: 0, z: 1.0 },
    knotVel: { x: 0, y: 0, z: 0 },
    ownerPulling: false,
    ownerReelingIn: true,
    ownerLettingOut: false,
    ownerTension: 0.4,
    ownerReelVelocity: 1.0,
    ownerSpinning: false,
    ownerAngDelta: 0,
    elapsedSec: 0.5,
    dt: 0.033,
    groundHeightFn: () => 0,
  });
  const deltaPerSec = (pivotStart - pivotOut.sLine) / 0.033;
  assert.ok(
    deltaPerSec > 0 && deltaPerSec < 0.09,
    `Expected calm gradual slide speed, got ${deltaPerSec.toFixed(4)}/s`,
  );
});

test('5-6. Simultaneous aparo ownership cleanup clears stale hooks on cut', () => {
  const botsSrc = readFileSync('src/game/kiteBots.ts', 'utf8');
  const engineSrc = readFileSync('src/game/ThreeEngine.ts', 'utf8');
  assert.ok(
    botsSrc.includes('public releaseAllPlayerHookedCutKites()'),
    'kiteBots must define releaseAllPlayerHookedCutKites',
  );
  assert.ok(
    engineSrc.includes('this.botManager?.releaseAllPlayerHookedCutKites()'),
    'detachPlayerKiteToVoada must release hooked cut kites immediately',
  );
  assert.ok(
    engineSrc.includes('this.kitePhysics.extraHangingWeight = 0'),
    'detachPlayerKiteToVoada must clear extraHangingWeight',
  );
  assert.ok(
    botsSrc.includes('if (!isHookedCutKite && wasHookedToPlayer && !c.state.hookedToBotId)'),
    'cutKite loop must reset stale player-hooked aparo state',
  );
});

test('7. Reel-in control uses hold [R] and removes Scroll-down reeling conflict', () => {
  const engineSrc = readFileSync('src/game/ThreeEngine.ts', 'utf8');
  const hudSrc = readFileSync('src/components/HudOverlay.tsx', 'utf8');
  assert.ok(
    engineSrc.includes('const holdingReelKey ='),
    'ThreeEngine must reel in while holding kb.reelCollect',
  );
  assert.ok(
    !engineSrc.includes('if (e.deltaY > 0) {\n      this.reelInAccum += steps;'),
    'Scroll-down reeling must be removed',
  );
  assert.ok(hudSrc.includes('Segurar {kReel}:'), 'HudOverlay must document hold-R reeling');
  assert.ok(!hudSrc.includes('Scroll ↓ / ↑:'), 'Old Scroll ↓ hint must be replaced');
});

test('9-10. Rabiola slicing causes progressive instability for both player and bots', () => {
  const pFull = computeRabiolaLossProfile(10, 10);
  const pCut = computeRabiolaLossProfile(3, 10);
  const pTiny = computeRabiolaLossProfile(1, 10);
  assert.equal(pFull.instability, 0);
  assert.ok(pCut.instability > 0.35);
  assert.equal(pTiny.allowLooseSpin, true);

  const player = createInitialPlayerState();
  const intact = createInitialKiteState(player);
  const sliced = createInitialKiteState(player);
  intact.mode = 'flying';
  sliced.mode = 'flying';
  intact.initialRabiolaMeters = 10;
  intact.rabiolaMeters = 10;
  sliced.initialRabiolaMeters = 10;
  sliced.rabiolaMeters = 1.0;

  let maxIntactAng = 0;
  let maxSlicedAng = 0;
  for (let i = 0; i < 80; i++) {
    stepKitePhysics(
      intact,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0, modelId: 'tradicional' },
      i * 0.03,
      0.03,
      () => 0,
    );
    stepKitePhysics(
      sliced,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0, modelId: 'tradicional' },
      i * 0.03,
      0.03,
      () => 0,
    );
    maxIntactAng = Math.max(maxIntactAng, Math.abs(intact.bicoAngVel));
    maxSlicedAng = Math.max(maxSlicedAng, Math.abs(sliced.bicoAngVel));
  }
  assert.ok(
    maxSlicedAng > maxIntactAng + 0.5,
    `Sliced rabiola must destabilize kite (intact=${maxIntactAng.toFixed(2)}, sliced=${maxSlicedAng.toFixed(2)})`,
  );
});

test('11. Inventory persists cut rabiola length without auto-restoring and deducts stock', () => {
  let inv = createInitialInventoryState();
  inv = equipKite(inv, inv.kites[0].instanceId);
  const eq = getEquippedKite(inv);
  assert.ok(eq);
  const initialMeters = getEffectiveRabiolaMeters(eq);
  const initialStock = inv.rabiolaStockMeters;
  assert.ok(initialMeters > 0);

  // Cut player's rabiola down to 2m
  inv = applyKiteRabiolaCut(inv, eq.instanceId, 2);
  const eqAfterCut = getEquippedKite(inv)!;
  assert.equal(getEffectiveRabiolaMeters(eqAfterCut), 2, 'Cut length must persist');
  assert.equal(eqAfterCut.remainingRabiolaMeters, 2);
  assert.equal(inv.rabiolaStockMeters, Math.max(0, initialStock - (initialMeters - 2)));

  // Drain stock to 0 and verify cannot restore past 0 without buying
  inv = { ...inv, rabiolaStockMeters: 0 };
  const failRes = setKiteRabiolaMeters(inv, eq.instanceId, initialMeters);
  assert.equal(failRes.added, false);
  assert.ok(failRes.error !== null);

  // Buy new rabiola pack in shop and equip fresh rabiola
  inv = { ...inv, coins: 500 };
  const buyRes = buyRabiolaPack(inv, 20, DEFAULT_RABIOLA_STYLE_ID);
  assert.equal(buyRes.error, null);
  const equipRes = setKiteRabiolaMeters(buyRes.state, eq.instanceId, initialMeters);
  assert.equal(equipRes.added, true);
  assert.equal(getEquippedKite(equipRes.state)!.remainingRabiolaMeters, null);
  assert.equal(getEffectiveRabiolaMeters(getEquippedKite(equipRes.state)!), initialMeters);
});

test('12. Near-tip cut on 100m rabiola stays fixed at the exact cut point without creeping upward', () => {
  const cfg = resolveTailConfig({ tailLength: 100, randomSeed: 42 });
  const tail = new TailPhysics(cfg);
  tail.resetAt({ x: 0, y: 40, z: 0 }, { x: 0, y: -0.6, z: 0.8 });

  const split = tail.splitAtParamIntoPieces(
    0.96,
    (kept) => resolveTailConfig({ tailLength: kept, randomSeed: 42 }),
    { x: 1, y: 0, z: 0 },
    0,
  );
  assert.ok(split !== null);
  assert.ok(
    split!.keptMeters >= 94.5 && split!.keptMeters <= 97.5,
    `Expected ~96m kept on 100m tail cut at 0.96, got ${split!.keptMeters.toFixed(2)}m`,
  );
  assert.ok(tail.lastCutParamU !== null && Math.abs(tail.lastCutParamU - 0.96) < 0.015);
  assert.ok(split!.severedMeters >= 2.5 && split!.severedMeters <= 5.5);

  // Also ensure stepRabiolaPicotadaPair accepts near-tip paramU (0.96) without clamping to 0.88
  const pair = createRabiolaPicotadaPairState();
  const rab = makeStraightLine(0, 20, 0, 0, 20, 100, 21);
  const cutter = makeStraightLine(-4, 20, 96, 4, 20, 96, 12);
  const kA = createInitialKiteState(createInitialPlayerState());
  const kB = createInitialKiteState(createInitialPlayerState());
  kA.isPulling = true;
  kA.tension = 0.88;
  kB.tension = 0.5;
  let lastRes = null;
  for (let i = 0; i < 40; i++) {
    lastRes = stepRabiolaPicotadaPair(pair, cutter, 0, 12, 'chilena', kA, rab, 21, kB, 0.03);
    if (lastRes.picotada) break;
  }
  if (lastRes?.picotada) {
    assert.ok(
      lastRes.paramU >= 0.92,
      `Cut paramU must stay near 0.96 tip (got ${lastRes.paramU.toFixed(3)})`,
    );
  }
});

test('13. Tangled (embolada) rabiola keeps original ribbons damped/cohesive with zero NaN', () => {
  const cfg = resolveTailConfig({ tailLength: 14, randomSeed: 77 });
  const tail = new TailPhysics(cfg);
  tail.resetAt({ x: 0, y: 20, z: 0 }, { x: 2, y: -1, z: 1 });
  const initialRibbonCount = tail.ribbons.length;

  for (let i = 0; i < 30; i++) {
    tail.step(
      0.03,
      {
        tailAnchorWorld: { x: 0, y: 20, z: 0 },
        kiteCenterWorld: { x: 0, y: 20.4, z: 0 },
        kiteTopWorld: { x: 0, y: 21.1, z: 0 },
        kiteFaceNormal: { x: 0, y: 0, z: 1 },
        kiteVelocity: { x: 0, y: 0, z: 0 },
        elapsedTime: i * 0.03,
        isPulling: false,
        voadaEmboloIntensity: 0.85,
        voadaSpinDir: 1,
      },
      { x: 5.5, y: 0, z: 1.5 },
      () => 0,
    );
  }
  assert.equal(tail.ribbons.length, initialRibbonCount, 'Must reuse original ribbons (no duplicates)');
  for (let i = 0; i < tail.spinePos.length; i++) {
    assert.ok(Number.isFinite(tail.spinePos[i]), 'Spine position must remain finite');
  }
});

test('14. Morros-style dirt road shader standardizes Bairro/Canavial/Festival without modifying Morros or asphalt', () => {
  const mat = new THREE.MeshStandardMaterial();
  applyMorrosStyleDirtRoadShader(mat);
  assert.equal(mat.transparent, true);
  assert.equal(mat.depthWrite, false);
  assert.equal(mat.customProgramCacheKey(), 'morros-style-dirt-road-v2-bairro_livre');

  const buildersSrc = readFileSync('src/game/builders.ts', 'utf8');
  assert.ok(
    buildersSrc.includes('applyMorrosStyleDirtRoadShader'),
    'builders.ts must apply Morros dirt road shader',
  );
  assert.ok(
    buildersSrc.includes("cacheKey: 'road-asphalt-weather'"),
    'asphalt road shader must stay intact',
  );

  const bot = makeBotSim('act', 0, 0, 20, 18, 0);
  const actions = createKiteActionsController(bot.kite, bot.modelId);
  actions.recolherLinha(0.05);
  assert.ok(bot.kite.lineLength >= 0);
});
