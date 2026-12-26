/** Restrained motion, all of it switched off for people who ask for less. */
import { motion, useReducedMotion } from 'framer-motion';
import type { PointerEvent, ReactNode } from 'react';

export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const still = useReducedMotion();
  if (still) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}

/** Tells a `.lit` surface where the pointer is, so its edge can light up there. */
export const follow = (e: PointerEvent<HTMLElement>) => {
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--x', `${e.clientX - box.left}px`);
  e.currentTarget.style.setProperty('--y', `${e.clientY - box.top}px`);
};

/** Leans its button a few pixels towards a mouse pointer. */
export function Magnetic({ children }: { children: ReactNode }) {
  const still = useReducedMotion();
  const move = (e: PointerEvent<HTMLSpanElement>) => {
    if (still || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.transform = `translate(${(e.clientX - box.left - box.width / 2) * 0.08}px, ${(e.clientY - box.top - box.height / 2) * 0.18}px)`;
  };
  return (
    <span className="inline-flex transition-transform duration-200 ease-out" onPointerMove={move} onPointerLeave={(e) => (e.currentTarget.style.transform = '')}>
      {children}
    </span>
  );
}
