import { performance } from 'node:perf_hooks';
import * as THREE from 'three';
import { createTail, disposeTail, updateTail, type TailInstance } from '../src/game/kiteRabiola.ts';
import { TAIL_COLOR_PALETTES, TAIL_DEFAULT_CONFIG } from '../src/game/tailConfig.ts';
import { setSharedTailCameraZoom } from '../src/game/TailRenderer.ts';
import { WorldObstacleSnagIndex } from '../src/game/obstacleSnag.ts';
import { buildNeighborhoodData, setActiveWorldMap, surfaceHeightAt } from '../src/game/worldLayout.ts';

interface BenchStats {
  name: string;
  frames: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  spikesOver16ms: number;
  estimatedMaxFps: number;
  heapDeltaKb: number;
  obsResolveCallsPerFrame: number;
  activeRibbonsRendered: number;
  totalRibbons: number;
}

function measureScenario(
  name: string,
  frames: number,
  warmup: number,
  stepFn: (frame: number, t: number) => void,
  statsFn?: () => { obsCalls: number; renderedRibbons: number; totalRibbons: number },
): BenchStats {
  const dt = 1 / 60;
  for (let i = 0; i < warmup; i++) {
    stepFn(i, i * dt);
  }
  if (typeof globalThis.gc === 'function') globalThis.gc();
  const memBefore = process.memoryUsage().heapUsed;
  const times: number[] = new Array(frames);
  let totalObs = 0;
  let lastRendered = 0;
  let lastTotal = 0;

  for (let i = 0; i < frames; i++) {
    const f = warmup + i;
    const t0 = performance.now();
    stepFn(f, f * dt);
    times[i] = performance.now() - t0;
    if (statsFn) {
      const s = statsFn();
      totalObs += s.obsCalls;
      lastRendered = s.renderedRibbons;
      lastTotal = s.totalRibbons;
    }
  }
  const memAfter = process.memoryUsage().heapUsed;
  const sorted = [...times].sort((a, b) => a - b);
  const sum = times.reduce((a, b) => a + b, 0);
  const avgMs = sum / frames;
  const p95Ms = sorted[Math.min(frames - 1, Math.floor(frames * 0.95))];
  const maxMs = sorted[frames - 1];
  const spikesOver16ms = times.filter((t) => t > 16.67).length;

  return {
    name,
    frames,
    avgMs: Number(avgMs.toFixed(3)),
    p95Ms: Number(p95Ms.toFixed(3)),
    maxMs: Number(maxMs.toFixed(3)),
    spikesOver16ms,
    estimatedMaxFps: Number((1000 / Math.max(0.001, avgMs)).toFixed(1)),
    heapDeltaKb: Number(((memAfter - memBefore) / 1024).toFixed(1)),
    obsResolveCallsPerFrame: Number((totalObs / frames).toFixed(1)),
    activeRibbonsRendered: lastRendered,
    totalRibbons: lastTotal,
  };
}

function wrapObstacleResolver(idx: WorldObstacleSnagIndex) {
  let calls = 0;
  const base = idx.rabiolaResolver;
  const wrapped = {
    beginRegion: base.beginRegion
      ? (
          minX: number,
          minY: number,
          minZ: number,
          maxX: number,
          maxY: number,
          maxZ: number,
        ) => base.beginRegion!(minX, minY, minZ, maxX, maxY, maxZ)
      : undefined,
    endRegion: base.endRegion ? () => base.endRegion!() : undefined,
    hasNearbyObstacle: base.hasNearbyObstacle
      ? (x: number, y: number, z: number, radius: number) =>
          base.hasNearbyObstacle!(x, y, z, radius)
      : undefined,
    resolvePoint(
      x: number,
      y: number,
      z: number,
      px: number,
      py: number,
      pz: number,
      r: number,
      out: any,
      skipSoft?: boolean,
    ) {
      calls++;
      return base.resolvePoint(x, y, z, px, py, pz, r, out, skipSoft);
    },
    resolveSegment: base.resolveSegment
      ? (
          ax: number,
          ay: number,
          az: number,
          bx: number,
          by: number,
          bz: number,
          pax: number,
          pay: number,
          paz: number,
          pbx: number,
          pby: number,
          pbz: number,
          r: number,
          lockA: boolean,
          out: any,
          skipSoft?: boolean,
        ) => {
          calls++;
          return base.resolveSegment!(
            ax,
            ay,
            az,
            bx,
            by,
            bz,
            pax,
            pay,
            paz,
            pbx,
            pby,
            pbz,
            r,
            lockA,
            out,
            skipSoft,
          );
        }
      : undefined,
  };
  return {
    resolver: wrapped,
    resetCalls() {
      const c = calls;
      calls = 0;
      return c;
    },
  };
}

