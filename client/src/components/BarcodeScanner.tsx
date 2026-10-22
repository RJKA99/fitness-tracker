import { useEffect, useRef, useState } from 'react';
import type { IScannerControls } from '@zxing/browser';

// Chrome/Edge/Android ship a native, hardware/ML-accelerated barcode
// detector in the browser itself — far faster and more reliable than
// decoding frames in JS, and using it means those browsers never download
// the ~400kB zxing bundle at all (it's only dynamically imported in the
// fallback path below). iOS Safari has no native BarcodeDetector, which is
// why zxing was used here in the first place — it stays as the fallback.
function hasNativeBarcodeDetector(): boolean {
  return typeof window !== 'undefined' && 'BarcodeDetector' in window;
}

const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

interface NativeBarcodeDetector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (options: { formats: string[] }) => NativeBarcodeDetector;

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
    let cancelled = false;
    let stream: MediaStream | null = null;
    let pollTimeout: ReturnType<typeof setTimeout> | null = null;
    let zxingControls: IScannerControls | null = null;

    function reportDetected(code: string) {
      if (cancelled) return;
      cancelled = true;
      if (pollTimeout !== null) clearTimeout(pollTimeout);
      stream?.getTracks().forEach((t) => t.stop());
      zxingControls?.stop();
      onDetected(code);
    }

    async function startNative() {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (cancelled || !videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      const Detector = (window as unknown as { BarcodeDetector: BarcodeDetectorCtor }).BarcodeDetector;
      const detector = new Detector({ formats: BARCODE_FORMATS });

      async function tick() {
        if (cancelled || !videoRef.current) return;
        try {
          const results = await detector.detect(videoRef.current);
          if (results.length > 0) {
            reportDetected(results[0].rawValue);
            return;
          }
        } catch {
          // Transient decode errors between frames are expected — keep polling.
        }
        if (!cancelled) pollTimeout = setTimeout(tick, 150);
      }
      tick();
    }

    async function startZxing() {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const reader = new BrowserMultiFormatReader();
      zxingControls = await reader.decodeFromConstraints(
        { video: { facingMode: 'environment' } },
        videoRef.current!,
        (result) => {
          if (result) reportDetected(result.getText());
        }
      );
    }

    (hasNativeBarcodeDetector() ? startNative() : startZxing()).catch(() => {
      if (!cancelled) setError('Kameraa ei saatu käyttöön. Tarkista selaimen kameralupa.');
    });

    return () => {
      cancelled = true;
      if (pollTimeout !== null) clearTimeout(pollTimeout);
      stream?.getTracks().forEach((t) => t.stop());
      zxingControls?.stop();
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
