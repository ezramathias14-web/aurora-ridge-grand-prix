// Arcade car physics: a velocity vector with heading, engine force, steering
// that bites less at speed, lateral grip that bleeds speed away sideways, and
// a handbrake that breaks the rear loose so the car drifts.
import { STEP, TRACK_HALF_WIDTH } from './config.js';
import { nearestSample } from './track.js';

/** A fresh car on the grid. `car` is a car definition, `x/y/angle` its pose. */
export function createCar(car, x, y, angle) {
  return {
    car, x, y, angle, vx: 0, vy: 0,
    speed: 0, offTrack: false, drifting: false, wallHit: false,
    sampleIndex: 0, lapProgress: 0, lapsDone: 0, gatesPassed: 0,
    finished: false, finishTime: 0, lapStart: 0, lapTimes: [], bestLap: 0,
  };
}

/**
 * Advance one car a fixed step. `input` is { throttle 0..1, brake 0..1,
 * steer -1..1, drift } and `track` the circuit. Returns events:
 * { wall: hit the barrier, smoke: drifting or off-track }.
 */
export function stepCar(body, input, track, dt = STEP) {
  const def = body.car;
  const fx = Math.cos(body.angle);
  const fy = Math.sin(body.angle);
  // Forward and sideways speed, from the velocity vector.
  let forward = body.vx * fx + body.vy * fy;
  let lateral = -body.vx * fy + body.vy * fx;

  const onRoad = Math.abs(nearestSample(track, body.x, body.y, body.sampleIndex).distance) <= track.halfWidth;
  body.offTrack = !onRoad;

  // Engine and brakes along the heading.
  const gripScale = onRoad ? 1 : 0.55;
  if (input.throttle > 0) forward += def.accel * gripScale * input.throttle * dt;
  if (input.brake > 0) {
    if (forward > 1) forward -= 340 * input.brake * dt;
    else forward -= 90 * input.brake * dt; // reversing, gently
  }
  // Drag and rolling resistance; grass drags much harder.
  const drag = onRoad ? 0.22 : 0.85;
  forward -= forward * drag * dt;
  if (forward > def.topSpeed * (onRoad ? 1 : 0.62)) forward = def.topSpeed * (onRoad ? 1 : 0.62);
  if (forward < -55) forward = -55;

  // Steering: the faster the car, the less it turns, so fast corners need a lift.
  const speedFactor = 1 / (1 + Math.abs(forward) * 0.0042);
  body.angle += input.steer * def.turn * speedFactor * dt * Math.sign(forward || 1);

  // Lateral grip: the tyres scrub sideways velocity away. The handbrake cuts
  // grip hard, so the tail steps out and the car slides.
  body.drifting = Boolean(input.drift) && Math.abs(forward) > 60;
  const grip = def.grip * (body.drifting ? 0.28 : 1) * (onRoad ? 1 : 0.7);
  lateral *= Math.exp(-grip * dt);

  const nfx = Math.cos(body.angle);
  const nfy = Math.sin(body.angle);
  body.vx = nfx * forward - nfy * lateral;
  body.vy = nfy * forward + nfx * lateral;
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.speed = Math.hypot(body.vx, body.vy);

  // The barrier: past the edge, shove the car back and scrub speed.
  const near = nearestSample(track, body.x, body.y, body.sampleIndex);
  body.sampleIndex = near.index;
  const limit = track.halfWidth + 26;
  body.wallHit = false;
  if (near.abs > limit) {
    const s = track.samples[near.index];
    const nx = (body.x - s.x) / near.abs;
    const ny = (body.y - s.y) / near.abs;
    body.x = s.x + nx * limit;
    body.y = s.y + ny * limit;
    // Kill the velocity component pushing into the wall.
    const into = body.vx * nx + body.vy * ny;
    if (into > 0) {
      body.vx -= nx * into * 1.4;
      body.vy -= ny * into * 1.4;
    }
    body.speed = Math.hypot(body.vx, body.vy) * 0.7;
    body.wallHit = true;
  }
  return { wall: body.wallHit, smoke: body.drifting || (body.offTrack && body.speed > 80) };
}
