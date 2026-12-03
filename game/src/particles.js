// Skid marks, tyre smoke and wall sparks: the marks that make speed visible
// without a sound. Marks fade slowly; puffs and sparks live a second at most.
export function createParticles() {
  return { marks: [], puffs: [], sparks: [] };
}

/** A skid mark segment under a drifting car, from its rear wheels. */
export function addSkid(particles, x1, y1, x2, y2) {
  particles.marks.push({ x1, y1, x2, y2, life: 1 });
  if (particles.marks.length > 420) particles.marks.splice(0, particles.marks.length - 420);
}

export function addSmoke(particles, x, y, vx, vy) {
  particles.puffs.push({ x, y, vx, vy, life: 1, size: 5 + Math.random() * 6 });
  if (particles.puffs.length > 160) particles.puffs.shift();
}

export function addSparks(particles, x, y, nx, ny) {
  for (let i = 0; i < 6; i += 1) {
    particles.sparks.push({
      x, y,
      vx: nx * 120 + (Math.random() - 0.5) * 160,
      vy: ny * 120 + (Math.random() - 0.5) * 160,
      life: 0.5 + Math.random() * 0.3,
    });
  }
  if (particles.sparks.length > 120) particles.sparks.splice(0, particles.sparks.length - 120);
}

export function stepParticles(particles, dt) {
  for (const m of particles.marks) m.life -= dt * 0.12;
  particles.marks = particles.marks.filter((m) => m.life > 0);
  for (const p of particles.puffs) {
    p.life -= dt * 1.4;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.size += dt * 14;
  }
  particles.puffs = particles.puffs.filter((p) => p.life > 0);
  for (const s of particles.sparks) {
    s.life -= dt * 2.2;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  particles.sparks = particles.sparks.filter((s) => s.life > 0);
}
