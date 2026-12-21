import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  canCollectKite,
  collectKite,
  computeBicoWorldDir,
  createInitialKiteState,
  getPlayerHandPosition,
  KITE_PHYSICS_CONSTANTS,
  launchKite,
  stepKitePhysics,
  type KiteControlInput,
} from './kitePhysics';
import { KiteRabiola } from './kiteRabiola';
import { buildBrazilianKite } from './kiteModel';
import { createInitialBotSims } from './kiteBots';
import { createInitialPlayerState } from './physics';

function releasedInput(): KiteControlInput {
  return {
    isPulling: false,
    reelInSteps: 0,
    letOutSteps: 0,
  };
}

test('computeBicoWorldDir matches Three.js YXZ Euler local +Y axis exactly', () => {
  const cases = [
    { yaw: 0.2, pitch: 0.35, roll: 0 },
    { yaw: -0.7, pitch: 0.42, roll: -1.35 },
    { yaw: 1.4, pitch: 0.25, roll: 2.2 },
  ];
  for (const c of cases) {
    const got = computeBicoWorldDir(c.yaw, c.pitch, c.roll);
    const expected = new THREE.Vector3(0, 1, 0).applyEuler(
      new THREE.Euler(c.pitch, c.yaw, c.roll, 'YXZ'),
    );
    assert.ok(Math.abs(got.x - expected.x) < 1e-6);
    assert.ok(Math.abs(got.y - expected.y) < 1e-6);
    assert.ok(Math.abs(got.z - expected.z) < 1e-6);
  }
});

test('kite remains airborne during idle desbique without spinning when spin is off', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);

  for (let i = 0; i < 180; i++) {
    stepKitePhysics(kite, player, releasedInput(), i * 0.03, 0.03, () => 0);
  }

  assert.equal(kite.mode, 'flying');
  assert.ok(kite.y > 4.0, `Expected kite airborne above 4m, got ${kite.y}`);
  assert.equal(kite.desbiqueActive, true);
  assert.equal(kite.isSpinning, false);
  assert.equal(kite.isPulling, false);
  assert.ok(
    Math.abs(kite.bicoAngle) < 0.25,
    `Expected kite to stay calm/upright when idle without spinning, got ${kite.bicoAngle}`,
  );
});

test('tether constraint and reel-in wheel reduce line length and maintain tether', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const startLen = kite.lineLength;

  stepKitePhysics(
    kite,
    player,
    { ...releasedInput(), reelInSteps: 3 },
    0.5,
    0.03,
    () => 0,
  );

  assert.ok(kite.lineLength < startLen, 'Reel-in must shorten lineLength');
  assert.ok(kite.lineLength >= KITE_PHYSICS_CONSTANTS.minLineLength);

  const hand = getPlayerHandPosition(player);
  for (let i = 0; i < 40; i++) {
    stepKitePhysics(kite, player, releasedInput(), 0.6 + i * 0.03, 0.03, () => 0);
  }
  const dist = Math.hypot(kite.x - hand.x, kite.y - hand.y, kite.z - hand.z);
  assert.ok(dist <= kite.lineLength + 0.75, `Distance ${dist} exceeded tethered line ${kite.lineLength}`);
});

