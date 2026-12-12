import type { Lang } from "./types.ts";

// Minimal typing for the Web Speech API, which TypeScript's DOM types don't fully cover.
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionClass = new () => Recognition;

export interface MicHandlers {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string, code: string) => void;
  onCancel: () => void;
}

// How long a pause ends a sentence. Browsers end on their own after about a second, which cut shoppers off mid-thought.
const SILENCE_MS = 2500;
const MAX_LISTEN_MS = 30_000;

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it in your browser settings, or type instead.",
  "service-not-allowed": "Voice input is turned off in this browser. You can type instead.",
  "no-speech": "I didn't hear anything. Tap the mic and try again.",
  "audio-capture": "No microphone was found. You can type instead.",
  network: "Voice input needs an internet connection. Check it, or type instead.",
  "language-not-supported": "This language isn't supported for voice here. Try the other language, or type.",
};

export const UNSUPPORTED = "Voice input isn't supported in this browser. Try Chrome or Edge, or type below.";

function recognitionClass(): RecognitionClass | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const micSupported = () => !!recognitionClass();

// One recognition session. It keeps listening through short pauses and ends after SILENCE_MS of quiet.
// Returns controls to stop (and send what was heard) or cancel it.
export function listen(lang: Lang, on: MicHandlers): { stop: () => void; cancel: () => void } | null {
  const Ctor = recognitionClass();
  if (!Ctor) {
    on.onError(UNSUPPORTED, "unsupported");
    return null;
  }

  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = true;
  rec.maxAlternatives = 1;

  let finalText = "";
  let heard = "";
  let failed = false;
  let cancelled = false;
  let silence: ReturnType<typeof setTimeout> | undefined;
  const limit = setTimeout(() => rec.stop(), MAX_LISTEN_MS);

  rec.onresult = (e) => {
    let interim = "";
    finalText = "";
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    heard = `${finalText}${interim}`.trim();
    on.onInterim(heard);
    clearTimeout(silence);
    silence = setTimeout(() => rec.stop(), SILENCE_MS);
  };

  rec.onerror = (e) => {
    if (e.error === "aborted" || cancelled) return;
    failed = true;
    on.onError(ERRORS[e.error] ?? "Voice input stopped unexpectedly. Please try again, or type.", e.error);
  };

  rec.onend = () => {
    clearTimeout(silence);
    clearTimeout(limit);
    if (failed) return;
    if (cancelled) return on.onCancel();
    const text = (finalText || heard).trim();
    if (text) on.onFinal(text);
    else on.onError(ERRORS["no-speech"], "no-speech");
  };

  try {
    rec.start();
  } catch {
    clearTimeout(limit);
    on.onError("Couldn't start the microphone. Please try again, or type.", "start-failed");
    return null;
  }

  return {
    stop: () => rec.stop(),
    cancel: () => {
      cancelled = true;
      clearTimeout(silence);
      clearTimeout(limit);
      rec.abort();
    },
  };
}
