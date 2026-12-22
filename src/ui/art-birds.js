// Рисунки птиц, летунов, яиц, гнезда и улья — новая графика 32×32 (22.12.2026). Мордой вправо.
import { register, registerIdle, Spr, sset, sget, sEl, sPoly, sLine, outline, R, P, DARK, hex, rampF, rng, mix } from './art.js';

const CROW = R(['#0c0c14', '#181a28', '#262c44', '#38466a', '#5e76a2']);
const OWL = R(['#3a2614', '#5e4024', '#86603a', '#a8845a', '#ccb08a']);
const EAGLE = R(['#24140a', '#3e2614', '#5e3c20', '#7e5630', '#a07648']);
const HONEY = R(['#5a3a10', '#8a5e1a', '#c08a2a', '#e2b448', '#f4d880']);
const WING = R(['#7f9fb8', '#a8c8de', '#d2e6f4', '#f2f9fe']);
const BEAK = hex('#3a3430');

// полосы поверх уже нарисованного: красит только занятые пиксели в полосе
function bands(s, test, ramp) {
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (sget(s, x, y) && test(x, y)) sset(s, x, y, rampF(ramp, 0.35 + ((32 - y) / 32) * 0.3));
}
function feet(s, xs, y, c) { for (const x of xs) { sset(s, x, y, c); sset(s, x, y + 1, c); sset(s, x + 1, y + 1, c); sset(s, x - 1, y + 1, c); } }

// положение крыла по кадрам: [cx, cy, rx, ry, поворот] — сложено / вверх / вниз
const wingF = (w, f) => w[f] || w[0];
// раскрытое крыло в полёте (23.12.2026): кадр 3 — поднято над спиной, 4 — опущено под брюхо; [cx, cy, rx, ry, поворот]
function flyWing(s, f, ramp, up, down, tip) {
  const [cx, cy, rx, ry, a] = f === 3 ? up : down;
  const w = Spr();
  sEl(w, cx, cy, rx, ry, ramp, 0.05, a);
  const c = Math.cos(a), n = Math.sin(a);
  for (const [k, d] of [[-0.75, 0.25], [-0.45, 0.45], [-0.15, 0.5]]) { // маховые перья — тёмные штрихи к концу крыла
    const x = cx + c * rx * k - n * ry * d, y = cy + n * rx * k + c * ry * d;
    sLine(w, x, y, x - c * 2.2, y - n * 2.2, 1, tip);
  }
  outline(w, 0.6);
  for (let i = 0; i < w.px.length; i++) if (w.px[i]) s.px[i] = w.px[i];
}
// покачивание: ряд p0 стоит на месте, ряд p1 сдвинут на a пикселей, между ними плавно
export function sway(s, a, p0, p1) {
  const o = Spr(s.w, s.h);
  for (let y = 0; y < s.h; y++) {
    const k = Math.max(0, Math.min(1, (y - p0) / (p1 - p0)));
    const dx = Math.round(a * k);
    for (let x = 0; x < s.w; x++) { const c = s.px[y * s.w + x]; if (c) sset(o, x + dx, y, c); }
  }
  return o;
}

function bird(f = 0) {
  const s = Spr();
  sEl(s, 7, 21, 6, 2.2, P.BLUE, -0.1, 0.45); // хвост
  sEl(s, 14, 18.5, 8, 6.5, P.BLUE);
  sEl(s, 17.5, 20.5, 5.5, 4.8, P.YELLOW, 0.05);
  const w = wingF([[11.5, 17.5, 5.5, 3.4, 0.25], [10.5, 14.6, 5.2, 3.8, -0.55], [11.5, 19.2, 5.5, 3.3, 0.6]], f);
  if (f < 3) {
    sEl(s, w[0], w[1], w[2], w[3], P.BLUE, -0.15, w[4]); // крыло
    sLine(s, 8 + (w[0] - 11.5), 16.5 + (w[1] - 17.5), 14 + (w[0] - 11.5), 15.5 + (w[1] - 17.5), 1, P.WHITE[2]);
  }
  sEl(s, 20.5, 11, 5.5, 5, P.BLUE, 0.05);
  sEl(s, 21.8, 12.5, 3.3, 2.4, P.WHITE, 0.15);
  for (let x = 17; x <= 25; x++) sset(s, x, 10.6 + (x - 17) * 0.1, P.BLACK[1]); // полоска через глаз
  sset(s, 22.5, 10.5, DARK); sset(s, 22, 9.6, P.WHITE[3]);
  sset(s, 26, 12, BEAK); sset(s, 27, 12, BEAK); sset(s, 26, 13, BEAK);
  feet(s, [15, 19], 25, P.GREY[1]);
  outline(s);
  if (f >= 3) flyWing(s, f, P.BLUE, [9.5, 10, 9, 3.6, 0.95], [10, 23, 8.5, 3.6, -0.95], P.WHITE[2]);
  return s;
}

