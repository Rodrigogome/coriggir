import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  getEquippedReelPerformanceStats,
  getManivelaShopSpecById,
  MANIVELA_SHOP_CATALOG,
} from './manivelaCatalog';
import { buildCustomManivela } from './manivelaModels';
import {
  buyCarretilhaFromShop,
  buyManivelaFromShop,
  createInitialInventoryState,
  equipGearItem,
  unequipManivela,
} from './kiteInventory';
import { FirstPersonRig } from './firstPersonRig';
import { createInitialKiteState, stepKitePhysics } from './kitePhysics';
import { createInitialPlayerState } from './physics';

test('1. All 36 Manivela catalog entries have valid prices (R$150-R$280), progressive stats, and generated PNG assets on disk', () => {
  assert.equal(MANIVELA_SHOP_CATALOG.length, 36);
  const ids = new Set<string>();
  const publicRoot = path.resolve(process.cwd(), 'public');

  for (const spec of MANIVELA_SHOP_CATALOG) {
    assert.ok(!ids.has(spec.id), `Duplicate manivela id: ${spec.id}`);
    ids.add(spec.id);
    assert.ok(
      spec.price >= 150 && spec.price <= 280,
      `Expected price in R$ 150..280 for ${spec.id}, got ${spec.price}`,
    );
    assert.ok(spec.reelSpeedMultiplier >= 1.15 && spec.reelSpeedMultiplier <= 2.0);
    assert.ok(spec.pullResponseMultiplier >= 1.1 && spec.pullResponseMultiplier <= 1.8);

    for (const relUrl of [spec.thumbnailUrl, spec.discTextureUrl, spec.bladeTextureUrl]) {
      const fullPath = path.join(publicRoot, relUrl.replace(/^\/+/, ''));
      assert.ok(fs.existsSync(fullPath), `Missing asset on disk: ${fullPath}`);
      assert.ok(fs.statSync(fullPath).size > 500, `Asset file looks empty: ${fullPath}`);
    }
  }

  const cheapest = MANIVELA_SHOP_CATALOG[0];
  const priciest = MANIVELA_SHOP_CATALOG[MANIVELA_SHOP_CATALOG.length - 1];
  assert.ok(priciest.price > cheapest.price);
  assert.ok(priciest.reelSpeedMultiplier > cheapest.reelSpeedMultiplier);
  assert.ok(priciest.pullResponseMultiplier > cheapest.pullResponseMultiplier);
});

test('2. Buying, equipping, and unequipping Manivelas updates inventory mutually exclusively with Carretilhas', () => {
  let inv = createInitialInventoryState();
  inv.coins = 500;

  const spec = getManivelaShopSpecById('manivela-brasil-ouro');
  assert.ok(spec);

  const buyRes = buyManivelaFromShop(inv, spec.id);
  assert.equal(buyRes.error, null);
  assert.equal(buyRes.boughtGearId, spec.id);
  inv = buyRes.state;
  assert.equal(inv.coins, 500 - spec.price);
  assert.equal(inv.equippedManivelaId, spec.id);
  assert.equal(inv.equippedCarretilhaId, null);

  // Unequip manivela -> bare hands
  inv = unequipManivela(inv);
  assert.equal(inv.equippedManivelaId, null);
  assert.equal(inv.equippedCarretilhaId, null);

  // Equip carretilha -> clears manivela; re-equip manivela -> clears carretilha
  const carBuy = buyCarretilhaFromShop(inv, 'carretilha-sorriso-ouro');
  inv = carBuy.state;
  assert.equal(inv.equippedCarretilhaId, 'carretilha-sorriso-ouro');
  assert.equal(inv.equippedManivelaId, null);

  inv = equipGearItem(inv, spec.id);
  assert.equal(inv.equippedManivelaId, spec.id);
  assert.equal(inv.equippedCarretilhaId, null);
});

