/** The conversation, the start screen and the writing box. */
import { ArrowUp, AudioLines, ImagePlus, LayoutGrid, Lock, Mic, Pause, Play, Plus, RotateCcw, Siren, Square, SquarePen, ThumbsDown, ThumbsUp, Volume2, X, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import type { Feature } from '../../services/assistant';
import { listen, MicError, type Listening } from '../../services/sathiVoice';
import { Button, cx } from '../ui/primitives';
import { Mascot } from './Mascot';
import { Choice, CopyButton, Rich, RiskCard, Wave } from './parts';
import { problemText, useSathi, type Turn, type View } from './state';
import { ACTION_ICONS, ACTION_NAMES, digits, FIRST, pick, QUICK, SCAMMED, W } from './words';

const MIC_WORDS = { denied: 'mDenied', missing: 'mMissing', silent: 'mSilent', unsupported: 'mUnsupported' } as const;

function useTool() {
  const { need, go } = useSathi();
  return (id: (typeof QUICK)[number]['id'], needs?: Feature) => {
    if (needs && !need(needs)) return;
    if (id === 'money') go('rescue', 'money');
    else go(id as View);
  };
}

const TILE = 'flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 text-left text-[0.9375rem] font-medium';

/** The first screen: one question and the few things people come for. */
function Start() {
  const { lang, w, go } = useSathi();
  const open = useTool();
  return (
    <div className="flex min-h-full flex-col justify-center gap-6 py-2">
      <div className="text-center">
        <Mascot className="mx-auto size-14" />
        <h3 className="mt-3 text-xl font-semibold tracking-tight">{w('welcome')}</h3>
      </div>
      <div className="grid gap-2">
        <button type="button" onClick={() => go('rescue')} className={cx(TILE, 'sathi-red')}><Siren className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />{pick(SCAMMED, lang)}</button>
        {FIRST.map((item) => <button key={item.id} type="button" onClick={() => open(item.id)} className={cx(TILE, 'sathi-tile')}><item.icon className="size-5 shrink-0 text-link" strokeWidth={1.75} aria-hidden />{pick(item.name, lang)}</button>)}
        <button type="button" onClick={() => go('more')} className={cx(TILE, 'sathi-tile')}><LayoutGrid className="size-5 shrink-0 text-link" strokeWidth={1.75} aria-hidden />{w('more')}</button>
      </div>
    </div>
  );
}

/** Every tool, in one plain list. */
export function More() {
  const { lang, w, can } = useSathi();
  const open = useTool();
  return (
    <div className="grid gap-2">
      {QUICK.map((item) => {
        const needs = 'needs' in item ? item.needs : undefined;
        return <Choice key={item.id} icon={item.icon} locked={needs && !can(needs) ? w(needs === 'live' ? 'lockedPremium' : 'locked') : undefined} onClick={() => open(item.id, needs)}>{pick(item.name, lang)}</Choice>;
      })}
    </div>
  );
}

/** Listen, pause, go on, start again and stop, for one message. */
export function Voice({ id, text, lang }: { id: string; text: string; lang: Turn['lang'] }) {
  const { speaker, read, need, can, w } = useSathi();
  const label = can('voice') ? w('listen') : `${w('listen')} (${w('locked')})`;
  if (speaker.current !== id) {
    return (
      <button type="button" className="sathi-icon text-muted" aria-label={label} title={label} onClick={() => {
        if (!need('voice')) return;
        speaker.unlock();
        void read(id, text, lang);
      }}>
        <Volume2 className="size-4" aria-hidden />
      </button>
    );
  }
  const playing = speaker.state === 'playing';
  return (
    <span className="flex items-center gap-1 text-link">
      <span role="status" className="sr-only">{w(speaker.state === 'loading' ? 'preparing' : 'speaking')}</span>
      {speaker.state === 'loading' ? <span className="px-2 text-xs">{w('preparing')}</span> : (
        <>
          <Wave level={() => speaker.level()} bars={12} className="mx-1 h-4" />
          <button type="button" className="sathi-icon" onClick={() => (playing ? speaker.pause() : speaker.resume())} aria-label={w(playing ? 'pause' : 'resume')} title={w(playing ? 'pause' : 'resume')}>{playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}</button>
          <button type="button" className="sathi-icon" onClick={() => void read(id, text, lang)} aria-label={w('replay')} title={w('replay')}><RotateCcw className="size-4" aria-hidden /></button>
        </>
      )}
      <button type="button" className="sathi-icon" onClick={() => speaker.stop()} aria-label={w('stop')} title={w('stop')}><Square className="size-3.5" aria-hidden /></button>
    </span>
  );
}

const time = (at: string, lang: string) => (at ? new Date(at).toLocaleTimeString(lang === 'ne' ? 'ne-NP-u-nu-deva' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

function Bubble({ turn, last }: { turn: Turn; last: boolean }) {
  const { lang, w, go, retry, mark, busy, speaker } = useSathi();
  if (turn.role === 'user') {
    return (
      <li className="sathi-turn flex items-end justify-end gap-2">
        <div className="min-w-0 max-w-[84%]" title={time(turn.at, lang)}>
          <div className="rounded-3xl rounded-br-md bg-raised px-4 py-2.5 text-[0.9375rem]" lang={turn.lang}>
            {turn.picture && <p className="flex items-center gap-1.5 text-sm"><ImagePlus className="size-4" aria-hidden />{w('pictureReady')}</p>}
            {turn.text && <p className="whitespace-pre-wrap">{turn.text}</p>}
          </div>
        </div>
      </li>
    );
  }
  const waiting = turn.state === 'busy' && !turn.text;
  const over = turn.state === 'done' || turn.state === 'stopped';
  return (
    <li className="sathi-turn group">
      <div title={turn.text ? time(turn.at, lang) : undefined}>
        {turn.card ? <RiskCard card={turn.card} /> : (
          (turn.text || waiting) && (
            <div className="text-[0.9375rem]" lang={turn.lang}>
              {waiting ? <span className="sathi-typing flex h-6 items-center gap-1.5" role="status" aria-label={w('thinking')}><i /><i /><i /></span> : <Rich text={turn.text} />}
            </div>
          )
        )}
        {turn.state === 'failed' && (
          <div role="alert" className="mt-1 rounded-2xl border border-high/40 bg-high/8 p-3 text-sm">
            <p>{turn.problem}</p>
            <button type="button" disabled={busy} onClick={() => void retry(turn.id)} className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-link"><RotateCcw className="size-4" aria-hidden />{w('retry')}</button>
          </div>
        )}
        {turn.state === 'stopped' && <p className="mt-1 text-xs text-muted">{w('stopped')}</p>}
        {turn.hidden && <p className="mt-1 flex items-center gap-1.5 text-xs text-muted"><Lock className="size-3 shrink-0" aria-hidden />{w('hidden')}</p>}
        {turn.state === 'done' && turn.actions && turn.actions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {[...turn.actions].sort((a, b) => Number(b === 'rescue') - Number(a === 'rescue')).slice(0, 2).map((action) => {
              const Icon = ACTION_ICONS[action];
              return <Button key={action} variant={action === 'rescue' ? 'danger' : 'secondary'} className="px-4" onClick={() => go(action)}><Icon className="size-4" aria-hidden />{pick(ACTION_NAMES[action], lang)}</Button>;
            })}
          </div>
        )}
        {over && turn.text && (
          <div className={cx('-ml-2.5 mt-0.5 flex flex-wrap items-center text-xs text-muted', !last && speaker.current !== turn.id && 'opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:hidden')}>
            <CopyButton text={turn.text} />
            <Voice id={turn.id} text={turn.text} lang={turn.lang} />
            {turn.mark ? <span role="status" className="px-2">{w(turn.mark === 'helpful' ? 'thanks' : 'sorry')}</span> : turn.state === 'done' && speaker.current !== turn.id && (
              <>
                <button type="button" className="sathi-icon" onClick={() => mark(turn.id, 'helpful')} aria-label={w('helpful')} title={w('helpful')}><ThumbsUp className="size-4" aria-hidden /></button>
                <button type="button" className="sathi-icon" onClick={() => mark(turn.id, 'unhelpful')} aria-label={w('unhelpful')} title={w('unhelpful')}><ThumbsDown className="size-4" aria-hidden /></button>
              </>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** Time until new free messages. */
export function Countdown() {
  const { me, clock, lang, refresh } = useSathi();
  const [now, setNow] = useState(Date.now);
  const over = useRef('');
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = me ? Math.max(0, Math.floor((Date.parse(me.resets_at) - now - clock.current) / 1000)) : 0;
  useEffect(() => {
    if (me && seconds === 0 && over.current !== me.resets_at) {
      over.current = me.resets_at;
      void refresh();
    }
  }, [me, seconds, refresh]);
  const two = (n: number) => String(n).padStart(2, '0');
  return <span className="tabular-nums">{digits(`${two(Math.floor(seconds / 3600))}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`, lang)}</span>;
}

function Allowance() {
  const { me, w, lang, setNotice } = useSathi();
  if (!me || me.left === null || me.limit === null || me.left > 2) return null; // no counting down while there is plenty
  const { left } = me;
  const [before, after] = pick(W.again, lang).split('{t}');
  if (left === 0) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-moderate/40 bg-moderate/8 px-3 py-1.5 text-xs">
        <span><strong className="block">{w('usedUp')}</strong>{before}<Countdown />{after}</span>
        <button type="button" onClick={() => setNotice('limit')} className="min-h-10 shrink-0 cursor-pointer px-2 font-semibold text-link">{w('options')}</button>
      </div>
    );
  }
  return (
    <p role="status" className="text-center text-xs font-medium text-moderate">{left === 1 ? w('last') : w('soon', { n: left })}</p>
  );
}

/** What does not need a button of its own. */
function Menu({ items, close }: { items: { icon: LucideIcon; name: string; locked: boolean; run: () => void }[]; close: () => void }) {
  const { w } = useSathi();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.querySelector('button')?.focus({ preventScroll: true });
    const away = (event: PointerEvent) => {
      if (!(event.target as Element).closest('[data-menu]')) close();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [close]);
  return (
    <div ref={box} data-menu className="sathi-menu">
      {items.map(({ icon: Icon, name, locked, run }) => (
        <button key={name} type="button" onClick={() => {
          close();
          run();
        }}>
          <Icon className="size-5 shrink-0 text-link" strokeWidth={1.75} aria-hidden /><span className="flex-1">{name}</span>{locked && <Lock className="size-3.5 shrink-0 text-muted" role="img" aria-label={w('locked')} />}
        </button>
      ))}
    </div>
  );
}

function Composer() {
  const { w, me, draft, setDraft, picture, setPicture, send, busy, stop, need, can, askMic, speaker, lang, go, toast, open, turns, setNotice } = useSathi();
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const plus = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const mic = useRef<Listening | null>(null);
  const [hearing, setHearing] = useState<'off' | 'listening' | 'writing'>('off');
  const blocked = me?.left === 0;
  const micName = can('voice') ? w('mic') : `${w('mic')} (${w('locked')})`;
  const ready = draft.trim() !== '' || picture !== null;

  useLayoutEffect(() => {
    const area = box.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(area.scrollHeight, 132)}px`;
  }, [draft, hearing]);
  // the microphone never stays open behind a closed panel or another screen
  useEffect(() => {
    if (!open) mic.current?.cancel();
  }, [open]);
  useEffect(() => () => mic.current?.cancel(), []);

  const choose = (file: File | undefined) => {
    if (!file) return;
    if (!need('screenshot')) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20e6) return toast(w('ePicture'));
    setPicture(file);
  };
  const paste = (event: ClipboardEvent) => {
    const file = [...event.clipboardData.files].find((item) => item.type.startsWith('image/'));
    if (!file) return;
    event.preventDefault();
    choose(file);
  };
  const submit = () => {
    if (busy || blocked) return;
    void send(draft);
    box.current?.focus();
  };
  const keys = (event: KeyboardEvent) => {
    // on phones Enter makes a new line, as people expect there; and it never sends while Nepali letters are being composed
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || matchMedia('(pointer: coarse)').matches) return;
    event.preventDefault();
    submit();
  };
  const speak = async () => {
    if (hearing === 'listening') return mic.current?.finish();
    if (hearing !== 'off' || !need('voice') || !(await askMic())) return;
    speaker.stop();
    const start = draft ? `${draft.trimEnd()} ` : '';
    setHearing('listening');
    try {
      mic.current = await listen({ lang, byItself: false, onWords: (words) => setDraft(start + words), onWriting: () => setHearing('writing') });
      const words = await mic.current.result;
      if (words) setDraft((start + words).slice(0, 4000));
    } catch (error) {
      toast(error instanceof MicError ? w(MIC_WORDS[error.why]) : problemText(error, lang));
    } finally {
      mic.current = null;
      setHearing('off');
      box.current?.focus();
    }
  };

  return (
    <div className="space-y-2">
      <Allowance />
      <div className="sathi-write relative rounded-[1.625rem] border border-line bg-card p-1 focus-within:border-electric" onKeyDown={(event) => {
        if (event.key !== 'Escape' || !menu) return;
        event.stopPropagation(); // only the menu closes, not the window
        setMenu(false);
        plus.current?.focus();
      }}>
        {menu && <Menu close={closeMenu} items={[
          { icon: ImagePlus, name: w('picture'), locked: !can('screenshot'), run: () => need('screenshot') && files.current?.click() },
          { icon: AudioLines, name: w('voiceMode'), locked: !can('live'), run: () => need('live') && go('talk') },
          { icon: LayoutGrid, name: w('more'), locked: false, run: () => go('more') },
          ...(turns.length ? [{ icon: SquarePen, name: w('fresh'), locked: false, run: () => setNotice('fresh') }] : []),
        ]} />}
        {picture && (
          <div className="m-1 flex items-start gap-2 rounded-2xl bg-raised p-2 text-xs">
            <ImagePlus className="mt-0.5 size-4 shrink-0 text-link" aria-hidden />
            <p className="min-w-0 flex-1"><strong className="block truncate">{picture.name}</strong>{w('pictureNote')}</p>
            <button type="button" onClick={() => setPicture(null)} aria-label={w('remove')} className="sathi-icon -my-1"><X className="size-4" aria-hidden /></button>
          </div>
        )}
        {hearing !== 'off' && (
          <p role="status" className="flex items-center gap-2 px-3 pt-1.5 text-sm font-medium text-link">
            {hearing === 'listening' && <Wave level={() => mic.current?.level() ?? 0} className="text-high" />}{w(hearing)}
          </p>
        )}
        <div className="flex items-end">
          <button ref={plus} type="button" data-menu className="sathi-icon text-muted" aria-expanded={menu} onClick={() => setMenu(!menu)} aria-label={w('menu')} title={w('menu')}><Plus className={cx('size-5 transition-transform', menu && 'rotate-45')} strokeWidth={1.75} aria-hidden /></button>
          <input ref={files} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => {
            choose(event.target.files?.[0]);
            event.target.value = '';
          }} />
          <textarea ref={box} rows={1} value={draft} maxLength={4000} disabled={blocked} onChange={(event) => setDraft(event.target.value)} onKeyDown={keys} onPaste={paste} aria-label={w('placeholder')} placeholder={blocked ? w('usedUp') : w('placeholder')} className="sathi-scroll block min-w-0 flex-1 resize-none bg-transparent px-1 py-2 text-base outline-none placeholder:text-muted" />
          {busy ? (
            <button type="button" onClick={stop} aria-label={w('stopAnswer')} title={w('stopAnswer')} className="sathi-icon bg-raised text-fg"><Square className="size-4" aria-hidden /></button>
          ) : hearing !== 'off' || !ready ? (
            <button type="button" className={cx('sathi-icon', hearing === 'listening' ? 'sathi-red' : 'text-muted')} onClick={() => void speak()} disabled={blocked || hearing === 'writing'} aria-pressed={hearing === 'listening'} aria-label={hearing === 'listening' ? w('stop') : micName} title={hearing === 'listening' ? w('stop') : micName}>{hearing === 'listening' ? <Square className="size-4" aria-hidden /> : <Mic className="size-5" strokeWidth={1.75} aria-hidden />}</button>
          ) : (
            <button type="button" onClick={submit} disabled={blocked} aria-label={w('send')} title={w('send')} className="sathi-icon bg-primary text-on-primary hover:bg-[var(--primary-hover)]!"><ArrowUp className="size-5" aria-hidden /></button>
          )}
        </div>
      </div>
      <p className="px-2 text-center text-[0.6875rem] leading-snug text-muted">{w('independent')}</p>
    </div>
  );
}

export function Chat() {
  const { turns, w, busy } = useSathi();
  const list = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const last = turns.at(-1);

  // Follows the answer as it grows, unless the reader has scrolled up.
  useEffect(() => {
    const box = list.current;
    if (box && follow.current && turns.length) box.scrollTop = box.scrollHeight;
  }, [turns]);
  useEffect(() => {
    follow.current = true;
  }, [turns.length]);

  return (
    <>
      <div ref={list} tabIndex={0} aria-label={w('name')} role="log" aria-live="off" className="sathi-scroll sathi-list min-h-0 flex-1 p-4" onScroll={({ currentTarget: box }) => (follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 60)}>
        {turns.length === 0 ? <Start /> : <ul className="space-y-5">{turns.map((turn) => <Bubble key={turn.id} turn={turn} last={turn === last} />)}</ul>}
      </div>
      <p role="status" className="sr-only">{!busy && last?.role === 'assistant' && last.state === 'done' ? last.text : ''}</p>
      <div className="sathi-foot p-3 pt-1"><Composer /></div>
    </>
  );
}
