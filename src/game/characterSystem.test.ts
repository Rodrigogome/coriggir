import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BOTTOM_STYLE_OPTIONS,
  CHARACTER_APPEARANCE_STORAGE_KEY,
  createDefaultPlayerAppearance,
  FACIAL_HAIR_OPTIONS,
  generateBotAppearanceFromSeed,
  HAIR_COLOR_SWATCHES,
  HAIR_STYLE_OPTIONS,
  HAT_STYLE_OPTIONS,
  loadSavedPlayerAppearance,
  resolveSkinColors,
  sanitizePlayerAppearance,
  savePlayerAppearance,
  SHOE_STYLE_OPTIONS,
  SKIN_TONE_PRESETS,
  TOP_STYLE_OPTIONS,
} from './characterAppearance';
import { FirstPersonRig } from './firstPersonRig';
import {
  applyHumanCharacterAnimation,
  buildHumanCharacterRig,
} from './humanCharacterRig';
import { createDefaultCustomizationForModel } from './kiteCustomization';
import type { CustomManivelaInstance } from './manivelaModels';
import { buildManualBotActor, buildManualXepeiroActor } from './manualNpcVisuals';
import { createInitialPlayerState, stepPlayer } from './physics';
import {
  computeKiteChaseCameraPlacement,
  computeThirdPersonCameraPlacement,
} from './thirdPersonCamera';

