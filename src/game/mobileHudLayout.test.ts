import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMobileHudWidgetRect,
  createDefaultFlyingLayout,
  createDefaultMobileHudConfig,
  createDefaultStowedLayout,
  FLYING_WIDGET_IDS,
  getWidgetIdsForHudState,
  MOBILE_HUD_OPACITY_MAX,
  MOBILE_HUD_OPACITY_MIN,
  MOBILE_HUD_SCALE_MAX,
  MOBILE_HUD_SCALE_MIN,
  sanitizeMobileHudConfig,
  STOWED_WIDGET_IDS,
} from './mobileHudLayout';
import {
  createDefaultGameSettings,
  loadSavedGameSettings,
  saveGameSettings,
} from './gameSettings';
import {
  createInitialPlayerState,
  SPRINT_SPEED,
  stepPlayer,
  WALK_SPEED,
} from './physics';
import {
  applyKiteSideTenteio,
  createInitialKiteState,
  stepKitePhysics,
} from './kitePhysics';
import { isPortraitViewport } from './mobileFullscreen';

function rectsOverlap(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
  minGapPx = 0,
): boolean {
  return !(
    a.right + minGapPx <= b.left ||
    b.right + minGapPx <= a.left ||
    a.bottom + minGapPx <= b.top ||
    b.bottom + minGapPx <= a.top
  );
}

test('Etapa 11 — HUD sem pipa inclui apenas os controles iniciais e exclui botões de voo', () => {
  const stowedIds = getWidgetIdsForHudState('stowed');
  for (const required of [
    'joystick',
    'walk',
    'sprint',
    'jump',
    'inventory',
    'money',
    'settings',
    'kiteAction',
    'zoomIn',
    'zoomOut',
  ] as const) {
    assert.ok(stowedIds.includes(required), `Esperado ${required} no HUD sem pipa`);
  }
  for (const flightOnly of ['pull', 'spin', 'desbicar', 'reel', 'descarregar', 'tenteioLeft', 'tenteioRight'] as const) {
    assert.ok(!stowedIds.includes(flightOnly), `${flightOnly} não deve aparecer sem pipa no alto`);
  }
  assert.equal(stowedIds.length, STOWED_WIDGET_IDS.length);
});

test('Etapa 11 — HUD de voo inclui Puxar, Girar, Descarregar, Enrolar, Desbicar, Zoom e Tenteio lateral', () => {
  const flyingIds = getWidgetIdsForHudState('flying');
  for (const required of [
    'joystick',
    'walk',
    'sprint',
    'jump',
    'inventory',
    'money',
    'settings',
    'kiteAction',
    'pull',
    'spin',
    'desbicar',
    'reel',
    'descarregar',
    'zoomIn',
    'zoomOut',
    'tenteioLeft',
    'tenteioRight',
  ] as const) {
    assert.ok(flyingIds.includes(required), `Esperado ${required} no HUD de voo`);
  }
  assert.equal(flyingIds.length, FLYING_WIDGET_IDS.length);
});

test('Etapa 11 — Layout padrão sem sobreposições em múltiplas resoluções mobile (retrato e paisagem)', () => {
  const cfg = createDefaultMobileHudConfig();
  const viewports = [
    { name: 'Android Compacto 360x640', width: 360, height: 640 },
    { name: 'iPhone 14 390x844', width: 390, height: 844 },
    { name: 'Phone Grande 430x932', width: 430, height: 932 },
    { name: 'Landscape Compacto 640x360', width: 640, height: 360 },
    { name: 'Landscape iPhone 844x390', width: 844, height: 390 },
    { name: 'Landscape Grande 932x430', width: 932, height: 430 },
  ];

  for (const vp of viewports) {
    for (const stateKey of ['stowed', 'flying'] as const) {
      const ids = getWidgetIdsForHudState(stateKey);
      const rects = ids.map((id) => ({
        id,
        rect: computeMobileHudWidgetRect(id, cfg[stateKey][id], vp.width, vp.height, 8),
      }));

      for (const item of rects) {
        assert.ok(
          item.rect.left >= 7 && item.rect.right <= vp.width - 7,
          `${vp.name} (${stateKey}) ${item.id} saiu da borda horizontal`,
        );
        assert.ok(
          item.rect.top >= 7 && item.rect.bottom <= vp.height - 7,
          `${vp.name} (${stateKey}) ${item.id} saiu da borda vertical`,
        );
      }

      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i];
          const b = rects[j];
          assert.equal(
            rectsOverlap(a.rect, b.rect, 2),
            false,
            `${vp.name} (${stateKey}): ${a.id} sobrepõe ${b.id}`,
          );
        }
      }
    }
  }
});

