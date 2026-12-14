import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw, Shuffle, X } from 'lucide-react';
import {
  APPAREL_COLOR_SWATCHES,
  BOTTOM_STYLE_OPTIONS,
  EYE_COLOR_OPTIONS,
  FACIAL_HAIR_OPTIONS,
  HAIR_COLOR_SWATCHES,
  HAIR_STYLE_OPTIONS,
  HAT_STYLE_OPTIONS,
  SHOE_STYLE_OPTIONS,
  SKIN_TONE_PRESETS,
  TOP_STYLE_OPTIONS,
  createDefaultPlayerAppearance,
  randomizePlayerAppearance,
  type PlayerAppearanceConfig,
} from '../game/characterAppearance';
import {
  applyHumanCharacterAnimation,
  buildHumanCharacterRig,
  type HumanCharacterRig,
} from '../game/humanCharacterRig';
import type { KiteCustomizationConfig } from '../game/kiteCustomization';
import { kiteHasRabiola } from '../game/kiteInventory';

interface CharacterCustomizeModalProps {
  initialAppearance: PlayerAppearanceConfig;
  equippedKiteCustomization: KiteCustomizationConfig | null;
  onSave: (next: PlayerAppearanceConfig) => void;
  onClose: () => void;
}

type CustomizerTab = 'pele' | 'cabelo' | 'chapeu' | 'roupas' | 'calcados';
type PreviewPoseMode = 'idle' | 'walk' | 'kite';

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

