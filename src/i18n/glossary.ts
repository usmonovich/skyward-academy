// Central bilingual terminology glossary (English -> Russian). Every Russian translation uses these terms, so the
// same idea has the same name in every lesson, question, mission and screen. Search also uses it: a Russian query
// finds content through the English term and its abbreviation, and an English abbreviation finds Russian text.
// Abbreviations that stay in Latin letters in Russian: ICAO, EASA, FAA, PPL, CPL, ATPL, METAR, TAF, SIGMET, VOR, DME,
// ILS, NDB, GNSS, GPS, RNAV, PBN, QNH, QFE, QNE, ATIS, VFR, IFR, VMC, IMC, ISA, TAS, IAS, CAS, EAS, FL, NM, CRM, MCC,
// TCAS, ETOPS, FMS, EFIS, APU, CG (also ЦТ), MAC (also САХ), UTC, Vref, V1, VR, V2, Mach (число Маха).

export interface GlossaryTerm { en: string; ru: string; abbr?: string; ruAbbr?: string; note?: string }

export const TERMS: GlossaryTerm[] = [
  // Mathematics
  { en: 'unit', ru: 'единица измерения' }, { en: 'conversion factor', ru: 'переводной коэффициент' }, { en: 'equation', ru: 'уравнение' },
  { en: 'formula', ru: 'формула' }, { en: 'rearrange a formula', ru: 'выразить величину из формулы' }, { en: 'subject of a formula', ru: 'искомая величина (выраженная из формулы)' },
  { en: 'fraction', ru: 'дробь' }, { en: 'percentage', ru: 'процент' }, { en: 'ratio', ru: 'отношение' }, { en: 'proportion', ru: 'пропорция' },
  { en: 'directly proportional', ru: 'прямо пропорциональный' }, { en: 'inversely proportional', ru: 'обратно пропорциональный' },
  { en: 'power (exponent)', ru: 'степень (показатель степени)' }, { en: 'square root', ru: 'квадратный корень' }, { en: 'scientific notation', ru: 'стандартный вид числа' },
  { en: 'significant figures', ru: 'значащие цифры' }, { en: 'rounding', ru: 'округление' }, { en: 'estimate', ru: 'оценка (прикидка)' },
  { en: 'negative number', ru: 'отрицательное число' }, { en: 'decimal', ru: 'десятичная дробь' }, { en: 'angle', ru: 'угол' },
  { en: 'right-angled triangle', ru: 'прямоугольный треугольник' }, { en: 'hypotenuse', ru: 'гипотенуза' }, { en: 'Pythagoras’ theorem', ru: 'теорема Пифагора' },
  { en: 'sine', ru: 'синус' }, { en: 'cosine', ru: 'косинус' }, { en: 'tangent', ru: 'тангенс' }, { en: 'vector', ru: 'вектор' },
  { en: 'component', ru: 'составляющая' }, { en: 'gradient (slope)', ru: 'уклон (угловой коэффициент)' }, { en: 'function', ru: 'функция' },
  { en: 'graph', ru: 'график' }, { en: 'linear relationship', ru: 'линейная зависимость' }, { en: 'quadratic', ru: 'квадратичный' },
  { en: 'rate of change', ru: 'скорость изменения' }, { en: 'derivative', ru: 'производная' }, { en: 'mean (average)', ru: 'среднее значение' },
  { en: 'weighted average', ru: 'средневзвешенное значение' }, { en: 'probability', ru: 'вероятность' }, { en: 'logarithm', ru: 'логарифм' },
  { en: 'sequence', ru: 'последовательность' }, { en: 'inequality', ru: 'неравенство' }, { en: 'simultaneous equations', ru: 'система уравнений' },
  { en: '1-in-60 rule', ru: 'правило «1 на 60»' }, { en: 'exponential decay', ru: 'экспоненциальное убывание' }, { en: 'circumference', ru: 'длина окружности' },
  // Physics
  { en: 'speed', ru: 'скорость' }, { en: 'velocity', ru: 'скорость (векторная величина)' }, { en: 'acceleration', ru: 'ускорение' },
  { en: 'force', ru: 'сила' }, { en: 'mass', ru: 'масса' }, { en: 'weight', ru: 'вес (сила тяжести)' }, { en: 'momentum', ru: 'импульс тела' },
  { en: 'moment of inertia', ru: 'момент инерции' }, { en: 'moment (torque)', ru: 'момент силы' }, { en: 'energy', ru: 'энергия' },
  { en: 'kinetic energy', ru: 'кинетическая энергия' }, { en: 'potential energy', ru: 'потенциальная энергия' }, { en: 'work', ru: 'работа' },
  { en: 'power', ru: 'мощность' }, { en: 'pressure', ru: 'давление' }, { en: 'density', ru: 'плотность' }, { en: 'temperature', ru: 'температура' },
  { en: 'gravity', ru: 'сила тяжести (гравитация)' }, { en: 'free fall', ru: 'свободное падение' }, { en: 'friction', ru: 'трение' },
  { en: 'Newton’s laws', ru: 'законы Ньютона' }, { en: 'equilibrium', ru: 'равновесие' }, { en: 'centripetal force', ru: 'центростремительная сила' },
  { en: 'buoyancy', ru: 'выталкивающая сила (сила Архимеда)' }, { en: 'Bernoulli’s principle', ru: 'закон Бернулли' }, { en: 'viscosity', ru: 'вязкость' },
  { en: 'humidity', ru: 'влажность' }, { en: 'dew point', ru: 'точка росы' }, { en: 'lapse rate', ru: 'вертикальный градиент температуры' },
  { en: 'adiabatic', ru: 'адиабатический' }, { en: 'oscillation', ru: 'колебание' }, { en: 'frequency', ru: 'частота' }, { en: 'wavelength', ru: 'длина волны' },
  { en: 'Doppler effect', ru: 'эффект Доплера' }, { en: 'current', ru: 'сила тока' }, { en: 'voltage', ru: 'напряжение' }, { en: 'resistance', ru: 'сопротивление' },
  { en: 'induction', ru: 'электромагнитная индукция' }, { en: 'gyroscope', ru: 'гироскоп' }, { en: 'precession', ru: 'прецессия' },
  { en: 'terminal velocity', ru: 'предельная скорость падения' }, { en: 'projectile', ru: 'тело, брошенное под углом к горизонту' },
  // Aerodynamics and aircraft
  { en: 'lift', ru: 'подъёмная сила' }, { en: 'drag', ru: 'сила аэродинамического сопротивления', note: 'short form: сопротивление' },
  { en: 'induced drag', ru: 'индуктивное сопротивление' }, { en: 'parasite drag', ru: 'вредное сопротивление' }, { en: 'thrust', ru: 'тяга' },
  { en: 'angle of attack', ru: 'угол атаки', abbr: 'AoA' }, { en: 'critical angle of attack', ru: 'критический угол атаки' }, { en: 'stall', ru: 'сваливание' },
  { en: 'stall speed', ru: 'скорость сваливания' }, { en: 'spin', ru: 'штопор' }, { en: 'load factor', ru: 'перегрузка', abbr: 'n' },
  { en: 'lift coefficient', ru: 'коэффициент подъёмной силы', abbr: 'CL' }, { en: 'drag coefficient', ru: 'коэффициент сопротивления', abbr: 'CD' },
  { en: 'aerofoil', ru: 'аэродинамический профиль' }, { en: 'chord', ru: 'хорда' }, { en: 'camber', ru: 'кривизна профиля' }, { en: 'wing loading', ru: 'нагрузка на крыло' },
  { en: 'aspect ratio', ru: 'удлинение крыла' }, { en: 'centre of gravity', ru: 'центр тяжести', abbr: 'CG', ruAbbr: 'ЦТ' },
  { en: 'centre of pressure', ru: 'центр давления' }, { en: 'mean aerodynamic chord', ru: 'средняя аэродинамическая хорда', abbr: 'MAC', ruAbbr: 'САХ' },
  { en: 'mass and balance', ru: 'масса и центровка' }, { en: 'arm', ru: 'плечо' }, { en: 'stability', ru: 'устойчивость' }, { en: 'trim', ru: 'балансировка (триммирование)' },
  { en: 'aileron', ru: 'элерон' }, { en: 'elevator', ru: 'руль высоты' }, { en: 'rudder', ru: 'руль направления' }, { en: 'flaps', ru: 'закрылки' },
  { en: 'slats', ru: 'предкрылки' }, { en: 'spoilers', ru: 'интерцепторы' }, { en: 'stabiliser (tailplane)', ru: 'стабилизатор' }, { en: 'fin', ru: 'киль' },
  { en: 'fuselage', ru: 'фюзеляж' }, { en: 'landing gear', ru: 'шасси' }, { en: 'propeller', ru: 'воздушный винт' }, { en: 'pitot tube', ru: 'приёмник полного давления (трубка Пито)' },
  { en: 'static port', ru: 'приёмник статического давления' }, { en: 'airspeed indicator', ru: 'указатель скорости' }, { en: 'altimeter', ru: 'высотомер' },
  { en: 'vertical speed indicator', ru: 'вариометр' }, { en: 'attitude indicator', ru: 'авиагоризонт' }, { en: 'heading indicator', ru: 'указатель курса' },
  { en: 'pitch', ru: 'тангаж' }, { en: 'roll (bank)', ru: 'крен' }, { en: 'yaw', ru: 'рыскание' }, { en: 'Mach number', ru: 'число Маха', abbr: 'M' },
  { en: 'swept wing', ru: 'стреловидное крыло' }, { en: 'turbofan', ru: 'турбовентиляторный двигатель' }, { en: 'turboprop', ru: 'турбовинтовой двигатель' },
  { en: 'piston engine', ru: 'поршневой двигатель' }, { en: 'carburettor icing', ru: 'обледенение карбюратора' }, { en: 'pressurisation', ru: 'герметизация кабины (наддув)' },
  // Speeds and navigation
  { en: 'indicated airspeed', ru: 'приборная воздушная скорость', abbr: 'IAS' }, { en: 'calibrated airspeed', ru: 'исправленная воздушная скорость', abbr: 'CAS' },
  { en: 'true airspeed', ru: 'истинная воздушная скорость', abbr: 'TAS' }, { en: 'groundspeed', ru: 'путевая скорость', abbr: 'GS' },
  { en: 'knot', ru: 'узел', abbr: 'kt', ruAbbr: 'уз' }, { en: 'nautical mile', ru: 'морская миля', abbr: 'NM' }, { en: 'foot', ru: 'фут', abbr: 'ft' },
  { en: 'heading', ru: 'курс' }, { en: 'track', ru: 'путевой угол (линия пути)' }, { en: 'drift', ru: 'снос' }, { en: 'wind correction angle', ru: 'угол упреждения (поправка на ветер)' },
  { en: 'wind triangle', ru: 'навигационный треугольник скоростей' }, { en: 'dead reckoning', ru: 'счисление пути' }, { en: 'bearing', ru: 'пеленг' },
  { en: 'waypoint', ru: 'путевая точка' }, { en: 'great circle', ru: 'ортодромия (дуга большого круга)' }, { en: 'rhumb line', ru: 'локсодромия' },
  { en: 'magnetic variation', ru: 'магнитное склонение' }, { en: 'deviation (compass)', ru: 'девиация' }, { en: 'altitude', ru: 'абсолютная высота' },
  { en: 'height', ru: 'относительная высота (высота над уровнем)' }, { en: 'elevation', ru: 'превышение (высота местности над уровнем моря)' },
  { en: 'flight level', ru: 'эшелон полёта', abbr: 'FL' }, { en: 'pressure altitude', ru: 'барометрическая высота' }, { en: 'density altitude', ru: 'высота по плотности' },
  { en: 'transition altitude', ru: 'высота перехода' }, { en: 'glide path', ru: 'глиссада' }, { en: 'localiser', ru: 'курсовой маяк' },
  { en: 'Instrument Landing System', ru: 'система посадки по приборам', abbr: 'ILS' }, { en: 'International Standard Atmosphere', ru: 'международная стандартная атмосфера', abbr: 'ISA', ruAbbr: 'МСА' },
  // Phases of flight and operations
  { en: 'take-off', ru: 'взлёт' }, { en: 'climb', ru: 'набор высоты' }, { en: 'cruise', ru: 'крейсерский полёт' }, { en: 'descent', ru: 'снижение' },
  { en: 'approach', ru: 'заход на посадку' }, { en: 'landing', ru: 'посадка' }, { en: 'go-around', ru: 'уход на второй круг' }, { en: 'missed approach', ru: 'прерванный заход на посадку' },
  { en: 'runway', ru: 'взлётно-посадочная полоса', ruAbbr: 'ВПП' }, { en: 'taxiway', ru: 'рулёжная дорожка', ruAbbr: 'РД' }, { en: 'apron', ru: 'перрон' },
  { en: 'holding point', ru: 'место ожидания у ВПП (предварительный старт)' }, { en: 'threshold', ru: 'порог ВПП' }, { en: 'touchdown zone', ru: 'зона приземления' },
  { en: 'circuit (traffic pattern)', ru: 'круг полётов' }, { en: 'downwind', ru: 'участок по ветру (между вторым и третьим разворотами)' },
  { en: 'final approach', ru: 'конечный этап захода на посадку (посадочная прямая)' }, { en: 'crosswind', ru: 'боковой ветер' }, { en: 'headwind', ru: 'встречный ветер' },
  { en: 'tailwind', ru: 'попутный ветер' }, { en: 'gust', ru: 'порыв ветра' }, { en: 'windshear', ru: 'сдвиг ветра' }, { en: 'wake turbulence', ru: 'спутный след' },
  { en: 'debrief', ru: 'разбор полёта' }, { en: 'briefing', ru: 'предполётный инструктаж (брифинг)' }, { en: 'checklist', ru: 'карта контрольных проверок' },
  { en: 'fuel planning', ru: 'расчёт топлива' }, { en: 'alternate aerodrome', ru: 'запасной аэродром' }, { en: 'aerodrome', ru: 'аэродром' },
  { en: 'air traffic control', ru: 'управление воздушным движением', abbr: 'ATC', ruAbbr: 'УВД' }, { en: 'air traffic controller', ru: 'диспетчер УВД' },
  { en: 'readback', ru: 'повторение (квитирование) указаний' }, { en: 'call sign', ru: 'позывной' }, { en: 'clearance', ru: 'разрешение (диспетчерское)' },
  { en: 'phraseology', ru: 'фразеология радиообмена' }, { en: 'radiotelephony', ru: 'радиотелефонная связь' }, { en: 'transponder', ru: 'ответчик' },
  { en: 'squawk', ru: 'код ответчика' }, { en: 'distress (MAYDAY)', ru: 'бедствие (MAYDAY)' }, { en: 'urgency (PAN PAN)', ru: 'срочность (PAN PAN)' },
  { en: 'airspace', ru: 'воздушное пространство' }, { en: 'controlled airspace', ru: 'контролируемое воздушное пространство' },
  { en: 'Visual Flight Rules', ru: 'правила визуальных полётов', abbr: 'VFR', ruAbbr: 'ПВП' }, { en: 'Instrument Flight Rules', ru: 'правила полётов по приборам', abbr: 'IFR', ruAbbr: 'ППП' },
  { en: 'pilot in command', ru: 'командир воздушного судна', abbr: 'PIC', ruAbbr: 'КВС' }, { en: 'first officer', ru: 'второй пилот' }, { en: 'aircraft', ru: 'воздушное судно (самолёт)' },
  { en: 'licence', ru: 'свидетельство' }, { en: 'rating', ru: 'квалификационная отметка' }, { en: 'medical certificate', ru: 'медицинское заключение' },
  { en: 'threat and error management', ru: 'управление угрозами и ошибками', abbr: 'TEM' }, { en: 'crew resource management', ru: 'управление ресурсами экипажа', abbr: 'CRM' },
  // Meteorology
  { en: 'front', ru: 'атмосферный фронт' }, { en: 'cold front', ru: 'холодный фронт' }, { en: 'warm front', ru: 'тёплый фронт' }, { en: 'thunderstorm', ru: 'гроза' },
  { en: 'cumulonimbus', ru: 'кучево-дождевые облака', abbr: 'Cb' }, { en: 'icing', ru: 'обледенение' }, { en: 'turbulence', ru: 'турбулентность' },
  { en: 'visibility', ru: 'видимость' }, { en: 'cloud base', ru: 'нижняя граница облаков' }, { en: 'fog', ru: 'туман' }, { en: 'jet stream', ru: 'струйное течение' },
  { en: 'tropopause', ru: 'тропопауза' }, { en: 'okta', ru: 'окта' }, { en: 'hypoxia', ru: 'гипоксия' },
];

/** Search helper: every glossary term as a list of equivalent spellings (English, Russian, abbreviations). */
export function synonymGroups(): string[][] {
  return TERMS.map((t) => [t.en, t.ru, t.abbr, t.ruAbbr].filter((x): x is string => !!x));
}
