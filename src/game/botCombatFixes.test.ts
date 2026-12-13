import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  buildBotConfrontationPlacements,
  KiteBotWorldManager,
} from './kiteBots';
import {
  createInitialMultiCruzoState,
  createInitialMultiRabiolaSnagState,
  type LineContactExclusion,
  stepMultiCruzoSystem,
  stepMultiRabiolaSnagSystem,
} from './kiteCruzo';
import { KitePhysicalLine } from './kiteLine';
import {
  createInitialKiteState,
  createKiteActionsController,
  launchKite,
  stepKitePhysics,
} from './kitePhysics';
import type { PlayerState } from './types';

const flatGround = () => 0;

function makePlayer(x: number, y: number, z: number, yaw = 0): PlayerState {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0.25,
    isGrounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkDistance: 0,
    isSprinting: false,
  };
}

function makeLineSegmentArray(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  nodeCount = 24,
): Float32Array {
  const arr = new Float32Array(nodeCount * 3);
  for (let i = 0; i < nodeCount; i++) {
    const t = i / (nodeCount - 1);
    arr[i * 3] = x0 + (x1 - x0) * t;
    arr[i * 3 + 1] = y0 + (y1 - y0) * t;
    arr[i * 3 + 2] = z0 + (z1 - z0) * t;
  }
  return arr;
}

test('stepMultiCruzoSystem preserves playerCut and mid-line cutParamPlayer even while another bot slot remains active', () => {
  const player = makePlayer(0, 0, 0);
  const playerKite = createInitialKiteState(player);
  playerKite.mode = 'flying';
  playerKite.lineLength = 42;
  playerKite.tension = 0.24;
  playerKite.isPulling = false;
  playerKite.letOutSlack = 0.35;

  const bot1Player = makePlayer(-12, 0, 0);
  const bot1Kite = createInitialKiteState(bot1Player);
  bot1Kite.mode = 'flying';
  bot1Kite.lineLength = 40;
  bot1Kite.tension = 0.92;
  bot1Kite.isPulling = true;
  bot1Kite.letOutSlack = 0;
  bot1Kite.vx = 3.2;

  const bot2Player = makePlayer(14, 0, 2);
  const bot2Kite = createInitialKiteState(bot2Player);
  bot2Kite.mode = 'flying';
  bot2Kite.lineLength = 40;
  bot2Kite.tension = 0.52;
  bot2Kite.isPulling = false;
  bot2Kite.letOutSlack = 0.1;

  // Player line runs from (0, 1.35, 0) -> (0, 28, 30)
  const pLine = makeLineSegmentArray(0, 1.35, 0, 0, 28, 30, 24);
  // Bot 1 crosses cleanly at t = 0.42 along player line
  const c1 = {
    x: 0,
    y: 1.35 + (28 - 1.35) * 0.42,
    z: 30 * 0.42,
  };
  const b1Line = makeLineSegmentArray(c1.x - 10, c1.y - 2, c1.z, c1.x + 10, c1.y + 2, c1.z, 24);
  // Bot 2 stays simultaneously engaged near t = 0.72 along player line
  const c2 = {
    x: 0,
    y: 1.35 + (28 - 1.35) * 0.72,
    z: 30 * 0.72,
  };
  const b2Line = makeLineSegmentArray(c2.x + 9, c2.y - 1.5, c2.z, c2.x - 9, c2.y + 1.5, c2.z, 24);

  const multi = createInitialMultiCruzoState();
  let cutObserved = false;
  let observedCutParam: number | null = null;
  let activeSlotCoexisted = false;

  for (let step = 0; step < 120; step++) {
    const res = stepMultiCruzoSystem(
      multi,
      playerKite,
      pLine,
      0,
      24,
      'linha-comum',
      [
        {
          botId: 'bot-killer',
          botLineId: 'linha-chilena',
          botKite: bot1Kite,
          linePositions: b1Line,
          startNode: 0,
          nodeCount: 24,
        },
        {
          botId: 'bot-active',
          botLineId: 'linha-comum',
          botKite: bot2Kite,
          linePositions: b2Line,
          startNode: 0,
          nodeCount: 24,
        },
      ],
      0.04,
    );
    if (res.playerCut) {
      cutObserved = true;
      observedCutParam = res.playerCutParam;
      activeSlotCoexisted = res.activeCount >= 1;
      assert.equal(res.primary.playerCut, true, 'primary.playerCut must stay true when another slot is active');
      assert.ok(
        res.primary.cutParamPlayer !== null && res.primary.cutParamPlayer !== undefined,
        'primary.cutParamPlayer must be preserved',
      );
      break;
    }
  }

  assert.equal(cutObserved, true, 'Multi-bot cruzo must report playerCut when one bot cuts the player');
  assert.equal(activeSlotCoexisted, true, 'Test must exercise coexistence with another active cruzo slot');
  assert.ok(
    observedCutParam !== null && Math.abs(observedCutParam - 0.42) < 0.08,
    `Expected mid-line cutParamPlayer ~0.42, got ${observedCutParam}`,
  );
});

