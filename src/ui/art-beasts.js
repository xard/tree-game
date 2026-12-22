// Рисунки зверей и вредителей 32×32 (22.12.2026): объём эллипсами, свет слева сверху, мордой вправо
import { register, registerIdle, artSprite, Spr, sEl, sPoly, sLine, sset, sget, outline, over, P, R, hex, rng } from './art.js';
import { sway } from './art-birds.js';

const OLIVE = R(['#1c2a12', '#2f4419', '#4c6a24', '#729236', '#9cba52', '#c8dc86']);
const CAT_G = R(['#24461a', '#3d6e22', '#5f9a2e', '#86c040', '#b4e06e', '#dcf4a6']);
const CAT_B = R(['#121016', '#201c26', '#332e3a', '#4a4452', '#66606e']);
const BEAR = R(['#2a1a10', '#45291a', '#653d24', '#87563a', '#a8754f', '#c79a70']);
const BEAVER = R(['#2a1c12', '#47301e', '#6a4a2c', '#8c6640', '#ae8758']);
const PADDLE = R(['#1c1c22', '#2e2e36', '#44444e', '#5e5e6a']);
const MOOSE = R(['#22170f', '#3a2718', '#573c24', '#765434', '#957048']);
const ANTLER = R(['#6a5a40', '#9a8662', '#c2b088', '#e2d4b0']);
const WOLF = R(['#2c2e34', '#474a52', '#676b74', '#8d929b', '#b6bac0', '#dcdee2']);
const FOX = R(['#4a1c0a', '#7a3212', '#a8501c', '#d0702a', '#ec9444', '#f8bc72']);
const CREAM = R(['#a89880', '#cfc2a8', '#ece2cc', '#fbf6ea']);
const SOOT = R(['#141012', '#2a2226', '#3e3438']);
const BOAR = R(['#1e140e', '#33241a', '#4c3626', '#664a34', '#836246', '#a07e5c']);
const SNOUT = R(['#5a3a34', '#8a5a50', '#b07c70', '#cc9c8e']);
const TUSK = R(['#b8ae98', '#e4dcc8', '#fbf8ee']);
const SPINE = R(['#1e1612', '#3a2c22', '#5a4636', '#7e6a56', '#a8967e']);
const VOLE = R(['#2e2a28', '#4a4440', '#6a625c', '#8c847c', '#ada69c']);
const BEETLE = R(['#100c0a', '#22180f', '#3a2918', '#563e24', '#7a5a36']);
const NEEDLE = R(['#2a1a0e', '#45301a', '#654826', '#866434', '#a88248']);
const SHELF = R(['#3a2414', '#5e3c20', '#86582e', '#b07a42', '#d0a060']);
const SILK = R(['#8a826e', '#b4ab94', '#d6cfb8', '#eee8d6', '#fbf8ee']);
const DRY = R(['#2e2014', '#4a3420', '#6c4e30', '#8e6c44', '#b08c5c']);
const EYE = hex('#120c0a');
const SHINE = hex('#fbf5e6');

// цепочка эллипсов по точкам: тело змеи, гусеницы, червяка
function chain(s, pts, r0, r1, ramp, bias = 0) {
  const n = pts.length;
  for (let i = 0; i < n; i++) { const r = r0 + (r1 - r0) * (i / Math.max(1, n - 1)); sEl(s, pts[i][0], pts[i][1], r, r, ramp, bias); }
}
// гладкий путь по опорным точкам (Catmull-Rom), шаг ~0.7 px
function path(ctrl, step = 0.7) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

function snake(f = 0) {
  const s = Spr();
  // хвост снизу слева → петли → голова сверху справа
  const pts = path([[3, 26], [10, 26.5], [18, 26], [23, 23.5], [21, 19.5], [14, 17], [8.5, 14.5], [8, 9.5], [13, 7], [20, 7], [24, 6.5]]);
  pts.forEach(([x, y], i) => { const t = i / (pts.length - 1); const r = 1.2 + t * 1.6; sEl(s, x, y, r, r, OLIVE, 0.02); });
  // узор — тёмные ромбики по спине
  pts.forEach(([x, y], i) => { if (i % 6 === 3 && i < pts.length - 6) { sset(s, x, y - 0.5, OLIVE[1]); sset(s, x + 0.6, y - 0.5, OLIVE[1]); } });
  // голова
  sEl(s, 25.5, 6.5, 3.6, 2.8, OLIVE, 0.06);
  sset(s, 26, 5, EYE); sset(s, 25, 5, OLIVE[5]);
  outline(s);
  // язык
  if (f === 0) sset(s, 30, 7, P.RED[3]);
  else if (f === 1) { sset(s, 30, 7, P.RED[3]); sset(s, 31, 7, P.RED[3]); sset(s, 31, 6, P.RED[2]); sset(s, 31, 8, P.RED[2]); }
  else { sset(s, 30, 7, P.RED[3]); sset(s, 31, 7, P.RED[2]); }
  return s;
}

