// English UI strings: common. Shared words, subjects, exam pools, levels and tiers used across the app.

import { pl } from '../../types';
export default {
  continue: 'Continue', back: 'Back', close: 'Close', cancel: 'Cancel', save: 'Save', delete: 'Delete', next: 'Next', previous: 'Previous',
  start: 'Start', retry: 'Try again', reset: 'Reset', search: 'Search', loading: 'Loading…', yes: 'Yes', no: 'No', done: 'Done', open: 'Open',
  skip: 'Skip', show: 'Show', hide: 'Hide', locked: 'Locked', all: 'All', none: 'None', more: 'More', less: 'Less', on: 'On', off: 'Off',
  true: 'True', false: 'False', correct: 'Correct', incorrect: 'Incorrect', backToDashboard: 'Back to dashboard', xp: '{n} XP',
  minutes: pl({ one: '{n} minute', other: '{n} minutes' }), minShort: '{n} min', lessons: pl({ one: '{n} lesson', other: '{n} lessons' }),
  questions: pl({ one: '{n} question', other: '{n} questions' }), missions: pl({ one: '{n} mission', other: '{n} missions' }),
  stars: pl({ one: '{n} star', other: '{n} stars' }), days: pl({ one: '{n} day', other: '{n} days' }),
  subject: { Mathematics: 'Mathematics', Physics: 'Physics', Aviation: 'Aviation' },
  pool: { Mathematics: 'Mathematics', Physics: 'Physics', 'PPL theory': 'PPL theory', 'CPL theory': 'CPL theory', 'ATPL theory': 'ATPL theory', 'Aviation English': 'Aviation English' },
  level: { 1: 'Foundation', 2: 'Intermediate', 3: 'Advanced' },
  tier: { Beginner: 'Beginner', Intermediate: 'Intermediate', Advanced: 'Advanced', Expert: 'Expert' },
  style: { Arcade: 'Arcade', 'Educational simulation': 'Educational simulation' },
  qlabel: { 'Original practice question': 'Original practice question', 'Scenario-based training question': 'Scenario-based training question', 'Official publicly released question': 'Official publicly released question' },
  topicGeneral: 'General',
  disclaimer: 'Skyward Academy is a training aid. It does not issue pilot licences, ratings or ICAO language endorsements. Real licensing requires approved training, official examinations, flight experience and medical certification from your aviation authority.',
  tagline: 'Learn. Fly. Advance.',
};
