import * as React from "react";

import type { Look } from "@/lib/social/character";
import { cn } from "@/lib/utils";

/** Body, its shade, and the backdrop it stands on. */
export const TONES: Record<Look["color"], { body: string; shade: string; back: string; deep: string }> = {
  ember: { body: "#ff6b3d", shade: "#d9431a", back: "#ffd2b8", deep: "#8f2a10" },
  mango: { body: "#ffb52e", shade: "#e08a00", back: "#fff0b8", deep: "#8a5200" },
  lime: { body: "#a4d62f", shade: "#74a40f", back: "#e9f9b6", deep: "#41600a" },
  mint: { body: "#36c98d", shade: "#149663", back: "#c6f5df", deep: "#0b5a3c" },
  sky: { body: "#4cb4f5", shade: "#1e85cc", back: "#cfecff", deep: "#114e7c" },
  indigo: { body: "#6f78f2", shade: "#444dcc", back: "#d9dcff", deep: "#282e86" },
  grape: { body: "#b06bea", shade: "#8440c0", back: "#eed9ff", deep: "#4d2178" },
  rose: { body: "#f76a95", shade: "#cf3b6b", back: "#ffd6e2", deep: "#7f1c3e" },
};

const INK = "#1b1420";

const HEADS: Record<Look["shape"], React.ReactNode> = {
  round: <path d="M100 42c36 0 58 24 58 58s-22 56-58 56-58-22-58-56 22-58 58-58Z" />,
  square: <rect x="44" y="44" width="112" height="110" rx="26" />,
  puff: <path d="M100 38c13 0 21 5 26 13 15 0 27 10 28 25 11 7 14 23 7 35 2 16-9 28-24 30-8 11-22 16-37 16s-29-5-37-16c-15-2-26-14-24-30-7-12-4-28 7-35 1-15 13-25 28-25 5-8 13-13 26-13Z" />,
  drop: <path d="M104 30c4 14 52 40 52 78 0 31-24 48-56 48s-56-17-56-48c0-32 48-50 60-78Z" />,
  cat: <path d="M52 42c-1-7 6-11 12-7l21 13c10-2 20-2 30 0l21-13c6-4 13 0 12 7l-3 30c9 9 13 20 13 32 0 32-24 52-58 52s-58-20-58-52c0-12 4-23 13-32Z" />,
  horns: <path d="M46 62C34 52 32 38 38 28c6 12 16 17 28 17 10-4 22-5 34-5s24 1 34 5c12 0 22-5 28-17 6 10 4 24-8 34 3 11 4 24 4 38 0 36-24 56-58 56s-58-20-58-56c0-14 1-27 4-38Z" />,
  star: <path d="M100 30c6 0 9 5 12 11l12 23 26 4c13 2 17 15 8 24l-18 19 4 25c2 14-9 22-21 16l-23-11-23 11c-12 6-23-2-21-16l4-25-18-19c-9-9-5-22 8-24l26-4 12-23c3-6 6-11 12-11Z" />,
  tape: <rect x="34" y="52" width="132" height="98" rx="16" />,
};

/** Where hats sit and how wide, for each head. */
const TOP: Record<Look["shape"], number> = { round: 0, square: 2, puff: -2, drop: 14, cat: 5, horns: 0, star: 12, tape: 9 };

