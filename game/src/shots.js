// The screenshot scenes behind ?shot=start|play|end|harbor. Each one plays the
// real race forward from the grid for a fixed number of steps, the player
// steered by the same autopilot the rivals use, so the frame is what a real
// race looks like and the same seed always gives the same frame.
import { STEP, LAPS } from './config.js';
import { createRandom } from './random.js';
import { createRace, stepRace, totalProgress, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS } from './race.js';
import { driveAI } from './ai.js';
import { maxCurvatureAhead } from './track.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 240;

// The show pilot: the same autopilot the rivals use, but it holds the
// handbrake through the tight bends so a staged frame shows a real drift
// (skid marks, tyre smoke) instead of a clean cruise, and it races at its
// true pace — the rubber band is measured against its own progress, not
// against zero, which used to slow it to 0.96 pace and cost it places.
// The end scene runs a touch slower (0.98) so the player finishes a close
// second: the race ends the moment the player crosses the line, so a win
// would leave every rival as DNF, while a close second shows a finished,
// tight field.
function showPilot(race, random, dt, pace) {
  const player = race.racers[0];
  const drive = driveAI(player, race.track, { pace, wobble: 0.04 }, random, totalProgress(player, race.track), dt);
  const bend = maxCurvatureAhead(race.track, player.sampleIndex, 18);
  if (bend > 0.012 && player.speed > 60) drive.drift = true;
  return drive;
}

/**
 * Stage `name` on a fresh race and return the screen to draw over it.
 * `world` is the race object the renderer draws.
 */
export function stageShot(name, race) {
  const random = createRandom(race.seed + 99);
  if (name !== 'play' && name !== 'end' && name !== 'harbor') {
    // The grid at the lights: countdown frozen mid-count.
    race.screen = SCREEN_COUNTDOWN;
    race.countdown = 2.2;
    return { screen: SCREEN_COUNTDOWN };
  }
  race.screen = SCREEN_COUNTDOWN;
  race.countdown = 0.01;
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (race.screen === SCREEN_RESULTS) break;
    const drive = race.screen === SCREEN_RACE
      ? showPilot(race, random, STEP, name === 'end' ? 0.98 : 0.99)
      : { throttle: 0, brake: 0, steer: 0, drift: false };
    const events = stepRace(race, drive, random, STEP);
    if (race.screen === SCREEN_RESULTS) break;
    void events;
  }
  if (name === 'end' && race.screen !== SCREEN_RESULTS) {
    // A slow pilot still gets a finish: place the player across the line.
    race.racers[0].lapsDone = LAPS;
    race.racers[0].finished = true;
    race.racers[0].finishTime = race.raceTime;
    race.screen = SCREEN_RESULTS;
  }
  return { screen: race.screen };
}

/** Build the race a screenshot stages: the given track and car, the given seed. */
export function createShotRace(seed, trackIndex = 0, carIndex = 1) {
  const race = createRace(trackIndex, carIndex, seed);
  race.decorRandom = createRandom(seed * 7 + 13);
  return race;
}

export { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS };
