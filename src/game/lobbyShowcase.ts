import * as THREE from 'three';
import type { SharedBuilderResources } from './builders';
import {
  createDefaultCustomizationForModel,
  createSilkShape,
  type SilkShape,
} from './kiteCustomization';
import { createDelicateThreadMaterial } from './kiteLine';
import { buildBrazilianKite, type BrazilianKiteInstance } from './kiteModel';
import { KiteRabiola, type RabiolaWindState } from './kiteRabiola';
import {
  createCurvedPalmFrondGeo,
  createLeafClusterGeo,
  createOrganicTreeTrunkGeo,
} from './organicMeshes';

export const LOBBY_SHOWCASE_ORIGIN = new THREE.Vector3(-3600, 0, -3600);

function streetCenterX(localZ: number): number {
  const t = 44 - localZ;
  return Math.sin(t * 0.018) * 5.6 + Math.max(0, t - 42) * 0.08;
}

interface FloatingShowcaseKite {
  kite: BrazilianKiteInstance;
  rabiola: KiteRabiola;
  line: THREE.Line;
  linePositions: Float32Array;
  basePos: THREE.Vector3;
  anchorGround: THREE.Vector3;
  phaseOffset: number;
  orbitAmpX: number;
  orbitAmpY: number;
  baseYaw: number;
}

interface SwayingTreeRef {
  obj: THREE.Object3D;
  phaseOffset: number;
}

export class LobbyShowcaseDiorama {
  public readonly root: THREE.Group;
  private disposables: Array<{ dispose: () => void }> = [];
  private floatingKites: FloatingShowcaseKite[] = [];
  private swayingTrees: SwayingTreeRef[] = [];
  private readonly tailWorldScratch = new THREE.Vector3();
  private readonly groundZeroFn = () => 0;
  private readonly windScratch: RabiolaWindState = {
    windX: 2.6,
    windY: 0.4,
    windZ: -1.6,
    kiteVx: 0,
    kiteVy: 0,
    kiteVz: 0,
    desbiquePulse: 0.35,
    isPulling: false,
  };

