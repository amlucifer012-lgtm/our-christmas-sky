export type ConstellationId =
  | 'dates'
  | 'promises'
  | 'movies'
  | 'trip'
  | 'craft';

export interface ConstellationMeta {
  id: ConstellationId;
  name: string;
  shortName: string;
  shapeLabel: string;
  tagline: string;
  color: string;
  glow: string;
  lineColor: string;
  badgeBg: string;
  badgeBorder: string;
  /** Center point (normalized 0..1) for smooth camera framing */
  center: { x: number; y: number };
  /** Preferred zoom factor when focusing this constellation */
  focusZoom: number;
  /** Index pairs into the global stars array (using star id) */
  edges: Array<[string, string]>;
  /** Label anchor position in normalized sky coords */
  labelPos: { x: number; y: number };
}

export interface StarItem {
  id: string;
  constellationId: ConstellationId;
  order: number;
  rawText: string;
  title: string;
  notes: string[];
  /** Normalized world coordinates (0..1 across virtual sky) */
  x: number;
  y: number;
  /** Relative visual prominence (0.85..1.55) */
  size: number;
  /** Phase offset for organic twinkling */
  twinklePhase: number;
  /** Twinkle speed multiplier */
  twinkleSpeed: number;
  /** Musical scale step for chime pitch */
  noteIndex: number;
  /** Subtle heartfelt hint shown beneath the title */
  whisper: string;
}

function parseStarText(rawText: string): { title: string; notes: string[] } {
  const notes: string[] = [];
  const cleaned = rawText
    .replace(/\*([^*]+)\*/g, (_, group: string) => {
      notes.push(group.trim());
      return '';
    })
    .replace(/\s*[-–—]\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { title: cleaned, notes };
}

/** Smoothly sample a romantic heart perimeter (starting from top cleft, clockwise) */
function makeHeartPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  perimeterCount: number
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  // Sample densely, then pick equidistant points by arc length so spacing looks handcrafted
  const dense: Array<{ x: number; y: number; dist: number }> = [];
  const steps = 600;
  let total = 0;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy =
      -(
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t)
      );
    const x = cx + (hx / 16) * rx;
    const y = cy + ((hy + 2.1) / 15.5) * ry;
    if (i > 0) {
      const prev = dense[i - 1];
      total += Math.hypot(x - prev.x, y - prev.y);
    }
    dense.push({ x, y, dist: total });
  }
  for (let k = 0; k < perimeterCount; k++) {
    const target = (k / perimeterCount) * total;
    const hit = dense.find((p) => p.dist >= target) ?? dense[dense.length - 1];
    pts.push({ x: Number(hit.x.toFixed(4)), y: Number(hit.y.toFixed(4)) });
  }
  return pts;
}

