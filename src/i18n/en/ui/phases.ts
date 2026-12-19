// English UI strings: phases. Flight phase names, weather notes and their explanations (src/game/phases.ts, weather.ts).
export default {
  name: {
    preflight: 'Preflight', takeoff: 'Take-off', climb: 'Climb', cruise: 'Cruise', descent: 'Descent', approach: 'Approach',
    landing: 'Landing', goAround: 'Go-around', complete: 'Flight complete',
  },
  cue: {
    preflight: 'Read the briefing: aircraft, route, weather and objective.',
    takeoff: 'Take-off: full power, build speed, rotate at the orange mark.',
    climb: 'Climb: a steady climb away from the runway, then level off for the route.',
    cruise: 'Cruise: the main route. Plan each ring early.',
    approach: 'Approach: follow the slope lights (two white, two red is on the path) and keep the speed down.',
    landing: 'Landing: reduce the descent rate over the threshold and touch down gently in the first third.',
    complete: 'Flight complete.',
  },
  /** What each newer environment is for, shown in the briefing. */
  env: {
    overcast: 'Low grey cloud and flat light. The rings and gates keep their colours and outlines.',
    rain: 'Rain on a grey sky. A visual effect only: the aircraft handles the same as in clear air.',
    night: 'Night flying with stars, runway lights and aircraft lights. Rings glow so they stay easy to see.',
    golden: 'Low golden sun. Warm light and long shadows, with the same handling as any clear day.',
    arctic: 'Cold, bright snow and ice with a pale sky. Visual only.',
    city: 'A city at dusk: lit windows, street lights and runway lights. Visual only.',
    canyon: 'Red-rock mesas and canyons. The 3D view shows the rock; the flight uses the mission\'s own terrain.',
  },
  /** Short weather line for the preflight briefing. */
  weather: {
    sky: 'Clear skies', countryside: 'Clear, light wind', mountains: 'Mountain air', coast: 'Sea breeze', desert: 'Hot, rising air',
    sunset: 'Clear, low sun', airfield: 'Clear, light wind', highalt: 'High altitude, cold', overcast: 'Overcast', rain: 'Rain',
    night: 'Night, clear', golden: 'Golden hour', arctic: 'Cold, snow cover', city: 'City at dusk', canyon: 'Hot, gusty canyon air',
  },
  /** Plain-language notes on each kind of weather, for the briefing. */
  note: {
    storm: 'Thunderstorms: pilots keep well clear of them, by many miles, and never fly under or through one. Real avoidance uses weather radar, reports and ATC.',
    tornado: 'Tornadoes come from severe thunderstorms and are extremely dangerous. The safe action is to recognise the warning early and divert well away. This funnel is an arcade approximation.',
    fog: 'Fog and low visibility: if the visibility is below what your approach needs, you do not continue. You hold or divert.',
    turbulence: 'Turbulence: keep the wings level, make small, smooth corrections and do not chase every bump.',
    rain: 'Heavy rain reduces visibility through the windscreen and can hide other weather.',
    snow: "Snow and visible moisture below freezing can mean icing. Leave icing conditions early and use the aircraft's ice protection as its manual says.",
    hurricane: 'Hurricanes are avoided, not flown near: aircraft leave or land well before the strong wind arrives, and airports close as it nears. This wind and sea are a visual approximation.',
  },
  /** What the weather does in a mission: effects on handling and visual-only effects. */
  fx: {
    turbulence: 'turbulence', tornado: 'tornado avoidance', lowVis: 'low visibility: hazards show late', haze: 'haze: hazards show late',
    rain: { light: 'light rain', moderate: 'moderate rain', heavy: 'heavy rain' },
    snow: 'snow', storm: 'storm cloud', lightning: 'lightning', hurricane: 'hurricane wind and sea',
  },
};
