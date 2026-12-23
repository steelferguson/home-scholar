# Reading passages: what the December 2026 review changed

All 120 `reading-2` passages and their 776 questions were read as a second
grade teacher would read them, looking for keys a child could argue with, two
answers that both hold up, a proof sentence that does not prove the answer, and
questions that can be answered without reading.

## Added to every passage

- `evidence` now names the sentence or sentences that prove the answer (best
  first), not only the paragraph, for every choice, word, "Does the text say
  this?" and put-in-order question. For an order question it is the sentence
  where the first thing happens.
- `key_facts` holds a few exact words from each of those sentences.
  `tests/reading-content.test.js` checks that each sentence exists and contains
  them, so an edit to a passage cannot leave the proof pointing at the wrong place.
- `why_wrong` says what kind of mistake each wrong choice is: `not_in_text`,
  `opposite`, `wrong_part` or `too_small`. Two questions that count minutes or
  coins (57 question 5, 58 question 5) have none, because a wrong number is not
  one of these.
- "It does not say" questions keep only the closest paragraph, for the parent view.

## Questions reworded

| Lesson | Question | Why | Now |
| --- | --- | --- | --- |
| 13 The Ice Pop | 1 | "What turned the juice into an ice pop?" can be answered without the poem | Asks what the kid did with it after it froze (put it back to save it) |
| 34 Why the Sun and the Moon Live in the Sky | 3 | "Angry at Water": the Sun is a kind host, so No and It does not say were both fair | "Water brought a gift to the Sun and the Moon." |
| 40 The Raccoon Who Came to Camp | 3 | "Aunt Rosa was angry": she sounds calm, so No was fair too | "Aunt Rosa had seen raccoons at this river before." |
| 59 Three Tacos, Four Cousins | 4 | "Abuela made the tacos that morning": the play hints that she did | "Abuela learned to cook from her own mother." |
| 95 The Garden Thief | 5 | "Caught the rabbit in a box" was keyed No, but the text never says either way | "The garden thief was a deer." (No: it was a rabbit) |

## More than one sentence proves it

These "tap the sentence" questions marked a good answer wrong. They now accept
the others too.

| Lesson | Question | Also accepted |
| --- | --- | --- |
| 41 Anansi | 2, selfish | "I will hide this pot..." and "Then no one else can have any wisdom but me." |
| 63 Mutton Busting | 1, how Hank felt | "What if I fall?" |
| 94 Thunder on the Porch | 3, the storm came close | The flash and BOOM one second apart |
| 98 The New Kid From Monterrey | 3, a clue | Santi alone by the fence, watching the game |
| 104 Our School Needs a Garden | 2, the answer to "too much work" | One class a day, and families on weekends |
| 105 Fireflies | 3, why they blink | "The light is mostly a message" and "helps fireflies find each other" |
| 114 The Week I Lost My Voice | 2, proof he is loud | "Everybody covered their ears." |
| 117 One Snow Day, Two Stories | 3, how Ivy feels | She went inside and wrapped up by the heater |

## Proof that pointed at the wrong place

| Lesson | Question | Was | Now |
| --- | --- | --- | --- |
| 13 The Ice Pop | 4, 5, 6 | Paragraph 4 | Paragraph 5 (go and toe; melting) |
| 44 A Birthday for Texas | 6, independence | Paragraph 1, which does not explain it | "...would make its own rules" |
| 55 What the Barn Owl Has | 5, snow and below | Paragraph 2 | Paragraph 3 |
| 87 Dogs or Cats? | 1, how they are alike | The heading | The first sentence of each text |
| 117 One Snow Day, Two Stories | 4, the same snowman | Paragraph 7 | Where each text names Sir Chilly |

## Sentences that were cut in two

"Franklin D. Roosevelt" (lesson 58) and "MR. PATEL" (lesson 97) were split at
the period, so tapping gave half a sentence. `splitSentences()` now keeps a
middle initial and capital-letter titles together.

## Known and left alone

- Some word questions can be answered by a child who already knows the word.
  That is true of any vocabulary question; the sentence is shown with it.
- The levels (`lexile_estimate`) are estimates by the writer, not measured
  scores. That goes for Chapter Stories too.
