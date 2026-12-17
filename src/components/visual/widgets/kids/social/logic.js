// Pure logic for the kid social studies widgets, keyed by widget id. Spread
// into KID_WIDGET_LOGIC in ../goals.js so the goal contract covers them.
import * as mapExplorer from './mapExplorer.js'
import * as worldMap from './worldMap.js'
import * as timeline from './timeline.js'
import * as whoDoesIt from './whoDoesIt.js'
import * as goodsServices from './goodsServices.js'
import * as socialSort from './sort.js'
import * as symbols from './symbols.js'

export const SOCIAL_LOGIC = {
  'map-explorer': mapExplorer,
  'world-map': worldMap,
  timeline,
  'who-does-it': whoDoesIt,
  'goods-services': goodsServices,
  'social-sort': socialSort,
  symbols,
}
