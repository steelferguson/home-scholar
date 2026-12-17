// Parent-facing wording for check-up results. A separate module so the parent
// page can use it without loading the generators.
// Parent-facing names for what each generator checks.
export const SKILL_PHRASES = {
  'pv.read': 'reading numbers in hundreds, tens and ones',
  'pv.compare': 'comparing numbers with >, < and =',
  'pv.order': 'putting numbers in order',
  'pv.more_less': '10 more, 10 less, 100 more and 100 less',
  'pv.number_line': 'placing numbers on a number line',
  'add2.no_regroup': 'two-digit addition without regrouping',
  'add2.regroup': 'two-digit addition with regrouping',
  'sub2.no_regroup': 'two-digit subtraction without regrouping',
  'sub2.regroup': 'two-digit subtraction with regrouping',
  'alg.missing': 'finding the missing number in a number sentence',
  'alg.even_odd': 'even and odd numbers',
  'alg.skip_count': 'skip counting patterns',
  'wp.add_sub': 'one-step addition and subtraction story problems',
  'wp.two_step': 'two-step story problems',
  'wp.equal_groups': 'equal groups story problems',
  'time.read': 'telling time',
  'money.count': 'counting coins',
  'meas.length': 'measuring length',
  'data.graph': 'reading graphs',
  'frac.name': 'naming halves, fourths and eighths',
  'geo.shapes': 'naming shapes by sides and corners',
}
// The lesson words for "Start regrouping lessons." style findings.
export const LESSON_WORDS = {
  'add2.regroup': 'regrouping addition', 'sub2.regroup': 'regrouping subtraction', 'sub2.no_regroup': 'two-digit subtraction',
  'add2.no_regroup': 'two-digit addition', 'wp.two_step': 'two-step story problem', 'wp.add_sub': 'story problem',
  'pv.compare': 'comparing numbers', 'pv.order': 'ordering numbers', 'pv.more_less': '10 more and 100 more',
  'pv.number_line': 'number line', 'alg.missing': 'missing number', 'data.graph': 'graph', 'frac.name': 'fraction',
}
export const FACT_PHRASES = {
  'facts.add.within10': 'adding within 10', 'facts.sub.within10': 'subtracting within 10',
  'facts.add.within20': 'adding within 20', 'facts.sub.within20': 'subtracting within 20',
  'facts.mult.2': 'times 2', 'facts.mult.5': 'times 5', 'facts.mult.10': 'times 10',
}
export const phraseFor = skill => SKILL_PHRASES[skill] || FACT_PHRASES[skill] || skill
