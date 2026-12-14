import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Gamepad2,
  List,
  Monitor,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Volume2,
  X,
  Check,
} from 'lucide-react';
import {
  detectDeviceProfile,
  formatKeyCodeLabel,
  getRecommendedDefaultSettings,
  KEYBIND_LABELS,
  QUALITY_OPTIONS,
  RESOLUTION_OPTIONS,
  SHADOW_OPTIONS,
  SKY_TIME_OPTIONS,
} from '../game/gameSettings';
import { cloneMobileHudConfig } from '../game/mobileHudLayout';
import type { GameSettings, KeyBindingsConfig } from '../game/types';
import { MobileHudCustomizer } from './MobileHudCustomizer';

export type SettingsTabId =
  | 'graficos'
  | 'audio'
  | 'controles'
  | 'hud'
  | 'sensibilidade'
  | 'outras';

interface SettingsModalProps {
  settings: GameSettings;
  onApply: (next: GameSettings) => void;
  onClose: () => void;
  onAudioPreview?: (draft: GameSettings) => void;
  onSaveImmediate?: (next: GameSettings) => void;
  initialTab?: SettingsTabId;
  isFullscreen?: boolean;
  showFullscreenToggle?: boolean;
  onToggleFullscreen?: () => void;
}

const TABS: ReadonlyArray<{
  id: SettingsTabId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'graficos', label: 'Gráficos', Icon: Monitor },
  { id: 'audio', label: 'Áudio', Icon: Volume2 },
  { id: 'controles', label: 'Controles', Icon: Gamepad2 },
  { id: 'hud', label: 'Personalizar HUD', Icon: SlidersHorizontal },
  { id: 'sensibilidade', label: 'Sensibilidade', Icon: Crosshair },
  { id: 'outras', label: 'Outras Opções', Icon: List },
];

