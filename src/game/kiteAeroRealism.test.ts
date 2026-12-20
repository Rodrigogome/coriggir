import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialKiteState,
  getPlayerHandPosition,
  stepKitePhysics,
  type KiteControlInput,
} from './kitePhysics';
import { createInitialPlayerState } from './physics';

function baseInput(overrides: Partial<KiteControlInput> = {}): KiteControlInput {
  return {
    isPulling: false,
    reelInSteps: 0,
    letOutSteps: 0,
    playerAeroRealism: true,
    ...overrides,
  };
}

function stabilizeKite(
  dt = 0.025,
  steps = 80,
  windOverride: { windX: number; windY: number; windZ: number } = { windX: 0, windY: 0.35, windZ: -7.5 },
) {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const hand = getPlayerHandPosition(player);
  // Start kite flying downwind (-Z) at a clean ~32° elevation so tests are deterministic.
  kite.mode = 'flying';
  kite.lineLength = 26;
  kite.targetLineLength = 26;
  kite.x = hand.x;
  kite.y = hand.y + 13.5;
  kite.z = hand.z - 22.0;
  kite.vx = 0;
  kite.vy = 0;
  kite.vz = 0;
  kite.windX = windOverride.windX;
  kite.windY = windOverride.windY;
  kite.windZ = windOverride.windZ;
  kite.isSpinning = false;
  kite.bicoAngle = 0;
  kite.bicoAngVel = 0;
  kite.roll = 0;

  let t = 0;
  for (let i = 0; i < steps; i++) {
    t += dt;
    stepKitePhysics(kite, player, baseInput({ windOverride }), t, dt, () => 0);
  }
  return { player, kite, t, dt, windOverride };
}

