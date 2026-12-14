import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildAluminumCarretilha,
  buildClothSleeveGeometry,
  buildSeamlessArmAndPalmGeometry,
  createInitialRigState,
  FirstPersonRig,
  stepFirstPersonRigState,
} from './firstPersonRig';
import { KiteLineSimulation } from './kiteLine';
import { createInitialKiteState, loseKite, stepKitePhysics } from './kitePhysics';
import { createInitialPlayerState } from './physics';
import { getBotCarretilhaVariantById } from './botCarretilha';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import { getCarretilhaShopSpecById } from './shopCatalog';

test('1. seamless arm+palm geometry has continuous lofted rings behind eye plane and cloth sleeve cuff/folds', () => {
  const armGeo = buildSeamlessArmAndPalmGeometry('right');
  const posAttr = armGeo.getAttribute('position');
  assert.ok(posAttr.count > 180, 'Expected multi-ring seamless lofted arm+palm geometry');

  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const z = posAttr.getZ(i);
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  assert.ok(minZ < -0.05, 'Knuckle edge extends forward cleanly');
  assert.ok(maxZ >= 0.45, 'Upper forearm extends well behind eye plane so no floating bicep appears');

  const sleeve = buildClothSleeveGeometry('left');
  assert.ok(sleeve.sleeveGeo.getAttribute('position').count > 100);
  assert.ok(sleeve.cuffGeo.getAttribute('position').count > 60);

  armGeo.dispose();
  sleeve.sleeveGeo.dispose();
  sleeve.cuffGeo.dispose();
});

test('2. right hand animates Dando Linha (palm turns upward + cupped conchinha) vs sideways Desbique/Puxão', () => {
  const st = createInitialRigState(0, 0.25);

  // Baseline Desbique pose (palm sideways)
  for (let i = 0; i < 20; i++) {
    stepFirstPersonRigState(st, {
      playerYaw: 0,
      playerPitch: 0.25,
      walkDistance: 0,
      isGrounded: true,
      isSprinting: false,
      kiteMode: 'flying',
      isPulling: false,
      desbiqueActive: true,
      desbiquePulse: 0.4,
      tension: 0.15,
      reelVelocity: 0,
      letOutSlack: 0,
      windingPhase: 0,
      windingSpeed: 0,
      isZooming: false,
      elapsedTime: i * 0.03,
      dt: 0.03,
    });
  }
  const baseRollDeg = st.rightPalmRollDeg;
  assert.ok(baseRollDeg < 25, `Expected sideways palm during Desbique, got ${baseRollDeg}°`);
  assert.ok(st.cuppedAmount < 0.05);

  // Giving line (Scroll Up -> negative reelVelocity & positive letOutSlack)
  for (let i = 0; i < 25; i++) {
    stepFirstPersonRigState(st, {
      playerYaw: 0,
      playerPitch: 0.25,
      walkDistance: 0,
      isGrounded: true,
      isSprinting: false,
      kiteMode: 'flying',
      isPulling: false,
      desbiqueActive: true,
      desbiquePulse: 0.1,
      tension: 0.12,
      reelVelocity: -8.5,
      letOutSlack: 0.45,
      windingPhase: -i * 0.4,
      windingSpeed: -12,
      isZooming: false,
      elapsedTime: 0.7 + i * 0.03,
      dt: 0.03,
    });
  }
  assert.ok(
    st.rightPalmRollDeg >= 55,
    `Expected palm to rotate skyward during Dando Linha, got ${st.rightPalmRollDeg}°`,
  );
  assert.ok(
    st.cuppedAmount > 0.85,
    `Expected open cupped conchinha pose during Dando Linha, got ${st.cuppedAmount}`,
  );
});

test('3. left carretilha stays horizon-grounded, spins spool with windingPhase, and hands drop out during zoom', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);

  // Steep upward camera pitch (looking high at kite) -> carretilha counter-pitches instead of flipping rigidly 1:1
  for (let i = 0; i < 15; i++) {
    player.pitch = 1.05;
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
        windingPhase: i * 0.6,
        tension: 0.3,
        remainingLength: 14,
      },
      false,
      true,
      i * 0.03,
      0.03,
    );
  }
  const snapNormal = rig.getSnapshot();
  assert.ok(snapNormal.spoolAngle > 5.0, 'Spool angle advances continuously with reel windingPhase');
  assert.ok(rig.state.carretilhaCounterPitch < -0.25, 'Carretilha compensates steep camera pitch');
  assert.ok(Math.abs(snapNormal.zoomDropY) < 0.01);

  // Zoom active -> hands & carretilha lower smoothly out of screen
  for (let i = 0; i < 28; i++) {
    rig.update(player, kite, null, true, true, 1 + i * 0.03, 0.03);
  }
  const snapZoom = rig.getSnapshot();
  assert.ok(
    snapZoom.zoomDropY <= -0.35,
    `Expected hands to exit downward naturally during zoom, got zoomDropY=${snapZoom.zoomDropY}`,
  );

  rig.dispose();
});

