import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildBambooPoleModel } from '../game/bambooModels';
import {
  buildCustomCarretilha,
  getBotCarretilhaVariantById,
} from '../game/botCarretilha';
import {
  getModelId,
  normalizeNoseOrnament,
  supportsNoseOrnament,
  type KiteCustomizationConfig,
  type StickId,
} from '../game/kiteCustomization';
import { getLineTypeSpec } from '../game/kiteLineTypes';
import { buildTubinhoSpool3D } from '../game/tubinhoModel';
import { buildBrazilianKite, type BrazilianKiteInstance } from '../game/kiteModel';
import {
  getManivelaShopSpecById,
  MANIVELA_SHOP_CATALOG,
} from '../game/manivelaCatalog';
import { buildCustomManivela } from '../game/manivelaModels';
import { KiteRabiola } from '../game/kiteRabiola';
import {
  DEFAULT_MARIMBA_COLOR_ID,
  getMarimbaColorById,
  getMarimbaSpecById,
  type MarimbaColorId,
  type MarimbaId,
} from '../game/marimbaCatalog';
import { buildMarimbaModel } from '../game/marimbaModels';
import { getBambooSpecById, getSedaSpecById, type BambooId } from '../game/shopCatalog';

interface KitePreview3DProps {
  config: KiteCustomizationConfig;
  frameOnly: boolean;
  whiteSilkPreview: boolean;
  highlightStick: StickId | null;
  previewMode?: 'kite' | 'carretilha' | 'manivela' | 'linha' | 'bamboo' | 'rabiola' | 'marimba';
  carretilhaVariantId?: string | null;
  manivelaId?: string | null;
  lineTypeId?: string | null;
  bambooId?: BambooId | null;
  rabiolaPalette?: readonly string[] | null;
  marimbaSpecId?: MarimbaId | null;
  marimbaColorId?: MarimbaColorId | null;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export const KitePreview3D: React.FC<KitePreview3DProps> = ({
  config,
  frameOnly,
  whiteSilkPreview,
  highlightStick,
  previewMode = 'kite',
  carretilhaVariantId = null,
  manivelaId = null,
  lineTypeId = null,
  bambooId = null,
  rabiolaPalette = null,
  marimbaSpecId = null,
  marimbaColorId = null,
}) => {
  const rabiolaPaletteKey = rabiolaPalette ? rabiolaPalette.join(',') : '';
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const kiteRef = useRef<BrazilianKiteInstance | null>(null);
  const propGroupRef = useRef<THREE.Group | null>(null);
  const propDisposablesRef = useRef<Array<{ dispose: () => void }>>([]);

  const previewModelId = getModelId(config);
  const hasBlueMiniKiteOrnament =
    previewMode === 'kite' &&
    !frameOnly &&
    supportsNoseOrnament(previewModelId) &&
    normalizeNoseOrnament(config.noseOrnament, previewModelId).modelId === 'pipinha_diamante';
  const defaultDist = hasBlueMiniKiteOrnament ? 2.25 : 2.05;
  const targetY = hasBlueMiniKiteOrnament ? 0.05 : 0;

  const orbitRef = useRef({ yaw: 0.28, pitch: 0.14, dist: defaultDist });
  const targetYRef = useRef(targetY);
  targetYRef.current = targetY;
  const defaultDistRef = useRef(defaultDist);
  const prevDefaultDistRef = useRef(defaultDist);
  defaultDistRef.current = defaultDist;

  if (prevDefaultDistRef.current !== defaultDist) {
    if (
      Math.abs(orbitRef.current.dist - prevDefaultDistRef.current) < 0.05 ||
      (hasBlueMiniKiteOrnament && orbitRef.current.dist < defaultDist)
    ) {
      orbitRef.current.dist = defaultDist;
    }
    prevDefaultDistRef.current = defaultDist;
  }

  const dragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const backLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const [viewAngleLabel, setViewAngleLabel] = useState<'Frente' | 'Verso' | '3D'>('3D');
  const [studioLighting, setStudioLighting] = useState<'dia' | 'noite'>('dia');
  const studioLightingRef = useRef<'dia' | 'noite'>('dia');
  studioLightingRef.current = studioLighting;

  const renderNow = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;

    const { yaw, pitch, dist } = orbitRef.current;
    const lookY = targetYRef.current;
    const clampedPitch = Math.max(-1.25, Math.min(1.25, pitch));
    const cosP = Math.cos(clampedPitch);
    camera.position.set(
      Math.sin(yaw) * cosP * dist,
      lookY + Math.sin(clampedPitch) * dist,
      Math.cos(yaw) * cosP * dist,
    );
    camera.lookAt(0, lookY, 0);
    renderer.render(scene, camera);
  };