function Eyes({ kind }: { kind: Look["eyes"] }) {
  const pair = (draw: (x: number) => React.ReactNode) => <>{draw(78)}{draw(122)}</>;
  switch (kind) {
    case "sleepy":
      return pair((x) => <g key={x}><circle cx={x} cy="98" r="11" fill="#fff" /><circle cx={x} cy="101" r="6" fill={INK} /><path d={`M${x - 13} 97a13 13 0 0 1 26 0Z`} fill="rgb(0 0 0 / .32)" /><path d={`M${x - 13} 97h26`} stroke={INK} strokeWidth="4" strokeLinecap="round" /></g>);
    case "shades":
      return <g><path d="M56 88h88" stroke={INK} strokeWidth="6" strokeLinecap="round" /><path d="M58 88h36v9a17 17 0 0 1-36 0ZM106 88h36v9a17 17 0 0 1-36 0Z" fill={INK} /><path d="M65 93l9 12M113 93l9 12" stroke="#fff" strokeOpacity=".55" strokeWidth="4" strokeLinecap="round" /></g>;
    case "happy":
      return pair((x) => <path key={x} d={`M${x - 11} 102c3-13 19-13 22 0`} fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />);
    case "stars":
      return pair((x) => <path key={x} transform={`translate(${x} 98)`} d="M0-15l4.5 9.700 10.500 1.300-7.800 7.200 2 10.600L0 8.600l-9.200 5.200 2-10.600L-15-4l10.500-1.300Z" fill="#fff" stroke={INK} strokeWidth="3" strokeLinejoin="round" />);
    case "wink":
      return <g><circle cx="78" cy="98" r="11.500" fill="#fff" /><circle cx="80" cy="99" r="7" fill={INK} /><circle cx="82.500" cy="96" r="2.400" fill="#fff" /><path d="M111 99c5-6 17-6 22 0" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" /></g>;
    default:
      return pair((x) => <g key={x}><circle cx={x} cy="98" r="11.500" fill="#fff" /><circle cx={x + 1} cy="99" r="7" fill={INK} /><circle cx={x + 3.500} cy="96" r="2.400" fill="#fff" /></g>);
  }
}

function Mouth({ kind }: { kind: Look["mouth"] }) {
  switch (kind) {
    case "grin":
      return <g><path d="M78 120h44c0 15-9 23-22 23s-22-8-22-23Z" fill={INK} /><path d="M82 120h36v5H82Z" fill="#fff" /><path d="M89 139c3-7 19-7 22 0-3 3-7 4-11 4s-8-1-11-4Z" fill="#ff7b8a" /></g>;
    case "sing":
      return <g><ellipse cx="100" cy="130" rx="11" ry="13" fill={INK} /><path d="M92 137c3-6 13-6 16 0-2 4-5 6-8 6s-6-2-8-6Z" fill="#ff7b8a" /></g>;
    case "cool":
      return <path d="M84 128c10 6 24 4 32-6" fill="none" stroke={INK} strokeWidth="5.500" strokeLinecap="round" />;
    case "tongue":
      return <g><path d="M80 121c12 9 28 9 40 0" fill="none" stroke={INK} strokeWidth="5.500" strokeLinecap="round" /><path d="M102 128h15v9a7.500 7.500 0 0 1-15 0Z" fill="#ff7b8a" stroke={INK} strokeWidth="3.500" /></g>;
    default:
      return <path d="M81 121c9 13 29 13 38 0" fill="none" stroke={INK} strokeWidth="5.500" strokeLinecap="round" />;
  }
}