test('4. single continuous line threads spool -> aba do copo -> inside right hand -> kite and retracts cleanly on loss', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);
  const snap = rig.update(player, kite, null, false, true, 0.03, 0.03);

  // Carretilha has distinct manopla, cup lip, and spool anchors without collapse
  const disp: Array<{ dispose: () => void }> = [];
  const carretilha = buildAluminumCarretilha(null, disp);
  assert.ok(carretilha.manoplaLocalCenter.x < 0);
  disp.forEach((d) => d.dispose());

  const sim = new KiteLineSimulation(31);
  const guidePoints = [snap.spoolWorld, snap.cupLipWorld];
  const kiteAttach = { x: kite.x, y: kite.y, z: kite.z };
  sim.resetConnected(snap.rightHandLineWorld, kiteAttach, 0.25, guidePoints);

  for (let i = 0; i < 12; i++) {
    sim.step({
      reelExit: snap.rightHandLineWorld,
      guidePoints,
      kiteAttach,
      connectedToKite: true,
      lineLength: kite.lineLength,
      tension: 0.35,
      desbiqueActive: true,
      desbiqueSlack: 0.4,
      desbiquePulse: 0.2,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: kite.windX,
      windY: kite.windY,
      windZ: kite.windZ,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * 0.03,
      dt: 0.03,
      groundHeightFn: () => 0,
    });
  }

  // Node 0 = spool, Node 1 = aba do copo, Node 2 = inside right hand, Node 30 = kiteAttach
  assert.ok(Math.hypot(sim.positions[0] - snap.spoolWorld.x, sim.positions[1] - snap.spoolWorld.y, sim.positions[2] - snap.spoolWorld.z) < 1e-4);
  assert.ok(Math.hypot(sim.positions[3] - snap.cupLipWorld.x, sim.positions[4] - snap.cupLipWorld.y, sim.positions[5] - snap.cupLipWorld.z) < 1e-4);
  assert.ok(Math.hypot(sim.positions[6] - snap.rightHandLineWorld.x, sim.positions[7] - snap.rightHandLineWorld.y, sim.positions[8] - snap.rightHandLineWorld.z) < 1e-4);
  const last = (sim.nodeCount - 1) * 3;
  assert.ok(Math.hypot(sim.positions[last] - kiteAttach.x, sim.positions[last + 1] - kiteAttach.y, sim.positions[last + 2] - kiteAttach.z) < 1e-4);

  // Lost kite triggers progressive retraction over aba do copo & spins spool fast
  loseKite(kite);
  sim.beginRetract(kite.lineLength);
  for (let i = 0; i < 15; i++) {
    sim.step({
      reelExit: snap.rightHandLineWorld,
      guidePoints,
      kiteAttach,
      connectedToKite: false,
      lineLength: kite.lineLength,
      tension: 0,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: 0,
      windX: kite.windX,
      windY: kite.windY,
      windZ: kite.windZ,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: 0.5 + i * 0.03,
      dt: 0.03,
      groundHeightFn: () => 0,
    });
  }
  assert.equal(sim.isRetracting, true);
  assert.ok(sim.windingSpeed > 10.0, 'Spool spins rapidly while retracting lost kite line');

  rig.dispose();
});

test('5. reeling in releases line from right hand and inserts right index finger into rotating 5-hole carretilha', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);

  assert.ok(rig.carretilha.crankHoleAnchor !== undefined, 'Expected crankHoleAnchor inside red 5-hole wheel');

  // Reeling in (Scroll Down -> positive reelVelocity)
  const holePositions: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < 24; i++) {
    kite.reelVelocity = 9.0;
    const snap = rig.update(
      player,
      kite,
      {
        exitPosition: { x: 0, y: 1.3, z: 0 },
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: true,
        windingDirection: 1,
        windingSpeed: 12,
        windingPhase: i * 0.45,
        tension: 0.4,
        remainingLength: 13.0,
      },
      false,
      true,
      i * 0.03,
      0.03,
    );
    if (i >= 18) {
      holePositions.push(snap.crankHoleWorld);
    }
  }

  const finalSnap = rig.getSnapshot();
  assert.ok(finalSnap.reelInBlend > 0.85, `Expected high reelInBlend, got ${finalSnap.reelInBlend}`);
  assert.ok(finalSnap.lineReleasedToSpool > 0.9, `Expected right hand to release line, got ${finalSnap.lineReleasedToSpool}`);

  // Index fingertip sits right inside the circular crank hole (< 1.5 cm tolerance)
  const tipHoleDist = Math.hypot(
    finalSnap.rightIndexTipWorld.x - finalSnap.crankHoleWorld.x,
    finalSnap.rightIndexTipWorld.y - finalSnap.crankHoleWorld.y,
    finalSnap.rightIndexTipWorld.z - finalSnap.crankHoleWorld.z,
  );
  assert.ok(tipHoleDist < 0.015, `Expected index tip inside crank hole, got dist=${tipHoleDist.toFixed(4)}m`);

  // Verify the crank hole itself actually orbits around the carretilha axis across frames
  const holeTravel = Math.hypot(
    holePositions[holePositions.length - 1].x - holePositions[0].x,
    holePositions[holePositions.length - 1].y - holePositions[0].y,
    holePositions[holePositions.length - 1].z - holePositions[0].z,
  );
  assert.ok(holeTravel > 0.02, `Expected crank hole to orbit circularly, got travel=${holeTravel.toFixed(4)}m`);

  rig.dispose();
});