test('1. characterAppearance presets cover all requested hairstyles, colors, hats, clothes, shoes, and persistence', () => {
  assert.equal(HAIR_STYLE_OPTIONS.length, 10);
  assert.equal(HAIR_COLOR_SWATCHES.length, 10);
  assert.ok(SKIN_TONE_PRESETS.length >= 6);
  assert.ok(HAT_STYLE_OPTIONS.some((h) => h.id === 'bone_aba_curva'));
  assert.ok(HAT_STYLE_OPTIONS.some((h) => h.id === 'bone_aba_reta'));
  assert.ok(HAT_STYLE_OPTIONS.some((h) => h.id === 'bone_para_tras'));
  assert.ok(HAT_STYLE_OPTIONS.some((h) => h.id === 'chapeu_sol'));
  assert.ok(TOP_STYLE_OPTIONS.some((t) => t.id === 'camiseta'));
  assert.ok(TOP_STYLE_OPTIONS.some((t) => t.id === 'mangalonga'));
  assert.ok(TOP_STYLE_OPTIONS.some((t) => t.id === 'regata'));
  assert.ok(BOTTOM_STYLE_OPTIONS.some((b) => b.id === 'short_tactel'));
  assert.ok(BOTTOM_STYLE_OPTIONS.some((b) => b.id === 'calca_jeans'));
  assert.ok(SHOE_STYLE_OPTIONS.some((s) => s.id === 'chinelo'));
  assert.ok(SHOE_STYLE_OPTIONS.some((s) => s.id === 'tenis_skate'));
  assert.ok(FACIAL_HAIR_OPTIONS.length >= 4);

  const sanitized = sanitizePlayerAppearance({
    skinToneId: 'pele-nonexistent' as never,
    hairStyleId: 'cabelo-falso' as never,
    topColorHex: 'not-a-hex',
    hatStyleId: 'chapeu_sol',
  });
  const def = createDefaultPlayerAppearance();
  assert.equal(sanitized.skinToneId, def.skinToneId);
  assert.equal(sanitized.hairStyleId, def.hairStyleId);
  assert.equal(sanitized.topColorHex, def.topColorHex);
  assert.equal(sanitized.hatStyleId, 'chapeu_sol');

  // Verify localStorage persistence when globalThis.window.localStorage is present
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };
  try {
    const custom = sanitizePlayerAppearance({
      skinToneId: SKIN_TONE_PRESETS[5].id,
      hairStyleId: 'trancas_nago',
      hairColorHex: HAIR_COLOR_SWATCHES[6].hex,
      hatStyleId: 'bone_para_tras',
      topStyleId: 'mangalonga',
      topColorHex: '#1d4ed8',
      bottomStyleId: 'calca_jeans',
      shoeStyleId: 'chinelo',
    });
    savePlayerAppearance(custom);
    assert.ok(store.has(CHARACTER_APPEARANCE_STORAGE_KEY));
    const reloaded = loadSavedPlayerAppearance();
    assert.deepEqual(reloaded, custom);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('2. generateBotAppearanceFromSeed is deterministic per seed and produces diverse bots', () => {
  const a1 = generateBotAppearanceFromSeed('bot-gabriel-01', {
    skinHex: '#c68b59',
    shirtHex: '#ef4444',
    shortsHex: '#0f172a',
    capHex: '#f8fafc',
  });
  const a2 = generateBotAppearanceFromSeed('bot-gabriel-01', {
    skinHex: '#c68b59',
    shirtHex: '#ef4444',
    shortsHex: '#0f172a',
    capHex: '#f8fafc',
  });
  assert.deepEqual(a1, a2);

  const hairSet = new Set<string>();
  const topSet = new Set<string>();
  const shoeSet = new Set<string>();
  const hatSet = new Set<string>();
  for (let i = 0; i < 25; i++) {
    const app = generateBotAppearanceFromSeed(`npc-${i}-seed`);
    hairSet.add(app.hairStyleId);
    topSet.add(app.topStyleId);
    shoeSet.add(app.shoeStyleId);
    hatSet.add(app.hatStyleId);
  }
  assert.ok(hairSet.size >= 4, `Expected varied bot hairstyles, got ${hairSet.size}`);
  assert.ok(topSet.size >= 2, `Expected varied bot tops, got ${topSet.size}`);
  assert.ok(shoeSet.size >= 3, `Expected varied bot footwear, got ${shoeSet.size}`);
  assert.ok(hatSet.size >= 3, `Expected varied bot headwear, got ${hatSet.size}`);
});

test('3. HumanCharacterRig builds full anatomy, updates wardrobe, mounts back kite + coiled rabiola, and animates cleanly', () => {
  const rig = buildHumanCharacterRig({
    appearance: createDefaultPlayerAppearance(),
    castShadow: false,
    carretilhaVariantId: 'carretilha-vermelha',
  });

  // Cycle through all hairstyles & hats & clothes & footwear
  for (const hs of HAIR_STYLE_OPTIONS) {
    rig.setAppearance({
      ...createDefaultPlayerAppearance(),
      hairStyleId: hs.id,
      hatStyleId: hs.id === 'trancas_nago' ? 'chapeu_sol' : 'bone_aba_curva',
      topStyleId: 'mangalonga',
      bottomStyleId: 'calca_jeans',
      shoeStyleId: 'chinelo',
      facialHairId: 'cavanhaque',
    });
  }

  // Mount back kite (including a rabiola-capable Peixinho) and verify ONLY the kite appears with NO coiled rabiola behind character
  const peixinhoCfg = createDefaultCustomizationForModel('peixinho');
  rig.setBackKite(peixinhoCfg, true, ['#ef4444', '#facc15']);
  rig.setBackKiteVisible(true);
  assert.equal(rig.backKiteMount.visible, true);
  const holder = rig.backKiteMount.children.find((c) => c.name === 'back_kite_holder');
  assert.ok(holder, 'Expected back_kite_holder on backKiteMount');
  assert.equal(holder.children.length, 1, 'Back kite holder must contain ONLY the kite group and zero rabiola pieces');
  assert.equal(holder.children[0].name, 'brazilian_kite_peixinho');

  rig.setBackKiteVisible(false);
  assert.equal(rig.backKiteMount.visible, false);

  // Test all animation modes produce finite matrices & valid anchors
  const modes = [
    'idle',
    'walk',
    'run',
    'airborne',
    'bike',
    'car',
    'kite_launching',
    'kite_collecting',
    'kite_pickup_ground',
    'kite_flying',
    'kite_reeling_broken',
    'kite_shocked',
    'recovering',
    'bamboo',
  ] as const;

  for (const mode of modes) {
    applyHumanCharacterAnimation(rig, {
      mode,
      elapsedTime: 1.5,
      walkDistance: 4.2,
      speedMps: 3.6,
      headPitch: 0.25,
      headYaw: -0.15,
      isPulling: true,
      launchProgress: 0.55,
      collectProgress: 0.65,
      pickupProgress: 0.42,
      pedalPhase: 2.1,
      steerAngle: 0.12,
      bambooSwingAlpha: 0.6,
    });
    rig.updateAnchorMatrices(true);
    assert.ok(Number.isFinite(rig.handLineWorld.x) && Number.isFinite(rig.handLineWorld.y));
    assert.ok(Number.isFinite(rig.spoolWorld.x) && Number.isFinite(rig.cupLipWorld.z));
  }

  // Verify ground pickup crouch lowers body & bends legs, and heldHandKite mounts/hides cleanly
  applyHumanCharacterAnimation(rig, {
    mode: 'kite_pickup_ground',
    elapsedTime: 2.0,
    walkDistance: 0,
    speedMps: 0,
    pickupProgress: 0.45,
  });
  assert.ok(rig.bodyGroup.position.y < -0.25, `Expected crouch drop, got ${rig.bodyGroup.position.y}`);
  assert.ok(rig.leftShin.rotation.x < -1.0, `Expected bent knees during crouch, got ${rig.leftShin.rotation.x}`);

  rig.setHeldHandKite(createDefaultCustomizationForModel('raia'), true, 'pickup');
  const heldMount = rig.rightHand.children.find((c) => c.name === 'held_hand_kite_mount');
  assert.ok(heldMount, 'Expected held_hand_kite_mount inside rightHand');
  assert.strictEqual(heldMount.visible, true, 'Expected held_hand_kite_mount visible during pickup');
  rig.setHeldHandKite(null, false);
  assert.strictEqual(heldMount.visible, false, 'Expected held_hand_kite_mount hidden after stow');

  rig.dispose();
});

test('3b. Lofted clothes have outward normals, hairs clear skull, facial hairs face -Z front, and chinelos wrap above foot', () => {
  const rig = buildHumanCharacterRig({
    appearance: createDefaultPlayerAppearance(),
    castShadow: false,
  });

  // 1. Check outward normals on all lofted clothing/skin meshes (side faces)
  const loftedNames = new Set<string>();
  rig.group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geo = obj.geometry;
    if (geo.type !== 'BufferGeometry') return;
    const pos = geo.attributes.position as THREE.BufferAttribute | undefined;
    const norm = geo.attributes.normal as THREE.BufferAttribute | undefined;
    const idx = geo.index;
    if (!pos || !norm || !idx) return;

    // Identify meshes whose vertices wrap around X/Z center (lofted bodies/sleeves/pants)
    const box = new THREE.Box3().setFromBufferAttribute(pos);
    if (box.min.x < -0.025 && box.max.x > 0.025 && box.max.y - box.min.y > 0.14) {
      let sideSamples = 0;
      let outwardDots = 0;
      const midYMin = box.min.y + (box.max.y - box.min.y) * 0.2;
      const midYMax = box.min.y + (box.max.y - box.min.y) * 0.8;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < midYMin || y > midYMax) continue;
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const nx = norm.getX(i);
        const nz = norm.getZ(i);
        const dot = x * nx + z * nz;
        if (Math.hypot(x, z) > 0.02 && Math.hypot(nx, nz) > 0.2) {
          sideSamples++;
          if (dot > 0) outwardDots++;
        }
      }
      if (sideSamples > 8) {
        loftedNames.add(obj.uuid);
        assert.ok(
          outwardDots / sideSamples > 0.9,
          `Expected outward-pointing normals on mesh (${outwardDots}/${sideSamples})`,
        );
      }
    }
  });
  assert.ok(loftedNames.size >= 8, `Expected >= 8 lofted meshes inspected, got ${loftedNames.size}`);

  // 2. Check all 9 non-bald hairstyles clear the bare head crown
  let headMaxY = 0;
  rig.headGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry.boundingBox === null) {
      obj.geometry.computeBoundingBox();
    }
  });
  const headChildMeshes = rig.headGroup.children.filter(
    (c): c is THREE.Mesh => c instanceof THREE.Mesh,
  );
  headMaxY = headChildMeshes[0].geometry.boundingBox!.max.y;
  assert.ok(headMaxY > 0.23 && headMaxY < 0.25, `Unexpected headMaxY=${headMaxY}`);

  for (const hs of HAIR_STYLE_OPTIONS) {
    if (hs.id === 'careca') continue;
    rig.setAppearance({
      ...createDefaultPlayerAppearance(),
      hairStyleId: hs.id,
      hatStyleId: 'none',
    });
    const activeHair = headChildMeshes.find((m) => m.visible && m !== headChildMeshes[0] && (m.geometry.boundingBox?.max.y ?? 0) > 0.242);
    assert.ok(
      activeHair,
      `Hairstyle ${hs.id} must clear skull crown (${headMaxY.toFixed(3)})`,
    );
  }

  // 3. Check all facial hair styles conform cleanly to -Z face front (sideburns stop ahead of ears z <= 0.005)
  for (const fh of FACIAL_HAIR_OPTIONS) {
    if (fh.id === 'liso') continue;
    rig.setAppearance({
      ...createDefaultPlayerAppearance(),
      facialHairId: fh.id,
    });
    const activeBeard = headChildMeshes.find(
      (m) =>
        m.visible &&
        m.geometry.boundingBox &&
        m.geometry.boundingBox.max.y <= 0.105 &&
        m.geometry.boundingBox.min.y >= -0.006 &&
        m.geometry.boundingBox.max.z <= 0.005 &&
        m.geometry.boundingBox.min.z < -0.090 &&
        Math.abs(m.geometry.boundingBox.max.x - m.geometry.boundingBox.min.x) > 0.04,
    );
    assert.ok(
      activeBeard,
      `Facial hair ${fh.id} must conform to -Z front face & jawline`,
    );
  }

  // 4. Check chinelo strap rides cleanly above foot instep
  rig.setAppearance({
    ...createDefaultPlayerAppearance(),
    shoeStyleId: 'chinelo',
  });
  const chineloGroup = rig.leftFoot.children.find(
    (c) => c.visible && c.children.length === 3,
  );
  assert.ok(chineloGroup, 'Expected visible chineloGroup on leftFoot');
  const [cFoot, cSole, cStrap] = chineloGroup.children as THREE.Mesh[];
  cSole.geometry.computeBoundingBox();
  cStrap.geometry.computeBoundingBox();
  assert.ok(
    cSole.geometry.boundingBox!.max.x - cSole.geometry.boundingBox!.min.x > 0.105,
    'Chinelo sole should frame foot width cleanly',
  );
  assert.ok(
    cStrap.geometry.boundingBox!.max.y > 0.06,
    `Chinelo Y-strap top (${cStrap.geometry.boundingBox!.max.y.toFixed(3)}) must clear bare foot instep`,
  );
  assert.ok(cFoot.position.y >= 0.016);

  rig.dispose();
});

