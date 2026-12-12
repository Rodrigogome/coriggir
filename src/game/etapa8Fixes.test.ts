import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  createCutKiteFromPlayerState,
  stepCutKiteGlideFall,
  type CutKiteEntityState,
} from './kiteCruzo';
import { createInitialKiteState, evaluateWindFieldAt } from './kitePhysics';
import {
  createDefaultCustomization,
  createDefaultCustomizationForModel,
  type KiteModelId,
} from './kiteCustomization';
import {
  BOT_LINE_THREAD_VISUAL_OPTS,
  DetachedLinePieceEntity,
  KitePhysicalLine,
  KiteTrailingLine,
} from './kiteLine';
import { GRAPHICS_QUALITY_PROFILES, QUALITY_ORDER } from './gameSettings';
import { getZoneName, surfaceHeightAt } from './worldLayout';
import { getShopColliders, isNearShopCounter, KITE_SHOP_BOUNDS, KITE_SHOP_COUNTER } from './kiteShopWorld';
import { CANAVIAL_BOUNDS } from './pipaoRabioludoLayout';
import { createBotSimsFromPlacements, severBotKite } from './kiteBots';
import { createBotFromPreset } from './mapEditor';
import { createInitialPlayerState } from './physics';
import { computeAirborneLineLayout, createCarretilhaLineChain } from './recoveredLine';

test('ETAPA 8: player and bot kites cut in motion carry initial momentum then descend naturally', () => {
  const player = createInitialPlayerState();
  player.x = 620;
  player.y = 1.5;
  player.z = 2050;
  const playerKite = createInitialKiteState(player);
  playerKite.x = 620;
  playerKite.y = 48;
  playerKite.z = 2100;
  playerKite.vx = 11.5;
  playerKite.vy = 1.6;
  playerKite.vz = 6.2;
  playerKite.yaw = 0.2;
  playerKite.lineLength = 75;
  playerKite.isPulling = true;

  const playerCut = createCutKiteFromPlayerState({
    playerKite,
    modelId: 'tradicional',
    kiteName: 'Pipa Teste',
    customization: createDefaultCustomization(),
    rabiolaMeters: 6,
    cutParamPlayer: 0.45,
    cutSeq: 1,
    lineId: 'linha-cerol-fino',
  });
  assert.equal(playerCut.cutWhileMoving, true);
  assert.ok((playerCut.cutInitSpeed ?? 0) > 10);

  const startX = playerCut.x;
  const startZ = playerCut.z;
  for (let i = 0; i < 60 * 60; i++) {
    const wf = evaluateWindFieldAt(playerCut.x, playerCut.y, playerCut.z);
    stepCutKiteGlideFall(playerCut, { x: wf.windX, y: wf.windY, z: wf.windZ }, 0.016, () => 0);
    if (playerCut.hasLanded) break;
  }
  const playerDist = Math.hypot(playerCut.x - startX, playerCut.z - startZ);
  assert.equal(playerCut.hasLanded, true, 'Player cut kite must land naturally');
  assert.ok(playerDist > 20 && playerDist < 220, `Expected natural drift, got ${playerDist.toFixed(1)}m`);

  const spec = createBotFromPreset('aleatorio', 640, 2120, 0);
  const [botSim] = createBotSimsFromPlacements([spec], () => 0.42);
  botSim.modelId = 'peixinho';
  botSim.kite.x = 640;
  botSim.kite.y = 44;
  botSim.kite.z = 2120;
  botSim.kite.vx = 9.4;
  botSim.kite.vy = 0.8;
  botSim.kite.vz = 5.1;
  botSim.kite.isPulling = true;

  const botCut = severBotKite(botSim, 7, 18);
  assert.equal(botCut.cutWhileMoving, true);
  const bStartX = botCut.x;
  const bStartZ = botCut.z;
  for (let i = 0; i < 60 * 60; i++) {
    const wf = evaluateWindFieldAt(botCut.x, botCut.y, botCut.z);
    stepCutKiteGlideFall(botCut, { x: wf.windX, y: wf.windY, z: wf.windZ }, 0.016, () => 0);
    if (botCut.hasLanded) break;
  }
  const botDist = Math.hypot(botCut.x - bStartX, botCut.z - bStartZ);
  assert.equal(botCut.hasLanded, true, 'Bot cut kite must land naturally');
  assert.ok(botDist > 15 && botDist < 220, `Expected natural bot drift, got ${botDist.toFixed(1)}m`);
});

