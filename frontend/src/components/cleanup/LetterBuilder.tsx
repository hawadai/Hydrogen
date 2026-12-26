import { Copy, Download, Mail } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import type { Region } from '../../services/cleanup';
import { buildLetter, LETTERS, type Letter } from '../../utils/letters';
import { downloadText } from '../../utils/storage';
import { Modal } from '../ui/feedback';
import { Button, Card, Input, Select, Textarea } from '../ui/primitives';

const DATA: [string, string][] = [
  ['email', 'Email address'], ['phone', 'Phone number'], ['name', 'Full name'], ['address', 'Home address'], ['dob', 'Date of birth'],
  ['username', 'Username'], ['ip', 'IP address'], ['password', 'Account and login data'], ['financial', 'Payment or financial information'],
  ['government_id', 'Government identification'],
];

export function LetterBuilder({ categories, region }: { categories: string[]; region: Region }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const [type, setType] = useState<Letter>(region === 'EU' ? 'gdpr' : region === 'UK' ? 'uk_gdpr' : region === 'US-CA' ? 'ccpa' : 'general');
  const [organisation, setOrganisation] = useState('');
  const [to, setTo] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [links, setLinks] = useState('');
  const [chosen, setChosen] = useState<string[]>(categories.filter((c) => c !== 'other'));
  const [edited, setEdited] = useState<string | null>(null); // null: follow the form
  const [confirm, setConfirm] = useState(false);

  const letter = buildLetter({ type, organisation, name, email, links, data: DATA.filter(([key]) => chosen.includes(key)).map(([, label]) => label) });
  const body = edited ?? letter.body;
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setEdited(null);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${letter.subject}\n\n${body}`);
      toast(t('cleanup.letter.copied'));
    } catch {
      toast(t('common.copyFailed'));
    }
  };

  return (
    <Card className="space-y-4">
      <div>
        <h3 className="text-lg font-bold">{t('cleanup.letter.title')}</h3>
        <p className="text-sm text-muted">{t('cleanup.letter.intro')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label={t('cleanup.letter.type')} value={type} onChange={(e) => change(setType)(e.target.value as Letter)} options={LETTERS.map((l) => ({ value: l, label: t(`cleanup.letter.types.${l}`) }))} />
        <Input label={t('cleanup.letter.organisation')} value={organisation} maxLength={100} onChange={(e) => change(setOrganisation)(e.target.value)} />
        <Input label={t('cleanup.letter.name')} hint={t('cleanup.letter.optional')} value={name} maxLength={100} autoComplete="name" onChange={(e) => change(setName)(e.target.value)} />
        <Input label={t('cleanup.letter.email')} hint={t('cleanup.letter.optional')} type="email" value={email} maxLength={254} autoComplete="email" onChange={(e) => change(setEmail)(e.target.value)} />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t('cleanup.letter.include')}</legend>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {DATA.map(([key]) => (
            <label key={key} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={chosen.includes(key)} onChange={(e) => change(setChosen)(e.target.checked ? [...chosen, key] : chosen.filter((c) => c !== key))} />
              {t(`cleanup.categories.${key}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {(type === 'search' || type === 'broker') && <Textarea label={t('cleanup.letter.links')} value={links} maxLength={1500} className="min-h-20!" onChange={(e) => change(setLinks)(e.target.value)} />}
      <Textarea label={t('cleanup.letter.preview')} hint={t('cleanup.letter.notLegal')} value={body} lang="en" className="min-h-72 font-mono text-xs!" onChange={(e) => setEdited(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={copy}>
          <Copy className="size-4" aria-hidden />
          {t('cleanup.letter.copy')}
        </Button>
        <Button variant="secondary" onClick={() => downloadText('deletion-request.txt', `Subject: ${letter.subject}\n\n${body}`)}>
          <Download className="size-4" aria-hidden />
          {t('cleanup.letter.download')}
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1">
          <Input label={t('cleanup.letter.to')} type="email" value={to} maxLength={254} autoComplete="off" onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)} onClick={() => setConfirm(true)}>
          <Mail className="size-4" aria-hidden />
          {t('cleanup.letter.openMail')}
        </Button>
      </div>
      <Modal open={confirm} title={t('cleanup.letter.confirmTitle')} onClose={() => setConfirm(false)}>
        <p className="text-muted">{t('cleanup.letter.confirmText', { to })}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            {t('common.cancel')}
          </Button>
          <Button onClick={() => { setConfirm(false); window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(body)}`; }}>
            {t('cleanup.letter.openMail')}
          </Button>
        </div>
      </Modal>
    </Card>
  );
}
