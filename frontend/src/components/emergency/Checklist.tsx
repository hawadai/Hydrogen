import { useTranslation } from 'react-i18next';
import { cx } from '../ui/primitives';

export function Checklist({ steps, done, onToggle }: { steps: string[]; done: Set<number>; onToggle: (i: number) => void }) {
  const { t } = useTranslation();
  return (
    <div>
      <p className="mb-2 text-sm font-medium" aria-live="polite">
        {t('emergency.progress', { done: done.size, total: steps.length })}
      </p>
      <progress className="mb-4 h-2 w-full accent-[var(--low)]" max={steps.length} value={done.size} />
      <ol className="space-y-2">
        {steps.map((step, i) => (
          <li key={step}>
            <label className={cx('flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3.5', done.has(i) ? 'border-low/50 bg-low/10' : 'border-line bg-surface')}>
              <input type="checkbox" checked={done.has(i)} onChange={() => onToggle(i)} className="mt-1 size-5 shrink-0 accent-[var(--low)]" />
              <span>
                <span className="mr-1.5 font-semibold">{i + 1}.</span>
                {step}
              </span>
            </label>
          </li>
        ))}
      </ol>
    </div>
  );
}
