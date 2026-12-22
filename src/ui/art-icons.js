// Значки: огонь, дым, лёд, погода, сезоны, карты, замок (новая графика 22.12.2026).
// Всё 32×32, свет слева сверху, тёмный контур. Значки должны читаться и на 16–24 пикселях — крупный силуэт.
import { register, registerIdle, artSprite, hasArt, Spr, sset, sget, sEl, sPoly, sLine, outline, over, rampF, R, P, hex, mix, rng, clump, LEAF } from './art.js';

// язык пламени: снизу шире, кверху сужается и клонится; ramp — от тёмного края к светлому центру
function flame(s, cx, base, h, w, lean, ramp) {
  for (let y = 0; y < h; y++) {
    const t = y / h; // 0 — низ, 1 — верх
    const hw = w * (t < 0.3 ? 0.7 + (t / 0.3) * 0.3 : Math.pow((1 - t) / 0.7, 0.85));
    const xc = cx + lean * t * t;
    for (let x = Math.floor(xc - hw); x <= xc + hw; x++) {
      const u = Math.abs(x + 0.5 - xc) / Math.max(0.6, hw);
      sset(s, x, base - y, rampF(ramp, 1 - u * 0.75 - t * 0.45));
    }
  }
}
function fireArt(big) {
  const s = Spr();
  const F = P.FIRE;
  if (big) {
    flame(s, 6, 31, 18, 4.5, -2, F);
    flame(s, 26, 31, 20, 4.5, 2, F);
    flame(s, 16, 31, 30, 7.5, 1.5, F);
    flame(s, 11, 31, 14, 3.5, -1, F);
    flame(s, 21, 31, 15, 3.5, 2, F);
  } else {
    flame(s, 8, 31, 14, 4, -2, F);
    flame(s, 24, 31, 16, 4, 2, F);
    flame(s, 16, 31, 24, 6.5, 1.5, F);
  }
  outline(s, 0.55);
  // искры
  for (const [x, y] of big ? [[4, 8], [27, 5], [20, 2]] : [[6, 10], [26, 9]]) { sset(s, x, y, F[4]); sset(s, x + 1, y, F[3]); }
  return s;
}

function cloud(s, cx, cy, sc, ramp, bias = 0) {
  sEl(s, cx - 7 * sc, cy + 1.5 * sc, 5.5 * sc, 4.2 * sc, ramp, bias);
  sEl(s, cx + 7 * sc, cy + 1.5 * sc, 5.5 * sc, 4.2 * sc, ramp, bias - 0.05);
  sEl(s, cx - 1 * sc, cy - 2 * sc, 7 * sc, 6 * sc, ramp, bias + 0.05);
  sEl(s, cx + 3 * sc, cy + 2.5 * sc, 7.5 * sc, 3.6 * sc, ramp, bias - 0.08);
}
const CLOUD = R(['#4a5260', '#6e7888', '#98a2b0', '#c4ccd6', '#eef2f6']);
const STORM = R(['#26282e', '#3c404a', '#565c68', '#767e8c', '#9aa2ae']);
const DROP = R(['#1e4a86', '#2f6fb0', '#5c9ad6', '#a8d2f2']);

