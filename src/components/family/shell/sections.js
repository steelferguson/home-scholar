// The parent page's sections: one URL each under /parent. `main` sections sit
// in the bottom bar on a phone; the rest open from "More". `perChild` sections
// follow the child picker in the header. A public account (not in
// family_accounts) sees only the sections with `forPublic`, which can change how
// one shows for it; `publicOnly` ones are hidden from the family. Its parent
// page opens on the first of them.
export const SECTIONS = [
  { id: 'today', path: '/parent', nav: 'Today', title: 'Today', main: true, perChild: true },
  { id: 'week', path: '/parent/week', nav: 'This week', title: 'This week', lead: 'The week in one page: what got done, what is new, and what to do next.', main: true, perChild: true },
  { id: 'review', path: '/parent/review', nav: 'Review', title: 'Review work', main: true },
  { id: 'progress', path: '/parent/progress', nav: 'Progress', title: 'Progress', lead: 'Where each child is in every subject, what comes next, and the answers.', main: true, perChild: true },
  { id: 'plan', path: '/parent/plan', nav: 'Plan', title: 'Daily plans', lead: 'Each child’s day is built from a plan template the first time it is opened. Coins (🪙) mark steps that pay.', perChild: true },
  { id: 'reports', path: '/parent/reports', nav: 'Reports', title: 'Reports', lead: 'The weekly report, skills covered, math facts, records to keep, and settings.', perChild: true },
  { id: 'checkups', path: '/parent/checkups', nav: 'Check-ups', title: 'Check-ups and fluency' },
  { id: 'money', path: '/parent/money', nav: 'Money', title: 'Money' },
  { id: 'print', path: '/parent/print', nav: 'Printables', title: 'Printables' },
  { id: 'portfolio', path: '/parent/portfolio', nav: 'Portfolio', title: 'Portfolio', lead: 'Paper and typed work across the semester, to look back on and to keep.' },
  { id: 'family', path: '/parent/family', nav: 'Family', title: 'Family profiles', forPublic: { main: true } },
  { id: 'guide', path: '/parent/guide', nav: 'Guide', title: 'Parent guide', lead: 'How a homeschool day with Home Scholar works.' },
  { id: 'account', path: '/parent/account', nav: 'Account', title: 'Your account', publicOnly: true, forPublic: { main: true } },
  { id: 'help', path: '/parent/help', nav: 'Support', title: 'Privacy and help', publicOnly: true, forPublic: { main: true } },
]

export const sectionsFor = isFamily => isFamily ? SECTIONS.filter(section => !section.publicOnly)
  : SECTIONS.filter(section => section.forPublic).map(section => ({ ...section, ...section.forPublic }))

const trim = pathname => pathname.replace(/\/+$/, '') || '/'
export const sectionFor = (pathname, sections = SECTIONS) => sections.find(section => section.path === trim(pathname)) || null
export const sectionPath = id => (SECTIONS.find(section => section.id === id) || SECTIONS[0]).path
// The planned child chosen with ?child=, or null for everyone.
export const chosenChild = (planned, id) => (planned.length > 1 && planned.find(child => child.id === id)) || null
