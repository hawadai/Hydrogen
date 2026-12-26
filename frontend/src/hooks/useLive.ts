import { useEffect, useRef, useState } from 'react';

/**
 * Listens for data changes. `live` is true only while the event stream is open and has spoken recently.
 * The server closes the stream about once a minute and the browser reconnects by itself.
 */
export function useLive(onChange: () => void) {
  const [live, setLive] = useState(false);
  const callback = useRef(onChange);
  callback.current = onChange;

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let source: EventSource | null = null;
    let last: string | null = null;
    let heard = 0;
    const alive = () => {
      heard = Date.now();
      setLive(true);
    };
    const open = () => {
      source?.close();
      source = new EventSource(`${import.meta.env.VITE_API_URL ?? ''}/api/dashboard/stream`);
      source.addEventListener('ping', alive);
      source.addEventListener('revision', (event) => {
        alive();
        const next = (event as MessageEvent<string>).data;
        if (last !== null && next !== last) callback.current();
        last = next;
      });
    };
    const visibility = () => {
      if (document.hidden) {
        source?.close();
        source = null;
        setLive(false);
      } else {
        open();
        callback.current();
      }
    };
    // A reconnect takes a moment, so the badge only drops after real silence.
    const watch = window.setInterval(() => {
      if (heard && Date.now() - heard > 15_000) setLive(false);
    }, 3_000);
    open();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      source?.close();
      window.clearInterval(watch);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  return live;
}