register({
  fire: () => fireArt(false),
  wildfire: () => fireArt(true),

  smoke() { // клубы дыма: светлые, мягкие, без тёмного контура
    const s = Spr();
    const G = R(['#7d838c', '#a3a9b1', '#c6cbd1', '#e2e5e9', '#f4f5f7']);
    for (const [x, y, rx, ry, b] of [[9, 26, 6, 4.2, -0.1], [17, 27, 7, 4, -0.08], [24, 24, 5, 3.6, -0.05], [12, 19, 6.5, 4.6, 0], [21, 17, 6, 4.4, 0.04], [15, 11, 5.5, 4, 0.08], [22, 8, 4.2, 3.2, 0.12], [13, 4.5, 3.2, 2.6, 0.16]]) sEl(s, x, y, rx, ry, G, b);
    // рваные края: выщербить часть крайних точек, чтобы клубы не были гладкими камнями
    const r = rng(77);
    const cut = [];
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      if (!sget(s, x, y)) continue;
      const edge = !sget(s, x - 1, y) || !sget(s, x + 1, y) || !sget(s, x, y - 1) || !sget(s, x, y + 1);
      if (edge && r() < 0.35) cut.push(y * 32 + x);
    }
    for (const i of cut) s.px[i] = null;
    return s;
  },

  ice() { // сосульки по краю земли (верх клетки)
    const s = Spr();
    for (let x = 0; x < 32; x++) for (let y = 8; y < 13; y++) sset(s, x, y, rampF(P.ICE, 0.85 - (y - 8) * 0.12 + ((x * 5) % 7 === 0 ? 0.1 : 0)));
    for (const [x, len, w] of [[3, 13, 2.5], [9, 8, 2], [14, 16, 3], [20, 10, 2.2], [25, 14, 2.6], [30, 7, 1.8]]) {
      for (let y = 0; y < len; y++) {
        const hw = w * (1 - y / len);
        for (let xx = Math.floor(x - hw); xx <= x + hw; xx++) sset(s, xx, 13 + y, rampF(P.ICE, 0.75 - (xx - (x - hw)) / (2 * hw + 1) * 0.5 - y / len * 0.15));
      }
    }
    return outline(s, 0.5);
  },

  snowflake() {
    const s = Spr();
    const C = R(['#2f6fb0', '#6cb4e4', '#b0daf5', '#ffffff']);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      sLine(s, 16, 16, 16 + ca * 13, 16 + sa * 13, 2.4, C, 0.25);
      for (const d of [6, 10]) {
        const bx = 16 + ca * d, by = 16 + sa * d, k = d === 6 ? 4 : 3;
        for (const sg of [-1, 1]) { const b = a + sg * 0.9; sLine(s, bx, by, bx + Math.cos(b) * k, by + Math.sin(b) * k, 1.6, C, 0.2); }
      }
    }
    sEl(s, 16, 16, 2.6, 2.6, C, 0.3);
    return outline(s, 0.6);
  },

  autumnLeaf() { // кленовый лист
    const s = Spr();
    const L = LEAF.autumn[0];
    const pts = [[16, 1], [18.5, 7], [21.5, 5], [20.5, 10.5], [27.5, 7.5], [25, 13], [30.5, 15.5], [24, 18], [25.5, 21.5], [19, 20], [16.5, 24],
      [15.5, 24], [13, 20], [6.5, 21.5], [8, 18], [1.5, 15.5], [7, 13], [4.5, 7.5], [11.5, 10.5], [10.5, 5], [13.5, 7]];
    sPoly(s, pts, L, 0.05);
    for (const [x, y] of [[16, 4], [26, 10], [28, 16], [6, 10], [4, 16]]) sLine(s, 16, 19, x, y, 1, L[1]); // прожилки
    sLine(s, 16, 19, 17, 30, 1.5, P.TWIG, 0.3);
    return outline(s);
  },

  blossom() { // цветок яблони
    const s = Spr();
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; sEl(s, 16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 6, 5, P.PINK, 0.25, a); }
    sEl(s, 16, 16, 3.6, 3.6, P.YELLOW, 0.05);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + 0.6; sset(s, 16 + Math.cos(a) * 3.2, 16 + Math.sin(a) * 3.2, P.YELLOW[0]); }
    return outline(s);
  },

  sun() {
    const s = Spr();
    const Y = R(['#b8660e', '#e0901a', '#f4c430', '#fbe27a', '#fff6c8']);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, l = i % 2 ? 12 : 14;
      sLine(s, 16 + Math.cos(a) * 9, 16 + Math.sin(a) * 9, 16 + Math.cos(a) * l, 16 + Math.sin(a) * l, i % 2 ? 2.2 : 3, Y, 0.1);
    }
    sEl(s, 16, 16, 7.5, 7.5, Y, 0.12);
    return outline(s, 0.55);
  },

  rain() { // туча и капли
    const s = Spr();
    cloud(s, 16, 11, 1, CLOUD, 0.05);
    const drops = Spr();
    for (const [x, y] of [[7, 23], [14, 26], [21, 23], [26, 27], [10, 29]]) { sEl(drops, x, y, 1.5, 2.6, DROP, 0.1); sset(drops, x, y - 3, DROP[1]); }
    outline(s, 0.55);
    return over(s, outline(drops, 0.5));
  },

  lightning() { // грозовая туча с молнией
    const s = Spr();
    cloud(s, 16, 10, 1, STORM, 0.05);
    outline(s, 0.5);
    const b = Spr();
    sPoly(b, [[17, 15], [22, 15], [18, 21], [22, 21], [12, 31], [15, 23], [11, 23]], R(['#c48a10', '#f4c430', '#fbe27a', '#fffbe0']), 0.15);
    return over(s, outline(b, 0.6));
  },

  wind() { // три закрученные струи
    const s = Spr();
    const W = R(['#3a6a96', '#6c9cc6', '#a8cce6', '#e4f2fb']);
    sLine(s, 2, 10, 20, 10, 2.6, W, 0.15); // верхняя струя, завиток вверх
    for (let k = 0; k <= 18; k++) { const a = Math.PI / 2 - (k / 18) * Math.PI * 1.6; sEl(s, 20 + Math.cos(a) * 4, 6 + Math.sin(a) * 4, 1.3, 1.3, W, 0.15); }
    sLine(s, 6, 16.5, 29, 16.5, 2.6, W, 0.1); // средняя
    sLine(s, 2, 23, 21, 23, 2.6, W, 0.15); // нижняя, завиток вниз
    for (let k = 0; k <= 18; k++) { const a = -Math.PI / 2 + (k / 18) * Math.PI * 1.6; sEl(s, 21 + Math.cos(a) * 3.6, 26.6 + Math.sin(a) * 3.6, 1.3, 1.3, W, 0.12); }
    return outline(s, 0.55);
  },

  hurricane() { // смерч: воронка из полос, внизу пыль
    const s = Spr();
    const G = R(['#3c404a', '#5e6472', '#8a909c', '#b8bec8', '#e2e6ec']);
    for (let y = 1; y < 27; y++) {
      const t = y / 26, hw = 12.5 * (1 - t) ** 1.3 + 1.6, xc = 16 + Math.sin(t * 4) * 2.5 * t;
      for (let x = Math.floor(xc - hw); x <= xc + hw; x++) {
        const u = (x + 0.5 - xc) / hw;
        const band = Math.sin(y * 1.1 + u * 3) > 0.35 ? 0.18 : 0;
        sset(s, x, y, rampF(G, 0.62 - u * 0.3 + band - t * 0.1));
      }
    }
    outline(s, 0.5);
    const d = Spr();
    sEl(d, 8, 29, 3.5, 1.8, P.BROWN, 0.1);
    sEl(d, 24, 28.5, 3.5, 1.8, P.BROWN, 0.05);
    sEl(d, 16.5, 29.5, 2.6, 1.6, P.BROWN, 0.15);
    sEl(d, 4, 23, 1.6, 1.2, LEAF.autumn[0], 0.1);
    sEl(d, 27, 21, 1.6, 1.2, LEAF.summer ? LEAF.summer[0] : P.GREEN, 0.1);
    return over(s, outline(d, 0.5));
  },

  cardBranch() { // ветка с листочками
    const s = Spr();
    sLine(s, 3, 28, 26, 6, 3.4, P.BARK, 0.15);
    sLine(s, 14, 17, 9, 8, 2.2, P.BARK, 0.15);
    sLine(s, 19, 12, 27, 14, 2, P.BARK, 0.15);
    const lv = Spr();
    sEl(lv, 8, 6, 4.5, 2.6, P.GREEN, 0.15, -1);
    sEl(lv, 28, 4, 3.6, 2.4, P.GREEN, 0.15, -0.7);
    sEl(lv, 27, 17, 4, 2.4, P.GREEN, 0.1, 0.5);
    outline(s, 0.6);
    return over(s, outline(lv, 0.6));
  },

  cardLeaf() { // один крупный лист с прожилкой
    const s = Spr();
    const L = LEAF.spring[0];
    sEl(s, 17, 14, 12, 7, L, 0.1, -0.75);
    sLine(s, 9, 22, 25, 6, 1, L[1]);
    for (const [x, y, dx, dy] of [[13, 18, -3, -3], [17, 14, -3, -3], [21, 10, -3, -3], [13, 18, 3, 3], [17, 14, 3, 3], [21, 10, 3, 3]]) sLine(s, x, y, x + dx * 0.8, y + dy * 0.8 - (dx > 0 ? 1 : 0), 1, L[2]);
    sLine(s, 9, 22, 4, 28, 1.6, P.TWIG, 0.25);
    return outline(s);
  },

  cardBark() { // пласт коры
    const s = Spr();
    sPoly(s, [[8, 3], [24, 2], [26, 15], [25, 29], [7, 30], [6, 16]], P.BARK_OLD, 0.15);
    for (let y = 3; y < 30; y++) for (let x = 6; x < 27; x++) {
      if (!sget(s, x, y)) continue;
      const crack = (x + Math.round(Math.sin(y * 0.45) * 1.5)) % 6 === 0 || (y + (x > 16 ? 3 : 0)) % 9 === 0;
      if (crack) sset(s, x, y, P.BARK_OLD[0]);
      else if ((x + Math.round(Math.sin(y * 0.45) * 1.5)) % 6 === 1) sset(s, x, y, P.BARK_OLD[4]);
    }
    return outline(s);
  },

  cardTrunk() { // срез ствола с кольцами
    const s = Spr();
    // боковина ствола
    for (let y = 14; y < 29; y++) for (let x = 5; x < 27; x++) {
      const u = (x + 0.5 - 16) / 11;
      if (Math.abs(u) > 1) continue;
      sset(s, x, y, rampF(P.BARK, 0.6 - u * 0.45 + ((x * 3) % 5 === 0 ? -0.15 : 0)));
    }
    sEl(s, 16, 28.5, 11, 3.2, P.BARK, -0.2);
    // торец
    const W = R(['#7a5432', '#a87a4c', '#cf9a5f', '#e8c48e', '#f6deb0']);
    for (let y = 6; y < 23; y++) for (let x = 4; x < 29; x++) {
      const dx = (x + 0.5 - 16) / 11.5, dy = (y + 0.5 - 14) / 7.5, d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1) continue;
      let c = rampF(W, 0.8 - dx * 0.2 - dy * 0.2);
      if (d > 0.86) c = P.BARK[3];
      else if (Math.abs((d * 4) % 1 - 0.5) < 0.12) c = W[1];
      sset(s, x, y, c);
    }
    sset(s, 16, 14, W[0]);
    return outline(s);
  },

  cardBack() { // рубашка карты: рамка и дерево
    const s = Spr();
    const G = R(['#3a2a14', '#6b4a1e', '#a8782a', '#d9a73a', '#f2cf6a']);
    for (let y = 1; y < 31; y++) for (let x = 2; x < 30; x++) {
      const edge = x < 4 || x > 27 || y < 3 || y > 28;
      sset(s, x, y, edge ? rampF(G, 0.75 - (y / 31) * 0.3) : rampF(R(['#1d3418', '#2c4a1a', '#3f6626']), 0.5 + ((x + y) % 4 === 0 ? 0.4 : 0)));
    }
    // маленькое дерево в середине
    const t = Spr();
    sLine(t, 16, 26, 16, 15, 3, P.BARK, 0.2);
    clump(t, 16, 12, 7.5, 6, LEAF.spring, 77, 0.05, 1.3);
    over(s, outline(t, 0.6));
    return outline(s, 0.6);
  },

  lock() {
    const s = Spr();
    // дужка
    for (let k = 0; k <= 30; k++) {
      const a = Math.PI + (k / 30) * Math.PI;
      sEl(s, 16 + Math.cos(a) * 7, 14 + Math.sin(a) * 8, 1.7, 1.7, P.GREY, 0.2);
    }
    sLine(s, 9, 14, 9, 16, 3.4, P.GREY, 0.15);
    sLine(s, 23, 14, 23, 16, 3.4, P.GREY, 0.05);
    outline(s, 0.6);
    const b = Spr();
    sPoly(b, [[5, 16], [27, 16], [27, 30], [5, 30]], P.YELLOW, 0.1);
    sEl(b, 16, 21.5, 2.4, 2.4, R(['#1a120a', '#2e2010']), 0);
    sLine(b, 16, 23, 16, 26.5, 2, R(['#1a120a', '#2e2010']), 0);
    for (let x = 6; x < 27; x++) sset(b, x, 17, P.YELLOW[4]);
    return over(s, outline(b, 0.6));
  },
});

