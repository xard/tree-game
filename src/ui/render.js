// Отрисовка поля на canvas. Читает GameState, ничего в нём не меняет.
// Сетка: 7 колонок (L3 L2 L1 T R1 R2 R3) × 11 рядов (10 рядов ствола + корень).

import { SIZE, PALETTE, SPRITES } from './sprites.js';
import * as B from '../engine/board.js';
import { LIVING, seasonOf } from '../engine/cards.js';

export const COLS = 7;
export const ROWS = 11;
// Под землёй — полоса в полклетки: те, кто сидит у нижней клетки ствола, в ряд (решение 03.12.2026).
export const stripH = (C) => C / 2;
export const boardH = (C) => ROWS * C + stripH(C);
export const SEASON_ICON = { spring: 'blossom', summer: 'sun', autumn: 'autumnLeaf', winter: 'snowflake' };

// Кто сидит у нижней клетки ствола (и у корня): эти существа показываются в полосе под деревом.
export function waitingEnts(s) {
  const at = new Set(['root', 'bush']);
  if (s.trunk[0]) at.add(s.trunk[0].id);
  return B.ents(s).filter((e) => at.has(e.at) && LIVING.has(e.type) && !e.in && e.type !== 'squirrel');
}
// Одинаковые — одной иконкой с числом.
export function waitingGroups(s) {
  const m = new Map();
  for (const e of waitingEnts(s)) {
    const k = `${e.type}|${e.hungry ? 1 : 0}`;
    if (!m.has(k)) m.set(k, { type: e.type, hungry: !!e.hungry, n: 0 });
    m.get(k).n++;
  }
  return [...m.values()];
}
const TRUNK_COL = 3;

// --- кеш спрайтов: каждый спрайт один раз рисуется в offscreen-canvas 16×16
const cache = new Map();
// outline — светлая обводка в 1 пиксель спрайта, чтобы существо не сливалось со стволом.
export function spriteCanvas(name, outline = false) {
  const key = outline ? `${name}+o` : name;
  if (cache.has(key)) return cache.get(key);
  const rows = SPRITES[name];
  if (!rows) return null;
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const g = c.getContext('2d');
  const on = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && rows[y][x] !== '.';
  if (outline) {
    g.fillStyle = OUTLINE;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (on(x, y)) continue;
        if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) g.fillRect(x, y, 1, 1);
      }
    }
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const ch = rows[y][x];
      if (ch === '.') continue;
      g.fillStyle = PALETTE[ch];
      g.fillRect(x, y, 1, 1);
    }
  }
  cache.set(key, c);
  return c;
}
const OUTLINE = '#fff3c4';

export const CARD_ICON = { branch: 'cardBranch', leaf: 'cardLeaf', bark: 'cardBark', trunk: 'cardTrunk' };
const ENT_SPRITE = { nutsFallen: 'nut' };

// Существа на поле рисуются с обводкой (решение 03.12.2026: бобр и медведь сливались со стволом).
export function drawSprite(g, name, x, y, size, alpha = 1) {
  const c = spriteCanvas(name, LIVING.has(name));
  if (!c) return;
  if (alpha !== 1) g.globalAlpha = alpha;
  g.drawImage(c, Math.round(x), Math.round(y), size, size);
  if (alpha !== 1) g.globalAlpha = 1;
}

const SEASON_SKY = {
  spring: ['#cfe9f5', '#e9f6e3'],
  summer: ['#9fd3f0', '#d9f0f7'],
  autumn: ['#f1d7b0', '#f7ead6'],
  winter: ['#dde4ec', '#f4f6f9'],
};

// --- геометрия

export function cellPos(s, cellId, C) {
  if (cellId === 'root') return { x: TRUNK_COL * C, y: 10 * C };
  if (cellId === 'bush') return { x: (TRUNK_COL + 1) * C, y: 10 * C };
  const loc = B.locate(s, cellId);
  if (!loc) return null;
  return { x: (TRUNK_COL + loc.x) * C, y: (10 - loc.row) * C };
}

