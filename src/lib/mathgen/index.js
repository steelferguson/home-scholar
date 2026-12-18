// mathgen: generated math practice beyond single facts (SECOND_GRADE_PLAN.md 7.3).
// The pattern is lib/cog's: an item is a pure function of (skill, level, seed),
// so its id alone rebuilds it, and every generator is swept by unit tests.
import { makeRng, hashString } from '../cog/rng.js'
import { clampLevel, checkFor, MIN_LEVEL, MAX_LEVEL } from './item.js'
import { generatePvRead } from './generators/pvRead.js'
import { generatePvCompare } from './generators/pvCompare.js'
import { generatePvOrder } from './generators/pvOrder.js'
import { generatePvMoreLess } from './generators/pvMoreLess.js'
import { generatePvNumberLine } from './generators/pvNumberLine.js'
import { generateAdd2NoRegroup } from './generators/add2NoRegroup.js'
import { generateAdd2Regroup } from './generators/add2Regroup.js'
import { generateSub2NoRegroup } from './generators/sub2NoRegroup.js'
import { generateSub2Regroup } from './generators/sub2Regroup.js'
import { generateAlgMissing } from './generators/algMissing.js'
import { generateAlgEvenOdd } from './generators/algEvenOdd.js'
import { generateAlgSkipCount } from './generators/algSkipCount.js'
import { generateWpAddSub } from './generators/wpAddSub.js'
import { generateWpTwoStep } from './generators/wpTwoStep.js'
import { generateWpEqualGroups } from './generators/wpEqualGroups.js'
import { generateTimeRead } from './generators/timeRead.js'
import { generateMoneyCount } from './generators/moneyCount.js'
import { generateMeasLength } from './generators/measLength.js'
import { generateDataGraph } from './generators/dataGraph.js'
import { generateFracName } from './generators/fracName.js'
import { generateGeoShapes } from './generators/geoShapes.js'
import { generateMoneyNotation } from './generators/moneyNotation.js'
import { generateAdd2Multi } from './generators/add2Multi.js'
import { generateMeasEstimate } from './generators/measEstimate.js'
import { generateMeasArea } from './generators/measArea.js'
import { generateGeoSolids } from './generators/geoSolids.js'
import { generateGeoCompose } from './generators/geoCompose.js'
import { generateFracCompare } from './generators/fracCompare.js'
import { generateFinEarn, generateFinSaveSpend, generateFinBank, generateFinBorrow, generateFinProducers } from './generators/fin.js'

