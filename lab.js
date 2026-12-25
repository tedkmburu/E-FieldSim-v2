const $ = (id) => document.getElementById(id);
const icons = {
  share: "M10 14l4-4M8 10l-3 3a4 4 0 0 0 6 6l3-3m2-2 3-3a4 4 0 0 0-6-6l-3 3",
  undo: "M9 5 3 11l6 6M3 11h11q7 0 7 8",
  redo: "M15 5l6 6-6 6m6-6H10q-7 0-7 8",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01",
  save: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  settings: "M3 6h5m4 0h9M3 18h9m4 0h5M8 4h4v4H8zM12 16h4v4h-4z",
  plane: "M4 4h16v16H4z",
  cube: "M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  select: "m4 3 16 9-7 2-3 7z",
  hand: "M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-13 4l-4-7q1-3 5 1z",
  probe:
    "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6M12 12h.1",
  test: "M22 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0M3 15l5-5M6 21l6-6m0 6 4-4",
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  close: "M6 6l12 12M6 18 18 6",
  down: "M6 9l6 6 6-6",
  lines: "M2 6c10 0 10 12 20 12M2 12c8 0 8 10 16 10M6 2c8 0 8 10 16 10",
  vectors: "M3 10l7-7H5m5 0v5M3 21 21 3h-6m6 0v6m-7 12 7-7h-5m5 0v5",
  contour:
    "M20 5C11-4-5 14 6 21 16 26 26 11 20 5ZM16 9C12 5 6 13 10 16S20 13 16 9Z",
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16",
  grid: "M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18",
  snap: "M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4zM4 9h5m6 0h5",
  pause: "M8 5v14m8-14v14",
  play: "M6 4v16l13-8z",
  dots: "M5 5h.5M12 5h.5M19 5h.5M5 12h.5m6.5 0h.5m6.5 0h.5M5 19h.5m6.5 0h.5m6.5 0h.5",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
};
const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  icons[name] +
  '"/></svg>';
document
  .querySelectorAll("[data-i]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.i)));
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d"),
  cache = document.createElement("canvas"),
  bg = cache.getContext("2d");
let charges = [],
  selected = null,
  particles = [],
  paths = null,
  drag = null,
  pin = null,
  hover = null;
let plane = 0;
let space = false,
  tool = "select",
  paused = false,
  angle = 0,
  tilt = 0,
  zoom = 1,
  panX = 0,
  panY = 0;
let camera,
  w,
  h,
  dpr,
  dirty = true,
  pending = false,
  last = 0,
  elapsed = 0;
let preset = 0,
  custom = false;
const past = [],
  future = [];
const chargeText = (q) =>
  (q > 0 ? "+" + q : String(q).replace("-", "−")) + "µC";
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const radius = () => clamp(camera.s * 0.19, 21, 28);
const orientation = $("orientation");
const axisButtons = orientation.querySelectorAll("button");
const axisLines = orientation.querySelectorAll("line");
function placeAxes() {
  $("cameraControls").hidden = !space;
  if (!space) return;
  const { cos, sin, tilt, lift } = camera;
  const points = [
    [cos, -sin * tilt],
    [-sin, -cos * tilt],
    [0, -lift],
  ].map(([x, y]) => [x * 39, y * 39]);
  // Keep the touch targets separate when two projected axes line up.
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < i; j++) {
      const a = points[i],
        b = points[j];
      const dx = a[0] - b[0],
        dy = a[1] - b[1],
        gap = Math.hypot(dx, dy);
      if (gap >= 30) continue;
      const shift = (30 - gap) / 2;
      const sx = (gap > 0.001 ? dx / gap : 1) * shift,
        sy = (gap > 0.001 ? dy / gap : 0) * shift;
      a[0] += sx;
      a[1] += sy;
      b[0] -= sx;
      b[1] -= sy;
    }
  points.forEach(([x, y], i) => {
    axisButtons[i].style.left = 50 + x / 1.12 + "%";
    axisButtons[i].style.top = 50 + y / 1.12 + "%";
    const lineScale = Math.max(0, 1 - 11 / Math.hypot(x, y));
    axisLines[i].setAttribute("x2", x * lineScale);
    axisLines[i].setAttribute("y2", y * lineScale);
  });
}
// Orbit about the visible focus even after panning. A small elevation
// in side views keeps XY dragging and probing well defined.
const SIDE_TILT = 1.48;
function orbit(yaw, pitch, pivot) {
  angle = yaw;
  tilt = clamp(pitch, 0, SIDE_TILT);
  updateCamera();
  const [x, y] = project(...pivot);
  panX += w / 2 - x;
  panY += h / 2 - y;
  updateCamera();
}
// Both drag surfaces use displacement from the initial pointer, so a
// snapped angle never consumes movement or traps the camera in a detent.
function dragOrbit(start, dx, dy, yawRate, pitchRate) {
  let yaw = start.angle + dx * yawRate;
  let pitch = start.tilt + dy * pitchRate;
  if ($("snapView").checked) {
    const step = Math.PI / 4;
    const tolerance = (3 * Math.PI) / 180;
    const turn = Math.round(yaw / step);
    const aligned = Math.abs(yaw - turn * step) <= tolerance;
    if (aligned) yaw = turn * step;
    const targets = [0, step, SIDE_TILT];
    if (aligned && turn % 2) targets.push(Math.acos(1 / Math.sqrt(3)));
    const nearest = targets.reduce((a, b) =>
      Math.abs(pitch - a) < Math.abs(pitch - b) ? a : b,
    );
    if (Math.abs(pitch - nearest) <= tolerance) pitch = nearest;
  }
  orbit(yaw, pitch, start.pivot);
}
let axisDrag = null,
  rotated = false;