// гусеница лёжа: голова справа
function caterpillar(ramp, hairy, f = 0) {
  const s = Spr();
  const hump = (i) => i === 2 + f || i === 3 + f;
  for (let i = 0; i < 7; i++) sEl(s, 5 + i * 3.1, 22 - (hump(i) ? 2 : 0), 2.5, 2.6, ramp, 0.03);
  // ножки
  for (let i = 0; i < 7; i++) if (!hump(i)) sset(s, 5 + i * 3.1, 25, ramp[0]);
  // голова
  sEl(s, 27, 20.5 - (f === 2 ? 0.6 : 0), 3, 3, ramp, 0.12);
  sset(s, 28, 19.5 - (f === 2 ? 0.6 : 0), EYE); sset(s, 28, 18.5 - (f === 2 ? 0.6 : 0), ramp[ramp.length - 1]);
  if (hairy) {
    for (let i = 0; i < 7; i++) { const x = 5 + i * 3.1, y = 19.4 - (hump(i) ? 2 : 0); sset(s, x, y - 1, P.CREAM[2]); sset(s, x - 0.6, y - 2, P.CREAM[3]); }
    for (let i = 0; i < 7; i += 2) sset(s, 5 + i * 3.1, 22 - (i === 2 + f ? 2 : 0), P.ORANGE[2]);
  } else {
    for (let i = 0; i < 7; i++) sset(s, 5 + i * 3.1 + 0.5, 23 - (hump(i) ? 2 : 0), P.YELLOW[3]);
  }
  outline(s);
  // усики
  sset(s, 28, 16.5, ramp[0]); sset(s, 30, 16.5, ramp[0]);
  return s;
}
// гусеница на нитке: голова внизу
function caterpillarHang(ramp, hairy) {
  const s = Spr();
  for (let y = 0; y < 9; y++) { sset(s, 14, y, SILK[4]); sset(s, 15, y, SILK[2]); }
  for (let i = 0; i < 6; i++) sEl(s, 14 + (i % 2 ? 0.6 : -0.6) * (i > 0 ? 1 : 0), 9 + i * 3.1, 2.6, 2.4, ramp, 0.03);
  sEl(s, 14, 28, 3, 2.8, ramp, 0.12);
  sset(s, 15, 28.5, EYE); sset(s, 13, 28.5, EYE);
  for (let i = 0; i < 6; i++) { sset(s, 11, 9 + i * 3.1, ramp[0]); sset(s, 17, 9 + i * 3.1, ramp[0]); }
  if (hairy) for (let i = 0; i < 6; i++) { sset(s, 10, 8 + i * 3.1, P.CREAM[2]); sset(s, 18, 9 + i * 3.1, P.CREAM[3]); }
  else for (let i = 0; i < 6; i++) sset(s, 13, 9 + i * 3.1, P.YELLOW[3]);
  outline(s);
  return s;
}

function cocoon() {
  const s = Spr();
  for (let y = 0; y < 8; y++) { sset(s, 15, y, SILK[4]); sset(s, 16, y, SILK[2]); }
  for (let y = 0; y < 24; y++) {
    const t = y / 23, w = Math.sin(Math.PI * Math.pow(t, 0.85)) * 5.5 + 0.6;
    sEl(s, 15.5 + Math.sin(t * 2) * 0.4, 6.5 + y, w, 1.1, SILK, 0.0);
  }
  // витки нити
  for (let k = 0; k < 6; k++) { const y = 10 + k * 3.4; sLine(s, 11.5 + (k % 2), y, 19.5 - (k % 2), y + 1.4, 1, SILK[1]); }
  outline(s);
  return s;
}

function bear(f = 0) {
  const s = Spr();
  const hy = f === 1 ? 1 : 0, ey = f === 2 ? -1 : 0, by = f === 1 ? -0.5 : 0; // кивок головой / ушки / дыхание
  // тело анфас, чуть повёрнуто вправо
  sEl(s, 16, 21 + by, 10, 8.5 - by, BEAR, 0.0);
  sEl(s, 9, 28, 3.6, 2.4, BEAR, -0.05); sEl(s, 22.5, 28, 3.6, 2.4, BEAR, -0.05);
  // голова
  sEl(s, 9.5, 5 + hy + ey, 2.8, 2.6, BEAR, 0.05); sEl(s, 22.5, 5 + hy + (f === 2 ? 0 : 0), 2.8, 2.6, BEAR, 0.0);
  sEl(s, 16, 10.5 + hy, 7.8, 6.6, BEAR, 0.08);
  sEl(s, 9.5, 5 + hy + ey, 1.2, 1.1, BEAR, -0.25); sEl(s, 22.5, 5 + hy, 1.2, 1.1, BEAR, -0.3);
  // морда
  sEl(s, 17, 13.5 + hy, 3.8, 2.8, R(['#6a4a32', '#9a7650', '#c09a70', '#dcbc92']), 0.05);
  sEl(s, 17, 12.2 + hy, 1.6, 1.1, R(['#100a08', '#2a1c14', '#4a3628']), 0.1);
  sset(s, 16, 11.8 + hy, SHINE);
  sset(s, 12.5, 9 + hy, EYE); sset(s, 20.5, 9 + hy, EYE); sset(s, 12, 8.5 + hy, BEAR[5]); sset(s, 20, 8.5 + hy, BEAR[5]);
  // светлое пятно на груди
  sEl(s, 16, 19.5, 4, 2.4, BEAR, 0.18);
  // лапы с когтями
  sEl(s, 8, 22, 2.6, 4, BEAR, -0.08); sEl(s, 24, 22, 2.6, 4, BEAR, -0.12);
  outline(s);
  for (const x of [7, 8.5, 10]) sset(s, x, 30, P.CREAM[2]);
  for (const x of [21.5, 23, 24.5]) sset(s, x, 30, P.CREAM[1]);
  return s;
}

