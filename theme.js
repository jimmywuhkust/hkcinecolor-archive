const root = document.documentElement;
const rgb = (hex) =>
  hex
    .slice(1)
    .match(/../g)
    .map((component) => parseInt(component, 16));
const hex = (values) =>
  "#" +
  values
    .map((value) => Math.round(value).toString(16).padStart(2, "0"))
    .join("");
function mix(a, b, fraction) {
  const target = rgb(b);
  return hex(
    rgb(a).map(
      (component, index) => component + (target[index] - component) * fraction,
    ),
  );
}
export function luminance(color) {
  const [r, g, b] = rgb(color).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
function readable(foreground, background, floor = 4.8) {
  const endpoint =
    contrast("#000000", background) > contrast("#ffffff", background)
      ? "#000000"
      : "#ffffff";
  for (let level = 0; level <= 20; level++) {
    const candidate = mix(foreground, endpoint, level / 20);
    if (contrast(candidate, background) >= floor) return candidate;
  }
  return endpoint;
}
export function paletteTokens(colors, selected = colors[0]) {
  const sorted = [...colors].sort((a, b) => luminance(a) - luminance(b));
  const paper = mix(selected, "#ffffff", 0.81);
  const soft = mix(sorted.at(-1), "#ffffff", 0.62);
  const night = mix(sorted[0], "#000000", 0.43);
  const text = readable(sorted[0], paper, 8);
  const muted = readable(mix(text, paper, 0.26), paper, 5);
  return {
    paper,
    soft,
    night,
    ink: text,
    muted,
    accent: readable(selected, paper),
    line: mix(text, paper, 0.7),
    "on-night": readable(sorted.at(-1), night, 8),
    "night-muted": readable(sorted[Math.floor(sorted.length / 2)], night, 5),
  };
}
let applied = [];
export function setTheme(colors, selected = colors[0]) {
  const tokens = paletteTokens(colors, selected);
  applied = Object.keys(tokens);
  for (const [name, value] of Object.entries(tokens))
    root.style.setProperty("--" + name, value);
  root.dataset.theme = "frame";
  document.querySelector("#reset-theme").disabled = false;
}
export function resetTheme() {
  for (const key of applied) root.style.removeProperty("--" + key);
  delete root.dataset.theme;
  document.querySelector("#reset-theme").disabled = true;
}
