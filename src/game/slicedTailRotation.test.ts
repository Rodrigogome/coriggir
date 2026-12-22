import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyKiteSideTenteio,
  createInitialKiteState,
  launchKite,
  stepKitePhysics,
  type KiteControlInput,
} from './kitePhysics';
import { createInitialPlayerState } from './physics';

const flatGround = () => 0;

function setupSlicedKite(remainingMeters: number, initialMeters = 20, lineLength = 85) {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  launchKite(kite, player, lineLength);
  kite.initialRabiolaMeters = initialMeters;
  kite.rabiolaMeters = remainingMeters;
  kite.windX = 2.6;
  kite.windY = 0.25;
  kite.windZ = 7.8;
  return { player, kite };
}

function measureSpin(
  inputFn: (i: number, kite: ReturnType<typeof createInitialKiteState>) => KiteControlInput,
  remainingMeters: number,
  steps = 180,
  dt = 1 / 60,
  usePlayerAero = true,
) {
  const { player, kite } = setupSlicedKite(remainingMeters, 20, 85);
  let sumAbsOmega = 0;
  let maxAbsOmega = 0;
  let minAbsOmegaAfterWarmup = Infinity;
  let totalAngleTravel = 0;
  let prevAngle = kite.bicoAngle;
  let maxJump = 0;
  const startLineLen = kite.lineLength;

  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    const inp = inputFn(i, kite);
    if (usePlayerAero) inp.playerAeroRealism = true;
    stepKitePhysics(kite, player, inp, t, dt, flatGround);

    const w = Math.abs(kite.bicoAngVel);
    assert.ok(Number.isFinite(w) && Number.isFinite(kite.bicoAngle), 'Rotation must remain finite');
    assert.ok(w <= 8.4, `Rotation speed must stay bounded (got ${w.toFixed(2)} rad/s)`);

    let diff = kite.bicoAngle - prevAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    totalAngleTravel += Math.abs(diff);
    maxJump = Math.max(maxJump, Math.abs(diff));
    prevAngle = kite.bicoAngle;

    if (i >= 45) {
      sumAbsOmega += w;
      maxAbsOmega = Math.max(maxAbsOmega, w);
      minAbsOmegaAfterWarmup = Math.min(minAbsOmegaAfterWarmup, w);
    }
  }

  return {
    avgAbsOmega: sumAbsOmega / Math.max(1, steps - 45),
    maxAbsOmega,
    minAbsOmegaAfterWarmup,
    totalAngleTravel,
    maxJump,
    endLineLen: kite.lineLength,
    startLineLen,
  };
}

test('1. Pipa com rabiola fatiada parada: rotacao rapida, fisica e mais forte quanto menos rabiola restar', () => {
  const idleInput = (): KiteControlInput => ({
    isPulling: false,
    isSpinning: false,
    reelInSteps: 0,
    letOutSteps: 0,
    modelId: 'tradicional',
  });

  const m50 = measureSpin(idleInput, 10.0); // 50% perdida (estavel)
  const m85 = measureSpin(idleInput, 3.0);  // 85% perdida (giro solto rapido)
  const m100 = measureSpin(idleInput, 0.0); // 100% perdida (giro ainda mais rapido)

  assert.ok(m50.avgAbsOmega < 0.8, `50% perdida ainda deve ficar estavel (avg=${m50.avgAbsOmega.toFixed(2)})`);
  assert.ok(
    m85.avgAbsOmega > 3.6,
    `85% perdida parada deve girar rapido (avg=${m85.avgAbsOmega.toFixed(2)} rad/s)`,
  );
  assert.ok(
    m100.avgAbsOmega > m85.avgAbsOmega,
    `Sem rabiola deve girar mais rapido que 85% perdida (100%=${m100.avgAbsOmega.toFixed(2)}, 85%=${m85.avgAbsOmega.toFixed(2)})`,
  );
  assert.ok(m100.minAbsOmegaAfterWarmup > 1.8, 'Nao deve parar de girar enquanto parada');
  assert.ok(m100.maxJump < 0.35, 'Nao deve ter saltos instantaneos/tremores');
});

test('2. Pipa com rabiola fatiada dando puxoes: mantem rotacao rapida e nao zera ao iniciar puxao', () => {
  const { player, kite } = setupSlicedKite(1.5, 20, 85);
  const dt = 1 / 60;
  // Acelera rotacao parada
  for (let i = 0; i < 60; i++) {
    stepKitePhysics(
      kite,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0, modelId: 'tradicional', playerAeroRealism: true },
      i * dt,
      dt,
      flatGround,
    );
  }
  const omegaBeforePull = Math.abs(kite.bicoAngVel);
  assert.ok(omegaBeforePull > 3.2);

  // Entra no puxao — nao pode zerar bicoAngVel
  stepKitePhysics(
    kite,
    player,
    { isPulling: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0, modelId: 'tradicional', playerAeroRealism: true },
    60 * dt,
    dt,
    flatGround,
  );
  assert.ok(
    Math.abs(kite.bicoAngVel) > omegaBeforePull * 0.75,
    `Inicio do puxao nao pode zerar rotacao (antes=${omegaBeforePull.toFixed(2)}, depois=${Math.abs(kite.bicoAngVel).toFixed(2)})`,
  );

  const pulling = measureSpin(
    () => ({ isPulling: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0, modelId: 'tradicional' }),
    1.5,
  );
  assert.ok(pulling.avgAbsOmega > 4.2, `Dando puxoes deve girar rapido (avg=${pulling.avgAbsOmega.toFixed(2)})`);
  assert.ok(pulling.minAbsOmegaAfterWarmup > 2.2, 'Rotacao deve continuar ativa durante todo o puxao');
});