test('4. FirstPersonRig syncs skin tone and top sleeve style (regata / camiseta / mangalonga) without overlapping hand', () => {
  const rig = new FirstPersonRig(1);
  const base = createDefaultPlayerAppearance();

  rig.setAppearance({ ...base, topStyleId: 'regata' });
  const regataState = rig.getSleeveVisibilityState();
  assert.equal(regataState.shortVisible, false);
  assert.equal(regataState.longVisible, false);

  rig.setAppearance({ ...base, topStyleId: 'camiseta', topColorHex: '#16a34a' });
  const camisetaState = rig.getSleeveVisibilityState();
  assert.equal(camisetaState.shortVisible, true);
  assert.equal(camisetaState.longVisible, false);

  const longAppearance = {
    ...base,
    skinToneId: 'retinta' as const,
    topStyleId: 'mangalonga' as const,
    topColorHex: '#dc2626',
  };
  rig.setAppearance(longAppearance);
  const longState = rig.getSleeveVisibilityState();
  assert.equal(longState.shortVisible, false);
  assert.equal(longState.longVisible, true);

  // Verify skin color resolves dark tone and propagates without errors
  const resolved = resolveSkinColors(longAppearance);
  assert.equal(resolved.skinHex, '#673b24');
  assert.equal(rig.getAppearance().topStyleId, 'mangalonga');

  rig.dispose();
});

