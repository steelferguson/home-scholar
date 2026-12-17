// The label-diagram library: simple drawings made of SVG shapes, plus the
// spots a child can tap. Pure data, so tests can check every spot sits on
// the drawing and every label pill fits. Each shape is
// { el: 'circle' | 'ellipse' | 'rect' | 'path' | 'polygon' | 'line' | 'text', ...svg attributes }.
// A spot is { id, label, x, y, lx, ly, info }: (x, y) is the tap target on
// the part, (lx, ly) the center of its label once named, info a short fact.

const petals = Array.from({ length: 6 }, (_, i) => {
  const a = (i * Math.PI) / 3
  return { el: 'circle', cx: Math.round(200 + 24 * Math.cos(a)), cy: Math.round(66 + 24 * Math.sin(a)), r: 19, fill: '#F472B6', stroke: '#BE185D', strokeWidth: 3 }
})
const sunRays = (cx, cy, r1, r2, color) => Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4
  return { el: 'line', x1: Math.round(cx + r1 * Math.cos(a)), y1: Math.round(cy + r1 * Math.sin(a)), x2: Math.round(cx + r2 * Math.cos(a)), y2: Math.round(cy + r2 * Math.sin(a)), stroke: color, strokeWidth: 5, strokeLinecap: 'round' }
})