test('LMB released (Desbique) preserves slack and low tension without spinning unless RMB spin is toggled ON', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const idleAngles: number[] = [];

  // 1. Default released LMB (Desbique) with spin OFF -> slack & low tension, NO continuous spinning
  for (let i = 0; i < 35; i++) {
    stepKitePhysics(kite, player, releasedInput(), i * 0.03, 0.03, () => 0);
    idleAngles.push(kite.bicoAngle);
  }

  assert.equal(kite.desbiqueActive, true);
  assert.equal(kite.isSpinning, false);
  assert.equal(kite.isPulling, false);
  assert.ok(kite.desbiqueSlack > 0.45, `Expected slack line (folga) > 0.45m, got ${kite.desbiqueSlack}`);
  assert.ok(kite.tension < 0.25, `Expected low slack tension during Desbique, got ${kite.tension}`);
  assert.ok(
    idleAngles.every((a) => Math.abs(a) < 0.25),
    'Kite must stay near upright without spinning when RMB spin is OFF',
  );

  // 2. RMB 1-click spin ON -> same bico rotation physics while keeping Desbique slack
  const spinAngles: number[] = [];
  for (let i = 0; i < 35; i++) {
    stepKitePhysics(
      kite,
      player,
      { ...releasedInput(), isSpinning: true },
      1.1 + i * 0.03,
      0.03,
      () => 0,
    );
    spinAngles.push(kite.bicoAngle);
  }

  assert.equal(kite.desbiqueActive, true);
  assert.equal(kite.isSpinning, true);
  assert.ok(kite.desbiqueSlack > 0.45, 'Desbique slack must remain active while spinning');

  // Verify bico swept freely through a wide angle range (> 2.0 rad) while spinning is toggled ON
  let totalAngularTravel = 0;
  for (let i = 1; i < spinAngles.length; i++) {
    let diff = spinAngles[i] - spinAngles[i - 1];
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    totalAngularTravel += Math.abs(diff);
  }
  assert.ok(
    totalAngularTravel > 2.0,
    `Expected free bico rotation (> 2.0 rad over ~1s) when spinning is ON, got ${totalAngularTravel}`,
  );
});

test('LMB pressed (Puxão) locks bico immediately, tightens line, accelerates along bico, and releasing resumes spinning Desbique', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);

  // 1. RMB spin ON + LMB released (Desbique) until bico rotates to a diagonal/downward angle (~1.8 rad)
  for (let i = 0; i < 24; i++) {
    stepKitePhysics(
      kite,
      player,
      { ...releasedInput(), isSpinning: true },
      i * 0.03,
      0.03,
      () => 0,
    );
  }
  const bicoAtAim = kite.bicoAngle;
  assert.ok(Math.abs(bicoAtAim) > 1.0, `Expected bico rotated into attack angle (>1.0 rad), got ${bicoAtAim}`);

  const startPos = { x: kite.x, y: kite.y, z: kite.z };

  // 2. Press & hold LMB (Puxão) -> locks rotation immediately, snaps line taut, shoots along bico
  const enterRes = stepKitePhysics(
    kite,
    player,
    { ...releasedInput(), isPulling: true, isSpinning: true },
    0.75,
    0.03,
    () => 0,
  );
  assert.equal(enterRes.enteredPuxao, true);
  assert.equal(kite.isPulling, true);
  assert.equal(kite.desbiqueActive, false);
  assert.equal(kite.desbiqueSlack, 0);
  const firstTickSpeedAlongBico =
    kite.vx * kite.bicoDirX + kite.vy * kite.bicoDirY + kite.vz * kite.bicoDirZ;
  assert.ok(
    firstTickSpeedAlongBico > 5.0,
    `Expected immediate click impulse along bico (>5.0 m/s), got ${firstTickSpeedAlongBico}`,
  );

  for (let i = 1; i < 15; i++) {
    stepKitePhysics(
      kite,
      player,
      { ...releasedInput(), isPulling: true, isSpinning: true },
      0.75 + i * 0.03,
      0.03,
      () => 0,
    );
    assert.equal(kite.isPulling, true);
    assert.equal(kite.desbiqueActive, false);
    assert.equal(kite.desbiqueSlack, 0);
    assert.ok(
      Math.abs(kite.bicoAngle - bicoAtAim) < 1e-6,
      `Locked bicoAngle drifted from ${bicoAtAim} to ${kite.bicoAngle}`,
    );
  }

  assert.ok(kite.tension > 0.65, `Puxão should stretch line taut (>0.65), got ${kite.tension}`);
  assert.ok(kite.wingFlex > 0.5, `Puxão should flex bamboo wings, got ${kite.wingFlex}`);
  assert.ok(kite.pitch > 0.2 && kite.pitch <= 0.6, `Front face must stay angled toward player (${kite.pitch})`);

  const deltaX = kite.x - startPos.x;
  const deltaY = kite.y - startPos.y;
  const deltaZ = kite.z - startPos.z;
  const dotAlongBico = deltaX * kite.bicoDirX + deltaY * kite.bicoDirY + deltaZ * kite.bicoDirZ;
  assert.ok(
    dotAlongBico > 1.5,
    `Expected strong straight-line acceleration along locked bico (>1.5m), got ${dotAlongBico}`,
  );

  // 3. Release LMB again while spin is ON -> loses pull impulse, tension drops, and bico rotates freely again
  const releaseRes = stepKitePhysics(
    kite,
    player,
    { ...releasedInput(), isSpinning: true },
    1.23,
    0.03,
    () => 0,
  );
  assert.equal(releaseRes.enteredDesbique, true);
  assert.equal(kite.isPulling, false);
  assert.equal(kite.desbiqueActive, true);

  for (let i = 1; i <= 15; i++) {
    stepKitePhysics(
      kite,
      player,
      { ...releasedInput(), isSpinning: true },
      1.23 + i * 0.03,
      0.03,
      () => 0,
    );
  }
  assert.ok(kite.desbiqueSlack > 0.35, 'Releasing after Puxão must restore line slack');
  assert.ok(kite.wingFlex < 0.25, 'Wing flex must relax when Puxão is released');
  assert.ok(
    Math.abs(kite.bicoAngle - bicoAtAim) > 0.4,
    'Releasing after Puxão with spin ON must resume rotating the bico freely',
  );

  const model = buildBrazilianKite({ scale: 2.2 });
  model.setWingFlex(0.85);
  const posAttr = model.silkMesh.geometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    assert.ok(Number.isFinite(posAttr.getX(i)));
    assert.ok(Number.isFinite(posAttr.getZ(i)));
  }
  model.dispose();
});

