import { useTranslation } from 'react-i18next';
import { Card } from '../components/ui/primitives';

export default function About() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-3xl lg:mx-0 space-y-4">
      <header>
        <h1 className="page-title">{t('about.title')}</h1>
        <p className="mt-1 text-muted">{t('about.desc')}</p>
        <p className="mt-3 font-semibold text-cyan">{t('brand.tagline')}</p>
      </header>
      {(['mission', 'how', 'right', 'privacy', 'limits'] as const).map((key) => (
        <Card key={key}>
          <h2 className="font-semibold">{t(`about.${key}`)}</h2>
          <p className="mt-1 text-muted">{t(`about.${key}Text`)}</p>
        </Card>
      ))}
    </div>
  );
}
