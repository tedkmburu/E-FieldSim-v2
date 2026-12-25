const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const renderer = readFileSync(require.resolve("../render.js"), "utf8");
function scene() {
  const env = vm.createContext({
    camera: { s: 100, cx: 300, cy: 250, cos: 1, sin: 0, tilt: 0.6, lift: 0.8 },
    plane: -1.5,
    space: true,
    clamp: (x, a, b) => Math.min(b, Math.max(a, x)),
  });
  vm.runInContext(renderer + "\nspheres=[{x:300,y:250,depth:0,r:20}]", env);
  return env;
}
test("points can project onto the same pixel on opposite sides of a charge", () => {
  const { project, viewDepth, occluded } = scene();
  for (const sign of [1, -1]) {
    const p = [0, -0.8 * sign, 0.6 * sign];
    assert.deepEqual([...project(...p)], [300, 250]);
    assert.equal(occluded(...project(...p), viewDepth(...p)), sign < 0);
  }
});
test("only the part behind the visible sphere is clipped", () => {
  const { visibleParts } = scene();
  const segments = [];
  const draw = (a, b) => segments.push([a[0], b[0]]);
  visibleParts([260, 250], [340, 250], -1, -1, draw);
  assert.deepEqual(segments, [
    [260, 280],
    [320, 340],
  ]);
  segments.length = 0;
  visibleParts([260, 250], [340, 250], 1, 1, draw);
  assert.deepEqual(segments, [[260, 340]]);
});
test("grid positions round trip through the tilted camera", () => {
  const { project, unproject } = scene();
  const p = unproject(...project(1, 2, -1.5));
  assert.equal(p[2], -1.5);
  assert.ok(Math.hypot(p[0] - 1, p[1] - 2) < 1e-10);
});

test("volume stays centered and fully visible after pan, orbit and zoom", () => {
  const env = scene();
  env.charges = [
    { x: 1, y: -2, z: 1 },
    { x: 2, y: 1, z: -0.5 },
  ];
  for (const [w, h] of [
    [1054, 850],
    [390, 844],
  ]) {
    env.w = w;
    env.h = h;
    for (const [angle, tilt] of [
      [-0.38, 0.92],
      [0, 0],
      [Math.PI / 2, 1.48],
    ]) {
      let spacing;
      for (const zoom of [0.15, 1, 5]) {
        const s = Math.min(w / 7, h / 5.5) * zoom;
        env.camera = {
          cx: w * 0.28,
          cy: h * 0.73,
          s,
          cos: Math.cos(angle),
          sin: Math.sin(angle),
          tilt: Math.cos(tilt),
          lift: Math.sin(tilt),
        };
        const points = [...env.volumePoints()];
        assert.equal(points.length, 441);
        const delta = points[1][2] - points[0][2];
        if (spacing) assert.ok(Math.abs(delta * zoom - spacing) < 1e-9);
        spacing = delta * zoom;
        let sumX = 0,
          sumY = 0;
        for (const point of points) {
          const [x, y] = env.project(...point);
          assert.ok(x > 0 && x < w && y > 0 && y < h);
          sumX += x;
          sumY += y;
        }
        assert.ok(Math.abs(sumX / 441 - w / 2) < 1e-8);
        assert.ok(Math.abs(sumY / 441 - h / 2) < 1e-8);
      }
    }
  }
});
test("3D vector lattice resamples all axes with zoom", () => {
  const env = scene();
  env.charges = [];
  env.w = 600;
  env.h = 500;
  const pointsAt = (s) => {
    env.camera.s = s;
    return [...env.vectorPoints()].map((p) =>
      p.map((v) => Math.round(v * s)).join(","),
    );
  };
  const initial = pointsAt(100);
  assert.ok(initial.length > 100);
  assert.deepEqual(pointsAt(500), initial);
  assert.deepEqual(pointsAt(15), initial);
});

test("contour slices follow sources and ignore the grid and neutral charges", () => {
  const { contourHeights } = scene();
  const pair = [
    { q: 1, z: 0 },
    { q: -1, z: 0 },
    { q: 0, z: 2 },
  ];
  assert.deepEqual([...contourHeights(pair)], [0]);
  pair[1].z = 0.5;
  assert.deepEqual([...contourHeights(pair)], [0, 0.5]);
  pair.push({ q: 2, z: 1 }, { q: 1, z: -0.5 });
  assert.deepEqual([...contourHeights(pair, pair[3])], [1]);
  assert.deepEqual([...contourHeights(pair)], [0]);
});
test("a pinned contour is traced at the probe height even below both charges", () => {
  const env = scene();
  env.charges = [
    { q: 1, z: 0 },
    { q: -1, z: 0 },
  ];
  env.selected = null;
  env.Physics = { sample: () => ({ v: 0 }) };
  env.pin = [0, 0, env.plane];
  const calls = [];
  env.potentialLayer = (_, z, count, targetOnly = false) =>
    calls.push({ z, count, targetOnly });
  env.drawContours({});
  assert.deepEqual(calls, [
    { z: 0, count: 2, targetOnly: false },
    { z: -1.5, count: 2, targetOnly: true },
  ]);
});

test("long field vectors stand out and short ones taper and fade", () => {
  const { vectorStyle } = scene();
  for (const max of [30, 34]) {
    const small = vectorStyle(max / 2, max);
    const large = vectorStyle(max, max);
    assert.ok(small.width < 0.6 && small.opacity < 0.1);
    assert.ok(large.width > 3 && large.opacity === 1);
    assert.ok(large.head > small.head);
  }
});

test("turning a vector end-on keeps its full strength and distinguishes direction", () => {
  const env = scene();
  const field = { ex: 0, ey: 0, ez: 40000, v: 123 };
  env.camera.tilt = 0;
  env.camera.lift = 1;
  const side = env.vectorGlyph(0, 0, 0, field);
  env.camera.tilt = 1;
  env.camera.lift = 0;
  const toward = env.vectorGlyph(0, 0, 0, field);
  const away = env.vectorGlyph(0, 0, 0, { ...field, ez: -field.ez });
  assert.ok(side.visible > 20 && !side.axial);
  assert.equal(toward.visible, 0);
  assert.ok(toward.axial && toward.end > toward.depth);
  assert.ok(away.axial && away.end < away.depth);
  assert.deepEqual(side.style, toward.style);
  assert.deepEqual(side.style, away.style);
});

test("orbit keeps the same 3D samples, including both ends of a dipole", () => {
  const env = scene();
  env.w = 600;
  env.h = 500;
  env.charges = [
    { x: -1.5, y: 0, z: 0, q: 4 },
    { x: 1.5, y: 0, z: 0, q: -4 },
  ];
  env.Physics = require("../physics");
  const points = [...env.vectorPoints()];
  for (const [yaw, tilt] of [
    [0, 0],
    [-0.38, 0.92],
    [-Math.PI / 2, 1.48],
    [Math.PI, 1.48],
  ]) {
    Object.assign(env.camera, {
      cos: Math.cos(yaw),
      sin: Math.sin(yaw),
      tilt: Math.cos(tilt),
      lift: Math.sin(tilt),
    });
    assert.deepEqual([...env.vectorPoints()], points);
    const arrows = [...env.visibleVectors()].filter(
      (g) => g.style.opacity > 0.5,
    );
    assert.ok(arrows.some((g) => g.v > 0));
    assert.ok(arrows.some((g) => g.v < 0));
  }
});
