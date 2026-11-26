// Fixed-grid sampling on the display canvas. Locations always refer to those pixels.
const linear = Array.from({ length: 256 }, (_, i) => {
  const x = i / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
});
function lab(r, g, b) {
  r = linear[r];
  g = linear[g];
  b = linear[b];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function dist(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}
function analyze({ pixels, width, height }) {
  const step = Math.max(1, Math.ceil(Math.sqrt((width * height) / 24000)));
  const points = [];
  const sample = (x, y) => {
    const i = 4 * (y * width + x),
      alpha = pixels[i + 3] / 255;
    if (!alpha) return;
    const rgb = [0, 1, 2].map((c) =>
      Math.round(pixels[i + c] * alpha + 255 * (1 - alpha)),
    );
    points.push({
      v: lab(...rgb),
      rgb,
      x: (x + 0.5) / width,
      y: (y + 0.5) / height,
    });
  };
  for (let y = Math.min(height - 1, step >> 1); y < height; y += step)
    for (let x = Math.min(width - 1, step >> 1); x < width; x += step)
      sample(x, y);
  if (!points.length && step > 1) {
    for (let i = 3; i < pixels.length && points.length < 24000; i += 4)
      if (pixels[i])
        sample(((i - 3) / 4) % width, Math.floor((i - 3) / (4 * width)));
  }
  if (!points.length) throw Error("相片全透明，請選擇有可見像素的影像。");
  let seed = 2026;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const centers = [points[Math.floor(random() * points.length)].v.slice()];
  while (centers.length < 5) {
    const ds = points.map((p) => Math.min(...centers.map((c) => dist(c, p.v))));
    const total = ds.reduce((a, b) => a + b, 0);
    if (total < 1e-14) break;
    let cutoff = random() * total,
      index = 0;
    while (index < ds.length - 1 && cutoff >= ds[index]) {
      cutoff -= ds[index];
      index++;
    }
    centers.push(points[index].v.slice());
  }
  const nearest = (v) => {
    let best = 0;
    for (let j = 1; j < centers.length; j++)
      if (dist(v, centers[j]) < dist(v, centers[best])) best = j;
    return best;
  };
  for (let iteration = 0; iteration < 40; iteration++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const p of points) {
      const s = sums[nearest(p.v)];
      for (let j = 0; j < 3; j++) s[j] += p.v[j];
      s[3]++;
    }
    let shift = 0;
    sums.forEach((s, i) => {
      if (!s[3]) return;
      const next = s.slice(0, 3).map((v) => v / s[3]);
      shift = Math.max(shift, dist(next, centers[i]));
      centers[i] = next;
    });
    if (shift < 1e-10) break;
  }
  const groups = centers.map(() => ({ n: 0, error: Infinity }));
  points.forEach((p) => {
    const i = nearest(p.v),
      g = groups[i],
      d = dist(p.v, centers[i]);
    g.n++;
    if (d < g.error) {
      g.error = d;
      g.p = p;
    }
  });
  const colors = groups
    .filter((g) => g.n)
    .sort((a, b) => b.n - a.n)
    .map(({ p, n }) => {
      const [r, g, b] = p.rgb;
      const luminance =
        0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
      return {
        hex:
          "#" +
          p.rgb
            .map((c) => c.toString(16).padStart(2, "0"))
            .join("")
            .toUpperCase(),
        x: p.x,
        y: p.y,
        share: n / points.length,
        L: 100 * p.v[0],
        C: Math.hypot(p.v[1], p.v[2]),
        black: (luminance + 0.05) / 0.05,
        white: 1.05 / (luminance + 0.05),
      };
    });
  return { colors, samples: points.length };
}
self.onmessage = (event) => {
  try {
    self.postMessage(analyze(event.data));
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