function beaver(f = 0) {
  const t = Spr();
  const ty = [0, -3.2, 1.2][f], tr = [-0.15, -0.65, 0.1][f]; // хвост хлопает
  // плоский хвост слева, с сеткой
  sEl(t, 6.5, 24 + ty, 5.5, 3.2, PADDLE, 0.05, tr);
  for (let x = 3; x <= 10; x += 2) for (let y = 22; y <= 26; y += 2) if (sget(t, x + ((y / 2) % 2), y + ty) ) sset(t, x + ((y / 2) % 2), y + ty, PADDLE[1]);
  outline(t);
  const s = Spr();
  sEl(s, 16, 21.5, 8, 6.5, BEAVER, 0.0);
  sEl(s, 24, 15.5, 5, 4.4, BEAVER, 0.08);
  sEl(s, 27.5, 17 + (f === 2 ? 0.8 : 0), 2.6, 2.2, BEAVER, 0.18);
  sEl(s, 21.5, 11.8, 1.4, 1.2, BEAVER, -0.05);
  sset(s, 25, 14, EYE); sset(s, 24.5, 13.5, BEAVER[4]);
  sset(s, 30, 16, hex('#1a1210'));
  // лапы
  sEl(s, 13, 27.5, 2.6, 1.4, BEAVER, -0.1); sEl(s, 21, 27.5, 2.6, 1.4, BEAVER, -0.1);
  sEl(s, 24, 21, 1.6, 2.2, BEAVER, -0.05);
  outline(s);
  // резцы
  sset(s, 28, 19.4, hex('#f6d88a')); sset(s, 29, 19.4, hex('#f6d88a')); sset(s, 28, 20.4, hex('#e0b860')); sset(s, 29, 20.4, hex('#e0b860'));
  return over(t, s);
}

function beetle(f = 0) {
  const s = Spr();
  // лапки: по очереди двигаются тройками
  const leg = (i, side) => (f === 0 ? 0 : (i + side + f) % 2 ? 1.5 : -1);
  [[13, 1], [18, 0], [23, -1]].forEach(([y, dx], i) => { sLine(s, 10, y, 5 + dx, y + 2 + leg(i, 0), 1, BEETLE[1]); sLine(s, 22, y, 27 - dx, y + 2 + leg(i, 1), 1, BEETLE[1]); });
  // голова, переднеспинка, надкрылья (смотрит вверх, как в старом)
  sEl(s, 16, 7.5, 3, 2.6, BEETLE, 0.05);
  sEl(s, 16, 11.5, 5, 3, BEETLE, 0.1);
  sEl(s, 16, 20, 6.2, 8, BEETLE, 0.12);
  sLine(s, 16, 14, 16, 27.5, 1, BEETLE[0]);
  sset(s, 13, 16, BEETLE[4]); sset(s, 13, 17, BEETLE[4]); sset(s, 12.5, 18, BEETLE[3]);
  sset(s, 15, 10.5, BEETLE[4]);
  outline(s);
  // усики
  sLine(s, 14.5, 5, 12 - (f === 1 ? 1 : 0), 2 + (f === 1 ? 1 : 0), 1, BEETLE[1]); sLine(s, 17.5, 5, 20 + (f === 2 ? 1 : 0), 2 + (f === 2 ? 1 : 0), 1, BEETLE[1]);
  return s;
}