test('kite_body snag near player line does not suppress bot main-line cruzo from cutting the player', () => {
  // 1. Direct verification of multi-snag + multi-cruzo exclusion interaction:
  // Even when a flying bot kite is close enough to trigger kite_body snag,
  // main-line cruzo must NOT be excluded and must still cut the player.
  {
    const player = makePlayer(0, 0, 0);
    const playerKite = createInitialKiteState(player);
    playerKite.mode = 'flying';
    playerKite.lineLength = 42;
    playerKite.tension = 0.22;
    playerKite.isPulling = false;
    playerKite.letOutSlack = 0.35;

    const botPlayer = makePlayer(-12, 0, 18);
    const botKite = createInitialKiteState(botPlayer);
    botKite.mode = 'flying';
    botKite.lineLength = 24;
    botKite.tension = 0.94;
    botKite.isPulling = true;
    botKite.letOutSlack = 0;
    botKite.vx = 3.2;

    const pLine = makeLineSegmentArray(0, 1.35, 0, 0, 28, 30, 24);
    const crossPt = {
      x: 0,
      y: 1.35 + (28 - 1.35) * 0.72,
      z: 30 * 0.72,
    };
    // Bot kite sits only 0.25m from player line (triggers kite_body snag), while its line crosses player line
    botKite.x = crossPt.x + 0.25;
    botKite.y = crossPt.y + 0.05;
    botKite.z = crossPt.z;
    const bLine = makeLineSegmentArray(
      botPlayer.x,
      1.35,
      botPlayer.z,
      botKite.x,
      botKite.y,
      botKite.z,
      24,
    );

    const multiSnag = createInitialMultiRabiolaSnagState();
    const multiCruzo = createInitialMultiCruzoState();
    const snagExclusions = new Map<string, LineContactExclusion>();
    let sawKiteBodySnag = false;
    let playerWasCut = false;

    for (let i = 0; i < 120; i++) {
      const snagRes = stepMultiRabiolaSnagSystem(
        multiSnag,
        playerKite,
        pLine,
        0,
        24,
        'linha-comum',
        [
          {
            mode: 'bot_flying',
            targetId: 'bot-body-close',
            targetName: 'Bot Close',
            botLineId: 'linha-chilena',
            botKite,
            rabiolaPositions: new Float32Array(0),
            rabiolaCount: 0,
          },
        ],
        0.04,
      );
      if (snagRes.primary.active && snagRes.primary.mode === 'bot_flying') {
        sawKiteBodySnag = true;
      }

      snagExclusions.clear();
      for (const ss of multiSnag.slots) {
        if (
          ss.active &&
          ss.mode === 'bot_flying' &&
          ss.targetId &&
          ss.attachMode === 'rabiola' &&
          (ss.contactPhase !== 'sliding' || (ss.lastMatchDist ?? 1) < 0.32)
        ) {
          snagExclusions.set(ss.targetId, {
            sLine: ss.sLine,
            contactPoint: ss.contactPoint,
            dist: ss.lastMatchDist ?? 0.5,
            attachMode: ss.attachMode,
          });
        }
      }

      const cruzoRes = stepMultiCruzoSystem(
        multiCruzo,
        playerKite,
        pLine,
        0,
        24,
        'linha-comum',
        [
          {
            botId: 'bot-body-close',
            botLineId: 'linha-chilena',
            botKite,
            linePositions: bLine,
            startNode: 0,
            nodeCount: 24,
          },
        ],
        0.04,
        snagRes.durabilityOverrideByBotId,
        snagExclusions,
      );
      if (cruzoRes.playerCut) {
        playerWasCut = true;
        break;
      }
    }

    assert.equal(sawKiteBodySnag, true, 'Scenario must actually trigger kite_body snag first');
    assert.equal(playerWasCut, true, 'kite_body snag must never block main-line cruzo from cutting player');
  }
});

