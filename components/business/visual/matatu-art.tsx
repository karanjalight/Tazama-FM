import { cn } from "@/lib/utils";

/** Sits the bus on the "road" at the bottom of a HeroPanel. */
export const heroMatatu = "absolute inset-x-[4%] bottom-4 h-[90%] w-[92%] @2xl:bottom-[11%] @2xl:h-[76%]";

/** Flat side-on minibus with the route number on its destination board. Decorative. */
export function MatatuArt({ code, className, body = "#fff7ef", trim = "#141416" }: { code?: string | null; className?: string; body?: string; trim?: string }) {
  return (
    <svg viewBox="0 0 560 330" preserveAspectRatio="xMidYMax meet" aria-hidden="true" className={cn("overflow-visible", className)}>
      <ellipse cx="288" cy="304" rx="252" ry="13" fill="#000" opacity=".22" />
      {/* roof rack */}
      <path d="M118 40h250" stroke={trim} strokeWidth="9" strokeLinecap="round" />
      <path d="M150 40v18M242 40v18M334 40v18" stroke={trim} strokeWidth="7" />
      {/* body */}
      <path d="M66 54h352c34 0 56 14 72 44l38 72c6 11 8 22 8 34v56c0 15-10 25-25 25H61c-18 0-31-13-31-31V90c0-21 15-36 36-36Z" fill={body} />
      <path d="M30 188h504c2 6 2 11 2 16v56c0 15-10 25-25 25H61c-18 0-31-13-31-31Z" fill={trim} />
      {/* equalizer livery */}
      <g fill="#ffb020">
        {[18, 34, 52, 30, 62, 44, 24, 54, 36, 60, 28, 46, 20, 38].map((h, i) => (
          <rect key={i} x={168 + i * 13} y={270 - h} width="7" height={h} rx="3.5" />
        ))}
      </g>
      {/* windows */}
      <g fill="#1d2430">
        <rect x="56" y="84" width="76" height="76" rx="13" />
        <rect x="144" y="84" width="76" height="76" rx="13" />
        <rect x="232" y="84" width="76" height="76" rx="13" />
        <path d="M340 97c0-7 6-13 13-13h60c20 0 34 9 43 26l22 41c5 9 0 17-9 17H353c-7 0-13-6-13-13Z" />
      </g>
      <g fill="#fff" opacity=".13">
        <path d="M70 160 104 84h20l-34 76ZM158 160l34-76h20l-34 76ZM246 160l34-76h20l-34 76ZM366 168l38-84h26l-38 84Z" />
      </g>
      {/* passengers */}
      <g fill="#ff9d6b">
        <path d="M74 160c0-15 9-24 20-24s20 9 20 24ZM250 160c0-15 9-24 20-24s20 9 20 24Z" />
        <circle cx="94" cy="121" r="12" />
        <circle cx="270" cy="121" r="12" />
      </g>
      <path d="M82 121a12 12 0 0 1 24 0M258 121a12 12 0 0 1 24 0" fill="none" stroke="#fff" strokeWidth="4" />
      {/* door */}
      <path d="M322 84v186" stroke={trim} strokeWidth="4" opacity=".55" />
      {/* lights */}
      <path d="M512 196h23v26h-17c-9 0-13-7-11-14Z" fill="#ffe08a" />
      <rect x="30" y="198" width="11" height="28" rx="4" fill="#ff5b3a" />
      {/* destination board */}
      {code && (
        <g>
          <rect x="356" y="18" width="124" height="48" rx="12" fill={trim} stroke={body} strokeWidth="5" />
          <text x="418" y="53" textAnchor="middle" fill="#ffb020" fontSize={code.length > 4 ? 24 : 32} fontWeight="800" fontFamily="var(--font-mono), monospace">
            {code.slice(0, 7)}
          </text>
        </g>
      )}
      {/* wheels */}
      {[130, 432].map((x) => (
        <g key={x}>
          <circle cx={x} cy="278" r="42" fill="#0b0b0c" />
          <circle cx={x} cy="278" r="22" fill="#d9d4cc" />
          <circle cx={x} cy="278" r="8" fill="#0b0b0c" />
        </g>
      ))}
    </svg>
  );
}
