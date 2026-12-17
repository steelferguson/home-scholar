// Logic modules for the "more math" strand widgets, by widget id. Pure, no
// JSX, so goals.js and the node tests can import it.
import * as placeValue from './placeValue.js'
import * as compareNumbers from './compareNumbers.js'
import * as clockSet from './clockSet.js'
import * as coinTray from './coinTray.js'
import * as rulerMeasure from './rulerMeasure.js'
import * as areaTiles from './areaTiles.js'
import * as shapeBuilder from './shapeBuilder.js'
import * as fractionCutter from './fractionCutter.js'
import * as graphBuilder from './graphBuilder.js'
import * as evenOdd from './evenOdd.js'

export const STRAND_LOGIC = {
  'place-value-chart': placeValue,
  'compare-numbers': compareNumbers,
  'clock-set': clockSet,
  'coin-tray': coinTray,
  'ruler-measure': rulerMeasure,
  'area-tiles': areaTiles,
  'shape-builder': shapeBuilder,
  'fraction-cutter': fractionCutter,
  'graph-builder': graphBuilder,
  'even-odd-pairs': evenOdd,
}