test('6. connected carretilha winding speed stays calm and proportional to reelVelocity while keeping finger locked in hole', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);
  const sim = new KiteLineSimulation(31);
  const snap0 = rig.update(player, kite, null, false, true, 0.016, 0.016);
  const guidePoints = [snap0.spoolWorld, snap0.cupLipWorld];
  const kiteAttach = { x: kite.x, y: kite.y, z: kite.z };
  sim.resetConnected(snap0.rightHandLineWorld, kiteAttach, 0.25, guidePoints);

  let maxWindingSpeed = 0;
  let minWindingSpeed = Infinity;
  let prevAngle = 0;
  let totalAngleTurned = 0;

  for (let i = 0; i < 30; i++) {
    const dt = 0.03;
    kite.reelVelocity = 9.2; // standard Scroll ↓ reel speed
    sim.step({
      reelExit: snap0.rightHandLineWorld,
      guidePoints,
      kiteAttach,
      connectedToKite: true,
      lineLength: 14.0 - i * 0.2,
      tension: 0.45,
      desbiqueActive: false,
      desbiqueSlack: 0,
      desbiquePulse: 0,
      isPulling: false,
      letOutSlack: 0,
      reelVelocity: kite.reelVelocity,
      windX: kite.windX,
      windY: kite.windY,
      windZ: kite.windZ,
      kiteVx: 0,
      kiteVy: 0,
      kiteVz: 0,
      elapsedTime: i * dt,
      dt,
      groundHeightFn: () => 0,
    });
    const absSpd = Math.abs(sim.windingSpeed);
    if (absSpd > maxWindingSpeed) maxWindingSpeed = absSpd;
    if (absSpd < minWindingSpeed) minWindingSpeed = absSpd;

    const snap = rig.update(
      player,
      kite,
      {
        exitPosition: snap0.rightHandLineWorld,
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: true,
        windingDirection: sim.windingDirection,
        windingSpeed: sim.windingSpeed,
        windingPhase: sim.windingPhase,
        tension: 0.45,
        remainingLength: 12.0,
      },
      false,
      true,
      i * dt,
      dt,
    );
    if (i > 0) {
      totalAngleTurned += Math.abs(snap.spoolAngle - prevAngle);
    }
    prevAngle = snap.spoolAngle;
  }

  assert.ok(
    minWindingSpeed >= 4.0 && maxWindingSpeed <= 11.5,
    `Expected calm natural windingSpeed (4..11.5 rad/s), got min=${minWindingSpeed.toFixed(2)}, max=${maxWindingSpeed.toFixed(2)}`,
  );
  assert.ok(
    totalAngleTurned > 3.0 && totalAngleTurned < 12.0,
    `Expected smooth continuous crank rotation (~1-2 rev/s), got totalAngleTurned=${totalAngleTurned.toFixed(2)} rad`,
  );

  const finalSnap = rig.getSnapshot();
  const tipHoleDist = Math.hypot(
    finalSnap.rightIndexTipWorld.x - finalSnap.crankHoleWorld.x,
    finalSnap.rightIndexTipWorld.y - finalSnap.crankHoleWorld.y,
    finalSnap.rightIndexTipWorld.z - finalSnap.crankHoleWorld.z,
  );
  assert.ok(tipHoleDist < 0.015, `Index finger stays inside crank hole, got ${tipHoleDist.toFixed(4)}m`);
  rig.dispose();
});

test('7. bareHandLineMode hides carretilha completely, uses both hands to hold line, and animates bare-hand pull on reel-in', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);

  for (let i = 0; i < 20; i++) {
    kite.reelVelocity = 0;
    rig.update(player, kite, null, false, true, i * 0.03, 0.03, true);
  }
  const bareIdleSnap = rig.getSnapshot();
  assert.equal(rig.carretilha.group.visible, false, 'Carretilha must be hidden in bareHandLineMode');
  assert.equal(bareIdleSnap.bareHandMode, true);
  assert.equal(bareIdleSnap.reelInBlend, 0);
  assert.equal(bareIdleSnap.lineReleasedToSpool, 0);

  const handGap = Math.hypot(
    bareIdleSnap.leftHandLineWorld.x - bareIdleSnap.rightHandLineWorld.x,
    bareIdleSnap.leftHandLineWorld.y - bareIdleSnap.rightHandLineWorld.y,
    bareIdleSnap.leftHandLineWorld.z - bareIdleSnap.rightHandLineWorld.z,
  );
  assert.ok(handGap > 0.08 && handGap < 0.65, `Expected natural spacing between two bare hands, got ${handGap.toFixed(3)}m`);

  // Reeling in while bare-handed activates alternating hand pull without bringing back the carretilha
  for (let i = 0; i < 20; i++) {
    kite.reelVelocity = 8.5;
    rig.update(player, kite, null, false, true, 0.7 + i * 0.03, 0.03, true);
  }
  assert.equal(rig.carretilha.group.visible, false, 'Carretilha stays hidden even while reeling bare-handed');
  assert.ok(rig.state.bareReelPullBlend > 0.75, 'Bare-hand reel pull blend activates on Scroll ↓');
  assert.ok(rig.state.bareReelCyclePhase > 1.5, 'Alternating bare-hand reel cycle advances');

  // Exiting bareHandLineMode restores carretilha visibility smoothly
  for (let i = 0; i < 25; i++) {
    kite.reelVelocity = 0;
    rig.update(player, kite, null, false, true, 1.5 + i * 0.03, 0.03, false);
  }
  assert.equal(rig.carretilha.group.visible, true, 'Carretilha returns when bareHandLineMode turns off');
  rig.dispose();
});

