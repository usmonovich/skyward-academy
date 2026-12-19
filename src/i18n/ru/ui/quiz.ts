// Russian UI strings: quiz. Must have exactly the keys of src/i18n/en/ui/quiz.ts (checked by TypeScript).
import type { UiShape } from '../../types';

export default {
  true: 'Верно',
  false: 'Неверно',
  options: 'Варианты ответа',
  trueFalse: 'Верно или неверно',
  yourAnswer: 'Ваш ответ',
  typeNumber: 'Введите число',
  moveUp: 'Переместить «{item}» выше',
  moveDown: 'Переместить «{item}» ниже',
  matchFor: 'Соответствие для «{item}»',
  choose: 'Выберите…',
  correct: 'Правильно.',
  notQuite: 'Не совсем так.',
  correctAnswer: 'Правильный ответ:',
  none: 'Вопросов пока нет.',
  progress: 'Вопрос {n} из {total}',
  unsave: 'Убрать из сохранённых вопросов',
  save: 'Сохранить вопрос',
  completed: 'Пройдено вопросов',
  defaultHint: 'Запишите, что дано и что нужно найти, затем найдите в уроке подходящую идею.',
  hint: 'Дайте подсказку',
  check: 'Проверить ответ',
  next: 'Следующий вопрос',
  finish: 'Завершить',
  grades: {
    Again: 'Снова', Hard: 'Трудно', Good: 'Хорошо', Easy: 'Легко',
    againWhen: 'через 10 мин', hardWhen: 'короткий интервал', goodWhen: 'обычный интервал', easyWhen: 'длинный интервал',
  },
} satisfies UiShape['quiz'];
