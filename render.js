// Orthographic camera. Z is perpendicular to the measurement plane.
function project(x, y, z = 0) {
  const { cos, sin, tilt, lift, s, cx, cy } = camera;
  return [
    cx + s * (cos * x - sin * y),
    cy - s * ((sin * x + cos * y) * tilt + z * lift),
  ];
}
function unproject(px, py, z = plane) {
  const { cos, sin, tilt, lift, s, cx, cy } = camera;
  const a = (px - cx) / s,
    b = ((cy - py) / s - z * lift) / tilt;
  return [a * cos + b * sin, b * cos - a * sin, z];
}
function segment(ctx, a, b) {
  ctx.moveTo(...a);
  ctx.lineTo(...b);
}
function arrow(ctx, x, y, angle, size) {
  const dx = Math.cos(angle) * size,
    dy = Math.sin(angle) * size;
  ctx.moveTo(x + dx * 0.5, y + dy * 0.5);
  ctx.lineTo(x - dx * 0.55 - dy * 0.44, y - dy * 0.55 + dx * 0.44);
  ctx.lineTo(x - dx * 0.32, y - dy * 0.32);
  ctx.lineTo(x - dx * 0.55 + dy * 0.44, y - dy * 0.55 - dx * 0.44);
  ctx.closePath();
}
function disk(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}
function planeSegment(ctx, a, b, height = plane) {
  if (!space) return segment(ctx, a, b);
  const depth = (p) => viewDepth(...unproject(...p, height));
  visibleParts(a, b, depth(a), depth(b), (start, end) =>
    segment(ctx, start, end),
  );
}
function drawGrid(ctx, bounds) {
  const [left, right, bottom, top] = bounds;
  for (const major of [false, true]) {
    ctx.beginPath();
    for (let i = left * 2; i <= right * 2; i++) {
      if ((i === 0) !== major) continue;
      const n = i / 2;
      planeSegment(ctx, project(n, bottom, plane), project(n, top, plane));
    }
    for (let i = bottom * 2; i <= top * 2; i++) {
      if ((i === 0) !== major) continue;
      planeSegment(
        ctx,
        project(left, i / 2, plane),
        project(right, i / 2, plane),
      );
    }
    ctx.strokeStyle = major ? "#66809b55" : "#607ca52a";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
// Positive depth points toward the viewer, in meters.
function viewDepth(x, y, z) {
  return z * camera.tilt - (x * camera.sin + y * camera.cos) * camera.lift;
}
function sortedCharges() {
  if (!space) return charges;
  const depth = (c) => viewDepth(c.x, c.y, c.z);
  return [...charges].sort((a, b) => depth(a) - depth(b));
}
let spheres = [],
  pulseRuns = [];
function occluded(x, y, depth) {
  for (const c of spheres) {
    const dz = Math.max(0, depth - c.depth) * camera.s;
    if ((x - c.x) ** 2 + (y - c.y) ** 2 + dz * dz < c.r ** 2) return true;
  }
  return false;
}
// Only subdivide segments that overlap a projected sphere. This clips
// against the visible hemisphere, including lines aimed at the viewer.
function visibleParts(a, b, da, db, draw) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const near = spheres.some((c) => {
    if (
      Math.abs(c.x - a[0]) > Math.abs(dx) + c.r ||
      Math.abs(c.y - a[1]) > Math.abs(dy) + c.r
    )
      return false;
    const t = clamp(
      ((c.x - a[0]) * dx + (c.y - a[1]) * dy) / (dx * dx + dy * dy || 1),
      0,
      1,
    );
    return (a[0] + dx * t - c.x) ** 2 + (a[1] + dy * t - c.y) ** 2 < c.r ** 2;
  });
  if (!near) {
    draw(a, b, 0);
    return;
  }
  const count = Math.ceil(Math.hypot(dx, dy, (db - da) * camera.s));
  let start = null;
  for (let i = 0; i <= count; i++) {
    const t = (i + 0.5) / count;
    if (
      i < count &&
      !occluded(a[0] + dx * t, a[1] + dy * t, da + (db - da) * t)
    ) {
      if (start === null) start = i / count;
    } else if (start !== null) {
      draw(
        [a[0] + dx * start, a[1] + dy * start],
        [a[0] + (dx * i) / count, a[1] + (dy * i) / count],
        start,
      );
      start = null;
    }
  }
}
function drawLines(ctx) {
  const layers = Array.from({ length: space ? 9 : 1 }, () => new Path2D());
  const marks = new Path2D();
  for (const path of paths) {
    let prev,
      prevDepth,
      dist = 0,
      nextArrow = space ? 132 : 110,
      run;
    for (const point of path) {
      const p = project(...point),
        depth = space ? viewDepth(...point) : 0;
      if (prev) {
        const dx = p[0] - prev[0],
          dy = p[1] - prev[1],
          len = Math.hypot(dx, dy);
        if (
          Math.max(p[0], prev[0]) >= 0 &&
          Math.min(p[0], prev[0]) <= w &&
          Math.max(p[1], prev[1]) >= 0 &&
          Math.min(p[1], prev[1]) <= h
        ) {
          const layer =
            layers[space ? clamp(Math.round(4 + depth * 1.8), 0, 8) : 0];
          visibleParts(prev, p, prevDepth, depth, (a, b, t) => {
            segment(layer, a, b);
            // Keep phase across offscreen and occluded sections.
            if (!run || run.end !== a) {
              run = { path: new Path2D(), offset: dist + t * len };
              run.path.moveTo(...a);
              pulseRuns.push(run);
            }
            run.path.lineTo(...b);
            run.end = b;
          });
          if (dist + len >= nextArrow) {
            if (
              spheres.every(
                (c) => (c.x - p[0]) ** 2 + (c.y - p[1]) ** 2 > 52 ** 2,
              )
            )
              arrow(marks, ...p, Math.atan2(dy, dx), space ? 8 : 10);
            nextArrow = dist + len + (space ? 132 : 110);
          }
        }
        dist += len;
      }
      prev = p;
      prevDepth = depth;
    }
  }
  ctx.lineCap = "round";
  layers.forEach((layer, i) => {
    ctx.strokeStyle = space
      ? "rgba(84,239,217," + (0.18 + i * 0.077) + ")"
      : "#54e5d2b8";
    ctx.lineWidth = space ? 0.85 + i * 0.12 : 1.5;
    ctx.stroke(layer);
  });
  ctx.fillStyle = "#8bffeb";
  ctx.fill(marks);
}
function drawPulses(ctx, now) {
  ctx.save();
  ctx.lineCap = "round";
  // Short bright leading edge with a longer fading tail.
  for (const [length, color, width] of [
    [24, "#74ffed38", 3.2],
    [13, "#8efff06a", 2.6],
    [5, "#defffad9", 2.3],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash([length, 195 - length]);
    for (const run of pulseRuns) {
      ctx.lineDashOffset = (run.offset - now * 0.079 + length) % 195;
      ctx.stroke(run.path);
    }
  }
  ctx.restore();
}
// Invert the orthographic camera at a viewing depth, independent of the grid.
function atDepth(px, py, d) {
  const { s, cx, cy, cos, sin, tilt, lift } = camera;
  const a = (px - cx) / s,
    b = (cy - py) / s;
  const along = b * tilt - d * lift;
  return [a * cos + along * sin, along * cos - a * sin, b * lift + d * tilt];
}
function focalDepth() {
  return (
    charges.reduce((sum, c) => sum + viewDepth(c.x, c.y, c.z), 0) /
    (charges.length || 1)
  );
}
function* volumePoints() {
  const [x, y, z] = atDepth(w / 2, h / 2, focalDepth());
  // Fit all projected corners of the 9 × 7 × 7 lattice in the viewport.
  const c = Math.abs(camera.cos),
    s = Math.abs(camera.sin);
  const spanX = 8 * c + 6 * s;
  const spanY = (8 * s + 6 * c) * camera.tilt + 6 * camera.lift;
  const spacing = Math.min((w * 0.87) / spanX, (h * 0.76) / spanY) / camera.s;
  for (let i = -4; i <= 4; i++)
    for (let j = -3; j <= 3; j++)
      for (let k = -3; k <= 3; k++)
        yield [x + i * spacing, y + j * spacing, z + k * spacing];
}
function* vectorPoints(bounds) {
  if (!space) {
    const [left, right, bottom, top] = bounds;
    const stride = Math.max(0.5, Math.ceil(92 / camera.s) / 2);
    for (let i = Math.floor(left / stride); i <= right / stride; i++)
      for (let j = Math.floor(bottom / stride); j <= top / stride; j++)
        yield [i * stride, j * stride, 0];
    return;
  }
  // A sphere around the orbit focus covers the viewport diagonal at every
  // angle. Its world-aligned samples stay in place as the camera rotates.
  const center = atDepth(w / 2, h / 2, focalDepth());
  const diagonal = Math.hypot(w, h);
  const stride = Math.max(60, diagonal / 23) / camera.s;
  const radius = diagonal / (2 * camera.s) + stride;
  const ranges = center.map((v) => [
    Math.ceil((v - radius) / stride),
    Math.floor((v + radius) / stride),
  ]);
  for (let i = ranges[0][0]; i <= ranges[0][1]; i++)
    for (let j = ranges[1][0]; j <= ranges[1][1]; j++)
      for (let k = ranges[2][0]; k <= ranges[2][1]; k++) {
        const x = i * stride,
          y = j * stride,
          z = k * stride;
        if (
          (x - center[0]) ** 2 + (y - center[1]) ** 2 + (z - center[2]) ** 2 <=
          radius ** 2
        )
          yield [x, y, z];
      }
}
// Only the shaft foreshortens. Strength cues use the unprojected magnitude.
function vectorStyle(length, maxLength) {
  const fraction = Math.min(1, length / maxLength);
  return {
    width: 0.12 + 3.68 * fraction ** 3.5,
    opacity: fraction ** 4,
    head: Math.min(2 + 8 * fraction ** 2, length * 0.45),
  };
}
function vectorGlyph(x, y, z, field) {
  const { ex, ey, ez, v } = field;
  const n = Math.hypot(ex, ey, space ? ez : 0);
  if (!(n > 1e-7)) return;
  const maxLength = space ? 34 : 30;
  const length = maxLength * Math.sqrt(n / (n + 6500));
  const style = vectorStyle(length, maxLength);
  if (style.opacity < 0.01) return;
  const scale = length / camera.s / n;
  const tip = [x + ex * scale, y + ey * scale, space ? z + ez * scale : 0];
  const p = project(x, y, z),
    b = project(...tip);
  const depth = viewDepth(x, y, z),
    end = viewDepth(...tip);
  const dx = b[0] - p[0],
    dy = b[1] - p[1],
    visible = Math.hypot(dx, dy);
  const axial = space && visible < length * 0.24;
  return { p, b, depth, end, style, n, v, axial, visible };
}

// When several layers project onto the same patch, show the strongest
// visible sample. Spatial bins bound the cost of checking nearby arrows.
function* visibleVectors(bounds) {
  const candidates = [];
  for (const [x, y, z] of vectorPoints(bounds)) {
    const [px, py] = project(x, y, z);
    if (px < 0 || px > w || py < 0 || py > h) continue;
    const glyph = vectorGlyph(x, y, z, Physics.sample(charges, x, y, z));
    if (!glyph) continue;
    if (!space) {
      yield glyph;
      continue;
    }
    if (occluded(px, py, glyph.depth)) continue;
    // A head-on symbol can otherwise completely obscure a charge label.
    if (
      glyph.axial &&
      spheres.some(
        (c) =>
          (c.x - px) ** 2 + (c.y - py) ** 2 < (c.r + glyph.style.head) ** 2,
      )
    )
      continue;
    candidates.push(glyph);
  }
  candidates.sort((a, b) => b.n - a.n || b.depth - a.depth);
  const gap = 40;
  const cols = Math.ceil(w / gap) + 3;
  const bins = new Map();
  outer: for (const glyph of candidates) {
    // Compare shaft centers so opposing arrows can remain visible
    // when their tails project close together.
    const x = (glyph.p[0] + glyph.b[0]) / 2;
    const y = (glyph.p[1] + glyph.b[1]) / 2;
    const key = Math.floor(x / gap) + Math.floor(y / gap) * cols;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const bin = bins.get(key + i + j * cols);
        if (bin?.some(([u, v]) => (x - u) ** 2 + (y - v) ** 2 < gap ** 2))
          continue outer;
      }
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push([x, y]);
    yield glyph;
  }
}
function axialMarker(ctx, [x, y], style, toward) {
  const r = style.head * 0.76;
  ctx.lineWidth = Math.max(0.7, style.width * 0.5);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.stroke();
  if (toward) disk(ctx, x, y, r * 0.33, ctx.fillStyle);
  else {
    const d = r * 0.59;
    ctx.beginPath();
    segment(ctx, [x - d, y - d], [x + d, y + d]);
    segment(ctx, [x + d, y - d], [x - d, y + d]);
    ctx.stroke();
  }
}
function drawVectors(ctx, bounds) {
  ctx.save();
  for (const { p, b, depth, end, style, v, axial, visible } of visibleVectors(
    bounds,
  )) {
    ctx.lineWidth = style.width;
    ctx.globalAlpha = style.opacity;
    const tint = Math.tanh(v / 16000);
    ctx.strokeStyle = ctx.fillStyle = space
      ? `rgb(${Math.round(202 + 53 * tint)}, ${Math.round(220 - 50 * Math.abs(tint))}, ${Math.round(214 - 41 * tint)})`
      : "#b3cfff";
    if (axial) {
      axialMarker(ctx, p, style, end > depth);
      continue;
    }
    ctx.beginPath();
    visibleParts(p, b, depth, end, (a, b) => segment(ctx, a, b));
    ctx.stroke();
    if (!occluded(...b, end)) {
      ctx.beginPath();
      arrow(
        ctx,
        ...b,
        Math.atan2(b[1] - p[1], b[0] - p[0]),
        Math.min(style.head, visible * 0.75),
      );
      ctx.fill();
    }
  }
  ctx.restore();
}
// Orthographic projection preserves distances. Transform sources once, then
// integrate signed voltage along each camera ray, back to front.
function voltageCloud(ctx) {
  const sources = spheres.flatMap((s, i) =>
    charges[i].q ? [{ ...s, kq: Physics.k * charges[i].q }] : [],
  );
  if (!sources.length) return;
  const layers = drag ? 10 : 24;
  const pitch = Math.max(
    drag ? 12 : 6,
    Math.ceil(Math.sqrt((w * h * layers * sources.length) / 2200000)),
  );
  const tile = document.createElement("canvas");
  const cols = (tile.width = Math.ceil(w / pitch)),
    rows = (tile.height = Math.ceil(h / pitch));
  const t = tile.getContext("2d"),
    image = t.createImageData(cols, rows);
  const far = Math.min(...sources.map((c) => c.depth)) - 2.5;
  const near = Math.max(...sources.map((c) => c.depth)) + 2.5;
  const step = (near - far) / layers;
  const distances = new Float64Array(sources.length);
  for (let i = 0; i < cols * rows; i++) {
    const x = ((i % cols) + 0.5) * pitch,
      y = (Math.floor(i / cols) + 0.5) * pitch;
    for (let j = 0; j < sources.length; j++) {
      const c = sources[j];
      distances[j] = ((x - c.x) ** 2 + (y - c.y) ** 2) / camera.s ** 2;
    }
    let warm = 0,
      opacity = 0;
    for (let l = 0; l < layers; l++) {
      const depth = far + (l + 0.5) * step;
      let v = 0;
      for (let j = 0; j < sources.length; j++) {
        const c = sources[j];
        v += c.kq / Math.sqrt(distances[j] + (depth - c.depth) ** 2 + 1e-10);
      }
      const a = ((3.6 / layers) * (v * v)) / (v * v + 23000 ** 2);
      warm = warm * (1 - a) + (v > 0 ? a : 0);
      opacity = opacity * (1 - a) + a;
    }
    const mix = opacity ? warm / opacity : 0;
    image.data[i * 4] = 45 + 210 * mix;
    image.data[i * 4 + 1] = 126 - 52 * mix;
    image.data[i * 4 + 2] = 255 - 160 * mix;
    image.data[i * 4 + 3] = opacity * 170;
  }
  t.putImageData(image, 0, 0);
  ctx.drawImage(tile, 0, 0, cols * pitch, rows * pitch);
}
// Reuse a slice for charges at the same height. Keep large scenes legible
// by following the selection when there are more than three distinct heights.
function contourHeights(sources, selection) {
  const heights = [...new Set(sources.filter((c) => c.q).map((c) => c.z))];
  if (heights.length > 3) return [selection?.q ? selection.z : heights[0]];
  return heights;
}
function drawContours(ctx) {
  const heights = contourHeights(charges, selected);
  const hasTarget = pin && Number.isFinite(Physics.sample(charges, ...pin).v);
  const targetOnly = hasTarget && !heights.includes(plane);
  const count = heights.length + Number(targetOnly);
  for (const z of heights) potentialLayer(ctx, z, count);
  if (targetOnly) potentialLayer(ctx, plane, count, true);
}
// Interpolate voltage crossings in triangles to avoid ambiguous saddle cases.
function potentialLayer(ctx, height = 0, count = 1, targetOnly = false) {
  const map = $("voltage").checked && !space;

  if (!map && !$("contours").checked) return;
  const dx = Math.max(
    drag || axisDrag ? 9 : 4,
    Math.ceil(Math.sqrt((w * h * charges.length * count) / 2000000)),
  );
  const cols = Math.ceil(w / dx) + 1,
    rows = Math.ceil(h / dx) + 1;
  const values = new Float64Array(cols * rows);
  let tile, t, image;
  if (map) {
    tile = document.createElement("canvas");
    tile.width = cols;
    tile.height = rows;
    t = tile.getContext("2d");
    image = t.createImageData(cols, rows);
  }
  for (let i = 0; i < values.length; i++) {
    const [x, y] = unproject(
      (i % cols) * dx,
      Math.floor(i / cols) * dx,
      height,
    );
    let v = 0;
    for (const c of charges) {
      const r = Math.sqrt(
        (x - c.x) ** 2 + (y - c.y) ** 2 + (c.z - height) ** 2,
      );
      v += (Physics.k * c.q) / Math.max(r, 1e-9);
    }
    values[i] = v;
    if (map)
      image.data.set(
        [
          v > 0 ? 255 : 42,
          v > 0 ? 65 : 124,
          v > 0 ? 86 : 255,
          180 * Math.tanh(Math.abs(v) / 25000),
        ],
        4 * i,
      );
  }
  if (map) {
    t.putImageData(image, 0, 0);
    ctx.drawImage(tile, -dx / 2, -dx / 2, cols * dx, rows * dx);
  }
  if (!$("contours").checked) return;
  const target =
    pin && height === pin[2] ? Physics.sample(charges, ...pin).v : NaN;
  const levels = targetOnly
    ? []
    : [
        -100000, -50000, -25000, -10000, -5000, -2000, 0, 2000, 5000, 10000,
        25000, 50000, 100000,
      ];
  if (Number.isFinite(target) && !levels.includes(target)) levels.push(target);
  function triangle(a, b, c, level) {
    let first;
    function edge(i, j) {
      if (values[i] < level === values[j] < level) return;
      const f = (level - values[i]) / (values[j] - values[i]);
      const x = dx * ((i % cols) * (1 - f) + (j % cols) * f),
        y = dx * (Math.floor(i / cols) * (1 - f) + Math.floor(j / cols) * f);
      if (first) planeSegment(ctx, first, [x, y], height);
      else first = [x, y];
    }
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  for (const level of levels) {
    ctx.beginPath();
    for (let j = 0; j < rows - 1; j++)
      for (let i = j * cols; i < (j + 1) * cols - 1; i++) {
        const b = i + cols;
        const side = values[i] < level;
        if (
          values[b] < level === side &&
          values[i + 1] < level === side &&
          values[b + 1] < level === side
        )
          continue;
        triangle(i, i + 1, b, level);
        triangle(i + 1, b, b + 1, level);
      }
    ctx.strokeStyle =
      level === target
        ? "#ffdc87"
        : count > 1 && selected && height !== selected.z
          ? "#c8b0f073"
          : "#d6baffc0";
    ctx.lineWidth = level === target ? 2 : 1.25;
    ctx.stroke();
  }
}
function drawCharge(ctx, c) {
  const [x, y] = project(c.x, c.y, space ? c.z : 0);
  const color = c.q > 0 ? "#ff4759" : c.q < 0 ? "#3686ff" : "#78889a";
  if (space && c.z !== plane && ($("grid").checked || c === selected)) {
    ctx.strokeStyle = "#becbe7";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    segment(ctx, [x, y], project(c.x, c.y, plane));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const r = radius();
  if (c.q) {
    const strength = Math.sqrt(Math.abs(c.q) / 10);
    const boost = $("voltage").checked ? 1.55 : 1;
    const spread = r * (1.55 + 3.6 * strength * boost);
    const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, spread);
    const alpha = (f) =>
      color +
      Math.round(Math.min(255, 255 * f * strength * boost))
        .toString(16)
        .padStart(2, "0");
    glow.addColorStop(0, alpha(0.86));
    glow.addColorStop(0.42, alpha(0.22));
    glow.addColorStop(1, color + "00");
    disk(ctx, x, y, spread, glow);
  }
  const shade = ctx.createRadialGradient(
    x - r * 0.32,
    y - r * 0.47,
    0,
    x,
    y,
    r,
  );
  shade.addColorStop(0, c.q > 0 ? "#ff9290" : c.q < 0 ? "#84c5ff" : "#c5cbd6");
  shade.addColorStop(0.68, color);
  shade.addColorStop(1, c.q > 0 ? "#d93048" : c.q < 0 ? "#215fda" : "#526277");
  disk(ctx, x, y, r, shade);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#ffffff80";
  ctx.stroke();
  if (selected === c) {
    ctx.beginPath();
    ctx.arc(x, y, r + 6, 0, Math.PI * 2);
    ctx.strokeStyle = "white";
    ctx.stroke();
  }
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 " + Math.min(15, Math.round(r * 0.58)) + "px system-ui";
  ctx.fillStyle = "white";
  ctx.shadowColor = "#05091a99";
  ctx.shadowBlur = 3;
  ctx.fillText(chargeText(c.q), x, y, 2 * r - 4);
  ctx.restore();
}
function chargeLabel(ctx, c) {
  if (!c.z) return;
  const [x, y] = project(c.x, c.y, space ? c.z : 0);
  const r = radius();
  const label = "z " + c.z + " m";
  ctx.textAlign = "center";
  ctx.font = "600 13px system-ui";
  const width = ctx.measureText(label).width + 14;
  ctx.fillStyle = "#0c1322ed";
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y + r + 10, width, 23, 6);
  ctx.fill();
  ctx.fillStyle = "#f3f7ff";
  ctx.fillText(label, x, y + r + 26);
}
const FIELD_LINE_DENSITY = { flat: 4, space: 2 };
function background(ctx) {
  const corners = [
    unproject(0, 0),
    unproject(w, 0),
    unproject(w, h),
    unproject(0, h),
  ];
  const pad = 1;
  const bounds = [0, 1].flatMap((i) => {
    const axis = corners.map((p) => p[i]);
    return [
      Math.floor(Math.min(...axis)) - pad,
      Math.ceil(Math.max(...axis)) + pad,
    ];
  });
  pulseRuns = [];
  spheres = charges.map((c) => {
    const [x, y] = project(c.x, c.y, space ? c.z : 0);
    return {
      x,
      y,
      depth: space ? viewDepth(c.x, c.y, c.z) : Infinity,
      r: radius() + 1,
    };
  });
  ctx.fillStyle = "#090f19";
  ctx.fillRect(0, 0, w, h);
  if (space && $("voltage").checked) voltageCloud(ctx);
  if (!space) {
    potentialLayer(ctx);
    if ($("grid").checked) drawGrid(ctx, bounds);
  }
  for (const c of sortedCharges()) drawCharge(ctx, c);
  if (space && $("contours").checked) drawContours(ctx);
  if (space && $("grid").checked) drawGrid(ctx, bounds);
  if ($("vectors").checked) drawVectors(ctx, bounds);
  if ($("lines").checked) {
    if (!paths)
      paths = Physics.lines(
        charges,
        space ? FIELD_LINE_DENSITY.space : FIELD_LINE_DENSITY.flat,
        space,
        Math.max(
          20,
          ...charges.map(
            (c) => Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)) + 12,
          ),
        ),
      );
    drawLines(ctx);
  }
}
