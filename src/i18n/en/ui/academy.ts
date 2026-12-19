// English UI strings: academy. The shape of this object defines the keys every language must provide.
import { pl } from '../../types';

export default {
  title: 'Academy',
  sub: 'From first principles to airline theory.',
  preflight: 'Pre-Flight Academy',
  licenceTheory: 'Pilot licence theory',
  jurisdiction: {
    ICAO: 'Reference framework: ICAO (international). ICAO Annex 1 sets minimum licensing standards; your national authority publishes the actual syllabus and examinations.',
    EASA: 'Reference framework: EASA Part-FCL. Module codes shown are EASA theoretical knowledge subject numbers.',
    FAA: 'Reference framework: FAA (14 CFR Part 61). The FAA groups knowledge areas differently from the EASA subject list shown here, and uses inches of mercury and "weight and balance" terminology.',
  },
  licenceNote: 'Completing a pathway here does not grant a licence. Real licensing requires approved training, official examinations, flight experience and a medical certificate.',
  curriculum: 'Curriculum & Sources',
  changeFramework: 'Change framework',
  planned: pl({ one: '{n} further syllabus titles are listed and marked “In development”.', other: '{n} further syllabus titles are listed and marked “In development”.' }),
  trackProgress: '{title} progress',
  notFound: 'Pathway not found',
  back: 'Back to the Academy',
  inOrder: 'Lessons open in order. Pass one to unlock the next.',
  supplementaryTitle: 'Supplementary — not licensing syllabus',
  extra: 'Extra',
  inDevelopment: 'In development',
  meta: '{n} min · {level}',
  metaPassed: '{n} min · {level} · {pct}',
  why: 'Complete the previous lesson first.',
  lockedAria: '{title}. Locked: complete the previous lesson.',
  finder: {
    label: 'Find a lesson', placeholder: 'Find a lesson: try “Mach”, “METAR” or “lift”', none: 'No lesson matches “{q}”.',
    meta: '{track} · {module} · {n} min', passed: 'Passed', open: 'Open', locked: 'Locked',
  },
};