  // Mount Three.js preview viewport once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const isSoftware = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftware,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const w = el.clientWidth || 420;
    const h = el.clientHeight || 420;
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'shop-preview-canvas');
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x162230);

    // Subtle reference workshop grid behind/below kite
    const grid = new THREE.GridHelper(3.2, 16, 0x334155, 0x223044);
    grid.position.y = -0.82;
    scene.add(grid);

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.05, 30);

    // Three-point studio lighting so front & back faces are clearly visible
    const keyLight = new THREE.DirectionalLight(0xfff7e6, 2.1);
    keyLight.position.set(2.2, 2.8, 3.0);
    scene.add(keyLight);

    const backLight = new THREE.DirectionalLight(0xbae6fd, 1.45);
    backLight.position.set(-2.0, 1.4, -3.2);
    scene.add(backLight);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x475569, 1.15);
    scene.add(hemi);

    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    keyLightRef.current = keyLight;
    backLightRef.current = backLight;
    hemiLightRef.current = hemi;

    let resizeRafId = 0;
    let unmounted = false;
    const ro = new ResizeObserver(() => {
      if (unmounted) return;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (unmounted) return;
        const nw = el.clientWidth;
        const nh = el.clientHeight;
        if (nw > 0 && nh > 0) {
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh, false);
          renderNow();
        }
      });
    });
    ro.observe(el);

    return () => {
      unmounted = true;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      ro.disconnect();
      if (kiteRef.current) {
        scene.remove(kiteRef.current.group);
        kiteRef.current.dispose();
        kiteRef.current = null;
      }
      if (propGroupRef.current) {
        scene.remove(propGroupRef.current);
        propDisposablesRef.current.forEach((d) => d.dispose());
        propDisposablesRef.current = [];
        propGroupRef.current = null;
      }
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      keyLightRef.current = null;
      backLightRef.current = null;
      hemiLightRef.current = null;
    };
  }, []);

  // Rebuild 3D preview subject whenever mode, kite config, carretilha variant, or line type changes
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;

    if (kiteRef.current) {
      scene.remove(kiteRef.current.group);
      kiteRef.current.dispose();
      kiteRef.current = null;
    }
    if (propGroupRef.current) {
      scene.remove(propGroupRef.current);
      propDisposablesRef.current.forEach((d) => d.dispose());
      propDisposablesRef.current = [];
      propGroupRef.current = null;
    }

    if (previewMode === 'carretilha') {
      const disposables: Array<{ dispose: () => void }> = [];
      const variant = getBotCarretilhaVariantById(carretilhaVariantId || 'carretilha-sorriso-ouro');
      const wScale = variant.wheelRadiusScale ?? 1.0;
      const previewScale = wScale > 1.0 ? 4.9 / Math.pow(wScale, 0.55) : 4.9;
      const reel = buildCustomCarretilha(variant, disposables, previewScale, () => renderNow());
      // Orient front wheel cleanly toward default viewer camera while preserving Frente/Verso/Lado
      reel.group.rotation.set(0.08, -Math.PI * 0.42, 0, 'YXZ');
      reel.setWoundFillRatio(0.78);
      scene.add(reel.group);
      propGroupRef.current = reel.group;
      propDisposablesRef.current = disposables;
      renderNow();
      return;
    }

    if (previewMode === 'manivela') {
      const disposables: Array<{ dispose: () => void }> = [];
      const spec = getManivelaShopSpecById(manivelaId) ?? MANIVELA_SHOP_CATALOG[0];
      const manivela = buildCustomManivela(spec, disposables, 3.85, () => renderNow());
      // Orient front illustrated disc (+X normal) toward viewer camera cleanly
      manivela.group.rotation.set(0.06, -Math.PI * 0.44, 0, 'YXZ');
      manivela.setWoundFillRatio(0.92);
      scene.add(manivela.group);
      propGroupRef.current = manivela.group;
      propDisposablesRef.current = disposables;
      renderNow();
      return;
    }

    if (previewMode === 'linha') {
      const disposables: Array<{ dispose: () => void }> = [];
      const lineSpec = getLineTypeSpec(lineTypeId);
      const tubinho = buildTubinhoSpool3D({
        colorHex: lineSpec.colorHex,
        thicknessMm: lineSpec.thicknessMm,
        tier: lineSpec.tier,
        scale: 5.8,
        woundFillRatio: 0.88,
        disposables,
      });
      tubinho.group.name = `preview_linha_${lineSpec.id}`;
      tubinho.group.rotation.set(0.24, 0.36, -0.18, 'YXZ');
      scene.add(tubinho.group);
      propGroupRef.current = tubinho.group;
      propDisposablesRef.current = disposables;
      renderNow();
      return;
    }

    if (previewMode === 'bamboo') {
      const disposables: Array<{ dispose: () => void }> = [];
      const bId: BambooId = bambooId || 'bambu-pequeno';
      const spec = getBambooSpecById(bId);
      // Scale proportionally by real length while fitting comfortably inside the studio grid
      const displayLength =
        bId === 'bambu-pequeno' ? 1.25 : bId === 'bambu-medio' ? 1.72 : 2.15;
      const modelScale = displayLength / (spec?.lengthMeters || 4.5);
      const bamboo = buildBambooPoleModel(bId, disposables, { scale: modelScale });
      const pivot = new THREE.Group();
      pivot.name = `preview_bamboo_${bId}`;
      // Center vertically and angle diagonally so grip, nodes, curve, and hook tip read cleanly
      bamboo.group.position.set(0, -displayLength * 0.5, 0);
      pivot.add(bamboo.group);
      pivot.rotation.set(0.18, 0.35, -0.58, 'YXZ');
      scene.add(pivot);
      propGroupRef.current = pivot;
      propDisposablesRef.current = disposables;
      renderNow();
      return;
    }

    if (previewMode === 'marimba') {
      const disposables: Array<{ dispose: () => void }> = [];
      const spec = getMarimbaSpecById(marimbaSpecId || 'marimba-lata-simples');
      const resolvedSpecId = spec?.id ?? 'marimba-lata-simples';
      const color = getMarimbaColorById(marimbaColorId || DEFAULT_MARIMBA_COLOR_ID);
      const marimba = buildMarimbaModel({
        specId: resolvedSpecId,
        colorId: color.id,
        scale: 5.4,
        showHangingTip: true,
        disposables,
      });
      const pivot = new THREE.Group();
      pivot.name = `preview_marimba_${resolvedSpecId}_${color.id}`;
      marimba.group.position.set(0, 0.14, 0);
      pivot.add(marimba.group);
      pivot.rotation.set(0.22, 0.42, -0.14, 'YXZ');
      scene.add(pivot);
      propGroupRef.current = pivot;
      propDisposablesRef.current = disposables;
      renderNow();
      return;
    }

    if (previewMode === 'rabiola') {
      const palette =
        rabiolaPalette && rabiolaPalette.length > 0
          ? [...rabiolaPalette]
          : ['#0b0d11', '#171b22'];
      const rabiola = new KiteRabiola({
        totalLengthMeters: 1.85,
        cordSegments: 30,
        ribbonCount: 28,
        ribbonLengthMin: 0.22,
        ribbonLengthMax: 0.30,
        ribbonWidth: 0.036,
        ribbonSegments: 6,
        colorPalette: palette,
        qualityTier: 'high',
      });
      rabiola.setColorPalette(palette);
      const anchor = new THREE.Vector3(-0.82, 0.22, 0.08);
      const dir = new THREE.Vector3(0.86, -0.22, -0.06);
      rabiola.resetAt(anchor, dir);
      const groundZero = () => -10;
      for (let step = 0; step < 36; step++) {
        rabiola.update(
          anchor,
          {
            windX: 4.8,
            windY: -0.55,
            windZ: -0.5,
            kiteVx: 0,
            kiteVy: 0,
            kiteVz: 0,
            desbiquePulse: 0,
            isPulling: false,
          },
          step * (1 / 60),
          1 / 60,
          groundZero,
          null,
          step < 35,
        );
      }
      const pivot = new THREE.Group();
      pivot.name = 'preview_rabiola';
      pivot.add(rabiola.group);
      scene.add(pivot);
      propGroupRef.current = pivot;
      propDisposablesRef.current = [rabiola];
      renderNow();
      return;
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const kite = buildBrazilianKite({
      scale: 1.55,
      maxAnisotropy: maxAniso,
      castShadow: false,
      customization: config,
      frameOnly,
      whiteSilkPreview,
      highlightStick,
      onTextureUpdate: () => renderNow(),
    });
    scene.add(kite.group);
    kiteRef.current = kite;
    kite.updateFlightVisuals?.({
      elapsedTime: 0,
      windSpeed: 7.5,
      airSpeed: 7.5,
      tension: 0.32,
      nightMix: studioLightingRef.current === 'noite' ? 1 : 0,
    });
    renderNow();
  }, [config, frameOnly, whiteSilkPreview, highlightStick, previewMode, carretilhaVariantId, manivelaId, lineTypeId, bambooId, rabiolaPaletteKey, marimbaSpecId, marimbaColorId]);

  // Apply Dia / Noite studio lighting and animate luminous silks smoothly
  useEffect(() => {
    const scene = sceneRef.current;
    const keyLight = keyLightRef.current;
    const backLight = backLightRef.current;
    const hemi = hemiLightRef.current;
    const isNight = studioLighting === 'noite';

    if (scene && keyLight && backLight && hemi) {
      if (isNight) {
        scene.background = new THREE.Color(0x050914);
        keyLight.color.setHex(0x8bb2ff);
        keyLight.intensity = 0.72;
        backLight.color.setHex(0x38bdf8);
        backLight.intensity = 0.58;
        hemi.color.setHex(0x3b4d75);
        hemi.groundColor.setHex(0x0a1120);
        hemi.intensity = 0.45;
      } else {
        scene.background = new THREE.Color(0x162230);
        keyLight.color.setHex(0xfff7e6);
        keyLight.intensity = 2.1;
        backLight.color.setHex(0xbae6fd);
        backLight.intensity = 1.45;
        hemi.color.setHex(0xe0f2fe);
        hemi.groundColor.setHex(0x475569);
        hemi.intensity = 1.15;
      }
    }

    const sedaSpec = config.silkPatternId ? getSedaSpecById(config.silkPatternId) : null;
    const shouldAnimate =
      previewMode === 'kite' && (isNight || Boolean(sedaSpec?.isLuminous));

    kiteRef.current?.updateFlightVisuals?.({
      elapsedTime: 0,
      windSpeed: 7.5,
      airSpeed: 7.5,
      tension: 0.32,
      nightMix: isNight ? 1 : 0,
    });
    renderNow();

    if (!shouldAnimate) return;

    let rafId = 0;
    const startMs = performance.now();
    const tick = () => {
      const elapsedTime = (performance.now() - startMs) * 0.001;
      kiteRef.current?.updateFlightVisuals?.({
        elapsedTime,
        windSpeed: 7.5,
        airSpeed: 7.5,
        tension: 0.32,
        nightMix: studioLightingRef.current === 'noite' ? 1 : 0,
      });
      renderNow();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [studioLighting, previewMode, config]);

  const setPresetView = (preset: 'front' | 'back' | 'side' | 'reset') => {
    if (preset === 'front') {
      orbitRef.current.yaw = 0;
      orbitRef.current.pitch = 0.05;
      setViewAngleLabel('Frente');
    } else if (preset === 'back') {
      orbitRef.current.yaw = Math.PI;
      orbitRef.current.pitch = 0.05;
      setViewAngleLabel('Verso');
    } else if (preset === 'side') {
      orbitRef.current.yaw = Math.PI * 0.48;
      orbitRef.current.pitch = 0.08;
      setViewAngleLabel('3D');
    } else {
      orbitRef.current = { yaw: 0.28, pitch: 0.14, dist: defaultDistRef.current };
      setViewAngleLabel('3D');
    }
    renderNow();
  };

  const adjustZoom = (delta: number) => {
    orbitRef.current.dist = Math.max(1.0, Math.min(3.8, orbitRef.current.dist + delta));
    renderNow();
  };

  return (
    <div
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      className="relative w-full h-full min-h-[140px] sm:min-h-[180px] lg:min-h-[260px] rounded-xl overflow-hidden border-2 border-[#334155] bg-[#162230] select-none touch-none overscroll-none"
    >
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = { active: true, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          dragRef.current.x = e.clientX;
          dragRef.current.y = e.clientY;
          orbitRef.current.yaw -= dx * 0.012;
          orbitRef.current.pitch = Math.max(
            -1.2,
            Math.min(1.2, orbitRef.current.pitch + dy * 0.01),
          );
          setViewAngleLabel('3D');
          renderNow();
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          dragRef.current.active = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          dragRef.current.active = false;
        }}
        onWheel={(e) => {
          e.preventDefault();
          e.stopPropagation();
          adjustZoom(e.deltaY > 0 ? 0.16 : -0.16);
        }}
      />

      {/* Top badges & Studio Dia/Noite toggle */}
      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded bg-[#0F172A]/85 border border-[#EAB308]/50 text-[10px] sm:text-[11px] font-bold text-[#FDE68A] truncate">
          {previewMode === 'carretilha'
            ? 'Carretilha 3D'
            : previewMode === 'manivela'
            ? 'Manivela 3D'
            : previewMode === 'linha'
            ? 'Linha 3D'
            : previewMode === 'bamboo'
            ? `${getBambooSpecById(bambooId || 'bambu-pequeno')?.shortLabel ?? 'Bambu 3D'}`
            : previewMode === 'rabiola'
            ? 'Rabiola 3D'
            : previewMode === 'marimba'
            ? `Marimba 3D · ${getMarimbaColorById(marimbaColorId || DEFAULT_MARIMBA_COLOR_ID).name}`
            : frameOnly
            ? getModelId(config) === 'tradicional'
              ? 'Armação 3D (3 Varetas)'
              : 'Armação Traseira (2 Varetas Fixas)'
            : whiteSilkPreview
            ? 'Seda Branca'
            : 'Prévia do Modelo'}
          {viewAngleLabel !== '3D' ? ` · ${viewAngleLabel}` : ' · 3D'}
        </div>

        <button
          type="button"
          data-testid="preview-lighting-toggle"
          onClick={() =>
            setStudioLighting((prev) => (prev === 'dia' ? 'noite' : 'dia'))
          }
          className={`pointer-events-auto shrink-0 touch-manipulation px-2 py-1 sm:px-2.5 rounded border text-[10px] sm:text-[11px] font-black cursor-pointer transition-colors ${
            studioLighting === 'noite'
              ? 'bg-[#082F49]/95 border-[#38BDF8] text-[#7DD3FC] shadow-[0_0_12px_rgba(56,189,248,0.35)]'
              : 'bg-[#0F172A]/90 hover:bg-[#1E293B] border-[#FACC15]/60 text-[#FDE047]'
          }`}
          title="Alternar iluminação da prévia 3D entre Dia e Noite"
        >
          {studioLighting === 'noite' ? 'Noite ☾' : 'Dia ☀'}
        </button>
      </div>

      {/* Bottom Camera Controls */}
      <div className="absolute bottom-2 inset-x-2 flex flex-wrap items-center justify-between gap-1 pointer-events-auto">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPresetView('front')}
            className="px-2 py-1 min-h-[28px] rounded bg-[#0F172A]/90 hover:bg-[#1E293B] border border-[#475569] text-[10px] sm:text-[11px] font-bold text-white cursor-pointer touch-manipulation"
          >
            Frente
          </button>
          <button
            type="button"
            onClick={() => setPresetView('back')}
            className="px-2 py-1 min-h-[28px] rounded bg-[#0F172A]/90 hover:bg-[#1E293B] border border-[#475569] text-[10px] sm:text-[11px] font-bold text-white cursor-pointer touch-manipulation"
          >
            Verso
          </button>
          <button
            type="button"
            onClick={() => setPresetView('side')}
            className="px-2 py-1 min-h-[28px] rounded bg-[#0F172A]/90 hover:bg-[#1E293B] border border-[#475569] text-[10px] sm:text-[11px] font-bold text-white cursor-pointer touch-manipulation"
          >
            Lado
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Aproximar câmera"
            onClick={() => adjustZoom(-0.22)}
            className="w-7 h-7 rounded bg-[#0F172A]/90 hover:bg-[#1E293B] border border-[#475569] text-xs font-black text-white cursor-pointer touch-manipulation"
          >
            +
          </button>
          <button
            type="button"
            aria-label="Afastar câmera"
            onClick={() => adjustZoom(0.22)}
            className="w-7 h-7 rounded bg-[#0F172A]/90 hover:bg-[#1E293B] border border-[#475569] text-xs font-black text-white cursor-pointer touch-manipulation"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setPresetView('reset')}
            className="px-2 py-1 min-h-[28px] rounded bg-[#0F172A]/90 hover:bg-[#1E293B] border border-[#475569] text-[10px] sm:text-[11px] font-bold text-[#FDE68A] cursor-pointer touch-manipulation"
          >
            Resetar
          </button>
        </div>
      </div>
    </div>
  );
};
