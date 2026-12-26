import { ArrowRight, ArrowUpRight, Siren } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { CleanupArt, DetectArt, IdentityArt, NewsArt } from '../components/landing/Art';
import { Emblem } from '../components/landing/Emblem';
import { follow, Magnetic, Reveal } from '../components/landing/Motion';
import { Preview } from '../components/landing/Preview';
import { Footer } from '../components/layout/Footer';
import { LandingNav } from '../components/layout/Navbar';
import { TabBar } from '../components/layout/TabBar';
import { TOOLS } from '../components/layout/tools';
import { NO_FILTERS } from '../components/scam/Latest';
import { ButtonLink, cx } from '../components/ui/primitives';
import { useAsync } from '../hooks/useAsync';
import { scam } from '../services/scam';
import { number } from '../utils/format';

/** Asymmetric on purpose: the wide card swaps sides from one row to the next. */
const SOLUTIONS = [
  { key: 'detect', art: DetectArt, span: 'lg:col-span-7', links: ['link', 'screenshot', 'qr'] },
  { key: 'identity', art: IdentityArt, span: 'lg:col-span-5', links: ['breach'] },
  { key: 'cleanup', art: CleanupArt, span: 'lg:col-span-5', links: ['cleanup'] },
  { key: 'news', art: NewsArt, span: 'lg:col-span-7', links: ['scams', 'reports'] },
] as const;
const ROUTES: Record<string, string> = { ...Object.fromEntries(TOOLS.map((t) => [t.key, t.to])), cleanup: '/privacy-cleanup', scams: '/scam-dashboard', reports: '/reports' };
const TITLE = 'text-3xl font-semibold sm:text-4xl';