orientation.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  e.target.setPointerCapture(e.pointerId);
  rotated = false;
  axisDrag = {
    x: e.clientX,
    y: e.clientY,
    angle,
    tilt,
    pivot: atDepth(w / 2, h / 2, focalDepth()),
  };
};
orientation.onpointermove = (e) => {
  if (!axisDrag || !e.isPrimary) return;
  const dx = e.clientX - axisDrag.x,
    dy = e.clientY - axisDrag.y;
  if (!rotated && Math.hypot(dx, dy) < 3) return;
  rotated = true;
  dragOrbit(axisDrag, dx, dy, 0.022, 0.016);
};
orientation.onlostpointercapture = () => {
  axisDrag = null;
  invalidate();
};
axisButtons.forEach((button, i) => {
  button.onclick = (e) => {
    if (rotated && e.detail) return;
    orbit(
      [-Math.PI / 2, Math.PI, 0][i],
      i === 2 ? 0 : SIDE_TILT,
      atDepth(w / 2, h / 2, focalDepth()),
    );
  };
});
function cameraScale() {
  return Math.min(w / 7, h / 5.5) * zoom;
}
function updateCamera() {
  camera = {
    cx: w / 2 + panX,
    cy: h / 2 + panY,
    s: cameraScale(),
    cos: Math.cos(angle),
    sin: Math.sin(angle),
    tilt: Math.cos(tilt),
    lift: Math.sin(tilt),
  };
  placeAxes();
  $("percent").value = Math.round(zoom * 100) + "%";
  const unit = camera.s > 110 ? 0.5 : camera.s < 30 ? 2 : 1;
  $("scale").style.width = camera.s * unit + "px";
  $("scale").textContent = unit + " m";
  invalidate();
}
function resize() {
  w = canvas.clientWidth;
  h = canvas.clientHeight;
  dpr = Math.min(2, devicePixelRatio);
  for (const el of [canvas, cache]) {
    el.width = w * dpr;
    el.height = h * dpr;
    el.getContext("2d").scale(dpr, dpr);
  }
  updateCamera();
}
function fit() {
  panX = panY = 0;
  angle = space ? -0.38 : 0;
  tilt = space ? 0.92 : 0;
  zoom = 1;
  updateCamera();
  if (charges.length) {
    const points = charges.map((c) => project(c.x, c.y, space ? c.z : 0));
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const mid = (a) => (Math.max(...a) + Math.min(...a)) / 2;
    const span = (a) => Math.max(...a) - Math.min(...a);
    zoom = clamp(Math.min((w - 85) / span(xs), (h - 205) / span(ys)), 0.15, 1);
    panX = (w / 2 - mid(xs)) * zoom;
    panY = (h / 2 - mid(ys)) * zoom;
    updateCamera();
  }
}
function request() {
  if (!pending) {
    pending = true;
    requestAnimationFrame(frame);
  }
}
function invalidate() {
  dirty = true;
  request();
}
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
reducedMotion.addEventListener("change", request);
function frame(now) {
  pending = false;
  if (dirty) {
    bg.save();
    background(bg);
    bg.restore();
    placeSlider();
    dirty = false;
  }
  ctx.drawImage(cache, 0, 0, w, h);
  if (particles.length && !paused) {
    elapsed += Math.min(0.05, (now - (last || now)) / 1000) * 0.25;
    while (elapsed >= 0.001) {
      particles = particles.filter(
        (p) => Physics.step(p, charges, 0.001) && Math.hypot(...p.pos) < 100,
      );
      elapsed -= 0.001;
    }
    request();
  }
  last = now;
  if (pulseRuns.length && !reducedMotion.matches) {
    drawPulses(ctx, now);
    request();
  }
  const focus = space ? focalDepth() : 0;
  for (const p of particles) {
    const [x, y, z] = p.pos;
    const [px, py] = project(x, y, space ? z : 0);
    const depth = space ? viewDepth(x, y, z) : 0;
    if (space && occluded(px, py, depth)) continue;
    const near = space
      ? clamp(0.55 + ((depth - focus) * camera.s) / 750, 0.15, 1)
      : 1;
    disk(ctx, px, py, 2 + 2 * near, "#ffaaa1");
  }
  for (const c of sortedCharges()) chargeLabel(ctx, c);
  const point = pin || (tool === "probe" ? hover : null);
  $("reading").hidden = !point;
  if (point) {
    const [x, y] = project(...point);
    const { ex, ey, ez, v } = Physics.sample(charges, ...point);
    const size = Math.hypot(ex, ey, ez);
    const fmt = (n) =>
      Number(n.toPrecision(5)).toLocaleString("en-US", {
        maximumSignificantDigits: 5,
      });
    $("reading").textContent =
      (pin ? "Pinned" : "Probe") +
      "  (" +
      point[0].toFixed(2) +
      ", " +
      point[1].toFixed(2) +
      (space ? ", " + point[2].toFixed(1) : "") +
      ") m\n" +
      (Number.isFinite(v)
        ? "E  " +
          fmt(size) +
          " N/C\n" +
          [ex, ey, ...(space || ez ? [ez] : [])]
            .map((n, i) => "E" + "xyz"[i] + " " + fmt(n) + " N/C")
            .join("\n") +
          "\nV  " +
          fmt(v) +
          " V"
        : "Undefined at source");
    disk(ctx, x, y, 6, "#ffdb82");
    disk(ctx, x, y, 3, "#0b1221");
  }
}
function snapshot() {
  return JSON.stringify({ charges, preset, custom });
}
function remember(state = snapshot()) {
  past.push(state);
  if (past.length > 80) past.shift();
  future.length = 0;
}
function restore(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  ({ charges, preset, custom } = JSON.parse(from.pop()));
  selected = null;
  particles = [];
  fit();
  refresh();
}
function refresh() {
  paths = null;
  invalidate();
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
  $("presetName").textContent = custom ? "Custom" : presetNames[preset];
  $("preview").innerHTML = diagram(charges);
  $("count").textContent = charges.length;
  $("clear").disabled = !charges.length;
  $("list").replaceChildren();
  charges.forEach((c, i) => {
    const row = document.createElement("div");
    row.className = "row" + (c === selected ? " selected" : "");
    row.innerHTML =
      "<button>" +
      badge(c) +
      "Charge " +
      (i + 1) +
      "<span>" +
      chargeText(c.q) +
      '</span></button><button title="Delete charge ' +
      (i + 1) +
      '">' +
      icon("trash") +
      "</button>";
    row.firstChild.onclick = () => {
      selected = selected === c ? null : c;
      refresh();
      if (selected && $("sections").offsetWidth)
        $("editor").scrollIntoView({ block: "nearest" });
    };
    row.lastChild.onclick = () => erase(c);
    $("list").append(row);
  });
  $("editor").hidden = !selected;
  if (selected) {
    $("onCharge").value = selected.q;
    $("z").value = +selected.z.toFixed(3);
    const zSlide = $("zSlide");
    const limit = Math.max(3, Math.ceil(Math.abs(selected.z)));
    if (
      document.activeElement !== zSlide ||
      Math.abs(selected.z) > +zSlide.max
    ) {
      zSlide.min = -limit;
      zSlide.max = limit;
    }
    zSlide.value = selected.z;
    fillRange(zSlide);
  }
}
function badge(c) {
  return (
    '<strong class="' +
    (c.q > 0 ? "pos" : c.q < 0 ? "neg" : "zero") +
    '">' +
    (c.q > 0 ? "+" : c.q < 0 ? "−" : "0") +
    "</strong>"
  );
}
function erase(c) {
  remember();
  charges = charges.filter((item) => item !== c);
  selected = null;
  custom = true;
  refresh();
}
$("deleteSelected").onclick = () => {
  if (selected) erase(selected);
};
const presetNames = [
  "Dipole",
  "Single charge",
  "Like charges",
  "Quadrupole",
  "Square",
  "Row",
  "Dipole row",
  "Ring",
  "Random",
  "Empty",
];
function diagram(items) {
  if (!items.length)
    return '<svg viewBox="0 0 90 52"><rect x="20" y="6" width="50" height="40" rx="6" stroke-dasharray="4 4"/></svg>';
  const xs = items.map((c) => c.x),
    ys = items.map((c) => c.y);
  const mid = (a) => (Math.max(...a) + Math.min(...a)) / 2;
  const cx = mid(xs),
    cy = mid(ys);
  const scale = Math.min(
    22,
    72 / (Math.max(...xs) - Math.min(...xs)),
    36 / (Math.max(...ys) - Math.min(...ys)),
  );
  const r = items.length > 8 ? 4.5 : items.length > 4 ? 6 : 7;
  return (
    '<svg viewBox="0 0 90 52" aria-hidden="true">' +
    items
      .map((c) => {
        const color = c.q > 0 ? "#f65c67" : c.q < 0 ? "#508eff" : "#8995a6";
        return (
          '<g transform="translate(' +
          (45 + (c.x - cx) * scale) +
          " " +
          (26 - (c.y - cy) * scale) +
          ')"><circle r="' +
          r +
          '" fill="' +
          color +
          '" stroke="none"/>' +
          (c.q
            ? '<path d="M-3 0H3' +
              (c.q > 0 ? "M0 -3V3" : "") +
              '" stroke="white"/>'
            : "") +
          "</g>"
        );
      })
      .join("") +
    "</svg>"
  );
}
function configuration(index) {
  preset = index;
  custom = false;
  $("slice").value = $("slice").defaultValue;
  updatePlane();
  charges = makePreset(index);
  particles = [];
  selected = pin = null;
  choose("select");
  fit();
  refresh();
}
function makePreset(index) {
  const items = [];
  function put(x, y, q) {
    items.push({ x, y, z: 0, q });
  }
  switch (index) {
    case 0:
    case 2:
      put(-1.5, 0, 4);
      put(1.5, 0, index === 0 ? -4 : 4);
      break;
    case 1:
      put(0, 0, 5);
      break;
    case 3:
    case 4:
      for (const x of [-1, 1])
        for (const y of [-1, 1]) put(x, y, index === 3 ? 3 * x * y : 3);
      break;
    case 5:
    case 6:
      for (const x of [-1.5, -0.5, 0.5, 1.5]) {
        put(x, index === 5 ? 0 : 1, 2);
        if (index === 6) put(x, -1, -2);
      }
      break;
    case 7:
      for (let i = 0; i < 10; i++)
        put(
          1.5 * Math.cos((i * Math.PI) / 5),
          1.5 * Math.sin((i * Math.PI) / 5),
          2,
        );
      put(0, 0, -2);
      break;
    case 8:
      for (let i = 0; i < 6; i++)
        put(
          (i % 3) * 1.5 - 2 + Math.random(),
          Math.floor(i / 3) * 2 - 1.5 + Math.random(),
          (1 + Math.floor(Math.random() * 4)) * (Math.random() < 0.5 ? -1 : 1),
        );
      break;
  }
  return items;
}
function fillRange(el) {
  el.style.setProperty(
    "--fill",
    (100 * (el.value - el.min)) / (el.max - el.min) + "%",
  );
}
$("z").onchange = () => {
  if (!selected || !$("z").value) return refresh();
  remember();
  selected.z = clamp(+$("z").value, -100, 100);
  custom = true;
  refresh();
};
function placeSlider() {
  const box = $("chargeControl");
  if (!selected) {
    box.hidden = true;
    return;
  }
  const [x, y] = project(selected.x, selected.y, space ? selected.z : 0);
  if (x < 0 || y < 0 || x > w || y > h) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const below = y + radius() + (selected.z ? 35 : 12);
  const margin =
    $("settings").offsetWidth && document.body.classList.contains("open")
      ? 6
      : 90;
  const inset = box.offsetWidth / 2 + 6;
  box.style.left = clamp(x, inset, w - inset) + "px";
  box.style.top =
    (below + 48 < h - margin ? below : Math.max(6, y - radius() - 54)) + "px";
}
for (const slider of [$("zSlide"), $("onCharge")]) {
  let sliding = false;
  slider.oninput = () => {
    if (!selected) return;
    if (!sliding) remember();
    sliding = true;
    if (slider.id === "zSlide") selected.z = +slider.value;
    else selected.q = Math.round(+slider.value);
    custom = true;
    refresh();
  };
  slider.onchange =
    slider.onpointercancel =
    slider.onblur =
      () => (sliding = false);
}
function snap(n) {
  return $("snap").checked ? Math.round(n * 2) / 2 : n;
}
function add(q, pos) {
  if (charges.length >= 100) return notify("100 charges already placed");
  if (!pos) {
    for (let i = 0; i < 100; i++) {
      const a = i * 2.4,
        r = Math.sqrt(i) * 0.46;
      pos = unproject(
        w / 2 + camera.s * r * Math.cos(a),
        h / 2 + camera.s * r * Math.sin(a),
      );
      if (
        charges.every(
          (c) => Math.hypot(c.x - snap(pos[0]), c.y - snap(pos[1])) > 0.58,
        )
      )
        break;
    }
  }
  remember();
  selected = { x: snap(pos[0]), y: snap(pos[1]), z: plane, q };
  charges.push(selected);
  custom = true;
  choose("select");
  refresh();
  $("list").scrollTop = $("list").scrollHeight;
  if ($("sections").offsetWidth)
    $("editor").scrollIntoView({ block: "nearest" });
}
$("positive").onclick = () => add(1);
$("negative").onclick = () => add(-1);
const picker = $("picker");
presetNames.forEach((name, index) => {
  const button = document.createElement("button");
  button.innerHTML = diagram(makePreset(index)) + "<span>" + name + "</span>";
  button.onclick = () => {
    remember();
    configuration(index);
    picker.close();
    setControls(false);
  };
  $("choices").append(button);
});
$("preset").onclick = () => {
  const buttons = $("choices").children;
  Array.from(buttons).forEach((b, i) =>
    b.setAttribute("aria-pressed", !custom && i === preset),
  );
  picker.showModal();
  buttons[custom ? 0 : preset].focus();
};
$("cancelPick").onclick = () => picker.close();
$("reset").onclick = () => {
  remember();
  configuration(preset);
};
$("clear").onclick = () => {
  remember();
  configuration(9);
};
$("undo").onclick = () => restore(past, future);
$("redo").onclick = () => restore(future, past);
function updatePlane() {
  plane = space ? Number($("slice").value) : 0;
  $("height").value = plane.toFixed(1);
  fillRange($("slice"));
  if (pin) pin[2] = plane;
  hover = null;
  invalidate();
}
$("slice").oninput = updatePlane;
let last3DView;
function mode(is3d) {
  if (space && !is3d) {
    last3DView = { angle, tilt, zoom, panX, panY, scale: camera.s };
  }
  space = is3d;
  $("sliceRow").hidden = !space;
  $("legend").innerHTML = space
    ? "<span>Negative</span><span>Cloud</span><span>Positive</span>"
    : "<span>−50 kV</span><span>0 V</span><span>+50 kV</span>";
  $("fillLabel").textContent = space ? "Fill volume" : "Fill grid";
  updatePlane();
  for (const id of ["flat", "space"]) {
    const on = (id === "space") === space;
    $(id).classList.toggle("active", on);
    $(id).setAttribute("aria-pressed", on);
  }
  paths = null;
  if (space && last3DView) {
    ({ angle, tilt, zoom } = last3DView);
    // Keep the same scene center if the viewport changed while in 2D.
    const ratio = cameraScale() / last3DView.scale;
    panX = last3DView.panX * ratio;
    panY = last3DView.panY * ratio;
    updateCamera();
  } else {
    fit();
  }
  choose(tool);
}
$("flat").onclick = () => space && mode(false);
$("space").onclick = () => !space && mode(true);
function choose(name) {
  tool = name;
  for (const el of document.querySelectorAll("[data-tool]")) {
    el.classList.toggle("active", el.dataset.tool === name);
    el.setAttribute("aria-pressed", el.dataset.tool === name);
  }
  if (name !== "probe") pin = null;
  $("hint").textContent = {
    select: space ? "Drag to orbit · Edit Z to change height" : "",
    test: "Tap the grid to release a positive test charge",
    probe: "Tap to pin a reading · Select to exit",
    pan: "Drag to pan",
  }[name];
  canvas.style.cursor =
    name === "select"
      ? space
        ? "grab"
        : "default"
      : name === "pan"
        ? "grab"
        : "crosshair";
  invalidate();
}
document
  .querySelectorAll("[data-tool]")
  .forEach((el) => (el.onclick = () => choose(el.dataset.tool)));
