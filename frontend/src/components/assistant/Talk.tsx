/** Voice conversation: speak, hear the answer, go on. Premium. The microphone is open only while the screen says so. */
import { Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { listen, MicError, type Listening } from '../../services/sathiVoice';
import { Button, cx } from '../ui/primitives';
import { Mascot } from './Mascot';
import { Rich, Wave } from './parts';
import { problemText, useSathi } from './state';

type State = 'ready' | 'listening' | 'writing' | 'thinking' | 'speaking';
const MIC_WORDS = { denied: 'mDenied', missing: 'mMissing', silent: 'mSilent', unsupported: 'mUnsupported' } as const;

export function Talk() {
  const { w, lang, open, go, can, send, stop, read, speaker, askMic, turns } = useSathi();
  const [state, setState] = useState<State>('ready');
  const [handsFree, setHandsFree] = useState(true);
  const [micOff, setMicOff] = useState(false);
  const [heard, setHeard] = useState('');
  const [problem, setProblem] = useState('');
  const mic = useRef<Listening | null>(null);
  const run = useRef(0); // a newer press or leaving ends the older turn
  const orb = useRef<HTMLButtonElement>(null);
  const now = useRef({ handsFree, micOff, lang, send });
  now.current = { handsFree, micOff, lang, send };
  const answer = turns.at(-1)?.role === 'assistant' ? turns.at(-1) : undefined;

  const quiet = useCallback(() => {
    run.current++;
    mic.current?.cancel();
    mic.current = null;
    speaker.stop();
    stop();
    setState('ready');
  }, [speaker, stop]);

  const turn = useCallback(async () => {
    const mine = ++run.current;
    const over = () => mine !== run.current;
    speaker.stop();
    speaker.unlock();
    setProblem('');
    let misses = 0;
    try {
      while (!over() && !now.current.micOff) {
        setHeard('');
        setState('listening');
        const ear = await listen({ lang: now.current.lang, byItself: true, onWords: setHeard, onWriting: () => !over() && setState('writing') });
        if (over()) return ear.cancel();
        mic.current = ear;
        let words = '';
        try {
          words = await ear.result;
        } catch (error) {
          // one quiet moment is normal in hands-free talk; two in a row means nobody is there
          if (!(error instanceof MicError) || error.why !== 'silent' || ++misses > 1 || !now.current.handsFree) throw error;
          continue;
        } finally {
          mic.current = null;
        }
        if (over() || !words) return;
        misses = 0;
        setHeard(words);
        setState('thinking');
        const said = await now.current.send(words, { spoken: true });
        if (over()) return;
        if (!said) break;
        setState('speaking');
        await read(said.id, said.text, said.lang);
        if (over() || !now.current.handsFree) break;
      }
    } catch (error) {
      if (!over()) setProblem(error instanceof MicError ? w(MIC_WORDS[error.why]) : problemText(error, now.current.lang));
    }
    if (!over()) setState('ready');
  }, [speaker, read, w]);

  const press = async () => {
    if (state === 'listening') return mic.current?.finish();
    if (state === 'writing' || state === 'thinking') return;
    if (micOff) setMicOff(false);
    if (!(await askMic())) return;
    now.current.micOff = false;
    void turn();
  };

  useEffect(() => {
    if (!open) quiet();
  }, [open, quiet]);
  useEffect(() => quiet, [quiet]);
  useEffect(() => {
    if (!can('live')) go('chat');
  }, [can, go]);

  // The circle and rings follow the sound, straight on the element so the page is not redrawn 60 times a second.
  const level = useCallback(() => mic.current?.level() ?? speaker.level(), [speaker]);
  useEffect(() => {
    let frame = 0;
    let smooth = 0;
    const move = () => {
      smooth += (level() - smooth) * 0.25;
      orb.current?.style.setProperty('--level', smooth.toFixed(3));
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [level]);

  const sign = { ready: 'ready', listening: 'listening', writing: 'writing', thinking: 'thinkingShort', speaking: 'speaking' } as const;
  const hint = state === 'listening' ? w('tapStop') : state === 'speaking' ? w('tapInterrupt') : '';
  return (
    <div className="flex min-h-full flex-col items-center gap-3 text-center">
      <button ref={orb} type="button" data-state={state} onClick={() => void press()} aria-label={hint || w(sign[state])} className="sathi-orb mt-6 mb-3 shrink-0">
        {[0.5, 0.32, 0.16].map((reach) => <span key={reach} className="ring" style={{ '--reach': reach } as React.CSSProperties} />)}
        <span className="core" />
        <Mascot className="relative size-[42%] text-white [--visor:#0c1416]" />
      </button>
      <div>
        <p role="status" className="text-lg font-semibold">{w(sign[state])}</p>
        <p className="min-h-5 text-sm text-muted">{hint}</p>
      </div>
      <Wave level={level} bars={26} className={cx('h-8', state === 'listening' ? 'text-high' : 'text-electric', state !== 'listening' && state !== 'speaking' && 'opacity-30')} />
      {problem && <p role="alert" className="rounded-2xl border border-high/40 bg-high/8 p-3 text-sm">{problem}</p>}
      {(heard || answer) && (
        <div className="w-full space-y-2 text-left text-sm">
          {heard && <p className="rounded-2xl bg-raised px-4 py-2.5"><span className="sr-only">{w('you')}: </span>{heard}</p>}
          {answer && state !== 'listening' && state !== 'writing' && (answer.text || answer.problem) && <div className="px-1 py-1" lang={answer.lang}><Rich text={answer.text || (answer.problem ?? '')} /></div>}
        </div>
      )}
      <div className="sathi-bar sticky -bottom-4 -mb-4 mt-auto w-[calc(100%+2rem)] space-y-2 px-4 py-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-left text-sm">
          <input type="checkbox" checked={handsFree} onChange={(event) => setHandsFree(event.target.checked)} className="size-5 shrink-0" />
          <span>{w('handsFreeText')}</span>
        </label>
        <div className="flex items-center justify-center gap-3">
          <button type="button" className="sathi-icon border border-line" aria-pressed={micOff} aria-label={w(micOff ? 'micOff' : 'micOn')} title={w(micOff ? 'micOff' : 'micOn')} onClick={() => {
            setMicOff(!micOff);
            if (!micOff && (state === 'listening' || state === 'writing')) quiet();
          }}>{micOff ? <MicOff className="size-5 text-high" aria-hidden /> : <Mic className="size-5" aria-hidden />}</button>
          <Button variant="danger" onClick={() => {
            quiet();
            go('chat');
          }}><PhoneOff className="size-4" aria-hidden />{w('endTalk')}</Button>
          <button type="button" className="sathi-icon border border-line" aria-pressed={speaker.muted} aria-label={w(speaker.muted ? 'soundOn' : 'soundOff')} title={w(speaker.muted ? 'soundOn' : 'soundOff')} onClick={() => speaker.setMuted(!speaker.muted)}>{speaker.muted ? <VolumeX className="size-5 text-high" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}</button>
        </div>
      </div>
    </div>
  );
}
