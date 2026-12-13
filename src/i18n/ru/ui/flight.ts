// Russian UI strings: flight. Must have exactly the keys of src/i18n/en/ui/flight.ts (checked by TypeScript).
import type { UiShape } from '../../types';

export default {
  stage: {
    intro: 'Этап 1, начало: освойтесь в полёте и соберите первые кольца.',
    main: 'Этап 2, основной полёт: держите ровный ритм от кольца к кольцу.',
    challenge: 'Этап 3, испытание: условия усложняются, опасностей больше. Смотрите дальше вперёд.',
    finish: 'Финишный отрезок: соберите последние кольца и пересеките финишную черту.',
    finishLanding: 'Заход на посадку: выйдите на ось ВПП, снизьте скорость и посадите самолёт на полосу.',
  },
} satisfies UiShape['flight'];
