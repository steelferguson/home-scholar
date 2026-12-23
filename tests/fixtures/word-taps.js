// Offline mirror of scripts/setup_word_taps.sql for the browser fixtures.
//   localStorage 'fixture:word_taps'          the saved rows
//   localStorage 'fixture:word-taps' = 'missing'  both RPCs fail (SQL not run yet)
import { lessons, courses } from './supabase'
import { chicagoDate } from '../../src/lib/skills'

const KEY = 'fixture:word_taps'
const read = () => JSON.parse(localStorage.getItem(KEY) || '[]')

export function wordTapRpc(name, args = {}) {
  if (!['log_word_tap', 'child_word_taps'].includes(name)) return undefined
  if (localStorage.getItem('fixture:word-taps') === 'missing') return { error: { code: 'PGRST202', message: `Could not find the function public.${name}` } }
  const rows = read()
  if (name === 'log_word_tap') {
    const word = String(args.p_word).trim().toLowerCase(), school_day = chicagoDate()
    let row = rows.find(r => r.profile_id === args.p_profile_id && r.word === word && r.lesson_id === args.p_lesson_id && r.school_day === school_day)
    if (row) row.taps = Math.min(50, row.taps + 1)
    else rows.push(row = { profile_id: args.p_profile_id, word, lesson_id: args.p_lesson_id, school_day, taps: 1, meaning: null })
    row.meaning = args.p_meaning || row.meaning
    localStorage.setItem(KEY, JSON.stringify(rows))
    return { data: row.taps, error: null }
  }
  const out = new Map()
  for (const r of rows.filter(r => r.profile_id === args.p_profile_id && (!args.p_from || r.school_day >= args.p_from) && (!args.p_to || r.school_day <= args.p_to))) {
    const key = `${r.word}/${r.lesson_id}`
    const lesson = lessons.find(l => l.id === r.lesson_id), course = courses.find(c => c.id === lesson?.course_id)
    const entry = out.get(key) || { word: r.word, lesson_id: r.lesson_id, lesson_title: lesson?.title, lesson_number: lesson?.lesson_number, course_slug: course?.slug, course_title: course?.title, taps: 0, days: 0, last_day: '', meaning: null }
    entry.taps += r.taps; entry.days++
    if (r.school_day >= entry.last_day) { entry.last_day = r.school_day; entry.meaning = r.meaning || entry.meaning }
    out.set(key, entry)
  }
  return { data: [...out.values()].sort((a, b) => b.taps - a.taps), error: null }
}
