// Новая пиксельная графика «Дерево» (решение владельца 22.12.2026: перерисовать всю игру в стиле пробного экрана).
// Каждый рисунок — 32×32 пикселя, рисуется кодом: объёмные пятна с освещением слева сверху, тона из «лесенок» цветов,
// тёмный контур в цвет соседнего пикселя. Фон (небо, дальний лес, дымка, земля) — отдельный холст на всё поле.
// Рисунки существ — в art-birds.js, art-beasts.js, значки — в art-icons.js; здесь общие помощники, дерево, растения и фон.

export const A = 32; // размер рисунка

// ---------- цвета ----------
export const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const R = (a) => a.map(hex);
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bay = (x, y) => (BAY[((y | 0) & 3) * 4 + ((x | 0) & 3)] + 0.5) / 16;
// тон из лесенки: rampF — ближайший, rampD — с шахматной сеткой между соседними
export function rampF(ramp, t) { t = clamp(t); return ramp[Math.round(t * (ramp.length - 1))]; }
export function rampD(ramp, t, x, y) { t = clamp(t); const f = t * (ramp.length - 1); let i = Math.floor(f); if (f - i > bay(x, y)) i++; return ramp[Math.min(ramp.length - 1, i)]; }
// мелкие ступени между тонами — мягче небо
export function smooth(ramp, k = 3) { const o = []; for (let i = 0; i < ramp.length - 1; i++) for (let j = 0; j < k; j++) o.push(mix(ramp[i], ramp[i + 1], j / k).map(Math.round)); o.push(ramp[ramp.length - 1]); return o; }

// ---------- шум (детерминированный) ----------
export function rng(seed) { let a = seed | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const PERM = (() => { const r = rng(9); return new Float32Array(1024).map(() => r()); })();
const h2 = (x, y) => PERM[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & 1023];
// py — период по y в узлах решётки (0 — без повтора): нужен, чтобы клетки ствола стыковались
export function vn2(x, y, py = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = (k) => (py ? ((k % py) + py) % py : k);
  const a = h2(xi, w(yi)), b = h2(xi + 1, w(yi)), c = h2(xi, w(yi + 1)), d = h2(xi + 1, w(yi + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 4, py = 0) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * vn2(x * f, y * f, py * f); n += a; a *= 0.5; f *= 2; } return s / n; }

// ---------- холст рисунка ----------
export function Spr(w = A, h = A) { return { w, h, px: new Array(w * h).fill(null) }; }
export function sset(s, x, y, c) { x = Math.round(x); y = Math.round(y); if (!c || x < 0 || y < 0 || x >= s.w || y >= s.h) return; s.px[y * s.w + x] = c; }
export function sget(s, x, y) { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= s.w || y >= s.h ? null : s.px[y * s.w + x]; }
// эллипс с объёмом: свет слева сверху; bias — светлее/темнее; rot — поворот (радианы)
export function sEl(s, cx, cy, rx, ry, ramp, bias = 0, rot = 0) {
  const co = Math.cos(rot), si = Math.sin(rot), m = Math.max(rx, ry) + 1;
  for (let y = Math.floor(cy - m); y <= cy + m; y++) for (let x = Math.floor(cx - m); x <= cx + m; x++) {
    const X = x + 0.5 - cx, Y = y + 0.5 - cy;
    const dx = (X * co + Y * si) / rx, dy = (-X * si + Y * co) / ry, d = dx * dx + dy * dy;
    if (d > 1) continue;
    const nz = Math.sqrt(1 - d);
    const lx = X / Math.max(rx, ry), ly = Y / Math.max(rx, ry);
    sset(s, x, y, rampF(ramp, 0.45 + (-0.5 * lx - 0.6 * ly + 0.4 * nz) * 0.55 + bias));
  }
}
// многоугольник одним тоном или с плавным светом сверху (ramp)
export function sPoly(s, pts, ramp, bias = 0) {
  const ys = pts.map((p) => p[1]), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  const xs = pts.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  for (let y = y0; y <= y1; y++) {
    const cuts = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      const yy = y + 0.5;
      if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) cuts.push(ax + ((yy - ay) / (by - ay)) * (bx - ax));
    }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = Math.ceil(cuts[k] - 0.5); x < cuts[k + 1] - 0.5; x++) {
      const t = Array.isArray(ramp[0]) ? rampF(ramp, 0.75 - ((y - y0) / Math.max(1, y1 - y0)) * 0.4 - ((x - x0) / Math.max(1, x1 - x0)) * 0.2 + bias) : ramp;
      sset(s, x, y, t);
    }
  }
}
// линия толщиной w (концы круглые), тон из ramp по свету
export function sLine(s, x0, y0, x1, y1, w, ramp, bias = 0) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    if (w <= 1.2) sset(s, x, y, Array.isArray(ramp[0]) ? rampF(ramp, 0.5 + bias) : ramp);
    else sEl(s, x, y, w / 2, w / 2, Array.isArray(ramp[0]) ? ramp : [ramp], bias);
  }
}
export function sDot(s, x, y, c) { sset(s, x, y, c); }
// тёмный контур снаружи: цвет соседа, затемнённый
export function outline(s, k = 0.72) {
  const o = s.px.slice();
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    if (s.px[y * s.w + x]) continue;
    let n = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { n = sget(s, x + dx, y + dy); if (n) break; }
    if (n) o[y * s.w + x] = mix(n, [16, 10, 12], k).map(Math.round);
  }
  s.px = o;
  return s;
}
// положить b поверх a
export function over(a, b, dx = 0, dy = 0) { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const c = b.px[y * b.w + x]; if (c) sset(a, x + dx, y + dy, c); } return a; }
export function flipX(s) { const o = Spr(s.w, s.h); for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) o.px[y * s.w + x] = s.px[y * s.w + s.w - 1 - x]; return o; }
export const DARK = hex('#120c0a');

