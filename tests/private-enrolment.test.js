import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('enrolment seeds never pick a child by name or create a profile', () => {
  for (const file of ['free_choice.sql', 'seed_starter_courses.sql', 'seed_jiu_jitsu.sql']) {
    const sql = readFileSync(new URL('../scripts/' + file, import.meta.url), 'utf8')
    assert.doesNotMatch(sql, /trim\(\w+\.name\)|insert into public\.profiles/i)
    assert.match(sql, /current_setting\('scholar\.\w+_profile', true\)/)
  }
})
