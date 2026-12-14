import type { Lang } from "./types.ts";

let voices: SpeechSynthesisVoice[] = [];
let current: SpeechSynthesisUtterance | null = null;
let ready = false;
let unlocked = false;

const supported = () => typeof window !== "undefined" && "speechSynthesis" in window;

// Voices often load after the page, so the list is refreshed when the browser says it changed.
export function initSpeech() {
  if (!supported() || ready) return;
  ready = true;
  const load = () => (voices = window.speechSynthesis.getVoices());
  load();
  window.speechSynthesis.addEventListener("voiceschanged", load);
}

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  const want = lang.toLowerCase();
  return voices.find((v) => norm(v) === want) ?? voices.find((v) => norm(v).startsWith(want.slice(0, 2)));
}

// Mobile browsers only allow speech after a user tap, so the first tap plays a silent utterance.
export function unlockSpeech() {
  if (!supported() || unlocked) return;
  unlocked = true;
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  window.speechSynthesis.speak(u);
}

// "Rs 1,244" reads oddly, so prices are spoken as "1,244 rupees".
const spoken = (text: string, lang: Lang) =>
  text.replace(/(?:Rs\.?|₹)\s*(\d[\d,]*(?:\.\d+)?)/g, (_, n) => (lang === "hi-IN" ? `${n} रुपये` : `${n} rupees`));

export function speak(text: string, lang: Lang, onEnd: () => void): boolean {
  if (!supported() || !text) return false;
  stopSpeech();
  const u = new SpeechSynthesisUtterance(spoken(text, lang));
  u.lang = lang;
  u.rate = 1.15;
  const voice = pickVoice(lang);
  if (voice) u.voice = voice;
  const finish = () => {
    if (current !== u) return;
    current = null;
    onEnd();
  };
  u.onend = finish;
  u.onerror = finish;
  current = u;
  window.speechSynthesis.speak(u);
  return true;
}

export function stopSpeech() {
  if (!supported()) return;
  current = null;
  window.speechSynthesis.cancel();
}