// ---------- палитры ----------
export const P = {
  BARK: R(['#1f1512', '#33231a', '#4a3223', '#664630', '#86603f', '#a57d54']),
  BARK_OLD: R(['#1c1410', '#2e2018', '#43301f', '#5c4630', '#7a6246', '#97805e']),
  BROWN: R(['#3b2a1f', '#5c4330', '#7f6046', '#a3825f', '#c4a47c']),
  ORANGE: R(['#8a3417', '#c4561f', '#e87b33', '#f6a65a']),
  CREAM: R(['#a8957a', '#d9c9a8', '#efe3c8', '#fbf5e6']),
  RUST: R(['#4a2414', '#7a3a1c', '#a9542a', '#cf7a40', '#e8a066']),
  TAIL: R(['#5a2a14', '#8f4520', '#c0642c', '#e08a45', '#f2b578']),
  NUT: R(['#3e2816', '#6b4626', '#9a6a3a', '#c4945a']),
  BLACK: R(['#141218', '#25222b', '#3c3842', '#5a5560', '#7d7884']),
  WHITE: R(['#9a978f', '#c8c4b8', '#e6e2d6', '#fbf9f2']),
  GREY: R(['#2e3138', '#4a4e57', '#6b707a', '#9096a0', '#bcc1c8']),
  RED: R(['#5a0f12', '#8f1a18', '#c42a22', '#e8503e', '#f6866e']),
  GREEN: R(['#1f3a14', '#2c4a1a', '#4f7a24', '#7aa83a', '#a8d063', '#d2ec96']),
  YELLOW: R(['#6b4a10', '#a8781a', '#d9a72a', '#f2cf48', '#fbeb8e']),
  BLUE: R(['#16284a', '#24447a', '#3a68a8', '#5e94d0', '#9cc6ee']),
  PURPLE: R(['#2a1838', '#4b2f6e', '#7c55a8', '#a585cc', '#cdb6e6']),
  PINK: R(['#7a2e44', '#b84a66', '#e07890', '#f4a8b8', '#fcd6de']),
  TWIG: R(['#2e2216', '#4f3b26', '#71563a', '#937656', '#b4977a']),
  SOIL: R(['#1e150f', '#2c1f16', '#3c2b1e', '#4e3926', '#634a31']),
  STONE: R(['#2a2a2e', '#45464c', '#66686e', '#8c8e92', '#b6b7b8']),
  ICE: R(['#3a5c7a', '#6a92b4', '#a4c6e0', '#d6eaf6', '#ffffff']),
  SNOW: R(['#8ea4bc', '#b8c8da', '#dce6f0', '#f4f8fc', '#ffffff']),
  FIRE: R(['#5a1408', '#a8280c', '#e0541a', '#f5932a', '#fcd257', '#fff6c0']),
};
// листва по сезонам: несколько лесенок на сезон — кроны пёстрые
export const LEAF = {
  spring: [R(['#1f3a16', '#2f5a1e', '#4a8a2a', '#76b43a', '#a6d85a', '#d6f08e']), R(['#24401a', '#386a24', '#5a9a32', '#86c246', '#b4e06c', '#e0f6a6'])],
  summer: [R(['#122a12', '#1d4018', '#2c5e20', '#3f7e2a', '#5e9e36', '#8cc24e']), R(['#16301a', '#224a22', '#346a2a', '#4c8a34', '#72aa42', '#a2cc62'])],
  autumn: [R(['#4a1d14', '#7a2c17', '#a8441c', '#cf6a26', '#e8953a', '#f3c35e']), R(['#3e1418', '#68201e', '#922f22', '#b8452a', '#d5683a', '#e99555']), R(['#4f3315', '#7d5419', '#ab7a22', '#d3a332', '#ecc94f', '#f8e88a'])],
  winter: [R(['#24302e', '#34463e', '#4a6052', '#6a8070', '#a8bcb4', '#e8f0f4'])],
};
// фон по сезонам
const SCENE = {
  spring: { sky: ['#5f8fb8', '#7ea8cc', '#a2c2da', '#c6dae2', '#e2ecdc', '#f2f2d8'], haze: '#e4ecd8', sun: '#fffbe0', far: '#7f9aa8', mid: '#5f8466', accent: '#e8a8bc', ground: ['#86a04e', '#6c8a3c', '#56702e', '#3f5424', '#2c3c1a'], litter: 'spring' },
  summer: { sky: ['#3a78bc', '#5294d0', '#76b0de', '#a2cce6', '#cfe4ea', '#eef2e0'], haze: '#dfeee6', sun: '#fffcd8', far: '#6a8ca0', mid: '#3f6e46', accent: '#d8c45a', ground: ['#7a9a3e', '#62842e', '#4c6a24', '#38521c', '#283c14'], litter: 'summer' },
  autumn: { sky: ['#34506a', '#4b6a86', '#6c879c', '#93a3a8', '#bdb6a2', '#ddc39c', '#ecd2a4'], haze: '#dcc6a2', sun: '#fff1c8', far: '#5d6f78', mid: '#4e5c4c', accent: '#b06a33', ground: ['#7a6844', '#66543a', '#52422c', '#3d3020', '#2c2218'], litter: 'autumn' },
  winter: { sky: ['#56688a', '#71849e', '#909eb2', '#b0bac6', '#ccd2da', '#e2e4e8'], haze: '#dde2ea', sun: '#fdf8ec', far: '#7a8898', mid: '#5c6a78', accent: '#f4f8fc', ground: ['#e8eef6', '#d2dcea', '#b6c4d8', '#93a4bc', '#6e8098'], litter: 'winter' },
};

