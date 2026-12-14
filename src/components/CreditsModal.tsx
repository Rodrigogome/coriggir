import React, { useEffect } from 'react';
import { Trophy, X } from 'lucide-react';
import { TraditionalPipaSvg } from './TraditionalPipaSvg';

interface CreditsModalProps {
  onClose: () => void;
}

export const CreditsModal: React.FC<CreditsModalProps> = ({ onClose }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      data-testid="credits-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-1.5 sm:p-6 bg-[#06090F]/80 safe-area-pad"
      role="dialog"
      aria-modal="true"
      aria-label="Créditos"
    >
      <div className="w-full max-w-xl max-h-[94dvh] flex flex-col rounded-xl bg-[#14171D] border-2 border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.8)] text-white overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-2.5 sm:py-3.5 bg-[#191D25] border-b border-white/10">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-[#FACC15]" aria-hidden="true" />
            <h2 className="text-lg sm:text-2xl font-black tracking-tight">
              Créditos
            </h2>
          </div>
          <button
            type="button"
            data-testid="credits-close-btn"
            aria-label="Fechar créditos"
            onClick={onClose}
            className="w-8 h-8 rounded bg-[#DC2626] hover:bg-[#EF4444] text-white flex items-center justify-center border border-[#7F1D1D] cursor-pointer touch-manipulation"
          >
            <X className="w-5 h-5 stroke-[2.6]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto shop-catalog-scroll p-3.5 sm:p-6 space-y-3 sm:space-y-5">
          <div className="flex items-center gap-3.5 sm:gap-4 p-3 sm:p-4 rounded-xl bg-[#101319] border border-white/10">
            <TraditionalPipaSvg
              variant="ouro_roxo_vermelho"
              withRabiola={false}
              className="w-12 sm:w-16 h-auto shrink-0"
            />
            <div>
              <div className="text-base sm:text-lg font-black text-[#FACC15]">
                Rei da Pipa 3D
              </div>
              <p className="text-xs sm:text-sm text-[#CBD5E1] mt-1 leading-relaxed">
                Simulador brasileiro em primeira pessoa dedicado à cultura das
                pipas tradicionais, combate de cruzo, aparo com rabiola,
                recuperação com bambus e exploração livre.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 min-[540px]:grid-cols-2 gap-3 text-xs">
            <div className="p-3 sm:p-3.5 rounded-lg bg-[#101319] border border-white/10">
              <div className="font-black uppercase tracking-wider text-[#FACC15] mb-1">
                Regiões Jogáveis
              </div>
              <p className="text-[#CBD5E1] leading-relaxed">
                Bairro Aberto (Comunidade, Lajes, Campinho, Festival e Mata) e
                Pipão Rabioludo (Área Aberta, Estradas de Terra e Canavial).
              </p>
            </div>
            <div className="p-3 sm:p-3.5 rounded-lg bg-[#101319] border border-white/10">
              <div className="font-black uppercase tracking-wider text-[#FACC15] mb-1">
                Sistemas &amp; Física
              </div>
              <p className="text-[#CBD5E1] leading-relaxed">
                Pipas 60x40 tradicionais, carretilhas e linhas, IA de pipeiros e
                xepeiros, bicicletas, carros e economia local.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex justify-end px-4 sm:px-5 py-2.5 sm:py-3.5 bg-[#101319] border-t border-white/10">
          <button
            type="button"
            data-testid="credits-back-btn"
            onClick={onClose}
            className="px-6 py-2 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-[#0E1218] font-black text-sm cursor-pointer touch-manipulation"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
