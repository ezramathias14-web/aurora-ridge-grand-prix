// The race itself: the state machine (title → countdown → racing → results),
// the grid, lap counting through the gates, timing, positions and the
// results table. The player and the three rivals all run the same physics.
import { LAPS, STEP, TRACKS, CARS, RIVALS } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar } from './physics.js';
import { driveAI } from './ai.js';
import { createParticles, addSkid, addSmoke, addSparks, stepParticles } from './particles.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const COUNTDOWN_SECONDS = 3;

/** A new race on track `trackIndex` with car `carIndex`. */
export function createRace(trackIndex, carIndex, seed) {
  const trackDef = TRACKS[trackIndex];
  const track = buildTrack(trackDef);
  const playerCar = CARS[carIndex];
  const start = track.samples[0];
  const angle = Math.atan2(start.ty, start.tx);
  // Grid: two rows of two, staggered behind the start line.
  const slots = [
    { back: 70, side: -26 }, { back: 70, side: 26 },
    { back: 115, side: -26 }, { back: 115, side: 26 },
  ];
  const place = (slot) => {
    const bx = start.x - Math.cos(angle) * slot.back - Math.sin(angle) * slot.side;
    const by = start.y - Math.sin(angle) * slot.back + Math.cos(angle) * slot.side;
    return { x: bx, y: by, angle };
  };
  const racers = [];
  const p0 = place(slots[0]);
  racers.push({ ...createCar(playerCar, p0.x, p0.y, p0.angle), isPlayer: true, name: 'You', slot: 0 });
  RIVALS.forEach((rival, i) => {
    const def = CARS.find((c) => c.id === rival.car);
    const spot = place(slots[i + 1]);
    racers.push({ ...createCar(def, spot.x, spot.y, spot.angle), isPlayer: false, name: rival.name, skill: rival, slot: i + 1 });
  });
  for (const racer of racers) {
    racer.sampleIndex = 0;
    racer.lapStart = 0;
  }
  return {
    trackDef, track, racers, seed,
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    time: 0, raceTime: 0,
    selectedTrack: trackIndex, selectedCar: carIndex,
    particles: createParticles(),
    message: '', messageUntil: 0,
    results: null,
    bestLap: 0,
  };
}

/** How far a racer has come in total: laps completed plus progress this lap. */
export function totalProgress(racer, track) {
  return racer.lapsDone * track.length + racer.sampleIndex * (track.length / track.samples.length);
}

/** Positions now, best first: finishers by their finish time, then the rest by progress. */
export function rankRacers(race) {
  return [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return totalProgress(b, race.track) - totalProgress(a, race.track);
  });
}

/** Positions now, best first, from laps and progress. */
export function positions(race) {
  return rankRacers(race);
}

function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Advance the race one fixed step. `drive` is the player's input; `random` seeded. */
export function stepRace(race, drive, random, dt = STEP) {
  if (race.screen === SCREEN_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.screen = SCREEN_RACE;
      race.raceTime = 0;
      for (const racer of race.racers) racer.lapStart = 0;
    }
    return { beep: Math.ceil(race.countdown) };
  }
  if (race.screen !== SCREEN_RACE) return {};
  race.raceTime += dt;
  const player = race.racers[0];
  const playerProgress = totalProgress(player, race.track);
  let finishedAll = true;
  for (const racer of race.racers) {
    let input;
    if (racer.isPlayer) input = drive;
    else input = driveAI(racer, race.track, racer.skill, random, playerProgress, dt);
    const before = racer.sampleIndex;
    const events = stepCar(racer, input, race.track, dt);
    // Lap progress: index deltas, wrapped, so cutting the infield cannot jump it.
    let delta = racer.sampleIndex - before;
    const n = race.track.samples.length;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    if (Math.abs(delta) < 40) racer.lapProgress += delta * (race.track.length / n);
    // Gates, in order, before the line counts a lap.
    const gates = race.track.gates;
    if (racer.gatesPassed < gates.length && racer.sampleIndex >= gates[racer.gatesPassed]) racer.gatesPassed += 1;
    if (racer.sampleIndex < 40 && racer.gatesPassed === gates.length && racer.lapProgress > race.track.length * 0.6) {
      racer.lapsDone += 1;
      racer.gatesPassed = 0;
      const lapTime = race.raceTime - racer.lapStart;
      racer.lapStart = race.raceTime;
      racer.lapTimes.push(lapTime);
      if (!racer.bestLap || lapTime < racer.bestLap) racer.bestLap = lapTime;
      if (racer.isPlayer) {
        if (racer.lapsDone === LAPS) {
          racer.finished = true;
          racer.finishTime = race.raceTime;
        } else if (racer.lapsDone === LAPS - 1) {
          race.message = 'FINAL LAP!';
          race.messageUntil = race.raceTime + 2.5;
        } else {
          race.message = `LAP ${racer.lapsDone + 1}`;
          race.messageUntil = race.raceTime + 1.5;
        }
      }
      if (racer.lapsDone >= LAPS && !racer.finished) {
        racer.finished = true;
        racer.finishTime = race.raceTime;
      }
    }
    if (!racer.finished) finishedAll = false;
    // Effects: skid marks and smoke while drifting, sparks off the wall.
    if (events.smoke) {
      const bx = racer.x - Math.cos(racer.angle) * 14;
      const by = racer.y - Math.sin(racer.angle) * 14;
      addSmoke(race.particles, bx, by, -racer.vx * 0.2, -racer.vy * 0.2);
      const px = racer.x - Math.cos(racer.angle) * 16;
      const py = racer.y - Math.sin(racer.angle) * 16;
      addSkid(race.particles, px - 6, py - 6, px + 6, py + 6);
    }
    if (events.wall) {
      const s = race.track.samples[racer.sampleIndex];
      const nx = (racer.x - s.x) / Math.max(1, Math.hypot(racer.x - s.x, racer.y - s.y));
      const ny = (racer.y - s.y) / Math.max(1, Math.hypot(racer.x - s.x, racer.y - s.y));
      addSparks(race.particles, racer.x, racer.y, nx, ny);
    }
  }
  stepParticles(race.particles, dt);
  if (player.finished || finishedAll) {
    finishRace(race);
    return { fanfare: true };
  }
  return {};
}

function finishRace(race) {
  race.screen = SCREEN_RESULTS;
  const order = positions(race);
  race.results = order.map((racer, i) => ({
    position: i + 1,
    name: racer.name,
    color: racer.car.color,
    total: racer.finished ? racer.finishTime : race.raceTime,
    bestLap: racer.bestLap,
    laps: racer.lapsDone,
    finished: racer.finished,
  }));
  race.bestLap = race.racers[0].bestLap;
}

export { formatTime };
