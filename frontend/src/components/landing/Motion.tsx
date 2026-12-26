import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

/** Fades a block up the first time it is scrolled to. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.1 }} transition={{ duration: 0.35, delay, ease: 'easeOut' }}>
      {children}
    </motion.div>
  );
}