function Hat({ kind, tone }: { kind: Look["hat"]; tone: (typeof TONES)[Look["color"]] }) {
  switch (kind) {
    case "headphones":
      return <g><path d="M42 96C38 54 64 30 100 30s62 24 58 66" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" /><rect x="28" y="82" width="23" height="40" rx="11.500" fill={tone.deep} /><rect x="149" y="82" width="23" height="40" rx="11.500" fill={tone.deep} /><rect x="33" y="90" width="5" height="22" rx="2.500" fill="#fff" fillOpacity=".45" /><rect x="162" y="90" width="5" height="22" rx="2.500" fill="#fff" fillOpacity=".45" /></g>;
    case "cap":
      return <g><path d="M48 72c0-27 22-44 52-44s52 17 52 44Z" fill="#e23b2e" /><path d="M100 28c-12 8-18 24-18 44h36c0-20-6-36-18-44Z" fill="#fff" fillOpacity=".22" /><path d="M46 69h86c26 0 46 4 50 13 1 3-1 5-4 5-34-6-90-7-129-5-5 0-7-13-3-13Z" fill="#b4241a" /><circle cx="100" cy="28" r="5" fill="#b4241a" /></g>;
    case "beanie":
      return <g><path d="M47 70c0-29 23-45 53-45s53 16 53 45Z" fill={tone.deep} /><path d="M72 31c-5 10-7 23-7 37M100 25v43M128 31c5 10 7 23 7 37" stroke="#fff" strokeOpacity=".18" strokeWidth="5" strokeLinecap="round" /><rect x="42" y="62" width="116" height="20" rx="10" fill={tone.shade} /></g>;
    case "bucket":
      return <g><path d="M64 34c2-6 7-9 14-9h44c7 0 12 3 14 9l11 36H53Z" fill="#fff8e8" /><path d="M56 60h88l4 13H52Z" fill="#e0d1ae" /><path d="M52 68h96c14 4 23 11 25 19 1 4-3 6-7 5-40-9-92-9-132 0-4 1-8-1-7-5 2-8 11-15 25-19Z" fill="#f6e9c9" /><circle cx="100" cy="46" r="8" fill={tone.body} /></g>;
    case "cowboy":
      return <g><path d="M60 70c0-30 6-46 20-46 9 0 12 6 20 6s11-6 20-6c14 0 20 16 20 46Z" fill="#9a5b2b" /><path d="M59 60h82l1 13H58Z" fill="#5f3415" /><path d="M14 60c12 8 24 10 42 9h88c18 1 30-1 42-9 4-3 7 0 5 4-10 18-42 26-91 26S19 82 9 64c-2-4 1-7 5-4Z" fill="#b87038" /></g>;
    case "kofia":
      return <g><path d="M56 70V42c0-10 20-16 44-16s44 6 44 16v28c-14 5-29 7-44 7s-30-2-44-7Z" fill="#fff" /><path d="M56 56c28 8 60 8 88 0" stroke="#d6a021" strokeWidth="4" fill="none" /><path d="M62 47l8 6 8-4 8 6 8-5 6 6 6-6 8 5 8-6 8 4 8-6" stroke="#1f8a5b" strokeWidth="3.500" fill="none" strokeLinejoin="round" strokeLinecap="round" /><path d="M56 66c28 8 60 8 88 0" stroke="#1f8a5b" strokeWidth="4" fill="none" /></g>;
    case "tam":
      return <g><path d="M40 66c-8-24 20-44 60-44s68 20 60 44c-18 9-38 13-60 13s-42-4-60-13Z" fill="#1d9a50" /><path d="M44 50c14-9 33-14 56-14s42 5 56 14c3 5 4 10 3 15-16-7-36-11-59-11s-43 4-59 11c-1-5 0-10 3-15Z" fill="#f4c020" /><path d="M41 62c16-7 36-11 59-11s43 4 59 11c0 2 0 5 1 7-18 8-38 12-60 12s-42-4-60-12c1-2 1-5 1-7Z" fill="#d6311f" /></g>;
    case "halo":
      return <ellipse cx="100" cy="24" rx="36" ry="9" fill="none" stroke="#ffd84a" strokeWidth="7" />;
    case "crown":
      return <g><path d="M56 70l-8-41 26 17 26-26 26 26 26-17-8 41Z" fill="#ffc933" stroke="#d99a00" strokeWidth="4" strokeLinejoin="round" /><circle cx="48" cy="28" r="6" fill="#ff5a7a" /><circle cx="100" cy="19" r="6.500" fill="#4cb4f5" /><circle cx="152" cy="28" r="6" fill="#ff5a7a" /><path d="M62 62h76" stroke="#d99a00" strokeWidth="5" strokeLinecap="round" /></g>;
    default:
      return null;
  }
}

