/** Small pieces used by several of the assistant's screens. */
import { Check, ChevronDown, Copy, ExternalLink, Lock, Mail, Phone, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type Ref } from 'react';
import type { RiskCard as Risk } from '../../services/assistant';
import { cx } from '../ui/primitives';
import { BUREAU, NO_PROMISE, tel, type Help } from './guides';
import { useSathi } from './state';
import { pick, RISK, type Pair } from './words';

const HOSTS = [
  'nepalpolice.gov.np', 'haveibeenpwned.com', 'stopncii.org', 'takeitdown.ncmec.org', 'nrb.org.np', 'dofe.gov.np', 'esewa.com.np', 'khalti.com', 'connectips.com',
  'facebook.com', 'instagram.com', 'whatsapp.com', 'google.com', 'account.live.com', 'tiktok.com', 'lookup.icann.org',
];
function known(link: string) {
  try {
    const { protocol, hostname } = new URL(link);
    return protocol === 'https:' && HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

const MARKS = /(\*\*[^*\n]+\*\*|https:\/\/[^\s<>"'’”)\]]+|cyberbureau@nepalpolice\.gov\.np|\+977[ -]?985-?1286770|01-5319044)/;
const link = 'text-link underline underline-offset-2 wrap-anywhere';

function Words({ text }: { text: string }) {
  return text.split(MARKS).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.includes('@')) return <a key={i} href={`mailto:${part}`} className={link}>{part}</a>;
    if (!part.startsWith('http')) return <a key={i} href={tel(part)} className={`${link} whitespace-nowrap`}>{part}</a>;
    const url = part.replace(/[.,;:!?*]+$/, '');
    return <Fragment key={i}>{known(url) ? <a href={url} target="_blank" rel="noopener noreferrer" className={link}>{url}</a> : url}{part.slice(url.length)}</Fragment>;
  });
}

/** The AI's answer as text, lists and bold. Never as HTML. */
export function Rich({ text }: { text: string }) {
  const blocks: { list: 'ul' | 'ol' | null; lines: string[] }[] = [];
  for (const line of text.split('\n')) {
    const bullet = /^\s*[-*•]\s+(.*)/.exec(line);
    const number = /^\s*[\d०-९]{1,2}[.)]\s+(.*)/.exec(line);
    const list = bullet ? 'ul' : number ? 'ol' : null;
    const words = bullet?.[1] ?? number?.[1] ?? line.replace(/^#+\s*/, '');
    if (!words.trim()) {
      if (blocks.at(-1)?.list === null) blocks.push({ list: null, lines: [] });
      continue;
    }
    const last = blocks.at(-1);
    if (last && last.list === list && (list || last.lines.length === 0)) last.lines.push(words);
    else blocks.push({ list, lines: [words] });
  }
  return (
    <div className="space-y-2">
      {blocks.filter((block) => block.lines.length).map(({ list: List, lines }, i) =>
        List ? (
          <List key={i} className={cx('space-y-1 pl-5', List === 'ul' ? 'list-disc' : 'list-decimal')}>{lines.map((line, n) => <li key={n}><Words text={line} /></li>)}</List>
        ) : (
          <p key={i}><Words text={lines.join(' ')} /></p>
        ),
      )}
    </div>
  );
}

/** One heading and its text, so every screen reads the same way. */
export function Block({ title, children, className }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-2xl border border-transparent bg-card p-4', className)}>
      {title && <h3 className="mb-2 font-semibold">{title}</h3>}
      {children}
    </section>
  );
}

/** Everything that can wait: one line until it is pressed. */
export function Fold({ title, icon: Icon, children, open, ref }: { title: ReactNode; icon?: LucideIcon; children: ReactNode; open?: boolean; ref?: Ref<HTMLDetailsElement> }) {
  return (
    <details ref={ref} open={open} className="group scroll-mt-3 rounded-2xl bg-card px-4 [&[open]]:pb-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {Icon && <Icon className="size-5 shrink-0 text-link" strokeWidth={1.75} aria-hidden />}
        <span className="min-w-0 flex-1">{title}</span>
        <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      {children}
    </details>
  );
}

export function Choice({ icon: Icon, children, locked, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: LucideIcon; locked?: string }) {
  return (
    <button type="button" className={cx('flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl border border-transparent bg-card px-4 py-2.5 text-left text-sm font-medium transition-colors hover:border-electric', className)} {...props}>
      {Icon && <Icon className="size-5 shrink-0 text-link" strokeWidth={1.75} aria-hidden />}
      <span className="min-w-0 flex-1">{children}</span>
      {locked && <span title={locked} className="shrink-0 text-muted"><Lock className="size-4" strokeWidth={1.75} aria-hidden /><span className="sr-only">{locked}</span></span>}
    </button>
  );
}

