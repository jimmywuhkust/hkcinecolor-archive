import { setTheme, resetTheme } from "./theme.js";
import { project, replay } from "./projector.js";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const imageURL = (frame, kind = "frames") =>
  kind + "/" + frame.id + (kind === "cards" ? ".jpg" : ".webp");
const clean = (s) => s.normalize("NFKC").toLowerCase().trim();
function titleParts(title) {
  if (title.includes("｜")) {
    const [song, artist] = title.split("｜");
    return [artist, song.replace(/[《》]/g, "")];
  }
  const parts = title.match(/^(.*?)(?:\s+[—-]\s+|《|(?<=Sham)-)(.+)$/);
  return parts
    ? [parts[1].trim(), parts[2].replace(/》\s*\(/, " (").trim()]
    : ["", title];
}
function ink(hex) {
  const [r, g, b] = hex
    .match(/\w\w/g)
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000" : "#fff";
}
function family(hex) {
  const [r, g, b] = hex
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16) / 255),
    max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min;
  if (d < 0.065 || max < 0.1) return "中性";
  const h =
    ((((max === r
      ? (g - b) / d
      : max === g
        ? (b - r) / d + 2
        : (r - g) / d + 4) *
      60) %
      360) +
      360) %
    360;
  return h < 18 || h >= 345
    ? "紅"
    : h < 48
      ? "橙・啡"
      : h < 70
        ? "黃"
        : h < 160
          ? "綠"
          : h < 197
            ? "青"
            : h < 259
              ? "藍"
              : h < 305
                ? "紫"
                : "粉紅";
}
let toastTimer;
async function copy(hex, button) {
  try {
    if (navigator.clipboard?.writeText)
      await navigator.clipboard.writeText(hex);
    else {
      const input = el("textarea");
      input.value = hex;
      ($("detail").open ? $("detail") : document.body).append(input);
      input.select();
      const ok = document.execCommand("copy");
      input.remove();
      if (!ok) throw Error();
    }
    const toast = $("toast");
    ($("detail").open ? $("detail") : document.body).append(toast);
    toast.textContent = "已複製 " + hex;
    toast.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("on"), 1800);
    button?.animate([{ opacity: 0.4 }, { opacity: 1 }], {
      duration: reduced.matches ? 0 : 240,
    });
  } catch {
    window.prompt("複製色碼", hex);
  }
}
function chips(frame, showText) {
  return frame.colors.map((hex) => {
    const b = el("button", "chip", showText ? hex : "");
    b.style.backgroundColor = hex;
    b.style.color = ink(hex);
    b.title = "複製 " + hex;
    b.ariaLabel = b.title;
    b.onclick = () => {
      setTheme(frame.colors, hex);
      copy(hex, b);
    };
    return b;
  });
}
let groups = [],
  frames = [],
  playlist = [],
  activeIndex = 0,
  activeFrame = null,
  selected = null;
let playing = !reduced.matches,
  clock = null,
  heroVisible = true;
