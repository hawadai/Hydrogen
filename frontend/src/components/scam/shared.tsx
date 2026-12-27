import { animate, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { number } from '../../utils/format';
import { cx } from '../ui/primitives';

export function Section({ id, title, note, actions, children }: { id: string; title: string; note?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 border-t border-line pt-8 sm:pt-10">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-xl font-semibold sm:text-2xl">{title}</h2>
          {note && <p className="mt-0.5 max-w-2xl text-sm text-muted">{note}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

const STATUS_TONE: Record<string, string> = { verified: 'bg-low', under_review: 'bg-moderate', official_advisory: 'bg-electric' };
const RISK_TONE: Record<string, string> = { critical: 'bg-high', high: 'bg-high', medium: 'bg-moderate', low: 'bg-low' };
export const Dot = ({ tone = 'bg-unknown' }: { tone?: string }) => <span aria-hidden className={cx('block size-2 shrink-0 rounded-full', tone)} />;
const pill = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-raised px-2 py-0.5 text-xs font-medium';

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return (
    <span className={pill}>
      <Dot tone={STATUS_TONE[status]} />
      {t(`scam.statuses.${status}`)}
    </span>
  );
}

/** Risk is shown apart from verification: a warning can be verified and low risk, or unconfirmed and serious. */
export function RiskBadge({ risk }: { risk: string }) {
  const { t } = useTranslation();
  return (
    <span className={pill}>
      <Dot tone={RISK_TONE[risk]} />
      {t('scam.warnings.risk')}: {t(`scam.risks.${risk}`)}
    </span>
  );
}

/** Shows the real value at once, and counts to a new one only when it changes while the page is open. */
export function CountUp({ value, format = number }: { value: number; format?: (n: number) => string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduce || from.current === value) {
      from.current = value;
      setShown(value);
      return;
    }
    const controls = animate(from.current, value, { duration: 0.5, ease: 'easeOut', onUpdate: (v) => setShown(Math.round(v)) });
    from.current = value;
    return () => controls.stop();
  }, [value, reduce]);
  return (
    <>
      <span aria-hidden className="tabular-nums">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

export function Chip({ active, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cx('min-h-10 cursor-pointer rounded-full border px-3 text-sm font-medium transition-[color,background-color,border-color,scale] duration-150 ease-out active:scale-[0.97] active:opacity-100 motion-reduce:active:scale-100', active ? 'border-electric bg-electric/15 text-fg' : 'border-line text-muted hover:text-fg', className)}
      {...props}
    />
  );
}
