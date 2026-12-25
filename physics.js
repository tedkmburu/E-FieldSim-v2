// Coordinates in m, source strengths in µC. Potential is zero at infinity.
const Physics = (() => {
  const k = 8987.5517923;
  function sample(sources, x, y, z = 0) {
    let ex = 0,
      ey = 0,
      ez = 0,
      v = 0,
      nearest = Infinity;
    for (const c of sources) {
      if (!c.q) continue;
      const a = x - c.x,
        b = y - c.y,
        d = z - c.z,
        r2 = a * a + b * b + d * d;
      if (!r2) return { ex: NaN, ey: NaN, ez: NaN, v: NaN, nearest: 0 };
      const r = Math.sqrt(r2),
        potential = (k * c.q) / r,
        f = potential / r2;
      nearest = Math.min(nearest, r);
      v += potential;
      ex += a * f;
      ey += b * f;
      ez += d * f;
    }
    return { ex, ey, ez, v, nearest };
  }

  // Integrate the unit tangent with midpoint stepping. Short steps resolve
  // curvature close to charges. In a plane only the in-plane field is traced.
  function trace(sources, start, sign, space, bound) {
    const path = [start];
    let [x, y, z] = start;
    for (let i = 0; i < 1200; i++) {
      const a = sample(sources, x, y, z);
      if (a.nearest < 0.022) break;
      const h = sign * Math.min(0.055 + a.nearest * 0.025, a.nearest * 0.22);
      const n = Math.hypot(a.ex, a.ey, space ? a.ez : 0);
      if (!(n > 1e-9)) break;
      const mid = sample(
        sources,
        x + (h * a.ex) / (2 * n),
        y + (h * a.ey) / (2 * n),
        space ? z + (h * a.ez) / (2 * n) : 0,
      );
      const m = Math.hypot(mid.ex, mid.ey, space ? mid.ez : 0);
      if (
        !(m > 1e-9) ||
        mid.ex * a.ex + mid.ey * a.ey + (space ? mid.ez * a.ez : 0) <= 0
      )
        break;
      x += (h * mid.ex) / m;
      y += (h * mid.ey) / m;
      if (space) z += (h * mid.ez) / m;
      path.push([x, y, z]);
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > bound) break;
    }
    return path;
  }
  function lines(sources, density, space, bound) {
    const paths = [];
    const pair =
      !space &&
      sources.length === 2 &&
      sources.every((c) => !c.z) &&
      sources[0].q === -sources[1].q;
    const positive = pair && sources.find((c) => c.q > 0),
      negative = pair && sources.find((c) => c.q < 0);
    const axis = positive
      ? Math.atan2(positive.y - negative.y, positive.x - negative.x)
      : 0;
    const net = sources.reduce((sum, c) => sum + c.q, 0);
    const sign = net < 0 ? -1 : 1;
    // Limit total work on dense scenes while retaining relative seed counts.
    const strength = sources.reduce(
      (sum, c) => sum + Math.max(0, c.q * sign),
      0,
    );
    const perUnit = Math.min(density * (space ? 2 : 1), 320 / strength);
    for (const c of sources) {
      if (c.q * sign <= 0) continue;
      const count = Math.max(4, Math.round(Math.abs(c.q) * perUnit));
      for (let j = 0; j < count; j++) {
        const angle = space ? j * 2.39996323 : axis + (j * 2 * Math.PI) / count;
        const u = space ? 1 - (2 * j + 1) / count : 0,
          r =
            Math.sqrt(1 - u * u) *
            (space ? 0.04 : Math.max(0.04, Math.abs(c.z) * 0.2));
        const path = trace(
          sources,
          [
            c.x + r * Math.cos(angle),
            c.y + r * Math.sin(angle),
            space ? c.z + 0.04 * u : 0,
          ],
          sign,
          space,
          bound,
        );
        paths.push(sign > 0 ? path : path.reverse());
        // The two axial rays meet at infinity. Inversion also recovers the
        // other half of any long dipole loop clipped by the tracing volume.
        if (pair && path.at(-1).some((n) => Math.abs(n) > bound)) {
          paths.push(
            path
              .map(([x, y]) => [
                positive.x + negative.x - x,
                positive.y + negative.y - y,
                0,
              ])
              .reverse(),
          );
        }
      }
    }
    return paths;
  }
  // Velocity Verlet, q/m = +1 µC per gram. Absorb close approaches
  // rather than numerically integrating through a point singularity.
  function step(p, sources, dt) {
    const a = sample(sources, ...p.pos);
    if (a.nearest < 0.085) return false;
    const half = dt * 0.0005;
    p.vel[0] += half * a.ex;
    p.vel[1] += half * a.ey;
    p.vel[2] += half * a.ez;
    for (let i = 0; i < 3; i++) p.pos[i] += dt * p.vel[i];
    const b = sample(sources, ...p.pos);
    if (b.nearest < 0.085) return false;
    p.vel[0] += half * b.ex;
    p.vel[1] += half * b.ey;
    p.vel[2] += half * b.ez;
    return true;
  }
  return { sample, lines, step, k };
})();
if (typeof module !== "undefined") module.exports = Physics;
