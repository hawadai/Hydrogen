import { useTranslation } from 'react-i18next';
import { Card } from '../components/ui/primitives';

export default function About() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t('about.title')}</h1>
        <p className="mt-1 text-muted">{t('about.desc')}</p>
        <p className="mt-3 font-semibold text-cyan">{t('brand.tagline')}</p>
      </header>
      {(['mission', 'how', 'privacy', 'limits'] as const).map((key) => (
        <Card key={key}>
          <h2 className="font-semibold">{t(`about.${key}`)}</h2>
          <p className="mt-1 text-muted">{t(`about.${key}Text`)}</p>
        </Card>
      ))}
    </div>
  );
}