test('Etapa 11 — Personalização independente para sem pipa e com pipa, com persistência e restauração', () => {
  const memoryStore = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => memoryStore.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memoryStore.set(key, value);
    },
  };

  const settings = createDefaultGameSettings();
  // Customiza apenas o estado stowed (sem pipa)
  settings.mobileHud.stowed.joystick = { xPct: 24, yPct: 72, scale: 1.25, opacity: 0.75 };
  settings.mobileHud.stowed.kiteAction = { xPct: 78, yPct: 76, scale: 1.35, opacity: 0.9 };
  // Customiza separadamente o estado flying (com pipa)
  settings.mobileHud.flying.pull = { xPct: 82, yPct: 78, scale: 1.4, opacity: 0.85 };
  settings.mobileHud.flying.desbicar = { xPct: 60, yPct: 62, scale: 1.15, opacity: 0.95 };

  saveGameSettings(settings, mockStorage);
  const reloaded = loadSavedGameSettings(mockStorage);

  assert.deepEqual(reloaded.mobileHud.stowed.joystick, {
    xPct: 24,
    yPct: 72,
    scale: 1.25,
    opacity: 0.75,
  });
  // Estado flying mantém seu próprio joystick original independente do stowed
  assert.deepEqual(
    reloaded.mobileHud.flying.joystick,
    createDefaultFlyingLayout().joystick,
  );
  assert.deepEqual(reloaded.mobileHud.flying.pull, {
    xPct: 82,
    yPct: 78,
    scale: 1.4,
    opacity: 0.85,
  });
  assert.deepEqual(reloaded.mobileHud.flying.desbicar, {
    xPct: 60,
    yPct: 62,
    scale: 1.15,
    opacity: 0.95,
  });

  // Restaurar apenas estado stowed mantém estado flying intacto
  reloaded.mobileHud.stowed = createDefaultStowedLayout();
  assert.deepEqual(
    reloaded.mobileHud.stowed.joystick,
    createDefaultStowedLayout().joystick,
  );
  assert.equal(reloaded.mobileHud.flying.pull.scale, 1.4);
});

test('Etapa 11 — Sanitização limita coordenadas, escala e transparência com segurança', () => {
  const sanitized = sanitizeMobileHudConfig({
    stowed: {
      walk: { xPct: -50, yPct: 140, scale: 9.9, opacity: 0.05 },
    },
    flying: {
      pull: { xPct: 120, yPct: -10, scale: 0.1, opacity: 4 },
    },
  });

  assert.equal(sanitized.stowed.walk.xPct, 4);
  assert.equal(sanitized.stowed.walk.yPct, 95);
  assert.equal(sanitized.stowed.walk.scale, MOBILE_HUD_SCALE_MAX);
  assert.equal(sanitized.stowed.walk.opacity, MOBILE_HUD_OPACITY_MIN);

  assert.equal(sanitized.flying.pull.xPct, 96);
  assert.equal(sanitized.flying.pull.yPct, 5);
  assert.equal(sanitized.flying.pull.scale, MOBILE_HUD_SCALE_MIN);
  assert.equal(sanitized.flying.pull.opacity, MOBILE_HUD_OPACITY_MAX);
});