// ---------- реестр рисунков ----------
const ART = {};
export function register(obj) { Object.assign(ART, obj); }

// Рисунок по имени → холст 32×32 или null. Имена с добавками:
//   trunk3, trunk3L, trunk3R, trunk3LR — клетка ствола ряда 3 с отростками к веткам; trunkBark3 — кора на ряду 3;
//   branchL0 / branchR2 — ветка слева/справа, номер — сколько клеток от ствола;
//   leafTop, leafTopAutumn, leafBottomWinter#2 — лист сверху/снизу, сезон, вариант.
export function artSprite(name) {
  let m;
  if ((m = /^trunk(\d+)(L?)(R?)$/.exec(name))) return trunkTile(+m[1], !!m[2], !!m[3]);
  if ((m = /^trunkBark(\d+)$/.exec(name))) return barkTile(+m[1]);
  if ((m = /^branch([LR])(\d+)$/.exec(name))) return branchTile(m[1], +m[2]);
  if ((m = /^leaf(Top|Bottom)(Autumn|Winter|Summer|Spring)?(?:#(\d))?$/.exec(name))) return leafTile(m[1] === 'Top', (m[2] || 'Spring').toLowerCase(), +(m[3] || 0));
  const f = ART[name];
  if (!f) return null;
  return f();
}
// Шевеление на поле (tree-v29): рисунок name~1, name~2… — кадры; IDLE[name] = { seq: [0,1,0,2…], ms } — порядок кадров
// и длительность кадра. Кадр 0 — сам рисунок. Нет записи — существо стоит.
const IDLE = {};
export function registerIdle(obj) { Object.assign(IDLE, obj); }
export function idleFrame(name, time, seed = 0) {
  const d = IDLE[name];
  if (!d || !time) return name;
  const k = d.seq[Math.floor(time / d.ms + seed * 7.31) % d.seq.length];
  return k ? `${name}~${k}` : name;
}
export function hasArt(name) { return !!ART[name] || /^(trunk\d|trunkBark\d|branch[LR]\d|leaf(Top|Bottom))/.test(name); }

// ---------- дерево ----------
const halfW = (row) => 9.6 - (row - 1) * 0.42; // полуширина ствола в ряду (1 — нижний)
function barkPx(s, x, y, l) { sset(s, x, y, rampD(P.BARK, l, x, y)); }
function trunkTile(row, L, R_) {
  const s = Spr();
  const hwB = halfW(row), hwT = halfW(row + 1);
  // отростки к веткам: толщина как у начала ветки
  const stub = (dir) => {
    const th = branchTh(0) + 1.5;
    for (let x = 16; dir < 0 ? x >= 0 : x < 32; x += dir) for (let y = Math.floor(16 - th / 2 - 2); y <= 16 + th / 2 + 2; y++) {
      const d = Math.abs(x - 16) / 16; // 0 у ствола, 1 у края
      const t = th / 2 + (1 - d) * (1 - d) * 4; // плавное расширение у ствола
      const yy = y + 0.5 - 15.5;
      if (yy < -t || yy > t * 0.8) continue;
      barkPx(s, x, y, 0.62 - (yy / t) * 0.32 + (vn2(x * 0.7, y * 0.7) - 0.5) * 0.35 + (yy < -t + 1.2 ? 0.15 : 0));
    }
  };
  if (L) stub(-1);
  if (R_) stub(1);
  for (let y = 0; y < 32; y++) {
    const hw = hwT + (hwB - hwT) * ((y + 0.5) / 32);
    for (let x = 0; x < 32; x++) {
      const u = (x + 0.5 - 16) / hw;
      if (Math.abs(u) > 1) continue;
      let l = 0.62 - 0.46 * u;
      l += (fbm(x * 0.9, y * 0.0625 + row * 2, 3, 2) - 0.5) * 0.75; // продольные борозды, по y — повтор каждые 32 пикселя
      if (vn2(x * 0.6 + row * 7, y * 0.4 + row * 13) > 0.83) l -= 0.32; // трещины
      if (u < -0.74) l += 0.16;
      if (u > 0.8) l -= 0.24;
      barkPx(s, x, y, l);
    }
  }
  return s;
}
// кора поверх ствола: крупные пластины с глубокими трещинами
function barkTile(row) {
  const s = Spr();
  const hwB = halfW(row), hwT = halfW(row + 1); // как у ствола: та же сужающаяся линия, кора шире не больше чем на пол-пикселя
  for (let y = 0; y < 32; y++) {
    const hwTrunk = hwT + (hwB - hwT) * ((y + 0.5) / 32);
    for (let x = 0; x < 32; x++) {
      const side = x + 0.5 < 16 ? 0 : 1;
      const hw = hwTrunk + 0.12 + vn2(y * 0.45 + side * 7.3, row * 3 + side * 5) * 0.36; // чуть неровный край
      const u = (x + 0.5 - 16) / hw;
      if (Math.abs(u) > 1) continue;
      const plate = vn2(x * 0.32 + 3, y * 0.18 + row * 5);
      const crack = Math.abs(fbm(x * 0.35 + 11, y * 0.09 + row * 3, 2) - 0.5) < 0.05 || (y + Math.round(x * 0.3)) % 11 === 0;
      let l = 0.55 - 0.4 * u + (plate - 0.5) * 0.5;
      if (crack) l = 0.05;
      sset(s, x, y, rampD(P.BARK_OLD, l, x, y));
    }
  }
  return s;
}
const branchTh = (d) => Math.max(3.2, 8 - d * 1.25); // толщина ветки в d клетках от ствола
function branchTile(side, k) {
  const s = Spr();
  const r = rng(side === 'L' ? 100 + k : 200 + k);
  const dist = (x) => (side === 'R' ? k + (x + 0.5) / 32 : k + (31.5 - x) / 32);
  const midY = (x) => 15.5 + Math.sin(dist(x) * Math.PI * 2) * 1.1; // лёгкий изгиб, на стыках — 15.5
  // веточка вверх
  const tx = side === 'R' ? 18 + r() * 6 : 14 - r() * 6;
  const dir = side === 'R' ? 1 : -1;
  sLine(s, tx, midY(tx) - 2, tx + dir * 5, midY(tx) - 9, 1.6, P.BARK, 0.15);
  sLine(s, tx + dir * 5, midY(tx) - 9, tx + dir * 7, midY(tx) - 12, 1, P.BARK, 0.1);
  for (let x = 0; x < 32; x++) {
    const th = branchTh(dist(x)), c = midY(x);
    for (let y = Math.floor(c - th / 2 - 1); y <= c + th / 2 + 1; y++) {
      const yy = (y + 0.5 - c) / (th / 2);
      if (Math.abs(yy) > 1) continue;
      let l = 0.6 - yy * 0.38 + (vn2(x * 0.5 + k * 32, y * 0.9) - 0.5) * 0.35;
      if (yy < -0.65) l += 0.14;
      barkPx(s, x, y, l);
    }
  }
  return s;
}
// пучок листьев: много мелких листочков, освещённых слева сверху
const LEAF_SH = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], [[0, 0], [1, 1], [1, 0]], [[0, 1], [1, 0], [1, 1], [2, 0]]];
export function clump(s, cx, cy, rx, ry, ramps, seed, shift = 0, dens = 1.1) {
  const r = rng(seed), n = Math.round(rx * ry * dens * 1.2), arr = [];
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, rr = Math.sqrt(r());
    const px = cx + Math.cos(a) * rr * rx, py = cy + Math.sin(a) * rr * ry;
    const nx = (px - cx) / rx, ny = (py - cy) / ry;
    arr.push({ px, py, l: 0.5 + (-0.55 * nx - 0.8 * ny) * 0.42 + (r() - 0.5) * 0.28 + shift + rr * 0.06, sh: LEAF_SH[(r() * LEAF_SH.length) | 0], ramp: ramps[(r() * ramps.length) | 0] });
  }
  arr.sort((a, b) => a.l - b.l);
  for (const lf of arr) lf.sh.forEach(([dx, dy], k) => sset(s, lf.px + dx, lf.py + dy, rampF(lf.ramp, lf.l + (k === 0 ? 0.12 : 0))));
}
function leafTile(top, season, v) {
  const s = Spr();
  const ramps = LEAF[season] || LEAF.spring;
  const seed = (top ? 1 : 2) * 100 + v * 7 + season.length;
  if (top) clump(s, 17, 7, 12, 6.5, ramps, seed, 0.02);
  else clump(s, 15, 24.5, 12, 6.5, ramps, seed, -0.06);
  if (season === 'winter') { // иней на верхушках листочков
    for (let y = 1; y < 31; y++) for (let x = 0; x < 32; x++) if (sget(s, x, y) && !sget(s, x, y - 1) && (x * 7 + y * 3) % 3) sset(s, x, y, P.SNOW[3]);
  }
  return outline(s, 0.6);
}

