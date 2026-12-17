// Pure logic for the kid science widgets, keyed by widget id. goals.js
// spreads this into its table so the kid player can check science goals.
import * as sortBins from './sortBins.js'
import * as foodChain from './foodChain.js'
import * as lifeCycle from './lifeCycle.js'
import * as weatherChart from './weatherChart.js'
import * as labelDiagram from './labelDiagram.js'
import * as changeMatter from './changeMatter.js'

export const SCIENCE_LOGIC = {
  'sort-bins': sortBins,
  'food-chain': foodChain,
  'life-cycle': lifeCycle,
  'weather-chart': weatherChart,
  'label-diagram': labelDiagram,
  'change-matter': changeMatter,
}
