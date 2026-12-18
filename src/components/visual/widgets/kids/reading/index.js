// Kid reading widgets (docs/KID_WIDGETS.md, Reading section). widgets/index.js
// spreads this registry in; reading/logic.js holds the matching pure logic
// that goals.js uses to check each step's goal. These widgets never speak:
// the child does the reading.
import ProofFinder from './ProofFinder'
import ClueAndKnow from './ClueAndKnow'

export const READING_WIDGETS = {
  'proof-finder': ProofFinder,
  'clue-and-know': ClueAndKnow,
}
