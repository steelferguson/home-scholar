// Pure logic for the kid reading widgets, keyed by widget id. goals.js
// spreads this into its table so the kid player can check reading goals.
import * as proofFinder from './proofFinder.js'
import * as clueAndKnow from './clueAndKnow.js'

export const READING_LOGIC = {
  'proof-finder': proofFinder,
  'clue-and-know': clueAndKnow,
}
