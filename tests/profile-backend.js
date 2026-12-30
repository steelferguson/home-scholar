// Offline browser fixture: all auth and data stay in this browser.
import { supabase as coursesBackend, courses, lessons } from './fixtures/supabase'
import { awardCents, chicagoDate } from '../src/lib/wallet'
import { planRpc } from './fixtures/daily-plan'
import { skillRpc } from './fixtures/skills'
import { engagementRpc, workItemsFrom } from './fixtures/engagement'
import { reportRpc } from './fixtures/report'
import { wordTapRpc } from './fixtures/word-taps'
import { checkpointRpc } from './fixtures/checkpoint'
import { photoRpc, photoStorage } from './fixtures/paper-photos'
// localStorage fixture:account = "stranger" (then reload) signs in a public
// account: one child, Sam, and only the free courses (setup_public_access.sql).
// "newcomer" is a brand-new public account with no profiles yet.
// fixture:google makes the account a Google sign-up with no password.
const account = localStorage.getItem('fixture:account')
const stranger = account === 'stranger' || account === 'newcomer'
const user = stranger ? { id: account, email: `${account}@example.test` } : { id: 'family', email: 'parent@example.test' }
if (localStorage.getItem('fixture:google')) user.identities = [{ provider: 'google' }]
const initial = account === 'newcomer' ? []
  : stranger ? [{ id: 'sam', user_id: 'stranger', name: 'Sam', role: 'child' }, { id: 'stranger-parent', user_id: 'stranger', name: 'Parent', role: 'parent' }]
  : [{ id: 'zinc', free_choice_profiles: { profile_id: 'zinc' }, user_id: 'family', name: 'Zinc', role: 'child' }, { id: 'rush', user_id: 'family', name: 'Rush', role: 'child' }, { id: 'parent', user_id: 'family', name: 'Parent', role: 'parent' }]
const FREE_SLUGS = ['math-facts', 'times-tables', 'easy-math', 'spanish-kids-1', 'spanish-easy']
// The other three free courses, so a public account sees all five (titles from scripts/).
if (stranger) courses.push(
  { id: 'times-tables', slug: 'times-tables', title: 'Times Tables', audience: 'kids' },
  { id: 'easy-math', slug: 'easy-math', title: 'Easy Math', audience: 'kids' },
  { id: 'spanish-easy', slug: 'spanish-easy', title: 'Easy Spanish', audience: 'kids' })
