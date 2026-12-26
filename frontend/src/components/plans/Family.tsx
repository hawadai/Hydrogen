/** Sharing Premium: the owner makes a private invite for each person, and the person accepts it in their own browser. */
import { Copy, Share2, UserPlus, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { errorMessage } from '../../services/api';
import { plansApi, setPlanKey, type FamilyMember } from '../../services/plans';
import { ConfirmationDialog, ErrorState, SkeletonLoader } from '../ui/feedback';
import { Button, Card, Input } from '../ui/primitives';

const INVITE = '#join=';

export function FamilyCard({ size }: { size: number }) {
  const { t } = useTranslation();
  const { toast } = useApp();
  const [members, setMembers] = useState<FamilyMember[] | null>(null);
  const [problem, setProblem] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState<{ id: string; name: string; link: string } | null>(null);
  const [leaving, setLeaving] = useState<FamilyMember | null>(null);

  const load = () => {
    setProblem('');
    plansApi.family().then(setMembers, (error: unknown) => setProblem(errorMessage(error)));
  };
  useEffect(load, []);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const { member, key } = await plansApi.addMember(name.trim());
      setMembers((now) => [...(now ?? []), member]);
      // The part after # is never sent to a server, so the key does not end up in anyone's logs.
      setInvite({ id: member.id, name: member.name, link: `${window.location.origin}/plans${INVITE}${key}` });
      setName('');
    } catch (error) {
      toast(errorMessage(error));
    }
    setBusy(false);
  };

  const remove = async (member: FamilyMember) => {
    setLeaving(null);
    try {
      await plansApi.removeMember(member.id);
      setMembers((now) => (now ?? []).filter((m) => m.id !== member.id));
      setInvite((now) => (now?.id === member.id ? null : now));
      toast(t('plans.family.removed', { name: member.name }));
    } catch (error) {
      toast(errorMessage(error));
    }
  };

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5 text-link" aria-hidden />{t('plans.family.title')}</h2>
        <p className="mt-1 text-sm text-muted">{t('plans.family.text', { size })}</p>
      </div>
      {!members ? problem ? <ErrorState message={problem} onRetry={load} /> : <SkeletonLoader lines={3} /> : (
        <>
          <p className="text-sm font-medium">{t('plans.family.count', { used: members.length, size })}</p>
          {members.length > 0 && (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {members.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-3 py-1.5 pl-4 pr-2">
                  <span className="min-w-0 break-words font-medium">{member.name}</span>
                  <Button variant="ghost" aria-label={t('plans.family.removeName', { name: member.name })} onClick={() => setLeaving(member)}>{t('plans.family.remove')}</Button>
                </li>
              ))}
            </ul>
          )}
          {invite && (
            <div role="status" className="space-y-3 rounded-xl border border-low/40 bg-low/10 p-4">
              <p className="font-semibold">{t('plans.family.ready', { name: invite.name })}</p>
              <p className="text-sm text-muted">{t('plans.family.once')}</p>
              <p className="select-all break-all rounded-lg bg-surface p-3 font-mono text-xs">{invite.link}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void navigator.clipboard.writeText(invite.link).then(() => toast(t('plans.family.copied')), () => toast(t('errors.generic')))}>
                  <Copy className="size-4" aria-hidden />{t('plans.family.copy')}
                </Button>
                {'share' in navigator && (
                  <Button variant="secondary" onClick={() => void navigator.share({ text: t('plans.family.message'), url: invite.link }).catch(() => undefined)}>
                    <Share2 className="size-4" aria-hidden />{t('plans.family.share')}
                  </Button>
                )}
              </div>
            </div>
          )}
          {members.length < size ? (
            <form onSubmit={(e) => void add(e)} className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 basis-56">
                <Input label={t('plans.family.name')} value={name} maxLength={30} autoComplete="off" onChange={(e) => setName(e.target.value)} />
              </div>
              <Button type="submit" variant="secondary" disabled={busy || !name.trim()}><UserPlus className="size-4" aria-hidden />{t('plans.family.add')}</Button>
              <p className="w-full text-xs text-muted">{t('plans.family.hint')}</p>
            </form>
          ) : <p className="text-sm text-muted">{t('plans.family.full')}</p>}
        </>
      )}
      <ConfirmationDialog
        open={leaving !== null}
        title={t('plans.family.removeName', { name: leaving?.name ?? '' })}
        message={t('plans.family.sure')}
        onConfirm={() => leaving && void remove(leaving)}
        onCancel={() => setLeaving(null)}
      />
    </Card>
  );
}

/** Shown when someone opens an invite link. */
export function JoinCard() {
  const { t } = useTranslation();
  const { plan, setPlan, toast } = useApp();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  if (!plan || !hash.startsWith(INVITE)) return null;

  const close = () => navigate('/plans', { replace: true }); // takes the key out of the address
  const join = async () => {
    const key = hash.slice(INVITE.length);
    setBusy(true);
    setProblem('');
    try {
      const found = await plansApi.try(key);
      if (found.plan !== 'premium') return setProblem(t('plans.family.dead'));
      setPlanKey(key);
      setPlan(found);
      toast(t('plans.family.joined'));
      close();
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  // Accepting would replace the key of a plan this browser already has, so that is not offered.
  const taken = plan.plan !== 'free';
  return (
    <Card className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5 text-link" aria-hidden />{t('plans.family.invited')}</h2>
      <p className="text-sm text-muted">{taken ? t('plans.family.taken', { plan: t(`plans.names.${plan.plan}`) }) : t('plans.family.invitedText')}</p>
      {problem && <p role="alert" className="text-sm text-high">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        {!taken && <Button disabled={busy} onClick={() => void join()}>{t('plans.family.join')}</Button>}
        <Button variant="secondary" onClick={close}>{t(taken ? 'nav.close' : 'plans.family.decline')}</Button>
      </div>
    </Card>
  );
}
