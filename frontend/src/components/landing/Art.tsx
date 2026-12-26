/** One drawing per solution, made from the same few lines. */
const line = { fill: 'none', stroke: 'var(--line)', strokeWidth: 1 } as const;
const ink = { fill: 'none', stroke: 'var(--accent)', strokeWidth: 1.5, strokeLinecap: 'round' } as const;

function Frame({ children }: { children: React.ReactNode }) {
  return <svg viewBox="0 0 320 150" aria-hidden className="h-24 w-full sm:h-36">{children}</svg>;
}

/** A message being read line by line. */
export const DetectArt = () => (
  <Frame>
    <rect x="30" y="14" width="260" height="122" rx="8" {...line} />
    <path d="M30 38h260" {...line} />
    {[58, 76, 94, 112].map((y, i) => <path key={y} d={`M48 ${y}h${[170, 120, 196, 90][i]}`} {...line} strokeWidth={5} strokeLinecap="round" />)}
    <rect x="40" y="68" width="152" height="16" rx="4" {...ink} />
    <circle cx="232" cy="92" r="26" {...ink} />
    <path d="m251 111 20 20" {...ink} />
  </Frame>
);

/** An identity at the centre of the places it may have leaked to. */
export const IdentityArt = () => (
  <Frame>
    {[24, 46, 68].map((r) => <circle key={r} cx="160" cy="75" r={r} {...line} />)}
    <path d="M160 75 205 27M160 75 98 104M160 75 214 101" {...line} />
    <circle cx="160" cy="75" r="9" fill="var(--accent)" />
    <circle cx="205" cy="27" r="5" {...ink} />
    <circle cx="98" cy="104" r="5" {...ink} />
    <circle cx="214" cy="101" r="5" fill="var(--high)" />
  </Frame>
);

/** Records being taken off a list, one by one. */
export const CleanupArt = () => (
  <Frame>
    {[0, 1, 2].map((i) => (
      <g key={i} transform={`translate(${56 + i * 14} ${22 + i * 36})`} opacity={1 - i * 0.22}>
        <rect width="180" height="28" rx="6" {...line} />
        <circle cx="16" cy="14" r="5" {...line} />
        <path d="M32 14h80" {...line} strokeWidth={4} strokeLinecap="round" />
        <path d="m154 9 10 10m0-10-10 10" {...ink} />
      </g>
    ))}
  </Frame>
);

/** Coverage rising and falling over time. */
export const NewsArt = () => (
  <Frame>
    <path d="M24 122h272M24 88h272M24 54h272M24 20h272" {...line} />
    <path d="M24 108 62 100 100 112 138 78 176 86 214 52 252 66 296 28" {...ink} />
    {[[138, 78], [214, 52], [296, 28]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4" fill="var(--accent)" />)}
  </Frame>
);
