// Russian UI strings: gami. Must have exactly the keys of src/i18n/en/ui/gami.ts (checked by TypeScript).
import type { UiShape } from '../../types';

export default {
  ranks: {
    'Aviation Explorer': 'Исследователь авиации', 'Junior Cadet': 'Младший курсант', 'Flight Academy Cadet': 'Курсант лётной академии', 'Student Pilot': 'Пилот-курсант',
    'PPL Knowledge Graduate': 'Выпускник теории PPL', 'Commercial Aviation Cadet': 'Курсант коммерческой авиации', 'CPL Knowledge Graduate': 'Выпускник теории CPL',
    'Advanced Airline Cadet': 'Старший курсант авиакомпании', 'ATPL Knowledge Graduate': 'Выпускник теории ATPL', 'Skyward Academy Master': 'Мастер Skyward Academy',
  },
  stages: { 'ATPL Student': 'Слушатель ATPL', 'CPL Student': 'Слушатель CPL', 'PPL Student': 'Слушатель PPL', 'Pre-Flight Academy': 'Подготовительная академия', Beginner: 'Новичок' },
  achievements: {
    'first-lesson': { name: 'Допуск к учёбе', desc: 'Сдайте итоговый тест первого урока.' },
    'first-flight': { name: 'Первый полёт', desc: 'Выполните первую лётную миссию.' },
    'formula-master': { name: 'Мастер формул', desc: 'Поработайте с 5 разными интерактивными формулами.' },
    'physics-explorer': { name: 'Исследователь физики', desc: 'Пройдите 3 урока физики.' },
    'number-cruncher': { name: 'Повелитель чисел', desc: 'Пройдите 3 урока математики.' },
    'navigation-beginner': { name: 'Начинающий штурман', desc: 'Пройдите уроки «Векторы» и «Расстояние, скорость и время».' },
    'perfect-score': { name: 'Без единой ошибки', desc: 'Наберите 100 % в итоговом тесте урока.' },
    'perfect-landing': { name: 'Идеальная посадка', desc: 'Получите 3 звезды в миссии, которая заканчивается посадкой.' },
    'star-collector': { name: 'Собиратель звёзд', desc: 'Наберите 15 звёзд за миссии.' },
    'ppl-starter': { name: 'Наземная подготовка PPL', desc: 'Пройдите 2 урока PPL.' },
    'captain-thinking': { name: 'Мыслить как командир', desc: 'Выполните миссию продвинутого или экспертного уровня.' },
    'communication-champion': { name: 'Мастер радиообмена', desc: 'Пройдите сценарий с ИИ-диспетчером УВД.' },
    'english-explorer': { name: 'Знаток авиационного английского', desc: 'Выполните 4 упражнения по авиационному английскому.' },
    'card-shark': { name: 'Цепкая память', desc: 'Повторите 30 карточек.' },
    'exam-ready': { name: 'Готов к экзамену', desc: 'Наберите не менее 80 % в пробном экзамене минимум из 10 вопросов.' },
    'week-streak': { name: 'Семидневная привычка', desc: 'Занимайтесь в течение 7 разных дней.' },
    'ten-lessons': { name: 'Десять уроков позади', desc: 'Пройдите 10 уроков.' },
    'radio-ready': { name: 'Готов к радиосвязи', desc: 'Выполните полёт по авиационному английскому.' },
    'clear-readback': { name: 'Чёткое подтверждение', desc: 'Получите 3 звезды в наградном полёте за упражнение с диспетчером УВД.' },
    'sharp-ears': { name: 'Чуткий слух', desc: 'Получите 3 звезды в наградном полёте за аудирование.' },
  },
  dailies: {
    'd-correct': 'Правильно ответьте на 5 тренировочных вопросов', 'd-cards': 'Повторите 10 карточек', 'd-mission': 'Выполните 1 лётную миссию',
    'd-atc': 'Выполните 5 радиопередач диспетчеру УВД', 'd-physics': 'Решите 3 задачи по физике или математике',
  },
  rankNote: 'Учебное игровое звание',
} satisfies UiShape['gami'];