// ---------- растения и предметы на земле (остальное — в отдельных файлах) ----------
register({
  root() {
    const s = Spr();
    const hw0 = halfW(1);
    for (let y = 0; y < 14; y++) {
      const f = y / 13, hw = hw0 + f * f * 8;
      for (let x = 0; x < 32; x++) {
        const u = (x + 0.5 - 16) / hw;
        if (Math.abs(u) > 1) continue;
        let l = 0.62 - 0.46 * u + (fbm(x * 0.9, y * 0.0625 + 2, 3, 2) - 0.5) * 0.75;
        if (u < -0.74) l += 0.16;
        if (u > 0.8) l -= 0.24;
        barkPx(s, x, y, l);
      }
    }
    // корни по земле и в землю
    for (const [x0, dx, dy, w] of [[8, -1, 0.35, 3.4], [11, -1, 0.7, 2.8], [24, 1, 0.3, 3.4], [21, 1, 0.8, 2.6], [16, 0.2, 1, 3]]) {
      let x = x0, y = 11;
      for (let i = 0; i < 14; i++) {
        const ww = w * (1 - i / 16);
        for (let yy = -ww / 2; yy <= ww / 2; yy++) barkPx(s, x, y + yy, 0.5 - yy / (ww + 1) * 0.4 - i * 0.02);
        x += dx; y += dy;
      }
    }
    return s;
  },
  snowCap() { // снег на ветке
    const s = Spr();
    for (let x = 0; x < 32; x++) { const h = 2 + Math.round(vn2(x * 0.3, 1) * 2.5); for (let k = 0; k < h; k++) sset(s, x, 11 - k, rampF(P.SNOW, 0.55 + k * 0.15)); }
    return s;
  },
  snowLeaf() { // снег на листьях сверху
    const s = Spr();
    for (let x = 6; x < 29; x++) { const h = 1 + Math.round(vn2(x * 0.35, 4) * 2.5); for (let k = 0; k < h; k++) sset(s, x, 3 - k, rampF(P.SNOW, 0.55 + k * 0.15)); }
    return s;
  },
  snowTop() { // шапка снега на верхушке ствола — рисуется в клетке над ней
    const s = Spr();
    const hw = halfW(11) + 1.5;
    for (let x = Math.floor(16 - hw); x <= 16 + hw; x++) { const h = 2 + Math.round((1 - Math.abs(x - 16) / hw) * 3); for (let k = 0; k < h; k++) sset(s, x, 31 - k, rampF(P.SNOW, 0.5 + k * 0.12)); }
    return outline(s, 0.35);
  },
  hollow() {
    const s = Spr();
    for (let y = -7; y <= 7; y++) for (let x = -5; x <= 5; x++) {
      const d = (x / 4.6) ** 2 + (y / 6.6) ** 2;
      if (d > 1) continue;
      let c = d > 0.62 ? (y > 0 ? P.BARK[5] : y < -2 ? P.BARK[0] : P.BARK[3]) : y < -3 ? hex('#070403') : hex('#140b07');
      sset(s, 16 + x, 14 + y, c);
    }
    return s;
  },
  bush() { return bushArt(false); },
  bushBitten() { return bushArt(true); },
  grass() {
    const s = Spr(), r = rng(31);
    for (let i = 0; i < 26; i++) {
      const x = 3 + r() * 26, h = 6 + r() * 13, lean = (r() - 0.5) * 6;
      for (let k = 0; k < h; k++) sset(s, x + (lean * k) / h, 30 - k, rampF(P.GREEN, 0.25 + (k / h) * 0.65 + (r() - 0.5) * 0.15));
    }
    return outline(s, 0.6);
  },
  nut() {
    const s = Spr();
    sEl(s, 16, 19, 7.5, 8.5, P.NUT);
    sEl(s, 16, 11, 8.5, 4.2, R(['#2e1c0e', '#4f3418', '#6e4c26', '#8e6a3a']), 0.05);
    for (let x = 9; x < 24; x += 2) sset(s, x, 12 + (x % 4 ? 1 : 0), hex('#2e1c0e'));
    sLine(s, 16, 7, 17, 4, 2, P.TWIG);
    sset(s, 13, 17, P.NUT[3]); sset(s, 13, 18, P.NUT[3]);
    return outline(s);
  },
  flower() {
    const s = Spr(), r = rng(41);
    sLine(s, 16, 30, 16, 14, 2, P.GREEN, 0.05);
    sEl(s, 11, 23, 4, 1.8, P.GREEN, 0.05, -0.5);
    sEl(s, 21, 21, 4, 1.8, P.GREEN, 0.05, 0.5);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; sEl(s, 16 + Math.cos(a) * 4.6, 10 + Math.sin(a) * 4.2, 3.4, 2.6, P.PINK, 0.05, a); }
    sEl(s, 16, 10, 2.6, 2.6, P.YELLOW, 0.1);
    void r;
    return outline(s);
  },
});
function bushArt(bitten) {
  const s = Spr();
  const ramps = [P.GREEN, R(['#1d3418', '#2e5022', '#44702c', '#62923a', '#8ab452', '#bcd88a'])];
  clump(s, 16, 21, 14.5, 9.5, ramps, 55, 0, 1.05);
  for (const [x, y] of [[9, 18], [20, 22], [14, 25], [24, 17]]) { sEl(s, x, y, 1.4, 1.4, P.RED, 0.15); }
  if (bitten) for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if ((x - 27) ** 2 + (y - 13) ** 2 < 40 || (x - 20.5) ** 2 + (y - 10) ** 2 < 16) s.px[y * 32 + x] = null;
  return outline(s, 0.65);
}

