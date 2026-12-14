import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { WebSocket } from 'ws';
import { attachMultiplayerServer } from '../server/multiplayerServer.ts';
import type { KiteSyncPacket, PlayerPosePacket, WsServerMessage } from './multiplayerTypes.ts';
import { createDefaultCustomizationForModel } from './kiteCustomization.ts';

function writeFileAtomicSync(targetPath: string, content: string): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmp = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, content, 'utf-8');
  fs.renameSync(tmp, targetPath);
}

async function createTestMultiplayerHarness() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rei-da-pipa-mp-'));
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  const server = http.createServer(app);
  const controller = attachMultiplayerServer(server, app, {
    sessionSecret: 'test-secret-key-for-mp-unit-tests',
    accountsFilePath: path.join(tmpDir, 'accounts.json'),
    reportsFilePath: path.join(tmpDir, 'reports.json'),
    writeFileAtomic: writeFileAtomicSync,
    disableTickInterval: true,
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws/multiplayer`;

  const openSockets: WebSocket[] = [];

  async function api(
    method: string,
    urlPath: string,
    body?: unknown,
    token?: string,
  ): Promise<{ status: number; data: Record<string, any> }> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const resp = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await resp.json().catch(() => ({}))) as Record<string, any>;
    return { status: resp.status, data };
  }

  async function connectWs(token?: string): Promise<{
    ws: WebSocket;
    messages: WsServerMessage[];
    waitFor: (pred: (msg: WsServerMessage) => boolean, timeoutMs?: number) => Promise<WsServerMessage>;
  }> {
    const ws = new WebSocket(wsUrl);
    openSockets.push(ws);
    const messages: WsServerMessage[] = [];
    const waiters: Array<{
      pred: (msg: WsServerMessage) => boolean;
      resolve: (msg: WsServerMessage) => void;
    }> = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw)) as WsServerMessage;
      messages.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].pred(msg)) {
          const w = waiters.splice(i, 1)[0];
          w.resolve(msg);
        }
      }
    });

    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });

    if (token) {
      ws.send(JSON.stringify({ type: 'auth', token }));
    }

    function waitFor(
      pred: (msg: WsServerMessage) => boolean,
      timeoutMs = 2000,
    ): Promise<WsServerMessage> {
      const existing = messages.find(pred);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Timed out waiting for WS message (${timeoutMs}ms)`));
        }, timeoutMs);
        waiters.push({
          pred,
          resolve: (m) => {
            clearTimeout(timer);
            resolve(m);
          },
        });
      });
    }

    if (token) {
      await waitFor((m) => m.type === 'auth:ok' && m.playerId !== null);
    }

    return { ws, messages, waitFor };
  }

  async function closeAll() {
    for (const ws of openSockets) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    controller.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  return { app, server, controller, api, connectWs, closeAll, tmpDir };
}

function makePose(x: number, y: number, z: number): PlayerPosePacket {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0.2,
    grounded: true,
    sprinting: false,
    animMode: 'kite_flying',
    walkDistance: 0,
    speedMps: 0,
    isPulling: false,
    isReelingIn: false,
    isLettingOut: false,
    windingPhase: 0,
    launchProgress: 0,
    collectProgress: 0,
    pickupProgress: 0,
    bambooSwingAlpha: 0,
    marimbaPhase: 'idle',
    marimbaChargeAlpha: 0,
    marimbaThrowAlpha: 0,
    marimbaReelPhase: 0,
    marimbaTipPos: null,
    isRidingBike: false,
    bikeSteerAngle: 0,
    bikeLeanRoll: 0,
    isDrivingCar: false,
    carX: 0,
    carY: 0,
    carZ: 0,
    carYaw: 0,
    carColorHex: 0xef4444,
    equippedCarretilhaId: 'carretilha-sorriso-ouro',
    equippedManivelaId: null,
    equippedBambooId: null,
    equippedMarimbaSpecId: null,
    equippedMarimbaColorId: null,
    equippedKiteModelId: 'peixinho',
    equippedKiteName: 'Peixinho Azul',
    equippedKiteCustomization: createDefaultCustomizationForModel('peixinho'),
    equippedRabiolaStyleId: 'classica',
    equippedRabiolaMeters: 6,
    equippedLinhaId: 'linha-krypton-x',
    lineFillRatio: 1,
    hasHeldKite: false,
  };
}