  constructor(res: SharedBuilderResources, maxAnisotropy = 4, castShadows = false) {
    this.root = new THREE.Group();
    this.root.position.copy(LOBBY_SHOWCASE_ORIGIN);

    const { textures } = res;

    // 1. Sunlit green Brazilian ground & soft distant mountain silhouettes (warm hazy horizon)
    const groundGeo = new THREE.PlaneGeometry(520, 520);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x5c9a43,
      map: textures.terrainDetailMap,
      roughness: 0.92,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(0, -0.02, -75);
    groundMesh.receiveShadow = true;
    this.root.add(groundMesh);
    this.disposables.push(groundGeo, groundMat);

    // Distant gentle sunny Serra ridge far beyond the end of the neighborhood street
    const hillGeo = new THREE.SphereGeometry(85, 24, 16);
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x4f8d58,
      roughness: 0.96,
      metalness: 0.0,
    });
    const farHillMat = new THREE.MeshStandardMaterial({
      color: 0x6ba2b8,
      roughness: 0.96,
      metalness: 0.0,
    });
    const hillConfigs = [
      { x: -130, y: -62, z: -245, sx: 2.3, sy: 0.95, sz: 1.4, mat: hillMat },
      { x: 18, y: -64, z: -265, sx: 2.8, sy: 0.95, sz: 1.5, mat: farHillMat },
      { x: 155, y: -60, z: -235, sx: 2.2, sy: 0.96, sz: 1.3, mat: hillMat },
    ];
    for (const hc of hillConfigs) {
      const hill = new THREE.Mesh(hillGeo, hc.mat);
      hill.position.set(hc.x, hc.y, hc.z);
      hill.scale.set(hc.sx, hc.sy, hc.sz);
      this.root.add(hill);
    }
    this.disposables.push(hillGeo, hillMat, farHillMat);

    // 2. Curved asphalt avenue + concrete sidewalks + yellow street dashes
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xd0d6de,
      map: textures.asphaltMap,
      normalMap: textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.9,
      roughnessMap: textures.asphaltRoughness,
      metalness: 0.02,
    });
    const dashMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.65,
    });
    this.disposables.push(roadMat, dashMat);

    const zStart = 66;
    const zEnd = -180;
    const segs = 72;
    const roadHalfW = 4.75;
    const walkW = 3.9;

    const rVerts: number[] = [];
    const rUvs: number[] = [];
    const rIdx: number[] = [];
    const wVerts: number[] = [];
    const wUvs: number[] = [];
    const wIdx: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const z = zStart + (zEnd - zStart) * t;
      const cx = streetCenterX(z);
      const slope = streetCenterX(z + 0.5) - streetCenterX(z - 0.5);
      const inv = 1 / Math.hypot(1, slope);
      const px = inv;
      const pz = -slope * inv;

      const lx = cx - px * roadHalfW;
      const lz = z - pz * roadHalfW;
      const rx = cx + px * roadHalfW;
      const rz = z + pz * roadHalfW;

      rVerts.push(lx, 0.04, lz, rx, 0.04, rz);
      rUvs.push(0, t * 22, 1, t * 22);

      const lOutX = cx - px * (roadHalfW + walkW);
      const lOutZ = z - pz * (roadHalfW + walkW);
      const rOutX = cx + px * (roadHalfW + walkW);
      const rOutZ = z + pz * (roadHalfW + walkW);
      wVerts.push(
        lOutX, 0.14, lOutZ,
        lx, 0.14, lz,
        rx, 0.14, rz,
        rOutX, 0.14, rOutZ,
      );
      wUvs.push(0, t * 22, 1, t * 22, 0, t * 22, 1, t * 22);

      if (i < segs) {
        const r0 = i * 2;
        const r1 = (i + 1) * 2;
        rIdx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);

        const w0 = i * 4;
        const w1 = (i + 1) * 4;
        wIdx.push(w0, w0 + 1, w1, w0 + 1, w1 + 1, w1);
        wIdx.push(w0 + 2, w0 + 3, w1 + 2, w0 + 3, w1 + 3, w1 + 2);
      }
    }

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
    rGeo.setIndex(rIdx);
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeo, roadMat);
    rMesh.receiveShadow = true;
    this.root.add(rMesh);

    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wVerts, 3));
    wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUvs, 2));
    wGeo.setIndex(wIdx);
    wGeo.computeVertexNormals();
    const wMesh = new THREE.Mesh(wGeo, res.concreteMat);
    wMesh.receiveShadow = true;
    this.root.add(wMesh);
    this.disposables.push(rGeo, wGeo);

    const dashGeo = new THREE.BoxGeometry(0.18, 0.02, 2.5);
    this.disposables.push(dashGeo);
    for (let z = 54; z >= -160; z -= 6.5) {
      const cx = streetCenterX(z);
      const yaw = Math.atan2(streetCenterX(z - 1) - streetCenterX(z + 1), -2);
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.position.set(cx, 0.055, z);
      dash.rotation.y = yaw;
      this.root.add(dash);
    }

    // 3. Vibrant Colorful Brazilian Neighborhood Houses & Garden Walls on Both Sides
    const housePalettes = [
      { wall: 0xf0b85b, trim: 0xfdf6e7 }, // Sunny ochre
      { wall: 0xe67d64, trim: 0xfff7ed }, // Terracotta coral
      { wall: 0x73bae6, trim: 0xf8fafc }, // Sky blue
      { wall: 0x80cea3, trim: 0xfefce8 }, // Mint green
      { wall: 0xf4ead5, trim: 0xd97706 }, // Warm cream
      { wall: 0xd97b55, trim: 0xfef3c7 }, // Warm brick/clay
      { wall: 0xf5d178, trim: 0xffffff }, // Butter yellow
    ];

    const houseGroup = new THREE.Group();
    this.root.add(houseGroup);

    const shutterMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.78 });
    const balconyRailMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.65 });
    const awningRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 });
    const awningBlueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.72 });
    const muroMat = new THREE.MeshStandardMaterial({ color: 0xe5dfd3, roughness: 0.9 });
    this.disposables.push(shutterMat, balconyRailMat, awningRedMat, awningBlueMat, muroMat);

    const wallMatPool = housePalettes.map((p) => {
      const m = new THREE.MeshStandardMaterial({ color: p.wall, roughness: 0.85, metalness: 0.02 });
      const tm = new THREE.MeshStandardMaterial({ color: p.trim, roughness: 0.8, metalness: 0.02 });
      this.disposables.push(m, tm);
      return { wallMat: m, trimMat: tm };
    });

    const addStreetHouse = (
      x: number,
      z: number,
      rotY: number,
      w: number,
      d: number,
      stories: 1 | 2,
      palIdx: number,
      hasBalcony: boolean,
      hasAwning: boolean,
    ) => {
      const g = new THREE.Group();
      g.position.set(x, 0.1, z);
      g.rotation.y = rotY;
      const pal = wallMatPool[palIdx % wallMatPool.length];
      const floorH = 3.15;
      const totalH = floorH * stories;

      const bodyGeo = new THREE.BoxGeometry(w, totalH, d);
      const bodyMesh = new THREE.Mesh(bodyGeo, pal.wallMat);
      bodyMesh.position.y = totalH * 0.5;
      bodyMesh.castShadow = castShadows;
      bodyMesh.receiveShadow = true;
      g.add(bodyMesh);
      this.disposables.push(bodyGeo);

      const plinthGeo = new THREE.BoxGeometry(w + 0.25, 0.4, d + 0.25);
      const plinth = new THREE.Mesh(plinthGeo, pal.trimMat);
      plinth.position.y = 0.2;
      g.add(plinth);
      this.disposables.push(plinthGeo);

      // Low front yard wall (muro) along sidewalk
      const muroGeo = new THREE.BoxGeometry(w + 1.4, 1.05, 0.22);
      const muro = new THREE.Mesh(muroGeo, muroMat);
      muro.position.set(0, 0.52, d * 0.5 + 1.6);
      muro.receiveShadow = true;
      g.add(muro);
      this.disposables.push(muroGeo);

      const gable = new THREE.Mesh(res.gableGeo, pal.trimMat);
      gable.position.set(0, totalH, 0);
      gable.scale.set(w + 0.08, 1.35, d + 0.08);
      g.add(gable);

      const roofSlopeLen = Math.hypot(d * 0.5 + 0.45, 1.35);
      const roofAngle = Math.atan2(1.35, d * 0.5);
      const roofGeo = new THREE.BoxGeometry(w + 0.85, 0.14, roofSlopeLen);
      this.disposables.push(roofGeo);
      for (const side of [-1, 1]) {
        const slopeMesh = new THREE.Mesh(roofGeo, res.clayTileMat);
        slopeMesh.position.set(0, totalH + 0.68, side * (d * 0.26));
        slopeMesh.rotation.x = side * roofAngle;
        slopeMesh.castShadow = castShadows;
        g.add(slopeMesh);
      }

      const winGeo = new THREE.BoxGeometry(1.05, 1.15, 0.14);
      const doorGeo = new THREE.BoxGeometry(1.15, 2.25, 0.16);
      this.disposables.push(winGeo, doorGeo);

      for (let fl = 0; fl < stories; fl++) {
        const wy = fl * floorH + 1.65;
        for (const wx of [-w * 0.27, w * 0.27]) {
          if (fl === 0 && wx < 0) continue;
          const win = new THREE.Mesh(winGeo, res.glassWindowMat);
          win.position.set(wx, wy, d * 0.5 + 0.04);
          g.add(win);

          const frameGeo = new THREE.BoxGeometry(1.22, 1.3, 0.08);
          const frame = new THREE.Mesh(frameGeo, pal.trimMat);
          frame.position.set(wx, wy, d * 0.5 + 0.01);
          g.add(frame);
          this.disposables.push(frameGeo);
        }

        // Camera-facing end windows so angled houses never show blank side walls
        for (const sideX of [-1, 1] as const) {
          const sWin = new THREE.Mesh(winGeo, res.glassWindowMat);
          sWin.rotation.y = Math.PI / 2;
          sWin.position.set(sideX * (w * 0.5 + 0.04), wy, 0);
          g.add(sWin);

          const sFrameGeo = new THREE.BoxGeometry(0.08, 1.3, 1.22);
          const sFrame = new THREE.Mesh(sFrameGeo, pal.trimMat);
          sFrame.position.set(sideX * (w * 0.5 + 0.01), wy, 0);
          g.add(sFrame);
          this.disposables.push(sFrameGeo);
        }
      }

      const door = new THREE.Mesh(doorGeo, shutterMat);
      door.position.set(-w * 0.24, 1.15, d * 0.5 + 0.04);
      g.add(door);

      if (stories === 2 && hasBalcony) {
        const slabGeo = new THREE.BoxGeometry(w * 0.82, 0.16, 1.25);
        const slab = new THREE.Mesh(slabGeo, pal.trimMat);
        slab.position.set(0, floorH + 0.05, d * 0.5 + 0.6);
        g.add(slab);

        const railGeo = new THREE.BoxGeometry(w * 0.82, 0.85, 0.08);
        const rail = new THREE.Mesh(railGeo, balconyRailMat);
        rail.position.set(0, floorH + 0.55, d * 0.5 + 1.18);
        g.add(rail);
        this.disposables.push(slabGeo, railGeo);
      }

      if (hasAwning) {
        const awGeo = new THREE.BoxGeometry(w * 0.86, 0.12, 1.45);
        const aw = new THREE.Mesh(awGeo, palIdx % 2 === 0 ? awningRedMat : awningBlueMat);
        aw.position.set(0, 2.55, d * 0.5 + 0.65);
        aw.rotation.x = 0.28;
        g.add(aw);
        this.disposables.push(awGeo);
      }

      const tank = new THREE.Mesh(res.tankBodyGeo, res.waterTankBlueMat);
      tank.position.set(w * 0.26, totalH + 0.72, -d * 0.22);
      tank.scale.set(0.75, 0.75, 0.75);
      g.add(tank);

      houseGroup.add(g);
    };

    let palCounter = 0;
    for (let z = 25; z >= -155; z -= 12.0) {
      const cx = streetCenterX(z);
      const tangentYaw = Math.atan2(streetCenterX(z - 1) - streetCenterX(z + 1), -2);

      // Left row facing street (+X) with gentle diagonal turn so facades & roofs are visible
      const leftOffset = 13.6 + ((palCounter * 3) % 2) * 0.8;
      addStreetHouse(
        cx - leftOffset,
        z,
        tangentYaw + Math.PI / 2 - 0.12,
        8.6 + (palCounter % 3) * 1.1,
        7.6,
        palCounter % 3 === 0 ? 1 : 2,
        palCounter,
        palCounter % 2 === 0,
        palCounter % 4 === 1,
      );

      // Right row facing street (-X)
      const rightOffset = 13.4 + ((palCounter * 5) % 2) * 0.8;
      addStreetHouse(
        cx + rightOffset,
        z - 2.5,
        tangentYaw - Math.PI / 2 + 0.12,
        8.8 + ((palCounter + 1) % 3) * 1.0,
        7.8,
        (palCounter + 1) % 4 === 0 ? 1 : 2,
        palCounter + 3,
        (palCounter + 1) % 2 === 0,
        palCounter % 3 === 2,
      );
      palCounter++;
    }

    // 4. Lush Tropical Mango Trees & Palms framing the street & upper right corner (like Reference)
    const trunkGeo = createOrganicTreeTrunkGeo();
    const canopyGeo = createLeafClusterGeo(1.75);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.foliageMap,
      normalMap: textures.foliageNormal,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.82,
    });
    const frondGeo = createCurvedPalmFrondGeo(2.8);
    const palmLeafMat = new THREE.MeshStandardMaterial({
      color: 0x3b8c36,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    this.disposables.push(trunkGeo, canopyGeo, canopyMat, frondGeo, palmLeafMat);

    const addMangoTree = (x: number, z: number, scale: number, tintHex: number) => {
      const tree = new THREE.Group();
      tree.position.set(x, 0.1, z);
      const tr = new THREE.Mesh(trunkGeo, res.barkMat);
      tr.scale.setScalar(scale);
      tr.castShadow = castShadows;
      tree.add(tr);

      const treeLeafMat = canopyMat.clone();
      treeLeafMat.color.setHex(tintHex);
      this.disposables.push(treeLeafMat);
      const can = new THREE.Mesh(canopyGeo, treeLeafMat);
      can.position.set(0, 3.6 * scale, 0);
      can.scale.setScalar(scale * 1.25);
      can.castShadow = castShadows;
      tree.add(can);

      this.root.add(tree);
      this.swayingTrees.push({ obj: can, phaseOffset: x * 0.3 + z * 0.2 });
    };

    const addPalmTree = (x: number, z: number, heightScale: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.1, z);
      const tGeo = new THREE.CylinderGeometry(0.14, 0.24, 5.6 * heightScale, 8);
      const trunk = new THREE.Mesh(tGeo, res.palmTrunkMat);
      trunk.position.y = 2.8 * heightScale;
      trunk.castShadow = castShadows;
      g.add(trunk);
      this.disposables.push(tGeo);

      const crown = new THREE.Group();
      crown.position.y = 5.5 * heightScale;
      for (let f = 0; f < 7; f++) {
        const frond = new THREE.Mesh(frondGeo, palmLeafMat);
        frond.rotation.y = (f / 7) * Math.PI * 2;
        frond.rotation.x = 0.28 + (f % 2) * 0.14;
        crown.add(frond);
      }
      g.add(crown);
      this.root.add(g);
      this.swayingTrees.push({ obj: crown, phaseOffset: x * 0.2 + z * 0.4 });
    };

    const treePlacements = [
      // Right foreground canopy framing upper right edge cleanly clear of house walls
      { x: 10.6, z: 29.8, s: 1.55, kind: 'mango' as const, tint: 0x4ca638 },
      { x: 13.5, z: 16.5, s: 1.85, kind: 'mango' as const, tint: 0x3b8c2a },
      { x: -11.4, z: 15, s: 1.45, kind: 'mango' as const, tint: 0x4ca638 },
      { x: 10.6, z: -2, s: 1.45, kind: 'palm' as const, tint: 0x3b8c36 },
      { x: -11.0, z: -18, s: 1.5, kind: 'mango' as const, tint: 0x429b31 },
      { x: 14.2, z: -34, s: 1.75, kind: 'mango' as const, tint: 0x52ad3c },
      { x: -13.5, z: -52, s: 1.55, kind: 'palm' as const, tint: 0x3b8c36 },
      { x: 16.5, z: -70, s: 1.85, kind: 'mango' as const, tint: 0x3f912f },
      { x: -12.0, z: -90, s: 1.7, kind: 'mango' as const, tint: 0x49a236 },
      { x: 18.0, z: -114, s: 1.8, kind: 'mango' as const, tint: 0x3b8c2a },
    ];
    for (const tp of treePlacements) {
      const cx = streetCenterX(tp.z);
      if (tp.kind === 'palm') {
        addPalmTree(cx + tp.x, tp.z, tp.s);
      } else {
        addMangoTree(cx + tp.x, tp.z, tp.s, tp.tint);
      }
    }

    // 5. Utility Poles & Sagging Electrical Wires Crossing Over the Sunny Street
    const wireMat = new THREE.LineBasicMaterial({ color: 0x161b22 });
    const lampGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde047,
      emissiveIntensity: 0.4,
    });
    this.disposables.push(wireMat, lampGlowMat);

    const poleTopsLeft: THREE.Vector3[] = [];
    const poleTopsRight: THREE.Vector3[] = [];
    const poleZStops = [28, 4, -22, -48, -76, -104, -132];

    for (const pz of poleZStops) {
      const cx = streetCenterX(pz);
      for (const side of [-1, 1] as const) {
        const px = cx + side * 5.25;
        const pGroup = new THREE.Group();
        pGroup.position.set(px, 0.14, pz);

        const poleMesh = new THREE.Mesh(res.poleGeo, res.concreteMat);
        poleMesh.position.y = 4.2;
        poleMesh.castShadow = castShadows;
        pGroup.add(poleMesh);

        const crossArmGeo = new THREE.BoxGeometry(1.65, 0.12, 0.14);
        const arm = new THREE.Mesh(crossArmGeo, res.darkSteelMat);
        arm.position.y = 7.9;
        pGroup.add(arm);
        this.disposables.push(crossArmGeo);

        const lampArmGeo = new THREE.BoxGeometry(1.1, 0.07, 0.07);
        const lampArm = new THREE.Mesh(lampArmGeo, res.darkSteelMat);
        lampArm.position.set(-side * 0.55, 6.9, 0);
        pGroup.add(lampArm);
        this.disposables.push(lampArmGeo);

        const bulbGeo = new THREE.BoxGeometry(0.32, 0.1, 0.18);
        const bulb = new THREE.Mesh(bulbGeo, lampGlowMat);
        bulb.position.set(-side * 1.05, 6.84, 0);
        pGroup.add(bulb);
        this.disposables.push(bulbGeo);

        this.root.add(pGroup);

        const topPt = new THREE.Vector3(px, 8.0, pz);
        if (side === -1) poleTopsLeft.push(topPt);
        else poleTopsRight.push(topPt);
      }
    }

    const addCatenaryWire = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const p = new THREE.Vector3().lerpVectors(a, b, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        pts.push(p);
      }
      const wGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const wire = new THREE.Line(wGeo, wireMat);
      this.root.add(wire);
      this.disposables.push(wGeo);
    };

    for (let i = 0; i < poleTopsLeft.length - 1; i++) {
      addCatenaryWire(
        poleTopsLeft[i].clone().add(new THREE.Vector3(-0.5, 0, 0)),
        poleTopsLeft[i + 1].clone().add(new THREE.Vector3(-0.5, 0, 0)),
        0.85,
      );
      addCatenaryWire(
        poleTopsLeft[i].clone().add(new THREE.Vector3(0.45, -0.1, 0)),
        poleTopsLeft[i + 1].clone().add(new THREE.Vector3(0.45, -0.1, 0)),
        0.95,
      );
      addCatenaryWire(
        poleTopsRight[i].clone().add(new THREE.Vector3(0.5, 0, 0)),
        poleTopsRight[i + 1].clone().add(new THREE.Vector3(0.5, 0, 0)),
        0.85,
      );
      addCatenaryWire(
        poleTopsRight[i].clone().add(new THREE.Vector3(-0.45, -0.1, 0)),
        poleTopsRight[i + 1].clone().add(new THREE.Vector3(-0.45, -0.1, 0)),
        0.95,
      );
      if (i % 2 === 0) {
        addCatenaryWire(poleTopsLeft[i], poleTopsRight[i], 0.55);
      }
    }

    // 6. Real 3D Traditional Brazilian Pipas (wide top, pinched lower waist, long sharp bico) soaring in the sunny sky
    const kiteConfigs: Array<{
      pos: THREE.Vector3;
      anchor: THREE.Vector3;
      baseColor: string;
      shapes: SilkShape[];
      rabPalette: string[];
      rabLen: number;
      scale: number;
      baseYaw: number;
    }> = [
      // Hero center-right kite (Blue / Black / White geometric like Reference Panel 2)
      {
        pos: new THREE.Vector3(2.4, 8.3, 24.5),
        anchor: new THREE.Vector3(-2.4, 1.5, 33.5),
        baseColor: '#1D4ED8',
        shapes: [
          createSilkShape('diamond', '#0F172A'),
          createSilkShape('chevron', '#F8FAFC'),
          createSilkShape('stripe_v', '#0B0F17'),
        ],
        rabPalette: ['#0B0F17', '#2563EB', '#F8FAFC'],
        rabLen: 9,
        scale: 2.9,
        baseYaw: -0.24,
      },
      // Secondary right kite (Green / Purple / Yellow like Reference Panel 2)
      {
        pos: new THREE.Vector3(5.4, 9.2, 20.5),
        anchor: new THREE.Vector3(5.8, 1.5, 30.0),
        baseColor: '#22C55E',
        shapes: [
          createSilkShape('cross', '#7C3AED'),
          createSilkShape('diamond', '#FACC15'),
          createSilkShape('frame_border', '#111827'),
        ],
        rabPalette: ['#7C3AED', '#22C55E', '#FACC15'],
        rabLen: 8,
        scale: 2.55,
        baseYaw: -0.34,
      },
      // Mid-sky third kite (Orange / Black / White)
      {
        pos: new THREE.Vector3(-4.2, 10.6, 5.0),
        anchor: new THREE.Vector3(-5.2, 1.5, 22.0),
        baseColor: '#F97316',
        shapes: [
          createSilkShape('checker', '#111827'),
          createSilkShape('chevron', '#FFFFFF'),
        ],
        rabPalette: ['#111827', '#F97316', '#FFFFFF'],
        rabLen: 8,
        scale: 2.35,
        baseYaw: 0.25,
      },
      // Higher distance kite down the avenue (Yellow / Crimson / Black)
      {
        pos: new THREE.Vector3(3.4, 12.2, -12.0),
        anchor: new THREE.Vector3(3.2, 1.5, 6.0),
        baseColor: '#FACC15',
        shapes: [
          createSilkShape('triangle', '#DC2626'),
          createSilkShape('band', '#111827'),
        ],
        rabPalette: ['#DC2626', '#FACC15', '#111827'],
        rabLen: 10,
        scale: 2.45,
        baseYaw: -0.18,
      },
    ];

    const threadMat = createDelicateThreadMaterial({
      color: 0xf1f5f9,
      nearAlpha: 0.28,
      farAlpha: 0.2,
    });
    this.disposables.push(threadMat);

    kiteConfigs.forEach((kc, idx) => {
      const custom = createDefaultCustomizationForModel('tradicional');
      custom.useClassicSilk = false;
      custom.silkBaseColor = kc.baseColor;
      custom.shapes = kc.shapes;

      const kite = buildBrazilianKite({
        scale: kc.scale,
        maxAnisotropy,
        castShadow: false,
        customization: custom,
      });
      kite.group.position.copy(kc.pos);
      this.root.add(kite.group);

      const rabiola = new KiteRabiola({
        totalLengthMeters: kc.rabLen,
        colorPalette: kc.rabPalette,
        randomSeed: 700 + idx * 131,
      });
      this.root.add(rabiola.group);
      rabiola.resetAt(
        kc.pos.clone().add(new THREE.Vector3(0, -0.3 * kc.scale, 0)),
        new THREE.Vector3(0.35, -0.75, 0.45).normalize(),
      );

      const linePositions = new Float32Array(12 * 3);
      const lGeo = new THREE.BufferGeometry();
      lGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
      const line = new THREE.Line(lGeo, threadMat);
      line.frustumCulled = false;
      this.root.add(line);

      this.disposables.push(kite, rabiola, lGeo);
      this.floatingKites.push({
        kite,
        rabiola,
        line,
        linePositions,
        basePos: kc.pos.clone(),
        anchorGround: kc.anchor.clone(),
        phaseOffset: idx * 1.55,
        orbitAmpX: 0.85 + (idx % 2) * 0.35,
        orbitAmpY: 0.5 + (idx % 3) * 0.16,
        baseYaw: kc.baseYaw,
      });
    });

    this.root.visible = false;
  }

  public update(timeSec: number, dt: number): void {
    if (!this.root.visible) return;

    for (const st of this.swayingTrees) {
      st.obj.rotation.z = Math.sin(timeSec * 1.1 + st.phaseOffset) * 0.025;
      st.obj.rotation.x = Math.cos(timeSec * 0.85 + st.phaseOffset) * 0.016;
    }

    const tailWorld = this.tailWorldScratch;
    const rw = this.windScratch;

    for (const fk of this.floatingKites) {
      const t = timeSec + fk.phaseOffset;
      const nx = fk.basePos.x + Math.sin(t * 0.85) * fk.orbitAmpX;
      const ny = fk.basePos.y + Math.sin(t * 1.25 + 0.7) * fk.orbitAmpY;
      const nz = fk.basePos.z + Math.cos(t * 0.7) * 0.55;

      const vx = Math.cos(t * 0.85) * fk.orbitAmpX * 0.85;
      const vy = Math.cos(t * 1.25 + 0.7) * fk.orbitAmpY * 1.25;
      const vz = -Math.sin(t * 0.7) * 0.55 * 0.7;

      fk.kite.group.position.set(nx, ny, nz);
      // Tilt face gently toward camera so silk & bico silhouette read cleanly against blue sky
      fk.kite.group.rotation.set(
        -0.42 + Math.sin(t * 1.1) * 0.07,
        fk.baseYaw + Math.sin(t * 0.7) * 0.12,
        Math.sin(t * 1.4) * 0.18,
      );
      fk.kite.group.updateMatrixWorld();

      tailWorld
        .copy(fk.kite.anchors.tailAnchor)
        .applyMatrix4(fk.kite.group.matrixWorld);

      rw.kiteVx = vx;
      rw.kiteVy = vy;
      rw.kiteVz = vz;

      fk.rabiola.update(
        tailWorld,
        rw,
        timeSec,
        dt,
        this.groundZeroFn,
      );

      const posAttr = fk.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < 12; i++) {
        const u = i / 11;
        const lx = THREE.MathUtils.lerp(fk.anchorGround.x, nx, u);
        const ly = THREE.MathUtils.lerp(fk.anchorGround.y, ny, u) - Math.sin(u * Math.PI) * 1.05;
        const lz = THREE.MathUtils.lerp(fk.anchorGround.z, nz, u);
        fk.linePositions[i * 3] = lx;
        fk.linePositions[i * 3 + 1] = ly;
        fk.linePositions[i * 3 + 2] = lz;
      }
      posAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
    this.floatingKites = [];
    this.swayingTrees = [];
  }
}