// Растения и постройки без нового рисунка. Если такое имя уже нарисовала другая ветка — не перезаписываем.
function mistletoeArt(dry) {
  const s = Spr();
  const L = dry ? R(['#3e2a14', '#6b4a24', '#94703c', '#b8985c', '#d6bc84']) : R(['#24401a', '#3f6a24', '#6a9a34', '#9cc454', '#cfe68a']);
  const T = dry ? R(['#3a2812', '#5e4220', '#86623a']) : R(['#3a4a14', '#5e7424', '#8aa23a']);
  sLine(s, 16, 1, 16, 14, 2.4, T, 0.2); // ножка, прицеплена к ветке сверху
  sLine(s, 16, 13, 6, 26, 2, T, 0.2);
  sLine(s, 16, 13, 26, 26, 2, T, 0.1);
  sLine(s, 16, 13, 16, 24, 2, T, 0.15);
  const lv = Spr();
  for (const [x, y, rot] of [[8, 9, 0.5], [24, 9, -0.5], [5, 20, 0.9], [27, 20, -0.9], [11, 27, 0.2], [21, 27, -0.2], [16, 26, 1.57]]) sEl(lv, x, y, 4.6, 2.3, L, 0.1, rot);
  outline(s, 0.6); outline(lv, 0.6); over(s, lv);
  const b = Spr();
  const BR = dry ? R(['#5a4a34', '#8a7a5c', '#b2a284']) : R(['#a8b4b8', '#dfe8ea', '#ffffff']);
  for (const [x, y] of [[12, 14], [20, 14], [9, 23], [23, 23], [16, 20], [14, 29], [19, 29]]) sEl(b, x, y, 1.7, 1.7, BR, 0.25);
  return over(s, outline(b, 0.55));
}
const EXTRA = {
  mistletoe: () => mistletoeArt(false),
  mistletoeDry: () => mistletoeArt(true),
  fungus() { // трутовик: две полки-копытца на коре, растут вправо от ствола
    const s = Spr();
    const F = R(['#4a2a12', '#7a4a1e', '#a8702e', '#d29a48', '#f0cc80']);
    const shelf = (y, w, h) => { // полудиск от коры (левый край) вправо
      sEl(s, 0, y, w, h, F, 0.1);
      for (let x = 0; x < w - 1; x++) sset(s, x, Math.round(y + h * Math.sqrt(Math.max(0, 1 - (x / w) ** 2))) - 1, F[4]); // светлая кромка
      for (let x = 0; x < w * 0.8; x++) if (x % 4 < 2) sset(s, x, Math.round(y - h * 0.35 * Math.sqrt(1 - (x / w) ** 2)), F[1]); // кольца
    };
    shelf(9, 26, 5.5); shelf(22, 19, 4.5);
    return outline(s);
  },
  hive() { // бумажный улей-ярусами, висит на сучке
    const s = Spr();
    const H = R(['#5a3a14', '#8c6024', '#c08a34', '#e8b850', '#fbe08a']);
    sLine(s, 16, 0, 16, 5, 2, P.BARK, 0.2);
    for (const [y, rx] of [[8, 6], [13, 8.5], [18.5, 10], [24, 9]]) sEl(s, 16, y, rx, 3.4, H, 0.05);
    for (const [y, rx] of [[10.5, 6], [15.6, 8.3], [21.2, 9.6]]) for (let x = Math.ceil(16 - rx); x <= 16 + rx; x++) sset(s, x, y, H[1]);
    sEl(s, 16, 26.5, 2.3, 1.8, R(['#140c06', '#2a1a0c']), 0); // леток
    return outline(s);
  },
  anthill() { // муравейник: холм из хвои у земли
    const s = Spr();
    const N = R(['#3a2410', '#64401e', '#8e6232', '#b88a4c', '#dcb474']);
    for (let y = 9; y < 31; y++) {
      const t = (y - 9) / 22, hw = 15.5 * Math.sqrt(t);
      for (let x = Math.floor(16 - hw); x <= 16 + hw; x++) {
        const u = (x + 0.5 - 16) / Math.max(1, hw);
        const grain = ((x * 7 + y * 13) % 5 === 0) ? -0.25 : ((x * 3 + y * 5) % 7 === 0 ? 0.2 : 0);
        sset(s, x, y, rampF(N, 0.6 - u * 0.35 - t * 0.15 + grain));
      }
    }
    sEl(s, 16, 12, 1.8, 1.4, R(['#140c06', '#2a1a0c']), 0); // вход
    outline(s);
    for (const [x, y] of [[9, 20], [21, 16], [25, 25], [6, 28]]) { sset(s, x, y, '#1a0c08'); sset(s, x + 1, y, '#1a0c08'); } // муравьи
    return s;
  },
};
for (const k of Object.keys(EXTRA)) if (!hasArt(k)) register({ [k]: EXTRA[k] });

