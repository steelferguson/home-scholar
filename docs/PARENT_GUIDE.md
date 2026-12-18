# Parent guide

A short guide to running a homeschool day with Home Scholar. Everything here
is on the **Parent** page: open it, enter the family password, and the
sections below appear.

## The daily plan

Each school day your child opens the app to a plan that is already laid out:
a list of steps, done top to bottom. Out of the box (about 50 to 60 minutes
in the app) the plan is:

1. **Getting Started Check-up** (check-ups lesson 1), only until it is done
   once. It places your child in the right lesson of each course. Your child
   can stop after any part and come back; if you skip it for a day it does
   not come back.
2. Four **Math Facts** sets (adding, taking away, mixed, mixed).
3. **Math Ideas** on Monday, Wednesday and Friday, **Math Practice** on
   Tuesday and Thursday.
4. **Reading Detective** on Monday, Wednesday and Friday until its 13
   lessons are done (about five weeks), the next **Reading** passage on the
   other days; after that a passage every day.
5. A **Review** step when a mastered skill is due (left out when none is).
6. **Word Work** on Monday and Wednesday, **Writing** on Tuesday and
   Thursday, **Grammar** on Friday (a **Grammar Ideas** lesson comes just
   before the first grammar round that uses it).
7. One of **Science** (Monday), **Mind Quest** (Tuesday), **Social Studies**
   (Wednesday), **Typing** (Thursday), **Spanish Quest** (Friday). Science
   and Social Studies take turns with their practice rounds: a lesson, then
   the round for it, so practice never gets ahead of what was taught.
8. Two off-screen cards: **Read a real book for 20 minutes** (your child
   taps **Log my book**, writes what they read and it is ticked) and
   **Handwriting on paper** (ticked with "I did it").

Courses that are not set up yet are left out, and a rotation skips them and
picks among the rest. Weekends follow the same rotation if you use them.
Lessons added to a course later (some Math Practice and Writing lessons) are
planned at the week they belong to, not at the end of the course.

Only the Math Facts sets pay: 10 cents each, up to 50 cents a day. Every
other step is unpaid, and so is extra practice.

The plan for a day is built the first time it is opened that day and then
stays fixed.

When your child has used the app for their daily app time (Settings,
about 60 minutes by default), a card at the top of the plan says that is
enough screen time for today. Tapping **OK** hides it for the rest of the
day; nothing is locked.

## Editing the plan

Under **Daily plans**, tap **Edit (name)'s plan**. You can:

- See which course a rotating step gives on each weekday (shown under it).
- Add, remove and reorder steps. A step can be a set lesson, "the next lesson
  in a course", a course that rotates, an off-screen card with your own
  words, or a **Review** step (a mastered skill that is due for a check-up).
- Skip one step today, or **Skip the rest of today** (a sick day).
- Let steps be done in any order instead of one at a time.

Template changes start tomorrow. To use them today, tap **Rebuild today from
the template**; finished and skipped steps stay.

## The path and mastery

The **My path** screen shows the second grade skills as nodes on a path,
one tab per subject. Each skill moves from not started to **learning**, to
**practicing** (after one good session, 85 percent right on the first try),
to **mastered** (good results on three different school days). A skill whose
earlier skills are not practiced yet shows as locked; one with no lesson yet
shows as coming soon. Concept lessons come before practice sets.

Mastered skills come back for review 3 days later, then 7, 21 and every 60
days. A review below 70 percent sends the skill back to practicing, with no
penalty: it simply gets practiced again. The plan's Review step picks the
skill most overdue. Only the first try on each question counts, so guessing
until right does not move a skill forward.

## The reports

Under **Reports** there are five tabs. **Print** (Cmd+P or Ctrl+P) prints
only the open tab, as a clean page.