// листоед (колорадский жук): жёлто-оранжевые надкрылья в чёрную полоску, смотрит вверх; рисуется крупно, на поле — вдвое меньше
const LB_Y = R(['#7a4a10', '#c07818', '#e8a826', '#f6cc48', '#fcec98']);
const LB_K = R(['#08080a', '#14121a', '#26222c', '#3c3844']);
function leafBeetle(f = 0) {
  const s = Spr();
  const leg = (i, side) => (f === 0 ? 0 : (i + side + f) % 2 ? 1.5 : -1);
  [[12, 1.5], [17.5, 0], [23, -1.5]].forEach(([y, dx], i) => {
    sLine(s, 9.5, y, 3.5 + dx, y + 2.5 + leg(i, 0), 1, LB_K[1]); sLine(s, 22.5, y, 28.5 - dx, y + 2.5 + leg(i, 1), 1, LB_K[1]);
  });
  sEl(s, 16, 5.6, 3.1, 2.7, LB_K, 0.1); // голова
  sEl(s, 16, 10.4, 6.4, 3.2, LB_Y, 0.0); // переднеспинка
  for (const [x, y] of [[13, 9.5], [16, 9.2], [19, 9.5], [14.5, 11.5], [17.5, 11.5]]) sset(s, x, y, LB_K[1]);
  sEl(s, 16, 20, 9, 10.4, LB_Y, 0.08); // надкрылья
  // чёрные продольные полосы, следуют за выпуклостью
  for (let y = 12; y < 31; y++) for (let x = 5; x < 28; x++) {
    const c = s.px[y * 32 + x]; if (!c) continue;
    const X = (x + 0.5 - 16) / 9, Y = (y + 0.5 - 20) / 10.4;
    if (X * X + Y * Y > 0.97) continue;
    const u = Math.abs(X) * 9;
    const band = [0.5, 3.4, 6.4].some((c0) => Math.abs(u - c0) < 0.55 + (c0 === 0.5 ? 0.2 : 0));
    if (band && y > 12.5) sset(s, x, y, rampF2(LB_K, 0.35 - X * 0.2));
  }
  sset(s, 11, 14, LB_Y[4]); sset(s, 11, 15, LB_Y[4]); sset(s, 10.5, 16, LB_Y[3]);
  sset(s, 15, 4.6, LB_Y[4]);
  outline(s);
  sLine(s, 14.5, 3.2, 12 - (f === 1 ? 1 : 0), 0.5 + (f === 1 ? 1 : 0), 1, LB_K[1]); sLine(s, 17.5, 3.2, 20 + (f === 2 ? 1 : 0), 0.5 + (f === 2 ? 1 : 0), 1, LB_K[1]);
  return s;
}
const rampF2 = (r, t) => r[Math.max(0, Math.min(r.length - 1, Math.round(t * (r.length - 1))))];

// белка как в пробном экране, увеличена до 32
function squirrel(f = 0) {
  const t = Spr();
  const sw = [0, 2.2, -1.8][f]; // взмах хвоста
  const pts = [[11, 27], [8.6, 24], [7.4, 20], [7, 15.5], [6.4, 11], [4.6, 7.4], [2.6, 5.8], [1.8, 8.2]].map(([x, y], i) => [x + sw * (i / 7) ** 2, y + Math.abs(sw) * 0.25 * (i / 7) ** 2]);
  pts.forEach(([x, y], i) => sEl(t, x, y, 4.4 - i * 0.25, 4.1 - i * 0.25, P.TAIL, 0.12));
  outline(t);
  const b = Spr();
  sEl(b, 16.5, 21.5, 5.4, 6.8, P.RUST);
  sEl(b, 18.8, 22.6, 2.6, 4.2, P.CREAM);
  sEl(b, 19.6, 13.2, 4.3, 3.8, P.RUST);
  sEl(b, 22.4, 14.4, 2, 1.6, P.RUST, 0.15);
  sEl(b, 17.2, 8.4, 1.2, 2, P.RUST, 0.05); sset(b, 17, 6.6, P.RUST[0]);
  sset(b, 21, 12, EYE); sset(b, 20.4, 11.4, P.RUST[4]); sset(b, 24.2, 13.8, P.RUST[0]);
  sEl(b, 22, 18.6, 2.2, 2.2, P.NUT);
  sset(b, 20.4, 18.8, P.RUST[4]);
  sEl(b, 18, 28, 3.6, 1.4, P.RUST);
  outline(b);
  return over(t, b);
}

function moose(f = 0) {
  const s = Spr();
  const hd = f === 1 ? 1 : 0, tl = f === 2 ? -1.2 : 0; // кивок / хвост
  // рога-лопаты над головой, в пределах клетки
  const a = Spr();
  sEl(a, 20, 5.5, 3.8, 1.9, ANTLER, 0.05, 0.35);
  sEl(a, 28, 5, 3.4, 1.9, ANTLER, 0.05, -0.3);
  for (const x of [17, 19, 21]) sLine(a, x, 4.5, x - 0.6, 2, 1, ANTLER[2]);
  for (const x of [27, 29, 30.5]) sLine(a, x, 4, x + 0.4, 1.5, 1, ANTLER[2]);
  sLine(a, 22.5, 7, 23.5, 9, 1.4, ANTLER); sLine(a, 26.5, 6.5, 25.5, 9, 1.4, ANTLER);
  outline(a);
  // ноги длинные
  for (const [x, b] of [[6, -0.12], [9.5, 0], [17, -0.12], [20, 0]]) sLine(s, x, 22, x, 30, 2.2, MOOSE, b);
  // тело с горбом
  sEl(s, 13, 18.5, 9.5, 5, MOOSE, 0.02);
  sEl(s, 17.5, 14.5, 5, 3.5, MOOSE, 0.06);
  // шея и голова: длинная горбатая морда вниз-вправо
  sEl(s, 21.5, 14, 2.8, 3.6, MOOSE, 0.05, 0.6);
  sEl(s, 24.5, 11.5 + hd, 3, 2.6, MOOSE, 0.08);
  sEl(s, 27.5, 14 + hd, 2.4, 3.4, MOOSE, 0.1, -0.5);
  // бородка
  sEl(s, 23.5, 16.5 + hd, 0.9, 2, MOOSE, -0.1);
  sset(s, 25, 10.6 + hd, EYE); sset(s, 29, 16.2 + hd, hex('#1a1210'));
  sEl(s, 4 + tl * 0.4, 15.5 + tl, 1, 1.4, MOOSE, 0);
  outline(s);
  for (const x of [6, 9.5, 17, 20]) sset(s, x, 31, hex('#1a1210'));
  if (hd) { const o = Spr(); over(o, a, 0, 1); return over(s, o); }
  return over(s, a);
}