test('3. 3D Manivela geometry places stationary lower guide outside blade swing radius and separates wheelGroup from stationaryGroup', () => {
  const spec = getManivelaShopSpecById('manivela-pirata-timao')!;
  const disposables: Array<{ dispose: () => void }> = [];
  const m = buildCustomManivela(spec, disposables, 1.0);
  m.group.updateMatrixWorld(true);

  const guidePos = new THREE.Vector3();
  m.guideAnchor.getWorldPosition(guidePos);
  const guideRadialDist = Math.hypot(guidePos.y, guidePos.z);
  assert.ok(
    guideRadialDist > 0.175,
    `Lower guide eyelet (${guideRadialDist.toFixed(3)}m) must clear 0.168m rotating blades`,
  );

  // Rotating wheelGroup leaves stationaryGroup & guideAnchor completely fixed
  const guideBefore = guidePos.clone();
  const crankBefore = new THREE.Vector3();
  m.crankAnchor.getWorldPosition(crankBefore);

  m.wheelGroup.rotation.x = 1.2;
  m.group.updateMatrixWorld(true);

  const guideAfter = new THREE.Vector3();
  m.guideAnchor.getWorldPosition(guideAfter);
  const crankAfter = new THREE.Vector3();
  m.crankAnchor.getWorldPosition(crankAfter);

  assert.ok(guideBefore.distanceTo(guideAfter) < 1e-6, 'Lower guide must remain stationary');
  assert.ok(crankBefore.distanceTo(crankAfter) > 0.05, 'Crank anchor on wheel must spin');

  m.dispose();
});

test('4. FirstPersonRig with Manivela keeps left grip fixed, spins ONLY wheelGroup on both reel-in and let-out, and guides line cleanly', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);
  rig.setManivelaVariant('manivela-samurai-katana');

  // Reel in (positive reelVelocity & windingDirection = +1)
  kite.reelVelocity = 6.0;
  for (let i = 0; i < 12; i++) {
    rig.update(
      player,
      kite,
      {
        exitPosition: { x: 0, y: 1.3, z: 0 },
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: true,
        windingDirection: 1,
        windingSpeed: 18,
        windingPhase: i * 0.45,
        tension: 0.35,
        remainingLength: kite.lineLength,
      },
      false,
      true,
      i * 0.03,
      0.03,
      false,
      null,
      0.8,
    );
  }
  const snapIn = rig.getSnapshot();
  assert.equal(snapIn.hasManivela, true);
  assert.ok(snapIn.reelInBlend > 0.5, 'Cranking should engage while reeling in with Manivela');
  assert.ok(snapIn.spoolAngle > 1.0, `Wheel should rotate + during reel-in, got ${snapIn.spoolAngle}`);
  const guideDistIn = Math.hypot(
    snapIn.spoolWorld.x - snapIn.cupLipWorld.x,
    snapIn.spoolWorld.y - snapIn.cupLipWorld.y,
    snapIn.spoolWorld.z - snapIn.cupLipWorld.z,
  );
  assert.ok(guideDistIn > 0.02 && guideDistIn < 0.25, 'Spool exit -> lower guide span must stay coherent');

  // Let out (negative reelVelocity / windingDirection = -1)
  kite.reelVelocity = -6.0;
  for (let i = 0; i < 20; i++) {
    rig.update(
      player,
      kite,
      {
        exitPosition: { x: 0, y: 1.3, z: 0 },
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: true,
        windingDirection: -1,
        windingSpeed: -16,
        windingPhase: 4.5 - i * 0.5,
        tension: 0.25,
        remainingLength: kite.lineLength,
      },
      false,
      true,
      0.5 + i * 0.03,
      0.03,
      false,
      null,
      0.7,
    );
  }
  const snapOut = rig.getSnapshot();
  assert.ok(snapOut.reelInBlend > 0.5, 'Manivela wheel should stay actively spun by hand while letting out');
  assert.ok(snapOut.spoolAngle < snapIn.spoolAngle, 'Wheel should spin coherently in reverse when letting out');

  rig.dispose();
});

