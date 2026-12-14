import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { WorldObstacleSnagIndex } from './obstacleSnag';
import { KiteRabiola } from './kiteRabiola';
import { KiteBotWorldManager, buildBotConfrontationPlacements } from './kiteBots';
import { KitePhysicalLine, type PowerWireSpan } from './kiteLine';
import {
  createInitialKiteState,
  initKitePhysicsFromRecoveredVoada,
  launchKite,
  stepKitePhysics,
} from './kitePhysics';
import {
  findNearestGrabbableTrailingLine,
  type CutKiteEntityState,
} from './kiteCruzo';
import {
  createInitialInventoryState,
  getLineRemainingStockMeters,
  loadSavedInventory,
  saveInventoryToStorage,
  setLineRemainingStockMeters,
} from './kiteInventory';
import {
  attemptTieCapturedLine,
  computeAirborneLineLayout,
  consumeChainFromCut,
  createCapturedSegmentFromCutKite,
  extractSavedRecoveredSegments,
  hasRecoveredCutId,
  hydrateCarretilhaLineChain,
  measureGrabbedTrailingStretch,
  resolveChainSegmentAtAirborneParam,
  resolveTActionDecision,
  type CapturedVoadaSession,
} from './recoveredLine';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import type { PlayerState, PoleSpec, TreeSpec } from './types';

const flatGround = () => 0;

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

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

function buildPolylineArray(points: Array<[number, number, number]>): Float32Array {
  const arr = new Float32Array(points.length * 3);
  for (let i = 0; i < points.length; i++) {
    arr[i * 3] = points[i][0];
    arr[i * 3 + 1] = points[i][1];
    arr[i * 3 + 2] = points[i][2];
  }
  return arr;
}

function makeCutVoada(opts: {
  cutId: string;
  x: number;
  y: number;
  z: number;
  lineId?: string;
  lineColorHex?: number;
  trailingLineMeters: number;
  fromPlayer?: boolean;
}): CutKiteEntityState {
  return {
    cutId: opts.cutId,
    botId: opts.fromPlayer ? 'player' : 'bot-voada-1',
    botName: 'Pipeiro',
    modelId: 'tradicional',
    kiteName: 'Pipão Voado',
    customization: createDefaultCustomizationForModel('tradicional'),
    rabiolaMeters: 16,
    kiteScale: 2.2,
    lineId: opts.lineId ?? 'linha-blazor',
    lineColorHex: opts.lineColorHex ?? 0xdb2777,
    trailingLineMeters: opts.trailingLineMeters,
    fromPlayer: Boolean(opts.fromPlayer),
    x: opts.x,
    y: opts.y,
    z: opts.z,
    vx: 0.4,
    vy: -0.2,
    vz: 0.1,
    yaw: 0,
    pitch: 0.2,
    roll: 0,
    cutElapsed: 1.5,
    hasLanded: false,
    ageAfterLanding: 0,
    collected: false,
    swayPhase: 0,
    hookedToPlayer: false,
    attachMode: 'rabiola',
    obstacleSnagged: false,
    snagKind: null,
    snagBy: null,
    snagObstacleId: null,
    snagPartLabel: null,
    snagAnchor: null,
    snagNormal: null,
    snagTangent: null,
    snagResistance: 0,
    snagWindLoad: 0,
    snagHeightAboveGround: 0,
  };
}