test('Etapa 11 — Ações reais de Andar, Correr Mais Rápido, Puxar, Girar, Desbicar, Enrolar e Descarregar na física', () => {
  // 1. Andar vs Correr mais rápido
  const walker = createInitialPlayerState();
  for (let i = 0; i < 60; i++) {
    stepPlayer(
      walker,
      { forward: 1, strafe: 0, sprint: false, jumpPressed: false, jumpHeld: false },
      1 / 60,
      [],
      [],
    );
  }
  const walkSpeed = Math.hypot(walker.vx, walker.vz);
  assert.equal(walker.isSprinting, false);
  assert.ok(
    Math.abs(walkSpeed - WALK_SPEED) < 0.35,
    `Velocidade de andar (${walkSpeed}) deveria ficar perto de ${WALK_SPEED}`,
  );

  const sprinter = createInitialPlayerState();
  for (let i = 0; i < 60; i++) {
    stepPlayer(
      sprinter,
      { forward: 1, strafe: 0, sprint: true, jumpPressed: false, jumpHeld: false },
      1 / 60,
      [],
      [],
    );
  }
  const sprintSpeed = Math.hypot(sprinter.vx, sprinter.vz);
  assert.equal(sprinter.isSprinting, true);
  assert.ok(
    sprintSpeed > walkSpeed + 2.0 && Math.abs(sprintSpeed - SPRINT_SPEED) < 0.5,
    `Sprint (${sprintSpeed}) deve atingir ${SPRINT_SPEED} e ser mais rápido que andar (${walkSpeed})`,
  );

  // 2. Pipa no alto: Descarregar, Enrolar, Puxar, Girar e Desbicar real
  const kite = createInitialKiteState(walker);
  kite.mode = 'flying';
  const flatGround = () => 0;

  const initialLen = kite.lineLength;
  stepKitePhysics(
    kite,
    walker,
    { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 3 },
    1.0,
    1 / 60,
    flatGround,
  );
  assert.ok(kite.lineLength > initialLen, 'Descarregar deve aumentar o comprimento da linha');

  const afterLetOut = kite.lineLength;
  stepKitePhysics(
    kite,
    walker,
    {
      isPulling: false,
      isSpinning: false,
      reelInSteps: 3,
      letOutSteps: 0,
      reelSpeedMultiplier: 1.5,
      isCarretilhaEquipped: true,
    },
    1.05,
    1 / 60,
    flatGround,
  );
  assert.ok(kite.lineLength < afterLetOut, 'Enrolar deve recolher linha usando a carretilha');

  // Ativar modo Girar + executar pulso real de Desbique (isPulling true -> false)
  const sideBefore = kite.desbiqueSide;
  const armRes = stepKitePhysics(
    kite,
    walker,
    { isPulling: true, isSpinning: true, reelInSteps: 0, letOutSteps: 0 },
    1.1,
    1 / 60,
    flatGround,
  );
  assert.equal(armRes.enteredPuxao, true);

  const desbiqueRes = stepKitePhysics(
    kite,
    walker,
    { isPulling: false, isSpinning: true, reelInSteps: 0, letOutSteps: 0 },
    1.12,
    1 / 60,
    flatGround,
  );
  assert.equal(desbiqueRes.enteredDesbique, true, 'Desbicar deve acionar a mecânica real de desbique');
  assert.equal(kite.desbiqueSide, sideBefore >= 0 ? -1 : 1, 'Desbicar deve alternar o lado real de giro');
  assert.equal(kite.isSpinning, true, 'Modo girar deve continuar ativo ao desbicar');
});

test('Mobile Landscape & Touch Physics — Tenteio lateral esquerdo/direito e verificação de orientação retrato/paisagem', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);

  // Sem pipa no alto não deve aplicar tenteio
  kite.mode = 'stowed';
  assert.equal(applyKiteSideTenteio(kite, -1), false);

  kite.mode = 'flying';
  kite.isPulling = true;
  assert.equal(applyKiteSideTenteio(kite, 1), false, 'Durante puxão contínuo, tenteio lateral não deve disparar');

  kite.isPulling = false;
  const startAngle = kite.bicoAngle;
  assert.equal(applyKiteSideTenteio(kite, -1, 1), true);
  assert.equal(kite.desbiqueSide, -1);
  assert.equal(kite.desbiqueActive, true);
  assert.ok(kite.desbiquePulse > 0.25);
  assert.ok(kite.bicoAngVel < 0);
  assert.notEqual(kite.bicoAngle, startAngle);

  assert.equal(applyKiteSideTenteio(kite, 1, 0.8), true);
  assert.equal(kite.desbiqueSide, 1);
  assert.ok(kite.bicoAngVel > -4.4);

  // Detecção de orientação horizontal vs vertical
  assert.equal(isPortraitViewport(390, 844), true);
  assert.equal(isPortraitViewport(844, 390), false);
  assert.equal(isPortraitViewport(640, 360), false);
});

