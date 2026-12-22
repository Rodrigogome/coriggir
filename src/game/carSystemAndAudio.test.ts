import assert from 'node:assert/strict';
import test from 'node:test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as THREE from 'three';
import {
  computeCarAudioParams,
  computeKiteAudioDistanceGain,
  computeKitePullAudioParams,
  computeKiteSpatialVoiceParams,
  createInitialCarGearboxState,
  DEFAULT_KITE_AUDIO_ATTENUATION,
  ENGINE_AUDIO_URL,
  KiteInputAudioTracker,
  PIPA_DESBIQUE_AUDIO_URL,
  PIPA_PUXAO_AUDIO_URL,
  ProceduralAudio,
  RAIA_AUDIO_URL,
  resolveKiteActionAudioUrl,
  resolveKiteAudioCategory,
  selectAudibleKiteAudioVoices,
  stepCarGearbox,
} from './audio.ts';
import {
  computeLobbyMusicVolume,
  LOBBY_MUSIC_URL,
  LobbyMusicController,
  shouldPlayLobbyMusic,
} from './lobbyMusic.ts';
import { createDefaultGameSettings } from './gameSettings.ts';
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

function createMockAudioRuntime() {
  interface MockSourceRecord {
    buffer: unknown;
    loop: boolean;
    started: boolean;
    stopped: boolean;
    stopAtTime: number | null;
    startArgs: number[];
  }
  const createdSources: MockSourceRecord[] = [];
  let nowSec = 10.0;

  const makeAudioParam = (init = 0) => ({
    value: init,
    lastTarget: init,
    setValueAtTime(v: number) {
      this.value = v;
      this.lastTarget = v;
    },
    linearRampToValueAtTime(v: number) {
      this.lastTarget = v;
    },
    exponentialRampToValueAtTime(v: number) {
      this.lastTarget = v;
    },
    setTargetAtTime(v: number) {
      this.lastTarget = v;
    },
    cancelScheduledValues() {},
  });

  const makeAudioBuffer = (durationSec: number, label: string) => ({
    duration: durationSec,
    length: Math.round(durationSec * 44100),
    sampleRate: 44100,
    numberOfChannels: 2,
    label,
    getChannelData: () => new Float32Array(Math.round(durationSec * 44100)),
  });

  const mockCtx = {
    state: 'running',
    sampleRate: 44100,
    get currentTime() {
      return nowSec;
    },
    destination: {},
    createBuffer: (ch: number, length: number, sr: number) => ({
      duration: length / sr,
      length,
      sampleRate: sr,
      numberOfChannels: ch,
      getChannelData: () => new Float32Array(length),
    }),
    createGain: () => ({
      gain: makeAudioParam(0),
      connect() {},
      disconnect() {},
    }),
    createBiquadFilter: () => ({
      type: 'lowpass',
      frequency: makeAudioParam(1000),
      Q: makeAudioParam(1),
      connect() {},
      disconnect() {},
    }),
    createStereoPanner: () => ({
      pan: makeAudioParam(0),
      connect() {},
      disconnect() {},
    }),
    createBufferSource: () => {
      const rec: MockSourceRecord = {
        buffer: null,
        loop: false,
        started: false,
        stopped: false,
        stopAtTime: null,
        startArgs: [],
      };
      createdSources.push(rec);
      const node = {
        get buffer() {
          return rec.buffer;
        },
        set buffer(b: unknown) {
          rec.buffer = b;
        },
        get loop() {
          return rec.loop;
        },
        set loop(v: boolean) {
          rec.loop = v;
        },
        playbackRate: makeAudioParam(1),
        onended: null as null | (() => void),
        connect() {},
        disconnect() {},
        start(...args: number[]) {
          rec.started = true;
          rec.startArgs = args;
        },
        stop(when?: number) {
          rec.stopped = true;
          rec.stopAtTime = when ?? nowSec;
        },
      };
      return node;
    },
    close: async () => {},
  };

  const audio = new ProceduralAudio();
  const internal = audio as unknown as {
    ctx: unknown;
    sfxMasterGain: unknown;
    ambienceActive: boolean;
    kiteWavBuffers: Record<string, unknown>;
    kiteRaiaRawBuffer: unknown;
    kiteVoices: Array<{ gain: { gain: { lastTarget?: number } } | null; activeId: string | null; src: unknown }>;
    kiteDesbiqueVoices: Map<string, unknown>;
  };

  const bufDesbique = makeAudioBuffer(0.441, 'pipa_tenteio');
  const bufPuxao = makeAudioBuffer(4.4, 'pipa_puxao');
  const bufRaia = makeAudioBuffer(2.46, 'raia_puxao');

  internal.ctx = mockCtx;
  internal.sfxMasterGain = mockCtx.createGain();
  internal.ambienceActive = true;
  internal.kiteWavBuffers = {
    pipa_desbique: bufDesbique,
    pipa_puxao: bufPuxao,
    raia: bufRaia,
  };
  internal.kiteRaiaRawBuffer = bufRaia;

  return {
    audio,
    internal,
    createdSources,
    bufDesbique,
    bufPuxao,
    bufRaia,
    advanceTime: (sec: number) => {
      nowSec += sec;
    },
  };
}