test('3. Pipa com rabiola fatiada recolhendo linha: continua recolhendo e girando rapido', () => {
  const reeling = measureSpin(
    () => ({ isPulling: false, isSpinning: false, reelInSteps: 1, letOutSteps: 0, modelId: 'tradicional' }),
    1.5,
  );
  assert.ok(reeling.endLineLen < reeling.startLineLen - 2.0, 'Recolhimento deve continuar funcionando');
  assert.ok(reeling.avgAbsOmega > 4.0, `Recolhendo linha deve girar rapido (avg=${reeling.avgAbsOmega.toFixed(2)})`);
  assert.ok(reeling.minAbsOmegaAfterWarmup > 2.0, 'Nao pode estabilizar ao recolher linha');
});

test('4. Pipa com rabiola fatiada tenteiando para os dois lados: influencia direcao sem estabilizar', () => {
  const { player, kite } = setupSlicedKite(1.5, 20, 85);
  const dt = 1 / 60;

  for (let i = 0; i < 60; i++) {
    stepKitePhysics(
      kite,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0, modelId: 'tradicional', playerAeroRealism: true },
      i * dt,
      dt,
      flatGround,
    );
  }

  // Tenteio esquerda
  assert.equal(applyKiteSideTenteio(kite, -1, 1.0), true);
  let minOmegaLeft = 0;
  for (let i = 0; i < 45; i++) {
    stepKitePhysics(
      kite,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0, modelId: 'tradicional', playerAeroRealism: true },
      (60 + i) * dt,
      dt,
      flatGround,
    );
    minOmegaLeft = Math.min(minOmegaLeft, kite.bicoAngVel);
  }

  // Tenteio direita
  assert.equal(applyKiteSideTenteio(kite, 1, 1.0), true);
  let maxOmegaRight = 0;
  for (let i = 0; i < 45; i++) {
    stepKitePhysics(
      kite,
      player,
      { isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 0, modelId: 'tradicional', playerAeroRealism: true },
      (105 + i) * dt,
      dt,
      flatGround,
    );
    maxOmegaRight = Math.max(maxOmegaRight, kite.bicoAngVel);
  }

  assert.ok(minOmegaLeft < -2.0, `Tenteio esquerda deve influenciar rotacao (${minOmegaLeft.toFixed(2)})`);
  assert.ok(maxOmegaRight > 2.0, `Tenteio direita deve influenciar rotacao (${maxOmegaRight.toFixed(2)})`);
  assert.ok(Math.abs(kite.bicoAngVel) > 2.2, 'Tenteio nao pode estabilizar artificialmente a pipa');
});

test('5. Pipa com rabiola fatiada soltando linha: continua girando enquanto perde estabilidade', () => {
  const lettingOut = measureSpin(
    () => ({ isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 1, modelId: 'tradicional' }),
    1.5,
  );
  assert.ok(lettingOut.endLineLen > lettingOut.startLineLen + 2.0, 'Linha deve ser solta normalmente');
  assert.ok(lettingOut.avgAbsOmega > 3.8, `Soltando linha deve manter giro rapido (avg=${lettingOut.avgAbsOmega.toFixed(2)})`);
  assert.ok(lettingOut.minAbsOmegaAfterWarmup > 1.8, 'Nao deve parar de girar ao soltar linha');
});

test('6. Pipa com rabiola fatiada descarregando linha rapidamente + bots usam a mesma fisica', () => {
  const dumpingPlayer = measureSpin(
    () => ({ isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 4, modelId: 'tradicional' }),
    1.5,
    180,
    1 / 60,
    true,
  );
  const dumpingBot = measureSpin(
    () => ({ isPulling: false, isSpinning: false, reelInSteps: 0, letOutSteps: 4, modelId: 'tradicional' }),
    1.5,
    180,
    1 / 60,
    false,
  );

  assert.ok(dumpingPlayer.endLineLen > dumpingPlayer.startLineLen + 6.0, 'Descarga rapida deve liberar bastante linha');
  assert.ok(dumpingPlayer.avgAbsOmega > 4.0, `Descarregando rapido deve girar forte (avg=${dumpingPlayer.avgAbsOmega.toFixed(2)})`);
  assert.ok(dumpingBot.avgAbsOmega > 4.0, `Bots devem manter a mesma rotacao rapida (avg=${dumpingBot.avgAbsOmega.toFixed(2)})`);
});
