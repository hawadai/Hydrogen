/** Google AI's own reading of a message. Nothing is sent until the button is pressed, and it never lowers our result. */
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api, type Opinion } from '../../services/api';
import type { RiskLevel } from '../../types/api';
import { ChecksLeft } from '../plans/PlanParts';
import { Button } from '../ui/primitives';
import { AskError, plainCopy, useAsk, useSearchReady } from './PhotoOnline';

const TONE = { scam: 'text-high', suspicious: 'text-moderate', no_clear_sign: 'text-fg' } as const;

async function picture(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await plainCopy(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function SecondOpinion({ text, file, level }: { text: string; file: File | null; level: RiskLevel }) {
  const { t } = useTranslation();
  const ready = useSearchReady();
  const [ask, start] = useAsk<Opinion>();
  if (!ready) return null;
  const found = ask.state === 'done' ? ask.result : null;
  return (
    <section className="space-y-3 rounded-xl border border-electric/40 p-4 text-sm">
      <h3 className="flex items-center gap-2 font-semibold"><Sparkles className="size-4.5 shrink-0 text-link" aria-hidden />{t('opinion.title')}</h3>
      <p id="opinion-about" className="text-muted">{t(file ? 'opinion.aboutPicture' : 'opinion.aboutText')}</p>
      <Button variant="secondary" className="w-full" disabled={ask.state === 'busy'} aria-describedby="opinion-about" onClick={() => void start(async (signal) => api.opinion(text, file && (await picture(file)), signal))}>
        {t(ask.state === 'busy' ? 'opinion.busy' : ask.state === 'failed' ? 'common.retry' : found ? 'opinion.again' : 'opinion.button')}
      </Button>
      <ChecksLeft />
      {ask.state === 'failed' && <AskError message={ask.message} />}
      {found && (
        <div aria-live="polite" className="space-y-3">
          <p className={`text-base font-semibold ${TONE[found.verdict]}`}>{t(`opinion.verdict.${found.verdict}`)}{found.kind && found.verdict !== 'no_clear_sign' && `: ${found.kind}`}</p>
          {found.verdict === 'no_clear_sign' && <p>{t(level === 'high' || level === 'moderate' ? 'opinion.keepOurs' : 'opinion.notProof')}</p>}
          {found.verdict !== 'no_clear_sign' && (level === 'low' || level === 'unknown') && <p className="font-medium">{t('opinion.trustWarning')}</p>}
          {found.signs.length > 0 && (
            <ul className="space-y-2">
              {found.signs.map((sign, i) => (
                <li key={i} className="break-words">{sign.quote && <q className="font-medium">{sign.quote}</q>}<span className="block text-muted">{sign.why}</span></li>
              ))}
            </ul>
          )}
          {found.steps.length > 0 && <ul className="list-disc space-y-1 pl-5">{found.steps.map((step, i) => <li key={i} className="break-words">{step}</li>)}</ul>}
          <p className="text-muted">{t('opinion.caution')}</p>
        </div>
      )}
    </section>
  );
}
