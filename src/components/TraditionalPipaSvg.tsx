import React from 'react';

export type TraditionalPipaVariant =
  | 'azul_preto'
  | 'verde_roxo'
  | 'laranja_preto'
  | 'ouro_roxo_vermelho';

interface TraditionalPipaSvgProps {
  variant?: TraditionalPipaVariant;
  withRabiola?: boolean;
  className?: string;
  tiltDeg?: number;
}

const PALETTES: Record<
  TraditionalPipaVariant,
  {
    topBand: string;
    leftWing: string;
    rightWing: string;
    midBand: string;
    lowerLeft: string;
    lowerRight: string;
    bicoTip: string;
    tieColors: [string, string, string];
  }
> = {
  azul_preto: {
    topBand: '#2563EB',
    leftWing: '#1D4ED8',
    rightWing: '#0F172A',
    midBand: '#F8FAFC',
    lowerLeft: '#1E293B',
    lowerRight: '#2563EB',
    bicoTip: '#F8FAFC',
    tieColors: ['#2563EB', '#F8FAFC', '#0F172A'],
  },
  verde_roxo: {
    topBand: '#7C3AED',
    leftWing: '#22C55E',
    rightWing: '#16A34A',
    midBand: '#FACC15',
    lowerLeft: '#7C3AED',
    lowerRight: '#22C55E',
    bicoTip: '#FACC15',
    tieColors: ['#22C55E', '#7C3AED', '#FACC15'],
  },
  laranja_preto: {
    topBand: '#F97316',
    leftWing: '#EA580C',
    rightWing: '#F8FAFC',
    midBand: '#111827',
    lowerLeft: '#F97316',
    lowerRight: '#1E293B',
    bicoTip: '#F8FAFC',
    tieColors: ['#F97316', '#F8FAFC', '#111827'],
  },
  ouro_roxo_vermelho: {
    topBand: '#FACC15',
    leftWing: '#7C3AED',
    rightWing: '#DC2626',
    midBand: '#FACC15',
    lowerLeft: '#DC2626',
    lowerRight: '#7C3AED',
    bicoTip: '#FACC15',
    tieColors: ['#FACC15', '#DC2626', '#7C3AED'],
  },
};

/**
 * Authentic Brazilian 60x40x38 traditional pipa silhouette:
 * - Bare uncovered upper spine tip (bico superior descoberto)
 * - Broad curved upper shoulder (40cm), slightly narrower lower waist (38cm)
 * - Pronounced tapered long pointed lower bico
 * - Curved 3-stick armação + optional flowing rabiola
 */
export const TraditionalPipaSvg: React.FC<TraditionalPipaSvgProps> = ({
  variant = 'azul_preto',
  withRabiola = true,
  className = 'w-24 h-auto',
  tiltDeg = 0,
}) => {
  const pal = PALETTES[variant];

  return (
    <svg
      viewBox={withRabiola ? '0 0 180 300' : '0 0 180 202'}
      className={className}
      style={tiltDeg !== 0 ? { transform: `rotate(${tiltDeg}deg)` } : undefined}
      aria-hidden="true"
    >
      {/* Bare top bico bridle lines (from exposed top tip to upper shoulders) */}
      <line x1="90" y1="8" x2="26" y2="48" stroke="#E2E8F0" strokeWidth="1.6" strokeOpacity="0.9" />
      <line x1="90" y1="8" x2="154" y2="48" stroke="#E2E8F0" strokeWidth="1.6" strokeOpacity="0.9" />

      {/* Traditional 60x40 silk body: wide curved top (y=48..88) + long tapered pointed bico (y=88..194) */}
      <polygon points="26,48 90,39 154,48 150,67 90,64 30,67" fill={pal.topBand} />
      <polygon points="30,67 90,64 90,89 33,88" fill={pal.leftWing} />
      <polygon points="90,64 150,67 147,88 90,89" fill={pal.rightWing} />
      <polygon points="33,88 90,89 147,88 130,116 90,119 50,116" fill={pal.midBand} />
      <polygon points="50,116 90,119 90,158 70,152" fill={pal.lowerLeft} />
      <polygon points="90,119 130,116 110,152 90,158" fill={pal.lowerRight} />
      {/* Long narrow pointed lower bico */}
      <polygon points="70,152 90,158 110,152 90,194" fill={pal.bicoTip} />

      {/* Subtle right-side depth shading for crisp paper fold realism */}
      <polygon
        points="90,39 154,48 147,88 90,194"
        fill="#000000"
        fillOpacity="0.09"
      />

      {/* Outer silk crisp frame outline */}
      <path
        d="M 26 48 Q 90 36 154 48 L 147 88 L 90 194 L 33 88 Z"
        fill="none"
        stroke="#0B0F17"
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {/* Bare exposed central spine stick (vareta central 60cm) */}
      <line
        x1="90"
        y1="6"
        x2="90"
        y2="194"
        stroke="#D97706"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <line
        x1="90"
        y1="6"
        x2="90"
        y2="194"
        stroke="#FEF3C7"
        strokeWidth="1"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />

      {/* Curved upper cross stick (40cm) */}
      <path
        d="M 26 48 Q 90 35 154 48"
        fill="none"
        stroke="#B45309"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M 26 48 Q 90 35 154 48"
        fill="none"
        stroke="#FDE68A"
        strokeWidth="1"
        strokeLinecap="round"
        strokeOpacity="0.7"
      />

      {/* Curved lower cross stick (38cm) */}
      <path
        d="M 33 88 Q 90 77 147 88"
        fill="none"
        stroke="#B45309"
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* Optional flowing rabiola tail */}
      {withRabiola && (
        <g>
          <path
            d="M 90 194 C 82 220, 108 238, 92 262 C 80 278, 96 289, 108 295"
            fill="none"
            stroke="#F8FAFC"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <rect x="82" y="212" width="12" height="4" rx="1" transform="rotate(-18 88 214)" fill={pal.tieColors[0]} stroke="#0B0F17" strokeWidth="0.9" />
          <rect x="92" y="232" width="12" height="4" rx="1" transform="rotate(24 98 234)" fill={pal.tieColors[1]} stroke="#0B0F17" strokeWidth="0.9" />
          <rect x="86" y="252" width="12" height="4" rx="1" transform="rotate(-22 92 254)" fill={pal.tieColors[2]} stroke="#0B0F17" strokeWidth="0.9" />
          <rect x="83" y="272" width="12" height="4" rx="1" transform="rotate(14 89 274)" fill={pal.tieColors[0]} stroke="#0B0F17" strokeWidth="0.9" />
          <rect x="96" y="287" width="12" height="4" rx="1" transform="rotate(28 102 289)" fill={pal.tieColors[1]} stroke="#0B0F17" strokeWidth="0.9" />
        </g>
      )}
    </svg>
  );
};
