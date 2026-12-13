// Unit symbols for display. The unit's meaning never changes: only the symbol is written the Russian way
// (км/ч, м/с, гПа). Aviation units keep their usual Russian symbols: уз (knots), фут (feet, invariable as a symbol),
// NM (nautical mile, as on charts; 1 NM = 1852 м), FL (flight level). Units not listed are written the same in both
// languages (%, °, °C, $, g as load factor, M as Mach number, psi) and are listed in SAME_IN_RUSSIAN for the audit.
import { getLocale, type Locale } from './core';

export const RU_UNITS: Record<string, string> = {
  'A': 'А', 'Ah': 'А·ч', 'GPa': 'ГПа', 'Hz': 'Гц', 'J': 'Дж', 'J/(kg·K)': 'Дж/(кг·К)', 'K': 'К', 'L': 'л', 'L/h': 'л/ч',
  'MHz': 'МГц', 'MPa': 'МПа', 'N': 'Н', 'N/cm²': 'Н/см²', 'N/m': 'Н/м', 'NM/h': 'NM/ч', 'NM/kg': 'NM/кг', 'N·m': 'Н·м',
  'Pa': 'Па', 'T': 'Тл', 'V': 'В', 'W': 'Вт', 'Wh': 'Вт·ч', 'cm': 'см', 'cm²': 'см²', 'dB': 'дБ', 'days': 'сут',
  'ft': 'фут', 'ft/min': 'фут/мин', 'gal': 'гал', 'h': 'ч', 'hPa': 'гПа', 'kW': 'кВт', 'kg': 'кг', 'kg/L': 'кг/л',
  'kg/m²': 'кг/м²', 'kg/m³': 'кг/м³', 'kg/s': 'кг/с', 'kg·m': 'кг·м', 'kg·m/s': 'кг·м/с', 'kg·m²': 'кг·м²', 'kg·m²/s': 'кг·м²/с',
  'km': 'км', 'km/h': 'км/ч', 'kt per 1,000 ft': 'уз на 1000 фут', 'kt': 'уз', 'kt/s': 'уз/с', 'lb': 'фунт', 'm': 'м',
  'm/s': 'м/с', 'm/s²': 'м/с²', 'min': 'мин', 'months': 'мес.', 'ms': 'мс', 'm²': 'м²', 'm³': 'м³', 'rad/s': 'рад/с',
  'rpm': 'об/мин', 's': 'с', '°C/1000 ft': '°C/1000 фут', 'µs': 'мкс', '× 10⁸ m/s': '× 10⁸ м/с', '% MAC': '% САХ',
  'NM': 'NM', 'mph': 'миль/ч', 'in': 'дюйм', 'inHg': 'дюйм рт. ст.', 'mb': 'мбар', 'kN': 'кН', 'kJ': 'кДж', 'MJ': 'МДж',
  'mm': 'мм', 'km²': 'км²', 'l': 'л', 'kg/h': 'кг/ч', 'lb/h': 'фунт/ч', 'gal/h': 'гал/ч', 'm/min': 'м/мин', 'deg': '°',
  'mA': 'мА', 'kHz': 'кГц', 'GHz': 'ГГц', 'Ω': 'Ом', 'kPa': 'кПа', 'yr': 'г.', 'years': 'лет', 'hours': 'ч', 'minutes': 'мин', 'seconds': 'с',
};
/** Written the same in Russian (international symbols). */
export const SAME_IN_RUSSIAN = new Set(['', '$', '%', '°', '°C', '°F', 'g', 'M', 'FL', 'psi', ': 1', '×', 'NM']);

/** A unit symbol in the current language. */
export function lzUnit(unit: string, l: Locale = getLocale()): string {
  if (l === 'en' || !unit) return unit;
  return RU_UNITS[unit] ?? unit;
}
