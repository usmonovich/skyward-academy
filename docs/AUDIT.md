# Skyward Academy 2.0 — audit and quality report

Counts come from `npm run inventory` (see [INVENTORY.md](INVENTORY.md)); test numbers come from `npm test`.

## Feature status (Batch 0)

| Feature | Status | Evidence |
| --- | --- | --- |
| Premium UI (compact pathways, progressive disclosure) | Complete and tested | `tests/ui-minimal.test.tsx`; overflow sweep at 320/375/390/430/768 px |
| Analog mobile joystick, throttle lever, layouts | Implemented, tested in code and emulation | `tests/joystick.test.ts`; dispatched pointer events in an emulated phone. Not tested on a physical phone |
| Flight phase system | Complete and tested | `tests/phases.test.ts` |
| Take-off and landing (glide path, touchdown zone, go-around) | Complete and tested | `tests/phases.test.ts`, autopilot flights |
| Dynamic weather (rain, fog, snow, turbulence) | Complete and tested | `tests/weather.test.ts`; rain and snow are visual, fog and turbulence change the flight |
| Thunderstorms and tornadoes | Complete and tested | `tests/weather.test.ts`, `tests/journey.test.ts` (no hazard on a ring) |
| Flight debriefing | Complete and tested | Objectives checklist (new), path charts, strengths, fixes, tips, lesson link; `tests/analysis.test.ts`, `tests/journey.test.ts` |
| Mobile fullscreen gameplay | Implemented, tested in emulation | `tests/fullscreen.test.ts`; not tested on a physical phone |
| Mission difficulty progression | Partially implemented | Tiers set aircraft, ring sizes (precision rings from Intermediate), obstacle density and weather; there is no per-course tolerance table |
| Educational calculators (166) | Complete and tested | Range sweep of every calculator (`tests/audit.test.ts`); undefined-result guard and warnings (new) |
| Interactive laboratories | Complete and tested | Every lesson has a lab (`tests/content.test.ts`) |
| Local progress persistence | Complete and tested | `tests/reliability.test.ts`, reload journey in `tests/journey.test.ts` |
| Backup and restore | Complete and tested | `tests/reliability.test.ts`, `tests/final-qa.test.ts` |
| PWA offline support | Implemented, partly tested | Manifest, icons and network-first service worker; stale-build pruning and update banner (new). Service worker behaviour is checked by syntax and logic review, not by an automated browser test |

Notes: an optional, unconfigured cloud-sync module (`src/cloud`, `supabase/`) predates this work and is off unless configured; nothing was added to it. Radio-call questions inside flights were removed at the owner's explicit request (commits `27de81e`, `ac7a41b`); radio practice stays in the Aviation English exercises and the virtual ATC scenarios.

## Historical counts

- **Lessons:** the sum of the courses (243) is larger than the number of unique lessons (239) because PPL Phase A re-uses four Pre-Flight lessons (math-dst, math-units, phys-lift, phys-pressure).
- **Missions:** 254 at `79dae56` (223 lesson missions + 12 challenges + 17 English flights + 2 free flights); 260 at `6ce2ff7` (+6 weather challenges); 276 at `cd6edeb` (+16 science lessons and their missions). No commit ever recorded 270; it does not appear in the test history.

## Content audit (Batch 2)

`tests/audit.test.ts` checks every published lesson, mission and calculator on every run: unique ids, existing prerequisites, no prerequisite cycles, every lesson reachable in course order, lesson ↔ mission links both ways, mission gates, known sources, formula and lab references, an explanation on every question, distinct choices, finite numeric answers with a tolerance of at most 10 percent, every calculator finite over its whole input range, and 14 independent recomputations of the newest lessons' printed numbers.

Defects found and fixed:

- `ppl-altimetry` (2 questions): the question states 27 ft per hPa (answer 270 ft) but accepted ±35 ft, so the different 30 ft-per-hPa answer (300 ft) also passed. Tolerance tightened to ±10 ft; the explanation now names both rules.
- Profile page scrolled sideways at 320 px (guest chip and name field could not wrap). Fixed and re-checked.

Calculators: all 166 give finite results at every corner of their input ranges and at 300 random points each. The calculator now shows its purpose, shows "—" with an explanation if a result is ever undefined, and can warn about a meaningless result (the payload calculator flags an aircraft already over its maximum mass).

Remaining review need: all lessons are original draft content. Aviation content needs review by a qualified flight instructor and the mathematics and physics by a subject teacher. The automated ICAO English feedback is training feedback, not a language proficiency rating.

## Manual acceptance checklist (physical phones)

Emulation cannot replace a real device. On one iPhone (Safari) and one Android phone (Chrome):

1. Open the site, add it to the home screen, open it from the icon.
2. Complete one lesson; check the calculator sliders respond to touch.
3. Start a flight in landscape: drag the joystick (climb and descend), slide the throttle with a second thumb at the same time.
4. Rotate the phone during the flight; switch to another app and back: the flight must be paused and the stick centred.
5. Fly an approach and land; press Go around once on another approach.
6. Turn on the phone's flight mode, reopen the app: it should open offline.
7. Note the frame rate with Profile → Show frame rate in flights, in clear weather and in the Thunderstorm Avoidance challenge.
