import * as THREE from 'three';
import { buildCompositeBicycleMesh } from './bikeShopWorld';
import {
  applyHumanCharacterAnimation,
  buildHumanCharacterRig,
  type HumanCharacterRig,
} from './humanCharacterRig';
import type { PlayerAppearanceConfig } from './characterAppearance';
import {
  createDefaultCustomizationForModel,
  type KiteCustomizationConfig,
  type KiteModelId,
} from './kiteCustomization';
import { findClosestPolylineCrossing, type Vec3 } from './kiteCruzo';
import { kiteHasRabiola } from './kiteInventory';
import { createDelicateThreadMaterial } from './kiteLine';
import { buildBrazilianKite, type BrazilianKiteInstance } from './kiteModel';
import { KiteRabiola, type RabiolaWindState } from './kiteRabiola';
import type {
  CruzoSyncPair,
  KiteSyncPacket,
  PlayerPosePacket,
  RemotePlayerStateSnapshot,
  ServerCutKiteSnapshot,
} from './multiplayerTypes';
import { getRabiolaStyleSpecById } from './rabiolaCatalog';
import { PlayerCarVisual } from './trafficCars';
import { surfaceHeightAt } from './worldLayout';

const KITE_WORLD_UP = new THREE.Vector3(0, 1, 0);
const KITE_LOCAL_FORWARD = new THREE.Vector3(0, 0, 1);

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a) % (Math.PI * 2));
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function createNameplateSprite(username: string): {
  sprite: THREE.Sprite;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(11, 14, 20, 0.84)';
    const rx = 12;
    const x = 16;
    const y = 12;
    const w = 288;
    const h = 48;
    ctx.beginPath();
    ctx.moveTo(x + rx, y);
    ctx.lineTo(x + w - rx, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rx);
    ctx.lineTo(x + w, y + h - rx);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rx, y + h);
    ctx.lineTo(x + rx, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rx);
    ctx.lineTo(x, y + rx);
    ctx.quadraticCurveTo(x, y, x + rx, y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    const label = username.slice(0, 18);
    ctx.fillText(label, 160, 37);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.37, 1);
  sprite.position.set(0, 2.08, 0);
  sprite.renderOrder = 20;
  return {
    sprite,
    dispose: () => {
      tex.dispose();
      mat.dispose();
    },
  };
}

interface RemotePlayerEntry {
  playerId: string;
  username: string;
  rig: HumanCharacterRig;
  nameplate: { sprite: THREE.Sprite; dispose: () => void };
  bikeVisual: {
    group: THREE.Group;
    frontWheel: THREE.Group;
    rearWheel: THREE.Group;
    forkGroup: THREE.Group;
    crankGroup: THREE.Group;
    wheelRot: number;
  } | null;
  carVisual: PlayerCarVisual | null;
  kiteMesh: BrazilianKiteInstance | null;
  kiteSig: string;
  rabiola: KiteRabiola;
  rabiolaStyleId: string;
  rabiolaMeters: number;
  rabiolaInitialized: boolean;
  lineGeo: THREE.BufferGeometry;
  linePositions: Float32Array;
  lineMat: THREE.ShaderMaterial;
  lineMesh: THREE.Line;
  lineColorHex: number;
  cabrestoGeo: THREE.BufferGeometry;
  cabrestoPositions: Float32Array;
  cabrestoMesh: THREE.Line;
  marimbaLineGeo: THREE.BufferGeometry;
  marimbaLinePositions: Float32Array;
  marimbaLineMesh: THREE.Line;

  targetPose: PlayerPosePacket;
  currPose: PlayerPosePacket;
  targetKite: KiteSyncPacket;
  currKite: KiteSyncPacket;
  appearanceSig: string;
  gearSig: string;
  backKiteSig: string;
  lastAppearance: PlayerAppearanceConfig;
}

interface OnlineCutKiteEntry {
  snapshot: ServerCutKiteSnapshot;
  kiteMesh: BrazilianKiteInstance;
  rabiola: KiteRabiola;
  rabiolaInitialized: boolean;
  trailGeo: THREE.BufferGeometry;
  trailPositions: Float32Array;
  trailMesh: THREE.Line;
  currX: number;
  currY: number;
  currZ: number;
  currYaw: number;
  currPitch: number;
  currRoll: number;
}

