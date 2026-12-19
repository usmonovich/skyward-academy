// Russian UI strings: store. Must have exactly the keys of src/i18n/en/ui/store.ts (checked by TypeScript).
import { pl, type UiShape } from '../../types';

export default {
  dailyDone: 'Ежедневное задание выполнено  +{xp} XP',
  achievement: 'Достижение: {name}',
  aircraftUnlocked: 'Открыт самолёт: {name}',
  newRank: 'Новое звание: {name}',
  rankNote: 'Игровое учебное звание',
  recovered: pl({ one: 'Сохранённый прогресс не удалось прочитать, поэтому восстановлена автоматическая резервная копия от {date} ({xp} XP, пройден {n} урок).', few: 'Сохранённый прогресс не удалось прочитать, поэтому восстановлена автоматическая резервная копия от {date} ({xp} XP, пройдено {n} урока).', many: 'Сохранённый прогресс не удалось прочитать, поэтому восстановлена автоматическая резервная копия от {date} ({xp} XP, пройдено {n} уроков).', other: 'Сохранённый прогресс не удалось прочитать, поэтому восстановлена автоматическая резервная копия от {date} ({xp} XP, пройдено {n} урока).' }),
  recoveredNone: 'Сохранённый прогресс не удалось прочитать, а резервная копия не найдена. Копия нечитаемых данных сохранена в этом браузере.',
  backupGone: 'Этой резервной копии больше нет.',
  backupUnreadable: 'Эту резервную копию не удалось прочитать.',
  notExport: 'Этот файл не является экспортом прогресса Skyward Academy.',
  fileUnreadable: 'Не удалось прочитать файл. Выберите JSON-файл, экспортированный из Skyward Academy.',
  backupReason: { Automatic: 'Автоматическая', Manual: 'Ручная', 'Before restore': 'Перед восстановлением', 'Before import': 'Перед импортом' },
} satisfies UiShape['store'];
