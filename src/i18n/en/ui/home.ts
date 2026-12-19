// English UI strings: home. The shape of this object defines the keys every language must provide.
import { pl } from '../../types';

export default {
  welcome: 'Welcome back, {name}',
  nextUp: 'Next up: {title}. About {n} minutes.',
  allPassed: 'You have passed every published lesson. Keep sharp with exams and flashcards.',
  continueLearning: 'Continue Learning',
  flyMission: 'Fly a mission',
  xpToNext: '{n} XP to {rank}',
  highestRank: 'Highest rank reached',
  progressToNextRank: 'Progress to next rank',
  currentAircraft: 'Current aircraft: {name}. Open the hangar.',
  stats: { label: 'Your statistics', overall: 'Overall progress', streak: 'Learning streak', xp: 'Experience points', badges: 'Badges earned' },
  glance: {
    label: 'At a glance', nextFlight: 'Next flight', nextAircraft: 'Next aircraft · {n} XP to go', hangar: 'Hangar', unlocked: '{name} unlocked',
    allUnlocked: 'All aircraft unlocked', progressTo: 'Progress to {name}', latestBadge: 'Latest badge', badges: 'Badges', firstBadge: 'Earn your first badge',
  },
  map: {
    title: 'Your career map', label: 'Career progression map', stageAria: '{name}: {n} percent complete', stage: 'STAGE {n}',
    preflight: 'Pre-Flight Academy', preflightSub: 'Mathematics and Physics', ppl: 'Private Pilot', cpl: 'Commercial Pilot', atpl: 'Airline Transport',
  },
  english: { title: 'ICAO Aviation English — parallel track', count: '{done} of {total} exercises', progress: 'Aviation English progress' },
  daily: {
    title: 'Daily challenge', completed: 'Completed', reward: '+{n} XP', progress: 'Daily challenge progress',
    comeBack: 'Come back tomorrow for a new one.', count: '{n} of {target} · optional',
  },
  fact: { title: 'Daily aviation fact', source: 'Source: {source}', sourceRef: '{title} ({org}, {ref})' },
  plan: {
    title: "Today's study plan", goal: '{n} min goal',
    cards: pl({ one: 'Review {n} due flashcard', other: 'Review {n} due flashcards' }),
    mistakes: pl({ one: 'Retry {n} questions from your mistake queue', other: 'Retry {n} questions from your mistake queue' }),
    revise: 'Revise "{title}"',
    newLesson: 'New lesson: "{title}"',
    challenge: 'Optional challenge: 10-question timed practice exam',
    english: 'Aviation English: one short exercise',
    allDone: 'You have passed every published lesson. Keep your knowledge fresh with flashcards and practice exams while new lessons are developed.',
    pace: pl({
      one: 'At {min} minutes a day, five days a week, plan about {n} new lesson per week plus daily flashcards.',
      other: 'At {min} minutes a day, five days a week, plan about {n} new lessons per week plus daily flashcards.',
    }),
    remain: pl({ one: '{n} published lesson remain — roughly {weeks}.', other: '{n} published lessons remain — roughly {weeks}.' }),
    weeks: pl({ one: '{n} week', other: '{n} weeks' }),
  },
  heat: {
    title: 'Learning heatmap', sub: 'Accuracy by topic',
    empty: 'Answer a few practice questions and your strongest and weakest topics will appear here.',
    cell: '{correct} of {total} correct',
  },
  hangar: { title: 'Virtual hangar', open: 'Open hangar', unlocksAt: 'Unlocks at {n} XP' },
};
