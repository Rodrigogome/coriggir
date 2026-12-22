import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeEffectiveAudioGains,
  computeTargetPixelRatio,
  createAdaptiveQualityState,
  createDefaultGameSettings,
  detectDeviceProfile,
  evaluateAdaptiveQualityStep,
  formatKeyCodeLabel,
  getGraphicsQualityProfile,
  getMapDefinition,
  getMapSpawnPoint,
  getRecommendedDefaultSettings,
  INITIAL_LOADING_TIPS,
  loadSavedGameSettings,
  loadSavedOrRecommendedGameSettings,
  LOBBY_BACKGROUND_IMAGE,
  LOBBY_MUSIC_URL,
  MAP_DEFINITIONS,
  MAP_PREVIEW_IMAGES,
  QUALITY_ORDER,
  saveGameSettings,
  sanitizeGameSettings,
} from './gameSettings';
import {
  computeLobbyMusicVolume,
  shouldPlayLobbyMusic,
} from './lobbyMusic';
import { ARENA_PIPAO_BOUNDS } from './pipaoRabioludoLayout';

test('GameSettings sanitization clamps invalid inputs and preserves valid preferences', () => {
  const cleaned = sanitizeGameSettings({
    quality: 'media',
    resolution: '1600x900',
    shadows: 'desligadas',
    masterVolume: 145,
    musicVolume: -12,
    sfxVolume: 64,
    sensitivity: 9.0,
    zoomSensitivity: 0.1,
    invertY: true,
    pullMode: 'toggle',
    muted: false,
    showTips: false,
    reducedParticles: true,
    showFps: true,
    keybinds: {
      launchOrCatch: 'KeyG',
      reelCollect: 'Invalid Key With Spaces!',
    },
  });

  assert.equal(cleaned.quality, 'media');
  assert.equal(cleaned.resolution, '1600x900');
  assert.equal(cleaned.shadows, 'desligadas');
  assert.equal(cleaned.masterVolume, 100);
  assert.equal(cleaned.musicVolume, 0);
  assert.equal(cleaned.sfxVolume, 64);
  assert.equal(cleaned.sensitivity, 2.5);
  assert.equal(cleaned.zoomSensitivity, 0.4);
  assert.equal(cleaned.invertY, true);
  assert.equal(cleaned.pullMode, 'toggle');
  assert.equal(cleaned.showTips, false);
  assert.equal(cleaned.reducedParticles, true);
  assert.equal(cleaned.showFps, true);
  assert.equal(cleaned.keybinds.launchOrCatch, 'KeyG');
  assert.equal(cleaned.keybinds.reelCollect, 'KeyR');
});

test('GameSettings save and load round-trip persists settings across sessions', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const custom = createDefaultGameSettings();
  custom.quality = 'baixa';
  custom.resolution = '1280x720';
  custom.masterVolume = 80;
  custom.musicVolume = 45;
  custom.sfxVolume = 90;
  custom.invertY = true;
  custom.showFps = true;
  custom.keybinds.launchOrCatch = 'KeyF';

  saveGameSettings(custom, mockStorage);
  const loaded = loadSavedGameSettings(mockStorage);

  assert.deepEqual(loaded, custom);
});

test('Audio gain scaling respects master volume and mute state', () => {
  const s = createDefaultGameSettings();
  s.masterVolume = 50;
  s.musicVolume = 80;
  s.sfxVolume = 60;
  s.muted = false;

  const gains = computeEffectiveAudioGains(s);
  assert.equal(gains.master, 0.5);
  assert.ok(Math.abs(gains.music - 0.4) < 1e-6);
  assert.ok(Math.abs(gains.sfx - 0.3) < 1e-6);

  s.muted = true;
  const mutedGains = computeEffectiveAudioGains(s);
  assert.deepEqual(mutedGains, { master: 0, music: 0, sfx: 0 });
});

test('Target pixel ratio caps safely for software GL and resolution presets', () => {
  assert.equal(computeTargetPixelRatio('1920x1080', 'alta', 1440, 900, 2, true), 1.0);
  assert.equal(computeTargetPixelRatio('1920x1080', 'baixa', 1440, 900, 2, true), 0.78);
  assert.ok(computeTargetPixelRatio('1280x720', 'alta', 1920, 1080, 2, false) < 1.0);
  assert.equal(computeTargetPixelRatio('nativa', 'alta', 1440, 900, 2, false), 2);
});