test('8. oversized new carretilhas scale up cleanly in first person, preserve finger-in-hole cranking, and support null unequip', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);

  for (const id of [
    'carretilha-brasil-diagonal',
    'carretilha-nogueira-turquesa',
    'carretilha-mandala-purpura',
    'carretilha-tubarao-oceano-g',
  ]) {
    rig.setCarretilhaVariant(id);
    for (let i = 0; i < 22; i++) {
      kite.reelVelocity = 9.0;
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
          windingSpeed: 10,
          windingPhase: i * 0.35,
          tension: 0.35,
          remainingLength: 14,
        },
        false,
        true,
        i * 0.03,
        0.03,
      );
    }
    const snap = rig.getSnapshot();
    assert.equal(rig.carretilha.group.visible, true, `${id} should be visible when equipped`);
    assert.ok(Number.isFinite(snap.spoolWorld.x) && Number.isFinite(snap.cupLipWorld.y));
    const tipHoleDist = Math.hypot(
      snap.rightIndexTipWorld.x - snap.crankHoleWorld.x,
      snap.rightIndexTipWorld.y - snap.crankHoleWorld.y,
      snap.rightIndexTipWorld.z - snap.crankHoleWorld.z,
    );
    assert.ok(
      tipHoleDist < 0.015,
      `${id} finger-in-hole solver must stay locked inside outer crank hole, got ${tipHoleDist.toFixed(4)}m`,
    );
  }

  // Unequipping sets carretilha null cleanly without crashing line or animation updates
  rig.setCarretilhaVariant(null);
  const unequippedSnap = rig.update(player, kite, null, false, true, 1.0, 0.03, true);
  assert.equal(rig.carretilha.group.visible, false);
  assert.equal(unequippedSnap.bareHandMode, true);
  assert.ok(Number.isFinite(unequippedSnap.rightHandLineWorld.x));
  rig.dispose();
});

test('9. carretilha stands upright in first person (never meio deitada), clears left hand cleanly, and spools both reeling in and letting out', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);

  for (const variantId of ['carretilha-vermelha', 'carretilha-brasil-diagonal', 'carretilha-tubarao-oceano-g']) {
    rig.setCarretilhaVariant(variantId);
    for (let i = 0; i < 16; i++) {
      kite.reelVelocity = 0;
      rig.update(player, kite, null, false, true, i * 0.03, 0.03);
    }

    rig.carretilha.group.updateMatrixWorld(true);
    const worldQuat = new THREE.Quaternion();
    rig.carretilha.group.getWorldQuaternion(worldQuat);
    const worldUp = new THREE.Vector3(0, 1, 0).applyQuaternion(worldQuat).normalize();
    const worldAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQuat).normalize();

    assert.ok(
      worldUp.y > 0.92,
      `${variantId} carretilha must stand upright in first person (worldUp.y=${worldUp.y.toFixed(3)})`,
    );
    assert.ok(
      Math.abs(worldAxis.y) < 0.22 && worldAxis.x > 0.65 && worldAxis.z > 0.45,
      `${variantId} spool axis must point horizontally right & toward camera (axis=${worldAxis.x.toFixed(2)},${worldAxis.y.toFixed(2)},${worldAxis.z.toFixed(2)})`,
    );

    // Verify internal wooden grip peg sits completely recessed inside the hollow drum cavity (never protruding past rear rim)
    const invCarretilha = rig.carretilha.group.matrixWorld.clone().invert();
    const minLocalXOf = (obj: THREE.Object3D): number => {
      let minX = Infinity;
      const m = new THREE.Matrix4();
      const v = new THREE.Vector3();
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh && child.geometry?.attributes?.position) {
          m.multiplyMatrices(invCarretilha, child.matrixWorld);
          const pos = child.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(m);
            if (v.x < minX) minX = v.x;
          }
        }
      });
      return minX;
    };
    const rearRimBackLocal = minLocalXOf(rig.carretilha.spoolGroup);
    const handleMesh = rig.carretilha.group.children[0] as THREE.Mesh;
    const handleMinLocalX = minLocalXOf(handleMesh);
    const recessDepthWorld =
      (rig.carretilha.manoplaLocalCenter.x - rearRimBackLocal) * rig.carretilha.group.scale.x;
    assert.ok(
      recessDepthWorld > 0.020 && handleMinLocalX >= rearRimBackLocal - 0.001,
      `${variantId} internal peg must sit recessed inside hollow cavity (recess=${recessDepthWorld.toFixed(4)}m, handleMinX=${handleMinLocalX.toFixed(4)}, rearMinX=${rearRimBackLocal.toFixed(4)})`,
    );
  }

  // Verify reeling in vs letting out both update spoolAngle and preserve upright orientation
  rig.setCarretilhaVariant('carretilha-vermelha');
  kite.reelVelocity = -8.5;
  for (let i = 0; i < 16; i++) {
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
        windingSpeed: -10,
        windingPhase: -i * 0.35,
        tension: 0.2,
        remainingLength: 16 + i * 0.2,
      },
      false,
      true,
      i * 0.03,
      0.03,
    );
  }
  const letOutSnap = rig.getSnapshot();
  assert.ok(letOutSnap.spoolAngle < -1.0, `Letting out must spin spool reverse, got ${letOutSnap.spoolAngle}`);
  assert.ok(letOutSnap.cuppedAmount > 0.7, 'Right hand opens into conchinha while letting out line');

  kite.reelVelocity = 9.0;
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
        windingDirection: 1,
        windingSpeed: 10,
        windingPhase: i * 0.4,
        tension: 0.4,
        remainingLength: 14 - i * 0.2,
      },
      false,
      true,
      1.0 + i * 0.03,
      0.03,
    );
  }
  const reelInSnap = rig.getSnapshot();
  assert.ok(reelInSnap.spoolAngle > 1.0, `Reeling in must advance spool forward, got ${reelInSnap.spoolAngle}`);

  rig.dispose();
});

