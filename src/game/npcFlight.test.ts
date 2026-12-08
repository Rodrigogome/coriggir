import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOT_PERSONALITIES,
  createBotSimsFromPlacements,
  stepBotSim,
  type BotAiOpponentInfo,
} from './kiteBots';
import {
  createManualHunterSims,
  resolveXepeiroRole,
  stepManualHunterSimulation,
  type CutKiteHunterCandidate,
} from './kiteHunters';
import { kiteHasRabiola } from './kiteInventory';
import type { BotPlacementSpec, XepeiroPlacementSpec } from './types';
import { surfaceHeightAt } from './worldLayout';

function makeRng(seedStart = 12345): () => number {
  let seed = seedStart >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const SAMPLE_BOT_PLACEMENTS: BotPlacementSpec[] = [
  {
    id: 'bot-laje-1',
    name: 'Luan',
    presetKey: 'cria-vermelho',
    x: -33,
    z: -149,
    baseY: 46,
    rotationY: 0.4,
    shirtHex: '#ef4444',
    shortsHex: '#111827',
    capHex: '#f8fafc',
    skinHex: '#b87d52',
    modelId: 'peixinho',
    kiteName: 'Peixinho do Luan',
    targetLineLength: 105,
    carretilhaVariantId: 'metal-azul',
  },
  {
    id: 'bot-campo-2',
    name: 'Thauan',
    presetKey: 'cria-azul',
    x: 35,
    z: 8,
    baseY: 11,
    rotationY: -0.2,
    shirtHex: '#3b82f6',
    shortsHex: '#0f172a',
    capHex: '#facc15',
    skinHex: '#8d5a3b',
    modelId: 'raia',
    kiteName: 'Raia do Thauan',
    targetLineLength: 120,
    carretilhaVariantId: 'madeira-ouro',
  },
  {
    id: 'bot-morro-3',
    name: 'Kaue',
    presetKey: 'cria-verde',
    x: -24,
    z: -65,
    baseY: 20,
    rotationY: 1.1,
    shirtHex: '#22c55e',
    shortsHex: '#1e293b',
    capHex: '#ef4444',
    skinHex: '#c68b5e',
    modelId: 'tradicional',
    kiteName: 'Pipa do Kaue',
    targetLineLength: 140,
  },
];

test('createBotSimsFromPlacements uses exact editor placements, preserves rooftop height, and staggers launches', () => {
  const rng = makeRng(99);
  const sims = createBotSimsFromPlacements(SAMPLE_BOT_PLACEMENTS, rng);

  assert.equal(sims.length, SAMPLE_BOT_PLACEMENTS.length);
  assert.deepEqual(
    sims.map((s) => s.id),
    SAMPLE_BOT_PLACEMENTS.map((p) => p.id),
  );

  // Rooftop/laje bot preserves its placed baseY & rooftop flag
  const lajeBot = sims[0];
  assert.equal(lajeBot.homeY, 46);
  assert.equal(lajeBot.player.y, 46);
  assert.equal(lajeBot.isRooftop, true);
  assert.equal(lajeBot.isManualBot, true);

  // Every bot starts stowed with staggered launchDelay & correct rabiola rule
  const delays = new Set<number>();
  for (const sim of sims) {
    assert.equal(sim.kite.mode, 'stowed');
    assert.ok((sim.launchDelay ?? 0) > 0, `${sim.name} should start with positive launchDelay`);
    delays.add(Number((sim.launchDelay ?? 0).toFixed(3)));
    if (kiteHasRabiola(sim.modelId)) {
      assert.ok(sim.rabiolaMeters > 0, `${sim.modelId} should have rabiola`);
    } else {
      assert.equal(sim.rabiolaMeters, 0, `${sim.modelId} (raia) should not have rabiola`);
    }
  }
  assert.equal(delays.size, sims.length, 'Placed bots should have staggered non-synchronized launch delays');
});

test('Manual bot executes launch wind-up, releases kite into wind, climbs gradually, and stays on rooftop', () => {
  const rng = makeRng(42);
  const sims = createBotSimsFromPlacements([SAMPLE_BOT_PLACEMENTS[0]], rng);
  const bot = sims[0];

  let elapsed = 0;
  const dt = 1 / 30;
  let sawLaunchWindup = false;
  let becameFlyingAtSec = -1;

  for (let i = 0; i < 45; i++) {
    elapsed += dt;
    stepBotSim(bot, elapsed, dt, false, () => 0, [], rng);
    if (bot.launchPhaseActive) {
      sawLaunchWindup = true;
    }
    if (bot.kite.mode === 'flying' && becameFlyingAtSec < 0) {
      becameFlyingAtSec = elapsed;
    }
  }

  assert.equal(sawLaunchWindup, true, 'Bot must execute launch throw phase before releasing kite');
  assert.equal(bot.kite.mode, 'flying', 'Bot kite must transition to flying after launch throw');
  assert.ok(becameFlyingAtSec >= 0.7 && becameFlyingAtSec <= 1.3, `Unexpected launch timing: ${becameFlyingAtSec}`);

  const heightAtLaunch = bot.kite.y - bot.player.y;
  const lineAtLaunch = bot.kite.lineLength;

  // Step 12 more seconds of autonomous wind flight & line payout
  let sawPulling = false;
  let sawSpinning = false;
  for (let i = 0; i < 360; i++) {
    elapsed += dt;
    stepBotSim(bot, elapsed, dt, false, () => 0, [], rng);
    if (bot.kite.isPulling) sawPulling = true;
    if (bot.kite.isSpinning) sawSpinning = true;
    // Rooftop clamp guarantees bot never falls to ground=0
    assert.ok(bot.player.y >= 45.8 && bot.player.y <= 46.2, `Rooftop bot fell off laje: y=${bot.player.y}`);
  }

  const heightAfterClimb = bot.kite.y - bot.player.y;
  assert.ok(
    bot.kite.lineLength > lineAtLaunch + 18,
    `Bot should steadily pay out line to climb (from ${lineAtLaunch} to ${bot.kite.lineLength})`,
  );
  assert.ok(
    heightAfterClimb > heightAtLaunch + 12,
    `Bot kite should climb significantly into sky (from +${heightAtLaunch.toFixed(1)}m to +${heightAfterClimb.toFixed(1)}m)`,
  );
  assert.equal(sawPulling, true, 'Bot must execute puxão strokes while flying');
  assert.equal(sawSpinning, true, 'Bot must execute tenteio/desbique motions while flying');
});

test('Multiple placed bots run autonomously without synchronized AI phases or actions', () => {
  const rng = makeRng(777);
  const sims = createBotSimsFromPlacements(SAMPLE_BOT_PLACEMENTS, rng);

  let elapsed = 0;
  const dt = 1 / 30;
  for (let i = 0; i < 240; i++) {
    elapsed += dt;
    for (const sim of sims) {
      stepBotSim(sim, elapsed, dt, false, surfaceHeightAt, [], rng);
    }
  }

  for (const sim of sims) {
    assert.equal(sim.kite.mode, 'flying', `${sim.name} should be actively flying a kite`);
    assert.ok(sim.kite.y > sim.player.y + 10, `${sim.name} kite should be airborne above character`);
  }

  const kitePositions = sims.map((s) => `${Math.round(s.kite.x)}:${Math.round(s.kite.y)}:${s.aiPhase}`);
  assert.ok(new Set(kitePositions).size >= 2, 'Bots should have independent positions/phases');
});

test('Manual xepeiros: foot defaults to hibrido (flies kite + chases/recovers cut kites + relaunches), bike defaults to xepeiro', () => {
  const placements: XepeiroPlacementSpec[] = [
    {
      id: 'xep-foot-1',
      name: 'Menor da Rampa',
      presetKey: 'xepeiro-pe',
      transport: 'foot',
      x: 10,
      z: 20,
      baseY: surfaceHeightAt(10, 20),
      rotationY: 0,
      shirtHex: '#f97316',
      shortsHex: '#111827',
      capHex: '#ffffff',
      skinHex: '#b87d52',
    },
    {
      id: 'xep-bike-1',
      name: 'Vitinho da Bike',
      presetKey: 'xepeiro-bike',
      transport: 'bike',
      x: 190,
      z: 20,
      baseY: surfaceHeightAt(190, 20),
      rotationY: 0,
      shirtHex: '#2563eb',
      shortsHex: '#1e293b',
      capHex: '#facc15',
      skinHex: '#8d5a3b',
      bikeColor: '#dc2626',
      bikeAccent: '#ffffff',
    },
    {
      id: 'xep-empinar-1',
      name: 'Gabriel Favela',
      presetKey: 'xepeiro-pe',
      transport: 'foot',
      role: 'empinar',
      x: -20,
      z: -30,
      baseY: surfaceHeightAt(-20, -30),
      rotationY: 0,
      shirtHex: '#10b981',
      shortsHex: '#111827',
      capHex: '#0f172a',
      skinHex: '#c68b5e',
      modelId: 'tradicional',
    },
  ];

  assert.equal(resolveXepeiroRole(placements[0]), 'hibrido');
  assert.equal(resolveXepeiroRole(placements[1]), 'xepeiro');
  assert.equal(resolveXepeiroRole(placements[2]), 'empinar');

  const rng = makeRng(2026);
  const sims = createManualHunterSims(placements, rng);
  assert.equal(sims.length, 3);
  assert.ok(sims[0].kiteSim !== null, 'Hibrido xepeiro must own a kiteSim');
  assert.equal(sims[1].kiteSim, null, 'Pure bike xepeiro patrols/chases without kiteSim');
  assert.ok(sims[2].kiteSim !== null, 'Empinar xepeiro must own a kiteSim');

  let elapsed = 0;
  const dt = 1 / 30;
  // Let foot hibrido + empinar launch and fly their kites for 4 seconds
  for (let i = 0; i < 120; i++) {
    elapsed += dt;
    stepManualHunterSimulation(sims, [], elapsed, dt, { rng });
  }

  assert.equal(sims[0].state, 'flying', 'Foot hibrido xepeiro should fly its kite when no cut kite is around');
  assert.equal(sims[0].kiteSim?.kite.mode, 'flying');
  assert.equal(sims[2].state, 'flying', 'Empinar xepeiro should stay flying its kite');
  assert.equal(sims[2].kiteSim?.kite.mode, 'flying');

  // Drop a reachable cut kite near the foot hibrido xepeiro -> he stows his kite, chases, recovers, collects, and relaunches!
  const cutTarget: CutKiteHunterCandidate = {
    cutId: 'cut-nearby-1',
    x: sims[0].x + 8,
    y: surfaceHeightAt(sims[0].x + 8, sims[0].z),
    z: sims[0].z,
    hasLanded: true,
    trailingLineMeters: 16,
    hooked: false,
    collected: false,
  };

  let sawChasing = false;
  let sawRecovering = false;
  let collectedByHibrido = false;

  for (let i = 0; i < 240; i++) {
    elapsed += dt;
    stepManualHunterSimulation(sims, [cutTarget], elapsed, dt, {
      rng,
      onCutKiteCollected: (id, sim) => {
        if (id === cutTarget.cutId) {
          cutTarget.collected = true;
          if (sim.id === sims[0].id) collectedByHibrido = true;
        }
      },
    });
    const state0: string = sims[0].state;
    if (state0 === 'chasing') sawChasing = true;
    if (state0 === 'recovering') sawRecovering = true;
    // Empinar xepeiro must ignore the cut kite and keep flying
    assert.equal(sims[2].state, 'flying');
    assert.equal(sims[2].kiteSim?.kite.mode, 'flying');
  }

  assert.equal(sawChasing, true, 'Hibrido xepeiro must chase nearby landed cut kite');
  assert.equal(sawRecovering, true, 'Hibrido xepeiro must reel/recover cut kite before collecting');
  assert.equal(collectedByHibrido, true, 'Hibrido xepeiro must collect nearby cut kite');

  // After collecting, hibrido xepeiro resumes launching & flying a kite again
  for (let i = 0; i < 60; i++) {
    elapsed += dt;
    stepManualHunterSimulation(sims, [cutTarget], elapsed, dt, { rng });
  }
  assert.equal(sims[0].state, 'flying', 'Hibrido xepeiro must relaunch kite after recovering a cut kite');
  assert.equal(sims[0].kiteSim?.kite.mode, 'flying');

  // Verify losing a race to a closer bike xepeiro never teleports the hibrido actor backwards
  const contestedCut: CutKiteHunterCandidate = {
    cutId: 'cut-contested-2',
    x: sims[1].x + 2,
    y: surfaceHeightAt(sims[1].x + 2, sims[1].z),
    z: sims[1].z,
    hasLanded: true,
    trailingLineMeters: 12,
    hooked: false,
    collected: false,
  };
  // Place contested cut within hibrido range too so both chase simultaneously
  sims[1].x = sims[0].x + 22;
  sims[1].z = sims[0].z;
  contestedCut.x = sims[0].x + 19;
  contestedCut.z = sims[0].z;
  contestedCut.y = surfaceHeightAt(contestedCut.x, contestedCut.z);

  for (let i = 0; i < 120; i++) {
    const prevX = sims[0].x;
    const prevZ = sims[0].z;
    elapsed += dt;
    stepManualHunterSimulation(sims, [contestedCut], elapsed, dt, {
      rng,
      onCutKiteCollected: (id) => {
        if (id === contestedCut.cutId) contestedCut.collected = true;
      },
    });
    const jumpDist = Math.hypot(sims[0].x - prevX, sims[0].z - prevZ);
    assert.ok(jumpDist < 0.6, `Hibrido xepeiro teleported ${jumpDist.toFixed(2)}m in one tick`);
  }
});

test('AI bots expose 5 distinct personalities with autonomous targeting, evasion, beginner lag, and instability recovery', () => {
  for (const required of ['agressivo', 'defensivo', 'habilidoso', 'iniciante', 'estrategico'] as const) {
    assert.ok(BOT_PERSONALITIES.includes(required), `Missing personality ${required}`);
  }

  const rng = makeRng(31415);
  const placements: BotPlacementSpec[] = [
    { ...SAMPLE_BOT_PLACEMENTS[0], id: 'p-strat', personality: 'estrategico' },
    { ...SAMPLE_BOT_PLACEMENTS[1], id: 'p-def', personality: 'defensivo' },
    { ...SAMPLE_BOT_PLACEMENTS[2], id: 'p-beg', personality: 'iniciante' },
    { ...SAMPLE_BOT_PLACEMENTS[1], id: 'p-agg', personality: 'agressivo' },
    { ...SAMPLE_BOT_PLACEMENTS[2], id: 'p-hab', personality: 'habilidoso' },
  ];
  const sims = createBotSimsFromPlacements(placements, rng);
  assert.deepEqual(
    sims.map((s) => s.personality),
    ['estrategico', 'defensivo', 'iniciante', 'agressivo', 'habilidoso'],
  );

  // Put all test bots immediately into airborne flying state at comfortable height
  for (const sim of sims) {
    sim.launchDelay = 0;
    sim.launchPhaseActive = false;
    sim.kite.mode = 'flying';
    sim.kite.x = sim.player.x + 10;
    sim.kite.y = sim.player.y + 32;
    sim.kite.z = sim.player.z - 18;
    sim.kite.lineLength = 42;
    sim.kite.targetLineLength = 42;
    sim.kite.tension = 0.55;
    sim.kite.bicoAngle = 0.05;
    sim.kite.bicoDirY = 0.9;
  }

  const [stratBot, defBot, begBot] = sims;

  // 1) Estrategico evaluates opponents and prioritizes vulnerable slack opponent with weaker line over taut stronger opponent
  const opponents: BotAiOpponentInfo[] = [
    {
      id: 'opp-strong-taut',
      kiteX: stratBot.kite.x + 12,
      kiteY: stratBot.kite.y + 4,
      kiteZ: stratBot.kite.z,
      kiteVx: 1,
      kiteVy: 0,
      kiteVz: 0,
      lineId: 'linha-chilena',
      lineLength: 42,
      tension: 0.9,
      isPulling: true,
      inCruzoWithMe: false,
    },
    {
      id: 'opp-weak-slack',
      kiteX: stratBot.kite.x + 16,
      kiteY: stratBot.kite.y - 3,
      kiteZ: stratBot.kite.z,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      lineId: 'linha-comum',
      lineLength: 42,
      tension: 0.14,
      isPulling: false,
      inCruzoWithMe: false,
    },
  ];
  stepBotSim(stratBot, 10, 0.03, false, () => 0, [], rng, { opponents });
  assert.equal(stratBot.aiTargetId, 'opp-weak-slack');
  assert.equal(stratBot.aiMode, 'hunting_cruzo');

  // 2) Defensivo evades when a close opponent threatens or cruzo engages
  stepBotSim(defBot, 10, 0.03, true, () => 0, [], rng, {
    opponents: [
      {
        id: 'threat-1',
        kiteX: defBot.kite.x + 6,
        kiteY: defBot.kite.y,
        kiteZ: defBot.kite.z,
        kiteVx: 0,
        kiteVy: 0,
        kiteVz: 0,
        lineId: 'linha-chilena',
        lineLength: 42,
        tension: 0.85,
        isPulling: true,
        inCruzoWithMe: true,
      },
    ],
  });
  assert.equal(defBot.aiMode, 'defending_evade');

  // 3) Iniciante exhibits reactionDelayTimer caching during patrol rather than instant frame-by-frame switches
  stepBotSim(begBot, 10, 0.03, false, () => 0, [], rng, { opponents: [] });
  assert.ok((begBot.reactionDelayTimer ?? 0) > 0.25);

  // 4) Nose-down dive + branch snag triggers true physics recovery mode and steers bico upright
  stratBot.kite.bicoAngle = Math.PI * 0.9;
  stratBot.kite.bicoDirY = -0.75;
  stratBot.kite.bicoAngVel = 0;
  stepBotSim(stratBot, 11, 0.03, false, () => 0, [], rng, {
    opponents: [],
    lineObstacleContact: {
      collided: true,
      snagged: true,
      snagPoint: { x: stratBot.kite.x, y: stratBot.kite.y - 6, z: stratBot.kite.z },
      contactKind: 'tree_branch',
      dragStrength: 0.5,
    },
  });
  assert.equal(stratBot.aiMode, 'reeling_recover');
  assert.equal(stratBot.kite.isSpinning, true);
});

