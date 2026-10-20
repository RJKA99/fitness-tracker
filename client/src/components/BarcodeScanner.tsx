import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import type { IScannerControls } from '@zxing/browser';

export function BarcodeScanner({
  onDetected,
  onClose,
}: {
  onDetected: (code: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const reader = new BrowserMultiFormatReader();
    let controls: IScannerControls | null = null;
    let cancelled = false;

    reader
      .decodeFromConstraints(
        { video: { facingMode: 'environment' } },
        videoRef.current!,
        (result) => {
          if (result && !cancelled) {
            cancelled = true;
            controls?.stop();
            onDetected(result.getText());
          }
        }
      )
      .then((c) => {
        controls = c;
      })
      .catch(() => setError('Kameraa ei saatu käyttöön. Tarkista selaimen kameralupa.'));

    return () => {
      cancelled = true;
      controls?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
      <video ref={videoRef} className="w-full rounded-xl bg-black" muted playsInline />
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      <p className="mt-2 text-center text-xs text-slate-400">Kohdista viivakoodi kameraan</p>
      <button
        onClick={onClose}
        className="mt-2 w-full rounded-xl border border-white/10 py-2 text-sm text-slate-300"
      >
        Peruuta
      </button>
    </div>
  );
}
