/** Guided help: emergency steps, scam check, data breach, removal, recovery, reporting and lessons. */
import { Banknote, Download, Eraser, FileText, FileWarning, FolderOpen, ImagePlus, ListChecks, Lock, Plus, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { assistantApi, newId, type ComplaintKind, type RemovalStatus, type RiskCard as Risk } from '../../services/assistant';
import { EMAIL_SOURCES, groupBySite, lookupSource, NoChecksLeft, RateLimited, startCheck, type EmailSource, type SourceResult } from '../../services/breaches';
import { downloadText } from '../../utils/storage';
import { Button, cx, Input, Select, Textarea } from '../ui/primitives';
import { BREACH, BUREAU, EVIDENCE, LEAKED, LESSONS, RECOVER, RECOVER_THEN, REMOVE, REMOVE_NOTE, REPORT_STEPS, RESCUE, TEMPLATE, type Guide, type RemoveId, type RescueId } from './guides';
import { Block, Calls, Choice, Contacts, CopyButton, Fold, Links, NoPromise, RiskCard, Steps, Tick } from './parts';
import { problemText, smaller, useSathi } from './state';
import { digits, pick, W, type Pair } from './words';

const T = {
  rescueLead: ['This was not your fault. What happened?', 'यो तपाईंको गल्ती होइन। के भयो?'],
  now: ['Do this now', 'अहिले नै गर्नुहोस्'],
  then: ['Then', 'त्यसपछि'],
  wallet: ['Call your bank or wallet on the number in its app or on your card.', 'बैंक वा वालेटलाई उसको एप वा कार्डमा भएको नम्बरमा फोन गर्नुहोस्।'],
  prepare: ['Prepare a complaint', 'उजुरी तयार गर्नुहोस्'],
  scamLabel: ['Paste the message or link', 'सन्देश वा लिंक टाँस्नुहोस्'],
  scamHint: ['Do not open the link.', 'लिंक नखोल्नुहोस्।'],
  scamGo: ['Check it', 'जाँच गर्नुहोस्'],
  scamBusy: ['Checking…', 'जाँच हुँदैछ…'],
  scamAgain: ['Check something else', 'अर्को जाँच्नुहोस्'],
  scamCounts: ['Uses one free message.', 'एउटा निःशुल्क सन्देश लाग्छ।'],
  breachTitle: ['Data Breach Recovery Assistant', 'डेटा लिक सहायक'],
  breachEmail: ['Your email address', 'तपाईंको इमेल'],
  breachNote: ['Sent to XposedOrNot and, through our server, to other leak lists. We do not keep it. Never type your password here.', 'XposedOrNot र हाम्रो सर्भर हुँदै अन्य लिक सूचीमा पठाइन्छ। हामी राख्दैनौँ। यहाँ पासवर्ड नलेख्नुहोस्।'],
  breachGo: ['Check my email', 'मेरो इमेल जाँच्नुहोस्'],
  breachAsking: ['Asked {n} of {m} sources…', '{m} मध्ये {n} स्रोत सोधियो…'],
  breachFound: ['Found in {n} leaks', '{n} लिकमा भेटियो'],
  breachSome: ['This email appears in leaked data. The source did not name the site.', 'यो इमेल लिक भएको डेटामा छ। स्रोतले साइटको नाम दिएन।'],
  breachNone: ['Not found in the leaks these sources know. That is good, but no list is complete.', 'यी स्रोतलाई थाहा भएका लिकमा भेटिएन। राम्रो कुरा हो, तर कुनै सूची पूर्ण हुँदैन।'],
  breachFail: ['None of the sources answered, so there is no result. Try again later or use Have I Been Pwned.', 'कुनै स्रोतले जवाफ दिएन, त्यसैले नतिजा छैन। पछि फेरि प्रयास गर्नुहोस् वा Have I Been Pwned हेर्नुहोस्।'],
  breachPart: ['{n} sources did not answer.', '{n} स्रोतले जवाफ दिएन।'],
  breachBad: ['Enter a full email address.', 'पूरा इमेल ठेगाना लेख्नुहोस्।'],
  breachLimit: ['Too many checks right now. Wait a minute and try again.', 'अहिले धेरै जाँच भयो। एक मिनेटपछि फेरि प्रयास गर्नुहोस्।'],
  breachRisk: ['What this means for you', 'तपाईंका लागि यसको अर्थ'],
  breachList: ['If it leaked, do this', 'लिक भएको भए यो गर्नुहोस्'],
  breachSaved: ['{n} of {m} done. Your progress is kept; no password or email is.', '{m} मध्ये {n} सकियो। प्रगति राखिन्छ, पासवर्ड वा इमेल राखिँदैन।'],
  breachFree: ['See if your email is in a known leak.', 'तपाईंको इमेल लिकमा छ कि हेर्नुहोस्।'],
  breachPage: ['Open Data Breach Check', 'डेटा चुहावट जाँच खोल्नुहोस्'],
  more: ['and {n} more', 'र थप {n}'],
  removeTitle: ['Remove My Data', 'मेरो व्यक्तिगत विवरण हटाउनुहोस्'],
  removeLead: ['Where is your information?', 'तपाईंको विवरण कहाँ छ?'],
  letter: ['Removal request letter', 'हटाउने अनुरोध पत्र'],
  letterWhat: ['What should be removed?', 'के हटाउनुपर्‍यो?'],
  letterWhere: ['Page address or company', 'पृष्ठको ठेगाना वा कम्पनी'],
  letterWarn: ['Do not write the number or ID itself here. Say “my phone number”.', 'यहाँ नम्बर वा परिचयपत्र नै नलेख्नुहोस्। “मेरो फोन नम्बर” भन्नुहोस्।'],
  track: ['Save to my requests', 'मेरो अनुरोधमा राख्नुहोस्'],
  trackSaved: ['Saved to your requests.', 'तपाईंको अनुरोधमा राखियो।'],
  tracked: ['My requests', 'मेरा अनुरोध'],
  trackedNone: ['Requests you save appear here, so you can follow them up.', 'तपाईंले राखेका अनुरोध यहाँ देखिन्छन्।'],
  trackLocked: ['Request letters and the tracker', 'अनुरोध पत्र र ट्र्याकर'],
  del: ['Delete', 'मेटाउनुहोस्'],
  state: ['Status', 'अवस्था'],
  recoverLead: ['Which account?', 'कुन अकाउन्ट?'],
  recoverOther: ['Another account', 'अर्को अकाउन्ट'],
  recoverFirst: ['Get back in', 'खाता फिर्ता लिनुहोस्'],
  recoverThen: ['When you are back in', 'भित्र पसेपछि'],
  reportTitle: ['Nepal Cybercrime Reporting Center', 'नेपाल साइबर अपराध उजुरी केन्द्र'],
  reportNote: ['We are not the police and cannot file it for you.', 'हामी प्रहरी होइनौँ, तपाईंका लागि उजुरी दर्ता गर्न सक्दैनौँ।'],
  reportHow: ['How to report', 'उजुरी कसरी दिने'],
  reportEvidence: ['What to bring', 'के-के चाहिन्छ'],
  reportChecked: ['Numbers checked 27 December 2026.', 'नम्बर २७ डिसेम्बर २०२६ मा जाँचिएको।'],
  reportPage: ['Bureau contact page', 'ब्यूरोको सम्पर्क पृष्ठ'],
  cKind: ['What is it about?', 'के बारेमा हो?'],
  cStory: ['What happened, in your own words?', 'के भयो, आफ्नै शब्दमा लेख्नुहोस्'],
  cStoryHint: ['Start from the beginning. Leave out passwords, OTPs, PINs and full card numbers.', 'सुरुदेखि लेख्नुहोस्। पासवर्ड, OTP, PIN र पूरा कार्ड नम्बर नलेख्नुहोस्।'],
  cWhen: ['When?', 'कहिले?'],
  cWhere: ['Where? (Facebook, phone, website)', 'कहाँ? (Facebook, फोन, वेबसाइट)'],
  cAmount: ['Money lost, if any', 'गएको रकम, भए'],
  cTransaction: ['Transaction ID, if any', 'कारोबार ID, भए'],
  cSuspect: ['Their number, link or account name', 'उसको नम्बर, लिंक वा खाताको नाम'],
  cGo: ['Write the draft', 'मस्यौदा लेख्नुहोस्'],
  cBusy: ['Writing…', 'लेख्दैछ…'],
  cShort: ['Write a little more about what happened.', 'के भयो अलि विस्तारमा लेख्नुहोस्।'],
  cDraft: ['Your draft. Read it, correct it, and fill in the [ ] parts yourself. Nothing has been sent.', 'तपाईंको मस्यौदा। पढ्नुहोस्, सच्याउनुहोस् र [ ] भएका ठाउँ आफैँ भर्नुहोस्। केही पठाइएको छैन।'],
  cDownload: ['Download', 'डाउनलोड'],
  cEdit: ['Change the details', 'विवरण बदल्नुहोस्'],
  cEmail: ['To email it, copy the draft, open your email and attach your evidence. You press send yourself.', 'इमेल गर्न मस्यौदा कपी गर्नुहोस्, आफ्नो इमेल खोल्नुहोस् र प्रमाण राख्नुहोस्। पठाउने तपाईं आफैँले हो।'],
  learnDone: ['I understand this', 'मैले बुझेँ'],
  learnMore: ['Practise in the Learn section', 'सिक्ने खण्डमा अभ्यास गर्नुहोस्'],
} as const satisfies Record<string, Pair>;
const KINDS: Record<ComplaintKind, Pair> = {
  money: ['Online money fraud', 'अनलाइन आर्थिक ठगी'], account: ['Hacked account', 'ह्याक भएको खाता'], fake_profile: ['Fake profile', 'नक्कली प्रोफाइल'],
  blackmail: ['Blackmail or private pictures', 'ब्ल्याकमेल वा निजी तस्बिर'], leak: ['Leaked personal information', 'लिक भएको विवरण'], other: ['Something else', 'अन्य'],
};
const STATUS: Record<RemovalStatus, Pair> = {
  prepared: ['Request prepared', 'अनुरोध तयार'], submitted: ['Request submitted', 'अनुरोध पठाइयो'], waiting: ['Awaiting response', 'जवाफ पर्खँदै'],
  follow_up: ['Follow-up required', 'फेरि सोध्नुपर्ने'], confirmed: ['Removal confirmed', 'हटाइएको पुष्टि'],
};

function useText() {
  const { lang } = useSathi();
  return (word: keyof typeof T, values: Record<string, number> = {}) => pick(T[word], lang).replace(/\{(\w)\}/g, (_, name: string) => digits(values[name] ?? '', lang));
}

// ---------------------------------------------------------------- emergency
export function Rescue() {
  const { lang, about, go } = useSathi();
  const t = useText();
  const top = useRef<HTMLDivElement>(null);
  const guide: Guide | undefined = RESCUE[about as RescueId];
  useEffect(() => void top.current?.scrollIntoView({ block: 'nearest' }), [about]);
  if (!guide) {
    return (
      <div ref={top} className="space-y-3">
        <p className="font-medium">{t('rescueLead')}</p>
        <div className="grid gap-2">{(Object.keys(RESCUE) as RescueId[]).map((id) => <Choice key={id} icon={RESCUE[id].icon} onClick={() => go('rescue', id)}>{pick(RESCUE[id].name, lang)}</Choice>)}</div>
        <Calls />
      </div>
    );
  }
  return (
    <div ref={top} className="space-y-3">
      <h3 className="flex items-center gap-2.5 text-lg font-semibold"><guide.icon className="size-5 shrink-0 text-link" aria-hidden />{pick(guide.name, lang)}</h3>
      {guide.note && <p className="rounded-2xl bg-raised p-3 text-sm font-medium">{pick(guide.note, lang)}</p>}
      <Block title={t('now')} className="border-high/50!"><Steps steps={guide.now} /></Block>
      {guide.wallet && <p className="px-1 text-sm text-muted">{t('wallet')}</p>}
      <Contacts short />
      <Fold title={t('then')} icon={ListChecks}><Steps steps={guide.then} from={guide.now.length + 1} /><div className="mt-3"><Links links={guide.links} /></div></Fold>
      <Choice icon={FileText} onClick={() => go('report', 'prepare')}>{t('prepare')}</Choice>
      <NoPromise />
    </div>
  );
}

// ---------------------------------------------------------------- scam check
export function Scam() {
  const { lang, me, can, need, w, go, refresh, setNotice, toast } = useSathi();
  const t = useText();
  const [text, setText] = useState('');
  const [picture, setPicture] = useState<File | null>(null);
  const [card, setCard] = useState<Risk | null>(null);
  const [state, setState] = useState<'ready' | 'busy'>('ready');
  const [problem, setProblem] = useState('');
  const stop = useRef<AbortController | null>(null);
  const id = useRef(newId());
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!card) return;
    result.current?.focus({ preventScroll: true });
    result.current?.scrollIntoView({ block: 'nearest' });
  }, [card]);

  const check = async (event: FormEvent) => {
    event.preventDefault();
    if (state === 'busy' || (!text.trim() && !picture)) return;
    if (me?.left === 0) return setNotice('limit');
    setState('busy');
    setProblem('');
    stop.current = new AbortController();
    try {
      setCard(await assistantApi.check(id.current, text.trim(), picture && (await smaller(picture)), lang, stop.current.signal));
      id.current = newId();
      void refresh();
    } catch (error) {
      if (!stop.current.signal.aborted) setProblem(problemText(error, lang));
    } finally {
      setState('ready');
    }
  };
  if (card) {
    return (
      <div ref={result} tabIndex={-1} className="space-y-3 outline-none">
        <RiskCard card={card} />
        {card.report && <Choice icon={FileWarning} onClick={() => go('report')}>{pick(T.reportHow, lang)}</Choice>}
        {card.report && <Choice icon={Banknote} onClick={() => go('rescue')}>{pick(['I already answered or paid', 'मैले जवाफ दिइसकेँ वा पैसा पठाइसकेँ'], lang)}</Choice>}
        <Button variant="secondary" className="w-full" onClick={() => {
          setCard(null);
          setText('');
          setPicture(null);
        }}>{t('scamAgain')}</Button>
      </div>
    );
  }
  return (
    <form onSubmit={(event) => void check(event)} className="space-y-3">
      <Textarea label={t('scamLabel')} hint={t('scamHint')} value={text} onChange={(event) => setText(event.target.value)} maxLength={5000} />
      {picture ? (
        <div className="flex items-center gap-2 rounded-2xl bg-raised px-3 py-1 text-sm"><ImagePlus className="size-4 shrink-0 text-link" aria-hidden /><span className="min-w-0 flex-1 truncate">{picture.name}</span><button type="button" className="sathi-icon" aria-label={w('remove')} onClick={() => setPicture(null)}><Trash2 className="size-4" aria-hidden /></button></div>
      ) : (
        <label className={cx('flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-line px-4 text-sm font-medium hover:border-electric', 'focus-within:outline-2 focus-within:outline-electric')}>
          <ImagePlus className="size-5 shrink-0 text-link" strokeWidth={1.75} aria-hidden /><span className="flex-1">{w('picture')}</span>{!can('screenshot') && <span className="flex items-center gap-1 text-xs text-muted"><Lock className="size-3.5" aria-hidden />{w('locked')}</span>}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onClick={(event) => {
            if (!need('screenshot')) event.preventDefault();
          }} onChange={(event) => {
            const file = event.target.files?.[0];
            if (file && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) toast(w('ePicture'));
            else setPicture(file ?? null);
          }} />
        </label>
      )}
      {picture && <p className="text-xs text-muted">{w('pictureNote')}</p>}
      {problem && <p role="alert" className="rounded-2xl border border-high/40 bg-high/8 p-3 text-sm">{problem}</p>}
      <Button type="submit" className="w-full" disabled={state === 'busy' || (!text.trim() && !picture)}>{t(state === 'busy' ? 'scamBusy' : 'scamGo')}</Button>
      {me?.limit != null && <p className="text-center text-xs text-muted">{t('scamCounts')}</p>}
    </form>
  );
}