function renderedRibbonsApprox(tail: TailInstance): number {
  const geo = tail.renderer.ribbonGeo;
  if (!geo) return 0;
  // Approximate from drawRange: trisPerRibbon * 3 indices per full ribbon (or fewer if segStride>1)
  return geo.drawRange.count;
}

setActiveWorldMap(null);
const worldData = buildNeighborhoodData();
const obsIndex = new WorldObstacleSnagIndex({
  houses: worldData.houses,
  poles: worldData.poles,
  walls: worldData.walls,
  trees: worldData.trees,
  props: worldData.props,
  powerWireSpans: worldData.powerWireSpans,
  groundHeightFn: surfaceHeightAt,
});

const dt = 1 / 60;
const results: BenchStats[] = [];

// Scenario 1: Pipa no alto com rabiola totalmente estendida (80m e 50m)
for (const len of [50, 80, 100]) {
  const tail = createTail({
    totalLengthMeters: len,
    colorPalette: TAIL_COLOR_PALETTES.carnival,
    randomSeed: 101 + len,
  });
  tail.physics.resetAt({ x: 0, y: 145, z: 0 }, { x: 0, y: -0.1, z: 1 });
  const obsWrap = wrapObstacleResolver(obsIndex);
  const cam = { x: 0, y: 1.6, z: -25 };
  const state = {
    tailAnchorWorld: { x: 0, y: 145, z: 0 },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    kiteCenterWorld: { x: 0, y: 145.66, z: 0 },
    kiteTopWorld: { x: 0, y: 146.32, z: 0 },
    kiteFaceNormal: { x: 0, y: 0.25, z: -0.97 },
    kiteClearanceRadius: 0.58,
    tension: 0.85,
    isPulling: false,
    desbiqueActive: false,
    desbiquePulse: 0,
    elapsedTime: 0,
    obstacleResolver: obsWrap.resolver,
  };
  const wind = { x: 1.5, y: 0.2, z: 9.5 };
  results.push(
    measureScenario(
      `1. High Kite Extended (${len}m, y=145m)`,
      240,
      120,
      (_f, t) => {
        state.tailAnchorWorld.x = Math.sin(t * 0.7) * 2.5;
        state.tailAnchorWorld.y = 145 + Math.cos(t * 0.5) * 1.2;
        state.kiteCenterWorld.x = state.tailAnchorWorld.x;
        state.kiteCenterWorld.y = state.tailAnchorWorld.y + 0.66;
        state.kiteTopWorld.x = state.tailAnchorWorld.x;
        state.kiteTopWorld.y = state.tailAnchorWorld.y + 1.32;
        state.elapsedTime = t;
        updateTail(tail, dt, state, wind, surfaceHeightAt, null, cam);
      },
      () => ({
        obsCalls: obsWrap.resetCalls(),
        renderedRibbons: renderedRibbonsApprox(tail),
        totalRibbons: tail.physics.ribbons.length,
      }),
    ),
  );
  disposeTail(tail);
}

// Scenario 2: Pipa próxima do jogador (20m, y=14m)
{
  const tail = createTail({ totalLengthMeters: 20, randomSeed: 202 });
  tail.physics.resetAt({ x: 0, y: 14, z: 0 }, { x: 0, y: -0.2, z: 1 });
  const obsWrap = wrapObstacleResolver(obsIndex);
  const cam = { x: 0, y: 1.6, z: -12 };
  const state = {
    tailAnchorWorld: { x: 0, y: 14, z: 0 },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    kiteCenterWorld: { x: 0, y: 14.66, z: 0 },
    kiteTopWorld: { x: 0, y: 15.32, z: 0 },
    kiteFaceNormal: { x: 0, y: 0.25, z: -0.97 },
    kiteClearanceRadius: 0.58,
    tension: 0.7,
    isPulling: false,
    elapsedTime: 0,
    obstacleResolver: obsWrap.resolver,
  };
  results.push(
    measureScenario(
      '2. Near Player Kite (20m, y=14m, dist=17m)',
      240,
      90,
      (_f, t) => {
        state.tailAnchorWorld.x = Math.sin(t * 1.1) * 1.8;
        state.kiteCenterWorld.x = state.tailAnchorWorld.x;
        state.kiteTopWorld.x = state.tailAnchorWorld.x;
        state.elapsedTime = t;
        updateTail(tail, dt, state, { x: 1.2, y: 0.1, z: 7.5 }, surfaceHeightAt, null, cam);
      },
      () => ({
        obsCalls: obsWrap.resetCalls(),
        renderedRibbons: renderedRibbonsApprox(tail),
        totalRibbons: tail.physics.ribbons.length,
      }),
    ),
  );
  disposeTail(tail);
}