function eagle(f = 0) {
  const s = Spr();
  sPoly(s, [[4, 26], [11, 22], [12, 27], [6, 30]], P.WHITE); // белый хвост
  sEl(s, 14.5, 19.5, 10, 8, EAGLE);
  const w = wingF([[11, 18.5, 8.5, 5.5, 0.35], [10.5, 15.2, 8.4, 5.8, -0.45], [11, 21, 8.3, 5, 0.75]], f);
  const wy = w[1] - 18.5, wx = w[0] - 11;
  if (f < 3) sEl(s, w[0], w[1], w[2], w[3], EAGLE, -0.12, w[4]); // крыло
  if (f < 3) for (let i = 0; i < 4; i++) sLine(s, 6 + i * 3 + wx, 20 + i * 0.5 + wy, 8 + i * 3 + wx, 23 + i * 0.4 + wy * (f === 1 ? 0.4 : 1), 1, EAGLE[0]);
  sEl(s, 17.5, 9.5, 6.5, 5.8, P.WHITE, 0.05);
  sPoly(s, [[22, 8], [28, 9.5], [28.5, 13.5], [26, 12], [22, 12.5]], P.YELLOW); // крюк клюва
  sset(s, 28, 13, P.YELLOW[1]);
  sset(s, 20.5, 8, DARK); sset(s, 19.5, 7, P.WHITE[0]); sset(s, 20.5, 7, P.WHITE[0]); sset(s, 21.5, 7, P.WHITE[0]); // бровь
  feet(s, [12, 18], 27.5, P.YELLOW[2]);
  sset(s, 11, 29, DARK); sset(s, 19, 29, DARK);
  outline(s);
  if (f >= 3) flyWing(s, f, EAGLE, [8.5, 10.5, 10.5, 4.4, 0.95], [9, 23, 9.5, 4.4, -0.9], EAGLE[0]);
  return s;
}

function woodpecker(f = 0) {
  const s = Spr();
  sEl(s, 9.5, 25, 2.5, 5, P.BLACK, -0.05, 0.4); // хвост-подпорка
  sEl(s, 14, 18.5, 6.5, 8.5, P.BLACK);
  sEl(s, 12, 16, 2.6, 4, P.WHITE, 0.1); // белое плечо
  for (const [x, y] of [[10, 21], [12, 23], [10, 24], [13, 20]]) sset(s, x, y, P.WHITE[3]);
  sEl(s, 18, 20, 3, 5.5, P.WHITE, 0.05);
  sEl(s, 17, 26, 2.4, 2.2, P.RED, 0.1);
  sEl(s, 17, 9.5, 5.5, 5, P.BLACK);
  sEl(s, 18.6, 11, 3.2, 2.3, P.WHITE, 0.15);
  sEl(s, 15.5, 5.8, 4, 2.2, P.RED, 0.1); // красная шапочка
  sEl(s, 12.5, 8.5, 1.8, 1.8, P.RED, 0);
  sPoly(s, [[21.5, 8.5], [29, 9.6], [21.5, 10.8]], R(['#2a2622', '#4a443e', '#6a625a']));
  sset(s, 19.5, 8.5, DARK); sset(s, 19, 7.8, P.WHITE[3]);
  feet(s, [19, 20], 15, P.GREY[1]);
  outline(s);
  if (f >= 3) flyWing(s, f, P.BLACK, [7.5, 11.5, 9, 3.8, 0.95], [8, 23, 8.5, 3.8, -0.95], P.WHITE[3]);
  return s;
}