const reveal = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.add("visible");
      reveal.unobserve(target);
    }
  },
  { threshold: 0.04 },
);
function transport() {
  $("play").textContent = playing ? "Ⅱ" : "▷";
  $("play").ariaLabel = playing ? "暫停自動放映" : "繼續自動放映";
  clearInterval(clock);
  if (
    playlist.length &&
    playing &&
    heroVisible &&
    !document.hidden &&
    !$("detail").open
  ) {
    clock = setInterval(() => showSlide(activeIndex + 1), 9500);
  }
}
function pause() {
  playing = false;
  transport();
}
function showFrame(frame) {
  activeFrame = frame;
  const g = groups[frame.g],
    [artist, song] = titleParts(g.title);
  const parts = song.match(/^(.*?)(?:\s+)(\(.*|[A-Za-z].*)$/);
  $("screen-title").textContent =
    parts && /[\u3400-\u9fff]/.test(parts[1]) ? parts[1] : song.split(" (")[0];
  $("screen-subtitle").textContent = song
    .slice($("screen-title").textContent.length)
    .trim()
    .replace(/^\((.*)\)$/, "$1");
  $("hero-artist").textContent = artist;
  $("hero-frame").textContent = "FR. " + frame.n + "  /  取色對照";
  $("open-work").href = "#work-" + g.key;
  $("open-work").textContent = "看完整作品 · " + g.frames.length + " 格";
  const programme = $("programme");
  const slot = playlist.findIndex((item) => item.g === frame.g);
  [...programme.children].forEach((button, i) => {
    button.setAttribute("aria-current", String(i === slot));
    if (i === slot) {
      const offset =
        button.offsetLeft -
        programme.offsetLeft -
        (programme.clientWidth - button.clientWidth) / 2;
      programme.scrollTo({
        left: offset,
        behavior: reduced.matches ? "instant" : "smooth",
      });
    }
  });
  $("slide-num").textContent =
    slot >= 0
      ? String(slot + 1).padStart(2, "0") +
        " / " +
        String(playlist.length).padStart(2, "0")
      : "選映";
  project(frame, g.title + " · 影格 " + frame.n, (hex, b) => {
    pause();
    setTheme(frame.colors, hex);
    copy(hex, b);
  });
}
function showSlide(index, manual = false) {
  if (!playlist.length) return;
  activeIndex = (index + playlist.length) % playlist.length;
  const frame = playlist[activeIndex];
  if (manual) {
    pause();
    setTheme(frame.colors);
  } else if (document.documentElement.dataset.theme === "frame") {
    setTheme(frame.colors);
  }
  showFrame(frame);
}
$("prev").onclick = () => showSlide(activeIndex - 1, true);
$("next").onclick = () => showSlide(activeIndex + 1, true);
$("play").onclick = () => {
  playing = !playing;
  transport();
};
$("replay").onclick = () => {
  pause();
  replay();
};
$("reset-theme").onclick = resetTheme;
document.addEventListener("visibilitychange", transport);
new IntersectionObserver(([e]) => {
  heroVisible = e.isIntersecting;
  transport();
}).observe(document.querySelector(".hero"));
reduced.addEventListener("change", () => {
  playing = !reduced.matches;
  transport();
  replay();
});
function thumb(f, directory = "thumbs") {
  const img = new Image();
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  img.onload = () => img.classList.add("ready");
  img.src = imageURL(f, directory);
  return img;
}
function renderIndex() {
  const fam = $("family").value,
    q = clean($("query").value);
  const list = $("work-index");
  list.replaceChildren();
  reveal.disconnect();
  const result = groups.filter((g) =>
    g.frames.some(
      (f) =>
        (!fam || f.colors.some((c) => family(c) === fam)) &&
        (!q || clean(g.title + " " + f.colors.join(" ")).includes(q)),
    ),
  );
  result.forEach((g) => {
    const [artist, song] = titleParts(g.title);
    const link = el("a", "index-entry");
    link.href = "#work-" + g.key;
    const shots = el("span", "index-shots");
    if (g.coverFrame) {
      shots.classList.add("published-cover");
      shots.append(thumb(g.coverFrame, "covers"));
    } else {
      const indexes = new Set([
        0,
        Math.floor(g.frames.length * 0.48),
        g.frames.length - 1,
      ]);
      for (const i of indexes) shots.append(thumb(g.frames[i]));
    }
    const title = el("span", "index-text");
    title.append(el("span", "index-artist", artist), el("strong", "", song));
    link.append(shots, title, el("span", "total", g.frames.length + " 格"));
    list.append(link);
    reveal.observe(link);
  });
  $("results-count").textContent = result.length + " 首作品";
  if (!result.length)
    list.append(el("p", "no-results", "找不到相符的作品，請調整搜尋或色系。"));
}
$("family").onchange = $("query").oninput = renderIndex;
function renderWork(group) {
  const [artist, song] = titleParts(group.title);
  $("work-artist").textContent = artist;
  $("work-title").textContent = song;
  $("work-count").textContent = group.frames.length + " 張影格";
  const grid = $("grid");
  grid.replaceChildren();
  reveal.disconnect();
  for (const f of group.frames) {
    const open = el("button", "still");
    open.ariaLabel = "查看 " + song + " 影格 " + f.n;
    open.onclick = () => openDetail(f);
    open.append(thumb(f), el("span", "frame-no", "FR. " + f.n));
    grid.append(open);
    reveal.observe(open);
  }
}

function navigate() {
  const hash = location.hash;
  if (!groups.length) return;
  if ($("detail").open) $("detail").close();
  if (hash.startsWith("#work-")) {
    const g = groups.find((g) => "#work-" + g.key === hash);
    if (!g) return;
    $("index-view").hidden = true;
    $("work-view").hidden = false;
    pause();
    const f =
      activeFrame?.g === g.frames[0].g
        ? activeFrame
        : (g.coverFrame ?? g.frames[0]);
    setTheme(f.colors);
    showFrame(f);
    renderWork(g);
    requestAnimationFrame(() =>
      $("work-view").scrollIntoView({ behavior: "instant", block: "start" }),
    );
  } else if (!hash || hash === "#archive" || hash === "#home") {
    $("work-view").hidden = true;
    $("index-view").hidden = false;
    renderIndex();
  }
}
window.addEventListener("hashchange", navigate);
function openDetail(f) {
  selected = f;
  pause();
  setTheme(f.colors);
  showFrame(f);
  const g = groups[f.g],
    position = g.frames.indexOf(f);
  $("detail-img").alt = g.title + " · " + f.n;
  $("detail-img").src = imageURL(f);
  $("detail-id").textContent = "FR. " + f.n;
  $("detail-title").textContent = g.title;
  $("detail-colors").replaceChildren(...chips(f, true));
  $("original").href = imageURL(f, "cards");
  $("frame-position").textContent = position + 1 + " / " + g.frames.length;
  for (const id of ["frame-prev", "frame-next"])
    $(id).disabled = g.frames.length < 2;
  if (!$("detail").open) $("detail").showModal();
}
function stepDetail(offset) {
  if (!selected) return;
  const album = groups[selected.g].frames;
  openDetail(
    album[(album.indexOf(selected) + album.length + offset) % album.length],
  );
}
$("frame-prev").onclick = () => stepDetail(-1);
$("frame-next").onclick = () => stepDetail(1);
$("close").onclick = () => $("detail").close();
$("detail").addEventListener("close", () => {
  document.body.append($("toast"));
  transport();
});
$("detail").addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    stepDetail(e.key === "ArrowLeft" ? -1 : 1);
  }
});
let touchStart = null;
$("detail-img").addEventListener(
  "touchstart",
  (e) => {
    touchStart = e.touches[0].clientX;
  },
  { passive: true },
);
$("detail-img").addEventListener("touchend", (e) => {
  if (touchStart === null) return;
  const distance = e.changedTouches[0].clientX - touchStart;
  if (Math.abs(distance) > 60) stepDetail(distance < 0 ? 1 : -1);
  touchStart = null;
});
$("analyze").onclick = () => {
  $("detail").close();
  location.hash = "lab";
  useFrame(selected);
};
const labCanvas = $("canvas"),
  ctx = labCanvas.getContext("2d", {
    willReadFrequently: true,
    colorSpace: "srgb",
  });