// ---------- цветущая ветка, яблоки, покачивание травы и куста ----------
import { sway } from './art-birds.js';
const PETAL = R(['#d49aae', '#ecb8c8', '#f8d8e2', '#fff1f4', '#ffffff']);
const BLEAF = R(['#1f3a14', '#2f5a1e', '#4a8a2a', '#76b43a', '#a6d85a']);
function blossom5(s, cx, cy, r, rot, open = 1) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rot;
    sEl(s, cx + Math.cos(a) * r * 0.55 * open, cy + Math.sin(a) * r * 0.55 * open, r * 0.5, r * 0.4, PETAL, 0.12, a);
  }
  sEl(s, cx, cy, r * 0.2, r * 0.2, P.YELLOW, 0.1);
}
// цветущая веточка: растёт из ветки (ряды 14–17), выше — гроздь белоро-розовых цветков с листочками
function blossomBranch(f = 0) {
  const s = Spr();
  const j = (k) => [0, Math.sin(k * 2.3 + 1) * 0.8, Math.cos(k * 1.7 + 2) * 0.8][f] || 0; // дрожание лепестков
  const tw = Spr();
  sLine(tw, 16, 18, 16, 12.5, 2, P.TWIG, 0.15);
  sLine(tw, 16, 14.5, 10.5, 11, 1.4, P.TWIG, 0.1);
  sLine(tw, 16, 13.5, 22, 10.5, 1.4, P.TWIG, 0.1);
  sLine(tw, 16, 12.5, 17, 7, 1.2, P.TWIG, 0.2);
  outline(tw, 0.6);
  over(s, tw);
  const lv = Spr();
  for (const [x, y, rot] of [[8, 15.5, 0.5], [24, 15, -0.5], [13, 15.5, 0.2], [19.5, 15.5, -0.3], [16, 4.2, 0.1], [3.8, 9, 0.8], [28, 9, -0.8], [5.5, 14, 0.2], [26.5, 13.5, -0.2]]) sEl(lv, x + j(x) * 0.5, y, 2.6, 1.2, BLEAF, 0.1, rot);
  outline(lv, 0.6);
  over(s, lv);
  const spots = [[9.5, 12, 3.4], [22.5, 12, 3.2], [16, 9.2, 3.8], [11, 4.8, 2.9], [21.5, 5.2, 2.8]];
  spots.forEach(([x, y, r], i) => {
    const fl = Spr();
    blossom5(fl, x + j(i), y + (f ? j(i + 3) * 0.7 : 0), r * 1.2, i * 0.9 + f * 0.25 * (i % 2 ? 1 : -1), 1);
    outline(fl, 0.42);
    over(s, fl);
  });
  for (const [x, y] of [[8.5, 8], [15, 3], [25, 8.5]]) { sEl(s, x, y, 1.3, 1.6, PETAL, -0.1); sset(s, x, y + 1.6, BLEAF[2]); } // бутоны
  return s;
}
// яблоко на ветке: черенок с ряда 16 (середина ветки), яблоко под ним, листочек
function appleArt() {
  const s = Spr();
  const A = R(['#4a0c10', '#8a1418', '#c42a22', '#e8503e', '#f6866e']);
  sEl(s, 16, 24.4, 7.2, 6.6, A, 0.02);
  sEl(s, 12.6, 24.8, 3.8, 5.6, A, 0.12);
  sEl(s, 19.6, 24.8, 3.8, 5.6, A, -0.12);
  sEl(s, 16, 19, 2.6, 1.5, R(['#2a0608', '#4a0c10']), 0); // ямка у черенка
  for (const [x, y] of [[12, 21], [11.5, 22], [12.5, 20.5]]) sset(s, x, y, A[4]);
  sset(s, 11, 23, hex('#fbd8d0'));
  sLine(s, 16, 16, 16.4, 19.5, 1.3, P.TWIG, 0.2);
  const lf = Spr();
  sEl(lf, 20.5, 17.4, 3.2, 1.5, BLEAF, 0.15, -0.35);
  sset(lf, 18.5, 17.8, BLEAF[1]); sset(lf, 20, 17.2, BLEAF[1]);
  outline(lf, 0.6);
  outline(s, 0.65);
  return over(s, lf);
}
// яблоко на земле (рисуется вдвое меньше, у корня)
function appleFallenArt() {
  const s = Spr();
  const A = R(['#4a0c10', '#8a1418', '#c42a22', '#e8503e', '#f6866e']);
  sEl(s, 16, 20, 11, 10, A, 0.0);
  sEl(s, 11, 20, 6, 8.6, A, 0.14);
  sEl(s, 21.5, 20.5, 6, 8.6, A, -0.14);
  sEl(s, 16, 11.6, 3.2, 1.8, R(['#2a0608', '#4a0c10']), 0);
  for (let x = 6; x < 27; x++) for (let y = 24; y < 31; y++) { // тень снизу
    const c = s.px[y * 32 + x]; if (!c) continue;
    const t = (y - 23.5) / 7; if (t > 0 && ((x + y) % 2 === 0 || t > 0.55)) sset(s, x, y, c.map((v) => v * (1 - 0.35 * t)));
  }
  for (const [x, y] of [[9, 15], [8.5, 17], [10, 14], [9, 16]]) sset(s, x, y, A[4]);
  sset(s, 8, 18, hex('#fbd8d0')); sset(s, 9, 14.5, hex('#fbd8d0'));
  sLine(s, 16, 11, 17, 6.5, 1.5, P.TWIG, 0.2);
  const lf = Spr();
  sEl(lf, 21, 8.6, 4.2, 1.9, BLEAF, 0.15, -0.4);
  outline(lf, 0.6);
  outline(s, 0.65);
  return over(s, lf);
}
const frames3 = (name, make) => ({ [name]: () => make(0), [`${name}~1`]: () => make(1), [`${name}~2`]: () => make(2) });
const baseOf = (name) => () => artSprite(name);
register({
  ...frames3('flower', blossomBranch),
  apple: appleArt,
  appleFallen: appleFallenArt,
  'apple~1': () => sway(appleArt(), 1, 16, 31),
  'apple~2': () => sway(appleArt(), -1, 16, 31),
  'grass~1': () => sway(artSprite('grass'), 1.6, 31, 8),
  'grass~2': () => sway(artSprite('grass'), -1.6, 31, 8),
  'bush~1': () => sway(artSprite('bush'), 1.4, 31, 4),
  'bush~2': () => sway(artSprite('bush'), -1.4, 31, 4),
  'bushBitten~1': () => sway(artSprite('bushBitten'), 1.4, 31, 4),
  'bushBitten~2': () => sway(artSprite('bushBitten'), -1.4, 31, 4),
});
void baseOf;
registerIdle({
  flower: { seq: [0, 0, 1, 0, 0, 2, 0, 1, 2, 0, 0, 0], ms: 260 },
  apple: { seq: [0, 1, 0, 2], ms: 600 },
  grass: { seq: [0, 1, 0, 2], ms: 520 },
  bush: { seq: [0, 1, 0, 2], ms: 700 },
  bushBitten: { seq: [0, 1, 0, 2], ms: 700 },
});