export const CONSTELLATIONS: ConstellationMeta[] = [
  {
    id: 'dates',
    name: 'Dates & Adventures',
    shortName: 'Dates',
    shapeLabel: 'The Christmas Tree',
    tagline: '21 bright moments waiting for us under the garland lights',
    color: '#ffd98e',
    glow: 'rgba(255, 210, 125, 0.72)',
    lineColor: 'rgba(255, 224, 160, 0.32)',
    badgeBg: 'rgba(255, 210, 125, 0.14)',
    badgeBorder: 'rgba(255, 210, 125, 0.4)',
    center: { x: 0.535, y: 0.445 },
    focusZoom: 1.48,
    labelPos: { x: 0.535, y: 0.702 },
    edges: [
      // Tier 1 (apex triangle)
      ['dates-1', 'dates-2'],
      ['dates-1', 'dates-3'],
      ['dates-2', 'dates-3'],
      // Tier 2 garland
      ['dates-2', 'dates-4'],
      ['dates-2', 'dates-5'],
      ['dates-3', 'dates-5'],
      ['dates-3', 'dates-6'],
      ['dates-4', 'dates-5'],
      ['dates-5', 'dates-6'],
      // Tier 3 garland
      ['dates-4', 'dates-7'],
      ['dates-4', 'dates-8'],
      ['dates-5', 'dates-8'],
      ['dates-5', 'dates-9'],
      ['dates-6', 'dates-9'],
      ['dates-6', 'dates-10'],
      ['dates-7', 'dates-8'],
      ['dates-8', 'dates-9'],
      ['dates-9', 'dates-10'],
      // Tier 4 garland
      ['dates-7', 'dates-11'],
      ['dates-7', 'dates-12'],
      ['dates-8', 'dates-12'],
      ['dates-8', 'dates-13'],
      ['dates-9', 'dates-13'],
      ['dates-9', 'dates-14'],
      ['dates-10', 'dates-14'],
      ['dates-10', 'dates-15'],
      ['dates-11', 'dates-12'],
      ['dates-12', 'dates-13'],
      ['dates-13', 'dates-14'],
      ['dates-14', 'dates-15'],
      // Tier 5 base boughs
      ['dates-11', 'dates-16'],
      ['dates-12', 'dates-17'],
      ['dates-13', 'dates-18'],
      ['dates-14', 'dates-19'],
      ['dates-15', 'dates-20'],
      ['dates-16', 'dates-17'],
      ['dates-17', 'dates-18'],
      ['dates-18', 'dates-19'],
      ['dates-19', 'dates-20'],
      // Crown trunk / star anchor
      ['dates-18', 'dates-21'],
      ['dates-17', 'dates-21'],
      ['dates-19', 'dates-21'],
    ],
  },
  {
    id: 'promises',
    name: 'Promises For Her',
    shortName: 'For Her',
    shapeLabel: 'The Heart',
    tagline: '17 little ways I want to take care of you and spoil you',
    color: '#ffb3cb',
    glow: 'rgba(255, 160, 194, 0.72)',
    lineColor: 'rgba(255, 182, 206, 0.34)',
    badgeBg: 'rgba(255, 160, 194, 0.14)',
    badgeBorder: 'rgba(255, 179, 203, 0.4)',
    center: { x: 0.215, y: 0.485 },
    focusZoom: 1.52,
    labelPos: { x: 0.215, y: 0.688 },
    edges: [
      // Continuous heart perimeter (promises-1 .. promises-16)
      ['promises-1', 'promises-2'],
      ['promises-2', 'promises-3'],
      ['promises-3', 'promises-4'],
      ['promises-4', 'promises-5'],
      ['promises-5', 'promises-6'],
      ['promises-6', 'promises-7'],
      ['promises-7', 'promises-8'],
      ['promises-8', 'promises-9'],
      ['promises-9', 'promises-10'],
      ['promises-10', 'promises-11'],
      ['promises-11', 'promises-12'],
      ['promises-12', 'promises-13'],
      ['promises-13', 'promises-14'],
      ['promises-14', 'promises-15'],
      ['promises-15', 'promises-16'],
      ['promises-16', 'promises-1'],
      // Gentle spokes radiating from the heart center (promises-17)
      ['promises-17', 'promises-1'],
      ['promises-17', 'promises-5'],
      ['promises-17', 'promises-9'],
      ['promises-17', 'promises-13'],
    ],
  },
  {
    id: 'movies',
    name: 'Movies and Series',
    shortName: 'Movies',
    shapeLabel: 'The Winter Snowflake',
    tagline: '14 cozy nights of blankets, popcorn, and pressing play together',
    color: '#9fd8ff',
    glow: 'rgba(138, 208, 255, 0.72)',
    lineColor: 'rgba(162, 218, 255, 0.34)',
    badgeBg: 'rgba(138, 208, 255, 0.14)',
    badgeBorder: 'rgba(159, 216, 255, 0.4)',
    center: { x: 0.818, y: 0.44 },
    focusZoom: 1.54,
    labelPos: { x: 0.818, y: 0.668 },
    edges: [
      // Inner hexagon (movies-2..7) around center (movies-1)
      ['movies-1', 'movies-2'],
      ['movies-1', 'movies-3'],
      ['movies-1', 'movies-4'],
      ['movies-1', 'movies-5'],
      ['movies-1', 'movies-6'],
      ['movies-1', 'movies-7'],
      ['movies-2', 'movies-3'],
      ['movies-3', 'movies-4'],
      ['movies-4', 'movies-5'],
      ['movies-5', 'movies-6'],
      ['movies-6', 'movies-7'],
      ['movies-7', 'movies-2'],
      // Outer snowflake tips (movies-8..13)
      ['movies-2', 'movies-8'],
      ['movies-3', 'movies-9'],
      ['movies-4', 'movies-10'],
      ['movies-5', 'movies-11'],
      ['movies-6', 'movies-12'],
      ['movies-7', 'movies-13'],
      // Top crowning sparkle (movies-14)
      ['movies-8', 'movies-14'],
    ],
  },
  {
    id: 'trip',
    name: 'Our Trip',
    shortName: 'Our Trip',
    shapeLabel: 'The Wanderer Compass',
    tagline: '5 dreamy destinations pinned across our future sky',
    color: '#88f2c8',
    glow: 'rgba(116, 238, 190, 0.72)',
    lineColor: 'rgba(142, 242, 202, 0.36)',
    badgeBg: 'rgba(116, 238, 190, 0.14)',
    badgeBorder: 'rgba(136, 242, 200, 0.4)',
    center: { x: 0.22, y: 0.215 },
    focusZoom: 1.72,
    labelPos: { x: 0.22, y: 0.312 },
    edges: [
      ['trip-1', 'trip-2'],
      ['trip-2', 'trip-3'],
      ['trip-3', 'trip-4'],
      ['trip-4', 'trip-5'],
      ['trip-1', 'trip-3'],
    ],
  },
  {
    id: 'craft',
    name: 'Things we wanna do',
    shortName: 'Keepsakes',
    shapeLabel: 'The Twin North Star',
    tagline: '2 handmade keepsakes shining right above our Christmas tree',
    color: '#fff2ba',
    glow: 'rgba(255, 238, 170, 0.85)',
    lineColor: 'rgba(255, 240, 186, 0.48)',
    badgeBg: 'rgba(255, 238, 170, 0.15)',
    badgeBorder: 'rgba(255, 242, 186, 0.48)',
    center: { x: 0.535, y: 0.155 },
    focusZoom: 2.05,
    labelPos: { x: 0.535, y: 0.095 },
    edges: [['craft-1', 'craft-2']],
  },
];