function cuckoo(f = 0) {
  const s = Spr();
  sEl(s, 7, 24, 7.5, 2.3, P.GREY, -0.05, 0.62); // длинный хвост
  for (const [x, y] of [[5, 26], [7, 24], [9, 22], [4, 28]]) sset(s, x, y, P.WHITE[3]);
  sEl(s, 15, 18, 8.5, 6, P.GREY, 0.1);
  sEl(s, 18.5, 20.5, 5.2, 4.2, P.WHITE, 0.05);
  bands(s, (x, y) => x >= 14 && y >= 18 && y % 2 === 0 && (x - 18.5) ** 2 / 30 + (y - 20.5) ** 2 / 19 < 1, P.GREY);
  const w = wingF([[12, 17, 6.5, 3.4, 0.3], [11, 14, 6.2, 3.8, -0.5], [12, 19, 6.5, 3.3, 0.65]], f);
  if (f < 3) sEl(s, w[0], w[1], w[2], w[3], P.GREY, -0.15, w[4]); // крыло
  sEl(s, 21, 11, 5, 4.5, P.GREY, 0.12);
  sset(s, 22.5, 10, DARK); for (const [x, y] of [[21.5, 10], [23.5, 10], [22.5, 9], [22.5, 11]]) sset(s, x, y, P.YELLOW[3]);
  sset(s, 26, 11.5, BEAK); sset(s, 27, 12, BEAK); sset(s, 26, 12.5, P.YELLOW[1]);
  feet(s, [16, 20], 23.5, P.YELLOW[2]);
  outline(s);
  if (f >= 3) flyWing(s, f, P.GREY, [10, 9.5, 9.5, 3.7, 0.95], [10.5, 22.5, 9, 3.7, -0.95], P.WHITE[2]);
  return s;
}

function crow(f = 0) {
  const s = Spr();
  sPoly(s, [[2, 22], [9, 18], [11, 23], [4, 26]], CROW); // хвост
  sEl(s, 14, 19, 9, 6, CROW, 0.05);
  const w = wingF([[12, 18, 7.5, 4.3, 0.25], [11, 14.8, 7.2, 4.6, -0.5], [12, 20, 7.5, 4.1, 0.6]], f);
  if (f < 3) sEl(s, w[0], w[1], w[2], w[3], CROW, -0.1, w[4]);
  if (f < 3) sLine(s, 8, 16.5 + (w[1] - 18) + 1.5, 16, 15.2 + (w[1] - 18) + 1.5, 1, CROW[4]); // синий отлив
  sEl(s, 21.5, 11.5, 5.2, 4.6, CROW, 0.08);
  sPoly(s, [[25, 10], [31, 12.5], [25, 14.5]], R(['#1e1e22', '#3a3a40', '#56565e']));
  sset(s, 22.5, 10.5, P.GREY[2]); sset(s, 22.5, 9.5, CROW[4]);
  feet(s, [13, 17], 25, CROW[1]);
  outline(s);
  if (f >= 3) flyWing(s, f, CROW, [9.5, 10.5, 10, 4, 0.95], [10, 23, 9, 4, -0.95], CROW[4]);
  return s;
}

function owl(f = 0) {
  const s = Spr();
  sPoly(s, [[7, 3], [11, 8], [7, 9]], OWL); // ушки
  sPoly(s, [[25, 3], [25, 9], [21, 8]], OWL);
  sEl(s, 16, 18.5, 9.5, 11.5, OWL, 0.05);
  sEl(s, 16, 23, 6, 6, P.CREAM, -0.05);
  for (const [x, y] of [[13, 20], [17, 21], [15, 24], [19, 24], [13, 26], [17, 27]]) { sset(s, x, y, OWL[1]); sset(s, x + 1, y, OWL[1]); }
  sEl(s, 12, 12, 4.4, 4.2, P.CREAM, 0.05);
  sEl(s, 20, 12, 4.4, 4.2, P.CREAM, 0.05);
  for (const cx of [12, 20]) {
    if (f === 1) { sEl(s, cx, 12, 2.4, 1.2, P.YELLOW, -0.15); for (let x = cx - 2; x <= cx + 2; x++) sset(s, x, 12.5, OWL[0]); } // глаза закрыты
    else if (f === 2) { sEl(s, cx, 12.3, 2.4, 1.7, P.YELLOW, 0.1); sEl(s, cx, 12.3, 1.2, 0.9, [DARK]); for (let x = cx - 2; x <= cx + 2; x++) sset(s, x, 10.7, OWL[1]); } // прикрыты
    else { sEl(s, cx, 12, 2.4, 2.4, P.YELLOW, 0.2); sEl(s, cx, 12, 1.2, 1.2, [DARK]); sset(s, cx - 1, 11, P.WHITE[3]); }
  }
  sset(s, 16, 15, P.YELLOW[0]); sset(s, 16, 16, P.YELLOW[0]); sset(s, 15, 15, P.YELLOW[1]);
  if (f >= 3) { // в полёте: крылья в стороны — вверх (3) или вниз (4)
    const up = f === 3;
    sEl(s, 5, up ? 14 : 22, 3.2, 7, OWL, -0.1, up ? -0.75 : 0.75); sEl(s, 27, up ? 14 : 22, 3.2, 7, OWL, -0.15, up ? 0.75 : -0.75);
  } else { sEl(s, 8.5, 20, 2.5, 6.5, OWL, -0.15); sEl(s, 23.5, 20, 2.5, 6.5, OWL, -0.2); } // крылья
  feet(s, [13, 19], 29.5, P.YELLOW[2]);
  return outline(s);
}

