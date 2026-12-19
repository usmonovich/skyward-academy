// Browser speech services: text-to-speech (speechSynthesis) and speech-to-text (Web Speech API).
// Speech recognition is provided by the browser vendor; in Chrome and Edge the audio is sent to the
// vendor's servers for transcription. This app never stores or uploads audio itself.
// Recognition and voices stay English (the learner speaks Aviation English); only the messages are translated.
import { t } from '../i18n/core';
import type { TKey } from '../i18n/types';

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function englishVoices(): SpeechSynthesisVoice[] {
  if (!canSpeak()) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
}

/** Speaks text. `voice` cycles through the installed English voices so learners hear different accents where available. */
export function speak(text: string, opts: { rate?: number; voice?: number; onEnd?: () => void } = {}) {
  if (!canSpeak()) { opts.onEnd?.(); return; }
  const u = new SpeechSynthesisUtterance(text);
  const voices = englishVoices();
  if (voices.length) u.voice = voices[(opts.voice ?? 0) % voices.length];
  u.lang = u.voice?.lang ?? 'en-US';
  u.rate = opts.rate ?? 1;
  u.onend = () => opts.onEnd?.();
  u.onerror = () => opts.onEnd?.();
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

export const stopSpeaking = () => { if (canSpeak()) window.speechSynthesis.cancel(); };

interface RecognitionLike {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}

function recognitionCtor(): (new () => RecognitionLike) | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const canListen = () => !!recognitionCtor();

// Keys, not text: messages are translated when the error happens, in the language the learner is using then.
const ERRORS: Record<string, TKey> = {
  'not-allowed': 'engine.speech.notAllowed',
  'service-not-allowed': 'engine.speech.serviceNotAllowed',
  'no-speech': 'engine.speech.noSpeech',
  'audio-capture': 'engine.speech.audioCapture',
  network: 'engine.speech.network',
};

/** Starts one recognition pass. The browser asks for microphone permission the first time this is called. */
export function listen(cb: { onResult: (text: string, confidence: number) => void; onError: (message: string) => void; onEnd: () => void }): () => void {
  const C = recognitionCtor();
  if (!C) { cb.onError(t('engine.speech.unavailable')); cb.onEnd(); return () => {}; }
  const r = new C();
  r.lang = 'en-US'; r.interimResults = false; r.continuous = false; r.maxAlternatives = 1;
  r.onresult = (e) => { const alt = e.results[0][0]; cb.onResult(alt.transcript, alt.confidence); };
  r.onerror = (e) => cb.onError(ERRORS[e.error] ? t(ERRORS[e.error]) : t('engine.speech.unknown', { code: e.error }));
  r.onend = () => cb.onEnd();
  try { r.start(); } catch { cb.onError(t('engine.speech.startFailed')); cb.onEnd(); }
  return () => { try { r.abort(); } catch { /* already stopped */ } };
}