test('5. Pricier Manivelas provide noticeably faster real line reeling & puxão response in kitePhysics without teleportation', () => {
  const baseStats = getEquippedReelPerformanceStats(null);
  const topStats = getEquippedReelPerformanceStats('manivela-hipnose-psicodelica');
  assert.equal(baseStats.reelSpeedMultiplier, 1.0);
  assert.equal(baseStats.pullResponseMultiplier, 1.0);
  assert.ok(topStats.reelSpeedMultiplier >= 1.75);
  assert.ok(topStats.pullResponseMultiplier >= 1.55);

  const playerBase = createInitialPlayerState();
  const kiteBase = createInitialKiteState(playerBase);
  const playerTop = createInitialPlayerState();
  const kiteTop = createInitialKiteState(playerTop);

  const startLen = kiteBase.lineLength;
  for (let i = 0; i < 15; i++) {
    stepKitePhysics(
      kiteBase,
      playerBase,
      {
        isPulling: true,
        isSpinning: false,
        reelInSteps: i === 0 ? 4 : 0,
        letOutSteps: 0,
        reelSpeedMultiplier: baseStats.reelSpeedMultiplier,
        pullResponseMultiplier: baseStats.pullResponseMultiplier,
      },
      i * 0.016,
      0.016,
      () => 0,
    );
    stepKitePhysics(
      kiteTop,
      playerTop,
      {
        isPulling: true,
        isSpinning: false,
        reelInSteps: i === 0 ? 4 : 0,
        letOutSteps: 0,
        reelSpeedMultiplier: topStats.reelSpeedMultiplier,
        pullResponseMultiplier: topStats.pullResponseMultiplier,
      },
      i * 0.016,
      0.016,
      () => 0,
    );
  }

  const reeledBase = startLen - kiteBase.lineLength;
  const reeledTop = startLen - kiteTop.lineLength;
  assert.ok(reeledTop > reeledBase * 1.3, `Expected Manivela to reel faster (${reeledTop} vs ${reeledBase})`);
  assert.ok(reeledTop < 12, 'Reeling must remain smooth and non-instantaneous');

  const speedBase = Math.hypot(kiteBase.vx, kiteBase.vy, kiteBase.vz);
  const speedTop = Math.hypot(kiteTop.vx, kiteTop.vy, kiteTop.vz);
  assert.ok(speedTop > speedBase * 1.15, `Expected Manivela puxão speed (${speedTop}) > baseline (${speedBase})`);
});

test('6. FirstPersonRig holds Manivela upright with horizontal support bar clear of rotating blades', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);
  rig.setManivelaVariant('manivela-brasil-ouro');

  for (let i = 0; i < 12; i++) {
    rig.update(player, kite, null, false, true, i * 0.03, 0.03);
  }

  const m = rig.manivela!;
  assert.ok(m);
  m.group.updateMatrixWorld(true);

  const worldQuat = new THREE.Quaternion();
  m.group.getWorldQuaternion(worldQuat);
  const wheelUp = new THREE.Vector3(0, 1, 0).applyQuaternion(worldQuat).normalize();
  const wheelAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQuat).normalize();
  const barDirWorld = new THREE.Vector3(0, -0.07, 0.9975).normalize().applyQuaternion(worldQuat).normalize();

  assert.ok(wheelUp.y > 0.92, `Manivela wheel must stand upright in 1st person (wheelUp.y=${wheelUp.y.toFixed(3)})`);
  assert.ok(
    Math.abs(barDirWorld.y) < 0.16 && barDirWorld.z > 0.75,
    `Support bar must sit nearly horizontally fore-aft like real-life reference (${barDirWorld.x.toFixed(2)}, ${barDirWorld.y.toFixed(2)}, ${barDirWorld.z.toFixed(2)})`,
  );
  assert.ok(
    wheelAxis.x > 0.75 && wheelAxis.z > 0.35,
    `Wheel front face must angle smoothly toward camera & right hand (${wheelAxis.x.toFixed(2)}, ${wheelAxis.z.toFixed(2)})`,
  );

  // Left hand handle grip center clears rotating wheel blades plane cleanly along wheel axis
  const wheelCenterWorld = new THREE.Vector3();
  m.wheelGroup.getWorldPosition(wheelCenterWorld);
  const manoplaWorld = m.manoplaLocalCenter.clone().applyMatrix4(m.group.matrixWorld);
  const axialSeparation = wheelCenterWorld.clone().sub(manoplaWorld).dot(wheelAxis);
  const wheelBackHalfWorld = 0.0085 * m.group.scale.x;
  const handleClearanceWorld = axialSeparation - wheelBackHalfWorld;
  assert.ok(
    handleClearanceWorld > 0.025,
    `Left grip bar must clear spinning blades cleanly (${handleClearanceWorld.toFixed(4)}m)`,
  );

  rig.dispose();
});

