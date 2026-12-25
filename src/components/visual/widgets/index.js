import TokenizerPlayground from './TokenizerPlayground'
import LogExplorer from './LogExplorer'
import SoftmaxSlider from './SoftmaxSlider'
import GradientDescentBall from './GradientDescentBall'
import EmbeddingSpace from './EmbeddingSpace'
import AttentionHeatmap from './AttentionHeatmap'
import BeforeAfter from './BeforeAfter'
import WordHunt from './WordHunt'
import PracticeTimer from './PracticeTimer'
import GuitarPage from './GuitarPage'
import TenFrame from './kids/TenFrame'
import NumberLine from './kids/NumberLine'
import BaseTenBlocks from './kids/BaseTenBlocks'
import NumberBond from './kids/NumberBond'
import Counters from './kids/Counters'
import EqualGroups from './kids/EqualGroups'
import ArrayGrid from './kids/ArrayGrid'
import FairShare from './kids/FairShare'
import FactFamily from './kids/FactFamily'
import HundredChart from './kids/HundredChart'
import { SCIENCE_WIDGETS } from './kids/science'
import { STRAND_WIDGETS } from './kids/strands'
import { SOCIAL_WIDGETS } from './kids/social'
import { READING_WIDGETS } from './kids/reading'
import { GRAPPLE_WIDGETS } from './kids/grapple'

// Registry: lesson JSON references widgets by id, so content stays code-free.
// Adding a new visualization = add a component here; old app versions render
// a graceful fallback for widget ids they don't know.
export const WIDGETS = {
  'tokenizer-playground': TokenizerPlayground,
  'log-explorer': LogExplorer,
  'softmax-slider': SoftmaxSlider,
  'gradient-descent-ball': GradientDescentBall,
  'embedding-space': EmbeddingSpace,
  'attention-heatmap': AttentionHeatmap,
  'before-after': BeforeAfter,
  'word-hunt': WordHunt,
  'practice-timer': PracticeTimer,
  'guitar-page': GuitarPage,
  // Kid math widgets (docs/KID_WIDGETS.md). Each takes an optional onState
  // callback so the kid player can check a step's goal (kids/goals.js).
  'ten-frame': TenFrame,
  'number-line': NumberLine,
  'base-ten-blocks': BaseTenBlocks,
  'number-bond': NumberBond,
  counters: Counters,
  'equal-groups': EqualGroups,
  'array-grid': ArrayGrid,
  'fair-share': FairShare,
  'fact-family': FactFamily,
  'hundred-chart': HundredChart,
  ...SCIENCE_WIDGETS,
  ...STRAND_WIDGETS,
  ...SOCIAL_WIDGETS,
  ...READING_WIDGETS,
  ...GRAPPLE_WIDGETS,
}
