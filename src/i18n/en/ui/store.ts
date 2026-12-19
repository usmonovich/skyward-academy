// English UI strings: store. Toasts and messages produced by the progress store. Backup reasons are stored in
// backups as English ids ('Automatic', 'Manual', 'Before restore', 'Before import') and translated only on display.
import { pl } from '../../types';

export default {
  dailyDone: 'Daily challenge complete  +{xp} XP',
  achievement: 'Achievement: {name}',
  aircraftUnlocked: 'Aircraft unlocked: {name}',
  newRank: 'New rank: {name}',
  rankNote: 'In-game educational rank',
  recovered: pl({ one: 'Your saved progress could not be read, so the automatic backup from {date} was restored ({xp} XP, {n} lessons passed).', other: 'Your saved progress could not be read, so the automatic backup from {date} was restored ({xp} XP, {n} lessons passed).' }),
  recoveredNone: 'Your saved progress could not be read and no backup was found. A copy of the unreadable data was kept in this browser.',
  backupGone: 'That backup no longer exists.',
  backupUnreadable: 'That backup could not be read.',
  notExport: 'This file is not a Skyward Academy progress export.',
  fileUnreadable: 'The file could not be read. Choose a JSON file exported from Skyward Academy.',
  backupReason: { Automatic: 'Automatic', Manual: 'Manual', 'Before restore': 'Before restore', 'Before import': 'Before import' },
};