// Прямоугольник цели хода (для подсветки и попадания пальцем).
export function targetRect(s, type, t, C) {
  if (type === 'branch') {
    const loc = B.locate(s, t.cell);
    const k = s.trunk[loc.i][t.side].length;
    const col = t.side === 'L' ? TRUNK_COL - (k + 1) : TRUNK_COL + (k + 1);
    return { x: col * C, y: (10 - loc.row) * C, w: C, h: C };
  }
  if (t.cell === 'root') {
    const col = type === 'grass' ? 1 : TRUNK_COL + 1;
    return { x: col * C, y: 10 * C, w: C, h: C };
  }
  if (t.cell === 'bush') {
    if (type === 'flower') return { x: (TRUNK_COL + 2 + t.slot) * C, y: 10 * C, w: C, h: C };
    if (type === 'bee') {
      const f = s.ents[t.obj];
      return { x: (TRUNK_COL + 2 + (f ? f.slot : 0)) * C, y: 10 * C, w: C, h: C };
    }
    return { x: (TRUNK_COL + 1) * C, y: 10 * C, w: C, h: C };
  }
  const p = cellPos(s, t.cell, C);
  if (!p) return null;
  if (type === 'leaf') return { x: p.x, y: p.y + (t.slot === 'leafTop' ? 0 : C / 2), w: C, h: C / 2 };
  return { x: p.x, y: p.y, w: C, h: C };
}

// Прямоугольник места по записи журнала { kind, row, side, k }.
export function posRect(pos, C) {
  if (!pos) return null;
  if (pos.kind === 'trunk') return { x: TRUNK_COL * C, y: (10 - pos.row) * C, w: C, h: C };
  if (pos.kind === 'branch') {
    const col = TRUNK_COL + (pos.side === 'L' ? -(pos.k + 1) : pos.k + 1);
    return { x: col * C, y: (10 - pos.row) * C, w: C, h: C };
  }
  if (pos.kind === 'bush') return { x: (TRUNK_COL + 1) * C, y: 10 * C, w: C, h: C };
  if (pos.kind === 'root') return { x: TRUNK_COL * C, y: 10 * C, w: C, h: C };
  return null;
}

function occupied(s, pos) {
  const t = s.trunk[pos.row - 1];
  if (pos.kind === 'trunk') return !!t;
  if (pos.kind === 'branch') return !!(t && t[pos.side][pos.k]);
  return true;
}

export function cellRect(s, cellId, C) {
  if (cellId === 'strip') return { x: 0, y: ROWS * C, w: COLS * C, h: stripH(C) };
  if (cellId === 'bush') return { x: (TRUNK_COL + 1) * C, y: 10 * C, w: C, h: C };
  const p = cellPos(s, cellId, C);
  return p ? { x: p.x, y: p.y, w: C, h: C } : null;
}

// Клетка под точкой (для справки «что на клетке»).
export function cellAt(s, px, py, C) {
  const col = Math.floor(px / C);
  const rowIdx = Math.floor(py / C);
  if (py >= ROWS * C) return waitingEnts(s).length ? 'strip' : null;
  if (rowIdx === 10) {
    if (col === TRUNK_COL) return 'root';
    if (col >= TRUNK_COL + 1) return B.bush(s) ? 'bush' : 'root';
    return 'root';
  }
  const row = 10 - rowIdx;
  const t = s.trunk[row - 1];
  if (!t) return null;
  if (col === TRUNK_COL) return t.id;
  const side = col < TRUNK_COL ? 'L' : 'R';
  const k = Math.abs(col - TRUNK_COL) - 1;
  return t[side][k] ? t[side][k].id : null;
}

// --- отрисовка

