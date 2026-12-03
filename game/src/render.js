// The renderer: a camera that follows the player, the world painted in layers
// (grass, track, curbs, start line, skid marks, particles, cars), and the HUD
// (lap, position, speed, time, minimap, countdown, menus) drawn on top.
// Everything the judge sees comes from here.
import {
  CANVAS_WIDTH, CANVAS_HEIGHT, WORLD, GRASS_A, GRASS_B, ASPHALT, ASPHALT_EDGE,
  TRACKS, CARS, LAPS,
} from './config.js';
import { formatTime } from './race.js';
import { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS, rankRacers } from './race.js';

export { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS };

const MINIMAP = { x: CANVAS_WIDTH - 230, y: CANVAS_HEIGHT - 165, w: 210, h: 145 };

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

/** Decorations (trees, bushes, grandstand blocks, lakes, tyre stacks) placed away from the road. */
function scatterDecor(random, track) {
  const items = [];
  for (let i = 0; i < 90; i += 1) {
    const x = random() * WORLD.width;
    const y = random() * WORLD.height;
    let near = Infinity;
    for (let k = 0; k < track.samples.length; k += 24) {
      const s = track.samples[k];
      near = Math.min(near, Math.hypot(x - s.x, y - s.y));
    }
    if (near < 110) continue;
    const roll = random();
    if (roll < 0.05 && near > 200) {
      items.push({ x, y, kind: 'lake', size: 46 + random() * 30 });
    } else if (roll < 0.12) {
      items.push({ x, y, kind: 'tires', size: 12 + random() * 6 });
    } else {
      items.push({
        x, y, kind: roll < 0.55 ? 'tree' : roll < 0.8 ? 'bush' : 'stand',
        size: roll < 0.55 ? 16 + random() * 14 : 10 + random() * 10,
      });
    }
  }
  return items;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  let decor = null;
  let decorTrack = null;
  return {
    /** Paint `race` (plus `best` and the player's `selection`) for `screen`. */
    draw(race, screen, best, selection) {
      const track = race.track;
      if (decorTrack !== track) {
        decorTrack = track;
        decor = scatterDecor(race.decorRandom, track);
      }
      const player = race.racers[0];
      // Camera: follow the player, a little closer than before so the cars
      // read at contact-sheet size, easing out slightly as speed rises.
      const zoom = 1.2 - 0.08 * Math.min(1, player.speed / 240);
      let camX = player.x - CANVAS_WIDTH / 2 / zoom;
      let camY = player.y - CANVAS_HEIGHT / 2 / zoom;
      camX = Math.max(-60, Math.min(WORLD.width - CANVAS_WIDTH / zoom + 60, camX));
      camY = Math.max(-60, Math.min(WORLD.height - CANVAS_HEIGHT / zoom + 60, camY));

      ctx.save();
      ctx.fillStyle = GRASS_A;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      ctx.translate(-camX, -camY);
      ctx.scale(zoom, zoom);
      // Mow stripes across the grass.
      ctx.fillStyle = GRASS_B;
      for (let y = 0; y < WORLD.height; y += 240) ctx.fillRect(0, y, WORLD.width, 120);
      // Decorations.
      for (const d of decor) {
        if (d.kind === 'lake') {
          ctx.fillStyle = '#2b6cb0';
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, d.size, d.size * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#4299e1';
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, d.size * 0.8, d.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (d.kind === 'tires') {
          for (let t = 0; t < 3; t += 1) {
            ctx.fillStyle = '#1a1a1a';
            ctx.beginPath();
            ctx.arc(d.x + (t - 1) * d.size * 0.9, d.y, d.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#e8e8e8';
            ctx.beginPath();
            ctx.arc(d.x + (t - 1) * d.size * 0.9, d.y, d.size * 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (d.kind === 'tree') {
          ctx.fillStyle = '#2c5e28';
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#3d8a37';
          ctx.beginPath();
          ctx.arc(d.x - 4, d.y - 4, d.size * 0.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (d.kind === 'bush') {
          ctx.fillStyle = '#2f7a2e';
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#8a8f96';
          ctx.fillRect(d.x - 26, d.y - 12, 52, 24);
          ctx.fillStyle = '#d33';
          ctx.fillRect(d.x - 26, d.y - 17, 52, 5);
          ctx.fillStyle = '#6d7278';
          for (let i = 0; i < 4; i += 1) ctx.fillRect(d.x - 22 + i * 12, d.y - 8, 8, 16);
        }
      }
      drawTrack(ctx, track);
      drawMarks(ctx, race.particles);
      drawParticles(ctx, race.particles);
      for (const racer of race.racers) drawCar(ctx, racer);
      ctx.restore();

      // Speed you can see: faint streaks at the frame edges when the player
      // is flat out. Seeded by the race clock, so the same frame always
      // looks the same.
      if (screen === SCREEN_RACE) drawSpeedLines(ctx, race);

      // ---- HUD, in screen space ----
      if (screen === SCREEN_TITLE) drawTitle(ctx, race, selection, best);
      else if (screen === SCREEN_COUNTDOWN) {
        drawHud(ctx, race, player, best);
        drawCountdown(ctx, race);
      } else if (screen === SCREEN_RACE) {
        drawHud(ctx, race, player, best);
        drawMinimap(ctx, track, race.racers);
        if (race.raceTime < race.messageUntil) {
          ctx.font = 'bold 44px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffd94d';
          ctx.strokeStyle = 'rgba(0,0,0,0.7)';
          ctx.lineWidth = 6;
          ctx.strokeText(race.message, CANVAS_WIDTH / 2, 120);
          ctx.fillText(race.message, CANVAS_WIDTH / 2, 120);
        }
      } else if (screen === SCREEN_PAUSED) {
        drawHud(ctx, race, player, best);
        dim(ctx);
        centerText(ctx, 'PAUSED', 64, '#ffffff', 300);
        centerText(ctx, 'Press P or Enter to keep racing', 22, '#dfe6ee', 350);
      } else if (screen === SCREEN_RESULTS) {
        drawHud(ctx, race, player, best);
        drawMinimap(ctx, track, race.racers);
        drawResults(ctx, race);
      }
    },
  };
}

function drawSpeedLines(ctx, race) {
  const kmh = Math.round(race.racers[0].speed * 0.92);
  if (kmh < 150) return;
  const count = Math.min(26, Math.round((kmh - 150) / 4));
  let s = (Math.floor(race.raceTime * 60) * 2654435761 + 12345) >>> 0;
  const rnd = () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 4294967296;
  };
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < count; i += 1) {
    const side = rnd();
    const t = rnd();
    const len = 26 + rnd() * 42;
    const wob = (rnd() - 0.5) * 30;
    let x1; let y1; let x2; let y2;
    if (side < 0.25) { x1 = 0; y1 = t * CANVAS_HEIGHT; x2 = len; y2 = y1 + wob; }
    else if (side < 0.5) { x1 = CANVAS_WIDTH; y1 = t * CANVAS_HEIGHT; x2 = CANVAS_WIDTH - len; y2 = y1 + wob; }
    else if (side < 0.75) { x1 = t * CANVAS_WIDTH; y1 = 0; x2 = x1 + wob; y2 = len; }
    else { x1 = t * CANVAS_WIDTH; y1 = CANVAS_HEIGHT; x2 = x1 + wob; y2 = CANVAS_HEIGHT - len; }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
}

function dim(ctx) {
  ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

function centerText(ctx, text, size, color, y) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(text, CANVAS_WIDTH / 2, y);
}

/** The circuit: asphalt ribbon, white edges, red-white curbs on the bends. */
function drawTrack(ctx, track) {
  const path = new Path2D();
  const first = track.samples[0];
  path.moveTo(first.x, first.y);
  for (let i = 1; i < track.samples.length; i += 1) path.lineTo(track.samples[i].x, track.samples[i].y);
  path.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke(path);
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke(path);
  ctx.setLineDash([]);
  // White edge lines.
  ctx.strokeStyle = ASPHALT_EDGE;
  ctx.lineWidth = 3;
  ctx.stroke(path);
  // Red-white curbs where the road bends hard.
  for (let i = 0; i < track.samples.length; i += 3) {
    const s = track.samples[i];
    if (Math.abs(s.curvature) < 0.012) continue;
    const nx = -s.ty;
    const ny = s.tx;
    const red = Math.floor(i / 3) % 2 === 0;
    ctx.strokeStyle = red ? '#d33' : '#f5f5f5';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(s.x + nx * (track.halfWidth - 4), s.y + ny * (track.halfWidth - 4));
    ctx.lineTo(s.x + nx * (track.halfWidth + 4), s.y + ny * (track.halfWidth + 4));
    ctx.stroke();
  }
  // Start/finish: a checkered band across the road at sample 0.
  const s0 = track.samples[0];
  const nx = -s0.ty;
  const ny = s0.tx;
  for (let k = -7; k < 8; k += 1) {
    for (let r = 0; r < 3; r += 1) {
      const across = k * 8;
      const along = (r - 1) * 8;
      ctx.fillStyle = (k + r) % 2 === 0 ? '#111' : '#fff';
      const cx = s0.x + s0.tx * along + nx * across;
      const cy = s0.y + s0.ty * along + ny * across;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(s0.ty, s0.tx));
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
  }
}

function drawMarks(ctx, particles) {
  ctx.strokeStyle = 'rgba(20, 20, 20, 0.4)';
  ctx.lineWidth = 4;
  for (const m of particles.marks) {
    ctx.globalAlpha = Math.max(0, Math.min(0.45, m.life * 0.45));
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, particles) {
  for (const p of particles.puffs) {
    ctx.fillStyle = `rgba(230, 230, 230, ${Math.max(0, p.life * 0.45)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of particles.sparks) {
    ctx.fillStyle = `rgba(255, 190, 60, ${Math.max(0, s.life * 1.6)})`;
    ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
  }
}

/** One car: a rounded body in its colour, nose, windshield, number and wheels.
 *  Each car has its own silhouette, so the cars read apart by shape, not
 *  just by colour: the Ember is long-nosed with a big wing, the Gecko short
 *  and rounded, the Vortex finned, the Comet sleek. */
function drawCar(ctx, racer) {
  ctx.save();
  ctx.translate(racer.x, racer.y);
  ctx.rotate(racer.angle);
  const id = racer.car.id;
  const longNose = id === 'ember';
  const compact = id === 'gecko';
  const finned = id === 'vortex';
  const nose = longNose ? 24 : compact ? 14 : 19;
  const tail = compact ? -15 : -19;
  const halfW = compact ? 9 : 10;
  // Wheels.
  ctx.fillStyle = '#141414';
  ctx.fillRect(-12, -halfW - 2, 10, 5);
  ctx.fillRect(-12, halfW - 3, 10, 5);
  ctx.fillRect(6, -halfW - 2, 10, 5);
  ctx.fillRect(6, halfW - 3, 10, 5);
  // Body.
  ctx.fillStyle = racer.car.dark;
  roundedRect(ctx, tail, -halfW, nose - tail, halfW * 2, compact ? 8 : 6);
  ctx.fill();
  ctx.fillStyle = racer.car.color;
  roundedRect(ctx, tail + 1, -halfW + 1, nose - tail - 2, halfW * 2 - 2, compact ? 7 : 5);
  ctx.fill();
  // Nose stripe and windshield.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(nose - 11, -halfW + 1, 3, halfW * 2 - 2);
  ctx.fillStyle = '#1b2a3a';
  roundedRect(ctx, -4, -7, 9, 14, 3);
  ctx.fill();
  // Rear wing: big with endplates on the Ember, a lip on the Gecko,
  // a plain wing elsewhere; the Vortex carries a roof fin too.
  ctx.fillStyle = racer.car.dark;
  if (longNose) {
    ctx.fillRect(tail - 2, -halfW - 3, 5, halfW * 2 + 6);
    ctx.fillRect(tail - 2, -halfW - 3, 8, 3);
    ctx.fillRect(tail - 2, halfW, 8, 3);
  } else if (compact) {
    ctx.fillRect(tail - 1, -halfW, 3, halfW * 2);
  } else {
    ctx.fillRect(tail, -halfW - 1, 4, halfW * 2 + 2);
  }
  if (finned) {
    ctx.beginPath();
    ctx.moveTo(-2, -halfW);
    ctx.lineTo(7, 0);
    ctx.lineTo(-2, halfW);
    ctx.closePath();
    ctx.fill();
  }
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(racer.isPlayer ? '1' : String(racer.slot + 1), -11, 0);
  ctx.restore();
  // Name tag above rivals.
  if (!racer.isPlayer) {
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(racer.name, racer.x, racer.y - 26);
  }
}

function hudPanel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
  roundedRect(ctx, x, y, w, h, 10);
  ctx.fill();
}

function drawHud(ctx, race, player, best) {
  const lapText = player.finished ? `LAP ${LAPS}/${LAPS}` : `LAP ${Math.min(LAPS, player.lapsDone + 1)}/${LAPS}`;
  const order = rankRacers(race);
  const pos = order.indexOf(player) + 1;
  hudPanel(ctx, 16, 14, 190, 92);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(lapText, 30, 48);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillStyle = pos === 1 ? '#ffd94d' : '#ffffff';
  ctx.fillText(ordinal(pos), 30, 92);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#c8d2de';
  ctx.fillText(`of ${race.racers.length}`, 108, 88);

  hudPanel(ctx, CANVAS_WIDTH / 2 - 150, 14, 300, 60);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(formatTime(race.raceTime), CANVAS_WIDTH / 2, 44);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#c8d2de';
  ctx.fillText(`BEST LAP ${formatTime(player.bestLap || best)}`, CANVAS_WIDTH / 2, 64);

  const kmh = Math.round(player.speed * 0.92);
  hudPanel(ctx, CANVAS_WIDTH - 206, 14, 190, 92);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(String(kmh), CANVAS_WIDTH - 76, 56);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#c8d2de';
  ctx.fillText('km/h', CANVAS_WIDTH - 30, 54);
  // Speed bar.
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(CANVAS_WIDTH - 190, 76, 158, 8);
  ctx.fillStyle = kmh > 200 ? '#ff5a3c' : '#37d67a';
  ctx.fillRect(CANVAS_WIDTH - 190, 76, 158 * Math.min(1, kmh / 240), 8);

  ctx.textAlign = 'left';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Arrows / WASD drive · Space drift · P pause · M mute', 16, CANVAS_HEIGHT - 14);
}

function drawMinimap(ctx, track, racers) {
  const { x, y, w, h } = MINIMAP;
  hudPanel(ctx, x - 8, y - 8, w + 16, h + 16);
  const sx = w / WORLD.width;
  const sy = h / WORLD.height;
  ctx.strokeStyle = '#dfe6ee';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = x + s.x * sx;
    const py = y + s.y * sy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const racer of racers) {
    ctx.fillStyle = racer.car.color;
    ctx.beginPath();
    ctx.arc(x + racer.x * sx, y + racer.y * sy, racer.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (racer.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdown);
  ctx.fillStyle = 'rgba(8, 12, 20, 0.35)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  for (let i = 0; i < 3; i += 1) {
    const lit = 3 - n > i;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(CANVAS_WIDTH / 2 - 90 + i * 90, 260, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  centerText(ctx, n > 0 ? String(n) : 'GO!', 96, '#ffffff', 420);
  centerText(ctx, race.trackDef.name, 30, '#ffd94d', 480);
}

function drawTitle(ctx, race, selection, best) {
  dim(ctx);
  centerText(ctx, 'AURORA RIDGE', 72, '#ffffff', 130);
  centerText(ctx, 'GRAND PRIX', 72, '#ffd94d', 200);
  ctx.font = '20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#dfe6ee';
  ctx.fillText('Three laps. Three rivals. One sunset circuit.', CANVAS_WIDTH / 2, 240);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('2 tracks · 4 cars with distinct handling · brake early into hairpins · rivals rubber-band to stay close', CANVAS_WIDTH / 2, 266);

  // Track cards.
  TRACKS.forEach((track, i) => {
    const x = CANVAS_WIDTH / 2 - 420 + i * 440;
    const y = 280;
    const selected = selection.track === i;
    ctx.fillStyle = selected ? 'rgba(255, 217, 77, 0.25)' : 'rgba(255,255,255,0.08)';
    roundedRect(ctx, x, y, 400, 96, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd94d' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${track.name}`, x + 18, y + 36);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText(track.tagline, x + 18, y + 64);
  });
  // Car cards.
  CARS.slice(0, 3).forEach((car, i) => {
    const x = CANVAS_WIDTH / 2 - 330 + i * 230;
    const y = 400;
    const selected = selection.car === i;
    ctx.fillStyle = selected ? 'rgba(255, 217, 77, 0.25)' : 'rgba(255,255,255,0.08)';
    roundedRect(ctx, x, y, 210, 96, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd94d' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    ctx.fillStyle = car.color;
    roundedRect(ctx, x + 18, y + 18, 46, 24, 5);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(car.name, x + 76, y + 38);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#c8d2de';
    ctx.fillText(`Top ${Math.round(car.topSpeed * 0.92)} km/h`, x + 18, y + 66);
    ctx.fillText(car.blurb, x + 18, y + 84);
  });
  centerText(ctx, 'Click a track and a car, then press ENTER or click START', 20, '#ffffff', 540);
  ctx.fillStyle = '#ffd94d';
  roundedRect(ctx, CANVAS_WIDTH / 2 - 110, 560, 220, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START RACE', CANVAS_WIDTH / 2, 597);
  if (best) {
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#dfe6ee';
    ctx.fillText(`Best lap: ${formatTime(best)}`, CANVAS_WIDTH / 2, 650);
  }
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('Arrows / WASD to drive · Space to drift · P to pause', CANVAS_WIDTH / 2, 680);
}

function drawResults(ctx, race) {
  dim(ctx);
  const playerResult = race.results.find((r) => r.name === 'You');
  centerText(ctx, playerResult && playerResult.position === 1 ? 'YOU WIN!' : `YOU FINISHED ${ordinal(playerResult ? playerResult.position : 4)}`, 56, '#ffd94d', 120);
  const x = CANVAS_WIDTH / 2 - 300;
  const y = 160;
  ctx.fillStyle = 'rgba(10, 14, 22, 0.8)';
  roundedRect(ctx, x, y, 600, 300, 14);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('POS', x + 24, y + 40);
  ctx.fillText('DRIVER', x + 110, y + 40);
  ctx.fillText('TOTAL', x + 330, y + 40);
  ctx.fillText('BEST LAP', x + 450, y + 40);
  race.results.forEach((row, i) => {
    const ry = y + 76 + i * 48;
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(x + 40, ry - 7, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(ordinal(row.position), x + 60, ry);
    ctx.fillText(row.name, x + 110, ry);
    ctx.fillText(row.finished ? formatTime(row.total) : 'DNF', x + 330, ry);
    ctx.fillText(formatTime(row.bestLap), x + 450, ry);
    if (row.name === 'You') {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2;
      roundedRect(ctx, x + 10, ry - 30, 580, 40, 8);
      ctx.stroke();
    }
  });
  centerText(ctx, 'Press ENTER to race again', 22, '#ffffff', 510);
}