function bee(f = 0) {
  const s = Spr();
  const wings = Spr();
  const wq = [[13, 10.5, 3.4, 5.2, -0.4, 18.5, 11, 3, 4.6, 0.3], [11.5, 12.5, 3.8, 4.4, -1.0, 20, 13, 3.4, 4, 1.0], [13.5, 9, 3, 5.8, -0.15, 18, 9.5, 2.8, 5.2, 0.12]][f];
  sEl(wings, wq[0], wq[1], wq[2], wq[3], WING, 0.05, wq[4]);
  sEl(wings, wq[5], wq[6], wq[7], wq[8], WING, 0.05, wq[9]);
  outline(wings, 0.45);
  sEl(s, 15, 19, 8.5, 5.8, P.YELLOW, 0.05);
  bands(s, (x) => [11, 12, 16, 17].includes(x), P.BLACK);
  sPoly(s, [[5, 19], [7.5, 17.5], [7.5, 20.5]], P.BLACK); // жало
  sEl(s, 24, 18.5, 3, 3.2, P.BLACK, 0.15);
  sset(s, 25, 17.5, P.WHITE[2]);
  sLine(s, 25, 14.5, 27, 10.5, 1, P.BLACK[1]); sLine(s, 23.5, 14.5, 24, 10.5, 1, P.BLACK[1]);
  for (const x of [13, 16, 19]) { sset(s, x, 25, P.BLACK[1]); sset(s, x + 1, 26, P.BLACK[1]); }
  outline(s);
  for (let i = 0; i < wings.px.length; i++) if (wings.px[i] && (!s.px[i] || i < 32 * 14)) s.px[i] = wings.px[i];
  return s;
}

function butterflyArt(main, spot, body = P.BLACK, k = 1) {
  const half = (flip) => {
    const w = Spr();
    const X = (x) => 15.5 - (15.5 - x) * k; // k — раскрытие крыльев
    sEl(w, X(9.5), 11 + (1 - k) * 1.5, 6.8 * k, 5.6, main, 0.08, -0.5 * k); // верхнее крыло
    for (const [x, y] of [[4, 8], [5, 7], [6, 6], [3, 10], [7, 6]]) sset(w, X(x), y + (1 - k) * 1.5, body[1]);
    sset(w, X(7), 10 + (1 - k) * 1.5, spot); sset(w, X(8), 10 + (1 - k) * 1.5, spot); sset(w, X(7), 11 + (1 - k) * 1.5, spot);
    outline(w, 0.6);
    const l = Spr();
    sEl(l, X(11), 21 - (1 - k) * 1.5, 4.6 * k, 5, main, -0.12, 0.45 * k); // нижнее крыло
    sset(l, X(10), 23 - (1 - k) * 1.5, spot); sset(l, X(11), 23 - (1 - k) * 1.5, spot);
    outline(l, 0.6);
    for (let i = 0; i < l.px.length; i++) if (l.px[i] && !w.px[i]) w.px[i] = l.px[i];
    return flip ? { w: 32, h: 32, px: w.px.map((_, i) => w.px[(i - (i % 32)) + 31 - (i % 32)]) } : w;
  };
  const s = Spr(), L = half(false), Rt = half(true);
  for (let i = 0; i < s.px.length; i++) s.px[i] = L.px[i] || Rt.px[i];
  const b = Spr();
  sEl(b, 15.5, 16, 1.6, 8.5, body, 0.15);
  sLine(b, 15, 8, 12, 3, 1, body[1]); sLine(b, 16, 8, 19, 3, 1, body[1]);
  outline(b, 0.5);
  for (let i = 0; i < s.px.length; i++) if (b.px[i]) s.px[i] = b.px[i];
  return s;
}

