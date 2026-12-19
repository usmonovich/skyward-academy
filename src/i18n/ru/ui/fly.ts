// Russian UI strings: fly. Must have exactly the keys of src/i18n/en/ui/fly.ts (checked by TypeScript).
import { pl, type UiShape } from '../../types';

export default {
  notFound: 'Миссия не найдена', backToMissions: 'К списку миссий',
  locked: '«{title}» пока закрыта',
  lockedEnglish: 'Выполните упражнение по авиационному английскому «{ex}» (на 60 % или больше), чтобы открыть этот полёт.', itsExercise: 'нужное упражнение', openExercise: 'Открыть упражнение',
  lockedLesson: 'Сдайте итоговый тест урока «{lesson}», чтобы открыть эту миссию.', itsLesson: 'нужный урок', openLesson: 'Открыть урок',
  collectRewards: 'Забрать награды', continue: 'Продолжить',
  title: 'Полёты', sub: 'Уроки открывают миссии. Это упрощённые игры, а не лётная подготовка.',
  starsWord: pl({ one: 'звезда', few: 'звезды', many: 'звёзд', other: 'звезды' }),
  flown: pl({ one: '{n} миссия выполнена', few: '{n} миссии выполнено', many: '{n} миссий выполнено', other: '{n} миссии выполнено' }),
  upNext: 'Следующая', lesson: 'Урок: {title}', freeFlight: 'Свободный полёт', flyThis: 'Лететь',
  find: 'Найти миссию', summary: 'Сводка по миссиям',
  total: pl({ one: '{n} миссия', few: '{n} миссии', many: '{n} миссий', other: '{n} миссии' }), unlocked: 'Открыто: {n}', lockedCount: 'Закрыто: {n}', threeStars: 'С 3 звёздами: {n}',
  searchLabel: 'Поиск миссий', searchPlaceholder: 'Поиск по названию или задаче', track: 'Направление', status: 'Статус',
  matching: 'Найдено миссий: {n} из {total}', showingAll: 'Показаны все миссии: {n}', clear: 'Сбросить фильтры',
  hangar: 'Виртуальный ангар', usedInFree: 'Для свободных полётов',
  acStats: 'Скорость {min}–{max} {unit} · Манёвренность {agility}',
  unlockProgress: 'Прогресс до открытия {name}', toUnlock: 'До открытия {left} XP (нужно {total} XP)',
  selected: 'Выбран', select: 'Выбрать', hide3d: 'Скрыть 3D', view3d: 'Смотреть в 3D',
  liveryGroup: 'Цвет окраски', livery: 'Окраска:', liveryLocked: '{name}, откроется при {xp} XP', liveryLockedTitle: '{name} — откроется при {xp} XP',
  noMatch: 'Под эти фильтры не подходит ни одна миссия.',
  tierHeading: 'Миссии: {tier}',
  tierNote: {
    Beginner: 'Простое управление самолётом и обход препятствий.',
    Intermediate: 'Высота, скорость, ветер, рельеф и посадки.',
    Advanced: 'Более длинные участки с погодой и расходом топлива.',
    Expert: 'Длинные рейсы, как в авиакомпании.',
  },
  teaches: 'Чему учит:', englishFlight: 'Полёт по авиационному английскому', challenge: 'Испытание', freeAlways: 'Свободный полёт — доступен всегда', best: 'Рекорд {n}',
  flyAgain: 'Лететь ещё раз', fly: 'Лететь', passEnglish: 'Выполните упражнение по английскому, чтобы открыть', passLesson: 'Сдайте урок, чтобы открыть',
  showAll: 'Показать все миссии уровня «{tier}» ({n})',
} satisfies UiShape['fly'];
