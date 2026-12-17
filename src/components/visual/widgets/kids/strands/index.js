// "More math" strand widgets (docs/KID_WIDGETS.md, More math): place value,
// time, money, measurement, geometry, fractions, data, even and odd.
// Logic modules are in ./logic.js (pure, for goals.js and the tests).
import PlaceValueChart from './PlaceValueChart'
import CompareNumbers from './CompareNumbers'
import ClockSet from './ClockSet'
import CoinTray from './CoinTray'
import RulerMeasure from './RulerMeasure'
import AreaTiles from './AreaTiles'
import ShapeBuilder from './ShapeBuilder'
import FractionCutter from './FractionCutter'
import GraphBuilder from './GraphBuilder'
import EvenOddPairs from './EvenOddPairs'

export const STRAND_WIDGETS = {
  'place-value-chart': PlaceValueChart,
  'compare-numbers': CompareNumbers,
  'clock-set': ClockSet,
  'coin-tray': CoinTray,
  'ruler-measure': RulerMeasure,
  'area-tiles': AreaTiles,
  'shape-builder': ShapeBuilder,
  'fraction-cutter': FractionCutter,
  'graph-builder': GraphBuilder,
  'even-odd-pairs': EvenOddPairs,
}