test('Tests 1-5 & 12: Low carretilha stock grabs reachable voada stretch, ties onto reel, increases exact meters, persists, prevents duplication, and honors segment wear/flight', () => {
  const storage = createMemoryStorage();
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: Storage }).localStorage = storage;

  try {
    // 1. Carretilha com pouca linha (12m restantes)
    let inv = createInitialInventoryState();
    const baseLineId = inv.equippedLinhaId;
    inv = setLineRemainingStockMeters(inv, baseLineId, 12);
    assert.equal(getLineRemainingStockMeters(inv, baseLineId), 12);

    const chain = hydrateCarretilhaLineChain(
      baseLineId,
      getLineRemainingStockMeters(inv, baseLineId),
      inv.recoveredLineSegments,
    );
    assert.equal(chain.totalLengthMeters, 12);

    // 2. Pipa voada com 30m de linha disponível caída/arrastando acessível ao jogador
    const player = makePlayer(0, 0, 0);
    const voadaTrailingMeters = 30;
    const voada = makeCutVoada({
      cutId: 'voada-recoverable-1',
      x: 12,
      y: 16,
      z: 14,
      lineId: 'linha-blazor',
      lineColorHex: 0xdb2777,
      trailingLineMeters: voadaTrailingMeters,
    });
    const trailingPos = buildPolylineArray([
      [12, 16, 14],
      [8, 10, 9],
      [4, 4.5, 4.2],
      [0.45, 1.35, 0.35], // paramU ~ 0.60 at reachable player hand height, tip keeps trailing beyond
      [-6.0, 0.25, -4.5],
    ]);

    const match = findNearestGrabbableTrailingLine(
      player,
      [{ cutState: voada, trailingPositions: trailingPos, trailingNodeCount: 5, trailingLengthMeters: voadaTrailingMeters }],
    );
    assert.ok(match, 'Deve encontrar trecho acessível da linha voada');
    const decision = resolveTActionDecision({
      isFlyingKite: false,
      isHoldingRecoveredLine: false,
      nearbyMatch: match,
      nearbySnaggedKite: null,
    });
    assert.equal(decision.action, 'grab');

    // 3. Recolhe fisicamente o trecho alcançado (sem teleporte, sem inventar linha além do trecho recolhido)
    const grabbed = measureGrabbedTrailingStretch(
      trailingPos,
      5,
      voadaTrailingMeters,
      match.paramU,
    );
    assert.ok(grabbed.recoveredMeters > 10 && grabbed.recoveredMeters < 30);
    assert.equal(grabbed.positions[0], 12);
    assert.equal(grabbed.positions[1], 16);
    assert.equal(grabbed.positions[2], 14);

    const kiteState = createInitialKiteState(player);
    initKitePhysicsFromRecoveredVoada(
      kiteState,
      player,
      voada,
      grabbed.recoveredMeters,
      flatGround,
    );
    assert.equal(kiteState.x, voada.x, 'Pegar linha não deve teleportar a pipa');
    assert.equal(kiteState.y, voada.y);

    const seg = createCapturedSegmentFromCutKite(voada, grabbed.recoveredMeters);
    const session: CapturedVoadaSession = {
      cutId: voada.cutId,
      modelId: voada.modelId,
      kiteName: voada.kiteName,
      fromPlayer: false,
      customization: voada.customization,
      rabiolaMeters: voada.rabiolaMeters ?? 16,
      kiteScale: voada.kiteScale ?? 2.2,
      capturedSegment: seg,
      isTiedToCarretilha: false,
      tiedSegmentId: null,
      knotTieAnimTimer: 0,
      knotTieAnimDuration: 0.72,
    };

    // 4. Amarra à própria carretilha e confere continuidade visual + física (puxão, tenteio, enrolamento)
    const distToKite = Math.hypot(kiteState.x - player.x, kiteState.y - 1.3, kiteState.z - player.z);
    const tieRes = attemptTieCapturedLine(
      session,
      chain,
      kiteState.lineLength,
      distToKite,
    );
    assert.equal(tieRes.ok, true);
    assert.equal(session.isTiedToCarretilha, true);
    assert.equal(chain.segments.length, 2);

    // 5. Estoque aumenta exatamente pela quantidade efetivamente recuperada
    const expectedTotal = Math.round((12 + seg.lengthMeters) * 100) / 100;
    assert.equal(Math.round(chain.totalLengthMeters * 100) / 100, expectedTotal);

    kiteState.maxLineLength = tieRes.newTotalMeters;
    kiteState.lineLength = tieRes.initialCombinedLineLength;
    kiteState.targetLineLength = tieRes.initialCombinedLineLength;

    // Layout mostra segmento da carretilha + nó + segmento recuperado
    const layout = computeAirborneLineLayout(chain, kiteState.lineLength, null);
    assert.equal(layout.spans.length, 2);
    assert.equal(layout.knotParamsU.length, 1);

    // Continua funcionando normalmente com puxão, tenteio e enrolamento
    for (let i = 0; i < 40; i++) {
      stepKitePhysics(
        kiteState,
        player,
        {
          isPulling: i < 15,
          isSpinning: i >= 16 && i <= 22,
          reelInSteps: i >= 25 ? 1 : 0,
          letOutSteps: 0,
        },
        i * 0.03,
        0.03,
        flatGround,
      );
    }
    assert.equal(kiteState.mode, 'flying');
    assert.ok(Number.isFinite(kiteState.x) && Number.isFinite(kiteState.y));

    // Resistência, desgaste e ponto de ruptura no nó respeitam o segmento recuperado e o nó
    const postLayout = computeAirborneLineLayout(chain, kiteState.lineLength, null);
    const atRecoveredTip = resolveChainSegmentAtAirborneParam(chain, kiteState.lineLength, 0.92);
    assert.equal(atRecoveredTip.lineId, 'linha-blazor');
    assert.equal(atRecoveredTip.playerDurabilityMult, 1.0);
    const knotU = postLayout.knotParamsU[0] ?? layout.knotParamsU[0];
    const atKnot = resolveChainSegmentAtAirborneParam(
      chain,
      tieRes.initialCombinedLineLength,
      layout.knotParamsU[0],
    );
    assert.equal(atKnot.isNearKnot, true);
    assert.ok(atKnot.playerDurabilityMult < 1.0, 'Nó deve ser ponto mais frágil no cruzo');
    if (postLayout.knotParamsU.length > 0) {
      const atCurrentKnot = resolveChainSegmentAtAirborneParam(chain, kiteState.lineLength, knotU);
      assert.equal(atCurrentKnot.isNearKnot, true);
      assert.ok(atCurrentKnot.playerDurabilityMult < 1.0);
    }

    // Persistência e bloqueio de duplicação / linha infinita
    inv = {
      ...inv,
      recoveredLineSegments: extractSavedRecoveredSegments(chain),
      recoveredLineCutIds: [voada.cutId],
    };
    saveInventoryToStorage(inv);
    const reloaded = loadSavedInventory();
    const rehydrated = hydrateCarretilhaLineChain(
      reloaded.equippedLinhaId,
      getLineRemainingStockMeters(reloaded, reloaded.equippedLinhaId),
      reloaded.recoveredLineSegments,
    );
    assert.equal(Math.round(rehydrated.totalLengthMeters * 100) / 100, expectedTotal);
    assert.equal(hasRecoveredCutId(rehydrated, voada.cutId, reloaded.recoveredLineCutIds), true);

    // Cortar a ponta externa consome o trecho recuperado corretamente (sem linha infinita)
    const afterCut = consumeChainFromCut(rehydrated, seg.lengthMeters + 2);
    assert.ok(afterCut.baseLostMeters >= 1.9);
    assert.ok(afterCut.newTotalMeters < 12);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  }
});