export class RemotePlayerWorldManager {
  private readonly scene: THREE.Scene;
  private readonly maxAnisotropy: number;
  private readonly castShadow: boolean;
  private readonly players = new Map<string, RemotePlayerEntry>();
  private readonly cutKites = new Map<string, OnlineCutKiteEntry>();
  private cruzoPairs: CruzoSyncPair[] = [];
  private readonly cruzoSparkMesh: THREE.Mesh;
  private readonly cruzoSparkGeo: THREE.BufferGeometry;
  private readonly cruzoSparkMat: THREE.MeshBasicMaterial;
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();
  private readonly tmpVecC = new THREE.Vector3();
  private readonly tmpVecD = new THREE.Vector3();
  private readonly _rabCenterScratch = { x: 0, y: 0, z: 0 };
  private readonly _rabFaceScratch = { x: 0, y: 0, z: 1 };
  private readonly _rabWindScratch: RabiolaWindState = {
    windX: 0,
    windY: 0,
    windZ: 0,
    kiteVx: 0,
    kiteVy: 0,
    kiteVz: 0,
    desbiquePulse: 0,
    isPulling: false,
    desbiqueActive: false,
    tension: 0,
    kiteCenterWorld: { x: 0, y: 0, z: 0 },
    kiteFaceNormal: { x: 0, y: 0, z: 1 },
  };
  private readonly _cutRabWindScratch: RabiolaWindState = {
    windX: 2.2,
    windY: 0,
    windZ: -2.2,
    kiteVx: 0,
    kiteVy: 0,
    kiteVz: 0,
    desbiquePulse: 0,
    isPulling: false,
  };

  constructor(scene: THREE.Scene, maxAnisotropy = 4, castShadow = false) {
    this.scene = scene;
    this.maxAnisotropy = maxAnisotropy;
    this.castShadow = castShadow;

    this.cruzoSparkGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.cruzoSparkMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.cruzoSparkMesh = new THREE.Mesh(this.cruzoSparkGeo, this.cruzoSparkMat);
    this.cruzoSparkMesh.visible = false;
    this.scene.add(this.cruzoSparkMesh);
  }

  public applyServerSnapshot(
    localPlayerId: string | null,
    remoteSnapshots: RemotePlayerStateSnapshot[],
    cruzos: CruzoSyncPair[],
    serverCutKites: ServerCutKiteSnapshot[],
  ): void {
    this.cruzoPairs = cruzos;
    const activeIds = new Set<string>();

    for (const snap of remoteSnapshots) {
      if (localPlayerId && snap.playerId === localPlayerId) continue;
      activeIds.add(snap.playerId);
      const existing = this.players.get(snap.playerId);
      if (!existing) {
        this.createRemotePlayer(snap);
      } else {
        this.updateRemotePlayerTarget(existing, snap);
      }
    }

    for (const [pid, entry] of this.players.entries()) {
      if (!activeIds.has(pid)) {
        this.disposeRemotePlayer(entry);
        this.players.delete(pid);
      }
    }

    // Sync cut kites
    const activeCutIds = new Set<string>();
    for (const ck of serverCutKites) {
      if (ck.phase === 'claimed') continue;
      activeCutIds.add(ck.cutId);
      const existingCut = this.cutKites.get(ck.cutId);
      if (!existingCut) {
        this.createCutKiteVisual(ck);
      } else {
        existingCut.snapshot = ck;
      }
    }
    for (const [cid, cEntry] of this.cutKites.entries()) {
      if (!activeCutIds.has(cid)) {
        this.disposeCutKiteVisual(cEntry);
        this.cutKites.delete(cid);
      }
    }
  }

  public handleVoadaClaimed(cutId: string): void {
    const entry = this.cutKites.get(cutId);
    if (entry) {
      this.disposeCutKiteVisual(entry);
      this.cutKites.delete(cutId);
    }
  }

  private createRemotePlayer(snap: RemotePlayerStateSnapshot): void {
    const rig = buildHumanCharacterRig({
      appearance: snap.appearance,
      carretilhaVariantId: snap.pose.equippedCarretilhaId ?? undefined,
      castShadow: this.castShadow,
      withCarretilha: true,
    });
    const nameplate = createNameplateSprite(snap.username);
    rig.group.add(nameplate.sprite);
    this.scene.add(rig.group);

    const styleSpec = getRabiolaStyleSpecById(snap.kite.rabiolaStyleId);
    const rabiola = new KiteRabiola({
      totalLengthMeters: Math.max(1, snap.kite.rabiolaMeters || 6),
      colorPalette: [...styleSpec.palette],
    });
    rabiola.setColorPalette(styleSpec.palette);
    rabiola.setVisible(false);
    this.scene.add(rabiola.group);

    const linePositions = new Float32Array(20 * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    const lineMat = createDelicateThreadMaterial({
      color: snap.kite.lineColorHex || 0xffffff,
      nearAlpha: 0.62,
      farAlpha: 0.36,
      attenRate: 0.032,
    });
    const lineMesh = new THREE.Line(lineGeo, lineMat);
    lineMesh.frustumCulled = false;
    lineMesh.visible = false;
    this.scene.add(lineMesh);

    const cabrestoPositions = new Float32Array(3 * 3);
    const cabrestoGeo = new THREE.BufferGeometry();
    cabrestoGeo.setAttribute('position', new THREE.BufferAttribute(cabrestoPositions, 3));
    const cabrestoMat = createDelicateThreadMaterial({
      color: 0xe8eff7,
      nearAlpha: 0.36,
      farAlpha: 0.2,
      attenRate: 0.04,
    });
    const cabrestoMesh = new THREE.Line(cabrestoGeo, cabrestoMat);
    cabrestoMesh.frustumCulled = false;
    cabrestoMesh.visible = false;
    this.scene.add(cabrestoMesh);

    const marimbaLinePositions = new Float32Array(2 * 3);
    const marimbaLineGeo = new THREE.BufferGeometry();
    marimbaLineGeo.setAttribute('position', new THREE.BufferAttribute(marimbaLinePositions, 3));
    const marimbaLineMesh = new THREE.Line(
      marimbaLineGeo,
      new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 }),
    );
    marimbaLineMesh.frustumCulled = false;
    marimbaLineMesh.visible = false;
    this.scene.add(marimbaLineMesh);

