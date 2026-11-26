// Trace a point inside the uncropped image plane into its colour well.
const ns = "http://www.w3.org/2000/svg";
const byId = (id) => document.getElementById(id);
const node = (tag, cls) =>
  Object.assign(document.createElement(tag), { className: cls });
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let current,
  version = 0,
  animationFrame;
const timers = new Set();
function later(callback, delay) {
  const timer = setTimeout(() => {
    timers.delete(timer);
    callback();
  }, delay);
  timers.add(timer);
}
function clearMotion() {
  for (const timer of timers) clearTimeout(timer);
  timers.clear();
  byId("traces").replaceChildren();
  document.querySelectorAll(".source-point,.pick").forEach((n) => {
    n.classList.remove("found", "landed", "tracing");
    n.getAnimations().forEach((a) => a.cancel());
  });
}
function scheduleLayout() {
  cancelAnimationFrame(animationFrame);
  animationFrame = requestAnimationFrame(() => {
    if (!current) return;
    const box = byId("stage"),
      plane = byId("hero-photo");
    const width = Math.min(
      box.clientWidth,
      (box.clientHeight * current.width) / 600,
    );
    const resized = plane.style.width !== width + "px";
    plane.style.width = width + "px";
    plane.style.height = (width * 600) / current.width + "px";
    if (resized && byId("traces").childElementCount) replay();
  });
}
new ResizeObserver(scheduleLayout).observe(byId("stage"));
function trace(index, instant = false) {
  const pin = byId("point-" + index),
    pick = byId("pick-" + index);
  if (!pin || !pick) return;
  pin.classList.add("found");
  if (instant || reduce.matches) {
    pick.classList.add("landed");
    return;
  }
  const rect = byId("projector").getBoundingClientRect(),
    origin = pin.getBoundingClientRect();
  const dest = pick.querySelector(".well-dot").getBoundingClientRect();
  const x = origin.x - rect.x + origin.width / 2,
    y = origin.y - rect.y + origin.height / 2;
  const dx = dest.x - rect.x + dest.width / 2,
    dy = dest.y - rect.y + dest.height / 2;
  const route =
    "M " +
    x +
    " " +
    y +
    " C " +
    x +
    " " +
    (y + (dy - y) * 0.58) +
    " " +
    dx +
    " " +
    (dy - 46) +
    " " +
    dx +
    " " +
    dy;
  const layer = byId("traces"),
    path = document.createElementNS(ns, "path");
  path.setAttribute("d", route);
  path.setAttribute("pathLength", "1");
  path.setAttribute("stroke", current.colors[index]);
  layer.append(path);
  const line = path.animate(
    [
      { strokeDashoffset: 1, opacity: 0 },
      { opacity: 0.95, offset: 0.16 },
      { strokeDashoffset: 0, opacity: 0.86, offset: 0.73 },
      { strokeDashoffset: 0, opacity: 0 },
    ],
    { duration: 1040, fill: "both" },
  );
  line.onfinish = () => path.remove();
  const traveling = document.createElementNS(ns, "circle");
  traveling.setAttribute("r", "4.2");
  traveling.setAttribute("fill", current.colors[index]);
  layer.append(traveling);
  // Express the particle and its guide in the same SVG coordinate system.
  const length = path.getTotalLength();
  const trajectory = Array.from({ length: 33 }, (_, i) => {
    const progress = i / 32;
    const position = path.getPointAtLength(progress * length);
    return {
      transform: `translate(${position.x}px, ${position.y}px)`,
      opacity: Math.min(1, progress * 12, (1 - progress) * 15),
      offset: progress,
    };
  });
  const travel = traveling.animate(trajectory, {
    duration: 780,
    easing: "cubic-bezier(.32,.02,.24,1)",
    fill: "both",
  });
  travel.onfinish = () => traveling.remove();
  pin.classList.remove("tracing");
  void pin.offsetWidth;
  pin.classList.add("tracing");
  later(() => {
    pick.classList.add("landed");
    pick
      .querySelector("i")
      .animate(
        [
          { transform: "scale(.35)" },
          { transform: "scale(1.18)", offset: 0.62 },
          { transform: "scale(1)" },
        ],
        { duration: 360 },
      );
  }, 600);
}
export function replay() {
  clearMotion();
  if (!current) return;
  if (reduce.matches) {
    current.colors.forEach((_, i) => trace(i, true));
    return;
  }
  current.colors.forEach((_, i) => later(() => trace(i), 230 + i * 470));
}
export function project(frame, label, onPick) {
  current = frame;
  const generation = ++version;
  clearMotion();
  scheduleLayout();
  const plane = byId("hero-photo"),
    palette = byId("hero-colors");
  plane.replaceChildren();
  palette.replaceChildren();
  const img = new Image();
  img.alt = label;
  img.fetchPriority = "high";
  img.src = "frames/" + frame.id + ".webp";
  plane.append(img);
  frame.colors.forEach((hex, i) => {
    const point = node("span", "source-point");
    point.id = "point-" + i;
    point.dataset.number = String(i + 1);
    point.style.left = frame.origins[i][0] * 100 + "%";
    point.style.top = frame.origins[i][1] * 100 + "%";
    point.style.setProperty("--sample", hex);
    plane.append(point);
    const b = node("button", "pick");
    b.id = "pick-" + i;
    b.style.setProperty("--sample", hex);
    b.ariaLabel = "複製 " + hex + " 並套用色調";
    const well = node("span", "well-dot");
    well.append(node("i", ""));
    const code = node("code", "");
    code.textContent = hex;
    b.append(well, code);
    b.onclick = () => {
      onPick(hex, b);
      trace(i, reduce.matches);
    };
    palette.append(b);
  });
  img
    .decode()
    .then(() => {
      if (generation === version)
        requestAnimationFrame(() => {
          if (generation === version) replay();
        });
    })
    .catch(() => {});
}
