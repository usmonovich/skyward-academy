// Russian UI strings: common. Must have exactly the keys of src/i18n/en/ui/common.ts (checked by TypeScript).
import { pl, type UiShape } from '../../types';

export default {
  continue: 'Продолжить', back: 'Назад', close: 'Закрыть', cancel: 'Отмена', save: 'Сохранить', delete: 'Удалить', next: 'Далее', previous: 'Назад',
  start: 'Начать', retry: 'Попробовать снова', reset: 'Сбросить', search: 'Поиск', loading: 'Загрузка…', yes: 'Да', no: 'Нет', done: 'Готово', open: 'Открыть',
  skip: 'Пропустить', show: 'Показать', hide: 'Скрыть', locked: 'Закрыто', all: 'Все', none: 'Нет', more: 'Ещё', less: 'Меньше', on: 'Вкл.', off: 'Выкл.',
  true: 'Верно', false: 'Неверно', correct: 'Правильно', incorrect: 'Неправильно', backToDashboard: 'На главную', xp: '{n} XP',
  minutes: pl({ one: '{n} минута', few: '{n} минуты', many: '{n} минут', other: '{n} минуты' }), minShort: '{n} мин',
  lessons: pl({ one: '{n} урок', few: '{n} урока', many: '{n} уроков', other: '{n} урока' }),
  questions: pl({ one: '{n} вопрос', few: '{n} вопроса', many: '{n} вопросов', other: '{n} вопроса' }),
  missions: pl({ one: '{n} миссия', few: '{n} миссии', many: '{n} миссий', other: '{n} миссии' }),
  stars: pl({ one: '{n} звезда', few: '{n} звезды', many: '{n} звёзд', other: '{n} звезды' }),
  days: pl({ one: '{n} день', few: '{n} дня', many: '{n} дней', other: '{n} дня' }),
  subject: { Mathematics: 'Математика', Physics: 'Физика', Aviation: 'Авиация' },
  pool: { Mathematics: 'Математика', Physics: 'Физика', 'PPL theory': 'Теория PPL', 'CPL theory': 'Теория CPL', 'ATPL theory': 'Теория ATPL', 'Aviation English': 'Авиационный английский' },
  level: { 1: 'Базовый', 2: 'Средний', 3: 'Продвинутый' },
  tier: { Beginner: 'Начальный', Intermediate: 'Средний', Advanced: 'Продвинутый', Expert: 'Эксперт' },
  style: { Arcade: 'Аркада', 'Educational simulation': 'Учебная симуляция' },
  qlabel: { 'Original practice question': 'Авторский тренировочный вопрос', 'Scenario-based training question': 'Ситуационный учебный вопрос', 'Official publicly released question': 'Официально опубликованный вопрос' },
  topicGeneral: 'Общее',
  disclaimer: 'Skyward Academy — учебное пособие. Приложение не выдаёт пилотских свидетельств, квалификационных отметок и подтверждений уровня языковой подготовки ИКАО. Для получения настоящего свидетельства нужны одобренная подготовка, официальные экзамены, лётный опыт и медицинское заключение вашего авиационного органа.',
  tagline: 'Учись. Летай. Расти.',
} satisfies UiShape['common'];