const freeCourseIds = courses.filter(c => FREE_SLUGS.includes(c.slug)).map(c => c.id)
const freeLesson = id => lessons.some(l => l.id === id && freeCourseIds.includes(l.course_id))
const FAMILY_ONLY_RPCS = ['award_wallet', 'child_word_taps', 'daily_plan', 'daily_plan_with_review', 'offline_review_queue', 'report_offline_step', 'review_offline_step', 'finish_daily_step', 'plan_template', 'save_plan_template', 'set_plan_any_order', 'skip_plan_step', 'rebuild_today_plan']
// Every table and rpc touched since localStorage was cleared, so a test can
// prove a screen never loaded one (fixture:touched).
const touch = name => {
  const all = JSON.parse(localStorage.getItem('fixture:touched') || '[]')
  if (!all.includes(name)) localStorage.setItem('fixture:touched', JSON.stringify([...all, name]))
}
const listeners = new Set()
let passwordConfirmed = false
export const supabase = {
  storage: photoStorage, // scripts/setup_paper_photos.sql
  auth: {
    getSession: async () => ({ data: { session: { user } } }),
    onAuthStateChange: fn => { listeners.add(fn); return { data: { subscription: { unsubscribe: () => listeners.delete(fn) } } } },
    signInWithPassword: async ({ password }) => {
      if (password !== 'test-parent-password') return { error: true }
      passwordConfirmed = true
      listeners.forEach(fn => fn('SIGNED_IN', { user: { ...user } }))
      return { data: { user, session: { user } } }
    },
    signOut: async () => { listeners.forEach(fn => fn('SIGNED_OUT', null)); return {} },
    // Records each reset request in fixture:reset-emails; fixture:fail-reset makes the call reject like a network failure.
    resetPasswordForEmail: async (email, options) => {
      if (localStorage.getItem('fixture:fail-reset')) throw new TypeError('Failed to fetch')
      localStorage.setItem('fixture:reset-emails', JSON.stringify([...JSON.parse(localStorage.getItem('fixture:reset-emails') || '[]'), [email, options]]))
      return {}
    },
  },
  // Mirrors award_wallet() and wallet_summary() from scripts/setup_wallet.sql.
  rpc: async (name, args = {}) => {
    touch(`rpc:${name}`)
    if (name === 'lesson_agent_access') {
      const { p_profile_id: id, p_action: action } = args
      if (stranger || !initial.some(p => p.id === id && p.role === 'child') || (action !== 'status' && !passwordConfirmed)) {
        return { error: { code: '42501' } }
      }
      const key = 'fixture:lesson-expiry:' + id
      if (action === 'rotate') localStorage.setItem(key, '2030-01-01T00:00:00Z')
      if (action === 'revoke') localStorage.removeItem(key)
      return { data: { expiresAt: localStorage.getItem(key), token: action === 'rotate' ? 'hs_lessons_' + 'a'.repeat(64) : null } }
    }
    if (name === 'create_home_base_grant' || name === 'create_home_base_wallet_grant' || name === 'create_buddy_grant' || name === 'create_buddy_report_grant') {
      if (!passwordConfirmed || stranger || !initial.some(p => p.id === args.p_profile_id && p.role === 'child')) return { error: { code: '42501' } }
      if (name === 'create_buddy_grant' || name === 'create_buddy_report_grant') localStorage.setItem('fixture:buddy-consent', JSON.stringify(args))
      localStorage.setItem('fixture:home-base-scope', name === 'create_home_base_grant' ? 'summary' : 'history')
      return { data: 'a'.repeat(64) }
    }
    if (name === 'buddy_sharing_links') {
      if (stranger || args.p_profile_id !== 'rush') return { data: [] }
      return { data: [{ id: 'link-1', created: '2026-10-19T17:00:00Z', history: true, reports: false,
        suits: localStorage.getItem('fixture:sharing') === 'true' }] }
    }
    if (name === 'set_buddy_sharing') {
      if (stranger || !passwordConfirmed || args.p_profile_id !== 'rush' || args.p_link_id !== 'link-1') return { error: { code: '42501' } }
      localStorage.setItem('fixture:sharing', JSON.stringify(args.p_enabled))
      return { data: args.p_enabled }
    }
    if (name === 'revoke_home_base_profile') {
      if (!passwordConfirmed || stranger || !initial.some(p => p.id === args.p_profile_id && p.role === 'child')) return { error: { code: '42501' } }
      localStorage.setItem('fixture:revoked-home-base', args.p_profile_id)
      return { data: null }
    }
    if (name === 'is_family_account') return { data: !stranger }
    // Mirrors delete_my_account() in scripts/setup_account_deletion.sql.
    if (name === 'delete_my_account') return stranger ? { data: null } : { error: { message: 'Family accounts are removed by hand' } }
    // Mirrors the public branch of finish_free_choice() in scripts/free_choice.sql.
    if (stranger && name === 'finish_free_choice') {
      const profiles = JSON.parse(localStorage.getItem('fixture:profiles') || 'null') || initial
      if (!profiles.some(p => p.id === args.p_profile_id && p.role === 'child') || !freeLesson(args.p_lesson_id)) return { error: { message: 'not available' } }
      const receipts = JSON.parse(localStorage.getItem('fixture:free-receipts') || '{}')
      if (args.p_attempt_id in receipts) return { data: receipts[args.p_attempt_id].repeat ? -1 : 0 }
      const progress = JSON.parse(localStorage.getItem('fixture:user_progress') || '[]')
      const repeat = progress.some(r => r.profile_id === args.p_profile_id && r.lesson_id === args.p_lesson_id && r.status === 'completed')
        || Object.values(receipts).some(r => r.profile === args.p_profile_id && r.lesson === args.p_lesson_id)
      receipts[args.p_attempt_id] = { profile: args.p_profile_id, lesson: args.p_lesson_id, repeat }
      localStorage.setItem('fixture:free-receipts', JSON.stringify(receipts))
      await supabase.from('user_progress').upsert({ profile_id: args.p_profile_id, user_id: user.id, lesson_id: args.p_lesson_id, status: 'completed' })
      return { data: repeat ? -1 : 0 }
    }
    // Mirrors scripts/setup_coin_awards.sql. fixture:lose-award saves one award but loses its response.
    if (name === 'award_coins' || name === 'spend_coins') {
      const states = JSON.parse(localStorage.getItem('fixture:player_state') || '[]')
      const receipts = JSON.parse(localStorage.getItem('fixture:coin-awards') || '[]')
      let state = states.find(row => row.profile_id === args.p_profile_id)
      if (!state) states.push(state = { user_id: user.id, profile_id: args.p_profile_id, coins: 0, streak_days: 0, last_played_at: null })
      if (name === 'spend_coins') {
        if (state.coins < args.p_coins) return { data: null }
        state.coins -= args.p_coins
      } else if (!receipts.includes(args.p_key)) {
        state.coins += args.p_coins
        localStorage.setItem('fixture:coin-awards', JSON.stringify([...receipts, args.p_key]))
      }
      localStorage.setItem('fixture:player_state', JSON.stringify(states))
      if (name === 'award_coins' && localStorage.getItem('fixture:lose-award')) {
        localStorage.removeItem('fixture:lose-award')
        return { error: { message: 'Failed to fetch' } }
      }
      return { data: state.coins }
    }
    if (stranger && FAMILY_ONLY_RPCS.includes(name)) return { error: { message: 'not available' } }
    if (name === 'offline_decisions_for_week') {
      if (stranger || !passwordConfirmed || args.p_profile_id !== 'rush' || !args.p_week_start) return { error: { code: '42501' } }
      await window.waitForHistory?.()
      return { data: [{ school_day: args.p_week_start, slot: 3, label: 'Handwriting', title: 'Writing', decision: 'correction',
        checked_at: args.p_week_start + 'T17:05:00Z', note: 'Private paper check' }] }
    }
    if (name === 'review_offline_step' && !passwordConfirmed) return { error: { code: '42501' } }
    if (stranger && name === 'wallet_summary') return { data: [] }
    const key = 'fixture:wallet_entries'
    const rows = JSON.parse(localStorage.getItem(key) || '[]')
    if (name === 'wallet_recent_entries') return { data: stranger ? [] : rows.slice(0, 60) }
    if (name === 'wallet_reward_settings' || name === 'set_wallet_step_reward' || name === 'set_wallet_lesson_reward' || name === 'adjust_wallet') {
      if (stranger || !initial.some(p => p.id === args.p_profile_id && p.role === 'child')) return { error: { code: '42501' } }
      const rewardKey = `fixture:wallet-rewards:${args.p_profile_id}`
      const settings = JSON.parse(localStorage.getItem(rewardKey) || 'null') || {
        steps: [{ id: 'math-step', slot: 1, title: 'Math Facts', cents: null, stars: null }], lessons: [],
      }
      if (name === 'wallet_reward_settings') return { data: settings }
      if (!passwordConfirmed) return { error: { code: '42501' } }
      if (name === 'adjust_wallet') {
        const existing = rows.find(row => row.id === args.p_request_id)
        if (existing) return { data: existing }
        const entry = { id: args.p_request_id, profile_id: args.p_profile_id, kind: 'adjustment',
          cents: args.p_cents, reason: args.p_reason, created_at: new Date().toISOString() }
        localStorage.setItem(key, JSON.stringify([entry, ...rows]))
        return { data: entry }
      }
      if (name === 'set_wallet_step_reward') {
        const selected = settings.steps.find(step => step.id === args.p_step_id)
        if (!selected) return { error: { message: 'No such step' } }
        Object.assign(selected, { cents: args.p_cents, stars: args.p_stars })
      } else {
        settings.lessons = settings.lessons.filter(lesson => lesson.id !== args.p_lesson_id)
        if (args.p_cents !== null || args.p_stars !== null) {
          settings.lessons.push({ id: args.p_lesson_id, title: args.p_lesson_id, cents: args.p_cents, stars: args.p_stars })
        }
      }
      localStorage.setItem(rewardKey, JSON.stringify(settings))
      return { data: null }
    }
    const today = profileId => rows.filter(r => r.profile_id === profileId && r.kind !== 'adjustment' && chicagoDate(new Date(r.created_at)) === chicagoDate()).reduce((sum, r) => sum + r.cents, 0)
    if (name === 'my_path_suits_v1') {
      const done = localStorage.getItem('fixture:path-finish:' + args.p_profile_id)
      return { data: { version: 1, earned: done && localStorage.getItem('fixture:prior-days:' + args.p_profile_id) === '4' ? ['comet'] : [] } }
    }
    if (name === 'finish_free_choice') {
      if (localStorage.getItem('fixture:fail-free-finish')) return {error:true}
      if (args.p_profile_id !== 'zinc') return {error:true}
      const receipts = JSON.parse(localStorage.getItem('fixture:free-receipts') || '{}')
      if (args.p_attempt_id in receipts) return {data:receipts[args.p_attempt_id]}
      const { data } = await supabase.rpc('award_wallet', { ...args, p_kind: args.p_lesson_id.startsWith('math-') ? 'practice' : 'lesson' })
      if (args.p_lesson_id === 'strategies-6') localStorage.setItem('fixture:path-finish:' + args.p_profile_id, '1')
      receipts[args.p_attempt_id] = data[0].cents
      localStorage.setItem('fixture:free-receipts', JSON.stringify(receipts))
      await supabase.from('user_progress').upsert({profile_id:'zinc',user_id:'family',lesson_id:args.p_lesson_id,status:'completed'})
      return {data:data[0].cents}
    }
    if (name === 'wallet_summary') {
      const profiles = JSON.parse(localStorage.getItem('fixture:profiles') || 'null') || initial
      return { data: profiles.filter(p => p.role === 'child').map(p => ({ profile_id: p.id, balance: rows.filter(r => r.profile_id === p.id).reduce((sum, r) => sum + r.cents, 0), earned_today: today(p.id), cap: 50 })) }
    }
    // Engagement RPCs mirror scripts/setup_engagement.sql (tests/fixtures/engagement.js).
    const tapped = wordTapRpc(name, args) // scripts/setup_word_taps.sql
    if (tapped) return tapped
    const photographed = photoRpc(name, args) // scripts/setup_paper_photos.sql
    if (photographed) return photographed
    const engaged = engagementRpc(name, args)
    if (engaged) return engaged
    const checked = checkpointRpc(name, args)
    if (checked) return checked
    // Skill RPCs mirror scripts/setup_skills.sql (tests/fixtures/skills.js).
    const reported = reportRpc(name, args)
    if (reported) return reported
    const skilled = skillRpc(name, args)
    if (skilled) return skilled
    // Check-up runs (scripts/setup_checkpoints.sql), only when a test stores some.
    if (name === 'checkpoint_runs_for' && localStorage.getItem('fixture:checkpoint_runs')) return { data: JSON.parse(localStorage.getItem('fixture:checkpoint_runs')).filter(run => run.profile_id === args.p_profile_id) }
    // Daily plan RPCs mirror scripts/daily_plan_v2.sql (tests/fixtures/daily-plan.js).
    const planned = await planRpc(name, args, kind => kind
      ? supabase.rpc('award_wallet', { p_profile_id: args.p_profile_id, p_lesson_id: args.p_lesson_id, p_kind: kind })
      : { earnedToday: today(args.p_profile_id) })
    if (planned) return planned
    // Check-up runs (scripts/setup_checkpoints.sql): localStorage 'fixture:checkpoint_runs:<child>', none by default.
    if (name === 'checkpoint_runs_for') return { data: JSON.parse(localStorage.getItem(`fixture:checkpoint_runs:${args.p_profile_id}`) || '[]') }
    if (name === 'apply_placement') {
      for (const id of ['rush', 'zinc']) {
        const runKey = `fixture:checkpoint_runs:${id}`, runs = JSON.parse(localStorage.getItem(runKey) || '[]')
        const run = runs.find(r => r.id === args.p_run_id)
        if (!run) continue
        Object.assign(run, { applied: true, applied_at: new Date().toISOString() })
        localStorage.setItem(runKey, JSON.stringify(runs))
        return { data: (run.outcome?.skills || []).map(s => ({ skill_id: s.skill, changed: true })) }
      }
      return { error: { message: 'Check-up not found' } }
    }
    if (name === 'award_wallet') {
      const paid = rows.some(r => r.profile_id === args.p_profile_id && r.lesson_id === args.p_lesson_id && r.kind === 'lesson')
      const result = awardCents({ kind: args.p_kind, alreadyPaidLesson: args.p_kind === 'lesson' && paid, earnedToday: today(args.p_profile_id) })
      if (result.cents > 0) { rows.push({ id: crypto.randomUUID(), user_id: user.id, profile_id: args.p_profile_id, cents: result.cents, kind: result.kind, lesson_id: args.p_lesson_id, created_at: new Date().toISOString() }); localStorage.setItem(key, JSON.stringify(rows)) }
      return { data: [{ cents: result.cents, earned_today: result.earnedToday, cap: result.cap, kind: result.kind }] }
    }
    return { error: { message: `fixture: unknown rpc ${name}` } }
  },
  from(table) {
    touch(table)
    if (table === 'work_items') return workItemsFrom()
    // fixture:fail-courses makes a public account's courses query fail until removed.
    if (stranger && table === 'courses' && localStorage.getItem('fixture:fail-courses')) {
      const failed = { select: () => failed, order: () => failed, then: resolve => Promise.resolve({ data: null, error: { message: 'fixture: courses down' } }).then(resolve) }
      return failed
    }
    if (stranger && ['courses', 'lessons'].includes(table)) return freeOnly(table)
    if (!['profiles','user_progress','player_state','quiz_results','course_assignments','flashcard_decks','flashcard_progress','wallet_entries'].includes(table)) return coursesBackend.from(table)
    const key = `fixture:${table}`
    let rows = JSON.parse(localStorage.getItem(key) || 'null') || (table === 'profiles' ? initial : table === 'flashcard_decks' ? [{ id: 'deck-math', slug: 'math-facts' }]
      : account === 'stranger' && table === 'course_assignments' ? [{ profile_id: 'sam', course_id: 'kids' }, { profile_id: 'sam', course_id: 'math' }] : [])
    let filters = [], payload, single = false, remove = false
    const query = {
      select: () => query, order: () => query, limit: () => query,
      eq: (field, value) => { filters.push([field,value]); return query },
      single: () => { single = true; return query }, maybeSingle: () => { single = true; return query },
      insert: value => { payload = { id: crypto.randomUUID(), ...value }; return query },
      delete: () => { remove = true; return query },
      upsert: value => { payload = value; return query },
      // flashcard_progress upserts a batch keyed by card, course_assignments rows are keyed by course; everything else is one row keyed by lesson.
      then: resolve => {
        if (payload && table === 'wallet_entries') {
          const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...payload }
          rows.push(row); localStorage.setItem(key, JSON.stringify(rows))
          return Promise.resolve({ data: single ? row : [row] }).then(resolve)
        }
        if (remove) {
          rows = rows.filter(row => !filters.every(([k,v]) => row[k] === v)); localStorage.setItem(key, JSON.stringify(rows))
        } else if (payload) {
          for (let item of Array.isArray(payload) ? payload : [payload]) {
            // Like the database, an upsert of the streak keeps the coins.
            if (table === 'player_state') item = { ...rows.find(row => row.profile_id === item.profile_id), ...item }
            // quiz_results only ever inserts, so a repeated insert shows up as a second row.
            rows = rows.filter(row => !(table !== 'profiles' && table !== 'quiz_results' && row.profile_id === item.profile_id
              && (table === 'course_assignments' ? row.course_id === item.course_id : item.card_key ? row.card_key === item.card_key : row.lesson_id === item.lesson_id)))
            rows.push(item)
          }
          localStorage.setItem(key, JSON.stringify(rows))
        }
        const data = payload ? (Array.isArray(payload) ? payload : [payload]) : rows.filter(row => filters.every(([k,v]) => row[k] === v))
        return Promise.resolve({ data: single ? data[0] || null : data }).then(resolve)
      },
    }; return query
  },
}

// Row security for a public account: only free courses and their lessons.
function freeOnly(table) {
  const query = coursesBackend.from(table)
  const then = query.then
  const free = row => freeCourseIds.includes(table === 'courses' ? row.id : row.course_id)
  query.then = (resolve, reject) => then(({ data, error }) => resolve({ error,
    data: Array.isArray(data) ? data.filter(free) : data && free(data) ? data : null }), reject)
  return query
}