function eggArt(ramp, speck, big = false) {
  const s = Spr();
  sEl(s, 16, big ? 17 : 18, big ? 7.5 : 6.5, big ? 9.5 : 8.5, ramp, 0.05);
  if (speck) for (const [x, y] of [[13, 15], [18, 13], [17, 19], [14, 21], [19, 23], [15, 11], [20, 17], [12, 18]]) sset(s, x, y, speck);
  return outline(s);
}

function chickArt(fluff, gape, eyeC = DARK, f = 0) {
  const s = Spr();
  sEl(s, 16, 22, 9, 7.5, fluff, 0.05);
  const wy = [0, -2.5, 1.5][f], wr = [0, 0.5, -0.3][f];
  sEl(s, 7.5, 21 + wy, 2.5, 4, fluff, -0.15, wr); sEl(s, 24.5, 21 + wy, 2.5, 4, fluff, -0.15, -wr); // крылышки
  sEl(s, 16, 12, 7, 6, fluff, 0.1);
  for (const [x, y] of [[13, 5], [15, 4], [17, 5], [19, 4]]) { sset(s, x, y, fluff[2]); sset(s, x, y + 1, fluff[3]); }
  // разинутый клюв
  sPoly(s, [[9, 12], [23, 12], [16, 9]], P.YELLOW);
  const gd = [0, 1, 0][f];
  sPoly(s, [[9.5, 13], [22.5, 13], [16, 19 + gd]], P.YELLOW, -0.1);
  sPoly(s, [[11.5, 13], [20.5, 13], [16, 17 + gd]], gape);
  sset(s, 11.5, 9.5, eyeC); sset(s, 20.5, 9.5, eyeC);
  return outline(s);
}

// гнездо сидит на ветке: дно чаши — ряды 16–18 (закрывает верх линии ветки), край чаши — ряды 8–12
function nest() {
  const s = Spr();
  const DEEP = R(['#140d08', '#24180e', '#36261a']);
  for (let y = 8; y < 19; y++) for (let x = 1; x < 31; x++) {
    const X = x + 0.5 - 16, Y = y + 0.5 - 9;
    const out = (X / 14.6) ** 2 + (Y / 9.9) ** 2;
    if (out > 1) continue;
    const inn = (X / 10.6) ** 2 + ((y + 0.5 - 7.6) / 4.9) ** 2;
    if (inn < 1) { if (y < 12) continue; sset(s, x, y, DEEP[y === 12 ? 2 : 1]); continue; }
    const dx = X / 14.6, dy = (y - 8) / 10;
    const st = Math.sin(x * 1.3 + y * 2.1) > 0.3 ? 0.18 : Math.sin(x * 0.7 - y * 1.7) > 0.6 ? -0.2 : -0.05;
    sset(s, x, y, rampF(P.TWIG, 0.78 - dy * 0.55 - dx * 0.16 + st));
  }
  // передний край: изогнутые прутья, светлые
  for (let x = 4; x < 28; x++) { const k = 1 - ((x + 0.5 - 16) / 12.2) ** 2; if (k <= 0) continue; sset(s, x, Math.round(11.6 + (1 - Math.sqrt(k)) * -0.0 + (x % 4 === 0 ? 0.6 : 0)), rampF(P.TWIG, x % 2 ? 0.95 : 0.75)); }
  for (let x = 5; x < 27; x++) if (x % 3) sset(s, x, 14 + (x % 5 === 0 ? 1 : 0), rampF(P.TWIG, x % 2 ? 0.25 : 0.42));
  sLine(s, 2, 10.5, 0, 7.5, 1, P.TWIG[3]); sLine(s, 29.5, 11, 31.5, 8, 1, P.TWIG[3]); sLine(s, 8, 18, 5.5, 20, 1, P.TWIG[1]); sLine(s, 24, 18, 27, 20, 1, P.TWIG[2]);
  return outline(s);
}

