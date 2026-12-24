import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";
import { businessKind, workspaceName, type BusinessKind } from "@/modules/tenancy/business-kind";
import css from "./business-preloader.module.css";

/**
 * The wait before a workspace opens, drawn for the kind of business it is.
 *
 * No client hooks and no animation library: it renders in loading.tsx on the
 * server and is on screen before any script has run.
 */

const after = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` });

function gear(cx: number, cy: number, radius: number, teeth: number, tooth: number) {
  const points = Array.from({ length: teeth * 4 }, (_, index) => {
    const step = index % 4;
    const angle = ((Math.floor(index / 4) + [0, 0.22, 0.5, 0.72][step]) / teeth) * Math.PI * 2;
    const reach = step === 1 || step === 2 ? radius + tooth : radius;
    return `${(cx + Math.cos(angle) * reach).toFixed(2)},${(cy + Math.sin(angle) * reach).toFixed(2)}`;
  });
  return points.join(" ");
}

const SCENES: Record<BusinessKind, ReactNode> = {
  // A cloche lifts off a hot plate.
  dining: (
    <>
      {[92, 120, 148].map((x, i) => (
        <path key={x} className={css.steam} style={after(i * 0.16)} d={`M${x} 118c-9-11 9-17 0-29s9-17 0-28`} fill="none" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" />
      ))}
      <path d="M72 142c4-20 24-30 48-30s44 10 48 30z" fill="var(--b)" />
      <g className={css.lift}>
        <path d="M50 142a70 66 0 0 1 140 0z" fill="var(--a)" />
        <path d="M70 128a52 48 0 0 1 30-37" fill="none" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" opacity=".7" />
        <circle cx="120" cy="69" r="8" fill="var(--a)" />
      </g>
      <rect x="32" y="144" width="176" height="11" rx="5.5" fill="var(--ink)" />
    </>
  ),
  // Sound levels on a club wall.
  night: (
    <>
      {[0.9, 0.55, 1, 0.7, 0.85, 0.5, 0.95].map((height, i) => (
        <rect key={i} className={css.bar} style={{ animationDelay: `${-i * 0.37}s`, animationDuration: `${0.55 + ((i * 3) % 4) * 0.14}s` }} x={32 + i * 26} y={168 - 130 * height} width="18" height={130 * height} rx="4" fill={i % 2 ? "var(--b)" : "var(--a)"} />
      ))}
    </>
  ),
  // Windows light up as guests arrive.
  stay: (
    <>
      <rect x="66" y="26" width="108" height="144" rx="4" fill="var(--b)" />
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} className={css.blink} style={after(-((i * 1.7) % 3.2))} x={80 + (i % 3) * 30} y={40 + Math.floor(i / 3) * 25} width="20" height="15" rx="2" fill="var(--a)" />
      ))}
      <path d="M106 170v-18a14 14 0 0 1 28 0v18z" fill="var(--a)" />
      <rect x="36" y="168" width="168" height="7" rx="3.5" fill="var(--ink)" />
    </>
  ),
  // A bottle comes down the line and fills.
  water: (
    <>
      <path d="M104 14h32v18h-10v8h-12v-8h-10z" fill="var(--ink)" />
      <circle className={css.drip} cx="120" cy="42" r="4" fill="var(--a)" />
      <g className={css.belt}>
        <path d="M108 54h24v14c0 9 18 12 18 30v58a10 10 0 0 1-10 10h-40a10 10 0 0 1-10-10V98c0-18 18-21 18-30z" fill="#fff" />
        <path className={css.fill} d="M95 96h50v59a6 6 0 0 1-6 6h-38a6 6 0 0 1-6-6z" fill="var(--a)" />
        <rect x="90" y="110" width="60" height="26" fill="var(--b)" />
        <path d="M108 54h24v14c0 9 18 12 18 30v58a10 10 0 0 1-10 10h-40a10 10 0 0 1-10-10V98c0-18 18-21 18-30z" fill="none" stroke="var(--ink)" strokeWidth="4" />
      </g>
      <rect x="6" y="169" width="228" height="9" rx="4.5" fill="var(--ink)" />
      {[30, 75, 120, 165, 210].map((x) => <circle key={x} cx={x} cy="187" r="6" fill="var(--ink)" />)}
    </>
  ),
  // Lines of code being written.
  software: (
    <>
      <rect x="24" y="28" width="192" height="138" rx="10" fill="var(--b)" />
      {[44, 44, 60, 60, 44].map((x, i) => (
        <g key={i}>
          <rect className={css.type} style={after(i * 0.36)} x={x} y={50 + i * 21} width={[52, 76, 40, 92, 30][i]} height="9" rx="4.5" fill="var(--a)" />
          <rect className={css.type} style={after(i * 0.36 + 0.18)} x={x + [60, 84, 48, 100, 38][i]} y={50 + i * 21} width={[60, 34, 62, 24, 20][i]} height="9" rx="4.5" fill="var(--ink)" />
        </g>
      ))}
    </>
  ),
  // Crates stacked for shipment.
  trade: (
    <>
      {[[46, 118, 0], [122, 118, 0.25], [84, 66, 0.5], [84, 14, 0.75]].map(([x, y, delay], i) => (
        <g key={i} className={css.drop} style={after(delay)}>
          <rect x={x} y={y} width="72" height="50" rx="3" fill={i % 2 ? "var(--b)" : "var(--a)"} />
          <path d={`M${x + 29} ${y}h14v20l-7-5-7 5z`} fill="var(--ink)" />
        </g>
      ))}
      <path d="M28 172h184M52 172v12M120 172v12M188 172v12" stroke="var(--ink)" strokeWidth="8" strokeLinecap="round" />
    </>
  ),
  // Lessons ticked off one by one.
  learning: (
    <>
      <rect x="44" y="20" width="152" height="156" rx="12" fill="#fff" />
      <path d="M44 32a12 12 0 0 1 12-12h128a12 12 0 0 1 12 12v20H44z" fill="var(--a)" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle cx="70" cy={80 + i * 34} r="12" fill="var(--b)" />
          <path className={css.tick} style={after(i * 0.5)} d={`M64 ${80 + i * 34}l5 5 9-10`} fill="none" stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="94" y={75 + i * 34} width={[78, 58, 70][i]} height="10" rx="5" fill="var(--b)" />
        </g>
      ))}
    </>
  ),
  // The barrier lifts and the car drives in.
  parking: (
    <>
      <svg x="0" y="0" width="240" height="200" viewBox="0 0 240 200" style={{ overflow: "hidden" }}>
        <g className={css.car}>
          <path d="M20 146v-14c0-6 4-9 10-10l12-20c3-5 7-7 13-7h34c6 0 10 2 14 7l13 19 12 3c6 2 9 6 9 12v10z" fill="var(--ink)" />
          <path d="M49 120l8-13c1-2 3-3 5-3h11v16zM81 104h8c3 0 5 1 7 4l8 12H81z" fill="var(--b)" />
          <circle cx="49" cy="147" r="12" fill="var(--b)" stroke="var(--ink)" strokeWidth="5" />
          <circle cx="111" cy="147" r="12" fill="var(--b)" stroke="var(--ink)" strokeWidth="5" />
        </g>
      </svg>
      <g className={css.arm}>
        <rect x="62" y="112" width="120" height="11" rx="5.5" fill="var(--a)" />
        {[82, 110, 138].map((x) => <path key={x} d={`M${x} 112h10l-6 11h-10z`} fill="var(--ground)" />)}
      </g>
      <rect x="168" y="102" width="24" height="60" rx="4" fill="var(--a)" />
      <rect x="10" y="161" width="220" height="6" rx="3" fill="var(--b)" />
    </>
  ),
  // A truck on a moving road.
  logistics: (
    <>
      <g className={css.bounce}>
        <rect x="26" y="56" width="118" height="84" rx="6" fill="var(--a)" />
        <path d="M150 82h34c5 0 8 2 11 6l17 24c2 3 3 5 3 9v19h-65z" fill="var(--ink)" />
        <path d="M162 94h20c2 0 4 1 5 3l11 17h-36z" fill="var(--b)" />
      </g>
      {[62, 182].map((x) => (
        <g key={x} className={css.wheel}>
          <circle cx={x} cy="146" r="17" fill="var(--ground)" stroke="var(--ink)" strokeWidth="7" />
          <path d={`M${x - 8} 146h16`} stroke="var(--ink)" strokeWidth="4" />
        </g>
      ))}
      <svg x="0" y="166" width="240" height="10" viewBox="0 0 240 10" style={{ overflow: "hidden" }}>
        <g className={css.road}>
          {Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 40} y="2" width="24" height="6" rx="3" fill="var(--b)" />)}
        </g>
      </svg>
    </>
  ),
  // A receipt prints at the till.
  retail: (
    <>
      <svg x="60" y="74" width="120" height="116" viewBox="0 0 120 116" style={{ overflow: "hidden" }}>
        <g className={css.receipt}>
          <path d="M14 0h92v100l-11.5-9-11.5 9-11.5-9-11.5 9-11.5-9-11.5 9-11.5-9L14 100z" fill="#fff" />
          {[16, 32, 48].map((y, i) => (
            <g key={y}>
              <rect x="26" y={y} width={[38, 30, 44][i]} height="7" rx="3.5" fill="var(--b)" />
              <rect x="80" y={y} width="14" height="7" rx="3.5" fill="var(--b)" />
            </g>
          ))}
          <rect x="26" y="66" width="68" height="10" rx="5" fill="var(--a)" />
        </g>
      </svg>
      <rect x="40" y="26" width="160" height="50" rx="10" fill="var(--a)" />
      <rect x="58" y="40" width="66" height="22" rx="4" fill="var(--ink)" />
      {[142, 162, 182].map((x) => <circle key={x} cx={x} cy="51" r="6" fill="#fff" />)}
    </>
  ),
  // Two gears in mesh.
  factory: (
    <>
      <g className={css.gear}>
        <polygon points={gear(90, 112, 46, 12, 11)} fill="var(--a)" />
        <circle cx="90" cy="112" r="17" fill="var(--ground)" />
      </g>
      <g className={css.back} style={{ animationDuration: "3.333s" }}>
        <polygon points={gear(171, 68, 29, 8, 11)} fill="var(--b)" />
        <circle cx="171" cy="68" r="11" fill="var(--ground)" />
      </g>
    </>
  ),
  // A steady heartbeat.
  health: (
    <>
      <path className={css.heart} d="M120 166C76 134 44 108 44 74c0-24 18-40 40-40 15 0 28 8 36 21 8-13 21-21 36-21 22 0 40 16 40 40 0 34-32 60-76 92z" fill="var(--b)" />
      <path className={css.pulse} d="M10 104h66l12-26 20 58 20-76 16 44h86" fill="none" stroke="var(--a)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // A seedling comes up.
  farm: (
    <>
      <rect className={css.grow} x="116" y="56" width="8" height="98" rx="4" fill="var(--a)" />
      <path className={css.leaf} style={after(0.4)} d="M122 112c4-34 28-46 62-44-2 32-26 50-62 44z" fill="var(--a)" />
      <path className={css.leafLeft} style={after(0.65)} d="M118 84c-3-28-24-39-54-38 2 27 23 43 54 38z" fill="var(--a)" />
      <path d="M44 172c6-20 38-28 76-28s70 8 76 28z" fill="var(--b)" />
    </>
  ),
  // Blocks fall into place.
  office: (
    <>
      {[[54, 122, 82, 0], [142, 122, 44, 0.18], [54, 76, 44, 0.36], [104, 76, 82, 0.54], [54, 30, 82, 0.72], [142, 30, 44, 0.9]].map(([x, y, width, delay], i) => (
        <rect key={i} className={css.drop} style={after(delay)} x={x} y={y} width={width} height="40" rx="5" fill={i % 3 === 1 ? "var(--b)" : "var(--a)"} />
      ))}
      <rect x="36" y="168" width="168" height="7" rx="3.5" fill="var(--ink)" />
    </>
  ),
};

/** Sets the colors of a kind of business on an element: --ground, --ink, --a and --b. */
export const businessPalette = (kind: BusinessKind) => css[kind];

export function BusinessScene({ kind, still = false, className }: { kind: BusinessKind; still?: boolean; className?: string }) {
  return (
    <svg className={cn(css.scene, still && css.still, className)} viewBox="0 0 240 200" aria-hidden="true">
      {SCENES[kind]}
    </svg>
  );
}

export function BusinessPreloader({
  businessType,
  name,
  slug,
}: {
  businessType?: string | null;
  name?: string | null;
  slug?: string | null;
}) {
  const kind = businessKind(businessType);
  const title = workspaceName(name, slug);

  return (
    <div className={`${css.screen} ${css[kind]}`} role="status" aria-live="polite" data-business-kind={kind}>
      <BusinessScene kind={kind} className={css.full} />
      {title ? <p className={css.name}>{title}</p> : null}
      <span className="sr-only">Loading</span>
    </div>
  );
}
