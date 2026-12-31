# Practice suggestions

In parent controls, open **Progress → Skills** to see up to three suggestions
and follow one into its supporting lessons. The current **Weekly summary** also
shows practice ideas on screen. They stay out of historical reports, printed
copies and shared text. A child opening a skill on **My path** sees just the
suggested way to practice. Locked skills keep their normal prerequisites.

The recommendations use the selected learner's existing skill records.
A mastered skill appears only when its saved review is due. Other suggestions
need six or more recorded attempts across at least two of the last seven
Chicago dates. The recent sessions stored for a skill can include parent
ratings, so these numbers are practice evidence, not a grade.

- Below 70 percent, show an example together.
- From 70 percent to below 85 percent, take turns working through the steps.
- At 85 percent and above, ask the learner to teach the idea back.
- At a scheduled review, try recalling the skill before giving a hint.

Guided work comes first, then due reviews, practice and extensions.
These suggestions do not update a plan, mastery, progress or rewards.

## Integration boundary

The local helper `cueForSkill` in `src/lib/coaching.js` returns either null or
a map skill ID paired with a fixed approach (model, recall, practice or
explain). No scores, identifiers for a person, examples, answers or free text
are included. The helper does not grant access. Nothing is sent to an
assistant. A future integration must separately verify permission for that
learner and derive the current lesson and allowed skills on the server.

## Checks

Run `node --test tests/coaching.test.js`. Start the offline fixture with
`node tests/profiles-serve.mjs`, then run `node tests/coaching-browser.mjs`
with a path to a package.json that provides Playwright.
