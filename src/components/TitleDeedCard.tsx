import React, { useId } from 'react';
import { HotelId, HotelSpec } from '../game/constants';

export interface TitleDeedCardProps {
  hotel: HotelSpec;
  ownerName: string | null;
  ownerColor: number | null;
  currentStage: number;
  highlightNights?: number | null;
  rentTotal?: number | null;
  payerName?: string | null;
  payerColor?: number | null;
  animateRent?: boolean;
}

interface DeedTheme {
  upperBg: string;
  lowerBg: string;
  starRows: string[];
}

const DEED_THEMES: Record<HotelId, DeedTheme> = {
  fujiyama: {
    upperBg: '#f4bbae',
    lowerBg: '#e78776',
    starRows: ['★', '★', '★★', '★★★'],
  },
  waikiki: {
    upperBg: '#ecd038',
    lowerBg: '#cfa014',
    starRows: ['★', '★★', '★★★', '★★★', '★★★★', '★★★★★'],
  },
  etoile: {
    upperBg: '#add5ee',
    lowerBg: '#63a6d4',
    starRows: ['★', '★★', '★★', '★★★', '★★★★', '★★★★★'],
  },
  boomerang: {
    upperBg: '#f2b894',
    lowerBg: '#db5c18',
    starRows: ['★', '★★'],
  },
  tajmahal: {
    upperBg: '#e3c69e',
    lowerBg: '#be834f',
    starRows: ['★', '★', '★★', '★★★'],
  },
  royal: {
    upperBg: '#86cfa2',
    lowerBg: '#199455',
    starRows: ['★', '★★', '★★', '★★★', '★★★★'],
  },
  president: {
    upperBg: '#74a8d8',
    lowerBg: '#3a78b0',
    starRows: ['★', '★★', '★★★', '★★★★', '★★★★★'],
  },
  safari: {
    upperBg: '#eed47b',
    lowerBg: '#d69816',
    starRows: ['★', '★★', '★★', '★★★'],
  },
};

function toHex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export const CarBadge: React.FC<{ color: number; label: string; size?: 'sm' | 'md' }> = ({
  color,
  label,
  size = 'sm',
}) => {
  const hex = toHex(color);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border-2 border-slate-950 bg-white/95 font-bold text-slate-950 shadow-md ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <svg
        viewBox="0 0 42 18"
        className={size === 'sm' ? 'h-3.5 w-7 shrink-0' : 'h-4 w-8 shrink-0'}
        aria-hidden="true"
      >
        <path
          d="M3 11 L6 6.5 L14 5.5 L20 2.5 L30 2.8 L35 6.5 L39.5 8 L40 12.5 L2 12.5 Z"
          fill={hex}
          stroke="#111827"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M15 6 L20.5 3.6 L28.5 3.8 L32 6.4 Z" fill="#1e293b" />
        <circle cx="10.5" cy="13" r="3.3" fill="#111827" stroke="#f8fafc" strokeWidth="1" />
        <circle cx="32" cy="13" r="3.3" fill="#111827" stroke="#f8fafc" strokeWidth="1" />
      </svg>
      <span className="max-w-[96px] truncate">{label}</span>
    </span>
  );
};

