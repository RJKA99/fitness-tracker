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

// Listens for a single utterance and resolves with the final transcript.
// Non-continuous mode auto-stops once the browser detects a pause, so there
// is no separate "stop listening" step to wire up.
export function listenOnce(lang = 'fi-FI'): Promise<string> {
  return new Promise((resolve, reject) => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      reject(new Error('Puheentunnistus ei ole tuettu tässä selaimessa'));
      return;
    }
    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.continuous = false;

    let settled = false;
    recognition.onresult = (e) => {
      const lastResult = e.results[e.results.length - 1];
      const transcript = lastResult[0].transcript;
      settled = true;
      resolve(transcript);
    };
    recognition.onerror = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Puheentunnistus epäonnistui — tarkista mikrofonilupa'));
      }
    };
    recognition.onend = () => {
      if (!settled) {
        settled = true;
        reject(new Error('Puhetta ei havaittu'));
      }
    };
    recognition.start();
  });
}
