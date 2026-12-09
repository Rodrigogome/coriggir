import assert from 'node:assert/strict';
import test from 'node:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import {
  computeCarAudioParams,
  computeKitePullAudioParams,
  createInitialCarGearboxState,
  ENGINE_AUDIO_URL,
  stepCarGearbox,
} from './audio.ts';
import {
  buildAstraCarMesh,
  buildGolG2CarMesh,
  CAR_SEAT_COUNT,
  CAR_SEATS,
  carLocalToWorld,
  clampThirdPersonCameraOutsideCar,
  computeGtaCarWindowHeadOffset,
  DEFAULT_PLAYER_CAR_COLOR,
  findSafeCarSpawnPose,
  getCarSeatSpec,
  isCarSpawnSpotClear,
  PLAYER_CAR_COLOR_OPTIONS,
  PlayerCarVisual,
  stepPlayerCarPhysics,
} from './trafficCars.ts';
import { PLAYER_CAR_SPAWN } from './worldExpansionLayout.ts';
import {
  buildCollidersFromWorldMap,
  buildDefaultWorldMap,
  setActiveWorldMap,
  surfaceHeightAt,
} from './worldLayout.ts';

test('4-seat VW Gol G2 layout has 4 functional seats with driver-only driving control and clean local/world transforms', () => {
  assert.equal(CAR_SEAT_COUNT, 4);
  assert.equal(CAR_SEATS.length, 4);

  const driver = getCarSeatSpec(0);
  const frontPass = getCarSeatSpec(1);
  const rearLeft = getCarSeatSpec(2);
  const rearRight = getCarSeatSpec(3);

  assert.equal(driver.isDriver, true);
  assert.equal(driver.side, 'left');
  assert.equal(frontPass.isDriver, false);
  assert.equal(frontPass.side, 'right');
  assert.equal(rearLeft.isDriver, false);
  assert.equal(rearLeft.side, 'left');
  assert.equal(rearRight.isDriver, false);
  assert.equal(rearRight.side, 'right');

  // Symmetric lateral offsets & rear seats behind front seats
  assert.equal(Math.abs(driver.localX + frontPass.localX) < 1e-6, true);
  assert.equal(Math.abs(rearLeft.localX + rearRight.localX) < 1e-6, true);
  assert.ok(driver.localZ > rearLeft.localZ);

  // Wrap-around works cleanly for cycling seats
  assert.equal(getCarSeatSpec(4).id, 0);
  assert.equal(getCarSeatSpec(-1).id, 3);

  // Local-to-world at yaw = 0 puts front (+Z) toward -Z in world space
  const car = { x: 10, y: 2, z: 20, yaw: 0 };
  const frontCenter = carLocalToWorld(car, 0, 1.0, 2.0);
  assert.ok(Math.abs(frontCenter.x - 10) < 1e-5);
  assert.ok(Math.abs(frontCenter.y - 3) < 1e-5);
  assert.ok(Math.abs(frontCenter.z - 18) < 1e-5);
});

test('GTA 5 window head movement leans out toward the player door window and flips cleanly for right seats', () => {
  const driverLeft = getCarSeatSpec(0);
  const passRight = getCarSeatSpec(1);

  // Driver looking straight ahead: zero outward lean
  const driverCenter = computeGtaCarWindowHeadOffset(driverLeft, 0, 0);
  assert.equal(driverCenter.outwardFactor, 0);
  assert.ok(Math.abs(driverCenter.localX) < 0.05);

  // Driver looking out LEFT window (+PI/2): leans outward toward +X window edge
  const driverOutLeft = computeGtaCarWindowHeadOffset(driverLeft, Math.PI * 0.5, 0);
  assert.ok(driverOutLeft.outwardFactor > 0.85);
  assert.ok(driverOutLeft.localX > 0.25);
  assert.ok(driverLeft.localX + driverOutLeft.localX <= 0.805);

  // Passenger on RIGHT side looking out RIGHT window (-PI/2): mirrors outward toward -X
  const passOutRight = computeGtaCarWindowHeadOffset(passRight, -Math.PI * 0.5, 0);
  assert.ok(passOutRight.outwardFactor > 0.85);
  assert.ok(passOutRight.localX < -0.25);
  assert.ok(passRight.localX + passOutRight.localX >= -0.805);

  // Passenger looking LEFT (toward driver): gentle inward lean, never out driver's window
  const passInward = computeGtaCarWindowHeadOffset(passRight, Math.PI * 0.5, 0);
  assert.equal(passInward.outwardFactor, 0);
  assert.ok(passInward.localX > 0 && passInward.localX < 0.25);

  // Extreme pitch up/down while leaning out stays strictly clamped below roof cantrail and above sill
  const extremeUp = computeGtaCarWindowHeadOffset(driverLeft, Math.PI * 0.5, 1.25);
  const extremeDown = computeGtaCarWindowHeadOffset(driverLeft, Math.PI * 0.5, -1.2);
  assert.ok(driverLeft.eyeY + extremeUp.localY <= 1.26);
  assert.ok(driverLeft.eyeY + extremeDown.localY >= 0.98);
});