function makeKitePacket(
  linePoints: Array<[number, number, number]>,
  isPulling = false,
): KiteSyncPacket {
  const tip = linePoints[linePoints.length - 1] ?? [0, 30, 0];
  return {
    mode: 'flying',
    x: tip[0],
    y: tip[1],
    z: tip[2],
    vx: 0,
    vy: 0,
    vz: 2,
    yaw: 0,
    pitch: 0.2,
    roll: 0,
    bicoAngle: 0,
    windX: 0,
    windY: 0,
    windZ: 5,
    windSpeedKmh: 22,
    lineLength: 35,
    tension: isPulling ? 0.85 : 0.45,
    isPulling,
    isSpinning: false,
    desbiqueActive: false,
    desbiquePulse: 0,
    rabiolaMeters: 6,
    rabiolaStyleId: 'classica',
    kiteScale: 2.2,
    lineColorHex: 0xffffff,
    linePoints,
  };
}

test('Salas independentes por mapa, limite de 20 jogadores, código privado e broadcast em tempo real', async () => {
  const h = await createTestMultiplayerHarness();
  try {
    const lobbyClient = await h.connectWs();
    lobbyClient.ws.send(JSON.stringify({ type: 'subscribe_rooms' }));

    const guests: Array<{ token: string; id: string }> = [];
    for (let i = 0; i < 21; i++) {
      const g = await h.api('POST', '/api/multiplayer/guest', { username: `Pipeiro_${i}` });
      assert.equal(g.status, 201);
      guests.push({ token: g.data.token, id: g.data.account.id });
    }

    // Create public room on bairro_livre by player 0
    const roomBairro = await h.api(
      'POST',
      '/api/multiplayer/rooms',
      { name: 'Laje do Morro', mapId: 'bairro_livre', isPrivate: false },
      guests[0].token,
    );
    assert.equal(roomBairro.status, 201);
    assert.equal(roomBairro.data.room.mapId, 'bairro_livre');
    assert.equal(roomBairro.data.room.maxPlayers, 20);
    assert.equal(roomBairro.data.room.playerCount, 1);
    assert.equal(roomBairro.data.room.availableSlots, 19);

    // Live rooms:list broadcast arrives at lobby WS subscriber
    const listMsg = await lobbyClient.waitFor(
      (m) => m.type === 'rooms:list' && m.rooms.some((r) => r.name === 'Laje do Morro'),
    );
    assert.equal(listMsg.type, 'rooms:list');

    // Players 1..19 join -> room hits 20/20 (full)
    for (let i = 1; i < 20; i++) {
      const joinRes = await h.api(
        'POST',
        '/api/multiplayer/rooms/join',
        { roomId: roomBairro.data.room.id },
        guests[i].token,
      );
      assert.equal(joinRes.status, 200);
      assert.equal(joinRes.data.room.playerCount, i + 1);
    }

    // 21st player must be blocked (409 full)
    const blockedRes = await h.api(
      'POST',
      '/api/multiplayer/rooms/join',
      { roomId: roomBairro.data.room.id },
      guests[20].token,
    );
    assert.equal(blockedRes.status, 409);

    // Create private room on pipao_rabioludo (Canavial de Canas) with code
    const privateRoom = await h.api(
      'POST',
      '/api/multiplayer/rooms',
      {
        name: 'Canavial Fechado',
        mapId: 'pipao_rabioludo',
        isPrivate: true,
        code: 'CANA20',
      },
      guests[20].token,
    );
    assert.equal(privateRoom.status, 201);
    assert.equal(privateRoom.data.room.isPrivate, true);
    assert.equal(privateRoom.data.room.code, 'CANA20');

    // Public room list does NOT leak private room
    const publicList = await h.api('GET', '/api/multiplayer/rooms');
    assert.equal(publicList.status, 200);
    assert.equal(publicList.data.rooms.length, 1);
    assert.equal(publicList.data.rooms[0].isFull, true);

    // Player 1 leaves bairro room -> slot opens & player 1 joins private room with wrong then right code
    const leaveRes = await h.api('POST', '/api/multiplayer/rooms/leave', {}, guests[1].token);
    assert.equal(leaveRes.status, 200);

    const unknownCode = await h.api(
      'POST',
      '/api/multiplayer/rooms/join',
      { code: 'ERRADO' },
      guests[1].token,
    );
    assert.equal(unknownCode.status, 404);

    const wrongCode = await h.api(
      'POST',
      '/api/multiplayer/rooms/join',
      { roomId: privateRoom.data.room.id, code: 'ERRADO' },
      guests[1].token,
    );
    assert.equal(wrongCode.status, 403);

    const rightCode = await h.api(
      'POST',
      '/api/multiplayer/rooms/join',
      { code: 'CANA20' },
      guests[1].token,
    );
    assert.equal(rightCode.status, 200);
    assert.equal(rightCode.data.room.mapId, 'pipao_rabioludo');
    assert.equal(rightCode.data.room.playerCount, 2);

    // Create third independent room on festival
    const festivalRoom = await h.api(
      'POST',
      '/api/multiplayer/rooms',
      { name: 'Arena Festival', mapId: 'festival', isPrivate: false },
      guests[2].token,
    );
    assert.equal(festivalRoom.status, 201);
    assert.equal(festivalRoom.data.room.mapId, 'festival');
  } finally {
    await h.closeAll();
  }
});

