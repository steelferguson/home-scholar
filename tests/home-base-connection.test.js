import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptLinkRequest, sendLink, HOME_BASE } from '../src/components/family/shell/planTransfer.js'

const opener = { postMessage: (...args) => posts.push(args) }
const posts = []
const nonce = 'e10cdf8b-8cbe-48f9-a556-1174a37909fd'
const token = '0'.repeat(64)
const request = { source: opener, origin: HOME_BASE, data: { type: 'home-base:link', nonce } }

test('a link request must come from the real Home Base opener', () => {
  assert.equal(acceptLinkRequest(request, opener), nonce)
  assert.equal(acceptLinkRequest({ ...request, origin: 'https://example.test' }, opener), null)
  assert.equal(acceptLinkRequest({ ...request, source: {} }, opener), null)
  assert.equal(acceptLinkRequest({ ...request, data: { nonce, type: 'home-base:link', redirect: 'https://example.test' } }, opener), nonce)
  assert.equal(acceptLinkRequest({ ...request, data: { type: 'home-base:link', nonce: 'bad' } }, opener), null)
})

test('the reply is sent to the fixed Home Base origin and omits the child profile', () => {
  const page = { opener }
  const child = { name: 'Ada', id: 'private-profile' }
  assert.equal(sendLink(page, nonce, token, child), true)
  assert.deepEqual(posts.pop(), [{ type: 'home-scholar:linked', nonce, token, name: 'Ada' }, HOME_BASE])
  assert.equal(sendLink({ opener: null }, nonce, token, child), false)
})
