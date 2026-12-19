// Rule-based virtual air traffic controller. It evaluates what the learner actually transmitted and
// chooses its next transmission accordingly (accept, correct, repeat, or ask to say again).
// It is a deterministic dialogue engine, not a generative AI model, and it is not an official assessment.
// Language: the controller's transmissions (`atc`) stay English — they are what the learner hears and reads back.
// Coaching, language notes and training feedback are translated with t() when they are produced.
import { ATC_SCENARIOS, CALLSIGN, type AtcStep } from '../content/english';
import { fmtPct, t } from '../i18n/core';
import { lzAtc } from '../i18n/content';

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const digits = (s: string) => s.split('').map((d) => WORDS[Number(d)] ?? '').join(' ');

function numberToWords(tok: string): string {
  if (tok.includes('.')) { const [a, b] = tok.split('.'); return `${digits(a)} decimal ${digits(b)}`; }
  const n = Number(tok);
  if (tok.length >= 4 && n % 100 === 0 && n < 100000) {
    const th = Math.floor(n / 1000); const h = (n % 1000) / 100;
    return [th ? `${digits(String(th))} thousand` : '', h ? `${WORDS[h]} hundred` : ''].filter(Boolean).join(' ');
  }
  return digits(tok);
}

/** Converts a transmission to a canonical spoken form so "118.7", "one one eight decimal seven" and "118 point 7" all match. */
export function normalize(text: string): string {
  return text.toLowerCase()
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/take-?off/g, 'take off').replace(/line-?up/g, 'line up').replace(/go-around/g, 'go around')
    .replace(/(\d+)\s+point\s+(\d+)/g, '$1.$2')
    .replace(/\d+(\.\d+)?/g, (m) => ` ${numberToWords(m)} `)
    .replace(/\bniner\b/g, 'nine').replace(/\btree\b/g, 'three').replace(/\bfife\b/g, 'five')
    .replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim()
    // "point" means "decimal" only between spoken digits ("one one eight point seven"), never in "holding point".
    .replace(new RegExp(`\\b(${WORDS.join('|')}) point (?=${WORDS.join('|')})`, 'g'), '$1 decimal ');
}

export interface AtcEval { norm: string; found: string[]; missing: string[]; empty: boolean; sayAgain: boolean; complete: boolean; onlyCallsignMissing: boolean }

export function evaluate(step: AtcStep, text: string): AtcEval {
  const norm = normalize(text);
  const found: string[] = []; const missing: string[] = [];
  for (const item of step.required) (item.any.some((a) => norm.includes(a)) ? found : missing).push(item.label);
  const sayAgain = /\bsay again\b|\brepeat\b|not understand|unreadable/.test(norm) && found.length <= 1;
  return { norm, found, missing, empty: norm.length < 2, sayAgain, complete: missing.length === 0, onlyCallsignMissing: missing.length === 1 && missing[0] === 'Call sign' };
}

/** Required-item labels (English ids from evaluate) in the current language, for coaching text only. */
function itemLabels(step: AtcStep, labels: string[]): string {
  const scn = ATC_SCENARIOS.find((s) => s.steps.includes(step));
  const local = scn ? lzAtc(scn).steps[scn.steps.indexOf(step)] : step;
  return labels.map((l) => { const j = step.required.findIndex((r) => r.label === l); return j >= 0 ? local.required[j]?.label ?? l : l; }).join(', ');
}

export interface ControllerTurn { atc: string; advance: boolean; coach?: string }

/** Decides the controller's next transmission from the learner's last message. */
export function controllerTurn(step: AtcStep, ev: AtcEval, attempt: number): ControllerTurn {
  const instruction = step.atc ? step.atc.replace(new RegExp(`^${CALLSIGN},\\s*`), '') : '';
  if (ev.empty) return { atc: 'Station calling Northfield, say again.', advance: false, coach: t('engine.atc.coach.empty') };
  if (ev.sayAgain) {
    return step.kind === 'readback'
      ? { atc: `${CALLSIGN}, I say again: ${instruction}`, advance: false, coach: t('engine.atc.coach.sayAgainGood') }
      : { atc: `${CALLSIGN}, pass your message.`, advance: false };
  }
  if (ev.complete) return { atc: step.kind === 'request' ? (step.reply ?? `${CALLSIGN}, roger.`) : `${CALLSIGN}, readback correct.`, advance: true };
  if (ev.onlyCallsignMissing) return { atc: step.kind === 'request' ? `Station calling Northfield, say again your call sign.` : `Readback correct. Confirm call sign?`, advance: attempt >= 1, coach: t('engine.atc.coach.callsign', { callsign: CALLSIGN }) };
  if (attempt >= 2) return { atc: `${CALLSIGN}, roger.`, advance: true, coach: t('engine.atc.coach.moveOn', { model: step.model }) };
  if (step.kind === 'readback') return { atc: `${CALLSIGN}, negative. I say again: ${instruction} Read back.`, advance: false, coach: t('engine.atc.coach.missingReadback', { items: itemLabels(step, ev.missing) }) };
  return { atc: `${CALLSIGN}, say again your request.`, advance: false, coach: t('engine.atc.coach.missingRequest', { items: itemLabels(step, ev.missing) }) };
}