// Scenario 3: Pipa distante (50m, dist=220m)
{
  const tail = createTail({ totalLengthMeters: 50, randomSeed: 303 });
  tail.physics.resetAt({ x: 140, y: 95, z: 140 }, { x: 0, y: -0.15, z: 1 });
  const obsWrap = wrapObstacleResolver(obsIndex);
  const cam = { x: 0, y: 1.6, z: 0 };
  const state = {
    tailAnchorWorld: { x: 140, y: 95, z: 140 },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    kiteCenterWorld: { x: 140, y: 95.66, z: 140 },
    kiteTopWorld: { x: 140, y: 96.32, z: 140 },
    kiteFaceNormal: { x: 0, y: 0.25, z: -0.97 },
    kiteClearanceRadius: 0.58,
    tension: 0.75,
    elapsedTime: 0,
    obstacleResolver: obsWrap.resolver,
  };
  results.push(
    measureScenario(
      '3. Distant Player Kite (50m, dist=220m)',
      240,
      90,
      (_f, t) => {
        state.tailAnchorWorld.x = 140 + Math.sin(t * 0.8) * 2.0;
        state.kiteCenterWorld.x = state.tailAnchorWorld.x;
        state.kiteTopWorld.x = state.tailAnchorWorld.x;
        state.elapsedTime = t;
        updateTail(tail, dt, state, { x: 1.0, y: 0.1, z: 8.5 }, surfaceHeightAt, null, cam);
      },
      () => ({
        obsCalls: obsWrap.resetCalls(),
        renderedRibbons: renderedRibbonsApprox(tail),
        totalRibbons: tail.physics.ribbons.length,
      }),
    ),
  );
  disposeTail(tail);
}

// Scenario 4 & 5: Player (50m high) + 8 Bots flying simultaneously
{
  const obsWrap = wrapObstacleResolver(obsIndex);
  const playerTail = createTail({ totalLengthMeters: 50, randomSeed: 501, performanceProfile: 'player' });
  playerTail.physics.resetAt({ x: 0, y: 110, z: 12 }, { x: 0, y: -0.15, z: 1 });
  const botTails = Array.from({ length: 8 }, (_, idx) => {
    const len = 8 + (idx % 4) * 5;
    const t = createTail({ totalLengthMeters: len, randomSeed: 600 + idx, performanceProfile: 'bot' });
    t.physics.resetAt({ x: -80 + idx * 24, y: 24 + (idx % 3) * 18, z: 45 + idx * 15 }, { x: 0, y: -0.15, z: 1 });
    return t;
  });
  const cam = { x: 0, y: 1.6, z: -12 };
  const state = {
    tailAnchorWorld: { x: 0, y: 110, z: 12 },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    kiteCenterWorld: { x: 0, y: 110.66, z: 12 },
    kiteTopWorld: { x: 0, y: 111.32, z: 12 },
    kiteFaceNormal: { x: 0, y: 0.25, z: -0.97 },
    kiteClearanceRadius: 0.58,
    tension: 0.72,
    elapsedTime: 0,
    obstacleResolver: obsWrap.resolver,
  };
  results.push(
    measureScenario(
      '4&5. Player (50m high) + 8 Bots Simultaneous',
      240,
      90,
      (_f, t) => {
        state.tailAnchorWorld.x = Math.sin(t * 0.9) * 3;
        state.tailAnchorWorld.y = 110;
        state.tailAnchorWorld.z = 12;
        state.kiteCenterWorld.x = state.tailAnchorWorld.x;
        state.kiteCenterWorld.y = 110.66;
        state.kiteCenterWorld.z = 12;
        state.kiteTopWorld.x = state.tailAnchorWorld.x;
        state.kiteTopWorld.y = 111.32;
        state.kiteTopWorld.z = 12;
        state.elapsedTime = t;
        updateTail(playerTail, dt, state, { x: 1.2, y: 0.1, z: 8.5 }, surfaceHeightAt, null, cam);
        for (let b = 0; b < botTails.length; b++) {
          const bx = -80 + b * 24 + Math.sin(t + b) * 1.5;
          const by = 24 + (b % 3) * 18;
          const bz = 45 + b * 15;
          state.tailAnchorWorld.x = bx;
          state.tailAnchorWorld.y = by;
          state.tailAnchorWorld.z = bz;
          state.kiteCenterWorld.x = bx;
          state.kiteCenterWorld.y = by + 0.66;
          state.kiteCenterWorld.z = bz;
          state.kiteTopWorld.x = bx;
          state.kiteTopWorld.y = by + 1.32;
          state.kiteTopWorld.z = bz;
          updateTail(botTails[b], dt, state, { x: 1.0, y: 0.1, z: 7.5 }, surfaceHeightAt, null, cam);
        }
      },
      () => ({
        obsCalls: obsWrap.resetCalls(),
        renderedRibbons: renderedRibbonsApprox(playerTail),
        totalRibbons: playerTail.physics.ribbons.length + botTails.reduce((s, b) => s + b.physics.ribbons.length, 0),
      }),
    ),
  );
  disposeTail(playerTail);
  botTails.forEach(disposeTail);
}