test('10. enlarged & raised carretilha cranks dedeira pin on LMB hold, reels line in genuinely, and returns smoothly on release', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const rig = new FirstPersonRig(1);
  rig.setCarretilhaVariant('carretilha-sorriso-ouro');

  assert.ok(
    rig.carretilha.group.scale.x >= 0.84,
    `Expected moderately larger carretilha scale >= 0.84, got ${rig.carretilha.group.scale.x}`,
  );

  // Measure raised resting carretilha center height relative to eye level
  for (let i = 0; i < 12; i++) {
    rig.update(player, kite, null, false, true, i * 0.03, 0.03);
  }
  const restSnap = rig.getSnapshot();
  const eyeY = player.y + 1.62;
  assert.ok(
    restSnap.spoolWorld.y - eyeY > -0.175,
    `Expected carretilha slightly raised above bottom HUD bar, got relY=${(restSnap.spoolWorld.y - eyeY).toFixed(4)}`,
  );

  // Holding LMB with Carretilha equipped genuinely reels line in via kitePhysics + cranks dedeira pin
  const startLen = kite.lineLength;
  const sim = new KiteLineSimulation(31);
  sim.resetConnected(
    restSnap.rightHandLineWorld,
    { x: kite.x, y: kite.y, z: kite.z },
    0.25,
    [restSnap.spoolWorld, restSnap.cupLipWorld],
  );
  for (let i = 0; i < 24; i++) {
    stepKitePhysics(
      kite,
      player,
      {
        isPulling: true,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 0,
        isCarretilhaEquipped: true,
      },
      0.4 + i * 0.03,
      0.03,
      () => 0,
    );
    const snapNow = rig.getSnapshot();
    sim.step({
      reelExit: snapNow.rightHandLineWorld,
      guidePoints: [snapNow.spoolWorld, snapNow.cupLipWorld],
      kiteAttach: { x: kite.x, y: kite.y, z: kite.z },
      connectedToKite: true,
      lineLength: kite.lineLength,
      tension: kite.tension,
      desbiqueActive: kite.desbiqueActive,
      desbiqueSlack: kite.desbiqueSlack,
      desbiquePulse: kite.desbiquePulse,
      isPulling: kite.isPulling,
      letOutSlack: kite.letOutSlack,
      reelVelocity: kite.reelVelocity,
      windX: kite.windX,
      windY: kite.windY,
      windZ: kite.windZ,
      kiteVx: kite.vx,
      kiteVy: kite.vy,
      kiteVz: kite.vz,
      elapsedTime: 0.4 + i * 0.03,
      dt: 0.03,
      groundHeightFn: () => 0,
      isCarretilhaEquipped: true,
    });
    rig.update(
      player,
      kite,
      {
        exitPosition: snapNow.rightHandLineWorld,
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: Math.abs(sim.windingSpeed) > 0.05,
        windingDirection: sim.windingDirection,
        windingSpeed: sim.windingSpeed,
        windingPhase: sim.windingPhase,
        tension: kite.tension,
        remainingLength: kite.lineLength,
      },
      false,
      true,
      0.4 + i * 0.03,
      0.03,
    );
  }

  assert.ok(kite.lineLength < startLen - 1.5, `Expected LMB crank pull to reel line in, got ${startLen.toFixed(2)} -> ${kite.lineLength.toFixed(2)}`);
  const crankSnap = rig.getSnapshot();
  assert.ok(crankSnap.reelInBlend > 0.85, `Expected finger cranking dedeira pin during LMB hold, got reelInBlend=${crankSnap.reelInBlend}`);
  assert.ok(crankSnap.spoolAngle > 1.0, `Expected rotating carretilha spool on LMB hold, got spoolAngle=${crankSnap.spoolAngle}`);
  const tipDist = Math.hypot(
    crankSnap.rightIndexTipWorld.x - crankSnap.crankHoleWorld.x,
    crankSnap.rightIndexTipWorld.y - crankSnap.crankHoleWorld.y,
    crankSnap.rightIndexTipWorld.z - crankSnap.crankHoleWorld.z,
  );
  assert.ok(tipDist < 0.015, `Right index tip must follow dedeira crank pin, got ${tipDist.toFixed(4)}m`);

  // Releasing LMB smoothly returns right hand to resting line-holding pose
  for (let i = 0; i < 20; i++) {
    stepKitePhysics(
      kite,
      player,
      {
        isPulling: false,
        isSpinning: false,
        reelInSteps: 0,
        letOutSteps: 0,
        isCarretilhaEquipped: true,
      },
      1.2 + i * 0.03,
      0.03,
      () => 0,
    );
    const snapNow = rig.getSnapshot();
    sim.step({
      reelExit: snapNow.rightHandLineWorld,
      guidePoints: [snapNow.spoolWorld, snapNow.cupLipWorld],
      kiteAttach: { x: kite.x, y: kite.y, z: kite.z },
      connectedToKite: true,
      lineLength: kite.lineLength,
      tension: kite.tension,
      desbiqueActive: kite.desbiqueActive,
      desbiqueSlack: kite.desbiqueSlack,
      desbiquePulse: kite.desbiquePulse,
      isPulling: kite.isPulling,
      letOutSlack: kite.letOutSlack,
      reelVelocity: kite.reelVelocity,
      windX: kite.windX,
      windY: kite.windY,
      windZ: kite.windZ,
      kiteVx: kite.vx,
      kiteVy: kite.vy,
      kiteVz: kite.vz,
      elapsedTime: 1.2 + i * 0.03,
      dt: 0.03,
      groundHeightFn: () => 0,
      isCarretilhaEquipped: true,
    });
    rig.update(
      player,
      kite,
      {
        exitPosition: snapNow.rightHandLineWorld,
        forwardDir: { x: 0, y: 0.4, z: -1 },
        connectedToKite: true,
        isRetracting: false,
        isWinding: Math.abs(sim.windingSpeed) > 0.05,
        windingDirection: sim.windingDirection,
        windingSpeed: sim.windingSpeed,
        windingPhase: sim.windingPhase,
        tension: kite.tension,
        remainingLength: kite.lineLength,
      },
      false,
      true,
      1.2 + i * 0.03,
      0.03,
    );
  }
  const releasedSnap = rig.getSnapshot();
  assert.ok(releasedSnap.reelInBlend < 0.15, `Right hand must return to rest after releasing LMB, got ${releasedSnap.reelInBlend}`);

  rig.dispose();
});

