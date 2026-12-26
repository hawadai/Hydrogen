import { motion } from 'framer-motion';
import { ArrowLeft, PartyPopper } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AchievementBadge, BADGES } from '../components/academy/AchievementBadge';
import { QuizCard } from '../components/academy/QuizCard';
import { Quiz } from '../components/home/Quiz';
import { ScamTypes } from '../components/home/ScamTypes';
import { ErrorState, SkeletonLoader } from '../components/ui/feedback';
import { Button, Card } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { useAsync } from '../hooks/useAsync';
import { api } from '../services/api';
import { scam } from '../services/scam';
import type { Question } from '../types/api';
import { load, save } from '../utils/storage';

const MODULES = ['scams', 'otp', 'phishing', 'links', 'payments'] as const;
type Module = (typeof MODULES)[number];
/** question id -> answered correctly */
type Progress = Record<string, boolean>;

export default function Academy() {
  const { t } = useTranslation();
  const { lang } = useApp();
  const questions = useAsync(() => api.questions(), [lang]);
  const meta = useAsync(() => scam.meta(), [lang]);
  const [progress, setProgress] = useState<Progress>(() => load('cs.academy', {}));
  const [active, setActive] = useState<{ module: Module; index: number; finished: boolean } | null>(null);

  const update = (next: Progress) => {
    setProgress(next);
    save('cs.academy', next);
  };

  if (questions.error) return <ErrorState message={questions.error} onRetry={questions.retry} />;
  if (!questions.data) return <SkeletonLoader lines={8} />;

  const all = questions.data;
  const inModule = (m: Module) => all.filter((q) => q.module === m);
  const mastered = (m: Module) => inModule(m).length > 0 && inModule(m).every((q) => progress[q.id]);
  const xp = all.reduce((sum, q) => sum + (progress[q.id] ? q.xp : 0), 0);
  const maxXp = all.reduce((sum, q) => sum + q.xp, 0);

  const restart = (module: Module) => {
    const next = { ...progress };
    inModule(module).forEach((q: Question) => delete next[q.id]);
    update(next);
    setActive({ module, index: 0, finished: false });
  };

  if (active) {
    const list = inModule(active.module);
    const right = list.filter((q) => progress[q.id]).length;
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Button variant="ghost" onClick={() => setActive(null)}>
          <ArrowLeft className="size-4" aria-hidden />
          {t('academy.back')}
        </Button>
        <h1 className="page-title">{t(`academy.modules.${active.module}`)}</h1>
        {active.finished ? (
          <Card className="relative overflow-hidden text-center">
            {right === list.length &&
              Array.from({ length: 24 }, (_, i) => (
                <motion.span
                  key={i}
                  aria-hidden
                  className="absolute left-1/2 top-16 size-2 rounded-sm"
                  style={{ background: ['#0d8ea3', '#2fc4d3', '#7c86f5', '#9adfe2'][i % 4] }}
                  initial={{ x: 0, y: 0, opacity: 1 }}
                  animate={{ x: Math.cos(i * 0.26) * (90 + (i % 3) * 40), y: Math.sin(i * 0.26) * (60 + (i % 4) * 25) + 60, opacity: 0, rotate: 240 }}
                  transition={{ duration: 1.3, ease: 'easeOut' }}
                />
              ))}
            <PartyPopper className="mx-auto size-12 text-cyan" aria-hidden />
            <h2 className="mt-3 text-xl font-bold">{t('academy.done')}</h2>
            <p className="text-muted">{t('academy.scored', { right, total: list.length })}</p>
            <div className="mt-4 flex justify-center gap-2">
              <Button variant="secondary" onClick={() => restart(active.module)}>
                {t('academy.restart')}
              </Button>
              <Button onClick={() => setActive(null)}>{t('academy.back')}</Button>
            </div>
          </Card>
        ) : (
          <QuizCard
            key={`${list[active.index].id}-${lang}`}
            question={list[active.index]}
            position={active.index + 1}
            total={list.length}
            onAnswered={(correct) => update({ ...progress, [list[active.index].id]: correct })}
            onNext={() => setActive(active.index + 1 < list.length ? { ...active, index: active.index + 1 } : { ...active, finished: true })}
          />
        )}
      </div>
    );
  }

  const earned = (id: keyof typeof BADGES) => (id === 'champion' ? MODULES.every(mastered) : mastered(id));

  return (
    <div className="space-y-12 sm:space-y-16">
      <section aria-labelledby="types-title">
        <h1 id="types-title" className="page-title">{t('site.types.title')}</h1>
        <p className="mb-6 mt-2 text-muted">{t('site.types.note')}</p>
        <ScamTypes meta={meta.data} />
      </section>
      <section aria-labelledby="quiz-title">
        <h2 id="quiz-title" className="section-title text-center">{t('site.quiz.title')}</h2>
        <p className="mb-6 mt-2 text-center text-muted">{t('site.quiz.note')}</p>
        <Quiz />
      </section>
      <header>
        <h2 className="section-title">{t('academy.title')}</h2>
        <p className="mt-1 text-muted">{t('academy.desc')}</p>
        <p className="mt-3 font-semibold">
          {t('academy.score')}: <span className="font-mono text-cyan">{xp}</span> / {maxXp} {t('academy.xp')}
        </p>
        <progress className="h-2 w-full max-w-md accent-[var(--accent)]" max={maxXp} value={xp} />
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((module) => {
          const list = inModule(module);
          const answered = list.filter((q) => q.id in progress).length;
          const complete = answered === list.length;
          return (
            <motion.div key={module} whileHover={{ y: -3 }}>
              <Card className="flex h-full flex-col">
                <h2 className="text-lg font-semibold">{t(`academy.modules.${module}`)}</h2>
                <p className="mt-1 text-sm text-muted">
                  {[...new Set(list.map((q) => t(`academy.${q.difficulty}`)))].join(', ')} · {list.reduce((s, q) => s + q.xp, 0)} {t('academy.xp')}
                </p>
                <progress className="my-3 h-2 w-full accent-[var(--accent)]" max={list.length} value={answered} />
                <Button
                  className="mt-auto"
                  variant={complete ? 'secondary' : 'primary'}
                  onClick={() => (complete ? restart(module) : setActive({ module, index: Math.max(0, list.findIndex((q) => !(q.id in progress))), finished: false }))}
                >
                  {t(complete ? 'academy.restart' : answered ? 'academy.resume' : 'academy.start')}
                </Button>
              </Card>
            </motion.div>
          );
        })}
      </div>
      <section>
        <h2 className="text-lg font-semibold">{t('academy.badges')}</h2>
        <p className="mb-3 text-sm text-muted">{t('academy.rule')}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {(Object.keys(BADGES) as (keyof typeof BADGES)[]).map((id) => (
            <AchievementBadge key={id} id={id} earned={earned(id)} />
          ))}
        </div>
      </section>
      <Button variant="ghost" onClick={() => update({})}>
        {t('academy.reset')}
      </Button>
    </div>
  );
}
