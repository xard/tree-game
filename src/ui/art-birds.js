// Рисунки птиц, летунов, яиц, гнезда и улья — новая графика 32×32 (22.12.2026). Мордой вправо.
import { register, Spr, sset, sget, sEl, sPoly, sLine, outline, R, P, DARK, hex, rampF } from './art.js';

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

function bird() {
  const s = Spr();
  sEl(s, 7, 21, 6, 2.2, P.BLUE, -0.1, 0.45); // хвост
  sEl(s, 14, 18.5, 8, 6.5, P.BLUE);
  sEl(s, 17.5, 20.5, 5.5, 4.8, P.YELLOW, 0.05);
  sEl(s, 11.5, 17.5, 5.5, 3.4, P.BLUE, -0.15, 0.25); // крыло
  sLine(s, 8, 16.5, 14, 15.5, 1, P.WHITE[2]);
  sEl(s, 20.5, 11, 5.5, 5, P.BLUE, 0.05);
  sEl(s, 21.8, 12.5, 3.3, 2.4, P.WHITE, 0.15);
  for (let x = 17; x <= 25; x++) sset(s, x, 10.6 + (x - 17) * 0.1, P.BLACK[1]); // полоска через глаз
  sset(s, 22.5, 10.5, DARK); sset(s, 22, 9.6, P.WHITE[3]);
  sset(s, 26, 12, BEAK); sset(s, 27, 12, BEAK); sset(s, 26, 13, BEAK);
  feet(s, [15, 19], 25, P.GREY[1]);
  return outline(s);
}

function eagle() {
  const s = Spr();
  sPoly(s, [[4, 26], [11, 22], [12, 27], [6, 30]], P.WHITE); // белый хвост
  sEl(s, 14.5, 19.5, 10, 8, EAGLE);
  sEl(s, 11, 18.5, 8.5, 5.5, EAGLE, -0.12, 0.35); // крыло
  for (let i = 0; i < 4; i++) sLine(s, 6 + i * 3, 20 + i * 0.5, 8 + i * 3, 23 + i * 0.4, 1, EAGLE[0]);
  sEl(s, 17.5, 9.5, 6.5, 5.8, P.WHITE, 0.05);
  sPoly(s, [[22, 8], [28, 9.5], [28.5, 13.5], [26, 12], [22, 12.5]], P.YELLOW); // крюк клюва
  sset(s, 28, 13, P.YELLOW[1]);
  sset(s, 20.5, 8, DARK); sset(s, 19.5, 7, P.WHITE[0]); sset(s, 20.5, 7, P.WHITE[0]); sset(s, 21.5, 7, P.WHITE[0]); // бровь
  feet(s, [12, 18], 27.5, P.YELLOW[2]);
  sset(s, 11, 29, DARK); sset(s, 19, 29, DARK);
  return outline(s);
}

function woodpecker() {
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
  return outline(s);
}

function cuckoo() {
  const s = Spr();
  sEl(s, 7, 24, 7.5, 2.3, P.GREY, -0.05, 0.62); // длинный хвост
  for (const [x, y] of [[5, 26], [7, 24], [9, 22], [4, 28]]) sset(s, x, y, P.WHITE[3]);
  sEl(s, 15, 18, 8.5, 6, P.GREY, 0.1);
  sEl(s, 18.5, 20.5, 5.2, 4.2, P.WHITE, 0.05);
  bands(s, (x, y) => x >= 14 && y >= 18 && y % 2 === 0 && (x - 18.5) ** 2 / 30 + (y - 20.5) ** 2 / 19 < 1, P.GREY);
  sEl(s, 12, 17, 6.5, 3.4, P.GREY, -0.15, 0.3); // крыло
  sEl(s, 21, 11, 5, 4.5, P.GREY, 0.12);
  sset(s, 22.5, 10, DARK); for (const [x, y] of [[21.5, 10], [23.5, 10], [22.5, 9], [22.5, 11]]) sset(s, x, y, P.YELLOW[3]);
  sset(s, 26, 11.5, BEAK); sset(s, 27, 12, BEAK); sset(s, 26, 12.5, P.YELLOW[1]);
  feet(s, [16, 20], 23.5, P.YELLOW[2]);
  return outline(s);
}