export const DIAGRAMS = {
  plant: {
    title: 'Parts of a plant',
    width: 400, height: 320,
    shapes: [
      { el: 'rect', x: 0, y: 0, width: 400, height: 205, fill: '#E0F2FE' },
      { el: 'rect', x: 0, y: 198, width: 400, height: 122, fill: '#92400E' },
      { el: 'rect', x: 0, y: 194, width: 400, height: 12, fill: '#65A30D' },
      { el: 'path', d: 'M200 205 L200 268 M200 222 L168 258 M200 222 L234 260 M200 246 L176 292 M200 246 L226 294 M168 258 L150 270 M234 260 L254 272', stroke: '#FDE68A', strokeWidth: 6, strokeLinecap: 'round', fill: 'none' },
      { el: 'rect', x: 193, y: 80, width: 14, height: 120, rx: 5, fill: '#16A34A', stroke: '#166534', strokeWidth: 3 },
      { el: 'ellipse', cx: 158, cy: 150, rx: 42, ry: 17, fill: '#22C55E', stroke: '#166534', strokeWidth: 3, transform: 'rotate(-25 158 150)' },
      { el: 'ellipse', cx: 242, cy: 128, rx: 42, ry: 17, fill: '#22C55E', stroke: '#166534', strokeWidth: 3, transform: 'rotate(25 242 128)' },
      { el: 'line', x1: 122, y1: 167, x2: 194, y2: 133, stroke: '#166534', strokeWidth: 2 },
      { el: 'line', x1: 278, y1: 145, x2: 206, y2: 111, stroke: '#166534', strokeWidth: 2 },
      ...petals,
      { el: 'circle', cx: 200, cy: 66, r: 15, fill: '#FACC15', stroke: '#A16207', strokeWidth: 3 },
    ],
    spots: [
      { id: 'flower', label: 'flower', x: 200, y: 66, lx: 310, ly: 40, info: 'The flower makes seeds.' },
      { id: 'leaf', label: 'leaf', x: 250, y: 130, lx: 330, ly: 110, info: 'Leaves use sunlight to make food for the plant.' },
      { id: 'stem', label: 'stem', x: 200, y: 178, lx: 96, ly: 240, info: 'The stem holds the plant up and carries water.' },
      { id: 'roots', label: 'roots', x: 200, y: 258, lx: 310, ly: 270, info: 'Roots hold the plant in the ground and take in water.' },
    ],
  },

  bird: {
    title: 'Parts of a bird',
    width: 400, height: 300,
    shapes: [
      { el: 'rect', x: 0, y: 0, width: 400, height: 300, fill: '#F0F9FF' },
      { el: 'rect', x: 120, y: 262, width: 170, height: 12, rx: 6, fill: '#92400E' },
      { el: 'polygon', points: '120,150 50,118 58,190', fill: '#1D4ED8', stroke: '#1E3A8A', strokeWidth: 3, strokeLinejoin: 'round' },
      { el: 'ellipse', cx: 195, cy: 160, rx: 88, ry: 56, fill: '#60A5FA', stroke: '#1E40AF', strokeWidth: 3 },
      { el: 'ellipse', cx: 180, cy: 150, rx: 56, ry: 28, fill: '#2563EB', stroke: '#1E3A8A', strokeWidth: 3, transform: 'rotate(-12 180 150)' },
      { el: 'path', d: 'M140 150 Q170 160 205 146 M148 162 Q178 170 214 158', stroke: '#1E3A8A', strokeWidth: 2, fill: 'none' },
      { el: 'circle', cx: 282, cy: 108, r: 36, fill: '#60A5FA', stroke: '#1E40AF', strokeWidth: 3 },
      { el: 'circle', cx: 292, cy: 100, r: 7, fill: '#0F172A' },
      { el: 'circle', cx: 294, cy: 98, r: 2, fill: '#FFFFFF' },
      { el: 'polygon', points: '314,98 362,110 314,122', fill: '#F59E0B', stroke: '#B45309', strokeWidth: 3, strokeLinejoin: 'round' },
      { el: 'path', d: 'M182 212 L178 262 M218 210 L222 262', stroke: '#B45309', strokeWidth: 6, strokeLinecap: 'round', fill: 'none' },
      { el: 'path', d: 'M162 266 L178 262 L190 268 M206 266 L222 262 L236 268', stroke: '#B45309', strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
    ],
    spots: [
      { id: 'beak', label: 'beak', x: 336, y: 110, lx: 340, ly: 50, info: 'A beak picks up and cracks open food.' },
      { id: 'wings', label: 'wings', x: 176, y: 146, lx: 150, ly: 50, info: 'Wings help the bird fly to find food and get away from danger.' },
      { id: 'feet', label: 'feet', x: 226, y: 262, lx: 320, ly: 240, info: 'Feet with claws hold on to branches.' },
      { id: 'feathers', label: 'feathers', x: 88, y: 152, lx: 70, ly: 240, info: 'Feathers keep the bird warm and dry.' },
    ],
  },

  fish: {
    title: 'Parts of a fish',
    width: 400, height: 280,
    shapes: [
      { el: 'rect', x: 0, y: 0, width: 400, height: 280, fill: '#CFFAFE' },
      { el: 'path', d: 'M20 250 Q60 240 100 250 T180 250 T260 250 T340 250 T420 250', stroke: '#67E8F9', strokeWidth: 4, fill: 'none' },
      { el: 'polygon', points: '296,140 372,82 360,140 372,198', fill: '#F97316', stroke: '#9A3412', strokeWidth: 3, strokeLinejoin: 'round' },
      { el: 'polygon', points: '150,92 206,46 250,94', fill: '#F97316', stroke: '#9A3412', strokeWidth: 3, strokeLinejoin: 'round' },
      { el: 'polygon', points: '176,186 214,226 236,184', fill: '#F97316', stroke: '#9A3412', strokeWidth: 3, strokeLinejoin: 'round' },
      { el: 'ellipse', cx: 190, cy: 140, rx: 122, ry: 60, fill: '#FDBA74', stroke: '#9A3412', strokeWidth: 3 },
      { el: 'path', d: 'M200 120 q12 10 0 20 M222 120 q12 10 0 20 M244 120 q12 10 0 20 M211 142 q12 10 0 20 M233 142 q12 10 0 20 M255 142 q12 10 0 20 M211 98 q12 10 0 20 M233 98 q12 10 0 20', stroke: '#C2410C', strokeWidth: 2.5, fill: 'none' },
      { el: 'path', d: 'M132 102 Q116 140 132 178', stroke: '#9A3412', strokeWidth: 5, fill: 'none', strokeLinecap: 'round' },
      { el: 'path', d: 'M146 108 Q132 140 146 172', stroke: '#9A3412', strokeWidth: 4, fill: 'none', strokeLinecap: 'round' },
      { el: 'circle', cx: 100, cy: 124, r: 10, fill: '#0F172A' },
      { el: 'circle', cx: 103, cy: 121, r: 3, fill: '#FFFFFF' },
      { el: 'path', d: 'M74 150 Q84 158 96 152', stroke: '#9A3412', strokeWidth: 3, fill: 'none', strokeLinecap: 'round' },
    ],
    spots: [
      { id: 'gills', label: 'gills', x: 132, y: 140, lx: 60, ly: 40, info: 'Gills let a fish breathe under water.' },
      { id: 'fins', label: 'fins', x: 204, y: 70, lx: 320, ly: 36, info: 'Fins help a fish steer and stay steady.' },
      { id: 'tail', label: 'tail', x: 346, y: 140, lx: 340, ly: 236, info: 'The tail pushes the fish forward.' },
      { id: 'scales', label: 'scales', x: 236, y: 140, lx: 140, ly: 240, info: 'Scales cover and protect the fish.' },
    ],
  },

  'water-cycle': {
    title: 'The path of rain',
    width: 400, height: 300,
    shapes: [
      { el: 'rect', x: 0, y: 0, width: 400, height: 300, fill: '#E0F2FE' },
      ...sunRays(58, 56, 36, 50, '#F59E0B'),
      { el: 'circle', cx: 58, cy: 56, r: 28, fill: '#FACC15', stroke: '#CA8A04', strokeWidth: 3 },
      { el: 'polygon', points: '220,240 300,130 390,240', fill: '#94A3B8', stroke: '#475569', strokeWidth: 3, strokeLinejoin: 'round' },
      { el: 'polygon', points: '300,130 282,155 292,152 300,162 309,152 318,155', fill: '#FFFFFF' },
      { el: 'rect', x: 0, y: 232, width: 400, height: 68, fill: '#4ADE80' },
      { el: 'path', d: 'M0 236 Q60 226 120 236 Q170 244 210 236 L210 300 L0 300 Z', fill: '#3B82F6', stroke: '#1D4ED8', strokeWidth: 3 },
      { el: 'path', d: 'M300 200 Q270 230 240 236 Q222 240 210 248', stroke: '#3B82F6', strokeWidth: 8, fill: 'none', strokeLinecap: 'round' },
      { el: 'path', d: 'M40 268 q10 -6 20 0 t20 0 M120 280 q10 -6 20 0 t20 0', stroke: '#BFDBFE', strokeWidth: 3, fill: 'none' },
      { el: 'circle', cx: 262, cy: 66, r: 24, fill: '#FFFFFF', stroke: '#64748B', strokeWidth: 3 },
      { el: 'circle', cx: 296, cy: 52, r: 31, fill: '#FFFFFF', stroke: '#64748B', strokeWidth: 3 },
      { el: 'circle', cx: 332, cy: 66, r: 24, fill: '#FFFFFF', stroke: '#64748B', strokeWidth: 3 },
      { el: 'rect', x: 262, y: 60, width: 70, height: 30, fill: '#FFFFFF' },
      { el: 'line', x1: 240, y1: 90, x2: 354, y2: 90, stroke: '#64748B', strokeWidth: 3, strokeLinecap: 'round' },
      { el: 'path', d: 'M270 102 l-6 16 M292 104 l-6 16 M314 102 l-6 16 M336 104 l-6 16 M280 128 l-6 16 M302 130 l-6 16 M324 128 l-6 16', stroke: '#2563EB', strokeWidth: 4, strokeLinecap: 'round', fill: 'none' },
      { el: 'path', d: 'M110 220 C96 196 124 184 110 160 C98 140 120 126 112 108', stroke: '#0EA5E9', strokeWidth: 4, strokeDasharray: '8 6', fill: 'none' },
      { el: 'polygon', points: '104,112 112,96 120,112', fill: '#0EA5E9' },
      { el: 'path', d: 'M150 220 C136 196 164 184 150 160 C138 140 160 126 152 108', stroke: '#0EA5E9', strokeWidth: 4, strokeDasharray: '8 6', fill: 'none' },
      { el: 'polygon', points: '144,112 152,96 160,112', fill: '#0EA5E9' },
    ],
    spots: [
      { id: 'sun', label: 'Sun', x: 58, y: 56, lx: 60, ly: 130, info: 'The Sun warms the water.' },
      { id: 'up', label: 'water goes up', x: 130, y: 170, lx: 140, ly: 30, info: 'Warm water turns into a gas you cannot see and rises into the air.' },
      { id: 'cloud', label: 'cloud', x: 296, y: 60, lx: 220, ly: 20, info: 'Up high it cools into tiny drops. Lots of drops make a cloud.' },
      { id: 'rain', label: 'rain', x: 300, y: 122, lx: 356, ly: 150, info: 'When the drops get big and heavy, they fall as rain.' },
      { id: 'lake', label: 'lake', x: 80, y: 262, lx: 300, ly: 272, info: 'Rain runs into rivers, lakes and the ocean. Then it all starts again.' },
    ],
  },

  'sun-earth-moon': {
    title: 'Sun, Earth and Moon',
    width: 400, height: 280,
    shapes: [
      { el: 'rect', x: 0, y: 0, width: 400, height: 280, rx: 16, fill: '#0F172A' },
      { el: 'circle', cx: 160, cy: 30, r: 2, fill: '#FFFFFF' },
      { el: 'circle', cx: 220, cy: 248, r: 2, fill: '#FFFFFF' },
      { el: 'circle', cx: 380, cy: 30, r: 2.5, fill: '#FFFFFF' },
      { el: 'circle', cx: 372, cy: 210, r: 2, fill: '#FFFFFF' },
      { el: 'circle', cx: 300, cy: 20, r: 1.5, fill: '#FFFFFF' },
      { el: 'circle', cx: 140, cy: 250, r: 1.5, fill: '#FFFFFF' },
      { el: 'circle', cx: -20, cy: 140, r: 112, fill: '#FBBF24', stroke: '#F59E0B', strokeWidth: 4 },
      { el: 'path', d: 'M98 104 L218 124 M104 140 L218 140 M98 176 L218 156', stroke: '#FDE047', strokeWidth: 4, strokeDasharray: '10 8', strokeLinecap: 'round' },
      { el: 'ellipse', cx: 262, cy: 140, rx: 100, ry: 64, fill: 'none', stroke: '#64748B', strokeWidth: 2.5, strokeDasharray: '8 8' },
      { el: 'circle', cx: 262, cy: 140, r: 40, fill: '#3B82F6', stroke: '#1E3A8A', strokeWidth: 3 },
      { el: 'path', d: 'M240 112 q14 -6 20 6 q-4 14 -16 12 q-10 -6 -4 -18 Z M268 140 q16 -4 22 10 q-6 16 -20 10 q-8 -10 -2 -20 Z', fill: '#22C55E' },
      { el: 'circle', cx: 352, cy: 96, r: 15, fill: '#E2E8F0', stroke: '#94A3B8', strokeWidth: 2 },
      { el: 'circle', cx: 347, cy: 92, r: 3.5, fill: '#CBD5E1' },
      { el: 'circle', cx: 357, cy: 102, r: 2.5, fill: '#CBD5E1' },
      { el: 'text', x: 200, y: 270, textAnchor: 'middle', fontSize: 14, fontWeight: 700, fill: '#94A3B8', text: 'Not drawn to size. The real Sun is much, much bigger!' },
    ],
    spots: [
      { id: 'sun', label: 'Sun', x: 50, y: 140, lx: 56, ly: 40, info: 'The Sun is a star. It gives us light and heat.' },
      { id: 'light', label: 'sunlight', x: 150, y: 140, lx: 150, ly: 200, info: 'Light from the Sun shines on Earth and the Moon.' },
      { id: 'earth', label: 'Earth', x: 262, y: 140, lx: 262, ly: 36, info: 'Earth is our home planet. It travels around the Sun.' },
      { id: 'moon', label: 'Moon', x: 352, y: 96, lx: 340, ly: 186, info: 'The Moon goes around Earth. It shines with light from the Sun.' },
    ],
  },

  'land-water': {
    title: 'Land and water',
    width: 400, height: 300,
    shapes: [
      { el: 'rect', x: 0, y: 0, width: 400, height: 300, fill: '#E0F2FE' },
      { el: 'polygon', points: '0,160 70,46 150,160', fill: '#94A3B8', stroke: '#475569', strokeWidth: 3, strokeLinejoin: 'round' },
      { el: 'polygon', points: '70,46 52,76 62,72 70,82 79,72 89,76', fill: '#FFFFFF' },
      { el: 'path', d: 'M0 160 Q140 140 260 160 L260 300 L0 300 Z', fill: '#86EFAC' },
      { el: 'path', d: 'M150 160 Q190 120 240 160 Z', fill: '#4ADE80', stroke: '#15803D', strokeWidth: 3 },
      { el: 'path', d: 'M260 150 Q300 140 400 150 L400 300 L230 300 Q250 220 260 150 Z', fill: '#2563EB', stroke: '#1E3A8A', strokeWidth: 3 },
      { el: 'path', d: 'M290 200 q10 -6 20 0 t20 0 M320 250 q10 -6 20 0 t20 0 M280 280 q10 -6 20 0 t20 0', stroke: '#93C5FD', strokeWidth: 3, fill: 'none' },
      { el: 'path', d: 'M316 206 Q350 168 388 206 Z', fill: '#FDE68A', stroke: '#A16207', strokeWidth: 3 },
      { el: 'path', d: 'M352 192 Q350 172 356 158', stroke: '#92400E', strokeWidth: 4, fill: 'none', strokeLinecap: 'round' },
      { el: 'path', d: 'M356 158 q-14 -6 -22 4 M356 158 q14 -6 22 4 M356 158 q-6 -12 -16 -12 M356 158 q6 -12 16 -12', stroke: '#16A34A', strokeWidth: 4, fill: 'none', strokeLinecap: 'round' },
      { el: 'path', d: 'M80 150 Q70 190 110 210 Q160 236 200 230 Q230 226 250 240', stroke: '#3B82F6', strokeWidth: 10, fill: 'none', strokeLinecap: 'round' },
      { el: 'ellipse', cx: 60, cy: 250, rx: 44, ry: 20, fill: '#3B82F6', stroke: '#1E3A8A', strokeWidth: 3 },
    ],
    spots: [
      { id: 'mountain', label: 'mountain', x: 70, y: 100, lx: 190, ly: 40, info: 'A mountain is very high land with steep sides.' },
      { id: 'hill', label: 'hill', x: 194, y: 148, lx: 200, ly: 90, info: 'A hill is raised land, lower and rounder than a mountain.' },
      { id: 'river', label: 'river', x: 150, y: 224, lx: 160, ly: 278, info: 'A river is fresh water that flows downhill to a lake or the ocean.' },
      { id: 'lake', label: 'lake', x: 60, y: 250, lx: 50, ly: 200, info: 'A lake is water with land all around it.' },
      { id: 'ocean', label: 'ocean', x: 290, y: 270, lx: 330, ly: 120, info: 'The ocean is a huge body of salty water.' },
      { id: 'island', label: 'island', x: 344, y: 196, lx: 350, ly: 240, info: 'An island is land with water all around it.' },
    ],
  },
}

export const DIAGRAM_IDS = Object.keys(DIAGRAMS)
export const pillWidth = label => 28 + label.length * 11