export function Steps({ steps, from = 1 }: { steps: readonly Pair[]; from?: number }) {
  const { lang } = useSathi();
  return (
    <ol start={from} className="space-y-2.5">
      {steps.map((step, i) => (
        <li key={step[0]} className="flex gap-3 text-sm">
          <span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs font-semibold tabular-nums">{(from + i).toLocaleString(lang === 'ne' ? 'ne-NP-u-nu-deva' : 'en')}</span>
          <span className="min-w-0 flex-1">{pick(step, lang)}</span>
        </li>
      ))}
    </ol>
  );
}

export function Tick({ id, children }: { id: string; children: ReactNode }) {
  const { record, tick } = useSathi();
  const on = record.ticks[id] ?? false;
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" checked={on} onChange={(event) => tick(id, event.target.checked)} className="size-5 shrink-0" />
      <span className={cx('min-w-0 flex-1', on && 'text-muted line-through')}>{children}</span>
    </label>
  );
}

export function Links({ links }: { links: readonly Help[] }) {
  const { lang } = useSathi();
  if (!links.length) return null;
  return (
    <ul className="flex flex-col gap-1">
      {links.map(({ name, url }) => (
        <li key={url}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 text-sm font-medium text-link underline underline-offset-4">
            <ExternalLink className="size-4 shrink-0" aria-hidden />{pick(name, lang)}
          </a>
        </li>
      ))}
    </ul>
  );
}

const CALL: Record<'police' | 'hotline' | 'duty' | 'forms' | 'email', Pair> = {
  police: ['Call emergency police: 100', 'आपतकालीन प्रहरी: १००'],
  duty: ['Call Cyber Bureau, day and night: 9851286770', 'साइबर ब्यूरो, चौबीसै घण्टा: ९८५१२८६७७०'],
  hotline: ['Cyber Bureau office: 01-5319044', 'साइबर ब्यूरो कार्यालय: ०१-५३१९०४४'],
  forms: ['Open official complaint forms', 'आधिकारिक उजुरी फारम खोल्नुहोस्'],
  email: ['Email the Cyber Bureau', 'साइबर ब्यूरोमा इमेल गर्नुहोस्'],
};
/** The two numbers that matter most, on one line. */
export function Calls() {
  const { lang } = useSathi();
  const row = 'flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold';
  return (
    <div className="grid grid-cols-2 gap-2">
      <a href={tel(BUREAU.duty)} title={BUREAU.duty} className={cx(row, 'bg-primary text-on-primary hover:bg-[var(--primary-hover)]')}><Phone className="size-4 shrink-0" aria-hidden />{pick(['Cyber Bureau', 'साइबर ब्यूरो'], lang)}</a>
      <a href={tel(BUREAU.police)} className={cx(row, 'sathi-red')}><Phone className="size-4 shrink-0" aria-hidden />{pick(['Police 100', 'प्रहरी १००'], lang)}</a>
    </div>
  );
}

/** Official numbers. Open to everyone, always. */
export function Contacts({ short = false }: { short?: boolean }) {
  const { lang } = useSathi();
  const row = 'flex min-h-12 items-center gap-3 rounded-2xl border px-4 py-2 text-sm font-semibold';
  return (
    <div className="grid gap-2">
      <a href={tel(BUREAU.duty)} className={cx(row, 'border-transparent bg-primary text-on-primary hover:bg-[var(--primary-hover)]')}><Phone className="size-4 shrink-0" aria-hidden />{pick(CALL.duty, lang)}</a>
      <a href={tel(BUREAU.police)} className={cx(row, 'sathi-red border-transparent')}><Phone className="size-4 shrink-0" aria-hidden />{pick(CALL.police, lang)}</a>
      {!short && <a href={tel(BUREAU.hotline)} className={cx(row, 'border-transparent bg-card hover:border-electric')}><Phone className="size-4 shrink-0 text-link" aria-hidden />{pick(CALL.hotline, lang)}</a>}
      {!short && (
        <>
          <a href={BUREAU.forms} target="_blank" rel="noopener noreferrer" className={cx(row, 'border-transparent bg-card hover:border-electric')}><ExternalLink className="size-4 shrink-0 text-link" aria-hidden />{pick(CALL.forms, lang)}</a>
          <a href={`mailto:${BUREAU.email}`} className={cx(row, 'border-transparent bg-card hover:border-electric')}><Mail className="size-4 shrink-0 text-link" aria-hidden /><span className="min-w-0">{pick(CALL.email, lang)}<span className="block text-xs font-normal text-muted">{BUREAU.email}</span></span></a>
        </>
      )}
    </div>
  );
}

export function NoPromise() {
  const { lang } = useSathi();
  return <p className="flex gap-2.5 px-1 text-xs text-muted"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-moderate" aria-hidden /><span>{pick(NO_PROMISE, lang)}</span></p>;
}

