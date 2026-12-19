// English UI strings: engine. The shape of this object defines the keys every language must provide.
// Coaching, language notes and training feedback of the virtual controller (src/engine/atc.ts) and the browser
// speech-recognition messages (src/engine/speech.ts). Quoted radio words ("say again", "affirm") stay English.
import { pl } from '../../types';

export default {
  atc: {
    coach: {
      empty: 'Nothing was received. Speak or type your transmission, then transmit.',
      sayAgainGood: 'Good: "say again" is the correct way to ask for a repeat.',
      callsign: 'End every readback with your call sign: "{callsign}".',
      moveOn: 'We will move on. A complete transmission would be: "{model}"',
      missingReadback: 'Missing from your readback: {items}.',
      missingRequest: 'Your message should include: {items}.',
    },
    notes: {
      yes: 'Use "affirm" instead of "yes".',
      no: 'Use "negative" instead of "no".',
      repeat: 'Use "say again" instead of "repeat".',
      okay: 'Avoid "okay". Read back the instruction or say "wilco".',
      overAndOut: '"Over and out" is not used. End with your call sign.',
      roger: '"Roger" is not a readback. Safety-critical items must be repeated.',
      hesitation: 'Hesitation sounds were transcribed. Pause silently, then transmit the whole message.',
      tooLong: 'Your transmission is much longer than necessary. Standard phraseology is short and exact.',
    },
    dim: { Pronunciation: 'Pronunciation', Structure: 'Structure', Vocabulary: 'Vocabulary', Fluency: 'Fluency', Comprehension: 'Comprehension', Interactions: 'Interactions' },
    fb: {
      pronSpoken: 'Not scored. A text transcript cannot measure pronunciation. Compare the transcript with what you meant to say, and ask a qualified instructor for pronunciation feedback.',
      pronSpokenConf: 'Not scored. A text transcript cannot measure pronunciation. The speech recogniser\'s average confidence was {pct} — low values can also come from noise or the recogniser itself. Compare the transcript with what you meant to say, and ask a qualified instructor for pronunciation feedback.',
      pronTyped: 'Not assessed: you typed your transmissions. Use the microphone to practise speaking.',
      structOk: 'No structural problems were detected in the transcript.',
      structIssues: pl({ one: '{n} wording issue noted. See the suggestions under each transmission.', other: '{n} wording issues noted. See the suggestions under each transmission.' }),
      vocab: 'You used {found} of {total} expected phraseology items across all attempts ({pct}).',
      fluency: 'Estimated speaking rate about {wpm} words per minute, including pauses. Around 100 words per minute is recommended for radiotelephony. This is a rough estimate.',
      fluencyTyped: 'Not assessed in typed mode.',
      compGood: '{ok} of {total} transmissions were complete on the first attempt, which suggests you understood the instructions well.',
      compWeak: '{ok} of {total} transmissions were complete on the first attempt, which suggests some instructions were not fully understood.',
      sayAgain: 'You asked for a repeat with "say again" — an appropriate way to resolve uncertainty.',
      exchanges: pl({ one: '{n} exchange', other: '{n} exchanges' }),
      corrections: pl({ one: '{n} corrected attempt', other: '{n} corrected attempts' }),
      interactions: 'You completed {exchanges} with {corrections}. Remember you can always ask the controller to "say again".',
    },
  },
  speech: {
    notAllowed: 'Microphone permission was denied. Allow microphone access in your browser, or type your transmission instead.',
    serviceNotAllowed: 'Speech recognition is blocked in this browser. Type your transmission instead.',
    noSpeech: 'No speech was detected. Check your microphone and try again, or type your transmission.',
    audioCapture: 'No microphone was found. Connect one, or type your transmission.',
    network: 'Speech recognition needs an internet connection in this browser. Type your transmission instead.',
    unknown: 'Speech recognition error: {code}. You can type your transmission instead.',
    unavailable: 'Speech recognition is not available in this browser. Type your transmission instead.',
    startFailed: 'Could not start speech recognition. Type your transmission instead.',
  },
};
