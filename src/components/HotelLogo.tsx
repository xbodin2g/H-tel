import React from 'react';

interface HotelLogoProps {
  variant?: 'hero' | 'nav';
  className?: string;
}

const HOTEL_LOGO_IMG = `${import.meta.env.BASE_URL}assets/aistudio/logo_b5f7b302.png`;

/**
 * Classic illustrated "HOTEL" neon skyline logo used in the menu header and in-game HUD.
 */
export const HotelLogo: React.FC<HotelLogoProps> = ({
  variant = 'hero',
  className = '',
}) => {
  if (variant === 'nav') {
    return (
      <div
        className={`shrink-0 overflow-hidden rounded-lg border border-sky-400/30 bg-black px-1 py-0.5 shadow-[0_0_12px_rgba(56,189,248,0.22)] ${className}`}
      >
        <img
          src={HOTEL_LOGO_IMG}
          alt="HÔTEL"
          draggable={false}
          className="block h-7 w-auto object-contain select-none sm:h-8"
        />
      </div>
    );
  }

  return (
    <div
      className={`mx-auto w-full max-w-[300px] overflow-hidden rounded-2xl border border-sky-400/25 bg-black shadow-[0_14px_40px_rgba(14,165,233,0.24)] sm:max-w-[390px] md:max-w-[440px] ${className}`}
    >
      <img
        src={HOTEL_LOGO_IMG}
        alt="HÔTEL"
        draggable={false}
        className="block max-h-24 w-full object-contain select-none sm:max-h-32 md:max-h-36"
      />
    </div>
  );
};