test('11. left hand, fingers, and thumb hold carretilha handle cleanly with zero clipping through front disc, drum/line, or rear flange', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const v = new THREE.Vector3();

  for (const variantId of ['carretilha-vermelha', 'carretilha-sorriso-ouro', 'carretilha-coringa-classico-g']) {
    const rig = new FirstPersonRig(1);
    rig.setCarretilhaVariant(variantId);
    for (let i = 0; i < 15; i++) {
      rig.update(player, kite, null, false, true, i * 0.03, 0.03);
    }
    rig.rootGroup.updateMatrixWorld(true);

    const isRed = variantId === 'carretilha-vermelha';
    const vSpec = isRed ? null : getBotCarretilhaVariantById(getCarretilhaShopSpecById(variantId).variantId);
    const wScale = vSpec?.wheelRadiusScale ?? 1.0;
    const bScale = vSpec?.barrelWidthScale ?? 1.0;

    const barrelLength = 0.078 * bScale;
    const halfBarrel = barrelLength * 0.5;
    const outerRadius = 0.086 * wScale;
    const rearOuterRadius = outerRadius * 0.985;
    const drumInnerRadius = 0.0650 * wScale;
    const lineBaseRadius = 0.0710 * wScale;
    const wheelDepth = 0.0074 * (1 + (wScale - 1) * 0.35);
    const bevelThickness = 0.0018;
    const rearPlateThickness = 0.0068 * (1 + (wScale - 1) * 0.3);
    const rearBevel = 0.0014;

    const frontDiscMinX = halfBarrel - bevelThickness;
    const frontDiscMaxX = halfBarrel + wheelDepth + bevelThickness;
    const rearPlateMinX = -halfBarrel - rearPlateThickness - rearBevel;
    const rearPlateMaxX = -halfBarrel + rearBevel;

    const invCarWorld = rig.carretilha.group.matrixWorld.clone().invert();
    const leftArm = (rig as unknown as { leftArmGroup: THREE.Object3D }).leftArmGroup;
    let frontHits = 0;
    let drumHits = 0;
    let rearHits = 0;
    let handleHits = 0;

    leftArm.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh) return;
      const mesh = node as THREE.Mesh;
      let p: THREE.Object3D | null = mesh;
      while (p) {
        if (!p.visible || p === rig.carretilha.group) return;
        p = p.parent;
      }
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(invCarWorld);
        const r = Math.hypot(v.y, v.z);
        if (v.x >= frontDiscMinX - 0.001 && v.x <= frontDiscMaxX + 0.001 && r <= outerRadius + 0.001) {
          frontHits++;
        }
        if (v.x >= -halfBarrel - 0.001 && v.x <= halfBarrel + 0.001 && r >= drumInnerRadius - 0.001 && r <= lineBaseRadius + 0.003) {
          drumHits++;
        }
        if (v.x >= rearPlateMinX - 0.001 && v.x <= rearPlateMaxX + 0.001 && r >= drumInnerRadius - 0.001 && r <= rearOuterRadius + 0.001) {
          rearHits++;
        }
        if (v.x >= -halfBarrel + 0.002 && v.x <= frontDiscMinX - 0.002 && r < 0.0195) {
          handleHits++;
        }
      }
    });

    assert.strictEqual(frontHits, 0, `${variantId} frontDisc clipping vertices must be 0, got ${frontHits}`);
    assert.strictEqual(drumHits, 0, `${variantId} drum/line clipping vertices must be 0, got ${drumHits}`);
    assert.strictEqual(rearHits, 0, `${variantId} rearFlange clipping vertices must be 0, got ${rearHits}`);
    assert.strictEqual(handleHits, 0, `${variantId} handle clipping vertices must be 0, got ${handleHits}`);

    rig.dispose();
  }
});