test('Cruzo autoritativo entre jogadores, corte sincronizado, economia sem duplicação e xepa sem duplicação', async () => {
  const h = await createTestMultiplayerHarness();
  try {
    const p1 = await h.api('POST', '/api/multiplayer/guest', { username: 'Campeao' });
    const p2 = await h.api('POST', '/api/multiplayer/guest', { username: 'Desafiante' });
    assert.equal(p1.status, 201);
    assert.equal(p2.status, 201);

    // Give Campeao a stronger cutting line (Linha Furyon) and equip it
    const buyLine = await h.api(
      'POST',
      '/api/multiplayer/economy',
      {
        actionId: 'buy_furyon_1',
        mapId: 'bairro_livre',
        action: { type: 'buy_linha', lineId: 'linha-furyon' },
      },
      p1.data.token,
    );
    assert.equal(buyLine.status, 200);
    assert.equal(buyLine.data.ok, true);
    const coinsAfterBuy = buyLine.data.inventory.coins;

    // Idempotent retry with same actionId must NOT deduct coins twice
    const buyRetry = await h.api(
      'POST',
      '/api/multiplayer/economy',
      {
        actionId: 'buy_furyon_1',
        mapId: 'bairro_livre',
        action: { type: 'buy_linha', lineId: 'linha-furyon' },
      },
      p1.data.token,
    );
    assert.equal(buyRetry.status, 200);
    assert.equal(buyRetry.data.inventory.coins, coinsAfterBuy);

    await h.api(
      'POST',
      '/api/multiplayer/economy',
      {
        actionId: 'equip_furyon_1',
        mapId: 'bairro_livre',
        action: { type: 'equip_gear', gearId: 'linha-furyon' },
      },
      p1.data.token,
    );

    // Map restriction check: cannot buy non-pipão kite in pipao_rabioludo
    const invalidMapKite = await h.api(
      'POST',
      '/api/multiplayer/economy',
      {
        actionId: 'buy_raia_canavial',
        mapId: 'pipao_rabioludo',
        action: { type: 'buy_kite', modelId: 'raia_veloster' },
      },
      p2.data.token,
    );
    assert.equal(invalidMapKite.data.ok, false);

    // Equip starter kites on both players so they can enter cruzo duel
    await h.api(
      'POST',
      '/api/multiplayer/economy',
      {
        actionId: 'equip_kite_p1',
        mapId: 'bairro_livre',
        action: { type: 'equip_kite', instanceId: 'starter-peixinho-1' },
      },
      p1.data.token,
    );
    await h.api(
      'POST',
      '/api/multiplayer/economy',
      {
        actionId: 'equip_kite_p2',
        mapId: 'bairro_livre',
        action: { type: 'equip_kite', instanceId: 'starter-peixinho-1' },
      },
      p2.data.token,
    );

    // Join same room on bairro_livre
    const roomRes = await h.api(
      'POST',
      '/api/multiplayer/rooms',
      { name: 'Duelo no Campinho', mapId: 'bairro_livre', isPrivate: false },
      p1.data.token,
    );
    await h.api(
      'POST',
      '/api/multiplayer/rooms/join',
      { roomId: roomRes.data.room.id },
      p2.data.token,
    );

    const ws1 = await h.connectWs(p1.data.token);
    const ws2 = await h.connectWs(p2.data.token);

    // Send crossing kite line poses in 3D space (lines cross near (0, 22, 0))
    const p1Pose = makePose(-6, 1, 0);
    p1Pose.equippedLinhaId = 'linha-furyon';
    const p1Kite = makeKitePacket(
      [
        [-6, 2.2, 0],
        [0, 22, 0],
        [6, 40, 0],
      ],
      true,
    );

    const p2Pose = makePose(0, 1, -6);
    const p2Kite = makeKitePacket(
      [
        [0, 2.2, -6],
        [0, 22.1, 0],
        [0, 40, 6],
      ],
      false,
    );

    const baseNow = Date.now();
    ws1.ws.send(JSON.stringify({ type: 'state:update', payload: { pose: p1Pose, kite: p1Kite, seq: 1 } }));
    ws2.ws.send(JSON.stringify({ type: 'state:update', payload: { pose: p2Pose, kite: p2Kite, seq: 1 } }));

    // Wait briefly for WS messages to reach server
    await new Promise((r) => setTimeout(r, 80));

    // Step server simulation deterministically until cruzo resolves with a cut
    let cutMsg1: WsServerMessage | undefined;
    for (let step = 1; step <= 80; step++) {
      h.controller.stepAllRooms(0.05, baseNow + step * 50);
      await new Promise((r) => setTimeout(r, 5));
      cutMsg1 = ws1.messages.find((m) => m.type === 'kite:cut');
      if (cutMsg1) break;
    }

    assert(cutMsg1 && cutMsg1.type === 'kite:cut', 'Expected server-authoritative kite:cut event');
    const cutMsg2 = await ws2.waitFor((m) => m.type === 'kite:cut');
    assert.equal(cutMsg2.type, 'kite:cut');

    // Both clients must agree on exact cut winner, loser, and cutId
    assert.equal(cutMsg1.event.cutId, cutMsg2.event.cutId);
    assert.equal(cutMsg1.event.winnerId, p1.data.account.id);
    assert.equal(cutMsg1.event.loserId, p2.data.account.id);

    // Winner receives economy:sync with +rewardCoins and cuts = 1
    const winnerEcon = await ws1.waitFor((m) => m.type === 'economy:sync');
    assert.equal(winnerEcon.type, 'economy:sync');
    assert.equal(winnerEcon.stats.cuts, 1);
    assert.equal(winnerEcon.inventory.coins, coinsAfterBuy + cutMsg1.event.rewardCoins);

    // Claiming the cut voada kite is deduplicated on server (no item duplication!)
    const cutId = cutMsg1.event.cutId;
    ws1.ws.send(
      JSON.stringify({ type: 'voada:claim', cutId, method: 'aparo', addToInventory: true }),
    );
    const claimed1 = await ws1.waitFor(
      (m) => m.type === 'voada:claimed' && m.cutId === cutId,
    );
    assert.equal(claimed1.type, 'voada:claimed');
    assert.equal(claimed1.claimedByPlayerId, p1.data.account.id);
    const claimed2 = await ws2.waitFor(
      (m) => m.type === 'voada:claimed' && m.cutId === cutId,
    );
    assert.equal(claimed2.type, 'voada:claimed');
    assert.equal(claimed2.claimedByPlayerId, p1.data.account.id);

    // Second player attempts to claim the same cutId -> server ignores it
    const p2MsgsBefore = ws2.messages.length;
    ws2.ws.send(
      JSON.stringify({ type: 'voada:claim', cutId, method: 'ground', addToInventory: true }),
    );
    await new Promise((r) => setTimeout(r, 80));
    const duplicateClaim = ws2.messages
      .slice(p2MsgsBefore)
      .find((m) => m.type === 'voada:claimed' && m.cutId === cutId);
    assert.equal(duplicateClaim, undefined);
  } finally {
    await h.closeAll();
  }
});

