import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  applyMorrosStyleDirtRoadShader,
  computeFavelaGroundRgb,
  DIRT_ROAD_PALETTES,
  resolveDirtRoadPaletteVariant,
} from './materialShaders';
import { resolveTailConfig } from './tailConfig';
import { TailPhysics } from './TailPhysics';
import type { TailKiteState } from './kiteRabiola';

const flatGround = () => 0;

function makeKiteState(
  x: number,
  y: number,
  z: number,
  elapsedTime: number,
  overrides: Partial<TailKiteState> = {},
): TailKiteState {
  return {
    tailAnchorWorld: { x, y, z },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    kiteCenterWorld: { x, y: y + 0.66, z },
    kiteTopWorld: { x, y: y + 1.32, z },
    kiteFaceNormal: { x: 0, y: 0.25, z: -0.97 },
    kiteClearanceRadius: 0.72,
    kiteBicoAngVel: 0,
    tension: 0.55,
    isPulling: false,
    desbiqueActive: false,
    desbiquePulse: 0,
    elapsedTime,
    ...overrides,
  };
}

function lumaLinear(rgb: readonly [number, number, number]): number {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

test('1. Estradas de terra possuem paletas distintas, naturais e nao esbranquicadas por mapa (Morros preservado)', () => {
  const bairro = DIRT_ROAD_PALETTES.bairro_livre;
  const canavial = DIRT_ROAD_PALETTES.pipao_rabioludo;
  const festival = DIRT_ROAD_PALETTES.festival;

  assert.equal(resolveDirtRoadPaletteVariant('bairro_livre'), 'bairro_livre');
  assert.equal(resolveDirtRoadPaletteVariant('pipao_rabioludo'), 'pipao_rabioludo');
  assert.equal(resolveDirtRoadPaletteVariant('festival'), 'festival');

  // Nenhuma paleta deve ficar esbranquicada em RGB linear
  for (const [name, pal] of [
    ['bairro_livre', bairro],
    ['pipao_rabioludo', canavial],
    ['festival', festival],
  ] as const) {
    assert.ok(
      lumaLinear(pal.brownEarth) < 0.16 && lumaLinear(pal.beigeDust) < 0.22,
      `${name} deve manter terra natural sem ficar branca`,
    );
    assert.ok(
      pal.brownEarth[0] > pal.brownEarth[1] && pal.brownEarth[1] > pal.brownEarth[2],
      `${name} deve ter tom terroso natural (R > G > B)`,
    );
    assert.ok(
      lumaLinear(pal.rutCompacted) < lumaLinear(pal.brownEarth),
      `${name} deve manter trilhos de pneu mais escuros que o centro`,
    );
    assert.ok(pal.texBoost <= 1.2, `${name} nao deve estourar brilho da textura`);
  }

  // Canavial deve ser mais marrom-avermelhado (maior razao R/G) que Bairro e Festival
  const ratioRed = (rgb: readonly [number, number, number]) => rgb[0] / rgb[1];
  assert.ok(
    ratioRed(canavial.brownEarth) > ratioRed(bairro.brownEarth) + 0.4,
    'Canavial deve ser claramente mais avermelhado (terra roxa)',
  );
  assert.ok(
    ratioRed(canavial.brownEarth) > ratioRed(festival.brownEarth) + 0.4,
    'Canavial deve ser mais avermelhado que Festival',
  );

  // Bairro + Favela e Festival devem ser distintos entre si
  assert.notDeepEqual(bairro.brownEarth, festival.brownEarth);
  assert.ok(
    lumaLinear(festival.beigeDust) > lumaLinear(bairro.beigeDust),
    'Festival deve usar bege/marrom levemente mais claro e quente que Bairro+Favela',
  );

  // Cache key do shader precisa ser distinta por mapa para evitar reutilizar cor de outro mapa
  const mBairro = applyMorrosStyleDirtRoadShader(new THREE.MeshStandardMaterial(), 'bairro_livre');
  const mCanavial = applyMorrosStyleDirtRoadShader(new THREE.MeshStandardMaterial(), 'pipao_rabioludo');
  const mFestival = applyMorrosStyleDirtRoadShader(new THREE.MeshStandardMaterial(), 'festival');
  assert.notEqual(mBairro.customProgramCacheKey(), mCanavial.customProgramCacheKey());
  assert.notEqual(mBairro.customProgramCacheKey(), mFestival.customProgramCacheKey());
  assert.notEqual(mCanavial.customProgramCacheKey(), mFestival.customProgramCacheKey());
  mBairro.dispose();
  mCanavial.dispose();
  mFestival.dispose();
});

test('2. Terreno da favela troca cinza escuro por mistura natural de grama gasta e terra marrom', () => {
  let grassLike = 0;
  let earthLike = 0;
  let greyLike = 0;
  let total = 0;
  const rgb: [number, number, number] = [0, 0, 0];

  for (let x = -60; x <= 60; x += 6) {
    for (let z = -170; z <= 45; z += 8) {
      const ny = 0.85 + 0.12 * Math.sin(x * 0.08 + z * 0.06);
      computeFavelaGroundRgb(x, z, ny, rgb);
      total++;
      const [r, g, b] = rgb;
      assert.ok(r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1);
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (chroma < 0.05) greyLike++;
      if (g > r + 0.02 && g > b + 0.05) grassLike++;
      if (r >= g - 0.01 && r > b + 0.05) earthLike++;
    }
  }

  assert.equal(greyLike, 0, 'Nenhum ponto do chao da favela deve permanecer cinza neutro escuro');
  assert.ok(grassLike / total > 0.12, 'Favela deve ter areas visiveis de grama gasta natural');
  assert.ok(earthLike / total > 0.15, 'Favela deve ter areas visiveis de terra marrom exposta');
});

for (const lengthMeters of [20, 30, 40, 50] as const) {
  test(`3-6. Rabiola ${lengthMeters}m: suavidade, sem chicoteada excessiva, fitinhas conectadas e sem atravessar pipa`, () => {
    const cfg = resolveTailConfig({
      totalLengthMeters: lengthMeters,
      qualityTier: 'high',
      randomSeed: 300 + lengthMeters,
    });
    const tail = new TailPhysics(cfg);
    const baseAnchor = { x: 0, y: Math.max(24, lengthMeters * 0.9), z: 0 };
    tail.resetAt(baseAnchor, { x: 0, y: -0.25, z: 1 });

    // Estabiliza no vento moderado
    const dt = 1 / 60;
    let t = 0;
    const steadyWind = { x: 1.5, y: 0.15, z: 7.5 };
    for (let i = 0; i < 180; i++) {
      t += dt;
      tail.step(dt, makeKiteState(baseAnchor.x, baseAnchor.y, baseAnchor.z, t, { tension: 0.6 }), steadyWind, flatGround);
    }

    const tipIdx = (tail.spineNodeCount - 1) * 3;
    const prevTipPos = [tail.spinePos[tipIdx], tail.spinePos[tipIdx + 1], tail.spinePos[tipIdx + 2]];
    let maxTipSpeed = 0;
    let maxMidDiff = 0;
    let minKiteDistAfterNode2 = Infinity;

    // Executa puxao forte + tenteios para ambos os lados
    for (let i = 0; i < 240; i++) {
      t += dt;
      const isHardPull = i >= 15 && i < 65;
      const isTenteioLeft = i >= 65 && i < 130;
      const isTenteioRight = i >= 130 && i < 195;

      let ax = baseAnchor.x;
      let ay = baseAnchor.y;
      let az = baseAnchor.z;
      let angVel = 0;
      if (isHardPull) {
        az -= Math.sin(((i - 15) / 50) * Math.PI) * 2.4;
        ay += Math.sin(((i - 15) / 50) * Math.PI) * 1.4;
      } else if (isTenteioLeft) {
        ax -= Math.sin(((i - 65) / 65) * Math.PI * 2) * 1.8;
        angVel = -2.4;
      } else if (isTenteioRight) {
        ax += Math.sin(((i - 130) / 65) * Math.PI * 2) * 1.8;
        angVel = 2.4;
      }

      const kiteState = makeKiteState(ax, ay, az, t, {
        isPulling: isHardPull,
        desbiqueActive: isTenteioLeft || isTenteioRight,
        desbiquePulse: isTenteioLeft || isTenteioRight ? 0.75 : 0,
        kiteBicoAngVel: angVel,
        tension: isHardPull ? 0.9 : 0.65,
      });

      tail.step(dt, kiteState, steadyWind, flatGround);

      const dx = tail.spinePos[tipIdx] - prevTipPos[0];
      const dy = tail.spinePos[tipIdx + 1] - prevTipPos[1];
      const dz = tail.spinePos[tipIdx + 2] - prevTipPos[2];
      const tipSpeed = Math.hypot(dx, dy, dz) / dt;
      if (tipSpeed > maxTipSpeed) maxTipSpeed = tipSpeed;
      prevTipPos[0] = tail.spinePos[tipIdx];
      prevTipPos[1] = tail.spinePos[tipIdx + 1];
      prevTipPos[2] = tail.spinePos[tipIdx + 2];

      // Verifica que a cauda permanece flexivel (desvio lateral natural)
      const midIdx = Math.floor(tail.spineNodeCount * 0.5) * 3;
      const lat = Math.abs(tail.spinePos[midIdx] - ax);
      if (lat > maxMidDiff) maxMidDiff = lat;

      // Checa distancia minima ao corpo da pipa (evita atravessar a seda nos nos iniciais)
      const cx = ax;
      const cy = ay + 0.66;
      const cz = az;
      for (let n = 4; n < Math.min(12, tail.spineNodeCount); n++) {
        const ni = n * 3;
        const d = Math.hypot(tail.spinePos[ni] - cx, tail.spinePos[ni + 1] - cy, tail.spinePos[ni + 2] - cz);
        if (d < minKiteDistAfterNode2) minKiteDistAfterNode2 = d;
      }
    }

    // Sem valores NaN/Infinity e fitinhas conectadas
    for (let i = 0; i < tail.spinePos.length; i++) {
      assert.ok(Number.isFinite(tail.spinePos[i]));
    }
    for (const rb of tail.ribbons) {
      const p0 = rb.anchorNode0 * 3;
      const p1 = rb.anchorNode1 * 3;
      const a = rb.anchorAlpha;
      const expX = tail.spinePos[p0] + (tail.spinePos[p1] - tail.spinePos[p0]) * a;
      const expY = tail.spinePos[p0 + 1] + (tail.spinePos[p1 + 1] - tail.spinePos[p0 + 1]) * a;
      const expZ = tail.spinePos[p0 + 2] + (tail.spinePos[p1 + 2] - tail.spinePos[p0 + 2]) * a;
      assert.ok(
        Math.hypot(rb.pos[0] - expX, rb.pos[1] - expY, rb.pos[2] - expZ) < 1e-3,
        'Fitinha deve permanecer conectada a corda central',
      );
    }

    // Limite de chicoteada: ponta nao dispara para velocidades absurdas (antigo era ate 46 m/s)
    assert.ok(
      maxTipSpeed < 22,
      `Rabiola ${lengthMeters}m apresentou chicoteada excessiva na ponta (${maxTipSpeed.toFixed(2)} m/s)`,
    );
    assert.ok(maxMidDiff > 0.2, `Rabiola ${lengthMeters}m deve manter flexibilidade lateral natural`);
    assert.ok(
      minKiteDistAfterNode2 > 0.45,
      `Rabiola ${lengthMeters}m nao deve atravessar o corpo da pipa (dist=${minKiteDistAfterNode2.toFixed(2)})`,
    );
  });
}

test('7-9. Puxoes suaves/fortes, tenteios dos dois lados e ventos variados (calmo, medio, forte) sem oscilacao infinita', () => {
  const cfg = resolveTailConfig({ totalLengthMeters: 30, qualityTier: 'high', randomSeed: 999 });
  const winds = [
    { label: 'calmo', vec: { x: 0.4, y: 0.0, z: 1.5 } },
    { label: 'medio', vec: { x: 1.2, y: 0.1, z: 7.0 } },
    { label: 'forte', vec: { x: 2.5, y: 0.2, z: 13.5 } },
  ];

  for (const w of winds) {
    const tail = new TailPhysics(cfg);
    const anchor = { x: 0, y: 38, z: 0 };
    tail.resetAt(anchor, { x: 0, y: -0.2, z: 1 });
    const dt = 1 / 60;
    let t = 0;

    // Estabiliza no vento
    for (let i = 0; i < 120; i++) {
      t += dt;
      tail.step(dt, makeKiteState(anchor.x, anchor.y, anchor.z, t), w.vec, flatGround);
    }

    // Puxao suave seguido de puxao forte + tenteios esq/dir
    const tipIdx = (tail.spineNodeCount - 1) * 3;
    let peakPostImpulse = 0;
    let lateAfterDecay = 0;
    const prev = [tail.spinePos[tipIdx], tail.spinePos[tipIdx + 1], tail.spinePos[tipIdx + 2]];

    for (let i = 0; i < 220; i++) {
      t += dt;
      let ax = anchor.x;
      let az = anchor.z;
      let isPulling = false;
      let desbique = false;
      let angVel = 0;

      if (i < 30) {
        // Puxao suave
        az -= Math.sin((i / 30) * Math.PI) * 0.7;
        isPulling = true;
      } else if (i < 60) {
        // Puxao forte
        az -= Math.sin(((i - 30) / 30) * Math.PI) * 2.2;
        isPulling = true;
      } else if (i < 100) {
        // Tenteio esquerda e direita
        ax += Math.sin(((i - 60) / 40) * Math.PI * 2) * 1.9;
        desbique = true;
        angVel = Math.cos(((i - 60) / 40) * Math.PI * 2) * 2.5;
      }

      tail.step(
        dt,
        makeKiteState(ax, anchor.y, az, t, {
          isPulling,
          desbiqueActive: desbique,
          desbiquePulse: desbique ? 0.7 : 0,
          kiteBicoAngVel: angVel,
        }),
        w.vec,
        flatGround,
      );

      const spd =
        Math.hypot(
          tail.spinePos[tipIdx] - prev[0],
          tail.spinePos[tipIdx + 1] - prev[1],
          tail.spinePos[tipIdx + 2] - prev[2],
        ) / dt;
      prev[0] = tail.spinePos[tipIdx];
      prev[1] = tail.spinePos[tipIdx + 1];
      prev[2] = tail.spinePos[tipIdx + 2];

      if (i < 110 && spd > peakPostImpulse) peakPostImpulse = spd;
      if (i >= 180 && spd > lateAfterDecay) lateAfterDecay = spd;
    }

    assert.ok(Number.isFinite(peakPostImpulse) && Number.isFinite(lateAfterDecay));
    assert.ok(
      peakPostImpulse < 22,
      `Vento ${w.label}: velocidade de pico da ponta alta demais (${peakPostImpulse.toFixed(2)} m/s)`,
    );
    assert.ok(
      lateAfterDecay < Math.max(4.5, peakPostImpulse * 0.65),
      `Vento ${w.label}: ponta nao amortizou apos o impulso (pico=${peakPostImpulse.toFixed(2)}, final=${lateAfterDecay.toFixed(2)})`,
    );
  }
});