test('Tests 6-8: Cutting an opponent kite in cruzo NEVER auto-transfers its line or increases carretilha stock', () => {
  const scene = new THREE.Scene();
  const placements = buildBotConfrontationPlacements({
    centerX: 120,
    centerZ: 120,
    count: 2,
    intensity: 'intenso',
  });
  const mgr = new KiteBotWorldManager(scene, 1, false, { manualPlacements: placements });

  let inv = createInitialInventoryState();
  inv = setLineRemainingStockMeters(inv, inv.equippedLinhaId, 18);
  const initialChain = hydrateCarretilhaLineChain(
    inv.equippedLinhaId,
    getLineRemainingStockMeters(inv, inv.equippedLinhaId),
    inv.recoveredLineSegments,
  );
  const beforeTotal = initialChain.totalLengthMeters;

  const player = makePlayer(114, 0, 92);
  const playerKite = createInitialKiteState(player);
  launchKite(playerKite, player, initialChain.totalLengthMeters);
  playerKite.lineLength = 26;
  playerKite.targetLineLength = 26;
  playerKite.x = 126;
  playerKite.y = 18;
  playerKite.z = 108;
  playerKite.isPulling = true;
  playerKite.tension = 0.92;
  const playerLine = new KitePhysicalLine();
  playerLine.resetAt({ x: player.x, y: player.y + 1.35, z: player.z }, playerKite);

  const targetBot = mgr.bots[0];
  targetBot.sim.kite.mode = 'flying';
  targetBot.sim.lineId = 'linha-comum';
  targetBot.sim.homeX = 126;
  targetBot.sim.homeZ = 92;
  targetBot.sim.player.x = 126;
  targetBot.sim.player.y = 0;
  targetBot.sim.player.z = 92;
  targetBot.sim.kite.x = 114;
  targetBot.sim.kite.y = 18;
  targetBot.sim.kite.z = 108;
  targetBot.sim.kite.lineLength = 26;
  targetBot.sim.kite.rabiolaMeters = 0; // ensure pure line cruzo without rabiola snag
  targetBot.rabiola?.setVisible(false);
  targetBot.line.resetAt(
    { x: 126, y: 1.35, z: 92 },
    { x: targetBot.sim.kite.x, y: targetBot.sim.kite.y, z: targetBot.sim.kite.z },
  );

  // Align intersecting lines across BotManager.update so real cruzo cuts the bot
  let mgrCutTriggered = false;
  for (let i = 0; i < 65; i++) {
    const pArr = playerLine.sim.positions;
    const bArr = targetBot.line.sim.positions;
    const pCount = playerLine.sim.nodeCount;
    const bCount = targetBot.line.sim.nodeCount;
    for (let n = 0; n < pCount; n++) {
      const u = n / Math.max(1, pCount - 1);
      pArr[n * 3] = 114 + u * 12;
      pArr[n * 3 + 1] = 2 + u * 16;
      pArr[n * 3 + 2] = 92 + u * 16;
    }
    for (let n = 0; n < bCount; n++) {
      const u = n / Math.max(1, bCount - 1);
      bArr[n * 3] = 126 - u * 12;
      bArr[n * 3 + 1] = 2 + u * 16;
      bArr[n * 3 + 2] = 92 + u * 16;
    }
    targetBot.sim.kite.mode = 'flying';
    targetBot.sim.kite.x = 114;
    targetBot.sim.kite.y = 18;
    targetBot.sim.kite.z = 108;
    const res = mgr.update(
      i * 0.04,
      0.04,
      playerKite,
      playerLine,
      'linha-blazor',
      true,
      [],
      [],
      { x: player.x, y: player.y + 1.35, z: player.z },
      false,
      undefined,
      null,
      false,
      undefined,
      'tradicional',
      2.2,
      undefined,
      (u) => resolveChainSegmentAtAirborneParam(initialChain, playerKite.lineLength, u),
    );
    if (res.justCutBotName) {
      mgrCutTriggered = true;
      assert.equal(res.multiAparoCount, 0, 'Aparada por cruzo puro não deve auto-enganchar como aparo/transferência');
      break;
    }
  }
  assert.equal(mgrCutTriggered, true, 'KiteBotWorldManager.update deve aparar a pipa do bot no cruzo');

  const spawnedCut = mgr.getCutKiteStates()[0];
  assert.ok(spawnedCut, 'Pipa cortada deve existir como voada independente');
  assert.equal(spawnedCut.hookedToPlayer, false, 'Pipa aparada não pode auto-enganchar na linha do jogador');
  assert.ok((spawnedCut.trailingLineMeters ?? 0) > 0.5, 'Linha cortada continua pertencendo à pipa cortada');
  assert.equal(initialChain.segments.length, 1);
  assert.equal(initialChain.totalLengthMeters, beforeTotal);
  assert.equal(getLineRemainingStockMeters(inv, inv.equippedLinhaId), 18);
  assert.equal(inv.recoveredLineSegments?.length ?? 0, 0);
});