test('1. Lobby music auto-plays in lobby, loops, never restarts in lobby modals, fades out for map, and resumes on return', async () => {
  const lobbyAsset = path.resolve(process.cwd(), 'public', LOBBY_MUSIC_URL.replace(/^\//, ''));
  assert.equal(fs.existsSync(lobbyAsset), true, `Missing ${lobbyAsset}`);

  const settings = createDefaultGameSettings();
  assert.equal(shouldPlayLobbyMusic('lobby', settings), true);
  assert.equal(shouldPlayLobbyMusic('title', settings), true);
  assert.equal(shouldPlayLobbyMusic('map_loading', settings), false);
  assert.equal(shouldPlayLobbyMusic('playing', settings), false);
  assert.equal(shouldPlayLobbyMusic('paused', settings), false);
  assert.ok(computeLobbyMusicVolume(settings) > 0);
  assert.equal(shouldPlayLobbyMusic('lobby', { ...settings, musicEnabled: false }), false);
  assert.equal(shouldPlayLobbyMusic('lobby', { ...settings, muted: true }), false);

  const g = globalThis as unknown as Record<string, unknown>;
  const prevWindow = g.window;
  const prevAudio = g.Audio;
  const prevFetch = g.fetch;
  let playCalls = 0;
  let pauseCalls = 0;
  let rafIdCounter = 0;
  const rafQueue = new Map<number, (now: number) => void>();
  const createdAudios: MockAudioElement[] = [];

  class MockAudioElement {
    public src: string;
    public loop = false;
    public preload = 'auto';
    public volume = 0;
    public muted = false;
    public paused = true;
    public currentTime = 0;
    public error: null = null;
    constructor(src: string) {
      this.src = src;
      createdAudios.push(this);
    }
    addEventListener() {}
    removeAttribute() {}
    load() {}
    play() {
      playCalls++;
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      pauseCalls++;
      this.paused = true;
    }
  }

  g.window = {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    requestAnimationFrame: (cb: (now: number) => void) => {
      const id = ++rafIdCounter;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      rafQueue.delete(id);
    },
  };
  g.Audio = MockAudioElement;
  g.fetch = async () => ({ ok: true, status: 200 });

  const flushRafToCompletion = () => {
    const callbacks = Array.from(rafQueue.entries());
    rafQueue.clear();
    const farFutureMs = performance.now() + 2000;
    for (const [, cb] of callbacks) {
      cb(farFutureMs);
    }
  };

  const ctrl = new LobbyMusicController();
  try {
    ctrl.sync('lobby', settings);
    await Promise.resolve();
    await Promise.resolve();
    const audioEl = createdAudios[0];
    assert.ok(audioEl, 'Expected Audio element created for lobby music');
    assert.equal(audioEl.src, LOBBY_MUSIC_URL);
    assert.equal(audioEl.loop, true);
    assert.equal(playCalls, 1);
    assert.equal(audioEl.paused, false);
    flushRafToCompletion();
    assert.ok(audioEl.volume > 0.5);

    // Re-syncing while in lobby (e.g. opening settings / map selector) must NOT restart playback
    ctrl.sync('lobby', settings);
    ctrl.sync('lobby', { ...settings, musicVolume: 75 });
    assert.equal(playCalls, 1);

    // Entering map fades out smoothly & stops cleanly
    ctrl.sync('map_loading', settings);
    ctrl.sync('playing', settings);
    assert.equal(ctrl.isFallbackActive(), false);
    flushRafToCompletion();
    assert.equal(audioEl.volume, 0);
    assert.equal(audioEl.paused, true);
    assert.equal(pauseCalls, 1);

    // Returning to lobby resumes playback automatically from start
    ctrl.sync('lobby', settings);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(playCalls, 2);
    assert.equal(audioEl.paused, false);
    assert.equal(createdAudios.length, 1, 'Must reuse single HTMLAudioElement without duplicate tracks');
    assert.equal(ctrl.getTrackUrl(), LOBBY_MUSIC_URL);
  } finally {
    ctrl.dispose();
    g.window = prevWindow;
    g.Audio = prevAudio;
    g.fetch = prevFetch;
  }
});

test('1b. Official lobby WAV file has valid RIFF/WAVE header, uses no procedural fallback, and recovers from blocked autoplay on user gesture', async () => {
  const lobbyAsset = path.resolve(process.cwd(), 'public', LOBBY_MUSIC_URL.replace(/^\//, ''));
  const fd = fs.openSync(lobbyAsset, 'r');
  try {
    const header = Buffer.alloc(12);
    fs.readSync(fd, header, 0, 12, 0);
    assert.equal(header.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(header.subarray(8, 12).toString('ascii'), 'WAVE');
  } finally {
    fs.closeSync(fd);
  }

  const g = globalThis as unknown as Record<string, unknown>;
  const prevWindow = g.window;
  const prevAudio = g.Audio;
  let audioCtxCreated = false;
  let allowAutoplay = false;
  let rafIdCounter = 0;
  const rafQueue = new Map<number, (now: number) => void>();

  class MockAudioElement {
    public src: string;
    public loop = false;
    public preload = 'auto';
    public volume = 0;
    public muted = false;
    public paused = true;
    public currentTime = 0;
    public error: null = null;
    constructor(src: string) {
      this.src = src;
    }
    addEventListener() {}
    removeAttribute() {}
    load() {}
    play() {
      if (!allowAutoplay) {
        return Promise.reject(new Error('NotAllowedError'));
      }
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  }

  g.window = {
    AudioContext: function () {
      audioCtxCreated = true;
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    requestAnimationFrame: (cb: (now: number) => void) => {
      const id = ++rafIdCounter;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      rafQueue.delete(id);
    },
  };
  g.Audio = MockAudioElement;

  const settings = createDefaultGameSettings();
  const ctrl = new LobbyMusicController();
  try {
    ctrl.sync('lobby', settings);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(ctrl.isAwaitingGesture(), true);
    assert.equal(ctrl.isFallbackActive(), false);
    assert.equal(audioCtxCreated, false, 'Old synthesized fallback music must never initialize');

    allowAutoplay = true;
    ctrl.unlockFromGesture();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(ctrl.isAwaitingGesture(), false);
    assert.equal(ctrl.isPlaying(), true);
    assert.equal(ctrl.getTrackUrl(), LOBBY_MUSIC_URL);
  } finally {
    ctrl.dispose();
    rafQueue.clear();
    g.window = prevWindow;
    g.Audio = prevAudio;
  }
});

test('2. Desbique with pipa tradicional uses pipa_tenteio WAV on LMB clicks, never plays during passive flight, and avoids duplicates', () => {
  const desbiqueAsset = path.resolve(process.cwd(), 'public', PIPA_DESBIQUE_AUDIO_URL.replace(/^\//, ''));
  assert.equal(fs.existsSync(desbiqueAsset), true, `Missing ${desbiqueAsset}`);

  const resolved = resolveKiteActionAudioUrl('tradicional', 'desbique');
  assert.equal(resolved.category, 'pipa');
  assert.equal(resolved.trackKey, 'pipa_desbique');
  assert.equal(resolved.url, PIPA_DESBIQUE_AUDIO_URL);

  const tracker = new KiteInputAudioTracker();
  // Normal passive flight produces zero triggers
  for (let i = 0; i < 10; i++) {
    const step = tracker.step(0.016, true, false, 'hold');
    assert.equal(step.triggerDesbique, false);
    assert.equal(step.puxaoActive, false);
  }

  // Fast LMB click within a single frame fires desbique cleanly without triggering puxão
  tracker.onPressStart(true);
  tracker.onPressEnd(true);
  const tapStep = tracker.step(0.016, true, false, 'hold');
  assert.equal(tapStep.triggerDesbique, true);
  assert.equal(tapStep.puxaoActive, false);

  // Immediate duplicate check is suppressed by cooldown; after cooldown next click works
  tracker.onPressStart(true);
  tracker.onPressEnd(true);
  assert.equal(tracker.step(0.01, true, false, 'hold').triggerDesbique, false);

  const rt = createMockAudioRuntime();
  const played1 = rt.audio.playKiteDesbique('player_kite', 'tradicional', 8, 0.1);
  assert.equal(played1, true);
  assert.equal(rt.createdSources.length, 1);
  assert.equal(rt.createdSources[0].buffer, rt.bufDesbique);
  assert.equal(rt.createdSources[0].loop, false);

  // Rapid duplicate within 20ms is ignored (no overlap)
  rt.advanceTime(0.02);
  const dup = rt.audio.playKiteDesbique('player_kite', 'tradicional', 8, 0.1);
  assert.equal(dup, false);
  assert.equal(rt.createdSources.length, 1);

  // Subsequent click after cooldown stops previous source and plays cleanly without stacking
  rt.advanceTime(0.08);
  const played2 = rt.audio.playKiteDesbique('player_kite', 'tradicional', 8, 0.1);
  assert.equal(played2, true);
  assert.equal(rt.createdSources[0].stopped, true);
  assert.equal(rt.createdSources.length, 2);
});

test('3. Puxao with pipa tradicional uses pipa_pux_o WAV synced with holding LMB and stops cleanly on release', () => {
  const puxaoAsset = path.resolve(process.cwd(), 'public', PIPA_PUXAO_AUDIO_URL.replace(/^\//, ''));
  assert.equal(fs.existsSync(puxaoAsset), true, `Missing ${puxaoAsset}`);

  const resolved = resolveKiteActionAudioUrl('tradicional', 'puxao');
  assert.equal(resolved.category, 'pipa');
  assert.equal(resolved.trackKey, 'pipa_puxao');
  assert.equal(resolved.url, PIPA_PUXAO_AUDIO_URL);

  const tracker = new KiteInputAudioTracker();
  tracker.onPressStart(true);
  // First 80ms still classifies as potential click (no premature puxão)
  assert.equal(tracker.step(0.08, true, true, 'hold').puxaoActive, false);
  // Crossing hold threshold activates puxão
  const heldRes = tracker.step(0.08, true, true, 'hold');
  assert.equal(heldRes.puxaoActive, true);
  assert.equal(heldRes.triggerDesbique, false);

  // Releasing LMB after pulling stops puxão without misfiring desbique
  tracker.onPressEnd(true);
  const relRes = tracker.step(0.016, true, false, 'hold');
  assert.equal(relRes.puxaoActive, false);
  assert.equal(relRes.triggerDesbique, false);

  const rt = createMockAudioRuntime();
  rt.audio.updateSpatialKitesAudio([
    {
      id: 'player_kite',
      modelId: 'tradicional',
      distanceM: 12,
      pan: 0,
      speedMps: 14,
      windSpeedMps: 8,
      tension: 0.85,
      isPulling: true,
      action: 'puxao',
      isPlayer: true,
    },
  ]);
  assert.equal(rt.createdSources.length, 1);
  assert.equal(rt.createdSources[0].buffer, rt.bufPuxao);
  assert.equal(rt.createdSources[0].loop, true);

  // Calling again while still pulling reuses same single AudioBufferSourceNode (no uncontrolled overlap)
  rt.advanceTime(0.05);
  rt.audio.updateSpatialKitesAudio([
    {
      id: 'player_kite',
      modelId: 'tradicional',
      distanceM: 12,
      pan: 0,
      speedMps: 16,
      windSpeedMps: 8,
      tension: 0.9,
      isPulling: true,
      action: 'puxao',
      isPlayer: true,
    },
  ]);
  assert.equal(rt.createdSources.length, 1);
});

test('4 & 5. Desbique and Puxao with Raia, Peixinho, Flechinha, and Raia Veloster reuse pipa_tenteio and pipa_pux_o WAVs identically to pipa tradicional', () => {
  const desbiqueAsset = path.resolve(process.cwd(), 'public', PIPA_DESBIQUE_AUDIO_URL.replace(/^\//, ''));
  const puxaoAsset = path.resolve(process.cwd(), 'public', PIPA_PUXAO_AUDIO_URL.replace(/^\//, ''));
  assert.equal(fs.existsSync(desbiqueAsset), true, `Missing ${desbiqueAsset}`);
  assert.equal(fs.existsSync(puxaoAsset), true, `Missing ${puxaoAsset}`);

  const raiaModels = ['raia', 'peixinho', 'flechinha', 'raia_veloster'] as const;
  for (const modelId of raiaModels) {
    assert.equal(resolveKiteAudioCategory(modelId), 'pipa', `Expected ${modelId} -> pipa`);

    const desbiqueResolved = resolveKiteActionAudioUrl(modelId, 'desbique');
    assert.equal(desbiqueResolved.trackKey, 'pipa_desbique');
    assert.equal(desbiqueResolved.url, PIPA_DESBIQUE_AUDIO_URL);
    assert.notEqual(desbiqueResolved.url, RAIA_AUDIO_URL);

    const puxaoResolved = resolveKiteActionAudioUrl(modelId, 'puxao');
    assert.equal(puxaoResolved.trackKey, 'pipa_puxao');
    assert.equal(puxaoResolved.url, PIPA_PUXAO_AUDIO_URL);
    assert.notEqual(puxaoResolved.url, RAIA_AUDIO_URL);

    // Passive flight (no click / no hold) produces zero audio
    const tracker = new KiteInputAudioTracker();
    for (let i = 0; i < 6; i++) {
      const idleStep = tracker.step(0.016, true, false, 'hold');
      assert.equal(idleStep.triggerDesbique, false);
      assert.equal(idleStep.puxaoActive, false);
    }

    // LMB click triggers tenteio using pipa_tenteio buffer
    tracker.onPressStart(true);
    tracker.onPressEnd(true);
    const clickStep = tracker.step(0.016, true, false, 'hold');
    assert.equal(clickStep.triggerDesbique, true);
    assert.equal(clickStep.puxaoActive, false);

    const rtDesbique = createMockAudioRuntime();
    assert.equal(rtDesbique.audio.playKiteDesbique('player_kite', modelId, 10, 0), true);
    assert.equal(rtDesbique.createdSources.length, 1);
    assert.equal(rtDesbique.createdSources[0].buffer, rtDesbique.bufDesbique);
    assert.equal(rtDesbique.createdSources[0].loop, false);

    // Holding LMB triggers puxão using pipa_pux_o buffer and stops cleanly on release
    tracker.onPressStart(true);
    assert.equal(tracker.step(0.08, true, true, 'hold').puxaoActive, false);
    assert.equal(tracker.step(0.08, true, true, 'hold').puxaoActive, true);
    tracker.onPressEnd(true);
    assert.equal(tracker.step(0.016, true, false, 'hold').puxaoActive, false);

    const rtPuxao = createMockAudioRuntime();
    rtPuxao.audio.updateSpatialKitesAudio([
      {
        id: 'player_kite',
        modelId,
        distanceM: 10,
        pan: 0,
        speedMps: 13,
        windSpeedMps: 7,
        tension: 0.78,
        isPulling: true,
        action: 'puxao',
        isPlayer: true,
      },
    ]);
    assert.equal(rtPuxao.createdSources.length, 1);
    assert.equal(rtPuxao.createdSources[0].buffer, rtPuxao.bufPuxao);
    assert.equal(rtPuxao.createdSources[0].loop, true);
  }
});

test('6. Spatial distance volume attenuates gradually near->mid->far->inaudible, rises smoothly when approaching, and never starts passive kites', () => {
  const gNear = computeKiteAudioDistanceGain(4);
  const gMid = computeKiteAudioDistanceGain(24);
  const gFar = computeKiteAudioDistanceGain(65);
  const gVeryFar = computeKiteAudioDistanceGain(102);
  const gOut = computeKiteAudioDistanceGain(DEFAULT_KITE_AUDIO_ATTENUATION.maxDistM);
  assert.ok(gNear > 0.95);
  assert.ok(gNear > gMid && gMid > gFar && gFar > gVeryFar && gVeryFar > gOut);
  assert.ok(gVeryFar < 0.05);
  assert.equal(gOut, 0);

  // Passive flight (action: 'none') at point-blank 2m NEVER starts audio solely from proximity
  const passiveNear = computeKiteSpatialVoiceParams({
    id: 'bot-near-passive',
    modelId: 'tradicional',
    distanceM: 2,
    pan: 0,
    speedMps: 6,
    windSpeedMps: 7,
    tension: 0.35,
    isPulling: false,
    action: 'none',
    tenteioImpulse: 0.5,
  });
  assert.equal(passiveNear.gain, 0);
  assert.equal(
    selectAudibleKiteAudioVoices([
      {
        id: 'bot-near-passive',
        modelId: 'raia_veloster',
        distanceM: 2,
        pan: 0,
        speedMps: 8,
        windSpeedMps: 8,
        tension: 0.4,
        isPulling: false,
        action: 'none',
      },
    ]).length,
    0,
  );

  // Active puxão scales proportionally as distance changes (far -> mid -> near) and deduplicates same id
  const farVoice = computeKiteSpatialVoiceParams({
    id: 'bot-1',
    modelId: 'raia_veloster',
    distanceM: 70,
    pan: 0.2,
    speedMps: 10,
    windSpeedMps: 8,
    tension: 0.75,
    isPulling: true,
    action: 'puxao',
  });
  const midVoice = computeKiteSpatialVoiceParams({
    id: 'bot-1',
    modelId: 'raia_veloster',
    distanceM: 28,
    pan: 0.2,
    speedMps: 10,
    windSpeedMps: 8,
    tension: 0.75,
    isPulling: true,
    action: 'puxao',
  });
  const nearVoice = computeKiteSpatialVoiceParams({
    id: 'bot-1',
    modelId: 'raia_veloster',
    distanceM: 6,
    pan: 0.2,
    speedMps: 10,
    windSpeedMps: 8,
    tension: 0.75,
    isPulling: true,
    action: 'puxao',
  });
  assert.ok(farVoice.gain > 0 && nearVoice.gain > midVoice.gain && midVoice.gain > farVoice.gain);
  assert.ok(nearVoice.gain <= 0.32 + 1e-6, `Expected slightly reduced kite pull gain <= 0.32, got ${nearVoice.gain.toFixed(3)}`);
  const multiVoices = selectAudibleKiteAudioVoices([
    { id: 'v1', modelId: 'raia_veloster', distanceM: 5, pan: -0.3, speedMps: 14, windSpeedMps: 10, tension: 0.9, isPulling: true, action: 'puxao' },
    { id: 'v2', modelId: 'tradicional', distanceM: 6, pan: 0.3, speedMps: 14, windSpeedMps: 10, tension: 0.9, isPulling: true, action: 'puxao' },
    { id: 'v3', modelId: 'peixinho', distanceM: 7, pan: 0.0, speedMps: 14, windSpeedMps: 10, tension: 0.9, isPulling: true, action: 'puxao' },
  ]);
  const multiSum = multiVoices.reduce((acc, v) => acc + v.gain, 0);
  assert.ok(multiSum <= 0.42 + 1e-6, `Expected multi-voice headroom <= 0.42, got ${multiSum.toFixed(3)}`);

  const voices = selectAudibleKiteAudioVoices([
    {
      id: 'bot-1',
      modelId: 'raia_veloster',
      distanceM: 12,
      pan: 0.2,
      speedMps: 8,
      windSpeedMps: 8,
      tension: 0.5,
      isPulling: true,
      action: 'puxao',
    },
    {
      id: 'bot-1',
      modelId: 'raia_veloster',
      distanceM: 14,
      pan: 0.2,
      speedMps: 8,
      windSpeedMps: 8,
      tension: 0.5,
      isPulling: true,
      action: 'puxao',
    },
    {
      id: 'bot-far',
      modelId: 'tradicional',
      distanceM: DEFAULT_KITE_AUDIO_ATTENUATION.maxDistM + 10,
      pan: -0.4,
      speedMps: 7,
      windSpeedMps: 7,
      tension: 0.4,
      isPulling: true,
      action: 'puxao',
    },
  ]);
  assert.equal(voices.length, 1);
  assert.equal(voices[0].id, 'bot-1');
  assert.equal(voices[0].trackKey, 'pipa_puxao');
});

test('7. Releasing pull, switching to passive flight, or silencing stops kite sounds cleanly without residual playback', () => {
  const legacyMuted = computeKitePullAudioParams({
    active: true,
    pulling: true,
    tension: 0.9,
    kiteSpeedMps: 12,
  });
  assert.equal(legacyMuted.active, false);
  assert.equal(legacyMuted.gain, 0);

  const rt = createMockAudioRuntime();
  // Start active puxão
  rt.audio.updateSpatialKitesAudio([
    {
      id: 'player_kite',
      modelId: 'tradicional',
      distanceM: 10,
      pan: 0,
      speedMps: 14,
      windSpeedMps: 8,
      tension: 0.85,
      isPulling: true,
      action: 'puxao',
      isPlayer: true,
    },
  ]);
  assert.equal(rt.createdSources.length, 1);
  assert.equal(rt.internal.kiteVoices[0].activeId, 'player_kite');
  assert.ok((rt.internal.kiteVoices[0].gain?.gain.lastTarget ?? 0) > 0.1);

  // Release button -> passive flight ('none'): slot fades to 0 immediately and stops source cleanly
  rt.advanceTime(0.05);
  rt.audio.updateSpatialKitesAudio([
    {
      id: 'player_kite',
      modelId: 'tradicional',
      distanceM: 10,
      pan: 0,
      speedMps: 6,
      windSpeedMps: 8,
      tension: 0.2,
      isPulling: false,
      action: 'none',
      isPlayer: true,
    },
  ]);
  assert.equal(rt.internal.kiteVoices[0].activeId, null);
  assert.equal(rt.internal.kiteVoices[0].gain?.gain.lastTarget, 0);

  // After short fade window, source node is stopped and released
  rt.advanceTime(0.2);
  rt.audio.updateSpatialKitesAudio([
    {
      id: 'player_kite',
      modelId: 'tradicional',
      distanceM: 10,
      pan: 0,
      speedMps: 6,
      windSpeedMps: 8,
      tension: 0.2,
      isPulling: false,
      action: 'none',
      isPlayer: true,
    },
  ]);
  assert.equal(rt.createdSources[0].stopped, true);
  assert.equal(rt.internal.kiteVoices[0].src, null);

  // Pause/mute mid-desbique or mid-puxão clears all active kite voices
  rt.audio.playKiteDesbique('player_kite', 'peixinho', 6, 0);
  assert.equal(rt.internal.kiteDesbiqueVoices.size, 1);
  rt.audio.pauseAmbience();
  assert.equal(rt.internal.kiteDesbiqueVoices.size, 0);
});

test('8. Lobby music handles Bairro + Favela, Canavial de Pipão, and Festival round-trips without duplicates, loops continuously, and cancels mid-flight starts', async () => {
  const gitignorePath = path.resolve(process.cwd(), '.gitignore');
  const gitignoreText = fs.readFileSync(gitignorePath, 'utf8');
  assert.equal(gitignoreText.includes('.wav'), false, '.gitignore must not ignore WAV audio files');
  assert.equal(gitignoreText.includes('public/assets'), false, '.gitignore must not ignore public/assets');

  const g = globalThis as unknown as Record<string, unknown>;
  const prevWindow = g.window;
  const prevAudio = g.Audio;
  let rafIdCounter = 0;
  const rafQueue = new Map<number, (now: number) => void>();
  const createdAudios: MockAudioElement[] = [];
  let deferPlay = false;
  let resolveDeferredPlay: (() => void) | null = null;

  class MockAudioElement {
    public src: string;
    public loop = false;
    public preload = 'auto';
    public volume = 0;
    public muted = false;
    public paused = true;
    public currentTime = 0;
    public error: null = null;
    public playCount = 0;
    public pauseCount = 0;
    private listeners = new Map<string, Array<() => void>>();

    constructor(src: string) {
      this.src = src;
      createdAudios.push(this);
    }
    addEventListener(ev: string, cb: () => void) {
      const list = this.listeners.get(ev) ?? [];
      list.push(cb);
      this.listeners.set(ev, list);
    }
    dispatchEvent(ev: string) {
      for (const cb of this.listeners.get(ev) ?? []) {
        cb();
      }
    }
    removeAttribute() {}
    load() {}
    play() {
      this.playCount += 1;
      if (deferPlay) {
        return new Promise<void>((resolve) => {
          resolveDeferredPlay = () => {
            this.paused = false;
            resolve();
          };
        });
      }
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.pauseCount += 1;
      this.paused = true;
    }
  }

  g.window = {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    requestAnimationFrame: (cb: (now: number) => void) => {
      const id = ++rafIdCounter;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      rafQueue.delete(id);
    },
  };
  g.Audio = MockAudioElement;

  const flushRafToCompletion = () => {
    const callbacks = Array.from(rafQueue.entries());
    rafQueue.clear();
    const farFutureMs = performance.now() + 2500;
    for (const [, cb] of callbacks) {
      cb(farFutureMs);
    }
  };

  const settings = createDefaultGameSettings();
  const ctrl = new LobbyMusicController();
  try {
    // 1. Enter Lobby
    ctrl.sync('initial_loading', settings);
    ctrl.sync('lobby', settings);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(createdAudios.length, 1);
    const audioEl = createdAudios[0];
    assert.equal(audioEl.loop, true);
    assert.equal(audioEl.paused, false);
    flushRafToCompletion();
    assert.ok(audioEl.volume > 0.5);

    // Confirm continuous loop fallback if ended ever fires while in lobby
    audioEl.currentTime = 212;
    audioEl.dispatchEvent('ended');
    await Promise.resolve();
    assert.equal(audioEl.currentTime, 0);
    assert.equal(audioEl.paused, false);
    assert.equal(createdAudios.length, 1);

    // 2. Round-trips across all 3 maps: Bairro + Favela, Canavial de Pipão, Festival
    for (const mapLabel of ['Bairro + Favela', 'Canavial de Pipão', 'Festival']) {
      audioEl.currentTime = 42;
      ctrl.sync('map_loading', settings);
      ctrl.sync('playing', settings);
      flushRafToCompletion();
      assert.equal(audioEl.volume, 0, `${mapLabel}: lobby music volume must fade to 0`);
      assert.equal(audioEl.paused, true, `${mapLabel}: lobby music must pause completely`);
      assert.equal(audioEl.currentTime, 0, `${mapLabel}: lobby music must reset position`);

      // Returning to lobby starts a single looping playback without duplicates
      ctrl.sync('lobby', settings);
      await Promise.resolve();
      await Promise.resolve();
      flushRafToCompletion();
      assert.equal(ctrl.isPlaying(), true, `Must resume lobby music after ${mapLabel}`);
      assert.equal(audioEl.loop, true);
      assert.ok(audioEl.volume > 0.5);
      assert.equal(createdAudios.length, 1, `No duplicate Audio elements after ${mapLabel}`);
    }

    // 3. Mid-flight play() cancellation when immediately entering a map before play resolves
    ctrl.sync('map_loading', settings);
    flushRafToCompletion();
    assert.equal(audioEl.paused, true);

    deferPlay = true;
    resolveDeferredPlay = null;
    ctrl.sync('lobby', settings);
    // Enter map before deferred play promise resolves
    ctrl.sync('map_loading', settings);
    const finishPlay = resolveDeferredPlay as (() => void) | null;
    assert.ok(finishPlay);
    finishPlay();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(audioEl.paused, true, 'Cancelled mid-flight play must not leak audio into map');
    assert.equal(audioEl.volume, 0);
  } finally {
    ctrl.dispose();
    rafQueue.clear();
    g.window = prevWindow;
    g.Audio = prevAudio;
  }
});

test('9. Lobby music supports Morros round-trip, stays independent from SFX, and guards paused-after-play edge cases', async () => {
  const { computeEffectiveAudioGains } = await import('./gameSettings.ts');
  const defaults = createDefaultGameSettings();

  // Independent volume control between lobby music and game SFX
  const onlyMusic = { ...defaults, musicEnabled: true, musicVolume: 60, sfxVolume: 0 };
  assert.ok(computeLobbyMusicVolume(onlyMusic) > 0.55);
  assert.equal(computeEffectiveAudioGains(onlyMusic).sfx, 0);

  const onlySfx = { ...defaults, musicEnabled: false, musicVolume: 60, sfxVolume: 85 };
  assert.equal(computeLobbyMusicVolume(onlySfx), 0);
  assert.ok(computeEffectiveAudioGains(onlySfx).sfx > 0.8);

  const g = globalThis as unknown as Record<string, unknown>;
  const prevWindow = g.window;
  const prevAudio = g.Audio;
  let rafIdCounter = 0;
  const rafQueue = new Map<number, (now: number) => void>();
  let resolvePlay: (() => void) | null = null;
  let playCalls = 0;
  let pauseOnResolve = true;
  const created: MockAudio[] = [];

  class MockAudio {
    public src: string;
    public loop = false;
    public preload = 'auto';
    public volume = 0;
    public muted = false;
    public paused = true;
    public currentTime = 0;
    public error: null = null;
    constructor(src: string) {
      this.src = src;
      created.push(this);
    }
    addEventListener() {}
    removeAttribute() {}
    load() {}
    play() {
      playCalls += 1;
      if (pauseOnResolve) {
        return new Promise<void>((res) => {
          resolvePlay = () => {
            this.paused = true;
            res();
          };
        });
      }
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  }

  g.window = {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    requestAnimationFrame: (cb: (now: number) => void) => {
      const id = ++rafIdCounter;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id: number) => {
      rafQueue.delete(id);
    },
  };
  g.Audio = MockAudio;

  const flushRaf = () => {
    const callbacks = Array.from(rafQueue.entries());
    rafQueue.clear();
    const farFutureMs = performance.now() + 2500;
    for (const [, cb] of callbacks) cb(farFutureMs);
  };

  const ctrl = new LobbyMusicController();
  try {
    // Edge case 1: play() resolves while element remains paused -> no infinite recursion
    ctrl.sync('lobby', defaults);
    const finishPausedPlay = resolvePlay as (() => void) | null;
    assert.ok(finishPausedPlay);
    finishPausedPlay();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(playCalls, 1, 'Must not recurse infinitely if play() resolves while paused');
    assert.equal(ctrl.isAwaitingGesture(), true);

    // Recovery on gesture -> plays normally and survives Morros transition
    pauseOnResolve = false;
    ctrl.unlockFromGesture();
    await Promise.resolve();
    await Promise.resolve();
    flushRaf();
    assert.equal(ctrl.isPlaying(), true);
    assert.equal(created.length, 1);

    // Enter Morros map -> fades out to 0, pauses, resets to 0
    created[0].currentTime = 33;
    ctrl.sync('map_loading', defaults);
    ctrl.sync('playing', defaults);
    flushRaf();
    assert.equal(created[0].volume, 0);
    assert.equal(created[0].paused, true);
    assert.equal(created[0].currentTime, 0);

    // Return to lobby -> resumes from 0 without duplicating Audio element
    ctrl.sync('lobby', defaults);
    await Promise.resolve();
    await Promise.resolve();
    flushRaf();
    assert.equal(ctrl.isPlaying(), true);
    assert.equal(created[0].loop, true);
    assert.equal(created.length, 1);
  } finally {
    ctrl.dispose();
    rafQueue.clear();
    g.window = prevWindow;
    g.Audio = prevAudio;
  }
});