function crow() {
  const s = Spr();
  sPoly(s, [[2, 22], [9, 18], [11, 23], [4, 26]], CROW); // хвост
  sEl(s, 14, 19, 9, 6, CROW, 0.05);
  sEl(s, 12, 18, 7.5, 4.3, CROW, -0.1, 0.25);
  sLine(s, 8, 16.5, 16, 15.2, 1, CROW[4]); // синий отлив
  sEl(s, 21.5, 11.5, 5.2, 4.6, CROW, 0.08);
  sPoly(s, [[25, 10], [31, 12.5], [25, 14.5]], R(['#1e1e22', '#3a3a40', '#56565e']));
  sset(s, 22.5, 10.5, P.GREY[2]); sset(s, 22.5, 9.5, CROW[4]);
  feet(s, [13, 17], 25, CROW[1]);
  return outline(s);
}

function owl() {
  const s = Spr();
  sPoly(s, [[7, 3], [11, 8], [7, 9]], OWL); // ушки
  sPoly(s, [[25, 3], [25, 9], [21, 8]], OWL);
  sEl(s, 16, 18.5, 9.5, 11.5, OWL, 0.05);
  sEl(s, 16, 23, 6, 6, P.CREAM, -0.05);
  for (const [x, y] of [[13, 20], [17, 21], [15, 24], [19, 24], [13, 26], [17, 27]]) { sset(s, x, y, OWL[1]); sset(s, x + 1, y, OWL[1]); }
  sEl(s, 12, 12, 4.4, 4.2, P.CREAM, 0.05);
  sEl(s, 20, 12, 4.4, 4.2, P.CREAM, 0.05);
  for (const cx of [12, 20]) { sEl(s, cx, 12, 2.4, 2.4, P.YELLOW, 0.2); sEl(s, cx, 12, 1.2, 1.2, [DARK]); sset(s, cx - 1, 11, P.WHITE[3]); }
  sset(s, 16, 15, P.YELLOW[0]); sset(s, 16, 16, P.YELLOW[0]); sset(s, 15, 15, P.YELLOW[1]);
  sEl(s, 8.5, 20, 2.5, 6.5, OWL, -0.15); sEl(s, 23.5, 20, 2.5, 6.5, OWL, -0.2); // крылья
  feet(s, [13, 19], 29.5, P.YELLOW[2]);
  return outline(s);
}

