/** Cyber Safety Score: nine questions, points anyone can check, and what to do next. */
import { Download, Gauge, Gem, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { assistantApi, type Answers, type Score, type ScoreQuestion } from '../../services/assistant';
import { Button, cx } from '../ui/primitives';
import { BREACH } from './guides';
import { Block, Choice, Tick } from './parts';
import { problemText, useSathi } from './state';
import { digits, pick, type Pair } from './words';

const T = {
  lead: ['Nine short questions. Answer honestly: nobody else sees it.', 'छोटा नौ प्रश्न। इमानदारीपूर्वक उत्तर दिनुहोस्: अरू कसैले देख्दैन।'],
  loading: ['Loading the questions…', 'प्रश्न आउँदैछन्…'],
  step: ['Question {n} of {m}', '{m} मध्ये प्रश्न {n}'],
  prev: ['Previous', 'अघिल्लो'],
  busy: ['Adding up…', 'जोड्दैछ…'],
  critical: ['Critical', 'गम्भीर'],
  improve: ['Needs Improvement', 'सुधार चाहिन्छ'],
  good: ['Good', 'राम्रो'],
  strong: ['Strong', 'बलियो'],
  how: ['How it is counted', 'कसरी गनियो'],
  howText: ['Each answer gives none, half or all of the points of its area. It is only as true as your answers and is not a full security audit.', 'हरेक उत्तरले आफ्नो भागको शून्य, आधा वा पूरा अङ्क दिन्छ। यो तपाईंको उत्तरमा भर पर्छ, पूर्ण सुरक्षा परीक्षण होइन।'],
  advice: ['What to do next', 'अब के गर्ने'],
  perfect: ['You answered well in every area. Check again in a month.', 'सबै भागमा राम्रो उत्तर दिनुभयो। एक महिनापछि फेरि जाँच्नुहोस्।'],
  week: ['Your 7-day plan', 'तपाईंको ७ दिने योजना'],
  day: ['Day {n}', 'दिन {n}'],
  past: ['Your past scores', 'तपाईंका अघिल्ला स्कोर'],
  keep: ['Keep this score in my history', 'यो स्कोर मेरो इतिहासमा राख्नुहोस्'],
  kept: ['Kept in your history.', 'इतिहासमा राखियो।'],
  pdf: ['Download PDF report', 'PDF रिपोर्ट डाउनलोड'],
  making: ['Making the report…', 'रिपोर्ट बनाउँदैछ…'],
  premium: ['PDF report, 7-day plan and score history', 'PDF रिपोर्ट, ७ दिने योजना र स्कोर इतिहास'],
  again: ['Answer again', 'फेरि उत्तर दिनुहोस्'],
  outOf: ['out of 100', '१०० मध्ये'],
} as const satisfies Record<string, Pair>;
const TONE = { critical: 'var(--high)', improve: 'var(--s-orange)', good: 'var(--accent)', strong: 'var(--low)' };

function Ring({ value, tone }: { value: number; tone: string }) {
  const { lang } = useSathi();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const round = 2 * Math.PI * 52;
  return (
    <div className="relative mx-auto size-40">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--raised)" strokeWidth="10" />
        <circle cx="60" cy="60" r="52" fill="none" stroke={tone} strokeWidth="10" strokeLinecap="round" strokeDasharray={round} strokeDashoffset={round * (1 - shown / 100)} opacity={shown ? 1 : 0} style={{ transition: 'stroke-dashoffset 1s var(--ease-out)' }} />
      </svg>
      <p className="absolute inset-0 grid place-content-center text-center"><strong className="text-4xl tabular-nums leading-none">{digits(value, lang)}</strong><span className="text-xs text-muted">{pick(T.outOf, lang)}</span></p>
    </div>
  );
}

