// English UI strings: app. The shell, navigation, first-launch screens, errors and the language setting.
export default {
  nav: { home: 'Home', academy: 'Academy', fly: 'Fly', english: 'English', knowledge: 'Knowledge', profile: 'Profile', exams: 'Exam Center', admin: 'Content Admin', primary: 'Primary' },
  skip: 'Skip to content',
  guest: '(guest)',
  userLine: '{rank} · {xp} XP',
  error: { title: 'Something went wrong on this page', text: 'Your progress is safe. Go back to the dashboard and try again. If the problem continues, export your progress from Profile and reload the app.' },
  notFound: { title: 'Page not found', text: 'That address does not exist in {app}.' },
  welcome: {
    text: 'Your journey from complete beginner to airline-level knowledge starts here. Study short lessons, pass the assessment, and unlock a flight mission after each one.',
    name: 'Your name (optional)', placeholder: 'Cadet', defaultName: 'Cadet', create: 'Create profile', guest: 'Continue as guest',
    note: 'Profiles and progress are stored on this device only. A guest can create a profile later and keep all progress.',
  },
  splash: { starting: '{app} is starting', welcomeTo: 'Welcome to', skip: 'Skip' },
  update: { ready: 'A new version of Skyward Academy is ready.', reload: 'Reload' },
  recovered: 'Progress recovered',
  language: {
    title: 'Language', label: 'Language of the app and the lessons', note: 'Your progress is shared between languages: lessons, exams, missions, XP and achievements stay the same when you switch.',
    english: 'English', russian: 'Русский (Russian)', switching: 'Switching language…', failed: 'The Russian language pack could not be loaded. Connect to the internet once and try again.',
    englishCourseNote: 'Aviation English stays an English course: instructions and explanations follow your language, while radio calls, listening and assessed answers stay in English.',
  },
};
