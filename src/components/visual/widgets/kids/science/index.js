// Kid science widgets (docs/KID_WIDGETS.md, Science section). widgets/index.js
// spreads this registry in; science/logic.js holds the matching pure logic
// that goals.js uses to check each step's goal.
import SortBins from './SortBins'
import FoodChain from './FoodChain'
import LifeCycle from './LifeCycle'
import WeatherChart from './WeatherChart'
import LabelDiagram from './LabelDiagram'
import ChangeMatter from './ChangeMatter'

export const SCIENCE_WIDGETS = {
  'sort-bins': SortBins,
  'food-chain': FoodChain,
  'life-cycle': LifeCycle,
  'weather-chart': WeatherChart,
  'label-diagram': LabelDiagram,
  'change-matter': ChangeMatter,
}