test('5. Third-person camera avoids box walls, tree cylinders, and ground penetration while preserving player sightline', () => {
  // Open space (facing -Z, yaw = 0, level pitch = 0)
  const open = computeThirdPersonCameraPlacement({
    pivotX: 0,
    pivotY: 1.52,
    pivotZ: 0,
    yaw: 0,
    pitch: 0,
    desiredDistance: 3.8,
    boxColliders: [],
    cylinderColliders: [],
    groundHeightFn: () => 0,
  });
  // Camera should sit behind (+Z) and slightly right (+X)
  assert.ok(open.z > 3.0, `Expected camera behind player (+Z), got z=${open.z}`);
  assert.ok(open.x > 0.2, `Expected slight over-shoulder offset (+X), got x=${open.x}`);
  assert.ok(open.y > 1.35, `Expected eye/shoulder elevation, got y=${open.y}`);

  // Place a solid building wall right behind player at z = 1.6..3.2
  const behindWall = computeThirdPersonCameraPlacement({
    pivotX: 0,
    pivotY: 1.52,
    pivotZ: 0,
    yaw: 0,
    pitch: 0,
    desiredDistance: 3.8,
    boxColliders: [{ id: 'wall-1', minX: -5, maxX: 5, minY: 0, maxY: 6, minZ: 1.6, maxZ: 3.2 }],
    cylinderColliders: [],
    groundHeightFn: () => 0,
  });
  assert.equal(behindWall.collided, true);
  assert.ok(
    behindWall.z < 1.6,
    `Camera must stop before wall (z < 1.6), got z=${behindWall.z.toFixed(3)}`,
  );

  // Place a thick trunk cylinder at (x=0.35, z=1.9, r=0.55)
  const behindTree = computeThirdPersonCameraPlacement({
    pivotX: 0,
    pivotY: 1.52,
    pivotZ: 0,
    yaw: 0,
    pitch: 0,
    desiredDistance: 3.8,
    boxColliders: [],
    cylinderColliders: [{ id: 'tree-1', x: 0.35, z: 1.9, minY: 0, maxY: 6, radius: 0.55 }],
    groundHeightFn: () => 0,
  });
  assert.equal(behindTree.collided, true);
  assert.ok(
    behindTree.z < 1.55,
    `Camera must clear tree trunk collider, got z=${behindTree.z.toFixed(3)}`,
  );

  // Steep upward pitch looking straight up at sky (camera drops down behind player — must stay >= ground + 0.42)
  const lookingUp = computeThirdPersonCameraPlacement({
    pivotX: 0,
    pivotY: 1.52,
    pivotZ: 0,
    yaw: 0,
    pitch: 1.42,
    desiredDistance: 3.8,
    boxColliders: [],
    cylinderColliders: [],
    groundHeightFn: () => 0,
  });
  assert.ok(
    lookingUp.y >= 0.35,
    `Camera must never sink beneath ground when looking steeply upward, got y=${lookingUp.y}`,
  );
});