test('3rd-person car camera shell clamp pushes interior points outside body while preserving clear exterior orbit', () => {
  const car = { x: 0, y: 2, z: 300, yaw: 0 };

  // Point accidentally inside cabin gets pushed outside shell bounds
  const inside = clampThirdPersonCameraOutsideCar(car, 0.1, 2.9, 300.0);
  const distFromCarY = inside.y - car.y;
  const distFromCarX = Math.abs(inside.x - car.x);
  const distFromCarZ = Math.abs(inside.z - car.z);
  assert.ok(
    distFromCarY >= 1.62 || distFromCarX >= 1.06 || distFromCarZ >= 2.26,
    `Expected camera pushed outside car shell, got (${inside.x}, ${inside.y}, ${inside.z})`,
  );

  // Clear exterior chase point behind car stays untouched
  const clear = clampThirdPersonCameraOutsideCar(car, 0.0, 4.2, 305.5);
  assert.equal(clear.x, 0.0);
  assert.equal(clear.y, 4.2);
  assert.equal(clear.z, 305.5);
});

test('VW Gol G2 composite mesh has 8 factory colors, updates body paint only, and neighborhood spawner guarantees clear spawn pose', () => {
  assert.ok(PLAYER_CAR_COLOR_OPTIONS.some((c) => c.hex === DEFAULT_PLAYER_CAR_COLOR));
  const colorIds = new Set(PLAYER_CAR_COLOR_OPTIONS.map((c) => c.id));
  for (const requiredId of ['branco', 'preto', 'prata', 'cinza', 'vermelho', 'azul', 'amarelo', 'verde']) {
    assert.equal(colorIds.has(requiredId), true, `Missing required color ${requiredId}`);
  }

  const mesh = buildGolG2CarMesh(DEFAULT_PLAYER_CAR_COLOR);
  assert.equal(mesh.wheelSteerPivots.length, 4);
  assert.equal(mesh.wheelSpinPivots.length, 4);
  assert.equal(typeof buildAstraCarMesh, 'function');

  // Verify Gol G2 structural bounds (pillars/roof/hood connect cleanly with no protruding A/C-pillars; includes side mirrors)
  const box = new THREE.Box3().setFromObject(mesh.group);
  assert.ok(box.min.y >= -0.05 && box.max.y <= 1.56, `Unexpected Gol G2 height bounds: ${box.min.y}..${box.max.y}`);
  assert.ok(box.min.x >= -1.02 && box.max.x <= 1.02, `Unexpected Gol G2 width bounds: ${box.min.x}..${box.max.x}`);
  assert.ok(box.min.z >= -2.18 && box.max.z <= 2.18, `Unexpected Gol G2 length bounds: ${box.min.z}..${box.max.z}`);

  const visual = new PlayerCarVisual(DEFAULT_PLAYER_CAR_COLOR);
  assert.equal(visual.getBodyColor(), DEFAULT_PLAYER_CAR_COLOR);
  visual.setBodyColor('#b91c1c');
  assert.equal(visual.getBodyColor(), '#b91c1c');
  visual.dispose();

  setActiveWorldMap(null);
  const doc = buildDefaultWorldMap();
  const colliders = buildCollidersFromWorldMap(doc);

  // If player stands directly on the spawn bay center + a traffic car blocks right next to it,
  // findSafeCarSpawnPose must pick a nearby unobstructed spot clear of obstacles and player.
  const fakeTraffic = [{ x: PLAYER_CAR_SPAWN.x + 2.8, z: PLAYER_CAR_SPAWN.z }];
  const safePose = findSafeCarSpawnPose(
    PLAYER_CAR_SPAWN,
    surfaceHeightAt,
    colliders.boxColliders,
    colliders.cylinderColliders,
    fakeTraffic,
    PLAYER_CAR_SPAWN.x,
    PLAYER_CAR_SPAWN.z,
  );
  assert.equal(
    isCarSpawnSpotClear(
      safePose.x,
      safePose.z,
      safePose.y,
      colliders.boxColliders,
      colliders.cylinderColliders,
      fakeTraffic,
      PLAYER_CAR_SPAWN.x,
      PLAYER_CAR_SPAWN.z,
      2.4,
    ),
    true,
  );
});