test('RMB 2nd click stops spin and smoothly returns kite to normal upright position', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);

  // Spin up into a large tilted angle (~1.8 rad)
  for (let i = 0; i < 24; i++) {
    stepKitePhysics(
      kite,
      player,
      { ...releasedInput(), isSpinning: true },
      i * 0.03,
      0.03,
      () => 0,
    );
  }

  const angleBeforeStop = kite.bicoAngle;
  assert.ok(
    Math.abs(angleBeforeStop) > 1.0,
    `Expected kite rotated away from upright before stopping, got ${angleBeforeStop}`,
  );

  // First tick after stopping spin: must NOT snap/teleport instantaneously
  stepKitePhysics(kite, player, { ...releasedInput(), isSpinning: false }, 0.75, 0.03, () => 0);
  const firstTickDelta = Math.abs(kite.bicoAngle - angleBeforeStop);
  assert.equal(kite.isSpinning, false);
  assert.equal(kite.desbiqueActive, true);
  assert.ok(
    firstTickDelta < 0.25,
    `Expected smooth gradual return (no snap on tick 1), delta=${firstTickDelta}`,
  );

  // After ~1.95 seconds (65 ticks * 0.03s), kite converges smoothly back upright while keeping Desbique slack
  for (let i = 1; i <= 65; i++) {
    stepKitePhysics(
      kite,
      player,
      { ...releasedInput(), isSpinning: false },
      0.75 + i * 0.03,
      0.03,
      () => 0,
    );
  }
  assert.ok(
    Math.abs(kite.bicoAngle) < 0.2,
    `Expected smooth return near upright (<0.2 rad), got ${kite.bicoAngle}`,
  );
  assert.ok(
    Math.abs(kite.bicoAngVel) < 0.2,
    `Expected angular velocity settled near 0 (<0.2 rad/s), got ${kite.bicoAngVel}`,
  );
  assert.ok(kite.desbiqueSlack > 0.45, 'Desbique slack must stay active after stopping spin');
});

test('collect (R) requires kite close and launch (E) relaunches cleanly', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);

  assert.equal(canCollectKite(kite, player), false);
  assert.equal(collectKite(kite, player), false);

  kite.lineLength = 7.5;
  assert.equal(canCollectKite(kite, player), true);
  assert.equal(collectKite(kite, player), true);
  assert.equal(kite.mode, 'stowed');

  assert.equal(launchKite(kite, player), true);
  assert.equal(kite.mode, 'flying');
  assert.ok(kite.vy > 3.0);
});