test('Tests 9-12: Rabiola collides naturally around utility poles, crossarms, insulators, lamp arms, wires, and trees without jitter, teleport, or false snag', () => {
  const pole: PoleSpec = {
    id: 'pole-test-1',
    x: 0,
    z: 0,
    rotationY: 0,
    hasTransformer: true,
  };
  const wires: PowerWireSpan[] = [
    { ax: -14, ay: 8.32, az: 0, mx: 0, my: 8.2, mz: 0, bx: 14, by: 8.32, bz: 0 },
    { ax: -14, ay: 8.32, az: -0.82, mx: 0, my: 8.2, mz: -0.82, bx: 14, by: 8.32, bz: -0.82 },
  ];
  const tree: TreeSpec = {
    id: 'tree-test-1',
    x: 10,
    z: 0,
    kind: 'mango',
    scale: 1.35,
    rotationY: 0.15,
  };
  const index = new WorldObstacleSnagIndex({
    poles: [pole],
    powerWireSpans: wires,
    trees: [tree],
    groundHeightFn: flatGround,
  });

  const poleCaps = index.capsules.filter((c) => c.kind === 'pole');
  assert.ok(poleCaps.length >= 6, 'Poste deve conter haste, cruzeta, isoladores, braço/luminária e transformador');

  const rabiola = new KiteRabiola({
    totalLengthMeters: 7.0,
    performanceProfile: 'player',
    randomSeed: 505,
  });

  // Pass rabiola near pole shaft + transformer + lamp arm + crossarm/insulators + wires + tree
  const anchor = new THREE.Vector3(-4.0, 8.25, 0.28);
  rabiola.resetAt(anchor, new THREE.Vector3(-1, -0.25, 0));
  const prevPos = new Float32Array(rabiola.getSpinePositions());

  let maxPolePen = 0;
  let maxStepNearPole = 0;
  let maxStepNearTree = 0;
  let falseFlyingPoleSnag = false;
  const dt = 1 / 60;

  for (let i = 0; i < 420; i++) {
    const t = i * dt;
    anchor.x = -4.0 + t * 2.8; // sweeps past x=0 (pole + wires) to x=10 (tree)
    anchor.y = 7.4 + Math.sin(t * 2.1) * 1.1;
    anchor.z = 0.28 + Math.cos(t * 1.6) * 0.14;

    rabiola.update(
      anchor,
      {
        windX: 2.0,
        windY: 0.02,
        windZ: 0.08,
        kiteVx: 2.8,
        kiteVy: 0,
        kiteVz: 0,
        desbiquePulse: 0,
        isPulling: false,
        obstacleResolver: index.rabiolaResolver,
      },
      t,
      dt,
      flatGround,
      null,
      true,
    );

    const pos = rabiola.getSpinePositions();
    const count = rabiola.getSpineCount();

    for (let n = 1; n < count; n++) {
      const k = n * 3;
      const x = pos[k];
      const y = pos[k + 1];
      const z = pos[k + 2];
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
      const step = Math.hypot(x - prevPos[k], y - prevPos[k + 1], z - prevPos[k + 2]);
      if (i > 2) {
        if (Math.hypot(x, z) < 2.2 && step > maxStepNearPole) maxStepNearPole = step;
        if (Math.hypot(x - 10, z) < 2.6 && step > maxStepNearTree) maxStepNearTree = step;
      }
      for (const cap of poleCaps) {
        const vx = cap.bx - cap.ax;
        const vy = cap.by - cap.ay;
        const vz = cap.bz - cap.az;
        const lenSq = vx * vx + vy * vy + vz * vz || 1;
        const tp = Math.max(0, Math.min(1, ((x - cap.ax) * vx + (y - cap.ay) * vy + (z - cap.az) * vz) / lenSq));
        const pen = cap.radius - Math.hypot(x - (cap.ax + vx * tp), y - (cap.ay + vy * tp), z - (cap.az + vz * tp));
        if (pen > maxPolePen) maxPolePen = pen;
      }
    }
    prevPos.set(pos);

    // Ensure flying rabiola grazing pole never hard-snags the flying kite
    const snag = index.detectKiteSnag({
      x: anchor.x,
      y: anchor.y + 0.6,
      z: anchor.z + 1.5, // keep kite body clear while rabiola brushes pole
      vx: 2.8,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0.25,
      roll: 0,
      kiteScale: 2.2,
      modelId: 'tradicional',
      rabiolaPositions: pos,
      rabiolaNodeCount: count,
      rabiolaMeters: 7.0,
      groundHeightFn: flatGround,
      ignoreRabiolaTreeSnag: true,
    });
    if (snag && snag.snagBy === 'rabiola' && snag.snagKind === 'pole') {
      falseFlyingPoleSnag = true;
    }
  }

  const finalTipX = rabiola.getSpinePositions()[(rabiola.getSpineCount() - 1) * 3];
  assert.equal(falseFlyingPoleSnag, false, 'Rabiola em voo passando perto do poste não deve enganchar falsamente');
  assert.ok(maxPolePen <= 0.04, `Rabiola não deve penetrar poste/suportes (maxPen=${maxPolePen.toFixed(4)}m)`);
  assert.ok(maxStepNearPole < 0.55, `Sem tremor/teleporte no poste (maxStep=${maxStepNearPole.toFixed(3)}m)`);
  assert.ok(maxStepNearTree < 0.65, `Sem tremor/teleporte na árvore (maxStep=${maxStepNearTree.toFixed(3)}m)`);
  assert.ok(finalTipX > anchor.x - 8.2, `Rabiola deve passar livremente sem ficar presa (tipX=${finalTipX.toFixed(2)}, anchorX=${anchor.x.toFixed(2)})`);

  // Cut kite freefall STILL snags physically when hitting a pole
  const cutSnag = index.detectKiteSnag({
    x: 0.1,
    y: 5.9,
    z: -0.45,
    vx: 0,
    vy: -1.5,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    kiteScale: 2.2,
    modelId: 'tradicional',
    groundHeightFn: flatGround,
    ignoreRabiolaTreeSnag: false,
  });
  assert.ok(cutSnag && cutSnag.snagKind === 'pole', 'Enrosco físico real no poste continua funcionando');

  rabiola.dispose();
});