function getRightBasis(player: ReturnType<typeof createInitialPlayerState>, kite: ReturnType<typeof createInitialKiteState>) {
  const hand = getPlayerHandPosition(player);
  const dx = kite.x - hand.x;
  const dz = kite.z - hand.z;
  const h = Math.hypot(dx, dz) || 1;
  const dirX = dx / h;
  const dirZ = dz / h;
  return { rightX: -dirZ, rightZ: dirX, lineYaw: Math.atan2(-dirX, -dirZ) };
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

test('1. pulling right tilts, turns, and banks the kite toward the right', () => {
  const { player, kite, windOverride } = stabilizeKite();
  let t = 2.0;
  const dt = 0.025;
  const startBasis = getRightBasis(player, kite);
  const startLat = kite.x * startBasis.rightX + kite.z * startBasis.rightZ;

  let minRoll = 0;
  let maxBico = 0;
  let maxYawDeltaRight = 0;

  for (let i = 0; i < 45; i++) {
    t += dt;
    const basis = getRightBasis(player, kite);
    // Player pulls laterally toward their RIGHT (+right).
    player.vx = basis.rightX * 4.8;
    player.vz = basis.rightZ * 4.8;
    player.x += player.vx * dt;
    player.z += player.vz * dt;

    stepKitePhysics(kite, player, baseInput({ windOverride, isPulling: i > 20 }), t, dt, () => 0);
    minRoll = Math.min(minRoll, kite.roll);
    maxBico = Math.max(maxBico, kite.bicoAngle);
    const yawDiff = wrapAngle(kite.yaw - getRightBasis(player, kite).lineYaw);
    maxYawDeltaRight = Math.max(maxYawDeltaRight, yawDiff);
  }

  const endLat = kite.x * startBasis.rightX + kite.z * startBasis.rightZ;
  assert.ok(minRoll < -0.18, `Expected clear right roll (< -0.18 rad), got ${minRoll.toFixed(3)}`);
  assert.ok(maxBico > 0.10, `Expected positive bico tilt (> 0.10 rad) when pulling right, got ${maxBico.toFixed(3)}`);
  assert.ok(maxYawDeltaRight > 0.10, `Expected yaw turning right (> 0.10 rad), got ${maxYawDeltaRight.toFixed(3)}`);
  assert.ok(endLat > startLat + 1.5, `Expected lateral displacement to the right, delta=${(endLat - startLat).toFixed(2)}`);
});

test('2. pulling left tilts, turns, and banks the kite toward the left', () => {
  const { player, kite, windOverride } = stabilizeKite();
  let t = 2.0;
  const dt = 0.025;
  const startBasis = getRightBasis(player, kite);
  const startLat = kite.x * startBasis.rightX + kite.z * startBasis.rightZ;

  let maxRoll = 0;
  let minBico = 0;
  let minYawDeltaLeft = 0;

  for (let i = 0; i < 45; i++) {
    t += dt;
    const basis = getRightBasis(player, kite);
    // Player pulls laterally toward their LEFT (-right).
    player.vx = -basis.rightX * 4.8;
    player.vz = -basis.rightZ * 4.8;
    player.x += player.vx * dt;
    player.z += player.vz * dt;

    stepKitePhysics(kite, player, baseInput({ windOverride, isPulling: i > 20 }), t, dt, () => 0);
    maxRoll = Math.max(maxRoll, kite.roll);
    minBico = Math.min(minBico, kite.bicoAngle);
    const yawDiff = wrapAngle(kite.yaw - getRightBasis(player, kite).lineYaw);
    minYawDeltaLeft = Math.min(minYawDeltaLeft, yawDiff);
  }

  const endLat = kite.x * startBasis.rightX + kite.z * startBasis.rightZ;
  assert.ok(maxRoll > 0.18, `Expected clear left roll (> 0.18 rad), got ${maxRoll.toFixed(3)}`);
  assert.ok(minBico < -0.10, `Expected negative bico tilt (< -0.10 rad) when pulling left, got ${minBico.toFixed(3)}`);
  assert.ok(minYawDeltaLeft < -0.10, `Expected yaw turning left (< -0.10 rad), got ${minYawDeltaLeft.toFixed(3)}`);
  assert.ok(endLat < startLat - 1.5, `Expected lateral displacement to the left, delta=${(endLat - startLat).toFixed(2)}`);
});

test('3. pulling toward the player shrinks real distance smoothly, raises tension, and pitches toward pull', () => {
  const { player, kite, windOverride } = stabilizeKite();
  let t = 2.0;
  const dt = 0.025;
  const startHand = getPlayerHandPosition(player);
  const startLineLen = kite.lineLength;
  const startDist = Math.hypot(kite.x - startHand.x, kite.y - startHand.y, kite.z - startHand.z);
  const startPitch = kite.pitch;

  let prevX = kite.x;
  let prevY = kite.y;
  let prevZ = kite.z;
  let maxStepDist = 0;
  let maxTension = 0;
  let maxPitch = startPitch;

  for (let i = 0; i < 60; i++) {
    t += dt;
    // Walk slightly backwards away from kite while reeling in and pulling line.
    player.vx = 0;
    player.vz = 2.2;
    player.z += player.vz * dt;

    stepKitePhysics(
      kite,
      player,
      baseInput({ windOverride, isPulling: true, reelInSteps: 1 }),
      t,
      dt,
      () => 0,
    );

    const stepDist = Math.hypot(kite.x - prevX, kite.y - prevY, kite.z - prevZ);
    maxStepDist = Math.max(maxStepDist, stepDist);
    prevX = kite.x;
    prevY = kite.y;
    prevZ = kite.z;
    maxTension = Math.max(maxTension, kite.tension);
    maxPitch = Math.max(maxPitch, kite.pitch);
  }

  const endHand = getPlayerHandPosition(player);
  const endDist = Math.hypot(kite.x - endHand.x, kite.y - endHand.y, kite.z - endHand.z);

  assert.ok(kite.lineLength < startLineLen - 2.0, `Expected lineLength wound down, ${startLineLen.toFixed(2)} -> ${kite.lineLength.toFixed(2)}`);
  assert.ok(endDist < startDist - 1.5, `Expected real 3D distance to decrease, ${startDist.toFixed(2)} -> ${endDist.toFixed(2)}`);
  assert.ok(maxStepDist < 1.2, `Expected smooth non-teleport motion per step, maxStepDist=${maxStepDist.toFixed(3)}`);
  assert.ok(maxTension > 0.45, `Expected increased tension during pull/reel, got ${maxTension.toFixed(3)}`);
  assert.ok(maxPitch > 0.35, `Expected kite face pitched toward pull direction, got ${maxPitch.toFixed(3)}`);
  assert.ok(kite.lineLength > 0, 'Line must never vanish');
});

test('4 & 5. reeling in until overhead causes natural lift loss and gradual descent without zenith flip', () => {
  const { player, kite, windOverride } = stabilizeKite(0.025, 40, { windX: 0, windY: 0.25, windZ: -5.5 });
  let t = 1.0;
  const dt = 0.025;

  // Position kite nearly directly overhead (high line angle, dirY >= 0.94) to simulate arriving overhead after reeling in.
  const hand = getPlayerHandPosition(player);
  kite.lineLength = 20;
  kite.targetLineLength = 20;
  kite.x = hand.x;
  kite.y = hand.y + 19.2;
  kite.z = hand.z - 2.2;
  kite.vx = 0;
  kite.vy = 0.2;
  kite.vz = -0.2;

  const startY = kite.y;
  let maxDirY = 0;
  let maxStepDrop = 0;
  let prevY = kite.y;

  for (let i = 0; i < 80; i++) {
    t += dt;
    // Hold line steady overhead so we isolate aerodynamic stall & gradual gravity descent
    // (instead of reeling all the way down to minLineLength 3.5m).
    stepKitePhysics(
      kite,
      player,
      baseInput({ windOverride, isPulling: false, reelInSteps: 0 }),
      t,
      dt,
      () => 0,
    );

    assert.ok(Number.isFinite(kite.x) && Number.isFinite(kite.y) && Number.isFinite(kite.z), 'Kite position must stay finite overhead');
    assert.ok(Number.isFinite(kite.roll) && Number.isFinite(kite.yaw) && Number.isFinite(kite.pitch), 'Kite rotation must stay finite overhead');

    const h = getPlayerHandPosition(player);
    const dx = kite.x - h.x;
    const dy = kite.y - h.y;
    const dz = kite.z - h.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    maxDirY = Math.max(maxDirY, dy / dist);

    maxStepDrop = Math.max(maxStepDrop, prevY - kite.y);
    prevY = kite.y;
  }

  assert.ok(maxDirY > 0.88, `Expected kite to reach overhead elevation (dirY > 0.88), got ${maxDirY.toFixed(3)}`);
  assert.ok(kite.y < startY - 0.8, `Expected natural lift loss and descent when overhead, ${startY.toFixed(2)} -> ${kite.y.toFixed(2)}`);
  assert.ok(kite.y > hand.y + 4.0, `Expected gradual descent, not instant crash to ground, got y=${kite.y.toFixed(2)}`);
  assert.ok(maxStepDrop < 0.14, `Expected smooth gradual stall descent per frame, maxStepDrop=${maxStepDrop.toFixed(3)}`);
});

test('6. letting out line from overhead allows gradual recovery of lift and flight', () => {
  const windOverride = { windX: 0, windY: 0.35, windZ: -8.5 };
  const { player, kite } = stabilizeKite(0.025, 40, windOverride);
  let t = 1.0;
  const dt = 0.025;

  // Start stalled almost directly overhead and sinking.
  const hand = getPlayerHandPosition(player);
  kite.lineLength = 18;
  kite.targetLineLength = 18;
  kite.x = hand.x;
  kite.y = hand.y + 17.5;
  kite.z = hand.z - 2.0;
  kite.vx = 0;
  kite.vy = -1.6;
  kite.vz = -0.3;

  const startDirY = (() => {
    const dx = kite.x - hand.x;
    const dy = kite.y - hand.y;
    const dz = kite.z - hand.z;
    return dy / (Math.hypot(dx, dy, dz) || 1);
  })();

  let minYDuringTransition = kite.y;
  let endDirY = startDirY;
  let maxStepJump = 0;
  let prevX = kite.x;
  let prevY = kite.y;
  let prevZ = kite.z;

  for (let i = 0; i < 140; i++) {
    t += dt;
    stepKitePhysics(
      kite,
      player,
      baseInput({ windOverride, letOutSteps: i < 55 ? 2 : 0 }),
      t,
      dt,
      () => 0,
    );
    minYDuringTransition = Math.min(minYDuringTransition, kite.y);
    const h = getPlayerHandPosition(player);
    const dist = Math.hypot(kite.x - h.x, kite.y - h.y, kite.z - h.z) || 1;
    endDirY = (kite.y - h.y) / dist;
    maxStepJump = Math.max(maxStepJump, Math.hypot(kite.x - prevX, kite.y - prevY, kite.z - prevZ));
    prevX = kite.x;
    prevY = kite.y;
    prevZ = kite.z;
  }

  assert.equal(kite.mode, 'flying', 'Kite should remain flying and recover cleanly');
  assert.ok(endDirY < startDirY - 0.10, `Expected kite to drift downwind out of overhead stall, dirY ${startDirY.toFixed(3)} -> ${endDirY.toFixed(3)}`);
  assert.ok(kite.y > minYDuringTransition + 0.5 || kite.vy > -0.2, `Expected lift recovery after letting out line, minY=${minYDuringTransition.toFixed(2)}, endY=${kite.y.toFixed(2)}, endVy=${kite.vy.toFixed(2)}`);
  assert.ok(maxStepJump < 1.2, `Expected smooth recovery without teleporting, maxStepJump=${maxStepJump.toFixed(3)}`);
});

test('7. weak wind produces significantly lower lift and weaker recovery than strong wind', () => {
  const dt = 0.025;
  const runWithWind = (windZ: number) => {
    const windOverride = { windX: 0, windY: 0.25, windZ };
    const { player, kite } = stabilizeKite(dt, 40, windOverride);
    const hand = getPlayerHandPosition(player);
    kite.lineLength = 24;
    kite.targetLineLength = 24;
    kite.x = hand.x;
    kite.y = hand.y + 15.0;
    kite.z = hand.z - 18.0;
    kite.vx = 0;
    kite.vy = -0.5;
    kite.vz = 0;

    let t = 1.0;
    let avgTension = 0;
    let samples = 0;
    for (let i = 0; i < 100; i++) {
      t += dt;
      stepKitePhysics(
        kite,
        player,
        baseInput({ windOverride, letOutSteps: i < 20 ? 1 : 0 }),
        t,
        dt,
        () => 0,
      );
      if (i >= 40) {
        avgTension += kite.tension;
        samples += 1;
      }
    }
    return {
      endY: kite.y,
      endVy: kite.vy,
      avgTension: avgTension / Math.max(1, samples),
      speed: Math.hypot(kite.vx, kite.vy, kite.vz),
    };
  };

  const weak = runWithWind(-1.6);
  const strong = runWithWind(-11.5);

  assert.ok(
    strong.endY > weak.endY + 1.5,
    `Expected strong wind to keep/climb kite noticeably higher than weak wind (weak=${weak.endY.toFixed(2)}m, strong=${strong.endY.toFixed(2)}m)`,
  );
  assert.ok(
    strong.avgTension >= weak.avgTension,
    `Expected strong wind tension >= weak wind tension (weak=${weak.avgTension.toFixed(3)}, strong=${strong.avgTension.toFixed(3)})`,
  );
});

test('8. bot path without playerAeroRealism stays completely isolated from player aero realism', () => {
  const player = createInitialPlayerState();
  const botKite = createInitialKiteState(player);
  const playerKite = createInitialKiteState(player);
  const hand = getPlayerHandPosition(player);
  const windOverride = { windX: 0, windY: 0.35, windZ: -7.5 };

  for (const k of [botKite, playerKite]) {
    k.mode = 'flying';
    k.lineLength = 24;
    k.targetLineLength = 24;
    k.x = hand.x;
    k.y = hand.y + 13;
    k.z = hand.z - 20;
    k.vx = 0;
    k.vy = 0;
    k.vz = 0;
  }

  // Moving laterally sharply should engage stronger bank in playerAeroRealism vs legacy bot path.
  const botPlayer = { ...player };
  const realPlayer = { ...player };
  for (let i = 0; i < 30; i++) {
    const t = i * 0.025;
    botPlayer.vx = 4.5;
    botPlayer.x += botPlayer.vx * 0.025;
    realPlayer.vx = 4.5;
    realPlayer.x += realPlayer.vx * 0.025;
    stepKitePhysics(botKite, botPlayer, { isPulling: false, reelInSteps: 0, letOutSteps: 0, windOverride }, t, 0.025, () => 0);
    stepKitePhysics(playerKite, realPlayer, { isPulling: false, reelInSteps: 0, letOutSteps: 0, windOverride, playerAeroRealism: true }, t, 0.025, () => 0);
  }

  assert.ok(Math.abs(playerKite.roll) > Math.abs(botKite.roll), `Expected player aero roll (${playerKite.roll.toFixed(3)}) to react more strongly than untouched bot roll (${botKite.roll.toFixed(3)})`);
});
