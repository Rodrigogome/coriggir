import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeEffectiveAudioGains,
  computeTargetPixelRatio,
  createDefaultGameSettings,
  formatKeyCodeLabel,
  getMapDefinition,
  getMapSpawnPoint,
  INITIAL_LOADING_TIPS,
  loadSavedGameSettings,
  LOBBY_BACKGROUND_IMAGE,
  LOBBY_MUSIC_URL,
  MAP_DEFINITIONS,
  MAP_PREVIEW_IMAGES,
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

test('Map definitions contain strictly Bairro Aberto and Pipão Rabioludo with clean assets and valid spawns', () => {
  assert.equal(MAP_DEFINITIONS.length, 2);
  assert.deepEqual(
    MAP_DEFINITIONS.map((m) => m.id),
    ['bairro_livre', 'pipao_rabioludo'],
  );
  assert.ok(MAP_PREVIEW_IMAGES.bairro_livre.startsWith('/assets/'));
  assert.ok(MAP_PREVIEW_IMAGES.pipao_rabioludo.startsWith('/assets/'));
  assert.ok(!MAP_PREVIEW_IMAGES.bairro_livre.includes('bairro_c7fb36da'));
  assert.equal(
    LOBBY_BACKGROUND_IMAGE,
    '/assets/aistudio/Remover_menus_e_nomes_da_2e55555d_2K_bb59329a.jpg',
  );
  assert.ok(
    fs.existsSync(path.join(process.cwd(), 'public', LOBBY_BACKGROUND_IMAGE.replace(/^\//, ''))),
    'Lobby background image file must exist inside public/',
  );
  assert.ok(INITIAL_LOADING_TIPS.length >= 3);

  const bairro = getMapDefinition('bairro_livre');
  assert.equal(bairro.name, 'Bairro Aberto');
  assert.ok(bairro.description.includes('Bairro Aberto'));
  assert.ok(bairro.tips.length >= 3);

  const pipao = getMapDefinition('pipao_rabioludo');
  assert.equal(pipao.name, 'Pipão Rabioludo');
  assert.ok(pipao.tips.length >= 3);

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