const HotelCardLogo: React.FC<{ id: HotelId }> = ({ id }) => {
  const uid = useId().replace(/:/g, '');
  switch (id) {
    case 'fujiyama':
      return (
        <svg viewBox="0 0 320 68" className="h-12 w-full">
          <text
            x="160"
            y="47"
            textAnchor="middle"
            fill="#d02b22"
            stroke="#f5f5f5"
            strokeWidth="2.4"
            paintOrder="stroke"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 900,
              fontSize: '42px',
              letterSpacing: '2px',
            }}
          >
            FUJIYAMA
          </text>
        </svg>
      );

    case 'waikiki':
      return (
        <svg viewBox="0 0 320 72" className="h-12 w-full">
          <text
            x="128"
            y="50"
            textAnchor="middle"
            fill="#cc2820"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 900,
              fontSize: '42px',
              letterSpacing: '1px',
            }}
          >
            WAIKIKI
          </text>
          <g transform="translate(232, 54)">
            <path d="M-24 6 Q0 -4 42 5" stroke="#188c38" strokeWidth="5" fill="none" strokeLinecap="round" />
            <path d="M0 4 Q-6 -20 -15 -34" stroke="#188c38" strokeWidth="4" fill="none" />
            <path d="M12 4 Q18 -18 28 -30" stroke="#22a544" strokeWidth="4" fill="none" />
            <path d="M-15 -34 C-28 -36 -34 -26 -24 -22 M-15 -34 C-20 -46 -6 -46 -2 -36 M-15 -34 C-2 -34 2 -24 -8 -22" stroke="#188c38" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            <path d="M28 -30 C16 -36 10 -28 20 -22 M28 -30 C30 -44 42 -40 40 -30 M28 -30 C42 -26 42 -16 32 -18" stroke="#22a544" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'etoile':
      return (
        <svg viewBox="0 0 320 72" className="h-12 w-full">
          <defs>
            <linearGradient id={`etoile-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8ed8f8" />
              <stop offset="48%" stopColor="#2d8cd5" />
              <stop offset="100%" stopColor="#144c8d" />
            </linearGradient>
          </defs>
          <ellipse
            cx="160"
            cy="36"
            rx="116"
            ry="27"
            fill={`url(#etoile-${uid})`}
            stroke="#e2f1fc"
            strokeWidth="2.5"
          />
          <text
            x="160"
            y="45"
            textAnchor="middle"
            fill="#f4f8fc"
            stroke="#0e2c52"
            strokeWidth="1.2"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 900,
              fontSize: '30px',
              letterSpacing: '1.5px',
            }}
          >
            L&apos;ÉTOILE
          </text>
        </svg>
      );

    case 'boomerang':
      return (
        <svg viewBox="0 0 320 74" className="h-12 w-full">
          <defs>
            <path id={`boomArc-${uid}`} d="M 38 64 Q 160 12 282 64" />
          </defs>
          <circle cx="160" cy="37" r="29" fill="#d98a1c" />
          <text
            fill="#ffffff"
            stroke="#111111"
            strokeWidth="1.2"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 900,
              fontSize: '29px',
              letterSpacing: '1px',
            }}
          >
            <textPath href={`#boomArc-${uid}`} startOffset="50%" textAnchor="middle">
              BOOMERANG
            </textPath>
          </text>
        </svg>
      );

    case 'tajmahal':
      return (
        <svg viewBox="0 0 320 76" className="h-12 w-full">
          <path
            d="M160 6 C166 15 196 22 196 44 C196 56 184 62 184 68 L136 68 C136 62 124 56 124 44 C124 22 154 15 160 6 Z"
            fill="#edd99a"
          />
          <text
            x="160"
            y="38"
            textAnchor="middle"
            fill="#7a1b14"
            style={{ fontFamily: 'Georgia, serif', fontWeight: 900, fontSize: '21px' }}
          >
            Taj
          </text>
          <text
            x="160"
            y="60"
            textAnchor="middle"
            fill="#7a1b14"
            style={{ fontFamily: 'Georgia, serif', fontWeight: 900, fontSize: '22px' }}
          >
            Mahal
          </text>
        </svg>
      );

    case 'royal':
      return (
        <svg viewBox="0 0 320 72" className="h-12 w-full">
          <rect x="46" y="14" width="228" height="48" fill="#1e286b" stroke="#f0d9e8" strokeWidth="3.5" />
          <rect x="52" y="20" width="216" height="36" fill="none" stroke="#c8afd2" strokeWidth="1.5" />
          <path d="M142 15 L146 6 L154 11 L160 3 L166 11 L174 6 L178 15 Z" fill="#d9a126" stroke="#111" strokeWidth="1" />
          <text
            x="160"
            y="49"
            textAnchor="middle"
            fill="#ffffff"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 800,
              fontSize: '34px',
              letterSpacing: '3px',
            }}
          >
            ROYAL
          </text>
        </svg>
      );

    case 'president':
      return (
        <svg viewBox="0 0 320 72" className="h-12 w-full">
          <defs>
            <linearGradient id={`pres-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#eff3f6" />
              <stop offset="45%" stopColor="#a9b4bf" />
              <stop offset="75%" stopColor="#e2e7ec" />
              <stop offset="100%" stopColor="#8d99a6" />
            </linearGradient>
          </defs>
          <rect x="26" y="12" width="268" height="48" fill={`url(#pres-${uid})`} stroke="#cbd5e1" strokeWidth="2" />
          <rect x="31" y="17" width="258" height="38" fill="none" stroke="#1e293b" strokeWidth="1.4" />
          <text
            x="160"
            y="45"
            textAnchor="middle"
            fill="#e2e8f0"
            stroke="#1e293b"
            strokeWidth="1.4"
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontWeight: 900,
              fontSize: '29px',
              letterSpacing: '2px',
            }}
          >
            PRESIDENT
          </text>
        </svg>
      );

    case 'safari':
      return (
        <svg viewBox="0 0 320 72" className="h-12 w-full">
          <defs>
            <clipPath id={`saf-${uid}`}>
              <rect x="44" y="10" width="232" height="52" rx="3" />
            </clipPath>
          </defs>
          <g clipPath={`url(#saf-${uid})`}>
            <rect x="44" y="10" width="232" height="52" fill="#f8fafc" />
            {[46, 78, 112, 148, 184, 218, 250].map((sx, idx) => (
              <path
                key={idx}
                d={`M${sx} 8 Q${sx + 10} 32 ${sx - 6} 64 L${sx + 14} 64 Q${sx + 26} 32 ${sx + 16} 8 Z`}
                fill="#111317"
              />
            ))}
          </g>
          <text
            x="160"
            y="47"
            textAnchor="middle"
            fill="#d98716"
            stroke="#111317"
            strokeWidth="2.5"
            paintOrder="stroke"
            style={{
              fontFamily: "'Arial Black', Impact, sans-serif",
              fontWeight: 900,
              fontStyle: 'italic',
              fontSize: '36px',
              letterSpacing: '1.5px',
            }}
          >
            SAFARI
          </text>
        </svg>
      );
  }
};