test('multi-gear automotive gearbox and audio respond realistically to speed, throttle, shifts, brakes, and interior perspective', () => {
  const gb = createInitialCarGearboxState();
  assert.equal(gb.gear, 0);

  // Accelerate progressively through gears 1 -> 2 -> 4
  stepCarGearbox(gb, 2.0, 1.0, 0.05, true);
  assert.equal(gb.gear, 1);
  const rpm1 = gb.rpm;

  for (let i = 0; i < 12; i++) {
    stepCarGearbox(gb, 8.2, 1.0, 0.05, true);
  }
  assert.ok(gb.gear >= 2, `Expected upshift to 2nd gear at 8.2 m/s, got gear ${gb.gear}`);
  assert.ok(rpm1 > 800);

  // Verify sharp RPM drop on upshift (1 -> 2)
  const shiftProbe = createInitialCarGearboxState();
  shiftProbe.gear = 1;
  shiftProbe.rpm = 5400;
  stepCarGearbox(shiftProbe, 7.2, 1.0, 0.02, true);
  assert.equal(shiftProbe.gear, 2);
  assert.ok(shiftProbe.rpm < 3900, `Expected sharp RPM drop on upshift, got ${shiftProbe.rpm}`);
  assert.ok(shiftProbe.shiftDipTimer > 0.1);

  for (let i = 0; i < 12; i++) {
    stepCarGearbox(gb, 19.5, 1.0, 0.05, true);
  }
  assert.ok(gb.gear >= 4, `Expected high gear at 19.5 m/s, got gear ${gb.gear}`);

  // Slow down with throttle off -> downshifts cleanly
  for (let i = 0; i < 14; i++) {
    stepCarGearbox(gb, 4.5, 0, 0.05, true);
  }
  assert.ok(gb.gear <= 2, `Expected downshift at 4.5 m/s, got gear ${gb.gear}`);

  // Step car physics during upshift torque cut reduces speed briefly
  const carState = { x: 0, y: 0, z: 0, yaw: 0, speed: 7.0, steerAngle: 0, wheelSpin: 0 };
  stepPlayerCarPhysics(
    carState,
    { throttle: 1, steer: 0, brake: false },
    0.04,
    () => 0,
    [],
    [],
    { gear: 2, shiftDipTimer: 0.12 },
  );
  assert.ok(carState.speed < 7.0, 'Expected momentary torque cut deceleration during gear shift');

  // Reverse gear, braking friction, transmission whine & interior vs exterior acoustics
  const revAudio = computeCarAudioParams({
    playerInCar: true,
    playerCarSpeedMps: -4.2,
    playerCarThrottle: -0.9,
    nearestTrafficDistM: Infinity,
    nearestTrafficSpeedMps: 0,
    gear: -1,
    rpm: 2800,
    inFirstPerson: true,
    isBraking: false,
  });
  const extAudio = computeCarAudioParams({
    playerInCar: true,
    playerCarSpeedMps: 14.0,
    playerCarThrottle: 0.85,
    nearestTrafficDistM: Infinity,
    nearestTrafficSpeedMps: 0,
    gear: 3,
    rpm: 4100,
    inFirstPerson: false,
    isBraking: true,
  });

  assert.equal(revAudio.active, true);
  assert.equal(revAudio.interiorMuffle, true);
  assert.ok(revAudio.transmissionGain > 0);
  assert.equal(revAudio.brakeGain, 0);
  assert.equal(extAudio.interiorMuffle, false);
  assert.ok(extAudio.filterFreqHz > revAudio.filterFreqHz);
  assert.ok(extAudio.wavFilterFreqHz > revAudio.wavFilterFreqHz);
  assert.ok(extAudio.wavPlaybackRate > revAudio.wavPlaybackRate);
  assert.ok(extAudio.wavGain > 0);
  assert.ok(extAudio.tireNoiseGain > 0.01);
  assert.ok(extAudio.brakeGain > 0.01);

  const wavAssetPath = path.resolve(process.cwd(), 'public', ENGINE_AUDIO_URL.replace(/^\//, ''));
  assert.equal(fs.existsSync(wavAssetPath), true, `Expected engine WAV file at ${wavAssetPath}`);
});

test('kite pull and tenteio noise is completely muted across idle, puxão, and desbique states', () => {
  const idle = computeKitePullAudioParams({
    active: true,
    pulling: false,
    tension: 0.25,
    kiteSpeedMps: 1.0,
    tenteioIntensity: 0.02,
  });
  const puxaoHard = computeKitePullAudioParams({
    active: true,
    pulling: true,
    tension: 0.92,
    kiteSpeedMps: 13.5,
    tensionRate: 2.8,
  });
  const tenteio = computeKitePullAudioParams({
    active: true,
    pulling: false,
    tension: 0.48,
    kiteSpeedMps: 5.8,
    tenteioIntensity: 0.72,
    desbiqueActive: true,
  });
  for (const state of [idle, puxaoHard, tenteio]) {
    assert.equal(state.active, false);
    assert.equal(state.mode, 'idle');
    assert.equal(state.gain, 0);
    assert.equal(state.tenteioGain, 0);
  }
});
