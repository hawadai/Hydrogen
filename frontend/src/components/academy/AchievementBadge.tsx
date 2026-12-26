import { Crown, Fish, KeyRound, Link2, Lock, Radar, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cx } from '../ui/primitives';

export const BADGES: Record<'scams' | 'phishing' | 'otp' | 'links' | 'champion', LucideIcon> = {
  scams: Radar,
  phishing: Fish,
  otp: KeyRound,
  links: Link2,
  champion: Crown,
};

export function AchievementBadge({ id, earned }: { id: keyof typeof BADGES; earned: boolean }) {
  const { t } = useTranslation();
  const Icon = earned ? BADGES[id] : Lock;
  return (
    <div className={cx('flex flex-col items-center gap-2 rounded-2xl border p-3 text-center', earned ? 'border-cyan bg-cyan/10' : 'border-line')}>
      <span className={cx('flex size-12 items-center justify-center rounded-full', earned ? 'bg-primary text-on-primary' : 'bg-raised text-muted')}>
        <Icon className="size-6" aria-hidden />
      </span>
      <span className="text-sm font-semibold">{t(`academy.badge.${id}`)}</span>
      <span className="text-xs text-muted">{t(earned ? 'academy.earned' : 'academy.locked')}</span>
    </div>
  );
}