test('12. first-person rig animates kite launch, collect/stow, and ground crouch pickup cleanly', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  kite.mode = 'stowed';
  const rig = new FirstPersonRig(1);
  const raiaCfg = createDefaultCustomizationForModel('raia');

  // 1) Launch animation: pre-release holds kite in right hand, post-release hides it
  rig.update(player, kite, null, false, true, 0.2, 0.03, false, null, undefined, 0, {
    launchProgress: 0.28,
    heldKiteConfig: raiaCfg,
  });
  const heldMount = rig.rootGroup.getObjectByName('fp_held_kite_mount');
  assert.ok(heldMount, 'Expected fp_held_kite_mount');
  assert.equal(heldMount.visible, true, 'Launch prep holds kite visibly in hand');
  assert.ok(rig.state.launchBlend > 0.5);

  rig.update(player, kite, null, false, true, 0.45, 0.03, false, null, undefined, 0, {
    launchProgress: 0.65,
    heldKiteConfig: raiaCfg,
  });
  assert.equal(heldMount.visible, false, 'Held kite disappears once tossed into sky');

  // 2) Collect animation: post-catch shows kite briefly before stowing
  kite.mode = 'flying';
  rig.update(player, kite, null, false, true, 1.0, 0.03, false, null, undefined, 0, {
    collectProgress: 0.72,
    heldKiteConfig: raiaCfg,
  });
  assert.ok(rig.state.collectBlend > 0.5);
  assert.equal(heldMount.visible, true, 'Collect animation shows kite in hand before stowing');

  // 3) Ground pickup crouch drops camera eye height & lifts kite on grab
  kite.mode = 'stowed';
  rig.update(player, kite, null, false, true, 2.0, 0.03, false, null, undefined, 0, {
    groundPickupProgress: 0.44,
    heldKiteConfig: raiaCfg,
  });
  assert.ok(rig.state.cameraCrouchDropY < -0.35, `Expected crouch eye drop, got ${rig.state.cameraCrouchDropY}`);
  assert.equal(heldMount.visible, false, 'Kite not in hand yet prior to grab point');

  rig.update(player, kite, null, false, true, 2.3, 0.03, false, null, undefined, 0, {
    groundPickupProgress: 0.68,
    heldKiteConfig: raiaCfg,
  });
  assert.equal(heldMount.visible, true, 'Picked-up kite appears in hand while standing up');

  // Restoring idle returns crouch drop cleanly to 0
  rig.update(player, kite, null, false, true, 2.8, 0.03);
  assert.equal(rig.state.cameraCrouchDropY, 0);
  assert.equal(heldMount.visible, false);

  rig.dispose();
});