// ---------------------------------------------------------------- data breach
type Found = Partial<Record<EmailSource, SourceResult | 'failed'>>;
export function Breach() {
  const { lang, can, record, hide, setNotice, go } = useSathi();
  const t = useText();
  const [email, setEmail] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [problem, setProblem] = useState('');
  const run = useRef(0);
  useEffect(() => () => void run.current++, []);
  const HIBP = RESCUE.leak.links[1];
  const full = can('tracker');
  const done = BREACH.filter((_, i) => record.ticks[`breach.${i}`]).length;

  const check = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(address)) return setProblem(t('breachBad'));
    const mine = ++run.current;
    setProblem('');
    setFound({});
    try {
      const ticket = await startCheck(address);
      if (mine !== run.current) return;
      if (ticket.wait) await new Promise((next) => window.setTimeout(next, ticket.wait * 1000));
      for (const source of EMAIL_SOURCES) {
        lookupSource(source, address, ticket).catch(() => 'failed' as const).then((result) => mine === run.current && setFound((old) => ({ ...old, [source]: result })));
      }
    } catch (error) {
      if (mine !== run.current) return;
      setFound(null);
      if (error instanceof NoChecksLeft) setNotice('advanced_check');
      else setProblem(error instanceof RateLimited ? t('breachLimit') : pick(W.eNetwork, lang));
    }
  };

  const checklist = (
    <Fold title={t('breachList')} icon={ListChecks} open={full && done > 0}>
      {full ? (
        <>
          <p className="text-xs text-muted">{t('breachSaved', { n: done, m: BREACH.length })}</p>
          <span aria-hidden className="my-2 block h-1.5 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-electric transition-[width] duration-300" style={{ width: `${(done / BREACH.length) * 100}%` }} /></span>
          {BREACH.map((step, i) => <Tick key={i} id={`breach.${i}`}>{pick(step, lang)}</Tick>)}
        </>
      ) : <Steps steps={BREACH} />}
    </Fold>
  );
  if (!full) {
    return (
      <div className="space-y-3">
        <p className="font-medium">{t('breachFree')}</p>
        <Link to="/breach-check" onClick={hide} className="flex min-h-12 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary">{t('breachPage')}</Link>
        {checklist}
      </div>
    );
  }

  const results = found && EMAIL_SOURCES.flatMap((source) => (found[source] ? [found[source]] : []));
  const asked = results?.length ?? 0;
  const answered = found ? EMAIL_SOURCES.flatMap((source) => {
    const result = found[source];
    return result && result !== 'failed' && !result.skipped ? [{ source, ...result }] : [];
  }) : [];
  const over = found !== null && asked === EMAIL_SOURCES.length;
  const silent = results?.filter((result) => result === 'failed').length ?? 0;
  const groups = groupBySite(answered);
  const unnamed = answered.some((result) => result.flagged || result.hidden || result.pastes);
  const kinds = [...groups.flatMap((group) => group.rows.flatMap((row) => row.data ?? [])), ...answered.flatMap((result) => result.fields ?? [])].join(' ');
  return (
    <div className="space-y-3">
      <form onSubmit={(event) => void check(event)} className="space-y-3" noValidate>
        <Input label={t('breachEmail')} hint={t('breachNote')} type="email" autoComplete="email" inputMode="email" value={email} onChange={(event) => {
          run.current++;
          setEmail(event.target.value);
          setFound(null);
          setProblem('');
        }} />
        {problem && <p role="alert" className="text-sm text-high">{problem}</p>}
        <Button type="submit" className="w-full" disabled={found !== null && !over}>{t('breachGo')}</Button>
      </form>
      {found && (
        <div role="status" className="space-y-3">
          {!over && <p className="text-sm text-muted">{t('breachAsking', { n: asked, m: EMAIL_SOURCES.length })}</p>}
          {groups.length > 0 && (
            <Block title={t('breachFound', { n: groups.length })} className="border-high/50!">
              <ul className="space-y-2 text-sm">
                {groups.slice(0, 8).map((group) => {
                  const data = [...new Set(group.rows.flatMap((row) => row.data ?? []))];
                  return <li key={group.key}><strong className="break-words">{group.key}</strong>{group.latest && <span className="text-muted"> ({group.latest.slice(0, 10)})</span>}{data.length > 0 && <span className="block text-muted">{data.slice(0, 8).join(', ')}</span>}</li>;
                })}
              </ul>
              {groups.length > 8 && <p className="mt-2 text-sm text-muted">{t('more', { n: groups.length - 8 })}</p>}
              <Link to="/breach-check" onClick={hide} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-link underline underline-offset-4">{t('breachPage')}</Link>
            </Block>
          )}
          {over && !groups.length && (silent === EMAIL_SOURCES.length || !answered.length ? <p className="text-sm">{t('breachFail')}</p> : <p className="text-sm font-medium">{t(unnamed ? 'breachSome' : 'breachNone')}</p>)}
          {over && silent > 0 && answered.length > 0 && <p className="text-xs text-muted">{t('breachPart', { n: silent })}</p>}
          {over && (groups.length > 0 || unnamed) && LEAKED.some(({ match }) => match.test(kinds)) && (
            <Block title={t('breachRisk')}><ul className="list-disc space-y-1.5 pl-5 text-sm">{LEAKED.filter(({ match }) => match.test(kinds)).map(({ risk }) => <li key={risk[0]}>{pick(risk, lang)}</li>)}</ul></Block>
          )}
        </div>
      )}
      {checklist}
      <Links links={[HIBP]} />
      <Choice icon={Eraser} onClick={() => go('remove')}>{t('removeTitle')}</Choice>
    </div>
  );
}

