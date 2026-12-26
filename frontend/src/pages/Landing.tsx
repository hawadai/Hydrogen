import { Flag, GraduationCap, ShieldCheck, Siren } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { HeroVisual } from '../components/dashboard/HeroVisual';
import { ToolGrid } from '../components/dashboard/ToolCard';
import { Footer } from '../components/layout/Footer';
import { LandingNav } from '../components/layout/Navbar';
import { ButtonLink, Card } from '../components/ui/primitives';

export default function Landing() {
  const { t } = useTranslation();
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [hash]);

  const teasers = [
    { icon: GraduationCap, title: t('landing.academyTitle'), text: t('landing.academyText'), to: '/academy', cta: t('nav.academy') },
    { icon: Flag, title: t('landing.communityTitle'), text: t('landing.communityText'), to: '/reports', cta: t('nav.community') },
  ];

  return (
    <>
      <LandingNav />
      <main>
        <section className="relative overflow-hidden">
          <div aria-hidden className="grid-backdrop absolute inset-0" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 lg:grid-cols-[1.05fr_1fr] lg:py-20">
            <div className="min-w-0">
              <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl xl:text-6xl">
                {t('landing.titleStart')} <span className="text-gradient">{t('landing.titleHighlight')}</span> {t('landing.titleEnd')}
              </h1>
              <p className="mt-5 max-w-xl text-lg text-muted">{t('landing.lead')}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink to="/message-scanner" className="min-h-12 px-6 text-base">
                  <ShieldCheck className="size-5" aria-hidden />
                  {t('landing.primary')}
                </ButtonLink>
                <ButtonLink to="/#tools" variant="secondary" className="min-h-12 px-6 text-base">
                  {t('landing.secondary')}
                </ButtonLink>
              </div>
              <p className="mt-4 text-sm text-muted">{t('landing.note')}</p>
            </div>
            <HeroVisual />
          </div>
        </section>

        <section id="tools" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-14">
          <h2 className="text-2xl font-bold sm:text-3xl">{t('landing.toolsTitle')}</h2>
          <p className="mt-2 max-w-2xl text-muted">{t('landing.toolsLead')}</p>
          <ToolGrid className="mt-8" />
        </section>

        <section className="mx-auto max-w-7xl px-4">
          <div className="flex flex-col gap-4 rounded-3xl border border-high/40 bg-high/10 p-6 sm:flex-row sm:items-center sm:p-8">
            <Siren className="size-10 shrink-0 text-high" aria-hidden />
            <div className="flex-1">
              <h2 className="text-xl font-bold">{t('landing.emergencyTitle')}</h2>
              <p className="text-muted">{t('landing.emergencyText')}</p>
            </div>
            <ButtonLink to="/emergency" variant="danger">
              {t('landing.emergencyCta')}
            </ButtonLink>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-4 px-4 py-14 md:grid-cols-2">
          {teasers.map(({ icon: Icon, title, text, to, cta }) => (
            <Card key={to} className="p-6">
              <Icon className="size-8 text-link" aria-hidden />
              <h2 className="mt-3 text-xl font-bold">{title}</h2>
              <p className="mt-1 text-muted">{text}</p>
              <ButtonLink to={to} variant="secondary" className="mt-4">
                {cta}
              </ButtonLink>
            </Card>
          ))}
        </section>
      </main>
      <Footer />
    </>
  );
}