export function drawBoard(g, s, C, ui = {}) {
  const W = COLS * C;
  const H = boardH(C);
  g.imageSmoothingEnabled = false;
  const season = seasonOf(Math.min(s.turn, 32));
  const [top, bottom] = SEASON_SKY[season];
  const grad = g.createLinearGradient(0, 0, 0, 10 * C);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // знаки сезона на небе: бледные, в стороне от ствола
  const sIcon = SEASON_ICON[season];
  const half = Math.max(1, Math.floor(C / SIZE / 2)) * SIZE;
  for (const [cx, cy] of [[0, 2], [6, 1], [1, 5], [5, 4], [0, 8], [6, 7], [2, 1], [4, 8]]) {
    drawSprite(g, sIcon, cx * C + (C - half) / 2, cy * C + (C - half) / 2, half, 0.22);
  }
  // название сезона в левом верхнем углу (верхний ряд никогда не занят: 10-я клетка — сразу победа)
  if (ui.seasonName) {
    drawSprite(g, sIcon, 4, 4, half);
    const fs = Math.max(11, Math.floor(C / 3.2));
    g.font = `bold ${fs}px monospace`;
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(40,30,20,0.78)';
    g.fillText(ui.seasonName, 8 + half, 4 + half / 2);
  }
  // земля
  g.fillStyle = '#6b4a2e';
  g.fillRect(0, 10 * C, W, C);
  g.fillStyle = '#4a3220';
  g.fillRect(0, ROWS * C, W, stripH(C));
  g.fillStyle = '#4f9a3a';
  g.fillRect(0, 10 * C, W, Math.max(2, C / 16));

  // разметка рядов: тонкие номера ствола
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.font = `${Math.max(9, Math.floor(C / 5))}px monospace`;
  g.textBaseline = 'top';
  for (let r = 1; r <= 10; r++) g.fillText(String(r), TRUNK_COL * C + 2, (10 - r) * C + 2);
  // место следующего роста
  if (s.trunk.length < 10) {
    g.strokeStyle = 'rgba(80,50,20,0.35)';
    g.setLineDash([C / 8, C / 8]);
    g.strokeRect(TRUNK_COL * C + C * 0.25, (10 - (s.trunk.length + 1)) * C + 2, C * 0.5, C - 4);
    g.setLineDash([]);
  }

  const small = Math.max(1, Math.floor(C / SIZE / 2)) * SIZE;

  // ствол и ветки
  s.trunk.forEach((t, i) => {
    const y = (9 - i) * C;
    const x = TRUNK_COL * C;
    for (const side of ['L', 'R']) {
      t[side].forEach((b, k) => {
        const bx = (TRUNK_COL + (side === 'L' ? -(k + 1) : k + 1)) * C;
        drawSprite(g, 'branch', bx, y, C);
        if (b.leafTop) drawSprite(g, 'leafTop', bx, y, C);
        if (b.leafBottom) drawSprite(g, 'leafBottom', bx, y, C);
        drawBranchEnts(g, s, b, bx, y, C, small);
      });
    }
    drawSprite(g, 'trunk', x, y, C);
    if (t.bark) drawSprite(g, 'trunkBark', x, y, C);
    if (t.hollow) {
      drawSprite(g, 'hollow', x, y, C);
      for (let n = 0; n < t.hollow.nuts; n++) drawSprite(g, 'nut', x + n * (small / 2), y + C - small, small);
    }
    // пожар — под существами, чтобы не закрывать тех, кто сидит на нижней клетке
    if (i === 0 && s.fx.wildfire) drawSprite(g, 'fire', x, y, C, 0.85);
    const here = B.entsAt(s, t.id);
    const sq = here.find((e) => e.type === 'squirrel');
    if (sq) drawSprite(g, 'squirrel', x + (C - small) / 2, y + (C - small) / 2, small);
    if (i === 0) {
      // те, кто у нижней клетки, нарисованы в полосе под деревом; здесь — только стрелка с числом
      const n = waitingEnts(s).filter((e) => e.at === t.id).length;
      if (n) badge(g, `↓${n}`, x, y + C - Math.max(9, Math.floor(C / 4)) - 2, C);
    } else drawStack(g, here.filter((e) => e.type !== 'squirrel'), x, y, C, small);
  });

  // корень
  drawSprite(g, 'root', TRUNK_COL * C, 10 * C, C);
  for (const e of B.ents(s)) {
    if (e.at !== 'root' && e.at !== 'bush') continue;
    if (e.type === 'grass') drawSprite(g, 'grass', 1 * C, 10 * C, C);
    else if (e.type === 'nutsFallen') {
      drawSprite(g, 'nut', 2 * C, 10 * C + C - small, small);
      drawSprite(g, 'nut', 2 * C + small / 2, 10 * C + C - small, small);
    } else if (e.type === 'bush') {
      drawSprite(g, 'bush', (TRUNK_COL + 1) * C, 10 * C, C);
      if (e.eaten) badge(g, `${e.eaten}/2`, (TRUNK_COL + 1) * C, 10 * C, C);
    } else if (e.type === 'flower' && e.at === 'bush') {
      const fx = (TRUNK_COL + 2 + e.slot) * C;
      drawSprite(g, 'flower', fx, 10 * C, C);
      for (const c of B.contents(s, e.id)) drawSprite(g, c.type, fx + C - small, 10 * C, small);
    } else if (e.type === 'hive' && e.at === 'bush') {
      drawSprite(g, 'hive', (TRUNK_COL + 1) * C + C - small, 10 * C, small);
    }
  }

  // полоса под деревом: кто сходит, когда вы закончите ход
  const groups = waitingGroups(s);
  if (groups.length) {
    const sh = stripH(C);
    const y0 = ROWS * C;
    const ic = Math.max(1, Math.floor(sh / SIZE)) * SIZE;
    const fs = Math.max(9, Math.floor(sh / 2.2));
    g.font = `bold ${fs}px monospace`;
    g.textBaseline = 'middle';
    let x = 4;
    if (ui.waitLabel) {
      g.fillStyle = '#f3e2c4';
      g.fillText(ui.waitLabel, x, y0 + sh / 2);
      x += g.measureText(ui.waitLabel).width + 6;
    }
    for (const gr of groups) {
      if (x + ic > W) break;
      drawSprite(g, gr.type, x, y0 + (sh - ic) / 2, ic);
      x += ic + 1;
      if (gr.n > 1 || gr.hungry) {
        const t = `${gr.hungry ? '!' : ''}${gr.n > 1 ? `×${gr.n}` : ''}`;
        g.fillStyle = gr.hungry ? '#ffb4a8' : '#f3e2c4';
        g.fillText(t, x, y0 + sh / 2);
        x += g.measureText(t).width;
      }
      x += 6;
    }
  }

  // что пропало за прошлый ход: метки на тех местах, где оно было
  for (const m of ui.lost || []) {
    const r = posRect(m.pos, C);
    if (!r) continue;
    if (m.icon && !occupied(s, m.pos)) drawSprite(g, m.icon, r.x, r.y, C, 0.55);
    g.strokeStyle = '#d13a22';
    g.lineWidth = Math.max(2, C / 16);
    g.setLineDash([C / 8, C / 10]);
    g.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    g.setLineDash([]);
  }

  // эффекты
  if (s.fx.fireRing) {
    drawSprite(g, 'fire', 0, 10 * C, C, 0.9);
    drawSprite(g, 'fire', (COLS - 1) * C, 10 * C, C, 0.9);
  }
  if (s.fx.smoke) {
    for (let r = 0; r < 10; r += 2) {
      drawSprite(g, 'smoke', (r % 4 === 0 ? 1 : 5) * C, r * C, C, 0.45);
      drawSprite(g, 'smoke', TRUNK_COL * C, (r + 1) * C, C, 0.3);
    }
  }

  // подсветка целей хода
  const hl = (r, fill, stroke) => {
    if (!r) return;
    g.fillStyle = fill;
    g.fillRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = stroke;
    g.lineWidth = Math.max(2, C / 16);
    g.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  };
  for (const r of ui.targets || []) hl(r, 'rgba(255,214,0,0.28)', '#e0a800');
  for (const r of ui.options || []) hl(r, 'rgba(230,60,40,0.25)', '#d13a22');
  for (const r of ui.flash || []) hl(r, 'rgba(255,255,255,0.18)', 'rgba(255,255,255,0.9)');
  if (ui.info) hl(ui.info, 'rgba(60,120,255,0.12)', '#3a6ee0');
}