    const entry: RemotePlayerEntry = {
      playerId: snap.playerId,
      username: snap.username,
      rig,
      nameplate,
      bikeVisual: null,
      carVisual: null,
      kiteMesh: null,
      kiteSig: '',
      rabiola,
      rabiolaStyleId: snap.kite.rabiolaStyleId,
      rabiolaMeters: snap.kite.rabiolaMeters,
      rabiolaInitialized: false,
      lineGeo,
      linePositions,
      lineMat,
      lineMesh,
      lineColorHex: snap.kite.lineColorHex || 0xffffff,
      cabrestoGeo,
      cabrestoPositions,
      cabrestoMesh,
      marimbaLineGeo,
      marimbaLinePositions,
      marimbaLineMesh,
      targetPose: { ...snap.pose },
      currPose: { ...snap.pose },
      targetKite: { ...snap.kite, linePoints: [...snap.kite.linePoints] },
      currKite: { ...snap.kite, linePoints: [...snap.kite.linePoints] },
      appearanceSig: JSON.stringify(snap.appearance),
      gearSig: '',
      backKiteSig: '',
      lastAppearance: snap.appearance,
    };

    this.syncEntryEquipmentAndKite(entry, snap);
    this.players.set(snap.playerId, entry);
  }

  private updateRemotePlayerTarget(entry: RemotePlayerEntry, snap: RemotePlayerStateSnapshot): void {
    entry.targetPose = { ...snap.pose };
    entry.targetKite = { ...snap.kite, linePoints: [...snap.kite.linePoints] };

    const appSig = JSON.stringify(snap.appearance);
    if (appSig !== entry.appearanceSig) {
      entry.appearanceSig = appSig;
      entry.lastAppearance = snap.appearance;
      entry.rig.setAppearance(snap.appearance);
    }

    this.syncEntryEquipmentAndKite(entry, snap);
  }

  private syncEntryEquipmentAndKite(
    entry: RemotePlayerEntry,
    snap: RemotePlayerStateSnapshot,
  ): void {
    const p = snap.pose;
    const k = snap.kite;

    const gearSig = `${p.equippedCarretilhaId ?? ''}|${p.equippedManivelaId ?? ''}|${p.equippedBambooId ?? ''}|${p.equippedMarimbaSpecId ?? ''}:${p.equippedMarimbaColorId ?? ''}|${p.equippedLinhaId}`;
    if (gearSig !== entry.gearSig) {
      entry.gearSig = gearSig;
      entry.rig.setCarretilhaVariant(p.equippedManivelaId ? null : p.equippedCarretilhaId);
      entry.rig.setManivelaVariant(p.equippedManivelaId);
      entry.rig.setBambooAppearance(p.equippedBambooId, 0, 0);
      entry.rig.setMarimbaAppearance(
        p.equippedMarimbaSpecId,
        p.equippedMarimbaColorId ?? undefined,
        p.marimbaPhase === 'idle' || p.marimbaPhase === 'charging',
        1,
      );
      entry.lineMat.uniforms.uColor?.value?.setHex?.(k.lineColorHex || 0xffffff);
      entry.lineColorHex = k.lineColorHex || 0xffffff;
    }

    const custom: KiteCustomizationConfig | null =
      p.equippedKiteCustomization ??
      (p.equippedKiteModelId ? createDefaultCustomizationForModel(p.equippedKiteModelId) : null);
    const kiteSig = custom
      ? `${custom.modelId}|${k.kiteScale.toFixed(2)}|${JSON.stringify(custom)}`
      : 'none';
    if (kiteSig !== entry.kiteSig) {
      entry.kiteSig = kiteSig;
      if (entry.kiteMesh) {
        this.scene.remove(entry.kiteMesh.group);
        entry.kiteMesh.dispose();
        entry.kiteMesh = null;
      }
      if (custom) {
        entry.kiteMesh = buildBrazilianKite({
          scale: k.kiteScale || 2.2,
          maxAnisotropy: this.maxAnisotropy,
          castShadow: this.castShadow,
          customization: custom,
        });
        entry.kiteMesh.group.visible = k.mode === 'flying';
        this.scene.add(entry.kiteMesh.group);
      }
    }

    const rabPalette = getRabiolaStyleSpecById(k.rabiolaStyleId).palette;
    const backKiteSig = `${kiteSig}|${k.rabiolaStyleId}|${Math.round(k.rabiolaMeters)}`;
    if (backKiteSig !== entry.backKiteSig) {
      entry.backKiteSig = backKiteSig;
      const modelId: KiteModelId = custom?.modelId ?? 'tradicional';
      const hasRab = kiteHasRabiola(modelId) && k.rabiolaMeters > 0.2;
      entry.rig.setBackKite(custom, hasRab, [...rabPalette]);
    }
    entry.rig.setBackKiteVisible(k.mode === 'stowed' && Boolean(custom) && !p.hasHeldKite);

    if (k.rabiolaStyleId !== entry.rabiolaStyleId) {
      entry.rabiolaStyleId = k.rabiolaStyleId;
      entry.rabiola.setColorPalette(rabPalette);
    }
    if (Math.abs(k.rabiolaMeters - entry.rabiolaMeters) > 0.3) {
      entry.rabiolaMeters = k.rabiolaMeters;
      if (k.rabiolaMeters > 0.2) {
        entry.rabiola.setTotalLengthMeters(k.rabiolaMeters);
      }
    }

    // Optional bike/car meshes
    if (p.isRidingBike && !entry.bikeVisual) {
      const builtBike = buildCompositeBicycleMesh('#eab308', '#111827', true);
      entry.bikeVisual = {
        ...builtBike,
        wheelRot: 0,
      };
      this.scene.add(entry.bikeVisual.group);
    }
    if (p.isDrivingCar) {
      const hexStr = `#${(p.carColorHex >>> 0).toString(16).padStart(6, '0')}`;
      if (!entry.carVisual) {
        entry.carVisual = new PlayerCarVisual(hexStr);
        this.scene.add(entry.carVisual.group);
      } else if (entry.carVisual.getBodyColor() !== hexStr) {
        entry.carVisual.setBodyColor(hexStr);
      }
    }
  }

  private createCutKiteVisual(ck: ServerCutKiteSnapshot): void {
    const kiteMesh = buildBrazilianKite({
      scale: ck.kiteScale || 2.2,
      maxAnisotropy: this.maxAnisotropy,
      castShadow: this.castShadow,
      customization: ck.customization,
    });
    kiteMesh.group.position.set(ck.x, ck.y, ck.z);
    this.scene.add(kiteMesh.group);

    const rabPalette = getRabiolaStyleSpecById(ck.rabiolaStyleId).palette;
    const rabiola = new KiteRabiola({
      totalLengthMeters: Math.max(0.8, ck.rabiolaMeters || 4),
      colorPalette: [...rabPalette],
    });
    rabiola.setColorPalette(rabPalette);
    rabiola.setVisible(kiteHasRabiola(ck.modelId) && ck.rabiolaMeters > 0.2);
    this.scene.add(rabiola.group);

    const trailPositions = new Float32Array(2 * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = createDelicateThreadMaterial({
      color: ck.lineColorHex || 0xffffff,
      nearAlpha: 0.65,
      farAlpha: 0.4,
      attenRate: 0.03,
    });
    const trailMesh = new THREE.Line(trailGeo, trailMat);
    trailMesh.frustumCulled = false;
    this.scene.add(trailMesh);

    this.cutKites.set(ck.cutId, {
      snapshot: ck,
      kiteMesh,
      rabiola,
      rabiolaInitialized: false,
      trailGeo,
      trailPositions,
      trailMesh,
      currX: ck.x,
      currY: ck.y,
      currZ: ck.z,
      currYaw: ck.yaw,
      currPitch: ck.pitch,
      currRoll: ck.roll,
    });
  }

  public update(dt: number, elapsedTime: number, localPlayerId: string | null): void {
    const alpha = Math.min(1, dt * 16);

    for (const entry of this.players.values()) {
      const c = entry.currPose;
      const t = entry.targetPose;
      c.x += (t.x - c.x) * alpha;
      c.y += (t.y - c.y) * alpha;
      c.z += (t.z - c.z) * alpha;
      c.yaw = lerpAngle(c.yaw, t.yaw, alpha);
      c.pitch += (t.pitch - c.pitch) * alpha;
      c.walkDistance += (t.walkDistance - c.walkDistance) * alpha;
      c.speedMps += (t.speedMps - c.speedMps) * alpha;
      c.windingPhase += (t.windingPhase - c.windingPhase) * alpha;
      c.launchProgress += (t.launchProgress - c.launchProgress) * alpha;
      c.collectProgress += (t.collectProgress - c.collectProgress) * alpha;
      c.pickupProgress += (t.pickupProgress - c.pickupProgress) * alpha;
      c.bambooSwingAlpha += (t.bambooSwingAlpha - c.bambooSwingAlpha) * alpha;
      c.marimbaChargeAlpha += (t.marimbaChargeAlpha - c.marimbaChargeAlpha) * alpha;
      c.marimbaThrowAlpha += (t.marimbaThrowAlpha - c.marimbaThrowAlpha) * alpha;
      c.marimbaReelPhase += (t.marimbaReelPhase - c.marimbaReelPhase) * alpha;
      c.carX += (t.carX - c.carX) * alpha;
      c.carY += (t.carY - c.carY) * alpha;
      c.carZ += (t.carZ - c.carZ) * alpha;
      c.carYaw = lerpAngle(c.carYaw, t.carYaw, alpha);

      if (t.isDrivingCar) {
        entry.rig.group.position.set(c.carX, c.carY + 0.15, c.carZ);
        entry.rig.group.rotation.y = c.carYaw;
      } else {
        entry.rig.group.position.set(c.x, c.y, c.z);
        entry.rig.group.rotation.y = c.yaw;
      }

      if (entry.bikeVisual) {
        entry.bikeVisual.group.visible = t.isRidingBike;
        if (t.isRidingBike) {
          entry.bikeVisual.group.position.set(c.x, c.y, c.z);
          entry.bikeVisual.group.rotation.set(0, c.yaw, t.bikeLeanRoll * 0.55, 'YXZ');
          entry.bikeVisual.wheelRot += c.speedMps * dt * 2.8;
          entry.bikeVisual.frontWheel.rotation.x = entry.bikeVisual.wheelRot;
          entry.bikeVisual.rearWheel.rotation.x = entry.bikeVisual.wheelRot;
          entry.bikeVisual.forkGroup.rotation.y = t.bikeSteerAngle;
          entry.bikeVisual.crankGroup.rotation.x = c.walkDistance * 2.1;
        }
      }

      if (entry.carVisual) {
        entry.carVisual.group.visible = t.isDrivingCar;
        if (t.isDrivingCar) {
          entry.carVisual.sync(
            {
              x: c.carX,
              y: c.carY,
              z: c.carZ,
              yaw: c.carYaw,
              speed: c.speedMps,
              steerAngle: 0,
              wheelSpin: c.walkDistance * 2.2,
            },
            false,
          );
        }
      }

      const customForHeld = t.equippedKiteCustomization;
      entry.rig.setHeldHandKite(
        customForHeld,
        t.hasHeldKite && entry.targetKite.mode !== 'flying',
        t.animMode === 'kite_collecting'
          ? 'collect'
          : t.animMode === 'kite_pickup_ground'
            ? 'pickup'
            : 'launch',
      );
      entry.rig.setBackKiteVisible(
        entry.targetKite.mode === 'stowed' && Boolean(customForHeld) && !t.hasHeldKite,
      );

      applyHumanCharacterAnimation(entry.rig, {
        mode: t.animMode,
        elapsedTime,
        walkDistance: c.walkDistance,
        speedMps: c.speedMps,
        headPitch: c.pitch,
        headYaw: 0,
        isPulling: t.isPulling,
        isReelingIn: t.isReelingIn,
        isLettingOut: t.isLettingOut,
        windingPhase: c.windingPhase,
        launchProgress: c.launchProgress,
        collectProgress: c.collectProgress,
        pickupProgress: c.pickupProgress,
        holdingLeftGear: Boolean(t.equippedCarretilhaId || t.equippedManivelaId),
        hasManivelaEquipped: Boolean(t.equippedManivelaId),
        steerAngle: t.bikeSteerAngle,
        isCarDriver: true,
        bambooSwingAlpha: c.bambooSwingAlpha,
        marimbaPhase: t.marimbaPhase,
        marimbaChargeAlpha: c.marimbaChargeAlpha,
        marimbaThrowAlpha: c.marimbaThrowAlpha,
        marimbaReelPhase: c.marimbaReelPhase,
      });
      entry.rig.updateAnchorMatrices(Boolean(t.equippedManivelaId));

      // Marimba line visual if active
      if (
        t.marimbaTipPos &&
        (t.marimbaPhase === 'flying' || t.marimbaPhase === 'snagged_target' || t.marimbaPhase === 'reeling')
      ) {
        entry.marimbaLineMesh.visible = true;
        entry.marimbaLinePositions[0] = entry.rig.marimbaExitWorld.x;
        entry.marimbaLinePositions[1] = entry.rig.marimbaExitWorld.y;
        entry.marimbaLinePositions[2] = entry.rig.marimbaExitWorld.z;
        entry.marimbaLinePositions[3] = t.marimbaTipPos[0];
        entry.marimbaLinePositions[4] = t.marimbaTipPos[1];
        entry.marimbaLinePositions[5] = t.marimbaTipPos[2];
        (entry.marimbaLineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      } else {
        entry.marimbaLineMesh.visible = false;
      }

      // Interpolate remote kite
      const ck = entry.currKite;
      const tk = entry.targetKite;
      ck.mode = tk.mode;
      ck.x += (tk.x - ck.x) * alpha;
      ck.y += (tk.y - ck.y) * alpha;
      ck.z += (tk.z - ck.z) * alpha;
      ck.vx += (tk.vx - ck.vx) * alpha;
      ck.vy += (tk.vy - ck.vy) * alpha;
      ck.vz += (tk.vz - ck.vz) * alpha;
      ck.yaw = lerpAngle(ck.yaw, tk.yaw, alpha);
      ck.pitch += (tk.pitch - ck.pitch) * alpha;
      ck.roll += (tk.roll - ck.roll) * alpha;
      ck.bicoAngle += (tk.bicoAngle - ck.bicoAngle) * alpha;
      ck.tension += (tk.tension - ck.tension) * alpha;
      ck.desbiquePulse += (tk.desbiquePulse - ck.desbiquePulse) * alpha;
      ck.windX = tk.windX;
      ck.windY = tk.windY;
      ck.windZ = tk.windZ;
      ck.isPulling = tk.isPulling;
      ck.desbiqueActive = tk.desbiqueActive;

      const isFlying = ck.mode === 'flying' && entry.kiteMesh !== null;
      if (entry.kiteMesh) {
        entry.kiteMesh.group.visible = isFlying;
      }
      entry.lineMesh.visible = isFlying && tk.linePoints.length >= 2;
      entry.cabrestoMesh.visible = isFlying;

      if (isFlying && entry.kiteMesh) {
        const km = entry.kiteMesh;
        km.group.position.set(ck.x, ck.y, ck.z);
        km.group.rotation.order = 'YXZ';
        km.group.rotation.set(ck.pitch, ck.yaw, ck.roll, 'YXZ');
        km.setWingFlex?.(ck.isPulling ? 0.55 : 0.12);
        km.group.updateMatrixWorld(true);

        // Update physical line points
        const pts = tk.linePoints;
        const nPts = Math.min(20, pts.length);
        if (nPts >= 2) {
          for (let i = 0; i < nPts; i++) {
            const pIdx = i * 3;
            if (i === 0) {
              entry.linePositions[pIdx] = entry.rig.handLineWorld.x;
              entry.linePositions[pIdx + 1] = entry.rig.handLineWorld.y;
              entry.linePositions[pIdx + 2] = entry.rig.handLineWorld.z;
            } else {
              entry.linePositions[pIdx] = pts[i][0];
              entry.linePositions[pIdx + 1] = pts[i][1];
              entry.linePositions[pIdx + 2] = pts[i][2];
            }
          }
          entry.lineGeo.setDrawRange(0, nPts);
          (entry.lineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
        }

        // Cabresto triangles from bridleTop / bridleBottom to last line point
        const bridleTopWorld = this.tmpVecA.copy(km.anchors.bridleTop).applyMatrix4(km.group.matrixWorld);
        const bridleBotWorld = this.tmpVecB.copy(km.anchors.bridleBottom).applyMatrix4(km.group.matrixWorld);
        const knotPt = pts.length > 0 ? pts[pts.length - 1] : [ck.x, ck.y, ck.z];
        entry.cabrestoPositions[0] = bridleTopWorld.x;
        entry.cabrestoPositions[1] = bridleTopWorld.y;
        entry.cabrestoPositions[2] = bridleTopWorld.z;
        entry.cabrestoPositions[3] = knotPt[0];
        entry.cabrestoPositions[4] = knotPt[1];
        entry.cabrestoPositions[5] = knotPt[2];
        entry.cabrestoPositions[6] = bridleBotWorld.x;
        entry.cabrestoPositions[7] = bridleBotWorld.y;
        entry.cabrestoPositions[8] = bridleBotWorld.z;
        (entry.cabrestoGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;

        // Real KiteRabiola simulation
        const activeModelId = t.equippedKiteModelId ?? 'tradicional';
        const showRab = kiteHasRabiola(activeModelId) && tk.rabiolaMeters > 0.2;
        entry.rabiola.setVisible(showRab);
        if (showRab) {
          const tailAnchorWorld = this.tmpVecC.copy(km.anchors.tailAnchor).applyMatrix4(km.group.matrixWorld);
          if (!entry.rabiolaInitialized) {
            this.tmpVecD.copy(KITE_LOCAL_FORWARD).applyQuaternion(km.group.quaternion);
            entry.rabiola.resetAt(tailAnchorWorld, this.tmpVecD);
            entry.rabiolaInitialized = true;
          }
          const faceNormal = this.tmpVecD.copy(KITE_WORLD_UP).applyQuaternion(km.group.quaternion);
          this._rabCenterScratch.x = ck.x;
          this._rabCenterScratch.y = ck.y;
          this._rabCenterScratch.z = ck.z;
          this._rabFaceScratch.x = faceNormal.x;
          this._rabFaceScratch.y = faceNormal.y;
          this._rabFaceScratch.z = faceNormal.z;
          const rw = this._rabWindScratch;
          rw.windX = ck.windX;
          rw.windY = ck.windY;
          rw.windZ = ck.windZ;
          rw.kiteVx = ck.vx;
          rw.kiteVy = ck.vy;
          rw.kiteVz = ck.vz;
          rw.kiteCenterWorld = this._rabCenterScratch;
          rw.kiteFaceNormal = this._rabFaceScratch;
          rw.tension = ck.tension;
          rw.isPulling = ck.isPulling;
          rw.desbiqueActive = ck.desbiqueActive;
          rw.desbiquePulse = ck.desbiquePulse;
          entry.rabiola.update(
            tailAnchorWorld,
            rw,
            elapsedTime,
            dt,
            surfaceHeightAt,
          );
        }
      } else {
        entry.rabiola.setVisible(false);
        entry.rabiolaInitialized = false;
      }
    }

    // Update active cruzo spark marker for local player's duels
    let localCruzo: CruzoSyncPair | null = null;
    if (localPlayerId) {
      localCruzo =
        this.cruzoPairs.find(
          (p) => p.playerAId === localPlayerId || p.playerBId === localPlayerId,
        ) ?? this.cruzoPairs[0] ?? null;
    } else if (this.cruzoPairs.length > 0) {
      localCruzo = this.cruzoPairs[0];
    }
    if (localCruzo) {
      this.cruzoSparkMesh.visible = true;
      this.cruzoSparkMesh.position.set(localCruzo.contactX, localCruzo.contactY, localCruzo.contactZ);
      const pulse = 0.8 + Math.sin(elapsedTime * 28) * 0.45;
      this.cruzoSparkMesh.scale.setScalar(pulse);
      this.cruzoSparkMesh.rotation.y += dt * 12;
    } else {
      this.cruzoSparkMesh.visible = false;
    }

    // Update shared online cut kites
    for (const cEntry of this.cutKites.values()) {
      const ck = cEntry.snapshot;
      cEntry.currX += (ck.x - cEntry.currX) * alpha;
      cEntry.currY += (ck.y - cEntry.currY) * alpha;
      cEntry.currZ += (ck.z - cEntry.currZ) * alpha;
      cEntry.currYaw = lerpAngle(cEntry.currYaw, ck.yaw, alpha);
      cEntry.currPitch += (ck.pitch - cEntry.currPitch) * alpha;
      cEntry.currRoll += (ck.roll - cEntry.currRoll) * alpha;

      cEntry.kiteMesh.group.position.set(cEntry.currX, cEntry.currY, cEntry.currZ);
      cEntry.kiteMesh.group.rotation.set(cEntry.currPitch, cEntry.currYaw, cEntry.currRoll, 'YXZ');
      cEntry.kiteMesh.group.updateMatrixWorld(true);

      const tailAnchorWorld = this.tmpVecC
        .copy(cEntry.kiteMesh.anchors.tailAnchor)
        .applyMatrix4(cEntry.kiteMesh.group.matrixWorld);
      if (kiteHasRabiola(ck.modelId) && ck.rabiolaMeters > 0.2) {
        cEntry.rabiola.setVisible(true);
        if (!cEntry.rabiolaInitialized) {
          this.tmpVecD.set(0, -1, 0);
          cEntry.rabiola.resetAt(tailAnchorWorld, this.tmpVecD);
          cEntry.rabiolaInitialized = true;
        }
        const cw = this._cutRabWindScratch;
        cw.kiteVx = ck.vx;
        cw.kiteVy = ck.vy;
        cw.kiteVz = ck.vz;
        cEntry.rabiola.update(
          tailAnchorWorld,
          cw,
          elapsedTime,
          dt,
          surfaceHeightAt,
        );
      } else {
        cEntry.rabiola.setVisible(false);
      }

      // Trailing line hanging from falling cut kite
      const trailLen = Math.min(18, Math.max(1.5, ck.trailingLineMeters));
      const endY = Math.max(surfaceHeightAt(cEntry.currX, cEntry.currZ) + 0.08, cEntry.currY - trailLen);
      cEntry.trailPositions[0] = cEntry.currX;
      cEntry.trailPositions[1] = cEntry.currY;
      cEntry.trailPositions[2] = cEntry.currZ;
      cEntry.trailPositions[3] = cEntry.currX - ck.vx * 0.45;
      cEntry.trailPositions[4] = endY;
      cEntry.trailPositions[5] = cEntry.currZ - ck.vz * 0.45;
      (cEntry.trailGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  public findNearestCollectibleCutKite(player: {
    x: number;
    y: number;
    z: number;
  }): ServerCutKiteSnapshot | null {
    let best: ServerCutKiteSnapshot | null = null;
    let bestDist = 4.2;
    for (const c of this.cutKites.values()) {
      const dx = c.currX - player.x;
      const dy = c.currY - (player.y + 0.9);
      const dz = c.currZ - player.z;
      const d = Math.hypot(dx, dz);
      if (d <= bestDist && Math.abs(dy) <= 3.2) {
        bestDist = d;
        best = { ...c.snapshot, x: c.currX, y: c.currY, z: c.currZ };
      }
    }
    return best;
  }

  public findAparoInterceptByPlayerLine(
    playerLinePts: Vec3[],
    localPlayerId: string | null,
  ): ServerCutKiteSnapshot | null {
    if (playerLinePts.length < 3) return null;
    const posA = new Float32Array(playerLinePts.length * 3);
    for (let i = 0; i < playerLinePts.length; i++) {
      posA[i * 3] = playerLinePts[i].x;
      posA[i * 3 + 1] = playerLinePts[i].y;
      posA[i * 3 + 2] = playerLinePts[i].z;
    }
    const posB = new Float32Array(3 * 3);
    for (const c of this.cutKites.values()) {
      const ck = c.snapshot;
      if (ck.phase !== 'falling') continue;
      // Only allow catching airborne cut kites that aren't literally ours being cut right at instant 0
      if (localPlayerId && ck.fromPlayerId === localPlayerId && Date.now() - ck.createdAt < 1200) {
        continue;
      }
      const trailLen = Math.min(18, Math.max(1.5, ck.trailingLineMeters));
      const endX = c.currX - ck.vx * 0.45;
      const endY = Math.max(surfaceHeightAt(c.currX, c.currZ) + 0.1, c.currY - trailLen);
      const endZ = c.currZ - ck.vz * 0.45;
      posB[0] = c.currX;
      posB[1] = c.currY;
      posB[2] = c.currZ;
      posB[3] = (c.currX + endX) * 0.5;
      posB[4] = (c.currY + endY) * 0.5;
      posB[5] = (c.currZ + endZ) * 0.5;
      posB[6] = endX;
      posB[7] = endY;
      posB[8] = endZ;
      const match = findClosestPolylineCrossing(
        posA,
        0,
        playerLinePts.length,
        posB,
        0,
        3,
        0.05,
        0.98,
        0.02,
        0.98,
        1.45,
      );
      if (match && match.dist <= 1.4) {
        return { ...ck, x: c.currX, y: c.currY, z: c.currZ };
      }
    }
    return null;
  }

  public getCruzoForLocalPlayer(localPlayerId: string | null): CruzoSyncPair | null {
    if (!localPlayerId) return null;
    return (
      this.cruzoPairs.find(
        (p) => p.playerAId === localPlayerId || p.playerBId === localPlayerId,
      ) ?? null
    );
  }

  public getRemoteFlyingCount(): number {
    let count = 0;
    for (const entry of this.players.values()) {
      if (entry.targetKite.mode === 'flying') count += 1;
    }
    return count;
  }

  public getActiveCutKitesCount(): number {
    return this.cutKites.size;
  }

  private disposeCutKiteVisual(entry: OnlineCutKiteEntry): void {
    this.scene.remove(entry.kiteMesh.group);
    entry.kiteMesh.dispose();
    this.scene.remove(entry.rabiola.group);
    entry.rabiola.dispose();
    this.scene.remove(entry.trailMesh);
    entry.trailGeo.dispose();
    (entry.trailMesh.material as THREE.Material).dispose();
  }

  private disposeRemotePlayer(entry: RemotePlayerEntry): void {
    this.scene.remove(entry.rig.group);
    entry.nameplate.dispose();
    entry.rig.dispose();
    if (entry.bikeVisual) {
      this.scene.remove(entry.bikeVisual.group);
      entry.bikeVisual.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
    }
    if (entry.carVisual) {
      this.scene.remove(entry.carVisual.group);
      entry.carVisual.dispose();
    }
    if (entry.kiteMesh) {
      this.scene.remove(entry.kiteMesh.group);
      entry.kiteMesh.dispose();
    }
    this.scene.remove(entry.rabiola.group);
    entry.rabiola.dispose();
    this.scene.remove(entry.lineMesh);
    entry.lineGeo.dispose();
    entry.lineMat.dispose();
    this.scene.remove(entry.cabrestoMesh);
    entry.cabrestoGeo.dispose();
    (entry.cabrestoMesh.material as THREE.Material).dispose();
    this.scene.remove(entry.marimbaLineMesh);
    entry.marimbaLineGeo.dispose();
    (entry.marimbaLineMesh.material as THREE.Material).dispose();
  }

  public clearAll(): void {
    for (const entry of this.players.values()) {
      this.disposeRemotePlayer(entry);
    }
    this.players.clear();
    for (const cEntry of this.cutKites.values()) {
      this.disposeCutKiteVisual(cEntry);
    }
    this.cutKites.clear();
    this.cruzoPairs = [];
    this.cruzoSparkMesh.visible = false;
  }

  public dispose(): void {
    this.clearAll();
    this.scene.remove(this.cruzoSparkMesh);
    this.cruzoSparkGeo.dispose();
    this.cruzoSparkMat.dispose();
  }
}
