/** Privacy Policy and Terms: plain statements of what this site actually does. */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { SiteMessages } from '../locales/site.en';

export default function Legal({ doc }: { doc: 'privacy' | 'terms' }) {
  const { t } = useTranslation();
  const page = t(`site.${doc}`, { returnObjects: true }) as SiteMessages['privacy'];
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [doc]);
  return (
    <article className="mx-auto max-w-2xl lg:mx-0">
      <h1 className="page-title">{page.title}</h1>
      <p className="mt-1 text-sm text-muted">{page.updated}</p>
      {page.sections.map((section) => (
        <section key={section.h} className="mt-8">
          <h2 className="text-xl font-semibold">{section.h}</h2>
          {section.p.map((text) => <p key={text} className="mt-2 text-muted">{text}</p>)}
        </section>
      ))}
      <Link to="/contact" className="mt-8 inline-flex min-h-11 items-center font-medium text-link underline">{t('site.footer.contact')}</Link>
    </article>
  );
}
