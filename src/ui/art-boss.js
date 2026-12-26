// Рисунки 26.12.2026: медведь-хозяин, плотина, капля силы, закрытая карта, куст с ульем. Крупные — 48 и 56 пикселей,
// чтобы точка рисунка на поле была того же размера, что у обычных зверей.
import { register, registerIdle, artSprite, Spr, sEl, sLine, sPoly, sset, sget, outline, over, P, R, hex } from './art.js';

const FUR = R(['#1c100a', '#331c10', '#4f2e1a', '#6e4428', '#8e5e3a', '#b08256']);
const MUZZLE = R(['#5a3c26', '#8a6844', '#b48e62', '#d8b688']);
const LOG = R(['#3a2414', '#5c3a1e', '#80542c', '#a4723e', '#c89a5e']);
const CUT = R(['#a87a44', '#d0a468', '#ecca92', '#f8e4b8']);
const MUD = R(['#2a2018', '#44342a', '#5e4a3a', '#7a624c']);
const DROP = R(['#0e4a5e', '#14708a', '#1e9cb4', '#4cc8d4', '#96ecea', '#e0fffa']);
const BACK = R(['#1e2a22', '#2c4032', '#3e5a44', '#56785a', '#7a9c76']);
const EYE = hex('#120c0a');
const SHINE = hex('#fbf5e6');

// Медведь-хозяин: идёт на четырёх, мордой вправо, горб, седой загривок, шрам. f: 1–2 — шаг, 3 — ест, 4 — встал на дыбы
function boss(f = 0) {
  const s = Spr(56, 56);
  if (f === 4) {
    // на дыбах: лапы вверх, бьёт
    sEl(s, 22, 48, 5, 6, FUR, -0.08); sEl(s, 33, 48, 5, 6, FUR, 0);
    sEl(s, 27, 34, 11, 15, FUR, 0.02);
    sEl(s, 29, 36, 6, 9, FUR, 0.16);
    sLine(s, 34, 24, 46, 15, 6, FUR, 0.08); sLine(s, 21, 25, 13, 16, 6, FUR, -0.06);
    sEl(s, 25, 8, 3, 3, FUR, 0); sEl(s, 34, 8, 3, 3, FUR, 0.05);
    sEl(s, 30, 14, 8.5, 7.5, FUR, 0.08);
    sEl(s, 36, 17, 5, 3.6, MUZZLE, 0.06);
    sEl(s, 40, 15.6, 1.6, 1.4, R(['#100a08', '#2a1c14']), 0);
    sPoly(s, [[33, 20], [40, 19], [36, 23]], R(['#6a1c1c', '#a83434']), 0.1);
    sset(s, 33, 12, EYE); sset(s, 34, 12, EYE); sset(s, 33, 11, SHINE);
    outline(s);
    for (const [x, y] of [[47, 11], [49, 13], [49, 16], [11, 11], [9, 13], [10, 16]]) { sset(s, x, y, P.CREAM[3]); sset(s, x, y + 1, P.CREAM[1]); }
    return s;
  }
  const a = f === 1 ? 3 : f === 2 ? -3 : 0;
  const hy = f === 3 ? 9 : f === 2 ? 1 : 0;
  // дальние ноги темнее
  sLine(s, 15, 38, 16 - a, 51, 6, FUR, -0.2); sLine(s, 36, 38, 36 + a, 51, 6, FUR, -0.2);
  sEl(s, 6, 30, 2.6, 2.4, FUR, 0);
  sEl(s, 20, 33, 15, 11, FUR, 0.0);
  sEl(s, 33, 29, 11, 12, FUR, 0.04); // горб
  // ближние ноги
  sLine(s, 11, 38, 11 + a, 51, 7, FUR, 0.02); sLine(s, 32, 38, 32 - a, 51, 7, FUR, 0.05);
  sEl(s, 13 + a, 52, 4.4, 2.4, FUR, 0.05); sEl(s, 34 - a, 52, 4.4, 2.4, FUR, 0.08);
  // седой загривок
  for (let k = 0; k < 9; k++) sLine(s, 24 + k * 1.8, 19.5 - Math.sin(k / 8 * Math.PI) * 2.6, 22.6 + k * 1.8, 24, 1, FUR, 0.34);
  // голова
  sEl(s, 40, 17 + hy, 2.8, 2.8, FUR, -0.05);
  sEl(s, 44, 25 + hy, 7.4, 6.6, FUR, 0.1);
  sEl(s, 45, 18 + hy, 2.8, 2.8, FUR, 0.05); sEl(s, 45, 18.4 + hy, 1.2, 1.2, FUR, -0.25);
  sEl(s, 50, 28 + hy, 4.4, 3.2, MUZZLE, 0.08);
  sEl(s, 53.4, 26.6 + hy, 1.6, 1.4, R(['#100a08', '#2a1c14']), 0);
  sset(s, 47, 23 + hy, EYE); sset(s, 48, 23 + hy, EYE); sset(s, 47, 22 + hy, SHINE);
  for (let k = 0; k < 4; k++) sset(s, 43 + k * 0.6, 21 + k * 1.6 + hy, MUZZLE[3]); // шрам
  outline(s);
  for (const x of [15, 17]) sset(s, x + a, 53, P.CREAM[2]);
  for (const x of [36, 38]) sset(s, x - a, 53, P.CREAM[2]);
  return s;
}