function cycleOption<T extends string>(
  list: ReadonlyArray<{ id: T }>,
  current: T,
  dir: -1 | 1,
): T {
  const idx = list.findIndex((item) => item.id === current);
  const safeIdx = idx >= 0 ? idx : 0;
  const nextIdx = (safeIdx + dir + list.length) % list.length;
  return list[nextIdx].id;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onApply,
  onClose,
  onAudioPreview,
  onSaveImmediate,
  initialTab = 'graficos',
  isFullscreen = false,
  showFullscreenToggle = false,
  onToggleFullscreen,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [draft, setDraft] = useState<GameSettings>(() => ({
    ...settings,
    keybinds: { ...settings.keybinds },
    mobileHud: cloneMobileHudConfig(settings.mobileHud),
  }));
  const [capturingKey, setCapturingKey] = useState<keyof KeyBindingsConfig | null>(null);
  const [deviceProfile] = useState(() => detectDeviceProfile());

  useEffect(() => {
    setDraft({
      ...settings,
      keybinds: { ...settings.keybinds },
      mobileHud: cloneMobileHudConfig(settings.mobileHud),
    });
  }, [settings]);

  useEffect(() => {
    onAudioPreview?.(draft);
  }, [
    onAudioPreview,
    draft.masterVolume,
    draft.musicEnabled,
    draft.musicVolume,
    draft.sfxVolume,
    draft.muted,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (capturingKey) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape') {
          setCapturingKey(null);
          return;
        }
        const nextCode = e.code;
        setDraft((prev) => {
          const prevCode = prev.keybinds[capturingKey];
          const nextBindings = { ...prev.keybinds };
          // Swap if another action already uses this key so bindings stay unique
          for (const k of Object.keys(nextBindings) as Array<keyof KeyBindingsConfig>) {
            if (k !== capturingKey && nextBindings[k] === nextCode) {
              nextBindings[k] = prevCode;
            }
          }
          nextBindings[capturingKey] = nextCode;
          return { ...prev, keybinds: nextBindings };
        });
        setCapturingKey(null);
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [capturingKey, onClose]);

  const qualityLabel =
    QUALITY_OPTIONS.find((q) => q.id === draft.quality)?.label ?? 'Alto';
  const resolutionLabel =
    RESOLUTION_OPTIONS.find((r) => r.id === draft.resolution)?.label ?? '1920 x 1080';
  const shadowLabel =
    SHADOW_OPTIONS.find((s) => s.id === draft.shadows)?.label ?? 'Altas';
  const skyTimeLabel =
    SKY_TIME_OPTIONS.find((t) => t.id === draft.skyTimeMode)?.label ?? 'Dia (Ensolarado)';

  const handleRestoreDefaults = () => {
    setCapturingKey(null);
    setDraft(getRecommendedDefaultSettings(deviceProfile));
  };

  const handleApplyAndClose = () => {
    setCapturingKey(null);
    onApply(draft);
    onClose();
  };

  return (
    <div
      data-testid="settings-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-6 bg-[#06090F]/80 safe-area-pad"
      role="dialog"
      aria-modal="true"
      aria-label="Configurações"
    >
      <div className="w-full max-w-3xl max-h-[94dvh] flex flex-col rounded-xl bg-[#14171D] border-2 border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.75)] text-white overflow-hidden">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-2.5 sm:py-3.5 bg-[#191D25] border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <Settings className="w-5 h-5 sm:w-6 sm:h-6 text-[#FACC15]" aria-hidden="true" />
            <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white">
              Configurações
            </h2>
          </div>
          <button
            type="button"
            data-testid="settings-close-btn"
            aria-label="Fechar configurações"
            onClick={onClose}
            className="w-8 h-8 rounded bg-[#DC2626] hover:bg-[#EF4444] text-white flex items-center justify-center border border-[#7F1D1D] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[2.6]" />
          </button>
        </div>

        {/* Body: Sidebar Categories + Right Controls Area */}
        <div className="flex flex-col min-[540px]:flex-row flex-1 min-h-0 overflow-hidden">
          {/* Left Categories */}
          <aside className="min-[540px]:w-44 lg:w-52 shrink-0 bg-[#101319] border-b min-[540px]:border-b-0 min-[540px]:border-r border-white/10 p-2 sm:p-2.5 flex min-[540px]:flex-col gap-1.5 overflow-x-auto min-[540px]:overflow-y-auto no-scrollbar">
            {TABS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`settings-tab-${id}`}
                  onClick={() => {
                    setCapturingKey(null);
                    setActiveTab(id);
                  }}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#FACC15] text-[#0E1218] shadow-[0_2px_10px_rgba(250,204,21,0.3)]'
                      : 'bg-[#181C24] hover:bg-[#222834] text-[#E2E8F0]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#0E1218]' : 'text-[#FACC15]'
                    }`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </aside>

          {/* Right Settings Panel */}
          <div className="flex-1 min-h-0 p-3 sm:p-6 overflow-y-auto shop-catalog-scroll space-y-5">
            {activeTab === 'graficos' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#101319] border border-white/10 text-xs">
                  <span className="text-[#94A3B8] font-semibold">
                    Perfil detectado: <strong className="text-[#F8FAFC]">{deviceProfile.label}</strong>
                  </span>
                  <span className="text-[#FACC15] font-bold">
                    Sugerido: {QUALITY_OPTIONS.find((q) => q.id === deviceProfile.recommendedQuality)?.label ?? 'Médio'}
                  </span>
                </div>

                {/* Qualidade Gráfica */}
                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm sm:text-base font-bold text-white">
                      Qualidade Gráfica
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      Controla distância, vegetação, detalhes, LOD e pós-processamento
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="quality-prev-btn"
                      aria-label="Diminuir qualidade gráfica"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          quality: cycleOption(QUALITY_OPTIONS, prev.quality, -1),
                        }))
                      }
                      className="w-8 h-8 rounded bg-[#232834] hover:bg-[#2F3646] border border-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span
                      data-testid="quality-value"
                      className="w-28 text-center text-sm font-extrabold text-white"
                    >
                      {qualityLabel}
                    </span>
                    <button
                      type="button"
                      data-testid="quality-next-btn"
                      aria-label="Aumentar qualidade gráfica"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          quality: cycleOption(QUALITY_OPTIONS, prev.quality, 1),
                        }))
                      }
                      className="w-8 h-8 rounded bg-[#232834] hover:bg-[#2F3646] border border-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Ajuste Automático de FPS */}
                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm sm:text-base font-bold text-white">
                      Ajuste Automático de FPS
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      Adapta gráficos de forma estável se o aparelho perder FPS
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="auto-quality-btn"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, autoQuality: !prev.autoQuality }))
                    }
                    className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer transition-colors ${
                      draft.autoQuality
                        ? 'bg-[#22C55E]/20 border-[#22C55E] text-[#86EFAC]'
                        : 'bg-[#232834] border-white/15 text-[#CBD5E1]'
                    }`}
                  >
                    {draft.autoQuality ? 'Automático' : 'Manual'}
                  </button>
                </div>

                {/* Resolução */}
                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm sm:text-base font-bold text-white">
                      Resolução
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      Escala interna de renderização da tela
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="resolution-prev-btn"
                      aria-label="Resolução anterior"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          resolution: cycleOption(RESOLUTION_OPTIONS, prev.resolution, -1),
                        }))
                      }
                      className="w-8 h-8 rounded bg-[#232834] hover:bg-[#2F3646] border border-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span
                      data-testid="resolution-value"
                      className="w-28 text-center text-sm font-extrabold text-white tabular-nums"
                    >
                      {resolutionLabel}
                    </span>
                    <button
                      type="button"
                      data-testid="resolution-next-btn"
                      aria-label="Próxima resolução"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          resolution: cycleOption(RESOLUTION_OPTIONS, prev.resolution, 1),
                        }))
                      }
                      className="w-8 h-8 rounded bg-[#232834] hover:bg-[#2F3646] border border-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Sombras */}
                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm sm:text-base font-bold text-white">
                      Sombras
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      Detalhe das sombras solares nas casas e árvores
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="shadows-prev-btn"
                      aria-label="Diminuir sombras"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          shadows: cycleOption(SHADOW_OPTIONS, prev.shadows, -1),
                        }))
                      }
                      className="w-8 h-8 rounded bg-[#232834] hover:bg-[#2F3646] border border-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span
                      data-testid="shadows-value"
                      className="w-24 text-center text-sm font-extrabold text-white"
                    >
                      {shadowLabel}
                    </span>
                    <button
                      type="button"
                      data-testid="shadows-next-btn"
                      aria-label="Aumentar sombras"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          shadows: cycleOption(SHADOW_OPTIONS, prev.shadows, 1),
                        }))
                      }
                      className="w-8 h-8 rounded bg-[#232834] hover:bg-[#2F3646] border border-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Horário do Céu (Dia / Noite) */}
                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm sm:text-base font-bold text-white">
                      Horário do Céu
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      Alterne entre dia ensolarado e noite estrelada para destacar sedas luminosas
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="sky-time-prev-btn"
                      aria-label="Alternar horário do céu"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          skyTimeMode: cycleOption(SKY_TIME_OPTIONS, prev.skyTimeMode, -1),
                        }))
                      }
                      className="w-8 h-8 rounded bg-[#232834] hover:bg-[#2F3646] border border-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span
                      data-testid="sky-time-value"
                      className="w-32 text-center text-sm font-extrabold text-white"
                    >
                      {skyTimeLabel}
                    </span>
                    <button
                      type="button"
                      data-testid="sky-time-next-btn"
                      aria-label="Próximo horário do céu"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          skyTimeMode: cycleOption(SKY_TIME_OPTIONS, prev.skyTimeMode, 1),
                        }))
                      }
                      className="w-8 h-8 rounded bg-[#232834] hover:bg-[#2F3646] border border-white/15 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'audio' && (
              <div className="space-y-5">
                {/* Som Geral */}
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="master-vol" className="w-36 text-sm sm:text-base font-bold">
                    Som Geral
                  </label>
                  <input
                    id="master-vol"
                    data-testid="master-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={draft.masterVolume}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        masterVolume: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-[#FACC15] cursor-pointer"
                  />
                  <span
                    data-testid="master-volume-value"
                    className="w-12 text-right text-sm font-black tabular-nums text-[#FACC15]"
                  >
                    {draft.masterVolume}%
                  </span>
                </div>

                {/* Ativar / Desativar Música */}
                <div className="flex items-center justify-between gap-4 pt-1 border-t border-white/10">
                  <div>
                    <div className="text-sm sm:text-base font-bold">Música no Lobby</div>
                    <div className="text-xs text-[#94A3B8]">
                      Ativa ou desativa a trilha musical do menu principal
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="music-enabled-toggle-btn"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, musicEnabled: !prev.musicEnabled }))
                    }
                    className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer transition-colors ${
                      draft.musicEnabled
                        ? 'bg-[#22C55E]/20 border-[#22C55E] text-[#86EFAC]'
                        : 'bg-[#232834] border-white/15 text-[#CBD5E1]'
                    }`}
                  >
                    {draft.musicEnabled ? 'Ativada' : 'Desativada'}
                  </button>
                </div>

                {/* Volume da Música */}
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="music-vol" className="w-36 text-sm sm:text-base font-bold">
                    Volume da Música
                  </label>
                  <input
                    id="music-vol"
                    data-testid="music-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={draft.musicVolume}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        musicVolume: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-[#FACC15] cursor-pointer"
                  />
                  <span
                    data-testid="music-volume-value"
                    className="w-12 text-right text-sm font-black tabular-nums text-[#FACC15]"
                  >
                    {draft.musicVolume}%
                  </span>
                </div>

                {/* Efeitos Sonoros */}
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="sfx-vol" className="w-36 text-sm sm:text-base font-bold">
                    Efeitos Sonoros
                  </label>
                  <input
                    id="sfx-vol"
                    data-testid="sfx-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={draft.sfxVolume}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        sfxVolume: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-[#FACC15] cursor-pointer"
                  />
                  <span
                    data-testid="sfx-volume-value"
                    className="w-12 text-right text-sm font-black tabular-nums text-[#FACC15]"
                  >
                    {draft.sfxVolume}%
                  </span>
                </div>

                {/* Silenciar Tudo */}
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <div>
                    <div className="text-sm font-bold">Silenciar Tudo</div>
                    <div className="text-xs text-[#94A3B8]">
                      Atalho rápido no jogo: tecla M
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="mute-toggle-btn"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, muted: !prev.muted }))
                    }
                    className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer transition-colors ${
                      draft.muted
                        ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#FCA5A5]'
                        : 'bg-[#22C55E]/20 border-[#22C55E] text-[#86EFAC]'
                    }`}
                  >
                    {draft.muted ? 'Silenciado' : 'Ativado'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'controles' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
                  <div>
                    <div className="text-sm font-bold text-white">Modo do Puxão</div>
                    <div className="text-xs text-[#94A3B8]">
                      Segurar botão esquerdo ou alternar com clique
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="pull-mode-btn"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        pullMode: prev.pullMode === 'hold' ? 'toggle' : 'hold',
                      }))
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-[#232834] hover:bg-[#2F3646] border border-[#FACC15]/50 text-xs font-extrabold text-[#FACC15] cursor-pointer"
                  >
                    {draft.pullMode === 'hold' ? 'Segurar Botão' : 'Alternar Clique'}
                  </button>
                </div>

                <div className="text-xs font-semibold text-[#94A3B8]">
                  Clique em qualquer tecla abaixo e aperte uma nova tecla (Esc cancela):
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {KEYBIND_LABELS.map(({ key, label }) => {
                    const isListening = capturingKey === key;
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#101319] border border-white/10"
                      >
                        <span className="text-xs sm:text-sm font-bold text-[#E2E8F0]">
                          {label}
                        </span>
                        <button
                          type="button"
                          data-testid={`keybind-${key}`}
                          onClick={() => setCapturingKey(isListening ? null : key)}
                          className={`min-w-[84px] px-3 py-1 rounded font-black text-xs border transition-colors cursor-pointer ${
                            isListening
                              ? 'bg-[#FACC15] text-[#0E1218] border-[#FEF08A]'
                              : 'bg-[#1D232E] hover:bg-[#283040] text-[#FACC15] border-white/15'
                          }`}
                        >
                          {isListening
                            ? 'Pressione...'
                            : formatKeyCodeLabel(draft.keybinds[key])}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'sensibilidade' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="mouse-sens" className="w-44 text-sm sm:text-base font-bold">
                    Sensibilidade do Mouse
                  </label>
                  <input
                    id="mouse-sens"
                    data-testid="sensitivity-slider"
                    type="range"
                    min={0.2}
                    max={2.5}
                    step={0.1}
                    value={draft.sensitivity}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        sensitivity: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-[#FACC15] cursor-pointer"
                  />
                  <span
                    data-testid="sensitivity-value"
                    className="w-14 text-right text-sm font-black tabular-nums text-[#FACC15]"
                  >
                    {draft.sensitivity.toFixed(1)}x
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="zoom-sens" className="w-44 text-sm sm:text-base font-bold">
                    Sensibilidade no Zoom
                  </label>
                  <input
                    id="zoom-sens"
                    data-testid="zoom-sensitivity-slider"
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.1}
                    value={draft.zoomSensitivity}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        zoomSensitivity: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-[#FACC15] cursor-pointer"
                  />
                  <span
                    data-testid="zoom-sensitivity-value"
                    className="w-14 text-right text-sm font-black tabular-nums text-[#FACC15]"
                  >
                    {draft.zoomSensitivity.toFixed(1)}x
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <div>
                    <div className="text-sm font-bold">Inverter Eixo Vertical (Y)</div>
                    <div className="text-xs text-[#94A3B8]">
                      Inverte o movimento de olhar para cima e para baixo
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="invert-y-btn"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, invertY: !prev.invertY }))
                    }
                    className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      draft.invertY
                        ? 'bg-[#FACC15] text-[#0E1218] border-[#FEF08A]'
                        : 'bg-[#232834] text-[#E2E8F0] border-white/15'
                    }`}
                  >
                    {draft.invertY ? 'Invertido' : 'Normal'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'hud' && (
              <MobileHudCustomizer
                value={draft.mobileHud}
                onChange={(nextMobileHud) =>
                  setDraft((prev) => ({
                    ...prev,
                    mobileHud: nextMobileHud,
                  }))
                }
                onSaveNow={(nextMobileHud) => {
                  const nextDraft = {
                    ...draft,
                    mobileHud: nextMobileHud,
                  };
                  setDraft(nextDraft);
                  if (onSaveImmediate) {
                    onSaveImmediate(nextDraft);
                  } else {
                    onApply(nextDraft);
                  }
                }}
              />
            )}

            {activeTab === 'outras' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm font-bold">Mostrar FPS no HUD</div>
                    <div className="text-xs text-[#94A3B8]">
                      Exibe contador de quadros por segundo durante o jogo
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="show-fps-btn"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, showFps: !prev.showFps }))
                    }
                    className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      draft.showFps
                        ? 'bg-[#22C55E]/20 border-[#22C55E] text-[#86EFAC]'
                        : 'bg-[#232834] border-white/15 text-[#CBD5E1]'
                    }`}
                  >
                    {draft.showFps ? 'Ligado' : 'Desligado'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm font-bold">Dicas no Carregamento</div>
                    <div className="text-xs text-[#94A3B8]">
                      Exibe dicas de jogabilidade nas telas de carregamento
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="show-tips-btn"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, showTips: !prev.showTips }))
                    }
                    className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      draft.showTips
                        ? 'bg-[#22C55E]/20 border-[#22C55E] text-[#86EFAC]'
                        : 'bg-[#232834] border-white/15 text-[#CBD5E1]'
                    }`}
                  >
                    {draft.showTips ? 'Ligado' : 'Desligado'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm font-bold">Partículas Reduzidas</div>
                    <div className="text-xs text-[#94A3B8]">
                      Reduz poeira ambiente para maior estabilidade em PCs modestos
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="reduced-particles-btn"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        reducedParticles: !prev.reducedParticles,
                      }))
                    }
                    className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      draft.reducedParticles
                        ? 'bg-[#FACC15] border-[#FEF08A] text-[#0E1218]'
                        : 'bg-[#232834] border-white/15 text-[#CBD5E1]'
                    }`}
                  >
                    {draft.reducedParticles ? 'Reduzidas' : 'Normais'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 py-1.5 border-b border-white/10">
                  <div>
                    <div className="text-sm font-bold">Guia Rápido no HUD</div>
                    <div className="text-xs text-[#94A3B8]">
                      Mantém o painel de atalhos aberto ao entrar no mapa
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="show-help-btn"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, showHelp: !prev.showHelp }))
                    }
                    className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                      draft.showHelp
                        ? 'bg-[#22C55E]/20 border-[#22C55E] text-[#86EFAC]'
                        : 'bg-[#232834] border-white/15 text-[#CBD5E1]'
                    }`}
                  >
                    {draft.showHelp ? 'Ligado' : 'Desligado'}
                  </button>
                </div>

                {showFullscreenToggle && onToggleFullscreen && (
                  <div className="flex items-center justify-between gap-4 py-1.5">
                    <div>
                      <div className="text-sm font-bold">Modo Tela Cheia</div>
                      <div className="text-xs text-[#94A3B8]">
                        Expande o jogo por toda a tela na orientação horizontal
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="settings-fullscreen-btn"
                      onClick={onToggleFullscreen}
                      className={`px-4 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                        isFullscreen
                          ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#BAE6FD]'
                          : 'bg-[#FACC15] border-[#0A0D12] text-[#0E1218]'
                      }`}
                    >
                      {isFullscreen ? 'Sair da Tela Cheia' : 'Ativar Tela Cheia'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions: Restaurar Padrões & Aplicar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5 sm:py-3.5 bg-[#101319] border-t border-white/10 shrink-0">
          <button
            type="button"
            data-testid="settings-reset-btn"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#202632] hover:bg-[#2B3342] text-[#E2E8F0] font-bold text-sm border border-white/15 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restaurar Padrões</span>
          </button>

          <button
            type="button"
            data-testid="settings-apply-btn"
            onClick={handleApplyAndClose}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#052E16] font-black text-sm tracking-wide border-2 border-[#14532D] shadow-[0_6px_16px_rgba(34,197,94,0.3)] transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4 stroke-[3]" />
            <span>Aplicar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
