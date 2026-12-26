import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { TOOLS } from '../layout/tools';
import { cx } from '../ui/primitives';

export function ToolGrid({ className }: { className?: string }) {
  return (
    <div className={cx('grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4', className)}>
      {TOOLS.map((tool) => (
        <ToolCard key={tool.key} tool={tool} />
      ))}
    </div>
  );
}

export function ToolCard({ tool }: { tool: (typeof TOOLS)[number] }) {
  const { t } = useTranslation();
  const Icon = tool.icon;
  return (
    <motion.div whileHover={{ y: -4 }} whileTap={{ scale: 0.99 }}>
      <Link to={tool.to} className="group flex h-full flex-col rounded-2xl border border-line bg-card p-4 transition-colors sm:p-5 hover:border-electric">
        <div className="flex items-start justify-between">
          <span className={cx('flex size-11 items-center justify-center rounded-xl', tool.tint)}>
            <Icon className="size-6" aria-hidden />
          </span>
          <ArrowUpRight className="hidden size-5 text-muted transition-transform sm:block group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-link" aria-hidden />
        </div>
        <h3 className="mt-3 text-base font-semibold sm:mt-4 sm:text-lg">{t(`nav.${tool.key}`)}</h3>
        <p className="mt-1 hidden text-sm text-muted sm:block">{t(`tools.${tool.key}Desc`)}</p>
      </Link>
    </motion.div>
  );
}