export const CharacterCustomizeModal: React.FC<CharacterCustomizeModalProps> = ({
  initialAppearance,
  equippedKiteCustomization,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<PlayerAppearanceConfig>(() => ({
    ...initialAppearance,
  }));
  const [activeTab, setActiveTab] = useState<CustomizerTab>('pele');
  const [poseMode, setPoseMode] = useState<PreviewPoseMode>('idle');
  const [showBackKite, setShowBackKite] = useState<boolean>(false);

  const mountRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<HumanCharacterRig | null>(null);
  const draftRef = useRef<PlayerAppearanceConfig>(draft);
  draftRef.current = draft;
  const poseModeRef = useRef<PreviewPoseMode>(poseMode);
  poseModeRef.current = poseMode;
  const showBackKiteRef = useRef<boolean>(showBackKite);
  showBackKiteRef.current = showBackKite;

  // Notice: character faces -Z in Three.js, so yaw = Math.PI views front (-Z), yaw = 0 views back (+Z)!
  const orbitRef = useRef({
    yaw: Math.PI + 0.28,
    pitch: 0.10,
    dist: 2.95,
    targetY: 0.92,
  });
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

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
    renderer.setPixelRatio(
      isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.shadowMap.enabled = !isSoftware;

    const w = el.clientWidth || 440;
    const h = el.clientHeight || 480;
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'character-preview-canvas');
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x131d29);

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.08, 40);

    // Circular studio plinth + subtle reference floor
    const plinthGeo = new THREE.CylinderGeometry(0.74, 0.82, 0.08, 32);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x223042,
      roughness: 0.65,
      metalness: 0.15,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.04;
    plinth.receiveShadow = !isSoftware;
    scene.add(plinth);

    const ringGeo = new THREE.RingGeometry(0.72, 0.76, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.002;
    scene.add(ring);

    const keyLight = new THREE.DirectionalLight(0xfff6e5, 2.25);
    keyLight.position.set(2.4, 3.6, -2.8);
    keyLight.castShadow = !isSoftware;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
    fillLight.position.set(-2.5, 2.0, -1.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfde68a, 1.35);
    rimLight.position.set(1.2, 2.5, 3.2);
    scene.add(rimLight);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 1.1);
    scene.add(hemi);

    const rig = buildHumanCharacterRig({
      appearance: draftRef.current,
      castShadow: !isSoftware,
      withCarretilha: true,
    });
    if (equippedKiteCustomization) {
      rig.setBackKite(
        equippedKiteCustomization,
        kiteHasRabiola(equippedKiteCustomization.modelId ?? 'raia'),
      );
      rig.setBackKiteVisible(showBackKiteRef.current);
    }
    scene.add(rig.group);
    rigRef.current = rig;

    let resizeRafId = 0;
    let disposed = false;
    const ro = new ResizeObserver(() => {
      if (disposed) return;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        const nw = el.clientWidth;
        const nh = el.clientHeight;
        if (nw > 0 && nh > 0) {
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh, false);
        }
      });
    });
    ro.observe(el);

    let rafId = 0;
    const startMs = performance.now();
    let walkDist = 0;
    let lastMs = startMs;

    const animate = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      const elapsed = (nowMs - startMs) / 1000;

      const mode = poseModeRef.current;
      if (mode === 'walk') {
        walkDist += dt * 3.1;
      }

      rig.carretilha.group.visible = mode === 'kite';
      rig.setBackKiteVisible(
        Boolean(equippedKiteCustomization) &&
          showBackKiteRef.current &&
          mode !== 'kite',
      );

      applyHumanCharacterAnimation(rig, {
        mode: mode === 'kite' ? 'kite_flying' : mode === 'walk' ? 'walk' : 'idle',
        elapsedTime: elapsed,
        walkDistance: walkDist,
        speedMps: mode === 'walk' ? 3.1 : 0,
        headPitch: mode === 'kite' ? 0.35 : 0.02,
        headYaw: 0,
        isPulling: mode === 'kite' && Math.sin(elapsed * 2.2) > 0.35,
      });

      const { yaw, pitch, dist, targetY } = orbitRef.current;
      const clampedPitch = Math.max(-0.55, Math.min(1.05, pitch));
      const cosP = Math.cos(clampedPitch);
      camera.position.set(
        Math.sin(yaw) * cosP * dist,
        targetY + Math.sin(clampedPitch) * dist,
        Math.cos(yaw) * cosP * dist,
      );
      camera.lookAt(0, targetY, 0);
      renderer.render(scene, camera);

      if (isSoftware) {
        rafId = window.setTimeout(animate, 90);
      } else {
        rafId = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRafId);
      clearTimeout(rafId);
      ro.disconnect();
      rig.dispose();
      plinthGeo.dispose();
      plinthMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
      rigRef.current = null;
    };
  }, [equippedKiteCustomization]);

  // Apply appearance changes immediately in 3D preview
  useEffect(() => {
    rigRef.current?.setAppearance(draft);
  }, [draft]);

  const setCameraPreset = (preset: 'frente' | 'lado' | 'costas' | 'rosto' | 'pes') => {
    if (preset === 'frente') {
      orbitRef.current = { yaw: Math.PI + 0.14, pitch: 0.10, dist: 2.95, targetY: 0.92 };
    } else if (preset === 'lado') {
      orbitRef.current = { yaw: Math.PI * 0.52, pitch: 0.10, dist: 2.90, targetY: 0.92 };
    } else if (preset === 'costas') {
      orbitRef.current = { yaw: 0.18, pitch: 0.12, dist: 2.90, targetY: 0.94 };
    } else if (preset === 'rosto') {
      orbitRef.current = { yaw: Math.PI + 0.16, pitch: 0.06, dist: 0.88, targetY: 1.56 };
    } else if (preset === 'pes') {
      orbitRef.current = { yaw: Math.PI + 0.36, pitch: 0.22, dist: 0.96, targetY: 0.20 };
    }
  };

  const tabs: Array<{ id: CustomizerTab; label: string }> = [
    { id: 'pele', label: 'Pele & Rosto' },
    { id: 'cabelo', label: 'Cabelo' },
    { id: 'chapeu', label: 'Chapéus' },
    { id: 'roupas', label: 'Roupas' },
    { id: 'calcados', label: 'Calçados' },
  ];

  return (
    <div
      data-testid="character-customize-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#090F17]/82 backdrop-blur-sm p-1.5 sm:p-5 safe-area-pad"
    >
      <div className="w-full max-w-6xl h-[95dvh] max-h-[820px] flex flex-col rounded-2xl bg-[#111A26] border-2 border-[#FACC15]/85 shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden text-[#FFFBEB]">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-3 sm:px-6 py-2 sm:py-3.5 bg-[#0C131D] border-b border-white/10">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-xl font-black tracking-wide text-[#FACC15] truncate">
              PERSONALIZAR PERSONAGEM
            </h2>
            <p className="hidden sm:block text-xs text-[#94A3B8]">
              Gire o personagem em 360° · Suas escolhas são salvas automaticamente
            </p>
          </div>
          <button
            type="button"
            data-testid="character-customize-close"
            onClick={onClose}
            className="p-1.5 sm:p-2 rounded-lg bg-white/5 hover:bg-white/15 text-[#CBD5E1] hover:text-white cursor-pointer shrink-0 touch-manipulation"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 min-[540px]:grid-cols-12 overflow-hidden">
          {/* Left: 3D Interactive Viewport */}
          <div
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            className="min-[540px]:col-span-5 relative flex flex-col bg-[#131D29] border-b min-[540px]:border-b-0 min-[540px]:border-r border-white/10 h-[185px] min-[540px]:h-full min-h-0 overflow-hidden touch-none"
          >
            <div
              ref={mountRef}
              onPointerDown={(e) => {
                e.stopPropagation();
                dragRef.current = { active: true, x: e.clientX, y: e.clientY };
                e.currentTarget.setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => {
                e.stopPropagation();
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.x;
                const dy = e.clientY - dragRef.current.y;
                dragRef.current = { active: true, x: e.clientX, y: e.clientY };
                orbitRef.current.yaw -= dx * 0.011;
                orbitRef.current.pitch = Math.max(
                  -0.55,
                  Math.min(1.05, orbitRef.current.pitch + dy * 0.008),
                );
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                dragRef.current.active = false;
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                dragRef.current.active = false;
              }}
              onWheel={(e) => {
                e.preventDefault();
                e.stopPropagation();
                orbitRef.current.dist = Math.max(
                  0.75,
                  Math.min(3.8, orbitRef.current.dist + e.deltaY * 0.002),
                );
              }}
              className="flex-1 w-full h-full min-h-0 cursor-grab active:cursor-grabbing select-none touch-none"
            />

            {/* Top camera angle controls */}
            <div className="absolute top-2 left-2 right-2 flex flex-wrap items-center justify-between gap-1 pointer-events-none">
              <div className="flex flex-wrap items-center gap-1 pointer-events-auto">
                {(
                  [
                    { id: 'frente', label: 'Frente' },
                    { id: 'lado', label: 'Lado' },
                    { id: 'costas', label: 'Costas' },
                    { id: 'rosto', label: 'Rosto' },
                    { id: 'pes', label: 'Pés' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setCameraPreset(p.id)}
                    className="px-2 py-1 rounded bg-[#0C141F]/90 hover:bg-[#1E293B] border border-white/20 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#E2E8F0] cursor-pointer touch-manipulation"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {equippedKiteCustomization && (
                <button
                  type="button"
                  onClick={() => setShowBackKite((v) => !v)}
                  className={`pointer-events-auto px-2 py-1 rounded border text-[10px] sm:text-[11px] font-bold cursor-pointer touch-manipulation ${
                    showBackKite
                      ? 'bg-[#EAB308]/90 border-[#FEF08A] text-[#0F172A]'
                      : 'bg-[#0C141F]/90 border-white/20 text-[#94A3B8]'
                  }`}
                >
                  Pipa nas Costas: {showBackKite ? 'SIM' : 'NÃO'}
                </button>
              )}
            </div>

            {/* Bottom pose preview bar */}
            <div className="shrink-0 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-[#0C131D]/90 border-t border-white/10 flex items-center justify-between gap-1.5">
              <span className="hidden sm:inline text-[11px] font-bold text-[#94A3B8] uppercase">
                Animação:
              </span>
              <div className="flex flex-wrap gap-1 sm:gap-1.5">
                {(
                  [
                    { id: 'idle', label: 'Parado' },
                    { id: 'walk', label: 'Andando' },
                    { id: 'kite', label: 'Empinando' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPoseMode(p.id)}
                    className={`px-2 py-1 sm:px-2.5 rounded text-[11px] sm:text-xs font-extrabold border cursor-pointer touch-manipulation ${
                      poseMode === p.id
                        ? 'bg-[#38BDF8] border-[#BAE6FD] text-[#082F49]'
                        : 'bg-[#162230] border-white/15 text-[#CBD5E1] hover:bg-[#1E2F42]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Customization Options */}
          <div className="min-[540px]:col-span-7 flex flex-col min-h-0 h-full overflow-hidden">
            {/* Tabs */}
            <div className="shrink-0 flex items-center gap-1 overflow-x-auto no-scrollbar lg:flex-wrap lg:overflow-visible px-3 sm:px-4 py-2 bg-[#0F1824] border-b border-white/10">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`customize-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 whitespace-nowrap px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black tracking-wide transition cursor-pointer touch-manipulation ${
                    activeTab === tab.id
                      ? 'bg-[#FACC15] text-[#0E1218]'
                      : 'bg-[#1A2636] text-[#CBD5E1] hover:bg-[#243448]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Scrollable Panel */}
            <div className="flex-1 min-h-0 overflow-y-auto shop-catalog-scroll p-3 sm:p-5 space-y-4 sm:space-y-5">
              {activeTab === 'pele' && (
                <>
                  <section>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Tom de Pele
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {SKIN_TONE_PRESETS.map((tone) => {
                        const active =
                          draft.skinToneId === tone.id && !draft.skinHexOverride;
                        return (
                          <button
                            key={tone.id}
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                skinToneId: tone.id,
                                skinHexOverride: undefined,
                              }))
                            }
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left cursor-pointer ${
                              active
                                ? 'bg-[#1E2E42] border-[#FACC15] text-white'
                                : 'bg-[#162230] border-white/15 text-[#CBD5E1] hover:border-white/35'
                            }`}
                          >
                            <span
                              className="w-6 h-6 rounded-full shrink-0 border border-white/40"
                              style={{ backgroundColor: tone.skinHex }}
                            />
                            <span className="text-xs font-bold leading-tight">
                              {tone.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Barba / Visual Facial
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {FACIAL_HAIR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, facialHairId: opt.id }))
                          }
                          className={`px-3 py-2 rounded-lg border text-xs font-extrabold cursor-pointer ${
                            draft.facialHairId === opt.id
                              ? 'bg-[#FACC15] border-[#FEF08A] text-[#0E1218]'
                              : 'bg-[#162230] border-white/15 text-[#E2E8F0] hover:bg-[#1E2E42]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Cor dos Olhos
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {EYE_COLOR_OPTIONS.map((eye) => (
                        <button
                          key={eye.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, eyeColorId: eye.id }))
                          }
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
                            draft.eyeColorId === eye.id
                              ? 'bg-[#1E2E42] border-[#FACC15] text-white'
                              : 'bg-[#162230] border-white/15 text-[#CBD5E1]'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/50"
                            style={{ backgroundColor: eye.hex }}
                          />
                          <span>{eye.label}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                </>
              )}

              {activeTab === 'cabelo' && (
                <>
                  <section>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Corte de Cabelo (10 Modelos)
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {HAIR_STYLE_OPTIONS.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, hairStyleId: h.id }))
                          }
                          className={`px-3 py-2 rounded-lg border text-left cursor-pointer ${
                            draft.hairStyleId === h.id
                              ? 'bg-[#FACC15] border-[#FEF08A] text-[#0E1218]'
                              : 'bg-[#162230] border-white/15 text-[#E2E8F0] hover:bg-[#1E2E42]'
                          }`}
                        >
                          <div className="text-xs font-black">{h.label}</div>
                          <div
                            className={`text-[11px] ${
                              draft.hairStyleId === h.id
                                ? 'text-[#334155]'
                                : 'text-[#94A3B8]'
                            }`}
                          >
                            {h.shortDesc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Cor do Cabelo e Barba
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {HAIR_COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, hairColorHex: sw.hex }))
                          }
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            draft.hairColorHex.toLowerCase() === sw.hex
                              ? 'bg-[#1E2E42] border-[#FACC15] text-white'
                              : 'bg-[#162230] border-white/15 text-[#CBD5E1]'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/50"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span>{sw.label}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                </>
              )}

              {activeTab === 'chapeu' && (
                <>
                  <section>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Bonés, Chapéus e Acessórios
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {HAT_STYLE_OPTIONS.map((hat) => (
                        <button
                          key={hat.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, hatStyleId: hat.id }))
                          }
                          className={`px-3 py-2.5 rounded-lg border text-left cursor-pointer ${
                            draft.hatStyleId === hat.id
                              ? 'bg-[#FACC15] border-[#FEF08A] text-[#0E1218]'
                              : 'bg-[#162230] border-white/15 text-[#E2E8F0] hover:bg-[#1E2E42]'
                          }`}
                        >
                          <div className="text-xs font-black">{hat.label}</div>
                          <div
                            className={`text-[11px] ${
                              draft.hatStyleId === hat.id
                                ? 'text-[#334155]'
                                : 'text-[#94A3B8]'
                            }`}
                          >
                            {hat.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>

                  {draft.hatStyleId !== 'none' && (
                    <section>
                      <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                        Cor do Boné / Chapéu
                      </h3>
                      <ColorSwatchPicker
                        value={draft.hatColorHex}
                        onChange={(hex) =>
                          setDraft((prev) => ({ ...prev, hatColorHex: hex }))
                        }
                      />
                    </section>
                  )}
                </>
              )}

              {activeTab === 'roupas' && (
                <>
                  <section>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Parte de Cima (Sincroniza com braços em 1ª Pessoa)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
                      {TOP_STYLE_OPTIONS.map((top) => (
                        <button
                          key={top.id}
                          type="button"
                          data-testid={`top-style-${top.id}`}
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, topStyleId: top.id }))
                          }
                          className={`px-3 py-2 rounded-lg border text-left cursor-pointer ${
                            draft.topStyleId === top.id
                              ? 'bg-[#FACC15] border-[#FEF08A] text-[#0E1218]'
                              : 'bg-[#162230] border-white/15 text-[#E2E8F0] hover:bg-[#1E2E42]'
                          }`}
                        >
                          <div className="text-xs font-black">{top.label}</div>
                          <div
                            className={`text-[11px] ${
                              draft.topStyleId === top.id
                                ? 'text-[#334155]'
                                : 'text-[#94A3B8]'
                            }`}
                          >
                            {top.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                    <ColorSwatchPicker
                      value={draft.topColorHex}
                      onChange={(hex) =>
                        setDraft((prev) => ({ ...prev, topColorHex: hex }))
                      }
                    />
                  </section>

                  <section className="pt-2 border-t border-white/10">
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Parte de Baixo (Shorts e Calças)
                    </h3>
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      {BOTTOM_STYLE_OPTIONS.map((bot) => (
                        <button
                          key={bot.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, bottomStyleId: bot.id }))
                          }
                          className={`px-3 py-2 rounded-lg border text-left cursor-pointer ${
                            draft.bottomStyleId === bot.id
                              ? 'bg-[#FACC15] border-[#FEF08A] text-[#0E1218]'
                              : 'bg-[#162230] border-white/15 text-[#E2E8F0] hover:bg-[#1E2E42]'
                          }`}
                        >
                          <div className="text-xs font-black">{bot.label}</div>
                          <div
                            className={`text-[11px] ${
                              draft.bottomStyleId === bot.id
                                ? 'text-[#334155]'
                                : 'text-[#94A3B8]'
                            }`}
                          >
                            {bot.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                    <ColorSwatchPicker
                      value={draft.bottomColorHex}
                      onChange={(hex) =>
                        setDraft((prev) => ({ ...prev, bottomColorHex: hex }))
                      }
                    />
                  </section>
                </>
              )}

              {activeTab === 'calcados' && (
                <>
                  <section>
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                      Calçados
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {SHOE_STYLE_OPTIONS.map((sh) => (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({ ...prev, shoeStyleId: sh.id }))
                          }
                          className={`px-3 py-2.5 rounded-lg border text-left cursor-pointer ${
                            draft.shoeStyleId === sh.id
                              ? 'bg-[#FACC15] border-[#FEF08A] text-[#0E1218]'
                              : 'bg-[#162230] border-white/15 text-[#E2E8F0] hover:bg-[#1E2E42]'
                          }`}
                        >
                          <div className="text-xs font-black">{sh.label}</div>
                          <div
                            className={`text-[11px] ${
                              draft.shoeStyleId === sh.id
                                ? 'text-[#334155]'
                                : 'text-[#94A3B8]'
                            }`}
                          >
                            {sh.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>

                  {draft.shoeStyleId !== 'descalco' && (
                    <section>
                      <h3 className="text-xs font-black uppercase tracking-wider text-[#FDE68A] mb-2.5">
                        Cor do Calçado
                      </h3>
                      <ColorSwatchPicker
                        value={draft.shoeColorHex}
                        onChange={(hex) =>
                          setDraft((prev) => ({ ...prev, shoeColorHex: hex }))
                        }
                      />
                    </section>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-6 py-2 sm:py-3 bg-[#0C131D] border-t border-white/10">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setDraft(randomizePlayerAppearance())}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#1E293B] hover:bg-[#334155] border border-white/15 text-xs font-extrabold cursor-pointer touch-manipulation"
            >
              <Shuffle className="w-4 h-4 text-[#38BDF8]" />
              <span>Aleatório</span>
            </button>
            <button
              type="button"
              onClick={() => setDraft(createDefaultPlayerAppearance())}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-[#1E293B] hover:bg-[#334155] border border-white/15 text-xs font-extrabold cursor-pointer touch-manipulation"
            >
              <RotateCcw className="w-4 h-4 text-[#94A3B8]" />
              <span>Padrão</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-[#1E293B] hover:bg-[#334155] border border-white/20 text-xs sm:text-sm font-bold text-[#E2E8F0] cursor-pointer touch-manipulation"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="character-customize-save"
              onClick={() => onSave(draft)}
              className="px-4 sm:px-5 py-1.5 sm:py-2 rounded-lg bg-[#22C55E] hover:bg-[#4ADE80] border-2 border-[#052E16] text-xs sm:text-sm font-black text-[#052E16] shadow-md cursor-pointer touch-manipulation"
            >
              Salvar Personagem
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ColorSwatchPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

const ColorSwatchPicker: React.FC<ColorSwatchPickerProps> = ({
  value,
  onChange,
}) => (
  <div className="flex flex-wrap items-center gap-2">
    {APPAREL_COLOR_SWATCHES.map((sw) => {
      const selected = value.toLowerCase() === sw.hex;
      return (
        <button
          key={sw.hex}
          type="button"
          title={sw.label}
          onClick={() => onChange(sw.hex)}
          className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
            selected
              ? 'border-[#FACC15] scale-110'
              : 'border-white/25 hover:scale-105'
          }`}
          style={{ backgroundColor: sw.hex }}
        />
      );
    })}
    <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#162230] border border-white/15 text-xs font-bold cursor-pointer">
      <span>Cor:</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-6 h-5 bg-transparent border-0 cursor-pointer"
      />
    </label>
  </div>
);
