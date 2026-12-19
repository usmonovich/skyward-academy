// Russian UI strings: widgets. Must have exactly the keys of src/i18n/en/ui/widgets.ts (checked by TypeScript).
import { pl, type UiShape } from '../../types';

export default {
  back: 'Назад',
  progress: 'Прогресс',
  notifications: 'Уведомления',
  stars: pl({ one: '{n} звезда из 3', few: '{n} звезды из 3', many: '{n} звёзд из 3', other: '{n} звезды из 3' }),
  pathLessons: pl({ one: '{done} / {n} урок', few: '{done} / {n} урока', many: '{done} / {n} уроков', other: '{done} / {n} урока' }),
  pathUnit: '{done} / {n} {unit}',
  pathLabel: 'Прогресс: {title}',
  aircraft: '{name}, {cls}',
  aircraftLocked: '{name}, {cls}, закрыт',
} satisfies UiShape['widgets'];
