/** What Cyber Sathi AI remembers while the page is open: the conversation, the settings, and what the plan allows. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../../context/AppContext';
import { assistantApi, newId, planFor, Refused, talk, type Action, type Feature, type Me, type RecordData, type RiskCard, type SavedTurn } from '../../services/assistant';
import { Speaker } from '../../services/sathiVoice';
import type { Lang } from '../../types/api';
import { load, save } from '../../utils/storage';
import { digits, pick, RISK, W, type Word } from './words';

export type View = 'chat' | 'rescue' | 'scam' | 'breach' | 'report' | 'recover' | 'remove' | 'score' | 'learn' | 'talk' | 'settings' | 'more';
export interface Turn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  at: string;
  lang: Lang;
  state: 'busy' | 'done' | 'stopped' | 'failed';
  hidden?: boolean;
  actions?: Action[];
  /** Why there is no answer, in the visitor's language. */
  problem?: string;
  card?: RiskCard;
  picture?: boolean;
  mark?: 'helpful' | 'unhelpful';
}
/** What the small window over the chat is about. */
export type Notice = 'limit' | Feature | 'mic' | 'fresh' | null;

const RECORD: RecordData = { reply: 'auto', voice: 'asha', auto: false, speed: 1, ticks: {}, removals: [], updated: '' };
const KEY = 'cs.ai';
const MIC = 'cs.aiMic';
const HISTORY_SENT = 13;

export function problemText(error: unknown, lang: Lang): string {
  const { code, message } = error instanceof Refused ? error : { code: '', message: '' };
  const word: Partial<Record<string, Word>> = { OFFLINE: 'eOffline', NETWORK: 'eNetwork', AI_CUT: 'eCut', RATE_LIMITED: 'eBusy' };
  // the server writes its reasons in the language of the request; the browser knows the rest
  return message || pick(W[word[code] ?? 'eServer'], lang);
}

