const test = require("node:test");
const assert = require("node:assert/strict");
const { sample, lines, step, k } = require("../physics");
const origin = { x: 0, y: 0, z: 0, q: 1 };
const dipole = [
  { ...origin, x: -1, q: 4 },
  { ...origin, x: 1, q: -4 },
];
function near(a, b, tol = 1e-8) {
  assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
}
test("µC and meters give SI potential and inverse square field", () => {
  const { v, ex, ey, ez } = sample([origin], 0, 0, 2);
  near(v, 4493.77589615);
  near(ex, 0);
  near(ey, 0);
  near(ez, 2246.887948075);
});
test("dipole midpoint has zero voltage and nonzero field", () => {
  const { ex, v } = sample(dipole, 0, 0);
  near(ex, 8 * k);
  near(v, 0);
});
test("singularities are explicit and zero charges are inert", () => {
  assert.ok(Number.isNaN(sample([origin], 0, 0).v));
  near(sample([{ ...origin, q: 0 }], 0, 0).v, 0);
});
test("field is the negative gradient of potential", () => {
  const p = [0.5, -0.75, 1],
    s = sample(dipole, ...p);
  for (const [i, val] of [s.ex, s.ey, s.ez].entries()) {
    const voltage = (dx) =>
      sample(dipole, ...p.map((v, j) => (j === i ? v + dx : v))).v;
    near(val, (voltage(-1e-5) - voltage(1e-5)) / 2e-5, 1e-4);
  }
});
test("both dipole axial rays point toward the negative charge side of their segment", () => {
  const paths = lines(dipole, 5, false, 20);
  for (const sign of [1, -1]) {
    const ray = paths.find((path) =>
      path.some(([x, y]) => sign * x > 19 && Math.abs(y) < 1e-6),
    );
    assert.ok(ray);
    assert.ok(ray[0][0] > ray.at(-1)[0]);
  }
});
test("paths follow decreasing voltage in both views", () => {
  for (const space of [false, true]) {
    const paths = lines(dipole, 4, space, 20);
    assert.equal(
      paths.flat().some((p) => p[2] !== 0),
      space,
    );
    for (const path of paths) {
      let last = Infinity;
      for (const p of path) {
        const { v } = sample(dipole, ...p);
        assert.ok(v < last);
        last = v;
      }
    }
  }
});
test("test particle conserves energy away from sources and stops near a source", () => {
  const p = { pos: [1, 0, 0], vel: [0, 0, 0] };
  for (let i = 0; i < 500; i++) assert.ok(step(p, [origin], 0.001));
  near(0.5 * p.vel[0] ** 2 + (0.001 * k) / p.pos[0], 0.001 * k, 0.00005);
  p.pos = [0.08, 0, 0];
  assert.equal(step(p, [origin], 0.001), false);
});
