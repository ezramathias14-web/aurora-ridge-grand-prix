// Aurora Ridge Grand Prix — configuration: tracks, cars, rules and constants.
// Every number here is original to this game; no track or car is copied from
// another racing game.
export const STEP = 1 / 60;
export const LAPS = 3;
export const WORLD = { width: 2600, height: 1700 };
export const TRACK_HALF_WIDTH = 58;
export const CAR_LENGTH = 36;
export const CAR_WIDTH = 19;
export const BEST_KEY = 'aurora-ridge-gp-best';
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// Two original circuits. Each is a closed loop of control points; the spline
// through them is the racing line.
export const TRACKS = [
  {
    id: 'ridge',
    name: 'Ridge Loop',
    tagline: 'Twisty mountain circuit — brake early',
    points: [
      [400, 900], [500, 500], [900, 300], [1400, 320], [1750, 450],
      [2100, 350], [2350, 700], [2250, 1100], [1900, 1350], [1500, 1250],
      [1200, 1450], [800, 1400], [550, 1200],
    ],
  },
  {
    id: 'harbor',
    name: 'Harbor Sprint',
    tagline: 'Fast and flowing — one hairpin',
    points: [
      [350, 800], [600, 350], [1200, 300], [1800, 380], [2300, 600],
      [2350, 1000], [2000, 1300], [1400, 1450], [900, 1300], [500, 1100],
    ],
  },
];

// Four original cars. Each plays differently: top speed, acceleration, grip
// and steering are all distinct, so the choice changes how a race feels.
export const CARS = [
  {
    id: 'ember', name: 'Ember GT', color: '#ff5a3c', dark: '#b3271a',
    topSpeed: 255, accel: 175, grip: 3.1, turn: 2.55,
    blurb: 'Fastest on the straight',
  },
  {
    id: 'comet', name: 'Comet S', color: '#2f7bff', dark: '#174a9e',
    topSpeed: 238, accel: 188, grip: 3.6, turn: 2.85,
    blurb: 'Balanced — quick everywhere',
  },
  {
    id: 'gecko', name: 'Gecko R', color: '#22c55e', dark: '#146c36',
    topSpeed: 218, accel: 205, grip: 4.5, turn: 3.15,
    blurb: 'Grips hard, exits fast',
  },
  {
    id: 'vortex', name: 'Vortex', color: '#a855f7', dark: '#5f1d8f',
    topSpeed: 234, accel: 182, grip: 3.5, turn: 2.75,
    blurb: 'A rival-only prototype with a purple streak',
  },
];

// The three AI rivals and how they drive: target pace, steering wobble and
// how much they fight to stay near the player.
export const RIVALS = [
  { car: 'ember', name: 'Mara', pace: 0.985, wobble: 0.05 },
  { car: 'vortex', name: 'Juno', pace: 0.965, wobble: 0.08 },
  { car: 'gecko', name: 'Pip', pace: 0.94, wobble: 0.11 },
];

export const GRASS_A = '#3f7d3a';
export const GRASS_B = '#37702f';
export const ASPHALT = '#3a3f47';
export const ASPHALT_EDGE = '#e8e8e8';