test('7. Holding LMB with Manivela cranks finger on wheel, genuinely reels line rapidly, boosts puxão, and returns to rest on release', () => {
  const stats = getEquippedReelPerformanceStats('manivela-tigre-selvagem');
  const playerM = createInitialPlayerState();
  const kiteM = createInitialKiteState(playerM);
  kiteM.bicoAngle = 0.65;
  const playerBase = createInitialPlayerState();
  const kiteBase = createInitialKiteState(playerBase);
  kiteBase.bicoAngle = 0.65;

  const rig = new FirstPersonRig(1);
  rig.setManivelaVariant('manivela-tigre-selvagem');

  const startLineLen = kiteM.lineLength;
  let windingPhase = 0;
  const fingerTipPositions: Array<{ x: number; y: number; z: number }> = [];
  const guideStart = new THREE.Vector3();
  const guideEnd = new THREE.Vector3();
  let peakSpeedM = 0;
  let peakSpeedBase = 0;

  // Hold LMB (isPulling = true, ZERO wheel scroll steps) for 28 frames
  for (let i = 0; i < 28; i++) {
    const dt = 0.025;
    stepKitePhysics(
      kiteBase,
      playerBase,
      { isPulling: true, isSpinning: false, reelInSteps: 0, letOutSteps: 0 },
      i * dt,
      dt,
      () => 0,
    );
    stepKitePhysics(
      kiteM,
      playerM,
      {
        isPulling: true,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 0,
        reelSpeedMultiplier: stats.reelSpeedMultiplier,
        pullResponseMultiplier: stats.pullResponseMultiplier,
        isManivelaEquipped: true,
      },
      i * dt,
      dt,
      () => 0,
    );

    peakSpeedM = Math.max(peakSpeedM, Math.hypot(kiteM.vx, kiteM.vy, kiteM.vz));
    peakSpeedBase = Math.max(peakSpeedBase, Math.hypot(kiteBase.vx, kiteBase.vy, kiteBase.vz));

    const wSpeed = Math.min(22.0, Math.abs(kiteM.reelVelocity) * 1.35);
    windingPhase += wSpeed * dt;

    const snap = rig.update(
      playerM,
      kiteM,
      {
        exitPosition: { x: 0, y: 1.3, z: 0 },
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: true,
        windingDirection: 1,
        windingSpeed: wSpeed,
        windingPhase,
        tension: kiteM.tension,
        remainingLength: kiteM.lineLength,
      },
      false,
      true,
      i * dt,
      dt,
    );
    if (i === 18) guideStart.set(snap.cupLipWorld.x, snap.cupLipWorld.y, snap.cupLipWorld.z);
    if (i >= 18) fingerTipPositions.push(snap.rightIndexTipWorld);
    if (i === 27) guideEnd.set(snap.cupLipWorld.x, snap.cupLipWorld.y, snap.cupLipWorld.z);
  }

  // Real rapid line retraction and stronger kite pull without scroll wheel
  assert.ok(
    kiteM.lineLength < startLineLen - 4.0,
    `Holding LMB with Manivela must genuinely reel line in rapidly (${startLineLen} -> ${kiteM.lineLength.toFixed(2)})`,
  );
  assert.equal(kiteBase.lineLength, startLineLen, 'Baseline LMB hold without Manivela does not auto-reel line');
  assert.ok(
    kiteM.reelVelocity > 5.5 && kiteM.reelVelocity < 7.2,
    `Expected slightly-slower calibrated reelVelocity, got ${kiteM.reelVelocity.toFixed(2)}`,
  );
  assert.ok(kiteM.tension > 0.85, `Expected high line tension during crank puxão, got ${kiteM.tension.toFixed(2)}`);

  assert.ok(
    peakSpeedM > peakSpeedBase * 1.15,
    `Manivela crank puxão must accelerate kite faster (${peakSpeedM.toFixed(2)} vs ${peakSpeedBase.toFixed(2)})`,
  );

  // Right index fingertip engages wheel crankAnchor and orbits circularly while guide stays stationary
  const crankSnap = rig.getSnapshot();
  assert.ok(crankSnap.reelInBlend > 0.85, `Expected cranking pose engaged, got ${crankSnap.reelInBlend}`);
  assert.ok(crankSnap.spoolAngle > 5.0, `Expected wheel to spin rapidly, got ${crankSnap.spoolAngle.toFixed(2)} rad`);
  const fingerDist = Math.hypot(
    crankSnap.rightIndexTipWorld.x - crankSnap.crankHoleWorld.x,
    crankSnap.rightIndexTipWorld.y - crankSnap.crankHoleWorld.y,
    crankSnap.rightIndexTipWorld.z - crankSnap.crankHoleWorld.z,
  );
  assert.ok(fingerDist < 0.02, `Right index fingertip must touch crank point on wheel, got ${fingerDist.toFixed(4)}m`);

  const fingerTravel = Math.hypot(
    fingerTipPositions[fingerTipPositions.length - 1].x - fingerTipPositions[0].x,
    fingerTipPositions[fingerTipPositions.length - 1].y - fingerTipPositions[0].y,
    fingerTipPositions[fingerTipPositions.length - 1].z - fingerTipPositions[0].z,
  );
  assert.ok(fingerTravel > 0.04, `Right index fingertip must orbit with spinning wheel (${fingerTravel.toFixed(3)}m)`);
  assert.ok(guideStart.distanceTo(guideEnd) < 0.005, 'Stationary frame & guide eyelet must stay fixed');
  assert.equal(rig.manivela!.stationaryGroup.rotation.x, 0, 'Stationary support structure must never rotate');

  // Release LMB -> wheel stops naturally and hand returns smoothly to rest pose
  const angleAtRelease = crankSnap.spoolAngle;
  for (let i = 0; i < 25; i++) {
    const dt = 0.025;
    stepKitePhysics(
      kiteM,
      playerM,
      {
        isPulling: false,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 0,
        reelSpeedMultiplier: stats.reelSpeedMultiplier,
        pullResponseMultiplier: stats.pullResponseMultiplier,
        isManivelaEquipped: true,
      },
      0.7 + i * dt,
      dt,
      () => 0,
    );
    rig.update(
      playerM,
      kiteM,
      {
        exitPosition: { x: 0, y: 1.3, z: 0 },
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: false,
        windingDirection: 0,
        windingSpeed: 0,
        windingPhase,
        tension: kiteM.tension,
        remainingLength: kiteM.lineLength,
      },
      false,
      true,
      0.7 + i * dt,
      dt,
    );
  }
  const restSnap = rig.getSnapshot();
  assert.ok(restSnap.reelInBlend < 0.15, `Hand should return to rest pose on LMB release, got ${restSnap.reelInBlend}`);
  assert.equal(restSnap.spoolAngle, Math.round(angleAtRelease * 100) / 100, 'Wheel should remain stopped after release');

  rig.dispose();
});
