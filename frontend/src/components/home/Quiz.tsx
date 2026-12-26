/** One made-up message at a time: safe or suspicious? Nothing is sent anywhere. */
import { motion } from 'framer-motion';
import { CircleCheck, CircleX, RotateCcw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EASE_OUT } from '../../animations';
import type { SiteMessages } from '../../locales/site.en';
import { Button, cx } from '../ui/primitives';
import { Marked } from './Marked';

export function Quiz() {
  const { t } = useTranslation();
  const rounds = t('site.quiz.rounds', { returnObjects: true }) as SiteMessages['quiz']['rounds'];
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const round = rounds[index];
  const right = answer === round.scam;

  const choose = (suspicious: boolean) => {
    setAnswer(suspicious);
    if (suspicious === round.scam) setScore((s) => s + 1);
  };
  const next = () => {
    if (index + 1 === rounds.length) return setDone(true);
    setIndex(index + 1);
    setAnswer(null);
  };
  const retry = () => {
    setIndex(0);
    setAnswer(null);
    setScore(0);
    setDone(false);
  };
  const answered = index + (answer === null ? 0 : 1);

  return (
    <div className="glass mx-auto max-w-2xl rounded-3xl p-5 sm:p-8">
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span>{t('site.quiz.progress', { n: index + 1, total: rounds.length })}</span>
        <span>{t('site.quiz.score', { score })}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuemin={0} aria-valuemax={rounds.length} aria-valuenow={answered}>
        <div className="h-full origin-left bg-electric transition-transform duration-250 ease-out" style={{ transform: `scaleX(${answered / rounds.length})` }} />
      </div>
      {done ? (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: EASE_OUT }} role="status" className="flex flex-col items-center py-8 text-center">
          <ShieldCheck className="size-12 text-low" aria-hidden />
          <p className="mt-3 text-2xl font-semibold">{t('site.quiz.result', { score, total: rounds.length })}</p>
          <p className="mt-2 max-w-sm text-muted">{t(score === rounds.length ? 'site.quiz.good' : 'site.quiz.more')}</p>
          <Button className="mt-6" onClick={retry}><RotateCcw className="size-4" aria-hidden />{t('site.quiz.retry')}</Button>
        </motion.div>
      ) : (
        <div className="mt-6">
          <Marked text={round.text} show={answer !== null && round.scam} />
          {answer === null ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Button variant="secondary" className="min-h-12" onClick={() => choose(false)}><ShieldCheck className="size-4" aria-hidden />{t('site.quiz.safe')}</Button>
              <Button variant="secondary" className="min-h-12" onClick={() => choose(true)}><TriangleAlert className="size-4" aria-hidden />{t('site.quiz.suspicious')}</Button>
            </div>
          ) : (
            <motion.div key={index} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: EASE_OUT }} role="status" className={cx('mt-4 rounded-2xl border p-4', right ? 'border-low/50 bg-low/10' : 'border-high/50 bg-high/10')}>
              <p className={cx('flex items-center gap-2 font-semibold', right ? 'text-low' : 'text-high')}>
                {right ? <CircleCheck className="size-5" aria-hidden /> : <CircleX className="size-5" aria-hidden />}
                {t(right ? 'site.quiz.correct' : 'site.quiz.wrong')}
              </p>
              <p className="mt-2 text-sm">{t(round.scam ? 'site.quiz.wasScam' : 'site.quiz.wasSafe')} {round.why}</p>
              <p className="mt-1 text-sm text-muted"><strong className="text-fg">{t('site.quiz.tip')}:</strong> {round.tip}</p>
            </motion.div>
          )}
          {answer !== null && <Button className="mt-4 w-full sm:w-auto" onClick={next}>{t(index + 1 === rounds.length ? 'site.quiz.finish' : 'site.quiz.next')}</Button>}
        </div>
      )}
    </div>
  );
}
