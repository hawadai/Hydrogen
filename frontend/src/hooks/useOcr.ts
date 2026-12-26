import { useRef, useState } from 'react';

/** Reads text from a screenshot in the browser. Tesseract is loaded only when first used. */
export function useOcr() {
  const [progress, setProgress] = useState<number | null>(null);
  const busy = useRef(false);

  const read = async (file: File): Promise<string> => {
    if (busy.current) return '';
    busy.current = true;
    setProgress(0);
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker(['eng', 'nep'], 1, {
        logger: (m: { status: string; progress: number }) => {
          if (m.status === 'recognizing text') setProgress(Math.round(m.progress * 100));
        },
      });
      try {
        const { data } = await worker.recognize(file);
        return data.text.replace(/\n{3,}/g, '\n\n').trim().slice(0, 5000);
      } finally {
        await worker.terminate();
      }
    } finally {
      busy.current = false;
      setProgress(null);
    }
  };

  return { read, progress };
}