function badge(g, text, x, y, C) {
  const fs = Math.max(9, Math.floor(C / 4));
  g.font = `bold ${fs}px monospace`;
  const w = g.measureText(text).width + 4;
  g.fillStyle = 'rgba(0,0,0,0.65)';
  g.fillRect(x + C - w, y, w, fs + 2);
  g.fillStyle = '#fff';
  g.fillText(text, x + C - w + 2, y + 1);
}

// Несколько существ на клетке ствола: первое крупно, остальные мелко по углам.
// Одинаковые существа — одной картинкой с числом.
function drawStack(g, list, x, y, C, small) {
  const types = new Map();
  for (const e of list) if (LIVING.has(e.type)) types.set(e.type, (types.get(e.type) || 0) + 1);
  [...types].forEach(([type, n], idx) => {
    if (idx === 0) {
      drawSprite(g, type, x, y, C);
      if (n > 1) badge(g, `×${n}`, x, y + C - Math.max(9, Math.floor(C / 4)) - 2, C);
    } else {
      const corners = [[C - small, 0], [0, C - small], [0, 0]];
      const [dx, dy] = corners[(idx - 1) % 3];
      drawSprite(g, type, x + dx, y + dy, small);
    }
  });
}

function drawBranchEnts(g, s, b, x, y, C, small) {
  const here = B.entsAt(s, b.id);
  const obj = here.find((e) => !e.in && ['nest', 'flower', 'hive'].includes(e.type));
  // Решение 03.12.2026: при листьях предмет рисуется меньше и по центру, чтобы были видны и лист, и предмет.
  const os = b.leafTop || b.leafBottom ? SIZE * Math.max(1, Math.floor((C / SIZE) * (2 / 3))) : C;
  if (obj) drawSprite(g, obj.type, x + (C - os) / 2, y + (C - os) / 2, os);
  if (obj) {
    const inside = B.contents(s, obj.id);
    const egg = inside.find((e) => e.type === 'egg' || e.type === 'redEgg');
    const occ = inside.find((e) => LIVING.has(e.type));
    if (egg) drawSprite(g, egg.type, x + C - small, y + C - small, small);
    if (occ) drawSprite(g, occ.type, x + (C - small) / 2, y, small * (occ.type === 'bee' ? 1 : 1));
  }
  for (const e of here) {
    if (e.in) continue;
    if (!LIVING.has(e.type)) continue;
    if (e.slot === 'leafTop') drawSprite(g, e.type, x + C - small, y, small);
    else if (e.slot === 'leafBottom') drawSprite(g, e.type, x + C - small, y + C - small, small);
    else drawSprite(g, ENT_SPRITE[e.type] || e.type, x, y, C);
  }
}