- **This week.** Four numbers at the top: plan steps done, the streak
  (school days in a row with the whole plan done or skipped, today not
  counted until it is finished), skills newly mastered, and cents earned.
  Below: one box per school day (✓ done, • part done, ○ nothing done, with
  steps done out of planned), totals by subject, **Where to help** (skills
  under 70 percent first try over the last two weeks, with a one-line idea),
  skills mastered this week and any that slipped back, and **Reading**. The
  big reading sentence, such as "Finds the proof on the first try 6 times out
  of 10", counts only the questions where the answer has to be found in the
  text (the "Prove it" and "Figure it out" skills), because finding the proof
  rather than imagining it is the thing to watch. Use **Prev** and **Next**
  for other weeks. **Day by day** opens each day's steps and results.
- **Coverage.** Every second grade skill, by subject and strand, with its
  state and its Texas standard (TEKS) code. This is the "are we covering
  second grade" view.
- **Facts.** The Math Facts grids for adding, taking away, times and
  dividing: grey not yet, orange learning, blue known, yellow fast.
- **Records.** Pick dates, look over the list, then **Download CSV** (opens in
  any spreadsheet) or **Print**. Useful for your own files or if your child
  goes back to school.
- **Settings.** Show a timer (off by default; practice is timed quietly
  either way), a daily app time (about 60 minutes by default), steps in any
  order, and grade.

If a tab says "Reports need the database update (scripts/setup_reports.sql)",
the database has not been updated yet; nothing is lost.

## The review queue

Writing pieces (typed or done on paper) and typed answers to reading
questions land in **To review**, newest first. Read each one, pick a sticker
or write a short note, and save. Your child sees your latest stickers and
notes in the app. Reviewed work stays in the history under each child.

### Rating a piece on its skill

Writing has no right or wrong answer, so only you can say how a piece went.
Each writing piece (and a reading answer whose question has a skill) shows
**How did it go on (skill)?** with three buttons:

| Rating | Counts as | Use it when |
|---|---|---|
| 🟢 Got it | 4 of 4 | the piece shows the skill: a story with a beginning, middle and end; sentences with capitals and end marks |
| 🟡 Getting there | 2 of 4 | part of it is there, or it needed a lot of help |
| 🔴 Needs help | 0 of 4 | the skill is not there yet; plan to work on it together |

The rating is optional. Pick one before **Mark reviewed** and it is saved with
the review. It moves the skill on **My path** the same way a quiz does: one
Got it makes the skill practicing, and Got it on three pieces written on three
different school days makes it mastered. The day that counts is the day your
child did the work, not the day you rated it.

Changed your mind? Open **Reviewed** under the child and tap another rating,
or tap the same one again to take it back. A piece only ever counts once:
the new rating replaces the old one. A rating needs
`scripts/setup_review_rating.sql` on the database; until then the app says so
and the review itself still saves.

Writing skills on the path open in order: **Write a sentence** first (rate a
sentence-building piece Got it to open the others), and **Make it better**
after **Write a story**.

### Writing prompts that make work better

Writing prompts 37 to 39 build sentences (complete sentences, making a short
sentence bigger with where, when and how, joining two sentences). Prompts 40
to 42 practice revising: a weak draft to fix up, a draft that needs juicy
details, and **Make My Story Better**, where your child picks one of their own
earlier typed pieces (or one on paper) and improves it. The piece you review
shows the draft they started from under the prompt.

## Off-screen work each day

The app is the spine of the day, not all of it. Aim for 45 to 60 minutes in
the app, then:

| Block | Minutes |
|---|---|
| Independent or shared reading of real books | 20 to 30 |
| Writing and handwriting on paper (cursive starts in second grade) | 15 |
| Hands-on: a science activity, math with real objects, art, outside | 30 or more |

Read-alouds together, experiments and conversation also belong off screen.
The two off-screen cards in the plan are reminders; edit their words to
match your day.

## Texas homeschool note

Texas treats a homeschool as a private school. It must be a real (bona fide)
program with a written or visual curriculum that covers five subjects:
**reading, spelling, grammar, mathematics, and good citizenship**. There is
no required testing and no required reporting to the state. STAAR testing
starts in third grade in public schools and does not apply to a homeschool.
The second grade plan (`SECOND_GRADE_PLAN.md`) and the app's records can
serve as the written curriculum.
