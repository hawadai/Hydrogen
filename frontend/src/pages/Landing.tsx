import { ArrowRight, Siren } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Alerts } from '../components/home/Alerts';
import { Quiz } from '../components/home/Quiz';
import { ScamTypes } from '../components/home/ScamTypes';
import { Stats } from '../components/home/Stats';
import { Reveal } from '../components/landing/Motion';
import { SkipLink } from '../components/layout/AppLayout';
import { Footer } from '../components/layout/Footer';
import { TabBar } from '../components/layout/TabBar';
import { TopNav } from '../components/layout/TopNav';
import { NO_FILTERS } from '../components/scam/Latest';
import { ButtonLink, cx } from '../components/ui/primitives';
import { useAsync } from '../hooks/useAsync';
import { scam } from '../services/scam';
import type { SiteMessages } from '../locales/site.en';

function Block({ id, title, note, center, children }: { id: string; title: string; note?: string; center?: boolean; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6 sm:py-24">
      <Reveal className={cx('mb-8 sm:mb-10', center && 'text-center')}>
        <h2 id={`${id}-title`} className="section-title">{title}</h2>
        {note && <p className={cx('mt-3 max-w-xl text-muted', center && 'mx-auto')}>{note}</p>}
      </Reveal>
      <Reveal>{children}</Reveal>
    </section>
  );
}

export default function Landing() {
  const { t, i18n } = useTranslation();
  const { hash } = useLocation();
  const meta = useAsync(() => scam.meta(), [i18n.language]);
  const news = useAsync(() => scam.latest(NO_FILTERS), []);
  const tips = t('site.tips.items', { returnObjects: true }) as SiteMessages['tips']['items'];

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
    else if (!hash.startsWith('#type-')) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <>
      <SkipLink />
      <TopNav />
      <main id="main">
        {/* the framed opening panel: large type on the left, the actions along the bottom */}
        <section className="sm:p-3 lg:p-6">
          <div className="mesh mx-auto flex min-h-[calc(100svh-3.5rem)] max-w-[1440px] flex-col justify-between gap-10 border-line px-5 pb-8 pt-28 sm:min-h-[calc(100svh-1.5rem)] sm:rounded-3xl sm:border sm:px-10 sm:pb-10 sm:shadow-2xl lg:min-h-[calc(100svh-3rem)] lg:px-16 lg:pt-36">
            <div aria-hidden className="ribs" />
            <span aria-hidden className="absolute right-8 top-1/3 hidden h-1/3 w-px bg-fg/25 sm:block lg:right-12" />
            <Reveal className="my-auto lg:my-0">
              <h1 className="font-semibold leading-[1.04]" style={{ fontSize: 'clamp(2.6rem, 0.8rem + 9vw, 7.5rem)' }}>
                <span className="block">{t('site.hero.line1')}</span>
                <span className="block">{t('site.hero.line2')}</span>
              </h1>
              <p className="mt-5 max-w-md text-base text-fg/85 sm:text-lg">{t('site.hero.lead')}</p>
            </Reveal>
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                <Link to="/#alerts" className="inline-flex min-h-12 items-center rounded-full border border-fg/50 px-8 text-sm font-semibold transition-colors hover:border-primary hover:bg-primary hover:text-on-primary">
                  {t('site.hero.primary')}
                </Link>
                <Link to="/#types" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold">
                  <span className="text-link-arrow">{t('site.hero.secondary')}</span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </div>
              <p className="text-sm text-fg/70">{t('site.hero.note')}</p>
            </div>
          </div>
        </section>

        <Block id="alerts" title={t('site.alerts.title')} note={t('site.alerts.note')}>
          <Alerts meta={meta.data} />
        </Block>
        <Block id="types" title={t('site.types.title')} note={t('site.types.note')}>
          <ScamTypes meta={meta.data} />
        </Block>
        <div className="border-y border-line" style={{ background: 'radial-gradient(44rem 26rem at 20% 10%, var(--glow-1), transparent 70%), radial-gradient(40rem 24rem at 85% 90%, var(--glow-2), transparent 70%)' }}>
          <Block id="quiz" title={t('site.quiz.title')} note={t('site.quiz.note')} center>
            <Quiz />
          </Block>
        </div>
        <Block id="glance" title={t('site.stats.title')} note={t('site.stats.note')}>
          <Stats />
          {news.data && news.data.total > 0 && <p className="mt-4 text-sm text-muted">{t('site.stats.news', { total: news.data.total })}</p>}
          <ButtonLink to="/scam-dashboard" variant="secondary" className="mt-6">{t('site.stats.open')}<ArrowRight className="size-4" aria-hidden /></ButtonLink>
        </Block>
        <Block id="tips" title={t('site.tips.title')}>
          <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
            {tips.map((tip) => (
              <li key={tip.title} className="border-t border-line py-5">
                <h3 className="text-lg font-semibold">{tip.title}</h3>
                <p className="mt-1 text-sm text-muted">{tip.text}</p>
              </li>
            ))}
          </ul>
        </Block>
        <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
          <Reveal className="glass rounded-3xl px-5 py-12 text-center sm:py-16">
            <h2 className="section-title">{t('site.report.title')}</h2>
            <p className="mx-auto mt-3 max-w-md text-muted">{t('site.report.text')}</p>
            <ButtonLink to="/report-scam" className="mt-7 min-h-12 px-8">{t('site.nav.report')}</ButtonLink>
            <div>
              <Link to="/emergency" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-high">
                <Siren className="size-4" aria-hidden />{t('site.report.help')}
              </Link>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
      <TabBar />
    </>
  );
}
