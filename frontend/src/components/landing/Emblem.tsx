/** The security emblem: a brushed titanium frame around layered glass, stacked in real 3D space. */
import { useReducedMotion } from 'framer-motion';
import type { PointerEvent, ReactNode } from 'react';

const hex = (r: number) => Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 3) * i - Math.PI / 2;
  return `${(200 + r * Math.cos(a)).toFixed(1)},${(200 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');

function Layer({ z, children }: { z: number; children: ReactNode }) {
  return (
    <svg viewBox="0 0 400 400" className="absolute inset-0 size-full overflow-visible" style={{ transform: `translateZ(${z}px)` }}>
      {children}
    </svg>
  );
}

export function Emblem() {
  const still = useReducedMotion();
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (still || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    e.currentTarget.style.setProperty('--tilt', `rotateY(${x * 22}deg) rotateX(${-y * 18}deg)`);
  };
  return (
    <div aria-hidden className="relative mx-auto aspect-square w-full max-w-md [perspective:1100px]" onPointerMove={tilt} onPointerLeave={(e) => e.currentTarget.style.removeProperty('--tilt')}>
      <svg width="0" height="0" className="absolute">
        <defs>
          <linearGradient id="ti" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--ti-1)' }} />
            <stop offset="0.35" style={{ stopColor: 'var(--ti-2)' }} />
            <stop offset="0.55" style={{ stopColor: 'var(--ti-1)' }} />
            <stop offset="0.75" style={{ stopColor: 'var(--ti-3)' }} />
            <stop offset="1" style={{ stopColor: 'var(--ti-2)' }} />
          </linearGradient>
          <linearGradient id="glass" x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--glass-a)' }} />
            <stop offset="1" style={{ stopColor: 'var(--glass-b)' }} />
          </linearGradient>
          <radialGradient id="core">
            <stop offset="0" stopColor="#bae6fd" />
            <stop offset="1" stopColor="#0284c7" />
          </radialGradient>
        </defs>
      </svg>
      <div className="absolute inset-[8%] rounded-full blur-3xl" style={{ background: 'var(--ambient)' }} />
      <div className="size-full transition-transform duration-500 ease-out [transform-style:preserve-3d]" style={{ transform: 'var(--tilt, none)' }}>
        <div className="sway relative size-full">
          <Layer z={-70}>
            <circle cx="200" cy="200" r="178" fill="none" stroke="var(--line)" />
            <circle cx="200" cy="200" r="150" fill="none" stroke="var(--line)" strokeDasharray="2 7" />
          </Layer>
          <Layer z={-34}>
            <path d={`M${hex(160).split(' ').join('L')}ZM${hex(138).split(' ').join('L')}Z`} fill="url(#ti)" fillRule="evenodd" />
            <polygon points={hex(160)} fill="none" stroke="var(--glass-edge)" />
          </Layer>
          <Layer z={8}>
            <polygon points={hex(124)} fill="url(#glass)" stroke="var(--glass-edge)" />
          </Layer>
          <Layer z={46}>
            <polygon points={hex(84)} fill="url(#glass)" stroke="var(--glass-edge)" />
            <path d="M200 116v168M127 158l73 42 73-42" fill="none" stroke="var(--glass-edge)" strokeWidth="0.8" />
          </Layer>
          <Layer z={86}>
            <polygon points={hex(36)} fill="url(#core)" />
            <polygon points={hex(36)} fill="none" stroke="#fff" strokeOpacity="0.5" />
            <path d="m185 200 11 11 20-22" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </Layer>
        </div>
      </div>
    </div>
  );
}