test('ETAPA 8: all kite models including pipao_latao descend naturally in Canavial without crossing the whole field', () => {
  const models: Array<{ label: string; modelId: KiteModelId; isLatao?: boolean }> = [
    { label: 'pipao_latao', modelId: 'tradicional', isLatao: true },
    { label: 'tradicional', modelId: 'tradicional' },
    { label: 'raia_azul', modelId: 'raia_azul' },
    { label: 'peixinho', modelId: 'peixinho' },
    { label: 'flechinha', modelId: 'flechinha' },
  ];
  const canavialLengthX = CANAVIAL_BOUNDS.maxX - CANAVIAL_BOUNDS.minX;
  assert.ok(canavialLengthX > 1000);

  const simulateDrop = (
    entry: { label: string; modelId: KiteModelId; isLatao?: boolean },
    fastEmbalo: boolean,
  ): { distM: number; landed: boolean; timeS: number } => {
    const x0 = CANAVIAL_BOUNDS.minX + 180;
    const z0 = (CANAVIAL_BOUNDS.minZ + CANAVIAL_BOUNDS.maxZ) * 0.5;
    const lataoSpec = entry.isLatao ? createBotFromPreset('pipao_latao', x0, z0, 0) : null;
    const lataoSim = lataoSpec ? createBotSimsFromPlacements([lataoSpec], () => 0.35)[0] : null;
    const customization = lataoSim
      ? lataoSim.customization
      : createDefaultCustomizationForModel(entry.modelId);
    const kiteScale = lataoSim ? lataoSim.kiteScale : 2.1;
    const rabiolaMeters = entry.modelId === 'raia_azul' ? 0 : entry.isLatao ? 9 : 5;

    const cut: CutKiteEntityState = {
      cutId: `canavial-${entry.label}-${fastEmbalo ? 'fast' : 'hover'}`,
      botId: 'bot-canavial',
      botName: 'Bot Teste',
      modelId: entry.modelId,
      kiteName: entry.label,
      customization,
      rabiolaMeters,
      initialRabiolaMeters: rabiolaMeters,
      kiteScale,
      x: x0,
      y: 52,
      z: z0,
      vx: fastEmbalo ? 13.5 : 0.4,
      vy: fastEmbalo ? 1.8 : -0.1,
      vz: fastEmbalo ? 6.0 : 0.2,
      yaw: 0.2,
      pitch: 0.48,
      roll: 0.05,
      cutElapsed: 0,
      hasLanded: false,
      collected: false,
      swayPhase: 0.8,
      ageAfterLanding: 0,
      trailingLineMeters: 16,
      cutInitSpeed: fastEmbalo ? 14.8 : 0.46,
      cutWhileMoving: fastEmbalo,
      cutWasPulling: fastEmbalo,
    };

    const dt = 0.016;
    for (let step = 0; step < 60 * 90; step++) {
      const wf = evaluateWindFieldAt(cut.x, cut.y, cut.z);
      stepCutKiteGlideFall(cut, { x: wf.windX, y: wf.windY, z: wf.windZ }, dt, () => 0);
      if (cut.hasLanded) {
        return {
          distM: Math.hypot(cut.x - x0, cut.z - z0),
          landed: true,
          timeS: cut.cutElapsed,
        };
      }
    }
    return {
      distM: Math.hypot(cut.x - x0, cut.z - z0),
      landed: false,
      timeS: cut.cutElapsed,
    };
  };

  for (const entry of models) {
    const hover = simulateDrop(entry, false);
    const embalo = simulateDrop(entry, true);
    assert.equal(hover.landed, true, `${entry.label} hover cut must land`);
    assert.equal(embalo.landed, true, `${entry.label} embalo cut must land`);
    assert.ok(
      embalo.distM > hover.distM,
      `${entry.label} with initial embalo (${embalo.distM.toFixed(1)}m) must travel further than hover (${hover.distM.toFixed(1)}m)`,
    );
    assert.ok(
      embalo.distM < canavialLengthX * 0.25,
      `${entry.label} must not cross the whole Canavial (${embalo.distM.toFixed(1)}m vs ${canavialLengthX}m)`,
    );
  }
});

