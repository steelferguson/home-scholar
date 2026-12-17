// Kid social studies widgets (docs/KID_WIDGETS.md, Social Studies). One
// registry object, spread into widgets/index.js, so this folder merges cleanly.
import MapExplorer from './MapExplorer'
import WorldMap from './WorldMap'
import Timeline from './Timeline'
import WhoDoesIt from './WhoDoesIt'
import GoodsServices from './GoodsServices'
import SocialSort from './SocialSort'
import Symbols from './Symbols'

export const SOCIAL_WIDGETS = {
  'map-explorer': MapExplorer,
  'world-map': WorldMap,
  timeline: Timeline,
  'who-does-it': WhoDoesIt,
  'goods-services': GoodsServices,
  'social-sort': SocialSort,
  symbols: Symbols,
}