export function CopyButton({ text, label, className }: { text: string; label?: string; className?: string }) {
  const { w, toast } = useSathi();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(false), 1800);
    return () => window.clearTimeout(timer);
  }, [done]);
  const copy = () => navigator.clipboard?.writeText(text).then(() => setDone(true), () => toast(w('copyFailed'))) ?? toast(w('copyFailed'));
  const Icon = done ? Check : Copy;
  return (
    <button type="button" onClick={() => void copy()} aria-label={label ? undefined : w(done ? 'copied' : 'copy')} title={w('copy')} className={className ?? 'sathi-icon text-muted'}>
      <Icon className="size-4" aria-hidden />{label && <span>{done ? w('copied') : label}</span>}
      <span role="status" className="sr-only">{done && w('copied')}</span>
    </button>
  );
}

/** Bars that follow the sound. They stand still for people who asked for less motion. */
export function Wave({ level, bars = 18, className }: { level: () => number; bars?: number; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const measure = useRef(level);
  measure.current = level;
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const heights = new Float32Array(bars);
    const move = () => {
      heights.copyWithin(1, 0, bars - 1);
      heights[0] = measure.current();
      const items = box.current?.children;
      // the newest sound is in the middle and runs out to both sides
      if (items) for (let i = 0; i < bars; i++) (items[i] as HTMLElement).style.transform = `scaleY(${Math.min(1, 0.18 + 1.1 * heights[Math.min(bars - 1, Math.abs(i - (bars >> 1)) * 2)])})`;
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [bars]);
  return <span ref={box} aria-hidden className={cx('sathi-wave flex h-6 items-stretch gap-[3px]', className)}>{Array.from({ length: bars }, (_, i) => <i key={i} />)}</span>;
}

const RISK_WORDS = {
  why: ['Why, and how to avoid it', 'किन र कसरी जोगिने'],
  signs: ['Warning signs', 'खतराका संकेत'],
  now: ['Do this now', 'अहिले यो गर्नुहोस्'],
  after: ['What could happen', 'के हुन सक्छ'],
  prevent: ['Next time', 'अर्को पटक'],
  locked: ['See every sign with Standard or Premium', 'सबै संकेत Standard वा Premium मा हेर्नुहोस्'],
  asked: ['Online security services were asked about: {x}', 'अनलाइन सुरक्षा सेवालाई सोधिएको साइट: {x}'],
  never: ['No check can promise something is safe.', 'कुनै जाँचले पूर्ण सुरक्षित भन्न सक्दैन।'],
} as const satisfies Record<string, Pair>;

export function RiskCard({ card }: { card: Risk }) {
  const { lang, setNotice } = useSathi();
  const { name, tone } = RISK[card.level];
  const list = (title: Pair, items: string[], strong = false) =>
    items.length > 0 && (
      <div>
        <h4 className="text-sm font-semibold">{pick(title, lang)}</h4>
        <ul className={cx('mt-1 list-disc space-y-1 pl-5 text-sm', strong && 'font-medium')}>{items.map((item) => <li key={item}><Rich text={item} /></li>)}</ul>
      </div>
    );
  return (
    <div className="space-y-2">
    <article className="space-y-3 rounded-2xl border bg-card p-4" style={{ borderColor: `color-mix(in srgb, ${tone} 55%, transparent)` }}>
      <header>
        <p className="flex items-center gap-2 text-base font-semibold" style={{ color: tone }}><span aria-hidden className="size-2.5 shrink-0 rounded-full bg-current" />{pick(name, lang)}</p>
        {card.kind && <p className="text-sm font-medium">{card.kind}</p>}
      </header>
      {card.explanation && <div className="text-sm"><Rich text={card.explanation} /></div>}
      {list(RISK_WORDS.now, card.now, true)}
      {card.note && <p className="text-xs text-moderate">{card.note}</p>}
      <p className="text-xs text-muted">{pick(RISK_WORDS.never, lang)}</p>
    </article>
    {(card.signs.length > 0 || card.locked || card.consequences.length + card.prevent.length > 0) && <Fold title={pick(RISK_WORDS.why, lang)}><div className="space-y-3">
      {card.signs.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold">{pick(RISK_WORDS.signs, lang)}</h4>
          <ul className="mt-1 space-y-2">
            {card.signs.map((sign, i) => (
              <li key={i} className="border-l-2 border-line pl-3 text-sm">
                {sign.title && <span className="block font-medium">{sign.title}</span>}
                {sign.quote && <q className="block text-muted">{sign.quote}</q>}
                {sign.why}
              </li>
            ))}
          </ul>
        </div>
      )}
      {list(RISK_WORDS.after, card.consequences)}
      {list(RISK_WORDS.prevent, card.prevent)}
      {card.locked && <Choice icon={Lock} onClick={() => setNotice('advanced_check')} className="text-muted">{pick(RISK_WORDS.locked, lang)}</Choice>}
      {card.online.length > 0 && <p className="text-xs text-muted">{pick(RISK_WORDS.asked, lang).replace('{x}', card.online.join(', '))}</p>}
    </div></Fold>}
    </div>
  );
}
