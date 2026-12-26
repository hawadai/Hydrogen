/** Prices, the visitor's own plan, and the way back from the payment page. */
import { Check, Copy, Download, Gem, KeyRound, Minus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FamilyCard, JoinCard } from '../components/plans/Family';
import { ConfirmationDialog, ErrorState, Modal, SkeletonLoader } from '../components/ui/feedback';
import { Button, Card, cx, Input } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import type { PlansMessages } from '../locales/plans.en';
import { errorMessage } from '../services/api';
import { getPlanKey, openCheckout, orderIn, plansApi, setPlanKey, type PaidPlan, type PlanInfo, type PlanName } from '../services/plans';
import { downloadText } from '../utils/storage';

const PLANS: PlanName[] = ['free', 'standard', 'premium'];
/** What each plan includes, in the order of `plans.features`. A number of checks is filled in from the server.
 * A feature past the end of a list is not mentioned on that plan at all: Free says nothing about family sharing. */
const HAS: Record<PlanName, boolean[]> = {
  free: [true, true, true, true, false, false, false, false],
  standard: [true, true, true, true, true, true, true, true, false, false],
  premium: [true, true, true, true, true, true, true, true, true, true],
};

function KeyCard({ plan }: { plan: PlanInfo }) {
  const { t } = useTranslation();
  const { setPlan, toast } = useApp();
  const [entered, setEntered] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const key = plan.known ? getPlanKey() : '';

  const use = async () => {
    const next = entered.trim();
    setBusy(true);
    setProblem('');
    try {
      const found = await plansApi.try(next);
      if (!found.known) return setProblem(t('plans.key.unknown'));
      setPlanKey(next);
      setPlan(found);
      setEntered('');
      toast(t('plans.key.used'));
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="grid gap-6 lg:grid-cols-2">
      {key && (
        <div className="min-w-0 space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><KeyRound className="size-5 text-link" aria-hidden />{t('plans.key.title')}</h2>
          <p className="text-sm text-muted">{t('plans.key.text')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void navigator.clipboard.writeText(key).then(() => toast(t('plans.key.copied')), () => toast(t('errors.generic')))}>
              <Copy className="size-4" aria-hidden />{t('plans.key.copy')}
            </Button>
            <Button variant="secondary" onClick={() => downloadText('cybersaathi-plan-key.txt', `${t('plans.key.file')}\n\n${key}\n`)}>
              <Download className="size-4" aria-hidden />{t('plans.key.save')}
            </Button>
          </div>
        </div>
      )}
      <form
        className="min-w-0 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (entered.trim()) void use();
        }}
      >
        <h2 className="text-lg font-semibold">{t('plans.key.other')}</h2>
        {plan.plan !== 'free' && <p className="text-sm text-muted">{t('plans.key.replaces')}</p>}
        <Input label={t('plans.key.enter')} value={entered} onChange={(e) => setEntered(e.target.value)} maxLength={100} autoComplete="off" spellCheck={false} />
        {problem && <p role="alert" className="text-sm text-high">{problem}</p>}
        <Button type="submit" variant="secondary" disabled={busy || !entered.trim()}>{t('plans.key.use')}</Button>
      </form>
    </Card>
  );
}

/** Shown after eSewa sends the visitor back. The server asks eSewa itself whether the order was paid. */
function Return() {
  const { t } = useTranslation();
  const { plan, setPlan } = useApp();
  const navigate = useNavigate();
  const { step } = useParams();
  const [params] = useSearchParams();
  const note = params.get('data') ?? '';
  const [state, setState] = useState<'asking' | 'paid' | 'unknown' | { problem: string }>('asking');
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);
  const order = orderIn(note) || plan?.waiting[0] || '';

  useEffect(() => {
    if (step !== 'paid' || !plan || started.current === attempt) return;
    started.current = attempt;
    if (!order) return setState(plan.plan === 'free' ? 'unknown' : 'paid');
    setState('asking');
    plansApi.confirm(order, note).then(
      (next) => {
        setPlan(next);
        setState('paid');
        navigate('/plans/paid', { replace: true }); // takes eSewa's note out of the address
      },
      (error: unknown) => setState({ problem: errorMessage(error) }),
    );
  }, [step, plan, attempt, order, note, navigate, setPlan]);

  if (step === 'failed') return <Card><p className="font-semibold">{t('plans.return.failed')}</p><p className="mt-1 text-sm text-muted">{t('plans.return.failedText')}</p></Card>;
  if (step !== 'paid') return null;
  return (
    <Card>
      <div role="status">
        {state === 'asking' && <p className="font-semibold">{t('plans.return.asking')}</p>}
        {state === 'paid' && plan && <><p className="font-semibold text-low">{t('plans.return.paid', { plan: t(`plans.names.${plan.plan}`) })}</p><p className="mt-1 text-sm text-muted">{t('plans.return.paidText')}</p></>}
        {state === 'unknown' && <p className="font-semibold">{t('plans.return.unknown')}</p>}
      </div>
      {typeof state === 'object' && <ErrorState message={state.problem} onRetry={() => setAttempt(attempt + 1)} />}
    </Card>
  );
}

