// The rival drivers: pure pursuit of a point ahead on the racing line, with
// braking for the bends, a per-driver pace, a little steering wobble, and a
// gentle rubber band so the field stays close for a whole race.
import { maxCurvatureAhead, pointAhead } from './track.js';

/** Drive `body` for one step. `skill` is a rival definition, `random` seeded. */
export function driveAI(body, track, skill, random, playerProgress, dt) {
  const n = track.samples.length;
  const speed = body.speed;
  // Look further ahead the faster the car is going.
  const lookahead = Math.round(6 + speed * 0.11);
  const target = pointAhead(track, body.sampleIndex, lookahead);
  // Aim slightly inside the corner: the racing line cuts the apex.
  const bend = maxCurvatureAhead(track, body.sampleIndex, lookahead + 10);
  const want = Math.atan2(target.y - body.y, target.x - body.x);
  let diff = want - body.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2 + (random() - 0.5) * skill.wobble));

  // Brake when the road ahead bends hard and the car is carrying too much speed.
  const cornerSpeed = bend > 0.02 ? 175 : bend > 0.008 ? 215 : 999;
  let pace = skill.pace;
  // Rubber band: a rival far behind the player finds a little extra pace.
  const gap = playerProgress - body.lapProgress;
  if (gap > 500) pace = Math.min(1.02, pace + 0.035);
  if (gap < -500) pace = Math.max(0.9, pace - 0.03);
  const targetSpeed = cornerSpeed * pace;
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 25 ? 1 : 0;
  return { throttle, brake, steer, drift: false };
}