test('13. right hand and fingers never clip wound line, drum cavity, discs, or manivela blades during idle, reel, and let-out', () => {
  const player = createInitialPlayerState();
  const kite = createInitialKiteState(player);
  const v = new THREE.Vector3();

  for (const variantId of [
    'carretilha-vermelha',
    'carretilha-sorriso-ouro',
    'carretilha-coringa-classico-g',
  ]) {
    const rig = new FirstPersonRig(1);
    rig.setCarretilhaVariant(variantId);
    const vSpec =
      variantId === 'carretilha-vermelha'
        ? null
        : getBotCarretilhaVariantById(getCarretilhaShopSpecById(variantId).variantId);
    const wScale = vSpec?.wheelRadiusScale ?? 1.0;
    const bScale = vSpec?.barrelWidthScale ?? 1.0;
    const halfBarrel = 0.078 * bScale * 0.5;
    const outerRadius = 0.086 * wScale;
    const rearOuterRadius = outerRadius * 0.985;
    const drumInnerRadius = 0.065 * wScale;
    const lineOuterRadius = 0.077 * wScale;
    const wheelDepth = 0.0074 * (1 + (wScale - 1) * 0.35);
    const bevelThickness = 0.0018;
    const rearPlateThickness = 0.0068 * (1 + (wScale - 1) * 0.3);
    const rearBevel = 0.0014;
    const frontDiscMinX = halfBarrel - bevelThickness;
    const frontDiscMaxX = halfBarrel + wheelDepth + bevelThickness;
    const rearPlateMinX = -halfBarrel - rearPlateThickness - rearBevel;
    const rearPlateMaxX = -halfBarrel + rearBevel;

    for (const modeSpec of [
      { label: 'idle', vel: 0, slack: 0 },
      { label: 'reel', vel: 9.0, slack: 0 },
      { label: 'letout', vel: -8.5, slack: 0.4 },
    ]) {
      kite.reelVelocity = modeSpec.vel;
      kite.letOutSlack = modeSpec.slack;
      for (let i = 0; i < 18; i++) {
        rig.update(
          player,
          kite,
          {
            exitPosition: { x: 0, y: 1.3, z: 0 },
            forwardDir: { x: 0, y: 0.4, z: -1 },
            connectedToKite: true,
            isRetracting: false,
            isWinding: Math.abs(modeSpec.vel) > 0.1,
            windingDirection: modeSpec.vel >= 0 ? 1 : -1,
            windingSpeed: Math.abs(modeSpec.vel) * 1.1,
            windingPhase: (modeSpec.vel >= 0 ? 1 : -1) * i * 0.42,
            tension: 0.35,
            remainingLength: 14,
          },
          false,
          true,
          i * 0.03,
          0.03,
        );
      }

      rig.rootGroup.updateMatrixWorld(true);
      const invCar = rig.carretilha.group.matrixWorld.clone().invert();
      const rightArm = (rig as unknown as { rightArmGroup: THREE.Object3D }).rightArmGroup;
      let drumHits = 0;
      let frontHits = 0;
      let rearHits = 0;
      rightArm.traverse((node) => {
        if (!(node as THREE.Mesh).isMesh || !node.visible) return;
        const mesh = node as THREE.Mesh;
        const pos = mesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(invCar);
          const r = Math.hypot(v.y, v.z);
          if (
            v.x >= -halfBarrel + 0.001 &&
            v.x <= halfBarrel - 0.001 &&
            r >= drumInnerRadius - 0.001 &&
            r <= lineOuterRadius
          ) {
            drumHits++;
          }
          if (
            v.x >= frontDiscMinX + 0.002 &&
            v.x <= frontDiscMaxX - 0.001 &&
            r <= outerRadius - 0.001 &&
            modeSpec.label !== 'reel'
          ) {
            frontHits++;
          }
          if (
            v.x >= rearPlateMinX &&
            v.x <= rearPlateMaxX &&
            r >= drumInnerRadius - 0.001 &&
            r <= rearOuterRadius
          ) {
            rearHits++;
          }
        }
      });

      assert.strictEqual(drumHits, 0, `${variantId} ${modeSpec.label} right-hand drum/line hits must be 0, got ${drumHits}`);
      assert.strictEqual(frontHits, 0, `${variantId} ${modeSpec.label} right-hand front-disc hits must be 0, got ${frontHits}`);
      assert.strictEqual(rearHits, 0, `${variantId} ${modeSpec.label} right-hand rear-flange hits must be 0, got ${rearHits}`);
    }
    rig.dispose();
  }

  // Also test Manivela cranking right-hand clearance from polygonal outer line & blades
  const mRig = new FirstPersonRig(1);
  mRig.setManivelaVariant('manivela-tigre-selvagem');
  for (const vel of [0, 9.0, -8.5]) {
    kite.reelVelocity = vel;
    for (let i = 0; i < 18; i++) {
      mRig.update(
        player,
        kite,
        {
          exitPosition: { x: 0, y: 1.3, z: 0 },
          forwardDir: { x: 0, y: 0.4, z: -1 },
          connectedToKite: true,
          isRetracting: false,
          isWinding: Math.abs(vel) > 0.1,
          windingDirection: vel >= 0 ? 1 : -1,
          windingSpeed: Math.abs(vel) * 1.1,
          windingPhase: (vel >= 0 ? 1 : -1) * i * 0.42,
          tension: 0.35,
          remainingLength: 14,
        },
        false,
        true,
        i * 0.03,
        0.03,
      );
    }
    mRig.rootGroup.updateMatrixWorld(true);
    assert.ok(mRig.manivela, 'Expected active manivela instance');
    const invMan = mRig.manivela.group.matrixWorld.clone().invert();
    const rightArm = (mRig as unknown as { rightArmGroup: THREE.Object3D }).rightArmGroup;
    let bladeOrLineHits = 0;
    rightArm.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh || !node.visible) return;
      const mesh = node as THREE.Mesh;
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(invMan);
        const r = Math.hypot(v.y, v.z);
        if (Math.abs(v.x) < 0.008 && r >= 0.145 && r <= 0.175) {
          bladeOrLineHits++;
        }
      }
    });
    assert.strictEqual(bladeOrLineHits, 0, `Manivela vel=${vel} right-hand blade/line hits must be 0, got ${bladeOrLineHits}`);
  }
  mRig.dispose();
});