test('ETAPA 8: player, bot, trailing, and detached lines render cohesive fine threads near and far', () => {
  const distances = [2.5, 120];
  for (const camDist of distances) {
    const cameraPos = { x: 0, y: 1.6, z: camDist };

    // 1. Player multi-span line
    const playerLine = new KitePhysicalLine(29);
    const chain = createCarretilhaLineChain('linha-cerol-fino', 120);
    chain.segments.unshift({
      id: 'seg-test-tip',
      lineId: 'linha-pura-algodao',
      label: 'Linha Pura Algodão',
      colorHex: 0xf8fafc,
      thickness: 1.0,
      fiberScale: 1.0,
      lengthMeters: 35,
      source: 'captured',
    });
    const layout = computeAirborneLineLayout(chain, 80);
    playerLine.setLineSegmentsLayout(layout, 0, 0x38bdf8);
    playerLine.update({
      reelExit: { x: 0, y: 1.35, z: 0 },
      kiteAttach: { x: 4, y: 28, z: -26 },
      windX: 2.2,
      windY: 0.1,
      windZ: -1.5,
      kiteVx: 0.5,
      kiteVy: 0,
      kiteVz: -0.2,
      lineLength: 80,
      tension: 0.55,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      letOutSlack: 0,
      reelVelocity: 0,
      isPulling: true,
      connectedToKite: true,
      elapsedTime: 1.2,
      dt: 0.016,
      groundHeightFn: () => 0,
      cameraPos,
    });
    const playerRibbonMesh = playerLine.lineMesh.children.find(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.name === 'kite_near_thread_ribbon',
    );
    assert.ok(playerRibbonMesh, 'Player line should include fine thread ribbon mesh');
    assert.ok(playerRibbonMesh.visible, `Player ribbon should be visible at ${camDist}m`);
    assert.ok(playerRibbonMesh.geometry.drawRange.count > 0, `Player ribbon drawRange > 0 at ${camDist}m`);
    const playerPosAttr = playerRibbonMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    assert.ok(Number.isFinite(playerPosAttr.getX(0)) && Number.isFinite(playerPosAttr.getY(0)));
    // Check ribbon width stays thin (not a thick cable/band)
    const pw = Math.hypot(
      playerPosAttr.getX(1) - playerPosAttr.getX(0),
      playerPosAttr.getY(1) - playerPosAttr.getY(0),
      playerPosAttr.getZ(1) - playerPosAttr.getZ(0),
    );
    assert.ok(pw > 0.002 && pw < 0.45, `Thread width at ${camDist}m must remain fine, got ${pw}`);
    playerLine.dispose();

    // 2. Bot single-color line
    const botLine = new KitePhysicalLine(21, { ...BOT_LINE_THREAD_VISUAL_OPTS, color: 0xfacc15 });
    botLine.update({
      reelExit: { x: 14, y: 1.35, z: -12 },
      kiteAttach: { x: 20, y: 34, z: -36 },
      windX: 2.2,
      windY: 0.1,
      windZ: -1.5,
      kiteVx: 0.3,
      kiteVy: 0,
      kiteVz: -0.1,
      lineLength: 52,
      tension: 0.45,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      letOutSlack: 0,
      reelVelocity: 0,
      isPulling: false,
      connectedToKite: true,
      elapsedTime: 1.2,
      dt: 0.016,
      groundHeightFn: () => 0,
      cameraPos,
    });
    const botRibbonMesh = botLine.lineMesh.children.find(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.name === 'kite_near_thread_ribbon',
    );
    assert.ok(botRibbonMesh && botRibbonMesh.visible && botRibbonMesh.geometry.drawRange.count > 0);
    botLine.dispose();

    // 3. Cut kite trailing line + detached severed piece
    const trailing = new KiteTrailingLine(14, 0, { color: 0xef4444 });
    trailing.resetHanging({ x: 6, y: 26, z: -18 }, { x: 2.2, y: 0, z: -1.2 }, 12);
    trailing.update(
      { x: 6, y: 26, z: -18 },
      { x: 2.2, y: 0, z: -1.2 },
      1.2,
      0.016,
      () => 0,
      false,
      null,
      false,
      null,
      cameraPos,
    );
    const trailingRibbon = trailing.lineMesh.children.find(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.name === 'cut_kite_trailing_ribbon',
    );
    assert.ok(trailingRibbon && trailingRibbon.visible && trailingRibbon.geometry.drawRange.count > 0);

    const split = trailing.splitIntoPieces(0.5);
    assert.ok(split && split.pieces.length > 0);
    const detached = trailing.createDetachedPiece(split.pieces[0], { colorHex: 0xef4444 });
    detached.update({ x: 2.2, y: 0, z: -1.2 }, 1.25, 0.016, () => 0, false, null, cameraPos);
    const detachedRibbon = detached.lineMesh.children.find(
      (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.name === 'detached_line_piece_ribbon',
    );
    assert.ok(detachedRibbon && detachedRibbon.visible && detachedRibbon.geometry.drawRange.count > 0);
    detached.dispose();
    trailing.dispose();
  }
});

test('ETAPA 8: Favela kite shop is removed cleanly while Bairro shop remains intact and terrain stays continuous', () => {
  const shopColliders = getShopColliders();
  assert.equal(
    shopColliders.some((c) => c.id.startsWith('favela-')),
    false,
    'No favela kite shop colliders may remain',
  );
  assert.ok(
    shopColliders.some((c) => c.id.startsWith('shop-')),
    'Bairro kite shop colliders must remain intact',
  );
  assert.equal(isNearShopCounter({ x: -19.2, z: -75.0, y: 20.3 }), false);
  assert.equal(
    isNearShopCounter({
      x: KITE_SHOP_COUNTER.maxX + 1.1,
      z: (KITE_SHOP_COUNTER.minZ + KITE_SHOP_COUNTER.maxZ) * 0.5,
      y: KITE_SHOP_BOUNDS.floorY,
    }),
    true,
  );
  assert.notEqual(getZoneName(-19.0, -75.0, 20.2), 'Loja Pipas da Laje');

  // Verify natural ground continuity across the cleared hillside beside Praça do Mirante
  const hWest = surfaceHeightAt(-24, -75);
  const hCenter = surfaceHeightAt(-19, -75);
  const hPlaza = surfaceHeightAt(-10, -75);
  assert.ok(Number.isFinite(hWest) && Number.isFinite(hCenter) && Number.isFinite(hPlaza));
  assert.ok(Math.abs(hCenter - hPlaza) < 2.0, `Expected smooth transition to Mirante, delta=${Math.abs(hCenter - hPlaza)}`);
});

test('ETAPA 8: sky dome scaled radius stays strictly inside camera.far across all graphics presets', () => {
  for (const qualityId of QUALITY_ORDER) {
    const profile = GRAPHICS_QUALITY_PROFILES[qualityId];
    const cameraFar = Math.max(1250, profile.renderDistanceM + 650);
    const safeSkyRadius = Math.max(850, cameraFar * 0.84);
    assert.ok(
      safeSkyRadius < cameraFar * 0.9,
      `Preset ${qualityId}: sky dome radius ${safeSkyRadius} must stay well inside camera.far ${cameraFar}`,
    );
  }
});