let job = 0,
  worker = null;
function resetJob() {
  const id = ++job;
  worker?.terminate();
  worker = null;
  document.querySelectorAll(".fly").forEach((dot) => dot.remove());
  $("pins").replaceChildren();
  $("readings").replaceChildren();
  $("composition").replaceChildren();
  $("sample-count").textContent = "";
  $("apply-lab").hidden = true;
  $("status").textContent = "讀取影像…";
  return id;
}
function labError(msg) {
  $("status").textContent = msg;
  $("photo-wrap").hidden = true;
  document.querySelector(".empty").hidden = false;
  $("replace").hidden = true;
  $("source-name").textContent = "照片只在此瀏覽器內處理";
}
async function loadSource(url, name, revoke = false) {
  const id = resetJob();
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (id !== job) return;
    const scale = Math.min(
      1,
      1200 / Math.max(img.naturalWidth, img.naturalHeight),
    );
    labCanvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    labCanvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    ctx.drawImage(img, 0, 0, labCanvas.width, labCanvas.height);
    $("source-name").textContent =
      name + " · " + img.naturalWidth + " × " + img.naturalHeight;
    $("replace").hidden = false;
    document.querySelector(".empty").hidden = true;
    $("photo-wrap").hidden = false;
    const pixels = ctx.getImageData(
      0,
      0,
      labCanvas.width,
      labCanvas.height,
    ).data;
    $("status").textContent = "正在取樣及分群…";
    worker = new Worker(new URL("color-worker.js", import.meta.url));
    worker.onmessage = (e) => {
      if (id !== job) return;
      worker.terminate();
      worker = null;
      if (e.data.error) labError(e.data.error);
      else renderAnalysis(e.data);
    };
    worker.onerror = () => {
      if (id === job) {
        worker?.terminate();
        worker = null;
        labError("分析失敗，請重新選擇相片。");
      }
    };
    worker.postMessage(
      { pixels, width: labCanvas.width, height: labCanvas.height },
      [pixels.buffer],
    );
  } catch {
    if (id === job) labError("無法讀取檔案，請選擇瀏覽器可開啟的圖片。");
  } finally {
    if (revoke) URL.revokeObjectURL(url);
  }
}
function useFrame(f) {
  if (f) loadSource(imageURL(f), groups[f.g].title + " · " + f.n);
}
function useFile(file) {
  if (file) loadSource(URL.createObjectURL(file), file.name, true);
}
$("sample").onclick = () => useFrame(activeFrame);
$("choose").onclick = $("replace").onclick = () => $("file").click();
$("file").onchange = (e) => {
  useFile(e.target.files[0]);
  e.target.value = "";
};
for (const event of ["dragover", "dragenter"])
  $("drop").addEventListener(event, (e) => {
    e.preventDefault();
    $("drop").classList.add("over");
  });
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = (e) => {
  e.preventDefault();
  $("drop").classList.remove("over");
  useFile(e.dataTransfer.files[0]);
};
function animateOrigin(pin, well, hex, delay) {
  if (reduced.matches) return;
  const a = pin.getBoundingClientRect(),
    b = well.getBoundingClientRect();
  const dot = el("i", "fly");
  Object.assign(dot.style, {
    left: a.left + a.width / 2 - 7 + "px",
    top: a.top + a.height / 2 - 7 + "px",
    background: hex,
    opacity: "0",
  });
  document.body.append(dot);
  const anim = dot.animate(
    [
      { opacity: 0, transform: "translate(0,0)" },
      { opacity: 1, offset: 0.16 },
      {
        opacity: 1,
        transform:
          "translate(" +
          (b.left + b.width / 2 - a.left - a.width / 2) +
          "px," +
          (b.top + b.height / 2 - a.top - a.height / 2) +
          "px)",
      },
    ],
    { duration: 680, delay, easing: "ease-in-out" },
  );
  anim.onfinish = () => dot.remove();
  anim.oncancel = () => dot.remove();
}
function renderAnalysis({ colors, samples }) {
  $("status").textContent = colors.length + " 組代表色";
  $("sample-count").textContent = samples.toLocaleString() + " SAMPLES";
  const palette = colors.map((c) => c.hex);
  $("apply-lab").hidden = false;
  $("apply-lab").onclick = () => {
    pause();
    setTheme(palette);
  };
  const pairs = [];
  colors.forEach((c, i) => {
    const pin = el("button", "pin", i + 1);
    pin.ariaLabel = "定位 " + c.hex;
    pin.style.left = c.x * 100 + "%";
    pin.style.top = c.y * 100 + "%";
    pin.style.animationDelay = i * 100 + "ms";
    $("pins").append(pin);
    const part = el("button");
    part.style.flex = c.share;
    part.style.background = c.hex;
    part.title = "複製 " + c.hex;
    part.ariaLabel = part.title;
    part.onclick = () => {
      pause();
      setTheme(palette, c.hex);
      copy(c.hex, part);
    };
    $("composition").append(part);
    const row = el("div", "reading"),
      well = el("button", "well");
    well.style.background = c.hex;
    well.ariaLabel = "複製 " + c.hex;
    well.onclick = () => {
      pause();
      setTheme(palette, c.hex);
      copy(c.hex, well);
    };
    const data = el("div"),
      code = el("button", "code", c.hex + " ⧉");
    code.onclick = () => {
      pause();
      setTheme(palette, c.hex);
      copy(c.hex, code);
    };
    data.append(
      code,
      el("small", "", "L " + c.L.toFixed(1) + " · C " + c.C.toFixed(3)),
      el(
        "small",
        "",
        "黑字 " + c.black.toFixed(2) + ":1 / 白字 " + c.white.toFixed(2) + ":1",
      ),
    );
    const locate = el(
      "button",
      "locate",
      (100 * c.share).toFixed(1) + "%  ◎ " + (i + 1),
    );
    locate.ariaLabel = "查看第 " + (i + 1) + " 組取樣位置";
    const activate = () => {
      for (const p of pairs) {
        p.pin.classList.toggle("active", p.pin === pin);
        p.row.classList.toggle("active", p.row === row);
      }
      animateOrigin(pin, well, c.hex, 0);
    };
    locate.onclick = pin.onclick = activate;
    row.append(well, data, locate);
    $("readings").append(row);
    pairs.push({ pin, row, well, c });
  });
  requestAnimationFrame(() =>
    pairs.forEach(({ pin, well, c }, i) =>
      animateOrigin(pin, well, c.hex, 100 + i * 155),
    ),
  );
}
async function init() {
  const r = await fetch("archive.json");
  if (!r.ok) throw Error("Archive unavailable");
  groups = await r.json();
  groups.forEach((g, i) => {
    g.key = g.frames[0].id.split("-")[0];
    g.frames.forEach((f) => {
      f.g = i;
      frames.push(f);
    });
  });
  const published = groups
    .filter((g) => g.cover)
    .sort((a, b) => a.cover.order - b.cover.order);
  for (const g of published) {
    g.coverFrame = g.frames.find((frame) => frame.id === g.cover.id);
  }
  playlist = published.map((g) => g.coverFrame).filter(Boolean);
  if (!playlist.length) playlist = groups.map((g) => g.frames[0]);
  ["紅", "橙・啡", "黃", "綠", "青", "藍", "紫", "粉紅", "中性"].forEach((c) =>
    $("family").add(new Option(c, c)),
  );
  $("count").textContent =
    groups.length + " 首作品　/　" + frames.length + " 張精選色卡";
  for (const [index, f] of playlist.entries()) {
    const b = el("button");
    const [artist] = titleParts(groups[f.g].title);
    b.append(thumb(f), el("span", "", artist));
    b.onclick = () => showSlide(index, true);
    $("programme").append(b);
  }
  $("open-work").onclick = (e) => {
    if (location.hash === $("open-work").hash) {
      e.preventDefault();
      navigate();
    }
  };
  showSlide(0);
  renderIndex();
  navigate();
  transport();
}
init().catch((e) => {
  $("results-count").textContent = "典藏暫時無法載入，請重新整理。";
  console.error(e);
});
