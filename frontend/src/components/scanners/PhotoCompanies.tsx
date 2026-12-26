/** What a company could learn from this photo, and which adverts could follow. Uses only what was found in it. */
import { AppWindow, Building2, CalendarClock, ExternalLink, Fingerprint, MapPin, ScanSearch, Shapes, Smartphone, Telescope, Type, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api, type PhotoProfile } from '../../services/api';
import { findingsOf, type Finding } from '../../services/photo/companies';
import type { Label } from '../../services/photo/ai';
import type { Tags } from '../../services/photo/metadata';
import type { Words } from '../../services/photo/words';
import { ChecksLeft } from '../plans/PlanParts';
import { Button, Card } from '../ui/primitives';
import { AskError, plainCopy, useAsk, useSearchReady } from './PhotoOnline';

const ICONS: Record<Finding['kind'], LucideIcon> = { where: MapPin, when: CalendarClock, device: Smartphone, app: AppWindow, identity: Fingerprint, words: Type, guess: Telescope, object: Shapes };
/** Pages read on 27 December 2026. */
const COMPANIES = [
  { key: 'meta', name: 'Facebook, Instagram', url: 'https://www.facebook.com/privacy/policy' },
  { key: 'whatsapp', name: 'WhatsApp', url: 'https://faq.whatsapp.com/820124435853543' },
  { key: 'google', name: 'Google Photos', url: 'https://support.google.com/photos/answer/15344015' },
  { key: 'tiktok', name: 'TikTok', url: 'https://www.tiktok.com/legal/page/row/privacy-policy/en' },
] as const;

function DeeperLook({ image }: { image: HTMLImageElement }) {
  const { t } = useTranslation();
  const ready = useSearchReady();
  const [ask, start] = useAsk<PhotoProfile>();
  if (!ready) return null;
  const found = ask.state === 'done' ? ask.result : null;
  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-4">
      <h3 className="font-semibold">{t('photo.companies.ai.title')}</h3>
      <p id="photo-profile-about" className="text-sm text-muted">{t('photo.online.about')}</p>
      <Button variant="secondary" className="w-full" disabled={ask.state === 'busy'} aria-describedby="photo-profile-about" onClick={() => void start(async (signal) => api.photoProfile(await plainCopy(image), signal))}>
        <ScanSearch className="size-4" aria-hidden />
        {t(ask.state === 'busy' ? 'photo.companies.ai.busy' : ask.state === 'failed' ? 'common.retry' : found ? 'photo.companies.ai.again' : 'photo.companies.ai.button')}
      </Button>
      <ChecksLeft />
      {ask.state === 'failed' && <AskError message={ask.message} />}
      {found && (
        <div aria-live="polite" className="space-y-4 text-sm">
          {!found.learn.length && !found.ads.length && <p className="font-semibold">{t('photo.companies.ai.none')}</p>}
          {found.learn.length > 0 && (
            <div>
              <p className="font-semibold">{t('photo.companies.ai.learn')}</p>
              <ul className="mt-1 space-y-2">
                {found.learn.map((item, i) => (
                  <li key={i} className="break-words">{item.fact}{item.clue && <span className="block text-muted">{t('photo.companies.ai.clue', { clue: item.clue })}</span>}</li>
                ))}
              </ul>
            </div>
          )}
          {found.ads.length > 0 && (
            <div>
              <p className="font-semibold">{t('photo.companies.ai.ads')}</p>
              <ul className="mt-1 space-y-2">
                {found.ads.map((item, i) => (
                  <li key={i} className="break-words">{item.ad}{item.why && <span className="block text-muted">{item.why}</span>}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-muted">{t('photo.companies.ai.caution')}</p>
        </div>
      )}
    </div>
  );
}

export function PhotoCompanies({ tags, words, guess, objects, image }: { tags: Tags; words: Words | null; guess: string | null; objects: Label[] | null; image: HTMLImageElement | null }) {
  const { t } = useTranslation();
  const findings = findingsOf({ tags, words, guess, objects });
  const more = image && (!objects || !words); // steps on this page that have not been run yet
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Building2 className="size-5 shrink-0 text-link" aria-hidden />{t('photo.companies.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t(findings.length ? 'photo.companies.intro' : 'photo.companies.none')}</p>
      </div>
      {findings.length > 0 && (
        <ul aria-live="polite" className="divide-y divide-line">
          {findings.map((finding) => {
            const Icon = ICONS[finding.kind];
            const topic = finding.kind === 'object' ? finding.topic : null;
            return (
              <li key={finding.kind} className="flex gap-3 py-3 text-sm first:pt-0 last:pb-0">
                <Icon className="mt-0.5 size-5 shrink-0 text-link" aria-hidden />
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold">{t(`photo.companies.found.${finding.kind}`)}</p>
                  <p className="break-words">{finding.value}</p>
                  <p className="text-muted">{t(`photo.companies.learn.${finding.kind}`)}</p>
                  <p><span className="font-medium">{t('photo.companies.ad')}</span> {topic ? t(`photo.companies.topics.${topic}`) : t(`photo.companies.ads.${finding.kind}`)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {more && <p className="text-sm text-muted">{t('photo.companies.more')}</p>}
      {image && <DeeperLook image={image} />}
      <div>
        <h3 className="font-semibold">{t('photo.companies.who')}</h3>
        <ul className="mt-2 space-y-3 text-sm">
          {COMPANIES.map(({ key, name, url }) => (
            <li key={key}>
              <span className="font-medium">{name}</span>
              <p className="text-muted">{t(`photo.companies.each.${key}`)}</p>
              <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 text-link underline underline-offset-4">
                {t('photo.companies.policy', { name })}
                <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-sm text-muted">{t('photo.companies.limit')}</p>
    </Card>
  );
}