function Extra({ kind, tone }: { kind: Look["extra"]; tone: (typeof TONES)[Look["color"]] }) {
  switch (kind) {
    case "chain":
      return <g><path d="M68 162c6 18 18 25 32 25s26-7 32-25" fill="none" stroke="#ffc933" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 9" /><circle cx="100" cy="188" r="9" fill="#ffc933" stroke="#d99a00" strokeWidth="3" /></g>;
    case "mic":
      return <g transform="rotate(-28 146 158)"><rect x="140" y="152" width="13" height="46" rx="6" fill={INK} /><circle cx="146.500" cy="143" r="15" fill="#c9ced6" /><path d="M134 139h25M134 147h25M141 130v26M152 130v26" stroke="#7d8592" strokeWidth="2.500" /><rect x="135" y="155" width="23" height="7" rx="3.500" fill="#7d8592" /></g>;
    case "bow":
      return <g fill={tone.deep}><path d="M100 168l-25-13c-4-2-7 0-7 4v20c0 4 3 6 7 4ZM100 168l25-13c4-2 7 0 7 4v20c0 4-3 6-7 4Z" /><circle cx="100" cy="169" r="8" fill={tone.back} /></g>;
    case "scarf":
      return <g><path d="M52 156c28 16 68 16 96 0l5 14c-30 19-76 19-106 0Z" fill="#d6311f" /><path d="M118 172l24-7 4 32h-22Z" fill="#b4241a" /><path d="M60 161l-3 13M84 169l-1 12M108 169l1 12" stroke="#fff" strokeOpacity=".5" strokeWidth="4" /></g>;
    case "sparks":
      return <g fill="#fff">{([[24, 52, 1], [176, 40, 1.300], [180, 128, 0.900], [20, 132, 1.200]] as const).map(([x, y, s]) => <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-11c1.500 7 4 9.500 11 11-7 1.500-9.500 4-11 11-1.500-7-4-9.500-11-11 7-1.500 9.500-4 11-11Z" />)}</g>;
    default:
      return null;
  }
}

/** A music character. Square art: give it a size and, if wanted, round it. */
export function CharacterArt({ look, label, dancing, backdrop = true, className }: { look: Look; label?: string; dancing?: boolean; backdrop?: boolean; className?: string }) {
  const tone = TONES[look.color];
  return (
    <svg viewBox="0 0 200 200" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={cn("block shrink-0 overflow-hidden", className)}>
      {backdrop && <><rect width="200" height="200" fill={tone.back} /><circle cx="100" cy="112" r="84" fill={tone.body} fillOpacity=".24" /></>}
      <g className={dancing ? "animate-groove" : undefined} style={{ transformOrigin: "100px 200px" }}>
        <path d="M44 214c0-34 24-54 56-54s56 20 56 54Z" fill={tone.shade} />
        <path d="M70 168c8 12 52 12 60 0l4 6c-12 16-56 16-68 0Z" fill={tone.deep} fillOpacity=".35" />
        {look.hat === "halo" && <g transform={`translate(0 ${TOP[look.shape] / 2 - 2})`}><Hat kind="halo" tone={tone} /></g>}
        <g fill={tone.body}>{HEADS[look.shape]}</g>
        {look.shape === "tape" && <g><rect x="48" y="62" width="104" height="58" rx="10" fill="#fff" fillOpacity=".9" /><path d="M70 150l8-16h44l8 16Z" fill={tone.shade} /></g>}
        {look.shape === "cat" && <path d="M60 48l-3 20 17-10ZM140 48l3 20-17-10Z" fill={tone.shade} />}
        {look.shape === "square" && <rect x="52" y="52" width="96" height="94" rx="20" fill="#fff" fillOpacity=".14" />}
        <ellipse cx="76" cy="62" rx="15" ry="7" fill="#fff" fillOpacity=".28" transform="rotate(-24 76 62)" />
        <g transform={look.shape === "star" ? "translate(12 10) scale(.88)" : look.shape === "tape" ? "translate(8 2) scale(.92)" : undefined}>
          <circle cx="60" cy="118" r="8" fill={tone.shade} fillOpacity=".55" /><circle cx="140" cy="118" r="8" fill={tone.shade} fillOpacity=".55" />
          <Eyes kind={look.eyes} />
          <Mouth kind={look.mouth} />
        </g>
        {look.hat !== "halo" && <g transform={`translate(0 ${look.hat === "headphones" ? TOP[look.shape] / 2 : TOP[look.shape]})`}><Hat kind={look.hat} tone={tone} /></g>}
        {look.extra !== "sparks" && <Extra kind={look.extra} tone={tone} />}
      </g>
      {look.extra === "sparks" && <Extra kind="sparks" tone={tone} />}
    </svg>
  );
}
