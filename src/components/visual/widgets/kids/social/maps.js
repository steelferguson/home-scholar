// The made-up maps for the map-explorer widget. Coordinates are SVG units in
// a 320 x 260 map area; north is up. A place is a point (x, y) or a line
// (roads, rivers, trails). Pure data.

export const KINDS = {
  school: 'school',
  library: 'library',
  fire: 'fire station',
  hospital: 'hospital',
  house: 'house',
  park: 'park',
  pond: 'pond',
  bridge: 'bridge',
  road: 'road',
  river: 'river',
  creek: 'creek',
  trail: 'trail',
  playground: 'playground',
  picnic: 'picnic table',
  restroom: 'restrooms',
  parking: 'parking lot',
  garden: 'garden',
  barn: 'barn',
  windmill: 'windmill',
  pasture: 'cow pasture',
  hill: 'hill',
}

export const MAPS = {
  town: {
    id: 'town',
    title: 'Maple Town',
    land: '#DCFCE7',
    places: [
      { id: 'main-street', kind: 'road', name: 'Main Street', line: [[0, 125], [320, 125]] },
      { id: 'oak-street', kind: 'road', name: 'Oak Street', line: [[122, 0], [122, 260]] },
      { id: 'river', kind: 'river', name: 'the river', line: [[246, 0], [234, 60], [242, 125], [235, 190], [244, 260]] },
      { id: 'school', kind: 'school', name: 'the school', x: 60, y: 55 },
      { id: 'fire-station', kind: 'fire', name: 'the fire station', x: 180, y: 55 },
      { id: 'hospital', kind: 'hospital', name: 'the hospital', x: 288, y: 55 },
      { id: 'pond', kind: 'pond', name: 'the pond', x: 60, y: 195 },
      { id: 'library', kind: 'library', name: 'the library', x: 180, y: 195 },
      { id: 'park', kind: 'park', name: 'the park', x: 288, y: 200 },
      { id: 'bridge', kind: 'bridge', name: 'the bridge', x: 240, y: 125 },
    ],
  },
  park: {
    id: 'park',
    title: 'Bluebonnet Park',
    land: '#D9F99D',
    places: [
      { id: 'creek', kind: 'creek', name: 'the creek', line: [[0, 212], [80, 222], [160, 213], [240, 223], [320, 214]] },
      { id: 'trail', kind: 'trail', name: 'the trail', line: [[92, 140], [160, 92], [228, 140], [160, 188], [92, 140]] },
      { id: 'parking', kind: 'parking', name: 'the parking lot', x: 45, y: 45 },
      { id: 'playground', kind: 'playground', name: 'the playground', x: 160, y: 42 },
      { id: 'restrooms', kind: 'restroom', name: 'the restrooms', x: 280, y: 45 },
      { id: 'picnic', kind: 'picnic', name: 'the picnic tables', x: 45, y: 140 },
      { id: 'pond', kind: 'pond', name: 'the pond', x: 160, y: 140 },
      { id: 'garden', kind: 'garden', name: 'the garden', x: 280, y: 140 },
      { id: 'bridge', kind: 'bridge', name: 'the bridge', x: 160, y: 216 },
    ],
  },
  ranch: {
    id: 'ranch',
    title: 'Star Ranch',
    land: '#FEF3C7',
    places: [
      { id: 'ranch-road', kind: 'road', name: 'the ranch road', line: [[0, 120], [320, 120]] },
      { id: 'creek', kind: 'creek', name: 'the creek', line: [[112, 0], [100, 70], [110, 120], [102, 190], [112, 260]] },
      { id: 'house', kind: 'house', name: 'the ranch house', x: 48, y: 52 },
      { id: 'barn', kind: 'barn', name: 'the barn', x: 200, y: 52 },
      { id: 'windmill', kind: 'windmill', name: 'the windmill', x: 285, y: 52 },
      { id: 'hill', kind: 'hill', name: 'the hill', x: 48, y: 200 },
      { id: 'pond', kind: 'pond', name: 'the stock pond', x: 200, y: 200 },
      { id: 'pasture', kind: 'pasture', name: 'the cow pasture', x: 285, y: 200 },
      { id: 'bridge', kind: 'bridge', name: 'the bridge', x: 110, y: 120 },
    ],
  },
}

// How lines are drawn on the map and in the legend.
export const LINE_STYLE = {
  road: { stroke: '#9CA3AF', width: 14, dash: undefined, center: '#F8FAFC' },
  river: { stroke: '#38BDF8', width: 14 },
  creek: { stroke: '#38BDF8', width: 9 },
  trail: { stroke: '#A16207', width: 4, dash: '8 6' },
}

export const MAP_IDS = Object.keys(MAPS)
