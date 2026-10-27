// The Web Speech API's SpeechRecognition isn't in TypeScript's DOM lib —
// declared narrowly here with only the bits actually used, same approach as
// the native BarcodeDetector cast in components/BarcodeScanner.tsx.
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  [index: number]: SpeechRecognitionAlternativeLike;
  length: number;
}
interface SpeechRecognitionEventLike {
  results: { [index: number]: SpeechRecognitionResultLike; length: number };
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function hasSpeechRecognition(): boolean {
  return typeof window !== 'undefined' && getSpeechRecognitionCtor() !== null;
}

// iOS Safari's "Add to Home Screen" standalone WebView exposes
// webkitSpeechRecognition (so hasSpeechRecognition() above still returns
// true) and .start() runs without throwing, but the underlying native
// speech service isn't reachable from that sandboxed context — no
// onresult/onerror/onend event ever fires, no mic-permission prompt ever
// appears, and the UI is left hanging indefinitely with zero feedback.
// navigator.standalone is iOS-Safari-only (true only when launched from a
// home-screen icon), so this never misfires for desktop/Android installed
// PWAs, where SpeechRecognition works normally.
export function isLikelyBrokenStandaloneSpeech(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

export interface VoiceSession {
  result: Promise<string>;
  // Stops listening early. Safe to call more than once or after the
  // session has already settled — later calls are a no-op.
  stop: (reason?: string) => void;
}

// Starts listening for a single utterance. Unlike a bare Promise, the
// returned session can be cancelled from the UI (a "Lopeta" button) instead
// of leaving the caller stuck until the browser's own silence-detection
// fires — which some browsers/contexts never do.
export function startListening(lang = 'fi-FI'): VoiceSession {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    return {
      result: Promise.reject(new Error('Puheentunnistus ei ole tuettu tässä selaimessa')),
      stop: () => {},
    };
  }

  const recognition = new Ctor();
  recognition.lang = lang;
  recognition.interimResults = false;
  recognition.continuous = false;

  let settled = false;
  let rejectResult: (err: Error) => void = () => {};

  const result = new Promise<string>((resolve, reject) => {
    rejectResult = reject;
    recognition.onresult = (e) => {
      if (settled) return;
      settled = true;
      const lastResult = e.results[e.results.length - 1];
      resolve(lastResult[0].transcript);
    };
    recognition.onerror = () => {
      if (settled) return;
      settled = true;
      reject(new Error('Puheentunnistus epäonnistui — tarkista mikrofonilupa'));
    };
    recognition.onend = () => {
      if (settled) return;
      settled = true;
      reject(new Error('Puhetta ei havaittu'));
    };
    recognition.start();
  });

  function stop(reason = 'Peruutettu') {
    if (settled) return;
    settled = true;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try {
      recognition.stop();
    } catch {
      // already stopped/never started — nothing to clean up
    }
    rejectResult(new Error(reason));
  }

  return { result, stop };
}