// 21-star Christmas tree constellation (1 + 2 + 3 + 4 + 5 + 6 = 21)
const DATES_POSITIONS: Array<{ x: number; y: number }> = [
  // Row 1 (1) — Apex
  { x: 0.535, y: 0.248 },
  // Row 2 (2)
  { x: 0.495, y: 0.315 },
  { x: 0.575, y: 0.315 },
  // Row 3 (3)
  { x: 0.462, y: 0.388 },
  { x: 0.535, y: 0.382 },
  { x: 0.608, y: 0.388 },
  // Row 4 (4)
  { x: 0.432, y: 0.468 },
  { x: 0.500, y: 0.462 },
  { x: 0.570, y: 0.462 },
  { x: 0.638, y: 0.468 },
  // Row 5 (5)
  { x: 0.402, y: 0.550 },
  { x: 0.468, y: 0.544 },
  { x: 0.535, y: 0.542 },
  { x: 0.602, y: 0.544 },
  { x: 0.668, y: 0.550 },
  // Row 6 (5 wide skirt + 1 center trunk base)
  { x: 0.385, y: 0.625 },
  { x: 0.456, y: 0.618 },
  { x: 0.535, y: 0.612 },
  { x: 0.614, y: 0.618 },
  { x: 0.685, y: 0.625 },
  { x: 0.535, y: 0.668 },
];

// 17-star Heart constellation (16 evenly spaced perimeter + 1 glowing center)
const HEART_PERIMETER = makeHeartPoints(0.215, 0.478, 0.112, 0.132, 16);
const PROMISES_POSITIONS: Array<{ x: number; y: number }> = [
  ...HEART_PERIMETER,
  { x: 0.215, y: 0.522 },
];

// 14-star Winter Snowflake constellation (1 center + 6 inner hex + 6 outer tips + 1 top sparkle)
const SNOWFLAKE_CX = 0.818;
const SNOWFLAKE_CY = 0.455;
const MOVIES_POSITIONS: Array<{ x: number; y: number }> = [
  { x: SNOWFLAKE_CX, y: SNOWFLAKE_CY },
  ...Array.from({ length: 6 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    return {
      x: Number((SNOWFLAKE_CX + Math.cos(angle) * 0.048).toFixed(4)),
      y: Number((SNOWFLAKE_CY + Math.sin(angle) * 0.082).toFixed(4)),
    };
  }),
  ...Array.from({ length: 6 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 3;
    return {
      x: Number((SNOWFLAKE_CX + Math.cos(angle) * 0.095).toFixed(4)),
      y: Number((SNOWFLAKE_CY + Math.sin(angle) * 0.162).toFixed(4)),
    };
  }),
  { x: 0.865, y: 0.232 },
];

// 5-star Compass / Flight Path constellation
const TRIP_POSITIONS: Array<{ x: number; y: number }> = [
  { x: 0.125, y: 0.258 },
  { x: 0.175, y: 0.205 },
  { x: 0.232, y: 0.238 },
  { x: 0.278, y: 0.178 },
  { x: 0.332, y: 0.210 },
];

// 2-star Twin North Star hovering directly over the Christmas tree apex
const CRAFT_POSITIONS: Array<{ x: number; y: number }> = [
  { x: 0.492, y: 0.162 },
  { x: 0.578, y: 0.152 },
];

