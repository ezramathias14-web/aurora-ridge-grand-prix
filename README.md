# Aurora Ridge Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down 2D racing game built for make.fun's "Make the best racing game"
bounty, $100 in USDC. Three laps against three rivals on two original
circuits, with drifting, skid marks, a countdown start and a results table.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no
network requests — the game is plain static files under `game/`.

## How to play

- **Arrow keys / WASD** — drive (up accelerates, down brakes/reverses)
- **Space** — handbrake drift
- **P** — pause, **M** — mute, **R** — restart, **Enter** — confirm
- **Mouse** — pick a track and a car on the title screen

Pick one of two tracks (Ridge Loop, Harbor Sprint) and one of three cars
(Ember GT, Comet S, Gecko R), each with different top speed, acceleration
and grip. Beat Mara, Juno and Pip over 3 laps. The finish line only counts
after you pass every gate, so there is no shortcut through the infield.

## Screenshots

`?shot=start|play|end&seed=N` stages a deterministic scene of a real race
for a screenshot, the same way the starter kit does.
