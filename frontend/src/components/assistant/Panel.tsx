/** The Cyber Sathi window: header, screens, and the small notices about plans and the microphone. */
import { ArrowLeft, Settings2, Siren, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { planFor } from '../../services/assistant';
import { Modal } from '../ui/feedback';
import { Button } from '../ui/primitives';
import { Chat, Countdown, More } from './Chat';
import { Mascot } from './Mascot';
import { ScoreView } from './ScoreView';
import { SettingsView } from './SettingsView';
import { SathiProvider, useSathi, type View } from './state';
import { Talk } from './Talk';
import { Breach, Learn, Recover, Remove, Report, Rescue, Scam } from './Tools';
import { ACTION_NAMES, pick, W, type Pair } from './words';

const TITLES: Record<Exclude<View, 'chat'>, Pair> = { ...ACTION_NAMES, talk: W.voiceMode, settings: W.settings, more: W.more };
const SCREENS: Record<Exclude<View, 'chat'>, () => ReactNode> = {
  rescue: Rescue, scam: Scam, breach: Breach, report: Report, recover: Recover, remove: Remove, score: ScoreView, learn: Learn, talk: Talk, settings: SettingsView, more: More,
};

function Header() {
  const { w, me, failed, online, lang, view, go, hide, speaker, turns } = useSathi();
  const trouble = !online ? 'offline' : failed ? 'eNetwork' : me && !me.available ? 'unavailable' : null;
  const started = turns.length > 0;
  return (
    <header className="sathi-head flex items-center gap-1 px-3 py-2.5">
      {view === 'chat' ? <Mascot className="ml-1 mr-1.5 size-8 shrink-0" /> : (
        <button type="button" className="sathi-icon" onClick={() => go('chat')} aria-label={w('back')} title={w('back')}><ArrowLeft className="size-5" aria-hidden /></button>
      )}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[0.9375rem] font-semibold tracking-tight">{view === 'chat' ? w('name') : pick(TITLES[view], lang)}</h2>
        <p role="status" className={trouble ? 'truncate text-xs text-moderate' : 'sr-only'}>{trouble ? w(trouble) : me ? w('online') : w('connecting')}</p>
      </div>
      {view !== 'rescue' && (view !== 'chat' || started) && (
        <button type="button" onClick={() => go('rescue')} title={w('emergency')} aria-label={w('emergency')} className="sathi-help inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-full px-2 text-[0.8125rem] font-medium text-high transition-colors hover:bg-high/12"><Siren className="size-5 min-[24rem]:max-[27rem]:hidden" strokeWidth={1.75} aria-hidden /><span className="max-[24rem]:sr-only">{w('emergencyShort')}</span></button>
      )}
      {view === 'chat' && <button type="button" className="sathi-icon text-muted" onClick={() => go('settings')} aria-label={w('settings')} title={w('settings')}><Settings2 className="size-5" strokeWidth={1.75} aria-hidden /></button>}
      <button type="button" className="sathi-icon text-muted" onClick={() => {
        speaker.stop();
        hide();
      }} aria-label={w('close')} title={w('close')}><X className="size-5" strokeWidth={1.75} aria-hidden /></button>
    </header>
  );
}

function Notices() {
  const { notice, closeNotice, w, go, hide, fresh, lang } = useSathi();
  const navigate = useNavigate();
  if (!notice) return null;
  const close = () => closeNotice();
  const plans = () => {
    close();
    hide();
    navigate('/plans');
  };
  if (notice === 'mic') {
    return (
      <Modal open title={w('micTitle')} onClose={close}>
        <p className="text-sm">{w('micText')}</p>
        <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={close}>{w('notNow')}</Button><Button data-autofocus onClick={() => closeNotice(true)}>{w('micYes')}</Button></div>
      </Modal>
    );
  }
  if (notice === 'fresh') {
    return (
      <Modal open title={w('fresh')} onClose={close}>
        <p className="text-sm">{w('freshSure')}</p>
        <div className="mt-4 flex justify-end gap-2"><Button variant="ghost" onClick={close}>{w('no')}</Button><Button data-autofocus onClick={() => {
          close();
          fresh();
        }}>{w('yes')}</Button></div>
      </Modal>
    );
  }
  const limit = notice === 'limit';
  const premiumOnly = !limit && planFor(notice) === 'premium';
  const text = limit ? 'limitText' : premiumOnly ? 'lockPremium' : notice === 'voice' ? 'lockVoice' : 'lockOther';
  const [before, after] = pick(W.again, lang).split('{t}');
  return (
    <Modal open title={w(limit ? 'limitTitle' : 'lockTitle')} onClose={close}>
      <p className="text-[0.9375rem] text-muted">{limit && <>{before}<Countdown />{after} </>}{w(text)}</p>
      <div className="mt-5 grid gap-2">
        <Button data-autofocus onClick={plans}>{w('plans')}</Button>
        {limit && <Button variant="danger" onClick={() => {
          close();
          go('rescue');
        }}><Siren className="size-4" aria-hidden />{w('emergency')}</Button>}
      </div>
    </Modal>
  );
}

function Window() {
  const { open, hide, view, about, go, w, lang } = useSathi();
  const box = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const phone = () => matchMedia('(width < 40rem) or (height < 32rem)').matches;

  // The part of the screen the keyboard leaves free.
  useEffect(() => {
    const seen = window.visualViewport;
    if (!open || !seen) return;
    const fit = () => {
      box.current?.style.setProperty('--seen', `${seen.height}px`);
      box.current?.style.setProperty('--seen-top', `${seen.offsetTop}px`);
    };
    fit();
    seen.addEventListener('resize', fit);
    seen.addEventListener('scroll', fit);
    return () => {
      seen.removeEventListener('resize', fit);
      seen.removeEventListener('scroll', fit);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    // the writing box on computers; on phones that would bring up the keyboard before anything was read
    const target = phone() || matchMedia('(pointer: coarse)').matches ? box.current : box.current?.querySelector<HTMLElement>('textarea');
    target?.focus({ preventScroll: true });
  }, [open]);
  // Escape goes back, then closes. Also when what had the focus is gone, but not from the page behind.
  useEffect(() => {
    if (!open) return;
    const back = (event: KeyboardEvent) => {
      const from = event.target as HTMLElement;
      if (event.key !== 'Escape' || document.querySelector('dialog[open]') || (from !== document.body && !box.current?.contains(from))) return;
      if (view === 'chat') hide();
      else go('chat');
    };
    document.addEventListener('keydown', back);
    return () => document.removeEventListener('keydown', back);
  }, [open, view, go, hide]);
  useEffect(() => {
    screen.current?.scrollTo(0, 0);
    if (view !== 'chat') screen.current?.focus({ preventScroll: true });
  }, [view, about]);

  const Screen = view === 'chat' ? null : SCREENS[view];
  return (
    <div
      ref={box}
      id="sathi-panel"
      role="dialog"
      aria-label={w('name')}
      lang={lang}
      tabIndex={-1}
      inert={!open}
      data-open={open}
      className="sathi sathi-panel outline-none"
    >
      <Header />
      {Screen ? (
        <div ref={screen} tabIndex={-1} className="sathi-scroll sathi-foot min-h-0 flex-1 p-4 pt-2 outline-none"><Screen /></div>
      ) : <Chat />}
      <Notices />
    </div>
  );
}

export default function Panel({ open, hide }: { open: boolean; hide: () => void }) {
  return <SathiProvider open={open} hide={hide}><Window /></SathiProvider>;
}