// Scenario 6: Rabiolas brushing near trees & wires
{
  const broadleaf = worldData.trees.find((t) => t.kind !== 'palm')!;
  const treeIdx = new WorldObstacleSnagIndex({ trees: [broadleaf], groundHeightFn: surfaceHeightAt });
  const obsWrap = wrapObstacleResolver(treeIdx);
  const tail = createTail({ totalLengthMeters: 20, randomSeed: 707 });
  const anchor = { x: broadleaf.x, y: broadleaf.baseY + 7.5, z: broadleaf.z - 2.5 };
  tail.physics.resetAt(anchor, { x: 0, y: -0.1, z: 1 });
  const cam = { x: broadleaf.x - 10, y: broadleaf.baseY + 2, z: broadleaf.z - 10 };
  const state = {
    tailAnchorWorld: { ...anchor },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    kiteCenterWorld: { x: anchor.x, y: anchor.y + 0.66, z: anchor.z },
    kiteTopWorld: { x: anchor.x, y: anchor.y + 1.32, z: anchor.z },
    kiteFaceNormal: { x: 0, y: 0.25, z: -0.97 },
    kiteClearanceRadius: 0.58,
    elapsedTime: 0,
    obstacleResolver: obsWrap.resolver,
  };
  results.push(
    measureScenario(
      '6. Rabiola Brushing Broadleaf Tree (20m)',
      240,
      90,
      (_f, t) => {
        state.tailAnchorWorld.x = broadleaf.x + Math.sin(t * 0.9) * 2.2;
        state.kiteCenterWorld.x = state.tailAnchorWorld.x;
        state.kiteTopWorld.x = state.tailAnchorWorld.x;
        state.elapsedTime = t;
        updateTail(tail, dt, state, { x: 0.6, y: -0.05, z: 4.5 }, surfaceHeightAt, null, cam);
      },
      () => ({
        obsCalls: obsWrap.resetCalls(),
        renderedRibbons: renderedRibbonsApprox(tail),
        totalRibbons: tail.physics.ribbons.length,
      }),
    ),
  );
  disposeTail(tail);
}

// Scenario 7: Intense pulls (puxões) and tenteios (40m near kite)
{
  const tail = createTail({ totalLengthMeters: 40, randomSeed: 808 });
  tail.physics.resetAt({ x: 0, y: 22, z: 0 }, { x: 0, y: -0.2, z: 1 });
  const obsWrap = wrapObstacleResolver(obsIndex);
  const cam = { x: 0, y: 1.6, z: -15 };
  const state = {
    tailAnchorWorld: { x: 0, y: 22, z: 0 },
    kiteVelocity: { x: 0, y: 0, z: 0 },
    kiteCenterWorld: { x: 0, y: 22.66, z: 0 },
    kiteTopWorld: { x: 0, y: 23.32, z: 0 },
    kiteFaceNormal: { x: 0, y: 0.25, z: -0.97 },
    kiteClearanceRadius: 0.58,
    kiteBicoAngVel: 6.2,
    tension: 0.95,
    isPulling: true,
    desbiqueActive: true,
    desbiquePulse: 0.85,
    elapsedTime: 0,
    obstacleResolver: obsWrap.resolver,
  };
  results.push(
    measureScenario(
      '7. Intense Pulls & Tenteios (40m near)',
      240,
      90,
      (f, t) => {
        const kx = Math.sin(t * 14.0) * 1.6;
        const ky = 22 + Math.cos(t * 10.5) * 0.9;
        const kz = Math.sin(t * 7.0) * 0.4;
        state.tailAnchorWorld.x = kx;
        state.tailAnchorWorld.y = ky;
        state.tailAnchorWorld.z = kz;
        state.kiteCenterWorld.x = kx;
        state.kiteCenterWorld.y = ky + 0.66;
        state.kiteCenterWorld.z = kz;
        state.kiteTopWorld.x = kx;
        state.kiteTopWorld.y = ky + 1.32;
        state.kiteTopWorld.z = kz;
        state.kiteVelocity.x = Math.cos(t * 14.0) * 22.4;
        state.kiteVelocity.y = -Math.sin(t * 10.5) * 9.45;
        state.isPulling = f % 24 < 12;
        state.elapsedTime = t;
        updateTail(tail, dt, state, { x: 1.2, y: 0.2, z: 9.0 }, surfaceHeightAt, null, cam);
      },
      () => ({
        obsCalls: obsWrap.resetCalls(),
        renderedRibbons: renderedRibbonsApprox(tail),
        totalRibbons: tail.physics.ribbons.length,
      }),
    ),
  );
  disposeTail(tail);
}

setSharedTailCameraZoom(1.0);
console.log(JSON.stringify(results, null, 2));