export function ScoreView() {
  const { lang, can, need, record } = useSathi();
  const t = (word: keyof typeof T, values: Record<string, number> = {}) => pick(T[word], lang).replace(/\{(\w)\}/g, (_, name: string) => digits(values[name] ?? '', lang));
  const [questions, setQuestions] = useState<ScoreQuestion[] | null>(null);
  const [past, setPast] = useState<{ at: string; score: number; band: Score['band'] }[]>([]);
  const [answers, setAnswers] = useState<Answers>({});
  const [step, setStep] = useState(0);
  const [score, setScore] = useState<Score | null>(null);
  const [problem, setProblem] = useState('');
  const [kept, setKept] = useState(false);
  const [making, setMaking] = useState(false);
  const allowed = can('score');

  const loadQuestions = () => {
    setProblem('');
    assistantApi.questions(lang).then((got) => {
      setQuestions(got.questions);
      setPast(got.past);
    }, (error: unknown) => setProblem(problemText(error, lang)));
  };
  // Another language: the same answers, in new words.
  useEffect(() => {
    if (!allowed) return;
    loadQuestions();
    if (score) assistantApi.score(answers, lang, false).then(setScore, () => undefined);
  }, [lang, allowed]);

  if (!allowed) return <Choice icon={Gauge} onClick={() => need('score')}>{t('lead')}</Choice>;
  if (problem) return <Choice icon={RotateCcw} onClick={() => (step >= (questions?.length ?? 99) ? void finish(answers) : loadQuestions())}>{problem}</Choice>;
  if (!questions) return <p role="status" className="text-sm text-muted">{t('loading')}</p>;

  async function finish(all: Answers) {
    setProblem('');
    try {
      setScore(await assistantApi.score(all, lang, false));
    } catch (error) {
      setProblem(problemText(error, lang));
    }
  }
  const answer = (value: 0 | 1 | 2) => {
    const all = { ...answers, [questions[step].id]: value };
    setAnswers(all);
    setStep(step + 1);
    if (step + 1 === questions.length) void finish(all);
  };
  const keep = async () => {
    try {
      await assistantApi.score(answers, lang, true);
      setKept(true);
      setPast((await assistantApi.questions(lang)).past);
    } catch (error) {
      setProblem(problemText(error, lang));
    }
  };
  const report = async () => {
    if (!score) return;
    setMaking(true);
    try {
      const list = [...score.advice.map((item) => ({ text: item.text, done: record.ticks[`score.${item.id}`] ?? false })), ...BREACH.map((item, i) => ({ text: pick(item, lang), done: record.ticks[`breach.${i}`] ?? false }))];
      const url = URL.createObjectURL(await assistantApi.report(answers, list, lang));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'cyber-sathi-report.pdf';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      setProblem(problemText(error, lang));
    } finally {
      setMaking(false);
    }
  };

  if (score) {
    return (
      <div className="space-y-3">
        <Block className="text-center">
          <Ring value={score.score} tone={TONE[score.band]} />
          <p className="mt-2 text-lg font-semibold" style={{ color: TONE[score.band] }}>{t(score.band)}</p>
          <p className="mt-1 text-xs text-muted">{t('howText')}</p>
        </Block>
        <Block title={t('how')}>
          <ul className="space-y-2.5">
            {score.areas.map((area) => (
              <li key={area.id} className="text-sm">
                <span className="flex justify-between gap-3"><span>{area.name}</span><span className="tabular-nums text-muted">{digits(area.points, lang)} / {digits(area.of, lang)}</span></span>
                <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-electric" style={{ width: `${(area.points / area.of) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
        </Block>
        <Block title={t('advice')}>
          {score.advice.length === 0 ? <p className="text-sm">{t('perfect')}</p> : score.advice.map((item) => <div key={item.id} className="border-b border-line py-1 last:border-0"><Tick id={`score.${item.id}`}>{item.text}</Tick><p className="pb-1 pl-8 text-xs text-muted">{item.why}</p></div>)}
        </Block>
        {score.week && <Block title={t('week')}><ol className="space-y-2 text-sm">{score.week.map((item, i) => <li key={i} className="flex gap-3"><strong className="w-14 shrink-0">{t('day', { n: i + 1 })}</strong><span>{item}</span></li>)}</ol></Block>}
        {can('report') ? (
          <div className="grid gap-2">
            <Button onClick={() => void report()} disabled={making}><Download className="size-4" aria-hidden />{t(making ? 'making' : 'pdf')}</Button>
            {kept ? <p role="status" className="text-center text-sm text-muted">{t('kept')}</p> : <Button variant="secondary" onClick={() => void keep()}>{t('keep')}</Button>}
          </div>
        ) : <Choice icon={Gem} locked="Premium" onClick={() => need('report')}>{t('premium')}</Choice>}
        {past.length > 0 && <Past past={past} title={t('past')} name={(band) => t(band)} />}
        <Button variant="ghost" className="w-full" onClick={() => {
          setScore(null);
          setAnswers({});
          setStep(0);
          setKept(false);
        }}>{t('again')}</Button>
      </div>
    );
  }
  const question = questions[step];
  if (!question) return <p role="status" className="text-sm text-muted">{t('busy')}</p>;
  return (
    <div className="space-y-3">
      {step === 0 && <p className="text-sm text-muted">{t('lead')}</p>}
      <p className="text-xs font-medium text-muted">{t('step', { n: step + 1, m: questions.length })}</p>
      <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-electric transition-[width] duration-300" style={{ width: `${(step / questions.length) * 100}%` }} /></span>
      <h3 className="text-lg font-semibold" aria-live="polite">{question.ask}</h3>
      <div className="grid gap-2">{question.answers.map((text, value) => <Choice key={`${question.id}${value}`} className={cx(answers[question.id] === value && 'border-electric!')} onClick={() => answer(value as 0 | 1 | 2)}>{text}</Choice>)}</div>
      {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>{t('prev')}</Button>}
      {step === 0 && past.length > 0 && <Past past={past} title={t('past')} name={(band) => t(band)} />}
    </div>
  );
}

function Past({ past, title, name }: { past: { at: string; score: number; band: Score['band'] }[]; title: string; name: (band: Score['band']) => string }) {
  const { lang } = useSathi();
  return (
    <Block title={title}>
      <ul className="space-y-1.5 text-sm">
        {past.map((item) => <li key={item.at} className="flex justify-between gap-3"><span className="text-muted">{new Date(item.at).toLocaleDateString(lang === 'ne' ? 'ne-NP-u-nu-deva' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span><span><strong className="tabular-nums">{digits(item.score, lang)}</strong> <span className="text-muted">{name(item.band)}</span></span></li>)}
      </ul>
    </Block>
  );
}