// Skill ids match the skill map in SECOND_GRADE_PLAN.md section 4.1.
// `label` is kid facing; `icon` heads the intro screen.
export const SKILLS = {
  'pv.read':        { label: 'Read Big Numbers',      icon: '🧱', generate: generatePvRead },
  'pv.compare':     { label: 'Greater or Less',       icon: '🐊', generate: generatePvCompare },
  'pv.order':       { label: 'Put Numbers in Order',  icon: '📶', generate: generatePvOrder },
  'pv.more_less':   { label: '10 More, 100 More',     icon: '🔟', generate: generatePvMoreLess },
  'pv.number_line': { label: 'Number Lines',          icon: '📏', generate: generatePvNumberLine },
  'add2.no_regroup':{ label: 'Adding Big Numbers',    icon: '➕', generate: generateAdd2NoRegroup },
  'add2.regroup':   { label: 'Adding with Regrouping',icon: '➕', generate: generateAdd2Regroup },
  'sub2.no_regroup':{ label: 'Subtracting Big Numbers', icon: '➖', generate: generateSub2NoRegroup },
  'sub2.regroup':   { label: 'Subtracting with Regrouping', icon: '➖', generate: generateSub2Regroup },
  'alg.missing':    { label: 'Missing Numbers',       icon: '❓', generate: generateAlgMissing },
  'alg.even_odd':   { label: 'Even and Odd',          icon: '👯', generate: generateAlgEvenOdd },
  'alg.skip_count': { label: 'Skip Counting',         icon: '🐸', generate: generateAlgSkipCount },
  'wp.add_sub':     { label: 'Story Problems',        icon: '📖', generate: generateWpAddSub },
  'wp.two_step':    { label: 'Two-Step Story Problems', icon: '🪜', generate: generateWpTwoStep },
  'wp.equal_groups':{ label: 'Equal Groups',          icon: '🍪', generate: generateWpEqualGroups },
  'time.read':      { label: 'Telling Time',          icon: '🕒', generate: generateTimeRead },
  'money.count':    { label: 'Counting Coins',        icon: '🪙', generate: generateMoneyCount },
  'meas.length':    { label: 'Measuring Length',      icon: '📐', generate: generateMeasLength },
  'data.graph':     { label: 'Reading Graphs',        icon: '📊', generate: generateDataGraph },
  'frac.name':      { label: 'Fractions',             icon: '🍕', generate: generateFracName },
  'geo.shapes':     { label: 'Shapes',                icon: '🔷', generate: generateGeoShapes },
  'money.notation': { label: 'Cents and Dollars',     icon: '💲', generate: generateMoneyNotation },
  'add2.multi':     { label: 'Adding 3 or 4 Numbers', icon: '➕', generate: generateAdd2Multi },
  'meas.estimate':  { label: 'Guess the Length',      icon: '📏', generate: generateMeasEstimate },
  'meas.area':      { label: 'Cover with Squares',    icon: '🟩', generate: generateMeasArea },
  'geo.solids':     { label: 'Solid Shapes',          icon: '🧊', generate: generateGeoSolids },
  'geo.compose':    { label: 'Build with Shapes',     icon: '🧩', generate: generateGeoCompose },
  'frac.compare':   { label: 'Bigger or Smaller Parts', icon: '🍰', generate: generateFracCompare },
  'fin.earn':       { label: 'Earning Money',         icon: '💼', generate: generateFinEarn },
  'fin.save_spend': { label: 'Saving and Spending',   icon: '🐷', generate: generateFinSaveSpend },
  'fin.bank':       { label: 'Deposits and Withdrawals', icon: '🏦', generate: generateFinBank },
  'fin.borrow':     { label: 'Borrowing and Lending', icon: '🤝', generate: generateFinBorrow },
  'fin.producers':  { label: 'Makers and Buyers',     icon: '🏭', generate: generateFinProducers },
}

export const IMPLEMENTED = Object.keys(SKILLS)
export const hasSkill = (skill) => Object.prototype.hasOwnProperty.call(SKILLS, skill)
export const skillLabel = (skill) => (hasSkill(skill) ? SKILLS[skill].label : skill)

// The only entry point. Throws for an unknown skill (callers check hasSkill
// first) or when a generator keeps building degenerate items, which the test
// sweep exists to catch long before a child could.
export function generateItem(skill, level, seed) {
  if (!hasSkill(skill)) throw new Error(`No generator for skill "${skill}"`)
  const lvl = clampLevel(level)
  for (let salt = 0; salt < 30; salt++) {
    const rng = makeRng(hashString(`mathgen:${skill}:${lvl}:${seed}:${salt}`))
    const made = SKILLS[skill].generate({ level: lvl, seed, rng })
    if (made) {
      const item = {
        id: `${skill}:${lvl}:${seed}`,
        skill,
        level: lvl,
        ...made,
        check: checkFor(made.answerType, made.answer),
      }
      if (item.display === undefined) item.display = null
      item.explanation = item.explanation.charAt(0).toUpperCase() + item.explanation.slice(1)
      return item
    }
  }
  throw new Error(`Generator "${skill}" could not build an item at level ${lvl} (seed ${seed})`)
}

export { checkAnswer, answerLabel, MIN_LEVEL, MAX_LEVEL, clampLevel } from './item.js'