function wolf() {
  const s = Spr();
  // пушистый хвост вниз-влево
  const t = Spr();
  sEl(t, 5, 21, 2.6, 6, WOLF, 0.05, 0.6);
  sset(t, 2, 25.6, WOLF[5]); sset(t, 2.6, 26.2, WOLF[4]);
  outline(t);
  for (const [x, b] of [[9, -0.12], [12, 0], [19, -0.12], [22, 0]]) sLine(s, x, 23, x, 29.5, 2, WOLF, b);
  sEl(s, 15, 20, 8.5, 4.8, WOLF, 0.04);
  sEl(s, 15.5, 22.6, 6, 1.8, WOLF, 0.2);
  // загривок
  sEl(s, 20, 16.5, 4, 4, WOLF, 0.05);
  // голова: череп + острая морда клином вправо
  sEl(s, 23.5, 13, 3.6, 3.2, WOLF, 0.08);
  sPoly(s, [[24, 11.6], [31, 14], [30.5, 15.2], [24, 16]], WOLF, 0.15);
  // уши — короткие треугольники
  sPoly(s, [[20.5, 11], [21.5, 6.5], [23.5, 10.5]], WOLF[3]);
  sPoly(s, [[23, 10.5], [24.5, 6.5], [26, 11]], WOLF[2]);
  sset(s, 22, 9.5, WOLF[1]);
  // светлая щека
  sEl(s, 25, 15, 2, 1.2, WOLF, 0.3);
  sset(s, 25.4, 12.4, hex('#f2c040')); sset(s, 26.2, 12.6, EYE);
  sset(s, 31, 14.2, hex('#141016'));
  outline(s);
  return over(t, s);
}

// лиса (tree-v33): рыжая, белая грудь и кончик хвоста, тёмные лапы и уши; мордой вправо
function fox() {
  const s = Spr();
  const t = Spr();
  // пышный хвост — дугой влево вниз, с белым кончиком
  sEl(t, 6, 22, 3.2, 5.6, FOX, 0.05, 0.9);
  sEl(t, 3.2, 26, 1.8, 1.6, CREAM, 0.2);
  outline(t);
  for (const [x, b] of [[10, -0.1], [12.5, 0], [19, -0.1], [21.5, 0]]) { sLine(s, x, 23, x, 27, 1, FOX, b); sLine(s, x, 27, x, 29.5, 1, SOOT, b); }
  sEl(s, 15.5, 20.5, 7.5, 3.8, FOX, 0.04);
  sEl(s, 16, 23.2, 4, 0.8, CREAM, 0.1);
  // грудь и шея
  sEl(s, 21, 17.5, 3.4, 3.6, FOX, 0.06);
  sEl(s, 22.5, 19.5, 2, 2.2, CREAM, 0.12);
  // голова: широкие скулы + тонкая морда
  sEl(s, 23.5, 13.5, 3.4, 2.9, FOX, 0.08);
  sPoly(s, [[24.5, 12.6], [31, 15], [30.4, 16], [24.5, 16.2]], FOX, 0.12);
  sEl(s, 25.5, 15.6, 2.2, 1, CREAM, 0.15);
  // большие острые уши с тёмными кончиками
  sPoly(s, [[20.5, 12], [21, 5.5], [23.6, 10.8]], FOX[3]);
  sPoly(s, [[23.2, 10.8], [25, 5.5], [26.4, 11.6]], FOX[2]);
  sset(s, 21, 6, SOOT[1]); sset(s, 25, 6, SOOT[1]); sset(s, 21.5, 9, FOX[0]);
  sset(s, 25.4, 12.8, hex('#f2c040')); sset(s, 26.1, 13, EYE);
  sset(s, 31, 15.2, SOOT[0]);
  outline(s);
  return over(t, s);
}

