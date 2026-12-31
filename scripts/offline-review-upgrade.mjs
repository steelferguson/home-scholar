// Generate only the incremental changes for a site already at setup_buddy_suits.
// Keep the function bodies identical to a clean install.
import { readFile } from 'node:fs/promises'

const read = file => readFile(new URL(file, import.meta.url), 'utf8')
const agent = await read('setup_lesson_agent.sql')
const ledger = await read('setup_family_ledger.sql')
const review = await read('setup_offline_review.sql')

function section(sql, first, last) {
  const start = sql.indexOf(first)
  const end = sql.indexOf(last, start)
  if (start === -1 || end === -1 || sql.indexOf(first, start + 1) !== -1) {
    throw new Error('Check the upgrade source for ' + first)
  }
  return sql.slice(start, end + last.length)
}

const replace = (sql, name) => section(sql, 'CREATE OR REPLACE FUNCTION ' + name + '(', '$$;')
const changes = [
  section(agent, 'ALTER TABLE public.child_daily_steps', ';'),
  replace(agent, 'scholar_private.project_lessons'),
  replace(agent, 'scholar_private.home_base_study_today'),
  replace(ledger, 'public.finish_daily_step'),
  replace(ledger, 'public.read_home_base_grant'),
]
if (!/^BEGIN;$/m.test(review) || !review.trimEnd().endsWith('COMMIT;')) throw new Error('Missing migration transaction')
process.stdout.write(review.replace(/^BEGIN;$/m, () => ['BEGIN;', ...changes].join('\n\n')))
