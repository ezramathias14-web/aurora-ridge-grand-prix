// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// race, paused and results.
//
// ?seed=N fixes the rivals and the scenery. ?shot=start|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, stepRace, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS } from './race.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot, createShotRace } from './shots.js';
import { createAudio, startAudio, updateAudio, beep, fanfare } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const trackParam = Number.parseInt(params.get('track') ?? '', 10);
  const carParam = Number.parseInt(params.get('car') ?? '', 10);
  const trackIndex = Number.isInteger(trackParam) ? trackParam : 0;
  const carIndex = Number.isInteger(carParam) ? carParam : 1;
  const race = createShotRace(seed, trackIndex, carIndex);
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, readBest(), { track: trackIndex, car: carIndex });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, () => startAudio(audio));
  let race = createRace(0, 1, seed);
  race.decorRandom = createRandom(seed * 7 + 13);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let selection = { track: 0, car: 1 };
  let accumulator = 0;
  let last = performance.now();
  let lastBeep = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race = createRace(selection.track, selection.car, Math.floor(Math.random() * 4294967296));
    race.decorRandom = createRandom(seed * 7 + 13);
    screen = SCREEN_COUNTDOWN;
    race.screen = SCREEN_COUNTDOWN;
    race.countdown = 3;
    lastBeep = 0;
    announce(`${race.trackDef.name}. Get ready.`);
  }

  function handleTitleClick(click) {
    if (!click) return false;
    // Track cards.
    for (let i = 0; i < 2; i += 1) {
      const x = 1280 / 2 - 420 + i * 440;
      if (click.x >= x && click.x <= x + 400 && click.y >= 280 && click.y <= 376) {
        selection.track = i;
        return true;
      }
    }
    // Car cards.
    for (let i = 0; i < 3; i += 1) {
      const x = 1280 / 2 - 330 + i * 230;
      if (click.x >= x && click.x <= x + 210 && click.y >= 400 && click.y <= 496) {
        selection.car = i;
        return true;
      }
    }
    // START RACE button.
    if (click.x >= 1280 / 2 - 110 && click.x <= 1280 / 2 + 110 && click.y >= 560 && click.y <= 616) {
      startRace();
      return true;
    }
    return false;
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      audio.muted = !audio.muted;
      announce(audio.muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (click) handleTitleClick(click);
      if (actions & ACTION_CONFIRM) startRace();
    } else if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        race.screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_RACE;
        race.screen = SCREEN_RACE;
        announce('Racing.');
      }
    } else if (screen === SCREEN_RESULTS) {
      if (actions & (ACTION_CONFIRM | ACTION_RESTART)) {
        screen = SCREEN_TITLE;
        race = createRace(selection.track, selection.car, seed);
        race.decorRandom = createRandom(seed * 7 + 13);
        race.screen = SCREEN_TITLE;
        announce('Aurora Ridge Grand Prix. Choose a track and a car.');
      }
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN)) startRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      const random = race.random ?? (race.random = createRandom(race.seed + 5));
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        const before = screen;
        if (screen === SCREEN_COUNTDOWN) {
          const whole = Math.ceil(race.countdown);
          if (whole !== lastBeep && whole > 0) {
            lastBeep = whole;
            beep(audio, false);
          }
          stepRace(race, { throttle: 0, brake: 0, steer: 0, drift: false }, random, STEP);
          if (screen === SCREEN_COUNTDOWN && race.screen === SCREEN_RACE) {
            screen = SCREEN_RACE;
            beep(audio, true);
            announce('Go!');
          }
        } else {
          const events = stepRace(race, input.drive(), random, STEP);
          if (events.fanfare) {
            fanfare(audio);
            if (race.bestLap && (!best || race.bestLap < best)) {
              best = race.bestLap;
              saveBest(best);
            }
            announce(`Finished ${race.results.find((r) => r.name === 'You').position === 1 ? 'first' : 'the race'}.`);
          }
        }
        if (before !== screen) break;
        accumulator -= STEP;
      }
      if (screen === SCREEN_COUNTDOWN && race.screen === SCREEN_RACE) screen = SCREEN_RACE;
    } else {
      accumulator = 0;
    }
    updateAudio(audio, race.racers[0].speed, race.racers[0].car.topSpeed, race.racers[0].drifting, screen === SCREEN_RACE);
    renderer.draw(race, screen, best, selection);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      race.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Aurora Ridge Grand Prix. Choose a track and a car, then press Enter.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