const RAW_DATES: Array<{ text: string; whisper: string }> = [
  { text: 'Arcade- *laser tag war*', whisper: 'No mercy allowed once the neon vests go on.' },
  { text: 'Bowling', whisper: 'Winner buys the loser hot chocolate afterward.' },
  { text: 'Water park', whisper: 'Racing down every slide until we lose track of time.' },
  { text: 'Escape room', whisper: 'Putting our two brains together before the timer hits zero.' },
  { text: 'Cat cafe', whisper: 'Tiny paws, warm drinks, and zero rush to leave.' },
  { text: 'Beach', whisper: 'Golden hour waves and sandy footsteps side by side.' },
  { text: 'Lap', whisper: 'The quietest, safest place on earth.' },
  { text: 'Walk', whisper: 'Nowhere particular to go — just you and me talking.' },
  { text: 'Test of Courage', whisper: 'Holding hands tighter when the lights flicker out.' },
  { text: 'Shopping', whisper: 'Trying on way too many outfits just to laugh about them.' },
  { text: 'Cooking', whisper: 'A slightly messy kitchen and something delicious to share.' },
  { text: 'Cuddling', whisper: 'My favorite plan on any calendar.' },
  { text: 'Mirror Maze', whisper: 'Finding the real you among a hundred reflections.' },
  { text: 'Photobooth', whisper: 'Four goofy frames that belong on every wall.' },
  { text: 'Polaroid Pics', whisper: 'Shaking the film and waiting for a memory to appear.' },
  { text: 'Matching Clothes', whisper: 'Yes, we are going to be that cute couple.' },
  { text: 'Airbnb', whisper: 'A cozy little hideaway that feels like just ours.' },
  { text: 'Bird Sanctuary', whisper: 'Slow morning air and peaceful skies together.' },
  { text: 'Ice Skating', whisper: 'Wobbly ankles, cold cheeks, and catching each other.' },
  { text: 'Trampoline park', whisper: 'Acting like kids and jumping way too high.' },
  { text: 'Science Museum', whisper: 'Pressing every single interactive button like scientists.' },
];

const RAW_PROMISES: Array<{ text: string; whisper: string }> = [
  { text: "Escape room for baby's birthday", whisper: 'Your special birthday clue hunt is locked in the stars.' },
  { text: 'Give her lots of flowers *her favourite flowers*', whisper: 'Never just on big days — random Tuesdays count too.' },
  { text: 'Carry her medicine', whisper: 'Always stocked and ready in my bag, just in case.' },
  { text: 'Carry her luggage', whisper: 'You handle the playlist and snacks; I got the heavy bags.' },
  { text: 'Hug her tightly', whisper: 'The kind of hug that makes the whole world quiet down.' },
  { text: 'Give her lots of kisses', whisper: 'Unlimited refills — no expiration date.' },
  { text: 'Take her to movie date', whisper: 'Good seats, giant popcorn, and whispering during trailers.' },
  { text: 'Get her to hospital checkup', whisper: 'Sitting right beside you so you never have to go alone.' },
  { text: 'Buy her lip gloss', whisper: 'A little shine for my favorite smile.' },
  { text: 'Buy her a cardigan', whisper: 'Soft, cozy, and perfect for chilly evenings.' },
  { text: "Buy her boots *don't forget the number you idiot*", whisper: 'Message received — writing down the exact size this time.' },
  { text: 'Buy her long coat', whisper: 'Main-character winter energy unlocked.' },
  {
    text: 'Buy her cubes *gyan cube* *transformer cube* *fidget spinner cube* *mirror cube*',
    whisper: 'Every single cube for the sharpest puzzle-solver I know.',
  },
  { text: 'Make her Strawberry & chocolate', whisper: 'Dipped by hand with extra sweetness on top.' },
  { text: 'Learn Urdu shayari', whisper: 'So I can say what my heart feels in poetry worthy of you.' },
  { text: 'Cookie bath', whisper: 'Warm, ridiculously sweet, and cozy to the core.' },
  { text: 'Walk around han river', whisper: 'Night lights shimmering across the water beside you.' },
];

