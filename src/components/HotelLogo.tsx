import React, { useId } from 'react';

interface HotelLogoProps {
  variant?: 'hero' | 'nav';
  className?: string;
}

/**
 * Vintage 1990s MB "HOTEL" beveled chrome & electric-blue neon wordmark
 * inspired by the classic box art and intro sequence.
 */
export const HotelLogo: React.FC<HotelLogoProps> = ({
  variant = 'hero',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const isHero = variant === 'hero';

  return (
    <svg
      viewBox="0 0 560 148"
      role="img"
      aria-label="HÔTEL"
      className={`${isHero ? 'mx-auto h-20 w-auto sm:h-24' : 'h-8 w-auto sm:h-9'} shrink-0 select-none ${className}`}
    >
      <defs>
        {/* Outer sky-to-neon-cyan metallic bevel gradient */}
        <linearGradient id={`rim-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="32%" stopColor="#b8eeff" />
          <stop offset="68%" stopColor="#3ec6ff" />
          <stop offset="100%" stopColor="#e0f7ff" />
        </linearGradient>

        {/* Inner neon electric blue core */}
        <linearGradient id={`core-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#8ef6ff" />
          <stop offset="35%" stopColor="#26b8ff" />
          <stop offset="72%" stopColor="#0b66d1" />
          <stop offset="100%" stopColor="#5ce6ff" />
        </linearGradient>

        {/* Deep navy 3D side extrusion */}
        <linearGradient id={`extrude-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0c3c82" />
          <stop offset="100%" stopColor="#041536" />
        </linearGradient>

        <filter id={`glow-${uid}`} x="-18%" y="-24%" width="136%" height="148%">
          <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#1ebeff" floodOpacity="0.68" />
          <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#020b1f" floodOpacity="0.85" />
        </filter>
      </defs>

      <g
        filter={`url(#glow-${uid})`}
        transform="translate(280, 82) skewX(-16)"
        textAnchor="middle"
        dominantBaseline="central"
        style={{
          fontFamily: "'Arial Black', 'Impact', 'Plus Jakarta Sans', sans-serif",
          fontWeight: 900,
          fontSize: '104px',
          letterSpacing: '6px',
        }}
      >
        {/* Deep 3D extruded depth layers */}
        <text
          x="7"
          y="7"
          fill={`url(#extrude-${uid})`}
          stroke="#03112b"
          strokeWidth="12"
          strokeLinejoin="round"
        >
          HOTEL
        </text>
        <text
          x="4"
          y="4"
          fill="#0a2e66"
          stroke="#06204d"
          strokeWidth="10"
          strokeLinejoin="round"
        >
          HOTEL
        </text>

        {/* Bright chrome/white metallic outer bevel */}
        <text
          x="0"
          y="0"
          fill="none"
          stroke={`url(#rim-${uid})`}
          strokeWidth="9"
          strokeLinejoin="round"
        >
          HOTEL
        </text>

        {/* Glowing neon-blue recessed body */}
        <text
          x="0"
          y="0"
          fill={`url(#core-${uid})`}
          stroke="#0b3b7d"
          strokeWidth="2.5"
          strokeLinejoin="round"
        >
          HOTEL
        </text>

        {/* Crisp inner neon highlight tube line */}
        <text
          x="-0.8"
          y="-0.8"
          fill="none"
          stroke="#c8f8ff"
          strokeOpacity="0.72"
          strokeWidth="1.6"
          strokeLinejoin="round"
        >
          HOTEL
        </text>
      </g>
    </svg>
  );
};
