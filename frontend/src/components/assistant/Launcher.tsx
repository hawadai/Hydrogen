/** The round Cyber Sathi button on every page. The assistant itself is loaded when it is first needed. */
import { ChevronDown, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { useApp } from '../../context/AppContext';
import { load, save } from '../../utils/storage';
import './assistant.css';
import { LAUNCHER } from './launcherWords';
import { Mascot } from './Mascot';

const HELLO = 'cs.aiHello';
const get = () => import('./Panel');

// How far each point of the round glass bends the picture behind it: red for sideways, green for up and down, flat in the middle.
const BEND = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><defs><linearGradient id="x"><stop stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="5"/></filter></defs><path d="M0 0h64v64H0z"/><path d="M0 0h64v64H0z" fill="url(#x)"/><path d="M0 0h64v64H0z" fill="url(#y)" style="mix-blend-mode:screen"/><circle cx="32" cy="32" r="21" fill="#808000" filter="url(#b)"/></svg>')}`;
// Only Chromium can do this, and only computers have the power to spare. Elsewhere the glass simply blurs.
const LENS = 'userAgentData' in navigator && matchMedia('(hover: hover) and (pointer: fine)').matches;

function Lens() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <filter id="sathi-lens" x="0" y="0" width="64" height="64" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feImage href={BEND} x="0" y="0" width="64" height="64" preserveAspectRatio="none" result="bend" />
        <feDisplacementMap in="SourceGraphic" in2="bend" scale="34" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

export function Launcher() {
  const { lang, health, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [Panel, setPanel] = useState<ComponentType<{ open: boolean; hide: () => void }> | null>(null);
  const [hello, setHello] = useState(false);
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const word = (name: keyof typeof LAUNCHER) => LAUNCHER[name][lang === 'ne' ? 1 : 0];

  useEffect(() => {
    // once per browser, after the page has had a moment
    const greet = load(HELLO, false) ? undefined : window.setTimeout(() => setHello(true), 2500);
    const ready = window.setTimeout(() => void get().catch(() => undefined), 2000);
    return () => {
      window.clearTimeout(greet);
      window.clearTimeout(ready);
    };
  }, []);

  const greeted = () => {
    setHello(false);
    save(HELLO, true);
  };
  const show = () => {
    greeted();
    if (Panel) return setOpen(true);
    if (busy) return;
    setBusy(true);
    get().then((loaded) => {
      setPanel(() => loaded.default);
      setOpen(true);
    }, () => toast(word('failed'))).finally(() => setBusy(false));
  };
  const hide = useCallback(() => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <div className="sathi sathi-dock" data-lens={LENS || undefined}>
        {LENS && <Lens />}
        {hello && !open && (
          <div className="sathi-hello flex items-start rounded-2xl rounded-br-md text-fg">
            <button type="button" onClick={show} className="min-w-0 cursor-pointer py-3 pl-4 text-left text-sm font-medium">{word('hello')}</button>
            <button type="button" onClick={greeted} aria-label={word('dismiss')} className="sathi-icon text-muted"><X className="size-4" aria-hidden /></button>
          </div>
        )}
        <button ref={button} type="button" className="sathi-button" aria-busy={busy} aria-expanded={open} aria-controls={Panel ? 'sathi-panel' : undefined} aria-label={word(open ? 'minimise' : 'open')} title={word(open ? 'minimise' : 'open')} onPointerEnter={() => void get().catch(() => undefined)} onClick={open ? hide : show}>
          <span className="sathi-body">
            {open ? <ChevronDown className="size-7" aria-hidden /> : <Mascot className="size-[74%]" />}
            {health && !open && <span className="sathi-dot" aria-hidden />}
          </span>
        </button>
      </div>
      {Panel && <Panel open={open} hide={hide} />}
    </>
  );
}
