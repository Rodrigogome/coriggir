import React from 'react';

interface ReiDaPipaLogoProps {
  className?: string;
}

/**
 * Custom Rei da Pipa 3D emblem matching the yellow/black/white/red crown & splatter lockup.
 */
export const ReiDaPipaLogo: React.FC<ReiDaPipaLogoProps> = ({
  className = 'w-72 sm:w-[440px] h-auto',
}) => {
  return (
    <svg
      viewBox="0 0 640 310"
      className={className}
      role="img"
      aria-label="Rei da Pipa 3D"
    >
      <defs>
        <linearGradient id="crownGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="52%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <linearGradient id="pipaYellow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#EAB308" />
        </linearGradient>
        <linearGradient id="pipaRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F87171" />
          <stop offset="45%" stopColor="#EF4444" />
          <stop offset="100%" stopColor="#B91C1C" />
        </linearGradient>
      </defs>

      {/* Black paint-splatter backing */}
      <g fill="#0A0D12">
        <path d="M 78 96 L 165 68 L 285 78 L 410 56 L 548 64 L 584 114 L 560 158 L 602 204 L 542 252 L 424 248 L 320 278 L 210 264 L 116 284 L 74 238 L 94 186 L 52 142 Z" />
        <polygon points="36,112 70,104 60,126" />
        <polygon points="586,88 618,74 600,108" />
        <polygon points="564,264 606,274 584,244" />
        <polygon points="88,286 58,298 78,266" />
        <circle cx="598" cy="148" r="7" />
        <circle cx="62" cy="208" r="6" />
        <circle cx="484" cy="44" r="6" />
      </g>

      {/* Golden 3-point Royal Crown */}
      <g transform="translate(88, 18) rotate(-14)">
        <path
          d="M 10 74 L 0 18 L 34 42 L 58 6 L 82 42 L 116 18 L 106 74 Z"
          fill="url(#crownGold)"
          stroke="#0A0D12"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <rect
          x="10"
          y="72"
          width="96"
          height="14"
          rx="4"
          fill="#CA8A04"
          stroke="#0A0D12"
          strokeWidth="5"
        />
        <circle cx="0" cy="18" r="6" fill="#FEF08A" stroke="#0A0D12" strokeWidth="4" />
        <circle cx="58" cy="6" r="7" fill="#FEF08A" stroke="#0A0D12" strokeWidth="4" />
        <circle cx="116" cy="18" r="6" fill="#FEF08A" stroke="#0A0D12" strokeWidth="4" />
      </g>

      {/* Tilted Bold Typography Stack */}
      <g transform="translate(320, 175) rotate(-6) skewX(-8)">
        {/* REI + DA */}
        <text
          x="-28"
          y="-20"
          textAnchor="middle"
          fill="#FFFFFF"
          stroke="#0A0D12"
          strokeWidth="15"
          paintOrder="stroke fill"
          fontFamily="'Arial Black', 'Impact', system-ui, sans-serif"
          fontWeight="900"
          fontSize="94"
          letterSpacing="-2"
        >
          REI
        </text>
        <text
          x="122"
          y="-18"
          textAnchor="middle"
          fill="#FFFFFF"
          stroke="#0A0D12"
          strokeWidth="12"
          paintOrder="stroke fill"
          fontFamily="'Arial Black', 'Impact', system-ui, sans-serif"
          fontWeight="900"
          fontSize="52"
        >
          DA
        </text>

        {/* PIPA (Yellow) + 3D (Red) */}
        <text
          x="-62"
          y="72"
          textAnchor="middle"
          fill="url(#pipaYellow)"
          stroke="#0A0D12"
          strokeWidth="16"
          paintOrder="stroke fill"
          fontFamily="'Arial Black', 'Impact', system-ui, sans-serif"
          fontWeight="900"
          fontSize="106"
          letterSpacing="-2"
        >
          PIPA
        </text>
        <text
          x="148"
          y="70"
          textAnchor="middle"
          fill="url(#pipaRed)"
          stroke="#0A0D12"
          strokeWidth="15"
          paintOrder="stroke fill"
          fontFamily="'Arial Black', 'Impact', system-ui, sans-serif"
          fontWeight="900"
          fontSize="88"
          letterSpacing="-2"
        >
          3D
        </text>
      </g>
    </svg>
  );
};
