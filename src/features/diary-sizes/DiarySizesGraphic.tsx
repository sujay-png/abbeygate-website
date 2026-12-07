'use client';

import { useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DIARY_SIZES } from '@/data/diary-sizes';

// Drawing scale: 3.2 SVG units per millimetre. All covers sit on a shared baseline so they nest to scale.
const SCALE = 3.2;
const COVER_X = 170;
const BASELINE = 1159.6;
// Hand-tuned label rows so each size's label sits in the band above the next size's cover.
const LABEL_CY: Record<string, number> = {
  'a4-diaries': 232.6,
  'quarto-diaries': 370,
  'a5-diaries': 525.2,
  'pocket-diaries': 671,
};
const PURPLE = '#5e2a6e';
const MUTED = '#7a7680';
const INK = '#111111';

const desc = DIARY_SIZES.map(
  (s) =>
    `${s.label} (${s.tagline.toLowerCase()}): outer cover H ${s.cover.h} × W ${s.cover.w} mm, inside pages H ${s.pages.h} × W ${s.pages.w} mm`,
).join('; ');

/**
 * To-scale diary size comparison plus a size table. Hovering or focusing a size in either the
 * drawing or the table highlights it in both; each size links to its diary collection.
 */
export function DiarySizesGraphic() {
  const router = useRouter();
  const [active, setActive] = useState<string | null>(null);

  const hoverProps = (id: string) => ({
    onMouseEnter: () => setActive(id),
    onMouseLeave: () => setActive(null),
    onFocus: () => setActive(id),
    onBlur: () => setActive(null),
  });

  // SVG <a> elements can't use next/link, so route client-side by hand (keeps modifier-click behaviour).
  const navigate = (e: MouseEvent, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    router.push(href);
  };

  // Largest first so smaller sizes are drawn on top.
  const shapes = DIARY_SIZES.map((s) => {
    const coverW = s.cover.w * SCALE;
    const coverH = s.cover.h * SCALE;
    const coverY = BASELINE - coverH;
    const inset = (s.cover.w - s.pages.w) * SCALE > 10 ? 9.6 : 4.8;
    const pageX = COVER_X + inset;
    return { ...s, coverW, coverH, coverY, pageX, pageY: coverY + 9.6, pageW: s.pages.w * SCALE, pageH: s.pages.h * SCALE };
  });

  // Dimension lines: heights on the left (outermost = largest), widths underneath (smallest first).
  const heightDims = shapes.map((s, i) => ({ s, x: 50 + i * 28 }));
  const widthDims = [...shapes].reverse().map((s, i) => ({ s, y: 1193.6 + i * 30 }));

  return (
    <figure className="self-start p-4 md:p-5 bg-white/80 rounded-md shadow-sm border border-brand-grey/15">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 971 1435"
        className="w-full h-auto"
        role="img"
        aria-labelledby="ds-title ds-desc"
        fontFamily="var(--font-josefin-sans), 'Josefin Sans', sans-serif"
      >
        <title id="ds-title">Abbeygate diary sizes, shown to scale</title>
        <desc id="ds-desc">{desc}</desc>
        <defs>
          <pattern id="ds-grid" width="30" height="30" patternUnits="userSpaceOnUse">
            <path d="M30 0H0V30" fill="none" stroke="#ece6ea" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="971" height="1435" fill="#fdfbf7" />
        <rect width="971" height="1435" fill="url(#ds-grid)" />
        <text x="70" y="78" fontSize="44" fontWeight="700" letterSpacing="6" fill={PURPLE}>DIARY SIZES</text>
        <text x="70" y="116" fontSize="23" letterSpacing="1" fill={MUTED}>Our four core formats, nested to scale. Sizes in millimetres.</text>
        <rect x="70" y="134" width="170" height="3" fill="#c9a646" />

        {shapes.map((s) => {
          const on = active === s.id;
          const cy = LABEL_CY[s.id] ?? s.coverY + 42.6;
          const tx = s.pageX + 30;
          return (
            <a
              key={s.id}
              href={s.href}
              aria-label={`Shop ${s.label} diaries`}
              className="cursor-pointer outline-none"
              onClick={(e) => navigate(e, s.href)}
              {...hoverProps(s.id)}
            >
              <rect
                x={COVER_X} y={s.coverY} width={s.coverW} height={s.coverH} rx="6"
                fill={on ? '#f8efd6' : '#ffffff'} stroke={PURPLE} strokeWidth="2"
                style={{ transition: 'fill .2s' }}
              />
              <rect
                x={s.pageX} y={s.pageY} width={s.pageW} height={s.pageH} rx="3"
                fill={on ? 'transparent' : '#ffffff'} stroke={PURPLE} strokeWidth="1.6" strokeDasharray="7 5"
                style={{ transition: 'fill .2s' }}
              />
              <circle cx={s.pageX + 16} cy={cy} r="5" fill="#c9a646" />
              <text x={tx} y={cy + 11} fontSize="34" fontWeight="700" letterSpacing="4" fill={PURPLE}>{s.label.toUpperCase()}</text>
              <text x={tx} y={cy + 41} fontSize="21" fill={MUTED}>{s.tagline}</text>
              <text
                x={tx} y={cy + 69} fontSize="14" fontWeight="700" letterSpacing="1.5"
                fill={on ? '#341a3d' : '#4b2255'} textDecoration={on ? 'underline' : undefined}
              >
                SHOP {s.label.toUpperCase()} DIARIES →
              </text>
            </a>
          );
        })}

        <g aria-hidden="true" stroke={INK} strokeWidth="1.5">
          {heightDims.map(({ s, x }, i) => (
            <g key={s.id}>
              <line x1={x} y1={s.pageY} x2={x} y2={s.pageY + s.pageH} />
              <line x1={x - 6} y1={s.pageY} x2={x + 6} y2={s.pageY} />
              <line x1={x - 6} y1={s.pageY + s.pageH} x2={x + 6} y2={s.pageY + s.pageH} />
              <text
                transform={`translate(${x + 19},${s.pageY + s.pageH - 8}) rotate(-90)`}
                fontSize="17" fontWeight="700" fill={INK} stroke="none"
              >
                {s.pages.h}{i === 0 ? ' mm' : ''}
              </text>
            </g>
          ))}
          {widthDims.map(({ s, y }, i) => (
            <g key={s.id}>
              <line x1={s.pageX} y1={y} x2={s.pageX + s.pageW} y2={y} />
              <line x1={s.pageX} y1={y - 6} x2={s.pageX} y2={y + 6} />
              <line x1={s.pageX + s.pageW} y1={y - 6} x2={s.pageX + s.pageW} y2={y + 6} />
              <text x={s.pageX + s.pageW + 12} y={y + 6} fontSize="17" fontWeight="700" fill={INK} stroke="none">
                {s.pages.w}{i === widthDims.length - 1 ? ' mm' : ''}
              </text>
            </g>
          ))}
        </g>

        <g transform="translate(255.8,0)">
          <line x1="0" y1="1345.6" x2="44" y2="1345.6" stroke={PURPLE} strokeWidth="2" />
          <text x="56" y="1351.6" fontSize="20" fill={MUTED}>Outer cover (closed)</text>
          <line x1="290" y1="1345.6" x2="334" y2="1345.6" stroke={PURPLE} strokeWidth="1.6" strokeDasharray="7 5" />
          <text x="346" y="1351.6" fontSize="20" fill={MUTED}>Inside pages</text>
        </g>
        <text x="485.5" y="1395.6" textAnchor="middle" fontSize="15" letterSpacing="3" fill={MUTED}>
          SHOWN TO SCALE  ·  BESPOKE FORMATS ON REQUEST
        </text>
      </svg>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full border-collapse">
          <caption className="sr-only">Diary sizes in millimetres</caption>
          <thead>
            <tr>
              <th scope="col" className="pb-2 pr-3 text-left text-[11px] font-bold tracking-widest uppercase text-brand-grey">Size</th>
              <th scope="col" className="pb-2 pr-3 text-left text-[11px] font-bold tracking-widest uppercase text-brand-grey">
                Outer cover <span className="normal-case tracking-normal font-normal">(closed)</span>
              </th>
              <th scope="col" className="pb-2 pr-3 text-left text-[11px] font-bold tracking-widest uppercase text-brand-grey">Inside pages</th>
            </tr>
          </thead>
          <tbody>
            {DIARY_SIZES.map((s) => (
              <tr
                key={s.id}
                className={`border-t border-brand-grey/20 transition-colors duration-200 ${active === s.id ? 'bg-brand-gold/15' : ''}`}
                {...hoverProps(s.id)}
              >
                <th scope="row" className="py-2.5 pr-3 text-left">
                  <Link
                    href={s.href}
                    className={`text-[14px] font-bold underline decoration-brand-gold underline-offset-4 hover:text-brand-primary ${active === s.id ? 'text-brand-primary' : 'text-brand-primary-dark'}`}
                  >
                    {s.label}
                  </Link>
                </th>
                <td className="py-2.5 pr-3 text-[14px] text-brand-body/90 font-work whitespace-nowrap">H {s.cover.h} × W {s.cover.w}</td>
                <td className="py-2.5 pr-3 text-[14px] text-brand-body/90 font-work whitespace-nowrap">H {s.pages.h} × W {s.pages.w}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="mt-4 text-xs font-bold tracking-widest text-brand-grey uppercase">
        All four formats shown to scale · Dimensions in millimetres
      </figcaption>
    </figure>
  );
}
