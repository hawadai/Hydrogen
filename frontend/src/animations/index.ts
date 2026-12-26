import type { Variants } from 'framer-motion';

/** MotionConfig reducedMotion="user" drops the transforms for people who ask for less motion. */
export const reveal: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
};

export const stagger: Variants = { show: { transition: { staggerChildren: 0.06 } } };