// ---------- фон поля ----------
// Небо с шахматной сеткой, солнце в дымке, два ряда дальнего леса, деревья по бокам, земля с листвой и полоса под ней.
// Рисуется один раз на сезон в низком разрешении (32 пикселя на клетку), потом растягивается на поле.
const sceneCache = new Map();
export function clearArtCache() { sceneCache.clear(); }
export function sceneCanvas(season, cols, rows) {
  const key = `${season}:${cols}:${rows}`;
  if (sceneCache.has(key)) return sceneCache.get(key);
  const W = cols * A, H = Math.round((rows + 0.5) * A), GY = (rows - 1) * A;
  const sc = SCENE[season] || SCENE.spring;
  const sky = smooth(R(sc.sky)), haze = hex(sc.haze), ground = R(sc.ground);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  const img = g.createImageData(W, H), b = img.data;
  const put = (x, y, col) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; b[i] = col[0]; b[i + 1] = col[1]; b[i + 2] = col[2]; b[i + 3] = 255; };
  const get = (x, y) => { const i = (y * W + x) * 4; return [b[i], b[i + 1], b[i + 2]]; };
  const r = rng(season.length * 17 + 3);
  // небо
  const sun = { x: W * 0.78, y: GY - A * 2.2 };
  for (let y = 0; y < GY + 8; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - sun.x, (y - sun.y) * 1.2), glow = Math.max(0, 1 - d / (A * 3));
    let col = rampD(sky, y / (GY + 4) + glow * glow * 0.3, x, y);
    const cl = fbm(x * 0.022 + season.length, y * 0.1, 4);
    if (y > A * 0.6 && y < GY - A * 3 && cl > 0.58) col = mix(col, mix(haze, [255, 255, 255], 0.3), clamp((cl - 0.58) * 3) * 0.45 * (bay(x, y) > 0.3 ? 1 : 0.6));
    if (d < 10) col = mix(col, hex(sc.sun), d < 8 ? 0.85 : bay(x, y) > 0.5 ? 0.55 : 0.3);
    put(x, y, col);
  }
  // дальний лес, два ряда
  const line = (baseY, amp, scl, off, col, hk, acc, ak) => {
    for (let x = 0; x < W; x++) {
      const top = baseY - fbm(x * scl + off, 0.5, 4) * amp - vn2(x * 0.4 + off, 7) * 4;
      for (let y = Math.floor(top); y < GY + 8; y++) {
        const n = fbm(x * 0.18 + off, y * 0.18, 3);
        let cc = mix(col, [0, 0, 0], (0.5 - n) * 0.35 + (y - top) / 300);
        if (acc && fbm(x * 0.09 + off * 2, y * 0.09 + 5, 3) > 0.56 && n > 0.45) cc = mix(cc, acc, ak);
        if (season === 'winter' && y - top < 2.5 && bay(x, y) > 0.3) cc = mix(cc, [250, 252, 255], 0.6);
        put(x, y, mix(cc, haze, hk * (1 - clamp((y - top) / 90) * 0.35)));
      }
    }
  };
  line(GY - A * 1.7, A * 1.4, 0.035, 0, hex(sc.far), 0.6, season === 'autumn' ? hex('#c08a5a') : null, 0.3);
  line(GY - A * 0.9, A * 1.0, 0.05, 40, hex(sc.mid), 0.4, hex(sc.accent), season === 'winter' ? 0.25 : 0.55);
  // деревья среднего плана по краям, в дымке
  const midTree = (x0, h, sz) => {
    const tr = Spr(W, H);
    for (let y = GY - h; y < GY + 4; y++) for (let dx = -1; dx <= 1; dx++) sset(tr, x0 + dx, y, P.BARK[dx < 0 ? 3 : 1]);
    if (season === 'winter') {
      for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.2, y0 = GY - h + r() * h * 0.5; sLine(tr, x0, y0, x0 + Math.cos(a) * 14 * sz, y0 + Math.sin(a) * 14 * sz, 1, P.BARK[2]); }
    } else for (let i = 0; i < 6; i++) clump(tr, x0 + (r() - 0.5) * 26 * sz, GY - h - 4 + (r() - 0.3) * 22 * sz, (7 + r() * 6) * sz, (6 + r() * 5) * sz, LEAF[season], 300 + i + x0, -0.05, 1);
    for (let i = 0; i < tr.px.length; i++) if (tr.px[i]) put(i % W, (i / W) | 0, mix(tr.px[i], haze, 0.42));
  };
  midTree(A * 0.4, A * 1.3, 1);
  midTree(W - A * 0.45, A * 1.5, 1.05);
  midTree(W - A * 1.4, A * 0.7, 0.6);
  // земля: верх — трава или листва, ниже — разрез почвы
  for (let y = GY - 4; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = GY - 3 + vn2(x * 0.3, 1) * 4;
    if (y < edge) continue;
    let col;
    if (y < GY + 7) col = rampD(ground, (y - GY + 4) / 14 + (fbm(x * 0.2, y * 0.35, 3) - 0.5) * 0.6, x, y);
    else if (y < GY + A) col = rampD(P.SOIL, 0.85 - (y - GY) / A * 0.5 + (fbm(x * 0.25, y * 0.25, 3) - 0.5) * 0.6, x, y);
    else col = rampD(P.SOIL, 0.22 + (fbm(x * 0.25, y * 0.25, 3) - 0.5) * 0.4, x, y);
    if (y >= GY + 7 && vn2(x * 0.5, y * 0.5) > 0.86) col = rampF(P.STONE, 0.3 + vn2(x, y) * 0.3); // камешки
    put(x, y, mix(col, haze, clamp(1 - (y - GY + 4) / 12) * 0.25));
  }
  // опавшие листья, цветы, травинки на поверхности
  const lit = sc.litter;
  for (let i = 0; i < W * 1.4; i++) {
    const x = r() * W, y = GY - 3 + r() * 10;
    if (lit === 'autumn' || (lit !== 'winter' && r() < 0.2)) {
      const ramp = LEAF.autumn[(r() * 3) | 0];
      put(x, y, rampF(ramp, 0.3 + r() * 0.5)); put(x + 1, y, rampF(ramp, 0.25 + r() * 0.4));
    } else if (lit === 'winter') {
      if (r() < 0.3) put(x, y, P.SNOW[4]);
    } else {
      const k = r();
      if (k < 0.12) put(x, y - 1, lit === 'spring' ? P.PINK[3] : P.YELLOW[3]);
      else { const h = 1 + (r() * 3) | 0; for (let j = 0; j < h; j++) put(x, y - j, rampF(P.GREEN, 0.5 + j * 0.15)); }
    }
  }
  // виньетка по верхним углам
  for (let y = 0; y < GY; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - W / 2) / (W * 0.62), (y - GY * 0.6) / (GY * 0.75));
    if (d > 0.85) put(x, y, mix(get(x, y), [20, 14, 18], clamp((d - 0.85) * 1.1) * (bay(x, y) > 0.2 ? 1 : 0.7)));
  }
  g.putImageData(img, 0, 0);
  sceneCache.set(key, c);
  return c;
}