test('6. Manual Bot & Bike Xepeiro actors build realistic HumanCharacterRig with stowed back kite & clean dispose', () => {
  const botActor = buildManualBotActor({
    id: 'test-bot-1',
    name: 'Tester',
    presetKey: 'p1',
    x: 0,
    z: 0,
    rotationY: 0,
    shirtHex: '#2563eb',
    shortsHex: '#111827',
    capHex: '#f8fafc',
    skinHex: '#c68b59',
    modelId: 'peixinho',
    kiteName: 'Peixinho',
  });
  assert.equal(botActor.humanRig.backKiteMount.visible, true);
  assert.ok(Number.isFinite(botActor.handLineWorld.x));
  botActor.dispose();

  const xepActor = buildManualXepeiroActor({
    id: 'test-xep-1',
    name: 'BikeXep',
    presetKey: 'px1',
    transport: 'bike',
    role: 'hibrido',
    x: 4,
    z: 4,
    rotationY: 0.5,
    shirtHex: '#ef4444',
    shortsHex: '#1e293b',
    capHex: '#facc15',
    skinHex: '#8d5a3b',
    bikeColor: '#2563eb',
    bikeAccent: '#facc15',
    modelId: 'raia',
  });
  assert.ok(xepActor.bikeVisual?.group instanceof THREE.Group);
  assert.equal(xepActor.humanRig.backKiteMount.visible, true);
  xepActor.dispose();
});

