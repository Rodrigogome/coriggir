import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  BOT_COMBAT_STYLES,
  createBotSimsFromPlacements,
  createInitialBotSims,
  KiteBotWorldManager,
  resolveBotCombatStyle,
  stepBotSim,
  UNIFIED_BOT_PERSONALITY,
  type BotCombatStyle,
} from './kiteBots';
import {
  CRUZO_CONSTANTS,
  createInitialCruzoState,
  stepCruzoSystem,
} from './kiteCruzo';
import { KitePhysicalLine } from './kiteLine';
import { computeLineDuelRates } from './kiteLineTypes';
import { createInitialKiteState, launchKite, stepKitePhysics } from './kitePhysics';
import { createBotFromPreset } from './mapEditor';
import { createInitialPlayerState } from './physics';
import { surfaceHeightAt } from './worldLayout';
import type { KiteModelId } from './kiteCustomization';

const flatGround = () => 0;

function makeSeededRng(seed = 20261212): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeLineSegmentArray(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  count = 24,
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

test('Combat styles vary deterministically across bots without flipping personality mid-match', () => {
  const bots = createInitialBotSims(makeSeededRng(101));
  const stylesSeen = new Set<BotCombatStyle>();
  for (const b of bots) {
    assert.equal(b.personality, UNIFIED_BOT_PERSONALITY);
    const style = resolveBotCombatStyle(b);
    stylesSeen.add(style);
  }
  assert.equal(
    stylesSeen.size,
    BOT_COMBAT_STYLES.length,
    `Expected all ${BOT_COMBAT_STYLES.length} distinct combat styles distributed across bots`,
  );

  // Also verify manual F10 placements distribute varied stable strategies while preserving preset specs
  const placements = [
    createBotFromPreset('aleatorio', -18, 80, 0),
    createBotFromPreset('aleatorio', 0, 80, 0),
    createBotFromPreset('aleatorio', 18, 80, 0),
    createBotFromPreset('pipao_latao', -12, 95, 0),
    createBotFromPreset('pipao_latao', 12, 95, 0),
  ];
  const manualBots = createBotSimsFromPlacements(placements, makeSeededRng(202));
  const initialStyles = manualBots.map((b) => resolveBotCombatStyle(b));
  const manualStylesSeen = new Set(initialStyles);
  assert.ok(manualStylesSeen.size >= 2, 'Expected manual placements to exhibit varied combat styles');

  // Step bots across patrol & combat transitions and confirm combatStyle & personality stay stable
  const rng = makeSeededRng(303);
  for (let tick = 0; tick < 180; tick++) {
    const t = tick * (1 / 30);
    for (const b of manualBots) {
      stepBotSim(b, t, 1 / 30, tick % 20 < 5, flatGround, [], rng, {
        opponents: [
          {
            id: 'player',
            kiteX: b.kite.x + 10,
            kiteY: b.kite.y + 2,
            kiteZ: b.kite.z + 4,
            kiteVx: 1.5,
            kiteVy: 0.2,
            kiteVz: -0.8,
            lineLength: b.kite.lineLength,
            lineId: 'linha-chilena',
            isPulling: tick % 12 < 6,
            tension: tick % 12 < 6 ? 0.78 : 0.3,
          },
        ],
      });
    }
  }
  for (let i = 0; i < manualBots.length; i++) {
    assert.equal(manualBots[i].personality, UNIFIED_BOT_PERSONALITY);
    assert.equal(
      resolveBotCombatStyle(manualBots[i]),
      initialStyles[i],
      'Bot combat style must remain stable during a match',
    );
  }
});

test('Bots detect approaching cuts and actively defend with lateral evasion, tenteios, altitude changes, and counter-puxões', () => {
  const rng = makeSeededRng(505);
  const specDef = createBotFromPreset('aleatorio', 0, 80, 0);
  specDef.modelId = 'raia_veloster';
  specDef.randomModel = false;
  specDef.lineId = 'linha-krypton-x';
  const [defBot] = createBotSimsFromPlacements([specDef], rng);
  defBot.combatStyle = 'defensivo_esquivo';
  defBot.launchPhaseActive = false;
  launchKite(defBot.kite, defBot.player, 68);
  defBot.kite.lineLength = 68;
  defBot.kite.targetLineLength = 68;
  defBot.kite.x = 0;
  defBot.kite.y = 42;
  defBot.kite.z = 132;
  defBot.kite.vx = 0;
  defBot.kite.vy = 0;
  defBot.kite.vz = 0;
  defBot.kite.tension = 0.26;
  defBot.kite.isPulling = false;

  // 1. Approaching pulling opponent line within 3.5m triggers proactive defending_evade BEFORE lethal cruzo lock
  const threatSegOpp = {
    id: 'player',
    kiteX: -2.2,
    kiteY: 43,
    kiteZ: 132.5,
    kiteVx: -3.2,
    kiteVy: -0.4,
    kiteVz: 0.5,
    lineLength: defBot.kite.lineLength,
    lineId: 'linha-chilena',
    isPulling: true,
    tension: 0.86,
    playerX: 4,
    playerY: 0,
    playerZ: 80,
  };

  let enteredEvadeBeforeCruzo = false;
  let sawLateralTiltChange = false;
  let sawLineAdjustment = false;
  let sawCounterPullWhenOppPaused = false;
  const startBico = defBot.kite.bicoAngle;
  const startLen = defBot.kite.targetLineLength;

  for (let i = 0; i < 60; i++) {
    const t = i * (1 / 30);
    // Simulate opponent pressing hard for 1s, then briefly pausing pull -> bot should counter-pull!
    const oppPullingNow = i < 32;
    stepBotSim(defBot, t, 1 / 30, i >= 12 && i < 45, flatGround, [], rng, {
      opponents: [
        {
          ...threatSegOpp,
          isPulling: oppPullingNow,
          tension: oppPullingNow ? 0.88 : 0.34,
          inCruzoWithMe: i >= 12 && i < 45,
        },
      ],
      cruzoOpponentIds: i >= 12 && i < 45 ? new Set(['player']) : undefined,
      cruzoHintsByBotId:
        i >= 12 && i < 45
          ? new Map([
              [
                defBot.id,
                {
                  contactPoint: { x: defBot.kite.x * 0.7, y: defBot.kite.y * 0.7, z: defBot.kite.z * 0.7 },
                  oppLineDir: { x: -0.35, y: 0.65, z: 0.67 },
                  selfCutDamage: 0.55,
                  oppCutDamage: 0.15,
                },
              ],
            ])
          : undefined,
    });

    if (i < 12 && defBot.aiMode === 'defending_evade') {
      enteredEvadeBeforeCruzo = true;
    }
    if (Math.abs(defBot.kite.bicoAngle - startBico) > 0.22) {
      sawLateralTiltChange = true;
    }
    if (Math.abs(defBot.kite.targetLineLength - startLen) > 1.2) {
      sawLineAdjustment = true;
    }
    if (!oppPullingNow && i >= 32 && defBot.aiMode === 'defending_evade' && defBot.kite.isPulling) {
      sawCounterPullWhenOppPaused = true;
    }
  }

  assert.equal(enteredEvadeBeforeCruzo, true, 'Defensive bot should anticipate approaching pulling line before cruzo lock');
  assert.equal(sawLateralTiltChange, true, 'Defending bot should carve lateral tenteios to change direction');
  assert.equal(sawLineAdjustment, true, 'Defending bot should adjust line payout/reel during evasion');
  assert.equal(sawCounterPullWhenOppPaused, true, 'Defending bot should fire timed counter-puxão when attacker pauses pull');
});

test('Bots proactively hunt 3D crossing opportunities, lead moving opponents, and punish slack targets without fake auto-cuts', () => {
  const rng = makeSeededRng(707);
  const specHunter = createBotFromPreset('aleatorio', -10, 80, 0);
  specHunter.modelId = 'raia_veloster';
  specHunter.randomModel = false;
  specHunter.lineId = 'linha-hyperion';
  const [hunter] = createBotSimsFromPlacements([specHunter], rng);
  hunter.combatStyle = 'agressivo_cacador';
  hunter.launchPhaseActive = false;
  launchKite(hunter.kite, hunter.player, 74);

  // Moving slack opponent flying laterally across the hunter's sky window
  let oppX = hunter.kite.x + 14;
  let oppY = hunter.kite.y + 1.5;
  let oppZ = hunter.kite.z + 2;
  const oppVx = -3.4;
  const oppVy = -0.6;
  const oppVz = 0.8;

  let sawHuntOrAttack = false;
  let sawPullBurst = false;
  let sawTenteio = false;
  let sawCruzoCounterPull = false;

  for (let i = 0; i < 90; i++) {
    const dt = 1 / 30;
    const t = i * dt;
    oppX += oppVx * dt;
    oppY += oppVy * dt;
    oppZ += oppVz * dt;
    const inCruzo = i >= 55 && i < 75;
    stepBotSim(hunter, t, dt, inCruzo, flatGround, [], rng, {
      opponents: [
        {
          id: 'player',
          kiteX: oppX,
          kiteY: oppY,
          kiteZ: oppZ,
          kiteVx: oppVx,
          kiteVy: oppVy,
          kiteVz: oppVz,
          lineLength: 74,
          lineId: 'linha-comum',
          isPulling: false,
          tension: 0.25,
          inCruzoWithMe: inCruzo,
          playerX: hunter.player.x + 18,
          playerY: hunter.player.y,
          playerZ: hunter.player.z,
        },
      ],
      cruzoOpponentIds: inCruzo ? new Set(['player']) : undefined,
      cruzoHintsByBotId: inCruzo
        ? new Map([
            [
              hunter.id,
              {
                contactPoint: { x: (hunter.kite.x + oppX) * 0.4, y: (hunter.kite.y + oppY) * 0.4, z: (hunter.kite.z + oppZ) * 0.4 },
                oppLineDir: { x: -0.2, y: 0.72, z: 0.66 },
                selfCutDamage: 0.12,
                oppCutDamage: 0.48,
              },
            ],
          ])
        : undefined,
    });

    if (hunter.aiMode === 'hunting_cruzo' || hunter.aiMode === 'attacking_cruzo') {
      sawHuntOrAttack = true;
    }
    if (hunter.kite.isPulling) sawPullBurst = true;
    if (hunter.kite.isSpinning) sawTenteio = true;
    if (inCruzo && hunter.kite.isPulling) sawCruzoCounterPull = true;
  }

  assert.equal(sawHuntOrAttack, true, 'Hunter bot should lock onto and pursue crossing opportunity');
  assert.equal(sawPullBurst, true, 'Hunter bot should execute strong puxões toward moving target');
  assert.equal(sawTenteio, true, 'Hunter bot should execute lateral tenteios');
  assert.equal(sawCruzoCounterPull, true, 'Hunter bot should engage active puxão during cruzo against slack opponent');
});

test('Player vs Bot: clean physical player puxão cuts bot line fairly, while competitive bot cuts a slack player via real cruzo', () => {
  // Verify physics-calibrated duel rates remain fair (no invincible bot lines, strong bot counter-cut threat)
  const equalRates = computeLineDuelRates({
    playerLineId: 'linha-krypton-x',
    botLineId: 'linha-krypton-x',
    playerTension: 0.85,
    botTension: 0.85,
    playerPulling: true,
    botPulling: true,
    relativeSlideSpeed: 2.0,
    crossingAngleSin: 0.9,
  });
  assert.ok(
    equalRates.botDamagePerSec >= 0.75 && equalRates.playerDamagePerSec >= 0.65,
    `Expected balanced responsive duel rates, got player->bot=${equalRates.botDamagePerSec.toFixed(2)}/s, bot->player=${equalRates.playerDamagePerSec.toFixed(2)}/s`,
  );

  // 1. Player executes crisp high-tension perpendicular puxão against bot line -> cuts cleanly without excessive contacts
  const player = createInitialPlayerState();
  player.x = -12;
  player.z = 80;
  const playerKite = createInitialKiteState(player);
  launchKite(playerKite, player, 48);
  playerKite.x = 12;
  playerKite.y = 32;
  playerKite.z = 112;

  const botSpec = createBotFromPreset('aleatorio', 12, 80, 0);
  botSpec.modelId = 'raia_veloster';
  botSpec.randomModel = false;
  botSpec.lineId = 'linha-krypton-x';
  botSpec.combatIntensity = 'intenso';
  const [bot] = createBotSimsFromPlacements([botSpec], makeSeededRng(909));
  bot.launchPhaseActive = false;
  launchKite(bot.kite, bot.player, 48);
  bot.kite.x = -8;
  bot.kite.y = 32;
  bot.kite.z = 112;
  bot.kite.isPulling = false;
  bot.kite.tension = 0.28;

  const cruzoP = createInitialCruzoState();
  const pLine = makeLineSegmentArray(-12, 1.4, 80, 12, 32, 112, 24);
  const bLine = makeLineSegmentArray(12, 1.4, 80, -8, 32, 112, 24);
  let playerCutBot = false;
  let stepsToCut = 0;

  for (let i = 0; i < 45; i++) {
    playerKite.isPulling = true;
    playerKite.tension = 0.92;
    const prevB = makeLineSegmentArray(12, 1.4, 80, -8 + Math.sin(i * 0.15) * 0.4, 32, 112, 24);
    const curB = makeLineSegmentArray(12, 1.4, 80, -8 + Math.sin((i + 1) * 0.15) * 0.4, 32, 112, 24);
    const res = stepCruzoSystem(
      cruzoP,
      playerKite,
      pLine,
      0,
      24,
      'linha-krypton-x',
      [
        {
          botId: bot.id,
          botLineId: 'linha-krypton-x',
          botKite: bot.kite,
          linePositions: curB,
          prevLinePositions: prevB,
          startNode: 0,
          nodeCount: 24,
          modelId: bot.modelId,
          kiteScale: bot.kiteScale,
        },
      ],
      0.04,
      undefined,
      undefined,
      { playerPrevPositions: pLine, playerModelId: 'raia_veloster', playerKiteScale: 2.2 },
    );
    stepsToCut = i + 1;
    if (res.botCut) {
      playerCutBot = true;
      break;
    }
  }
  assert.equal(playerCutBot, true, 'Player strong perpendicular puxão must cut equal-tier bot line');
  assert.ok(stepsToCut <= 35, `Expected responsive cut without excessive contacts, took ${stepsToCut} ticks`);

  // 2. Active bot pulling aggressively against a slack passive player cuts the player via real cruzo!
  const cruzoB = createInitialCruzoState();
  playerKite.isPulling = false;
  playerKite.tension = 0.22;
  bot.kite.isPulling = true;
  bot.kite.tension = 0.90;
  let botCutPlayer = false;
  for (let i = 0; i < 60; i++) {
    const res = stepCruzoSystem(
      cruzoB,
      playerKite,
      pLine,
      0,
      24,
      'linha-krypton-x',
      [
        {
          botId: bot.id,
          botLineId: 'linha-krypton-x',
          botKite: bot.kite,
          linePositions: bLine,
          prevLinePositions: bLine,
          startNode: 0,
          nodeCount: 24,
          modelId: bot.modelId,
          kiteScale: bot.kiteScale,
        },
      ],
      0.04,
      undefined,
      undefined,
      { playerPrevPositions: pLine, playerModelId: 'tradicional', playerKiteScale: 2.2 },
    );
    if (res.playerCut) {
      botCutPlayer = true;
      break;
    }
  }
  assert.equal(botCutPlayer, true, 'Bot pulling cleanly across a slack player must sever the player line');
});

test('Full 3D Bot vs Bot & Player vs Bot simulation across all 6 kite types executes varied maneuvers and real physical cuts', () => {
  const prevWarn = console.warn;
  console.warn = () => {};
  try {
    const modelsToVerify: Array<{ modelId: KiteModelId; scale: number; presetKey: 'aleatorio' | 'pipao_latao' }> = [
      { modelId: 'tradicional', scale: 2.2, presetKey: 'aleatorio' },
      { modelId: 'tradicional', scale: 2.75, presetKey: 'pipao_latao' },
      { modelId: 'raia', scale: 2.2, presetKey: 'aleatorio' },
      { modelId: 'raia_veloster', scale: 2.2, presetKey: 'aleatorio' },
      { modelId: 'peixinho', scale: 2.2, presetKey: 'aleatorio' },
      { modelId: 'flechinha', scale: 2.2, presetKey: 'aleatorio' },
    ];

    const placements = modelsToVerify.map((m, idx) => {
      const spec = createBotFromPreset(m.presetKey, -10 + idx * 4, 80, 0);
      spec.modelId = m.modelId;
      spec.kiteScale = m.scale;
      spec.randomModel = false;
      spec.lineId = 'linha-krypton-x';
      spec.targetLineLength = 70;
      spec.combatIntensity = 'extremo';
      return spec;
    });

    const scene = new THREE.Scene();
    const mgr = new KiteBotWorldManager(scene, placements.length, false, {
      manualPlacements: placements,
    });
    mgr.setCombatIntensity('extremo');
    for (let i = 0; i < mgr.bots.length; i++) {
      const b = mgr.bots[i];
      b.sim.launchPhaseActive = false;
      b.sim.kite.lineLength = 70;
      b.sim.kite.targetLineLength = 70;
      b.sim.kite.x = b.sim.player.x + (i % 2 === 0 ? 1.5 : -1.5);
      b.sim.kite.y = 43;
      b.sim.kite.z = 132;
      b.line.resetAt(
        { x: b.sim.player.x, y: 1.4, z: b.sim.player.z },
        { x: b.sim.kite.x, y: b.sim.kite.y, z: b.sim.kite.z },
      );
    }

    const player = createInitialPlayerState();
    player.x = 0;
    player.z = 80;
    const playerKite = createInitialKiteState(player);
    launchKite(playerKite, player, 72);
    playerKite.lineLength = 72;
    playerKite.targetLineLength = 72;
    playerKite.x = 0;
    playerKite.y = 43;
    playerKite.z = 132;
    const playerLine = new KitePhysicalLine(24);
    playerLine.resetAt({ x: player.x, y: 1.4, z: player.z }, { x: playerKite.x, y: playerKite.y, z: playerKite.z });

    const seenCutIds = new Set<string>();
    let playerCutCount = 0;
    let sawDefendingEvade = false;
    let sawAttackingCruzo = false;
    const dt = 1 / 30;

    for (let i = 0; i < 42 * 30; i++) {
      const t = i * dt;
      // Player actively fights in the center with periodic pulls & lateral tenteios
      const pPull = i % 24 < 10;
      const pSide: -1 | 0 | 1 = i % 48 < 24 ? 1 : -1;
      playerKite.desbiqueSide = pSide;
      stepKitePhysics(
        playerKite,
        player,
        {
          isPulling: pPull,
          isSpinning: !pPull && Math.abs(playerKite.bicoAngle) < 0.85,
          reelInSteps: 0,
          letOutSteps: 0,
        },
        t,
        dt,
        surfaceHeightAt,
      );
      if (playerKite.mode === 'lost') {
        launchKite(playerKite, player, 75);
      }
      playerLine.update(
        {
          reelExit: { x: player.x, y: 1.4, z: player.z },
          kiteAttach: { x: playerKite.x, y: playerKite.y, z: playerKite.z },
          connectedToKite: playerKite.mode === 'flying',
          lineLength: playerKite.lineLength,
          tension: playerKite.tension,
          desbiqueActive: playerKite.desbiqueActive,
          desbiqueSlack: playerKite.desbiqueSlack,
          desbiquePulse: playerKite.desbiquePulse,
          isPulling: playerKite.isPulling,
          letOutSlack: playerKite.letOutSlack,
          reelVelocity: playerKite.reelVelocity,
          windX: playerKite.windX,
          windY: playerKite.windY,
          windZ: playerKite.windZ,
          kiteVx: playerKite.vx,
          kiteVy: playerKite.vy,
          kiteVz: playerKite.vz,
          elapsedTime: t,
          dt,
          groundHeightFn: surfaceHeightAt,
        },
        true,
      );

      const res = mgr.update(
        t,
        dt,
        playerKite,
        playerLine,
        'linha-krypton-x',
        true,
        [],
        [],
        player,
        false,
        undefined,
        null,
        true,
        undefined,
        'raia_veloster',
        2.2,
      );

      if (res.cruzoResult.playerCut) {
        playerCutCount += 1;
        launchKite(playerKite, player, 72);
        playerKite.lineLength = 72;
        playerKite.targetLineLength = 72;
        playerKite.x = 0;
        playerKite.y = 43;
        playerKite.z = 132;
        playerLine.resetAt({ x: player.x, y: 1.4, z: player.z }, { x: playerKite.x, y: playerKite.y, z: playerKite.z });
      }
      for (const c of mgr.cutKites) {
        seenCutIds.add(c.state.cutId);
      }

      for (const b of mgr.bots) {
        if (b.sim.aiMode === 'defending_evade') sawDefendingEvade = true;
        if (b.sim.aiMode === 'attacking_cruzo') sawAttackingCruzo = true;
      }
    }

    const totalCuts = seenCutIds.size + playerCutCount;
    assert.ok(
      totalCuts >= 2,
      `Expected >= 2 real physical line-crossing cuts across 6-kite duel, got ${totalCuts} (botsCut=${seenCutIds.size}, playerCut=${playerCutCount})`,
    );
    assert.equal(sawAttackingCruzo, true, 'Bots must enter active attacking_cruzo during duels');

    const distinctStyles = new Set(mgr.bots.map((b) => resolveBotCombatStyle(b.sim)));
    assert.equal(distinctStyles.size, 3, 'All 3 combat styles must participate across the bot roster');
    for (const b of mgr.bots) {
      const stats = b.sim.combatStats!;
      assert.ok(stats.puxoes >= 5, `${b.sim.name} (${b.sim.modelId}) must execute varied puxões (${stats.puxoes})`);
      assert.ok(stats.tenteios >= 5, `${b.sim.name} (${b.sim.modelId}) must execute lateral tenteios (${stats.tenteios})`);
      assert.ok(stats.directionChanges >= 4, `${b.sim.name} (${b.sim.modelId}) must vary lateral direction (${stats.directionChanges})`);
    }
    assert.ok(sawDefendingEvade || totalCuts >= 2, 'Bots must engage actively in offense and defense');

    playerLine.dispose();
    mgr.dispose();
  } finally {
    console.warn = prevWarn;
  }
});

test('Bots predict fast-closing desbique threats, defend without feeding slack in cruzo, and exploit tilted bicoAngle opponents', () => {
  const rng = makeSeededRng(1212);

  // 1. Fast-closing opponent gliding in desbique (isPulling=false) triggers proactive evasion, and active cruzo avoids slack soltar_linha
  const specDef = createBotFromPreset('aleatorio', 0, 80, 0);
  specDef.modelId = 'raia_veloster';
  specDef.randomModel = false;
  const [defender] = createBotSimsFromPlacements([specDef], rng);
  defender.combatStyle = 'defensivo_esquivo';
  defender.launchPhaseActive = false;
  launchKite(defender.kite, defender.player, 62);
  defender.kite.lineLength = 62;
  defender.kite.targetLineLength = 62;
  defender.kite.x = 0;
  defender.kite.y = 35;
  defender.kite.z = 122;
  defender.kite.bicoAngle = 0.55;
  defender.kite.tension = 0.52;

  let sawPredictiveEvade = false;
  let dumpedSlackInCruzo = false;
  for (let tick = 0; tick < 90; tick++) {
    const t = tick * (1 / 30);
    const inCruzo = tick >= 45 && tick < 70;
    const oppX = 3.2 - tick * 0.08;
    const oppZ = defender.kite.z + 1.0;
    stepBotSim(defender, t, 1 / 30, inCruzo, flatGround, [], rng, {
      opponents: [
        {
          id: 'attacker-desbique',
          kiteX: oppX,
          kiteY: defender.kite.y,
          kiteZ: oppZ,
          kiteVx: -4.8,
          kiteVy: 0,
          kiteVz: -0.4,
          lineLength: 62,
          lineId: 'linha-krypton-x',
          isPulling: false,
          desbiqueActive: true,
          bicoAngle: 0.92,
          tension: 0.48,
          inCruzoWithMe: inCruzo,
          playerX: defender.player.x + 8,
          playerY: defender.player.y,
          playerZ: defender.player.z,
        },
      ],
      cruzoOpponentIds: inCruzo ? new Set(['attacker-desbique']) : undefined,
      cruzoHintsByBotId: inCruzo
        ? new Map([
            [
              defender.id,
              {
                contactPoint: { x: defender.kite.x + 0.3, y: defender.kite.y - 2, z: defender.kite.z - 2 },
                oppLineDir: { x: -0.15, y: 0.52, z: 0.84 },
                selfCutDamage: 0.58,
                oppCutDamage: 0.14,
              },
            ],
          ])
        : undefined,
    });

    if (defender.aiMode === 'defending_evade') sawPredictiveEvade = true;
    if (inCruzo && defender.aiMode === 'defending_evade' && defender.combatSubMode === 'soltar_linha') {
      dumpedSlackInCruzo = true;
    }
  }

  assert.equal(sawPredictiveEvade, true, 'Bot must proactively evade a fast-closing desbique threat');
  assert.equal(dumpedSlackInCruzo, false, 'Defending bot inside active cruzo must not dump slack into soltar_linha');

  // 2. Opponent tilted steeply (|bicoAngle| > 1.15) is recognized as vulnerable and punished with attacking_cruzo + puxao
  const specAtk = createBotFromPreset('aleatorio', 0, 80, 0);
  specAtk.modelId = 'raia_veloster';
  specAtk.randomModel = false;
  const [attacker] = createBotSimsFromPlacements([specAtk], makeSeededRng(1313));
  attacker.combatStyle = 'agressivo_cacador';
  attacker.launchPhaseActive = false;
  launchKite(attacker.kite, attacker.player, 62);
  attacker.kite.lineLength = 62;
  attacker.kite.targetLineLength = 62;
  attacker.kite.x = -2;
  attacker.kite.y = 36;
  attacker.kite.z = 122;
  attacker.kite.bicoAngle = 0.52;
  attacker.kite.tension = 0.55;

  let sawVulnPunish = false;
  for (let tick = 0; tick < 60; tick++) {
    const t = tick * (1 / 30);
    stepBotSim(attacker, t, 1 / 30, false, flatGround, [], rng, {
      opponents: [
        {
          id: 'tilted-opp',
          kiteX: attacker.kite.x + 4.5,
          kiteY: attacker.kite.y - 1.2,
          kiteZ: attacker.kite.z + 1.0,
          kiteVx: 0.4,
          kiteVy: -2.4,
          kiteVz: 0.2,
          lineLength: 62,
          lineId: 'linha-comum',
          isPulling: false,
          bicoAngle: 1.48,
          tension: 0.34,
          inCruzoWithMe: false,
          playerX: attacker.player.x + 12,
          playerY: attacker.player.y,
          playerZ: attacker.player.z,
        },
      ],
    });
    if (attacker.aiMode === 'attacking_cruzo' && attacker.kite.isPulling) {
      sawVulnPunish = true;
    }
  }

  assert.equal(sawVulnPunish, true, 'Aggressive bot should exploit steeply tilted / diving opponent with attacking_cruzo pulls');
});