// кабан (tree-v33): тёмный, щетина на загривке, пятачок и клыки; мордой вправо
function boar() {
  const s = Spr();
  for (const [x, b] of [[9, -0.12], [12, 0], [19.5, -0.12], [22.5, 0]]) sLine(s, x, 24, x, 29.5, 2.2, BOAR, b);
  // хвостик-крючок
  sset(s, 4, 18, BOAR[2]); sset(s, 3.4, 17, BOAR[2]); sset(s, 3, 18.4, BOAR[1]);
  // массивное тело, горб к голове
  sEl(s, 14, 20.5, 9.5, 5.6, BOAR, 0.02);
  sEl(s, 19.5, 17, 5.5, 5, BOAR, 0.04);
  // щетина по хребту — короткие тёмные пряди над спиной
  const r = rng(11);
  for (let x = 8; x <= 22; x += 1) { const y = 15.6 - Math.max(0, 5 - Math.abs(x - 19)) * 0.5 + Math.abs(x - 15) * 0.05; sLine(s, x, y, x - 0.6, y - 1.2 - r() * 1.2, 1, x % 2 ? BOAR[0] : BOAR[1]); }
  // голова клином вниз-вправо
  sPoly(s, [[21, 14], [27.5, 18], [29, 22.5], [22.5, 23.5], [20, 19]], BOAR, 0.06);
  // пятачок
  sEl(s, 29.2, 21.8, 1.5, 1.8, SNOUT, 0.1);
  sset(s, 29.6, 21.2, SNOUT[0]); sset(s, 29.6, 22.4, SNOUT[0]);
  // ухо
  sPoly(s, [[21, 14.5], [21.8, 11.2], [23.6, 14.6]], BOAR[3]);
  sset(s, 25, 17.6, EYE); sset(s, 24.6, 17.2, BOAR[4]);
  outline(s);
  // клык поверх обводки — загнут вверх
  sset(s, 26.6, 23.6, TUSK[1]); sset(s, 27.4, 23.4, TUSK[2]); sset(s, 28, 22.6, TUSK[2]); sset(s, 28.2, 21.6, TUSK[1]);
  return s;
}

function hedgehog(f = 0) {
  const s = Spr();
  const ny = [0, -1, 0.7][f], qs = [0, 0.8, -0.5][f]; // носик и иглы
  const r = rng(7);
  sEl(s, 15, 21, 9, 6, SPINE, -0.1);
  // иглы: тёмные лучи из спины наружу со светлыми кончиками, ряды внахлёст
  for (let row = 0; row < 3; row++) for (let i = 0; i < 13; i++) {
    const a = Math.PI * (1.05 + (i + (row % 2) * 0.5) / 13 * 0.95);
    const ox = 15 + Math.cos(a) * (4 + row * 1.6), oy = 22 + Math.sin(a) * (3 + row * 1.2);
    const len = 5 + r() * 2.5 + (row === 2 ? qs : 0) + (i % 3 === 0 ? qs * 0.6 : 0);
    const ex = ox + Math.cos(a) * len * 1.15, ey = oy + Math.sin(a) * len * 0.95;
    sLine(s, ox, oy, ex, ey, 1, SPINE[row === 2 ? 1 : 0]);
    sset(s, ex, ey, SPINE[4]);
  }
  // мордочка вправо
  sEl(s, 24.5, 23 + ny * 0.5, 4.4, 3.2, R(['#6a5040', '#9a7a60', '#c0a080', '#dcc0a0']), 0.08);
  sEl(s, 28.6, 23.7 + ny, 1.4, 1.2, R(['#100a08', '#2a1c14']), 0.1);
  sset(s, 24.5, 21.5 + ny * 0.5, EYE); sset(s, 22.5, 20.5, hex('#a08070'));
  sEl(s, 12, 27, 2, 1.3, R(['#4a3628', '#6a5040']), 0); sEl(s, 21, 27, 2, 1.3, R(['#4a3628', '#6a5040']), 0);
  outline(s);
  return s;
}
function rampPick(ramp, t) { return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(t * ramp.length)))]; }

function vole(f = 0) {
  const s = Spr();
  const ew = [0, -1, 0][f]; // ушко
  // хвостик
  sLine(s, 9, 25.5, 3, 24, 1, hex('#8a7668'));
  sEl(s, 15, 22.5, 6.5, 5, VOLE, 0.02);
  sEl(s, 21.5, 21.5, 4, 3.5, VOLE, 0.07);
  sEl(s, 19 + (f === 1 ? 0.6 : 0), 18.2 + ew, 1.6, 1.5, VOLE, 0.1);
  sEl(s, 19 + (f === 1 ? 0.6 : 0), 18.2 + ew, 0.8, 0.7, R(['#a07870', '#c49a90']), 0);
  sset(s, 22.5, 20.5, EYE); sset(s, 22, 20, VOLE[4]);
  sset(s, 25.6, 22.2, hex('#c08a88'));
  sEl(s, 13, 27.3, 1.8, 0.9, VOLE, -0.1); sEl(s, 19, 27.3, 1.8, 0.9, VOLE, -0.1);
  outline(s);
  if (f === 2) { sset(s, 27, 20, VOLE[1]); sset(s, 28, 19.5, VOLE[1]); sset(s, 27, 24, VOLE[1]); sset(s, 28, 24.5, VOLE[1]); }
  else { sset(s, 27, 21, VOLE[1]); sset(s, 27, 23, VOLE[1]); if (f === 1) { sset(s, 28, 21, VOLE[1]); sset(s, 28, 23, VOLE[1]); } }
  return s;
}