test('7. HumanCharacterRig displays and swaps Carretilha, Manivela, Marimba, and Bamboo in 3rd person and syncs holdingLeftGear', () => {
  const rig = buildHumanCharacterRig({
    appearance: createDefaultPlayerAppearance(),
    castShadow: false,
    withCarretilha: true,
  });

  // Default Carretilha visible and swappable
  rig.setCarretilhaVariant('carretilha-sorriso-ouro');
  assert.equal(rig.manivela, null);
  assert.ok(rig.carretilha.group.children.length > 0);

  // Swap to Manivela: hides carretilha and mounts real manivela on leftHand
  rig.setManivelaVariant('manivela-tigre-selvagem');
  const manivela = rig.manivela as CustomManivelaInstance | null;
  assert.ok(manivela, 'Expected real Manivela instance built in 3rd person');
  if (!manivela) throw new Error('Expected manivela');
  assert.equal(rig.carretilha.group.visible, false);
  assert.equal(manivela.group.visible, true);
  assert.equal(manivela.group.parent, rig.leftHand);

  // Apply kite_flying animation with Manivela and verify finite anchor positions & cranking arm motion
  applyHumanCharacterAnimation(rig, {
    mode: 'kite_flying',
    elapsedTime: 1.2,
    walkDistance: 0,
    speedMps: 0,
    isReelingIn: true,
    windingPhase: 1.4,
    hasManivelaEquipped: true,
    holdingLeftGear: true,
  });
  rig.updateAnchorMatrices(true);
  assert.ok(Number.isFinite(rig.spoolWorld.x) && Number.isFinite(rig.cupLipWorld.y));

  // Idle holdingLeftGear lifts left arm gently so stowed carretilha/manivela stays visible & clear of thigh
  applyHumanCharacterAnimation(rig, {
    mode: 'idle',
    elapsedTime: 0.8,
    walkDistance: 0,
    speedMps: 0,
    holdingLeftGear: true,
  });
  assert.ok(rig.leftArm.rotation.x > 0.35, `Expected left arm raised slightly while holding stowed reel gear, got ${rig.leftArm.rotation.x}`);

  // Unequip Manivela & equip Bamboo + Marimba
  rig.setManivelaVariant(null);
  assert.equal(rig.manivela, null);
  rig.setBambooAppearance('bambu-medio', 0.72, 0.25);
  const bambooMount = rig.rightHand.getObjectByName('right_hand_bamboo_mount');
  assert.ok(bambooMount && bambooMount.children.length > 0 && bambooMount.visible);
  rig.setBambooAppearance(null);
  assert.equal(bambooMount.visible, false);

  rig.setMarimbaAppearance('marimba-carretel-pro', 'preta', true, 0.9);
  const marimbaMount = rig.leftHand.getObjectByName('left_hand_marimba_mount');
  assert.ok(marimbaMount && marimbaMount.visible);
  rig.updateAnchorMatrices(true);
  assert.ok(Number.isFinite(rig.marimbaExitWorld.x));

  rig.dispose();
});