export default function Landing() {
  const { t, i18n } = useTranslation();
  const { hash } = useLocation();
  const news = useAsync(() => scam.latest(NO_FILTERS), []);
  const meta = useAsync(() => scam.meta(), [i18n.language]);
  const sources = useAsync(() => scam.sources(), []);
  const names = news.data?.sources ?? [];

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [hash]);

  const facts = [
    { value: number(TOOLS.length), text: t('home.why.tools') },
    { value: names.length ? number(names.length) : null, text: t('home.why.sources') },
    { value: number(2), text: t('home.why.languages') },
    { value: number(0), text: t('home.why.price') },
  ].filter((f) => f.value !== null);

  return (
    <>
      <LandingNav />
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 pb-10 pt-24 sm:pt-32 sm:pb-16 lg:min-h-[92dvh] lg:grid-cols-12">
          <Reveal className="min-w-0 lg:col-span-7">
            <h1 className="text-[2.6rem] font-semibold leading-[1.08] sm:text-6xl xl:text-7xl">{t('home.hero.title')}</h1>
            <p className="mt-4 max-w-lg text-base text-muted sm:mt-6 sm:text-lg">{t('home.hero.lead')}</p>
            <div className="mt-7 grid gap-3 sm:flex sm:flex-wrap sm:items-center">
              <Magnetic>
                <ButtonLink to="/link-scanner" className="min-h-12 w-full px-6 sm:w-auto">{t('home.hero.primary')}<ArrowRight className="size-4" aria-hidden /></ButtonLink>
              </Magnetic>
              <ButtonLink to="/scam-dashboard" variant="secondary" className="min-h-12 px-6">{t('home.hero.secondary')}</ButtonLink>
            </div>
            <Link to="/emergency" className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-high">
              <Siren className="size-4" aria-hidden />{t('landing.emergencyTitle')}
            </Link>
          </Reveal>
          <div className="mx-auto w-full max-w-64 sm:max-w-md lg:col-span-5">
            <Emblem />
          </div>
        </section>

        {names.length > 0 && (
          <section aria-label={t('home.sources.title')} className="border-y border-line">
            <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 md:flex-row md:items-center">
              <p className="mono-label shrink-0 md:w-48">{t('home.sources.title')}</p>
              <ul className="flex flex-1 flex-wrap items-center gap-x-10 gap-y-3">
                {names.map((name) => <li key={name} className="text-sm font-semibold tracking-tight text-muted">{name}</li>)}
              </ul>
            </div>
          </section>
        )}

        <section id="solutions" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:py-24">
          <Reveal>
            <h2 className={TITLE}>{t('home.solutions.title')}</h2>
            <p className="mt-3 max-w-xl text-muted">{t('home.solutions.lead')}</p>
          </Reveal>
          <div className="mt-10 grid gap-4 lg:grid-cols-12">
            {SOLUTIONS.map(({ key, art: Drawing, span, links }, i) => (
              <Reveal key={key} className={cx('min-w-0', span)} delay={(i % 2) * 0.08}>
                <article onPointerMove={follow} className="lit flex h-full flex-col rounded-2xl p-5 sm:p-6">
                  <Drawing />
                  <h3 className="mt-4 text-lg font-semibold sm:mt-6 sm:text-xl">{t(`home.solutions.${key}.title`)}</h3>
                  <p className="mt-2 text-muted">{t(`home.solutions.${key}.text`)}</p>
                  <ul className="mt-auto flex flex-wrap gap-x-5 pt-4">
                    {links.map((link) => (
                      <li key={link}>
                        <Link to={ROUTES[link]} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-link">
                          {t(`nav.${link}`)}<ArrowUpRight className="size-3.5" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        <section id="platform" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-14 sm:pb-24">
          <Reveal>
            <h2 className={TITLE}>{t('home.platform.title')}</h2>
            <p className="mt-3 max-w-xl text-muted">{t('home.platform.lead')}</p>
          </Reveal>
          <Reveal className="mt-10">
            <div onPointerMove={follow}>
              <Preview news={news.data} meta={meta.data} sources={sources.data?.items ?? null} failed={Boolean(news.error)} />
            </div>
          </Reveal>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:gap-12 sm:py-24 lg:grid-cols-12">
            <Reveal className="lg:col-span-5">
              <h2 className={TITLE}>{t('home.why.title')}</h2>
              <p className="mt-4 text-muted">{t('home.why.lead')}</p>
              <ul className="mt-6 divide-y divide-line border-y border-line">
                {[1, 2, 3].map((n) => <li key={n} className="py-3 text-sm">{t(`home.why.promise${n}`)}</li>)}
              </ul>
            </Reveal>
            <dl className="grid grid-cols-2 content-start gap-x-4 sm:gap-x-8 lg:col-span-7">
              {facts.map((fact, i) => (
                <Reveal key={fact.text} delay={i * 0.06} className="border-t border-line py-4 sm:py-6">
                  <dt className="sr-only">{fact.text}</dt>
                  <dd>
                    <span className="block text-5xl font-semibold tabular-nums tracking-tighter sm:text-7xl">{fact.value}</span>
                    <span aria-hidden className="mt-2 block text-muted">{fact.text}</span>
                  </dd>
                </Reveal>
              ))}
            </dl>
          </div>
        </section>

        <section className="relative overflow-hidden border-t border-line">
          <div aria-hidden className="absolute inset-0" style={{ background: 'radial-gradient(48rem 22rem at 50% 115%, var(--ambient), transparent 70%)' }} />
          <Reveal className="relative mx-auto max-w-3xl px-4 py-16 text-center sm:py-28">
            <h2 className="text-3xl font-semibold leading-tight sm:text-6xl">{t('home.cta.title')}</h2>
            <p className="mx-auto mt-5 max-w-md text-muted">{t('home.cta.text')}</p>
            <div className="mt-9">
              <Magnetic>
                <ButtonLink to="/dashboard" className="min-h-12 px-8">{t('nav.getStarted')}<ArrowRight className="size-4" aria-hidden /></ButtonLink>
              </Magnetic>
            </div>
          </Reveal>
        </section>
      </main>
      <Footer />
      <TabBar />
    </>
  );
}
