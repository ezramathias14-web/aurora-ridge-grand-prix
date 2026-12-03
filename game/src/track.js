// The circuit: a closed Catmull-Rom spline through the track's control points,
// sampled into a dense polyline the physics, AI and renderer all share.
// Each sample knows its position, tangent, curvature and distance along the lap.
import { TRACK_HALF_WIDTH } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

/** One point of the sampled centreline. */
function sample(x, y, tx, ty, curvature, distance) {
  return { x, y, tx, ty, curvature, distance };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

/** Build the sampled track for a track definition from config.js. */
export function buildTrack(definition) {
  const points = definition.points;
  const count = points.length;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Tangents and curvature from neighbours, then distances along the lap.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const a1 = Math.atan2(raw[i][1] - prev[1], raw[i][0] - prev[0]);
    const a2 = Math.atan2(next[1] - raw[i][1], next[0] - raw[i][0]);
    let turn = a2 - a1;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    samples.push(sample(raw[i][0], raw[i][1], dx / len, dy / len, turn, total));
    total += Math.hypot(next[0] - raw[i][0], next[1] - raw[i][1]);
  }
  return {
    samples,
    length: total,
    halfWidth: TRACK_HALF_WIDTH,
    // Gates a car must pass in order before the start line counts a lap:
    // quarter, half and three-quarter marks of the loop.
    gates: [0.25, 0.5, 0.75].map((f) => Math.floor(f * samples.length)),
  };
}

/**
 * Find the sample nearest to (x, y), searching a window around `hint` so a car
 * that cuts the infield cannot teleport its progress: the index may only move a
 * little each step. Returns { index, distance } where distance is signed:
 * positive when the point is to the left of the direction of travel.
 */
export function nearestSample(track, x, y, hint) {
  const n = track.samples.length;
  const window = 60;
  let best = hint;
  let bestD2 = Infinity;
  for (let d = -window; d <= window; d += 1) {
    const i = (hint + d + n) % n;
    const s = track.samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const s = track.samples[best];
  const rx = x - s.x;
  const ry = y - s.y;
  // Left of the tangent is positive: cross(tangent, r).
  const signed = s.tx * ry - s.ty * rx;
  return { index: best, distance: signed, abs: Math.sqrt(bestD2) };
}

/** The point `ahead` samples past index `i`, and its tangent angle. */
export function pointAhead(track, i, ahead) {
  const s = track.samples[(i + ahead + track.samples.length) % track.samples.length];
  return { x: s.x, y: s.y, angle: Math.atan2(s.ty, s.tx), curvature: s.curvature };
}

/** The sharpest curvature in the next `ahead` samples: how much the road bends. */
export function maxCurvatureAhead(track, i, ahead) {
  let worst = 0;
  for (let k = 0; k < ahead; k += 1) {
    const c = Math.abs(track.samples[(i + k) % track.samples.length].curvature);
    if (c > worst) worst = c;
  }
  return worst;
}
