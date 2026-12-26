import { motion } from 'framer-motion';
import { CircleCheck, CircleX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EASE_OUT } from '../../animations';
import { errorMessage, api } from '../../services/api';
import type { Question, QuizResult } from '../../types/api';
import { Button, Card, cx } from '../ui/primitives';

export function QuizCard({ question, position, total, onAnswered, onNext }: { question: Question; position: number; total: number; onAnswered: (correct: boolean) => void; onNext: () => void }) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<number | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = async () => {
    if (choice === null || sending) return;
    setSending(true);
    setError(null);
    try {
      const graded = await api.answer(question.id, choice);
      setResult(graded);
      onAnswered(graded.correct);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Card>
      <p className="text-sm text-muted">
        {t('academy.question', { n: position, total })} · {t(`academy.${question.difficulty}`)} · {question.xp} {t('academy.xp')}
      </p>
      <progress className="my-2 h-2 w-full accent-[var(--accent)]" max={total} value={position - (result ? 0 : 1)} />
      <fieldset disabled={Boolean(result)}>
        <legend className="my-3 text-lg font-semibold">{question.question}</legend>
        <div className="space-y-2">
          {question.choices.map((text, i) => {
            const right = result && i === result.answer;
            const wrong = result && i === choice && !result.correct;
            return (
              <label key={text} className={cx('flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border p-3 break-all', right ? 'border-low bg-low/10' : wrong ? 'border-high bg-high/10' : choice === i ? 'border-electric bg-electric/10' : 'border-line')}>
                <input type="radio" name={question.id} checked={choice === i} onChange={() => setChoice(i)} className="size-4 shrink-0 accent-[var(--accent)]" />
                <span className="flex-1">{text}</span>
                {right && <CircleCheck className="size-5 shrink-0 text-low" aria-label={t('academy.correct')} />}
                {wrong && <CircleX className="size-5 shrink-0 text-high" aria-label={t('academy.wrong')} />}
              </label>
            );
          })}
        </div>
      </fieldset>
      {result && (
        <motion.div role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: EASE_OUT }} className={cx('mt-4 rounded-xl p-3.5', result.correct ? 'bg-low/10' : 'bg-high/10')}>
          <p className={cx('font-bold', result.correct ? 'text-low' : 'text-high')}>{t(result.correct ? 'academy.correct' : 'academy.wrong')}</p>
          <p className="text-sm">{result.explanation}</p>
        </motion.div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-high">
          {error}
        </p>
      )}
      <div className="mt-4">
        {result ? (
          <Button onClick={onNext}>{t(position === total ? 'academy.finish' : 'academy.next')}</Button>
        ) : (
          <Button onClick={check} disabled={choice === null || sending}>
            {t('academy.check')}
          </Button>
        )}
      </div>
    </Card>
  );
}