function bee() {
  const s = Spr();
  const wings = Spr();
  sEl(wings, 13, 10.5, 3.4, 5.2, WING, 0.05, -0.4);
  sEl(wings, 18.5, 11, 3, 4.6, WING, 0.05, 0.3);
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

function butterflyArt(main, spot, body = P.BLACK) {
  const half = (flip) => {
    const w = Spr();
    sEl(w, 9.5, 11, 6.8, 5.6, main, 0.08, -0.5); // верхнее крыло
    for (const [x, y] of [[4, 8], [5, 7], [6, 6], [3, 10], [7, 6]]) sset(w, x, y, body[1]);
    sset(w, 7, 10, spot); sset(w, 8, 10, spot); sset(w, 7, 11, spot);
    outline(w, 0.6);
    const l = Spr();
    sEl(l, 11, 21, 4.6, 5, main, -0.12, 0.45); // нижнее крыло
    sset(l, 10, 23, spot); sset(l, 11, 23, spot);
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

function chickArt(fluff, gape, eyeC = DARK) {
  const s = Spr();
  sEl(s, 16, 22, 9, 7.5, fluff, 0.05);
  sEl(s, 7.5, 21, 2.5, 4, fluff, -0.15); sEl(s, 24.5, 21, 2.5, 4, fluff, -0.15); // крылышки
  sEl(s, 16, 12, 7, 6, fluff, 0.1);
  for (const [x, y] of [[13, 5], [15, 4], [17, 5], [19, 4]]) { sset(s, x, y, fluff[2]); sset(s, x, y + 1, fluff[3]); }
  // разинутый клюв
  sPoly(s, [[9, 12], [23, 12], [16, 9]], P.YELLOW);
  sPoly(s, [[9.5, 13], [22.5, 13], [16, 19]], P.YELLOW, -0.1);
  sPoly(s, [[11.5, 13], [20.5, 13], [16, 17]], gape);
  sset(s, 11.5, 9.5, eyeC); sset(s, 20.5, 9.5, eyeC);
  return outline(s);
}

function nest() {
  const s = Spr();
  for (let y = 11; y < 26; y++) for (let x = 2; x < 30; x++) {
    const dx = (x + 0.5 - 16) / 13.5, dy = (y + 0.5 - 15) / 9;
    if (dx * dx + dy * dy > 1) continue;
    const st = Math.sin(x * 1.3 + y * 2.1) > 0.3 ? 0.18 : Math.sin(x * 0.7 - y * 1.7) > 0.6 ? -0.2 : -0.05;
    sset(s, x, y, rampF(P.TWIG, 0.55 - dy * 0.35 - dx * 0.18 + st));
  }
  sEl(s, 16, 12.5, 10, 2.4, R(['#140d08', '#24180e', '#36261a']), -0.2); // ямка
  for (let x = 4; x < 28; x++) sset(s, x, 14 + (x % 3 === 0 ? 1 : 0), rampF(P.TWIG, x % 2 ? 0.85 : 0.65));
  sLine(s, 3, 13, 0, 10, 1, P.TWIG[2]); sLine(s, 27, 14, 31, 11, 1, P.TWIG[3]); sLine(s, 9, 24, 6, 27, 1, P.TWIG[1]);
  return outline(s);
}

function hive() {
  const s = Spr();
  sLine(s, 16, 0, 16, 5, 2, P.TWIG, 0.1);
  const rings = [[8, 5], [12.5, 8], [17, 10], [21.5, 10.5], [26, 8.5]];
  rings.forEach(([y, rx], i) => sEl(s, 16, y, rx, 3.2, HONEY, 0.05 - i * 0.03));
  for (const [y, rx] of rings.slice(1)) for (let x = Math.round(16 - rx + 1.5); x < 16 + rx - 1.5; x++) sset(s, x, y - 2.6, HONEY[0]);
  sEl(s, 16, 23, 2.4, 2, R(['#120a04', '#24160a']), -0.3); // леток
  return outline(s);
}

register({
  bird,
  eagle,
  woodpecker,
  cuckoo,
  crow,
  owl,
  bee,
  chick: () => chickArt(R(['#5e5446', '#8a7c66', '#b4a68c', '#d8ccb0']), R(['#8a1a10', '#d23a1c', '#f26a2a'])),
  crowChick: () => chickArt(R(['#1e2030', '#343a50', '#4e5670', '#727c96']), R(['#8a2a3a', '#d25a6a', '#f290a0'])),
  eagleChick: () => {
    const s = Spr();
    const F = R(['#9a978f', '#c8c4b8', '#e6e2d6', '#fbf9f2']);
    sEl(s, 15, 21, 9, 7, F, 0.05);
    sEl(s, 9, 21, 3, 4.5, F, -0.15, 0.3);
    sEl(s, 18, 11.5, 6, 5.5, F, 0.1);
    sPoly(s, [[22, 10.5], [27.5, 11.5], [27, 15], [22.5, 14]], P.YELLOW);
    sset(s, 20, 10, DARK);
    for (const [x, y] of [[16, 5], [18, 5], [17, 4]]) sset(s, x, y, F[2]);
    feet(s, [12, 18], 28, P.YELLOW[2]);
    return outline(s);
  },
  butterfly: () => butterflyArt(P.ORANGE, P.WHITE[3]),
  butterflyGreen: () => butterflyArt(R(['#1f4a1a', '#3a7a26', '#62a83a', '#9ad25a']), P.YELLOW[4]),
  butterflyBlack: () => butterflyArt(R(['#141018', '#2a2230', '#463a4e', '#66566e']), P.CREAM[3], R(['#060508', '#141018', '#28222e'])),
  egg: () => eggArt(R(['#b8a888', '#dccfb4', '#f2ead8', '#fffbf0']), null),
  redEgg: () => eggArt(R(['#6a2416', '#a8442a', '#d0704a', '#eea07a']), hex('#4a160c')),
  crowEgg: () => eggArt(R(['#4a7a74', '#74a8a0', '#a2d0c6', '#d0eee6']), hex('#2a3a34')),
  eagleEgg: () => eggArt(R(['#a8987a', '#d0c2a4', '#ece2c8', '#fbf6e8']), hex('#7a4a26'), true),
  nest,
  hive,
});
