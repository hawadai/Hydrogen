/** Before sharing: a copy without hidden details, and what in the picture itself is worth hiding. */
import { Download, EyeOff, ScanEye } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, type PhotoRisk } from '../../services/api';
import { ChecksLeft } from '../plans/PlanParts';
import { Button, Card } from '../ui/primitives';
import { AskError, plainCopy, useAsk, useSearchReady } from './PhotoOnline';

export function SaveClean({ image, name }: { image: HTMLImageElement; name: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'idle' | 'saved' | 'failed'>('idle');
  const save = async () => {
    try {
      const url = URL.createObjectURL(await plainCopy(image, 8000, 0.93));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${name.replace(/\.[^.]*$/, '').slice(0, 80) || 'photo'}-clean.jpg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setState('saved');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className="space-y-1">
      <Button variant="secondary" className="w-full" onClick={() => void save()}><Download className="size-4" aria-hidden />{t('photo.clean.button')}</Button>
      <p role="status" className={`text-xs ${state === 'failed' ? 'text-high' : 'text-muted'}`}>{t(`photo.clean.${state}`)}</p>
    </div>
  );
}

export function PhotoRisks({ image }: { image: HTMLImageElement }) {
  const { t } = useTranslation();
  const ready = useSearchReady();
  const [ask, start] = useAsk<PhotoRisk[]>();
  if (!ready) return null;
  const found = ask.state === 'done' ? ask.result : null;
  return (
    <Card className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><EyeOff className="size-5 shrink-0 text-link" aria-hidden />{t('photo.risks.title')}</h2>
      <p id="photo-risks-about" className="text-sm text-muted">{t('photo.risks.intro')} {t('photo.online.about')}</p>
      <Button variant="secondary" className="w-full" disabled={ask.state === 'busy'} aria-describedby="photo-risks-about" onClick={() => void start(async (signal) => api.photoRisks(await plainCopy(image), signal))}>
        <ScanEye className="size-4" aria-hidden />
        {t(ask.state === 'busy' ? 'photo.risks.busy' : ask.state === 'failed' ? 'common.retry' : found ? 'photo.risks.again' : 'photo.risks.button')}
      </Button>
      <ChecksLeft />
      {ask.state === 'failed' && <AskError message={ask.message} />}
      {found && (
        <div aria-live="polite" className="space-y-3 text-sm">
          {!found.length && <p className="font-semibold">{t('photo.risks.none')}</p>}
          <ul className="divide-y divide-line">
            {found.map((risk, i) => (
              <li key={i} className="space-y-1 py-3 first:pt-0">
                <p className="font-semibold">{t(`photo.risks.kinds.${risk.kind}`)}{risk.where && <span className="font-normal text-muted"> ({risk.where})</span>}</p>
                {risk.why && <p className="break-words text-muted">{risk.why}</p>}
                {risk.fix && <p className="break-words"><span className="font-medium">{t('photo.risks.fix')}</span> {risk.fix}</p>}
              </li>
            ))}
          </ul>
          <p className="text-muted">{t('photo.risks.caution')}</p>
        </div>
      )}
    </Card>
  );
}