function miniBee(s, x, y, up) {
  const b = Spr();
  sEl(b, x + 3, y + 1.6, 3.3, 1.9, P.YELLOW, 0.05);
  sset(b, x + 2, y + 0.8, P.BLACK[1]); sset(b, x + 2, y + 1.8, P.BLACK[1]); sset(b, x + 3, y + 2.4, P.BLACK[1]);
  sset(b, x + 4, y + 0.8, P.BLACK[1]); sset(b, x + 4, y + 1.8, P.BLACK[1]);
  sset(b, x + 5, y + 1, P.BLACK[0]); sset(b, x + 5, y + 2, P.BLACK[0]);
  outline(b, 0.45);
  for (let i = 0; i < b.px.length; i++) if (b.px[i]) s.px[i] = b.px[i];
  const wy = up ? y - 1 : y;
  sset(s, x + 1, wy, WING[3]); sset(s, x + 2, wy - 1, WING[3]); sset(s, x + 3, wy - 1, WING[2]); sset(s, x + 3, wy, WING[1]);
  if (up) sset(s, x + 2, wy - 2, WING[2]);
}
// улей в дупле: компактные соты, заполняют рисунок, пара пчёл; f — кадр
function hive(f = 0) {
  const s = Spr();
  const cx = 16, cy = 16.5, rx = 14, ry = 14.5;
  const S = 4.3; // размер ячейки
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const X = x + 0.5 - cx, Y = y + 0.5 - cy;
    const e = (X / rx) ** 2 + (Y / ry) ** 2 + (Math.sin(x * 0.9 + y * 0.4) * 0.03);
    if (e > 1) continue;
    // шестиугольная сетка: ближайший центр
    const q = (X * Math.sqrt(3) / 3 - Y / 3) / S, r = (Y * 2 / 3) / S;
    let rq = Math.round(q), rr = Math.round(r), rs = Math.round(-q - r);
    const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs + q + r);
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    const ccx = S * Math.sqrt(3) * (rq + rr / 2), ccy = S * 1.5 * rr;
    const d = Math.hypot(X - ccx, Y - ccy) / (S * 0.9);
    const light = -0.5 * X / rx - 0.6 * Y / ry;
    const capped = ((rq * 3 + rr * 5) % 4 + 4) % 4 === 0;
    const WAX = R(['#8a6a2c', '#b8923e', '#dcc070', '#f2e0a0']);
    if (d > 0.86) sset(s, x, y, rampF(HONEY, 0.12 + light * 0.22 + (e > 0.8 ? -0.08 : 0))); // стенка
    else if (capped) sset(s, x, y, rampF(WAX, 0.55 + light * 0.3 - d * 0.2));
    else sset(s, x, y, rampF(HONEY, 0.78 - d * 0.28 + light * 0.2 + (X - ccx < 0 && Y - ccy < 0 ? 0.08 : 0)));
  }
  outline(s, 0.6);
  const pos = [[[4, 9], [22, 21]], [[6, 8], [20, 22]], [[5, 11], [23, 19]]][f];
  pos.forEach(([x, y], i) => miniBee(s, x, y, (f + i) % 2 === 1));
  return s;
}