test('Map definitions contain Bairro + Favela, Canavial de Canas, Festival, and Morros with official assets and valid spawns', () => {
  assert.equal(MAP_DEFINITIONS.length, 4);
  assert.deepEqual(
    MAP_DEFINITIONS.map((m) => m.id),
    ['bairro_livre', 'pipao_rabioludo', 'festival', 'morros_estrada'],
  );
  assert.equal(MAP_PREVIEW_IMAGES.bairro_livre, '/assets/maps/mapa-bairro-favela.jpg');
  assert.equal(MAP_PREVIEW_IMAGES.pipao_rabioludo, '/assets/maps/mapa-canavial.jpg');
  assert.equal(MAP_PREVIEW_IMAGES.festival, '/assets/maps/mapa-festival.jpg');
  assert.equal(MAP_PREVIEW_IMAGES.morros_estrada, '/assets/maps/mapa-morros.jpg');
  for (const imgPath of Object.values(MAP_PREVIEW_IMAGES)) {
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', imgPath.replace(/^\//, ''))),
      `Official map preview image must exist inside public/: ${imgPath}`,
    );
  }
  assert.equal(
    LOBBY_BACKGROUND_IMAGE,
    '/assets/aistudio/image_d7c2b767_d1cb8f2a.jpg',
  );
  assert.ok(
    fs.existsSync(path.join(process.cwd(), 'public', LOBBY_BACKGROUND_IMAGE.replace(/^\//, ''))),
    'Lobby background image file must exist inside public/',
  );
  assert.ok(INITIAL_LOADING_TIPS.length >= 3);

  const bairro = getMapDefinition('bairro_livre');
  assert.equal(bairro.name, 'Bairro + Favela');
  assert.ok(bairro.tips.length >= 3);

  const pipao = getMapDefinition('pipao_rabioludo');
  assert.equal(pipao.name, 'Canavial de Canas');
  assert.ok(pipao.tips.length >= 3);

  const festival = getMapDefinition('festival');
  assert.equal(festival.name, 'Festival');
  assert.ok(festival.tips.length >= 3);

  const morros = getMapDefinition('morros_estrada');
  assert.equal(morros.name, 'Morros');
  assert.ok(morros.tips.length >= 3);

  const bairroSpawn = getMapSpawnPoint('bairro_livre');
  assert.equal(bairroSpawn.x, 2.0);
  assert.equal(bairroSpawn.z, 82.0);

  const pipaoSpawn = getMapSpawnPoint('pipao_rabioludo');
  assert.ok(
    pipaoSpawn.x >= ARENA_PIPAO_BOUNDS.minX && pipaoSpawn.x <= ARENA_PIPAO_BOUNDS.maxX,
    'Pipão spawn must land inside open Arena clearing',
  );
  assert.ok(
    pipaoSpawn.z >= ARENA_PIPAO_BOUNDS.minZ && pipaoSpawn.z <= ARENA_PIPAO_BOUNDS.maxZ,
    'Pipão spawn Z must land inside open Arena clearing',
  );

  const festivalSpawn = getMapSpawnPoint('festival');
  assert.equal(festivalSpawn.x, 0);
  assert.equal(festivalSpawn.z, 2718);
});

test('Key code formatter produces clean Brazilian labels', () => {
  assert.equal(formatKeyCodeLabel('KeyE'), 'E');
  assert.equal(formatKeyCodeLabel('Space'), 'Espaço');
  assert.equal(formatKeyCodeLabel('ArrowUp'), '↑');
});

test('Lobby music asset, defaults, toggle, and phase transitions follow specification', () => {
  assert.equal(LOBBY_MUSIC_URL, '/assets/aistudio/Rei_da_Pipa_3D_8acbd7b8.wav');
  for (const wavFile of [
    'Rei_da_Pipa_3D_8acbd7b8.wav',
    'pipa_tenteio_8678e9f3.wav',
    'pipa_pux_o_d8670fc7.wav',
    'raia_puxao_10465321.wav',
  ]) {
    assert.ok(
      fs.existsSync(path.join(process.cwd(), 'public', 'assets/aistudio', wavFile)),
      `${wavFile} must exist inside public/assets/aistudio/`,
    );
  }

  const defaults = createDefaultGameSettings();
  assert.equal(defaults.musicEnabled, true);
  assert.equal(defaults.musicVolume, 60);
  const initialVol = computeLobbyMusicVolume(defaults);
  assert.ok(initialVol >= 0.4 && initialVol <= 0.75, 'Initial lobby music volume should be pleasant and clearly audible');

  assert.equal(shouldPlayLobbyMusic('initial_loading', defaults), false);
  assert.equal(shouldPlayLobbyMusic('lobby', defaults), true);
  assert.equal(shouldPlayLobbyMusic('map_loading', defaults), false);
  assert.equal(shouldPlayLobbyMusic('playing', defaults), false);
  assert.equal(shouldPlayLobbyMusic('paused', defaults), false);
  assert.equal(shouldPlayLobbyMusic('exited', defaults), false);

  const disabledMusic = sanitizeGameSettings({ ...defaults, musicEnabled: false });
  assert.equal(disabledMusic.musicEnabled, false);
  assert.equal(computeEffectiveAudioGains(disabledMusic).music, 0);
  assert.equal(computeLobbyMusicVolume(disabledMusic), 0);
  assert.equal(shouldPlayLobbyMusic('lobby', disabledMusic), false);

  const mutedAll = sanitizeGameSettings({ ...defaults, muted: true });
  assert.equal(shouldPlayLobbyMusic('lobby', mutedAll), false);
});

test('5-tier graphics profiles scale render distance, cane density, shadows, and mobile caps coherently', () => {
  assert.deepEqual(QUALITY_ORDER, ['muito_baixo', 'baixa', 'media', 'alta', 'ultra']);
  for (let i = 1; i < QUALITY_ORDER.length; i++) {
    const prev = getGraphicsQualityProfile(QUALITY_ORDER[i - 1], false);
    const curr = getGraphicsQualityProfile(QUALITY_ORDER[i], false);
    assert.ok(curr.renderDistanceM >= prev.renderDistanceM);
    assert.ok(curr.caneMaxDistM >= prev.caneMaxDistM);
    assert.ok(curr.caneDensityScale >= prev.caneDensityScale);
    assert.ok(curr.shadowMapSize >= prev.shadowMapSize);
  }
  const mobileHigh = getGraphicsQualityProfile('alta', true);
  assert.equal(mobileHigh.gtaoEnabled, false, 'Mobile high must skip expensive full-screen GTAO');
  assert.equal(mobileHigh.foliageShadowEnabled, false);
  assert.equal(
    computeTargetPixelRatio('nativa', 'muito_baixo', 1920, 1080, 2, false, true),
    0.9,
  );
});

test('Device profile detection assigns safe defaults for Android/iOS low/mid/high and PCs', () => {
  const lowAndroid = detectDeviceProfile({
    userAgent: 'Mozilla/5.0 (Linux; Android 11; Moto G)',
    hardwareConcurrency: 4,
    deviceMemoryGb: 3,
    gpuRenderer: 'Mali-G52',
    isSoftwareGl: false,
  });
  assert.equal(lowAndroid.isMobile, true);
  assert.equal(lowAndroid.isAndroid, true);
  assert.equal(lowAndroid.recommendedQuality, 'muito_baixo');
  assert.equal(lowAndroid.recommendedShadows, 'desligadas');

  const midAndroid = detectDeviceProfile({
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Galaxy A54)',
    hardwareConcurrency: 8,
    deviceMemoryGb: 6,
    gpuRenderer: 'Mali-G68',
    isSoftwareGl: false,
  });
  assert.equal(midAndroid.recommendedQuality, 'baixa');

  const iosPro = detectDeviceProfile({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)',
    hardwareConcurrency: 6,
    deviceMemoryGb: null,
    gpuRenderer: 'Apple GPU',
    isSoftwareGl: false,
  });
  assert.equal(iosPro.isMobile, true);
  assert.equal(iosPro.isIos, true);
  assert.equal(iosPro.recommendedQuality, 'media');

  const gamingPc = detectDeviceProfile({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    gpuRenderer: 'NVIDIA GeForce RTX 3060',
    isSoftwareGl: false,
  });
  assert.equal(gamingPc.isMobile, false);
  assert.equal(gamingPc.recommendedQuality, 'alta');

  const emptyStore = { getItem: () => null };
  const recommended = loadSavedOrRecommendedGameSettings(emptyStore, {
    userAgent: 'Mozilla/5.0 (Linux; Android 11; Moto G)',
    hardwareConcurrency: 4,
    deviceMemoryGb: 2,
    isSoftwareGl: false,
  });
  assert.equal(recommended.quality, 'muito_baixo');
  assert.equal(recommended.reducedParticles, true);
  assert.equal(getRecommendedDefaultSettings(gamingPc).quality, 'alta');
});