export const TitleDeedCard: React.FC<TitleDeedCardProps> = ({
  hotel,
  ownerName,
  ownerColor,
  currentStage,
  highlightNights = null,
  rentTotal = null,
  payerName = null,
  payerColor = null,
  animateRent = false,
}) => {
  const theme = DEED_THEMES[hotel.id];
  const priceRows: { label: string; value: number; matchStage: number }[] = [
    { label: 'Terrain', value: hotel.terrain, matchStage: -1 },
    { label: 'Achat oblig.', value: Math.round(hotel.terrain / 2), matchStage: -1 },
    { label: 'Une entrée', value: hotel.entry, matchStage: -1 },
    { label: 'Bât. principal', value: hotel.bp, matchStage: 1 },
    ...hotel.ann.map((cost, idx) => ({
      label: `Annexe ${idx + 1}`,
      value: cost,
      matchStage: idx + 2,
    })),
    { label: 'Base de loisirs', value: hotel.leisure, matchStage: 2 + hotel.ann.length },
  ];

  const activeRentRowIdx =
    currentStage > 0 ? Math.min(currentStage, hotel.units.length) - 1 : -1;

  return (
    <div
      className={`shrink-0 rounded-xl border-[4px] border-[#1597d8] bg-[#1597d8] p-[3px] shadow-2xl ${
        animateRent ? 'animate-deed-pop' : ''
      }`}
    >
      <div className="relative rounded-lg bg-[#0d0e11]">
        {/* Top Classic Black Header with Title + Hotel Emblem + Vehicle Owner Badge */}
        <div className="relative px-2.5 pt-1.5 pb-1 sm:px-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold tracking-wide text-white/90">
              Titre de Propriété
            </span>
            {ownerColor !== null && ownerName ? (
              <CarBadge color={ownerColor} label={ownerName} size="sm" />
            ) : (
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                Banque · Libre
              </span>
            )}
          </div>
          <div className="mt-0.5">
            <HotelCardLogo id={hotel.id} />
          </div>
        </div>

        {/* Lower Classic Dual Ledger Tables */}
        <div className="relative grid grid-cols-[36%_minmax(0,1fr)] gap-[2px] bg-[#0d0e11] p-[2px]">
          {/* Left: Prix achat */}
          <div className="flex min-w-0 flex-col text-[8.5px] text-slate-950 sm:text-[10px]">
            <div
              className="border-b border-black px-1 py-1 text-center text-[9.5px] font-extrabold sm:px-2 sm:text-[11px]"
              style={{ backgroundColor: theme.upperBg }}
            >
              Prix achat
            </div>
            <div className="flex-1" style={{ backgroundColor: theme.lowerBg }}>
              {priceRows.map((row) => {
                const isBuilt = row.matchStage > 0 && currentStage >= row.matchStage;
                return (
                  <div
                    key={row.label}
                    className={`flex items-center justify-between gap-1 border-b border-black/45 px-1 py-[2px] last:border-b-0 sm:px-2 ${
                      isBuilt ? 'bg-white/30 font-extrabold' : 'font-semibold'
                    }`}
                  >
                    <span className="min-w-0 truncate">{row.label}</span>
                    <span className="shrink-0 font-bold tabular-nums tracking-tighter">
                      {row.value}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Catégorie + Loyer par nuitées */}
          <div className="flex min-w-0 flex-col text-[8.5px] text-slate-950 sm:text-[10px]">
            <table className="h-full w-full table-fixed border-collapse text-center tabular-nums tracking-tighter">
              <colgroup>
                <col className="w-[19%]" />
                <col className="w-[13.5%]" />
                <col className="w-[13.5%]" />
                <col className="w-[13.5%]" />
                <col className="w-[13.5%]" />
                <col className="w-[13.5%]" />
                <col className="w-[13.5%]" />
              </colgroup>
              <thead>
                <tr style={{ backgroundColor: theme.upperBg }}>
                  <th
                    rowSpan={2}
                    className="border-r border-b border-black px-[1px] py-0.5 text-[7.5px] font-extrabold sm:px-1 sm:text-[9px]"
                  >
                    Cat.
                  </th>
                  <th
                    colSpan={6}
                    className="border-b border-black px-1 py-0.5 font-sans text-[8.5px] font-extrabold tracking-normal sm:text-[10px]"
                  >
                    Loyer par nuitées
                  </th>
                </tr>
                <tr style={{ backgroundColor: theme.upperBg }}>
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <th
                      key={n}
                      className={`border-r border-b border-black px-[1px] py-0.5 text-[8.5px] font-extrabold last:border-r-0 sm:px-1 sm:text-[10px] ${
                        highlightNights === n ? 'bg-amber-300 text-slate-950' : ''
                      }`}
                    >
                      {n}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody style={{ backgroundColor: theme.lowerBg }}>
                {hotel.units.map((unit, idx) => {
                  const isActiveRow = idx === activeRentRowIdx;
                  const stars = theme.starRows[idx] ?? '★'.repeat(Math.min(5, idx + 1));
                  return (
                    <tr
                      key={idx}
                      className={isActiveRow ? 'bg-white/35 font-extrabold' : 'font-semibold'}
                    >
                      <td className="border-r border-b border-black/50 px-[1px] py-[2px] text-[7px] leading-none tracking-[-0.1em] whitespace-nowrap text-slate-950 sm:px-1 sm:text-[9px] sm:tracking-tighter">
                        {stars}
                      </td>
                      {[1, 2, 3, 4, 5, 6].map((n) => {
                        const isHit = isActiveRow && highlightNights === n;
                        return (
                          <td
                            key={n}
                            className={`relative border-r border-b border-black/50 px-[1px] py-[2px] last:border-r-0 sm:px-0.5 ${
                              isHit
                                ? 'z-20'
                                : highlightNights === n
                                  ? 'bg-amber-200/35'
                                  : ''
                            }`}
                          >
                            {isHit ? (
                              <span className="animate-rent-cell-zoom relative z-30 inline-block rounded bg-amber-300 px-1 py-0.5 font-black text-slate-950 ring-2 ring-slate-950">
                                {unit * n}
                              </span>
                            ) : (
                              unit * n
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Zoomed Price Callout Lens highlighting exact nightly rent paid */}
        {animateRent && rentTotal !== null && activeRentRowIdx >= 0 && highlightNights && (
          <div className="animate-rent-lens flex items-center justify-between gap-2 border-t-2 border-amber-400 bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 px-3 py-1.5 text-slate-950 shadow-inner">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
              <span className="rounded bg-slate-950 px-1.5 py-0.5 text-[10px] text-amber-300">
                {theme.starRows[activeRentRowIdx] ?? '★'}
              </span>
              <span>
                {highlightNights} nuit{highlightNights > 1 ? 's' : ''} ×{' '}
                {hotel.units[activeRentRowIdx]} €
              </span>
            </div>
            <div className="font-mono-num text-base font-black tracking-tight text-slate-950">
              {rentTotal.toLocaleString('fr-FR')} €
            </div>
          </div>
        )}

        {/* Nightly Rent Player -> Owner Strip */}
        {rentTotal !== null && payerName && ownerName && ownerColor !== null && payerColor !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-lg bg-slate-950 px-3 py-2 text-xs text-white">
            <div className="flex items-center gap-1.5">
              <CarBadge color={payerColor} label={payerName} size="sm" />
              <span className="font-bold text-amber-400">→</span>
              <CarBadge color={ownerColor} label={ownerName} size="sm" />
            </div>
            <div className="font-mono-num font-extrabold text-amber-300">
              -{rentTotal.toLocaleString('fr-FR')} €
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