test('rabiola has long white central line and individual black plastic ribbons responding to wind, desbique, and puxao', () => {
  const rabiola = new KiteRabiola();
  assert.ok(
    rabiola.spineCount >= 41 && rabiola.spineCount <= 61,
    `Expected 40-60 cord segments (41..61 nodes), got ${rabiola.spineCount}`,
  );
  assert.ok(rabiola.ribbonCount >= 36, `Expected dozens of ribbons >= 36, got ${rabiola.ribbonCount}`);
  const totalSpineLength = (rabiola.spineCount - 1) * rabiola.segLen;
  assert.ok(totalSpineLength > 8.5, `Expected long rabiola > 8.5m, got ${totalSpineLength}`);

  const anchor = new THREE.Vector3(0, 10, -8);
  rabiola.resetAt(anchor, new THREE.Vector3(0, -0.2, -1));

  for (let i = 0; i < 30; i++) {
    rabiola.update(
      anchor,
      {
        windX: 1.5,
        windY: 0.4,
        windZ: -9.5,
        kiteVx: 0.4,
        kiteVy: 0.2,
        kiteVz: -0.5,
        desbiquePulse: i < 8 ? 1 : 0.15,
        isPulling: i >= 15,
        desbiqueActive: i < 15,
      },
      i * 0.03,
      0.03,
      () => 0,
    );
  }

  const spineAttr = (rabiola.group.children[0] as THREE.Line).geometry.attributes.position;
  assert.ok(Math.abs(spineAttr.getX(0) - anchor.x) < 1e-4);
  assert.ok(Math.abs(spineAttr.getY(0) - anchor.y) < 1e-4);
  assert.ok(Math.abs(spineAttr.getZ(0) - anchor.z) < 1e-4);

  const tailY = spineAttr.getY(rabiola.spineCount - 1);
  assert.ok(Number.isFinite(tailY) && tailY >= 0.05);

  rabiola.dispose();
});

test('maxLineLength is strictly 1000m in meters and Scroll Up stops cleanly at 1000.0m cap', () => {
  assert.equal(KITE_PHYSICS_CONSTANTS.maxLineLength, 1000.0);

  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);

  for (let i = 0; i < 1200; i++) {
    stepKitePhysics(
      kite,
      player,
      {
        isPulling: false,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 3.0,
      },
      i * 0.04,
      0.04,
      () => 0,
    );
  }

  assert.equal(kite.targetLineLength, 1000.0);
  assert.ok(kite.lineLength >= 995.0 && kite.lineLength <= 1000.0 + 1e-6);
});

test('global wind across the entire map blows from Favela toward Bairro (+Z)', () => {
  // 1. Player standing in Favela launching kite -> wind carries kite toward Bairro (+Z)
  const favelaPlayer = createInitialPlayerState();
  favelaPlayer.x = 2.0;
  favelaPlayer.y = 26.0;
  favelaPlayer.z = -240.0;
  favelaPlayer.yaw = Math.PI; // Facing Bairro (+Z)
  const favelaKite = createInitialKiteState(favelaPlayer);
  favelaKite.mode = 'stowed';
  launchKite(favelaKite, favelaPlayer);

  for (let i = 0; i < 120; i++) {
    stepKitePhysics(favelaKite, favelaPlayer, releasedInput(), i * 0.03, 0.03, () => 26.0);
  }
  assert.ok(favelaKite.windZ > 3.0, `Expected Favela windZ > 3.0 toward Bairro, got ${favelaKite.windZ}`);
  assert.ok(
    favelaKite.z > favelaPlayer.z + 4.0,
    `Expected Favela kite to blow toward Bairro (+Z), got kite.z=${favelaKite.z} vs player.z=${favelaPlayer.z}`,
  );

  // 2. Player standing in Bairro -> same global Favela->Bairro wind (+Z)
  const bairroPlayer = createInitialPlayerState();
  const bairroKite = createInitialKiteState(bairroPlayer);
  for (let i = 0; i < 240; i++) {
    stepKitePhysics(bairroKite, bairroPlayer, releasedInput(), i * 0.03, 0.03, () => 0);
  }
  assert.ok(bairroKite.windZ > 3.0, `Expected Bairro windZ > 3.0 toward +Z, got ${bairroKite.windZ}`);
  assert.ok(
    bairroKite.z > bairroPlayer.z + 3.0,
    `Expected Bairro kite to settle downwind (+Z), got kite.z=${bairroKite.z} vs player.z=${bairroPlayer.z}`,
  );

  // 3. All 18 bots (Bairro, Favela, Lajes) fly downwind toward Bairro (+Z)
  const bots = createInitialBotSims();
  for (const b of bots) {
    assert.ok(
      b.kite.z > b.player.z,
      `Bot ${b.name} (${b.region}) should fly downwind toward Bairro (+Z), got kite.z=${b.kite.z}, player.z=${b.player.z}`,
    );
  }
});