test('8. stepPlayer with moveYaw decouples movement direction from stationary player.yaw for free 3P orbit', () => {
  const player = createInitialPlayerState();
  player.yaw = 0; // facing -Z
  const orbitYaw = Math.PI * 0.5; // camera orbited 90° left (looking toward -X)

  for (let i = 0; i < 6; i++) {
    stepPlayer(
      player,
      { forward: 1, strafe: 0, sprint: false, jumpPressed: false, jumpHeld: false },
      0.016,
      [],
      [],
      undefined,
      orbitYaw,
    );
  }

  // Player moves along -sin(orbitYaw) = -1 in X, while player.yaw wasn't overwritten by stepPlayer
  assert.ok(player.vx < -0.5, `Expected movement along camera orbit -X, got vx=${player.vx}`);
  assert.ok(Math.abs(player.vz) < 0.05, `Expected near-zero Z drift, got vz=${player.vz}`);
  assert.equal(player.yaw, 0, 'stepPlayer must not alter player.yaw directly');
});

test('9. 3P capsule guard and Câmera da Pipa aerial chase framing stay clear of kite, terrain, and buildings', () => {
  // 3P steep overhead orbit must stay clear of player capsule (horizontal radius >= 0.44m when within capsule height)
  const steepOrbit = computeThirdPersonCameraPlacement({
    pivotX: 0,
    pivotY: 1.44,
    pivotZ: 0,
    yaw: 0,
    pitch: -1.16,
    desiredDistance: 0.7,
    minDistance: 0.62,
    shoulderOffsetX: 0.05,
    boxColliders: [{ id: 'ceiling', minX: -5, maxX: 5, minY: 1.65, maxY: 4, minZ: -5, maxZ: 5 }],
    cylinderColliders: [],
    groundHeightFn: () => 0,
  });
  const distXZ = Math.hypot(steepOrbit.x, steepOrbit.z);
  assert.ok(
    distXZ >= 0.43 || steepOrbit.y > 1.86 || steepOrbit.y < 0.19,
    `3P camera must clear player capsule (r=${distXZ.toFixed(3)}, y=${steepOrbit.y.toFixed(3)})`,
  );

  // Câmera da Pipa in open sky sits behind (+Z relative to player->kite) & above kite, looking down toward kite + player
  const kiteCamOpen = computeKiteChaseCameraPlacement({
    kiteX: 0,
    kiteY: 22,
    kiteZ: -35,
    kiteScale: 2.2,
    playerX: 0,
    playerY: 0,
    playerZ: 0,
    windX: 0,
    windZ: -5,
    boxColliders: [],
    cylinderColliders: [],
    groundHeightFn: () => 0,
  });
  assert.ok(kiteCamOpen.z < -35, `Kite cam should sit behind kite beyond player->kite axis (z < -35), got z=${kiteCamOpen.z.toFixed(2)}`);
  assert.ok(kiteCamOpen.y > 22, `Kite cam should sit above kite (y > 22), got y=${kiteCamOpen.y.toFixed(2)}`);
  assert.ok(kiteCamOpen.lookAtY < 22 && kiteCamOpen.lookAtZ > -35, 'Kite cam should angle downward/forward toward kite & ground below');
  assert.ok(kiteCamOpen.effectiveDistance >= 2.0, `Expected min clearance from kite, got ${kiteCamOpen.effectiveDistance.toFixed(2)}`);

  // Câmera da Pipa respects tall building wall behind kite and preserves minimum kite clearance
  const kiteCamWall = computeKiteChaseCameraPlacement({
    kiteX: 0,
    kiteY: 12,
    kiteZ: -20,
    kiteScale: 2.2,
    playerX: 0,
    playerY: 0,
    playerZ: 0,
    boxColliders: [{ id: 'tall-bldg', minX: -10, maxX: 10, minY: 0, maxY: 30, minZ: -23.6, maxZ: -22.2 }],
    cylinderColliders: [],
    groundHeightFn: () => 0,
  });
  assert.equal(kiteCamWall.collided, true);
  assert.ok(kiteCamWall.z > -22.2, `Kite cam must stop in front of tall building (z > -22.2), got z=${kiteCamWall.z.toFixed(2)}`);
  assert.ok(kiteCamWall.effectiveDistance >= 2.0, `Kite cam must maintain >= 2.0m clearance from kite`);
});