test('Chat da sala com proteção anti-spam, denúncia de jogador e persistência de conta', async () => {
  const h = await createTestMultiplayerHarness();
  try {
    const reg = await h.api('POST', '/api/multiplayer/register', {
      username: 'MestrePipas',
      password: 'segredo123',
    });
    assert.equal(reg.status, 201);

    const guest = await h.api('POST', '/api/multiplayer/guest', { username: 'Visitante' });
    assert.equal(guest.status, 201);

    const room = await h.api(
      'POST',
      '/api/multiplayer/rooms',
      { name: 'Sala Social', mapId: 'festival', isPrivate: false },
      reg.data.token,
    );
    await h.api(
      'POST',
      '/api/multiplayer/rooms/join',
      { roomId: room.data.room.id },
      guest.data.token,
    );

    const ws1 = await h.connectWs(reg.data.token);
    const ws2 = await h.connectWs(guest.data.token);

    // Send 4 valid messages quickly, then 5th triggers anti-spam
    for (let i = 1; i <= 4; i++) {
      ws1.ws.send(JSON.stringify({ type: 'chat:send', text: `Salve ${i}` }));
    }
    await ws2.waitFor((m) => m.type === 'chat:msg' && m.message.text === 'Salve 4');

    ws1.ws.send(JSON.stringify({ type: 'chat:send', text: 'Spam mensagem 5' }));
    const spamErr = await ws1.waitFor((m) => m.type === 'chat:error');
    assert.equal(spamErr.type, 'chat:error');

    // Player report succeeds and writes to reports file
    const reportRes = await h.api(
      'POST',
      '/api/multiplayer/report',
      {
        targetPlayerId: guest.data.account.id,
        targetName: 'Visitante',
        reason: 'Ofensa no chat',
      },
      reg.data.token,
    );
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.data.ok, true);

    // Re-login preserves registered account
    const loginRes = await h.api('POST', '/api/multiplayer/login', {
      username: 'MestrePipas',
      password: 'segredo123',
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.account.id, reg.data.account.id);
  } finally {
    await h.closeAll();
  }
});