function worm(f = 0) {
  const s = Spr();
  const wv = (i) => (f ? Math.sin(i * 1.7 + f * 2.1) * 1.3 : 0); // извивается
  // земля внизу
  sEl(s, 16, 30.5, 15.5, 2.6, P.SOIL, 0.1);
  const pts = path([[2, 27], [4, 19], [7, 15], [10.5, 19], [11, 25], [14, 27.5], [18, 24], [19, 17], [22.5, 12], [26, 15], [27, 20], [29.5, 23]].map(([x, y], i) => [x + wv(i) * 0.8, Math.min(28, y + wv(i + 3))]));
  pts.forEach(([x, y], i) => { const t = i / (pts.length - 1); const r = 1.6 + Math.sin(t * Math.PI) * 0.5; sEl(s, x, y, r, r, P.PINK, 0.02); });
  // кольца
  pts.forEach(([x, y], i) => { if (i % 4 === 2) sset(s, x, y, P.PINK[1]); });
  // поясок
  const k = pts[Math.floor(pts.length * 0.62)]; sEl(s, k[0], k[1], 2.2, 2.2, R(['#8a3a4a', '#c05a6a', '#e48a96']), 0.05);
  const h = pts[pts.length - 1]; sset(s, h[0] - 0.5, h[1] - 1, P.PINK[4]);
  outline(s);
  return s;
}

function anthill(f = 0) {
  const s = Spr();
  const r = rng(11);
  // куча хвои — высокий купол
  sEl(s, 16, 28, 14.5, 13, NEEDLE, 0.12);
  sEl(s, 15.5, 16.5, 7, 6, NEEDLE, 0.16);
  for (let y = 29; y < 32; y++) for (let x = 0; x < 32; x++) s.px[y * 32 + x] = null;
  // хвоинки штрихами, светлые и тёмные
  for (let i = 0; i < 110; i++) {
    const x = 2 + r() * 28, y = 13 + r() * 16;
    const dx = (x - 16) / 14, dy = (y - 28) / 15; if (dx * dx + dy * dy > 0.85) continue;
    const a = r() * Math.PI;
    sLine(s, x, y, x + Math.cos(a) * 1.8, y + Math.sin(a) * 1.8, 1, r() < 0.55 ? NEEDLE[4] : NEEDLE[1]);
  }
  // входы
  sEl(s, 19, 24, 1.5, 1.1, R(['#0e0806', '#1e140c']), 0);
  sEl(s, 11, 20, 1.2, 0.9, R(['#0e0806', '#1e140c']), 0);
  outline(s);
  // муравьи: голова-грудь-брюшко и лапки, на светлом фоне читаются
  const ant = (x, y) => {
    const k = hex('#160806'), m = hex('#4a1c10');
    sset(s, x, y, k); sset(s, x + 1, y, m); sset(s, x + 2, y, k); sset(s, x + 3, y, k);
    sset(s, x + 1, y + 1, k); sset(s, x + 2, y - 1, k);
  };
  const mv = [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [1, 0, -1, 1, -1, 0, 1, 0, 1, 1, 0, 0, 0, 0], [2, 0, -2, 1, -1, 1, 0, 1, 1, 1, 1, -1, 0, 0]][f];
  [[7, 23], [19, 17], [13, 27], [23, 21.5], [14, 15], [26, 30], [2, 30]].forEach(([x, y], i) => ant(x + mv[i * 2], y + mv[i * 2 + 1]));
  return s;
}

function fungus(f = 0) {
  const s = Spr();
  // две полки трутовика слева (растут из ствола)
  const shelf = (y, w) => {
    sEl(s, 1 + w * 0.5, y, w, 3.6, SHELF, 0.06);
    for (let i = 0; i < 3; i++) sEl(s, 0.5 + w * 0.45, y - 1 + i * 0.1, w * (0.85 - i * 0.22), 2.6 - i * 0.6, SHELF, 0.1 + i * 0.07);
    // светлая кромка снизу
    sLine(s, 1, y + 2.6, w * 1.4, y + 2.2, 1.4, R(['#c8b896', '#e8dcc0', '#f6eedc']));
  };
  shelf(12, 12);
  shelf(22, 10);
  outline(s);
  if (f) { // облачко спор
    const SP = [hex('#f2e6c4'), hex('#d8c89a')];
    const pts = f === 1 ? [[13, 17], [15, 16], [14, 18], [17, 18]] : [[15, 14], [17, 13], [14, 15], [19, 15], [12, 16], [18, 12]];
    pts.forEach(([x, y], i) => sset(s, x, y, SP[i % 2]));
  }
  return s;
}