function eggSway(make, f) { const k = [0, 2.4, -2.4][f]; return k ? sway(make(), k, 27, 7) : make(); }
const eggs = {
  egg: () => eggArt(R(['#b8a888', '#dccfb4', '#f2ead8', '#fffbf0']), null),
  redEgg: () => eggArt(R(['#6a2416', '#a8442a', '#d0704a', '#eea07a']), hex('#4a160c')),
  crowEgg: () => eggArt(R(['#4a7a74', '#74a8a0', '#a2d0c6', '#d0eee6']), hex('#2a3a34')),
  eagleEgg: () => eggArt(R(['#a8987a', '#d0c2a4', '#ece2c8', '#fbf6e8']), hex('#7a4a26'), true),
};
const eagleChick = (f = 0) => {
  const s = Spr();
  const F = R(['#9a978f', '#c8c4b8', '#e6e2d6', '#fbf9f2']);
  sEl(s, 15, 21, 9, 7, F, 0.05);
  const wy = [0, -2.5, 1.5][f];
  sEl(s, 9, 21 + wy, 3, 4.5, F, -0.15, 0.3 + [0, 0.5, -0.3][f]);
  sEl(s, 18, 11.5, 6, 5.5, F, 0.1);
  sPoly(s, [[22, 10.5], [27.5, 11.5], [27, 15 + (f === 1 ? 1 : 0)], [22.5, 14]], P.YELLOW);
  sset(s, 20, 10, DARK);
  for (const [x, y] of [[16, 5], [18, 5], [17, 4]]) sset(s, x, y, F[2]);
  feet(s, [12, 18], 28, P.YELLOW[2]);
  return outline(s);
};
const CHICK = [R(['#5e5446', '#8a7c66', '#b4a68c', '#d8ccb0']), R(['#8a1a10', '#d23a1c', '#f26a2a'])];
const CROWCH = [R(['#1e2030', '#343a50', '#4e5670', '#727c96']), R(['#8a2a3a', '#d25a6a', '#f290a0'])];
const GREENB = R(['#1f4a1a', '#3a7a26', '#62a83a', '#9ad25a']);
const BLACKB = R(['#141018', '#2a2230', '#463a4e', '#66566e']);
const BLACKBODY = R(['#060508', '#141018', '#28222e']);
const KOPEN = [1, 0.66, 0.42];

const frames = (name, make, n) => { const o = {}; for (let i = 0; i < n; i++) o[i ? `${name}~${i}` : name] = () => make(i); return o; };

register({
  ...frames('bird', bird, 5),
  ...frames('eagle', eagle, 5),
  ...frames('woodpecker', woodpecker, 5),
  ...frames('cuckoo', cuckoo, 5),
  ...frames('crow', crow, 5),
  ...frames('owl', owl, 5),
  ...frames('bee', bee, 3),
  ...frames('chick', (f) => chickArt(CHICK[0], CHICK[1], DARK, f), 3),
  ...frames('crowChick', (f) => chickArt(CROWCH[0], CROWCH[1], DARK, f), 3),
  ...frames('eagleChick', eagleChick, 3),
  ...frames('butterfly', (f) => butterflyArt(P.ORANGE, P.WHITE[3], P.BLACK, KOPEN[f]), 3),
  ...frames('butterflyGreen', (f) => butterflyArt(GREENB, P.YELLOW[4], P.BLACK, KOPEN[f]), 3),
  ...frames('butterflyBlack', (f) => butterflyArt(BLACKB, P.CREAM[3], BLACKBODY, KOPEN[f]), 3),
  ...frames('egg', (f) => eggSway(eggs.egg, f), 3),
  ...frames('redEgg', (f) => eggSway(eggs.redEgg, f), 3),
  ...frames('crowEgg', (f) => eggSway(eggs.crowEgg, f), 3),
  ...frames('eagleEgg', (f) => eggSway(eggs.eagleEgg, f), 3),
  nest,
  ...frames('hive', hive, 3),
});

const FLAP = { seq: [0, 0, 0, 0, 0, 1, 2, 1, 2, 1, 0, 0, 0, 0, 0, 0], ms: 130 };
const WOBBLE = { seq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ms: 150 };
registerIdle({
  bird: FLAP,
  eagle: { seq: [0, 0, 0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], ms: 180 },
  cuckoo: { seq: [0, 0, 0, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0, 0, 0, 0], ms: 150 },
  crow: { seq: [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 2, 0, 0, 0, 0, 0, 0], ms: 150 },
  owl: { seq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 1, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ms: 150 },
  bee: { seq: [0, 1, 2, 1, 0, 2, 1, 2], ms: 55 },
  chick: { seq: [0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 0], ms: 150 },
  crowChick: { seq: [0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 0], ms: 150 },
  eagleChick: { seq: [0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 0], ms: 150 },
  butterfly: { seq: [0, 0, 1, 2, 1, 0, 0, 1, 2, 1], ms: 170 },
  butterflyGreen: { seq: [0, 0, 1, 2, 1, 0, 0, 1, 2, 1], ms: 170 },
  butterflyBlack: { seq: [0, 0, 1, 2, 1, 0, 0, 1, 2, 1], ms: 170 },
  egg: WOBBLE, redEgg: WOBBLE, crowEgg: WOBBLE, eagleEgg: WOBBLE,
  hive: { seq: [0, 1, 2, 1], ms: 220 },
});