import { computeReelAudioParams } from './audio';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import { KitePhysicalLine } from './kiteLine';

test('silk shader flight visuals update safely on all kite models and rabiola ribbons match reference slender/longer fitinhas + LOD', () => {
  for (const modelId of ['tradicional', 'peixinho', 'raia', 'flechinha'] as const) {
    const model = buildBrazilianKite({
      scale: 2.2,
      customization: createDefaultCustomizationForModel(modelId),
    });
    assert.equal(typeof model.updateFlightVisuals, 'function');
    model.updateFlightVisuals?.({
      elapsedTime: 1.5,
      windSpeed: 9.2,
      airSpeed: 10.4,
      tension: 0.72,
      sunDir: { x: 0.4, y: 0.8, z: 0.4 },
    });
    model.dispose();
  }

  const rabiola = new KiteRabiola();
  const ribbonsField = (rabiola as unknown as { ribbons: Array<{ length: number; width: number }> }).ribbons;
  const ribbonGeo = (rabiola as unknown as { ribbonGeo: THREE.BufferGeometry | null }).ribbonGeo;
  assert.ok(ribbonsField.length >= 36);
  assert.ok(ribbonGeo && ribbonGeo.getAttribute('aSideOffset'), 'Expected aSideOffset LOD attribute on rabiola ribbons');
  for (const rb of ribbonsField) {
    assert.ok(rb.length >= 0.48 && rb.length <= 0.82, `Expected balanced longer ribbon 0.48..0.82m, got ${rb.length}`);
    assert.ok(rb.width >= 0.020 && rb.width <= 0.032, `Expected visible fuller ribbon 0.020..0.032m, got ${rb.width}`);
  }
  rabiola.dispose();

  const line = new KitePhysicalLine();
  assert.ok(
    line.material.uniforms.uNearAlpha.value >= 0.36 && line.material.uniforms.uNearAlpha.value <= 0.60,
    `Expected fine subtle near alpha 0.36..0.60, got ${line.material.uniforms.uNearAlpha.value}`,
  );
  assert.ok(line.material.uniforms.uFarAlpha.value >= 0.20, `Expected distance LOD far alpha >= 0.20, got ${line.material.uniforms.uFarAlpha.value}`);
  line.dispose();
});

test('faster reel rate reels in quickly yet smoothly, and catraca reel audio clicks cleanly with zero continuous motor noise', () => {
  assert.ok(KITE_PHYSICS_CONSTANTS.reelRateMetersPerSec >= 12.0 && KITE_PHYSICS_CONSTANTS.reelRateMetersPerSec < 15.6);
  assert.ok(KITE_PHYSICS_CONSTANTS.reelStepMeters >= 1.4 && KITE_PHYSICS_CONSTANTS.reelStepMeters < 1.78);
  assert.equal(KITE_PHYSICS_CONSTANTS.letOutRateMetersPerSec, 15.0);

  const idle = computeReelAudioParams(0, false);
  assert.equal(idle.active, false);
  assert.equal(idle.noiseGain, 0);
  assert.equal(idle.clickGain, 0);
  assert.equal(idle.clickRateHz, 0);

  const slowReel = computeReelAudioParams(6.0, false);
  const fastReel = computeReelAudioParams(22.0, false);
  assert.equal(slowReel.active, true);
  assert.equal(fastReel.active, true);
  assert.equal(slowReel.noiseGain, 0);
  assert.equal(fastReel.noiseGain, 0);
  assert.ok(slowReel.frictionFreqHz >= 2400);
  assert.ok(slowReel.clickRateHz >= 18.0);
  assert.ok(fastReel.clickRateHz > slowReel.clickRateHz);
  assert.ok(fastReel.frictionFreqHz > slowReel.frictionFreqHz);

  const retract = computeReelAudioParams(0, true);
  assert.equal(retract.active, true);
  assert.equal(retract.noiseGain, 0);
  assert.ok(retract.clickRateHz >= 18.0);
});

