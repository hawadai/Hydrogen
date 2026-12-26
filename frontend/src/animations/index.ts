import type { Variants } from 'framer-motion';

/** The strong ease-out from index.css, for the few things framer-motion moves. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/** MotionConfig reducedMotion="user" drops the transforms for people who ask for less motion. */
export const reveal: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.25, ease: EASE_OUT } },
};

export const stagger: Variants = { show: { transition: { staggerChildren: 0.05 } } };