export default function Plans() {
  const { t, i18n } = useTranslation();
  const { plan, planFailed, refreshPlan, setPlan, toast } = useApp();
  const [chosen, setChosen] = useState<PaidPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [leaving, setLeaving] = useState(false);
  const date = (iso: string) => new Date(iso).toLocaleDateString(i18n.language === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const number = (n: number) => n.toLocaleString(i18n.language === 'ne' ? 'ne-NP' : 'en-IN');

  const buy = async () => {
    if (!chosen || busy) return;
    setBusy(true);
    setProblem('');
    try {
      const order = await plansApi.order(chosen);
      if (order.checkout) return openCheckout(order.checkout); // the page is left; the button stays off
      setPlan(await plansApi.confirm(order.order));
      setChosen(null);
      toast(t('plans.started', { plan: t(`plans.names.${chosen}`) }));
    } catch (error) {
      setProblem(errorMessage(error));
    }
    setBusy(false);
  };

  /** Takes the plan off this browser. The plan itself is untouched: its key still works if it was saved. */
  const backToFree = async () => {
    setLeaving(false);
    try {
      const free = await plansApi.try('');
      setPlanKey('');
      setPlan(free);
      toast(t('plans.free.done'));
    } catch (error) {
      toast(errorMessage(error));
    }
  };

  const features = t('plans.features', { returnObjects: true }) as PlansMessages['features'];
  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">{t('plans.title')}</h1>
        <p className="mt-1 max-w-2xl text-muted">{t('plans.lead')}</p>
      </header>
      {!plan ? planFailed ? <ErrorState message={t('errors.network')} onRetry={refreshPlan} /> : <SkeletonLoader lines={8} /> : (
        <>
          <JoinCard />
          <Return />
          {plan.mode !== 'esewa' && <p className="rounded-xl border border-moderate/50 bg-moderate/10 p-3 text-sm">{t(`plans.mode.${plan.mode}`)}</p>}
          {(plan.plan !== 'free' || plan.expired) && (
            <p className="font-semibold">
              {plan.expired ? t('plans.expired') : t(plan.family === 'member' ? 'plans.family.current' : 'plans.current', { plan: t(`plans.names.${plan.plan}`), date: date(plan.expires_at!) })}
            </p>
          )}
          <ul className="grid gap-4 lg:grid-cols-3">
            {PLANS.map((name) => {
              const mine = plan.plan === name;
              const limit = plan.limits[name];
              return (
                <li key={name} className={cx('glass flex flex-col rounded-2xl p-6', mine && 'ring-2 ring-[var(--accent)]')}>
                  <h2 className="flex items-center justify-between gap-2 text-lg font-semibold">
                    {t(`plans.names.${name}`)}
                    {mine && <span className="text-sm font-medium text-link">{t('plans.yours')}</span>}
                  </h2>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">{name === 'free' ? t('plans.zero') : t('plans.price', { price: number(plan.prices[name]) })}</p>
                  <p className="text-sm text-muted">{name === 'free' ? t('plans.forever') : t('plans.period', { days: number(plan.days) })}</p>
                  <ul className="mt-5 flex-1 space-y-2.5 text-sm">
                    <li className="flex gap-2 font-medium">
                      <Check className="mt-0.5 size-4 shrink-0 text-low" aria-hidden />
                      {limit === null ? t('plans.unlimited') : t('plans.daily', { limit: number(limit) })}
                    </li>
                    {features.slice(0, HAS[name].length).map((feature, i) => (
                      <li key={feature} className={cx('flex gap-2', !HAS[name][i] && 'text-muted')}>
                        {HAS[name][i] ? <Check className="mt-0.5 size-4 shrink-0 text-low" aria-hidden /> : <Minus className="mt-0.5 size-4 shrink-0" aria-hidden />}
                        <span>{!HAS[name][i] && <span className="sr-only">{t('plans.not')} </span>}{feature}</span>
                      </li>
                    ))}
                  </ul>
                  {name === 'free' && plan.plan !== 'free' && (
                    <Button className="mt-6 w-full" variant="secondary" onClick={() => setLeaving(true)}>{t('plans.free.back')}</Button>
                  )}
                  {name !== 'free' && !(plan.family === 'member' && plan.plan !== 'free') && (
                    <Button className="mt-6 w-full" variant={name === 'standard' || mine ? 'primary' : 'secondary'} disabled={name === 'standard' && plan.plan === 'premium'} onClick={() => { setProblem(''); setChosen(name); }}>
                      {name === 'standard' && plan.plan === 'premium' ? t('plans.included') : t(mine ? 'plans.renew' : 'plans.choose', { plan: t(`plans.names.${name}`) })}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {(t('plans.notes', { returnObjects: true }) as string[]).map((note) => <li key={note}>{note}</li>)}
          </ul>
          {plan.family === 'owner' && <FamilyCard size={plan.family_size} />}
          <KeyCard plan={plan} />
          <ConfirmationDialog open={leaving} title={t('plans.free.back')} message={t('plans.free.confirm')} onConfirm={() => void backToFree()} onCancel={() => setLeaving(false)} />
          <Modal open={chosen !== null} title={chosen ? t(`plans.names.${chosen}`) : ''} onClose={() => !busy && setChosen(null)}>
            {chosen && (
              <div className="space-y-4">
                <p className="text-2xl font-semibold tabular-nums">{t('plans.price', { price: number(plan.prices[chosen]) })}</p>
                <p className="text-sm">{t('plans.once', { days: number(plan.days) })}</p>
                {plan.plan === 'standard' && chosen === 'premium' && <p className="text-sm">{t('plans.upgrade')}</p>}
                <p className="text-sm text-muted">{t(`plans.pay.${plan.mode}`)}</p>
                <p className="text-sm text-muted">
                  {t('plans.agree')} <Link to="/terms" className="underline underline-offset-4">{t('site.footer.terms')}</Link>
                </p>
                {problem && <p role="alert" className="text-sm text-high">{problem}</p>}
                <Button data-autofocus className="w-full" disabled={busy} onClick={() => void buy()}>
                  <Gem className="size-4" aria-hidden />
                  {t(busy ? 'plans.busy' : `plans.go.${plan.mode}`)}
                </Button>
              </div>
            )}
          </Modal>
        </>
      )}
    </div>
  );
}
