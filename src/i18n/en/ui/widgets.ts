// English UI strings: widgets. Generic components in src/components/ui.tsx.
import { pl } from '../../types';

export default {
  back: 'Back',
  progress: 'Progress',
  notifications: 'Notifications',
  stars: pl({ one: '{n} of 3 stars', other: '{n} of 3 stars' }),
  pathLessons: pl({ one: '{done} / {n} lessons', other: '{done} / {n} lessons' }),
  pathUnit: '{done} / {n} {unit}',
  pathLabel: '{title} progress',
  aircraft: '{name}, {cls}',
  aircraftLocked: '{name}, {cls}, locked',
};
