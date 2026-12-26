import { motion } from 'framer-motion';
import { CircleHelp, Copy, Flag, Lightbulb, RotateCcw, ShieldAlert, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { reveal, stagger } from '../../animations';
import { useApp } from '../../context/AppContext';
import type { Indicator, RiskLevel, ScanResult } from '../../types/api';
import { Button, cx } from '../ui/primitives';

const LEVELS = {
  low: { icon: ShieldCheck, text: 'text-low', chip: 'bg-low/15 text-low border-low/40' },
  moderate: { icon: TriangleAlert, text: 'text-moderate', chip: 'bg-moderate/15 text-moderate border-moderate/40' },
  high: { icon: ShieldAlert, text: 'text-high', chip: 'bg-high/15 text-high border-high/40' },
  unknown: { icon: CircleHelp, text: 'text-unknown', chip: 'bg-unknown/15 text-unknown border-unknown/40' },
} satisfies Record<RiskLevel, unknown>;

export function RiskBadge({ level }: { level: RiskLevel }) {
  const { t } = useTranslation();
  const { icon: Icon, chip } = LEVELS[level];
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold', chip)}>
      <Icon className="size-4" aria-hidden />
      {t(`risk.${level}`)}
    </span>
  );
}

export function RiskMeter({ score, level }: { score: number | null; level: RiskLevel }) {
  const { t } = useTranslation();
  const { icon: Icon, text } = LEVELS[level];
  const radius = 52;
  const length = 2 * Math.PI * radius;
  const fraction = score === null ? (level === 'unknown' ? 0 : level === 'low' ? 0.15 : 0.5) : score / 100;
  return (
    <div className={cx('relative size-36 shrink-0', text)} role="img" aria-label={`${t(`risk.${level}`)}${score === null ? '' : `, ${t('risk.score')} ${score} ${t('risk.outOf')}`}`}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="var(--line)" strokeWidth="9" />
        <motion.circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeDasharray={length} initial={{ strokeDashoffset: length }} animate={{ strokeDashoffset: length * (1 - Math.max(fraction, 0.001)) }} transition={{ duration: 0.8, ease: 'easeOut' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {score === null ? <Icon className="size-10" aria-hidden /> : <span className="font-mono text-4xl font-bold">{score}</span>}
        {score !== null && <span className="text-xs text-muted">{t('risk.outOf')}</span>}
      </div>
    </div>
  );
}

export function WarningIndicator({ item }: { item: Indicator }) {
  const { t } = useTranslation();
  const tone = { high: 'text-high', moderate: 'text-moderate', low: 'text-link', info: 'text-muted' }[item.severity];
  const label = { high: t('risk.sevHigh'), moderate: t('risk.sevModerate'), low: t('risk.sevLow'), info: t('risk.info') }[item.severity];
  return (
    <motion.li variants={reveal} className="rounded-xl border border-line bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="font-semibold">{item.title}</p>
        <span className={cx('text-xs font-semibold', tone)}>{label}</span>
      </div>
      <p className="mt-1 text-sm text-muted">{item.description}</p>
      {item.evidence && (
        <p className="mt-2 break-all rounded-lg bg-raised px-2.5 py-1.5 font-mono text-xs">
          <span className="sr-only">{t('risk.evidence')}: </span>
          {item.evidence}
        </p>
      )}
    </motion.li>
  );
}

/** Marks evidence inside the user's own text. Rendered as text nodes, never as HTML. */
export function Highlight({ text, indicators }: { text: string; indicators: Indicator[] }) {
  const ranges: [number, number][] = [];
  for (const { evidence } of indicators) {
    const start = evidence ? text.indexOf(evidence) : -1;
    if (start >= 0) ranges.push([start, start + evidence.length]);
  }
  if (!ranges.length) return null;
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [ranges[0]];
  for (const [start, end] of ranges.slice(1)) {
    const last = merged[merged.length - 1];
    if (start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  const parts: ReactNode[] = [];
  let at = 0;
  merged.forEach(([start, end]) => {
    parts.push(text.slice(at, start));
    parts.push(
      <mark key={start} className="rounded bg-high/25 px-0.5 text-fg underline decoration-high decoration-2 underline-offset-4">
        {text.slice(start, end)}
      </mark>,
    );
    at = end;
  });
  parts.push(text.slice(at));
  return <p className="whitespace-pre-wrap break-words rounded-xl border border-line bg-surface p-3.5 leading-8">{parts}</p>;
}

export function RecommendationCard({ items }: { items: string[] }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl border border-electric/40 bg-electric/10 p-4">
      <h3 className="mb-2 flex items-center gap-2 font-semibold">
        <Lightbulb className="size-4.5 text-link" aria-hidden />
        {t('risk.actions')}
      </h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function RiskAssessment({ result, text, children, onAgain, onReport }: { result: ScanResult; text?: string; children?: ReactNode; onAgain: () => void; onReport?: () => void }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const method = result.analysis_method.split('+').map((m) => t(`methods.${m}`)).join(' + ');

  const copy = async () => {
    const lines = [
      `CyberSaathi: ${t(`risk.${result.risk_level}`)}${result.risk_score === null ? '' : ` (${result.risk_score}/100)`}`,
      result.summary,
      '',
      ...result.indicators.map((i) => `- ${i.title}: ${i.description}`),
      '',
      `${t('risk.actions')}:`,
      ...result.recommendations.map((r) => `- ${r}`),
      '',
      ...result.limitations,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast(t('common.copied'));
    } catch {
      toast(t('common.copyFailed'));
    }
  };

  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="space-y-5" aria-live="polite">
      <motion.div variants={reveal} className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <RiskMeter score={result.risk_score} level={result.risk_level} />
        <div className="min-w-0 space-y-2">
          <RiskBadge level={result.risk_level} />
          <p className="font-medium">{result.summary}</p>
          {result.risk_score !== null && <p className="text-xs text-muted">{t('risk.scoreNote')}</p>}
          {result.is_demo && <p className="text-xs font-semibold text-cyan">{t('risk.demo')}</p>}
        </div>
      </motion.div>

      {children}

      <motion.div variants={reveal}>
        <RecommendationCard items={result.recommendations} />
      </motion.div>

      {result.ai && (
        <motion.div variants={reveal} className="rounded-xl border border-cyan/40 p-4">
          <h3 className="mb-1.5 flex items-center gap-2 font-semibold">
            <Sparkles className="size-4.5 text-cyan" aria-hidden />
            {t('risk.ai')}
          </h3>
          <p className="text-sm">{result.ai.explanation}</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-muted">
            {result.ai.recommendations.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </motion.div>
      )}
      {result.ai_status === 'unavailable' && <p className="text-sm text-muted">{t('risk.aiUnavailable')}</p>}

      {text && <Highlight text={text} indicators={result.indicators} />}

      <div>
        <h3 className="mb-2 font-semibold">{t('risk.signs')}</h3>
        {result.indicators.length ? (
          <ul className="space-y-2">
            {result.indicators.map((i) => (
              <WarningIndicator key={i.code} item={i} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t('risk.noSigns')}</p>
        )}
      </div>

      <details className="text-sm text-muted">
        <summary className="min-h-11 cursor-pointer py-2 font-medium">
          {t('risk.limits')} · {t('risk.method')}: {method}
        </summary>
        <ul className="list-disc space-y-1 pl-5">
          {result.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </details>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onAgain}>
          <RotateCcw className="size-4" aria-hidden />
          {t('common.scanAgain')}
        </Button>
        <Button variant="secondary" onClick={copy}>
          <Copy className="size-4" aria-hidden />
          {t('common.copy')}
        </Button>
        {onReport && (
          <Button variant="danger" onClick={onReport}>
            <Flag className="size-4" aria-hidden />
            {t('common.reportScam')}
          </Button>
        )}
      </div>
    </motion.div>
  );
}
