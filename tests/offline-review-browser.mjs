// Run against tests/profiles-serve.mjs, with an optional absolute Playwright package.json.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => localStorage.setItem('home-scholar:profile:family','rush'))
  await page.goto((process.env.BASE_URL || 'http://127.0.0.1:5191') + '/parent')
  const password = page.getByLabel('Parent password', { exact:true })
  await password.waitFor()
  await page.evaluate(async () => {
    const {supabase} = await import('/src/supabaseClient.js')
    const rpc = supabase.rpc.bind(supabase)
    const { chicagoDate } = await import('/src/lib/wallet.js')
    const work = { step_id:'a', school_day:'2025-01-01', slot: 1, title:'Paper sums', label:'Math', review_state:'pending', revision:1 }
    window.queue = [work,{...work,step_id:'b',school_day:chicagoDate(),title:'Book time',review_state:'open'}]
    window.decisions = []
    supabase.rpc = async (name,args) => {
      if(name==='offline_review_queue') return {data:args.p_profile_id==='rush'?structuredClone(window.queue):[]}
      if(name!=='review_offline_step') return rpc(name,args)
      window.decisions.push(args)
      const row=window.queue.find(r=>r.step_id===args.p_step_id)
      if(row.revision!==args.p_revision)return {error:{message:'internal stale details'}}
      if(args.p_decision==='correction'){
        row.review_state='correction'
        row.revision++
        return {data:'correction'}
      }
      window.queue=window.queue.filter(r=>r!==row)
      return {data:'approved'}
    }
  })
  const button = name => page.getByRole('button',{name,exact:true})
  const panel = page.getByRole('region',{name:'Offline work for Rush'})
  const confirm = panel.getByLabel('Parent password',{exact:true})
  assert.equal(await panel.count(),0)
  await password.fill('test-parent-password')
  await button('Unlock parent controls').tap()
  await panel.getByText('1 ready to review').waitFor()
  await panel.getByText('Paper sums',{exact:true}).waitFor()
  await panel.getByRole('button',{name:'Return for correction'}).tap()
  assert.match(await panel.innerText(), /Tell Rush what to fix in person. Your note stays private./)
  await confirm.fill('wrong')
  await button('Confirm correction').tap()
  await panel.getByRole('alert').waitFor()
  assert.equal(await confirm.inputValue(),'')
  assert.equal(await page.evaluate(()=>window.decisions.length),0)
  await panel.getByLabel('Private note (optional)').fill('Try again together')
  await confirm.fill('test-parent-password')
  await button('Confirm correction').tap()
  await panel.getByText('Returned for correction',{exact:true}).waitFor()
  assert.match(await panel.innerText(), /Check the corrected work in person, then choose Record completion./)
  assert.equal(await page.getByTestId('needs-calm').count(),0)
  await panel.getByRole('button',{name:'Record completion'}).last().tap()
  assert.equal(await confirm.inputValue(),'')
  assert.equal(await panel.getByLabel('Private note (optional)').inputValue(),'')
  await confirm.fill('test-parent-password')
  await button('Confirm completion').tap()
  await panel.getByText('Book time',{exact:true}).waitFor({state:'detached'})
  await page.evaluate(()=>{window.queue[0].review_state='pending';window.queue[0].revision++;window.dispatchEvent(new Event('focus'))})
  await panel.getByText('1 ready to review').waitFor()
  await button('Approve work').tap()
  await page.evaluate(()=>window.queue[0].revision++)
  await confirm.fill('test-parent-password')
  await button('Confirm completion').tap()
  await panel.getByText(/Check the latest/).waitFor()
  assert.doesNotMatch(await panel.innerText(), /internal stale/)
  await button('Approve work').tap()
  await confirm.fill('test-parent-password')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await button('Confirm completion').tap()
  await panel.getByText('Paper sums',{exact:true}).waitFor({state:'detached'})
  const writes = await page.evaluate(()=>window.decisions)
  assert.deepEqual(writes.map(w=>[w.p_profile_id,w.p_step_id,w.p_decision,w.p_note]), [
    ['rush','a','correction','Try again together'],['rush','b','approve',null],['rush','a','approve',null],['rush','a','approve',null],
  ])
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)), /Try again together|test-parent-password/)
  await page.evaluate(async () => {
    const { chicagoDate } = await import('/src/lib/wallet.js')
    const day = chicagoDate()
    localStorage.setItem('fixture:plan:rush:' + day, JSON.stringify(
      ['pending','correction','open'].map((review_state, index) => ({
        school_day:day, slot:index+1, kind:'offline', label:'Paper', title:'Page ' + (index+1), review_state,
      })),
    ))
  })
  await button('More').tap()
  await page.getByRole('navigation',{name:'Parent sections'}).getByRole('link',{name:'Plan'}).tap()
  await button('Edit Rush’s plan').tap()
  const first = page.getByTestId('today-Rush-1')
  const second = page.getByTestId('today-Rush-2')
  const third = page.getByTestId('today-Rush-3')
  await third.getByRole('button',{name:'Skip today'}).waitFor()
  assert.match(await first.innerText(), /Waiting for review/)
  assert.match(await second.innerText(), /Returned for correction/)
  assert.equal(await first.or(second).getByRole('button').count(),0)
  const bulk = button('Skip other steps today')
  await bulk.tap()
  await third.getByRole('button',{name:'Undo skip'}).waitFor()
  assert.equal(await bulk.isDisabled(),true)
  assert.doesNotMatch(await first.innerText(), /skipped/)
  assert.doesNotMatch(await second.innerText(), /skipped/)
  await button('Lock parent controls').tap()
  await password.waitFor()
  assert.equal(await panel.count(),0)
  assert.deepEqual(errors,[])
  console.log('Parent offline work review passed')
} finally {
  await browser.close()
}
