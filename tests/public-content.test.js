// What a stranger's child and parent can see: the five free courses carry no
// family names or money words and load media only from our own /content/ path
// or the R2 audio host; the privacy and support pages are filled in.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', 'public')
const FREE_COURSES = ['math-facts', 'times-tables', 'easy-math', 'spanish-kids-1', 'spanish-easy']
// Hosts a free lesson may load media from. Start with the R2 audio host only.
const ALLOWED_HOST = /\.r2\.dev$/
const MEDIA_KEYS = new Set(['image', 'audio_url', 'video'])

function mediaValues(node, found = []) {
  if (Array.isArray(node)) node.forEach(item => mediaValues(item, found))
  else if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) {
    if (MEDIA_KEYS.has(key) && typeof value === 'string') found.push(value)
    else mediaValues(value, found)
  }
  return found
}

const lessons = FREE_COURSES.flatMap(course => readdirSync(join(root, 'content', course))
  .filter(name => name.endsWith('.json')).map(name => join(root, 'content', course, name)))

test('every free course has lesson files', () => {
  for (const course of FREE_COURSES) assert.ok(lessons.some(file => file.includes(`/content/${course}/`)), course)
})

test('free lessons name no family member and no money', () => {
  for (const file of lessons) {
    const text = readFileSync(file, 'utf8')
    assert.doesNotMatch(text, /\b(Rush|Zinc|Jett|Ferguson|Steel)\b/, file)
    assert.doesNotMatch(text, /wallet|allowance|cents a day/i, file)
  }
})

test('free lesson media is our own /content/ path or the allowed host', () => {
  for (const file of lessons) for (const value of mediaValues(JSON.parse(readFileSync(file, 'utf8')))) {
    if (value.startsWith('/content/')) continue
    assert.match(new URL(value).hostname, ALLOWED_HOST, `${file}: ${value}`)
  }
})

const page = name => readFileSync(join(root, name), 'utf8')
// The contact address, or its token until it is known; the next-to-last test refuses the token.
const CONTACT = /[\w.+-]+@[\w-]+\.[\w.-]+|\{\{CONTACT_EMAIL\}\}/

test('the privacy policy covers nicknames, deletion and a contact email', () => {
  const text = page('privacy.html')
  assert.match(text, /Nickname/)
  assert.match(text, /delete/i)
  assert.match(text, CONTACT)
})

test('the support page covers children, passwords and deletion', () => {
  const text = page('support.html')
  for (const words of [/add a child/i, /password/i, /delete/i, CONTACT]) assert.match(text, words)
})

test('both pages are self-contained and link home', () => {
  for (const name of ['privacy.html', 'support.html']) {
    const text = page(name)
    assert.match(text, /href="\/"/, name)
    assert.doesNotMatch(text, /<script|<link |https?:\/\//i, name)
    assert.doesNotMatch(text, /—/, name)
    assert.doesNotMatch(text, /\bprogram/i, name)
  }
})

test('both pages are filled in: no placeholder tokens or TODO', () => {
  for (const name of ['privacy.html', 'support.html']) {
    const text = page(name)
    assert.ok(!text.includes('{{'), `${name} still has a {{ placeholder: ${text.match(/\{\{\w+\}\}/g)}`)
    assert.ok(!text.includes('TODO'), `${name} still has a TODO`)
  }
})