test('flying kite keeps front/belly facing tension point (no sideways twist) and bico tracks pull/tenteio for player & bots', () => {
  const cases: Array<{
    name: string;
    bicoAngle: number;
    isPulling: boolean;
    playerAeroRealism: boolean;
    maxFaceAngleDeg: number;
    expectUpright?: boolean;
  }> = [
    { name: 'player_pull_up', bicoAngle: 0, isPulling: true, playerAeroRealism: true, maxFaceAngleDeg: 30 },
    { name: 'player_pull_right', bicoAngle: 0.85, isPulling: true, playerAeroRealism: true, maxFaceAngleDeg: 30 },
    { name: 'player_pull_left', bicoAngle: -0.85, isPulling: true, playerAeroRealism: true, maxFaceAngleDeg: 30 },
    { name: 'player_pull_diag_down', bicoAngle: 2.2, isPulling: true, playerAeroRealism: true, maxFaceAngleDeg: 32 },
    { name: 'player_tenteio_idle', bicoAngle: 0, isPulling: false, playerAeroRealism: true, maxFaceAngleDeg: 25, expectUpright: true },
    { name: 'bot_pull_right', bicoAngle: 0.85, isPulling: true, playerAeroRealism: false, maxFaceAngleDeg: 30 },
    { name: 'bot_pull_left', bicoAngle: -0.85, isPulling: true, playerAeroRealism: false, maxFaceAngleDeg: 30 },
    { name: 'bot_idle', bicoAngle: 0, isPulling: false, playerAeroRealism: false, maxFaceAngleDeg: 25, expectUpright: true },
  ];

  for (const c of cases) {
    const player = createInitialPlayerState();
    const kite = createInitialKiteState(player);
    kite.bicoAngle = c.bicoAngle;
    kite.lockedBicoAngle = c.bicoAngle;
    kite.roll = -c.bicoAngle;
    for (let i = 0; i < 45; i++) {
      stepKitePhysics(
        kite,
        player,
        {
          isPulling: c.isPulling,
          isSpinning: false,
          reelInSteps: 0,
          letOutSteps: 0,
          playerAeroRealism: c.playerAeroRealism,
          windOverride: { windX: 1.5, windY: 0.2, windZ: -5.5 },
        },
        i * 0.03,
        0.03,
        () => 0,
      );
    }
    const hand = getPlayerHandPosition(player);
    const dx = hand.x - kite.x;
    const dy = hand.y - kite.y;
    const dz = hand.z - kite.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const fx = Math.sin(kite.yaw) * Math.cos(kite.pitch);
    const fy = -Math.sin(kite.pitch);
    const fz = Math.cos(kite.yaw) * Math.cos(kite.pitch);
    const dot = Math.max(-1, Math.min(1, (fx * dx + fy * dy + fz * dz) / len));
    const faceAngleDeg = (Math.acos(dot) * 180) / Math.PI;
    assert.ok(
      faceAngleDeg <= c.maxFaceAngleDeg,
      `${c.name}: kite belly turned too far away from line (${faceAngleDeg.toFixed(1)}° > ${c.maxFaceAngleDeg}°)`,
    );
    if (c.expectUpright) {
      assert.ok(kite.bicoDirY > 0.85, `${c.name}: idle/tenteio bico must stabilize upright (bicoDirY=${kite.bicoDirY.toFixed(2)})`);
    }
    if (c.isPulling && c.bicoAngle > 0.5) {
      assert.ok(kite.roll < -0.5, `${c.name}: pulling right must tilt bico right (roll=${kite.roll.toFixed(2)})`);
    }
    if (c.isPulling && c.bicoAngle < -0.5) {
      assert.ok(kite.roll > 0.5, `${c.name}: pulling left must tilt bico left (roll=${kite.roll.toFixed(2)})`);
    }
  }

  // Releasing pull from a sideways angle stabilizes smoothly back upright facing the line
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  kite.bicoAngle = 1.25;
  kite.lockedBicoAngle = 1.25;
  kite.roll = -1.25;
  for (let i = 0; i < 12; i++) {
    stepKitePhysics(kite, player, { ...releasedInput(), isPulling: true }, i * 0.03, 0.03, () => 0);
  }
  for (let i = 12; i < 90; i++) {
    stepKitePhysics(kite, player, { ...releasedInput(), isPulling: false }, i * 0.03, 0.03, () => 0);
  }
  assert.ok(kite.bicoDirY > 0.85, `Expected smooth upright recovery after releasing pull (bicoDirY=${kite.bicoDirY.toFixed(2)})`);
});