test('Real 3D combat: bots cut actively moving player mid-line, player still cuts bots, and passive touch never cuts', () => {
  const prevWarn = console.warn;
  const prevRandom = Math.random;
  let rngSeed = 20261213 >>> 0;
  Math.random = () => {
    rngSeed = (Math.imul(1664525, rngSeed) + 1013904223) >>> 0;
    return rngSeed / 4294967296;
  };
  console.warn = () => {};
  try {
    // 1. Bots cut actively moving player mid-line in real physics duel, and bots cut other bots
    {
      const scene = new THREE.Scene();
      const placements = buildBotConfrontationPlacements({
        centerX: 120,
        centerZ: 120,
        count: 3,
        intensity: 'intenso',
      });
      const mgr = new KiteBotWorldManager(scene, 1, false, { manualPlacements: placements });
      mgr.setCombatIntensity('intenso');

      const player = makePlayer(120, 0, 88, 0);
      const playerKite = createInitialKiteState(player);
      launchKite(playerKite, player, 72);
      playerKite.lineLength = 72;
      playerKite.targetLineLength = 72;
      playerKite.x = 120;
      playerKite.y = 43;
      playerKite.z = 140;
      const playerLine = new KitePhysicalLine();
      playerLine.resetAt({ x: player.x, y: player.y + 1.35, z: player.z }, playerKite);
      const pActions = createKiteActionsController(playerKite, 'tradicional');

      const dt = 1 / 30;
      let elapsed = 0;
      let playerCutCount = 0;
      let botCutByOtherBot = 0;
      const cutParams: number[] = [];

      for (let i = 0; i < 45 * 30; i++) {
        elapsed += dt;
        pActions.resetStep();
        if (playerKite.mode !== 'flying') {
          launchKite(playerKite, player, 72);
          playerKite.lineLength = 72;
          playerKite.targetLineLength = 72;
          playerKite.x = player.x + 2;
          playerKite.y = 43;
          playerKite.z = player.z + 52;
          playerLine.resetAt({ x: player.x, y: player.y + 1.35, z: player.z }, playerKite);
        }
        // Player maneuvers gently with periodic tenteios & light pulls (not passive frozen statue)
        const cycle = elapsed % 4.0;
        if (cycle < 1.8) {
          pActions.girarBico(Math.sin(elapsed * 1.3) >= 0 ? 1 : -1);
          pActions.soltarTenteio();
        } else if (cycle < 2.3) {
          pActions.puxar();
        } else {
          pActions.soltarTenteio();
        }
        stepKitePhysics(playerKite, player, pActions.getControlInput(), elapsed, dt, flatGround);
        playerLine.update(
          {
            reelExit: { x: player.x, y: player.y + 1.35, z: player.z },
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
            elapsedTime: elapsed,
            dt,
            groundHeightFn: flatGround,
          },
          true,
        );

        const res = mgr.update(
          elapsed,
          dt,
          playerKite,
          playerLine,
          'linha-comum',
          true,
          [],
          [],
          { x: player.x, y: player.y + 1.35, z: player.z },
          false,
          undefined,
          null,
          true,
        );
        if (res.cruzoResult.playerCut) {
          playerCutCount++;
          if (res.cruzoResult.cutParamPlayer !== null && res.cruzoResult.cutParamPlayer !== undefined) {
            cutParams.push(res.cruzoResult.cutParamPlayer);
          }
          playerKite.mode = 'lost';
        }
        if (mgr.cutKites.length > botCutByOtherBot) {
          botCutByOtherBot = mgr.cutKites.length;
        }
        if (playerCutCount >= 1 && botCutByOtherBot >= 1 && i > 300) break;
      }

      playerLine.dispose();
      mgr.dispose();

      assert.ok(playerCutCount >= 1, `Expected bots to cut moving player via real cruzo, got ${playerCutCount}`);
      assert.ok(
        cutParams.some((p) => p >= 0.12 && p <= 0.94),
        `Expected mid-line cut parameter in [0.12, 0.94], got ${JSON.stringify(cutParams)}`,
      );
      assert.ok(botCutByOtherBot >= 1, 'Expected bots to cut other bots as well');
    }

    // 2. Player pulling strongly with superior line still cuts bot cleanly (two-way symmetry)
    {
      const scene = new THREE.Scene();
      const placements = buildBotConfrontationPlacements({
        centerX: 120,
        centerZ: 120,
        count: 1,
        intensity: 'normal',
      });
      placements[0].lineId = 'linha-comum';
      placements[0].targetLineLength = 42;
      const mgr = new KiteBotWorldManager(scene, 1, false, { manualPlacements: placements });
      const bots = (mgr as unknown as {
        bots: {
          sim: {
            kite: ReturnType<typeof createInitialKiteState>;
            player: PlayerState;
            desiredLineLength: number;
            maxLineLength: number;
            launchDelay?: number;
            launchPhaseActive?: boolean;
          };
          line: KitePhysicalLine;
        }[];
      }).bots;
      const bSim = bots[0].sim;
      bSim.launchDelay = 0;
      bSim.launchPhaseActive = false;
      bSim.player.x = 120;
      bSim.player.z = 100;
      bSim.desiredLineLength = 42;
      bSim.maxLineLength = 44;
      launchKite(bSim.kite, bSim.player, 42);
      bSim.kite.lineLength = 42;
      bSim.kite.targetLineLength = 42;
      bSim.kite.x = 120;
      bSim.kite.y = 26;
      bSim.kite.z = 132;
      bots[0].line.resetAt({ x: bSim.player.x, y: 1.35, z: bSim.player.z }, bSim.kite);

      const player = makePlayer(105, 0, 114, 0);
      const playerKite = createInitialKiteState(player);
      launchKite(playerKite, player, 42);
      playerKite.lineLength = 42;
      playerKite.targetLineLength = 42;
      playerKite.x = 126;
      playerKite.y = 22;
      playerKite.z = 120;
      const playerLine = new KitePhysicalLine();
      playerLine.resetAt({ x: player.x, y: player.y + 1.35, z: player.z }, playerKite);

      const dt = 1 / 30;
      let elapsed = 0;
      let playerCutBot = false;
      for (let i = 0; i < 300; i++) {
        elapsed += dt;
        // Player sweeps cleanly through the real simulated bot line node 12 while pulling strongly with linha-chilena
        const bPos = bots[0].line.sim.positions;
        const nIdx = Math.min(bots[0].line.sim.nodeCount - 1, 14) * 3;
        const botMidX = bPos[nIdx];
        const botMidY = bPos[nIdx + 1];
        const botMidZ = bPos[nIdx + 2];
        const dirX = botMidX - player.x;
        const dirY = botMidY - (player.y + 1.35);
        const dirZ = botMidZ - player.z;
        const dirLen = Math.hypot(dirX, dirY, dirZ) || 1;
        playerKite.x = botMidX + (dirX / dirLen) * 6.0 + Math.sin(elapsed * 4.5) * 0.8;
        playerKite.y = botMidY + (dirY / dirLen) * 6.0;
        playerKite.z = botMidZ + (dirZ / dirLen) * 6.0;
        playerKite.vx = Math.cos(elapsed * 4.5) * 4.8;
        playerKite.isPulling = true;
        playerKite.tension = 0.94;
        playerKite.letOutSlack = 0;

        playerLine.update(
          {
            reelExit: { x: player.x, y: player.y + 1.35, z: player.z },
            kiteAttach: { x: playerKite.x, y: playerKite.y, z: playerKite.z },
            connectedToKite: true,
            lineLength: playerKite.lineLength,
            tension: playerKite.tension,
            desbiqueActive: playerKite.desbiqueActive,
            desbiqueSlack: playerKite.desbiqueSlack,
            desbiquePulse: playerKite.desbiquePulse,
            isPulling: playerKite.isPulling,
            letOutSlack: playerKite.letOutSlack,
            reelVelocity: playerKite.reelVelocity,
            windX: 0,
            windY: 0,
            windZ: 4.5,
            kiteVx: playerKite.vx,
            kiteVy: playerKite.vy,
            kiteVz: playerKite.vz,
            elapsedTime: elapsed,
            dt,
            groundHeightFn: flatGround,
          },
          true,
        );

        const res = mgr.update(
          elapsed,
          dt,
          playerKite,
          playerLine,
          'linha-chilena',
          true,
          [],
          [],
          { x: player.x, y: player.y + 1.35, z: player.z },
          false,
          undefined,
          null,
          true,
        );
        if (res.justCutId !== null) {
          playerCutBot = true;
          break;
        }
      }

      playerLine.dispose();
      mgr.dispose();
      assert.equal(playerCutBot, true, 'Player pulling across bot line must still cut the bot cleanly');
    }

    // 3. Passive touching lines without strong pull or high tension MUST NOT cut
    {
      const player = makePlayer(0, 0, 0);
      const playerKite = createInitialKiteState(player);
      playerKite.mode = 'flying';
      playerKite.tension = 0.22;
      playerKite.isPulling = false;
      playerKite.letOutSlack = 0.35;

      const botPlayer = makePlayer(10, 0, 0);
      const botKite = createInitialKiteState(botPlayer);
      botKite.mode = 'flying';
      botKite.tension = 0.22;
      botKite.isPulling = false;
      botKite.letOutSlack = 0.35;

      const pLine = makeLineSegmentArray(0, 1.35, 0, 0, 26, 26, 24);
      const bLine = makeLineSegmentArray(-8, 1.35, 13, 8, 26, 13, 24);
      const multi = createInitialMultiCruzoState();

      let sawCut = false;
      let sawActive = false;
      for (let i = 0; i < 150; i++) {
        const res = stepMultiCruzoSystem(
          multi,
          playerKite,
          pLine,
          0,
          24,
          'linha-comum',
          [
            {
              botId: 'passive-bot',
              botLineId: 'linha-chilena',
              botKite,
              linePositions: bLine,
              startNode: 0,
              nodeCount: 24,
            },
          ],
          0.04,
        );
        if (res.activeCount > 0) sawActive = true;
        if (res.playerCut || res.botCutEvents.length > 0) {
          sawCut = true;
          break;
        }
      }
      assert.equal(sawActive, true, 'Lines must physically engage in cruzo contact');
      assert.equal(sawCut, false, 'Passive contact without pull/tension must NOT cut either line');
    }
  } finally {
    Math.random = prevRandom;
    console.warn = prevWarn;
  }
});