const RAW_MOVIES: Array<{ text: string; whisper: string }> = [
  { text: 'Friends with Benefits', whisper: 'Popcorn ready for this late-night classic.' },
  { text: 'Inside Out 2', whisper: 'Tissues optional — feeling every single emotion together.' },
  { text: 'How to Lose a Guy in 10 Days', whisper: 'Iconic rom-com chaos we have to quote afterward.' },
  { text: 'Moana', whisper: 'Singing along to the ocean soundtrack is mandatory.' },
  { text: 'The Jaws', whisper: 'Permission to grab my arm during the scary parts.' },
  { text: 'Best of luck Nikki', whisper: 'Pure childhood nostalgia and comfort laughs.' },
  { text: 'Hannah Montana: The Movie', whisper: 'Best of both worlds, cozy blanket edition.' },
  { text: 'Two Broke girls', whisper: 'Sarcasm, cupcakes, and easy binge-watch nights.' },
  { text: 'Bridesmaids', whisper: 'Guaranteed crying-laughing rewind moments.' },
  { text: 'Wicked', whisper: 'Big songs, magic spells, and front-row couch seats.' },
  { text: 'Dil Dadkhne Do', whisper: 'Family drama, cruise skies, and unforgettable songs.' },
  { text: 'The Greatest Showman', whisper: 'Turning the volume way up for Rewrite the Stars.' },
  { text: 'The Perks of Being a Wallflower', whisper: 'A quiet, tender night movie to stay up thinking about.' },
  { text: 'Mississippi Burning', whisper: 'A gripping one to watch and talk through together.' },
];

const RAW_TRIP: Array<{ text: string; whisper: string }> = [
  { text: 'London', whisper: 'Rainy streets, twinkling lights, and walking everywhere.' },
  { text: 'Marriott Hunger Games hotel', whisper: 'Living straight out of our favorite movie universe.' },
  { text: 'The Capitol', whisper: 'May the odds be ever in our travel plans.' },
  { text: 'Pride & Prejudice- House location', whisper: 'Stepping right into a timeless storybook afternoon.' },
  { text: 'Neuschwanstein, Heidelberg, and Eltz Castle', whisper: 'Three fairytale castles tucked in the hills and mist.' },
];

const RAW_CRAFT: Array<{ text: string; whisper: string }> = [
  { text: 'Hand casting kit', whisper: 'Freezing the way our hands fit together forever.' },
  { text: 'Flower Bookmark', whisper: 'Pressed petals tucked inside every chapter we read.' },
];

function buildStars(
  constellationId: ConstellationId,
  items: Array<{ text: string; whisper: string }>,
  positions: Array<{ x: number; y: number }>,
  startNoteOffset: number,
  sizeFn?: (idx: number) => number
): StarItem[] {
  return items.map((item, idx) => {
    const { title, notes } = parseStarText(item.text);
    const pos = positions[idx];
    // Deterministic pseudo-random phase for twinkling
    const seed = (startNoteOffset + idx * 7 + 1) * 1.6180339;
    return {
      id: `${constellationId}-${idx + 1}`,
      constellationId,
      order: idx + 1,
      rawText: item.text,
      title,
      notes,
      x: pos.x,
      y: pos.y,
      size: sizeFn ? sizeFn(idx) : 1.0 + ((idx * 17) % 5) * 0.08,
      twinklePhase: (seed % 1) * Math.PI * 2,
      twinkleSpeed: 0.9 + ((idx * 13) % 7) * 0.14,
      noteIndex: (startNoteOffset + idx) % 12,
      whisper: item.whisper,
    };
  });
}

export const STARS: StarItem[] = [
  ...buildStars('craft', RAW_CRAFT, CRAFT_POSITIONS, 10, () => 1.55),
  ...buildStars('dates', RAW_DATES, DATES_POSITIONS, 0, (i) =>
    i === 0 ? 1.5 : i >= 15 && i <= 19 ? 1.02 : 1.0 + (i % 3) * 0.14
  ),
  ...buildStars('promises', RAW_PROMISES, PROMISES_POSITIONS, 3, (i) =>
    i === 16 ? 1.55 : i === 0 || i === 8 ? 1.32 : 0.96 + (i % 3) * 0.1
  ),
  ...buildStars('movies', RAW_MOVIES, MOVIES_POSITIONS, 5, (i) =>
    i === 0 ? 1.45 : i === 13 ? 1.28 : 0.98 + (i % 3) * 0.11
  ),
  ...buildStars('trip', RAW_TRIP, TRIP_POSITIONS, 7, (i) =>
    i === 4 ? 1.38 : 1.12 + (i % 2) * 0.14
  ),
];

export const STAR_BY_ID: Record<string, StarItem> = Object.fromEntries(
  STARS.map((s) => [s.id, s])
);

export const CONSTELLATION_BY_ID: Record<ConstellationId, ConstellationMeta> =
  Object.fromEntries(CONSTELLATIONS.map((c) => [c.id, c])) as Record<
    ConstellationId,
    ConstellationMeta
  >;

export const TOTAL_STARS = STARS.length; // 59