// ---------------------------------------------------------------- remove my data
export function Remove() {
  const { lang, can, need, w, record, change, toast } = useSathi();
  const t = useText();
  const [open, setOpen] = useState<RemoveId | null>(null);
  const [what, setWhat] = useState('');
  const [where, setWhere] = useState('');
  const [written, setWritten] = useState(lang);
  const today = () => new Date().toLocaleDateString('en-CA');
  const letter = TEMPLATE[written](what.trim(), where.trim());
  const guide = open && REMOVE[open];

  const track = () => {
    if (record.removals.length >= 50) return;
    change({ removals: [{ id: newId(), what: what.trim().slice(0, 160) || pick(REMOVE[open ?? 'website'].name, lang), where: where.trim().slice(0, 300), status: 'prepared', updated: today() }, ...record.removals] });
    toast(t('trackSaved'));
    setWhat('');
    setWhere('');
  };
  return (
    <div className="space-y-3">
      <p className="font-medium">{t('removeLead')}</p>
      <div className="grid gap-2">
        {(Object.keys(REMOVE) as RemoveId[]).map((id) => (
          <div key={id}>
            <Choice onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id} className={cx(open === id && 'border-electric!')}>{pick(REMOVE[id].name, lang)}</Choice>
            {open === id && guide && <div className="space-y-2 px-2 py-3"><Steps steps={guide.steps} /><Links links={guide.links} /></div>}
          </div>
        ))}
      </div>
      {can('tracker') ? (
        <>
          <Fold title={t('letter')} icon={FileText}><div className="space-y-3">
            <Input label={t('letterWhat')} hint={t('letterWarn')} value={what} maxLength={160} onChange={(event) => setWhat(event.target.value)} />
            <Input label={t('letterWhere')} value={where} maxLength={300} onChange={(event) => setWhere(event.target.value)} />
            <Tongues value={written} change={setWritten} />
            <pre lang={written} className="sathi-scroll max-h-52 whitespace-pre-wrap rounded-xl bg-raised p-3 font-sans text-sm">{letter}</pre>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={letter} label={w('copy')} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold" />
              <Button variant="secondary" onClick={track}><Plus className="size-4" aria-hidden />{t('track')}</Button>
            </div>
          </div></Fold>
          <Fold title={record.removals.length ? `${t('tracked')} (${digits(record.removals.length, lang)})` : t('tracked')} icon={ListChecks}>
            {record.removals.length === 0 && <p className="text-sm text-muted">{t('trackedNone')}</p>}
            <ul className="space-y-3">
              {record.removals.map((item) => (
                <li key={item.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                  <div className="flex items-start gap-2 text-sm">
                    <p className="min-w-0 flex-1"><strong className="break-words">{item.what}</strong>{item.where && <span className="block break-all text-muted">{item.where}</span>}<span className="text-xs text-muted">{digits(item.updated, lang)}</span></p>
                    <button type="button" className="sathi-icon text-muted" aria-label={`${t('del')}: ${item.what}`} onClick={() => change({ removals: record.removals.filter((other) => other.id !== item.id) })}><Trash2 className="size-4" aria-hidden /></button>
                  </div>
                  <Select label={t('state')} value={item.status} options={(Object.keys(STATUS) as RemovalStatus[]).map((value) => ({ value, label: pick(STATUS[value], lang) }))} onChange={(event) => change({ removals: record.removals.map((other) => (other.id === item.id ? { ...other, status: event.target.value as RemovalStatus, updated: today() } : other)) })} />
                </li>
              ))}
            </ul>
          </Fold>
        </>
      ) : <Choice icon={FileText} locked={w('locked')} onClick={() => need('tracker')}>{t('trackLocked')}</Choice>}
      <p className="px-1 text-xs text-muted">{pick(REMOVE_NOTE, lang)}</p>
    </div>
  );
}