/** Observations about wording. These are training hints based on the transcript text only. */
export function languageNotes(text: string, step: AtcStep): string[] {
  const n = ` ${normalize(text)} `;
  const notes: string[] = [];
  if (/ (yes|yeah|yep) /.test(n)) notes.push(t('engine.atc.notes.yes'));
  if (/ (no|nope) /.test(n)) notes.push(t('engine.atc.notes.no'));
  if (/ repeat /.test(n)) notes.push(t('engine.atc.notes.repeat'));
  if (/ (ok|okay) /.test(n)) notes.push(t('engine.atc.notes.okay'));
  if (/ over and out /.test(n)) notes.push(t('engine.atc.notes.overAndOut'));
  if (step.kind === 'readback' && / roger /.test(n) && step.required.length > 2) notes.push(t('engine.atc.notes.roger'));
  if (/ (um|uh|er|erm) /.test(n)) notes.push(t('engine.atc.notes.hesitation'));
  const words = n.trim().split(' ').filter(Boolean).length;
  const model = normalize(step.model).split(' ').length;
  if (step.style === 'Standard phraseology' && words > model * 1.8 + 4) notes.push(t('engine.atc.notes.tooLong'));
  return notes;
}

export interface TurnLog { step: number; attempt: number; text: string; spoken: boolean; confidence?: number; seconds?: number; ev: AtcEval; notes: string[] }

/** Provisional, per-dimension training feedback. Not an ICAO language proficiency rating. */
export function dimensionFeedback(log: TurnLog[], steps: number): { dim: string; note: string }[] {
  const spoken = log.filter((l) => l.spoken);
  const first = log.filter((l) => l.attempt === 0);
  const firstOk = first.filter((l) => l.ev.complete || l.ev.onlyCallsignMissing).length;
  const items = log.reduce((a, l) => ({ f: a.f + l.ev.found.length, t: a.t + l.ev.found.length + l.ev.missing.length }), { f: 0, t: 0 });
  const notes = log.flatMap((l) => l.notes).length;
  const conf = spoken.filter((l) => l.confidence && l.confidence > 0);
  const avgConf = conf.length ? Math.round((conf.reduce((a, l) => a + (l.confidence ?? 0), 0) / conf.length) * 100) : null;
  const timed = spoken.filter((l) => l.seconds && l.seconds > 0.5);
  const wpm = timed.length ? Math.round((timed.reduce((a, l) => a + l.ev.norm.split(' ').length, 0) / timed.reduce((a, l) => a + (l.seconds ?? 0), 0)) * 60) : null;
  const corrected = log.length - first.length;
  const total = Math.max(first.length, 1);
  return [
    { dim: t('engine.atc.dim.Pronunciation'), note: spoken.length
      ? (avgConf !== null ? t('engine.atc.fb.pronSpokenConf', { pct: fmtPct(avgConf / 100) }) : t('engine.atc.fb.pronSpoken'))
      : t('engine.atc.fb.pronTyped') },
    { dim: t('engine.atc.dim.Structure'), note: notes === 0 ? t('engine.atc.fb.structOk') : t('engine.atc.fb.structIssues', { n: notes }) },
    { dim: t('engine.atc.dim.Vocabulary'), note: t('engine.atc.fb.vocab', { found: items.f, total: items.t, pct: fmtPct(items.t ? items.f / items.t : 0) }) },
    { dim: t('engine.atc.dim.Fluency'), note: wpm !== null ? t('engine.atc.fb.fluency', { wpm }) : t('engine.atc.fb.fluencyTyped') },
    { dim: t('engine.atc.dim.Comprehension'), note: t(firstOk >= first.length * 0.8 ? 'engine.atc.fb.compGood' : 'engine.atc.fb.compWeak', { ok: firstOk, total }) },
    { dim: t('engine.atc.dim.Interactions'), note: log.some((l) => l.ev.sayAgain) ? t('engine.atc.fb.sayAgain')
      : t('engine.atc.fb.interactions', { exchanges: t('engine.atc.fb.exchanges', { n: steps }), corrections: t('engine.atc.fb.corrections', { n: corrected }) }) },
  ];
}
