// English UI strings: gami. Ranks, achievements, daily challenges and training stages, by id. Conditions stay in
// src/engine/gamification.ts; only the words live here.
export default {
  ranks: {
    'Aviation Explorer': 'Aviation Explorer', 'Junior Cadet': 'Junior Cadet', 'Flight Academy Cadet': 'Flight Academy Cadet', 'Student Pilot': 'Student Pilot',
    'PPL Knowledge Graduate': 'PPL Knowledge Graduate', 'Commercial Aviation Cadet': 'Commercial Aviation Cadet', 'CPL Knowledge Graduate': 'CPL Knowledge Graduate',
    'Advanced Airline Cadet': 'Advanced Airline Cadet', 'ATPL Knowledge Graduate': 'ATPL Knowledge Graduate', 'Skyward Academy Master': 'Skyward Academy Master',
  },
  stages: { 'ATPL Student': 'ATPL Student', 'CPL Student': 'CPL Student', 'PPL Student': 'PPL Student', 'Pre-Flight Academy': 'Pre-Flight Academy', Beginner: 'Beginner' },
  achievements: {
    'first-lesson': { name: 'Cleared for Learning', desc: 'Pass your first lesson assessment.' },
    'first-flight': { name: 'First Flight', desc: 'Complete your first flight mission.' },
    'formula-master': { name: 'Formula Master', desc: 'Experiment with 5 different interactive formulas.' },
    'physics-explorer': { name: 'Physics Explorer', desc: 'Pass 3 physics lessons.' },
    'number-cruncher': { name: 'Number Cruncher', desc: 'Pass 3 mathematics lessons.' },
    'navigation-beginner': { name: 'Navigation Beginner', desc: 'Pass Vectors and Distance, Speed and Time.' },
    'perfect-score': { name: 'Perfect Score', desc: 'Score 100% on a lesson assessment.' },
    'perfect-landing': { name: 'Perfect Landing', desc: 'Earn 3 stars on a mission that ends with a landing.' },
    'star-collector': { name: 'Star Collector', desc: 'Earn 15 mission stars.' },
    'ppl-starter': { name: 'PPL Ground School', desc: 'Pass 2 PPL lessons.' },
    'captain-thinking': { name: 'Thinking Like a Captain', desc: 'Complete an Advanced or Expert mission.' },
    'communication-champion': { name: 'Communication Champion', desc: 'Complete an AI Air Traffic Controller scenario.' },
    'english-explorer': { name: 'Aviation English Explorer', desc: 'Complete 4 Aviation English exercises.' },
    'card-shark': { name: 'Sharp Memory', desc: 'Review 30 flashcards.' },
    'exam-ready': { name: 'Exam Ready', desc: 'Score 80% or more in a practice exam of at least 10 questions.' },
    'week-streak': { name: 'Seven-Day Habit', desc: 'Study on 7 different days.' },
    'ten-lessons': { name: 'Ten Lessons Completed', desc: 'Pass 10 lessons.' },
    'radio-ready': { name: 'Radio Ready', desc: 'Complete an Aviation English flight.' },
    'clear-readback': { name: 'Clear Readback', desc: 'Earn 3 stars on the Air Traffic Controller reward flight.' },
    'sharp-ears': { name: 'Sharp Ears', desc: 'Earn 3 stars on a listening flight.' },
  },
  dailies: {
    'd-correct': 'Answer 5 practice questions correctly', 'd-cards': 'Review 10 flashcards', 'd-mission': 'Complete 1 flight mission',
    'd-atc': 'Make 5 ATC transmissions', 'd-physics': 'Solve 3 physics or maths problems',
  },
  rankNote: 'In-game educational rank',
};