test('Adaptive quality hysteresis steps down on sustained low FPS and recovers up to user ceiling', () => {
  const state = createAdaptiveQualityState('alta', 0);
  let quality: typeof QUALITY_ORDER[number] = 'alta';

  // Sustained 28 FPS on PC should step down from 'alta' -> 'media' after ~4.5s
  for (let i = 0; i < 60; i++) {
    const next = evaluateAdaptiveQualityStep({
      state,
      currentQuality: quality,
      instantFps: 28,
      dtSec: 0.1,
      isMobile: false,
    });
    if (next) {
      quality = next;
      break;
    }
  }
  assert.equal(quality, 'media');

  // Must respect cooldown and not immediately bounce back on first 60fps frames
  const immediateUp = evaluateAdaptiveQualityStep({
    state,
    currentQuality: quality,
    instantFps: 60,
    dtSec: 0.1,
    isMobile: false,
  });
  assert.equal(immediateUp, null);

  // After cooldown + 14s of solid 60 FPS, recovers to 'alta' and never exceeds ceiling 'alta'
  for (let i = 0; i < 280; i++) {
    const next = evaluateAdaptiveQualityStep({
      state,
      currentQuality: quality,
      instantFps: 60,
      dtSec: 0.1,
      isMobile: false,
    });
    if (next) quality = next;
  }
  assert.equal(quality, 'alta');
});