test('sliced/missing rabiola produces smooth wind-coupled circular instability for player & bots even while pulling, without wild self-axis spin', () => {
  const simulate = (opts: {
    remainingMeters: number;
    isPulling: boolean;
    playerAeroRealism: boolean;
    windMult?: number;
  }) => {
    const player = createInitialPlayerState();
    const kite = createInitialKiteState(player);
    launchKite(kite, player, 80);
    kite.lineLength = 42;
    kite.targetLineLength = 42;
    kite.initialRabiolaMeters = 16;
    kite.rabiolaMeters = opts.remainingMeters;
    const baseWindX = kite.windX * (opts.windMult ?? 1);
    const baseWindZ = kite.windZ * (opts.windMult ?? 1);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let maxAngVel = 0;

    const dt = 0.03;
    for (let i = 0; i < 220; i++) {
      kite.windX = baseWindX;
      kite.windZ = baseWindZ;
      stepKitePhysics(
        kite,
        player,
        {
          isPulling: opts.isPulling,
          isSpinning: false,
          reelInSteps: 0,
          letOutSteps: 0,
          modelId: 'tradicional',
          playerAeroRealism: opts.playerAeroRealism,
        },
        i * dt,
        dt,
        () => 0,
      );
      if (i >= 40) {
        minX = Math.min(minX, kite.x);
        maxX = Math.max(maxX, kite.x);
        minY = Math.min(minY, kite.y);
        maxY = Math.max(maxY, kite.y);
        maxAngVel = Math.max(maxAngVel, Math.abs(kite.bicoAngVel));
      }
    }
    return {
      spanX: maxX - minX,
      spanY: maxY - minY,
      maxAngVel,
    };
  };

  for (const isPlayer of [true, false]) {
    const intactPull = simulate({ remainingMeters: 16, isPulling: true, playerAeroRealism: isPlayer });
    const cut70Pull = simulate({ remainingMeters: 4.8, isPulling: true, playerAeroRealism: isPlayer });
    const cut100Pull = simulate({ remainingMeters: 0, isPulling: true, playerAeroRealism: isPlayer });
    const cut100Idle = simulate({ remainingMeters: 0, isPulling: false, playerAeroRealism: isPlayer });
    const cut100WeakWind = simulate({
      remainingMeters: 0,
      isPulling: false,
      playerAeroRealism: isPlayer,
      windMult: 0.45,
    });

    assert.ok(
      cut70Pull.spanX > intactPull.spanX + 0.25 || cut70Pull.spanY > intactPull.spanY + 0.25,
      `[${isPlayer ? 'player' : 'bot'}] 70% cut must stay noticeably unstable while pulling (cut70=${cut70Pull.spanX.toFixed(2)}x${cut70Pull.spanY.toFixed(2)}, intact=${intactPull.spanX.toFixed(2)}x${intactPull.spanY.toFixed(2)})`,
    );
    assert.ok(
      cut100Pull.maxAngVel > cut70Pull.maxAngVel,
      `[${isPlayer ? 'player' : 'bot'}] 100% cut must lose more balance than 70% cut`,
    );
    assert.ok(
      cut100Idle.maxAngVel <= 3.15,
      `[${isPlayer ? 'player' : 'bot'}] self-axis angular velocity must stay bounded (got ${cut100Idle.maxAngVel.toFixed(2)})`,
    );
    assert.ok(
      cut100Idle.spanX > cut100WeakWind.spanX * 0.9 || cut100Idle.spanY > cut100WeakWind.spanY * 0.9,
      `[${isPlayer ? 'player' : 'bot'}] wind must drive circular instability`,
    );
  }
});