function useSathiState(open: boolean, hide: () => void) {
  const { lang, setLang, plan, refreshPlan, toast } = useApp();
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [place, setPlace] = useState<{ view: View; about: string }>({ view: 'chat', about: '' });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [picture, setPicture] = useState<File | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [record, setRecord] = useState<RecordData>(() => ({ ...RECORD, ...load<Partial<RecordData>>(KEY, {}) }));
  const [, redraw] = useState(0);

  const chatId = useRef(newId());
  const pictures = useRef(new Map<string, File>());
  const stopper = useRef<AbortController | null>(null);
  const answerMic = useRef<((yes: boolean) => void) | null>(null);
  const clock = useRef(0); // how far this device's clock is from the server's
  const current = useRef(turns);
  current.current = turns;
  const busy = turns.at(-1)?.state === 'busy';

  const speaker = useRef<Speaker>(undefined);
  if (!speaker.current) {
    speaker.current = new Speaker();
    speaker.current.onChange = () => redraw((n) => n + 1);
  }
  const voice = speaker.current;
  useEffect(() => voice.setSpeed(record.speed), [voice, record.speed]);

  const w = useCallback((word: Word, values: Record<string, string | number> = {}) => pick(W[word], lang).replace(/\{(\w)\}/g, (_, name: string) => digits(values[name] ?? '', lang)), [lang]);

  // ---------------------------------------------------------------- plan
  const refresh = useCallback(async () => {
    try {
      const next = await assistantApi.me();
      clock.current = Date.parse(next.now) - Date.now();
      setMe(next);
      setFailed(false);
      return next;
    } catch {
      setFailed(true);
      return null;
    }
  }, []);
  const planName = plan?.plan;
  useEffect(() => {
    if (open) void refresh();
  }, [open, planName, refresh]);
  useEffect(() => {
    const change = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine && open) void refresh();
    };
    const seen = () => document.visibilityState === 'visible' && open && void refresh();
    window.addEventListener('online', change);
    window.addEventListener('offline', change);
    document.addEventListener('visibilitychange', seen);
    return () => {
      window.removeEventListener('online', change);
      window.removeEventListener('offline', change);
      document.removeEventListener('visibilitychange', seen);
    };
  }, [open, refresh]);

  const can = useCallback((feature: Feature) => me?.features.includes(feature) ?? false, [me]);
  /** True when the plan has it. Otherwise says which plan does. */
  const need = useCallback((feature: Feature) => {
    if (can(feature)) return true;
    setNotice(feature);
    return false;
  }, [can]);

  // ---------------------------------------------------------------- settings and progress
  const paid = can('tracker');
  const latest = useRef(record);
  latest.current = record;
  useEffect(() => save(KEY, record), [record]);
  useEffect(() => {
    if (!paid) return;
    assistantApi.record().then(({ data }) => {
      if (data && data.updated > latest.current.updated) setRecord({ ...RECORD, ...data });
      else if (latest.current.updated && data?.updated !== latest.current.updated) void assistantApi.saveRecord(latest.current).catch(() => undefined);
    }).catch(() => undefined);
  }, [paid]);
  const timer = useRef<number>(undefined);
  const change = useCallback((patch: Partial<RecordData>) => {
    setRecord((old) => ({ ...old, ...patch, updated: new Date().toISOString() }));
    if (!paid) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void assistantApi.saveRecord(latest.current).catch(() => undefined), 1200); // tried again at the next change or visit
  }, [paid]);
  const tick = useCallback((id: string, on: boolean) => change({ ticks: { ...latest.current.ticks, [id]: on } }), [change]);
  const forget = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (me && me.plan !== 'free' || me?.saved) await assistantApi.eraseRecord();
    setRecord(RECORD);
    void refresh();
  }, [me, refresh]);

  // ---------------------------------------------------------------- moving around
  const go = useCallback((view: View, about = '') => setPlace({ view, about }), []);
  const chooseLanguage = useCallback((next: Lang) => {
    setLang(next);
    change({ reply: next });
  }, [setLang, change]);

  /** Explains the microphone once, before the browser asks for it. */
  const askMic = useCallback(() => {
    if (load(MIC, false)) return Promise.resolve(true);
    setNotice('mic');
    return new Promise<boolean>((resolve) => (answerMic.current = resolve));
  }, []);
  const closeNotice = useCallback((yes = false) => {
    setNotice(null);
    if (yes && answerMic.current) save(MIC, true);
    answerMic.current?.(yes);
    answerMic.current = null;
  }, []);

  // ---------------------------------------------------------------- conversation
  const read = useCallback(async (id: string, text: string, language: Lang) => {
    try {
      return await voice.say(id, text, language, latest.current.voice);
    } catch (error) {
      toast(w(error instanceof Refused && error.code === 'AI_BUSY' ? 'vBusy' : 'vFailed'));
      return false;
    }
  }, [voice, toast, w]);

  const asked = useCallback((turn: Turn): SavedTurn => ({ role: turn.role, text: turn.card ? `[${RISK[turn.card.level].name[0]}] ${turn.card.explanation}` : turn.text }), []);

  /** Asks one question. Gives back the finished answer, or null when there is none. */
  const ask = useCallback(async (question: Turn, before: Turn[], spoken: boolean): Promise<Turn | null> => {
    const answer: Turn = { id: `${question.id}-a`, role: 'assistant', text: '', at: new Date().toISOString(), lang, state: 'busy' };
    const show = (patch: Partial<Turn>) => {
      Object.assign(answer, patch);
      setTurns((all) => all.map((turn) => (turn.id === answer.id ? { ...answer } : turn)));
    };
    setTurns([...before, question, { ...answer }]);
    const stop = new AbortController();
    stopper.current = stop;
    const count = ({ limit, left, resets_at }: Pick<Me, 'limit' | 'left' | 'resets_at'>) => setMe((old) => old && { ...old, limit, left, resets_at });
    try {
      const file = pictures.current.get(question.id);
      if (file) {
        const card = await assistantApi.check(question.id, question.text, await smaller(file), lang, stop.signal);
        count(card);
        show({ card, text: card.explanation, lang: card.language, state: 'done', actions: card.report ? ['report', 'rescue'] : ['scam'] });
      } else {
        const history = before.filter((turn, i) => turn.text && turn.state !== 'failed' && before[i + 1]?.state !== 'failed') // a question that got no answer is left out
          .slice(-HISTORY_SENT).map(asked);
        const done = await talk(
          { id: question.id, messages: [...history, { role: 'user', text: question.text }], language: lang, reply: latest.current.reply, spoken },
          { start: ({ language, hidden }) => show({ lang: language, hidden, text: '' }), text: (piece) => show({ text: answer.text + piece }) },
          stop.signal,
        );
        count(done);
        show({ state: 'done', actions: done.actions });
      }
    } catch (error) {
      if (stop.signal.aborted) {
        show({ state: 'stopped' });
        void refresh();
        return null;
      }
      if (error instanceof Refused && ['MESSAGE_LIMIT', 'PLAN_NEEDED', 'PREMIUM_NEEDED'].includes(error.code)) {
        setTurns(before); // it was not sent, so it goes back to the writing box
        setDraft(question.text);
        setNotice(error.code === 'MESSAGE_LIMIT' ? 'limit' : error.code === 'PREMIUM_NEEDED' ? 'live' : 'screenshot');
        void refresh();
        refreshPlan();
        return null;
      }
      show({ state: 'failed', problem: problemText(error, lang) });
      return null;
    } finally {
      if (stopper.current === stop) stopper.current = null;
    }
    return answer;
  }, [lang, asked, refresh, refreshPlan]);

  const keep = useCallback((all: Turn[]) => {
    if (!me?.history || !can('history')) return;
    const saved = all.filter((turn) => turn.text && turn.state === 'done').slice(-60).map((turn) => ({ ...asked(turn), at: turn.at }));
    if (saved.length) void assistantApi.saveChat(chatId.current, saved).catch(() => undefined);
  }, [me, can, asked]);

  const send = useCallback(async (text: string, { spoken = false }: { spoken?: boolean } = {}): Promise<Turn | null> => {
    const words = text.trim().slice(0, 4000);
    if ((!words && !picture) || stopper.current) return null;
    if (me?.left === 0) {
      setNotice('limit');
      return null;
    }
    const question: Turn = { id: newId(), role: 'user', text: words, at: new Date().toISOString(), lang, state: 'done', picture: Boolean(picture) };
    if (picture) pictures.current.set(question.id, picture);
    setDraft('');
    setPicture(null);
    voice.stop();
    if (latest.current.auto) voice.unlock();
    const before = current.current;
    const answer = await ask(question, before, spoken);
    if (answer) {
      keep([...before, question, answer]);
      if (latest.current.auto && !spoken && can('voice')) void read(answer.id, answer.text, answer.lang);
    }
    return answer;
  }, [picture, me, lang, voice, ask, keep, can, read]);

  /** The same message under the same name, so the server never counts it twice. */
  const retry = useCallback(async (answerId: string) => {
    const at = current.current.findIndex((turn) => turn.id === answerId);
    if (at < 1 || stopper.current) return;
    const before = current.current.slice(0, at - 1);
    const answer = await ask(current.current[at - 1], before, false);
    if (answer) keep([...before, current.current[at - 1] ?? answer, answer]);
  }, [ask, keep]);

  const stop = useCallback(() => stopper.current?.abort(), []);
  const fresh = useCallback((saved?: { id: string; messages: SavedTurn[] }) => {
    stopper.current?.abort();
    stopper.current = null;
    voice.clear();
    pictures.current.clear();
    chatId.current = saved?.id ?? newId();
    setTurns((saved?.messages ?? []).map((turn, i) => ({ id: `saved-${i}`, role: turn.role, text: turn.text, at: turn.at ?? '', lang: /[\u0900-\u097f]/.test(turn.text) ? 'ne' : 'en', state: 'done' })));
    setDraft('');
    setPicture(null);
    setPlace({ view: 'chat', about: '' });
  }, [voice]);

  const mark = useCallback((id: string, value: 'helpful' | 'unhelpful') => {
    setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, mark: value } : turn)));
    assistantApi.feedback(value === 'helpful').catch(() => undefined);
  }, []);

  return useMemo(
    () => ({
      open, hide, lang, w, toast, me, failed, online, refresh, clock, can, need, view: place.view, about: place.about, go, chooseLanguage, notice, setNotice, closeNotice, askMic,
      record, change, tick, forget, speaker: voice, read, turns, busy, draft, setDraft, picture, setPicture, send, retry, stop, fresh, mark, chatId,
    }),
    [open, hide, lang, w, toast, me, failed, online, refresh, can, need, place, go, chooseLanguage, notice, closeNotice, askMic, record, change, tick, forget, voice, read, turns, busy, draft, picture, send, retry, stop, fresh, mark],
  );
}

type Sathi = ReturnType<typeof useSathiState>;
const Context = createContext<Sathi | null>(null);

export function SathiProvider({ open, hide, children }: { open: boolean; hide: () => void; children: ReactNode }) {
  const state = useSathiState(open, hide);
  // The speaker changes on its own (playing, paused), so what is on screen follows it.
  return <Context.Provider value={{ ...state }}>{children}</Context.Provider>;
}

export function useSathi(): Sathi {
  const state = useContext(Context);
  if (!state) throw new Error('useSathi must be used inside SathiProvider');
  return state;
}
export { planFor };

/** A copy small enough to send, without the hidden details (place, camera) that photos carry. */
export async function smaller(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Refused('PICTURE', '');
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const draw = canvas.getContext('2d')!;
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Refused('PICTURE', ''))), 'image/jpeg', 0.88));
}