function Tongues({ value, change }: { value: 'en' | 'ne'; change: (lang: 'en' | 'ne') => void }) {
  const { w } = useSathi();
  return (
    <div role="group" aria-label={w('language')} className="flex w-fit rounded-full border border-line p-0.5 text-sm font-semibold">
      {(['en', 'ne'] as const).map((lang) => <button key={lang} type="button" lang={lang} aria-pressed={value === lang} onClick={() => change(lang)} className={cx('min-h-10 cursor-pointer rounded-full px-4', value === lang && 'bg-primary text-on-primary')}>{lang === 'en' ? 'English' : 'नेपाली'}</button>)}
    </div>
  );
}

// ---------------------------------------------------------------- hacked account
export function Recover() {
  const { lang } = useSathi();
  const t = useText();
  const [open, setOpen] = useState<keyof typeof RECOVER | null>(null);
  const guide = open && RECOVER[open];
  if (!guide) {
    return (
      <div className="space-y-3">
        <p className="font-medium">{t('recoverLead')}</p>
        <div className="grid gap-2">{(Object.keys(RECOVER) as (keyof typeof RECOVER)[]).map((id) => <Choice key={id} onClick={() => setOpen(id)}>{RECOVER[id].name}</Choice>)}</div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">{guide.name}</h3>
      <Block title={t('recoverFirst')} className="border-electric/60!"><p className="text-sm">{pick(guide.first, lang)}</p><Links links={guide.links} />{open === 'money' && <div className="mt-3"><Contacts short /></div>}</Block>
      <Fold title={t('recoverThen')} icon={ListChecks}><Steps steps={RECOVER_THEN} /></Fold>
      <Choice icon={Undo2} onClick={() => setOpen(null)}>{t('recoverOther')}</Choice>
      <NoPromise />
    </div>
  );
}

// ---------------------------------------------------------------- reporting
export function Report() {
  const { lang, about } = useSathi();
  const t = useText();
  const complaint = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (about === 'prepare') complaint.current?.scrollIntoView({ block: 'start' });
  }, [about]);
  return (
    <div className="space-y-3">
      <Contacts />
      <Fold title={t('reportHow')} icon={ListChecks}>
        <ol className="space-y-3 pt-1">{REPORT_STEPS.map(({ title, text }, i) => <li key={title[0]} className="flex gap-3 text-sm"><span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs font-semibold">{digits(i + 1, lang)}</span><span className="min-w-0 flex-1"><strong className="block">{pick(title, lang)}</strong>{pick(text, lang)}</span></li>)}</ol>
      </Fold>
      <Fold title={t('reportEvidence')} icon={FolderOpen}><ul className="list-disc space-y-1.5 pl-5 pt-1 text-sm">{EVIDENCE.map((item) => <li key={item[0]}>{pick(item, lang)}</li>)}</ul></Fold>
      <Fold ref={complaint} title={t('prepare')} icon={FileText} open={about === 'prepare'}><Complaint /></Fold>
      <p className="px-1 text-xs text-muted">{t('reportNote')} {t('reportChecked')} <a href={BUREAU.contact} target="_blank" rel="noopener noreferrer" className="text-link underline">{t('reportPage')}</a></p>
    </div>
  );
}

function Complaint() {
  const { lang, can, need, w } = useSathi();
  const t = useText();
  const [form, setForm] = useState({ kind: 'money' as ComplaintKind, story: '', when: '', where: '', amount: '', transaction: '', suspect: '' });
  const [draft, setDraft] = useState<{ en: string; ne: string; note: string } | null>(null);
  const [written, setWritten] = useState(lang);
  const [state, setState] = useState<'ready' | 'busy'>('ready');
  const [problem, setProblem] = useState('');
  if (!can('complaint')) return <div className="pt-1"><Choice icon={FileText} locked={w('locked')} onClick={() => need('complaint')}>{t('prepare')}</Choice></div>;
  const field = (name: keyof typeof form, label: string, max: number) => <Input label={label} value={form[name]} maxLength={max} onChange={(event) => setForm({ ...form, [name]: event.target.value })} />;
  const write = async (event: FormEvent) => {
    event.preventDefault();
    if (form.story.trim().length < 10) return setProblem(t('cShort'));
    setState('busy');
    setProblem('');
    try {
      setDraft(await assistantApi.complaint(form, lang));
    } catch (error) {
      setProblem(problemText(error, lang));
    } finally {
      setState('ready');
    }
  };
  if (draft) {
    return (
      <div className="space-y-3 pt-1">
        <p className="rounded-xl bg-raised p-3 text-sm font-medium">{t('cDraft')}</p>
        {draft.note && <p className="text-sm text-moderate">{draft.note}</p>}
        <Tongues value={written} change={setWritten} />
        <Textarea label={t('prepare')} lang={written} value={draft[written]} onChange={(event) => setDraft({ ...draft, [written]: event.target.value })} className="min-h-72 text-sm!" />
        <div className="flex flex-wrap gap-2">
          <CopyButton text={draft[written]} label={w('copy')} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold" />
          <Button variant="secondary" onClick={() => downloadText(`complaint-${written}.txt`, draft[written])}><Download className="size-4" aria-hidden />{t('cDownload')}</Button>
          <Button variant="ghost" onClick={() => setDraft(null)}>{t('cEdit')}</Button>
        </div>
        <p className="text-xs text-muted">{t('cEmail')}</p>
      </div>
    );
  }
  return (
    <form onSubmit={(event) => void write(event)} className="space-y-3 pt-1">
      <Select label={t('cKind')} value={form.kind} options={(Object.keys(KINDS) as ComplaintKind[]).map((value) => ({ value, label: pick(KINDS[value], lang) }))} onChange={(event) => setForm({ ...form, kind: event.target.value as ComplaintKind })} />
      <Textarea label={t('cStory')} hint={t('cStoryHint')} value={form.story} maxLength={3000} onChange={(event) => setForm({ ...form, story: event.target.value })} />
      {field('when', t('cWhen'), 60)}
      {field('where', t('cWhere'), 120)}
      {form.kind === 'money' && field('amount', t('cAmount'), 40)}
      {form.kind === 'money' && field('transaction', t('cTransaction'), 80)}
      {field('suspect', t('cSuspect'), 300)}
      {problem && <p role="alert" className="text-sm text-high">{problem}</p>}
      <Button type="submit" className="w-full" disabled={state === 'busy'}><FileText className="size-4" aria-hidden />{t(state === 'busy' ? 'cBusy' : 'cGo')}</Button>
    </form>
  );
}

// ---------------------------------------------------------------- lessons
export function Learn() {
  const { lang, hide } = useSathi();
  const t = useText();
  return (
    <div className="space-y-3">
      {LESSONS.map(({ icon, name, points }, i) => (
        <Fold key={name[0]} icon={icon} title={pick(name, lang)}>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">{points.map((point) => <li key={point[0]}>{pick(point, lang)}</li>)}</ul>
          <Tick id={`learn.${i}`}>{t('learnDone')}</Tick>
        </Fold>
      ))}
      <Link to="/academy" onClick={hide} className="flex min-h-11 items-center justify-center text-sm font-medium text-link">{t('learnMore')}</Link>
    </div>
  );
}