function scaleBy(f, x = w / 2, y = h / 2) {
  const next = clamp(zoom * f, 0.15, 5),
    ratio = next / zoom;
  panX += (x - camera.cx) * (1 - ratio);
  panY += (y - camera.cy) * (1 - ratio);
  zoom = next;
  updateCamera();
}
$("fit").onclick = fit;
$("plus").onclick = () => scaleBy(1.2);
$("minus").onclick = () => scaleBy(1 / 1.2);
canvas.onwheel = (e) => {
  e.preventDefault();
  scaleBy(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
};
for (const el of document.querySelectorAll("input[type=checkbox]"))
  el.onchange = () => {
    if (el.id === "snap" && el.checked) $("grid").checked = true;
    if (!$("grid").checked) $("snap").checked = false;
    $("legend").hidden = !$("voltage").checked;
    invalidate();
  };
function release(pos) {
  particles.push({ pos, vel: [0, 0, 0] });
  if (particles.length > 500) particles.shift();
  request();
}
$("fill").onclick = () => {
  particles = [];
  if (space) {
    for (const pos of volumePoints()) release(pos);
    return;
  }
  for (let x = 25; x < w; x += Math.max(46, w / 24))
    for (let y = 25; y < h; y += Math.max(46, h / 18)) release(unproject(x, y));
};
$("remove").onclick = () => {
  particles = [];
  request();
};
$("pause").onclick = () => {
  paused = !paused;
  $("pause").innerHTML = icon(paused ? "play" : "pause");
  $("pause").title = paused ? "Resume" : "Pause";
  request();
};
function hit(x, y) {
  return sortedCharges().findLast((c) => {
    const p = project(c.x, c.y, space ? c.z : 0);
    return Math.hypot(x - p[0], y - p[1]) < radius() + 6;
  });
}
// Keep multi-touch gestures independent of the active tool. Commit a
// touch probe or particle only on release so a pinch has no side effects.
const touches = new Map();
let pinch = null,
  tap = null;
function touchPair() {
  const [a, b] = touches.values();
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}
function endTouch(e) {
  if (!touches.delete(e.pointerId)) return;
  if (tap && e.type === "pointerup") {
    if (tool === "test") release(unproject(tap.x, tap.y));
    if (tool === "probe") {
      pin = unproject(tap.x, tap.y);
      invalidate();
    }
  }
  tap = null;
  pinch = touches.size >= 2 ? touchPair() : null;
  if (!touches.size) {
    drag = null;
    invalidate();
  }
}
canvas.onpointerup = canvas.onpointercancel = endTouch;
canvas.onpointerdown = (e) => {
  if (e.pointerType === "touch") {
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (touches.size >= 2) {
      pinch = touchPair();
      drag = tap = null;
      return;
    }
    if (tool === "test" || tool === "probe") {
      tap = { x: e.offsetX, y: e.offsetY };
      return;
    }
  }
  if (!e.isPrimary || e.button !== 0) return;
  const x = e.offsetX,
    y = e.offsetY,
    c = hit(x, y),
    pos = unproject(x, y);
  if (tool === "probe") {
    pin = pos;
    invalidate();
    return;
  }
  if (tool === "test") {
    release(pos);
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  if (tool === "select") {
    selected = c || null;
    refresh();
  }
  drag = {
    x,
    y,
    c: tool === "select" ? c : null,
    pos,
    angle,
    tilt,
    panX,
    panY,
    pivot: atDepth(w / 2, h / 2, focalDepth()),
    origin: c && [c.x, c.y],
    moved: false,
  };
};
canvas.onpointermove = (e) => {
  if (touches.has(e.pointerId)) {
    touches.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (pinch) {
      const next = touchPair();
      scaleBy(next.d / pinch.d, pinch.x, pinch.y);
      panX += next.x - pinch.x;
      panY += next.y - pinch.y;
      updateCamera();
      pinch = next;
      return;
    }
    if (tap) {
      if (
        tool === "test" &&
        Math.hypot(e.offsetX - tap.x, e.offsetY - tap.y) > 10
      )
        tap = null;
      else tap = { x: e.offsetX, y: e.offsetY };
    }
  }
  if (!e.isPrimary) return;
  const x = e.offsetX,
    y = e.offsetY;
  hover = unproject(x, y);
  if (!drag) {
    if (tool === "probe") request();
    if (tool === "select")
      canvas.style.cursor = hit(x, y) ? "move" : space ? "grab" : "default";
    return;
  }
  const dx = x - drag.x,
    dy = y - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 3) return;
  if (drag.c) {
    if (!drag.moved) remember();
    drag.c.x = snap(drag.origin[0] + hover[0] - drag.pos[0]);
    drag.c.y = snap(drag.origin[1] + hover[1] - drag.pos[1]);
    custom = true;
    if (!drag.moved) refresh();
    else {
      $("preview").innerHTML = diagram(charges);
      paths = null;
      invalidate();
    }
  } else if (space && tool === "select") {
    dragOrbit(drag, dx, dy, 0.009, 0.007);
  } else {
    panX = drag.panX + dx;
    panY = drag.panY + dy;
    updateCamera();
  }
  drag.moved = true;
};
canvas.onlostpointercapture = (e) => {
  endTouch(e);
  drag = null;
  invalidate();
};
canvas.onpointerleave = () => {
  hover = null;
  request();
};
canvas.ondblclick = (e) => {
  if (tool === "select" && !hit(e.offsetX, e.offsetY))
    add(1, unproject(e.offsetX, e.offsetY));
};
canvas.oncontextmenu = (e) => {
  e.preventDefault();
  if (e.pointerType === "touch" || touches.size) return;
  const c = hit(e.offsetX, e.offsetY);
  if (c) erase(c);
};
function showSection(section) {
  $("controls").dataset.active = section;
  for (const el of $("sections").children)
    el.setAttribute("aria-pressed", el.dataset.section === section);
  $("controls").scrollTop = 0;
}
for (const el of $("sections").children)
  el.onclick = () => showSection(el.dataset.section);
showSection("charges");
function setControls(open) {
  document.body.classList.toggle("open", open);
  $("settings").setAttribute("aria-expanded", String(open));
  if (open) {
    if (selected) {
      showSection("charges");
      $("editor").scrollIntoView({ block: "nearest" });
    }
    $("close").focus({ preventScroll: true });
  }
}
$("settings").onclick = () => setControls(true);
$("close").onclick = () => setControls(false);
const dialog = $("guide");
$("help").onclick = () => dialog.showModal();
$("dismiss").onclick = () => dialog.close();
$("save").onclick = () => {
  const a = document.createElement("a");
  a.download = "electric-field.png";
  a.href = canvas.toDataURL();
  a.click();
};
document.onkeydown = (e) => {
  if (dialog.open || picker.open || drag) return;
  if (e.key === "Escape") {
    choose("select");
    setControls(false);
    selected = null;
    refresh();
  }
  if (e.target.matches("input,select")) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    $(e.shiftKey ? "redo" : "undo").click();
  }
  if (selected && ["Delete", "Backspace"].includes(e.key)) {
    e.preventDefault();
    erase(selected);
  }
};
resize();
mode(false);
configuration(0);
new ResizeObserver(resize).observe(canvas);
let noticeTimeout;
function notify(message) {
  $("notice").textContent = message;
  clearTimeout(noticeTimeout);
  noticeTimeout = setTimeout(() => ($("notice").textContent = ""), 2600);
}
$("share").onclick = async () => {
  if (charges.some((c) => [c.x, c.y, c.z].some((n) => Math.abs(n) > 100)))
    return notify("Share supports coordinates within ±100 m");
  const data = charges.map(({ x, y, z, q }) => [x, y, z, q]);
  const link =
    location.href.split("#")[0] +
    "#" +
    encodeURIComponent(JSON.stringify([space, data]));
  try {
    await navigator.clipboard.writeText(link);
    notify(
      location.protocol === "file:"
        ? "Local link copied for this device"
        : "Link to charges copied",
    );
  } catch {
    prompt("Copy this link to your charges", link);
  }
};
if (location.hash) {
  try {
    const [is3d, data] = JSON.parse(decodeURIComponent(location.hash.slice(1)));
    if (
      typeof is3d !== "boolean" ||
      !Array.isArray(data) ||
      data.length > 100 ||
      !data.every(
        (c) =>
          Array.isArray(c) &&
          c.length === 4 &&
          c.every((n) => Number.isFinite(n) && Math.abs(n) <= 100) &&
          Math.abs(c[3]) <= 10,
      )
    )
      throw Error();
    charges = data.map(([x, y, z, q]) => ({ x, y, z, q }));
    custom = true;
    mode(is3d);
    refresh();
  } catch {
    notify("Invalid configuration link. Showing dipole.");
  }
}