function mistletoe(dry) {
  const s = Spr();
  const L = dry ? DRY : R(['#203a14', '#33561c', '#4f7a28', '#74a03a', '#9cc458', '#c4e08a']);
  const r = rng(dry ? 31 : 23);
  // веточки
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; sLine(s, 16, 16, 16 + Math.cos(a) * 11, 16 + Math.sin(a) * 11, 1.4, dry ? R(['#3a2a1a', '#5a4430', '#7a6048']) : R(['#3a5a1e', '#5a7a2c', '#7a9a3c'])); }
  // листья-пары по шару
  for (let i = 0; i < (dry ? 22 : 34); i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 11.5;
    const x = 16 + Math.cos(a) * d, y = 16 + Math.sin(a) * d * 0.95;
    sEl(s, x, y, 2.6, 1.3, L, (16 - y) / 40 + (16 - x) / 60, a + 1.2 + r() * 0.6);
  }
  outline(s);
  // ягоды
  const B = dry ? R(['#6a5a3c', '#8c7a56', '#a89470']) : R(['#a8a090', '#dcd8c8', '#f4f2e8', '#ffffff']);
  const spots = [[12, 11], [19, 9], [22, 15], [15, 16], [10, 19], [18, 21], [24, 21], [13, 24], [7, 14]];
  for (const [x, y] of (dry ? spots.filter((_, i) => i % 2) : spots)) {
    sEl(s, x, y, 1.3, 1.3, B, 0.1);
    if (!dry) sset(s, x - 0.5, y - 0.5, SHINE);
  }
  return s;
}

const frames = (name, make, n) => { const o = {}; for (let i = 0; i < n; i++) o[i ? `${name}~${i}` : name] = () => make(i); return o; };
const hangSway = (make, a) => (f) => (f ? sway(make(), [0, a, -a][f], 0, 31) : make());
const grounded = (make, a) => (f) => (f ? sway(make(), [0, a, -a][f], 31, 4) : make());
const cg = () => caterpillarHang(CAT_G, false), cb = () => caterpillarHang(CAT_B, true);
const bushBase = (n) => () => artSprite(n);

register({
  ...frames('snake', snake, 3),
  ...frames('caterpillarGreen', (f) => caterpillar(CAT_G, false, f), 3),
  ...frames('caterpillarBlack', (f) => caterpillar(CAT_B, true, f), 3),
  ...frames('caterpillarGreenHang', hangSway(cg, 1.6), 3),
  ...frames('caterpillarBlackHang', hangSway(cb, 1.6), 3),
  ...frames('cocoon', hangSway(cocoon, 1.6), 3),
  ...frames('bear', bear, 3),
  ...frames('beaver', beaver, 3),
  ...frames('beetle', beetle, 3),
  ...frames('leafBeetle', leafBeetle, 3),
  ...frames('squirrel', squirrel, 3),
  ...frames('moose', moose, 3),
  wolf,
  fox,
  boar,
  ...frames('hedgehog', hedgehog, 3),
  ...frames('vole', vole, 3),
  ...frames('worm', worm, 3),
  ...frames('anthill', anthill, 3),
  ...frames('fungus', fungus, 3),
  mistletoe: () => mistletoe(false),
  mistletoeDry: () => mistletoe(true),
});
void bushBase; void grounded;

const REST = (n) => new Array(n).fill(0);
registerIdle({
  snake: { seq: [0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 0, 0, 0, 1, 2, 0, 0, 0, 0], ms: 150 },
  caterpillarGreen: { seq: [0, 1, 2, 1], ms: 240 },
  caterpillarBlack: { seq: [0, 1, 2, 1], ms: 240 },
  caterpillarGreenHang: { seq: [0, 1, 0, 2], ms: 420 },
  caterpillarBlackHang: { seq: [0, 2, 0, 1], ms: 420 },
  cocoon: { seq: [0, 1, 0, 2], ms: 520 },
  bear: { seq: [...REST(7), 1, 1, ...REST(5), 2, 0, 2, ...REST(6)], ms: 220 },
  beaver: { seq: [...REST(8), 1, 2, 0, 1, 2, ...REST(10)], ms: 150 },
  beetle: { seq: [0, 1, 2, 1, 0, 2, 1, 2], ms: 170 },
  leafBeetle: { seq: [0, 1, 2, 1, 0, 2, 1, 2], ms: 170 },
  squirrel: { seq: [...REST(7), 1, 2, 1, 2, 0, ...REST(6)], ms: 130 },
  moose: { seq: [...REST(8), 1, 1, 1, ...REST(5), 2, 2, ...REST(6)], ms: 260 },
  hedgehog: { seq: [...REST(5), 1, 2, 1, 0, 1, ...REST(6), 2, 0], ms: 190 },
  vole: { seq: [...REST(4), 1, 2, 1, 0, 2, 1, ...REST(5)], ms: 140 },
  worm: { seq: [0, 1, 2, 1], ms: 260 },
  anthill: { seq: [0, 1, 2, 1], ms: 260 },
  fungus: { seq: [...REST(10), 1, 2, 0, 0, ...REST(10)], ms: 330 },
});