// --- шкала погоды: 2 ряда по 16 клеток; ряд = два сезона по 8 ходов, между ними просвет
const SEASON_BG = { spring: '#bfe6a6', summer: '#f7dc6f', autumn: '#eeb27a', winter: '#c9d8ec' };
const SEASON_EDGE = { spring: '#5f9a3e', summer: '#c49a12', autumn: '#b8642a', winter: '#5d7fae' };

export function trackGeom(W) {
  const gap = Math.max(4, Math.floor(W / 48));
  const cw = Math.floor((W - gap) / 16);
  const colX = (col) => col * cw + (col >= 8 ? gap : 0);
  const colAt = (px) => {
    const c = px < 8 * cw ? Math.floor(px / cw) : px < 8 * cw + gap ? -1 : 8 + Math.floor((px - 8 * cw - gap) / cw);
    return c >= 0 && c <= 15 ? c : -1;
  };
  return { cw, gap, h: cw * 2 + 4, colX, colAt };
}

export function drawTrack(g, s, W, sel = null) {
  const { cw, h, colX } = trackGeom(W);
  const icon = cw >= 20 ? 16 : Math.max(8, cw - 4);
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, W, h);
  // рамки сезонов
  for (let q = 0; q < 4; q++) {
    const season = seasonOf(q * 8 + 1);
    const x = colX((q % 2) * 8);
    const y = Math.floor(q / 2) * (cw + 2);
    g.fillStyle = SEASON_EDGE[season];
    g.fillRect(x - 1, y, 8 * cw + 1, cw + 1);
  }
  for (let i = 0; i < 32; i++) {
    const col = i % 16;
    const x = colX(col);
    const y = Math.floor(i / 16) * (cw + 2);
    const season = seasonOf(i + 1);
    g.fillStyle = SEASON_BG[season];
    g.fillRect(x, y + 1, cw - 1, cw - 1);
    const w = s.track[i];
    if (w) drawSprite(g, w, x + (cw - icon) / 2, y + 1 + (cw - icon) / 2, icon);
    else if (i + 1 > s.turn) drawSprite(g, SEASON_ICON[season], x + (cw - icon) / 2, y + 1 + (cw - icon) / 2, icon, 0.28);
    if (i + 1 === s.turn && s.phase !== 'over') {
      g.strokeStyle = '#c0392b';
      g.lineWidth = 2;
      g.strokeRect(x + 1, y + 2, cw - 3, cw - 3);
    }
    if (i === sel) {
      g.strokeStyle = '#3a6ee0';
      g.lineWidth = 2;
      g.strokeRect(x + 2, y + 3, cw - 5, cw - 5);
    }
  }
  return h;
}