function logAt(s, x, y, w, r) {
  sLine(s, x, y, x + w, y, r * 2, LOG, 0.08);
  for (let k = 3; k < w - 2; k += 5) sset(s, x + k, y - 1 + (k % 2), LOG[1]);
  sEl(s, x + w, y, r * 0.8, r, CUT, 0.1);
  sset(s, x + w, y, LOG[2]);
}
// Плотина: n брёвен, третий ряд — с ветками и глиной
function dam(n) {
  const s = Spr(48, 48);
  sEl(s, 24, 46, 22, 3, MUD, 0);
  logAt(s, 4, 41, 38, 4);
  if (n > 1) { logAt(s, 8, 33, 32, 4); sEl(s, 14, 37, 4, 2, MUD, 0.1); sEl(s, 30, 37, 5, 2, MUD, 0.05); }
  if (n > 2) {
    logAt(s, 5, 25, 34, 4);
    sEl(s, 22, 29, 6, 2, MUD, 0.1);
    for (const [a, b, c, d] of [[10, 22, 4, 12], [19, 21, 23, 9], [31, 21, 38, 12], [36, 30, 45, 24]]) sLine(s, a, b, c, d, 1.6, LOG, 0);
    for (const [x, y] of [[4, 12], [24, 9], [38, 12], [21, 13]]) sEl(s, x, y, 2.6, 1.8, P.GREEN, 0.15);
  }
  return outline(s);
}
function logArt() {
  const s = Spr();
  logAt(s, 4, 17, 23, 3.6);
  sLine(s, 11, 14, 8, 9, 1.4, LOG, 0); sEl(s, 8, 8, 2.6, 1.8, P.GREEN, 0.15);
  return outline(s);
}
// Капля жизненной силы: бирюзовая — не путать со светом (жёлтый) и дождём
function drop(f = 0) {
  const s = Spr();
  const w = [0, 0.7, -0.6][f];
  for (let y = 2; y < 21; y++) { const t = (y - 2) / 19; sEl(s, 16, y, 0.6 + t ** 1.35 * (9 + w), 1.2, DROP, 0.04); }
  sEl(s, 16, 20.5 - w * 0.4, 9.6 + w, 9 - w, DROP, 0.04);
  sEl(s, 12.4, 18, 2, 3.2, DROP, 0.5, 0.3);
  // листок внутри — сила дерева
  sLine(s, 16, 27, 18, 19, 1, DROP[5]); sEl(s, 19.6, 19.4, 2.6, 1.6, DROP, 0.55, -0.6);
  return outline(s);
}
// Закрытая карта вредителя: рубашка со следом
function cardBack() {
  const s = Spr();
  for (let y = 2; y < 30; y++) for (let x = 5; x < 27; x++) {
    const edge = x < 7 || x > 24 || y < 4 || y > 27;
    sset(s, x, y, edge ? BACK[4] : BACK[(x + y) % 4 === 0 ? 2 : 1]);
  }
  sEl(s, 16, 19, 4, 3.4, P.CREAM, 0.1);
  for (const [x, y] of [[10.6, 14], [14, 11], [18, 11], [21.4, 14]]) sEl(s, x, y, 1.5, 2, P.CREAM, 0.1);
  return outline(s);
}
function bushHive(name) {
  const s = Spr();
  over(s, artSprite(name));
  const H = R(['#5a3a14', '#8c6024', '#c08a34', '#e8b850', '#fbe08a']);
  for (const [y, rx] of [[14, 3.6], [17.4, 5.2], [21, 5]]) sEl(s, 14, y, rx, 2.4, H, 0.05);
  for (let x = 9; x <= 19; x++) { if (x > 10 && x < 18) sset(s, x, 15.6, H[1]); sset(s, x, 19.2, H[1]); }
  sEl(s, 14, 22, 1.4, 1.2, R(['#140c06', '#2a1a0c']), 0);
  return s;
}

register({
  bossBear: () => boss(0), 'bossBear~1': () => boss(1), 'bossBear~2': () => boss(2), 'bossBear~3': () => boss(3), 'bossBear~4': () => boss(4),
  dam1: () => dam(1), dam2: () => dam(2), dam3: () => dam(3),
  log: () => logArt(),
  drop: () => drop(0), 'drop~1': () => drop(1), 'drop~2': () => drop(2),
  cardBack: () => cardBack(),
  bushHive: () => bushHive('bush'), 'bushHive~1': () => bushHive('bush~1'), 'bushHive~2': () => bushHive('bush~2'),
});
registerIdle({
  drop: { seq: [0, 1, 0, 2], ms: 320 },
  bushHive: { seq: [0, 1, 0, 2], ms: 700 },
});
