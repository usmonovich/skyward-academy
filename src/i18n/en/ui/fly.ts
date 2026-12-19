// English UI strings: fly. The Fly page: mission list, filters, hangar, liveries and locked missions.
import { pl } from '../../types';

export default {
  notFound: 'Mission not found', backToMissions: 'Back to missions',
  locked: '{title} is locked',
  lockedEnglish: 'Pass the Aviation English exercise “{ex}” (60 percent or more) to unlock this flight.', itsExercise: 'its exercise', openExercise: 'Open the exercise',
  lockedLesson: 'Pass the assessment for “{lesson}” to unlock this mission.', itsLesson: 'its lesson', openLesson: 'Open the lesson',
  collectRewards: 'Collect rewards', continue: 'Continue',
  title: 'Fly', sub: 'Lessons unlock missions. Simplified games, not flight training.',
  starsWord: pl({ one: 'stars', other: 'stars' }),
  flown: pl({ one: '{n} missions flown', other: '{n} missions flown' }),
  upNext: 'Up next', lesson: 'Lesson: {title}', freeFlight: 'Free flight', flyThis: 'Fly this mission',
  find: 'Find a mission', summary: 'Mission summary',
  total: pl({ one: '{n} missions', other: '{n} missions' }), unlocked: '{n} unlocked', lockedCount: '{n} locked', threeStars: '{n} with 3 stars',
  searchLabel: 'Search missions', searchPlaceholder: 'Search by title or objective', track: 'Track', status: 'Status',
  matching: '{n} of {total} missions match', showingAll: 'Showing all {n} missions', clear: 'Clear filters',
  hangar: 'Virtual hangar', usedInFree: 'Used in free flights',
  acStats: 'Speed {min}–{max} {unit} · Agility {agility}',
  unlockProgress: 'Progress to unlock {name}', toUnlock: '{left} XP to unlock ({total} XP)',
  selected: 'Selected', select: 'Select', hide3d: 'Hide 3D', view3d: 'View in 3D',
  liveryGroup: 'Livery colour', livery: 'Livery:', liveryLocked: '{name}, unlocks at {xp} XP', liveryLockedTitle: '{name} — unlocks at {xp} XP',
  noMatch: 'No missions match those filters.',
  tierHeading: '{tier} missions',
  tierNote: {
    Beginner: 'Simple aircraft movement and obstacle avoidance.',
    Intermediate: 'Altitude, speed, wind, terrain and landings.',
    Advanced: 'Longer legs with weather and fuel.',
    Expert: 'Long airline-style sectors.',
  },
  teaches: 'Teaches:', englishFlight: 'Aviation English flight', challenge: 'Challenge', freeAlways: 'Free flight — always available', best: 'Best {n}',
  flyAgain: 'Fly again', fly: 'Fly', passEnglish: 'Pass the English exercise to unlock', passLesson: 'Pass the lesson to unlock',
  showAll: 'Show all {n} {tier} missions',
};
