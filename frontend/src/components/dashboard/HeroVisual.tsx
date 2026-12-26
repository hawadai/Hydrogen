import { motion } from 'framer-motion';
import { Gift, KeyRound, Link2Off } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const PARTICLES = [
  [8, 18, 0], [18, 76, 1.2], [30, 8, 2.4], [72, 6, 0.6], [88, 32, 3], [92, 78, 1.8], [60, 92, 2], [5, 52, 3.4], [80, 58, 4],
];

/** Shield inspecting a fictional scam SMS, with the warning signs it would raise. */
export function HeroVisual() {
  const { t } = useTranslation();
  const chips = [
    { icon: KeyRound, label: t('landing.flagOtp'), evidence: 'OTP pathaunuhos', place: 'right-0 top-[10%]', tone: 'text-high' },
    { icon: Gift, label: t('landing.flagPrize'), evidence: 'रु २५,००० जित्नुभयो', place: 'left-0 top-[69%]', tone: 'text-moderate' },
    { icon: Link2Off, label: t('landing.flagLink'), evidence: 'esewa-rewards.example', place: 'right-0 bottom-[3%]', tone: 'text-high' },
  ];
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[32rem]">
      {PARTICLES.map(([x, y, delay]) => (
        <span key={`${x}-${y}`} aria-hidden className="particle absolute size-1.5 rounded-full bg-cyan" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }} />
      ))}
      <motion.svg aria-hidden viewBox="0 0 400 440" className="absolute inset-0 size-full" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7 }}>
        <defs>
          <linearGradient id="shield" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2563EB" />
            <stop offset="1" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <path d="M200 14 372 82v126c0 108-70 182-172 218C98 390 28 316 28 208V82z" fill="url(#shield)" fillOpacity="0.09" stroke="url(#shield)" strokeWidth="3" />
        <path d="M200 48 340 104v104c0 87-55 148-140 181-85-33-140-94-140-181V104z" fill="none" stroke="url(#shield)" strokeWidth="1.2" strokeOpacity="0.5" />
        <g stroke="url(#shield)" strokeWidth="1.5" fill="none" strokeOpacity="0.6">
          <path d="M60 140h34l18 18M340 170h-30l-22 22M82 290h30l16-18M318 300h-34l-14 14M200 48v30" />
        </g>
        <g fill="#22D3EE">
          <circle cx="112" cy="158" r="4" />
          <circle cx="288" cy="192" r="4" />
          <circle cx="128" cy="272" r="4" />
          <circle cx="270" cy="314" r="4" />
          <circle cx="200" cy="78" r="4" />
        </g>
      </motion.svg>

      <motion.figure initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="absolute left-1/2 top-1/2 w-[58%] -translate-x-1/2">
        <div className="relative -translate-y-1/2 overflow-hidden rounded-2xl border border-line bg-card p-4 shadow-2xl shadow-primary/20">
          <p className="text-xs leading-relaxed sm:text-sm sm:leading-7">{t('landing.sms')}</p>
          <span aria-hidden className="scanline absolute inset-x-0 h-0.5 bg-cyan shadow-[0_0_16px_3px_var(--cyan)]" />
          <figcaption className="mt-2 text-[11px] text-muted">{t('landing.example')}</figcaption>
        </div>
      </motion.figure>

      {chips.map(({ icon: Icon, label, evidence, place, tone }, i) => (
        <motion.div key={label} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.8 + i * 0.35 }} className={`absolute ${place} flex max-w-[52%] items-center gap-2 rounded-xl border border-line bg-raised px-3 py-2 shadow-xl`}>
          <Icon className={`size-4 shrink-0 sm:size-5 ${tone}`} aria-hidden />
          <span className="min-w-0">
            <span className="block text-xs font-semibold sm:text-sm">{label}</span>
            <span className="block truncate font-mono text-[10px] text-muted sm:text-xs">{evidence}</span>
          </span>
        </motion.div>
      ))}
    </div>
  );
}
