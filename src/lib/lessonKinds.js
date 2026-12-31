// Lesson types as a parent reads them, and how long each usually takes. Apart
// from lessonKey.js so a list of lessons does not load the problem makers.
export const KIND_LABELS = {
  visual: 'Idea lesson', quiz_game: 'Quiz round', math_practice: 'Math facts set', skill_practice: 'Math practice', reading_passage: 'Reading passage',
  word_work: 'Word work', writing_prompt: 'Writing prompt', cog_practice: 'Thinking puzzles', typing_practice: 'Typing practice', handwriting: 'Handwriting', checkpoint: 'Check-up',
}
// Usual length before a lesson's file is opened.
const TYPICAL_MINUTES = {
  visual: 8, quiz_game: 5, math_practice: 3, skill_practice: 5, reading_passage: 10, word_work: 10, writing_prompt: 20, cog_practice: 6, typing_practice: 5, handwriting: 3, checkpoint: 45,
}
export const kindLabel = type => KIND_LABELS[type] || 'Lesson'
export const typicalMinutes = type => TYPICAL_MINUTES[type] || 10
